#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Convert the confirmed v3 artwork into runtime assets under ``public/``.

The raw deliverables stay in ``public/art/incoming/`` (gitignored).  This
script builds the compact WebP files the game actually loads and backs up the
assets it replaces on first run:

* public/maps/changan-base.webp                  6000x4000 Chang'an base map
* public/art/changan/major-landmarks.webp        8 landmarks x 4 levels
* public/art/changan/corners.webp                 4 corners
* public/art/changan/props.webp                  10 tall props
* public/buildings/changan.webp                  generic 5 types x 4 levels
* public/sprites/{id}-{direction}.webp           six Q-version walk strips

The original copies of replaced files are kept under
``art-source/runtime-backup/2026-12-31/``.  Re-running is idempotent.
"""
from __future__ import annotations

import hashlib
import shutil
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
INCOMING = ROOT / "public" / "art" / "incoming"
BACKUP = ROOT / "art-source" / "runtime-backup" / "2026-12-31"
REPORT = ROOT / "artifacts" / "runtime-assets-v3.txt"

FRAME_W, FRAME_H = 192, 224
CHARACTERS = ("songjiang", "likui", "wusong", "sunerniang", "husanniang", "panjinlian")
DIRECTIONS = (
    "down", "down-right", "right", "up-right", "up", "up-left", "left", "down-left",
)
MAJOR_LANDMARK_IDS = (
    "dayanta", "xiaoyanta", "daminggong", "xingqinggong",
    "daxishi", "dongshi", "qujiangchi", "qinglongsi",
)
CORNER_IDS = ("start", "tax", "jail", "event")
PROP_IDS = (
    "tree-pine", "tree-huai", "tree-willow", "rock-group", "reeds",
    "pavilion-small", "waterside-pavilion", "bridge-small", "stone-lantern", "incense-burner",
)

report_lines: list[str] = []


def log(line: str) -> None:
    print(line)
    report_lines.append(line)


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def backup(path: Path) -> None:
    if not path.exists():
        return
    target = BACKUP / path.relative_to(ROOT)
    target.parent.mkdir(parents=True, exist_ok=True)
    if not target.exists():
        shutil.copy2(path, target)


def load_frame(path: Path, size: tuple[int, int] = (FRAME_W, FRAME_H)) -> Image.Image:
    image = Image.open(path).convert("RGBA")
    if image.size != size:
        raise SystemExit(f"{path} has size {image.size}, expected {size}")
    return image


def compose_strip(frames: list[Image.Image]) -> Image.Image:
    strip = Image.new("RGBA", (FRAME_W * len(frames), FRAME_H), (0, 0, 0, 0))
    for index, frame in enumerate(frames):
        strip.alpha_composite(frame, (index * FRAME_W, 0))
    return strip


def save_webp(image: Image.Image, target: Path, quality: int, method: int = 6) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    backup(target)
    image.save(target, "WEBP", quality=quality, method=method, alpha_quality=90)
    log(
        f"{target.relative_to(ROOT)}: {image.size[0]}x{image.size[1]} "
        f"{target.stat().st_size // 1024}KB sha256={sha256(target)[:16]}"
    )


def build_map() -> None:
    source = INCOMING / "maps" / "changan-base@2x.png"
    image = Image.open(source).convert("RGBA")
    if image.size != (6000, 4000):
        raise SystemExit(f"{source} has size {image.size}, expected (6000, 4000)")
    save_webp(image, ROOT / "public" / "maps" / "changan-base.webp", quality=86, method=4)


def build_buildings() -> None:
    # City generic table: 5 types x 4 levels, same frame order as before.
    generic = Image.open(INCOMING / "buildings-v3" / "changan-buildings-strip.png").convert("RGBA")
    if generic.size != (3840, 224):
        raise SystemExit(f"unexpected generic strip size {generic.size}")
    save_webp(generic, ROOT / "public" / "buildings" / "changan.webp", quality=92)

    # Eight named landmarks x L1-L4.
    landmark_frames: list[Image.Image] = []
    for landmark in MAJOR_LANDMARK_IDS:
        for level in range(1, 5):
            landmark_frames.append(
                load_frame(INCOMING / "buildings-v3" / f"changan-major-{landmark}-L{level}.png")
            )
    save_webp(
        compose_strip(landmark_frames),
        ROOT / "public" / "art" / "changan" / "major-landmarks.webp",
        quality=92,
    )

    corner_frames = [load_frame(INCOMING / "corners-v3" / f"changan-{corner}.png") for corner in CORNER_IDS]
    save_webp(
        compose_strip(corner_frames),
        ROOT / "public" / "art" / "changan" / "corners.webp",
        quality=92,
    )

    prop_frames = [load_frame(INCOMING / "props-v3" / f"{prop}.png") for prop in PROP_IDS]
    save_webp(
        compose_strip(prop_frames),
        ROOT / "public" / "art" / "changan" / "props.webp",
        quality=92,
    )


def build_sprites() -> None:
    for character in CHARACTERS:
        for direction in DIRECTIONS:
            source = INCOMING / "sprites" / f"{character}-{direction}.png"
            image = load_frame(source, (640, 192))
            save_webp(
                image,
                ROOT / "public" / "sprites" / f"{character}-{direction}.webp",
                quality=92,
            )


def main() -> None:
    log("=== v3 runtime asset build (2026-12-31) ===")
    build_map()
    build_buildings()
    build_sprites()
    log("--- backups of replaced runtime assets ---")
    backups = sorted(p for p in BACKUP.rglob("*") if p.is_file())
    log(f"backup files: {len(backups)} in {BACKUP.relative_to(ROOT)}")
    for path in backups:
        log(f"  {path.relative_to(BACKUP)}")
    log("note: Q action strips (attack/hit/happy/sad) remain in incoming; only walking is runtime-enabled.")
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text("\n".join(report_lines) + "\n", encoding="utf-8")
    print("report:", REPORT)


if __name__ == "__main__":
    main()
