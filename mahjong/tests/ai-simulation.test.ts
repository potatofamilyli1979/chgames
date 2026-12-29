import { describe, expect, it } from "vitest";
import { aiStep } from "../src/ai/ai";
import { createGame, STARTING_SCORE } from "../src/core/game";
import type { GameState } from "../src/core/types";

function totalTiles(state: GameState): number {
  return (
    state.wall.length +
    state.players.reduce(
      (sum, player) =>
        sum +
        player.hand.length +
        player.flowers.length +
        player.discards.length +
        player.melds.reduce((meldSum, meld) => meldSum + meld.tiles.length, 0),
      0,
    )
  );
}

function playAllAi(seed: number): { state: GameState; steps: number } {
  let state = createGame({ seed, humanSeat: null, difficulty: "normal" });
  let steps = 0;
  while (!state.result && steps < 5000) {
    const next = aiStep(state);
    expect(next).not.toBe(state);
    expect(totalTiles(next)).toBe(144);
    state = next;
    steps += 1;
    // 每个动作后，所有手牌/副露/牌河/花牌总和必须仍为 144。
  }
  return { state, steps };
}

describe("四家 AI 整局模拟", () => {
  it("多组种子都能合法结束，牌数守恒且总分等于四家起手分", () => {
    const outcomes: string[] = [];
    let wins = 0;
    let draws = 0;
    let totalMelds = 0;
    const meldKinds = new Set<string>();
    for (let seed = 1; seed <= 24; seed += 1) {
      const { state, steps } = playAllAi(seed);
      expect(state.result).not.toBeNull();
      expect(["win", "draw"]).toContain(state.result!.kind);
      expect(steps).toBeLessThan(5000);
      expect(state.players.every((player) => !player.isHuman)).toBe(true);
      if (state.result!.kind === "win") {
        wins += 1;
        expect(state.result!.winner).not.toBeNull();
        expect(state.result!.winKind).not.toBeNull();
        expect(state.result!.evaluation?.canWin).toBe(true);
        expect(state.result!.evaluation?.fans.length).toBeGreaterThan(0);
      } else {
        draws += 1;
        expect(state.result!.winner).toBeNull();
        expect(state.result!.deltas).toEqual([0, 0, 0, 0]);
      }
      expect(state.result!.deltas.reduce((sum, value) => sum + value, 0)).toBe(0);
      expect(state.result!.scores.reduce((sum, value) => sum + value, 0)).toBe(
        STARTING_SCORE * 4,
      );
      for (const player of state.players) {
        totalMelds += player.melds.length;
        for (const meld of player.melds) meldKinds.add(meld.kind);
      }
      outcomes.push(`${seed}:${state.result!.kind}:${state.result!.winner ?? "-"}:${steps}`);
    }
    // 24 个种子应同时覆盖和牌与流局，避免“只会一种结局”的假测试。
    expect(wins).toBeGreaterThan(0);
    expect(draws).toBeGreaterThan(0);
    expect(totalMelds).toBeGreaterThan(0);
    expect([...meldKinds]).toEqual(expect.arrayContaining(["chi", "peng", "gang"]));
    // 方便排查随机结果；这些结果由状态机固定，不应随运行环境改变。
    expect(outcomes.length).toBe(24);
  }, 60_000);

  it("同一随机种子和难度可以复现同一局", () => {
    const first = playAllAi(7);
    const second = playAllAi(7);
    expect(second.state.result).toEqual(first.state.result);
    expect(second.steps).toBe(first.steps);
    expect(second.state.log).toEqual(first.state.log);
    expect(second.state.players.map((player) => player.hand)).toEqual(
      first.state.players.map((player) => player.hand),
    );
    expect(second.state.rngState).toBe(first.state.rngState);
  });
});
