import { BLACK, WHITE, type Color, type GameState, type Stone } from "./types";

export interface GroupInfo {
  color: Color;
  stones: number[];
  liberties: number[];
}

export type IllegalMoveReason =
  | "out-of-range"
  | "occupied"
  | "suicide"
  | "superko"
  | "phase";

export interface MoveSimulation {
  legal: boolean;
  reason?: IllegalMoveReason;
  board?: Stone[];
  captured?: number[];
  key?: string;
}

const neighborCache = new Map<number, readonly (readonly number[])[]>();

/** 预计算每种棋盘大小每个交叉点的四邻，避免每次落子都分配新数组。 */
export function neighborsOf(size: number): readonly (readonly number[])[] {
  const cached = neighborCache.get(size);
  if (cached) return cached;
  const table: number[][] = [];
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      const list: number[] = [];
      if (row > 0) list.push((row - 1) * size + col);
      if (row < size - 1) list.push((row + 1) * size + col);
      if (col > 0) list.push(row * size + col - 1);
      if (col < size - 1) list.push(row * size + col + 1);
      table.push(list);
    }
  }
  neighborCache.set(size, table);
  return table;
}

/** 盘面字符串键，用于全局同形（位置超级劫）判定。 */
export function boardKey(board: readonly Stone[]): string {
  let key = "";
  for (let i = 0; i < board.length; i += 1) {
    key += board[i] === BLACK ? "b" : board[i] === WHITE ? "w" : ".";
  }
  return key;
}

export function otherColor(color: Color): Color {
  return color === BLACK ? WHITE : BLACK;
}

export function groupAt(
  board: readonly Stone[],
  size: number,
  start: number,
): GroupInfo | null {
  const color = board[start];
  if (color !== BLACK && color !== WHITE) return null;
  const neighbors = neighborsOf(size);
  const seen = new Uint8Array(board.length);
  const libertySeen = new Uint8Array(board.length);
  const stones: number[] = [];
  const liberties: number[] = [];
  const stack = [start];
  seen[start] = 1;
  while (stack.length > 0) {
    const vertex = stack.pop() as number;
    stones.push(vertex);
    for (const next of neighbors[vertex]) {
      const stone = board[next];
      if (stone === 0) {
        if (!libertySeen[next]) {
          libertySeen[next] = 1;
          liberties.push(next);
        }
      } else if (stone === color && !seen[next]) {
        seen[next] = 1;
        stack.push(next);
      }
    }
  }
  return { color, stones, liberties };
}

/**
 * 在规则层模拟一手棋：落子、提掉无气的对方棋组、检查自杀与全局同形。
 * 不修改原状态；引擎给出的着法也要经过这里再校验一次。
 */
export function simulateMove(state: GameState, vertex: number): MoveSimulation {
  if (state.phase !== "playing") return { legal: false, reason: "phase" };
  const size = state.size;
  const total = size * size;
  if (!Number.isInteger(vertex) || vertex < 0 || vertex >= total) {
    return { legal: false, reason: "out-of-range" };
  }
  if (state.board[vertex] !== 0) return { legal: false, reason: "occupied" };

  const board = state.board.slice();
  const color = state.turn;
  const opponent = otherColor(color);
  board[vertex] = color;

  const neighbors = neighborsOf(size);
  const capturedFlags = new Uint8Array(total);
  for (const next of neighbors[vertex]) {
    if (board[next] !== opponent) continue;
    const group = groupAt(board, size, next);
    if (group && group.liberties.length === 0) {
      for (const stone of group.stones) capturedFlags[stone] = 1;
    }
  }

  const captured: number[] = [];
  for (let i = 0; i < total; i += 1) {
    if (capturedFlags[i] === 1) {
      board[i] = 0;
      captured.push(i);
    }
  }

  const own = groupAt(board, size, vertex);
  if (!own || own.liberties.length === 0) {
    return { legal: false, reason: "suicide" };
  }

  const key = boardKey(board);
  if (state.positions.includes(key)) {
    return { legal: false, reason: "superko" };
  }
  return { legal: true, board, captured, key };
}

/** 某一点当前是否为空点（供界面判断落点）。 */
export function isEmpty(board: readonly Stone[], vertex: number): boolean {
  return board[vertex] === 0;
}
