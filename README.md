# mini-twitch

Learning HLS video streaming, one phase at a time.

Next.js (App Router) · TypeScript · Tailwind CSS · Radix UI

## Run it

```bash
npm install
./scripts/make-hls.sh   # needs ffmpeg; writes public/hls/
npm run dev
```

Then open http://localhost:3000/watch

The source video and the generated chunks are gitignored — run the script to
recreate them rather than committing binaries.

## Phases

| Phase | Branch | What it covers |
| --- | --- | --- |
| 1 | `feature/phase-1-hls-player` | Play a ready-made HLS stream and see what the browser downloads |
| 2 | `feature/phase-2-ffmpeg-hls` | Encode your own video into HLS chunks with ffmpeg and serve them locally |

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

## Phase 2 notes: making the chunks yourself

`./scripts/make-hls.sh` turns `media/video.mp4` into `public/hls/playlist.m3u8`
plus `segment_000.ts …`. Next.js serves anything in `public/` as a static file,
so the playlist lands at `/hls/playlist.m3u8` and the player can use it directly.

Two gotchas found the hard way:

- **`.ts` means two things.** HLS segments and TypeScript share the extension, so
  `tsc` and ESLint both tried to parse the video files. `public/` is excluded
  from both in `tsconfig.json` and `eslint.config.mjs`.
- **Content-Type.** Next guesses wrong for `.m3u8`/`.ts`, which Safari's native
  player cares about. `next.config.ts` sets them explicitly.

Segment length is only a *request*: ffmpeg can cut a segment when it reaches a
keyframe, so the encode forces a keyframe every 2s (`-g 48` at 24fps). Without
that, asking for 6s segments gives you whatever the encoder felt like.
