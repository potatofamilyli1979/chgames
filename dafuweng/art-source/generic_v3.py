# -*- coding: utf-8 -*-
"""Generic L1-L4 Chang'an building assets (shop / tower / temple / major)
built on the v3 detailed Tang kit. Sample output names follow the old
changan-{type}-L{1..4}.png convention when exported.
"""
import math
import buildings_v3 as v3
import landmarks_v3 as lm
from buildings_v3 import (box, boxb, cyl, sphere, story, gable_roof,
                          xieshan_roof, hip_roof, pyramid_roof, plaque,
                          banner, pennant, balustrade, balustrade_y, column,
                          steps, front_door)

M = v3.mats


# ---------------------------------------------------------------------------
# generic shop
# ---------------------------------------------------------------------------

def build_shop(L, coll):
    m = M()
    awning_mats = [m['cloth'], m['awning_blue'], m['cloth'], m['awning_red']]
    if L == 1:
        px, y0, y1 = 0.21, -0.22, 0.16
        lm.terrace_base(m, coll, 'shop', px, y0, y1)
        lm.shop_unit(m, coll, 'shop', 0.0, 0.03, 0.03, hw=0.18, hd=0.08,
                     wall_h=0.20, bays=3, roof_over=0.12, roof_rise=0.14,
                     roof_kind='gable', awning_on=True, goods=True,
                     banner_pole=True, plaque_on=True, awning_mats=awning_mats)
    elif L == 2:
        px, y0, y1 = 0.23, -0.20, 0.20
        lm.terrace_base(m, coll, 'shop', px, y0, y1)
        lm.shop_unit(m, coll, 'shop', 0.0, 0.06, 0.03, hw=0.20, hd=0.09,
                     wall_h=0.23, bays=3, roof_over=0.13, roof_rise=0.16,
                     roof_kind='gable', awning_on=True, goods=True,
                     banner_pole=True, plaque_on=True, awning_mats=awning_mats)
    elif L == 3:
        px, y0, y1 = 0.20, -0.21, 0.20
        lm.terrace_base(m, coll, 'shop', px, y0, y1)
        lm._tower_plinth(m, coll, 'shop_tw', 0.0, 0.04, 0.18, 0.10, 0.03, 0.06)
        lm.tower_building(m, coll, 'shop_tw', 0.0, 0.04, 0.06, 0.16, 0.08,
                          0.22, 0.08, 0.12, 0.11, 0.09, 0.045, 0.18, 0.16,
                          0.115, 0.105, lower_bays=3, upper_bays=3,
                          roof_kind='xieshan', roof_mat=m['roof'],
                          rib_mat=m['roof_rib'], ridge_mat=m['gold'],
                          plaque_on=True, awning_on=True, goods=True,
                          banner_pole=True, awning_mats=awning_mats)
    else:
        px, y0, y1 = 0.22, -0.20, 0.23
        lm.terrace_base(m, coll, 'shop', px, y0, y1)
        lm._tower_plinth(m, coll, 'shop_tw', 0.0, 0.06, 0.20, 0.11, 0.03, 0.06)
        lm.tower_building(m, coll, 'shop_tw', 0.0, 0.06, 0.06, 0.18, 0.09,
                          0.24, 0.09, 0.13, 0.12, 0.10, 0.05, 0.20, 0.18,
                          0.12, 0.11, lower_bays=3, upper_bays=3,
                          roof_kind='xieshan', roof_mat=m['roof'],
                          rib_mat=m['roof_rib'], ridge_mat=m['gold'],
                          plaque_on=True, awning_on=True, goods=True,
                          banner_pole=True, awning_mats=awning_mats)
    return


# ---------------------------------------------------------------------------
# generic square pavilion tower (2 or 3 tiers, gold ridge + finial)
# ---------------------------------------------------------------------------

def _square_tower(m, coll, tag, base_half, base_h, tiers, roof_mat, rib_mat,
                  ridge_mat, rail=False, finial_scale=0.85):
    """tiers = list of dicts; the last dict uses top_over/top_rise."""
    lm.palace_platform(m, coll, tag + '_p', base_half, base_half, base_h,
                       margin=0.012, rail=False, waist=True)
    wc = 0.110
    count = max(2, int(round(base_h / 0.035)))
    lm.grand_stairs(tag + '_step', m, coll, -base_half - 0.004, base_h, wc=wc,
                    ws=0.0, gap=0.0, count=count, depth=0.040, cheek_h=0.055,
                    cheek_t=0.013, lane_walls=True)
    if rail:
        lm.platform_rail(tag + '_rail', m, coll, base_half + 0.002,
                         base_half + 0.002, base_h, gap=wc, h=0.060)
    z = base_h
    n = len(tiers)
    for i, t in enumerate(tiers):
        hw = t['hw']
        wall = t['wall']
        door = (i == 0)
        z_e = story(m, coll, '%s_t%d' % (tag, i), hw, hw, z, z, wall, bays=3,
                    door=door, door_w=None, windows=True, side_windows=2,
                    wall_mat=m['wall'], plaque_on=(i == 0), col_r=0.017,
                    dg_h=0.048, dg_depth=0.052, win_ratio=0.55,
                    bracket_pref=0.08)
        if i < n - 1:
            nxt = tiers[i + 1]['hw']
            lm.square_eave('%s_e%d' % (tag, i), hw + t['over'], nxt, z_e,
                           z_e + t['rise'], 0.016, 1.35, m, coll,
                           roof_mat=roof_mat, tile_mat=rib_mat,
                           ridge_mat=ridge_mat, ribs=True, rib_count=7,
                           hip_ridges=True, fascia=True)
            z = z_e + t['rise']
            lm.balcony(m, coll, '%s_b%d' % (tag, i), nxt, nxt, z, over=0.020,
                       rail=True, slab_mat=m['wood'], post_mat=m['pillar'],
                       rail_mat=m['wood'])
        else:
            pyramid_roof('%s_top' % tag, hw + t['top_over'],
                         hw + t['top_over'], z_e, z_e + t['top_rise'], 0.016,
                         1.35, m, coll, finial_scale=finial_scale,
                         roof_mat=roof_mat, tile_mat=rib_mat,
                         ridge_mat=ridge_mat, rib_count=7, side_count=7)
            z = z_e + t['top_rise']
    return z


def build_tower(L, coll):
    m = M()
    if L == 1:
        base_half, base_h = 0.145, 0.05
        tiers = [
            dict(hw=0.110, wall=0.18, over=0.090, rise=0.055),
            dict(hw=0.080, wall=0.15, top_over=0.085, top_rise=0.12),
        ]
        finial = 0.75
        rail = False
    elif L == 2:
        base_half, base_h = 0.160, 0.06
        tiers = [
            dict(hw=0.125, wall=0.23, over=0.100, rise=0.060),
            dict(hw=0.090, wall=0.18, top_over=0.095, top_rise=0.15),
        ]
        finial = 0.80
        rail = False
    elif L == 3:
        base_half, base_h = 0.180, 0.07
        tiers = [
            dict(hw=0.140, wall=0.23, over=0.110, rise=0.065),
            dict(hw=0.100, wall=0.17, over=0.095, rise=0.055),
            dict(hw=0.073, wall=0.13, top_over=0.095, top_rise=0.14),
        ]
        finial = 0.85
        rail = True
    else:
        base_half, base_h = 0.195, 0.08
        tiers = [
            dict(hw=0.155, wall=0.26, over=0.120, rise=0.070),
            dict(hw=0.112, wall=0.19, over=0.105, rise=0.060),
            dict(hw=0.082, wall=0.14, top_over=0.100, top_rise=0.16),
        ]
        finial = 0.90
        rail = True
    _square_tower(m, coll, 'tower', base_half, base_h, tiers, m['roof'],
                  m['roof_rib'], m['gold'], rail=rail, finial_scale=finial)
    return


BUILDERS = {
    'shop': build_shop,
    'tower': build_tower,
}


# ---------------------------------------------------------------------------
# generic temple
# ---------------------------------------------------------------------------

def build_temple(L, coll):
    m = M()
    if L == 1:
        px, by0, by1 = 0.22, -0.09, 0.40
        plat = dict(cy=0.08, pa=0.17, pb=0.070, ph=0.060)
        hall = dict(hw=0.15, hd=0.060, wall=0.20, single=True, rise=0.15)
        gate = None
        pagoda = dict(y=0.29, p=0.100, b0=0.085, stories=3)
        trees = [(-0.19, 0.34, 'pine', 0.28), (0.19, 0.34, 'pine', 0.28)]
        lanterns = [(-0.12, -0.075, 0.65), (0.12, -0.075, 0.65)]
    elif L == 2:
        px, by0, by1 = 0.24, -0.10, 0.44
        plat = dict(cy=0.09, pa=0.18, pb=0.072, ph=0.080)
        hall = dict(hw=0.16, hd=0.062, wall=0.22, lrise=0.07, lox=0.11,
                    loy=0.11, uhw=0.095, uhd=0.040, uvis=0.15, urise=0.13,
                    uox=0.115, uoy=0.10, single=False, rise=0.14)
        gate = dict(y=-0.06, hw=0.100, hd=0.033, wall=0.17)
        pagoda = dict(y=0.32, p=0.105, b0=0.090, stories=3)
        trees = [(-0.21, 0.38, 'pine', 0.30), (0.21, 0.38, 'pine', 0.30)]
        lanterns = [(-0.13, -0.075, 0.68), (0.13, -0.075, 0.68)]
    elif L == 3:
        px, by0, by1 = 0.26, -0.105, 0.48
        plat = dict(cy=0.10, pa=0.19, pb=0.076, ph=0.100)
        hall = dict(hw=0.17, hd=0.066, wall=0.24, lrise=0.08, lox=0.12,
                    loy=0.12, uhw=0.100, uhd=0.042, uvis=0.17, urise=0.15,
                    uox=0.12, uoy=0.11, single=False, rise=0.15)
        gate = dict(y=-0.065, hw=0.105, hd=0.034, wall=0.18)
        pagoda = dict(y=0.35, p=0.110, b0=0.095, stories=5)
        trees = [(-0.23, 0.43, 'pine', 0.32), (0.23, 0.43, 'pine', 0.32)]
        lanterns = [(-0.14, -0.085, 0.70), (0.14, -0.085, 0.70)]
    else:
        px, by0, by1 = 0.28, -0.11, 0.52
        plat = dict(cy=0.11, pa=0.20, pb=0.080, ph=0.110)
        hall = dict(hw=0.18, hd=0.070, wall=0.26, lrise=0.09, lox=0.12,
                    loy=0.12, uhw=0.108, uhd=0.045, uvis=0.18, urise=0.16,
                    uox=0.125, uoy=0.115, single=False, rise=0.15)
        gate = dict(y=-0.07, hw=0.110, hd=0.035, wall=0.19)
        pagoda = dict(y=0.38, p=0.115, b0=0.100, stories=5)
        trees = [(-0.25, 0.47, 'pine', 0.34), (0.25, 0.47, 'pine', 0.34)]
        lanterns = [(-0.14, -0.090, 0.72), (0.14, -0.090, 0.72)]
    lm.terrace_base(m, coll, 'temple', px, by0, by1)
    if gate:
        lm.shop_unit(m, coll, 'temple_gate', 0.0, gate['y'], 0.03, hw=gate['hw'],
                     hd=gate['hd'], wall_h=gate['wall'], bays=3, roof_over=0.09,
                     roof_rise=0.11, roof_kind='xieshan', awning_on=False,
                     goods=False, banner_pole=False, plaque_on=True,
                     roof_mat=m['roof'], rib_mat=m['roof_rib'],
                     ridge_mat=m['gold'])
    cap = lm.Capture(coll)
    lm.palace_platform(m, coll, 'temple_mp', plat['pa'], plat['pb'],
                       plat['ph'], margin=0.012, rail=False, waist=True)
    lm.platform_rail('temple_mp_rail', m, coll, plat['pa'] + 0.002,
                     plat['pb'] + 0.002, plat['ph'], gap=0.110, h=0.060)
    count = max(2, int(round(plat['ph'] / 0.035)))
    lm.grand_stairs('temple_step', m, coll, -plat['pb'] - 0.004, plat['ph'],
                    wc=0.110, ws=0.0, gap=0.0, count=count, depth=0.040,
                    cheek_h=0.055, cheek_t=0.013, lane_walls=True)
    if hall['single']:
        z_e = story(m, coll, 'temple_h', hall['hw'], hall['hd'], plat['ph'],
                    plat['ph'], hall['wall'], bays=5, door_w=None, windows=True,
                    side_windows=2, wall_mat=m['wall'], plaque_on=True)
        xieshan_roof('temple_h_roof', hall['hw'], hall['hd'],
                     hall['hw'] + 0.12, hall['hd'] + 0.11, z_e,
                     z_e + hall['rise'], 0.014, 1.35, m, coll, t1=0.48,
                     rg_ratio=0.60, chiwei=True, beasts=True,
                     roof_mat=m['roof'], tile_mat=m['roof_rib'],
                     ridge_mat=m['gold'], rib_count=9, side_count=7)
    else:
        lm.double_eave_hall(coll, 'temple_h', m, plat['ph'], hall['hw'],
                            hall['hd'], 5, hall['wall'], hall['lox'],
                            hall['loy'], hall['lrise'], hall['uhw'],
                            hall['uhd'], 3, hall['uvis'], hall['uox'],
                            hall['uoy'], hall['urise'], roof_mat=m['roof'],
                            rib_mat=m['roof_rib'], ridge_mat=m['gold'],
                            wall_mat=m['wall'], upper_beasts=True,
                            plaque_on=True, upper_kind='xieshan')
    cap.transform(dx=0.0, dy=plat['cy'])
    cap2 = lm.Capture(coll)
    b_list = [pagoda['b0'] - 0.005 * i for i in range(pagoda['stories'])]
    lm._pagoda_core(coll, 'temple_pg', b_list, body_h=0.078, eave_rise=0.038,
                    eave_over=0.072, lift=0.028, curve=1.0, top_over=0.082,
                    top_rise=0.078, spire_scale=0.60, platform_p=pagoda['p'],
                    platform_h=0.060, brick_mat=m['brick'],
                    cornice_mat=m['brick_dark'], open_every=2, door_w=0.058,
                    niche_w=0.043, bell_stories=(), rib_count=5, top_ribs=7,
                    eave_up=0.014, top_up=0.017, steps_on=False)
    cap2.transform(dx=0.0, dy=pagoda['y'])
    for i, (tx, ty, kind, h) in enumerate(trees):
        lm.tree('temple_t%d' % i, m, coll, tx, ty, z=0.03, h=h, kind=kind,
                scale=1.0)
    for i, (lx, ly, ls) in enumerate(lanterns):
        lm.stone_lantern('temple_lan%d' % i, m, coll, lx, ly, 0.03, scale=ls)
    return


# ---------------------------------------------------------------------------
# generic major hall (fallback / ordinary large landmark)
# ---------------------------------------------------------------------------

def build_major(L, coll):
    m = M()
    if L == 1:
        px, by0, by1 = 0.24, -0.10, 0.20
        plat = dict(cy=0.06, pa=0.19, pb=0.070, ph=0.080)
        hall = dict(hw=0.17, hd=0.060, wall=0.22, single=True, rise=0.18,
                    bays=5)
        rail = False
        flags = False
    elif L == 2:
        px, by0, by1 = 0.26, -0.11, 0.24
        plat = dict(cy=0.07, pa=0.21, pb=0.075, ph=0.120)
        hall = dict(hw=0.19, hd=0.066, wall=0.24, lrise=0.08, lox=0.13,
                    loy=0.13, uhw=0.115, uhd=0.042, uvis=0.17, urise=0.16,
                    uox=0.14, uoy=0.12, single=False, rise=0.16, bays=7)
        rail = True
        flags = False
    elif L == 3:
        px, by0, by1 = 0.28, -0.12, 0.28
        plat = dict(cy=0.08, pa=0.23, pb=0.080, ph=0.160)
        hall = dict(hw=0.21, hd=0.070, wall=0.26, lrise=0.09, lox=0.14,
                    loy=0.13, uhw=0.125, uhd=0.045, uvis=0.18, urise=0.17,
                    uox=0.145, uoy=0.125, single=False, rise=0.18, bays=7)
        rail = True
        flags = True
    else:
        px, by0, by1 = 0.30, -0.13, 0.32
        plat = dict(cy=0.09, pa=0.25, pb=0.090, ph=0.200)
        hall = dict(hw=0.23, hd=0.075, wall=0.28, lrise=0.10, lox=0.15,
                    loy=0.14, uhw=0.138, uhd=0.048, uvis=0.20, urise=0.20,
                    uox=0.155, uoy=0.135, single=False, rise=0.20, bays=7)
        rail = True
        flags = True
    lm.terrace_base(m, coll, 'major', px, by0, by1)
    cap = lm.Capture(coll)
    lm.palace_platform(m, coll, 'major_mp', plat['pa'], plat['pb'],
                       plat['ph'], margin=0.012, rail=False, waist=True)
    if rail:
        lm.platform_rail('major_rail', m, coll, plat['pa'] + 0.002,
                         plat['pb'] + 0.002, plat['ph'], gap=0.150, h=0.060)
    count = max(2, int(round(plat['ph'] / 0.040)))
    lm.grand_stairs('major_step', m, coll, -plat['pb'] - 0.004, plat['ph'],
                    wc=0.150, ws=0.0, gap=0.0, count=count, depth=0.045,
                    cheek_h=0.060, cheek_t=0.014, lane_walls=True)
    if hall['single']:
        z_e = story(m, coll, 'major_h', hall['hw'], hall['hd'], plat['ph'],
                    plat['ph'], hall['wall'], bays=5, door_w=None, windows=True,
                    side_windows=2, wall_mat=m['wall'], plaque_on=True)
        hip_roof('major_h_roof', hall['hw'] + 0.14, hall['hd'] + 0.13, z_e,
                 z_e + hall['rise'], 0.016, 1.35, m, coll, ridge=True,
                 chiwei=True, beasts=True, roof_mat=m['roof'],
                 tile_mat=m['roof_rib'], ridge_mat=m['gold'], rib_count=11,
                 side_count=9)
    else:
        lm.double_eave_hall(coll, 'major_h', m, plat['ph'], hall['hw'],
                            hall['hd'], hall['bays'], hall['wall'],
                            hall['lox'], hall['loy'], hall['lrise'],
                            hall['uhw'], hall['uhd'], 3, hall['uvis'],
                            hall['uox'], hall['uoy'], hall['urise'],
                            roof_mat=m['roof'], rib_mat=m['roof_rib'],
                            ridge_mat=m['gold'], wall_mat=m['wall'],
                            upper_beasts=True, plaque_on=True, upper_kind='hip')
    if flags:
        for sx in (-1, 1):
            lm.pennant('major_flag%d' % sx, sx * (plat['pa'] - 0.035),
                       -plat['pb'] + 0.035, plat['ph'], m, coll, h=0.38,
                       mat=m['cloth_red'])
    cap.transform(dx=0.0, dy=plat['cy'])
    return


BUILDERS['temple'] = build_temple
BUILDERS['major'] = build_major
