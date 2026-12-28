# 中国象棋 · 单机版

Tauri 2 + React 19 + TypeScript + Vite 的中国象棋单机版。网页版部署在 `/xiangqi/`，桌面版直接进入棋局；规则核心、界面和 AI 互相分离，可以单独测试。

![桌面版对局界面](docs/screenshot-tauri.png)

手机竖屏与横屏：

| 手机竖屏（390×844） | 手机横屏（844×390） |
| --- | --- |
| ![手机竖屏](docs/screenshot-mobile.png) | ![手机横屏](docs/screenshot-landscape.png) |

## 功能

- **完整规则**：车、马、炮、相/象、仕/士、帅/将、兵/卒的走法；九宫、河界、蹩马腿、塞象眼、炮架、将帅照面、不可送将、将军、将死、困毙。
- **对局结果**：将死、困毙、三次重复局面、长将判负、连续 60 回合无吃子判和。
- **人机对战**：三档难度（简单 / 普通 / 困难），使用 Web Worker 搜索，思考时棋盘和按钮仍可操作。
- **本地双人**：同一设备上红黑双方轮流走棋。
- **辅助操作**：新局、悔棋、走子提示、合法落点标记、上一步高亮、被将军时的帅/将高亮。
- **棋谱**：使用中文记谱（如「炮二平五」「马8进7」），同一列有多个同种棋子时自动使用前/后区分。
- **响应式棋盘**：SVG 等比缩放，适配桌面、平板、手机竖屏和横屏；支持点击落子、拖动落子、触屏操作、安全区、`100dvh`。
- **桌面端**：Tauri 2 应用，独立产品标识 `com.david.xiangqi`、开发端口 1430、自有图标和桌面入口。

## 规则与判定说明

- 每一步都会检查是否会让己方将/帅被将军、是否造成将帅照面。
- 将/帅不能离开九宫；相/象不能过河；马腿、象眼被占时不能走；炮吃子必须恰好隔一个棋子。
- 兵/卒只能向前，过河后可左右移动，不能后退。
- 三次重复局面默认判和；如果重复循环中只有一方每一步都在将军，则按“长将判负”处理。
- 连续 60 回合（120 个半回合）没有吃子判和；吃子会清零计数。
- 为了让规则核心保持可测试和可预测，暂未实现完整亚洲规则里的“长捉”等复杂裁定；出现三次重复时，除长将外的循环按和棋处理。

## 电脑棋手

AI 实现位于 `src/ai/`，不依赖后端或外部程序：

- 迭代加深的 Alpha-Beta 搜索；
- 静态搜索（quiescence）处理吃子，搜索被将军时必须应将；
- 置换表（Zobrist 双哈希校验）、杀手着法、历史启发、MVV-LVA 着法排序；
- 子力价值 + 位置价值表评估；
- 三档难度：简单（深度 2，并带有一定随机选择）、普通（深度 4）、困难（深度 6），均带时间上限；
- 在 Web Worker 中搜索，重开、悔棋、切换难度时会取消当前搜索；Worker 不可用时自动退回主线程浅层搜索。

当前版本以“单机、离线、零依赖、移动端可快速启动”为目标，棋力是休闲级，不等同于 Pikafish 等专业引擎。

## 开源中国象棋引擎调研

实现前调研了以下开源项目，均未把其代码或二进制打包进本仓库：

| 项目 | 协议 | 语言 / 形态 | 说明 |
| --- | --- | --- | --- |
| [Pikafish](https://github.com/official-pikafish/Pikafish) | GPL-3.0 | C++ / UCI 引擎 | Stockfish 衍生的强引擎，支持 NNUE；棋力最强，但需要引擎二进制和权重文件，GPL 和权重许可、包体大小都不适合直接塞进离线网页 + Tauri 移动端。 |
| [ElephantEye 象眼](https://github.com/xqbase/eleeye) | LGPL-2.1 | C++ / UCCI 引擎 | 经典的开源中国象棋引擎，棋力强；需要编译为原生程序或 WASM，并处理 LGPL 分发要求。 |
| [pikafish-js](https://github.com/Maicarons/pikafish-js) | AGPL-3.0 | TypeScript + WebAssembly | 把 Pikafish 跑在浏览器 Worker 里的 monorepo，可以作为 WASM + Worker 集成参考；AGPL 和 NNUE 下载体积不适合当前目标。 |
| [lhttjdr/xiangqi](https://github.com/lhttjdr/xiangqi) | MIT | TypeScript / Canvas | 带 AI 的 HTML5 中国象棋实现，适合参考界面和搜索思路。 |
| [jschess](https://github.com/syqking/jschess) | MIT | JavaScript | 较早的 JS 中国象棋 AI 实现，可作为轻量规则/AI 参考。 |
| [cchess-zero](https://github.com/chengstone/cchess-zero) | MIT | Python / 深度学习 | AlphaZero 风格的中国象棋项目，适合研究，不是浏览器轻量引擎。 |

结论：本项目自己实现规则核心和搜索引擎，原因是网页和 Tauri 桌面端都需要**离线、小体积、无构建期外部依赖**，而且本项目要自己控制规则判定（困毙、长将、60 回合、重复局面）和移动端交互。开源引擎作为思路和协议调研参考，未复制其代码。

## 代码结构

```
xiangqi/
├── src/
│   ├── core/            规则核心（无 React 依赖）
│   │   ├── types.ts     棋子、棋盘、走法编码
│   │   ├── board.ts     初始局面、FEN、局面 key
│   │   ├── moves.ts     走法生成、攻击检测、合法性过滤
│   │   ├── notation.ts  中文棋谱
│   │   └── game.ts      对局快照、终局判定、重复/长将/60 回合
│   ├── ai/
│   │   ├── evaluate.ts  静态评估
│   │   ├── search.ts    迭代加深 Alpha-Beta + 静态搜索
│   │   ├── zobrist.ts   哈希
│   │   ├── worker.ts    搜索 Worker
│   │   ├── protocol.ts  Worker 消息类型
│   │   └── aiClient.ts  Worker 客户端与主线程兜底
│   ├── ui/Board.tsx     SVG 棋盘、棋子、点击/拖动交互
│   ├── App.tsx          对局状态、AI 回合、提示与悔棋
│   └── styles.css       桌面 / 手机 / 横屏 / 平板样式
├── tests/               规则、棋谱、AI、布局静态回归
├── scripts/
│   ├── e2e-cdp.mjs      Chrome CDP 冒烟测试（九个视口 + 触摸）
│   └── generate-icon.py 生成 docs/icon-source.png 与 Tauri 图标
├── docs/                图标源文件、截图
└── src-tauri/           Tauri 2 配置、图标、Rust 入口
```

## 开发

```bash
cd xiangqi
pnpm install
pnpm dev                # http://localhost:1430，端口不与斗地主的 1420 冲突
pnpm test               # 规则、棋谱、AI、移动布局静态测试
```

网页构建与桌面构建要分开：

```bash
pnpm build:web          # tsc && vite build --base=/xiangqi/，用于 /xiangqi/ 子路径
pnpm build              # tsc && vite build，base=/，用于 Tauri 桌面端
```

不要把 `build:web` 的结果用于 Tauri 桌面端，否则桌面端的资源路径会变成 `/xiangqi/`。

图标源文件在 `docs/icon-source.png`，由 `python3 scripts/generate-icon.py docs/icon-source.png` 生成；需要重新生成各平台图标时，再执行 `pnpm tauri icon docs/icon-source.png`，并删除它额外生成的 `src-tauri/icons/android`、`src-tauri/icons/ios`（本项目只发布桌面和网页）。

桌面开发与打包：

```bash
pnpm tauri dev
nice -n 19 env CARGO_BUILD_JOBS=2 pnpm tauri build --bundles deb
```

Tauri 窗口默认 1200×860，最小 900×720；`src-tauri/tauri.conf.json` 中 `devUrl` 为 `http://localhost:1430`。

## 测试

`pnpm test` 当前包含：

- 初始局面、FEN、perft（1-3 层）与全部棋子的走法测试；
- 蹩马腿、塞象眼、炮架、九宫、过河兵、将帅照面、不可送将；
- 将死、困毙、三次重复、长将判负、60 回合无吃子；
- 中文棋谱和棋谱消歧；
- AI 一步将死、吃无根车、被将军时只能应将、搜索不改棋盘、三档难度合法走法、电脑自对弈整局模拟；
- 移动布局静态回归（竖屏/横屏/平板断点、`100dvh`、安全区、无 `backdrop-filter`、无无限动画、触控目标尺寸等）。

perft 参考值（初始局面）：1 层 44，2 层 1920，3 层 79666；开发时也验证过 4 层 3290240。

浏览器冒烟测试（需要一台开启远程调试的 Chrome，以及一个同时包含大厅和象棋构建的本地静态服务器）：

```bash
# 一个终端：启动 Chrome
google-chrome --headless=new --remote-debugging-port=9222 \
  --user-data-dir=/tmp/chrome-xq --no-sandbox about:blank &

# 另一个终端：准备静态根目录
mkdir -p /tmp/xq-preview/xiangqi
cp -r game_lobby/index.html game_lobby/assets /tmp/xq-preview/
cd xiangqi && pnpm build:web
cp -r dist/. /tmp/xq-preview/xiangqi/
(cd /tmp/xq-preview && python3 -m http.server 8090)

# 第三个终端
cd xiangqi
BASE_URL=http://127.0.0.1:8090/ node scripts/e2e-cdp.mjs
```

脚本会真实点击大厅里的「中国象棋」卡片，验证 320×568、360×640、390×844、568×320、667×375、844×390、768×1024、1024×768、1280×800 九个视口，并测试点击走子、拖动走子、提示、悔棋、电脑应手、360×640 触摸落子和本地双人模式；只要有 console error、404 或布局断言失败就会以非零状态退出。设置 `SCREENSHOT_DIR` 可以保存各视口截图。

## 网页部署

`pnpm build:web` 的 `dist/` 是纯静态文件，放到 `/var/www/chgames/xiangqi/`。大厅根页面使用 `game_lobby/index.html`，中国象棋卡片链接到 `xiangqi/`。Nginx 已有 `root /var/www/chgames;` 时，推荐加上无斜杠的跳转：

```nginx
location = /xiangqi { return 301 /xiangqi/; }
location / { try_files $uri $uri/ =404; }
```

部署时先在服务器上原子替换 `xiangqi/` 目录，再执行 `nginx -t` 和 `systemctl reload nginx`。Vite 构建产物文件名带内容 hash，七天的静态资源缓存不会串版本；如果覆盖旧版本，请整目录替换，避免旧 hash 资源和新 `index.html` 混在一起。

## 桌面安装

`pnpm tauri build --bundles deb` 生成 deb 后，可以解包安装到用户目录：

```bash
mkdir -p /tmp/xiangqi-deb
dpkg-deb -x src-tauri/target/release/bundle/deb/*.deb /tmp/xiangqi-deb
mkdir -p ~/.local/opt/xiangqi/bin ~/.local/opt/xiangqi/lib
cp /tmp/xiangqi-deb/usr/bin/xiangqi ~/.local/opt/xiangqi/bin/xiangqi
cp -r /tmp/xiangqi-deb/usr/lib/xiangqi ~/.local/opt/xiangqi/lib/xiangqi
```

启动脚本（X11/XWayland 后端，保留 WebKit 合成）：

```sh
#!/bin/sh
export GDK_BACKEND=x11
unset WEBKIT_DISABLE_COMPOSITING_MODE
exec /home/david/.local/opt/xiangqi/bin/xiangqi "$@"
```

保存为 `~/.local/opt/xiangqi/bin/xiangqi-launch` 并设置可执行权限，然后创建 `~/.local/share/applications/xiangqi.desktop`，`Exec` 指向该启动脚本，`Icon=xiangqi`；图标安装到 `~/.local/share/icons/hicolor/{256x256,512x512}/apps/xiangqi.png`。桌面版窗口最小 900×720。

## 已知限制

- 当前不保存中途对局，刷新网页或重新打开桌面版会开新局。
- 没有计时器、认输按钮、联网对战和开局库。
- AI 是休闲级启发式搜索，不追求专业引擎棋力。
- 规则覆盖常见判定，但未实现完整亚洲规则的所有长捉/裁定细节。
