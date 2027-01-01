import {
  EngineCancelledError,
  EngineError,
  EngineTimeoutError,
  type EngineProgress,
  type EngineStatus,
} from "./gnugoClient";
import type { GameState } from "../core/types";

/** 与 public/engine/SOURCE.md 中的模型/ORT 构建对应，用于静态资源缓存版本。 */
export const KATAGO_ASSET_VERSION = "b10c128-int8-20270101";
export const KATAGO_MODEL_KEY = "weiqi-katago-b10c128-int8";
export const KATAGO_DEFAULT_SIMS = 8;
export const KATAGO_INIT_TIMEOUT_MS = 60_000;
export const KATAGO_SEARCH_TIMEOUT_MS = 45_000;

export type KataGoAction =
  | { kind: "move"; vertex: number }
  | { kind: "pass" };

export interface KataGoResult {
  action: number;
  visits?: number;
  blackWinrate?: number;
  backend?: string;
}

interface WorkerMessage {
  type?: string;
  requestId?: number;
  phase?: string;
  loaded?: number;
  total?: number;
  message?: string;
  result?: KataGoResult;
  backend?: string;
}

interface PendingRequest {
  resolve: (message: WorkerMessage) => void;
  reject: (error: unknown) => void;
  timer: ReturnType<typeof setTimeout>;
}

export interface KataGoClientOptions {
  baseUrl?: URL;
  modelUrl?: string;
  onStatus?: (status: EngineStatus) => void;
  onProgress?: (progress: EngineProgress) => void;
}

function abortError(): EngineCancelledError {
  return new EngineCancelledError();
}

export function katagoBaseUrl(): URL {
  const base =
    typeof document !== "undefined" && document.baseURI
      ? document.baseURI
      : typeof location !== "undefined"
        ? location.href
        : "http://localhost/";
  return new URL(`${import.meta.env.BASE_URL}engine/katago/`, base);
}

export function katagoModelUrl(base: URL = katagoBaseUrl()): string {
  return new URL(
    `models/katago_b10c128_int8.onnx?v=${encodeURIComponent(KATAGO_ASSET_VERSION)}`,
    base,
  ).href;
}

/** 把规则层的对局压缩成 web-go 棋盘可重放的 action 列表；停一手 = size²。 */
export function katagoActions(state: GameState): number[] {
  const pass = state.size * state.size;
  const actions: number[] = [];
  for (const move of state.moves) {
    if (move.kind === "move" && move.vertex !== null) actions.push(move.vertex);
    else if (move.kind === "pass") actions.push(pass);
  }
  return actions;
}

/** 解析 KataGo/ONNX 策略给出的 action；越界或非整数一律视为无效着法。 */
export function parseKataGoAction(action: unknown, size: number): KataGoAction | null {
  if (typeof action !== "number" || !Number.isInteger(action) || action < 0) return null;
  const pass = size * size;
  if (action === pass) return { kind: "pass" };
  if (action > pass) return null;
  return { kind: "move", vertex: action };
}

/**
 * KataGo b10c128 int8 的 Worker 客户端（ONNX Runtime Web，WASM CPU 单线程）。
 *
 * 引擎由 web-go（MIT）的 Worker/core 改造而来，模型按需加载到 Cache API；
 * 不依赖 WebGPU、SharedArrayBuffer、COOP/COEP。一个 Worker 会话里模型只加载
 * 一次，之后每步只发送“按规则层棋谱重建盘面 + 搜索”的消息。
 * cancel() 会终止 Worker，下一次请求重新加载（模型仍在浏览器缓存中）。
 */
export class KataGoClient {
  private readonly base: URL;
  private readonly workerUrl: URL;
  private readonly modelUrl: string;
  private readonly onStatus?: (status: EngineStatus) => void;
  private readonly onProgress?: (progress: EngineProgress) => void;

  private worker: Worker | null = null;
  private ready = false;
  private status: EngineStatus = "idle";
  private enginePromise: Promise<void> | null = null;
  private nextId = 1;
  private pending = new Map<number, PendingRequest>();
  private generation = 0;
  private activeToken: symbol | null = null;

  constructor(options: KataGoClientOptions = {}) {
    this.base = options.baseUrl ?? katagoBaseUrl();
    this.workerUrl = new URL(
      `workers/ai_worker.js?v=${encodeURIComponent(KATAGO_ASSET_VERSION)}`,
      this.base,
    );
    this.modelUrl = options.modelUrl ?? katagoModelUrl(this.base);
    this.onStatus = options.onStatus;
    this.onProgress = options.onProgress;
  }

  get isReady(): boolean {
    return this.ready && this.worker !== null;
  }

  get currentStatus(): EngineStatus {
    return this.status;
  }

  private setStatus(status: EngineStatus): void {
    if (this.status === status) return;
    this.status = status;
    this.onStatus?.(status);
  }

  private handleMessage = (event: MessageEvent<unknown>): void => {
    const message = event.data as WorkerMessage | null;
    if (!message || typeof message !== "object") return;
    if (message.type === "status") {
      if (this.status === "loading") {
        const total = Number(message.total) || 0;
        const loaded = Number(message.loaded) || 0;
        const percent =
          total > 0 ? Math.min(99, Math.floor((loaded / total) * 100)) : 0;
        this.onProgress?.({ loaded, total, percent });
      }
      return;
    }
    if (message.type === "progress") return;
    if (typeof message.requestId !== "number") return;
    const pending = this.pending.get(message.requestId);
    if (!pending) return;
    this.pending.delete(message.requestId);
    clearTimeout(pending.timer);
    if (message.type === "error") {
      pending.reject(new EngineError(message.message ?? "KataGo 引擎返回错误"));
    } else if (message.type === "cancelled") {
      pending.reject(abortError());
    } else if (message.type === "initDone" || message.type === "result") {
      pending.resolve(message);
    } else {
      pending.reject(new EngineError(`KataGo 返回了未知消息：${message.type ?? ""}`));
    }
  };

  private handleWorkerError = (event: ErrorEvent): void => {
    event.preventDefault();
    const error = new EngineError(event.message || "KataGo Worker 异常");
    this.failPending(error);
    this.terminateWorker();
    this.ready = false;
    this.enginePromise = null;
    this.setStatus("error");
  };

  private terminateWorker(): void {
    this.worker?.terminate();
    this.worker = null;
  }

  private failPending(error: unknown): void {
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(error);
    }
    this.pending.clear();
  }

  private request(payload: Record<string, unknown>, timeoutMs: number): Promise<WorkerMessage> {
    if (!this.worker) return Promise.reject(new EngineCancelledError("KataGo 未启动"));
    const requestId = this.nextId++;
    return new Promise<WorkerMessage>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(requestId);
        reject(new EngineTimeoutError("KataGo 搜索超时"));
        this.cancel();
      }, timeoutMs);
      this.pending.set(requestId, { resolve, reject, timer });
      this.worker?.postMessage({ ...payload, requestId });
    });
  }

  private async startEngine(generation: number): Promise<void> {
    try {
      const worker = new Worker(this.workerUrl, { type: "module" });
      this.worker = worker;
      worker.onmessage = this.handleMessage;
      worker.onerror = this.handleWorkerError;
      const response = await this.request(
        {
          type: "initModel",
          modelKey: KATAGO_MODEL_KEY,
          modelUrl: this.modelUrl,
          preferWebGpu: false,
          label: "KataGo b10c128 int8",
        },
        KATAGO_INIT_TIMEOUT_MS,
      );
      if (generation !== this.generation) throw abortError();
      if (response.type !== "initDone") throw new EngineError("KataGo 模型初始化失败");
      this.ready = true;
      this.setStatus("ready");
    } catch (error) {
      if (generation === this.generation) {
        this.terminateWorker();
        this.ready = false;
        this.enginePromise = null;
        this.setStatus("error");
      }
      throw error;
    }
  }

  /** 确保 Worker 已创建且 ONNX 模型会话就绪；并发调用共享同一个加载过程。 */
  ensureReady(): Promise<void> {
    if (this.ready && this.worker) return Promise.resolve();
    if (this.enginePromise) return this.enginePromise;
    const generation = this.generation;
    this.setStatus("loading");
    const promise = this.startEngine(generation);
    this.enginePromise = promise;
    promise
      .catch(() => {
        /* 调用方处理；避免取消时的未处理拒绝 */
      })
      .finally(() => {
        if (this.enginePromise === promise) this.enginePromise = null;
      });
    return promise;
  }

  private assertActive(token: symbol): void {
    if (this.activeToken !== token) throw abortError();
  }

  /**
   * 按当前规则层盘面请求一手。返回 KataGo 的 action（顶点编号或 size² 停一手），
   * 调用方必须再用 isLegalMove() 校验。
   */
  async requestMove(state: GameState, sims: number = KATAGO_DEFAULT_SIMS): Promise<KataGoResult> {
    if (this.activeToken) throw new EngineError("KataGo 正忙");
    const token = Symbol("weiqi-katago-request");
    this.activeToken = token;
    try {
      await this.ensureReady();
      this.assertActive(token);
      const response = await this.request(
        {
          type: "searchPosition",
          boardSize: state.size,
          komi: state.komi,
          actions: katagoActions(state),
          modelKey: KATAGO_MODEL_KEY,
          config: {
            sims,
            batchSize: state.size >= 13 ? 2 : 4,
            temperature: 0,
          },
        },
        KATAGO_SEARCH_TIMEOUT_MS,
      );
      this.assertActive(token);
      if (response.type !== "result" || !response.result) {
        throw new EngineError("KataGo 没有返回着法");
      }
      return response.result;
    } finally {
      if (this.activeToken === token) this.activeToken = null;
    }
  }

  /** 取消搜索/悔棋/重开：终止 Worker 与 ONNX 会话，下一手重新加载模型。 */
  cancel(): void {
    this.generation += 1;
    this.activeToken = null;
    this.failPending(abortError());
    this.terminateWorker();
    this.ready = false;
    this.enginePromise = null;
    this.setStatus("idle");
  }
}
