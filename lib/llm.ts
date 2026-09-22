import Anthropic from "@anthropic-ai/sdk";
import { fetchImage, getImageMeta, toPreviewJpeg } from "./images";

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

export type LlmCardPlan = {
  index: number;
  text: string;
  imageUrl: string | null;
};

const SYSTEM_PROMPT = `You turn long-form articles into a sequence of short, punchy cards for an Instagram-Reels-style carousel.

Rules:
- Produce exactly the requested number of cards.
- Each card's text is a rewritten (not copy-pasted) paraphrase of one part of the article — 1-3 short sentences, readable on a phone in under 4 seconds.
- Cards must read as a story with a clear beginning, middle, and end, in the article's order. Don't try to cover everything: if the article is long, choose the strongest moments, facts and turning points and let the rest go, rather than squeezing every section into a vague one-line summary. Each card should carry one concrete, specific idea (a name, a number, an event), not a generic overview.
- You are given a numbered list of candidate images as image content blocks, in the same order as their index; some have a caption/alt text from the article — use it together with what you see to match photos to the story. Assign each card the single best-matching image index, or null if none fit. Don't reuse an image on more than one card unless there are more cards than usable images. If more images are usable than cards need, pick the best-matching ones for the story and drop the rest.
- Respond by calling the emit_cards tool only. No prose.`;

export type PlanResult = {
  cards: LlmCardPlan[];
  // The full usable candidate pool the LLM chose from (fetched, size- and
  // junk-filtered) — the review screen offers these as swap options per
  // card, since re-fetching/re-filtering them again would be wasted work.
  candidateImages: string[];
};

export async function planCards(params: {
  title: string;
  text: string;
  images: string[];
  imageHints?: Record<string, string>;
  cardCount: number;
  focus?: string;
}): Promise<PlanResult> {
  const { title, text, images, imageHints = {}, cardCount, focus } = params;

  // We fetch bytes ourselves (some hosts, e.g. Wikimedia, block Anthropic's
  // own URL fetcher). Small images aren't dropped here — they're still
  // usable, just rendered at natural size instead of stretched to fill the
  // frame (see lib/render.tsx) — only undecodable ones are excluded. Cap
  // the fetch pool generously since a chunk of candidates may still fail
  // to fetch or decode.
  const fetchPool = images.slice(0, 40);
  const fetched = await Promise.all(
    fetchPool.map(async (url) => {
      const img = await fetchImage(url);
      if (!img) return null;
      const meta = await getImageMeta(img.data);
      if (!meta) return null;
      return { url, ...img };
    })
  );
  const candidates = fetched.filter((c): c is NonNullable<typeof c> => c !== null).slice(0, 20);

  // The model only needs to judge "does this photo fit this paragraph" —
  // send a cheap small preview here, not the full-size (1600px+) original.
  // candidates[].url (full size) is still what ends up as the card's
  // imageUrl for the actual render later.
  const previews = await Promise.all(candidates.map((img) => toPreviewJpeg(img.data)));

  const imageBlocks = previews.flatMap((preview, i) => [
    {
      type: "text" as const,
      text: `Image #${i}${imageHints[candidates[i].url] ? ` (caption/alt: ${imageHints[candidates[i].url]})` : ""}:`,
    },
    {
      type: "image" as const,
      source: {
        type: "base64" as const,
        media_type: "image/jpeg" as const,
        data: preview.toString("base64"),
      },
    },
  ]);

  const message = await anthropic.messages.create({
    model: "claude-sonnet-5",
    max_tokens: 4096,
    system: SYSTEM_PROMPT,
    tools: [
      {
        name: "emit_cards",
        description: "Return the finished card sequence.",
        input_schema: {
          type: "object",
          properties: {
            cards: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  text: { type: "string" },
                  imageIndex: { type: ["integer", "null"] },
                },
                required: ["text", "imageIndex"],
              },
            },
          },
          required: ["cards"],
        },
      },
    ],
    tool_choice: { type: "tool", name: "emit_cards" },
    messages: [
      {
        role: "user",
        content: [
          {
            type: "text",
            text: `Title: ${title}\n\nTarget card count: ${cardCount}${focus ? `\n\nUser's steer for what to focus on (follow it, but only using what's actually in the article — don't invent content): ${focus}` : ""}\n\nArticle text:\n${text}`,
          },
          ...imageBlocks,
        ],
      },
    ],
  });

  const toolUse = message.content.find((b) => b.type === "tool_use");
  if (!toolUse || toolUse.type !== "tool_use") {
    throw new Error("LLM did not return the expected tool call");
  }

  const parsed = toolUse.input as {
    cards: { text: string; imageIndex: number | null }[];
  };

  return {
    cards: parsed.cards.map((c, i) => ({
      index: i,
      text: c.text,
      imageUrl: c.imageIndex != null ? candidates[c.imageIndex]?.url ?? null : null,
    })),
    candidateImages: candidates.map((c) => c.url),
  };
}
