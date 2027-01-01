# chgames

个人棋牌游戏合集，桌面单机、跨平台。每个游戏独立成目录、独立构建。

## 网页大厅

- [game_lobby](./game_lobby/README.txt) — 棋牌大厅首页（响应式静态页）。网页根地址显示大厅，点「斗地主」进入 `/doudizhu/`，点「中国象棋」进入 `/xiangqi/`，点「麻将」进入 `/mahjong/`，点「大富翁」进入 `/dafuweng/`，点「围棋」进入 `/weiqi/`，点「五子棋」进入 `/wuziqi/`；六个游戏均已开放。大厅的导航、头像、金币等未开放功能暂作占位。
- 网页构建：`cd doudizhu && pnpm build:web` 生成 `base=/doudizhu/` 的斗地主页面，`cd xiangqi && pnpm build:web` 生成 `base=/xiangqi/` 的象棋页面，`cd mahjong && pnpm build:web` 生成 `base=/mahjong/` 的麻将页面，`cd dafuweng && pnpm build:web` 生成 `base=/dafuweng/` 的大富翁页面，`cd weiqi && pnpm build:web` 生成 `base=/weiqi/` 的围棋页面，`cd wuziqi && pnpm build:web` 生成 `base=/wuziqi/` 的五子棋页面，与 `game_lobby/` 一起部署；桌面端各自仍用 `pnpm build`（`base=/`）。

## 游戏

- [doudizhu](./doudizhu/README.md) — 斗地主单机版（三人标准局），Tauri 2 + React + TypeScript，包含规则核心、启发式机器人、200 分积分牌局、水浒 108 将随机角色、即梦生成的透明地主/农民头像、应用图标与顶栏徽章、CC0 标准化 WebP 牌面、启动资源预加载进度、放大 50% 的牌面、加倍、发牌/出牌动画、牌型特效、合成音效、进度保存、DeepSeek TTS 固定语音与测试。
- [xiangqi](./xiangqi/README.md) — 中国象棋单机版，Tauri 2 + React + TypeScript，包含完整象棋规则核心、三档电脑难度（简单/普通使用内置搜索，困难接入单线程 Fairy-Stockfish WASM）、本地双人、悔棋、提示、未完成对局续玩提示、落子音效与背景音乐开关、中文棋谱、SVG 等比棋盘、移动端竖屏/横屏适配、自有图标、网页构建与浏览器冒烟测试；并记录了 Pikafish、ElephantEye 等开源引擎的调研结论。
- [mahjong](./mahjong/README.md) — 国标麻将单机版，Tauri 2 + React + TypeScript，包含 144 张牌（含 8 花）、八番起和、截和制、吃碰明杠/暗杠/补杠、抢杠和、杠上开花、完整对局状态机、三档电脑难度、可扩展 `RuleSet`、未完成对局保存、牌桌闲声背景音乐与本地音效、15 位水浒角色开场白与牌桌语音、俯视水浒头像牌桌、按真实牌数计算且长宽比与牌面一致的牌墙、81 番种图鉴、整场起手每家 1000 分且有人输光即结束、标准万筒条字 SVG 牌面、掷骰/发牌/出牌/抓牌/鸣牌逐动作飞牌动画与动作特效、不透明操作栏、竖屏两排大牌面手牌、横竖屏响应式牌桌、自有图标、网页构建与浏览器冒烟测试；并用 130 个上游国标番种用例校验计番。
- [dafuweng](./dafuweng/README.md) — 大富翁单机版，Tauri 2 + React 19 + TypeScript，2.5D Canvas 等距地图 + 镜头跟随/拖动/全图；4 人局（玩家从水浒 6 人池选 1 位，电脑 3 位）。**当前只开放长安一座城**：48 格道路 + 48 块路边地块（4 角点 + 11 坊 × 4 处长安地标），棋子只走道路，建筑与招牌都在道路旁的地块上；8 处 1.45 倍高价“名胜大盘”各配 2×2 景区，5 类 × 4 级建筑（8 张城市建筑表 × 20 帧，当前只加载长安；长安已接入 Blender v3 空棋盘底图、通用建筑、八景名楼、四角与 10 种透明高件），23 张事件卡（16 长安城坊 + 财神/衰神/幸运星 + 4 张随机天灾，天灾按街坊结算）、坊内集齐四处租金翻倍、税关、监牢、自动变卖、破产，**没有轮数上限，打到只剩一位未破产者**；三档电脑难度、AI 整局模拟、v2 未完成对局保存、15 位 Q 版角色头像（大富翁在用 6 位，同一套也用于斗地主和麻将）与开场白、六人 Q 版八方向行走精灵表（每局只加载上场 4 人 × 8 方向，行走每秒 2 格）、本地音效与《长安市声》背景音乐、移动端竖屏/横屏与平板/桌面适配；其余七城保留风物资料，待后续各自补齐 48 格道路。
- [weiqi](./weiqi/README.md) — 围棋单机版（松间弈），Tauri 2 + React 19 + TypeScript + Vite，19/13/9 路棋盘、中国规则数子法（贴目 7.5 目、禁自杀、位置超级劫、停一手、双停数目、死子标记）、提子/提子动画/上一手/地域标记、悔棋/新局/认输/取消 AI 思考、本地双人、三档离线电脑棋手（入门/普通 GNU Go 3.8.1 WASM，高手 KataGo b10c128 int8 + ONNX Runtime Web 单线程 WASM，失败自动降级）、SVG 古风木纹棋盘与水墨背景、《松间弈》MP3 背景音乐与 Web Audio 合成棋声、九个视口竖屏/矮横屏布局、触摸落点容差、电脑应手至少间隔 800ms、69 项单元测试与浏览器 E2E；引擎调研、体积/延迟实测和 GPL/MIT 许可证说明见该项目 README 与 `public/engine/SOURCE.md`。
- [wuziqi](./wuziqi/README.md) — 五子棋单机版（晴窗闲弈），Tauri 2 + React 19 + TypeScript + Vite，15 路无禁手五子连珠（长连也算胜）、手数编号、最后一手、胜利金线与结果弹窗、悔棋/新局/认输/取消电脑思考/本地双人、三档离线电脑棋手（Rapfi 0.44.01 classical 单线程 WASM，约 1.37MB，失败自动降级本地简化 AI）、晴窗主题 SVG 木纹棋盘与窗光竹影、《晴窗闲弈》MP3 背景音乐与 Web Audio 合成落子/胜利/终局音效、九个视口竖屏/矮横屏布局、触摸落点、右侧思考/进度区域常显且不推动棋盘、电脑应手至少间隔 800ms、62 项单元测试与浏览器 E2E；引擎选型、体积/延迟实测和 GPL/CC0 许可证说明见该项目 README 与 `public/engine/SOURCE.md`。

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

大富翁同理：

```bash
cd dafuweng
pnpm install
pnpm dev
pnpm tauri dev
```

围棋同理：

```bash
cd weiqi
pnpm install
pnpm dev
pnpm tauri dev
```

五子棋同理：

```bash
cd wuziqi
pnpm install
pnpm dev
pnpm tauri dev
```
