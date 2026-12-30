import { readdirSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CHARACTERS,
  CHARACTER_IDS,
  WATER_MARGIN_NAMES,
  getCharacter,
  isCharacterId,
  pickOpponents,
  pickWaterMarginCharacters,
  validCharacterSet,
} from "../src/characters";
import { createGame } from "../src/core/game";
import { SPRITE_DIRECTIONS, initialDirections, preloadActiveSprites } from "../src/ui/sprites";

describe("水浒十五角色与复用资源", () => {
  it("15 位角色、头像与开场白一一对应", () => {
    expect(WATER_MARGIN_NAMES).toHaveLength(15);
    expect(CHARACTER_IDS).toHaveLength(15);
    expect(CHARACTERS).toHaveLength(15);
    expect(new Set(CHARACTER_IDS).size).toBe(15);
    for (const character of CHARACTERS) {
      expect(isCharacterId(character.id)).toBe(true);
      expect(character.name.length).toBeGreaterThan(1);
      expect(character.nickname.length).toBeGreaterThan(1);
      expect(character.motto.length).toBeGreaterThan(6);
      expect(getCharacter(character.id)?.name).toBe(character.name);
    }
    const avatarDir = resolve(process.cwd(), "public/avatars/characters");
    const avatars = readdirSync(avatarDir).filter((file) => file.endsWith(".webp"));
    expect(avatars).toHaveLength(15);
    const introDir = resolve(process.cwd(), "public/voice/intro");
    const intros = readdirSync(introDir).filter((file) => file.endsWith(".wav"));
    expect(intros).toHaveLength(15);
    for (const id of CHARACTER_IDS) {
      expect(statSync(resolve(avatarDir, `${id}.webp`)).size).toBeGreaterThan(1000);
      expect(statSync(resolve(introDir, `${id}.wav`)).size).toBeGreaterThan(20000);
    }
  });

  it("每局 4 人不重复，换一批对手不会抽到玩家角色", () => {
    const hand = pickWaterMarginCharacters(20261230);
    expect(validCharacterSet(hand)).toBe(true);
    expect(new Set(hand).size).toBe(4);
    expect(hand).toEqual(pickWaterMarginCharacters(20261230));
    for (const id of CHARACTER_IDS) {
      const opponents = pickOpponents(id, 20261230);
      expect(opponents).toHaveLength(3);
      expect(new Set(opponents).size).toBe(3);
      expect(opponents).not.toContain(id);
      expect(validCharacterSet([id, ...opponents])).toBe(true);
    }
  });

  it("createGame 可固定玩家角色并补足 3 位 AI", () => {
    const state = createGame({
      seed: 42,
      difficulty: "hard",
      humanSeat: 0,
      humanCharacterId: "husanniang",
    });
    expect(state.players[0].characterId).toBe("husanniang");
    expect(state.players[0].isHuman).toBe(true);
    expect(new Set(state.players.map((player) => player.characterId)).size).toBe(4);
  });
});

describe("角色精灵只加载上场四人", () => {
  it("sprite 预加载为 4 人 × 8 方向，共 32 张", () => {
    const originalImage = globalThis.Image;
    const urls: string[] = [];
    class StubImage {
      #src = "";
      set src(value: string) {
        this.#src = value;
        urls.push(value);
      }
      get src(): string {
        return this.#src;
      }
    }
    (globalThis as unknown as { Image: unknown }).Image = StubImage;
    try {
      const state = createGame({ seed: 7, humanSeat: 0 });
      preloadActiveSprites(state);
      expect(urls).toHaveLength(32);
      const active = new Set(state.players.map((player) => player.characterId));
      for (const url of urls) {
        const match = url.match(
          /sprites\/([a-z]+)-(down|down-right|right|up-right|up|up-left|left|down-left)\.webp/,
        );
        expect(match).not.toBeNull();
        expect(active.has(match![1])).toBe(true);
      }
      expect(SPRITE_DIRECTIONS).toEqual([
        "down",
        "down-right",
        "right",
        "up-right",
        "up",
        "up-left",
        "left",
        "down-left",
      ]);
      const directions = new Set(urls.map((url) => url.match(/-([a-z-]+)\.webp/)?.[1]));
      expect([...directions].sort()).toEqual([...SPRITE_DIRECTIONS].sort());
      expect(initialDirections(state)).toEqual({
        0: "up-right",
        1: "up-right",
        2: "up-right",
        3: "up-right",
      });
    } finally {
      (globalThis as unknown as { Image: unknown }).Image = originalImage;
    }
  });

  it("每张精灵表都是 5 帧 640×192，八个方向互不复制", () => {
    const dir = resolve(process.cwd(), "public/sprites");
    const files = readdirSync(dir).filter((file) => file.endsWith(".webp"));
    expect(files).toHaveLength(120);
    for (const id of CHARACTER_IDS) {
      for (const direction of SPRITE_DIRECTIONS) {
        const file = resolve(dir, `${id}-${direction}.webp`);
        const buffer = readFileSync(file);
        expect(buffer.subarray(0, 4).toString("ascii")).toBe("RIFF");
        expect(buffer.subarray(8, 12).toString("ascii")).toBe("WEBP");
        expect(buffer.subarray(12, 16).toString("ascii")).toBe("VP8X");
        expect(buffer.readUIntLE(24, 3) + 1).toBe(640);
        expect(buffer.readUIntLE(27, 3) + 1).toBe(192);
        expect(buffer.length).toBeGreaterThan(3000);
      }
      expect(readFileSync(resolve(dir, `${id}-left.webp`))).not.toEqual(
        readFileSync(resolve(dir, `${id}-right.webp`)),
      );
      expect(readFileSync(resolve(dir, `${id}-down.webp`))).not.toEqual(
        readFileSync(resolve(dir, `${id}-up.webp`)),
      );
      expect(readFileSync(resolve(dir, `${id}-down-right.webp`))).not.toEqual(
        readFileSync(resolve(dir, `${id}-up-left.webp`)),
      );
    }
  });
});
