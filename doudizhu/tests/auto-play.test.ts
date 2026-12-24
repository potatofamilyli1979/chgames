import { describe, expect, it } from "vitest";
import { cardsOfRanks } from "./helpers";
import { candidatesForAnchor, isPlainSimpleCandidate } from "../src/ui/autoPlay";

describe("悬停自动选牌候选", () => {
  it("单张锚点默认优先单牌，顺子作为后续候选", () => {
    const hand = cardsOfRanks(0, 1, 2, 3, 3, 4, 5, 6);
    const anchor = hand.find((card) => card >> 2 === 0)!;
    const candidates = candidatesForAnchor(hand, null, anchor);
    expect(candidates[0]?.label).toBe("单3");
    expect(candidates[0]?.cards).toEqual([anchor]);
    const straights = candidates.filter((candidate) => candidate.pattern.type === "straight");
    expect(straights).toHaveLength(2);
    expect(straights.map((candidate) => candidate.label)).toEqual(
      expect.arrayContaining(["顺子3456789", "顺子345678"]),
    );
  });

  it("3334566789 按组内位置预选三张/对子/单张，顺子仍作为其他牌型", () => {
    const hand = cardsOfRanks(0, 0, 0, 1, 2, 3, 3, 4, 5, 6);
    const threes = hand.filter((card) => card >> 2 === 0);

    const first = candidatesForAnchor(hand, null, threes[0]!);
    const second = candidatesForAnchor(hand, null, threes[1]!);
    const third = candidatesForAnchor(hand, null, threes[2]!);

    expect(first[0]?.label).toBe("三3");
    expect(first[0]?.cards.filter((card) => card >> 2 === 0)).toHaveLength(3);
    expect(second[0]?.label).toBe("对3");
    expect(second[0]?.cards).toContain(threes[1]);
    expect(second[0]?.cards.filter((card) => card >> 2 === 0)).toHaveLength(2);
    expect(third[0]?.label).toBe("单3");
    expect(third[0]?.cards).toContain(threes[2]);
    expect(third[0]?.cards).toHaveLength(1);

    expect(first.filter(isPlainSimpleCandidate).map((candidate) => candidate.label)).toEqual(["三3"]);
    expect(second.filter(isPlainSimpleCandidate).map((candidate) => candidate.label)).toEqual(["对3"]);
    expect(third.filter(isPlainSimpleCandidate).map((candidate) => candidate.label)).toEqual(["单3"]);
    for (const candidates of [first, second, third]) {
      expect(candidates.some((candidate) => candidate.label.startsWith("顺子"))).toBe(true);
    }
  });

  it("两张同点数按组内位置预选对子/单张，其他牌型仍在候选条", () => {
    const hand = cardsOfRanks(0, 0, 1, 2, 3, 4, 5, 6);
    const threes = hand.filter((card) => card >> 2 === 0);
    const first = candidatesForAnchor(hand, null, threes[0]!);
    const second = candidatesForAnchor(hand, null, threes[1]!);

    expect(first[0]?.label).toBe("对3");
    expect(first.filter(isPlainSimpleCandidate).map((candidate) => candidate.label)).toEqual(["对3"]);
    expect(first.some((candidate) => candidate.label.startsWith("顺子"))).toBe(true);
    expect(second[0]?.label).toBe("单3");
    expect(second.filter(isPlainSimpleCandidate).map((candidate) => candidate.label)).toEqual(["单3"]);
    expect(second.some((candidate) => candidate.label.startsWith("顺子"))).toBe(true);
  });

  it("3445566778899 只提示两套顺子和一套连对", () => {
    const hand = cardsOfRanks(0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6);
    const fours = hand.filter((card) => card >> 2 === 1);
    const candidates = candidatesForAnchor(hand, null, fours[0]!);
    expect(candidates[0]?.label).toBe("对4");

    const hints = candidates.filter((candidate) => !isPlainSimpleCandidate(candidate));
    expect(hints).toHaveLength(3);
    expect(hints.map((candidate) => candidate.label)).toEqual(
      expect.arrayContaining(["顺子3456789", "顺子456789", "连对445566778899"]),
    );
    expect(hints.filter((candidate) => candidate.pattern.type === "pairStraight")).toHaveLength(1);
  });

  it("连对和飞机默认只保留最长序列，便于选中后删减", () => {
    const pairHand = cardsOfRanks(0, 0, 1, 1, 2, 2, 3, 3, 4, 4);
    const pairAnchor = pairHand.find((card) => card >> 2 === 0)!;
    const pairStraights = candidatesForAnchor(pairHand, null, pairAnchor).filter(
      (candidate) => candidate.pattern.type === "pairStraight",
    );
    expect(pairStraights).toHaveLength(1);
    expect(pairStraights[0]?.pattern.length).toBe(10);

    const planeHand = cardsOfRanks(0, 0, 0, 1, 1, 1, 2, 2, 2);
    const planeAnchor = planeHand.find((card) => card >> 2 === 0)!;
    const planes = candidatesForAnchor(planeHand, null, planeAnchor).filter(
      (candidate) => candidate.pattern.type === "plane",
    );
    expect(planes).toHaveLength(1);
    expect(planes[0]?.pattern.length).toBe(9);
  });

  it("炸弹默认排在普通牌候选之后，但一手走完时优先", () => {
    const hand = cardsOfRanks(0, 13, 14);
    const smallJoker = hand.find((card) => card === 52)!;
    const rocketCandidate = candidatesForAnchor(hand, null, smallJoker);
    expect(rocketCandidate[0]?.label).not.toBe("王炸");
    expect(rocketCandidate.find((candidate) => candidate.label === "单小王")).toBeTruthy();

    const onlyRocket = cardsOfRanks(13, 14);
    const rocketSmallJoker = onlyRocket.find((card) => card === 52)!;
    const finishCandidates = candidatesForAnchor(onlyRocket, null, rocketSmallJoker);
    expect(finishCandidates[0]?.label).toBe("王炸");
    expect(finishCandidates[0]?.finish).toBe(true);
  });

  it("三带跟牌时只给三张主体并标记待带牌", () => {
    const hand = cardsOfRanks(1, 1, 1, 2, 3, 4, 5);
    const previous = { type: "triple1" as const, mainRank: 0, length: 4 };
    const anchor = hand.find((card) => card >> 2 === 1)!;
    const candidates = candidatesForAnchor(hand, previous, anchor);

    expect(candidates.some((candidate) => candidate.isAttachment)).toBe(false);
    const body = candidates.find(
      (candidate) => candidate.pattern.type === "triple" && candidate.pattern.mainRank === 1,
    );
    expect(body?.label).toBe("三4");
    expect(body?.pendingAttachment).toBe(true);
    expect(candidates[0]?.label).toBe("三4");
  });

  it("四张同点数只显示炸弹主体，不显示四带二变体", () => {
    const hand = cardsOfRanks(0, 0, 0, 0, 1, 2, 3, 4, 5, 6);
    const anchor = hand.find((card) => card >> 2 === 0)!;
    const candidates = candidatesForAnchor(hand, null, anchor);

    expect(candidates.some((candidate) => candidate.isAttachment)).toBe(false);
    expect(candidates.some((candidate) => candidate.pattern.type === "bomb")).toBe(true);
  });

  it("四张同点数悬停时炸弹默认不选，但仍在候选集中", () => {
    const hand = cardsOfRanks(0, 0, 0, 0, 1, 2, 3, 4, 5, 6);
    const anchor = hand.find((card) => card >> 2 === 0)!;
    const candidates = candidatesForAnchor(hand, null, anchor);

    expect(candidates[0]?.isBomb).toBe(false);
    expect(candidates.some((candidate) => candidate.pattern.type === "bomb")).toBe(true);
  });

  it("带牌组合不再进入候选条，只保留当前主体和其他牌型", () => {
    const hand = cardsOfRanks(0, 0, 0, 1, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12);
    const anchor = hand.find((card) => card >> 2 === 0)!;
    const candidates = candidatesForAnchor(hand, null, anchor);

    expect(candidates.length).toBeLessThanOrEqual(12);
    expect(candidates.filter(isPlainSimpleCandidate).map((candidate) => candidate.label)).toEqual(["三3"]);
    expect(candidates.some((candidate) => candidate.isAttachment)).toBe(false);
    expect(candidates.some((candidate) => candidate.label.includes("带"))).toBe(false);
  });

  it("跟牌时过滤压不过上一手的候选", () => {
    const hand = cardsOfRanks(0, 1, 2);
    const previous = { type: "pair" as const, mainRank: 1, length: 2 };
    const anchor = hand.find((card) => card >> 2 === 0)!;
    expect(candidatesForAnchor(hand, previous, anchor)).toEqual([]);
  });
});
