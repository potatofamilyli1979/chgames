# 长安 48 格道路 + 48 块路边地块 · Blender 美术交付说明

本版范围：**只做长安一座城，48 格道路 + 48 块路边地块；其他城市以后再做。角色池只保留 6 位。**
长安现在是唯一可玩城市；其余七城只保留风物资料和城市画面，等各自补齐 48 格道路后再开放。

当前已确认采用 **Blender 预渲染**方案：Blender 负责造型、材质和光影，用固定相机渲染成
2:1 等距的 2D 素材；游戏继续用 Canvas 叠放，文字、价格、等级点、归属色、选中高亮和 UI
仍由代码绘制。不改成运行时 3D。

## 地图结构

- **48 格道路**：14×10 外廓、四角切角、右侧一处内凹；棋子只沿这 48 个道路格行走。
  道路只画石路、节点和棋子，不承载建筑、招牌或景区。
- **48 块路边地块**：每格道路旁都有一块独立地块，共 48 块。
  其中 4 块是角点地块（`0` 驿站、`13` 税关、`26` 监牢、`39` 庙会），
  44 块是长安地标地块。
- 44 处地标分成 **11 个街坊，每坊 4 处**：
  曲江坊、雁塔坊、皇城坊、西市坊、东市坊、朱雀坊、大明坊、兴庆坊、灞水坊、青龙坊、里仁坊。
- 其中 **8 处名胜大盘**（大雁塔、曲江池、小雁塔、大唐西市、东市、大明宫、兴庆宫、青龙寺）
  各配一块 2×2 景区；地名、价格和等级点由程序叠加，不要画进美术里。
- 对齐和坐标文件：
  - [空底图模板（无文字，2×，6000×4000）](./changan-base-plate-template.png)
  - [编号参考图（1×，3000×2000）](./changan-base-plate-labeled.png)
  - [透明叠图（2×，6000×4000）](./changan-base-plate-overlay.png)
  - [48 处地点坐标清单（Markdown）](./changan-art-sites.md) / [CSV](./changan-art-sites.csv)
  - 旧版参考：[道路 + 路边地块俯视网格](./changan-48-grid.png)、
    [道路 + 路边地块等距网格](./changan-48-iso-grid.png)

> 2026-12-31 已交付并接入：`public/art/incoming/maps/changan-base@2x.png` 经
> `art-source/build_runtime_assets.py` 转成 `public/maps/changan-base.webp`，运行时替换了
> 程序绘制的地形、道路、路边地块和景区地面；点击判定仍按原来的格坐标，没有改变。
> 道路圆形字章、地名牌、价格、等级点、选中与落脚高亮、归属/街坊色仍由代码叠加；
> 旧程序绘制保留为底图加载失败时的回退。

## 1. 空棋盘底图（必须，第一优先）

一张完整的长安空棋盘底图，一次解决地形、水面、石路和 48 块底座的整体感。

- **目标尺寸**：**6000×4000**（2×；1× 参考尺寸 3000×2000），PNG。
  世界矩形为 `X = [-1250, 1750]`、`Y = [-650, 1350]`，图片左上角为原点。
- **投影**：正交相机，2:1 菱形投影（水平约 45°、俯角约 30°），不要透视、景深或镜头畸变。
  一格地面顶面是 160×80 游戏像素（1×）；2× 图里为 320×160。
- **必须包含**：
  - 岛岸、地形、草地/坡地、水面；
  - 连续的石路和路缘，48 个道路格的位置按模板对齐；
  - 48 块路边地块的 3D 台基（44 地标 + 4 角点），顶面中心对齐模板中的建筑锚点；
  - 8 处 2×2 景区的地面、水池、小径、矮石和贴地草植。
- **不要包含**：
  - 44 处地标建筑、4 个角点建筑、棋子、人物；
  - 文字、格号、地名牌、价格、等级点、归属色、选中/落脚/待决策高亮；
  - 路格上的圆形字章（由代码叠加）；
  - 树、亭子、水榭、桥、石碑等会遮挡建筑或棋子的高物件。这些请单独交透明 sprite，
    由游戏按前后顺序叠放。
- **底座建议**：中性石/土色，带倒角、台阶或砖缝；参考台基高度约 18 像素（1×），
  不要把顶面抬高到遮住道路棋子，也不要侵入道路格。归属色和街坊色由代码叠加，底图不要预染。
- **光影**：固定柔和主光（建议左上），阴影方向统一；不要烘焙建筑/人物的长投影。
  贴地元素可带很淡的接触阴影；树、亭子等的投影请随透明高件单独交付或留给代码。
- **岛岸**：模板中的岛岸和水池是参考，正式底图可以重新设计海岸和材质，但 48 块地块、
  石路和 8 处景区必须落在陆地上，并与模板位置重合。
- **交付命名**：`maps/changan-base@2x.png`。可由整幅不透明水面和岛屿组成；如需透明底，
  请说明水面的处理方式。交付后我会压缩成游戏 WebP。

## 2. 长安建筑（必须，第二优先）

- **基础集：5 类 × 4 级 = 20 张**
  - `house` 民居、`shop` 商铺、`tower` 楼阁、`temple` 寺观、`major` 名胜大盘。
  - 等级 1–4：初置 → 修缮 → 楼阁 → 名楼；同一占地，逐级增加高度、院墙、屋檐等。
- **单帧规格**：最终 **192×224**，透明 PNG，sRGB；底部中心锚点 `x=96, y=206`
  （约占帧高 92%）。不要带地面菱形底座、文字、价格、等级点。
- **渲染建议**：可用 2× 以上分辨率渲染后缩到 192×224；同一套相机、灯光和缩放。
- **交付**：单张文件或 20 帧横条（顺序：house L1–L4、shop L1–L4、tower L1–L4、
  temple L1–L4、major L1–L4）。
- **8 处名胜独立名楼（推荐）**：大雁塔、曲江池、小雁塔、大唐西市、东市、大明宫、
  兴庆宫、青龙寺；每处 4 级 = 32 张，命名建议
  `buildings/changan-major-{landmarkId}-L{1-4}.png`。
- **4 个角点建筑（推荐）**：驿站、税关、监牢、庙会；规格同建筑，无等级。
  牌匾文字留给代码，命名建议 `corners/changan-start.png`、`changan-tax.png`、
  `changan-jail.png`、`changan-event.png`。
- 44 处地标全部独立是 44 × 4 = 176 张，不建议第一轮做。44 处地标的编号、街坊、类型和
  建筑锚点见 [changan-art-sites.md](./changan-art-sites.md)。
- 参考占位建筑：[5 类 × 4 级预览](./building-preview.png)。

## 3. 景区高件与场景装饰（配合底图）

- 建议先做一套 **8–12 个通用透明 sprite**：松、槐、柳、石组、水草/芦苇、小亭、水榭、
  小桥、石灯、香炉等。
- 底部中心对齐，不要带地面；同一套相机、灯光和缩放。
- 这些高件会参与前后遮挡排序，不能烘进底图。之后可再为 8 处景区补专属件。
- 道路节点圆章、路牌、地名、价格、等级点仍由代码叠加，不需要出图。

## 4. 角色行走精灵（Q 版已接入运行时）

- 游戏角色池当前只保留 6 位：宋江、李逵、武松、孙二娘、扈三娘、潘金莲。
- **已接入**：6 人 × 8 方向 = 48 张 Q 版 3D 描边行走帧条已写入
  `public/sprites/{角色id}-{方向}.webp`；每张横向 5 帧（第 1 帧站立、后 4 帧行走），
  640×192，单帧 128×192。源 PNG 帧条在 `public/art/incoming/sprites/`，转换脚本为
  `art-source/build_runtime_assets.py`。
- 旧 15 人 × 8 方向 = 120 张中的其余 9 人 72 张仍留在 `public/sprites/` 备用但不使用；
  被替换的旧 6 套 48 张备份在 `art-source/runtime-backup/2026-12-31/`。
- 六人另有攻击、被攻击、高兴、沮丧四动作的 8 方向帧条（共 192 条、912 帧），已校验并交付，
  **尚未接入玩法触发**；当前游戏没有对应的攻击/受击/情绪事件。
- 棋子行走速度为每秒 2 格（每格 500ms，`src/App.tsx` 的 `STEP_DELAY_MS`）。
- 透明底 PNG，sRGB；单帧 128×192，横排 640×192。
- 方向：`down`、`down-right`、`right`、`up-right`、`up`、`up-left`、`left`、`down-left`。
- 脚底锚点约 `x=64, y=177`；不镜像；无地面、无长投影。建议先用 2× 渲染再缩回。
- 源文件名：`sprites/{角色id}-{方向}.png`；游戏运行时为同目录的 `.webp`。
- 角色 id：`songjiang`、`likui`、`wusong`、`linchong`、`luzhishen`、`shiqian`、`wuyong`、
  `wudalang`、`sunerniang`、`husanniang`、`panjinlian`、`wangpo`、`gudasao`、`yanpoxi`、`lishishi`；
  当前游戏只启用 `songjiang`、`likui`、`wusong`、`sunerniang`、`husanniang`、`panjinlian`。
- 游戏内显示为 84×126；Q 版行走精灵在游戏内实测可读、脚底与阴影/脚圈对齐正常。
- 参考预览：[六人 Q 版行走精灵合照](./chibi-roster-6.png)、
  [旧版 8 方向精灵](./sprite-preview-8dir.png)。

> 2026-12-31 更新：用户已确认接受“3D 模型 + 描边”的呈现方式。当前先做宋江、李逵、
> 武松、孙二娘、扈三娘、潘金莲 6 人；游戏角色池也已只保留这 6 人，
> 每人 8 方向 ×5 帧行走 + 攻击/被攻击/高兴/沮丧四动作，共 1152 帧；其他 9 人后续再补。
> **六人 Q 版行走精灵已确认并接入运行时**；动作条待玩法触发设计。
> 详见文末“附录：v3 角色样板（水浒六人）”。

## 5. 头像与城市画面（按需）

- 15 位角色的头像现已全部按 Q 版正面参考图换成头肩裁切（512×512 RGB WebP、深绿底），
  生成入口 `art-source/build_q_avatars.py`。大富翁当前使用其中 6 位（宋江、李逵、武松、
  孙二娘、扈三娘、潘金莲），其余 9 位头像供斗地主和麻将复用。6 条在用开场白沿用
  `public/voice/intro/*.wav`；其余 9 人的开场白文件仍在 `public/` 下保留，但不在本游戏
  角色池内。
- 生成脚本会同时写入斗地主/麻将的运行时头像，以及斗地主的 1024×1024 Q 版源图；
  后续调整构图或背景时重新运行即可。若后续重做角色，可同时出 512×512 头像。
- 角色选择页背景 `art/cover.webp`（1024×1024，可选替换）。
- 长安城市画面目前是程序化 SVG；要替换可给 1 张 1600×900 的 PNG / WebP，不带文字。
- 其他城市画面仍是未来城市的风物保留项，本版不要求美术。

## 6. 不必出图

骰子、按钮、边框、神明徽章、地名牌、地名、价格、等级点、人物名牌、道路节点圆章、
选中/当前/待决策高亮、归属色与街坊色，以及游戏 UI 的背景与图标，继续由代码/HTML 绘制。
底图里的水池、贴地草石和低矮石组除外。

## 交付方式

先放 `public/art/incoming/`（不入库），例如：

```text
public/art/incoming/maps/changan-base@2x.png
public/art/incoming/buildings/changan-house-L1.png
public/art/incoming/buildings/changan-major-L4.png
public/art/incoming/buildings/changan-major-dayanta-L4.png
public/art/incoming/props/tree-pine-01.png
public/art/incoming/sprites/songjiang-down.png
```

我负责统一裁切、去背、压缩并按帧顺序接入。建议先交 **局部合成小样**：
一段石路 + 相邻 3–4 个新底座 + 一座 `house` 的 L1–L4。确认相机、比例、锚点和明暗后，
再做整张底图和 20 帧建筑。`.blend` 源文件请自己保留；如希望以后方便重渲染，也可以一起交，
但游戏只加载图片。

## 附录：v3 唐式精细重制候选素材（2026-12-31）

> 状态：**已接入运行时（2026-12-31）**。源文件仍在 `public/art/incoming/*-v3/`；
> 运行时由 `art-source/build_runtime_assets.py` 生成：
> `public/buildings/changan.webp`（通用 20 帧）、
> `public/art/changan/major-landmarks.webp`（八景 32 帧）、
> `public/art/changan/corners.webp`（四角 4 帧）、
> `public/art/changan/props.webp`（高件 10 帧）。其他七城仍读取
> `public/buildings/<city>.webp` 旧表，本次未替换。

- **规模**：66 张 `192×224` RGBA 透明单帧。全部锚点仍为 `(96,206)`，4× 源渲染为
  `768×896`，源文件在 `artifacts/renders-v3/`。相机、投影和逐帧数据见
  `art-source/README-v3.md` 与 `art-source/v3-art-manifest.json`。
- **通用建筑 20 张**：`buildings-v3/changan-{house,shop,tower,temple,major}-L{1..4}.png`，
  帧顺序与现有 20 帧运行时建筑表相同。
- **八景独立帧 32 张**：
  `buildings-v3/changan-major-{dayanta,xiaoyanta,daminggong,xingqinggong,daxishi,dongshi,qujiangchi,qinglongsi}-L{1..4}.png`。
  其余 36 处地标按各自的 `house` / `shop` / `tower` / `temple` 类型继续使用通用帧。
- **四角 4 张**：`corners-v3/changan-{start,tax,jail,event}.png`。
- **高件 10 张**：`props-v3/{tree-pine,tree-huai,tree-willow,rock-group,reeds,pavilion-small,waterside-pavilion,bridge-small,stone-lantern,incense-burner}.png`。
- **横条**：`buildings-v3/changan-buildings-strip.png`（20 帧，3840×224）、
  `corners-v3/changan-corners-strip.png`（4 帧，768×224）、
  `props-v3/changan-props-strip.png`（10 帧，1920×224）。
- **校验**：66/66 帧通过尺寸、透明、锚点、4× 边界检查；每张 1× 图都与对应 4× 源
  的 LANCZOS 缩图逐像素一致，三条横条与单帧一致。详见
  `artifacts/v3-full-validation.txt` 和 `art-source/validate_v3_assets.py`。
  四角为把台基重新居中到锚点而整体前移，台基前沿在画幅下沿约有 3–5px 收边，
  详细说明见 `art-source/README-v3.md`。
- **接入**：已完成。`src/ui/IsoBoard.tsx` 加载底图与四条新表；`src/ui/isoRenderer.ts`
  在 `MAJOR_ZONES` 的 8 处名胜按 `landmarkId` 取独立名楼，四角按格类型取角点，高件按
  `src/ui/scenery.ts` 的摆放和 `sortY` 与建筑/棋子一起排序；`src/ui/artAssets.ts` 记录
  帧顺序和世界矩形。集成测试见 `tests/changan-v3-art.test.ts`，实现记录见
  [v3-art-integration-notes.md](./v3-art-integration-notes.md)。

## 附录：v3 角色样板（水浒六人，2026-12-31）

> 状态：**六人 Q 版行走精灵已确认并接入运行时（2026-12-31）**；攻击/被攻击/高兴/沮丧
> 动作条尚未接入玩法触发。当前按用户要求先做宋江、李逵、武松、孙二娘、扈三娘、潘金莲
> 这 6 人的 3D 精灵，其余 9 人目前补了正面参考图并已生成了 Q 版头像，3D 精灵后续再补。
> 六人共 **1152 帧**、**240 条帧条**，全部校验 **0 错误**。
> 旧六套行走精灵备份在 `art-source/runtime-backup/2026-12-31/`；其余 9 位旧角色素材仍在。

- **3D 卡通人物**：Blender 程序化建模，黑描边、卡通道具与服装，每名角色三张 2D 参考
  （`人物设计图/<角色名>-{正面,侧面,背面}.png`）。六人造型：
  - 宋江 `songjiang`：黑纱幞头与帽带、紫眼、八字胡/山羊胡、黑官袍、白内领、金带扣、黑靴。
  - 李逵 `likui`：红脸、金眉、浓须、乱发高髻、黑短袍红边、红腰带、赤膊红拳、灯笼裤黑靴。
  - 武松 `wusong`：披肩长发、金色双角头箍、大念珠、炭黑长袍、灰袖口灰腰带、黑靴。
  - 孙二娘 `sunerniang`：高髻红花、红棕短袍、白内领、彩条腰带、灯笼裤、白袜黑布鞋。
  - 扈三娘 `husanniang`：红盔金翼红缨、红金铠甲、金肩甲、腰带圆徽、红披风、黑裤金护膝红靴。
  - 潘金莲 `panjinlian`：双层高髻、白花木簪、蓝袍、奶油色流苏披肩、深蓝腰带、长裙、黑布鞋。
- **行走**：8 方向 × 5 帧，`{id}-{direction}.png`，640×192，帧 0 待机、帧 1–4 行走；
  4× 源为 512×768，脚底锚点 `(64,177)`，透明底，无地面和长投影。
- **额外动作**：每个角色每个动作 8 方向各一条帧条，`{id}-{action}-{direction}.png`：
  - `attack` 攻击：5 帧，640×192，单次播放；六人目前都是空手推掌，无武器。
  - `hit` 被攻击：4 帧，512×192，单次播放；后仰甩臂、轻跳回稳。
  - `happy` 高兴：5 帧，640×192，可循环；小跳、双臂张开。
  - `sad` 沮丧：5 帧，640×192，可循环；低头含胸、左右轻晃。
- **比例**：五个新角色按 2D 参考的全身高度比例整体缩放（宋江为 1.0；李逵 0.9448、
  武松 1.0117、孙二娘 0.9493、扈三娘 0.9666、潘金莲 0.9477），脚底锚点不变。
  扈三娘因披风/头翼较宽，受击动作的躯干、头和手臂幅度乘 0.65，避免侧向甩拳裁切。
- **校验**：`artifacts/chibi/{id}-validation.txt`，六个角色各 192 帧、40 条帧条、
  0 错误；合计 1152 帧、240 条。4× 画面无裁切，1× 可见内容不贴边，每条帧条与 4× 源逐帧一致。
- **游戏头像**：15 位角色已全部按 Q 版正面参考换成 512×512 头肩头像
  （`public/avatars/characters/{id}.webp`，深绿底 RGB WebP）；大富翁在用 6 位，
  其余 9 位供斗地主和麻将复用。15 人旧头像备份、生成脚本
  `art-source/build_q_avatars.py` 和预览见 `art-source/avatars/`、`artifacts/avatars/`。
- **当前限制**：攻击/被攻击/高兴/沮丧动作条未接入玩法触发；没有面部表情切换；
  没有星星、乌云、掌风等特效；没有烘入武器；
  动作由 `art-source/chibi_v3.py` / `chibi_roster.py` 的姿态表驱动，尚未烘成 Blender
  Action/NLA；运行时的动作播放逻辑未实现。
- **交付位置**：`public/art/incoming/sprites/`，不覆盖旧素材；预览与六人合照在
  `artifacts/chibi/`；合并包为 `artifacts/chibi/roster-6-sprites.zip`。
  技术细节、重建命令和待确认事项见
  [art-source/README-chibi.md](../art-source/README-chibi.md)。
