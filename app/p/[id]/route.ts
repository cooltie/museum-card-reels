import { NextRequest, NextResponse } from "next/server";
import { getPage } from "@/lib/telegram-pages";

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// Renders a page published by the Telegram bot (lib/telegram-pages.ts) as
// plain HTML — this is the "article" the user pastes into /create. Deliberately
// bare-bones markup (h1/p/figure/img/figcaption): lib/parse.ts already
// handles pages built from exactly these tags (verified against telegra.ph).
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const page = getPage(id);
  if (!page) return new NextResponse("Not found or already expired", { status: 404 });

  const body = page.blocks
    .map((b) =>
      b.kind === "photo"
        ? `<figure><img src="${escapeHtml(b.src)}">${b.caption ? `<figcaption>${escapeHtml(b.caption)}</figcaption>` : ""}</figure>`
        : `<p>${escapeHtml(b.text)}</p>`
    )
    .join("\n");

  const html = `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><title>${escapeHtml(page.title)}</title></head>
<body><article><h1>${escapeHtml(page.title)}</h1>
${body}
</article></body></html>`;

  return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
