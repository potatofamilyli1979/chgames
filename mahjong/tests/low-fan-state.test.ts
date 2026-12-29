import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { getSelfWin, getSelfWinEvaluation } from "../src/core/game";
import type { GameState } from "../src/core/types";
import { isGameState } from "../src/persistence";

describe("已成和但不足八番的提示夹具", () => {
  const fixture = JSON.parse(
    readFileSync(resolve(process.cwd(), "tests/fixtures/low-fan-state.json"), "utf8"),
  ) as GameState;

  it("截图中这手牌自摸时牌型成和，但只有 3 番（不含花牌）", () => {
    expect(isGameState(fixture)).toBe(true);
    expect(fixture.players[0].discards).toHaveLength(18);
    const evaluation = getSelfWinEvaluation(fixture, 0);
    expect(evaluation?.shapeValid).toBe(true);
    expect(evaluation?.nonFlowerFan).toBe(3);
    expect(evaluation?.flowerCount).toBe(0);
    expect(evaluation?.canWin).toBe(false);
    expect(evaluation?.fans.map((fan) => fan.name)).toEqual(
      expect.arrayContaining(["连六", "无字", "自摸"]),
    );
    expect(getSelfWin(fixture, 0)).toBeNull();
  });

  it("操作栏会显示起和番提示，而不是只留下打牌按钮", () => {
    const app = readFileSync(resolve(process.cwd(), "src/App.tsx"), "utf8");
    const css = readFileSync(resolve(process.cwd(), "src/styles.css"), "utf8");
    expect(app).toContain("getSelfWinEvaluation");
    expect(app).toContain('data-testid="fan-hint"');
    expect(app).toContain("牌型已成和：起和番");
    expect(app).toContain("需 8 番");
    expect(app).toContain("花牌另加");
    expect(css).toContain(".mj-actions__fan-hint");
    expect(css).toContain(".mj-own > .mj-actions .mj-actions__fan-hint");
    expect(css).toContain("display: inline");
  });
});
