import { countRanks, sortCards } from "../core/cards";
import type { GameState } from "../core/engine";
import { generatePlays, type PlayOption } from "../core/generate";
import type { Pattern } from "../core/pattern";
import type { TacticalContext } from "./context";
import type { EvaluatedCandidate } from "./evaluation";
import { estimateTurns } from "./heuristic";
import { sampleWorld } from "./search";

/**
 * 残局确定化 Min-Max 原型。
 *
 * 只根据 PlayerView + CardMemory 采样对手手牌；每个采样世界内部是一场
 * 完全信息博弈。根候选来自现有硬规则和评分筛选后的 pool，因此不会绕过
 * 已经调好的送牌/报单/控制牌规则。
 */

export interface EndgameSearchOptions {
  /** 确定化采样使用的随机源。 */
  rng?: () => number;
  /** 确定化采样局数。 */
  samples?: number;
  /** 根候选数，按基础分取前 N 名。 */
  maxCandidates?: number;
  /** 每个根候选/采样搜索的最大深度（步数）。 */
  maxDepth?: number;
  /** 单次根候选/采样搜索的节点预算。到达后使用静态评估。 */
  nodeBudget?: number;
  /** 整次决策的时间预算；超时会丢弃当前未完成的采样。 */
  timeLimitMs?: number;
  /** 注入时间源；默认 Date.now。 */
  now?: () => number;
}

export interface EndgameSearchResult {
  candidate: EvaluatedCandidate;
  /** 从根玩家视角看的平均价值：+1 胜，-1 负，中间为静态评估。 */
  value: number;
  /** 实际完成并计入平均值的采样数。 */
  samples: number;
  nodes: number;
  timedOut: boolean;
}

interface SearchLastPlay {
  player: number;
  pattern: Pattern;
}

interface SearchState {
  hands: [number[], number[], number[]];
  currentPlayer: number;
  lastPlay: SearchLastPlay | null;
  passCount: number;
  landlord: number;
}

type SearchMove =
  | { pass: true }
  | { pass: false; option: PlayOption };

interface SearchBudget {
  nodes: number;
  nodeLimit: number;
  deadline: number;
  aborted: boolean;
  now: () => number;
}

const DEFAULT_OPTIONS: Required<Omit<EndgameSearchOptions, "rng" | "now">> = {
  samples: 10,
  maxCandidates: 4,
  maxDepth: 12,
  nodeBudget: 1000,
  timeLimitMs: 400,
};

function nextPlayer(player: number): number {
  return (player + 1) % 3;
}

function cloneSearchState(state: SearchState): SearchState {
  return {
    hands: [
      state.hands[0].slice(),
      state.hands[1].slice(),
      state.hands[2].slice(),
    ],
    currentPlayer: state.currentPlayer,
    lastPlay: state.lastPlay
      ? {
          player: state.lastPlay.player,
          pattern: { ...state.lastPlay.pattern },
        }
      : null,
    passCount: state.passCount,
    landlord: state.landlord,
  };
}

function fromGameState(state: GameState): SearchState {
  if (state.landlord === null) throw new Error("残局搜索需要已经确定地主");
  return {
    hands: [
      state.hands[0].slice(),
      state.hands[1].slice(),
      state.hands[2].slice(),
    ],
    currentPlayer: state.currentPlayer,
    lastPlay: state.lastPlay
      ? {
          player: state.lastPlay.player,
          pattern: { ...state.lastPlay.pattern },
        }
      : null,
    passCount: state.passCount,
    landlord: state.landlord,
  };
}

function terminalValue(state: SearchState): number | null {
  if (state.hands[state.landlord].length === 0) return 1;
  for (let player = 0; player < 3; player++) {
    if (player !== state.landlord && state.hands[player].length === 0) return -1;
  }
  return null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * 无胜负终局时的静态评估：用最快手数估计谁更接近走完，并给当前行动方
 * 很小的先手修正。它只在深度/节点预算截断时使用，不参与终局胜负。
 */
function staticValue(state: SearchState): number {
  const landlordTurns = estimateTurns(countRanks(state.hands[state.landlord]));
  let farmerTurns = Number.POSITIVE_INFINITY;
  for (let player = 0; player < 3; player++) {
    if (player === state.landlord) continue;
    farmerTurns = Math.min(farmerTurns, estimateTurns(countRanks(state.hands[player])));
  }
  let value = (farmerTurns - landlordTurns) * 0.35;
  value += state.currentPlayer === state.landlord ? 0.03 : -0.03;
  return clamp(value, -0.9, 0.9);
}

function legalMoves(state: SearchState): SearchMove[] {
  const previous = state.lastPlay?.pattern ?? null;
  const moves: SearchMove[] = generatePlays(state.hands[state.currentPlayer], previous).map(
    (option) => ({ pass: false, option }),
  );
  if (previous !== null) moves.push({ pass: true });
  return moves;
}

function isBombLike(option: PlayOption): boolean {
  const type = option.pattern.type;
  return (
    type === "bomb" ||
    type === "rocket" ||
    type === "four1" ||
    type === "four2"
  );
}

/** 能走完优先，其次不用炸弹、出牌张数多、主点数小。 */
function orderedMoves(state: SearchState, moves: SearchMove[]): SearchMove[] {
  const handSize = state.hands[state.currentPlayer].length;
  return moves
    .map((move, index) => ({
      move,
      index,
      finish: move.pass ? 1 : move.option.cards.length === handSize ? 0 : 1,
      bomb: !move.pass && isBombLike(move.option) ? 1 : 0,
      count: move.pass ? -1 : move.option.cards.length,
      rank: move.pass ? 99 : move.option.pattern.mainRank,
    }))
    .sort(
      (a, b) =>
        a.finish - b.finish ||
        a.bomb - b.bomb ||
        b.count - a.count ||
        a.rank - b.rank ||
        a.index - b.index,
    )
    .map((entry) => entry.move);
}

function applyMove(state: SearchState, move: SearchMove): SearchState {
  const next = cloneSearchState(state);
  const player = next.currentPlayer;
  if (move.pass) {
    if (next.lastPlay === null) throw new Error("首出不能不出");
    next.passCount++;
    if (next.passCount >= 2 && next.lastPlay) {
      next.currentPlayer = next.lastPlay.player;
      next.lastPlay = null;
      next.passCount = 0;
    } else {
      next.currentPlayer = nextPlayer(player);
    }
    return next;
  }

  const used = new Set(move.option.cards);
  next.hands[player] = sortCards(next.hands[player].filter((card) => !used.has(card)));
  next.lastPlay = { player, pattern: { ...move.option.pattern } };
  next.passCount = 0;
  next.currentPlayer = nextPlayer(player);
  return next;
}

function minimax(
  state: SearchState,
  depth: number,
  alpha: number,
  beta: number,
  limit: SearchBudget,
  maxDepth: number,
): number {
  const terminal = terminalValue(state);
  if (terminal !== null) return terminal;

  if (limit.now() >= limit.deadline) {
    limit.aborted = true;
    return staticValue(state);
  }
  if (depth >= maxDepth || limit.nodes >= limit.nodeLimit) {
    return staticValue(state);
  }
  limit.nodes++;

  const maximizing = state.currentPlayer === state.landlord;
  const moves = orderedMoves(state, legalMoves(state));
  let best = maximizing ? -1.1 : 1.1;

  for (const move of moves) {
    const value = minimax(
      applyMove(state, move),
      depth + 1,
      alpha,
      beta,
      limit,
      maxDepth,
    );
    if (maximizing) {
      best = Math.max(best, value);
      alpha = Math.max(alpha, best);
    } else {
      best = Math.min(best, value);
      beta = Math.min(beta, best);
    }
    if (alpha >= beta) break;
    if (limit.aborted) break;
  }
  return best;
}

function rootMove(candidate: EvaluatedCandidate): SearchMove {
  if (candidate.pass || !candidate.option) return { pass: true };
  return { pass: false, option: candidate.option };
}

function rootValue(value: number, rootIsLandlord: boolean): number {
  return rootIsLandlord ? value : -value;
}

export function searchEndgameMinimax(
  context: TacticalContext,
  pool: readonly EvaluatedCandidate[],
  options: EndgameSearchOptions = {},
): EndgameSearchResult[] {
  const config = { ...DEFAULT_OPTIONS, ...options };
  const rng = options.rng ?? Math.random;
  const now = options.now ?? Date.now;
  const top = [...pool]
    .sort((a, b) => b.baseScore - a.baseScore)
    .slice(0, config.maxCandidates);
  if (top.length <= 1) {
    return top.map((candidate) => ({
      candidate,
      value: 0.5,
      samples: 0,
      nodes: 0,
      timedOut: false,
    }));
  }

  const samples: GameState[] = [];
  for (let attempt = 0; attempt < config.samples * 20 && samples.length < config.samples; attempt++) {
    const sampled = sampleWorld(context.view, context.memory, rng);
    if (sampled) samples.push(sampled.state);
  }
  if (samples.length === 0) {
    return top.map((candidate) => ({
      candidate,
      value: 0.5,
      samples: 0,
      nodes: 0,
      timedOut: false,
    }));
  }

  const deadline = now() + config.timeLimitMs;
  const rootIsLandlord = context.view.player === context.view.landlord;
  const totals = top.map(() => 0);
  const sampleCounts = top.map(() => 0);
  const nodeCounts = top.map(() => 0);
  let timedOut = false;

  for (const sample of samples) {
    if (now() >= deadline) {
      timedOut = true;
      break;
    }
    const rootState = fromGameState(sample);
    const values: number[] = [];
    const budgets: SearchBudget[] = [];
    let aborted = false;

    for (const candidate of top) {
      const move = rootMove(candidate);
      const child = applyMove(rootState, move);
      const budget: SearchBudget = {
        nodes: 0,
        nodeLimit: config.nodeBudget,
        deadline,
        aborted: false,
        now,
      };
      const value = minimax(child, 0, -1.1, 1.1, budget, config.maxDepth);
      values.push(rootValue(value, rootIsLandlord));
      budgets.push(budget);
      if (budget.aborted) {
        aborted = true;
        timedOut = true;
        break;
      }
    }

    if (aborted) break;
    for (let index = 0; index < top.length; index++) {
      totals[index]! += values[index]!;
      sampleCounts[index]! += 1;
      nodeCounts[index]! += budgets[index]!.nodes;
    }
  }

  return top.map((candidate, index) => ({
    candidate,
    value: sampleCounts[index]! > 0 ? totals[index]! / sampleCounts[index]! : 0.5,
    samples: sampleCounts[index]!,
    nodes: nodeCounts[index]!,
    timedOut,
  }));
}
