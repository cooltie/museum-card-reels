import satori from "satori";
import { Resvg } from "@resvg/resvg-js";
import fs from "node:fs";
import path from "node:path";
import type { Card } from "./types";

const WIDTH = 1080;
const HEIGHT = 1920;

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

async function imageToDataUri(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    const mime = res.headers.get("content-type") ?? "image/jpeg";
    return `data:${mime};base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}

export async function renderCard(
  card: Card,
  sourceLabel: string,
  totalCards: number
): Promise<Buffer> {
  const imageDataUri = card.imageUrl ? await imageToDataUri(card.imageUrl) : null;
  const hasImage = card.template !== "white" && !!imageDataUri;
  const imageOnTop = hasImage && card.template === "image-top";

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
      {hasImage && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={imageDataUri!}
          alt=""
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: WIDTH,
            height: imageOnTop ? HEIGHT * 0.6 : HEIGHT,
            objectFit: "cover",
          }}
        />
      )}
      {hasImage && !imageOnTop && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            backgroundImage:
              "linear-gradient(to top, rgba(0,0,0,0.8) 0%, rgba(0,0,0,0.2) 45%, rgba(0,0,0,0) 65%)",
          }}
        />
      )}
      <div
        style={{
          marginTop: imageOnTop ? HEIGHT * 0.6 : "auto",
          display: "flex",
          flexDirection: "column",
          padding: "72px 64px 140px 64px",
        }}
      >
        <div
          style={{
            fontSize: 52,
            lineHeight: 1.35,
            fontWeight: 700,
            color: card.textColor,
            whiteSpace: "pre-wrap",
          }}
        >
          {card.text}
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          bottom: 40,
          left: 64,
          right: 64,
          display: "flex",
          justifyContent: "space-between",
          fontSize: 24,
          color: card.textColor,
        }}
      >
        <div style={{ display: "flex", opacity: 0.7 }}>{sourceLabel}</div>
        <div style={{ display: "flex", opacity: 0.7 }}>
          {card.index + 1}/{totalCards}
        </div>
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
