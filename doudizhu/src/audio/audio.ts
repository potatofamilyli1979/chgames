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
  private voicePlayers: HTMLAudioElement[] = [];
  private sfxPlayer: HTMLAudioElement | null = null;
  private voiceRun = 0;
  // 媒体元素固定复用：BGM 1 个、音效 1 个、语音最多 2 个（当前最长播报是“三张+点数”两段）。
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

  private loadVoiceClip(audio: HTMLAudioElement, voiceId: VoiceId, clipId: string): void {
    this.setAudioSource(
      audio,
      `voice:${voiceId}/${clipId}`,
      assetUrl(`voice/${voiceId}/${clipId}.wav?v=${VOICE_ASSET_VERSION}`),
    );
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
    const players = this.ensureVoicePlayers(Math.min(2, clipIds.length));

    const loadAt = (index: number): void => {
      const clipId = clipIds[index];
      if (clipId === undefined || players.length === 0) return;
      const audio = players[index % players.length]!;
      this.loadVoiceClip(audio, voiceId, clipId);
    };

    // 先把整段播报的前两个片段加载好，避免“对/三张”播放完后才去请求点数文件。
    // 两个播放器轮流复用；以后即使增加到三段，也只会用这两个元素。
    loadAt(0);
    loadAt(1);

    const playAt = (index: number): void => {
      const clipId = clipIds[index];
      if (clipId === undefined || players.length === 0) return;
      const audio = players[index % players.length]!;
      this.loadVoiceClip(audio, voiceId, clipId);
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

  private stopCurrentVoice(): void {
    for (const audio of this.voicePlayers) {
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
    }
  }
}

export const audio = new AudioDirector();
