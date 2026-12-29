import { isTauriRuntime } from "../runtime";
import { loadAudioSettings, type AudioSettings } from "./settings";

export type SoundName = "tile" | "claim" | "win";

const VOLUME: Record<SoundName, number> = {
  tile: 0.35,
  claim: 0.5,
  win: 0.6,
};
const VOICE_VOLUME = 0.85;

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
  private introVoiceAudio: HTMLAudioElement | null = null;
  private introVoiceIds: readonly string[] | null = null;
  private introVoiceIndex = 0;
  private introVoiceRun = 0;
  private introVoiceGestureArmed = false;
  private introVoiceUrls = new Map<string, string>();

  private readonly onGesture = (): void => {
    this.disarmGesture();
    this.playMusic();
  };

  private readonly onIntroVoiceGesture = (): void => {
    this.disarmIntroVoiceGesture();
    this.retryPendingIntroVoice();
  };

  setSettings(settings: AudioSettings): void {
    this.settings = { ...settings };
    if (!this.settings.voice) this.stopIntroVoices();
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
    return this.resolveAssetUrl(`audio/${file}`);
  }

  /** 解析 public/ 下的本地媒体；Tauri 的 WebKit 通过 Blob URL 播放更可靠。 */
  private async resolveAssetUrl(path: string): Promise<string | null> {
    if (typeof document === "undefined") return null;
    const direct = new URL(`${import.meta.env.BASE_URL}${path}`, document.baseURI).href;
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

  private async resolveIntroVoiceUrl(id: string): Promise<string | null> {
    const cached = this.introVoiceUrls.get(id);
    if (cached) return cached;
    const url = await this.resolveAssetUrl(`voice/intro/${id}.wav`);
    if (url) this.introVoiceUrls.set(id, url);
    return url;
  }

  private introVoiceElement(): HTMLAudioElement | null {
    if (typeof document === "undefined") return null;
    if (this.introVoiceAudio) return this.introVoiceAudio;
    const audio = document.createElement("audio");
    audio.preload = "auto";
    audio.volume = VOICE_VOLUME;
    audio.hidden = true;
    audio.setAttribute("aria-hidden", "true");
    audio.setAttribute("data-mahjong-voice", "intro");
    document.body.appendChild(audio);
    this.introVoiceAudio = audio;
    return audio;
  }

  private stopIntroVoiceAudio(): void {
    const audio = this.introVoiceAudio;
    if (!audio) return;
    audio.onended = null;
    audio.onerror = null;
    audio.pause();
    try {
      audio.currentTime = 0;
    } catch {
      /* 媒体尚未加载完成 */
    }
  }

  private disarmIntroVoiceGesture(): void {
    if (!this.introVoiceGestureArmed || typeof window === "undefined") return;
    this.introVoiceGestureArmed = false;
    window.removeEventListener("pointerdown", this.onIntroVoiceGesture);
    window.removeEventListener("keydown", this.onIntroVoiceGesture);
    window.removeEventListener("touchstart", this.onIntroVoiceGesture);
  }

  private armIntroVoiceGesture(): void {
    if (this.introVoiceGestureArmed || typeof window === "undefined") return;
    this.introVoiceGestureArmed = true;
    window.addEventListener("pointerdown", this.onIntroVoiceGesture, { passive: true });
    window.addEventListener("keydown", this.onIntroVoiceGesture);
    window.addEventListener("touchstart", this.onIntroVoiceGesture, { passive: true });
  }

  private cancelIntroVoice(): void {
    this.introVoiceRun += 1;
    this.introVoiceIds = null;
    this.introVoiceIndex = 0;
    this.disarmIntroVoiceGesture();
    this.stopIntroVoiceAudio();
  }

  private finishIntroVoice(): void {
    this.introVoiceIds = null;
    this.introVoiceIndex = 0;
    this.disarmIntroVoiceGesture();
    const audio = this.introVoiceAudio;
    if (audio) {
      audio.onended = null;
      audio.onerror = null;
    }
  }

  private retryPendingIntroVoice(): void {
    if (!this.settings.voice || !this.introVoiceIds) return;
    if (this.introVoiceIndex >= this.introVoiceIds.length) return;
    this.introVoiceRun += 1;
    this.stopIntroVoiceAudio();
    void this.playIntroVoiceAt(this.introVoiceIndex, this.introVoiceRun);
  }

  private async playIntroVoiceAt(index: number, run: number): Promise<void> {
    if (!this.settings.voice) return;
    if (run !== this.introVoiceRun) return;
    const ids = this.introVoiceIds;
    if (!ids || index >= ids.length) {
      if (run === this.introVoiceRun) this.finishIntroVoice();
      return;
    }
    const id = ids[index];
    this.introVoiceIndex = index;
    const audio = this.introVoiceElement();
    if (!audio) return;
    const url = await this.resolveIntroVoiceUrl(id);
    if (run !== this.introVoiceRun || !this.settings.voice) return;
    if (!url) {
      void this.playIntroVoiceAt(index + 1, run);
      return;
    }
    audio.setAttribute("data-voice-id", id);
    audio.pause();
    audio.src = url;
    try {
      audio.currentTime = 0;
    } catch {
      /* 媒体尚未加载完成 */
    }
    const next = (): void => {
      if (run === this.introVoiceRun) void this.playIntroVoiceAt(index + 1, run);
    };
    audio.onended = next;
    audio.onerror = next;
    try {
      const attempt = audio.play();
      if (attempt) await attempt;
    } catch (error) {
      if (run !== this.introVoiceRun) return;
      const name = (error as { name?: string } | null)?.name;
      if (name === "NotAllowedError") {
        this.introVoiceIndex = index;
        this.armIntroVoiceGesture();
        return;
      }
      // 文件缺失或格式不支持时跳过这一句，继续下一位角色。
      void this.playIntroVoiceAt(index + 1, run);
    }
  }

  /**
   * 播放角色开场白。按传入顺序逐句播放；如果浏览器阻止自动播放，
   * 会在第一次 pointerdown/keydown/touchstart 后从当前这句继续。
   */
  playIntroVoices(ids: readonly string[]): void {
    if (!this.settings.voice || ids.length === 0) return;
    this.cancelIntroVoice();
    this.introVoiceIds = ids.slice();
    this.introVoiceIndex = 0;
    this.introVoiceRun += 1;
    const audio = this.introVoiceElement();
    if (audio) {
      audio.setAttribute("data-voice-queue", ids.join(","));
      audio.removeAttribute("data-voice-id");
    }
    void this.playIntroVoiceAt(0, this.introVoiceRun);
  }

  /** 停止当前/等待播放的开场白。 */
  stopIntroVoices(): void {
    this.cancelIntroVoice();
  }
}

export const mahjongAudio = new MahjongAudio();
