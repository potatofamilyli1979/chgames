import { RANK_COUNT, createDeck, countRanks, rankOf } from "../core/cards";
import type { PlayerView } from "../core/engine";
import type { PatternType } from "../core/pattern";

/**
 * 记牌器只保存「自己看到的」信息：
 * - 自己的手牌；
 * - 历史上已经公开打出的牌；
 * - 叫地主后公开的三张底牌；
 * - 每家的剩牌数、已出牌次数和过牌记录。
 *
 * 不包含任何对手的隐藏手牌。所有推断都只能基于这里的公开计数。
 */
export interface CardMemory {
  /** 已公开打出的牌，按点数计数。 */
  played: number[];
  /** 每个玩家已经打出的牌，按点数计数。 */
  playedByPlayer: number[][];
  /** 每名玩家当前手牌张数。 */
  handCounts: [number, number, number];
  /**
   * 还没被打出、且不在自己手里的牌（队友 + 对手）。
   * 注意：公开底牌中尚未打出的牌仍在这里，因为它们确实还在某个人的手里。
   */
  outstanding: number[];
  /** 自己未知的暗牌计数；公开底牌中确定仍在别人手里的牌已扣除。 */
  hidden: number[];
  /** 每名玩家被公开确认仍在手里的牌（目前只有地主尚未打出的底牌）。 */
  knownCardsByPlayer: number[][];
  /** 已公开的底牌 ID；叫分阶段为空。 */
  bottomCards: number[];
  /** 三张底牌是否已经公开。 */
  bottomRevealed: boolean;
  /**
   * 对某个牌型过牌的次数。它是弱信号：玩家也可能只是战略让牌，
   * 不能据此断定其没有该牌型，只用于推断时的边际修正。
   */
  passesByPattern: Array<Partial<Record<PatternType, number>>>;
  /** 当前牌桌信息，供角色/残局策略直接读取。 */
  lastPlay: PlayerView["lastPlay"];
  lastPlayer: number | null;
  currentPlayer: number;
  passCount: number;
  landlord: number | null;
  player: number;
  /** 已经公开出现过的具体牌 ID（含底牌），用于无放回采样。 */
  publicCards: Set<number>;
}

function subtract(counts: readonly number[], removed: readonly number[]): number[] {
  const result = counts.slice();
  for (let rank = 0; rank < RANK_COUNT; rank++) result[rank] = result[rank]! - removed[rank]!;
  return result;
}

function addCardToCounts(counts: number[], card: number): void {
  counts[rankOf(card)]! += 1;
}

/** 从 PlayerView 建记牌器。 */
export function buildCardMemory(view: PlayerView): CardMemory {
  const deck = countRanks(createDeck());
  const played = new Array<number>(RANK_COUNT).fill(0);
  const playedByPlayer = Array.from({ length: 3 }, () => new Array<number>(RANK_COUNT).fill(0));
  const passesByPattern: CardMemory["passesByPattern"] = [{}, {}, {}];
  const publicCards = new Set<number>(view.hand);
  const bottomCards = view.bottomRevealed ? view.bottom.slice() : [];

  let currentPattern: PatternType | null = null;
  let passesSincePlay = 0;
  for (const entry of view.history) {
    if (entry.kind === "play" && entry.cards && entry.pattern) {
      for (const card of entry.cards) {
        publicCards.add(card);
        played[rankOf(card)]! += 1;
        playedByPlayer[entry.player]![rankOf(card)]! += 1;
      }
      currentPattern = entry.pattern.type;
      passesSincePlay = 0;
    } else if (entry.kind === "pass" && currentPattern) {
      passesByPattern[entry.player]![currentPattern] =
        (passesByPattern[entry.player]![currentPattern] ?? 0) + 1;
      passesSincePlay++;
      if (passesSincePlay >= 3) {
        currentPattern = null;
        passesSincePlay = 0;
      }
    }
  }

  // 公开底牌是已知牌；但已经打出的底牌不能被重复扣除。
  for (const card of bottomCards) publicCards.add(card);

  const outstanding = subtract(subtract(deck, countRanks(view.hand)), played);
  const ownCards = new Set(view.hand);
  const playedCards = new Set<number>();
  for (const entry of view.history) {
    if (entry.kind === "play" && entry.cards) for (const card of entry.cards) playedCards.add(card);
  }

  const knownCardsByPlayer = Array.from({ length: 3 }, () => [] as number[]);
  if (view.bottomRevealed && view.landlord !== null && view.landlord !== view.player) {
    for (const card of view.bottom) {
      if (ownCards.has(card) || playedCards.has(card)) continue;
      knownCardsByPlayer[view.landlord]!.push(card);
    }
  }
  const knownRemoved = new Array<number>(RANK_COUNT).fill(0);
  for (const cards of knownCardsByPlayer) for (const card of cards) addCardToCounts(knownRemoved, card);
  const hidden = subtract(outstanding, knownRemoved);

  return {
    played,
    playedByPlayer,
    handCounts: [...view.handCounts] as [number, number, number],
    outstanding,
    hidden,
    knownCardsByPlayer,
    bottomCards,
    bottomRevealed: view.bottomRevealed,
    passesByPattern,
    lastPlay: view.lastPlay
      ? {
          player: view.lastPlay.player,
          cards: view.lastPlay.cards.slice(),
          pattern: { ...view.lastPlay.pattern },
        }
      : null,
    lastPlayer: view.lastPlay?.player ?? null,
    currentPlayer: view.currentPlayer,
    passCount: view.passCount,
    landlord: view.landlord,
    player: view.player,
    publicCards,
  };
}

export function totalCards(counts: readonly number[]): number {
  return counts.reduce((sum, count) => sum + count, 0);
}

function combinations2(n: number): number {
  return (n * (n - 1)) / 2;
}

/**
 * 某名对手只剩 2 张牌时，推断其为一对的概率。
 *
 * 这是基于公开底牌和未知牌池的无放回概率，不使用对手隐藏手牌。
 * 只计算剩余 2 张的情况；其他手牌数返回 0，由上层改用别的规则。
 */
export function pairProbability(player: number, memory: CardMemory): number {
  const count = memory.handCounts[player] ?? 0;
  if (count !== 2) return 0;
  const known = memory.knownCardsByPlayer[player] ?? [];
  const need = 2 - known.length;
  if (need < 0) return 0;
  if (need === 0) {
    return known.length === 2 && rankOf(known[0]!) === rankOf(known[1]!) ? 1 : 0;
  }

  const hidden = memory.hidden;
  const hiddenTotal = totalCards(hidden);
  if (hiddenTotal < need) return 0;
  if (need === 1) {
    const rank = rankOf(known[0]!);
    return hidden[rank]! / hiddenTotal;
  }
  let pairWays = 0;
  for (let rank = 0; rank < RANK_COUNT; rank++) pairWays += combinations2(hidden[rank]!);
  return Math.min(1, pairWays / combinations2(hiddenTotal));
}

/** 未知牌池里，比指定点数更大的牌数。用于估算对手接牌威胁。 */
export function countHigherCards(counts: readonly number[], rank: number): number {
  let total = 0;
  for (let r = rank + 1; r < RANK_COUNT; r++) total += counts[r]!;
  return total;
}
