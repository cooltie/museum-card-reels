import { NextRequest, NextResponse } from "next/server";
import { nanoid } from "nanoid";
import { createJob, getJob, updateJob } from "@/lib/store";
import { parseSource, parseHtml } from "@/lib/parse";
import { parsedSourceFromOwnPageUrl } from "@/lib/telegram-pages";
import { planCards, type PlanResult } from "@/lib/llm";
import { fetchImage, getImageMeta } from "@/lib/images";
import { MAX_CARDS, MIN_CARDS } from "@/lib/card-count";
import { DEV_CACHE_ENABLED, readCache, writeCache } from "@/lib/cache";
import { logParseEvent } from "@/lib/log";
import type { Card, CardTemplate, Job } from "@/lib/types";

// Landscape images get their own band (image-top/-bottom) instead of a
// full-bleed overlay, where they'd need heavy cropping to fill a 4:5 card.
// Portrait/square images work well full-bleed with a scrim behind the text.
// PNGs are usually diagrams/logos/illustrations with a transparent or white
// canvas, not photos — defaulting those to a black caption chip (the normal
// image-full default) looks like a rendering bug, so they get white instead.
async function pickTemplateAndDefaultBg(
  imageUrl: string | null,
  index: number
): Promise<{ template: CardTemplate; bgColor: string }> {
  if (!imageUrl) return { template: "white", bgColor: "#ffffff" };
  const img = await fetchImage(imageUrl);
  if (!img) return { template: "white", bgColor: "#ffffff" };
  const meta = await getImageMeta(img.data);
  if (!meta) return { template: "white", bgColor: "#ffffff" };

  const isPng = img.mediaType === "image/png";
  if (meta.orientation === "landscape") {
    // alternate so a run of landscape images doesn't look repetitive
    return { template: index % 2 === 0 ? "image-top" : "image-bottom", bgColor: "#ffffff" };
  }
  return { template: "image-full", bgColor: isPng ? "#ffffff" : "#000000" };
}

async function getCachedHtml(url: string): Promise<string> {
  const cached = readCache<string>("html", url);
  if (cached != null) return cached;
  const res = await fetch(url);
  const html = await res.text();
  writeCache("html", url, html);
  return html;
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const rawUrl = body?.url as string | undefined;
  const cardCount = Number(body?.cardCount);
  const focus = (body?.focus as string | undefined)?.trim().slice(0, 300) || undefined;

  if (!rawUrl || !/^https?:\/\//.test(rawUrl)) {
    return NextResponse.json({ error: "Invalid url" }, { status: 400 });
  }
  // Normalize (e.g. percent-encoded vs. literal Cyrillic in the path) so
  // the same article always lands on the same cache key regardless of how
  // the link was pasted in.
  const sourceUrl = new URL(rawUrl).toString();
  if (!Number.isInteger(cardCount) || cardCount < MIN_CARDS || cardCount > MAX_CARDS) {
    return NextResponse.json({ error: `cardCount must be ${MIN_CARDS}-${MAX_CARDS}` }, { status: 400 });
  }

  const job: Job = {
    id: nanoid(10),
    sourceUrl,
    sourceTitle: sourceUrl,
    cardCount,
    focus,
    status: "parsing",
    cards: [],
    availableImages: [],
    createdAt: Date.now(),
  };
  createJob(job);

  const startedAt = Date.now();
  runPipeline(job.id, startedAt).catch((err) => {
    updateJob(job.id, { status: "error", error: err?.message ?? String(err) });
  });

  return NextResponse.json({ id: job.id }, { status: 201 });
}

async function runPipeline(jobId: string, startedAt: number) {
  const job = getJob(jobId);
  if (!job) return;

  // In dev-cache mode, cache the raw page fetch (not the extracted result)
  // and always re-run extraction fresh against it — so a change to parse.ts
  // (e.g. image filtering) takes effect on the next run without needing to
  // manually invalidate anything, while still never re-hitting the network.
  let parsed;
  try {
    parsed =
      parsedSourceFromOwnPageUrl(job.sourceUrl) ??
      (DEV_CACHE_ENABLED
        ? await parseHtml(await getCachedHtml(job.sourceUrl), job.sourceUrl)
        : await parseSource(job.sourceUrl));
  } catch (err) {
    logParseEvent({
      url: job.sourceUrl,
      source: "job",
      status: "error",
      errorStep: "fetch",
      durationMs: Date.now() - startedAt,
    });
    throw err;
  }
  updateJob(jobId, { sourceTitle: parsed.title, status: "processing" });

  const planKey = `${job.sourceUrl}::${job.cardCount}::${job.focus ?? ""}::hints1`;
  let result = DEV_CACHE_ENABLED ? readCache<PlanResult>("plan", planKey) : null;
  if (!result) {
    try {
      result = await planCards({
        title: parsed.title,
        text: parsed.text,
        images: parsed.images,
        imageHints: parsed.imageHints,
        cardCount: job.cardCount,
        focus: job.focus,
      });
    } catch (err) {
      logParseEvent({
        url: job.sourceUrl,
        source: "job",
        status: "error",
        errorStep: "plan",
        pageWords: parsed.pageWords,
        extractedWords: parsed.text.split(/\s+/).filter(Boolean).length,
        recovered: parsed.recovered,
        imageCount: parsed.images.length,
        imageHintCount: Object.keys(parsed.imageHints).length,
        durationMs: Date.now() - startedAt,
      });
      throw err;
    }
    if (DEV_CACHE_ENABLED) writeCache("plan", planKey, result);
  }

  logParseEvent({
    url: job.sourceUrl,
    source: "job",
    status: "ok",
    pageWords: parsed.pageWords,
    extractedWords: parsed.text.split(/\s+/).filter(Boolean).length,
    recovered: parsed.recovered,
    imageCount: parsed.images.length,
    imageHintCount: Object.keys(parsed.imageHints).length,
    cardCount: result.cards.length,
    durationMs: Date.now() - startedAt,
  });

  const cards: Card[] = await Promise.all(
    result.cards.map(async (p) => {
      const { template, bgColor } = await pickTemplateAndDefaultBg(p.imageUrl, p.index);
      return {
        id: nanoid(8),
        index: p.index,
        text: p.text,
        imageUrl: p.imageUrl,
        renderUrl: null,
        template,
        textColor: bgColor === "#000000" ? "#ffffff" : "#111111",
        bgColor,
      };
    })
  );

  updateJob(jobId, { status: "ready", cards, availableImages: result.candidateImages });
}
