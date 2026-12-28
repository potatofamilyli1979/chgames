import { describe, expect, it } from "vitest";
import { boardToFen, initialBoard } from "../src/core/board";
import { createGame, makeGameMove } from "../src/core/game";
import {
  DIFFICULTY_OPTIONS,
  findBestMove,
  optionsForDifficulty,
  type Difficulty,
} from "../src/ai/search";
import { encodeMove, square } from "../src/core/types";

describe("电脑棋手", () => {
  it("能找到一步将死", () => {
    const game = createGame("4k4/3P1P3/9/9/9/R8/9/9/9/3K5 w - - 0 1");
    const result = findBestMove(game.board, "red", { maxDepth: 2 });
    expect(result.move).not.toBeNull();
    expect(game.legalMoves).toContain(result.move);
    const next = makeGameMove(game, result.move as number);
    expect(next.status).toEqual({ type: "win", winner: "red", reason: "checkmate" });
  });

  it("能吃掉没有保护的车", () => {
    const game = createGame("3k5/9/9/9/9/r3R4/9/9/9/5K3 w - - 0 1");
    const result = findBestMove(game.board, "red", { maxDepth: 3 });
    expect(result.move).toBe(encodeMove(square(5, 4), square(5, 0)));
  });

  it("被将军时只能走合法应将着法", () => {
    const game = createGame("3k5/9/9/9/9/9/9/9/9/4K3r w - - 0 1");
    expect(game.check).toBe(true);
    expect(game.legalMoves).toEqual([encodeMove(square(9, 4), square(8, 4))]);
    const result = findBestMove(game.board, "red", { maxDepth: 2 });
    expect(result.move).toBe(game.legalMoves[0]);
  });

  it("搜索不会修改传入的棋盘", () => {
    const board = initialBoard();
    const before = boardToFen(board);
    findBestMove(board, "red", { maxDepth: 2 });
    expect(boardToFen(board)).toBe(before);
  });

  it("三档难度都返回合法着法", () => {
    expect(DIFFICULTY_OPTIONS.map((item) => item.id)).toEqual(["easy", "normal", "hard"]);
    for (const difficulty of ["easy", "normal", "hard"] as Difficulty[]) {
      const options = optionsForDifficulty(difficulty);
      expect(options.maxDepth).toBeGreaterThanOrEqual(2);
      const game = createGame();
      const result = findBestMove(game.board, "red", {
        ...options,
        timeMs: 500,
        random: () => 0.5,
      });
      expect(result.move).not.toBeNull();
      expect(game.legalMoves).toContain(result.move);
    }
  });

  it("电脑与电脑整局模拟能够走到终局", () => {
    let game = createGame();
    let plies = 0;
    while (game.status.type === "playing" && plies < 200) {
      const result = findBestMove(game.board, game.turn, {
        maxDepth: 2,
        timeMs: 500,
      });
      expect(result.move).not.toBeNull();
      game = makeGameMove(game, result.move as number);
      plies += 1;
    }
    expect(game.status.type).not.toBe("playing");
    expect(plies).toBeGreaterThan(1);
    expect(game.notations).toHaveLength(plies);
  });
});
