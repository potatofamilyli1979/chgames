import {
  ADVISOR,
  ELEPHANT,
  HORSE,
  PIECE_CHAR,
  type Board,
  type Move,
  type PieceType,
  type Side,
  colOf,
  moveFrom,
  moveTo,
  rowOf,
  sideOfPiece,
  typeOfPiece,
} from "./types";

const RED_NUMERALS = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
const BLACK_NUMERALS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

function fileNumber(col: number, side: Side): number {
  // 红方从右往左数 1-9（列 8 是一路）；黑方从左往右数 1-9（列 0 是 1 路）。
  return side === "red" ? 9 - col : col + 1;
}

function numeral(value: number, side: Side): string {
  const table = side === "red" ? RED_NUMERALS : BLACK_NUMERALS;
  return table[value] ?? String(value);
}

/** 同一列上有多个同种棋子时的“前/后/中”等前缀。 */
function disambiguation(board: Board, from: number, type: PieceType, side: Side): string {
  const col = colOf(from);
  const sign = side === "red" ? 1 : -1;
  const rows: number[] = [];
  for (let row = 0; row < 10; row += 1) {
    const code = board[row * 9 + col];
    if (code !== 0 && code * sign > 0 && Math.abs(code) === type) rows.push(row);
  }
  if (rows.length <= 1) return "";
  // 红方行号小的一侧更靠近对方底线，是“前”；黑方相反。
  rows.sort((a, b) => (side === "red" ? a - b : b - a));
  const index = rows.indexOf(rowOf(from));
  if (index < 0) return "";
  if (rows.length === 2) return index === 0 ? "前" : "后";
  if (rows.length === 3) return ["前", "中", "后"][index];
  if (index === 0) return "前";
  if (index === rows.length - 1) return "后";
  return numeral(index + 1, side);
}

/**
 * 生成中文棋谱记法，例如 “炮二平五”“马8进7”“前兵进一”。
 * 只依赖走子前的棋盘与走法，不改变棋盘。
 */
export function moveToChineseNotation(board: Board, move: Move): string {
  const from = moveFrom(move);
  const to = moveTo(move);
  const code = board[from];
  if (code === 0) return "";
  const side = sideOfPiece(code);
  const type = typeOfPiece(code);
  const name = PIECE_CHAR[side][type];
  const prefix = disambiguation(board, from, type, side);

  const fromRow = rowOf(from);
  const fromCol = colOf(from);
  const toRow = rowOf(to);
  const toCol = colOf(to);
  const forward = side === "red" ? toRow < fromRow : toRow > fromRow;

  let movement: string;
  if (type === HORSE || type === ELEPHANT || type === ADVISOR) {
    // 马、相/象、仕/士用目标列号表示落点。
    movement = `${forward ? "进" : "退"}${numeral(fileNumber(toCol, side), side)}`;
  } else if (fromRow === toRow) {
    // 车、炮、帅/将、过河兵/卒横走。
    movement = `平${numeral(fileNumber(toCol, side), side)}`;
  } else {
    // 车、炮、帅/将、兵/卒直走，用步数表示。
    movement = `${forward ? "进" : "退"}${numeral(Math.abs(toRow - fromRow), side)}`;
  }

  return prefix
    ? `${prefix}${name}${movement}`
    : `${name}${numeral(fileNumber(fromCol, side), side)}${movement}`;
}
