"use client";

import * as React from "react";
import { HlsPlayer } from "@/components/HlsPlayer";
import { Select } from "@/components/ui/Select";
import { DEFAULT_STREAM, STREAMS } from "@/lib/streams";

export function WatchClient() {
  const [id, setId] = React.useState(DEFAULT_STREAM.id);
  const stream = STREAMS.find((s) => s.id === id) ?? DEFAULT_STREAM;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Select
          ariaLabel="Test stream"
          value={id}
          onValueChange={setId}
          options={STREAMS.map((s) => ({ value: s.id, label: s.label }))}
          className="min-w-72"
        />
        <a
          href={stream.url}
          target="_blank"
          rel="noreferrer"
          className="text-xs text-violet-400 underline underline-offset-4 hover:text-violet-300"
        >
          open master .m3u8 ↗
        </a>
      </div>

      <p className="text-sm text-neutral-400">{stream.note}</p>

      {/* key= forces a fresh player (and a fresh log) per stream */}
      <HlsPlayer key={stream.id} src={stream.url} title={stream.label} />
    </div>
  );
}
