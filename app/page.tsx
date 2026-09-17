import Link from "next/link";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
      <div className="mx-auto flex max-w-sm flex-col items-center gap-6">
        <h1 className="text-3xl font-bold tracking-tight">
          Article → cards
        </h1>
        <p className="text-base text-gray-600">
          Paste a link to a museum or exhibit article — get a carousel-ready
          set of cards, ready to download.
        </p>
        <p className="text-sm text-gray-400">
          Cards are kept only until you download them and are deleted
          automatically — we don&apos;t store anything long-term.
        </p>
        <Link
          href="/create"
          className="mt-2 w-full rounded-full bg-black px-8 py-4 text-base font-semibold text-white active:scale-[0.98]"
        >
          Create cards
        </Link>
      </div>
    </main>
  );
}
