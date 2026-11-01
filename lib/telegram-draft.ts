import { nanoid } from "nanoid";

// One in-progress draft per Telegram chat, held in memory only — same
// "ephemeral, single-process" philosophy as lib/store.ts's job store. A
// photo or text message appends a block; `/publish` freezes the blocks into
// a page (lib/telegram-pages.ts) and starts a fresh draft for next time.
//
// `id` doubles as the STORAGE_DIR sub-folder that draft's photos are saved
// under (see the webhook route) — reusing the same on-disk layout and GET
// route (app/api/uploads/[jobId]/[filename]) that job-uploaded images
// already use, rather than inventing a second file-serving path.

export type DraftBlock = { kind: "photo"; src: string; caption?: string } | { kind: "text"; text: string };

type Draft = { id: string; blocks: DraftBlock[] };

const drafts = new Map<number, Draft>();

const TTL_MS = 60 * 60 * 1000; // abandoned drafts don't leak memory forever
const timers = new Map<number, ReturnType<typeof setTimeout>>();

function bump(chatId: number) {
  clearTimeout(timers.get(chatId));
  timers.set(
    chatId,
    setTimeout(() => {
      drafts.delete(chatId);
      timers.delete(chatId);
    }, TTL_MS).unref()
  );
}

function getOrCreateDraft(chatId: number): Draft {
  let draft = drafts.get(chatId);
  if (!draft) {
    draft = { id: nanoid(10), blocks: [] };
    drafts.set(chatId, draft);
  }
  bump(chatId);
  return draft;
}

export function appendBlock(chatId: number, block: DraftBlock): Draft {
  const draft = getOrCreateDraft(chatId);
  draft.blocks.push(block);
  return draft;
}

export function getDraft(chatId: number): Draft {
  return getOrCreateDraft(chatId);
}

export function clearDraft(chatId: number) {
  drafts.delete(chatId);
  clearTimeout(timers.get(chatId));
  timers.delete(chatId);
}
