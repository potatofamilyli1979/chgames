import { describe, expect, it } from "vitest";
import type { Settlement } from "../src/core/engine";
import {
  INITIAL_BALANCE,
  bustedPlayers,
  createSession,
  settleRound,
} from "../src/core/session";

function settlement(
  deltas: [number, number, number],
  winner: "landlord" | "farmers",
  unit = 1,
): Settlement {
  return {
    baseScore: 1,
    doubled: false,
    bombCount: 0,
    rocketCount: 0,
    spring: false,
    antiSpring: false,
    multiplier: 1,
    unit,
    winner,
    deltas,
  };
}

describe("牌局积分", () => {
  it("每名玩家初始 200 分，战绩从零开始", () => {
    const session = createSession();
    expect(INITIAL_BALANCE).toBe(200);
    expect(session).toEqual({
      balances: [200, 200, 200],
      wins: [0, 0, 0],
      losses: [0, 0, 0],
      rounds: 0,
      ended: false,
    });
  });

  it("地主获胜：地主加分并记胜，两个农民各记一负", () => {
    const before = createSession();
    const after = settleRound(before, settlement([6, -3, -3], "landlord", 3));
    expect(after).toEqual({
      balances: [206, 197, 197],
      wins: [1, 0, 0],
      losses: [0, 1, 1],
      rounds: 1,
      ended: false,
    });
    // 原状态不可变
    expect(before.balances).toEqual([200, 200, 200]);
    expect(before.rounds).toBe(0);
  });

  it("农民获胜：两个农民记胜，地主记负", () => {
    const after = settleRound(createSession(), settlement([-4, 2, 2], "farmers", 2));
    expect(after).toMatchObject({
      balances: [196, 202, 202],
      wins: [0, 1, 1],
      losses: [1, 0, 0],
      rounds: 1,
      ended: false,
    });
  });

  it("多局累积积分与战绩", () => {
    let session = createSession();
    session = settleRound(session, settlement([6, -3, -3], "landlord", 3));
    session = settleRound(session, settlement([-4, 2, 2], "farmers", 2));
    session = settleRound(session, settlement([0, 0, 0], "landlord"));
    // 中间一轮 deltas 全为 0 只是测试边界：不增加任何人的胜/负
    expect(session.balances).toEqual([202, 199, 199]);
    expect(session.wins).toEqual([1, 1, 1]);
    expect(session.losses).toEqual([1, 1, 1]);
    expect(session.rounds).toBe(3);
    expect(session.ended).toBe(false);
  });

  it("有玩家输光或负分时牌局结束", () => {
    let after = settleRound(createSession(), settlement([-40, 20, 20], "farmers", 20));
    expect(after.balances).toEqual([160, 220, 220]);
    expect(after.ended).toBe(false);

    const busted = settleRound(after, settlement([-180, 90, 90], "farmers", 90));
    expect(busted.balances).toEqual([-20, 310, 310]);
    expect(busted.ended).toBe(true);
    expect(bustedPlayers(busted)).toEqual([0]);
    expect(busted.rounds).toBe(2);
  });

  it("积分正好变成 0 也算输光", () => {
    const after = settleRound(createSession(), settlement([-200, 100, 100], "farmers", 100));
    expect(after.balances).toEqual([0, 300, 300]);
    expect(after.ended).toBe(true);
    expect(bustedPlayers(after)).toEqual([0]);
  });

  it("牌局已经结束后不再接收结算", () => {
    const busted = settleRound(createSession(), settlement([-200, 100, 100], "farmers", 100));
    const next = settleRound(busted, settlement([6, -3, -3], "landlord", 3));
    expect(next).toBe(busted);
    expect(next.balances).toEqual([0, 300, 300]);
    expect(next.rounds).toBe(1);
  });
});
