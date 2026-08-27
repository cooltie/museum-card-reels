import Anthropic from "@anthropic-ai/sdk";
import { fetchImage } from "./images";

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

export type LlmCardPlan = {
  index: number;
  text: string;
  imageIndex: number | null;
};

const SYSTEM_PROMPT = `You turn long-form articles into a sequence of short, punchy cards for an Instagram-Reels-style carousel.

Rules:
- Produce exactly the requested number of cards.
- Each card's text is a rewritten (not copy-pasted) paraphrase of one part of the article — 1-3 short sentences, readable on a phone in under 4 seconds.
- Cards must read as a sequence with a clear beginning, middle, and end, covering the article in order.
- You are given a numbered list of candidate images as image content blocks, in the same order as their index. Assign each card the single best-matching image index, or null if none fit. Don't reuse an image on more than one card unless there are more cards than usable images. If more images are usable than cards need, pick the best-matching ones for the story and drop the rest.
- Respond by calling the emit_cards tool only. No prose.`;

export async function planCards(params: {
  title: string;
  text: string;
  images: string[];
  cardCount: number;
}): Promise<LlmCardPlan[]> {
  const { title, text, images, cardCount } = params;

  // Cap candidate images sent to the model to keep the request reasonably sized.
  // We fetch bytes ourselves (some hosts, e.g. Wikimedia, block Anthropic's own
  // URL fetcher) and keep each image's original index for the imageIndex map-back.
  const candidateImages = images.slice(0, 20);
  const fetched = await Promise.all(candidateImages.map((url) => fetchImage(url)));

  const imageBlocks = fetched.flatMap((img, i) =>
    img
      ? [
          { type: "text" as const, text: `Image #${i}:` },
          {
            type: "image" as const,
            source: {
              type: "base64" as const,
              media_type: img.mediaType as
                | "image/jpeg"
                | "image/png"
                | "image/gif"
                | "image/webp",
              data: img.data.toString("base64"),
            },
          },
        ]
      : []
  );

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
            text: `Title: ${title}\n\nTarget card count: ${cardCount}\n\nArticle text:\n${text}`,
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

  return parsed.cards.map((c, i) => ({
    index: i,
    text: c.text,
    imageIndex:
      c.imageIndex != null && candidateImages[c.imageIndex]
        ? c.imageIndex
        : null,
  }));
}
