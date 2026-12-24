import { describe, expect, it } from "vitest";
import {
  type GameState,
  applyAction,
  createGame,
  getObservation,
} from "../src/core/engine";
import { countRanks, createDeck, rankOf } from "../src/core/cards";
import { generatePlays } from "../src/core/generate";
import { buildCardMemory, pairProbability } from "../src/bot/memory";
import { customPlayingState, cardsOfRanks as c } from "./helpers";

function playingState(seed = 7): GameState {
  let state = applyAction(createGame(seed, 0), { type: "bid", score: 3 });
  state = applyAction(state, { type: "double", doubled: false });
  return state;
}

function cardCount(cards: readonly number[]): number {
  return cards.length;
}

function combination2(n: number): number {
  return (n * (n - 1)) / 2;
}

describe("公共信息记牌器", () => {
  it("不读取隐藏手牌：同样的公开信息得到同样的记牌结果", () => {
    const state = playingState();
    const view = getObservation(state, 0);
    const swapped: GameState = {
      ...state,
      hands: [state.hands[0].slice(), state.hands[2].slice(), state.hands[1].slice()],
    };
    expect(getObservation(swapped, 0)).toEqual(view);
    expect(buildCardMemory(view)).toEqual(buildCardMemory(getObservation(swapped, 0)));
  });

  it("记牌器区分已出牌、其它人手牌和公开底牌", () => {
    const state = playingState();
    const landlordView = getObservation(state, 0);
    const landlordMemory = buildCardMemory(landlordView);
    const deck = countRanks(createDeck());
    const own = countRanks(landlordView.hand);
    const expectedOutstanding = deck.map((count, rank) => count - own[rank]!);
    expect(landlordMemory.outstanding).toEqual(expectedOutstanding);
    expect(landlordMemory.hidden).toEqual(expectedOutstanding);
    expect(landlordMemory.knownCardsByPlayer[0]).toEqual([]);

    const farmerView = getObservation(state, 1);
    const farmerMemory = buildCardMemory(farmerView);
    expect(farmerMemory.knownCardsByPlayer[0]!.slice().sort((a, b) => a - b)).toEqual(
      farmerView.bottom.slice().sort((a, b) => a - b),
    );
    const known = countRanks(farmerMemory.knownCardsByPlayer[0]!);
    expect(farmerMemory.hidden).toEqual(
      farmerMemory.outstanding.map((count, rank) => count - known[rank]!),
    );
  });

  it("走过的牌和公开打出的牌都被正确记录", () => {
    let state = playingState();
    const before = getObservation(state, 0);
    const play = getObservation(state, 0);
    const firstPlay = play.hand.length > 0;
    expect(firstPlay).toBe(true);
    // 直接让当前玩家打出一手最小的合法牌，再检查记牌器。
    const options = generatePlays(play.hand, null);
    const action = options.find((option) => option.cards.length === 1) ?? options[0]!;
    state = applyAction(state, { type: "play", cards: action.cards });
    const after = getObservation(state, 0);
    const memory = buildCardMemory(after);
    for (const card of action.cards) {
      expect(memory.played[rankOf(card)]).toBeGreaterThanOrEqual(1);
    }
    const expectedRemaining = countRanks(after.hand);
    expect(memory.outstanding).toEqual(
      countRanks(createDeck()).map((count, rank) => count - expectedRemaining[rank]! - memory.played[rank]!),
    );
    expect(cardCount(before.hand)).toBeGreaterThan(0);
    expect(after.hand.length).toBe(play.hand.length - action.cards.length);
  });

  it("2 张手牌的对子概率按未知牌池计算", () => {
    const state = customPlayingState({
      hands: [c(0, 0, 1, 1, 2, 2, 3, 3, 4, 4), c(5, 5), c(6, 6)],
      landlord: 0,
      currentPlayer: 0,
    });
    const view = getObservation(state, 0);
    const memory = buildCardMemory(view);
    const hidden = memory.hidden;
    const total = hidden.reduce((sum, count) => sum + count, 0);
    let pairWays = 0;
    for (const count of hidden) pairWays += combination2(count);
    const expected = pairWays / combination2(total);
    expect(pairProbability(1, memory)).toBeCloseTo(expected, 10);
  });
});
