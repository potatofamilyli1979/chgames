import { describe, expect, it } from "vitest";
import { INITIAL_FEN, parseFen } from "../src/core/board";
import { moveToChineseNotation } from "../src/core/notation";
import { encodeMove, square } from "../src/core/types";

function notation(fen: string, fromRow: number, fromCol: number, toRow: number, toCol: number): string {
  const { board } = parseFen(fen);
  return moveToChineseNotation(
    board,
    encodeMove(square(fromRow, fromCol), square(toRow, toCol)),
  );
}

const INITIAL_RED = INITIAL_FEN;
const INITIAL_BLACK = INITIAL_FEN.replace(" w ", " b ");

describe("中文棋谱记法", () => {
  it("红方开局常用记法", () => {
    expect(notation(INITIAL_RED, 7, 7, 7, 4)).toBe("炮二平五");
    expect(notation(INITIAL_RED, 9, 1, 7, 2)).toBe("马八进七");
    expect(notation(INITIAL_RED, 9, 2, 7, 4)).toBe("相七进五");
    expect(notation(INITIAL_RED, 9, 3, 8, 4)).toBe("仕六进五");
    expect(notation(INITIAL_RED, 9, 0, 8, 0)).toBe("车九进一");
    expect(notation(INITIAL_RED, 9, 4, 8, 4)).toBe("帅五进一");
    expect(notation(INITIAL_RED, 6, 4, 5, 4)).toBe("兵五进一");
  });

  it("黑方使用阿拉伯数字记谱", () => {
    expect(notation(INITIAL_BLACK, 0, 1, 2, 2)).toBe("马2进3");
    expect(notation(INITIAL_BLACK, 2, 7, 2, 4)).toBe("炮8平5");
    expect(notation(INITIAL_BLACK, 3, 0, 4, 0)).toBe("卒1进1");
    expect(notation(INITIAL_BLACK, 0, 4, 1, 4)).toBe("将5进1");
  });

  it("过河兵横走用“平”和目标列号", () => {
    const fen = "3k5/9/9/9/4P4/9/9/9/9/5K3 w - - 0 1";
    expect(notation(fen, 4, 4, 4, 5)).toBe("兵五平四");
    expect(notation(fen, 4, 4, 4, 3)).toBe("兵五平六");
  });

  it("同一列有多个同种棋子时使用前/后区分", () => {
    const fen = "4k4/9/9/9/9/R8/9/R8/9/3K5 w - - 0 1";
    // 用前/后区分时，按棋谱惯例省略起始列号。
    expect(notation(fen, 7, 0, 7, 1)).toBe("后车平八");
    expect(notation(fen, 5, 0, 5, 1)).toBe("前车平八");
  });

  it("退子使用“退”", () => {
    const fen = "3k5/9/9/9/9/4R4/9/9/9/5K3 w - - 0 1";
    expect(notation(fen, 5, 4, 7, 4)).toBe("车五退二");
    expect(notation(fen, 5, 4, 3, 4)).toBe("车五进二");
  });
});
