import { NextRequest, NextResponse } from "next/server";
import { parseSource } from "@/lib/parse";
import { parsedSourceFromOwnPageUrl } from "@/lib/telegram-pages";
import { suggestCardCount } from "@/lib/card-count";
import { logParseEvent } from "@/lib/log";

// Cheap length check for the create form: fetch + parse only, no LLM call.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const url = body?.url as string | undefined;
  if (!url || !/^https?:\/\//i.test(url)) {
    return NextResponse.json({ error: "Invalid url" }, { status: 400 });
  }
  const startedAt = Date.now();
  try {
    const parsed = parsedSourceFromOwnPageUrl(url) ?? (await parseSource(url));
    const words = parsed.text.split(/\s+/).filter(Boolean).length;
    logParseEvent({
      url,
      source: "peek",
      status: "ok",
      pageWords: parsed.pageWords,
      extractedWords: words,
      recovered: parsed.recovered,
      imageCount: parsed.images.length,
      imageHintCount: Object.keys(parsed.imageHints).length,
      durationMs: Date.now() - startedAt,
    });
    return NextResponse.json({ words, suggested: suggestCardCount(words) });
  } catch {
    logParseEvent({ url, source: "peek", status: "error", errorStep: "extract", durationMs: Date.now() - startedAt });
    return NextResponse.json({ error: "Could not read the article" }, { status: 422 });
  }
}
