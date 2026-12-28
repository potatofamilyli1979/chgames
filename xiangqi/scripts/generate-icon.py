#!/usr/bin/env python3
"""生成中国象棋桌面/网页图标（1024×1024）。

用法：python3 scripts/generate-icon.py docs/icon-source.png
依赖：Pillow；字体使用系统 Noto Serif CJK SC（Bold）。
"""
from __future__ import annotations

import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

SIZE = 1024

FONT_CANDIDATES = [
    ("/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc", 2),
    ("/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc", 0),
    ("/usr/share/fonts/truetype/noto/NotoSerifCJK-Bold.ttc", 2),
    ("/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc", 2),
]


def load_font(size: int) -> ImageFont.FreeTypeFont:
    for path, index in FONT_CANDIDATES:
        if Path(path).exists():
            try:
                return ImageFont.truetype(path, size, index=index)
            except OSError:
                continue
    raise SystemExit("找不到可用的中文字体（需要 Noto Serif/Sans CJK）")


def rounded_mask(size: int, radius: int) -> Image.Image:
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, size - 1, size - 1), radius=radius, fill=255)
    return mask


def vertical_gradient(top: tuple[int, int, int], bottom: tuple[int, int, int]) -> Image.Image:
    image = Image.new("RGB", (SIZE, SIZE))
    draw = ImageDraw.Draw(image)
    for y in range(SIZE):
        t = y / (SIZE - 1)
        color = tuple(round(top[i] * (1 - t) + bottom[i] * t) for i in range(3))
        draw.line([(0, y), (SIZE, y)], fill=color)
    return image.convert("RGBA")


def radial_layer(radius: int) -> Image.Image:
    layer = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    for i in range(radius, 0, -8):
        alpha = round(52 * (1 - i / radius) ** 1.5)
        draw.ellipse((512 - i, 512 - i, 512 + i, 512 + i), fill=(232, 194, 106, alpha))
    return layer


def main() -> None:
    output = Path(sys.argv[1] if len(sys.argv) > 1 else "docs/icon-source.png")
    output.parent.mkdir(parents=True, exist_ok=True)

    canvas = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))

    # 深绿色圆角底板
    background = vertical_gradient((18, 58, 43), (5, 20, 15))
    mask = rounded_mask(SIZE, 230)
    canvas.paste(background, (0, 0), mask)

    # 中央柔光
    glow = radial_layer(500)
    canvas = Image.alpha_composite(canvas, glow)

    # 金色双线边框
    draw = ImageDraw.Draw(canvas)
    draw.rounded_rectangle((36, 36, SIZE - 36, SIZE - 36), radius=200, outline=(232, 194, 106, 230), width=10)
    draw.rounded_rectangle((64, 64, SIZE - 64, SIZE - 64), radius=178, outline=(232, 194, 106, 80), width=3)

    # 棋子投影
    shadow = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    shadow_draw = ImageDraw.Draw(shadow)
    shadow_draw.ellipse((158, 190, 866, 898), fill=(0, 0, 0, 130))
    shadow = shadow.filter(ImageFilter.GaussianBlur(26))
    canvas = Image.alpha_composite(canvas, shadow)

    # 红色棋子本体：上亮下暗的渐变
    disc_mask = Image.new("L", (SIZE, SIZE), 0)
    ImageDraw.Draw(disc_mask).ellipse((146, 142, 878, 874), fill=255)
    disc = vertical_gradient((222, 74, 50), (128, 22, 16))
    canvas.paste(disc, (0, 0), disc_mask)

    # 棋子上的高光和边缘
    highlight = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    highlight_draw = ImageDraw.Draw(highlight)
    highlight_draw.ellipse((230, 210, 640, 520), fill=(255, 220, 180, 32))
    highlight = highlight.filter(ImageFilter.GaussianBlur(36))
    highlight_mask = Image.new("L", (SIZE, SIZE), 0)
    ImageDraw.Draw(highlight_mask).ellipse((146, 142, 878, 874), fill=255)
    highlight.putalpha(ImageChops.multiply(highlight.getchannel("A"), highlight_mask))
    canvas = Image.alpha_composite(canvas, highlight)

    draw = ImageDraw.Draw(canvas)
    draw.ellipse((146, 142, 878, 874), outline=(77, 13, 10, 255), width=10)
    draw.ellipse((166, 162, 858, 854), outline=(232, 194, 106, 255), width=17)
    draw.ellipse((222, 218, 802, 798), outline=(246, 223, 168, 120), width=5)

    # 中央“帅”字
    font = load_font(440)
    text = "帅"
    text_layer = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    text_draw = ImageDraw.Draw(text_layer)
    # 轻微投影
    text_draw.text((SIZE / 2 + 9, SIZE / 2 + 14), text, font=font, fill=(58, 8, 6, 140), anchor="mm")
    text_draw.text((SIZE / 2, SIZE / 2), text, font=font, fill=(250, 231, 185, 255), anchor="mm")
    canvas = Image.alpha_composite(canvas, text_layer)

    canvas.save(output)
    print(f"icon saved to {output} ({canvas.size[0]}x{canvas.size[1]})")


if __name__ == "__main__":
    main()
