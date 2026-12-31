#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Build the fifteen in-game Q-version avatars from the front references.

For each of the fifteen characters the face is located from the skin mask, the
square crop is sized from the head width (head occupies ~67% of the square)
and given 10% headroom.  A dark-green radial background matching the original
avatar set is composited in, then the 512x512 result is written to
``public/avatars/characters/{id}.webp``.  The same crops are also written as
15 1024x1024 source PNGs for 斗地主 (``doudizhu/sources/avatars``) and the
512x512 WebPs are copied to 斗地主 and 麻将's runtime avatar directories.

The original avatar files are kept in ``art-source/avatars/original/`` so the
change can be reviewed or reverted.  The generated PNG sources and preview
sheets live under ``art-source/avatars/`` and ``artifacts/avatars/``.
"""
from __future__ import annotations

import shutil
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parent.parent
REF_DIR = ROOT / "人物设计图"
INGAME_DIR = ROOT / "public" / "avatars" / "characters"
SOURCE_DIR = ROOT / "art-source" / "avatars" / "q"
BACKUP_DIR = ROOT / "art-source" / "avatars" / "original"
PREVIEW_DIR = ROOT / "artifacts" / "avatars"
DOUDIZHU_AVATAR_DIR = ROOT.parent / "doudizhu" / "public" / "avatars" / "characters"
MAHJONG_AVATAR_DIR = ROOT.parent / "mahjong" / "public" / "avatars" / "characters"
DOUDIZHU_SOURCE_DIR = ROOT.parent / "doudizhu" / "sources" / "avatars"
FONT = "/usr/share/fonts/opentype/SourceHanSansCN/Source Han Sans CN Bold.otf"

CHARACTERS = [
    ("songjiang", "宋江"),
    ("likui", "李逵"),
    ("wusong", "武松"),
    ("linchong", "林冲"),
    ("luzhishen", "鲁智深"),
    ("shiqian", "时迁"),
    ("wuyong", "吴用"),
    ("wudalang", "武大郎"),
    ("sunerniang", "孙二娘"),
    ("husanniang", "扈三娘"),
    ("panjinlian", "潘金莲"),
    ("wangpo", "王婆"),
    ("gudasao", "顾大嫂"),
    ("yanpoxi", "阎婆惜"),
    ("lishishi", "李师师"),
]

HEAD_FRACTION = 0.67
TOP_MARGIN = 0.10
OUTPUT_SIZE = 512
HIGH_RES_SIZE = 1024
WEBP_QUALITY = 92

FOREST_BG = (22, 42, 36)
GOLD = (235, 225, 202)


def font(size: int):
    return ImageFont.truetype(FONT, size)


def skin_center(arr: np.ndarray, top: int, height: int) -> float:
    back = arr[: top + int(height * 0.45)]
    r = back[:, :, 0].astype(int)
    g = back[:, :, 1].astype(int)
    b = back[:, :, 2].astype(int)
    a = back[:, :, 3]
    normal = ((a > 200) & (r > 150) & (g > 90) & (g < 235) & (b > 60)
              & (b < 210) & (r > g) & (g >= b - 10) & (r - b > 20))
    red = ((a > 200) & (r > 150) & (g < 150) & (b < 130)
           & (r > g + 55))
    ys, xs = np.where(normal | red)
    if len(xs) == 0:
        raise RuntimeError("no skin pixels found")
    return float(xs.mean())


def make_background(size: int) -> Image.Image:
    s = size
    yy, xx = np.mgrid[0:s, 0:s].astype(np.float32)
    cx, cy = s * 0.50, s * 0.40
    rr = np.sqrt(((xx - cx) / (s * 0.62)) ** 2
                 + ((yy - cy) / (s * 0.62)) ** 2)
    t = np.clip(rr, 0.0, 1.0)[..., None]
    c0 = np.array([51, 88, 73], dtype=np.float32)
    c1 = np.array([30, 57, 48], dtype=np.float32)
    c2 = np.array([21, 43, 36], dtype=np.float32)
    mid = 0.62
    col = np.where(
        t < mid, c0 + (c1 - c0) * (t / mid),
        c1 + (c2 - c1) * ((t - mid) / (1.0 - mid)),
    )
    glow = np.exp(-(((xx - s * 0.50) / (s * 0.30)) ** 2
                    + ((yy - s * 0.30) / (s * 0.28)) ** 2))
    col = col + (np.array([95, 77, 38], dtype=np.float32) - col) * (
        glow[..., None] * 0.10
    )
    col = col * (1.0 - 0.08 * (yy / s))[..., None]
    return Image.fromarray(np.clip(col, 0, 255).astype(np.uint8), "RGB").convert(
        "RGBA"
    )


def make_avatar(cid: str, name: str) -> dict:
    src = Image.open(REF_DIR / f"{name}-正面.png").convert("RGBA")
    arr = np.array(src)
    alpha = arr[:, :, 3]
    yy, xx = np.where(alpha > 16)
    bbox = (int(xx.min()), int(yy.min()), int(xx.max()) + 1, int(yy.max()) + 1)
    top, bottom = bbox[1], bbox[3]
    height = bottom - top
    region = alpha[top:top + int(height * 0.35), :]
    ry, rx = np.where(region > 16)
    head_width = int(rx.max()) - int(rx.min()) + 1
    cx = skin_center(arr, top, height)
    side = head_width / HEAD_FRACTION
    side_px = int(round(side))
    left = int(round(cx - side / 2.0))
    top_crop = int(round(bbox[1] - TOP_MARGIN * side))

    canvas = Image.new("RGBA", (side_px, side_px), (0, 0, 0, 0))
    sx0, sy0 = max(0, left), max(0, top_crop)
    sx1 = min(src.width, left + side_px)
    sy1 = min(src.height, top_crop + side_px)
    if sx1 > sx0 and sy1 > sy0:
        canvas.alpha_composite(
            src.crop((sx0, sy0, sx1, sy1)),
            (sx0 - left, sy0 - top_crop),
        )
    background = make_background(side_px)
    background.alpha_composite(canvas)
    composite = background.convert("RGB")
    avatar = composite.resize((OUTPUT_SIZE, OUTPUT_SIZE), Image.LANCZOS)
    source_avatar = composite.resize((HIGH_RES_SIZE, HIGH_RES_SIZE), Image.LANCZOS)
    return {
        "id": cid,
        "name": name,
        "avatar": avatar,
        "source_avatar": source_avatar,
        "bbox": bbox,
        "head_width": head_width,
        "side": side_px,
        "left": left,
        "top": top_crop,
        "center_x": cx,
    }


def preview_squares(avatars) -> Image.Image:
    cell, gap, margin, top = 256, 16, 18, 52
    cols = 5
    rows = (len(avatars) + cols - 1) // cols
    sheet = Image.new(
        "RGBA",
        (margin * 2 + cols * cell + (cols - 1) * gap,
         top + rows * (cell + 36) + (rows - 1) * gap + margin),
        FOREST_BG + (255,),
    )
    d = ImageDraw.Draw(sheet)
    d.text((margin, 20), "水浒十五人 · Q版头像 · 方形角色卡",
           font=font(24), fill=GOLD, anchor="lm")
    for i, a in enumerate(avatars):
        r, c = divmod(i, cols)
        x = margin + c * (cell + gap)
        y = top + r * (cell + 36 + gap)
        sheet.alpha_composite(
            a["avatar"].resize((cell, cell), Image.LANCZOS).convert("RGBA"),
            (x, y),
        )
        d.text((x + cell // 2, y + cell + 16), f"{a['name']}  {a['id']}",
               font=font(18), fill=GOLD, anchor="mm")
    return sheet


def preview_hero(avatars) -> Image.Image:
    cw, ch = 150, 200
    gap, row_gap, margin, top = 12, 12, 18, 52
    cols = 5
    rows = (len(avatars) + cols - 1) // cols
    sheet = Image.new(
        "RGBA",
        (margin * 2 + cols * cw + (cols - 1) * gap,
         top + rows * (ch + 38) + (rows - 1) * row_gap + margin),
        FOREST_BG + (255,),
    )
    d = ImageDraw.Draw(sheet)
    d.text((margin, 20), "3:4 肖像卡中实际显示的中央 75%",
           font=font(24), fill=GOLD, anchor="lm")
    for i, a in enumerate(avatars):
        r, c = divmod(i, cols)
        x = margin + c * (cw + gap)
        y = top + r * (ch + 38 + row_gap)
        central = a["avatar"].crop((64, 0, 448, 512)).resize(
            (cw, ch), Image.LANCZOS
        ).convert("RGBA")
        sheet.alpha_composite(central, (x, y))
        d.text((x + cw // 2, y + ch + 16), a["name"],
               font=font(18), fill=GOLD, anchor="mm")
    return sheet


def preview_circles(avatars) -> Image.Image:
    cell, gap, margin, top = 96, 16, 18, 52
    cols = 5
    rows = (len(avatars) + cols - 1) // cols
    sheet = Image.new(
        "RGBA",
        (margin * 2 + cols * cell + (cols - 1) * gap,
         top + rows * (cell + 34) + (rows - 1) * gap + margin),
        FOREST_BG + (255,),
    )
    d = ImageDraw.Draw(sheet)
    d.text((margin, 20), "圆形小头像（42px 显示效果的放大预览）",
           font=font(24), fill=GOLD, anchor="lm")
    mask = Image.new("L", (cell, cell), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, cell - 1, cell - 1), fill=255)
    for i, a in enumerate(avatars):
        r, c = divmod(i, cols)
        x = margin + c * (cell + gap)
        y = top + r * (cell + 34 + gap)
        thumb = a["avatar"].resize((cell, cell), Image.LANCZOS).convert("RGBA")
        sheet.paste(thumb, (x, y), mask)
        d.text((x + cell // 2, y + cell + 16), a["name"],
               font=font(18), fill=GOLD, anchor="mm")
    return sheet


def old_vs_new(avatars) -> Image.Image:
    cell, pair_gap, col_gap, row_gap = 132, 8, 18, 12
    cols = 5
    rows = (len(avatars) + cols - 1) // cols
    pair_w = cell * 2 + pair_gap
    row_h = 16 + cell + 26
    margin, top = 18, 52
    sheet = Image.new(
        "RGBA",
        (margin * 2 + cols * pair_w + (cols - 1) * col_gap,
         top + rows * row_h + (rows - 1) * row_gap + margin),
        FOREST_BG + (255,),
    )
    d = ImageDraw.Draw(sheet)
    d.text((margin, 18), "旧头像与新 Q 版头像对照",
           font=font(24), fill=GOLD, anchor="lm")
    for i, a in enumerate(avatars):
        r, c = divmod(i, cols)
        x = margin + c * (pair_w + col_gap)
        y = top + r * (row_h + row_gap)
        d.text((x + cell // 2, y + 8), "旧", font=font(14),
               fill=GOLD, anchor="mm")
        d.text((x + cell + pair_gap + cell // 2, y + 8), "新 Q版", font=font(14),
               fill=GOLD, anchor="mm")
        old_path = BACKUP_DIR / f"{a['id']}.webp"
        if old_path.exists():
            old = Image.open(old_path).convert("RGBA").resize(
                (cell, cell), Image.LANCZOS
            )
            sheet.alpha_composite(old, (x, y + 16))
        sheet.alpha_composite(
            a["avatar"].resize((cell, cell), Image.LANCZOS).convert("RGBA"),
            (x + cell + pair_gap, y + 16),
        )
        d.text((x + pair_w // 2, y + 16 + cell + 15), a["name"],
               font=font(18), fill=GOLD, anchor="mm")
    return sheet


def main() -> None:
    SOURCE_DIR.mkdir(parents=True, exist_ok=True)
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    PREVIEW_DIR.mkdir(parents=True, exist_ok=True)
    INGAME_DIR.mkdir(parents=True, exist_ok=True)

    avatars = []
    for cid, name in CHARACTERS:
        current = INGAME_DIR / f"{cid}.webp"
        backup = BACKUP_DIR / f"{cid}.webp"
        if not backup.exists():
            if not current.exists():
                raise SystemExit(f"missing current avatar {current}")
            shutil.copy2(current, backup)
        info = make_avatar(cid, name)
        avatars.append(info)

    lines = [
        "Q版头像生成记录",
        f"head_fraction={HEAD_FRACTION}, top_margin={TOP_MARGIN}, "
        f"output={OUTPUT_SIZE}x{OUTPUT_SIZE}, webp_quality={WEBP_QUALITY}",
        "",
    ]
    for a in avatars:
        avatar = a["avatar"]
        if avatar.size != (OUTPUT_SIZE, OUTPUT_SIZE) or avatar.mode != "RGB":
            raise RuntimeError(f"{a['id']}: wrong avatar size/mode")
        source_path = SOURCE_DIR / f"{a['id']}.png"
        avatar.save(source_path)
        out_path = INGAME_DIR / f"{a['id']}.webp"
        avatar.save(out_path, "WEBP", quality=WEBP_QUALITY, method=6)
        if DOUDIZHU_SOURCE_DIR.is_dir():
            a["source_avatar"].save(DOUDIZHU_SOURCE_DIR / f"{a['id']}.png")
        if out_path.stat().st_size <= 1000:
            raise RuntimeError(f"{a['id']}: avatar file too small")
        lines.append(
            f"{a['id']:11s} {a['name']}  bbox={a['bbox']} "
            f"head_width={a['head_width']} side={a['side']} "
            f"left={a['left']} top={a['top']} center_x={a['center_x']:.1f} "
            f"bytes={out_path.stat().st_size}"
        )
        print(lines[-1])

    for label, target in (
        ("doudizhu", DOUDIZHU_AVATAR_DIR),
        ("mahjong", MAHJONG_AVATAR_DIR),
    ):
        if not target.is_dir():
            print(f"skip {label}: missing {target}")
            continue
        for a in avatars:
            shutil.copy2(
                INGAME_DIR / f"{a['id']}.webp",
                target / f"{a['id']}.webp",
            )
        print(f"synced {len(avatars)} avatars to {target}")
    if DOUDIZHU_SOURCE_DIR.is_dir():
        print(f"updated {len(avatars)} 1024-source PNGs in {DOUDIZHU_SOURCE_DIR}")

    sheets = {
        "q-avatars-square.png": preview_squares(avatars),
        "q-avatars-hero.png": preview_hero(avatars),
        "q-avatars-circle.png": preview_circles(avatars),
        "q-avatars-old-vs-new.png": old_vs_new(avatars),
    }
    for name, image in sheets.items():
        image.convert("RGB").save(PREVIEW_DIR / name)
    (ROOT / "art-source" / "avatars" / "q-avatar-crops.txt").write_text(
        "\n".join(lines) + "\n", encoding="utf-8"
    )
    print("previews:", ", ".join(sheets))


if __name__ == "__main__":
    main()
