import { describe, expect, it } from "vitest";
import { scoreMcr } from "../src/core/mcr";
import type { Meld, WinScoreInput } from "../src/core/types";

function input(overrides: Partial<WinScoreInput>): WinScoreInput {
  return {
    concealed: [],
    winningTile: "4z",
    melds: [],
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
    ...overrides,
  };
}

describe("MCR smoke", () => {
  it("scores the upstream big four winds sample", () => {
    const melds: Meld[] = [
      { id: 1, kind: "peng", tiles: ["1z", "1z", "1z"], from: 2 },
      { id: 2, kind: "gang", tiles: ["2z", "2z", "2z", "2z"], from: 1, gangKind: "exposed" },
    ];
    const result = scoreMcr(
      input({
        concealed: ["3z", "3z", "3z", "4z", "4z", "5p", "5p", "4z"],
        winningTile: "4z",
        melds,
        flags: {
          selfDraw: true,
          lastTile: false,
          lastCopy: false,
          kongReplacement: false,
          robbedKong: false,
        },
      }),
    );
    expect(result.shapeValid).toBe(true);
    expect(result.canWin).toBe(true);
    expect(result.totalFan).toBe(98);
    expect(result.fans.find((fan) => fan.name === "大四喜")?.fan).toBe(88);
  });
});
