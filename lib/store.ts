import fs from "node:fs";
import path from "node:path";
import type { Job } from "./types";

// In-memory job store. Fine for MVP (no auth, single-process, ephemeral).
// Rendered PNGs live on disk (Railway volume in prod) so they survive across
// requests without needing an object store.

const jobs = new Map<string, Job>();

const TTL_MS = 60 * 60 * 1000; // auto-expire jobs + files 1 hour after creation

export const STORAGE_DIR =
  process.env.STORAGE_DIR ?? path.join(process.cwd(), ".storage");

function jobDir(jobId: string) {
  // STORAGE_DIR is env-driven (Railway volume path); ignored so bundlers
  // don't trace/inline the whole project as a static dependency.
  return path.join(/* turbopackIgnore: true */ STORAGE_DIR, jobId);
}

export function ensureJobDir(jobId: string) {
  const dir = jobDir(jobId);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function cardFilePath(jobId: string, cardId: string) {
  return path.join(jobDir(jobId), `${cardId}.png`);
}

// User-uploaded images live alongside a job's rendered PNGs, so they're
// cleaned up by the same TTL/deleteJob path — no separate lifecycle to track.
export function uploadFilePath(jobId: string, fileId: string, ext: string) {
  return path.join(jobDir(jobId), "uploads", `${fileId}.${ext}`);
}

export function createJob(job: Job) {
  jobs.set(job.id, job);
  scheduleCleanup(job.id);
  return job;
}

export function getJob(jobId: string) {
  return jobs.get(jobId);
}

export function updateJob(jobId: string, patch: Partial<Job>) {
  const existing = jobs.get(jobId);
  if (!existing) return undefined;
  const updated = { ...existing, ...patch };
  jobs.set(jobId, updated);
  return updated;
}

export function deleteJob(jobId: string) {
  jobs.delete(jobId);
  fs.rmSync(jobDir(jobId), { recursive: true, force: true });
}

function scheduleCleanup(jobId: string) {
  setTimeout(() => deleteJob(jobId), TTL_MS).unref();
}
