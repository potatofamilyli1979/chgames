import { describe, expect, it } from "vitest";
import {
  AUDIO_SETTINGS_KEY,
  DEFAULT_AUDIO_SETTINGS,
  loadAudioSettings,
  saveAudioSettings,
  type StorageLike,
} from "../src/audio/settings";

class MemoryStorage implements StorageLike {
  readonly data = new Map<string, string>();

  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

describe("五子棋背景音乐与落子音效设置", () => {
  it("使用独立的 wuziqi:audio:v1 键，默认都开启，能分别保存和恢复", () => {
    expect(AUDIO_SETTINGS_KEY).toBe("wuziqi:audio:v1");
    const storage = new MemoryStorage();
    expect(loadAudioSettings(storage)).toEqual(DEFAULT_AUDIO_SETTINGS);
    saveAudioSettings({ music: false, sfx: true }, storage);
    expect(storage.getItem(AUDIO_SETTINGS_KEY)).not.toBeNull();
    expect(loadAudioSettings(storage)).toEqual({ music: false, sfx: true });
    saveAudioSettings({ music: true, sfx: false }, storage);
    expect(loadAudioSettings(storage)).toEqual({ music: true, sfx: false });
  });

  it("损坏、缺字段或类型不对时回退默认值（都开启）", () => {
    const storage = new MemoryStorage();
    storage.setItem(AUDIO_SETTINGS_KEY, "{bad");
    expect(loadAudioSettings(storage)).toEqual(DEFAULT_AUDIO_SETTINGS);
    storage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify({ music: false }));
    expect(loadAudioSettings(storage)).toEqual(DEFAULT_AUDIO_SETTINGS);
    storage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify({ music: "yes", sfx: 0 }));
    expect(loadAudioSettings(storage)).toEqual(DEFAULT_AUDIO_SETTINGS);
    storage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify(["music", "sfx"]));
    expect(loadAudioSettings(storage)).toEqual(DEFAULT_AUDIO_SETTINGS);
  });
});
