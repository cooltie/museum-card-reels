import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

// Dev-only disk cache so the same article URL can be run through the
// pipeline repeatedly (iterating on card layout/design) without re-parsing
// the page or re-spending Anthropic tokens on every run. Never used unless
// DEV_CACHE is explicitly set — production always fetches/plans fresh.
export const DEV_CACHE_ENABLED = process.env.DEV_CACHE === "1";

const CACHE_DIR = path.join(process.cwd(), ".cache");

function keyToFile(namespace: string, key: string) {
  const hash = crypto.createHash("sha1").update(key).digest("hex");
  return path.join(CACHE_DIR, namespace, `${hash}.json`);
}

export function readCache<T>(namespace: string, key: string): T | null {
  try {
    const file = keyToFile(namespace, key);
    if (!fs.existsSync(file)) return null;
    return JSON.parse(fs.readFileSync(file, "utf8")) as T;
  } catch {
    return null;
  }
}

export function writeCache<T>(namespace: string, key: string, value: T) {
  const file = keyToFile(namespace, key);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value));
}
