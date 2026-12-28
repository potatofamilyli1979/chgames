import { describe, expect, it } from "vitest";
import {
  INITIAL_FEN,
  boardToFen,
  initialBoard,
  parseFen,
  positionKey,
} from "../src/core/board";
import {
  createGame,
  describeStatus,
  makeGameMove,
  undoGameMove,
  type GameState,
} from "../src/core/game";
import {
  findKing,
  generateLegalMoves,
  hasLegalMove,
  isKingInCheck,
  isMoveLegal,
  playMoveOnBoard,
  undoMoveOnBoard,
} from "../src/core/moves";
import {
  encodeMove,
  moveFrom,
  moveTo,
  otherSide,
  square,
  type Board,
  type Move,
  type Side,
} from "../src/core/types";

function boardOf(fen: string): Board {
  return parseFen(fen).board;
}

/** 返回某个棋子在给定局面下的所有合法落点（按格子编号排序）。 */
function destinations(
  fen: string,
  side: Side,
  fromRow: number,
  fromCol: number,
): number[] {
  const board = boardOf(fen);
  const from = square(fromRow, fromCol);
  return generateLegalMoves(board, side)
    .filter((move) => moveFrom(move) === from)
    .map((move) => moveTo(move))
    .sort((a, b) => a - b);
}

function squares(...pairs: Array<[number, number]>): number[] {
  return pairs.map(([row, col]) => square(row, col)).sort((a, b) => a - b);
}

function pickMove(
  state: GameState,
  fromRow: number,
  fromCol: number,
  toRow: number,
  toCol: number,
): Move {
  const move = encodeMove(square(fromRow, fromCol), square(toRow, toCol));
  expect(state.legalMoves).toContain(move);
  return move;
}

function perft(board: Board, side: Side, depth: number): number {
  if (depth === 0) return 1;
  let total = 0;
  for (const move of generateLegalMoves(board, side)) {
    const captured = playMoveOnBoard(board, move);
    total += perft(board, otherSide(side), depth - 1);
    undoMoveOnBoard(board, move, captured);
  }
  return total;
}

const CHECKMATE_FEN = "R3k4/3P1P3/9/9/9/9/9/9/9/3K5 b - - 0 1";
const STALEMATE_FEN = "4k4/3P1P3/9/9/9/9/9/9/9/3K5 b - - 0 1";

describe("棋盘与 FEN", () => {
  it("初始棋盘与标准 FEN 一致，红方先行且共有 44 步合法走法", () => {
    const board = initialBoard();
    expect(boardToFen(board)).toBe(INITIAL_FEN.split(" ")[0]);
    expect(findKing(board, "red")).toBe(square(9, 4));
    expect(findKing(board, "black")).toBe(square(0, 4));
    expect(generateLegalMoves(board, "red")).toHaveLength(44);
    const parsed = parseFen(INITIAL_FEN);
    expect(parsed.turn).toBe("red");
    expect(parsed.halfmoveClock).toBe(0);
    expect(parsed.fullmove).toBe(1);
    expect(boardToFen(parsed.board)).toBe(INITIAL_FEN.split(" ")[0]);
  });

  it("FEN 可解析黑方行棋和半回合计数，并区分行棋方 key", () => {
    const parsed = parseFen("rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR b - - 12 34");
    expect(parsed.turn).toBe("black");
    expect(parsed.halfmoveClock).toBe(12);
    expect(parsed.fullmove).toBe(34);
    expect(positionKey(parsed.board, "red")).not.toBe(positionKey(parsed.board, "black"));
  });

  it("拒绝行数或列数不正确的 FEN", () => {
    expect(() => parseFen("9/9/9/9/9/9/9/9/9/9/9")).toThrow();
    expect(() => parseFen("rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABN")).toThrow();
  });
});

describe("走法生成", () => {
  it("perft 1-3 与象棋标准初始局面一致", () => {
    const board = initialBoard();
    expect(perft(board, "red", 1)).toBe(44);
    expect(perft(board, "red", 2)).toBe(1920);
    expect(perft(board, "red", 3)).toBe(79666);
  });

  it("车的直线移动、吃子和阻挡", () => {
    const open = "3k5/9/9/9/4R4/9/9/9/9/5K3 w - - 0 1";
    const roam = destinations(open, "red", 4, 4);
    expect(roam).toHaveLength(17);
    expect(roam).toContain(square(4, 0));
    expect(roam).toContain(square(0, 4));
    expect(roam).toContain(square(9, 4));

    // 右侧有己方兵、上方有黑卒：只能走到兵前，并吃掉黑卒后停下。
    const blocked = "3k5/9/4p4/9/4R1P2/9/9/9/9/5K3 w - - 0 1";
    const moves = destinations(blocked, "red", 4, 4);
    expect(moves).toHaveLength(12);
    expect(moves).toContain(square(4, 5));
    expect(moves).not.toContain(square(4, 6));
    expect(moves).toContain(square(3, 4));
    expect(moves).toContain(square(2, 4));
    expect(moves).not.toContain(square(1, 4));
  });

  it("马走日并受蹩马腿限制", () => {
    const open = "3k5/9/9/9/9/4N4/9/9/9/5K3 w - - 0 1";
    expect(destinations(open, "red", 5, 4)).toHaveLength(8);

    const blocked = "3k5/9/9/9/4P4/3pN4/9/9/9/5K3 w - - 0 1";
    expect(destinations(blocked, "red", 5, 4)).toEqual(
      squares([4, 6], [6, 6], [7, 3], [7, 5]),
    );
  });

  it("相走田、塞象眼且不能过河", () => {
    const open = "3k5/9/9/9/9/2B6/9/9/9/5K3 w - - 0 1";
    expect(destinations(open, "red", 5, 2)).toEqual(
      squares([7, 0], [7, 4]),
    );

    const blocked = "3k5/9/9/9/9/9/9/4B4/3P5/5K3 w - - 0 1";
    const moves = destinations(blocked, "red", 7, 4);
    expect(moves).toEqual(squares([5, 2], [5, 6], [9, 6]));
    expect(moves).not.toContain(square(9, 2));
  });

  it("仕只能在九宫内斜走", () => {
    const center = "3k5/9/9/9/9/9/9/9/4A4/4K4 w - - 0 1";
    expect(destinations(center, "red", 8, 4)).toEqual(
      squares([7, 3], [7, 5], [9, 3], [9, 5]),
    );

    const edge = "3k5/9/9/9/9/9/9/3A5/9/5K3 w - - 0 1";
    expect(destinations(edge, "red", 7, 3)).toEqual(squares([8, 4]));
  });

  it("帅只能在九宫内走一步，且不能与将照面", () => {
    // 帅在 (8,4) 时，走到 (8,3) 会与黑将同列照面，因此非法。
    const center = "3k5/9/9/9/9/9/9/9/4K4/9 w - - 0 1";
    expect(destinations(center, "red", 8, 4)).toEqual(
      squares([7, 4], [9, 4], [8, 5]),
    );

    // 帅在 (9,3) 时，向左 (9,2) 超出九宫列范围。
    const edge = "5k3/9/9/9/9/9/9/9/9/3K5 w - - 0 1";
    expect(destinations(edge, "red", 9, 3)).toEqual(squares([8, 3], [9, 4]));
  });

  it("炮平移、隔一个炮架吃子，无架或双架不能吃", () => {
    const open = "3k5/9/9/9/9/4C4/9/9/9/5K3 w - - 0 1";
    expect(destinations(open, "red", 5, 4)).toHaveLength(17);

    const screen = "3k5/9/9/9/9/r1P1C4/9/9/9/5K3 w - - 0 1";
    const capture = destinations(screen, "red", 5, 4);
    expect(capture).toHaveLength(15);
    expect(capture).toContain(square(5, 0)); // 隔红兵吃黑车
    expect(capture).not.toContain(square(5, 1)); // 炮架之后不能平走
    expect(capture).not.toContain(square(5, 2)); // 己方兵

    const twoScreens = "3k5/9/9/9/9/r1PpC4/9/9/9/5K3 w - - 0 1";
    const noCapture = destinations(twoScreens, "red", 5, 4);
    expect(noCapture).toHaveLength(13);
    expect(noCapture).not.toContain(square(5, 0));
  });

  it("兵/卒只能向前，过河后才能横走，不能后退", () => {
    const before = "3k5/9/9/9/9/9/4P4/9/9/5K3 w - - 0 1";
    expect(destinations(before, "red", 6, 4)).toEqual(squares([5, 4]));

    const after = "3k5/9/9/9/4P4/9/9/9/9/5K3 w - - 0 1";
    expect(destinations(after, "red", 4, 4)).toEqual(
      squares([3, 4], [4, 3], [4, 5]),
    );

    const blackAfter = "3k5/9/9/9/9/4p4/9/9/9/5K3 b - - 0 1";
    expect(destinations(blackAfter, "black", 5, 4)).toEqual(
      squares([6, 4], [5, 3], [5, 5]),
    );
  });
});

describe("将帅照面、将军与不可送将", () => {
  it("同一列中间无棋子时，将帅互相攻击", () => {
    const board = boardOf("4k4/9/9/9/9/9/9/9/9/4K4 w - - 0 1");
    expect(isKingInCheck(board, "red")).toBe(true);
    expect(isKingInCheck(board, "black")).toBe(true);
  });

  it("挡在将帅之间的炮不能横走暴露将帅", () => {
    const fen = "4k4/9/9/9/9/9/9/4C4/9/4K4 w - - 0 1";
    const board = boardOf(fen);
    const moves = destinations(fen, "red", 7, 4);
    expect(moves).toContain(square(6, 4));
    expect(moves).toContain(square(8, 4));
    expect(moves).not.toContain(square(7, 3));
    expect(moves).not.toContain(square(7, 5));
    expect(isMoveLegal(board, "red", encodeMove(square(7, 4), square(7, 3)))).toBe(false);
  });

  it("被牵制的车不能离开将帅之间的线路，横走会送将", () => {
    const fen = "3kr4/9/9/9/9/4R4/9/9/9/4K4 w - - 0 1";
    const board = boardOf(fen);
    const moves = destinations(fen, "red", 5, 4);
    expect(moves).toEqual(
      squares([0, 4], [1, 4], [2, 4], [3, 4], [4, 4], [6, 4], [7, 4], [8, 4]),
    );
    expect(moves).not.toContain(square(5, 3));
    expect(isMoveLegal(board, "red", encodeMove(square(5, 4), square(5, 3)))).toBe(false);
  });

  it("检测来自兵、马、炮、车和飞将的将军", () => {
    // 兵将军
    expect(isKingInCheck(boardOf("4k4/4P4/9/9/9/9/9/9/9/3K5 b"), "black")).toBe(true);
    // 马将军，马腿未被蹩
    expect(isKingInCheck(boardOf("4k4/9/3N5/9/9/9/9/9/9/3K5 w"), "black")).toBe(true);
    // 马腿被蹩后不构成将军
    expect(
      isKingInCheck(boardOf("4k4/3P5/3N5/9/9/9/9/9/9/3K5 w"), "black"),
    ).toBe(false);
    // 炮隔一个炮架将军
    expect(isKingInCheck(boardOf("4k4/9/9/9/4P4/4C4/9/9/9/3K5 w"), "black")).toBe(true);
    // 去掉炮架后，炮不构成将军
    expect(isKingInCheck(boardOf("4k4/9/9/9/9/4C4/9/9/9/3K5 w"), "black")).toBe(false);
  });
});

describe("终局判定", () => {
  it("将死判负", () => {
    const game = createGame(CHECKMATE_FEN);
    expect(game.legalMoves).toHaveLength(0);
    expect(game.check).toBe(true);
    expect(hasLegalMove(game.board, "black")).toBe(false);
    expect(game.status).toEqual({ type: "win", winner: "red", reason: "checkmate" });
    expect(describeStatus(game.status)).toContain("将死");
  });

  it("困毙时无棋可走的一方也判负", () => {
    const game = createGame(STALEMATE_FEN);
    expect(game.legalMoves).toHaveLength(0);
    expect(game.check).toBe(false);
    expect(game.status).toEqual({ type: "win", winner: "red", reason: "stalemate" });
    expect(describeStatus(game.status)).toContain("困毙");
  });

  it("三次重复局面判和", () => {
    let game = createGame();
    const horseCycle: Array<[number, number, number, number]> = [
      [9, 1, 7, 2],
      [0, 1, 2, 2],
      [7, 2, 9, 1],
      [2, 2, 0, 1],
    ];
    for (let round = 0; round < 2; round += 1) {
      for (const [fromRow, fromCol, toRow, toCol] of horseCycle) {
        game = makeGameMove(game, pickMove(game, fromRow, fromCol, toRow, toCol));
      }
      if (round === 0) expect(game.status).toEqual({ type: "playing" });
    }
    expect(game.status).toEqual({ type: "draw", reason: "repetition" });
    expect(describeStatus(game.status)).toContain("和棋");
  });

  it("长将方判负", () => {
    let game = createGame("4k4/9/4R4/9/9/9/9/9/9/5K3 b - - 0 1");
    const cycle: Array<[number, number, number, number]> = [
      [0, 4, 0, 3], // 将5平4
      [2, 4, 2, 3], // 车五平六，将军
      [0, 3, 0, 4], // 将4平5
      [2, 3, 2, 4], // 车六平五，再次将军
    ];
    for (let round = 0; round < 2; round += 1) {
      for (const [fromRow, fromCol, toRow, toCol] of cycle) {
        game = makeGameMove(game, pickMove(game, fromRow, fromCol, toRow, toCol));
      }
      if (round === 0) expect(game.status).toEqual({ type: "playing" });
    }
    expect(game.status).toEqual({
      type: "win",
      winner: "black",
      reason: "perpetual-check",
    });
  });

  it("连续 60 回合无吃子判和，吃子会清零计数", () => {
    const almostDraw = INITIAL_FEN.replace(" - - 0 1", " - - 119 1");
    let game = createGame(almostDraw);
    game = makeGameMove(game, pickMove(game, 9, 1, 7, 2));
    expect(game.halfmoveClock).toBe(120);
    expect(game.status).toEqual({ type: "draw", reason: "move-rule" });

    const captureFen = "3k5/9/9/9/9/r3R4/9/9/9/5K3 w - - 119 1";
    let captureGame = createGame(captureFen);
    captureGame = makeGameMove(captureGame, pickMove(captureGame, 5, 4, 5, 0));
    expect(captureGame.halfmoveClock).toBe(0);
    expect(captureGame.status).toEqual({ type: "playing" });
  });
});

describe("对局状态与悔棋", () => {
  it("落子后生成新快照，原局面不变，悔棋可回到上一步", () => {
    const initial = createGame();
    const fenBefore = boardToFen(initial.board);
    const move = pickMove(initial, 9, 1, 7, 2);
    const next = makeGameMove(initial, move);
    expect(boardToFen(initial.board)).toBe(fenBefore);
    expect(next.parent).toBe(initial);
    expect(next.moves).toHaveLength(1);
    expect(next.notations).toHaveLength(1);
    expect(next.turn).toBe("black");
    expect(undoGameMove(next)).toBe(initial);
    expect(undoGameMove(initial)).toBeNull();
  });

  it("非法走法会被拒绝", () => {
    const game = createGame();
    // 未过河的兵不能横走。
    const illegal = encodeMove(square(6, 0), square(6, 1));
    expect(() => makeGameMove(game, illegal)).toThrow();
    expect(isMoveLegal(game.board, "red", illegal)).toBe(false);
  });
});
