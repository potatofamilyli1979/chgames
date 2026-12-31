import { readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CHARACTER_IDS,
  FEMALE_CHARACTER_IDS,
  MALE_CHARACTER_IDS,
  WATER_MARGIN_NAMES,
  isCharacterId,
  isFemaleCharacter,
  pickWaterMarginCharacters,
  validCharacterSet,
} from "../src/characters";
import { CHARACTER_AVATAR_URLS } from "../src/ui/characterAvatars";

describe("水浒角色与头像", () => {
  it("15 位角色与头像资源一一对应", () => {
    expect(WATER_MARGIN_NAMES).toHaveLength(15);
    expect(CHARACTER_IDS).toHaveLength(15);
    expect(new Set(CHARACTER_IDS).size).toBe(15);
    expect(CHARACTER_AVATAR_URLS).toHaveLength(15);
    for (const url of CHARACTER_AVATAR_URLS) {
      expect(url).toMatch(/\?v=[^&]+$/);
    }
    expect(MALE_CHARACTER_IDS.length + FEMALE_CHARACTER_IDS.length).toBe(15);
    const directory = resolve(process.cwd(), "public/avatars/characters");
    const files = readdirSync(directory).filter((file) => file.endsWith(".webp"));
    expect(files).toHaveLength(15);
    for (const id of CHARACTER_IDS) {
      expect(isCharacterId(id)).toBe(true);
      expect(statSync(resolve(directory, `${id}.webp`)).size).toBeGreaterThan(1000);
    }
  });

  it("每桌抽 4 位不重复角色，男女各 2，且同一 seed 可复现", () => {
    const first = pickWaterMarginCharacters(20261228);
    const second = pickWaterMarginCharacters(20261228);
    expect(first).toEqual(second);
    expect(first).toHaveLength(4);
    expect(new Set(first).size).toBe(4);
    expect(validCharacterSet(first)).toBe(true);
    expect(first.every(isCharacterId)).toBe(true);
    expect(first.filter(isFemaleCharacter)).toHaveLength(2);
    expect(first.filter((id) => !isFemaleCharacter(id))).toHaveLength(2);
  });

  it("不同种子可以抽到不同组合", () => {
    const combinations = new Set<string>();
    for (let seed = 1; seed <= 20; seed += 1) {
      combinations.add(pickWaterMarginCharacters(seed).join(","));
    }
    expect(combinations.size).toBeGreaterThan(1);
  });
});
