import { RANK_A, RANK_BIG_JOKER, RANK_COUNT, RANK_SMALL_JOKER, countRanks, rankOf } from "./cards";

/**
 * 标准三人斗地主的牌型。
 * mainRank 的含义：
 *   - 单/对/三/炸弹：该点数
 *   - 顺子/连对/飞机：连续牌段里最小的点数
 *   - 三带/四带：主牌（三张或四张）的点数
 *   - 王炸：无意义，统一取大王点数
 */
export type PatternType =
  | "single"
  | "pair"
  | "triple"
  | "triple1"
  | "triple2"
  | "straight"
  | "pairStraight"
  | "plane"
  | "plane1"
  | "plane2"
  | "four1"
  | "four2"
  | "bomb"
  | "rocket";

export interface Pattern {
  type: PatternType;
  mainRank: number;
  /** 牌的张数；用于要求跟牌张数相同。 */
  length: number;
}

export const PATTERN_LABELS: Record<PatternType, string> = {
  single: "单张",
  pair: "对子",
  triple: "三张",
  triple1: "三带一",
  triple2: "三带二",
  straight: "顺子",
  pairStraight: "连对",
  plane: "飞机",
  plane1: "飞机带单",
  plane2: "飞机带对",
  four1: "四带二",
  four2: "四带两对",
  bomb: "炸弹",
  rocket: "王炸",
};

export function isBombLike(pattern: Pattern): boolean {
  return pattern.type === "bomb" || pattern.type === "rocket";
}

function sortedRanks(cards: readonly number[]): number[] {
  return [...new Set(cards.map(rankOf))].sort((a, b) => a - b);
}

function isConsecutive(ranks: readonly number[]): boolean {
  for (let i = 1; i < ranks.length; i++) {
    if (ranks[i]! !== ranks[i - 1]! + 1) return false;
  }
  return true;
}

/**
 * 在 counts 里找一个长度为 k 的连续三张牌段，并检查剩余牌是否恰为 k 张单牌
 * （pairWings=false）或 k 对各不相同的对子（pairWings=true）。
 *
 * 约定：飞机带翅膀时，翅膀不能使用机身点数的牌（即机身每个点数恰好三张），
 * 这样解析不会出现二义性。`plane`（纯飞机）不受此限制，只看选取的牌本身。
 */
function findPlane(counts: readonly number[], k: number, pairWings: boolean): number | null {
  for (let start = 0; start + k - 1 <= RANK_A; start++) {
    let ok = true;
    for (let r = start; r < start + k; r++) {
      if (counts[r] !== 3) {
        ok = false;
        break;
      }
    }
    if (!ok) continue;

    let pairRanks = 0;
    let looseCards = 0;
    for (let r = 0; r < RANK_COUNT; r++) {
      if (r >= start && r < start + k) continue;
      const c = counts[r]!;
      if (c === 0) continue;
      if (pairWings) {
        if (c !== 2) {
          ok = false;
          break;
        }
        pairRanks++;
      } else {
        looseCards += c;
      }
    }
    if (!ok) continue;
    if (pairWings ? pairRanks === k : looseCards === k) return start;
  }
  return null;
}

/**
 * 解析一组牌的牌型；不合法返回 null。
 * cards 可以是任意花色，规则只看点数与张数。
 */
export function parsePattern(cards: readonly number[]): Pattern | null {
  const n = cards.length;
  if (n === 0) return null;
  const counts = countRanks(cards);
  const ranks = sortedRanks(cards);

  // 王炸
  if (n === 2 && counts[RANK_SMALL_JOKER] === 1 && counts[RANK_BIG_JOKER] === 1) {
    return { type: "rocket", mainRank: RANK_BIG_JOKER, length: 2 };
  }

  if (n === 1) {
    return { type: "single", mainRank: rankOf(cards[0]!), length: 1 };
  }

  if (n === 2) {
    return ranks.length === 1 ? { type: "pair", mainRank: ranks[0]!, length: 2 } : null;
  }

  if (n === 3) {
    return ranks.length === 1 ? { type: "triple", mainRank: ranks[0]!, length: 3 } : null;
  }

  if (n === 4) {
    if (ranks.length === 1) {
      return { type: "bomb", mainRank: ranks[0]!, length: 4 };
    }
    const tripleRank = ranks.find((r) => counts[r] === 3);
    return tripleRank !== undefined && ranks.length === 2
      ? { type: "triple1", mainRank: tripleRank, length: 4 }
      : null;
  }

  if (n === 5) {
    const tripleRank = ranks.find((r) => counts[r] === 3);
    if (tripleRank !== undefined && ranks.length === 2 && counts[ranks.find((r) => r !== tripleRank)!] === 2) {
      return { type: "triple2", mainRank: tripleRank, length: 5 };
    }
    if (ranks.length === 5 && ranks[4]! <= RANK_A && isConsecutive(ranks)) {
      return { type: "straight", mainRank: ranks[0]!, length: 5 };
    }
  }

  // 顺子：至少 5 张，全部不同且连续，不能含 2 与王
  if (n >= 5 && ranks.length === n && ranks[n - 1]! <= RANK_A && isConsecutive(ranks)) {
    return { type: "straight", mainRank: ranks[0]!, length: n };
  }

  // 连对：至少 3 对，连续，不能含 2 与王
  if (
    n >= 6 &&
    n % 2 === 0 &&
    ranks.length === n / 2 &&
    ranks.length >= 3 &&
    ranks[ranks.length - 1]! <= RANK_A &&
    ranks.every((r) => counts[r] === 2) &&
    isConsecutive(ranks)
  ) {
    return { type: "pairStraight", mainRank: ranks[0]!, length: n };
  }

  // 纯飞机：连续的 2 组及以上三张
  if (n % 3 === 0) {
    const k = n / 3;
    if (k >= 2 && ranks.length === k && ranks[k - 1]! <= RANK_A && isConsecutive(ranks) && ranks.every((r) => counts[r] === 3)) {
      return { type: "plane", mainRank: ranks[0]!, length: n };
    }
  }

  // 飞机带单 / 飞机带对
  if (n % 4 === 0) {
    const k = n / 4;
    if (k >= 2) {
      const start = findPlane(counts, k, false);
      if (start !== null) return { type: "plane1", mainRank: start, length: n };
    }
  }
  if (n % 5 === 0) {
    const k = n / 5;
    if (k >= 2) {
      const start = findPlane(counts, k, true);
      if (start !== null) return { type: "plane2", mainRank: start, length: n };
    }
  }

  // 四带二：四张 + 任意两张单牌（可成对）
  if (n === 6) {
    const quadRank = ranks.find((r) => counts[r] === 4);
    if (quadRank !== undefined) return { type: "four1", mainRank: quadRank, length: 6 };
  }

  // 四带两对：四张 + 两个不同点数的对子
  if (n === 8) {
    const quadRank = ranks.find((r) => counts[r] === 4);
    if (quadRank !== undefined) {
      const rest = ranks.filter((r) => r !== quadRank);
      if (rest.length === 2 && rest.every((r) => counts[r] === 2)) {
        return { type: "four2", mainRank: quadRank, length: 8 };
      }
    }
  }

  return null;
}

/**
 * candidate 能否压过 previous。previous 为 null 表示新一轮首出，任何合法牌型都可以。
 *
 * 规则：王炸 > 炸弹 > 普通牌型；炸弹之间比点数。其余必须类型相同、张数相同，
 * 比较 mainRank。不能拆炸弹牌型去压别的类型。
 */
export function beats(candidate: Pattern, previous: Pattern | null): boolean {
  if (previous === null) return true;

  if (candidate.type === "rocket") return previous.type !== "rocket";
  if (previous.type === "rocket") return false;

  if (candidate.type === "bomb") {
    return previous.type !== "bomb" || candidate.mainRank > previous.mainRank;
  }
  if (previous.type === "bomb") return false;

  return (
    candidate.type === previous.type &&
    candidate.length === previous.length &&
    candidate.mainRank > previous.mainRank
  );
}

export function patternLabel(pattern: Pattern): string {
  return PATTERN_LABELS[pattern.type];
}
