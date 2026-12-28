import { isTauriRuntime } from "../runtime";
import { loadAudioSettings, type AudioSettings } from "./settings";

interface AudioContextWindow extends Window {
  webkitAudioContext?: typeof AudioContext;
}

/**
 * 背景音乐和落子音效。
 * 背景音乐使用 <audio> 循环播放 /audio/jingyi.mp3；
 * 落子音效在第一次需要时创建 AudioContext，用合成的短促木质声，不依赖额外音频文件。
 */
export class XiangqiAudio {
  private settings: AudioSettings = loadAudioSettings();
  private music: HTMLAudioElement | null = null;
  private musicFailed = false;
  private preparePromise: Promise<HTMLAudioElement | null> | null = null;
  private audioContext: AudioContext | null = null;
  private moveBuffer: AudioBuffer | null = null;
  private gestureArmed = false;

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

  private async createMusic(): Promise<HTMLAudioElement | null> {
    if (typeof document === "undefined") return null;
    try {
      const directUrl = new URL(
        `${import.meta.env.BASE_URL}audio/jingyi.mp3`,
        document.baseURI,
      ).href;
      let source = directUrl;
      // 桌面端（Tauri / WebKitGTK）的媒体管线不能直接读取内置的自定义协议音频；
      // 先 fetch 完整音频再转成 Blob URL 交给 <audio>。网页端仍使用流式 URL。
      if (isTauriRuntime()) {
        try {
          const response = await fetch(directUrl);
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
      audio.volume = 0.35;
      audio.hidden = true;
      audio.setAttribute("aria-hidden", "true");
      audio.setAttribute("data-xiangqi-music", "true");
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
    const Ctor =
      window.AudioContext ??
      (window as AudioContextWindow).webkitAudioContext;
    if (!Ctor) return null;
    try {
      this.audioContext = new Ctor();
    } catch {
      return null;
    }
    return this.audioContext;
  }

  private ensureMoveBuffer(context: AudioContext): AudioBuffer | null {
    if (this.moveBuffer) return this.moveBuffer;
    try {
      const duration = 0.16;
      const frames = Math.ceil(context.sampleRate * duration);
      const buffer = context.createBuffer(1, frames, context.sampleRate);
      const data = buffer.getChannelData(0);
      let seed = 0x2f6e2b1;
      for (let i = 0; i < frames; i += 1) {
        seed ^= seed << 13;
        seed ^= seed >>> 17;
        seed ^= seed << 5;
        const noise = ((seed >>> 0) / 0xffffffff) * 2 - 1;
        const time = i / context.sampleRate;
        const attack = 1 - Math.exp(-time * 1600);
        const tone =
          Math.sin(2 * Math.PI * 740 * time) * 0.5 +
          Math.sin(2 * Math.PI * 1480 * time) * 0.22 +
          Math.sin(2 * Math.PI * 210 * time) * 0.18;
        const wood = tone * Math.exp(-time * 34);
        const click = noise * 0.45 * Math.exp(-time * 180);
        data[i] = Math.max(-1, Math.min(1, (wood + click) * attack * 0.55));
      }
      this.moveBuffer = buffer;
      return buffer;
    } catch {
      return null;
    }
  }

  /** 落子/吃子时播放一声短促的木质落子声。 */
  playMoveSound(): void {
    if (!this.settings.sfx) return;
    const context = this.ensureAudioContext();
    if (!context) return;
    const play = (): void => {
      const buffer = this.ensureMoveBuffer(context);
      if (!buffer) return;
      try {
        const source = context.createBufferSource();
        source.buffer = buffer;
        const gain = context.createGain();
        gain.gain.value = 0.6;
        source.connect(gain).connect(context.destination);
        source.start();
      } catch {
        /* 不因音频错误影响走棋 */
      }
    };
    if (context.state === "suspended") {
      void context.resume().then(play).catch(() => {
        /* 没有用户手势时，下一次手势后仍可继续 */
      });
    } else {
      play();
    }
  }
}

export const xiangqiAudio = new XiangqiAudio();
