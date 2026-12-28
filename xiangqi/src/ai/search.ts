import {
  generateLegalCaptures,
  generateLegalMoves,
  isKingInCheck,
  playMoveOnBoard,
  undoMoveOnBoard,
} from "../core/moves";
import {
  otherSide,
  PIECE_VALUE,
  type Board,
  type Move,
  type PieceType,
  type Side,
  moveFrom,
  moveTo,
} from "../core/types";
import { evaluate } from "./evaluate";
import {
  SIDE_KEY_1,
  SIDE_KEY_2,
  pieceHash1,
  pieceHash2,
} from "./zobrist";

export const MATE_SCORE = 1_000_000;
const INF = 2_000_000;
const MATE_THRESHOLD = MATE_SCORE - 1_000;
const MAX_PLY = 64;
const QDEPTH_LIMIT = 20;
const TT_BITS = 17;
const TT_SIZE = 1 << TT_BITS;
const TT_MASK = TT_SIZE - 1;
const TT_UPPER = 0;
const TT_LOWER = 1;
const TT_EXACT = 2;
const ABORT = Symbol("xiangqi-search-abort");

export type Difficulty = "easy" | "normal" | "hard";

export const DIFFICULTY_OPTIONS: ReadonlyArray<{ id: Difficulty; label: string }> = [
  { id: "easy", label: "简单" },
  { id: "normal", label: "普通" },
  { id: "hard", label: "困难" },
];

export interface SearchOptions {
  /** 最大搜索深度（单位：半回合）。 */
  maxDepth: number;
  /** 时间上限（毫秒）。不传则不限制，仅按深度搜索。 */
  timeMs?: number;
  /** 简单难度使用：在最佳分数附近随机选择一个着法（阈值，单位：厘兵）。 */
  randomness?: number;
  /** 可注入的随机源，便于测试复现。 */
  random?: () => number;
}

export interface SearchResult {
  move: Move | null;
  score: number;
  depth: number;
  nodes: number;
  timeMs: number;
}

export function optionsForDifficulty(difficulty: Difficulty): SearchOptions {
  switch (difficulty) {
    case "easy":
      return { maxDepth: 2, timeMs: 400, randomness: 120 };
    case "normal":
      return { maxDepth: 4, timeMs: 800 };
    case "hard":
      return { maxDepth: 6, timeMs: 1600 };
  }
}

function scoreToTt(score: number, ply: number): number {
  if (score > MATE_THRESHOLD) return score + ply;
  if (score < -MATE_THRESHOLD) return score - ply;
  return score;
}

function scoreFromTt(score: number, ply: number): number {
  if (score > MATE_THRESHOLD) return score - ply;
  if (score < -MATE_THRESHOLD) return score + ply;
  return score;
}

class Searcher {
  private readonly board: Board;
  private turn: Side;
  private readonly maxDepth: number;
  private readonly timeMs?: number;
  private readonly randomness: number;
  private readonly random: () => number;

  private hash1 = 0;
  private hash2 = 0;
  private nodes = 0;
  private deadline = Infinity;
  private readonly pathHashes: number[] = [];

  private readonly ttKeys = new Int32Array(TT_SIZE);
  private readonly ttDepth = new Int8Array(TT_SIZE);
  private readonly ttScores = new Int32Array(TT_SIZE);
  private readonly ttFlags = new Int8Array(TT_SIZE);
  private readonly ttMoves = new Int32Array(TT_SIZE);
  private readonly killers = new Int32Array(MAX_PLY * 2);
  private readonly history = new Int32Array(90 * 90);

  constructor(board: Board, turn: Side, options: SearchOptions) {
    this.board = board.slice();
    this.turn = turn;
    this.maxDepth = Math.max(1, Math.min(20, Math.floor(options.maxDepth)));
    this.timeMs = options.timeMs;
    this.randomness = options.randomness ?? 0;
    this.random = options.random ?? Math.random;
    this.computeInitialHash();
    this.pathHashes.push(this.hash1);
  }

  private computeInitialHash(): void {
    let h1 = 0;
    let h2 = 0;
    for (let sq = 0; sq < 90; sq += 1) {
      const code = this.board[sq];
      if (code !== 0) {
        h1 ^= pieceHash1(code, sq);
        h2 ^= pieceHash2(code, sq);
      }
    }
    if (this.turn === "black") {
      h1 ^= SIDE_KEY_1;
      h2 ^= SIDE_KEY_2;
    }
    this.hash1 = h1;
    this.hash2 = h2;
  }

  private makeMove(move: Move): number {
    const from = moveFrom(move);
    const to = moveTo(move);
    const piece = this.board[from];
    const captured = this.board[to];
    this.hash1 ^= pieceHash1(piece, from) ^ pieceHash1(piece, to) ^ SIDE_KEY_1;
    this.hash2 ^= pieceHash2(piece, from) ^ pieceHash2(piece, to) ^ SIDE_KEY_2;
    if (captured !== 0) {
      this.hash1 ^= pieceHash1(captured, to);
      this.hash2 ^= pieceHash2(captured, to);
    }
    this.board[from] = 0;
    this.board[to] = piece;
    this.turn = otherSide(this.turn);
    return captured;
  }

  private unmakeMove(move: Move, captured: number): void {
    const from = moveFrom(move);
    const to = moveTo(move);
    const piece = this.board[to];
    this.hash1 ^= pieceHash1(piece, from) ^ pieceHash1(piece, to) ^ SIDE_KEY_1;
    this.hash2 ^= pieceHash2(piece, from) ^ pieceHash2(piece, to) ^ SIDE_KEY_2;
    if (captured !== 0) {
      this.hash1 ^= pieceHash1(captured, to);
      this.hash2 ^= pieceHash2(captured, to);
    }
    this.board[to] = captured;
    this.board[from] = piece;
    this.turn = otherSide(this.turn);
  }

  private checkTime(): void {
    if (
      this.deadline !== Infinity &&
      (this.nodes & 1023) === 0 &&
      Date.now() >= this.deadline
    ) {
      throw ABORT;
    }
  }

  private moveScore(move: Move, ply: number, ttMove: Move): number {
    if (move === ttMove) return 10_000_000;
    const from = moveFrom(move);
    const to = moveTo(move);
    const victim = this.board[to];
    const attacker = this.board[from];
    if (victim !== 0) {
      const victimValue = PIECE_VALUE[Math.abs(victim) as PieceType];
      const attackerValue = PIECE_VALUE[Math.abs(attacker) as PieceType];
      return 1_000_000 + victimValue * 10 - attackerValue;
    }
    if (ply < MAX_PLY) {
      if (this.killers[ply * 2] === move) return 900_000;
      if (this.killers[ply * 2 + 1] === move) return 800_000;
    }
    const historyScore = this.history[from * 90 + to];
    return Math.min(historyScore, 700_000);
  }

  private orderMoves(moves: Move[], ply: number, ttMove: Move): void {
    moves.sort((a, b) => this.moveScore(b, ply, ttMove) - this.moveScore(a, ply, ttMove));
  }

  private ttStore(
    index: number,
    depth: number,
    score: number,
    flag: number,
    move: Move,
  ): void {
    if (this.ttKeys[index] === this.hash2 && this.ttDepth[index] > depth) return;
    this.ttKeys[index] = this.hash2;
    this.ttDepth[index] = depth;
    this.ttScores[index] = score;
    this.ttFlags[index] = flag;
    this.ttMoves[index] = move;
  }

  private quiescence(alpha: number, beta: number, ply: number, qdepth: number): number {
    this.nodes += 1;
    this.checkTime();

    if (qdepth >= QDEPTH_LIMIT) return evaluate(this.board, this.turn);

    const inCheck = isKingInCheck(this.board, this.turn);
    if (inCheck) {
      const moves = generateLegalMoves(this.board, this.turn);
      if (moves.length === 0) return -MATE_SCORE + ply;
      this.orderMoves(moves, ply, 0);
      let best = -INF;
      for (const move of moves) {
        const captured = this.makeMove(move);
        const score = -this.quiescence(-beta, -alpha, ply + 1, qdepth + 1);
        this.unmakeMove(move, captured);
        if (score > best) best = score;
        if (score > alpha) alpha = score;
        if (alpha >= beta) break;
      }
      return best;
    }

    const standPat = evaluate(this.board, this.turn);
    if (standPat >= beta) return standPat;
    if (standPat > alpha) alpha = standPat;
    let best = standPat;

    const captures = generateLegalCaptures(this.board, this.turn);
    this.orderMoves(captures, ply, 0);
    for (const move of captures) {
      const captured = this.makeMove(move);
      const score = -this.quiescence(-beta, -alpha, ply + 1, qdepth + 1);
      this.unmakeMove(move, captured);
      if (score > best) best = score;
      if (score > alpha) alpha = score;
      if (alpha >= beta) break;
    }
    return best;
  }

  private negamax(depth: number, alpha: number, beta: number, ply: number): number {
    this.nodes += 1;
    this.checkTime();

    if (depth <= 0) return this.quiescence(alpha, beta, ply, 0);

    const alphaOrig = alpha;
    const index = this.hash1 & TT_MASK;
    let ttMove = 0;
    if (this.ttDepth[index] >= depth && this.ttKeys[index] === this.hash2) {
      ttMove = this.ttMoves[index];
      const ttScore = scoreFromTt(this.ttScores[index], ply);
      const flag = this.ttFlags[index];
      if (flag === TT_EXACT) return ttScore;
      if (flag === TT_LOWER && ttScore >= beta) return ttScore;
      if (flag === TT_UPPER && ttScore <= alpha) return ttScore;
    }

    const moves = generateLegalMoves(this.board, this.turn);
    if (moves.length === 0) {
      const score = -MATE_SCORE + ply;
      this.ttStore(index, depth, scoreToTt(score, ply), TT_EXACT, 0);
      return score;
    }

    this.orderMoves(moves, ply, ttMove);
    let best = -INF;
    let bestMove = 0;

    for (const move of moves) {
      const from = moveFrom(move);
      const to = moveTo(move);
      const isCapture = this.board[to] !== 0;
      const captured = this.makeMove(move);
      let score: number;
      if (this.pathHashes.includes(this.hash1)) {
        score = 0;
      } else {
        this.pathHashes.push(this.hash1);
        score = -this.negamax(depth - 1, -beta, -alpha, ply + 1);
        this.pathHashes.pop();
      }
      this.unmakeMove(move, captured);

      if (score > best) {
        best = score;
        bestMove = move;
      }
      if (score > alpha) alpha = score;
      if (alpha >= beta) {
        if (!isCapture && ply < MAX_PLY) {
          const killerIndex = ply * 2;
          if (this.killers[killerIndex] !== move) {
            this.killers[killerIndex + 1] = this.killers[killerIndex];
            this.killers[killerIndex] = move;
          }
          this.history[from * 90 + to] += depth * depth;
        }
        break;
      }
    }

    let flag: number;
    if (best <= alphaOrig) flag = TT_UPPER;
    else if (best >= beta) flag = TT_LOWER;
    else flag = TT_EXACT;
    this.ttStore(index, depth, scoreToTt(best, ply), flag, bestMove);
    return best;
  }

  private searchRoot(
    depth: number,
    rootMoves: Move[],
    previousBest: Move | null,
    collectScores: boolean,
  ): { move: Move; score: number; moves: Move[]; scores: number[] } {
    const moves = rootMoves.slice();
    this.orderMoves(moves, 0, previousBest ?? 0);
    const scores: number[] = collectScores ? new Array<number>(moves.length).fill(-INF) : [];
    let alpha = -INF;
    let bestScore = -INF;
    let bestMove = moves[0];

    for (let i = 0; i < moves.length; i += 1) {
      const move = moves[i];
      const captured = this.makeMove(move);
      let score: number;
      if (this.pathHashes.includes(this.hash1)) {
        score = 0;
      } else {
        this.pathHashes.push(this.hash1);
        score = collectScores
          ? -this.negamax(depth - 1, -INF, INF, 1)
          : -this.negamax(depth - 1, -INF, -alpha, 1);
        this.pathHashes.pop();
      }
      this.unmakeMove(move, captured);

      if (collectScores) scores[i] = score;
      if (score > bestScore) {
        bestScore = score;
        bestMove = move;
      }
      if (score > alpha) alpha = score;
    }

    return { move: bestMove, score: bestScore, moves, scores };
  }

  run(): SearchResult {
    const started = Date.now();
    const rootMoves = generateLegalMoves(this.board, this.turn);
    if (rootMoves.length === 0) {
      return {
        move: null,
        score: -MATE_SCORE,
        depth: 0,
        nodes: 0,
        timeMs: 0,
      };
    }

    let bestMove = rootMoves[0];
    let bestScore = -INF;
    let completedDepth = 0;
    let rootScores: { moves: Move[]; scores: number[] } | null = null;
    const collectScores = this.randomness > 0;

    for (let depth = 1; depth <= this.maxDepth; depth += 1) {
      if (depth > 1 && this.timeMs !== undefined && started + this.timeMs <= Date.now()) {
        break;
      }
      this.deadline =
        depth === 1 || this.timeMs === undefined ? Infinity : started + this.timeMs;
      try {
        const outcome = this.searchRoot(depth, rootMoves, bestMove, collectScores);
        bestMove = outcome.move;
        bestScore = outcome.score;
        completedDepth = depth;
        if (collectScores) {
          rootScores = { moves: outcome.moves, scores: outcome.scores };
        }
        if (bestScore > MATE_THRESHOLD) break;
      } catch (error) {
        if (error === ABORT) break;
        throw error;
      }
    }

    let chosenMove = bestMove;
    if (this.randomness > 0 && rootScores) {
      const { moves, scores } = rootScores;
      const ranked = moves
        .map((move, index) => ({ move, score: scores[index] }))
        .sort((a, b) => b.score - a.score);
      const threshold = bestScore - this.randomness;
      const candidates = ranked.filter((item) => item.score >= threshold).slice(0, 3);
      if (candidates.length > 0) {
        const pick = Math.min(
          candidates.length - 1,
          Math.floor(this.random() * candidates.length),
        );
        chosenMove = candidates[Math.max(0, pick)].move;
      }
    }

    return {
      move: chosenMove,
      score: bestScore,
      depth: completedDepth,
      nodes: this.nodes,
      timeMs: Date.now() - started,
    };
  }
}

/** 在给定局面下为 side 选择一步棋。无合法走法时 move 为 null。 */
export function findBestMove(
  board: Board,
  side: Side,
  options: SearchOptions,
): SearchResult {
  return new Searcher(board, side, options).run();
}

/** 供测试使用：在独立棋盘上执行一步棋。 */
export function applyMove(board: Board, move: Move): number {
  return playMoveOnBoard(board, move);
}

export function revertMove(board: Board, move: Move, captured: number): void {
  undoMoveOnBoard(board, move, captured);
}
