import { boardToFen } from "../core/board";
import { generateLegalMoves } from "../core/moves";
import {
  encodeMove,
  type Board,
  type Move,
  type Side,
} from "../core/types";
import type { Difficulty, SearchResult } from "./search";

/**
 * 困难模式使用单线程 Fairy-Stockfish（经典评估，无 NNUE）。
 * 1.5 秒的思考时间在浏览器和 Tauri 里都比较可控，棋力明显高于原来的本地搜索。
 */
export const FAIRY_SEARCH_MS = 1500;
/** 与 public/engine/SOURCE.md 中的固定构建对应，用于给未带 hash 的引擎文件做缓存版本。 */
export const FAIRY_ASSET_VERSION = "2090da95";
const FAIRY_INIT_TIMEOUT_MS = 15000;
const FAIRY_SEARCH_TIMEOUT_MARGIN_MS = 8000;

function abortError(): Error {
  const error = new Error("AI 思考已取消");
  error.name = "AbortError";
  return error;
}

/** 将引擎的 ICCS 坐标（如 b1、h10）转成我们的格子编号。 */
export function parseEngineSquare(text: string): number | null {
  if (!/^[a-i](?:10|[1-9])$/.test(text)) return null;
  const col = text.charCodeAt(0) - 97;
  const rank = Number.parseInt(text.slice(1), 10);
  const row = 10 - rank;
  return row * 9 + col;
}

/** 将 UCI 走法（如 h3e3）编码成项目内部的 move。 */
export function parseEngineMove(text: string): Move | null {
  const match = /^([a-i](?:10|[1-9]))([a-i](?:10|[1-9]))$/.exec(text);
  if (!match) return null;
  const from = parseEngineSquare(match[1]);
  const to = parseEngineSquare(match[2]);
  if (from === null || to === null) return null;
  return encodeMove(from, to);
}

interface PendingSearch {
  resolve: (result: SearchResult) => void;
  reject: (error: unknown) => void;
  timer: ReturnType<typeof setTimeout>;
  startedAt: number;
  legalMoves: Move[];
}

/**
 * Fairy-Stockfish 的 Worker 客户端。
 * 引擎保持常驻，重复搜索时复用已加载的 WASM；搜索中取消或调用 cancel()
 * 时会终止 Worker，下一次搜索重新加载。
 */
export class FairyClient {
  private worker: Worker | null = null;
  private ready = false;
  private readyPromise: Promise<void> | null = null;
  private finishReady: (() => void) | null = null;
  private initTimer: ReturnType<typeof setTimeout> | null = null;
  private pending: PendingSearch | null = null;
  private generation = 0;
  private disabled = false;

  private createWorker(): void {
    if (this.disabled || typeof Worker === "undefined") {
      this.disabled = true;
      throw new Error("当前环境无法启动 Fairy-Stockfish");
    }
    const engineBase = new URL(`${import.meta.env.BASE_URL}engine/`, document.baseURI);
    const workerUrl = new URL(
      `fairy-stockfish-worker.js?v=${FAIRY_ASSET_VERSION}`,
      engineBase,
    );
    const wasmUrl = new URL(
      `fairy-stockfish.wasm?v=${FAIRY_ASSET_VERSION}`,
      engineBase,
    ).href;
    const worker = new Worker(`${workerUrl.href}#${encodeURIComponent(wasmUrl)}`);

    this.worker = worker;
    this.ready = false;
    this.readyPromise = new Promise<void>((resolve) => {
      this.finishReady = resolve;
    });
    this.initTimer = setTimeout(
      () => this.failWorker(new Error("Fairy-Stockfish 加载超时"), true),
      FAIRY_INIT_TIMEOUT_MS,
    );
    worker.onmessage = (event: MessageEvent<unknown>) => this.handleMessage(event.data);
    worker.onerror = (event) => {
      event.preventDefault();
      this.failWorker(new Error("Fairy-Stockfish Worker 异常"), true);
    };
    worker.postMessage("uci");
  }

  private handleMessage(data: unknown): void {
    if (typeof data !== "string") return;
    if (data === "uciok") {
      this.post("setoption name UCI_Variant value xiangqi");
      this.post("setoption name Use NNUE value false");
      this.post("setoption name Threads value 1");
      this.post("setoption name Skill Level value 20");
      this.post("isready");
      return;
    }
    if (data === "readyok") {
      this.ready = true;
      if (this.initTimer) clearTimeout(this.initTimer);
      this.initTimer = null;
      this.finishReady?.();
      this.finishReady = null;
      return;
    }
    if (data.startsWith("bestmove")) {
      this.finishSearch(data);
    }
  }

  private post(command: string): void {
    this.worker?.postMessage(command);
  }

  private finishSearch(line: string): void {
    const pending = this.pending;
    if (!pending) return;
    this.pending = null;
    clearTimeout(pending.timer);
    const token = line.split(/\s+/)[1] ?? "";
    const move = parseEngineMove(token);
    if (move === null || !pending.legalMoves.includes(move)) {
      pending.reject(new Error("Fairy-Stockfish 返回了非法走法"));
      return;
    }
    pending.resolve({
      move,
      score: 0,
      depth: 0,
      nodes: 0,
      timeMs: Date.now() - pending.startedAt,
    });
  }

  private failWorker(error: Error, disable: boolean): void {
    if (this.initTimer) clearTimeout(this.initTimer);
    this.initTimer = null;
    if (disable) this.disabled = true;
    if (this.pending) {
      const pending = this.pending;
      this.pending = null;
      clearTimeout(pending.timer);
      pending.reject(error);
    }
    this.detachWorker();
    this.finishReady?.();
    this.finishReady = null;
  }

  private detachWorker(): void {
    if (this.initTimer) clearTimeout(this.initTimer);
    this.initTimer = null;
    this.finishReady?.();
    this.finishReady = null;
    const worker = this.worker;
    this.worker = null;
    this.ready = false;
    this.readyPromise = null;
    if (worker) {
      worker.onmessage = null;
      worker.onerror = null;
      worker.terminate();
    }
  }

  private ensureReady(): Promise<void> {
    if (this.disabled) return Promise.reject(new Error("Fairy-Stockfish 不可用"));
    if (!this.worker) this.createWorker();
    if (this.ready) return Promise.resolve();
    if (!this.readyPromise) return Promise.reject(new Error("Fairy-Stockfish 尚未启动"));
    return this.readyPromise;
  }

  async search(
    board: Board,
    turn: Side,
    _difficulty: Difficulty,
  ): Promise<SearchResult> {
    // 一个客户端同一时间只保留一个搜索；新的请求会中断旧搜索。
    if (this.pending) {
      const old = this.pending;
      this.pending = null;
      clearTimeout(old.timer);
      old.reject(abortError());
      this.detachWorker();
    }
    const generation = (this.generation += 1);
    const legalMoves = generateLegalMoves(board, turn);
    if (legalMoves.length === 0) {
      return { move: null, score: 0, depth: 0, nodes: 0, timeMs: 0 };
    }

    await this.ensureReady();
    if (generation !== this.generation) throw abortError();
    if (!this.ready || !this.worker) throw new Error("Fairy-Stockfish 加载失败");

    const fen = `${boardToFen(board)} ${turn === "red" ? "w" : "b"} - - 0 1`;
    return new Promise<SearchResult>((resolve, reject) => {
      const startedAt = Date.now();
      const timer = setTimeout(() => {
        const current = this.pending;
        if (!current || current.timer !== timer) return;
        this.pending = null;
        clearTimeout(current.timer);
        current.reject(new Error("Fairy-Stockfish 思考超时"));
        this.detachWorker();
      }, FAIRY_SEARCH_MS + FAIRY_SEARCH_TIMEOUT_MARGIN_MS);
      this.pending = { resolve, reject, timer, startedAt, legalMoves };
      this.post(`position fen ${fen}`);
      this.post(`go movetime ${FAIRY_SEARCH_MS}`);
    });
  }

  /** 取消当前搜索；已加载且空闲的引擎会保留，搜索中的引擎会被终止。 */
  cancel(): void {
    this.generation += 1;
    if (this.pending) {
      const pending = this.pending;
      this.pending = null;
      clearTimeout(pending.timer);
      pending.reject(abortError());
      this.detachWorker();
      return;
    }
    // 初始化期间取消也终止，避免页面里留下一个正在加载的 64MB WASM。
    if (this.worker && !this.ready) this.detachWorker();
  }
}
