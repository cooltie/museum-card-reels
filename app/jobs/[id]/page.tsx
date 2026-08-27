"use client";

import { use, useEffect, useState } from "react";
import type { Card, Job } from "@/lib/types";

const POLL_MS = 1500;

export default function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [job, setJob] = useState<Job | null>(null);
  const [approving, setApproving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;

    async function poll() {
      const res = await fetch(`/api/jobs/${id}`, { cache: "no-store" });
      if (res.ok) {
        const data: Job = await res.json();
        if (!cancelled) setJob(data);
        if (!cancelled && data.status !== "done" && data.status !== "error") {
          timer = setTimeout(poll, POLL_MS);
        }
      }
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

  async function approve() {
    setApproving(true);
    const res = await fetch(`/api/jobs/${id}/render`, { method: "POST" });
    const data = await res.json();
    setJob(data);
    setApproving(false);
  }

  if (!job) {
    return <Centered>Загружаем…</Centered>;
  }

  if (job.status === "error") {
    return <Centered>Ошибка: {job.error}</Centered>;
  }

  if (job.status === "parsing" || job.status === "processing") {
    return (
      <Centered>
        <p className="text-lg font-medium">
          {job.status === "parsing" ? "Разбираем статью…" : "Собираем карточки…"}
        </p>
        <p className="mt-2 text-sm text-gray-500">Это займёт около минуты.</p>
      </Centered>
    );
  }

  if (job.status === "rendering") {
    return <Centered>Генерируем изображения…</Centered>;
  }

  if (job.status === "done") {
    return (
      <main className="flex flex-1 flex-col px-6 py-10">
        <div className="mx-auto w-full max-w-sm">
          <h1 className="mb-6 text-2xl font-bold">Готово</h1>
          <div className="flex flex-col gap-4">
            {job.cards
              .slice()
              .sort((a, b) => a.index - b.index)
              .map((card) => (
                <a
                  key={card.id}
                  href={card.renderUrl ?? "#"}
                  download={`card-${card.index + 1}.png`}
                  className="flex items-center justify-between rounded-lg border border-gray-200 px-4 py-3"
                >
                  <span>Карточка {card.index + 1}</span>
                  <span className="text-sm font-medium text-blue-600">Скачать</span>
                </a>
              ))}
          </div>
        </div>
      </main>
    );
  }

  // status === "ready" — review/edit screen
  return (
    <main className="flex flex-1 flex-col px-6 py-10">
      <div className="mx-auto w-full max-w-sm">
        <h1 className="mb-1 text-2xl font-bold">Проверь карточки</h1>
        <p className="mb-6 text-sm text-gray-500">{job.sourceTitle}</p>

        <div className="flex flex-col gap-6">
          {job.cards
            .slice()
            .sort((a, b) => a.index - b.index)
            .map((card) => (
              <div key={card.id} className="rounded-xl border border-gray-200 p-4">
                <p className="mb-2 text-xs font-medium text-gray-400">
                  Карточка {card.index + 1} из {job.cards.length}
                </p>

                {card.imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={card.imageUrl}
                    alt=""
                    className="mb-3 h-40 w-full rounded-lg object-cover"
                  />
                )}

                <textarea
                  value={card.text}
                  onChange={(e) => updateCard(card.id, { text: e.target.value })}
                  rows={3}
                  className="w-full rounded-lg border border-gray-300 p-3 text-sm"
                />

                <div className="mt-3 flex items-center gap-4">
                  <label className="flex items-center gap-2 text-xs text-gray-500">
                    Текст
                    <input
                      type="color"
                      value={card.textColor}
                      onChange={(e) => updateCard(card.id, { textColor: e.target.value })}
                    />
                  </label>
                  <label className="flex items-center gap-2 text-xs text-gray-500">
                    Фон
                    <input
                      type="color"
                      value={card.bgColor}
                      onChange={(e) => updateCard(card.id, { bgColor: e.target.value })}
                    />
                  </label>
                </div>
              </div>
            ))}
        </div>

        <button
          onClick={approve}
          disabled={approving}
          className="mt-8 w-full rounded-full bg-black px-8 py-4 text-base font-semibold text-white disabled:opacity-50"
        >
          {approving ? "Генерируем…" : "Approve и сгенерировать"}
        </button>
      </div>
    </main>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
      {children}
    </main>
  );
}
