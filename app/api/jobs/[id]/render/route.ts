import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import { getJob, updateJob, ensureJobDir, cardFilePath } from "@/lib/store";
import { renderCard } from "@/lib/render";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const job = getJob(id);
  if (!job) return NextResponse.json({ error: "Not found" }, { status: 404 });
  // "done" is included so re-approving after going back to edit (see the
  // Done screen's "Edit" button) re-renders instead of being rejected.
  if (job.status !== "ready" && job.status !== "error" && job.status !== "done") {
    return NextResponse.json({ error: `Job not ready (status: ${job.status})` }, { status: 409 });
  }

  updateJob(id, { status: "rendering" });
  ensureJobDir(id);

  try {
    const cards = await Promise.all(
      job.cards.map(async (card) => {
        const png = await renderCard(card, job.sourceUrl, job.format);
        fs.writeFileSync(cardFilePath(id, card.id), png);
        return { ...card, renderUrl: `/api/files/${id}/${card.id}` };
      })
    );
    const updated = updateJob(id, { status: "done", cards });
    return NextResponse.json(updated);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    updateJob(id, { status: "error", error: message });
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
