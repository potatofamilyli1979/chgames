# 国标麻将 · 单机版

Tauri 2 + React 19 + TypeScript + Vite 的四人单机国标麻将。目标是可以按《中国麻将竞赛规则》
（MCR）完整打完一局：144 张牌（含 8 张花牌）、八番起和、截和制、吃/碰/明杠/暗杠/补杠、
抢杠和、杠上开花、海底/妙手、荒牌流局、点炮/自摸结算与累计分。电脑对手不需要后端，
网页端和桌面端使用同一套本地规则与存档。

## 功能

- **完整国标牌局**：万/条/筒 108 张、风/箭 28 张、花牌 8 张；洗牌使用可复现种子，
  发牌后按庄家优先补花；当前玩家摸牌/出牌，按逆时针轮转。
- **鸣牌与边界**：吃（仅上家）、碰、明杠、暗杠、补杠；补杠可被抢杠和；杠后从牌墙末端补牌，
  补牌和牌计杠上开花；最后一张牌自摸/点和分别计妙手回春/海底捞月；牌墙耗尽流局。
- **截和制**：多家可和同一张牌时，按出牌者的下家、对家、上家顺序，最近一家和牌，不设一炮多响。
  这符合国标规则；大厅里原来“血流不止”的川麻文案已改成国标描述。
- **八番起和**：起和番不含花牌；花牌每张 1 番只加到和牌后的总分。无番牌型由“无番和”兜底。
- **81 番种计分**：使用 MIT 许可的 `gb-mahjong-js` 纯 JS 计番/排除规则，并通过其上游 130 个
  番种用例逐条校验；支持七对、十三幺、全不靠、七星不靠、组合龙、九莲宝灯等特殊和型。
- **结算**：自摸三家各付 `8 + 总番`；点和/抢杠和由点炮者付 `8 + 总番`，另两家各付 8 分。
  结算弹窗列番种、花牌、起和番、总分和四家累计分。
- **三档 AI**：简单/普通/困难；向听数驱动的弃牌与吃碰杠决策，始终合法，能和必和；不读取牌墙和
  对手暗牌。电脑回合用 `setTimeout` 分帧，不阻塞触控；全 AI 对局是纯函数，可复现。
- **可扩展规则层**：游戏状态机依赖 `RuleSet` 接口；当前实现 `MCR_RULES`，以后可用同一状态机接入
  川麻、立直等规则，而不改对局主流程。
- **本地存档与续玩**：进行中的状态写入 `localStorage` 的 `mahjong:saved-game:v1`；刷新后弹出
  “继续上一局 / 新开一局”提示；终局不会写入未完成存档。
- **响应式牌桌**：手机竖屏 7 列两行手牌，横屏/宽屏单行；四家信息、牌河、中央信息、圈风/门风、
  手牌和操作栏在 320×568 至 1280×800 的目标视口都可见，无横向溢出。
- **音频**：背景音乐为“牌桌闲声”压缩后的 60 秒本地循环 `bgm.mp3`；牌桌音效为本地
  `tile.wav/claim.wav/win.wav`。音乐和音效是两个独立开关，分别记忆；首次播放受浏览器手势限制时
  会在下一次 pointerdown/keydown/touchstart 重试。
- **自有图标与桌面端**：独立图标、`productName=mahjong`、`identifier=com.david.mahjong`、
  开发端口 1440；桌面版直接进入麻将，不经过大厅。

## 规则与判定说明

- 国标麻将没有立直/报听/亮倒，也没有宝牌；界面显示的是圈风、门风、庄家、花牌和牌墙余量。
- 补杠被抢时按抢杠和结算，抓杠者（补杠者）付点炮分；暗杠不可抢。
- 最后一张打出的牌如果被和，计海底捞月；最后一张自摸计妙手回春。杠补最后一张后和牌仍可同时
  计杠上开花。
- 和绝张按“已亮明三张、和第四张”实现（补杠被抢时不叠加）。
- 吃碰杠后的手牌必须继续打出；鸣牌会失去门前清/不求人等门前番，由计番器按 MCR 排除规则处理。
- 当前没有实现地方规则或正式比赛中的计时、罚分、申诉、包牌等裁判流程。

## 电脑对手

三个电脑玩家使用同一个 AI 模块，区别只在随机扰动和鸣牌倾向：

| 难度 | 行为 |
| --- | --- |
| 简单 | 向听数出牌为主，但会较常随机打散、偶尔放过可鸣牌 |
| 普通 | 稳定的向听数出牌，按牌型收益决定吃碰杠 |
| 困难 | 不随机打散，优先最优向听，能鸣则鸣 |

AI 使用 `gb-mahjong-js` 的向听子函数（只读自己的手牌和公开牌河/副露，不读取牌墙与对手暗牌）。
它会碰、杠、胡，也会在合理时吃；不是 MCR 的完整期望值搜索，因此不是专业棋力。
测试中可传 `humanSeat: null` 让四个座位全部由 AI 控制；同一 seed 对局可逐条日志复现。

## 开源引擎调研

开发时访问并比较了 GitHub 上的开源实现，结论记录在
[docs/THIRD_PARTY_NOTICES.md](./docs/THIRD_PARTY_NOTICES.md)：

- [gb-mahjong-js](https://github.com/tziakcha-stats/gb-mahjong-js)（MIT，8 番起和、81 番、排除规则、130 个用例）作为计番与向听核心；
- [zheng-fan/GB-Mahjong](https://github.com/zheng-fan/GB-Mahjong)（MIT）是它的 C++ 上游；
- [guming-learning/guobiao-majiang](https://github.com/guming-learning/guobiao-majiang)（未声明许可）仅作研究；
- [mask09233/phone-mahjong](https://github.com/mask09233/phone-mahjong)（MIT）的国标表缺排除规则，不采用；
- [metalboyrick/mahjong-trainer](https://github.com/metalboyrick/mahjong-trainer)（许可未明确）仅参考。

对局状态机、144 张牌/花牌流程、鸣牌、截和、抢杠、AI、UI、存档和音频均为本项目自行实现。

## 代码结构

```
mahjong/
├── src/
│   ├── core/
│   │   ├── tiles.ts       牌、牌组、牌名、排序、吃牌候选、牌编号转换
│   │   ├── rng.ts         可保存状态的 xorshift PRNG
│   │   ├── types.ts       GameState、Meld、结算、RuleSet 等类型
│   │   ├── claims.ts      吃碰明杠合法性
│   │   ├── mcr.ts         81 番计番适配（gb-mahjong-js）
│   │   ├── rule-set.ts    MCR_RULES 与规则注册表
│   │   └── game.ts        发牌、摸打、鸣牌、杠、抢杠、胡、流局、结算
│   ├── ai/
│   │   ├── shanten.ts     向听数（只调用纯 JS 子函数）
│   │   ├── decision.ts    弃牌与吃碰杠启发式
│   │   └── ai.ts          电脑单步操作
│   ├── audio/
│   │   ├── audio.ts       背景音乐 + 本地音效
│   │   └── settings.ts    音乐/音效开关
│   ├── ui/                牌面、四家面板、弹窗
│   ├── persistence.ts     存档/续玩
│   ├── settings.ts        三档难度
│   ├── runtime.ts         网页/Tauri 判断
│   ├── App.tsx            对局状态、AI 回合、续玩、音频与弹窗
│   └── styles.css         桌面/手机/横屏/平板样式
├── public/audio/          bgm.mp3、tile.wav、claim.wav、win.wav
├── docs/
│   ├── THIRD_PARTY_NOTICES.md
│   └── voice-plan.md      15 位水浒人物语音包统计
├── scripts/
│   ├── e2e-cdp.mjs        Chrome CDP 浏览器冒烟测试
│   ├── generate-audio.py  本地音效 WAV 生成
│   ├── compress-bgm.sh    牌桌闲声.wav → bgm.mp3
│   └── generate-icon.py   图标源文件
├── tests/                 Vitest 规则、计分、AI、存档、音频、布局测试
└── src-tauri/             Tauri 2 配置、图标、Rust 入口
```

## 开发

```bash
cd mahjong
pnpm install
pnpm dev                # http://localhost:1440，不与斗地主 1420、象棋 1430 冲突
pnpm test               # 规则、计分、AI 整局、存档、音频设置、响应式静态回归
```

网页构建与桌面构建分开：

```bash
pnpm build:web          # tsc && vite build --base=/mahjong/
pnpm build              # tsc && vite build，base=/，用于 Tauri
```

不要把 `build:web` 的结果用于 Tauri 桌面端，否则桌面端的资源路径会带 `/mahjong/`。

## 测试

`pnpm test` 当前 54 项，包含：

- 144 张牌的数量、排序、牌名、吃牌候选、风位、牌编号互转和可复现洗牌；
- 上游 `gb-mahjong-js` 的 130 个番种用例（逐条比较番种、重数和总番）；
- 八番起和、花牌不计起和、恰好 8 番可和、大四喜/小四喜/字一色等样张；
- 自摸、点和、截和（人和 AI 谁更近）、过牌让下一家、一炮多响不成立；
- 明杠/暗杠/补杠、抢杠和、过牌完成补杠、杠上开花、牌墙耗尽流局；
- 下局连庄/轮庄、圈风推进、重置比分、人类出牌后接 AI 摸牌；
- 24 组四家 AI 整局模拟：每步牌数守恒、零和分数、覆盖和牌与流局、覆盖吃碰杠；
- 24 组固定 seed 的同一局完全复现；
- 存档往返、终局不写档、损坏 JSON/未知版本/牌数不守恒拒绝、旧存档兼容；
- 音乐/音效分别保存、旧设置迁移、损坏设置回退、三档难度保存、音频文件体积；
- 续玩、设置、和牌结算弹窗的服务端渲染内容，以及自摸测试夹具的合法性；
- 手机/横屏/平板断点、100dvh、安全区、7 列两行手牌、44px 触控按钮、无毛玻璃/无限动画、
  Tauri 独立标识/1440 端口和 `/mahjong/` 网页 base、大厅链接与文案同步。

浏览器冒烟测试（需要本机 Chrome 和静态根目录）：

```bash
google-chrome --headless=new --remote-debugging-port=9222 \
  --user-data-dir=/tmp/chrome-mj --no-sandbox about:blank &

cd mahjong && pnpm build:web
rm -rf /tmp/mj-preview && mkdir -p /tmp/mj-preview/mahjong
cp ../game_lobby/index.html /tmp/mj-preview/
cp -r ../game_lobby/assets /tmp/mj-preview/
cp -r dist/. /tmp/mj-preview/mahjong/
(cd /tmp/mj-preview && python3 -m http.server 8090 --bind 127.0.0.1)

BASE_URL=http://127.0.0.1:8090/ SCREENSHOT_DIR=/tmp/mj-e2e-shots \
  node scripts/e2e-cdp.mjs
```

脚本会真实点击大厅麻将卡片，验证大厅 320×568 竖屏与 568×320 横屏、九个视口、竖屏/横屏触摸、
桌面拖拽出牌、AI 应手、续玩恢复、和牌结算弹窗、背景音乐/音效分离开关与跨刷新记忆，并在
console error、404 或任一布局断言失败时返回非零状态。

## 网页部署

`pnpm build:web` 的 `dist/` 放到 `/var/www/chgames/mahjong/`。大厅仍使用
`game_lobby/index.html` 和 `game_lobby/assets/`，麻将卡片链接指向 `mahjong/`。

服务器上原子替换目录后执行：

```bash
nginx -t && systemctl reload nginx
```

Nginx 沿用监听 9091、`root /var/www/chgames;`，站点配置文件仍叫
`/etc/nginx/sites-available/doudizhu`（enabled 软链），不要按文件名改回 `/var/www/doudizhu`。
为无斜杠地址增加：

```nginx
location = /mahjong { return 301 /mahjong/; }
```

保留 `/doudizhu`、`/xiangqi` 的现有 `location` 和 301。静态资源 7 天缓存；Vite 产物文件名带
内容 hash，整目录替换即可避免旧资源混用。

当前线上地址：http://49.232.32.237:9091/ （大厅）、`/mahjong/`（麻将）、`/doudizhu/`、`/xiangqi/`。

## 桌面安装

`pnpm tauri build --bundles deb` 生成 deb 后，按用户目录约定解包安装：

```bash
mkdir -p /tmp/mahjong-deb
dpkg-deb -x src-tauri/target/release/bundle/deb/*.deb /tmp/mahjong-deb
mkdir -p ~/.local/opt/mahjong/bin ~/.local/opt/mahjong/lib
cp /tmp/mahjong-deb/usr/bin/mahjong ~/.local/opt/mahjong/bin/mahjong
cp -r /tmp/mahjong-deb/usr/lib/mahjong ~/.local/opt/mahjong/lib/mahjong
```

启动脚本（X11/XWayland 后端）：

```sh
#!/bin/sh
export GDK_BACKEND=x11
unset WEBKIT_DISABLE_COMPOSITING_MODE
exec /home/david/.local/opt/mahjong/bin/mahjong "$@"
```

保存为 `~/.local/opt/mahjong/bin/mahjong-launch` 并设置可执行权限，然后创建
`~/.local/share/applications/mahjong.desktop`，`Exec` 指向启动脚本，`Icon=mahjong`；
图标安装到 `~/.local/share/icons/hicolor/{256x256,512x512}/apps/mahjong.png`。

桌面窗口默认 1280×800、最小 1024×720；`src-tauri/tauri.conf.json` 的 `devUrl` 为
`http://localhost:1440`，`beforeBuildCommand` 为 `pnpm build`（根路径），不经过大厅。

## 背景音乐与语音包

- 背景音乐源为工作区根目录的 `牌桌闲声.wav`（60 秒），用 `scripts/compress-bgm.sh` 转成
  128 kbps 的 `public/audio/bgm.mp3`（约 0.94 MB，随包发布，源 WAV 不进入仓库）。
- 弃牌/鸣牌/和牌音效由 `scripts/generate-audio.py` 生成，全部是本地 WAV，不访问外部网络。
- 15 个水浒人物的麻将语音尚未接入播放；[docs/voice-plan.md](./docs/voice-plan.md) 已给出
  基础语音统计：按“数字 + 花色”拼接的推荐集，每角色 28 种，15 人共 420 个文件，其中
  二～九共 120 个可直接复用斗地主，新增 300 个（一、三种花色、七种字牌、九种动作词）。

## 已知限制

- 对局进度只保存在当前设备的 `localStorage`；清除站点数据、换设备或隐私窗口会丢失。
- AI 是基于向听数的启发式，不是完整 MCR 期望值搜索；困难档也不等于专业棋力。
- 只有单机人机；没有联网、四人本地轮流、计时器、认输、悔棋或观战 UI。全 AI 对局用于测试。
- 没有实现国标比赛中不适用的立直/报听/宝牌，也没有地方规则的承包、花牌季/花组等额外计分。
- 背景音乐、音效和桌面端媒体受系统/WebView 自动播放策略影响，需要至少一次用户手势。
- 牌谱只保留最近 160 条；未完成对局以“整状态 JSON”保存，不保存完整历史回放。
- 不同浏览器/WebKitGTK 对 `<audio>` 自定义协议的支持不同；Tauri 下已自动改用 Blob URL。
