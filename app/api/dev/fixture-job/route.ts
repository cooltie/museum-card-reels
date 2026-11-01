import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import { createJob } from "@/lib/store";
import type { Job } from "@/lib/types";

// Loads fixtures/*.json straight into the live in-memory job store — no
// parse.ts, no Anthropic call — so the actual review screen (app/jobs/[id])
// can be exercised for layout/CSS testing without spending real API tokens.
// Gated on DEV_CACHE (same "never in production" flag as everywhere else
// that trades network/LLM calls for a local fixture).
export async function POST(req: NextRequest) {
  if (!process.env.DEV_CACHE) return NextResponse.json({ error: "dev-only (set DEV_CACHE=1)" }, { status: 403 });

  const body = await req.json().catch(() => null);
  const fixturePath = body?.fixture ?? "fixtures/bauhaus-job.json";
  const job: Job = JSON.parse(fs.readFileSync(fixturePath, "utf8"));
  createJob({ ...job, createdAt: Date.now() });

  return NextResponse.json({ id: job.id, url: `/jobs/${job.id}` });
}
