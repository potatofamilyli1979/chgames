import type { BoardSize } from "./types";

/** GTP / 棋谱坐标列字母，跳过 I。 */
export const GTP_LETTERS = "ABCDEFGHJKLMNOPQRST";

export type GtpMove =
  | { kind: "move"; vertex: number }
  | { kind: "pass" }
  | { kind: "resign" };

export function rowOf(vertex: number, size: number): number {
  return Math.floor(vertex / size);
}

export function colOf(vertex: number, size: number): number {
  return vertex % size;
}

export function vertexAt(row: number, col: number, size: number): number {
  return row * size + col;
}

/** 内部编号 → GTP 坐标（如 19 路的 D4）；PASS 不在此处理。 */
export function vertexToGtp(vertex: number, size: BoardSize | number): string {
  const col = colOf(vertex, size);
  const row = rowOf(vertex, size);
  return `${GTP_LETTERS[col]}${size - row}`;
}

/** 棋盘上显示的坐标文字，与 GTP 一致，便于和引擎/棋谱对照。 */
export function vertexLabel(vertex: number, size: number): string {
  return vertexToGtp(vertex, size);
}

/**
 * 解析引擎/棋谱的 GTP 落点。PASS、resign 返回特殊类型；
 * 非法坐标或超过棋盘大小返回 null。
 */
export function parseGtpMove(text: string, size: number): GtpMove | null {
  const value = text.trim();
  if (!value) return null;
  const lower = value.toLowerCase();
  if (lower === "pass") return { kind: "pass" };
  if (lower === "resign") return { kind: "resign" };
  const match = /^([A-HJ-T])(\d{1,2})$/i.exec(value);
  if (!match) return null;
  const col = GTP_LETTERS.indexOf(match[1].toUpperCase());
  const number = Number.parseInt(match[2], 10);
  if (col < 0 || col >= size) return null;
  if (!Number.isInteger(number) || number < 1 || number > size) return null;
  return { kind: "move", vertex: vertexAt(size - number, col, size) };
}
