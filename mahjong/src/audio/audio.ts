import { isTauriRuntime } from "../runtime";
import { loadAudioSettings, type AudioSettings } from "./settings";

export type SoundName = "tile" | "claim" | "win";

const VOLUME: Record<SoundName, number> = {
  tile: 0.35,
  claim: 0.5,
  win: 0.6,
};

/**
 * 本地背景音乐与音效。
 *
 * - 背景音乐：public/audio/bgm.mp3（牌桌闲声，60 秒循环）。
 * - 音效：public/audio/{tile,claim,win}.wav。
 * - 浏览器/WebView 自动播放受限时，在第一次 pointerdown/keydown/touchstart 后重试。
 * - Tauri/WebKitGTK 无法直接读取自定义协议媒体时，先 fetch 成 Blob URL 再播放。
 */
export class MahjongAudio {
  private settings: AudioSettings = loadAudioSettings();
  private tracks = new Map<SoundName, HTMLAudioElement>();
  private music: HTMLAudioElement | null = null;
  private musicFailed = false;
  private preparePromise: Promise<HTMLAudioElement | null> | null = null;
  private gestureArmed = false;

  private readonly onGesture = (): void => {
    this.disarmGesture();
    this.playMusic();
  };

  setSettings(settings: AudioSettings): void {
    this.settings = { ...settings };
    if (this.settings.sfx) {
      // 无需立刻播放音效；下次动作会按需创建。
    } else {
      for (const track of this.tracks.values()) {
        track.pause();
      }
    }
    if (this.settings.bgm) {
      this.playMusic();
    } else {
      this.music?.pause();
      this.disarmGesture();
    }
  }

  private async resolveMediaUrl(file: string): Promise<string | null> {
    if (typeof document === "undefined") return null;
    const direct = new URL(`${import.meta.env.BASE_URL}audio/${file}`, document.baseURI).href;
    if (!isTauriRuntime()) return direct;
    try {
      const response = await fetch(direct);
      if (!response.ok) return direct;
      const blob = await response.blob();
      if (blob.size === 0) return direct;
      return URL.createObjectURL(blob);
    } catch {
      return direct;
    }
  }

  private async prepareMusic(): Promise<HTMLAudioElement | null> {
    if (this.musicFailed) return null;
    if (this.music) return this.music;
    if (this.preparePromise) return this.preparePromise;
    const promise = (async () => {
      if (typeof document === "undefined") return null;
      try {
        const source = await this.resolveMediaUrl("bgm.mp3");
        if (!source) return null;
        const audio = document.createElement("audio");
        audio.src = source;
        audio.loop = true;
        audio.preload = "auto";
        audio.volume = 0.28;
        audio.hidden = true;
        audio.setAttribute("aria-hidden", "true");
        audio.setAttribute("data-mahjong-music", "true");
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
    })().finally(() => {
      if (this.preparePromise === promise) this.preparePromise = null;
    });
    this.preparePromise = promise;
    return promise;
  }

  private playMusic(): void {
    if (!this.settings.bgm || this.musicFailed) return;
    void this.prepareMusic().then((music) => {
      if (!music || !this.settings.bgm) return;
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

  play(name: SoundName): void {
    if (!this.settings.sfx) return;
    const existing = this.tracks.get(name);
    if (existing) {
      try {
        existing.currentTime = 0;
        void existing.play().catch(() => {});
      } catch {
        /* 自动播放策略/音频设备错误不影响对局 */
      }
      return;
    }
    void this.resolveMediaUrl(`${name}.wav`).then((source) => {
      if (!source || !this.settings.sfx) return;
      const track = this.tracks.get(name);
      if (track) return;
      try {
        const audio = new Audio(source);
        audio.preload = "auto";
        audio.volume = VOLUME[name];
        this.tracks.set(name, audio);
        void audio.play().catch(() => {
          this.tracks.delete(name);
        });
      } catch {
        /* ignore */
      }
    });
  }
}

export const mahjongAudio = new MahjongAudio();
