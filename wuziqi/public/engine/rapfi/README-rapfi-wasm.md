# Rapfi WebAssembly

[Rapfi](https://github.com/dhbloo/rapfi), the gomoku engine, built for the
browser with no source changes: single-threaded with SIMD128, using
upstream's own CMake Emscripten target. Its networks are packed in a data file
loaded beside the engine. It is built for the gomoku bot on
[mistboard.com](https://mistboard.com).

The single-threaded build uses no `SharedArrayBuffer`, so the host page needs
no cross-origin isolation.

## What is here

| path | |
|---|---|
| `build.sh` | fetches the pinned Rapfi, its networks and Emscripten, runs upstream's CMake build, writes `dist/` |
| `rapfi-single-simd128.js` (release asset) | Emscripten loader, 39,154 bytes |
| `rapfi-single-simd128.wasm` (release asset) | the engine, 1,263,368 bytes |
| `rapfi-single-simd128.data` (release asset) | the preloaded networks and configs, 40,382,079 bytes |
| `SHA256SUMS` (release asset) | checksums of the three files |

## Pinned versions

| | |
|---|---|
| Rapfi | `1387d11312190ec66665d361ff07a7c70221b78a` (2026-10-23) |
| Networks | `7eeb19b55219a48138756293f92211a1539bab4d` (2026-10-22) |
| Emscripten | 6.0.13 |
| CMake options | `CMAKE_BUILD_TYPE=Release`, `NO_MULTI_THREADING=ON`, `NO_COMMAND_MODULES=ON`, `USE_WASM_SIMD=ON` |

The data file holds what upstream's `Networks/wasm_preloads.txt` lists: the
mix9svq and classical networks and their four `gomocalc` configs.

## Using it

Load the engine in a Web Worker and talk to it in the Gomocup protocol, one
command per `sendCommand` call:

```js
importScripts('/engine/rapfi/rapfi-single-simd128.js');
const engine = await Rapfi({
  locateFile: (file) => '/engine/rapfi/' + file,
  onReceiveStdout: (line) => postMessage(line),
});
for (const command of ['START 15', 'INFO rule 0', 'INFO timeout_turn 1000', 'BEGIN'])
  engine.sendCommand(command);
// the move arrives on stdout as a line "x,y"
```

`INFO rule 0` is freestyle; 1 is standard and 4 is renju. `sendCommand` runs
the search before it returns, so the worker is busy until the move comes back.
To stop a search early, terminate the worker.

## Rebuild

```sh
bash build.sh
```

It needs git, cmake and python3, and prints the checksums of what it built;
compare them with `SHA256SUMS` in the release. A rebuild on macOS on
2026-10-31 reproduced all three files byte for byte.

## License

Rapfi is GPL-3.0 (`LICENSE`, upstream's `Copying.txt`), and so is the build
script here. The networks and configs in the data file are CC0 1.0
(`NETWORKS-LICENSE`, upstream's `Networks/LICENSE`).
