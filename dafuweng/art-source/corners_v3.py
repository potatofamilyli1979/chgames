# -*- coding: utf-8 -*-
"""Four corner landmarks for Chang'an Monopoly, modelled with the v3 kit.

Frame convention: 192x224, anchor (96, 206), rendered at 4x (768x896).
The four corners are the post station (start), tax gate, jail and temple fair.
"""
import math

import bpy

import buildings_v3 as v3
import landmarks_v3 as lm
import props_lib_v3 as pl
import props_v3 as pv
from buildings_v3 import (
    box, boxb, cyl, sphere, cone, plaque, banner, pennant, steps, column,
    balustrade, balustrade_y, prism_xz, Capture,
)


def M():
    return pl.palette()


def _shift_y(coll, dy):
    """Move the whole corner compound toward the camera.

    The corner platforms were laid out with their courtyard behind the
    origin.  Shifting them forward centres the stone platform on the
    anchor (96, 206), so the old board alignment is preserved.  As with
    the previous corner sprites, the very front-left corner of the stone
    platform is allowed to meet the bottom edge of the 192x224 frame.
    """
    for o in coll.objects:
        o.location.y += dy


# ---------------------------------------------------------------------------
# reusable pieces
# ---------------------------------------------------------------------------

def _hall(tag, m, coll, x, y, z0, hw, hd, wall_h, bays=3,
          roof_kind='xieshan', roof_over_x=0.13, roof_over_y=0.13,
          roof_rise=0.20, plaque_on=True, side_windows=2, beasts=False,
          roof_mat=None, rib_mat=None, ridge_mat=None, door=True, door_w=None):
    """Hall or wing: storey shell + roof, moved as a group."""
    cap = Capture(coll)
    z_e = v3.story(m, coll, tag, hw, hd, z0, z0, wall_h, bays=bays,
                   door=door, door_w=door_w, windows=True,
                   side_windows=side_windows, wall_mat=m['wall'],
                   plaque_on=plaque_on, col_r=0.0185, dg_h=0.055,
                   dg_depth=0.060, win_ratio=0.58)
    ribs = 9 if hw >= 0.14 else 7
    if roof_kind == 'xieshan':
        v3.xieshan_roof(tag + '_roof', hw, hd, hw + roof_over_x,
                        hd + roof_over_y, z_e, z_e + roof_rise, 0.014, 1.35,
                        m, coll, t1=0.48, rg_ratio=0.60, chiwei=True,
                        beasts=beasts, rib_count=ribs, side_count=7,
                        roof_mat=roof_mat, tile_mat=rib_mat,
                        ridge_mat=ridge_mat)
    elif roof_kind == 'gable':
        v3.gable_roof(tag + '_roof', hw, hd, hw + roof_over_x,
                      hd + roof_over_y, z_e, z_e + roof_rise, 0.014, 1.35,
                      m, coll, chiwei_scale=0.9, rib_count=ribs)
    else:
        v3.hip_roof(tag + '_roof', hw + roof_over_x, hd + roof_over_y, z_e,
                    z_e + roof_rise, 0.014, 1.35, m, coll, ridge=True,
                    chiwei=True, beasts=beasts, rib_count=ribs, side_count=7,
                    roof_mat=roof_mat, tile_mat=rib_mat, ridge_mat=ridge_mat)
    cap.transform(dx=x, dy=y)
    return z_e + roof_rise


def _stable(tag, m, coll, x, y, z0, hw, hd, post_h, roof_rise=0.10):
    """Open-fronted timber stable for the post station."""
    cap = Capture(coll)
    for sx in (-1, 1):
        for sy in (-1, 1):
            px = sx * (hw - 0.008)
            py = sy * (hd - 0.008)
            boxb('%s_post%d%d' % (tag, sx, sy), px - 0.011, px + 0.011,
                 py - 0.011, py + 0.011, 0.0, post_h, m['wood'], coll)
            boxb('%s_postb%d%d' % (tag, sx, sy), px - 0.018, px + 0.018,
                 py - 0.018, py + 0.018, 0.0, 0.020, m['stone_dark'], coll)
    # back board wall with plank joints
    boxb(tag + '_back', -hw + 0.012, hw - 0.012, hd - 0.004, hd + 0.010,
         0.025, post_h - 0.020, m['wood_light'], coll)
    for i in range(4):
        bx = -hw + 0.022 + (2 * hw - 0.044) * i / 3.0
        boxb('%s_joint%d' % (tag, i), bx - 0.004, bx + 0.004, hd + 0.008,
             hd + 0.012, 0.032, post_h - 0.030, m['wood'], coll)
    # low side rails on the left (open towards the camera on the right)
    for k, zz in enumerate((0.090, 0.150)):
        boxb('%s_rail%d' % (tag, k), -hw - 0.006, -hw + 0.010, -hd, hd,
             zz, zz + 0.020, m['wood'], coll)
    # beams and gable roof
    for sy in (-1, 1):
        boxb('%s_beam%d' % (tag, sy), -hw - 0.020, hw + 0.020,
             sy * hd - 0.012, sy * hd + 0.012, post_h - 0.040, post_h,
             m['wood'], coll)
    v3.gable_roof(tag + '_roof', hw, hd, hw + 0.030, hd + 0.038, post_h,
                  post_h + roof_rise, 0.008, 1.35, m, coll,
                  chiwei_scale=0.60, rib_count=7)
    # straw bedding
    boxb(tag + '_straw', -hw + 0.020, hw - 0.020, -hd + 0.020,
         hd - 0.020, 0.001, 0.006, m['straw'], coll)
    # a few visible straw wisps in the hay
    for i in range(5):
        sx = -hw + 0.035 + (2 * hw - 0.070) * i / 4.0
        pl.limb('%s_wisp%d' % (tag, i), (sx, -hd + 0.020, 0.008),
                (sx + 0.020, -hd - 0.010, 0.030), 0.004, 0.001,
                m['cane'], coll, verts=5)
    cap.transform(dx=x, dy=y, dz=z0)


def _stall(tag, m, coll, x, y, z0, w=0.185, d=0.100, h=0.220,
           cloths=None, lantern_side=1, goods_seed=0, food=False):
    """Open-fronted market stall with striped awning and goods."""
    cloths = cloths or [m['cloth'], m['awning_blue']]
    cap = Capture(coll)
    x0, x1 = -w / 2.0, w / 2.0
    y0, y1 = -d / 2.0, d / 2.0
    # back posts
    for sx in (-1, 1):
        px = sx * (w / 2.0 - 0.008)
        boxb('%s_bp%d' % (tag, sx), px - 0.010, px + 0.010,
             y1 - 0.018, y1 + 0.002, 0.0, h, m['wood'], coll)
    # back board
    boxb(tag + '_back', x0 + 0.012, x1 - 0.012, y1 - 0.008, y1 + 0.006,
         0.030, h - 0.015, m['wood'], coll)
    for i in range(3):
        bx = x0 + 0.030 + (w - 0.060) * i / 2.0
        boxb('%s_bjoint%d' % (tag, i), bx - 0.004, bx + 0.004, y1 + 0.004,
             y1 + 0.009, 0.036, h - 0.026, m['wood_light'], coll)
    pl.hanging_cloth(tag + '_backcl', m, coll, x0 + 0.014, x1 - 0.014,
                     y1 - 0.012, h - 0.020, height=0.072, cloth=cloths[0],
                     stripes=5, stripe_mat=cloths[1])
    # counter
    boxb(tag + '_top', x0 + 0.010, x1 - 0.010, -0.036, 0.030, 0.125, 0.148,
         m['wood'], coll)
    boxb(tag + '_apron', x0 + 0.016, x1 - 0.016, -0.040, -0.026, 0.090,
         0.130, m['wood_light'], coll)
    for sx in (-1, 1):
        for sy, py in ((-1, -0.026), (1, 0.020)):
            px = sx * (w / 2.0 - 0.030)
            boxb('%s_leg%d%d' % (tag, sx, sy), px - 0.010, px + 0.010,
                 py - 0.010, py + 0.010, 0.0, 0.126, m['wood'], coll)
    pl.hanging_cloth(tag + '_skirt', m, coll, x0 + 0.014, x1 - 0.014,
                     -0.041, 0.130, height=0.075, cloth=cloths[1],
                     stripes=5, stripe_mat=cloths[0])
    # awning with front poles
    lm.awning(tag + '_awn', m, coll, x0 + 0.008, x1 - 0.008, y1,
              d + 0.010, h + 0.075, h + 0.010, cloth_mats=cloths,
              poles=True, pole_bottom=0.0, strips=4, valance=True)
    # goods
    if food:
        # stacked bamboo steamers with white buns
        bx, by = 0.052, 0.004
        for k in range(3):
            cyl('%s_steam%d' % (tag, k), bx, by, 0.148 + k * 0.026,
                0.148 + (k + 1) * 0.026, 0.034,
                m['straw'] if k % 2 else m['wood_light'], coll, verts=14)
        cyl(tag + '_steamlid', bx, by, 0.226, 0.234, 0.037, m['straw'],
            coll, verts=14)
        pl.ellipsoid(tag + '_steamknob', bx, by, 0.240, 0.010, 0.010,
                     0.008, m['wood'], coll, seg=8)
        for k in range(7):
            a = 2.0 * math.pi * k / 7.0
            pl.ellipsoid('%s_bun%d' % (tag, k), bx + math.cos(a) * 0.024,
                         by + math.sin(a) * 0.024, 0.236, 0.011, 0.011,
                         0.009, m['white'], coll, seg=8)
        lm.goods_cluster(tag + '_goods', m, coll, -0.030, 0.000, 0.148,
                         scale=0.78, seed=goods_seed)
    else:
        lm.goods_cluster(tag + '_goods', m, coll, 0.0, 0.000, 0.148,
                         scale=0.85, seed=goods_seed)
        # extra cloth rolls in bright festival colours
        for k, mat in enumerate((m['cloth_red'], m['awning_blue'],
                                 m['silk'])):
            cyl('%s_roll%d' % (tag, k), 0.052, -0.012 + 0.012 * k, 0.148,
                0.175, 0.016, mat, coll, verts=12)
    # one hanging lantern at the outer front corner
    lx = lantern_side * (w / 2.0 - 0.022)
    pl.lantern('%s_lan' % tag, m, coll, lx, -0.046, h + 0.010, r=0.026,
               tassel=0.036)
    cap.transform(dx=x, dy=y, dz=z0)


def _watchtower(tag, m, coll, x, y, z0, half=0.062, shaft_top=0.60,
                deck_z=0.66):
    """Brick watchtower with an open timber lookout and a bronze bell."""
    # brick shaft with battered base
    boxb(tag + '_foot', x - half - 0.014, x + half + 0.014,
         y - half - 0.014, y + half + 0.014, z0, z0 + 0.050,
         m['stone_dark'], coll)
    boxb(tag + '_body', x - half, x + half, y - half, y + half, z0 + 0.045,
         shaft_top, m['brick_cold'], coll)
    # corner quoins
    for sx in (-1, 1):
        for sy in (-1, 1):
            px = x + sx * (half - 0.006)
            py = y + sy * (half - 0.006)
            boxb('%s_quoin%d%d' % (tag, sx, sy), px - 0.010, px + 0.010,
                 py - 0.010, py + 0.010, z0 + 0.060, shaft_top - 0.005,
                 m['brick_grey'], coll)
    # masonry courses
    zz = z0 + 0.12
    k = 0
    while zz < shaft_top - 0.03:
        boxb('%s_crs%d' % (tag, k), x - half - 0.004, x + half + 0.004,
             y - half - 0.004, y + half + 0.004, zz, zz + 0.008,
             m['brick_cold_dark'], coll)
        zz += 0.085
        k += 1
    # arrow slits on the front and on the visible left side
    for i, sz in enumerate((0.230, 0.360, 0.485)):
        boxb('%s_slitF%d' % (tag, i), x - 0.012, x + 0.012,
             y - half - 0.006, y - half + 0.004, sz, sz + 0.070,
             m['black'], coll)
        boxb('%s_slitS%d' % (tag, i), x - half - 0.006, x - half + 0.004,
             y - 0.014, y + 0.014, sz, sz + 0.070, m['black'], coll)
    # corbelled brick bands and timber gallery deck
    boxb(tag + '_cor1', x - half - 0.010, x + half + 0.010,
         y - half - 0.010, y + half + 0.010, shaft_top - 0.010,
         shaft_top + 0.012, m['brick_cold_dark'], coll)
    boxb(tag + '_cor2', x - half - 0.026, x + half + 0.026,
         y - half - 0.026, y + half + 0.026, shaft_top + 0.012,
         shaft_top + 0.034, m['brick_grey'], coll)
    boxb(tag + '_deck', x - half - 0.048, x + half + 0.048,
         y - half - 0.048, y + half + 0.048, shaft_top + 0.034, deck_z,
         m['wood'], coll)
    boxb(tag + '_decktrim', x - half - 0.054, x + half + 0.054,
         y - half - 0.054, y + half + 0.054, deck_z - 0.010, deck_z,
         m['wood_light'], coll)
    # open lookout pavilion
    pav_hw = half * 1.10
    cap = Capture(coll)
    lm.open_pavilion(m, coll, tag + '_pav', deck_z, pav_hw, pav_hw, 0.110,
                     bays_x=3, bays_y=2, roof_kind='hip',
                     roof_over=0.075, roof_rise=0.105,
                     roof_mat=m['roof_dark'], rib_mat=m['roof'],
                     ridge_mat=m['ridge'], rail=True, rail_gap=0.050,
                     finial_scale=0.70, beasts=False, dg=True)
    cap.transform(dx=x, dy=y)
    # alarm bell under the lookout roof
    pl.limb(tag + '_bellcord', (x, y, 0.900), (x, y, 0.842), 0.0035,
            0.0035, m['iron'], coll, verts=5)
    cone(tag + '_bell', x, y, 0.790, 0.842, 0.034, m['bronze'], coll,
         verts=14)
    pl.ellipsoid(tag + '_bellrim', x, y, 0.788, 0.034, 0.034, 0.008,
                 m['gold'], coll, seg=12)
    pl.ellipsoid(tag + '_bellcl', x, y, 0.774, 0.010, 0.010, 0.016,
                 m['iron'], coll, seg=8)
    # a small timber ladder leaning on the shaft's left face
    for sy in (-1, 1):
        pl.limb('%s_lad%d' % (tag, sy), (x - half - 0.075, y + sy * 0.020,
                                         z0 + 0.080),
                (x - half + 0.004, y + sy * 0.020, shaft_top - 0.020),
                0.006, 0.006, m['wood'], coll, verts=6)
    for i in range(6):
        t = (i + 0.5) / 6.0
        lx = x - half - 0.075 + 0.079 * t
        lz = z0 + 0.080 + (shaft_top - 0.020 - (z0 + 0.080)) * t
        boxb('%s_ladr%d' % (tag, i), lx - 0.006, lx + 0.006,
             y - 0.026, y + 0.026, lz - 0.005, lz + 0.005,
             m['wood_light'], coll)


def _ring_knocker(tag, m, coll, x, y, z, r=0.017, mat=None):
    mat = mat or m['iron']
    pl.ellipsoid(tag + '_plate', x, y + 0.006, z, r * 0.95, 0.007,
                 r * 0.95, mat, coll, seg=12)
    for k in range(10):
        a = 2.0 * math.pi * k / 10.0
        pl.ellipsoid('%s_ring%d' % (tag, k), x + math.cos(a) * r, y,
                     z + math.sin(a) * r, 0.0055, 0.005, 0.0055, mat, coll,
                     seg=8)


def _bucket(tag, m, coll, x, y, z, r=0.030, h=0.062):
    cyl(tag, x, y, z, z + h, r, m['wood'], coll, verts=14)
    cyl(tag + '_b', x, y, z + h - 0.010, z + h + 0.002, r * 1.07,
        m['wood_light'], coll, verts=14)
    cyl(tag + '_w', x, y, z + h - 0.016, z + h - 0.008, r * 0.86,
        m['water'], coll, verts=14)
    pl.limb(tag + '_h', (x - r * 0.9, y, z + h), (x + r * 0.9, y, z + h),
            0.004, 0.004, m['wood_light'], coll, verts=5)


def _entry_gate(tag, m, coll, x, y, z0, w=0.300, h=0.255):
    """Light two-post station gate with a gently curved top beam."""
    cap = Capture(coll)
    for sx in (-1, 1):
        px = sx * w / 2.0
        boxb('%s_base%d' % (tag, sx), px - 0.028, px + 0.028, -0.028,
             0.028, 0.0, 0.024, m['stone_dark'], coll)
        boxb('%s_post%d' % (tag, sx), px - 0.014, px + 0.014, -0.014,
             0.014, 0.024, h, m['wood'], coll)
        boxb('%s_band%d' % (tag, sx), px - 0.019, px + 0.019, -0.019,
             0.019, h - 0.040, h - 0.020, m['wood_light'], coll)
        # carved bracket under the top beam
        bx0 = px - sx * 0.060
        bx1 = px - sx * 0.014
        prism_xz('%s_br%d' % (tag, sx), 0.0, 0.020,
                 [(min(bx0, bx1), h - 0.075), (max(bx0, bx1), h - 0.075),
                  (max(bx0, bx1), h + 0.006), (min(bx0, bx1), h - 0.020)],
                 m['wood_light'], coll)
        pl.ellipsoid('%s_fin%d' % (tag, sx), px, 0.0, h + 0.030, 0.014,
                     0.014, 0.018, m['gold'], coll, seg=10)
    pts = [(-w / 2.0 - 0.030, 0.0, h + 0.004),
           (-w / 2.0, 0.0, h + 0.018),
           (-w / 4.0, 0.0, h + 0.025),
           (0.0, 0.0, h + 0.027),
           (w / 4.0, 0.0, h + 0.025),
           (w / 2.0, 0.0, h + 0.018),
           (w / 2.0 + 0.030, 0.0, h + 0.004)]
    v3.sweep_bar(tag + '_beam', pts, 0.028, 0.032, m['wood'], coll)
    boxb(tag + '_lbeam', -w / 2.0, w / 2.0, -0.012, 0.012, h * 0.64,
         h * 0.64 + 0.022, m['wood_light'], coll)
    # two small lanterns hanging from the upper beam
    for sx in (-1, 1):
        pl.lantern('%s_lan%d' % (tag, sx), m, coll, sx * (w / 2.0 - 0.060),
                   0.0, h + 0.002, r=0.023, tassel=0.032)
    cap.transform(dx=x, dy=y, dz=z0)


# ---------------------------------------------------------------------------
# 1. 驿站 (start)
# ---------------------------------------------------------------------------

def build_start(coll):
    m = M()
    tag = 'st'
    pl.stone_platform(tag, m, coll, 0.340, -0.055, 0.340, z=0.045,
                      step_w=0.170, step_cx=0.020)
    # the main station hall at the back
    _hall(tag + '_h', m, coll, 0.020, 0.215, 0.045, 0.210, 0.090, 0.400,
          bays=5, roof_kind='xieshan', roof_over_x=0.130, roof_over_y=0.130,
          roof_rise=0.220, plaque_on=True, side_windows=2, beasts=True)
    # light two-post station gate at the front (the hall stays readable)
    _entry_gate(tag + '_gate', m, coll, 0.020, -0.022, 0.045, w=0.300,
                h=0.255)
    # courier's cargo and the tall station banner on the left
    pl.banner_with_trim(tag + '_flag', m, coll, -0.305, -0.030, 0.045,
                        height=0.750, width=0.070, cloth=m['cloth_red'],
                        trim=m['gold'], hh=0.220)
    pl.stack_sacks(tag + '_sacks', m, coll, -0.225, 0.030, 0.045, rows=2,
                   cols=2, r=0.045)
    pl.barrel(tag + '_barrel', m, coll, -0.295, 0.100, 0.045, r=0.038,
              h=0.100)
    pl.hay_bale(tag + '_hay', m, coll, -0.120, 0.085, 0.045, w=0.130,
                d=0.085, h=0.075, rz=0.0)
    # a saddled pack horse waiting at the right
    pl.horse(tag + '_horse', m, coll, 0.255, 0.045, 0.045, rz=math.pi,
             scale=0.880, pack=True)
    # small loads by the horse
    pl.crate(tag + '_crate', m, coll, 0.292, 0.065, 0.045, s=0.068,
             rz=0.15)
    _shift_y(coll, -0.140)
    return


# ---------------------------------------------------------------------------
# 2. 税关 (tax)
# ---------------------------------------------------------------------------

def build_tax(coll):
    m = M()
    tag = 'tx'
    pl.stone_platform(tag, m, coll, 0.370, -0.050, 0.340, z=0.045,
                      step_w=0.180, step_cx=0.0)
    # central two-storey gate tower with green glazed tiles
    z_r1, z_r2 = lm.tower_building(
        m, coll, tag + '_tw', 0.0, 0.190, 0.045, hw=0.155, hd=0.085,
        lower_wall=0.255, lower_rise=0.090, lower_over_x=0.100,
        lower_over_y=0.085, upper_hw=0.095, upper_hd=0.052, upper_vis=0.155,
        upper_rise=0.150, upper_over_x=0.090, upper_over_y=0.080,
        lower_bays=3, upper_bays=3, roof_kind='xieshan',
        roof_mat=m['roof_green'], rib_mat=m['roof_green_rib'],
        ridge_mat=m['gold'], plaque_on=True, upper_plaque=True)
    # flanking offices
    _hall(tag + '_wl', m, coll, -0.280, 0.180, 0.045, 0.085, 0.075, 0.220,
          bays=3, roof_kind='gable', roof_over_x=0.090, roof_over_y=0.090,
          roof_rise=0.100, plaque_on=False, side_windows=1)
    _hall(tag + '_wr', m, coll, 0.280, 0.180, 0.045, 0.085, 0.075, 0.220,
          bays=3, roof_kind='gable', roof_over_x=0.090, roof_over_y=0.090,
          roof_rise=0.100, plaque_on=False, side_windows=1)
    # tax counters: ledgers on the left, abacus on the right
    pl.abacus_table(tag + '_deskL', m, coll, -0.145, 0.005, 0.045, rz=0.0,
                    scale=0.80, ledger=True, abacus=False, seal=True)
    pl.abacus_table(tag + '_deskR', m, coll, 0.145, 0.005, 0.045, rz=0.0,
                    scale=0.80, ledger=True, abacus=True, seal=True)
    # tax barrier across the entrance
    for sx in (-1, 1):
        boxb('%s_bpost%d' % (tag, sx), sx * 0.192 - 0.010,
             sx * 0.192 + 0.010, 0.062, 0.082, 0.045, 0.245, m['wood'],
             coll)
        boxb('%s_bpostb%d' % (tag, sx), sx * 0.192 - 0.018,
             sx * 0.192 + 0.018, 0.054, 0.090, 0.045, 0.075,
             m['stone_dark'], coll)
        pl.ellipsoid('%s_bcap%d' % (tag, sx), sx * 0.192, 0.072, 0.258,
                     0.017, 0.017, 0.016, m['gold'], coll, seg=10)
    segs = 8
    for i in range(segs):
        xa = -0.180 + 0.360 * i / segs
        xb = -0.180 + 0.360 * (i + 1) / segs
        boxb('%s_bar%d' % (tag, i), xa, xb, 0.066, 0.078, 0.198, 0.224,
             m['cloth_red'] if i % 2 == 0 else m['cloth'], coll)
    # official strongbox and balance scale
    pl.strongbox(tag + '_box', m, coll, -0.305, 0.048, 0.045, rz=0.25,
                 scale=0.82)
    pl.balance_scale(tag + '_scale', m, coll, 0.300, 0.045, 0.045,
                     scale=0.90)
    # two tall red banners at the front corners
    for sx, tagx in ((-1, 'L'), (1, 'R')):
        pl.banner_with_trim('%s_flag%s' % (tag, tagx), m, coll, sx * 0.312,
                            -0.025, 0.045, height=0.600, width=0.066,
                            cloth=m['cloth_red'], trim=m['gold'], hh=0.200)
    # lanterns under the upper eave of the tower
    z_e2 = z_r2 - 0.150
    for sx in (-1, 1):
        pl.lantern('%s_lan%d' % (tag, sx), m, coll, sx * 0.080, 0.092,
                   z_e2 - 0.010, r=0.026, tassel=0.036)
    _shift_y(coll, -0.135)
    return


# ---------------------------------------------------------------------------
# 3. 监牢 (jail)
# ---------------------------------------------------------------------------

def build_jail(coll):
    m = M()
    tag = 'jl'
    pl.stone_platform(tag, m, coll, 0.350, -0.055, 0.340, z=0.045,
                      step_w=0.180, step_cx=0.0, base_mat=m['stone_dark'],
                      top_mat=m['stone'], cap_mat=m['stone_dark'])
    x, y = 0.0, 0.200
    hw, hd = 0.260, 0.115
    z0, z1 = 0.045, 0.365
    # main cellar block, grey brick
    boxb(tag + '_body', x - hw, x + hw, y - hd, y + hd, z0, z1,
         m['brick_cold'], coll)
    boxb(tag + '_base', x - hw - 0.010, x + hw + 0.010, y - hd - 0.010,
         y + hd + 0.010, z0, z0 + 0.040, m['stone_dark'], coll)
    # horizontal masonry bands
    for k, zz in enumerate((0.100, 0.190, 0.275, 0.335)):
        boxb('%s_crs%d' % (tag, k), x - hw - 0.003, x + hw + 0.003,
             y - hd - 0.003, y + hd + 0.003, zz, zz + 0.010,
             m['brick_cold_dark'], coll)
    # corner pilasters
    for sx in (-1, 1):
        for sy in (-1, 1):
            px = x + sx * (hw - 0.006)
            py = y + sy * (hd - 0.006)
            boxb('%s_quoin%d%d' % (tag, sx, sy), px - 0.012, px + 0.012,
                 py - 0.012, py + 0.012, z0 + 0.045, z1 - 0.010,
                 m['brick_grey'], coll)
        # front buttresses
        boxb('%s_butt%d' % (tag, sx), sx * 0.235 - 0.020, sx * 0.235 + 0.020,
             y - hd - 0.020, y - hd + 0.008, z0, 0.290,
             m['brick_grey_dark'], coll)
        boxb('%s_buttb%d' % (tag, sx), sx * 0.235 - 0.028,
             sx * 0.235 + 0.028, y - hd - 0.028, y - hd + 0.008, z0, 0.070,
             m['stone_dark'], coll)
    fy = y - hd  # front wall plane (0.085)
    # heavy double doors, stone frame
    for k, sxx in enumerate((-1, 1)):
        boxb('%s_jamb%d' % (tag, k), sxx * 0.098 - 0.030,
             sxx * 0.098 + 0.030, fy - 0.030, fy + 0.006, z0, 0.325,
             m['stone_dark'], coll)
        boxb('%s_jambc%d' % (tag, k), sxx * 0.098 - 0.022,
             sxx * 0.098 + 0.022, fy - 0.036, fy + 0.006, 0.300, 0.330,
             m['stone'], coll)
    boxb(tag + '_lintel', -0.132, 0.132, fy - 0.038, fy + 0.008, 0.300,
         0.338, m['stone'], coll)
    boxb(tag + '_lintel2', -0.150, 0.150, fy - 0.046, fy + 0.008, 0.322,
         0.344, m['stone_dark'], coll)
    # door leaves
    for k, sxx in enumerate((-1, 1)):
        xa, xb = (-0.088, -0.005) if sxx < 0 else (0.005, 0.088)
        boxb('%s_leaf%d' % (tag, k), xa, xb, fy - 0.020, fy + 0.004,
             z0 + 0.002, 0.296, m['wood_light'], coll)
        # vertical plank joints
        for j in range(3):
            bx = xa + (xb - xa) * (j + 1) / 4.0
            boxb('%s_plank%d%d' % (tag, k, j), bx - 0.0025, bx + 0.0025,
                 fy - 0.023, fy - 0.018, z0 + 0.012, 0.290,
                 m['wood'], coll)
        # iron bands
        for j, zz in enumerate((0.090, 0.145, 0.200, 0.255)):
            boxb('%s_band%d%d' % (tag, k, j), xa, xb, fy - 0.028,
                 fy - 0.018, zz - 0.010, zz + 0.010, m['iron'], coll)
        # studs
        for j in range(5):
            sx0 = xa + (xb - xa) * (j + 0.5) / 5.0
            for zz in (0.075, 0.118, 0.163, 0.208, 0.252, 0.282):
                pl.ellipsoid('%s_stud%d%d%d' % (tag, k, j, int(zz * 1000)),
                             sx0, fy - 0.030, zz, 0.0075, 0.0045, 0.0075,
                             m['iron_hi'], coll, seg=8)
        # ring knocker
        _ring_knocker('%s_knock%d' % (tag, k), m, coll,
                      sxx * 0.035, fy - 0.034, 0.158)
    # central iron strap and heavy locking bar
    boxb(tag + '_cstrap', -0.008, 0.008, fy - 0.029, fy - 0.017, 0.070,
         0.290, m['iron'], coll)
    boxb(tag + '_lbar', -0.118, 0.118, fy - 0.044, fy - 0.030, 0.188,
         0.212, m['wood_light'], coll)
    for sx in (-1, 1):
        boxb('%s_lbbracket%d' % (tag, sx), sx * 0.112 - 0.016,
             sx * 0.112 + 0.016, fy - 0.048, fy - 0.020, 0.174, 0.226,
             m['iron'], coll)
    # barred windows, left and right
    for sx, sfx in ((-1, 'L'), (1, 'R')):
        pl.iron_bar_window('%s_win%s' % (tag, sfx), m, coll, sx * 0.190,
                           fy - 0.004, 0.178, 0.288, 0.092, bars=5,
                           mat=m['iron'], dark=m['black'])
        pl.iron_bar_window('%s_vent%s' % (tag, sfx), m, coll, sx * 0.190,
                           fy - 0.004, 0.316, 0.356, 0.044, bars=2,
                           mat=m['iron'], dark=m['black'])
    # window on the visible left side
    wx, wy0, wy1 = x - hw, 0.135, 0.225
    boxb(tag + '_swin', wx - 0.007, wx + 0.004, wy0, wy1, 0.180, 0.290,
         m['black'], coll)
    for k in range(4):
        by = wy0 + (wy1 - wy0) * (k + 0.5) / 4.0
        boxb('%s_swinbar%d' % (tag, k), wx - 0.014, wx - 0.006, by - 0.006,
             by + 0.006, 0.170, 0.300, m['iron'], coll)
    for k, zz in enumerate((0.205, 0.265)):
        boxb('%s_swinh%d' % (tag, k), wx - 0.014, wx - 0.006, wy0, wy1,
             zz - 0.005, zz + 0.005, m['iron'], coll)
    boxb(tag + '_swinsill', wx - 0.020, wx + 0.006, wy0 - 0.012,
         wy1 + 0.012, 0.162, 0.180, m['stone_dark'], coll)
    # blank plaque above the door
    plaque(tag + '_plq', 0.0, fy - 0.046, 0.342, 0.170, 0.058, m, coll,
           lit=m['wall_warm'])
    # eave corbels and a dark hip-and-gable roof
    boxb(tag + '_corb1', x - hw - 0.012, x + hw + 0.012, y - hd - 0.012,
         y + hd + 0.012, z1 - 0.006, z1 + 0.014, m['brick_cold_dark'], coll)
    boxb(tag + '_corb2', x - hw - 0.026, x + hw + 0.026, y - hd - 0.026,
         y + hd + 0.026, z1 + 0.014, z1 + 0.036, m['brick_grey'], coll)
    v3.hip_roof(tag + '_roof', hw + 0.105, hd + 0.105, 0.415, 0.600,
                0.014, 1.35, m, coll, ridge=True, chiwei=True, beasts=False,
                rib_count=11, side_count=7, roof_mat=m['roof_dark'],
                tile_mat=m['roof'], ridge_mat=m['ridge'])
    # watchtower at the back-left corner
    _watchtower(tag + '_tw', m, coll, -0.285, 0.285, 0.045, half=0.062,
                shaft_top=0.600, deck_z=0.660)
    # stone threshold and two bollards with a slack iron chain
    boxb(tag + '_thresh', -0.140, 0.140, fy - 0.050, fy + 0.002, z0,
         z0 + 0.016, m['stone'], coll)
    for sx in (-1, 1):
        cyl('%s_boll%d' % (tag, sx), sx * 0.185, 0.020, z0, z0 + 0.120,
            0.024, m['stone'], coll, verts=12)
        pl.ellipsoid('%s_bollc%d' % (tag, sx), sx * 0.185, 0.020,
                     z0 + 0.132, 0.030, 0.030, 0.030, m['stone_dark'], coll,
                     seg=12)
    pl.chain(tag + '_chain', m, coll,
             [(-0.185, 0.020, z0 + 0.090), (-0.095, 0.020, z0 + 0.048),
              (0.0, 0.020, z0 + 0.036), (0.095, 0.020, z0 + 0.048),
              (0.185, 0.020, z0 + 0.090)], r=0.007, links=17,
             mat=m['iron'], link_len=0.017)
    # cold blue official banner on the right
    pl.banner_with_trim(tag + '_flag', m, coll, 0.300, -0.022, 0.045,
                        height=0.500, width=0.064, cloth=m['cloth_blue'],
                        trim=m['gold'], hh=0.170)
    _shift_y(coll, -0.095)
    return


# ---------------------------------------------------------------------------
# 4. 庙会 (event)
# ---------------------------------------------------------------------------

def build_event(coll):
    m = M()
    tag = 'ev'
    pl.stone_platform(tag, m, coll, 0.320, -0.065, 0.340, z=0.045,
                      step_w=0.170, step_cx=0.0)
    # shrine hall at the back
    _hall(tag + '_h', m, coll, 0.0, 0.210, 0.045, 0.155, 0.075, 0.300,
          bays=3, roof_kind='xieshan', roof_over_x=0.105, roof_over_y=0.105,
          roof_rise=0.170, plaque_on=True, side_windows=1, beasts=True)
    shrine_z_e = 0.045 + 0.300 + 0.050
    # red carpet with gold borders
    boxb(tag + '_carpet', -0.058, 0.058, -0.050, 0.110, 0.0462, 0.0472,
         m['cloth_red'], coll)
    for sx in (-1, 1):
        boxb('%s_carpetb%d' % (tag, sx), sx * 0.064 - 0.005,
             sx * 0.064 + 0.005, -0.050, 0.110, 0.0462, 0.0474, m['gold'],
             coll)
    # two market stalls
    _stall(tag + '_stL', m, coll, -0.235, 0.0, 0.045, w=0.185, d=0.100,
           h=0.220, cloths=[m['cloth_red'], m['cloth']], lantern_side=-1,
           goods_seed=1, food=False)
    _stall(tag + '_stR', m, coll, 0.235, 0.0, 0.045, w=0.185, d=0.100,
           h=0.220, cloths=[m['awning_blue'], m['cloth']], lantern_side=1,
           goods_seed=2, food=True)
    # incense burner in the court (the detailed generic censer, scaled to fit)
    cap = Capture(coll)
    pv.build_incense_burner(coll)
    cap.transform(dx=0.0, dy=0.030, dz=0.045, scale=0.600)
    # two red lanterns under the shrine eave
    for sx in (-1, 1):
        pl.lantern('%s_lan%d' % (tag, sx), m, coll, sx * 0.165, 0.058,
                   shrine_z_e - 0.004, r=0.027, tassel=0.038)
    # three incense sticks on the shrine porch
    for k, dx in enumerate((-0.020, 0.0, 0.020)):
        pl.limb('%s_inc%d' % (tag, k), (dx, 0.105, 0.050),
                (dx + 0.004 * (k - 1), 0.105, 0.140), 0.0035, 0.002,
                m['wood'], coll, verts=5)
        pl.ellipsoid('%s_inctip%d' % (tag, k), dx + 0.004 * (k - 1),
                     0.105, 0.140, 0.006, 0.006, 0.006, m['lantern_hi'],
                     coll, seg=8)
    # two tall festival banner poles with a sagging string of pennants
    for sx, tagx, cloth in ((-1, 'L', m['cloth_red']),
                            (1, 'R', m['cloth_red'])):
        pl.banner_with_trim('%s_flag%s' % (tag, tagx), m, coll, sx * 0.290,
                            0.125, 0.045, height=0.700, width=0.070,
                            cloth=cloth, trim=m['gold'], hh=0.200)
    pl.pennant_string(tag + '_bunting', m, coll, -0.290, 0.290, 0.125,
                      0.745, 0.745, sag=0.045, flags=12, flag_w=0.042,
                      flag_h=0.058,
                      colors=[m['cloth_red'], m['awning_blue'], m['cloth'],
                              m['leaf4'], m['silk'], m['pink']])
    # little stacks of festival goods by the steps (outside the stalls)
    pl.stack_sacks(tag + '_sacks', m, coll, -0.300, 0.095, 0.045, rows=1,
                   cols=2, r=0.038)
    _shift_y(coll, -0.120)
    return


# ---------------------------------------------------------------------------
# dispatch
# ---------------------------------------------------------------------------

CORNER_BUILDERS = {
    'start': build_start,
    'tax': build_tax,
    'jail': build_jail,
    'event': build_event,
}


def build(kind, coll):
    return CORNER_BUILDERS[kind](coll)
