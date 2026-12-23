import { describe, expect, it } from "vitest";
import { countRanks, createDeck } from "../src/core/cards";
import { generatePlays } from "../src/core/generate";
import { beats, parsePattern } from "../src/core/pattern";
import { mulberry32, shuffle } from "../src/core/rng";
import { cardsOfRanks as c, rankKey } from "./helpers";

function expectOptionsValid(hand: readonly number[], previous: ReturnType<typeof parsePattern>) {
  const options = generatePlays(hand, previous);
  const handCounts = countRanks(hand);
  const seen = new Set<string>();
  for (const option of options) {
    const pattern = parsePattern(option.cards);
    expect(pattern).not.toBeNull();
    expect(pattern).toEqual(option.pattern);
    expect(beats(pattern!, previous)).toBe(true);

    const used = countRanks(option.cards);
    for (let r = 0; r < 15; r++) expect(used[r]!).toBeLessThanOrEqual(handCounts[r]!);

    const key = rankKey(option.cards);
    expect(seen.has(key)).toBe(false);
    seen.add(key);
  }
  return options;
}

describe("generatePlays", () => {
  it("生成所有顺子并去重", () => {
    const hand = c(0, 1, 2, 3, 4, 5, 6);
    const options = expectOptionsValid(hand, null);
    const straights = options.filter((o) => o.pattern.type === "straight");
    expect(straights.map((o) => o.cards.length).sort()).toEqual([5, 5, 5, 6, 6, 7]);
    expect(straights.some((o) => o.cards.length === 7)).toBe(true);
  });

  it("只生成能压过上一手的牌", () => {
    const hand = c(0, 1, 2);
    const previous = parsePattern(c(0))!;
    const options = expectOptionsValid(hand, previous);
    expect(options).toHaveLength(2);
    expect(options.map((o) => o.pattern.mainRank).sort()).toEqual([1, 2]);
  });

  it("顺子跟牌要求张数相同", () => {
    const hand = c(0, 1, 2, 3, 4, 5, 6);
    const previous = parsePattern(c(1, 2, 3, 4, 5))!;
    const options = expectOptionsValid(hand, previous);
    expect(options).toHaveLength(1);
    expect(options[0]!.cards).toEqual(c(2, 3, 4, 5, 6));
  });

  it("生成炸弹、四带二、四带两对", () => {
    const hand = c(3, 3, 3, 3, 0, 1);
    const options = expectOptionsValid(hand, null);
    expect(options.some((o) => o.pattern.type === "bomb")).toBe(true);
    // 四张 6 带 3 和 4
    expect(
      options.some((o) => o.pattern.type === "four1" && o.cards.length === 6 && o.pattern.mainRank === 3),
    ).toBe(true);
    const hand2 = c(3, 3, 3, 3, 0, 0, 1, 1);
    const options2 = expectOptionsValid(hand2, null);
    expect(options2.some((o) => o.pattern.type === "four2")).toBe(true);
  });

  it("生成王炸和飞机带翅膀", () => {
    const rocketOptions = expectOptionsValid(c(13, 14, 5), null);
    expect(rocketOptions.some((o) => o.pattern.type === "rocket")).toBe(true);

    const planeHand = c(1, 1, 1, 2, 2, 2, 3, 3);
    const planeOptions = expectOptionsValid(planeHand, null);
    expect(planeOptions.some((o) => o.pattern.type === "plane1" && o.cards.length === 8)).toBe(true);
  });

  it("随机手牌生成的每个选项都合法且可压过上一手", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const rng = mulberry32(seed);
      const deck = shuffle(createDeck(), rng);
      const hand = deck.slice(0, 17);
      expectOptionsValid(hand, null);

      // 用随机的一张单牌当上一手，测试跟牌模式
      const previousHand = deck.slice(20, 21);
      const previous = parsePattern(previousHand);
      expectOptionsValid(hand, previous);
    }
  });

  it("同一点数的不同花色不会重复生成", () => {
    const hand = c(0, 0, 1);
    const options = generatePlays(hand, null);
    const singles = options.filter((o) => o.pattern.type === "single");
    expect(singles).toHaveLength(2); // 3 和 4 各一种，不按花色重复
    expect(new Set(options.map((o) => rankKey(o.cards))).size).toBe(options.length);
  });
});
