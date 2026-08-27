import { NextRequest, NextResponse } from "next/server";
import { nanoid } from "nanoid";
import { createJob, getJob, updateJob } from "@/lib/store";
import { parseSource } from "@/lib/parse";
import { planCards } from "@/lib/llm";
import type { Card, Job } from "@/lib/types";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const sourceUrl = body?.url as string | undefined;
  const cardCount = Number(body?.cardCount);

  if (!sourceUrl || !/^https?:\/\//.test(sourceUrl)) {
    return NextResponse.json({ error: "Invalid url" }, { status: 400 });
  }
  if (!Number.isInteger(cardCount) || cardCount < 3 || cardCount > 15) {
    return NextResponse.json({ error: "cardCount must be 3-15" }, { status: 400 });
  }

  const job: Job = {
    id: nanoid(10),
    sourceUrl,
    sourceTitle: sourceUrl,
    cardCount,
    status: "parsing",
    cards: [],
    createdAt: Date.now(),
  };
  createJob(job);

  runPipeline(job.id).catch((err) => {
    updateJob(job.id, { status: "error", error: err?.message ?? String(err) });
  });

  return NextResponse.json({ id: job.id }, { status: 201 });
}

async function runPipeline(jobId: string) {
  const job = getJob(jobId);
  if (!job) return;

  const parsed = await parseSource(job.sourceUrl);
  updateJob(jobId, { sourceTitle: parsed.title, status: "processing" });

  const plan = await planCards({
    title: parsed.title,
    text: parsed.text,
    images: parsed.images,
    cardCount: job.cardCount,
  });

  const cards: Card[] = plan.map((p) => {
    const imageUrl = p.imageIndex != null ? parsed.images[p.imageIndex] ?? null : null;
    return {
      id: nanoid(8),
      index: p.index,
      text: p.text,
      imageUrl,
      renderUrl: null,
      template: imageUrl ? "image-full" : "white",
      textColor: imageUrl ? "#ffffff" : "#111111",
      bgColor: "#ffffff",
    };
  });

  updateJob(jobId, { status: "ready", cards });
}
