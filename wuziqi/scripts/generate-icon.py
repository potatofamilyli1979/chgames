#!/usr/bin/env python3
"""生成五子棋图标与网页 favicon。

用法：python3 scripts/generate-icon.py
素材：../game_lobby/assets/wuziqi.webp（项目自有五子棋卡片插画，无水印）；
字体：系统 Noto Serif CJK SC Bold。
输出：docs/icon-source.png（1024×1024）、public/favicon.png（128×128）。
"""
from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT.parent / "game_lobby" / "assets" / "wuziqi.webp"
SIZE = 1024
FONT_CANDIDATES = [
    ("/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc", 2),
    ("/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc", 0),
    ("/usr/share/fonts/truetype/noto/NotoSerifCJK-Bold.ttc", 2),
]


def load_font(size: int) -> ImageFont.FreeTypeFont:
    for path, index in FONT_CANDIDATES:
        if Path(path).exists():
            try:
                return ImageFont.truetype(path, size, index=index)
            except OSError:
                continue
    raise SystemExit("找不到 Noto Serif CJK Bold 字体")


def rounded_mask(size: int, radius: int) -> Image.Image:
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, size - 1, size - 1), radius, fill=255)
    return mask


def main() -> None:
    base = Image.open(SOURCE).convert("RGB").resize((SIZE, SIZE), Image.LANCZOS)
    image = base.convert("RGBA")

    # 轻微压暗四角，让印章与棋局更醒目。
    vignette = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    vp = vignette.load()
    cx = cy = SIZE / 2
    for y in range(SIZE):
        for x in range(SIZE):
            distance = ((x - cx) ** 2 + (y - cy) ** 2) ** 0.5 / (SIZE * 0.72)
            alpha = int(min(110, max(0, distance) ** 2 * 140))
            vp[x, y] = (14, 10, 6, alpha)
    image = Image.alpha_composite(image, vignette)

    # 朱砂印「五」。
    seal_size = 236
    seal = Image.new("RGBA", (seal_size + 24, seal_size + 24), (0, 0, 0, 0))
    draw = ImageDraw.Draw(seal)
    draw.rounded_rectangle(
        (12, 12, seal_size + 12, seal_size + 12),
        radius=36,
        fill=(164, 48, 35, 238),
        outline=(244, 211, 155, 235),
        width=6,
    )
    draw.rounded_rectangle(
        (28, 28, seal_size - 4, seal_size - 4),
        radius=24,
        outline=(255, 236, 196, 150),
        width=3,
    )
    font = load_font(158)
    draw.text((seal_size / 2 + 12, seal_size / 2 + 8), "五", font=font, fill=(255, 244, 221, 255), anchor="mm")
    seal = seal.rotate(-4, resample=Image.BICUBIC, expand=False)
    image.alpha_composite(seal, (60, 58))

    image.putalpha(rounded_mask(SIZE, 200))
    image.save(ROOT / "docs" / "icon-source.png")
    image.resize((128, 128), Image.LANCZOS).save(ROOT / "public" / "favicon.png")
    print(f"已生成 {ROOT / 'docs' / 'icon-source.png'} 与 {ROOT / 'public' / 'favicon.png'}")


if __name__ == "__main__":
    main()
