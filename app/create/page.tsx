"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function CreatePage() {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [cardCount, setCardCount] = useState(7);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, cardCount }),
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
            min={5}
            max={10}
            value={cardCount}
            onChange={(e) => setCardCount(Number(e.target.value))}
            style={{ "--p": `${((cardCount - 5) / 5) * 100}%` } as React.CSSProperties}
            className="go-range"
          />
        </label>

        <label className="flex flex-col gap-3">
          <span className="go-label">Article link</span>
          <input
            type="url"
            required
            placeholder="https://..."
            value={url}
            onChange={(e) => setUrl(e.target.value)}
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
