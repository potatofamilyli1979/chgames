/* Web Worker hosting GNU Go 3.8.1 compiled to WebAssembly.
 *
 * Derived from the worker in https://github.com/abbychau/GNUgo
 * (commit 797fac42dae4fc1e74b5aec817c256e38d608ad9, GPL-3.0-or-later).
 * Changes for this project:
 *   - The main thread fetches gnugo-core.wasm with progress reporting and
 *     transfers the bytes in an `init` message (wasmBinary), so the worker
 *     does not download the 3.6 MB binary a second time.
 *   - The Emscripten factory gets an explicit locateFile/version so the JS and
 *     WASM can carry a cache-busting query string.
 *   - File-system messages kept for parity with the upstream engine API.
 *
 * Protocol:
 *   main -> worker: { type: "init", base, version, wasmBinary, seed }
 *   worker -> main: { type: "ready" } | { type: "error", message }
 *   main -> worker: { id, cmd } / { id, writeFile, data } / { id, readFile }
 *   worker -> main: { id, response } / { id, ok: true } / { id, data } / { id, error }
 * This file is GPL-3.0-or-later; see LICENSE next to it.
 */

let Module = null;
let gtp = null;
const pendingBeforeInit = [];

function handle(msg) {
  const { id } = msg;
  try {
    if (msg.writeFile !== undefined) {
      Module.FS.writeFile(msg.writeFile, String(msg.data));
      self.postMessage({ id, ok: true });
    } else if (msg.readFile !== undefined) {
      self.postMessage({ id, data: Module.FS.readFile(msg.readFile, { encoding: "utf8" }) });
    } else {
      self.postMessage({ id, response: gtp(String(msg.cmd)) });
    }
  } catch (error) {
    const message = error && error.message ? error.message : String(error);
    if (msg.cmd !== undefined) {
      self.postMessage({ id, response: `? internal error: ${message}\n\n` });
    } else {
      self.postMessage({ id, error: message });
    }
  }
}

async function initialize(msg) {
  try {
    const base = new URL(msg.base);
    const version = encodeURIComponent(String(msg.version));
    const { default: createGnuGoModule } = await import(
      new URL(`gnugo-core.js?v=${version}`, base).href
    );
    const module = await createGnuGoModule({
      wasmBinary: msg.wasmBinary,
      print: () => {},
      printErr: (text) => console.warn("[gnugo]", text),
      locateFile: (path) => new URL(`${path}?v=${version}`, base).href,
    });
    module.ccall("gnugo_wasm_init", "number", ["number", "number"], [msg.seed >>> 0, -1]);
    Module = module;
    gtp = module.cwrap("gnugo_wasm_gtp", "string", ["string"]);
    self.postMessage({ type: "ready" });
    while (pendingBeforeInit.length > 0) handle(pendingBeforeInit.shift());
  } catch (error) {
    self.postMessage({
      type: "error",
      message: error && error.message ? error.message : String(error),
    });
  }
}

self.onmessage = (event) => {
  const msg = event.data;
  if (msg && msg.type === "init") {
    void initialize(msg);
    return;
  }
  if (gtp) handle(msg);
  else pendingBeforeInit.push(msg);
};
