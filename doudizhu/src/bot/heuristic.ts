import { RANK_A, RANK_COUNT, countRanks, createDeck, rankOf } from "../core/cards";
import type { PlayerView } from "../core/engine";

/**
 * 一个快速的「至少还要几手才能出完」估计，用来比较不同出牌选择的收益。
 * 它不是精确解，而是按 炸弹/王炸 → 飞机 → 连对 → 顺子 → 三带 → 对子/单张
 * 的顺序贪心拆牌，足够让机器人判断「这手牌打了以后手牌是否更顺」。
 */
export function estimateTurns(inputCounts: readonly number[]): number {
  const c = inputCounts.slice();
  let turns = 0;

  // 王炸
  if (c[13]! > 0 && c[14]! > 0) {
    c[13] = c[13]! - 1;
    c[14] = c[14]! - 1;
    turns++;
  }

  // 炸弹
  for (let r = 0; r <= 12; r++) {
    if (c[r]! >= 4) {
      c[r] = c[r]! - 4;
      turns++;
    }
  }

  const findRun = (minCount: number, minLength: number): { start: number; length: number } | null => {
    let best: { start: number; length: number } | null = null;
    let start = -1;
    for (let r = 0; r <= RANK_A + 1; r++) {
      const ok = r <= RANK_A && c[r]! >= minCount;
      if (ok) {
        if (start === -1) start = r;
      } else if (start !== -1) {
        const length = r - start;
        if (length >= minLength && (best === null || length > best.length)) {
          best = { start, length };
        }
        start = -1;
      }
    }
    return best;
  };

  // 飞机（连续三张）
  for (;;) {
    const run = findRun(3, 2);
    if (!run) break;
    for (let r = run.start; r < run.start + run.length; r++) c[r] = c[r]! - 3;
    turns++;
  }

  // 连对（连续对子）
  for (;;) {
    const run = findRun(2, 3);
    if (!run) break;
    for (let r = run.start; r < run.start + run.length; r++) c[r] = c[r]! - 2;
    turns++;
  }

  // 顺子
  for (;;) {
    const run = findRun(1, 5);
    if (!run) break;
    for (let r = run.start; r < run.start + run.length; r++) c[r] = c[r]! - 1;
    turns++;
  }

  let triples = 0;
  let pairs = 0;
  let singles = 0;
  for (let r = 0; r < RANK_COUNT; r++) {
    const n = c[r]!;
    triples += Math.floor(n / 3);
    pairs += Math.floor((n % 3) / 2);
    singles += n % 3;
  }

  // 三张可以各带一张单牌或一对，能把零散牌顺手走掉
  turns += triples;
  for (let i = 0; i < triples; i++) {
    if (singles > 0) singles--;
    else if (pairs > 0) pairs--;
  }
  turns += pairs + singles;
  return turns;
}

/** 自己视角下的未知牌（对手手牌 + 队友手牌）计数。 */
export function unseenCounts(view: PlayerView): number[] {
  const counts = countRanks(createDeck());
  for (const card of view.hand) {
    const rank = rankOf(card);
    counts[rank] = counts[rank]! - 1;
  }
  for (const entry of view.history) {
    if (entry.kind !== "play" || !entry.cards) continue;
    for (const card of entry.cards) {
      const rank = rankOf(card);
      counts[rank] = counts[rank]! - 1;
    }
  }
  return counts;
}

export function countCardsAbove(counts: readonly number[], rank: number): number {
  let total = 0;
  for (let r = rank + 1; r < RANK_COUNT; r++) total += counts[r]!;
  return total;
}

/** 手牌强度，用于判断叫分。越高越值得叫。 */
export function handStrength(hand: readonly number[]): number {
  const c = countRanks(hand);
  let strength = 0;
  if (c[14]! > 0) strength += 5;
  if (c[13]! > 0) strength += 4;
  strength += c[12]! * 2;
  strength += c[11]! * 1;
  for (let r = 0; r <= 12; r++) {
    if (c[r]! >= 4) strength += 6;
    else if (c[r]! === 3) strength += 1.5;
    else if (c[r]! === 2) strength += 0.3;
  }
  return strength;
}

/**
 * 出牌阶段机器人使用的代价函数里，对「拆掉高张」的额外惩罚。
 * 主牌点数本身已经计费，这里让 2 和王更倾向于留到关键时刻。
 */
export function highCardPenalty(cards: readonly number[]): number {
  let penalty = 0;
  for (const card of cards) {
    const rank = rankOf(card);
    if (rank === 12) penalty += 2.5;
    else if (rank === 13) penalty += 4;
    else if (rank === 14) penalty += 5;
  }
  return penalty;
}
