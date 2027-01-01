# 五子棋引擎来源、选型与许可证说明

本项目离线提供一套五子棋引擎，运行在普通 Web Worker 的单线程 WebAssembly 中，
不依赖后端、SharedArrayBuffer、COOP/COEP、WebGPU 或外部 CDN：

| 档位 | 引擎 | 搜索上限 | 首次按需加载 |
| --- | --- | --- | --- |
| 入门 | Rapfi 0.44.01 classical | 最多 4 层 / 80ms | 约 1.4MB |
| 普通 | Rapfi 0.44.01 classical | 最多 12 层 / 250ms | 同上（只加载一次） |
| 高手 | Rapfi 0.44.01 classical | 最多 64 层 / 800ms | 同上（只加载一次） |

三档都是同一个引擎，只改变搜索时间、深度、节点、`STRENGTH` 与候选范围。
默认页面首屏不加载任何引擎，只有第一次点击棋盘、轮到电脑时才按需加载。
引擎给出的坐标还会由 `src/core/` 的规则层再做一次空点/边界校验。
引擎不可用时自动降级本地简化 AI（`src/ai/fallback.ts`），保证游戏仍可继续。

## 候选对比与选型

| 候选 | 许可证/来源 | 结论 |
| --- | --- | --- |
| **Rapfi 0.44.01** | GPL-3.0-or-later；官方提供 Emscripten 目标；classical 权重与配置为 CC0 | **采用**。活跃、支持 Freestyle/Standard/Renju，官方 WASM 构建可直接在浏览器单线程运行；classical 权重只需 57.6KB |
| Yixin | 闭源免费软件 | 不能随开源项目再分发/编译成浏览器 WASM，排除 |
| Piskvork | GPLv3，但它是比赛管理器/图形界面 | 不是独立棋力引擎，排除 |
| 其他 Gomocup 引擎（Carbon、AlphaStone 等） | 多为 GPL 或其它开源许可 | 棋力、维护状态和现成 WASM 构建均不如 Rapfi；没有选作默认 |
| 纯 JS 五子棋 AI | 无外部引擎 | 体积极小但棋力明显更弱；仅保留为引擎失败时的本地降级 |

### 为什么不用 Rapfi 的 NNUE 网络

Rapfi 的 `mix9svq` NNUE 网络有四个权重文件（freestyle / standard / renju 黑白），
完整预载数据约 **40MB**，比本项目整个古典版引擎大 30 倍。它确实更强，但会让
手机端首次加载与内存占用明显变差。本项目是“大厅里随手下一盘”的离线网页，
因此选择官方 classical 权重（`model260809.bin`，57,624 字节）：
仍然是一个成熟的竞技引擎，搜索/评估随难度可调，而总运行资源只有约 **1.37MB**。
如果以后要做“挑战模式”或在线排行榜，可以把 NNUE 数据作为可选增量下载，而不是
挤占默认首屏。

## 上游、构建与修改

- 引擎：[Rapfi](https://github.com/dotb1ue/rapfi)，固定提交
  `1387d11312190ec66665d361ff07a7c70221b78a`（2026-10-23），GPL-3.0-or-later。
  运行时 `ABOUT` 返回 `Rapfi 0.44.01 (clang++ 24.0.0 on Wasm WASM_SIMD SINGLE_THREAD)`。
- 浏览器构建：[brianhliou/rapfi-wasm](https://github.com/brianhliou/rapfi-wasm)
  `v0.1.0`（2026-11-01）的 `rapfi-single-simd128.{js,wasm,data}`。上游使用
  Emscripten 6.0.13、CMake `Release`、`-DNO_MULTI_THREADING=ON
  -DNO_COMMAND_MODULES=ON -DUSE_WASM_SIMD=ON`；完整构建脚本保存在
  `build-rapfi-wasm.sh`。
- 权重：[rapfi-networks](https://github.com/dotb1ue/rapfi-networks) 固定提交
  `7eeb19b55219a48138756293f92211a1539bab4d`，classical 权重与配置均为 **CC0-1.0**。
  上游训练与验证覆盖 freestyle f15/f20、standard 15、renju 15。
- 本项目的运行时**没有修改 Rapfi C++ 源码或 WASM 二进制**。改动只涉及：
  1. 只预载 classical 配置和权重：`rapfi-single-simd128.js` 内嵌的 Emscripten
     文件列表从官方 release 的 11 个文件（含四个 NNUE 权重）改为
     `/config.toml`（6,260 字节）与 `/model260809.bin`（57,624 字节）；
     `rapfi-single-simd128.data` 是这两个文件的串联，共 63,884 字节。
     官方完整 data 为 40,382,079 字节，本项目不部署。
  2. 配置只改三项：`coord_conversion_mode = "none"`（Piskvork 零基坐标，不翻转）、
     `message_mode = "none"`（关闭 MESSAGE 刷屏，落子行仍输出）、
     `default_tt_size_kb = 8192`（把默认 32MB 置换表降到 8MB，适合手机）。
  3. 新增 `rapfi-worker.js`（GPLv3）作为普通 Worker；主线程并行下载 WASM 与 data、
     报告进度后把二进制副本交给 Worker，Worker 只执行客户端生成的 `START/BOARD`
     命令。任何一次请求都从本项目的规则层重建完整盘面，因此悔棋、新开、切换难度
     不会复用引擎内部的旧局面。
- 可复现脚本：`source/package-classical.mjs`。它校验三个上游素材的 SHA-256，
  重新拼出 classical 配置、数据文件与修改后的 Emscripten loader。
  在项目根运行 `pnpm package:engine` 即可重新生成。

### 文件清单

| 文件（相对 `public/engine/rapfi/`） | 大小（字节） | SHA-256 |
| --- | ---: | --- |
| `rapfi-single-simd128.wasm` | 1,263,368 | `6d07362503d344c01734c98640f66a2d599dfe6cb6f7df76b70f1426d9cb3bcf` |
| `rapfi-single-simd128.js`（只预载 classical） | 38,568 | `0620a84315e36ab6c7b72cfa78118a294ca4abb14f7b7c68671ce7ba9eabc86f` |
| `rapfi-single-simd128.data`（config+model） | 63,884 | `e8bda0c7d83ddc7ba9b45c168da897a60bb7752aa68b2fab13d2c350000ed60c` |
| `rapfi-worker.js`（本项目 Worker） | 3,335 | `e297236d60483146e653e588acca546f80db6a1d89722dcaf18f4006a841f993` |
| `rapfi-1387d113-source.tar.gz`（Rapfi 源码） | 866,825 | `04797bad4353c35bc3b5bd767e5adc8721b635023bcefb08506ae6f3659650bf` |
| `source/rapfi-single-simd128.original.js`（官方 release loader） | 39,154 | `d0987108ee8cb1133b9624a789130fddb5f9ff0747dca9ee8a2b027985986592` |
| `source/gomocalc-classical260809.toml`（上游配置） | 6,266 | `97104e1413472c0d5e0224e729515344bdb5e4a71383117234180bef7781cc6c` |
| `source/model260809.bin`（CC0 权重） | 57,624 | `8d4f518c58f9c7abe017de383a87d2d7506c62936ea5188004b7eb1780b99393` |
| `LICENSE`（GPLv3 正文） | 35,141 | `6bab265559d5ebe9f259f2f54e9640bb4c8c8535bacd37c18125231f6fa9acf7` |
| `LICENSE.networks`（CC0） | 6,669 | `084bc2aebf95358b73255bd38213fdb27bfd19c6819ae7c1d0679400cf01cea1` |
| `LICENSE.emscripten`（MIT/UIUC） | 5,093 | `620a78084fc7ca97c0b5dea9abf891f3ffcadfdbf305276f099c9c4e12fc1d86` |
| `build-rapfi-wasm.sh`（上游构建脚本） | 1,371 | — |
| `README-rapfi-wasm.md`（上游说明） | 2,519 | — |
| `source/package-classical.mjs`（本项目打包脚本） | 4,718 | — |

运行时三件套（wasm + js + data）合计 **1,365,820 字节**。`LICENSE` 与源码归档
随网页和桌面端一起分发；GPLv3 的完整对应源码可从 `rapfi-1387d113-source.tar.gz`
与 `source/` 下的构建素材得到。`rapfi-worker.js` 是本项目新增的 Worker，同样以
GPL-3.0-or-later 发布（见文件头）。

## 协议与网页实现

- 规则：`INFO RULE 0`（Freestyle，无禁手，五子或以上连成一线即胜）；15×15。
- 坐标：`coord_conversion_mode = "none"`，引擎使用零基 `x,y`。本项目的内部编号
  为 `row * 15 + col`（row 0 在上），与 `x=col, y=row` 直接互转；棋盘竖直方向
  对称，同一映射双向使用。
- 每次电脑落子都生成：`INFO RULE 0` → `START 15` → 各档 `INFO` 参数 →
  `BOARD` + 按落子顺序的 `x,y,1|2`（1=引擎自己，2=对手）→ `DONE`；
  空盘用 `BEGIN`。客户端解析最后一条 `x,y` 行，忽略 `MESSAGE`/`OK`。
- 当前配置 `message_mode = "none"`，所以正常搜索只输出落子行；引擎启动时的
  `MESSAGE Load config from /config.toml` 出现在首轮输出被清空之前。
- 加载：主线程用 `fetch` 流式读取 WASM 与 data，按已知字节数显示进度；
  32/63KB 的 loader 由 Worker `importScripts` 读取。Worker 是普通 classic Worker，
  不使用 SharedArrayBuffer / COOP / COEP。
- 取消：Rapfi 单线程 WASM 的一次搜索会阻塞 Worker，主线程通过 `terminate()`
  立即取消；已下载的 WASM/data 缓存在主线程内存中，下一次请求重建 Worker 即可，
  不会重新下载。取消后界面进入“已暂停电脑思考”，可点“让电脑继续”。
- 校验：引擎落点必须通过 `src/core/game.ts` 的 `playMove`（空点、边界、阶段）；
  不通过则终止 Worker 并再降级本地简化 AI。
- 内存：classical 权重 + data 8MB 置换表；Node 基准运行后进程 RSS 约 138MB
  （包含 Node 自身约 50MB 与 V8；浏览器 Worker 的常驻内存会更低）。相比完整
  NNUE 40MB 的数据文件，这是本项目选择 classical 的主要理由。
- 浏览器 SIMD128：现代 Chrome/Edge/Safari/WebKitGTK 均支持；不支持 SIMD 或
  WASM 加载失败时，自动退到本地简化 AI，不白屏。

## 实测

本机 Node 基准（`pnpm bench:engine`，固定中盘前局面，5 次搜索）：

| 档位 | 上限 | 中位耗时 | 最小 | 最大 | 落子 |
| --- | ---: | ---: | ---: | ---: | --- |
| 入门 | 80ms / 4 层 / 3000 节点 | 2.7ms | 2.3ms | 6.2ms | 8,7 |
| 普通 | 250ms / 12 层 / 50000 节点 | 25.5ms | 12.9ms | 70.1ms | 6,8 |
| 高手 | 800ms / 64 层 / 不限节点 | 770.5ms | 770.1ms | 771.1ms | 6,8 |

- 模块加载 + 初始化：约 **70.2ms**（Node；不含浏览器下载）。
- 体积：wasm 1,263,368 + js 38,568 + data 63,884 = 1,365,820 字节。
- 浏览器端首次加载与三档应手时间由 `scripts/e2e-cdp.mjs` 在本地服务上测量，
  结果记录在项目 `README.md` 的“实测记录”：本地首次 Rapfi 应手（含加载）
  约 300ms，高手首手（含加载）约 926ms，引擎已热后的入门应手约 103ms；
  线上（测试机到服务器链路）三项约为 3.8s / 8.4s / 102ms。首次加载包含
  网络下载与 Worker 初始化；浏览器端首手还受 `timeout_turn` 上限与前端轮询影响。
- 与完整 NNUE 版本的对比没有作为默认选项：NNUE 的四个权重使 data 达到约 40MB，
  对手机端不划算；classical 的棋力对于本项目“入门/普通/高手”三档已足够，且
  高手档 800ms 的上限已经能稳定使用更多搜索。

## 许可证

- **Rapfi**：GPL-3.0-or-later，`LICENSE` 与源码归档随包分发；上游
  <https://github.com/dotb1ue/rapfi>。
- **rapfi-wasm 构建包装**：GPL-3.0-or-later，上游
  <https://github.com/brianhliou/rapfi-wasm>；构建脚本原样保存在
  `build-rapfi-wasm.sh`，说明在 `README-rapfi-wasm.md`。
- **Rapfi Networks**（classical 权重与配置样本）：CC0-1.0，
  <https://github.com/dotb1ue/rapfi-networks>，见 `LICENSE.networks`。
- **Emscripten 运行时**：MIT/UIUC，见 `LICENSE.emscripten`。
- 本项目新增的 `rapfi-worker.js`：GPL-3.0-or-later（与它所承载的 Rapfi 一致）。
- 引擎给出的着法仅作建议；本项目规则层拥有最终合法性判断权。Rapfi 通过
  Piskvork 文本协议以独立 Worker 运行，本项目不修改其源码。分发时请随包保留
  `LICENSE`、`rapfi-1387d113-source.tar.gz` 与 `source/` 中的构建素材。
