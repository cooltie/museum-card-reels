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

function extractImages(html: string): string[] {
  const urls: string[] = [];
  const re = /<img[^>]+src=["']([^"']+)["']/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    urls.push(m[1]);
  }
  // de-dupe, drop obvious icons/tracking pixels by filename hint
  return [...new Set(urls)].filter(
    (u) => !/icon|logo|sprite|pixel|1x1/i.test(u)
  );
}

export async function parseSource(url: string): Promise<ParsedSource> {
  const article = await extract(url);
  if (!article || !article.content) {
    throw new Error("Could not extract article content from URL");
  }

  const images = extractImages(article.content);
  if (article.image && !images.includes(article.image)) {
    images.unshift(article.image);
  }

  return {
    title: article.title ?? url,
    text: htmlToText(article.content),
    images,
  };
}
