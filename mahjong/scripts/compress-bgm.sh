#!/bin/sh
# 把用户提供的牌桌闲声.wav 转成随包发布的 60 秒 MP3。
# 源 WAV 不进入仓库；仓库只保留压缩后的 public/audio/bgm.mp3。
set -eu

ROOT="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
INPUT="${1:-$ROOT/../牌桌闲声.wav}"
OUTPUT="$ROOT/public/audio/bgm.mp3"

if [ ! -f "$INPUT" ]; then
  echo "找不到背景音乐源文件：$INPUT" >&2
  exit 1
fi

mkdir -p "$(dirname "$OUTPUT")"
ffmpeg -y -hide_banner -loglevel error -i "$INPUT" -vn \
  -codec:a libmp3lame -b:a 128k -ar 44100 "$OUTPUT"
echo "已写入 $OUTPUT"
ffprobe -v error -show_entries format=duration,size -of default=noprint_wrappers=1 "$OUTPUT"
