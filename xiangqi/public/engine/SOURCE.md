# Fairy-Stockfish (single-threaded WebAssembly)

The files `fairy-stockfish.js` and `fairy-stockfish.wasm` in this directory are
the `dist/` output of the single-threaded Fairy-Stockfish build:

- Build/source: https://github.com/VibesDIY/fairy-stockfish-single
- Pinned commit: `2090da95d08bc8c48e16114616e1b2a83a9570e4`
- Upstream engine commit built by that project:
  `4e3d0147d5b8da1b780a29f0b3e1d24311d028fa`
  (https://github.com/fairy-stockfish/Fairy-Stockfish)
- Engine: Fairy-Stockfish, GPL-3.0-or-later. See `LICENSE` and `AUTHORS`.
- Evaluation: classical (no NNUE network is bundled), single thread, ordinary
  Web Worker, no SharedArrayBuffer/COOP/COEP requirement.

The corresponding source is the upstream Fairy-Stockfish commit above plus the
`build.sh`, `patches/single-thread.patch` and `glue/pre.js` files in the
VibesDIY/fairy-stockfish-single repository at the pinned commit.

The files are loaded lazily only when the "困难" difficulty needs the engine.
The chess rules and move validation in this project are still done by
`src/core/`; the engine only proposes a UCI move.
