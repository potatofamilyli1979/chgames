#!/usr/bin/env python3
"""生成大富翁图标源图（1024×1024），再交给 `pnpm tauri icon` 导出各平台尺寸。

用法：python3 scripts/generate-icon.py docs/icon-source.png
依赖：Pillow；字体使用系统 Noto Serif CJK SC（Bold）。
"""
from __future__ import annotations

import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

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


def vertical_gradient(size: tuple[int, int], top: tuple[int, int, int], bottom: tuple[int, int, int]):
    image = Image.new("RGB", size)
    draw = ImageDraw.Draw(image)
    for y in range(size[1]):
        t = y / (size[1] - 1)
        color = tuple(round(top[i] * (1 - t) + bottom[i] * t) for i in range(3))
        draw.line([(0, y), (size[0], y)], fill=color)
    return image.convert("RGBA")


def main() -> None:
    output = Path(sys.argv[1] if len(sys.argv) > 1 else "docs/icon-source.png")
    output.parent.mkdir(parents=True, exist_ok=True)

    canvas = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    mask = Image.new("L", (SIZE, SIZE), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, SIZE - 1, SIZE - 1), radius=220, fill=255)
    canvas.paste(vertical_gradient((SIZE, SIZE), (19, 53, 50), (6, 20, 21)), (0, 0), mask)

    glow = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(glow)
    for radius in range(440, 0, -12):
        alpha = round(48 * (1 - radius / 440) ** 1.5)
        draw.ellipse(
            (512 - radius, 470 - radius, 512 + radius, 470 + radius),
            fill=(225, 176, 88, alpha),
        )
    canvas = Image.alpha_composite(canvas, glow)

    draw = ImageDraw.Draw(canvas)
    draw.rounded_rectangle((30, 30, SIZE - 30, SIZE - 30), radius=198, outline=(236, 201, 124, 245), width=12)
    draw.rounded_rectangle((64, 64, SIZE - 64, SIZE - 64), radius=170, outline=(236, 201, 124, 90), width=4)

    # 红漆圆章
    seal = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    seal_mask = Image.new("L", (SIZE, SIZE), 0)
    ImageDraw.Draw(seal_mask).ellipse((196, 168, 828, 800), fill=255)
    seal_gradient = vertical_gradient((SIZE, SIZE), (151, 56, 46), (81, 26, 22))
    seal.paste(seal_gradient, (0, 0), seal_mask)
    canvas = Image.alpha_composite(canvas, seal)

    draw = ImageDraw.Draw(canvas)
    draw.ellipse((196, 168, 828, 800), outline=(244, 211, 140, 255), width=10)
    draw.ellipse((224, 196, 800, 772), outline=(244, 211, 140, 130), width=4)

    font = load_font(400)
    text_layer = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    text_draw = ImageDraw.Draw(text_layer)
    text_draw.text((512, 498), "富", font=font, fill=(44, 10, 8, 150), anchor="mm")
    text_draw.text((512, 484), "富", font=font, fill=(246, 214, 143, 255), anchor="mm")
    canvas = Image.alpha_composite(canvas, text_layer)

    # 底部两颗骰子
    draw = ImageDraw.Draw(canvas)
    for cx, cy in ((776, 812), (866, 884)):
        draw.rounded_rectangle((cx - 50, cy - 50, cx + 50, cy + 50), radius=22, fill=(250, 240, 215, 255), outline=(100, 67, 31, 255), width=6)
    for cx, cy in ((776, 812), (866, 884)):
        for dx, dy in ((-18, -18), (18, 18), (-18, 18), (18, -18), (0, 0)):
            draw.ellipse((cx + dx - 8, cy + dy - 8, cx + dx + 8, cy + dy + 8), fill=(92, 55, 30, 255))

    canvas.save(output)
    print(f"icon saved to {output} ({canvas.size[0]}x{canvas.size[1]})")


if __name__ == "__main__":
    main()
