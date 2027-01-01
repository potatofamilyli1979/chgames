import { isTauriRuntime } from "../runtime";
import { loadAudioSettings, type AudioSettings } from "./settings";

interface AudioContextWindow extends Window {
  webkitAudioContext?: typeof AudioContext;
}

export type SoundKind = "place" | "capture" | "pass" | "end";

const BGM_ASSET_VERSION = "20270101";

/**
 * 背景音乐与棋声。
 *
 * - 背景音乐：public/audio/bgm.mp3（《松间弈》60 秒，128kbps，循环播放）。
 * - 网页端直接流式加载；Tauri/WebKitGTK 读取内置自定义协议音频不可靠，
 *   所以先 fetch 成 Blob URL 再交给 <audio>。
 * - 浏览器自动播放政策：首次 pointerdown/keydown/touchstart 后才开始播放。
 * - 落子/提子/停一手/终局音效全部用 Web Audio 现场合成木质、石子声，
 *   不引入来源不明的外部音效。
 * - 「乐」「效」开关互不影响，状态保存在 weiqi:audio:v1。
 */
export class WeiqiAudio {
  private settings: AudioSettings = loadAudioSettings();
  private music: HTMLAudioElement | null = null;
  private musicFailed = false;
  private preparePromise: Promise<HTMLAudioElement | null> | null = null;
  private gestureArmed = false;
  private audioContext: AudioContext | null = null;
  private sounds = new Map<SoundKind, AudioBuffer>();

  private readonly onGesture = (): void => {
    this.disarmGesture();
    this.playMusic();
  };

  setSettings(settings: AudioSettings): void {
    this.settings = { ...settings };
    if (this.settings.music) {
      this.playMusic();
    } else {
      this.music?.pause();
      this.disarmGesture();
    }
  }

  private musicUrl(): string {
    const base =
      typeof document !== "undefined" && document.baseURI
        ? document.baseURI
        : "http://localhost/";
    return new URL(
      `${import.meta.env.BASE_URL}audio/bgm.mp3?v=${BGM_ASSET_VERSION}`,
      base,
    ).href;
  }

  private async createMusic(): Promise<HTMLAudioElement | null> {
    if (typeof document === "undefined") return null;
    try {
      let source = this.musicUrl();
      // 桌面端（Tauri / WebKitGTK）先 fetch 成 Blob URL；网页端保持流式 URL。
      if (isTauriRuntime()) {
        try {
          const response = await fetch(source);
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const blob = await response.blob();
          if (blob.size === 0) throw new Error("empty audio");
          source = URL.createObjectURL(blob);
        } catch {
          // 取不到 Blob 时退回资源 URL，至少保留可能可用的播放路径。
        }
      }
      const audio = document.createElement("audio");
      audio.src = source;
      audio.loop = true;
      audio.preload = "auto";
      audio.volume = 0.32;
      audio.hidden = true;
      audio.setAttribute("aria-hidden", "true");
      audio.setAttribute("data-weiqi-music", "true");
      audio.addEventListener("error", () => {
        this.musicFailed = true;
      });
      document.body.appendChild(audio);
      this.music = audio;
      return audio;
    } catch {
      this.musicFailed = true;
      return null;
    }
  }

  private prepareMusic(): Promise<HTMLAudioElement | null> {
    if (this.musicFailed) return Promise.resolve(null);
    if (this.music) return Promise.resolve(this.music);
    if (this.preparePromise) return this.preparePromise;
    const promise = this.createMusic().finally(() => {
      if (this.preparePromise === promise) this.preparePromise = null;
    });
    this.preparePromise = promise;
    return promise;
  }

  private playMusic(): void {
    if (!this.settings.music || this.musicFailed) return;
    void this.prepareMusic().then((music) => {
      if (!music || !this.settings.music) return;
      if (!music.paused) {
        this.disarmGesture();
        return;
      }
      const attempt = music.play();
      if (attempt) {
        attempt
          .then(() => this.disarmGesture())
          .catch(() => this.armGesture());
      }
    });
  }

  private armGesture(): void {
    if (this.gestureArmed || typeof window === "undefined") return;
    this.gestureArmed = true;
    window.addEventListener("pointerdown", this.onGesture, { passive: true });
    window.addEventListener("keydown", this.onGesture);
    window.addEventListener("touchstart", this.onGesture, { passive: true });
  }

  private disarmGesture(): void {
    if (!this.gestureArmed || typeof window === "undefined") return;
    this.gestureArmed = false;
    window.removeEventListener("pointerdown", this.onGesture);
    window.removeEventListener("keydown", this.onGesture);
    window.removeEventListener("touchstart", this.onGesture);
  }

  private ensureAudioContext(): AudioContext | null {
    if (this.audioContext) return this.audioContext;
    if (typeof window === "undefined") return null;
    const Ctor = window.AudioContext ?? (window as AudioContextWindow).webkitAudioContext;
    if (!Ctor) return null;
    try {
      this.audioContext = new Ctor();
    } catch {
      return null;
    }
    return this.audioContext;
  }

  private buildSound(context: AudioContext, kind: SoundKind): AudioBuffer | null {
    const cached = this.sounds.get(kind);
    if (cached) return cached;
    try {
      const sampleRate = context.sampleRate;
      const durations: Record<SoundKind, number> = {
        place: 0.2,
        capture: 0.34,
        pass: 0.3,
        end: 0.9,
      };
      const duration = durations[kind];
      const frames = Math.ceil(sampleRate * duration);
      const buffer = context.createBuffer(1, frames, sampleRate);
      const data = buffer.getChannelData(0);
      let seed = 0x9e3779b9 ^ kind.length;
      const noise = (): number => {
        seed ^= seed << 13;
        seed ^= seed >>> 17;
        seed ^= seed << 5;
        return ((seed >>> 0) / 0xffffffff) * 2 - 1;
      };
      // 每次声源用一个带随机相位的衰减正弦 + 一小段噪声，模拟石子/木质敲击。
      const strike = (
        start: number,
        gain: number,
        frequency: number,
        decay: number,
        click: number,
      ): void => {
        const startFrame = Math.floor(start * sampleRate);
        const length = Math.ceil(sampleRate * Math.min(0.35, duration - start));
        for (let i = 0; i < length && startFrame + i < frames; i += 1) {
          const t = i / sampleRate;
          const attack = 1 - Math.exp(-t * 2200);
          const body =
            Math.sin(2 * Math.PI * frequency * t) * Math.exp(-t * decay) * 0.72 +
            Math.sin(2 * Math.PI * frequency * 2.03 * t + 0.4) * Math.exp(-t * decay * 2.2) * 0.2;
          const grain = noise() * click * Math.exp(-t * 150);
          data[startFrame + i] += (body + grain) * attack * gain;
        }
      };

      if (kind === "place") {
        strike(0, 0.5, 760, 42, 0.5);
        strike(0, 0.24, 190, 34, 0.1);
      } else if (kind === "capture") {
        strike(0, 0.45, 820, 46, 0.45);
        strike(0.055, 0.4, 610, 43, 0.4);
        strike(0.11, 0.36, 460, 40, 0.32);
        strike(0, 0.2, 160, 30, 0.08);
      } else if (kind === "pass") {
        strike(0, 0.3, 330, 32, 0.18);
        strike(0.1, 0.24, 260, 28, 0.12);
      } else {
        // 终局：低沉木磬声，衰减干净，不循环。
        strike(0, 0.3, 196, 5.2, 0.12);
        strike(0, 0.2, 294, 6, 0.06);
        strike(0.06, 0.14, 392, 8, 0);
      }
      for (let i = 0; i < frames; i += 1) {
        data[i] = Math.max(-1, Math.min(1, data[i]));
      }
      this.sounds.set(kind, buffer);
      return buffer;
    } catch {
      return null;
    }
  }

  play(kind: SoundKind): void {
    if (!this.settings.sfx) return;
    const context = this.ensureAudioContext();
    if (!context) return;
    const play = (): void => {
      const buffer = this.buildSound(context, kind);
      if (!buffer) return;
      try {
        const source = context.createBufferSource();
        source.buffer = buffer;
        const gain = context.createGain();
        gain.gain.value = kind === "end" ? 0.62 : kind === "capture" ? 0.56 : 0.5;
        source.connect(gain).connect(context.destination);
        source.start();
      } catch {
        /* 音频失败不影响走棋 */
      }
    };
    if (context.state === "suspended") {
      void context.resume().then(play).catch(() => {
        /* 等下一次用户手势 */
      });
    } else {
      play();
    }
  }
}

export const weiqiAudio = new WeiqiAudio();
