# 长安大富翁 v3 美术工程（唐式精细建模）

本目录是 v3 程序化建筑/高件的源工程。用户已确认 v3 的唐式精细风格并确认接入
（2026-12-31）。运行时会读取由 `art-source/build_runtime_assets.py` 从
`public/art/incoming/*-v3/` 转换出的 WebP；当前接入与尚未完成的事项见文末。

## 源文件

| 文件 | 内容 |
| --- | --- |
| `buildings_v3.py` | v3 基础建模库：材质、曲面屋顶（歇山/庑殿/悬山/攒尖）、瓦垄、斗拱、柱、直棂窗、版门、台基、踏道、栏杆、平坐、鸱尾、塔刹、亭、树、舟等 |
| `landmarks_v3.py` | 八处名胜 L1–L4：大雁塔、小雁塔、大明宫、兴庆宫、大唐西市、东市、曲江池、青龙寺 |
| `generic_v3.py` | 通用建筑 L1–L4：商铺、楼阁、寺观、名胜大盘 |
| `props_lib_v3.py` | 高件共享库：马、货车、箱笼、算盘税桌、天平、铁笼/栏杆、岩石、芦苇、灯具、石台基等 |
| `props_v3.py` | 10 个景区高件：松、槐、柳、石组、芦苇、小亭、水榭、小桥、石灯、香炉 |
| `corners_v3.py` | 4 个角点地标：驿站、税关、监牢、庙会 |

## Blender 工程

- `changan-buildings-v3.blend`：建筑工作文件。保留旧的 `changan-base.blend` 不动。
- `changan-corner-props-v3.blend`：四角与高件目录文件。每个资产一个集合
  （`corner-*` / `prop-*`），`v3_lights` 为太阳光；默认只显示 `corner-start`，
  在 Outliner 里切换集合的眼睛图标即可检查其它资产。

## 相机与导出约定

- 同一台 `CamBldg`（正交，`ortho_scale=1.6970562934875488`，位置
  `(-6.123723983764648, -6.123723983764648, 5.0)`，欧拉角 `(60°, 0, -45°)`，
  `shift_y=0.4895828068256378`），768×896 渲染，Eevee，透明胶片。
- 4× 屏幕投影：
  `x = 384 + 320·(xw - yw)`，
  `y = 824 - 160·(xw + yw) - 391.92·zw`。
- 成图统一用 Pillow LANCZOS 缩到 **192×224 RGBA**。锚点：
  **1× (96, 206)**，4× 为 (384, 824)。
- 建筑、角点、高件均不带文字、价格、等级点和烘死的棋盘地面。高件不带地面菱形；
  桥与芦苇自带少量水面/泥根，保证锚点不透明。

## 已导出的样片（`public/art/incoming/`）

- `buildings-v3/`：民居、商铺、楼阁、寺观、名胜大盘 5 类 × L1–L4（20 帧）+
  八景 × L1–L4（32 帧）+ 20 帧横条。
- `corners-v3/`：`changan-{start,tax,jail,event}.png` + 4 帧横条。
- `props-v3/`：`tree-pine`、`tree-huai`、`tree-willow`、`rock-group`、`reeds`、
  `pavilion-small`、`waterside-pavilion`、`bridge-small`、`stone-lantern`、
  `incense-burner`，共 10 帧 + 10 帧横条。

4× 源渲染在 `artifacts/renders-v3/`（66 帧全部齐备，含民居 L1–L4 的
`house-L*@4x.png`）；预览与对比图在 `artifacts/`：

- `changan-majors-v3-progression.png`、`changan-majors-v3-preview.png`
- `changan-generics-v3-preview.png`、`house-v3-preview.png`
- `changan-corners-v3-preview.png`、`changan-corners-v3-compare.png`
- `changan-props-v3-preview.png`、`changan-props-v3-compare-{1,2}.png`

全量校验：`python3 art-source/validate_v3_assets.py`。当前 **66/66** 帧通过
尺寸、透明底、锚点、4× 边界和横条一致性检查；每张 1× 成图都与对应 4× 源的
LANCZOS 缩图逐像素一致。机器可读清单在 `art-source/v3-art-manifest.json`，
完整报告在 `artifacts/v3-full-validation.txt`；更早的四角/高件专项记录在
`artifacts/props-corners-v3-validation.txt`。

四角为了把台基平台重新居中到锚点 (96,206)，整体前移后**台基最低层前沿**会贴到
4× 画幅底边（1× 约 3–5px 收边）；主体、锚点与顶部均完整，旧角点 bbox 也同样贴底。
若要求完全不裁切，可把台基前沿略收短后再导出，但视觉重心会略微偏左上。

接入已按 `docs/v3-art-integration-notes.md` 实施；该文同时保留运行时的资源路径、
帧顺序和未做事项。

## 当前状态（2026-12-31）

- 用户已确认 v3 的建筑风格（精细度、比例和配色）。
- **已接入运行时**：通用建筑 20 帧写入 `public/buildings/changan.webp`；八景 32 帧、
  四角 4 帧、高件 10 帧写入 `public/art/changan/`；空棋盘底图写入
  `public/maps/changan-base.webp`。被替换的旧长安建筑表与六人旧精灵备份在
  `art-source/runtime-backup/2026-12-31/`。
- 接入顺序与代码落点见 `docs/v3-art-integration-notes.md`：通用 20 帧 → 八景独立帧 →
  四角/高件加载与 `sortY` 遮挡 → 南侧前景淡出、人物置顶 → 文档和集成测试。
  前四项已完成；南侧前景淡出与人物置顶尚未做，目前依靠 `sortY` 排序。
- 其他七城仍使用旧 `public/buildings/<city>.webp`；本次只替换长安。
- 四角台基前沿在 1× 下约 3–5px 贴底，源稿特性；本次没有在运行时裁图。
- 角色重制另见 `art-source/README-chibi.md`；宋江等六人的 Q 版行走精灵已接入运行时，
  攻击/被攻击/高兴/沮丧四动作仍未接入玩法触发。
