#!/usr/bin/env python3
"""把 sources/avatars 下的角色头像原图导出为运行时的 512×512 WebP。"""

from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "sources" / "avatars"
OUTPUT = ROOT / "public" / "avatars" / "characters"
SIZE = 512
QUALITY = 86


def main() -> None:
    OUTPUT.mkdir(parents=True, exist_ok=True)
    sources = sorted(SOURCE.glob("*.png"))
    if not sources:
        raise SystemExit(f"没有找到原始头像：{SOURCE}")

    total = 0
    for source in sources:
        image = Image.open(source).convert("RGBA")
        image = image.resize((SIZE, SIZE), Image.Resampling.LANCZOS)
        output = OUTPUT / f"{source.stem}.webp"
        image.save(output, "WEBP", quality=QUALITY, method=6)
        total += output.stat().st_size
        print(f"{source.stem}: {output.stat().st_size / 1024:.1f} KB")

    print(f"完成：{len(sources)} 张，共 {total / 1024 / 1024:.2f} MB")


if __name__ == "__main__":
    main()
