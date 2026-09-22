// Best-effort event log for "what's hard to read" (see README → What's next).
// Records only metrics about the *page being fetched* — its domain, word
// counts, parsing outcome — never anything the user typed, edited, or
// uploaded, and never their IP. That's what keeps "we don't store anything
// long-term" (app/page.tsx) true: the source page is public; the user's
// session isn't logged at all.
//
// Silently disabled when DATABASE_URL isn't set (e.g. no one's configured
// Neon yet) — this is diagnostics, not a required dependency. A logging
// failure must never break parsing/generation, so every call here is
// fire-and-forget from the caller's point of view.
import { neon } from "@neondatabase/serverless";

const sql = process.env.DATABASE_URL ? neon(process.env.DATABASE_URL) : null;

let ensured: Promise<void> | null = null;

function ensureTable(): Promise<void> {
  if (!sql) return Promise.resolve();
  if (!ensured) {
    ensured = sql`
      CREATE TABLE IF NOT EXISTS parse_events (
        id BIGSERIAL PRIMARY KEY,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        domain TEXT NOT NULL,
        source TEXT NOT NULL,      -- 'peek' | 'job'
        status TEXT NOT NULL,      -- 'ok' | 'error'
        error_step TEXT,           -- 'fetch' | 'extract' | 'plan' | null
        page_words INTEGER,
        extracted_words INTEGER,
        recovered BOOLEAN,         -- did recoverFullText() have to step in
        image_count INTEGER,
        image_hint_count INTEGER,
        card_count INTEGER,
        duration_ms INTEGER
      )
    `.then(() => {});
  }
  return ensured;
}

export type ParseEvent = {
  url: string;
  source: "peek" | "job";
  status: "ok" | "error";
  errorStep?: "fetch" | "extract" | "plan";
  pageWords?: number;
  extractedWords?: number;
  recovered?: boolean;
  imageCount?: number;
  imageHintCount?: number;
  cardCount?: number;
  durationMs?: number;
};

function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "invalid-url";
  }
}

export function logParseEvent(event: ParseEvent): void {
  if (!sql) return;
  const domain = domainOf(event.url);
  ensureTable()
    .then(
      () => sql`
        INSERT INTO parse_events (
          domain, source, status, error_step,
          page_words, extracted_words, recovered,
          image_count, image_hint_count, card_count, duration_ms
        ) VALUES (
          ${domain}, ${event.source}, ${event.status}, ${event.errorStep ?? null},
          ${event.pageWords ?? null}, ${event.extractedWords ?? null}, ${event.recovered ?? null},
          ${event.imageCount ?? null}, ${event.imageHintCount ?? null}, ${event.cardCount ?? null},
          ${event.durationMs ?? null}
        )
      `
    )
    // Diagnostics must never break the request they're attached to.
    .catch((err) => console.error("logParseEvent failed:", err));
}
