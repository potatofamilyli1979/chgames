import { sortCards } from "../src/core/cards";
import {
  type GameState,
  applyAction,
  createGame,
  getObservation,
  type PlayerView,
} from "../src/core/engine";

/** 按点数造牌；同点数自动用不同花色，王必须各出现一次。 */
export function cardsOfRanks(...ranks: number[]): number[] {
  const used = new Map<number, number>();
  const cards = ranks.map((rank) => {
    if (rank === 13) return 52;
    if (rank === 14) return 53;
    const index = used.get(rank) ?? 0;
    used.set(rank, index + 1);
    if (index > 3) throw new Error(`点数 ${rank} 最多 4 张`);
    return rank * 4 + index;
  });
  return sortCards(cards);
}

export function rankKey(cards: readonly number[]): string {
  return [...cards]
    .map((card) => (card >= 52 ? card - 39 : card >> 2))
    .sort((a, b) => a - b)
    .join(",");
}

/**
 * 构造一个出牌阶段的受控局面：默认 0 号是地主、1 和 2 是农民。
 * 只用于测试规则和机器人，不用于真实对局。
 */
export function customPlayingState(overrides: {
  hands: [number[], number[], number[]];
  landlord?: number;
  currentPlayer?: number;
  highestBid?: number;
  lastPlay?: GameState["lastPlay"];
  playCounts?: [number, number, number];
  passCount?: number;
  history?: GameState["history"];
  bombCount?: number;
  rocketCount?: number;
  doubled?: boolean;
}): GameState {
  let state = createGame(20261223, 0);
  state = applyAction(state, { type: "bid", score: 3 });
  const landlord = overrides.landlord ?? 0;
  return {
    ...state,
    phase: "playing",
    hands: overrides.hands,
    landlord,
    currentPlayer: overrides.currentPlayer ?? landlord,
    highestBid: overrides.highestBid ?? 1,
    highestBidder: landlord,
    doubled: overrides.doubled ?? false,
    lastPlay: overrides.lastPlay ?? null,
    playCounts: overrides.playCounts ?? [0, 0, 0],
    passCount: overrides.passCount ?? 0,
    history: overrides.history ?? [],
    bombCount: overrides.bombCount ?? 0,
    rocketCount: overrides.rocketCount ?? 0,
    winner: null,
    settlement: null,
  };
}

export function viewOf(state: GameState, player: number): PlayerView {
  return getObservation(state, player);
}
