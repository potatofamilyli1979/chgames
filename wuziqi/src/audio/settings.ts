export interface AudioSettings {
  music: boolean;
  sfx: boolean;
}

export const AUDIO_SETTINGS_KEY = "wuziqi:audio:v1";

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  music: true,
  sfx: true,
};

export type StorageLike = Pick<Storage, "getItem" | "setItem">;

function storageOrNull(): StorageLike | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** 两个开关分别存取；损坏或字段缺失时回退默认值（都开启）。 */
export function loadAudioSettings(storage: StorageLike | null = storageOrNull()): AudioSettings {
  if (!storage) return { ...DEFAULT_AUDIO_SETTINGS };
  try {
    const raw = storage.getItem(AUDIO_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_AUDIO_SETTINGS };
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return { ...DEFAULT_AUDIO_SETTINGS };
    }
    const record = parsed as Record<string, unknown>;
    if (typeof record.music !== "boolean" || typeof record.sfx !== "boolean") {
      return { ...DEFAULT_AUDIO_SETTINGS };
    }
    return { music: record.music, sfx: record.sfx };
  } catch {
    return { ...DEFAULT_AUDIO_SETTINGS };
  }
}

export function saveAudioSettings(
  settings: AudioSettings,
  storage: StorageLike | null = storageOrNull(),
): void {
  if (!storage) return;
  try {
    storage.setItem(
      AUDIO_SETTINGS_KEY,
      JSON.stringify({ music: settings.music, sfx: settings.sfx }),
    );
  } catch {
    /* 隐私模式/存储不可用时忽略，不影响本次会话 */
  }
}
