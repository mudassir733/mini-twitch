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
| 3 | `feature/phase-3-live-rtmp` | Run a real live stream on your own machine: RTMP in, HLS out |
| 4 | `feature/phase-4-websocket-chat` | A WebSocket chat beside the video, on its own Node server |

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

## Phase 3 notes: live streaming on your own machine

```
OBS / ffmpeg ──RTMP:1935──▶ node-media-server
                                  │
                           ffmpeg pulls the RTMP stream
                                  │
                           writes .m3u8 + .ts into media-root/
                                  │
                           NMS static server :8000
                                  │
                           Next proxies /live/* ──▶ hls.js player :3000
```

Two terminals:

```bash
npm run media    # RTMP server on :1935, files served on :8000
npm run push     # fake broadcaster: loops media/video.mp4 with a burned-in clock
```

Segments land in `media-root/live/<key>/` — `ls` it while streaming and watch
files appear and get deleted.

**Why ffmpeg is in the chain.** node-media-server v4 has no HLS output; v2's
`trans` config was removed. v2 only ever spawned ffmpeg for you, so
`server/media-server.mjs` does it explicitly on the `postPublish` event.

**Why Next proxies :8000.** NMS mounts `express.static` *before* `cors()`, so
static files never get an `Access-Control-Allow-Origin` header. Rather than
patch it, `next.config.ts` rewrites `/live/*` to `:8000` — same-origin, no CORS.

### OBS settings

Settings → Stream:

| Field | Value |
| --- | --- |
| Service | Custom... |
| Server | `rtmp://localhost:1935/live` |
| Stream Key | `mystream` |

Settings → Output → Streaming: set **Keyframe Interval to 1 or 2 seconds**
(not "auto"). A segment must start on a keyframe, so the keyframe interval is a
hard floor on segment length.

### Live playlist vs recorded playlist

| | VOD (Phase 2) | Live (Phase 3) |
| --- | --- | --- |
| `#EXT-X-ENDLIST` | present | **absent** |
| `#EXT-X-MEDIA-SEQUENCE` | stays `0` | climbs forever |
| Segments listed | all 9 | only the last few |
| Playlist re-fetched | once | every ~target duration |
| Old `.ts` files | kept | deleted from disk |

`ENDLIST` is the whole difference. Its absence is what tells the player "keep
asking for this file, there will be more." Everything else follows from that.

The playlist is a **sliding window**: `-hls_list_size 4` keeps 4 segments,
`-hls_flags delete_segments` removes the rest from disk.
`#EXT-X-MEDIA-SEQUENCE` is the number of the first segment still listed, so the
player can tell "3 new segments appeared" from "I jumped to a different point."

### Why live is 10-30s behind, and what fixes it

Measured on this setup — same pipeline, two configs:

| | Default | Tuned |
| --- | --- | --- |
| Segment length | 6s | 1s |
| Playlist window | 6 | 4 |
| Player start offset | 3 segments | 2 segments |
| **Measured delay** | **37s** | **6s** |

The delay is a stack, and every layer is segment-length times something:

1. **The segment must finish before it can be published.** A 6s segment means up
   to 6s of waiting before that video is even offered.
2. **The player starts N segments behind the live edge** (hls.js
   `liveSyncDurationCount`, default 3). At 6s segments that alone is 18s.
3. **The playlist is only re-fetched every ~target duration**, so news of a new
   segment can be another few seconds late.
4. Encoding and network add a little more.

So the fixes, in order of impact:

- **Shorter segments** (`HLS_TIME=1`) — shrinks every layer above at once.
- **Lower `liveSyncDurationCount`** (2 here) — start closer to the edge.
- **Shorter keyframe interval on the broadcaster** (`GOP_SECONDS=1`, or OBS
  keyframe interval 1) — without this, short segments are impossible.
- `maxLiveSyncPlaybackRate: 1.5` lets the player speed up slightly to catch up
  after a stall instead of staying permanently late.

The tradeoff: shorter segments mean more requests and less cushion, so a single
slow download becomes a visible stall. Sub-second latency needs LL-HLS, which is
a different mechanism (partial segments and blocking playlist reloads).

## Phase 4 notes: WebSocket chat

```bash
npm run chat   # chat server on :3001
npm run dev    # Next.js on :3000
```

Open `/watch` in two tabs and talk to yourself.

### Why a separate server

HTTP is one request, one response, done. A WebSocket is a connection that stays
open for as long as the tab is open, and either side can send at any time.

A Next.js route handler cannot hold that open. It runs, returns a response, and
is finished — there is no long-lived object to keep clients in. So the chat is a
plain Node process (`server/ws-server.mjs`) that owns the connections.

**On Vercel it is worse than "doesn't work well" — it cannot work.** Route
handlers there are serverless functions: they are frozen the moment they respond
and killed after a short timeout, and each request may hit a different instance,
so there is no shared memory to keep a client list in. Deploying this app to
Vercel is fine; the chat server has to live somewhere that runs a normal
always-on process (Railway, Fly, Render, a VPS) and the client points at that
host through `NEXT_PUBLIC_WS_URL`. Managed options like Pusher or Ably exist for
the same reason.

### The handshake

A WebSocket starts life as an ordinary HTTP GET asking to change protocol:

```
GET / HTTP/1.1
Host: localhost:3001
Connection: Upgrade
Upgrade: websocket
Sec-WebSocket-Version: 13
Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==
```

The server answers `101`, and from that point the same TCP socket carries frames
instead of HTTP:

```
HTTP/1.1 101 Switching Protocols
Upgrade: websocket
Connection: Upgrade
Sec-WebSocket-Accept: s3pPLMBiTxaQ9kYGzzhZRbK+xOo=
```

`Sec-WebSocket-Accept` is the client's key plus a fixed magic string, SHA-1'd and
base64'd. It only proves the server understood the handshake — it is not
security.

**101 is the status to look for.** No 200, and the request never "finishes" —
it stays open in the Network panel for the life of the connection.

### DevTools → Network → WS → Frames

Click the `localhost` entry under the **WS** filter, then the **Frames** tab.

- **Green arrows (↑)** are frames you sent, **white (↓)** are frames you received
- Send one message and you see **one green frame out, one white frame back** —
  the echo is the broadcast returning to you
- With two tabs open, both receive the same frame
- Small frames with no text appear every 30s — those are the heartbeat
  ping/pong keeping half-dead connections from lingering
- The `Length` column is bytes on the wire. Compare it to an HLS segment: chat
  frames are tens of bytes, video segments are megabytes

The frames list is empty until a message is sent — it only records frames from
the moment the panel is open.

### Reconnecting

The client reconnects with backoff — 1s, 2s, 4s, capped at 10s — so a server
that is down does not get hammered. `onerror` is always followed by `onclose`,
so only `onclose` schedules the retry.

Verified by killing the server mid-session: both tabs flipped to
`reconnecting…`, the input disabled itself, and both reconnected automatically
once the server came back.
