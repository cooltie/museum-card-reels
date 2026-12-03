import type { CardFormat } from "./card-layout";

export type CardTemplate = "image-full" | "image-full-top" | "image-top" | "image-bottom" | "white";

export type Card = {
  id: string;
  index: number;
  text: string;
  imageUrl: string | null; // source image, absolute URL
  renderUrl: string | null; // rendered PNG, served from /api/files
  template: CardTemplate;
  textColor: string;
  bgColor: string;
  // Crop focus for a "cover"-fitted image, as CSS object-position percents
  // (0–100 per axis). Absent/null = centered. Reset when the image changes.
  imagePosition?: { x: number; y: number } | null;
  // Scale on top of cover fit, MIN_IMAGE_ZOOM–MAX_IMAGE_ZOOM. Absent/null = 1.
  // Applied around the imagePosition point, so position stays a valid
  // object-position (0–100 never shows a gap at any zoom).
  imageZoom?: number | null;
};

export type JobStatus =
  | "parsing"
  | "processing"
  | "ready"
  | "rendering"
  | "done"
  | "error";

export type Job = {
  id: string;
  sourceUrl: string;
  sourceTitle: string;
  cardCount: number;
  // Optional user steer for the LLM, e.g. "focus on the architecture, skip
  // the auction history" — passed through to the card-planning prompt.
  focus?: string;
  // Output size — "4:5" (Instagram) when absent. Picked on the review screen.
  format?: CardFormat;
  status: JobStatus;
  error?: string;
  cards: Card[];
  // Every usable image the article had (already fetched, filtered, sized) —
  // lets the review screen offer "swap this card's image" without a re-fetch
  // or another LLM call.
  availableImages: string[];
  createdAt: number;
};
