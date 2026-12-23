import {
  RANK_A,
  RANK_BIG_JOKER,
  RANK_COUNT,
  RANK_SMALL_JOKER,
  countRanks,
  pickCardsByCounts,
  rankOf,
} from "./cards";
import { type Pattern, beats, parsePattern } from "./pattern";

export interface PlayOption {
  cards: number[];
  pattern: Pattern;
}

function zeroSelection(): number[] {
  return new Array<number>(RANK_COUNT).fill(0);
}

/** 从 available 里选 k 张单牌（同点数可多张），返回所有点数计数组合。 */
function combinationsOfCards(available: readonly number[], k: number): number[][] {
  const result: number[][] = [];
  const suffix = new Array<number>(RANK_COUNT + 1).fill(0);
  for (let r = RANK_COUNT - 1; r >= 0; r--) suffix[r] = suffix[r + 1]! + available[r]!;
  const selection = zeroSelection();

  const walk = (rank: number, left: number): void => {
    if (left === 0) {
      result.push(selection.slice());
      return;
    }
    if (rank >= RANK_COUNT || suffix[rank]! < left) return;
    const maxTake = Math.min(available[rank]!, left);
    for (let take = maxTake; take >= 0; take--) {
      if (suffix[rank + 1]! < left - take) continue;
      selection[rank] = take;
      walk(rank + 1, left - take);
    }
    selection[rank] = 0;
  };
  walk(0, k);
  return result;
}

/** 从 available 里选 k 对，必须来自 k 个不同点数。 */
function combinationsOfPairs(available: readonly number[], k: number): number[][] {
  const result: number[][] = [];
  const pairRanks = available.map((c) => (c >= 2 ? 1 : 0));
  const suffix = new Array<number>(RANK_COUNT + 1).fill(0);
  for (let r = RANK_COUNT - 1; r >= 0; r--) suffix[r] = suffix[r + 1]! + pairRanks[r]!;
  const selection = zeroSelection();

  const walk = (rank: number, left: number): void => {
    if (left === 0) {
      result.push(selection.slice());
      return;
    }
    if (rank >= RANK_COUNT || suffix[rank]! < left) return;
    // 不选这个点数
    walk(rank + 1, left);
    // 选一对
    if (available[rank]! >= 2 && suffix[rank + 1]! >= left - 1) {
      selection[rank] = 2;
      walk(rank + 1, left - 1);
      selection[rank] = 0;
    }
  };
  walk(0, k);
  return result;
}

/**
 * 生成当前手牌所有合法出牌。
 * previous 为 null 表示首出；否则只返回能压过 previous 的牌（不包含「不出」）。
 *
 * 结果按「点数多重集」去重：同点数不同花色视为同一手牌。
 */
export function generatePlays(hand: readonly number[], previous: Pattern | null = null): PlayOption[] {
  const counts = countRanks(hand);
  const result: PlayOption[] = [];
  const seen = new Set<string>();

  const add = (selection: readonly number[]): void => {
    const cards = pickCardsByCounts(hand, selection);
    if (cards.length === 0) return;
    const pattern = parsePattern(cards);
    if (!pattern || !beats(pattern, previous)) return;
    const key = cards
      .map(rankOf)
      .sort((a, b) => a - b)
      .join(",");
    if (seen.has(key)) return;
    seen.add(key);
    result.push({ cards, pattern });
  };

  const addWith = (parts: ReadonlyArray<readonly [number, number]>): void => {
    const selection = zeroSelection();
    for (const [rank, count] of parts) selection[rank] = (selection[rank] ?? 0) + count;
    add(selection);
  };

  // 单张、对子、三张、炸弹
  for (let r = 0; r < RANK_COUNT; r++) {
    if (counts[r]! >= 1) addWith([[r, 1]]);
    if (counts[r]! >= 2) addWith([[r, 2]]);
    if (counts[r]! >= 3) addWith([[r, 3]]);
    if (counts[r]! >= 4) addWith([[r, 4]]);
  }

  // 王炸
  if (counts[RANK_SMALL_JOKER]! >= 1 && counts[RANK_BIG_JOKER]! >= 1) {
    addWith([
      [RANK_SMALL_JOKER, 1],
      [RANK_BIG_JOKER, 1],
    ]);
  }

  // 三带一 / 三带二
  for (let t = 0; t < RANK_COUNT; t++) {
    if (counts[t]! < 3) continue;
    for (let k = 0; k < RANK_COUNT; k++) {
      if (k === t) continue;
      if (counts[k]! >= 1) addWith([[t, 3], [k, 1]]);
      if (counts[k]! >= 2) addWith([[t, 3], [k, 2]]);
    }
  }

  // 四带二 / 四带两对
  for (let q = 0; q < RANK_COUNT; q++) {
    if (counts[q]! < 4) continue;
    const rest = counts.slice();
    rest[q] = 0;
    for (const singles of combinationsOfCards(rest, 2)) addWith([...toParts(singles), [q, 4]]);
    for (const pairs of combinationsOfPairs(rest, 2)) addWith([...toParts(pairs), [q, 4]]);
  }

  // 顺子（至少 5 张连续单牌）
  for (let start = 0; start <= RANK_A; start++) {
    let length = 0;
    while (start + length <= RANK_A && counts[start + length]! >= 1) length++;
    for (let len = 5; len <= length; len++) {
      const parts: Array<[number, number]> = [];
      for (let i = 0; i < len; i++) parts.push([start + i, 1]);
      addWith(parts);
    }
  }

  // 连对（至少 3 对连续对子）
  for (let start = 0; start <= RANK_A; start++) {
    let length = 0;
    while (start + length <= RANK_A && counts[start + length]! >= 2) length++;
    for (let len = 3; len <= length; len++) {
      const parts: Array<[number, number]> = [];
      for (let i = 0; i < len; i++) parts.push([start + i, 2]);
      addWith(parts);
    }
  }

  // 纯飞机（至少 2 组连续三张）
  for (let start = 0; start <= RANK_A; start++) {
    let length = 0;
    while (start + length <= RANK_A && counts[start + length]! >= 3) length++;
    for (let len = 2; len <= length; len++) {
      const parts: Array<[number, number]> = [];
      for (let i = 0; i < len; i++) parts.push([start + i, 3]);
      addWith(parts);
    }
  }

  // 飞机带翅膀：机身每个点数必须恰好三张，翅膀不能再用机身点数
  for (let start = 0; start <= RANK_A; start++) {
    let length = 0;
    while (start + length <= RANK_A && counts[start + length]! === 3) length++;
    for (let len = 2; len <= length; len++) {
      const body: Array<[number, number]> = [];
      for (let i = 0; i < len; i++) body.push([start + i, 3]);

      const rest = counts.slice();
      for (let i = 0; i < len; i++) rest[start + i] = 0;

      for (const singles of combinationsOfCards(rest, len)) {
        addWith([...body, ...toParts(singles)]);
      }
      for (const pairs of combinationsOfPairs(rest, len)) {
        addWith([...body, ...toParts(pairs)]);
      }
    }
  }

  return result;
}

function toParts(selection: readonly number[]): Array<[number, number]> {
  const parts: Array<[number, number]> = [];
  for (let r = 0; r < RANK_COUNT; r++) {
    if ((selection[r] ?? 0) > 0) parts.push([r, selection[r]!]);
  }
  return parts;
}
