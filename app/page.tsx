import Link from "next/link";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
      <div className="mx-auto flex max-w-sm flex-col items-center gap-6">
        <h1 className="text-3xl font-bold tracking-tight">
          Статья → карточки
        </h1>
        <p className="text-base text-gray-600">
          Вставь ссылку на статью о музее или экспонате — получишь набор
          карточек в формате сторис/рилс, готовых к скачиванию.
        </p>
        <p className="text-sm text-gray-400">
          Карточки хранятся только до скачивания и удаляются автоматически —
          мы ничего не сохраняем на сервере.
        </p>
        <Link
          href="/create"
          className="mt-2 w-full rounded-full bg-black px-8 py-4 text-base font-semibold text-white active:scale-[0.98]"
        >
          Создать карточки
        </Link>
      </div>
    </main>
  );
}
