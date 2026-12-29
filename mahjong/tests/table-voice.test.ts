import { existsSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CHARACTER_IDS,
  WATER_MARGIN_ASSET_IDS,
  WATER_MARGIN_NAMES,
  type CharacterId,
} from "../src/characters";
import {
  tableVoiceForSeatClip,
  tableVoiceForStep,
  tileVoiceClips,
} from "../src/audio/tableVoice";
import { createGame } from "../src/core/game";
import type { MotionEvent } from "../src/core/motion";

const TABLE_CLIPS = [
  "rank_1",
  "rank_2",
  "rank_3",
  "rank_4",
  "rank_5",
  "rank_6",
  "rank_7",
  "rank_8",
  "rank_9",
  "suit_wan",
  "suit_tiao",
  "suit_tong",
  "honor_east",
  "honor_south",
  "honor_west",
  "honor_north",
  "honor_white",
  "honor_green",
  "honor_red",
  "action_chi",
  "action_peng",
  "action_gang",
  "action_hu",
  "action_zimo",
  "action_dianpao",
  "action_qianggang",
  "action_liuju",
  "action_guo",
] as const;

describe("15 位角色的麻将牌桌语音", () => {
  it("15 位角色各有 28 条运行用的 WAV，共 420 条", () => {
    expect(CHARACTER_IDS).toHaveLength(15);
    let count = 0;
    for (const name of WATER_MARGIN_NAMES) {
      const id = WATER_MARGIN_ASSET_IDS[name];
      for (const clip of TABLE_CLIPS) {
        const file = resolve(process.cwd(), "public/voice", id, `${clip}.wav`);
        expect(existsSync(file), `${name} 缺少牌桌语音 ${id}/${clip}.wav`).toBe(true);
        expect(statSync(file).size).toBeGreaterThan(1000);
        count += 1;
      }
    }
    expect(count).toBe(420);
  });

  it("数牌拆成数字与花色，字牌使用完整读音，花牌不发声", () => {
    expect(tileVoiceClips("5m")).toEqual(["rank_5", "suit_wan"]);
    expect(tileVoiceClips("7s")).toEqual(["rank_7", "suit_tiao"]);
    expect(tileVoiceClips("9p")).toEqual(["rank_9", "suit_tong"]);
    expect(tileVoiceClips("1z")).toEqual(["honor_east"]);
    expect(tileVoiceClips("2z")).toEqual(["honor_south"]);
    expect(tileVoiceClips("3z")).toEqual(["honor_west"]);
    expect(tileVoiceClips("4z")).toEqual(["honor_north"]);
    expect(tileVoiceClips("5z")).toEqual(["honor_white"]);
    expect(tileVoiceClips("6z")).toEqual(["honor_green"]);
    expect(tileVoiceClips("7z")).toEqual(["honor_red"]);
    expect(tileVoiceClips("1f")).toEqual([]);
  });

  it("出牌、鸣牌、杠、和牌与流局按角色和动作生成播报", () => {
    const state = createGame({ seed: 42, humanSeat: 0 });
    const id = (seat: number): CharacterId =>
      state.players[seat].characterId as CharacterId;

    expect(
      tableVoiceForStep({ kind: "discard", seat: 1, tile: "5s" }, state),
    ).toEqual([
      { voiceId: id(1), clipId: "rank_5" },
      { voiceId: id(1), clipId: "suit_tiao" },
    ]);
    expect(
      tableVoiceForStep(
        {
          kind: "claim",
          seat: 2,
          fromSeat: 1,
          tile: "5s",
          claim: "peng",
          meldId: 0,
          handTiles: ["5s", "5s"],
          claimedIndex: 0,
        },
        state,
      ),
    ).toEqual([{ voiceId: id(2), clipId: "action_peng" }]);
    expect(
      tableVoiceForStep(
        {
          kind: "kong",
          seat: 3,
          tile: "1z",
          kongKind: "concealed",
          meldId: 0,
          handTiles: ["1z", "1z", "1z", "1z"],
        },
        state,
      ),
    ).toEqual([{ voiceId: id(3), clipId: "action_gang" }]);
    expect(
      tableVoiceForStep(
        {
          kind: "win",
          winner: 2,
          fromSeat: null,
          winKind: "self-draw",
          tile: "5m",
        },
        state,
      ),
    ).toEqual([{ voiceId: id(2), clipId: "action_zimo" }]);
    expect(
      tableVoiceForStep(
        { kind: "win", winner: 2, fromSeat: 0, winKind: "ron", tile: "5m" },
        state,
      ),
    ).toEqual([
      { voiceId: id(2), clipId: "action_hu" },
      { voiceId: id(0), clipId: "action_dianpao" },
    ]);
    expect(
      tableVoiceForStep(
        {
          kind: "win",
          winner: 1,
          fromSeat: 2,
          winKind: "robbed-kong",
          tile: "5m",
        },
        state,
      ),
    ).toEqual([
      { voiceId: id(1), clipId: "action_qianggang" },
      { voiceId: id(2), clipId: "action_dianpao" },
    ]);
    expect(
      tableVoiceForStep({ kind: "draw-end", reason: "牌墙已摸完" }, state),
    ).toEqual([{ voiceId: id(state.dealer), clipId: "action_liuju" }]);
    expect(
      tableVoiceForStep({ kind: "pending", reason: "discard" }, state),
    ).toEqual([]);
    expect(
      tableVoiceForStep(
        {
          kind: "draw",
          seat: 0,
          tile: "5m",
          source: "normal",
          fromEnd: false,
        },
        state,
      ),
    ).toEqual([]);
    expect(
      tableVoiceForStep(
        {
          kind: "flower",
          seat: 0,
          tile: "1f",
          source: "normal",
          fromEnd: false,
        },
        state,
      ),
    ).toEqual([]);
    expect(
      tableVoiceForStep(
        { kind: "kong-attempt", seat: 0, tile: "5m", meldId: 0 },
        state,
      ),
    ).toEqual([]);
  });

  it("人类过牌使用自己的角色语音；旧存档缺少角色时不播报", () => {
    const state = createGame({ seed: 42, humanSeat: 0 });
    expect(tableVoiceForSeatClip(state, 0, "action_guo")).toEqual([
      { voiceId: state.players[0].characterId as CharacterId, clipId: "action_guo" },
    ]);

    const legacy = structuredClone(state);
    delete legacy.players[1].characterId;
    const event: MotionEvent = { kind: "discard", seat: 1, tile: "1z" };
    expect(tableVoiceForStep(event, legacy)).toEqual([]);
  });
});
