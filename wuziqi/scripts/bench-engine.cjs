#!/usr/bin/env node
/**
 * Rapfi 0.44.01 classical 单线程 WASM 的本地基准（Node 直接加载，不经过浏览器 Worker）。
 *
 * 用法：cd wuziqi && pnpm bench:engine
 * 输出模块加载/初始化耗时，以及三档难度在 15×15 盘面上的一步搜索耗时。
 */
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { performance } = require("node:perf_hooks");

const engineDir = resolve(__dirname, "..", "public", "engine", "rapfi");
const jsPath = resolve(engineDir, "rapfi-single-simd128.js");
const wasmPath = resolve(engineDir, "rapfi-single-simd128.wasm");
const dataPath = resolve(engineDir, "rapfi-single-simd128.data");

const LEVELS = [
  { id: "easy", label: "入门", timeMs: 80, strength: 20, maxDepth: 4, maxNode: 3000, caution: 1 },
  { id: "normal", label: "普通", timeMs: 250, strength: 65, maxDepth: 12, maxNode: 50000, caution: 2 },
  { id: "hard", label: "高手", timeMs: 800, strength: 100, maxDepth: 64, maxNode: 0, caution: 3 },
];

// 一个中盘前的固定局面（轮到白方，引擎执白；第三列是相对引擎的颜色）。
const HISTORY = [
  [7, 7, 2],
  [7, 8, 1],
  [8, 8, 2],
  [6, 6, 1],
  [8, 6, 2],
];

function parseMove(lines) {
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const match = /^(\d+),(\d+)$/.exec(String(lines[i]).trim());
    if (match) return { x: Number(match[1]), y: Number(match[2]) };
  }
  return null;
}

(async () => {
  const jsSize = readFileSync(jsPath).byteLength;
  const wasmSize = readFileSync(wasmPath).byteLength;
  const dataSize = readFileSync(dataPath).byteLength;
  console.log(`Rapfi 0.44.01 classical (single-thread SIMD128 WASM)`);
  console.log(`  js:   ${jsSize} bytes`);
  console.log(`  wasm: ${wasmSize} bytes`);
  console.log(`  data: ${dataSize} bytes`);
  console.log(`  total runtime: ${jsSize + wasmSize + dataSize} bytes`);

  const code = readFileSync(jsPath, "utf8");
  const t0 = performance.now();
  const Rapfi = new Function(
    "require",
    "__dirname",
    "module",
    "exports",
    `${code}\nreturn Rapfi;`,
  )(require, engineDir, module, exports);
  if (!Rapfi) throw new Error("Rapfi 加载器没有返回工厂函数");
  const out = [];
  const engine = await Rapfi({
    locateFile: (file) => resolve(engineDir, file),
    onReceiveStdout: (line) => out.push(String(line)),
    onReceiveStderr: (line) => out.push(`ERR:${line}`),
  });
  const loadMs = performance.now() - t0;
  console.log(`  load+init: ${loadMs.toFixed(1)} ms (Node)`);

  const send = (command) => {
    out.length = 0;
    engine.sendCommand(command);
    return out.slice();
  };

  function runOne(level) {
    send("INFO RULE 0");
    send("START 15");
    send(`INFO TIMEOUT_TURN ${level.timeMs}`);
    send(`INFO STRENGTH ${level.strength}`);
    send(`INFO MAX_DEPTH ${level.maxDepth}`);
    send(`INFO MAX_NODE ${level.maxNode}`);
    send(`INFO CAUTION_FACTOR ${level.caution}`);
    send("INFO SHOW_DETAIL 0");
    const board = ["BOARD", ...HISTORY.map(([x, y, c]) => `${x},${y},${c}`), "DONE"].join("\n");
    const started = performance.now();
    const lines = send(board);
    const ms = performance.now() - started;
    return { ms, move: parseMove(lines), lines: lines.slice(-3) };
  }

  // 预热一次，避免把首次 JIT / 页表初始化算进三档成绩。
  runOne(LEVELS[0]);

  console.log("\nlevel   time limit   trials   median genmove   min      max        move");
  for (const level of LEVELS) {
    const times = [];
    let move = null;
    let lastLines = [];
    for (let i = 0; i < 5; i += 1) {
      const result = runOne(level);
      times.push(result.ms);
      move = result.move;
      lastLines = result.lines;
    }
    times.sort((a, b) => a - b);
    const median = times[Math.floor(times.length / 2)];
    console.log(
      `${level.id.padEnd(7)} ${String(level.timeMs).padStart(7)} ms   ${String(times.length).padStart(6)}   ` +
        `${median.toFixed(1).padStart(13)} ms   ${times[0].toFixed(1).padStart(5)}   ${times[times.length - 1].toFixed(1).padStart(5)}   ` +
        `${move ? `${move.x},${move.y}` : "none"}${lastLines.some((l) => l.startsWith("ERROR")) ? " (ERROR)" : ""}`,
    );
  }
  console.log(`\nNode RSS after benchmark: ${(process.memoryUsage().rss / 1048576).toFixed(1)} MB`);
  process.exit(0);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
