import { BLACK, WHITE, WIN_LENGTH, type Color, type Stone } from "./types";

/** 四个连线方向：横、竖、右下斜、左下斜。 */
export const WIN_DIRECTIONS: readonly (readonly [number, number])[] = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

export function otherColor(color: Color): Color {
  return color === BLACK ? WHITE : BLACK;
}

export function inBounds(row: number, col: number, size: number): boolean {
  return row >= 0 && row < size && col >= 0 && col < size;
}

export function emptyBoard(size: number): Stone[] {
  return new Array<Stone>(size * size).fill(0);
}

/**
 * 假设 vertex 上刚落下 color 的子，返回经过该点的整条连续同色线。
 * 不修改 board；调用方保证 vertex 在棋盘内。长度不足 5 时返回 null。
 * 无禁手规则下 5 子或以上都算胜，所以返回整条连珠而不是只截 5 个。
 */
export function findWinningLine(
  board: readonly Stone[],
  size: number,
  vertex: number,
  color: Color,
): number[] | null {
  const row = Math.floor(vertex / size);
  const col = vertex % size;
  for (const [dr, dc] of WIN_DIRECTIONS) {
    const cells = [vertex];
    let r = row - dr;
    let c = col - dc;
    while (inBounds(r, c, size) && board[r * size + c] === color) {
      cells.unshift(r * size + c);
      r -= dr;
      c -= dc;
    }
    r = row + dr;
    c = col + dc;
    while (inBounds(r, c, size) && board[r * size + c] === color) {
      cells.push(r * size + c);
      r += dr;
      c += dc;
    }
    if (cells.length >= WIN_LENGTH) return cells;
  }
  return null;
}

export function isBoardFull(board: readonly Stone[]): boolean {
  for (const stone of board) {
    if (stone === 0) return false;
  }
  return true;
}

export type IllegalMoveReason = "out-of-range" | "occupied" | "phase";

/** 规则层只做最基本的位置校验；五连判胜由 findWinningLine 完成。 */
export function isPlayableVertex(state: {
  phase: string;
  board: readonly Stone[];
}, vertex: number): IllegalMoveReason | null {
  if (state.phase !== "playing") return "phase";
  if (!Number.isInteger(vertex) || vertex < 0 || vertex >= state.board.length) {
    return "out-of-range";
  }
  if (state.board[vertex] !== 0) return "occupied";
  return null;
}
