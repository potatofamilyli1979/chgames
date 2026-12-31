# -*- coding: utf-8 -*-
"""Shared detailed modelling helpers for Chang'an corner landmarks and
scenic high props, built on top of the v3 building kit.

Everything here is deliberately independent from the generic building
builders.  Render conventions are those of ``buildings_v3``: final
192x224 frame, anchor (96, 206), rendered at 4x (768x896).
"""
import math
import random

import bpy
from mathutils import Vector

import buildings_v3 as v3
import landmarks_v3 as lm
from buildings_v3 import (
    box, boxb, cyl, sphere, cone, mesh_obj, prism_xz, prism_xy,
    plaque, banner, pennant, gable_roof, xieshan_roof, hip_roof,
    pyramid_roof, lattice_window_front, front_door, steps, column,
    balustrade, balustrade_y, Capture, mats,
)


# ---------------------------------------------------------------------------
# extra palette entries
# ---------------------------------------------------------------------------

def palette():
    """The shared palette, extended with prop-specific tints."""
    m = mats()
    # slightly lighter foliage for the stand-alone trees so they read at 1x
    m['leaf'] = v3._mat('v3_leaf', (68, 98, 60), 0.95)
    m['leaf2'] = v3._mat('v3_leaf2', (88, 120, 72), 0.95)
    m['leaf4'] = v3._mat('v3_leaf4', (112, 136, 76), 0.95)
    if 'leaf3' not in m:
        m.update({
            # foliage variants
            'leaf3': v3._mat('v3_leaf3', (54, 80, 54), 0.95),
            'leaf_hi': v3._mat('v3_leaf_hi', (148, 166, 100), 0.95),
            'bark': v3._mat('v3_bark', (74, 56, 40), 0.94),
            'bark_hi': v3._mat('v3_bark_hi', (112, 87, 60), 0.94),
            'moss': v3._mat('v3_moss', (82, 98, 56), 0.95),
            # shore plants
            'reed': v3._mat('v3_reed', (146, 160, 96), 0.94),
            'reed2': v3._mat('v3_reed2', (113, 137, 80), 0.94),
            'cane': v3._mat('v3_cane', (162, 166, 104), 0.94),
            'plume': v3._mat('v3_plume', (196, 182, 146), 0.95),
            'cattail': v3._mat('v3_cattail', (94, 68, 42), 0.95),
            # festival reds and silks
            'lantern': v3._mat('v3_lantern', (174, 50, 38), 0.72),
            'lantern2': v3._mat('v3_lantern2', (203, 82, 54), 0.72),
            'lantern_hi': v3._mat('v3_lantern_hi', (213, 112, 72), 0.72),
            'curtain': v3._mat('v3_curtain', (150, 57, 43), 0.93),
            'silk': v3._mat('v3_silk', (182, 142, 76), 0.72, 0.1),
            # animals and tack
            'horse': v3._mat('v3_horse', (132, 88, 56), 0.9),
            'horse2': v3._mat('v3_horse2', (106, 70, 44), 0.9),
            'horse_cream': v3._mat('v3_horse_cream', (224, 212, 188), 0.9),
            'mane': v3._mat('v3_mane', (48, 38, 30), 0.92),
            'saddle': v3._mat('v3_saddle', (122, 52, 40), 0.88),
            'blanket': v3._mat('v3_blanket', (56, 78, 92), 0.93),
            'leather': v3._mat('v3_leather', (88, 58, 38), 0.9),
            # metal and dry goods
            'iron': v3._mat('v3_iron', (47, 49, 54), 0.62, 0.2),
            'iron_hi': v3._mat('v3_iron_hi', (90, 94, 102), 0.58, 0.25),
            'straw': v3._mat('v3_straw', (196, 172, 108), 0.94),
            'burlap': v3._mat('v3_burlap', (154, 130, 90), 0.95),
            'smoke': v3._mat('v3_smoke', (212, 210, 203), 0.98),
            # cold grey brick for the jail
            'brick_grey': v3._mat('v3_brick_grey', (143, 139, 129), 0.94),
            'brick_grey_dark': v3._mat('v3_brick_grey_dark', (112, 108, 100), 0.94),
            'brick_grey_light': v3._mat('v3_brick_grey_light', (169, 163, 151), 0.94),
            'brick_cold': v3._mat('v3_brick_cold', (86, 82, 76), 0.94),
            'brick_cold_dark': v3._mat('v3_brick_cold_dark', (64, 62, 58), 0.94),
        })
    return m


# ---------------------------------------------------------------------------
# low level primitives
# ---------------------------------------------------------------------------

def limb(name, p0, p1, r0, r1, mat, coll, verts=8):
    """Tapered tube between two arbitrary points (branches, legs, ropes)."""
    a = Vector(p0)
    b = Vector(p1)
    d = b - a
    length = d.length
    if length < 1e-6:
        return None
    bpy.ops.mesh.primitive_cone_add(
        vertices=verts, radius1=r0, radius2=max(r1, 0.0006),
        depth=length, location=(a + b) * 0.5)
    o = bpy.context.active_object
    o.name = name
    o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    o.data.materials.append(mat)
    v3._relink(o, coll)
    return o


def ellipsoid(name, x, y, z, rx, ry, rz, mat, coll, seg=16, rot=(0.0, 0.0, 0.0)):
    o = sphere(name, x, y, z, 1.0, mat, coll, seg=seg)
    o.scale = (rx, ry, rz)
    o.rotation_euler = rot
    return o


def disc(name, x, y, z0, z1, r, mat, coll, verts=16):
    return cyl(name, x, y, z0, z1, r, mat, coll, verts=verts)


def tube_x(name, x0, x1, y, z, r, mat, coll, verts=12):
    """Horizontal cylinder along X (chest lids, logs, rollers)."""
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=verts, radius=r, depth=x1 - x0,
        location=((x0 + x1) * 0.5, y, z), rotation=(0.0, math.pi * 0.5, 0.0))
    o = bpy.context.active_object
    o.name = name
    o.data.materials.append(mat)
    v3._relink(o, coll)
    return o


def tube_y(name, x, y0, y1, z, r, mat, coll, verts=12):
    """Horizontal cylinder along Y (wheels, axles)."""
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=verts, radius=r, depth=y1 - y0,
        location=(x, (y0 + y1) * 0.5, z), rotation=(math.pi * 0.5, 0.0, 0.0))
    o = bpy.context.active_object
    o.name = name
    o.data.materials.append(mat)
    v3._relink(o, coll)
    return o


# ---------------------------------------------------------------------------
# stone platform for corners
# ---------------------------------------------------------------------------

def stone_platform(tag, m, coll, px, y0, y1, z=0.045, base_mat=None,
                   top_mat=None, cap_mat=None, step_w=0.16, steps_on=True,
                   step_mat=None, joints=True, border=True, step_cx=0.0):
    """Tiered stone platform, fully inside the safe bottom margin."""
    base_mat = base_mat or m['stone_dark']
    top_mat = top_mat or m['platform']
    cap_mat = cap_mat or m['stone']
    boxb(tag + '_pl0', -px, px, y0 - 0.020, y1 + 0.020, 0.0, 0.018,
         base_mat, coll)
    boxb(tag + '_pl1', -px + 0.006, px - 0.006, y0 - 0.014, y1 + 0.014,
         0.018, z - 0.010, top_mat, coll)
    boxb(tag + '_plcap', -px + 0.004, px - 0.004, y0 - 0.016, y1 + 0.016,
         z - 0.010, z, cap_mat, coll)
    if border:
        # a dark inlaid border just inside the cap edge
        boxb(tag + '_bdF', -px + 0.020, px - 0.020, y0 - 0.004, y0 + 0.016,
             z - 0.004, z + 0.0005, base_mat, coll)
        for sx in (-1, 1):
            xa, xb = sx * (px - 0.016), sx * (px - 0.004)
            boxb(tag + '_bdS%d' % sx, min(xa, xb), max(xa, xb),
                 y0 + 0.016, y1 - 0.010, z - 0.004, z + 0.0005, base_mat, coll)
    if joints:
        for i in range(1, 4):
            yy = y0 + (y1 - y0) * i / 4.0
            boxb(tag + '_jt%d' % i, -px + 0.030, px - 0.030, yy - 0.004,
                 yy + 0.004, z - 0.002, z + 0.0005, m['platform_dark'], coll)
    if steps_on:
        steps(tag + '_steps', step_cx, y0 - 0.022, step_w, m, coll,
              z_top=z, count=2, rise=z / 2.6, depth=0.042)

    return z


def brick_wall(tag, m, coll, x0, x1, y0, y1, z0, z1, mat=None,
               base_mat=None, cap_mat=None, course=0.05, cap=True,
               tile_cap=True, merlons=0, pilasters=True):
    """Free standing brick wall with stone courses, brick pilasters and a
    tiled coping (when ``tile_cap`` is true the ridge runs along X)."""
    mat = mat or m['brick']
    base_mat = base_mat or m['brick_dark']
    cap_mat = cap_mat or m['brick_dark']
    boxb(tag + '_body', x0, x1, y0, y1, z0, z1, mat, coll)
    boxb(tag + '_base', x0 - 0.008, x1 + 0.008, y0 - 0.008, y1 + 0.008,
         z0, z0 + 0.020, base_mat, coll)
    # masonry courses
    zz = z0 + course
    k = 0
    while zz < z1 - 0.015:
        boxb(tag + '_crs%d' % k, x0 - 0.002, x1 + 0.002, y0 - 0.002,
             y1 + 0.002, zz - 0.002, zz + 0.002, base_mat, coll)
        zz += course
        k += 1
    if pilasters:
        n = max(2, int(round((x1 - x0) / 0.085)))
        for i in range(n + 1):
            px = x0 + (x1 - x0) * i / n
            boxb(tag + '_pil%d' % i, px - 0.008, px + 0.008, y0 - 0.006,
                 y0 + 0.002, z0 + 0.018, z1 - 0.020, m['brick_light'], coll)
    boxb(tag + '_capb', x0 - 0.008, x1 + 0.008, y0 - 0.008, y1 + 0.008,
         z1 - 0.006, z1 + 0.012, cap_mat, coll)
    if merlons:
        for i in range(merlons):
            mx = x0 + 0.05 + (x1 - x0 - 0.10) * i / max(1, merlons - 1)
            boxb(tag + '_mer%d' % i, mx - 0.045, mx + 0.045, y0, y1,
                 z1 + 0.012, z1 + 0.070, mat, coll)
    if cap:
        if tile_cap:
            hwx = (x1 - x0) * 0.5
            hdy = (y1 - y0) * 0.5
            c = Capture(coll)
            gable_roof(tag + '_tile', hwx, hdy, hwx + 0.014, hdy + 0.030,
                       z1 + 0.010, z1 + 0.048, 0.004, 1.35, m, coll,
                       chiwei_scale=0.35, rib_count=max(5, int(round((x1 - x0) / 0.055))))
            c.transform(dx=(x0 + x1) * 0.5, dy=(y0 + y1) * 0.5)
        else:
            boxb(tag + '_cap2', x0 - 0.010, x1 + 0.010, y0 - 0.010,
                 y1 + 0.010, z1 + 0.010, z1 + 0.024, m['stone'], coll)
    return z1


# ---------------------------------------------------------------------------
# festival lanterns, pennant strings
# ---------------------------------------------------------------------------

def lantern(tag, m, coll, x, y, z_hang, r=0.043, tassel=0.055, mat=None,
            drop=0.045):
    mat = mat or m['lantern']
    limb(tag + '_cord', (x, y, z_hang), (x, y, z_hang - drop), 0.0035,
         0.0035, m['wood'], coll, verts=6)
    top = z_hang - drop
    cz = top - r * 0.85
    ellipsoid(tag + '_ball', x, y, cz, r * 0.92, r * 0.92, r, mat, coll,
              seg=16)
    # warm glow band
    ellipsoid(tag + '_glow', x, y, cz, r * 0.94, r * 0.94, r * 0.40,
              m['lantern_hi'], coll, seg=14)
    cyl(tag + '_capT', x, y, top - 0.012, top + 0.004, r * 0.42, m['gold'],
        coll, verts=12)
    cyl(tag + '_capB', x, y, cz - r - 0.010, cz - r + 0.006, r * 0.36,
        m['gold'], coll, verts=12)
    limb(tag + '_tass', (x, y, cz - r - 0.006),
         (x, y, cz - r - tassel - 0.006), 0.010, 0.004, m['gold'], coll,
         verts=8)
    return cz


def pennant_string(tag, m, coll, x0, x1, y, z0, z1, sag=0.08, flags=8,
                   colors=None, flag_w=0.045, flag_h=0.06):
    """A sagging rope between two points with small triangular flags."""
    colors = colors or [m['cloth_red'], m['cloth_blue'], m['cloth'],
                        m['leaf4'], m['silk']]
    steps_n = 8
    pts = []
    for i in range(steps_n + 1):
        t = i / steps_n
        x = x0 + (x1 - x0) * t
        z = z0 + (z1 - z0) * t - sag * math.sin(math.pi * t)
        pts.append((x, y, z))
    for i in range(steps_n):
        limb('%s_rope%d' % (tag, i), pts[i], pts[i + 1], 0.0028, 0.0028,
             m['wood'], coll, verts=5)
    for f in range(flags):
        t = (f + 0.5) / flags
        x = x0 + (x1 - x0) * t
        z = z0 + (z1 - z0) * t - sag * math.sin(math.pi * t)
        w = flag_w * 0.5
        h = flag_h
        verts = [(x - w, y, z), (x + w, y, z), (x, y, z - h)]
        fv = verts + [(x - w, y + 0.003, z), (x + w, y + 0.003, z),
                      (x, y + 0.003, z - h)]
        faces = [(0, 1, 2), (3, 5, 4), (0, 3, 4, 1), (1, 4, 5, 2),
                 (2, 5, 3, 0)]
        mesh_obj('%s_fl%d' % (tag, f), fv, faces,
                 colors[f % len(colors)], coll, upward=True)


def banner_with_trim(tag, m, coll, x, y, z0, height=0.60, width=0.085,
                     cloth=None, trim=None, hh=0.24):
    """Tall pole banner with a gold head and hem."""
    cloth = cloth or m['cloth_red']
    trim = trim or m['gold']
    cyl(tag + '_pole', x, y, z0, z0 + height, 0.013, m['wood'], coll,
        verts=10)
    # finial
    ellipsoid(tag + '_fin', x, y, z0 + height + 0.020, 0.022, 0.022,
              0.028, m['gold'], coll, seg=12)
    # vertical hanging banner
    boxb(tag + '_cloth', x + 0.006, x + 0.006 + width, y - 0.008,
         y + 0.008, z0 + height - hh - 0.03, z0 + height - 0.03, cloth, coll)
    boxb(tag + '_trimT', x + 0.004, x + 0.006 + width + 0.004, y - 0.011,
         y + 0.011, z0 + height - 0.045, z0 + height - 0.03, trim, coll)
    boxb(tag + '_trimB', x + 0.004, x + 0.006 + width + 0.004, y - 0.011,
         y + 0.011, z0 + height - hh - 0.045, z0 + height - hh - 0.03,
         trim, coll)
    # hanging tassel
    limb(tag + '_tass', (x + width * 0.55, y, z0 + height - hh - 0.045),
         (x + width * 0.55, y, z0 + height - hh - 0.100), 0.010, 0.004,
         m['gold'], coll, verts=6)
    return z0 + height


def hanging_cloth(tag, m, coll, x0, x1, y, z_top, height=0.11,
                  cloth=None, stripes=5, stripe_mat=None):
    """Valance / short curtain with alternating stripes."""
    cloth = cloth or m['cloth_red']
    stripe_mat = stripe_mat or m['cloth']
    for i in range(int(stripes)):
        xa = x0 + (x1 - x0) * i / stripes
        xb = x0 + (x1 - x0) * (i + 1) / stripes
        boxb('%s_c%d' % (tag, i), xa, xb, y - 0.010, y + 0.010,
             z_top - height, z_top, cloth if i % 2 == 0 else stripe_mat,
             coll)
    box('%s_rod' % tag, (x0 + x1) * 0.5, y, z_top - 0.006, z_top + 0.006,
        (x1 - x0) + 0.04, 0.016, m['wood'], coll)


# ---------------------------------------------------------------------------
# animals and goods
# ---------------------------------------------------------------------------

def horse(tag, m, coll, x, y, z=0.0, rz=0.0, scale=1.0, coat=None,
          pack=False, saddle=True):
    """A small but anatomically readable Tang horse, facing local -X."""
    coat = coat or m['horse']
    cap = Capture(coll)

    # body masses
    ellipsoid(tag + '_body', 0.0, 0.0, 0.160, 0.105, 0.043, 0.055, coat,
              coll)
    ellipsoid(tag + '_chest', -0.085, 0.0, 0.168, 0.050, 0.041, 0.056, coat,
              coll)
    ellipsoid(tag + '_rump', 0.086, 0.0, 0.158, 0.056, 0.043, 0.052, coat,
              coll)
    # neck and head
    limb(tag + '_neck', (-0.100, 0.0, 0.205), (-0.148, 0.0, 0.262), 0.043,
         0.030, coat, coll, verts=12)
    ellipsoid(tag + '_head', -0.178, 0.0, 0.278, 0.052, 0.026, 0.031, coat,
              coll, rot=(0.0, -0.62, 0.0))
    ellipsoid(tag + '_muzzle', -0.218, 0.0, 0.258, 0.026, 0.020, 0.019,
              coat, coll)
    ellipsoid(tag + '_blaze', -0.204, 0.0, 0.280, 0.014, 0.010, 0.021,
              m['horse_cream'], coll)
    for sy in (-1, 1):
        ellipsoid('%s_eye%d' % (tag, sy), -0.190, sy * 0.023, 0.286,
                  0.007, 0.005, 0.007, m['mane'], coll, seg=8)
    for sy in (-1, 1):
        limb(tag + '_ear%d' % sy, (-0.150, sy * 0.013, 0.302),
             (-0.140, sy * 0.018, 0.340), 0.010, 0.002, coat, coll, verts=6)
    # mane ridge and forelock
    for i in range(6):
        t = i / 5.0
        bx = -0.095 - 0.050 * t
        bz = 0.232 + 0.064 * t
        ellipsoid('%s_mane%d' % (tag, i), bx, 0.0, bz, 0.012, 0.010,
                  0.022, m['mane'], coll, seg=10)
    ellipsoid(tag + '_forelock', -0.166, 0.0, 0.300, 0.020, 0.010, 0.014,
              m['mane'], coll, seg=10)
    # legs: upper and lower segments with hooves
    for k, (lx, front) in enumerate(((-0.070, 1), (-0.070, 1),
                                     (0.074, 0), (0.074, 0))):
        sy = -1 if k % 2 == 0 else 1
        knee_z = 0.070
        ellipsoid('%s_sh%d' % (tag, k), lx, sy * 0.028, 0.145, 0.030,
                  0.024, 0.050, coat, coll)
        limb('%s_lu%d' % (tag, k), (lx, sy * 0.030, 0.140),
             (lx + (0.006 if front else -0.008), sy * 0.030, knee_z),
             0.022, 0.015, coat, coll, verts=8)
        limb('%s_ll%d' % (tag, k),
             (lx + (0.006 if front else -0.008), sy * 0.030, knee_z),
             (lx, sy * 0.030, 0.020), 0.015, 0.011, coat, coll, verts=8)
        ellipsoid('%s_hoof%d' % (tag, k), lx, sy * 0.030, 0.012, 0.019,
                  0.016, 0.013, m['mane'], coll, seg=10)
    # tail: a main fall and three long strands
    limb(tag + '_tail0', (0.128, 0.0, 0.190), (0.158, 0.0, 0.100), 0.012,
         0.006, m['mane'], coll, verts=8)
    for i, dx in enumerate((-0.008, 0.0, 0.008)):
        limb('%s_tail%d' % (tag, i + 1), (0.156, dx * 0.5, 0.115),
             (0.166 + dx, dx, 0.020), 0.008, 0.0025, m['mane'], coll,
             verts=6)
    if saddle:
        ellipsoid(tag + '_blanket', 0.0, 0.0, 0.214, 0.063, 0.050, 0.013,
                  m['blanket'], coll)
        ellipsoid(tag + '_saddle', 0.0, 0.0, 0.238, 0.046, 0.034, 0.020,
                  m['saddle'], coll)
        box(tag + '_cantle', 0.040, 0.0, 0.238, 0.270, 0.022, 0.055,
            m['saddle'], coll)
        box(tag + '_pommel', -0.036, 0.0, 0.238, 0.258, 0.022, 0.050,
            m['saddle'], coll)
        for sy in (-1, 1):
            limb(tag + '_stir%d' % sy, (0.0, sy * 0.045, 0.220),
                 (0.0, sy * 0.052, 0.150), 0.006, 0.006, m['leather'], coll,
                 verts=6)
            ellipsoid(tag + '_stirup%d' % sy, 0.0, sy * 0.053, 0.147, 0.014,
                      0.010, 0.010, m['gold'], coll, seg=8)
    # bridle and reins
    boxb(tag + '_bridle', -0.198, -0.186, -0.020, 0.020, 0.274, 0.286,
         m['leather'], coll)
    for sy in (-1, 1):
        limb(tag + '_rein%d' % sy, (-0.190, sy * 0.016, 0.283),
             (-0.035, sy * 0.042, 0.240), 0.004, 0.004, m['leather'], coll,
             verts=5)
    if pack:
        for sy in (-1, 1):
            ellipsoid(tag + '_pack%d' % sy, 0.020, sy * 0.064, 0.210, 0.050,
                      0.028, 0.042, m['burlap'], coll)
            limb(tag + '_packrope%d' % sy, (0.020, sy * 0.086, 0.210),
                 (0.020, sy * 0.030, 0.252), 0.005, 0.005, m['straw'], coll,
                 verts=5)
        ellipsoid(tag + '_packroll', 0.020, 0.0, 0.262, 0.066, 0.030, 0.024,
                  m['cloth'], coll)

    cap.transform(dx=x, dy=y, rz=rz, scale=scale)


def cart(tag, m, coll, x, y, rz=0.0, scale=1.0, cargo=True):
    """Two-wheeled wooden cart with shafts, facing local -X."""
    cap = Capture(coll)
    # wheels
    for sy in (-1, 1):
        wy = sy * 0.108
        tube_y('%s_tire%d' % (tag, sy), 0.0, wy - 0.016, wy + 0.016, 0.090,
               0.090, m['wood'], coll, verts=20)
        tube_y('%s_rim%d' % (tag, sy), 0.0, wy - 0.020, wy + 0.020, 0.090,
               0.024, m['iron'], coll, verts=16)
        tube_y('%s_hub%d' % (tag, sy), 0.0, wy - 0.030, wy + 0.030, 0.090,
               0.032, m['wood_light'], coll, verts=12)
        for i in range(6):
            a = math.pi * i / 6.0
            limb('%s_sp%d%d' % (tag, sy, i),
                 (math.cos(a) * 0.086, wy, 0.090 + math.sin(a) * 0.086),
                 (-math.cos(a) * 0.086, wy, 0.090 - math.sin(a) * 0.086),
                 0.008, 0.008, m['wood'], coll, verts=6)
    # bed and side boards
    boxb(tag + '_bed', -0.150, 0.150, -0.078, 0.078, 0.140, 0.166,
         m['wood'], coll)
    for sy in (-1, 1):
        boxb(tag + '_side%d' % sy, -0.148, 0.148, sy * 0.070, sy * 0.082,
             0.164, 0.222, m['wood_light'], coll)
        boxb(tag + '_rail%d' % sy, -0.150, 0.150, sy * 0.074, sy * 0.078,
             0.218, 0.232, m['wood'], coll)
    boxb(tag + '_tail', 0.142, 0.154, -0.080, 0.080, 0.164, 0.230,
         m['wood_light'], coll)
    boxb(tag + '_front', -0.154, -0.142, -0.080, 0.080, 0.164, 0.214,
         m['wood_light'], coll)
    # shafts
    for sy in (-1, 1):
        limb(tag + '_shaft%d' % sy, (-0.146, sy * 0.048, 0.164),
             (-0.330, sy * 0.040, 0.205), 0.012, 0.008, m['wood'], coll,
             verts=6)
    # axle
    tube_y(tag + '_axle', 0.0, -0.125, 0.125, 0.092, 0.014, m['wood'], coll,
           verts=10)
    if cargo:
        # sacks and a barrel in the bed
        ellipsoid(tag + '_sack1', -0.055, 0.020, 0.196, 0.060, 0.045,
                  0.038, m['burlap'], coll)
        ellipsoid(tag + '_sack2', 0.040, -0.016, 0.196, 0.062, 0.045,
                  0.036, m['burlap'], coll)
        ellipsoid(tag + '_sack3', 0.030, 0.030, 0.230, 0.055, 0.040,
                  0.030, m['straw'], coll)
        barrel(tag + '_cargo', m, coll, 0.100, -0.010, 0.166, r=0.040,
               h=0.075)
        limb(tag + '_tie', (-0.055, 0.020, 0.230), (0.040, -0.016, 0.228),
             0.005, 0.005, m['straw'], coll, verts=5)

    cap.transform(dx=x, dy=y, rz=rz, scale=scale)


def barrel(tag, m, coll, x, y, z=0.0, r=0.042, h=0.10, mat=None):
    mat = mat or m['wood']
    cyl(tag + '_lo', x, y, z, z + h * 0.30, r * 0.86, mat, coll, verts=14)
    cyl(tag + '_mid', x, y, z + h * 0.30, z + h * 0.70, r, mat, coll,
        verts=14)
    cyl(tag + '_hi', x, y, z + h * 0.70, z + h, r * 0.86, mat, coll,
        verts=14)
    for k, t in enumerate((0.16, 0.50, 0.84)):
        cyl('%s_hoop%d' % (tag, k), x, y, z + h * t - 0.005,
            z + h * t + 0.005, r * 0.97, m['iron'], coll, verts=14)
    cyl(tag + '_top', x, y, z + h - 0.004, z + h + 0.002, r * 0.74,
        m['wood_light'], coll, verts=14)


def crate(tag, m, coll, x, y, z=0.0, s=0.08, rz=0.0):
    box(tag, x, y, z, z + s, s, s, m['wood_light'], coll)
    for sy in (-1, 1):
        for sx in (-1, 1):
            box('%s_p%d%d' % (tag, sx, sy), x + sx * s * 0.40,
                y + sy * s * 0.51, z + 0.005, z + s - 0.005, s * 0.16,
                0.006, m['wood'], coll)
    for zz in (z + s * 0.24, z + s * 0.76):
        box('%s_band%d' % (tag, int(zz * 1000)), x, y - s * 0.52, zz - 0.006,
            zz + 0.006, s * 0.98, 0.008, m['wood'], coll)
    box(tag + '_lid', x, y, z + s - 0.006, z + s + 0.008, s * 1.04,
        s * 1.04, m['wood'], coll)


def sack(tag, m, coll, x, y, z=0.0, r=0.055, h=0.11, mat=None, rz=0.0):
    mat = mat or m['burlap']
    ellipsoid(tag + '_body', x, y, z + h * 0.50, r, r * 0.78, h * 0.50,
              mat, coll)
    limb(tag + '_neck', (x, y, z + h * 0.90), (x + 0.006, y, z + h * 1.12),
         0.018, 0.008, mat, coll, verts=7)
    cyl(tag + '_tie', x, y, z + h * 0.99, z + h * 1.03, 0.015, m['straw'],
        coll, verts=8)


def strongbox(tag, m, coll, x, y, z=0.0, rz=0.0, scale=1.0):
    """Iron-bound official strongbox with an arched lid and brass lock."""
    cap = Capture(coll)
    boxb(tag + '_skid', -0.085, 0.085, -0.050, 0.050, 0.0, 0.018,
         m['iron'], coll)
    boxb(tag + '_box', -0.072, 0.072, -0.044, 0.044, 0.018, 0.083,
         m['wood'], coll)
    tube_x(tag + '_lid', -0.076, 0.076, 0.0, 0.088, 0.048, m['wood_light'],
           coll, verts=16)
    for i, bx in enumerate((-0.050, 0.0, 0.050)):
        boxb('%s_band%d' % (tag, i), bx - 0.007, bx + 0.007, -0.048, 0.048,
             0.014, 0.098, m['iron'], coll)
        # rivets on the front face
        for j, rz_ in enumerate((0.035, 0.062, 0.088)):
            ellipsoid('%s_riv%d%d' % (tag, i, j), bx, -0.050, rz_, 0.006,
                      0.003, 0.006, m['iron_hi'], coll, seg=8)
    boxb(tag + '_lock', -0.016, 0.016, -0.054, -0.046, 0.052, 0.080,
         m['gold'], coll)
    ellipsoid(tag + '_key', 0.0, -0.056, 0.062, 0.005, 0.002, 0.006,
              m['iron'], coll, seg=8)
    # corner straps and carrying rings
    for sx in (-1, 1):
        for sy in (-1, 1):
            boxb('%s_cs%d%d' % (tag, sx, sy), sx * 0.070 - 0.006,
                 sx * 0.070 + 0.006, sy * 0.045 - 0.006,
                 sy * 0.045 + 0.006, 0.018, 0.086, m['iron'], coll)
        ellipsoid('%s_ring%d' % (tag, sx), sx * 0.082, 0.0, 0.058, 0.012,
                  0.010, 0.014, m['iron'], coll, seg=10)
    cap.transform(dx=x, dy=y, rz=rz, scale=scale)


def balance_scale(tag, m, coll, x, y, z=0.0, scale=1.0):
    """Two-pan brass balance for the tax office."""
    s = scale
    box(tag + '_base', x, y, z, z + 0.014 * s, 0.060 * s, 0.044 * s,
        m['bronze'], coll)
    limb(tag + '_post', (x, y, z + 0.012 * s), (x, y, z + 0.105 * s),
         0.008 * s, 0.006 * s, m['gold'], coll, verts=8)
    tube_x(tag + '_beam', x - 0.070 * s, x + 0.070 * s, y, z + 0.100 * s,
           0.006 * s, m['gold'], coll, verts=8)
    ellipsoid(tag + '_knob', x, y, z + 0.112 * s, 0.014 * s, 0.014 * s,
              0.016 * s, m['gold'], coll, seg=10)
    for sx in (-1, 1):
        px = x + sx * 0.064 * s
        for dy in (-0.018, 0.018):
            limb('%s_chain%d%d' % (tag, sx, int(dy * 1000)),
                 (px, y + dy * 0.3, z + 0.100 * s),
                 (px, y + dy * s, z + 0.045 * s), 0.0025 * s, 0.0025 * s,
                 m['iron'], coll, verts=5)
        cyl('%s_pan%d' % (tag, sx), px, y, z + 0.040 * s,
            z + 0.046 * s, 0.028 * s, m['gold'], coll, verts=14)
        cyl('%s_panin%d' % (tag, sx), px, y, z + 0.046 * s,
            z + 0.048 * s, 0.023 * s, m['bronze'], coll, verts=14)


def abacus_table(tag, m, coll, x, y, z=0.0, rz=0.0, scale=1.0, ledger=True,
                 abacus=True, seal=True):
    """Tax counter table with abacus, ledger, brush and seal box."""
    cap = Capture(coll)
    # table with four legs and an apron
    boxb(tag + '_top', -0.160, 0.160, -0.070, 0.070, 0.128, 0.150,
         m['wood'], coll)
    boxb(tag + '_apronF', -0.150, 0.150, -0.073, -0.058, 0.108, 0.130,
         m['wood_light'], coll)
    for sx in (-1, 1):
        for sy in (-1, 1):
            boxb('%s_leg%d%d' % (tag, sx, sy), sx * 0.140 - 0.012,
                 sx * 0.140 + 0.012, sy * 0.052 - 0.012, sy * 0.052 + 0.012,
                 0.0, 0.130, m['wood'], coll)
    box(tag + '_foot', 0.0, 0.0, 0.0, 0.016, 0.300, 0.040, m['wood'], coll)
    if abacus:
        # abacus with frame, rods and beads
        boxb(tag + '_ab', -0.115, -0.035, -0.030, 0.030, 0.150, 0.160,
             m['wood'], coll)
        for i in range(5):
            ry = -0.021 + 0.0105 * i
            boxb('%s_rod%d' % (tag, i), -0.110, -0.040, ry - 0.0015,
                 ry + 0.0015, 0.158, 0.161, m['gold'], coll)
            for j in range(7):
                bx = -0.106 + 0.0105 * j
                if j == 3:
                    continue
                ellipsoid('%s_bead%d%d' % (tag, i, j), bx, ry, 0.166,
                          0.0042, 0.0042, 0.0042,
                          m['wood_light'] if j % 2 else m['iron'], coll,
                          seg=8)
        boxb(tag + '_abbar', -0.113, -0.037, 0.000, 0.003, 0.160, 0.168,
             m['wood_light'], coll)
    if ledger:
        # open ledger, ink stone and brush rest
        boxb(tag + '_bookL', -0.020, 0.040, -0.034, 0.030, 0.150, 0.157,
             m['wall'], coll)
        boxb(tag + '_bookR', 0.040, 0.100, -0.034, 0.030, 0.150, 0.157,
             m['wall'], coll)
        boxb(tag + '_bookSp', 0.034, 0.046, -0.038, 0.034, 0.149, 0.159,
             m['leather'], coll)
        for i in range(4):
            boxb('%s_line%d' % (tag, i), -0.010, 0.090, -0.030 + 0.014 * i,
                 -0.025 + 0.014 * i, 0.157, 0.159, m['wood'], coll)
        boxb(tag + '_ink', 0.070, 0.098, -0.062, -0.042, 0.150, 0.159,
             m['black'], coll)
        limb(tag + '_brush', (0.010, 0.055, 0.160), (0.090, 0.050, 0.160),
             0.004, 0.002, m['wood_light'], coll, verts=6)
        ellipsoid(tag + '_brushtip', 0.094, 0.050, 0.160, 0.012, 0.007,
                  0.006, m['mane'], coll, seg=8)
    if seal:
        boxb(tag + '_seal', 0.104, 0.128, 0.038, 0.060, 0.150, 0.170,
             m['saddle'], coll)
        ellipsoid(tag + '_sealball', 0.116, 0.049, 0.174, 0.012, 0.012,
                  0.008, m['gold'], coll, seg=8)
    cap.transform(dx=x, dy=y, rz=rz, scale=scale)


def rail_fence(tag, m, coll, x0, x1, y, z=0.0, h=0.12, posts=5, rails=2,
               mat=None, post_w=0.022, rail_t=0.012):
    mat = mat or m['wood']
    for i in range(posts):
        px = x0 + (x1 - x0) * i / max(1, posts - 1)
        box('%s_post%d' % (tag, i), px, y, z, z + h, post_w, post_w, mat,
            coll)
    for k in range(rails):
        zz = z + h * (0.35 + 0.4 * k)
        box('%s_rail%d' % (tag, k), (x0 + x1) * 0.5, y, zz, zz + rail_t,
            abs(x1 - x0) + 0.02, rail_t, mat, coll)


# ---------------------------------------------------------------------------
# rocks, grass, plants
# ---------------------------------------------------------------------------

def rock(name, m, coll, x, y, z0, rx, ry, h, seed=0, mat=None, n=9,
         lean=(0.0, 0.0), twist=0.35, taper=0.95, smooth=False):
    """Weathered garden rock: jittered rings, broad base, craggy crown."""
    mat = mat or m['stone']
    rng = random.Random(seed)
    rings = ((0.00, 1.00), (0.30, 0.98), (0.58, 0.84), (0.82, 0.58),
             (0.95, 0.28))
    verts = []
    faces = []
    for k, (t, rf) in enumerate(rings):
        zz = z0 + h * t
        cx = x + lean[0] * t
        cy = y + lean[1] * t
        off = rng.uniform(-0.25, 0.25) if k else 0.0
        for i in range(n):
            a = 2.0 * math.pi * i / n + twist * t + off
            jag = 1.0 + rng.uniform(-0.16, 0.16) * (1.0 if k else 0.35)
            if k == 0:
                jag = 1.0
            verts.append((cx + math.cos(a) * rx * rf * jag,
                          cy + math.sin(a) * ry * rf * jag,
                          zz + (rng.uniform(-0.008, 0.008) if k == 0 else 0.0)))
    # crown
    crown = len(verts)
    verts.append((x + lean[0], y + lean[1], z0 + h))
    for k in range(len(rings) - 1):
        for i in range(n):
            a = k * n + i
            b = k * n + (i + 1) % n
            c = (k + 1) * n + (i + 1) % n
            d = (k + 1) * n + i
            faces.append((a, d, c, b))
    top = (len(rings) - 1) * n
    for i in range(n):
        faces.append((top + i, crown, top + (i + 1) % n))
    # closed underside
    faces.append(tuple(reversed(range(n))))
    o = mesh_obj(name, verts, faces, mat, coll, upward=True)
    if smooth:
        for p in o.data.polygons:
            p.use_smooth = True
    return o


def grass_tuft(tag, m, coll, x, y, z=0.0, h=0.07, spread=0.045, blades=7,
               seed=0, mats_list=None):
    rng = random.Random(seed)
    mats_list = mats_list or [m['leaf'], m['leaf2'], m['leaf4']]
    for i in range(blades):
        a = 2.0 * math.pi * i / blades + rng.uniform(-0.4, 0.4)
        r = spread * rng.uniform(0.35, 1.0)
        bx = x + math.cos(a) * r
        by = y + math.sin(a) * r
        hh = h * rng.uniform(0.65, 1.15)
        # blades arch outwards then straighten
        limb('%s_b%d' % (tag, i), (x + math.cos(a) * r * 0.25,
                                   y + math.sin(a) * r * 0.25, z),
             (bx + math.cos(a) * hh * 0.32, by + math.sin(a) * hh * 0.32,
              z + hh), 0.007, 0.0012,
             mats_list[i % len(mats_list)], coll, verts=5)


def moss_patch(tag, m, coll, x, y, z, rx, ry, rz=0.012, seed=0):
    rng = random.Random(seed)
    ellipsoid(tag, x, y, z, rx, ry, rz, m['moss'], coll, seg=12,
              rot=(0.0, 0.0, rng.uniform(0, 1)))
    for i in range(3):
        a = rng.uniform(0, 6.28)
        rr = rng.uniform(0.4, 0.9)
        ellipsoid('%s_b%d' % (tag, i), x + math.cos(a) * rx * rr * 0.7,
                  y + math.sin(a) * ry * rr * 0.7, z + 0.004,
                  rx * 0.35, ry * 0.35, rz * 0.8,
                  m['leaf'] if i % 2 else m['leaf3'], coll, seg=10)


def lily_pads(tag, m, coll, x, y, z, count=4, spread=0.08, flowers=1,
              seed=0):
    rng = random.Random(seed)
    for i in range(count):
        a = 2.0 * math.pi * i / count + rng.uniform(-0.4, 0.4)
        r = spread * rng.uniform(0.35, 1.0)
        px = x + math.cos(a) * r
        py = y + math.sin(a) * r
        cyl('%s_pad%d' % (tag, i), px, py, z, z + 0.005,
            0.022 * rng.uniform(0.7, 1.15), m['leaf'], coll, verts=12)
        if i < flowers:
            for k in range(4):
                b = 2.0 * math.pi * k / 4.0
                ellipsoid('%s_fl%d%d' % (tag, i, k),
                          px + math.cos(b) * 0.008, py + math.sin(b) * 0.008,
                          z + 0.012, 0.007, 0.005, 0.012, m['pink'], coll,
                          seg=8, rot=(0.0, 0.4 * (k % 2), b))
            ellipsoid('%s_flc%d' % (tag, i), px, py, z + 0.016, 0.007, 0.007,
                      0.009, m['gold'], coll, seg=8)


def statue_lion(tag, m, coll, x, y, z=0.0, scale=1.0, rz=0.0, mat=None):
    """Tiny stone guardian lion used at bridge or gate ends."""
    mat = mat or m['stone']
    cap = Capture(coll)
    boxb(tag + '_ped', -0.048, 0.048, -0.042, 0.042, 0.0, 0.032, mat, coll)
    boxb(tag + '_ped2', -0.040, 0.040, -0.034, 0.034, 0.032, 0.044, mat, coll)
    ellipsoid(tag + '_chest', 0.0, 0.0, 0.075, 0.038, 0.034, 0.048, mat, coll)
    ellipsoid(tag + '_haunch', 0.030, 0.0, 0.062, 0.035, 0.034, 0.038, mat,
              coll)
    ellipsoid(tag + '_head', -0.025, 0.0, 0.120, 0.034, 0.032, 0.034, mat,
              coll)
    ellipsoid(tag + '_mane', 0.006, 0.0, 0.108, 0.036, 0.034, 0.030, mat,
              coll)
    ellipsoid(tag + '_muzzle', -0.050, 0.0, 0.110, 0.018, 0.018, 0.018, mat,
              coll)
    for sy in (-1, 1):
        ellipsoid('%s_ear%d' % (tag, sy), -0.022, sy * 0.020, 0.147, 0.009,
                  0.007, 0.012, mat, coll, seg=8)
        ellipsoid('%s_paw%d' % (tag, sy), -0.046, sy * 0.026, 0.036, 0.014,
                  0.013, 0.012, mat, coll, seg=8)
    # ball under one paw
    ellipsoid(tag + '_ball', -0.050, 0.0, 0.030, 0.018, 0.018, 0.014, mat,
              coll, seg=10)
    cap.transform(dx=x, dy=y, rz=rz, scale=scale)


def notice_board(tag, m, coll, x, y, z=0.0, w=0.16, h=0.11, rz=0.0,
                 roof=True, post_h=0.22):
    """Wooden notice board on two posts (official notices, festival lists)."""
    for sx in (-1, 1):
        box('%s_post%d' % (tag, sx), x + sx * (w * 0.42), y, z, z + post_h,
            0.020, 0.020, m['wood'], coll)
    boxb(tag + '_back', x - w * 0.55, x + w * 0.55, y - 0.010, y + 0.010,
         z + post_h - h - 0.02, z + post_h, m['wood'], coll)
    boxb(tag + '_paper', x - w * 0.46, x + w * 0.46, y - 0.016, y - 0.010,
         z + post_h - h - 0.008, z + post_h - 0.016, m['wall'], coll)
    # a few ink lines and a red seal
    for i in range(3):
        boxb('%s_line%d' % (tag, i), x - w * 0.40, x + w * 0.40,
             y - 0.018, y - 0.016, z + post_h - h + 0.010 + 0.022 * i,
             z + post_h - h + 0.016 + 0.022 * i, m['wood'], coll)
    boxb(tag + '_seal', x + w * 0.26, x + w * 0.36, y - 0.019, y - 0.017,
         z + post_h - h - 0.002, z + post_h - h + 0.024, m['saddle'], coll)
    if roof:
        cap = Capture(coll)
        gable_roof(tag + '_roof', w * 0.62, 0.030, w * 0.70, 0.060,
                   post_h + z + 0.010, post_h + z + 0.045, 0.004, 1.35, m,
                   coll, chiwei_scale=0.30, rib_count=5)
        cap.transform(dx=x, dy=y)
    return z + post_h


def open_cage(tag, m, coll, x, y, z=0.0, w=0.14, d=0.10, h=0.16,
              bars=4, rz=0.0, mat=None, base=True):
    """Small iron-barred cage / grille panel for the jail exterior."""
    mat = mat or m['iron']
    cap = Capture(coll)
    if base:
        boxb(tag + '_base', -w * 0.5 - 0.012, w * 0.5 + 0.012,
             -d * 0.5 - 0.012, d * 0.5 + 0.012, 0.0, 0.018, m['stone_dark'],
             coll)
    for sx in (-1, 1):
        for sy in (-1, 1):
            boxb('%s_post%d%d' % (tag, sx, sy), sx * w * 0.5 - 0.007,
                 sx * w * 0.5 + 0.007, sy * d * 0.5 - 0.007,
                 sy * d * 0.5 + 0.007, 0.018, h, mat, coll)
    for i in range(bars):
        bx = -w * 0.5 + w * (i + 0.5) / bars
        boxb('%s_bar%d' % (tag, i), bx - 0.006, bx + 0.006, -d * 0.5,
             -d * 0.5 + 0.010, 0.018, h, mat, coll)
    for i in range(2):
        zz = 0.018 + (h - 0.018) * (0.45 + 0.35 * i)
        boxb('%s_hb%d' % (tag, i), -w * 0.5, w * 0.5, -d * 0.5 - 0.004,
             -d * 0.5 + 0.004, zz - 0.005, zz + 0.005, mat, coll)
    boxb(tag + '_top', -w * 0.5 - 0.008, w * 0.5 + 0.008, -d * 0.5 - 0.008,
         d * 0.5 + 0.008, h, h + 0.012, mat, coll)
    cap.transform(dx=x, dy=y, rz=rz)


def iron_bar_window(tag, m, coll, x, y, z0, z1, width, bars=5, mat=None,
                    dark=None):
    """A barred window: dark recess, stone sill and vertical iron bars."""
    mat = mat or m['iron']
    dark = dark or m['black']
    boxb(tag + '_dark', x - width * 0.5, x + width * 0.5, y - 0.004,
         y + 0.010, z0, z1, dark, coll)
    for i in range(bars):
        bx = x - width * 0.5 + width * (i + 0.5) / bars
        cyl('%s_bar%d' % (tag, i), bx, y - 0.012, z0 - 0.006, z1 + 0.006,
            0.008, mat, coll, verts=8)
    for k, zz in enumerate((z0 + (z1 - z0) * 0.30, z0 + (z1 - z0) * 0.72)):
        boxb('%s_hb%d' % (tag, k), x - width * 0.5, x + width * 0.5,
             y - 0.018, y - 0.008, zz - 0.006, zz + 0.006, mat, coll)
    boxb(tag + '_sill', x - width * 0.5 - 0.012, x + width * 0.5 + 0.012,
         y - 0.020, y + 0.006, z0 - 0.018, z0, m['stone_dark'], coll)


def chain(tag, m, coll, pts, r=0.008, links=8, mat=None, link_len=0.018):
    """Short chain represented as beads/links along an arc."""
    mat = mat or m['iron']
    for i in range(links):
        t = i / max(1, links - 1)
        # interpolate through polyline by parameter
        ft = t * (len(pts) - 1)
        k = min(int(ft), len(pts) - 2)
        u = ft - k
        x = pts[k][0] + (pts[k + 1][0] - pts[k][0]) * u
        y = pts[k][1] + (pts[k + 1][1] - pts[k][1]) * u
        z = pts[k][2] + (pts[k + 1][2] - pts[k][2]) * u
        ellipsoid('%s_l%d' % (tag, i), x, y, z, link_len * 0.5, r,
                  link_len * 0.62, mat, coll, seg=8,
                  rot=(0.0, 0.7 if i % 2 else 0.0, 0.0))


def hay_bale(tag, m, coll, x, y, z=0.0, w=0.16, d=0.11, h=0.09, rz=0.0,
             mat=None, ties=3):
    """Rectangular tied straw bale, optionally rotated."""
    mat = mat or m['straw']
    cap = Capture(coll)
    boxb(tag + '_bale', -w * 0.5, w * 0.5, -d * 0.5, d * 0.5, 0.0, h,
         mat, coll)
    # loose straw fringe
    for i in range(6):
        bx = -w * 0.5 + w * (i + 0.5) / 6
        boxb('%s_st%d' % (tag, i), bx - 0.008, bx + 0.008, -d * 0.5 - 0.010,
             -d * 0.5, 0.004, h * 0.9, m['cane'], coll)
    for i in range(ties):
        bx = -w * 0.5 + w * (i + 0.5) / ties
        boxb('%s_tie%d' % (tag, i), bx - 0.006, bx + 0.006, -d * 0.5 - 0.004,
             d * 0.5 + 0.004, 0.0, h + 0.004, m['wood_light'], coll)
    cap.transform(dx=x, dy=y, rz=rz)


def trough(tag, m, coll, x, y, z=0.0, w=0.18, d=0.08, h=0.06, rz=0.0,
           water=True):
    cap = Capture(coll)
    boxb(tag + '_bot', -w * 0.5, w * 0.5, -d * 0.5, d * 0.5, 0.0, 0.016,
         m['wood'], coll)
    for sy in (-1, 1):
        boxb('%s_side%d' % (tag, sy), -w * 0.5, w * 0.5,
             sy * d * 0.5 - 0.010, sy * d * 0.5 + 0.010, 0.016, h,
             m['wood_light'], coll)
    for sx in (-1, 1):
        boxb('%s_end%d' % (tag, sx), sx * w * 0.5 - 0.010,
             sx * w * 0.5 + 0.010, -d * 0.5, d * 0.5, 0.016, h,
             m['wood_light'], coll)
    if water:
        boxb(tag + '_water', -w * 0.5 + 0.012, w * 0.5 - 0.012,
             -d * 0.5 + 0.012, d * 0.5 - 0.012, h - 0.014, h - 0.006,
             m['water'], coll)
    for sx in (-1, 1):
        boxb('%s_foot%d' % (tag, sx), sx * w * 0.30 - 0.012,
             sx * w * 0.30 + 0.012, -d * 0.45, d * 0.45, 0.0, 0.004,
             m['wood'], coll)
    cap.transform(dx=x, dy=y, rz=rz)


def stack_sacks(tag, m, coll, x, y, z=0.0, rows=2, cols=2, r=0.050):
    """Pile of grain sacks, slightly irregular."""
    for row in range(rows):
        for col in range(cols):
            px = x + (col - (cols - 1) * 0.5) * r * 1.7
            py = y + (row % 2) * r * 0.25
            zz = z + row * r * 0.55
            ellipsoid('%s_s%d%d' % (tag, row, col), px, py, zz + r * 0.40,
                      r, r * 0.78, r * 0.52,
                      m['burlap'] if (row + col) % 2 else m['straw'], coll)
            # tie at both ends
            for sx in (-1, 1):
                ellipsoid('%s_t%d%d%d' % (tag, row, col, sx),
                          px + sx * r * 0.92, py, zz + r * 0.42, r * 0.16,
                          r * 0.30, r * 0.28, m['burlap'], coll, seg=8)
