"use client";

import { use, useEffect, useRef, useState } from "react";
import JSZip from "jszip";
import { MIN_DIMENSION } from "@/lib/constants";
import {
  CARD_WIDTH,
  CARD_HEIGHT,
  MIN_BAND_IMAGE_RATIO,
  FOOTER_CLEARANCE_RATIO,
  BAND_TEXT_PADDING_TOP_RATIO,
  BAND_TEXT_PADDING_X_RATIO,
  BAND_TEXT_PADDING_BOTTOM_RATIO,
  BAND_TEXT_FONT_SIZE_RATIO,
  CENTERED_TEXT_FONT_SIZE_RATIO,
  CENTERED_TEXT_PADDING_X_RATIO,
  CAPTION_TEXT_FONT_SIZE_RATIO,
  CAPTION_CHIP_PADDING_Y_RATIO,
  CAPTION_CHIP_PADDING_X_RATIO,
  CAPTION_CHIP_RADIUS_RATIO,
  CAPTION_WRAP_PADDING_TOP_RATIO,
  CAPTION_WRAP_PADDING_X_RATIO,
  CAPTION_WRAP_PADDING_BOTTOM_RATIO,
  FOOTER_FONT_SIZE_RATIO,
  FOOTER_CHIP_PADDING_Y_RATIO,
  FOOTER_CHIP_PADDING_X_RATIO,
  FOOTER_CHIP_RADIUS_RATIO,
  FOOTER_INSET_X_RATIO,
  FOOTER_BOTTOM_RATIO,
} from "@/lib/card-layout";

// This box's frame (.go-cardframe) has `container-type: size`, so `cqw`/`cqh`
// scale with its own rendered width/height — turning a lib/render.tsx pixel
// value (defined against CARD_WIDTH/CARD_HEIGHT) into the equivalent
// container-relative size is just "what fraction of 1080/1350 was that".
const cqw = (ratio: number) => `${ratio * 100}cqw`;
const cqh = (ratio: number) => `${ratio * 100}cqh`;
import type { Card, CardTemplate, Job } from "@/lib/types";

const POLL_MS = 1500;

export default function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [job, setJob] = useState<Job | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [approving, setApproving] = useState(false);
  const [reviewIndex, setReviewIndex] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [zipping, setZipping] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;

    async function poll() {
      const res = await fetch(`/api/jobs/${id}`, { cache: "no-store" }).catch(() => null);
      if (cancelled) return;

      // A gone job (expired past its 1-hour TTL, or a bad id) will never
      // come back — stop and say so instead of polling it forever. Any
      // other failure (network blip, dev server mid-restart) is transient:
      // keep retrying instead of silently going quiet on the user.
      if (res?.status === 404) {
        setNotFound(true);
        return;
      }
      if (res?.ok) {
        const data: Job = await res.json();
        if (cancelled) return;
        setJob(data);
        // Stop once the job reaches a state that only changes through this
        // tab's own actions (edits, approve) — nothing external updates it
        // further, so continuing to poll here is pure waste.
        const isTerminal = data.status === "done" || data.status === "error" || data.status === "ready";
        if (isTerminal) return;
      }
      timer = setTimeout(poll, POLL_MS);
    }
    poll();

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [id]);

  // The UI updates instantly; the server copy is synced once edits pause —
  // one PATCH per card per burst instead of one per keystroke / color-drag tick.
  const pending = useRef(new Map<string, Partial<Card>>());
  const flushTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  function flushPatches() {
    clearTimeout(flushTimer.current);
    const batch = [...pending.current];
    pending.current.clear();
    return Promise.all(
      batch.map(([cardId, patch]) =>
        fetch(`/api/jobs/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cardId, ...patch }),
        })
      )
    );
  }

  async function updateCard(cardId: string, patch: Partial<Card>) {
    if (!job) return;
    // Functional form: uploadImage() calls this right after its own
    // setJob(prev => ...) that appends to availableImages — building off
    // the closed-over `job` here instead would silently drop that append
    // (this setJob would still be applied last, replacing it with stale data).
    setJob((prev) =>
      prev ? { ...prev, cards: prev.cards.map((c) => (c.id === cardId ? { ...c, ...patch } : c)) } : prev
    );
    pending.current.set(cardId, { ...pending.current.get(cardId), ...patch });
    clearTimeout(flushTimer.current);
    flushTimer.current = setTimeout(flushPatches, 400);
  }

  async function uploadImage(cardId: string, currentTemplate: CardTemplate, file: File) {
    setUploading(true);
    setUploadError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`/api/jobs/${id}/uploads`, { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Upload failed");
      setJob((prev) => (prev ? { ...prev, availableImages: [...prev.availableImages, data.url] } : prev));
      await updateCard(cardId, {
        imageUrl: data.url,
        template: currentTemplate === "white" ? "image-full" : currentTemplate,
      });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : String(err));
    } finally {
      setUploading(false);
    }
  }

  async function approve() {
    setApproving(true);
    await flushPatches(); // the render must see the latest edits
    const res = await fetch(`/api/jobs/${id}/render`, { method: "POST" });
    const data = await res.json();
    setJob(data);
    setApproving(false);
  }

  if (notFound) {
    return (
      <Centered>
        <p className="go-lead">This job wasn&apos;t found — it may have expired.</p>
        <p className="go-note mt-1">Jobs are deleted 1 hour after creation.</p>
        <a href="/create" className="go-btn mt-6">
          Start a new one
        </a>
      </Centered>
    );
  }

  if (!job) {
    return (
      <Centered>
        <HexLoader />
        <p className="go-lead">Loading…</p>
      </Centered>
    );
  }

  if (job.status === "error") {
    return <Centered><p className="go-lead">Error: {job.error}</p></Centered>;
  }

  if (job.status === "parsing" || job.status === "processing") {
    return (
      <Centered>
        <HexLoader />
        <p className="go-lead">
          {job.status === "parsing" ? "Reading the article…" : "Putting the cards together…"}
        </p>
        <p className="go-note mt-2">This takes about a minute.</p>
      </Centered>
    );
  }

  if (job.status === "rendering") {
    return (
      <Centered>
        <HexLoader />
        <p className="go-lead">Rendering images…</p>
      </Centered>
    );
  }

  if (job.status === "done") {
    const sorted = job.cards.slice().sort((a, b) => a.index - b.index);
    return (
      <main className="flex flex-1 flex-col px-5 py-10">
        <div className="mx-auto w-full max-w-sm">
          <div className="mb-6 flex items-center justify-between gap-3">
            <h1 className="go-h1">Done</h1>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setJob((prev) => (prev ? { ...prev, status: "ready" } : prev))}
                className="go-btn go-btn-sm go-btn-outline"
              >
                Edit
              </button>
              <button
                onClick={() => {
                  setZipping(true);
                  downloadAllZipped(sorted).finally(() => setZipping(false));
                }}
                disabled={zipping}
                className="go-btn go-btn-sm"
              >
                {zipping ? "Zipping…" : "Download all"}
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {sorted
              .map((card) => (
                <div key={card.id} className="relative overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={card.renderUrl ?? ""}
                    alt={`Card ${card.index + 1}`}
                    className="aspect-[4/5] w-full object-cover"
                  />
                  <a
                    href={card.renderUrl ?? "#"}
                    download={`card-${card.index + 1}.png`}
                    aria-label={`Download card ${card.index + 1}`}
                    className="absolute bottom-2 right-2 flex h-9 w-9 items-center justify-center rounded-full bg-black text-white"
                  >
                    <DownloadIcon />
                  </a>
                </div>
              ))}
          </div>
        </div>
      </main>
    );
  }

  // status === "ready" — review/edit screen
  const sortedCards = job.cards.slice().sort((a, b) => a.index - b.index);
  const activeIndex = Math.min(reviewIndex, sortedCards.length - 1);
  const card = sortedCards[activeIndex];

  return (
    <main className="flex flex-1 flex-col gap-6 px-5 py-8 lg:flex-row lg:items-start lg:justify-center lg:gap-10">
      <div className="lg:w-52 lg:flex-shrink-0">
        <h1 className="go-h1">Review your cards</h1>
        <a
          href={job.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="go-link mt-1 block break-all text-sm"
        >
          {decodeSourceUrl(job.sourceUrl)}
        </a>
      </div>

      <div className="flex flex-col items-center gap-3">
        <div className="flex w-full max-w-[360px] items-center justify-between">
          <button
            onClick={() => setReviewIndex((i) => Math.max(0, i - 1))}
            disabled={activeIndex === 0}
            aria-label="Previous card"
            className="go-round"
          >
            <ArrowIcon direction="left" />
          </button>
          <p className="go-note">
            Card {activeIndex + 1} of {sortedCards.length}
          </p>
          <button
            onClick={() => setReviewIndex((i) => Math.min(sortedCards.length - 1, i + 1))}
            disabled={activeIndex === sortedCards.length - 1}
            aria-label="Next card"
            className="go-round"
          >
            <ArrowIcon direction="right" />
          </button>
        </div>

        {/* Width (not height) is the constrained dimension: aspect-ratio then
            always derives a true CARD_WIDTH:CARD_HEIGHT box on any viewport —
            a fixed h-[65vh]+max-w-full used to fight each other on narrow
            screens (confirmed: measured 0.635 instead of 0.8). 65 is just the
            target height in vh at desktop widths, translated to a width via
            the card's own ratio.
            The width cap is calc(100vw - 40px) (page's own px-5, ×2), not a
            plain "100%": this div's parent has no explicit width (it just
            hugs its content), and a *percentage* width here — 100% of an
            auto-sized flex parent — left that parent's own intrinsic-size
            calculation ambiguous, which one real desktop measurement showed
            resolving to 1304px wide (pure blank flex space) instead of
            hugging the ~520px card, breaking the 3-column centering
            (confirmed via getBoundingClientRect on the actual page). A
            viewport-relative cap sidesteps that parent entirely. */}
        <div
          className="go-cardframe"
          style={{
            aspectRatio: `${CARD_WIDTH} / ${CARD_HEIGHT}`,
            width: `min(${65 * (CARD_WIDTH / CARD_HEIGHT)}vh, calc(100vw - 40px))`,
          }}
        >
          <CardPreview
            card={card}
            sourceUrl={job.sourceUrl}
            onTextChange={(text) => updateCard(card.id, { text })}
          />
        </div>
      </div>

      <div className="go-plate flex flex-col gap-4 lg:w-72 lg:flex-shrink-0">
        <div className="flex flex-col gap-1">
          <span className="go-label">Layout</span>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["image-full", "Image, text over it"],
                ["image-full-top", "Image, text bubble on top"],
                ["image-top", "Image on top, text below"],
                ["image-bottom", "Image on bottom, text above"],
                ["white", "Text only, flat background"],
              ] as [CardTemplate, string][]
            )
              .filter(([value]) => card.imageUrl || value === "white")
              .map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => updateCard(card.id, { template: value })}
                  aria-label={label}
                  aria-pressed={card.template === value}
                  title={label}
                  className="go-tile h-[52px] w-[52px]"
                >
                  <LayoutIcon variant={value} />
                </button>
              ))}
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <span className="go-label">Image</span>
          <div className="grid grid-cols-4 gap-2">
            {job.availableImages.map((url) => (
              <button
                key={url}
                onClick={() =>
                  updateCard(card.id, {
                    imageUrl: url,
                    template: card.template === "white" ? "image-full" : card.template,
                  })
                }
                aria-label="Use this image"
                aria-pressed={card.imageUrl === url}
                className="go-tile go-tile-img aspect-square"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt="" className="h-full w-full object-cover" />
              </button>
            ))}

            <label
              aria-label="Upload an image"
              className={`go-label flex aspect-square cursor-pointer flex-col items-center justify-center gap-0.5 bg-white/60 text-[10px] ${
                uploading ? "opacity-50" : ""
              }`}
            >
              <UploadIcon />
              {uploading ? "…" : "Upload"}
              <input
                type="file"
                accept="image/jpeg,image/png,image/gif,image/webp"
                disabled={uploading}
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) uploadImage(card.id, card.template, file);
                }}
              />
            </label>
          </div>
          {uploadError && <p className="text-xs text-terracotta">{uploadError}</p>}
          <p className="text-[10px] text-indigo">JPEG/PNG/WebP/GIF, up to 10MB</p>
        </div>

        <ColorField
          label="Text color"
          value={card.textColor}
          onChange={(textColor) => updateCard(card.id, { textColor })}
        />
        <ColorField
          label="Background"
          value={card.bgColor}
          onChange={(bgColor) => updateCard(card.id, { bgColor })}
        />

        <button
          onClick={approve}
          disabled={approving}
          className="go-btn mt-4 w-full"
        >
          {approving && <HexLoader size={20} outline="#ffffff" className="" />}
          {approving ? "Generating…" : "Approve & generate"}
        </button>
      </div>
    </main>
  );
}

// Grows with its content instead of scrolling — a fixed row count either
// clips long text or leaves a scrollbar sliver, neither of which belongs on
// a card preview.
function AutoTextarea({
  value,
  onChange,
  color,
  fontSize,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  color: string;
  // cqw string (e.g. "3.889cqw") — matches lib/render.tsx's fontSize for
  // this template exactly, scaled to however big the preview is displayed.
  fontSize: string;
  className?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const resize = () => {
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    };
    resize();
    // fontSize is in cqw (container-query units, see .go-cardframe's
    // container-type in globals.css) — its actual px value, and so this
    // textarea's wrap width and scrollHeight, only settle once the browser
    // finishes resolving container queries, which lands in a layout pass
    // *after* this effect's own synchronous resize() call (confirmed: read
    // straight after resize(), scrollHeight/offsetHeight measured 0). A
    // ResizeObserver re-fires whenever the element's actual box size changes
    // for any reason — including that later container-query pass, and any
    // later window resize — so it self-corrects instead of guessing a delay.
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [value]);

  // Focus with the caret already blinking at the end of the text, so it's
  // obvious at a glance — without hovering or clicking first — that this
  // is editable, not just a label.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);

  return (
    <textarea
      ref={ref}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      rows={1}
      className={`cursor-text resize-none overflow-hidden border-none bg-transparent font-bold outline-none ${className ?? ""}`}
      style={{ color, fontSize, lineHeight: 1.35 }}
    />
  );
}

// Client-side approximation of lib/render.tsx's layout, editable in place —
// no separate textarea duplicating the same text elsewhere on the page.
function CardPreview({
  card,
  sourceUrl,
  onTextChange,
}: {
  card: Card;
  sourceUrl: string;
  onTextChange: (text: string) => void;
}) {
  const hasImage = card.template !== "white" && !!card.imageUrl;
  const isBand = hasImage && (card.template === "image-top" || card.template === "image-bottom");
  const imageOnTop = isBand && card.template === "image-top";
  const captionAtTop = card.template === "image-full-top";

  // Below MIN_DIMENSION on its shorter side, an image reads as visibly
  // blurry when stretched/cropped to fill its band or the full frame — show
  // it at natural size instead (letterboxed on bg.color), same as the final
  // PNG render (lib/render.tsx). Unknown until the <img> itself loads.
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [trackedImageUrl, setTrackedImageUrl] = useState(card.imageUrl);
  if (card.imageUrl !== trackedImageUrl) {
    setTrackedImageUrl(card.imageUrl);
    setNaturalSize(null);
  }
  const isSmallImage = !!naturalSize && Math.min(naturalSize.w, naturalSize.h) < MIN_DIMENSION;
  const imageFitClass = isSmallImage ? "object-scale-down" : "object-cover";
  const onImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) =>
    setNaturalSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight });

  // Text size matches lib/render.tsx's fontSize for this exact template — a
  // fixed text-sm (14px) here used to look right only when the preview
  // frame happened to be ~1080px wide; cqw scales with however big the
  // frame is actually displayed (see card-layout.ts's comment on these
  // ratios, and .go-cardframe's container-type in globals.css).
  const textFontSizeRatio = !hasImage
    ? CENTERED_TEXT_FONT_SIZE_RATIO
    : isBand
    ? BAND_TEXT_FONT_SIZE_RATIO
    : CAPTION_TEXT_FONT_SIZE_RATIO;

  const textArea = (
    <AutoTextarea
      key={card.id}
      value={card.text}
      onChange={onTextChange}
      color={card.textColor}
      fontSize={cqw(textFontSizeRatio)}
      className="w-full"
    />
  );

  // Same source label shown by the final PNG render (lib/render.tsx) — the
  // full URL (protocol stripped) rather than just the hostname, so it's
  // recognizable as a link back to the article, not just a domain. Decoded
  // so Cyrillic/etc. titles read as text, not %D0%91%D0... escapes.
  const sourceLabel = decodeSourceUrl(sourceUrl);

  // Pinned to the card's bottom edge regardless of layout — same as
  // lib/render.tsx's absolutely-positioned footer — so it never drifts up
  // with short text. Pill chips (not plain text) so it stays legible
  // whether it lands over an image or a flat background. Inset/size all in
  // cqw/cqh (left/right and the chip's own box resolve against width, bottom
  // against height — same split lib/render.tsx's footer uses).
  const footer = (
    <div
      className="absolute flex items-center justify-between gap-2"
      style={{ left: cqw(FOOTER_INSET_X_RATIO), right: cqw(FOOTER_INSET_X_RATIO), bottom: cqh(FOOTER_BOTTOM_RATIO) }}
    >
      <div
        className="truncate opacity-85"
        style={{
          backgroundColor: card.bgColor,
          color: card.textColor,
          fontSize: cqw(FOOTER_FONT_SIZE_RATIO),
          borderRadius: cqw(FOOTER_CHIP_RADIUS_RATIO),
          padding: `${cqw(FOOTER_CHIP_PADDING_Y_RATIO)} ${cqw(FOOTER_CHIP_PADDING_X_RATIO)}`,
        }}
      >
        {sourceLabel}
      </div>
    </div>
  );

  let content: React.ReactNode;

  if (!hasImage) {
    // paddingBottom reserves the same footer-clearance zone lib/render.tsx
    // does (as a %, since this box's pixel height varies with viewport) —
    // plain justify-center with no reservation let long text grow past both
    // the card's top edge and into the footer at the bottom (confirmed).
    content = (
      <div
        className="flex h-full w-full flex-col justify-center"
        style={{
          backgroundColor: card.bgColor,
          padding: `0 ${cqw(CENTERED_TEXT_PADDING_X_RATIO)}`,
          paddingBottom: `${FOOTER_CLEARANCE_RATIO * 100}%`,
        }}
      >
        {textArea}
      </div>
    );
  } else if (isBand) {
    // Matches lib/render.tsx's band layout exactly: the image flexes to
    // fill whatever the text doesn't need (min-height from the same shared
    // MIN_BAND_IMAGE_RATIO, not a hand-matched copy of it) — a fixed h-[58%]
    // here used to leave this preview showing a different crop/gap than the
    // real PNG whenever text was short.
    const imageEl = (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={card.imageUrl!}
        alt=""
        onLoad={onImageLoad}
        className={`w-full flex-1 ${imageFitClass}`}
        style={{ minHeight: `${MIN_BAND_IMAGE_RATIO * 100}%` }}
      />
    );
    const textEl = (
      <div
        className="flex flex-shrink-0 flex-col justify-start"
        style={{
          backgroundColor: card.bgColor,
          // Matches lib/render.tsx's band text padding exactly (as %, this
          // box's pixel height varies with viewport) — a plain p-3 (12px)
          // here used to leave far less footer clearance than the real PNG
          // reserves, so ordinary (even unedited) text could overlap the
          // footer chip in the preview when it wouldn't in the final render.
          padding: `${BAND_TEXT_PADDING_TOP_RATIO * 100}% ${BAND_TEXT_PADDING_X_RATIO * 100}% ${BAND_TEXT_PADDING_BOTTOM_RATIO * 100}%`,
        }}
      >
        {textArea}
      </div>
    );
    content = (
      // bg.color behind the whole card, same as the actual PNG render —
      // a PNG with transparent margins (diagrams, logos) needs this to show
      // the right color instead of bleeding through to whatever's behind
      // it, which in this app's own dark UI would be black, not the card's
      // real background.
      <div className="flex h-full w-full flex-col" style={{ backgroundColor: card.bgColor }}>
        {imageOnTop ? (
          <div className="flex h-full w-full flex-col">
            {imageEl}
            {textEl}
          </div>
        ) : (
          <div className="flex h-full w-full flex-col">
            {textEl}
            {imageEl}
          </div>
        )}
      </div>
    );
  } else {
    // image-full / image-full-top: a Reels-style caption chip (card.bgColor),
    // full width, well-rounded corners, anchored to the top or bottom of the
    // full-bleed image. Same bg.color also sits behind the image itself so a
    // transparent-margin PNG renders correctly. The bottom-anchored variant
    // reserves real clearance below the chip (not just the footer's own
    // 12px offset) so a long caption grows upward, away from the footer,
    // instead of running under it.
    content = (
      <div
        className={`flex h-full w-full flex-col ${captionAtTop ? "justify-start" : "justify-end"}`}
        style={{
          backgroundColor: card.bgColor,
          padding: captionAtTop
            ? `${cqw(CAPTION_WRAP_PADDING_TOP_RATIO)} ${cqw(CAPTION_WRAP_PADDING_X_RATIO)} 0 ${cqw(CAPTION_WRAP_PADDING_X_RATIO)}`
            : `0 ${cqw(CAPTION_WRAP_PADDING_X_RATIO)} ${cqw(CAPTION_WRAP_PADDING_BOTTOM_RATIO)} ${cqw(CAPTION_WRAP_PADDING_X_RATIO)}`,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={card.imageUrl!}
          alt=""
          onLoad={onImageLoad}
          className={`absolute inset-0 h-full w-full ${imageFitClass}`}
        />
        <div
          className="relative w-full"
          style={{
            backgroundColor: card.bgColor,
            borderRadius: cqw(CAPTION_CHIP_RADIUS_RATIO),
            padding: `${cqw(CAPTION_CHIP_PADDING_Y_RATIO)} ${cqw(CAPTION_CHIP_PADDING_X_RATIO)}`,
          }}
        >
          {textArea}
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden">
      {content}
      {footer}
    </div>
  );
}

// The brand hexagon mark, animated: the orange fill is clip-path'd to the
// outline's silhouette, so nudging its position (see .hex-loader-fill in
// globals.css) just reveals a different sliver inside a fixed outline —
// a small wobble standing in for a generic spinner.
function HexLoader({ size = 64, outline = "var(--go-indigo)", className = "mb-4" }: { size?: number; outline?: string; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 26 24" className={className}>
      <defs>
        <clipPath id="hexLoaderClip">
          <polygon points="10,2 19,7 19,17 10,22 1,17 1,7" />
        </clipPath>
      </defs>
      <polygon
        points="16,2 25,7 25,17 16,22 7,17 7,7"
        fill="var(--go-terracotta)"
        clipPath="url(#hexLoaderClip)"
        className="hex-loader-fill"
      />
      <polygon points="10,2 19,7 19,17 10,22 1,17 1,7" fill="none" stroke={outline} strokeWidth="2" />
    </svg>
  );
}

function LayoutIcon({ variant }: { variant: CardTemplate }) {
  const shape = {
    "image-full": <rect x="5" y="14" width="14" height="5" rx="2.5" />,
    "image-full-top": <rect x="5" y="5" width="14" height="5" rx="2.5" />,
    "image-top": <path d="M3 13h18M7 17h10" />,
    "image-bottom": <path d="M3 11h18M7 7h10" />,
    white: <path d="M7 8h10M7 12h10M7 16h6" />,
  }[variant];

  return (
    <svg
      width="34"
      height="34"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="2" y="2" width="20" height="20" />
      {shape}
    </svg>
  );
}

function ArrowIcon({ direction }: { direction: "left" | "right" }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path
        d={direction === "left" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function decodeSourceUrl(url: string): string {
  const stripped = url.replace(/^https?:\/\//, "");
  try {
    return decodeURI(stripped);
  } catch {
    return stripped;
  }
}

async function downloadAllZipped(cards: Card[]) {
  const zip = new JSZip();
  await Promise.all(
    cards.map(async (card) => {
      if (!card.renderUrl) return;
      const blob = await fetch(card.renderUrl).then((res) => res.blob());
      zip.file(`card-${card.index + 1}.png`, blob);
    })
  );

  const zipBlob = await zip.generateAsync({ type: "blob" });
  const url = URL.createObjectURL(zipBlob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "cards.zip";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function UploadIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M12 21V9m0 0-4 4m4-4 4 4M4 21h16" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M12 3v12m0 0-4-4m4 4 4-4M4 19h16" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// The native color input's popup is drawn by the OS/browser and can't be
// styled (on Android it's a dark 8-swatch dialog), so a HEX field sits beside
// it: type or paste an exact color, or use the swatch for a quick pick.
function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);

  function commit(raw: string) {
    let v = raw.trim().replace(/^#?/, "#").toLowerCase();
    if (/^#[0-9a-f]{3}$/.test(v)) v = `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`;
    if (/^#[0-9a-f]{6}$/.test(v)) onChange(v);
    setDraft(null); // invalid input snaps back to the current color
  }

  return (
    <div className="go-note flex items-center justify-between gap-3">
      <span className="whitespace-nowrap">{label}</span>
      <div className="flex items-center gap-2">
        <input
          type="text"
          inputMode="text"
          aria-label={`${label} (HEX)`}
          maxLength={7}
          spellCheck={false}
          value={draft ?? value}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={(e) => commit(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && commit(e.currentTarget.value)}
          className="go-input !w-[80px] !py-1 text-center !text-[15px] uppercase"
        />
        <input
          type="color"
          aria-label={label}
          className="go-color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
      {children}
    </main>
  );
}
