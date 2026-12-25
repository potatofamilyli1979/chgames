import { describe, expect, it } from "vitest";
import { splitPenaltyWeightForHandSize } from "../src/bot/evaluation";

describe("最后阶段拆牌惩罚衰减", () => {
  it("手牌 5 张以内线性衰减，5 张以上保持原权重", () => {
    expect(splitPenaltyWeightForHandSize(6)).toBe(1);
    expect(splitPenaltyWeightForHandSize(5)).toBe(1);
    expect(splitPenaltyWeightForHandSize(4)).toBeCloseTo(0.85);
    expect(splitPenaltyWeightForHandSize(3)).toBeCloseTo(0.7);
    expect(splitPenaltyWeightForHandSize(2)).toBeCloseTo(0.55);
    expect(splitPenaltyWeightForHandSize(1)).toBeCloseTo(0.4);
    expect(splitPenaltyWeightForHandSize(0)).toBeCloseTo(0.25);
  });
});
