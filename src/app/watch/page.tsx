import type { Metadata } from "next";
import { WatchClient } from "@/components/WatchClient";

export const metadata: Metadata = {
  title: "Watch — mini-twitch",
  description: "HLS playback with hls.js, and what it downloads.",
};

export default function WatchPage() {
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 bg-neutral-950 px-4 py-8 text-neutral-100">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold">Phase 1 — play an HLS stream</h1>
        <p className="mt-1 text-sm text-neutral-400">
          Open DevTools → Network → filter <code className="text-neutral-200">m3u8</code>, then{" "}
          <code className="text-neutral-200">ts</code>, and press play.
        </p>
      </header>
      <WatchClient />
    </main>
  );
}
