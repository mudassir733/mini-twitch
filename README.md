# mini-twitch

Learning HLS video streaming, one phase at a time.

Next.js (App Router) · TypeScript · Tailwind CSS · Radix UI

## Run it

```bash
npm install
npm run dev
```

Then open http://localhost:3000/watch

## Phases

| Phase | Branch | What it covers |
| --- | --- | --- |
| 1 | `feature/phase-1-hls-player` | Play a ready-made HLS stream and see what the browser downloads |

## Background: what HLS actually is

A single big `.mp4` gives every viewer the same file, so a weak connection just
stalls. HLS fixes that by doing three things:

1. **Chop the video into short chunks** (a few seconds each), fetched one at a
   time, just ahead of the playhead.
2. **Encode several qualities** of the same video — 240p, 480p, 720p, 1080p.
3. **Describe the layout in plain-text `.m3u8` files**, because the player has no
   other way to know what exists.

There are two levels of `.m3u8`:

- The **master playlist** is a menu of qualities. No chunks in it.
- Each quality has its **own media playlist**, which lists that quality's chunks.

The player measures download speed and, between chunks, switches to a different
quality's playlist. That's adaptive bitrate — the reason video gets blurry
instead of freezing.

For live streams the server keeps appending chunks to the media playlist and the
player re-fetches it every few seconds to see what's new.
