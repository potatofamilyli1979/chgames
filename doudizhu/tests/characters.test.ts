import { describe, expect, it } from "vitest";
import { createPlayerProfiles } from "../src/appState";
import {
  WATER_MARGIN_NAMES,
  heroGender,
  isFemaleHero,
  pickWaterMarginHeroes,
} from "../src/characters";
import { mulberry32 } from "../src/core/rng";

describe("水浒传 108 将", () => {
  it("名单恰好 108 个且没有重复", () => {
    expect(WATER_MARGIN_NAMES).toHaveLength(108);
    expect(new Set(WATER_MARGIN_NAMES).size).toBe(108);
  });

  it("三位女将正确标记为女角色，其余为男将", () => {
    const female = WATER_MARGIN_NAMES.filter((name) => isFemaleHero(name));
    expect(female).toEqual(["扈三娘", "顾大嫂", "孙二娘"]);
    expect(heroGender("扈三娘")).toBe("female");
    expect(heroGender("宋江")).toBe("male");
  });

  it("随机抽到的角色互不重复", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const heroes = pickWaterMarginHeroes(2, mulberry32(seed));
      expect(heroes).toHaveLength(2);
      expect(heroes[0]!.name).not.toBe(heroes[1]!.name);
      for (const hero of heroes) expect(WATER_MARGIN_NAMES).toContain(hero.name);
    }
  });

  it("两个机器人按角色性别得到男声或女声", () => {
    const femaleIndex = WATER_MARGIN_NAMES.indexOf("扈三娘");
    const maleIndex = WATER_MARGIN_NAMES.indexOf("宋江");
    const values = [(femaleIndex + 0.5) / 108, (maleIndex + 0.5) / 108];
    const profiles = createPlayerProfiles(() => values.shift() ?? 0);
    expect(profiles).toEqual([
      { name: "你", voiceId: null },
      { name: "扈三娘", voiceId: "stella" },
      { name: "宋江", voiceId: "tide" },
    ]);
  });
});
