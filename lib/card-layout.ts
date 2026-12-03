// Layout numbers shared between the server-side PNG render (lib/render.tsx,
// via satori/Yoga) and the browser review preview (app/jobs/[id]/page.tsx,
// real DOM/CSS) — two different rendering engines that can't literally share
// one function, but must agree on these exact ratios or the two visibly
// disagree (this has already happened twice: the card's aspect ratio, and
// the band layout's min image height).
export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1350; // 4:5 — Instagram carousel ratio (the default)

// Output formats. Width is always CARD_WIDTH, so every px value below (and
// every *_RATIO, which is px / CARD_WIDTH) stays valid for both — only the
// height and the safe-zone insets change.
export type CardFormat = "4:5" | "9:16";
export const DEFAULT_CARD_FORMAT: CardFormat = "4:5";
export const CARD_FORMATS: CardFormat[] = ["4:5", "9:16"];

// Extra space (px, on top of each template's own padding) that text and the
// footer chip keep clear of, because the platform draws its own UI over the
// image there. 9:16 is TikTok full-screen: tabs on top, username/caption/
// music at the bottom, the like/comment column on the right. Rough numbers
// from TikTok's commonly cited safe zones — not measured against the app.
// Images still bleed under these zones; only text moves.
export type SafeInsets = { top: number; right: number; bottom: number };
export const FORMAT_SPECS: Record<CardFormat, { height: number; safe: SafeInsets; label: string }> = {
  "4:5": { height: CARD_HEIGHT, safe: { top: 0, right: 0, bottom: 0 }, label: "Instagram 4:5" },
  "9:16": { height: 1920, safe: { top: 150, right: 80, bottom: 380 }, label: "TikTok 9:16" },
};

export function cardHeight(format: CardFormat = DEFAULT_CARD_FORMAT): number {
  return FORMAT_SPECS[format].height;
}
export function safeInsets(format: CardFormat = DEFAULT_CARD_FORMAT): SafeInsets {
  return FORMAT_SPECS[format].safe;
}

// Below this, an image-top/image-bottom card's photo has been squeezed to
// nothing by long text (lib/render.tsx's flex: 1 fill).
export const MIN_BAND_IMAGE_HEIGHT = 300;

// Image zoom on top of "cover" fit (1 = just covers the box). Below 1 the
// image shrinks inside the box, with the card's bg color around it — for
// shapes that "cover" would crop too hard (e.g. a wide photo in 9:16).
export const MIN_IMAGE_ZOOM = 0.25;
export const MAX_IMAGE_ZOOM = 3;
// As a fraction of WIDTH (use as cqw), so it holds for every format.
export const MIN_BAND_IMAGE_RATIO = MIN_BAND_IMAGE_HEIGHT / CARD_WIDTH;

// Reserved space above the absolutely-positioned footer (source-link chip)
// that text must never render into. Every other template already builds
// this in via padding on a top/bottom-anchored text block; the "white"
// (no-image) template centers its text across the *whole* card instead, with
// no reservation at all — confirmed: with enough manually-typed text it
// grows symmetrically past both the top edge and into the footer at the
// bottom. Matches the 140px bottom padding the image-full caption chip
// already uses for the same purpose.
export const FOOTER_CLEARANCE = 140;
// CSS quirk: a `padding` percentage — top/bottom included — always resolves
// against the containing block's WIDTH, never its height (unlike `height`/
// `min-height`, which do use height). This box is always a fixed 4:5 ratio
// though, so scaling by CARD_WIDTH still lands on the right pixel value once
// the percentage is applied (uniform scaling: widthScale === heightScale).
// Dividing by CARD_HEIGHT here would silently render short on any box that
// isn't exactly 1350px tall.
export const FOOTER_CLEARANCE_RATIO = FOOTER_CLEARANCE / CARD_WIDTH;

// The band (image-top/image-bottom) layout's text block padding. The review
// preview used a plain, unrelated p-3 (12px bottom) here instead of a real
// reservation — confirmed on a real default (unedited) card: text sat
// essentially flush against the footer chip (measured ~0px gap), on the
// very first card.
// Bottom reuses FOOTER_CLEARANCE rather than a smaller band-specific number:
// a first attempt at a smaller value (96px) turned out to leave only ~19px
// of clearance at full card scale once the footer chip's own height was
// accounted for — technically non-overlapping but not a real safety margin.
// FOOTER_CLEARANCE is the number already proven (by an actual stress test,
// 2000+ characters) to hold up.
export const BAND_TEXT_PADDING_TOP = 48;
export const BAND_TEXT_PADDING_X = 64;
export const BAND_TEXT_PADDING_BOTTOM = FOOTER_CLEARANCE;
// All three as %-of-width (see FOOTER_CLEARANCE_RATIO comment above) —
// including the top/bottom ones, despite the names.
export const BAND_TEXT_PADDING_TOP_RATIO = BAND_TEXT_PADDING_TOP / CARD_WIDTH;
export const BAND_TEXT_PADDING_X_RATIO = BAND_TEXT_PADDING_X / CARD_WIDTH;
export const BAND_TEXT_PADDING_BOTTOM_RATIO = BAND_TEXT_PADDING_BOTTOM / CARD_WIDTH;

// Every pixel value below is the exact number lib/render.tsx passes to
// satori — the review preview (app/jobs/[id]/page.tsx) used its own
// hand-picked Tailwind sizes (text-sm, p-4, rounded-md, …) instead of these,
// which only happen to look right when the preview happens to be displayed
// at 1080px wide. At any other size (the preview scales with viewport height
// — see the review page's own comment on its card frame width) a fixed-px
// class drifts out of proportion with the card, so the downloaded PNG comes
// out with visibly different type sizes / chip padding than what was edited.
// The preview's card frame has `container-type: size` (globals.css) so these
// ratios can be applied there as cqw/cqh — container-query units scale with
// the frame's own rendered size the same way these px values scale with
// CARD_WIDTH/CARD_HEIGHT here, at any display size.
export const BAND_TEXT_FONT_SIZE = 31;
export const BAND_TEXT_FONT_SIZE_RATIO = BAND_TEXT_FONT_SIZE / CARD_WIDTH;

export const CENTERED_TEXT_FONT_SIZE = 31; // "white" (no-image) template
export const CENTERED_TEXT_FONT_SIZE_RATIO = CENTERED_TEXT_FONT_SIZE / CARD_WIDTH;
export const CENTERED_TEXT_PADDING_X = 64;
export const CENTERED_TEXT_PADDING_X_RATIO = CENTERED_TEXT_PADDING_X / CARD_WIDTH;

// Reels-style caption chip (image-full / image-full-top overlay).
export const CAPTION_TEXT_FONT_SIZE = 31;
export const CAPTION_TEXT_FONT_SIZE_RATIO = CAPTION_TEXT_FONT_SIZE / CARD_WIDTH;
export const CAPTION_CHIP_PADDING_Y = 32;
export const CAPTION_CHIP_PADDING_Y_RATIO = CAPTION_CHIP_PADDING_Y / CARD_WIDTH;
export const CAPTION_CHIP_PADDING_X = 36;
export const CAPTION_CHIP_PADDING_X_RATIO = CAPTION_CHIP_PADDING_X / CARD_WIDTH;
export const CAPTION_CHIP_RADIUS = 32;
export const CAPTION_CHIP_RADIUS_RATIO = CAPTION_CHIP_RADIUS / CARD_WIDTH;
// The chip's own outer margin from the card edge — top-anchored (caption at
// top) vs bottom-anchored (needs the same footer clearance as everything
// else, see FOOTER_CLEARANCE above).
export const CAPTION_WRAP_PADDING_TOP = 72;
export const CAPTION_WRAP_PADDING_TOP_RATIO = CAPTION_WRAP_PADDING_TOP / CARD_WIDTH;
export const CAPTION_WRAP_PADDING_X = 48;
export const CAPTION_WRAP_PADDING_X_RATIO = CAPTION_WRAP_PADDING_X / CARD_WIDTH;
export const CAPTION_WRAP_PADDING_BOTTOM = 110;
export const CAPTION_WRAP_PADDING_BOTTOM_RATIO = CAPTION_WRAP_PADDING_BOTTOM / CARD_WIDTH;

// Footer source-link chip.
export const FOOTER_FONT_SIZE = 24;
export const FOOTER_FONT_SIZE_RATIO = FOOTER_FONT_SIZE / CARD_WIDTH;
export const FOOTER_CHIP_PADDING_Y = 4;
export const FOOTER_CHIP_PADDING_Y_RATIO = FOOTER_CHIP_PADDING_Y / CARD_WIDTH;
export const FOOTER_CHIP_PADDING_X = 12;
export const FOOTER_CHIP_PADDING_X_RATIO = FOOTER_CHIP_PADDING_X / CARD_WIDTH;
export const FOOTER_CHIP_RADIUS = 8;
export const FOOTER_CHIP_RADIUS_RATIO = FOOTER_CHIP_RADIUS / CARD_WIDTH;
export const FOOTER_INSET_X = 64; // left/right — resolves against width
export const FOOTER_INSET_X_RATIO = FOOTER_INSET_X / CARD_WIDTH;
// Fraction of WIDTH, applied as cqw (uniform scaling makes that the same
// pixel distance as a height-relative value, and it holds for every format).
export const FOOTER_BOTTOM = 40;
export const FOOTER_BOTTOM_RATIO = FOOTER_BOTTOM / CARD_WIDTH;

// Where a card image sits inside its box (full card, or the band layout's
// image strip) — one formula shared by lib/render.tsx and the review
// preview, in whatever units box/natural are given in.
// Base size: "cover" (fills the box, crops the overflow), or for a small
// image (`small`, see MIN_DIMENSION) its natural size, shrunk only if it
// doesn't fit — never upscaled into blur. `zoom` scales that base; below 1
// the image ends up smaller than the box with the card's bg around it.
// `x`/`y` (0–100) work like CSS object-position: the image's x% point lines
// up with the box's x% point, so 0–100 never opens a gap while the image is
// bigger than the box, and moves it around inside the box when smaller.
export function imageRect(
  box: { w: number; h: number },
  natural: { w: number; h: number },
  { zoom = 1, x = 50, y = 50, small = false }: { zoom?: number; x?: number; y?: number; small?: boolean }
): { left: number; top: number; width: number; height: number } {
  const base = small
    ? Math.min(1, box.w / natural.w, box.h / natural.h)
    : Math.max(box.w / natural.w, box.h / natural.h);
  const width = natural.w * base * zoom;
  const height = natural.h * base * zoom;
  return {
    left: ((box.w - width) * x) / 100,
    top: ((box.h - height) * y) / 100,
    width,
    height,
  };
}
