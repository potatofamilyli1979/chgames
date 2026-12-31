"""Parametric building builders v2 — gray-tile / light-wall style per user refs.

Frame: 192x224 final (render 768x896), anchor (96,206) = footprint center at z=0.
Clipping rule: z=0 geometry half-sum |x+y| <= 0.42 (front tip <= row 223).
Elevated parts (z>=0.10) may be wider (height compensates on screen).
Front face = blender -Y (screen right-bottom); side = blender -X.
"""
import bpy
import math
from mathutils import Vector


def _s2l(c):
    c = c / 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def get_mat(name, rgb, rough=0.92, metal=0.0):
    m = bpy.data.materials.get(name)
    if m is None:
        m = bpy.data.materials.new(name)
    m.use_nodes = True
    for nd in m.node_tree.nodes:
        if nd.bl_idname == 'ShaderNodeBsdfPrincipled':
            nd.inputs['Base Color'].default_value = (
                _s2l(rgb[0]), _s2l(rgb[1]), _s2l(rgb[2]), 1.0)
            nd.inputs['Roughness'].default_value = rough
            nd.inputs['Metallic'].default_value = metal
            break
    return m


def M():
    return {
        'roof': get_mat('b_roof', (92, 96, 104), 0.9),       # dark gray tile
        'roof_d': get_mat('b_roof_d', (74, 78, 86), 0.9),    # darker tile
        'gold': get_mat('b_ridge', (62, 66, 72), 0.9),       # ridge line (dark)
        'wall': get_mat('b_wall', (228, 226, 219), 0.95),    # light gray wall
        'wall_s': get_mat('b_wall_s', (214, 212, 205), 0.95),
        'wood': get_mat('b_wood', (92, 58, 38), 0.9),        # dark wood
        'pillar': get_mat('b_pillar', (148, 76, 52), 0.88),  # red-brown timber
        'base': get_mat('b_base', (204, 196, 172), 0.95),    # light stone
        'stone': get_mat('b_stone', (182, 178, 168), 0.95),
        'win': get_mat('b_win', (74, 50, 36), 0.9),
        'banner': get_mat('b_banner', (168, 72, 58), 0.9),
        'rail': get_mat('b_rail', (232, 229, 220), 0.95),    # white railing
    }


def box(name, cx, cy, z0, z1, sx, sy, mat, coll):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(cx, cy, (z0 + z1) / 2.0))
    o = bpy.context.active_object
    o.name = name
    o.scale = (sx, sy, max(z1 - z0, 0.001))
    o.data.materials.append(mat)
    _to_coll(o, coll)
    return o


def cyl(name, cx, cy, z0, z1, r, mat, coll, verts=16):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=verts, radius=r, depth=(z1 - z0), location=(cx, cy, (z0 + z1) / 2.0))
    o = bpy.context.active_object
    o.name = name
    o.data.materials.append(mat)
    _to_coll(o, coll)
    return o


def cone(name, cx, cy, z0, z1, r, mat, coll, verts=16):
    bpy.ops.mesh.primitive_cone_add(
        vertices=verts, radius1=r, radius2=0.0, depth=(z1 - z0),
        location=(cx, cy, (z0 + z1) / 2.0))
    o = bpy.context.active_object
    o.name = name
    o.data.materials.append(mat)
    _to_coll(o, coll)
    return o


def ball(name, cx, cy, cz, r, mat, coll, seg=12):
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=seg, ring_count=max(6, seg // 2), radius=r, location=(cx, cy, cz))
    o = bpy.context.active_object
    o.name = name
    o.data.materials.append(mat)
    _to_coll(o, coll)
    return o


def _to_coll(o, coll):
    for c in list(o.users_collection):
        c.objects.unlink(o)
    coll.objects.link(o)


def mesh_obj(name, verts, faces, mat, coll, flip_center=None):
    me = bpy.data.meshes.new(name + '_me')
    me.from_pydata(verts, [], faces)
    me.validate()
    me.update()
    if flip_center is not None:
        cx, cy, cz = flip_center
        for p in me.polygons:
            ctr = p.center
            to = Vector((cx - ctr.x, cy - ctr.y, cz - ctr.z))
            if p.normal.length > 1e-6 and p.normal.dot(to) > 0:
                p.flip()
    o = bpy.data.objects.new(name, me)
    coll.objects.link(o)
    o.data.materials.append(mat)
    return o


def hip_roof(name, w, d, z0, zr, over, up, mat, coll, ridge=None,
             ridge_r=0.32, finial=True, knob=True):
    """w,d = half extents of wall below; eave = w+over, d+over."""
    we, de = w + over, d + over
    rw = we * ridge_r
    C = [(-we, -de, z0 + up), (we, -de, z0 + up),
         (we, de, z0 + up), (-we, de, z0 + up)]
    Mm = [(0, -de, z0), (we, 0, z0), (0, de, z0), (-we, 0, z0)]
    R0 = (-rw, 0, zr)
    R1 = (rw, 0, zr)
    verts = C + Mm + [R0, R1]
    faces = [
        [0, 4, 1, 9, 8],
        [3, 8, 9, 2, 5],
        [0, 8, 3, 7],
        [1, 6, 2, 9],
    ]
    o = mesh_obj(name, verts, faces, mat, coll,
                 flip_center=(0, 0, (z0 + zr) / 2))
    if ridge is not None:
        box(name + '_ridge', 0, 0, zr - 0.01, zr + 0.045,
            rw * 2 + 0.05, 0.08, ridge, coll)
        if finial:
            ball(name + '_fin0', -rw, 0, zr + 0.045, 0.04, ridge, coll)
            ball(name + '_fin1', rw, 0, zr + 0.045, 0.04, ridge, coll)
        if knob:
            for i, (cx, cy, cz) in enumerate(C):
                ball(name + '_knob%d' % i, cx, cy, cz + 0.008, 0.035,
                     ridge, coll)
    return o


def story(wall_w, wall_d, z_base, wall_h, roof_over, roof_rise, up,
          mats, coll, tag, door=True, windows=True, pillars=False,
          rail_front=False, skirt=False):
    """Story: slim base slab -> walls -> details -> hip roof. Returns ridge z."""
    box(tag + '_base', 0, 0, z_base, z_base + 0.05,
        wall_w + 0.02, wall_d + 0.02, mats['base'], coll)
    z1 = z_base + 0.05 + wall_h
    box(tag + '_walls', 0, 0, z_base, z1, wall_w, wall_d, mats['wall'], coll)
    fy = -wall_d / 2 - 0.011
    if door:
        box(tag + '_door', 0.0, fy, z_base, z_base + wall_h * 0.66,
            wall_w * 0.26, 0.03, mats['wood'], coll)
        box(tag + '_lintel', 0.0, fy - 0.004,
            z_base + wall_h * 0.66, z_base + wall_h * 0.76,
            wall_w * 0.36, 0.035, mats['wood'], coll)
    if windows:
        for sx in (-1, 1):
            box(tag + '_winF%d' % sx, sx * wall_w * 0.31, fy,
                z_base + wall_h * 0.42, z_base + wall_h * 0.74,
                wall_w * 0.15, 0.03, mats['win'], coll)
        fx = -wall_w / 2 - 0.011
        box(tag + '_winS', fx, 0,
            z_base + wall_h * 0.42, z_base + wall_h * 0.74,
            0.03, wall_d * 0.22, mats['win'], coll)
        # window frames (lighter surround)
        for sx in (-1, 1):
            box(tag + '_winFr%d' % sx, sx * wall_w * 0.31, fy - 0.006,
                z_base + wall_h * 0.38, z_base + wall_h * 0.78,
                wall_w * 0.2, 0.02, mats['rail'], coll)
    if pillars:
        for px in (-1, 1):
            box(tag + '_pil%d' % px, px * (wall_w / 2 - 0.04), fy - 0.015,
                z_base, z1, 0.07, 0.07, mats['pillar'], coll)
    if rail_front:
        rz = z1
        box(tag + '_rail', 0, fy - 0.04, rz, rz + 0.055,
            wall_w + 0.06, 0.03, mats['rail'], coll)
        for i in range(4):
            rx = -wall_w / 2 + 0.04 + i * ((wall_w - 0.08) / 3)
            box(tag + '_railp%d' % i, rx, fy - 0.04, rz, rz + 0.08,
                0.028, 0.028, mats['rail'], coll)
    if skirt:
        hip_roof(tag + '_skirt', wall_w / 2, wall_d / 2,
                 z_base + wall_h * 0.55, z_base + wall_h * 0.55 + 0.09,
                 roof_over + 0.06, 0.05, mats['roof_d'], coll,
                 ridge=None, finial=False, knob=False)
    zr = z1 + roof_rise
    hip_roof(tag + '_roof', wall_w / 2, wall_d / 2, z1, zr,
             roof_over, up, mats['roof'], coll, ridge=mats['gold'])
    return zr


def steps(name, x, y_front, w, mats, coll, z_top=0.05):
    """Small front steps (kept within half-sum<=0.42 at z=0)."""
    box(name, x, y_front + 0.05, 0.0, z_top * 0.55, w, 0.1, mats['stone'], coll)
    box(name + '2', x, y_front + 0.11, 0.0, z_top, w * 0.8, 0.1,
        mats['stone'], coll)


def pennant(name, x, y, z0, mats, coll, h=0.7, banner_h=0.3):
    cyl(name + '_pole', x, y, z0, z0 + h, 0.018, mats['wood'], coll, verts=8)
    box(name + '_ban', x, y - 0.05, z0 + h - banner_h, z0 + h - 0.02,
        0.13, 0.025, mats['banner'], coll)
    ball(name + '_tip', x, y, z0 + h + 0.025, 0.028, mats['gold'], coll)


def signboard(name, x, y, z, w, h, mats, coll):
    box(name, x, y, z, z + h, w, 0.035, mats['wood'], coll)
    box(name + '_in', x, y - 0.022, z + 0.03, z + h - 0.03,
        w - 0.06, 0.025, mats['rail'], coll)


# ---------------- types (sizes respect z=0 half-sum <= 0.42) ----------------

def build_house(L, coll):
    m = M()
    if L == 1:
        story(0.42, 0.30, 0, 0.34, 0.15, 0.28, 0.08, m, coll, 'h')
    elif L == 2:
        story(0.46, 0.32, 0, 0.42, 0.16, 0.32, 0.09, m, coll, 'h')
        steps('h_step', 0, -0.16 - 0.05, 0.2, m, coll)
    elif L == 3:
        zr = story(0.44, 0.31, 0, 0.40, 0.14, 0.17, 0.08, m, coll, 'h1',
                   rail_front=True)
        story(0.31, 0.21, zr - 0.07, 0.28, 0.14, 0.26, 0.08, m, coll, 'h2',
              windows=True, door=False)
        steps('h_step', 0, -0.21, 0.2, m, coll)
    else:  # L4 platform + two-story
        box('h_plat', 0, 0, 0.0, 0.08, 0.48, 0.34, m['base'], coll)
        zr = story(0.42, 0.30, 0.08, 0.40, 0.14, 0.17, 0.08, m, coll, 'h1',
                   rail_front=True, pillars=True)
        story(0.30, 0.20, zr - 0.07, 0.30, 0.15, 0.28, 0.09, m, coll, 'h2',
              windows=True, door=False)
        steps('h_step', 0, -0.17 - 0.06, 0.22, m, coll, z_top=0.08)
    return


def build_shop(L, coll):
    m = M()
    if L == 1:
        story(0.40, 0.28, 0, 0.30, 0.14, 0.24, 0.07, m, coll, 's',
              windows=False)
        # awning over front (z-lifted, allowed wider)
        box('s_awn', 0, -0.30, 0.26, 0.32, 0.44, 0.24, m['roof_d'], coll)
        box('s_awnp', 0, -0.40, 0.0, 0.26, 0.4, 0.03, m['wood'], coll)
    elif L == 2:
        story(0.44, 0.30, 0, 0.38, 0.15, 0.28, 0.08, m, coll, 's')
        signboard('s_sign', 0, -0.165, 0.42, 0.3, 0.13, m, coll)
        steps('s_step', 0, -0.2, 0.18, m, coll)
    elif L == 3:
        zr = story(0.44, 0.30, 0, 0.38, 0.14, 0.16, 0.08, m, coll, 's1',
                   rail_front=True)
        story(0.31, 0.21, zr - 0.07, 0.28, 0.14, 0.26, 0.08, m, coll, 's2',
              windows=True, door=False)
        signboard('s_sign', 0, -0.165, 0.42, 0.32, 0.14, m, coll)
        pennant('s_flag', 0.28, -0.14, 0.0, m, coll, h=0.8, banner_h=0.32)
    else:
        zr = story(0.46, 0.31, 0, 0.40, 0.15, 0.16, 0.08, m, coll, 's1',
                   rail_front=True, pillars=True)
        story(0.33, 0.22, zr - 0.07, 0.30, 0.15, 0.28, 0.09, m, coll, 's2',
              windows=True, door=False)
        signboard('s_sign1', 0, -0.17, 0.44, 0.34, 0.15, m, coll)
        signboard('s_sign2', 0, -0.12, zr + 0.02, 0.26, 0.12, m, coll)
        pennant('s_flagL', -0.28, -0.13, 0.0, m, coll, h=0.85, banner_h=0.34)
        pennant('s_flagR', 0.28, -0.13, 0.0, m, coll, h=0.85, banner_h=0.34)
    return


def build_tower(L, coll):
    m = M()
    tiers = L
    z = 0.0
    w = 0.30
    d = 0.30
    box('t_plat', 0, 0, 0.0, 0.04, 0.40, 0.40, m['base'], coll)
    z = 0.04
    for i in range(tiers):
        wall_h = 0.32
        box('t%d_w' % i, 0, 0, z, z + wall_h, w * 2, d * 2, m['wall'], coll)
        # timber band under each eave
        fy = -d - 0.01
        if i == 0:
            box('t0_door', 0, fy, z, z + wall_h * 0.6, 0.14, 0.03,
                m['wood'], coll)
            box('t0_lint', 0, fy - 0.004, z + wall_h * 0.6,
                z + wall_h * 0.7, 0.2, 0.03, m['pillar'], coll)
        else:
            box('t%d_win' % i, 0, fy, z + wall_h * 0.28, z + wall_h * 0.7,
                0.17, 0.03, m['win'], coll)
            box('t%d_wf' % i, 0, fy - 0.005, z + wall_h * 0.24,
                z + wall_h * 0.74, 0.22, 0.02, m['pillar'], coll)
            fx = -w - 0.01
            box('t%d_winS' % i, fx, 0, z + wall_h * 0.28,
                z + wall_h * 0.7, 0.03, 0.17, m['win'], coll)
        z1 = z + wall_h
        zr = z1 + 0.13
        hip_roof('t%d_roof' % i, w, d, z1, zr, 0.15, 0.07,
                 m['roof'] if i % 2 == 0 else m['roof_d'], coll,
                 ridge=m['gold'], ridge_r=0.3, finial=False, knob=(i == 0))
        z = zr - 0.07
        w -= 0.035
        d -= 0.035
    cone('t_fin', 0, 0, z + 0.02, z + 0.16, 0.07, m['gold'], coll)
    ball('t_finb', 0, 0, z + 0.18, 0.045, m['gold'], coll)
    return


def build_temple(L, coll):
    m = M()
    if L == 1:
        story(0.44, 0.31, 0, 0.40, 0.17, 0.30, 0.09, m, coll, 't',
              pillars=True)
        steps('t_step', 0, -0.155 - 0.06, 0.24, m, coll)
    elif L == 2:
        story(0.46, 0.32, 0, 0.44, 0.18, 0.32, 0.10, m, coll, 't',
              pillars=True, skirt=True)
        steps('t_step', 0, -0.16 - 0.07, 0.26, m, coll)
    elif L == 3:
        story(0.46, 0.32, 0, 0.46, 0.18, 0.19, 0.09, m, coll, 't',
              pillars=True, skirt=True)
        # front mini gate (posts + mini roof), within z0 half-sum
        for sx in (-1, 1):
            box('tg_p%d' % sx, sx * 0.11, -0.33, 0, 0.30, 0.06, 0.06,
                m['pillar'], coll)
        hip_roof('tg_roof', 0.16, 0.07, 0.30, 0.44, 0.08, 0.05,
                 m['roof'], coll, ridge=m['gold'], ridge_r=0.2,
                 finial=False, knob=False)
        steps('t_step', 0, -0.16 - 0.06, 0.24, m, coll)
    else:
        story(0.48, 0.33, 0, 0.52, 0.20, 0.22, 0.10, m, coll, 't',
              pillars=True, skirt=True)
        # upper ridge house (double-eave look)
        hip_roof('t_eave2', 0.26, 0.18, 0.34, 0.46, 0.16, 0.07,
                 m['roof_d'], coll, ridge=None, finial=False, knob=False)
        for sx in (-1, 1):
            box('tg_p%d' % sx, sx * 0.12, -0.34, 0, 0.34, 0.065, 0.065,
                m['pillar'], coll)
        hip_roof('tg_roof', 0.18, 0.08, 0.34, 0.5, 0.09, 0.05,
                 m['roof'], coll, ridge=m['gold'], ridge_r=0.2,
                 finial=False, knob=False)
        steps('t_step', 0, -0.17 - 0.06, 0.26, m, coll)
        pennant('t_flag', 0.28, -0.14, 0.0, m, coll, h=0.75, banner_h=0.3)
    return


def build_major(L, coll):
    m = M()
    if L == 1:
        box('m_plat', 0, 0, 0.0, 0.06, 0.48, 0.34, m['base'], coll)
        story(0.36, 0.25, 0.06, 0.34, 0.16, 0.27, 0.08, m, coll, 'm',
              pillars=True)
        steps('m_step', 0, -0.19, 0.2, m, coll, z_top=0.06)
    elif L == 2:
        box('m_plat', 0, 0, 0.0, 0.07, 0.50, 0.34, m['base'], coll)
        story(0.40, 0.27, 0.07, 0.40, 0.17, 0.30, 0.09, m, coll, 'm',
              pillars=True, skirt=True)
        steps('m_step', 0, -0.2, 0.22, m, coll, z_top=0.07)
    elif L == 3:
        box('m_plat', 0, 0, 0.0, 0.07, 0.50, 0.34, m['base'], coll)
        story(0.42, 0.28, 0.07, 0.44, 0.18, 0.20, 0.09, m, coll, 'm',
              pillars=True, skirt=True)
        hip_roof('m_eave2', 0.24, 0.16, 0.40, 0.52, 0.16, 0.07,
                 m['roof_d'], coll, ridge=m['gold'], finial=False,
                 knob=False)
        for sx in (-1, 1):
            box('mg_p%d' % sx, sx * 0.11, -0.31, 0, 0.3, 0.06, 0.06,
                m['pillar'], coll)
        steps('m_step', 0, -0.2, 0.24, m, coll, z_top=0.07)
        pennant('m_flag', 0.28, -0.14, 0.0, m, coll, h=0.8, banner_h=0.32)
    else:
        box('m_plat', 0, 0, 0.0, 0.08, 0.50, 0.34, m['base'], coll)
        story(0.44, 0.29, 0.08, 0.50, 0.19, 0.22, 0.10, m, coll, 'm',
              pillars=True, skirt=True)
        hip_roof('m_eave2', 0.25, 0.17, 0.46, 0.60, 0.17, 0.08,
                 m['roof_d'], coll, ridge=m['gold'], finial=False,
                 knob=False)
        for sx in (-1, 1):
            box('mg_p%d' % sx, sx * 0.12, -0.32, 0, 0.34, 0.065, 0.065,
                m['pillar'], coll)
        hip_roof('mg_roof', 0.18, 0.09, 0.34, 0.5, 0.09, 0.05,
                 m['roof'], coll, ridge=m['gold'], ridge_r=0.2,
                 finial=False, knob=False)
        steps('m_step', 0, -0.21, 0.26, m, coll, z_top=0.08)
        pennant('m_flagL', -0.28, -0.13, 0.0, m, coll, h=0.85, banner_h=0.34)
        pennant('m_flagR', 0.28, -0.13, 0.0, m, coll, h=0.85, banner_h=0.34)
    return


BUILDERS = {
    'house': build_house,
    'shop': build_shop,
    'tower': build_tower,
    'temple': build_temple,
    'major': build_major,
}


def clear_coll(coll):
    for o in list(coll.objects):
        bpy.data.objects.remove(o, do_unlink=True)


def build_one(kind, level, coll):
    clear_coll(coll)
    BUILDERS[kind](level, coll)
