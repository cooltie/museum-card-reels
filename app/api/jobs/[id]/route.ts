import { NextRequest, NextResponse } from "next/server";
import { getJob, updateJob } from "@/lib/store";
import { CARD_FORMATS, MAX_IMAGE_ZOOM, MIN_IMAGE_ZOOM, type CardFormat } from "@/lib/card-layout";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const job = getJob(id);
  if (!job) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(job);
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const job = getJob(id);
  if (!job) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const body = await req.json().catch(() => null);
  const { cardId, text, textColor, bgColor, template, imageUrl, imagePosition, imageZoom, format } = body ?? {};

  // Job-level setting (no cardId): the output format for every card.
  if (format !== undefined) {
    if (!CARD_FORMATS.includes(format as CardFormat)) {
      return NextResponse.json({ error: `format must be one of ${CARD_FORMATS.join(", ")}` }, { status: 400 });
    }
    const updated = updateJob(id, { format });
    if (!cardId) return NextResponse.json(updated);
  }

  if (!cardId) {
    return NextResponse.json({ error: "cardId required" }, { status: 400 });
  }

  const cards = (getJob(id) ?? job).cards.map((c) =>
    c.id === cardId
      ? {
          ...c,
          ...(text !== undefined ? { text } : {}),
          ...(textColor !== undefined ? { textColor } : {}),
          ...(bgColor !== undefined ? { bgColor } : {}),
          ...(template !== undefined ? { template } : {}),
          ...(imageUrl !== undefined ? { imageUrl } : {}),
          ...(imagePosition !== undefined ? { imagePosition: sanitizePosition(imagePosition) } : {}),
          ...(imageZoom !== undefined ? { imageZoom: sanitizeZoom(imageZoom) } : {}),
        }
      : c
  );
  const updated = updateJob(id, { cards });
  return NextResponse.json(updated);
}

function sanitizePosition(v: unknown): { x: number; y: number } | null {
  if (!v || typeof v !== "object") return null;
  const { x, y } = v as { x?: unknown; y?: unknown };
  if (typeof x !== "number" || typeof y !== "number" || !isFinite(x) || !isFinite(y)) return null;
  const clamp = (n: number) => Math.min(100, Math.max(0, n));
  return { x: clamp(x), y: clamp(y) };
}

function sanitizeZoom(v: unknown): number | null {
  if (typeof v !== "number" || !isFinite(v)) return null;
  return Math.min(MAX_IMAGE_ZOOM, Math.max(MIN_IMAGE_ZOOM, v));
}
