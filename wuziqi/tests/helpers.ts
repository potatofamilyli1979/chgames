import { createGame, playMove } from "../src/core/game";
import {
  BLACK,
  type Color,
  type GameState,
  type Stone,
} from "../src/core/types";

export interface StoneSpec {
  row: number;
  col: number;
  color: Color;
}

/** 用指定棋子搭一个局面（不做合法性/历史检查，适合规则与 AI 单元测试）。 */
export function positionWithStones(
  size: number,
  stones: readonly StoneSpec[],
  turn: Color = BLACK,
): GameState {
  const board: Stone[] = new Array<Stone>(size * size).fill(0);
  for (const stone of stones) {
    if (stone.row < 0 || stone.row >= size || stone.col < 0 || stone.col >= size) {
      throw new Error(`坐标越界：${stone.row},${stone.col}`);
    }
    board[stone.row * size + stone.col] = stone.color;
  }
  return { ...createGame(size), board, turn };
}

/** 依次落子（颜色由当前 turn 决定），返回最终局面。 */
export function playSequence(
  state: GameState,
  moves: readonly (readonly [number, number])[],
): GameState {
  let current = state;
  for (const [row, col] of moves) {
    if (current.phase !== "playing") break;
    current = playMove(current, row * current.size + col);
  }
  return current;
}

/** 在行优先棋盘上放一串连续棋子；用于摆出四连/五连。 */
export function line(
  row: number,
  col: number,
  dr: number,
  dc: number,
  count: number,
  color: Color,
): StoneSpec[] {
  const stones: StoneSpec[] = [];
  for (let i = 0; i < count; i += 1) {
    stones.push({ row: row + dr * i, col: col + dc * i, color });
  }
  return stones;
}
