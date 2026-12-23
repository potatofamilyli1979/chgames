#!/usr/bin/env python3
"""生成斗地主单机版使用的声音文件。

所有声音都是脚本合成的原创音频，不依赖第三方音乐素材：

  public/audio/bgm.wav    背景音乐（D 大调五声音阶的 8 小节循环）
  public/audio/*.wav      发牌、出牌、不出、叫分、炸弹、王炸、胜、负

运行需要 Python 3 和 numpy、scipy：

    python3 scripts/generate-audio.py

生成结果已经提交到仓库，普通运行游戏时不需要重新生成。
"""

from __future__ import annotations

import math
import wave
from pathlib import Path

import numpy as np
from scipy import signal

SR = 44100
ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "audio"


# ---------- 基础工具 ----------


def midi_to_hz(note: float) -> float:
    return 440.0 * 2.0 ** ((note - 69) / 12.0)


def time_axis(seconds: float) -> np.ndarray:
    return np.arange(int(round(seconds * SR)), dtype=np.float64) / SR


def fade_edges(x: np.ndarray, seconds: float = 0.01) -> np.ndarray:
    n = min(len(x) // 2, int(seconds * SR))
    if n <= 0:
        return x
    env_in = np.linspace(0.0, 1.0, n)
    env_out = np.linspace(1.0, 0.0, n)
    if x.ndim == 1:
        x[:n] *= env_in
        x[-n:] *= env_out
    else:
        x[:n] *= env_in[:, None]
        x[-n:] *= env_out[:, None]
    return x


def normalize(x: np.ndarray, peak: float = 0.85) -> np.ndarray:
    maximum = float(np.max(np.abs(x))) if len(x) else 0.0
    if maximum <= 1e-12:
        return x
    return x * (peak / maximum)


def write_wav(path: Path, samples: np.ndarray) -> None:
    x = np.asarray(samples, dtype=np.float64)
    if x.ndim == 1:
        x = x[:, None]
    x = np.clip(x, -1.0, 1.0)
    pcm = (x * 32767.0).astype("<i2")
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as wav:
        wav.setnchannels(x.shape[1])
        wav.setsampwidth(2)
        wav.setframerate(SR)
        wav.writeframes(pcm.tobytes())


def add_mono(buffer: np.ndarray, signal_samples: np.ndarray, start: float) -> None:
    index = int(round(start * SR))
    if index >= len(buffer):
        return
    if index < 0:
        signal_samples = signal_samples[-index:]
        index = 0
    count = min(len(signal_samples), len(buffer) - index)
    if count > 0:
        buffer[index : index + count] += signal_samples[:count]


def add_panned(
    buffer: np.ndarray,
    mono: np.ndarray,
    start: float,
    pan: float = 0.0,
) -> None:
    """把一个单声道音符按 pan (-1 左 ~ 1 右) 混入立体声缓冲。"""
    angle = (pan + 1.0) * math.pi / 4.0
    stereo = np.stack([mono * math.cos(angle), mono * math.sin(angle)], axis=1)
    index = int(round(start * SR))
    if index >= len(buffer):
        return
    if index < 0:
        stereo = stereo[-index:]
        index = 0
    count = min(len(stereo), len(buffer) - index)
    if count > 0:
        buffer[index : index + count] += stereo[:count]


def bandpass(x: np.ndarray, low: float, high: float, order: int = 2) -> np.ndarray:
    sos = signal.butter(order, [low, high], btype="bandpass", fs=SR, output="sos")
    return signal.sosfilt(sos, x)


def lowpass(x: np.ndarray, cutoff: float, order: int = 2) -> np.ndarray:
    sos = signal.butter(order, cutoff, btype="lowpass", fs=SR, output="sos")
    return signal.sosfilt(sos, x)


def highpass(x: np.ndarray, cutoff: float, order: int = 2) -> np.ndarray:
    sos = signal.butter(order, cutoff, btype="highpass", fs=SR, output="sos")
    return signal.sosfilt(sos, x)


def make_noise(rng: np.random.Generator, seconds: float) -> np.ndarray:
    return rng.standard_normal(int(round(seconds * SR)))


# ---------- 乐器 ----------


def pluck(freq: float, duration: float, amplitude: float) -> np.ndarray:
    """拨弦 / 扬琴感觉的短音，用于琶音和提示音。"""
    t = time_axis(duration)
    decay = min(1.1, max(0.22, 2.4 / math.sqrt(freq)))
    envelope = (1.0 - np.exp(-t / 0.003)) * np.exp(-t / decay)
    wave_shape = (
        np.sin(2 * math.pi * freq * t)
        + 0.34 * np.sin(2 * math.pi * 2 * freq * t + 0.2)
        + 0.16 * np.sin(2 * math.pi * 3 * freq * t + 0.45)
    )
    return fade_edges(wave_shape * envelope * amplitude, 0.006)


def flute(freq: float, duration: float, amplitude: float) -> np.ndarray:
    """柔和的长音，用于主旋律；带轻微的颤音。"""
    t = time_axis(duration)
    attack = min(0.18, duration * 0.25)
    release = min(0.35, duration * 0.4)
    env = 0.5 - 0.5 * np.cos(math.pi * np.clip(t / attack, 0, 1))
    env *= 0.5 + 0.5 * np.cos(
        math.pi * np.clip((t - (duration - release)) / release, 0, 1)
    )
    phase = 2 * math.pi * freq * t + 0.012 * np.sin(2 * math.pi * 5.0 * t)
    wave_shape = np.sin(phase) + 0.18 * np.sin(2 * phase + 0.3)
    return wave_shape * env * amplitude


def pad_note(freq: float, duration: float, amplitude: float) -> np.ndarray:
    t = time_axis(duration)
    attack = min(0.9, duration * 0.28)
    release = min(1.2, duration * 0.4)
    env = 0.5 - 0.5 * np.cos(math.pi * np.clip(t / attack, 0, 1))
    env *= 0.5 + 0.5 * np.cos(
        math.pi * np.clip((t - (duration - release)) / release, 0, 1)
    )
    wave_shape = (
        np.sin(2 * math.pi * freq * t)
        + 0.32 * np.sin(2 * math.pi * freq * 1.002 * t + 0.3)
        + 0.16 * np.sin(2 * math.pi * freq * 0.5 * t)
    )
    return wave_shape * env * amplitude


def bass_note(freq: float, duration: float, amplitude: float) -> np.ndarray:
    t = time_axis(duration)
    env = (1.0 - np.exp(-t / 0.012)) * np.exp(-t / (duration * 0.65))
    wave_shape = np.sin(2 * math.pi * freq * t) + 0.18 * np.sin(
        2 * math.pi * 2 * freq * t
    )
    return fade_edges(wave_shape * env * amplitude, 0.01)


# ---------- 背景音乐 ----------


CHORDS = [
    # Dmaj7
    {"bass": 50, "pad": [50, 57, 61, 66], "arp": [62, 66, 69, 73]},
    # Bm7
    {"bass": 47, "pad": [47, 54, 57, 62], "arp": [59, 62, 66, 69]},
    # Gmaj7
    {"bass": 43, "pad": [43, 50, 54, 59], "arp": [55, 59, 62, 66]},
    # A7
    {"bass": 45, "pad": [45, 52, 55, 61], "arp": [57, 61, 64, 67]},
]

PROGRESSION = [0, 1, 2, 3, 0, 1, 2, 3]
ARP_PATTERN = [0, 1, 2, 3, 2, 1, 2, 3]

MELODY = [
    [(0, 74, 2), (2, 78, 2), (4, 76, 1), (5, 74, 3)],
    [(0, 71, 2), (2, 74, 2), (4, 78, 2), (6, 76, 2)],
    [(0, 69, 2), (2, 71, 2), (4, 74, 2), (6, 71, 2)],
    [(0, 76, 2), (2, 74, 2), (4, 71, 2), (6, 69, 2)],
    [(0, 74, 2), (2, 76, 1), (3, 78, 3), (6, 81, 2)],
    [(0, 78, 2), (2, 76, 1), (3, 74, 2), (5, 71, 3)],
    [(0, 69, 1), (1, 71, 1), (2, 74, 2), (4, 76, 2), (6, 74, 2)],
    [(0, 74, 3), (3, 69, 1), (4, 66, 4)],
]


def make_reverb_impulse(rng: np.random.Generator, seconds: float = 1.8) -> np.ndarray:
    t = time_axis(seconds)
    impulse = rng.standard_normal(len(t)) * np.exp(-t / 0.5)
    impulse = lowpass(impulse, 4200.0)
    impulse /= max(1e-9, math.sqrt(float(np.sum(impulse**2))))
    return impulse


def render_bgm() -> np.ndarray:
    rng = np.random.default_rng(20261223)
    bpm = 76.0
    beat = 60.0 / bpm
    eighth = beat / 2.0
    bar = beat * 4.0
    bars = len(PROGRESSION)
    loop_seconds = bar * bars
    tail = 1.2
    total = loop_seconds + tail
    buffer = np.zeros((int(round(total * SR)), 2), dtype=np.float64)

    for bar_index, chord_index in enumerate(PROGRESSION):
        chord = CHORDS[chord_index]
        bar_start = bar_index * bar

        # 铺底和声：长音，慢起慢收
        for tone_index, note in enumerate(chord["pad"]):
            pad = pad_note(midi_to_hz(note), bar + 0.7, 0.036)
            add_panned(buffer, pad, bar_start, pan=-0.35 + 0.23 * tone_index)

        # 低音：每小节第 1、3 拍
        for step, length in ((0, 1.6), (4, 1.6)):
            bass = bass_note(midi_to_hz(chord["bass"]), beat * length, 0.13)
            add_panned(buffer, bass, bar_start + step * eighth, pan=0.0)

        # 拨弦琶音：轻快的分解和弦
        for step, pattern_index in enumerate(ARP_PATTERN):
            note = chord["arp"][pattern_index]
            pluck_note = pluck(midi_to_hz(note), eighth * 1.9, 0.045)
            add_panned(
                buffer,
                pluck_note,
                bar_start + step * eighth,
                pan=0.35 if step % 2 else -0.35,
            )

        # 主旋律
        for step, note, length in MELODY[bar_index]:
            duration = eighth * length * 0.96
            melody = flute(midi_to_hz(note), duration, 0.062)
            add_panned(buffer, melody, bar_start + step * eighth, pan=0.0)

    # 合成混响：比干声多一点空间感，但不盖过游戏音效
    dry = buffer
    wet = np.zeros_like(dry)
    for channel in range(2):
        impulse = make_reverb_impulse(rng)
        wet[:, channel] = signal.fftconvolve(
            dry[:, channel], impulse, mode="full"
        )[: len(dry)]
    mixed = dry * 0.9 + wet * 0.16

    # 结尾留出一点衰减，避免循环边缘出现明显咔嗒声
    fade_edges(mixed, 0.35)
    return normalize(mixed, 0.62)


# ---------- 音效 ----------


def make_deal() -> np.ndarray:
    rng = np.random.default_rng(11)
    total = 0.82
    out = np.zeros(int(total * SR), dtype=np.float64)
    tick_count = 9
    for i in range(tick_count):
        start = i * 0.062
        length = 0.06
        t = time_axis(length)
        noise = bandpass(
            make_noise(rng, length), 1100.0 + i * 90, 3600.0 + i * 120
        )
        env = (1.0 - np.exp(-t / 0.0015)) * np.exp(-t / 0.022)
        add_mono(out, fade_edges(noise * env * 0.35, 0.004), start)
    # 轻微的低频滑动，像一整叠牌被摊开
    t = time_axis(total)
    swell = bandpass(make_noise(rng, total), 250.0, 900.0)
    swell *= (1.0 - np.exp(-t / 0.1)) * np.exp(-t / 0.5) * 0.12
    out += fade_edges(swell, 0.02)
    return normalize(fade_edges(out, 0.015), 0.82)


def make_play() -> np.ndarray:
    rng = np.random.default_rng(12)
    total = 0.22
    t = time_axis(total)
    noise = bandpass(make_noise(rng, 0.06), 700.0, 3800.0)
    t_noise = time_axis(0.06)
    env_noise = (1.0 - np.exp(-t_noise / 0.002)) * np.exp(-t_noise / 0.025)
    slap = fade_edges(noise * env_noise, 0.004) * 0.9
    thump = np.sin(2 * math.pi * 130 * t) * np.exp(-t / 0.05) * 0.22
    thump *= np.clip(t / 0.003, 0, 1)
    out = np.zeros_like(t)
    add_mono(out, slap, 0.003)
    out += thump
    return normalize(fade_edges(out, 0.008), 0.86)


def make_pass() -> np.ndarray:
    t = time_axis(0.16)
    thump = np.sin(2 * math.pi * 175 * t) * np.exp(-t / 0.045) * 0.7
    noise = bandpass(
        make_noise(np.random.default_rng(13), 0.16), 250.0, 1100.0
    )
    noise *= (1.0 - np.exp(-t / 0.003)) * np.exp(-t / 0.035) * 0.18
    out = thump * np.clip(t / 0.004, 0, 1) + noise
    return normalize(fade_edges(out, 0.01), 0.6)


def make_bid() -> np.ndarray:
    t = time_axis(0.4)
    env = (1.0 - np.exp(-t / 0.004)) * np.exp(-t / 0.16)
    tone = (
        0.55 * np.sin(2 * math.pi * 880 * t)
        + 0.2 * np.sin(2 * math.pi * 1320 * t + 0.2)
        + 0.1 * np.sin(2 * math.pi * 440 * t)
    )
    out = tone * env
    return normalize(fade_edges(out, 0.01), 0.55)


def make_bomb() -> np.ndarray:
    rng = np.random.default_rng(14)
    total = 0.95
    t = time_axis(total)
    boom = signal.chirp(t, f0=130.0, t1=0.7, f1=38.0, method="logarithmic")
    boom *= np.exp(-t / 0.26) * 0.85
    noise = lowpass(make_noise(rng, total), 700.0)
    noise *= (1.0 - np.exp(-t / 0.004)) * np.exp(-t / 0.16) * 0.5
    out = boom + noise
    return normalize(fade_edges(out, 0.02), 0.94)


def make_rocket() -> np.ndarray:
    rng = np.random.default_rng(15)
    total = 1.25
    out = np.zeros(int(total * SR), dtype=np.float64)

    # 先向上“窜”一下
    rise_t = time_axis(0.18)
    rise = signal.chirp(rise_t, f0=360.0, t1=0.18, f1=1320.0, method="linear")
    rise *= (1.0 - np.exp(-rise_t / 0.01)) * np.exp(-rise_t / 0.12) * 0.14
    add_mono(out, rise, 0.0)
    whoosh = bandpass(make_noise(rng, 0.2), 900.0, 4200.0)
    whoosh *= (0.5 - 0.5 * np.cos(math.pi * time_axis(0.2) / 0.2)) * 0.2
    add_mono(out, whoosh, 0.0)

    # 两次爆炸
    t = time_axis(total - 0.18)
    boom = signal.chirp(t, f0=120.0, t1=0.8, f1=32.0, method="logarithmic")
    boom *= np.exp(-t / 0.3) * 0.9
    noise = lowpass(make_noise(rng, total - 0.18), 900.0)
    noise *= (1.0 - np.exp(-t / 0.004)) * np.exp(-t / 0.2) * 0.6
    add_mono(out, boom + noise, 0.16)
    return normalize(fade_edges(out, 0.02), 1.0)


def make_jingle(notes: list[int], falling: bool = False) -> np.ndarray:
    total = 0.2 * len(notes) + 0.7
    out = np.zeros(int(total * SR), dtype=np.float64)
    for index, note in enumerate(notes):
        start = index * 0.16
        duration = 0.65
        tone = pluck(midi_to_hz(note), duration, 0.3)
        add_mono(out, tone, start)
        # 柔和的八度泛音，让提示音不那么干
        add_mono(
            out,
            pluck(midi_to_hz(note + 12), duration * 0.7, 0.08),
            start + 0.005,
        )
    if falling:
        out = lowpass(out, 2600.0)
    return normalize(fade_edges(out, 0.02), 0.66 if falling else 0.74)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    files: dict[str, np.ndarray] = {
        "bgm.wav": render_bgm(),
        "deal.wav": make_deal(),
        "play.wav": make_play(),
        "pass.wav": make_pass(),
        "bid.wav": make_bid(),
        "bomb.wav": make_bomb(),
        "rocket.wav": make_rocket(),
        "win.wav": make_jingle([74, 78, 81, 86]),
        "lose.wav": make_jingle([69, 66, 64, 62], falling=True),
    }

    for name, samples in files.items():
        path = OUT_DIR / name
        write_wav(path, samples)
        channels = 1 if samples.ndim == 1 else samples.shape[1]
        seconds = len(samples) / SR
        peak = float(np.max(np.abs(samples)))
        print(
            f"{name:10s} {seconds:5.2f}s  {channels}ch  peak={peak:.2f}  "
            f"{path.stat().st_size / 1024:7.1f} KB"
        )


if __name__ == "__main__":
    main()
