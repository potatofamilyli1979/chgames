/**
 * 中国象棋核心类型。
 *
 * 棋盘用长度 90 的 Int8Array 表示，索引 = 行 * 9 + 列。
 * 行 0 是黑方底线（上方），行 9 是红方底线（下方）；列 0 在红方视角的最左侧。
 * 棋子编码：红方为正、黑方为负，绝对值是棋子类型（1 将/帅 … 7 兵/卒）。
 * 一步棋编码为一个整数：from | (to << 7)，避免在搜索里为每一步分配对象。
 */

export type Side = "red" | "black";

export const BOARD_ROWS = 10;
export const BOARD_COLS = 9;
export const BOARD_SIZE = BOARD_ROWS * BOARD_COLS;

export const KING = 1;
export const ADVISOR = 2;
export const ELEPHANT = 3;
export const HORSE = 4;
export const ROOK = 5;
export const CANNON = 6;
export const PAWN = 7;

export type PieceType = 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** 一个棋子编码：正数红方、负数黑方，0 表示空位。 */
export type PieceCode = number;
export type Board = Int8Array;
/** 一步棋，使用 encodeMove 编码；不要直接当作索引使用。 */
export type Move = number;

export interface Position {
  board: Board;
  turn: Side;
}

export const SIDES: readonly Side[] = ["red", "black"];

export function otherSide(side: Side): Side {
  return side === "red" ? "black" : "red";
}

export function sideOfPiece(code: PieceCode): Side {
  return code > 0 ? "red" : "black";
}

export function typeOfPiece(code: PieceCode): PieceType {
  return Math.abs(code) as PieceType;
}

export function signedPiece(type: PieceType, side: Side): PieceCode {
  return side === "red" ? type : -type;
}

export function square(row: number, col: number): number {
  return row * BOARD_COLS + col;
}

export function rowOf(sq: number): number {
  return (sq / BOARD_COLS) | 0;
}

export function colOf(sq: number): number {
  return sq % BOARD_COLS;
}

export function encodeMove(from: number, to: number): Move {
  return from | (to << 7);
}

export function moveFrom(move: Move): number {
  return move & 0x7f;
}

export function moveTo(move: Move): number {
  return (move >> 7) & 0x7f;
}

/** 红方底线在下，黑方底线在上；九宫为 3-5 列。 */
export function inPalace(sq: number, side: Side): boolean {
  const row = rowOf(sq);
  const col = colOf(sq);
  if (col < 3 || col > 5) return false;
  return side === "red" ? row >= 7 && row <= 9 : row >= 0 && row <= 2;
}

/** 是否已经过河（位于对方半场）。 */
export function hasCrossedRiver(sq: number, side: Side): boolean {
  const row = rowOf(sq);
  return side === "red" ? row <= 4 : row >= 5;
}

/** 棋子显示汉字。 */
export const PIECE_CHAR: Record<Side, Record<PieceType, string>> = {
  red: { 1: "帅", 2: "仕", 3: "相", 4: "马", 5: "车", 6: "炮", 7: "兵" },
  black: { 1: "将", 2: "士", 3: "象", 4: "马", 5: "车", 6: "炮", 7: "卒" },
};

export function pieceChar(code: PieceCode): string {
  return PIECE_CHAR[sideOfPiece(code)][typeOfPiece(code)];
}

/** 每个棋子类型的初始子力价值，仅用于搜索引擎评估（单位：厘兵）。 */
export const PIECE_VALUE: Record<PieceType, number> = {
  1: 0, // 将帅的胜负由“将死/困毙”判断，不重复计入子力
  2: 180,
  3: 180,
  4: 400,
  5: 900,
  6: 450,
  7: 100,
};
