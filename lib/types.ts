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
  status: JobStatus;
  error?: string;
  cards: Card[];
  // Every usable image the article had (already fetched, filtered, sized) —
  // lets the review screen offer "swap this card's image" without a re-fetch
  // or another LLM call.
  availableImages: string[];
  createdAt: number;
};
