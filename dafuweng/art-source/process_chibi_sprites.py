#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Assemble one character's 4x renders into the runtime sprite strips.

Walk convention (inherited from the runtime):
  * 8 directions, 640x192 strips, frames 128x192
  * frame 0 idle, frames 1-4 walking

Extra actions (new):
  * one strip per action + direction, frames 128x192
  * attack 5, hit 4, happy 5, sad 5 frames
  * file name: {character}-{action}-{direction}.png

Set CHIBI_CHARACTER to choose the character (default: songjiang).  All strips
are written to public/art/incoming/sprites/.  Nothing in public/sprites is
replaced by this sample step.
"""
from __future__ import annotations

import os
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parent.parent
CHARACTER = os.environ.get("CHIBI_CHARACTER", "songjiang")
CHARACTER_INFO = {
    "songjiang": ("宋江", {"front": "宋江-正面.png", "side": "宋江-侧面.png",
                          "back": "宋江-背面.png"}),
    "likui": ("李逵", {"front": "李逵-正面.png", "side": "李逵-侧面.png",
                      "back": "李逵-背面.png"}),
    "wusong": ("武松", {"front": "武松-正面.png", "side": "武松-侧面.png",
                       "back": "武松-背面.png"}),
    "sunerniang": ("孙二娘", {"front": "孙二娘-正面.png",
                            "side": "孙二娘-侧面.png",
                            "back": "孙二娘-背面.png"}),
    "husanniang": ("扈三娘", {"front": "扈三娘-正面.png",
                            "side": "扈三娘-侧面.png",
                            "back": "扈三娘-背面.png"}),
    "panjinlian": ("潘金莲", {"front": "潘金莲-正面.png",
                            "side": "潘金莲-侧面.png",
                            "back": "潘金莲-背面.png"}),
}
if CHARACTER not in CHARACTER_INFO:
    raise SystemExit(f"unknown CHIBI_CHARACTER {CHARACTER!r}")
RENDER_DIR = ROOT / "artifacts" / "renders-chibi" / CHARACTER
OUT_DIR = ROOT / "public" / "art" / "incoming" / "sprites"
PREVIEW_DIR = ROOT / "artifacts" / "chibi"
PREVIEW_DIR.mkdir(parents=True, exist_ok=True)
OUT_DIR.mkdir(parents=True, exist_ok=True)

FRAME_W, FRAME_H = 128, 192
ANCHOR = (64, 177)
FRAMES = 5  # walk strip: idle + 4 walking frames
FONT = "/usr/share/fonts/opentype/SourceHanSansCN/Source Han Sans CN Bold.otf"

DIRECTIONS = [
    "down", "down-right", "right", "up-right",
    "up", "up-left", "left", "down-left",
]

ACTIONS = [
    {"name": "attack", "frames": 5, "loop": False, "label": "攻击",
     "key": 2, "fps": 12},
    {"name": "hit", "frames": 4, "loop": False, "label": "被攻击",
     "key": 1, "fps": 12},
    {"name": "happy", "frames": 5, "loop": True, "label": "高兴",
     "key": 2, "fps": 10},
    {"name": "sad", "frames": 5, "loop": True, "label": "沮丧",
     "key": 2, "fps": 8},
]
ACTION_BY_NAME = {a["name"]: a for a in ACTIONS}

ERRORS: list[str] = []


def source_4x(action: str | None, direction: str, frame: int) -> Path:
    if action is None:
        return RENDER_DIR / f"{CHARACTER}-{direction}-f{frame}@4x.png"
    return RENDER_DIR / (
        f"{CHARACTER}-{action}-{direction}-f{frame}@4x.png"
    )


def frame_from_4x(action: str | None, direction: str, frame: int) -> Image.Image:
    p = source_4x(action, direction, frame)
    if not p.exists():
        raise FileNotFoundError(p)
    return Image.open(p).convert("RGBA").resize(
        (FRAME_W, FRAME_H), Image.LANCZOS
    )


def make_strip(action: str | None, direction: str) -> Image.Image:
    count = FRAMES if action is None else ACTION_BY_NAME[action]["frames"]
    strip = Image.new("RGBA", (FRAME_W * count, FRAME_H), (0, 0, 0, 0))
    for i in range(count):
        strip.alpha_composite(frame_from_4x(action, direction, i),
                              (i * FRAME_W, 0))
    return strip


def label_font(size: int):
    return ImageFont.truetype(FONT, size)


def light_bg(size, color=(226, 221, 210, 255)):
    return Image.new("RGBA", size, color)


def cell(im: Image.Image, scale: float, bg=(226, 221, 210, 255)):
    w = int(round(FRAME_W * scale))
    h = int(round(FRAME_H * scale))
    canvas = light_bg((w, h), bg)
    canvas.alpha_composite(im.resize((w, h), Image.LANCZOS))
    return canvas


def strip_frame(strip: Image.Image, index: int) -> Image.Image:
    return strip.crop((index * FRAME_W, 0, (index + 1) * FRAME_W, FRAME_H))


def make_8dir_preview(walk_strips):
    scale = 2
    cw, ch = FRAME_W * scale, FRAME_H * scale
    gap, margin, top = 16, 20, 44
    sheet = light_bg((4 * cw + 3 * gap + 2 * margin,
                      top + 2 * (ch + 30) + gap + margin))
    d = ImageDraw.Draw(sheet)
    f = label_font(24)
    for i, direction in enumerate(DIRECTIONS):
        r, c = divmod(i, 4)
        x = margin + c * (cw + gap)
        y = top + r * (ch + 30 + gap)
        img = strip_frame(walk_strips[direction], 0)
        sheet.alpha_composite(cell(img, scale), (x, y))
        d.text((x + cw // 2, y - 16), direction, font=f,
               fill=(40, 36, 30), anchor="mm")
    return sheet


def make_walk_preview(walk_strips):
    scale = 2
    cw, ch = FRAME_W * scale, FRAME_H * scale
    gap, margin, top = 16, 20, 44
    strip = walk_strips["down"]
    sheet = light_bg((5 * cw + 4 * gap + 2 * margin, top + ch + 30 + margin))
    d = ImageDraw.Draw(sheet)
    f = label_font(24)
    for i in range(FRAMES):
        img = strip_frame(strip, i)
        x = margin + i * (cw + gap)
        sheet.alpha_composite(cell(img, scale), (x, top))
        label = "idle" if i == 0 else f"walk {i}"
        d.text((x + cw // 2, top - 17), label, font=f,
               fill=(40, 36, 30), anchor="mm")
    return sheet


def make_compare(walk_strips):
    """2D reference (top) vs the 3D chibi (bottom), 3 columns."""
    scale = 1
    cw, ch = FRAME_W * scale, FRAME_H * scale
    gap, margin, top = 16, 20, 44
    sheet = light_bg((3 * cw + 2 * gap + 2 * margin,
                      top + 2 * (ch + 30) + gap + margin))
    d = ImageDraw.Draw(sheet)
    f = label_font(22)
    refs = (("front", "正面"), ("side", "侧面"), ("back", "背面"))
    new_names = ("down", "left", "up")
    display, ref_files = CHARACTER_INFO[CHARACTER]
    for c, ((ref_name, ref_zh), new_name) in enumerate(zip(refs, new_names)):
        x = margin + c * (cw + gap)
        ref = Image.open(ROOT / "人物设计图" /
                         ref_files[ref_name]).convert("RGBA")
        ref = ref.resize((cw, ch), Image.LANCZOS)
        top_cell = light_bg((cw, ch))
        top_cell.alpha_composite(ref)
        sheet.alpha_composite(top_cell, (x, top))
        d.text((x + cw // 2, top - 16), f"{display} 2D · {ref_zh}", font=f,
               fill=(40, 36, 30), anchor="mm")
        y = top + ch + 30 + gap
        img = strip_frame(walk_strips[new_name], 0)
        sheet.alpha_composite(cell(img, scale), (x, y))
        d.text((x + cw // 2, y - 16), f"{display} 3D · {new_name}", font=f,
               fill=(40, 36, 30), anchor="mm")
    return sheet


def make_action_down_preview(action_strips):
    """All actions across the down-facing strip (one row per action)."""
    scale = 1.25
    cw, ch = int(FRAME_W * scale), int(FRAME_H * scale)
    gap, margin, top, left = 10, 18, 40, 150
    cols = max(a["frames"] for a in ACTIONS)
    rows = len(ACTIONS)
    sheet = light_bg((left + cols * cw + (cols - 1) * gap + margin,
                      top + rows * (ch + 30 + gap) + margin))
    d = ImageDraw.Draw(sheet)
    f = label_font(22)
    for c in range(cols):
        d.text((left + c * (cw + gap) + cw // 2, top - 20), f"f{c}",
               font=f, fill=(40, 36, 30), anchor="mm")
    for r, action in enumerate(ACTIONS):
        y = top + r * (ch + 30 + gap)
        d.text((margin, y + ch // 2), f"{action['label']} {action['name']}",
               font=f, fill=(40, 36, 30), anchor="lm")
        d.text((margin, y + ch // 2 + 28),
               f"{action['frames']}f · " +
               ("loop" if action["loop"] else "one-shot"),
               font=label_font(17), fill=(90, 80, 65), anchor="lm")
        strip = action_strips[(action["name"], "down")]
        for c in range(action["frames"]):
            x = left + c * (cw + gap)
            sheet.alpha_composite(cell(strip_frame(strip, c), scale), (x, y))
    return sheet


def make_action_8dir_preview(action_strips):
    """Key frame of every action in all eight directions."""
    scale = 1.25
    cw, ch = int(FRAME_W * scale), int(FRAME_H * scale)
    gap, margin, top, left = 8, 18, 40, 170
    rows = len(ACTIONS)
    cols = len(DIRECTIONS)
    sheet = light_bg((left + cols * cw + (cols - 1) * gap + margin,
                      top + rows * (ch + 24 + gap) + margin))
    d = ImageDraw.Draw(sheet)
    f = label_font(20)
    for c, direction in enumerate(DIRECTIONS):
        d.text((left + c * (cw + gap) + cw // 2, top - 20), direction,
               font=f, fill=(40, 36, 30), anchor="mm")
    for r, action in enumerate(ACTIONS):
        y = top + r * (ch + 24 + gap)
        d.text((margin, y + ch // 2), f"{action['label']} {action['name']}",
               font=f, fill=(40, 36, 30), anchor="lm")
        d.text((margin, y + ch // 2 + 26), f"key f{action['key']}",
               font=label_font(17), fill=(90, 80, 65), anchor="lm")
        for c, direction in enumerate(DIRECTIONS):
            strip = action_strips[(action["name"], direction)]
            img = strip_frame(strip, action["key"])
            x = left + c * (cw + gap)
            sheet.alpha_composite(cell(img, scale), (x, y))
    return sheet


def save_action_gif(action, action_strips):
    strip = action_strips[(action["name"], "down")]
    frames = []
    for i in range(action["frames"]):
        g = light_bg((FRAME_W * 2, FRAME_H * 2))
        g.alpha_composite(strip_frame(strip, i).resize(
            (FRAME_W * 2, FRAME_H * 2), Image.LANCZOS))
        frames.append(g.convert("RGB"))
    duration = max(40, int(round(1000 / action["fps"])))
    frames[0].save(
        PREVIEW_DIR / f"{CHARACTER}-action-{action['name']}-down.gif",
        save_all=True, append_images=frames[1:], duration=duration, loop=0,
    )


def record_frames(action: str | None, direction: str, strip: Image.Image,
                  frame_count: int, frames_out: dict):
    label = "walk" if action is None else action
    prefix = "walk" if action is None else "action"
    for i in range(frame_count):
        f = strip_frame(strip, i)
        frames_out[(label, direction, i)] = f
        fresh = frame_from_4x(action, direction, i)
        if ImageChops.difference(f, fresh).getbbox() is not None:
            ERRORS.append(f"{label} {direction} f{i}: strip differs from source")
        a = f.getchannel("A")
        b = a.getbbox()
        if b is None:
            ERRORS.append(f"{label} {direction} f{i}: empty frame")
            continue
        if not (0 <= b[0] and 0 <= b[1] and b[2] <= FRAME_W and
                b[3] <= FRAME_H):
            ERRORS.append(f"{label} {direction} f{i}: bbox outside frame {b}")
        if b[0] == 0 or b[1] == 0 or b[2] == FRAME_W or b[3] == FRAME_H:
            # LANCZOS downscaling can leave a few alpha=1..8 pixels on the
            # 1x edge even when the 4x source is not clipped.  Only visible
            # alpha counts as real clipping.
            edge_max = max(
                a.crop((0, 0, FRAME_W, 1)).getextrema()[1],
                a.crop((0, FRAME_H - 1, FRAME_W, FRAME_H)).getextrema()[1],
                a.crop((0, 0, 1, FRAME_H)).getextrema()[1],
                a.crop((FRAME_W - 1, 0, FRAME_W, FRAME_H)).getextrema()[1],
            )
            if edge_max > 8:
                ERRORS.append(
                    f"{label} {direction} f{i}: visible content touches 1x "
                    f"edge (max alpha {edge_max}) {b}"
                )
        if a.getextrema()[0] != 0 or a.getextrema()[1] != 255:
            ERRORS.append(
                f"{label} {direction} f{i}: alpha extrema {a.getextrema()}"
            )
        p4 = source_4x(action, direction, i)
        im4 = Image.open(p4)
        if im4.size != (512, 768):
            ERRORS.append(f"{p4.name}: 4x size {im4.size}")
        b4 = im4.convert("RGBA").getchannel("A").getbbox()
        if b4 is None:
            ERRORS.append(f"{p4.name}: empty 4x source")
        elif b4[0] <= 0 or b4[1] <= 0 or b4[2] >= 512 or b4[3] >= 768:
            ERRORS.append(
                f"{p4.name}: 4x content clipped at frame edge {b4}"
            )
        frames_out[(prefix, label, direction, i)] = {
            "bbox": b,
            "anchor_alpha": a.getpixel(ANCHOR),
        }


def main() -> int:
    walk_strips: dict[str, Image.Image] = {}
    action_strips: dict[tuple[str, str], Image.Image] = {}
    frames: dict = {}

    # Walk strips: keep the existing {character}-{direction}.png naming.
    for direction in DIRECTIONS:
        strip = make_strip(None, direction)
        walk_strips[direction] = strip
        out = OUT_DIR / f"{CHARACTER}-{direction}.png"
        strip.save(out)
        if strip.size != (FRAME_W * FRAMES, FRAME_H) or strip.mode != "RGBA":
            ERRORS.append(f"{out.name}: size/mode {strip.size} {strip.mode}")
        record_frames(None, direction, strip, FRAMES, frames)
        print("strip", direction, out, strip.size, flush=True)

    # Action strips: {character}-{action}-{direction}.png.
    for action in ACTIONS:
        for direction in DIRECTIONS:
            strip = make_strip(action["name"], direction)
            action_strips[(action["name"], direction)] = strip
            out = OUT_DIR / f"{CHARACTER}-{action['name']}-{direction}.png"
            strip.save(out)
            expected = (FRAME_W * action["frames"], FRAME_H)
            if strip.size != expected or strip.mode != "RGBA":
                ERRORS.append(
                    f"{out.name}: size/mode {strip.size} {strip.mode}"
                )
            record_frames(action["name"], direction, strip,
                          action["frames"], frames)
        print("action", action["name"], action["frames"], "frames x",
              len(DIRECTIONS), "dirs", flush=True)

    # Preview sheets.
    p8 = make_8dir_preview(walk_strips)
    p8.save(PREVIEW_DIR / f"{CHARACTER}-8dir-preview.png")
    p8.convert("RGB").save(
        PREVIEW_DIR / f"{CHARACTER}-8dir-preview.jpg", quality=92
    )
    pw = make_walk_preview(walk_strips)
    pw.save(PREVIEW_DIR / f"{CHARACTER}-walk-preview.png")
    pw.convert("RGB").save(
        PREVIEW_DIR / f"{CHARACTER}-walk-preview.jpg", quality=92
    )
    pc = make_compare(walk_strips)
    pc.save(PREVIEW_DIR / f"{CHARACTER}-reference-vs-3d.png")
    pc.convert("RGB").save(
        PREVIEW_DIR / f"{CHARACTER}-reference-vs-3d.jpg", quality=92
    )
    pa = make_action_down_preview(action_strips)
    pa.save(PREVIEW_DIR / f"{CHARACTER}-actions-down-preview.png")
    pa.convert("RGB").save(
        PREVIEW_DIR / f"{CHARACTER}-actions-down-preview.jpg", quality=92
    )
    pk = make_action_8dir_preview(action_strips)
    pk.save(PREVIEW_DIR / f"{CHARACTER}-actions-8dir-preview.png")
    pk.convert("RGB").save(
        PREVIEW_DIR / f"{CHARACTER}-actions-8dir-preview.jpg", quality=92
    )

    # Animated GIFs.  Walk loops frames 1-4; the action GIFs show all frames.
    gif_frames = []
    for i in (1, 2, 3, 4):
        g = light_bg((FRAME_W * 2, FRAME_H * 2))
        g.alpha_composite(
            strip_frame(walk_strips["down"], i).resize(
                (FRAME_W * 2, FRAME_H * 2), Image.LANCZOS
            )
        )
        gif_frames.append(g.convert("RGB"))
    gif_frames[0].save(
        PREVIEW_DIR / f"{CHARACTER}-walk-down.gif",
        save_all=True, append_images=gif_frames[1:], duration=130, loop=0,
    )
    for action in ACTIONS:
        save_action_gif(action, action_strips)

    # Validation report.
    action_frames = sum(
        len(DIRECTIONS) * a["frames"] for a in ACTIONS
    )
    lines = [
        f"character sprite validation: {CHARACTER}",
        f"walk: {len(DIRECTIONS)} dirs x {FRAMES} frames "
        f"({len(DIRECTIONS) * FRAMES} images)",
        "actions: " + ", ".join(
            f"{a['name']} {len(DIRECTIONS)} dirs x {a['frames']} frames"
            for a in ACTIONS
        ),
        f"total frames: {len(DIRECTIONS) * FRAMES + action_frames}; "
        f"frame {FRAME_W}x{FRAME_H}, anchor {ANCHOR}",
        f"strips: {CHARACTER}-{{direction}}.png (walk) and "
        f"{CHARACTER}-{{action}}-{{direction}}.png (actions)",
        f"errors: {len(ERRORS)}",
    ]
    for label in ["walk"] + [a["name"] for a in ACTIONS]:
        count = FRAMES if label == "walk" else ACTION_BY_NAME[label]["frames"]
        for direction in DIRECTIONS:
            for i in range(count):
                info = frames[("walk" if label == "walk" else "action",
                               label, direction, i)]
                lines.append(
                    f"{label:7s} {direction:10s} f{i} bbox={info['bbox']} "
                    f"anchor_alpha={info['anchor_alpha']}"
                )
    for e in ERRORS:
        lines.append("ERROR: " + e)
    lines.append("SUMMARY: " + ("OK" if not ERRORS else "FAILED"))
    (ROOT / "artifacts" / "chibi" / f"{CHARACTER}-validation.txt").write_text(
        "\n".join(lines) + "\n", encoding="utf-8"
    )
    print("\n".join(lines[:7]))
    print("SUMMARY:", "OK" if not ERRORS else "FAILED")
    for e in ERRORS[:20]:
        print("ERROR:", e)
    return 0 if not ERRORS else 1


if __name__ == "__main__":
    raise SystemExit(main())
