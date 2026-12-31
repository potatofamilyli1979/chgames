#!/usr/bin/env python3
"""生成大富翁旧版水浒角色行走精灵（15 位 × 8 方向 = 120 张）。

每张表为横向 5 帧（第 1 帧 idle，后 4 帧 walk），单帧 128×192，
透明背景，输出 public/sprites/<角色id>-<方向>.webp。

注意：这是旧版 2.5D 素材生成器。当前游戏角色池只保留 6 人，六人的行走精灵已换成
Q 版 3D 描边（见 art-source/README-chibi.md 与 art-source/build_runtime_assets.py）；
本脚本只用于重建其余 9 位旧角色的备用素材，不会生成新的 Q 版精灵。

角色采用固定 3/4 视线的古风戏偶画法：工笔线条、泥金饰边、纯色剪影。
所有方向独立绘制，左右方向不通过运行时 CSS 镜像得到；道具（扇、斧、刀、
长枪、酒旗、琵琶等）均在角色自己的方向上重新定位。

用法：
  python3 scripts/generate-sprites.py
依赖：rsvg-convert、Pillow。
"""
from __future__ import annotations

import math
import subprocess
import tempfile
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "sprites"
W, H = 128, 192
FRAMES = 5
DIRECTIONS = (
    "down",
    "down-right",
    "right",
    "up-right",
    "up",
    "up-left",
    "left",
    "down-left",
)
FRONT_DIAGONALS = ("down-right", "down-left")
BACK_DIAGONALS = ("up-right", "up-left")
DIAGONALS = FRONT_DIAGONALS + BACK_DIAGONALS
BACK_VIEWS = ("up", "up-right", "up-left")

INK = "#22140f"
SKIN_SHADOW = "#b77754"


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


def facing_of(direction: str) -> int:
    return 1 if direction in ("right", "down-right", "up-right") else -1


DESIGNS = {
    "songjiang": dict(
        robe="#303746", trim="#d1aa5f", sash="#7c1f1f", skin="#e6b28a",
        hair="#1c1714", hat="scholar", prop="scroll", beard="long", width=1.0, height=1.0,
    ),
    "likui": dict(
        robe="#241f1c", trim="#a32820", sash="#8c231c", skin="#c98a5d",
        hair="#17120f", hat="wild", prop="axes", beard="full", width=1.12, height=1.0,
    ),
    "wusong": dict(
        robe="#2e4a70", trim="#c3a160", sash="#5a4a35", skin="#d79a6b",
        hair="#1b1613", hat="hero", prop="staff", beard="short", width=1.02, height=1.0,
    ),
    "linchong": dict(
        robe="#3d4b5b", trim="#aeb9c5", sash="#7b1f1f", skin="#e0aa7d",
        hair="#1b1714", hat="helmet", prop="spear", beard="short", width=1.02, height=1.0,
    ),
    "luzhishen": dict(
        robe="#6f4b2d", trim="#d6a64b", sash="#a22f26", skin="#c98c62",
        hair="#1a1410", hat="bald", prop="monkStaff", beard="full", beads=True,
        width=1.18, height=1.0,
    ),
    "shiqian": dict(
        robe="#37414d", trim="#b8b8b8", sash="#2d2d2d", skin="#d4a071",
        hair="#181513", hat="thief", prop="rope", beard="none", width=0.92, height=0.96,
    ),
    "wuyong": dict(
        robe="#e6dcc3", trim="#35404f", sash="#3b4a5a", skin="#e4b58a",
        hair="#1c1714", hat="dao", prop="featherFan", beard="goatee", width=0.96, height=1.02,
    ),
    "wudalang": dict(
        robe="#7b5a3c", trim="#d5b06a", sash="#8b3a2f", skin="#d59a6d",
        hair="#1c1714", hat="cap", prop="tray", beard="short", width=1.02, height=0.82,
        apron="#e8dcc4",
    ),
    "sunerniang": dict(
        female=True, robe="#9d2f2b", trim="#d7ae63", sash="#3e2a23", skin="#e7b58d",
        hair="#1b1512", hat="scarfRed", prop="cleaver", beard="none", width=0.94, height=0.98,
        apron="#e6d4b6",
    ),
    "husanniang": dict(
        female=True, robe="#b43a35", trim="#e1b966", sash="#3b3b3b", skin="#eab992",
        hair="#191410", hat="ponytail", prop="swords", beard="none", armor=True,
        width=0.96, height=1.0,
    ),
    "panjinlian": dict(
        female=True, robe="#b94d6a", trim="#ead7a6", sash="#5c7a54", skin="#f0c7a0",
        hair="#1a1411", hat="hairpin", prop="fan", beard="none", width=0.9, height=0.98,
    ),
    "wangpo": dict(
        female=True, old=True, robe="#4a4a43", trim="#9e8b67", sash="#3a2b24",
        skin="#d8b193", hair="#8f8d87", hat="oldBun", prop="cane", beard="none",
        width=0.98, height=0.94,
    ),
    "gudasao": dict(
        female=True, robe="#3d5f48", trim="#c9a25d", sash="#7e2a22", skin="#d7a57e",
        hair="#1c1613", hat="scarfGreen", prop="cleaver", beard="none", width=1.14,
        height=0.98, apron="#e7dcc4",
    ),
    "yanpoxi": dict(
        female=True, robe="#624a7e", trim="#d4b16f", sash="#3a2b39", skin="#eec4a2",
        hair="#1b1512", hat="hairpin", prop="pipa", beard="none", width=0.9, height=0.98,
    ),
    "lishishi": dict(
        female=True, robe="#394f74", trim="#e7c87b", sash="#7a2e4a", skin="#f1caa8",
        hair="#1a1411", hat="courtHair", prop="qin", beard="none", width=0.9, height=1.0,
    ),
}


def shadow() -> str:
    return '<ellipse cx="64" cy="177" rx="31" ry="7.5" fill="#170b08" opacity="0.38"/>'


def boot(x: float, y: float, fill: str = "#2c1c16", facing: int = 0) -> str:
    toe = 5 * facing
    return (
        f'<path d="M {x - 6} {y - 6} L {x + 6} {y - 6} L {x + 7} {y} '
        f'Q {x + 7 + toe} {y + 3} {x + 2 + toe} {y + 3} L {x - 6} {y + 3} Z" '
        f'fill="{fill}" stroke="{INK}" stroke-width="1.8" stroke-linejoin="round"/>'
    )


def legs_and_boots(design: dict, direction: str, phase: int) -> str:
    side = direction in ("left", "right")
    facing = facing_of(direction)
    walk = [0, 1, 0, -1, 0][phase]
    parts: list[str] = []
    if side:
        # 侧身：前腿向前迈，后腿在后；第 2/4 帧并拢。
        front_x = 68 + walk * 7 * facing
        back_x = 60 - walk * 5 * facing
        front_y = 169 - (3 if phase == 1 else 0)
        parts.append(
            f'<path d="M 57 145 L 69 145 L {front_x} 170 L {front_x - 8} 170 Z" '
            f'fill="{darken(design["robe"], 0.18)}" stroke="{INK}" stroke-width="1.4"/>'
        )
        parts.append(boot(front_x, front_y, "#2c1c16", facing))
        parts.append(
            f'<path d="M 52 145 L 62 145 L {back_x} 169 L {back_x - 8} 169 Z" '
            f'fill="{darken(design["robe"], 0.32)}" stroke="{INK}" stroke-width="1.4"/>'
        )
        parts.append(boot(back_x, 169, "#241711", facing))
    else:
        lift_left = 4 if phase == 1 else 0
        lift_right = 4 if phase == 3 else 0
        parts.append(
            f'<path d="M 52 145 L 62 145 L 61 {169 - lift_left} L 51 {169 - lift_left} Z" '
            f'fill="{darken(design["robe"], 0.2)}" stroke="{INK}" stroke-width="1.4"/>'
        )
        parts.append(boot(56, 168 - lift_left))
        parts.append(
            f'<path d="M 66 145 L 76 145 L 77 {169 - lift_right} L 67 {169 - lift_right} Z" '
            f'fill="{darken(design["robe"], 0.2)}" stroke="{INK}" stroke-width="1.4"/>'
        )
        parts.append(boot(72, 168 - lift_right))
    return "".join(parts)


def robe_path(design: dict, direction: str) -> str:
    side = direction in ("left", "right")
    female = design.get("female", False)
    robe = design["robe"]
    if side:
        return (
            f'<path d="M 51 84 Q 63 75 78 84 L 81 152 Q 64 164 47 153 Z" '
            f'fill="url(#robe)" stroke="{INK}" stroke-width="2"/>'
        )
    half = 24 if female else 26
    return (
        f'<path d="M {64 - half} 85 Q 64 73 {64 + half} 85 '
        f'L {64 + half + 6} 154 Q 64 166 {64 - half - 6} 154 Z" '
        f'fill="url(#robe)" stroke="{INK}" stroke-width="2"/>'
    )


def robe_details(design: dict, direction: str) -> str:
    trim = design["trim"]
    sash = design["sash"]
    side = direction in ("left", "right")
    facing = facing_of(direction)
    parts: list[str] = []
    if side:
        parts.append(
            f'<path d="M 51 84 Q 63 76 77 84 L 78 98 Q 64 90 50 98 Z" fill="{lighten(design["robe"], 0.16)}" opacity="0.65"/>'
        )
        parts.append(
            f'<path d="M 48 151 Q 64 162 80 151" fill="none" stroke="{trim}" stroke-width="3" opacity="0.9"/>'
        )
        parts.append(
            f'<path d="M 50 105 Q 64 111 79 105 L 79 113 Q 64 119 50 113 Z" fill="{sash}" stroke="{INK}" stroke-width="1.2"/>'
        )
        parts.append(
            f'<path d="M {60 + facing * 4} 112 Q {58 + facing * 15} 124 {54 + facing * 12} 139" '
            f'fill="none" stroke="{trim}" stroke-width="2" opacity="0.8"/>'
        )
    else:
        parts.append(
            f'<path d="M 40 85 Q 64 94 88 85 L 86 98 Q 64 107 42 98 Z" fill="{lighten(design["robe"], 0.16)}" opacity="0.7"/>'
        )
        parts.append(
            f'<path d="M 35 153 Q 64 164 93 153" fill="none" stroke="{trim}" stroke-width="3" opacity="0.9"/>'
        )
        parts.append(
            f'<path d="M 38 105 Q 64 112 90 105 L 90 114 Q 64 121 38 114 Z" fill="{sash}" stroke="{INK}" stroke-width="1.2"/>'
        )
        parts.append(
            f'<path d="M 64 114 Q 58 128 60 143" fill="none" stroke="{trim}" stroke-width="2" opacity="0.8"/>'
        )
    if design.get("apron"):
        apron = design["apron"]
        if side:
            parts.append(
                f'<path d="M 54 112 Q 68 111 76 116 L 77 147 Q 65 154 53 148 Z" fill="{apron}" opacity="0.9" stroke="{darken(apron, 0.25)}" stroke-width="1"/>'
            )
        else:
            parts.append(
                f'<path d="M 51 111 Q 64 108 77 111 L 80 148 Q 64 156 48 148 Z" fill="{apron}" opacity="0.92" stroke="{darken(apron, 0.25)}" stroke-width="1"/>'
            )
    if design.get("armor"):
        for y in (92, 103):
            if side:
                parts.append(
                    f'<path d="M 52 {y} Q 64 {y - 4} 77 {y} L 77 {y + 5} Q 64 {y + 2} 52 {y + 5} Z" fill="{trim}" opacity="0.65" stroke="{darken(trim, 0.4)}" stroke-width="1"/>'
                )
            else:
                parts.append(
                    f'<path d="M 43 {y} Q 64 {y - 5} 85 {y} L 85 {y + 5} Q 64 {y + 2} 43 {y + 5} Z" fill="{trim}" opacity="0.65" stroke="{darken(trim, 0.4)}" stroke-width="1"/>'
                )
    if design.get("beads"):
        for offset in range(-3, 4):
            x = 64 + offset * 4
            y = 96 + abs(offset) * 1.4
            parts.append(f'<circle cx="{x}" cy="{y}" r="2.2" fill="#e9d9b5" stroke="#6e4b22" stroke-width="0.8"/>')
    return "".join(parts)


def sleeves(design: dict, direction: str, phase: int) -> str:
    trim = design["trim"]
    side = direction in ("left", "right")
    facing = facing_of(direction)
    swing = [0, 1, 0, -1, 0][phase]
    parts: list[str] = []
    if side:
        # 前臂随步伐前后摆动
        hand_x = 94 + swing * 3 * facing
        hand_y = 112 + (1 if phase in (1, 3) else 0)
        parts.append(
            f'<path d="M 66 90 Q {78 + facing * 4} 90 {hand_x - facing * 5} {hand_y - 5} '
            f'Q {hand_x - facing * 2} {hand_y + 2} {hand_x - facing * 11} {hand_y + 6} '
            f'L 64 106 Z" fill="url(#sleeve)" stroke="{INK}" stroke-width="1.7"/>'
        )
        parts.append(
            f'<path d="M {hand_x - facing * 9} {hand_y - 1} L {hand_x - facing * 2} {hand_y - 4}" '
            f'stroke="{trim}" stroke-width="2" opacity="0.8"/>'
        )
        parts.append(
            f'<circle cx="{hand_x}" cy="{hand_y}" r="5.5" fill="url(#skin)" stroke="{INK}" stroke-width="1.3"/>'
        )
        # 后臂
        parts.append(
            f'<path d="M 54 92 Q 45 100 48 120 Q 53 126 59 119 L 62 104 Z" fill="{darken(design["robe"], 0.2)}" stroke="{INK}" stroke-width="1.5"/>'
        )
    else:
        left_y = 114 - swing * 2
        right_y = 114 + swing * 2
        parts.append(
            f'<path d="M 42 88 Q 29 94 27 {left_y} Q 33 {left_y + 7} 40 {left_y + 2} L 47 96 Z" '
            f'fill="url(#sleeve)" stroke="{INK}" stroke-width="1.6"/>'
        )
        parts.append(
            f'<circle cx="29" cy="{left_y + 3}" r="5.2" fill="url(#skin)" stroke="{INK}" stroke-width="1.3"/>'
        )
        parts.append(
            f'<path d="M 86 88 Q 99 94 101 {right_y} Q 95 {right_y + 7} 88 {right_y + 2} L 81 96 Z" '
            f'fill="url(#sleeve)" stroke="{INK}" stroke-width="1.6"/>'
        )
        parts.append(
            f'<circle cx="99" cy="{right_y + 3}" r="5.2" fill="url(#skin)" stroke="{INK}" stroke-width="1.3"/>'
        )
        parts.append(
            f'<path d="M 37 116 L 42 98 M 91 116 L 86 98" stroke="{trim}" stroke-width="2" opacity="0.75"/>'
        )
    return "".join(parts)


def head_and_hat(design: dict, direction: str, phase: int) -> str:
    side = direction in ("left", "right")
    back = direction in BACK_VIEWS
    back_diag = direction in BACK_DIAGONALS
    front_diag = direction in FRONT_DIAGONALS
    facing = facing_of(direction)
    skin = design["skin"]
    hair = design["hair"]
    hat = design["hat"]
    female = design.get("female", False)
    old = design.get("old", False)
    parts: list[str] = []

    # 后面的头发（长发、马尾、发髻）
    if female:
        parts.append(
            f'<path d="M 43 49 Q 40 72 45 100 Q 49 108 54 100 L 57 60 Z" fill="{darken(hair, 0.05)}" stroke="{INK}" stroke-width="1.2"/>'
        )
        parts.append(
            f'<path d="M 85 49 Q 88 72 83 100 Q 79 108 74 100 L 71 60 Z" fill="{darken(hair, 0.05)}" stroke="{INK}" stroke-width="1.2"/>'
        )
    if hat == "ponytail":
        parts.append(
            f'<path d="M 72 36 Q 95 32 91 66 Q 88 82 80 89" fill="none" stroke="{hair}" stroke-width="10" stroke-linecap="round"/>'
        )
        parts.append(
            f'<path d="M 73 40 Q 88 40 87 58" fill="none" stroke="#a52f28" stroke-width="3"/>'
        )

    # 头与脸
    if side:
        parts.append(
            f'<g transform="translate(64 57) scale({facing} 1)">'
            f'<ellipse cx="0" cy="0" rx="18" ry="21" fill="url(#skin)" stroke="{INK}" stroke-width="1.8"/>'
            f'<path d="M -16 -12 Q -10 -28 8 -26 Q 20 -23 19 -7 L 12 -16 Q 2 -21 -8 -17 Z" fill="{hair}"/>'
            f'<circle cx="-3" cy="-3" r="1.5" fill="{INK}"/>'
            f'<path d="M -7 -7 Q -3 -9 1 -6" fill="none" stroke="{INK}" stroke-width="1.1"/>'
            f'<path d="M 14 -1 Q 20 1 15 5" fill="none" stroke="{INK}" stroke-width="1.2"/>'
            f'<path d="M 3 9 Q 7 10 9 8" fill="none" stroke="#7e2b22" stroke-width="1.3"/>'
            + (
                f'<path d="M -8 -8 L 4 -9" stroke="#8b8074" stroke-width="1.2"/>'
                if old
                else ""
            )
            + face_hair_side(design)
            + "</g>"
        )
    elif back_diag:
        # 3/4 背向：后脑勺 + 朝向一侧的脸颊与耳朵。
        parts.append(
            f'<g transform="translate(64 57)">'
            f'<ellipse cx="0" cy="0" rx="18" ry="21" fill="{hair}" stroke="{INK}" stroke-width="1.8"/>'
            f'<path d="M {12 * facing} -8 Q {21 * facing} 1 {14 * facing} 12 Q {9 * facing} 6 {10 * facing} -2 Z" fill="url(#skin)" stroke="{INK}" stroke-width="1.2"/>'
            f'<path d="M {17 * facing} -2 Q {22 * facing} 3 {16 * facing} 7" fill="url(#skin)" stroke="{INK}" stroke-width="1.2"/>'
            f'<path d="M -14 -12 Q -4 -22 10 -16 L 8 -8 Q -2 -12 -10 -8 Z" fill="{lighten(hair, 0.12)}" opacity="0.6"/>'
            f"</g>"
        )
        if female and hat not in ("scarfRed", "scarfGreen", "courtHair", "oldBun"):
            parts.append(
                f'<path d="M 48 52 Q 64 30 80 52 L 78 79 Q 64 86 50 79 Z" fill="{hair}" stroke="{INK}" stroke-width="1.2"/>'
            )
    elif back:
        parts.append(
            f'<ellipse cx="64" cy="57" rx="18" ry="21" fill="{hair}" stroke="{INK}" stroke-width="1.8"/>'
        )
        # 发髻/头巾的后视
        if female and hat not in ("scarfRed", "scarfGreen", "courtHair", "oldBun"):
            parts.append(
                f'<path d="M 48 52 Q 64 30 80 52 L 78 79 Q 64 86 50 79 Z" fill="{hair}" stroke="{INK}" stroke-width="1.2"/>'
            )
    elif front_diag:
        # 3/4 正向：正面五官向行进方向偏一点，保留两侧头发与近侧耳朵。
        offset = facing * 2
        parts.append(
            f'<g transform="translate({64 + offset} 57)">'
            f'<ellipse cx="0" cy="0" rx="18" ry="21" fill="url(#skin)" stroke="{INK}" stroke-width="1.8"/>'
            f'<path d="M -18 -12 Q -12 -29 8 -27 Q 20 -24 18 -7 L 12 -17 Q 1 -22 -10 -18 Z" fill="{hair}" stroke="{INK}" stroke-width="1"/>'
            f'<path d="M -7 0 Q -3 -3 1 0" fill="none" stroke="{INK}" stroke-width="1.3" stroke-linecap="round"/>'
            f'<path d="M 5 0 Q 9 -3 13 0" fill="none" stroke="{INK}" stroke-width="1.3" stroke-linecap="round"/>'
            f'<path d="M -9 -5 Q -5 -7 0 -5 M 5 -5 Q 9 -7 14 -5" fill="none" stroke="#5d4636" stroke-width="1.1" stroke-linecap="round"/>'
            f'<path d="M 2 1 Q {4 + offset * 0.4} 7 {1 + offset * 0.2} 10" fill="none" stroke="{SKIN_SHADOW}" stroke-width="1.2"/>'
            f'<path d="M -2 15 Q 4 17 9 14" fill="none" stroke="#8a3228" stroke-width="1.5" stroke-linecap="round"/>'
            f'<path d="M {-15} -2 Q {-22} 2 {-15} 8" fill="none" stroke="url(#skin)" stroke-width="4" stroke-linecap="round"/>'
            + (
                f'<path d="M -10 -8 L 2 -9" stroke="#8b8074" stroke-width="1.2"/>'
                if old
                else ""
            )
            + "</g>"
        )
        if female:
            parts.append(face_hair_front(design))
    else:
        parts.append(
            f'<ellipse cx="64" cy="57" rx="18" ry="21" fill="url(#skin)" stroke="{INK}" stroke-width="1.8"/>'
        )
        # 头发：额前与两侧
        parts.append(
            f'<path d="M 45 55 Q 43 33 64 30 Q 85 33 83 55 L 79 45 Q 64 39 49 45 Z" fill="{hair}" stroke="{INK}" stroke-width="1.2"/>'
        )
        if female:
            parts.append(
                f'<path d="M 48 52 Q 53 38 64 37 Q 75 38 80 52 L 79 42 Q 64 32 49 42 Z" fill="{lighten(hair, 0.1)}"/>'
            )
        # 面部
        eye_color = INK
        parts.append(
            f'<path d="M 54 56 Q 57 53.5 60 56" fill="none" stroke="{eye_color}" stroke-width="1.4" stroke-linecap="round"/>'
            f'<path d="M 68 56 Q 71 53.5 74 56" fill="none" stroke="{eye_color}" stroke-width="1.4" stroke-linecap="round"/>'
            f'<path d="M 53 51 Q 57 49 61 51 M 67 51 Q 71 49 75 51" fill="none" stroke="#5d4636" stroke-width="1.2" stroke-linecap="round"/>'
            f'<path d="M 64 57 L 63 66 Q 64 68 66 66" fill="none" stroke="{SKIN_SHADOW}" stroke-width="1.2"/>'
            f'<path d="M 59 71 Q 64 73 69 71" fill="none" stroke="#8a3228" stroke-width="1.5" stroke-linecap="round"/>'
        )
        if old:
            parts.append(
                f'<path d="M 51 63 Q 54 64 56 63 M 72 63 Q 74 64 77 63" fill="none" stroke="#b58d76" stroke-width="1"/>'
            )
        parts.append(face_hair_front(design))
    parts.append(hat_svg(design, direction))
    parts.append(beard_svg(design, direction))
    return "".join(parts)


def face_hair_side(design: dict) -> str:
    """侧脸鬓发与发带。坐标在 translate(64)/scale(facing) 内。"""
    female = design.get("female", False)
    hair = design["hair"]
    if female:
        return (
            f'<path d="M -16 -10 Q -24 2 -19 22 Q -13 29 -10 18 L -10 -3 Z" fill="{hair}"/>'
            f'<circle cx="-17" cy="-14" r="5" fill="{hair}"/>'
        )
    return f'<path d="M -16 -12 Q -20 -2 -16 12 L -12 2 L -12 -10 Z" fill="{hair}"/>'


def face_hair_front(design: dict) -> str:
    hair = design["hair"]
    female = design.get("female", False)
    if female:
        return (
            f'<path d="M 45 51 Q 48 38 56 35 Q 52 48 51 57 Z" fill="{hair}"/>'
            f'<path d="M 83 51 Q 80 38 72 35 Q 76 48 77 57 Z" fill="{hair}"/>'
            f'<path d="M 57 31 Q 64 26 71 31" fill="none" stroke="#d4ae64" stroke-width="2"/>'
        )
    return ""


def hat_svg(design: dict, direction: str) -> str:
    hat = design["hat"]
    trim = design["trim"]
    hair = design["hair"]
    skin = design["skin"]
    facing = facing_of(direction)
    side = direction in ("left", "right")
    back = direction == "up"
    parts: list[str] = []

    if hat == "scholar" or hat == "dao":
        if hat == "scholar":
            parts.append(
                '<path d="M 43 48 Q 64 24 85 48 L 86 55 Q 64 44 42 55 Z" fill="#1e1c1d" stroke="#0d0b0b" stroke-width="1.6"/>'
                '<path d="M 44 53 Q 34 70 31 88 M 84 53 Q 94 70 97 88" fill="none" stroke="#1e1c1d" stroke-width="5" stroke-linecap="round"/>'
            )
        else:
            parts.append(
                '<path d="M 47 43 L 54 22 L 74 22 L 81 43 Z" fill="#1e1c1d" stroke="#0d0b0b" stroke-width="1.5"/>'
                '<path d="M 46 44 Q 64 35 82 44 L 82 50 Q 64 42 46 50 Z" fill="#2f2b2c" stroke="#0d0b0b" stroke-width="1.4"/>'
                '<path d="M 84 48 Q 96 57 100 75 M 44 48 Q 32 57 28 75" fill="none" stroke="#1e1c1d" stroke-width="4" stroke-linecap="round"/>'
            )
        parts.append(f'<path d="M 46 49 Q 64 40 82 49" fill="none" stroke="{trim}" stroke-width="2.2"/>')
        if hat == "dao":
            parts.append(
                '<path d="M 64 20 Q 55 8 43 9 Q 52 14 58 24 Z" fill="#e9e1cd" stroke="#8c8067" stroke-width="1"/>'
            )
    elif hat == "wild":
        parts.append(
            f'<path d="M 43 50 Q 36 30 49 34 Q 47 17 63 28 Q 76 12 78 33 Q 92 30 86 50 Z" '
            f'fill="{hair}" stroke="{INK}" stroke-width="1.6"/>'
            '<path d="M 44 45 Q 64 36 84 45" fill="none" stroke="#a52f28" stroke-width="5"/>'
        )
    elif hat == "hero":
        parts.append(
            f'<circle cx="64" cy="28" r="10" fill="{hair}" stroke="{INK}" stroke-width="1.4"/>'
            f'<path d="M 44 49 Q 64 42 84 49 L 84 53 Q 64 47 44 53 Z" fill="#d5c08a" stroke="#66532b" stroke-width="1.2"/>'
            f'<path d="M 45 43 Q 64 28 83 43 Q 64 37 45 43 Z" fill="{hair}"/>'
        )
    elif hat == "helmet":
        parts.append(
            f'<path d="M 43 48 Q 64 22 85 48 L 85 55 Q 64 44 43 55 Z" fill="#8996a1" stroke="#303a42" stroke-width="1.8"/>'
            f'<path d="M 64 17 Q 69 7 82 8 Q 73 13 69 23 Z" fill="#b43a35"/>'
            f'<path d="M 43 52 Q 34 61 32 75 M 85 52 Q 94 61 96 75" fill="none" stroke="#8996a1" stroke-width="5"/>'
            f'<path d="M 44 49 Q 64 38 84 49" fill="none" stroke="{trim}" stroke-width="2"/>'
        )
    elif hat == "bald":
        parts.append(
            f'<path d="M 47 42 Q 64 18 81 42 Q 64 33 47 42 Z" fill="{skin}"/>'
            f'<circle cx="58" cy="36" r="1.1" fill="#9a6846"/><circle cx="64" cy="32" r="1.1" fill="#9a6846"/><circle cx="70" cy="36" r="1.1" fill="#9a6846"/>'
        )
    elif hat == "thief":
        parts.append(
            f'<path d="M 43 51 Q 64 25 85 51 L 84 66 Q 64 70 44 66 Z" fill="#1c1a1b"/>'
            f'<path d="M 48 66 Q 64 74 80 66 L 78 79 Q 64 84 50 79 Z" fill="#151314"/>'
            f'<circle cx="64" cy="30" r="8" fill="{hair}" stroke="{INK}" stroke-width="1.2"/>'
        )
    elif hat == "cap":
        parts.append(
            f'<path d="M 45 54 Q 64 36 83 54 L 82 59 Q 64 51 46 59 Z" fill="#6d4a2f" stroke="#2d1d12" stroke-width="1.4"/>'
            f'<path d="M 63 39 Q 64 30 67 34 L 66 43 Z" fill="#6d4a2f"/>'
        )
    elif hat in ("scarfRed", "scarfGreen"):
        color = "#a52f28" if hat == "scarfRed" else "#3d6350"
        parts.append(
            f'<path d="M 43 52 Q 64 24 85 52 Q 85 59 82 63 Q 64 52 46 63 Q 43 59 43 52 Z" fill="{color}" stroke="{darken(color, 0.3)}" stroke-width="1.4"/>'
            f'<path d="M 42 52 Q 31 58 28 70 M 86 52 Q 97 58 100 70" fill="none" stroke="{color}" stroke-width="6" stroke-linecap="round"/>'
            f'<path d="M 47 51 Q 64 42 81 51" fill="none" stroke="{lighten(color, 0.2)}" stroke-width="1.5" opacity="0.8"/>'
        )
    elif hat == "ponytail":
        parts.append(
            f'<path d="M 45 48 Q 64 24 83 48 L 83 54 Q 64 44 45 54 Z" fill="{hair}" stroke="{INK}" stroke-width="1.3"/>'
            f'<path d="M 76 34 Q 89 42 88 64" fill="none" stroke="#a52f28" stroke-width="3"/>'
            f'<circle cx="64" cy="32" r="6" fill="{hair}"/>'
        )
    elif hat == "hairpin":
        parts.append(
            f'<path d="M 45 48 Q 64 22 83 48 L 83 53 Q 64 42 45 53 Z" fill="{hair}" stroke="{INK}" stroke-width="1.3"/>'
            f'<path d="M 76 28 L 94 20" stroke="#e1bd67" stroke-width="2.4" stroke-linecap="round"/>'
            f'<circle cx="94" cy="20" r="3" fill="#e8d5a3"/>'
            f'<circle cx="88" cy="36" r="2" fill="#d4ae64"/>'
        )
    elif hat == "oldBun":
        parts.append(
            f'<path d="M 44 51 Q 64 28 84 51 L 84 57 Q 64 48 44 57 Z" fill="{hair}" stroke="#4f4c47" stroke-width="1.2"/>'
            f'<circle cx="64" cy="31" r="9" fill="{hair}" stroke="#4f4c47" stroke-width="1.2"/>'
            f'<path d="M 56 30 L 73 36" stroke="#7a5a3b" stroke-width="2"/>'
        )
    elif hat == "courtHair":
        parts.append(
            f'<path d="M 42 48 Q 64 20 86 48 L 84 57 Q 64 46 44 57 Z" fill="{hair}" stroke="{INK}" stroke-width="1.3"/>'
            f'<circle cx="45" cy="35" r="8" fill="{hair}"/><circle cx="83" cy="35" r="8" fill="{hair}"/>'
            f'<path d="M 38 28 L 92 22" stroke="#e2c277" stroke-width="2.2"/>'
            f'<circle cx="45" cy="33" r="2.2" fill="#f0dfb4"/><circle cx="83" cy="33" r="2.2" fill="#f0dfb4"/>'
            f'<path d="M 64 25 Q 71 18 77 22 Q 70 23 67 29 Z" fill="#a94a61"/>'
        )
    return "".join(parts)


def beard_svg(design: dict, direction: str) -> str:
    beard = design.get("beard", "none")
    if beard == "none":
        return ""
    hair = design["hair"]
    side = direction in ("left", "right")
    back = direction in BACK_VIEWS
    if back:
        return ""
    if side:
        if beard == "long":
            return f'<path d="M 67 72 Q 82 83 79 101 Q 73 95 69 82 Z" fill="{hair}" opacity="0.92"/>'
        if beard == "full":
            return f'<path d="M 66 71 Q 84 76 82 94 Q 75 90 70 79 Z" fill="{hair}" opacity="0.92"/>'
        if beard == "short":
            return f'<path d="M 69 72 Q 78 78 76 86 Q 72 82 69 78 Z" fill="{hair}" opacity="0.86"/>'
        if beard == "goatee":
            return f'<path d="M 69 73 Q 75 80 71 91 Q 68 82 66 76 Z" fill="{hair}" opacity="0.9"/>'
        return ""
    if beard == "long":
        return (
            f'<path d="M 54 74 Q 64 80 74 74 Q 77 96 64 108 Q 52 96 54 74 Z" fill="{hair}" opacity="0.94"/>'
            f'<path d="M 53 70 Q 64 77 75 70 Q 64 74 53 70 Z" fill="{hair}"/>'
        )
    if beard == "full":
        return (
            f'<path d="M 49 67 Q 64 82 79 67 Q 82 90 64 96 Q 46 90 49 67 Z" fill="{hair}" opacity="0.94"/>'
            f'<path d="M 53 70 Q 64 79 75 70 Q 64 73 53 70 Z" fill="{hair}"/>'
        )
    if beard == "short":
        return f'<path d="M 55 73 Q 64 80 73 73 Q 72 84 64 88 Q 56 84 55 73 Z" fill="{hair}" opacity="0.9"/>'
    if beard == "goatee":
        return f'<path d="M 61 73 Q 64 77 67 73 Q 68 88 64 97 Q 60 88 61 73 Z" fill="{hair}" opacity="0.9"/>'
    return ""


def prop_back(design: dict, direction: str) -> str:
    prop = design["prop"]
    side = direction in ("left", "right") or direction in DIAGONALS
    facing = facing_of(direction)
    trim = design["trim"]
    parts: list[str] = []
    if prop == "axes":
        # 双斧从背后交叉而出
        parts.append(
            '<path d="M 35 154 L 93 64" stroke="#5c3a20" stroke-width="4" stroke-linecap="round"/>'
            '<path d="M 93 154 L 35 64" stroke="#5c3a20" stroke-width="4" stroke-linecap="round"/>'
            '<path d="M 84 72 Q 103 60 109 80 Q 98 88 89 82 Z" fill="#b8c1c7" stroke="#3e464c" stroke-width="1.4"/>'
            '<path d="M 44 72 Q 25 60 19 80 Q 30 88 39 82 Z" fill="#b8c1c7" stroke="#3e464c" stroke-width="1.4"/>'
        )
    elif prop == "swords":
        parts.append(
            '<path d="M 38 152 L 98 58" stroke="#d7dee1" stroke-width="5" stroke-linecap="round"/>'
            '<path d="M 90 152 L 30 58" stroke="#d7dee1" stroke-width="5" stroke-linecap="round"/>'
            '<path d="M 86 64 Q 106 48 111 70 Q 99 79 92 71 Z" fill="#b8c1c7" stroke="#3e464c" stroke-width="1"/>'
            '<path d="M 42 64 Q 22 48 17 70 Q 29 79 36 71 Z" fill="#b8c1c7" stroke="#3e464c" stroke-width="1"/>'
            f'<path d="M 43 112 L 55 108 M 85 112 L 73 108" stroke="{trim}" stroke-width="3"/>'
        )
    elif prop == "spear":
        x = 98 if not side else 64 + facing * 28
        parts.append(
            f'<path d="M {x} 156 L {x + facing * 3} 50" stroke="#6a4528" stroke-width="3.5" stroke-linecap="round"/>'
            f'<path d="M {x + facing * 3} 51 L {x + facing * 3 - 6} 63 L {x + facing * 3} 75 L {x + facing * 3 + 6} 63 Z" fill="#d3dce1" stroke="#40484e" stroke-width="1.2"/>'
            f'<path d="M {x} 76 Q {x + 9} 86 {x - 5} 90 Q {x + 4} 98 {x - 8} 100" fill="none" stroke="#a52f28" stroke-width="4" stroke-linecap="round"/>'
        )
    elif prop == "monkStaff":
        x = 98 if not side else 64 + facing * 27
        parts.append(
            f'<path d="M {x} 164 L {x + facing * 2} 43" stroke="#6a4528" stroke-width="4" stroke-linecap="round"/>'
            f'<circle cx="{x + facing * 2}" cy="42" r="11" fill="none" stroke="#d6b05e" stroke-width="3"/>'
            f'<circle cx="{x + facing * 2}" cy="42" r="6" fill="none" stroke="#d6b05e" stroke-width="2"/>'
            f'<circle cx="{x + facing * 2 - 10}" cy="46" r="3" fill="none" stroke="#d6b05e" stroke-width="2"/>'
            f'<circle cx="{x + facing * 2 + 10}" cy="46" r="3" fill="none" stroke="#d6b05e" stroke-width="2"/>'
        )
    return "".join(parts)


def prop_front(design: dict, direction: str, phase: int) -> str:
    prop = design["prop"]
    side = direction in ("left", "right") or direction in DIAGONALS
    facing = facing_of(direction)
    trim = design["trim"]
    swing = [0, 1, 0, -1, 0][phase]
    parts: list[str] = []
    if prop == "axes" or prop == "swords":
        return ""
    if side:
        hx = 95 + swing * 3 * facing
        hy = 110 + (1 if phase in (1, 3) else 0)
        px = hx + facing * 7
        py = hy
    else:
        hx, hy = 99, 114
        px, py = 102, 112
    if prop == "scroll":
        parts.append(
            f'<rect x="{px - 13}" y="{py - 5}" width="26" height="10" rx="4" fill="#e7d8b5" stroke="#76522b" stroke-width="1.3"/>'
            f'<path d="M {px - 15} {py - 6} L {px - 15} {py + 6} M {px + 15} {py - 6} L {px + 15} {py + 6}" stroke="#a9342c" stroke-width="3" stroke-linecap="round"/>'
        )
    elif prop == "featherFan":
        parts.append(
            f'<path d="M {px - facing * 4} {py + 22} Q {px + facing * 3} {py - 8} {px + facing * 33} {py - 18} Q {px + facing * 24} {py + 13} {px - facing * 2} {py + 26} Z" fill="#f5eedf" stroke="#8e816b" stroke-width="1.4"/>'
            f'<path d="M {px - facing * 3} {py + 23} L {px + facing * 26} {py - 14}" stroke="#a58c55" stroke-width="2"/>'
            f'<path d="M {px - facing * 2} {py + 24} Q {px - facing * 10} {py + 35} {px - facing * 17} {py + 41}" stroke="#6b4a2e" stroke-width="2.5"/>'
        )
    elif prop == "fan":
        parts.append(
            f'<path d="M {px - 12} {py + 9} Q {px} {py - 8} {px + 13} {py + 7} Q {px + 3} {py + 4} {px - 5} {py + 12} Z" fill="#e8d0a4" stroke="#966c32" stroke-width="1.4"/>'
            f'<path d="M {px - 2} {py + 9} L {px + 4} {py - 3}" stroke="#b58d4c" stroke-width="1.2"/>'
        )
    elif prop == "pipa":
        parts.append(
            f'<path d="M {px - 10} {py - 4} Q {px - 15} {py - 24} {px - 2} {py - 29} Q {px + 10} {py - 24} {px + 7} {py - 4} Q {px + 22} {py + 12} {px + 10} {py + 31} Q {px - 10} {py + 36} {px - 20} {py + 14} Q {px - 21} {py + 2} {px - 10} {py - 4} Z" fill="#6e3f32" stroke="#2d1a13" stroke-width="1.4"/>'
            f'<path d="M {px - 2} {py - 30} L {px + 1} {py - 48}" stroke="#3c2118" stroke-width="3"/>'
            f'<path d="M {px - 10} {py + 18} Q {px + 2} {py + 22} {px + 13} {py + 19}" fill="none" stroke="#d5b06a" stroke-width="1.2"/>'
        )
    elif prop == "qin":
        parts.append(
            f'<path d="M {px - 40} {py + 12} Q {px - 34} {py + 4} {px - 20} {py + 2} L {px + 26} {py - 14} Q {px + 37} {py - 15} {px + 37} {py - 8} L {px + 34} {py - 1} L {px - 18} {py + 18} L {px - 34} {py + 18} Z" fill="#3d2c25" stroke="#1d120d" stroke-width="1.4"/>'
            f'<path d="M {px - 26} {py + 8} L {px + 27} {py - 9}" stroke="#d5b06a" stroke-width="1"/>'
        )
    elif prop == "tray":
        parts.append(
            f'<rect x="{px - 22}" y="{py + 1}" width="44" height="8" rx="3" fill="#8e5e35" stroke="#4b2d17" stroke-width="1.3"/>'
        )
        for dx, dy in ((-12, -3), (0, -5), (12, -3), (-5, -11)):
            parts.append(
                f'<circle cx="{px + dx}" cy="{py + dy}" r="7" fill="#d8b17b" stroke="#8a5a2e" stroke-width="1.1"/>'
            )
    elif prop == "cleaver":
        parts.append(
            f'<path d="M {px - 5} {py + 8} L {px + 29} {py - 7} L {px + 34} {py + 6} L {px + 4} {py + 20} Z" fill="#c4ced3" stroke="#4d555a" stroke-width="1.4"/>'
            f'<path d="M {px + 2} {py + 9} L {px + 30} {py - 4}" stroke="#eef3f5" stroke-width="1.2"/>'
            f'<path d="M {px - 4} {py + 10} L {px - 15} {py + 18}" stroke="#4b2d17" stroke-width="4" stroke-linecap="round"/>'
        )
    elif prop == "cane":
        parts.append(
            f'<path d="M {px - 2} {py + 40} Q {px} {py + 15} {px - 2} {py - 10} Q {px - 4} {py - 29} {px + 11} {py - 29}" fill="none" stroke="#5b3a20" stroke-width="4.5" stroke-linecap="round"/>'
        )
    elif prop == "rope":
        for i in range(3):
            parts.append(
                f'<ellipse cx="{px + 2}" cy="{py + i * 6}" rx="14" ry="5" fill="none" stroke="#b58d58" stroke-width="2.4"/>'
            )
        parts.append(f'<path d="M {px - 8} {py + 20} Q {px - 20} {py + 34} {px - 14} {py + 48}" stroke="#b58d58" stroke-width="2"/>')
    elif prop == "staff":
        parts.append(
            f'<path d="M {px - 2} {py + 52} L {px + 4} {py - 18}" stroke="#6b4526" stroke-width="5" stroke-linecap="round"/>'
            f'<path d="M {px + 4} {py - 18} Q {px + 15} {py - 31} {px + 23} {py - 21}" fill="none" stroke="#6b4526" stroke-width="4" stroke-linecap="round"/>'
            f'<path d="M {px + 5} {py - 14} Q {px + 11} {py - 25} {px + 19} {py - 18}" fill="none" stroke="#cda65b" stroke-width="1.5"/>'
        )
    return "".join(parts)


def face_frame(design: dict, direction: str) -> str:
    return ""


def figure(design: dict, direction: str, phase: int) -> str:
    width = design.get("width", 1.0)
    height = design.get("height", 1.0)
    bob = [0, -1.5, 0, -1.5, 0][phase]
    side = direction in ("left", "right")
    transform = (
        f"translate({64 * (1 - width):.2f} {176 * (1 - height) + bob:.2f}) "
        f"scale({width} {height})"
    )
    parts = ['<g transform="' + transform + '">']
    # 后排 / 头顶背后的大件
    if design["prop"] in ("axes", "swords"):
        parts.append(prop_back(design, direction))
    parts.append(legs_and_boots(design, direction, phase))
    parts.append(robe_path(design, direction))
    parts.append(robe_details(design, direction))
    # 头部放在袍身之上
    parts.append(head_and_hat(design, direction, phase))
    # 袖子
    parts.append(sleeves(design, direction, phase))
    # 手中/身侧道具
    if (side or direction in DIAGONALS) and design["prop"] in ("spear", "monkStaff"):
        parts.append(prop_back(design, direction))
    parts.append(prop_front(design, direction, phase))
    parts.append("</g>")
    return "".join(parts)


def defs(design: dict) -> str:
    robe = design["robe"]
    trim = design["trim"]
    skin = design["skin"]
    return (
        "<defs>"
        f'<linearGradient id="robe" x1="0" y1="0" x2="0.85" y2="1">'
        f'<stop offset="0" stop-color="{lighten(robe, 0.18)}"/>'
        f'<stop offset="0.55" stop-color="{robe}"/>'
        f'<stop offset="1" stop-color="{darken(robe, 0.22)}"/>'
        "</linearGradient>"
        f'<linearGradient id="sleeve" x1="0" y1="0" x2="0" y2="1">'
        f'<stop offset="0" stop-color="{lighten(robe, 0.08)}"/>'
        f'<stop offset="1" stop-color="{darken(robe, 0.12)}"/>'
        "</linearGradient>"
        f'<linearGradient id="skin" x1="0" y1="0" x2="0.7" y2="1">'
        f'<stop offset="0" stop-color="{lighten(skin, 0.2)}"/>'
        f'<stop offset="1" stop-color="{skin}"/>'
        "</linearGradient>"
        f'<linearGradient id="trim" x1="0" y1="0" x2="1" y2="1">'
        f'<stop offset="0" stop-color="{lighten(trim, 0.35)}"/>'
        f'<stop offset="1" stop-color="{trim}"/>'
        "</linearGradient>"
        "</defs>"
    )


def sheet_svg(design: dict, direction: str) -> str:
    frames: list[str] = []
    for index in range(FRAMES):
        frames.append(
            f'<g transform="translate({index * W} 0)">'
            f"{shadow()}{figure(design, direction, index)}</g>"
        )
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{W * FRAMES}" height="{H}" '
        f'viewBox="0 0 {W * FRAMES} {H}">'
        f"{defs(design)}{''.join(frames)}</svg>"
    )


def render_sheet(design: dict, direction: str, target: Path) -> None:
    svg = sheet_svg(design, direction)
    with tempfile.TemporaryDirectory() as temporary:
        svg_path = Path(temporary) / "sheet.svg"
        png_path = Path(temporary) / "sheet.png"
        svg_path.write_text(svg, encoding="utf-8")
        subprocess.run(
            [
                "rsvg-convert",
                "--background-color",
                "none",
                "--width",
                str(W * FRAMES),
                "--height",
                str(H),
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
    count = 0
    for character_id, design in DESIGNS.items():
        for direction in DIRECTIONS:
            target = OUT / f"{character_id}-{direction}.webp"
            render_sheet(design, direction, target)
            count += 1
    print(f"generated {count} sprite sheets in {OUT}")


if __name__ == "__main__":
    main()
