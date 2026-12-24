import { describe, expect, it } from "vitest";
import {
  SPECIAL_EFFECT_DURATION,
  specialEffectForPattern,
  type SpecialEffectKind,
} from "../src/effects";
import { type Pattern, type PatternType } from "../src/core/pattern";

function pattern(type: PatternType): Pattern {
  return { type, mainRank: 0, length: 1 };
}

describe("特殊牌型特效映射", () => {
  it("基础牌型不放大特效", () => {
    for (const type of ["single", "pair", "triple"] as const) {
      expect(specialEffectForPattern(pattern(type))).toBeNull();
    }
  });

  it("顺子、连对、飞机、三带、四带、炸弹和王炸各有特效", () => {
    const expected: Array<[PatternType, SpecialEffectKind]> = [
      ["straight", "straight"],
      ["pairStraight", "chain"],
      ["plane", "plane"],
      ["plane1", "plane"],
      ["plane2", "plane"],
      ["triple1", "triple"],
      ["triple2", "triple"],
      ["four1", "four"],
      ["four2", "four"],
      ["bomb", "bomb"],
      ["rocket", "rocket"],
    ];
    for (const [type, kind] of expected) {
      expect(specialEffectForPattern(pattern(type))).toBe(kind);
    }
  });

  it("每个特效都有正的持续时间", () => {
    for (const seconds of Object.values(SPECIAL_EFFECT_DURATION)) {
      expect(seconds).toBeGreaterThan(0);
    }
  });

  it("特效时长与即梦规范一致", () => {
    expect(SPECIAL_EFFECT_DURATION).toMatchObject({
      straight: 900,
      chain: 1100,
      plane: 1600,
      triple: 900,
      four: 1100,
      bomb: 3000,
      rocket: 1800,
    });
  });
});
