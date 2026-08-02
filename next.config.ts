import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      // Phase 3. node-media-server serves the live HLS on :8000, but it mounts
      // express.static *before* cors(), so static files never get an
      // Access-Control-Allow-Origin header and hls.js (which uses XHR) is
      // blocked. Proxying through Next makes it same-origin, so no CORS needed.
      {
        source: "/live/:path*",
        destination: "http://localhost:8000/live/:path*",
      },
    ];
  },
  async headers() {
    return [
      {
        // Static files under public/ are served as-is, and Next guesses their
        // Content-Type. It guesses wrong for HLS, which Safari's native player
        // cares about (hls.js doesn't — it just parses the text either way).
        source: "/hls/:path*.m3u8",
        headers: [
          { key: "Content-Type", value: "application/vnd.apple.mpegurl" },
          // Segments are content-addressed by name here, but the playlist must
          // never be cached or a live stream would never see new segments.
          { key: "Cache-Control", value: "no-cache" },
        ],
      },
      {
        source: "/hls/:path*.ts",
        headers: [{ key: "Content-Type", value: "video/mp2t" }],
      },
    ];
  },
};

export default nextConfig;
