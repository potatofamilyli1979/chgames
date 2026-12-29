import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  createGame,
  createNextHand,
  declareWin,
  isMatchOver,
  resetToNewGame,
  STARTING_SCORE,
} from "../src/core/game";
import type { GameState } from "../src/core/types";

function winFixture(): GameState {
  return JSON.parse(
    readFileSync(resolve(process.cwd(), "tests/fixtures/win-state.json"), "utf8"),
  ) as GameState;
}

describe("整场计分：起手 1000 分，任一家输光即结束", () => {
  it("新开一场时四家都是 1000 分", () => {
    const state = createGame({ seed: 1, humanSeat: 0 });
    expect(STARTING_SCORE).toBe(1000);
    expect(state.players.map((player) => player.score)).toEqual([
      1000, 1000, 1000, 1000,
    ]);
    expect(state.result).toBeNull();
    expect(isMatchOver(state)).toBe(false);
  });

  it("正常和牌后只要四家都还有分，整场继续", () => {
    const state = winFixture();
    const finished = declareWin(state, 0);
    expect(finished.result?.kind).toBe("win");
    expect(finished.result!.scores.every((score) => score > 0)).toBe(true);
    expect(isMatchOver(finished)).toBe(false);
    const next = createNextHand(finished, { seed: 3 });
    expect(next.players.map((player) => player.score)).toEqual(
      finished.result!.scores,
    );
    expect(next.handNumber).toBe(finished.handNumber + 1);
  });

  it("任一家降到 0 分或以下时整场结束", () => {
    const state = winFixture();
    state.players[1].score = 1;
    const finished = declareWin(state, 0);
    expect(finished.result!.scores[1]).toBeLessThanOrEqual(0);
    expect(isMatchOver(finished)).toBe(true);
  });

  it("整场重开回到每人 1000 分", () => {
    const state = winFixture();
    state.players[1].score = 1;
    const finished = declareWin(state, 0);
    expect(isMatchOver(finished)).toBe(true);
    const reset = resetToNewGame(finished, 9);
    expect(reset.players.map((player) => player.score)).toEqual([
      1000, 1000, 1000, 1000,
    ]);
    expect(reset.handNumber).toBe(1);
    expect(reset.result).toBeNull();
    expect(isMatchOver(reset)).toBe(false);
  });
});
