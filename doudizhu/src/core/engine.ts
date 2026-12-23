import { createDeck, removeCards, sortCards } from "./cards";
import { generatePlays } from "./generate";
import { type Pattern, beats, parsePattern } from "./pattern";
import { mulberry32, nextSeed, randomSeed, shuffle } from "./rng";

export type Phase = "bidding" | "doubling" | "playing" | "finished";

/** 0 = 不叫，1/2/3 = 叫分。 */
export type BidScore = 0 | 1 | 2 | 3;

export type Action =
  | { type: "bid"; score: BidScore }
  | { type: "double"; doubled: boolean }
  | { type: "play"; cards: number[] }
  | { type: "pass" };

export type Winner = "landlord" | "farmers";

export interface HistoryEntry {
  player: number;
  kind: "bid" | "double" | "play" | "pass";
  score?: BidScore;
  doubled?: boolean;
  cards?: number[];
  pattern?: Pattern;
}

export interface Settlement {
  /** 底分 = 叫分（1..3）。 */
  baseScore: number;
  /** 地主是否选择了加倍。 */
  doubled: boolean;
  bombCount: number;
  rocketCount: number;
  spring: boolean;
  antiSpring: boolean;
  /** 2 的幂：每个炸弹、王炸、春天各翻一倍。 */
  multiplier: number;
  /** 底分 × 倍数。 */
  unit: number;
  winner: Winner;
  /** 三位玩家（0 1 2）的分数增减，总和为 0。 */
  deltas: [number, number, number];
}

export interface GameState {
  /** 本局的洗牌种子（可复现）。 */
  seed: number;
  /** 因无人叫地主而重新发牌的次数。 */
  redeals: number;
  phase: Phase;
  hands: [number[], number[], number[]];
  bottom: number[];
  bidOrder: [number, number, number];
  bidIndex: number;
  bids: Array<BidScore | null>;
  highestBid: number;
  highestBidder: number | null;
  landlord: number | null;
  /** 加倍阶段由地主选择；尚未决定时为 null。 */
  doubled: boolean | null;
  currentPlayer: number;
  lastPlay: { player: number; cards: number[]; pattern: Pattern } | null;
  passCount: number;
  playCounts: [number, number, number];
  bombCount: number;
  rocketCount: number;
  winner: Winner | null;
  settlement: Settlement | null;
  history: HistoryEntry[];
}

export interface PlayerView {
  player: number;
  phase: Phase;
  hand: number[];
  handCounts: [number, number, number];
  bids: Array<BidScore | null>;
  bidOrder: [number, number, number];
  bidIndex: number;
  highestBid: number;
  highestBidder: number | null;
  landlord: number | null;
  doubled: boolean | null;
  currentPlayer: number;
  /** 叫分阶段为空数组；底牌公开后才有值。 */
  bottom: number[];
  bottomRevealed: boolean;
  lastPlay: { player: number; cards: number[]; pattern: Pattern } | null;
  passCount: number;
  history: HistoryEntry[];
  playCounts: [number, number, number];
  winner: Winner | null;
  settlement: Settlement | null;
  redeals: number;
}

export const PLAYER_COUNT = 3;

function nextPlayer(player: number): number {
  return (player + 1) % PLAYER_COUNT;
}

function deal(seed: number, redeals: number, firstBidder?: number): GameState {
  const rng = mulberry32(seed);
  const deck = shuffle(createDeck(), rng);
  const hands: [number[], number[], number[]] = [
    sortCards(deck.slice(0, 17)),
    sortCards(deck.slice(17, 34)),
    sortCards(deck.slice(34, 51)),
  ];
  const bottom = sortCards(deck.slice(51, 54));
  const starter = firstBidder ?? Math.floor(rng() * PLAYER_COUNT);
  const bidOrder: [number, number, number] = [
    starter,
    (starter + 1) % PLAYER_COUNT,
    (starter + 2) % PLAYER_COUNT,
  ];

  return {
    seed,
    redeals,
    phase: "bidding",
    hands,
    bottom,
    bidOrder,
    bidIndex: 0,
    bids: [null, null, null],
    highestBid: 0,
    highestBidder: null,
    landlord: null,
    doubled: null,
    currentPlayer: starter,
    lastPlay: null,
    passCount: 0,
    playCounts: [0, 0, 0],
    bombCount: 0,
    rocketCount: 0,
    winner: null,
    settlement: null,
    history: [],
  };
}

/**
 * 新开一局。seed 固定时牌局完全可复现；firstBidder 只用于测试。
 */
export function createGame(seed: number = randomSeed(), firstBidder?: number): GameState {
  return deal(seed >>> 0, 0, firstBidder);
}

function currentBidder(state: GameState): number {
  return state.bidOrder[state.bidIndex]!;
}

function cloneState(state: GameState): GameState {
  return {
    ...state,
    hands: [state.hands[0].slice(), state.hands[1].slice(), state.hands[2].slice()],
    bottom: state.bottom.slice(),
    bidOrder: [...state.bidOrder] as [number, number, number],
    bids: state.bids.slice(),
    playCounts: [...state.playCounts] as [number, number, number],
    history: state.history.map((entry) => ({
      ...entry,
      cards: entry.cards?.slice(),
    })),
    lastPlay: state.lastPlay
      ? {
          ...state.lastPlay,
          cards: state.lastPlay.cards.slice(),
          pattern: { ...state.lastPlay.pattern },
        }
      : null,
    settlement: state.settlement
      ? { ...state.settlement, deltas: [...state.settlement.deltas] as [number, number, number] }
      : null,
  };
}

export function getRole(state: GameState, player: number): "landlord" | "farmer" | null {
  if (state.landlord === null) return null;
  return state.landlord === player ? "landlord" : "farmer";
}

export function landlordOf(state: GameState): number | null {
  return state.landlord;
}

/** 叫分结束：地主拿到底牌，进入是否加倍的阶段。 */
function beginDoubling(state: GameState, landlord: number): GameState {
  const next = cloneState(state);
  next.landlord = landlord;
  next.hands[landlord] = sortCards([...next.hands[landlord], ...next.bottom]);
  next.phase = "doubling";
  next.currentPlayer = landlord;
  next.lastPlay = null;
  next.passCount = 0;
  next.doubled = null;
  return next;
}

/** 地主做出是否加倍的选择后开始出牌。 */
function beginPlaying(state: GameState): GameState {
  const next = cloneState(state);
  if (next.landlord === null) throw new Error("尚未确定地主");
  next.phase = "playing";
  next.currentPlayer = next.landlord;
  next.lastPlay = null;
  next.passCount = 0;
  return next;
}

function finishGame(state: GameState, emptyingPlayer: number): GameState {
  const landlord = state.landlord;
  if (landlord === null) throw new Error("尚未确定地主");
  const winner: Winner = emptyingPlayer === landlord ? "landlord" : "farmers";
  const farmersPlayed = state.playCounts.reduce(
    (sum, count, player) => (player === landlord ? sum : sum + count),
    0,
  );
  const spring = winner === "landlord" && farmersPlayed === 0;
  const antiSpring = winner === "farmers" && state.playCounts[landlord] === 1;

  const baseScore = state.highestBid;
  const doubled = state.doubled === true;
  const multiplier =
    2 ** (state.bombCount + state.rocketCount + (spring || antiSpring ? 1 : 0)) *
    (doubled ? 2 : 1);
  const unit = baseScore * multiplier;
  const deltas: [number, number, number] = [0, 0, 0];
  for (let player = 0; player < PLAYER_COUNT; player++) {
    if (player === landlord) {
      deltas[player] = winner === "landlord" ? 2 * unit : -2 * unit;
    } else {
      deltas[player] = winner === "landlord" ? -unit : unit;
    }
  }

  const next = cloneState(state);
  next.phase = "finished";
  next.winner = winner;
  next.settlement = {
    baseScore,
    doubled,
    bombCount: state.bombCount,
    rocketCount: state.rocketCount,
    spring,
    antiSpring,
    multiplier,
    unit,
    winner,
    deltas,
  };
  return next;
}

/** 当前玩家可以执行的全部动作。 */
export function legalActions(state: GameState): Action[] {
  if (state.phase === "finished") return [];

  if (state.phase === "bidding") {
    const actions: Action[] = [{ type: "bid", score: 0 }];
    for (let score = state.highestBid + 1; score <= 3; score++) {
      actions.push({ type: "bid", score: score as BidScore });
    }
    return actions;
  }

  if (state.phase === "doubling") {
    return [
      { type: "double", doubled: true },
      { type: "double", doubled: false },
    ];
  }

  const hand = state.hands[state.currentPlayer]!;
  const previous = state.lastPlay?.pattern ?? null;
  const plays: Action[] = generatePlays(hand, previous).map((option) => ({
    type: "play" as const,
    cards: option.cards,
  }));
  if (previous !== null) plays.push({ type: "pass" });
  return plays;
}

/**
 * 执行当前玩家的一个动作，返回新状态。非法动作会抛出带中文说明的 Error。
 */
export function applyAction(state: GameState, action: Action): GameState {
  if (state.phase === "finished") throw new Error("对局已经结束");

  if (state.phase === "bidding") {
    if (action.type !== "bid") throw new Error("叫分阶段只能叫分或放弃");
    const player = currentBidder(state);
    if (player !== state.currentPlayer) throw new Error("还没有轮到该玩家叫分");
    if (!Number.isInteger(action.score) || action.score < 0 || action.score > 3) {
      throw new Error("叫分不合法");
    }
    if (action.score !== 0 && action.score <= state.highestBid) {
      throw new Error(`叫分必须高于当前的 ${state.highestBid} 分`);
    }

    const next = cloneState(state);
    next.bids[player] = action.score;
    next.history.push({ player, kind: "bid", score: action.score });
    if (action.score > 0) {
      next.highestBid = action.score;
      next.highestBidder = player;
    }

    if (action.score === 3) return beginDoubling(next, player);

    next.bidIndex++;
    if (next.bidIndex >= PLAYER_COUNT) {
      if (next.highestBidder === null) {
        // 三家都不叫，重新发牌
        return deal(nextSeed(next.seed), next.redeals + 1);
      }
      return beginDoubling(next, next.highestBidder);
    }
    next.currentPlayer = next.bidOrder[next.bidIndex]!;
    return next;
  }

  if (state.phase === "doubling") {
    if (action.type !== "double") throw new Error("加倍阶段只能选择加倍或不加倍");
    if (state.landlord === null || state.currentPlayer !== state.landlord) {
      throw new Error("只有地主可以决定是否加倍");
    }
    if (typeof action.doubled !== "boolean") throw new Error("加倍选项不合法");
    const next = cloneState(state);
    next.doubled = action.doubled;
    next.history.push({ player: state.currentPlayer, kind: "double", doubled: action.doubled });
    return beginPlaying(next);
  }

  // 出牌阶段
  const player = state.currentPlayer;
  if (action.type === "bid") throw new Error("出牌阶段不能叫分");
  if (action.type === "double") throw new Error("出牌阶段不能加倍");

  if (action.type === "pass") {
    if (state.lastPlay === null) throw new Error("新一轮首出不能不出");
    const next = cloneState(state);
    next.history.push({ player, kind: "pass" });
    next.passCount++;
    if (next.passCount >= 2 && next.lastPlay) {
      // 两家连续不出：上一手的人重新首出
      next.currentPlayer = next.lastPlay.player;
      next.lastPlay = null;
      next.passCount = 0;
    } else {
      next.currentPlayer = nextPlayer(player);
    }
    return next;
  }

  // action.type === "play"
  if (!Array.isArray(action.cards) || action.cards.length === 0) throw new Error("请选择要出的牌");
  if (new Set(action.cards).size !== action.cards.length) throw new Error("不能重复选择同一张牌");
  const hand = state.hands[player]!;
  const handSet = new Set(hand);
  for (const card of action.cards) {
    if (!handSet.has(card)) throw new Error("你不能出自己没有的牌");
  }
  const cards = sortCards(action.cards);
  const pattern = parsePattern(cards);
  if (!pattern) throw new Error("这手牌不符合任何合法牌型");
  if (state.lastPlay && !beats(pattern, state.lastPlay.pattern)) {
    throw new Error("这手牌压不过上一手");
  }

  const next = cloneState(state);
  next.hands[player] = removeCards(hand, cards);
  next.playCounts[player]++;
  if (pattern.type === "bomb") next.bombCount++;
  if (pattern.type === "rocket") next.rocketCount++;
  next.lastPlay = { player, cards, pattern };
  next.passCount = 0;
  next.history.push({ player, kind: "play", cards, pattern });

  if (next.hands[player].length === 0) {
    return finishGame(next, player);
  }
  next.currentPlayer = nextPlayer(player);
  return next;
}

/**
 * 某个玩家能看到的局面。机器人只能通过这个接口拿信息，
 * 不包含其他玩家的手牌，也不会在叫分阶段泄露底牌。
 */
export function getObservation(state: GameState, player: number): PlayerView {
  return {
    player,
    phase: state.phase,
    hand: state.hands[player]!.slice(),
    handCounts: [state.hands[0].length, state.hands[1].length, state.hands[2].length],
    bids: state.bids.slice(),
    bidOrder: [...state.bidOrder] as [number, number, number],
    bidIndex: state.bidIndex,
    highestBid: state.highestBid,
    highestBidder: state.highestBidder,
    landlord: state.landlord,
    doubled: state.doubled,
    currentPlayer: state.currentPlayer,
    bottom: state.phase === "bidding" ? [] : state.bottom.slice(),
    bottomRevealed: state.phase !== "bidding",
    lastPlay: state.lastPlay
      ? {
          player: state.lastPlay.player,
          cards: state.lastPlay.cards.slice(),
          pattern: { ...state.lastPlay.pattern },
        }
      : null,
    passCount: state.passCount,
    history: state.history.map((entry) => ({
      ...entry,
      cards: entry.cards?.slice(),
    })),
    playCounts: [...state.playCounts] as [number, number, number],
    winner: state.winner,
    settlement: state.settlement
      ? { ...state.settlement, deltas: [...state.settlement.deltas] as [number, number, number] }
      : null,
    redeals: state.redeals,
  };
}
