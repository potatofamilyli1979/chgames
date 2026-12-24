#!/usr/bin/env bash
# 把使用者提供的背景音乐压成网页/桌面版使用的 MP3。
# 默认读取 sounds/bg.wav，写入 public/audio/bgm.mp3。
set -euo pipefail

cd "$(dirname "$0")/.."

SOURCE="${1:-sounds/bg.wav}"
OUTPUT="${2:-public/audio/bgm.mp3}"

if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "需要 ffmpeg 才能压缩背景音乐。" >&2
  exit 1
fi

ffmpeg -hide_banner -loglevel error -y \
  -i "$SOURCE" \
  -map_metadata -1 \
  -codec:a libmp3lame -b:a 128k -ar 44100 -ac 2 \
  "$OUTPUT"

ls -lh "$OUTPUT"
