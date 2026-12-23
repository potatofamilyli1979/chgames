/**
 * 斗地主牌的定义。
 *
 * 牌用 0..53 的整数表示：
 *   0..51  = 普通牌，id = rank * 4 + suit
 *   52     = 小王
 *   53     = 大王
 *
 * rank 0..14 依次是：3 4 5 6 7 8 9 10 J Q K A 2 小王 大王。
 * 花色只影响显示，不参与大小比较。
 */

export const RANK_COUNT = 15;
export const RANK_3 = 0;
export const RANK_A = 11;
export const RANK_2 = 12;
export const RANK_SMALL_JOKER = 13;
export const RANK_BIG_JOKER = 14;

export const RANK_LABELS = [
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "J",
  "Q",
  "K",
  "A",
  "2",
  "小王",
  "大王",
];

export const SUIT_SYMBOLS = ["♠", "♥", "♣", "♦"] as const;

export function rankOf(card: number): number {
  return card >= 52 ? card - 39 : card >> 2;
}

export function suitOf(card: number): number {
  return card >= 52 ? -1 : card & 3;
}

export function isJoker(card: number): boolean {
  return card >= 52;
}

export function isRedCard(card: number): boolean {
  if (card === 53) return true;
  if (card === 52) return false;
  const suit = suitOf(card);
  return suit === 1 || suit === 3;
}

export function rankLabel(rank: number): string {
  return RANK_LABELS[rank] ?? "?";
}

export function cardLabel(card: number): string {
  if (card === 52) return "小王";
  if (card === 53) return "大王";
  return `${SUIT_SYMBOLS[suitOf(card)]}${RANK_LABELS[rankOf(card)]}`;
}

/** 一张完整的 54 张牌堆。 */
export function createDeck(): number[] {
  return Array.from({ length: 54 }, (_, id) => id);
}

/** 按点数从小到大，同点数按花色固定顺序。 */
export function compareCards(a: number, b: number): number {
  return rankOf(a) - rankOf(b) || a - b;
}

export function sortCards(cards: readonly number[]): number[] {
  return [...cards].sort(compareCards);
}

/** 转换成 15 个点数的计数数组（普通牌最多 4 张，王最多 1 张）。 */
export function countRanks(cards: readonly number[]): number[] {
  const counts = new Array<number>(RANK_COUNT).fill(0);
  for (const card of cards) counts[rankOf(card)]++;
  return counts;
}

/** 校验一组牌是否是牌堆里的合法牌（不重复、不越界）。 */
export function isValidCardSet(cards: readonly number[]): boolean {
  if (cards.length > 54) return false;
  const seen = new Set<number>();
  for (const card of cards) {
    if (!Number.isInteger(card) || card < 0 || card > 53) return false;
    if (seen.has(card)) return false;
    seen.add(card);
  }
  return true;
}

/**
 * 从 hand 里按「每个点数取几张」拿牌，返回具体牌。
 * 同点数有多张时按 hand 中的顺序取——具体花色不影响规则。
 */
export function pickCardsByCounts(hand: readonly number[], selection: readonly number[]): number[] {
  const pools: number[][] = Array.from({ length: RANK_COUNT }, () => []);
  for (const card of hand) pools[rankOf(card)].push(card);
  const picked: number[] = [];
  for (let rank = 0; rank < RANK_COUNT; rank++) {
    const take = selection[rank] ?? 0;
    if (take < 0 || take > pools[rank].length) {
      throw new Error(`手牌中没有足够的 ${RANK_LABELS[rank]}`);
    }
    picked.push(...pools[rank].slice(0, take));
  }
  return sortCards(picked);
}

/** 从手牌里移除指定的若干张牌（按牌 id）。 */
export function removeCards(hand: readonly number[], cards: readonly number[]): number[] {
  const remove = new Set(cards);
  return hand.filter((card) => !remove.has(card));
}
