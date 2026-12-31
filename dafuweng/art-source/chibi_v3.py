# -*- coding: utf-8 -*-
"""Chibi 3D character kit for Chang'an Monopoly (v3 character sprites).

The first character is Song Jiang (宋江), built as a procedural toon-shaded 3D
puppet and rendered into 8 directions x 5 frame walking strips.  The runtime
spec (inherited from docs/art-spec.md) is:

  * one strip per direction, 640x192, five frames of 128x192
  * directions: down, down-right, right, up-right, up, up-left, left, down-left
  * frame 0 idle, frames 1-4 walk
  * foot anchor (64, 177), transparent background, no baked ground shadow

The reference images supplied by the user live in
art-source/references/songjiang/.  This module does not overwrite anything in
public/sprites; the sample is exported to public/art/incoming/sprites/.
"""
from __future__ import annotations

import math
import os
from collections import defaultdict
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector


ROOT = Path(__file__).resolve().parent.parent
REFERENCES = ROOT / "art-source" / "references" / "songjiang"

# Target sprite geometry at 1x
FRAME_W, FRAME_H = 128, 192
ANCHOR_X, ANCHOR_Y = 64, 177
STRIP_W = FRAME_W * 5

# Model is built with total height ~1.0, feet at z=0.
# Camera is orthographic, level, looking along +Y from -Y.
# A 5% wider camera than the first sample.  The feet anchor (64,177 at 1x) is
# preserved by CAM_Z = 0.6328125 * ORTHO_SCALE.  This leaves room for the
# forward reach of the attack and for the happy jump without moving the feet.
ORTHO_SCALE = 0.8904
CAM_Z = 0.56345
RENDER_W, RENDER_H = 512, 768

DIRECTIONS = [
    ("down", 0.0),
    ("down-right", 45.0),
    ("right", 90.0),
    ("up-right", 135.0),
    ("up", 180.0),
    ("up-left", 225.0),
    ("left", 270.0),
    ("down-left", 315.0),
]

CHARACTER_ID = "songjiang"


# ---------------------------------------------------------------------------
# materials
# ---------------------------------------------------------------------------

def _srgb_to_linear(channel: float) -> float:
    c = channel / 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def _lin(rgb) -> tuple[float, float, float]:
    return tuple(_srgb_to_linear(v) for v in rgb)  # type: ignore[return-value]


def _get_material(name: str):
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    return mat


def _emission_material(name: str, rgb):
    mat = _get_material(name)
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = (*_lin(rgb), 1.0)
    em.inputs["Strength"].default_value = 1.0
    nt.links.new(em.outputs[0], out.inputs["Surface"])
    mat.use_backface_culling = False
    return mat


def _toon_material(name: str, lit, shadow, threshold: float = 0.36):
    """A two-tone cel material: Diffuse -> Shader to RGB -> constant ColorRamp."""
    mat = _get_material(name)
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (520, 0)
    em = nt.nodes.new("ShaderNodeEmission")
    em.location = (300, 0)
    em.inputs["Strength"].default_value = 1.0
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.location = (40, 0)
    ramp.color_ramp.interpolation = "CONSTANT"
    e0, e1 = ramp.color_ramp.elements[0], ramp.color_ramp.elements[1]
    e0.position = 0.0
    e0.color = (*_lin(shadow), 1.0)
    e1.position = threshold
    e1.color = (*_lin(lit), 1.0)
    s2 = nt.nodes.new("ShaderNodeShaderToRGB")
    s2.location = (-180, 0)
    diff = nt.nodes.new("ShaderNodeBsdfDiffuse")
    diff.location = (-390, 0)
    diff.inputs["Color"].default_value = (1.0, 1.0, 1.0, 1.0)
    nt.links.new(diff.outputs[0], s2.inputs[0])
    nt.links.new(s2.outputs[0], ramp.inputs[0])
    nt.links.new(ramp.outputs[0], em.inputs["Color"])
    nt.links.new(em.outputs[0], out.inputs["Surface"])
    mat.use_backface_culling = False
    return mat


def make_materials():
    m = {}
    # Outline: emission black with back-face culling (inverted hull material).
    m["outline"] = _emission_material("chibi_outline", (6, 6, 8))
    m["outline"].use_backface_culling = True

    # Dark official robe / black gauze cap / hair.
    m["robe"] = _toon_material("chibi_robe", (52, 51, 55), (26, 25, 28), 0.34)
    m["hat"] = _toon_material("chibi_hat", (57, 56, 60), (28, 27, 30), 0.34)
    m["hair"] = _toon_material("chibi_hair", (37, 35, 36), (17, 16, 17), 0.34)
    m["hair_hi"] = _toon_material("chibi_hair_hi", (76, 69, 63), (40, 36, 33), 0.34)
    m["belt"] = _toon_material("chibi_belt", (65, 62, 64), (34, 32, 34), 0.36)
    m["buckle"] = _toon_material("chibi_buckle", (190, 152, 91), (116, 88, 46), 0.36)
    m["buckle_dark"] = _emission_material("chibi_buckle_dark", (48, 41, 34))
    # Skin.
    m["skin"] = _toon_material("chibi_skin", (255, 198, 160), (214, 143, 117), 0.34)
    m["skin_dark"] = _toon_material("chibi_skin_dark", (208, 138, 112), (170, 102, 82), 0.34)
    m["blush"] = _toon_material("chibi_blush", (248, 173, 148), (230, 145, 124), 0.40)
    # Robe layers, trousers and boots.
    m["white"] = _toon_material("chibi_white", (228, 223, 211), (168, 163, 153), 0.36)
    m["trouser"] = _toon_material("chibi_trouser", (142, 138, 133), (98, 95, 90), 0.36)
    m["boot"] = _toon_material("chibi_boot", (40, 38, 41), (19, 18, 20), 0.36)
    m["sole"] = _toon_material("chibi_sole", (152, 145, 132), (100, 96, 89), 0.36)
    # Eyes and mouth are unshaded flat colours.
    m["eye_white"] = _emission_material("chibi_eye_white", (245, 238, 233))
    m["iris_dark"] = _emission_material("chibi_iris_dark", (66, 45, 95))
    m["iris_mid"] = _emission_material("chibi_iris_mid", (120, 90, 158))
    m["pupil"] = _emission_material("chibi_pupil", (22, 16, 29))
    m["eye_hi"] = _emission_material("chibi_eye_hi", (255, 252, 245))
    m["mouth"] = _emission_material("chibi_mouth", (132, 72, 58))
    return m


# ---------------------------------------------------------------------------
# low level mesh construction
# ---------------------------------------------------------------------------

def _finish_mesh(name, verts, faces, mat, coll, smooth=True):
    mesh = bpy.data.meshes.new(name + "_mesh")
    mesh.from_pydata(verts, [], faces)
    mesh.validate(verbose=False)
    mesh.update()
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.faces.ensure_lookup_table()
    if bm.faces:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    coll.objects.link(obj)
    mesh.materials.append(mat)
    for p in mesh.polygons:
        p.use_smooth = bool(smooth)
    return obj


def _loft_geometry(rings, seg=32, cap_bottom=True, cap_top=True):
    """rings: [(z, rx, ry, cx, cy), ...]"""
    verts = []
    faces = []
    n = len(rings)
    for (z, rx, ry, cx, cy) in rings:
        for j in range(seg):
            a = 2.0 * math.pi * j / seg
            verts.append((cx + rx * math.cos(a), cy + ry * math.sin(a), z))
    for i in range(n - 1):
        for j in range(seg):
            a = i * seg + j
            b = i * seg + (j + 1) % seg
            c = (i + 1) * seg + (j + 1) % seg
            d = (i + 1) * seg + j
            faces.append((a, b, c, d))
    if cap_bottom:
        z, rx, ry, cx, cy = rings[0]
        cen = len(verts)
        verts.append((cx, cy, z))
        for j in range(seg):
            faces.append((cen, (j + 1) % seg, j))
    if cap_top:
        z, rx, ry, cx, cy = rings[-1]
        cen = len(verts)
        verts.append((cx, cy, z))
        base = (n - 1) * seg
        for j in range(seg):
            faces.append((cen, base + j, base + (j + 1) % seg))
    return verts, faces


def _sphere_geometry(center, radii, rot=(0.0, 0.0, 0.0), useg=32, vseg=16):
    rx, ry, rz = radii
    R = Matrix.Identity(4)
    if any(rot):
        R = (Matrix.Rotation(rot[0], 4, "X") @
             Matrix.Rotation(rot[1], 4, "Y") @
             Matrix.Rotation(rot[2], 4, "Z"))
    c = Vector(center)
    verts = []
    faces = []
    verts.append(tuple(R @ Vector((0.0, 0.0, rz)) + c))
    for i in range(1, vseg):
        phi = math.pi * i / vseg
        sp = math.sin(phi)
        cp = math.cos(phi)
        for j in range(useg):
            th = 2.0 * math.pi * j / useg
            p = Vector((rx * sp * math.cos(th), ry * sp * math.sin(th), rz * cp))
            verts.append(tuple(R @ p + c))
    bottom = len(verts)
    verts.append(tuple(R @ Vector((0.0, 0.0, -rz)) + c))
    # top fan
    for j in range(useg):
        faces.append((0, 1 + j, 1 + (j + 1) % useg))
    # body
    for i in range(vseg - 2):
        base = 1 + i * useg
        nxt = base + useg
        for j in range(useg):
            faces.append((base + j, nxt + j, nxt + (j + 1) % useg,
                          base + (j + 1) % useg))
    # bottom fan
    base = 1 + (vseg - 2) * useg
    for j in range(useg):
        faces.append((bottom, base + (j + 1) % useg, base + j))
    return verts, faces


def _ribbon_geometry(points, widths, thickness, twists=None):
    """A vertical flat ribbon whose path is a list of (x, y, z)."""
    if not isinstance(widths, (list, tuple)):
        widths = [widths] * len(points)
    if twists is None:
        twists = [0.0] * len(points)
    verts = []
    faces = []
    half_t = thickness * 0.5
    for (x, y, z), w, tw in zip(points, widths, twists):
        hw = w * 0.5
        wx, wy = math.cos(tw), math.sin(tw)
        tx, ty = -math.sin(tw), math.cos(tw)
        verts.append((x - hw * wx - half_t * tx,
                      y - hw * wy - half_t * ty, z))
        verts.append((x + hw * wx - half_t * tx,
                      y + hw * wy - half_t * ty, z))
        verts.append((x + hw * wx + half_t * tx,
                      y + hw * wy + half_t * ty, z))
        verts.append((x - hw * wx + half_t * tx,
                      y - hw * wy + half_t * ty, z))
    for i in range(len(points) - 1):
        a = i * 4
        b = a + 4
        faces.append((a, b, b + 1, a + 1))
        faces.append((a + 1, b + 1, b + 2, a + 2))
        faces.append((a + 2, b + 2, b + 3, a + 3))
        faces.append((a + 3, b + 3, b, a))
    faces.append((0, 1, 2, 3))
    a = (len(points) - 1) * 4
    faces.append((a + 3, a + 2, a + 1, a))
    return verts, faces


def _box_geometry(center, size):
    cx, cy, cz = center
    sx, sy, sz = size
    hx, hy, hz = sx * 0.5, sy * 0.5, sz * 0.5
    verts = [
        (cx - hx, cy - hy, cz - hz), (cx + hx, cy - hy, cz - hz),
        (cx + hx, cy + hy, cz - hz), (cx - hx, cy + hy, cz - hz),
        (cx - hx, cy - hy, cz + hz), (cx + hx, cy - hy, cz + hz),
        (cx + hx, cy + hy, cz + hz), (cx - hx, cy + hy, cz + hz),
    ]
    faces = [
        (0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2),
        (2, 6, 7, 3), (3, 7, 4, 0),
    ]
    return verts, faces


def _add_outline(obj, material, thickness, coll):
    mesh = obj.data.copy()
    mesh.name = obj.data.name + "_outline"
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal * thickness
    if bm.faces:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.clear()
    mesh.materials.append(material)
    out = bpy.data.objects.new(obj.name + "_outline", mesh)
    coll.objects.link(out)
    out.visible_shadow = False
    return out


def _empty(name, coll, parent=None, location=(0.0, 0.0, 0.0), size=0.05):
    obj = bpy.data.objects.new(name, None)
    obj.empty_display_type = "PLAIN_AXES"
    obj.empty_display_size = size
    coll.objects.link(obj)
    obj.parent = parent
    obj.location = location
    return obj


# ---------------------------------------------------------------------------
# Song Jiang model
# ---------------------------------------------------------------------------

def build_songjiang(collection=None, prefix="sj", materials=None):
    """Build the Song Jiang puppet in rest pose.

    Returns a dict with the root and pivots (empties) and the groups.
    """
    scene = bpy.context.scene
    if collection is None:
        collection = bpy.data.collections.new("chibi_songjiang")
        scene.collection.children.link(collection)
    coll = collection
    M = materials or make_materials()

    groups = defaultdict(list)
    all_meshes = []

    def reg(obj, group, outline=True, outline_t=0.0045):
        groups[group].append(obj)
        all_meshes.append(obj)
        if outline and outline_t > 0:
            out = _add_outline(obj, M["outline"], outline_t, coll)
            groups[group].append(out)
            all_meshes.append(out)
        return obj

    def add_mesh(name, verts, faces, mat, group, smooth=True,
                 outline=True, outline_t=0.0045):
        obj = _finish_mesh(prefix + "_" + name, verts, faces, mat, coll,
                           smooth=smooth)
        reg(obj, group, outline, outline_t)
        return obj

    def add_sphere(name, center, radii, mat, group, rot=(0.0, 0.0, 0.0),
                   useg=32, vseg=16, smooth=True, outline=True,
                   outline_t=0.0045):
        v, f = _sphere_geometry(center, radii, rot, useg, vseg)
        return add_mesh(name, v, f, mat, group, smooth=smooth,
                        outline=outline, outline_t=outline_t)

    def add_loft(name, rings, mat, group, seg=32, smooth=True, outline=True,
                 outline_t=0.0045, cap_bottom=True, cap_top=True):
        v, f = _loft_geometry(rings, seg, cap_bottom, cap_top)
        return add_mesh(name, v, f, mat, group, smooth=smooth,
                        outline=outline, outline_t=outline_t)

    def add_ribbon(name, points, widths, thickness, mat, group,
                   outline=True, outline_t=0.0035, smooth=False,
                   twists=None):
        v, f = _ribbon_geometry(points, widths, thickness, twists)
        return add_mesh(name, v, f, mat, group, smooth=smooth,
                        outline=outline, outline_t=outline_t)

    def add_box(name, center, size, mat, group, smooth=False, outline=True,
                outline_t=0.0035):
        v, f = _box_geometry(center, size)
        return add_mesh(name, v, f, mat, group, smooth=smooth,
                        outline=outline, outline_t=outline_t)

    # ---------------- body: black official robe ----------------
    # The robe is one lofted shell; the grey trouser cuffs show below the hem
    # (the reference has no white under-skirt, so none is modelled).
    robe_rings = [
        (0.105, 0.196, 0.151, 0.0, 0.0),
        (0.140, 0.188, 0.145, 0.0, 0.0),
        (0.200, 0.174, 0.134, 0.0, 0.0),
        (0.270, 0.154, 0.120, 0.0, 0.0),
        (0.325, 0.137, 0.110, 0.0, 0.0),
        (0.355, 0.133, 0.108, 0.0, 0.0),
        (0.385, 0.137, 0.110, 0.0, 0.0),
        (0.415, 0.148, 0.115, 0.0, 0.0),
        (0.442, 0.160, 0.120, 0.0, 0.0),
        (0.465, 0.148, 0.110, 0.0, 0.0),
        (0.484, 0.105, 0.085, 0.0, 0.0),
        (0.498, 0.074, 0.064, 0.0, 0.0),
    ]
    add_loft("robe", robe_rings, M["robe"], "torso", seg=44,
             outline_t=0.005)

    # belt band
    belt_rings = [
        (0.323, 0.137, 0.111, 0.0, 0.0),
        (0.329, 0.143, 0.116, 0.0, 0.0),
        (0.360, 0.143, 0.116, 0.0, 0.0),
        (0.370, 0.136, 0.110, 0.0, 0.0),
    ]
    add_loft("belt", belt_rings, M["belt"], "torso", seg=44,
             outline_t=0.004)
    # gold buckle with dark inset
    add_box("buckle_frame", (0.0, -0.122, 0.346), (0.064, 0.015, 0.047),
            M["buckle"], "torso", smooth=False, outline=True, outline_t=0.004)
    add_box("buckle_inner", (0.0, -0.131, 0.346), (0.038, 0.010, 0.026),
            M["buckle_dark"], "torso", smooth=False, outline=False)

    # neck (mostly hidden) and a white inner collar ring
    add_loft("neck", [(0.435, 0.060, 0.058, 0.0, 0.0),
                      (0.470, 0.063, 0.060, 0.0, 0.0),
                      (0.505, 0.060, 0.058, 0.0, 0.0)],
             M["skin"], "torso", seg=24, outline=False)
    add_loft("collar_white", [(0.462, 0.068, 0.062, 0.0, 0.0),
                              (0.478, 0.074, 0.067, 0.0, 0.0),
                              (0.496, 0.070, 0.064, 0.0, 0.0)],
             M["white"], "torso", seg=32, outline=True, outline_t=0.0035)

    # white V-shaped inner collar on the chest (mostly covered by the beard)
    for sx in (-1, 1):
        pts = [(sx * 0.042, -0.108, 0.486),
               (sx * 0.027, -0.121, 0.462),
               (sx * 0.012, -0.128, 0.438),
               (sx * 0.002, -0.127, 0.420)]
        add_ribbon("collar_v%d" % sx, pts, 0.022, 0.008, M["white"],
                   "torso", outline=True, outline_t=0.0035, smooth=True)

    # black crossing lapel (one diagonal over the chest)
    pts = [(-0.088, -0.091, 0.472), (-0.045, -0.116, 0.442),
           (0.010, -0.127, 0.405), (0.062, -0.114, 0.372)]
    add_ribbon("lapel_cross", pts, 0.044, 0.012, M["robe"], "torso",
               outline=True, outline_t=0.004, smooth=True)

    # subtle front seam / skirt overlap line
    seam_pts = [(0.030, -0.110, 0.332), (0.018, -0.127, 0.275),
                (0.008, -0.148, 0.170), (0.010, -0.154, 0.110)]
    add_ribbon("skirt_seam", seam_pts, 0.008, 0.006, M["hat"], "torso",
               outline=False, smooth=True)

    # ---------------- head ----------------
    head_rings = [
        (0.472, 0.036, 0.036, 0.0, 0.0),
        (0.488, 0.080, 0.066, 0.0, 0.0),
        (0.515, 0.130, 0.105, 0.0, 0.0),
        (0.550, 0.165, 0.135, 0.0, 0.0),
        (0.590, 0.190, 0.160, 0.0, 0.0),
        (0.630, 0.202, 0.175, 0.0, 0.0),
        (0.670, 0.207, 0.182, 0.0, 0.0),
        (0.710, 0.205, 0.183, 0.0, 0.0),
        (0.750, 0.195, 0.178, 0.0, 0.0),
        (0.790, 0.175, 0.160, 0.0, 0.0),
        (0.825, 0.140, 0.128, 0.0, 0.0),
        (0.848, 0.070, 0.064, 0.0, 0.0),
    ]
    add_loft("head", head_rings, M["skin"], "head", seg=44,
             outline_t=0.005)

    # ears and inner ear shading
    for sx in (-1, 1):
        add_sphere("ear%d" % sx, (sx * 0.200, 0.006, 0.628),
                   (0.040, 0.030, 0.062), M["skin"], "head",
                   rot=(0.0, 0.0, sx * 0.16), outline_t=0.004)
        add_sphere("ear_in%d" % sx, (sx * 0.207, -0.013, 0.628),
                   (0.020, 0.014, 0.040), M["skin_dark"], "head",
                   rot=(0.0, 0.0, sx * 0.16), outline=False)

    # nose
    add_sphere("nose", (0.0, -0.183, 0.618), (0.020, 0.028, 0.018),
               M["skin"], "head", outline=False)

    # Eyes: layered ovals tangent to the face at each eye.  The tilt (0.39 rad)
    # matches the curvature of the head ellipsoid at x=0.086, so the sclera
    # stays flush in profile instead of bulging out of the silhouette.
    for sx in (-1, 1):
        ang = sx * 0.39
        P = Vector((sx * 0.086, -0.159, 0.657))
        n = Vector((math.sin(ang), -math.cos(ang), 0.0))
        rec_rot = (0.0, 0.0, ang)
        add_sphere("eye_white%d" % sx, tuple(P),
                   (0.043, 0.008, 0.048), M["eye_white"], "head",
                   rot=rec_rot, useg=24, vseg=12,
                   smooth=True, outline=True, outline_t=0.0030)
        inward = Vector((-sx * 0.003, 0.0, 0.0))
        add_sphere("iris_dark%d" % sx, tuple(P + n * 0.018 + inward),
                   (0.028, 0.005, 0.033), M["iris_dark"], "head",
                   rot=rec_rot, outline=False, useg=24, vseg=12)
        add_sphere("iris_mid%d" % sx, tuple(P + n * 0.022 + inward),
                   (0.021, 0.003, 0.026), M["iris_mid"], "head",
                   rot=rec_rot, outline=False, useg=20, vseg=10)
        add_sphere("pupil%d" % sx, tuple(P + n * 0.025 + inward),
                   (0.0105, 0.0025, 0.0165), M["pupil"], "head",
                   rot=rec_rot, outline=False, useg=16, vseg=8)
        hi = P + n * 0.029
        add_sphere("eye_hi%d" % sx,
                   (hi.x - sx * 0.010, hi.y, 0.672),
                   (0.008, 0.004, 0.011), M["eye_hi"], "head",
                   outline=False, useg=12, vseg=6)
        add_sphere("eye_hi2%d" % sx,
                   (hi.x + sx * 0.011, hi.y, 0.645),
                   (0.0045, 0.003, 0.0055), M["eye_hi"], "head",
                   outline=False, useg=20, vseg=10)
    # thick eyebrows, angled down toward the nose
    for sx in (-1, 1):
        add_sphere("brow%d" % sx, (sx * 0.093, -0.160, 0.724),
                   (0.064, 0.020, 0.017), M["hair"], "head",
                   rot=(0.0, -sx * 0.16, 0.0), outline=True,
                   outline_t=0.0030)

    # moustache (two curved pieces per side) and small mouth
    for sx in (-1, 1):
        add_sphere("moustache%d" % sx, (sx * 0.050, -0.160, 0.586),
                   (0.044, 0.016, 0.014), M["hair"], "head",
                   rot=(0.0, -sx * 0.28, 0.0), outline=True,
                   outline_t=0.0025)
        add_sphere("moustache_tip%d" % sx, (sx * 0.094, -0.152, 0.606),
                   (0.021, 0.012, 0.012), M["hair"], "head",
                   rot=(0.0, -sx * 0.55, 0.0), outline=True,
                   outline_t=0.0020)
    add_sphere("mouth", (0.0, -0.148, 0.560), (0.030, 0.008, 0.006),
               M["mouth"], "head", outline=False, useg=20, vseg=8)

    # chin beard: wide at the chin, narrowing into a long point on the chest
    beard_rings = [
        (0.360, 0.004, 0.004, 0.0, -0.123),
        (0.395, 0.017, 0.013, 0.0, -0.130),
        (0.440, 0.032, 0.022, 0.0, -0.140),
        (0.490, 0.050, 0.031, 0.0, -0.149),
        (0.525, 0.052, 0.031, 0.0, -0.151),
        (0.550, 0.046, 0.028, 0.0, -0.148),
        (0.570, 0.032, 0.021, 0.0, -0.142),
    ]
    add_loft("beard", beard_rings, M["hair"], "head", seg=28,
             outline=True, outline_t=0.0035)
    # a few lighter strands so the beard does not read as a solid teardrop
    for sx, off in ((0, 0.0), (-1, 0.018), (1, 0.018)):
        bx = sx * off
        pts = [(bx * 0.7, -0.166, 0.556),
               (bx, -0.178, 0.520),
               (bx * 0.8, -0.182, 0.472),
               (bx * 0.5, -0.176, 0.425),
               (bx * 0.25, -0.159, 0.388)]
        add_ribbon("beard_strand%d" % sx, pts, 0.008, 0.004,
                   M["hair_hi"], "head", outline=False, smooth=True)

    # back hair mass and sideburns
    add_sphere("hair_back", (0.0, 0.088, 0.662), (0.212, 0.128, 0.158),
               M["hair"], "head", outline=True, outline_t=0.0045)
    # Two loose side locks frame the face the way the reference art does.
    for sx in (-1, 1):
        lock_pts = [
            (sx * 0.183, -0.040, 0.760),
            (sx * 0.198, -0.030, 0.720),
            (sx * 0.204, -0.018, 0.670),
            (sx * 0.202, -0.010, 0.620),
            (sx * 0.193, -0.010, 0.570),
            (sx * 0.176, -0.005, 0.526),
        ]
        add_ribbon("hair_lock%d" % sx, lock_pts,
                   [0.034, 0.042, 0.046, 0.044, 0.038, 0.026],
                   0.024, M["hair"], "head", outline=True,
                   outline_t=0.0040, smooth=True)

    # pink cheek blush
    for sx in (-1, 1):
        add_sphere("blush%d" % sx, (sx * 0.126, -0.127, 0.598),
                   (0.035, 0.006, 0.020), M["blush"], "head",
                   rot=(0.0, 0.0, sx * 0.16), outline=False,
                   useg=20, vseg=8)

    # ---------------- black gauze cap (futou) ----------------
    hat_band_rings = [
        (0.764, 0.210, 0.193, 0.0, 0.004),
        (0.772, 0.218, 0.201, 0.0, 0.006),
        (0.806, 0.218, 0.201, 0.0, 0.010),
        (0.835, 0.212, 0.195, 0.0, 0.014),
        (0.851, 0.205, 0.188, 0.0, 0.016),
    ]
    add_loft("hat_band", hat_band_rings, M["hat"], "head", seg=44,
             outline_t=0.005)
    hat_crown_rings = [
        (0.846, 0.208, 0.194, 0.0, 0.014),
        (0.878, 0.214, 0.198, 0.0, 0.018),
        (0.925, 0.201, 0.183, 0.0, 0.030),
        (0.975, 0.181, 0.161, 0.0, 0.044),
        (1.020, 0.151, 0.132, 0.0, 0.056),
        (1.050, 0.101, 0.086, 0.0, 0.066),
        (1.062, 0.040, 0.034, 0.0, 0.070),
    ]
    add_loft("hat_crown", hat_crown_rings, M["hat"], "head", seg=44,
             outline_t=0.005)
    # crown centre seam (front to back)
    seam_pts = [(0.0, -0.148, 0.930), (0.0, -0.105, 0.985),
                (0.0, -0.045, 1.034), (0.0, 0.025, 1.061),
                (0.0, 0.085, 1.058)]
    add_ribbon("hat_seam", seam_pts, 0.014, 0.006, M["hat"], "head",
               outline=False, smooth=True)

    # top knot / bow on the front of the crown
    add_sphere("hat_bow_knot", (0.0, -0.060, 1.045), (0.022, 0.018, 0.024),
               M["hat"], "head", outline_t=0.0035)
    for sx in (-1, 1):
        add_sphere("hat_bow_loop%d" % sx, (sx * 0.050, -0.050, 1.050),
                   (0.052, 0.018, 0.028), M["hat"], "head",
                   rot=(0.0, -sx * 0.22, 0.0), outline_t=0.0035)

    # back knot and small loops
    add_sphere("hat_back_knot", (0.0, 0.208, 0.772), (0.034, 0.028, 0.032),
               M["hat"], "head", outline_t=0.0035)
    for sx in (-1, 1):
        add_sphere("hat_back_loop%d" % sx, (sx * 0.050, 0.199, 0.784),
                   (0.044, 0.020, 0.027), M["hat"], "head",
                   rot=(0.0, -sx * 0.18, 0.0), outline_t=0.0035)

    # ---------------- hat ribbons (separate pivot for walk sway) ----------------
    for sx in (-1, 1):
        pts = [
            (sx * 0.035, 0.216, 0.782),
            (sx * 0.060, 0.224, 0.742),
            (sx * 0.080, 0.214, 0.680),
            (sx * 0.090, 0.196, 0.612),
            (sx * 0.086, 0.176, 0.536),
            (sx * 0.070, 0.160, 0.462),
            (sx * 0.058, 0.150, 0.392),
        ]
        add_ribbon("hat_ribbon%d" % sx, pts, 0.042, 0.007, M["hat"],
                   "ribbon", outline=True, outline_t=0.0035, smooth=True,
                   twists=[0.0, 0.08, 0.22, 0.38, 0.52, 0.64, 0.72])

    # ---------------- arms: wide black sleeves and hands ----------------
    for sx, tag in ((-1, "L"), (1, "R")):
        rings = [
            (0.448, 0.047, 0.060, sx * 0.152, 0.004),
            (0.410, 0.058, 0.072, sx * 0.156, 0.004),
            (0.350, 0.068, 0.082, sx * 0.164, 0.002),
            (0.290, 0.074, 0.085, sx * 0.172, 0.000),
            (0.242, 0.069, 0.078, sx * 0.178, -0.002),
            (0.216, 0.061, 0.069, sx * 0.178, -0.004),
        ]
        add_loft("sleeve" + tag, rings, M["robe"], "arm" + tag, seg=32,
                 outline_t=0.0045)
        add_sphere("hand" + tag, (sx * 0.184, -0.018, 0.194),
                   (0.036, 0.039, 0.050), M["skin"], "arm" + tag,
                   outline_t=0.0035)
        add_sphere("thumb" + tag, (sx * 0.168, -0.050, 0.200),
                   (0.017, 0.018, 0.027), M["skin"], "arm" + tag,
                   rot=(0.0, 0.0, sx * 0.35), outline_t=0.0025)

    # ---------------- legs, trousers and boots ----------------
    for sx, tag in ((-1, "L"), (1, "R")):
        # trouser cuff below the robe hem
        add_loft("trouser" + tag, [
            (0.050, 0.047, 0.050, sx * 0.068, 0.000),
            (0.090, 0.052, 0.055, sx * 0.068, 0.000),
            (0.155, 0.056, 0.058, sx * 0.068, 0.000),
        ], M["trouser"], "leg" + tag, seg=24, outline_t=0.0035,
            cap_top=True)
        # sole, foot upper, ankle shaft
        add_sphere("sole" + tag, (sx * 0.068, -0.040, 0.012),
                   (0.061, 0.084, 0.012), M["sole"], "leg" + tag,
                   outline_t=0.0030, useg=24, vseg=10)
        add_sphere("boot" + tag, (sx * 0.068, -0.038, 0.039),
                   (0.055, 0.079, 0.034), M["boot"], "leg" + tag,
                   outline_t=0.0040, useg=28, vseg=12)
        add_sphere("boot_shaft" + tag, (sx * 0.068, 0.012, 0.078),
                   (0.044, 0.051, 0.050), M["boot"], "leg" + tag,
                   outline_t=0.0035, useg=24, vseg=10)

    # ---------------- hierarchy ----------------
    root = _empty(prefix + "_root", coll)
    torso = _empty(prefix + "_torso", coll, parent=root,
                   location=(0.0, 0.0, 0.360))
    head = _empty(prefix + "_head", coll, parent=torso,
                  location=(0.0, 0.0, 0.140))
    arm_l = _empty(prefix + "_armL", coll, parent=torso,
                   location=(-0.152, 0.0, 0.088))
    arm_r = _empty(prefix + "_armR", coll, parent=torso,
                   location=(0.152, 0.0, 0.088))
    ribbon = _empty(prefix + "_ribbon", coll, parent=head,
                    location=(0.0, 0.216, 0.278))
    leg_l = _empty(prefix + "_legL", coll, parent=root,
                   location=(-0.068, 0.0, 0.190))
    leg_r = _empty(prefix + "_legR", coll, parent=root,
                   location=(0.068, 0.0, 0.190))

    bpy.context.view_layer.update()

    empties = {
        "torso": torso, "head": head,
        "armL": arm_l, "armR": arm_r,
        "ribbon": ribbon,
        "legL": leg_l, "legR": leg_r,
    }
    for group, empty in empties.items():
        inv = empty.matrix_world.inverted()
        for obj in groups.get(group, []):
            obj.parent = empty
            obj.matrix_parent_inverse = inv

    bpy.context.view_layer.update()
    # cache rest transforms for the animation driver
    rest = {
        "torso_loc": torso.location.copy(),
        "torso_rot": torso.rotation_euler.copy(),
        "head_rot": head.rotation_euler.copy(),
        "armL_rot": arm_l.rotation_euler.copy(),
        "armR_rot": arm_r.rotation_euler.copy(),
        "ribbon_rot": ribbon.rotation_euler.copy(),
        "legL_rot": leg_l.rotation_euler.copy(),
        "legR_rot": leg_r.rotation_euler.copy(),
    }
    return {
        "prefix": prefix,
        "collection": coll,
        "root": root,
        "empties": empties,
        "groups": dict(groups),
        "meshes": all_meshes,
        "rest": rest,
        "materials": M,
    }


# ---------------------------------------------------------------------------
# stage, pose and render
# ---------------------------------------------------------------------------

def setup_stage():
    scene = bpy.context.scene
    # Remove any old stage objects from a previous run.
    for name in ("ChibiCam", "ChibiSun"):
        old = bpy.data.objects.get(name)
        if old is not None:
            bpy.data.objects.remove(old, do_unlink=True)

    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = RENDER_W
    scene.render.resolution_y = RENDER_H
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "8"
    try:
        scene.render.use_freestyle = False
    except Exception:
        pass
    try:
        scene.eevee.taa_render_samples = 32
    except Exception:
        pass
    try:
        scene.view_settings.view_transform = "Standard"
        scene.view_settings.look = "None"
    except Exception:
        pass
    scene.view_settings.exposure = 0.0

    # World: transparent film but keep lighting deterministic (no sky light).
    if scene.world is None:
        scene.world = bpy.data.worlds.new("ChibiWorld")
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes.get("Background")
    if bg is not None:
        bg.inputs[0].default_value = (0.0, 0.0, 0.0, 1.0)
        bg.inputs[1].default_value = 0.0

    cam_data = bpy.data.cameras.new("ChibiCam")
    cam = bpy.data.objects.new("ChibiCam", cam_data)
    scene.collection.objects.link(cam)
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = ORTHO_SCALE
    cam_data.sensor_fit = "HORIZONTAL"
    cam.location = (0.0, -6.0, CAM_Z)
    cam.rotation_euler = (math.radians(90.0), 0.0, 0.0)
    scene.camera = cam

    sun_data = bpy.data.lights.new("ChibiSun", "SUN")
    sun = bpy.data.objects.new("ChibiSun", sun_data)
    scene.collection.objects.link(sun)
    sun_data.energy = 3.2
    sun_data.use_shadow = False
    # from upper-left-front, towards the origin
    sun.rotation_euler = Vector((3.0, 4.0, -5.0)).to_track_quat("-Z", "Y").to_euler()
    return cam, sun


ACTION_SPECS = {
    "attack": {"frames": 5, "loop": False,
               "note": "both palms push forward, one-shot"},
    "hit": {"frames": 4, "loop": False,
            "note": "struck backwards, arms flung out, one-shot"},
    "happy": {"frames": 5, "loop": True,
              "note": "little joyful jump with both arms out"},
    "sad": {"frames": 5, "loop": True,
            "note": "slumped shoulders, head down and gentle sway"},
}

# Per-frame pose values.  Angles are radians; ``root_fwd`` is a step along the
# facing direction and ``root_z`` is the vertical offset used for jumps/knockback.
ACTION_POSES = {
    "attack": [
        dict(root_fwd=-0.010, torso_x=-0.10, head_x=-0.05,
             armL_x=0.50, armL_y=0.10, armR_x=0.58, armR_y=-0.10,
             legL=0.10, legR=-0.12, ribbon_x=0.10),
        dict(root_fwd=0.035, torso_x=0.16, torso_z=-0.05, head_x=0.05,
             armL_x=-1.25, armL_y=0.12, armR_x=-1.33, armR_y=-0.12,
             legL=-0.20, legR=0.18, ribbon_x=-0.16),
        dict(root_fwd=0.050, torso_x=0.20, torso_z=-0.04, head_x=0.03,
             armL_x=-1.38, armL_y=0.14, armR_x=-1.42, armR_y=-0.14,
             legL=-0.22, legR=0.20, ribbon_x=-0.10),
        dict(root_fwd=0.040, torso_x=0.15, torso_z=-0.03, head_x=0.02,
             armL_x=-1.25, armL_y=0.10, armR_x=-1.30, armR_y=-0.10,
             legL=-0.18, legR=0.16, ribbon_x=-0.04),
        dict(root_fwd=0.015, torso_x=0.05, head_x=0.0,
             armL_x=-0.28, armL_y=0.03, armR_x=-0.30, armR_y=-0.03,
             legL=-0.06, legR=0.05, ribbon_x=0.04),
    ],
    "hit": [
        dict(root_fwd=-0.012, root_z=0.008, torso_x=-0.16, head_x=-0.10,
             armL_x=0.30, armL_y=0.40, armR_x=0.32, armR_y=-0.40,
             legL=-0.08, legR=0.08, ribbon_x=0.16),
        dict(root_fwd=-0.018, root_z=0.015, torso_x=-0.22, head_x=-0.16,
             armL_x=0.32, armL_y=0.55, armR_x=0.34, armR_y=-0.55,
             legL=-0.12, legR=0.12, ribbon_x=0.22),
        dict(root_fwd=-0.020, torso_x=-0.10, head_x=-0.05,
             armL_x=0.20, armL_y=0.25, armR_x=0.22, armR_y=-0.25,
             legL=-0.13, legR=0.13, ribbon_x=0.10),
        dict(root_fwd=0.0, torso_x=0.02, head_x=0.0,
             armL_x=0.05, armL_y=0.05, armR_x=0.05, armR_y=-0.05,
             legL=-0.03, legR=0.03, ribbon_x=0.02),
    ],
    "happy": [
        dict(root_z=0.0, torso_x=0.04, head_x=0.02,
             armL_y=0.32, armR_y=-0.32, legL=-0.03, legR=0.03,
             ribbon_x=0.02),
        dict(root_z=0.030, torso_x=-0.04, head_x=-0.06,
             armL_x=-0.25, armL_y=0.72, armR_x=-0.25, armR_y=-0.72,
             legL=-0.09, legR=0.09, ribbon_x=0.12),
        dict(root_z=0.055, torso_x=-0.07, head_x=-0.09,
             armL_x=-0.30, armL_y=0.86, armR_x=-0.30, armR_y=-0.86,
             legL=-0.15, legR=0.15, ribbon_x=0.20),
        dict(root_z=0.028, torso_x=-0.02, head_x=-0.04,
             armL_x=-0.22, armL_y=0.70, armR_x=-0.22, armR_y=-0.70,
             legL=-0.08, legR=0.08, ribbon_x=0.11),
        dict(root_z=0.0, torso_x=0.06, head_x=0.03,
             armL_y=0.40, armR_y=-0.40, legL=-0.04, legR=0.04,
             ribbon_x=0.0),
    ],
    "sad": [
        dict(root_z=-0.005, torso_x=0.16, head_x=0.22,
             armL_x=0.10, armL_y=-0.03, armR_x=0.10, armR_y=0.03,
             legL=-0.04, legR=0.04, ribbon_x=0.04),
        dict(root_z=-0.008, torso_x=0.19, torso_y=0.035, head_x=0.26,
             head_y=0.06, armL_x=0.12, armL_y=-0.04, armR_x=0.12,
             armR_y=0.04, legL=-0.05, legR=0.05, ribbon_x=0.06),
        dict(root_z=-0.012, torso_x=0.22, head_x=0.30,
             armL_x=0.15, armL_y=-0.04, armR_x=0.15, armR_y=0.04,
             legL=-0.06, legR=0.06, ribbon_x=0.08),
        dict(root_z=-0.008, torso_x=0.19, torso_y=-0.035, head_x=0.26,
             head_y=-0.06, armL_x=0.12, armL_y=-0.04, armR_x=0.12,
             armR_y=0.04, legL=-0.05, legR=0.05, ribbon_x=0.06),
        dict(root_z=-0.005, torso_x=0.17, head_x=0.23,
             armL_x=0.10, armL_y=-0.03, armR_x=0.10, armR_y=0.03,
             legL=-0.04, legR=0.04, ribbon_x=0.04),
    ],
}


def _pose_frame(char, direction_deg, frame, action="walk"):
    """Apply one pose.

    ``action="walk"`` keeps the original convention (frame 0 idle, 1-4 walk).
    The other actions index their own frame lists from ACTION_POSES.
    """
    root = char["root"]
    e = char["empties"]
    rest = char["rest"]

    # defaults
    p = {
        "root_z": 0.0, "root_fwd": 0.0, "torso_bob": 0.0,
        "torso_x": 0.0, "torso_y": 0.0, "torso_z": 0.0,
        "head_x": 0.0, "head_y": 0.0, "head_z": 0.0,
        "armL_x": 0.0, "armL_y": 0.0, "armL_z": 0.0,
        "armR_x": 0.0, "armR_y": 0.0, "armR_z": 0.0,
        "legL": 0.0, "legR": 0.0, "ribbon_x": 0.0,
    }
    if action == "walk":
        if frame == 1:
            # left leg forward, right arm forward
            p.update(legL=-0.30, legR=0.28, armL_x=0.20, armR_x=-0.22,
                     torso_bob=0.006, torso_x=-0.012, head_x=0.010,
                     ribbon_x=0.050)
        elif frame == 2:
            p.update(legL=0.07, legR=-0.08, armL_x=-0.04, armR_x=0.04,
                     torso_bob=0.016, head_x=-0.004, ribbon_x=0.020)
        elif frame == 3:
            p.update(legL=0.28, legR=-0.30, armL_x=-0.22, armR_x=0.20,
                     torso_bob=0.006, torso_x=-0.012, head_x=0.010,
                     ribbon_x=-0.030)
        elif frame == 4:
            p.update(legL=-0.08, legR=0.07, armL_x=0.04, armR_x=-0.04,
                     torso_bob=0.016, head_x=-0.004, ribbon_x=-0.010)
    else:
        p.update(ACTION_POSES[action][frame % ACTION_SPECS[action]["frames"]])

    # Optional per-character damping for a given action (used for broad
    # armoured / caped characters so the hit pose stays inside the 128px frame).
    scales = char.get("pose_scales", {}).get(action)
    if scales:
        for key, factor in scales.items():
            if key in p:
                p[key] *= factor

    rad = math.radians(direction_deg)
    root.rotation_euler = (0.0, 0.0, rad)
    root.location = (
        math.sin(rad) * p["root_fwd"],
        -math.cos(rad) * p["root_fwd"],
        p["root_z"],
    )
    e["torso"].location = (rest["torso_loc"].x, rest["torso_loc"].y,
                           rest["torso_loc"].z + p["torso_bob"])
    e["torso"].rotation_euler = (p["torso_x"], p["torso_y"], p["torso_z"])
    e["head"].rotation_euler = (p["head_x"], p["head_y"], p["head_z"])
    e["armL"].rotation_euler = (p["armL_x"], p["armL_y"], p["armL_z"])
    e["armR"].rotation_euler = (p["armR_x"], p["armR_y"], p["armR_z"])
    e["ribbon"].rotation_euler = (p["ribbon_x"], 0.0, 0.0)
    e["legL"].rotation_euler = (p["legL"], 0.0, 0.0)
    e["legR"].rotation_euler = (p["legR"], 0.0, 0.0)
    bpy.context.view_layer.update()


def render_strip_frames(char, outdir, directions=None, frames=range(5),
                        prefix=None):
    """Render individual 4x frames for the requested directions/frames."""
    scene = bpy.context.scene
    outdir = Path(outdir)
    outdir.mkdir(parents=True, exist_ok=True)
    directions = directions or DIRECTIONS
    prefix = prefix or CHARACTER_ID
    for name, deg in directions:
        for frame in frames:
            _pose_frame(char, deg, frame)
            scene.render.filepath = str(outdir / f"{prefix}-{name}-f{frame}@4x.png")
            bpy.ops.render.render(write_still=True)
            print("RENDERED", name, frame, flush=True)


def render_action_frames(char, action, outdir, directions=None, prefix=None):
    """Render every frame of one action for the requested directions."""
    scene = bpy.context.scene
    outdir = Path(outdir)
    outdir.mkdir(parents=True, exist_ok=True)
    directions = directions or DIRECTIONS
    prefix = prefix or CHARACTER_ID
    count = ACTION_SPECS[action]["frames"]
    for name, deg in directions:
        for frame in range(count):
            _pose_frame(char, deg, frame, action=action)
            scene.render.filepath = str(
                outdir / f"{prefix}-{action}-{name}-f{frame}@4x.png"
            )
            bpy.ops.render.render(write_still=True)
            print("RENDERED", action, name, frame, flush=True)


def build_and_stage():
    """Fresh factory scene + Song Jiang + stage.  For the sample driver."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = "METRIC"
    cam, sun = setup_stage()
    char = build_songjiang()
    return char, cam, sun
