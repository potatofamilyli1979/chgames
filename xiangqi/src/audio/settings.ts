export interface AudioSettings {
  music: boolean;
  sfx: boolean;
}

export const AUDIO_SETTINGS_KEY = "xiangqi:audio:v1";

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

export function loadAudioSettings(
  storage: StorageLike | null = storageOrNull(),
): AudioSettings {
  if (!storage) return { ...DEFAULT_AUDIO_SETTINGS };
  try {
    const raw = storage.getItem(AUDIO_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_AUDIO_SETTINGS };
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      typeof (parsed as { music?: unknown }).music === "boolean" &&
      typeof (parsed as { sfx?: unknown }).sfx === "boolean"
    ) {
      return {
        music: (parsed as { music: boolean }).music,
        sfx: (parsed as { sfx: boolean }).sfx,
      };
    }
  } catch {
    /* 损坏或不可用的设置按默认值处理 */
  }
  return { ...DEFAULT_AUDIO_SETTINGS };
}

export function saveAudioSettings(
  settings: AudioSettings,
  storage: StorageLike | null = storageOrNull(),
): void {
  try {
    storage?.setItem(
      AUDIO_SETTINGS_KEY,
      JSON.stringify({ music: settings.music, sfx: settings.sfx }),
    );
  } catch {
    /* ignore */
  }
}
