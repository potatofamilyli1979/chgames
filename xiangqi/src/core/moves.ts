import {
  ADVISOR,
  BOARD_COLS,
  BOARD_ROWS,
  CANNON,
  ELEPHANT,
  HORSE,
  KING,
  PAWN,
  ROOK,
  type Board,
  type Move,
  type PieceCode,
  type Side,
  colOf,
  encodeMove,
  inPalace,
  moveFrom,
  moveTo,
  otherSide,
  rowOf,
  square,
} from "./types";

const ORTHOGONAL = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
] as const;

const DIAGONAL = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
] as const;

const HORSE_STEPS = [
  [-2, -1],
  [-2, 1],
  [-1, -2],
  [-1, 2],
  [1, -2],
  [1, 2],
  [2, -1],
  [2, 1],
] as const;

function onBoard(row: number, col: number): boolean {
  return row >= 0 && row < BOARD_ROWS && col >= 0 && col < BOARD_COLS;
}

/** 找到将/帅；找不到返回 -1。九宫只有 9 格，所以直接扫描九宫。 */
export function findKing(board: Board, side: Side): number {
  const rowStart = side === "red" ? 7 : 0;
  const target = side === "red" ? KING : -KING;
  for (let row = rowStart; row < rowStart + 3; row += 1) {
    for (let col = 3; col <= 5; col += 1) {
      if (board[square(row, col)] === target) return square(row, col);
    }
  }
  return -1;
}

/**
 * 生成伪合法走法（不检查走后是否被将军、也不检查将帅照面）。
 * 每个走法用 from | (to << 7) 编码。
 */
export function generatePseudoMoves(board: Board, side: Side): Move[] {
  const moves: Move[] = [];
  const sign = side === "red" ? 1 : -1;

  const add = (from: number, to: number): void => {
    const target = board[to];
    if (target !== 0 && target * sign > 0) return; // 不能吃己方棋子
    moves.push(encodeMove(from, to));
  };

  for (let from = 0; from < 90; from += 1) {
    const piece = board[from];
    if (piece === 0 || piece * sign <= 0) continue;
    const type = Math.abs(piece);
    const row = rowOf(from);
    const col = colOf(from);

    switch (type) {
      case KING: {
        for (const [dr, dc] of ORTHOGONAL) {
          const nr = row + dr;
          const nc = col + dc;
          if (!onBoard(nr, nc)) continue;
          const to = square(nr, nc);
          if (!inPalace(to, side)) continue;
          add(from, to);
        }
        break;
      }
      case ADVISOR: {
        for (const [dr, dc] of DIAGONAL) {
          const nr = row + dr;
          const nc = col + dc;
          if (!onBoard(nr, nc)) continue;
          const to = square(nr, nc);
          if (!inPalace(to, side)) continue;
          add(from, to);
        }
        break;
      }
      case ELEPHANT: {
        for (const [dr, dc] of DIAGONAL) {
          const nr = row + dr * 2;
          const nc = col + dc * 2;
          if (!onBoard(nr, nc)) continue;
          const to = square(nr, nc);
          // 相/象不能过河：红相只能留在第 5-9 行，黑象只能留在第 0-4 行。
          if (side === "red" ? nr < 5 : nr > 4) continue;
          const eye = square(row + dr, col + dc);
          if (board[eye] !== 0) continue; // 塞象眼
          add(from, to);
        }
        break;
      }
      case HORSE: {
        for (const [dr, dc] of HORSE_STEPS) {
          const nr = row + dr;
          const nc = col + dc;
          if (!onBoard(nr, nc)) continue;
          // 蹩马腿：长边方向上的相邻格。
          const legRow = row + (Math.abs(dr) === 2 ? dr / 2 : 0);
          const legCol = col + (Math.abs(dc) === 2 ? dc / 2 : 0);
          if (board[square(legRow, legCol)] !== 0) continue;
          add(from, square(nr, nc));
        }
        break;
      }
      case ROOK: {
        for (const [dr, dc] of ORTHOGONAL) {
          let nr = row + dr;
          let nc = col + dc;
          while (onBoard(nr, nc)) {
            const to = square(nr, nc);
            const target = board[to];
            if (target === 0) {
              moves.push(encodeMove(from, to));
            } else {
              if (target * sign < 0) moves.push(encodeMove(from, to));
              break;
            }
            nr += dr;
            nc += dc;
          }
        }
        break;
      }
      case CANNON: {
        for (const [dr, dc] of ORTHOGONAL) {
          let nr = row + dr;
          let nc = col + dc;
          let screenFound = false;
          while (onBoard(nr, nc)) {
            const to = square(nr, nc);
            const target = board[to];
            if (!screenFound) {
              if (target === 0) {
                moves.push(encodeMove(from, to));
              } else {
                screenFound = true; // 炮架
              }
            } else if (target !== 0) {
              // 炮架之后遇到的第一个棋子才能被吃。
              if (target * sign < 0) moves.push(encodeMove(from, to));
              break;
            }
            nr += dr;
            nc += dc;
          }
        }
        break;
      }
      case PAWN: {
        const forward = side === "red" ? -1 : 1;
        const nr = row + forward;
        if (onBoard(nr, col)) add(from, square(nr, col));
        // 过河后才能横走。
        const crossed = side === "red" ? row <= 4 : row >= 5;
        if (crossed) {
          if (onBoard(row, col - 1)) add(from, square(row, col - 1));
          if (onBoard(row, col + 1)) add(from, square(row, col + 1));
        }
        break;
      }
      default:
        break;
    }
  }
  return moves;
}

/** 在棋盘上执行一步棋，返回被吃掉的棋子（0 表示没有吃子）。不检查合法性。 */
export function playMoveOnBoard(board: Board, move: Move): PieceCode {
  const from = moveFrom(move);
  const to = moveTo(move);
  const captured = board[to];
  board[to] = board[from];
  board[from] = 0;
  return captured;
}

/** 撤销 playMoveOnBoard。 */
export function undoMoveOnBoard(board: Board, move: Move, captured: PieceCode): void {
  const from = moveFrom(move);
  const to = moveTo(move);
  board[from] = board[to];
  board[to] = captured;
}

/**
 * 判断某格是否被 bySide 攻击。
 * 攻击包括将帅照面（飞将）：只要同一列中间没有棋子，将帅就能沿直线互相攻击。
 */
export function isSquareAttacked(board: Board, sq: number, bySide: Side): boolean {
  if (sq < 0 || sq >= 90) return false;
  const sign = bySide === "red" ? 1 : -1;
  const row = rowOf(sq);
  const col = colOf(sq);

  // 兵/卒：向前一步；过河后还能左右攻击。
  if (bySide === "red") {
    if (row + 1 < BOARD_ROWS && board[square(row + 1, col)] === PAWN) return true;
    if (row <= 4) {
      if (col > 0 && board[square(row, col - 1)] === PAWN) return true;
      if (col + 1 < BOARD_COLS && board[square(row, col + 1)] === PAWN) return true;
    }
  } else {
    if (row - 1 >= 0 && board[square(row - 1, col)] === -PAWN) return true;
    if (row >= 5) {
      if (col > 0 && board[square(row, col - 1)] === -PAWN) return true;
      if (col + 1 < BOARD_COLS && board[square(row, col + 1)] === -PAWN) return true;
    }
  }

  // 马：从被攻击格倒推马的位置，并检查马腿。
  for (const [dr, dc] of HORSE_STEPS) {
    const horseRow = row + dr;
    const horseCol = col + dc;
    if (!onBoard(horseRow, horseCol)) continue;
    // 马腿在“马”的长边方向上：若行方向跨两格，马腿列要与马同列；
    // 若列方向跨两格，马腿行要与马同行。
    const legRow = row + (Math.abs(dr) === 2 ? dr / 2 : dr);
    const legCol = col + (Math.abs(dc) === 2 ? dc / 2 : dc);
    if (board[square(legRow, legCol)] !== 0) continue;
    if (board[square(horseRow, horseCol)] === sign * HORSE) return true;
  }

  // 相/象：不能过河，象眼不能被塞。
  for (const [dr, dc] of DIAGONAL) {
    if (bySide === "red" ? row < 5 : row > 4) break;
    const sourceRow = row + dr * 2;
    const sourceCol = col + dc * 2;
    if (!onBoard(sourceRow, sourceCol)) continue;
    const eye = square(row + dr, col + dc);
    if (board[eye] !== 0) continue;
    if (board[square(sourceRow, sourceCol)] === sign * ELEPHANT) return true;
  }

  // 士/仕：只能在九宫内斜走。
  for (const [dr, dc] of DIAGONAL) {
    if (!inPalace(sq, bySide)) break;
    const sourceRow = row + dr;
    const sourceCol = col + dc;
    if (!onBoard(sourceRow, sourceCol)) continue;
    const source = square(sourceRow, sourceCol);
    if (!inPalace(source, bySide)) continue;
    if (board[source] === sign * ADVISOR) return true;
  }

  // 车：沿四个方向，遇到的第一个棋子。
  for (const [dr, dc] of ORTHOGONAL) {
    let nr = row + dr;
    let nc = col + dc;
    while (onBoard(nr, nc)) {
      const piece = board[square(nr, nc)];
      if (piece !== 0) {
        if (piece === sign * ROOK) return true;
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  // 炮：中间必须恰好隔一个棋子（炮架）。
  for (const [dr, dc] of ORTHOGONAL) {
    let nr = row + dr;
    let nc = col + dc;
    let screens = 0;
    while (onBoard(nr, nc)) {
      const piece = board[square(nr, nc)];
      if (piece !== 0) {
        if (screens === 0) {
          screens = 1;
        } else {
          if (piece === sign * CANNON) return true;
          break;
        }
      }
      nr += dr;
      nc += dc;
    }
  }

  // 将/帅：贴身一格（限九宫）以及飞将。
  const kingSq = findKing(board, bySide);
  if (kingSq >= 0) {
    const kingRow = rowOf(kingSq);
    const kingCol = colOf(kingSq);
    if (Math.abs(kingRow - row) + Math.abs(kingCol - col) === 1) {
      if (inPalace(sq, bySide) && inPalace(kingSq, bySide)) return true;
    }
    if (kingCol === col) {
      const step = Math.sign(kingRow - row);
      if (step !== 0) {
        let blocked = false;
        for (let r = row + step; r !== kingRow; r += step) {
          if (board[square(r, col)] !== 0) {
            blocked = true;
            break;
          }
        }
        if (!blocked) return true;
      }
    }
  }

  return false;
}

export function isKingInCheck(board: Board, side: Side): boolean {
  const kingSq = findKing(board, side);
  if (kingSq < 0) return false;
  return isSquareAttacked(board, kingSq, otherSide(side));
}

/** 生成全部合法走法（已过滤送将、将帅照面）。会临时修改 board 再还原。 */
export function generateLegalMoves(board: Board, side: Side): Move[] {
  const kingSq = findKing(board, side);
  if (kingSq < 0) return [];
  const legal: Move[] = [];
  const enemy = otherSide(side);
  for (const move of generatePseudoMoves(board, side)) {
    const from = moveFrom(move);
    const to = moveTo(move);
    const captured = playMoveOnBoard(board, move);
    const kingAfter = from === kingSq ? to : kingSq;
    if (!isSquareAttacked(board, kingAfter, enemy)) legal.push(move);
    undoMoveOnBoard(board, move, captured);
  }
  return legal;
}

/** 只生成合法的吃子走法，供静态搜索使用。 */
export function generateLegalCaptures(board: Board, side: Side): Move[] {
  const kingSq = findKing(board, side);
  if (kingSq < 0) return [];
  const legal: Move[] = [];
  const enemy = otherSide(side);
  for (const move of generatePseudoMoves(board, side)) {
    const from = moveFrom(move);
    const to = moveTo(move);
    if (board[to] === 0) continue;
    const captured = playMoveOnBoard(board, move);
    const kingAfter = from === kingSq ? to : kingSq;
    if (!isSquareAttacked(board, kingAfter, enemy)) legal.push(move);
    undoMoveOnBoard(board, move, captured);
  }
  return legal;
}

export function isMoveLegal(board: Board, side: Side, move: Move): boolean {
  const from = moveFrom(move);
  const piece = board[from];
  if (piece === 0 || piece * (side === "red" ? 1 : -1) <= 0) return false;
  return generateLegalMoves(board, side).includes(move);
}

/** 是否存在任意合法走法（可用于快速判断困毙/将死）。 */
export function hasLegalMove(board: Board, side: Side): boolean {
  const kingSq = findKing(board, side);
  if (kingSq < 0) return false;
  const enemy = otherSide(side);
  for (const move of generatePseudoMoves(board, side)) {
    const from = moveFrom(move);
    const to = moveTo(move);
    const captured = playMoveOnBoard(board, move);
    const kingAfter = from === kingSq ? to : kingSq;
    const legal = !isSquareAttacked(board, kingAfter, enemy);
    undoMoveOnBoard(board, move, captured);
    if (legal) return true;
  }
  return false;
}
