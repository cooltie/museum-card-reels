import { NextRequest, NextResponse } from "next/server";
import { parseSource } from "@/lib/parse";
import { suggestCardCount } from "@/lib/card-count";

// Cheap length check for the create form: fetch + parse only, no LLM call.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const url = body?.url as string | undefined;
  if (!url || !/^https?:\/\//i.test(url)) {
    return NextResponse.json({ error: "Invalid url" }, { status: 400 });
  }
  try {
    const { text } = await parseSource(url);
    const words = text.split(/\s+/).filter(Boolean).length;
    return NextResponse.json({ words, suggested: suggestCardCount(words) });
  } catch {
    return NextResponse.json({ error: "Could not read the article" }, { status: 422 });
  }
}
