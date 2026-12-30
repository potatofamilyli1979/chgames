#!/usr/bin/env python3
"""生成 8 座名城 × 3 处地标 × 4 个建筑等级 的等距建筑精灵表。

每座城市输出 public/buildings/<cityId>.webp：
  横向 12 帧 = 3 处地标 × 4 级（初置/修缮/楼阁/名楼），单帧 192×224，透明背景。
地标按建筑类型（塔、殿、关、市、园、水、崖）生成不同形态，等级越高体量越大、
屋宇层数越多、装饰越完整；未售出（0 级）由棋盘运行时画木牌，不走本图。

用法：python3 scripts/generate-buildings.py
依赖：rsvg-convert、Pillow。
"""
from __future__ import annotations

import subprocess
import tempfile
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "buildings"
FRAME_W, FRAME_H = 192, 224
FRAMES_PER_CITY = 12
INK = "#2b1912"

CITY_STYLES = {
    "changan": dict(city="长安", roof="#b33c2d", roof2="#8d2b22", wall="#ead5b0", trim="#d8b467", tree="#4d7444", water="#2e7074", stone="#b9a688", accent="#a52f28"),
    "luoyang": dict(city="洛阳", roof="#b97a36", roof2="#8f5a24", wall="#e9d8b6", trim="#ddb96d", tree="#58734a", water="#3d7771", stone="#b7a27f", accent="#a33b2b"),
    "yanjing": dict(city="燕京", roof="#9c3e46", roof2="#792e35", wall="#e8d1ac", trim="#d8b35f", tree="#4c6c47", water="#315f69", stone="#b29e80", accent="#8f2f36"),
    "bianliang": dict(city="汴梁", roof="#c08a3e", roof2="#93652a", wall="#ead8b8", trim="#e1bf6f", tree="#50734b", water="#316d72", stone="#b9a57f", accent="#9b6a2d"),
    "linan": dict(city="临安", roof="#3c7d78", roof2="#2c5e5c", wall="#e9dcc0", trim="#d8bd79", tree="#4d7a56", water="#2f7479", stone="#b2a78f", accent="#2e6c68"),
    "jinguan": dict(city="锦官城", roof="#417b53", roof2="#305f3f", wall="#e7d8b9", trim="#dabb73", tree="#4d7a49", water="#356e73", stone="#b5a381", accent="#356e48"),
    "dali": dict(city="大理", roof="#4d7899", roof2="#385f7c", wall="#eadcc1", trim="#d8b879", tree="#527959", water="#337780", stone="#b3a48e", accent="#3c6385"),
    "luoxie": dict(city="逻些", roof="#76609b", roof2="#594678", wall="#e7d6b5", trim="#d9b46a", tree="#557253", water="#3d6f7f", stone="#ac9f90", accent="#624e87"),
}

# 三处地标各自的建筑类型。
LANDMARK_STYLES = {
    "changan": ["tower", "gate", "market"],
    "luoyang": ["cliff", "gate", "garden"],
    "yanjing": ["hall", "gate", "garden"],
    "bianliang": ["water", "hall", "gate"],
    "linan": ["water", "tower", "market"],
    "jinguan": ["water", "cliff", "market"],
    "dali": ["water", "tower", "market"],
    "luoxie": ["hall", "hall", "market"],
}


def lighten(color: str, amount: float) -> str:
    color = color.lstrip("#")
    rgb = [int(color[i : i + 2], 16) for i in (0, 2, 4)]
    rgb = [round(channel + (255 - channel) * amount) for channel in rgb]
    return "#" + "".join(f"{channel:02x}" for channel in rgb)


def darken(color: str, amount: float) -> str:
    color = color.lstrip("#")
    rgb = [int(color[i : i + 2], 16) for i in (0, 2, 4)]
    rgb = [round(channel * (1 - amount)) for channel in rgb]
    return "#" + "".join(f"{channel:02x}" for channel in rgb)


def poly(points: list[tuple[float, float]], fill: str, stroke: str | None = INK, width: float = 1.1, opacity: float = 1.0) -> str:
    values = " ".join(f"{x:.1f},{y:.1f}" for x, y in points)
    stroke_part = f' stroke="{stroke}" stroke-width="{width}" stroke-linejoin="round"' if stroke else ""
    return f'<polygon points="{values}" fill="{fill}" opacity="{opacity}"{stroke_part}/>'


def line(x1: float, y1: float, x2: float, y2: float, color: str, width: float = 1.4, opacity: float = 1.0) -> str:
    return f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{color}" stroke-width="{width}" opacity="{opacity}" stroke-linecap="round"/>'


def diamond(cx: float, cy: float, w: float, d: float, fill: str, stroke: str | None = INK, width: float = 1.1, opacity: float = 1.0) -> str:
    return poly(
        [(cx, cy - d / 2), (cx + w / 2, cy), (cx, cy + d / 2), (cx - w / 2, cy)],
        fill,
        stroke,
        width,
        opacity,
    )


def iso_box(
    cx: float,
    ground_y: float,
    w: float,
    d: float,
    height: float,
    top: str,
    left: str,
    right: str,
    stroke: str | None = INK,
) -> str:
    ty = ground_y - height
    top_points = [(cx, ty - d / 2), (cx + w / 2, ty), (cx, ty + d / 2), (cx - w / 2, ty)]
    left_face = [(cx - w / 2, ty), (cx, ty + d / 2), (cx, ground_y + d / 2), (cx - w / 2, ground_y)]
    right_face = [(cx, ty + d / 2), (cx + w / 2, ty), (cx + w / 2, ground_y), (cx, ground_y + d / 2)]
    return "".join(
        [
            poly(left_face, left, stroke),
            poly(right_face, right, stroke),
            poly(top_points, top, stroke, 0.9),
        ]
    )


def roof(cx: float, eave_y: float, w: float, d: float, height: float, palette: dict, *, double: bool = False) -> str:
    parts: list[str] = []
    apex = (cx, eave_y - height)
    left = (cx - w / 2, eave_y)
    bottom = (cx, eave_y + d / 2)
    right = (cx + w / 2, eave_y)
    parts.append(poly([left, bottom, apex], darken(palette["roof2"], 0.15)))
    parts.append(poly([bottom, right, apex], palette["roof"]))
    parts.append(line(left[0], left[1], apex[0], apex[1], lighten(palette["roof"], 0.25), 1.2, 0.8))
    parts.append(line(right[0], right[1], apex[0], apex[1], lighten(palette["roof"], 0.3), 1.4, 0.85))
    parts.append(line(bottom[0], bottom[1], apex[0], apex[1], darken(palette["roof2"], 0.25), 1.1, 0.7))
    # 飞檐：左右两端略微上翘
    parts.append(
        f'<path d="M {left[0] - 8:.1f} {left[1] - 3:.1f} Q {left[0]:.1f} {left[1] + 3:.1f} {left[0] + 8:.1f} {left[1] + 1:.1f}" fill="none" stroke="{palette["trim"]}" stroke-width="2.4" stroke-linecap="round"/>'
    )
    parts.append(
        f'<path d="M {right[0] - 8:.1f} {right[1] + 1:.1f} Q {right[0]:.1f} {right[1] + 3:.1f} {right[0] + 8:.1f} {right[1] - 3:.1f}" fill="none" stroke="{palette["trim"]}" stroke-width="2.4" stroke-linecap="round"/>'
    )
    parts.append(f'<circle cx="{apex[0]:.1f}" cy="{apex[1] - 3:.1f}" r="3.2" fill="{palette["trim"]}" stroke="{INK}" stroke-width="1"/>')
    if double:
        parts.append(
            roof(cx, eave_y - height * 0.45, w * 0.72, d * 0.72, height * 0.72, palette)
        )
    return "".join(parts)


def tree(cx: float, ground_y: float, scale: float, palette: dict) -> str:
    trunk = palette["stone"]
    return "".join(
        [
            f'<ellipse cx="{cx + 3:.1f}" cy="{ground_y + 2:.1f}" rx="{13 * scale:.1f}" ry="{5 * scale:.1f}" fill="#071012" opacity="0.25"/>',
            line(cx, ground_y, cx, ground_y - 17 * scale, darken(trunk, 0.42), 4.2 * scale),
            f'<circle cx="{cx - 7 * scale:.1f}" cy="{ground_y - 20 * scale:.1f}" r="{12 * scale:.1f}" fill="{darken(palette["tree"], 0.28)}"/>',
            f'<circle cx="{cx + 7 * scale:.1f}" cy="{ground_y - 22 * scale:.1f}" r="{13 * scale:.1f}" fill="{palette["tree"]}"/>',
            f'<circle cx="{cx:.1f}" cy="{ground_y - 32 * scale:.1f}" r="{13 * scale:.1f}" fill="{lighten(palette["tree"], 0.18)}"/>',
        ]
    )


def flag(cx: float, ground_y: float, height: float, color: str, trim: str) -> str:
    return "".join(
        [
            line(cx, ground_y, cx, ground_y - height, darken("#6b4528", 0.15), 2.6),
            poly(
                [
                    (cx, ground_y - height + 2),
                    (cx + 25, ground_y - height + 8),
                    (cx, ground_y - height + 19),
                ],
                color,
                INK,
                1,
            ),
            line(cx + 2, ground_y - height + 6, cx + 17, ground_y - height + 9, trim, 1.2, 0.8),
        ]
    )


def sign(cx: float, ground_y: float, glyph: str, palette: dict) -> str:
    # 地标木牌，运行时建筑等级在此牌下方延续为可辨认的屋宇。
    return "".join(
        [
            line(cx, ground_y, cx, ground_y - 34, "#6b4728", 4),
            f'<rect x="{cx - 23:.1f}" y="{ground_y - 84:.1f}" width="46" height="38" rx="6" fill="#f1e1be" stroke="#6d4a23" stroke-width="2"/>',
            f'<rect x="{cx - 19:.1f}" y="{ground_y - 80:.1f}" width="38" height="30" rx="3" fill="{palette["accent"]}" opacity="0.88"/>',
            f'<text x="{cx}" y="{ground_y - 57:.1f}" text-anchor="middle" font-family="Noto Serif CJK SC, Songti SC, serif" font-size="24" font-weight="700" fill="#fff4da">{glyph}</text>',
        ]
    )


def platform(palette: dict, width: float = 144, depth: float = 72) -> str:
    return iso_box(
        96,
        207,
        width,
        depth,
        5,
        lighten(palette["stone"], 0.28),
        darken(palette["stone"], 0.1),
        darken(palette["stone"], 0.24),
    )


def walls_with_gate(palette: dict, ground: float, width: float, height: float, tower: bool) -> str:
    parts = [
        iso_box(96, ground, width, height * 0.52, height, lighten(palette["wall"], 0.12), darken(palette["wall"], 0.08), darken(palette["wall"], 0.22)),
    ]
    # 正面拱门
    gate_x = 96
    gate_y = ground - 1
    parts.append(
        f'<path d="M {gate_x - 13:.1f} {gate_y:.1f} L {gate_x - 13:.1f} {gate_y - 21:.1f} Q {gate_x:.1f} {gate_y - 35:.1f} {gate_x + 13:.1f} {gate_y - 21:.1f} L {gate_x + 13:.1f} {gate_y:.1f} Z" fill="#241612" stroke="{INK}" stroke-width="1.2"/>'
    )
    parts.append(
        f'<path d="M {gate_x - 8:.1f} {gate_y - 3:.1f} L {gate_x - 8:.1f} {gate_y - 19:.1f} Q {gate_x:.1f} {gate_y - 28:.1f} {gate_x + 8:.1f} {gate_y - 19:.1f} L {gate_x + 8:.1f} {gate_y - 3:.1f} Z" fill="#3a2119" opacity="0.95"/>'
    )
    if tower:
        parts.append(roof(96, ground - height + 1, width * 0.6, height * 0.36, 21, palette))
        parts.append(roof(96, ground - height - 9, width * 0.42, height * 0.25, 17, palette))
    return "".join(parts)


def build_tower(level: int, palette: dict) -> str:
    parts = [platform(palette, 128, 64)]
    tiers = level + 1
    tier_widths = [94, 78, 64, 50, 36]
    y = 201.0
    for index in range(tiers):
        w = tier_widths[min(index, len(tier_widths) - 1)]
        d = w * 0.5
        height = 16 - index * 0.8
        parts.append(
            iso_box(
                96,
                y,
                w,
                d,
                height,
                lighten(palette["wall"], 0.2),
                darken(palette["wall"], 0.12),
                darken(palette["wall"], 0.26),
            )
        )
        parts.append(roof(96, y - height + 1, w * 1.28, d * 1.26, 15 + index * 0.6, palette))
        y -= height + 8
    parts.append(line(96, y + 6, 96, y - 18, palette["trim"], 3))
    parts.append(f'<circle cx="96" cy="{y - 21:.1f}" r="4.5" fill="{palette["trim"]}" stroke="{INK}" stroke-width="1"/>')
    if level >= 3:
        parts.append(flag(96 + 39, 199, 45, palette["accent"], palette["trim"]))
        parts.append(flag(96 - 39, 199, 45, palette["accent"], palette["trim"]))
    return "".join(parts)


def build_hall(level: int, palette: dict) -> str:
    parts = [platform(palette, 144, 72)]
    width = [88, 108, 122, 134][level - 1]
    wall_h = [18, 22, 26, 29][level - 1]
    body_y = 201.0
    parts.append(
        iso_box(
            96,
            body_y,
            width,
            width * 0.48,
            wall_h,
            lighten(palette["wall"], 0.2),
            darken(palette["wall"], 0.1),
            darken(palette["wall"], 0.24),
        )
    )
    parts.append(roof(96, body_y - wall_h + 2, width * 1.12, width * 0.57, 20 + level * 2, palette, double=level >= 3))
    if level >= 2:
        parts.append(
            iso_box(96, body_y, width * 0.46, width * 0.18, wall_h * 0.36, lighten(palette["wall"], 0.25), darken(palette["wall"], 0.1), darken(palette["wall"], 0.22))
        )
        parts.append(roof(96, body_y - wall_h * 0.36, width * 0.54, width * 0.22, 8, palette))
    if level >= 3:
        parts.append(roof(96 - width * 0.34, body_y - wall_h + 2, width * 0.36, width * 0.19, 14, palette))
        parts.append(roof(96 + width * 0.34, body_y - wall_h + 2, width * 0.36, width * 0.19, 14, palette))
    if level >= 4:
        parts.append(flag(96 - width * 0.42, 199, 52, palette["accent"], palette["trim"]))
        parts.append(flag(96 + width * 0.42, 199, 52, palette["accent"], palette["trim"]))
        parts.append(
            f'<path d="M {96 - width * 0.22:.1f} 206 L {96 - width * 0.11:.1f} 193 L {96 + width * 0.11:.1f} 193 L {96 + width * 0.22:.1f} 206 Z" fill="{lighten(palette["stone"], 0.22)}" stroke="{darken(palette["stone"], 0.2)}" stroke-width="1"/>'
        )
        for step in range(3):
            parts.append(line(96 - width * 0.17 + step * 2, 203 - step * 4, 96 + width * 0.17 - step * 2, 203 - step * 4, darken(palette["stone"], 0.25), 1.2, 0.7))
    return "".join(parts)


def build_gate(level: int, palette: dict) -> str:
    parts = [platform(palette, 156, 78)]
    width = [104, 128, 146, 160][level - 1]
    height = [25, 36, 45, 56][level - 1]
    parts.append(walls_with_gate(palette, 201, width, height, level >= 2))
    if level >= 3:
        parts.append(
            iso_box(96 - width * 0.38, 201, 22, 18, height * 0.55, lighten(palette["wall"], 0.16), darken(palette["wall"], 0.1), darken(palette["wall"], 0.22))
        )
        parts.append(roof(96 - width * 0.38, 201 - height * 0.55, 30, 24, 13, palette))
        parts.append(
            iso_box(96 + width * 0.38, 201, 22, 18, height * 0.55, lighten(palette["wall"], 0.16), darken(palette["wall"], 0.1), darken(palette["wall"], 0.22))
        )
        parts.append(roof(96 + width * 0.38, 201 - height * 0.55, 30, 24, 13, palette))
    if level >= 4:
        parts.append(flag(96, 201, 70, palette["accent"], palette["trim"]))
        parts.append(f'<path d="M 70 207 L 80 194 L 112 194 L 122 207 Z" fill="{lighten(palette["stone"], 0.2)}" stroke="{darken(palette["stone"], 0.25)}" stroke-width="1"/>')
        for step in range(3):
            parts.append(line(73 + step * 2, 204 - step * 4, 119 - step * 2, 204 - step * 4, darken(palette["stone"], 0.25), 1.2, 0.7))
    return "".join(parts)


def build_market(level: int, palette: dict) -> str:
    parts = [platform(palette, 148, 74)]
    stalls = level
    offsets = [-36, 0, 36, 0] if level == 4 else [-30, 30, 0][:stalls]
    for index in range(stalls):
        cx = 96 + offsets[index % len(offsets)]
        cy = 201 - (16 if index == 3 else 0)
        w = 38 if index < 3 else 62
        h = 12 if index < 3 else 20
        parts.append(
            iso_box(
                cx,
                cy,
                w,
                w * 0.42,
                h,
                lighten(palette["wall"], 0.2),
                darken(palette["wall"], 0.12),
                darken(palette["wall"], 0.24),
            )
        )
        if index == 3:
            parts.append(roof(cx, cy - h + 1, w * 1.3, w * 0.56, 22, palette, double=True))
            parts.append(flag(cx - w * 0.7, cy, 46, palette["accent"], palette["trim"]))
            parts.append(flag(cx + w * 0.7, cy, 46, palette["accent"], palette["trim"]))
        else:
            parts.append(roof(cx, cy - h + 1, w * 1.25, w * 0.52, 12, palette))
            parts.append(f'<rect x="{cx - w * 0.32:.1f}" y="{cy - h * 0.72:.1f}" width="{w * 0.64:.1f}" height="3" fill="{palette["accent"]}" opacity="0.8"/>')
    if level >= 3:
        parts.append(flag(96 - 52, 201, 48, palette["accent"], palette["trim"]))
        parts.append(flag(96 + 52, 201, 48, palette["accent"], palette["trim"]))
    return "".join(parts)


def pond(cx: float, cy: float, w: float, d: float, palette: dict) -> str:
    return "".join(
        [
            f'<ellipse cx="{cx:.1f}" cy="{cy:.1f}" rx="{w / 2:.1f}" ry="{d / 2:.1f}" fill="{darken(palette["water"], 0.14)}" stroke="{darken(palette["water"], 0.35)}" stroke-width="1.2"/>',
            f'<ellipse cx="{cx - w * 0.08:.1f}" cy="{cy - d * 0.05:.1f}" rx="{w * 0.33:.1f}" ry="{d * 0.28:.1f}" fill="{lighten(palette["water"], 0.18)}" opacity="0.7"/>',
            f'<path d="M {cx - w * 0.35:.1f} {cy:.1f} Q {cx:.1f} {cy - d * 0.25:.1f} {cx + w * 0.35:.1f} {cy:.1f}" fill="none" stroke="#d8efe3" stroke-width="1.1" opacity="0.42"/>',
        ]
    )


def build_garden(level: int, palette: dict) -> str:
    parts = [platform(palette, 148, 74)]
    if level >= 2:
        parts.append(pond(96, 202, 100 + level * 6, 42 + level * 3, palette))
    # 主亭
    cx = 96
    base_y = 194
    w = 54 + level * 5
    h = 13 + level * 2
    parts.append(
        iso_box(cx, base_y, w, w * 0.5, h, lighten(palette["wall"], 0.24), darken(palette["wall"], 0.08), darken(palette["wall"], 0.22))
    )
    parts.append(roof(cx, base_y - h + 1, w * 1.42, w * 0.7, 19 + level * 2, palette, double=level >= 4))
    if level >= 3:
        # 再加一座小塔
        parts.append(
            iso_box(cx - 44, base_y, 30, 16, 28, lighten(palette["wall"], 0.2), darken(palette["wall"], 0.1), darken(palette["wall"], 0.23))
        )
        parts.append(roof(cx - 44, base_y - 28 + 1, 38, 22, 16, palette))
        parts.append(roof(cx - 44, base_y - 36, 29, 17, 14, palette))
    trees = 1 + level
    positions = [(-60, 199), (56, 203), (-52, 184), (62, 186), (0, 180)]
    for i in range(min(trees, len(positions))):
        parts.append(tree(96 + positions[i][0], positions[i][1], 0.55 + (i % 2) * 0.12, palette))
    if level >= 4:
        parts.append(flag(96 - 40, 196, 48, palette["accent"], palette["trim"]))
    return "".join(parts)


def build_water(level: int, palette: dict) -> str:
    parts = [platform(palette, 148, 74), pond(96, 200, 126, 58, palette)]
    # 桥/堰：两条石岸，中间桥面
    parts.append(
        iso_box(96, 199, 112 + level * 8, 20 + level * 2, 7, lighten(palette["stone"], 0.25), darken(palette["stone"], 0.12), darken(palette["stone"], 0.27))
    )
    parts.append(
        f'<path d="M {96 - 34:.1f} 196 Q 96 {181 - level * 2:.1f} {96 + 34:.1f} 196" fill="none" stroke="{darken(palette["stone"], 0.35)}" stroke-width="5" stroke-linecap="round"/>'
    )
    parts.append(
        f'<path d="M {96 - 34:.1f} 195 Q 96 {178 - level * 2:.1f} {96 + 34:.1f} 195" fill="none" stroke="{lighten(palette["stone"], 0.32)}" stroke-width="2" stroke-linecap="round"/>'
    )
    if level >= 2:
        parts.append(
            iso_box(96 + 43, 196, 32, 18, 14, lighten(palette["wall"], 0.22), darken(palette["wall"], 0.1), darken(palette["wall"], 0.22))
        )
        parts.append(roof(96 + 43, 196 - 14 + 1, 42, 24, 15, palette))
    if level >= 4:
        parts.append(flag(96 - 49, 198, 47, palette["accent"], palette["trim"]))
    return "".join(parts)


def build_cliff(level: int, palette: dict) -> str:
    parts = [platform(palette, 148, 74)]
    rock_color = darken(palette["stone"], 0.16)
    parts.append(
        poly(
            [(35, 203), (48, 153 - level * 4), (70, 143 - level * 3), (80, 183), (65, 202)],
            rock_color,
            INK,
            1.2,
        )
    )
    parts.append(
        poly(
            [(71, 202), (86, 162 - level * 3), (116, 150 - level * 3), (137, 185), (135, 203)],
            darken(palette["stone"], 0.08),
            INK,
            1.2,
        )
    )
    parts.append(
        poly(
            [(105, 203), (122, 169 - level * 2), (155, 171), (157, 203)],
            darken(palette["stone"], 0.22),
            INK,
            1.2,
        )
    )
    # 石窟佛龛 / 山门
    parts.append(
        f'<path d="M 78 {196} L 78 {166 - level * 2} Q 96 {149 - level * 2} 114 {166 - level * 2} L 114 {196} Z" fill="#201512" stroke="{INK}" stroke-width="1.4"/>'
    )
    parts.append(
        f'<circle cx="96" cy="{177 - level * 2}" r="9" fill="{palette["trim"]}" opacity="0.55"/>'
    )
    parts.append(roof(96, 160 - level * 2, 46, 26, 15, palette))
    if level >= 3:
        parts.append(roof(96, 177 - level * 2, 38, 22, 12, palette))
    if level >= 4:
        parts.append(flag(123, 199, 56, palette["accent"], palette["trim"]))
    return "".join(parts)


BUILDERS = {
    "tower": build_tower,
    "hall": build_hall,
    "gate": build_gate,
    "market": build_market,
    "garden": build_garden,
    "water": build_water,
    "cliff": build_cliff,
}


def frame_svg(archetype: str, level: int, palette: dict) -> str:
    return BUILDERS[archetype](level, palette)


def city_sheet_svg(city_id: str) -> str:
    palette = CITY_STYLES[city_id]
    frames: list[str] = []
    for landmark_index, archetype in enumerate(LANDMARK_STYLES[city_id]):
        for level in range(1, 5):
            frame_index = landmark_index * 4 + (level - 1)
            frames.append(
                f'<g transform="translate({frame_index * FRAME_W} 0)">'
                f"{frame_svg(archetype, level, palette)}</g>"
            )
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{FRAME_W * FRAMES_PER_CITY}" height="{FRAME_H}" '
        f'viewBox="0 0 {FRAME_W * FRAMES_PER_CITY} {FRAME_H}">'
        f"{''.join(frames)}</svg>"
    )


def render_city(city_id: str, target: Path) -> None:
    svg = city_sheet_svg(city_id)
    with tempfile.TemporaryDirectory() as temporary:
        svg_path = Path(temporary) / "city.svg"
        png_path = Path(temporary) / "city.png"
        svg_path.write_text(svg, encoding="utf-8")
        subprocess.run(
            [
                "rsvg-convert",
                "--background-color",
                "none",
                "--width",
                str(FRAME_W * FRAMES_PER_CITY),
                "--height",
                str(FRAME_H),
                "--output",
                str(png_path),
                str(svg_path),
            ],
            check=True,
        )
        image = Image.open(png_path).convert("RGBA")
        target.parent.mkdir(parents=True, exist_ok=True)
        image.save(target, "WEBP", quality=88, method=6)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for city_id in CITY_STYLES:
        render_city(city_id, OUT / f"{city_id}.webp")
        print("wrote", OUT / f"{city_id}.webp")


if __name__ == "__main__":
    main()
