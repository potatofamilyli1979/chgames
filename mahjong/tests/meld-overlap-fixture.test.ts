import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { GameState } from "../src/core/types";
import { isGameState } from "../src/persistence";

describe("浏览器副露压牌河测试夹具", () => {
  const fixture = JSON.parse(
    readFileSync(resolve(process.cwd(), "tests/fixtures/meld-overlap-state.json"), "utf8"),
  ) as GameState;

  it("保留 144 张牌，把含杠的四副露放在对家、长牌河仍在原位", () => {
    expect(isGameState(fixture)).toBe(true);
    expect(fixture.players[2].melds).toHaveLength(4);
    expect(fixture.players[2].melds.some((meld) => meld.kind === "gang")).toBe(true);
    expect(fixture.players[0].melds).toHaveLength(3);
    expect(fixture.players[2].discards).toHaveLength(15);
    expect(fixture.wall).toHaveLength(16);
  });
});
