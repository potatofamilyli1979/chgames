# chgames

个人棋牌游戏合集，桌面单机、跨平台。每个游戏独立成目录、独立构建。

## 网页大厅

- [game_lobby](./game_lobby/README.txt) — 棋牌大厅首页（响应式静态页）。网页根地址显示大厅，点「斗地主」进入 `/doudizhu/`，点「中国象棋」进入 `/xiangqi/`，点「麻将」进入 `/mahjong/`；围棋、五子棋、大富翁三张卡片已加入，按钮为「敬请期待」。大厅的导航、头像、金币等未开放功能暂作占位。
- 网页构建：`cd doudizhu && pnpm build:web` 生成 `base=/doudizhu/` 的斗地主页面，`cd xiangqi && pnpm build:web` 生成 `base=/xiangqi/` 的象棋页面，`cd mahjong && pnpm build:web` 生成 `base=/mahjong/` 的麻将页面，与 `game_lobby/` 一起部署；桌面端各自仍用 `pnpm build`（`base=/`）。

## 游戏

- [doudizhu](./doudizhu/README.md) — 斗地主单机版（三人标准局），Tauri 2 + React + TypeScript，包含规则核心、启发式机器人、200 分积分牌局、水浒 108 将随机角色、即梦生成的透明地主/农民头像、应用图标与顶栏徽章、CC0 标准化 WebP 牌面、启动资源预加载进度、放大 50% 的牌面、加倍、发牌/出牌动画、牌型特效、合成音效、进度保存、DeepSeek TTS 固定语音与测试。
- [xiangqi](./xiangqi/README.md) — 中国象棋单机版，Tauri 2 + React + TypeScript，包含完整象棋规则核心、三档电脑难度（简单/普通使用内置搜索，困难接入单线程 Fairy-Stockfish WASM）、本地双人、悔棋、提示、未完成对局续玩提示、落子音效与背景音乐开关、中文棋谱、SVG 等比棋盘、移动端竖屏/横屏适配、自有图标、网页构建与浏览器冒烟测试；并记录了 Pikafish、ElephantEye 等开源引擎的调研结论。
- [mahjong](./mahjong/README.md) — 国标麻将单机版，Tauri 2 + React + TypeScript，包含 144 张牌（含 8 花）、八番起和、截和制、吃碰明杠/暗杠/补杠、抢杠和、杠上开花、完整对局状态机、三档电脑难度、可扩展 `RuleSet`、未完成对局保存、牌桌闲声背景音乐与本地音效、15 位水浒角色开场白与牌桌语音、俯视水浒头像牌桌、按真实牌数计算且长宽比与牌面一致的牌墙、81 番种图鉴、整场起手每家 1000 分且有人输光即结束、标准万筒条字 SVG 牌面、掷骰/发牌/出牌/抓牌/鸣牌逐动作飞牌动画与动作特效、不透明操作栏、竖屏两排大牌面手牌、横竖屏响应式牌桌、自有图标、网页构建与浏览器冒烟测试；并用 130 个上游国标番种用例校验计番。
- 围棋、五子棋、大富翁 — 尚未开始；大厅已分别加入 1024×1024 插画和「敬请期待」占位卡片，后续各自建独立游戏目录。

## 开发

进入对应游戏目录后运行；环境、启动、测试和规则约定见各自的 README。例如：

```bash
cd doudizhu
pnpm install
pnpm tauri dev
```

象棋同理：

```bash
cd xiangqi
pnpm install
pnpm tauri dev
```

麻将同理：

```bash
cd mahjong
pnpm install
pnpm tauri dev
```
