/**
 * 固定种子的 Zobrist 哈希。
 * 两套独立的 32 位哈希：第一套用作置换表索引，第二套用于校验，降低碰撞影响。
 */
let seed = 0x2f6e2b1;

function nextRandom(): number {
  // xorshift32，结果保持为有符号 32 位整数，方便 Int32Array 存储和 XOR。
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  return seed | 0;
}

function filled(length: number): Int32Array {
  const array = new Int32Array(length);
  for (let i = 0; i < length; i += 1) array[i] = nextRandom();
  return array;
}

/** 每种棋子（红 7 种 + 黑 7 种）在每个格子的哈希。 */
export const PIECE_KEY_1 = filled(14 * 90);
export const PIECE_KEY_2 = filled(14 * 90);
export const SIDE_KEY_1 = nextRandom();
export const SIDE_KEY_2 = nextRandom();

/** 棋子编码 -> 0..13。红方正数映射到 0-6，黑方负数映射到 7-13。 */
export function zobristPieceIndex(code: number): number {
  return code > 0 ? code - 1 : 7 + (-code - 1);
}

export function pieceHash1(code: number, sq: number): number {
  return PIECE_KEY_1[zobristPieceIndex(code) * 90 + sq];
}

export function pieceHash2(code: number, sq: number): number {
  return PIECE_KEY_2[zobristPieceIndex(code) * 90 + sq];
}
