#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Render an in-game-scale "old vs new" walking comparison for the six characters.

The runtime draws one 128x192 frame into an 84x126 box, with the frame point
(64, 177) landing on the tile anchor and a fixed ground shadow/ring beneath.
This script reproduces that composition (at 2x) for the old WebP sprites and
the new Q-version PNG strips, so the two character styles can be judged at
the size they would actually appear in the game.

Outputs:
  artifacts/chibi/roster-6-old-vs-new-walk.png   (still, walk frame 2)
  artifacts/chibi/roster-6-old-vs-new-walk.gif   (4-frame walk loop, 110ms)
"""
from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OLD_DIR = ROOT / "public" / "sprites"
NEW_DIR = ROOT / "public" / "art" / "incoming" / "sprites"
OUT_DIR = ROOT / "artifacts" / "chibi"
FONT = "/usr/share/fonts/opentype/SourceHanSansCN/Source Han Sans CN Bold.otf"

CHARACTERS = [
    ("songjiang", "宋江"),
    ("likui", "李逵"),
    ("wusong", "武松"),
    ("sunerniang", "孙二娘"),
    ("husanniang", "扈三娘"),
    ("panjinlian", "潘金莲"),
]

# 运行时 token 绘制参数（src/ui/isoRenderer.ts）
FRAME_W, FRAME_H = 128, 192
TOKEN_W, TOKEN_H = 84, 126
FEET_Y = (177 / FRAME_H) * TOKEN_H
SCALE = 2
CELL_W, CELL_H = TOKEN_W * SCALE, TOKEN_H * SCALE
SHADOW_RX, SHADOW_RY = 31 * SCALE, 10.5 * SCALE
RING_RX, RING_RY = 21 * SCALE, 8 * SCALE
RING_COLOR = "#e7b55c"
BG = "#1f332d"
CELL_BG = "#557852"
TEXT = (238, 228, 207)
MUTED = (176, 190, 173)

MARGIN = 26
LABEL_W = 96
GAP = 16
TITLE_H = 74
HEADER_H = 34
ROW_H = CELL_H
ROW_GAP = 16
FOOTER_H = 46


def font(size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(FONT, size)


def draw_cell(
    base: Image.Image,
    frame: Image.Image,
    left: int,
    top: int,
    anchor_color: str,
) -> None:
    """Paste one token cell (background, shadow, ring, sprite) at 2x size."""
    cell = Image.new("RGB", (CELL_W, CELL_H), CELL_BG)
    # subtle top-to-bottom shading so the tile feels like the game board
    shade = Image.new("RGBA", (CELL_W, CELL_H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shade)
    for y in range(CELL_H):
        sd.line([(0, y), (CELL_W, y)], fill=(0, 0, 0, int(34 * y / CELL_H)))
    cell = Image.alpha_composite(cell.convert("RGBA"), shade).convert("RGB")
    base.paste(cell, (left, top))

    cx = left + CELL_W // 2
    cy = top + 205
    layer = Image.new("RGBA", (CELL_W, CELL_H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.ellipse(
        [cx - SHADOW_RX - left, cy + 13 * SCALE - SHADOW_RY - top,
         cx + SHADOW_RX - left, cy + 13 * SCALE + SHADOW_RY - top],
        fill=(2, 6, 6, 138),
    )
    base.paste(Image.alpha_composite(base.crop((left, top, left + CELL_W, top + CELL_H)).convert("RGBA"), layer).convert("RGB"), (left, top))
    ring = Image.new("RGBA", (CELL_W, CELL_H), (0, 0, 0, 0))
    rd = ImageDraw.Draw(ring)
    rd.ellipse(
        [cx - RING_RX - left, cy + 8 * SCALE - RING_RY - top,
         cx + RING_RX - left, cy + 8 * SCALE + RING_RY - top],
        outline=anchor_color, width=4,
    )
    region = Image.alpha_composite(base.crop((left, top, left + CELL_W, top + CELL_H)).convert("RGBA"), ring)
    base.paste(region.convert("RGB"), (left, top))

    sprite = frame.resize((CELL_W, CELL_H), Image.LANCZOS)
    dest_top = int(round(cy - FEET_Y * SCALE + 8 * SCALE))
    canvas = base.crop((left, top, left + CELL_W, top + CELL_H)).convert("RGBA")
    canvas.alpha_composite(sprite, (0, dest_top - top))
    base.paste(canvas.convert("RGB"), (left, top))


def build(frames: int | None = None) -> None:
    """Build comparison frames. With frames=None return a still; else a list."""
    w = MARGIN * 2 + LABEL_W + 6 * CELL_W + 5 * GAP
    h = TITLE_H + HEADER_H + 2 * ROW_H + ROW_GAP + FOOTER_H + MARGIN

    def draw_static(frame_index: int) -> Image.Image:
        img = Image.new("RGB", (w, h), BG)
        d = ImageDraw.Draw(img)
        d.text((MARGIN, 14), "六人行走精灵：当前旧版  vs  候选 Q 版", font=font(24), fill=TEXT)
        d.text(
            (MARGIN, 47),
            "按游戏内 84×126 显示放大 2×（含阴影与脚圈），行走帧 2/4；脚底与阴影按运行时绘制方式合成",
            font=font(13),
            fill=MUTED,
        )
        header_y = TITLE_H + HEADER_H // 2
        for i, (_cid, name) in enumerate(CHARACTERS):
            x = MARGIN + LABEL_W + i * (CELL_W + GAP)
            d.text((x + CELL_W // 2, header_y), name, font=font(18), fill=TEXT, anchor="mm")

        for row, (label, color, pattern, y_row) in enumerate(
            [
                ("当前\n旧精灵", "#e7b55c", str(OLD_DIR / "{id}-down.webp"), TITLE_H + HEADER_H),
                ("候选\nQ版精灵", "#77a9d6", str(NEW_DIR / "{id}-down.png"), TITLE_H + HEADER_H + ROW_H + ROW_GAP),
            ]
        ):
            d.multiline_text(
                (MARGIN + LABEL_W // 2, y_row + ROW_H // 2),
                label,
                font=font(17),
                fill=color,
                anchor="mm",
                align="center",
                spacing=6,
            )
            for i, (cid, _name) in enumerate(CHARACTERS):
                sheet = Image.open(pattern.format(id=cid)).convert("RGBA")
                frame = sheet.crop((frame_index * FRAME_W, 0, (frame_index + 1) * FRAME_W, FRAME_H))
                x = MARGIN + LABEL_W + i * (CELL_W + GAP)
                draw_cell(img, frame, x, y_row, color)

        d.text(
            (MARGIN, h - FOOTER_H + 4),
            "注：新 Q 版精灵可见脚底约在画布 y=180，旧精灵约在 y=185；"
            "换算到游戏内相差约 3px，接入时可加轻微下移补偿。",
            font=font(13),
            fill=MUTED,
        )
        return img

    if frames is None:
        still = draw_static(2)
        still.save(OUT_DIR / "roster-6-old-vs-new-walk.png")
        print("still", OUT_DIR / "roster-6-old-vs-new-walk.png", still.size)
        return

    gif_frames = []
    for index in frames:
        gif_frames.append(draw_static(index))
    gif_frames[0].save(
        OUT_DIR / "roster-6-old-vs-new-walk.gif",
        save_all=True,
        append_images=gif_frames[1:],
        duration=110,
        loop=0,
        optimize=False,
    )
    print("gif", OUT_DIR / "roster-6-old-vs-new-walk.gif", "frames", len(gif_frames))


if __name__ == "__main__":
    build(None)
    build([1, 2, 3, 4])
