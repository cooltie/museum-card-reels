// Some sites (e.g. Wikimedia) block server-side fetchers used by LLM
// providers' own "fetch this URL" image support, even though they're
// reachable from here. So we always fetch images ourselves and pass bytes
// along, both to the LLM (base64) and to the renderer (data URI).

import sharp from "sharp";
import { MIN_DIMENSION } from "./constants";

export type FetchedImage = { mediaType: string; data: Buffer };

export type ImageOrientation = "landscape" | "portrait" | "square";

export type ImageMeta = { width: number; height: number; orientation: ImageOrientation };

export { MIN_DIMENSION };

export async function getImageMeta(data: Buffer): Promise<ImageMeta | null> {
  try {
    const { width, height } = await sharp(data).metadata();
    if (!width || !height) return null;
    const ratio = width / height;
    const orientation: ImageOrientation = ratio > 1.15 ? "landscape" : ratio < 0.87 ? "portrait" : "square";
    return { width, height, orientation };
  } catch {
    return null;
  }
}

export function isLargeEnough(meta: ImageMeta): boolean {
  return Math.min(meta.width, meta.height) >= MIN_DIMENSION;
}

// Claude bills vision input roughly by pixel count. planCards() only needs
// enough resolution to judge "does this photo fit this paragraph" — the
// full-size original (upgraded for sharp final rendering) is 10x+ more
// pixels than that judgment call needs, so shrink before it ever goes in
// the request instead of paying vision-token price for print quality.
const PREVIEW_WIDTH = 400;

export async function toPreviewJpeg(data: Buffer): Promise<Buffer> {
  return sharp(data).resize({ width: PREVIEW_WIDTH, withoutEnlargement: true }).jpeg({ quality: 72 }).toBuffer();
}

// Cards composite at a fixed 1080px canvas width, but sources can come in
// upgraded to 1600px+ — that extra detail is invisible once flattened into
// a PNG at card size, it just makes the source fetch/decode/composite
// heavier. Cap right before compositing, independent of the source's
// native resolution (keeps the input's own format, e.g. JPEG stays JPEG).
const RENDER_MAX_WIDTH = 900;

export async function toRenderSize(data: Buffer): Promise<Buffer> {
  return sharp(data).resize({ width: RENDER_MAX_WIDTH, withoutEnlargement: true }).toBuffer();
}

// Exported so the upload endpoint validates against the exact same set
// fetched article images are held to — one list of what this app can
// actually render, used everywhere.
export const ALLOWED_MEDIA_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
]);

export async function fetchImage(url: string): Promise<FetchedImage | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const mediaType = (res.headers.get("content-type") ?? "").split(";")[0].trim();
    if (!ALLOWED_MEDIA_TYPES.has(mediaType)) return null;
    const data = Buffer.from(await res.arrayBuffer());
    return { mediaType, data };
  } catch {
    return null;
  }
}
