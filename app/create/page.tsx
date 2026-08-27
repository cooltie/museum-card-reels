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
      if (!res.ok) throw new Error(data.error ?? "Что-то пошло не так");
      router.push(`/jobs/${data.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setLoading(false);
    }
  }

  return (
    <main className="flex flex-1 flex-col px-6 py-10">
      <form onSubmit={handleSubmit} className="mx-auto flex w-full max-w-sm flex-col gap-6">
        <h1 className="text-2xl font-bold">Новые карточки</h1>

        <label className="flex flex-col gap-2">
          <span className="text-sm font-medium text-gray-700">
            Количество карточек: {cardCount}
          </span>
          <input
            type="range"
            min={5}
            max={10}
            value={cardCount}
            onChange={(e) => setCardCount(Number(e.target.value))}
            className="w-full"
          />
        </label>

        <label className="flex flex-col gap-2">
          <span className="text-sm font-medium text-gray-700">Ссылка на статью</span>
          <input
            type="url"
            required
            placeholder="https://..."
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className="rounded-lg border border-gray-300 px-4 py-3 text-base"
          />
        </label>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-full bg-black px-8 py-4 text-base font-semibold text-white disabled:opacity-50"
        >
          {loading ? "Запускаем…" : "Сгенерировать"}
        </button>
      </form>
    </main>
  );
}
