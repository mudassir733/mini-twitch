"use client";

import Hls, {
  ErrorData,
  Events,
  FragLoadedData,
  LevelLoadedData,
  LevelSwitchedData,
  ManifestParsedData,
} from "hls.js";
import * as Switch from "@radix-ui/react-switch";
import * as Tooltip from "@radix-ui/react-tooltip";
import * as React from "react";
import { Select } from "@/components/ui/Select";
import { Stat } from "@/components/ui/Stat";

type Engine = "hlsjs" | "native" | "unsupported" | "pending";

type LogKind = "master" | "playlist" | "segment" | "switch" | "error" | "info";

type LogEntry = {
  id: number;
  at: string;
  kind: LogKind;
  text: string;
};

type LevelInfo = {
  index: number;
  height: number;
  width: number;
  bitrate: number;
};

/**
 * iOS Safari has no Media Source Extensions, so hls.js literally cannot run there.
 * Desktop Safari *does* have MSE, but native playback is still preferable: hardware
 * decoding, AirPlay, HDR, and lower battery use. So we prefer native on Apple WebKit.
 */
function isAppleWebKit(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const isIOS =
    /iPad|iPhone|iPod/.test(ua) ||
    // iPadOS 13+ reports itself as a Mac; touch points give it away.
    (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const isSafari = /^((?!chrome|android|crios|fxios|edgios).)*safari/i.test(ua);
  return isIOS || isSafari;
}

function pickEngine(video: HTMLVideoElement): Engine {
  const canPlayNative =
    video.canPlayType("application/vnd.apple.mpegurl") !== "";
  if (canPlayNative && isAppleWebKit()) return "native";
  if (Hls.isSupported()) return "hlsjs";
  if (canPlayNative) return "native";
  return "unsupported";
}

function kbps(bitsPerSecond: number): string {
  if (!bitsPerSecond || !Number.isFinite(bitsPerSecond)) return "—";
  return bitsPerSecond >= 1_000_000
    ? `${(bitsPerSecond / 1_000_000).toFixed(2)} Mbps`
    : `${Math.round(bitsPerSecond / 1000)} kbps`;
}

function fileName(url: string): string {
  try {
    const path = new URL(url).pathname;
    const parts = path.split("/").filter(Boolean);
    return parts.slice(-2).join("/");
  } catch {
    return url;
  }
}

const KIND_STYLES: Record<LogKind, string> = {
  master: "text-fuchsia-400",
  playlist: "text-sky-400",
  segment: "text-emerald-400",
  switch: "text-amber-400",
  error: "text-red-400",
  info: "text-neutral-400",
};

export function HlsPlayer({ src, title }: { src: string; title: string }) {
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const hlsRef = React.useRef<Hls | null>(null);
  const logIdRef = React.useRef(0);

  const [engine, setEngine] = React.useState<Engine>("pending");
  const [levels, setLevels] = React.useState<LevelInfo[]>([]);
  const [levelValue, setLevelValue] = React.useState("-1"); // -1 = ABR / auto
  const [activeLevel, setActiveLevel] = React.useState(-1);
  const [isLive, setIsLive] = React.useState(false);
  const [targetDuration, setTargetDuration] = React.useState<number | null>(
    null,
  );
  const [bandwidth, setBandwidth] = React.useState(0);
  const [buffered, setBuffered] = React.useState(0);
  // How far behind the live edge we are, in seconds. null when not live.
  const [liveDrift, setLiveDrift] = React.useState<number | null>(null);
  // The polling loop below reads these, and a state value would be stale there.
  const liveRef = React.useRef(false);
  const targetDurationRef = React.useRef(6);
  const [log, setLog] = React.useState<LogEntry[]>([]);
  const [showLog, setShowLog] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const push = React.useCallback((kind: LogKind, text: string) => {
    const entry: LogEntry = {
      id: logIdRef.current++,
      at: new Date().toLocaleTimeString([], { hour12: false }),
      kind,
      text,
    };
    setLog((prev) => [entry, ...prev].slice(0, 80));
  }, []);

  // ---- attach / detach the engine whenever the source changes -------------
  React.useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    setLevels([]);
    setLevelValue("-1");
    setActiveLevel(-1);
    setIsLive(false);
    setTargetDuration(null);
    setLiveDrift(null);
    liveRef.current = false;
    setError(null);
    setLog([]);

    const chosen = pickEngine(video);
    setEngine(chosen);

    if (chosen === "native") {
      // Safari / iOS: hand the .m3u8 straight to the <video> element. The OS does
      // the manifest parsing, ABR and buffering — there is no JS in the loop, which
      // is also why level switching below is unavailable here.
      video.src = src;
      push("info", "Native HLS: <video src=…m3u8> (WebKit handles everything)");
      return () => {
        video.removeAttribute("src");
        video.load();
      };
    }

    if (chosen !== "hlsjs") {
      setError("This browser supports neither MSE nor native HLS.");
      return;
    }

    const hls = new Hls({
      // Deliberately small so you can watch the buffer fill in real time.
      maxBufferLength: 30,
      // --- live latency knobs (Phase 3) ---
      // How many segments back from the live edge to start playing. The default
      // of 3 is the single biggest source of delay: at 6s segments that is 18s
      // before anything else is counted. Lower is closer to live but leaves less
      // cushion, so a slow segment becomes a visible stall.
      liveSyncDurationCount: 2,
      // If we drift behind, play slightly fast to catch back up instead of
      // staying permanently late.
      maxLiveSyncPlaybackRate: 1.5,
      // Set true to see the same event stream in the browser console.
      debug: false,
    });
    hlsRef.current = hls;

    hls.on(Events.MEDIA_ATTACHED, () => push("info", "MSE MediaSource attached"));

    hls.on(Events.MANIFEST_PARSED, (_e, data: ManifestParsedData) => {
      // Pointing hls.js straight at a media playlist (our own ffmpeg output) is
      // legal — there just is no master, and the single level carries no
      // RESOLUTION, so don't claim one was parsed.
      const hasMaster = data.levels.length > 1 || data.levels[0]?.height > 0;
      push(
        "master",
        hasMaster
          ? `master.m3u8 parsed → ${data.levels.length} renditions, ${data.audioTracks.length} audio / ${data.subtitleTracks.length} subtitle tracks`
          : "no master playlist — loaded a media playlist directly (1 rendition)",
      );
      setLevels(
        data.levels.map((l, i) => ({
          index: i,
          height: l.height,
          width: l.width,
          bitrate: l.bitrate,
        })),
      );
    });

    hls.on(Events.LEVEL_LOADED, (_e, data: LevelLoadedData) => {
      const d = data.details;
      setIsLive(d.live);
      liveRef.current = d.live;
      setTargetDuration(d.targetduration);
      targetDurationRef.current = d.targetduration;
      push(
        "playlist",
        `media playlist L${data.level} → ${d.fragments.length} segments, target ${d.targetduration}s${d.live ? " (LIVE, will reload)" : " (VOD, ENDLIST)"}`,
      );
    });

    hls.on(Events.FRAG_LOADED, (_e, data: FragLoadedData) => {
      const kb = data.payload ? Math.round(data.payload.byteLength / 1024) : 0;
      push(
        "segment",
        `#${data.frag.sn} L${data.frag.level} ${fileName(data.frag.url)} · ${data.frag.duration.toFixed(1)}s · ${kb} KB`,
      );
    });

    hls.on(Events.LEVEL_SWITCHED, (_e, data: LevelSwitchedData) => {
      setActiveLevel(data.level);
      const l = hls.levels[data.level];
      push(
        "switch",
        l?.height
          ? `ABR switched to level ${data.level} (${l.height}p, ${kbps(l.bitrate)})`
          : `playing the only rendition available`,
      );
    });

    hls.on(Events.ERROR, (_e, data: ErrorData) => {
      push("error", `${data.type} / ${data.details}${data.fatal ? " (FATAL)" : ""}`);
      if (!data.fatal) return;
      // A missing local playlist means the ffmpeg step hasn't been run — retrying
      // forever would just spam 404s, so stop and say what to do instead.
      if (
        src.startsWith("/") &&
        data.details === Hls.ErrorDetails.MANIFEST_LOAD_ERROR
      ) {
        setError(
          src.startsWith("/live/")
            ? `${src} not found. Nothing is broadcasting — start it with: npm run media, then npm run push`
            : `${src} not found. Generate it first: ./scripts/make-hls.sh`,
        );
        hls.destroy();
        return;
      }
      switch (data.type) {
        case Hls.ErrorTypes.NETWORK_ERROR:
          hls.startLoad(); // retry from the current position
          break;
        case Hls.ErrorTypes.MEDIA_ERROR:
          hls.recoverMediaError(); // re-create the SourceBuffers
          break;
        default:
          setError(`${data.type}: ${data.details}`);
          hls.destroy();
      }
    });

    hls.loadSource(src);
    hls.attachMedia(video);

    return () => {
      hls.destroy();
      hlsRef.current = null;
    };
  }, [src, push]);

  // ---- poll the numbers that change continuously -------------------------
  React.useEffect(() => {
    const id = window.setInterval(() => {
      const video = videoRef.current;
      if (video) {
        const b = video.buffered;
        setBuffered(
          b.length ? b.end(b.length - 1) - video.currentTime : 0,
        );
      }
      if (hlsRef.current) setBandwidth(hlsRef.current.bandwidthEstimate);

      // liveSyncPosition is where hls.js *intends* to play a live stream. If the
      // playhead has fallen behind it — because you paused, or a stall dragged
      // you back — that gap is the drift.
      const edge = hlsRef.current?.liveSyncPosition;
      setLiveDrift(
        liveRef.current && video && typeof edge === "number"
          ? Math.max(0, edge - video.currentTime)
          : null,
      );
    }, 500);
    return () => window.clearInterval(id);
  }, []);

  /**
   * Jump to the live edge. Necessary because the segments covering where you
   * paused get deleted from the server — that video only survives in the local
   * buffer, and once it drains there is nothing left to play.
   */
  function goLive() {
    const video = videoRef.current;
    const edge = hlsRef.current?.liveSyncPosition;
    if (!video || typeof edge !== "number") return;
    video.currentTime = edge;
    void video.play().catch(() => {});
    push("info", `jumped to the live edge (was ${liveDrift?.toFixed(1)}s behind)`);
  }

  function onLevelChange(value: string) {
    setLevelValue(value);
    if (hlsRef.current) hlsRef.current.currentLevel = Number(value);
  }

  const levelOptions = [
    { value: "-1", label: "Auto (ABR)" },
    ...levels.map((l) => ({
      value: String(l.index),
      label: `${l.height}p · ${kbps(l.bitrate)}`,
    })),
  ];

  // A media playlist loaded without a master has no RESOLUTION, so height is 0.
  // Some drift is normal — the player deliberately sits a few segments back.
  // Only offer the jump once it is further behind than that by-design gap.
  const behindLive =
    isLive &&
    liveDrift !== null &&
    liveDrift > Math.max(4, targetDuration ?? 6);

  const activeLabel =
    activeLevel >= 0 && levels[activeLevel]
      ? levels[activeLevel].height
        ? `${levels[activeLevel].height}p`
        : "single"
      : "—";

  return (
    <Tooltip.Provider delayDuration={150}>
      <div className="flex flex-col gap-4">
        <div className="overflow-hidden rounded-xl border border-neutral-800 bg-black">
          <video
            ref={videoRef}
            controls
            playsInline
            muted
            className="aspect-video w-full bg-black"
          />
        </div>

        {error && (
          <p className="rounded-lg border border-red-900 bg-red-950/50 px-3 py-2 text-sm text-red-300">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <span className="rounded-md border border-neutral-700 px-2 py-1 text-xs text-neutral-300">
            engine:{" "}
            <span className="font-mono text-violet-400">
              {engine === "hlsjs" ? "hls.js + MSE" : engine}
            </span>
          </span>
          {isLive &&
            (behindLive ? (
              <button
                onClick={goLive}
                className="flex items-center gap-1.5 rounded-md border border-neutral-600 bg-neutral-800 px-2 py-1 text-xs font-semibold text-neutral-300 hover:border-red-500 hover:text-white"
              >
                <span className="size-2 rounded-full bg-neutral-500" />
                GO LIVE
                <span className="font-mono font-normal text-neutral-500">
                  −{liveDrift?.toFixed(0)}s
                </span>
              </button>
            ) : (
              <span className="flex items-center gap-1.5 rounded-md bg-red-600 px-2 py-1 text-xs font-semibold text-white">
                <span className="size-2 rounded-full bg-white" />
                LIVE
              </span>
            ))}
          {engine === "hlsjs" ? (
            <Select
              ariaLabel="Quality level"
              value={levelValue}
              onValueChange={onLevelChange}
              options={levelOptions}
            />
          ) : (
            <span className="text-xs text-neutral-500">
              Native playback — quality is chosen by the OS, not by JS.
            </span>
          )}

          <label className="ml-auto flex items-center gap-2 text-xs text-neutral-400">
            network log
            <Switch.Root
              checked={showLog}
              onCheckedChange={setShowLog}
              className="relative h-5 w-9 rounded-full bg-neutral-700 outline-none data-[state=checked]:bg-violet-600"
            >
              <Switch.Thumb className="block h-4 w-4 translate-x-0.5 rounded-full bg-white transition-transform data-[state=checked]:translate-x-[18px]" />
            </Switch.Root>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat
            label="Playing"
            value={activeLabel}
            hint="The rendition currently being appended to the buffer. In Auto mode hls.js swaps this on the fly — every swap is a new sub-playlist + segments in the Network tab."
          />
          <Stat
            label="Est. bandwidth"
            value={kbps(bandwidth)}
            hint="hls.js's rolling estimate from measured segment download speed. ABR picks the highest rendition whose BANDWIDTH fits under this."
          />
          <Stat
            label="Buffer ahead"
            value={`${buffered.toFixed(1)}s`}
            hint="Seconds already downloaded past the playhead. The player stops fetching segments when this reaches maxBufferLength (30s here), which is why Network goes quiet during playback."
          />
          <Stat
            label="Target duration"
            value={targetDuration ? `${targetDuration}s` : "—"}
            hint="EXT-X-TARGETDURATION: the longest segment. For live streams the player re-fetches the media playlist about once per target duration."
          />
        </div>

        {showLog && (
          <div className="rounded-xl border border-neutral-800 bg-neutral-950">
            <div className="border-b border-neutral-800 px-3 py-2 text-xs text-neutral-400">
              What the player is downloading — {title}
            </div>
            <ul className="max-h-72 overflow-y-auto p-2 font-mono text-xs">
              {log.length === 0 && (
                <li className="px-2 py-1 text-neutral-600">
                  Press play to see requests…
                </li>
              )}
              {log.map((e) => (
                <li key={e.id} className="flex gap-2 px-2 py-0.5">
                  <span className="text-neutral-600">{e.at}</span>
                  <span className={`w-16 shrink-0 ${KIND_STYLES[e.kind]}`}>
                    {e.kind}
                  </span>
                  <span className="text-neutral-300">{e.text}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Tooltip.Provider>
  );
}
