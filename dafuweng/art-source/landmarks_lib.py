"""Corners (4), landmark majors (8x4), scenic props (10) for dafuweng.

Uses primitives from buildings_lib.py (exec that first; globals are shared).
Frame 192x224, anchor (96,206) => z0 half-sum |x+y| <= 0.42,
top-safe: 98*z + 40*(x+y) <= 202.
"""
import bpy
import math
from mathutils import Vector


# ============ 4 corner landmarks ============

def build_corner(kind, coll):
    m = M()
    if kind == 'start':        # 驿站 post station
        story(0.40, 0.28, 0, 0.38, 0.16, 0.28, 0.08, m, coll, 'c',
              pillars=True)
        steps('c_step', 0, -0.16, 0.2, m, coll)
        # front gate posts + beam (驿门)
        for sx in (-1, 1):
            box('gp%d' % sx, sx * 0.14, -0.28, 0, 0.42, 0.06, 0.06,
                m['pillar'], coll)
        box('gbeam', 0, -0.28, 0.42, 0.50, 0.38, 0.07, m['wood'], coll)
        hip_roof('groof', 0.19, 0.06, 0.50, 0.62, 0.08, 0.05, m['roof'],
                 coll, ridge=m['gold'], ridge_r=0.2, finial=False,
                 knob=False)
        pennant('flag', 0.27, -0.13, 0.0, m, coll, h=0.78, banner_h=0.32)
    elif kind == 'tax':        # 税关 checkpoint
        story(0.38, 0.26, 0, 0.40, 0.16, 0.28, 0.08, m, coll, 'c',
              pillars=True)
        signboard('c_sign', 0, -0.14, 0.44, 0.26, 0.12, m, coll)
        # barrier: two posts + raised bar
        for sx in (-1, 1):
            box('bp%d' % sx, sx * 0.15, -0.27, 0, 0.34, 0.055, 0.055,
                m['wood'], coll)
        box('bbar', 0, -0.27, 0.24, 0.30, 0.36, 0.05, m['banner'], coll)
        steps('c_step', 0, -0.15, 0.18, m, coll)
    elif kind == 'jail':       # 监牢 jail — squat, barred
        story(0.44, 0.30, 0, 0.44, 0.18, 0.26, 0.08, m, coll, 'c',
              door=False, windows=False)
        # heavy double door
        for sx in (-1, 1):
            box('door%d' % sx, sx * 0.065, -0.162, 0, 0.30, 0.13, 0.03,
                m['wood'], coll)
        box('dlintel', 0, -0.165, 0.30, 0.36, 0.30, 0.035, m['pillar'],
            coll)
        # barred windows (3 bars each side)
        for wx in (-0.175, 0.175):
            for i in range(3):
                box('bar_%.2f%d' % (wx, i), wx + (i - 1) * 0.04, -0.162,
                    0.24, 0.38, 0.018, 0.025, m['win'], coll)
        # small plaque
        signboard('c_sign', 0, -0.16, 0.46, 0.24, 0.11, m, coll)
    elif kind == 'event':      # 庙会 festival pavilion
        # floor
        box('floor', 0, 0, 0.0, 0.06, 0.40, 0.34, m['base'], coll)
        # 4 pillars
        for px in (-1, 1):
            for py in (-1, 1):
                box('pil%d%d' % (px, py), px * 0.16, py * 0.12, 0.06, 0.50,
                    0.055, 0.055, m['pillar'], coll)
        # railings between pillars (low)
        box('railB', 0, 0.13, 0.06, 0.16, 0.34, 0.03, m['rail'], coll)
        hip_roof('roof', 0.18, 0.14, 0.50, 0.80, 0.14, 0.08, m['roof'],
                 coll, ridge=m['gold'])
        # festival banner poles
        for sx in (-1, 1):
            pennant('ban%d' % sx, sx * 0.26, -0.14, 0.0, m, coll,
                    h=0.72, banner_h=0.30)
        # red lantern ball under eave
        ball('lant', 0, -0.20, 0.56, 0.07, m['banner'], coll)
    return


# ============ pagoda (for dayanta / xiaoyanta) ============

def build_pagoda(L, coll, w0=0.30, d0=0.30, slab=0.40, tag='p',
                 fat=1.0):
    """Square tiered pagoda, L tiers (1..4)."""
    m = M()
    tiers = L
    box(tag + '_slab', 0, 0, 0.0, 0.04, slab, slab, m['base'], coll)
    z = 0.04
    w, d = w0, d0
    for i in range(tiers):
        wall_h = 0.30 * fat
        box('%s%d_w' % (tag, i), 0, 0, z, z + wall_h, w * 2, d * 2,
            m['wall'], coll)
        fy = -d - 0.01
        if i == 0:
            box(tag + '0_door', 0, fy, z, z + wall_h * 0.6, 0.13, 0.03,
                m['wood'], coll)
        else:
            box('%s%d_win' % (tag, i), 0, fy, z + wall_h * 0.3,
                z + wall_h * 0.7, 0.15, 0.03, m['win'], coll)
            box('%s%d_wf' % (tag, i), 0, fy - 0.005, z + wall_h * 0.26,
                z + wall_h * 0.74, 0.19, 0.02, m['pillar'], coll)
        z1 = z + wall_h
        zr = z1 + 0.13
        hip_roof('%s%d_roof' % (tag, i), w, d, z1, zr, 0.15, 0.07,
                 m['roof'] if i % 2 == 0 else m['roof_d'], coll,
                 ridge=m['gold'], ridge_r=0.28, finial=False,
                 knob=(i == 0))
        z = zr - 0.07
        w -= 0.04 * fat
        d -= 0.04 * fat
    cone(tag + '_fin', 0, 0, z + 0.02, z + 0.16, 0.06, m['gold'], coll)
    ball(tag + '_finb', 0, 0, z + 0.18, 0.04, m['gold'], coll)
    return


# ============ palace majors (daming / xingqing) ============

def build_palace(L, coll, wide=False, rail=False, tag='pl'):
    m = M()
    if wide:
        plat = (0.52, 0.32) if L >= 3 else (0.50, 0.34)
    else:
        plat = (0.48, 0.36) if L >= 3 else (0.48, 0.34)
    # platform z0 => half-sum = (plat[0]+plat[1])/2 <= 0.42
    assert (plat[0] + plat[1]) / 2 <= 0.43, plat
    if L == 1:
        box(tag + '_plat', 0, 0, 0.0, 0.06, plat[0], plat[1], m['base'],
            coll)
        story(0.36, 0.25, 0.06, 0.34, 0.15, 0.26, 0.08, m, coll, tag,
              pillars=True)
        steps(tag + '_step', 0, -0.19, 0.2, m, coll, z_top=0.06)
    elif L == 2:
        box(tag + '_plat', 0, 0, 0.0, 0.07, plat[0], plat[1], m['base'],
            coll)
        story(0.40, 0.27, 0.07, 0.40, 0.17, 0.29, 0.09, m, coll, tag,
              pillars=True, skirt=True, rail_front=rail)
        steps(tag + '_step', 0, -0.20, 0.22, m, coll, z_top=0.07)
    elif L == 3:
        box(tag + '_plat', 0, 0, 0.0, 0.07, plat[0], plat[1], m['base'],
            coll)
        story(0.42, 0.28, 0.07, 0.44, 0.18, 0.20, 0.09, m, coll, tag,
              pillars=True, skirt=True, rail_front=rail)
        hip_roof(tag + '_eave2', 0.24, 0.16, 0.40, 0.52, 0.16, 0.07,
                 m['roof_d'], coll, ridge=m['gold'], finial=False,
                 knob=False)
        for sx in (-1, 1):
            box(tag + '_gp%d' % sx, sx * 0.10, -0.31, 0, 0.30, 0.055,
                0.055, m['pillar'], coll)
        steps(tag + '_step', 0, -0.20, 0.24, m, coll, z_top=0.07)
        pennant(tag + '_flag', 0.27, -0.13, 0.0, m, coll, h=0.78,
                banner_h=0.31)
    else:
        box(tag + '_plat', 0, 0, 0.0, 0.08, plat[0], plat[1], m['base'],
            coll)
        story(0.44, 0.29, 0.08, 0.50, 0.19, 0.22, 0.10, m, coll, tag,
              pillars=True, skirt=True, rail_front=rail)
        hip_roof(tag + '_eave2', 0.25, 0.17, 0.46, 0.60, 0.17, 0.08,
                 m['roof_d'], coll, ridge=m['gold'], finial=False,
                 knob=False)
        for sx in (-1, 1):
            box(tag + '_gp%d' % sx, sx * 0.10, -0.31, 0, 0.34, 0.06,
                0.06, m['pillar'], coll)
        hip_roof(tag + '_gate', 0.16, 0.08, 0.34, 0.50, 0.09, 0.05,
                 m['roof'], coll, ridge=m['gold'], ridge_r=0.2,
                 finial=False, knob=False)
        steps(tag + '_step', 0, -0.21, 0.26, m, coll, z_top=0.08)
        pennant(tag + '_flL', -0.27, -0.13, 0.0, m, coll, h=0.82,
                banner_h=0.33)
        pennant(tag + '_flR', 0.27, -0.13, 0.0, m, coll, h=0.82,
                banner_h=0.33)
    return


# ============ market majors (daxishi / dongshi) ============

def build_market(L, coll, paifang=False, tag='mk'):
    m = M()
    if L == 1:
        # simple stall
        box(tag + '_counter', 0, 0.04, 0.0, 0.26, 0.36, 0.20, m['wood'],
            coll)
        box(tag + '_goods', 0, 0.04, 0.26, 0.31, 0.34, 0.18, m['rail'],
            coll)
        # awning over front
        box(tag + '_awn', 0, -0.14, 0.34, 0.40, 0.42, 0.30, m['roof'],
            coll)
        for sx in (-1, 1):
            box(tag + '_ap%d' % sx, sx * 0.16, -0.25, 0.0, 0.34, 0.04,
                0.04, m['wood'], coll)
    elif L == 2:
        story(0.38, 0.26, 0, 0.34, 0.15, 0.26, 0.08, m, coll, tag,
              windows=False)
        signboard(tag + '_sign', 0, -0.145, 0.36, 0.28, 0.12, m, coll)
        box(tag + '_awn', 0, -0.24, 0.30, 0.36, 0.44, 0.22, m['roof_d'],
            coll)
    elif L == 3:
        if paifang:
            # paifang gate in front
            for sx in (-1, 1):
                box(tag + '_pp%d' % sx, sx * 0.15, -0.27, 0, 0.44, 0.055,
                    0.055, m['pillar'], coll)
            box(tag + '_pbeam', 0, -0.27, 0.44, 0.52, 0.38, 0.07,
                m['wood'], coll)
            hip_roof(tag + '_proof', 0.19, 0.06, 0.52, 0.64, 0.08, 0.05,
                     m['roof'], coll, ridge=m['gold'], ridge_r=0.2,
                     finial=False, knob=False)
        story(0.36, 0.25, 0, 0.34, 0.14, 0.16, 0.08, m, coll, tag + 's')
        # second story small
        story(0.26, 0.18, 0.50, 0.26, 0.13, 0.24, 0.07, m, coll, tag + 'u',
              door=False)
        signboard(tag + '_sign', 0, -0.14, 0.36, 0.26, 0.12, m, coll)
        if not paifang:
            pennant(tag + '_flag', 0.26, -0.13, 0.0, m, coll, h=0.75,
                    banner_h=0.30)
    else:
        if paifang:
            for sx in (-1, 1):
                box(tag + '_pp%d' % sx, sx * 0.15, -0.27, 0, 0.48, 0.06,
                    0.06, m['pillar'], coll)
            box(tag + '_pbeam', 0, -0.27, 0.48, 0.56, 0.38, 0.075,
                m['wood'], coll)
            hip_roof(tag + '_proof', 0.19, 0.07, 0.56, 0.70, 0.09, 0.05,
                     m['roof'], coll, ridge=m['gold'], ridge_r=0.2,
                     finial=False, knob=False)
        zr = story(0.38, 0.26, 0, 0.36, 0.15, 0.16, 0.08, m, coll,
                   tag + 's', rail_front=True)
        story(0.28, 0.19, zr - 0.06, 0.28, 0.14, 0.26, 0.08, m, coll,
              tag + 'u', door=False, windows=True)
        signboard(tag + '_sign', 0, -0.15, 0.38, 0.28, 0.13, m, coll)
        pennant(tag + '_flL', -0.26, -0.13, 0.0, m, coll, h=0.80,
                banner_h=0.32)
        pennant(tag + '_flR', 0.26, -0.13, 0.0, m, coll, h=0.80,
                banner_h=0.32)
    return


# ============ lakeside pavilion (qujiangchi) ============

def build_watertop(L, coll, tag='w'):
    m = M()
    if L == 1:
        box(tag + '_floor', 0, 0, 0.0, 0.07, 0.40, 0.34, m['base'], coll)
        for px in (-1, 1):
            for py in (-1, 1):
                box('%s_pil%d%d' % (tag, px, py), px * 0.16, py * 0.13,
                    0.07, 0.48, 0.05, 0.05, m['pillar'], coll)
        hip_roof(tag + '_roof', 0.18, 0.15, 0.48, 0.76, 0.15, 0.08,
                 m['roof'], coll, ridge=m['gold'])
    elif L == 2:
        box(tag + '_floor', 0, 0, 0.0, 0.07, 0.42, 0.36, m['base'], coll)
        for px in (-1, 1):
            for py in (-1, 1):
                box('%s_pil%d%d' % (tag, px, py), px * 0.17, py * 0.14,
                    0.07, 0.52, 0.05, 0.05, m['pillar'], coll)
        # railing
        box(tag + '_railB', 0, 0.17, 0.07, 0.20, 0.38, 0.03, m['rail'],
            coll)
        box(tag + '_railL', -0.19, 0, 0.07, 0.20, 0.03, 0.30, m['rail'],
            coll)
        box(tag + '_railR', 0.19, 0, 0.07, 0.20, 0.03, 0.30, m['rail'],
            coll)
        hip_roof(tag + '_roof', 0.19, 0.16, 0.52, 0.84, 0.16, 0.09,
                 m['roof'], coll, ridge=m['gold'])
        steps(tag + '_step', 0, -0.24, 0.18, m, coll, z_top=0.07)
    elif L == 3:
        # two-tier pavilion
        box(tag + '_floor', 0, 0, 0.0, 0.08, 0.42, 0.36, m['base'], coll)
        for px in (-1, 1):
            for py in (-1, 1):
                box('%s_pil%d%d' % (tag, px, py), px * 0.17, py * 0.14,
                    0.08, 0.62, 0.05, 0.05, m['pillar'], coll)
        box(tag + '_railB', 0, 0.17, 0.08, 0.22, 0.38, 0.03, m['rail'],
            coll)
        hip_roof(tag + '_roof1', 0.19, 0.16, 0.62, 0.86, 0.16, 0.08,
                 m['roof_d'], coll, ridge=m['gold'], finial=False,
                 knob=False)
        # upper tier
        for px in (-1, 1):
            for py in (-1, 1):
                box('%s_up%d%d' % (tag, px, py), px * 0.10, py * 0.08,
                    0.80, 1.04, 0.04, 0.04, m['pillar'], coll)
        hip_roof(tag + '_roof2', 0.11, 0.09, 1.04, 1.26, 0.12, 0.07,
                 m['roof'], coll, ridge=m['gold'])
        steps(tag + '_step', 0, -0.24, 0.18, m, coll, z_top=0.08)
        pennant(tag + '_flag', 0.27, -0.14, 0.0, m, coll, h=0.72,
                banner_h=0.28)
    else:
        box(tag + '_floor', 0, 0, 0.0, 0.09, 0.44, 0.37, m['base'], coll)
        for px in (-1, 1):
            for py in (-1, 1):
                box('%s_pil%d%d' % (tag, px, py), px * 0.18, py * 0.15,
                    0.09, 0.70, 0.055, 0.055, m['pillar'], coll)
        box(tag + '_railB', 0, 0.18, 0.09, 0.24, 0.40, 0.03, m['rail'],
            coll)
        box(tag + '_railL', -0.20, 0, 0.09, 0.24, 0.03, 0.32, m['rail'],
            coll)
        box(tag + '_railR', 0.20, 0, 0.09, 0.24, 0.03, 0.32, m['rail'],
            coll)
        hip_roof(tag + '_roof1', 0.20, 0.17, 0.70, 0.96, 0.17, 0.09,
                 m['roof_d'], coll, ridge=m['gold'], finial=False,
                 knob=False)
        for px in (-1, 1):
            for py in (-1, 1):
                box('%s_up%d%d' % (tag, px, py), px * 0.11, py * 0.09,
                    0.90, 1.18, 0.045, 0.045, m['pillar'], coll)
        hip_roof(tag + '_roof2', 0.12, 0.10, 1.18, 1.44, 0.13, 0.08,
                 m['roof'], coll, ridge=m['gold'])
        steps(tag + '_step', 0, -0.25, 0.20, m, coll, z_top=0.09)
        pennant(tag + '_flL', -0.27, -0.14, 0.0, m, coll, h=0.76,
                banner_h=0.30)
        pennant(tag + '_flR', 0.27, -0.14, 0.0, m, coll, h=0.76,
                banner_h=0.30)
    return


# ============ scenic props ============

def build_prop(kind, coll):
    m = M()
    if kind == 'tree-pine':
        cyl('trunk', 0, 0, 0.0, 0.42, 0.07, m['wood'], coll, verts=10)
        # stacked cones
        for i, (z0, z1, r) in enumerate([(0.30, 0.80, 0.44),
                                         (0.55, 1.10, 0.34),
                                         (0.85, 1.38, 0.24)]):
            cone('pine%d' % i, 0, 0, z0, z1, r, m['roof'] if False else
                 get_mat('b_pine', (62, 110, 78), 0.92), coll, verts=10)
        ball('tip', 0, 0, 1.40, 0.05, get_mat('b_pine', (62, 110, 78),
                                              0.92), coll)
    elif kind == 'tree-huai':
        cyl('trunk', 0, 0, 0.0, 0.55, 0.08, m['wood'], coll, verts=10)
        leaf = get_mat('b_leaf', (96, 150, 88), 0.92)
        for dx, dy, dz, r in [(0, 0, 0.85, 0.40), (-0.30, 0.12, 0.72, 0.28),
                              (0.30, -0.10, 0.74, 0.27),
                              (0.05, 0.28, 0.95, 0.24)]:
            ball('leaf_%.1f_%.1f' % (dx, dy), dx, dy, dz, r, leaf, coll)
    elif kind == 'tree-willow':
        cyl('trunk', 0, 0, 0.0, 0.60, 0.08, m['wood'], coll, verts=10)
        leaf = get_mat('b_leaf2', (120, 168, 96), 0.92)
        # drooping clusters
        for dx, dy, dz, sx, sz in [(0, 0, 0.95, 0.42, 0.34),
                                   (-0.34, 0.1, 0.78, 0.24, 0.42),
                                   (0.34, -0.08, 0.80, 0.24, 0.40),
                                   (0.0, 0.3, 0.82, 0.26, 0.36)]:
            bpy.ops.mesh.primitive_ico_sphere_add(
                subdivisions=2, radius=0.3, location=(dx, dy, dz))
            o = bpy.context.active_object
            o.name = 'wleaf'
            o.scale = (sx / 0.3 * 0.3, sx / 0.3 * 0.3, sz / 0.3 * 0.3)
            o.scale = (sx, sx, sz)
            o.data.materials.append(leaf)
            for c in list(o.users_collection):
                c.objects.unlink(o)
            coll.objects.link(o)
    elif kind == 'rock-group':
        stone = m['stone']
        for dx, dy, r, h in [(0, 0, 0.24, 0.30), (0.26, 0.14, 0.16, 0.20),
                             (-0.22, 0.18, 0.14, 0.17),
                             (0.10, -0.22, 0.15, 0.18)]:
            bpy.ops.mesh.primitive_ico_sphere_add(
                subdivisions=1, radius=r, location=(dx, dy, h * 0.45))
            o = bpy.context.active_object
            o.name = 'rock'
            o.scale = (1.2, 1.0, h / r * 0.55)
            o.rotation_euler = (0, 0, dx * 3 + dy)
            o.data.materials.append(stone)
            for c in list(o.users_collection):
                c.objects.unlink(o)
            coll.objects.link(o)
    elif kind == 'reeds':
        reed = get_mat('b_reed', (140, 160, 96), 0.92)
        for i, (dx, dy, h) in enumerate([(-0.16, 0.05, 0.62),
                                         (-0.06, -0.08, 0.74),
                                         (0.05, 0.06, 0.68),
                                         (0.15, -0.05, 0.58),
                                         (0.0, 0.14, 0.52)]):
            cyl('reed%d' % i, dx, dy, 0.0, h, 0.022, reed, coll, verts=6)
            ball('rtip%d' % i, dx, dy, h + 0.03, 0.035,
                 get_mat('b_reedtip', (120, 96, 60), 0.92), coll, seg=8)
    elif kind == 'pavilion-small':
        box('floor', 0, 0, 0.0, 0.05, 0.30, 0.28, m['base'], coll)
        for px in (-1, 1):
            for py in (-1, 1):
                box('pil%d%d' % (px, py), px * 0.11, py * 0.10, 0.05,
                    0.40, 0.045, 0.045, m['pillar'], coll)
        hip_roof('roof', 0.12, 0.11, 0.40, 0.66, 0.13, 0.07, m['roof'],
                 coll, ridge=m['gold'])
    elif kind == 'waterside-pavilion':
        # on short piles
        for px in (-1, 1):
            for py in (-1, 1):
                box('pile%d%d' % (px, py), px * 0.15, py * 0.12, 0.0,
                    0.16, 0.05, 0.05, m['wood'], coll)
        box('deck', 0, 0, 0.16, 0.23, 0.40, 0.34, m['base'], coll)
        for px in (-1, 1):
            for py in (-1, 1):
                box('pil%d%d' % (px, py), px * 0.16, py * 0.13, 0.23,
                    0.62, 0.045, 0.045, m['pillar'], coll)
        box('railB', 0, 0.16, 0.23, 0.34, 0.34, 0.03, m['rail'], coll)
        hip_roof('roof', 0.17, 0.14, 0.62, 0.88, 0.14, 0.08, m['roof'],
                 coll, ridge=m['gold'])
    elif kind == 'bridge-small':
        # thin water strip so the anchor point has ground contact
        box('water', 0, 0, 0.0, 0.045, 0.78, 0.36,
            get_mat('b_water2', (64, 118, 122), 0.4), coll)
        # gentle arch bridge: 3 deck segments
        segs = [(-0.24, 0.10), (0.0, 0.17), (0.24, 0.10)]
        for i, (dx, dz) in enumerate(segs):
            box('deck%d' % i, dx, 0, dz, dz + 0.07, 0.26, 0.24,
                m['stone'], coll)
        # side rails
        for i, (dx, dz) in enumerate(segs):
            box('rl%d' % i, dx, -0.13, dz + 0.07, dz + 0.18, 0.26, 0.035,
                m['rail'], coll)
            box('rr%d' % i, dx, 0.13, dz + 0.07, dz + 0.18, 0.26, 0.035,
                m['rail'], coll)
        # end posts
        for dx in (-0.37, 0.37):
            for dy in (-0.13, 0.13):
                box('bp', dx, dy, 0.10, 0.30, 0.05, 0.05, m['stone'],
                    coll)
    elif kind == 'stone-lantern':
        box('base', 0, 0, 0.0, 0.10, 0.16, 0.16, m['stone'], coll)
        cyl('post', 0, 0, 0.10, 0.34, 0.05, m['stone'], coll, verts=10)
        box('light', 0, 0, 0.34, 0.50, 0.15, 0.15, m['rail'], coll)
        # small roof cap
        hip_roof('cap', 0.075, 0.075, 0.50, 0.62, 0.05, 0.04, m['roof'],
                 coll, ridge=None, finial=False, knob=False)
        ball('tip', 0, 0, 0.64, 0.035, m['gold'], coll, seg=8)
    elif kind == 'incense-burner':
        # tripod bowl
        for a in range(3):
            ang = a * 2.0944
            cyl('leg%d' % a, 0.10 * __import__('math').cos(ang),
                0.10 * __import__('math').sin(ang), 0.0, 0.14, 0.03,
                m['gold'], coll, verts=8)
        cyl('body', 0, 0, 0.12, 0.34, 0.17, m['gold'], coll, verts=16)
        cyl('rim', 0, 0, 0.34, 0.40, 0.20, m['gold'], coll, verts=16)
        # handles
        for sx in (-1, 1):
            box('hnd%d' % sx, sx * 0.21, 0, 0.30, 0.40, 0.05, 0.10,
                m['gold'], coll)
        ball('knob', 0, 0, 0.44, 0.05, m['roof_d'], coll, seg=10)
    return


# ============ dispatch ============



def build_dayanta(L, coll):
    """大雁塔: square brick pagoda, stories = 1/3/5/7 by level, + spire.
    All-brick tan construction, arched windows, layered brick cornices."""
    stories = {1: 1, 2: 3, 3: 5, 4: 7}[L]
    brick = get_mat('b_brick', (203, 163, 115), 0.94)
    cornice = get_mat('b_brick_c', (178, 140, 97), 0.94)
    topmat = get_mat('b_brick_d', (160, 126, 88), 0.94)
    spire_m = get_mat('b_spire', (214, 186, 140), 0.9)
    dark = M()['win']

    # brick platform (half-sum 0.41 -> tip 222.4 safe)
    box('dy_plat', 0, 0, 0.0, 0.05, 0.82, 0.82, cornice, coll)
    box('dy_plat2', 0, 0, 0.05, 0.09, 0.74, 0.74, brick, coll)

    z = 0.09
    w = 0.68          # full width story1 (half 0.34)
    body_h = 0.185
    corn_h = 0.045
    for i in range(stories):
        # body
        box('dy%d_body' % i, 0, 0, z, z + body_h, w, w, brick, coll)
        # pilaster strips (subtle vertical brick ribs on visible faces)
        hw = w / 2
        for rx in (-0.30, 0.30):
            if abs(rx) * w < hw - 0.04:
                box('dy%d_ribF%.1f' % (i, rx), rx * w, -hw - 0.006,
                    z + 0.02, z + body_h - 0.02, 0.035, 0.02, cornice, coll)
                box('dy%d_ribS%.1f' % (i, rx), -hw - 0.006, rx * w,
                    z + 0.02, z + body_h - 0.02, 0.02, 0.035, cornice, coll)
        # arched window (front -Y and side -X): dark box + arch top
        win_w = 0.15 if i == 0 and stories > 1 else (0.12 if i == 0 else 0.085)
        win_h = 0.11 if i == 0 else 0.085
        zc = z + body_h * 0.52
        fy = -hw - 0.012
        box('dy%d_winF' % i, 0, fy, zc - win_h / 2, zc + win_h * 0.1,
            win_w, 0.03, dark, coll)
        # arch: horizontal cylinder half-embedded in wall
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=16, radius=win_w / 2, depth=0.032,
            location=(0, fy, zc + win_h * 0.1))
        arch = bpy.context.active_object
        arch.name = 'dy%d_archF' % i
        arch.rotation_euler = (1.5708, 0, 0)
        arch.data.materials.append(dark)
        for c in list(arch.users_collection):
            c.objects.unlink(arch)
        coll.objects.link(arch)
        fx = -hw - 0.012
        box('dy%d_winS' % i, fx, 0, zc - win_h / 2, zc + win_h * 0.1,
            0.03, win_w, dark, coll)
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=16, radius=win_w / 2, depth=0.032,
            location=(fx, 0, zc + win_h * 0.1))
        arch2 = bpy.context.active_object
        arch2.name = 'dy%d_archS' % i
        arch2.rotation_euler = (0, 1.5708, 0)
        arch2.data.materials.append(dark)
        for c in list(arch2.users_collection):
            c.objects.unlink(arch2)
        coll.objects.link(arch2)
        # layered brick cornice (叠涩檐): two steps
        z1 = z + body_h
        box('dy%d_c1' % i, 0, 0, z1, z1 + 0.025, w + 0.05, w + 0.05,
            cornice, coll)
        box('dy%d_c2' % i, 0, 0, z1 + 0.025, z1 + corn_h,
            w + 0.085, w + 0.085, cornice, coll)
        z = z1 + corn_h
        w -= 0.045   # taper per story

    # square pyramid roof (四角攒尖): 4-vert cone rotated 45deg,
    # vertex radius R => axis half-width R/sqrt2; want half = (w+0.085)/2
    half = (w + 0.085) / 2
    R = half * 1.41421
    bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=R,
                                    radius2=0.0, depth=0.15,
                                    location=(0, 0, z + 0.075))
    pyr = bpy.context.active_object
    pyr.name = 'dy_pyr'
    pyr.rotation_euler = (0, 0, 0.7854)
    pyr.data.materials.append(topmat)
    for c in list(pyr.users_collection):
        c.objects.unlink(pyr)
    coll.objects.link(pyr)
    z = z + 0.15

    # spire (塔刹: disc + bottle + tip), tip must stay z <= 2.04
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.07, depth=0.035,
                                        location=(0, 0, z + 0.017))
    disc = bpy.context.active_object
    disc.name = 'dy_disc'
    disc.data.materials.append(spire_m)
    for c in list(disc.users_collection):
        c.objects.unlink(disc)
    coll.objects.link(disc)
    ball('dy_bottle', 0, 0, z + 0.07, 0.05, spire_m, coll)
    cone('dy_tip', 0, 0, z + 0.10, z + 0.19, 0.04, topmat, coll, verts=12)
    return




def build_xiaoyanta(L, coll):
    """小雁塔: dense-eave brick pagoda (密檐式) with curved eave lines.
    Levels: 4/7/10/13 stories. Same brick family as dayanta."""
    stories = {1: 4, 2: 7, 3: 10, 4: 13}[L]
    brick = get_mat('b_brick', (203, 163, 115), 0.94)
    cornice = get_mat('b_brick_c', (178, 140, 97), 0.94)
    topmat = get_mat('b_brick_d', (160, 126, 88), 0.94)
    spire_m = get_mat('b_spire', (214, 186, 140), 0.9)
    dark = M()['win']

    # platform (half-sum 0.35 safe)
    box('xy_plat', 0, 0, 0.0, 0.05, 0.70, 0.70, cornice, coll)
    box('xy_plat2', 0, 0, 0.05, 0.085, 0.64, 0.64, brick, coll)

    z = 0.085
    w = 0.62            # story-1 full width
    body_h = 0.082
    eave_h = 0.038
    pitch = body_h + eave_h   # 0.12
    for i in range(stories):
        # curved taper: faster shrink in the middle -> slight waist
        frac = (i + 0.5) / stories
        shrink = 0.022 + 0.016 * math.sin(math.pi * frac)
        # body
        box('xy%d_body' % i, 0, 0, z, z + body_h, w, w, brick, coll)
        # arched window on every other story (front + side)
        if i % 2 == 0:
            hw = w / 2
            ww = 0.065
            zc = z + body_h * 0.5
            fy = -hw - 0.010
            box('xy%d_winF' % i, 0, fy, zc - 0.035, zc + 0.008,
                ww, 0.026, dark, coll)
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=12, radius=ww / 2, depth=0.028,
                location=(0, fy, zc + 0.008))
            a1 = bpy.context.active_object
            a1.name = 'xy%d_archF' % i
            a1.rotation_euler = (1.5708, 0, 0)
            a1.data.materials.append(dark)
            for c in list(a1.users_collection):
                c.objects.unlink(a1)
            coll.objects.link(a1)
            fx = -hw - 0.010
            box('xy%d_winS' % i, fx, 0, zc - 0.035, zc + 0.008,
                0.026, ww, dark, coll)
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=12, radius=ww / 2, depth=0.028,
                location=(fx, 0, zc + 0.008))
            a2 = bpy.context.active_object
            a2.name = 'xy%d_archS' % i
            a2.rotation_euler = (0, 1.5708, 0)
            a2.data.materials.append(dark)
            for c in list(a2.users_collection):
                c.objects.unlink(a2)
            coll.objects.link(a2)
        z1 = z + body_h
        # dense eave with CURVED lower edge on visible sides:
        # front edge = 3 segments (corner bottoms raised), sides similar
        he = w / 2 + 0.075          # eave half width
        seg = he * 2 / 3
        # front (-Y)
        for k in range(3):
            cx = -he + seg * (k + 0.5)
            bottom = z1 + (0.016 if k in (0, 2) else 0.0)
            box('xy%d_ef%d' % (i, k), cx, 0, bottom, z1 + eave_h,
                seg, he * 2, cornice, coll)
        # left (-X): skip first segment (shared corner), 2 segs
        for k in range(1, 3):
            cy = -he + seg * (k + 0.5)
            bottom = z1 + (0.016 if k == 2 else 0.0)
            box('xy%d_el%d' % (i, k), 0, cy, bottom, z1 + eave_h,
                he * 2, seg, cornice, coll)
        # right (+X): 2 segs (skip corner at k=0 side)
        for k in range(0, 2):
            cy = -he + seg * (k + 0.5)
            bottom = z1 + (0.016 if k == 0 else 0.0)
            box('xy%d_er%d' % (i, k), 0, cy, bottom, z1 + eave_h,
                he * 2, seg, cornice, coll)
        z = z1 + eave_h
        w -= shrink

    # shallow pyramid top + modest spire
    half = (w + 0.15) / 2
    R = half * 1.41421
    bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=R, radius2=0.0,
                                    depth=0.13, location=(0, 0, z + 0.065))
    pyr = bpy.context.active_object
    pyr.name = 'xy_pyr'
    pyr.rotation_euler = (0, 0, 0.7854)
    pyr.data.materials.append(topmat)
    for c in list(pyr.users_collection):
        c.objects.unlink(pyr)
    coll.objects.link(pyr)
    z = z + 0.13
    bpy.ops.mesh.primitive_cylinder_add(vertices=14, radius=0.06, depth=0.03,
                                        location=(0, 0, z + 0.015))
    disc = bpy.context.active_object
    disc.name = 'xy_disc'
    disc.data.materials.append(spire_m)
    for c in list(disc.users_collection):
        c.objects.unlink(disc)
    coll.objects.link(disc)
    ball('xy_bottle', 0, 0, z + 0.06, 0.045, spire_m, coll)
    cone('xy_tip', 0, 0, z + 0.09, z + 0.17, 0.035, topmat, coll, verts=12)
    return




def _xq_mats():
    return dict(
        dtile=get_mat('b_dtile', (54, 57, 63), 0.9),
        gtrim=get_mat('b_gtrim', (46, 96, 72), 0.85),
        zhu=get_mat('b_zhu', (188, 70, 56), 0.88),
        zhud=get_mat('b_zhud', (146, 50, 42), 0.9),
        doug=get_mat('b_doug', (76, 126, 108), 0.9),
        gold=get_mat('b_goldx', (226, 186, 96), 0.5, 0.3),
        woodcol=get_mat('b_colwood', (126, 86, 56), 0.9),
        woodrail=get_mat('b_railwood', (142, 100, 64), 0.9),
        plat=get_mat('b_platwhite', (224, 220, 210), 0.95),
        pane_g=get_mat('b_paneg', (58, 100, 76), 0.85),
        pane_d=get_mat('b_paned', (86, 58, 40), 0.9),
    )


def _xq_railing(coll, tag, w, d, z, mat, over=0.055):
    """Balustrade: top+bottom rails, balusters, corner posts with caps."""
    hw, hd = w / 2 + over, d / 2 + over
    t = 0.028
    zh, zl = z + 0.085, z + 0.02
    # top & bottom rails — front and both sides
    box(tag + '_trF', 0, -hd, zh, zh + 0.026, hw * 2, t, mat, coll)
    box(tag + '_brF', 0, -hd, zl, zl + 0.022, hw * 2, t, mat, coll)
    box(tag + '_trS', -hw, 0, zh, zh + 0.026, t, hd * 2, mat, coll)
    box(tag + '_brS', -hw, 0, zl, zl + 0.022, t, hd * 2, mat, coll)
    box(tag + '_trR', hw, 0, zh, zh + 0.026, t, hd * 2, mat, coll)
    box(tag + '_brR', hw, 0, zl, zl + 0.022, t, hd * 2, mat, coll)
    # balusters
    n = 7
    for i in range(n):
        fx = -hw + 0.06 + i * ((hw * 2 - 0.12) / (n - 1))
        box(tag + '_balF%d' % i, fx, -hd, zl, zh + 0.02, 0.02, 0.02, mat,
            coll)
    m_ = 4
    for i in range(m_):
        fy = -hd + 0.06 + i * ((hd * 2 - 0.12) / (m_ - 1))
        box(tag + '_balS%d' % i, -hw, fy, zl, zh + 0.02, 0.02, 0.02, mat,
            coll)
        box(tag + '_balR%d' % i, hw, fy, zl, zh + 0.02, 0.02, 0.02, mat,
            coll)
    # corner posts + caps
    for sx in (-1, 1):
        for sy in (-1, 1):
            px = sx * hw if sy == -1 else sx * hw
            py = -hd if sy == -1 else hd
            # front corners only at y=-hd; side corners at x=+-hw, y=+hd
            box(tag + '_cp%d%d' % (sx, sy), sx * hw, -hd if sy < 0 else hd,
                z, zh + 0.055, 0.042, 0.042, mat, coll)
            ball(tag + '_cpc%d%d' % (sx, sy), sx * hw,
                 -hd if sy < 0 else hd, zh + 0.07, 0.028, mat, coll, seg=8)


def _xq_columns(coll, tag, w, d, z0, z1, mat):
    """Round columns (front + sides) with lintel beam."""
    hw, hd = w / 2, d / 2
    r = 0.036
    for qx in (-0.76, -0.26, 0.26, 0.76):
        x = qx * w
        cyl(tag + '_colF%.2f' % qx, x, -hd - 0.028, z0, z1, r, mat, coll,
            verts=12)
    for qy in (-0.7, -0.24, 0.24, 0.7):
        y = qy * d
        cyl(tag + '_colS%.2f' % qy, -hw - 0.028, y, z0, z1, r, mat, coll,
            verts=12)
    # lintel beams (front + side) at top
    box(tag + '_beamF', 0, -hd - 0.028, z1 - 0.055, z1 - 0.012,
        w + 0.08, 0.05, mat, coll)
    box(tag + '_beamS', -hw - 0.028, 0, z1 - 0.055, z1 - 0.012,
        0.05, d + 0.08, mat, coll)


def _xq_win(coll, tag, x, y, z, ww, hh, frame, pane, axis='F'):
    """Lattice window: frame + pane + cross bars."""
    if axis == 'F':
        box(tag + '_fr', x, y, z - hh / 2, z + hh / 2, ww, 0.032, frame,
            coll)
        box(tag + '_pn', x, y - 0.006, z - hh / 2 + 0.03, z + hh / 2 - 0.03,
            ww - 0.06, 0.03, pane, coll)
        box(tag + '_lv', x, y - 0.012, z - hh / 2 + 0.03, z + hh / 2 - 0.03,
            0.02, 0.026, frame, coll)
        box(tag + '_lh', x, y - 0.012, z - 0.011, z + 0.011,
            ww - 0.06, 0.026, frame, coll)
    else:
        box(tag + '_fr', x, y, z - hh / 2, z + hh / 2, 0.032, ww, frame,
            coll)
        box(tag + '_pn', x - 0.006, y, z - hh / 2 + 0.03, z + hh / 2 - 0.03,
            0.03, ww - 0.06, pane, coll)
        box(tag + '_lv', x - 0.012, y, z - hh / 2 + 0.03, z + hh / 2 - 0.03,
            0.026, 0.02, frame, coll)
        box(tag + '_lh', x - 0.012, y, z - 0.011, z + 0.011,
            0.026, ww - 0.06, frame, coll)


def _xq_dougong(coll, tag, w, d, z, band, block):
    """Teal dougong band with protruding bracket blocks."""
    hw, hd = w / 2, d / 2
    box(tag + '_dbF', 0, -hd - 0.03, z, z + 0.05, w + 0.10, 0.05, band,
        coll)
    box(tag + '_dbS', -hw - 0.03, 0, z, z + 0.05, 0.05, d + 0.10, band,
        coll)
    box(tag + '_dbB', 0, hd + 0.03, z, z + 0.05, w + 0.10, 0.05, band,
        coll)
    box(tag + '_dbR', hw + 0.03, 0, z, z + 0.05, 0.05, d + 0.10, band,
        coll)
    # bracket blocks rhythm
    n = 7
    for i in range(n):
        fx = -hw - 0.02 + i * ((w + 0.04) / (n - 1))
        box(tag + '_blkF%d' % i, fx, -hd - 0.055, z + 0.012, z + 0.06,
            0.05, 0.055, block, coll)
    m_ = 4
    for i in range(m_):
        fy = -hd - 0.02 + i * ((d + 0.04) / (m_ - 1))
        box(tag + '_blkS%d' % i, -hw - 0.055, fy, z + 0.012, z + 0.06,
            0.055, 0.05, block, coll)
        box(tag + '_blkR%d' % i, hw + 0.055, fy, z + 0.012, z + 0.06,
            0.055, 0.05, block, coll)


def _xq_roof2(coll, tag, wall_w, wall_d, z0, zr, over, up=0.14,
              gable_white=False):
    """Steep hip roof: dark tile, green trims, upturned corner wings."""
    mm = _xq_mats()
    hip_roof(tag, wall_w / 2, wall_d / 2, z0, zr, over, up, mm['dtile'],
             coll, ridge=mm['gtrim'], finial=False, knob=False)
    we = wall_w / 2 + over
    de = wall_d / 2 + over
    t, th = 0.06, 0.04
    zt = z0 + up - 0.012
    box(tag + '_trimF', 0, -de, zt, zt + th, we * 2, t, mm['gtrim'], coll)
    box(tag + '_trimB', 0, de, zt, zt + th, we * 2, t, mm['gtrim'], coll)
    box(tag + '_trimL', -we, 0, zt, zt + th, t, de * 2, mm['gtrim'], coll)
    box(tag + '_trimR', we, 0, zt, zt + th, t, de * 2, mm['gtrim'], coll)
    # upturned corner wings (翘角)
    for sx in (-1, 1):
        for sy in (-1, 1):
            box(tag + '_wing%d%d' % (sx, sy), sx * (we - 0.05),
                sy * (de - 0.05), z0 + up - 0.005, z0 + up + 0.055,
                0.11, 0.11, mm['dtile'], coll)
            box(tag + '_wingc%d%d' % (sx, sy), sx * (we - 0.05),
                sy * (de - 0.05), z0 + up + 0.05, z0 + up + 0.075,
                0.075, 0.075, mm['gtrim'], coll)
    if gable_white:
        # white gable end panels (歇山山尖) on ±X ends
        half_r = (wall_w / 2 + over) * 0.35
        for sx in (-1, 1):
            verts = [
                (sx * (we + 0.012), -de + 0.05, z0 + up + 0.01),
                (sx * (we + 0.012), de - 0.05, z0 + up + 0.01),
                (sx * (we + 0.012), 0, zr - 0.03),
            ]
            me = bpy.data.meshes.new(tag + '_gable')
            me.from_pydata(verts, [], [(0, 1, 2)] if sx > 0 else
                           [(2, 1, 0)])
            me.validate(); me.update()
            o = bpy.data.objects.new(tag + '_gable%d' % sx, me)
            coll.objects.link(o)
            o.data.materials.append(get_mat('b_gwall', (234, 230, 222),
                                            0.95))
    return zr


def build_xingqing(L, coll):
    """兴庆宫 v2 refined: round columns, lattice windows, balustrades,
    dougong blocks, two-tier xieshan roof with white gable + gold spire.
    L1=base, L2=1 story (wood cols), L3=2 stories (wood cols),
    L4=full vermilion + gold tiered finial."""
    mm = _xq_mats()
    m = M()

    if L == 1:
        box('xq_plat', 0, 0, 0.0, 0.10, 0.50, 0.34, mm['plat'], coll)
        box('xq_floor', 0, 0, 0.10, 0.15, 0.46, 0.31,
            get_mat('b_floor', (124, 88, 58), 0.92), coll)
        for sx in (-1, 1):
            for sy in (-1, 1):
                cyl('xq_stub%d%d' % (sx, sy), sx * 0.19, sy * 0.12,
                    0.15, 0.24, 0.032, mm['woodcol'], coll, verts=10)
        steps('xq_step', 0, -0.19, 0.26, m, coll, z_top=0.10)
        return

    col = mm['woodcol'] if L in (2, 3) else mm['zhu']
    rail = mm['woodrail'] if L in (2, 3) else mm['zhu']
    door_mat = m['wood'] if L in (2, 3) else mm['zhu']
    gold_fin = (L == 4)

    # white stone platform + red/wood railing on platform edge
    box('xq_plat', 0, 0, 0.0, 0.11, 0.50, 0.34, mm['plat'], coll)
    steps('xq_step', 0, -0.19, 0.26, m, coll, z_top=0.11)

    if L == 2:
        z1 = 0.11
        # story 1
        hw, hd = 0.22, 0.15
        box('xq1_floor', 0, 0, z1, z1 + 0.045, 0.48, 0.32, mm['plat'],
            coll)
        z_wall_top = z1 + 0.045 + 0.44
        box('xq1_walls', 0, 0, z1 + 0.045, z_wall_top, 0.44, 0.30,
            m['wall'], coll)
        _xq_columns(coll, 'xq1', 0.44, 0.30, z1 + 0.045, z_wall_top, col)
        # door + lattice windows
        fy = -0.15 - 0.045
        _xq_win(coll, 'xq1w0', 0.14, fy, z1 + 0.045 + 0.24, 0.12, 0.26,
                door_mat, mm['pane_d'], 'F')
        _xq_win(coll, 'xq1w1', -0.13, fy, z1 + 0.045 + 0.24, 0.12, 0.26,
                door_mat, mm['pane_d'], 'F')
        _xq_win(coll, 'xq1ws', -0.22 - 0.045, 0, z1 + 0.045 + 0.24,
                0.14, 0.26, door_mat, mm['pane_d'], 'S')
        _xq_dougong(coll, 'xq1d', 0.44, 0.30, z_wall_top, mm['doug'],
                    mm['gtrim'])
        _xq_railing(coll, 'xq1r', 0.48, 0.32, z1 + 0.045, rail)
        zr = _xq_roof2(coll, 'xq1roof', 0.44, 0.30, z_wall_top + 0.05,
                       z_wall_top + 0.05 + 0.34, 0.25, up=0.15)
        cone('xq_fin', 0, 0, zr + 0.01, zr + 0.15, 0.05,
             get_mat('b_findent', (70, 74, 80), 0.9), coll, verts=10)
        return

    # ---- L3 / L4: two stories ----
    z1 = 0.11
    hw, hd = 0.22, 0.15
    box('xq1_floor', 0, 0, z1, z1 + 0.045, 0.48, 0.32, mm['plat'], coll)
    z_w1 = z1 + 0.045 + 0.42
    box('xq1_walls', 0, 0, z1 + 0.045, z_w1, 0.44, 0.30, m['wall'], coll)
    _xq_columns(coll, 'xq1', 0.44, 0.30, z1 + 0.045, z_w1, col)
    fy = -0.15 - 0.045
    _xq_win(coll, 'xq1w0', 0.14, fy, z1 + 0.045 + 0.23, 0.12, 0.25,
            door_mat, mm['pane_d'], 'F')
    _xq_win(coll, 'xq1w1', -0.13, fy, z1 + 0.045 + 0.23, 0.12, 0.25,
            door_mat, mm['pane_d'], 'F')
    _xq_win(coll, 'xq1ws', -0.265, 0, z1 + 0.045 + 0.23, 0.14, 0.25,
            door_mat, mm['pane_d'], 'S')
    _xq_dougong(coll, 'xq1d', 0.44, 0.30, z_w1, mm['doug'], mm['gtrim'])
    _xq_railing(coll, 'xq1r', 0.48, 0.32, z1 + 0.045, rail)

    # waist eave (skirt) — wide & sweeping
    z_skirt = z_w1 - 0.10
    _xq_roof2(coll, 'xqsk', 0.46, 0.32, z_skirt, z_skirt + 0.16, 0.27,
              up=0.15)

    # story 2 (rises from skirt)
    z2b = z_w1 + 0.02
    hw2, hd2 = 0.18, 0.12
    box('xq2_floor', 0, 0, z2b, z2b + 0.04, 0.40, 0.28, mm['plat'], coll)
    z_w2 = z2b + 0.04 + 0.36
    box('xq2_walls', 0, 0, z2b + 0.04, z_w2, 0.36, 0.24, m['wall'], coll)
    _xq_columns(coll, 'xq2', 0.36, 0.24, z2b + 0.04, z_w2, col)
    fy2 = -0.12 - 0.045
    pane_up = mm['pane_g'] if L == 4 else mm['pane_d']
    _xq_win(coll, 'xq2w0', -0.09, fy2, z2b + 0.04 + 0.20, 0.11, 0.22,
            door_mat, pane_up, 'F')
    _xq_win(coll, 'xq2w1', 0.09, fy2, z2b + 0.04 + 0.20, 0.11, 0.22,
            door_mat, pane_up, 'F')
    _xq_win(coll, 'xq2ws', -0.225, 0, z2b + 0.04 + 0.20, 0.13, 0.22,
            door_mat, pane_up, 'S')
    _xq_dougong(coll, 'xq2d', 0.36, 0.24, z_w2, mm['doug'], mm['gtrim'])
    _xq_railing(coll, 'xq2r', 0.40, 0.28, z2b + 0.04, rail, over=0.05)

    # top roof: two-tier xieshan feel = flared skirt + steep upper w/ gables
    z_rt = z_w2 + 0.05
    _xq_roof2(coll, 'xqsk2', 0.38, 0.26, z_rt, z_rt + 0.13, 0.20, up=0.13)
    zr = _xq_roof2(coll, 'xqtop', 0.30, 0.20, z_rt + 0.10,
                   z_rt + 0.10 + 0.30, 0.16, up=0.14, gable_white=True)

    if gold_fin:
        for i, (rr, hh) in enumerate([(0.085, 0.03), (0.07, 0.028),
                                      (0.056, 0.026)]):
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=16, radius=rr, depth=hh,
                location=(0, 0, zr + 0.03 + i * 0.036 + hh / 2))
            dsc = bpy.context.active_object
            dsc.name = 'xq_gd%d' % i
            dsc.data.materials.append(mm['gold'])
            for c in list(dsc.users_collection):
                c.objects.unlink(dsc)
            coll.objects.link(dsc)
        ball('xq_gball', 0, 0, zr + 0.15, 0.05, mm['gold'], coll)
        cone('xq_gtip', 0, 0, zr + 0.19, zr + 0.36, 0.035, mm['gold'],
             coll, verts=12)
    else:
        cone('xq_fin', 0, 0, zr + 0.01, zr + 0.16, 0.05,
             get_mat('b_findent', (70, 74, 80), 0.9), coll, verts=10)
    return


LANDMARK_BUILDERS = {
    'dayanta': build_dayanta,
    'xiaoyanta': build_xiaoyanta,
    'daminggong': lambda L, c: build_palace(L, c, wide=True, tag='dm'),
    'xingqinggong': build_xingqing,
    'daxishi': lambda L, c: build_market(L, c, paifang=True, tag='xs'),
    'dongshi': lambda L, c: build_market(L, c, paifang=False, tag='ds'),
    'qujiangchi': lambda L, c: build_watertop(L, c, tag='qj'),
    'qinglongsi': lambda L, c: _temple_variant(L, c),
}


def _temple_variant(L, coll):
    """temple-style major for qinglongsi (reuses story/skirt like temple)."""
    m = M()
    if L == 1:
        story(0.44, 0.31, 0, 0.40, 0.17, 0.30, 0.09, m, coll, 'ql',
              pillars=True)
        steps('ql_step', 0, -0.155 - 0.06, 0.24, m, coll)
    elif L == 2:
        story(0.46, 0.32, 0, 0.44, 0.18, 0.32, 0.10, m, coll, 'ql',
              pillars=True, skirt=True)
        steps('ql_step', 0, -0.16 - 0.07, 0.26, m, coll)
    elif L == 3:
        story(0.46, 0.32, 0, 0.46, 0.18, 0.19, 0.09, m, coll, 'ql',
              pillars=True, skirt=True)
        hip_roof('ql_e2', 0.26, 0.18, 0.34, 0.46, 0.16, 0.07, m['roof_d'],
                 coll, ridge=m['gold'], finial=False, knob=False)
        steps('ql_step', 0, -0.16 - 0.06, 0.24, m, coll)
        pennant('ql_flag', 0.27, -0.13, 0.0, m, coll, h=0.75,
                banner_h=0.30)
    else:
        story(0.48, 0.33, 0, 0.52, 0.20, 0.22, 0.10, m, coll, 'ql',
              pillars=True, skirt=True)
        hip_roof('ql_e2', 0.27, 0.19, 0.36, 0.48, 0.17, 0.08, m['roof_d'],
                 coll, ridge=m['gold'], finial=False, knob=False)
        hip_roof('ql_e3', 0.17, 0.11, 0.50, 0.62, 0.10, 0.06, m['roof'],
                 coll, ridge=m['gold'], ridge_r=0.3, finial=False,
                 knob=False)
        steps('ql_step', 0, -0.17 - 0.06, 0.26, m, coll)
        pennant('ql_flL', -0.27, -0.13, 0.0, m, coll, h=0.78,
                banner_h=0.31)
        pennant('ql_flR', 0.27, -0.13, 0.0, m, coll, h=0.78,
                banner_h=0.31)
    return


def _offset_tag(coll, tag, dx=0.0, dy=0.0, dz=0.0):
    for o in coll.objects:
        if o.name.startswith(tag):
            o.location.x += dx
            o.location.y += dy
            o.location.z += dz


def build_landmark(lmid, level, coll):
    clear_coll(coll)
    LANDMARK_BUILDERS[lmid](level, coll)


def build_corner_kind(kind, coll):
    clear_coll(coll)
    build_corner(kind, coll)


def build_prop_kind(kind, coll):
    clear_coll(coll)
    build_prop(kind, coll)
