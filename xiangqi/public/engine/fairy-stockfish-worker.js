// Single-threaded Fairy-Stockfish engine worker.
// The page passes the wasm URL in the hash of this worker's URL; the glue
// inside fairy-stockfish.js reads that hash (and falls back to the directory
// next to the script). Keep this file a classic script: the engine uses
// importScripts to load its Emscripten glue.
//
// The page also adds ?v=<engine build> to the worker URL so the non-hashed
// engine files participate in the seven-day static cache safely.
const scriptUrl = self.location.href.split("#")[0];
const version = new URL(scriptUrl).searchParams.get("v");
const engineUrl = new URL(
  "fairy-stockfish.js" + (version ? `?v=${encodeURIComponent(version)}` : ""),
  scriptUrl,
);
importScripts(engineUrl.href);
