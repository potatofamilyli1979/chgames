import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { GameState } from "../src/core/types";
import { isGameState } from "../src/persistence";

describe("浏览器长局牌河测试夹具", () => {
  const fixture = JSON.parse(
    readFileSync(resolve(process.cwd(), "tests/fixtures/long-river-state.json"), "utf8"),
  ) as GameState;

  it("是合法的 144 张未完成存档，四家弃牌较多且人类有四副露", () => {
    expect(isGameState(fixture)).toBe(true);
    expect(fixture.players[0].isHuman).toBe(true);
    expect(fixture.players[0].melds).toHaveLength(4);
    expect(fixture.players.map((player) => player.discards.length)).toEqual([18, 18, 15, 15]);
    expect(fixture.players.map((player) => player.melds.length)).toEqual([4, 3, 2, 3]);
    expect(fixture.wall).toHaveLength(16);
  });
});
