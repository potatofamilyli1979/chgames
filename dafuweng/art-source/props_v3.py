# -*- coding: utf-8 -*-
"""Scenic high props for Chang'an Monopoly, modelled with the v3 kit.

Frame / anchor convention is identical to the buildings:
final 192x224, anchor (96, 206), rendered at 4x (768x896).
The props are transparent and carry no baked ground diamond.
"""
import math
import random

import bpy

import buildings_v3 as v3
import landmarks_v3 as lm
import props_lib_v3 as pl
from buildings_v3 import (
    box, boxb, cyl, sphere, cone, prism_xz, prism_xy, plaque, banner,
    pennant, gable_roof, xieshan_roof, hip_roof, pyramid_roof, steps,
    column, balustrade, balustrade_y, Capture,
)


def M():
    return pl.palette()


# ---------------------------------------------------------------------------
# foliage helpers
# ---------------------------------------------------------------------------

def _canopy_cluster(tag, m, coll, cx, cy, cz, R, rng, lobes=5, flecks=5,
                    leaf_keys=('leaf2', 'leaf', 'leaf4', 'leaf2', 'leaf3', 'leaf'),
                    hi_keys=('leaf4', 'leaf_hi', 'leaf2'), core=True):
    mats = [m[k] for k in leaf_keys]
    hi = [m[k] for k in hi_keys]
    if core:
        pl.ellipsoid(tag + '_core', cx, cy, cz - 0.10 * R, R * 0.62,
                     R * 0.62, R * 0.42, m['leaf3'], coll, seg=14)
    for k in range(lobes):
        a = rng.uniform(0.0, 2.0 * math.pi)
        rr = R * rng.uniform(0.16, 0.46)
        ox = cx + math.cos(a) * rr
        oy = cy + math.sin(a) * rr
        oz = cz + rng.uniform(-0.30, 0.22) * R
        pl.ellipsoid('%s_l%d' % (tag, k), ox, oy, oz,
                     R * rng.uniform(0.48, 0.68), R * rng.uniform(0.48, 0.68),
                     R * rng.uniform(0.42, 0.58), mats[k % len(mats)], coll,
                     seg=14, rot=(rng.uniform(-0.2, 0.2),
                                  rng.uniform(-0.2, 0.2),
                                  rng.uniform(0.0, 3.0)))
    for k in range(flecks):
        a = rng.uniform(0.0, 2.0 * math.pi)
        rr = R * rng.uniform(0.55, 0.95)
        ox = cx + math.cos(a) * rr
        oy = cy + math.sin(a) * rr
        oz = cz + rng.uniform(0.12, 0.50) * R
        pl.ellipsoid('%s_f%d' % (tag, k), ox, oy, oz,
                     R * rng.uniform(0.17, 0.28), R * rng.uniform(0.17, 0.28),
                     R * rng.uniform(0.12, 0.20), hi[k % len(hi)], coll,
                     seg=10, rot=(0.0, 0.0, rng.uniform(0.0, 3.0)))


def _tree_roots(tag, m, coll, r=0.075, n=5, reach=0.14, seed=0):
    rng = random.Random(seed)
    for i in range(n):
        a = 2.0 * math.pi * i / n + rng.uniform(-0.25, 0.25)
        pl.limb('%s_root%d' % (tag, i), (math.cos(a) * r * 0.35,
                                        math.sin(a) * r * 0.35, 0.095),
                (math.cos(a) * reach * rng.uniform(0.82, 1.0),
                 math.sin(a) * reach * rng.uniform(0.82, 1.0), 0.006),
                0.028, 0.010, m['bark'], coll, verts=8)


def _trunk_knots(tag, m, coll, trunk, rng, n=5):
    """Small lighter bark patches hugging the trunk polyline."""
    for i in range(n):
        t = rng.uniform(0.15, 0.85)
        k = min(int(t * (len(trunk) - 1)), len(trunk) - 2)
        u = t * (len(trunk) - 1) - k
        x = trunk[k][0] + (trunk[k + 1][0] - trunk[k][0]) * u
        y = trunk[k][1] + (trunk[k + 1][1] - trunk[k][1]) * u
        z = trunk[k][2] + (trunk[k + 1][2] - trunk[k][2]) * u
        a = rng.uniform(0.0, 2.0 * math.pi)
        rr = 0.056
        pl.ellipsoid('%s_knot%d' % (tag, i), x + math.cos(a) * rr,
                     y + math.sin(a) * rr, z, 0.010, 0.010, 0.040,
                     m['bark_hi'], coll, seg=8,
                     rot=(rng.uniform(-0.3, 0.3), rng.uniform(-0.3, 0.3),
                          rng.uniform(0.0, 3.0)))


def _pine_pad(tag, m, coll, cx, cy, cz, R, rng):
    """One flat, cloud-like pine canopy pad with needle tufts."""
    dark = [m['leaf3'], m['leaf'], m['leaf3'], m['leaf2']]
    pl.ellipsoid(tag + '_c', cx, cy, cz, R * 0.55, R * 0.55, R * 0.17,
                 m['leaf3'], coll, seg=14)
    for k in range(6):
        a = 2.0 * math.pi * k / 6.0 + rng.uniform(-0.30, 0.30)
        rr = R * rng.uniform(0.36, 0.50)
        pl.ellipsoid('%s_l%d' % (tag, k), cx + math.cos(a) * rr,
                     cy + math.sin(a) * rr, cz + rng.uniform(-0.02, 0.03),
                     R * rng.uniform(0.34, 0.47), R * rng.uniform(0.34, 0.47),
                     R * rng.uniform(0.12, 0.20), dark[k % len(dark)], coll,
                     seg=12, rot=(0.0, 0.0, rng.uniform(0.0, 3.0)))
    for k in range(4):
        a = rng.uniform(0.0, 2.0 * math.pi)
        rr = R * rng.uniform(0.16, 0.42)
        pl.ellipsoid('%s_h%d' % (tag, k), cx + math.cos(a) * rr,
                     cy + math.sin(a) * rr, cz + R * rng.uniform(0.06, 0.12),
                     R * rng.uniform(0.18, 0.28), R * rng.uniform(0.18, 0.28),
                     R * rng.uniform(0.08, 0.13),
                     m['leaf4'] if k % 2 else m['leaf2'], coll, seg=10)
    # needle sprays radiating from the rim
    for k in range(9):
        a = 2.0 * math.pi * k / 9.0 + rng.uniform(-0.22, 0.22)
        rr = R * rng.uniform(0.62, 0.78)
        px = cx + math.cos(a) * rr
        py = cy + math.sin(a) * rr
        pz = cz + R * 0.06
        pl.limb('%s_t%d' % (tag, k), (px, py, pz),
                (px + math.cos(a) * R * 0.34, py + math.sin(a) * R * 0.34,
                 pz + R * rng.uniform(0.18, 0.30)), 0.014, 0.001,
                m['leaf4'] if k % 2 else m['leaf2'], coll, verts=5)
    # a couple of tiny pine cones under the pad
    for k in range(2):
        a = rng.uniform(0.0, 2.0 * math.pi)
        rr = R * rng.uniform(0.2, 0.5)
        pl.ellipsoid('%s_cone%d' % (tag, k), cx + math.cos(a) * rr,
                     cy + math.sin(a) * rr, cz - R * 0.15, 0.014, 0.014,
                     0.022, m['cattail'], coll, seg=8)


def _willow_strand(tag, m, coll, x0, y0, z0, length, rng, idx):
    """Drooping willow strand in three gently wandering segments."""
    n = 3
    px, py, pz = x0, y0, z0
    mats = [m['leaf'], m['leaf2'], m['leaf4'], m['leaf_hi']]
    for i in range(n):
        t = (i + 1) / float(n)
        nx = px + rng.uniform(-0.014, 0.014)
        ny = py + rng.uniform(-0.014, 0.014)
        nz = z0 - length * (t ** 0.92)
        pl.limb('%s_s%d_%d' % (tag, idx, i), (px, py, pz), (nx, ny, nz),
                0.0036 * (1.0 - 0.18 * t), 0.0028 * (1.0 - 0.18 * t),
                m['leaf2'], coll, verts=5)
        if i >= 1:
            for k in range(2):
                f = rng.uniform(0.20, 0.95)
                lx = px + (nx - px) * f + rng.uniform(-0.009, 0.009)
                ly = py + (ny - py) * f + rng.uniform(-0.009, 0.009)
                lz = pz + (nz - pz) * f
                pl.ellipsoid('%s_sl%d_%d_%d' % (tag, idx, i, k), lx, ly, lz,
                             0.011, 0.007, 0.022,
                             mats[(idx + i + k) % len(mats)], coll, seg=8,
                             rot=(rng.uniform(-0.4, 0.4),
                                  rng.uniform(-0.4, 0.4),
                                  rng.uniform(0.0, 3.0)))
        px, py, pz = nx, ny, nz


# ---------------------------------------------------------------------------
# large trees
# ---------------------------------------------------------------------------

def build_tree_huai(coll):
    m = M()
    rng = random.Random(17)
    tag = 'huai'
    _tree_roots(tag, m, coll, r=0.080, n=5, reach=0.150, seed=3)
    trunk = [(0.0, 0.0, 0.0), (0.030, 0.010, 0.32),
             (-0.010, 0.030, 0.64)]
    pl.limb(tag + '_tr0', trunk[0], trunk[1], 0.082, 0.062, m['bark'], coll,
            verts=12)
    pl.limb(tag + '_tr1', trunk[1], trunk[2], 0.062, 0.046, m['bark'], coll,
            verts=12)
    _trunk_knots(tag, m, coll, trunk, rng, n=6)
    # broad, spreading canopy: a low ring, an upper ring and a crown
    clusters = [
        (0.00, 0.00, 0.93, 0.260),
        (-0.290, 0.220, 0.85, 0.205), (0.290, -0.220, 0.84, 0.205),
        (-0.260, -0.200, 0.84, 0.195), (0.260, 0.200, 0.86, 0.195),
        (0.026, -0.310, 0.82, 0.195), (-0.026, 0.310, 0.84, 0.195),
        (-0.170, 0.170, 1.020, 0.180), (0.180, 0.150, 1.030, 0.180),
        (-0.180, -0.150, 1.000, 0.170), (0.170, -0.170, 1.010, 0.170),
        (0.000, 0.000, 1.120, 0.160),
    ]
    for i, (cx, cy, cz, R) in enumerate(clusters):
        pl.limb('%s_br%d' % (tag, i), (-0.005, 0.030, 0.58),
                (cx, cy, cz), 0.040 if i < 7 else 0.028, 0.014, m['bark'],
                coll, verts=9)
    for i, (cx, cy, cz, R) in enumerate(clusters):
        _canopy_cluster('%s_c%d' % (tag, i), m, coll, cx, cy, cz, R, rng,
                        lobes=5 if i == 0 else 4, flecks=6 if i < 7 else 4,
                        core=(i in (0, 1, 2)))
    # hanging locust pods, the signature of a huai tree
    for i in range(9):
        a = rng.uniform(0.0, 2.0 * math.pi)
        rr = rng.uniform(0.18, 0.40)
        px = math.cos(a) * rr
        py = math.sin(a) * rr
        pz = rng.uniform(0.60, 0.75)
        pl.limb('%s_pod%d' % (tag, i), (px, py, pz),
                (px + rng.uniform(-0.015, 0.015), py + rng.uniform(-0.012, 0.012),
                 pz - rng.uniform(0.060, 0.095)), 0.010, 0.004,
                m['leaf4'] if i % 3 == 0 else m['leaf'], coll, verts=5)
    pl.grass_tuft(tag + '_g0', m, coll, 0.07, -0.05, 0.0, h=0.075,
                  spread=0.045, blades=6, seed=1)
    pl.grass_tuft(tag + '_g1', m, coll, -0.09, 0.03, 0.0, h=0.060,
                  spread=0.040, blades=5, seed=2)
    return


def build_tree_pine(coll):
    m = M()
    rng = random.Random(23)
    tag = 'pine'
    _tree_roots(tag, m, coll, r=0.075, n=5, reach=0.135, seed=5)
    trunk = [(0.0, 0.0, 0.0), (0.035, 0.015, 0.34),
             (-0.010, 0.030, 0.68), (0.025, 0.015, 0.98),
             (0.005, 0.030, 1.20)]
    radii = [0.076, 0.060, 0.048, 0.038, 0.030]
    for i in range(len(trunk) - 1):
        pl.limb('%s_tr%d' % (tag, i), trunk[i], trunk[i + 1], radii[i],
                radii[i + 1], m['bark'], coll, verts=11)
    _trunk_knots(tag, m, coll, trunk, rng, n=7)
    # dead stubs
    for i, (sx, sy, sz) in enumerate(((0.09, -0.02, 0.48),
                                      (-0.10, 0.04, 0.66),
                                      (0.10, 0.03, 0.88))):
        pl.limb('%s_stub%d' % (tag, i), (0.02, 0.02, sz),
                (sx, sy, sz + 0.035), 0.024, 0.008, m['bark'], coll, verts=7)
    pads = [(-0.14, 0.02, 0.66, 0.215), (0.16, -0.01, 0.82, 0.215),
            (-0.10, 0.05, 0.98, 0.195), (0.10, 0.02, 1.12, 0.175),
            (-0.02, 0.00, 1.25, 0.150), (0.035, 0.015, 1.355, 0.110)]
    for i, (px, py, pz, R) in enumerate(pads):
        # connect each pad to the trunk with one or two limbs
        pl.limb('%s_pb%d' % (tag, i), (0.015, 0.02, pz - 0.16),
                (px, py, pz - 0.03), 0.028 if i < 3 else 0.020,
                0.012, m['bark'], coll, verts=8)
        _pine_pad('%s_pad%d' % (tag, i), m, coll, px, py, pz, R, rng)
    # additional secondary branchlets
    for i, (px, py, pz, R) in enumerate(((-0.29, 0.16, 0.80, 0.14),
                                         (0.30, 0.13, 0.95, 0.13),
                                         (0.12, -0.18, 1.02, 0.13),
                                         (-0.14, -0.14, 0.90, 0.12))):
        pl.limb('%s_sb%d' % (tag, i), (0.01, 0.02, pz - 0.12),
                (px, py, pz - 0.02), 0.018, 0.008, m['bark'], coll, verts=7)
        _pine_pad('%s_spad%d' % (tag, i), m, coll, px, py, pz, R, rng)
    pl.grass_tuft(tag + '_g0', m, coll, 0.08, -0.04, 0.0, h=0.065,
                  spread=0.040, blades=5, seed=4)
    return


def build_tree_willow(coll):
    m = M()
    rng = random.Random(31)
    tag = 'willow'
    _tree_roots(tag, m, coll, r=0.078, n=5, reach=0.145, seed=9)
    trunk = [(0.0, 0.0, 0.0), (0.045, 0.010, 0.30),
             (0.100, 0.015, 0.55), (0.125, 0.020, 0.76)]
    radii = [0.080, 0.062, 0.046, 0.034]
    for i in range(len(trunk) - 1):
        pl.limb('%s_tr%d' % (tag, i), trunk[i], trunk[i + 1], radii[i],
                radii[i + 1], m['bark'], coll, verts=11)
    _trunk_knots(tag, m, coll, trunk, rng, n=6)
    clusters = [
        (0.03, 0.00, 0.93, 0.200),
        (-0.25, 0.18, 0.80, 0.180), (0.26, -0.18, 0.80, 0.180),
        (-0.22, -0.17, 0.80, 0.175), (0.22, 0.17, 0.82, 0.175),
        (0.04, -0.27, 0.79, 0.175), (-0.03, 0.28, 0.80, 0.175),
        (-0.14, 0.10, 0.90, 0.145), (0.15, -0.08, 0.90, 0.145),
        (0.04, 0.02, 0.985, 0.125),
    ]
    for i, (cx, cy, cz, R) in enumerate(clusters):
        pl.limb('%s_br%d' % (tag, i), (0.105, 0.018, 0.66),
                (cx, cy, cz), 0.030 if i < 6 else 0.020, 0.010, m['bark'],
                coll, verts=8)
        _canopy_cluster('%s_c%d' % (tag, i), m, coll, cx, cy, cz, R, rng,
                        lobes=4, flecks=3, core=(i in (0, 1, 2, 5)))
    # drooping strands from the underside and periphery of every cluster
    idx = 0
    for i, (cx, cy, cz, R) in enumerate(clusters):
        n = 5 if i < 6 else (4 if i < 9 else 3)
        for k in range(n):
            a = 2.0 * math.pi * k / n + rng.uniform(-0.5, 0.5)
            rr = R * rng.uniform(0.50, 1.00)
            x0 = cx + math.cos(a) * rr
            y0 = cy + math.sin(a) * rr
            z0 = cz - rng.uniform(0.02, 0.12)
            length = rng.uniform(0.30, 0.56)
            if z0 - length < 0.22:
                length = max(0.18, z0 - 0.24)
            _willow_strand(tag, m, coll, x0, y0, z0, length, rng, idx)
            idx += 1
    # a few low hanging side sprays
    for i in range(10):
        a = rng.uniform(0.0, 2.0 * math.pi)
        x0 = 0.03 + math.cos(a) * rng.uniform(0.26, 0.36)
        y0 = 0.02 + math.sin(a) * rng.uniform(0.24, 0.32)
        z0 = rng.uniform(0.68, 0.84)
        _willow_strand(tag, m, coll, x0, y0, z0, rng.uniform(0.24, 0.40),
                       rng, idx)
        idx += 1
    pl.grass_tuft(tag + '_g0', m, coll, 0.09, -0.05, 0.0, h=0.070,
                  spread=0.045, blades=6, seed=7)
    return


# ---------------------------------------------------------------------------
# rock group
# ---------------------------------------------------------------------------

def build_rock_group(coll):
    m = M()
    rng = random.Random(41)
    tag = 'rock'
    rocks = [
        (0.000, 0.010, 0.185, 0.165, 0.440, 1, m['stone'], (0.020, -0.010)),
        (0.205, 0.080, 0.140, 0.120, 0.300, 2, m['stone_dark'], (0.030, 0.000)),
        (-0.200, 0.090, 0.130, 0.120, 0.250, 3, m['stone'], (-0.020, 0.010)),
        (-0.010, -0.130, 0.140, 0.100, 0.170, 4, m['stone_dark'], (0.010, -0.010)),
        (0.220, -0.100, 0.078, 0.068, 0.115, 5, m['stone'], (0.010, 0.005)),
        (-0.260, -0.030, 0.052, 0.050, 0.085, 6, m['platform_dark'], (0.0, 0.0)),
    ]
    for i, (x, y, rx, ry, h, seed, mat, lean) in enumerate(rocks):
        pl.rock('%s_r%d' % (tag, i), m, coll, x, y, 0.0, rx, ry, h, seed=seed,
                mat=mat, n=10 if i == 0 else 9, lean=lean, twist=0.4)
    # scattered pebbles
    pebbles = [(0.300, 0.020, 0.042), (0.105, -0.215, 0.036),
               (-0.295, 0.115, 0.036), (0.265, 0.170, 0.030),
               (-0.085, 0.220, 0.038), (-0.230, -0.130, 0.032)]
    for i, (x, y, r) in enumerate(pebbles):
        pl.ellipsoid('%s_pb%d' % (tag, i), x, y, r * 0.45, r, r * 0.85,
                     r * 0.55, m['stone'] if i % 2 else m['stone_dark'], coll,
                     seg=10, rot=(0.0, 0.0, rng.uniform(0.0, 3.0)))
    # moss caps and grass growing in the joints
    pl.moss_patch(tag + '_m0', m, coll, 0.030, 0.035, 0.420, 0.090, 0.075,
                  seed=1)
    pl.moss_patch(tag + '_m1', m, coll, 0.205, 0.085, 0.275, 0.062, 0.055,
                  seed=2)
    pl.moss_patch(tag + '_m2', m, coll, -0.195, 0.095, 0.230, 0.058, 0.050,
                  seed=3)
    pl.grass_tuft(tag + '_g0', m, coll, 0.110, 0.045, 0.0, h=0.085,
                  spread=0.045, blades=7, seed=11)
    pl.grass_tuft(tag + '_g1', m, coll, -0.115, -0.045, 0.0, h=0.070,
                  spread=0.040, blades=6, seed=12)
    pl.grass_tuft(tag + '_g2', m, coll, 0.235, -0.045, 0.0, h=0.065,
                  spread=0.035, blades=5, seed=13)
    pl.grass_tuft(tag + '_g3', m, coll, -0.010, 0.135, 0.0, h=0.075,
                  spread=0.040, blades=6, seed=14)
    # tiny ferns on the main rock
    for i in range(4):
        a = rng.uniform(0.0, 2.0 * math.pi)
        px = 0.02 + math.cos(a) * rng.uniform(0.10, 0.17)
        py = 0.02 + math.sin(a) * rng.uniform(0.09, 0.15)
        pl.ellipsoid('%s_fern%d' % (tag, i), px, py, 0.352 + 0.015 * i,
                     0.030, 0.014, 0.022, m['leaf4'] if i % 2 else m['leaf'],
                     coll, seg=8, rot=(rng.uniform(-0.4, 0.4), 0.0,
                                       rng.uniform(0.0, 3.0)))
    return


# ---------------------------------------------------------------------------
# reeds
# ---------------------------------------------------------------------------

def build_reeds(coll):
    m = M()
    rng = random.Random(53)
    tag = 'reed'
    # mossy mud clump, no paved ground slab
    pl.ellipsoid(tag + '_mud0', 0.0, 0.010, 0.020, 0.105, 0.088, 0.032,
                 m['patch'], coll, seg=16)
    pl.ellipsoid(tag + '_mud1', -0.060, 0.030, 0.024, 0.070, 0.060, 0.030,
                 m['earth'], coll, seg=14)
    pl.ellipsoid(tag + '_mud2', 0.055, -0.030, 0.022, 0.065, 0.055, 0.028,
                 m['moss'], coll, seg=14)
    for i, (x, y, r) in enumerate(((0.130, 0.050, 0.030),
                                   (-0.110, -0.030, 0.026),
                                   (0.060, -0.100, 0.024),
                                   (-0.020, 0.110, 0.028))):
        pl.ellipsoid('%s_st%d' % (tag, i), x, y, r * 0.45, r, r * 0.80,
                     r * 0.55, m['stone_dark'], coll, seg=10)
    # stems
    stems = []
    n_stems = 15
    for i in range(n_stems):
        a = rng.uniform(0.0, 2.0 * math.pi)
        r = rng.uniform(0.02, 0.125)
        bx = math.cos(a) * r * 0.85
        by = math.sin(a) * r * 0.85
        h = rng.uniform(0.52, 0.86)
        lean = rng.uniform(0.04, 0.13)
        tx = bx + math.cos(a) * lean
        ty = by + math.sin(a) * lean
        mx = bx + (tx - bx) * 0.55 + rng.uniform(-0.015, 0.015)
        my = by + (ty - by) * 0.55 + rng.uniform(-0.015, 0.015)
        mz = h * 0.58
        pl.limb('%s_stem%d_0' % (tag, i), (bx, by, 0.012), (mx, my, mz),
                0.0060, 0.0050, m['reed2'] if i % 2 else m['reed'], coll,
                verts=6)
        pl.limb('%s_stem%d_1' % (tag, i), (mx, my, mz), (tx, ty, h),
                0.0050, 0.0036, m['reed2'] if i % 2 else m['reed'], coll,
                verts=6)
        stems.append((bx, by, tx, ty, h, i))
        # leaf blades: curved ribbons on the lower/middle part
        n_leaves = 2
        for k in range(n_leaves):
            la = a + rng.uniform(-1.0, 1.0)
            start_z = rng.uniform(0.08, 0.34)
            side = 1.0 if k == 0 else -1.0
            ox = math.cos(la) * rng.uniform(0.10, 0.19)
            oy = math.sin(la) * rng.uniform(0.10, 0.19)
            lh = rng.uniform(0.28, 0.46)
            base_x = bx + math.cos(la) * 0.010
            base_y = by + math.sin(la) * 0.010
            pts = []
            for j in range(5):
                t = j / 4.0
                pts.append((base_x + ox * (t ** 1.35) * side,
                            base_y + oy * (t ** 1.35) * side,
                            start_z + lh * (t - 0.55 * t * t)))
            v3.sweep_bar('%s_leaf%d_%d' % (tag, i, k), pts, 0.020, 0.0022,
                         m['reed'] if (i + k) % 2 else m['reed2'], coll)
    # seed heads
    for i, (bx, by, tx, ty, h, _idx) in enumerate(stems):
        dx = tx - (bx + (tx - bx) * 0.55)
        dy = ty - (by + (ty - by) * 0.55)
        dlen = math.hypot(dx, dy) or 0.01
        ux, uy = dx / dlen, dy / dlen
        top = (tx, ty, h)
        if i % 3 == 0:
            # fluffy reed plume
            base = (tx - ux * 0.02, ty - uy * 0.02, h - 0.035)
            for k in range(4):
                a2 = rng.uniform(0.0, 2.0 * math.pi)
                pl.ellipsoid('%s_pl%d_%d' % (tag, i, k),
                             base[0] + math.cos(a2) * 0.014,
                             base[1] + math.sin(a2) * 0.014,
                             base[2] + 0.030 + 0.012 * k, 0.018, 0.018, 0.042,
                             m['plume'] if k % 2 else m['straw'], coll,
                             seg=10, rot=(rng.uniform(-0.5, 0.5), 0.0, 0.0))
            pl.limb('%s_plsp%d' % (tag, i), base,
                    (tx + ux * 0.03, ty + uy * 0.03, h + 0.09), 0.003,
                    0.0015, m['straw'], coll, verts=5)
        else:
            # cattail (brown sausage-shaped head)
            pl.limb('%s_cat%d' % (tag, i), (tx - ux * 0.06, ty - uy * 0.06,
                                            h - 0.06),
                    (tx + ux * 0.018, ty + uy * 0.018, h + 0.02), 0.012,
                    0.010, m['cattail'], coll, verts=8)
            pl.limb('%s_catsp%d' % (tag, i), (tx + ux * 0.010,
                                              ty + uy * 0.010, h + 0.015),
                    (tx + ux * 0.06, ty + uy * 0.06, h + 0.10), 0.0045,
                    0.0012, m['reed'], coll, verts=5)
    # a few white feathery tufts at the foot
    for i in range(4):
        a = rng.uniform(0.0, 2.0 * math.pi)
        pl.ellipsoid('%s_ft%d' % (tag, i), math.cos(a) * 0.06,
                     math.sin(a) * 0.06, 0.055, 0.025, 0.020, 0.038,
                     m['plume'], coll, seg=8, rot=(0.2, 0.2, a))
    return


# ---------------------------------------------------------------------------
# small pavilion
# ---------------------------------------------------------------------------

def _set_table(tag, m, coll, z, x=0.0, y=0.0, tea=False, stools=4):
    cyl(tag + '_tleg', x, y, z, z + 0.030, 0.020, m['stone_dark'], coll,
        verts=12)
    cyl(tag + '_tbase', x, y, z, z + 0.012, 0.040, m['stone'], coll,
        verts=14)
    cyl(tag + '_ttop', x, y, z + 0.030, z + 0.046, 0.062, m['stone'], coll,
        verts=16)
    cyl(tag + '_ttop2', x, y, z + 0.046, z + 0.052, 0.056, m['platform'],
        coll, verts=16)
    if tea:
        # tiny teapot and cups
        pl.ellipsoid(tag + '_pot', x - 0.012, y, z + 0.076, 0.022, 0.022,
                     0.020, m['teal'], coll, seg=12)
        cyl(tag + '_potlid', x - 0.012, y, z + 0.090, z + 0.098, 0.012,
            m['teal_light'], coll, verts=10)
        pl.ellipsoid(tag + '_potknob', x - 0.012, y, z + 0.102, 0.006, 0.006,
                     0.006, m['gold'], coll, seg=8)
        pl.limb(tag + '_potsp', (x + 0.008, y, z + 0.080),
                (x + 0.032, y - 0.008, z + 0.090), 0.007, 0.003, m['teal'],
                coll, verts=6)
        for k, (dx, dy) in enumerate(((0.030, 0.020), (0.020, -0.026),
                                      (-0.036, 0.020))):
            cyl('%s_cup%d' % (tag, k), x + dx, y + dy, z + 0.054,
                z + 0.070, 0.010, m['white'], coll, verts=10)
    for k in range(stools):
        a = 2.0 * math.pi * (k + 0.5) / max(1, stools)
        sx = x + math.cos(a) * 0.108
        sy = y + math.sin(a) * 0.108
        pl.ellipsoid('%s_stool%d' % (tag, k), sx, sy, z + 0.030, 0.030, 0.030,
                     0.034, m['wood'], coll, seg=12)
        cyl('%s_stoolb%d' % (tag, k), sx, sy, z, z + 0.022, 0.026,
            m['stone_dark'], coll, verts=12)


def build_pavilion_small(coll):
    m = M()
    tag = 'pav'
    # compact two-tier stone plinth with a front stair
    boxb(tag + '_pl0', -0.160, 0.160, -0.160, 0.160, 0.0, 0.020,
         m['stone_dark'], coll)
    boxb(tag + '_pl1', -0.146, 0.146, -0.146, 0.146, 0.020, 0.056,
         m['platform'], coll)
    boxb(tag + '_plcap', -0.152, 0.152, -0.152, 0.152, 0.050, 0.064,
         m['stone'], coll)
    steps(tag + '_steps', 0.0, -0.160, 0.170, m, coll, z_top=0.064, count=3,
          rise=0.016, depth=0.044)
    # pavilion itself
    hw = 0.190
    z_floor = 0.064
    col_h = 0.385
    z_top = z_floor + col_h
    lm.square_pavilion(
        m, coll, tag + '_p', z_floor, hw, col_h=col_h, tiers=1,
        roof_over=0.108, roof_rise=0.210, roof_mat=m['roof'],
        rib_mat=m['roof_rib'], ridge_mat=m['ridge'], finial_scale=0.78,
        rail_gap=0.130)
    # blank hanging plaque (text is added by the game)
    plaque(tag + '_plq', 0.0, -(hw + 0.040), z_top - 0.085, 0.125, 0.062, m,
           coll, lit=m['wall_warm'])
    # a small tea table inside
    _set_table(tag + '_tb', m, coll, z_floor, tea=True, stools=4)
    # two small red lanterns under the front eave
    for sx in (-1, 1):
        pl.lantern('%s_lan%d' % (tag, sx), m, coll, sx * (hw - 0.030),
                   -(hw + 0.075), z_top + 0.030, r=0.032, tassel=0.040)
    # stone edging inlays on the platform
    for sx in (-1, 1):
        boxb('%s_edge%d' % (tag, sx), sx * 0.132 - 0.006,
             sx * 0.132 + 0.006, -0.130, 0.130, 0.064, 0.0655,
             m['platform_dark'], coll)
    return


# ---------------------------------------------------------------------------
# waterside pavilion
# ---------------------------------------------------------------------------

def build_waterside_pavilion(coll):
    m = M()
    tag = 'ws'
    # six timber piles with diagonal braces
    pile_xy = [(-0.205, -0.115), (0.205, -0.115), (-0.205, 0.115),
               (0.205, 0.115), (0.0, -0.125), (0.0, 0.125)]
    for i, (px, py) in enumerate(pile_xy):
        boxb('%s_pile%d' % (tag, i), px - 0.020, px + 0.020, py - 0.020,
             py + 0.020, 0.0, 0.105, m['wood'], coll)
        boxb('%s_pilecap%d' % (tag, i), px - 0.026, px + 0.026,
             py - 0.026, py + 0.026, 0.0, 0.016, m['stone_dark'], coll)
    for sx in (-1, 1):
        pl.limb('%s_braceF%d' % (tag, sx), (sx * 0.205, -0.115, 0.030),
                (sx * 0.085, -0.115, 0.095), 0.010, 0.010, m['wood'],
                coll, verts=6)
        pl.limb('%s_braceS%d' % (tag, sx), (sx * 0.115, -0.125, 0.030),
                (sx * 0.205, -0.060, 0.095), 0.010, 0.010, m['wood'],
                coll, verts=6)
    # deck
    boxb(tag + '_beam0', -0.230, 0.230, -0.140, -0.110, 0.085, 0.100,
         m['wood'], coll)
    boxb(tag + '_beam1', -0.230, 0.230, 0.110, 0.140, 0.085, 0.100,
         m['wood'], coll)
    boxb(tag + '_deck0', -0.300, 0.300, -0.185, 0.185, 0.100, 0.118,
         m['stone_dark'], coll)
    boxb(tag + '_deck1', -0.288, 0.288, -0.173, 0.173, 0.118, 0.136,
         m['platform'], coll)
    boxb(tag + '_decks', -0.300, 0.300, -0.185, -0.162, 0.110, 0.137,
         m['stone'], coll)
    boxb(tag + '_decks2', -0.300, 0.300, 0.162, 0.185, 0.110, 0.137,
         m['stone'], coll)
    # perimeter stone railing with a front opening
    zr = 0.136
    balustrade(tag + '_drailB', -0.280, 0.280, 0.170, zr, m, coll,
               count=8, h=0.062, mat=m['stone'], rail_mat=m['stone'])
    for sx in (-1, 1):
        balustrade_y('%s_drailS%d' % (tag, sx), -0.158, 0.158, sx * 0.288,
                     zr, m, coll, count=7, h=0.062, mat=m['stone'],
                     rail_mat=m['stone'])
        balustrade('%s_drailF%d' % (tag, sx), sx * 0.085, sx * 0.280,
                   -0.170, zr, m, coll, count=6, h=0.062,
                   mat=m['stone'], rail_mat=m['stone'])
    # the two-storey open pavilion
    z0 = 0.140
    lower_col_h = 0.245
    lm.open_tower(
        m, coll, tag + '_p', z0, 0.230, 0.145, lower_col_h, 0.085, 0.130,
        0.110, 0.150, 0.090, 0.205, 0.175, 0.130, 0.100, roof_kind='xieshan',
        roof_mat=m['roof'], rib_mat=m['roof_rib'], ridge_mat=m['ridge'],
        upper_rail=False, finial_scale=0.80, rail_gap=0.115)
    z_e1 = z0 + lower_col_h + 0.045
    # plaque under the lower front eave
    plaque(tag + '_plq', 0.0, -(0.145 + 0.040), z_e1 - 0.115, 0.140, 0.060,
           m, coll, lit=m['wall_warm'])
    # small table set visible in the lower hall
    _set_table(tag + '_tb', m, coll, z0, tea=True, stools=4)
    for sx in (-1, 1):
        pl.lantern('%s_lan%d' % (tag, sx), m, coll, sx * 0.185,
                   -(0.145 + 0.085), z_e1 - 0.010, r=0.032, tassel=0.040)
    # carved corner posts on the deck
    for sx in (-1, 1):
        for sy in (-1, 1):
            boxb('%s_cpost%d%d' % (tag, sx, sy), sx * 0.292 - 0.012,
                 sx * 0.292 + 0.012, sy * 0.177 - 0.012,
                 sy * 0.177 + 0.012, 0.125, 0.160, m['stone'], coll)
            pl.ellipsoid('%s_cpcap%d%d' % (tag, sx, sy), sx * 0.292,
                         sy * 0.177, 0.166, 0.016, 0.016, 0.014,
                         m['stone'], coll, seg=10)
    return


# ---------------------------------------------------------------------------
# small stone bridge
# ---------------------------------------------------------------------------

def _bridge_top(x, half=0.33, z_end=0.085, rise=0.115):
    if abs(x) >= half:
        return z_end
    t = x / half
    return z_end + rise * (1.0 - t * t)


def _bridge_bottom(x, half=0.33, z_end=0.085, rise=0.115, thick=0.038):
    return _bridge_top(x, half, z_end, rise) - thick


def build_bridge_small(coll):
    m = M()
    tag = 'bridge'
    half = 0.330
    z_end = 0.085
    rise = 0.115
    thick = 0.038
    width = 0.210
    # thin water strip, contained well above the frame edge
    wx0, wx1, wy0, wy1 = -0.355, 0.355, -0.080, 0.115
    verts = [(wx0, wy0 + 0.020), (wx0 - 0.000, wy1 - 0.020),
             (wx0 + 0.030, wy1), (wx1 - 0.030, wy1),
             (wx1, wy1 - 0.020), (wx1, wy0 + 0.020),
             (wx1 - 0.030, wy0), (wx0 + 0.030, wy0)]
    prism_xy(tag + '_water', 0.020, 0.020, verts, m['water'], coll)
    # water streaks and bank stones
    for i in range(4):
        px = -0.28 + i * 0.18
        box(tag + '_str%d' % i, px, 0.030 + 0.020 * (i % 2), 0.0215,
            0.0235, 0.11, 0.012, m['water_light'], coll)
    for sy in (-1, 1):
        boxb('%s_bank%d' % (tag, sy), -0.345, 0.345,
             sy * 0.112 - 0.012, sy * 0.112 + 0.012, 0.016, 0.045,
             m['stone'], coll)
    # stone abutments at both ends
    for sx in (-1, 1):
        for sy in (-1, 1):
            boxb('%s_ab%d%d' % (tag, sx, sy), sx * 0.322 - 0.028,
                 sx * 0.322 + 0.028, sy * 0.085 - 0.028,
                 sy * 0.085 + 0.028, 0.014, 0.075, m['stone_dark'], coll)
        boxb('%s_abtop%d' % (tag, sx), sx * 0.330 - 0.048,
             sx * 0.330 + 0.048, -0.118, 0.118, 0.075, 0.090,
             m['stone'], coll)
    # curved deck (a prism in the XZ plane, extruded across Y)
    n = 14
    top_pts = []
    for i in range(n + 1):
        x = -half + 2.0 * half * i / n
        top_pts.append((x, _bridge_top(x, half, z_end, rise)))
    poly = top_pts + [(x, z - thick) for x, z in reversed(top_pts)]
    prism_xz(tag + '_deck', 0.0, width, poly, m['stone'], coll)
    # lighter paving band on top
    npave = 12
    pave_top = []
    for i in range(npave + 1):
        x = -(half - 0.030) + 2.0 * (half - 0.030) * i / npave
        pave_top.append((x, _bridge_top(x, half, z_end, rise) + 0.005))
    pave = pave_top + [(x, z - 0.010) for x, z in reversed(pave_top)]
    prism_xz(tag + '_pave', 0.0, width - 0.050, pave, m['platform'], coll)
    # side spandrel walls under the deck, with an arched opening
    arch_a = 0.205
    arch_spring = 0.038
    arch_crown = _bridge_bottom(0.0, half, z_end, rise, thick) - 0.022
    for sy in (-1, 1):
        # arch band above the opening
        upper = []
        nb = 16
        for i in range(nb + 1):
            x = -arch_a + 2.0 * arch_a * i / nb
            t = x / arch_a
            z = arch_crown * math.sqrt(max(0.0, 1.0 - t * t)) + \
                arch_spring * (1.0 - math.sqrt(max(0.0, 1.0 - t * t)))
            upper.append((x, z))
        band = []
        for i in range(13):
            x = -arch_a + 2.0 * arch_a * i / 12.0
            band.append((x, _bridge_bottom(x, half, z_end, rise, thick)))
        band += list(reversed(upper))
        prism_xz('%s_archb%d' % (tag, sy), sy * 0.098, 0.020, band,
                 m['stone_dark'], coll)
        # solid end pieces from the abutment to the arch springing
        for sx in (-1, 1):
            x_in = sx * arch_a
            x_out = sx * 0.330
            zb_in = _bridge_bottom(x_in, half, z_end, rise, thick)
            zb_out = 0.030
            endpoly = [(x_out, zb_out), (x_out, _bridge_bottom(
                x_out, half, z_end, rise, thick)), (x_in, zb_in),
                (x_in, arch_spring)]
            prism_xz('%s_archs%d%d' % (tag, sy, sx), sy * 0.098, 0.020,
                     endpoly, m['stone_dark'], coll)
        # voussoir trim: a lighter band around the arch
        trim = []
        for i in range(nb + 1):
            x = -arch_a + 2.0 * arch_a * i / nb
            t = x / arch_a
            z = arch_crown * math.sqrt(max(0.0, 1.0 - t * t)) + \
                arch_spring * (1.0 - math.sqrt(max(0.0, 1.0 - t * t)))
            trim.append((x, z))
        trim2 = []
        for i in range(nb + 1):
            x = -arch_a + 2.0 * arch_a * i / nb
            t = x / arch_a
            z = arch_crown * math.sqrt(max(0.0, 1.0 - t * t)) + \
                arch_spring * (1.0 - math.sqrt(max(0.0, 1.0 - t * t)))
            trim2.append((x, z - 0.022))
        prism_xz('%s_archtrim%d' % (tag, sy), sy * 0.104, 0.016,
                 trim + list(reversed(trim2)), m['stone'], coll)
    # railings following the curved deck
    xs = [-0.310, -0.240, -0.165, -0.085, 0.0, 0.085, 0.165, 0.240, 0.310]
    rail_h = 0.070
    for sy in (-1, 1):
        yy = sy * 0.092
        pts = [(x, yy, _bridge_top(x, half, z_end, rise) + rail_h)
               for x in xs]
        v3.sweep_bar('%s_rail%d' % (tag, sy), pts, 0.024, 0.012,
                     m['stone'], coll)
        # lower rail
        pts2 = [(x, yy, _bridge_top(x, half, z_end, rise) + 0.035)
                for x in xs]
        v3.sweep_bar('%s_rail2%d' % (tag, sy), pts2, 0.018, 0.009,
                     m['stone_dark'], coll)
        for i, x in enumerate(xs):
            zt = _bridge_top(x, half, z_end, rise)
            if i in (0, len(xs) - 1):
                hh = 0.150
                boxb('%s_ep%d%d' % (tag, sy, i), x - 0.016, x + 0.016,
                     yy - 0.016, yy + 0.016, zt - 0.008, zt + hh,
                     m['stone'], coll)
                pl.ellipsoid('%s_epc%d%d' % (tag, sy, i), x, yy,
                             zt + hh + 0.014, 0.019, 0.019, 0.020,
                             m['stone_dark'], coll, seg=10)
                pl.ellipsoid('%s_epb%d%d' % (tag, sy, i), x, yy,
                             zt + hh + 0.040, 0.010, 0.010, 0.016,
                             m['stone'], coll, seg=8)
            else:
                boxb('%s_pp%d%d' % (tag, sy, i), x - 0.009, x + 0.009,
                     yy - 0.009, yy + 0.009, zt - 0.006, zt + rail_h + 0.012,
                     m['stone'], coll)
                pl.ellipsoid('%s_ppc%d%d' % (tag, sy, i), x, yy,
                             zt + rail_h + 0.022, 0.011, 0.011, 0.010,
                             m['stone_dark'], coll, seg=8)
    # lily pads in the water, off to one end
    pl.lily_pads(tag + '_lp', m, coll, -0.265, 0.065, 0.030, count=3,
                 spread=0.050, flowers=1, seed=5)
    return


# ---------------------------------------------------------------------------
# stone lantern
# ---------------------------------------------------------------------------

def build_stone_lantern(coll):
    m = M()
    tag = 'lantern'
    # two-step square plinth
    boxb(tag + '_pl0', -0.140, 0.140, -0.140, 0.140, 0.0, 0.018,
         m['stone_dark'], coll)
    boxb(tag + '_pl1', -0.120, 0.120, -0.120, 0.120, 0.018, 0.050,
         m['platform'], coll)
    boxb(tag + '_pl2', -0.104, 0.104, -0.104, 0.104, 0.050, 0.066,
         m['stone'], coll)
    # lotus pedestal with petals
    cyl(tag + '_lot0', 0.0, 0.0, 0.066, 0.080, 0.086, m['stone'], coll,
        verts=16)
    cyl(tag + '_lot1', 0.0, 0.0, 0.074, 0.080, 0.096, m['stone_dark'], coll,
        verts=16)
    for i in range(10):
        a = 2.0 * math.pi * i / 10.0
        pl.ellipsoid('%s_pet%d' % (tag, i), math.cos(a) * 0.072,
                     math.sin(a) * 0.072, 0.080, 0.026, 0.016, 0.017,
                     m['stone'] if i % 2 else m['platform'], coll, seg=10,
                     rot=(math.sin(a) * 0.7, -math.cos(a) * 0.7, a))
    # octagonal shaft with carved rings
    cyl(tag + '_shaft', 0.0, 0.0, 0.084, 0.300, 0.038, m['stone'], coll,
        verts=8)
    for k, zz in enumerate((0.110, 0.180, 0.250)):
        cyl('%s_ring%d' % (tag, k), 0.0, 0.0, zz, zz + 0.012, 0.046,
            m['stone_dark'], coll, verts=8)
    # carved front panel on the shaft
    boxb(tag + '_panel', -0.014, 0.014, -0.044, -0.038, 0.125, 0.235,
         m['stone_dark'], coll)
    boxb(tag + '_paneli', -0.010, 0.010, -0.048, -0.040, 0.135, 0.225,
         m['platform'], coll)
    # platform under the lamp chamber
    boxb(tag + '_seat', -0.090, 0.090, -0.090, 0.090, 0.300, 0.322,
         m['stone_dark'], coll)
    boxb(tag + '_seat2', -0.080, 0.080, -0.080, 0.080, 0.322, 0.336,
         m['stone'], coll)
    # lamp chamber: four corner posts and four lattice windows
    z0, z1 = 0.336, 0.446
    for sx in (-1, 1):
        for sy in (-1, 1):
            boxb('%s_corner%d%d' % (tag, sx, sy), sx * 0.074 - 0.013,
                 sx * 0.074 + 0.013, sy * 0.074 - 0.013,
                 sy * 0.074 + 0.013, z0, z1, m['stone_dark'], coll)
    # front and left windows are the visible ones; build all four
    for sy in (-1, 1):
        # front / back window
        boxb('%s_wf%d' % (tag, sy), -0.060, 0.060, sy * 0.068 - 0.006,
             sy * 0.068 + 0.006, z0 + 0.016, z1 - 0.014, m['window_lit'],
             coll)
        for i in range(4):
            bx = -0.045 + 0.030 * i
            boxb('%s_bars%d%d' % (tag, sy, i), bx - 0.005, bx + 0.005,
                 sy * 0.070 - 0.004, sy * 0.070 + 0.004, z0 + 0.010, z1 - 0.010,
                 m['stone_dark'], coll)
        boxb('%s_wbar%d' % (tag, sy), -0.060, 0.060, sy * 0.070 - 0.004,
             sy * 0.070 + 0.004, z0 + 0.050, z0 + 0.058, m['stone_dark'],
             coll)
    for sx in (-1, 1):
        boxb('%s_ws%d' % (tag, sx), sx * 0.068 - 0.006, sx * 0.068 + 0.006,
             -0.060, 0.060, z0 + 0.016, z1 - 0.014, m['window_lit'], coll)
        for i in range(4):
            by = -0.045 + 0.030 * i
            boxb('%s_sbars%d%d' % (tag, sx, i), sx * 0.070 - 0.004,
                 sx * 0.070 + 0.004, by - 0.005, by + 0.005, z0 + 0.010,
                 z1 - 0.010, m['stone_dark'], coll)
        boxb('%s_sbar%d' % (tag, sx), sx * 0.070 - 0.004, sx * 0.070 + 0.004,
             -0.060, 0.060, z0 + 0.050, z0 + 0.058, m['stone_dark'], coll)
    # eave board and carved roof
    boxb(tag + '_eave', -0.100, 0.100, -0.100, 0.100, z1, z1 + 0.014,
         m['stone_dark'], coll)
    pyramid_roof(tag + '_roof', 0.150, 0.150, 0.462, 0.552, 0.020, 1.35, m,
                 coll, finial_scale=0.55, roof_mat=m['stone_dark'],
                 tile_mat=m['stone'], ridge_mat=m['stone'], rib_count=5,
                 side_count=5)
    # corner bells
    for sx in (-1, 1):
        for sy in (-1, 1):
            pl.limb('%s_bellc%d%d' % (tag, sx, sy), (sx * 0.140, sy * 0.140,
                                                     0.452),
                    (sx * 0.140, sy * 0.140, 0.428), 0.004, 0.004,
                    m['iron'], coll, verts=5)
            pl.ellipsoid('%s_bell%d%d' % (tag, sx, sy), sx * 0.140,
                         sy * 0.140, 0.420, 0.010, 0.010, 0.013,
                         m['bronze'], coll, seg=8)
    # small stone base inlay lines
    boxb(tag + '_iline', -0.118, 0.118, -0.126, -0.118, 0.040, 0.042,
         m['stone_dark'], coll)
    return


# ---------------------------------------------------------------------------
# incense burner (boshan-style lidded ding)
# ---------------------------------------------------------------------------

def build_incense_burner(coll):
    m = M()
    tag = 'burner'
    # stepped stone plinth
    boxb(tag + '_pl0', -0.150, 0.150, -0.150, 0.150, 0.0, 0.018,
         m['stone_dark'], coll)
    boxb(tag + '_pl1', -0.132, 0.132, -0.132, 0.132, 0.018, 0.050,
         m['platform'], coll)
    boxb(tag + '_pl2', -0.114, 0.114, -0.114, 0.114, 0.050, 0.066,
         m['stone'], coll)
    # carved inscription plaque on the plinth front
    boxb(tag + '_plq', -0.048, 0.048, -0.136, -0.130, 0.022, 0.050,
         m['stone_dark'], coll)
    # three cabriole legs
    for i, a in enumerate((math.pi * 0.5, math.pi * 1.1667, math.pi * 1.8333)):
        cx, cy = math.cos(a), math.sin(a)
        pl.limb('%s_legU%d' % (tag, i), (cx * 0.045, cy * 0.045, 0.120),
                (cx * 0.086, cy * 0.086, 0.086), 0.026, 0.018, m['bronze'],
                coll, verts=10)
        pl.limb('%s_legL%d' % (tag, i), (cx * 0.086, cy * 0.086, 0.086),
                (cx * 0.074, cy * 0.074, 0.069), 0.019, 0.014, m['bronze'],
                coll, verts=10)
        pl.ellipsoid('%s_knee%d' % (tag, i), cx * 0.078, cy * 0.078, 0.092,
                     0.024, 0.024, 0.020, m['gold'], coll, seg=10)
        pl.ellipsoid('%s_foot%d' % (tag, i), cx * 0.078, cy * 0.078, 0.070,
                     0.026, 0.026, 0.012, m['bronze'], coll, seg=10)
    # bowl
    pl.ellipsoid(tag + '_belly', 0.0, 0.0, 0.190, 0.098, 0.098, 0.072,
                 m['bronze'], coll, seg=20)
    cyl(tag + '_rimlo', 0.0, 0.0, 0.236, 0.248, 0.110, m['bronze'], coll,
        verts=20)
    cyl(tag + '_rim', 0.0, 0.0, 0.248, 0.260, 0.114, m['gold'], coll,
        verts=20)
    cyl(tag + '_rimin', 0.0, 0.0, 0.260, 0.262, 0.098, m['bronze'], coll,
        verts=20)
    # decorative bands and bosses
    for k, zz in enumerate((0.168, 0.214)):
        cyl('%s_band%d' % (tag, k), 0.0, 0.0, zz, zz + 0.010,
            0.101 if k == 0 else 0.105, m['gold'], coll, verts=20)
    for i in range(12):
        a = 2.0 * math.pi * i / 12.0
        pl.ellipsoid('%s_boss%d' % (tag, i), math.cos(a) * 0.097,
                     math.sin(a) * 0.097, 0.192, 0.013, 0.013, 0.013,
                     m['gold'], coll, seg=8)
    # animal-mask appliques at four sides
    for i in range(4):
        a = math.pi * 0.5 * i + math.pi * 0.25
        px, py = math.cos(a) * 0.095, math.sin(a) * 0.095
        pl.ellipsoid('%s_mask%d' % (tag, i), px, py, 0.192, 0.022, 0.022,
                     0.026, m['gold'], coll, seg=10)
        pl.ellipsoid('%s_meye%d' % (tag, i), px * 1.10, py * 1.10, 0.200,
                     0.008, 0.008, 0.008, m['iron'], coll, seg=8)
    # upright loop handles at left and right
    for sx in (-1, 1):
        bx = sx * 0.105
        for k in range(5):
            t = k / 4.0
            ang = math.pi * t
            px = bx + sx * 0.018 * math.sin(ang)
            pz = 0.262 + 0.075 * (1.0 - math.cos(ang)) * 0.5
            pl.ellipsoid('%s_ear%d_%d' % (tag, sx, k), px, 0.0, pz, 0.012,
                         0.010, 0.012, m['bronze'], coll, seg=8)
        pl.limb('%s_earbase%d' % (tag, sx), (bx, 0.0, 0.250),
                (bx + sx * 0.012, 0.0, 0.272), 0.011, 0.010, m['bronze'],
                coll, verts=8)
    # domed lid
    pl.ellipsoid(tag + '_lid', 0.0, 0.0, 0.300, 0.100, 0.100, 0.045,
                 m['bronze'], coll, seg=20)
    cyl(tag + '_lidring', 0.0, 0.0, 0.292, 0.305, 0.094, m['gold'], coll,
        verts=20)
    # openwork vents: small dark piercing points on the lid
    for i in range(6):
        a = 2.0 * math.pi * i / 6.0
        pl.ellipsoid('%s_vent%d' % (tag, i), math.cos(a) * 0.050,
                     math.sin(a) * 0.050, 0.335, 0.011, 0.011, 0.008,
                     m['black'], coll, seg=8)
    # tall boshan-like finial
    v3.finial(tag + '_fin', 0.0, 0.0, 0.322, m, coll, scale=0.80,
              mat=m['gold'], base=m['bronze'])
    # faint incense wisps (kept very thin so they read as smoke at 1x)
    for i, (ox, oy) in enumerate(((-0.020, 0.010), (0.012, -0.010),
                                  (0.030, 0.020))):
        pts = []
        for j in range(5):
            t = j / 4.0
            pts.append((ox + 0.022 * math.sin(t * 3.0 + i),
                        oy + 0.018 * math.cos(t * 2.4 + i),
                        0.350 + 0.140 * t))
        for j in range(4):
            pl.limb('%s_smoke%d_%d' % (tag, i, j), pts[j], pts[j + 1],
                    0.0045 * (1 - j * 0.18), 0.0035 * (1 - j * 0.18),
                    m['smoke'], coll, verts=5)
    return


# ---------------------------------------------------------------------------
# dispatch
# ---------------------------------------------------------------------------

BUILDERS = {
    'tree-pine': build_tree_pine,
    'tree-huai': build_tree_huai,
    'tree-willow': build_tree_willow,
    'rock-group': build_rock_group,
    'reeds': build_reeds,
    'pavilion-small': build_pavilion_small,
    'waterside-pavilion': build_waterside_pavilion,
    'bridge-small': build_bridge_small,
    'stone-lantern': build_stone_lantern,
    'incense-burner': build_incense_burner,
}


def build(kind, coll):
    return BUILDERS[kind](coll)
