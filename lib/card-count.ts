// ~1 card per 350 words of article, kept inside what the slider allows.
export const MIN_CARDS = 5;
export const MAX_CARDS = 12;
export const DEFAULT_CARDS = 7;
const WORDS_PER_CARD = 350;

export function suggestCardCount(words: number): number {
  return Math.min(MAX_CARDS, Math.max(MIN_CARDS, Math.round(words / WORDS_PER_CARD)));
}
