import { describe, expect, it } from "vitest";
import { chooseBid, chooseBotAction, choosePlay } from "../src/bot/bot";
import {
  applyAction,
  createGame,
  getObservation,
  legalActions,
} from "../src/core/engine";
import { parsePattern } from "../src/core/pattern";
import { cardsOfRanks as c, customPlayingState } from "./helpers";

describe("机器人叫分", () => {
  it("只用当前最高分和手牌决定叫分，且叫分合法", () => {
    const state = applyAction(createGame(7, 0), { type: "bid", score: 1 });
    const view = getObservation(state, 1);
    const action = chooseBid(view);
    expect(action.type).toBe("bid");
    if (action.type === "bid") {
      const legal = legalActions(state).filter(
        (candidate) => candidate.type === "bid" && candidate.score === action.score,
      );
      expect(legal).toHaveLength(1);
    }
  });

  it("加倍阶段机器人会做出加倍或不加倍的选择", () => {
    const state = applyAction(createGame(7, 0), { type: "bid", score: 3 });
    expect(state.phase).toBe("doubling");
    const action = chooseBotAction(getObservation(state, 0));
    expect(action.type).toBe("double");
    if (action.type === "double") expect(typeof action.doubled).toBe("boolean");
  });
});

describe("机器人出牌", () => {
  it("不压自己队友的牌", () => {
    const lastPlay = parsePattern(c(1))!;
    const state = customPlayingState({
      hands: [c(8, 9), c(6), c(2, 7)],
      landlord: 0,
      currentPlayer: 2,
      lastPlay: { player: 1, cards: c(1), pattern: lastPlay },
      history: [{ player: 1, kind: "play", cards: c(1), pattern: lastPlay }],
    });
    expect(choosePlay(getObservation(state, 2))).toEqual({ type: "pass" });
  });

  it("能一手走完就出完", () => {
    const lastPlay = parsePattern(c(0))!;
    const state = customPlayingState({
      hands: [c(0, 0, 9), c(1), c(2, 3)],
      landlord: 0,
      currentPlayer: 1,
      lastPlay: { player: 0, cards: c(0), pattern: lastPlay },
      history: [{ player: 0, kind: "play", cards: c(0), pattern: lastPlay }],
    });
    const action = choosePlay(getObservation(state, 1));
    expect(action).toEqual({ type: "play", cards: c(1) });
  });

  it("地主只剩一张时农民会顶牌而不是直接放过", () => {
    const lastPlay = parsePattern(c(0))!;
    const state = customPlayingState({
      hands: [c(4), c(1, 9), c(2, 7)],
      landlord: 0,
      currentPlayer: 1,
      lastPlay: { player: 0, cards: c(0), pattern: lastPlay },
      history: [{ player: 0, kind: "play", cards: c(0), pattern: lastPlay }],
    });
    const action = choosePlay(getObservation(state, 1));
    expect(action.type).toBe("play");
    if (action.type === "play") {
      // 跟单牌时优先出高牌 Q
      expect(action.cards).toEqual(c(9));
    }
  });

  it("对手只剩一张时不首出能被压过的单牌", () => {
    const state = customPlayingState({
      hands: [c(4), c(8, 9), c(0, 3, 3)],
      landlord: 0,
      currentPlayer: 2,
    });
    const action = choosePlay(getObservation(state, 2));
    expect(action.type).toBe("play");
    if (action.type === "play") {
      // 手里有一对 6 时优先出对子，对手一张牌压不了
      expect(action.cards).toEqual(c(3, 3));
    }
  });
});
