#!/usr/bin/env python3
"""生成麻将桌面使用的本地 WAV 音效（无外部采样、无网络依赖）。

用法：python3 scripts/generate-audio.py
输出：public/audio/{claim,win}.wav

出牌音效 ``tile.wav`` 与掷骰子音效 ``dice.mp3`` 由使用者提供的源文件复制而来，
不在本脚本中生成，避免重新运行脚本时覆盖这两个素材。
"""
from __future__ import annotations

import math
import struct
import wave
from pathlib import Path

RATE = 22050
OUT_DIR = Path(__file__).resolve().parent.parent / "public" / "audio"


def envelope(t: float, attack: float, decay: float) -> float:
    return (1.0 - math.exp(-t * attack)) * math.exp(-t * decay)


def tone(t: float, freq: float, amp: float) -> float:
    return math.sin(2.0 * math.pi * freq * t) * amp


def write_wav(name: str, samples: list[float]) -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    peak = max(1.0, max(abs(value) for value in samples))
    data = [int(max(-1.0, min(1.0, value / peak)) * 32767) for value in samples]
    with wave.open(str(OUT_DIR / name), "wb") as handle:
        handle.setnchannels(1)
        handle.setsampwidth(2)
        handle.setframerate(RATE)
        handle.writeframes(b"".join(struct.pack("<h", value) for value in data))
    print(f"wrote {OUT_DIR / name} ({len(data) / RATE:.2f}s)")


def make_claim() -> list[float]:
    length = int(RATE * 0.26)
    out: list[float] = []
    for i in range(length):
        t = i / RATE
        first = envelope(t, 800.0, 17.0) * (tone(t, 660.0, 0.42) + tone(t, 1320.0, 0.14))
        delayed = t - 0.11
        second = 0.0
        if delayed > 0:
            second = envelope(delayed, 900.0, 15.0) * (
                tone(delayed, 990.0, 0.4) + tone(delayed, 1980.0, 0.1)
            )
        out.append((first + second) * 0.6)
    return out


def make_win() -> list[float]:
    notes = [523.25, 659.25, 783.99, 1046.5]
    length = int(RATE * 0.7)
    out: list[float] = []
    for i in range(length):
        t = i / RATE
        value = 0.0
        for index, freq in enumerate(notes):
            start = index * 0.09
            local = t - start
            if local < 0:
                continue
            value += envelope(local, 1100.0, 5.5) * (
                tone(local, freq, 0.28) + tone(local, freq * 2, 0.08)
            )
        out.append(value * 0.5)
    return out


def main() -> None:
    write_wav("claim.wav", make_claim())
    write_wav("win.wav", make_win())


if __name__ == "__main__":
    main()
