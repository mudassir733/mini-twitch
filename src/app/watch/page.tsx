import type { Metadata } from "next";
import { Chat } from "@/components/Chat";
import { WatchClient } from "@/components/WatchClient";

export const metadata: Metadata = {
  title: "Watch — mini-twitch",
  description: "HLS playback with hls.js, and a WebSocket chat beside it.",
};

export default function WatchPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 bg-neutral-950 px-4 py-8 text-neutral-100">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold">Watch — HLS video + live chat</h1>
        <p className="mt-1 text-sm text-neutral-400">
          DevTools → Network → <code className="text-neutral-200">m3u8</code> and{" "}
          <code className="text-neutral-200">ts</code> for the video;{" "}
          <code className="text-neutral-200">WS</code> → Frames for the chat.
        </p>
      </header>

      {/* Video takes the space it needs; chat is a fixed column beside it. */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <WatchClient />
        <Chat />
      </div>
    </main>
  );
}
