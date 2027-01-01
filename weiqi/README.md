# 围棋 · 松间弈

Tauri 2 + React 19 + TypeScript + Vite 的围棋单机版。网页版部署在 `/weiqi/`，桌面版直接进入棋局；规则核心、界面、引擎和音频互相分离，可以单独测试。

![桌面版对局（高手 KataGo）](docs/screenshot-desktop.png)

![桌面 Tauri 窗口（高手 KataGo）](docs/screenshot-tauri.png)

![手机竖屏](docs/screenshot-mobile.png)

![手机横屏](docs/screenshot-landscape.png)

## 功能

- 默认 19 路棋盘，同时支持 13 路、9 路快速棋；SVG 等比缩放，19 路在 320px 宽手机上也能按最近交叉点落子。
- 中国规则数子法，贴目 7.5 目；完整处理提子、禁着/自杀、劫争与位置超级劫（全局同形）、停一手、双方停一手终局、数目、认输、悔棋、新局和落子合法性。
- 三档电脑难度：入门（GNU Go 1 级）、普通（GNU Go 5 级）、高手（KataGo b10c128 int8，8 次模拟）。高手加载失败自动降级 GNU Go 10 级，再失败降级本地简化 AI。
- 本地双人模式；人机模式玩家执黑，悔棋会同时撤回电脑上一手；电脑思考时可取消，取消后可让电脑继续。
- 上一手标记、双方提子数、手数、贴目、提子动画、死子标记和地域半透明标记；思考状态、取消/继续按钮与加载进度只放在右侧常显面板，棋盘上方不再渲染状态栏与进度条。
- 电脑落子与人类落子至少间隔 800ms（引擎加载/思考与等待并行），避免应手过快看不清；等待期间仍可取消思考。
- 结果弹窗、确认弹窗、设置/规则弹窗；暂停/继续、新局确认和 9/13/19 路快捷切换。
- 背景音乐《松间弈》（60 秒循环，128kbps MP3）与 Web Audio 合成的落子、提子、停一手、终局音效；两个开关分别保存。
- 古风视觉：宣纸面板、木纹棋盘、朱砂印「弈」、水墨松山背景，中文字体使用本机楷/宋/衬线回退，不加载外网字体。
- 响应式：100dvh、viewport-fit=cover、safe-area inset，覆盖 320×568、360×640、390×844、568×320、667×375、844×390、768×1024、1024×768、1280×800 九个视口；矮横屏棋盘占满高度，信息/按钮放右侧可滚动。

## 规则细节

规则核心在 `src/core/`，不依赖 React、DOM 或引擎：

- **棋盘与坐标**：9/13/19 路；列字母 A–T 跳过 I，行号从下往上；内部顶点按行优先编号。
- **提子**：落子后移除所有无气的对方棋组；提子数按“某方提掉对方子的总数”统计。
- **禁着**：落子后自身棋组无气且没有提子 → 非法（自杀）；已有棋子的点非法。
- **劫争/超级劫**：记录所有出现过的盘面（只记落子后的盘面，停一手不新增），落子后的盘面与任意历史盘面相同即非法（位置超级劫）。这同时覆盖普通劫与更长的循环。
- **停一手**：停一手后轮到对方；连续两次停一手进入数目阶段。落子会清零连续停手计数。
- **数目**：中国规则数子法。活子与只被该方活子围住的空点都计入该方；双方都接触的空域是公共气，不计。白方加贴目 7.5 目，因此不会出现 0.5 目平局。
- **死子**：进入数目阶段后，点击棋盘上的任一方棋子组可整组标记/取消死子；确认后先移除死子再数子。界面不代替双方做死子协议，AI 模式由玩家确认数目。
- **终局**：确认数目或认输后结束；结束后不再落子，弹窗可查看棋盘或再来一局。
- **悔棋**：本地双人撤回一手；人机模式在玩家回合撤回“电脑应手 + 玩家上一手”，电脑思考中只撤回玩家刚落的一手；数目阶段撤回停手并回到玩家落子前。

## 电脑棋手与引擎调研

调研要求是：完全离线、无后端、移动浏览器/微信 WebView 与 Tauri 桌面都能运行、包体和单步延迟可接受、许可证明确。最终**没有只看项目简介**，而是实际编译/跑通候选，记录版本、许可证、资源大小和延迟。

### 候选对比（2027-01 实测）

| 候选 | 许可证（核对来源） | WASM/浏览器形态 | 离线资源 | 单步实测 | 结论 |
| --- | --- | --- | ---: | --- | --- |
| **GNU Go 3.8.1**（abbychau/GNUgo，提交 `797fac42…`） | GPL-3.0-or-later | 单线程 WASM，普通 Web Worker；无 SAB/COOP/COEP | WASM 3.61MB + JS 61KB | 19 路 genmove 约 17–27ms（Node，level 1/5/10）；浏览器首次应手约 205ms（含引擎加载） | **入门/普通**，也是引擎失败后的第一降级 |
| **Pachi 12.90**（pasky/pachi，提交 `617986f4…`） | GPLv2；随包 PCG32 RNG 为 Apache-2.0，存在 GPLv2-only 与 Apache-2.0 的组合授权风险 | 上游/官方构建用 pthread + SAB + COOP/COEP；我们另做了 7 文件单线程补丁 | pachi.mjs 75KB + wasm 419KB + data 1.10MB，约 1.6MB | 19 路 1500 playouts 冷启动约 0.95s、后续约 0.53s；9 路约 0.38s（Node） | 授权和延迟代价不划算，未打包 |
| **KataGo b10c128 int8**（web-go + ONNX Runtime Web，模型 sha `e49fe819…`） | web-go/ORT/KataGo MIT；模型卡 MIT，官方权重为 KataGo Neural Network License | ONNX Runtime Web **WASM CPU 单线程**；`preferWebGpu: false`，无 SAB/COOP/COEP | ORT 14.95MB + 模型 3.34MB + core/worker 约 78KB，约 18.4MB | 冷加载约 0.78s（独立基准）；19 路 8 次模拟约 0.53s/手；本项目 E2E（含 800ms 最小应手间隔）首手约 1.17s、热第二手约 825ms | **高手**；只在选择高手时按需加载，不占首屏 |
| KataGo b12c192 int8（测试过，未采用） | 同上 | 同上 | 模型 6.38MB，离线约 21.5MB | 19 路 8 次模拟约 1.08s，64 次约 9.2s | 棋力更高但包体/延迟翻倍，未采用 |
| Fuego 1.1（2017） | LGPL-3.0-or-later | 没有维护中的浏览器/WASM 构建 | 原生约 1MB | 不适用 | 不适合纯静态网页/移动 WebView |
| Leela Zero 0.17（2019） | GPLv3 | 没有维护中的 WASM 构建；需 OpenCL | 最终网络约 93MB gz | 不适用 | 模型和 GPU 要求不适合离线移动网页 |

补充：`ghost-go/katago-js` 仍停在 2024 年的 TensorFlow.js 版本，未采用；`ferryzhou/web-go` 的 ONNX 路线更接近当前目标。Pachi 的 threaded 构建在 Node 中实测会起 16 个搜索线程（尽管构建参数写 4），所以不满足“微信 WebView 不依赖 SAB/多线程”的要求；我们的单线程补丁构建可以运行，但需要额外 2MB WASM 栈并替换/审计 GPLv2 与 Apache-2.0 组件的组合。

### 最终选型

- **入门/普通**：GNU Go 3.8.1。3.6MB、单线程、无 SAB、单步几十毫秒，适合低端手机默认档；许可证 GPLv3+，源码归档随包附带。
- **高手**：KataGo b10c128 int8 + ORT WASM-only。模型只有 3.34MB（INT8），但运行时约 18.4MB；因此**不放进首屏**，只在用户选择高手并需要电脑应手时按工作线程加载，期间显示模型下载/初始化进度。
- **降级链**：KataGo 加载/搜索/合法性校验失败 → GNU Go 10 级；GNU Go 也失败 → 内置简化 AI。界面会显示降级原因。
- **规则层最终校验**：GNU Go 返回 GTP 着法、KataGo 返回 action，应用都用 `parseGtpMove` / `parseKataGoAction` 解析，再由 `isLegalMove` / `simulateMove` 校验。引擎不能绕过我们的超级劫、禁着、棋盘边界规则。
- **引擎状态重置**：GNU Go 每次请求发送 `boardsize/clear_board/komi/level/play…` 重建盘面；KataGo 每次从当前规则层棋谱重放 `GoBoard` 再搜索。悔棋、重开、取消思考、切换难度都会终止当前 Worker/搜索并重建。
- **共享内存/多线程**：两个引擎都运行在普通 Web Worker 的单线程 WASM 中；不要求 COOP/COEP、SharedArrayBuffer 或 WebGPU。KataGo 的 ORT 明确设置 `numThreads=1`、`proxy=false`。

### 引擎资源与许可证

所有第三方来源、提交、SHA-256、构建参数和许可证在 [`public/engine/SOURCE.md`](public/engine/SOURCE.md) 与对应引擎目录中：

- GNU Go：`public/engine/gnugo/`，GPL-3.0-or-later，包含 `LICENSE` 与 `gnugo-3.8.1-source.tar.gz` 对应源码；
- KataGo/ORT/web-go：`public/engine/katago/`，包含模型卡、ORT/web-go/KataGo 许可证与 KataGo Neural Network License 文本；
- 没有把未经核验的第三方二进制直接塞进包：所有文件记录 SHA-256，来源 URL、版本/提交和构建参数均可复查。

## 界面与移动端

- 棋盘是单个 SVG，`viewBox` 随 9/13/19 路变化，CSS 等比缩放；棋子用 SVG 径向渐变和投影，不依赖 canvas 固定像素。
- 落点按最近交叉点取整，容差为 0.78 格；点击坐标/边框外或太远的点不落子。触摸和鼠标使用同一套映射。
- 19×19 在 320px 宽时棋子会变小，但落子目标是最近交叉点，操作按钮保持 44px 高；9/13 路是快速棋选项。
- 竖屏：顶栏 → 棋盘 → 操作按钮 → 状态/信息（操作按钮在 320×568 的首屏内）；横屏（高度≤560px）：棋盘占满高度，标题、选择器、操作按钮放在右侧可滚动栏。
- 全部使用 100dvh 和 safe-area inset；不需要 hover；不使用 `backdrop-filter`、全屏模糊或无限循环动画；提子/落子动画均为有限时长。
- 顶栏包含标题、棋盘大小/难度/模式选择、音乐/音效、新局、设置、返回大厅（网页端）；Tauri 端隐藏返回大厅。

## 音频

- 背景音乐来自工作区根目录 `/home/david/games/松间弈.wav`（60 秒、44.1kHz、约 11MB）。正式资源是 `public/audio/bgm.mp3`（128kbps、960,932 字节、约 939KB，循环播放）；原始 WAV 不提交，也不参与构建。
- 网页端直接流式播放；Tauri/WebKitGTK 先用 fetch 取回音频再转 Blob URL，避免自定义协议媒体管线读不到音频。
- 遵守浏览器自动播放策略：首次 `pointerdown`/`keydown`/`touchstart` 后才开始播放。顶栏「乐」「效」两个开关互不影响，状态保存在 `weiqi:audio:v1`。
- 落子、提子、停一手、终局用 Web Audio 现场合成木质/石子声，不引用来源不明的外部音效文件。

## 目录

```text
weiqi/
├── src/
│   ├── core/      规则核心：棋盘、坐标、对局状态、计分、按模式悔棋
│   ├── ai/        GNU Go/KataGo Worker 客户端、难度、简化 AI、引擎协议
│   ├── audio/     背景音乐、Web Audio 合成音效、声音设置
│   ├── ui/        SVG 棋盘、水墨背景
│   ├── App.tsx    对局流程、弹窗、引擎状态与多端布局
│   └── styles.css
├── public/
│   ├── engine/    SOURCE.md、GNU Go、KataGo/ORT/模型与许可证/源码
│   └── audio/     bgm.mp3
├── scripts/       图标生成、E2E、GNU Go 基准
├── tests/         规则、坐标、棋盘命中、引擎协议、音频、资源、布局静态回归
├── src-tauri/     Tauri 2 配置、Rust 入口、桌面图标
└── README.md
```

## 开发与构建

```bash
cd weiqi
pnpm install
pnpm dev                 # http://localhost:1460
pnpm tauri dev           # 桌面开发窗口
```

- 网页构建：`pnpm build:web`（`tsc && vite build --base=/weiqi/`），产物在 `dist/`。
- 桌面构建：`pnpm build`（base=/）后再 `pnpm tauri build --bundles deb`；Tauri 的 `beforeBuildCommand` 使用 `pnpm build`，**不要把 `build:web` 的结果用于桌面端**。
- 桌面产品名 `weiqi`，标识 `com.david.weiqi`，窗口 1240×860、最小 960×680；开发端口 1460（HMR 1461）。`vite.config.ts` 与 `src-tauri/tauri.conf.json` 的 `devUrl` 一致。
- 图标源在 `docs/icon-source.png`，由 `python3 scripts/generate-icon.py` 从大厅围棋插画生成，再执行 `pnpm tauri icon docs/icon-source.png` 生成 Tauri 图标（删除额外的 `src-tauri/icons/android`、`ios`，本项目只发布桌面和网页）。

## 测试

### 单元测试

```bash
cd weiqi
pnpm test                 # 69 项
pnpm bench:engine         # GNU Go 本机基准
```

覆盖：

- 提子、禁着/自杀、劫/位置超级劫、停一手、连续停一手、数目、死子、贴目、认输、悔棋、9/13/19 路、坐标；
- 棋盘命中：最近交叉点、容差、边缘、等比 viewBox；
- 按模式悔棋、人机/双人回合判断；
- GNU Go GTP 响应、盘面重建、KataGo action 转换、本地简化 AI 的合法性；
- 音频设置持久化、BGM 资源、Tauri Blob 代码路径、引擎资源 SHA/许可证/源码、Worker 无 SAB、AI 结果再校验；
- 移动/桌面布局静态回归（100dvh、安全区、断点、无横向溢出、无 hover 依赖、触控尺寸、无毛玻璃/无限动画）。

### 浏览器端到端

需要一个开启远程调试的 Chrome，以及同时包含大厅和围棋构建的本地静态服务器（`game_lobby/index.html`、`game_lobby/assets/` 和 `weiqi/`）：

```bash
# 终端 A
google-chrome --headless=new --remote-debugging-port=9222 \
  --user-data-dir=/tmp/chrome-weiqi --no-sandbox --mute-audio about:blank &

# 终端 B
mkdir -p /tmp/weiqi-preview/weiqi
cp -r game_lobby/index.html game_lobby/assets /tmp/weiqi-preview/
cd weiqi && pnpm build:web
cp -r dist/. /tmp/weiqi-preview/weiqi/
(cd /tmp/weiqi-preview && python3 -m http.server 8091)

# 终端 C
cd weiqi
BASE_URL=http://127.0.0.1:8091/ node scripts/e2e-cdp.mjs
```

脚本会真实点击大厅「围棋」卡片，验证 9 个视口、设置弹窗、GNU Go/KataGo 应手、规则拒绝、悔棋、新局确认、提子动画、数目/结果/认输、触摸落子、引擎加载进度、取消/恢复、GNU Go 失败降级、KataGo 失败降级、人类落子后电脑应手至少间隔 800ms、音乐/音效开关和跨刷新持久化；有 console error、404 或断言失败即非零退出。`SCREENSHOT_DIR=/path` 可保存截图。

### 实测记录

- 单元测试：69 项通过（新增棋盘上方无状态栏、右侧思考/进度区域常显、电脑应手最小间隔 800ms 的静态回归）。
- 浏览器 E2E：本地全流程通过（2027-01-01 本次界面改动与 800ms 最小应手间隔后复跑）；首次 GNU Go 应手约 856ms，KataGo 高手首手约 1.17s、第二手约 825ms，恢复思考后也应手；E2E 断言这些应手都不早于人类落子后约 800ms；控制台无错误/404（引擎降级用例中预期的一次 WASM/模型请求失败除外）。本次网页部署后用无头浏览器核对线上 DOM：信息栏只显示“难度 普通”，棋盘上方无状态栏/进度条，右侧 `.weiqi-thinking` 与进度轨道常显。
- 棋盘稳定性回归：E2E 在点击落子前、引擎加载/电脑思考中、取消思考后、恢复思考并应手后分别测量 `.weiqi-board` 的顶部坐标，其差值不超过 1px；棋盘上方状态栏已移除，思考/进度区域常驻右侧且不参与棋盘布局。
- GNU Go：19 路 genmove 中位约 17–27ms（Node，level 1/5/10）；浏览器首次人机应手约 205ms（含引擎加载）。
- KataGo：E2E 首手约 1.17s（含 ORT+模型首次加载与 800ms 最小应手间隔），模型热加载后的第二手约 825ms；独立基准（web-go）b10c128 int8 8 sims 中位约 0.53s。
- 资源：首页不请求引擎；GNU Go 约 3.6MB，KataGo 约 18.4MB，模型 3.34MB。
- 线上首次按需加载受本次测试机到服务器链路影响，GNU Go 约 13.3s、KataGo 约 56s；模型热后的第二手约 0.68s。这验证了慢网下必须显示加载进度并允许取消；热身后的搜索延迟与本地接近，实际用户网络通常好于本次测试链路。
- Tauri 桌面：安装到 `~/.local/opt/weiqi`，通过 `~/.local/share/applications/weiqi.desktop` / `gtk-launch weiqi` 实际启动。2027-01-01 本次界面改动后重新构建安装，并在加入 800ms 最小应手间隔后再次构建（`weiqi_0.1.0_amd64.deb`，12.11MB；最新二进制内嵌桌面 base `/assets/index-D5WotuvN.js`）。实测：默认普通档 GNU Go 正常应手；切换到高手后落子 K16，右侧常显面板显示“正在加载 KataGo 引擎…”与“取消思考”、进度条，KataGo 正常应手 D14，应手后右侧仍显示“轮到你落子”和空进度轨道；信息栏仅显示“难度 高手”，棋盘上方不再渲染状态栏/进度条。落子前、加载/思考中、应手后棋盘木质区域顶部均为 270 设备像素（网格顶线 y=314），未发生位移。另在 Xvfb 虚拟显示器上对最新构建复测 800ms 最小间隔：点击 D16 后约 0.8–0.9s 的截图仍只有玩家棋子，约 1.0–1.2s 才出现电脑应手 Q16。PulseAudio 中观察到 weiqi 的播放流，窗口渲染与 2x X11 缩放正常。窗口最小 960×680 已在 `tauri.conf.json` 设置。

## 网页部署

`pnpm build:web` 的 `dist/` 是纯静态文件，整体放到 `/var/www/chgames/weiqi/`。大厅使用 `game_lobby/index.html`（围棋卡片链接到 `weiqi/`）。服务器 Nginx 监听 9091、`root /var/www/chgames;`，站点配置文件仍为 `/etc/nginx/sites-available/doudizhu`（enabled 软链），不要改 root 或文件名。需要：

```nginx
location = /weiqi { return 301 /weiqi/; }

# ONNX Runtime / Web Worker 的 .mjs ES 模块必须返回 JavaScript MIME；
# 当前服务器的 mime.types 只有 js，没有 mjs。
location ~* \.mjs$ {
    types { application/javascript mjs; }
    expires 7d;
    add_header Cache-Control "public";
    try_files $uri =404;
}
```

并确保 `.wasm` 返回 `application/wasm`、`.mp3` 返回音频类型、`.mjs` 返回 JavaScript 类型（否则 KataGo 的 ORT ES 模块会加载失败）；静态缓存正则应包含 wasm/mp3，以及本项目的 `.onnx` 和 `.data`：

```nginx
location ~* \.(?:js|css|png|jpe?g|svg|ico|webp|wasm|mp3|onnx|data)$ {
    expires 7d;
    add_header Cache-Control "public";
    try_files $uri =404;
}
```

部署流程：整目录原子替换 `weiqi/`，保留 `weiqi-prev` 备份，更新大厅 `index.html`，执行 `nginx -t && systemctl reload nginx`，并用 `curl -I` 验证 `/weiqi/engine/gnugo/gnugo-core.wasm`、`/weiqi/engine/katago/ort/ort-wasm-simd-threaded.wasm` 的 `Content-Type`、`/weiqi` 的 301，以及 `/`、`/doudizhu/`、`/xiangqi/`、`/mahjong/`、`/dafuweng/`、`/weiqi/` 的状态。不要动其他游戏目录。

当前线上地址：<http://49.232.32.237:9091/>（大厅）与 <http://49.232.32.237:9091/weiqi/>（围棋）。服务器原有静态缓存正则已包含 wasm/mp3，本次新增了 `/weiqi` 的 301、`.mjs` 专用 MIME location 和 onnx/data 缓存；已用 `curl -I` 确认 `.wasm` 返回 `application/wasm`、`.mjs` 返回 `application/javascript`、`.mp3` 返回 `audio/mpeg`，`/`、`/doudizhu/`、`/xiangqi/`、`/mahjong/`、`/dafuweng/`、`/weiqi/` 均为 200。大厅旧页面与 Nginx 旧配置都以带时间戳的备份保留，首次上线还生成 `/var/www/chgames/weiqi-prev` 供回滚。

## 桌面安装

```bash
cd weiqi
nice -n 19 env CARGO_BUILD_JOBS=2 pnpm tauri build --bundles deb
mkdir -p /tmp/weiqi-deb
dpkg-deb -x src-tauri/target/release/bundle/deb/*.deb /tmp/weiqi-deb
mkdir -p ~/.local/opt/weiqi/bin ~/.local/opt/weiqi/lib
cp /tmp/weiqi-deb/usr/bin/weiqi ~/.local/opt/weiqi/bin/weiqi
cp -r /tmp/weiqi-deb/usr/lib/weiqi ~/.local/opt/weiqi/lib/weiqi
```

启动脚本（X11/XWayland 后端，保留 WebKit 合成）：

```sh
#!/bin/sh
export GDK_BACKEND=x11
unset WEBKIT_DISABLE_COMPOSITING_MODE
exec /home/david/.local/opt/weiqi/bin/weiqi "$@"
```

保存为 `~/.local/opt/weiqi/bin/weiqi-launch` 并设置可执行权限，创建 `~/.local/share/applications/weiqi.desktop`，`Exec` 指向启动脚本，`Icon=weiqi`；图标安装到 `~/.local/share/icons/hicolor/{256x256,512x512}/apps/weiqi.png`。桌面版窗口最小 960×680，侧栏可滚动，19 路棋盘加侧栏不会重叠。

## 已知限制

- 没有 SGF 导入/导出、未完成对局保存/续玩、计时器、让子、联网对战；这些是后续选项。当前关闭/刷新页面会重新开始。
- 数目阶段的死子需要玩家点击棋组标记；AI 模式由玩家确认，不做双方自动死子协议。采用中国规则数子法，不实现日本数目法与双活裁定细节。
- 高手档首次加载约 18.4MB（模型 3.34MB + ORT 14.95MB），低端手机可能明显慢于桌面；加载期间显示进度，可取消，失败会降级 GNU Go 10 级，再失败降级简化 AI。
- KataGo 的 ONNX 模型是第三方对官方 `kata1-b10c128` 的转换；模型卡和官方神经网络许可均已随包提供，但未由 Lightvector 官方直接发布该 ONNX 文件。若需绝对官方权重，可换用官方网络并重新转换。
- 未在真实微信 WebView/低端手机上做设备级性能测量；本项目按单线程、无 SAB、无 WebGPU 设计，E2E 在桌面 Chrome 完成。模块 Worker 需要较新的 WebView。
- Pachi 没有打包：单线程 WASM 构建可跑，但其 GPLv2-only 与随包 Apache-2.0 RNG 的授权组合和相对更高的延迟使其不适合作为这个手机优先项目的默认引擎；详细实测见上文和 `public/engine/SOURCE.md`。
- 背景音乐受浏览器自动播放策略影响，必须首次用户手势后才开始。

## 第三方组件与许可证

- GNU Go 3.8.1（abbychau/GNUgo）+ 上游 GNU Go 3.8：GPL-3.0-or-later；见 `public/engine/gnugo/LICENSE` 与源码归档。
- KataGo（lightvector/KataGo）：MIT；网络权重：KataGo Neural Network License；模型卡：MIT。
- ONNX Runtime Web 1.31.1：MIT。
- ferryzhou/web-go：MIT。
- 围棋大厅卡片插画 `game_lobby/assets/weiqi.webp` 是项目自有素材，用于图标源；图标由 `scripts/generate-icon.py` 生成。
