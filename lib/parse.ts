import { extractFromHtml, type ArticleData } from "@extractus/article-extractor";

export type ParsedSource = {
  title: string;
  text: string;
  images: string[];
};

// Strips tags, keeping paragraph breaks so the LLM sees natural chunks.
function htmlToText(html: string): string {
  return html
    .replace(/<(script|style|video|iframe)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(p|div|h[1-6]|li|br)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{2,}/g, "\n\n")
    .trim();
}

// Wikipedia article HTML links to small pre-generated thumbnails, served
// from thumb.wikimedia.org (or upload.wikimedia.org elsewhere) as
// ".../thumb/a/ab/File.jpg/220px-File.jpg". Asking that same host directly
// for an arbitrary bigger width 400s — it only serves specific cached
// sizes. Special:FilePath?width=N is the documented way to ask MediaWiki
// for "the biggest thumb you've got up to N", and it 302s to whatever
// thumb URL actually exists (or the original, if smaller than N).
const WIKIMEDIA_THUMB_RE =
  /^https?:\/\/(?:upload|thumb)\.wikimedia\.org\/wikipedia\/([a-z0-9.-]+)\/thumb\/[0-9a-f]\/[0-9a-f]{2}\/([^/]+)\/\d+px-[^/?]+(?:\?.*)?$/i;
const TARGET_THUMB_WIDTH = 1600;

// The path segment right after /wikipedia/ says where a file lives: Commons
// ("commons") never allows fair-use uploads — everything there is under a
// free license (CC BY-SA/CC BY/public domain) safe to reuse anywhere. A
// language-specific project ("ru", "en", ...) can host *local* fair-use
// files instead, licensed only for use inside that one Wikipedia article —
// not for reuse elsewhere. Returns null to drop anything we can't clear.
function upgradeWikimediaThumb(url: string): string | null {
  const m = url.match(WIKIMEDIA_THUMB_RE);
  if (!m) return url; // not a Wikimedia thumb at all (some other site's image)
  const [, project, filename] = m;
  if (project !== "commons") return null;
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${filename}?width=${TARGET_THUMB_WIDTH}`;
}

function extractImages(html: string, baseUrl: string): string[] {
  const urls: string[] = [];
  const re = /<img[^>]+src=["']([^"']+)["']/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    urls.push(m[1]);
  }
  return (
    [...new Set(urls)]
      // resolve relative / protocol-relative srcs (e.g. Wikipedia's "//upload...")
      // against the article URL, since Claude's image fetcher needs absolute URLs
      .map((u) => {
        try {
          return new URL(u, baseUrl).toString();
        } catch {
          return null;
        }
      })
      .filter((u): u is string => u !== null)
      // drop obvious icons/tracking pixels and formats Claude vision won't accept
      .filter((u) => !/icon|logo|sprite|pixel|1x1/i.test(u))
      .filter((u) => !/\.svg(\?|$)/i.test(u))
      .map(upgradeWikimediaThumb)
      .filter((u): u is string => u !== null)
  );
}

// Below this, the Readability-style extraction is treated as having failed
// to find the article's images (not just "this article has few photos").
// Seen on real sites: a WordPress layout puts images in sibling/floated
// blocks the "main content" heuristic doesn't credit as content, and
// content.length ends up 0 or 1 even though the page has dozens.
const MIN_CONTENT_IMAGES = 3;

function toParsedSource(article: ArticleData | null, url: string, rawHtml: string): ParsedSource {
  if (!article || !article.content) {
    throw new Error("Could not extract article content from URL");
  }

  const contentImages = extractImages(article.content, url);
  // Fall back to scanning the whole raw page — broader (picks up nav/footer
  // noise too), but the LLM only ever assigns a candidate that actually
  // matches a card's text, so extra irrelevant ones just go unused rather
  // than corrupting a pick.
  const images =
    contentImages.length >= MIN_CONTENT_IMAGES
      ? contentImages
      : [...new Set([...contentImages, ...extractImages(rawHtml, url)])];

  if (article.image) {
    try {
      const abs = upgradeWikimediaThumb(new URL(article.image, url).toString());
      if (abs && !images.includes(abs)) images.unshift(abs);
    } catch {
      // ignore malformed lead image url
    }
  }

  return {
    title: article.title ?? url,
    text: htmlToText(article.content),
    images,
  };
}

// Fetches the page ourselves (rather than extract(url)'s internal fetch) so
// the raw HTML is in hand for the image fallback above, not just discarded
// after Readability's pass over it.
export async function parseSource(url: string): Promise<ParsedSource> {
  const res = await fetch(url);
  const html = await res.text();
  return parseHtml(html, url);
}

// Same extraction, from HTML already in hand — lets a caller cache the raw
// page fetch and re-run extraction (which can change, e.g. image filtering)
// without re-fetching the page or a stale cached ParsedSource going stale.
export async function parseHtml(html: string, url: string): Promise<ParsedSource> {
  const article = await extractFromHtml(html, url);
  return toParsedSource(article, url, html);
}
