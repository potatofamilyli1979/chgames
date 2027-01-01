import { findWinningLine, otherColor } from "../core/board";
import type { Color, GameState, Stone } from "../core/types";

const DIRECTIONS: readonly (readonly [number, number])[] = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

function patternScore(count: number, openEnds: number): number {
  if (count >= 5) return 1_000_000;
  if (count === 4) return openEnds >= 2 ? 120_000 : openEnds === 1 ? 12_000 : 0;
  if (count === 3) return openEnds >= 2 ? 12_000 : openEnds === 1 ? 1_200 : 0;
  if (count === 2) return openEnds >= 2 ? 900 : openEnds === 1 ? 160 : 0;
  if (count === 1) return openEnds >= 2 ? 36 : openEnds === 1 ? 6 : 0;
  return 0;
}

/** 假设在 vertex 落 color 的子，按四个方向连子长度与开放端数打分。 */
function evaluatePlacement(
  board: readonly Stone[],
  size: number,
  vertex: number,
  color: Color,
): number {
  const row = Math.floor(vertex / size);
  const col = vertex % size;
  let score = 0;
  for (const [dr, dc] of DIRECTIONS) {
    let count = 1;
    let openEnds = 0;
    let r = row + dr;
    let c = col + dc;
    while (r >= 0 && r < size && c >= 0 && c < size && board[r * size + c] === color) {
      count += 1;
      r += dr;
      c += dc;
    }
    if (r >= 0 && r < size && c >= 0 && c < size && board[r * size + c] === 0) {
      openEnds += 1;
    }
    r = row - dr;
    c = col - dc;
    while (r >= 0 && r < size && c >= 0 && c < size && board[r * size + c] === color) {
      count += 1;
      r -= dr;
      c -= dc;
    }
    if (r >= 0 && r < size && c >= 0 && c < size && board[r * size + c] === 0) {
      openEnds += 1;
    }
    score += patternScore(count, openEnds);
  }
  return score;
}

function candidateVertices(state: GameState): number[] {
  const { board, size } = state;
  const total = size * size;
  const near = new Uint8Array(total);
  let anyStone = false;
  for (let vertex = 0; vertex < total; vertex += 1) {
    if (board[vertex] === 0) continue;
    anyStone = true;
    const row = Math.floor(vertex / size);
    const col = vertex % size;
    for (let dr = -2; dr <= 2; dr += 1) {
      for (let dc = -2; dc <= 2; dc += 1) {
        const r = row + dr;
        const c = col + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const index = r * size + c;
        if (board[index] === 0) near[index] = 1;
      }
    }
  }
  if (!anyStone) return [Math.floor(size / 2) * size + Math.floor(size / 2)];
  const candidates: number[] = [];
  for (let vertex = 0; vertex < total; vertex += 1) {
    if (near[vertex] === 1 && board[vertex] === 0) candidates.push(vertex);
  }
  if (candidates.length > 0) return candidates;
  // 几乎所有交叉点都被占据时，退回到全盘空点，保证还能落子。
  for (let vertex = 0; vertex < total; vertex += 1) {
    if (board[vertex] === 0) candidates.push(vertex);
  }
  return candidates;
}

/**
 * 引擎失败时的本地简化 AI（只保证合法、会成五、会堵对方成五，并优先靠近已有棋子和天元）。
 * 它不是强引擎；正常对局由 Rapfi 驱动，只有 Rapfi 不可用时才降级到这里。
 */
export function findFallbackMove(state: GameState): number | null {
  if (state.phase !== "playing") return null;
  const { board, size } = state;
  const me = state.turn;
  const opponent = otherColor(me);
  const candidates = candidateVertices(state);
  if (candidates.length === 0) return null;

  // 1. 自己能成五，直接赢。
  for (const vertex of candidates) {
    if (findWinningLine(board, size, vertex, me)) return vertex;
  }
  // 2. 对方下一手能成五，必须堵；若有多处，先堵最靠近天元的一处。
  const center = (size - 1) / 2;
  const centerDistance = (vertex: number): number =>
    Math.abs(Math.floor(vertex / size) - center) + Math.abs((vertex % size) - center);
  const blocks = candidates
    .filter((vertex) => findWinningLine(board, size, vertex, opponent) !== null)
    .sort((a, b) => centerDistance(a) - centerDistance(b));
  if (blocks.length > 0) return blocks[0];

  // 3. 一层的攻防形态评分。
  let best: { vertex: number; score: number } | null = null;
  for (const vertex of candidates) {
    const attack = evaluatePlacement(board, size, vertex, me);
    const defense = evaluatePlacement(board, size, vertex, opponent);
    const row = Math.floor(vertex / size);
    const col = vertex % size;
    let neighbors = 0;
    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        if (dr === 0 && dc === 0) continue;
        const r = row + dr;
        const c = col + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        if (board[r * size + c] !== 0) neighbors += 1;
      }
    }
    const score = attack * 1.08 + defense + neighbors * 0.6 - centerDistance(vertex) * 0.04;
    if (
      best === null ||
      score > best.score ||
      (score === best.score && centerDistance(vertex) < centerDistance(best.vertex))
    ) {
      best = { vertex, score };
    }
  }
  return best?.vertex ?? null;
}

/** 供测试与离线分析：某个空点对某方的形态分。 */
export function scoreFallbackPlacement(
  board: readonly Stone[],
  size: number,
  vertex: number,
  color: Color,
): number {
  return evaluatePlacement(board, size, vertex, color);
}
