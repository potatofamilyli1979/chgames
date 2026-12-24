import { afterEach, describe, expect, it, vi } from "vitest";
import { AudioDirector } from "../src/audio/audio";
import type { AudioSettings } from "../src/audio/settings";
import { parsePattern } from "../src/core/pattern";
import { cardsOfRanks as c } from "./helpers";

class FakeAudio {
  static created = 0;
  preload = "";
  volume = 1;
  loop = false;
  currentTime = 0;
  paused = true;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(_src?: string) {
    FakeAudio.created++;
  }

  load(): void {}
  pause(): void {
    this.paused = true;
  }
  play(): Promise<void> {
    this.paused = false;
    return Promise.resolve();
  }
}

function settings(overrides: Partial<AudioSettings>): AudioSettings {
  return { music: false, sfx: false, voice: false, selfVoiceId: "tide", ...overrides };
}

function makeDirector(voice: boolean, sfx: boolean): AudioDirector {
  FakeAudio.created = 0;
  const director = new AudioDirector();
  director.configure(settings({ sfx, voice }));
  director.unlock();
  return director;
}

describe("音效与语音元素复用", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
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
    expect(FakeAudio.created).toBe(2); // BGM + rank_6

    const triple = parsePattern(c(5, 5, 5))!; // 三个 8
    director.playPattern(triple, "tide");
    director.playPattern(triple, "tide");
    expect(FakeAudio.created).toBe(4); // BGM + 6 + prefix_triple + rank_8
  });
});
