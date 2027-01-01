import { findWinningLine, isBoardFull, isPlayableVertex, otherColor, type IllegalMoveReason } from "./board";
import {
  BLACK,
  BOARD_SIZE,
  WHITE,
  type Color,
  type GameResult,
  type GameSnapshot,
  type GameState,
  type MoveRecord,
  type Stone,
} from "./types";

export class IllegalMoveError extends Error {
  readonly reason: IllegalMoveReason;

  constructor(reason: IllegalMoveReason) {
    super(`不能落子：${reason}`);
    this.name = "IllegalMoveError";
    this.reason = reason;
  }
}

function snapshotOf(state: GameState): GameSnapshot {
  const { past, ...snapshot } = state;
  void past;
  return snapshot;
}

export function createGame(size: number = BOARD_SIZE): GameState {
  const board: Stone[] = new Array<Stone>(size * size).fill(0);
  return {
    size,
    board,
    turn: BLACK,
    lastMove: null,
    moves: [],
    phase: "playing",
    winningLine: [],
    resignedBy: null,
    result: null,
    past: [],
  };
}

export function isLegalMove(state: GameState, vertex: number): boolean {
  return isPlayableVertex(state, vertex) === null;
}

export function legalMoveList(state: GameState): number[] {
  if (state.phase !== "playing") return [];
  const moves: number[] = [];
  for (let vertex = 0; vertex < state.board.length; vertex += 1) {
    if (state.board[vertex] === 0) moves.push(vertex);
  }
  return moves;
}

/**
 * 落一子。无禁手规则：落子后横/竖/斜出现 5 子或以上连珠即胜；
 * 棋盘填满仍无五连则和棋。非法落子抛出 IllegalMoveError。
 */
export function playMove(state: GameState, vertex: number): GameState {
  const illegal = isPlayableVertex(state, vertex);
  if (illegal) throw new IllegalMoveError(illegal);

  const color = state.turn;
  const board = state.board.slice();
  board[vertex] = color;
  const winningLine = findWinningLine(board, state.size, vertex, color) ?? [];
  const record: MoveRecord = { color, vertex };
  const moves = [...state.moves, record];
  const past = [...state.past, snapshotOf(state)];

  if (winningLine.length > 0) {
    const result: GameResult = { winner: color, method: "five", winningLine };
    return {
      ...state,
      board,
      turn: otherColor(color),
      lastMove: vertex,
      moves,
      phase: "ended",
      winningLine,
      result,
      past,
    };
  }

  if (isBoardFull(board)) {
    const result: GameResult = { winner: null, method: "draw", winningLine: [] };
    return {
      ...state,
      board,
      turn: otherColor(color),
      lastMove: vertex,
      moves,
      phase: "ended",
      winningLine: [],
      result,
      past,
    };
  }

  return {
    ...state,
    board,
    turn: otherColor(color),
    lastMove: vertex,
    moves,
    phase: "playing",
    winningLine: [],
    result: null,
    past,
  };
}

export function undoMove(state: GameState): GameState {
  const previous = state.past[state.past.length - 1];
  if (!previous) return state;
  return { ...previous, past: state.past.slice(0, -1) };
}

export function resignGame(state: GameState, color: Color): GameState {
  if (state.phase === "ended") return state;
  const result: GameResult = {
    winner: otherColor(color),
    method: "resign",
    winningLine: [],
  };
  return {
    ...state,
    phase: "ended",
    winningLine: [],
    resignedBy: color,
    result,
    past: [...state.past, snapshotOf(state)],
  };
}

/** 供界面/测试读取：当前局面是否已经结束。 */
export function isGameOver(state: GameState): boolean {
  return state.phase === "ended";
}

/** 供 README/测试使用：棋子颜色对应的中文名称。 */
export function colorName(color: Color): string {
  return color === BLACK ? "黑方" : color === WHITE ? "白方" : "空";
}
