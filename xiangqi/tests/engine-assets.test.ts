import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

function read(file: string): string {
  return readFileSync(resolve(process.cwd(), file), "utf8");
}

describe("困难模式引擎资源", () => {
  it("包含单线程 Fairy-Stockfish 的 JS、WASM、许可证和来源说明", () => {
    for (const file of [
      "public/engine/fairy-stockfish.js",
      "public/engine/fairy-stockfish.wasm",
      "public/engine/fairy-stockfish-worker.js",
      "public/engine/LICENSE",
      "public/engine/AUTHORS",
      "public/engine/SOURCE.md",
    ]) {
      expect(existsSync(resolve(process.cwd(), file)), file).toBe(true);
    }
    expect(statSync(resolve(process.cwd(), "public/engine/fairy-stockfish.wasm")).size)
      .toBeGreaterThan(1_000_000);
    expect(statSync(resolve(process.cwd(), "public/engine/fairy-stockfish.js")).size)
      .toBeGreaterThan(50_000);
    expect(read("public/engine/LICENSE")).toContain("GNU GENERAL PUBLIC LICENSE");
    expect(read("public/engine/SOURCE.md")).toContain("2090da95d08bc8c48e16114616e1b2a83a9570e4");
    expect(read("public/engine/SOURCE.md")).toContain("GPL-3.0-or-later");
    expect(read("public/engine/fairy-stockfish-worker.js")).toContain("importScripts");
    expect(read("public/engine/fairy-stockfish-worker.js")).toContain('self.location.href.split("#")[0]');
    expect(read("public/engine/fairy-stockfish-worker.js")).toContain('searchParams.get("v")');
  });

  it("困难模式接入引擎，默认难度为困难，简单/普通仍用本地搜索", () => {
    const app = read("src/App.tsx");
    expect(app).toContain('useState<Difficulty>("hard")');
    expect(app).toContain('difficulty === "hard" ? fairyClient() : moveClient()');
    expect(app).toContain('const usingFairy = targetDifficulty === "hard";');
    expect(app).toContain("const client = usingFairy ? fairyClient() : hintClient();");
    expect(app).toContain("FairyClient");
    const fairy = read("src/ai/fairyClient.ts");
    expect(fairy).toContain("FAIRY_SEARCH_MS");
    expect(fairy).toContain("FAIRY_ASSET_VERSION");
    expect(fairy).toContain('FAIRY_ASSET_VERSION = "2090da95"');
    expect(fairy).toContain("fairy-stockfish-worker.js");
    expect(fairy).toContain("fairy-stockfish.wasm");
  });
});
