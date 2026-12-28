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

describe("背景音乐与音效设置", () => {
  it("默认开启，并能在本地存储中保存、恢复两个开关", () => {
    const storage = new MemoryStorage();
    expect(loadAudioSettings(storage)).toEqual(DEFAULT_AUDIO_SETTINGS);
    saveAudioSettings({ music: false, sfx: true }, storage);
    expect(storage.getItem(AUDIO_SETTINGS_KEY)).not.toBeNull();
    expect(loadAudioSettings(storage)).toEqual({ music: false, sfx: true });
    saveAudioSettings({ music: true, sfx: false }, storage);
    expect(loadAudioSettings(storage)).toEqual({ music: true, sfx: false });
  });

  it("损坏或不符合结构的设置回退到默认值", () => {
    const storage = new MemoryStorage();
    storage.setItem(AUDIO_SETTINGS_KEY, "{bad");
    expect(loadAudioSettings(storage)).toEqual(DEFAULT_AUDIO_SETTINGS);
    storage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify({ music: "yes", sfx: 0 }));
    expect(loadAudioSettings(storage)).toEqual(DEFAULT_AUDIO_SETTINGS);
    storage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify({ music: false }));
    expect(loadAudioSettings(storage)).toEqual(DEFAULT_AUDIO_SETTINGS);
  });
});
