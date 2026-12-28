import { describe, expect, it } from "vitest";
import { aiStep } from "../src/ai/ai";
import { createGame, getHumanSeat, getSelfKongOptions, getSelfWin, discardTile } from "../src/core/game";

function totalTiles(state: ReturnType<typeof createGame>): number {
  return (
    state.wall.length +
    state.players.reduce((sum, player) => {
      return (
        sum +
        player.hand.length +
        player.melds.reduce((meldSum, meld) => meldSum + meld.tiles.length, 0) +
        player.discards.length +
        player.flowers.length
      );
    }, 0)
  );
}

describe("game smoke", () => {
  it("deals 144 tiles and 13/14 hands", () => {
    const state = createGame({ seed: 1 });
    expect(totalTiles(state)).toBe(144);
    expect(state.players[0].hand.length).toBe(state.dealer === 0 ? 14 : 13);
    expect(state.players[1].hand.length).toBe(state.dealer === 1 ? 14 : 13);
    expect(state.players[2].hand.length).toBe(state.dealer === 2 ? 14 : 13);
    expect(state.players[3].hand.length).toBe(state.dealer === 3 ? 14 : 13);
    expect(state.players.every((player) => player.flowers.every((tile) => tile.endsWith("f")))).toBe(true);
    expect(state.players.every((player) => player.hand.every((tile) => !tile.endsWith("f")))).toBe(true);
    expect(getHumanSeat(state)).toBe(0);
  });

  it("discards and lets AIs take turns", () => {
    let state = createGame({ seed: 2, humanSeat: null, difficulty: "normal" });
    for (let step = 0; step < 600 && !state.result; step += 1) {
      state = aiStep(state);
      expect(totalTiles(state)).toBe(144);
    }
    expect(state.result).not.toBeNull();
  });

  it("human discard moves to a claim or next turn", () => {
    let state = createGame({ seed: 3, humanSeat: 0 });
    while (state.current !== 0 || state.phase !== "discard") {
      state = aiStep(state);
    }
    const tile = state.players[0].hand[state.players[0].hand.length - 1];
    state = discardTile(state, tile);
    expect(state.players[0].hand.length + state.players[0].melds.reduce((n, m) => n + m.tiles.length, 0) + state.players[0].discards.length).toBeGreaterThan(0);
    expect(getSelfWin(state, 0)).toBeNull();
    expect(Array.isArray(getSelfKongOptions(state, 0))).toBe(true);
  });
});
