#!/usr/bin/env bash
# Phase 3 — pretend to be OBS. Pushes a video into the RTMP server on a loop,
# so you have a "live" broadcast without a camera.
#
#   ./scripts/push-stream.sh [input] [stream-key]
#
# The burned-in clock is the point: compare it against the clock in the player
# to see exactly how many seconds of latency the pipeline adds.
set -euo pipefail

INPUT="${1:-media/video.mp4}"
KEY="${2:-mystream}"
FPS=24
# Keyframe interval, in seconds. The broadcaster decides this, and it caps how
# short the server's segments can be — a segment must start on a keyframe, so
# asking for 1s segments while sending keyframes every 2s gets you 2s segments.
GOP_SECONDS="${GOP_SECONDS:-2}"
GOP=$(( FPS * GOP_SECONDS ))

exec ffmpeg -hide_banner -loglevel warning \
  -re -stream_loop -1 -i "$INPUT" \
  -vf "drawtext=text='%{localtime\:%H\\\\\:%M\\\\\:%S}':fontsize=48:fontcolor=white:box=1:boxcolor=black@0.6:x=20:y=20" \
  -c:v libx264 -preset veryfast -tune zerolatency -b:v 2500k \
  -g "$GOP" -keyint_min "$GOP" -sc_threshold 0 \
  -c:a aac -b:a 128k -ar 44100 \
  -f flv "rtmp://localhost:1935/live/$KEY"
