import type { CharacterId } from "../characters";
import type { SoundName } from "../core/types";
import { isTauriRuntime } from "../runtime";
import { assetUrl } from "../ui/assetUrl";
import { loadAudioSettings, type AudioSettings } from "./settings";

const VOLUME: Record<SoundName, number> = {
  dice: 0.55,
  buy: 0.52,
  rent: 0.55,
  card: 0.5,
  win: 0.62,
};
const SOUND_FILES: Record<SoundName, string> = {
  dice: "dice.wav",
  buy: "buy.wav",
  rent: "rent.wav",
  card: "card.wav",
  win: "win.wav",
};
/** 替换同名音频后提升版本，避免浏览器/WebView 继续播放缓存里的旧文件。 */
const AUDIO_ASSET_VERSION = "20261230";
const VOICE_VOLUME = 0.85;

/**
 * 本地背景音乐、短音效与角色开场白。
 *
 * - 背景音乐：public/audio/bgm.mp3（由工作区的《长安市声》压缩为 60 秒循环）。
 * - 音效：public/audio/dice/buy/rent/card/win.wav，全部本地合成。
 * - 开场白：public/voice/intro/<角色 id>.wav，复用麻将/斗地主的水浒语音。
 * - 自动播放受限时，在第一次 pointerdown/keydown/touchstart 后重试。
 * - Tauri/WebKitGTK 无法直接读取自定义协议媒体时，先 fetch 成 Blob URL 再播放。
 */
export class DafuwengAudio {
  private settings: AudioSettings = loadAudioSettings();
  private tracks = new Map<SoundName, HTMLAudioElement>();
  private music: HTMLAudioElement | null = null;
  private musicFailed = false;
  private preparePromise: Promise<HTMLAudioElement | null> | null = null;
  private gestureArmed = false;
  private pendingSound: SoundName | null = null;
  private sfxGestureArmed = false;
  private introAudio: HTMLAudioElement | null = null;
  private introUrls = new Map<string, string>();
  private introGestureArmed = false;
  private pendingIntroId: CharacterId | null = null;

  private readonly onGesture = (): void => {
    this.disarmGesture();
    this.playMusic();
  };

  private readonly onSfxGesture = (): void => {
    this.disarmSfxGesture();
    const name = this.pendingSound;
    this.pendingSound = null;
    if (name) this.play(name);
  };

  private readonly onIntroGesture = (): void => {
    this.disarmIntroGesture();
    const id = this.pendingIntroId;
    this.pendingIntroId = null;
    if (id) this.playIntro(id);
  };

  setSettings(settings: AudioSettings): void {
    this.settings = { ...settings };
    if (!this.settings.voice) {
      this.pendingIntroId = null;
      this.disarmIntroGesture();
      this.introAudio?.pause();
    }
    if (!this.settings.sfx) {
      this.pendingSound = null;
      this.disarmSfxGesture();
      for (const track of this.tracks.values()) track.pause();
    }
    if (this.settings.bgm) {
      this.playMusic();
    } else {
      this.music?.pause();
      this.disarmGesture();
    }
  }

  private async resolveAssetUrl(path: string): Promise<string | null> {
    if (typeof document === "undefined") return null;
    const direct = new URL(assetUrl(path), document.baseURI).href;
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
        const source = await this.resolveAssetUrl(`audio/bgm.mp3?v=${AUDIO_ASSET_VERSION}`);
        if (!source) return null;
        const audio = document.createElement("audio");
        audio.src = source;
        audio.loop = true;
        audio.preload = "auto";
        audio.volume = 0.3;
        audio.hidden = true;
        audio.setAttribute("aria-hidden", "true");
        audio.setAttribute("data-dafuweng-music", "true");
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

  private armSfxGesture(): void {
    if (this.sfxGestureArmed || typeof window === "undefined") return;
    this.sfxGestureArmed = true;
    window.addEventListener("pointerdown", this.onSfxGesture, { passive: true });
    window.addEventListener("keydown", this.onSfxGesture);
    window.addEventListener("touchstart", this.onSfxGesture, { passive: true });
  }

  private disarmSfxGesture(): void {
    if (!this.sfxGestureArmed || typeof window === "undefined") return;
    this.sfxGestureArmed = false;
    window.removeEventListener("pointerdown", this.onSfxGesture);
    window.removeEventListener("keydown", this.onSfxGesture);
    window.removeEventListener("touchstart", this.onSfxGesture);
  }

  private handleSoundFailure(name: SoundName, error: unknown): void {
    if ((error as { name?: string } | null)?.name === "NotAllowedError") {
      this.pendingSound = name;
      this.armSfxGesture();
      return;
    }
    this.tracks.delete(name);
  }

  play(name: SoundName): void {
    if (!this.settings.sfx) return;
    const existing = this.tracks.get(name);
    if (existing) {
      try {
        existing.currentTime = 0;
        void existing.play().catch((error) => this.handleSoundFailure(name, error));
      } catch {
        /* 自动播放策略/音频设备错误不影响对局 */
      }
      return;
    }
    void this.resolveAssetUrl(`audio/${SOUND_FILES[name]}?v=${AUDIO_ASSET_VERSION}`).then(
      (source) => {
        if (!source || !this.settings.sfx) return;
        const cached = this.tracks.get(name);
        if (cached) return;
        try {
          const audio = new Audio(source);
          audio.preload = "auto";
          audio.volume = VOLUME[name];
          this.tracks.set(name, audio);
          void audio.play().catch((error) => this.handleSoundFailure(name, error));
        } catch {
          /* ignore */
        }
      },
    );
  }

  private async introUrl(id: string): Promise<string | null> {
    const cached = this.introUrls.get(id);
    if (cached) return cached;
    const url = await this.resolveAssetUrl(`voice/intro/${id}.wav`);
    if (url) this.introUrls.set(id, url);
    return url;
  }

  playIntro(id: CharacterId): void {
    if (!this.settings.voice || typeof document === "undefined") return;
    void this.introUrl(id).then((source) => {
      if (!source || !this.settings.voice) return;
      if (!this.introAudio) {
        const audio = document.createElement("audio");
        audio.preload = "auto";
        audio.volume = VOICE_VOLUME;
        audio.hidden = true;
        audio.setAttribute("aria-hidden", "true");
        audio.setAttribute("data-dafuweng-voice", "intro");
        document.body.appendChild(audio);
        this.introAudio = audio;
      }
      const audio = this.introAudio;
      if (audio.src !== source) audio.src = source;
      try {
        audio.currentTime = 0;
        void audio.play().catch((error) => {
          if ((error as { name?: string } | null)?.name === "NotAllowedError") {
            this.pendingIntroId = id;
            this.armIntroGesture();
          }
        });
      } catch {
        /* ignore */
      }
    });
  }

  private armIntroGesture(): void {
    if (this.introGestureArmed || typeof window === "undefined") return;
    this.introGestureArmed = true;
    window.addEventListener("pointerdown", this.onIntroGesture, { passive: true });
    window.addEventListener("keydown", this.onIntroGesture);
    window.addEventListener("touchstart", this.onIntroGesture, { passive: true });
  }

  private disarmIntroGesture(): void {
    if (!this.introGestureArmed || typeof window === "undefined") return;
    this.introGestureArmed = false;
    window.removeEventListener("pointerdown", this.onIntroGesture);
    window.removeEventListener("keydown", this.onIntroGesture);
    window.removeEventListener("touchstart", this.onIntroGesture);
  }
}

export const dafuwengAudio = new DafuwengAudio();
