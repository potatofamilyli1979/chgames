import { describe, expect, it } from "vitest";
import { aiIntent, aiStep } from "../src/ai/ai";
import { MAX_LEVEL, MAX_ROUNDS, PROPERTY_TILES, solventSeats } from "../src/core/board";
import { createGame } from "../src/core/game";
import { isEventCardId } from "../src/core/events";
import type { Difficulty, GameState } from "../src/core/types";

function simulate(seed: number, difficulty: Difficulty): { state: GameState; steps: number } {
  let state = createGame({ seed, difficulty, humanSeat: null });
  let steps = 0;
  while (!state.result && steps < 20_000) {
    const next = aiStep(state);
    expect(next).not.toBe(state);
    state = next;
    steps += 1;
    expect(state.round).toBeLessThanOrEqual(MAX_ROUNDS);
    expect(state.log.length).toBeLessThanOrEqual(200);
    expect(state.players.every((player) => player.cash >= 0)).toBe(true);
    const deck = [...state.eventDeck, ...state.eventDiscard];
    expect(deck).toHaveLength(23);
    expect(new Set(deck).size).toBe(23);
    expect(deck.every(isEventCardId)).toBe(true);
    for (const [key, property] of Object.entries(state.ownership)) {
      const tile = PROPERTY_TILES.find((item) => item.index === Number(key));
      expect(tile).toBeDefined();
      expect(property.level).toBeGreaterThanOrEqual(1);
      expect(property.level).toBeLessThanOrEqual(MAX_LEVEL);
      expect(state.players[property.owner].bankrupt).toBe(false);
    }
    for (const player of state.players) {
      if (player.bankrupt) {
        expect(player.cash).toBe(0);
        expect(
          Object.values(state.ownership).some((property) => property.owner === player.seat),
        ).toBe(false);
      }
    }
  }
  return { state, steps };
}

describe("三档电脑整局模拟", () => {
  const outcomes: Record<Difficulty, { bankruptcy: number; rounds: number }> = {
    easy: { bankruptcy: 0, rounds: 0 },
    normal: { bankruptcy: 0, rounds: 0 },
    hard: { bankruptcy: 0, rounds: 0 },
  };

  for (const difficulty of ["easy", "normal", "hard"] as const) {
    it(`${difficulty} 难度多组种子都能合法结束并保持不变量`, () => {
      for (let seed = 1; seed <= 12; seed += 1) {
        const { state, steps } = simulate(seed + (difficulty === "normal" ? 100 : difficulty === "hard" ? 200 : 0), difficulty);
        expect(state.result).not.toBeNull();
        expect(state.phase).toBe("ended");
        expect(steps).toBeLessThan(20_000);
        expect(state.result?.winner).toBeTypeOf("number");
        expect(state.result?.ranking).toHaveLength(4);
        expect(state.result?.ranking.reduce((sum, row) => sum + row.seat, 0)).toBe(0 + 1 + 2 + 3);
        expect(state.result?.ranking.map((row) => row.seat).sort()).toEqual([0, 1, 2, 3]);
        outcomes[difficulty][state.result!.kind] += 1;
        if (state.result!.kind === "bankruptcy") {
          expect(solventSeats(state)).toHaveLength(1);
          expect(state.result!.winner).toBe(solventSeats(state)[0]);
        } else {
          expect(state.result!.winner).toBe(
            state.result!.ranking.slice().sort((a, b) => b.netWorth - a.netWorth)[0].seat,
          );
        }
        expect(state.players.every((player) => !player.isHuman)).toBe(true);
      }
    }, 120_000);
  }

  it("三种难度合计覆盖破产与轮次结算两种结局", () => {
    const kinds = new Set<string>();
    for (const difficulty of ["easy", "normal", "hard"] as const) {
      if (outcomes[difficulty].bankruptcy > 0) kinds.add("bankruptcy");
      if (outcomes[difficulty].rounds > 0) kinds.add("rounds");
    }
    expect([...kinds].sort()).toEqual(["bankruptcy", "rounds"]);
  });

  it("同一 seed、难度与角色下整局完全可复现", () => {
    const first = simulate(7, "normal");
    const second = simulate(7, "normal");
    expect(second.state.result).toEqual(first.state.result);
    expect(second.steps).toBe(first.steps);
    expect(second.state.log).toEqual(first.state.log);
    expect(second.state.rngState).toBe(first.state.rngState);
    expect(second.state.ownership).toEqual(first.state.ownership);
    expect(second.state.players.map((player) => player.cash)).toEqual(
      first.state.players.map((player) => player.cash),
    );
  });

  it("人类回合不会被自动推进，电脑意图与阶段对应", () => {
    const state = createGame({ seed: 5, humanSeat: 0, humanCharacterId: "songjiang" });
    expect(aiStep(state)).toBe(state);
    expect(aiIntent(state)).toBe("roll");
    const aiState = createGame({ seed: 5, humanSeat: null });
    expect(aiIntent(aiState)).toBe("roll");
  });
});
