#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Render one character's 4x frames for every walk and action strip.

Run from the repository root:

    /usr/bin/blender -b --factory-startup --python art-source/render_chibi.py

Optional environment variables:

    CHIBI_PARTS=hit      # or any comma-separated subset of:
                         # walk,attack,hit,happy,sad
    CHIBI_CHARACTER=songjiang   # songjiang, likui, wusong,
                                # sunerniang, husanniang, panjinlian

The frames go to ``artifacts/renders-chibi/<character>/``.  Afterwards run
``python3 art-source/process_chibi_sprites.py`` to build the actual strips,
previews and validation report.  The character stage is saved to
``art-source/changan-chibi-v3.blend`` (Song Jiang) or
``art-source/changan-chibi-<character>.blend`` at the end.
"""
from __future__ import annotations

import os
import sys
import time
import traceback
from pathlib import Path

import bpy


ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "art-source"))

import chibi_v3 as ch  # noqa: E402  (needs the art-source sys.path entry)
import chibi_roster as roster  # noqa: E402


CHARACTER = os.environ.get("CHIBI_CHARACTER", "songjiang")
PARTS = os.environ.get(
    "CHIBI_PARTS", "walk,attack,hit,happy,sad"
).split(",")
PARTS = [p.strip() for p in PARTS if p.strip()]

SUPPORTED = {"songjiang"} | set(roster.BUILDERS)


def main() -> None:
    t0 = time.time()
    if CHARACTER not in SUPPORTED:
        raise SystemExit(f"character {CHARACTER!r} is not implemented yet")
    if CHARACTER == "songjiang":
        char, cam, sun = ch.build_and_stage()
        blend_path = ROOT / "art-source" / "changan-chibi-v3.blend"
    else:
        char, cam, sun = roster.build_and_stage(CHARACTER)
        blend_path = (
            ROOT / "art-source" / f"changan-chibi-{CHARACTER}.blend"
        )
    outdir = ROOT / "artifacts" / "renders-chibi" / CHARACTER

    if "walk" in PARTS:
        ch.render_strip_frames(char, outdir, prefix=CHARACTER)
    for action in ("attack", "hit", "happy", "sad"):
        if action in PARTS:
            ch.render_action_frames(char, action, outdir, prefix=CHARACTER)

    # Leave the file in the neutral idle pose; the pose tables live in code.
    ch._pose_frame(char, 0.0, 0)
    bpy.ops.wm.save_as_mainfile(
        filepath=str(blend_path)
    )
    if CHARACTER == "songjiang":
        # Keep a roster-consistent copy alongside the original sample name.
        # copy=True leaves the canonical Song Jiang file open in this session.
        bpy.ops.wm.save_as_mainfile(
            filepath=str(
                ROOT / "art-source" / "changan-chibi-songjiang.blend"
            ),
            copy=True,
        )
    print("CHIBI_DONE %s %.1fs parts=%s" % (
        CHARACTER, time.time() - t0, ",".join(PARTS)),
          flush=True)


if __name__ == "__main__":
    try:
        main()
    except Exception:
        traceback.print_exc()
        sys.exit(1)
