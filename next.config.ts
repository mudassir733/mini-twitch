import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
