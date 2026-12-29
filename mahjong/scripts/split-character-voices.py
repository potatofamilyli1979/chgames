#!/usr/bin/env python3
"""按静音间隔切分 MiniMax 生成的角色语音。

源文件位于 ``sounds/语音/MiniMax_..._<角色中文名>.wav``，每个文件包含 20 条语音，
顺序为：

    一、万、条、筒、东风、南风、西风、北风、白板、发财、红中、
    吃、碰、杠、胡、自摸、点炮、抢杠、流局、过

脚本用 ffmpeg 的 silencedetect 找出内部停顿，把每段裁成独立 WAV，并转成与开场白
一致的 16 kHz / 单声道 / 16-bit PCM。数字 2～9 从斗地主项目的角色语音目录复制。

用法：
    python3 scripts/split-character-voices.py
    python3 scripts/split-character-voices.py --source-dir /path/to/语音
"""

from __future__ import annotations

import argparse
import re
import shutil
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np

TARGET_RATE = 16_000
TARGET_PEAK = 0.88
MARGIN_SECONDS = 0.03
FADE_SECONDS = 0.012
MIN_SPEECH_SECONDS = 0.05
SILENCE_FILTER = "silencedetect=noise=-35dB:d=0.2"

CLIP_IDS = [
    "rank_1",
    "suit_wan",
    "suit_tiao",
    "suit_tong",
    "honor_east",
    "honor_south",
    "honor_west",
    "honor_north",
    "honor_white",
    "honor_green",
    "honor_red",
    "action_chi",
    "action_peng",
    "action_gang",
    "action_hu",
    "action_zimo",
    "action_dianpao",
    "action_qianggang",
    "action_liuju",
    "action_guo",
]

CHARACTER_IDS = {
    "宋江": "songjiang",
    "李逵": "likui",
    "武松": "wusong",
    "林冲": "linchong",
    "鲁智深": "luzhishen",
    "时迁": "shiqian",
    "吴用": "wuyong",
    "武大郎": "wudalang",
    "孙二娘": "sunerniang",
    "扈三娘": "husanniang",
    "潘金莲": "panjinlian",
    "王婆": "wangpo",
    "顾大嫂": "gudasao",
    "阎婆惜": "yanpoxi",
    "李师师": "lishishi",
}


def run(command: list[str], *, check: bool = True) -> subprocess.CompletedProcess[bytes]:
    result = subprocess.run(command, capture_output=True, check=False)
    if check and result.returncode != 0:
        stderr = result.stderr.decode("utf-8", errors="replace")
        raise RuntimeError(f"命令失败：{' '.join(command)}\n{stderr}")
    return result


def ffprobe_duration(path: Path) -> float:
    result = run(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=nw=1:nk=1",
            str(path),
        ]
    )
    return float(result.stdout.decode().strip())


def read_mono_pcm(path: Path) -> np.ndarray:
    """转成 16 kHz 单声道 float32 PCM，范围约 -1..1。"""
    result = run(
        [
            "ffmpeg",
            "-hide_banner",
            "-loglevel",
            "error",
            "-nostdin",
            "-i",
            str(path),
            "-f",
            "s16le",
            "-acodec",
            "pcm_s16le",
            "-ac",
            "1",
            "-ar",
            str(TARGET_RATE),
            "-",
        ]
    )
    samples = np.frombuffer(result.stdout, dtype="<i2")
    if samples.size == 0:
        raise RuntimeError(f"无法解码音频：{path}")
    return samples.astype(np.float32) / 32768.0


def silence_intervals(path: Path, duration: float) -> list[tuple[float, float]]:
    result = run(
        [
            "ffmpeg",
            "-hide_banner",
            "-nostdin",
            "-i",
            str(path),
            "-af",
            SILENCE_FILTER,
            "-f",
            "null",
            "-",
        ],
        check=False,
    )
    if result.returncode != 0:
        stderr = result.stderr.decode("utf-8", errors="replace")
        raise RuntimeError(f"静音检测失败：{path}\n{stderr}")
    stderr = result.stderr.decode("utf-8", errors="replace")
    intervals: list[tuple[float, float]] = []
    current_start: float | None = None
    for kind, value in re.findall(r"silence_(start|end):\s*([0-9.]+)", stderr):
        time = float(value)
        if kind == "start":
            current_start = time
        elif current_start is not None:
            if time > current_start:
                intervals.append((current_start, time))
            current_start = None
    if current_start is not None and current_start < duration:
        intervals.append((current_start, duration))

    merged: list[tuple[float, float]] = []
    for start, end in sorted(intervals):
        start = max(0.0, min(start, duration))
        end = max(0.0, min(end, duration))
        if end <= start:
            continue
        if merged and start <= merged[-1][1] + 0.001:
            merged[-1] = (merged[-1][0], max(merged[-1][1], end))
        else:
            merged.append((start, end))
    return merged


def speech_regions(
    duration: float, silences: list[tuple[float, float]]
) -> list[tuple[float, float]]:
    regions: list[tuple[float, float]] = []
    cursor = 0.0
    for start, end in silences:
        if start - cursor >= MIN_SPEECH_SECONDS:
            regions.append((cursor, start))
        cursor = max(cursor, end)
    if duration - cursor >= MIN_SPEECH_SECONDS:
        regions.append((cursor, duration))
    return regions


def fade_edges(segment: np.ndarray) -> None:
    fade = min(int(FADE_SECONDS * TARGET_RATE), segment.size // 4)
    if fade <= 0:
        return
    ramp = np.linspace(0.0, 1.0, fade, dtype=np.float32)
    segment[:fade] *= ramp
    segment[-fade:] *= ramp[::-1]


def write_clip(segment: np.ndarray, output: Path) -> None:
    peak = float(np.max(np.abs(segment))) if segment.size else 0.0
    if peak < 1e-5:
        raise RuntimeError(f"切出的语音近乎静音：{output}")
    segment = segment * (TARGET_PEAK / peak)
    pcm = np.clip(np.rint(segment * 32768.0), -32768, 32767).astype("<i2")
    output.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(output), "wb") as handle:
        handle.setnchannels(1)
        handle.setsampwidth(2)
        handle.setframerate(TARGET_RATE)
        handle.writeframes(pcm.tobytes())


def split_voice(source: Path, output_dir: Path, character_id: str) -> list[float]:
    duration = ffprobe_duration(source)
    silences = silence_intervals(source, duration)
    regions = speech_regions(duration, silences)
    if len(regions) != len(CLIP_IDS):
        raise RuntimeError(
            f"{source.name} 检测到 {len(regions)} 段语音，应为 {len(CLIP_IDS)} 段；"
            "请检查空白间隔或调整脚本阈值。"
        )
    samples = read_mono_pcm(source)
    total = samples.size / TARGET_RATE
    durations: list[float] = []
    for (start, end), clip_id in zip(regions, CLIP_IDS):
        left = max(0, int(round((start - MARGIN_SECONDS) * TARGET_RATE)))
        right = min(samples.size, int(round((end + MARGIN_SECONDS) * TARGET_RATE)))
        if right <= left:
            raise RuntimeError(f"{source.name} 的 {clip_id} 区间为空")
        segment = samples[left:right].copy()
        fade_edges(segment)
        write_clip(segment, output_dir / character_id / f"{clip_id}.wav")
        durations.append((right - left) / TARGET_RATE)
    print(
        f"{character_id:11s} {source.name}  "
        f"{len(regions)} 段 / {total:.2f}s  "
        f"最长 {max(durations):.2f}s"
    )
    return durations


def copy_reused_voice(
    character_id: str,
    reuse_root: Path,
    output_dir: Path,
) -> None:
    for rank in range(2, 10):
        clip = f"rank_{rank}.wav"
        source = reuse_root / character_id / clip
        if not source.is_file():
            raise RuntimeError(f"缺少可复用的斗地主语音：{source}")
        target = output_dir / character_id / clip
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)


def main() -> int:
    project = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--source-dir",
        type=Path,
        default=project / "sounds" / "语音",
        help="MiniMax 源语音目录（默认 sounds/语音）",
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=project / "public" / "voice",
        help="运行时输出目录（默认 public/voice）",
    )
    parser.add_argument(
        "--reuse-doudizhu",
        type=Path,
        default=project.parent / "doudizhu" / "public" / "voice",
        help="斗地主角色语音目录，用于复制数字 2～9",
    )
    args = parser.parse_args()

    source_dir: Path = args.source_dir
    output_dir: Path = args.output_dir
    reuse_root: Path = args.reuse_doudizhu
    if not source_dir.is_dir():
        raise SystemExit(f"源语音目录不存在：{source_dir}")
    if not reuse_root.is_dir():
        raise SystemExit(f"斗地主语音目录不存在：{reuse_root}")

    sources: dict[str, Path] = {}
    for path in sorted(source_dir.glob("MiniMax_*.wav")):
        name = path.stem.rsplit("_", 1)[-1]
        if name not in CHARACTER_IDS:
            raise SystemExit(f"源文件名中的角色未知：{path.name}")
        if name in sources:
            raise SystemExit(f"角色语音重复：{name}")
        sources[name] = path
    missing = sorted(set(CHARACTER_IDS) - set(sources))
    if missing:
        raise SystemExit(f"缺少角色语音：{'、'.join(missing)}")

    for name, character_id in CHARACTER_IDS.items():
        split_voice(sources[name], output_dir, character_id)
        copy_reused_voice(character_id, reuse_root, output_dir)

    total = len(CHARACTER_IDS) * (len(CLIP_IDS) + 8)
    print(f"完成：{len(CHARACTER_IDS)} 个角色 × 28 条 = {total} 个运行时 WAV。")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except RuntimeError as error:
        print(f"错误：{error}", file=sys.stderr)
        raise SystemExit(1)
