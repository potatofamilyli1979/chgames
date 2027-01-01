# 围棋引擎来源与许可证说明

本项目离线提供两套引擎，均运行在普通 Web Worker 的单线程 WebAssembly 中，
不依赖后端、SharedArrayBuffer、COOP/COEP、WebGPU 或外部 CDN：

| 难度 | 引擎 | 首次按需加载 |
| --- | --- | --- |
| 入门 / 普通 | GNU Go 3.8.1（单线程 WASM） | 约 3.6MB |
| 高手 | KataGo b10c128 int8 + ONNX Runtime Web（单线程 WASM） | 约 18.4MB |

默认页面的首屏不加载任何引擎；入门/普通只加载 GNU Go，选择高手或触发
KataGo 失败降级时才加载对应资源。两套引擎的着法都由应用自己的规则层
（`src/core/`）再做一次合法性校验。

## GNU Go 3.8.1

文件位于 `public/engine/gnugo/`：

| 文件 | 大小（字节） | SHA-256 |
| --- | ---: | --- |
| `gnugo-core.wasm` | 3,609,613 | `916bc38800030c57c65e8399d25ac32914fc9e1b86ca4097b32b93d75a295abe` |
| `gnugo-core.js` | 61,166 | `80e3501062197524bd37e83ee6442bd133dfe919c650f63da29629140dde9f09` |
| `gnugo-worker.js`（本项目修改版 Worker） | 2,926 | `3e93f83f230ed79e65e7bd701f3196b6687f2a5d1254978d9c6739e43108d967` |
| `LICENSE`（GNU GPL v3 正文） | 35,147 | 上游原文 |
| `gnugo-3.8.1-source.tar.gz`（对应源码） | 3,035,764 | `dbd9a90c6df43b5521d72beaed1e7665d05ab8a406361601a014d6b7932cf07e` |

官方 Release 压缩包 `gnugo-wasm.zip` 为 1,057,028 字节，SHA-256：
`8fa820ebadcd5e78b96f7ccfe18367c5de56ab324eebb3d641f6af80bb0ed690`。

- 移植项目：[abbychau/GNUgo](https://github.com/abbychau/GNUgo)
- 版本：`v3.8.1`（GNU Go 3.8 的 CMake + WebAssembly 移植）
- 标签提交：`797fac42dae4fc1e74b5aec817c256e38d608ad9`（2026-11-08）
- 上游引擎：[GNU Go](https://www.gnu.org/software/gnugo/) 3.8，GPL-3.0-or-later
- 构建：`cmake --preset wasm` + `cmake --build --preset wasm`（Emscripten ES 模块，
  单线程、普通 Web Worker、无 `-pthread`）
- 源码：`gnugo-3.8.1-source.tar.gz` 由上述标签 `git archive` 生成，随包提供；
  也见 `LICENSE` 与上游固定标签。

`gnugo-worker.js` 来自上游 `wasm/gnugo-worker.js`（同一 GPL-3.0-or-later），改动为：
主线程先流式 fetch WASM 并报告进度，再通过 `init` 消息把二进制交给 Worker
（Emscripten `wasmBinary`）；给工厂传显式 `locateFile` 与版本查询串；保留上游
文件读写消息。

## KataGo b10c128 int8（高手）

文件位于 `public/engine/katago/`。模型是官方 KataGo v8 网络
`kata1-b10c128-s1141046784-d204142634` 的第三方 ONNX 转换
（[dlwj/gobanlens-v3](https://huggingface.co/dlwj/gobanlens-v3)），模型卡明确标注
`license: mit`，上游权重使用 KataGo Neural Network License（MIT 风格，见
`LICENSE.kata-weights.txt`）。

| 文件 | 大小（字节） | SHA-256 |
| --- | ---: | --- |
| `models/katago_b10c128_int8.onnx` | 3,344,721 | `e49fe8199a5338cdbfaab28da618e9e27643af478c49580eb3b53a63806f3717` |
| `ort/ort-wasm-simd-threaded.wasm` | 14,848,852 | `4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d` |
| `ort/ort-wasm-simd-threaded.mjs` | 24,738 | `30ed0b5cd1182ede931fea448afb567d4dc705ec957af09f108a2be5f770dac3` |
| `ort/ort.wasm.bundle.min.mjs` | 77,024 | `51bd7168175767324ab0acfcfc4ca94a096a3826e3ebac9ccc4f195eb865f8dd` |
| `workers/ai_worker.js`（本项目修改版 Worker） | 16,304 | `a433ec6acc6819f1eddbc5f8274143ad18a017e8e5b8062dca0fb71cceb1c3ec` |
| `core/go_board.js` | 16,762 | `e7c5c4c25e5c76e744713caddf5f961de9267e1836f4f7937526ca00a59fb8ce` |
| `core/katago_features.js` | 16,957 | `678bd92fdec005afb2d6436cfefe1c9885261c15b97b380cb08963e9541c9358` |
| `core/mcts.js` | 13,483 | `c75d30a4fe1b4b2981e2606d02737b972e70a7bee8365c982cfde74d926ee0ae` |
| `core/azgo_features.js` | 4,970 | `2b90277d5e09c717626e0406c055f6e580ebbc64fad82985604dca849983970e` |

### 来源与许可证

- 网页端集成参考/代码：[ferryzhou/web-go](https://github.com/ferryzhou/web-go)，
  固定提交 `781a5c12111a5e23fedb1d54f9e02ade0ab3101f`，MIT，见 `LICENSE.web-go`。
  `core/` 中四个文件与上游一致；`workers/ai_worker.js` 在上游基础上做了本地化改造。
- 模型：[`dlwj/gobanlens-v3`](https://huggingface.co/dlwj/gobanlens-v3) 的
  `katago_b10c128_int8.onnx`（3,344,721 字节）。模型卡见 `MODEL-CARD.md`，
  标注 MIT；官方权重许可见 `LICENSE.kata-weights.txt`。
- 上游引擎：[lightvector/KataGo](https://github.com/lightvector/KataGo)，MIT，
  见 `LICENSE.katago`。
- 推理运行时：[onnxruntime-web](https://github.com/microsoft/onnxruntime)
  `1.31.1` 的 WASM-only 发行文件，MIT，见 `LICENSE.onnxruntime`。

### 运行时参数与实测

- ORT 使用 `ort.wasm.bundle.min.mjs`（WASM-only，不含 JSEP 29MB 大包）；
  `numThreads = 1`、`proxy = false`，初始化时 `preferWebGpu: false`。
- 搜索：MCTS 8 次模拟、温度 0、19 路 batchSize 2（9 路 batchSize 4）。
- 不要求 SharedArrayBuffer/COOP/COEP；浏览器没有跨源隔离也可运行。
  在桌面 Chrome/WASM CPU 上实测冷加载约 0.78 秒；19×19 8 次模拟约 0.53 秒/手。
  本项目浏览器 E2E 中“高手”首手（含模型加载）约 1.1 秒。
- `workers/ai_worker.js` 的改动：ORT 从本地 `../ort/` 加载而不是 CDN；
  新增 `searchPosition` 消息，按规则层棋谱重放 `GoBoard` 后调用原 MCTS。
  模型下载进度通过 `status` 消息转给主线程显示。
- 应用层只取 MCTS 的 `action`（顶点编号或 `size²` 停一手），再经
  `parseKataGoAction()` + `isLegalMove()` 校验；非法/加载失败时自动降级到
  GNU Go 10 级，再失败降级到本地简化 AI。

## 研究过但未打包的候选

- **Pachi**：[pasky/pachi](https://github.com/pasky/pachi) 12.90，提交
  `617986f4570d56174cf3759392e02d7af9f58fa6`，GPLv2；随包 PCG32 RNG 为
  Apache-2.0（`random.h`），GPLv2-only 与 Apache-2.0 的组合存在授权兼容性
  风险。通过 7 文件单线程补丁 + 2MB WASM 栈可编译出约 1.6MB 资源
  （pachi.mjs 75,481 B / pachi.wasm 419,289 B / pachi.data 1,095,435 B），
  19×19 1500 playouts 冷启动约 0.95 秒、后续约 0.53 秒（Node）。但在这个
  模拟量下棋力相对 GNU Go 的提升有限、移动端延迟更高，且授权不如 GNU Go /
  KataGo 清晰，因此未作为默认引擎。
- **Fuego**：官方 SourceForge 1.1（2017），LGPL；没有维护中的浏览器/WASM 构建。
- **Leela Zero**：GPLv3，v0.17（2019），需要 OpenCL GPU，最终网络约 93MB gz，
  不适合离线移动网页。

## 分发建议

两套引擎均为 GPL/MIT 开源组件：分发网页或 Tauri 桌面包时保留本目录的许可证、
模型卡与源码归档；GNU Go 的对应源码已附在 `gnugo/` 下。GPL 源码归档体积较大，
因此它们只在用户需要时下载，没有放进第一屏的资源请求。
