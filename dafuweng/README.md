# 大富翁 · 富甲天下

Tauri 2 + React 19 + TypeScript + Vite 的四人单机大富翁。玩家从水浒 6 人池中选 1 位，
与 3 位电脑对手在一张 **45° 等距、固定不规则的长安城 48 格道路**上掷骰行棋：买地、升级、
收租、抽事件卡，通过自动变卖与破产，一直进行到其他人全部破产、只剩最后一位富翁。

**本版只开放长安一座城**：48 格道路旁另有 48 块独立地块（44 处长安地标 + 4 个角点），
地标按 11 坊组织，另有 8 处名胜大盘与 2×2 景区。洛阳、燕京、汴梁、临安、锦官城、大理、
逻些只保留风物资料和城市画面，等后续各自补齐 48 格道路后再开放。网页端与桌面端使用同一套
本地规则、存档与资源，不依赖后端或外部网络。

![长安 v3 游戏内画面：新底图、八景建筑、透明高件与 Q 版行走精灵](./docs/changan-v3-in-game.png)

![长安 48 格道路与路边地块俯视图](./docs/changan-48-grid.png)

![水浒六人 Q 版行走精灵](./docs/chibi-roster-6.png)

![长安 v3 名胜大盘 8 处 × L1–L4](./docs/changan-majors-v3-preview.png)

## 玩法与规则

- **四人局**：玩家 1 位 + 电脑 3 位；每局从宋江、李逵、武松、孙二娘、扈三娘、潘金莲
  6 人中选 4 人上场，互不重复。
- **48 格道路 + 48 块路边地块**：14×10 外廓，四角切角、右侧一处内凹。`0` 驿站、`13` 税关、
  `26` 监牢、`39` 庙会，其余 44 格为长安地标。**棋子只沿道路格行走**；每格道路旁都有一块独立
  路边地块，建筑、招牌、等级点与角点标牌全部在地块上，不压在道路上。每局使用同一张设计图。
  棋子行走速度为**每秒 2 格**（每格 500ms）。
- **十一街坊**：44 处地标沿环线分成 11 坊，每坊 4 处——曲江坊、雁塔坊、皇城坊、西市坊、
  东市坊、朱雀坊、大明坊、兴庆坊、灞水坊、青龙坊、里仁坊。每处地标都有自己的地名、
  特色短句与说明（大雁塔、小雁塔、大唐西市、东市、大明宫、兴庆宫、曲江池、青龙寺、乐游原、
  平康坊等）。
- **八处名胜大盘**：大雁塔、曲江池、小雁塔、大唐西市、东市、大明宫、兴庆宫、青龙寺，
  地价为普通地标的 1.45 倍，并各配一块 2×2 景区。
- **初始与俸禄**：每人开局 30,000 两，经过驿站领 3,000 两，停在驿站再得 1,500 两。
- **一次停留一个动作**：走到无主地块时只能选择购买或放弃；买下后本回合结束，需下次再走到
  这块地才能升级。落到自己的地产时每次最多升一级，也可以直接结束回合；等级最高 4 级
  （初置 → 修缮 → 楼阁 → 名楼），不能在同一回合连续升级。
- **过路费**：基础租金 × 等级倍率（1 / 3 / 7 / 14）；**同一坊集齐四处地标**，该坊租金 ×2。
- **税关**：按现银两成缴纳商税，最低 500 两、不设上限。取消轮数上限后，现银若无限累积会让
  两人残局永远收不了场，因此不再给商税设 5,000 两封顶。
- **监牢**：平常停在监牢只是探监；被事件卡押入者下一回合停骰一次，刑满自动释放。
- **庙会与事件卡**：共 23 张（16 张长安城坊事件 + 3 张神明 + 4 张随机天灾）。
  - 城坊事件：丝路分红、按地产收贺仪、向三家随喜、指定长安地产大单、免费升级、
    回驿站领赏、捐输、停骰等。
  - 神明：财神（收取过路费 ×1.5）、衰神（支付过路费 ×1.5）、幸运星（自己的产业免疫天灾、
    事件收益 ×1.5），均为 3 个自己的回合。
  - 随机天灾：火灾/洪水/地动/蝗灾，从“有建筑的街坊”中随机选一处，该坊所有建筑降一级，
    一级建筑化为废墟；幸运星只庇护自己的产业。
- **财务兜底**：付款现银不足时，按估值从低到高自动变卖地产（五成估值）；仍不足则破产、
  名下地产放出。银行收款不会让场上最后一位未破产者因税/捐输破产。
- **胜负**：场上一共四位玩家，其他人全部破产、只剩一位未破产者时对局结束；**没有轮数上限**，
  也不按轮数或净资产结算。人类角色仍可在破产后观战到结束。
- **其他城市**：当前不可选、不参与对局；本版的事件牌堆与建筑加载只服务长安。后续城市各自补齐
  48 格道路、44 处地标与事件后，再加城市选择。

## 界面、镜头与移动端

- 对局页由四家信息、等距棋盘、街坊卡片、操作栏四块分离组成：
  - 桌面三栏：左侧四家与棋局脉络，中间棋盘与操作栏，右侧街坊卡片与十一坊名录；
  - 1024×768 等平板横屏：左侧棋盘、右侧四家/街坊/操作栏；
  - 768×1024 平板竖屏与手机竖屏：一列沉浸式宽棋盘，四家头像压成一行，
    街坊卡片为紧凑横条，操作栏固定在底部；
  - 568×320 / 667×375 / 844×390 等矮横屏：左棋盘、右侧 2×2 四家 + 街坊 + 操作栏。
- 全局使用 `100dvh`、`viewport-fit=cover` 与四向 `env(safe-area-inset-*)`；
  极矮屏在 `dw-game` 内保留纵向滚动兜底，不靠 `min-height: 700px` 之类阈值隐藏功能。
- 棋盘为 Canvas 2D 的 45° 等距地图（不是实时 3D，也不使用 Three.js）；镜头跟随当前角色，
  并在行走时随棋子逐帧平滑平移，可拖动、缩放、回到角色与切换全图。
  石路和圆形节点只供棋子行走；地标、建筑与招牌都在旁边的
  菱形地块上。点击道路或路边地块查看地标、所属街坊和同坊另外三处地标。
- 选中角点地块时，桌面右侧列出 11 坊及各自颜色；手机上优先显示紧凑街坊卡。
- 桌面端直接进入角色选择，不经过大厅；窗口 1280×800，最小 1024×720。

## 水浒角色与精灵

游戏当前**只保留宋江、李逵、武松、孙二娘、扈三娘、潘金莲 6 位角色**（`src/characters.ts`）：
玩家选 1 位，电脑从其余 5 位中抽 3 位上场。原先的另外 9 人已从角色数据、选择页与对局中
移除；15 位角色的头像现已全部换成 Q 版头肩头像（其余 9 位供斗地主和麻将复用），
他们的开场白/旧精灵文件仍留在 `public/` 下作为备用素材，但不会出现在游戏里。

- 15 位角色的头像已全部按 Q 版正面参考图截取头肩，覆盖到 `public/avatars/characters/*.webp`
  （512×512 RGB WebP、深绿底）；生成脚本 `art-source/build_q_avatars.py` 会把同一套头像
  同步到斗地主和麻将，并输出斗地主的 1024 PNG 源图。大富翁当前使用其中 6 人；6 条在用
  开场白复用 `public/voice/intro/*.wav`，在角色选择页可试听，开局也会播放玩家角色开场白。
- **行走精灵已换成 Q 版 3D 描边**：`public/sprites/{角色id}-{方向}.webp`，6 人 × 8 方向共
  48 张；每张 5 帧横向排列（128×192/帧，640×192 总尺寸），第 1 帧 idle、后 4 帧 walk。
  旧 6 套 48 张精灵备份在 `art-source/runtime-backup/2026-12-31/`。
- 六人另有攻击、被攻击、高兴、沮丧四动作的 8 方向帧条 192 条（912 帧），与行走 48 条
  （240 帧）合计 **240 条 / 1152 帧**，逐帧校验 0 错误；源条在
  `public/art/incoming/sprites/`。这些动作条**尚未接入玩法触发**（当前对局没有对应的
  攻击/受击/情绪事件）。详见 [art-source/README-chibi.md](./art-source/README-chibi.md)。
- 八个方向分别生成，不通过运行时 `scaleX(-1)` 镜像；运行中只按当前方向切换精灵表。
- 行走速度为**每秒 2 格**（`src/App.tsx` 的 `STEP_DELAY_MS = 500`）；每一步在 500ms 内按
  帧插值从起点格移动到目标格，跟随镜头同步平滑平移；行走动画帧仍以 110ms 切换。
- **只加载上场 4 人**：`preloadActiveSprites()` 仅为 4 位玩家预加载 8 个方向，共 32 张；
  其余人的精灵不进入当前对局。端到端测试会核对网络请求。

## 建筑与美术

长安已接入 v3 Blender 预渲染美术。`art-source/build_runtime_assets.py` 把
`public/art/incoming/` 的确认稿转成运行时 WebP，并备份被替换的旧素材：

- **空棋盘底图**：`public/maps/changan-base.webp`（6000×4000；对应 1× 世界
  `[-1250,1750] × [-650,1350]`）；包含岛岸、城墙、水面、石路、48 块台基和 8 处 2×2 景区
  地面。运行时用底图替换旧版程序绘制的地形、道路、路边地块与景区地面；道路圆形字章、
  地名牌、价格、等级点、选中/落脚高亮、归属与街坊色仍由代码叠加。
- **通用建筑**：`public/buildings/changan.webp` 已换成 v3 的 20 帧（民居 / 商铺 / 楼阁 /
  寺观 / 名胜 × L1–L4，单帧 192×224）。只替换长安，其余七城仍保留旧建筑表。
- **八景独立名楼**：`public/art/changan/major-landmarks.webp`（8 处名胜 × L1–L4 = 32 帧）。
  大雁塔、曲江池、小雁塔、大唐西市、东市、大明宫、兴庆宫、青龙寺按 `landmarkId` 取各自
  的 4 级名楼，其余地标回退到通用 20 帧表。
- **四角**：`public/art/changan/corners.webp`（驿站、税关、监牢、庙会 4 帧）画在四角地块；
  地名牌、字章与操作逻辑未改。
- **透明高件**：`public/art/changan/props.webp`（松、槐、柳、石组、芦苇、小亭、水榭、
  小桥、石灯、香炉 10 帧）。`src/ui/scenery.ts` 为 8 处景区分别摆放，高件与建筑、地名牌、
  棋子一起按 `sortY` 排序遮挡。
- 美术规格、Blender 工程、重建命令与详细清单见
  [docs/art-spec.md](docs/art-spec.md)、[art-source/README-v3.md](art-source/README-v3.md)、
  [art-source/README-chibi.md](art-source/README-chibi.md)；接入记录见
  [docs/v3-art-integration-notes.md](docs/v3-art-integration-notes.md)。Blender 底图模板与
  坐标清单、预览：
  - [空棋盘底图模板（无文字，6000×4000）](./docs/changan-base-plate-template.png)、
    [编号参考图](./docs/changan-base-plate-labeled.png)、[透明叠图](./docs/changan-base-plate-overlay.png)
  - [48 处地点坐标清单](./docs/changan-art-sites.md) / [CSV](./docs/changan-art-sites.csv)
  - [48 格道路 + 路边地块俯视图](./docs/changan-48-grid.png)、
    [48 格道路 + 路边地块等距图](./docs/changan-48-iso-grid.png)
  - [v3 名胜大盘 8 处 × L1–L4 预览](./docs/changan-majors-v3-preview.png)
  - [六人 Q 版行走精灵合照](./docs/chibi-roster-6.png)
  - [旧版 5 类 × 4 级建筑占位预览](./docs/building-preview.png)
  - [旧版 8 方向精灵预览](./docs/sprite-preview-8dir.png)
- 生产构建会剔除 `public/art/incoming/` 源稿目录（`vite.config.ts` 的
  `exclude-incoming-art`）；开发服务器仍可访问这些 raw 素材，发布包只带转换后的运行时资源。

## 道具取舍

本轮按“古代名城 + 水浒人物”的定位，对《大富翁 4》的道具做了裁剪：先落地 **财神、衰神、
幸运星** 三个持续状态，以及 **4 张随机天灾**（现在按街坊结算）；车马骰数、陷坑/火药桶、
30 张手牌与八档神明尚未接入，避免在缺少手牌/目标选择 UI 的情况下破坏规则闭环。完整的
古代化命名、取舍理由与下一轮建议见 [docs/items-roadmap.md](docs/items-roadmap.md)。

## 工程结构

```text
dafuweng/
├── src/
│   ├── core/
│   │   ├── board.ts       长安 11 坊 × 4 地标、8 处名胜、价格/租金/升级/净资产
│   │   ├── map.ts         48 格道路、48 块路边地块与 8 处 2×2 景区坐标
│   │   ├── events.ts      23 张事件/神明/天灾卡（16 张长安城坊事件）
│   │   ├── gods.ts        财神、衰神、幸运星的状态定义
│   │   ├── game.ts        纯函数状态机：掷骰/移动/购买/升级/收租/事件/天灾/破产/胜负
│   │   ├── rng.ts         可复现的 32 位 xorshift
│   │   └── types.ts       状态、阶段、结果、神明等类型
│   ├── ai/ai.ts           三档电脑决策、整局单步推进
│   ├── audio/             背景音乐/音效/开场白、三开关设置
│   ├── persistence.ts     未完成对局 JSON 存档与严格校验（v2）
│   ├── settings.ts        三档难度保存
│   ├── ui/                等距棋盘与渲染器、精灵、街坊卡/城市画面、角色选择、操作栏、弹窗
│   ├── App.tsx            对局编排、AI 节奏、逐格行走、存档恢复、音频与弹窗
│   └── styles.css         桌面/平板/手机/横屏/安全区响应式样式
├── public/
│   ├── sprites/           6 位角色 × 8 方向 Q 版行走精灵表（另保留 9 位旧角色精灵）
│   ├── buildings/         8 张城市建筑表（每张 20 帧；长安已换 v3）
│   ├── maps/changan-base.webp  长安 v3 空棋盘底图（6000×4000）
│   ├── art/changan/       八景独立名楼 32 帧、四角 4 帧、透明高件 10 帧
│   ├── avatars/characters/ 15 位 Q 版头像（本游戏在用 6 位）
│   ├── voice/intro/       6 位在用开场白（另保留 9 位旧语音）
│   ├── audio/             bgm.mp3 与 5 个短音效
│   └── art/cover.webp     大厅同源的大富翁插画
├── art-source/            Blender 工程、角色/建筑生成与运行时资源转换脚本、美术说明
├── scripts/
│   ├── generate-sprites.py   旧版 8 方向精灵 SVG 生成 + rsvg-convert + Pillow
│   ├── generate-buildings.py 旧版每城 5 类 × 4 级建筑表
│   ├── generate-audio.py     本地音效合成
│   ├── generate-icon.py      图标源图
│   ├── e2e-cdp.mjs           Chrome CDP 端到端测试
│   └── dev-viewport-shots.mjs 开发时多视口截图
├── tests/                 81 项 Vitest：规则、地图、事件/神明/天灾、AI 整局、存档、角色、组件、布局、v3 美术资源
├── docs/                  美术说明、网格模板、建筑/精灵预览、道具路线图
└── src-tauri/             Tauri 2 配置、Rust 入口与桌面图标
```

## 开发

```bash
cd dafuweng
pnpm install
pnpm dev              # http://localhost:1450，不与斗地主 1420、象棋 1430、麻将 1440 冲突
pnpm test             # 81 项规则/AI/存档/角色/组件/布局/v3 美术资源测试
```

网页与桌面构建分开：

```bash
pnpm build:web        # tsc && vite build --base=/dafuweng/
pnpm build            # tsc && vite build，base=/，用于 Tauri
pnpm tauri build --bundles deb
```

不要把 `build:web` 的结果用于 Tauri 桌面端，否则资源路径会带 `/dafuweng/`。
存档键为 `dafuweng:saved-game:v2`（棋盘结构调整后 v1 存档不再加载）。

## 测试

`pnpm test` 当前 **81 项**，分布在 9 个测试文件：

- 规则与地图：48 格道路（4 角点 + 11 坊 × 4 地标）、48 块路边地块与道路格一一相邻且不压路、
  固定不规则地图首尾相接与切角/内凹、8 处 2×2 名胜景区不压道路与地块、
  八处名胜 1.45 倍地价、买地/升级/放弃、一次停留只能做一个动作且买地后不能立刻升级、
  坊内集齐翻倍、财神/衰神、税关两成且不设上限、监牢探监、
  经过/停留驿站、最大 4 级、自动变卖、破产、没有轮数上限；
- 事件/神明/天灾：23 张卡（16 张长安城坊 + 3 张神明 + 4 张天灾）；
  赏银、按地产、按长安地产、向三家随喜、捐输、监狱、回驿站、免费升级、牌堆回洗、
  抽卡致对手破产；财神/衰神租金倍率、幸运星事件收益 ×1.5 与产业庇护、天灾按街坊降级/化废墟、
  神明回合递减；
- AI：三档难度各 12 个种子的完整对局，全部打到只剩一位未破产者，逐步检查资产不变量、
  牌堆守恒与可复现；
- 存档：`dafuweng:saved-game:v2` 往返、购买/升级/抽卡/服刑中间阶段、损坏 JSON/未知版本/
  非法地产/错误阶段/重复事件牌拒绝、结束后不写档、骰子序列跨读档一致；
- 角色与资源：6 角色/头像/开场白一一对应、每局不重复、3 位对手不抽玩家角色、每格行走 500ms、
  行走与跟随镜头按步内进度插值、
  6 套 Q 版行走精灵表均 640×192 且八个方向独立、只预加载上场 4 人 × 8 方向（32 张）、
  8 张建筑表均为 20 帧；
- 长安 v3 美术：底图 6000×4000、八景 32 帧、四角 4 帧、高件 10 帧的资产尺寸；
  8 处名胜与四角 id 对应、帧号计算；8 处景区高件摆放覆盖全部 10 种高件；底图/八景/四角/
  高件的加载与渲染入口已接线；
- 组件服务端渲染：角色选择 6 人、等距棋盘 Canvas 与镜头控制、购买/放弃/升级/结束按钮、
  街坊卡片与事件卡弹窗、8 个未来城市画面的合法 SVG、道路与地块都能点选回同一格号；
- 布局静态回归：100dvh、四向安全区、手机竖屏/平板竖屏/矮横屏/桌面断点、44px 主按钮、
  等距棋盘 4:3 与竖屏 1.1:1、无外部网络、无 Three.js、Tauri 标识/窗口/1450 端口、
  大厅链接与文案、README 更新；
- 大厅、根 README 与页面 meta description 同步。

浏览器冒烟（需要 Chrome 与本地静态根目录）：

```bash
# 1) 启动带远程调试的 Chrome
google-chrome --headless=new --no-sandbox --disable-gpu \
  --remote-debugging-port=9222 --user-data-dir=/tmp/dw-chrome about:blank &

# 2) 把 game_lobby/ 与 dafuweng/dist/ 放到同一个站点根（例如 /tmp/dw-site）
python3 -m http.server 8095 --directory /tmp/dw-site &

# 3) 运行
cd dafuweng
BASE_URL=http://127.0.0.1:8095/ node scripts/e2e-cdp.mjs
```

端到端脚本用真实鼠标事件点击，覆盖：大厅六张卡与入口、角色选择、设置里的三档难度、
开始、九种视口布局断言、镜头全图/跟随切换、掷骰走子、买地后本次不能升级、
再次走到后只升一级、收租、事件卡、
随机天灾、结束一局、再来一局、刷新后继续存档、只加载 4 人 × 8 方向精灵、
无 console error 与 404。可加 `SCREENSHOT_DIR=...` 输出过程截图。

## 网页部署

`pnpm build:web` 的 `dist/` 放到 `/var/www/chgames/dafuweng/`，大厅仍是
`game_lobby/index.html` 与 `game_lobby/assets/`，大富翁卡片链接到 `dafuweng/`。
网页构建会为 `public/` 资源 URL 追加构建版本查询参数（`?v=<构建版本>`），用来绕开
Nginx 对 `.webp` 等静态资源的 7 天缓存；桌面版和开发模式不加该参数。原始
`public/art/incoming/` 也不进入生产构建（由 `vite.config.ts` 的 `exclude-incoming-art`
在构建结束时剔除）。

服务器 Nginx 监听 9091，站点配置仍为 `/etc/nginx/sites-available/doudizhu`，
root 保持 `/var/www/chgames`，不要改。除现有 `/doudizhu`、`/xiangqi`、`/mahjong`
的 301 加斜杠规则外，`/dafuweng` 也有：

```nginx
location = /dafuweng { return 301 /dafuweng/; }
```

然后执行 `nginx -t && systemctl reload nginx`。当前线上：
<http://49.232.32.237:9091/>（大厅）、`/dafuweng/`（大富翁）。

## 桌面安装

`pnpm tauri build --bundles deb` 后，按用户目录约定解包安装：

```bash
mkdir -p /tmp/dafuweng-deb
dpkg-deb -x src-tauri/target/release/bundle/deb/*.deb /tmp/dafuweng-deb
mkdir -p ~/.local/opt/dafuweng/bin ~/.local/opt/dafuweng/lib
cp /tmp/dafuweng-deb/usr/bin/dafuweng ~/.local/opt/dafuweng/bin/dafuweng
cp -r /tmp/dafuweng-deb/usr/lib/dafuweng ~/.local/opt/dafuweng/lib/dafuweng
```

启动脚本 `~/.local/opt/dafuweng/bin/dafuweng-launch`：

```sh
#!/bin/sh
export GDK_BACKEND=x11
unset WEBKIT_DISABLE_COMPOSITING_MODE
exec /home/david/.local/opt/dafuweng/bin/dafuweng "$@"
```

桌面入口 `~/.local/share/applications/dafuweng.desktop` 的 `Exec` 指向启动脚本，
`Icon=dafuweng`；图标安装到
`~/.local/share/icons/hicolor/{256x256,512x512}/apps/dafuweng.png`。
桌面窗口默认 1280×800、最小 1024×720；`devUrl` 为 `http://localhost:1450`，
`beforeBuildCommand` 为 `pnpm build`，不经过大厅。

实机桌面窗口（Xvfb + 已安装的 deb 包，1280×800）：

![桌面端窗口](./docs/desktop-window.png)

## 美术与音频来源

- 15 位角色头像：由 `art-source/build_q_avatars.py` 从 `人物设计图/*-正面.png` 生成
  Q 版头肩头像（512×512 WebP、深绿底），同一套头像也会同步到斗地主和麻将；角色姓名与
  15 条开场白继续复用同仓库既有资源，未重新生成。
- 行走精灵、建筑、城市画面、棋盘、骰子、界面装饰：本项目内程序化 SVG/CSS/Canvas 实现。
- 地图网格模板与美术交付清单：见 [docs/art-spec.md](docs/art-spec.md)。
- 背景音乐源为工作区根目录的 `长安市声.wav`（60 秒，未入库）；压缩后的
  `public/audio/bgm.mp3` 随包发布。
- 短音效由 `scripts/generate-audio.py` 合成。
- 图标由 `scripts/generate-icon.py` 生成源图，再用 `pnpm tauri icon` 导出桌面尺寸。
