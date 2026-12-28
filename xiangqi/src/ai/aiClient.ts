import type { Board, Side } from "../core/types";
import type { AiRequest, AiResponse } from "./protocol";
import {
  findBestMove,
  optionsForDifficulty,
  type Difficulty,
  type SearchResult,
} from "./search";

interface Pending {
  resolve: (result: SearchResult) => void;
  reject: (error: unknown) => void;
}

function abortError(): Error {
  const error = new Error("AI 思考已取消");
  error.name = "AbortError";
  return error;
}

export function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

/**
 * 把搜索放到 Web Worker 里，避免深度搜索时卡住棋盘交互。
 * 环境不支持 Worker 或 Worker 出错时，退回主线程的浅层搜索，保证对局能继续。
 */
export class AiClient {
  private worker: Worker | null = null;
  private workerUnavailable = false;
  private nextId = 0;
  private readonly pending = new Map<number, Pending>();

  private createWorker(): Worker | null {
    if (this.workerUnavailable || typeof Worker === "undefined") return null;
    try {
      const worker = new Worker(new URL("./worker.ts", import.meta.url), {
        type: "module",
      });
      worker.onmessage = (event: MessageEvent<AiResponse>) => {
        const { id, result, error } = event.data;
        const entry = this.pending.get(id);
        if (!entry) return;
        this.pending.delete(id);
        if (error) entry.reject(new Error(error));
        else if (result) entry.resolve(result);
        else entry.reject(new Error("AI 没有返回结果"));
      };
      worker.onerror = () => {
        this.workerUnavailable = true;
        this.worker = null;
        worker.terminate();
        this.rejectAll(new Error("AI Worker 异常"));
      };
      return worker;
    } catch {
      this.workerUnavailable = true;
      return null;
    }
  }

  private rejectAll(error: unknown): void {
    const entries = [...this.pending.values()];
    this.pending.clear();
    for (const entry of entries) entry.reject(error);
  }

  private searchDirect(
    board: Board,
    turn: Side,
    difficulty: Difficulty,
  ): Promise<SearchResult> {
    return new Promise((resolve) => {
      // 让出一帧，先让界面刷新出“思考中”。
      setTimeout(() => {
        resolve(findBestMove(board, turn, optionsForDifficulty(difficulty)));
      }, 0);
    });
  }

  private searchWithWorker(
    worker: Worker,
    board: Board,
    turn: Side,
    difficulty: Difficulty,
  ): Promise<SearchResult> {
    const id = (this.nextId += 1);
    return new Promise<SearchResult>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      const request: AiRequest = { id, board: board.slice(), turn, difficulty };
      worker.postMessage(request);
    });
  }

  async search(board: Board, turn: Side, difficulty: Difficulty): Promise<SearchResult> {
    if (!this.worker) this.worker = this.createWorker();
    if (!this.worker) return this.searchDirect(board, turn, difficulty);
    try {
      return await this.searchWithWorker(this.worker, board, turn, difficulty);
    } catch (error) {
      if (isAbortError(error)) throw error;
      // 真正出现 Worker 异常时，这个请求已经丢失；退回浅层主线程搜索。
      if (this.workerUnavailable) return this.searchDirect(board, turn, difficulty);
      throw error;
    }
  }

  /** 终止当前搜索（重开、悔棋、切换模式时调用），并拒绝所有等待中的请求。 */
  cancel(): void {
    // 没有等待中的请求时保留 Worker，下一次走棋可以复用，少一次启动开销。
    if (this.pending.size === 0) return;
    this.rejectAll(abortError());
    if (this.worker) {
      this.worker.onmessage = null;
      this.worker.onerror = null;
      this.worker.terminate();
      this.worker = null;
    }
  }
}
