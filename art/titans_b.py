"""Titans 5 to 8: src/assets/titan/<tier>.webp, -hurt, -broken and trophy-<tier>.webp.

    python art/titans_b.py <tier> [idle|hurt|broken|trophy] [--preview DIR]

Every state of one Titan is built from the same seeds and seen by the same camera, so the screen can
cross-fade between them. titans_lib holds the frame, the weak spots, the faces and the export; here
are the bodies. Places are (u, v) in the picture, 0..1 with v down, plus a world depth y.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
import bmesh  # noqa: E402
from mathutils import Matrix, Vector, noise  # noqa: E402

import rig  # noqa: E402
import titans_lib as T  # noqa: E402

TAU = math.tau
MOOD = {'idle': 'calm', 'hurt': 'hurt', 'broken': 'dazed', 'trophy': 'calm'}


# ---------------------------------------------------------------- places in the picture


def at(u, v, y=0.0):
    """The world point seen at (u, v) when it lies at world depth y (smaller is nearer)."""
    up = T.UP
    return Vector(((u - 0.5) * T.V, y, ((0.5 - v) * T.V - y * up.y) / up.z))


def ahead(v, d):
    """The world depth y of something d units towards the camera at picture height v."""
    return T.P(0.5, v, d).y


def near(y, v=0.5):
    """World depth y as the library's distance towards the camera, for something at height v."""
    return at(0.5, v, y).dot(T.TOWARD)


# ---------------------------------------------------------------- shapes


def add(bm, mat, loc=(0, 0, 0), smooth=False, bevel=0.0, seg=3, angle=30):
    mesh = bpy.data.meshes.new('m')
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        f.smooth = smooth
    bm.to_mesh(mesh)
    bm.free()
    o = bpy.data.objects.new('m', mesh)
    if mat:
        mesh.materials.append(mat)
    o.location = loc
    bpy.context.scene.collection.objects.link(o)
    if bevel:
        mod = o.modifiers.new('b', 'BEVEL')
        mod.width, mod.segments, mod.limit_method = bevel, seg, 'ANGLE'
        mod.angle_limit = math.radians(angle)
        for f in mesh.polygons:
            f.use_smooth = True
        mod.harden_normals = True
    return o


def hull(points, mat, bevel=0.03, loc=(0, 0, 0), merge=0.0, seg=3, angle=14):
    """The convex block round some points, with soft edges: cut stone, ice, obsidian."""
    bm = bmesh.new()
    vs = [bm.verts.new(p) for p in points]
    res = bmesh.ops.convex_hull(bm, input=vs)
    junk = [g for g in res['geom_interior'] + res['geom_unused'] if isinstance(g, bmesh.types.BMVert)]
    bmesh.ops.delete(bm, geom=list(set(junk)), context='VERTS')
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(7), verts=bm.verts[:], edges=bm.edges[:])
    if merge:
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=merge)
    return add(bm, mat, loc, bevel=bevel, seg=seg, angle=angle)


def globe(seed, n, jitter=0.12):
    """Points spread evenly over a ball, each nudged, so its hull has facets of different sizes."""
    rnd = random.Random(seed)
    pts = []
    for i in range(n):
        z = 1 - 2 * (i + 0.5) / n
        r = math.sqrt(max(0.0, 1 - z * z))
        a = i * 2.399963 + rnd.uniform(-1, 1) * 2.2 / math.sqrt(n)
        z += rnd.uniform(-1, 1) * 0.9 / n
        p = Vector((math.cos(a) * r, math.sin(a) * r, z))
        pts.append(p * (1 + rnd.uniform(-jitter, jitter * 0.4)))
    return pts


def block(seed, uvy, size, mat, n=46, jitter=0.1, square=1.0, bevel=0.03, turn=0.0, **kw):
    """A faceted boulder filling the box `size` round a place in the picture. square < 1 fills its corners."""
    m = Matrix.Rotation(turn, 3, 'Y')
    pts = []
    for p in globe(seed, n, jitter):
        q = Vector([math.copysign(abs(c) ** square, c) for c in p])
        pts.append(m @ Vector((q.x * size[0], q.y * size[1], q.z * size[2])))
    return hull(pts, mat, bevel, at(*uvy), **kw)


def limb(seed, a, b, ra, rb, mat, n=22, bevel=0.03, jitter=0.12, flat=0.85):
    """A chunky block from a to b (picture places) with the given radii at its ends."""
    pa, pb = at(*a), at(*b)
    pts = [pa + Vector((p.x, p.y * flat, p.z)) * ra for p in globe(seed, n, jitter)]
    pts += [pb + Vector((p.x, p.y * flat, p.z)) * rb for p in globe(seed + 1, n, jitter)]
    return hull(pts, mat, bevel)


def orb(p, r, mat, scale=(1, 1, 1), turn=0.0):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=40, v_segments=24, radius=r)
    o = add(bm, mat, p, smooth=True)
    o.scale = scale
    o.rotation_euler = (0, turn, 0)
    return o


def cone(p, r0, r1, h, mat, tilt=0.0, lean=0.0, sides=40, bevel=0.02):
    """A cylinder or cone standing on p."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=sides, radius1=r0, radius2=max(1e-4, r1), depth=h)
    bmesh.ops.translate(bm, verts=bm.verts[:], vec=(0, 0, h / 2))
    o = add(bm, mat, p, bevel=bevel, seg=3, angle=40)
    o.rotation_euler = (lean, tilt, 0)
    return o


def swoosh(points, radii, mat, res=8, bevel=8):
    """A round strand that swells and thins along its way: tails, hair, smoke, bands."""
    cu = bpy.data.curves.new('s', 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth, cu.bevel_resolution, cu.use_fill_caps = 1.0, bevel, True
    sp = cu.splines.new('BEZIER')
    sp.bezier_points.add(len(points) - 1)
    sp.resolution_u = res
    for q, p, r in zip(sp.bezier_points, points, radii):
        q.co, q.radius = p, r
        q.handle_left_type = q.handle_right_type = 'AUTO'
    o = bpy.data.objects.new('s', cu)
    cu.materials.append(mat)
    bpy.context.scene.collection.objects.link(o)
    return o


def drift(seed, places, mat, res=0.05):
    """Soft lumps that melt into one another: snow, foam, smoke. places = (point, radius)."""
    mb = bpy.data.metaballs.new('drift%d' % seed)
    mb.resolution = mb.render_resolution = res
    mb.threshold = 0.5
    for p, r in places:
        e = mb.elements.new()
        e.co, e.radius = p, r * 1.75
    o = bpy.data.objects.new('drift%d' % seed, mb)
    mb.materials.append(mat)
    bpy.context.scene.collection.objects.link(o)
    return o


def spire(p, r, h, mat, tilt=0.0, lean=0.0, sides=6, shoulder=0.66, twist=0.0, flare=1.06, bevel=0.012):
    """A pointed crystal prism standing on p."""
    bm = bmesh.new()
    a = [bm.verts.new((math.cos(TAU * i / sides + twist) * r, math.sin(TAU * i / sides + twist) * r, 0))
         for i in range(sides)]
    b = [bm.verts.new((v.co.x * flare, v.co.y * flare, h * shoulder)) for v in a]
    tip = bm.verts.new((r * 0.12, 0, h))
    for i in range(sides):
        j = (i + 1) % sides
        bm.faces.new((a[i], a[j], b[j], b[i]))
        bm.faces.new((b[i], b[j], tip))
    bm.faces.new(a[::-1])
    o = add(bm, mat, p, bevel=bevel, seg=2, angle=10)
    o.rotation_euler = (lean, tilt, 0)
    return o


# ---------------------------------------------------------------- stuff


def nodes_of(m):
    return m.node_tree.nodes, m.node_tree.links, m.node_tree.nodes['Principled BSDF']


def ramp(n, stops, smooth=True):
    r = n.new('ShaderNodeValToRGB')
    if not smooth:
        r.color_ramp.interpolation = 'CONSTANT'
    el = r.color_ramp.elements
    el[0].position, el[0].color = stops[0][0], rig.linear(stops[0][1])
    el[1].position, el[1].color = stops[-1][0], rig.linear(stops[-1][1])
    for pos, col in stops[1:-1]:
        el.new(pos).color = rig.linear(col)
    return r


def cut(name, face, edge, dark, rough=0.12, coat=0.8, metal=0.0, glow=0.0, mottle=0.35, scale=2.0, top=None,
        bump=0.0, worn=0.0, aurora=0.0):
    """A solid with depth: `face` where it looks at you, `edge` at its rim, clouded with `dark`.
    `top` is a colour that settles on faces turned up, as frost or dust does; worn lights the cut edges."""
    m = rig.material(name, face, metal=metal, rough=rough, coat=coat)
    n, l, p = nodes_of(m)
    look = n.new('ShaderNodeLayerWeight')
    look.inputs['Blend'].default_value = 0.32
    rim = ramp(n, [(0.0, face), (0.55, face), (1.0, edge)])
    l.new(look.outputs['Facing'], rim.inputs['Fac'])
    geo = n.new('ShaderNodeNewGeometry')
    blot = n.new('ShaderNodeTexNoise')
    blot.inputs['Scale'].default_value = scale
    blot.inputs['Detail'].default_value = 4.0
    l.new(geo.outputs['Position'], blot.inputs['Vector'])
    span = n.new('ShaderNodeMapRange')
    span.inputs['From Min'].default_value, span.inputs['From Max'].default_value = 0.42, 0.66
    span.inputs['To Max'].default_value = mottle
    l.new(blot.outputs['Fac'], span.inputs['Value'])
    mix = n.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    l.new(span.outputs['Result'], mix.inputs['Factor'])
    l.new(rim.outputs['Color'], mix.inputs[6])
    mix.inputs[7].default_value = rig.linear(dark)
    out = mix.outputs[2]
    if top:
        split = n.new('ShaderNodeSeparateXYZ')
        l.new(geo.outputs['Normal'], split.inputs[0])
        up = n.new('ShaderNodeMapRange')
        up.inputs['From Min'].default_value, up.inputs['From Max'].default_value = 0.35, 0.95
        up.inputs['To Max'].default_value = 0.85
        l.new(split.outputs['Z'], up.inputs['Value'])
        dust = n.new('ShaderNodeMix')
        dust.data_type = 'RGBA'
        l.new(up.outputs['Result'], dust.inputs['Factor'])
        l.new(out, dust.inputs[6])
        dust.inputs[7].default_value = rig.linear(top)
        out = dust.outputs[2]
    if worn:
        # where the normal turns within a short way there is an edge
        soft = n.new('ShaderNodeBevel')
        soft.samples = 4
        soft.inputs['Radius'].default_value = 0.035
        dot = n.new('ShaderNodeVectorMath')
        dot.operation = 'DOT_PRODUCT'
        l.new(soft.outputs['Normal'], dot.inputs[0])
        l.new(geo.outputs['True Normal'], dot.inputs[1])
        line = n.new('ShaderNodeMapRange')
        line.inputs['From Min'].default_value, line.inputs['From Max'].default_value = 0.995, 0.93
        line.inputs['To Max'].default_value = worn
        l.new(dot.outputs['Value'], line.inputs['Value'])
        lit = n.new('ShaderNodeMix')
        lit.data_type = 'RGBA'
        l.new(line.outputs['Result'], lit.inputs['Factor'])
        l.new(out, lit.inputs[6])
        lit.inputs[7].default_value = rig.linear(edge)
        out = lit.outputs[2]
    l.new(out, p.inputs['Base Color'])
    if aurora:
        # northern lights caught in the ice: slow green curtains
        wave = n.new('ShaderNodeTexWave')
        wave.wave_type, wave.bands_direction = 'BANDS', 'X'
        wave.inputs['Scale'].default_value = 0.55
        wave.inputs['Distortion'].default_value = 5.0
        wave.inputs['Detail'].default_value = 1.0
        wave.inputs['Detail Scale'].default_value = 0.8
        l.new(geo.outputs['Position'], wave.inputs['Vector'])
        band = ramp(n, [(0.0, '#000000'), (0.62, '#000000'), (0.78, '#27F0B0'), (0.9, '#7DFFD8'), (1.0, '#C8FFB4')])
        l.new(wave.outputs['Fac'], band.inputs['Fac'])
        l.new(band.outputs['Color'], p.inputs['Emission Color'])
        p.inputs['Emission Strength'].default_value = aurora
    elif glow:
        l.new(out, p.inputs['Emission Color'])
        p.inputs['Emission Strength'].default_value = glow
    if bump:
        fine = n.new('ShaderNodeTexNoise')
        fine.inputs['Scale'].default_value = 9.0
        fine.inputs['Detail'].default_value = 3.0
        l.new(geo.outputs['Position'], fine.inputs['Vector'])
        b = n.new('ShaderNodeBump')
        b.inputs['Strength'].default_value, b.inputs['Distance'].default_value = bump, 0.08
        l.new(fine.outputs['Fac'], b.inputs['Height'])
        l.new(b.outputs['Normal'], p.inputs['Normal'])
    return m


def seam_glow(m, color, scale=2.2, width=0.035, strength=3.0, warp=0.25, keep=0.5, origin=None, hush=None):
    """Lets light out of a stone along the borders of an irregular net. keep = share of the net that is lit.
    origin = where the stone's object stands: the net then moves with it, so a trophy wears the same seams.
    hush = (u, v, radius): no light there, so that a face stays clear."""
    n, l, p = nodes_of(m)
    if origin is None:
        spot = n.new('ShaderNodeNewGeometry').outputs['Position']
    else:
        move = n.new('ShaderNodeVectorMath')
        move.inputs[1].default_value = origin
        l.new(n.new('ShaderNodeTexCoord').outputs['Object'], move.inputs[0])
        spot = move.outputs[0]
    wob = n.new('ShaderNodeTexNoise')
    wob.inputs['Scale'].default_value = 2.6
    l.new(spot, wob.inputs['Vector'])
    bend = n.new('ShaderNodeVectorMath')
    bend.operation = 'MULTIPLY_ADD'
    bend.inputs[1].default_value = (warp, warp, warp)
    l.new(wob.outputs['Color'], bend.inputs[0])
    l.new(spot, bend.inputs[2])
    net = n.new('ShaderNodeTexVoronoi')
    net.feature = 'DISTANCE_TO_EDGE'
    net.inputs['Scale'].default_value = scale
    l.new(bend.outputs[0], net.inputs['Vector'])
    line = n.new('ShaderNodeMapRange')
    line.inputs['From Min'].default_value, line.inputs['From Max'].default_value = width * 0.45, width
    line.inputs['To Min'].default_value, line.inputs['To Max'].default_value = 1.0, 0.0
    l.new(net.outputs['Distance'], line.inputs['Value'])
    patch = n.new('ShaderNodeTexNoise')
    patch.inputs['Scale'].default_value = 1.5
    l.new(spot, patch.inputs['Vector'])
    some = n.new('ShaderNodeMapRange')
    some.inputs['From Min'].default_value = 0.62 - 0.3 * keep
    some.inputs['From Max'].default_value = 0.7 - 0.3 * keep
    l.new(patch.outputs['Fac'], some.inputs['Value'])
    k = n.new('ShaderNodeMath')
    k.operation = 'MULTIPLY'
    l.new(line.outputs['Result'], k.inputs[0])
    l.new(some.outputs['Result'], k.inputs[1])
    s = n.new('ShaderNodeMath')
    s.operation = 'MULTIPLY'
    s.inputs[1].default_value = strength
    l.new(k.outputs[0], s.inputs[0])
    out = s.outputs[0]
    if hush:
        flat = n.new('ShaderNodeCombineXYZ')  # the picture plane, whatever the depth
        for axis, name in ((T.RIGHT, 'X'), (T.UP, 'Y')):
            dot = n.new('ShaderNodeVectorMath')
            dot.operation = 'DOT_PRODUCT'
            dot.inputs[1].default_value = axis
            l.new(spot, dot.inputs[0])
            l.new(dot.outputs['Value'], flat.inputs[name])
        far = n.new('ShaderNodeVectorMath')
        far.operation = 'DISTANCE'
        far.inputs[1].default_value = ((hush[0] - 0.5) * T.V, (0.5 - hush[1]) * T.V, 0)
        l.new(flat.outputs[0], far.inputs[0])
        lit = n.new('ShaderNodeMapRange')
        lit.inputs['From Min'].default_value, lit.inputs['From Max'].default_value = hush[2] * T.V, hush[2] * T.V * 1.15
        l.new(far.outputs['Value'], lit.inputs['Value'])
        calm = n.new('ShaderNodeMath')
        calm.operation = 'MULTIPLY'
        l.new(out, calm.inputs[0])
        l.new(lit.outputs['Result'], calm.inputs[1])
        out = calm.outputs[0]
    p.inputs['Emission Color'].default_value = rig.linear(color)
    l.new(out, p.inputs['Emission Strength'])
    return m


def lamp(p, color, energy, size=0.25):
    light = bpy.data.lights.new('p', 'POINT')
    light.energy, light.color, light.shadow_soft_size = energy, color, size
    o = bpy.data.objects.new('p', light)
    o.location = p
    bpy.context.scene.collection.objects.link(o)


# ---------------------------------------------------------------- broken open


def split(seed, top, foot, width, n=6, u=0.5, lean=0.0):
    """The outline of a shell burst open from top to foot: two torn edges, widest in the middle."""
    rnd = random.Random(seed)
    out = {}
    for s in (1, -1):
        edge = []
        for i in range(1, n):
            t = (i + rnd.uniform(-0.16, 0.16)) / n
            half = width / 2 * math.sin(math.pi * min(1.0, t * 0.94 + 0.08)) ** 0.6
            tooth = (0.2 if i % 2 == (s > 0) else -0.13) * rnd.uniform(0.7, 1.2)
            edge.append((u + s * half * (1 + tooth) + lean * (t - 0.5), top + (foot - top) * t))
        out[s] = edge
    ends = [(u - lean * 0.5, top)], [(u + lean * 0.5 + 0.01, foot)]
    return ends[0] + out[1] + ends[1] + out[-1][::-1]


def torn_lip(edge, center, depths, mat, seed, lift=0.1, reach=(0.02, 0.05), closed=True):
    """The shell bent outwards round a hole: one thick piece along every side of it, no two alike."""
    rnd = random.Random(seed)
    n = len(edge)
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        pts, up = [], lift * rnd.uniform(0.5, 1.5)
        for (u, v), d, end in ((edge[i], depths[i], 0.06), (edge[j], depths[j], -0.06)):
            u, v = u + (edge[j][0] - edge[i][0]) * end, v + (edge[j][1] - edge[i][1]) * end
            r = math.hypot(u - center[0], v - center[1])
            du, dv = (u - center[0]) / r, (v - center[1]) / r
            k, h = rnd.uniform(*reach), up * rnd.uniform(0.75, 1.25)
            pts += [T.P(u, v, d + h), T.P(u - du * 0.014, v - dv * 0.014, d - 0.12), T.P(u + du * k, v + dv * k, d + h * 0.45),
                    T.P(u + du * k * 1.15, v + dv * k * 1.15, d - 0.1)]
        hull(pts, mat, bevel=0.013)


def geode(objs, outline, colors, crystal, seed, back=-0.1, deep=0.42, heart=0.19, center=None, default=0.6, gem=None, torn=None):
    """Open the shell: a banded agate lip, a hollow lined with crystals and the heart in the middle of it.
    colors = the bands from the shell inwards. torn = the stuff of the shell, for a ragged lip of thick pieces."""
    rnd = random.Random(seed)
    cu = center or (sum(p[0] for p in outline) / len(outline), sum(p[1] for p in outline) / len(outline))
    n = len(outline)
    lip = [T.depth(u, v, default=default) for u, v in outline]
    middle = sorted(lip)[n // 2]
    lip = [min(middle + 0.3, max(middle - 0.3, d)) for d in lip]
    T.rift(objs, outline, back, rig.material('hollow', colors[-1], rough=0.4))
    steps = [(1.07, 0.02), (1.0, 0.035), (0.93, 0.0), (0.86, -0.07), (0.79, -0.16), (0.7, -0.28), (0.5, -deep), (0.02, -deep - 0.06)]
    bands = [colors[0]] + list(colors) + [colors[-1]] * 9
    wild = 0.0
    if torn:
        torn_lip(outline, cu, lip, torn, seed + 7, lift=0.16, reach=(0.028, 0.058))
        steps = [(1.0, 0.0), (0.9, -0.06), (0.76, -0.2), (0.66, -0.3), (0.5, -deep), (0.02, -deep - 0.06)]
        bands, wild = list(colors) + [colors[-1]] * 9, 0.05
    bm = bmesh.new()
    rings = []
    for k, lift in steps:
        ring_ = []
        for i, (u, v) in enumerate(outline):
            q = k + (rnd.uniform(-wild, wild) if 0.7 < k < 1 else 0.0)  # bands that swell and thin
            ring_.append(bm.verts.new(T.P(cu[0] + (u - cu[0]) * q, cu[1] + (v - cu[1]) * q,
                                          lip[i] * min(1.0, 0.2 + q) + middle * (1 - min(1.0, 0.2 + q)) + lift)))
        rings.append(ring_)
    mats = [T.paint(c, 0.22, 0.8) for c in bands[:len(steps) - 1]]
    for k in range(len(steps) - 1):
        for i in range(n):
            j = (i + 1) % n
            f = bm.faces.new((rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]))
            f.material_index = k
    o = add(bm, None, smooth=False)
    for m in mats:
        o.data.materials.append(m)
    # the lining: points of crystal leaning in from every side
    for ring_, count, size in ((0.8, 26, 0.75), (0.64, 20, 1.0), (0.44, 14, 1.15)):
        for i in range(count):
            t = (i + rnd.uniform(-0.3, 0.3)) / count * n
            a, b, f = outline[int(t) % n], outline[(int(t) + 1) % n], t % 1
            u, v = a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f
            u, v = cu[0] + (u - cu[0]) * ring_, cu[1] + (v - cu[1]) * ring_
            inward = T.P(cu[0], cu[1], 0) - T.P(u, v, 0)
            d = middle - 0.3 - (0.8 - ring_) * 0.35
            tone = rnd.random()
            col = T.tint(crystal, (-0.3 if tone < 0.45 else (-0.5 if tone < 0.8 else -0.05)) - (0.22 if torn else 0.0))
            T.crystal(T.P(u, v, d), inward.normalized() * 0.75 + T.TOWARD, 0.05 * size * rnd.uniform(0.8, 1.25),
                      0.22 * size * rnd.uniform(0.75, 1.3), T.gem(col, 0.16), spin=rnd.uniform(0, 1))
    T.heart(cu[0], cu[1] + 0.008, heart, gem or crystal, d=middle + 0.02, strength=0.4)
    # a tight halo: the wide one washes the cut of the gem out
    T._glows[-1] = (cu[0], cu[1], heart * 1.15, gem or crystal, 0.42)
    T._keep.append((cu[0], cu[1], heart * 0.7))


def fracture(x, y, color, n=5, length=0.12, wide=0.019, lit=1.15):
    """Glowing splits that run out of the weak spot at (x, y): straight legs, sharp turns, thin all the way and gone
    at the tip. One that would be cut short by the face or by the end of the stone is tried elsewhere, never drawn."""
    rnd = random.Random(int(x * 997) + int(y * 991) * 31)
    start = rnd.uniform(0, TAU)
    laid = []

    def trace(u, v, a, left, size, legs):
        """The points of one split and where it may fork, or nothing if it is shorter than `legs`."""
        uv, bend, k, fork = [(u, v)], rnd.choice((-1, 1)), 0, None
        while left > 0:
            leg, turn = rnd.uniform(0.017, 0.036) * size, bend * rnd.uniform(0.2, 0.7)
            for _ in range(3):  # short steps, so a split follows the surface under it
                u, v = u + math.cos(a + turn) * leg / 3, v + math.sin(a + turn) * leg / 3
                uv.append((u, v))
            if any(math.hypot(u - ku, v - kv) < kr for ku, kv, kr in T._keep if math.hypot(ku - x, kv - y) > 0.01):
                uv = uv[:-3]
                break
            bend, left, k = -bend, left - leg, k + 1
            if k == 2:
                fork = (u, v, a - bend * 0.95, left)
        pts = T.drape(uv, 0.004)
        return (pts, uv, fork) if len(pts) > legs * 3 else None

    used = []
    for i in range(n):
        for go in range(9):
            a = start + TAU * i / n + rnd.uniform(-0.2, 0.2) + (go + 1) // 2 * (0.3 if go % 2 else -0.3)
            if any(abs((a - b + math.pi) % TAU - math.pi) < 0.55 for b in used):
                continue
            run = trace(x + math.cos(a) * 0.067, y + math.sin(a) * 0.067, a, length * rnd.uniform(0.85, 1.25), 1.0, 3)
            if run:
                used.append(a)
                run[0].insert(0, run[0][0] - (T.RIGHT * math.cos(a) - T.UP * math.sin(a)) * 0.012 * T.V)  # it comes out from under the mount
                laid.append((run[0], run[1], 1.0))
                if run[2] and rnd.random() < 0.7:
                    u, v, b, left = run[2]
                    if len(run[0]) > 6:
                        twig = trace(u, v, b, max(0.05, left), 0.72, 3)
                        if twig:
                            laid.append((twig[0], twig[1], 0.62))
                break
    core = T.glow(T.tint(color, 0.38), lit * 1.25)
    skin = T.glow(color, lit)
    for pts, uv, w in laid:
        k = len(pts) - 1
        taper = [w * ((1 - i / k) ** 0.7 * 0.8 + 0.2) for i in range(k + 1)]
        T.tube([p - T.TOWARD * 0.006 for p in pts], wide * 1.45, T.line_mat(), taper)
        T.tube([p + T.TOWARD * 0.008 for p in pts], wide, skin, taper)
        T.tube([p + T.TOWARD * 0.021 for p in pts], wide * 0.4, core, taper)
        T._keep.extend((u, v, 0.012) for u, v in uv[2::2])  # splits do not cross
        if lit > 1:
            T._glows.extend((u, v, 0.028, color, 0.4) for u, v in uv[1::3])


def spare(*places):
    """No split runs over these places of the picture: (u, v, radius)."""
    T._keep.extend(places)


def rubble(mat, seed, places):
    """Pieces of shell lying about: (u, v, depth, size)."""
    for i, (u, v, y, r) in enumerate(places):
        block(seed + i, (u, v, y), (r, r * 0.8, r * 0.72), mat, n=16, jitter=0.2, bevel=0.012, turn=i * 1.3)


def spots(tier, color, state, skip=(), lift=0.045, split_color=None):
    """All seven weak spots, then in the hurt picture the cracks that run out of them."""
    places = T.anchors(tier)
    # lift: the floor of a mount has to clear the bulge of the stone it sits on
    for i, (u, v) in enumerate(places):
        if i not in skip:
            T.socket(u, v, color[i] if isinstance(color, dict) else color, state, lift=lift)
    if state != 'idle':
        for i, (u, v) in enumerate(places):
            if i not in skip:
                fracture(u, v, split_color or (color[i] if isinstance(color, dict) else color), n=5 if state == 'hurt' else 3,
                         length=0.125 if state == 'hurt' else 0.095, lit=1.15 if state == 'hurt' else 0.75)


# ---------------------------------------------------------------- 5: The Glacier King

CYAN = '#22DCFF'


def frost_stuff():
    return dict(
        ice=cut('ice', '#2F92F2', '#C9F6FF', '#1450C8', rough=0.1, coat=1.0, glow=0.05, mottle=0.55, top='#D6F4FF', worn=0.75),
        deep=cut('deepice', '#1D5FD0', '#7FD6FF', '#113A98', rough=0.12, coat=1.0, mottle=0.45, worn=0.6, aurora=0.5),
        pale=cut('pale', '#8FDCFF', '#F4FFFF', '#4AAEF2', rough=0.12, coat=0.9, glow=0.05, mottle=0.4, worn=0.7),
        rime=cut('rime', '#CFEBFF', '#FFFFFF', '#8AC6F6', rough=0.25, coat=0.6, glow=0.02, mottle=0.5, worn=0.8),
        snow=cut('snow', '#F1F9FF', '#FFFFFF', '#CFE6FA', rough=0.65, coat=0.0, glow=0.04, mottle=0.3, bump=0.25),
        gold=T.keep_mat('king', lambda: rig.material('king', '#FFC53A', metal=0.9, rough=0.2, coat=0.5, emit='#FFA91E', emit_strength=0.14)),
        wool=cut('wool', '#24408F', '#8FB4FF', '#152660', rough=0.6, coat=0.15, mottle=0.4, bump=0.5))


def beard(m, state):
    """A folded fan of frost. Each lobe is a ridge that ends in a point; the three great ones carry weak spots."""
    lobes = [(0.225, 0.045, 0.52, 0.62, 0.76, 0), (0.29, 0.08, 0.54, 0.72, 0.895, 1), (0.395, 0.062, 0.57, 0.7, 0.87, 0),
             (0.5, 0.084, 0.585, 0.765, 0.955, 1), (0.605, 0.062, 0.57, 0.7, 0.87, 0), (0.71, 0.08, 0.54, 0.72, 0.895, 1),
             (0.775, 0.045, 0.52, 0.62, 0.76, 0)]
    for i, (u, w, top, mid, tip, big) in enumerate(lobes):
        if state == 'broken' and i in (2, 3, 4):
            continue
        y = -0.72 - 0.16 * (1 - ((u - 0.5) / 0.32) ** 2) - (0.07 if big else 0.0)
        r = 0.13 if big else 0.08
        bm = bmesh.new()
        ridge = [at(u, top, y - 0.02), at(u, mid - 0.035, y - r), at(u, mid + 0.035, y - r), at(u, tip, y - 0.01)]
        left = [at(u - w * 0.8, top + 0.01, y + 0.06), at(u - w * 1.05, mid - 0.05, y + 0.03), at(u - w * 0.9, mid + 0.045, y + 0.03)]
        right = [at(u + w * 0.8, top + 0.01, y + 0.06), at(u + w * 1.05, mid - 0.05, y + 0.03), at(u + w * 0.9, mid + 0.045, y + 0.03)]
        rv, lv, gv = ([bm.verts.new(p) for p in q] for q in (ridge, left, right))
        back = bm.verts.new(at(u, mid, y + 0.3))
        for side, flip in ((lv, 1), (gv, -1)):
            for q in ((rv[0], side[0], side[1], rv[1]), (rv[1], side[1], side[2], rv[2]), (rv[2], side[2], rv[3])):
                bm.faces.new(q[::flip])
            bm.faces.new((side[0], side[1], back)[::-flip])
            bm.faces.new((side[1], side[2], back)[::-flip])
            bm.faces.new((side[2], rv[3], back)[::-flip])
        bm.faces.new((lv[0], rv[0], back))
        bm.faces.new((rv[0], gv[0], back))
        add(bm, m['rime'] if big else m['pale'], bevel=0.014, seg=3, angle=8)


def frost_face(m, mood):
    for s in (-1, 1):
        u = lambda k: 0.5 + s * k  # noqa: E731
        swoosh([at(0.5, 0.572, -1.1), at(u(0.065), 0.578, -1.1), at(u(0.15), 0.568, -1.02), at(u(0.235), 0.505, -0.86)],
               [0.07, 0.1, 0.078, 0.012], m['rime'])
        T.eye(u(0.09), 0.492, 0.041, '#1C8CFF', mood, m['ice'], side=s, lidded=0.42, slant=0.32, d=near(-0.7, 0.49))
        droop = {'calm': 0.0, 'hurt': 0.012, 'dazed': -0.003}[mood]
        turn = {'calm': 1.0, 'hurt': 1.2, 'dazed': -0.9}[mood]
        b = [at(u(0.03), 0.442 + 0.016 * turn + droop, -0.98), at(u(0.095), 0.436 + droop, -0.98),
             at(u(0.172), 0.436 - 0.018 * turn + droop, -0.88)]
        drift(540 + s, [(p, r) for p, r in
                        ((b[0], 0.055), (b[0].lerp(b[1], 0.5), 0.072), (b[1], 0.08), (b[1].lerp(b[2], 0.55), 0.072),
                         (b[2], 0.05))], m['snow'], res=0.03)
    orb(at(0.5, 0.537, -0.96), 0.105, m['pale'], (1.15, 0.9, 0.85))
    w, v = {'calm': (0.1, 0.628), 'hurt': (0.115, 0.645), 'dazed': (0.118, 0.619)}[mood]
    spare(*((0.5 + k, 0.57 - abs(k) * 0.12, 0.036) for k in (-0.17, -0.1, -0.04, 0.04, 0.1, 0.17)),
          *((0.5 + k, 0.436 + droop, 0.036) for k in (-0.15, -0.1, -0.05, 0.05, 0.1, 0.15)))
    T.mouth(0.5, v, w, mood, teeth=0, inside='#123A7A', tongue='#FF7A7A', lip=0.01, d=near(-1.0, v))


def crown(m, c, broken=False, high=0.86):
    """A gold band with a wall of icicles standing in it."""
    for i in range(11):
        a = math.pi * (0.03 + 0.94 * i / 10)
        x = math.cos(a)
        tall = (1.12, 0.7, 0.96, 0.66, 0.84, 0.6)[abs(i - 5)]
        if broken and i in (3, 6, 9):
            tall *= 0.45
        spire(c + Vector((x * 0.62, 0.05 - math.sin(a) * 0.5, 0.02)), 0.135 if i % 2 else 0.1,
              high * tall, m['pale'] if i % 2 else m['ice'], tilt=x * 0.42, lean=-0.05, twist=i)
    bm = bmesh.new()
    n = 72
    rings = []
    for z, r in ((-0.125, 0.67), (0.125, 0.7), (0.125, 0.6), (-0.125, 0.6)):
        rings.append([bm.verts.new((math.cos(TAU * i / n) * r, math.sin(TAU * i / n) * r * 0.9, z)) for i in range(n)])
    for k in range(4):
        for i in range(n):
            bm.faces.new((rings[k][i], rings[k][(i + 1) % n], rings[(k + 1) % 4][(i + 1) % n], rings[(k + 1) % 4][i]))
    add(bm, m['gold'], c, bevel=0.03, angle=40)
    for z in (-0.125, 0.125):
        hoop_flat(c + Vector((0, 0, z)), 0.69 if z > 0 else 0.675, 0.62 if z > 0 else 0.605, 0.028, m['gold'])


def hoop_flat(p, rx, ry, t, mat):
    """A lying ring."""
    return swoosh_ring([p + Vector((math.cos(TAU * i / 72) * rx, math.sin(TAU * i / 72) * ry, 0)) for i in range(72)], t, mat)


def swoosh_ring(points, t, mat):
    return T.tube(points, t, mat, cyclic=True)


def frost(state):
    m = frost_stuff()
    mood = MOOD[state]
    # the seated bulk
    bulk = block(501, (0.5, 0.68, 0.15), (1.0, 0.76, 0.84), m['deep'], n=64, square=0.86, bevel=0.035)
    for s in (-1, 1):
        block(510 + s, (0.5 + s * 0.19, 0.905, -0.4), (0.36, 0.42, 0.2), m['ice'], n=30, square=0.8)
    # head sunk between the shoulders
    block(502, (0.5, 0.48, -0.2), (0.62, 0.56, 0.5), m['ice'], n=52, square=0.84, bevel=0.03)
    for s in (-1, 1):
        u = lambda k: 0.5 + s * k  # noqa: E731
        limb(520, (u(0.34), 0.5, -0.05), (u(0.41), 0.64, -0.1), 0.26, 0.22, m['deep'])
        limb(522, (u(0.415), 0.64, -0.12), (u(0.365), 0.755, -0.4), 0.2, 0.18, m['ice'])
        block(524, (u(0.31), 0.43, -0.12), (0.44, 0.48, 0.39), m['ice'], n=40, square=0.86, bevel=0.035)
        cuff = at(u(0.362), 0.755, -0.5)
        drift(526 + s, [(cuff + Vector((s * dx, dy, dz)), 0.12) for dx, dy, dz in
                        ((-0.15, -0.02, -0.03), (-0.05, -0.12, -0.01), (0.07, -0.1, 0.02), (0.16, 0.0, 0.05), (0.02, 0.0, 0.03))],
              m['snow'])
        mitten = block(528, (u(0.356), 0.828, -0.58), (0.225, 0.2, 0.2), m['wool'], n=60, jitter=0.02, square=0.7, bevel=0.0)
        mitten.modifiers.new('r', 'SUBSURF').levels = 2
        mitten.modifiers['r'].render_levels = 2
        for f in mitten.data.polygons:
            f.use_smooth = True
        orb(at(u(0.3), 0.8, -0.74), 0.092, m['wool'], (1.5, 1.0, 0.85), turn=-s * 0.75)
        for k in (0.0, 0.045):  # the folds between the fingers
            x = u(0.343 + k)
            T.rope([T.P(x, 0.835, T.depth(x, 0.835) - 0.004), T.P(x + s * 0.003, 0.856, T.depth(x, 0.856) - 0.004),
                    T.P(x + s * 0.004, 0.874, T.depth(x, 0.874) - 0.004)], 0.013, T.paint('#0D1740', 0.7, 0.0))
        # snow on the shoulders
        top = at(u(0.32), 0.312, -0.1)
        drift(530 + s, [(top + Vector((s * dx, dy, dz)), r) for dx, dy, dz, r in
                        ((-0.24, 0, -0.03, 0.15), (-0.08, -0.05, 0.04, 0.2), (0.1, -0.06, 0.02, 0.2), (0.25, -0.02, -0.08, 0.16),
                         (0.34, -0.05, -0.2, 0.11), (0.02, -0.26, -0.04, 0.13), (0.2, -0.26, -0.1, 0.11),
                         (-0.14, -0.2, -0.06, 0.11))], m['snow'])
        for k, h in ((0.4, 0.2), (0.44, 0.3), (0.235, 0.17), (0.36, 0.13)):
            spire(at(u(k), 0.375 + (0.02 if k > 0.38 else -0.012), -0.52 + (0.18 if k > 0.38 else 0)), 0.035, h, m['pale'], tilt=math.pi)
    crown(m, at(0.5, 0.372, -0.2), broken=state == 'broken')
    if state == 'broken':
        # between the mouth and the feet, and inside the two beard points that are left
        hole = [(0.47, 0.674), (0.525, 0.688), (0.568, 0.673), (0.598, 0.713), (0.638, 0.724), (0.617, 0.768), (0.645, 0.803),
                (0.602, 0.83), (0.578, 0.872), (0.54, 0.874), (0.51, 0.894), (0.482, 0.876), (0.438, 0.876), (0.42, 0.838),
                (0.372, 0.826), (0.386, 0.785), (0.356, 0.75), (0.4, 0.726), (0.412, 0.688)]
        geode([bulk], hole, ['#BDEBFF', '#123F9A', '#041640'], CYAN, 56, center=(0.5, 0.785), heart=0.2, torn=m['pale'])
    beard(m, state)
    frost_face(m, mood)
    spots(5, CYAN, state, skip=(3,) if state == 'broken' else ())
    if state != 'idle':
        T.chips(m['ice'], 57, 9 if state == 'hurt' else 7)
    if state == 'broken':
        T.dizzy(0.5, 0.12, 0.5)
        rubble(m['rime'], 58, ((0.405, 0.935, -0.95, 0.11), (0.35, 0.955, -1.0, 0.065), (0.615, 0.94, -0.95, 0.095), (0.665, 0.957, -1.0, 0.055)))


def frost_head():
    m = frost_stuff()
    block(502, (0.5, 0.48, -0.2), (0.62, 0.56, 0.5), m['ice'], n=52, square=0.84, bevel=0.03)
    crown(m, at(0.5, 0.372, -0.2), high=0.66)
    drift(545, [(at(0.5 + x, 0.93, -0.35 + abs(x)), r) for x, r in ((-0.26, 0.16), (-0.14, 0.24), (0, 0.28), (0.14, 0.24), (0.26, 0.16))],
          m['snow'])
    block(546, (0.5, 0.78, -0.25), (0.5, 0.4, 0.5), m['deep'], n=40, square=0.8)
    beard(m, 'idle')
    frost_face(m, 'calm')


# ---------------------------------------------------------------- 6: The Rift Furnace

LAVA = '#FF7A12'


def fire(name, k, cold=False):
    """Slow lava: a dark skin that thins to orange and yellow."""
    m = rig.material(name, '#1A0705', rough=0.35, coat=0.3)
    n, l, p = nodes_of(m)
    geo = n.new('ShaderNodeNewGeometry')
    flow = n.new('ShaderNodeTexNoise')
    flow.inputs['Scale'].default_value = 3.4
    flow.inputs['Detail'].default_value = 5.0
    flow.inputs['Distortion'].default_value = 1.2
    l.new(geo.outputs['Position'], flow.inputs['Vector'])
    stops = [(0.3, '#4A0A02'), (0.42, '#D93A04'), (0.55, '#FF6E0C'), (0.7, '#FFC23A')]
    if cold:
        stops = [(0.3, '#1C0604'), (0.45, '#5E1204'), (0.6, '#A8300A'), (0.75, '#E0661A')]
    r = ramp(n, stops)
    l.new(flow.outputs['Fac'], r.inputs['Fac'])
    l.new(r.outputs['Color'], p.inputs['Base Color'])
    l.new(r.outputs['Color'], p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = k
    return m


def magma_stuff(state):
    cold = state == 'broken'
    glass = dict(rough=0.2, coat=0.45, mottle=0.5, worn=0.5)
    return dict(
        plate=cut('obsidian', '#1D1F29', '#FF9A55', '#08090D', **glass),
        vein=seam_glow(cut('veined', '#1D1F29', '#FF9A55', '#08090D', **glass),
                       '#FF5A08', scale=1.7, width=0.034, strength=0.6 if cold else 3.6, keep=0.6),
        # the head has fewer seams, so they do not fight the eyes
        brow=seam_glow(cut('head', '#1D1F29', '#FF9A55', '#08090D', **glass),
                       '#FF5A08', scale=1.25, width=0.026, strength=0.5 if cold else 3.0, keep=0.75),
        slate=cut('slate', '#594D50', '#FFC08A', '#2C2427', rough=0.24, coat=0.5, mottle=0.45, worn=0.6),
        lava=fire('lava', 0.4 if cold else 1.5, cold),
        slot=rig.material('slot', '#FF5A0A', rough=0.4, emit='#D8400A' if cold else '#FF5A06', emit_strength=0.6 if cold else 1.9),
        hot=T.glow('#E8701A' if cold else '#FFB52E', 0.8 if cold else 2.4),
        iron=rig.material('iron', '#6A6470', metal=0.8, rough=0.32, coat=0.4),
        smoke=cut('smoke', '#D9D0CC', '#FFFFFF', '#A39894', rough=0.9, coat=0.0, mottle=0.4, glow=0.06))


def grille(m, u, v, w, h, curl, d, gaps=(), turn=0.0, bent=()):
    """A furnace mouth: an iron frame, fire behind it and bars that read as clenched teeth.
    curl bends it: positive is a frown, negative a smile. bent = how far each bar leans, in radians."""
    def edge(grow):
        n = 14
        ww, hh = w * T.V / 2 + grow, h * T.V / 2 + grow
        xs = [(-1 + 2 * i / n) for i in range(n + 1)]
        top = [(x * ww, hh * math.sqrt(max(0.0, 1 - abs(x) ** 5)) - curl * T.V * x * x) for x in xs]
        low = [(x * ww, -hh * math.sqrt(max(0.0, 1 - abs(x) ** 5)) - curl * T.V * x * x) for x in reversed(xs)]
        return top + low[1:-1]
    spare(*((u + x * w, v + curl * x * x * 4, 0.024 + h / 2) for x in (-0.5, -0.38, -0.25, -0.12, 0.0, 0.12, 0.25, 0.38, 0.5)))
    T.plate(edge(0.045), u, v, d, 0.16, m['iron'], bevel=0.03, turn=turn)
    T.plate(edge(0.0), u, v, d + 0.075, 0.03, m['slot'], bevel=0, turn=turn)
    T.plate(edge(-0.028), u, v, d + 0.085, 0.03, m['hot'], bevel=0, turn=turn)
    for i in range(6):
        if i in gaps:
            continue
        x = -0.78 + 1.56 * i / 5
        z = -curl * T.V * x * x
        a = turn
        cx, cz = x * w * T.V / 2, z
        rx, rz = cx * math.cos(a) - cz * math.sin(a), cx * math.sin(a) + cz * math.cos(a)
        T.plate([(-0.026, -h * T.V / 2 - 0.02), (0.026, -h * T.V / 2 - 0.02), (0.026, h * T.V / 2 + 0.02), (-0.026, h * T.V / 2 + 0.02)],
                u + rx / T.V, v - rz / T.V, d + 0.12, 0.05, m['iron'], bevel=0.015, turn=turn + (bent[i] if bent else 0.0))


def magma_head(m, state):
    mood = MOOD[state]
    block(601, (0.5, 0.3, -0.1), (0.62, 0.52, 0.53), m['brow'], n=44, square=0.72, bevel=0.035)
    limb(603, (0.36, 0.445, -0.32), (0.64, 0.445, -0.32), 0.21, 0.21, m['slate'], flat=1.1)  # the jaw
    for s in (-1, 1):  # cheek guards
        block(605, (0.5 + s * 0.2, 0.37, -0.15), (0.13, 0.36, 0.3), m['slate'], n=24, square=0.8)
    # an obsidian crest and the chimney
    for i, (u, v, h, t) in enumerate(((0.47, 0.145, 0.3, -0.08), (0.545, 0.14, 0.4, 0.12), (0.61, 0.165, 0.46, 0.4), (0.665, 0.215, 0.34, 0.75))):
        p = at(u, v, 0.02)
        spire(p, 0.105, h, m['plate'], tilt=t, twist=i)
        q = p + Vector((math.sin(t), 0, math.cos(t))) * h * 0.52 + Vector((0, -0.03, 0))
        spire(q, 0.062, h * 0.5, T.gem(LAVA, 0.25 if state == 'broken' else 1.1), tilt=t, twist=i)
    p = at(0.362, 0.195, -0.1)
    up = Vector((math.sin(-0.2), 0, math.cos(0.2)))
    cone(p, 0.165, 0.15, 0.27, m['iron'], tilt=-0.2)
    tip = p + up * 0.27
    for q, r in ((p + up * 0.05, 0.17), (tip, 0.17)):
        T.torus(q, up, r, 0.034, T.brass())
    orb(tip, 0.14, m['hot'], (1, 1, 0.4))
    # smoke in separate puffs, each a knot of round lumps
    puffs = [(0.0, 0.12, 0.08), (-0.14, 0.18, 0.055)] if state in ('broken', 'trophy') else [(-0.05, 0.11, 0.07), (-0.2, 0.15, 0.09), (-0.4, 0.13, 0.075), (-0.55, 0.05, 0.055), (-0.63, -0.07, 0.035)]
    for i, (x, z, r) in enumerate(puffs):
        c = tip + Vector((x, 0, z))
        drift(610 + i, [(c, r)] + [(c + Vector((math.cos(k * 1.26 + i) * r * 0.75, -0.02 * k, math.sin(k * 1.26 + i) * r * 0.62)), r * 0.66)
                                   for k in range(5)], m['smoke'], res=0.03)
    # face
    for s in (-1, 1):
        T.eye(0.5 + s * 0.127, 0.295 - 0.006 * s, 0.046, '#FFA51E', mood,
              T.glow('#FF9A2E', 0.45) if mood == 'hurt' else m['slate'], side=s, lidded=0.4, slant=0.3, look=(0.0, -0.06))
        droop = {'calm': 0.0, 'hurt': -0.004, 'dazed': -0.02}[mood]
        turn = {'calm': 0.34, 'hurt': 0.4, 'dazed': -0.4}[mood]
        o = block(612, (0.5 + s * 0.132, 0.24 + droop, -0.74), (0.235, 0.19, 0.075), m['slate'], n=18, square=0.7, bevel=0.018)
        o.rotation_euler = (0, -s * turn, 0)
        spare(*((0.5 + s * k, 0.24 + droop, 0.034) for k in (0.08, 0.13, 0.18)))
    d = T.depth(0.5, 0.443, 0.05) - 0.02
    if mood == 'calm':
        grille(m, 0.5, 0.441, 0.31, 0.04, 0.012, d)
    elif mood == 'hurt':
        grille(m, 0.5, 0.449, 0.3, 0.076, 0.02, d, gaps=(3,), bent=(0.0, -0.22, 0.2, 0.0, -0.3, 0.12))
    else:
        grille(m, 0.505, 0.45, 0.27, 0.048, -0.032, d, gaps=(1, 4), turn=0.06)


def fist(m, seed, u, v, y, r, side):
    """A great fist: a block, four fingers folded over its front and a thumb across them."""
    block(seed, (u, v, y), (r * 1.08, r * 0.95, r * 0.98), m['vein'], n=34, square=0.72, bevel=0.035)
    k = r / T.V
    for i in range(4):
        block(seed + 2 + i, (u + (i - 1.5) * k * 0.52, v + k * 0.28, y - r * 0.85), (r * 0.27, r * 0.3, r * 0.44), m['slate'], n=18,
              square=0.75, bevel=0.018)
    block(seed + 8, (u - side * k * 0.55, v + k * 0.82, y - r * 0.9), (r * 0.52, r * 0.28, r * 0.24), m['plate'], n=18, square=0.75,
          bevel=0.018, turn=side * 0.25)


def magma(state):
    m = magma_stuff(state)
    core = block(620, (0.5, 0.62, 0.02), (0.5, 0.42, 0.6), m['lava'], n=60, square=0.8)
    # legs
    for s in (-1, 1):
        u = 0.5 + s * 0.095
        limb(622, (u, 0.77, -0.05), (u - (0.012 if s < 0 else -0.012), 0.92, -0.1), 0.2, 0.22, m['lava'])
        block(624, (0.5 + s * 0.085, 0.845, -0.22), (0.27, 0.3, 0.19), m['plate'], n=28, square=0.72)
        block(626, (0.5 + s * 0.115, 0.94, -0.28), (0.36, 0.42, 0.135), m['vein'], n=28, square=0.7)
    # breast and belly plates with fire between them
    body = [core]
    if state != 'broken':
        body.append(block(630, (0.402, 0.545, -0.27), (0.33, 0.28, 0.265), m['plate'], n=30, square=0.68, turn=0.1))
        body.append(block(632, (0.608, 0.54, -0.25), (0.285, 0.28, 0.255), m['vein'], n=30, square=0.68, turn=-0.1))
        body.append(block(634, (0.592, 0.695, -0.28), (0.32, 0.28, 0.2), m['plate'], n=30, square=0.68, turn=0.06))
        body.append(block(636, (0.385, 0.7, -0.24), (0.27, 0.26, 0.19), m['vein'], n=30, square=0.68, turn=-0.12))
    else:
        for i, (u, v, sx, sz, t) in enumerate(((0.335, 0.55, 0.16, 0.27, 0.25), (0.67, 0.54, 0.16, 0.25, -0.3), (0.665, 0.7, 0.17, 0.2, 0.3),
                                               (0.335, 0.7, 0.16, 0.19, -0.2))):
            block(630 + i, (u, v, -0.3), (sx, 0.26, sz), m['plate'], n=26, square=0.7, turn=t)
    # a belt of iron with a glowing buckle
    T.tube([at(0.5 + 0.178 * math.sin(a), 0.775, -0.46 * math.cos(a) - 0.02) for a in [-1.5 + 3 * i / 24 for i in range(25)]], 0.062, m['iron'])
    for i in range(7):
        a = -1.2 + 2.4 * i / 6
        orb(at(0.5 + 0.178 * math.sin(a), 0.775, -0.46 * math.cos(a) - 0.08), 0.032, T.brass())
    # the resting arm, image left
    block(640, (0.27, 0.47, -0.05), (0.36, 0.42, 0.33), m['vein'], n=36, square=0.76)
    limb(642, (0.2, 0.53, -0.05), (0.135, 0.62, -0.1), 0.19, 0.2, m['lava'])
    block(644, (0.128, 0.605, -0.15), (0.2, 0.28, 0.23), m['plate'], n=26, square=0.76, turn=-0.3)
    block(646, (0.235, 0.69, -0.42), (0.34, 0.3, 0.27), m['plate'], n=34, square=0.72, turn=0.25)
    for i in range(4):
        block(650 + i, (0.333 + 0.004 * i, 0.655 + i * 0.03, -0.56 + 0.02 * i), (0.13, 0.15, 0.055), m['slate'], n=16, square=0.75, bevel=0.014, turn=0.2)
    # the raised arm, image right
    block(660, (0.725, 0.45, -0.05), (0.33, 0.42, 0.3), m['vein'], n=36, square=0.76)
    limb(662, (0.76, 0.5, -0.1), (0.845, 0.52, -0.15), 0.2, 0.22, m['lava'])
    block(664, (0.79, 0.525, -0.3), (0.33, 0.3, 0.24), m['plate'], n=34, square=0.72, turn=-0.1)
    limb(666, (0.852, 0.47, -0.2), (0.85, 0.32, -0.2), 0.2, 0.18, m['lava'])
    limb(668, (0.86, 0.43, -0.3), (0.858, 0.345, -0.32), 0.24, 0.22, m['plate'], flat=0.7)
    fist(m, 670, 0.838, 0.175, -0.25, 0.345, 1)
    magma_head(m, state)
    if state == 'broken':
        hole = split(65, 0.49, 0.77, 0.3)
        geode(body, hole, ['#4A3834', '#FFC27A', '#8A3A1C', '#FF9A3C', '#A82A08'], LAVA, 66, center=(0.5, 0.625), heart=0.18)
    spare(*((0.5 + k, 0.775, 0.03) for k in (-0.17, -0.12, -0.06, 0.0, 0.06, 0.12, 0.17)))  # the belt
    spots(6, LAVA, state, skip=(2, 3) if state == 'broken' else (), split_color='#FF7208')
    if state != 'idle':
        T.chips(m['slate'], 67, 9 if state == 'hurt' else 7)
    if state == 'broken':
        T.dizzy(0.52, 0.11, 0.4)
    else:
        p = at(0.5, 0.45, -1.3)
        lamp(p, (1.0, 0.42, 0.08), 9, 0.2)


def magma_bust():
    magma_head(magma_stuff('idle'), 'trophy')


# ---------------------------------------------------------------- 7: The Crowned Vault

AMBER = '#FFB81C'


def veins(m, dark='#8F8490', bright='#E0A83A'):
    """Grey veins through a stone, with a thinner run of gold among them."""
    n, l, p = nodes_of(m)
    geo = n.new('ShaderNodeNewGeometry')
    last = p.inputs['Base Color'].links[0].from_socket
    for color, scale, wide, k, off in ((dark, 1.15, 0.02, 0.55, 0.0), (bright, 0.9, 0.0085, 0.9, 5.0)):
        move = n.new('ShaderNodeVectorMath')
        move.inputs[1].default_value = (off, off * 0.7, -off)
        l.new(geo.outputs['Position'], move.inputs[0])
        run = n.new('ShaderNodeTexNoise')
        run.inputs['Scale'].default_value = scale
        run.inputs['Detail'].default_value = 5.0
        run.inputs['Distortion'].default_value = 1.6
        l.new(move.outputs[0], run.inputs['Vector'])
        gap = n.new('ShaderNodeMath')
        gap.operation = 'SUBTRACT'
        gap.inputs[1].default_value = 0.5
        l.new(run.outputs['Fac'], gap.inputs[0])
        far = n.new('ShaderNodeMath')
        far.operation = 'ABSOLUTE'
        l.new(gap.outputs[0], far.inputs[0])
        line = n.new('ShaderNodeMapRange')
        line.inputs['From Min'].default_value, line.inputs['From Max'].default_value = wide * 0.3, wide
        line.inputs['To Min'].default_value, line.inputs['To Max'].default_value = k, 0.0
        l.new(far.outputs[0], line.inputs['Value'])
        mix = n.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        l.new(line.outputs['Result'], mix.inputs['Factor'])
        l.new(last, mix.inputs[6])
        mix.inputs[7].default_value = rig.linear(color)
        last = mix.outputs[2]
    l.new(last, p.inputs['Base Color'])
    return m


def royal_stuff():
    return dict(
        marble=veins(cut('marble', '#E6DDD6', '#FFFFFF', '#C2B6B6', rough=0.16, coat=0.9, mottle=0.45, scale=2.4)),
        teal=cut('teal', '#0FA39C', '#7DF5E6', '#05696E', rough=0.1, coat=1.0, mottle=0.35, scale=1.4),
        cloth=cut('cloth', '#0B7C88', '#33C9C6', '#064650', rough=0.55, coat=0.1, mottle=0.5, scale=1.6),
        gold=T.keep_mat('king', lambda: rig.material('king', '#FFC53A', metal=0.92, rough=0.17, coat=0.5, emit='#FFA91E',
                                                     emit_strength=0.12)),
        dim=rig.gold('oldgold', '#C98A22', 0.28),
        fur=cut('fur', '#FFF8F0', '#FFFFFF', '#DCCFC8', rough=0.8, coat=0.0, glow=0.05, mottle=0.4, bump=0.5))


def coin(p, r, mat, tilt=0.0, lean=0.0):
    return cone(p, r, r, r * 0.3, mat, tilt=tilt, lean=lean, sides=28, bevel=r * 0.09)


def disc(u, v, y, r, thick, mat, bevel=0.02):
    """A round plate facing the camera; r in picture widths."""
    return T.plate(T.ngon(56, r * T.V), u, v, near(y, v), thick, mat, bevel=bevel)


def big_crown(m, plaques=True):
    """A flared gold wall with three great points in front, each carrying a round enamel plaque."""
    c, n = at(0.5, 0.292, -0.1), 120
    peaks = [(-math.pi / 2, 0.68, 0.46), (-math.pi / 2 - 1.13, 0.54, 0.46), (-math.pi / 2 + 1.13, 0.54, 0.46),
             (math.pi / 2 - 0.5, 0.56, 0.4), (math.pi / 2 + 0.5, 0.56, 0.4)]

    def top(a):
        h = 0.2
        for pa, ph, w in peaks:
            d = abs((a - pa + math.pi) % TAU - math.pi)
            if d < w:
                h = max(h, 0.2 + (ph - 0.2) * (math.cos(math.pi * d / w) * 0.5 + 0.5) ** 0.7)
        return h
    bm = bmesh.new()
    rings = []
    for k in range(8):  # up the outside, over the lip and down the inside
        outer = k < 4
        t = (k if outer else 7 - k) / 3
        ring_ = []
        for i in range(n):
            a = TAU * i / n
            h = top(a) * t
            r = (0.63 if outer else 0.57) + 0.2 * h
            ring_.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r * 0.86, h)))
        rings.append(ring_)
    for k in range(8):
        for i in range(n):
            bm.faces.new((rings[k][i], rings[k][(i + 1) % n], rings[(k + 1) % 8][(i + 1) % n], rings[(k + 1) % 8][i]))
    add(bm, m['gold'], c, smooth=True)
    for z, t in ((0.0, 0.045), (0.13, 0.03)):
        swoosh_ring([c + Vector((math.cos(TAU * i / 72) * (0.645 + 0.2 * z), math.sin(TAU * i / 72) * (0.645 + 0.2 * z) * 0.86, z))
                     for i in range(72)], t, m['gold'])
    for i in range(15):  # studs along the band
        a = -math.pi * (i + 0.5) / 15
        orb(c + Vector((math.cos(a) * 0.665, math.sin(a) * 0.572, 0.065)), 0.03, m['teal'])
    orb(c + Vector((0, 0.05, 0.1)), 0.55, m['teal'], (1, 0.86, 0.62))  # the enamel cap
    for i, (a, h, w) in enumerate(peaks):
        r = 0.6 + 0.2 * h
        p = c + Vector((math.cos(a) * r, math.sin(a) * r * 0.86, h + 0.05))
        orb(p, 0.075 if i == 0 else 0.065, m['gold'])
        if i == 0:
            spire(p + Vector((0, 0, 0.05)), 0.055, 0.2, T.gem('#2FF0DC', 0.5), sides=8, shoulder=0.45, flare=1.5)
    if plaques:
        for u, v in ((0.3, 0.27), (0.5, 0.19), (0.7, 0.27)):
            h = T.hit(u, v)
            T.lathe(T.P(u, v, h[0] - 0.06), (T.TOWARD * 0.6 + h[1] * 0.4), [(0.225, 0), (0.225, 0.09), (0.2, 0.115)], m['gold'])
            T.lathe(T.P(u, v, h[0] - 0.06), (T.TOWARD * 0.6 + h[1] * 0.4), [(0.196, 0.1), (0.19, 0.125), (0.01, 0.13)], m['teal'])


def royal_face(m, state):
    mood = MOOD[state]
    head = block(701, (0.5, 0.372, -0.18), (0.53, 0.5, 0.29), m['marble'], n=90, jitter=0.02, square=0.7, bevel=0)
    sub(head)
    chin = block(702, (0.5, 0.432, -0.36), (0.36, 0.36, 0.13), m['marble'], n=70, jitter=0.02, square=0.75, bevel=0)
    sub(chin)
    for s in (-1, 1):
        # one brow up: it does not think much of you
        T.eye(0.5 + s * 0.083, 0.351, 0.042, '#12B5A8', mood, m['marble'], side=s, lidded=0.12, slant=0.06, look=(0.0, -0.3))
        lift = {'calm': (-0.012 if s > 0 else 0.004), 'hurt': 0.012, 'dazed': -0.01}[mood]
        turn = {'calm': (-0.25 if s > 0 else 0.22), 'hurt': 0.45, 'dazed': -0.4}[mood]
        o = block(704, (0.5 + s * 0.09, 0.306 + lift, -0.8), (0.16, 0.09, 0.036), m['dim'], n=26, square=0.7, bevel=0.012)
        o.rotation_euler = (0, -s * turn, 0)
        spare(*((0.5 + s * k, 0.306 + lift, 0.028) for k in (0.05, 0.09, 0.13)))
    # monocle
    if mood == 'calm':
        p = T.P(0.583, 0.352, T.depth(0.583, 0.352) + 0.02)
        T.torus(p, T.TOWARD, 0.163, 0.022, m['gold'])
        T.rope([p + Vector((0.155, 0, -0.03)), p + Vector((0.23, 0.05, -0.16)), p + Vector((0.2, 0.05, -0.3))], 0.009, m['gold'])
    else:
        p = at(0.655, 0.5, -0.72)
        T.torus(p, T.TOWARD * 0.8 + T.RIGHT * 0.5, 0.15, 0.02, m['gold'])
        T.rope([p + Vector((0, 0, 0.15)), p + Vector((-0.02, 0.05, 0.28))], 0.009, m['gold'])
        spare((0.655, 0.5, 0.068), (0.652, 0.43, 0.03))
    # a keyhole for a nose
    spare((0.5, 0.376, 0.034), (0.45, 0.415, 0.03), (0.55, 0.415, 0.03))
    d = T.depth(0.5, 0.376)
    T.plate([(x * 0.052, y * 0.075) for x, y in T.ngon(32, 1.0)], 0.5, 0.376, d, 0.07, m['gold'], bevel=0.018)
    ink = T.paint('#1A0D06', 0.5, 0.0)
    T.plate(T.ngon(20, 0.022), 0.5, 0.37, d + 0.035, 0.012, ink, bevel=0)
    T.plate([(-0.011, 0.02), (0.011, 0.02), (0.019, -0.042), (-0.019, -0.042)], 0.5, 0.372, d + 0.035, 0.012, ink, bevel=0)
    w, v = {'calm': (0.105, 0.411), 'hurt': (0.085, 0.413), 'dazed': (0.12, 0.409)}[mood]
    T.mouth(0.5, v, w, mood, teeth=0, tone='proud', lip=0.0095, d=T.depth(0.5, v) + 0.01)


def sub(o, k=2):
    """Round a rough block off until it is polished marble."""
    for f in o.data.polygons:
        f.use_smooth = True
    mod = o.modifiers.new('r', 'SUBSURF')
    mod.levels = mod.render_levels = k
    return o


def vault_door(m, u, v, y, r, turn=0.0):
    """The round door: a gold rim, an enamel face, bolts, and a wheel round the lock."""
    before = set(bpy.context.scene.objects)
    disc(u, v, y, r, 0.16, m['gold'], 0.04)
    disc(u, v, y - 0.05, r * 0.86, 0.14, m['teal'], 0.03)
    # the back of it, seen when it swings
    disc(u, v, y + 0.1, r * 0.8, 0.08, m['teal'], 0.03)
    disc(u, v, y + 0.15, r * 0.4, 0.08, m['gold'], 0.03)
    c = T.P(u, v, near(y - 0.13, v))
    T.torus(c, T.TOWARD, r * T.V * 0.66, 0.03, m['gold'])
    for i in range(8):
        a = TAU * (i + 0.5) / 8
        q = T.RIGHT * math.cos(a) + T.UP * math.sin(a)
        orb(c + q * r * T.V * 0.93, 0.036, m['dim'])
        orb(c + q * r * T.V * 0.62 + Vector((0, 0.29, 0)), 0.05, m['gold'])
        if i % 2 == 0:
            b = TAU * i / 8 + math.pi / 4
            q = T.RIGHT * math.cos(b) + T.UP * math.sin(b)
            T.rope([c + q * r * T.V * 0.36, c + q * r * T.V * 0.66], 0.034, m['gold'])
            orb(c + q * r * T.V * 0.72, 0.055, m['gold'])
    if turn:  # swung on its hinge at the left
        bpy.context.view_layer.update()
        hinge = T.P(u - r, v, near(y, v))
        w = Matrix.Translation(hinge) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Translation(-hinge)
        for o in set(bpy.context.scene.objects) - before:
            o.matrix_world = w @ o.matrix_world


def cape(m):
    """Heavy cloth falling in folds from the shoulders, with a gold hem."""
    nx, nz = 60, 16
    bm = bmesh.new()
    rows = []
    for j in range(nz + 1):
        t = j / nz
        row = []
        for i in range(nx + 1):
            k = -1 + 2 * i / nx
            half = 0.27 + 0.17 * t ** 0.8
            fold = math.cos(k * 17) * 0.09 * t
            row.append(bm.verts.new(at(0.5 + k * half, 0.42 + 0.52 * t + 0.012 * math.cos(k * 17) * t, 0.42 - fold - 0.25 * t * abs(k))))
        rows.append(row)
    for j in range(nz):
        for i in range(nx):
            bm.faces.new((rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]))
    hem = [v.co.copy() for v in rows[-1]]
    o = add(bm, m['cloth'], smooth=True)
    mod = o.modifiers.new('s', 'SOLIDIFY')
    mod.thickness = 0.05
    T.tube(hem, 0.045, m['gold'])


def royal(state):
    m = royal_stuff()
    cape(m)
    belly = sub(block(710, (0.5, 0.69, 0.02), (0.76, 0.7, 0.68), m['marble'], n=120, jitter=0.01, square=0.94, bevel=0))
    chest = sub(block(711, (0.5, 0.505, 0.0), (0.62, 0.5, 0.36), m['marble'], n=100, jitter=0.01, square=0.85, bevel=0))
    for s in (-1, 1):  # feet
        sub(block(712, (0.5 + s * 0.11, 0.925, -0.42), (0.29, 0.4, 0.15), m['teal'], n=80, jitter=0.01, square=0.75, bevel=0))
        T.torus(at(0.5 + s * 0.11, 0.945, -0.42), Vector((0, 0, 1)), 0.3, 0.035, m['gold']).scale = (1, 1.3, 1)
    # gold bands over the belly
    for s in (-1, 1):
        pts = []
        for i in range(25):
            a = -1.15 + 2.3 * i / 24
            pts.append((0.5 + s * (0.21 * math.cos(a) + 0.012), 0.69 + 0.215 * math.sin(a)))
        T.tube(T.drape(pts, 0.0), 0.035, m['gold'])
    for s in (-1, 1):
        u = lambda k: 0.5 + s * k  # noqa: E731
        # epaulette
        orb(at(u(0.3), 0.468, -0.12), 0.33, m['teal'], (1.02, 1.0, 0.82))
        ring_ = [at(u(0.3), 0.525, -0.12) + Vector((math.cos(TAU * i / 40) * 0.33, math.sin(TAU * i / 40) * 0.33, 0)) for i in range(40)]
        swoosh_ring(ring_, 0.045, m['gold'])
        for p in ring_[20:]:
            q = p + Vector((0, 0, -0.075))
            orb(q, 0.03, m['dim'], (1, 1, 1.9))
    # arms: one hand on the hip, one with the sceptre
    limb(720, (0.185, 0.53, -0.1), (0.13, 0.64, -0.12), 0.17, 0.15, m['marble'], bevel=0.05)
    limb(722, (0.13, 0.65, -0.14), (0.215, 0.71, -0.5), 0.15, 0.14, m['marble'], bevel=0.05)
    T.torus(at(0.198, 0.703, -0.43), at(0.215, 0.71, -0.5) - at(0.13, 0.65, -0.14), 0.15, 0.045, m['gold'])
    glove(m, 724, 0.255, 0.722, -0.6, -1)
    limb(726, (0.81, 0.53, -0.1), (0.85, 0.625, -0.2), 0.17, 0.15, m['marble'], bevel=0.05)
    rod = [at(0.873, 0.945, -0.5), at(0.918, 0.34, -0.5)]
    T.tube(rod, 0.036, m['gold'])
    axis = (rod[1] - rod[0]).normalized()
    for k, r in ((0.0, 0.055), (0.4, 0.05), (0.62, 0.05), (0.96, 0.06)):
        orb(rod[0].lerp(rod[1], k), r, m['gold'])
    tip = rod[1] + axis * 0.02
    for i in range(4):
        a = TAU * (i + 0.5) / 4
        out = Vector((math.cos(a), math.sin(a), 0))
        T.rope([tip, tip + out * 0.13 + axis * 0.1, tip + out * 0.11 + axis * 0.26], 0.022, m['gold'])
    T.crystal(tip + axis * 0.03, axis, 0.095, 0.33, T.gem('#2FF0DC', 0.5), sides=8, shoulder=0.55, waist=1.2)
    glove(m, 728, 0.885, 0.665, -0.52, 1)
    # head, crown
    royal_face(m, state)
    big_crown(m)
    # a fur collar that meets under the dial, and the chain of office
    for s in (-1, 1):
        path = [(0.205, 0.43), (0.2, 0.455), (0.182, 0.478), (0.155, 0.497), (0.125, 0.512), (0.095, 0.525)]
        lumps = [T.P(0.5 + s * k, v, min(1.0, max(0.45, T.depth(0.5 + s * k, v))) - 0.02) for k, v in path]
        drift(716 + s, [(p, 0.085) for p in lumps], m['fur'], res=0.035)
        for k, v in ((0.198, 0.447), (0.168, 0.489), (0.112, 0.517)):
            T.sphere(T.P(0.5 + s * k, v, T.depth(0.5 + s * k, v)), 0.021, T.line_mat(), (0.8, 0.5, 1.5), seg=14)
    for s in (-1, 1):
        for i in range(8):
            t = i / 7
            u, v = 0.5 + s * (0.2 - 0.135 * t), 0.51 + 0.04 * math.sin(t * math.pi * 0.62) - 0.012 * t
            h = T.hit(u, v)
            if h:
                orb(T.P(u, v, h[0] + 0.02), 0.034, m['gold'])
    d = T.depth(0.5, 0.5, 0.05) + 0.03
    T.plate(T.ngon(48, 0.0815 * T.V), 0.5, 0.501, d, 0.1, m['gold'], bevel=0.025)
    T.plate(T.ngon(48, 0.0755 * T.V), 0.5, 0.501, d + 0.045, 0.03, T.paint('#FFF4DF', 0.2, 0.8), bevel=0.008)
    for i in range(24):
        a = TAU * i / 24
        long = i % 6 == 0
        r = 0.0705 * T.V
        T.plate([(-0.006 - 0.004 * long, -0.02), (0.006 + 0.004 * long, -0.02), (0.006 + 0.004 * long, 0.014), (-0.006 - 0.004 * long, 0.014)],
                0.5 + math.cos(a) * r / T.V, 0.501 - math.sin(a) * r / T.V, d + 0.062, 0.008, T.line_mat(), bevel=0, turn=a - math.pi / 2)
    # the door in the belly
    y = -0.7
    if state == 'broken':
        hole = [(0.5 + math.sin(TAU * i / 26) * 0.148 * (1 + 0.05 * (-1) ** i), 0.752 - math.cos(TAU * i / 26) * 0.148 * (1 + 0.05 * (-1) ** i))
                for i in range(26)]
        geode([belly, chest], hole, ['#FFD25A', '#FFF4DF', '#13A59E', '#FFE3A0', '#7A3E06'], AMBER, 74, center=(0.5, 0.752), heart=0.185, back=-0.35, gem='#FFA60F')
        vault_door(m, 0.5, 0.75, y, 0.15, turn=-2.05)
    else:
        vault_door(m, 0.5, 0.75, y, 0.158)
    # treasure at its feet
    rnd = random.Random(75)
    heap = [(0.105, 0.945, 9), (0.2, 0.955, 7), (0.29, 0.962, 4), (0.71, 0.962, 4), (0.8, 0.955, 6), (0.915, 0.95, 7)]
    if state == 'broken':
        heap += [(0.4, 0.958, 6), (0.5, 0.96, 7), (0.6, 0.958, 6)]
    for u, v, n in heap:
        for i in range(n):
            coin(at(u + rnd.uniform(-0.032, 0.032), v - i * 0.0085, -0.72 + rnd.uniform(-0.1, 0.1)), rnd.uniform(0.07, 0.085),
                 m['gold'] if i % 3 else m['dim'], tilt=rnd.uniform(-0.35, 0.35), lean=rnd.uniform(-0.1, 0.35))
    spots(7, AMBER, state, skip=(6,) if state == 'broken' else (), split_color='#FF9408')
    if state != 'idle':
        T.chips(m['marble'], 77, 9 if state == 'hurt' else 7)
    if state == 'broken':
        for i, (u, v) in enumerate(((0.165, 0.115), (0.8, 0.07), (0.862, 0.2))):  # beside the crown: gold on gold is lost
            T.plate(T.star(5, 0.078, 0.036), u, v, 1.0, 0.05, T.glow('#FFD23A', 1.0), bevel=0.01, turn=0.3 * i - 0.2)


def glove(m, seed, u, v, y, side):
    """A white glove closed round something: a palm, folded fingers and a thumb."""
    sub(block(seed, (u, v, y), (0.15, 0.15, 0.14), m['fur'], n=60, jitter=0.01, square=0.8, bevel=0))
    for i in range(3):
        orb(at(u + side * 0.012, v - 0.026 + i * 0.027, y - 0.13), 0.052, m['fur'], (1.7, 1.0, 0.85))


def royal_bust():
    m = royal_stuff()
    sub(block(711, (0.5, 0.52, 0.0), (0.55, 0.45, 0.24), m['teal'], n=100, jitter=0.01, square=0.85, bevel=0))
    drift(717, [(at(0.5 + 0.17 * math.cos(math.pi * i / 10), 0.468 + 0.03 * math.sin(math.pi * i / 10), -0.3 - 0.35 * math.sin(math.pi * i / 10)), 0.1)
                for i in range(11)], m['fur'])
    royal_face(m, 'trophy')
    big_crown(m)
    for u, v in ((0.3, 0.27), (0.5, 0.19), (0.7, 0.27)):
        T.socket(u, v, AMBER, 'idle')


# ---------------------------------------------------------------- 8: The Fallen Star

ROCK = (0.475, 0.578, 0.0)  # its middle
GLINT = {0: '#FFC62E', 1: CYAN, 2: CYAN, 3: '#FFC62E', 4: CYAN, 5: '#FFC62E', 6: CYAN}


def meteor_stuff(state):
    # bare iron has no colour of its own to hold the key light, so there is less of it here
    for o in bpy.context.scene.objects:
        if o.type == 'LIGHT' and o.location.x < 0:
            o.data.energy *= 0.68
    weak = 0.5 if state == 'broken' else 2.6
    return dict(
        iron=seam_glow(cut('star-iron', '#56687A', '#5C7484', '#28313A', rough=0.5, coat=0.12, metal=0.1, mottle=0.6, scale=2.6, bump=0.3),
                       '#1FD6E8', scale=1.5, width=0.03, strength=weak, keep=0.45, origin=at(*ROCK), hush=(0.5, 0.82, 0.14)),
        dark=cut('dark-iron', '#2A3138', '#8FA6B2', '#101418', rough=0.25, coat=0.8, metal=0.35, mottle=0.5, worn=0.5),
        pale=cut('pale-iron', '#8496A3', '#E2F2F8', '#4E5D69', rough=0.35, coat=0.4, metal=0.1, mottle=0.4, worn=0.5),
        muzzle=cut('muzzle', '#C9DAE4', '#FFFFFF', '#9CB1BE', rough=0.35, coat=0.4, mottle=0.25, glow=0.2),
        tails=[cut('tail%d' % i, a, b, c, rough=0.1, coat=1.0, glow=0.07, mottle=0.45, scale=1.2)
               for i, (a, b, c) in enumerate((('#1CC3DE', '#D9FFFF', '#0B7FA8'), ('#57E3EC', '#FFFFFF', '#1AA9C6'),
                                              ('#0E8FA6', '#7CF2F2', '#075A74'), ('#FFC53A', '#FFF3C4', '#E08A12')))],
        gold=T.keep_mat('king', lambda: rig.material('king', '#FFC53A', metal=0.92, rough=0.17, coat=0.5, emit='#FFA91E',
                                                     emit_strength=0.12)))


def mane(m, droop=0.0, torn=False):
    """Comet tails frozen in flight, all swept the same way."""
    tails = [  # start, two bends, tip, thickness, depth, colour
        ((0.2, 0.4), (0.16, 0.2), (0.42, 0.075), (0.77, 0.045), 0.2, 0.35, 0),
        ((0.27, 0.34), (0.3, 0.14), (0.58, 0.085), (0.93, 0.085), 0.21, 0.25, 1),
        ((0.36, 0.3), (0.45, 0.15), (0.7, 0.13), (0.965, 0.16), 0.22, 0.18, 0),
        ((0.5, 0.28), (0.6, 0.19), (0.78, 0.18), (0.96, 0.25), 0.21, 0.1, 2),
        ((0.6, 0.32), (0.72, 0.24), (0.84, 0.26), (0.965, 0.345), 0.2, 0.05, 1),
        ((0.68, 0.38), (0.79, 0.33), (0.87, 0.36), (0.95, 0.45), 0.17, 0.0, 0),
        ((0.72, 0.47), (0.82, 0.43), (0.87, 0.47), (0.925, 0.55), 0.13, 0.0, 2),
        ((0.3, 0.33), (0.34, 0.17), (0.55, 0.12), (0.84, 0.115), 0.07, -0.05, 3),
        ((0.55, 0.29), (0.68, 0.205), (0.8, 0.215), (0.93, 0.3), 0.06, -0.12, 3),
        ((0.17, 0.5), (0.1, 0.33), (0.2, 0.19), (0.4, 0.14), 0.13, 0.4, 2)]
    for i, (a, b, c, d, r, y, k) in enumerate(tails):
        if torn and i in (7, 8):
            continue
        if torn and i == 2:  # blown to either side of the split
            a, b, c, d = (0.3, 0.32), (0.32, 0.15), (0.45, 0.075), (0.72, 0.1)
        elif torn and i == 3:
            a, b, c, d, y = (0.44, 0.25), (0.58, 0.155), (0.78, 0.165), (0.96, 0.25), 0.4
        elif torn and i == 4:
            a, b, c, d, y = (0.6, 0.32), (0.72, 0.235), (0.85, 0.265), (0.965, 0.345), 0.3
        drop = lambda p, j: (p[0], p[1] + droop * j)  # noqa: E731
        o = swoosh([at(*a, y), at(*drop(b, 0.3), y), at(*drop(c, 0.8), y + 0.03), at(*drop(d, 1.4), y + 0.1)],
                   [r * 0.8, r, r * 0.72, 0.008], m['tails'][k], res=14)
        o.data.splines[0].use_smooth = True


def grin(u, v, w, d):
    """An open, easy smile with two blunt teeth. The library's calm mouth is a line and is lost at fight size."""
    big = w * T.V
    top = [(-0.5, 0.15), (-0.27, 0.05), (0, 0.01), (0.27, 0.05), (0.5, 0.15)]
    low = [(0.4, -0.12), (0.2, -0.29), (0, -0.33), (-0.2, -0.29), (-0.4, -0.12)]
    pts = [(x * big, y * big) for x, y in T._blob(top + low + [top[0]], 5)[:-1]]
    T.plate(pts, u, v, d, 0.03, T.paint('#5A1420', 0.4, 0.4), bevel=0)
    T.tube([T.P(u + x / T.V, v - y / T.V, d + 0.02) for x, y in pts], 0.034, T.line_mat(), cyclic=True)
    T.put(T.sphere((0, 0, 0), big * 0.2, T.paint('#E8685E', 0.25, 0.8)), u, v + w * 0.2, d + 0.014, scale=(1.1, 0.55, 0.1))
    ivory = T.keep_mat('ivory', lambda: rig.material('ivory', '#FFF1D2', rough=0.25, coat=0.7, emit='#FFE9C0', emit_strength=0.08))
    for x in (-0.17, 0.15):
        t = [(-0.09, 0.02), (-0.085, -0.08), (-0.05, -0.13), (0.05, -0.13), (0.085, -0.08), (0.09, 0.02)]
        T.plate([(a * big, b * big) for a, b in t], u + x * w, v - 0.035 * w, d + 0.035, 0.05, ivory, bevel=0.012)
    T._keep.append((u, v + w * 0.08, w * 0.55))


def meteor_face(m, state):
    mood = MOOD[state]
    u, v, r = 0.49, 0.662, 0.107
    d = T.depth(u, v)
    T.eye(u, v, r, '#12D2E6', mood, m['pale'], lidded=0.62 if mood == 'calm' else 0.4, slant=0.0, look=(0.0, 0.05), d=d + 0.02)
    if mood == 'calm':  # the library's lower lid cuts so big an eye off in a straight line
        bpy.data.objects.remove(bpy.context.scene.objects[-1])
    # a round lower lid instead, thick in the middle
    arc = [-math.pi / 2 + 1.12 * k / 8 for k in range(-8, 9)]
    T.rope([T.P(u + math.cos(a) * r * 1.03, v - math.sin(a) * r * 1.03, d + 0.1) for a in arc], 0.052, m['pale'],
           [0.35 + 0.65 * math.cos((a + math.pi / 2) / 1.12 * math.pi / 2) for a in arc], n=3)
    # one heavy brow under the middle jewel, cocked because it wonders what you are
    lift, turn = {'calm': (0.013, -0.09), 'hurt': (0.022, 0.05), 'dazed': (0.046, 0.09)}[mood]
    o = block(806, (u - 0.004, 0.55 + lift, ahead(0.55, d + 0.26)), (0.4, 0.24, 0.075), m['pale'], n=34, jitter=0.06, square=0.62, bevel=0.022)
    o.rotation_euler = (0, turn, 0)
    spare(*((u + k, 0.55 + lift, 0.04) for k in (-0.11, -0.05, 0.0, 0.05, 0.11)))
    mu, mv = 0.508, 0.853
    front = ahead(mv, T.depth(mu, mv) + 0.1)
    sub(block(808, (mu, mv, front), (0.3, 0.2, 0.185), m['muzzle'], n=60, jitter=0.02, square=0.8, bevel=0))
    spare(*((mu + k, mv, 0.062) for k in (-0.06, 0.0, 0.06)))
    if mood == 'calm':
        grin(mu, mv - 0.006, 0.128, T.depth(mu, mv, 0.03) + 0.02)
    else:
        w, k = {'hurt': (0.115, 0.004), 'dazed': (0.13, 0.0)}[mood]
        T.mouth(mu, mv + k, w, mood, teeth=1, tone='kind', lip=0.011, d=T.depth(mu, mv, 0.03) + 0.015)


def pebble_hand(m, seed, u, v, side, wave, curl=False):
    """A mitten of a hand, piled up from round pebbles: a palm, three stubby fingers and a thumb towards the body."""
    sub(block(seed, (u, v, -0.35), (0.185, 0.16, 0.175), m['pale'], n=40, jitter=0.04, square=0.8, bevel=0), 1)
    for i in range(3):
        a = wave + (i - 1) * 0.62
        k = (0.06 if curl else 0.066) + (0.006 if i == 1 else 0.0)
        sub(block(seed + 1 + i, (u + math.sin(a) * k, v - math.cos(a) * k, -0.42), (0.078, 0.09, 0.1), m['pale'], n=30, jitter=0.04,
                  square=0.8, bevel=0, turn=a), 1)
    a = wave - side * 1.75
    sub(block(seed + 5, (u + math.sin(a) * 0.062, v - math.cos(a) * 0.062, -0.5), (0.066, 0.08, 0.09), m['pale'], n=30, jitter=0.04,
              square=0.8, bevel=0, turn=a), 1)


CRATERS = [(0.23, 0.6, 0.05, 0.07), (0.27, 0.71, 0.03, 0.05), (0.735, 0.71, 0.036, 0.055),
           (0.385, 0.33, 0.026, 0.045), (0.36, 0.475, 0.026, 0.04), (0.6, 0.27, 0.03, 0.05), (0.2, 0.46, 0.028, 0.045),
           (0.49, 0.662, 0.124, 0.1)]


def star_rock(m):
    """The meteor: one lump of iron, dented all over, with craters pressed into its face and a raised ring round the eye."""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=6, radius=1.0)
    c = at(*ROCK)
    off = Vector((3.1, 7.7, 1.3))
    for vert in bm.verts:
        d = vert.co.normalized()
        k = 1 + 0.11 * noise.noise(d * 1.6 + off) + 0.045 * noise.noise(d * 3.7 + off)
        p = Vector((d.x * 1.04, d.y * 0.84, d.z * 1.03)) * k
        if d.y < 0.35:
            u, v, _ = T.uvd(c + p)
            for cu, cv, r, deep in CRATERS:
                t = math.hypot(u - cu, v - cv) / r
                if t < 1.7:
                    dent = -deep * (1 - t * t) if t < 0.85 else 0.0
                    lip = deep * 0.75 * math.exp(-((t - 1.02) / 0.2) ** 2)
                    p += T.TOWARD * (dent + lip)
        vert.co = p
    return add(bm, m['iron'], c, smooth=True)


def burst_crown(m, rock):
    """The rock split from its top edge down to the middle jewel, and the heart standing in the gap."""
    cu, cv = 0.485, 0.29
    edge = [(0.34, 0.225), (0.36, 0.268), (0.336, 0.302), (0.38, 0.332), (0.378, 0.37), (0.432, 0.39), (0.476, 0.43),
            (0.514, 0.396), (0.576, 0.384), (0.586, 0.345), (0.634, 0.312), (0.61, 0.27), (0.632, 0.225)]
    lip = [T.depth(u, v, default=0.3) for u, v in edge]
    inside = T.paint('#07495E', 0.3, 0.7)
    T.rift([rock], [(0.33, -0.05)] + edge + [(0.64, -0.05)], -0.2, inside)
    torn_lip(edge[1:-1], (cu, cv + 0.03), lip[1:-1], m['iron'], 861, lift=0.17, reach=(0.026, 0.06), closed=False)
    T.plate([((u - cu) * T.V, (cv - v) * T.V) for u, v in ((0.35, 0.32), (0.39, 0.22), (0.58, 0.22), (0.62, 0.32), (0.57, 0.41), (0.48, 0.45), (0.4, 0.4))],
            cu, cv, -0.15, 0.1, inside, bevel=0)
    rnd = random.Random(862)
    for i, (u, v) in enumerate(((0.375, 0.27), (0.38, 0.31), (0.4, 0.345), (0.41, 0.375), (0.45, 0.4), (0.485, 0.42), (0.52, 0.395), (0.56, 0.375),
                                (0.575, 0.34), (0.595, 0.31), (0.59, 0.27), (0.42, 0.25), (0.55, 0.25), (0.455, 0.235), (0.515, 0.235), (0.395, 0.235), (0.44, 0.24))):
        out = T.P(u, v, 0) - T.P(cu, 0.36, 0)  # they fan up and out, a nest for the heart
        T.crystal(T.P(cu + (u - cu) * 0.75, cv + (v - cv) * 0.75, 0.05), out.normalized() * 0.9 + T.UP * 0.35 + T.TOWARD * 0.5,
                  0.062 * rnd.uniform(0.8, 1.25), 0.33 * rnd.uniform(0.8, 1.2), T.gem(('#054457', '#075C72', '#0A7C93')[i % 3] if v > 0.3 else ('#1FC4D8', '#7CF2F2')[i % 2], 0.2), spin=rnd.uniform(0, 1))
    T.heart(cu, cv, 0.215, '#FFB81C', d=0.62, strength=0.4)
    T._glows[-1] = (cu, cv, 0.27, '#FFC02A', 0.4)
    spare((cu, cv, 0.12))


def meteor(state):
    m = meteor_stuff(state)
    mane(m, 0.05 if state == 'broken' else 0.0, torn=state == 'broken')
    rock = star_rock(m)
    meteor_face(m, state)
    # the hands stay where they are while it flinches, or the cross-fade shows four of them: only the fingers draw in
    limp, sore = state == 'broken', state == 'hurt'
    pebble_hand(m, 820, 0.12 if limp else 0.092, 0.8 if limp else 0.6, -1, -1.2 if limp else (-0.2 if sore else -0.35), sore)
    pebble_hand(m, 830, 0.878 if limp else 0.898, 0.84 if limp else 0.72, 1, 1.2 if limp else (0.25 if sore else 0.4), sore)
    if state == 'broken':
        burst_crown(m, rock)
    spots(8, GLINT, state, skip=(2,) if state == 'broken' else ())
    # stones in orbit and star dust
    rnd = random.Random(88)
    ring_ = [(0.055, 0.42), (0.045, 0.79), (0.13, 0.9), (0.27, 0.945), (0.43, 0.962), (0.6, 0.955), (0.75, 0.925), (0.87, 0.87), (0.955, 0.61)]
    for i, (u, v) in enumerate(ring_):
        r = (0.05, 0.075, 0.06)[i % 3]
        if state == 'broken':
            v = min(0.95, v + 0.02)
        block(840 + i, (u, v, -0.3), (r, r * 0.9, r * 0.85), m['pale'] if i % 2 else m['dark'], n=18, jitter=0.2, bevel=0.012, turn=i)
    if state != 'broken':
        for u, v, r, c in ((0.075, 0.27, 0.022, 0), (0.12, 0.13, 0.03, 1), (0.93, 0.95, 0.024, 1), (0.05, 0.93, 0.02, 0), (0.965, 0.5, 0.018, 0)):
            T.plate(T.star(4, r * T.V, r * T.V * 0.3), u, v, 0.6, 0.05, T.glow('#FFD35A' if c else '#8FF6FF', 1.0), bevel=0.008)
    if state != 'idle':
        T.chips(m['dark'], 87, 9 if state == 'hurt' else 7)
    if state == 'broken':
        T.dizzy(0.47, 0.15, 0.6)


def meteor_bust():
    m = meteor_stuff('idle')
    mane(m)
    star_rock(m)
    meteor_face(m, 'trophy')
    T.socket(0.48, 0.5, GLINT[0], 'idle')


T.BUILD.update({5: frost, 6: magma, 7: royal, 8: meteor})
T.HEAD.update({5: frost_head, 6: magma_bust, 7: royal_bust, 8: meteor_bust})

if __name__ == '__main__':
    T.main((5, 6, 7, 8), sys.argv[1:])
