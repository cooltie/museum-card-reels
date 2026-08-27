import { extract } from "@extractus/article-extractor";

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
  );
}

export async function parseSource(url: string): Promise<ParsedSource> {
  const article = await extract(url);
  if (!article || !article.content) {
    throw new Error("Could not extract article content from URL");
  }

  const images = extractImages(article.content, url);
  if (article.image) {
    try {
      const abs = new URL(article.image, url).toString();
      if (!images.includes(abs)) images.unshift(abs);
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
