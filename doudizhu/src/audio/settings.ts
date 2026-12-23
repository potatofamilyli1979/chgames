export type VoiceId = "tide" | "stella";

export interface AudioSettings {
  music: boolean;
  sfx: boolean;
  voice: boolean;
  /** 人类玩家“你”的声音；其他玩家按水浒角色的性别选声。 */
  selfVoiceId: VoiceId;
}

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  music: true,
  sfx: true,
  voice: true,
  selfVoiceId: "tide",
};

const STORAGE_KEY = "doudizhu.audio";

export function loadAudioSettings(): AudioSettings {
  try {
    if (typeof localStorage === "undefined") return { ...DEFAULT_AUDIO_SETTINGS };
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AUDIO_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AudioSettings> & { voiceId?: VoiceId };
    const savedSelfVoice = parsed.selfVoiceId ?? parsed.voiceId;
    return {
      music: typeof parsed.music === "boolean" ? parsed.music : DEFAULT_AUDIO_SETTINGS.music,
      sfx: typeof parsed.sfx === "boolean" ? parsed.sfx : DEFAULT_AUDIO_SETTINGS.sfx,
      voice: typeof parsed.voice === "boolean" ? parsed.voice : DEFAULT_AUDIO_SETTINGS.voice,
      selfVoiceId:
        savedSelfVoice === "stella" || savedSelfVoice === "tide"
          ? savedSelfVoice
          : DEFAULT_AUDIO_SETTINGS.selfVoiceId,
    };
  } catch {
    return { ...DEFAULT_AUDIO_SETTINGS };
  }
}

export function saveAudioSettings(settings: AudioSettings): void {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // 隐私模式或存储不可用时忽略，声音仍可正常使用
  }
}
