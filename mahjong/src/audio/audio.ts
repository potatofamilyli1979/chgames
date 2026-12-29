import { isTauriRuntime } from "../runtime";
import { loadAudioSettings, type AudioSettings } from "./settings";
import type { TableVoiceLine } from "./tableVoice";

export type SoundName = "tile" | "dice" | "claim" | "win";

const VOLUME: Record<SoundName, number> = {
  tile: 0.45,
  dice: 0.55,
  claim: 0.5,
  win: 0.6,
};
const SOUND_FILES: Record<SoundName, string> = {
  tile: "tile.wav",
  dice: "dice.mp3",
  claim: "claim.wav",
  win: "win.wav",
};
/** 替换同名音效后提升版本，避免浏览器/WebView 继续播放缓存里的旧文件。 */
const AUDIO_ASSET_VERSION = "20261229";
const VOICE_VOLUME = 0.85;

/**
 * 本地背景音乐与音效。
 *
 * - 背景音乐：public/audio/bgm.mp3（牌桌闲声，60 秒循环）。
 * - 音效：public/audio/tile.wav、dice.mp3、claim.wav、win.wav。
 * - 角色语音：public/voice/intro/（开场白）与 public/voice/<角色id>/（牌桌播报）。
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
  private pendingSound: SoundName | null = null;
  private sfxGestureArmed = false;
  private introVoiceAudio: HTMLAudioElement | null = null;
  private introVoiceIds: readonly string[] | null = null;
  private introVoiceIndex = 0;
  private introVoiceRun = 0;
  private introVoiceGestureArmed = false;
  private introVoiceUrls = new Map<string, string>();
  private tableVoiceAudio: HTMLAudioElement | null = null;
  private tableVoiceQueue: TableVoiceLine[] = [];
  private tableVoiceCurrent: TableVoiceLine | null = null;
  private tableVoiceRun = 0;
  private tableVoiceGestureArmed = false;
  private tableVoiceUrls = new Map<string, string>();

  private readonly onGesture = (): void => {
    this.disarmGesture();
    this.playMusic();
  };

  private readonly onIntroVoiceGesture = (): void => {
    this.disarmIntroVoiceGesture();
    this.retryPendingIntroVoice();
  };

  private readonly onTableVoiceGesture = (): void => {
    this.disarmTableVoiceGesture();
    this.retryPendingTableVoice();
  };

  private readonly onSfxGesture = (): void => {
    this.disarmSfxGesture();
    const name = this.pendingSound;
    this.pendingSound = null;
    if (name) this.play(name);
  };

  setSettings(settings: AudioSettings): void {
    this.settings = { ...settings };
    if (!this.settings.voice) {
      this.stopIntroVoices();
      this.stopTableVoices();
    }
    if (this.settings.sfx) {
      // 无需立刻播放音效；下次动作会按需创建。
    } else {
      this.pendingSound = null;
      this.disarmSfxGesture();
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
    return this.resolveAssetUrl(`audio/${file}?v=${AUDIO_ASSET_VERSION}`);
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
    const eventName = (error as { name?: string } | null)?.name;
    if (eventName === "NotAllowedError") {
      // 掷骰子发生在开局、可能早于第一次用户手势；等玩家第一次点击后再补播。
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
    void this.resolveMediaUrl(SOUND_FILES[name]).then((source) => {
      if (!source || !this.settings.sfx) return;
      const track = this.tracks.get(name);
      if (track) return;
      try {
        const audio = new Audio(source);
        audio.preload = "auto";
        audio.volume = VOLUME[name];
        this.tracks.set(name, audio);
        void audio.play().catch((error) => this.handleSoundFailure(name, error));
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
    this.stopTableVoices();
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

  private async resolveTableVoiceUrl(line: TableVoiceLine): Promise<string | null> {
    const key = `${line.voiceId}/${line.clipId}`;
    const cached = this.tableVoiceUrls.get(key);
    if (cached) return cached;
    const url = await this.resolveAssetUrl(`voice/${line.voiceId}/${line.clipId}.wav`);
    if (url) this.tableVoiceUrls.set(key, url);
    return url;
  }

  private tableVoiceElement(): HTMLAudioElement | null {
    if (typeof document === "undefined") return null;
    if (this.tableVoiceAudio) return this.tableVoiceAudio;
    const audio = document.createElement("audio");
    audio.preload = "auto";
    audio.volume = VOICE_VOLUME;
    audio.hidden = true;
    audio.setAttribute("aria-hidden", "true");
    audio.setAttribute("data-mahjong-voice", "table");
    document.body.appendChild(audio);
    this.tableVoiceAudio = audio;
    return audio;
  }

  private stopTableVoiceAudio(): void {
    const audio = this.tableVoiceAudio;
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

  private disarmTableVoiceGesture(): void {
    if (!this.tableVoiceGestureArmed || typeof window === "undefined") return;
    this.tableVoiceGestureArmed = false;
    window.removeEventListener("pointerdown", this.onTableVoiceGesture);
    window.removeEventListener("keydown", this.onTableVoiceGesture);
    window.removeEventListener("touchstart", this.onTableVoiceGesture);
  }

  private armTableVoiceGesture(): void {
    if (this.tableVoiceGestureArmed || typeof window === "undefined") return;
    this.tableVoiceGestureArmed = true;
    window.addEventListener("pointerdown", this.onTableVoiceGesture, { passive: true });
    window.addEventListener("keydown", this.onTableVoiceGesture);
    window.addEventListener("touchstart", this.onTableVoiceGesture, { passive: true });
  }

  private syncTableVoiceAttributes(): void {
    const audio = this.tableVoiceAudio;
    if (!audio) return;
    const lines = [
      ...(this.tableVoiceCurrent ? [this.tableVoiceCurrent] : []),
      ...this.tableVoiceQueue,
    ];
    audio.setAttribute(
      "data-voice-queue",
      lines.map((line) => `${line.voiceId}/${line.clipId}`).join(","),
    );
    if (this.tableVoiceCurrent) {
      audio.setAttribute("data-voice-id", this.tableVoiceCurrent.voiceId);
      audio.setAttribute("data-voice-clip", this.tableVoiceCurrent.clipId);
    } else {
      audio.removeAttribute("data-voice-id");
      audio.removeAttribute("data-voice-clip");
    }
  }

  private advanceTableVoice(line: TableVoiceLine, run: number): void {
    if (run !== this.tableVoiceRun || this.tableVoiceCurrent !== line) return;
    this.tableVoiceCurrent = null;
    const audio = this.tableVoiceAudio;
    if (audio) {
      audio.onended = null;
      audio.onerror = null;
    }
    this.startTableVoices();
  }

  private async playTableVoiceCurrent(run: number): Promise<void> {
    if (!this.settings.voice) return;
    if (run !== this.tableVoiceRun) return;
    const line = this.tableVoiceCurrent;
    if (!line) return;
    const audio = this.tableVoiceElement();
    if (!audio) return;
    this.syncTableVoiceAttributes();
    const url = await this.resolveTableVoiceUrl(line);
    if (run !== this.tableVoiceRun || this.tableVoiceCurrent !== line) return;
    if (!this.settings.voice) return;
    if (!url) {
      this.advanceTableVoice(line, run);
      return;
    }
    audio.pause();
    audio.src = url;
    try {
      audio.currentTime = 0;
    } catch {
      /* 媒体尚未加载完成 */
    }
    const finish = (): void => this.advanceTableVoice(line, run);
    audio.onended = finish;
    audio.onerror = finish;
    try {
      const attempt = audio.play();
      if (attempt) await attempt;
    } catch (error) {
      if (run !== this.tableVoiceRun || this.tableVoiceCurrent !== line) return;
      const name = (error as { name?: string } | null)?.name;
      if (name === "NotAllowedError") {
        this.armTableVoiceGesture();
        return;
      }
      this.advanceTableVoice(line, run);
    }
  }

  private startTableVoices(): void {
    if (!this.settings.voice) return;
    if (this.tableVoiceCurrent) return;
    const next = this.tableVoiceQueue.shift();
    if (!next) {
      this.syncTableVoiceAttributes();
      return;
    }
    this.tableVoiceCurrent = next;
    this.tableVoiceRun += 1;
    const run = this.tableVoiceRun;
    this.syncTableVoiceAttributes();
    void this.playTableVoiceCurrent(run);
  }

  private retryPendingTableVoice(): void {
    if (!this.settings.voice) return;
    if (!this.tableVoiceCurrent) {
      this.startTableVoices();
      return;
    }
    this.tableVoiceRun += 1;
    const run = this.tableVoiceRun;
    const audio = this.tableVoiceAudio;
    if (audio) {
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
    }
    void this.playTableVoiceCurrent(run);
  }

  /**
   * 排队播放牌桌角色语音；例如出牌“五万”会先“五”再“万”。
   * 开场白播放期间让位，避免两路人声互相打断。
   */
  announceTableVoices(lines: readonly TableVoiceLine[]): void {
    if (!this.settings.voice || lines.length === 0) return;
    if (this.introVoiceIds !== null) return;
    this.tableVoiceQueue.push(...lines);
    // 极端快节奏对局下只保留最近 8 条，避免语音越积越迟。
    if (this.tableVoiceQueue.length > 8) {
      this.tableVoiceQueue.splice(0, this.tableVoiceQueue.length - 8);
    }
    this.syncTableVoiceAttributes();
    this.startTableVoices();
  }

  /** 是否还有牌桌语音正在播放或排队，供界面控制动作节奏。 */
  hasActiveTableVoices(): boolean {
    return this.tableVoiceCurrent !== null || this.tableVoiceQueue.length > 0;
  }

  /** 自动播放被浏览器拦截、正在等首次手势时，不应无限等待。 */
  isTableVoiceWaitingForGesture(): boolean {
    return this.tableVoiceGestureArmed;
  }

  /** 停止当前/等待播放的牌桌语音。 */
  stopTableVoices(): void {
    this.tableVoiceRun += 1;
    this.tableVoiceQueue = [];
    this.tableVoiceCurrent = null;
    this.disarmTableVoiceGesture();
    this.stopTableVoiceAudio();
    const audio = this.tableVoiceAudio;
    if (audio) {
      audio.removeAttribute("data-voice-id");
      audio.removeAttribute("data-voice-clip");
      audio.setAttribute("data-voice-queue", "");
    }
  }
}

export const mahjongAudio = new MahjongAudio();
