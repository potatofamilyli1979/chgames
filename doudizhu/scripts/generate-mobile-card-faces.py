#!/usr/bin/env python3
"""从 public/cards/*.svg 生成手机专用牌面（大角标、中央图案缩小）。

原始 SVG 来自 CC0 标准牌面（见 public/cards/CREDITS.md）。手机牌面不修改原始
SVG：中心的点数和人物图案缩小到 75%，左上/右下角标放大到 190%，用于手机
重叠手牌和缩小后的桌面牌面。输出为 public/cards/mobile/*.webp。

依赖：python3-lxml、Pillow、rsvg-convert。
"""

from __future__ import annotations

import subprocess
import tempfile
from pathlib import Path

from lxml import etree
from PIL import Image

SVG_NS = "http://www.w3.org/2000/svg"
CENTER_SCALE = 0.75
INDEX_SCALE = 1.9
QUALITY = 82


def local_name(element: etree._Element) -> str:
    return etree.QName(element).localname


def make_mobile_svg(source: Path) -> etree._ElementTree:
    tree = etree.parse(str(source))
    root = tree.getroot()
    if len(root) != 2 or local_name(root[0]) != "g" or local_name(root[1]) != "g":
        raise RuntimeError(f"{source.name}: 不是预期的牌面结构")
    art = root[1]
    if len(art) != 1:
        raise RuntimeError(f"{source.name}: 花色/王组结构异常")
    inner = art[0]
    if len(inner) != 2:
        raise RuntimeError(f"{source.name}: 中心图案和角标结构异常")
    center, indices = inner[0], inner[1]

    # 中心图案：在视觉中心缩放。普通牌的中心图案直接使用画布坐标；
    # 大小王牌的外层 art 自带 matrix(2)，因此其内部坐标是 750×1050。
    is_joker = art.get("id") == "jokers"
    cx, cy = (375, 525) if is_joker else (750, 1050)
    center_wrapper = etree.Element(f"{{{SVG_NS}}}g")
    center_wrapper.set(
        "transform",
        f"translate({cx} {cy}) scale({CENTER_SCALE}) translate({-cx} {-cy})",
    )
    inner.remove(center)
    center_wrapper.append(center)
    inner.insert(0, center_wrapper)

    # 角标组分成左上/右下两部分。角标子元素都处在 750×1050 的牌面局部坐标中，
    # 所以左上从 (0,0) 放大，右下围绕 (750,1050) 放大。
    children = list(indices)
    if len(children) not in (2, 6):
        raise RuntimeError(f"{source.name}: 角标数量异常 {len(children)}")
    half = len(children) // 2
    top_wrapper = etree.Element(f"{{{SVG_NS}}}g")
    top_wrapper.set("transform", f"scale({INDEX_SCALE})")
    bottom_wrapper = etree.Element(f"{{{SVG_NS}}}g")
    bottom_wrapper.set(
        "transform",
        f"translate(750 1050) scale({INDEX_SCALE}) translate(-750 -1050)",
    )
    for child in children[:half]:
        indices.remove(child)
        top_wrapper.append(child)
    for child in children[half:]:
        indices.remove(child)
        bottom_wrapper.append(child)
    indices.append(top_wrapper)
    indices.append(bottom_wrapper)
    return tree


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    source_dir = root / "public" / "cards"
    output_dir = source_dir / "mobile"
    output_dir.mkdir(parents=True, exist_ok=True)
    sources = sorted(source_dir.glob("*.svg"))
    if len(sources) != 54:
        raise SystemExit(f"预期 54 张 SVG，实际 {len(sources)}")
    with tempfile.TemporaryDirectory(prefix="mobile-cards-") as tmp:
        tmp_path = Path(tmp)
        for source in sources:
            tree = make_mobile_svg(source)
            svg_path = tmp_path / "card.svg"
            png_path = tmp_path / "card.png"
            tree.write(str(svg_path), xml_declaration=True, encoding="UTF-8")
            subprocess.run(
                [
                    "rsvg-convert",
                    "-w",
                    "320",
                    "-h",
                    "448",
                    "-f",
                    "png",
                    "-o",
                    str(png_path),
                    str(svg_path),
                ],
                check=True,
            )
            with Image.open(png_path) as image:
                output = output_dir / f"{source.stem}.webp"
                image.save(output, "WEBP", quality=QUALITY, method=6)
            print(f"wrote {output.relative_to(root)}")
    print(f"done: {len(sources)} mobile card faces")


if __name__ == "__main__":
    main()
