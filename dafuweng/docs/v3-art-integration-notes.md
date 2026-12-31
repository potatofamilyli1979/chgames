# 长安 v3 美术接入记录（2026-12-31 已实施）

> 用户已确认接入新的行走精灵、地图文件和建筑模型。本文记录实施后的代码落点、资源路径
> 与仍未做的部分；接入前的分析留在 git 历史中。

## 资源输出

`art-source/build_runtime_assets.py` 从 `public/art/incoming/` 生成运行时资源，并把被替换的
旧文件首次备份到 `art-source/runtime-backup/2026-12-31/`：

| 运行时资源 | 内容 | 来源 |
| --- | --- | --- |
| `public/maps/changan-base.webp` | 6000×4000 长安空棋盘底图 | `maps/changan-base@2x.png` |
| `public/buildings/changan.webp` | 通用建筑 20 帧（5 类 × 4 级） | `buildings-v3/changan-buildings-strip.png` |
| `public/art/changan/major-landmarks.webp` | 八景名楼 32 帧（8 × 4 级） | `buildings-v3/changan-major-{id}-L{1..4}.png` |
| `public/art/changan/corners.webp` | 四角 4 帧（start/tax/jail/event） | `corners-v3/changan-{id}.png` |
| `public/art/changan/props.webp` | 透明高件 10 帧 | `props-v3/{id}.png` |
| `public/sprites/{角色id}-{方向}.webp` | 六人 Q 版行走 48 条（8 方向 × 6 人） | `sprites/{角色id}-{方向}.png` |

`public/art/incoming/` 仍在 `.gitignore` 中；游戏运行时只读取上表的构建内资源。
转换报告见 `artifacts/runtime-assets-v3.txt`。
`vite.config.ts` 的 `exclude-incoming-art` 插件会在生产构建结束时删除
`dist/art/incoming/`，所以发布包不再夹带 33MB 的原始源稿；开发服务器仍可访问 incoming。

## 运行时实现

- **底图**：`src/ui/artAssets.ts` 记录世界矩形 `x=-1250, y=-650, w=3000, h=2000`；
  `src/ui/isoRenderer.ts` 加载成功后用 6000×4000 底图替换旧版程序绘制的地形、道路、
  路边地块和景区地面。底图图片缺失或加载失败时仍回退到旧程序绘制。
  道路圆形字章、地名牌、价格、等级点、选中/落脚/待决策高亮仍由代码叠加。
- **归属与街坊色**：底图台基上叠半透明菱形色（`drawSiteTint`），保留 v3 的砖石纹理；
  归属色、街坊色和玩家色仍可从地块与地名牌区分。
- **通用建筑**：`src/ui/IsoBoard.tsx` 继续按城市加载
  `buildings/{city}.webp`；长安已换成 v3，其他七城仍保留旧表。
- **八景**：`drawBuilding` 在 `tile.major` 且 `landmarkId` 命中 8 个名胜时，从
  `major-landmarks.webp` 取 `index*4 + (level-1)` 帧；否则用通用建筑表。
- **四角**：非地块格按 `start/tax/jail/event` 从 `corners.webp` 取帧，锚点仍为 `(96,206)`。
- **高件**：`src/ui/scenery.ts` 为 `MAJOR_ZONES` 的 8 处景区配置高件；`isoRenderer.ts`
  按 `sortY` 把高件、建筑、地名牌、棋子放在同一条遮挡排序里。旧的程序化三角形树已移除。
- **角色行走**：`src/ui/sprites.ts` 路径不变，六套 Q 版 WebP 直接替换原文件；
  `preloadActiveSprites` 仍只为上场 4 人加载 8 个方向（32 张）。
- **校验**：`tests/changan-v3-art.test.ts` 检查底图/四条美术表的尺寸、八景与四角 id、
  帧号、8 处景区高件覆盖全部 10 种高件、六人精灵已替换且旧素材备份完整，以及加载/渲染
  入口已接线。`scripts/e2e-cdp.mjs` 增加对四条 v3 资源请求的断言。

## 尚未接入/待后续

- 攻击、被攻击、高兴、沮丧四动作帧条仍在 `public/art/incoming/sprites/`，**没有玩法触发**；
  当前对局没有攻击/受击/情绪事件。
- 其他七城仍用旧建筑表，也没有各自的城市底图。
- 南侧前景淡出/人物置顶的专门图层规则未做；目前靠 `sortY` 排序，9 个目标视口的布局检查
  不包含前景遮挡的专项验证。
- 四角台基前沿在 1× 下原本贴底约 3–5px（源稿特性）；本次没有在运行时裁图。
- 四角建筑与地名牌的上下关系沿用原有地名牌排序；若后续要隐藏地名牌或调整落点，需另做
  视觉确认。
