#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Builders for the rest of the Water Margin chibi roster.

The animation rig and pose tables live in ``chibi_v3.py`` and are shared with
Song Jiang.  This module only provides reusable geometry helpers and the
character-specific models.  Each character is rendered in a fresh Blender
scene, so material names are prefixed with the character id.
"""
from __future__ import annotations

import math
from collections import defaultdict
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

import chibi_v3 as ch


ROOT = Path(__file__).resolve().parent.parent

# Common toon materials, overridden/extended per character.
COMMON_TOON = {
    "skin": ((255, 198, 160), (214, 143, 117)),
    "skin_dark": ((208, 138, 112), (170, 102, 82)),
    "blush": ((248, 173, 148), (230, 145, 124), 0.40),
    "hair": ((37, 35, 36), (17, 16, 17)),
    "hair_hi": ((76, 69, 63), (40, 36, 33)),
    "robe": ((52, 51, 55), (26, 25, 28)),
    "belt": ((65, 62, 64), (34, 32, 34)),
    "white": ((228, 223, 211), (168, 163, 153)),
    "gold": ((205, 165, 85), (140, 105, 45)),
    "boot": ((40, 38, 41), (19, 18, 20)),
    "sole": ((152, 145, 132), (100, 96, 89)),
    "pants": ((90, 86, 82), (52, 48, 46)),
    "red": ((160, 45, 40), (95, 25, 25)),
    "blue": ((48, 72, 96), (28, 42, 58)),
    "tie": ((75, 65, 60), (40, 34, 31)),
}

DEFAULT_EMISSIONS = {
    "eye_white": (245, 238, 233),
    "iris_dark": (70, 48, 36),
    "iris_mid": (128, 88, 56),
    "pupil": (22, 15, 13),
    "eye_hi": (255, 252, 245),
    "mouth_inner": (66, 22, 22),
    "teeth": (242, 236, 224),
    "lips": (164, 60, 62),
}


def make_materials(prefix: str, toon=None, emissions=None):
    m = {}
    m["outline"] = ch._emission_material(f"{prefix}_outline", (6, 6, 8))
    m["outline"].use_backface_culling = True
    colors = dict(COMMON_TOON)
    if toon:
        colors.update(toon)
    for key, spec in colors.items():
        lit, shadow = spec[0], spec[1]
        threshold = spec[2] if len(spec) > 2 else 0.34
        m[key] = ch._toon_material(f"{prefix}_{key}", lit, shadow, threshold)
    eye = dict(DEFAULT_EMISSIONS)
    if emissions:
        eye.update(emissions)
    for key, rgb in eye.items():
        m[key] = ch._emission_material(f"{prefix}_{key}", rgb)
    return m


def _tube_geometry(points, radii, sides=8, cap=True):
    """A round tapered tube along an arbitrary 3D polyline."""
    pts = [Vector(p) for p in points]
    if len(pts) < 2:
        raise ValueError("tube needs at least two points")
    if not isinstance(radii, (list, tuple)):
        radii = [radii] * len(pts)
    if len(radii) != len(pts):
        raise ValueError("tube radii must match points")
    tangents = []
    for i in range(len(pts)):
        if i == 0:
            t = pts[1] - pts[0]
        elif i == len(pts) - 1:
            t = pts[-1] - pts[-2]
        else:
            t = pts[i + 1] - pts[i - 1]
        if t.length < 1e-9:
            t = Vector((0.0, 0.0, 1.0))
        tangents.append(t.normalized())
    ref = Vector((0.0, 0.0, 1.0))
    if abs(tangents[0].dot(ref)) > 0.9:
        ref = Vector((0.0, 1.0, 0.0))
    normal = tangents[0].cross(ref).normalized()
    prev_t = tangents[0]
    verts = []
    for i, (p, t, r) in enumerate(zip(pts, tangents, radii)):
        if i > 0:
            q = prev_t.rotation_difference(t)
            normal = q @ normal
            normal = (normal - t * normal.dot(t)).normalized()
        binormal = t.cross(normal).normalized()
        for j in range(sides):
            a = 2.0 * math.pi * j / sides
            verts.append(tuple(
                p + normal * (math.cos(a) * r) + binormal * (math.sin(a) * r)
            ))
        prev_t = t
    faces = []
    for i in range(len(pts) - 1):
        a = i * sides
        b = a + sides
        for j in range(sides):
            n = (j + 1) % sides
            faces.append((a + j, a + n, b + n, b + j))
    if cap:
        start = len(verts)
        verts.append(tuple(pts[0]))
        end = len(verts)
        verts.append(tuple(pts[-1]))
        for j in range(sides):
            n = (j + 1) % sides
            faces.append((start, n, j))
            base = (len(pts) - 1) * sides
            faces.append((end, base + j, base + n))
    return verts, faces


class Builder:
    """Small wrapper around the mesh + outline helpers used by chibi_v3."""

    def __init__(self, prefix, materials, collection=None):
        scene = bpy.context.scene
        if collection is None:
            collection = bpy.data.collections.new(f"chibi_{prefix}")
            scene.collection.children.link(collection)
        self.prefix = prefix
        self.coll = collection
        self.materials = materials
        self.groups = defaultdict(list)
        self.all_meshes = []

    def reg(self, obj, group, outline=True, outline_t=0.0045):
        self.groups[group].append(obj)
        self.all_meshes.append(obj)
        if outline and outline_t > 0:
            out = ch._add_outline(obj, self.materials["outline"], outline_t, self.coll)
            self.groups[group].append(out)
            self.all_meshes.append(out)
        return obj

    def add_mesh(self, name, verts, faces, mat, group, smooth=True,
                 outline=True, outline_t=0.0045, recalc=False):
        obj = ch._finish_mesh(
            self.prefix + "_" + name, verts, faces, mat, self.coll,
            smooth=smooth,
        )
        if recalc:
            bm = bmesh.new()
            bm.from_mesh(obj.data)
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
            bm.to_mesh(obj.data)
            bm.free()
        self.reg(obj, group, outline, outline_t)
        return obj

    def add_sphere(self, name, center, radii, mat, group,
                   rot=(0.0, 0.0, 0.0), useg=32, vseg=16, smooth=True,
                   outline=True, outline_t=0.0045):
        v, f = ch._sphere_geometry(center, radii, rot, useg, vseg)
        return self.add_mesh(name, v, f, mat, group, smooth=smooth,
                             outline=outline, outline_t=outline_t)

    def add_loft(self, name, rings, mat, group, seg=32, smooth=True,
                 outline=True, outline_t=0.0045, cap_bottom=True,
                 cap_top=True):
        v, f = ch._loft_geometry(rings, seg, cap_bottom, cap_top)
        return self.add_mesh(name, v, f, mat, group, smooth=smooth,
                             outline=outline, outline_t=outline_t)

    def add_ribbon(self, name, points, widths, thickness, mat, group,
                   outline=True, outline_t=0.0035, smooth=False,
                   twists=None):
        v, f = ch._ribbon_geometry(points, widths, thickness, twists)
        return self.add_mesh(name, v, f, mat, group, smooth=smooth,
                             outline=outline, outline_t=outline_t)

    def add_box(self, name, center, size, mat, group, smooth=False,
                outline=True, outline_t=0.0035):
        v, f = ch._box_geometry(center, size)
        return self.add_mesh(name, v, f, mat, group, smooth=smooth,
                             outline=outline, outline_t=outline_t)

    def add_tube(self, name, points, radii, mat, group, sides=10,
                 outline=True, outline_t=0.0035, smooth=True):
        v, f = _tube_geometry(points, radii, sides=sides)
        return self.add_mesh(name, v, f, mat, group, smooth=smooth,
                             outline=outline, outline_t=outline_t,
                             recalc=True)


def add_base_head(B: Builder, width=1.0, depth=1.0, ear_scale=1.0,
                  ears=True, skin="skin", skin_dark="skin_dark"):
    rings = [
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
    rings = [(z, rx * width, ry * depth, cx, cy) for z, rx, ry, cx, cy in rings]
    B.add_loft("head", rings, B.materials[skin], "head", seg=44,
               outline_t=0.005)
    if ears:
        for sx in (-1, 1):
            B.add_sphere(
                "ear%d" % sx, (sx * 0.200 * width, 0.006, 0.628),
                (0.040 * width * ear_scale, 0.030 * depth, 0.062 * ear_scale),
                B.materials[skin], "head", rot=(0.0, 0.0, sx * 0.16),
                outline_t=0.004,
            )
            B.add_sphere(
                "ear_in%d" % sx,
                (sx * 0.207 * width, -0.013, 0.628),
                (0.020 * width * ear_scale, 0.014 * depth, 0.040 * ear_scale),
                B.materials[skin_dark], "head", rot=(0.0, 0.0, sx * 0.16),
                outline=False,
            )


def add_eye_pair(B: Builder, *, center_x=0.086, center_y=-0.159,
                 center_z=0.657, angle=0.39,
                 sclera=(0.043, 0.008, 0.048),
                 iris=(0.028, 0.005, 0.033),
                 iris_mid=(0.021, 0.003, 0.026),
                 pupil=(0.0105, 0.0025, 0.0165),
                 iris_mat="iris_dark", iris_mid_mat="iris_mid",
                 lash=False, lash_mat="hair", lash_z=0.040,
                 lash_size=(0.049, 0.007, 0.009)):
    for sx in (-1, 1):
        ang = sx * angle
        P = Vector((sx * center_x, center_y, center_z))
        n = Vector((math.sin(ang), -math.cos(ang), 0.0))
        rot = (0.0, 0.0, ang)
        B.add_sphere(
            "eye_white%d" % sx, tuple(P), sclera, B.materials["eye_white"],
            "head", rot=rot, useg=24, vseg=12, outline=True,
            outline_t=0.0030,
        )
        inward = Vector((-sx * 0.003, 0.0, 0.0))
        B.add_sphere(
            "iris_dark%d" % sx, tuple(P + n * 0.018 + inward), iris,
            B.materials[iris_mat], "head", rot=rot, outline=False,
            useg=24, vseg=12,
        )
        B.add_sphere(
            "iris_mid%d" % sx, tuple(P + n * 0.022 + inward), iris_mid,
            B.materials[iris_mid_mat], "head", rot=rot, outline=False,
            useg=20, vseg=10,
        )
        B.add_sphere(
            "pupil%d" % sx, tuple(P + n * 0.025 + inward), pupil,
            B.materials["pupil"], "head", rot=rot, outline=False,
            useg=16, vseg=8,
        )
        hi = P + n * 0.029
        B.add_sphere(
            "eye_hi%d" % sx,
            (hi.x - sx * 0.010, hi.y, center_z + 0.015),
            (0.008, 0.004, 0.011), B.materials["eye_hi"], "head",
            outline=False, useg=12, vseg=6,
        )
        B.add_sphere(
            "eye_hi2%d" % sx,
            (hi.x + sx * 0.011, hi.y, center_z - 0.012),
            (0.0045, 0.003, 0.0055), B.materials["eye_hi"], "head",
            outline=False, useg=20, vseg=10,
        )
        if lash:
            B.add_sphere(
                "lash%d" % sx,
                (P + n * 0.010 + Vector((0.0, 0.0, lash_z))),
                lash_size, B.materials[lash_mat], "head", rot=rot,
                outline=True, outline_t=0.0020, useg=20, vseg=8,
            )


def add_brows(B: Builder, *, mat="hair", center_x=0.093, y=-0.160,
              z=0.724, radii=(0.064, 0.020, 0.017), rot_y=0.16,
              tilt_z=0.0, name="brow", outline_t=0.0030, outline=True):
    for sx in (-1, 1):
        B.add_sphere(
            "%s%d" % (name, sx), (sx * center_x, y, z), radii,
            B.materials[mat], "head",
            rot=(0.0, -sx * rot_y, sx * tilt_z), outline=outline,
            outline_t=outline_t,
        )


def add_blush(B: Builder, *, x=0.126, y=-0.127, z=0.598,
              radii=(0.035, 0.006, 0.020), name="blush"):
    for sx in (-1, 1):
        B.add_sphere(
            "%s%d" % (name, sx), (sx * x, y, z), radii,
            B.materials["blush"], "head",
            rot=(0.0, 0.0, sx * 0.16), outline=False, useg=20, vseg=8,
        )


def add_nose(B: Builder, *, center=(0.0, -0.183, 0.618),
             radii=(0.020, 0.028, 0.018), mat="skin", outline=False):
    B.add_sphere("nose", center, radii, B.materials[mat], "head",
                 outline=outline, outline_t=0.0025)


def add_smile(B: Builder, *, center=(0.0, -0.158, 0.560),
              radius_x=0.028, radius_y=0.007, radius_z=0.008,
              mat="lips", lift=0.004, outline=True):
    x, y, z = center
    B.add_sphere("mouth_center", (x, y, z),
                 (radius_x, radius_y, radius_z), B.materials[mat],
                 "head", outline=outline, outline_t=0.0015,
                 useg=24, vseg=8)
    for sx in (-1, 1):
        B.add_sphere(
            "mouth_corner%d" % sx,
            (x + sx * radius_x * 0.75, y + 0.004, z + lift),
            (radius_x * 0.45, radius_y, radius_z * 0.8),
            B.materials[mat], "head", rot=(0.0, 0.0, sx * 0.35),
            outline=outline, outline_t=0.0010, useg=16, vseg=6,
        )


def add_standard_boots(B: Builder, *, leg_x, tag, sx, boot_mat="boot",
                       sole_mat="sole", scale=1.0, shaft_scale=1.0,
                       shaft_height=1.0):
    B.add_sphere(
        "sole" + tag, (sx * leg_x, -0.040, 0.012),
        (0.061 * scale, 0.084 * scale, 0.012 * scale),
        B.materials[sole_mat], "leg" + tag, outline_t=0.0030,
        useg=24, vseg=10,
    )
    B.add_sphere(
        "boot" + tag, (sx * leg_x, -0.038, 0.039),
        (0.055 * scale, 0.079 * scale, 0.034 * scale),
        B.materials[boot_mat], "leg" + tag, outline_t=0.0040,
        useg=28, vseg=12,
    )
    B.add_sphere(
        "boot_shaft" + tag,
        (sx * leg_x, 0.012, 0.078 * shaft_height),
        (0.044 * shaft_scale, 0.051 * shaft_scale, 0.050 * shaft_scale * shaft_height),
        B.materials[boot_mat], "leg" + tag, outline_t=0.0035,
        useg=24, vseg=10,
    )


def add_flower(B: Builder, *, center, petal_count=6, petal_radius=0.024,
               petal_size=(0.026, 0.007, 0.016), center_radius=0.015,
               petal_mat="flower", center_mat="gold", name="flower"):
    cx, cy, cz = center
    for i in range(petal_count):
        ang = 2.0 * math.pi * i / petal_count
        x = cx + petal_radius * math.cos(ang)
        z = cz + petal_radius * math.sin(ang)
        B.add_sphere(
            "%s_petal%d" % (name, i), (x, cy, z), petal_size,
            B.materials[petal_mat], "head", rot=(0.0, -ang, 0.0),
            outline=True, outline_t=0.0025, useg=18, vseg=8,
        )
    B.add_sphere(
        "%s_center" % name, (cx, cy - 0.008, cz),
        (center_radius, center_radius * 0.8, center_radius),
        B.materials[center_mat], "head", outline=True, outline_t=0.0025,
        useg=18, vseg=10,
    )


def finish_rig(B: Builder, *, arm_x=0.152, arm_z=0.088,
               leg_x=0.068, leg_z=0.190,
               ribbon_loc=(0.216, 0.278)):
    root = ch._empty(B.prefix + "_root", B.coll)
    torso = ch._empty(B.prefix + "_torso", B.coll, parent=root,
                      location=(0.0, 0.0, 0.360))
    head = ch._empty(B.prefix + "_head", B.coll, parent=torso,
                     location=(0.0, 0.0, 0.140))
    arm_l = ch._empty(B.prefix + "_armL", B.coll, parent=torso,
                      location=(-arm_x, 0.0, arm_z))
    arm_r = ch._empty(B.prefix + "_armR", B.coll, parent=torso,
                      location=(arm_x, 0.0, arm_z))
    ribbon = ch._empty(B.prefix + "_ribbon", B.coll, parent=head,
                       location=(0.0, ribbon_loc[0], ribbon_loc[1]))
    leg_l = ch._empty(B.prefix + "_legL", B.coll, parent=root,
                      location=(-leg_x, 0.0, leg_z))
    leg_r = ch._empty(B.prefix + "_legR", B.coll, parent=root,
                      location=(leg_x, 0.0, leg_z))

    bpy.context.view_layer.update()
    empties = {
        "torso": torso, "head": head,
        "armL": arm_l, "armR": arm_r,
        "ribbon": ribbon,
        "legL": leg_l, "legR": leg_r,
    }
    for group, empty in empties.items():
        inv = empty.matrix_world.inverted()
        for obj in B.groups.get(group, []):
            obj.parent = empty
            obj.matrix_parent_inverse = inv
    bpy.context.view_layer.update()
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
        "prefix": B.prefix,
        "collection": B.coll,
        "root": root,
        "empties": empties,
        "groups": dict(B.groups),
        "meshes": B.all_meshes,
        "rest": rest,
        "materials": B.materials,
    }


def build_likui(collection=None, prefix="likui"):
    M = make_materials(
        prefix,
        {
            "skin": ((223, 89, 71), (158, 50, 47)),
            "skin_dark": ((184, 61, 52), (122, 37, 39)),
            "robe": ((49, 45, 48), (25, 22, 26)),
            "red": ((164, 42, 37), (98, 23, 25)),
            "sash": ((176, 45, 37), (108, 24, 25)),
            "gold": ((219, 170, 65), (150, 110, 40)),
            "pants": ((52, 48, 51), (26, 24, 27)),
            "boot": ((42, 38, 40), (20, 17, 19)),
            "sole": ((154, 144, 128), (104, 95, 84)),
            "white": ((230, 223, 210), (172, 164, 150)),
            "tie": ((54, 48, 45), (28, 25, 23)),
        },
        emissions={
            "iris_dark": (76, 52, 36),
            "iris_mid": (128, 84, 48),
            "mouth_inner": (68, 18, 18),
            "teeth": (240, 234, 220),
            "lips": (120, 35, 32),
        },
    )
    B = Builder(prefix, M, collection)
    sk = M["skin"]

    # ---------------- short black tunic ----------------
    tunic = [
        (0.150, 0.208, 0.156, 0.0, 0.0),
        (0.188, 0.202, 0.150, 0.0, 0.0),
        (0.245, 0.190, 0.141, 0.0, 0.0),
        (0.300, 0.176, 0.130, 0.0, 0.0),
        (0.345, 0.163, 0.121, 0.0, 0.0),
        (0.385, 0.163, 0.121, 0.0, 0.0),
        (0.425, 0.178, 0.127, 0.0, 0.0),
        (0.460, 0.192, 0.134, 0.0, 0.0),
        (0.488, 0.160, 0.117, 0.0, 0.0),
        (0.506, 0.105, 0.085, 0.0, 0.0),
    ]
    B.add_loft("tunic", tunic, M["robe"], "torso", seg=44, outline_t=0.005)

    # red sash with knot and tails
    sash = [
        (0.322, 0.160, 0.119, 0.0, 0.0),
        (0.330, 0.172, 0.129, 0.0, 0.0),
        (0.365, 0.172, 0.129, 0.0, 0.0),
        (0.378, 0.160, 0.119, 0.0, 0.0),
    ]
    B.add_loft("sash", sash, M["sash"], "torso", seg=44, outline_t=0.004)
    B.add_sphere("sash_knot", (0.020, -0.155, 0.348),
                 (0.034, 0.030, 0.040), M["sash"], "torso",
                 outline_t=0.004)
    B.add_ribbon(
        "sash_tail_front",
        [(0.015, -0.160, 0.335), (0.045, -0.164, 0.270),
         (0.040, -0.155, 0.200), (0.020, -0.140, 0.155)],
        [0.050, 0.050, 0.040, 0.028], 0.012, M["sash"],
        "torso", outline=True, outline_t=0.004, smooth=True,
    )
    B.add_ribbon(
        "sash_tail_front2",
        [(-0.035, -0.155, 0.335), (-0.060, -0.158, 0.275),
         (-0.055, -0.145, 0.215), (-0.040, -0.130, 0.175)],
        [0.038, 0.038, 0.030, 0.022], 0.010, M["sash"],
        "torso", outline=True, outline_t=0.0035, smooth=True,
    )
    B.add_ribbon(
        "sash_tail_back",
        [(0.070, 0.130, 0.335), (0.095, 0.138, 0.270),
         (0.080, 0.126, 0.215)],
        [0.046, 0.040, 0.026], 0.012, M["sash"],
        "torso", outline=True, outline_t=0.004, smooth=True,
    )

    # neck and inner collar
    B.add_loft(
        "neck",
        [(0.430, 0.068, 0.064, 0.0, 0.0),
         (0.468, 0.074, 0.070, 0.0, 0.0),
         (0.510, 0.070, 0.066, 0.0, 0.0)],
        sk, "torso", seg=24, outline=False,
    )
    B.add_loft(
        "collar_white",
        [(0.462, 0.070, 0.064, 0.0, 0.0),
         (0.478, 0.076, 0.069, 0.0, 0.0),
         (0.497, 0.071, 0.065, 0.0, 0.0)],
        M["white"], "torso", seg=32, outline_t=0.0035,
    )
    for sx in (-1, 1):
        B.add_ribbon(
            "inner_v%d" % sx,
            [(sx * 0.038, -0.110, 0.488), (sx * 0.025, -0.122, 0.462),
             (sx * 0.010, -0.130, 0.438), (sx * 0.002, -0.130, 0.420)],
            0.022, 0.008, M["white"], "torso", outline=False,
            outline_t=0.0030, smooth=True,
        )
    B.add_ribbon(
        "lapel_red",
        [(-0.086, -0.100, 0.489), (-0.045, -0.126, 0.455),
         (0.010, -0.139, 0.418), (0.064, -0.125, 0.383),
         (0.096, -0.103, 0.350)],
        [0.050, 0.052, 0.050, 0.045, 0.038], 0.012, M["red"],
        "torso", outline=True, outline_t=0.0035, smooth=True,
    )
    B.add_ribbon(
        "lapel_black",
        [(-0.108, -0.100, 0.489), (-0.060, -0.131, 0.452),
         (0.000, -0.143, 0.412), (0.060, -0.130, 0.376)],
        0.030, 0.008, M["robe"], "torso", outline=False, smooth=True,
    )

    # ---------------- head ----------------
    add_base_head(B, width=1.0, depth=1.0, ear_scale=1.08)
    add_eye_pair(
        B, center_x=0.085, center_y=-0.160, center_z=0.660,
        sclera=(0.038, 0.008, 0.034), iris=(0.022, 0.005, 0.024),
        iris_mid=(0.015, 0.003, 0.017), pupil=(0.009, 0.0025, 0.0115),
        lash=True, lash_z=0.031, lash_size=(0.041, 0.007, 0.008),
    )
    # thick golden brows; black tufts above / outside them
    add_brows(B, mat="gold", center_x=0.089, y=-0.172, z=0.708,
              radii=(0.058, 0.018, 0.019), rot_y=0.40,
              name="brow_gold", outline_t=0.0032)
    for sx in (-1, 1):
        B.add_sphere(
            "brow_tuft%d" % sx, (sx * 0.132, -0.147, 0.724),
            (0.036, 0.011, 0.016), M["hair"], "head",
            rot=(0.0, -sx * 0.62, 0.0), outline_t=0.0025,
        )
    add_nose(B, center=(0.0, -0.190, 0.618),
             radii=(0.030, 0.036, 0.026))
    for sx in (-1, 1):
        B.add_sphere(
            "nostril%d" % sx, (sx * 0.014, -0.213, 0.608),
            (0.007, 0.006, 0.005), M["skin_dark"], "head",
            outline=False, useg=12, vseg=6,
        )

    # open mouth with clenched teeth
    B.add_sphere(
        "mouth_inner", (0.0, -0.168, 0.570),
        (0.054, 0.010, 0.022), M["mouth_inner"], "head",
        outline=False, useg=24, vseg=10,
    )
    B.add_sphere(
        "teeth_upper", (0.0, -0.181, 0.578),
        (0.045, 0.005, 0.008), M["teeth"], "head",
        outline=False, useg=20, vseg=8,
    )
    B.add_sphere(
        "teeth_lower", (0.0, -0.180, 0.560),
        (0.039, 0.005, 0.007), M["teeth"], "head",
        outline=False, useg=20, vseg=8,
    )
    B.add_sphere(
        "upper_lip", (0.0, -0.176, 0.596),
        (0.048, 0.007, 0.005), M["lips"], "head",
        outline=False, useg=20, vseg=8,
    )
    B.add_sphere(
        "lower_lip", (0.0, -0.176, 0.548),
        (0.044, 0.007, 0.005), M["lips"], "head",
        outline=False, useg=20, vseg=8,
    )

    # moustache, sideburns and a full bushy beard
    for sx in (-1, 1):
        B.add_sphere(
            "moustache%d" % sx, (sx * 0.055, -0.176, 0.611),
            (0.058, 0.018, 0.016), M["hair"], "head",
            rot=(0.0, -sx * 0.36, 0.0), outline_t=0.0025,
        )
        B.add_sphere(
            "moustache_tip%d" % sx, (sx * 0.115, -0.150, 0.594),
            (0.026, 0.012, 0.014), M["hair"], "head",
            rot=(0.0, -sx * 0.62, 0.0), outline_t=0.0022,
        )
        B.add_sphere(
            "sideburn%d" % sx, (sx * 0.188, -0.060, 0.678),
            (0.032, 0.055, 0.088), M["hair"], "head",
            rot=(0.0, 0.0, sx * 0.10), outline_t=0.0035,
        )
        B.add_sphere(
            "beard_side%d" % sx, (sx * 0.148, -0.105, 0.552),
            (0.060, 0.070, 0.092), M["hair"], "head",
            rot=(0.0, 0.0, sx * 0.18), outline_t=0.0040,
        )
        B.add_sphere(
            "beard_tuft%d" % sx, (sx * 0.085, -0.145, 0.495),
            (0.048, 0.048, 0.060), M["hair"], "head",
            rot=(0.0, 0.0, sx * 0.28), outline_t=0.0035,
        )
    B.add_loft(
        "beard_chin",
        [(0.385, 0.018, 0.012, 0.0, -0.118),
         (0.425, 0.046, 0.028, 0.0, -0.125),
         (0.475, 0.070, 0.038, 0.0, -0.131),
         (0.520, 0.082, 0.041, 0.0, -0.135),
         (0.548, 0.060, 0.031, 0.0, -0.135)],
        M["hair"], "head", seg=28, outline_t=0.0035,
    )
    # a couple of lighter strands on the beard
    for sx, off in ((0, 0.0), (-1, 0.024), (1, 0.024)):
        B.add_ribbon(
            "beard_strand%d" % sx,
            [(sx * off * 0.6, -0.170, 0.525),
             (sx * off, -0.176, 0.485),
             (sx * off * 0.7, -0.168, 0.435),
             (sx * off * 0.35, -0.150, 0.390)],
            [0.010, 0.012, 0.010, 0.006], 0.004, M["hair_hi"],
            "head", outline=False, smooth=True,
        )

    # ---------------- wild hair and topknot ----------------
    B.add_sphere(
        "hair_back", (0.0, 0.055, 0.670),
        (0.216, 0.156, 0.180), M["hair"], "head", outline_t=0.0045,
    )
    B.add_sphere(
        "hair_top", (0.0, 0.030, 0.792),
        (0.213, 0.170, 0.150), M["hair"], "head", outline_t=0.0045,
    )
    # spiky mane at the sides and back
    for sx in (-1, 1):
        B.add_tube(
            "hair_spike_a%d" % sx,
            [(sx * 0.168, 0.020, 0.810), (sx * 0.215, 0.025, 0.800),
             (sx * 0.276, 0.045, 0.782)],
            [0.060, 0.038, 0.004], M["hair"], "head",
            outline_t=0.0035,
        )
        B.add_tube(
            "hair_spike_b%d" % sx,
            [(sx * 0.175, 0.040, 0.736), (sx * 0.222, 0.055, 0.714),
             (sx * 0.278, 0.075, 0.676)],
            [0.055, 0.034, 0.004], M["hair"], "head",
            outline_t=0.0035,
        )
        B.add_tube(
            "hair_spike_c%d" % sx,
            [(sx * 0.168, 0.075, 0.666), (sx * 0.208, 0.095, 0.632),
             (sx * 0.258, 0.125, 0.596)],
            [0.052, 0.032, 0.004], M["hair"], "head",
            outline_t=0.0035,
        )
        B.add_tube(
            "hair_spike_back%d" % sx,
            [(sx * 0.100, 0.140, 0.800), (sx * 0.140, 0.172, 0.812),
             (sx * 0.178, 0.205, 0.800)],
            [0.050, 0.032, 0.004], M["hair"], "head",
            outline_t=0.0035,
        )
        B.add_tube(
            "hair_spike_up%d" % sx,
            [(sx * 0.165, 0.020, 0.820), (sx * 0.225, 0.030, 0.856),
             (sx * 0.260, 0.040, 0.900)],
            [0.050, 0.030, 0.004], M["hair"], "head",
            outline_t=0.0035,
        )
    # jagged bangs across the forehead: pointed tufts, not a row of round curls
    B.add_tube(
        "hair_bang_center",
        [(0.0, -0.125, 0.838), (0.0, -0.150, 0.805),
         (0.0, -0.168, 0.772)],
        [0.032, 0.018, 0.002], M["hair"], "head", outline_t=0.0035,
    )
    for sx in (-1, 1):
        B.add_tube(
            "hair_bang_inner%d" % sx,
            [(sx * 0.065, -0.110, 0.835), (sx * 0.075, -0.135, 0.805),
             (sx * 0.085, -0.150, 0.780)],
            [0.026, 0.014, 0.002], M["hair"], "head", outline_t=0.0032,
        )
        B.add_tube(
            "hair_bang_outer%d" % sx,
            [(sx * 0.112, -0.085, 0.825), (sx * 0.128, -0.103, 0.800),
             (sx * 0.134, -0.108, 0.782)],
            [0.022, 0.010, 0.002], M["hair"], "head", outline_t=0.0030,
        )
    # topknot bun and dark tie
    B.add_sphere(
        "topknot", (0.0, 0.047, 1.000),
        (0.078, 0.078, 0.068), M["hair"], "head", outline_t=0.0045,
    )
    B.add_loft(
        "topknot_tie",
        [(0.938, 0.060, 0.060, 0.0, 0.047),
         (0.949, 0.076, 0.076, 0.0, 0.047),
         (0.966, 0.078, 0.078, 0.0, 0.047),
         (0.976, 0.068, 0.068, 0.0, 0.047)],
        M["tie"], "head", seg=24, outline_t=0.0035,
    )
    for sx in (-1, 1):
        B.add_tube(
            "topknot_spike%d" % sx,
            [(sx * 0.028, 0.040, 0.985), (sx * 0.070, 0.028, 1.000),
             (sx * 0.100, 0.010, 0.990)],
            [0.030, 0.020, 0.003], M["hair"], "head",
            outline_t=0.0030,
        )

    # ---------------- arms: short sleeves + red forearms and fists ----------------
    for sx, tag in ((-1, "L"), (1, "R")):
        B.add_loft(
            "sleeve" + tag,
            [(0.448, 0.050, 0.060, sx * 0.165, 0.003),
             (0.410, 0.064, 0.076, sx * 0.169, 0.003),
             (0.355, 0.078, 0.088, sx * 0.177, 0.002),
             (0.320, 0.083, 0.092, sx * 0.183, 0.001),
             (0.300, 0.080, 0.088, sx * 0.185, 0.0)],
            M["robe"], "arm" + tag, seg=32, outline_t=0.0045,
        )
        B.add_loft(
            "sleeve_cuff" + tag,
            [(0.292, 0.084, 0.092, sx * 0.185, 0.0),
             (0.300, 0.088, 0.096, sx * 0.185, 0.0),
             (0.314, 0.085, 0.093, sx * 0.185, 0.0)],
            M["red"], "arm" + tag, seg=32, outline_t=0.0035,
        )
        B.add_loft(
            "forearm" + tag,
            [(0.306, 0.050, 0.054, sx * 0.185, 0.0),
             (0.260, 0.053, 0.057, sx * 0.185, 0.0),
             (0.220, 0.048, 0.051, sx * 0.183, -0.002)],
            sk, "arm" + tag, seg=24, outline_t=0.0035,
        )
        B.add_sphere(
            "fist" + tag, (sx * 0.185, -0.022, 0.192),
            (0.052, 0.055, 0.060), sk, "arm" + tag,
            outline_t=0.0035, useg=28, vseg=14,
        )
        B.add_sphere(
            "thumb" + tag, (sx * 0.158, -0.058, 0.205),
            (0.022, 0.020, 0.030), sk, "arm" + tag,
            rot=(0.0, 0.0, sx * 0.35), outline_t=0.0025,
        )

    # ---------------- baggy trousers and boots ----------------
    for sx, tag in ((-1, "L"), (1, "R")):
        B.add_loft(
            "trouser" + tag,
            [(0.080, 0.060, 0.064, sx * 0.078, 0.0),
             (0.115, 0.074, 0.078, sx * 0.078, 0.0),
             (0.160, 0.081, 0.085, sx * 0.078, 0.0),
             (0.215, 0.073, 0.079, sx * 0.078, 0.0),
             (0.245, 0.060, 0.066, sx * 0.078, 0.0)],
            M["pants"], "leg" + tag, seg=28, outline_t=0.0035,
        )
        add_standard_boots(
            B, leg_x=0.078, tag=tag, sx=sx, scale=1.06,
            shaft_scale=1.06, shaft_height=1.06,
        )
        B.add_loft(
            "boot_cuff" + tag,
            [(0.128, 0.060, 0.066, sx * 0.078, 0.008),
             (0.136, 0.065, 0.071, sx * 0.078, 0.008),
             (0.148, 0.060, 0.066, sx * 0.078, 0.008)],
            M["boot"], "leg" + tag, seg=24, outline_t=0.0030,
        )

    char = finish_rig(B, arm_x=0.165, leg_x=0.078)
    # Match the character-height ratios of the 2D reference (Song Jiang 1.0).
    char["root"].scale = (0.9448, 0.9448, 0.9448)
    return char


def build_wusong(collection=None, prefix="wusong"):
    M = make_materials(
        prefix,
        {
            "skin": ((250, 192, 152), (206, 136, 108)),
            "skin_dark": ((204, 134, 108), (164, 98, 82)),
            "robe": ((58, 56, 60), (30, 28, 33)),
            "sash": ((126, 121, 114), (75, 71, 66)),
            "cuff": ((160, 155, 148), (105, 100, 94)),
            "bead": ((78, 58, 44), (36, 27, 21)),
            "gold": ((214, 176, 92), (148, 112, 50)),
            "pants": ((48, 45, 49), (24, 22, 26)),
            "boot": ((40, 38, 41), (19, 18, 20)),
            "sole": ((152, 145, 132), (100, 96, 89)),
            "white": ((228, 223, 211), (168, 163, 153)),
        },
        emissions={
            "iris_dark": (72, 48, 32),
            "iris_mid": (126, 86, 50),
            "lips": (140, 70, 60),
        },
    )
    B = Builder(prefix, M, collection)
    sk = M["skin"]

    # ---------------- long charcoal robe ----------------
    robe = [
        (0.105, 0.190, 0.147, 0.0, 0.0),
        (0.140, 0.182, 0.141, 0.0, 0.0),
        (0.200, 0.168, 0.130, 0.0, 0.0),
        (0.270, 0.148, 0.117, 0.0, 0.0),
        (0.325, 0.132, 0.106, 0.0, 0.0),
        (0.355, 0.129, 0.104, 0.0, 0.0),
        (0.385, 0.133, 0.107, 0.0, 0.0),
        (0.415, 0.145, 0.112, 0.0, 0.0),
        (0.442, 0.158, 0.118, 0.0, 0.0),
        (0.465, 0.146, 0.108, 0.0, 0.0),
        (0.484, 0.105, 0.085, 0.0, 0.0),
        (0.498, 0.074, 0.064, 0.0, 0.0),
    ]
    B.add_loft("robe", robe, M["robe"], "torso", seg=44, outline_t=0.005)

    # grey sash with hanging ends
    B.add_loft(
        "sash",
        [(0.322, 0.133, 0.107, 0.0, 0.0),
         (0.330, 0.140, 0.113, 0.0, 0.0),
         (0.362, 0.140, 0.113, 0.0, 0.0),
         (0.376, 0.132, 0.106, 0.0, 0.0)],
        M["sash"], "torso", seg=44, outline_t=0.004,
    )
    B.add_sphere(
        "sash_knot", (-0.085, -0.100, 0.348),
        (0.030, 0.028, 0.035), M["sash"], "torso", outline_t=0.0035,
    )
    B.add_ribbon(
        "sash_tail1",
        [(-0.095, -0.105, 0.338), (-0.130, -0.112, 0.290),
         (-0.145, -0.104, 0.238), (-0.135, -0.095, 0.200)],
        [0.040, 0.040, 0.032, 0.020], 0.010, M["sash"],
        "torso", outline=True, outline_t=0.0035, smooth=True,
    )
    B.add_ribbon(
        "sash_tail2",
        [(-0.080, -0.108, 0.338), (-0.100, -0.112, 0.285),
         (-0.115, -0.102, 0.235)],
        [0.030, 0.030, 0.018], 0.009, M["sash"],
        "torso", outline=True, outline_t=0.0030, smooth=True,
    )

    # neck, white inner collar and crossing lapel
    B.add_loft(
        "neck",
        [(0.435, 0.060, 0.058, 0.0, 0.0),
         (0.470, 0.063, 0.060, 0.0, 0.0),
         (0.505, 0.060, 0.058, 0.0, 0.0)],
        sk, "torso", seg=24, outline=False,
    )
    B.add_loft(
        "collar_white",
        [(0.462, 0.068, 0.062, 0.0, 0.0),
         (0.478, 0.074, 0.067, 0.0, 0.0),
         (0.496, 0.070, 0.064, 0.0, 0.0)],
        M["white"], "torso", seg=32, outline_t=0.0035,
    )
    for sx in (-1, 1):
        B.add_ribbon(
            "collar_v%d" % sx,
            [(sx * 0.042, -0.108, 0.486), (sx * 0.027, -0.121, 0.462),
             (sx * 0.012, -0.128, 0.438), (sx * 0.002, -0.127, 0.420)],
            0.022, 0.008, M["white"], "torso", outline=True,
            outline_t=0.0035, smooth=True,
        )
    B.add_ribbon(
        "lapel_cross",
        [(-0.088, -0.091, 0.472), (-0.045, -0.116, 0.442),
         (0.010, -0.127, 0.405), (0.062, -0.114, 0.372)],
        0.044, 0.012, M["robe"], "torso", outline=True,
        outline_t=0.004, smooth=True,
    )
    B.add_ribbon(
        "skirt_seam",
        [(0.030, -0.110, 0.332), (0.018, -0.127, 0.275),
         (0.008, -0.148, 0.170), (0.010, -0.154, 0.110)],
        0.008, 0.006, M["boot"], "torso", outline=False, smooth=True,
    )

    # ---------------- large prayer beads ----------------
    bead_count = 11
    for i in range(bead_count):
        u = i / (bead_count - 1)
        theta = math.pi * (u - 0.5)
        s = math.sin(theta)
        x = 0.118 * s
        z = 0.405 + 0.092 * abs(s) ** 1.5
        y = -0.139 + 0.020 * abs(s) ** 2
        r = 0.024 if i == bead_count // 2 else 0.020
        B.add_sphere(
            "bead%02d" % i, (x, y, z), (r, r, r),
            M["bead"], "torso", useg=20, vseg=12,
            outline_t=0.0028,
        )

    # ---------------- head ----------------
    add_base_head(B, width=1.0, depth=1.0, ear_scale=1.0)
    add_eye_pair(
        B, center_x=0.086, center_y=-0.159, center_z=0.657,
        sclera=(0.042, 0.008, 0.034), iris=(0.027, 0.005, 0.025),
        iris_mid=(0.019, 0.003, 0.019), pupil=(0.0105, 0.0025, 0.012),
        lash=True, lash_z=0.030, lash_size=(0.044, 0.007, 0.009),
    )
    add_brows(B, mat="hair", center_x=0.091, y=-0.170, z=0.701,
              radii=(0.063, 0.020, 0.016), rot_y=0.36,
              outline_t=0.0032)
    add_nose(B, center=(0.0, -0.185, 0.618),
             radii=(0.022, 0.030, 0.020))

    # moustache, jaw beard and short chin beard
    for sx in (-1, 1):
        B.add_sphere(
            "moustache%d" % sx, (sx * 0.050, -0.170, 0.596),
            (0.056, 0.018, 0.016), M["hair"], "head",
            rot=(0.0, -sx * 0.34, 0.0), outline_t=0.0025,
        )
        B.add_sphere(
            "moustache_tip%d" % sx, (sx * 0.106, -0.148, 0.580),
            (0.026, 0.012, 0.014), M["hair"], "head",
            rot=(0.0, -sx * 0.60, 0.0), outline_t=0.0022,
        )
        B.add_sphere(
            "beard_side%d" % sx, (sx * 0.128, -0.080, 0.558),
            (0.050, 0.060, 0.075), M["hair"], "head",
            rot=(0.0, 0.0, sx * 0.16), outline_t=0.0035,
        )
        B.add_sphere(
            "sideburn%d" % sx, (sx * 0.188, -0.045, 0.686),
            (0.026, 0.050, 0.080), M["hair"], "head",
            rot=(0.0, 0.0, sx * 0.10), outline_t=0.0032,
        )
    B.add_loft(
        "beard_chin",
        [(0.445, 0.012, 0.008, 0.0, -0.112),
         (0.475, 0.030, 0.020, 0.0, -0.123),
         (0.512, 0.046, 0.027, 0.0, -0.130),
         (0.540, 0.042, 0.024, 0.0, -0.132)],
        M["hair"], "head", seg=24, outline_t=0.0032,
    )
    B.add_sphere(
        "soul_patch", (0.0, -0.165, 0.540),
        (0.024, 0.010, 0.014), M["hair"], "head", outline_t=0.0020,
    )
    B.add_sphere(
        "mouth", (0.0, -0.166, 0.568),
        (0.028, 0.008, 0.006), M["lips"], "head",
        outline=False, useg=20, vseg=8,
    )

    # ---------------- long black hair ----------------
    B.add_sphere(
        "hair_back", (0.0, 0.075, 0.680),
        (0.218, 0.160, 0.190), M["hair"], "head", outline_t=0.0045,
    )
    B.add_sphere(
        "hair_top", (0.0, 0.030, 0.800),
        (0.214, 0.170, 0.150), M["hair"], "head", outline_t=0.0045,
    )
    # long hair falling down the back to the shoulders
    B.add_tube(
        "hair_tail_center",
        [(0.0, 0.140, 0.740), (0.0, 0.165, 0.620),
         (0.0, 0.170, 0.510), (0.0, 0.150, 0.440)],
        [0.075, 0.085, 0.065, 0.018], M["hair"], "head",
        outline_t=0.0040,
    )
    for sx in (-1, 1):
        B.add_tube(
            "hair_tail_back%d" % sx,
            [(sx * 0.085, 0.130, 0.730), (sx * 0.115, 0.158, 0.620),
             (sx * 0.125, 0.160, 0.520), (sx * 0.110, 0.140, 0.450)],
            [0.060, 0.072, 0.052, 0.015], M["hair"], "head",
            outline_t=0.0038,
        )
        # long front locks framing the face and falling over the chest
        B.add_tube(
            "hair_lock%d" % sx,
            [(sx * 0.180, -0.035, 0.800), (sx * 0.210, -0.030, 0.720),
             (sx * 0.220, -0.020, 0.630), (sx * 0.208, -0.030, 0.540),
             (sx * 0.180, -0.040, 0.460)],
            [0.048, 0.056, 0.055, 0.044, 0.012], M["hair"], "head",
            outline_t=0.0040,
        )
        B.add_tube(
            "hair_lock_front%d" % sx,
            [(sx * 0.130, -0.130, 0.800), (sx * 0.155, -0.145, 0.740),
             (sx * 0.165, -0.140, 0.680)],
            [0.038, 0.040, 0.008], M["hair"], "head",
            outline_t=0.0030,
        )
    # gold headband with two horns
    B.add_loft(
        "headband",
        [(0.778, 0.186, 0.171, 0.0, 0.014),
         (0.788, 0.194, 0.178, 0.0, 0.014),
         (0.812, 0.193, 0.177, 0.0, 0.014),
         (0.820, 0.185, 0.170, 0.0, 0.014)],
        M["gold"], "head", seg=40, outline_t=0.0035,
    )
    B.add_sphere(
        "headband_gem", (0.0, -0.185, 0.798),
        (0.019, 0.018, 0.030), M["gold"], "head", outline_t=0.0035,
    )
    B.add_sphere(
        "headband_gem_inner", (0.0, -0.200, 0.798),
        (0.010, 0.008, 0.018), M["red"], "head", outline_t=0.0025,
    )
    for sx in (-1, 1):
        B.add_tube(
            "headband_horn%d" % sx,
            [(sx * 0.012, -0.186, 0.814), (sx * 0.030, -0.198, 0.844),
             (sx * 0.050, -0.202, 0.878), (sx * 0.070, -0.198, 0.910),
             (sx * 0.092, -0.188, 0.930)],
            [0.020, 0.019, 0.014, 0.010, 0.003], M["gold"], "head",
            outline_t=0.0035,
        )
    B.add_sphere(
        "headband_center", (0.0, -0.178, 0.826),
        (0.016, 0.012, 0.036), M["gold"], "head", outline_t=0.0030,
    )

    # ---------------- wide sleeves with grey cuffs ----------------
    for sx, tag in ((-1, "L"), (1, "R")):
        B.add_loft(
            "sleeve" + tag,
            [(0.448, 0.050, 0.062, sx * 0.158, 0.004),
             (0.410, 0.061, 0.075, sx * 0.162, 0.004),
             (0.350, 0.071, 0.085, sx * 0.170, 0.002),
             (0.290, 0.077, 0.088, sx * 0.178, 0.000),
             (0.242, 0.072, 0.081, sx * 0.184, -0.002),
             (0.216, 0.064, 0.072, sx * 0.184, -0.004)],
            M["robe"], "arm" + tag, seg=32, outline_t=0.0045,
        )
        B.add_loft(
            "cuff" + tag,
            [(0.212, 0.066, 0.074, sx * 0.184, -0.004),
             (0.228, 0.074, 0.082, sx * 0.186, -0.003),
             (0.252, 0.072, 0.080, sx * 0.185, -0.002)],
            M["cuff"], "arm" + tag, seg=32, outline_t=0.0035,
        )
        B.add_sphere(
            "hand" + tag, (sx * 0.190, -0.018, 0.192),
            (0.038, 0.040, 0.052), sk, "arm" + tag,
            outline_t=0.0035,
        )
        B.add_sphere(
            "thumb" + tag, (sx * 0.174, -0.050, 0.198),
            (0.018, 0.019, 0.028), sk, "arm" + tag,
            rot=(0.0, 0.0, sx * 0.35), outline_t=0.0025,
        )

    # ---------------- legs and boots ----------------
    for sx, tag in ((-1, "L"), (1, "R")):
        B.add_loft(
            "trouser" + tag,
            [(0.050, 0.048, 0.051, sx * 0.070, 0.0),
             (0.090, 0.053, 0.056, sx * 0.070, 0.0),
             (0.155, 0.056, 0.058, sx * 0.070, 0.0)],
            M["pants"], "leg" + tag, seg=24, outline_t=0.0035,
        )
        add_standard_boots(
            B, leg_x=0.070, tag=tag, sx=sx, scale=1.0,
            shaft_scale=1.0, shaft_height=1.0,
        )

    char = finish_rig(B, arm_x=0.158, leg_x=0.070)
    char["root"].scale = (1.0117, 1.0117, 1.0117)
    return char


def build_sunerniang(collection=None, prefix="sunerniang"):
    M = make_materials(
        prefix,
        {
            "skin": ((255, 202, 168), (214, 148, 124)),
            "skin_dark": ((208, 138, 112), (170, 102, 82)),
            "robe": ((122, 34, 42), (74, 20, 28)),
            "pants": ((84, 26, 34), (48, 15, 22)),
            "cuff": ((94, 28, 36), (56, 17, 24)),
            "sash_red": ((130, 37, 45), (80, 22, 29)),
            "teal": ((40, 84, 80), (23, 50, 47)),
            "gold": ((198, 158, 80), (134, 100, 42)),
            "flower": ((176, 50, 60), (104, 29, 38)),
            "flower_center": ((226, 180, 84), (160, 120, 48)),
            "sock": ((236, 229, 216), (178, 171, 160)),
            "shoe": ((38, 34, 36), (18, 16, 18)),
            "white": ((233, 226, 214), (175, 167, 154)),
            "tie": ((54, 48, 45), (28, 25, 23)),
        },
        emissions={
            "lips": (188, 62, 72),
            "mouth_inner": (70, 22, 26),
        },
    )
    B = Builder(prefix, M, collection)
    sk = M["skin"]

    # ---------------- upper tunic and short peplum ----------------
    B.add_loft(
        "tunic",
        [(0.300, 0.150, 0.117, 0.0, 0.0),
         (0.330, 0.143, 0.111, 0.0, 0.0),
         (0.360, 0.140, 0.109, 0.0, 0.0),
         (0.390, 0.143, 0.111, 0.0, 0.0),
         (0.420, 0.151, 0.114, 0.0, 0.0),
         (0.447, 0.160, 0.119, 0.0, 0.0),
         (0.470, 0.146, 0.108, 0.0, 0.0),
         (0.490, 0.100, 0.082, 0.0, 0.0),
         (0.502, 0.072, 0.063, 0.0, 0.0)],
        M["robe"], "torso", seg=44, outline_t=0.005,
    )
    B.add_loft(
        "peplum",
        [(0.235, 0.192, 0.150, 0.0, 0.0),
         (0.260, 0.183, 0.143, 0.0, 0.0),
         (0.290, 0.166, 0.130, 0.0, 0.0),
         (0.318, 0.150, 0.118, 0.0, 0.0)],
        M["robe"], "torso", seg=44, outline_t=0.0045,
    )
    B.add_ribbon(
        "peplum_seam",
        [(0.010, -0.130, 0.305), (0.000, -0.147, 0.275),
         (0.000, -0.155, 0.240)],
        0.010, 0.006, M["cuff"], "torso", outline=False, smooth=True,
    )

    # multi-colour obi and hanging tails
    B.add_loft(
        "obi_red_bottom",
        [(0.318, 0.148, 0.115, 0.0, 0.0),
         (0.326, 0.156, 0.121, 0.0, 0.0),
         (0.336, 0.156, 0.121, 0.0, 0.0),
         (0.340, 0.151, 0.117, 0.0, 0.0)],
        M["sash_red"], "torso", seg=44, outline_t=0.0035,
    )
    B.add_loft(
        "obi_teal",
        [(0.338, 0.151, 0.117, 0.0, 0.0),
         (0.344, 0.158, 0.123, 0.0, 0.0),
         (0.356, 0.158, 0.123, 0.0, 0.0),
         (0.362, 0.151, 0.117, 0.0, 0.0)],
        M["teal"], "torso", seg=44, outline_t=0.0035,
    )
    B.add_loft(
        "obi_red_top",
        [(0.360, 0.151, 0.117, 0.0, 0.0),
         (0.366, 0.158, 0.123, 0.0, 0.0),
         (0.376, 0.158, 0.123, 0.0, 0.0),
         (0.382, 0.151, 0.117, 0.0, 0.0)],
        M["sash_red"], "torso", seg=44, outline_t=0.0035,
    )
    B.add_loft(
        "obi_gold_line",
        [(0.346, 0.158, 0.123, 0.0, 0.0),
         (0.349, 0.164, 0.129, 0.0, 0.0),
         (0.353, 0.164, 0.129, 0.0, 0.0),
         (0.355, 0.158, 0.123, 0.0, 0.0)],
        M["gold"], "torso", seg=44, outline_t=0.0025,
    )
    B.add_sphere(
        "obi_knot", (0.098, -0.118, 0.347),
        (0.030, 0.026, 0.034), M["teal"], "torso", outline_t=0.0035,
    )
    B.add_ribbon(
        "obi_tail_gold",
        [(0.102, -0.122, 0.337), (0.130, -0.124, 0.280),
         (0.136, -0.114, 0.230), (0.122, -0.102, 0.190)],
        [0.042, 0.040, 0.032, 0.020], 0.010, M["gold"],
        "torso", outline=True, outline_t=0.0030, smooth=True,
    )
    B.add_ribbon(
        "obi_tail_teal",
        [(0.086, -0.124, 0.337), (0.108, -0.126, 0.285),
         (0.108, -0.116, 0.240)],
        [0.032, 0.030, 0.018], 0.009, M["teal"],
        "torso", outline=True, outline_t=0.0030, smooth=True,
    )

    # neck and white inner collar
    B.add_loft(
        "neck",
        [(0.435, 0.054, 0.052, 0.0, 0.0),
         (0.470, 0.057, 0.055, 0.0, 0.0),
         (0.505, 0.054, 0.052, 0.0, 0.0)],
        sk, "torso", seg=24, outline=False,
    )
    B.add_loft(
        "collar_white",
        [(0.460, 0.062, 0.057, 0.0, 0.0),
         (0.477, 0.068, 0.062, 0.0, 0.0),
         (0.495, 0.064, 0.059, 0.0, 0.0)],
        M["white"], "torso", seg=32, outline_t=0.0032,
    )
    for sx in (-1, 1):
        B.add_ribbon(
            "collar_v%d" % sx,
            [(sx * 0.035, -0.106, 0.486), (sx * 0.022, -0.120, 0.460),
             (sx * 0.010, -0.127, 0.436), (sx * 0.001, -0.126, 0.418)],
            0.018, 0.007, M["white"], "torso", outline=True,
            outline_t=0.0028, smooth=True,
        )
    B.add_ribbon(
        "lapel_cross",
        [(-0.090, -0.086, 0.486), (-0.055, -0.110, 0.454),
         (-0.005, -0.123, 0.418), (0.045, -0.121, 0.382),
         (0.085, -0.100, 0.350)],
        [0.036, 0.040, 0.040, 0.036, 0.028], 0.010, M["robe"],
        "torso", outline=True, outline_t=0.0032, smooth=True,
    )

    # ---------------- head ----------------
    add_base_head(B, width=1.0, depth=1.0, ear_scale=0.95)
    add_eye_pair(
        B, center_x=0.088, center_y=-0.158, center_z=0.655,
        sclera=(0.046, 0.008, 0.042), iris=(0.031, 0.005, 0.032),
        iris_mid=(0.022, 0.003, 0.024), pupil=(0.011, 0.0025, 0.015),
        lash=True, lash_z=0.038, lash_size=(0.050, 0.007, 0.011),
    )
    add_brows(B, mat="hair", center_x=0.096, y=-0.162, z=0.730,
              radii=(0.050, 0.011, 0.009), rot_y=0.38,
              outline_t=0.0025)
    add_nose(B, center=(0.0, -0.183, 0.618),
             radii=(0.017, 0.024, 0.016))
    add_smile(B, center=(0.0, -0.158, 0.563), radius_x=0.025,
              radius_y=0.007, radius_z=0.007, lift=0.005,
              mat="lips", outline=True)
    add_blush(B, x=0.132, y=-0.127, z=0.596,
              radii=(0.038, 0.006, 0.022))

    # ---------------- hair, high bun, flower ----------------
    B.add_sphere(
        "hair_back", (0.0, 0.070, 0.690),
        (0.214, 0.158, 0.180), M["hair"], "head", outline_t=0.0045,
    )
    B.add_sphere(
        "hair_top", (0.0, 0.030, 0.800),
        (0.214, 0.170, 0.150), M["hair"], "head", outline_t=0.0045,
    )
    B.add_sphere(
        "hair_bun", (0.0, 0.060, 1.005),
        (0.096, 0.090, 0.082), M["hair"], "head", outline_t=0.0045,
    )
    B.add_loft(
        "hair_bun_tie",
        [(0.928, 0.070, 0.066, 0.0, 0.060),
         (0.940, 0.092, 0.086, 0.0, 0.060),
         (0.960, 0.095, 0.089, 0.0, 0.060),
         (0.972, 0.082, 0.078, 0.0, 0.060)],
        M["tie"], "head", seg=24, outline_t=0.0035,
    )
    # hair framing the sides
    for sx in (-1, 1):
        # side-swept locks framing the face and falling to the shoulders
        B.add_tube(
            "hair_side%d" % sx,
            [(sx * 0.170, -0.040, 0.805), (sx * 0.205, -0.050, 0.735),
             (sx * 0.216, -0.040, 0.655), (sx * 0.205, -0.035, 0.565),
             (sx * 0.178, -0.040, 0.490)],
            [0.040, 0.050, 0.048, 0.036, 0.010], M["hair"], "head",
            outline_t=0.0038,
        )
    # two swept bangs across the forehead
    B.add_tube(
        "hair_bang_left",
        [(0.020, -0.128, 0.840), (-0.045, -0.154, 0.805),
         (-0.115, -0.152, 0.780), (-0.155, -0.128, 0.748)],
        [0.034, 0.034, 0.024, 0.004], M["hair"], "head",
        outline_t=0.0034,
    )
    B.add_tube(
        "hair_bang_right",
        [(0.035, -0.126, 0.840), (0.083, -0.148, 0.812),
         (0.135, -0.136, 0.782), (0.155, -0.112, 0.752)],
        [0.030, 0.030, 0.018, 0.004], M["hair"], "head",
        outline_t=0.0032,
    )
    add_flower(
        B, center=(0.170, -0.125, 0.875), petal_count=6,
        petal_radius=0.026, petal_size=(0.027, 0.007, 0.016),
        center_radius=0.015, petal_mat="flower",
        center_mat="flower_center", name="hair_flower",
    )
    # a few loose strands at the nape
    for sx in (-1, 1):
        B.add_tube(
            "hair_nape%d" % sx,
            [(sx * 0.100, 0.120, 0.650), (sx * 0.120, 0.140, 0.560),
             (sx * 0.100, 0.150, 0.470)],
            [0.040, 0.030, 0.006], M["hair"], "head",
            outline_t=0.0032,
        )

    # ---------------- short sleeves, bare forearms ----------------
    for sx, tag in ((-1, "L"), (1, "R")):
        B.add_loft(
            "sleeve" + tag,
            [(0.448, 0.044, 0.055, sx * 0.140, 0.004),
             (0.412, 0.054, 0.066, sx * 0.144, 0.003),
             (0.376, 0.062, 0.074, sx * 0.150, 0.002),
             (0.350, 0.064, 0.076, sx * 0.153, 0.001)],
            M["robe"], "arm" + tag, seg=30, outline_t=0.0040,
        )
        B.add_loft(
            "sleeve_cuff" + tag,
            [(0.340, 0.066, 0.078, sx * 0.153, 0.001),
             (0.350, 0.070, 0.081, sx * 0.153, 0.001),
             (0.360, 0.066, 0.078, sx * 0.152, 0.001)],
            M["cuff"], "arm" + tag, seg=30, outline_t=0.0030,
        )
        B.add_loft(
            "forearm" + tag,
            [(0.348, 0.039, 0.043, sx * 0.152, 0.0),
             (0.300, 0.041, 0.045, sx * 0.152, 0.0),
             (0.255, 0.038, 0.041, sx * 0.151, -0.001),
             (0.228, 0.034, 0.037, sx * 0.150, -0.002)],
            sk, "arm" + tag, seg=24, outline_t=0.0030,
        )
        B.add_sphere(
            "hand" + tag, (sx * 0.151, -0.016, 0.198),
            (0.030, 0.032, 0.043), sk, "arm" + tag, outline_t=0.0030,
        )
        B.add_sphere(
            "thumb" + tag, (sx * 0.138, -0.043, 0.205),
            (0.014, 0.015, 0.023), sk, "arm" + tag,
            rot=(0.0, 0.0, sx * 0.35), outline_t=0.0022,
        )

    # ---------------- harems, white socks and flat shoes ----------------
    for sx, tag in ((-1, "L"), (1, "R")):
        B.add_loft(
            "trouser" + tag,
            [(0.100, 0.057, 0.060, sx * 0.064, 0.0),
             (0.135, 0.076, 0.079, sx * 0.064, 0.0),
             (0.205, 0.082, 0.084, sx * 0.064, 0.0),
             (0.250, 0.070, 0.076, sx * 0.064, 0.0),
             (0.270, 0.052, 0.059, sx * 0.064, 0.0)],
            M["pants"], "leg" + tag, seg=28, outline_t=0.0035,
        )
        B.add_loft(
            "sock" + tag,
            [(0.040, 0.040, 0.044, sx * 0.064, 0.0),
             (0.070, 0.044, 0.048, sx * 0.064, 0.0),
             (0.095, 0.046, 0.050, sx * 0.064, 0.0),
             (0.115, 0.043, 0.047, sx * 0.064, 0.0)],
            M["sock"], "leg" + tag, seg=24, outline_t=0.0028,
        )
        B.add_sphere(
            "shoe" + tag, (sx * 0.064, -0.032, 0.029),
            (0.048, 0.068, 0.026), M["shoe"], "leg" + tag,
            outline_t=0.0030, useg=24, vseg=10,
        )
        B.add_sphere(
            "shoe_sole" + tag, (sx * 0.064, -0.032, 0.010),
            (0.052, 0.072, 0.010), M["shoe"], "leg" + tag,
            outline_t=0.0025, useg=24, vseg=8,
        )

    char = finish_rig(B, arm_x=0.140, leg_x=0.064)
    char["root"].scale = (0.9493, 0.9493, 0.9493)
    return char


def build_husanniang(collection=None, prefix="husanniang"):
    M = make_materials(
        prefix,
        {
            "skin": ((255, 198, 162), (214, 143, 120)),
            "skin_dark": ((208, 138, 112), (170, 102, 82)),
            "robe": ((146, 32, 34), (88, 18, 23)),
            "red": ((164, 36, 34), (96, 20, 24)),
            "cape": ((172, 40, 36), (100, 22, 24)),
            "gold": ((210, 170, 88), (142, 106, 44)),
            "gold_dark": ((132, 96, 40), (80, 56, 22)),
            "leather": ((86, 58, 38), (52, 34, 22)),
            "pants": ((44, 40, 44), (22, 20, 24)),
            "boot": ((112, 28, 32), (66, 16, 20)),
            "cuff": ((118, 30, 32), (70, 18, 22)),
            "white": ((233, 226, 214), (175, 167, 154)),
            "tie": ((54, 48, 45), (28, 25, 23)),
        },
        emissions={
            "lips": (186, 62, 70),
            "mouth_inner": (70, 22, 26),
        },
    )
    B = Builder(prefix, M, collection)
    sk = M["skin"]

    # ---------------- red armour torso ----------------
    B.add_loft(
        "armour",
        [(0.290, 0.170, 0.134, 0.0, 0.0),
         (0.320, 0.148, 0.116, 0.0, 0.0),
         (0.355, 0.142, 0.112, 0.0, 0.0),
         (0.390, 0.149, 0.115, 0.0, 0.0),
         (0.425, 0.161, 0.121, 0.0, 0.0),
         (0.452, 0.174, 0.127, 0.0, 0.0),
         (0.478, 0.152, 0.112, 0.0, 0.0),
         (0.500, 0.100, 0.082, 0.0, 0.0)],
        M["robe"], "torso", seg=44, outline_t=0.005,
    )
    # flared armoured skirt / tassets with a gold hem
    B.add_loft(
        "tassets",
        [(0.225, 0.205, 0.158, 0.0, 0.0),
         (0.252, 0.191, 0.148, 0.0, 0.0),
         (0.285, 0.172, 0.135, 0.0, 0.0),
         (0.318, 0.155, 0.122, 0.0, 0.0)],
        M["robe"], "torso", seg=44, outline_t=0.0045,
    )
    B.add_loft(
        "tasset_hem",
        [(0.219, 0.208, 0.161, 0.0, 0.0),
         (0.228, 0.214, 0.166, 0.0, 0.0),
         (0.240, 0.209, 0.162, 0.0, 0.0)],
        M["gold"], "torso", seg=44, outline_t=0.0030,
    )
    # gold belt and central round plate
    B.add_loft(
        "belt",
        [(0.313, 0.153, 0.121, 0.0, 0.0),
         (0.322, 0.160, 0.127, 0.0, 0.0),
         (0.348, 0.160, 0.127, 0.0, 0.0),
         (0.358, 0.153, 0.121, 0.0, 0.0)],
        M["gold"], "torso", seg=44, outline_t=0.0035,
    )
    B.add_sphere(
        "belt_buckle", (0.0, -0.140, 0.335),
        (0.032, 0.016, 0.028), M["gold"], "torso", outline_t=0.0030,
    )
    B.add_sphere(
        "belt_buckle_inner", (0.0, -0.156, 0.335),
        (0.016, 0.009, 0.014), M["red"], "torso", outline_t=0.0020,
    )
    B.add_sphere(
        "chest_medallion", (0.0, -0.135, 0.405),
        (0.058, 0.018, 0.062), M["gold"], "torso", outline_t=0.0035,
    )
    B.add_sphere(
        "chest_medallion_inner", (0.0, -0.150, 0.405),
        (0.038, 0.012, 0.042), M["red"], "torso", outline_t=0.0025,
    )
    B.add_sphere(
        "chest_medallion_boss", (0.0, -0.160, 0.405),
        (0.021, 0.010, 0.024), M["gold"], "torso", outline_t=0.0025,
    )
    # layered gold shoulder guards
    for sx in (-1, 1):
        B.add_sphere(
            "pauldron_under%d" % sx, (sx * 0.196, -0.012, 0.444),
            (0.082, 0.078, 0.046), M["robe"], "torso",
            rot=(0.0, sx * 0.20, 0.0), outline_t=0.0040,
        )
        B.add_sphere(
            "pauldron_lower%d" % sx, (sx * 0.204, -0.014, 0.470),
            (0.076, 0.072, 0.040), M["gold"], "torso",
            rot=(0.0, sx * 0.26, 0.0), outline_t=0.0035,
        )
        B.add_sphere(
            "pauldron_upper%d" % sx, (sx * 0.222, 0.000, 0.500),
            (0.060, 0.058, 0.032), M["gold"], "torso",
            rot=(0.0, sx * 0.34, 0.0), outline_t=0.0032,
        )
        B.add_sphere(
            "pauldron_stud%d" % sx, (sx * 0.220, -0.055, 0.475),
            (0.020, 0.014, 0.020), M["gold_dark"], "torso",
            outline=False, useg=16, vseg=8,
        )

    # neck, white collar and layered red neck bow
    B.add_loft(
        "neck",
        [(0.435, 0.056, 0.054, 0.0, 0.0),
         (0.470, 0.059, 0.057, 0.0, 0.0),
         (0.505, 0.056, 0.054, 0.0, 0.0)],
        sk, "torso", seg=24, outline=False,
    )
    B.add_loft(
        "collar_white",
        [(0.460, 0.064, 0.059, 0.0, 0.0),
         (0.477, 0.070, 0.064, 0.0, 0.0),
         (0.495, 0.066, 0.061, 0.0, 0.0)],
        M["white"], "torso", seg=32, outline_t=0.0032,
    )
    for sx in (-1, 1):
        B.add_ribbon(
            "collar_v%d" % sx,
            [(sx * 0.036, -0.106, 0.486), (sx * 0.022, -0.120, 0.460),
             (sx * 0.010, -0.127, 0.436), (sx * 0.001, -0.126, 0.418)],
            0.018, 0.007, M["white"], "torso", outline=True,
            outline_t=0.0028, smooth=True,
        )
    B.add_sphere(
        "cape_bow_knot", (0.0, -0.102, 0.506),
        (0.024, 0.022, 0.024), M["cape"], "torso", outline_t=0.0030,
    )
    for sx in (-1, 1):
        B.add_sphere(
            "cape_bow_loop%d" % sx, (sx * 0.048, -0.095, 0.508),
            (0.050, 0.020, 0.030), M["cape"], "torso",
            rot=(0.0, -sx * 0.35, 0.0), outline_t=0.0030,
        )
    B.add_sphere(
        "cape_bow_clasp", (0.0, -0.119, 0.506),
        (0.018, 0.012, 0.018), M["gold"], "torso", outline_t=0.0025,
    )

    # ---------------- red cape ----------------
    B.add_ribbon(
        "cape",
        [(0.0, 0.120, 0.515), (0.0, 0.145, 0.430),
         (0.0, 0.155, 0.330), (0.0, 0.155, 0.220),
         (0.0, 0.145, 0.120)],
        [0.280, 0.340, 0.400, 0.440, 0.460], 0.018, M["cape"],
        "torso", outline=True, outline_t=0.0045, smooth=True,
    )
    for sx in (-1, 1):
        B.add_ribbon(
            "cape_side%d" % sx,
            [(sx * 0.105, 0.105, 0.505), (sx * 0.140, 0.130, 0.420),
             (sx * 0.155, 0.140, 0.330), (sx * 0.150, 0.130, 0.230)],
            [0.130, 0.160, 0.180, 0.200], 0.014, M["cape"],
            "torso", outline=True, outline_t=0.0035, smooth=True,
            twists=[0.0, 0.05, 0.10, 0.14],
        )

    # ---------------- head ----------------
    add_base_head(B, width=1.0, depth=1.0, ear_scale=0.90)
    add_eye_pair(
        B, center_x=0.088, center_y=-0.158, center_z=0.655,
        sclera=(0.045, 0.008, 0.043), iris=(0.030, 0.005, 0.033),
        iris_mid=(0.022, 0.003, 0.024), pupil=(0.011, 0.0025, 0.015),
        lash=True, lash_z=0.038, lash_size=(0.049, 0.007, 0.010),
    )
    add_brows(B, mat="hair", center_x=0.094, y=-0.162, z=0.730,
              radii=(0.050, 0.011, 0.009), rot_y=0.36,
              outline_t=0.0025)
    add_nose(B, center=(0.0, -0.183, 0.618),
             radii=(0.017, 0.024, 0.016))
    add_smile(B, center=(0.0, -0.158, 0.563), radius_x=0.023,
              radius_y=0.007, radius_z=0.0065, lift=0.003,
              mat="lips", outline=True)
    add_blush(B, x=0.130, y=-0.127, z=0.596,
              radii=(0.032, 0.006, 0.019))

    # ---------------- black hair under the helmet ----------------
    B.add_sphere(
        "hair_back", (0.0, 0.075, 0.675),
        (0.208, 0.158, 0.175), M["hair"], "head", outline_t=0.0045,
    )
    for sx in (-1, 1):
        B.add_tube(
            "hair_side%d" % sx,
            [(sx * 0.175, -0.035, 0.790), (sx * 0.205, -0.045, 0.720),
             (sx * 0.212, -0.030, 0.640), (sx * 0.200, -0.025, 0.550),
             (sx * 0.172, -0.030, 0.475)],
            [0.038, 0.050, 0.048, 0.036, 0.010], M["hair"], "head",
            outline_t=0.0038,
        )
        B.add_tube(
            "hair_back_lock%d" % sx,
            [(sx * 0.090, 0.110, 0.700), (sx * 0.105, 0.140, 0.610),
             (sx * 0.100, 0.150, 0.520), (sx * 0.080, 0.135, 0.455)],
            [0.045, 0.050, 0.035, 0.008], M["hair"], "head",
            outline_t=0.0035,
        )

    # ---------------- red helmet, gold rim, wings, crest ----------------
    B.add_loft(
        "helmet",
        [(0.800, 0.208, 0.194, 0.0, 0.016),
         (0.830, 0.215, 0.200, 0.0, 0.020),
         (0.870, 0.206, 0.192, 0.0, 0.025),
         (0.910, 0.185, 0.172, 0.0, 0.030),
         (0.950, 0.145, 0.135, 0.0, 0.035),
         (0.975, 0.090, 0.082, 0.0, 0.040),
         (0.988, 0.040, 0.035, 0.0, 0.044)],
        M["red"], "head", seg=44, outline_t=0.005,
    )
    B.add_loft(
        "helmet_rim",
        [(0.778, 0.212, 0.197, 0.0, 0.015),
         (0.786, 0.219, 0.204, 0.0, 0.015),
         (0.802, 0.217, 0.202, 0.0, 0.016),
         (0.812, 0.208, 0.194, 0.0, 0.016)],
        M["gold"], "head", seg=44, outline_t=0.0035,
    )
    B.add_ribbon(
        "helmet_crest",
        [(0.0, -0.201, 0.800), (0.0, -0.198, 0.850),
         (0.0, -0.176, 0.905), (0.0, -0.132, 0.955)],
        [0.042, 0.040, 0.030, 0.012], 0.012, M["gold"],
        "head", outline=True, outline_t=0.0032, smooth=True,
    )
    B.add_sphere(
        "helmet_rosette", (0.0, -0.206, 0.797),
        (0.050, 0.024, 0.034), M["gold"], "head", outline_t=0.0035,
    )
    B.add_sphere(
        "helmet_rosette_inner", (0.0, -0.224, 0.797),
        (0.020, 0.012, 0.018), M["red"], "head",
        outline_t=0.0025,
    )
    for sx in (-1, 1):
        # gold wing feathers
        B.add_sphere(
            "wing_base%d" % sx, (sx * 0.207, -0.015, 0.808),
            (0.033, 0.033, 0.050), M["gold"], "head",
            rot=(0.0, 0.0, sx * 0.12), outline_t=0.0030,
        )
        B.add_sphere(
            "wing_inner%d" % sx, (sx * 0.236, -0.015, 0.875),
            (0.020, 0.022, 0.078), M["gold"], "head",
            rot=(0.0, sx * 0.28, 0.0), outline_t=0.0030,
        )
        B.add_sphere(
            "wing_mid%d" % sx, (sx * 0.262, -0.005, 0.845),
            (0.018, 0.020, 0.065), M["gold"], "head",
            rot=(0.0, sx * 0.48, 0.0), outline_t=0.0030,
        )
        B.add_sphere(
            "wing_outer%d" % sx, (sx * 0.282, 0.005, 0.812),
            (0.016, 0.018, 0.050), M["gold"], "head",
            rot=(0.0, sx * 0.68, 0.0), outline_t=0.0028,
        )
        B.add_sphere(
            "wing_curl%d" % sx, (sx * 0.224, -0.040, 0.790),
            (0.022, 0.018, 0.030), M["gold"], "head",
            rot=(0.0, 0.0, sx * 0.25), outline_t=0.0028,
        )
    # gold plume holder at the top of the helmet
    B.add_sphere(
        "plume_holder", (0.0, 0.045, 0.992),
        (0.034, 0.034, 0.028), M["gold"], "head", outline_t=0.0030,
    )
    B.add_loft(
        "plume_ring",
        [(0.982, 0.034, 0.034, 0.0, 0.045),
         (0.994, 0.042, 0.042, 0.0, 0.045),
         (1.006, 0.036, 0.036, 0.0, 0.045)],
        M["gold"], "head", seg=24, outline_t=0.0028,
    )

    # ---------------- long red plume (animated with the ribbon pivot) ----------------
    B.add_tube(
        "plume_main",
        [(0.000, 0.045, 0.985), (0.015, 0.065, 1.015),
         (0.038, 0.090, 1.040), (0.065, 0.120, 1.058),
         (0.095, 0.150, 1.065), (0.125, 0.185, 1.055),
         (0.150, 0.220, 1.030), (0.165, 0.250, 0.995),
         (0.170, 0.275, 0.955)],
        [0.040, 0.045, 0.047, 0.046, 0.042, 0.036,
         0.028, 0.018, 0.004], M["cape"], "ribbon",
        sides=12, outline_t=0.0038,
    )
    B.add_tube(
        "plume_side",
        [(0.000, 0.045, 0.985), (0.010, 0.072, 1.008),
         (0.030, 0.100, 1.030), (0.055, 0.130, 1.043),
         (0.085, 0.165, 1.038), (0.110, 0.200, 1.018),
         (0.128, 0.230, 0.988)],
        [0.030, 0.034, 0.036, 0.034, 0.029, 0.020, 0.004],
        M["cape"], "ribbon", sides=10, outline_t=0.0035,
    )
    B.add_tube(
        "plume_tip",
        [(0.055, 0.120, 1.050), (0.095, 0.155, 1.060),
         (0.130, 0.195, 1.045), (0.160, 0.235, 1.010),
         (0.175, 0.265, 0.970)],
        [0.026, 0.030, 0.026, 0.016, 0.003], M["cape"], "ribbon",
        sides=10, outline_t=0.0032,
    )

    # ---------------- arms: red sleeves, gold bracers, hands ----------------
    for sx, tag in ((-1, "L"), (1, "R")):
        B.add_loft(
            "sleeve" + tag,
            [(0.448, 0.045, 0.056, sx * 0.150, 0.004),
             (0.410, 0.057, 0.068, sx * 0.154, 0.003),
             (0.355, 0.066, 0.078, sx * 0.160, 0.002),
             (0.300, 0.069, 0.080, sx * 0.166, 0.000),
             (0.260, 0.062, 0.073, sx * 0.170, -0.002),
             (0.238, 0.054, 0.064, sx * 0.170, -0.003)],
            M["robe"], "arm" + tag, seg=32, outline_t=0.0045,
        )
        B.add_loft(
            "bracer" + tag,
            [(0.222, 0.056, 0.066, sx * 0.170, -0.003),
             (0.236, 0.064, 0.074, sx * 0.170, -0.003),
             (0.262, 0.063, 0.073, sx * 0.169, -0.002),
             (0.274, 0.055, 0.065, sx * 0.168, -0.002)],
            M["gold"], "arm" + tag, seg=32, outline_t=0.0032,
        )
        B.add_sphere(
            "hand" + tag, (sx * 0.170, -0.015, 0.193),
            (0.034, 0.036, 0.048), sk, "arm" + tag,
            outline_t=0.0030,
        )
        B.add_sphere(
            "thumb" + tag, (sx * 0.156, -0.043, 0.200),
            (0.016, 0.017, 0.025), sk, "arm" + tag,
            rot=(0.0, 0.0, sx * 0.35), outline_t=0.0022,
        )

    # ---------------- legs: black trousers, gold knee guards, red boots ----------------
    for sx, tag in ((-1, "L"), (1, "R")):
        B.add_loft(
            "trouser" + tag,
            [(0.100, 0.055, 0.058, sx * 0.070, 0.0),
             (0.140, 0.068, 0.071, sx * 0.070, 0.0),
             (0.195, 0.072, 0.075, sx * 0.070, 0.0),
             (0.240, 0.064, 0.069, sx * 0.070, 0.0),
             (0.265, 0.050, 0.056, sx * 0.070, 0.0)],
            M["pants"], "leg" + tag, seg=28, outline_t=0.0035,
        )
        add_standard_boots(
            B, leg_x=0.070, tag=tag, sx=sx, boot_mat="boot",
            sole_mat="gold_dark", scale=0.98, shaft_scale=1.0,
            shaft_height=1.0,
        )
        B.add_sphere(
            "knee_guard" + tag, (sx * 0.070, -0.038, 0.205),
            (0.046, 0.045, 0.038), M["gold"], "leg" + tag,
            outline_t=0.0030,
        )
        B.add_sphere(
            "toe_cap" + tag, (sx * 0.070, -0.095, 0.030),
            (0.034, 0.030, 0.023), M["gold"], "leg" + tag,
            outline_t=0.0028,
        )
        B.add_loft(
            "boot_trim" + tag,
            [(0.132, 0.050, 0.057, sx * 0.070, 0.008),
             (0.140, 0.056, 0.063, sx * 0.070, 0.008),
             (0.152, 0.050, 0.057, sx * 0.070, 0.008)],
            M["gold"], "leg" + tag, seg=24, outline_t=0.0028,
        )

    char = finish_rig(
        B, arm_x=0.150, leg_x=0.070, ribbon_loc=(0.045, 0.490)
    )
    char["pose_scales"] = {
        "hit": {
            "root_fwd": 0.50, "root_z": 0.70,
            "torso_x": 0.65, "head_x": 0.65,
            "armL_x": 0.65, "armR_x": 0.65,
            "armL_y": 0.65, "armR_y": 0.65,
            "ribbon_x": 0.50,
        }
    }
    char["root"].scale = (0.9666, 0.9666, 0.9666)
    return char


def build_panjinlian(collection=None, prefix="panjinlian"):
    M = make_materials(
        prefix,
        {
            "skin": ((255, 202, 168), (214, 148, 124)),
            "skin_dark": ((208, 138, 112), (170, 102, 82)),
            "blue": ((50, 76, 98), (29, 44, 60)),
            "blue_dark": ((35, 50, 68), (19, 28, 41)),
            "light_blue": ((152, 170, 172), (100, 116, 120)),
            "scarf": ((234, 224, 202), (174, 160, 136)),
            "scarf_trim": ((206, 192, 164), (154, 139, 112)),
            "white": ((238, 232, 220), (178, 170, 156)),
            "gold": ((202, 164, 90), (138, 104, 48)),
            "flower_white": ((240, 235, 224), (180, 172, 158)),
            "wood": ((108, 78, 48), (64, 46, 28)),
            "sock": ((236, 229, 216), (178, 171, 160)),
            "shoe": ((38, 34, 36), (18, 16, 18)),
            "tie": ((54, 48, 45), (28, 25, 23)),
        },
        emissions={
            "lips": (184, 74, 82),
            "mouth_inner": (70, 22, 26),
        },
    )
    B = Builder(prefix, M, collection)
    sk = M["skin"]

    # ---------------- blue upper robe and long skirt ----------------
    B.add_loft(
        "robe",
        [(0.300, 0.150, 0.118, 0.0, 0.0),
         (0.330, 0.135, 0.106, 0.0, 0.0),
         (0.360, 0.131, 0.104, 0.0, 0.0),
         (0.390, 0.135, 0.106, 0.0, 0.0),
         (0.420, 0.145, 0.110, 0.0, 0.0),
         (0.447, 0.156, 0.115, 0.0, 0.0),
         (0.470, 0.141, 0.105, 0.0, 0.0),
         (0.491, 0.097, 0.080, 0.0, 0.0),
         (0.503, 0.070, 0.061, 0.0, 0.0)],
        M["blue"], "torso", seg=44, outline_t=0.005,
    )
    B.add_loft(
        "skirt",
        [(0.080, 0.198, 0.156, 0.0, 0.0),
         (0.110, 0.192, 0.151, 0.0, 0.0),
         (0.160, 0.177, 0.140, 0.0, 0.0),
         (0.220, 0.156, 0.124, 0.0, 0.0),
         (0.270, 0.136, 0.109, 0.0, 0.0),
         (0.310, 0.128, 0.102, 0.0, 0.0)],
        M["blue"], "torso", seg=44, outline_t=0.0045,
    )
    # pale under-hem and light blue trim
    B.add_loft(
        "skirt_underhem",
        [(0.052, 0.186, 0.148, 0.0, 0.0),
         (0.065, 0.192, 0.152, 0.0, 0.0),
         (0.082, 0.190, 0.151, 0.0, 0.0)],
        M["scarf"], "torso", seg=44, outline_t=0.0030,
    )
    B.add_loft(
        "skirt_trim",
        [(0.076, 0.198, 0.156, 0.0, 0.0),
         (0.084, 0.205, 0.160, 0.0, 0.0),
         (0.100, 0.201, 0.158, 0.0, 0.0)],
        M["light_blue"], "torso", seg=44, outline_t=0.0028,
    )
    B.add_ribbon(
        "skirt_seam",
        [(0.020, -0.120, 0.315), (0.012, -0.140, 0.250),
         (0.010, -0.155, 0.170), (0.010, -0.165, 0.100)],
        0.008, 0.006, M["blue_dark"], "torso", outline=False,
        smooth=True,
    )

    # dark blue sash with a small knot and short tails
    B.add_loft(
        "sash",
        [(0.320, 0.136, 0.107, 0.0, 0.0),
         (0.330, 0.143, 0.113, 0.0, 0.0),
         (0.358, 0.143, 0.113, 0.0, 0.0),
         (0.370, 0.136, 0.107, 0.0, 0.0)],
        M["blue_dark"], "torso", seg=44, outline_t=0.0035,
    )
    B.add_sphere(
        "sash_knot", (-0.075, -0.120, 0.350),
        (0.025, 0.024, 0.028), M["blue_dark"], "torso",
        outline_t=0.0030,
    )
    B.add_ribbon(
        "sash_tail1",
        [(-0.080, -0.125, 0.340), (-0.100, -0.130, 0.300),
         (-0.105, -0.122, 0.260)],
        [0.030, 0.028, 0.016], 0.009, M["blue_dark"], "torso",
        outline=True, outline_t=0.0030, smooth=True,
    )
    B.add_ribbon(
        "sash_tail2",
        [(-0.060, -0.126, 0.340), (-0.075, -0.131, 0.305),
         (-0.080, -0.124, 0.275)],
        [0.022, 0.020, 0.012], 0.008, M["blue_dark"], "torso",
        outline=True, outline_t=0.0028, smooth=True,
    )

    # neck, white collar and lapel
    B.add_loft(
        "neck",
        [(0.435, 0.054, 0.052, 0.0, 0.0),
         (0.470, 0.057, 0.055, 0.0, 0.0),
         (0.505, 0.054, 0.052, 0.0, 0.0)],
        sk, "torso", seg=24, outline=False,
    )
    B.add_loft(
        "collar_white",
        [(0.460, 0.062, 0.057, 0.0, 0.0),
         (0.477, 0.068, 0.062, 0.0, 0.0),
         (0.495, 0.064, 0.059, 0.0, 0.0)],
        M["white"], "torso", seg=32, outline_t=0.0032,
    )
    for sx in (-1, 1):
        B.add_ribbon(
            "collar_v%d" % sx,
            [(sx * 0.035, -0.106, 0.486), (sx * 0.022, -0.120, 0.460),
             (sx * 0.010, -0.127, 0.436), (sx * 0.001, -0.126, 0.418)],
            0.018, 0.007, M["white"], "torso", outline=True,
            outline_t=0.0028, smooth=True,
        )
    B.add_ribbon(
        "lapel_trim",
        [(-0.085, -0.092, 0.488), (-0.050, -0.116, 0.454),
         (-0.005, -0.127, 0.420), (0.040, -0.121, 0.385)],
        [0.032, 0.036, 0.036, 0.030], 0.020, M["blue"], "torso",
        outline=False, smooth=True,
    )
    B.add_ribbon(
        "lapel_line",
        [(-0.100, -0.106, 0.486), (-0.055, -0.128, 0.450),
         (-0.005, -0.137, 0.414), (0.045, -0.129, 0.378)],
        0.014, 0.008, M["light_blue"], "torso", outline=True,
        outline_t=0.0025, smooth=True,
    )

    # ---------------- cream lace shawl ----------------
    B.add_loft(
        "shawl_collar",
        [(0.474, 0.118, 0.096, 0.0, 0.0),
         (0.486, 0.140, 0.112, 0.0, 0.0),
         (0.506, 0.148, 0.118, 0.0, 0.0),
         (0.526, 0.128, 0.102, 0.0, 0.0),
         (0.540, 0.100, 0.084, 0.0, 0.0)],
        M["scarf"], "torso", seg=40, outline_t=0.0035,
    )
    for sx in (-1, 1):
        B.add_ribbon(
            "shawl_front%d" % sx,
            [(sx * 0.070, -0.106, 0.508), (sx * 0.075, -0.128, 0.455),
             (sx * 0.070, -0.140, 0.395), (sx * 0.060, -0.140, 0.330),
             (sx * 0.058, -0.130, 0.295)],
            [0.060, 0.070, 0.070, 0.064, 0.050], 0.014, M["scarf"],
            "torso", outline=True, outline_t=0.0032, smooth=True,
        )
        B.add_ribbon(
            "shawl_front_trim%d" % sx,
            [(sx * 0.060, -0.141, 0.335), (sx * 0.058, -0.133, 0.295)],
            [0.066, 0.054], 0.016, M["scarf_trim"], "torso",
            outline=True, outline_t=0.0030, smooth=False,
        )
        B.add_ribbon(
            "shawl_back%d" % sx,
            [(sx * 0.065, 0.095, 0.505), (sx * 0.075, 0.120, 0.450),
             (sx * 0.070, 0.130, 0.390), (sx * 0.060, 0.120, 0.335)],
            [0.060, 0.075, 0.072, 0.058], 0.012, M["scarf"],
            "torso", outline=True, outline_t=0.0030, smooth=True,
        )
        B.add_ribbon(
            "shawl_back_trim%d" % sx,
            [(sx * 0.061, 0.122, 0.350), (sx * 0.060, 0.121, 0.335)],
            [0.062, 0.060], 0.014, M["scarf_trim"], "torso",
            outline=True, outline_t=0.0028, smooth=False,
        )

    # ---------------- head ----------------
    add_base_head(B, width=0.99, depth=0.99, ear_scale=0.95)
    add_eye_pair(
        B, center_x=0.088, center_y=-0.158, center_z=0.655,
        sclera=(0.045, 0.008, 0.044), iris=(0.030, 0.005, 0.034),
        iris_mid=(0.022, 0.003, 0.025), pupil=(0.011, 0.0025, 0.015),
        lash=True, lash_z=0.040, lash_size=(0.050, 0.007, 0.011),
    )
    add_brows(B, mat="hair", center_x=0.094, y=-0.162, z=0.732,
              radii=(0.048, 0.010, 0.009), rot_y=0.20,
              outline_t=0.0025)
    add_nose(B, center=(0.0, -0.183, 0.618),
             radii=(0.016, 0.024, 0.015))
    add_smile(B, center=(0.0, -0.158, 0.563), radius_x=0.024,
              radius_y=0.007, radius_z=0.0065, lift=0.006,
              mat="lips", outline=True)
    add_blush(B, x=0.130, y=-0.127, z=0.596,
              radii=(0.034, 0.006, 0.020))

    # ---------------- hair, two-tier bun, white flower and pin ----------------
    B.add_sphere(
        "hair_back", (0.0, 0.070, 0.685),
        (0.208, 0.157, 0.176), M["hair"], "head", outline_t=0.0045,
    )
    B.add_sphere(
        "hair_top", (0.0, 0.030, 0.800),
        (0.212, 0.170, 0.150), M["hair"], "head", outline_t=0.0045,
    )
    B.add_sphere(
        "hair_bun", (0.0, 0.060, 0.995),
        (0.096, 0.090, 0.080), M["hair"], "head", outline_t=0.0045,
    )
    B.add_sphere(
        "hair_bun_top", (0.0, 0.055, 1.050),
        (0.064, 0.060, 0.052), M["hair"], "head", outline_t=0.0040,
    )
    B.add_loft(
        "hair_bun_tie",
        [(0.925, 0.070, 0.066, 0.0, 0.060),
         (0.937, 0.092, 0.086, 0.0, 0.060),
         (0.957, 0.095, 0.089, 0.0, 0.060),
         (0.969, 0.082, 0.078, 0.0, 0.060)],
        M["tie"], "head", seg=24, outline_t=0.0035,
    )
    # side-swept bangs and locks
    for sx in (-1, 1):
        B.add_tube(
            "hair_side%d" % sx,
            [(sx * 0.170, -0.040, 0.805), (sx * 0.205, -0.050, 0.735),
             (sx * 0.214, -0.040, 0.655), (sx * 0.202, -0.035, 0.565),
             (sx * 0.175, -0.040, 0.490)],
            [0.040, 0.050, 0.048, 0.036, 0.010], M["hair"], "head",
            outline_t=0.0038,
        )
        B.add_tube(
            "hair_nape%d" % sx,
            [(sx * 0.090, 0.120, 0.650), (sx * 0.105, 0.140, 0.560),
             (sx * 0.090, 0.150, 0.475)],
            [0.036, 0.028, 0.006], M["hair"], "head",
            outline_t=0.0032,
        )
    B.add_tube(
        "hair_bang_left",
        [(0.020, -0.128, 0.840), (-0.045, -0.154, 0.805),
         (-0.110, -0.152, 0.780), (-0.150, -0.128, 0.748)],
        [0.032, 0.032, 0.022, 0.004], M["hair"], "head",
        outline_t=0.0032,
    )
    B.add_tube(
        "hair_bang_right",
        [(0.035, -0.126, 0.840), (0.080, -0.148, 0.812),
         (0.130, -0.136, 0.782), (0.150, -0.112, 0.752)],
        [0.028, 0.028, 0.017, 0.004], M["hair"], "head",
        outline_t=0.0030,
    )
    add_flower(
        B, center=(0.150, -0.060, 0.965), petal_count=5,
        petal_radius=0.022, petal_size=(0.024, 0.007, 0.015),
        center_radius=0.012, petal_mat="flower_white",
        center_mat="gold", name="hair_flower",
    )
    B.add_tube(
        "hairpin",
        [(0.075, 0.005, 0.990), (0.180, 0.005, 0.975),
         (0.260, 0.000, 0.960)],
        [0.007, 0.008, 0.008], M["wood"], "head",
        sides=8, outline_t=0.0025,
    )
    B.add_sphere(
        "hairpin_end", (0.266, 0.000, 0.959),
        (0.016, 0.016, 0.016), M["gold"], "head",
        outline_t=0.0025, useg=16, vseg=8,
    )

    # ---------------- wide blue sleeves with cream cuffs ----------------
    for sx, tag in ((-1, "L"), (1, "R")):
        B.add_loft(
            "sleeve" + tag,
            [(0.448, 0.044, 0.055, sx * 0.136, 0.004),
             (0.410, 0.055, 0.067, sx * 0.140, 0.003),
             (0.355, 0.064, 0.077, sx * 0.146, 0.002),
             (0.300, 0.069, 0.081, sx * 0.152, 0.000),
             (0.255, 0.065, 0.077, sx * 0.156, -0.002),
             (0.228, 0.056, 0.066, sx * 0.156, -0.003)],
            M["blue"], "arm" + tag, seg=32, outline_t=0.0045,
        )
        B.add_loft(
            "cuff" + tag,
            [(0.205, 0.050, 0.060, sx * 0.156, -0.003),
             (0.214, 0.058, 0.068, sx * 0.156, -0.003),
             (0.232, 0.058, 0.068, sx * 0.156, -0.003),
             (0.242, 0.052, 0.062, sx * 0.156, -0.003)],
            M["scarf"], "arm" + tag, seg=30, outline_t=0.0030,
        )
        B.add_sphere(
            "hand" + tag, (sx * 0.156, -0.015, 0.191),
            (0.030, 0.032, 0.043), sk, "arm" + tag,
            outline_t=0.0030,
        )
        B.add_sphere(
            "thumb" + tag, (sx * 0.142, -0.043, 0.198),
            (0.014, 0.015, 0.023), sk, "arm" + tag,
            rot=(0.0, 0.0, sx * 0.35), outline_t=0.0022,
        )

    # ---------------- shoes under the long skirt ----------------
    for sx, tag in ((-1, "L"), (1, "R")):
        B.add_loft(
            "ankle" + tag,
            [(0.040, 0.036, 0.038, sx * 0.062, 0.0),
             (0.080, 0.041, 0.044, sx * 0.062, 0.0),
             (0.120, 0.044, 0.047, sx * 0.062, 0.0)],
            M["sock"], "leg" + tag, seg=24, outline_t=0.0025,
        )
        B.add_sphere(
            "shoe" + tag, (sx * 0.062, -0.030, 0.027),
            (0.046, 0.064, 0.024), M["shoe"], "leg" + tag,
            outline_t=0.0030, useg=24, vseg=10,
        )
        B.add_sphere(
            "shoe_sole" + tag, (sx * 0.062, -0.030, 0.009),
            (0.049, 0.068, 0.009), M["shoe"], "leg" + tag,
            outline_t=0.0024, useg=24, vseg=8,
        )

    char = finish_rig(B, arm_x=0.136, leg_x=0.062)
    char["root"].scale = (0.9477, 0.9477, 0.9477)
    return char


BUILDERS = {
    "likui": build_likui,
    "wusong": build_wusong,
    "sunerniang": build_sunerniang,
    "husanniang": build_husanniang,
    "panjinlian": build_panjinlian,
}


def build_character(character_id: str, collection=None, prefix=None):
    try:
        builder = BUILDERS[character_id]
    except KeyError as exc:
        raise KeyError(f"no chibi builder for {character_id!r}") from exc
    return builder(collection=collection, prefix=prefix or character_id)


def build_and_stage(character_id: str):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = "METRIC"
    cam, sun = ch.setup_stage()
    char = build_character(character_id)
    return char, cam, sun
