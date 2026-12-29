import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  AUDIO_SETTINGS_KEY,
  DEFAULT_AUDIO_SETTINGS,
  loadAudioSettings,
  saveAudioSettings,
} from "../src/audio/settings";
import {
  DIFFICULTY_KEY,
  DIFFICULTY_OPTIONS,
  loadDifficulty,
  saveDifficulty,
} from "../src/settings";

class MemoryStorage {
  private values = new Map<string, string>();
  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

describe("麻将音频与难度设置", () => {
  it("音乐、音效和人声默认分别开启，并分别保存", () => {
    const storage = new MemoryStorage();
    expect(loadAudioSettings(storage)).toEqual({ bgm: true, sfx: true, voice: true });
    saveAudioSettings({ bgm: false, sfx: true, voice: true }, storage);
    expect(loadAudioSettings(storage)).toEqual({ bgm: false, sfx: true, voice: true });
    saveAudioSettings({ bgm: true, sfx: false, voice: false }, storage);
    expect(loadAudioSettings(storage)).toEqual({ bgm: true, sfx: false, voice: false });
    expect(DEFAULT_AUDIO_SETTINGS).toEqual({ bgm: true, sfx: true, voice: true });
    expect(storage.getItem(AUDIO_SETTINGS_KEY)).toContain('"bgm":true');
  });

  it("旧版只保存背景音乐/音效时兼容为人声播报默认开启", () => {
    const storage = new MemoryStorage();
    storage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify({ sfx: false }));
    expect(loadAudioSettings(storage)).toEqual({ bgm: true, sfx: false, voice: true });
  });

  it("损坏或类型错误的声音设置回退默认值", () => {
    const storage = new MemoryStorage();
    storage.setItem(AUDIO_SETTINGS_KEY, "{bad json");
    expect(loadAudioSettings(storage)).toEqual({ bgm: true, sfx: true, voice: true });
    storage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify({ bgm: "yes", sfx: 1 }));
    expect(loadAudioSettings(storage)).toEqual({ bgm: true, sfx: true, voice: true });
  });

  it("三档难度可保存、读取，损坏值回退普通", () => {
    const storage = new MemoryStorage();
    expect(loadDifficulty(storage)).toBe("normal");
    saveDifficulty("hard", storage);
    expect(loadDifficulty(storage)).toBe("hard");
    expect(storage.getItem(DIFFICULTY_KEY)).toBe('"hard"');
    storage.setItem(DIFFICULTY_KEY, JSON.stringify("impossible"));
    expect(loadDifficulty(storage)).toBe("normal");
    storage.setItem(DIFFICULTY_KEY, "not json");
    expect(loadDifficulty(storage)).toBe("normal");
    expect(DIFFICULTY_OPTIONS.map((option) => option.value)).toEqual([
      "easy",
      "normal",
      "hard",
    ]);
  });

  it("随包音频文件存在且体积可控", () => {
    const audioDir = resolve(process.cwd(), "public/audio");
    for (const file of ["bgm.mp3", "tile.wav", "dice.mp3", "win.wav"]) {
      const size = statSync(resolve(audioDir, file)).size;
      expect(size).toBeGreaterThan(1000);
    }
    expect(statSync(resolve(audioDir, "bgm.mp3")).size).toBeLessThan(2 * 1024 * 1024);
    expect(statSync(resolve(audioDir, "tile.wav")).size).toBeLessThan(100 * 1024);
    expect(statSync(resolve(audioDir, "dice.mp3")).size).toBeLessThan(100 * 1024);
  });

  it("音频实现分别处理背景音乐、音效和人声，并使用本地资源", () => {
    const audio = readFileSync(resolve(process.cwd(), "src/audio/audio.ts"), "utf8");
    const intro = readFileSync(resolve(process.cwd(), "src/ui/TableIntro.tsx"), "utf8");
    expect(audio).toContain("bgm.mp3");
    expect(audio).toContain('data-mahjong-music');
    expect(audio).toContain('data-mahjong-voice');
    expect(audio).toContain("voice/intro");
    expect(audio).toContain("voice/${line.voiceId}/${line.clipId}.wav");
    expect(audio).toContain("dice.mp3");
    expect(audio).not.toContain("claim.wav");
    expect(audio).toContain('AUDIO_ASSET_VERSION = "20261229"');
    expect(audio).toContain("audio/${file}?v=${AUDIO_ASSET_VERSION}");
    expect(intro).toContain('play("dice")');
    expect(audio).toContain("this.settings.bgm");
    expect(audio).toContain("this.settings.sfx");
    expect(audio).toContain("this.settings.voice");
    expect(audio).toContain("pointerdown");
    expect(audio).toContain("keydown");
    expect(audio).toContain("touchstart");
    expect(audio).not.toMatch(/https?:\/\//);
  });
});
