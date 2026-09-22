"use client";

import { useEffect, useState } from "react";
import { DEFAULT_CARDS, MAX_CARDS, MIN_CARDS } from "@/lib/card-count";
import { useRouter } from "next/navigation";

export default function CreatePage() {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [focus, setFocus] = useState("");
  const [cardCount, setCardCount] = useState(DEFAULT_CARDS);
  // Once the user moves the slider themselves, stop overriding it with the
  // length-based suggestion.
  const [touched, setTouched] = useState(false);
  const [hint, setHint] = useState<{ words: number; suggested: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!/^https?:\/\/\S+\.\S+/i.test(url)) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      const res = await fetch("/api/peek", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
        signal: ctrl.signal,
      }).catch(() => null);
      if (!res?.ok) return;
      const data: { words: number; suggested: number } = await res.json();
      setHint(data);
      if (!touched) setCardCount(data.suggested);
    }, 700);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
    // `touched` deliberately not a dependency: moving the slider must not re-fetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, cardCount, focus: focus.trim() || undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something went wrong");
      router.push(`/jobs/${data.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setLoading(false);
    }
  }

  return (
    <main className="flex flex-1 flex-col px-5 py-10">
      <form onSubmit={handleSubmit} className="mx-auto flex w-full max-w-sm flex-col gap-6">
        <label className="flex flex-col gap-3">
          <span className="go-label">Number of cards :</span>
          <b className="go-bignum">{cardCount}</b>
          <input
            type="range"
            min={MIN_CARDS}
            max={MAX_CARDS}
            value={cardCount}
            onChange={(e) => {
              setTouched(true);
              setCardCount(Number(e.target.value));
            }}
            style={{ "--p": `${((cardCount - MIN_CARDS) / (MAX_CARDS - MIN_CARDS)) * 100}%` } as React.CSSProperties}
            className="go-range"
          />
          {hint && (
            <span className="go-note">
              ≈{hint.words.toLocaleString("en-US")} words — suggested: {hint.suggested}
            </span>
          )}
        </label>

        <label className="flex flex-col gap-3">
          <span className="go-label">Article link</span>
          <input
            type="url"
            required
            placeholder="https://..."
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              setHint(null); // stale suggestion shouldn't linger while the new url is (maybe) fetched
            }}
            className="go-input"
          />
        </label>

        <label className="flex flex-col gap-3">
          <span className="go-label">Focus (optional)</span>
          <input
            type="text"
            placeholder="e.g. focus on the architecture, skip the auction history"
            value={focus}
            onChange={(e) => setFocus(e.target.value)}
            maxLength={300}
            className="go-input"
          />
        </label>

        {error && <p className="text-[15px] text-terracotta">{error}</p>}

        <button type="submit" disabled={loading} className="go-btn w-full">
          {loading ? "Starting…" : "Generate"}
        </button>
      </form>
    </main>
  );
}
