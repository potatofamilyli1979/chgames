import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

function read(file: string): string {
  return readFileSync(resolve(process.cwd(), file), "utf8");
}

function sha256(file: string): string {
  return createHash("sha256")
    .update(readFileSync(resolve(process.cwd(), file)))
    .digest("hex");
}

describe("离线引擎资源（GNU Go 与 KataGo）", () => {
  it("包含 WASM、JS、Worker、许可证、GPL 源码归档与来源说明", () => {
    for (const file of [
      "public/engine/gnugo/gnugo-core.js",
      "public/engine/gnugo/gnugo-core.wasm",
      "public/engine/gnugo/gnugo-worker.js",
      "public/engine/gnugo/LICENSE",
      "public/engine/gnugo/gnugo-3.8.1-source.tar.gz",
      "public/engine/SOURCE.md",
    ]) {
      expect(existsSync(resolve(process.cwd(), file)), file).toBe(true);
    }
    expect(statSync(resolve(process.cwd(), "public/engine/gnugo/gnugo-core.wasm")).size)
      .toBeGreaterThan(3_000_000);
    expect(
      statSync(resolve(process.cwd(), "public/engine/gnugo/gnugo-3.8.1-source.tar.gz"))
        .size,
    ).toBeGreaterThan(2_000_000);
    expect(read("public/engine/gnugo/LICENSE")).toContain("GNU GENERAL PUBLIC LICENSE");
    expect(read("public/engine/gnugo/LICENSE")).toContain("Version 3");
  });

  it("包含 KataGo 模型、ORT WASM、Worker、许可证与模型卡", () => {
    for (const file of [
      "public/engine/katago/models/katago_b10c128_int8.onnx",
      "public/engine/katago/ort/ort.wasm.bundle.min.mjs",
      "public/engine/katago/ort/ort-wasm-simd-threaded.mjs",
      "public/engine/katago/ort/ort-wasm-simd-threaded.wasm",
      "public/engine/katago/workers/ai_worker.js",
      "public/engine/katago/core/go_board.js",
      "public/engine/katago/core/katago_features.js",
      "public/engine/katago/core/azgo_features.js",
      "public/engine/katago/core/mcts.js",
      "public/engine/katago/LICENSE.web-go",
      "public/engine/katago/LICENSE.onnxruntime",
      "public/engine/katago/LICENSE.katago",
      "public/engine/katago/LICENSE.kata-weights.txt",
      "public/engine/katago/MODEL-CARD.md",
    ]) {
      expect(existsSync(resolve(process.cwd(), file)), file).toBe(true);
    }
    expect(
      statSync(resolve(process.cwd(), "public/engine/katago/models/katago_b10c128_int8.onnx"))
        .size,
    ).toBe(3_344_721);
    expect(
      statSync(
        resolve(process.cwd(), "public/engine/katago/ort/ort-wasm-simd-threaded.wasm"),
      ).size,
    ).toBeGreaterThan(14_000_000);
    expect(read("public/engine/katago/LICENSE.web-go")).toContain("MIT License");
    expect(read("public/engine/katago/LICENSE.onnxruntime")).toContain("MIT License");
    expect(read("public/engine/katago/LICENSE.katago")).toContain(
      "Permission is hereby granted, free of charge",
    );
    expect(read("public/engine/katago/LICENSE.kata-weights.txt")).toContain(
      "KataGo Neural Network License",
    );
    expect(read("public/engine/katago/MODEL-CARD.md")).toContain("license: mit");
    expect(read("public/engine/katago/MODEL-CARD.md")).toContain(
      "e49fe8199a5338cdbfaab28da618e9e27643af478c49580eb3b53a63806f3717",
    );
  });

  it("WASM 魔数、SHA-256 与 SOURCE.md 固定记录一致", () => {
    const wasmPath = resolve(process.cwd(), "public/engine/gnugo/gnugo-core.wasm");
    const wasm = readFileSync(wasmPath);
    expect(wasm.subarray(0, 4).toString("latin1")).toBe("\0asm");
    const source = read("public/engine/SOURCE.md");
    for (const [file, expected] of [
      ["public/engine/gnugo/gnugo-core.wasm", "916bc38800030c57c65e8399d25ac32914fc9e1b86ca4097b32b93d75a295abe"],
      ["public/engine/gnugo/gnugo-core.js", "80e3501062197524bd37e83ee6442bd133dfe919c650f63da29629140dde9f09"],
      ["public/engine/gnugo/gnugo-worker.js", "3e93f83f230ed79e65e7bd701f3196b6687f2a5d1254978d9c6739e43108d967"],
      ["public/engine/gnugo/gnugo-3.8.1-source.tar.gz", "dbd9a90c6df43b5521d72beaed1e7665d05ab8a406361601a014d6b7932cf07e"],
    ] as const) {
      expect(sha256(file), file).toBe(expected);
      expect(source).toContain(expected);
    }
  });

  it("来源说明固定了仓库、标签提交、许可证与单线程构建", () => {
    const source = read("public/engine/SOURCE.md");
    expect(source).toContain("abbychau/GNUgo");
    expect(source).toContain("797fac42dae4fc1e74b5aec817c256e38d608ad9");
    expect(source).toContain("GPL-3.0-or-later");
    expect(source).toContain("单线程");
    expect(source).toContain("GNU Go 3.8");
    expect(source).toContain("cmake --preset wasm");
    expect(source).toContain("ferryzhou/web-go");
    expect(source).toContain("781a5c12111a5e23fedb1d54f9e02ade0ab3101f");
    expect(source).toContain("katago_b10c128_int8.onnx");
    expect(source).toContain("onnxruntime-web");
    expect(source).toContain("KataGo Neural Network License");
    expect(source).toContain("18.4MB");
  });

  it("Worker 用普通单线程 WASM，不需要 SharedArrayBuffer；主线程可取消", () => {
    const worker = read("public/engine/gnugo/gnugo-worker.js");
    const core = read("public/engine/gnugo/gnugo-core.js");
    expect(worker).toContain('msg.type === "init"');
    expect(worker).toContain("wasmBinary");
    expect(worker).toContain("gnugo-core.js");
    expect(worker).toContain("gnugo_wasm_gtp");
    expect(worker).not.toContain("SharedArrayBuffer");
    expect(core).not.toContain("SharedArrayBuffer");
    expect(core).toContain("gnugo_wasm_gtp");
    const client = read("src/ai/gnugoClient.ts");
    expect(client).toContain("new Worker(this.workerUrl, { type: \"module\" })");
    expect(client).toContain("cancel()");
    expect(client).toContain("wasmBinary");
    expect(client).toContain("terminateWorker");
    expect(client).toContain(".terminate()");
  });

  it("应用层再校验引擎着法，而不是直接相信引擎", () => {
    const app = read("src/App.tsx");
    expect(app).toContain("parseGtpMove(gtp, game.size)");
    expect(app).toContain("isLegalMove(game, parsed.vertex)");
    expect(app).toContain("findFallbackMove");
    expect(app).toContain("engineFallback");
    expect(app).toContain("引擎落点未通过规则校验");
    expect(app).toContain("parseKataGoAction");
    expect(app).toContain("KataGo 落点未通过规则校验");
    expect(app).toContain("KataGoClient");
  });

  it("KataGo 使用本地 ORT、单线程 WASM、无 WebGPU/外部 CDN，并支持本地棋谱搜索", () => {
    const worker = read("public/engine/katago/workers/ai_worker.js");
    expect(worker).toContain("searchPosition");
    expect(worker).toContain("new GoBoard(msg.boardSize, msg.komi)");
    expect(worker).toContain("ort.env.wasm.numThreads = 1");
    expect(worker).toContain("ort.env.wasm.proxy = false");
    expect(worker).toContain("const ORT_BASE = new URL(\"../ort/\", import.meta.url).href");
    expect(worker).not.toContain("cdn.jsdelivr.net");
    expect(worker).not.toContain("SharedArrayBuffer");
    const client = read("src/ai/katagoClient.ts");
    expect(client).toContain("preferWebGpu: false");
    expect(client).toContain("type: \"searchPosition\"");
    expect(client).toContain("new Worker(this.workerUrl, { type: \"module\" })");
    expect(client).toContain("cancel()");
    expect(client).toContain("parseKataGoAction");
  });

  it("KataGo 资源 SHA-256 与 SOURCE.md / 模型卡一致", () => {
    const source = read("public/engine/SOURCE.md");
    for (const [file, expected] of [
      ["public/engine/katago/models/katago_b10c128_int8.onnx", "e49fe8199a5338cdbfaab28da618e9e27643af478c49580eb3b53a63806f3717"],
      ["public/engine/katago/workers/ai_worker.js", "a433ec6acc6819f1eddbc5f8274143ad18a017e8e5b8062dca0fb71cceb1c3ec"],
      ["public/engine/katago/ort/ort.wasm.bundle.min.mjs", "51bd7168175767324ab0acfcfc4ca94a096a3826e3ebac9ccc4f195eb865f8dd"],
      ["public/engine/katago/ort/ort-wasm-simd-threaded.mjs", "30ed0b5cd1182ede931fea448afb567d4dc705ec957af09f108a2be5f770dac3"],
      ["public/engine/katago/ort/ort-wasm-simd-threaded.wasm", "4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d"],
      ["public/engine/katago/core/go_board.js", "e7c5c4c25e5c76e744713caddf5f961de9267e1836f4f7937526ca00a59fb8ce"],
      ["public/engine/katago/core/katago_features.js", "678bd92fdec005afb2d6436cfefe1c9885261c15b97b380cb08963e9541c9358"],
      ["public/engine/katago/core/mcts.js", "c75d30a4fe1b4b2981e2606d02737b972e70a7bee8365c982cfde74d926ee0ae"],
      ["public/engine/katago/core/azgo_features.js", "2b90277d5e09c717626e0406c055f6e580ebbc64fad82985604dca849983970e"],
    ] as const) {
      expect(sha256(file), file).toBe(expected);
      expect(source).toContain(expected);
    }
  });
});
