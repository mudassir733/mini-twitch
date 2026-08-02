#!/usr/bin/env bash
# Phase 2 — turn a normal video file into HLS chunks + a playlist.
#
#   ./scripts/make-hls.sh [input] [outdir]
#
# Defaults to media/video.mp4 -> public/hls/, which Next.js then serves at
# http://localhost:3000/hls/playlist.m3u8
set -euo pipefail

INPUT="${1:-media/video.mp4}"
OUTDIR="${2:-public/hls}"
SEGMENT_SECONDS=6
FPS=24                       # must match the source; ffprobe it if unsure
GOP=$(( FPS * 2 ))           # keyframe every 2s, so a 6s cut always lands on one

mkdir -p "$OUTDIR"
rm -f "$OUTDIR"/*.ts "$OUTDIR"/*.m3u8

ffmpeg -hide_banner -y -i "$INPUT" \
  -c:v libx264 -profile:v main -crf 20 -preset veryfast \
  -g "$GOP" -keyint_min "$GOP" -sc_threshold 0 \
  -c:a aac -b:a 128k -ac 2 \
  -f hls \
  -hls_time "$SEGMENT_SECONDS" \
  -hls_playlist_type vod \
  -hls_segment_type mpegts \
  -hls_list_size 0 \
  -hls_segment_filename "$OUTDIR/segment_%03d.ts" \
  "$OUTDIR/playlist.m3u8"

echo
echo "Wrote $(ls "$OUTDIR"/*.ts | wc -l) segments to $OUTDIR"
du -sh "$OUTDIR"
