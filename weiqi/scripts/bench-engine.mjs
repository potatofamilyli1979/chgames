#!/usr/bin/env node
/**
 * GNU Go 3.8.1 单线程 WASM 的本地基准（Node 直接加载，不经过浏览器 Worker）。
 * 用法：cd weiqi && node scripts/bench-engine.mjs
 * 输出模块加载/初始化耗时，以及 19/13/9 路不同 level 的 genmove 中位耗时。
 */
import { readFileSync, statSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { performance } from "node:perf_hooks";

const corePath = "public/engine/gnugo/gnugo-core.js";
const wasmPath = "public/engine/gnugo/gnugo-core.wasm";
const wasmBytes = readFileSync(wasmPath);
const t0 = performance.now();
const { default: createGnuGoModule } = await import(pathToFileURL(corePath).href);
const t1 = performance.now();
const module = await createGnuGoModule({
  wasmBinary: wasmBytes,
  print: () => {},
  printErr: () => {},
});
const t2 = performance.now();
module.ccall("gnugo_wasm_init", "number", ["number", "number"], [20270101, -1]);
const gtp = module.cwrap("gnugo_wasm_gtp", "string", ["string"]);
const t3 = performance.now();

const run = (command) => {
  const started = performance.now();
  const response = gtp(command).trim();
  return { response, ms: performance.now() - started };
};

function setup(size) {
  run(`boardsize ${size}`);
  run("clear_board");
  run("komi 7.5");
  const moves =
    size === 19
      ? ["play B Q16", "play W D4", "play B Q4", "play W D16"]
      : size === 13
        ? ["play B K10", "play W D4", "play B K4", "play W D10"]
        : ["play B G7", "play W C3", "play B G3", "play W C7"];
  for (const move of moves) run(move);
  return "B";
}

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};

console.log("GNU Go 3.8.1 single-thread WASM");
console.log(`  wasm bytes: ${statSync(wasmPath).size}`);
console.log(`  module import: ${(t1 - t0).toFixed(1)} ms`);
console.log(`  module create: ${(t2 - t1).toFixed(1)} ms`);
console.log(`  engine init:   ${(t3 - t2).toFixed(1)} ms`);
console.log("");
console.log("board | level | trials | median genmove | min | max");
for (const size of [19, 13, 9]) {
  for (const level of [1, 5, 10]) {
    const color = "B";
    const times = [];
    let move = "";
    for (let trial = 0; trial < 3; trial += 1) {
      setup(size);
      run(`level ${level}`);
      const result = run(`genmove ${color}`);
      times.push(result.ms);
      const parsed = /^=\s*(\S+)/.exec(result.response);
      move = parsed ? parsed[1] : result.response;
    }
    console.log(
      `${String(size).padStart(5)} | ${String(level).padStart(5)} | ${String(times.length).padStart(6)} | ${median(times).toFixed(1).padStart(13)} ms | ${Math.min(...times).toFixed(1).padStart(5)} | ${Math.max(...times).toFixed(1).padStart(5)}  last=${move}`,
    );
  }
}
