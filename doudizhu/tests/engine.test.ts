import { describe, expect, it } from "vitest";
import { createDeck } from "../src/core/cards";
import {
  type GameState,
  applyAction,
  createGame,
  getObservation,
  legalActions,
} from "../src/core/engine";
import { parsePattern } from "../src/core/pattern";
import { cardsOfRanks as c, customPlayingState } from "./helpers";

function bid3Stage(seed = 7): GameState {
  return applyAction(createGame(seed, 0), { type: "bid", score: 3 });
}

function bid3Game(seed = 7, doubled = false): GameState {
  return applyAction(bid3Stage(seed), { type: "double", doubled });
}

describe("发牌与叫分", () => {
  it("一副 54 张牌被完整且不重复地发完", () => {
    const state = createGame(123, 0);
    const all = [...state.hands[0], ...state.hands[1], ...state.hands[2], ...state.bottom];
    expect(state.hands.map((hand) => hand.length)).toEqual([17, 17, 17]);
    expect(state.bottom).toHaveLength(3);
    expect(new Set(all).size).toBe(54);
    expect([...all].sort((a, b) => a - b)).toEqual(createDeck());
    expect(state.phase).toBe("bidding");
    expect(state.currentPlayer).toBe(0);
    expect(state.bidOrder).toEqual([0, 1, 2]);
    expect(state.bids).toEqual([null, null, null]);
  });

  it("同一个种子发牌完全一致", () => {
    const a = createGame(999, 0);
    const b = createGame(999, 0);
    expect(a.hands).toEqual(b.hands);
    expect(a.bottom).toEqual(b.bottom);
  });

  it("叫 3 分立即成为地主，拿到底牌并进入加倍阶段", () => {
    const before = createGame(7, 0);
    const state = applyAction(before, { type: "bid", score: 3 });
    expect(state.phase).toBe("doubling");
    expect(state.landlord).toBe(0);
    expect(state.doubled).toBeNull();
    expect(state.currentPlayer).toBe(0);
    expect(state.hands[0]).toHaveLength(20);
    expect(state.highestBid).toBe(3);
    for (const card of state.bottom) expect(state.hands[0]).toContain(card);
    expect(state.bids).toEqual([3, null, null]);
  });

  it("最高叫分者成为地主", () => {
    let state = createGame(7, 0);
    state = applyAction(state, { type: "bid", score: 1 });
    state = applyAction(state, { type: "bid", score: 2 });
    state = applyAction(state, { type: "bid", score: 0 });
    expect(state.landlord).toBe(1);
    expect(state.highestBid).toBe(2);
    expect(state.hands[1]).toHaveLength(20);
    expect(state.phase).toBe("doubling");
    expect(state.currentPlayer).toBe(1);
  });

  it("地主选择加倍或是不加倍后，进入出牌阶段", () => {
    const stage = bid3Stage();
    expect(legalActions(stage)).toEqual([
      { type: "double", doubled: true },
      { type: "double", doubled: false },
    ]);
    expect(() => applyAction(stage, { type: "pass" })).toThrow("加倍阶段");

    const noDouble = applyAction(stage, { type: "double", doubled: false });
    expect(noDouble.phase).toBe("playing");
    expect(noDouble.doubled).toBe(false);
    expect(noDouble.currentPlayer).toBe(0);
    expect(noDouble.history.at(-1)).toEqual({ player: 0, kind: "double", doubled: false });

    const doubled = applyAction(stage, { type: "double", doubled: true });
    expect(doubled.phase).toBe("playing");
    expect(doubled.doubled).toBe(true);
    expect(doubled.history.at(-1)).toEqual({ player: 0, kind: "double", doubled: true });
  });

  it("叫分只能比当前最高分高，或者放弃", () => {
    let state = createGame(7, 0);
    state = applyAction(state, { type: "bid", score: 2 });
    const actions = legalActions(state);
    expect(actions).toEqual([
      { type: "bid", score: 0 },
      { type: "bid", score: 3 },
    ]);
    expect(() => applyAction(state, { type: "bid", score: 2 })).toThrow();
    expect(() => applyAction(state, { type: "bid", score: 1 })).toThrow();
  });

  it("三家都不叫会重新发牌", () => {
    let state = createGame(7, 0);
    const oldSeed = state.seed;
    state = applyAction(state, { type: "bid", score: 0 });
    state = applyAction(state, { type: "bid", score: 0 });
    state = applyAction(state, { type: "bid", score: 0 });
    expect(state.phase).toBe("bidding");
    expect(state.redeals).toBe(1);
    expect(state.seed).not.toBe(oldSeed);
    expect(state.hands.map((hand) => hand.length)).toEqual([17, 17, 17]);
    expect(state.landlord).toBeNull();
  });

  it("叫分阶段不泄露底牌", () => {
    const state = createGame(7, 0);
    const view = getObservation(state, 1);
    expect(view.bottom).toEqual([]);
    expect(view.bottomRevealed).toBe(false);
    expect(view.hand).toEqual(state.hands[1]);
    expect("hands" in view).toBe(false);
    expect(view.handCounts).toEqual([17, 17, 17]);
  });

  it("地主确定后底牌公开", () => {
    const state = bid3Game();
    const view = getObservation(state, 1);
    expect(view.bottom).toEqual(state.bottom);
    expect(view.bottomRevealed).toBe(true);
    expect(view.landlord).toBe(0);
  });
});

describe("出牌流程", () => {
  it("首出不能不出", () => {
    const state = bid3Game();
    expect(() => applyAction(state, { type: "pass" })).toThrow("首出");
  });

  it("出牌必须来自自己的手牌且牌型合法", () => {
    const state = bid3Game();
    const opponentCard = state.hands[1][0]!;
    expect(() => applyAction(state, { type: "play", cards: [opponentCard] })).toThrow("自己没有的牌");

    const hand = state.hands[0];
    const first = hand[0]!;
    const last = hand[hand.length - 1]!;
    if (first >> 2 !== last >> 2) {
      expect(() => applyAction(state, { type: "play", cards: [first, last] })).toThrow("合法牌型");
    }
  });

  it("出牌后切换下家，两家不出后由上一手玩家重新首出", () => {
    let state = customPlayingState({
      hands: [c(0, 6), c(1, 7), c(2, 8)],
    });
    state = applyAction(state, { type: "play", cards: c(0) });
    expect(state.currentPlayer).toBe(1);
    expect(state.lastPlay?.player).toBe(0);
    state = applyAction(state, { type: "pass" });
    expect(state.currentPlayer).toBe(2);
    expect(state.passCount).toBe(1);
    state = applyAction(state, { type: "pass" });
    expect(state.currentPlayer).toBe(0);
    expect(state.lastPlay).toBeNull();
    expect(state.passCount).toBe(0);
    expect(legalActions(state).some((action) => action.type === "pass")).toBe(false);
  });

  it("跟牌必须压过上一手", () => {
    const previous = parsePattern(c(2))!; // 单张 5
    const state = customPlayingState({
      hands: [c(9), c(1), c(8)],
      currentPlayer: 1,
      lastPlay: { player: 0, cards: c(2), pattern: previous },
    });
    expect(() => applyAction(state, { type: "play", cards: c(1) })).toThrow("压不过");
    expect(() => applyAction(state, { type: "pass" })).not.toThrow();
  });

  it("出牌记录与剩余手牌同步更新", () => {
    let state = customPlayingState({ hands: [c(0, 6), c(1, 7), c(2, 8)] });
    state = applyAction(state, { type: "play", cards: c(6) });
    expect(state.hands[0]).toEqual(c(0));
    expect(state.lastPlay).toEqual({
      player: 0,
      cards: c(6),
      pattern: { type: "single", mainRank: 6, length: 1 },
    });
    expect(state.history).toHaveLength(1);
    expect(state.history[0]?.pattern?.mainRank).toBe(6);
  });
});

describe("结算", () => {
  it("炸弹与春天各翻一倍", () => {
    let state = customPlayingState({
      hands: [c(0, 0, 0, 0, 1), c(2, 3), c(4, 5)],
      highestBid: 1,
    });
    state = applyAction(state, { type: "play", cards: c(0, 0, 0, 0) });
    expect(state.bombCount).toBe(1);
    expect(state.currentPlayer).toBe(1);
    state = applyAction(state, { type: "pass" });
    state = applyAction(state, { type: "pass" });
    expect(state.currentPlayer).toBe(0);
    state = applyAction(state, { type: "play", cards: c(1) });

    expect(state.phase).toBe("finished");
    expect(state.winner).toBe("landlord");
    expect(state.settlement).toMatchObject({
      baseScore: 1,
      doubled: false,
      bombCount: 1,
      rocketCount: 0,
      spring: true,
      antiSpring: false,
      multiplier: 4,
      unit: 4,
      winner: "landlord",
      deltas: [8, -4, -4],
    });
    expect(state.settlement!.deltas.reduce((a, b) => a + b, 0)).toBe(0);
  });

  it("地主加倍后结算倍数再翻一倍", () => {
    let state = customPlayingState({
      hands: [c(0), c(1, 2), c(3, 4)],
      highestBid: 1,
      doubled: true,
    });
    state = applyAction(state, { type: "play", cards: c(0) });
    expect(state.phase).toBe("finished");
    expect(state.settlement).toMatchObject({
      baseScore: 1,
      doubled: true,
      spring: true,
      multiplier: 4,
      unit: 4,
      deltas: [8, -4, -4],
    });
  });

  it("王炸也翻倍", () => {
    let state = customPlayingState({
      hands: [c(13, 14, 0), c(2, 3), c(4, 5)],
      highestBid: 1,
    });
    state = applyAction(state, { type: "play", cards: c(13, 14) });
    expect(state.rocketCount).toBe(1);
    state = applyAction(state, { type: "pass" });
    state = applyAction(state, { type: "pass" });
    state = applyAction(state, { type: "play", cards: c(0) });
    expect(state.phase).toBe("finished");
    expect(state.settlement).toMatchObject({
      rocketCount: 1,
      spring: true,
      multiplier: 4,
      deltas: [8, -4, -4],
    });
  });

  it("反春：农民赢且地主只出过一手", () => {
    let state = customPlayingState({
      hands: [c(0, 6), c(1), c(2)],
      highestBid: 2,
    });
    state = applyAction(state, { type: "play", cards: c(0) });
    expect(state.playCounts[0]).toBe(1);
    state = applyAction(state, { type: "play", cards: c(1) });
    expect(state.phase).toBe("finished");
    expect(state.winner).toBe("farmers");
    expect(state.settlement).toMatchObject({
      baseScore: 2,
      spring: false,
      antiSpring: true,
      multiplier: 2,
      unit: 4,
      deltas: [-8, 4, 4],
    });
  });

  it("普通地主胜利不触发春天", () => {
    let state = customPlayingState({
      hands: [c(0, 14), c(2, 9), c(4, 10)],
      highestBid: 1,
    });
    state = applyAction(state, { type: "play", cards: c(0) });
    state = applyAction(state, { type: "play", cards: c(2) });
    state = applyAction(state, { type: "play", cards: c(4) });
    state = applyAction(state, { type: "play", cards: c(14) });
    expect(state.phase).toBe("finished");
    expect(state.winner).toBe("landlord");
    expect(state.settlement).toMatchObject({
      spring: false,
      antiSpring: false,
      multiplier: 1,
      unit: 1,
      deltas: [2, -1, -1],
    });
  });

  it("结束后不能再行动", () => {
    let state = customPlayingState({
      hands: [c(0), c(1, 2), c(3, 4)],
      highestBid: 1,
    });
    state = applyAction(state, { type: "play", cards: c(0) });
    expect(state.phase).toBe("finished");
    expect(legalActions(state)).toEqual([]);
    expect(() => applyAction(state, { type: "pass" })).toThrow("结束");
  });
});
