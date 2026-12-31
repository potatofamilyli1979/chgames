# 角色 v3：3D 卡通描边精灵（宋江、李逵、武松、孙二娘、扈三娘、潘金莲）

> 状态：**六人 Q 版行走精灵已确认并接入运行时（2026-12-31）**；攻击/被攻击/高兴/沮丧
> 四动作帧条已交付并校验，但**尚未接入玩法触发**。当前按用户要求先做这 6 人，
> 其余 9 人后续再补。
>
> 六人共 **1152 帧**、**240 条帧条**，全部校验 0 错误，放在
> `public/art/incoming/sprites/`。运行时**行走精灵**已替换为 Q 版：
> `public/sprites/{id}-{direction}.webp`；旧六套 48 张备份在
> `art-source/runtime-backup/2026-12-31/`。六人的游戏头像已按用户要求替换为 Q 版
> 正面头肩裁切；同一套头像后来扩展到全部 15 位角色（见下文“游戏头像”）。
>
> 游戏角色池现已**只保留这 6 人**，其余 9 人从角色数据和选择页移除（旧素材保留在
> 磁盘但不使用）；棋子行走速度为**每秒 2 格**（每格 500ms）。当前对局显示 Q 版
> 行走精灵；四动作尚未接入。

## 参考图

六人的 2D 参考都在 `人物设计图/`，每人三张：

```text
人物设计图/宋江-正面.png    人物设计图/宋江-侧面.png    人物设计图/宋江-背面.png
人物设计图/李逵-正面.png    人物设计图/李逵-侧面.png    人物设计图/李逵-背面.png
人物设计图/武松-正面.png    人物设计图/武松-侧面.png    人物设计图/武松-背面.png
人物设计图/孙二娘-正面.png  人物设计图/孙二娘-侧面.png  人物设计图/孙二娘-背面.png
人物设计图/扈三娘-正面.png  人物设计图/扈三娘-侧面.png  人物设计图/扈三娘-背面.png
人物设计图/潘金莲-正面.png  人物设计图/潘金莲-侧面.png  人物设计图/潘金莲-背面.png
```

宋江最早提供的副本仍在 `art-source/references/songjiang/{front,side,back}.png`。

## 源文件

| 文件 | 内容 |
| --- | --- |
| `chibi_v3.py` | 共享角色库：卡通材质、球/放样/带子、反向描边外壳、宋江模型、傀儡骨架、动作姿态表、正交舞台和 4× 渲染 |
| `chibi_roster.py` | 多角色库：可复用 `Builder`、头部/眼睛/眉毛/嘴/花朵/靴子等部件、李逵/武松/孙二娘/扈三娘/潘金莲五个模型 |
| `render_chibi.py` | Blender 总驱动：按 `CHIBI_CHARACTER` 重建角色、渲染全部 4× 帧并保存 `.blend` |
| `process_chibi_sprites.py` | Pillow 合成：4× 帧 → 128×192、40 条帧条、预览/GIF、逐帧校验 |
| `make_roster_preview.py` | 生成六人合照、四动作总览和总交付 zip |
| `changan-chibi-v3.blend` | 宋江角色舞台（原样板文件名），存为待机姿态 |
| `changan-chibi-songjiang.blend` | 宋江的同内容备用文件名，六人统一命名用 |
| `changan-chibi-{likui,wusong,sunerniang,husanniang,panjinlian}.blend` | 其余五人的角色舞台 |
| `../artifacts/renders-chibi/<id>/` | 每人的 192 张 512×768 4× 源帧 |

旧 `changan-base.blend`、`changan-buildings-v3.blend` 等建筑文件未改动。

## 六人造型要点

| 角色 | id | 3D 造型要点 |
| --- | --- | --- |
| 宋江 | `songjiang` | 黑纱幞头、帽带、紫眼、八字胡与山羊胡、黑官袍、白内领、金带扣、黑靴 |
| 李逵 | `likui` | 红脸、金色眉、黑色金眉须、狂乱头发与高发髻、黑短袍红边、红腰带、赤膊红拳头、灯笼裤、黑靴；无武器 |
| 武松 | `wusong` | 披肩长发、金色双角头箍、大念珠、炭黑长袍、灰色袖口和腰带、黑靴；无武器 |
| 孙二娘 | `sunerniang` | 高发髻、红花、红棕短袍、白内领、彩条腰带、灯笼裤、白袜、黑布鞋；无武器 |
| 扈三娘 | `husanniang` | 红盔、金色翼饰、红缨、红金铠甲、金肩甲、腰带圆徽、红披风、黑裤、金护膝、红靴；无武器 |
| 潘金莲 | `panjinlian` | 双层高发髻、白花、木簪、蓝袍、奶油色流苏披肩、深蓝腰带、长裙、浅蓝裙边、黑布鞋；无武器 |

五个新角色都按 **2D 参考的全身高度比例**整体缩放（以宋江为 1.0）：
李逵 `0.9448`、武松 `1.0117`、孙二娘 `0.9493`、扈三娘 `0.9666`、
潘金莲 `0.9477`。缩放作用于根节点，脚底仍在原锚点；1× 可见高度分别为
宋江 156.75、李逵 146.75、武松 139.75、孙二娘 150.00、扈三娘 155.25、
潘金莲 151.50px，顺序和 2D 参考一致。若后期要求统一身高，可以再改基准。
扈三娘因披风和头翼较宽，受击动作的躯干/头/手臂幅度由 `pose_scales` 收到约 0.65，
避免侧向甩拳顶出 128 宽画面；其余五人使用共享动作的原始幅度。

## 游戏头像（Q版正面，15人）

15 位水浒角色的游戏内头像已按用户要求，从 `人物设计图/<角色名>-正面.png` 截取头肩部分，
覆盖到 `public/avatars/characters/{id}.webp`。大富翁当前只使用其中 6 位；全部 15 张同时
用于斗地主和麻将：

- **规格**：512×512、RGB、WebP（质量 92）；沿用与旧头像相近的深绿径向渐变底。
- **构图**：按皮肤像素定位脸中心，头部宽度约占画幅 67%，顶部留 10%，
  头饰/发髻完整保留，底部带到肩部与衣领。
- 15 人旧头像备份：`art-source/avatars/original/`；新头像 512 PNG 源：
  `art-source/avatars/q/`；裁切记录：`art-source/avatars/q-avatar-crops.txt`。
- 生成命令：`python3 art-source/build_q_avatars.py`（需要 Pillow、numpy）。脚本还会把
  15 张运行时 WebP 同步到 `doudizhu/public/avatars/characters/` 和
  `mahjong/public/avatars/characters/`，并把 1024×1024 Q 版源图写入
  `doudizhu/sources/avatars/`。
- 预览：`artifacts/avatars/q-avatars-square.png`、`q-avatars-hero.png`、
  `q-avatars-circle.png`、`q-avatars-old-vs-new.png`；真实游戏页面截图：
  `artifacts/avatars/in-game-character-select.png`。
- 本轮没有改头像的 CSS 容器：512×512 方图在圆形小头像、方形角色卡和 3:4 肖像卡里
  都能正常裁切。若需要透明底或另一套背景，可以再出一版。

## 运行时接入（2026-12-31）

- `art-source/build_runtime_assets.py` 把六人 8 方向行走 PNG 转成 WebP，写入
  `public/sprites/{id}-{direction}.webp`；转换报告在
  `artifacts/runtime-assets-v3.txt`。旧六套 48 张备份在
  `art-source/runtime-backup/2026-12-31/public/sprites/`。
- 路径和加载逻辑沿用旧接口（`src/ui/sprites.ts` 的 `.webp`），因此六人行走精灵在
  对局中直接生效；游戏仍只为上场 4 人预加载 8 个方向（32 张）。
- 运行时显示为 84×126，脚底锚点仍为源帧 `(64,177)`；与旧精灵的游戏内 2× 合成对比见
  `artifacts/chibi/roster-6-old-vs-new-walk.png` 与 `.gif`。
- **尚未接入**：`{id}-{action}-{direction}.png` 四动作未进入游戏。后续需要给
  `src/ui/sprites.ts` 增加动作 URL、帧数和循环信息，让 `src/ui/isoRenderer.ts` 的
  `drawToken` 能画动作帧，并在攻击/受击/情绪等玩法事件里触发。目前对局没有这些事件。

## 渲染规格

- 8 个方向：`down`、`down-right`、`right`、`up-right`、`up`、`up-left`、
  `left`、`down-left`。
- 单帧 **128×192 RGBA**，透明底；没有地面、没有长投影，运行时自己画阴影与座位环。
- 脚底锚点 **(64, 177)**；模型双脚之间有空隙，所以锚点像素的 alpha 不总是 255，
  这是允许的，锚点仍是脚底位置。
- 4× 源帧 512×768，交给 Pillow LANCZOS 缩到 128×192。
- 相机：正交 `ChibiCam`，`ORTHO_SCALE = 0.8904`，`CAM_Z = 0.56345`，
  `sensor_fit = "HORIZONTAL"`，位于 `(0, -6, CAM_Z)`，X 轴旋转 90°。
  比最初测试镜头宽 5%，脚底固定在锚点；既给攻击前伸、受击甩臂和高兴跳跃留画幅，
  又让多数角色在 1× 下约 150–157px 高，接近旧精灵。
- 卡通着色：Diffuse → Shader to RGB → 两段常量 ColorRamp + 自发光；眼睛细节为平面色。
  所有主要部件都有反向外壳描边，灯光不投影。

## 交付规格

每人 8 个方向。行走沿用旧文件名：

```text
public/art/incoming/sprites/{id}-{direction}.png      640x192（5 帧）
```

额外动作使用“角色-动作-方向”：

| 动作 | 中文 | 帧数 | 单条尺寸 | 播放 | 当前说明 |
| --- | --- | --- | --- | --- | --- |
| `attack` | 攻击 | 5 | 640×192 | 单次 | 双臂向前推掌；六人都没有烘入武器 |
| `hit` | 被攻击 | 4 | 512×192 | 单次 | 后仰、甩臂、轻跳后回稳 |
| `happy` | 高兴 | 5 | 640×192 | 循环 | 小跳、双臂张开、身体上下弹动 |
| `sad` | 沮丧 | 5 | 640×192 | 循环 | 低头含胸、左右轻晃 |

```text
public/art/incoming/sprites/{id}-{action}-{direction}.png
```

- 每个角色：8 条行走 + 32 条动作 = 40 条；6 人共 240 条。
- 每角色 192 帧：行走 40 + 攻击 40 + 被攻击 32 + 高兴 40 + 沮丧 40；6 人共 1152 帧。
- 帧 0 就是该动作的第一帧（行走仍是帧 0 待机、帧 1–4 行走）。
- 目前没有烘死星星、乌云、掌风等特效；若要加，需要先决定由代码画还是烘进精灵。
- 目前没有切换面部表情；高兴/沮丧只用肢体、头部和配饰动态表现。
- 动作是姿态表驱动的（`ACTION_POSES` / `ACTION_SPECS`），没有在 `.blend` 里烘成
  Action/NLA。需要的话可以再烘焙成 Blender 时间线。
- 所有角色的动作帧都可以循环扫描；实际接入时建议：攻击 12fps、受击 12fps、
  高兴 10fps、沮丧 8fps，行走约 8–10fps（这些帧率尚待确认）。

## 校验与预览

- 每人一份校验：`artifacts/chibi/{id}-validation.txt`。
  当前六份都是 **0 错误**。校验项：帧尺寸/透明、每条与 4× 源逐帧一致、4× 不裁切、
  1× 可见内容（alpha>8）不贴边、alpha 范围完整。锚点 alpha 可为 0（两脚之间），
  只记录不报错。
- 逐人预览在 `artifacts/chibi/`（`{id}` 取六人 id）：
  - `{id}-8dir-preview.png`：行走 8 方向
  - `{id}-walk-preview.png`、`{id}-walk-down.gif`：行走循环
  - `{id}-reference-vs-3d.png`：参考三视图与模型对照
  - `{id}-actions-down-preview.png`：四个动作逐帧（正面）
  - `{id}-actions-8dir-preview.png`：四个动作 × 8 方向关键帧
  - `{id}-action-{attack,hit,happy,sad}-down.gif`：四个动作预览
- 六人合并预览：
  - `roster-6-lineup.png`：六人待机合照
  - `roster-6-actions.png`：六人 × 四动作关键帧
  - `roster-6-old-vs-new-walk.png` / `.gif`：旧行走精灵与 Q 版精灵在游戏内尺寸下的对比
- 下载包：
  - `artifacts/chibi/roster-6-sprites.zip`：240 条帧条、六人全部预览、6 份校验、
    6 个 `.blend`、6 个新头像、头像预览和本说明
  - `artifacts/chibi/songjiang-sprites-sample.zip`：最早的宋江单人样板包

## 重新生成

在仓库根目录执行。单人：

```bash
CHIBI_CHARACTER=likui /usr/bin/blender -b --factory-startup --python art-source/render_chibi.py
CHIBI_CHARACTER=likui python3 art-source/process_chibi_sprites.py
```

只重渲染一部分（例如受击）：

```bash
CHIBI_CHARACTER=likui CHIBI_PARTS=hit /usr/bin/blender -b --factory-startup --python art-source/render_chibi.py
CHIBI_CHARACTER=likui python3 art-source/process_chibi_sprites.py
```

六人全部：

```bash
for id in songjiang likui wusong sunerniang husanniang panjinlian; do
  CHIBI_CHARACTER=$id /usr/bin/blender -b --factory-startup --python art-source/render_chibi.py
  CHIBI_CHARACTER=$id python3 art-source/process_chibi_sprites.py
done
python3 art-source/make_roster_preview.py
```

`CHIBI_PARTS` 可填 `walk,attack,hit,happy,sad` 的任意逗号子集。驱动结束时会把
`changan-chibi-{id}.blend` 保存到待机姿态；宋江还会保留原样板文件名
`changan-chibi-v3.blend`。当前已实现 `songjiang`、`likui`、`wusong`、
`sunerniang`、`husanniang`、`panjinlian` 六个构建器；其余 9 人已补齐正面参考图用于
Q 版头像，3D 精灵还需要侧面/背面参考图与建模，后续再补。

## 后续可选

1. 六人的行走造型、比例、描边、配色与接入已确认；若想再调身高或脚底偏移，可继续微调。
2. 动作规格：8 方向是否都要；攻击 5 帧、被攻击 4 帧、高兴/沮丧 5 帧是否合适；
   高兴和沮丧是循环播放还是单次播放；各动作默认帧率。
3. 攻击方式：目前六人都没有武器，攻击是空手推掌。是否要李逵板斧、武松戒刀、
   扈三娘双刀等各自兵器/招式？如需武器，要额外建模并重渲染动作。
4. 特效与表情：是否需要把高兴的星星、沮丧的乌云、攻击的掌风做进精灵，还是
   由游戏代码叠加；是否需要高兴闭眼笑、沮丧垂眉等表情变化。
5. 参考图：6 人的 3D 精灵已完成；其余 9 人的正面参考图已用于生成 Q 版头像，3D 精灵
   待后续补齐侧面/背面参考图与建模。

行走精灵已按上述方式接入；四动作若后续要接入，需要：

- `src/ui/sprites.ts` 增加动作帧条 URL 与动作帧数/循环信息；
- `src/ui/isoRenderer.ts` 的 `drawToken` 能按当前朝向画动作帧，动作期间暂停行走；
- 按动作时长返回待机/行走；打包时把 PNG 转成与旧素材相同的 WebP。
- 运行时测试需要覆盖精灵加载、动作触发、缺失回退和朝向选择。

行走运行时已接入；四动作的 URL/帧数/触发逻辑与测试尚未开始。
