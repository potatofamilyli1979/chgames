# chgames

个人棋牌游戏合集，桌面单机、跨平台。每个游戏独立成目录、独立构建。

## 游戏

- [doudizhu](./doudizhu/README.md) — 斗地主单机版（三人标准局），Tauri 2 + React + TypeScript，包含规则核心、启发式机器人、200 分积分牌局、水浒 108 将随机角色、即梦生成的透明地主/农民头像、应用图标与顶栏徽章、CC0 标准化 WebP 牌面、启动资源预加载进度、放大 50% 的牌面、加倍、发牌/出牌动画、牌型特效、合成音效、进度保存、DeepSeek TTS 固定语音与测试。
- `mahjong/` — 国标麻将，尚未开始。计划沿用同一技术栈，并把规则做成可扩展的 `RuleSet`，以便以后加入川麻、立直等玩法。

## 开发

进入对应游戏目录后运行；环境、启动、测试和规则约定见各自的 README。例如：

```bash
cd doudizhu
pnpm install
pnpm tauri dev
```
