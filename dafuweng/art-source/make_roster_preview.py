#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Build the six-character overview sheets and the combined delivery zip.

Reads the already validated strips in public/art/incoming/sprites/ and the
per-character previews/validation files.  It does not re-render anything.
"""
from __future__ import annotations

import zipfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parent.parent
SPRITES = ROOT / "public" / "art" / "incoming" / "sprites"
PREVIEW_DIR = ROOT / "artifacts" / "chibi"
FONT = "/usr/share/fonts/opentype/SourceHanSansCN/Source Han Sans CN Bold.otf"

CHARACTERS = [
    ("songjiang", "宋江"),
    ("likui", "李逵"),
    ("wusong", "武松"),
    ("sunerniang", "孙二娘"),
    ("husanniang", "扈三娘"),
    ("panjinlian", "潘金莲"),
]

ACTIONS = [
    ("attack", "攻击 attack", 2),
    ("hit", "被攻击 hit", 1),
    ("happy", "高兴 happy", 2),
    ("sad", "沮丧 sad", 2),
]

BG = (226, 221, 210, 255)
INK = (40, 36, 30)
MUTED = (90, 80, 65)


def font(size: int):
    return ImageFont.truetype(FONT, size)


def strip_frame(strip: Image.Image, index: int) -> Image.Image:
    return strip.crop((index * 128, 0, (index + 1) * 128, 192))


def paste_cell(sheet, cell, x, y, scale):
    w, h = int(round(128 * scale)), int(round(192 * scale))
    bg = Image.new("RGBA", (w, h), BG)
    bg.alpha_composite(cell.resize((w, h), Image.LANCZOS))
    sheet.alpha_composite(bg, (x, y))
    return w, h


def make_lineup() -> Image.Image:
    scale = 2.0
    cw, ch = int(128 * scale), int(192 * scale)
    gap, margin, top = 18, 22, 62
    cols = 3
    rows = 2
    sheet = Image.new(
        "RGBA",
        (
            margin * 2 + cols * cw + (cols - 1) * gap,
            top + rows * (ch + 38) + (rows - 1) * gap + margin,
        ),
        BG,
    )
    d = ImageDraw.Draw(sheet)
    d.text((margin, 24), "长安大富翁 · 水浒角色 3D 描边样板（6 人）",
           font=font(28), fill=INK, anchor="lm")
    for i, (cid, name) in enumerate(CHARACTERS):
        r, c = divmod(i, cols)
        x = margin + c * (cw + gap)
        y = top + r * (ch + 38 + gap)
        strip = Image.open(SPRITES / f"{cid}-down.png").convert("RGBA")
        paste_cell(sheet, strip_frame(strip, 0), x, y, scale)
        d.text((x + cw // 2, y + ch + 17), f"{name}  {cid}",
               font=font(22), fill=INK, anchor="mm")
    return sheet


def make_actions() -> Image.Image:
    scale = 1.25
    cw, ch = int(128 * scale), int(192 * scale)
    gap, margin, top, left = 8, 18, 94, 160
    cols, rows = len(CHARACTERS), len(ACTIONS)
    sheet = Image.new(
        "RGBA",
        (
            left + cols * cw + (cols - 1) * gap + margin,
            top + rows * (ch + 24) + (rows - 1) * gap + margin,
        ),
        BG,
    )
    d = ImageDraw.Draw(sheet)
    d.text((margin, 24), "六人四动作关键帧（攻击 / 被攻击 / 高兴 / 沮丧）",
           font=font(26), fill=INK, anchor="lm")
    for c, (cid, name) in enumerate(CHARACTERS):
        x = left + c * (cw + gap)
        d.text((x + cw // 2, top - 17), name, font=font(20),
               fill=INK, anchor="mm")
    for r, (action, label, key) in enumerate(ACTIONS):
        y = top + r * (ch + 24 + gap)
        d.text((margin, y + ch // 2), label, font=font(20),
               fill=INK, anchor="lm")
        for c, (cid, _name) in enumerate(CHARACTERS):
            x = left + c * (cw + gap)
            strip = Image.open(
                SPRITES / f"{cid}-{action}-down.png"
            ).convert("RGBA")
            paste_cell(sheet, strip_frame(strip, key), x, y, scale)
    return sheet


def build_zip(lineup: Image.Image, actions: Image.Image) -> Path:
    zip_path = PREVIEW_DIR / "roster-6-sprites.zip"
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
        # final strips
        for path in sorted(SPRITES.glob("*.png")):
            if any(path.name.startswith(cid + "-") for cid, _ in CHARACTERS):
                zf.write(path, f"sprites/{path.name}")
        # per-character previews (only image files)
        for cid, _name in CHARACTERS:
            for path in sorted(PREVIEW_DIR.glob(f"{cid}-*")):
                if path.suffix.lower() in (".png", ".jpg", ".gif"):
                    zf.write(path, f"previews/{path.name}")
        for path in (PREVIEW_DIR / "roster-6-lineup.png",
                     PREVIEW_DIR / "roster-6-lineup.jpg",
                     PREVIEW_DIR / "roster-6-actions.png",
                     PREVIEW_DIR / "roster-6-actions.jpg",
                     PREVIEW_DIR / "roster-6-old-vs-new-walk.png",
                     PREVIEW_DIR / "roster-6-old-vs-new-walk.gif"):
            if path.exists():
                zf.write(path, f"previews/{path.name}")
        # validation
        for cid, _name in CHARACTERS:
            path = PREVIEW_DIR / f"{cid}-validation.txt"
            if path.exists():
                zf.write(path, f"validation/{path.name}")
        # Blender sources (roster-consistent names; the old v3 Song Jiang
        # file is an alias of changan-chibi-songjiang.blend).
        for cid, _name in CHARACTERS:
            path = ROOT / "art-source" / f"changan-chibi-{cid}.blend"
            if path.exists():
                zf.write(path, f"blends/{path.name}")
        # in-game Q-version avatars
        for cid, _name in CHARACTERS:
            path = (
                ROOT / "public" / "avatars" / "characters" / f"{cid}.webp"
            )
            if path.exists():
                zf.write(path, f"avatars/{path.name}")
        crop_log = ROOT / "art-source" / "avatars" / "q-avatar-crops.txt"
        if crop_log.exists():
            zf.write(crop_log, "avatars/q-avatar-crops.txt")
        avatar_preview_dir = ROOT / "artifacts" / "avatars"
        for path in sorted(avatar_preview_dir.glob("*.png")):
            zf.write(path, f"avatar-previews/{path.name}")
        zf.write(ROOT / "art-source" / "README-chibi.md", "README.md")
    return zip_path


def main() -> None:
    lineup = make_lineup()
    lineup.save(PREVIEW_DIR / "roster-6-lineup.png")
    lineup.convert("RGB").save(
        PREVIEW_DIR / "roster-6-lineup.jpg", quality=94
    )
    actions = make_actions()
    actions.save(PREVIEW_DIR / "roster-6-actions.png")
    actions.convert("RGB").save(
        PREVIEW_DIR / "roster-6-actions.jpg", quality=94
    )
    zip_path = build_zip(lineup, actions)
    print("lineup", PREVIEW_DIR / "roster-6-lineup.png")
    print("actions", PREVIEW_DIR / "roster-6-actions.png")
    print("zip", zip_path, zip_path.stat().st_size)


if __name__ == "__main__":
    main()
