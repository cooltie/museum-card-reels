import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { nanoid } from "nanoid";
import { telegramGetFile, telegramSendMessage, type TelegramUpdate } from "@/lib/telegram";
import { appendBlock, clearDraft, getDraft } from "@/lib/telegram-draft";
import { publishPage } from "@/lib/telegram-pages";
import { uploadFilePath } from "@/lib/store";

const EXT_BY_CONTENT_TYPE: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

// `req.url`'s origin reflects Railway's internal container address
// (HOSTNAME=0.0.0.0, see README "Грабли"), not the public domain — confirmed
// live: the bot replied with "https://0.0.0.0:3000/p/..." to a real message.
// RAILWAY_PUBLIC_DOMAIN (auto-provided by Railway) is the reliable source;
// req.url is only right for local dev, where that variable isn't set.
function publicOrigin(req: NextRequest): string {
  if (process.env.RAILWAY_PUBLIC_DOMAIN) return `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`;
  // Railway's proxy forwards the host the client actually used (the Telegram
  // webhook URL), so this still yields the public domain if the env var is
  // missing in the container.
  const host = req.headers.get("x-forwarded-host");
  if (host) return `${req.headers.get("x-forwarded-proto") ?? "https"}://${host}`;
  return new URL(req.url).origin;
}

// Telegram calls this on every message once `setWebhook` points here. Always
// answer 200 — a non-200 makes Telegram retry the same update repeatedly.
export async function POST(req: NextRequest) {
  if (process.env.TELEGRAM_WEBHOOK_SECRET) {
    const got = req.headers.get("x-telegram-bot-api-secret-token");
    if (got !== process.env.TELEGRAM_WEBHOOK_SECRET) return new NextResponse("forbidden", { status: 401 });
  }

  const update = (await req.json().catch(() => null)) as TelegramUpdate | null;
  const message = update?.message;
  if (!message) return NextResponse.json({ ok: true });

  const chatId = message.chat.id;
  const allowed = process.env.TELEGRAM_ALLOWED_CHAT_ID;
  if (allowed && String(chatId) !== allowed) return NextResponse.json({ ok: true });

  try {
    await handleMessage(chatId, message, publicOrigin(req));
  } catch (err) {
    console.error("[telegram webhook]", err);
    await telegramSendMessage(chatId, `Ошибка: ${err instanceof Error ? err.message : String(err)}`).catch(() => {});
  }
  return NextResponse.json({ ok: true });
}

async function handleMessage(chatId: number, message: NonNullable<TelegramUpdate["message"]>, origin: string) {
  const photo = message.photo?.at(-1); // last = highest resolution
  const document = message.document?.mime_type?.startsWith("image/") ? message.document : null;

  if (photo || document) {
    const fileId = (photo ?? document)!.file_id;
    const { bytes, contentType } = await telegramGetFile(fileId);
    const ext = EXT_BY_CONTENT_TYPE[contentType] ?? "jpg";

    const draft = getDraft(chatId);
    const localFileId = nanoid(8);
    const filePath = uploadFilePath(draft.id, localFileId, ext);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, bytes);
    const src = `/api/uploads/${draft.id}/${localFileId}.${ext}`;

    appendBlock(chatId, { kind: "photo", src, caption: message.caption });
    await telegramSendMessage(chatId, `Фото добавлено (${getDraft(chatId).blocks.length} в черновике).`);
    return;
  }

  const text = message.text?.trim();
  if (!text) return;

  if (text === "/reset" || text === "/cancel") {
    clearDraft(chatId);
    await telegramSendMessage(chatId, "Черновик очищен.");
    return;
  }

  if (text.startsWith("/publish")) {
    const title = text.slice("/publish".length).trim() || "Untitled";
    const draft = getDraft(chatId);
    if (!draft.blocks.length) {
      await telegramSendMessage(chatId, "Черновик пуст — пришли фото и/или текст перед /publish.");
      return;
    }
    publishPage(draft.id, title, draft.blocks);
    clearDraft(chatId);
    await telegramSendMessage(chatId, `Готово: ${origin}/p/${draft.id}\n\nВставь эту ссылку в форму создания карточек.`);
    return;
  }

  if (text.startsWith("/")) return; // unknown command — ignore rather than treat as body text

  appendBlock(chatId, { kind: "text", text });
  await telegramSendMessage(chatId, `Текст добавлен (${getDraft(chatId).blocks.length} блоков в черновике).`);
}
