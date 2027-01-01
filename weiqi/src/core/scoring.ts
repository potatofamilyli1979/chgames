import { neighborsOf } from "./board";
import type { GameResult, GameState, ScoreEstimate, Stone } from "./types";

/**
 * 中国规则数子法：
 * - 活子 + 只被该方活子围住的空点（地域）都算该方。
 * - 双方活子都相邻的空域是公共气，不计入任何一方。
 * - 被标记为死子的棋组先从盘面移除，再计算地域。
 * - 白方加贴目。
 */
export function computeScore(
  state: GameState,
  deadStones: readonly number[] = state.deadStones,
): ScoreEstimate {
  const size = state.size;
  const total = size * size;
  const live: Stone[] = state.board.slice();
  for (const vertex of deadStones) {
    if (vertex >= 0 && vertex < total) live[vertex] = 0;
  }

  const neighbors = neighborsOf(size);
  const territory = new Array<number>(total).fill(0);
  const visited = new Uint8Array(total);
  let blackTerritory = 0;
  let whiteTerritory = 0;
  let neutral = 0;

  for (let start = 0; start < total; start += 1) {
    if (live[start] !== 0 || visited[start] === 1) continue;
    const region: number[] = [];
    const stack = [start];
    visited[start] = 1;
    let touchesBlack = false;
    let touchesWhite = false;
    while (stack.length > 0) {
      const vertex = stack.pop() as number;
      region.push(vertex);
      for (const next of neighbors[vertex]) {
        const stone = live[next];
        if (stone === 0) {
          if (visited[next] === 0) {
            visited[next] = 1;
            stack.push(next);
          }
        } else if (stone === 1) {
          touchesBlack = true;
        } else if (stone === 2) {
          touchesWhite = true;
        }
      }
    }
    const owner = touchesBlack && !touchesWhite ? 1 : touchesWhite && !touchesBlack ? 2 : 0;
    for (const vertex of region) territory[vertex] = owner;
    if (owner === 1) blackTerritory += region.length;
    else if (owner === 2) whiteTerritory += region.length;
    else neutral += region.length;
  }

  let blackStones = 0;
  let whiteStones = 0;
  for (let i = 0; i < total; i += 1) {
    if (live[i] === 1) blackStones += 1;
    else if (live[i] === 2) whiteStones += 1;
  }

  const blackArea = blackStones + blackTerritory;
  const whiteArea = whiteStones + whiteTerritory;
  const blackScore = blackArea;
  const whiteScore = whiteArea + state.komi;
  const margin = blackScore - whiteScore;
  const winner = margin > 0 ? 1 : margin < 0 ? 2 : null;

  return {
    blackStones,
    whiteStones,
    blackTerritory,
    whiteTerritory,
    neutral,
    blackArea,
    whiteArea,
    blackScore,
    whiteScore,
    margin,
    winner,
    komi: state.komi,
    territory,
  };
}

export function resultFromScore(estimate: ScoreEstimate): GameResult {
  return {
    winner: estimate.winner,
    method: "area",
    blackScore: estimate.blackScore,
    whiteScore: estimate.whiteScore,
    margin: estimate.margin,
    blackArea: estimate.blackArea,
    whiteArea: estimate.whiteArea,
    blackTerritory: estimate.blackTerritory,
    whiteTerritory: estimate.whiteTerritory,
    komi: estimate.komi,
  };
}
