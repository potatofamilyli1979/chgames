import { describe, expect, it } from "vitest";
import {
  findWinningLine,
  isBoardFull,
} from "../src/core/board";
import {
  colorName,
  createGame,
  IllegalMoveError,
  isLegalMove,
  legalMoveList,
  playMove,
  resignGame,
  undoMove,
} from "../src/core/game";
import {
  BLACK,
  BOARD_SIZE,
  WHITE,
  type GameState,
  type Stone,
} from "../src/core/types";
import { line, positionWithStones } from "./helpers";

function play(state: GameState, row: number, col: number): GameState {
  return playMove(state, row * state.size + col);
}

describe("五子棋规则核心", () => {
  it("默认 15 路空盘，黑先，手数为 0", () => {
    const game = createGame();
    expect(game.size).toBe(BOARD_SIZE);
    expect(game.size).toBe(15);
    expect(game.board).toHaveLength(225);
    expect(game.turn).toBe(BLACK);
    expect(game.moves).toEqual([]);
    expect(game.phase).toBe("playing");
    expect(game.result).toBeNull();
    expect(game.winningLine).toEqual([]);
    expect(game.resignedBy).toBeNull();
    expect(legalMoveList(game)).toHaveLength(225);
    expect(isLegalMove(game, 112)).toBe(true);
  });

  it("落子记录颜色与坐标，之后轮到对方", () => {
    const game = play(createGame(), 7, 7);
    expect(game.board[7 * 15 + 7]).toBe(BLACK);
    expect(game.turn).toBe(WHITE);
    expect(game.moves).toEqual([{ color: BLACK, vertex: 112 }]);
    expect(game.lastMove).toBe(112);
    expect(game.phase).toBe("playing");
    const second = play(game, 7, 8);
    expect(second.board[7 * 15 + 8]).toBe(WHITE);
    expect(second.turn).toBe(BLACK);
    expect(second.moves).toHaveLength(2);
  });

  it("禁止落在已有棋子、越界或对局结束后落子", () => {
    const game = play(createGame(), 7, 7);
    expect(() => play(game, 7, 7)).toThrow(IllegalMoveError);
    expect(() => playMove(game, -1)).toThrow(IllegalMoveError);
    expect(() => playMove(game, 225)).toThrow(IllegalMoveError);
    expect(() => playMove(game, 1.5)).toThrow(IllegalMoveError);
    const four = positionWithStones(15, line(7, 7, 0, 1, 4, BLACK), BLACK);
    const won = play(four, 7, 11);
    expect(won.phase).toBe("ended");
    expect(() => playMove(won, 0)).toThrow(IllegalMoveError);
  });

  it("横、竖、两种斜线五连都判胜，并把整条连珠写进结果", () => {
    const directions: Array<[number, number]> = [
      [0, 1],
      [1, 0],
      [1, 1],
      [1, -1],
    ];
    for (const [dr, dc] of directions) {
      const positions = line(7, 7, dr, dc, 4, BLACK);
      const state = positionWithStones(15, positions, BLACK);
      const lastRow = 7 + dr * 4;
      const lastCol = 7 + dc * 4;
      const next = play(state, lastRow, lastCol);
      expect(next.phase).toBe("ended");
      expect(next.result?.method).toBe("five");
      expect(next.result?.winner).toBe(BLACK);
      expect(next.result?.winningLine).toHaveLength(5);
      expect(next.winningLine).toHaveLength(5);
      expect(next.board[lastRow * 15 + lastCol]).toBe(BLACK);
    }
  });

  it("只有四连不判胜；长连（六子）在无禁手下同样算胜", () => {
    const four = positionWithStones(15, line(7, 7, 0, 1, 4, BLACK), BLACK);
    const stillPlaying = play(four, 6, 6);
    expect(stillPlaying.phase).toBe("playing");
    expect(stillPlaying.winningLine).toEqual([]);

    const five = positionWithStones(15, line(7, 7, 0, 1, 5, BLACK), BLACK);
    const overline = play(five, 7, 6); // 6..11 共六子
    expect(overline.phase).toBe("ended");
    expect(overline.result?.method).toBe("five");
    expect(overline.result?.winner).toBe(BLACK);
    expect(overline.result?.winningLine).toHaveLength(6);
    expect(overline.result?.winningLine).toEqual([111, 112, 113, 114, 115, 116]);
  });

  it("白方五连同样获胜，胜负与最后一手颜色一致", () => {
    const state = positionWithStones(15, line(2, 2, 1, 1, 4, WHITE), WHITE);
    const won = play(state, 6, 6);
    expect(won.result?.winner).toBe(WHITE);
    expect(won.result?.method).toBe("five");
    expect(won.turn).toBe(BLACK);
  });

  it("4×4 小盘填满且无五连时判和棋", () => {
    // 4 路不可能出现五连；按合法顺序填满 16 个点。
    const size = 4;
    let game = createGame(size);
    for (let row = 0; row < size; row += 1) {
      for (let col = 0; col < size; col += 1) {
        game = play(game, row, col);
      }
    }
    expect(game.moves).toHaveLength(16);
    expect(isBoardFull(game.board)).toBe(true);
    expect(game.phase).toBe("ended");
    expect(game.result?.method).toBe("draw");
    expect(game.result?.winner).toBeNull();
    expect(game.winningLine).toEqual([]);
    expect(() => playMove(game, 0)).toThrow(IllegalMoveError);
  });

  it("悔棋恢复盘面、轮次、最后一手与结果；空盘悔棋不变", () => {
    const start = createGame();
    expect(undoMove(start)).toBe(start);
    const first = play(start, 7, 7);
    const second = play(first, 7, 8);
    const back = undoMove(second);
    expect(back.board).toEqual(first.board);
    expect(back.moves).toEqual(first.moves);
    expect(back.turn).toBe(WHITE);
    expect(back.lastMove).toBe(first.lastMove);
    const empty = undoMove(back);
    expect(empty.board).toEqual(start.board);
    expect(empty.moves).toEqual([]);
    expect(empty.turn).toBe(BLACK);
    expect(empty.lastMove).toBeNull();
  });

  it("悔棋能撤回胜负/认输后的状态（核心层），但界面会禁用结束对局悔棋", () => {
    const positions = line(7, 7, 0, 1, 4, BLACK);
    const state = positionWithStones(15, positions, BLACK);
    const won = play(state, 7, 11);
    expect(won.phase).toBe("ended");
    const undone = undoMove(won);
    expect(undone.phase).toBe("playing");
    expect(undone.result).toBeNull();
    expect(undone.winningLine).toEqual([]);
    expect(undone.board[7 * 15 + 11]).toBe(0);

    const fresh = play(createGame(), 7, 7);
    const resigned = resignGame(fresh, BLACK);
    expect(resigned.phase).toBe("ended");
    expect(resigned.result?.method).toBe("resign");
    expect(resigned.result?.winner).toBe(WHITE);
    expect(resigned.resignedBy).toBe(BLACK);
    expect(resigned.moves).toHaveLength(1);
  });

  it("认输不改动棋盘和手数，重复认输/结束后的落子被拒绝", () => {
    const state = play(play(createGame(), 3, 3), 4, 4);
    const blackResigns = resignGame(state, BLACK);
    expect(blackResigns.result).toEqual({
      winner: WHITE,
      method: "resign",
      winningLine: [],
    });
    expect(blackResigns.moves).toHaveLength(2);
    expect(blackResigns.board).toEqual(state.board);
    expect(resignGame(blackResigns, WHITE)).toBe(blackResigns);
    expect(() => playMove(blackResigns, 0)).toThrow(IllegalMoveError);
  });

  it("findWinningLine 能识别经过指定点的整条连珠，不足五子返回 null", () => {
    const board: Stone[] = new Array<Stone>(225).fill(0);
    for (const col of [3, 4, 5, 6]) board[7 * 15 + col] = BLACK;
    expect(findWinningLine(board, 15, 7 * 15 + 6, BLACK)).toBeNull();
    board[7 * 15 + 7] = BLACK;
    expect(findWinningLine(board, 15, 7 * 15 + 7, BLACK)).toEqual([
      7 * 15 + 3,
      7 * 15 + 4,
      7 * 15 + 5,
      7 * 15 + 6,
      7 * 15 + 7,
    ]);
    board[7 * 15 + 7] = WHITE;
    expect(findWinningLine(board, 15, 7 * 15 + 7, WHITE)).toBeNull();
  });

  it("颜色名称与基础辅助函数", () => {
    expect(colorName(BLACK)).toBe("黑方");
    expect(colorName(WHITE)).toBe("白方");
    const empty = createGame();
    expect(isBoardFull(empty.board)).toBe(false);
    expect(isLegalMove(empty, 0)).toBe(true);
  });
});
