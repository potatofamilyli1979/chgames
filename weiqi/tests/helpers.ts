import { createGame, playMove } from "../src/core/game";
import { boardKey } from "../src/core/board";
import {
  BLACK,
  WHITE,
  type BoardSize,
  type Color,
  type GameState,
  type Stone,
} from "../src/core/types";

/** 用 X=黑、O=白、.=空 的字符画快速搭一个测试盘面（row 0 在上）。 */
export function position(
  size: BoardSize,
  rows: readonly string[],
  turn: Color = BLACK,
): GameState {
  if (rows.length !== size) throw new Error(`需要 ${size} 行，实际 ${rows.length}`);
  const board: Stone[] = [];
  for (const row of rows) {
    if (row.length !== size) throw new Error(`每行需要 ${size} 列：${row}`);
    for (const ch of row) {
      board.push(ch === "X" ? BLACK : ch === "O" ? WHITE : 0);
    }
  }
  const base = createGame(size);
  return { ...base, board, turn, positions: [boardKey(board)] };
}

/** 用 GTP 坐标落子，方便把测试写成“黑 D4、白 Q16”。 */
export function playGtp(state: GameState, color: Color, gtp: string): GameState {
  const letters = "ABCDEFGHJKLMNOPQRST";
  const col = letters.indexOf(gtp[0].toUpperCase());
  const number = Number.parseInt(gtp.slice(1), 10);
  const vertex = (state.size - number) * state.size + col;
  const mine = state.turn;
  if (mine !== color) throw new Error(`当前该 ${mine} 走，不是 ${color}`);
  return playMove(state, vertex);
}
