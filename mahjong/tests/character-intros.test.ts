import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CHARACTER_IDS,
  WATER_MARGIN_NAMES,
  WATER_MARGIN_ASSET_IDS,
} from "../src/characters";
import { introVoiceCharacterIds, introVoiceSeatOrder } from "../src/audio/intro";
import { createGame } from "../src/core/game";

describe("15 位角色的麻将开场白", () => {
  it("15 位角色都有独立角色 id 的 WAV 开场白", () => {
    expect(CHARACTER_IDS).toHaveLength(15);
    expect(new Set(CHARACTER_IDS).size).toBe(15);
    for (const name of WATER_MARGIN_NAMES) {
      const id = WATER_MARGIN_ASSET_IDS[name];
      const file = resolve(process.cwd(), "public/voice/intro", `${id}.wav`);
      expect(existsSync(file), `${name} 缺少开场白 ${id}.wav`).toBe(true);
      expect(statSync(file).size).toBeGreaterThan(1000);
    }
  });

  it("整场第 1 局按你、下家、对家、上家的座位顺序返回四个角色", () => {
    const state = createGame({ seed: 42, humanSeat: 0 });
    expect(state.handNumber).toBe(1);
    expect(introVoiceSeatOrder(state)).toEqual([0, 1, 2, 3]);
    expect(introVoiceCharacterIds(state)).toEqual(
      state.players.map((player) => player.characterId),
    );

    const westHuman = createGame({ seed: 42, humanSeat: 2 });
    expect(introVoiceSeatOrder(westHuman)).toEqual([2, 3, 0, 1]);
    expect(introVoiceCharacterIds(westHuman)).toEqual(
      [2, 3, 0, 1].map((seat) => westHuman.players[seat].characterId),
    );
  });

  it("后续手牌不重复播放开场白", () => {
    const state = createGame({ seed: 42, humanSeat: 0 });
    expect(introVoiceCharacterIds({ ...state, handNumber: 2 })).toEqual([]);
  });

  it("开局流程调用四角色开场白，语音受独立人声开关控制", () => {
    const app = readFileSync(resolve(process.cwd(), "src/App.tsx"), "utf8");
    const audio = readFileSync(resolve(process.cwd(), "src/audio/audio.ts"), "utf8");
    expect(app).toContain("introVoiceCharacterIds");
    expect(app).toContain("playIntroVoices");
    expect(app).toContain("stopIntroVoices");
    expect(app).toContain("announceTableVoices");
    expect(app).toContain("stopTableVoices");
    expect(app).toContain("onToggleVoice");
    expect(audio).toContain("voice/intro");
    expect(audio).toContain('data-mahjong-voice');
    expect(audio).toContain("data-voice-queue");
    expect(audio).toContain('"table"');
    expect(audio).toContain("this.settings.voice");
    expect(audio).toContain("NotAllowedError");
  });
});
