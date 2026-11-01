// Thin wrapper over the pieces of the Telegram Bot API the publish bot needs:
// reading incoming updates' files and replying. No SDK — it's three plain
// HTTP calls, not worth a dependency.

const API = "https://api.telegram.org";

function must(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set`);
  return v;
}

export async function telegramGetFile(
  fileId: string
): Promise<{ bytes: Buffer; contentType: string }> {
  const token = must("TELEGRAM_BOT_TOKEN");
  const metaRes = await fetch(`${API}/bot${token}/getFile?file_id=${fileId}`);
  const meta = await metaRes.json();
  if (!meta.ok) throw new Error(`getFile failed: ${JSON.stringify(meta)}`);
  const filePath: string = meta.result.file_path;

  const fileRes = await fetch(`${API}/file/bot${token}/${filePath}`);
  if (!fileRes.ok) throw new Error(`file download failed: ${fileRes.status}`);
  const bytes = Buffer.from(await fileRes.arrayBuffer());
  const contentType = fileRes.headers.get("content-type") ?? "image/jpeg";
  return { bytes, contentType };
}

export async function telegramSendMessage(chatId: number, text: string): Promise<void> {
  const token = must("TELEGRAM_BOT_TOKEN");
  await fetch(`${API}/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
  });
}

// Telegram's webhook payload — only the fields the bot actually reads.
export type TelegramUpdate = {
  message?: {
    chat: { id: number };
    text?: string;
    caption?: string;
    photo?: { file_id: string; width: number; height: number }[];
    document?: { file_id: string; mime_type?: string };
  };
};
