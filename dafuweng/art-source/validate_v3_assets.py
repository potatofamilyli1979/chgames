#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Validate every delivered v3 sprite and write the v3 asset manifest.

Reads the files in ``public/art/incoming/*-v3/`` and the 4x source renders in
``artifacts/renders-v3/``.  Does not modify any image.

Outputs:
  art-source/v3-art-manifest.json
  artifacts/v3-full-validation.txt

Run from anywhere:
  python3 art-source/validate_v3_assets.py
"""
from __future__ import annotations

import hashlib
import json
import sys
from datetime import datetime
from pathlib import Path

from PIL import Image, ImageChops


ROOT = Path(__file__).resolve().parent.parent
INCOMING = ROOT / "public" / "art" / "incoming"
R4 = ROOT / "artifacts" / "renders-v3"
MANIFEST = ROOT / "art-source" / "v3-art-manifest.json"
REPORT = ROOT / "artifacts" / "v3-full-validation.txt"

FRAME_W, FRAME_H = 192, 224
RENDER_W, RENDER_H = 768, 896
ANCHOR = (96, 206)
ANCHOR_4X = (384, 824)

BUILDING_TYPES = [
    ("house", "民居"),
    ("shop", "商铺"),
    ("tower", "楼阁"),
    ("temple", "寺观"),
    ("major", "名胜大盘"),
]
LEVEL_NAMES = {1: "初置", 2: "修缮", 3: "楼阁", 4: "名楼"}

LANDMARKS = [
    ("dayanta", "大雁塔"),
    ("xiaoyanta", "小雁塔"),
    ("daminggong", "大明宫"),
    ("xingqinggong", "兴庆宫"),
    ("daxishi", "大唐西市"),
    ("dongshi", "东市"),
    ("qujiangchi", "曲江池"),
    ("qinglongsi", "青龙寺"),
]
CORNERS = [
    ("start", "驿站"),
    ("tax", "税关"),
    ("jail", "监牢"),
    ("event", "庙会"),
]
PROPS = [
    ("tree-pine", "松"),
    ("tree-huai", "槐"),
    ("tree-willow", "柳"),
    ("rock-group", "石组"),
    ("reeds", "芦苇"),
    ("pavilion-small", "小亭"),
    ("waterside-pavilion", "水榭"),
    ("bridge-small", "小桥"),
    ("stone-lantern", "石灯"),
    ("incense-burner", "香炉"),
]

SOURCE_FILES = [
    "art-source/buildings_v3.py",
    "art-source/landmarks_v3.py",
    "art-source/generic_v3.py",
    "art-source/props_lib_v3.py",
    "art-source/props_v3.py",
    "art-source/corners_v3.py",
]

ERRORS: list[str] = []


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def add_error(message: str) -> None:
    ERRORS.append(message)
    print("ERROR:", message)


def alpha_bbox(im: Image.Image):
    b = im.getchannel("A").getbbox()
    return list(b) if b else None


def check_frame(rel_file: str, rel_source4x: str, *, is_corner: bool,
                label: str, report: list[str]) -> dict:
    file_path = ROOT / rel_file
    source_path = ROOT / rel_source4x
    errors_before = len(ERRORS)
    warnings: list[str] = []
    info = {
        "file": rel_file,
        "source4x": rel_source4x,
    }
    if not file_path.exists():
        add_error(f"missing 1x file: {rel_file}")
        info["status"] = "missing"
        return info
    if not source_path.exists():
        add_error(f"missing 4x source: {rel_source4x}")
        info["status"] = "missing-4x"
        return info

    im = Image.open(file_path)
    src = Image.open(source_path)
    if im.mode != "RGBA" or im.size != (FRAME_W, FRAME_H):
        add_error(f"{rel_file}: expected 192x224 RGBA, got {im.size} {im.mode}")
    if src.mode != "RGBA" or src.size != (RENDER_W, RENDER_H):
        add_error(f"{rel_source4x}: expected 768x896 RGBA, got {src.size} {src.mode}")

    a = im.getchannel("A")
    sa = src.getchannel("A")
    alpha_ext = a.getextrema()
    src_alpha_ext = sa.getextrema()
    if alpha_ext != (0, 255):
        add_error(f"{rel_file}: alpha extrema {alpha_ext}, expected (0, 255)")
    if src_alpha_ext != (0, 255):
        add_error(f"{rel_source4x}: alpha extrema {src_alpha_ext}, expected (0, 255)")

    anchor_alpha = a.getpixel(ANCHOR)
    src_anchor_alpha = sa.getpixel(ANCHOR_4X)
    if anchor_alpha == 0:
        add_error(f"{rel_file}: anchor {ANCHOR} is transparent")
    if src_anchor_alpha == 0:
        add_error(f"{rel_source4x}: anchor {ANCHOR_4X} is transparent")

    bbox = alpha_bbox(im)
    src_bbox = alpha_bbox(src)
    if bbox is None:
        add_error(f"{rel_file}: image is fully transparent")
    else:
        if bbox[0] < 0 or bbox[1] < 0 or bbox[2] > FRAME_W or bbox[3] > FRAME_H:
            add_error(f"{rel_file}: 1x bbox outside frame: {bbox}")
    if src_bbox is None:
        add_error(f"{rel_source4x}: image is fully transparent")
    else:
        if src_bbox[0] <= 0 or src_bbox[1] <= 0 or src_bbox[2] >= RENDER_W:
            add_error(f"{rel_source4x}: 4x bbox touches left/top/right: {src_bbox}")
        if not is_corner and src_bbox[3] >= RENDER_H:
            add_error(f"{rel_source4x}: 4x bbox touches bottom: {src_bbox}")
        if is_corner and src_bbox[3] >= RENDER_H:
            warnings.append(
                "4x frame bottom reached; the platform front edge is trimmed "
                "slightly (old corner convention), anchor/body intact")

    # The delivered 1x frame must be exactly the 4x source downscaled with
    # Lanczos; this proves the source render and the deliverable agree.
    if im.mode == "RGBA" and src.mode == "RGBA":
        resized = src.resize((FRAME_W, FRAME_H), Image.LANCZOS)
        diff = ImageChops.difference(im, resized)
        if diff.getbbox() is not None:
            add_error(f"{rel_file}: 1x is not the LANCZOS downscale of {rel_source4x}")

    # Count transparent pixels from the alpha histogram (avoids deprecation
    # warnings from Image.getdata and is much faster).
    transparent = a.histogram()[0] / float(FRAME_W * FRAME_H)
    info.update({
        "size": list(im.size),
        "renderSize": list(src.size),
        "mode": im.mode,
        "alphaExtrema": list(alpha_ext),
        "anchorAlpha1x": anchor_alpha,
        "anchorAlpha4x": src_anchor_alpha,
        "bbox1x": bbox,
        "bbox4x": src_bbox,
        "touchFrameBottom4x": bool(src_bbox and src_bbox[3] >= RENDER_H),
        "coverageRatio1x": round(1.0 - transparent, 4),
        "sha256": sha256(file_path),
        "sha256Source4x": sha256(source_path),
        "warnings": warnings,
        "status": "ok" if len(ERRORS) == errors_before else "error",
    })
    report.append(
        f"{label:32s} {info['status']:4s} bbox1x={bbox} bbox4x={src_bbox} "
        f"anchor1x={anchor_alpha} {' | '.join(warnings) if warnings else ''}".rstrip())
    return info


def collect_expected() -> list[dict]:
    frames: list[dict] = []

    for t_idx, (typ, typ_cn) in enumerate(BUILDING_TYPES):
        for level in range(1, 5):
            src = (f"artifacts/renders-v3/house-L{level}@4x.png"
                   if typ == "house" else
                   f"artifacts/renders-v3/generic-{typ}-L{level}@4x.png")
            frames.append({
                "id": f"generic.{typ}.L{level}",
                "group": "generic-buildings",
                "type": typ,
                "level": level,
                "label": f"{typ_cn} L{level}",
                "proposedFinalPath": f"buildings/changan-{typ}-L{level}.png",
                "frameIndex": t_idx * 4 + (level - 1),
                "v3File": f"public/art/incoming/buildings-v3/changan-{typ}-L{level}.png",
                "source4x": src,
            })

    for lid, lid_cn in LANDMARKS:
        for level in range(1, 5):
            frames.append({
                "id": f"landmark.{lid}.L{level}",
                "group": "landmarks",
                "landmarkId": lid,
                "level": level,
                "label": f"{lid_cn} L{level}",
                "proposedFinalPath": f"buildings/changan-major-{lid}-L{level}.png",
                "v3File": f"public/art/incoming/buildings-v3/changan-major-{lid}-L{level}.png",
                "source4x": f"artifacts/renders-v3/major-{lid}-L{level}@4x.png",
            })

    for cid, cid_cn in CORNERS:
        frames.append({
            "id": f"corner.{cid}",
            "group": "corners",
            "cornerId": cid,
            "level": None,
            "label": cid_cn,
            "proposedFinalPath": f"corners/changan-{cid}.png",
            "v3File": f"public/art/incoming/corners-v3/changan-{cid}.png",
            "source4x": f"artifacts/renders-v3/corner-{cid}@4x.png",
        })

    for pid, pid_cn in PROPS:
        frames.append({
            "id": f"prop.{pid}",
            "group": "props",
            "propId": pid,
            "level": None,
            "label": pid_cn,
            "proposedFinalPath": f"props/{pid}.png",
            "v3File": f"public/art/incoming/props-v3/{pid}.png",
            "source4x": f"artifacts/renders-v3/prop-{pid}@4x.png",
        })
    return frames


def check_strip(rel_strip: str, rel_frames: list[str], report: list[str]) -> dict:
    strip_path = ROOT / rel_strip
    if not strip_path.exists():
        add_error(f"missing strip: {rel_strip}")
        return {"file": rel_strip, "status": "missing"}
    strip = Image.open(strip_path)
    if strip.mode != "RGBA" or strip.size != (FRAME_W * len(rel_frames), FRAME_H):
        add_error(f"{rel_strip}: unexpected strip size/mode {strip.size} {strip.mode}")
    mismatches = []
    if len(rel_frames) > 0 and strip.size == (FRAME_W * len(rel_frames), FRAME_H):
        for i, rel in enumerate(rel_frames):
            frame = strip.crop((i * FRAME_W, 0, (i + 1) * FRAME_W, FRAME_H))
            individual = Image.open(ROOT / rel).convert("RGBA")
            if ImageChops.difference(frame, individual).getbbox() is not None:
                mismatches.append(rel)
    if mismatches:
        add_error(f"{rel_strip}: frames differ from single images: {mismatches}")
    report.append(
        f"{rel_strip} size={strip.size} frames={len(rel_frames)} "
        f"mismatches={mismatches or 0}")
    return {
        "file": rel_strip,
        "size": list(strip.size),
        "frames": rel_frames,
        "matchesSingles": not mismatches,
        "status": "ok" if not mismatches and strip.size == (FRAME_W * len(rel_frames), FRAME_H) else "error",
    }


def main() -> int:
    report: list[str] = []
    expected = collect_expected()
    frames: list[dict] = []
    for item in expected:
        label = item["label"]
        info = check_frame(
            item["v3File"], item["source4x"],
            is_corner=item["group"] == "corners",
            label=label, report=report,
        )
        entry = dict(item)
        entry.update(info)
        frames.append(entry)

    # strips
    generic_order = [
        f"public/art/incoming/buildings-v3/changan-{typ}-L{level}.png"
        for typ, _ in BUILDING_TYPES for level in range(1, 5)
    ]
    corner_order = [
        f"public/art/incoming/corners-v3/changan-{cid}.png"
        for cid, _ in CORNERS
    ]
    prop_order = [
        f"public/art/incoming/props-v3/{pid}.png"
        for pid, _ in PROPS
    ]
    strips = [
        check_strip("public/art/incoming/buildings-v3/changan-buildings-strip.png",
                    generic_order, report),
        check_strip("public/art/incoming/corners-v3/changan-corners-strip.png",
                    corner_order, report),
        check_strip("public/art/incoming/props-v3/changan-props-strip.png",
                    prop_order, report),
    ]

    # inventory check: no unexpected PNG frames in the v3 folders
    expected_files = {
        ROOT / item["v3File"] for item in expected
    } | {
        ROOT / s["file"] for s in strips if s.get("file")
    }
    for folder in (INCOMING / "buildings-v3", INCOMING / "corners-v3",
                   INCOMING / "props-v3"):
        if folder.exists():
            for png in folder.glob("*.png"):
                if png not in expected_files:
                    add_error(f"unexpected PNG in v3 delivery: {png.relative_to(ROOT)}")

    failed = [e for e in ERRORS]
    manifest = {
        "schema": "changan-v3-art-manifest/1",
        "generatedAt": datetime.now().astimezone().isoformat(timespec="seconds"),
        "validator": "art-source/validate_v3_assets.py",
        "status": "ok" if not failed else "errors",
        "frame": {
            "width": FRAME_W, "height": FRAME_H,
            "renderWidth": RENDER_W, "renderHeight": RENDER_H,
            "format": "RGBA", "background": "transparent",
        },
        "anchor": {
            "x": ANCHOR[0], "y": ANCHOR[1],
            "renderX": ANCHOR_4X[0], "renderY": ANCHOR_4X[1],
        },
        "camera": {
            "name": "CamBldg",
            "type": "ORTHO",
            "orthoScale": 1.6970562934875488,
            "location": [-6.123723983764648, -6.123723983764648, 5.0],
            "rotationEulerDegrees": [60.0, 0.0, -45.0],
            "shiftX": 0.0,
            "shiftY": 0.4895828068256378,
            "sensorFit": "HORIZONTAL",
            "renderEngine": "Eevee",
            "renderResolution": [RENDER_W, RENDER_H],
            "downscale": "Pillow LANCZOS 768x896 -> 192x224",
        },
        "sourceFiles": SOURCE_FILES,
        "groups": [
            {
                "id": "generic-buildings",
                "count": 20,
                "folder": "public/art/incoming/buildings-v3",
                "typeOrder": [t for t, _ in BUILDING_TYPES],
                "frameIndexFormula": "typeOrderIndex * 4 + (level - 1)",
                "strip": "public/art/incoming/buildings-v3/changan-buildings-strip.png",
                "note": "Matches the 20-frame order used by public/buildings/changan.webp in the current runtime.",
            },
            {
                "id": "landmarks",
                "count": 32,
                "folder": "public/art/incoming/buildings-v3",
                "landmarkIds": [lid for lid, _ in LANDMARKS],
                "note": "Eight unique major landmarks x L1-L4; also shown in buildings-v3 folder.",
            },
            {
                "id": "corners",
                "count": 4,
                "folder": "public/art/incoming/corners-v3",
                "cornerIds": [cid for cid, _ in CORNERS],
                "runtimeTileIndices": {"start": 0, "tax": 13, "jail": 26, "event": 39},
                "strip": "public/art/incoming/corners-v3/changan-corners-strip.png",
            },
            {
                "id": "props",
                "count": 10,
                "folder": "public/art/incoming/props-v3",
                "propIds": [pid for pid, _ in PROPS],
                "strip": "public/art/incoming/props-v3/changan-props-strip.png",
            },
        ],
        "strips": strips,
        "frames": frames,
        "checks": {
            "frameCount": len(frames),
            "framesPassed": sum(1 for f in frames if f.get("status") == "ok"),
            "framesFailed": sum(1 for f in frames if f.get("status") != "ok"),
            "stripsPassed": sum(1 for s in strips if s.get("status") == "ok"),
            "stripCount": len(strips),
            "totalErrors": len(failed),
            "errors": failed,
            "notes": [
                "All frames are 192x224 RGBA with transparent background.",
                "Anchor (96,206) is opaque on every frame; 4x anchor is (384,824).",
                "Every 1x frame is exactly the LANCZOS downscale of its 4x source.",
                "Corners: the stone platform front edge may touch the 4x bottom "
                "(old corner convention); top and both sides are inside.",
                "Proposed final paths keep the names from docs/art-spec.md; "
                "they are not written or wired into the runtime yet.",
            ],
        },
    }
    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
                        encoding="utf-8")

    summary = [
        "Chang'an Monopoly v3 full asset validation",
        f"generated: {manifest['generatedAt']}",
        f"frames: {len(frames)}",
        f"errors: {len(failed)}",
        f"manifest: {MANIFEST.relative_to(ROOT)}",
        "",
    ]
    summary.extend(report)
    summary.append("")
    summary.append("SUMMARY: " + ("OK" if not failed else "FAILED"))
    for e in failed:
        summary.append("ERROR: " + e)
    REPORT.write_text("\n".join(summary) + "\n", encoding="utf-8")
    print(f"frames={len(frames)} errors={len(failed)}")
    print(f"manifest={MANIFEST}")
    print(f"report={REPORT}")
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
