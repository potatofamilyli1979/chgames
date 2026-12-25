import { describe, expect, it } from "vitest";
import { createPlayerProfiles } from "../src/appState";
import {
  WATER_MARGIN_NAMES,
  heroGender,
  isFemaleHero,
  pickWaterMarginHeroes,
} from "../src/characters";
import { mulberry32 } from "../src/core/rng";

describe("水浒传 15 位熟悉人物", () => {
  it("名单恰好 15 个且没有重复", () => {
    expect(WATER_MARGIN_NAMES).toHaveLength(15);
    expect(new Set(WATER_MARGIN_NAMES).size).toBe(15);
  });

  it("七位女性角色正确标记为女角色，其余为男性", () => {
    const female = WATER_MARGIN_NAMES.filter((name) => isFemaleHero(name));
    expect(female).toEqual(["孙二娘", "扈三娘", "潘金莲", "王婆", "顾大嫂", "阎婆惜", "李师师"]);
    expect(heroGender("潘金莲")).toBe("female");
    expect(heroGender("王婆")).toBe("female");
    expect(heroGender("宋江")).toBe("male");
    expect(heroGender("武大郎")).toBe("male");
  });

  it("包含用户点名的熟悉人物", () => {
    for (const name of ["宋江", "李逵", "武松", "林冲", "鲁智深", "时迁", "孙二娘", "扈三娘", "潘金莲", "王婆"]) {
      expect(WATER_MARGIN_NAMES).toContain(name);
    }
  });

  it("随机抽到的角色互不重复", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const heroes = pickWaterMarginHeroes(2, mulberry32(seed));
      expect(heroes).toHaveLength(2);
      expect(heroes[0]!.name).not.toBe(heroes[1]!.name);
      for (const hero of heroes) expect(WATER_MARGIN_NAMES).toContain(hero.name);
    }
  });

  it("两个机器人得到各自角色的专属声线", () => {
    const femaleIndex = WATER_MARGIN_NAMES.indexOf("扈三娘");
    const maleIndex = WATER_MARGIN_NAMES.indexOf("宋江");
    const values = [
      (femaleIndex + 0.5) / WATER_MARGIN_NAMES.length,
      (maleIndex + 0.5) / WATER_MARGIN_NAMES.length,
    ];
    const profiles = createPlayerProfiles(() => values.shift() ?? 0);
    expect(profiles).toEqual([
      { name: "你", voiceId: null },
      { name: "扈三娘", voiceId: "husanniang" },
      { name: "宋江", voiceId: "songjiang" },
    ]);
  });
});
