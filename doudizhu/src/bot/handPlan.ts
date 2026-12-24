import { RANK_COUNT, countRanks, rankOf } from "../core/cards";
import { generatePlays } from "../core/generate";
import type { PatternType } from "../core/pattern";

/** 一种“拆出的手牌组”的计数形式；花色不影响最少手数。 */
export interface PlanGroup {
  type: PatternType;
  mainRank: number;
  length: number;
  /** 每个点数使用几张，长度 15。 */
  counts: number[];
}

export interface HandPlan {
  turns: number;
  groups: PlanGroup[];
}

function sum(counts: readonly number[]): number {
  return counts.reduce((total, count) => total + count, 0);
}

function cardsForCounts(counts: readonly number[]): number[] {
  const cards: number[] = [];
  for (let rank = 0; rank < 13; rank++) {
    for (let suit = 0; suit < counts[rank]!; suit++) cards.push(rank * 4 + suit);
  }
  if (counts[13]! > 0) cards.push(52);
  if (counts[14]! > 0) cards.push(53);
  return cards;
}

function nextCounts(counts: readonly number[], used: readonly number[]): number[] {
  const result = counts.slice();
  for (let rank = 0; rank < RANK_COUNT; rank++) result[rank] = result[rank]! - used[rank]!;
  return result;
}

function keyOf(counts: readonly number[]): string {
  return counts.join(",");
}

export class HandPlanBudgetError extends Error {
  constructor() {
    super("hand-plan search budget exceeded");
    this.name = "HandPlanBudgetError";
  }
}

/**
 * 牌型分组求解器。
 *
 * 每次选取当前剩余牌中点数最小的那张牌，枚举所有“包含这张牌”的合法组，
 * 再对剩余牌递归。因为任何完整分组都必然有一个组包含这张牌，所以不会漏掉
 * 最优解；同一局面用缓存复用。默认最多探索 20000 个局面，避免极端牌型拖慢界面。
 */
export class HandPlanSolver {
  private readonly maxStates: number;
  private readonly memo = new Map<string, number>();
  private readonly choices = new Map<string, PlanGroup>();
  private universe: PlanGroup[] | null = null;
  private states = 0;

  constructor(options: { maxStates?: number } = {}) {
    this.maxStates = options.maxStates ?? 20_000;
  }

  /**
   * 预先枚举当前完整手牌的全部合法组。之后所有 solved 状态都必须是这副牌的
   * 子集；任何子集的合法组都必然在完整牌中合法，因此可以用同一组模板剪枝。
   * 不调用 prime 时求解器仍可在任意手牌之间复用。
   */
  prime(inputCounts: readonly number[]): void {
    if (this.universe !== null) return;
    const seen = new Set<string>();
    const groups: PlanGroup[] = [];
    for (const option of generatePlays(cardsForCounts(inputCounts), null)) {
      const used = countRanks(option.cards);
      const key = used.join(",");
      if (seen.has(key)) continue;
      seen.add(key);
      groups.push({
        type: option.pattern.type,
        mainRank: option.pattern.mainRank,
        length: option.pattern.length,
        counts: used,
      });
    }
    this.universe = groups.sort(
      (a, b) =>
        b.counts.reduce((sum, count) => sum + count, 0) -
          a.counts.reduce((sum, count) => sum + count, 0) ||
        a.mainRank - b.mainRank,
    );
  }

  /** 返回剩余手牌的最少手数。 */
  turns(inputCounts: readonly number[]): number {
    return this.solve(inputCounts);
  }

  /** 返回一组达到最少手数的具体拆牌方案。 */
  plan(inputCounts: readonly number[]): HandPlan {
    const turns = this.solve(inputCounts);
    const groups: PlanGroup[] = [];
    let current = inputCounts.slice();
    while (sum(current) > 0) {
      const choice = this.choices.get(keyOf(current));
      if (!choice) {
        throw new HandPlanBudgetError();
      }
      groups.push(choice);
      current = nextCounts(current, choice.counts);
    }
    return { turns, groups };
  }

  private solve(inputCounts: readonly number[]): number {
    const counts = inputCounts.slice();
    const key = keyOf(counts);
    const cached = this.memo.get(key);
    if (cached !== undefined) return cached;
    if (sum(counts) === 0) {
      this.memo.set(key, 0);
      return 0;
    }
    if (++this.states > this.maxStates) throw new HandPlanBudgetError();

    const rank = counts.findIndex((count) => count > 0);
    let groups: PlanGroup[];
    if (this.universe !== null) {
      groups = this.universe.filter((group) => {
        if (group.counts[rank]! <= 0) return false;
        for (let r = 0; r < RANK_COUNT; r++) {
          if (group.counts[r]! > counts[r]!) return false;
        }
        return true;
      });
    } else {
      groups = generatePlays(cardsForCounts(counts), null)
        .filter((option) => option.cards.some((card) => rankOf(card) === rank))
        .sort((a, b) => b.cards.length - a.cards.length || a.pattern.mainRank - b.pattern.mainRank)
        .map((option) => ({
          type: option.pattern.type,
          mainRank: option.pattern.mainRank,
          length: option.pattern.length,
          counts: countRanks(option.cards),
        }));
    }

    let best = Number.POSITIVE_INFINITY;
    let bestGroup: PlanGroup | null = null;
    const seenNext = new Set<string>();

    for (const group of groups) {
      const remaining = nextCounts(counts, group.counts);
      const remainingKey = keyOf(remaining);
      if (seenNext.has(remainingKey)) continue;
      seenNext.add(remainingKey);
      const candidate = 1 + this.solve(remaining);
      if (candidate < best) {
        best = candidate;
        bestGroup = group;
      }
    }

    if (bestGroup === null) throw new HandPlanBudgetError();
    this.memo.set(key, best);
    this.choices.set(key, bestGroup);
    return best;
  }
}

/** 单次调用方便入口；大量候选评估时建议复用同一个 HandPlanSolver。 */
export function minHands(inputCounts: readonly number[]): number {
  return new HandPlanSolver().turns(inputCounts);
}

export function decomposeHand(inputCounts: readonly number[]): HandPlan {
  return new HandPlanSolver().plan(inputCounts);
}
