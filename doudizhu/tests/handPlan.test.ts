import { describe, expect, it } from "vitest";
import { countRanks } from "../src/core/cards";
import { applyAction, createGame, getObservation } from "../src/core/engine";
import { mulberry32 } from "../src/core/rng";
import { decomposeHand, HandPlanSolver, minHands } from "../src/bot/handPlan";
import { cardsOfRanks as c } from "./helpers";

function playingHand(seed: number): number[] {
  let state = applyAction(createGame(seed, 0), { type: "bid", score: 3 });
  state = applyAction(state, { type: "double", doubled: false });
  return getObservation(state, 0).hand;
}

describe("最少手数分解", () => {
  it("识别单张、对子、三带、顺子、炸弹与王炸", () => {
    expect(minHands(countRanks(c(0, 0, 0, 0)))).toBe(1);
    expect(minHands(countRanks(c(0, 1, 2, 3, 4)))).toBe(1);
    expect(minHands(countRanks(c(0, 0, 0, 1)))).toBe(1);
    expect(minHands(countRanks(c(0, 0, 0, 1, 1)))).toBe(1);
    expect(minHands(countRanks(c(13, 14)))).toBe(1);
    expect(minHands(countRanks(c(0, 1, 2, 3, 4, 9, 9, 9)))).toBe(2);
    expect(minHands(countRanks(c(0, 0, 1, 1)))).toBe(2);
  });

  it("拆牌方案覆盖全部手牌，且组数等于最少手数", () => {
    const counts = countRanks(c(0, 0, 0, 0, 1, 2, 2, 3, 4, 9, 9, 13, 14));
    const plan = decomposeHand(counts);
    expect(plan.groups.length).toBe(plan.turns);
    const used = new Array<number>(15).fill(0);
    for (const group of plan.groups) {
      for (let rank = 0; rank < 15; rank++) used[rank]! += group.counts[rank]!;
    }
    expect(used).toEqual(counts);
  });

  it("同一个求解器可以复用于不同手牌", () => {
    const solver = new HandPlanSolver();
    expect(solver.turns(countRanks(c(0, 1, 2, 3, 4)))).toBe(1);
    expect(solver.turns(countRanks(c(0, 0, 1, 1)))).toBe(2);
  });

  it("预枚举整手牌模板后，对任意子集仍与完整搜索一致", () => {
    const plain = new HandPlanSolver();
    for (let seed = 1; seed <= 4; seed++) {
      const hand = playingHand(seed);
      const full = countRanks(hand);
      const primed = new HandPlanSolver();
      primed.prime(full);
      expect(primed.turns(full)).toBe(plain.turns(full));

      const rng = mulberry32(seed * 977);
      for (let subset = 0; subset < 3; subset++) {
        const cards = hand.slice();
        const removeCount = 2 + Math.floor(rng() * 5);
        for (let i = 0; i < removeCount; i++) {
          const index = Math.floor(rng() * cards.length);
          cards.splice(index, 1);
        }
        const counts = countRanks(cards);
        expect(primed.turns(counts)).toBe(plain.turns(counts));
      }
    }
  });
});
