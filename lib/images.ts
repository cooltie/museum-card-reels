// Some sites (e.g. Wikimedia) block server-side fetchers used by LLM
// providers' own "fetch this URL" image support, even though they're
// reachable from here. So we always fetch images ourselves and pass bytes
// along, both to the LLM (base64) and to the renderer (data URI).

export type FetchedImage = { mediaType: string; data: Buffer };

const ALLOWED_MEDIA_TYPES = new Set([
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
