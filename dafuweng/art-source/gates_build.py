"""City gate tower sprites (4). Frame 192x224 (render 768x896), anchor (96,170).

Projection facts (verified): py4x = 680 - 391.92*z - 160*(x+y)
  top-safe:    391.92*z + 160*(x+y) <= 664   (row >= 16)
  bottom-safe: 70.5 - 160*(x+y) <= 211       (row <= 891) => (x+y) >= -0.86 at z=-0.18
Wall axis 'Y' = north/south; 'X' = east/west. Grass z=-0.18371, anchor plane z=0.
"""
import bpy
from mathutils import Vector

GRASS = -0.18371

def _mat(name):
    return bpy.data.materials[name]

def _box(coll, name, loc, scale, mat):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = scale
    o.data.materials.append(mat)
    for c in list(o.users_collection):
        c.objects.unlink(o)
    coll.objects.link(o)
    return o

def _roof(coll, name, wa, da, z0, zr, over, roof_mat, ridge_mat, up=0.06):
    we, de = wa + over, da + over
    rw = min(we, de) * 0.5
    C = [(-we, -de, z0 + up), (we, -de, z0 + up), (we, de, z0 + up), (-we, de, z0 + up)]
    Mm = [(0, -de, z0), (we, 0, z0), (0, de, z0), (-we, 0, z0)]
    R0, R1 = (-rw, 0, zr), (rw, 0, zr)
    verts = C + Mm + [R0, R1]
    faces = [[0, 4, 1, 9, 8], [3, 8, 9, 2, 5], [0, 8, 3, 7], [1, 6, 2, 9]]
    me = bpy.data.meshes.new(name + '_me')
    me.from_pydata(verts, [], faces)
    me.validate(); me.update()
    ctr = Vector((0, 0, (z0 + zr) / 2))
    for p in me.polygons:
        to = ctr - p.center
        if p.normal.length > 1e-6 and p.normal.dot(to) > 0:
            p.flip()
    o = bpy.data.objects.new(name, me)
    coll.objects.link(o)
    o.data.materials.append(roof_mat)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, zr + 0.025))
    r = bpy.context.active_object
    r.name = name + '_ridge'
    r.scale = (rw * 2 + 0.04, 0.07, 0.05)
    r.data.materials.append(ridge_mat)
    for c in list(r.users_collection):
        c.objects.unlink(r)
    coll.objects.link(r)

def build_gate(coll, axis):
    stone = _mat('b_stone'); wood = _mat('b_pillar'); light = _mat('b_rail')
    roofm = _mat('b_roof'); ridgem = _mat('b_ridge')
    for o in list(coll.objects):
        bpy.data.objects.remove(o, do_unlink=True)

    # piers: along-wall half 0.70 (center +-0.56, span 0.28), through 0.32
    for s in (-1, 1):
        if axis == 'Y':
            _box(coll, 'pier%d' % s, (0, s * 0.56, (GRASS + 0.44) / 2),
                 (0.32, 0.28, 0.44 - GRASS), stone)
        else:
            _box(coll, 'pier%d' % s, (s * 0.56, 0, (GRASS + 0.44) / 2),
                 (0.28, 0.32, 0.44 - GRASS), stone)
    if axis == 'Y':
        _box(coll, 'deck', (0, 0, 0.49), (0.40, 1.64, 0.10), stone)
        _box(coll, 'door', (-0.175, 0, (GRASS + 0.30) / 2),
             (0.05, 1.16, 0.30 - GRASS), wood)
        _box(coll, 'plaque', (-0.21, 0, 0.33), (0.05, 0.5, 0.14), light)
        _box(coll, 't1', (0, 0, 0.73), (0.44, 1.20, 0.42), wood)
        _box(coll, 't1w', (-0.24, 0, 0.75), (0.04, 0.9, 0.2), light)
        _roof(coll, 'r1', 0.30, 0.60, 0.94, 1.16, 0.12, roofm, ridgem)
        _box(coll, 't2', (0, 0, 1.26), (0.30, 0.72, 0.28), wood)
        _box(coll, 't2w', (-0.17, 0, 1.27), (0.03, 0.5, 0.14), light)
        _roof(coll, 'r2', 0.15, 0.36, 1.32, 1.45, 0.09, roofm, ridgem)
    else:
        _box(coll, 'deck', (0, 0, 0.49), (1.64, 0.40, 0.10), stone)
        _box(coll, 'door', (0, -0.175, (GRASS + 0.30) / 2),
             (1.16, 0.05, 0.30 - GRASS), wood)
        _box(coll, 'plaque', (0, -0.21, 0.33), (0.5, 0.05, 0.14), light)
        _box(coll, 't1', (0, 0, 0.73), (1.20, 0.44, 0.42), wood)
        _box(coll, 't1w', (0, -0.24, 0.75), (0.9, 0.04, 0.2), light)
        _roof(coll, 'r1', 0.60, 0.30, 0.94, 1.16, 0.12, roofm, ridgem)
        _box(coll, 't2', (0, 0, 1.26), (0.72, 0.30, 0.28), wood)
        _box(coll, 't2w', (0, -0.17, 1.27), (0.5, 0.03, 0.14), light)
        _roof(coll, 'r2', 0.36, 0.15, 1.32, 1.45, 0.09, roofm, ridgem)
    bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=0.055, radius2=0.0,
                                    depth=0.10, location=(0, 0, 1.50))
    fin = bpy.context.active_object
    fin.name = 'fin'
    fin.data.materials.append(ridgem)
    for c in list(fin.users_collection):
        c.objects.unlink(fin)
    coll.objects.link(fin)
