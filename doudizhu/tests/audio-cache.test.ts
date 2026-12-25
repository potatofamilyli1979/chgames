import { afterEach, describe, expect, it, vi } from "vitest";
import { AudioDirector } from "../src/audio/audio";
import type { AudioSettings } from "../src/audio/settings";
import { parsePattern } from "../src/core/pattern";
import { cardsOfRanks as c } from "./helpers";

class FakeAudio {
  static created = 0;
  static instances: FakeAudio[] = [];
  src: string;
  preload = "";
  volume = 1;
  loop = false;
  currentTime = 0;
  paused = true;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  playCalls = 0;

  constructor(src?: string) {
    FakeAudio.created++;
    FakeAudio.instances.push(this);
    this.src = src ?? "";
  }

  load(): void {}
  pause(): void {
    this.paused = true;
  }
  play(): Promise<void> {
    this.playCalls++;
    this.paused = false;
    return Promise.resolve();
  }
}

function settings(overrides: Partial<AudioSettings>): AudioSettings {
  return { music: false, sfx: false, voice: false, selfVoiceId: "tide", ...overrides };
}

function makeDirector(voice: boolean, sfx: boolean): AudioDirector {
  FakeAudio.created = 0;
  FakeAudio.instances = [];
  const director = new AudioDirector();
  director.configure(settings({ sfx, voice }));
  director.unlock();
  return director;
}

describe("音效与语音使用固定媒体元素", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("背景音乐播放结束后会重新加载并继续循环", () => {
    vi.stubGlobal("Audio", FakeAudio);
    FakeAudio.created = 0;
    FakeAudio.instances = [];
    const director = new AudioDirector();
    director.configure(settings({ music: true }));
    director.unlock();
    const bgm = FakeAudio.instances[0]!;
    expect(bgm.src).toContain("audio/bgm.mp3");
    expect(bgm.playCalls).toBe(1);
    bgm.onended?.();
    expect(bgm.playCalls).toBe(2);
    expect(FakeAudio.created).toBe(1);
  });

  it("重复播放同一音效不会反复新建媒体元素", () => {
    vi.stubGlobal("Audio", FakeAudio);
    const director = makeDirector(false, true);
    const single = parsePattern(c(0))!;
    director.playPattern(single, "tide");
    director.playPattern(single, "tide");
    director.playPattern(single, "tide");
    // BGM + 一个复用的 play 音效。
    expect(FakeAudio.created).toBe(2);
  });

  it("重复播报同一个点数或三张组合会复用语音元素", () => {
    vi.stubGlobal("Audio", FakeAudio);
    const director = makeDirector(true, false);
    const single = parsePattern(c(3))!; // 6
    director.playPattern(single, "tide");
    director.playPattern(single, "tide");
    expect(FakeAudio.created).toBe(2); // BGM + 一个单段语音播放器

    const triple = parsePattern(c(5, 5, 5))!; // 三个 8
    director.playPattern(triple, "tide");
    director.playPattern(triple, "tide");
    expect(FakeAudio.created).toBe(3); // BGM + 两个语音播放器；两段播报轮流使用
  });

  it("播放再多不同点数/牌型语音也只创建两个语音播放器", () => {
    vi.stubGlobal("Audio", FakeAudio);
    const director = makeDirector(true, false);
    for (let rank = 0; rank < 15; rank++) {
      director.playPattern(parsePattern(c(rank))!, "tide");
      director.playPattern(parsePattern(c(rank))!, "stella");
    }
    for (let rank = 0; rank < 13; rank++) {
      director.playPattern(parsePattern(c(rank, rank))!, "tide");
      director.playPattern(parsePattern(c(rank, rank, rank))!, "stella");
    }
    // BGM + 最多两个语音播放器，不随不同语音片段数量增长。
    expect(FakeAudio.created).toBe(3);
  });

  it("开场白按角色顺序播放，播放期间普通播报让位", () => {
    vi.stubGlobal("Audio", FakeAudio);
    const director = makeDirector(true, false);
    director.playCharacterIntros(["songjiang", "likui"]);
    expect(FakeAudio.created).toBe(3); // BGM + 两个语音播放器
    const first = FakeAudio.instances[1]!;
    const second = FakeAudio.instances[2]!;
    expect(first.src).toContain("voice/intro/songjiang.wav");
    expect(second.src).toContain("voice/intro/likui.wav");
    expect(first.playCalls).toBe(1);
    expect(second.playCalls).toBe(0);

    // 开场白还没播完时，普通牌型播报不应打断第二句。
    director.playPattern(parsePattern(c(3))!, "tide");
    expect(first.playCalls + second.playCalls).toBe(1);

    first.onended?.();
    expect(second.playCalls).toBe(1);
    second.onended?.();

    // 两句结束后普通播报恢复。
    director.playPattern(parsePattern(c(3))!, "tide");
    expect(first.playCalls + second.playCalls).toBe(3);
  });

  it("角色播报按角色声线目录加载语音", () => {
    vi.stubGlobal("Audio", FakeAudio);
    const director = makeDirector(true, false);
    director.playPattern(parsePattern(c(0))!, "songjiang");
    expect(FakeAudio.instances[1]!.src).toContain("voice/songjiang/rank_3.wav");
  });

  it("音频尚未解锁时先记住开场白，首次手势后播放", () => {
    vi.stubGlobal("Audio", FakeAudio);
    FakeAudio.created = 0;
    FakeAudio.instances = [];
    const director = new AudioDirector();
    director.configure(settings({ voice: true }));
    director.playCharacterIntros(["songjiang", "likui"]);
    // 只创建了 BGM；语音要等首次手势解锁后再创建/播放。
    expect(FakeAudio.created).toBe(1);
    director.unlock();
    expect(FakeAudio.created).toBe(3);
    expect(FakeAudio.instances[1]!.playCalls).toBe(1);
    director.stopVoice();
  });

  it("播放再多不同音效也只创建一个音效播放器", () => {
    vi.stubGlobal("Audio", FakeAudio);
    const director = makeDirector(false, true);
    director.playDeal();
    director.playBid();
    director.playPass("tide");
    director.playDouble(true, "tide");
    director.playDouble(false, "tide");
    director.playResult(true);
    director.playResult(false);
    for (const cards of [c(0), c(0, 0), c(0, 0, 0), c(0, 0, 0, 0)]) {
      director.playPattern(parsePattern(cards)!, "tide");
    }
    // BGM + 一个音效播放器。
    expect(FakeAudio.created).toBe(2);
  });
});
