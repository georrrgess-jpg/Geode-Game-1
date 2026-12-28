"""The six workshop rooms behind the geode, as layered 3D renders that the canvas composes.

    python art/workshops.py                  # everything -> src/assets/workshop/
    python art/workshops.py wall-2 lamp      # only the names that start with these

Per era (0..5): wall-N (tiles sideways), view-N and window-N (scenery, then the frame with clear
glass), shelf-N, bench-N (beam, top and front bands, tiles sideways), plinth-N, lamp-N, props-N.
Shared: cat-*, sparrow, ivy, wing, drop, scraps.

Everything is modelled facing the camera: X right, Z up, -Y toward the viewer. The frame of each
sprite is fixed, and src/render/bgArt.ts holds the same numbers.
"""
import math
import os
import random
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402  (must come before bmesh)
import bmesh  # noqa: E402
from mathutils import Matrix, Vector, noise  # noqa: E402
from PIL import Image, ImageFilter  # noqa: E402

import rig  # noqa: E402

OUT = os.path.join(rig.ASSETS, 'workshop')
PI, TAU = math.pi, math.tau
lin = rig.linear


# ------------------------------------------------------------------ scene

def reset(tilt=8.0, ambient=0.55, samples=28, key=2.6, rims=True):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    cam = bpy.data.cameras.new('cam')
    cam.type = 'ORTHO'
    obj = bpy.data.objects.new('cam', cam)
    a = math.radians(tilt)
    cam.clip_end = 2000
    obj.location = (0, -400 * math.cos(a), 400 * math.sin(a))
    obj.rotation_euler = (math.radians(90) - a, 0, 0)
    scene.collection.objects.link(obj)
    scene.camera = obj
    rig._studio(scene)
    scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = ambient
    # warm key from the upper left, cool fill from the right, a coloured skim from each side
    sun((-0.55, -0.65, 0.6), key, (1.0, 0.92, 0.8), 0.25)
    sun((0.8, -0.55, 0.05), key * 0.3, (0.6, 0.72, 1.0), 0.6)
    if rims:
        sun((0.95, 0.1, 0.35), key * 0.35, (1.0, 0.55, 0.22), 0.1)
        sun((-0.95, 0.1, -0.1), key * 0.25, (0.25, 0.9, 0.85), 0.1)
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 5
    scene.render.threads_mode = 'FIXED'
    scene.render.threads = 2
    scene.render.film_transparent = True
    scene.view_settings.view_transform = 'Standard'
    return scene


def sun(direction, strength, color, angle=0.2):
    light = bpy.data.lights.new('s', 'SUN')
    light.energy, light.color, light.angle = strength, color, angle
    obj = bpy.data.objects.new('s', light)
    obj.rotation_euler = Vector(direction).normalized().to_track_quat('Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(obj)
    return obj


def point(at, energy, color, size=0.3):
    light = bpy.data.lights.new('p', 'POINT')
    light.energy, light.color, light.shadow_soft_size = energy, color, size
    obj = bpy.data.objects.new('p', light)
    obj.location = at
    bpy.context.scene.collection.objects.link(obj)
    return obj


def render(name, x0, x1, v0, v1, px, outline=0.0, quality=72, soft=0.0, opaque=False, grade=None):
    """Render the screen-space rectangle [x0,x1] x [v0,v1] (v = up) into a picture `px` wide."""
    scene = bpy.context.scene
    cam = scene.camera
    w, h = x1 - x0, v1 - v0
    res = (px, max(1, round(px * h / w)))
    scene.render.resolution_x, scene.render.resolution_y = res
    cam.data.ortho_scale = max(w, h * res[0] / res[1]) if res[0] >= res[1] else max(h, w)
    q = cam.rotation_euler.to_matrix()
    base = cam.location.copy()
    cam.location = base + q @ Vector(((x0 + x1) / 2, (v0 + v1) / 2, 0))
    with tempfile.TemporaryDirectory() as tmp:
        png = os.path.join(tmp, 'r.png')
        scene.render.filepath = png
        bpy.ops.render.render(write_still=True)
        img = Image.open(png).convert('RGBA')
    cam.location = base
    if grade:
        img = grade(img)
    if soft:
        img = img.filter(ImageFilter.GaussianBlur(soft))
    if outline > 0:
        k = int(outline * 2) | 1
        grown = img.getchannel('A').filter(ImageFilter.MaxFilter(max(3, k))).filter(ImageFilter.GaussianBlur(0.6))
        under = Image.new('RGBA', img.size, (46, 22, 8, 0))
        under.putalpha(grown.point(lambda a: int(a * 0.85)))
        under.alpha_composite(img)
        img = under
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, name + '.webp')
    if opaque:
        img = img.convert('RGB')
    img.save(path, 'WEBP', quality=quality, method=6, alpha_quality=80)
    print('wrote', name, img.size, os.path.getsize(path), flush=True)


# ------------------------------------------------------------------ materials

def mat(color, rough=0.45, metal=0.0, coat=0.0, emit=None, es=0.0, trans=0.0):
    return rig.material('m', color, metal=metal, rough=rough, coat=coat, emit=emit, emit_strength=es,
                        transmission=trans)


def gold(color='#FFC23A', rough=0.2):
    return rig.material('g', color, metal=1.0, rough=rough, coat=0.4, emit=color, emit_strength=0.04)


def gem(color, glow=0.35):
    return rig.gem('j', color, glow=glow)


def glow_mat(color, strength=3.0):
    return mat(color, rough=0.5, emit=color, es=strength)


def _textured(colors, scale, rough, coat=0.0, metal=0.0, bump=0.3, distort=0.0, detail=4.0):
    """A principled material whose colour runs through `colors` by stretched noise."""
    m = bpy.data.materials.new('t')
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    p = n['Principled BSDF']
    coord = n.new('ShaderNodeTexCoord')
    mapping = n.new('ShaderNodeMapping')
    mapping.inputs['Scale'].default_value = scale
    tex = n.new('ShaderNodeTexNoise')
    tex.inputs['Scale'].default_value = 1.0
    tex.inputs['Detail'].default_value = detail
    tex.inputs['Roughness'].default_value = 0.62
    tex.inputs['Distortion'].default_value = distort
    l.new(coord.outputs['Object'], mapping.inputs['Vector'])
    l.new(mapping.outputs['Vector'], tex.inputs['Vector'])
    ramp = n.new('ShaderNodeValToRGB')
    els = ramp.color_ramp.elements
    els[0].position, els[0].color = colors[0][0], lin(colors[0][1])
    els[1].position, els[1].color = colors[-1][0], lin(colors[-1][1])
    for pos, col in colors[1:-1]:
        els.new(pos).color = lin(col)
    l.new(tex.outputs['Fac'], ramp.inputs['Fac'])
    l.new(ramp.outputs['Color'], p.inputs['Base Color'])
    p.inputs['Roughness'].default_value = rough
    p.inputs['Metallic'].default_value = metal
    p.inputs['Coat Weight'].default_value = coat
    b = n.new('ShaderNodeBump')
    b.inputs['Strength'].default_value = bump
    b.inputs['Distance'].default_value = 0.05
    l.new(tex.outputs['Fac'], b.inputs['Height'])
    l.new(b.outputs['Normal'], p.inputs['Normal'])
    return m


def wood(dark, base, light, along='x', fine=14.0, rough=0.42, coat=0.25):
    scale = (0.9, fine, fine) if along == 'x' else (fine, fine, 0.9)
    return _textured([(0.3, dark), (0.46, base), (0.56, base), (0.66, light), (0.74, base)], scale, rough,
                     coat=coat, bump=0.35, distort=0.9)


def stone(dark, base, light, scale=3.0, rough=0.75):
    return _textured([(0.32, dark), (0.5, base), (0.68, light)], (scale,) * 3, rough, bump=0.8, detail=6)


def plaster(dark, base, light):
    return _textured([(0.3, dark), (0.5, base), (0.72, light)], (1.3, 1.3, 1.3), 0.7, bump=0.25, detail=7)


def marble(base, shade, vein, rough=0.16):
    return _textured([(0.36, shade), (0.47, base), (0.505, vein), (0.54, base), (0.68, shade)], (0.9, 0.9, 1.3),
                     rough, coat=0.5, bump=0.02, distort=2.4, detail=6)


def velvet(dark, base, light):
    return _textured([(0.3, dark), (0.52, base), (0.75, light)], (2.0, 2.0, 2.0), 0.85, bump=0.5, detail=8)


# ------------------------------------------------------------------ builders

def link(obj):
    bpy.context.scene.collection.objects.link(obj)
    return obj


def mesh(bm, m, smooth=True, bevel=0.0, seg=3):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('o')
    bm.to_mesh(me)
    bm.free()
    obj = link(bpy.data.objects.new('o', me))
    me.materials.append(m)
    for p in me.polygons:
        p.use_smooth = smooth
    if bevel:
        mod = obj.modifiers.new('bevel', 'BEVEL')
        mod.width, mod.segments = bevel, seg
        mod.limit_method, mod.angle_limit = 'ANGLE', math.radians(32)
        mod.harden_normals = smooth
    return obj


def box(x, z, w, h, m, y=0.0, d=0.2, bevel=0.03, rot=0.0):
    """A bevelled block centred on (x, y, z); `rot` turns it in the picture plane (radians)."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, verts=bm.verts, vec=(w, d, h))
    if rot:
        bmesh.ops.rotate(bm, verts=bm.verts, matrix=Matrix.Rotation(rot, 3, 'Y'))
    bmesh.ops.translate(bm, verts=bm.verts, vec=(x, y, z))
    return mesh(bm, m, True, min(bevel, w * 0.45, h * 0.45, d * 0.45))


def prism(pts, m, y=0.0, d=0.2, bevel=0.03):
    """A polygon given as (x, z) points, pushed back from y - d/2 to y + d/2."""
    bm = bmesh.new()
    front = [bm.verts.new((x, y - d / 2, z)) for x, z in pts]
    back = [bm.verts.new((x, y + d / 2, z)) for x, z in pts]
    n = len(pts)
    bm.faces.new(front)
    bm.faces.new(list(reversed(back)))
    for i in range(n):
        bm.faces.new((front[i], back[i], back[(i + 1) % n], front[(i + 1) % n]))
    return mesh(bm, m, True, bevel)


def tube(pts, r, m, closed=False, smooth=False, taper=None):
    """A round rod along (x, y, z) points."""
    cu = bpy.data.curves.new('c', 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth, cu.bevel_resolution = r, 5
    cu.use_fill_caps = True
    sp = cu.splines.new('BEZIER' if smooth else 'POLY')
    if smooth:
        sp.bezier_points.add(len(pts) - 1)
        for i, (bp, co) in enumerate(zip(sp.bezier_points, pts)):
            bp.co = co
            bp.handle_left_type = bp.handle_right_type = 'AUTO'
            if taper:
                bp.radius = taper[0] + (taper[1] - taper[0]) * i / max(1, len(pts) - 1)
    else:
        sp.points.add(len(pts) - 1)
        for p, co in zip(sp.points, pts):
            p.co = (*co, 1)
    sp.use_cyclic_u = closed
    obj = link(bpy.data.objects.new('c', cu))
    cu.materials.append(m)
    return obj


def flat_tube(pts, r, m, y=0.0, closed=False, smooth=False):
    return tube([(x, y, z) for x, z in pts], r, m, closed, smooth)


def ball(x, z, r, m, y=0.0, scale=(1, 1, 1), sub=4):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    bmesh.ops.scale(bm, verts=bm.verts, vec=scale)
    bmesh.ops.translate(bm, verts=bm.verts, vec=(x, y, z))
    return mesh(bm, m, True)


def rock(x, z, r, m, y=0.0, seed=1, squash=0.8, flat=False):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=4, radius=r)
    for v in bm.verts:
        n = noise.noise(v.co * (2.2 / r) + Vector((seed * 7.1, 0, 0)))
        v.co *= 1 + n * 0.34
        v.co.z *= squash
    bmesh.ops.translate(bm, verts=bm.verts, vec=(x, y, z))
    return mesh(bm, m, not flat)


def lathe(x, z, profile, m, y=0.0, seg=48, smooth=True, bevel=0.0, tilt=0.0):
    """Turn a profile of (radius, height) pairs round the vertical through (x, y, z)."""
    bm = bmesh.new()
    rings = []
    for r, h in profile:
        rings.append([bm.verts.new((max(r, 1e-4) * math.cos(TAU * i / seg), max(r, 1e-4) * math.sin(TAU * i / seg), h))
                      for i in range(seg)])
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            bm.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))
    if tilt:
        bmesh.ops.rotate(bm, verts=bm.verts, matrix=Matrix.Rotation(tilt, 3, 'Y'))
    bmesh.ops.translate(bm, verts=bm.verts, vec=(x, y, z))
    return mesh(bm, m, smooth, bevel)


def disc(x, z, r, m, y=0.0, d=0.1, bevel=0.02):
    """A round plate facing the camera."""
    return prism([(x + r * math.cos(TAU * i / 40), z + r * math.sin(TAU * i / 40)) for i in range(40)], m, y, d, bevel)


def crystal(x, z, w, h, m, y=0.0, lean=0.0, sides=6):
    bm = bmesh.new()
    rings = []
    for r, hh in ((w * 0.42, 0), (w * 0.5, h * 0.7)):
        rings.append([bm.verts.new((r * math.cos(TAU * i / sides + 0.3), r * math.sin(TAU * i / sides + 0.3), hh))
                      for i in range(sides)])
    tip = bm.verts.new((0, 0, h))
    a, b = rings
    for i in range(sides):
        j = (i + 1) % sides
        bm.faces.new((a[i], a[j], b[j], b[i]))
        bm.faces.new((b[i], b[j], tip))
    bm.faces.new(list(reversed(a)))
    bmesh.ops.rotate(bm, verts=bm.verts, matrix=Matrix.Rotation(lean, 3, 'Y'))
    bmesh.ops.translate(bm, verts=bm.verts, vec=(x, y, z))
    return mesh(bm, m, False, w * 0.03, 2)


def jewel(x, z, r, color, setting=None, y=0.0, glow=0.35):
    """A faceted stone facing the camera, in an optional metal collar."""
    bm = bmesh.new()
    n = 8
    rim = [bm.verts.new((x + r * math.cos(TAU * i / n), y, z + r * math.sin(TAU * i / n))) for i in range(n)]
    table = [bm.verts.new((x + r * 0.55 * math.cos(TAU * (i + 0.5) / n), y - r * 0.55,
                           z + r * 0.55 * math.sin(TAU * (i + 0.5) / n))) for i in range(n)]
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((rim[i], rim[j], table[i]))
        bm.faces.new((table[i], rim[j], table[j]))
    bm.faces.new(table)
    bm.faces.new(list(reversed(rim)))
    mesh(bm, gem(color, glow), False)
    if setting:
        flat_tube([(x + r * 1.12 * math.cos(TAU * i / 24), z + r * 1.12 * math.sin(TAU * i / 24)) for i in range(24)],
                  r * 0.2, setting, y - 0.01, True)


def leaf(x, z, length, angle, m, y=0.0, curl=0.25):
    bm = bmesh.new()
    pts = []
    n = 10
    for side in (1, -1):
        row = []
        for i in range(n + 1):
            t = i / n
            row.append(bm.verts.new((t * length, 0 if side > 0 else 0, side * math.sin(PI * t ** 0.8) * length * 0.3)))
        pts.append(row)
    mid = [bm.verts.new((i / n * length, -length * curl * math.sin(PI * i / n), 0)) for i in range(n + 1)]
    for i in range(n):
        for row in pts:
            try:
                bm.faces.new((row[i], row[i + 1], mid[i + 1], mid[i]))
            except ValueError:
                pass
    bmesh.ops.rotate(bm, verts=bm.verts, matrix=Matrix.Rotation(-angle, 3, 'Y'))
    bmesh.ops.translate(bm, verts=bm.verts, vec=(x, y, z))
    return mesh(bm, m, True)


def nail(x, z, r, m, y):
    ball(x, z, r, m, y, (1, 0.55, 1), 3)


def periodic(make, period):
    """Build once, then set linked copies one period to each side so the picture tiles."""
    before = set(bpy.context.scene.collection.objects)
    make()
    new = [o for o in bpy.context.scene.collection.objects if o not in before]
    for o in new:
        for k in (-1, 1):
            c = o.copy()
            c.location.x += k * period
            link(c)


def foliage(x, z, r, m, y=0.0, n=30, seed=0, size=0.16):
    rand = random.Random(seed)
    for _ in range(n):
        a, d = rand.uniform(0, TAU), math.sqrt(rand.random()) * r
        leaf(x + math.cos(a) * d, z + math.sin(a) * d * 0.8, size * rand.uniform(0.7, 1.3), a + rand.uniform(-1, 1), m,
             y - rand.uniform(0, r * 0.5))


def pot(x, z, w, h, m, y=0.0):
    lathe(x, z, [(0.01, 0), (w * 0.34, 0), (w * 0.47, h * 0.78), (w * 0.55, h * 0.78), (w * 0.55, h),
                 (w * 0.42, h), (w * 0.4, h * 0.86), (0.01, h * 0.86)], m, y, 40, True, h * 0.02)


# ------------------------------------------------------------------ palettes

# wall (dark, base, light), wainscot wood, frame wood, trim metal, mat field, bench wood, front wood, jewels
ERA = [
    # honey crate wood with deep teal paintwork: the warm workshop the player starts in
    dict(wall=('#6A3010', '#B46A22', '#E8A450'), wain=('#04363A', '#0E6C66', '#259E90'),
         frame=('#4C1E08', '#9A4E18', '#E08C38'), trim='#F2A62C', mat=('#06505C', '#12808C', '#2AAAB0'),
         bench=('#7A3A0C', '#D08A34', '#FFC974'), front=('#3A1806', '#7C3C14', '#B8682A'),
         jewels=('#FFB02E', '#FF6A4C', '#2FE0D0')),
    dict(wall=('#0C6074', '#1E9C9C', '#5ACCB4'), wain=('#702C08', '#B45A18', '#E8963C'),
         frame=('#6A2406', '#BE601A', '#F4A640'), trim='#FFB428', mat=('#7C0C24', '#C4243C', '#EA5058'),
         bench=('#8A3C08', '#E09030', '#FFCB74'), front=('#561A06', '#A8481A', '#DC7C2E'),
         jewels=('#FF4F6D', '#FFD23F', '#38E8FF')),
    dict(wall=('#04362E', '#0C7050', '#1CA870'), wain=('#360A0A', '#7C2C12', '#B8521E'),
         frame=('#3E0C0C', '#8C3616', '#CC5E28'), trim='#F7B524', mat=('#044C40', '#0A8466', '#1CB88C'),
         bench=('#541206', '#AC4C18', '#E8823C'), front=('#300806', '#6E2410', '#A8421C'),
         jewels=('#3CF0A0', '#FFD23F', '#FF6A5C')),
    dict(wall=('#043438', '#0A6A66', '#1E9C8C'), wain=('#3A0806', '#7C1C14', '#BC4430'),
         frame=('#440C04', '#94300E', '#D86428'), trim='#FFC232', mat=('#7A0C10', '#BC2420', '#E85440'),
         bench=('#42100A', '#8C2C18', '#D06038'), front=('#2A0604', '#5E1408', '#94301C'),
         jewels=('#FF5A4C', '#FFD23F', '#4FE0D0')),
    dict(wall=('#8FB8A8', '#D8E8D4', '#F4F8E8'), wain=('#8A3420', '#BC583C', '#E08A64'),
         frame=('#B0A488', '#EEE6CE', '#FFFDF2'), trim='#F0B830', mat=('#066458', '#10968A', '#3CC4AA'),
         bench=('#C4AE84', '#F0E2C4', '#B89060'), front=('#064630', '#1A8058', '#34B47C'),
         jewels=('#FF6FA8', '#FFD23F', '#4FC8FF')),
    dict(wall=('#02262C', '#07525A', '#14887E'), wain=('#021C22', '#0A4248', '#1A706C'),
         frame=('#8A5612', '#EAB448', '#FFF2B0'), trim='#F7C24E', mat=('#04484A', '#0A7A72', '#22B29E'),
         bench=('#042C30', '#0E5A58', '#54B4A0'), front=('#021A1E', '#063A3E', '#10605C'),
         jewels=('#FF7A5C', '#4FF0E0', '#FFD650')),
]


# ------------------------------------------------------------------ walls (8 x 5 units, bottom = bench)

T = 8.0


def panels(era, top, count, inset=True):
    """A wainscot: rail, raised panels and a skirting, from z = 0 up to `top`."""
    p = ERA[era]
    w = T / count
    upright = wood(*p['wain'], along='z', fine=11)
    across = wood(*p['wain'], along='x', fine=11)
    trim = gold(p['trim'], 0.25)
    for i in range(count):
        x = -T / 2 + w * (i + 0.5)
        box(x, top / 2, w * 1.0, top, upright, y=-0.1, d=0.2, bevel=0.01)
        if inset:
            box(x, top * 0.5, w * 0.74, top * 0.62, upright, y=-0.22, d=0.14, bevel=0.07)
            box(x, top * 0.5, w * 0.56, top * 0.42, upright, y=-0.3, d=0.1, bevel=0.05)
        box(x - w / 2, top / 2, 0.14, top, upright, y=-0.24, d=0.14, bevel=0.035)
        if era >= 2:
            for dx in (-1, 1):
                for dz in (-1, 1):
                    nail(x + dx * w * 0.33, top * 0.5 + dz * top * 0.27, 0.035, trim, -0.31)
    box(0, top, T, 0.17, across, y=-0.3, d=0.34, bevel=0.05)
    box(0, top - 0.14, T, 0.05, trim if era >= 1 else across, y=-0.34, d=0.1, bevel=0.02)
    box(0, 0.12, T, 0.24, across, y=-0.3, d=0.22, bevel=0.05)


def saw(x, z, m, handle, ang=0.0, y=-0.3):
    def rot(px, pz):
        return (x + px * math.cos(ang) - pz * math.sin(ang), z + px * math.sin(ang) + pz * math.cos(ang))
    teeth = [rot(-0.09, -0.75), rot(0.06, -0.75)]
    n = 14
    for i in range(n):
        t = i / n
        teeth.append(rot(0.06 + 0.2 * t + 0.045, -0.75 + 1.1 * t + 0.035))
        teeth.append(rot(0.06 + 0.2 * (t + 1 / n), -0.75 + 1.1 * (t + 1 / n)))
    teeth += [rot(-0.2, 0.35)]
    prism(teeth, m, y, 0.04, 0.008)
    prism([rot(-0.24, 0.33), rot(0.3, 0.33), rot(0.24, 0.72), rot(-0.12, 0.78)], handle, y - 0.03, 0.12, 0.05)
    disc(*rot(0.03, 0.55), 0.09, mat('#2A0C10'), y - 0.1, 0.03)


def hung_hammer(x, z, head, handle, y=-0.3):
    tube([(x, y, z - 0.75), (x, y, z + 0.25)], 0.065, handle)
    box(x, z + 0.3, 0.55, 0.24, head, y=y - 0.02, d=0.24, bevel=0.07)


def chisel(x, z, m, handle, y=-0.3):
    tube([(x, y, z - 0.55), (x, y, z)], 0.035, m)
    lathe(x, z, [(0.01, 0), (0.07, 0.04), (0.09, 0.24), (0.06, 0.38), (0.01, 0.4)], handle, y)
    lathe(x, z, [(0.072, -0.01), (0.072, 0.05)], gold(), y)


def lantern_niche(era, x, z):
    """An arched recess with a glowing crystal in it (the hall)."""
    g = gold()
    arch = [(x - 0.55, z), (x - 0.55, z + 1.3)] + [
        (x - 0.55 * math.cos(PI * i / 12), z + 1.3 + 0.55 * math.sin(PI * i / 12)) for i in range(1, 12)
    ] + [(x + 0.55, z + 1.3), (x + 0.55, z)]
    prism(arch, mat('#021A1E', rough=0.6), -0.06, 0.06, 0.01)
    flat_tube(arch, 0.07, g, -0.18, True)
    color = ERA[era]['jewels'][0 if x < 0 else 1]
    crystal(x, z + 0.34, 0.34, 1.05, gem(color, 0.9), y=-0.24, lean=0.02)
    crystal(x - 0.2, z + 0.3, 0.22, 0.62, gem(color, 0.7), y=-0.22, lean=-0.4)
    crystal(x + 0.2, z + 0.3, 0.22, 0.56, gem(color, 0.7), y=-0.22, lean=0.42)
    lathe(x, z + 0.06, [(0.01, 0), (0.4, 0), (0.42, 0.08), (0.2, 0.16), (0.34, 0.32), (0.01, 0.32)], g, -0.22)
    point((x, -0.8, z + 0.9), 14, lin(color)[:3], 0.3)


def wall_crate():
    p = ERA[0]
    rand = random.Random(3)
    planks = [wood(*p['wall'], along='z', fine=f) for f in (9, 11, 13)]
    tints = wood('#06383A', '#12756C', '#2FA898', along='z', fine=10)
    iron = mat('#4E4036', rough=0.38, metal=0.9)
    n = 13
    w = T / n
    for i in range(n):
        x = -T / 2 + w * (i + 0.5)
        m = tints if i % 5 == 2 else planks[i % 3]
        split = rand.uniform(1.6, 4.0)
        gap = 0.035
        for z0, z1 in ((0, split - gap), (split + gap, 5.4)):
            jag = rand.uniform(-0.09, 0.09)
            prism([(x - w / 2 + 0.02, z0), (x + w / 2 - 0.02, z0 + jag * 0.3), (x + w / 2 - 0.028, z1 + jag),
                   (x + 0.05, z1 - abs(jag)), (x - w / 2 + 0.03, z1 - jag)], m, -rand.uniform(0, 0.06), 0.16, 0.035)
        for z in (split - 0.2, split + 0.2):
            nail(x - w * 0.22, z, 0.035, iron, -0.14)
            nail(x + w * 0.22, z, 0.035, iron, -0.14)
    box(0, 0, T, 6, mat('#1C0C04', rough=0.9), y=0.16, d=0.1)
    rail = wood(*p['frame'], along='x', fine=9)
    for z in (1.5, 4.25):
        box(0, z, T, 0.3, rail, y=-0.22, d=0.2, bevel=0.06)
        for i in range(n):
            nail(-T / 2 + w * (i + 0.5), z, 0.055, iron, -0.34)
    for x0 in (-3.9, 1.9):
        box(x0 + 0.85, 2.85, 0.2, 3.2, rail, y=-0.18, d=0.12, rot=0.62, bevel=0.05)
    # stacked crates and a sack along the floor
    crate = wood('#6A2A10', '#B8682C', '#E8A456', along='x', fine=10)
    edge = wood('#40140C', '#8A3E1C', '#C06C30', along='z', fine=10)

    def box_crate(x, z, s):
        for k in range(3):
            box(x, z + s * (k + 0.5) / 3, s, s / 3 - 0.03, crate, y=-0.6, d=0.5, bevel=0.03)
        for dx in (-1, 1):
            box(x + dx * s * 0.43, z + s / 2, s * 0.14, s, edge, y=-0.88, d=0.08, bevel=0.02)
            for dz in (0.12, 0.88):
                nail(x + dx * s * 0.43, z + s * dz, 0.04, iron, -0.93)
        box(x, z + s / 2, s * 1.05, s * 0.1, edge, y=-0.87, d=0.06, rot=0.7, bevel=0.02)

    box_crate(-3.1, 0.0, 1.15)
    box_crate(3.35, 0.0, 0.95)
    box_crate(3.15, 0.96, 0.6)
    burlap = velvet('#7A4A24', '#B8804A', '#E0B070')
    lathe(-2.1, 0, [(0.01, 0), (0.4, 0.04), (0.46, 0.3), (0.3, 0.68), (0.1, 0.76), (0.17, 0.95), (0.01, 0.9)], burlap, -0.55)
    flat_tube([(-2.24, 0.74), (-2.1, 0.71), (-1.96, 0.75)], 0.035, mat('#5A2A10'), -0.75)
    for i, (dx, dz) in enumerate(((0, 0), (0.26, -0.02), (0.12, 0.17))):
        rock(-3.2 + dx, 1.25 + dz, 0.17, stone('#3E342C', '#8A7A68', '#C4B49C'), -0.6, seed=i + 2)
    # a coil of rope and a pick on the wall
    rope = velvet('#8A5A20', '#C89850', '#ECC880')
    for k in range(5):
        r = 0.5 - k * 0.035
        flat_tube([(3.05 + r * math.cos(TAU * i / 30) + k * 0.012, 2.9 + r * 1.1 * math.sin(TAU * i / 30) - k * 0.02)
                   for i in range(30)], 0.038, rope, -0.3 - k * 0.025, True, True)
    nail(3.05, 3.45, 0.08, iron, -0.45)
    tube([(-3.35, -0.3, 1.9), (-2.6, -0.3, 3.7)], 0.07, wood('#4A1A08', '#9A4C20', '#D08040', along='z'))
    flat_tube([(-3.2, 3.55), (-2.85, 3.82), (-2.6, 3.72), (-2.2, 3.62), (-2.0, 3.3)], 0.075, iron, -0.36, False, True)


def wall_oak():
    p = ERA[1]
    box(0, 2.6, T, 5.8, plaster(*p['wall']), y=0.12, d=0.2)
    panels(1, 1.55, 8)
    beam = wood(*p['frame'], along='x', fine=9)
    brass = gold(p['trim'], 0.24)
    steel = mat('#C8D4E8', rough=0.22, metal=1.0)
    grip = wood('#7A1C10', '#C43A24', '#F06A40', along='z', fine=8)
    ash = wood('#8A4A14', '#D08A34', '#F4BC64', along='z', fine=10)
    # a tool rail at the flanks
    for x0, x1 in ((-3.95, -2.05), (1.95, 3.95)):
        box((x0 + x1) / 2, 3.9, x1 - x0, 0.22, beam, y=-0.24, d=0.16, bevel=0.05)
        for x in (x0 + 0.12, x1 - 0.12):
            nail(x, 3.9, 0.06, brass, -0.34)
    saw(-3.35, 3.05, steel, ash, 0.08)
    hung_hammer(-2.55, 3.35, steel, grip)
    for i, x in enumerate((2.45, 2.85, 3.25)):
        chisel(x, 3.3 - i * 0.04, steel, [grip, ash, grip][i])
    hung_hammer(3.7, 3.35, brass, ash)
    for x in (2.45, 2.85, 3.25, 3.7, -2.55, -3.35):
        nail(x, 3.92, 0.045, brass, -0.4)
    # plank shelf low on the wall with paint pots
    for x, c in ((-3.45, '#E8423C'), (-2.9, '#FFC02A'), (2.55, '#2C6CD8'), (3.15, '#8A3CC8')):
        lathe(x, 1.66, [(0.01, 0), (0.22, 0), (0.24, 0.05), (0.24, 0.4), (0.18, 0.46), (0.01, 0.46)], mat(c, 0.2, coat=0.6), -0.42)
        lathe(x, 2.12, [(0.01, 0), (0.19, 0), (0.19, 0.08), (0.01, 0.09)], brass, -0.42)
    # brick patch where the plaster fell away
    brick = stone('#8A2C20', '#C8543A', '#EC8860', 5)
    for row in range(4):
        for col in range(3):
            if (row, col) in ((3, 0), (0, 2)):
                continue
            box(-1.6 + col * 0.46 + (row % 2) * 0.2, 4.4 + row * 0.22, 0.42, 0.18, brick, y=-0.02, d=0.14, bevel=0.04)
    for z in (4.95,):
        box(0, z, T, 0.34, beam, y=-0.2, d=0.3, bevel=0.07)


def wall_brass():
    p = ERA[2]
    n = 20
    w = T / n
    boards = [wood(*p['wall'], along='z', fine=8, rough=0.32, coat=0.5) for _ in range(2)]
    for i in range(n):
        x = -T / 2 + w * (i + 0.5)
        box(x, 2.8, w - 0.02, 5.6, boards[i % 2], y=0, d=0.2, bevel=0.07)
    box(0, 2.8, T, 5.8, mat('#021C18', 0.9), y=0.16, d=0.1)
    panels(2, 1.6, 6)
    brass = gold(p['trim'], 0.18)
    dull = gold('#C88A24', 0.36)
    # brass pipes with collars
    for z, r in ((4.55, 0.1), (4.22, 0.055)):
        tube([(-4.4, -0.3, z), (4.4, -0.3, z)], r, brass)
        for x in (-3.3, -1.1, 1.1, 3.3):
            tube([(x - 0.09, -0.3, z), (x + 0.09, -0.3, z)], r * 1.45, dull)
    for x in (-3.55, 3.55):
        tube([(x, -0.3, 4.55), (x, -0.3, 1.7)], 0.085, brass)
        for z in (1.95, 3.0, 4.0):
            tube([(x, -0.3, z - 0.07), (x, -0.3, z + 0.07)], 0.125, dull)
        disc(x, 3.0, 0.26, brass, -0.46, 0.1, 0.03)
        disc(x, 3.0, 0.19, mat('#FFF6DC', 0.25, coat=0.6), -0.53, 0.04, 0.01)
        tube([(x, -0.58, 3.0), (x + 0.11, -0.58, 3.1)], 0.016, mat('#B01818'))

    def gear(x, z, r, teeth, m, y):
        pts = []
        for i in range(teeth * 4):
            a = TAU * i / (teeth * 4)
            rr = r if i % 4 < 2 else r * 0.82
            pts.append((x + rr * math.cos(a), z + rr * math.sin(a)))
        prism(pts, m, y, 0.09, 0.018)
        disc(x, z, r * 0.5, dull, y - 0.06, 0.05)
        disc(x, z, r * 0.18, brass, y - 0.11, 0.06)

    gear(-2.6, 3.2, 0.5, 12, brass, -0.24)
    gear(-2.0, 2.55, 0.3, 9, dull, -0.2)
    gear(2.45, 2.7, 0.42, 11, brass, -0.24)
    gear(2.9, 3.3, 0.24, 8, dull, -0.2)
    for x in (-3.95 + i * 0.44 for i in range(19)):
        nail(x, 4.92, 0.05, brass, -0.3)
    box(0, 4.92, T, 0.26, wood(*p['frame'], along='x'), y=-0.14, d=0.22, bevel=0.06)


def wall_velvet():
    p = ERA[3]
    box(0, 2.8, T, 5.8, velvet(*p['wall']), y=0.12, d=0.2)
    raised = rig.material('damask', '#28B4A0', metal=0.45, rough=0.34)
    dim = gold('#B88A3C', 0.4)
    dx, dz = 1.0, 1.24
    for row in range(5):
        for col in range(-4, 5):
            x = col * dx + (0.5 if row % 2 else 0)
            if x > 3.95 or x < -4.05:
                continue
            z = 1.4 + row * dz * 0.72
            for k in range(4):
                a = PI / 2 * k + PI / 2
                leaf(x, z, 0.3 if k % 2 == 0 else 0.21, a, raised, -0.02, 0.12)
            jewel_r = 0.055
            ball(x, z, jewel_r, dim, -0.06, sub=2)
            for s in (-1, 1):
                flat_tube([(x, z + 0.36), (x + s * 0.3, z + 0.24), (x + s * 0.4, z + 0.02)], 0.016, raised, -0.01, False, True)
    panels(3, 1.6, 6)
    g = gold(p['trim'], 0.2)
    wine = wood(*p['wain'], along='z', fine=8)
    for x in (-3.4, 3.4):
        box(x, 3.3, 0.5, 3.6, wine, y=-0.18, d=0.22, bevel=0.06)
        for d in (-0.13, 0.13):
            box(x + d, 3.3, 0.06, 3.2, g, y=-0.32, d=0.06, bevel=0.02)
        box(x, 5.0, 0.76, 0.24, g, y=-0.34, d=0.2, bevel=0.07)
        box(x, 1.82, 0.72, 0.22, g, y=-0.34, d=0.2, bevel=0.06)
        jewel(x, 4.55, 0.14, p['jewels'][0 if x < 0 else 2], g, -0.36)
    # gilded display frames with cut stones
    for x, z, c in ((-2.4, 3.0, '#FF3D7F'), (2.45, 3.35, '#4FD6FF')):
        ring = [(x + 0.44 * math.cos(TAU * i / 32), z + 0.56 * math.sin(TAU * i / 32)) for i in range(32)]
        prism(ring, velvet('#12022C', '#2A0850', '#481078'), -0.1, 0.08, 0.02)
        flat_tube(ring, 0.085, g, -0.2, True)
        flat_tube([(x + 0.56 * math.cos(TAU * i / 32), z + 0.68 * math.sin(TAU * i / 32)) for i in range(32)], 0.03, g,
                  -0.14, True)
        ball(x, z + 0.72, 0.09, g, -0.2)
        jewel(x, z, 0.24, c, g, -0.2, 0.55)
    box(0, 5.12, T, 0.2, g, y=-0.2, d=0.18, bevel=0.06)


def wall_garden():
    p = ERA[4]
    iron = mat('#F6F0DC', 0.32, coat=0.5)
    brick = [stone(*p['wain'], 4), stone('#7A2A20', '#A84430', '#D0705A', 4)]
    leaves = [mat(c, 0.38, coat=0.4) for c in ('#1F7A3C', '#3CA848', '#80D04C', '#1C6048')]
    # sky and soft treetops behind the glass
    sky = [('#4AB6F0', 4.6), ('#7CCDF4', 3.6), ('#B4E6F4', 2.8), ('#E8F6E0', 2.1)]
    z0 = 1.0
    for c, z1 in reversed(sky):
        box(0, (z0 + z1) / 2, T, z1 - z0 + 0.4, glow_mat(c, 0.92), y=1.5, d=0.05, bevel=0)
        z0 = z1
    box(0, 5.1, T, 1.2, glow_mat('#38A0E8', 0.92), y=1.5, d=0.05)
    rand = random.Random(9)
    for i in range(34):
        x = -T / 2 + i * T / 34 + rand.uniform(-0.1, 0.1)
        rock(x, rand.uniform(1.3, 2.1), rand.uniform(0.35, 0.65), glow_mat(['#5CB878', '#7CCC80', '#98D888'][i % 3], 0.55),
             1.0 + rand.uniform(0, 0.3), seed=i, squash=1.1)
    for x in (-2.7, 0.7, 2.9):
        for dx, dz, r in ((0, 0, 0.3), (0.33, -0.05, 0.22), (-0.33, -0.06, 0.2)):
            ball(x + dx, 3.9 + dz, r, glow_mat('#FFFFFF', 0.95), 1.2, (1, 0.3, 0.75))
    # white iron frame: uprights, arches, transoms
    w = T / 5
    for i in range(5):
        x = -T / 2 + w * i
        tube([(x + w / 2, 0, 1.3), (x + w / 2, 0, 5.4)], 0.045, iron)
        tube([(x, -0.05, 1.3), (x, -0.05, 3.85)], 0.085, iron)
        arch = [(x + w / 2 - w / 2 * math.cos(PI * k / 16), 3.85 + w / 2 * 0.8 * math.sin(PI * k / 16)) for k in range(17)]
        flat_tube(arch, 0.07, iron, -0.05)
        flat_tube([(px * 0.55 + (x + w / 2) * 0.45, 3.85 + (pz - 3.85) * 0.55) for px, pz in arch], 0.035, iron, 0)
        flat_tube([(x + w * 0.2 + 0.16 * math.cos(TAU * k / 16), 4.72 + 0.16 * math.sin(TAU * k / 16)) for k in range(16)],
                  0.02, iron, 0, True)
        lathe(x, 3.83, [(0.01, 0), (0.14, 0), (0.16, 0.08), (0.01, 0.12)], gold(), -0.08)
    for z in (2.75, 3.85):
        tube([(-4.4, -0.04, z), (4.4, -0.04, z)], 0.05, iron)
    tube([(-4.4, -0.05, 5.05), (4.4, -0.05, 5.05)], 0.1, iron)
    # low brick wall with a stone cap
    for row in range(5):
        for col in range(11):
            x = -T / 2 + (col + 0.5) * T / 11 + (T / 22 if row % 2 else 0)
            x = x - T if x > T / 2 else x
            box(x, 0.13 + row * 0.26, T / 11 - 0.045, 0.22, brick[(row + col) % 2], y=-0.12, d=0.2, bevel=0.045)
    box(0, 0.7, T, 1.45, mat('#E8D8B8', 0.8), y=0.04, d=0.1)
    box(0, 1.4, T, 0.2, marble('#F4ECD8', '#D8C8A8', '#A88C64'), y=-0.26, d=0.4, bevel=0.07)
    # terracotta pots full of leaves and blooms
    terra = stone('#9A3C1C', '#D86830', '#F89858', 6)
    for k, (x, s, bloom) in enumerate(((-3.45, 1.0, '#FF4C90'), (-2.55, 0.72, '#FFC82A'), (2.6, 0.8, '#B05CFF'),
                                       (3.45, 1.1, '#FF5C48'))):
        pot(x, 1.5, 0.7 * s, 0.6 * s, terra, -0.5)
        foliage(x, 1.5 + 0.95 * s, 0.5 * s, leaves[k % 3], -0.45, 46, k, 0.3 * s)
        r = random.Random(k)
        for _ in range(6):
            bx, bz = x + r.uniform(-0.4, 0.4) * s, 1.5 + (0.95 + r.uniform(-0.3, 0.45)) * s
            for i in range(5):
                leaf(bx, bz, 0.12 * s, TAU * i / 5, mat(bloom, 0.35, emit=bloom, es=0.1), -0.95)
            ball(bx, bz, 0.035 * s, gold(), -1.0, sub=2)
    # hanging greenery along the top
    for i in range(90):
        x = rand.uniform(-4, 4)
        drop = abs(math.sin(x * 2.4)) ** 3
        leaf(x, 5.1 - rand.random() * (0.25 + drop * 1.0), rand.uniform(0.18, 0.3), rand.uniform(-2.6, -0.5),
             leaves[i % 4], -0.3 - rand.random() * 0.2)


def wall_hall():
    p = ERA[5]
    w = T / 6
    slabs = [marble(p['wall'][1], p['wall'][0], '#4FC0B0', 0.14), marble('#083C44', '#042A32', '#2C948C', 0.14)]
    g = gold(p['trim'], 0.16)
    for i in range(6):
        for row in range(3):
            box(-T / 2 + w * (i + 0.5), 1.0 + row * 1.7, w - 0.02, 1.68, slabs[(i + row) % 2], y=0, d=0.2, bevel=0.04)
    for row in range(4):
        box(0, 0.15 + row * 1.7, T, 0.045, g, y=-0.12, d=0.06, bevel=0.015)
    for i in range(7):
        for row in range(3):
            x, z = -T / 2 + w * i, 1.85 + row * 1.7
            if i == 6:
                continue
            prism([(x, z - 0.14), (x + 0.1, z), (x, z + 0.14), (x - 0.1, z)], g, -0.14, 0.06, 0.015)
    panels(5, 1.35, 6)
    # fluted columns with gilded capitals
    stem = marble('#2C9C90', '#14645E', '#E0FFF4', 0.12)
    for x in (-3.55, 3.55):
        lathe(x, 1.35, [(0.3, 0), (0.3, 3.3)], stem, -0.35)
        for k in range(-2, 3):
            tube([(x + k * 0.11, -0.66 + abs(k) * 0.04, 1.55), (x + k * 0.11, -0.66 + abs(k) * 0.04, 4.5)], 0.028, stem)
        lathe(x, 1.35, [(0.01, -0.02), (0.44, 0), (0.44, 0.14), (0.32, 0.26), (0.01, 0.26)], g, -0.35)
        lathe(x, 4.55, [(0.01, 0), (0.3, 0), (0.46, 0.24), (0.46, 0.38), (0.01, 0.38)], g, -0.35)
        jewel(x, 4.74, 0.11, p['jewels'][1], g, -0.84)
    lantern_niche(5, -2.35, 2.0)
    lantern_niche(5, 2.35, 2.0)
    # arched mouldings overhead
    for x in (-2.35, 0, 2.35):
        flat_tube([(x - 1.1 * math.cos(PI * i / 20), 4.3 + 0.8 * math.sin(PI * i / 20)) for i in range(21)], 0.05, g, -0.16)
        jewel(x, 5.1, 0.12, p['jewels'][0], g, -0.22)


WALLS = [wall_crate, wall_oak, wall_brass, wall_velvet, wall_garden, wall_hall]


def wall(era):
    reset(tilt=7, ambient=[0.42, 0.5, 0.45, 0.42, 0.62, 0.45][era], samples=24, key=[2.4, 2.5, 2.4, 2.3, 2.2, 2.2][era])
    periodic(WALLS[era], T)
    render(f'wall-{era}', -4, 4, 0, 5, 760, quality=74, soft=0.4, opaque=True)


# ------------------------------------------------------------------ views through the window (1 x 1.2)

def sky_bands(stops):
    """Flat emissive strips far back; `stops` run from the top down as colours."""
    n = 56
    for i in range(n):
        t = i / (n - 1) * (len(stops) - 1)
        k = min(int(t), len(stops) - 2)
        a, b = lin(stops[k]), lin(stops[k + 1])
        f = t - k
        c = tuple(a[j] + (b[j] - a[j]) * f for j in range(3)) + (1.0,)
        m = bpy.data.materials.new('sky')
        m.use_nodes = True
        nodes = m.node_tree.nodes
        em = nodes.new('ShaderNodeEmission')
        em.inputs['Color'].default_value = c
        m.node_tree.links.new(em.outputs[0], nodes['Material Output'].inputs['Surface'])
        obj = box(0.5, 1.2 - (i + 0.5) * 1.3 / n, 1.3, 1.3 / n + 0.012, m, y=2.0, d=0.02, bevel=0)
        obj.visible_shadow = False


def house(x, z, w, h, wall_c, roof_c, y=0.0, lit=True):
    box(x, z + h / 2, w, h, stone(wall_c[0], wall_c[1], wall_c[2], 14), y=y, d=0.18, bevel=0.01)
    prism([(x - w * 0.62, z + h), (x + w * 0.62, z + h), (x, z + h + w * 0.55)], stone(roof_c[0], roof_c[1], roof_c[2], 24),
          y - 0.03, 0.22, 0.012)
    if lit:
        for dx in (-0.2, 0.2):
            box(x + dx * w, z + h * 0.62, w * 0.17, h * 0.2, glow_mat('#FFD060', 1.5), y=y - 0.1, d=0.02, bevel=0.006)


def tree(x, z, r, m, y=0.0):
    tube([(x, y, z), (x, y, z + r)], r * 0.14, mat('#6B3418'))
    for dx, dz, k in ((0, 1.5, 0.75), (-0.55, 1.15, 0.55), (0.55, 1.15, 0.55)):
        rock(x + dx * r, z + dz * r, r * k, m, y, seed=int(x * 90 + dx * 7) % 40, squash=1.0)


def hillside(z, amp, phase, m, y):
    pts = [(-0.05, -0.1)] + [(-0.05 + 1.1 * i / 24, z + amp * math.sin(i * 0.3 + phase)) for i in range(25)] + [(1.05, -0.1)]
    prism(pts, m, y, 0.15, 0.03)


def view(era):
    reset(tilt=0, ambient=0.6, samples=24, key=2.2, rims=False)
    if era == 0:
        sky_bands(['#14667A', '#4AA69A', '#F4C878', '#FF9C4A', '#FFD888'])
        disc(0.68, 0.42, 0.1, glow_mat('#FFE6A0', 1.3), 1.5, 0.02)
        house(0.17, 0.0, 0.34, 0.3, ('#0C2E30', '#17464A', '#27665E'), ('#06201E', '#0E3634', '#1C524A'))
        house(0.52, -0.05, 0.28, 0.2, ('#08262A', '#103A3E', '#1C5450'), ('#041A1C', '#0A2C2C', '#144440'), 0.3, False)
        house(0.83, 0.0, 0.3, 0.25, ('#0C2E30', '#17464A', '#27665E'), ('#4A1C08', '#7C340E', '#AC541C'))
        box(0.83 + 0.0, 0.42, 0.07, 0.2, stone('#40101C', '#70242C', '#9C4040', 20), y=0.05, d=0.08, bevel=0.01)
    elif era == 1:
        sky_bands(['#2C90E8', '#6CC0F4', '#B8E8F8', '#FFF0C0'])
        disc(0.22, 0.98, 0.09, glow_mat('#FFF8C8', 1.3), 1.5, 0.02)
        for x, z, s in ((0.66, 0.98, 1.0), (0.3, 0.72, 0.6)):
            for dx, r in ((0, 0.075), (0.09, 0.055), (-0.09, 0.05)):
                ball(x + dx * s, z, r * s, glow_mat('#FFFFFF', 0.92), 1.4, (1, 0.4, 0.8))
        hillside(0.46, 0.08, 0.6, mat('#8CD85C', 0.75), 0.9)
        hillside(0.3, 0.09, 3.4, mat('#4CB040', 0.75), 0.5)
        tree(0.74, 0.26, 0.13, stone('#146428', '#28903C', '#58C050', 16), 0.2)
        tree(0.2, 0.34, 0.075, stone('#146428', '#28903C', '#58C050', 20), 0.6)
        hillside(0.09, 0.05, 1.8, mat('#2C8C34', 0.8), 0)
        house(0.3, 0.1, 0.17, 0.11, ('#C8A888', '#F0DCC0', '#FFF4E0'), ('#8A2418', '#C8402C', '#E87050'), -0.15, False)
    elif era == 2:
        sky_bands(['#3C78C8', '#8CB4DC', '#FFD498', '#FFA454'])
        rand = random.Random(8)
        for row, (z, cols) in enumerate(((0.26, ('#8C4A34', '#B86C4C', '#D89068')), (0.04, ('#4A241C', '#70382A', '#96523C')))):
            x = -0.05
            while x < 1.05:
                w = rand.uniform(0.15, 0.25)
                house(x + w / 2, -0.05, w, z + rand.uniform(0.02, 0.14), cols,
                      ('#5A1C24', '#9C3830', '#CC6048'), 0.5 - row * 0.5, rand.random() < 0.6)
                x += w
        box(0.76, 0.33, 0.14, 0.66, stone('#7C3C2C', '#B06A50', '#D89478', 14), y=-0.2, d=0.12, bevel=0.01)
        prism([(0.67, 0.66), (0.85, 0.66), (0.76, 0.86)], gold('#2C9A8C', 0.35), -0.22, 0.15, 0.01)
        disc(0.76, 0.56, 0.052, glow_mat('#FFF2C0', 1.2), -0.29, 0.02)
        flat_tube([(0.76, 0.6), (0.76, 0.56), (0.79, 0.555)], 0.007, mat('#3A1808'), -0.32)
        ball(0.76, 0.875, 0.018, gold(), -0.22)
    elif era == 3:
        sky_bands(['#031822', '#08323E', '#125A60', '#3C9084'])
        rand = random.Random(12)
        for _ in range(46):
            ball(rand.random(), rand.uniform(0.45, 1.18), rand.uniform(0.004, 0.009), glow_mat('#FFF4E0', 1.6), 1.8, sub=2)
        ball(0.7, 0.9, 0.125, mat('#FFF8DC', 0.6, emit='#FFF0C0', es=0.55), 1.2, (1, 0.6, 1))
        for dx, dz, r in ((-0.04, 0.03, 0.028), (0.045, -0.045, 0.022), (0.05, 0.05, 0.014), (-0.03, -0.06, 0.012)):
            ball(0.7 + dx, 0.9 + dz, r, mat('#C8C0AC', 0.7, emit='#C8C0AC', es=0.45), 1.1, (1, 0.25, 1), 3)
        point((0.4, -0.2, 1.2), 3, (0.6, 0.7, 1.0))
        hillside(0.36, 0.12, 2.2, stone('#08343A', '#12565A', '#24807A', 7), 0.7)
        hillside(0.19, 0.08, 4.4, mat('#062A2E', 0.8), 0.3)
        for i in range(9):
            x = 0.04 + i * 0.115
            h = 0.12 + (i * 37 % 5) * 0.025
            for k in range(3):
                prism([(x - 0.06 + k * 0.012, 0.05 + k * h * 0.28), (x + 0.06 - k * 0.012, 0.05 + k * h * 0.28),
                       (x, 0.05 + k * h * 0.28 + h * 0.55)], mat('#04181C', 0.9), 0, 0.05, 0.005)
    elif era == 4:
        sky_bands(['#3CA0E8', '#8CD0F4', '#CCF0EC', '#FFF4C8'])
        hillside(0.52, 0.06, 1.1, mat('#98D890', 0.8), 0.9)
        hillside(0.37, 0.045, 4.0, mat('#54B45C', 0.8), 0.6)
        hedge = stone('#105C30', '#1E8444', '#40B058', 30)
        for x in (0.15, 0.85):
            tube([(x, 0.2, 0.08), (x, 0.2, 0.5)], 0.015, mat('#6B3418'))
            rock(x, 0.35, 0.11, hedge, 0.2, seed=2, squash=1.0)
            rock(x, 0.54, 0.078, hedge, 0.2, seed=5, squash=1.0)
        hillside(0.14, 0.012, 2, mat('#2C8C48', 0.85), 0.2)
        stonem = marble('#F4F0E4', '#D0CCC0', '#A8A090')
        # fountain, its bowl where the canvas throws the drops from
        lathe(0.5, 0.12, [(0.01, 0), (0.2, 0), (0.22, 0.09), (0.18, 0.1), (0.04, 0.12), (0.035, 0.24), (0.11, 0.28),
                          (0.1, 0.31), (0.02, 0.32), (0.015, 0.38), (0.01, 0.39)], stonem, -0.1)
        for d in (-1, 1):
            flat_tube([(0.5, 0.5), (0.5 + d * 0.08, 0.53), (0.5 + d * 0.13, 0.4), (0.5 + d * 0.15, 0.22)], 0.007,
                      glow_mat('#E4FAFF', 0.9), -0.2, False, True)
        rand = random.Random(31)
        for i in range(44):
            ball(rand.random(), rand.uniform(0.01, 0.13), rand.uniform(0.012, 0.024),
                 mat(['#FF5C94', '#FFD02C', '#FFFFFF'][i % 3], 0.4, emit=['#FF5C94', '#FFD02C', '#FFFFFF'][i % 3], es=0.2), -0.15, sub=2)
    else:
        sky_bands(['#02121A', '#062E3C', '#0E5662', '#E0A860'])
        rand = random.Random(14)
        for _ in range(60):
            ball(rand.random(), rand.uniform(0.35, 1.18), rand.uniform(0.003, 0.009),
                 glow_mat(['#FFFFFF', '#B0F4FF', '#FFD0F4'][_ % 3], 1.8), 1.8, sub=2)
        for i, (x, w, h, c) in enumerate(((0.08, 0.2, 0.38, '#2CC8B0'), (0.3, 0.14, 0.24, '#38C8F0'), (0.55, 0.24, 0.52, '#F0A038'),
                                          (0.74, 0.14, 0.26, '#FF6A58'), (0.92, 0.22, 0.42, '#48B0F8'))):
            crystal(x, -0.02, w, h, gem(c, 0.3), y=0.3 + (i % 2) * 0.2, lean=(i % 3 - 1) * 0.12)
        hillside(0.07, 0.03, 1.0, stone('#032428', '#074044', '#12665E', 12), 0)
    render(f'view-{era}', 0, 1, 0, 1.2, 190, quality=76, soft=0.5, opaque=True)


# ------------------------------------------------------------------ window frames (glass 1 x 1.2)

GW, GH = 1.0, 1.2


def glass_outline(era, grow=0.0):
    """The same outline as glassPath() in bgArt.ts, but z up with the sill at 0. Open at the bottom."""
    x, w, h = -grow, GW + grow * 2, GH + grow * 2
    bottom = -grow
    top = bottom + h
    if era < 2:
        return [(x, bottom), (x, top), (x + w, top), (x + w, bottom)]
    rise = min(w * 0.5, h * 0.42)
    pts = [(x, bottom)]

    def bez(p0, p1, p2, p3, n=14):
        out = []
        for i in range(n + 1):
            t = i / n
            out.append(tuple((1 - t) ** 3 * p0[k] + 3 * (1 - t) ** 2 * t * p1[k] + 3 * (1 - t) * t * t * p2[k] + t ** 3 * p3[k]
                             for k in (0, 1)))
        return out

    spring = top - rise
    if era == 5:
        pts += bez((x, spring), (x, top - rise * 0.45), (x + w * 0.3, top - rise * 0.22), (x + w / 2, top))
        pts += bez((x + w / 2, top), (x + w * 0.7, top - rise * 0.22), (x + w, top - rise * 0.45), (x + w, spring))[1:]
    else:
        pts += [(x + w / 2 - w / 2 * math.cos(PI * i / 28), spring + rise * math.sin(PI * i / 28)) for i in range(29)]
    pts.append((x + w, bottom))
    return pts


def window(era):
    reset(tilt=5, ambient=0.6, samples=32, key=2.6)
    p = ERA[era]
    g = gold(p['trim'], 0.2)
    timber = wood(*p['frame'], along='z', fine=14)
    across = wood(*p['frame'], along='x', fine=14)
    iron = mat('#F6F0DC', 0.3, coat=0.5)
    surround = [timber, timber, g, g, iron, g][era]
    fw = 0.1
    mid_line = glass_outline(era, fw / 2)
    closed = mid_line + [mid_line[0]]
    if era < 2:
        for a, b in zip(closed, closed[1:]):
            horiz = abs(a[1] - b[1]) < 0.01
            box((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, abs(a[0] - b[0]) + fw if horiz else fw,
                fw if horiz else abs(a[1] - b[1]) + fw, across if horiz else timber, y=-0.05 - (0.01 if horiz else 0), d=0.16,
                bevel=0.028)
        for x, z in ((-fw / 2, -fw / 2), (GW + fw / 2, -fw / 2), (-fw / 2, GH + fw / 2), (GW + fw / 2, GH + fw / 2)):
            nail(x, z, 0.026, mat('#4E4036', 0.35, metal=0.9), -0.15)
    else:
        flat_tube(closed, fw * 0.55, surround, -0.05, True)
        flat_tube(glass_outline(era, fw), fw * 0.22, timber if era != 4 else g, -0.09)
        flat_tube(glass_outline(era, 0.012), fw * 0.16, g, -0.1)
    # glazing bars
    bar = [timber, timber, g, g, iron, g][era]
    r = 0.022 if era < 2 else 0.015
    hz = GH * (0.54 if era < 2 else 1 - min(0.42, GW * 0.5 / GH))
    flat_tube([(0.5, 0), (0.5, GH if era < 2 else hz)], r, bar, 0)
    flat_tube([(0, hz), (GW, hz)], r, bar, -0.005)
    if era >= 2:
        for k in (0.25, 0.5, 0.75):
            a = PI - k * PI
            reach = 0.5 if era != 5 else (0.56 if k == 0.5 else 0.45)
            flat_tube([(0.5 + 0.18 * math.cos(a), hz + 0.18 * math.sin(a)),
                       (0.5 + reach * math.cos(a), hz + reach * math.sin(a))], r * 0.8, bar, 0)
        flat_tube([(0.5 + 0.18 * math.cos(PI - PI * i / 20), hz + 0.18 * math.sin(PI * i / 20)) for i in range(21)], r * 0.8,
                  bar, 0)
    # sill
    sill = [across, across, across, across, marble('#F6F0DC', '#D8CCAC', '#A89470'), g][era]
    box(0.5, -0.135, GW + 0.34, 0.085, sill, y=-0.2, d=0.3, bevel=0.028)
    box(0.5, -0.2, GW + 0.2, 0.05, sill, y=-0.12, d=0.16, bevel=0.018)
    if era >= 2:
        box(0.5, -0.172, GW + 0.3, 0.016, g, y=-0.34, d=0.04, bevel=0.006)
    if era == 0:
        iron_m = mat('#4E4036', 0.35, metal=0.9)
        board = wood('#5A200C', '#A45424', '#D8843C', along='x', fine=16)
        box(0.5, 0.2, GW + 0.34, 0.14, board, y=-0.16, d=0.07, rot=-0.18, bevel=0.025)
        for d in (-1, 1):
            nail(0.5 + d * 0.57, 0.2 + d * 0.104, 0.028, iron_m, -0.21)
    elif era == 1:
        box(0.5, GH + 0.15, GW + 0.36, 0.11, across, y=-0.14, d=0.22, bevel=0.035)
        for x in (-0.09, 1.09):
            nail(x, GH + 0.15, 0.03, g, -0.27)
        shutter = wood('#0C4C50', '#178478', '#38B89C', along='z', fine=18)
        for x in (-0.17, 1.17):
            box(x, GH / 2 + 0.02, 0.12, GH * 0.9, shutter, y=-0.08, d=0.1, bevel=0.025)
            for i in range(7):
                box(x, 0.2 + i * 0.14, 0.085, 0.05, shutter, y=-0.14, d=0.05, bevel=0.015)
    elif era == 2:
        for i in range(9):
            a = PI * i / 8
            nail(0.5 - 0.55 * math.cos(a), GH - 0.5 + 0.55 * math.sin(a), 0.022, g, -0.14)
        for x in (-0.05, 1.05):
            for z in (0.08, 0.4, 0.7):
                nail(x, z, 0.022, g, -0.14)
    elif era == 3:
        silk = mat('#C4123C', 0.42, coat=0.2)
        for d in (-1, 1):
            edge = 0.5 + d * 0.66
            for k in range(4):
                off = k * 0.07
                top = edge - d * off
                flat_tube([(top, GH + 0.1), (top - d * 0.02, GH * 0.72), (edge - d * (0.02 + k * 0.012), 0.36),
                           (edge - d * off * 0.6, -0.1), (edge - d * (off * 0.7 - 0.01), -0.22)], 0.042, silk,
                          -0.2 - (k % 2) * 0.05, False, True)
            box(edge - d * 0.05, 0.37, 0.19, 0.055, g, y=-0.3, d=0.1, bevel=0.022)
            jewel(edge - d * 0.05, 0.37, 0.03, '#4FD6FF', None, -0.37)
        tube([(-0.22, -0.2, GH + 0.13), (1.22, -0.2, GH + 0.13)], 0.028, g)
        for x in (-0.23, 1.23):
            ball(x, GH + 0.13, 0.055, g, -0.2)
    elif era == 4:
        leaves = [mat(c, 0.36, coat=0.4) for c in ('#1F7A3C', '#3CA848', '#80D04C')]
        rand = random.Random(44)
        flat_tube([(-0.08, -0.1), (-0.14, 0.45), (-0.05, 0.95), (0.22, 1.26), (0.55, 1.31)], 0.012, mat('#3C6420'), -0.18,
                  False, True)
        path = [(-0.08, -0.1), (-0.14, 0.45), (-0.05, 0.95), (0.22, 1.26), (0.55, 1.31)]
        for i in range(70):
            t = rand.random() * (len(path) - 1)
            k = int(t)
            a, b = path[k], path[k + 1]
            x, z = a[0] + (b[0] - a[0]) * (t - k), a[1] + (b[1] - a[1]) * (t - k)
            leaf(x + rand.uniform(-0.05, 0.05), z + rand.uniform(-0.05, 0.05), rand.uniform(0.07, 0.12), rand.uniform(0, TAU),
                 leaves[i % 3], -0.2 - rand.random() * 0.06)
        for x, z in ((-0.13, 0.22), (-0.1, 0.78), (0.24, 1.27)):
            for i in range(5):
                leaf(x, z, 0.055, TAU * i / 5, mat('#FF78AC', 0.35, emit='#FF78AC', es=0.15), -0.3)
            ball(x, z, 0.018, g, -0.33)
        pot(0.86, -0.095, 0.2, 0.15, stone('#9A3C1C', '#D86830', '#F89858', 14), -0.3)
        foliage(0.86, 0.14, 0.11, leaves[1], -0.3, 18, 5, 0.09)
        ball(0.83, 0.18, 0.03, mat('#FFD02C', 0.3), -0.42)
    elif era == 5:
        jewel(0.5, GH + 0.11, 0.085, '#6FE8FF', g, -0.2, 0.6)
        for x in (-0.05, 1.05):
            jewel(x, GH - 0.5, 0.045, '#FF5CF0', g, -0.2, 0.5)
            jewel(x, 0.06, 0.04, '#FFD650', g, -0.2, 0.5)
            crystal(x + (0.06 if x > 0.5 else -0.06), -0.09, 0.075, 0.25, gem('#A070FF', 0.5), y=-0.25,
                    lean=0.3 if x > 0.5 else -0.3)
    render(f'window-{era}', -0.26, 1.26, -0.24, GH + 0.24, 290, outline=1.2, quality=76)


# ------------------------------------------------------------------ shelf (1 unit = the shelf's width)

SLOTS = (0.17, 0.5, 0.83)


def candle(x, z, h, r, y=-0.1):
    wax = mat('#FFF0D0', 0.35, emit='#FFD8A0', es=0.22)
    lathe(x, z, [(0.01, 0), (r, 0), (r, h), (r * 0.7, h * 1.02), (0.01, h * 0.96)], wax, y, 24)
    ball(x - r * 0.7, z + h * 0.88, r * 0.42, wax, y - r * 0.6, (0.8, 0.8, 1.9), 3)
    tube([(x, y - 0.002, z + h * 0.9), (x, y, z + h + 0.022)], 0.006, mat('#201008'))


def plank(era):
    p = ERA[era]
    g = gold(p['trim'], 0.2)
    if era in (2, 5):
        m = g
    elif era == 4:
        m = marble('#F6F0DC', '#D8CCAC', '#A89470')
    else:
        m = wood(*p['frame'], along='x', fine=18)
    box(0.5, -0.045, 1.08, 0.085, m, y=-0.08, d=0.3, bevel=0.02)
    if era >= 2:
        box(0.5, -0.066, 1.07, 0.018, g, y=-0.25, d=0.04, bevel=0.007)
    if era == 2:
        for i in range(9):
            nail(0.04 + i * 0.115, -0.03, 0.012, gold('#FFE08A', 0.15), -0.24)
    if era > 0:
        brackets = wood(*p['frame'], along='z', fine=16) if era == 1 else g
        for x in (0.1, 0.9):
            flat_tube([(x, -0.085), (x, -0.25), (x + 0.012, -0.2)], 0.017, brackets, -0.1)
            flat_tube([(x - 0.07, -0.09), (x - 0.055, -0.17), (x - 0.005, -0.23)], 0.014, brackets, -0.12, False, True)
            flat_tube([(x + 0.07, -0.09), (x + 0.055, -0.17), (x + 0.005, -0.23)], 0.014, brackets, -0.12, False, True)


def shelf(era):
    reset(tilt=9, ambient=0.58, samples=32, key=2.6)
    p = ERA[era]
    g = gold(p['trim'], 0.18)
    a, b, c = SLOTS
    if era == 2:
        frame = wood(*p['frame'], along='x', fine=18)
        board = wood('#8A4C18', '#C8843C', '#ECB468', along='z', fine=9)
        box(0.5, 0.21, 1.18, 0.64, board, y=0.14, d=0.08, bevel=0.02)
        for z in (0.55, -0.13):
            box(0.5, z, 1.22, 0.06, frame, y=0.08, d=0.12, bevel=0.018)
        for x in (-0.09, 1.09):
            box(x, 0.21, 0.06, 0.66, frame, y=0.07, d=0.12, bevel=0.018)
            for z in (0.55, -0.13):
                nail(x, z, 0.022, g, -0.02)
        hole = mat('#40200C', 0.8)
        for i in range(12):
            for j in range(7):
                disc(-0.02 + i * 0.095, -0.06 + j * 0.092, 0.011, hole, 0.09, 0.02, 0.003)
    plank(era)
    if era == 0:
        glass = mat('#BFEFE8', 0.04, trans=0.92)
        lathe(a, 0, [(0.01, 0.004), (0.1, 0.004), (0.11, 0.03), (0.11, 0.18), (0.07, 0.22), (0.07, 0.25), (0.085, 0.25),
                     (0.085, 0.27), (0.01, 0.27)], glass, -0.1)
        lathe(a, 0.262, [(0.01, 0), (0.085, 0), (0.085, 0.035), (0.01, 0.04)], wood('#5A2A0C', '#A8682C', '#D89C50'), -0.1)
        rand = random.Random(4)
        for i in range(16):
            rock(a + rand.uniform(-0.06, 0.06), 0.03 + i * 0.008 + rand.uniform(0, 0.02), 0.032,
                 gem(p['jewels'][i % 3], 0.4), -0.1 + rand.uniform(-0.04, 0.04), seed=i, flat=True)
        pewter = mat('#A8A0B0', 0.3, metal=1.0)
        lathe(b, 0, [(0.01, 0), (0.085, 0), (0.13, 0.035), (0.11, 0.035), (0.01, 0.018)], pewter, -0.1)
        flat_tube([(b + 0.12, 0.028), (b + 0.17, 0.05), (b + 0.14, 0.085), (b + 0.105, 0.048)], 0.012, pewter, -0.1, False, True)
        candle(b, 0.018, 0.23, 0.046)
        rock(c, 0.085, 0.12, stone('#3E342C', '#8A7A68', '#BCAC94', 9), -0.08, seed=6)
        for dx, h, lean, col in ((-0.02, 0.2, -0.2, '#A868FF'), (0.05, 0.15, 0.45, '#FF68B0'), (-0.07, 0.11, -0.65, '#58D8FF')):
            crystal(c + dx, 0.09, 0.06, h, gem(col, 0.35), y=-0.19, lean=lean)
        # rope ties
        rope = velvet('#8A5A20', '#C89850', '#ECC880')
        for x in (0.0, 1.0):
            for k in (-0.014, 0.014):
                flat_tube([(x + k, -0.095), (x + k, 0.01)], 0.014, rope, -0.25)
            ball(x, -0.1, 0.03, rope, -0.27)
    elif era == 1:
        for x, w, h, col, lean in ((0.055, 0.06, 0.27, '#D8382C', 0), (0.122, 0.058, 0.23, '#189880', 0),
                                   (0.195, 0.07, 0.3, '#2C58B8', 0), (0.285, 0.055, 0.25, '#E8A020', -0.22)):
            box(x, h / 2 + 0.002, w, h, mat(col, 0.35, coat=0.4), y=-0.08, d=0.2, bevel=0.012, rot=lean)
            for z in (0.15, 0.82):
                box(x + math.sin(lean) * h * (z - 0.5), h * z, w * 0.96, 0.014, g, y=-0.182, d=0.012, bevel=0.003, rot=lean)
        pot(b, 0, 0.19, 0.15, stone('#9A3C1C', '#D86830', '#F89858', 14), -0.1)
        leaves = mat('#4CC048', 0.34, coat=0.5)
        for ang, ln in ((2.6, 0.14), (0.55, 0.15), (1.75, 0.16), (1.15, 0.12), (3.0, 0.1), (0.1, 0.1)):
            leaf(b, 0.14, ln, ang, leaves, -0.12, 0.3)
        head = wood('#8A4A14', '#D89040', '#FFC870', along='x', fine=22)
        tube([(c - 0.1, -0.12, 0.02), (c + 0.07, -0.12, 0.2)], 0.025, wood('#6A2408', '#B45A20', '#E89444', along='z', fine=20))
        tube([(c + 0.02, -0.13, 0.26), (c + 0.14, -0.13, 0.15)], 0.068, head)
        for t in (0.12, 0.88):
            tube([(c + 0.02 + 0.12 * t - 0.01, -0.13, 0.26 - 0.11 * t + 0.009),
                  (c + 0.02 + 0.12 * t + 0.01, -0.13, 0.26 - 0.11 * t - 0.009)], 0.074, g)
    elif era == 2:
        steel = mat('#D4E0F4', 0.2, metal=1.0)
        grip = mat('#D8342C', 0.28, coat=0.5)
        for x in (a, c):
            nail(x, 0.45, 0.02, g, 0.0)
        tube([(a + 0.02, -0.0, 0.13), (a - 0.01, -0.0, 0.41)], 0.022, wood('#8A4A14', '#D08A34', '#F4BC64', along='z', fine=20))
        tube([(a + 0.026, -0.0, 0.11), (a + 0.008, -0.0, 0.24)], 0.03, grip)
        box(a - 0.012, 0.41, 0.19, 0.075, steel, y=-0.01, d=0.08, bevel=0.022, rot=0.1)
        teal = mat('#10807C', 0.28, coat=0.5)
        for d in (-1, 1):
            flat_tube([(c - d * 0.02, 0.33), (c + d * 0.03, 0.24), (c + d * 0.055, 0.12)], 0.017, teal, -0.01, False, True)
            flat_tube([(c + d * 0.015, 0.33), (c - d * 0.035, 0.42), (c - d * 0.012, 0.46)], 0.016, steel, -0.01, False, True)
        disc(c, 0.33, 0.026, g, -0.04, 0.05)
        # the mantel clock: its dial centre is where the canvas turns the hands
        case = wood('#3A1406', '#7C3814', '#B45C24', along='z', fine=18)
        prism([(b - 0.15, 0.02), (b + 0.15, 0.02), (b + 0.15, 0.25)] +
              [(b + 0.15 * math.cos(PI * i / 16), 0.25 + 0.15 * math.sin(PI * i / 16)) for i in range(1, 16)] +
              [(b - 0.15, 0.25)], case, -0.1, 0.17, 0.028)
        box(b, 0.022, 0.35, 0.042, g, y=-0.12, d=0.21, bevel=0.012)
        disc(b, 0.25, 0.115, g, -0.2, 0.05, 0.014)
        disc(b, 0.25, 0.093, mat('#FFF4D8', 0.25, coat=0.6), -0.232, 0.02, 0.003)
        for i in range(12):
            an = TAU * i / 12
            disc(b + 0.072 * math.cos(an), 0.25 + 0.072 * math.sin(an), 0.01 if i % 3 == 0 else 0.006, mat('#40200C'), -0.246,
                 0.008, 0.001)
        ball(b, 0.415, 0.032, g, -0.1)
    elif era == 3:
        glass = mat('#E0F4FF', 0.02, trans=0.97)
        lathe(a, 0, [(0.01, 0), (0.135, 0), (0.135, 0.028), (0.11, 0.045), (0.01, 0.045)], g, -0.1)
        lathe(a, 0.045, [(0.11, 0), (0.11, 0.19), (0.09, 0.25), (0.05, 0.285), (0.01, 0.295)], glass, -0.1)
        ball(a, 0.35, 0.022, g, -0.1)
        for dx, h, lean in ((0, 0.19, 0), (-0.035, 0.11, -0.45), (0.035, 0.12, 0.45)):
            crystal(a + dx, 0.05, 0.065, h, gem('#FF4C98', 0.55), y=-0.1, lean=lean)
        # candelabrum: the three wicks sit where the canvas lights them
        lathe(b, 0, [(0.01, 0), (0.1, 0), (0.09, 0.03), (0.03, 0.055), (0.015, 0.2), (0.01, 0.2)], g, -0.1)
        ball(b, 0.1, 0.028, g, -0.1)
        for d in (-1, 1):
            flat_tube([(b, 0.1), (b + d * 0.075, 0.095), (b + d * 0.115, 0.16), (b + d * 0.115, 0.2)], 0.013, g, -0.1, False, True)
        for dx, z in ((-0.115, 0.2), (0, 0.28), (0.115, 0.2)):
            if dx == 0:
                flat_tube([(b, 0.19), (b, 0.28)], 0.013, g, -0.1)
            lathe(b + dx, z, [(0.01, 0), (0.038, 0.005), (0.042, 0.022), (0.01, 0.022)], g, -0.1)
            candle(b + dx, z + 0.02, 0.085, 0.022)
        lacquer = mat('#7C0C34', 0.14, coat=0.8)
        box(c, 0.065, 0.24, 0.12, lacquer, y=-0.1, d=0.18, bevel=0.02)
        box(c, 0.215, 0.25, 0.055, lacquer, y=0.02, d=0.08, bevel=0.018, rot=-0.05)
        for dx in (-0.12, 0.12):
            box(c + dx, 0.065, 0.022, 0.13, g, y=-0.19, d=0.03, bevel=0.006)
        box(c, 0.127, 0.25, 0.018, g, y=-0.19, d=0.03, bevel=0.005)
        for i, col in enumerate(('#4FD6FF', '#FFD23F', '#FF3D7F', '#60F0A0')):
            jewel(c - 0.075 + i * 0.05, 0.145 + (i % 2) * 0.018, 0.033, col, None, -0.14, 0.5)
        jewel(c, 0.062, 0.028, '#FFD23F', g, -0.2)
    elif era == 4:
        leaves = [mat(col, 0.34, coat=0.5) for col in ('#249444', '#48B840', '#88D848')]
        pot(a, 0, 0.21, 0.16, stone('#9A3C1C', '#D86830', '#F89858', 14), -0.1)
        foliage(a, 0.25, 0.11, leaves[1], -0.1, 26, 1, 0.1)
        for dx, z in ((-0.06, 0.29), (0.05, 0.33), (0.08, 0.22)):
            for i in range(5):
                leaf(a + dx, z, 0.045, TAU * i / 5, mat('#FF5C94', 0.3, emit='#FF5C94', es=0.18), -0.26)
            ball(a + dx, z, 0.015, g, -0.29)
        glass = mat('#E4FFF4', 0.02, trans=0.97)
        lathe(b, 0, [(0.01, 0), (0.13, 0), (0.13, 0.035), (0.11, 0.05), (0.01, 0.05)], g, -0.1)
        lathe(b, 0.05, [(0.11, 0), (0.11, 0.16), (0.09, 0.22), (0.05, 0.26), (0.01, 0.27)], glass, -0.1)
        ball(b, 0.34, 0.022, g, -0.1)
        rock(b, 0.07, 0.07, stone('#3C2C20', '#7C6040', '#A88C60', 20), -0.1, seed=3)
        foliage(b, 0.15, 0.065, leaves[2], -0.1, 18, 8, 0.07)
        can = mat('#22A0B8', 0.25, metal=0.6, coat=0.5)
        x = c - 0.02
        lathe(x, 0, [(0.01, 0), (0.095, 0), (0.1, 0.17), (0.085, 0.18), (0.01, 0.18)], can, -0.1)
        tube([(x + 0.06, -0.1, 0.05), (x + 0.14, -0.1, 0.13), (x + 0.2, -0.1, 0.22)], 0.022, can, smooth=True)
        lathe(x + 0.2, 0.22, [(0.01, -0.005), (0.03, 0.02), (0.045, 0.045), (0.01, 0.045)], g, -0.1, 24, True, 0.0, 0.75)
        flat_tube([(x - 0.08, 0.16), (x - 0.155, 0.17), (x - 0.15, 0.06), (x - 0.09, 0.04)], 0.018, can, -0.1, False, True)
        flat_tube([(x - 0.075, 0.18), (x, 0.27), (x + 0.06, 0.18)], 0.015, g, -0.1, False, True)
        rand = random.Random(6)
        flat_tube([(0.99, -0.04), (1.08, -0.1), (1.02, -0.2), (1.07, -0.3)], 0.008, mat('#3C6420'), -0.25, False, True)
        for i in range(16):
            t = i / 15
            leaf(1.04 + math.sin(t * 7) * 0.035, -0.05 - t * 0.24, rand.uniform(0.055, 0.085), 0.3 if i % 2 else 2.8,
                 leaves[i % 3], -0.28)
    else:
        for x, col in zip(SLOTS, ('#4FE0FF', '#FF6CD8', '#FFD040')):
            lathe(x, 0, [(0.01, 0), (0.09, 0), (0.075, 0.025), (0.03, 0.04), (0.035, 0.065), (0.115, 0.105), (0.125, 0.135),
                         (0.105, 0.135), (0.09, 0.115), (0.01, 0.1)], g, -0.1)
            disc(x, 0.078, 0.022, gem(col, 0.8), -0.19, 0.03)
            point((x, -0.3, 0.24), 0.5, lin(col)[:3], 0.05)
        for i in range(4):
            x = 0.17 + i * 0.22
            flat_tube([(x, -0.09), (x, -0.14)], 0.005, g, -0.2)
            crystal(x, -0.2, 0.045, 0.06, gem(['#C868FF', '#50B8FF'][i % 2], 0.6), y=-0.2)
            crystal(x, -0.19, 0.045, 0.06, gem(['#C868FF', '#50B8FF'][i % 2], 0.6), y=-0.2, lean=PI)
    render(f'shelf-{era}', -0.14, 1.14, -0.32, 0.64, 320, outline=1.1, quality=74)


# ------------------------------------------------------------------ bench (beam, top and front bands)

BT = 6.4


def bench_make(era):
    p = ERA[era]
    rand = random.Random(40 + era)
    g = gold(p['trim'], 0.2)
    dark = mat('#180A02', 0.9)
    iron = mat('#4E4036', 0.35, metal=0.9)
    # ---- beam band: z 3.72..4.2
    if era == 4:
        beam = marble('#FFF8E4', '#DCD0B0', '#B8A47C')
    elif era == 5:
        beam = marble('#1E7A74', '#0C4C4C', '#E0FFF4')
    else:
        beam = wood(*p['frame'], along='x', fine=12)
    box(0, 3.96, BT, 0.46, beam, y=0, d=0.3, bevel=0.1)
    if era >= 2:
        for z in (3.82, 4.1):
            box(0, z, BT, 0.04, g, y=-0.17, d=0.05, bevel=0.015)
    for i in range(8):
        x = -BT / 2 + (i + 0.5) * BT / 8
        if era < 2:
            nail(x, 3.96, 0.07, iron if era == 0 else g, -0.17)
        else:
            jewel(x, 3.96, 0.09, p['jewels'][i % 3], g, -0.17)
    # ---- top band: z 1.9..3.7 (far edge at the top)
    box(0, 2.8, BT, 1.8, dark, y=0.16, d=0.1, bevel=0)
    if era >= 4:
        veins = (p['bench'][1], p['bench'][0], p['bench'][2]) if era == 4 else ('#0E5A58', '#08423F', '#2E8C80')
        stones = [marble(*veins) for _ in range(2)]
        for i in range(4):
            x = -BT / 2 + (i + 0.5) * BT / 4
            box(x, 2.8, BT / 4 - 0.02, 1.8, stones[i % 2], y=0, d=0.2, bevel=0.025)
            box(x - BT / 8, 2.8, 0.035, 1.8, g, y=-0.09, d=0.05, bevel=0.01)
    else:
        planks = [wood(*p['bench'], along='x', fine=f, rough=0.36, coat=0.4) for f in (9, 12, 15)]
        rows = 4
        h = 1.8 / rows
        for row in range(rows):
            z = 1.9 + h * (row + 0.5)
            cut = rand.uniform(-2.6, 2.6)
            gap = 0.04 if era == 0 else 0.022
            for x0, x1 in ((-BT / 2, cut), (cut, BT / 2)):
                box((x0 + x1) / 2, z, x1 - x0 - gap, h - gap, planks[(row + (x0 > -BT / 2)) % 3], y=-rand.uniform(0, 0.025),
                    d=0.2, bevel=0.03)
            for dx in (-0.12, 0.12):
                if era < 2:
                    nail(cut + dx, z, 0.028, iron if era == 0 else g, -0.11)
        if era == 0:
            for _ in range(26):
                x, z = rand.uniform(-3.1, 3.1), rand.uniform(1.95, 3.65)
                prism([(x, z), (x + rand.uniform(0.1, 0.3), z + 0.012), (x + 0.02, z + 0.035)], dark, -0.1, 0.03, 0.004)
        if era >= 2:
            for x in (-1.6, 1.6):
                box(x, 2.8, 0.05, 1.8, g, y=-0.12, d=0.04, bevel=0.012)
    # sawdust, chips and gem grit
    for i in range(36):
        x, z = rand.uniform(-3.1, 3.1), rand.uniform(1.95, 3.6)
        if era <= 1:
            rock(x, z, rand.uniform(0.012, 0.035), mat(['#FFD890', '#E8A850'][i % 2], 0.6), -0.13, seed=i, flat=True)
        else:
            rock(x, z, rand.uniform(0.01, 0.028), gem(p['jewels'][i % 3], 0.5), -0.13, seed=i, flat=True)
    # ---- front band: z 0..1.9, the lip in the top 0.3
    front = wood(*p['front'], along='x', fine=11) if era != 4 else mat('#14784C', 0.3, coat=0.6)
    box(0, 0.8, BT, 1.6, front, y=0.05, d=0.2, bevel=0)
    if era >= 4:
        nose = marble(p['bench'][1], p['bench'][0], p['bench'][2])
    else:
        nose = wood(*p['bench'], along='x', fine=10, coat=0.5)
    box(0, 1.76, BT, 0.29, nose, y=-0.24, d=0.34, bevel=0.1)
    box(0, 1.585, BT, 0.07, g, y=-0.32, d=0.16, bevel=0.03)
    if era == 0:
        for i in range(14):
            x = -3.1 + i * 0.46 + rand.uniform(-0.1, 0.1)
            prism([(x, 1.93), (x + rand.uniform(0.06, 0.14), 1.93), (x + 0.05, 1.93 - rand.uniform(0.07, 0.15))], dark,
                  -0.4, 0.05, 0.005)
    elif era >= 2:
        for i in range(8):
            jewel(-BT / 2 + (i + 0.5) * BT / 8, 1.76, 0.08, p['jewels'][i % 3], g, -0.42)
    drawer = wood(*p['front'], along='x', fine=8, coat=0.45) if era != 4 else mat('#1E9060', 0.24, coat=0.8)
    for i in range(2):
        x = -BT / 2 + (i + 0.5) * BT / 2
        for z, h in ((1.0, 0.86), (0.24, 0.5)):
            box(x, z, BT / 2 - 0.16, h, dark, y=-0.06, d=0.06, bevel=0.02)
            box(x, z, BT / 2 - 0.24, h - 0.08, drawer, y=-0.16, d=0.16, bevel=0.07)
            box(x, z, BT / 2 - 0.62, h - 0.34, drawer, y=-0.25, d=0.08, bevel=0.035)
            if era >= 3:
                flat_tube([(x - BT / 4 + 0.27, z - h / 2 + 0.14), (x + BT / 4 - 0.27, z - h / 2 + 0.14),
                           (x + BT / 4 - 0.27, z + h / 2 - 0.14), (x - BT / 4 + 0.27, z + h / 2 - 0.14)], 0.022, g, -0.28, True)
            if era == 0:
                ball(x, z, 0.09, iron, -0.34)
            elif era == 1:
                ball(x, z, 0.1, g, -0.34)
            elif era in (2, 4):
                flat_tube([(x - 0.3, z + 0.02), (x - 0.22, z - 0.07), (x + 0.22, z - 0.07), (x + 0.3, z + 0.02)], 0.035, g,
                          -0.34, False, True)
                for d in (-1, 1):
                    ball(x + d * 0.3, z + 0.02, 0.055, g, -0.32)
            else:
                jewel(x, z, 0.13, p['jewels'][(i + 2) % 3], g, -0.36, 0.5)
                for d in (-1, 1):
                    nail(x + d * 0.34, z, 0.05, g, -0.3)


def bench(era):
    reset(tilt=0, ambient=0.55, samples=24, key=2.5, rims=False)
    periodic(lambda: bench_make(era), BT)
    render(f'bench-{era}', -BT / 2, BT / 2, 0, 4.2, 600, quality=70)


# ------------------------------------------------------------------ plinth (radius 1)

PLINTH_TILT = 12.7


def plinth(era):
    reset(tilt=PLINTH_TILT, ambient=0.55, samples=36, key=2.6)
    p = ERA[era]
    g = gold(p['trim'], 0.17)
    side = [wood(*p['frame'], along='x', fine=12), wood(*p['frame'], along='x', fine=12), g, g,
            marble('#F6F0DC', '#D8CCAC', '#A89470'), marble('#1E7A74', '#0C4C4C', '#E0FFF4')][era]
    lathe(0, 0, [(0.01, -0.19), (1.07, -0.19), (1.085, -0.165), (1.06, -0.14), (0.99, -0.125), (0.975, -0.07),
                 (1.02, -0.045), (1.04, -0.015), (1.015, 0.006), (0.92, 0.008), (0.9, -0.012), (0.01, -0.012)], side, 0, 96)
    lathe(0, 0, [(1.0, -0.004), (1.0, 0.018), (0.95, 0.026), (0.91, 0.012), (0.9, -0.004)], g, 0, 96)
    lathe(0, 0, [(1.075, -0.19), (1.1, -0.175), (1.075, -0.155)], g, 0, 96)
    lathe(0, 0, [(0.01, -0.01), (0.9, -0.01), (0.9, 0.0), (0.01, 0.004)], velvet(*p['mat']), 0, 96)
    ring = [(0.74 * math.cos(TAU * i / 72), 0.74 * math.sin(TAU * i / 72), 0.008) for i in range(72)]
    if era == 0:
        for i in range(36):
            tube([ring[i * 2], ring[i * 2 + 1]], 0.011, gold('#FFD47A', 0.4))
    else:
        tube(ring, 0.014, g, True)
    if era >= 3:
        tube([(x * 1.1, y * 1.1, z) for x, y, z in ring], 0.006, g, True)
    n = [10, 12, 14, 16, 16, 18][era]
    for i in range(n):
        a = -PI / 2 + TAU * (i + 0.5 * (n % 4 == 0)) / n
        x, y = 1.0 * math.cos(a), 1.0 * math.sin(a)
        if era == 0:
            ball(x, -0.095, 0.028, mat('#B8A8A0', 0.28, metal=1.0), y)
        else:
            jewel(x, -0.097, 0.036, p['jewels'][i % 3], g, y - 0.012, 0.45)
    render(f'plinth-{era}', -1.15, 1.15, -0.47, 0.27, 420, outline=1.0, quality=76)


# ------------------------------------------------------------------ lamps (units = css px at scale 1, bulb at 0)

def bulb_glass(x, z, r, strength=2.2):
    ball(x, z, r, mat('#FFD890', 0.08, emit='#FFC860', es=strength), 0, (1, 1, 1.08))
    flat_tube([(x - r * 0.45, z + r * 0.35), (x - r * 0.15, z - r * 0.15), (x, z + r * 0.15), (x + r * 0.15, z - r * 0.15),
               (x + r * 0.45, z + r * 0.35)], r * 0.05, glow_mat('#FFFFF0', 3), -r * 1.01)


def lamp(era):
    reset(tilt=7, ambient=0.7, samples=36, key=2.6)
    p = ERA[era]
    g = gold(p['trim'], 0.16)
    if era == 0:
        bulb_glass(0, -2, 15)
        lathe(0, 0, [(9, 10), (6.5, 15), (7.5, 16), (0.1, 16)], mat('#FFE8B0', 0.1, emit='#FFC860', es=1.5), 0)
        brass = mat('#B8A898', 0.28, metal=1.0)
        lathe(0, 13, [(8, 0), (8.6, 2), (7.4, 3.5), (8.6, 5), (7.4, 6.5), (8.6, 8), (7, 9.5), (5, 13), (0.1, 14)], brass, 0)
    elif era == 1:
        enamel = mat('#14A090', 0.12, coat=0.9)
        lathe(0, -12, [(33, 2), (34.5, 0), (32, -1), (27, 4), (17, 1), (0.1, 3)], mat('#FFF4D0', 0.3, emit='#FFD880', es=0.9), 0)
        lathe(0, -10, [(34, 0), (32, 7), (24, 16), (13, 21), (7, 26), (0.1, 27)], enamel, 0, 64)
        lathe(0, -10, [(33.5, -2), (36, 0), (33.5, 2.5)], g, 0, 64)
        lathe(0, 16, [(6, 0), (7.5, 2), (5, 5), (6.5, 9), (4, 13), (0.1, 14)], g, 0)
        bulb_glass(0, -14, 9.5)
    elif era == 2:
        brass = gold(p['trim'], 0.2)
        tilt = 0.46
        lathe(0, 0, [(28, -11), (27, -2), (22, 9), (13, 17), (8, 20), (7, 25), (0.1, 26)], brass, 0, 64, True, 0, tilt)
        lathe(0, 0, [(27, -10), (29.5, -11.5), (27, -13)], gold('#FFE08A', 0.12), 0, 64, True, 0, tilt)
        lathe(0, 0, [(26, -10), (20, -6), (0.1, -5)], mat('#FFF0C0', 0.3, emit='#FFD060', es=1.1), 0, 64, True, 0, tilt)
        bulb_glass(-4.5, -9, 9)
        lathe(0, 0, [(9, 17), (10, 19), (9, 21)], gold('#FFE08A', 0.12), 0, 32, True, 0, tilt)
    elif era == 3:
        silk = mat('#C01840', 0.45, coat=0.25)
        lathe(0, -10, [(34, 0), (27, 5), (20, 16), (15, 30), (13, 38), (0.1, 39)], silk, 0, 12, True, 1.6)
        for r, z in ((34.5, 0), (13.5, 37)):
            tube([(r * math.cos(TAU * i / 48), r * math.sin(TAU * i / 48), z - 10) for i in range(48)], 2.4, g, True)
        for k in range(12):
            a = TAU * k / 12
            tube([(rr * math.cos(a), rr * math.sin(a), z - 10) for rr, z in ((34, 0), (27, 5), (20, 16), (15, 30), (13, 37))],
                 0.7, g, smooth=True)
        for i in range(24):
            a = TAU * i / 24
            x, y = 33 * math.cos(a), 33 * math.sin(a)
            tube([(x, y, -11), (x, y, -17)], 0.55, g)
            ball(x, -19, 2.3, gem('#FFD860', 0.5), y, (1, 1, 1.3), 2)
        lathe(0, 28, [(4, 0), (6, 3), (3, 6), (0.1, 8)], g, 0)
        bulb_glass(0, -9, 8)
    elif era == 4:
        brass = g
        glass = mat('#FFE8B0', 0.05, emit='#FFC050', es=1.35)
        lathe(0, -19, [(14, 0), (19, 34), (0.1, 34)], glass, 0, 6, False, 0.8)
        for i in range(6):
            a = TAU * i / 6
            tube([(14.3 * math.cos(a), 14.3 * math.sin(a), -19), (19.4 * math.cos(a), 19.4 * math.sin(a), 15)], 1.5, brass)
        bulb_glass(0, -3, 6.5, 4.5)
        lathe(0, 14, [(23, 0), (24, 2), (19, 5), (10, 13), (6, 17), (0.1, 18)], brass, 0, 6, False, 0.8)
        ball(0, 34, 4, brass, 0)
        lathe(0, -26, [(0.1, 0), (13, 0), (17, 4), (16, 7), (0.1, 7)], brass, 0, 6, False, 0.8)
        ball(0, -29, 3.6, gem('#4FC8FF', 0.5), 0)
    else:
        # chandelier: drawn at 0.82 of these units
        tube([(0, 0, -16), (0, 0, 44)], 2.6, g)
        ball(0, 40, 6, g, 0)
        ball(0, 27, 4, gem('#C060FF', 0.6), -2)
        for d in (-1, 1):
            for ln, top, y in ((45, 6, 0), (27, 12, -10)):
                flat_tube([(0, -2), (d * ln * 0.35, -20), (d * ln * 0.9, -13), (d * ln, top)], 2.2, g, y, False, True)
                lathe(d * ln, top, [(0.1, -1), (5, 0), (7, 3), (0.1, 3)], g, y, 24)
                lathe(d * ln, top + 3, [(2.3, 0), (2.3, 9), (0.1, 9)], mat('#FFF8E8', 0.3, emit='#FFE8C0', es=0.5), y, 16)
                ball(d * ln, top + 16, 3.2, glow_mat('#FFD060', 3.2), y, (1, 1, 1.75), 3)
        lathe(0, -3, [(0.1, -4), (14, -3), (23, 2), (20, 4), (0.1, 5)], g, 0, 64)
        tints = ('#70E0FF', '#C890FF', '#FF90D8', '#FFE880', '#80FFD0')
        for i, x in enumerate((-44, -31, -18, -6, 6, 18, 31, 44)):
            z = -(16 - abs(x) * 0.22 + (4 if abs(x) > 30 else 0))
            ln = 15 + (i % 3) * 4
            tube([(x, -6, z + 5), (x, -6, z)], 0.7, g)
            crystal(x, z - ln * 0.6, 7, ln * 0.6, gem(tints[i % 5], 0.45), y=-6, sides=5)
            crystal(x, z - ln * 0.58, 7, ln * 0.4, gem(tints[i % 5], 0.45), y=-6, lean=PI, sides=5)
        crystal(0, -38, 10, 17, gem('#A8E0FF', 0.5), y=-8)
        crystal(0, -37, 10, 9, gem('#A8E0FF', 0.5), y=-8, lean=PI)
        for i in range(-4, 5):
            ball(i * 6, -(10 + (1 - i * i / 16) * 9), 2.2, gem('#D8F4FF', 0.6), -9, sub=2)
    render(f'lamp-{era}', -56 if era != 5 else -58, 56 if era != 5 else 58, -44 if era != 5 else -52, 48, 240, outline=1.6, quality=80)


# ------------------------------------------------------------------ bench props and scraps (css px at scale 1)

def props(era):
    reset(tilt=10, ambient=0.6, samples=32, key=2.6)
    p = ERA[era]
    g = gold(p['trim'], 0.18)
    steel = mat('#D4E0F4', 0.2, metal=1.0)
    if era < 3:
        for dx, h, a, col in ((-6, 34, -0.3, '#D8382C'), (1, 40, 0.02, '#1890A0'), (7, 32, 0.32, '#E8A020')):
            tube([(dx * 0.6, 0, 14), (dx + math.sin(a) * 20, 0, h)], 1.8, steel)
            tube([(dx + math.sin(a) * 11, 0, h - 9), (dx + math.sin(a) * 21, 0, h + 1)], 3.6, mat(col, 0.28, coat=0.5))
        if era == 0:
            tin = mat('#9CA0B0', 0.32, metal=1.0)
            lathe(0, 0, [(0.1, 0), (11, 0), (12.5, 21), (13.5, 22), (11.5, 23), (10.5, 20), (0.1, 20)], tin)
            for z in (5, 16):
                tube([(12 * math.cos(TAU * i / 32), 12 * math.sin(TAU * i / 32), z) for i in range(32)], 0.8, tin, True)
        else:
            body = mat(['#000000', '#1C9C90', '#D89C30'][era], 0.18, metal=0.3 if era == 1 else 0.9, coat=0.6)
            lathe(0, 0, [(0.1, 0), (11, 0), (13.5, 6), (12, 20), (13.5, 23), (11.5, 23.5), (10.5, 20), (0.1, 20)], body)
            jewel(0, 11, 3.6, p['jewels'][1], g, -13.6)
    elif era == 3:
        tube([(3, 0, 6), (18, 0, 2)], 3.4, wood('#30041C', '#701030', '#B02C4C', fine=0.6))
        flat_tube([(-8 + 13 * math.cos(TAU * i / 32), 18 + 13 * math.sin(TAU * i / 32)) for i in range(32)], 2.8, g, 0, True)
        disc(-8, 18, 12, mat('#D0F0FF', 0.02, trans=0.92), 0, 3, 1)
        flat_tube([(1, 9), (4, 6)], 2.6, g)
        jewel(14, 8, 7, p['jewels'][0], g, -6, 0.5)
    elif era == 4:
        leaves = [mat(c, 0.35, coat=0.5) for c in ('#2C9C48', '#58C040')]
        pot(0, 0, 22, 19, stone('#9A3C1C', '#D86830', '#F89858', 0.14))
        for i in range(9):
            leaf((i - 4) * 1.5, 17, 17 + (i % 3) * 4, PI / 2 + (4 - i) * 0.3, leaves[i % 2], -i % 3, 0.3)
        for x, z in ((-9, 33), (2, 41), (11, 30)):
            for i in range(6):
                leaf(x, z, 6, TAU * i / 6, mat('#FFFFFF', 0.3, emit='#FFFFFF', es=0.2), -8)
            ball(x, z, 2.2, gold('#FFC020'), -9)
    else:
        lathe(0, 0, [(0.1, 0), (17, 0), (18, 4), (14, 6), (0.1, 5)], g)
        crystal(-9, 4, 9, 23, gem('#B870FF', 0.45), y=-2, lean=-0.45)
        crystal(9, 4, 9, 20, gem('#FF70C0', 0.45), y=-2, lean=0.5)
        crystal(0, 4, 12, 35, gem('#50D8FF', 0.45), y=0, lean=0.04)
        crystal(4, 3, 7, 13, gem('#B870FF', 0.45), y=-9, lean=0.25)
    render(f'props-{era}', -28, 28, -5, 49, 140, outline=1.3, quality=80)


def scraps():
    """Six rows of odds and ends for the near corner, one per era (60 x 24 each)."""
    reset(tilt=28, ambient=0.6, samples=32, key=2.6)
    for era in range(6):
        p = ERA[era]
        rand = random.Random(400 + era)
        z = ((5 - era) * 24 + 12) / math.cos(math.radians(28))
        for i in range(5):
            x = (i - 2) * 9 + rand.uniform(-3, 3)
            y = rand.uniform(-6, 6)
            k = rand.uniform(3, 5)
            if era <= 1:
                rock(x, z, k, stone('#4C4050', '#948890', '#C8BCB8', 0.3) if era == 0 else wood('#B07430', '#ECC070', '#FFE4A8', fine=0.8),
                     y, seed=i + era * 9, squash=0.6, flat=True)
            elif era == 2:
                tube([(x + k * math.cos(TAU * j / 20), y + k * math.sin(TAU * j / 20), z) for j in range(20)], k * 0.34, gold(), True)
            elif era == 4:
                for j in range(2):
                    leaf(x, z, k * 2.4, rand.uniform(0, TAU), mat(['#58C048', '#FF90B8'][(i + j) % 2], 0.35, coat=0.4), y, 0.3)
            else:
                jewel(x, z, k * 1.05, p['jewels'][i % 3], None, y, 0.4)
    render('scraps', -30, 30, 0, 144, 150, outline=1.2, quality=80)


# ------------------------------------------------------------------ creatures and small shared pieces

def fur(dark, base, light, scale=0.16):
    return _textured([(0.34, dark), (0.5, base), (0.66, light)], (scale, scale, scale * 2.4), 0.78, bump=0.9, detail=7)


def strands(x, z, r, material, y=0.0, sc=(1, 1, 1), count=1500, length=3.4, comb=(0, 0, -1), **kw):
    """Fur over a ball(): the same short strands the mole wears."""
    import critter
    return critter.fur((x, y, z), tuple(r * k for k in sc), material, count=count, length=length, comb=comb, unit=1, **kw)


def coat(dark, base, light, **kw):
    """A flatter colour for the strands themselves: each one is a single tone."""
    return _textured([(0.3, dark), (0.5, base), (0.7, light)], (0.3, 0.3, 0.3), 0.7, bump=0.0, detail=3)


GINGER, CREAM = ('#E8801F', '#FF9E3E', '#FFC06C'), ('#F2DCB4', '#FFF2D8', '#FFFCF0')


def cat_head(happy):
    reset(tilt=4, ambient=0.75, samples=36, key=2.5)
    orange = fur('#E0741C', '#FF9C3C', '#FFC270')
    cream = fur('#F0D8B0', '#FFF2DA', '#FFFDF4', 0.25)
    stripe = fur('#9C440C', '#C86018', '#E07824')
    ball(0, 0, 25, orange, 0, (1.14, 0.8, 0.93))
    strands(0, 0, 25, coat(*GINGER), 0, (1.12, 0.79, 0.91), 2600, 4.2, keep=lambda d: not (abs(d.x) < 0.8 and d.z < 0.42 and d.y < -0.45), seed=3)
    for d in (-1, 1):
        prism([(d * 8, 14), (d * 29, 3), (d * 27, 31)], orange, 2, 9, 4)
        prism([(d * 14, 15), (d * 25, 9), (d * 24.5, 25)], mat('#FF8CA4', 0.6), -4, 3, 1.2)
        for dz in (-1, -8):
            ball(d * 23, dz - 2, 6, orange, -3, (1.3, 0.7, 0.7))
            strands(d * 23, dz - 2, 6, coat(*GINGER), -3, (1.3, 0.7, 0.7), 240, 4.4, comb=(d, 0, -0.35), seed=5)
        ball(d * 7, -11, 9.5, cream, -15.5, (1.1, 0.8, 0.82))
        strands(d * 7, -11, 9.5, coat(*CREAM), -15.5, (1.1, 0.8, 0.82), 700, 2.8, comb=(d, 0, -0.5), seed=6,
                keep=lambda q, d=d: q.x * d > 0.05)
        ex, ez = d * 11.5, 1.5
        if happy:
            flat_tube([(ex - 6, ez - 2), (ex - 3, ez + 2.4), (ex, ez + 3.4), (ex + 3, ez + 2.4), (ex + 6, ez - 2)], 1.5,
                      mat('#3A1408', 0.4), -21.5, False, True)
            ball(d * 18.5, -8, 4.5, mat('#FF6C84', 0.6, emit='#FF6C84', es=0.15), -17, (1.2, 0.35, 0.7))
        else:
            ball(ex, ez, 7.2, mat('#1C0C10', 0.4), -17.5, (0.95, 0.5, 1.08))
            ball(ex, ez, 6.1, mat('#98E448', 0.06, coat=1, emit='#98E448', es=0.25), -19.4, (0.95, 0.5, 1.08))
            ball(ex, ez, 3.4, mat('#0C040C', 0.05, coat=1), -21.6, (0.85, 0.5, 1.5))
            ball(ex - 2.2, ez + 3, 1.9, glow_mat('#FFFFFF', 1.4), -24, sub=2)
            ball(ex + 2, ez - 2.6, 0.9, glow_mat('#FFFFFF', 1.2), -23.6, sub=2)
        for k in (-1, 0, 1):
            flat_tube([(d * 13, -10 + k * -2.2), (d * 24, -9 + k * -3.6), (d * 36, -10 + k * -6)], 0.42,
                      mat('#FFFFFF', 0.4, emit='#FFFFFF', es=0.3), -20, False, True)
    for sx, w, h in ((-9, 2.6, 7), (0, 3, 10), (9, 2.6, 7)):
        tube([(sx, -13, 21.5), (sx * 0.9, -18.5, 21.5 - h * 0.6), (sx * 0.85, -19.8, 21.5 - h)], w * 0.8, stripe,
             smooth=True, taper=(1.0, 0.15))
    prism([(-3.4, -5.6), (3.4, -5.6), (0, -9.6)], mat('#FF6C88', 0.2, coat=0.8), -23.5, 3, 1.1)
    flat_tube([(-6, -12.5), (-3, -15), (0, -10.5), (3, -15), (6, -12.5)], 0.85, mat('#6C2810'), -23.3, False, True)
    render('cat-happy' if happy else 'cat-head', -37, 37, -27, 34, 220, outline=2.0, quality=82)


def cat_parts():
    orange = lambda: fur('#E0741C', '#FF9C3C', '#FFC270')  # noqa: E731
    cream = lambda: fur('#F0D8B0', '#FFF2DA', '#FFFDF4', 0.25)  # noqa: E731
    reset(tilt=4, ambient=0.75, samples=32, key=2.5)
    # sitting up: sloping shoulders, two forelegs, a bib of long fur
    ball(0, -4, 22, orange(), 0, (1.02, 0.8, 1.04))
    strands(0, -4, 22, coat(*GINGER), 0, (1.02, 0.8, 1.04), 2200, 4.4, seed=2)
    stripe = coat('#A84C10', '#C8641C', '#DA7826')
    for d in (-1, 1):
        for k, z in enumerate((4, -5)):
            strands(d * (19 - k * 0.5), z, 4.4, stripe, -9, (1.1, 0.8, 0.5), 160, 4.6, comb=(-d * 0.8, 0, -0.7), seed=4 + k)
        tube([(d * 11, -14, -6), (d * 11.5, -17, -18), (d * 11, -18, -30)], 6.4, orange(), smooth=True)
        strands(d * 11.2, -16, 7, coat(*GINGER), -15.5, (0.98, 1.0, 1.7), 700, 3.6, seed=8)
    ball(0, 0, 11, cream(), -14, (1.05, 0.7, 1.25))
    strands(0, 1, 11.5, coat(*CREAM), -14, (1.1, 0.75, 1.3), 900, 6.4, seed=9)
    render('cat-body', -28, 28, -28, 24, 140, outline=2.0, quality=80)
    reset(tilt=4, ambient=0.75, samples=32, key=2.5)
    m = orange()
    tube([(0, 0, 0), (-18, 0, 5), (-22, 0, 22), (-17, 0, 40)], 6.2, m, smooth=True)
    ball(-17, 40, 6.2, cream(), 0, (1, 1, 1.15))
    for i in range(9):  # fluffier towards the tip
        t = i / 8
        x, z = (-6 - 13 * t * 1.6, 1.2 + 6 * t) if t < 0.5 else (-20.6 + 3.4 * (t - 0.5) * 2, 9 + 30 * (t - 0.5) * 2)
        strands(x, z, 6.4 + t * 1.2, coat(*(GINGER if i % 3 or i > 6 else ('#A84C10', '#C8641C', '#DA7826'))) if i < 7 else coat(*CREAM), 0,
                (1, 1, 1), 320, 4.2, comb=(-1, 0, 0.3) if t < 0.5 else (0.1, 0, 1), seed=20 + i)
    render('cat-tail', -30, 8, -8, 50, 100, outline=2.0, quality=80)
    reset(tilt=8, ambient=0.7, samples=32, key=2.6)
    m = cream()
    ball(0, 0, 9.5, m, 0, (1, 0.9, 0.9))
    strands(0, 1, 9, coat(*CREAM), 0, (1, 0.9, 0.86), 500, 2.4, seed=11, keep=lambda d: d.z > -0.2)
    for d in (-1, 0, 1):
        ball(d * 5.4, -3.6, 3.6, m, -6)
        ball(d * 2.7, -5, 0.5, mat('#C08858'), -9.4, (1, 1, 5), 2)
    render('cat-paw', -12, 12, -12, 12, 64, outline=2.0, quality=82)
    # A flat-fronted basket: only what is seen in front of the cat.
    reset(tilt=5, ambient=0.6, samples=32, key=2.6)
    straw = [velvet('#7C4C14', '#C89044', '#EEC478'), velvet('#54300C', '#8E5C24', '#BC8844')]
    prism([(-33, -1), (33, -1), (27, -30), (-27, -30)], straw[1], 2, 6, 2)
    for row in range(4):
        z = -26.5 + row * 6.8
        half = 27.5 + row * 1.55
        for i in range(8):
            x0 = -half + (i + 0.5 * (row % 2)) * half / 4
            x1 = min(half, x0 + half / 4 - 0.6)
            if x1 - x0 > 2:
                tube([(x0, -1, z), ((x0 + x1) / 2, -5, z + 0.5), (x1, -1, z)], 2.9, straw[0], smooth=True)
    for x, lean in ((-31, -1), (31, 1), (0, 0)):
        tube([(x - lean * 4.5, -3, -29), (x + lean * 1.5, -3, -2)], 2.0, straw[1])
    for k in range(2):
        tube([(-36 + i * 72 / 60, -4 - 1.5 * math.cos(i * 1.3 + k * PI), 1 + 2.6 * math.sin(i * 1.3 + k * PI))
              for i in range(61)], 3.0, straw[k])
    for x in (-36, 36):
        ball(x, 1, 4.6, straw[0], -4)
    render('cat-basket', -41, 41, -33, 11, 240, outline=2.0, quality=80)


def sparrow():
    reset(tilt=5, ambient=0.7, samples=32, key=2.6)
    brown = fur('#6C3414', '#A86430', '#D09458', 0.6)
    ball(-1, 9, 7, brown, 0, (1.25, 0.8, 0.95))
    ball(1.6, 7, 4.8, fur('#E8CCA0', '#FFE8C4', '#FFF8E8', 0.6), -3.4, (1.1, 0.7, 0.9))
    ball(5.6, 14, 5.4, brown, -1)
    ball(4.6, 16.4, 3.8, fur('#54200C', '#80381C', '#A85830', 0.7), -3, (1.1, 0.8, 0.7))
    prism([(9.6, 15.8), (15, 13.6), (9.6, 11.6)], mat('#FFB830', 0.22, coat=0.6), -1, 2.6, 0.8)
    ball(7.4, 15, 1.5, mat('#10040C', 0.05, coat=1), -6, sub=3)
    ball(6.9, 15.6, 0.5, glow_mat('#FFFFFF', 2), -7.6, sub=2)
    prism([(-7, 11), (-17, 17.5), (-15.5, 11.5), (-9, 6.5)], brown, 0, 2.4, 0.8)
    for i in range(3):
        leaf(1, 11.4 - i * 2.2, 10 - i, PI + 0.3 + i * 0.12, mat(['#7C4420', '#5C2C14', '#8C5428'][i], 0.5), -6.2, 0.14)
    for x in (-2, 2.6):
        flat_tube([(x, 3.6), (x + 0.6, 0.6), (x + 2.6, 0.4)], 0.6, mat('#C86C28', 0.4), -1)
    render('sparrow', -18, 16, -1, 22, 130, outline=1.6, quality=82)


def ivy():
    reset(tilt=3, ambient=0.65, samples=28, key=2.6)
    leaves = [mat(c, 0.33, coat=0.5) for c in ('#1F8A3C', '#40B444', '#8CD84C')]
    rand = random.Random(40)
    path = [(math.sin(i / 14 * 5) * 5 * i / 14, -i / 14 * 96) for i in range(15)]
    flat_tube(path, 1.3, mat('#2C5C24'), 0, False, True)
    for i in range(30):
        t = (i + 0.5) / 30
        x, z = path[int(t * 14)]
        side = 1 if i % 2 else -1
        leaf(x, z - rand.uniform(0, 4), rand.uniform(11, 18) * (1.1 - t * 0.35), -PI / 2 + side * (0.8 + rand.random() * 0.5),
             leaves[i % 3], -rand.uniform(0, 5), 0.22)
    leaf(path[-1][0], -94, 13, -PI / 2, leaves[2], -2)
    render('ivy', -24, 24, -110, 4, 104, outline=1.2, quality=78)


def wing():
    """One butterfly wing pair (the right half), in pearl so the canvas can tint it."""
    reset(tilt=0, ambient=0.75, samples=32, key=2.4, rims=False)
    pearl, deep, rim = mat('#F2F2F4', 0.25, coat=0.7), mat('#C4C4CC', 0.3, coat=0.7), mat('#54545E', 0.4, coat=0.4)
    def lobe(p0, p1, p2, p3):
        """A rounded wing outline from the body and back, as one smooth loop."""
        return [tuple((1 - t) ** 3 * p0[k] + 3 * (1 - t) ** 2 * t * p1[k] + 3 * (1 - t) * t * t * p2[k] + t ** 3 * p3[k]
                      for k in (0, 1)) for t in (i / 30 for i in range(31))]

    top = lobe((1, 1), (5, 25), (29, 26), (20, 6)) + lobe((20, 6), (17, 0), (9, 0), (2, 0))[1:]
    low = lobe((1, -1), (15, 2), (23, -12), (11, -16)) + lobe((11, -16), (4, -18), (2, -8), (1, -3))[1:]

    def shrink(pts, k, cx, cz):
        return [(cx + (x - cx) * k, cz + (z - cz) * k) for x, z in pts]

    prism(top, rim, 0, 1.6, 0.6)
    prism(shrink(top, 0.82, 9, 8), pearl, -0.7, 1.4, 0.5)
    prism(low, rim, 0.4, 1.6, 0.6)
    prism(shrink(low, 0.8, 7, -7), deep, -0.3, 1.4, 0.5)
    for pts in (((3, 3), (8, 11), (12, 18)), ((3, 3), (12, 8), (19, 14)), ((3, 2), (11, 3), (18, 7)), ((3, -3), (9, -6), (14, -8)),
                ((3, -3), (6, -9), (10, -13))):
        flat_tube(pts, 0.34, rim, -1.6, False, True)
    for x, z, r in ((14.5, 11.4, 2.3), (10.2, -8.6, 1.7)):
        ball(x, z, r, rim, -1.5, (1, 0.4, 1))
        ball(x, z, r * 0.6, glow_mat('#FFFFFF', 1.0), -2.2, (1, 0.4, 1))
    for x, z in ((21.2, 17.4), (22, 13.4), (18.4, 20), (14.6, -13.6)):
        ball(x, z, 0.75, glow_mat('#FFFFFF', 1.0), -1.6, (1, 0.4, 1), sub=2)
    render('wing', 0, 24, -17, 23, 72, outline=1.3, quality=84)


def drop():
    """A cut-glass lantern drop in clear silver, tinted by the canvas."""
    reset(tilt=0, ambient=0.9, samples=40, key=2.2)
    glass = mat('#E0E0E8', 0.04, metal=0.75, coat=0.8, emit='#FFFFFF', es=0.1)
    crystal(0, -9, 9, 9, glass, sides=6)
    crystal(0, -8.8, 9, 7, glass, lean=PI, sides=6)
    lathe(0, 4, [(0.1, -3), (3.2, -2), (2.4, 0.6), (0.1, 1)], gold(), 0, 24)
    flat_tube([(1.3 * math.cos(TAU * i / 12), 6.2 + 1.3 * math.sin(TAU * i / 12)) for i in range(12)], 0.5, gold(), 0, True)
    render('drop', -7, 7, -12, 9, 48, outline=1.0, quality=84)


# ------------------------------------------------------------------

JOBS = []
for _name, _fn in (('view', view), ('window', window), ('shelf', shelf), ('lamp', lamp), ('props', props),
                   ('plinth', plinth), ('bench', bench), ('wall', wall)):
    for _era in range(6):
        JOBS.append((f'{_name}-{_era}', _fn, (_era,)))
JOBS += [('cat-head', cat_head, (False,)), ('cat-happy', cat_head, (True,)), ('cat-parts', cat_parts, ()),
         ('sparrow', sparrow, ()), ('ivy', ivy, ()), ('wing', wing, ()), ('drop', drop, ()), ('scraps', scraps, ())]

if __name__ == '__main__':
    wanted = sys.argv[1:]
    for name, fn, args in JOBS:
        if not wanted or any(name.startswith(w) for w in wanted):
            fn(*args)
