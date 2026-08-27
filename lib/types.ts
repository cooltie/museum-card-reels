export type CardTemplate = "image-full" | "image-top" | "white";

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
  status: JobStatus;
  error?: string;
  cards: Card[];
  createdAt: number;
};
