import { describe, expect, it } from "vitest";
import {
  BOARD_CELL,
  BOARD_PAD,
  boardViewSize,
  vertexForPoint,
} from "../src/ui/Board";

describe("棋盘命中与缩放", () => {
  it("19/13/9 路 viewBox 随棋盘大小等比变化", () => {
    expect(boardViewSize(19)).toBe((19 - 1) * 40 + 84);
    expect(boardViewSize(13)).toBe((13 - 1) * 40 + 84);
    expect(boardViewSize(9)).toBe((9 - 1) * 40 + 84);
  });

  it("点击交叉点中心命中该点", () => {
    for (const [row, col] of [
      [0, 0],
      [3, 9],
      [9, 9],
      [18, 18],
    ]) {
      const vertex = vertexForPoint(
        BOARD_PAD + col * BOARD_CELL,
        BOARD_PAD + row * BOARD_CELL,
        19,
      );
      expect(vertex).toBe(row * 19 + col);
    }
  });

  it("点击最近交叉点：落在两线之间时仍取最近点", () => {
    // 在 (2,4) 与 (2,5) 之间，略靠近 (2,5)
    const vertex = vertexForPoint(
      BOARD_PAD + 4.7 * BOARD_CELL,
      BOARD_PAD + 2 * BOARD_CELL + 2,
      19,
    );
    expect(vertex).toBe(2 * 19 + 5);
    // 在 (4,4) 与 (5,5) 之间，略靠近 (5,5)
    const near = vertexForPoint(
      BOARD_PAD + 4.6 * BOARD_CELL,
      BOARD_PAD + 4.6 * BOARD_CELL,
      19,
    );
    expect(near).toBe(5 * 19 + 5);
  });

  it("坐标/边框外、容差之外的点击不落子", () => {
    expect(vertexForPoint(0, 0, 19)).toBeNull();
    expect(vertexForPoint(4, 4, 19)).toBeNull();
    // 最右侧交叉点之外很远
    expect(vertexForPoint(BOARD_PAD + 18 * BOARD_CELL + 36, BOARD_PAD, 19)).toBeNull();
    // 9 路棋盘上超出 9 路的坐标
    expect(vertexForPoint(BOARD_PAD + 9 * BOARD_CELL, BOARD_PAD, 9)).toBeNull();
  });

  it("边缘交叉点仍有足够的命中容差", () => {
    // 坐标边框内、距 A19 约 0.7 格的位置仍应取 A19
    expect(vertexForPoint(BOARD_PAD - 20, BOARD_PAD - 20, 19)).toBe(0);
    // 再往外超出四舍五入范围/容差则忽略
    expect(vertexForPoint(BOARD_PAD - 28, BOARD_PAD - 28, 19)).toBeNull();
  });
});
