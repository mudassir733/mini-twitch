export type Stream = {
  id: string;
  label: string;
  url: string;
  kind: "vod" | "live";
  note: string;
};

/**
 * Public HLS test streams. All verified reachable with `Access-Control-Allow-Origin`
 * set, which is required — hls.js downloads playlists/segments with XHR/fetch, so the
 * origin must allow CORS. (Native Safari playback does not need CORS, which is a classic
 * "works in Safari, fails in Chrome" trap.)
 */
export const STREAMS: Stream[] = [
  {
    id: "local-live",
    label: "My own LIVE stream — RTMP → ffmpeg → HLS",
    url: "/live/mystream/index.m3u8",
    kind: "live",
    note: "Phase 3. Start it with `npm run media` then `npm run push` (or point OBS at rtmp://localhost:1935/live with key `mystream`). Proxied from :8000 through Next so no CORS is needed.",
  },
  {
    id: "local",
    label: "My own file — encoded with ffmpeg (public/hls)",
    url: "/hls/playlist.m3u8",
    kind: "vod",
    note: "Phase 2. Run ./scripts/make-hls.sh first — it writes playlist.m3u8 plus segment_*.ts into public/hls/, which Next serves as static files.",
  },
  {
    id: "mux-bbb",
    label: "Mux — Big Buck Bunny (5 renditions)",
    url: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
    kind: "vod",
    note: "Best first stream: plain MPEG-TS segments, 5 bitrates, master playlist is 11 lines.",
  },
  {
    id: "apple-bipbop-fmp4",
    label: "Apple — BipBop advanced (fMP4 + audio/subtitle tracks)",
    url: "https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8",
    kind: "vod",
    note: "Shows EXT-X-MEDIA groups, I-frame playlists and init segments (fMP4, not TS).",
  },
  {
    id: "unified-live",
    label: "Unified Streaming — live test channel",
    url: "https://demo.unified-streaming.com/k8s/live/stable/live.isml/.m3u8",
    kind: "live",
    note: "Real live stream: no EXT-X-ENDLIST, so the media playlist is re-downloaded every couple of seconds and EXT-X-MEDIA-SEQUENCE keeps climbing.",
  },
];

export const DEFAULT_STREAM = STREAMS[0];

/** Only the locally generated stream is same-origin; the rest need CORS. */
export const isLocal = (s: Stream) => s.url.startsWith("/");
