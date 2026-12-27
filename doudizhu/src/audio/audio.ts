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
const VOICE_ASSET_VERSION = "11";
const INTRO_ASSET_VERSION = "1";
// 两个出场白最长约 10 秒；超时只是防止事件丢失时普通播报被永久挡住。
const INTRO_SAFETY_MS = 15_000;

interface VoiceTrack {
  key: string;
  url: string;
}

function assetUrl(path: string): string {
  const base = import.meta.env.BASE_URL || "/";
  return `${base}${path.replace(/^\/+/, "")}`;
}

/**
 * 所有声音都由本地文件播放，不依赖网络或 WebAudio 支持：
 *   /audio/bgm.mp3            背景音乐（使用者提供的 bg.wav 压缩版）
 *   /audio/*.wav              发牌、音效
 *   /voice/<voice>/*.wav      固定词语音（Azure AI Speech 预生成；李逵为用户提供）
 */
export class AudioDirector {
  private settings: AudioSettings = { ...DEFAULT_AUDIO_SETTINGS };
  private unlocked = false;
  private readonly bgm: HTMLAudioElement | null;
  private voicePlayers: HTMLAudioElement[] = [];
  private sfxPlayer: HTMLAudioElement | null = null;
  private voiceRun = 0;
  private introActive = false;
  private pendingIntroIds: readonly string[] | null = null;
  private introTimer: ReturnType<typeof setTimeout> | null = null;
  // 媒体元素固定复用：BGM 1 个、音效 1 个、语音最多 2 个（普通播报最多两段，开场白也复用）。
  // 不再按每种点数和牌型各缓存一个 Audio，避免轮数增加后媒体管线、MPRIS、内存持续膨胀。
  private readonly sourceKeys = new WeakMap<HTMLAudioElement, string>();

  constructor() {
    if (typeof Audio === "undefined") {
      this.bgm = null;
      return;
    }
    const bgmUrl = assetUrl("audio/bgm.mp3");
    const bgm = new Audio(bgmUrl);
    bgm.loop = false;
    bgm.preload = "auto";
    bgm.volume = MUSIC_VOLUME;
    // Tauri 的自定义资源协议下，WebKit 的原生 loop 循环不可靠（会播一次就停）。
    // 关闭原生 loop，在 ended 时重新加载并从头播放。
    bgm.onended = () => {
      if (!this.canPlayMusic()) return;
      bgm.src = bgmUrl;
      bgm.load();
      void bgm.play().catch(() => {});
    };
    this.bgm = bgm;
  }

  private canPlayMusic(): boolean {
    return this.unlocked && this.settings.music;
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
    const pending = this.pendingIntroIds;
    this.pendingIntroIds = null;
    if (pending) this.startCharacterIntros(pending);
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
    this.clearIntroTimer();
    this.pendingIntroIds = null;
    this.introActive = false;
    this.voiceRun++;
    this.stopCurrentVoice();
  }

  /**
   * 每局开场的两个机器人角色出场白。按传入顺序播放；如果音频尚未解锁，
   * 先记住，等首次点击/按键后再开始。出场白播放期间普通播报会让位，避免
   * 第二句被加倍/出牌语音打断；音效仍然正常播放。
   */
  playCharacterIntros(introIds: readonly string[]): void {
    if (!this.settings.voice || introIds.length === 0) return;
    const ids = introIds.slice(0, 2);
    if (!this.unlocked) {
      this.pendingIntroIds = ids;
      return;
    }
    this.startCharacterIntros(ids);
  }

  private startMusic(): void {
    if (!this.unlocked || !this.settings.music || !this.bgm) return;
    // 每次手势都重试；WebKit 有时在 play() 尚未真正开始时已把 paused 置为 false，
    // 若此时提前 return，后续手势也不会再恢复背景音乐。正在播放时重复 play() 是幂等的。
    void this.bgm.play().catch(() => {
      // 浏览器可能仍需要真实手势；下一次 pointerdown / keydown 会再次调用 unlock()
    });
  }

  private pauseMusic(): void {
    this.bgm?.pause();
  }

  private playSfx(name: SfxName): void {
    if (!this.unlocked || !this.settings.sfx || typeof Audio === "undefined") return;
    const audio = this.sfxElement();
    this.setAudioSource(audio, `sfx:${name}`, assetUrl(`audio/${name}.wav`));
    audio.volume = SFX_VOLUME[name];
    try {
      audio.currentTime = 0;
    } catch {
      // 媒体还没有准备好时由 play() 从开头播放。
    }
    void audio.play().catch(() => {});
  }

  private sfxElement(): HTMLAudioElement {
    if (this.sfxPlayer) return this.sfxPlayer;
    const audio = new Audio();
    audio.preload = "auto";
    this.sfxPlayer = audio;
    return audio;
  }

  private setAudioSource(audio: HTMLAudioElement, key: string, url: string): void {
    if (this.sourceKeys.get(audio) === key) return;
    audio.src = url;
    audio.load();
    this.sourceKeys.set(audio, key);
  }

  private ensureVoicePlayers(count: number): HTMLAudioElement[] {
    while (this.voicePlayers.length < count && typeof Audio !== "undefined") {
      const audio = new Audio();
      audio.preload = "auto";
      audio.volume = VOICE_VOLUME;
      this.voicePlayers.push(audio);
    }
    return this.voicePlayers;
  }

  private playVoiceTracks(
    tracks: readonly VoiceTrack[],
    onFinished?: () => void,
  ): void {
    const run = ++this.voiceRun;
    this.stopCurrentVoice();
    if (tracks.length === 0) {
      onFinished?.();
      return;
    }
    const players = this.ensureVoicePlayers(Math.min(2, tracks.length));

    const loadAt = (index: number): void => {
      const track = tracks[index];
      if (!track || players.length === 0) return;
      const audio = players[index % players.length]!;
      this.setAudioSource(audio, track.key, track.url);
    };

    // 先把整段播报的前两个片段加载好，避免第一段播完后才请求第二段。
    // 两个播放器轮流复用；普通播报和开场白都不会增加媒体元素数量。
    loadAt(0);
    loadAt(1);

    const playAt = (index: number): void => {
      const track = tracks[index];
      if (!track || players.length === 0) {
        if (run === this.voiceRun) onFinished?.();
        return;
      }
      const audio = players[index % players.length]!;
      this.setAudioSource(audio, track.key, track.url);
      const goNext = (): void => {
        if (run === this.voiceRun) playAt(index + 1);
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
      loadAt(index + 1);
    };

    playAt(0);
  }

  private announce(clipIds: readonly string[], voiceId: VoiceId): void {
    if (
      !this.unlocked ||
      !this.settings.voice ||
      clipIds.length === 0 ||
      typeof Audio === "undefined" ||
      this.introActive
    ) {
      return;
    }
    const tracks = clipIds.map((clipId) => ({
      key: `voice:${voiceId}/${clipId}`,
      url: assetUrl(`voice/${voiceId}/${clipId}.wav?v=${VOICE_ASSET_VERSION}`),
    }));
    this.playVoiceTracks(tracks);
  }

  private startCharacterIntros(introIds: readonly string[]): void {
    if (
      !this.unlocked ||
      !this.settings.voice ||
      typeof Audio === "undefined" ||
      introIds.length === 0
    ) {
      return;
    }
    const tracks = introIds.slice(0, 2).map((id) => ({
      key: `intro:${id}`,
      url: assetUrl(`voice/intro/${id}.wav?v=${INTRO_ASSET_VERSION}`),
    }));
    this.clearIntroTimer();
    this.introActive = true;
    this.playVoiceTracks(tracks, () => {
      this.introActive = false;
      this.clearIntroTimer();
    });
    this.introTimer = setTimeout(() => {
      if (this.introActive) this.stopVoice();
    }, INTRO_SAFETY_MS);
  }

  private clearIntroTimer(): void {
    if (this.introTimer !== null) {
      clearTimeout(this.introTimer);
      this.introTimer = null;
    }
  }

  private stopCurrentVoice(): void {
    for (const audio of this.voicePlayers) {
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
    }
  }
}

export const audio = new AudioDirector();
