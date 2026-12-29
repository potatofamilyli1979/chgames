export interface AudioSettings {
  /** 背景音乐（牌桌闲声）开关。 */
  bgm: boolean;
  /** 本地音效开关。 */
  sfx: boolean;
  /** 角色人声播报开关（目前用于每场开局的开场白）。 */
  voice: boolean;
}

export const AUDIO_SETTINGS_KEY = "mahjong:audio:v1";

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  bgm: true,
  sfx: true,
  voice: true,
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
    if (typeof parsed === "object" && parsed !== null) {
      const value = parsed as { bgm?: unknown; sfx?: unknown; voice?: unknown };
      // 旧版只保存了 bgm/sfx 时，缺省的人声播报使用默认开启。
      return {
        bgm: typeof value.bgm === "boolean" ? value.bgm : DEFAULT_AUDIO_SETTINGS.bgm,
        sfx: typeof value.sfx === "boolean" ? value.sfx : DEFAULT_AUDIO_SETTINGS.sfx,
        voice: typeof value.voice === "boolean" ? value.voice : DEFAULT_AUDIO_SETTINGS.voice,
      };
    }
  } catch {
    /* 损坏的设置回退到默认值 */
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
      JSON.stringify({ bgm: settings.bgm, sfx: settings.sfx, voice: settings.voice }),
    );
  } catch {
    /* ignore */
  }
}
