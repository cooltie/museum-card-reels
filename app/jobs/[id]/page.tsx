"use client";

import { use, useEffect, useRef, useState } from "react";
import JSZip from "jszip";
import { MIN_DIMENSION } from "@/lib/constants";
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

      // A gone job (expired past its 30-min TTL, or a bad id) will never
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

  async function updateCard(cardId: string, patch: Partial<Card>) {
    if (!job) return;
    setJob({
      ...job,
      cards: job.cards.map((c) => (c.id === cardId ? { ...c, ...patch } : c)),
    });
    await fetch(`/api/jobs/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cardId, ...patch }),
    });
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
    const res = await fetch(`/api/jobs/${id}/render`, { method: "POST" });
    const data = await res.json();
    setJob(data);
    setApproving(false);
  }

  if (notFound) {
    return (
      <Centered>
        <p className="text-lg font-medium">This job wasn&apos;t found — it may have expired.</p>
        <p className="mt-1 text-sm text-gray-500">Jobs are deleted 30 minutes after creation.</p>
        <a href="/create" className="mt-6 rounded-full bg-black px-6 py-3 text-sm font-semibold text-white">
          Start a new one
        </a>
      </Centered>
    );
  }

  if (!job) {
    return (
      <Centered>
        <HexLoader />
        Loading…
      </Centered>
    );
  }

  if (job.status === "error") {
    return <Centered>Error: {job.error}</Centered>;
  }

  if (job.status === "parsing" || job.status === "processing") {
    return (
      <Centered>
        <HexLoader />
        <p className="text-lg font-medium">
          {job.status === "parsing" ? "Reading the article…" : "Putting the cards together…"}
        </p>
        <p className="mt-2 text-sm text-gray-500">This takes about a minute.</p>
      </Centered>
    );
  }

  if (job.status === "rendering") {
    return (
      <Centered>
        <HexLoader />
        Rendering images…
      </Centered>
    );
  }

  if (job.status === "done") {
    const sorted = job.cards.slice().sort((a, b) => a.index - b.index);
    return (
      <main className="flex flex-1 flex-col px-6 py-10">
        <div className="mx-auto w-full max-w-sm">
          <div className="mb-6 flex items-center justify-between">
            <h1 className="text-2xl font-bold">Done</h1>
            <button
              onClick={() => {
                setZipping(true);
                downloadAllZipped(sorted).finally(() => setZipping(false));
              }}
              disabled={zipping}
              className="rounded-full bg-black px-5 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {zipping ? "Zipping…" : "Download all"}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {sorted
              .map((card) => (
                <div key={card.id} className="relative overflow-hidden rounded-lg border border-gray-200">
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
                    className="absolute bottom-2 right-2 flex h-9 w-9 items-center justify-center rounded-full bg-black/70 text-white backdrop-blur"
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
    <main className="flex flex-1 flex-col gap-6 px-6 py-8 lg:flex-row lg:items-start lg:justify-center lg:gap-10">
      <div className="lg:w-52 lg:flex-shrink-0">
        <h1 className="text-2xl font-bold">Review your cards</h1>
        <p className="mt-1 text-sm text-gray-500">{job.sourceTitle}</p>
      </div>

      <div className="flex flex-col items-center gap-3">
        <div className="flex w-full max-w-[360px] items-center justify-between">
          <button
            onClick={() => setReviewIndex((i) => Math.max(0, i - 1))}
            disabled={activeIndex === 0}
            aria-label="Previous card"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-gray-300 disabled:opacity-30"
          >
            <ArrowIcon direction="left" />
          </button>
          <p className="text-xs font-medium text-gray-400">
            Card {activeIndex + 1} of {sortedCards.length}
          </p>
          <button
            onClick={() => setReviewIndex((i) => Math.min(sortedCards.length - 1, i + 1))}
            disabled={activeIndex === sortedCards.length - 1}
            aria-label="Next card"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-gray-300 disabled:opacity-30"
          >
            <ArrowIcon direction="right" />
          </button>
        </div>

        <div className="aspect-[4/5] h-[65vh] max-w-full overflow-hidden rounded-xl border border-gray-200">
          <CardPreview
            card={card}
            sourceUrl={job.sourceUrl}
            pageLabel={`${activeIndex + 1}/${sortedCards.length}`}
            onTextChange={(text) => updateCard(card.id, { text })}
          />
        </div>
      </div>

      <div className="flex flex-col gap-4 lg:w-56 lg:flex-shrink-0">
        <div className="flex flex-col gap-1">
          <span className="text-xs text-gray-500">Layout</span>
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
                  className={`flex h-10 w-10 items-center justify-center rounded-md border ${
                    card.template === value ? "border-black" : "border-gray-200"
                  }`}
                >
                  <LayoutIcon variant={value} />
                </button>
              ))}
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <span className="text-xs text-gray-500">Image</span>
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
                className={`aspect-square overflow-hidden rounded-md border ${
                  card.imageUrl === url ? "border-black" : "border-gray-200"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt="" className="h-full w-full object-cover" />
              </button>
            ))}

            <label
              aria-label="Upload an image"
              className={`flex aspect-square cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md border border-dashed border-gray-300 text-[10px] text-gray-500 ${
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
          {uploadError && <p className="text-xs text-red-600">{uploadError}</p>}
          <p className="text-[10px] text-gray-400">JPEG/PNG/WebP/GIF, up to 10MB</p>
        </div>

        <label className="flex items-center justify-between text-xs text-gray-500">
          Text color
          <input
            type="color"
            value={card.textColor}
            onChange={(e) => updateCard(card.id, { textColor: e.target.value })}
          />
        </label>
        <label className="flex items-center justify-between text-xs text-gray-500">
          {card.template === "image-full" ? "Caption background" : "Background"}
          <input
            type="color"
            value={card.bgColor}
            onChange={(e) => updateCard(card.id, { bgColor: e.target.value })}
          />
        </label>

        <button
          onClick={approve}
          disabled={approving}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-black px-8 py-4 text-base font-semibold text-white disabled:opacity-50"
        >
          {approving && <HexLoader size={20} outline="#f7f5f2" className="" />}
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
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  color: string;
  className?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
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
      className={`cursor-text resize-none overflow-hidden border-none bg-transparent text-sm font-bold leading-snug outline-none ${className ?? ""}`}
      style={{ color }}
    />
  );
}

// Client-side approximation of lib/render.tsx's layout, editable in place —
// no separate textarea duplicating the same text elsewhere on the page.
function CardPreview({
  card,
  sourceUrl,
  pageLabel,
  onTextChange,
}: {
  card: Card;
  sourceUrl: string;
  pageLabel: string;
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

  const textArea = (
    <AutoTextarea key={card.id} value={card.text} onChange={onTextChange} color={card.textColor} className="w-full" />
  );

  // Same source label shown by the final PNG render (lib/render.tsx) — the
  // full URL (protocol stripped) rather than just the hostname, so it's
  // recognizable as a link back to the article, not just a domain. Decoded
  // so Cyrillic/etc. titles read as text, not %D0%91%D0... escapes.
  const sourceLabel = decodeSourceUrl(sourceUrl);

  // Pinned to the card's bottom edge regardless of layout — same as
  // lib/render.tsx's absolutely-positioned footer — so it never drifts up
  // with short text. Pill chips (not plain text) so it stays legible
  // whether it lands over an image or a flat background.
  const footer = (
    <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-2">
      <div
        className="truncate rounded-md px-2 py-1 text-[11px] opacity-85"
        style={{ backgroundColor: card.bgColor, color: card.textColor }}
      >
        {sourceLabel}
      </div>
      <div
        className="shrink-0 rounded-md px-2 py-1 text-[11px] opacity-85"
        style={{ backgroundColor: card.bgColor, color: card.textColor }}
      >
        {pageLabel}
      </div>
    </div>
  );

  let content: React.ReactNode;

  if (!hasImage) {
    content = (
      <div className="flex h-full w-full flex-col justify-center p-4" style={{ backgroundColor: card.bgColor }}>
        {textArea}
      </div>
    );
  } else if (isBand) {
    const imageEl = (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={card.imageUrl!} alt="" onLoad={onImageLoad} className={`h-[58%] w-full ${imageFitClass}`} />
    );
    const textEl = (
      <div className="flex flex-1 flex-col justify-start p-3" style={{ backgroundColor: card.bgColor }}>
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
          padding: captionAtTop ? "16px 16px 0 16px" : "0 16px 48px 16px",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={card.imageUrl!}
          alt=""
          onLoad={onImageLoad}
          className={`absolute inset-0 h-full w-full ${imageFitClass}`}
        />
        <div className="relative w-full rounded-2xl p-4" style={{ backgroundColor: card.bgColor }}>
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
function HexLoader({ size = 64, outline = "var(--hex-outline)", className = "mb-4" }: { size?: number; outline?: string; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 26 24" className={className}>
      <defs>
        <clipPath id="hexLoaderClip">
          <polygon points="10,2 19,7 19,17 10,22 1,17 1,7" />
        </clipPath>
      </defs>
      <polygon
        points="16,2 25,7 25,17 16,22 7,17 7,7"
        fill="var(--hex-accent)"
        clipPath="url(#hexLoaderClip)"
        className="hex-loader-fill"
      />
      <polygon points="10,2 19,7 19,17 10,22 1,17 1,7" fill="none" stroke={outline} strokeWidth="1.6" />
    </svg>
  );
}

function LayoutIcon({ variant }: { variant: CardTemplate }) {
  const imageRect =
    variant === "image-full" || variant === "image-full-top" ? (
      <rect x="2" y="2" width="20" height="20" rx="2" fill="currentColor" opacity="0.25" />
    ) : variant === "image-top" ? (
      <rect x="2" y="2" width="20" height="11" rx="1" fill="currentColor" opacity="0.25" />
    ) : variant === "image-bottom" ? (
      <rect x="2" y="11" width="20" height="11" rx="1" fill="currentColor" opacity="0.25" />
    ) : null;

  const textLines =
    variant === "image-full" || variant === "image-top" ? (
      <>
        <path d="M5 16h9" strokeLinecap="round" />
        <path d="M5 19h6" strokeLinecap="round" />
      </>
    ) : variant === "image-full-top" ? (
      <>
        <path d="M5 5h9" strokeLinecap="round" />
        <path d="M5 8h6" strokeLinecap="round" />
      </>
    ) : variant === "image-bottom" ? (
      <>
        <path d="M5 5h9" strokeLinecap="round" />
        <path d="M5 8h6" strokeLinecap="round" />
      </>
    ) : (
      <>
        <path d="M5 9h14" strokeLinecap="round" />
        <path d="M5 12h14" strokeLinecap="round" />
        <path d="M5 15h9" strokeLinecap="round" />
      </>
    );

  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
      <rect x="2" y="2" width="20" height="20" rx="2" opacity="0.6" />
      {imageRect}
      {textLines}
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

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
      {children}
    </main>
  );
}
