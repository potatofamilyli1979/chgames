import { boardKey, groupAt, simulateMove, type IllegalMoveReason } from "./board";
import { computeScore, resultFromScore } from "./scoring";
import {
  BLACK,
  DEFAULT_KOMI,
  WHITE,
  type BoardSize,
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

export function createGame(size: BoardSize, komi: number = DEFAULT_KOMI): GameState {
  const board: Stone[] = new Array<Stone>(size * size).fill(0);
  return {
    size,
    komi,
    board,
    turn: BLACK,
    captures: { black: 0, white: 0 },
    lastMove: null,
    passStreak: 0,
    phase: "playing",
    moves: [],
    positions: [boardKey(board)],
    deadStones: [],
    result: null,
    past: [],
  };
}

export function isLegalMove(state: GameState, vertex: number): boolean {
  return simulateMove(state, vertex).legal;
}

export function legalMoveList(state: GameState): number[] {
  if (state.phase !== "playing") return [];
  const total = state.size * state.size;
  const moves: number[] = [];
  for (let vertex = 0; vertex < total; vertex += 1) {
    if (state.board[vertex] !== 0) continue;
    if (simulateMove(state, vertex).legal) moves.push(vertex);
  }
  return moves;
}

/**
 * 走一手棋：落子或停一手（vertex 为 null）。
 * 非法落子抛出 IllegalMoveError；停一手合法，连续两手停一手进入数目阶段。
 */
export function playMove(state: GameState, vertex: number | null): GameState {
  if (state.phase !== "playing") throw new IllegalMoveError("phase");
  const past = [...state.past, snapshotOf(state)];

  if (vertex === null) {
    const record: MoveRecord = {
      color: state.turn,
      vertex: null,
      captured: [],
      kind: "pass",
    };
    const passStreak = state.passStreak + 1;
    const finished = passStreak >= 2;
    return {
      ...state,
      turn: state.turn === BLACK ? WHITE : BLACK,
      lastMove: null,
      passStreak,
      phase: finished ? "scoring" : "playing",
      moves: [...state.moves, record],
      deadStones: [],
      past,
    };
  }

  const simulation = simulateMove(state, vertex);
  if (!simulation.legal || !simulation.board || !simulation.key) {
    throw new IllegalMoveError(simulation.reason ?? "out-of-range");
  }
  const captured = simulation.captured ?? [];
  const captures =
    state.turn === BLACK
      ? { ...state.captures, black: state.captures.black + captured.length }
      : { ...state.captures, white: state.captures.white + captured.length };
  const record: MoveRecord = {
    color: state.turn,
    vertex,
    captured,
    kind: "move",
  };
  return {
    ...state,
    board: simulation.board,
    turn: state.turn === BLACK ? WHITE : BLACK,
    captures,
    lastMove: vertex,
    passStreak: 0,
    moves: [...state.moves, record],
    positions: [...state.positions, simulation.key],
    deadStones: [],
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
  const record: MoveRecord = { color, vertex: null, captured: [], kind: "resign" };
  const result: GameResult = {
    winner: color === BLACK ? WHITE : BLACK,
    method: "resign",
    blackScore: 0,
    whiteScore: 0,
    margin: 0,
    blackArea: 0,
    whiteArea: 0,
    blackTerritory: 0,
    whiteTerritory: 0,
    komi: state.komi,
  };
  return {
    ...state,
    phase: "ended",
    moves: [...state.moves, record],
    result,
    past: [...state.past, snapshotOf(state)],
  };
}

/** 数目阶段确认：按当前死子标记结算并结束对局。 */
export function confirmScoring(state: GameState): GameState {
  if (state.phase !== "scoring") return state;
  const estimate = computeScore(state);
  return {
    ...state,
    phase: "ended",
    result: resultFromScore(estimate),
    past: [...state.past, snapshotOf(state)],
  };
}

/** 数目阶段点击棋子：整组切换活/死标记。 */
export function toggleDeadStone(state: GameState, vertex: number): GameState {
  if (state.phase !== "scoring") return state;
  const group = groupAt(state.board, state.size, vertex);
  if (!group) return state;
  const dead = new Set(state.deadStones);
  const allDead = group.stones.every((stone) => dead.has(stone));
  for (const stone of group.stones) {
    if (allDead) dead.delete(stone);
    else dead.add(stone);
  }
  return { ...state, deadStones: [...dead].sort((a, b) => a - b) };
}
