/**
 * 标准扑克牌点数牌的花色点数位置。
 *
 * x/y 是相对“点数区域”的归一化坐标：x 向右、y 向上，范围约 -0.6..0.6。
 * 点数区域是牌面中央约 62% 宽、68% 高的矩形，底部点数和真实纸牌一样倒置。
 * 位置取自传统的 Bicycle 式标准纸牌排布。
 */
export interface PipPosition {
  x: number;
  y: number;
  rotate: boolean;
}

function layout(rows: ReadonlyArray<readonly [number, number, boolean]>): PipPosition[] {
  return rows.map(([x, y, rotate]) => ({ x, y, rotate }));
}

export const PIP_LAYOUTS: Readonly<Record<number, readonly PipPosition[]>> = {
  1: layout([[0, 0, false]]),
  2: layout([
    [0, 0.58, false],
    [0, -0.58, true],
  ]),
  3: layout([
    [0, 0.58, false],
    [0, 0, false],
    [0, -0.58, true],
  ]),
  4: layout([
    [-0.38, 0.58, false],
    [0.38, 0.58, false],
    [-0.38, -0.58, true],
    [0.38, -0.58, true],
  ]),
  5: layout([
    [-0.38, 0.58, false],
    [0.38, 0.58, false],
    [0, 0, false],
    [-0.38, -0.58, true],
    [0.38, -0.58, true],
  ]),
  6: layout([
    [-0.38, 0.58, false],
    [0.38, 0.58, false],
    [-0.38, 0, true],
    [0.38, 0, true],
    [-0.38, -0.58, true],
    [0.38, -0.58, true],
  ]),
  7: layout([
    [-0.38, 0.58, false],
    [0.38, 0.58, false],
    [0, 0.25, false],
    [-0.38, 0, false],
    [0.38, 0, false],
    [-0.38, -0.58, true],
    [0.38, -0.58, true],
  ]),
  8: layout([
    [-0.38, 0.58, false],
    [0.38, 0.58, false],
    [0, 0.25, false],
    [-0.38, 0, false],
    [0.38, 0, false],
    [0, -0.25, true],
    [-0.38, -0.58, true],
    [0.38, -0.58, true],
  ]),
  9: layout([
    [-0.38, 0.58, false],
    [0.38, 0.58, false],
    [-0.38, 0.22, false],
    [0.38, 0.22, false],
    [0, 0, false],
    [-0.38, -0.22, true],
    [0.38, -0.22, true],
    [-0.38, -0.58, true],
    [0.38, -0.58, true],
  ]),
  10: layout([
    [-0.38, 0.58, false],
    [0.38, 0.58, false],
    [0, 0.38, false],
    [-0.38, 0.18, false],
    [0.38, 0.18, false],
    [-0.38, -0.18, true],
    [0.38, -0.18, true],
    [0, -0.38, true],
    [-0.38, -0.58, true],
    [0.38, -0.58, true],
  ]),
};

export type CardFaceKind = "pip" | "ace" | "court" | "joker";

// rank 0..14 对应 3 4 5 6 7 8 9 10 J Q K A 2 小王 大王
export function cardFaceKind(rank: number): CardFaceKind {
  if (rank >= 13) return "joker";
  if (rank >= 8 && rank <= 10) return "court";
  if (rank === 11) return "ace";
  return "pip";
}

/** 数字牌（含 A 和 2）在牌面中央应画出的花色数量；J/Q/K/王没有花色点数。 */
export function pipCountForRank(rank: number): number | null {
  if (rank >= 8 && rank <= 10) return null;
  if (rank >= 13) return null;
  if (rank === 11) return 1;
  if (rank === 12) return 2;
  return rank + 3;
}

export function pipPositionsForRank(rank: number): readonly PipPosition[] {
  const count = pipCountForRank(rank);
  return count === null ? [] : PIP_LAYOUTS[count] ?? [];
}
