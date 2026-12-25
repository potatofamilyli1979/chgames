import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { WATER_MARGIN_NAMES, characterAssetId } from "../src/characters";
import { introIdsForPlayers, type PlayerProfile } from "../src/appState";

describe("角色出场白资源", () => {
  it("15 位角色都有带角色 id 的 WAV 出场白", () => {
    expect(WATER_MARGIN_NAMES).toHaveLength(15);
    for (const name of WATER_MARGIN_NAMES) {
      const id = characterAssetId(name);
      expect(id, name).toBeTruthy();
      const file = resolve(process.cwd(), "public/voice/intro", `${id}.wav`);
      expect(existsSync(file), `${name} 缺少出场白 ${id}.wav`).toBe(true);
      const bytes = readFileSync(file);
      expect(bytes.subarray(0, 4).toString("ascii")).toBe("RIFF");
      expect(bytes.subarray(8, 12).toString("ascii")).toBe("WAVE");
    }
  });

  it("出场白 id 按 1、2 号机器人座位顺序返回", () => {
    const players: PlayerProfile[] = [
      { name: "你", voiceId: null },
      { name: "顾大嫂", voiceId: "gudasao" },
      { name: "宋江", voiceId: "songjiang" },
    ];
    expect(introIdsForPlayers(players)).toEqual(["gudasao", "songjiang"]);
  });
});
