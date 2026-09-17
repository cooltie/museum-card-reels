import satori from "satori";
import { Resvg } from "@resvg/resvg-js";
import fs from "node:fs";
import path from "node:path";
import type { Card } from "./types";
import { fetchImage, getImageMeta, isLargeEnough, toRenderSize } from "./images";

// Instagram/TikTok carousel ratio (4:5) — NOT the 9:16 Stories/Reels ratio.
// A carousel's first slide sets the ratio for the whole post, so this must
// stay consistent across every card.
const WIDTH = 1080;
const HEIGHT = 1350;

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

type RenderImage = { dataUri: string; fit: "cover" | "scale-down" };

async function loadRenderImage(url: string): Promise<RenderImage | null> {
  const img = await fetchImage(url);
  if (!img) return null;
  const meta = await getImageMeta(img.data);
  const resized = await toRenderSize(img.data);
  const dataUri = `data:${img.mediaType};base64,${resized.toString("base64")}`;
  // Below MIN_DIMENSION, stretching/cropping to fill the frame reads as
  // visibly blurry — show it at its natural size instead (letterboxed on
  // bg.color) rather than upscaling it.
  const fit = meta && isLargeEnough(meta) ? "cover" : "scale-down";
  return { dataUri, fit };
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

export async function renderCard(
  card: Card,
  sourceUrl: string,
  totalCards: number
): Promise<Buffer> {
  const sourceLabel = decodeSourceUrl(sourceUrl);
  const rendered = card.imageUrl ? await loadRenderImage(card.imageUrl) : null;
  const imageDataUri = rendered?.dataUri ?? null;
  const imageFit = rendered?.fit ?? "cover";
  const hasImage = card.template !== "white" && !!imageDataUri;
  // "band" layouts put the image in its own 58% strip with text on a flat
  // bg.color plate below/above it; "full" overlays a Reels-style caption
  // chip (bg.color, hugging the text) directly on the image.
  const isBand = hasImage && (card.template === "image-top" || card.template === "image-bottom");
  const imageOnTop = isBand && card.template === "image-top";
  const bandHeight = HEIGHT * 0.58;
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
        // Bottom padding always clears the absolutely-positioned footer
        // (source label / page count) — long text must never run into it.
        padding: isBand ? "48px 64px 96px 64px" : "72px 64px 140px 64px",
      }}
    >
      <div
        style={{
          fontSize: isBand ? 42 : 52,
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
    <div style={{ display: "flex", flexDirection: "column", padding: "0 64px" }}>
      <div
        style={{
          fontSize: 52,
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
        padding: captionAtTop ? "72px 48px 0 48px" : "0 48px 110px 48px",
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          width: "100%",
          backgroundColor: card.bgColor,
          borderRadius: 32,
          padding: "32px 36px",
        }}
      >
        <div
          style={{
            fontSize: 44,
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

  const footerChip = (label: string) => (
    <div style={{ display: "flex", backgroundColor: card.bgColor, borderRadius: 8, padding: "4px 12px" }}>
      <div style={{ display: "flex", fontSize: 24, color: textColor, opacity: 0.85 }}>{label}</div>
    </div>
  );

  const element = (
    <div
      style={{
        width: WIDTH,
        height: HEIGHT,
        display: "flex",
        flexDirection: "column",
        position: "relative",
        backgroundColor: card.bgColor,
        fontFamily: "Inter",
      }}
    >
      {isOverlay && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={imageDataUri!}
          alt=""
          style={{ position: "absolute", top: 0, left: 0, width: WIDTH, height: HEIGHT, objectFit: imageFit }}
        />
      )}
      {isOverlay && (
        <div style={{ display: "flex", flexDirection: "column", marginTop: captionAtTop ? 0 : "auto" }}>
          {captionChip}
        </div>
      )}

      {isBand && (
        // A plain wrapping div (not a Fragment) — satori only renders the
        // first child of a React Fragment, silently dropping the second.
        <div style={{ display: "flex", flexDirection: "column" }}>
          {imageOnTop && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={imageDataUri!}
              alt=""
              style={{ display: "flex", width: WIDTH, height: bandHeight, objectFit: imageFit }}
            />
          )}
          {textBlock}
          {!imageOnTop && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={imageDataUri!}
              alt=""
              style={{ display: "flex", width: WIDTH, height: bandHeight, objectFit: imageFit }}
            />
          )}
        </div>
      )}

      {!hasImage && (
        <div style={{ display: "flex", flexDirection: "column", margin: "auto 0" }}>{centeredTextBlock}</div>
      )}

      <div
        style={{
          position: "absolute",
          bottom: 40,
          left: 64,
          right: 64,
          display: "flex",
          justifyContent: "space-between",
        }}
      >
        {footerChip(sourceLabel)}
        {footerChip(`${card.index + 1}/${totalCards}`)}
      </div>
    </div>
  );

  const svg = await satori(element, {
    width: WIDTH,
    height: HEIGHT,
    fonts: loadFonts(),
  });

  const resvg = new Resvg(svg, { fitTo: { mode: "width", value: WIDTH } });
  return Buffer.from(resvg.render().asPng());
}
