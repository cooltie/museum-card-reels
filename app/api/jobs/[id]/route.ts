import { NextRequest, NextResponse } from "next/server";
import { getJob, updateJob } from "@/lib/store";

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
  const { cardId, text, textColor, bgColor, template, imageUrl } = body ?? {};
  if (!cardId) {
    return NextResponse.json({ error: "cardId required" }, { status: 400 });
  }

  const cards = job.cards.map((c) =>
    c.id === cardId
      ? {
          ...c,
          ...(text !== undefined ? { text } : {}),
          ...(textColor !== undefined ? { textColor } : {}),
          ...(bgColor !== undefined ? { bgColor } : {}),
          ...(template !== undefined ? { template } : {}),
          ...(imageUrl !== undefined ? { imageUrl } : {}),
        }
      : c
  );
  const updated = updateJob(id, { cards });
  return NextResponse.json(updated);
}
