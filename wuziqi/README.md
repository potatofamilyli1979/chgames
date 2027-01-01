# 五子棋 · 晴窗闲弈

Tauri 2 + React 19 + TypeScript + Vite 的五子棋单机版。网页版部署在 `/wuziqi/`，桌面版直接进入棋局；规则核心、界面、Rapfi 引擎和音频互相分离，可以单独测试。

![桌面版对局（Rapfi 普通档）](docs/screenshot-desktop.png)

![桌面 Tauri 窗口（Rapfi 普通档）](docs/screenshot-tauri.png)

![手机竖屏（360×640）](docs/screenshot-mobile.png)

![手机横屏（568×320）](docs/screenshot-landscape.png)

![本地双人五连结果](docs/screenshot-result.png)

## 功能

- 15 路标准棋盘，黑方先手；横、竖、斜任意方向 **五子或以上**连成一线即胜（无禁手，长连算胜），棋盘填满且无人五连则和棋。
- 三档离线电脑棋手：入门 / 普通 / 高手，均由 **Rapfi 0.44.01 classical** 单线程 WASM 驱动，只改变搜索时间、层数、节点上限与棋力参数；Rapfi 加载或运行失败时降级本地简化 AI。
- 人机模式玩家执黑、电脑执白；悔棋会撤回电脑应手与玩家上一手，电脑思考中只撤回玩家刚落的一手。本地双人模式、取消电脑思考、让电脑继续、认输、新局确认、再来一局。
- 棋子上的手数编号、最后一手圆圈、五连金线与金色圈、结果弹窗、对局摘要（最后一手文字使用界面坐标 A–O / 1–15，含 I）。
- 晴窗主题：暖色窗光、木格窗、竹影、宣纸面板、朱砂印「五」、木纹 SVG 棋盘；中文字体使用本机楷/宋/衬线回退，不加载外网字体或图片。
- 背景音乐《晴窗闲弈》（60 秒循环，128kbps MP3）与 Web Audio 合成的落子、五连、终局音效；音乐/音效两个开关分别保存。
- 九个视口（320×568、360×640、390×844、568×320、667×375、844×390、768×1024、1024×768、1280×800）竖屏/矮横屏布局；矮横屏棋盘占满高度、信息与按钮在右侧可滚动；触摸取最近交叉点。
- 棋盘上方不渲染状态栏；右侧思考/加载区域常显（空闲时显示“轮到你落子”等状态与空进度轨道，思考时显示取消与进度），不推动棋盘；E2E 在落子前、加载/思考中、取消后、恢复应手后、热身后再思考时都断言棋盘 top 差值不超过 1px。
- 电脑应手与人类落子至少间隔 800ms（引擎加载/思考与等待并行），避免应手过快看不清；等待期间仍可取消思考。
- 网页端从大厅进入并可返回大厅；桌面端隐藏大厅入口。

## 规则

规则核心在 `src/core/`，不依赖 React、DOM 或引擎：

- **棋盘**：15×15，内部编号 `row * 15 + col`，row 0 在界面最上方；界面列字母 A–O（含 I），行号从下往上 1–15。
- **落子**：只能落在空点且棋盘范围内；落子后检查经过该点的四条线（横、竖、两条斜线），连续同色棋子达到 5 个即胜。无禁手规则下 5 个以上（长连）同样算胜。
- **和棋**：棋盘 225 个点填满且无人五连。
- **悔棋**：本地双人撤回一手；人机模式在玩家回合撤回“电脑应手 + 玩家上一手”，在电脑思考中只撤回玩家一手；结束的对局不提供悔棋。
- **认输**：人机模式玩家（黑方）认输；本地双人为当前行棋方认输；结果为对方中盘胜。
- **结束**：五连/认输/和棋后不再落子；结果弹窗可“查看棋盘”或“再来一局”。
- **校验**：引擎返回的坐标还要经过规则层再校验一次；不合法时终止 Worker 并降级本地简化 AI。

## 电脑棋手（Rapfi）

| 档位 | 搜索上限 | 棋力参数 |
| --- | --- | --- |
| 入门 | 最多 4 层 / 80ms / 3000 节点 | `STRENGTH 20`，候选范围 1 |
| 普通 | 最多 12 层 / 250ms / 50000 节点 | `STRENGTH 65`，候选范围 2 |
| 高手 | 最多 64 层 / 800ms / 不限节点 | `STRENGTH 100`，候选范围 3 |

- **引擎选型**：采用 [Rapfi](https://github.com/dotb1ue/rapfi) 0.44.01（GPL-3.0-or-later），它是活跃的开源五子棋/连珠引擎，支持 Freestyle/Standard/Renju，官方提供 Emscripten WASM 目标；Yixin 闭源不能随包分发，Piskvork 是比赛管理器，其他 Gomocup 引擎的棋力/维护/WASM 构建均不如 Rapfi，纯 JS AI 只保留为降级兜底。完整候选对比、构建与许可证见 [`public/engine/SOURCE.md`](public/engine/SOURCE.md)。
- **为什么是 classical**：Rapfi 的 NNUE 网络（`mix9svq` 四个权重）完整 data 约 40MB；本项目是手机优先的离线大厅游戏，只采用 57,624 字节的 classical 权重（CC0），运行时 wasm + js + data 合计 **1,365,820 字节**（约 1.37MB）。它仍然是成熟引擎，三档用搜索时间/层数区分。
- **离线单线程**：普通 Web Worker（classic）+ 单线程 WASM SIMD128，不依赖 SharedArrayBuffer、COOP/COEP、WebGPU 或后端；主线程并行下载 WASM/data 并报告进度，Worker 只执行客户端生成的 `START/BOARD` 命令。
- **无状态重建**：每次电脑落子都从规则层生成完整的 `INFO RULE 0 → START 15 → 各档 INFO → BOARD 历史 → DONE`（空盘用 `BEGIN`），所以悔棋、新局、难度切换不会残留引擎旧盘面。
- **取消**：Rapfi 单线程搜索会阻塞 Worker，取消时由主线程 `terminate()`；WASM/data 留在内存里，下一次重建 Worker 不重新下载。取消后显示“已暂停电脑思考”，可“让电脑继续”。
- **降级**：WASM 加载失败、Worker 异常、引擎报错、超时或越界/占点都会切到 `src/ai/fallback.ts` 的本地简化 AI；它会成五、堵对方成五，并按一层攻防形态评分，保证还能继续下。
- **体积/基准**：Node 直接加载约 **70.2ms**；三档固定局面 5 次搜索中位约 **2.7ms / 25.5ms / 770.5ms**（上限 80/250/800ms）；Node 进程 RSS 约 138.1MB（含 Node 自身）。浏览器本地 E2E（加入 800ms 最小应手间隔后）首次应手（含 Rapfi 加载）约 **868ms**；高手首手（含加载）约 **928ms**；引擎已热后的入门应手约 **840ms**。

## 界面与布局

- SVG 棋盘：`viewBox 644×644`（15 格 × 40 + 84 边距），45° 木纹渐变、五个星位、四边坐标、黑白棋子径向渐变与高光；棋子手数由 `data-move` 保存并直接渲染在棋子上。
- 交互：鼠标悬停显示半透明预览子，点击按最近交叉点落子，触摸使用 0.78 格命中容差；`touch-action: manipulation` 与 `user-select: none` 防止缩放/选中。
- 状态：最后一手白/黑圆圈；五连棋子额外金圈与 `drop-shadow`，五连金线画在棋子下方；结果弹窗显示黑/白/和印章与“无禁手 · 五子连珠 · 共 N 手”。
- 响应式：`100dvh`、`viewport-fit=cover`、safe-area inset；桌面为左棋盘/右侧栏，矮横屏为左棋盘/右滚动栏，手机竖屏为顶栏/棋盘/侧栏顺序；320×568 下操作按钮仍在首屏内。
- 不抖动：棋盘上方状态栏已移除，右侧 `.wuziqi-thinking` 区域常驻，思考文字单行省略、进度条固定高度且空闲时宽度为 0；取消按钮出现/消失不再改变布局高度，棋盘不会因思考/加载变化而抖动。
- 视觉：`QingchuangBackdrop` 的暖色窗光/木格窗/竹影为纯 SVG；本地字体栈 `Kaiti SC / KaiTi / STKaiti / Noto Serif CJK SC / Songti SC / STSong / SimSun`。

## 音频

- 背景音乐：`public/audio/bgm.mp3`，由根目录 `晴窗闲弈.wav` 转成 60 秒、128kbps MP3（960,932 字节，SHA-256 `ee2f9055…`）；网页端直接流式播放，Tauri/WebKitGTK 先 `fetch` 成 Blob URL 再交给 `<audio>`；浏览器自动播放策略下首次 pointerdown/keydown/touchstart 后才开始。
- 音效：全部用 Web Audio 现场合成——落子是短促木/石敲击，五连是四声上行磬音，终局/认输是低沉木磬；不引入外部音效。
- 开关：`乐`、`效`分别控制并保存在 `localStorage` 的 `wuziqi:audio:v1`；设置弹窗也提供同样开关。
- 根目录 WAV 源文件未提交，只提交压缩后的 MP3。

## 开发

```bash
cd wuziqi
pnpm install
pnpm dev                 # http://localhost:1470
pnpm tauri dev           # 桌面开发窗口
```

```bash
pnpm test                # 62 项
pnpm bench:engine        # Rapfi Node 基准
pnpm package:engine      # 从 source/ 重新生成 classical 运行时
pnpm e2e                 # 浏览器 E2E（需要 Chrome CDP 与静态预览）
```

网页构建与桌面构建：

```bash
pnpm build:web           # base=/wuziqi/，用于部署
pnpm build               # base=/，供 Tauri 嵌入
pnpm tauri build --bundles deb
```

注意：`build:web` 和 Tauri 构建不要同时运行，它们都会写 `dist/`；桌面构建要先按 `pnpm build`（`base=/`）生成资源。Tauri 配置在 `src-tauri/tauri.conf.json`（产品名 `wuziqi`、标识 `com.david.wuziqi`、窗口标题“五子棋 · 晴窗闲弈”、最小 960×680）。

## 测试

### 单元测试

```bash
pnpm test
```

8 个测试文件、62 项通过：

- `tests/rules.test.ts`：空盘、落子/轮次、非法落子、横竖斜五连、长连判胜、4×4 满盘和棋、悔棋、认输、`findWinningLine`。
- `tests/session.test.ts`：本地/人机悔棋、电脑思考中撤回一手、结束不可悔棋、`humanTurn`。
- `tests/board.test.ts`：15 路 viewBox、最近交叉点命中与容差、星位、A–O/15–1 坐标、Rapfi 零基坐标互转、组件手数/金线/数据属性。
- `tests/ai.test.ts`：空盘 `BEGIN`、有棋谱 `BOARD` 相对颜色、三档命令、输出解析/ERROR、难度默认、本地简化 AI 成五/堵五/优先级/合法性。
- `tests/engine-assets.test.ts`：运行时与源码 SHA-256、classical-only 预载、无 40MB NNUE、许可证/源码/打包脚本、Worker 为 classic 且用 `importScripts`、`SOURCE.md` 记录。
- `tests/audio-settings.test.ts` / `tests/audio-assets.test.ts`：`wuziqi:audio:v1`、默认值/损坏回退、MP3 体积/哈希、无 WAV、Web Audio 合成与 Tauri Blob 兜底、图标资源。
- `tests/mobile-layout.test.ts`：九个视口媒体查询、SVG 棋盘、棋盘上方无状态栏与右侧常显思考/进度区域、电脑应手最小间隔 800ms、触摸目标、古风视觉、三档/双人/Rapfi/降级、弹窗、大厅/Tauri、`/wuziqi/` 子路径、E2E 不抖动断言。

### 浏览器 E2E

`scripts/e2e-cdp.mjs` 使用 Chrome DevTools Protocol，真实点击大厅卡片、棋盘、按钮和触摸事件，覆盖：

- 大厅入口：六张卡片、五子棋链接“开始游戏”、meta description；
- 九个视口：棋盘不越界/不重叠、操作按钮在首屏、两组顶栏选择器、棋子坐标标签 60 个；
- 设置弹窗（320×568）；
- 人机模式：Rapfi 首手（含加载）、三档难度切换与说明更新、点已有棋子提示、悔棋、新局确认/取消、音乐/音效开关；
- 本地双人：黑方五连、结果弹窗、5 枚胜利棋子与 [108..112] 位置、手数 [1,3,5,7,9]、金线、末手、结束禁悔、查看棋盘、新局、单手悔棋；
- 人机认输、结果印章/胜方、再来一局保留模式与难度；
- 360×640 触摸落子不滚屏；
- 拦截 wasm 保持“加载中”：进度条、取消、暂停、让电脑继续、Rapfi 恢复；并在落子前/思考中/取消后/恢复应手后/再思考时测量棋盘 top；
- 拦截 wasm 并失败：本地简化 AI 降级、提示、棋子数；
- 高手首手与入门应手（三档设置切换后仍使用 Rapfi），并断言人类落子后电脑应手间隔 ≥800ms；
- 音乐/音效跨刷新持久化。

本地预览与运行：

```bash
# 把大厅 index、assets 与 wuziqi/ 放在同一静态根
python3 -m http.server 8091 --bind 127.0.0.1 --directory /tmp/wuziqi-preview
google-chrome --headless=new --remote-debugging-port=9222 \
  --user-data-dir=/tmp/chrome-wuziqi --no-sandbox --mute-audio about:blank
BASE_URL=http://127.0.0.1:8091/ node scripts/e2e-cdp.mjs
```

`SCREENSHOT_DIR=/path` 可保存截图。E2E 在引擎故障用例中会预期 2 条网络/控制台错误（被拦截的 wasm 请求），其他 console error/404 都会失败。

### 实测记录

- 单元测试：62 项通过（新增电脑应手最小间隔 800ms 的静态回归）。
- 浏览器 E2E（本地与线上）全部通过；2027-01-01 本次界面改动与 800ms 最小应手间隔后复跑：本地首次 Rapfi 应手（含加载）约 868ms、高手首手约 928ms、热身后入门约 840ms；线上（测试机到服务器链路）本次复跑首次应手约 14.1s、高手首手约 7.5s、热身后入门约 840ms（前次线上约 9.5s／9.8s／104ms，链路波动）；预期引擎故障错误 2 条。线上部署后用无头浏览器核对 DOM：信息栏只显示“难度 普通”，棋盘上方无状态栏/进度条，右侧 `.wuziqi-thinking` 与进度轨道常显。
- 锁定回归：棋盘 top 在落子前、加载/思考中、取消后、恢复应手后、热身后再思考时五处一致（差值 ≤1px）；棋盘上方状态栏已移除，右侧区域常显。
- Node 基准：`pnpm bench:engine`，wasm 1,263,368 + js 38,568 + data 63,884 = 1,365,820 字节；加载/初始化 70.2ms；三档中位 2.7 / 25.5 / 770.5ms（上限 80/250/800ms）；进程 RSS 138.1MB。
- 引擎源码与许可证：Rapfi 0.44.01（提交 `1387d113…`）GPL-3.0-or-later；brianhliou/rapfi-wasm `v0.1.0` 的 WASM 与 Emscripten 6.0.13 构建；classical 权重/配置 CC0；Emscripten MIT/UIUC；源码归档 866,825 字节随包。

## 网页部署

当前上线地址：<http://49.232.32.237:9091/wuziqi/>（大厅 <http://49.232.32.237:9091/>）。

部署要点：

- `pnpm build:web` 生成 `base=/wuziqi/` 的 `dist/`；整目录上传到 `/var/www/chgames/wuziqi`，保留 `wuziqi-prev` 备份。
- 大厅 `index.html`：五子棋卡片从占位 `<div>` 改为 `<a class="game-card" href="wuziqi/">`，按钮“开始游戏”，meta description 改为六个游戏均已开放；旧页面存为带时间戳的 `index.html.prev-*`。
- Nginx（`/etc/nginx/sites-available/doudizhu`，root `/var/www/chgames`，端口 9091）新增：
  ```nginx
  location = /wuziqi { return 301 /wuziqi/; }
  ```
- 静态缓存正则已包含 `.data`（Weiqi 上线时新增）与 `.wasm`/`.js`/`.mp3`；服务器 `mime.types` 本身含 `application/wasm`，`.js`/`.mp3` 类型已由现有正则与既有 MIME 提供。上线后用 `curl -I` 验证 `/wuziqi/` 200、`/wuziqi` 301、`.wasm` 为 `application/wasm`、`.data`/`.js`/`.mp3` 为可接受类型，并确认大厅、围棋及其他游戏仍为 200。
- 本地部署脚本 `.cache/wuziqi-deploy.sh`（未提交）负责构建网页、打包上传、备份旧大厅并替换 `wuziqi`；Nginx 由单独的 `wuziqi-nginx.py` 插入 `location = /wuziqi`，再 `nginx -t`/`systemctl reload nginx`；上线后用 `curl` 验证。
- 2027-01-01 本次上线：网页构建 `dist/assets/index-BT1877Wf.js`（260.45KB）与 `index-BYwjR423.css`（16.91KB）已上传；`wuziqi` 3.6MB；大厅旧页备份 `index.html.prev-20270101-175614`；Nginx 备份 `doudizhu.bak-20270101-175621`；首次部署同时生成 `wuziqi-prev`（与新版相同，便于回滚）。线上 `curl` 确认 `/`、`/doudizhu/`、`/xiangqi/`、`/mahjong/`、`/dafuweng/`、`/weiqi/`、`/wuziqi/` 全部 200，`/weiqi`、`/wuziqi` 均 301；`.wasm` 为 `application/wasm`、`.data` 为 `application/octet-stream`、`.js` 为 JavaScript、`.mp3` 为 `audio/mpeg`。上传后大厅/围棋/五子棋索引与 wasm 的 SHA-256 均与本地一致。
- 2027-01-01 23:09（界面与 800ms 调整后）再次部署：最新网页资产为 `dist/assets/index-q8QHFPGm.js`（259.17KB）与 `index-WUzZvUyV.css`（17.02KB），大厅 index 备份为 `index.html.prev-20270101-230949`；线上 `/`、`/weiqi/`、`/wuziqi/` 均为 200，`/weiqi`、`/wuziqi` 均为 301，大厅/围棋/五子棋索引 SHA-256 与本地一致，无头浏览器线上 DOM 检查通过。

## 桌面端

- Tauri 2 + WebKitGTK；使用同一份 `dist`（`base=/`）嵌入，产品名 `wuziqi`、窗口标题“五子棋 · 晴窗闲弈”、最小 960×680（`src-tauri/tauri.conf.json`）。
- 构建：`pnpm tauri build --bundles deb` 生成 `wuziqi_0.1.0_amd64.deb`（约 4.3MB）；解包后安装到 `~/.local/opt/wuziqi`：`bin/wuziqi`（约 6.8MB）、`bin/wuziqi-launch`、`lib/wuziqi/gstreamer-1.0/libgsttauriasset.so`；桌面入口 `~/.local/share/applications/wuziqi.desktop`，图标在 `~/.local/share/icons/hicolor/{256x256,512x512}/apps/wuziqi.png`。
- 实测（2027-01-01）：本次界面改动与 800ms 最小间隔后重新构建安装（`wuziqi_0.1.0_amd64.deb`，4.22MB；二进制内嵌 `/assets/index-CWVMmv7O.js`）。通过 `gtk-launch wuziqi` 启动窗口，在 2480×1680（2x X11）窗口中点击天元 H8，默认普通档 Rapfi 成功加载并以白方 G9 应手；新界面信息栏只显示难度“普通”，棋盘上方无状态栏，右侧常显“电脑思考中…”/“轮到你落子”和进度轨道，没有降级提示；PulseAudio 中出现 `wuziqi`/WebKitWebProcess 的 Playback Stream。另在 Xvfb 虚拟显示器上对最新构建复测 800ms 最小间隔：点击 D12 后约 0.9s 的截图仍没有新的电脑应手，约 1.2s 才出现电脑应手 I9。
- 桌面构建会重新跑 `pnpm build`（`base=/`），不能与 `build:web` 并发；最新构建的二进制内嵌 `/assets/index-CWVMmv7O.js` 与 `/engine/rapfi/rapfi-worker.js`，已确认是桌面 base。取消/降级路径由浏览器 E2E 覆盖，Tauri 端验证了引擎加载、应手、音频、窗口与 800ms 最小应手间隔。

## 已知限制

- 只实现 **无禁手（Freestyle）** 15 路玩法；不判断三三、四四、长连禁手，也没有 Renju/Standard/Swap2 选项。Rapfi 本身支持 `INFO RULE 4`，未来可以在规则层补齐禁手判断后开启。
- 只有 15×15 盘面；没有在线对战、排行榜、账户、存档/棋谱导出（PGN/SGF）或悔棋棋谱浏览。
- 电脑棋手是 classical 评估，不是 Rapfi 的 NNUE；高手档 800ms 上限优先保证响应。若以后需要“挑战模式”，可把 NNUE 数据作为可选增量下载。
- 没有在真实低端手机/微信 WebView 上做设备级性能测量；E2E 在桌面 Chrome 完成，Tauri 在 WebKitGTK 完成。单线程/无 SAB/无 WebGPU 的设计让老设备也能运行，但首次加载仍取决于网络。
- 背景音乐受浏览器自动播放策略影响，必须首次用户手势后才开始；根目录 WAV 源文件不提交。
- Rapfi/Worker 为 GPL-3.0-or-later；分发时必须保留引擎源码归档、许可证与构建素材。详见 `public/engine/SOURCE.md`。
- 本地简化 AI 只负责在引擎失败时保证可下、会成五/堵五；它不是与 Rapfi 同级的棋力。

## 第三方组件与许可证

- **Rapfi 0.44.01**：GPL-3.0-or-later，<https://github.com/dotb1ue/rapfi>，提交 `1387d11312190ec66665d361ff07a7c70221b78a`；源码归档、GPL 正文在 `public/engine/rapfi/`。
- **brianhliou/rapfi-wasm v0.1.0**：GPL-3.0-or-later 的 WASM 构建包装（Emscripten 6.0.13、原生 CMake Emscripten 目标），构建脚本与说明随包；WASM 二进制未改，仅修改 Emscripten 预载元数据并生成 classical-only data。
- **Rapfi Networks**：classical 权重 `model260809.bin` 与配置为 CC0-1.0，见 `public/engine/rapfi/LICENSE.networks`。
- **Emscripten 运行时**：MIT/UIUC，见 `public/engine/rapfi/LICENSE.emscripten`。
- **React 19 / Vite 8 / Tauri 2 / TypeScript / Vitest**：各自 MIT 或 Apache-2.0 许可；仅作为普通前端框架与构建工具使用。
- **背景音乐《晴窗闲弈》** 与大厅五子棋卡片插画为项目自有素材；图标由 `scripts/generate-icon.py` 生成，源文件 `game_lobby/assets/wuziqi.webp`。
