import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { scoreMcr } from "../src/core/mcr";
import { fromGbTileId, toGbTileId } from "../src/core/tiles";
import type { Meld, WinFlags, WinScoreInput } from "../src/core/types";

const require = createRequire(import.meta.url);
const { constants, parseHand } = require("gb-mahjong-js/lib/index.js");
const { fanCases } = require("gb-mahjong-js/lib/test-data/unit-test-cases.js") as {
  fanCases: Array<{
    input: string;
    expectedNames: string[];
    altExpectedNames: string[] | null;
  }>;
};
const { FAN_NAME, FAN_SCORE } = constants;

function windFromGb(id: number): 0 | 1 | 2 | 3 {
  const tile = fromGbTileId(id);
  if (!tile || !tile.endsWith("z")) return 0;
  return (Number(tile.charAt(0)) - 1) as 0 | 1 | 2 | 3;
}

function convertPack(pack: {
  GetType(): number;
  GetAllTile(): Array<{ GetId(): number }>;
  GetOffer(): number;
}, id: number): Meld | null {
  const type = pack.GetType();
  if (type !== constants.PACK_TYPE_SHUNZI && type !== constants.PACK_TYPE_KEZI && type !== constants.PACK_TYPE_GANG) {
    return null;
  }
  const tiles = pack
    .GetAllTile()
    .map((tile) => fromGbTileId(tile.GetId()))
    .filter((tile): tile is string => Boolean(tile));
  const kind = type === constants.PACK_TYPE_SHUNZI ? "chi" : type === constants.PACK_TYPE_KEZI ? "peng" : "gang";
  return {
    id,
    kind,
    tiles,
    from: null,
    gangKind: kind === "gang" ? (pack.GetOffer() === 0 ? "concealed" : "exposed") : undefined,
  };
}

function convert(hand: {
  tiles: Array<{ GetId(): number }>;
  packs: Array<{
    GetType(): number;
    GetAllTile(): Array<{ GetId(): number }>;
    GetOffer(): number;
  }>;
  winningTile: { GetId(): number } | null;
  flowers: Array<{ GetId(): number }>;
  context: {
    quanfeng: number;
    menfeng: number;
    zimo: boolean;
    juezhang: boolean;
    haidi: boolean;
    gang: boolean;
  };
}): WinScoreInput {
  const concealed = hand.tiles
    .map((tile) => fromGbTileId(tile.GetId()))
    .filter((tile): tile is string => Boolean(tile));
  const lastTile = concealed[concealed.length - 1];
  const winningTile = hand.winningTile
    ? fromGbTileId(hand.winningTile.GetId()) ?? lastTile
    : lastTile;
  const flags: WinFlags = {
    selfDraw: Boolean(hand.context.zimo),
    lastTile: Boolean(hand.context.haidi),
    lastCopy: Boolean(hand.context.juezhang),
    kongReplacement: Boolean(hand.context.gang && hand.context.zimo),
    robbedKong: Boolean(hand.context.gang && !hand.context.zimo),
  };
  return {
    concealed,
    winningTile,
    melds: hand.packs.map(convertPack).filter((meld): meld is Meld => Boolean(meld)),
    flowers: hand.flowers
      .map((tile) => fromGbTileId(tile.GetId()))
      .filter((tile): tile is string => Boolean(tile)),
    seatWind: windFromGb(hand.context.menfeng),
    roundWind: windFromGb(hand.context.quanfeng),
    flags,
  };
}

function expectedNames(names: string[]): string[] {
  return names.map((name) => FAN_NAME[constants[name]] as string).sort();
}

function actualNames(evaluation: ReturnType<typeof scoreMcr>): string[] {
  return evaluation.fans
    .flatMap((fan) => Array.from({ length: fan.count }, () => fan.name))
    .sort();
}

describe("upstream gb-mahjong-js fan cases", () => {
  it("matches all 130 upstream fan cases including counts and totals", () => {
    expect(fanCases.length).toBeGreaterThanOrEqual(100);
    for (const testCase of fanCases) {
      const parsed = parseHand(testCase.input);
      const input = convert(parsed);
      if (!input.winningTile || !input.concealed.includes(input.winningTile)) {
        throw new Error(`无法转换上游用例：${testCase.input}`);
      }
      const result = scoreMcr(input);
      const primary = expectedNames(testCase.expectedNames);
      const alternate = testCase.altExpectedNames ? expectedNames(testCase.altExpectedNames) : null;
      const actual = actualNames(result);
      const sameAsPrimary = JSON.stringify(actual) === JSON.stringify(primary);
      const sameAsAlternate =
        alternate !== null && JSON.stringify(actual) === JSON.stringify(alternate);
      if (!sameAsPrimary && !sameAsAlternate) {
        throw new Error(
          `${testCase.input}\n期望 ${primary.join(",")}\n实际 ${actual.join(",")}`,
        );
      }
      const expectedTotal = testCase.expectedNames.reduce(
        (sum, name) => sum + (FAN_SCORE[constants[name]] as number),
        0,
      );
      expect(result.totalFan).toBe(expectedTotal);
    }
  });

  it("keeps 8-fan minimum separate from flower fan", () => {
    const parsed = parseHand("234567p234567sEE");
    const input = convert(parsed);
    const seven = scoreMcr(input);
    expect(seven.nonFlowerFan).toBe(7);
    expect(seven.canWin).toBe(false);
    const withFlower = scoreMcr({ ...input, flowers: ["1f"] });
    expect(withFlower.nonFlowerFan).toBe(7);
    expect(withFlower.totalFan).toBe(8);
    expect(withFlower.canWin).toBe(false);
  });

  it("accepts an exact 8-fan hand", () => {
    const input: WinScoreInput = {
      concealed: ["2p", "2p", "4p", "5p", "6p", "2s", "2s", "2s", "5s", "6s", "7s"],
      winningTile: "7s",
      melds: [{ id: 1, kind: "chi", tiles: ["3m", "4m", "5m"], from: 1 }],
      flowers: [],
      seatWind: 0,
      roundWind: 0,
      flags: {
        selfDraw: false,
        lastTile: false,
        lastCopy: false,
        kongReplacement: false,
        robbedKong: false,
      },
    };
    const result = scoreMcr(input);
    expect(result.nonFlowerFan).toBe(8);
    expect(result.canWin).toBe(true);
    expect(result.fans.some((fan) => fan.name === "三色三步高")).toBe(true);
    expect(result.fans.some((fan) => fan.name === "断幺")).toBe(true);
  });

  it("maps wind ids and flags to the same round/seat context", () => {
    const parsed = parseHand("[EEE,2][SSSS,1]WWWNN555p|SN1000");
    const input = convert(parsed);
    expect(input.roundWind).toBe(1);
    expect(input.seatWind).toBe(3);
    const result = scoreMcr(input);
    expect(result.fans.find((fan) => fan.name === "小四喜")?.fan).toBe(64);
    expect(result.fans.find((fan) => fan.name === "圈风刻")?.fan).toBe(2);
    expect(result.fans.some((fan) => fan.name === "门风刻")).toBe(false);
    expect(toGbTileId("5p")).toBe(23);
  });
});
