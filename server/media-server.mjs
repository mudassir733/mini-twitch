// Phase 3 — a live streaming server on your own machine.
//
//   node server/media-server.mjs        (or: npm run media)
//
// Two pieces:
//   1. node-media-server accepts an RTMP push on :1935 and serves files on :8000
//   2. when a stream starts, we spawn ffmpeg to pull that RTMP stream and write
//      HLS into media-root/, which is what :8000 serves
//
// v4 of node-media-server has no HLS output of its own — v2's `trans` config was
// removed. v2 only ever spawned ffmpeg for you anyway, so we do it explicitly.
import { spawn } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import NodeMediaServer from "node-media-server";

const MEDIA_ROOT = path.resolve("media-root");

// Segment length and window size. Both are latency knobs — see README.
const HLS_TIME = Number(process.env.HLS_TIME ?? 6);
const HLS_LIST_SIZE = Number(process.env.HLS_LIST_SIZE ?? 6);

/** @type {Map<string, import("node:child_process").ChildProcess>} */
const encoders = new Map();

const nms = new NodeMediaServer({
  bind: "0.0.0.0",
  rtmp: { port: 1935 },
  http: { port: 8000 },
  // Serves media-root/ at the web root, so media-root/live/x/index.m3u8
  // is reachable at http://localhost:8000/live/x/index.m3u8
  static: { router: "/", root: MEDIA_ROOT },
});

nms.on("postPublish", (session) => {
  const { streamApp, streamName, streamPath } = session;
  const outDir = path.join(MEDIA_ROOT, streamApp, streamName);
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });

  const args = [
    "-hide_banner",
    "-loglevel", "warning",
    "-i", `rtmp://127.0.0.1:1935${streamPath}`,
    // Copy both streams — the broadcaster already encoded them. No re-encode
    // means almost no added latency and almost no CPU. The cost is that segment
    // length depends on the broadcaster's keyframe interval.
    "-c:v", "copy",
    "-c:a", "copy",
    "-f", "hls",
    "-hls_time", String(HLS_TIME),
    // The sliding window: keep only this many segments in the playlist.
    "-hls_list_size", String(HLS_LIST_SIZE),
    // delete_segments removes .ts files once they fall out of the window, so the
    // disk doesn't fill up during a long broadcast.
    "-hls_flags", "delete_segments+independent_segments",
    "-hls_segment_type", "mpegts",
    "-hls_segment_filename", path.join(outDir, "segment_%05d.ts"),
    path.join(outDir, "index.m3u8"),
  ];

  const ff = spawn("ffmpeg", args, { stdio: ["ignore", "ignore", "inherit"] });
  encoders.set(streamPath, ff);

  console.log(`\n▶  live: ${streamPath}`);
  console.log(`   segments → ${outDir}`);
  console.log(`   playlist → http://localhost:8000${streamPath}/index.m3u8`);
  console.log(`   settings → ${HLS_TIME}s segments, window of ${HLS_LIST_SIZE}\n`);

  ff.on("exit", (code) => {
    console.log(`   ffmpeg for ${streamPath} exited (${code})`);
    encoders.delete(streamPath);
  });
});

nms.on("donePublish", (session) => {
  const ff = encoders.get(session.streamPath);
  if (ff) {
    ff.kill("SIGINT"); // SIGINT lets ffmpeg finalise the playlist
    encoders.delete(session.streamPath);
  }
  console.log(`■  stopped: ${session.streamPath}`);
});

mkdirSync(MEDIA_ROOT, { recursive: true });
nms.run();

console.log(`
  RTMP in   rtmp://localhost:1935/live
  HLS out   http://localhost:8000/live/<key>/index.m3u8
  On disk   ${MEDIA_ROOT}/live/<key>/
`);
