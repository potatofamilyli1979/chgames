import { describe, expect, it } from "vitest";
import { chooseBid, chooseBotAction, choosePlay } from "../src/bot/bot";
import {
  applyAction,
  createGame,
  getObservation,
  legalActions,
} from "../src/core/engine";
import { createDeck } from "../src/core/cards";
import { parsePattern } from "../src/core/pattern";
import { mulberry32 } from "../src/core/rng";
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

  it("三家牌都多时，地主下家不会用大王顺小单牌", () => {
    const lastPlay = parsePattern(c(0))!;
    const state = customPlayingState({
      hands: [
        c(0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14),
        c(0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 14),
        c(0, 0, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9),
      ],
      landlord: 0,
      currentPlayer: 1,
      lastPlay: { player: 0, cards: c(0), pattern: lastPlay },
      history: [{ player: 0, kind: "play", cards: c(0), pattern: lastPlay }],
    });
    const action = choosePlay(getObservation(state, 1), { search: false });
    expect(action.type).toBe("play");
    if (action.type === "play") {
      const pattern = parsePattern(action.cards)!;
      expect(pattern.type).toBe("single");
      expect(pattern.mainRank).toBeLessThan(12);
    }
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

  it("农民报单时地主有多个对子，先出最小的对子保留大对控制", () => {
    const state = customPlayingState({
      hands: [
        [...c(1, 1), ...c(9, 9), ...c(12, 12)], // 对4、对Q、对2
        c(10), // 只剩一张 K
        [...c(0, 0), ...c(2, 2), ...c(4, 4), ...c(6, 6), ...c(8, 8), ...c(11, 11)],
      ],
      landlord: 0,
      currentPlayer: 0,
    });
    for (const search of [false, true]) {
      const action = choosePlay(
        getObservation(state, 0),
        search ? {} : { search: false },
      );
      expect(action.type).toBe("play");
      if (action.type === "play") {
        expect(parsePattern(action.cards)).toMatchObject({ type: "pair", mainRank: 1 });
        expect(action.cards).toEqual(c(1, 1));
      }
    }
  });

  it("对手快走完且连续出小单时，会拆 AAA/22 抢牌权", () => {
    const lastPlay = parsePattern([16])!; // 农民出 7
    const state = customPlayingState({
      hands: [
        [0, 1, 2, 4, 44, 45, 46, 48, 49], // 333、4、AAA、22
        [52, 8, 9, 12, 13], // 小王、55、66
        [20, 21, 24, 25, 28, 29, 32, 33, 36, 37], // 88、99、1010、JJ、QQ
      ],
      landlord: 0,
      currentPlayer: 0,
      lastPlay: { player: 1, cards: [16], pattern: lastPlay },
      history: [{ player: 1, kind: "play", cards: [16], pattern: lastPlay }],
    });
    for (const search of [false, true]) {
      const action = choosePlay(
        getObservation(state, 0),
        search ? {} : { search: false },
      );
      expect(action.type).toBe("play");
      if (action.type === "play") {
        const pattern = parsePattern(action.cards)!;
        expect(pattern.type).toBe("single");
        expect(pattern.mainRank).toBe(11);
      }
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

  it("队友只剩一张且就在下家时首出单牌送队友", () => {
    const state = customPlayingState({
      hands: [c(4, 5, 6, 7, 8), c(0, 3, 3), c(9)],
      landlord: 0,
      currentPlayer: 1,
    });
    const action = choosePlay(getObservation(state, 1), { search: false });
    expect(action.type).toBe("play");
    if (action.type === "play") expect(parsePattern(action.cards)?.type).toBe("single");
  });

  it("队友出 J、自己用 2 后只剩 4、7 时，宁可不管也不拆掉队友的牌权", () => {
    const lastPlay = parsePattern([33])!; // 下家农民出 J
    const state = customPlayingState({
      hands: [
        [32], // 地主：J
        [40], // 下家农民：剩 K
        [4, 16, 48], // 上家农民：4、7、2
      ],
      landlord: 0,
      currentPlayer: 2,
      lastPlay: { player: 1, cards: [33], pattern: lastPlay },
      history: [{ player: 1, kind: "play", cards: [33], pattern: lastPlay }],
    });
    for (const search of [false, true]) {
      const action = choosePlay(
        getObservation(state, 2),
        search ? {} : { search: false },
      );
      expect(action).toEqual({ type: "pass" });
    }
  });

  it("队友出小单、地主报单时，农民可以用 2 接管关键牌权", () => {
    const lastPlay = parsePattern(c(0))!;
    const state = customPlayingState({
      hands: [c(4), c(1), c(9, 12)],
      landlord: 0,
      currentPlayer: 2,
      lastPlay: { player: 1, cards: c(0), pattern: lastPlay },
      history: [{ player: 1, kind: "play", cards: c(0), pattern: lastPlay }],
    });
    const action = choosePlay(getObservation(state, 2), { search: false });
    expect(action).toEqual({ type: "play", cards: c(12) });
  });

  it("不能一手走完时不会随便把炸弹打出去", () => {
    const state = customPlayingState({
      hands: [
        c(0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4),
        c(5, 5, 6, 6, 7, 7),
        c(8, 8, 9, 9, 10, 10),
      ],
      landlord: 0,
      currentPlayer: 0,
    });
    const action = choosePlay(getObservation(state, 0), { search: false });
    expect(action.type).toBe("play");
    if (action.type === "play") {
      const pattern = parsePattern(action.cards);
      expect(pattern?.type).not.toBe("bomb");
      expect(pattern?.type).not.toBe("rocket");
      expect(pattern?.type).not.toBe("four1");
      expect(pattern?.type).not.toBe("four2");
    }
  });

  it("对手剩两张时，按推断优先封住其更可能接的牌型", () => {
    const state = customPlayingState({
      hands: [c(6, 6), c(0, 3, 3), c(1, 2, 7, 8, 9)],
      landlord: 0,
      currentPlayer: 1,
    });
    const action = choosePlay(getObservation(state, 1), { search: false });
    expect(action.type).toBe("play");
    if (action.type === "play") expect(parsePattern(action.cards)?.type).toBe("pair");
  });

  it("能一手走完时，炸弹也可以作为最后一手", () => {
    const state = customPlayingState({
      hands: [c(4, 5, 6), c(0, 0, 0, 0), c(7, 8)],
      landlord: 0,
      currentPlayer: 1,
    });
    const action = choosePlay(getObservation(state, 1), { search: false });
    expect(action).toEqual({ type: "play", cards: c(0, 0, 0, 0) });
  });

  it("队友出小牌且地主就在下家时，下家农民会顶牌", () => {
    const lastPlay = parsePattern(c(2))!;
    const state = customPlayingState({
      hands: [
        c(0, 1, 2, 3, 4, 5, 6, 7, 8, 9),
        c(0, 1, 3, 4, 5, 6, 7, 8, 9, 10, 11),
        c(6, 10, 11, 12),
      ],
      landlord: 0,
      currentPlayer: 2,
      lastPlay: { player: 1, cards: c(2), pattern: lastPlay },
      history: [{ player: 1, kind: "play", cards: c(2), pattern: lastPlay }],
    });
    const action = choosePlay(getObservation(state, 2), { search: false });
    expect(action.type).toBe("play");
    if (action.type === "play") {
      const pattern = parsePattern(action.cards)!;
      expect(pattern.type).toBe("single");
      // 不抢队友的牌，也不拿 2/王去顶；用 Q~A 这种中等偏大的牌挡住地主。
      expect(pattern.mainRank).toBeGreaterThanOrEqual(8);
      expect(pattern.mainRank).toBeLessThan(12);
    }
  });

  it("队友出小牌且自己只有小牌时，也会低水平顺牌而不是直接不要", () => {
    const lastPlay = parsePattern(c(2))!;
    const state = customPlayingState({
      hands: [
        c(0, 1, 2, 3, 4, 5, 6, 7, 8, 9),
        c(0, 1, 3, 4, 5, 6, 7, 8, 9, 10, 11),
        c(3, 4),
      ],
      landlord: 0,
      currentPlayer: 2,
      lastPlay: { player: 1, cards: c(2), pattern: lastPlay },
      history: [{ player: 1, kind: "play", cards: c(2), pattern: lastPlay }],
    });
    const action = choosePlay(getObservation(state, 2), { search: false });
    expect(action.type).toBe("play");
  });

  it("队友只剩两张时仍然让牌，不抢队友出完的机会", () => {
    const lastPlay = parsePattern(c(2))!;
    const state = customPlayingState({
      hands: [
        c(0, 1, 2, 3, 4, 5, 6, 7, 8, 9),
        c(0, 1),
        c(10, 11),
      ],
      landlord: 0,
      currentPlayer: 2,
      lastPlay: { player: 1, cards: c(2), pattern: lastPlay },
      history: [{ player: 1, kind: "play", cards: c(2), pattern: lastPlay }],
    });
    expect(choosePlay(getObservation(state, 2), { search: false })).toEqual({ type: "pass" });
  });

  it("地主报单时，队友刚出单牌也必须拆对子用最大单牌封锁", () => {
    const lastPlay = parsePattern(c(4))!;
    const state = customPlayingState({
      hands: [c(6), c(8, 9), c(1, 1, 2, 3, 7, 7, 9, 10, 10)],
      landlord: 0,
      currentPlayer: 2,
      lastPlay: { player: 1, cards: c(4), pattern: lastPlay },
      history: [{ player: 1, kind: "play", cards: c(4), pattern: lastPlay }],
    });
    const action = choosePlay(getObservation(state, 2), { search: false });
    expect(action.type).toBe("play");
    if (action.type === "play") {
      const pattern = parsePattern(action.cards)!;
      expect(pattern.type).toBe("single");
      expect(pattern.mainRank).toBe(10);
    }
  });

  it("残局地主有 2 对和低牌时先出低牌，不会先出对2", () => {
    const landlordCards = [4, 16, 48, 49]; // 4、7、2、2
    const humanCards = [32, 36]; // 只剩两张
    const otherCards = [5, 6, 7, 9, 10, 11, 12, 13, 14, 17, 18, 20];
    const special = new Set([0, 1, 2, 3, 52]); // 地主的炸弹 3333 和已打出的小王
    const hands: [number[], number[], number[]] = [landlordCards, humanCards, otherCards];
    const extras = createDeck().filter((card) => !hands.flat().includes(card) && !special.has(card));
    const single = (card: number) => parsePattern([card])!;
    const history: any[] = extras.map((card, index) => ({
      player: index % 3,
      kind: "play" as const,
      cards: [card],
      pattern: single(card),
    }));
    history.push({ player: 1, kind: "play", cards: [52], pattern: single(52) });
    history.push({ player: 0, kind: "play", cards: [0, 1, 2, 3], pattern: parsePattern([0, 1, 2, 3])! });
    history.push({ player: 2, kind: "pass" });
    history.push({ player: 1, kind: "pass" });
    const state = customPlayingState({
      hands,
      landlord: 0,
      currentPlayer: 0,
      history,
      bombCount: 1,
    });
    const action = choosePlay(getObservation(state, 0), { search: false });
    expect(action.type).toBe("play");
    if (action.type === "play") {
      const pattern = parsePattern(action.cards)!;
      expect(pattern.type).toBe("single");
      expect(pattern.mainRank).toBeLessThan(12);
    }
  });

  it("地主上家会拆三张10顶住小单，不会和队友一起不管", () => {
    const lastPlay = parsePattern(c(6))!; // 地主出 9
    const state = customPlayingState({
      hands: [
        c(0, 1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13, 14, 0, 1),
        c(11, 11, 11, 0), // 下家：三个 A 带 3，先过
        c(6, 6, 6, 7, 7, 7, 12, 12, 1, 3, 5), // 上家：三个 9、三个 10、两个 2、三张别的
      ],
      landlord: 0,
      currentPlayer: 2,
      lastPlay: { player: 0, cards: c(6), pattern: lastPlay },
      history: [
        { player: 0, kind: "play", cards: c(6), pattern: lastPlay },
        { player: 1, kind: "pass" },
      ],
      passCount: 1,
    });
    const action = choosePlay(getObservation(state, 2), { search: false });
    expect(action.type).toBe("play");
    if (action.type === "play") {
      const pattern = parsePattern(action.cards)!;
      expect(pattern.type).toBe("single");
      expect(pattern.mainRank).toBeLessThan(12);
    }
  });

  it("地主首出不会把 2/王当作单牌试探", () => {
    for (let seed = 1; seed <= 40; seed++) {
      let state = applyAction(createGame(seed, 0), { type: "bid", score: 3 });
      state = applyAction(state, { type: "double", doubled: false });
      const action = choosePlay(getObservation(state, 0), {
        search: false,
        rng: mulberry32(seed),
      });
      if (action.type !== "play") continue;
      const pattern = parsePattern(action.cards)!;
      if (pattern.type === "single") expect(pattern.mainRank).toBeLessThan(12);
    }
  });

  it("地主报单时，农民上家只剩单牌必须用最大单牌封锁", () => {
    const state = customPlayingState({
      hands: [c(8), c(3), c(2, 6, 10)],
      landlord: 0,
      currentPlayer: 2,
    });
    const action = choosePlay(getObservation(state, 2), { search: false });
    expect(action).toEqual({ type: "play", cards: c(10) });
  });
});
