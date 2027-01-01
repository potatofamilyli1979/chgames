import { vertexToGtp } from "../core/coords";
import {
  BLACK,
  type GameState,
} from "../core/types";
import { difficultyOption, type Difficulty } from "./difficulty";

/** 与 public/engine/SOURCE.md 中的固定构建对应，用于引擎静态资源缓存版本。 */
export const GNUGO_ASSET_VERSION = "3.8.1";
export const ENGINE_INIT_TIMEOUT_MS = 25_000;
export const ENGINE_SETUP_TIMEOUT_MS = 8_000;
export const ENGINE_GENMOVE_TIMEOUT_MS = 30_000;

export type EngineStatus = "idle" | "loading" | "ready" | "error";

export interface EngineProgress {
  loaded: number;
  total: number;
  /** 0–100；服务器没有返回 Content-Length 时为 0。 */
  percent: number;
}

export class EngineError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EngineError";
  }
}

/** 搜索被用户/悔棋/重开取消；name 为 AbortError，和浏览器 fetch 的中断一致。 */
export class EngineCancelledError extends Error {
  constructor(message = "AI 思考已取消") {
    super(message);
    this.name = "AbortError";
  }
}

export class EngineTimeoutError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EngineTimeoutError";
  }
}

/** 取 GTP 响应正文；`?` 响应转为错误，`=` 响应去掉状态前缀与尾部空行。 */
export function gtpBody(response: string, label: string): string {
  const trimmed = response.trim();
  if (!trimmed.startsWith("=")) {
    const message = trimmed.replace(/^\?\d*\s*/, "").trim();
    throw new EngineError(`${label} 失败：${message || "引擎返回错误"}`);
  }
  return trimmed.replace(/^=\d*[ \t]*/, "").trim();
}

/** 把当前规则层的完整对局同步成 GNU Go 能接受的 GTP 命令序列。 */
export function buildSyncCommands(state: GameState, level: number): string[] {
  const commands = [
    `boardsize ${state.size}`,
    "clear_board",
    `komi ${state.komi}`,
    `level ${level}`,
  ];
  for (const move of state.moves) {
    if (move.kind !== "move" || move.vertex === null) continue;
    const color = move.color === BLACK ? "B" : "W";
    commands.push(`play ${color} ${vertexToGtp(move.vertex, state.size)}`);
  }
  return commands;
}

export function engineBaseUrl(): URL {
  const base =
    typeof document !== "undefined" && document.baseURI
      ? document.baseURI
      : typeof location !== "undefined"
        ? location.href
        : "http://localhost/";
  return new URL(`${import.meta.env.BASE_URL}engine/gnugo/`, base);
}

interface PendingCommand {
  resolve: (response: string) => void;
  reject: (error: unknown) => void;
  timer: ReturnType<typeof setTimeout>;
}

interface WorkerReply {
  type?: string;
  id?: number;
  response?: string;
  error?: string;
  message?: string;
}

export interface GnuGoClientOptions {
  baseUrl?: URL;
  seed?: number;
  onStatus?: (status: EngineStatus) => void;
  onProgress?: (progress: EngineProgress) => void;
}

function abortError(): EngineCancelledError {
  return new EngineCancelledError();
}

/**
 * GNU Go 3.8.1 单线程 WASM 的 Worker 客户端。
 *
 * - 主线程用 fetch 流式读取 WASM，向界面报告加载进度，再把二进制转交给 Worker，
 *   不再让 Worker 重复下载。
 * - 每次请求都从应用自己的规则层重建盘面（boardsize/clear_board/komi/level/play），
 *   所以悔棋、重开、切换难度后不会沿用引擎内部的旧状态。
 * - cancel() 直接终止 Worker，正在进行的命令以 AbortError 拒绝；
 *   已下载的 WASM 留在内存里，下一次请求快速重建。
 * - 普通 Worker + 单线程 WASM，不需要 SharedArrayBuffer / COOP / COEP。
 */
export class GnuGoClient {
  private readonly base: URL;
  private readonly workerUrl: URL;
  private readonly seed: number;
  private readonly onStatus?: (status: EngineStatus) => void;
  private readonly onProgress?: (progress: EngineProgress) => void;

  private worker: Worker | null = null;
  private ready = false;
  private status: EngineStatus = "idle";
  private enginePromise: Promise<void> | null = null;
  private wasmBytes: ArrayBuffer | null = null;
  private abort: AbortController | null = null;
  private init: { resolve: () => void; reject: (error: unknown) => void } | null = null;
  private initTimer: ReturnType<typeof setTimeout> | null = null;
  private nextId = 1;
  private pending = new Map<number, PendingCommand>();
  private generation = 0;
  private activeToken: symbol | null = null;

  constructor(options: GnuGoClientOptions = {}) {
    this.base = options.baseUrl ?? engineBaseUrl();
    this.workerUrl = new URL(
      `gnugo-worker.js?v=${encodeURIComponent(GNUGO_ASSET_VERSION)}`,
      this.base,
    );
    this.seed = options.seed ?? Math.floor(Math.random() * 0x7fffffff);
    this.onStatus = options.onStatus;
    this.onProgress = options.onProgress;
  }

  get currentStatus(): EngineStatus {
    return this.status;
  }

  get isReady(): boolean {
    return this.ready && this.worker !== null;
  }

  private setStatus(status: EngineStatus): void {
    if (this.status === status) return;
    this.status = status;
    this.onStatus?.(status);
  }

  private wasmUrl(): string {
    return new URL(
      `gnugo-core.wasm?v=${encodeURIComponent(GNUGO_ASSET_VERSION)}`,
      this.base,
    ).href;
  }

  private async loadWasm(): Promise<ArrayBuffer> {
    if (this.wasmBytes) return this.wasmBytes;
    const controller = new AbortController();
    this.abort = controller;
    try {
      const response = await fetch(this.wasmUrl(), {
        signal: controller.signal,
        cache: "force-cache",
      });
      if (!response.ok) throw new EngineError(`无法加载围棋引擎（HTTP ${response.status}）`);
      const total = Number.parseInt(response.headers.get("content-length") ?? "0", 10) || 0;
      const reader = response.body?.getReader();
      if (!reader) {
        const buffer = await response.arrayBuffer();
        this.onProgress?.({ loaded: buffer.byteLength, total: buffer.byteLength, percent: 100 });
        this.wasmBytes = buffer;
        return buffer;
      }
      const chunks: Uint8Array[] = [];
      let loaded = 0;
      let lastPercent = -1;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        chunks.push(value);
        loaded += value.byteLength;
        const percent = total > 0 ? Math.min(99, Math.floor((loaded / total) * 100)) : 0;
        if (percent !== lastPercent) {
          lastPercent = percent;
          this.onProgress?.({ loaded, total, percent });
        }
      }
      const bytes = new Uint8Array(loaded);
      let offset = 0;
      for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.byteLength;
      }
      this.onProgress?.({ loaded, total, percent: 100 });
      this.wasmBytes = bytes.buffer;
      return bytes.buffer;
    } finally {
      if (this.abort === controller) this.abort = null;
    }
  }

  private handleMessage = (event: MessageEvent<unknown>): void => {
    const data = event.data as WorkerReply | null;
    if (!data || typeof data !== "object") return;
    if (data.type === "ready") {
      const init = this.init;
      this.init = null;
      if (this.initTimer) {
        clearTimeout(this.initTimer);
        this.initTimer = null;
      }
      init?.resolve();
      return;
    }
    if (data.type === "error") {
      const error = new EngineError(data.message ?? "围棋引擎初始化失败");
      const init = this.init;
      this.init = null;
      init?.reject(error);
      this.failPending(error);
      return;
    }
    if (typeof data.id !== "number") return;
    const pending = this.pending.get(data.id);
    if (!pending) return;
    this.pending.delete(data.id);
    clearTimeout(pending.timer);
    if (data.error !== undefined) pending.reject(new EngineError(data.error));
    else pending.resolve(data.response ?? "");
  };

  private handleWorkerError = (event: ErrorEvent): void => {
    event.preventDefault();
    const error = new EngineError(event.message || "围棋引擎 Worker 异常");
    const init = this.init;
    this.init = null;
    init?.reject(error);
    this.failPending(error);
    this.terminateWorker();
    this.ready = false;
    this.setStatus("error");
  };

  private terminateWorker(): void {
    this.worker?.terminate();
    this.worker = null;
  }

  private clearInitTimer(): void {
    if (this.initTimer) {
      clearTimeout(this.initTimer);
      this.initTimer = null;
    }
  }

  private failPending(error: unknown): void {
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(error);
    }
    this.pending.clear();
  }

  private async startEngine(generation: number): Promise<void> {
    try {
      const bytes = await this.loadWasm();
      if (generation !== this.generation) throw abortError();
      if (this.wasmBytes === null) this.wasmBytes = bytes;
      const worker = new Worker(this.workerUrl, { type: "module" });
      this.worker = worker;
      worker.onmessage = this.handleMessage;
      worker.onerror = this.handleWorkerError;
      const ready = new Promise<void>((resolve, reject) => {
        this.init = { resolve, reject };
      });
      const copy = bytes.slice(0);
      worker.postMessage(
        {
          type: "init",
          base: this.base.href,
          version: GNUGO_ASSET_VERSION,
          wasmBinary: copy,
          seed: this.seed >>> 0,
        },
        [copy],
      );
      await Promise.race([
        ready,
        new Promise<never>((_, reject) => {
          this.initTimer = setTimeout(() => {
            this.init = null;
            reject(new EngineTimeoutError("围棋引擎加载超时"));
          }, ENGINE_INIT_TIMEOUT_MS);
        }),
      ]);
      this.clearInitTimer();
      if (generation !== this.generation) throw abortError();
      this.ready = true;
      this.setStatus("ready");
    } catch (error) {
      this.clearInitTimer();
      if (generation === this.generation) {
        this.terminateWorker();
        this.ready = false;
        this.init = null;
        this.setStatus("error");
      }
      throw error;
    }
  }

  /** 确保 Worker 与 WASM 就绪；并发调用共享同一个加载过程。 */
  ensureReady(): Promise<void> {
    if (this.ready && this.worker) return Promise.resolve();
    if (this.enginePromise) return this.enginePromise;
    const generation = this.generation;
    this.setStatus("loading");
    const promise = this.startEngine(generation);
    this.enginePromise = promise;
    promise
      .catch(() => {
        /* 调用方会处理；这里避免取消时出现未处理的 Promise 拒绝 */
      })
      .finally(() => {
        if (this.enginePromise === promise) this.enginePromise = null;
      });
    return promise;
  }

  private sendCommand(cmd: string, timeoutMs: number): Promise<string> {
    if (!this.worker) return Promise.reject(new EngineCancelledError("围棋引擎未启动"));
    const id = this.nextId++;
    return new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new EngineTimeoutError(`围棋引擎命令超时：${cmd}`));
        // 同步终止卡住的 Worker；不要把超时误当成用户取消。
        this.cancel();
      }, timeoutMs);
      this.pending.set(id, {
        resolve: (response) => {
          clearTimeout(timer);
          resolve(response);
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
        timer,
      });
      this.worker?.postMessage({ id, cmd });
    });
  }

  private assertActive(token: symbol): void {
    if (this.activeToken !== token) throw abortError();
  }

  /**
   * 按当前规则层盘面请求电脑着法。返回原始 GTP 文本（如 "D4"、"PASS"），
   * 由调用方再用规则层校验。
   */
  async requestMove(state: GameState, difficulty: Difficulty): Promise<string> {
    if (this.activeToken) throw new EngineError("围棋引擎正忙");
    const token = Symbol("weiqi-ai-request");
    this.activeToken = token;
    try {
      await this.ensureReady();
      this.assertActive(token);
      const level = difficultyOption(difficulty).level;
      for (const cmd of buildSyncCommands(state, level)) {
        this.assertActive(token);
        gtpBody(await this.sendCommand(cmd, ENGINE_SETUP_TIMEOUT_MS), cmd);
      }
      this.assertActive(token);
      const color = state.turn === BLACK ? "B" : "W";
      const command = `genmove ${color}`;
      const response = await this.sendCommand(command, ENGINE_GENMOVE_TIMEOUT_MS);
      this.assertActive(token);
      return gtpBody(response, command);
    } finally {
      if (this.activeToken === token) this.activeToken = null;
    }
  }

  /** 主动取消（用户取消思考、悔棋、重开、切换难度）：终止 Worker 并清空待处理命令。 */
  cancel(): void {
    this.generation += 1;
    this.activeToken = null;
    this.abort?.abort();
    this.abort = null;
    this.clearInitTimer();
    const init = this.init;
    this.init = null;
    init?.reject(new EngineCancelledError());
    this.failPending(new EngineCancelledError());
    this.terminateWorker();
    this.ready = false;
    this.enginePromise = null;
    this.setStatus("idle");
  }
}

/** 难度档位对应的 GNU Go level，供 README/测试和界面说明使用。 */
export const DIFFICULTY_LEVELS: Record<Difficulty, number> = {
  easy: difficultyOption("easy").level,
  normal: difficultyOption("normal").level,
  hard: difficultyOption("hard").level,
};
