import fs from "node:fs";
import path from "node:path";
import { STORAGE_DIR } from "./store";
import type { DraftBlock } from "./telegram-draft";
import type { ParsedSource } from "./parse";

// A page published by the Telegram bot (see app/p/[id]/route.ts) — frozen
// at /publish time, served as plain HTML so the existing `/create` pipeline
// (lib/parse.ts) can read it exactly like any other article URL. In-memory
// only, same TTL philosophy as jobs: nothing here is meant to outlive a
// single publish → paste-into-/create round trip.

export type Page = { id: string; title: string; blocks: DraftBlock[]; createdAt: number };

const pages = new Map<string, Page>();

// Longer than a job's 1 hour — there's a manual step in between (open the
// bot's reply, switch apps, paste into /create) that a straight-through job
// doesn't have.
const TTL_MS = 2 * 60 * 60 * 1000;

export function publishPage(id: string, title: string, blocks: DraftBlock[]): Page {
  const page: Page = { id, title, blocks, createdAt: Date.now() };
  pages.set(id, page);
  setTimeout(() => {
    pages.delete(id);
    fs.rmSync(path.join(/* turbopackIgnore: true */ STORAGE_DIR, id), { recursive: true, force: true });
  }, TTL_MS).unref();
  return page;
}

export function getPage(id: string): Page | undefined {
  return pages.get(id);
}

// A bot-published page is often just a few photos + a couple of short
// sentences — well under Readability's length heuristics, which return no
// content at all for it (confirmed: extractFromHtml → null on a real short
// page). Rather than tune someone else's heuristics, `/api/jobs` and
// `/api/peek` call this first for any `/p/<id>` URL and skip the
// fetch+Readability round trip entirely — we already have the structured
// blocks, no HTML parsing needed.
export function parsedSourceFromOwnPageUrl(url: string): ParsedSource | null {
  let id: string | null = null;
  try {
    id = new URL(url).pathname.match(/^\/p\/([A-Za-z0-9_-]+)$/)?.[1] ?? null;
  } catch {
    return null;
  }
  if (!id) return null;
  const page = getPage(id);
  if (!page) return null;

  const images: string[] = [];
  const imageHints: Record<string, string> = {};
  const textParts: string[] = [page.title];
  for (const b of page.blocks) {
    if (b.kind === "photo") {
      const abs = new URL(b.src, url).toString();
      images.push(abs);
      if (b.caption) {
        imageHints[abs] = b.caption;
        textParts.push(b.caption);
      }
    } else {
      textParts.push(b.text);
    }
  }
  const text = textParts.join("\n\n");
  return {
    title: page.title,
    text,
    images,
    imageHints,
    pageWords: text.split(/\s+/).filter(Boolean).length,
    recovered: false,
  };
}
