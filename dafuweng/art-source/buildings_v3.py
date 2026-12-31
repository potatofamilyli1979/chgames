# -*- coding: utf-8 -*-
"""Detailed Tang-style building assets.

Frame: 192x224 final, rendered at 768x896; anchor (96,206) for buildings.
World X/Y are plan-grid units; Z is vertical artwork units.
"""
import bpy
import bmesh
import math

# ---------------------------------------------------------------------------
# materials
# ---------------------------------------------------------------------------

def _lin(v):
    v = v / 255.0
    return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4


def _mat(name, rgb, rough=0.92, metallic=0.0):
    m = bpy.data.materials.get(name)
    if m is None:
        m = bpy.data.materials.new(name)
    m.use_nodes = True
    node = m.node_tree.nodes.get('Principled BSDF')
    if node is None:
        node = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if node is not None:
        node.inputs['Base Color'].default_value = (_lin(rgb[0]), _lin(rgb[1]), _lin(rgb[2]), 1.0)
        node.inputs['Roughness'].default_value = rough
        node.inputs['Metallic'].default_value = metallic
    m.diffuse_color = (_lin(rgb[0]), _lin(rgb[1]), _lin(rgb[2]), 1.0)
    return m


_MATS = None


def mats():
    global _MATS
    if _MATS is not None:
        return _MATS
    _MATS = {
        'roof': _mat('v3_roof', (99, 103, 113), 0.88),
        'roof2': _mat('v3_roof2', (91, 95, 105), 0.90),
        'roof_rib': _mat('v3_roof_rib', (126, 130, 140), 0.84),
        'roof_dark': _mat('v3_roof_dark', (72, 76, 85), 0.90),
        'ridge': _mat('v3_ridge', (63, 67, 75), 0.84),
        'ridge_hi': _mat('v3_ridge_hi', (98, 102, 110), 0.82),
        'roof_green': _mat('v3_roof_green', (40, 73, 63), 0.52, 0.15),
        'roof_green2': _mat('v3_roof_green2', (39, 78, 67), 0.56, 0.15),
        'roof_green_rib': _mat('v3_roof_green_rib', (61, 98, 84), 0.48, 0.2),
        'green_dark': _mat('v3_green_dark', (31, 61, 52), 0.6),
        'wall': _mat('v3_wall', (223, 218, 204), 0.95),
        'wall_shade': _mat('v3_wall_shade', (197, 191, 176), 0.95),
        'wall_warm': _mat('v3_wall_warm', (213, 200, 178), 0.95),
        'wall_gold': _mat('v3_wall_gold', (203, 180, 129), 0.92),
        'wall_red': _mat('v3_wall_red', (121, 55, 43), 0.9),
        'plaster_red': _mat('v3_plaster_red', (152, 67, 49), 0.9),
        'pillar': _mat('v3_pillar', (132, 57, 42), 0.82),
        'pillar_dark': _mat('v3_pillar_dark', (97, 43, 33), 0.84),
        'wood': _mat('v3_wood', (70, 45, 30), 0.88),
        'wood_light': _mat('v3_wood_light', (108, 72, 47), 0.88),
        'wood_hi': _mat('v3_wood_hi', (140, 97, 58), 0.86),
        'frame': _mat('v3_frame', (52, 36, 27), 0.88),
        'window_dark': _mat('v3_window_dark', (42, 34, 27), 0.9),
        'window_lit': _mat('v3_window_lit', (212, 193, 148), 0.85),
        'window_cool': _mat('v3_window_cool', (169, 164, 136), 0.88),
        'stone': _mat('v3_stone', (172, 166, 151), 0.94),
        'stone_dark': _mat('v3_stone_dark', (129, 124, 111), 0.94),
        'platform': _mat('v3_platform', (205, 195, 171), 0.94),
        'platform_dark': _mat('v3_platform_dark', (176, 166, 144), 0.94),
        'earth': _mat('v3_earth', (122, 105, 78), 0.95),
        'brick': _mat('v3_brick', (190, 151, 108), 0.94),
        'brick_light': _mat('v3_brick_light', (212, 178, 136), 0.94),
        'brick_dark': _mat('v3_brick_dark', (157, 122, 86), 0.94),
        'gold': _mat('v3_gold', (184, 144, 74), 0.42, 0.55),
        'bronze': _mat('v3_bronze', (116, 91, 53), 0.55, 0.35),
        'teal': _mat('v3_teal', (52, 87, 76), 0.88),
        'teal_light': _mat('v3_teal_light', (76, 114, 96), 0.88),
        'cloth': _mat('v3_cloth', (198, 184, 155), 0.96),
        'cloth_red': _mat('v3_cloth_red', (160, 71, 52), 0.95),
        'cloth_blue': _mat('v3_cloth_blue', (61, 88, 104), 0.95),
        'awning_blue': _mat('v3_awning_blue', (55, 80, 95), 0.93),
        'awning_red': _mat('v3_awning_red', (146, 76, 55), 0.93),
        'banner': _mat('v3_banner', (157, 82, 61), 0.94),
        'water': _mat('v3_water', (46, 94, 96), 0.28, 0.1),
        'water_light': _mat('v3_water_light', (86, 130, 128), 0.3, 0.1),
        'black': _mat('v3_black', (25, 27, 31), 0.85),
        'patch': _mat('v3_patch', (73, 62, 44), 0.95),
        'leaf': _mat('v3_leaf', (62, 88, 55), 0.95),
        'leaf2': _mat('v3_leaf2', (80, 110, 66), 0.95),
        'trunk': _mat('v3_trunk', (84, 65, 47), 0.95),
        'pink': _mat('v3_pink', (208, 150, 155), 0.88),
        'white': _mat('v3_white', (236, 232, 221), 0.95),
    }
    return _MATS


# ---------------------------------------------------------------------------
# object helpers
# ---------------------------------------------------------------------------

def clear_collection(coll):
    for o in list(coll.objects):
        bpy.data.objects.remove(o, do_unlink=True)


def _relink(o, coll):
    for c in list(o.users_collection):
        if c != coll:
            c.objects.unlink(o)
    if o.name not in coll.objects:
        coll.objects.link(o)


def box(name, cx, cy, z0, z1, sx, sy, mat, coll):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(cx, cy, (z0 + z1) / 2.0))
    o = bpy.context.active_object
    o.name = name
    o.scale = (sx, sy, max(z1 - z0, 0.001))
    o.data.materials.append(mat)
    _relink(o, coll)
    return o


def boxb(name, x0, x1, y0, y1, z0, z1, mat, coll):
    return box(name, (x0 + x1) / 2.0, (y0 + y1) / 2.0, z0, z1,
               x1 - x0, y1 - y0, mat, coll)


def cyl(name, cx, cy, z0, z1, r, mat, coll, verts=16):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r,
                                        depth=max(z1 - z0, 0.001),
                                        location=(cx, cy, (z0 + z1) / 2.0))
    o = bpy.context.active_object
    o.name = name
    o.data.materials.append(mat)
    _relink(o, coll)
    return o


def sphere(name, cx, cy, cz, r, mat, coll, seg=16):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=max(8, seg // 2),
                                         radius=r, location=(cx, cy, cz))
    o = bpy.context.active_object
    o.name = name
    o.data.materials.append(mat)
    _relink(o, coll)
    return o


def cone(name, cx, cy, z0, z1, r, mat, coll, verts=16):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=0.0,
                                    depth=max(z1 - z0, 0.001),
                                    location=(cx, cy, (z0 + z1) / 2.0))
    o = bpy.context.active_object
    o.name = name
    o.data.materials.append(mat)
    _relink(o, coll)
    return o


def mesh_obj(name, verts, faces, mat, coll, upward=None):
    me = bpy.data.meshes.new(name + '_me')
    me.from_pydata(verts, [], faces)
    me.validate()
    me.update()
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    if upward is not None:
        nz = sum(f.normal.z for f in bm.faces)
        if (upward and nz < 0) or ((not upward) and nz > 0):
            bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    coll.objects.link(o)
    o.data.materials.append(mat)
    return o


def prism_yz(name, x, thick, poly_yz, mat, coll):
    n = len(poly_yz)
    x0, x1 = x - thick / 2.0, x + thick / 2.0
    verts = [(x0, y, z) for y, z in poly_yz] + [(x1, y, z) for y, z in poly_yz]
    faces = [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, j, n + j, n + i))
    return mesh_obj(name, verts, faces, mat, coll)


def prism_xz(name, y, thick, poly_xz, mat, coll):
    """Extrude an XZ polygon along Y (for chiwei, plaques, etc.)."""
    n = len(poly_xz)
    y0, y1 = y - thick / 2.0, y + thick / 2.0
    verts = [(x, y0, z) for x, z in poly_xz] + [(x, y1, z) for x, z in poly_xz]
    faces = [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, j, n + j, n + i))
    return mesh_obj(name, verts, faces, mat, coll)


def prism_xy(name, z, thick, poly_xy, mat, coll):
    """Extrude an XY polygon along Z (for platforms, awnings, bases)."""
    n = len(poly_xy)
    z0, z1 = z - thick / 2.0, z + thick / 2.0
    verts = [(x, y, z0) for x, y in poly_xy] + [(x, y, z1) for x, y in poly_xy]
    faces = [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, j, n + j, n + i))
    return mesh_obj(name, verts, faces, mat, coll)


# ---------------------------------------------------------------------------
# roof curves and parts
# ---------------------------------------------------------------------------

def _roof_z(t, z_e, z_r, curve):
    return z_e + (z_r - z_e) * (t ** curve)


def _corner_lift(u, t, lift, power=4.0):
    return lift * (abs(u) ** power) * ((1.0 - t) ** 2)


def _gable_point(ew, ed, z_e, z_r, lift, curve, xf, sign_y, t):
    x = ew * xf
    y = sign_y * ed * (1.0 - t)
    z = _roof_z(t, z_e, z_r, curve) + _corner_lift(xf, t, lift)
    return (x, y, z)


def _gable_slope(name, ew, ed, z_e, z_r, lift, curve, sign_y, mat, coll,
                 nu=8, nt=8):
    verts = []
    faces = []
    for j in range(nt + 1):
        t = j / float(nt)
        for i in range(nu + 1):
            xf = -1.0 + 2.0 * i / nu
            verts.append(_gable_point(ew, ed, z_e, z_r, lift, curve, xf, sign_y, t))
    for j in range(nt):
        for i in range(nu):
            a = j * (nu + 1) + i
            b = a + 1
            c = (j + 1) * (nu + 1) + i + 1
            d = (j + 1) * (nu + 1) + i
            if sign_y < 0:
                faces.append((a, b, c, d))
            else:
                faces.append((a, d, c, b))
    return mesh_obj(name, verts, faces, mat, coll, upward=True)


def _gable_ribs(name, ew, ed, z_e, z_r, lift, curve, sign_y, mat, coll,
                count=9, width=0.012, lift_z=0.008, nt=8):
    xs = [-0.86 + 1.72 * i / (count - 1) for i in range(count)]
    h = max(0.004, width / max(ew, 0.04))
    verts = []
    faces = []
    for xf in xs:
        base = len(verts)
        for j in range(nt + 1):
            t = j / float(nt)
            for side in (-1, 1):
                x, y, z = _gable_point(ew, ed, z_e, z_r, lift, curve,
                                       xf + side * h * 0.5, sign_y, t)
                verts.append((x, y, z + lift_z))
        for j in range(nt):
            a = base + j * 2
            faces.append((a, a + 1, a + 3, a + 2))
    return mesh_obj(name, verts, faces, mat, coll, upward=True)


def _gable_wall(name, sx, hw, hd, ed, ew, z_e, z_r, lift, curve, mat, coll, n=8):
    """Triangular gable end wall at x = sx*hw."""
    hw = abs(hw)
    u = hw / ew
    poly = [(-hd, z_e - 0.02), (hd, z_e - 0.02)]
    top = []
    for i in range(n + 1):
        y = hd - 2.0 * hd * i / n
        t = 1.0 - min(1.0, abs(y) / max(0.0001, ed))
        # roof surface at x=hw is z_e + rise*t^curve + lift*u^4*(1-t)^2
        z = _roof_z(t, z_e, z_r, curve) + lift * (u ** 4) * ((1.0 - t) ** 2)
        top.append((y, z - 0.004))
    poly = poly + top
    return prism_yz(name, sx * hw, 0.024, poly, mat, coll)


def _bargeboard(name, sx, x, ed, z_e, z_r, lift, curve, sign_y, mat, coll,
                n=8, height=0.034):
    top = []
    bottom = []
    for i in range(n + 1):
        t = i / float(n)
        y = sign_y * ed * (1.0 - t)
        z = _roof_z(t, z_e, z_r, curve) + lift * ((1.0 - t) ** 2)
        top.append((y, z - 0.002))
        bottom.append((y, z - height))
    poly = top + list(reversed(bottom))
    return prism_yz(name, sx * x, 0.022, poly, mat, coll)


def _chiwei(name, x, z, side, mat, coll, scale=1.0):
    """Curled ridge-end ornament (chiwei) rising at the ridge end."""
    s = scale
    pts = [(0.0, 0.0), (0.030 * s, 0.0), (0.036 * s, 0.030 * s),
           (0.030 * s, 0.060 * s), (0.016 * s, 0.078 * s),
           (0.006 * s, 0.064 * s), (0.010 * s, 0.040 * s),
           (0.0, 0.032 * s)]
    if side < 0:
        pts = [(-px, pz) for px, pz in pts][::-1]
    return prism_xz(name, 0.0, 0.034 * s, [(x + px, z + pz) for px, pz in pts],
                    mat, coll)


def _hanging_fish(name, x, z, sx, mat, coll, w=0.048, h=0.078):
    """Hanging fish plaque on the gable face (YZ plane) under the ridge."""
    pts = [(-w / 2, 0.0), (w / 2, 0.0), (w / 2, -h * 0.55),
           (0.0, -h), (-w / 2, -h * 0.55)]
    return prism_yz(name, x, 0.016, [(py, z + pz) for py, pz in pts], mat, coll)


def curved_fascia(name, ew, y, z_e, lift, mat, coll, thick=0.02, n=8):
    verts = []
    faces = []
    for i in range(n + 1):
        x = -ew + 2.0 * ew * i / n
        xf = x / ew
        z = z_e + lift * (abs(xf) ** 4)
        for dy, dz in ((-thick / 2.0, -thick), (-thick / 2.0, 0.0),
                       (thick / 2.0, 0.0), (thick / 2.0, -thick)):
            verts.append((x, y + dy, z + dz))
    for i in range(n):
        a = i * 4
        b = a + 4
        faces.extend([(a, b, b + 1, a + 1), (a + 1, b + 1, b + 2, a + 2),
                      (a + 2, b + 2, b + 3, a + 3), (a + 3, b + 3, b, a)])
    return mesh_obj(name, verts, faces, mat, coll)


def _rafter_row(name, ew, y, z, sign_y, mat, coll, count=15, depth=0.05, w=0.013):
    for i in range(count):
        x = -ew + 0.03 + (2.0 * ew - 0.06) * i / (count - 1)
        box(name + '_%d' % i, x, y - sign_y * depth * 0.0, z, z + 0.015,
            w, depth, mat, coll)


def gable_roof(name, hw, hd, ew, ed, z_e, z_r, lift, curve, m, coll,
               ridge=True, chiwei=True, ribs=True, barge=True, gable=True,
               fish=True, tiles_end=True, chiwei_scale=1.0, rib_count=9,
               wall_mat=None, barge_mat=None, ridge_mat=None):
    """Tang-style overhanging gable roof (xuanshan), ridge along X."""
    roof_mat = m['roof']
    if gable:
        for sy in (-1, 1):
            _gable_slope(name + '_slope%s' % ('F' if sy < 0 else 'B'),
                         ew, ed, z_e, z_r, lift, curve, sy, roof_mat, coll)
            if ribs:
                _gable_ribs(name + '_rib%s' % ('F' if sy < 0 else 'B'),
                            ew, ed, z_e, z_r, lift, curve, sy, m['roof_rib'],
                            coll, count=rib_count)
            if tiles_end:
                curved_fascia(name + '_fascia%s' % ('F' if sy < 0 else 'B'),
                              ew, sy * (ed + 0.006), z_e, lift,
                              m['ridge'], coll)
                _rafter_row(name + '_raft%s' % ('F' if sy < 0 else 'B'),
                            ew - 0.01, sy * (ed - 0.012), z_e - 0.045, sy,
                            m['wood_light'], coll, count=max(9, rib_count + 4))
    if gable:
        for sx in (-1, 1):
            _gable_wall(name + '_gwall%d' % sx, sx, hw, hd, ed, ew, z_e, z_r,
                        lift, curve, wall_mat or m['wall'], coll)
            if fish:
                _hanging_fish(name + '_fish%d' % sx, sx * (hw + 0.016), z_r - 0.018,
                              sx, m['ridge'], coll)
    if barge:
        for sx in (-1, 1):
            for sy in (-1, 1):
                _bargeboard(name + '_barge%d%d' % (sx, sy), sx, ew - 0.002,
                            ed, z_e, z_r, lift, curve, sy,
                            barge_mat or m['wood'], coll)
    if ridge:
        box(name + '_ridge', 0, 0, z_r - 0.02, z_r + 0.024, ew * 2.0 + 0.035,
            0.045, ridge_mat or m['ridge'], coll)
        box(name + '_ridgecap', 0, 0, z_r + 0.024, z_r + 0.042, ew * 2.0 - 0.01,
            0.026, ridge_mat or m['ridge'], coll)
        if chiwei:
            for sx in (-1, 1):
                _chiwei(name + '_chiwei%d' % sx, sx * (ew - 0.004), z_r + 0.005,
                        sx, ridge_mat or m['ridge'], coll, chiwei_scale)
    return


# ---------------------------------------------------------------------------
# hip / xieshan / pyramid roofs and composition helpers
# ---------------------------------------------------------------------------

from mathutils import Matrix


class Capture(object):
    """Capture objects created in a collection so they can be transformed."""

    def __init__(self, coll):
        self.coll = coll
        self.before = set(coll.objects)

    def transform(self, dx=0.0, dy=0.0, dz=0.0, rz=0.0, scale=1.0):
        after = [o for o in self.coll.objects if o not in self.before]
        M = (Matrix.Translation((dx, dy, dz)) @ Matrix.Rotation(rz, 4, 'Z') @
             Matrix.Diagonal((scale, scale, scale, 1.0)))
        # Build the current local matrix from object properties.  Reading
        # matrix_world directly is unsafe immediately after primitive_add
        # (scale can be stale), and a full view_layer.update() for every
        # capture is prohibitively slow for scenes with 1000+ objects.
        for o in after:
            if o.parent is not None:
                o.matrix_world = M @ o.matrix_world
                continue
            loc = o.location
            rot = o.rotation_euler.to_matrix().to_4x4()
            scl = Matrix.Diagonal((o.scale.x, o.scale.y, o.scale.z, 1.0))
            local = Matrix.Translation(loc) @ rot @ scl
            o.matrix_world = M @ local
        self.before = set(self.coll.objects)
        return after


def sweep_bar(name, pts, width, height, mat, coll, cap=True):
    """Sweep a rectangular bar along a 3D polyline (horizontal width)."""
    n = len(pts)
    verts = []
    faces = []
    for i, (px, py, pz) in enumerate(pts):
        if i == 0:
            d = (pts[1][0] - px, pts[1][1] - py)
        elif i == n - 1:
            d = (px - pts[i - 1][0], py - pts[i - 1][1])
        else:
            d = (pts[i + 1][0] - pts[i - 1][0], pts[i + 1][1] - pts[i - 1][1])
        dl = math.hypot(d[0], d[1])
        if dl < 1e-9:
            dl = 1.0
        ux, uy = d[0] / dl, d[1] / dl
        ox, oy = -uy * width * 0.5, ux * width * 0.5
        verts += [(px - ox, py - oy, pz), (px + ox, py + oy, pz),
                  (px - ox, py - oy, pz + height), (px + ox, py + oy, pz + height)]
    for i in range(n - 1):
        a = i * 4
        b = a + 4
        faces += [(a, b, b + 2, a + 2), (a + 1, a + 3, b + 3, b + 1),
                  (a + 2, b + 2, b + 3, a + 3)]
    if cap:
        faces.append((0, 1, 3, 2))
        a = (n - 1) * 4
        faces.append((a, a + 2, a + 3, a + 1))
    return mesh_obj(name, verts, faces, mat, coll)


def finial(name, x, y, z, m, coll, scale=1.0, mat=None, base=None):
    """Tang-style roof finial: base disc, stacked rings, ball and spire."""
    mat = mat or m['gold']
    base = base or m['ridge']
    s = scale
    cyl(name + '_base', x, y, z, z + 0.028 * s, 0.050 * s, base, coll, verts=14)
    cyl(name + '_base2', x, y, z + 0.028 * s, z + 0.042 * s, 0.038 * s, mat,
        coll, verts=14)
    for i in range(3):
        z0 = z + 0.042 * s + i * 0.030 * s
        cyl(name + '_ring%d' % i, x, y, z0, z0 + 0.014 * s,
            (0.034 - 0.006 * i) * s, mat, coll, verts=12)
    sphere(name + '_ball', x, y, z + 0.142 * s, 0.028 * s, mat, coll, seg=12)
    cone(name + '_tip', x, y, z + 0.165 * s, z + 0.270 * s, 0.017 * s, mat,
         coll, verts=10)


def _hip_point(u, t, sign_y, ew, ed, X, z_e, z_r, lift, curve):
    return (u * X, sign_y * ed * (1.0 - t),
            _roof_z(t, z_e, z_r, curve) + _corner_lift(u, t, lift))


def _hip_front(name, ew, ed, Xf, z_e, z_r, lift, curve, sign_y, mat, coll,
               nu=10, nt=10, t0=0.0):
    verts = []
    faces = []
    for j in range(nt + 1):
        tt = j / float(nt)
        t = t0 + (1.0 - t0) * tt
        X = Xf(t)
        for i in range(nu + 1):
            u = -1.0 + 2.0 * i / nu
            verts.append(_hip_point(u, t, sign_y, ew, ed, X, z_e, z_r, lift, curve))
    for j in range(nt):
        for i in range(nu):
            a = j * (nu + 1) + i
            b = a + 1
            c = (j + 1) * (nu + 1) + i + 1
            d = (j + 1) * (nu + 1) + i
            if sign_y < 0:
                faces.append((a, b, c, d))
            else:
                faces.append((a, d, c, b))
    return mesh_obj(name, verts, faces, mat, coll, upward=True)


def _hip_side(name, ew, ed, Xf, z_e, z_r, lift, curve, sign_x, mat, coll,
              nu=8, nt=10, t0=0.0, t1=1.0):
    verts = []
    faces = []
    for j in range(nt + 1):
        tt = j / float(nt)
        t = t0 + (t1 - t0) * tt
        X = Xf(t)
        for i in range(nu + 1):
            u = -1.0 + 2.0 * i / nu
            verts.append((sign_x * X, u * ed * (1.0 - t),
                          _roof_z(t, z_e, z_r, curve) + _corner_lift(u, t, lift)))
    for j in range(nt):
        for i in range(nu):
            a = j * (nu + 1) + i
            b = a + 1
            c = (j + 1) * (nu + 1) + i + 1
            d = (j + 1) * (nu + 1) + i
            if sign_x > 0:
                faces.append((a, b, c, d))
            else:
                faces.append((a, d, c, b))
    return mesh_obj(name, verts, faces, mat, coll, upward=True)


def _hip_ribs(name, ew, ed, Xf, z_e, z_r, lift, curve, sign_y, mat, coll,
              count=9, width=0.012, nt=10, t0=0.0, t1=1.0, outer=0.86, both=True):
    fracs = [-outer + 2.0 * outer * i / (count - 1) for i in range(count)] if both else [0.0]
    verts = []
    faces = []
    for cf in fracs:
        base = len(verts)
        for j in range(nt + 1):
            t = t0 + (t1 - t0) * j / float(nt)
            X = Xf(t)
            h = max(0.003, width / max(2.0 * X, 0.05)) * 0.5
            for side in (-1, 1):
                u = cf + side * h
                verts.append(_hip_point(u, t, sign_y, ew, ed, X, z_e, z_r, lift, curve))
        for j in range(nt):
            a = base + j * 2
            faces.append((a, a + 1, a + 3, a + 2))
    return mesh_obj(name, verts, faces, mat, coll, upward=True)


def _hip_ribs_side(name, ew, ed, Xf, z_e, z_r, lift, curve, sign_x, mat, coll,
                   count=8, width=0.012, nt=10, t0=0.0, t1=1.0, outer=0.84):
    fracs = [-outer + 2.0 * outer * i / (count - 1) for i in range(count)]
    verts = []
    faces = []
    for cf in fracs:
        base = len(verts)
        for j in range(nt + 1):
            t = t0 + (t1 - t0) * j / float(nt)
            X = Xf(t)
            h = max(0.003, width / max(2.0 * ed * (1.0 - t) + 0.05, 0.05)) * 0.5
            for side in (-1, 1):
                u = cf + side * h
                verts.append((sign_x * X, u * ed * (1.0 - t),
                              _roof_z(t, z_e, z_r, curve) + _corner_lift(u, t, lift)))
        for j in range(nt):
            a = base + j * 2
            faces.append((a, a + 1, a + 3, a + 2))
    return mesh_obj(name, verts, faces, mat, coll, upward=True)


def curved_fascia_y(name, ed, x, z_e, lift, mat, coll, thick=0.02, n=8):
    verts = []
    faces = []
    for i in range(n + 1):
        y = -ed + 2.0 * ed * i / n
        u = y / ed
        z = z_e + lift * (abs(u) ** 4)
        for dx, dz in ((-thick / 2.0, -thick), (-thick / 2.0, 0.0),
                       (thick / 2.0, 0.0), (thick / 2.0, -thick)):
            verts.append((x + dx, y, z + dz))
    for i in range(n):
        a = i * 4
        b = a + 4
        faces.extend([(a, b, b + 1, a + 1), (a + 1, b + 1, b + 2, a + 2),
                      (a + 2, b + 2, b + 3, a + 3), (a + 3, b + 3, b, a)])
    return mesh_obj(name, verts, faces, mat, coll)


def _rafter_row_y(name, ed, x, z, sign_x, mat, coll, count=12, depth=0.05, w=0.013):
    for i in range(count):
        y = -ed + 0.03 + (2.0 * ed - 0.06) * i / (count - 1)
        box(name + '_%d' % i, x, y, z, z + 0.015, depth, w, mat, coll)


def _hip_corner_ornaments(name, points, mat, coll, count=3, size=0.016):
    """Small ridge beasts spaced along a hip ridge (points from eave to ridge)."""
    n = len(points)
    for k in range(count):
        idx = max(0, int(n * (0.12 + 0.22 * k) / 1.0))
        px, py, pz = points[min(idx, n - 1)]
        sphere(name + '_beast%d' % k, px, py, pz + 0.030, size, mat, coll, seg=8)


def hip_roof(name, ew, ed, z_e, z_r, lift, curve, m, coll, rl=None,
             ridge=True, chiwei=True, ribs=True, beasts=False, finial_flag=False,
             finial_scale=0.8, ridge_mat=None, roof_mat=None, tile_mat=None,
             hip_count=4, rib_count=9, side_count=7):
    """Tang hip roof (wudian). Ridge along X; rl = half ridge length."""
    roof_mat = roof_mat or m['roof']
    ridge_mat = ridge_mat or m['ridge']
    tile_mat = tile_mat or m['roof_rib']
    if rl is None:
        rl = max(0.025, ew * 0.42)

    def Xf(t):
        return ew - (ew - rl) * t

    for sy in (-1, 1):
        _hip_front(name + '_front%s' % ('A' if sy < 0 else 'B'), ew, ed, Xf,
                   z_e, z_r, lift, curve, sy, roof_mat, coll)
        if ribs:
            _hip_ribs(name + '_rib%s' % ('A' if sy < 0 else 'B'), ew, ed, Xf,
                      z_e, z_r, lift, curve, sy, tile_mat, coll, count=rib_count)
    for sx in (-1, 1):
        _hip_side(name + '_side%s' % ('A' if sx < 0 else 'B'), ew, ed, Xf,
                  z_e, z_r, lift, curve, sx, roof_mat, coll)
        if ribs:
            _hip_ribs_side(name + '_srib%s' % ('A' if sx < 0 else 'B'), ew, ed, Xf,
                           z_e, z_r, lift, curve, sx, tile_mat, coll, count=side_count)
        curved_fascia_y(name + '_fasciaS%s' % ('A' if sx < 0 else 'B'),
                        ed, sx * (ew + 0.004), z_e, lift, ridge_mat, coll)
        _rafter_row_y(name + '_raftS%s' % ('A' if sx < 0 else 'B'), ed - 0.012,
                      sx * (ew - 0.006), z_e - 0.045, sx, m['wood_light'], coll)
    for sy in (-1, 1):
        curved_fascia(name + '_fasciaF%s' % ('A' if sy < 0 else 'B'),
                      ew, sy * (ed + 0.006), z_e, lift, ridge_mat, coll)
        _rafter_row(name + '_raftF%s' % ('A' if sy < 0 else 'B'), ew - 0.012,
                    sy * (ed - 0.006), z_e - 0.045, sy, m['wood_light'], coll)

    # hip ridges
    for sx in (-1, 1):
        for sy in (-1, 1):
            pts = []
            for k in range(9):
                t = k / 8.0
                X = Xf(t)
                pts.append((sx * X, sy * ed * (1.0 - t),
                            _roof_z(t, z_e, z_r, curve) + lift * ((1.0 - t) ** 2)))
            sweep_bar(name + '_hip%d%d' % (sx, sy), pts, 0.040, 0.028,
                      ridge_mat, coll)
            if beasts:
                _hip_corner_ornaments(name + '_beast%d%d' % (sx, sy), pts,
                                      ridge_mat, coll, count=3)

    if ridge:
        box(name + '_ridge', 0, 0, z_r - 0.018, z_r + 0.032, rl * 2.0 + 0.07,
            0.052, ridge_mat, coll)
        box(name + '_ridgecap', 0, 0, z_r + 0.032, z_r + 0.052, rl * 2.0 + 0.02,
            0.030, ridge_mat, coll)
        if chiwei:
            for sx in (-1, 1):
                _chiwei(name + '_chiwei%d' % sx, sx * (rl + 0.004), z_r + 0.010,
                        sx, ridge_mat, coll, 1.15)
    if finial_flag:
        finial(name + '_finial', 0, 0, z_r - 0.01, m, coll, scale=finial_scale,
               mat=ridge_mat)
    return


def xieshan_roof(name, hw, hd, ew, ed, z_e, z_r, lift, curve, m, coll,
                t1=0.48, rg_ratio=0.60, ridge=True, chiwei=True, ribs=True,
                beasts=False, ridge_mat=None, roof_mat=None, tile_mat=None,
                rib_count=9, side_count=7, finial_flag=False):
    """Tang hip-and-gable roof (xieshan): lower hip skirt, upper gable."""
    roof_mat = roof_mat or m['roof']
    ridge_mat = ridge_mat or m['ridge']
    tile_mat = tile_mat or m['roof_rib']
    rg = ew * rg_ratio
    rl = ew - (ew - rg) / t1
    if rl < 0.015:
        rl = 0.015

    def Xf(t):
        if t <= t1:
            return ew - (ew - rg) * (t / t1)
        return rg

    for sy in (-1, 1):
        _hip_front(name + '_front%s' % ('A' if sy < 0 else 'B'), ew, ed, Xf,
                   z_e, z_r, lift, curve, sy, roof_mat, coll)
        if ribs:
            _hip_ribs(name + '_rib%s' % ('A' if sy < 0 else 'B'), ew, ed, Xf,
                      z_e, z_r, lift, curve, sy, tile_mat, coll, count=rib_count)
    for sx in (-1, 1):
        _hip_side(name + '_side%s' % ('A' if sx < 0 else 'B'), ew, ed, Xf,
                  z_e, z_r, lift, curve, sx, roof_mat, coll, t1=0.0, t0=0.0)
        # NOTE: side slope only exists from eave to the gable base (t1)
    # rebuild sides with correct range
    for sx in (-1, 1):
        _hip_side(name + '_sideb%s' % ('A' if sx < 0 else 'B'), ew, ed, Xf,
                  z_e, z_r, lift, curve, sx, roof_mat, coll, t0=0.0, t1=t1)
        if ribs:
            _hip_ribs_side(name + '_srib%s' % ('A' if sx < 0 else 'B'), ew, ed, Xf,
                           z_e, z_r, lift, curve, sx, tile_mat, coll,
                           count=side_count, t0=0.0, t1=t1)
        curved_fascia_y(name + '_fasciaS%s' % ('A' if sx < 0 else 'B'),
                        ed, sx * (ew + 0.004), z_e, lift, ridge_mat, coll)
        _rafter_row_y(name + '_raftS%s' % ('A' if sx < 0 else 'B'), ed - 0.012,
                      sx * (ew - 0.006), z_e - 0.045, sx, m['wood_light'], coll)
    for sy in (-1, 1):
        curved_fascia(name + '_fasciaF%s' % ('A' if sy < 0 else 'B'),
                      ew, sy * (ed + 0.006), z_e, lift, ridge_mat, coll)
        _rafter_row(name + '_raftF%s' % ('A' if sy < 0 else 'B'), ew - 0.012,
                    sy * (ed - 0.006), z_e - 0.045, sy, m['wood_light'], coll)

    yr = ed * (1.0 - t1)
    z1 = _roof_z(t1, z_e, z_r, curve) + lift * ((1.0 - t1) ** 2)
    # gable walls (shanhua) at x = +-rg
    for sx in (-1, 1):
        poly = [(-yr, z1), (yr, z1)]
        top = []
        for i in range(9):
            y = yr - 2.0 * yr * i / 8.0
            t = 1.0 - abs(y) / ed
            top.append((y, _roof_z(t, z_e, z_r, curve) + lift * ((1.0 - t) ** 2) - 0.004))
        prism_yz(name + '_gable%d' % sx, sx * rg, 0.022, poly + top, m['wall'], coll)
        _hanging_fish(name + '_fish%d' % sx, sx * (rg + 0.016), z_r - 0.03, sx,
                      ridge_mat, coll)

    # 垂脊 on the upper gable edges and 戗脊 on the lower hip lines
    for sx in (-1, 1):
        for sy in (-1, 1):
            # upper gable edge from t1 to 1
            pts = []
            for k in range(7):
                t = t1 + (1.0 - t1) * k / 6.0
                pts.append((sx * rg, sy * ed * (1.0 - t),
                            _roof_z(t, z_e, z_r, curve) + lift * ((1.0 - t) ** 2)))
            sweep_bar(name + '_gridge%d%d' % (sx, sy), pts, 0.034, 0.026,
                      ridge_mat, coll)
            # lower hip ridge from eave to shoulder
            pts2 = []
            for k in range(7):
                t = t1 * k / 6.0
                pts2.append((sx * Xf(t), sy * ed * (1.0 - t),
                             _roof_z(t, z_e, z_r, curve) + lift * ((1.0 - t) ** 2)))
            sweep_bar(name + '_qridge%d%d' % (sx, sy), pts2, 0.040, 0.028,
                      ridge_mat, coll)
            if beasts:
                _hip_corner_ornaments(name + '_beast%d%d' % (sx, sy), pts2,
                                      ridge_mat, coll, count=2)

    if ridge:
        box(name + '_ridge', 0, 0, z_r - 0.018, z_r + 0.032, rg * 2.0 + 0.07,
            0.052, ridge_mat, coll)
        box(name + '_ridgecap', 0, 0, z_r + 0.032, z_r + 0.052, rg * 2.0 + 0.02,
            0.030, ridge_mat, coll)
        if chiwei:
            for sx in (-1, 1):
                _chiwei(name + '_chiwei%d' % sx, sx * (rg + 0.004), z_r + 0.010,
                        sx, ridge_mat, coll, 1.1)
    if finial_flag:
        finial(name + '_finial', 0, 0, z_r - 0.01, m, coll, scale=0.8,
               mat=ridge_mat)
    return


def pyramid_roof(name, ew, ed, z_e, z_r, lift, curve, m, coll, finial_scale=0.85,
                 ribs=True, roof_mat=None, tile_mat=None, ridge_mat=None,
                 rib_count=7, side_count=7):
    """Square pyramidal roof (cuanjian) with a finial."""
    roof_mat = roof_mat or m['roof']
    tile_mat = tile_mat or m['roof_rib']
    ridge_mat = ridge_mat or m['ridge']
    rl = 0.010

    def Xf(t):
        return ew - (ew - rl) * t

    for sy in (-1, 1):
        _hip_front(name + '_front%s' % ('A' if sy < 0 else 'B'), ew, ed, Xf,
                   z_e, z_r, lift, curve, sy, roof_mat, coll)
        if ribs:
            _hip_ribs(name + '_rib%s' % ('A' if sy < 0 else 'B'), ew, ed, Xf,
                      z_e, z_r, lift, curve, sy, tile_mat, coll, count=rib_count)
    for sx in (-1, 1):
        _hip_side(name + '_side%s' % ('A' if sx < 0 else 'B'), ew, ed, Xf,
                  z_e, z_r, lift, curve, sx, roof_mat, coll)
        if ribs:
            _hip_ribs_side(name + '_srib%s' % ('A' if sx < 0 else 'B'), ew, ed, Xf,
                           z_e, z_r, lift, curve, sx, tile_mat, coll, count=side_count)
        curved_fascia_y(name + '_fasciaS%s' % ('A' if sx < 0 else 'B'),
                        ed, sx * (ew + 0.004), z_e, lift, ridge_mat, coll)
        _rafter_row_y(name + '_raftS%s' % ('A' if sx < 0 else 'B'), ed - 0.012,
                      sx * (ew - 0.006), z_e - 0.045, sx, m['wood_light'], coll)
    for sy in (-1, 1):
        curved_fascia(name + '_fasciaF%s' % ('A' if sy < 0 else 'B'),
                      ew, sy * (ed + 0.006), z_e, lift, ridge_mat, coll)
        _rafter_row(name + '_raftF%s' % ('A' if sy < 0 else 'B'), ew - 0.012,
                    sy * (ed - 0.006), z_e - 0.045, sy, m['wood_light'], coll)
    for sx in (-1, 1):
        for sy in (-1, 1):
            pts = []
            for k in range(9):
                t = k / 8.0
                X = Xf(t)
                pts.append((sx * X, sy * ed * (1.0 - t),
                            _roof_z(t, z_e, z_r, curve) + lift * ((1.0 - t) ** 2)))
            sweep_bar(name + '_hip%d%d' % (sx, sy), pts, 0.042, 0.028,
                      ridge_mat, coll)
    finial(name + '_finial', 0, 0, z_r - 0.02, m, coll, scale=finial_scale,
           mat=ridge_mat)
    return


# ---------------------------------------------------------------------------
# architectural details
# ---------------------------------------------------------------------------

def steps(name, cx, y_front, width, m, coll, z_top=0.08, count=3, rise=0.024, depth=0.075):
    for i in range(count):
        z1 = z_top - i * rise
        box(name + '_%d' % i, cx, y_front - i * depth * 0.55, 0.0, z1,
            width - i * 0.045, depth, m['stone'], coll)


def column(name, x, y, z0, z1, m, coll, r=0.019):
    cyl(name + '_base', x, y, z0, z0 + 0.030, r * 1.75, m['stone'], coll, verts=12)
    cyl(name + '_base2', x, y, z0 + 0.030, z0 + 0.042, r * 1.35, m['stone_dark'],
        coll, verts=12)
    return cyl(name, x, y, z0 + 0.042, z1, r, m['pillar'], coll, verts=16)


def lattice_window_front(name, x, y, z0, z1, width, m, coll, bars=4, lit=None):
    d = 0.026
    w = width
    # outer frame
    box(name + '_frT', x, y, z1 - 0.022, z1, w + 0.028, d, m['frame'], coll)
    box(name + '_frB', x, y, z0, z0 + 0.022, w + 0.028, d, m['frame'], coll)
    for sx in (-1, 1):
        box(name + '_frS%d' % sx, x + sx * (w / 2 + 0.004), y, z0, z1,
            0.024, d, m['frame'], coll)
    box(name + '_pane', x, y - 0.011, z0 + 0.022, z1 - 0.022, w, 0.018,
        lit or m['window_lit'], coll)
    for i in range(bars):
        bx = x - w / 2 + w * (i + 0.5) / bars
        box(name + '_bar%d' % i, bx, y - 0.021, z0 + 0.022, z1 - 0.022,
            0.008, 0.014, m['frame'], coll)
    # sill
    box(name + '_sill', x, y - 0.012, z0 - 0.020, z0, w + 0.06, 0.05,
        m['wood'], coll)


def lattice_window_side(name, x, y, z0, z1, width, m, coll, bars=4, lit=None,
                        sx=-1):
    d = 0.026
    w = width
    box(name + '_frT', x, y, z1 - 0.022, z1, d, w + 0.028, m['frame'], coll)
    box(name + '_frB', x, y, z0, z0 + 0.022, d, w + 0.028, m['frame'], coll)
    for sy in (-1, 1):
        box(name + '_frS%d' % sy, x, y + sy * (w / 2 + 0.004), z0, z1,
            d, 0.024, m['frame'], coll)
    box(name + '_pane', x + sx * 0.011, y, z0 + 0.022, z1 - 0.022, 0.018, w,
        lit or m['window_lit'], coll)
    for i in range(bars):
        by = y - w / 2 + w * (i + 0.5) / bars
        box(name + '_bar%d' % i, x + sx * 0.021, by, z0 + 0.022, z1 - 0.022,
            0.014, 0.010, m['frame'], coll)
    box(name + '_sill', x + sx * 0.012, y, z0 - 0.020, z0, 0.05, w + 0.06,
        m['wood'], coll)


def front_door(name, x, y, z0, z1, width, m, coll, studs=3, leaf_mat=None):
    # door frame
    box(name + '_fr', x, y, z0, z1, width + 0.024, 0.038, m['frame'], coll)
    box(name + '_leaf', x, y - 0.024, z0 + 0.012, z1 - 0.012, width, 0.032,
        leaf_mat or m['wood'], coll)
    # threshold
    box(name + '_thr', x, y, z0 - 0.016, z0 + 0.024, width + 0.06, 0.05,
        m['stone'], coll)
    box(name + '_seam', x, y - 0.043, z0 + 0.02, z1 - 0.02, 0.011, 0.014,
        m['frame'], coll)
    # cross bars / planks
    for i in range(1, 3):
        zz = z0 + 0.02 + (z1 - z0 - 0.04) * i / 3.0
        box(name + '_bar%d' % i, x, y - 0.044, zz - 0.006, zz + 0.006,
            width, 0.012, m['frame'], coll)
    for sx in (-1, 1):
        box(name + '_post%d' % sx, x + sx * (width / 2 + 0.014), y,
            z0 - 0.012, z1 + 0.070, 0.024, 0.044, m['pillar'], coll)
        box(name + '_postcap%d' % sx, x + sx * (width / 2 + 0.014), y,
            z1 + 0.070, z1 + 0.082, 0.034, 0.052, m['stone'], coll)
    # studs
    for i in range(studs):
        for j in range(studs):
            sx_ = (i - (studs - 1) / 2.0) * (width * 0.26)
            sz_ = z0 + 0.07 + (z1 - z0 - 0.14) * (j / max(1, studs - 1)
                                                 if studs > 1 else 0.5)
            sphere(name + '_stud%d%d' % (i, j), x + sx_, y - 0.044, sz_,
                   0.0095, m['bronze'], coll, seg=8)
    # lintel
    box(name + '_lint', x, y, z1, z1 + 0.060, width + 0.06, 0.050,
        m['wood'], coll)


def plaque(name, x, y, z, w, h, m, coll, lit=None):
    box(name, x, y, z, z + h, w, 0.028, m['frame'], coll)
    box(name + '_in', x, y - 0.017, z + 0.014, z + h - 0.014, w - 0.030,
        0.020, lit or m['wall_warm'], coll)


def banner(name, x, y, z0, h, m, coll, mat=None, w=0.09, hh=0.30):
    cyl(name + '_pole', x, y, z0, z0 + h, 0.013, m['wood'], coll, verts=10)
    box(name + '_cloth', x + w / 2.0, y, z0 + h - hh - 0.02, z0 + h - 0.03,
        w, 0.011, mat or m['banner'], coll)
    sphere(name + '_tip', x, y, z0 + h + 0.018, 0.022, m['bronze'], coll, seg=10)


def pennant(name, x, y, z0, m, coll, h=0.7, mat=None):
    cyl(name + '_pole', x, y, z0, z0 + h, 0.013, m['wood'], coll, verts=10)
    box(name + '_cloth', x + 0.085, y, z0 + h - 0.22, z0 + h - 0.03,
        0.14, 0.011, mat or m['banner'], coll)


def dougong_row(name, length, y, z0, axis, m, coll, count=5, depth=0.060,
                mat=None, h=0.055):
    """Simplified Tang bracket sets along an eave. axis='x' means row along X."""
    mat = mat or m['wood']
    if count <= 0:
        return
    span = length - 0.08
    for i in range(count):
        u = -span / 2.0 + span * (i / (count - 1) if count > 1 else 0.5)
        if axis == 'x':
            cx, cy = u, y
            box(name + '_d%d' % i, cx, cy, z0, z0 + 0.024, 0.050, depth * 0.72,
                mat, coll)
            box(name + '_a%d' % i, cx, cy, z0 + 0.024, z0 + 0.042, 0.030,
                depth, mat, coll)
            box(name + '_g%d' % i, cx, cy, z0 + 0.042, z0 + 0.060, 0.095,
                0.028, mat, coll)
            box(name + '_g2%d' % i, cx, cy, z0 + 0.060, z0 + h, 0.036,
                depth * 0.72, mat, coll)
        else:
            cx, cy = y, u
            box(name + '_d%d' % i, cx, cy, z0, z0 + 0.024, depth * 0.72, 0.050,
                mat, coll)
            box(name + '_a%d' % i, cx, cy, z0 + 0.024, z0 + 0.042, depth, 0.030,
                mat, coll)
            box(name + '_g%d' % i, cx, cy, z0 + 0.042, z0 + 0.060, 0.028, 0.095,
                mat, coll)
            box(name + '_g2%d' % i, cx, cy, z0 + 0.060, z0 + h, depth * 0.72,
                0.036, mat, coll)


def balustrade(name, x0, x1, y, z0, m, coll, count=7, h=0.07, mat=None,
               rail_mat=None):
    mat = mat or m['stone']
    rail_mat = rail_mat or m['stone']
    box(name + '_top', (x0 + x1) / 2.0, y, z0 + h - 0.016, z0 + h, abs(x1 - x0),
        0.026, rail_mat, coll)
    box(name + '_mid', (x0 + x1) / 2.0, y, z0 + h * 0.45, z0 + h * 0.45 + 0.014,
        abs(x1 - x0), 0.020, rail_mat, coll)
    for i in range(count):
        px = x0 + (x1 - x0) * i / (count - 1)
        box(name + '_p%d' % i, px, y, z0, z0 + h, 0.030, 0.036, mat, coll)
        sphere(name + '_cap%d' % i, px, y, z0 + h + 0.008, 0.019, mat, coll,
               seg=10)


def balustrade_y(name, y0, y1, x, z0, m, coll, count=7, h=0.07, mat=None,
                 rail_mat=None):
    mat = mat or m['stone']
    rail_mat = rail_mat or m['stone']
    box(name + '_top', x, (y0 + y1) / 2.0, z0 + h - 0.016, z0 + h, 0.026,
        abs(y1 - y0), rail_mat, coll)
    box(name + '_mid', x, (y0 + y1) / 2.0, z0 + h * 0.45, z0 + h * 0.45 + 0.014,
        0.020, abs(y1 - y0), rail_mat, coll)
    for i in range(count):
        py = y0 + (y1 - y0) * i / max(1, count - 1)
        box(name + '_p%d' % i, x, py, z0, z0 + h, 0.036, 0.030, mat, coll)
        sphere(name + '_cap%d' % i, x, py, z0 + h + 0.008, 0.019, mat, coll, seg=10)


# ---------------------------------------------------------------------------
# house
# ---------------------------------------------------------------------------

# ---------------------------------------------------------------------
# house builders
# ---------------------------------------------------------------------

def _bay_layout(hw, bays):
    total = 2.0 * hw - 0.024
    if bays == 1:
        fracs = [1.0]
    elif bays == 3:
        fracs = [0.30, 0.40, 0.30]
    elif bays == 5:
        fracs = [0.16, 0.21, 0.26, 0.21, 0.16]
    elif bays == 7:
        fracs = [0.11, 0.13, 0.14, 0.24, 0.14, 0.13, 0.11]
    else:
        fracs = [1.0 / bays] * bays
    xs = [-hw + 0.012]
    for f in fracs:
        xs.append(xs[-1] + total * f)
    xs[-1] = hw - 0.012
    return xs

def plinth(m, coll, tag, hw, hd, z_base, margin=0.022, steps_on=True,
           step_w=None, step_count=2, rail=False):
    boxb(tag + '_plat0', -hw - margin, hw + margin, -hd - margin, hd + margin,
         0.0, 0.022, m['stone_dark'], coll)
    boxb(tag + '_plat1', -hw - margin + 0.006, hw + margin - 0.006,
         -hd - margin + 0.006, hd + margin - 0.006, 0.022, z_base - 0.012,
         m['platform'], coll)
    boxb(tag + '_platcap', -hw - margin, hw + margin, -hd - margin, hd + margin,
         z_base - 0.014, z_base, m['stone'], coll)
    if steps_on:
        w = step_w if step_w is not None else min(0.17, hw * 0.75)
        steps(tag + '_steps', 0.0, -hd - margin - 0.004, w, m, coll,
              z_top=z_base, count=step_count, rise=z_base / (step_count + 0.5),
              depth=0.055)

def _visible_openings(z_floor, z_wall_top):
    visible = z_wall_top - z_floor
    top = z_floor + max(0.105, min(0.225, visible - 0.115))
    return top

def story(m, coll, tag, hw, hd, z_base, z_floor, wall_h, bays=3, door=True,
          door_w=None, windows=True, side_windows=2, wall_mat=None,
          dado=True, bracket_pref=0.085, dg=True, plaque_on=False,
          window_mat=None, back_windows=False, col_r=0.0185, dg_h=0.055,
          dg_depth=0.060, win_ratio=0.58):
    wall_mat = wall_mat or m['wall']
    z_wall_top = z_base + wall_h
    z_e = z_wall_top + 0.050
    top = _visible_openings(z_floor, z_wall_top)
    win_bot = z_floor + 0.082
    # walls and stone/plaster dado
    boxb(tag + '_wall', -hw, hw, -hd, hd, z_base, z_wall_top, wall_mat, coll)
    if dado:
        boxb(tag + '_dado', -hw - 0.006, hw + 0.006, -hd - 0.006, hd + 0.006,
             z_floor, z_floor + 0.052, m['wall_shade'], coll)
    # architraves and plates on all four sides
    for sy in (-1, 1):
        boxb(tag + '_archF%d' % sy, -hw - 0.012, hw + 0.012,
             sy * (hd + 0.004), sy * (hd + 0.024),
             z_wall_top - 0.050, z_wall_top, m['wood'], coll)
        boxb(tag + '_plateF%d' % sy, -hw - 0.020, hw + 0.020,
             sy * (hd + 0.006), sy * (hd + 0.030),
             z_wall_top, z_wall_top + 0.014, m['wood_light'], coll)
    for sx in (-1, 1):
        boxb(tag + '_archS%d' % sx, sx * (hw + 0.004), sx * (hw + 0.024),
             -hd - 0.012, hd + 0.012,
             z_wall_top - 0.050, z_wall_top, m['wood'], coll)
        boxb(tag + '_plateS%d' % sx, sx * (hw + 0.006), sx * (hw + 0.030),
             -hd - 0.020, hd + 0.020,
             z_wall_top, z_wall_top + 0.014, m['wood_light'], coll)
    # dougong on all four sides
    if dg:
        nf = max(2, int(round((2.0 * hw) / bracket_pref)))
        ns = max(2, int(round((2.0 * hd) / bracket_pref)))
        for sy in (-1, 1):
            dougong_row(tag + '_dgF%d' % sy, hw * 2.0 + 0.06,
                        sy * (hd + 0.022), z_wall_top + 0.014, 'x', m, coll,
                        count=nf, depth=0.060, mat=m['wood'], h=0.055)
        for sx in (-1, 1):
            dougong_row(tag + '_dgS%d' % sx, hd * 2.0 + 0.06,
                        sx * (hw + 0.022), z_wall_top + 0.014, 'y', m, coll,
                        count=ns, depth=0.060, mat=m['wood'], h=0.055)
    # columns
    xs = _bay_layout(hw, bays)
    for sy in (-1, 1):
        for i, cx in enumerate(xs):
            column(tag + '_colF%d%d' % (sy, i), cx, sy * (hd + 0.030),
                   z_base, z_wall_top, m, coll)
    for sx in (-1, 1):
        for i, cy in enumerate((-hd + 0.012, 0.0, hd - 0.012)):
            column(tag + '_colS%d%d' % (sx, i), sx * (hw + 0.030), cy,
                   z_base, z_wall_top, m, coll)
    # front door and windows
    fy = -hd - 0.018
    widths = []
    for i in range(bays):
        widths.append(xs[i + 1] - xs[i])
    centers = [(xs[i] + xs[i + 1]) / 2.0 for i in range(bays)]
    ci = bays // 2
    if door:
        dw = door_w if door_w is not None else min(0.095, widths[ci] * 0.60)
        front_door(tag + '_door', centers[ci], fy, z_floor + 0.040, top,
                   dw, m, coll)
    if windows:
        for i in range(bays):
            if i == ci and door:
                continue
            w = widths[i] * 0.58
            if w < 0.034:
                continue
            lattice_window_front(tag + '_winF%d' % i, centers[i], fy - 0.004,
                                 win_bot, top, w, m, coll, lit=window_mat)
    # side windows (left visible side, and optionally right)
    if side_windows:
        ys = [-hd * 0.47, hd * 0.47] if side_windows > 1 else [0.0]
        for sx in ((-1, 1) if back_windows else (-1,)):
            for i, wy in enumerate(ys):
                lattice_window_side(tag + '_winS%d%d' % (sx, i),
                                    sx * (hw + 0.004), wy,
                                    win_bot, top, hd * 0.47, m, coll,
                                    sx=sx, lit=window_mat)
    # blank plaque over the door
    if plaque_on:
        plaque(tag + '_plaque', 0.0, -hd - 0.055, z_wall_top - 0.145,
               0.125, 0.072, m, coll)
    return z_e

def balcony(m, coll, tag, hw, hd, z, over=0.035, rail=True,
            slab_mat=None, post_mat=None, rail_mat=None):
    sm = slab_mat or m['wood']
    pm = post_mat or m['pillar']
    rm = rail_mat or m['wood']
    bx = hw + over
    by = hd + over
    box(tag + '_slab', 0, 0, z - 0.030, z, bx * 2.0, by * 2.0, sm, coll)
    box(tag + '_fascia', 0, -by, z - 0.042, z + 0.002, bx * 2.0 + 0.014, 0.020,
        rm, coll)
    if rail:
        balustrade(tag + '_railF', -bx + 0.012, bx - 0.012, -by + 0.010, z,
                   m, coll, count=max(3, int(round(bx * 2.0 / 0.070))),
                   h=0.068, mat=pm, rail_mat=rm)
        balustrade(tag + '_railB', -bx + 0.012, bx - 0.012, by - 0.010, z,
                   m, coll, count=max(3, int(round(bx * 2.0 / 0.070))),
                   h=0.068, mat=pm, rail_mat=rm)
        balustrade_y(tag + '_railL', -by + 0.012, by - 0.012, -bx + 0.010, z,
                     m, coll, count=max(3, int(round(by * 2.0 / 0.070))),
                     h=0.068, mat=pm, rail_mat=rm)
        balustrade_y(tag + '_railR', -by + 0.012, by - 0.012, bx - 0.010, z,
                     m, coll, count=max(3, int(round(by * 2.0 / 0.070))),
                     h=0.068, mat=pm, rail_mat=rm)

def _skirt_height(z_e, rise, ed, curve, hd_next, clearance=0.015):
    t = 1.0 - hd_next / ed
    return z_e + rise * (t ** curve) + clearance

def build_house(level, coll):
    m = mats()
    if level == 1:
        hw, hd = 0.230, 0.150
        margin = 0.022
        zb = 0.072
        plinth(m, coll, 'h', hw, hd, zb, margin=margin, step_w=0.15)
        z_e = story(m, coll, 'h', hw, hd, zb, zb, 0.350, bays=3,
                    door_w=0.095, side_windows=2)
        gable_roof('h_roof', hw, hd, hw + 0.110, hd + 0.115, z_e,
                   z_e + 0.230, 0.016, 1.35, m, coll, chiwei_scale=1.0,
                   rib_count=9)
    elif level == 2:
        hw, hd = 0.235, 0.130
        margin = 0.022
        zb = 0.072
        plinth(m, coll, 'h', hw, hd, zb, margin=margin, step_w=0.17)
        z_e = story(m, coll, 'h', hw, hd, zb, zb, 0.370, bays=5,
                    door_w=0.075, side_windows=2, plaque_on=True)
        gable_roof('h_roof', hw, hd, hw + 0.145, hd + 0.140, z_e,
                   z_e + 0.245, 0.016, 1.35, m, coll, chiwei_scale=1.10,
                   rib_count=11)
    elif level == 3:
        hw, hd = 0.235, 0.145
        margin = 0.022
        zb = 0.072
        plinth(m, coll, 'h', hw, hd, zb, margin=margin, step_w=0.17)
        rise1 = 0.160
        z_e1 = story(m, coll, 'h', hw, hd, zb, zb, 0.320, bays=5,
                     door_w=0.072, side_windows=2, plaque_on=True)
        z_r1 = z_e1 + rise1
        ew1, ed1 = hw + 0.140, hd + 0.130
        hw2, hd2 = 0.165, 0.085
        rl1 = hw2 * 0.92
        hip_roof('h_skirt1', ew1, ed1, z_e1, z_r1, 0.016, 1.35, m, coll,
                 rl=rl1, ridge=False, chiwei=False, beasts=False,
                 rib_count=11, side_count=9)
        z_mid = _skirt_height(z_e1, rise1, ed1, 1.35, hd2)
        balcony(m, coll, 'h_bal1', hw2, hd2, z_mid, over=0.035)
        z_e2 = story(m, coll, 'h_u', hw2, hd2, z_mid - 0.100, z_mid, 0.380,
                     bays=3, door_w=0.070, side_windows=1, wall_mat=m['wall'])
        xieshan_roof('h_roof', hw2, hd2, hw2 + 0.120, hd2 + 0.110, z_e2,
                     z_e2 + 0.185, 0.014, 1.35, m, coll, t1=0.48,
                     rg_ratio=0.60, chiwei=True, beasts=True, rib_count=9)
    else:
        hw, hd = 0.235, 0.150
        margin = 0.022
        zb = 0.072
        plinth(m, coll, 'h', hw, hd, zb, margin=margin, step_w=0.17)
        rise1 = 0.160
        z_e1 = story(m, coll, 'h', hw, hd, zb, zb, 0.320, bays=5,
                     door_w=0.072, side_windows=2, plaque_on=True)
        z_r1 = z_e1 + rise1
        ew1, ed1 = hw + 0.150, hd + 0.130
        hw2, hd2 = 0.185, 0.100
        rl1 = hw2 * 0.92
        hip_roof('h_skirt1', ew1, ed1, z_e1, z_r1, 0.016, 1.35, m, coll,
                 rl=rl1, ridge=False, chiwei=False, beasts=False,
                 rib_count=11, side_count=9)
        z_mid1 = _skirt_height(z_e1, rise1, ed1, 1.35, hd2)
        balcony(m, coll, 'h_bal1', hw2, hd2, z_mid1, over=0.035)
        rise2 = 0.150
        z_e2 = story(m, coll, 'h_m', hw2, hd2, z_mid1 - 0.100, z_mid1, 0.380,
                     bays=3, door_w=0.075, side_windows=1, wall_mat=m['wall'])
        z_r2 = z_e2 + rise2
        ew2, ed2 = hw2 + 0.130, hd2 + 0.115
        hw3, hd3 = 0.130, 0.070
        rl2 = hw3 * 0.92
        hip_roof('h_skirt2', ew2, ed2, z_e2, z_r2, 0.016, 1.35, m, coll,
                 rl=rl2, ridge=False, chiwei=False, beasts=False,
                 rib_count=9, side_count=7)
        z_mid2 = _skirt_height(z_e2, rise2, ed2, 1.35, hd3)
        balcony(m, coll, 'h_bal2', hw3, hd3, z_mid2, over=0.030)
        z_e3 = story(m, coll, 'h_u', hw3, hd3, z_mid2 - 0.095, z_mid2, 0.355,
                     bays=3, door_w=0.060, side_windows=1, wall_mat=m['wall'])
        xieshan_roof('h_roof', hw3, hd3, hw3 + 0.120, hd3 + 0.110, z_e3,
                     z_e3 + 0.170, 0.014, 1.35, m, coll, t1=0.48,
                     rg_ratio=0.60, chiwei=True, beasts=True, rib_count=9)
    return


BUILDERS = {
    'house': build_house,
}
