import { describe, expect, it } from "vitest";
import { createGame, playMove, resignGame } from "../src/core/game";
import { humanTurn, undoForMode } from "../src/core/session";
import { BLACK, WHITE, type GameState } from "../src/core/types";

function play(state: GameState, row: number, col: number): GameState {
  return playMove(state, row * state.size + col);
}

describe("人机/双人悔棋与行棋权", () => {
  it("本地双人悔棋只撤回一手", () => {
    const state = play(play(createGame(), 7, 7), 7, 8);
    const undo = undoForMode(state, "local");
    expect(undo.moves).toHaveLength(1);
    expect(undo.turn).toBe(WHITE);
  });

  it("人机模式在电脑思考中只撤回玩家刚落的一手", () => {
    const state = play(createGame(), 7, 7);
    expect(state.turn).toBe(WHITE);
    const undo = undoForMode(state, "ai");
    expect(undo.moves).toHaveLength(0);
    expect(undo.turn).toBe(BLACK);
    expect(undo.lastMove).toBeNull();
  });

  it("人机模式在电脑应手后撤回电脑与玩家各一手", () => {
    const state = play(play(createGame(), 7, 7), 7, 8);
    expect(state.turn).toBe(BLACK);
    const undo = undoForMode(state, "ai");
    expect(undo.moves).toHaveLength(0);
    expect(undo.turn).toBe(BLACK);
    expect(undo.board.every((stone) => stone === 0)).toBe(true);
  });

  it("人机模式连续三手时只撤回玩家最近一手", () => {
    const state = play(play(play(createGame(), 7, 7), 7, 8), 8, 8);
    expect(state.turn).toBe(WHITE);
    const undo = undoForMode(state, "ai");
    expect(undo.moves).toHaveLength(2);
    expect(undo.turn).toBe(BLACK);
  });

  it("对局结束后不提供悔棋", () => {
    const ended = resignGame(play(createGame(), 7, 7), BLACK);
    expect(undoForMode(ended, "ai")).toBe(ended);
    expect(undoForMode(ended, "local")).toBe(ended);
  });

  it("humanTurn：双人双方均可走，人机只有黑方可走，结束后不可走", () => {
    const initial = createGame();
    expect(humanTurn(initial, "local")).toBe(true);
    expect(humanTurn(initial, "ai")).toBe(true);
    const whiteToMove = play(initial, 7, 7);
    expect(humanTurn(whiteToMove, "ai")).toBe(false);
    expect(humanTurn(whiteToMove, "local")).toBe(true);
    const ended = resignGame(initial, BLACK);
    expect(humanTurn(ended, "local")).toBe(false);
    expect(humanTurn(ended, "ai")).toBe(false);
  });
});
