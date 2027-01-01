import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  colOf,
  engineToVertex,
  GOMOKU_LETTERS,
  rowOf,
  vertexAt,
  vertexLabel,
  vertexToEngine,
} from "../src/core/coords";
import {
  BOARD_CELL,
  BOARD_PAD,
  boardViewSize,
  starPoints,
  vertexForPoint,
} from "../src/ui/Board";

function read(file: string): string {
  return readFileSync(resolve(process.cwd(), file), "utf8");
}

describe("五子棋棋盘几何与坐标", () => {
  it("15 路棋盘 viewBox 为 644，交叉点中心命中正确", () => {
    expect(boardViewSize(15)).toBe(644);
    const centerX = BOARD_PAD + 7 * BOARD_CELL;
    const centerY = BOARD_PAD + 7 * BOARD_CELL;
    expect(vertexForPoint(centerX, centerY, 15)).toBe(112);
    expect(vertexForPoint(BOARD_PAD, BOARD_PAD, 15)).toBe(0);
    expect(vertexForPoint(BOARD_PAD + 14 * BOARD_CELL, BOARD_PAD + 14 * BOARD_CELL, 15)).toBe(224);
  });

  it("棋盘外与超出容差的点返回 null，边缘仍有容差", () => {
    expect(vertexForPoint(0, 0, 15)).toBeNull();
    expect(vertexForPoint(644, 644, 15)).toBeNull();
    expect(vertexForPoint(BOARD_PAD - 20, BOARD_PAD - 20, 15)).toBe(0);
    expect(vertexForPoint(BOARD_PAD - 28, BOARD_PAD - 28, 15)).toBeNull();
    expect(vertexForPoint(BOARD_PAD + 14 * BOARD_CELL + 36, BOARD_PAD, 15)).toBeNull();
  });

  it("落在两线之间时取最近交叉点", () => {
    expect(vertexForPoint(BOARD_PAD + 4.7 * BOARD_CELL, BOARD_PAD + 2 * BOARD_CELL + 2, 15)).toBe(
      2 * 15 + 5,
    );
    expect(vertexForPoint(BOARD_PAD + 4.6 * BOARD_CELL, BOARD_PAD + 4.6 * BOARD_CELL, 15)).toBe(
      5 * 15 + 5,
    );
  });

  it("15 路星位为四角与天元五点", () => {
    expect(starPoints(15)).toEqual([
      [3, 3],
      [3, 11],
      [11, 3],
      [11, 11],
      [7, 7],
    ]);
  });

  it("界面坐标 A–O 含 I，行号从下往上", () => {
    expect(GOMOKU_LETTERS).toBe("ABCDEFGHIJKLMNO");
    expect(GOMOKU_LETTERS).toHaveLength(15);
    expect(GOMOKU_LETTERS.includes("I")).toBe(true);
    expect(vertexLabel(112, 15)).toBe("H8");
    expect(vertexLabel(0, 15)).toBe("A15");
    expect(vertexLabel(14, 15)).toBe("O15");
    expect(vertexLabel(210, 15)).toBe("A1");
    expect(vertexLabel(224, 15)).toBe("O1");
    expect(rowOf(112, 15)).toBe(7);
    expect(colOf(112, 15)).toBe(7);
    expect(vertexAt(7, 7, 15)).toBe(112);
  });

  it("Rapfi 零基坐标与内部编号互转", () => {
    expect(vertexToEngine(112, 15)).toEqual({ x: 7, y: 7 });
    expect(vertexToEngine(0, 15)).toEqual({ x: 0, y: 0 });
    expect(vertexToEngine(224, 15)).toEqual({ x: 14, y: 14 });
    expect(engineToVertex({ x: 7, y: 7 }, 15)).toBe(112);
    expect(engineToVertex({ x: 0, y: 14 }, 15)).toBe(210);
    for (const vertex of [0, 1, 14, 15, 112, 210, 224]) {
      expect(engineToVertex(vertexToEngine(vertex, 15), 15)).toBe(vertex);
    }
  });

  it("棋盘组件带手数、最后一手、胜利金线与数据属性", () => {
    const board = read("src/ui/Board.tsx");
    expect(board).toContain("viewBox");
    expect(board).toContain("vertexForPoint");
    expect(board).toContain("onClick={handleClick}");
    expect(board).toContain("onPointerMove={handlePointerMove}");
    expect(board).toContain('role="group"');
    expect(board).toContain("wuziqi-board");
    expect(board).toContain("wuziqi-stone--last");
    expect(board).toContain("wuziqi-stone--win");
    expect(board).toContain("wuziqi-win-line");
    expect(board).toContain("data-vertex");
    expect(board).toContain("data-color");
    expect(board).toContain("data-move");
    expect(board).toContain("lastMove === vertex");
    expect(board).toContain("winningLine");
    expect(board).toContain("GOMOKU_LETTERS");
    expect(board).toContain("starPoints");
    expect(board).not.toContain("findWinningLine");
  });
});
