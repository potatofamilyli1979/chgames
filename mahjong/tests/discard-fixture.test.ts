import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { discardTile } from "../src/core/game";
import type { GameState } from "../src/core/types";
import { isGameState } from "../src/persistence";

describe("浏览器出牌动画测试夹具", () => {
  const fixture = JSON.parse(
    readFileSync(resolve(process.cwd(), "tests/fixtures/discard-state.json"), "utf8"),
  ) as GameState;

  it("是合法的 144 张未完成存档，轮到人类出牌", () => {
    expect(isGameState(fixture)).toBe(true);
    expect(fixture.current).toBe(0);
    expect(fixture.phase).toBe("discard");
    expect(fixture.players[0].hand).toHaveLength(14);
    expect(fixture.players[0].hand).toContain("1z");
  });

  it("打出的东风不会被电脑鸣牌，留在人类牌河等待飞出动画", () => {
    const after = discardTile(fixture, "1z");
    expect(after.players[0].hand).toHaveLength(13);
    expect(after.players[0].discards).toEqual(["1z"]);
    expect(after.lastDiscard).toEqual({ seat: 0, tile: "1z" });
    expect(after.result).toBeNull();
    expect(after.pending).toBeNull();
    expect(after.phase).toBe("discard");
  });
});
