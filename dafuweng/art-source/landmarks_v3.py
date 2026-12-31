# -*- coding: utf-8 -*-
"""Fine Tang-style landmark assets layered on buildings_v3.

All builders render into the 'bldg' collection with the same camera as the
houses. Frame 192x224, anchor (96,206), 4x render 768x896.
"""
import bpy
import math
from mathutils import Matrix

import buildings_v3 as v3
from buildings_v3 import (
    box, boxb, cyl, sphere, cone, mesh_obj, prism_yz, prism_xz, prism_xy,
    gable_roof, hip_roof, xieshan_roof, pyramid_roof, finial, story, plinth,
    balcony, column, steps, front_door, lattice_window_front,
    lattice_window_side, plaque, banner, pennant, dougong_row, balustrade,
    balustrade_y, sweep_bar, Capture, _bay_layout, _skirt_height,
    _visible_openings, _roof_z, _corner_lift, _chiwei,
)


def materials():
    return v3.mats()


# ---------------------------------------------------------------------------
# brick pagoda parts
# ---------------------------------------------------------------------------

def _arch_poly(w, h, n=6):
    """Closed polygon for an arched opening, sits on z=0, total height h."""
    r = w / 2.0
    spring = max(0.0, h - r)
    pts = [(-w / 2.0, 0.0), (w / 2.0, 0.0), (w / 2.0, spring)]
    for k in range(1, n):
        a = math.pi * k / n
        pts.append((math.cos(a) * r, spring + math.sin(a) * r))
    pts.append((-w / 2.0, spring))
    return pts


def arch_front(name, x, y, z0, h, w, dark, coll, frame=None, frame_w=0.028,
               frame_mat=None):
    if frame_mat is not None:
        fp = _arch_poly(w + frame_w * 2.0, h + frame_w, 8)
        prism_xz(name + '_frame', y - 0.002, 0.014,
                 [(x + px, z0 - frame_w * 0.2 + pz) for px, pz in fp],
                 frame_mat, coll)
    poly = _arch_poly(w, h, 8)
    return prism_xz(name, y - 0.008, 0.016, [(x + px, z0 + pz) for px, pz in poly],
                    dark, coll)


def arch_side(name, x, y, z0, h, w, dark, coll, frame_mat=None, frame_w=0.028):
    if frame_mat is not None:
        fp = _arch_poly(w + frame_w * 2.0, h + frame_w, 8)
        prism_yz(name + '_frame', x - 0.002, 0.014,
                 [(y + py, z0 - frame_w * 0.2 + pz) for py, pz in fp],
                 frame_mat, coll)
    poly = _arch_poly(w, h, 8)
    return prism_yz(name, x - 0.008, 0.016, [(y + py, z0 + pz) for py, pz in poly],
                    dark, coll)


def brick_body(name, b, z0, z1, m, coll, mat=None, cornice=None,
               pilasters=True, bands=True, bracket=True):
    mat = mat or m['brick']
    cornice = cornice or m['brick_dark']
    box(name + '_body', 0, 0, z0, z1, 2.0 * b, 2.0 * b, mat, coll)
    if bands:
        box(name + '_band0', 0, 0, z0, z0 + 0.020, 2.0 * b + 0.010, 2.0 * b + 0.010,
            cornice, coll)
        box(name + '_band1', 0, 0, z1 - 0.028, z1 - 0.008, 2.0 * b + 0.012,
            2.0 * b + 0.012, cornice, coll)
        # a mid course to read as ashlar brickwork
        zc = z0 + (z1 - z0) * 0.55
        box(name + '_bandm', 0, 0, zc, zc + 0.006, 2.0 * b + 0.006, 2.0 * b + 0.006,
            m['brick_dark'], coll)
    if pilasters:
        corner = 0.030
        for sx in (-1, 1):
            for sy in (-1, 1):
                box(name + '_pilC%d%d' % (sx, sy), sx * b, sy * b, z0 + 0.018,
                    z1 - 0.026, corner, corner, m['brick_light'], coll)
        for s in (-1, 1):
            box(name + '_pilF%d' % s, s * b * 0.52, -b - 0.003, z0 + 0.018,
                z1 - 0.026, 0.018, 0.010, m['brick_light'], coll)
            box(name + '_pilS%d' % s, -b - 0.003, s * b * 0.52, z0 + 0.018,
                z1 - 0.026, 0.010, 0.018, m['brick_light'], coll)
    if bracket:
        # stepped brick corbel under the eave, plus little imitation brackets
        box(name + '_cor1', 0, 0, z1 - 0.020, z1 + 0.004, 2.0 * b + 0.035,
            2.0 * b + 0.035, cornice, coll)
        box(name + '_cor2', 0, 0, z1 + 0.004, z1 + 0.020, 2.0 * b + 0.060,
            2.0 * b + 0.060, cornice, coll)


def brick_brackets(name, b, z, m, coll, count=3, mat=None):
    mat = mat or m['brick_light']
    span = 2.0 * b * 0.72
    for i in range(count):
        u = -span / 2.0 + span * i / max(1, count - 1)
        box(name + '_bf%d' % i, u, -b - 0.018, z, z + 0.022, 0.034, 0.028,
            mat, coll)
        box(name + '_bs%d' % i, -b - 0.018, u, z, z + 0.022, 0.028, 0.034,
            mat, coll)


def square_eave(name, b0, b1, z0, z1, lift, curve, m, coll,
                roof_mat=None, tile_mat=None, ridge_mat=None, ribs=True,
                rib_count=7, hip_ridges=True, fascia=True, nu=8, nt=8,
                rib_lift=0.007, beasts=False, bells=False, bell_size=0.018):
    """Square (truncated) eave roof: bottom half b0 at z0, top half b1 at z1."""
    roof_mat = roof_mat or m['roof']
    tile_mat = tile_mat or m['roof_rib']
    ridge_mat = ridge_mat or m['ridge']

    def X(t):
        return b0 + (b1 - b0) * t

    def Z(t, u):
        return z0 + (z1 - z0) * (t ** curve) + lift * (abs(u) ** 4) * ((1.0 - t) ** 2)

    for sy in (-1, 1):
        verts = []
        faces = []
        for j in range(nt + 1):
            t = j / float(nt)
            Xt = X(t)
            for i in range(nu + 1):
                u = -1.0 + 2.0 * i / nu
                verts.append((u * Xt, sy * Xt, Z(t, u)))
        for j in range(nt):
            for i in range(nu):
                a = j * (nu + 1) + i
                b = a + 1
                c = (j + 1) * (nu + 1) + i + 1
                d = (j + 1) * (nu + 1) + i
                if sy < 0:
                    faces.append((a, b, c, d))
                else:
                    faces.append((a, d, c, b))
        mesh_obj(name + '_front%s' % ('A' if sy < 0 else 'B'), verts, faces,
                 roof_mat, coll, upward=True)
    for sx in (-1, 1):
        verts = []
        faces = []
        for j in range(nt + 1):
            t = j / float(nt)
            Xt = X(t)
            for i in range(nu + 1):
                u = -1.0 + 2.0 * i / nu
                verts.append((sx * Xt, u * Xt, Z(t, u)))
        for j in range(nt):
            for i in range(nu):
                a = j * (nu + 1) + i
                b = a + 1
                c = (j + 1) * (nu + 1) + i + 1
                d = (j + 1) * (nu + 1) + i
                if sx > 0:
                    faces.append((a, b, c, d))
                else:
                    faces.append((a, d, c, b))
        mesh_obj(name + '_side%s' % ('A' if sx < 0 else 'B'), verts, faces,
                 roof_mat, coll, upward=True)

    if ribs:
        fracs = [-0.84 + 1.68 * i / (rib_count - 1) for i in range(rib_count)]
        for sy in (-1, 1):
            for k, cf in enumerate(fracs):
                verts = []
                faces = []
                for j in range(nt + 1):
                    t = j / float(nt)
                    Xt = X(t)
                    h = max(0.003, 0.011 / max(2.0 * Xt, 0.05)) * 0.5
                    for side in (-1, 1):
                        u = cf + side * h
                        verts.append((u * Xt, sy * Xt, Z(t, u) + rib_lift))
                for j in range(nt):
                    a = j * 2
                    faces.append((a, a + 1, a + 3, a + 2))
                mesh_obj(name + '_ribF%s%d' % ('A' if sy < 0 else 'B', k), verts,
                         faces, tile_mat, coll, upward=True)
        for sx in (-1, 1):
            for k, cf in enumerate(fracs):
                verts = []
                faces = []
                for j in range(nt + 1):
                    t = j / float(nt)
                    Xt = X(t)
                    h = max(0.003, 0.011 / max(2.0 * Xt, 0.05)) * 0.5
                    for side in (-1, 1):
                        u = cf + side * h
                        verts.append((sx * Xt, u * Xt, Z(t, u) + rib_lift))
                for j in range(nt):
                    a = j * 2
                    faces.append((a, a + 1, a + 3, a + 2))
                mesh_obj(name + '_ribS%s%d' % ('A' if sx < 0 else 'B', k), verts,
                         faces, tile_mat, coll, upward=True)

    if hip_ridges:
        for sx in (-1, 1):
            for sy in (-1, 1):
                pts = []
                for k in range(9):
                    t = k / 8.0
                    Xt = X(t)
                    pts.append((sx * Xt, sy * Xt, Z(t, 1.0)))
                sweep_bar(name + '_hip%d%d' % (sx, sy), pts, 0.036, 0.024,
                          ridge_mat, coll)
                if beasts:
                    for k in range(2):
                        idx = int(len(pts) * (0.18 + 0.2 * k))
                        px, py, pz = pts[min(idx, len(pts) - 1)]
                        sphere(name + '_beast%d%d%d' % (sx, sy, k), px, py,
                               pz + 0.028, 0.014, ridge_mat, coll, seg=8)

    if fascia:
        for sy in (-1, 1):
            v3.curved_fascia(name + '_fF%s' % ('A' if sy < 0 else 'B'), b0,
                             sy * (b0 + 0.005), z0, lift, ridge_mat, coll)
        for sx in (-1, 1):
            v3.curved_fascia_y(name + '_fS%s' % ('A' if sx < 0 else 'B'), b0,
                               sx * (b0 + 0.005), z0, lift, ridge_mat, coll)

    if bells:
        for sx in (-1, 1):
            for sy in (-1, 1):
                px, py = sx * (b0 - 0.012), sy * (b0 - 0.012)
                cyl(name + '_bellc%d%d' % (sx, sy), px, py, z0 - 0.045, z0 - 0.012,
                    0.004, m['black'], coll, verts=6)
                sphere(name + '_bell%d%d' % (sx, sy), px, py, z0 - 0.055,
                       bell_size, m['bronze'], coll, seg=10)


def pagoda_spire(name, z, m, coll, scale=1.0, mat=None, base_mat=None):
    mat = mat or m['gold']
    base_mat = base_mat or m['brick_dark']
    s = scale
    box(name + '_b0', 0, 0, z, z + 0.020 * s, 0.130 * s, 0.130 * s, base_mat, coll)
    box(name + '_b1', 0, 0, z + 0.020 * s, z + 0.040 * s, 0.100 * s, 0.100 * s,
        mat, coll)
    cyl(name + '_d0', 0, 0, z + 0.040 * s, z + 0.058 * s, 0.050 * s, mat, coll, verts=14)
    for i in range(4):
        z0 = z + 0.058 * s + i * 0.022 * s
        cyl(name + '_ring%d' % i, 0, 0, z0, z0 + 0.012 * s,
            (0.044 - 0.007 * i) * s, mat, coll, verts=14)
    sphere(name + '_ball', 0, 0, z + 0.162 * s, 0.030 * s, mat, coll, seg=12)
    cone(name + '_tip', 0, 0, z + 0.185 * s, z + 0.290 * s, 0.020 * s, mat, coll,
         verts=10)
    return z + 0.290 * s


def brick_platform(m, coll, name, p, h, brick_mat=None, step_w=0.18,
                   steps_on=True):
    brick_mat = brick_mat or m['brick']
    boxb(name + '_p0', -p, p, -p, p, 0.0, 0.030, m['stone_dark'], coll)
    boxb(name + '_p1', -p + 0.010, p - 0.010, -p + 0.010, p - 0.010,
         0.030, h - 0.020, brick_mat, coll)
    boxb(name + '_p2', -p + 0.004, p - 0.004, -p + 0.004, p - 0.004,
         h - 0.022, h - 0.008, m['brick_dark'], coll)
    boxb(name + '_p3', -p, p, -p, p, h - 0.010, h, m['stone'], coll)
    # narrow front stair
    if steps_on:
        steps(name + '_steps', 0.0, -p - 0.004, step_w, m, coll, z_top=h,
              count=2, rise=h / 2.6, depth=0.045)


def _pagoda_core(coll, tag, b_list, body_h, eave_rise, eave_over, lift,
                 curve, top_over, top_rise, spire_scale, platform_p=0.212,
                 platform_h=0.090, brick_mat=None, cornice_mat=None,
                 open_every=1, door_w=0.085, niche_w=0.060, dense=False,
                 bell_stories=(), rib_count=7, top_ribs=9, eave_up=0.035,
                 top_up=0.028, steps_on=True):
    m = materials()
    brick_mat = brick_mat or m['brick']
    cornice_mat = cornice_mat or m['brick_dark']
    brick_platform(m, coll, tag, platform_p, platform_h, brick_mat=brick_mat,
                   steps_on=steps_on)
    z = platform_h
    n = len(b_list)
    for i in range(n):
        b = b_list[i]
        z_top = z + body_h
        brick_body('%s%d' % (tag, i), b, z, z_top, m, coll, mat=brick_mat,
                   cornice=cornice_mat)
        # arched opening on front and left faces
        if i % max(1, open_every) == 0:
            if i == 0:
                w = door_w * min(1.0, dscale(b))
                h = min(body_h * 0.74, 0.145)
            else:
                w = niche_w * min(1.0, dscale(b))
                h = min(body_h * 0.58, 0.105)
            h = max(0.030, h)
            zc = z + body_h * 0.18
            arch_front('%s%d_archF' % (tag, i), 0.0, -b, zc, h, w, m['window_dark'],
                       coll, frame_mat=cornice_mat)
            arch_side('%s%d_archS' % (tag, i), -b, 0.0, zc, h, w, m['window_dark'],
                      coll, frame_mat=cornice_mat)
        # small imitation brackets below the eave
        if i < n - 1 or True:
            brick_brackets('%s%d_br' % (tag, i), b, z_top + 0.018, m, coll,
                           count=max(2, int(round(b * 2.0 / 0.10))))
        if i < n - 1:
            bn = b_list[i + 1]
            z_e0 = z_top + eave_up
            box('%s%d_frieze' % (tag, i), 0, 0, z_top, z_e0, 2.0 * b + 0.048,
                2.0 * b + 0.048, cornice_mat, coll)
            brick_brackets('%s%d_frbr' % (tag, i), b + 0.010, z_e0 - 0.032, m, coll,
                           count=max(2, int(round(b * 2.0 / 0.10))))
            square_eave('%s%d_eave' % (tag, i), b + eave_over, bn, z_e0,
                        z_e0 + eave_rise, lift, curve, m, coll,
                        rib_count=rib_count, bells=(i in bell_stories))
            z = z_e0 + eave_rise
        else:
            z_e0 = z_top + top_up
            box('%s%d_tfrieze' % (tag, i), 0, 0, z_top, z_e0, 2.0 * b + 0.048,
                2.0 * b + 0.048, cornice_mat, coll)
            brick_brackets('%s%d_tbr' % (tag, i), b + 0.010, z_e0 - 0.032, m, coll,
                           count=max(2, int(round(b * 2.0 / 0.10))))
            square_eave('%s%d_top' % (tag, i), b + top_over, 0.0, z_e0,
                        z_e0 + top_rise, lift, curve, m, coll,
                        rib_count=top_ribs, bells=(i in bell_stories))
            z = z_e0 + top_rise
    z = pagoda_spire(tag + '_spire', z, m, coll, scale=spire_scale)
    return z


def dscale(b):
    return min(1.0, max(0.75, b / 0.20))


# ---------------------------------------------------------------------------
# 大雁塔 / 小雁塔
# ---------------------------------------------------------------------------

def build_dayanta(L, coll):
    m = materials()
    stories = {1: 3, 2: 5, 3: 6, 4: 7}[L]
    b0 = 0.195
    b_list = [b0 - 0.007 * i for i in range(stories)]
    _pagoda_core(coll, 'dy', b_list, body_h=0.150, eave_rise=0.050,
                 eave_over=0.120, lift=0.060, curve=1.0, top_over=0.130,
                 top_rise=0.100, spire_scale=0.75, platform_p=0.210,
                 platform_h=0.090, brick_mat=m['brick'], cornice_mat=m['brick_dark'],
                 open_every=1, door_w=0.095, niche_w=0.065,
                 bell_stories=(0, 2, 4), rib_count=7, top_ribs=9,
                 eave_up=0.035, top_up=0.028)


def build_xiaoyanta(L, coll):
    m = materials()
    stories = {1: 4, 2: 7, 3: 10, 4: 13}[L]
    b_list = []
    b = 0.205
    for i in range(stories):
        frac = (i + 0.5) / stories
        b_list.append(b)
        # curved taper: shrink faster in the middle (juan-sha silhouette)
        b -= 0.0060 + 0.0028 * math.sin(math.pi * frac)
    _pagoda_core(coll, 'xy', b_list, body_h=0.074, eave_rise=0.037,
                 eave_over=0.075, lift=0.038, curve=1.0, top_over=0.085,
                 top_rise=0.085, spire_scale=0.72, platform_p=0.212,
                 platform_h=0.070, brick_mat=m['brick_light'],
                 cornice_mat=m['brick_dark'], open_every=2, door_w=0.072,
                 niche_w=0.050, bell_stories=(), rib_count=5, top_ribs=7,
                 eave_up=0.016, top_up=0.020)


BUILDERS = {
    'dayanta': build_dayanta,
    'xiaoyanta': build_xiaoyanta,
}
# ---------------------------------------------------------------------------
# platforms, stairs, double-eave halls, flanking towers
# ---------------------------------------------------------------------------

def stairs_const(name, cx, y_top, width, m, coll, z_top, count, depth, rise,
                 mat=None):
    mat = mat or m['stone']
    for i in range(count):
        z1 = z_top - i * rise
        box(name + '_%d' % i, cx, y_top - i * depth * 0.55, 0.0, z1, width,
            depth, mat, coll)


def platform_rail(name, m, coll, a, b, z, gap=0.0, h=0.075, mat=None,
                  rail_mat=None):
    mat = mat or m['stone']
    rail_mat = rail_mat or m['stone']

    def seg(n, x0, x1, y):
        if x1 - x0 < 0.045:
            return
        balustrade(n, x0, x1, y, z, m, coll,
                   count=max(2, int(round((x1 - x0) / 0.075)) + 1), h=h, mat=mat,
                   rail_mat=rail_mat)

    if gap > 0.001:
        seg(name + '_fL', -a + 0.01, -gap / 2.0, -b + 0.01)
        seg(name + '_fR', gap / 2.0, a - 0.01, -b + 0.01)
    else:
        seg(name + '_f', -a + 0.01, a - 0.01, -b + 0.01)
    for sx in (-1, 1):
        balustrade_y(name + '_s%d' % sx, -b + 0.01, b - 0.01, sx * (a - 0.01), z,
                     m, coll, count=max(2, int(round(2.0 * b / 0.075)) + 1), h=h,
                     mat=mat, rail_mat=rail_mat)
    seg(name + '_b', -a + 0.01, a - 0.01, b - 0.01)


def grand_stairs(name, m, coll, y_top, z_top, wc=0.14, ws=0.0, gap=0.0,
                 count=3, depth=0.05, cheek_h=0.075, cheek_t=0.016,
                 lane_walls=True, mat=None, z_bottom=0.0):
    mat = mat or m['stone']
    rise = z_top / count
    run = (count - 1) * depth * 0.55 + depth * 0.5
    y_bot = y_top - run
    stairs_const(name + '_c', 0.0, y_top, wc, m, coll, z_top, count, depth, rise,
                 mat=mat)
    if ws > 0.001:
        for sx in (-1, 1):
            cx = sx * (wc / 2.0 + gap + ws / 2.0)
            stairs_const(name + '_s%d' % sx, cx, y_top, ws, m, coll, z_top, count,
                         depth, rise, mat=mat)
    if lane_walls:
        if ws > 0.001:
            xs = [-(wc / 2.0 + gap / 2.0), wc / 2.0 + gap / 2.0,
                  -(wc / 2.0 + gap + ws + cheek_t * 0.5),
                  wc / 2.0 + gap + ws + cheek_t * 0.5]
        else:
            xs = [-(wc / 2.0 + cheek_t * 0.5), wc / 2.0 + cheek_t * 0.5]
        for i, x in enumerate(xs):
            poly = [(y_top + 0.006, z_top + cheek_h), (y_top + 0.006, z_top - 0.02),
                    (y_bot, z_bottom + 0.01), (y_bot, z_bottom + cheek_h + 0.01)]
            prism_yz(name + '_wall%d' % i, x, cheek_t, poly, m['stone_dark'], coll)
    return y_bot


def palace_platform(m, coll, name, a, b, h, margin=0.015, rail=False,
                    rail_gap=0.0, rail_h=0.075, waist=True):
    boxb(name + '_base', -a - margin, a + margin, -b - margin, b + margin,
         0.0, 0.030, m['stone_dark'], coll)
    boxb(name + '_body', -a, a, -b, b, 0.030, h - 0.020, m['platform'], coll)
    if waist:
        boxb(name + '_waist', -a - 0.008, a + 0.008, -b - 0.008, b + 0.008,
             0.055, 0.075, m['stone'], coll)
        boxb(name + '_waist2', -a - 0.006, a + 0.006, -b - 0.006, b + 0.006,
             h - 0.090, h - 0.070, m['stone'], coll)
    boxb(name + '_cap', -a - 0.008, a + 0.008, -b - 0.008, b + 0.008,
         h - 0.022, h, m['stone'], coll)
    if h > 0.11:
        for i in range(1, 4):
            px = -a + 2.0 * a * i / 4.0
            box(name + '_pilF%d' % i, px, -b - 0.004, 0.085, h - 0.105, 0.020,
                0.008, m['stone_dark'], coll)
            py = -b + 2.0 * b * i / 4.0
            box(name + '_pilS%d' % i, -a - 0.004, py, 0.085, h - 0.105, 0.008,
                0.020, m['stone_dark'], coll)
    if rail:
        platform_rail(name + '_rail', m, coll, a + 0.002, b + 0.002, h,
                      gap=rail_gap, h=rail_h)


def double_eave_hall(coll, tag, m, z_floor, hw, hd, bays, lower_wall_h,
                     lower_over_x, lower_over_y, lower_rise, upper_hw, upper_hd,
                     upper_bays, upper_visible, upper_over_x, upper_over_y,
                     upper_rise, roof_mat=None, rib_mat=None, ridge_mat=None,
                     wall_mat=None, lower_beasts=False, upper_beasts=True,
                     plaque_on=False, upper_door=False, lower_door=True,
                     lower_door_w=None, upper_windows=True,
                     lower_col_r=0.0185, lower_dg_h=0.055, lower_dg_depth=0.060,
                     upper_col_r=0.0155, upper_dg_h=0.042,
                     upper_dg_depth=0.050, upper_kind='hip'):
    roof_mat = roof_mat or m['roof_green']
    rib_mat = rib_mat or m['roof_green_rib']
    ridge_mat = ridge_mat or m['gold']
    z_e1 = story(m, coll, tag + '_l', hw, hd, z_floor, z_floor, lower_wall_h,
                 bays=bays, door=lower_door, door_w=lower_door_w, windows=True,
                 side_windows=2, wall_mat=wall_mat, plaque_on=plaque_on,
                 col_r=lower_col_r, dg_h=lower_dg_h, dg_depth=lower_dg_depth)
    ed1 = hd + lower_over_y
    z_r1 = z_e1 + lower_rise
    hip_roof(tag + '_skirt', hw + lower_over_x, ed1, z_e1, z_r1, 0.016, 1.35, m,
             coll, rl=upper_hw * 0.92, ridge=False, chiwei=False,
             beasts=lower_beasts, roof_mat=roof_mat, tile_mat=rib_mat,
             ridge_mat=ridge_mat, rib_count=11, side_count=9)
    z_mid = _skirt_height(z_e1, lower_rise, ed1, 1.35, upper_hd)
    z_e2 = story(m, coll, tag + '_u', upper_hw, upper_hd, z_mid - 0.100, z_mid,
                 upper_visible + 0.100, bays=upper_bays, door=upper_door,
                 windows=upper_windows, side_windows=1, wall_mat=wall_mat,
                 col_r=upper_col_r, dg_h=upper_dg_h, dg_depth=upper_dg_depth,
                 win_ratio=0.54, plaque_on=False)
    z_r2 = z_e2 + upper_rise
    if upper_kind == 'xieshan':
        xieshan_roof(tag + '_top', upper_hw, upper_hd,
                     upper_hw + upper_over_x, upper_hd + upper_over_y, z_e2, z_r2,
                     0.014, 1.35, m, coll, t1=0.48, rg_ratio=0.60, chiwei=True,
                     beasts=upper_beasts, roof_mat=roof_mat, tile_mat=rib_mat,
                     ridge_mat=ridge_mat, rib_count=9, side_count=7)
    else:
        hip_roof(tag + '_top', upper_hw + upper_over_x, upper_hd + upper_over_y,
                 z_e2, z_r2, 0.014, 1.35, m, coll, ridge=True, chiwei=True,
                 beasts=upper_beasts, roof_mat=roof_mat, tile_mat=rib_mat,
                 ridge_mat=ridge_mat, rib_count=9, side_count=7)
    return z_r2, z_mid


def side_tower(coll, tag, m, x, y, ped_h, ped_half=0.052, tiers=1,
               roof_mat=None, rib_mat=None, ridge_mat=None, walls=True):
    roof_mat = roof_mat or m['roof_green']
    rib_mat = rib_mat or m['roof_green_rib']
    ridge_mat = ridge_mat or m['gold']
    # pedestal (que)
    boxb(tag + '_ped', x - ped_half, x + ped_half, y - ped_half, y + ped_half,
         0.0, ped_half * 0.30, m['stone_dark'], coll)
    boxb(tag + '_ped1', x - ped_half + 0.008, x + ped_half - 0.008,
         y - ped_half + 0.008, y + ped_half - 0.008, ped_half * 0.30, ped_h * 0.80,
         m['platform'], coll)
    boxb(tag + '_pedband', x - ped_half + 0.002, x + ped_half - 0.002,
         y - ped_half + 0.002, y + ped_half - 0.002, ped_h * 0.42, ped_h * 0.46,
         m['stone'], coll)
    boxb(tag + '_pedcap', x - ped_half - 0.008, x + ped_half + 0.008,
         y - ped_half - 0.008, y + ped_half + 0.008, ped_h * 0.80, ped_h * 0.88,
         m['stone'], coll)
    # arched gate in the pedestal on front and left
    arch_front(tag + '_parchF', x, y - ped_half, ped_h * 0.16, ped_h * 0.34,
               ped_half * 0.62, m['window_dark'], coll,
               frame_mat=m['stone_dark'])
    arch_side(tag + '_parchS', x - ped_half, y, ped_h * 0.16, ped_h * 0.34,
              ped_half * 0.62, m['window_dark'], coll,
              frame_mat=m['stone_dark'])
    z = ped_h * 0.88
    # one or two pavilion tiers (built at origin, then moved to x/y)
    hw = ped_half + 0.004
    hd = ped_half + 0.004
    cap = Capture(coll)
    for k in range(tiers):
        visible = 0.150 if k == 0 else 0.120
        wall_h = visible + 0.092
        z_e = story(m, coll, '%s_p%d' % (tag, k), hw, hd, z - 0.092, z, wall_h,
                    bays=1, door=False, windows=True, side_windows=1,
                    wall_mat=m['wall'], col_r=0.0145, dg_h=0.038,
                    dg_depth=0.044, win_ratio=0.52, bracket_pref=0.07)
        if k == tiers - 1:
            ew = hw + 0.082
            ed = hd + 0.082
            pyramid_roof('%s_p%d_roof' % (tag, k), ew, ed, z_e, z_e + 0.135, 0.018,
                         1.35, m, coll, finial_scale=0.60, roof_mat=roof_mat,
                         tile_mat=rib_mat, ridge_mat=ridge_mat, rib_count=7,
                         side_count=7)
            z = z_e + 0.135 + 0.60 * 0.29
        else:
            z_e2 = z_e
            hip_roof('%s_p%d_skirt' % (tag, k), hw + 0.085, hd + 0.085, z_e2,
                     z_e2 + 0.065, 0.016, 1.35, m, coll, rl=hw * 0.88,
                     ridge=False, chiwei=False, roof_mat=roof_mat,
                     tile_mat=rib_mat, ridge_mat=ridge_mat, rib_count=7,
                     side_count=7)
            z = z_e2 + 0.065 + 0.02
            hw -= 0.024
            hd -= 0.024
    cap.transform(dx=x, dy=y)
    return z


def build_daminggong(L, coll):
    m = materials()
    spec = {
        1: dict(a=0.275, b=0.090, ph=0.080, hw=0.200, hd=0.070, bays=5,
                wall=0.260, single=True, lox=0.140, loy=0.150, rise=0.220,
                u_hw=None, u_hd=None, u_vis=0.0, uox=0.0, uoy=0.0, urise=0.0,
                towers=False, tower_h=0.0, rail=False, triple=False, tiers=1),
        2: dict(a=0.285, b=0.092, ph=0.120, hw=0.210, hd=0.072, bays=5,
                wall=0.280, single=False, lox=0.150, loy=0.155, rise=0.100,
                u_hw=0.145, u_hd=0.048, u_vis=0.220, uox=0.130, uoy=0.130,
                urise=0.190, towers=False, tower_h=0.0, rail=True, triple=False, tiers=1),
        3: dict(a=0.295, b=0.094, ph=0.160, hw=0.220, hd=0.075, bays=7,
                wall=0.300, single=False, lox=0.150, loy=0.155, rise=0.100,
                u_hw=0.155, u_hd=0.052, u_vis=0.240, uox=0.135, uoy=0.135,
                urise=0.200, towers=True, tower_h=0.300, rail=True, triple=True, tiers=1),
        4: dict(a=0.305, b=0.094, ph=0.200, hw=0.225, hd=0.076, bays=7,
                wall=0.320, single=False, lox=0.155, loy=0.160, rise=0.100,
                u_hw=0.160, u_hd=0.054, u_vis=0.260, uox=0.140, uoy=0.138,
                urise=0.220, towers=True, tower_h=0.380, rail=True, triple=True, tiers=2),
    }[L]
    a, b, ph = spec['a'], spec['b'], spec['ph']
    # platform
    palace_platform(m, coll, 'dg', a, b, ph, margin=0.015, rail=False,
                    rail_gap=0.0)
    # stairs (front)
    if spec['triple']:
        wc, ws, gap, count = 0.120, 0.040, 0.016, max(3, int(round(ph / 0.045)))
        y_top = -b - 0.004
        y_bot = grand_stairs('dg_step', m, coll, y_top, ph, wc=wc, ws=ws, gap=gap,
                             count=count, depth=0.050, cheek_h=0.070,
                             cheek_t=0.016, lane_walls=True)
        rail_gap = wc + 2.0 * (gap + ws)
        platform_rail('dg_rail2', m, coll, a + 0.002, b + 0.002, ph,
                      gap=rail_gap, h=0.075)
    else:
        count = max(3, int(round(ph / 0.045)))
        wc = 0.150 if not spec['single'] else 0.130
        y_top = -b - 0.004
        grand_stairs('dg_step', m, coll, y_top, ph, wc=wc, ws=0.0, gap=0.0,
                     count=count, depth=0.050, cheek_h=0.070, cheek_t=0.016,
                     lane_walls=True)
        if spec['rail']:
            platform_rail('dg_rail2', m, coll, a + 0.002, b + 0.002, ph,
                          gap=wc, h=0.075)
    # hall
    if spec['single']:
        z_e = story(m, coll, 'dg_h', spec['hw'], spec['hd'], ph, ph, spec['wall'],
                    bays=spec['bays'], door=True, door_w=None, windows=True,
                    side_windows=2, plaque_on=True)
        hip_roof('dg_roof', spec['hw'] + spec['lox'], spec['hd'] + spec['loy'], z_e,
                 z_e + spec['rise'], 0.016, 1.35, m, coll, ridge=True, chiwei=True,
                 beasts=True, roof_mat=m['roof_green'], tile_mat=m['roof_green_rib'],
                 ridge_mat=m['gold'], rib_count=11, side_count=9)
    else:
        double_eave_hall(coll, 'dg_h', m, ph, spec['hw'], spec['hd'], spec['bays'],
                         spec['wall'], spec['lox'], spec['loy'], spec['rise'],
                         spec['u_hw'], spec['u_hd'], 3, spec['u_vis'],
                         spec['uox'], spec['uoy'], spec['urise'],
                         roof_mat=m['roof_green'], rib_mat=m['roof_green_rib'],
                         ridge_mat=m['gold'], wall_mat=m['wall'],
                         upper_beasts=True, plaque_on=True,
                         lower_door_w=None)
    # flanking towers
    if spec['towers']:
        for sx in (-1, 1):
            side_tower(coll, 'dg_t%d' % sx, m, sx * 0.360, 0.040, spec['tower_h'],
                       ped_half=0.052, tiers=spec['tiers'], roof_mat=m['roof_green'],
                       rib_mat=m['roof_green_rib'], ridge_mat=m['gold'])
    # banners on the platform front corners
    if L >= 3:
        for sx in (-1, 1):
            pennant('dg_flag%d' % sx, sx * (a - 0.045), -b + 0.070, ph, m, coll,
                    h=0.34, mat=m['cloth_red'])
    return


BUILDERS['daminggong'] = build_daminggong
# ---------------------------------------------------------------------------
# garden / market / temple helpers
# ---------------------------------------------------------------------------

def water_pool(name, m, coll, x0, x1, y0, y1, z0=0.0, z1=0.018, rim=0.018,
               lotus_n=6, rim_mat=None, water_mat=None):
    rim_mat = rim_mat or m['stone']
    water_mat = water_mat or m['water']
    boxb(name + '_w', x0 + rim, x1 - rim, y0 + rim, y1 - rim, z0, z1, water_mat,
         coll)
    boxb(name + '_rf', x0, x1, y0, y0 + rim, z0, z1 + 0.008, rim_mat, coll)
    boxb(name + '_rb', x0, x1, y1 - rim, y1, z0, z1 + 0.008, rim_mat, coll)
    boxb(name + '_rl', x0, x0 + rim, y0 + rim, y1 - rim, z0, z1 + 0.008, rim_mat,
         coll)
    boxb(name + '_rr', x1 - rim, x1, y0 + rim, y1 - rim, z0, z1 + 0.008, rim_mat,
         coll)
    # water streaks
    w = (x1 - x0) - 2 * rim
    d = (y1 - y0) - 2 * rim
    for i in range(3):
        u = (i + 1) / 4.0
        box(name + '_s%d' % i, x0 + rim + w * u, y0 + rim + d * (0.3 + 0.2 * i),
            z1 + 0.002, z1 + 0.004, w * 0.28, 0.012, m['water_light'], coll)
    # lotus pads and flowers
    for i in range(lotus_n):
        u = ((i * 37) % 100) / 100.0
        v = ((i * 61 + 17) % 100) / 100.0
        px = x0 + rim + w * (0.15 + 0.7 * u)
        py = y0 + rim + d * (0.15 + 0.7 * v)
        cyl(name + '_pad%d' % i, px, py, z1 + 0.001, z1 + 0.006, 0.017,
            m['leaf'], coll, verts=12)
        if i % 2 == 0:
            sphere(name + '_fl%d' % i, px, py, z1 + 0.014, 0.008, m['pink'], coll,
                   seg=8)


def tree(name, m, coll, x, y, z=0.0, h=0.42, kind='round', scale=1.0):
    s = scale
    cyl(name + '_trunk', x, y, z, z + h * 0.62, 0.016 * s, m['trunk'], coll,
        verts=10)
    if kind == 'willow':
        cz = z + h * 0.68
        for k, (dx, dy, r) in enumerate(((-0.028, 0.0, 0.05), (0.028, 0.01, 0.052),
                                         (0.0, 0.028, 0.048), (0.0, -0.028, 0.045))):
            o = sphere(name + '_cr%d' % k, x + dx * s, y + dy * s, cz + 0.02 * s,
                       r * s, m['leaf'] if k % 2 == 0 else m['leaf2'], coll, seg=12)
            o.scale = (1.0, 1.0, 0.62)
        for i in range(10):
            a = 2.0 * math.pi * i / 10.0
            px = x + math.cos(a) * 0.055 * s
            py = y + math.sin(a) * 0.055 * s
            cyl(name + '_str%d' % i, px, py, z + h * 0.28, z + h * 0.65,
                0.0045 * s, m['leaf2'], coll, verts=6)
        # drooping strands near the front
        for i in range(6):
            px = x - 0.045 * s + i * 0.018 * s
            py = y - 0.045 * s
            box(name + '_drop%d' % i, px, py, z + h * 0.24, z + h * 0.60, 0.006 * s,
                0.006 * s, m['leaf2'], coll)
    elif kind == 'pine':
        cz = z + h * 0.56
        for k in range(3):
            o = sphere(name + '_cr%d' % k, x, y, cz + k * 0.11 * s,
                       (0.062 - k * 0.012) * s, m['leaf'] if k % 2 == 0 else m['leaf2'],
                       coll, seg=12)
            o.scale = (1.0, 1.0, 0.42)
    elif kind == 'bamboo':
        for i in range(5):
            px = x + (i - 2) * 0.018 * s
            py = y + ((i * 7) % 5 - 2) * 0.010 * s
            cyl(name + '_b%d' % i, px, py, z, z + (0.30 + (i % 3) * 0.04) * s,
                0.006 * s, m['leaf2'], coll, verts=6)
            o = sphere(name + '_bl%d' % i, px, py, z + (0.30 + (i % 3) * 0.04) * s,
                       0.030 * s, m['leaf'], coll, seg=10)
            o.scale = (1.0, 1.0, 0.6)
    else:
        for k, (dx, dy, dz, r) in enumerate(((0.0, 0.0, 0.70, 0.060),
                                            (-0.035, 0.010, 0.62, 0.045),
                                            (0.032, -0.012, 0.60, 0.045),
                                            (0.0, 0.030, 0.56, 0.040))):
            o = sphere(name + '_cr%d' % k, x + dx * s, y + dy * s, z + h * dz,
                       r * s, m['leaf'] if k % 2 == 0 else m['leaf2'], coll, seg=12)
            o.scale = (1.0, 1.0, 0.75)


def bridge_segment(name, m, coll, x, y, length, width, z=0.02, angle=0.0,
                   mat=None, rail=True, rail_h=0.035):
    mat = mat or m['stone']
    cap = Capture(coll)
    boxb(name + '_deck', -length / 2.0, length / 2.0, -width / 2.0, width / 2.0,
         z, z + 0.018, mat, coll)
    if rail:
        for sy in (-1, 1):
            box(name + '_rail%d' % sy, 0.0, sy * (width / 2.0 - 0.010), z + 0.018,
                z + 0.018 + rail_h, length, 0.012, mat, coll)
            n = max(2, int(round(length / 0.045)) + 1)
            for i in range(n):
                px = -length / 2.0 + length * i / (n - 1)
                box(name + '_p%d%d' % (sy, i), px, sy * (width / 2.0 - 0.010),
                    z + 0.018, z + 0.018 + rail_h * 0.85, 0.016, 0.016, mat, coll)
    # stone pier under each end
    for sx in (-1, 1):
        box(name + '_pier%d' % sx, sx * (length / 2.0 - 0.018), 0.0, 0.0,
            z + 0.005, 0.030, width * 0.8, mat, coll)
    cap.transform(dx=x, dy=y, rz=angle)


def awning(name, m, coll, x0, x1, y_wall, depth, z_top, z_bottom,
           cloth_mats=None, poles=True, pole_bottom=None, strips=4,
           valance=True, sag=0.010, pole_mat=None):
    cloth_mats = cloth_mats or [m['cloth'], m['awning_blue']]
    pole_mat = pole_mat or m['wood']
    y_front = y_wall - depth
    for k in range(strips):
        xa = x0 + (x1 - x0) * k / strips
        xb = x0 + (x1 - x0) * (k + 1) / strips
        mat = cloth_mats[k % len(cloth_mats)]
        nu, nt = 2, 3
        verts = []
        faces = []
        for j in range(nt + 1):
            v = j / float(nt)
            yy = y_wall - depth * v
            zz = z_top + (z_bottom - z_top) * v - sag * math.sin(math.pi * v)
            for i in range(nu + 1):
                u = i / float(nu)
                xx = xa + (xb - xa) * u
                z2 = zz - sag * 0.5 * math.sin(math.pi * u)
                verts.append((xx, yy, z2))
        for j in range(nt):
            for i in range(nu):
                a = j * (nu + 1) + i
                faces.append((a, a + 1, a + nu + 2, a + nu + 1))
        mesh_obj(name + '_cloth%d' % k, verts, faces, mat, coll, upward=True)
        if valance:
            box(name + '_val%d' % k, (xa + xb) / 2.0, y_front - 0.004,
                z_bottom - 0.030, z_bottom + 0.002, (xb - xa) - 0.004, 0.012,
                mat, coll)
    if poles:
        pb = pole_bottom if pole_bottom is not None else (z_bottom - 0.28)
        for i, px in enumerate((x0 + 0.012, x1 - 0.012)):
            cyl(name + '_pole%d' % i, px, y_front + 0.006, pb, z_bottom,
                0.009, pole_mat, coll, verts=8)


def goods_cluster(name, m, coll, x, y, z, scale=1.0, seed=0):
    s = scale
    box(name + '_mat', x, y, z + 0.004, z + 0.009, 0.115 * s, 0.052 * s, m['cloth'],
        coll)
    for i in range(3):
        cx = x + (i - 1) * 0.034 * s
        cyl(name + '_jar%d' % i, cx, y + 0.004, z + 0.010, z + 0.045 * s,
            0.012 * s, m['bronze'], coll, verts=10)
        cyl(name + '_neck%d' % i, cx, y + 0.004, z + 0.045 * s, z + 0.056 * s,
            0.007 * s, m['wood'], coll, verts=8)
    for i in range(2):
        cx = x + (0.042 if i == 0 else -0.042) * s
        mat = (m['awning_blue'] if (i + seed) % 2 == 0 else m['cloth_red'])
        box(name + '_roll%d' % i, cx, y - 0.020 * s, z + 0.010, z + 0.036 * s,
            0.030 * s, 0.012 * s, mat, coll)
    o = sphere(name + '_sack', x + 0.028 * s, y - 0.025 * s, z + 0.020 * s,
               0.017 * s, m['cloth'], coll, seg=10)
    o.scale = (1.0, 1.0, 0.8)


def paifang(name, m, coll, x=0.0, y=0.0, height=0.30, width=0.34,
            roof_mat=None, rib_mat=None, ridge_mat=None, plaque_on=True,
            cloth_mat=None, z0=0.0):
    roof_mat = roof_mat or m['roof']
    rib_mat = rib_mat or m['roof_rib']
    ridge_mat = ridge_mat or m['ridge']
    cap = Capture(coll)
    cols = [-width / 2.0, -width / 6.0, width / 6.0, width / 2.0]
    for i, cx in enumerate(cols):
        column(name + '_c%d' % i, cx, 0.0, 0.0, height, m, coll, r=0.017)
    # beams
    for z, thick in ((height * 0.62, 0.045), (height * 0.86, 0.038)):
        box(name + '_beam%d' % int(z * 100), 0.0, 0.0, z, z + thick, width + 0.05,
            0.040, m['wood'], coll)
    # central plaque between beams
    if plaque_on:
        plaque(name + '_plq', 0.0, -0.028, height * 0.68, width * 0.30, height * 0.20,
               m, coll, lit=m['wall_warm'])
    # roofs
    zc = height + 0.028
    hip_roof(name + '_roofC', width * 0.28, 0.050, zc, zc + 0.070, 0.015, 1.35, m,
             coll, rl=width * 0.15, ridge=True, chiwei=False, ribs=True,
             rib_count=7, side_count=5, roof_mat=roof_mat, tile_mat=rib_mat,
             ridge_mat=ridge_mat)
    for sx in (-1, 1):
        cap2 = Capture(coll)
        hip_roof(name + '_roofS%d' % sx, width * 0.20, 0.040, zc - 0.050,
                 zc - 0.050 + 0.055, 0.013, 1.35, m, coll, rl=width * 0.10,
                 ridge=True, chiwei=False, ribs=True, rib_count=5, side_count=4,
                 roof_mat=roof_mat, tile_mat=rib_mat, ridge_mat=ridge_mat)
        cap2.transform(dx=sx * (width * 0.295), dy=0.0)
    if cloth_mat is not None:
        for sx in (-1, 1):
            banner(name + '_ban%d' % sx, sx * (width / 2.0 + 0.010), -0.015, 0.0,
                   height * 0.95, m, coll, mat=cloth_mat, w=0.055,
                   hh=height * 0.32)
    cap.transform(dx=x, dy=y, dz=z0)
    return


def open_frame(m, coll, tag, z_floor, hw, hd, col_h, bays_x=3, bays_y=2,
               rail=True, rail_h=0.06, rail_mat=None, post_mat=None,
               rail_gap=0.10, dg=True, dg_h=0.048, dg_depth=0.052, col_r=0.018,
               bay_shift=0.0, left_gap=0.0):
    post_mat = post_mat or m['pillar']
    rail_mat = rail_mat or m['wood']
    xs = [-hw + 2.0 * hw * i / bays_x for i in range(bays_x + 1)]
    ys = [-hd + 2.0 * hd * i / bays_y for i in range(bays_y + 1)]
    z_top = z_floor + col_h
    for i, cx in enumerate(xs):
        for sy in (-1, 1):
            column(tag + '_colF%d%d' % (i, sy), cx, sy * hd, z_floor, z_top, m,
                   coll, r=col_r)
    for j, cy in enumerate(ys):
        for sx in (-1, 1):
            if j == 0 or j == len(ys) - 1:
                continue
            column(tag + '_colS%d%d' % (j, sx), sx * hw, cy, z_floor, z_top, m,
                   coll, r=col_r)
    # architraves and plates
    for sy in (-1, 1):
        boxb(tag + '_archF%d' % sy, -hw - 0.012, hw + 0.012, sy * (hd + 0.014),
             sy * (hd + 0.034), z_top - 0.050, z_top, m['wood'], coll)
        boxb(tag + '_plateF%d' % sy, -hw - 0.020, hw + 0.020, sy * (hd + 0.008),
             sy * (hd + 0.040), z_top, z_top + 0.012, m['wood_light'], coll)
    for sx in (-1, 1):
        boxb(tag + '_archS%d' % sx, sx * (hw + 0.014), sx * (hw + 0.034),
             -hd - 0.012, hd + 0.012, z_top - 0.050, z_top, m['wood'], coll)
        boxb(tag + '_plateS%d' % sx, sx * (hw + 0.008), sx * (hw + 0.040),
             -hd - 0.020, hd + 0.020, z_top, z_top + 0.012, m['wood_light'], coll)
    if dg:
        nf = max(2, int(round(2.0 * hw / 0.075)))
        ns = max(2, int(round(2.0 * hd / 0.075)))
        for sy in (-1, 1):
            dougong_row(tag + '_dgF%d' % sy, 2.0 * hw + 0.05, sy * (hd + 0.028),
                        z_top + 0.012, 'x', m, coll, count=nf, depth=dg_depth,
                        mat=m['wood'], h=dg_h)
        for sx in (-1, 1):
            dougong_row(tag + '_dgS%d' % sx, 2.0 * hd + 0.05, sx * (hw + 0.028),
                        z_top + 0.012, 'y', m, coll, count=ns, depth=dg_depth,
                        mat=m['wood'], h=dg_h)
    if rail:
        if rail_gap > 0.005:
            balustrade(tag + '_railFL', -hw + 0.010, -rail_gap / 2.0, -hd + 0.010,
                       z_floor, m, coll, count=max(2, int(round((hw - rail_gap / 2.0) / 0.07))),
                       h=rail_h, mat=post_mat, rail_mat=rail_mat)
            balustrade(tag + '_railFR', rail_gap / 2.0, hw - 0.010, -hd + 0.010,
                       z_floor, m, coll, count=max(2, int(round((hw - rail_gap / 2.0) / 0.07))),
                       h=rail_h, mat=post_mat, rail_mat=rail_mat)
        else:
            balustrade(tag + '_railF', -hw + 0.010, hw - 0.010, -hd + 0.010,
                       z_floor, m, coll, count=max(2, int(round(2.0 * hw / 0.07))),
                       h=rail_h, mat=post_mat, rail_mat=rail_mat)
        balustrade(tag + '_railB', -hw + 0.010, hw - 0.010, hd - 0.010, z_floor, m,
                   coll, count=max(2, int(round(2.0 * hw / 0.07))), h=rail_h,
                   mat=post_mat, rail_mat=rail_mat)
        for sx in (-1, 1):
            if sx == -1 and left_gap > 0.005:
                balustrade_y(tag + '_railSL1', -hd + 0.010, -left_gap / 2.0,
                             -hw + 0.010, z_floor, m, coll,
                             count=max(2, int(round((hd - left_gap / 2.0) / 0.07))),
                             h=rail_h, mat=post_mat, rail_mat=rail_mat)
                balustrade_y(tag + '_railSL2', left_gap / 2.0, hd - 0.010,
                             -hw + 0.010, z_floor, m, coll,
                             count=max(2, int(round((hd - left_gap / 2.0) / 0.07))),
                             h=rail_h, mat=post_mat, rail_mat=rail_mat)
            else:
                balustrade_y(tag + '_railS%d' % sx, -hd + 0.010, hd - 0.010,
                             sx * (hw - 0.010), z_floor, m, coll,
                             count=max(2, int(round(2.0 * hd / 0.07))), h=rail_h,
                             mat=post_mat, rail_mat=rail_mat)
    return z_top


def open_pavilion(m, coll, tag, z_floor, hw, hd, col_h, bays_x=3, bays_y=2,
                  roof_kind='xieshan', roof_over=0.11, roof_rise=0.16,
                  roof_mat=None, rib_mat=None, ridge_mat=None, rail=True,
                  rail_gap=0.10, finial_scale=0.85, beasts=False, dg=True,
                  left_gap=0.0):
    roof_mat = roof_mat or m['roof']
    rib_mat = rib_mat or m['roof_rib']
    ridge_mat = ridge_mat or m['ridge']
    z_top = open_frame(m, coll, tag, z_floor, hw, hd, col_h, bays_x=bays_x,
                       bays_y=bays_y, rail=rail, rail_gap=rail_gap, dg=dg,
                       left_gap=left_gap)
    z_e = z_top + 0.045
    if roof_kind == 'pyramid':
        pyramid_roof(tag + '_roof', hw + roof_over, hd + roof_over, z_e,
                     z_e + roof_rise, 0.016, 1.35, m, coll, finial_scale=finial_scale,
                     roof_mat=roof_mat, tile_mat=rib_mat, ridge_mat=ridge_mat,
                     rib_count=7, side_count=7)
    elif roof_kind == 'xieshan':
        xieshan_roof(tag + '_roof', hw, hd, hw + roof_over, hd + roof_over, z_e,
                     z_e + roof_rise, 0.016, 1.35, m, coll, t1=0.48,
                     rg_ratio=0.60, chiwei=True, beasts=beasts, roof_mat=roof_mat,
                     tile_mat=rib_mat, ridge_mat=ridge_mat, rib_count=7,
                     side_count=5)
    elif roof_kind == 'hip':
        hip_roof(tag + '_roof', hw + roof_over, hd + roof_over, z_e,
                 z_e + roof_rise, 0.016, 1.35, m, coll, ridge=True, chiwei=True,
                 beasts=beasts, roof_mat=roof_mat, tile_mat=rib_mat,
                 ridge_mat=ridge_mat, rib_count=7, side_count=5)
    else:
        gable_roof(tag + '_roof', hw, hd, hw + roof_over, hd + roof_over, z_e,
                   z_e + roof_rise, 0.015, 1.35, m, coll, chiwei_scale=0.9,
                   rib_count=7)
    return z_e + roof_rise


def square_pavilion(m, coll, tag, z_floor, hw, col_h=0.22, tiers=1,
                    roof_over=0.10, roof_rise=0.15, roof_mat=None, rib_mat=None,
                    ridge_mat=None, upper_hw=None, upper_col_h=0.16,
                    skirt_rise=0.065, finial_scale=0.85, rail_gap=0.10,
                    beasts=False, rail=True, left_gap=0.0):
    roof_mat = roof_mat or m['roof_green']
    rib_mat = rib_mat or m['roof_green_rib']
    ridge_mat = ridge_mat or m['gold']
    z_top = open_frame(m, coll, tag, z_floor, hw, hw, col_h, bays_x=3, bays_y=3,
                       rail=rail, rail_gap=rail_gap, dg=True, left_gap=left_gap)
    z_e = z_top + 0.045
    if tiers <= 1 or not upper_hw:
        pyramid_roof(tag + '_roof', hw + roof_over, hw + roof_over, z_e,
                     z_e + roof_rise, 0.016, 1.35, m, coll,
                     finial_scale=finial_scale, roof_mat=roof_mat, tile_mat=rib_mat,
                     ridge_mat=ridge_mat, rib_count=7, side_count=7)
        return z_e + roof_rise
    square_eave(tag + '_skirt', hw + roof_over, upper_hw, z_e, z_e + skirt_rise,
                0.018, 1.35, m, coll, roof_mat=roof_mat, tile_mat=rib_mat,
                ridge_mat=ridge_mat, ribs=True, rib_count=7, hip_ridges=True,
                fascia=True)
    z_mid = z_e + skirt_rise
    balcony(m, coll, tag + '_bal', upper_hw, upper_hw, z_mid, over=0.025, rail=True,
            slab_mat=m['wood'], post_mat=m['pillar'], rail_mat=m['wood'])
    z_top2 = open_frame(m, coll, tag + '_u', z_mid, upper_hw, upper_hw, upper_col_h,
                        bays_x=3, bays_y=3, rail=False, dg=True)
    z_e2 = z_top2 + 0.045
    pyramid_roof(tag + '_top', upper_hw + roof_over * 0.85,
                 upper_hw + roof_over * 0.85, z_e2, z_e2 + roof_rise * 0.9, 0.016,
                 1.35, m, coll, finial_scale=1.0, roof_mat=roof_mat,
                 tile_mat=rib_mat, ridge_mat=ridge_mat, rib_count=7, side_count=7)
    return z_e2 + roof_rise * 0.9


def tower_building(m, coll, tag, x, y, z0, hw, hd, lower_wall, lower_rise,
                   lower_over_x, lower_over_y, upper_hw, upper_hd, upper_vis,
                   upper_rise, upper_over_x, upper_over_y, lower_bays=3,
                   upper_bays=3, roof_kind='xieshan', roof_mat=None, rib_mat=None,
                   ridge_mat=None, plaque_on=False, balcony_over=0.035,
                   awning_on=False, goods=False, banner_pole=False, rz=0.0,
                   upper_plaque=False, awning_mats=None):
    roof_mat = roof_mat or m['roof']
    rib_mat = rib_mat or m['roof_rib']
    ridge_mat = ridge_mat or m['ridge']
    cap = Capture(coll)
    z_e1 = story(m, coll, tag + '_l', hw, hd, z0, z0, lower_wall, bays=lower_bays,
                 door=True, door_w=None, windows=True, side_windows=1,
                 wall_mat=m['wall'], plaque_on=plaque_on)
    z_r1 = z_e1 + lower_rise
    hip_roof(tag + '_skirt', hw + lower_over_x, hd + lower_over_y, z_e1, z_r1,
             0.016, 1.35, m, coll, rl=upper_hw * 0.92, ridge=False, chiwei=False,
             roof_mat=roof_mat, tile_mat=rib_mat, ridge_mat=ridge_mat, rib_count=9,
             side_count=7)
    z_mid = _skirt_height(z_e1, lower_rise, hd + lower_over_y, 1.35, upper_hd)
    balcony(m, coll, tag + '_bal', upper_hw, upper_hd, z_mid, over=balcony_over)
    z_e2 = story(m, coll, tag + '_u', upper_hw, upper_hd, z_mid - 0.100, z_mid,
                 upper_vis + 0.100, bays=upper_bays, door=False, windows=True,
                 side_windows=1, wall_mat=m['wall'], col_r=0.0155, dg_h=0.042,
                 dg_depth=0.050, win_ratio=0.54, plaque_on=upper_plaque)
    z_r2 = z_e2 + upper_rise
    if roof_kind == 'xieshan':
        xieshan_roof(tag + '_roof', upper_hw, upper_hd, upper_hw + upper_over_x,
                     upper_hd + upper_over_y, z_e2, z_r2, 0.014, 1.35, m, coll,
                     t1=0.48, rg_ratio=0.60, chiwei=True, beasts=True,
                     roof_mat=roof_mat, tile_mat=rib_mat, ridge_mat=ridge_mat,
                     rib_count=9, side_count=7)
    elif roof_kind == 'pyramid':
        pyramid_roof(tag + '_roof', upper_hw + upper_over_x, upper_hd + upper_over_y,
                     z_e2, z_r2, 0.014, 1.35, m, coll, finial_scale=0.9,
                     roof_mat=roof_mat, tile_mat=rib_mat, ridge_mat=ridge_mat,
                     rib_count=7, side_count=7)
    else:
        hip_roof(tag + '_roof', upper_hw + upper_over_x, upper_hd + upper_over_y,
                 z_e2, z_r2, 0.014, 1.35, m, coll, ridge=True, chiwei=True,
                 beasts=True, roof_mat=roof_mat, tile_mat=rib_mat,
                 ridge_mat=ridge_mat, rib_count=9, side_count=7)
    if awning_on:
        awning(tag + '_awn', m, coll, -hw + 0.03, hw - 0.03, -hd - 0.022, 0.130,
               z0 + lower_wall - 0.090, z0 + lower_wall - 0.205,
               cloth_mats=awning_mats, pole_bottom=z0)
    if goods:
        goods_cluster(tag + '_goods', m, coll, 0.0, -hd - 0.135, z0)
    if banner_pole:
        banner(tag + '_ban', hw + 0.018, -hd - 0.020, z0, 0.34, m, coll,
               mat=m['cloth_red'], w=0.070, hh=0.22)
    cap.transform(dx=x, dy=y, rz=rz)
    return z_r1, z_r2


def shop_unit(m, coll, tag, x, y, z0, hw=0.085, hd=0.055, wall_h=0.20,
              bays=2, roof_over=0.10, roof_rise=0.14, roof_mat=None, rib_mat=None,
              ridge_mat=None, roof_kind='gable', awning_on=True, goods=True,
              banner_pole=True, plaque_on=True, rz=0.0, awning_mats=None,
              side_windows=1, upper_plaque=False):
    roof_mat = roof_mat or m['roof']
    rib_mat = rib_mat or m['roof_rib']
    ridge_mat = ridge_mat or m['ridge']
    cap = Capture(coll)
    z_e = story(m, coll, tag, hw, hd, z0, z0, wall_h, bays=bays, door=True,
                door_w=None, windows=True, side_windows=side_windows,
                wall_mat=m['wall'], plaque_on=plaque_on, col_r=0.016, dg_h=0.045,
                dg_depth=0.050, win_ratio=0.55, bracket_pref=0.08)
    if roof_kind == 'gable':
        gable_roof(tag + '_roof', hw, hd, hw + roof_over, hd + roof_over, z_e,
                   z_e + roof_rise, 0.014, 1.35, m, coll, chiwei_scale=0.9,
                   rib_count=7)
    elif roof_kind == 'xieshan':
        xieshan_roof(tag + '_roof', hw, hd, hw + roof_over, hd + roof_over, z_e,
                     z_e + roof_rise, 0.014, 1.35, m, coll, t1=0.48,
                     rg_ratio=0.60, chiwei=True, beasts=False, roof_mat=roof_mat,
                     tile_mat=rib_mat, ridge_mat=ridge_mat, rib_count=7,
                     side_count=5)
    elif roof_kind == 'hip':
        hip_roof(tag + '_roof', hw + roof_over, hd + roof_over, z_e,
                 z_e + roof_rise, 0.014, 1.35, m, coll, ridge=True, chiwei=True,
                 roof_mat=roof_mat, tile_mat=rib_mat, ridge_mat=ridge_mat,
                 rib_count=7, side_count=5)
    if awning_on:
        awning(tag + '_awn', m, coll, -hw + 0.025, hw - 0.025, -hd - 0.022, 0.130,
               z0 + wall_h - 0.075, z0 + wall_h - 0.190,
               cloth_mats=awning_mats, pole_bottom=z0)
    if goods:
        goods_cluster(tag + '_goods', m, coll, 0.0, -hd - 0.130, z0)
    if banner_pole:
        banner(tag + '_ban', hw + 0.018, -hd - 0.020, z0, 0.32, m, coll,
               mat=m['cloth_red'], w=0.065, hh=0.20)
    cap.transform(dx=x, dy=y, rz=rz)
    return z_e + roof_rise


def incense_burner(name, m, coll, x, y, z, scale=1.0):
    s = scale
    cyl(name + '_base', x, y, z, z + 0.012 * s, 0.050 * s, m['stone_dark'], coll,
        verts=12)
    for i in range(3):
        a = 2.0 * math.pi * i / 3.0
        cyl(name + '_leg%d' % i, x + math.cos(a) * 0.030 * s,
            y + math.sin(a) * 0.030 * s, z + 0.012 * s, z + 0.060 * s,
            0.008 * s, m['bronze'], coll, verts=8)
    cyl(name + '_bowl', x, y, z + 0.060 * s, z + 0.100 * s, 0.040 * s, m['bronze'],
        coll, verts=14)
    sphere(name + '_lid', x, y, z + 0.115 * s, 0.034 * s, m['bronze'], coll, seg=12)
    sphere(name + '_knob', x, y, z + 0.150 * s, 0.012 * s, m['gold'], coll, seg=8)
    for sx in (-1, 1):
        cyl(name + '_ear%d' % sx, x + sx * 0.046 * s, y, z + 0.095 * s,
            z + 0.105 * s, 0.010 * s, m['bronze'], coll, verts=8)


# ---------------------------------------------------------------------------
# more garden helpers
# ---------------------------------------------------------------------------

def rect_eave(name, b0x, b0y, b1x, b1y, z0, z1, lift, curve, m, coll,
              roof_mat=None, tile_mat=None, ridge_mat=None, ribs=True,
              rib_count=7, hip_ridges=True, fascia=True, nu=8, nt=8,
              rib_lift=0.007, beasts=False):
    roof_mat = roof_mat or m['roof']
    tile_mat = tile_mat or m['roof_rib']
    ridge_mat = ridge_mat or m['ridge']

    def X(t):
        return b0x + (b1x - b0x) * t

    def Y(t):
        return b0y + (b1y - b0y) * t

    def Z(t, u):
        return (z0 + (z1 - z0) * (t ** curve) +
                lift * (abs(u) ** 4) * ((1.0 - t) ** 2))

    for sy in (-1, 1):
        verts = []
        faces = []
        for j in range(nt + 1):
            t = j / float(nt)
            Xt, Yt = X(t), Y(t)
            for i in range(nu + 1):
                u = -1.0 + 2.0 * i / nu
                verts.append((u * Xt, sy * Yt, Z(t, u)))
        for j in range(nt):
            for i in range(nu):
                a = j * (nu + 1) + i
                b = a + 1
                c = (j + 1) * (nu + 1) + i + 1
                d = (j + 1) * (nu + 1) + i
                faces.append((a, b, c, d) if sy < 0 else (a, d, c, b))
        mesh_obj(name + '_front%s' % ('A' if sy < 0 else 'B'), verts, faces,
                 roof_mat, coll, upward=True)
    for sx in (-1, 1):
        verts = []
        faces = []
        for j in range(nt + 1):
            t = j / float(nt)
            Xt, Yt = X(t), Y(t)
            for i in range(nu + 1):
                u = -1.0 + 2.0 * i / nu
                verts.append((sx * Xt, u * Yt, Z(t, u)))
        for j in range(nt):
            for i in range(nu):
                a = j * (nu + 1) + i
                b = a + 1
                c = (j + 1) * (nu + 1) + i + 1
                d = (j + 1) * (nu + 1) + i
                faces.append((a, b, c, d) if sx > 0 else (a, d, c, b))
        mesh_obj(name + '_side%s' % ('A' if sx < 0 else 'B'), verts, faces,
                 roof_mat, coll, upward=True)
    if ribs:
        fracs = [-0.84 + 1.68 * i / (rib_count - 1) for i in range(rib_count)]
        for sy in (-1, 1):
            for k, cf in enumerate(fracs):
                verts = []
                faces = []
                for j in range(nt + 1):
                    t = j / float(nt)
                    Xt, Yt = X(t), Y(t)
                    h = max(0.003, 0.011 / max(2.0 * Xt, 0.05)) * 0.5
                    for side in (-1, 1):
                        u = cf + side * h
                        verts.append((u * Xt, sy * Yt, Z(t, u) + rib_lift))
                for j in range(nt):
                    a = j * 2
                    faces.append((a, a + 1, a + 3, a + 2))
                mesh_obj(name + '_ribF%s%d' % ('A' if sy < 0 else 'B', k), verts,
                         faces, tile_mat, coll, upward=True)
        for sx in (-1, 1):
            for k, cf in enumerate(fracs):
                verts = []
                faces = []
                for j in range(nt + 1):
                    t = j / float(nt)
                    Xt, Yt = X(t), Y(t)
                    h = max(0.003, 0.011 / max(2.0 * Yt, 0.05)) * 0.5
                    for side in (-1, 1):
                        u = cf + side * h
                        verts.append((sx * Xt, u * Yt, Z(t, u) + rib_lift))
                for j in range(nt):
                    a = j * 2
                    faces.append((a, a + 1, a + 3, a + 2))
                mesh_obj(name + '_ribS%s%d' % ('A' if sx < 0 else 'B', k), verts,
                         faces, tile_mat, coll, upward=True)
    if hip_ridges:
        for sx in (-1, 1):
            for sy in (-1, 1):
                pts = []
                for k in range(9):
                    t = k / 8.0
                    pts.append((sx * X(t), sy * Y(t), Z(t, 1.0)))
                sweep_bar(name + '_hip%d%d' % (sx, sy), pts, 0.036, 0.024,
                          ridge_mat, coll)
    if fascia:
        for sy in (-1, 1):
            _curved_fascia_generic(name + '_fF%s' % ('A' if sy < 0 else 'B'),
                                   b0x, b0y, sy, z0, lift, ridge_mat, coll)
        for sx in (-1, 1):
            _curved_fascia_generic_y(name + '_fS%s' % ('A' if sx < 0 else 'B'),
                                     b0y, b0x, sx, z0, lift, ridge_mat, coll)


def _curved_fascia_generic(name, ew, y, sy, z_e, lift, mat, coll, thick=0.02,
                           n=8):
    verts = []
    faces = []
    yy = sy * (y + 0.005)
    for i in range(n + 1):
        x = -ew + 2.0 * ew * i / n
        z = z_e + lift * (abs(x / ew) ** 4)
        for dx, dz in ((-thick / 2.0, -thick), (-thick / 2.0, 0.0),
                       (thick / 2.0, 0.0), (thick / 2.0, -thick)):
            verts.append((x + dx, yy, z + dz))
    for i in range(n):
        a = i * 4
        b = a + 4
        faces.extend([(a, b, b + 1, a + 1), (a + 1, b + 1, b + 2, a + 2),
                      (a + 2, b + 2, b + 3, a + 3), (a + 3, b + 3, b, a)])
    return mesh_obj(name, verts, faces, mat, coll)


def _curved_fascia_generic_y(name, ed, x, sx, z_e, lift, mat, coll, thick=0.02,
                             n=8):
    verts = []
    faces = []
    xx = sx * (x + 0.005)
    for i in range(n + 1):
        y = -ed + 2.0 * ed * i / n
        z = z_e + lift * (abs(y / ed) ** 4)
        for dy, dz in ((-thick / 2.0, -thick), (-thick / 2.0, 0.0),
                       (thick / 2.0, 0.0), (thick / 2.0, -thick)):
            verts.append((xx, y + dy, z + dz))
    for i in range(n):
        a = i * 4
        b = a + 4
        faces.extend([(a, b, b + 1, a + 1), (a + 1, b + 1, b + 2, a + 2),
                      (a + 2, b + 2, b + 3, a + 3), (a + 3, b + 3, b, a)])
    return mesh_obj(name, verts, faces, mat, coll)


def open_tower(m, coll, tag, z0, hw, hd, lower_col_h, lower_rise,
               lower_over_x, lower_over_y, upper_hw, upper_hd, upper_col_h,
               upper_rise, upper_over_x, upper_over_y, roof_kind='xieshan',
               roof_mat=None, rib_mat=None, ridge_mat=None, upper_rail=False,
               balcony_over=0.030, finial_scale=0.85, rail_gap=0.10, rail=True,
               left_gap=0.0):
    roof_mat = roof_mat or m['roof']
    rib_mat = rib_mat or m['roof_rib']
    ridge_mat = ridge_mat or m['ridge']
    z_top1 = open_frame(m, coll, tag + '_l', z0, hw, hd, lower_col_h, bays_x=3,
                        bays_y=2, rail=rail, rail_gap=rail_gap, dg=True,
                        left_gap=left_gap)
    z_e1 = z_top1 + 0.045
    rect_eave(tag + '_skirt', hw + lower_over_x, hd + lower_over_y, upper_hw,
              upper_hd, z_e1, z_e1 + lower_rise, 0.018, 1.35, m, coll,
              roof_mat=roof_mat, tile_mat=rib_mat, ridge_mat=ridge_mat,
              rib_count=7, hip_ridges=True, fascia=True)
    z_mid = z_e1 + lower_rise
    balcony(m, coll, tag + '_bal', upper_hw, upper_hd, z_mid, over=balcony_over,
            rail=True, slab_mat=m['wood'], post_mat=m['pillar'], rail_mat=m['wood'])
    z_top2 = open_frame(m, coll, tag + '_u', z_mid, upper_hw, upper_hd,
                        upper_col_h, bays_x=3, bays_y=2, rail=upper_rail,
                        rail_gap=rail_gap, dg=True)
    z_e2 = z_top2 + 0.045
    if roof_kind == 'xieshan':
        xieshan_roof(tag + '_top', upper_hw, upper_hd, upper_hw + upper_over_x,
                     upper_hd + upper_over_y, z_e2, z_e2 + upper_rise, 0.014, 1.35,
                     m, coll, t1=0.48, rg_ratio=0.60, chiwei=True, beasts=True,
                     roof_mat=roof_mat, tile_mat=rib_mat, ridge_mat=ridge_mat,
                     rib_count=9, side_count=7)
    elif roof_kind == 'pyramid':
        pyramid_roof(tag + '_top', upper_hw + upper_over_x,
                     upper_hd + upper_over_y, z_e2, z_e2 + upper_rise, 0.014, 1.35,
                     m, coll, finial_scale=finial_scale, roof_mat=roof_mat,
                     tile_mat=rib_mat, ridge_mat=ridge_mat, rib_count=7,
                     side_count=7)
    else:
        hip_roof(tag + '_top', upper_hw + upper_over_x, upper_hd + upper_over_y,
                 z_e2, z_e2 + upper_rise, 0.014, 1.35, m, coll, ridge=True,
                 chiwei=True, beasts=True, roof_mat=roof_mat, tile_mat=rib_mat,
                 ridge_mat=ridge_mat, rib_count=9, side_count=7)
    return z_e2 + upper_rise


def bridge_path(name, m, coll, pts, width=0.045, z=0.055, rail=True, mat=None):
    mat = mat or m['stone']
    for i in range(len(pts) - 1):
        ax, ay = pts[i]
        bx, by = pts[i + 1]
        dx, dy = bx - ax, by - ay
        length = math.hypot(dx, dy) or 0.001
        ang = math.atan2(dy, dx)
        bridge_segment('%s_%d' % (name, i), m, coll, (ax + bx) / 2.0, (ay + by) / 2.0,
                       length + 0.012, width, z=z, angle=ang, mat=mat, rail=rail)


def stone_lantern(name, m, coll, x, y, z=0.0, scale=1.0):
    s = scale
    cyl(name + '_base', x, y, z, z + 0.022 * s, 0.030 * s, m['stone_dark'], coll,
        verts=12)
    cyl(name + '_post', x, y, z + 0.022 * s, z + 0.105 * s, 0.011 * s, m['stone'],
        coll, verts=10)
    box(name + '_box', x, y, z + 0.105 * s, z + 0.150 * s, 0.044 * s, 0.044 * s,
        m['stone'], coll)
    box(name + '_wF', x, y - 0.023 * s, z + 0.114 * s, z + 0.140 * s, 0.022 * s,
        0.006 * s, m['window_lit'], coll)
    box(name + '_wS', x - 0.023 * s, y, z + 0.114 * s, z + 0.140 * s, 0.006 * s,
        0.022 * s, m['window_lit'], coll)
    hip_roof(name + '_roof', 0.038 * s, 0.038 * s, z + 0.150 * s, z + 0.170 * s,
             0.004, 1.35, m, coll, rl=0.006, ridge=False, chiwei=False, ribs=False,
             beasts=False)
    sphere(name + '_fin', x, y, z + 0.182 * s, 0.012 * s, m['stone'], coll, seg=8)


def boat(name, m, coll, x, y, z, angle=0.0, length=0.12, width=0.045):
    cap = Capture(coll)
    half = length / 2.0
    w = width / 2.0
    poly = [(-half, 0.0), (-half * 0.65, w), (half * 0.55, w), (half, 0.0),
            (half * 0.55, -w), (-half * 0.65, -w)]
    prism_xy(name + '_hull', z + 0.018, 0.030, poly, m['wood'], coll)
    box(name + '_in', 0.0, 0.0, z + 0.028, z + 0.034, length * 0.55, width * 0.62,
        m['wood_light'], coll)
    # small canopy over the back half
    box(name + '_canopy', -length * 0.10, 0.0, z + 0.034, z + 0.070,
        length * 0.38, width * 0.78, m['cloth'], coll)
    box(name + '_ctop', -length * 0.10, 0.0, z + 0.070, z + 0.078,
        length * 0.42, width * 0.86, m['wood'], coll)
    cyl(name + '_oar', length * 0.28, width * 0.30, z + 0.018, z + 0.058, 0.004,
        m['wood'], coll, verts=6)
    cap.transform(dx=x, dy=y, rz=angle)


# ---------------------------------------------------------------------------
# garden scheme helpers and builders
# ---------------------------------------------------------------------------

def terrace_base(m, coll, name, px, y0, y1, z=0.03):
    boxb(name + '_base', -px, px, y0, y1, 0.0, z - 0.010, m['stone_dark'], coll)
    boxb(name + '_top', -px + 0.008, px - 0.008, y0 + 0.008, y1 - 0.008,
         z - 0.010, z, m['platform'], coll)
    # decorative stone border line along the front and sides
    boxb(name + '_line', -px + 0.004, px - 0.004, y0 + 0.004, y0 + 0.020,
         z - 0.004, z, m['stone'], coll)
    boxb(name + '_lineb', -px + 0.004, px - 0.004, y1 - 0.020, y1 - 0.004,
         z - 0.004, z, m['stone'], coll)


def garden_pavilion(m, coll, tag, cx, cy, hw, hd, pa, pb, kind='square',
                    tiers=1, upper_hw=None, upper_hd=None, col_h=0.20,
                    lower_rise=0.08, upper_col_h=0.16, upper_rise=0.14,
                    roof_over=0.10, roof_rise=0.15, skirt_rise=0.065,
                    roof_mat=None, rib_mat=None, ridge_mat=None,
                    upper_over_x=0.10, upper_over_y=0.09, base_z=0.03,
                    z_floor=0.08, rail_gap=0.10, finial_scale=0.85):
    roof_mat = roof_mat or m['roof_green']
    rib_mat = rib_mat or m['roof_green_rib']
    ridge_mat = ridge_mat or m['gold']
    cap = Capture(coll)
    # platform
    boxb(tag + '_pb', -pa - 0.008, pa + 0.008, -pb - 0.008, pb + 0.008, base_z,
         base_z + 0.012, m['stone_dark'], coll)
    boxb(tag + '_p1', -pa, pa, -pb, pb, base_z + 0.012, z_floor - 0.010,
         m['platform'], coll)
    boxb(tag + '_pc', -pa - 0.004, pa + 0.004, -pb - 0.004, pb + 0.004,
         z_floor - 0.010, z_floor, m['stone'], coll)
    # pavilion
    if kind == 'square':
        square_pavilion(m, coll, tag + '_pav', z_floor, hw, col_h=col_h, tiers=tiers,
                        roof_over=roof_over, roof_rise=roof_rise, roof_mat=roof_mat,
                        rib_mat=rib_mat, ridge_mat=ridge_mat, upper_hw=upper_hw,
                        upper_col_h=upper_col_h, skirt_rise=skirt_rise,
                        finial_scale=finial_scale, rail_gap=rail_gap, rail=True,
                        left_gap=rail_gap)
    else:
        if tiers <= 1:
            open_pavilion(m, coll, tag + '_pav', z_floor, hw, hd, col_h,
                          bays_x=3, bays_y=2, roof_kind='xieshan',
                          roof_over=roof_over, roof_rise=roof_rise,
                          roof_mat=roof_mat, rib_mat=rib_mat, ridge_mat=ridge_mat,
                          rail=True, rail_gap=rail_gap, left_gap=rail_gap)
        else:
            open_tower(m, coll, tag + '_pav', z_floor, hw, hd, col_h, lower_rise,
                       roof_over, roof_over * 0.95, upper_hw, upper_hd,
                       upper_col_h, upper_rise, upper_over_x, upper_over_y,
                       roof_kind='xieshan', roof_mat=roof_mat, rib_mat=rib_mat,
                       ridge_mat=ridge_mat, rail=True, finial_scale=finial_scale,
                       left_gap=rail_gap)
    cap.transform(dx=cx, dy=cy)


def _tower_plinth(m, coll, tag, x, y, hw, hd, z0, z1):
    boxb(tag + '_pl0', x - hw - 0.010, x + hw + 0.010, y - hd - 0.010,
         y + hd + 0.010, z0, z0 + 0.012, m['stone_dark'], coll)
    boxb(tag + '_pl1', x - hw, x + hw, y - hd, y + hd, z0 + 0.012, z1 - 0.008,
         m['platform'], coll)
    boxb(tag + '_pl2', x - hw - 0.004, x + hw + 0.004, y - hd - 0.004,
         y + hd + 0.004, z1 - 0.008, z1, m['stone'], coll)


def _garden_tree_row(m, coll, prefix, trees):
    for i, (x, y, kind, h) in enumerate(trees):
        tree('%s_t%d' % (prefix, i), m, coll, x, y, z=0.03, h=h, kind=kind, scale=1.0)


def build_xingqinggong(L, coll):
    m = materials()
    if L == 1:
        px, y0, y1 = 0.25, -0.05, 0.16
        pool = (-0.22, -0.02, -0.04, 0.08)
        pav = dict(cx=0.12, cy=0.04, hw=0.060, pa=0.080, tiers=1,
                   upper_hw=None, col_h=0.18)
        tower = None
        bridge_pts = [(-0.22, 0.02), (-0.12, 0.06), (0.04, 0.04)]
        trees = [(-0.20, 0.13, 'willow', 0.34), (0.21, 0.10, 'pine', 0.26)]
        lanterns = [(-0.21, 0.03, 0.76)]
    elif L == 2:
        px, y0, y1 = 0.28, -0.05, 0.22
        pool = (-0.25, 0.00, -0.04, 0.12)
        pav = dict(cx=0.14, cy=0.06, hw=0.070, pa=0.090, tiers=1,
                   upper_hw=None, col_h=0.20)
        tower = None
        bridge_pts = [(-0.25, 0.03), (-0.13, 0.08), (0.05, 0.06)]
        trees = [(-0.24, 0.19, 'willow', 0.36), (-0.26, 0.02, 'willow', 0.32),
                 (0.24, 0.15, 'pine', 0.28)]
        lanterns = [(-0.24, 0.12, 0.78), (0.23, 0.10, 0.76)]
    elif L == 3:
        px, y0, y1 = 0.31, -0.06, 0.34
        pool = (-0.29, 0.03, -0.05, 0.16)
        pav = dict(cx=0.16, cy=0.09, hw=0.080, pa=0.105, tiers=2,
                   upper_hw=0.050, col_h=0.22)
        tower = dict(x=0.20, y=0.27, hw=0.080, hd=0.055, z0=0.06,
                     lower_wall=0.26, lower_rise=0.10, lox=0.11, loy=0.10,
                     uhw=0.054, uhd=0.036, uvis=0.24, urise=0.21, uox=0.10,
                     uoy=0.09)
        bridge_pts = [(-0.29, 0.05), (-0.18, 0.09), (-0.08, 0.13), (0.055, 0.09)]
        trees = [(-0.30, 0.32, 'willow', 0.38), (-0.30, 0.20, 'willow', 0.34),
                 (0.29, 0.02, 'pine', 0.28)]
        lanterns = [(-0.28, 0.22, 0.80), (0.29, 0.10, 0.78)]
    else:
        px, y0, y1 = 0.33, -0.06, 0.38
        pool = (-0.31, 0.04, -0.05, 0.18)
        pav = dict(cx=0.17, cy=0.10, hw=0.090, pa=0.115, tiers=2,
                   upper_hw=0.056, col_h=0.24)
        tower = dict(x=0.22, y=0.30, hw=0.090, hd=0.060, z0=0.06,
                     lower_wall=0.30, lower_rise=0.12, lox=0.12, loy=0.11,
                     uhw=0.060, uhd=0.040, uvis=0.28, urise=0.25, uox=0.11,
                     uoy=0.10)
        bridge_pts = [(-0.31, 0.06), (-0.22, 0.09), (-0.12, 0.13), (0.055, 0.10)]
        trees = [(-0.31, 0.36, 'willow', 0.40), (-0.32, 0.22, 'willow', 0.36),
                 (0.31, 0.02, 'pine', 0.30)]
        lanterns = [(-0.30, 0.24, 0.80), (0.30, 0.22, 0.78)]
    terrace_base(m, coll, 'xq', px, y0, y1)
    water_pool('xq_pool', m, coll, pool[0], pool[1], pool[2], pool[3], z0=0.03,
               z1=0.05, lotus_n=6 if L < 4 else 9)
    garden_pavilion(m, coll, 'xq_pav', pav['cx'], pav['cy'], pav['hw'], pav['hw'],
                    pav['pa'], pav['pa'], kind='square', tiers=pav['tiers'],
                    upper_hw=pav['upper_hw'], col_h=pav['col_h'],
                    roof_rise=0.15 if L < 3 else 0.16, roof_over=0.10,
                    skirt_rise=0.065, upper_col_h=0.160,
                    roof_mat=m['roof_green'], rib_mat=m['roof_green_rib'],
                    ridge_mat=m['gold'], finial_scale=0.85 if L < 3 else 1.0)
    if tower:
        _tower_plinth(m, coll, 'xq_tw', tower['x'], tower['y'], tower['hw'],
                      tower['hd'], 0.03, tower['z0'])
        tower_building(m, coll, 'xq_tw', tower['x'], tower['y'], tower['z0'],
                       tower['hw'], tower['hd'], tower['lower_wall'],
                       tower['lower_rise'], tower['lox'], tower['loy'],
                       tower['uhw'], tower['uhd'], tower['uvis'], tower['urise'],
                       tower['uox'], tower['uoy'], lower_bays=3, upper_bays=3,
                       roof_kind='xieshan', roof_mat=m['roof_green'],
                       rib_mat=m['roof_green_rib'], ridge_mat=m['gold'],
                       plaque_on=True, banner_pole=(L >= 4))
    bridge_path('xq_br', m, coll, bridge_pts, width=0.045, z=0.055, rail=True,
                mat=m['stone'])
    _garden_tree_row(m, coll, 'xq', trees)
    for i, (lx, ly, ls) in enumerate(lanterns):
        stone_lantern('xq_lan%d' % i, m, coll, lx, ly, 0.03, scale=ls)
    return


def build_qujiangchi(L, coll):
    m = materials()
    if L == 1:
        px, y0, y1 = 0.25, -0.06, 0.18
        pool = (-0.22, 0.03, -0.04, 0.09)
        pav = dict(cx=0.12, cy=0.03, hw=0.075, hd=0.050, pa=0.085, pb=0.070,
                   tiers=1, upper_hw=None, upper_hd=None, col_h=0.20)
        tower = None
        bridge_pts = [(-0.22, 0.00), (-0.10, 0.04), (0.035, 0.03)]
        trees = [(-0.20, 0.15, 'willow', 0.34), (0.21, 0.11, 'pine', 0.26)]
        lanterns = [(0.21, 0.07, 0.76)]
        boat_on = False
    elif L == 2:
        px, y0, y1 = 0.28, -0.07, 0.25
        pool = (-0.26, 0.05, -0.05, 0.14)
        pav = dict(cx=0.16, cy=0.06, hw=0.085, hd=0.055, pa=0.100, pb=0.080,
                   tiers=1, upper_hw=None, upper_hd=None, col_h=0.21)
        tower = None
        bridge_pts = [(-0.26, 0.01), (-0.14, 0.05), (-0.02, 0.08), (0.06, 0.06)]
        trees = [(-0.26, 0.22, 'willow', 0.38), (-0.27, 0.10, 'willow', 0.32),
                 (0.26, 0.19, 'pine', 0.28)]
        lanterns = [(-0.26, 0.19, 0.78), (0.26, 0.15, 0.76)]
        boat_on = False
    elif L == 3:
        px, y0, y1 = 0.31, -0.08, 0.34
        pool = (-0.29, 0.08, -0.06, 0.19)
        pav = dict(cx=0.18, cy=0.09, hw=0.090, hd=0.060, pa=0.115, pb=0.085,
                   tiers=2, upper_hw=0.060, upper_hd=0.038, col_h=0.24)
        tower = None
        bridge_pts = [(-0.29, 0.03), (-0.18, 0.07), (-0.06, 0.12), (0.065, 0.09)]
        trees = [(-0.30, 0.30, 'willow', 0.40), (-0.30, 0.20, 'willow', 0.34),
                 (0.04, 0.29, 'pine', 0.28), (0.30, 0.28, 'pine', 0.28)]
        lanterns = [(-0.30, 0.25, 0.80), (0.30, 0.24, 0.78)]
        boat_on = True
    else:
        px, y0, y1 = 0.34, -0.08, 0.40
        pool = (-0.32, 0.10, -0.06, 0.22)
        pav = dict(cx=0.20, cy=0.10, hw=0.100, hd=0.065, pa=0.125, pb=0.090,
                   tiers=2, upper_hw=0.065, upper_hd=0.040, col_h=0.26)
        tower = None
        bridge_pts = [(-0.32, 0.04), (-0.22, 0.08), (-0.12, 0.13), (0.075, 0.10)]
        trees = [(-0.33, 0.36, 'willow', 0.42), (-0.33, 0.24, 'willow', 0.36),
                 (0.05, 0.32, 'pine', 0.30), (0.31, 0.30, 'pine', 0.30)]
        lanterns = [(-0.32, 0.28, 0.82), (0.31, 0.26, 0.78)]
        boat_on = True
    terrace_base(m, coll, 'qj', px, y0, y1)
    water_pool('qj_pool', m, coll, pool[0], pool[1], pool[2], pool[3], z0=0.03,
               z1=0.05, lotus_n=6 if L < 4 else 10)
    garden_pavilion(m, coll, 'qj_pav', pav['cx'], pav['cy'], pav['hw'], pav['hd'],
                    pav['pa'], pav['pb'], kind='rect', tiers=pav['tiers'],
                    upper_hw=pav['upper_hw'], upper_hd=pav['upper_hd'],
                    col_h=pav['col_h'], lower_rise=0.10 if L < 4 else 0.12,
                    upper_col_h=0.24 if L == 3 else (0.28 if L >= 4 else 0.18),
                    upper_rise=0.22 if L < 4 else 0.24,
                    upper_over_x=0.10 if L < 4 else 0.11,
                    upper_over_y=0.09 if L < 4 else 0.10,
                    roof_mat=m['roof'], rib_mat=m['roof_rib'], ridge_mat=m['ridge'],
                    roof_over=0.10, roof_rise=0.15, skirt_rise=0.065)
    if tower:
        _tower_plinth(m, coll, 'qj_tw', tower['x'], tower['y'], tower['hw'],
                      tower['hd'], 0.03, tower['z0'])
        tower_building(m, coll, 'qj_tw', tower['x'], tower['y'], tower['z0'],
                       tower['hw'], tower['hd'], tower['lower_wall'],
                       tower['lower_rise'], tower['lox'], tower['loy'],
                       tower['uhw'], tower['uhd'], tower['uvis'], tower['urise'],
                       tower['uox'], tower['uoy'], lower_bays=3, upper_bays=3,
                       roof_kind='xieshan', roof_mat=m['roof'],
                       rib_mat=m['roof_rib'], ridge_mat=m['ridge'],
                       plaque_on=True, banner_pole=(L >= 4))
    bridge_path('qj_br', m, coll, bridge_pts, width=0.045, z=0.055, rail=True,
                mat=m['stone'])
    _garden_tree_row(m, coll, 'qj', trees)
    for i, (lx, ly, ls) in enumerate(lanterns):
        stone_lantern('qj_lan%d' % i, m, coll, lx, ly, 0.03, scale=ls)
    if boat_on:
        boat('qj_boat', m, coll, -0.14, 0.10, 0.042, angle=0.25, length=0.13,
             width=0.046)
    if L >= 4:
        for i, (rx, ry, rr) in enumerate(((-0.28, 0.06, 0.035),
                                          (-0.265, 0.09, 0.025),
                                          (-0.30, 0.10, 0.022))):
            o = sphere('qj_rock%d' % i, rx, ry, 0.04 + rr * 0.4, rr,
                       m['stone'] if i % 2 else m['stone_dark'], coll, seg=10)
            o.scale = (1.0, 0.85, 0.6)
    if L >= 4:
        garden_pavilion(m, coll, 'qj_gaz', -0.22, 0.30, 0.040, 0.040, 0.055, 0.055,
                        kind='square', tiers=1, col_h=0.13, roof_rise=0.12,
                        roof_over=0.07, skirt_rise=0.05, z_floor=0.06,
                        base_z=0.03, roof_mat=m['roof'], rib_mat=m['roof_rib'],
                        ridge_mat=m['ridge'], finial_scale=0.70)
    return


BUILDERS['xingqinggong'] = build_xingqinggong
BUILDERS['qujiangchi'] = build_qujiangchi
def _market_base(m, coll, tag, px, y0, y1):
    terrace_base(m, coll, tag, px, y0, y1)


def _market_flags(m, coll, tag, px, y0, cloth_mat=None):
    for sx in (-1, 1):
        banner('%s_flag%d' % (tag, sx), sx * (px - 0.045), y0 + 0.065, 0.03, 0.36, m,
               coll, mat=cloth_mat or m['cloth_red'], w=0.070, hh=0.22)


def build_daxishi(L, coll):
    m = materials()
    if L == 1:
        px, y0, y1 = 0.22, -0.06, 0.22
        shops = [(sx * 0.11, 0.12, 0.065, 0.045, 0.19) for sx in (-1, 1)]
        tower = None
        paifang = None
        center_flag = (0.0, 0.18, 0.40)
        flags = False
    elif L == 2:
        px, y0, y1 = 0.25, -0.07, 0.28
        shops = [(sx * 0.145, 0.16, 0.070, 0.050, 0.20) for sx in (-1, 1)]
        tower = None
        paifang = None
        center_flag = (0.0, 0.22, 0.44)
        flags = False
    elif L == 3:
        px, y0, y1 = 0.28, -0.09, 0.38
        shops = [(sx * 0.19, 0.20, 0.075, 0.052, 0.20) for sx in (-1, 1)]
        tower = dict(x=0.0, y=0.30, hw=0.085, hd=0.055, lower_wall=0.22,
                     lower_rise=0.08, lox=0.11, loy=0.10, uhw=0.055, uhd=0.035,
                     uvis=0.18, urise=0.16, uox=0.10, uoy=0.09)
        paifang = dict(y=-0.06, height=0.26, width=0.26)
        center_flag = None
        flags = False
    else:
        px, y0, y1 = 0.30, -0.10, 0.42
        shops = [(sx * 0.21, 0.22, 0.075, 0.052, 0.21) for sx in (-1, 1)]
        tower = dict(x=0.0, y=0.34, hw=0.095, hd=0.060, lower_wall=0.26,
                     lower_rise=0.10, lox=0.12, loy=0.10, uhw=0.062, uhd=0.038,
                     uvis=0.24, urise=0.22, uox=0.11, uoy=0.09)
        paifang = dict(y=-0.08, height=0.30, width=0.28)
        center_flag = None
        flags = True
    _market_base(m, coll, 'ds', px, y0, y1)
    for i, (sx, sy, hw, hd, wall) in enumerate(shops):
        shop_unit(m, coll, 'ds_s%d' % i, sx, sy, 0.03, hw=hw, hd=hd, wall_h=wall,
                  bays=2, roof_over=0.09, roof_rise=0.13, roof_kind='gable',
                  awning_on=True, goods=True, banner_pole=True, plaque_on=True,
                  awning_mats=[m['cloth'], m['awning_blue'], m['cloth'],
                               m['awning_red']])
    if tower:
        _tower_plinth(m, coll, 'ds_tw', tower['x'], tower['y'], tower['hw'],
                      tower['hd'], 0.03, 0.06)
        tower_building(m, coll, 'ds_tw', tower['x'], tower['y'], 0.06,
                       tower['hw'], tower['hd'], tower['lower_wall'],
                       tower['lower_rise'], tower['lox'], tower['loy'],
                       tower['uhw'], tower['uhd'], tower['uvis'], tower['urise'],
                       tower['uox'], tower['uoy'], lower_bays=3, upper_bays=3,
                       roof_kind='xieshan', roof_mat=m['roof'],
                       rib_mat=m['roof_rib'], ridge_mat=m['ridge'],
                       plaque_on=True, awning_on=True, goods=True,
                       banner_pole=True, awning_mats=[m['cloth'], m['awning_red']])
    if paifang:
        paifang_fn('ds_pf', m, coll, x=0.0, y=paifang['y'],
                   height=paifang['height'], width=paifang['width'],
                   roof_mat=m['roof'], rib_mat=m['roof_rib'],
                   ridge_mat=m['ridge'], plaque_on=True)
    if center_flag:
        banner('ds_cflag', center_flag[0], center_flag[1], 0.03, center_flag[2], m,
               coll, mat=m['cloth_red'], w=0.09, hh=0.27)
    if flags:
        _market_flags(m, coll, 'ds', px, y0, m['cloth_red'])
    return


def build_dongshi(L, coll):
    m = materials()
    if L == 1:
        px, y0, y1 = 0.23, -0.06, 0.21
        shops = [(0.0, 0.06, 0.090, 0.060, 0.22)]
        tower = None
        paifang = None
        center_flag = None
        flags = False
    elif L == 2:
        px, y0, y1 = 0.26, -0.07, 0.34
        shops = [(sx * 0.15, 0.14, 0.075, 0.052, 0.21) for sx in (-1, 1)]
        tower = dict(x=0.0, y=0.26, hw=0.080, hd=0.052, lower_wall=0.20,
                     lower_rise=0.08, lox=0.10, loy=0.09, uhw=0.052, uhd=0.034,
                     uvis=0.18, urise=0.16, uox=0.10, uoy=0.09)
        paifang = None
        center_flag = None
        flags = False
    elif L == 3:
        px, y0, y1 = 0.28, -0.09, 0.38
        shops = [(sx * 0.19, 0.17, 0.080, 0.055, 0.22) for sx in (-1, 1)]
        tower = dict(x=0.0, y=0.30, hw=0.095, hd=0.060, lower_wall=0.24,
                     lower_rise=0.09, lox=0.11, loy=0.10, uhw=0.060, uhd=0.038,
                     uvis=0.22, urise=0.20, uox=0.11, uoy=0.10)
        paifang = dict(y=-0.06, height=0.26, width=0.26)
        center_flag = None
        flags = False
    else:
        px, y0, y1 = 0.30, -0.10, 0.42
        shops = [(sx * 0.21, 0.18, 0.085, 0.058, 0.23) for sx in (-1, 1)]
        tower = dict(x=0.0, y=0.34, hw=0.110, hd=0.065, lower_wall=0.26,
                     lower_rise=0.10, lox=0.14, loy=0.12, uhw=0.072, uhd=0.045,
                     uvis=0.24, urise=0.22, uox=0.13, uoy=0.11)
        paifang = dict(y=-0.08, height=0.30, width=0.28)
        center_flag = None
        flags = True
    _market_base(m, coll, 'dshi', px, y0, y1)
    for i, (sx, sy, hw, hd, wall) in enumerate(shops):
        shop_unit(m, coll, 'dshi_s%d' % i, sx, sy, 0.03, hw=hw, hd=hd, wall_h=wall,
                  bays=2, roof_over=0.10, roof_rise=0.16, roof_kind='xieshan',
                  awning_on=False, goods=True, banner_pole=True, plaque_on=True,
                  roof_mat=m['roof'], rib_mat=m['roof_rib'], ridge_mat=m['gold'])
    if tower:
        _tower_plinth(m, coll, 'dshi_tw', tower['x'], tower['y'], tower['hw'],
                      tower['hd'], 0.03, 0.06)
        tower_building(m, coll, 'dshi_tw', tower['x'], tower['y'], 0.06,
                       tower['hw'], tower['hd'], tower['lower_wall'],
                       tower['lower_rise'], tower['lox'], tower['loy'],
                       tower['uhw'], tower['uhd'], tower['uvis'], tower['urise'],
                       tower['uox'], tower['uoy'], lower_bays=3, upper_bays=3,
                       roof_kind='xieshan', roof_mat=m['roof_green'],
                       rib_mat=m['roof_green_rib'], ridge_mat=m['gold'],
                       plaque_on=True, awning_on=False, goods=False,
                       banner_pole=True)
    if paifang:
        paifang_fn('dshi_pf', m, coll, x=0.0, y=paifang['y'],
                   height=paifang['height'], width=paifang['width'],
                   roof_mat=m['roof_green'], rib_mat=m['roof_green_rib'],
                   ridge_mat=m['gold'], plaque_on=True)
    if flags:
        _market_flags(m, coll, 'dshi', px, y0, m['cloth_red'])
    return


# alias so the paifang helper name does not shadow the local dict
paifang_fn = paifang

BUILDERS['daxishi'] = build_daxishi
BUILDERS['dongshi'] = build_dongshi
def build_qinglongsi(L, coll):
    m = materials()
    if L == 1:
        px, by0, by1 = 0.25, -0.105, 0.30
        plat = dict(cy=0.09, pa=0.190, pb=0.072, ph=0.070)
        hall = dict(hw=0.16, hd=0.060, wall=0.20, single=True, rise=0.15)
        gate = dict(y=-0.065, hw=0.100, hd=0.034, wall=0.17)
        pagoda = None
        trees = [(-0.22, 0.255, 'pine', 0.30), (0.22, 0.255, 'pine', 0.30)]
        lanterns = [(-0.15, -0.078, 0.70), (0.15, -0.078, 0.70)]
    elif L == 2:
        px, by0, by1 = 0.27, -0.11, 0.46
        plat = dict(cy=0.10, pa=0.200, pb=0.077, ph=0.090)
        hall = dict(hw=0.17, hd=0.065, wall=0.22, lrise=0.08, lox=0.11,
                    loy=0.11, uhw=0.100, uhd=0.042, uvis=0.16, urise=0.14,
                    uox=0.115, uoy=0.105, single=False, rise=0.14)
        gate = dict(y=-0.070, hw=0.105, hd=0.034, wall=0.18)
        pagoda = dict(y=0.34, p=0.110, b0=0.095, stories=3)
        trees = [(-0.24, 0.42, 'pine', 0.32), (0.24, 0.42, 'pine', 0.32)]
        lanterns = [(-0.15, -0.085, 0.72), (0.15, -0.085, 0.72)]
    elif L == 3:
        px, by0, by1 = 0.29, -0.115, 0.50
        plat = dict(cy=0.11, pa=0.210, pb=0.082, ph=0.100)
        hall = dict(hw=0.18, hd=0.070, wall=0.24, lrise=0.09, lox=0.12,
                    loy=0.12, uhw=0.108, uhd=0.045, uvis=0.18, urise=0.16,
                    uox=0.12, uoy=0.11, single=False, rise=0.15)
        gate = dict(y=-0.075, hw=0.110, hd=0.035, wall=0.19)
        pagoda = dict(y=0.38, p=0.115, b0=0.100, stories=5)
        trees = [(-0.26, 0.46, 'pine', 0.34), (0.26, 0.46, 'pine', 0.34)]
        lanterns = [(-0.15, -0.090, 0.74), (0.15, -0.090, 0.74)]
    else:
        px, by0, by1 = 0.30, -0.12, 0.55
        plat = dict(cy=0.12, pa=0.220, pb=0.084, ph=0.110)
        hall = dict(hw=0.19, hd=0.072, wall=0.26, lrise=0.10, lox=0.12,
                    loy=0.12, uhw=0.115, uhd=0.047, uvis=0.19, urise=0.17,
                    uox=0.125, uoy=0.115, single=False, rise=0.15)
        gate = dict(y=-0.080, hw=0.115, hd=0.035, wall=0.20)
        pagoda = dict(y=0.42, p=0.120, b0=0.105, stories=7)
        trees = [(-0.27, 0.50, 'pine', 0.36), (0.27, 0.50, 'pine', 0.36),
                 (-0.27, 0.38, 'willow', 0.30)]
        lanterns = [(-0.15, -0.095, 0.76), (0.15, -0.095, 0.76)]
    terrace_base(m, coll, 'ql', px, by0, by1)
    # gatehouse
    shop_unit(m, coll, 'ql_gate', 0.0, gate['y'], 0.03, hw=gate['hw'],
              hd=gate['hd'], wall_h=gate['wall'], bays=3, roof_over=0.09,
              roof_rise=0.11, roof_kind='xieshan', awning_on=False, goods=False,
              banner_pole=False, plaque_on=True, roof_mat=m['roof'],
              rib_mat=m['roof_rib'], ridge_mat=m['ridge'])
    # main hall on a raised platform, with rail and front stair
    cap = Capture(coll)
    palace_platform(m, coll, 'ql_mp', plat['pa'], plat['pb'], plat['ph'],
                    margin=0.015, rail=False, waist=True)
    platform_rail('ql_mp_rail', m, coll, plat['pa'] + 0.002, plat['pb'] + 0.002,
                  plat['ph'], gap=0.130, h=0.060)
    count = max(2, int(round(plat['ph'] / 0.035)))
    grand_stairs('ql_step', m, coll, -plat['pb'] - 0.004, plat['ph'], wc=0.130,
                 ws=0.0, gap=0.0, count=count, depth=0.040, cheek_h=0.055,
                 cheek_t=0.014, lane_walls=True)
    if hall['single']:
        z_e = story(m, coll, 'ql_h', hall['hw'], hall['hd'], plat['ph'], plat['ph'],
                    hall['wall'], bays=5, door_w=None, windows=True,
                    side_windows=2, wall_mat=m['wall'], plaque_on=True)
        xieshan_roof('ql_h_roof', hall['hw'], hall['hd'], hall['hw'] + 0.12,
                     hall['hd'] + 0.11, z_e, z_e + hall['rise'], 0.014, 1.35, m,
                     coll, t1=0.48, rg_ratio=0.60, chiwei=True, beasts=True,
                     roof_mat=m['roof'], tile_mat=m['roof_rib'],
                     ridge_mat=m['ridge'], rib_count=9, side_count=7)
    else:
        double_eave_hall(coll, 'ql_h', m, plat['ph'], hall['hw'], hall['hd'], 5,
                         hall['wall'], hall['lox'], hall['loy'], hall['lrise'],
                         hall['uhw'], hall['uhd'], 3, hall['uvis'],
                         hall['uox'], hall['uoy'], hall['urise'],
                         roof_mat=m['roof'], rib_mat=m['roof_rib'],
                         ridge_mat=m['ridge'], wall_mat=m['wall'],
                         upper_beasts=True, plaque_on=True, upper_kind='xieshan')
    cap.transform(dx=0.0, dy=plat['cy'])
    # pagoda behind
    if pagoda:
        cap2 = Capture(coll)
        b_list = [pagoda['b0'] - 0.005 * i for i in range(pagoda['stories'])]
        _pagoda_core(coll, 'ql_pg', b_list, body_h=0.080, eave_rise=0.040,
                     eave_over=0.075, lift=0.030, curve=1.0, top_over=0.085,
                     top_rise=0.080, spire_scale=0.62, platform_p=pagoda['p'],
                     platform_h=0.060, brick_mat=m['brick'],
                     cornice_mat=m['brick_dark'], open_every=2, door_w=0.060,
                     niche_w=0.045, bell_stories=(), rib_count=5, top_ribs=7,
                     eave_up=0.015, top_up=0.018, steps_on=False)
        cap2.transform(dx=0.0, dy=pagoda['y'])
    # trees and stone lanterns
    for i, (tx, ty, kind, h) in enumerate(trees):
        tree('ql_t%d' % i, m, coll, tx, ty, z=0.03, h=h, kind=kind, scale=1.0)
    for i, (lx, ly, ls) in enumerate(lanterns):
        stone_lantern('ql_lan%d' % i, m, coll, lx, ly, 0.03, scale=ls)
    return


BUILDERS['qinglongsi'] = build_qinglongsi
