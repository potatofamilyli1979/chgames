import { INITIAL_FEN, parseFen, positionKey } from "./board";
import { generateLegalMoves, isKingInCheck, playMoveOnBoard } from "./moves";
import { moveToChineseNotation } from "./notation";
import {
  type Board,
  type Move,
  type Position,
  type Side,
  moveFrom,
  moveTo,
  otherSide,
} from "./types";

export type GameStatus =
  | { type: "playing" }
  | {
      type: "win";
      winner: Side;
      reason: "checkmate" | "stalemate" | "perpetual-check";
    }
  | { type: "draw"; reason: "repetition" | "move-rule" };

/**
 * 一局棋的完整快照。每次落子都会生成一个新快照，并通过 parent 串成历史，
 * 所以悔棋只需要回到 parent，不需要重新演算。
 */
export interface GameState {
  board: Board;
  turn: Side;
  legalMoves: Move[];
  /** 当前轮到走棋的一方是否正被将军。 */
  check: boolean;
  status: GameStatus;
  moves: Move[];
  notations: string[];
  /** 发起这局棋时的行棋方，用于判断长将时每一步是谁走的。 */
  initialTurn: Side;
  /** 连续未吃子的半回合数，达到 120 即 60 回合无吃子判和。 */
  halfmoveClock: number;
  /** 每个历史局面的 key（棋盘 + 行棋方），用于三次重复检测。 */
  positions: string[];
  /** 每个历史局面中，轮到走棋的一方是否被将军。 */
  checks: boolean[];
  parent: GameState | null;
}

const MOVE_RULE_PLIES = 120;

function terminalStatus(legalMoves: Move[], check: boolean, turn: Side): GameStatus | null {
  if (legalMoves.length > 0) return null;
  return {
    type: "win",
    winner: otherSide(turn),
    reason: check ? "checkmate" : "stalemate",
  };
}

/**
 * 三次重复局面：默认和棋；若其中一方在重复循环里每一步都在将军，
 * 按“长将判负”处理（双方都长将则仍按和棋）。
 */
function repetitionStatus(
  positions: string[],
  checks: boolean[],
  initialTurn: Side,
): GameStatus {
  const currentIndex = positions.length - 1;
  const key = positions[currentIndex];
  const previousIndex = positions.lastIndexOf(key, currentIndex - 1);
  if (previousIndex < 0) return { type: "playing" };

  const movesBy: Record<Side, number> = { red: 0, black: 0 };
  const checksBy: Record<Side, number> = { red: 0, black: 0 };
  for (let i = previousIndex; i < currentIndex; i += 1) {
    const mover = i % 2 === 0 ? initialTurn : otherSide(initialTurn);
    movesBy[mover] += 1;
    // checks[i + 1] 表示走完第 i 步后，轮到走棋的一方被将军，
    // 也就是第 i 步的走子方刚刚将军。
    if (checks[i + 1]) checksBy[mover] += 1;
  }

  const perpetual: Side[] = [];
  for (const side of ["red", "black"] as const) {
    if (movesBy[side] > 0 && checksBy[side] === movesBy[side]) perpetual.push(side);
  }
  if (perpetual.length === 1) {
    return { type: "win", winner: otherSide(perpetual[0]), reason: "perpetual-check" };
  }
  return { type: "draw", reason: "repetition" };
}

function buildInitialState(position: Position, halfmoveClock: number): GameState {
  const { board, turn } = position;
  const legalMoves = generateLegalMoves(board, turn);
  const check = isKingInCheck(board, turn);
  const positions = [positionKey(board, turn)];
  const checks = [check];
  let status: GameStatus = terminalStatus(legalMoves, check, turn) ??
    (halfmoveClock >= MOVE_RULE_PLIES ? { type: "draw", reason: "move-rule" } : { type: "playing" });
  // 初始局面若有重复历史（目前 FEN 不带历史），无需处理；保留结构以便扩展。
  if (status.type === "playing" && positions.length >= 3) {
    status = repetitionStatus(positions, checks, turn);
  }
  return {
    board,
    turn,
    legalMoves,
    check,
    status,
    moves: [],
    notations: [],
    initialTurn: turn,
    halfmoveClock,
    positions,
    checks,
    parent: null,
  };
}

/** 创建新棋局；可传入 FEN 用于测试或残局。 */
export function createGame(fen: string = INITIAL_FEN): GameState {
  const parsed = parseFen(fen);
  return buildInitialState({ board: parsed.board, turn: parsed.turn }, parsed.halfmoveClock);
}

/**
 * 落子。会校验该走法是否在当前合法走法里；非法走法抛错。
 * 返回新快照，不修改原状态。
 */
export function makeGameMove(state: GameState, move: Move): GameState {
  if (!state.legalMoves.includes(move)) {
    throw new Error(`非法走法：${moveFrom(move)} -> ${moveTo(move)}`);
  }
  const board = state.board.slice();
  const captured = playMoveOnBoard(board, move);
  const turn = otherSide(state.turn);
  const notation = moveToChineseNotation(state.board, move);
  const legalMoves = generateLegalMoves(board, turn);
  const check = isKingInCheck(board, turn);
  const moves = [...state.moves, move];
  const notations = [...state.notations, notation];
  const positions = [...state.positions, positionKey(board, turn)];
  const checks = [...state.checks, check];
  const halfmoveClock = captured !== 0 ? 0 : state.halfmoveClock + 1;

  let status: GameStatus = terminalStatus(legalMoves, check, turn) ?? { type: "playing" };

  if (status.type === "playing") {
    const key = positions[positions.length - 1];
    let occurrences = 0;
    for (const item of positions) if (item === key) occurrences += 1;
    if (occurrences >= 3) {
      status = repetitionStatus(positions, checks, state.initialTurn);
    } else if (halfmoveClock >= MOVE_RULE_PLIES) {
      status = { type: "draw", reason: "move-rule" };
    }
  }

  return {
    board,
    turn,
    legalMoves,
    check,
    status,
    moves,
    notations,
    initialTurn: state.initialTurn,
    halfmoveClock,
    positions,
    checks,
    parent: state,
  };
}

/** 悔棋：返回上一步快照；已经在开局则返回 null。 */
export function undoGameMove(state: GameState): GameState | null {
  return state.parent;
}

/** 终局文字说明，用于界面和测试。 */
export function describeStatus(status: GameStatus): string {
  if (status.type === "playing") return "对局进行中";
  if (status.type === "draw") {
    return status.reason === "repetition"
      ? "和棋 · 三次重复局面"
      : "和棋 · 60 回合无吃子";
  }
  const winner = status.winner === "red" ? "红方" : "黑方";
  if (status.reason === "checkmate") return `${winner}胜 · 将死`;
  if (status.reason === "stalemate") return `${winner}胜 · 困毙`;
  return `${winner}胜 · 长将判负`;
}

export function isGameOver(state: GameState): boolean {
  return state.status.type !== "playing";
}

export function lastMove(state: GameState): Move | null {
  return state.moves.length > 0 ? state.moves[state.moves.length - 1] : null;
}

export function copyPosition(state: GameState): Position {
  return { board: state.board.slice(), turn: state.turn };
}
