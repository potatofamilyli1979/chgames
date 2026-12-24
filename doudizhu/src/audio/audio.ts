import type { Pattern } from "../core/pattern";
import { DEFAULT_AUDIO_SETTINGS, type AudioSettings, type VoiceId } from "./settings";
import {
  DOUBLE_VOICE_ID,
  NO_DOUBLE_VOICE_ID,
  PASS_VOICE_ID,
  voiceClipsForPattern,
} from "./voice";

type SfxName =
  | "deal"
  | "play"
  | "pass"
  | "bid"
  | "win"
  | "lose"
  | "bomb"
  | "rocket"
  | "straight"
  | "chain"
  | "plane"
  | "triple"
  | "four"
  | "double"
  | "no_double";

const SFX_VOLUME: Record<SfxName, number> = {
  deal: 0.55,
  play: 0.62,
  pass: 0.36,
  bid: 0.38,
  win: 0.62,
  lose: 0.52,
  bomb: 0.74,
  rocket: 0.84,
  straight: 0.55,
  chain: 0.55,
  plane: 0.65,
  triple: 0.5,
  four: 0.68,
  double: 0.55,
  no_double: 0.4,
};

const SFX_BY_PATTERN: Partial<Record<Pattern["type"], SfxName>> = {
  straight: "straight",
  pairStraight: "chain",
  plane: "plane",
  plane1: "plane",
  plane2: "plane",
  triple1: "triple",
  triple2: "triple",
  four1: "four",
  four2: "four",
  bomb: "bomb",
  rocket: "rocket",
};

const MUSIC_VOLUME = 0.3;
const VOICE_VOLUME = 0.95;
// 语音文件会被重新裁剪；加版本参数避免旧的 7 天浏览器缓存继续播放长停顿版本。
const VOICE_ASSET_VERSION = "3";

function assetUrl(path: string): string {
  const base = import.meta.env.BASE_URL || "/";
  return `${base}${path.replace(/^\/+/, "")}`;
}

/**
 * 所有声音都由本地文件播放，不依赖网络或 WebAudio 支持：
 *   /audio/bgm.mp3            背景音乐（使用者提供的 bg.wav 压缩版）
 *   /audio/*.wav              发牌、音效
 *   /voice/<voice>/*.wav      固定词语音（DeepSeek TTS 预生成）
 */
export class AudioDirector {
  private settings: AudioSettings = { ...DEFAULT_AUDIO_SETTINGS };
  private unlocked = false;
  private readonly bgm: HTMLAudioElement | null;
  private voiceAudio: HTMLAudioElement | null = null;
  private voiceRun = 0;
  // 复用媒体元素，避免每次音效/语音都新建 WebKit media player 并反复注册 MPRIS。
  private readonly sfxCache = new Map<SfxName, HTMLAudioElement>();
  private readonly voiceCache = new Map<string, HTMLAudioElement>();

  constructor() {
    if (typeof Audio === "undefined") {
      this.bgm = null;
      return;
    }
    const bgm = new Audio(assetUrl("audio/bgm.mp3"));
    bgm.loop = true;
    bgm.preload = "auto";
    bgm.volume = MUSIC_VOLUME;
    this.bgm = bgm;
  }

  configure(settings: AudioSettings): void {
    const previous = this.settings;
    this.settings = { ...settings };
    if (settings.selfVoiceId !== previous.selfVoiceId || !settings.voice) {
      this.stopVoice();
    }
    if (settings.music) {
      this.startMusic();
    } else {
      this.pauseMusic();
    }
  }

  /**
   * 浏览器/WebView 通常不允许在没有用户手势时自动播放。
   * 在 pointerdown / keydown 时调用本方法；后续再调用也用于恢复被暂停的 BGM。
   */
  unlock(): void {
    this.unlocked = true;
    if (this.settings.music) this.startMusic();
  }

  playDeal(): void {
    this.playSfx("deal");
  }

  playBid(): void {
    this.playSfx("bid");
  }

  playPass(voiceId: VoiceId): void {
    this.playSfx("pass");
    this.announce([PASS_VOICE_ID], voiceId);
  }

  playDouble(doubled: boolean, voiceId: VoiceId): void {
    this.playSfx(doubled ? "double" : "no_double");
    this.announce([doubled ? DOUBLE_VOICE_ID : NO_DOUBLE_VOICE_ID], voiceId);
  }

  playPattern(pattern: Pattern, voiceId: VoiceId): void {
    const sfx: SfxName = SFX_BY_PATTERN[pattern.type] ?? "play";
    this.playSfx(sfx);
    this.announce(voiceClipsForPattern(pattern), voiceId);
  }

  playResult(humanWon: boolean): void {
    this.playSfx(humanWon ? "win" : "lose");
  }

  stopVoice(): void {
    this.voiceRun++;
    this.stopCurrentVoice();
  }

  private startMusic(): void {
    if (!this.unlocked || !this.settings.music || !this.bgm) return;
    if (!this.bgm.paused) return;
    void this.bgm.play().catch(() => {
      // 浏览器可能仍需要真实手势；下一次 pointerdown / keydown 会再次调用 unlock()
    });
  }

  private pauseMusic(): void {
    this.bgm?.pause();
  }

  private playSfx(name: SfxName): void {
    if (!this.unlocked || !this.settings.sfx || typeof Audio === "undefined") return;
    const audio = this.sfxElement(name);
    try {
      audio.currentTime = 0;
    } catch {
      // 媒体还没有准备好时由 play() 从开头播放。
    }
    void audio.play().catch(() => {});
  }

  private sfxElement(name: SfxName): HTMLAudioElement {
    const cached = this.sfxCache.get(name);
    if (cached) return cached;
    const audio = new Audio(assetUrl(`audio/${name}.wav`));
    audio.preload = "auto";
    audio.volume = SFX_VOLUME[name];
    this.sfxCache.set(name, audio);
    return audio;
  }

  private announce(clipIds: readonly string[], voiceId: VoiceId): void {
    if (
      !this.unlocked ||
      !this.settings.voice ||
      clipIds.length === 0 ||
      typeof Audio === "undefined"
    ) {
      return;
    }
    const run = ++this.voiceRun;
    this.stopCurrentVoice();

    // 先把整段播报的所有片段一起加载，避免“对”播放完后才去请求点数文件，
    // 在片段之间产生网络/解码延迟。同一个片段复用已经创建的媒体元素。
    const tracks = clipIds.map((clipId) => this.voiceElement(voiceId, clipId));

    const playNext = (index: number): void => {
      const audio = tracks[index];
      if (run !== this.voiceRun || audio === undefined || !this.settings.voice) return;
      this.voiceAudio = audio;

      const goNext = (): void => {
        if (run === this.voiceRun) playNext(index + 1);
      };
      audio.onended = goNext;
      audio.onerror = goNext;
      try {
        audio.currentTime = 0;
      } catch {
        // 媒体还没有准备好时由 play() 从开头播放。
      }
      void audio.play().catch(() => {
        if (run === this.voiceRun) goNext();
      });
    };

    playNext(0);
  }

  private voiceElement(voiceId: VoiceId, clipId: string): HTMLAudioElement {
    const key = `${voiceId}/${clipId}`;
    const cached = this.voiceCache.get(key);
    if (cached) return cached;
    const audio = new Audio(
      assetUrl(`voice/${voiceId}/${clipId}.wav?v=${VOICE_ASSET_VERSION}`),
    );
    audio.preload = "auto";
    audio.volume = VOICE_VOLUME;
    audio.load();
    this.voiceCache.set(key, audio);
    return audio;
  }

  private stopCurrentVoice(): void {
    if (!this.voiceAudio) return;
    this.voiceAudio.onended = null;
    this.voiceAudio.onerror = null;
    this.voiceAudio.pause();
    this.voiceAudio = null;
  }
}

export const audio = new AudioDirector();
