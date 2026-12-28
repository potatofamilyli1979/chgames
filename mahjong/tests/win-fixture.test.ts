import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { declareWin, getSelfWin } from "../src/core/game";
import type { GameState } from "../src/core/types";
import { isGameState } from "../src/persistence";

describe("浏览器结算测试夹具", () => {
  const fixture = JSON.parse(
    readFileSync(resolve(process.cwd(), "tests/fixtures/win-state.json"), "utf8"),
  ) as GameState;

  it("是合法的 144 张牌未完成存档", () => {
    expect(isGameState(fixture)).toBe(true);
    expect(fixture.players[0].hand).toHaveLength(14);
    expect(fixture.players[0].flowers).toEqual(["1f", "2f"]);
  });

  it("恢复后人类可以直接自摸，结算含清龙、不求人和两张花牌", () => {
    expect(fixture.phase).toBe("discard");
    const evaluation = getSelfWin(fixture, 0);
    expect(evaluation).not.toBeNull();
    expect(evaluation!.fans.some((fan) => fan.name === "清龙")).toBe(true);
    // 门前清自摸由“不求人”替代“门前清 + 自摸”，符合 MCR 排除规则。
    expect(evaluation!.fans.some((fan) => fan.name === "不求人")).toBe(true);
    expect(evaluation!.fans.some((fan) => fan.name === "自摸")).toBe(false);
    expect(evaluation!.flowerCount).toBe(2);
    const finished = declareWin(fixture, 0);
    expect(finished.result?.kind).toBe("win");
    expect(finished.result?.winKind).toBe("self-draw");
    expect(finished.result?.deltas[0]).toBeGreaterThan(0);
  });
});
