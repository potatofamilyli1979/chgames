import { groupAt, neighborsOf, simulateMove } from "../core/board";
import type { GameState } from "../core/types";

export interface FallbackOptions {
  /** 测试时可注入确定性随机数；默认 Math.random。 */
  rng?: () => number;
}

/**
 * 引擎不可用时的本地简化 AI：
 * 只走合法着法，优先提子，避免自杀式自紧一气，并给靠近上一手/天元的点加权。
 * 它不是强引擎，只保证“还能下、下得合法、不会立刻送死”。
 */
export function findFallbackMove(state: GameState, options: FallbackOptions = {}): number | null {
  if (state.phase !== "playing") return null;
  const rng = options.rng ?? Math.random;
  const size = state.size;
  const total = size * size;
  const neighbors = neighborsOf(size);
  const center = (size - 1) / 2;
  const candidates: Array<{ vertex: number; score: number }> = [];

  for (let vertex = 0; vertex < total; vertex += 1) {
    if (state.board[vertex] !== 0) continue;
    const simulation = simulateMove(state, vertex);
    if (!simulation.legal || !simulation.board) continue;

    let score = 0;
    const captured = simulation.captured?.length ?? 0;
    score += captured * 30;

    const own = groupAt(simulation.board, size, vertex);
    if (own) {
      if (own.liberties.length === 1) score -= 14;
      else if (own.liberties.length === 2) score -= 2;
      else score += Math.min(own.liberties.length, 6);
    }

    // 填自己的眼只会有害；除非这一手能提子或救棋。
    if (captured === 0) {
      let ownNeighbors = 0;
      for (const next of neighbors[vertex]) {
        if (state.board[next] === state.turn) ownNeighbors += 1;
      }
      if (ownNeighbors === neighbors[vertex].length) score -= 28;
    }

    // 靠近已有棋子和上一手，避免在空处乱下；开局给天元一点权重。
    let nearby = 0;
    for (const next of neighbors[vertex]) {
      if (state.board[next] !== 0) nearby += 1;
    }
    score += nearby * 2;
    const row = Math.floor(vertex / size);
    const col = vertex % size;
    const centerDistance = Math.abs(row - center) + Math.abs(col - center);
    score -= centerDistance * 0.08;
    if (state.lastMove !== null) {
      const lastRow = Math.floor(state.lastMove / size);
      const lastCol = state.lastMove % size;
      const distance = Math.abs(row - lastRow) + Math.abs(col - lastCol);
      score += Math.max(0, 5 - distance) * 0.6;
    }
    score += rng() * 0.4;
    candidates.push({ vertex, score });
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  const top = candidates.slice(0, Math.min(3, candidates.length));
  const chosen = top[Math.min(top.length - 1, Math.floor(rng() * top.length))];
  return chosen.vertex;
}
