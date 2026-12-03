import satori from "satori";
import { Resvg } from "@resvg/resvg-js";
import fs from "node:fs";
import path from "node:path";
import type { Card } from "./types";
import { fetchImage, getImageMeta, isLargeEnough, toRenderSize, toSatoriSafe, type FetchedImage } from "./images";
import { STORAGE_DIR } from "./store";
import {
  CARD_WIDTH as WIDTH,
  cardHeight,
  safeInsets,
  imageRect,
  type CardFormat,
  MIN_BAND_IMAGE_HEIGHT,
  FOOTER_CLEARANCE,
  BAND_TEXT_PADDING_TOP,
  BAND_TEXT_PADDING_X,
  BAND_TEXT_PADDING_BOTTOM,
  BAND_TEXT_FONT_SIZE,
  CENTERED_TEXT_FONT_SIZE,
  CENTERED_TEXT_PADDING_X,
  CAPTION_TEXT_FONT_SIZE,
  CAPTION_CHIP_PADDING_Y,
  CAPTION_CHIP_PADDING_X,
  CAPTION_CHIP_RADIUS,
  CAPTION_WRAP_PADDING_TOP,
  CAPTION_WRAP_PADDING_X,
  CAPTION_WRAP_PADDING_BOTTOM,
  FOOTER_FONT_SIZE,
  FOOTER_CHIP_PADDING_Y,
  FOOTER_CHIP_PADDING_X,
  FOOTER_CHIP_RADIUS,
  FOOTER_INSET_X,
  FOOTER_BOTTOM,
} from "./card-layout";

// WCAG "large text" minimum (our card text is well above 18px/24px bold).
const MIN_CONTRAST = 3;

function luminance(hex: string): number {
  const channels = hex.replace("#", "").match(/.{2}/g) ?? ["00", "00", "00"];
  const [r, g, b] = channels.map((h) => {
    const c = parseInt(h, 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a: string, b: string): number {
  const l1 = luminance(a);
  const l2 = luminance(b);
  const [lighter, darker] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (lighter + 0.05) / (darker + 0.05);
}

// Never let user/LLM-picked colors land as (near-)white-on-white or
// black-on-black: fall back to whichever of black/white contrasts more.
function readableTextColor(bg: string, preferred: string): string {
  if (contrastRatio(bg, preferred) >= MIN_CONTRAST) return preferred;
  const white = contrastRatio(bg, "#ffffff");
  const black = contrastRatio(bg, "#111111");
  return white >= black ? "#ffffff" : "#111111";
}

type SatoriFont = {
  name: string;
  data: Buffer;
  weight: 400 | 700;
  style: "normal";
};

let fonts: SatoriFont[] | null = null;

function loadFonts(): SatoriFont[] {
  if (fonts) return fonts;
  const dir = path.join(process.cwd(), "public", "fonts");
  const regularPath = path.join(dir, "Inter-Regular.ttf");
  const boldPath = path.join(dir, "Inter-Bold.ttf");
  if (!fs.existsSync(regularPath) || !fs.existsSync(boldPath)) {
    throw new Error(
      "Missing font files: add Inter-Regular.ttf and Inter-Bold.ttf to public/fonts/ " +
        "(download from fonts.google.com/specimen/Inter) before rendering cards."
    );
  }
  fonts = [
    { name: "Inter", data: fs.readFileSync(regularPath), weight: 400, style: "normal" },
    { name: "Inter", data: fs.readFileSync(boldPath), weight: 700, style: "normal" },
  ];
  return fonts;
}

type Box = { w: number; h: number };
const BAND_IMAGE_KEY = "band-image-box";
type RenderImage = { dataUri: string; fit: "cover" | "scale-down"; natural: Box | null };

const EXT_TO_MEDIA_TYPE: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
};

// A manually-uploaded card image (see app/api/jobs/[id]/uploads/route.ts) is
// stored as a site-relative "/api/uploads/<jobId>/<file>" URL — fine for the
// browser (resolves against the page's own origin), but plain fetch(url)
// here has no origin to resolve against and throws (confirmed: "Failed to
// parse URL from /api/uploads/..."), silently dropping the image from every
// rendered card. Read straight off the disk we already wrote it to instead
// of round-tripping back through our own HTTP server.
function readOwnUpload(url: string): FetchedImage | null {
  const m = url.match(/^\/api\/uploads\/([^/]+)\/([^/]+)$/);
  if (!m) return null;
  const [, jobId, filename] = m;
  const mediaType = EXT_TO_MEDIA_TYPE[filename.split(".").pop()?.toLowerCase() ?? ""];
  if (!mediaType) return null;
  try {
    return { mediaType, data: fs.readFileSync(path.join(STORAGE_DIR, jobId, "uploads", filename)) };
  } catch {
    return null;
  }
}

async function loadRenderImage(url: string): Promise<RenderImage | null> {
  const img = readOwnUpload(url) ?? (await fetchImage(url));
  if (!img) return null;
  const meta = await getImageMeta(img.data);
  const resized = await toSatoriSafe(await toRenderSize(img.data), img.mediaType);
  const dataUri = `data:${resized.mediaType};base64,${resized.data.toString("base64")}`;
  // Below MIN_DIMENSION, stretching/cropping to fill the frame reads as
  // visibly blurry — show it at its natural size instead (letterboxed on
  // bg.color) rather than upscaling it.
  const fit = meta && isLargeEnough(meta) ? "cover" : "scale-down";
  // Pixel size satori will see (after toRenderSize's resize/rotate) — what
  // imageRect() needs to place a zoomed/moved image exactly.
  const renderedMeta = await getImageMeta(resized.data);
  const natural = renderedMeta ? { w: renderedMeta.width, h: renderedMeta.height } : null;
  return { dataUri, fit, natural };
}

// Full URL (protocol stripped, percent-escapes decoded) rather than just the
// hostname, so the footer reads as a recognizable link back to the article.
function decodeSourceUrl(url: string): string {
  const stripped = url.replace(/^https?:\/\//, "");
  try {
    return decodeURI(stripped);
  } catch {
    return stripped;
  }
}

export async function renderCard(card: Card, sourceUrl: string, format?: CardFormat): Promise<Buffer> {
  const HEIGHT = cardHeight(format);
  // Platform-UI zones text must stay out of (all zeros for 4:5).
  const safe = safeInsets(format);
  const sourceLabel = decodeSourceUrl(sourceUrl);
  const rendered = card.imageUrl ? await loadRenderImage(card.imageUrl) : null;
  const imageDataUri = rendered?.dataUri ?? null;
  const imageFit = rendered?.fit ?? "cover";
  // Explicit size/position from imageRect() — the same formula the review
  // preview uses — rather than object-fit + transform: CSS crops to the box
  // *before* a transform scales it, so zooming below 100% would shrink an
  // already-cropped picture instead of revealing the rest of it.
  const naturalSize = rendered?.natural ?? null;
  const placedImage = (box: Box | null) => {
    const rect =
      box && naturalSize
        ? imageRect(box, naturalSize, {
            zoom: card.imageZoom ?? 1,
            x: card.imagePosition?.x,
            y: card.imagePosition?.y,
            small: imageFit === "scale-down",
          })
        : null;
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={imageDataUri!}
        alt=""
        style={
          rect
            ? { position: "absolute", left: rect.left, top: rect.top, width: rect.width, height: rect.height }
            : { position: "absolute", top: 0, left: 0, width: "100%", height: "100%", objectFit: imageFit }
        }
      />
    );
  };
  const hasImage = card.template !== "white" && !!imageDataUri;
  // "band" layouts put the image in a strip with text on a flat bg.color
  // plate below/above it; "full" overlays a Reels-style caption chip
  // (bg.color, hugging the text) directly on the image.
  const isBand = hasImage && (card.template === "image-top" || card.template === "image-bottom");
  const imageOnTop = isBand && card.template === "image-top";
  // The band used to be a fixed 58% of the card regardless of text length,
  // leaving a dead gap of blank bg.color below the image whenever text was
  // short (confirmed: measured ~250px of empty space on a real render).
  // flex:1 below lets it fill whatever the text block doesn't use instead —
  // MIN_BAND_IMAGE_HEIGHT (shared with the review preview) just keeps a very
  // long text from squeezing the photo to nothing.
  const isOverlay = hasImage && !isBand;
  const captionAtTop = card.template === "image-full-top";

  // Every layout's text sits on a literal card.bgColor surface now (a flat
  // plate for band/white, a caption chip for the image overlay) — so one
  // contrast rule covers all of them.
  const textColor = readableTextColor(card.bgColor, card.textColor);

  const textBlock = (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        // In the band layout this is a flex sibling of the image (which now
        // has flex: 1) — shrink: 0 keeps the text at its natural height
        // instead of the image's growth squeezing it down.
        flexShrink: 0,
        // Bottom padding always clears the absolutely-positioned footer
        // (source label) — long text must never run into it.
        // The text plate touches the card's top edge in image-bottom and its
        // bottom edge in image-top — only that side needs the safe inset.
        padding: isBand
          ? `${BAND_TEXT_PADDING_TOP + (imageOnTop ? 0 : safe.top)}px ${BAND_TEXT_PADDING_X + safe.right}px ${
              BAND_TEXT_PADDING_BOTTOM + (imageOnTop ? safe.bottom : 0)
            }px ${BAND_TEXT_PADDING_X}px`
          : "72px 64px 140px 64px",
      }}
    >
      <div
        style={{
          fontSize: isBand ? BAND_TEXT_FONT_SIZE : CENTERED_TEXT_FONT_SIZE,
          lineHeight: 1.35,
          fontWeight: 700,
          color: textColor,
          whiteSpace: "pre-wrap",
        }}
      >
        {card.text}
      </div>
    </div>
  );

  // Plain "white" template (no image at all): text sits vertically centered
  // on the flat bg.color, not pinned to the bottom like the image layouts.
  const centeredTextBlock = (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        padding: `0 ${CENTERED_TEXT_PADDING_X + safe.right}px 0 ${CENTERED_TEXT_PADDING_X}px`,
      }}
    >
      <div
        style={{
          fontSize: CENTERED_TEXT_FONT_SIZE,
          lineHeight: 1.35,
          fontWeight: 700,
          color: textColor,
          whiteSpace: "pre-wrap",
        }}
      >
        {card.text}
      </div>
    </div>
  );

  // Reels-style caption: an opaque, well-rounded chip in the picked
  // bg.color, centered and spanning the card width (not a full-bleed panel
  // stretching over unrelated parts of the image). Bottom-anchored chips
  // need clearance from the footer below them; top-anchored ones just need
  // a margin from the card's top edge.
  const captionChip = (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        padding: captionAtTop
          ? `${CAPTION_WRAP_PADDING_TOP + safe.top}px ${CAPTION_WRAP_PADDING_X + safe.right}px 0 ${CAPTION_WRAP_PADDING_X}px`
          : `0 ${CAPTION_WRAP_PADDING_X + safe.right}px ${CAPTION_WRAP_PADDING_BOTTOM + safe.bottom}px ${CAPTION_WRAP_PADDING_X}px`,
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          width: "100%",
          backgroundColor: card.bgColor,
          borderRadius: CAPTION_CHIP_RADIUS,
          padding: `${CAPTION_CHIP_PADDING_Y}px ${CAPTION_CHIP_PADDING_X}px`,
        }}
      >
        <div
          style={{
            fontSize: CAPTION_TEXT_FONT_SIZE,
            lineHeight: 1.35,
            fontWeight: 700,
            color: textColor,
            whiteSpace: "pre-wrap",
          }}
        >
          {card.text}
        </div>
      </div>
    </div>
  );

  // Band image: the box flexes to fill what the text leaves (min height
  // kept), and clips the zoomed image inside it.
  const bandImage = (bandBox: Box | null) => (
    <div
      key={BAND_IMAGE_KEY}
      style={{
        display: "flex",
        position: "relative",
        overflow: "hidden",
        width: WIDTH,
        flex: 1,
        minHeight: MIN_BAND_IMAGE_HEIGHT,
      }}
    >
      {placedImage(bandBox)}
    </div>
  );

  const footerChip = (label: string) => (
    <div
      style={{
        display: "flex",
        backgroundColor: card.bgColor,
        borderRadius: FOOTER_CHIP_RADIUS,
        padding: `${FOOTER_CHIP_PADDING_Y}px ${FOOTER_CHIP_PADDING_X}px`,
      }}
    >
      <div style={{ display: "flex", fontSize: FOOTER_FONT_SIZE, color: textColor, opacity: 0.85 }}>{label}</div>
    </div>
  );

  const buildElement = (bandBox: Box | null) => (
    <div
      style={{
        width: WIDTH,
        height: HEIGHT,
        display: "flex",
        flexDirection: "column",
        position: "relative",
        overflow: "hidden",
        backgroundColor: card.bgColor,
        fontFamily: "Inter",
      }}
    >
      {isOverlay && placedImage({ w: WIDTH, h: HEIGHT })}
      {isOverlay && (
        <div style={{ display: "flex", flexDirection: "column", marginTop: captionAtTop ? 0 : "auto" }}>
          {captionChip}
        </div>
      )}

      {isBand && (
        // A plain wrapping div (not a Fragment) — satori only renders the
        // first child of a React Fragment, silently dropping the second.
        // height: HEIGHT makes this the full card (it's the only flow
        // child), so the image's flex: 1 below has real slack to fill.
        <div style={{ display: "flex", flexDirection: "column", height: HEIGHT }}>
          {imageOnTop && bandImage(bandBox)}
          {textBlock}
          {!imageOnTop && bandImage(bandBox)}
        </div>
      )}

      {!hasImage && (
        // flex: 1 + justifyContent: center (not margin: "auto 0" centering
        // across the whole fixed-height canvas) — that used to let long text
        // grow symmetrically past both the card's top edge and into the
        // footer at the bottom (confirmed on a real render, forced with
        // ~30 lines of text). paddingBottom reserves the footer's own zone
        // out of the space being centered into, same as every other template.
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            flex: 1,
            justifyContent: "center",
            paddingTop: safe.top,
            paddingBottom: FOOTER_CLEARANCE + safe.bottom,
          }}
        >
          {centeredTextBlock}
        </div>
      )}

      <div
        style={{
          position: "absolute",
          bottom: FOOTER_BOTTOM + safe.bottom,
          left: FOOTER_INSET_X,
          right: FOOTER_INSET_X + safe.right,
          display: "flex",
          justifyContent: "space-between",
        }}
      >
        {footerChip(sourceLabel)}
      </div>
    </div>
  );

  // The band's image strip gets whatever height the text leaves, which only
  // satori's own layout knows — so a band card is laid out once to measure
  // that strip, then rendered for real with the image placed inside it.
  let bandBox: Box | null = null;
  if (isBand) {
    await satori(buildElement(null), {
      width: WIDTH,
      height: HEIGHT,
      fonts: loadFonts(),
      onNodeDetected: (node) => {
        if (node.key === BAND_IMAGE_KEY) bandBox = { w: node.width, h: node.height };
      },
    });
  }

  const svg = await satori(buildElement(bandBox), {
    width: WIDTH,
    height: HEIGHT,
    fonts: loadFonts(),
  });

  const resvg = new Resvg(svg, { fitTo: { mode: "width", value: WIDTH } });
  return Buffer.from(resvg.render().asPng());
}
