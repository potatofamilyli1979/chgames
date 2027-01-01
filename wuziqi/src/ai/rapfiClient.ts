import { engineToVertex } from "../core/coords";
import type { GameState } from "../core/types";
import { difficultyOption, type Difficulty } from "./difficulty";
import { buildRapfiCommands, engineOutputError, parseEngineMove } from "./protocol";

/** 与 public/engine/SOURCE.md 的固定构建对应，用于引擎静态资源缓存版本。 */
export const RAPFI_ASSET_VERSION = "0.44.01-classical-20270101";
export const RAPFI_WASM_BYTES = 1_263_368;
export const RAPFI_DATA_BYTES = 63_884;
export const ENGINE_INIT_TIMEOUT_MS = 30_000;
export const ENGINE_MOVE_TIMEOUT_MS = 20_000;

export type EngineStatus = "idle" | "loading" | "ready" | "error";

export interface EngineProgress {
  loaded: number;
  total: number;
  /** 0–100；下载完成前最多到 99，用于显示进度条。 */
  percent: number;
}

export class EngineError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EngineError";
  }
}

/** 搜索被用户/悔棋/重开/切换难度取消；name 为 AbortError，和浏览器 fetch 的中断一致。 */
export class EngineCancelledError extends Error {
  constructor(message = "电脑思考已取消") {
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

/** Rapfi 引擎目录的绝对 URL；网页为 /wuziqi/engine/rapfi/，桌面为 /engine/rapfi/。 */
export function engineBaseUrl(): URL {
  const base =
    typeof document !== "undefined" && document.baseURI
      ? document.baseURI
      : typeof location !== "undefined"
        ? location.href
        : "http://localhost/";
  return new URL(`${import.meta.env.BASE_URL}engine/rapfi/`, base);
}

interface PendingRun {
  resolve: (lines: string[]) => void;
  reject: (error: unknown) => void;
  timer: ReturnType<typeof setTimeout>;
}

interface WorkerReply {
  type?: string;
  id?: number;
  lines?: string[];
  message?: string;
}

export interface RapfiClientOptions {
  baseUrl?: URL;
  onStatus?: (status: EngineStatus) => void;
  onProgress?: (progress: EngineProgress) => void;
}

function abortError(): EngineCancelledError {
  return new EngineCancelledError();
}

/**
 * Rapfi 单线程 WASM 的 Worker 客户端。
 *
 * - 主线程并行读取 WASM 与 classical 数据并向界面报告进度，再把二进制复制给
 *   普通 Worker，Worker 只负责执行命令；不依赖 SharedArrayBuffer/COOP/COEP。
 * - 每次请求都从应用自己的规则层生成完整的 START/BOARD 命令，因此悔棋、重开、
 *   切换难度后不会沿用引擎内部的旧盘面。
 * - cancel() 终止 Worker；已下载的二进制留在内存里，下一次请求快速重建。
 * - 任何超时/异常都会拒绝当前请求，由 App 降级到本地简化 AI。
 */
export class RapfiClient {
  private readonly base: URL;
  private readonly workerUrl: URL;
  private readonly onStatus?: (status: EngineStatus) => void;
  private readonly onProgress?: (progress: EngineProgress) => void;

  private worker: Worker | null = null;
  private ready = false;
  private status: EngineStatus = "idle";
  private enginePromise: Promise<void> | null = null;
  private wasmBytes: ArrayBuffer | null = null;
  private dataBytes: ArrayBuffer | null = null;
  private abort: AbortController | null = null;
  private init: { resolve: () => void; reject: (error: unknown) => void } | null = null;
  private initTimer: ReturnType<typeof setTimeout> | null = null;
  private nextId = 1;
  private pending = new Map<number, PendingRun>();
  private generation = 0;
  private activeToken: symbol | null = null;

  constructor(options: RapfiClientOptions = {}) {
    this.base = options.baseUrl ?? engineBaseUrl();
    this.workerUrl = new URL(
      `rapfi-worker.js?v=${encodeURIComponent(RAPFI_ASSET_VERSION)}`,
      this.base,
    );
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

  private assetUrl(name: string): string {
    return new URL(`${name}?v=${encodeURIComponent(RAPFI_ASSET_VERSION)}`, this.base).href;
  }

  /**
   * 并行读取 WASM 与数据文件。进度按已知的未压缩字节数计算，这样即使服务器
   * 使用 gzip/brotli，读取器拿到的解压字节数也能准确对应 0–100%。
   */
  private async loadBinaries(): Promise<{ wasm: ArrayBuffer; data: ArrayBuffer }> {
    if (this.wasmBytes && this.dataBytes) {
      return { wasm: this.wasmBytes, data: this.dataBytes };
    }
    const controller = new AbortController();
    this.abort = controller;
    const total = RAPFI_WASM_BYTES + RAPFI_DATA_BYTES;
    let loaded = 0;
    let lastPercent = -1;
    const report = (force = false): void => {
      const percent = Math.min(99, Math.max(0, Math.floor((loaded / total) * 100)));
      if (!force && percent === lastPercent) return;
      lastPercent = percent;
      this.onProgress?.({ loaded, total, percent });
    };
    try {
      const fetchOne = async (url: string, onChunk: (bytes: number) => void): Promise<ArrayBuffer> => {
        const response = await fetch(url, { signal: controller.signal, cache: "force-cache" });
        if (!response.ok) {
          throw new EngineError(`无法加载五子棋引擎（HTTP ${response.status}）`);
        }
        const reader = response.body?.getReader();
        if (!reader) {
          const buffer = await response.arrayBuffer();
          onChunk(buffer.byteLength);
          return buffer;
        }
        const chunks: Uint8Array[] = [];
        let bytes = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!value) continue;
          chunks.push(value);
          bytes += value.byteLength;
          onChunk(value.byteLength);
        }
        const out = new Uint8Array(bytes);
        let offset = 0;
        for (const chunk of chunks) {
          out.set(chunk, offset);
          offset += chunk.byteLength;
        }
        return out.buffer;
      };

      const [wasm, data] = await Promise.all([
        fetchOne(this.assetUrl("rapfi-single-simd128.wasm"), (bytes) => {
          loaded += bytes;
          report();
        }),
        fetchOne(this.assetUrl("rapfi-single-simd128.data"), (bytes) => {
          loaded += bytes;
          report();
        }),
      ]);
      this.wasmBytes = wasm;
      this.dataBytes = data;
      this.onProgress?.({ loaded: total, total, percent: 100 });
      return { wasm, data };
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
      this.clearInitTimer();
      init?.resolve();
      return;
    }
    if (data.type === "error" && typeof data.id !== "number") {
      const error = new EngineError(data.message ?? "五子棋引擎初始化失败");
      const init = this.init;
      this.init = null;
      this.clearInitTimer();
      init?.reject(error);
      this.failPending(error);
      return;
    }
    if (typeof data.id !== "number") return;
    const pending = this.pending.get(data.id);
    if (!pending) return;
    this.pending.delete(data.id);
    clearTimeout(pending.timer);
    if (data.type === "error" || data.message) {
      pending.reject(new EngineError(data.message ?? "五子棋引擎执行失败"));
    } else {
      pending.resolve(Array.isArray(data.lines) ? data.lines : []);
    }
  };

  private handleWorkerError = (event: ErrorEvent): void => {
    event.preventDefault();
    const error = new EngineError(event.message || "五子棋引擎 Worker 异常");
    const init = this.init;
    this.init = null;
    this.clearInitTimer();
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
      const { wasm, data } = await this.loadBinaries();
      if (generation !== this.generation) throw abortError();
      const worker = new Worker(this.workerUrl.href);
      this.worker = worker;
      worker.onmessage = this.handleMessage;
      worker.onerror = this.handleWorkerError;
      const ready = new Promise<void>((resolve, reject) => {
        this.init = { resolve, reject };
      });
      // 复制后转移给 Worker：主线程保留原件，下一次重建无需重新下载。
      const wasmCopy = wasm.slice(0);
      const dataCopy = data.slice(0);
      worker.postMessage(
        {
          type: "init",
          version: RAPFI_ASSET_VERSION,
          wasmBinary: wasmCopy,
          dataBinary: dataCopy,
        },
        [wasmCopy, dataCopy],
      );
      await Promise.race([
        ready,
        new Promise<never>((_, reject) => {
          this.initTimer = setTimeout(() => {
            this.init = null;
            reject(new EngineTimeoutError("五子棋引擎加载超时"));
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

  private sendCommands(commands: string[], timeoutMs: number): Promise<string[]> {
    if (!this.worker) return Promise.reject(new EngineCancelledError("五子棋引擎未启动"));
    const id = this.nextId++;
    return new Promise<string[]>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new EngineTimeoutError("五子棋引擎搜索超时"));
        this.cancel();
      }, timeoutMs);
      this.pending.set(id, {
        resolve: (lines) => {
          clearTimeout(timer);
          resolve(lines);
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
        timer,
      });
      this.worker?.postMessage({ id, type: "run", commands });
    });
  }

  private assertActive(token: symbol): void {
    if (this.activeToken !== token) throw abortError();
  }

  /**
   * 按当前规则层盘面请求电脑着法，返回落点编号。
   * 返回的坐标会再与规则层核对；调用方（App）负责处理异常并降级。
   */
  async requestMove(state: GameState, difficulty: Difficulty): Promise<number> {
    if (this.activeToken) throw new EngineError("五子棋引擎正忙");
    const token = Symbol("wuziqi-ai-request");
    this.activeToken = token;
    try {
      await this.ensureReady();
      this.assertActive(token);
      const commands = buildRapfiCommands(state, difficultyOption(difficulty));
      const lines = await this.sendCommands(commands, ENGINE_MOVE_TIMEOUT_MS);
      this.assertActive(token);

      const errorLine = engineOutputError(lines);
      if (errorLine) throw new EngineError(`Rapfi 报错：${errorLine}`);
      const point = parseEngineMove(lines);
      if (!point) {
        const detail = lines.slice(-4).join(" | ");
        throw new EngineError(`Rapfi 没有返回落子${detail ? `：${detail}` : ""}`);
      }
      if (point.x < 0 || point.x >= state.size || point.y < 0 || point.y >= state.size) {
        throw new EngineError(`Rapfi 返回了越界落点：${point.x},${point.y}`);
      }
      const vertex = engineToVertex(point, state.size);
      if (state.board[vertex] !== 0) {
        throw new EngineError(`Rapfi 返回了已有棋子的落点：${point.x},${point.y}`);
      }
      return vertex;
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
