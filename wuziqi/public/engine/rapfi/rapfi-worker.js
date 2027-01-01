/* Web Worker hosting Rapfi 0.44.01 (classical evaluation) for 晴窗闲弈.
 *
 * Rapfi: https://github.com/dotb1ue/rapfi (GPL-3.0-or-later).
 * The WebAssembly build and classical-only packaging are documented in
 * ../engine/SOURCE.md and ./source/package-classical.mjs. This worker and the
 * bundled Rapfi engine are distributed under GPL-3.0-or-later; see ./LICENSE
 * and ./rapfi-1387d113-source.tar.gz.
 *
 * Protocol (main -> worker):
 *   { type: "init", version, wasmBinary, dataBinary }
 *   { id, type: "run", commands }
 * Protocol (worker -> main):
 *   { type: "ready" } | { type: "error", message }
 *   { id, type: "result", lines } | { id, type: "error", message }
 *
 * The main thread downloads the WASM/data with progress and sends copies here,
 * so the 1.3MB engine is fetched exactly once per page. A search is synchronous
 * and blocks this worker; the main thread cancels by terminating the worker.
 */

let engine = null;
let output = [];
const MAX_OUTPUT_LINES = 512;

function remember(line) {
  output.push(String(line));
  if (output.length > MAX_OUTPUT_LINES) {
    output.splice(0, output.length - MAX_OUTPUT_LINES);
  }
}

function errorMessage(error) {
  if (!error) return "未知错误";
  if (typeof error === "string") return error;
  if (error.message) return String(error.message);
  return String(error);
}

async function initialize(message) {
  try {
    const version = encodeURIComponent(String(message.version ?? "0"));
    const loaderUrl = new URL(`rapfi-single-simd128.js?v=${version}`, self.location.href)
      .href;
    importScripts(loaderUrl);
    const factory = self.Rapfi || (typeof Rapfi !== "undefined" ? Rapfi : null);
    if (typeof factory !== "function") {
      throw new Error("Rapfi 加载器没有导出工厂函数");
    }
    const loaded = await factory({
      wasmBinary: message.wasmBinary,
      getPreloadedPackage: () => message.dataBinary,
      locateFile: (file) =>
        new URL(`${file}?v=${version}`, self.location.href).href,
      onReceiveStdout: remember,
      onReceiveStderr: (line) => remember(`ERR:${line}`),
    });
    engine = loaded;
    self.postMessage({ type: "ready" });
  } catch (error) {
    engine = null;
    self.postMessage({ type: "error", message: errorMessage(error) });
  }
}

function handleRun(message) {
  if (!engine) {
    self.postMessage({ id: message.id, type: "error", message: "Rapfi 引擎尚未就绪" });
    return;
  }
  const commands = Array.isArray(message.commands) ? message.commands : [];
  if (commands.length === 0) {
    self.postMessage({ id: message.id, type: "error", message: "没有要执行的引擎命令" });
    return;
  }

  output = [];
  try {
    for (const command of commands) {
      const line = String(command);
      if (line.length === 0) continue;
      engine.sendCommand(line);
    }
    self.postMessage({
      id: message.id,
      type: "result",
      lines: output.slice(),
    });
  } catch (error) {
    self.postMessage({ id: message.id, type: "error", message: errorMessage(error) });
  }
}

self.onmessage = (event) => {
  const message = event.data;
  if (!message || typeof message !== "object") return;
  if (message.type === "init") {
    void initialize(message);
    return;
  }
  if (message.type === "run") {
    handleRun(message);
    return;
  }
};
