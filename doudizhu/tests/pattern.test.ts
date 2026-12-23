import { describe, expect, it } from "vitest";
import { beats, parsePattern } from "../src/core/pattern";
import { cardsOfRanks as c } from "./helpers";

describe("parsePattern", () => {
  it("解析基础牌型", () => {
    expect(parsePattern(c(0))).toEqual({ type: "single", mainRank: 0, length: 1 });
    expect(parsePattern(c(4, 4))).toEqual({ type: "pair", mainRank: 4, length: 2 });
    expect(parsePattern(c(5, 5, 5))).toEqual({ type: "triple", mainRank: 5, length: 3 });
    expect(parsePattern(c(6, 6, 6, 0))).toEqual({ type: "triple1", mainRank: 6, length: 4 });
    expect(parsePattern(c(7, 7, 7, 9, 9))).toEqual({ type: "triple2", mainRank: 7, length: 5 });
    expect(parsePattern(c(13, 14))).toEqual({ type: "rocket", mainRank: 14, length: 2 });
  });

  it("解析顺子、连对、飞机", () => {
    expect(parsePattern(c(0, 1, 2, 3, 4))).toEqual({ type: "straight", mainRank: 0, length: 5 });
    expect(parsePattern(c(7, 8, 9, 10, 11))?.type).toBe("straight"); // 10 J Q K A
    expect(parsePattern(c(0, 0, 1, 1, 2, 2))).toEqual({
      type: "pairStraight",
      mainRank: 0,
      length: 6,
    });
    expect(parsePattern(c(1, 1, 1, 2, 2, 2))).toEqual({ type: "plane", mainRank: 1, length: 6 });
    expect(parsePattern(c(1, 1, 1, 2, 2, 2, 3, 4))).toEqual({
      type: "plane1",
      mainRank: 1,
      length: 8,
    });
    expect(parsePattern(c(1, 1, 1, 2, 2, 2, 3, 3, 4, 4))).toEqual({
      type: "plane2",
      mainRank: 1,
      length: 10,
    });
    // 连续四组三张按纯飞机解释，而不是飞机带单
    expect(parsePattern(c(0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3))).toEqual({
      type: "plane",
      mainRank: 0,
      length: 12,
    });
  });

  it("解析四带二与四带两对", () => {
    expect(parsePattern(c(2, 2, 2, 2, 0, 1))).toEqual({ type: "four1", mainRank: 2, length: 6 });
    expect(parsePattern(c(2, 2, 2, 2, 5, 5))?.type).toBe("four1"); // 两带牌可以成对
    expect(parsePattern(c(2, 2, 2, 2, 3, 3, 4, 4))).toEqual({
      type: "four2",
      mainRank: 2,
      length: 8,
    });
    expect(parsePattern(c(2, 2, 2, 2, 3, 3, 3, 3))).toBeNull(); // 两个炸弹不能当成四带两对
  });

  it("拒绝非法牌型和含 2/王的顺子", () => {
    expect(parsePattern([])).toBeNull();
    expect(parsePattern(c(0, 0, 1, 2))).toBeNull(); // 两对
    expect(parsePattern(c(0, 1, 2, 3))).toBeNull(); // 四张顺子太短
    expect(parsePattern(c(0, 0, 1, 1))).toBeNull(); // 两对
    expect(parsePattern(c(8, 9, 10, 11, 12))).toBeNull(); // JQKA2 不能成顺
    expect(parsePattern(c(10, 10, 11, 11, 12, 12))).toBeNull(); // 连对不能含 2
  });

  it("飞机翅膀不能复用机身点数", () => {
    // 3333 444 8 9：按约定不解析为飞机带单
    expect(parsePattern(c(0, 0, 0, 0, 1, 1, 1, 5, 6))).toBeNull();
    // 333 444 55 是飞机带两单
    expect(parsePattern(c(1, 1, 1, 2, 2, 2, 5, 5))?.type).toBe("plane1");
  });
});

describe("beats", () => {
  const single3 = parsePattern(c(0))!;
  const single4 = parsePattern(c(1))!;
  const singleA = parsePattern(c(11))!;
  const single2 = parsePattern(c(12))!;
  const pair4 = parsePattern(c(1, 1))!;
  const bomb3 = parsePattern(c(0, 0, 0, 0))!;
  const bomb4 = parsePattern(c(1, 1, 1, 1))!;
  const rocket = parsePattern(c(13, 14))!;
  const straight5 = parsePattern(c(0, 1, 2, 3, 4))!;
  const straight5Higher = parsePattern(c(1, 2, 3, 4, 5))!;
  const straight6 = parsePattern(c(1, 2, 3, 4, 5, 6))!;
  const triple1 = parsePattern(c(3, 3, 3, 0))!;
  const triple2 = parsePattern(c(3, 3, 3, 0, 0))!;

  it("同类型比大小，首出任意牌型都可以", () => {
    expect(beats(single4, single3)).toBe(true);
    expect(beats(single3, single4)).toBe(false);
    expect(beats(single4, null)).toBe(true);
    expect(beats(single2, singleA)).toBe(true);
    expect(beats(single3, single3)).toBe(false);
  });

  it("不同牌型不能互压（炸弹与王炸除外）", () => {
    expect(beats(pair4, single3)).toBe(false);
    expect(beats(triple2, triple1)).toBe(false);
    expect(beats(triple1, triple2)).toBe(false);
  });

  it("顺子必须张数相同", () => {
    expect(beats(straight5Higher, straight5)).toBe(true);
    expect(beats(straight6, straight5)).toBe(false);
  });

  it("炸弹与王炸的层级", () => {
    expect(beats(bomb3, straight5)).toBe(true);
    expect(beats(bomb4, bomb3)).toBe(true);
    expect(beats(bomb3, bomb4)).toBe(false);
    expect(beats(rocket, bomb4)).toBe(true);
    expect(beats(bomb4, rocket)).toBe(false);
    expect(beats(rocket, rocket)).toBe(false);
  });
});
