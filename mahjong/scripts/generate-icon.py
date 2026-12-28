#!/usr/bin/env python3
"""生成国标麻将图标（1024×1024），再交给 `pnpm tauri icon` 导出各平台尺寸。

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


def gradient(size: tuple[int, int], top: tuple[int, int, int], bottom: tuple[int, int, int]):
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
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, SIZE - 1, SIZE - 1), radius=230, fill=255)
    canvas.paste(gradient((SIZE, SIZE), (18, 60, 46), (4, 22, 17)), (0, 0), mask)

    # 中央柔光
    glow = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(glow)
    for i in range(520, 0, -10):
        alpha = round(38 * (1 - i / 520) ** 1.6)
        draw.ellipse((512 - i, 512 - i, 512 + i, 512 + i), fill=(241, 205, 128, alpha))
    canvas = Image.alpha_composite(canvas, glow)

    draw = ImageDraw.Draw(canvas)
    draw.rounded_rectangle((34, 34, SIZE - 34, SIZE - 34), radius=206, outline=(232, 194, 106, 235), width=10)
    draw.rounded_rectangle((64, 64, SIZE - 64, SIZE - 64), radius=178, outline=(232, 194, 106, 80), width=3)

    # 中央麻将牌投影
    shadow = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    shadow_draw = ImageDraw.Draw(shadow)
    shadow_draw.rounded_rectangle((274, 198, 786, 842), radius=62, fill=(0, 0, 0, 135))
    shadow = shadow.filter(ImageFilter.GaussianBlur(24))
    canvas = Image.alpha_composite(canvas, shadow)

    # 象牙白牌面
    tile_mask = Image.new("L", (SIZE, SIZE), 0)
    ImageDraw.Draw(tile_mask).rounded_rectangle((260, 172, 772, 810), radius=58, fill=255)
    tile = gradient((SIZE, SIZE), (255, 252, 240), (225, 211, 178))
    canvas.paste(tile, (0, 0), tile_mask)

    draw = ImageDraw.Draw(canvas)
    draw.rounded_rectangle((260, 172, 772, 810), radius=58, outline=(112, 77, 29, 255), width=8)
    draw.rounded_rectangle((288, 200, 744, 760), radius=40, outline=(212, 175, 87, 150), width=4)

    # 牌面高光
    highlight = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    highlight_draw = ImageDraw.Draw(highlight)
    highlight_draw.ellipse((330, 235, 655, 500), fill=(255, 255, 255, 28))
    highlight = highlight.filter(ImageFilter.GaussianBlur(28))
    highlight.putalpha(Image.composite(highlight.getchannel("A"), Image.new("L", (SIZE, SIZE), 0), tile_mask))
    canvas = Image.alpha_composite(canvas, highlight)

    # 红色“中”
    font = load_font(430)
    text_layer = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    text_draw = ImageDraw.Draw(text_layer)
    text_draw.text((522, 500), "中", font=font, fill=(56, 8, 6, 130), anchor="mm")
    text_draw.text((512, 490), "中", font=font, fill=(178, 46, 36, 255), anchor="mm")
    text_draw.text((512, 490), "中", font=font, fill=(191, 55, 42, 255), anchor="mm")
    canvas = Image.alpha_composite(canvas, text_layer)

    # 底部金色小圆章，避免图标只有一块红字
    draw = ImageDraw.Draw(canvas)
    draw.ellipse((748, 730, 798, 780), fill=(212, 175, 87, 235))
    draw.ellipse((759, 741, 787, 769), fill=(72, 47, 13, 235))

    canvas.save(output)
    print(f"icon saved to {output} ({canvas.size[0]}x{canvas.size[1]})")


if __name__ == "__main__":
    main()
