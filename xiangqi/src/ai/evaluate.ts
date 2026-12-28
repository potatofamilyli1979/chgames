import {
  BOARD_SIZE,
  KING,
  PIECE_VALUE,
  type Board,
  type PieceType,
  type Side,
  colOf,
  rowOf,
  typeOfPiece,
} from "../core/types";

/**
 * 位置价值表（只含位置分，不含子力价值）。
 * 坐标系以红方在下方为准；黑方棋子按上下镜像读取同一张表。
 *
 * 这些表是依据象棋常识设计的轻量评估：鼓励兵过河、马炮占中路、
 * 车抢占要道，避免把棋子走到边角。数值会用“厘兵”（1/100 兵）为单位。
 */
function buildTable(value: (row: number, col: number) => number): Int16Array {
  const table = new Int16Array(BOARD_SIZE);
  for (let row = 0; row < 10; row += 1) {
    for (let col = 0; col < 9; col += 1) {
      table[row * 9 + col] = Math.round(value(row, col));
    }
  }
  return table;
}

const CENTER_COL = [0, 2, 6, 8, 10, 8, 6, 2, 0];

const ROOK_TABLE = buildTable((row, col) => {
  const advance = row <= 4 ? 10 + (4 - row) * 3 : 0;
  return advance + CENTER_COL[col];
});

const CANNON_TABLE = buildTable((row, col) => {
  const acrossRiver = row <= 4 ? 8 : 0;
  return acrossRiver + CENTER_COL[col] * 1.1;
});

const HORSE_TABLE = buildTable((row, col) => {
  const colBonus = [-14, -6, 2, 8, 12, 8, 2, -6, -14][col];
  const advance = row <= 4 ? 6 + (4 - row) * 2 : 0;
  return colBonus + advance;
});

const ELEPHANT_TABLE = buildTable((row) => (row >= 7 ? 4 : 0));

const ADVISOR_TABLE = buildTable((row, col) => {
  if (row === 8 && col === 4) return 10;
  if (row === 9 && (col === 3 || col === 5)) return 4;
  return 0;
});

const KING_TABLE = buildTable((row) => (row === 9 ? 6 : 0));

const PAWN_TABLE = buildTable((row, col) => {
  if (row <= 4) {
    return 30 + (4 - row) * 15 + CENTER_COL[col];
  }
  return row === 5 ? 5 : 0;
});

const POSITION_TABLES: Record<PieceType, Int16Array> = {
  1: KING_TABLE,
  2: ADVISOR_TABLE,
  3: ELEPHANT_TABLE,
  4: HORSE_TABLE,
  5: ROOK_TABLE,
  6: CANNON_TABLE,
  7: PAWN_TABLE,
};

const MIRROR = new Int16Array(BOARD_SIZE);
for (let sq = 0; sq < BOARD_SIZE; sq += 1) {
  MIRROR[sq] = (9 - rowOf(sq)) * 9 + colOf(sq);
}

/**
 * 静态评估，返回当前走棋方视角的分数（正数表示走棋方占优）。
 */
export function evaluate(board: Board, side: Side): number {
  let score = 0;
  for (let sq = 0; sq < BOARD_SIZE; sq += 1) {
    const code = board[sq];
    if (code === 0) continue;
    const type = typeOfPiece(code);
    if (type === KING) continue;
    const tableIndex = code > 0 ? sq : MIRROR[sq];
    const value = PIECE_VALUE[type] + POSITION_TABLES[type][tableIndex];
    score += code > 0 ? value : -value;
  }
  return side === "red" ? score : -score;
}

/** 红方视角的静态评估（测试和调试用）。 */
export function evaluateRed(board: Board): number {
  return evaluate(board, "red");
}
