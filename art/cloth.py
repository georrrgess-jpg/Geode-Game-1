"""The velvet cloth over the bench when a new one stands under it (src/ui/scenes/moment.ts).

A real cloth falls over a ball (the rock) and a table, is cut level at the hem and gets a braid and a brass fringe.
In radii of the rock: its middle is the origin, the hem lies HEM below it.

python art/cloth.py [folder for a look instead of the asset]
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402  before bmesh
import bmesh  # noqa: E402
import icons_lib as L  # noqa: E402
import numpy as np  # noqa: E402
import rig  # noqa: E402
from mathutils import Vector  # noqa: E402

TABLE, HEM = -0.6, -1.42
HALF = 2.3
VIEW = 5.0


def solid(o):
    o.modifiers.new('hit', 'COLLISION')
    o.collision.thickness_outer = 0.03
    o.collision.cloth_friction = 30
    o.collision.use = True
    return o


def fallen(fine):
    scene = bpy.context.scene
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=5, radius=1.0)
    solid(bpy.context.object)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, TABLE - 2))
    table = bpy.context.object
    table.scale = (HALF * 2 - 0.5, 2.1, 4)
    bpy.ops.object.transform_apply(scale=True)
    b = table.modifiers.new('b', 'BEVEL')
    b.width, b.segments = 0.12, 4
    solid(table)
    nx, ny = (120, 126) if fine else (95, 100)
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=nx, y_subdivisions=ny, size=2, location=(0, 0, 1.12))
    o = bpy.context.object
    o.scale = (HALF + 0.35, 2.9, 1)
    bpy.ops.object.transform_apply(scale=True, location=True)
    m = o.modifiers.new('cloth', 'CLOTH')
    s = m.settings
    s.quality, s.mass, s.air_damping = 7, 0.5, 2.0
    s.tension_stiffness = s.compression_stiffness = 25
    s.shear_stiffness, s.bending_stiffness = 6, 0.7
    s.shrink_min = s.shrink_max = -0.25  # more cloth than the place needs: it must lie in folds
    c = m.collision_settings
    c.use_collision, c.collision_quality, c.distance_min, c.use_self_collision = True, 3, 0.02, True
    c.self_distance_min = 0.018
    frames = 75
    m.point_cache.frame_end = frames
    scene.frame_end = frames
    for f in range(1, frames + 1):
        scene.frame_set(f)
    mesh = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    for other in [x for x in scene.objects if x.type == 'MESH']:
        bpy.data.objects.remove(other)
    out = bpy.data.objects.new('velvet', mesh)
    scene.collection.objects.link(out)
    zs = [v.co.z for v in mesh.vertices]
    print('fell', len(zs), min(zs), max(zs), min(v.co.x for v in mesh.vertices), min(v.co.y for v in mesh.vertices), flush=True)
    return out


def cut(o):
    """Level the hem; returns its edge as chains of points, each from left to right."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    r = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, HEM), plane_no=(0, 0, -1),
                               clear_outer=True)
    edges = [e for e in r['geom_cut'] if isinstance(e, bmesh.types.BMEdge)]
    near = {}
    for e in edges:
        a, b = e.verts
        near.setdefault(a, []).append(b)
        near.setdefault(b, []).append(a)
    chains, seen = [], set()
    for v in sorted(near, key=lambda v: (len(near[v]), v.co.x)):
        if v in seen:
            continue
        line = [v]
        seen.add(v)
        while True:
            nxt = [w for w in near[line[-1]] if w not in seen]
            if not nxt:
                break
            seen.add(nxt[0])
            line.append(nxt[0])
        if len(line) > 8:
            chains.append([w.co.copy() for w in line])
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(o.data)
    bm.free()
    sub = o.modifiers.new('s', 'SUBSURF')
    sub.levels = sub.render_levels = 2
    thick = o.modifiers.new('t', 'SOLIDIFY')
    thick.thickness = 0.02
    return chains


def tube(name, lines, radius, mat, taper=False):
    c = bpy.data.curves.new(name, 'CURVE')
    c.dimensions, c.bevel_depth, c.bevel_resolution = '3D', radius, 2
    for line in lines:
        s = c.splines.new('POLY')
        s.points.add(len(line) - 1)
        for i, p in enumerate(line):
            s.points[i].co = (*p, 1)
            if taper:
                s.points[i].radius = (1.0, 0.75, 1.25)[min(i, 2)]
    o = bpy.data.objects.new(name, c)
    c.materials.append(mat)
    bpy.context.scene.collection.objects.link(o)


def velvet():
    m = bpy.data.materials.new('velvet')
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    p = n['Principled BSDF']
    ink = rig.linear('#8C0620')
    p.inputs['Base Color'].default_value = ink
    p.inputs['Roughness'].default_value = 0.72
    p.inputs['Sheen Weight'].default_value = 0.3
    p.inputs['Sheen Roughness'].default_value = 0.35
    p.inputs['Sheen Tint'].default_value = rig.linear('#FF6A60')
    noise = n.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 90
    bump = n.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.05
    l.new(noise.outputs['Fac'], bump.inputs['Height'])
    l.new(bump.outputs['Normal'], p.inputs['Normal'])
    return m


def model(fine):
    o = fallen(fine)
    chains = cut(o)
    o.data.materials.clear()
    o.data.materials.append(velvet())
    gold = L.brass()
    out = Vector((0, -0.03, 0))
    for dz, r in ((0.0, 0.034), (0.085, 0.017)):
        tube('braid', [[p + out + Vector((0, 0, dz)) for p in c] for c in chains], r, gold)
    strands, gap = [], 0.017
    for c in chains:
        run = 0.0
        for a, b in zip(c, c[1:]):
            run += (b - a).length
            if run >= gap:
                run = 0.0
                k = len(strands)
                sway = math.sin(k * 0.7) * 0.012
                strands.append([b + out, b + out + Vector((sway * 0.5, 0, -0.09)), b + out + Vector((sway, 0, -0.19 - 0.012 * (k % 3)))])
    tube('fringe', strands, 0.0135, gold, taper=True)


def deepen(img):
    """Velvet drinks the light: the red goes down to crimson and nearly black in the folds; the gold keeps its shine."""
    a = np.asarray(img, np.float32) / 255
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    gold = np.clip((g - b * 1.05 - 0.12) / 0.2, 0, 1)[..., None]
    v = np.clip(r, 0.01, 1)[..., None]
    red = a[..., :3] / v * (v ** 1.9) * np.array([0.84, 0.8, 1.25], np.float32)
    red[..., 2] = np.minimum(red[..., 2], red[..., 0] * 0.36)  # the cool rim light would turn it violet
    red[..., 1] = np.minimum(red[..., 1], red[..., 0] * 0.34)
    out = red + (a[..., :3] * 0.94 - red) * gold
    return L.Image.fromarray((np.clip(np.dstack([out, a[..., 3]]), 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')


def main(folder=None):
    rig.reset(view=VIEW, tilt=9)
    model(not folder or '--fine' in sys.argv)
    rig._area((-4.5, -5.5, 5.0), 330, (1.0, 0.9, 0.76), 1.2)
    bpy.context.scene.view_settings.exposure = 0.0
    print('chains', [len(o.data.splines) for o in bpy.data.objects if o.type == 'CURVE'], flush=True)
    img = L.shoot(700 if folder else 1500, 12 if folder else 40)
    box = img.getchannel('A').point(lambda v: 255 if v > 10 else 0).getbbox()
    print('box', box, 'of', img.size)
    img = deepen(L.grade(img.crop(box), sat=1.12, contrast=1.15, bright=0.96))
    if folder:
        img.save(os.path.join(folder, 'cloth.png'))
    else:
        k = 1000 / img.width
        img = img.resize((1000, round(img.height * k)), L.Image.LANCZOS)
        print(img.size, L.save(img, 'land/cloth', quality=80))


if __name__ == '__main__':
    main(*[a for a in sys.argv[1:2]])
