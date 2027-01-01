/** 五子棋坐标：列 A–O（含 I），行从下往上 1–15。 */
export const GOMOKU_LETTERS = "ABCDEFGHIJKLMNO";

export interface EnginePoint {
  x: number;
  y: number;
}

export function rowOf(vertex: number, size: number): number {
  return Math.floor(vertex / size);
}

export function colOf(vertex: number, size: number): number {
  return vertex % size;
}

export function vertexAt(row: number, col: number, size: number): number {
  return row * size + col;
}

/** 内部编号（row 0 在上）→ 界面坐标（如 H8）。 */
export function vertexLabel(vertex: number, size: number): string {
  const col = colOf(vertex, size);
  const row = rowOf(vertex, size);
  return `${GOMOKU_LETTERS[col]}${size - row}`;
}

/** 内部编号 → Rapfi 的 (x, y)；Rapfi 在 coord_conversion_mode = "none" 下使用零基 x,y。 */
export function vertexToEngine(vertex: number, size: number): EnginePoint {
  return { x: colOf(vertex, size), y: rowOf(vertex, size) };
}

/**
 * Rapfi 的 (x, y) → 内部编号。
 * 这里的 y 直接映射为 row（row 0 在上）；棋盘在竖直方向对称，映射是自洽的。
 */
export function engineToVertex(point: EnginePoint, size: number): number {
  return vertexAt(point.y, point.x, size);
}
