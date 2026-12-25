import { describe, expect, it } from "vitest";
import { choosePlay } from "../src/bot/bot";
import { createDeck, rankOf } from "../src/core/cards";
import { applyAction, getObservation } from "../src/core/engine";
import { parsePattern } from "../src/core/pattern";
import { cardsOfRanks as c, customPlayingState } from "./helpers";

function takeRank(pool: number[], rank: number, count: number): number[] {
  const picked = pool.filter((card) => rankOf(card) === rank).slice(0, count);
  if (picked.length !== count) throw new Error(`点数 ${rank} 的牌不足 ${count} 张`);
  const removed = new Set(picked);
  for (let index = pool.length - 1; index >= 0; index--) {
    if (removed.has(pool[index]!)) pool.splice(index, 1);
  }
  return picked;
}

function singlePattern(card: number) {
  return parsePattern([card])!;
}

/** 造一个最后阶段的完整牌局：对手（地主）剩 3 张，另一个农民剩 12 张小牌。 */
function finalStage(seat: 1 | 2, mode: "2" | "A") {
  const pool = createDeck();
  const aiHand =
    mode === "2"
      ? [...takeRank(pool, 0, 1), ...takeRank(pool, 12, 3)] // 3 + 三个 2
      : [...takeRank(pool, 0, 1), ...takeRank(pool, 11, 3)]; // 3 + 三个 A
  const landlordHand =
    mode === "2"
      ? [...takeRank(pool, 2, 2), ...takeRank(pool, 12, 1)] // 5、5、2
      : [...takeRank(pool, 2, 2), ...takeRank(pool, 4, 1)]; // 5、5、7
  const teammateHand: number[] = [];
  for (const rank of [1, 3, 4, 5, 6, 7]) teammateHand.push(...takeRank(pool, rank, 2));
  const lastRank = mode === "2" ? 11 : 10; // 对手上一手出 A 或 K
  const lastCard = takeRank(pool, lastRank, 1)[0]!;
  const lastPattern = singlePattern(lastCard);
  const history: any[] = pool.map((card, index) => ({
    player: index % 3,
    kind: "play",
    cards: [card],
    pattern: singlePattern(card),
  }));
  history.push({ player: 0, kind: "play", cards: [lastCard], pattern: lastPattern });
  if (seat === 2) history.push({ player: 1, kind: "pass" });

  const hands: [number[], number[], number[]] =
    seat === 1
      ? [landlordHand, aiHand, teammateHand]
      : [landlordHand, teammateHand, aiHand];

  return customPlayingState({
    hands,
    landlord: 0,
    currentPlayer: seat,
    lastPlay: { player: 0, cards: [lastCard], pattern: lastPattern },
    history,
    passCount: seat === 2 ? 1 : 0,
  });
}

describe("最后阶段争牌权", () => {
  it("对手快出完时，会拆三个 2 用单张 2 压住，而不是 Pass", () => {
    for (const seat of [1, 2] as const) {
      const state = finalStage(seat, "2");
      const action = choosePlay(getObservation(state, seat), { search: false });
      expect(action.type).toBe("play");
      if (action.type === "play") {
        const pattern = parsePattern(action.cards)!;
        expect(pattern.type).toBe("single");
        expect(pattern.mainRank).toBe(12);
      }
    }
  });

  it("2 和大小王都出完后，三个 A 也会拆单张 A 抢回牌权", () => {
    for (const seat of [1, 2] as const) {
      const state = finalStage(seat, "A");
      const action = choosePlay(getObservation(state, seat), { search: false });
      expect(action.type).toBe("play");
      if (action.type === "play") {
        const pattern = parsePattern(action.cards)!;
        expect(pattern.type).toBe("single");
        expect(pattern.mainRank).toBe(11);
      }
    }
  });

  it("队友出 7 时，上家农民会用安全 2 封住只剩 J、2 的地主", () => {
    const lastPlay = parsePattern(c(4))!; // 下家农民出 7
    const state = customPlayingState({
      hands: [
        c(8, 12), // 地主：J、2
        c(4, 5, 6), // 下家农民：7、8、9
        c(6, 12), // 上家农民：9、2
      ],
      landlord: 0,
      currentPlayer: 2,
      lastPlay: { player: 1, cards: c(4), pattern: lastPlay },
      history: [
        { player: 1, kind: "play", cards: c(13), pattern: parsePattern(c(13))! },
        { player: 2, kind: "play", cards: c(14), pattern: parsePattern(c(14))! },
        { player: 1, kind: "play", cards: c(4), pattern: lastPlay },
      ],
    });
    for (const search of [false, true]) {
      const action = choosePlay(
        getObservation(state, 2),
        search ? {} : { search: false },
      );
      expect(action.type).toBe("play");
      if (action.type === "play") {
        const pattern = parsePattern(action.cards)!;
        expect(pattern.type).toBe("single");
        expect(pattern.mainRank).toBe(12);
      }
    }
  });

  it("抢回牌权后先出最大的对子留下最后一手，农民最终赢下牌局", () => {
    for (const mode of ["2", "A"] as const) {
      for (const seat of [1, 2] as const) {
        let state = finalStage(seat, mode);
        let action = choosePlay(getObservation(state, seat), { search: false });
        expect(action.type).toBe("play");
        state = applyAction(state, action);
        let guard = 0;
        while (state.phase !== "finished" && guard++ < 30) {
          const player = state.currentPlayer;
          action = choosePlay(getObservation(state, player), { search: false });
          state = applyAction(state, action);
        }
        expect(state.phase).toBe("finished");
        expect(state.winner).toBe("farmers");
      }
    }
  });
});
