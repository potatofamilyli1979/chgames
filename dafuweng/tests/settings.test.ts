import { describe, expect, it } from "vitest";
import {
  AUDIO_SETTINGS_KEY,
  DEFAULT_AUDIO_SETTINGS,
  loadAudioSettings,
  saveAudioSettings,
} from "../src/audio/settings";
import {
  DIFFICULTY_KEY,
  isDifficulty,
  loadDifficulty,
  saveDifficulty,
} from "../src/settings";
import { MemoryStorage } from "./helpers";

describe("难度与声音设置", () => {
  it("三档难度使用带版本键名保存并读取", () => {
    const storage = new MemoryStorage();
    expect(DIFFICULTY_KEY).toBe("dafuweng:difficulty:v1");
    expect(loadDifficulty(storage)).toBe("normal");
    saveDifficulty("hard", storage);
    expect(storage.getItem(DIFFICULTY_KEY)).toBe('"hard"');
    expect(loadDifficulty(storage)).toBe("hard");
    expect(isDifficulty("easy")).toBe(true);
    expect(isDifficulty("expert")).toBe(false);
  });

  it("损坏、未知或非字符串的难度回退普通", () => {
    const storage = new MemoryStorage();
    storage.setItem(DIFFICULTY_KEY, "{broken");
    expect(loadDifficulty(storage)).toBe("normal");
    storage.setItem(DIFFICULTY_KEY, JSON.stringify("expert"));
    expect(loadDifficulty(storage)).toBe("normal");
    storage.setItem(DIFFICULTY_KEY, JSON.stringify(3));
    expect(loadDifficulty(storage)).toBe("normal");
  });

  it("背景音乐、音效与开场白独立记忆，默认全开", () => {
    const storage = new MemoryStorage();
    expect(AUDIO_SETTINGS_KEY).toBe("dafuweng:audio:v1");
    expect(loadAudioSettings(storage)).toEqual(DEFAULT_AUDIO_SETTINGS);
    storage.setItem(
      AUDIO_SETTINGS_KEY,
      JSON.stringify({ bgm: false, sfx: true, voice: false }),
    );
    expect(loadAudioSettings(storage)).toEqual({ bgm: false, sfx: true, voice: false });
  });

  it("旧版缺字段时补齐默认值，损坏时回退", () => {
    const storage = new MemoryStorage();
    storage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify({ bgm: false, sfx: false }));
    expect(loadAudioSettings(storage)).toEqual({ bgm: false, sfx: false, voice: true });
    storage.setItem(AUDIO_SETTINGS_KEY, "{broken");
    expect(loadAudioSettings(storage)).toEqual(DEFAULT_AUDIO_SETTINGS);
    saveAudioSettings({ bgm: true, sfx: false, voice: true }, storage);
    expect(loadAudioSettings(storage)).toEqual({ bgm: true, sfx: false, voice: true });
  });
});
