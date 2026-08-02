import Link from "next/link";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 bg-neutral-950 text-neutral-100">
      <h1 className="text-3xl font-semibold">mini-twitch</h1>
      <Link
        href="/watch"
        className="rounded-md bg-violet-600 px-4 py-2 text-sm font-medium hover:bg-violet-500"
      >
        Go to /watch
      </Link>
    </main>
  );
}
