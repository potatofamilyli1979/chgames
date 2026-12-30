#!/usr/bin/env python3
"""生成大富翁的本地短音效（骰子、购地、收租、事件卡、胜利）。

全部由正弦波、噪声和包络合成，不依赖外部素材或网络。
用法：python3 scripts/generate-audio.py
输出到 public/audio/*.wav（44.1kHz / 16bit / 单声道）。
"""
from __future__ import annotations

import math
import random
import struct
import wave
from pathlib import Path

RATE = 44100
OUT = Path(__file__).resolve().parent.parent / "public" / "audio"


def envelope(t: float, duration: float, attack: float = 0.008, release: float = 0.12) -> float:
    if t < attack:
        return t / attack
    if t > duration - release:
        return max(0.0, (duration - t) / release)
    return 1.0


def mix_tone(
    samples: list[float],
    start: float,
    duration: float,
    freq: float,
    volume: float,
    *,
    harmonic: float = 0.0,
    decay: float = 2.0,
) -> None:
    first = int(start * RATE)
    count = int(duration * RATE)
    for i in range(count):
        index = first + i
        if index >= len(samples):
            break
        t = i / RATE
        env = envelope(t, duration) * math.exp(-decay * t)
        value = math.sin(2 * math.pi * freq * t)
        if harmonic:
            value += harmonic * math.sin(2 * math.pi * freq * 2 * t)
        samples[index] += value * env * volume


def add_noise(
    samples: list[float],
    start: float,
    duration: float,
    volume: float,
    rng: random.Random,
    lowpass: float = 0.72,
) -> None:
    first = int(start * RATE)
    count = int(duration * RATE)
    last = 0.0
    for i in range(count):
        index = first + i
        if index >= len(samples):
            break
        t = i / RATE
        env = envelope(t, duration, 0.003, min(0.08, duration / 2))
        raw = rng.uniform(-1.0, 1.0)
        last = last * lowpass + raw * (1 - lowpass)
        samples[index] += last * env * volume


def write_wav(name: str, samples: list[float], peak: float = 0.86) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    highest = max((abs(value) for value in samples), default=1.0) or 1.0
    scale = peak / highest
    frames = bytearray()
    for value in samples:
        clipped = max(-1.0, min(1.0, value * scale))
        frames.extend(struct.pack("<h", int(clipped * 32767)))
    with wave.open(str(OUT / name), "wb") as audio:
        audio.setnchannels(1)
        audio.setsampwidth(2)
        audio.setframerate(RATE)
        audio.writeframes(bytes(frames))
    print(f"wrote {OUT / name}")


def make_dice() -> list[float]:
    rng = random.Random(11)
    samples = [0.0] * int(0.52 * RATE)
    # 三下由重到轻的落桌声，模拟两枚骨牌骰子滚动。
    for start, volume in ((0.0, 0.9), (0.13, 0.62), (0.25, 0.42)):
        add_noise(samples, start, 0.12, volume, rng, lowpass=0.55)
        mix_tone(samples, start, 0.09, 150, volume * 0.38, harmonic=0.2, decay=9)
    mix_tone(samples, 0.35, 0.16, 740, 0.16, harmonic=0.3)
    return samples


def make_buy() -> list[float]:
    samples = [0.0] * int(0.5 * RATE)
    for offset, freq, volume in ((0.0, 988, 0.42), (0.09, 1319, 0.34), (0.18, 1568, 0.26)):
        mix_tone(samples, offset, 0.28, freq, volume, harmonic=0.34, decay=3.3)
    return samples


def make_rent() -> list[float]:
    samples = [0.0] * int(0.62 * RATE)
    for offset, freq, volume in ((0.0, 523, 0.4), (0.12, 392, 0.34), (0.24, 294, 0.28)):
        mix_tone(samples, offset, 0.32, freq, volume, harmonic=0.28, decay=3.0)
    return samples


def make_card() -> list[float]:
    rng = random.Random(23)
    samples = [0.0] * int(0.46 * RATE)
    add_noise(samples, 0.0, 0.2, 0.4, rng, lowpass=0.88)
    mix_tone(samples, 0.14, 0.25, 880, 0.24, harmonic=0.25)
    mix_tone(samples, 0.23, 0.2, 1175, 0.16, harmonic=0.22)
    return samples


def make_win() -> list[float]:
    samples = [0.0] * int(1.6 * RATE)
    notes = (523, 659, 784, 1047, 1319, 1568)
    for index, freq in enumerate(notes):
        mix_tone(samples, index * 0.13, 0.5, freq, 0.3, harmonic=0.38, decay=2.3)
    mix_tone(samples, 0.78, 0.8, 1047, 0.2, harmonic=0.3, decay=1.4)
    mix_tone(samples, 0.78, 0.8, 1319, 0.14, harmonic=0.25, decay=1.4)
    return samples


def main() -> None:
    write_wav("dice.wav", make_dice())
    write_wav("buy.wav", make_buy())
    write_wav("rent.wav", make_rent())
    write_wav("card.wav", make_card())
    write_wav("win.wav", make_win())


if __name__ == "__main__":
    main()
