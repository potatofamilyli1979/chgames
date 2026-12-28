import {
  ADVISOR,
  BOARD_COLS,
  BOARD_ROWS,
  BOARD_SIZE,
  CANNON,
  ELEPHANT,
  HORSE,
  KING,
  PAWN,
  ROOK,
  type Board,
  type PieceCode,
  type PieceType,
  type Position,
  type Side,
  colOf,
  rowOf,
  square,
  typeOfPiece,
} from "./types";

export const INITIAL_FEN =
  "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1";

/** 黑方底线（第 0 行）与红方底线（第 9 行）的棋子排列。 */
const BACK_RANK = [ROOK, HORSE, ELEPHANT, ADVISOR, KING, ADVISOR, ELEPHANT, HORSE, ROOK];

export function initialBoard(): Board {
  const board = new Int8Array(BOARD_SIZE);
  for (let col = 0; col < BOARD_COLS; col += 1) {
    board[square(0, col)] = -BACK_RANK[col];
    board[square(9, col)] = BACK_RANK[col];
  }
  // 黑炮在第 2 行 1、7 列；红炮在第 7 行 1、7 列。
  board[square(2, 1)] = -CANNON;
  board[square(2, 7)] = -CANNON;
  board[square(7, 1)] = CANNON;
  board[square(7, 7)] = CANNON;
  // 兵/卒在第 3、6 行的 0、2、4、6、8 列。
  for (const col of [0, 2, 4, 6, 8]) {
    board[square(3, col)] = -PAWN;
    board[square(6, col)] = PAWN;
  }
  return board;
}

const LETTER_TO_TYPE: Record<string, PieceType> = {
  k: KING,
  a: ADVISOR,
  b: ELEPHANT,
  e: ELEPHANT,
  n: HORSE,
  h: HORSE,
  r: ROOK,
  c: CANNON,
  p: PAWN,
};

const TYPE_TO_LETTER: Record<PieceType, string> = {
  1: "k",
  2: "a",
  3: "b",
  4: "n",
  5: "r",
  6: "c",
  7: "p",
};

export function boardToFen(board: Board): string {
  const rows: string[] = [];
  for (let row = 0; row < BOARD_ROWS; row += 1) {
    let line = "";
    let empty = 0;
    for (let col = 0; col < BOARD_COLS; col += 1) {
      const code = board[square(row, col)];
      if (code === 0) {
        empty += 1;
        continue;
      }
      if (empty > 0) {
        line += String(empty);
        empty = 0;
      }
      const letter = TYPE_TO_LETTER[typeOfPiece(code)];
      line += code > 0 ? letter.toUpperCase() : letter;
    }
    if (empty > 0) line += String(empty);
    rows.push(line);
  }
  return rows.join("/");
}

export interface ParsedFen extends Position {
  halfmoveClock: number;
  fullmove: number;
}

/**
 * 解析象棋 FEN（如 "rnbakabnr/9/1c5c1/... w - - 0 1"）。
 * 接受 w/b，也兼容 r/red/black 写法；不强制校验棋子数量，方便构造测试局面。
 */
export function parseFen(fen: string): ParsedFen {
  const fields = fen.trim().split(/\s+/);
  const placement = fields[0];
  if (!placement) throw new Error("FEN 缺少棋盘部分");
  const ranks = placement.split("/");
  if (ranks.length !== BOARD_ROWS) {
    throw new Error(`FEN 需要 ${BOARD_ROWS} 行，实际 ${ranks.length} 行`);
  }
  const board = new Int8Array(BOARD_SIZE);
  for (let row = 0; row < BOARD_ROWS; row += 1) {
    let col = 0;
    for (const char of ranks[row]) {
      if (char >= "1" && char <= "9") {
        col += char.charCodeAt(0) - 48;
      } else {
        const type = LETTER_TO_TYPE[char.toLowerCase()];
        if (!type) throw new Error(`FEN 含未知棋子字符：${char}`);
        if (col >= BOARD_COLS) throw new Error(`FEN 第 ${row + 1} 行超过 9 列`);
        board[square(row, col)] = char === char.toUpperCase() ? type : -type;
        col += 1;
      }
    }
    if (col !== BOARD_COLS) {
      throw new Error(`FEN 第 ${row + 1} 行应为 9 列，实际 ${col} 列`);
    }
  }
  const turnField = (fields[1] ?? "w").toLowerCase();
  const turn: Side = turnField === "b" || turnField === "black" ? "black" : "red";
  const halfmoveClock = Number.parseInt(fields[4] ?? "0", 10);
  const fullmove = Number.parseInt(fields[5] ?? "1", 10);
  return {
    board,
    turn,
    halfmoveClock: Number.isFinite(halfmoveClock) ? halfmoveClock : 0,
    fullmove: Number.isFinite(fullmove) ? fullmove : 1,
  };
}

export function positionFromFen(fen: string): Position {
  const { board, turn } = parseFen(fen);
  return { board, turn };
}

export function boardOnlyFen(board: Board): string {
  return boardToFen(board);
}

export function positionKey(board: Board, turn: Side): string {
  return `${boardToFen(board)} ${turn === "red" ? "w" : "b"}`;
}

export function cloneBoard(board: Board): Board {
  return board.slice();
}

export function countPieces(board: Board, side: Side): number {
  let count = 0;
  for (let i = 0; i < BOARD_SIZE; i += 1) {
    const code = board[i];
    if (code !== 0 && (code > 0) === (side === "red")) count += 1;
  }
  return count;
}

/** 用于测试/调试：读取某格棋子的简易描述，如 "red:rook" 或 null。 */
export function describeSquare(board: Board, sq: number): string | null {
  const code: PieceCode = board[sq];
  if (!code) return null;
  return `${code > 0 ? "red" : "black"}:${typeOfPiece(code)}`;
}

/** 测试辅助：按列/行字符串设置棋盘。 */
export function pieceAt(board: Board, row: number, col: number): PieceCode {
  return board[square(row, col)];
}

export function squareName(sq: number): string {
  return `${String.fromCharCode(97 + colOf(sq))}${9 - rowOf(sq)}`;
}
