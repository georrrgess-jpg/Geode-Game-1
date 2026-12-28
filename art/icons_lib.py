"""Modelling and finishing helpers for the icon, rank badge and crystal sprites.

Coordinates follow rig.py: +Z up, the camera looks along +Y, so "front" is -Y.
"""
import math
import os
import random
import tempfile

import bmesh
import bpy
from mathutils import Matrix, Vector, geometry, noise
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter

import hammers_lib as H
import rig

TAU = math.tau
LIGHT = Vector((-0.55, -0.7, 0.55)).normalized()

# ---------- colour ----------


def rgbf(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def hexs(c):
    return '#%02X%02X%02X' % tuple(int(max(0, min(1, v)) * 255 + 0.5) for v in c)


def mix(a, b, t):
    ca, cb = rgbf(a), rgbf(b)
    return hexs(tuple(ca[i] + (cb[i] - ca[i]) * t for i in range(3)))


def luma(h):
    r, g, b = rgbf(h)
    return 0.3 * r + 0.59 * g + 0.11 * b


# ---------- materials ----------


def jewel(name, deep, base, light, glow=0.22, metal=0.35, rough=0.06, cells=3.6, amount=0.34, white=None,
          bands=0.0):
    """A cut gem: each facet carries its own tone, with a mosaic of inner reflections."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    p = n['Principled BSDF']
    attr = n.new('ShaderNodeAttribute')
    attr.attribute_name = 'tone'
    coord = n.new('ShaderNodeTexCoord')
    vor = n.new('ShaderNodeTexVoronoi')
    vor.inputs['Scale'].default_value = cells
    l.new(coord.outputs['Object'], vor.inputs['Vector'])
    sep = n.new('ShaderNodeSeparateColor')
    l.new(vor.outputs['Color'], sep.inputs['Color'])
    off = n.new('ShaderNodeMath')
    off.operation = 'MULTIPLY_ADD'
    l.new(sep.outputs[0], off.inputs[0])
    off.inputs[1].default_value = amount
    off.inputs[2].default_value = -amount / 2
    add = n.new('ShaderNodeMath')
    add.operation = 'ADD'
    l.new(attr.outputs['Fac'], add.inputs[0])
    l.new(off.outputs[0], add.inputs[1])
    if bands:  # flowing agate / tiger-eye stripes across the facets
        wave = n.new('ShaderNodeTexWave')
        wave.wave_type = 'BANDS'
        wave.bands_direction = 'Z'
        wave.inputs['Scale'].default_value = 1.05
        wave.inputs['Distortion'].default_value = 3.2
        wave.inputs['Detail'].default_value = 2.0
        wave.inputs['Detail Scale'].default_value = 1.3
        tilted = n.new('ShaderNodeMapping')
        tilted.inputs['Rotation'].default_value = (0.0, 0.45, 0.0)
        l.new(coord.outputs['Object'], tilted.inputs['Vector'])
        l.new(tilted.outputs['Vector'], wave.inputs['Vector'])
        band = n.new('ShaderNodeMath')
        band.operation = 'MULTIPLY_ADD'
        l.new(wave.outputs['Fac'], band.inputs[0])
        band.inputs[1].default_value = bands
        band.inputs[2].default_value = -bands / 2
        add2 = n.new('ShaderNodeMath')
        add2.operation = 'ADD'
        l.new(add.outputs[0], add2.inputs[0])
        l.new(band.outputs[0], add2.inputs[1])
        add = add2
    ramp = n.new('ShaderNodeValToRGB')
    stops = [(0.0, mix(deep, '#000000', 0.25)), (0.2, deep), (0.52, base), (0.8, light),
             (1.0, white or mix(light, '#FFFFFF', 0.85))]
    el = ramp.color_ramp.elements
    el[0].position, el[0].color = stops[0][0], rig.linear(stops[0][1])
    el[1].position, el[1].color = stops[-1][0], rig.linear(stops[-1][1])
    for pos, col in stops[1:-1]:
        el.new(pos).color = rig.linear(col)
    l.new(add.outputs[0], ramp.inputs['Fac'])
    l.new(ramp.outputs['Color'], p.inputs['Base Color'])
    l.new(ramp.outputs['Color'], p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = glow
    p.inputs['Metallic'].default_value = metal
    p.inputs['Roughness'].default_value = rough
    p.inputs['Coat Weight'].default_value = 0.7
    p.inputs['Coat Roughness'].default_value = 0.03
    return m


def family(color, color2=None):
    """(deep, base, light) for a jewel, keeping pale stones readable."""
    color2 = color2 or mix(color, '#FFFFFF', 0.5)
    pale = luma(color) > 0.68
    deep = mix(color, '#3447B0' if pale else '#160634', 0.55 if pale else 0.58)
    return deep, color, color2


def gemmat(color, color2=None, **kw):
    d, b, lt = family(color, color2)
    return jewel('gem' + color, d, b, lt, **kw)


def mat(color, **kw):
    return rig.material('m' + color + str(sorted(kw.items())), color, **kw)


def candy(color, glow=0.14, rough=0.14, metal=0.15):
    """Glossy enamel."""
    return rig.material('c' + color + str(glow) + str(rough), color, metal=metal, rough=rough, coat=1.0, emit=color,
                        emit_strength=glow)


def gold(color='#FFC53A', rough=0.2, glow=0.05):
    return rig.material('g' + color + str(rough), color, metal=1.0, rough=rough, coat=0.4, emit=color,
                        emit_strength=glow)


def silver(color='#D5DEEE', rough=0.22):
    return rig.material('s' + color + str(rough), color, metal=1.0, rough=rough, coat=0.3)


def grain(m, scale=9.0, strength=0.35, distance=0.05):
    """Fine surface relief from noise, for stone, leather, wood and parchment."""
    n, l = m.node_tree.nodes, m.node_tree.links
    p = n['Principled BSDF']
    coord = n.new('ShaderNodeTexCoord')
    tex = n.new('ShaderNodeTexNoise')
    tex.inputs['Scale'].default_value = scale
    tex.inputs['Detail'].default_value = 6.0
    bump = n.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = strength
    bump.inputs['Distance'].default_value = distance * 4
    l.new(coord.outputs['Object'], tex.inputs['Vector'])
    l.new(tex.outputs['Fac'], bump.inputs['Height'])
    l.new(bump.outputs['Normal'], p.inputs['Normal'])
    return m


def mottled(name, a, b, scale=4.0, rough=0.7, metal=0.0, relief=0.6):
    """Two-colour noisy stone or wood with relief."""
    m = rig.material(name, a, rough=rough, metal=metal)
    n, l = m.node_tree.nodes, m.node_tree.links
    p = n['Principled BSDF']
    coord = n.new('ShaderNodeTexCoord')
    tex = n.new('ShaderNodeTexNoise')
    tex.inputs['Scale'].default_value = scale
    tex.inputs['Detail'].default_value = 8.0
    tex.inputs['Roughness'].default_value = 0.65
    l.new(coord.outputs['Object'], tex.inputs['Vector'])
    ramp = n.new('ShaderNodeValToRGB')
    el = ramp.color_ramp.elements
    el[0].position, el[0].color = 0.36, rig.linear(a)
    el[1].position, el[1].color = 0.66, rig.linear(b)
    l.new(tex.outputs['Fac'], ramp.inputs['Fac'])
    l.new(ramp.outputs['Color'], p.inputs['Base Color'])
    bump = n.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = relief
    bump.inputs['Distance'].default_value = 0.12
    l.new(tex.outputs['Fac'], bump.inputs['Height'])
    l.new(bump.outputs['Normal'], p.inputs['Normal'])
    return m


# ---------- meshes ----------


def link(obj):
    bpy.context.scene.collection.objects.link(obj)
    return obj


def bevel(obj, width, segments=2):
    if width > 0:
        b = obj.modifiers.new('bev', 'BEVEL')
        b.width = width
        b.segments = segments
        b.limit_method = 'ANGLE'
        b.angle_limit = math.radians(25)
        b.harden_normals = False
    return obj


def tone_faces(obj, seed=0, bias=0.0, spread=0.55, jitter=0.34, fn=None):
    """Give every face a tone (0 deep .. 1 white hot) from its normal plus a seeded jitter."""
    me = obj.data
    rnd = random.Random(seed)
    attr = me.attributes.get('tone') or me.attributes.new('tone', 'FLOAT', 'FACE')
    rot = obj.matrix_basis.to_3x3()
    values = []
    for poly in me.polygons:
        nrm = (rot @ poly.normal).normalized()
        k = 0.47 + bias + nrm.dot(LIGHT) * spread * 0.5 + (rnd.random() - 0.5) * jitter
        if fn:
            k = fn(k, obj.matrix_basis @ poly.center)
        values.append(max(0.02, min(1.0, k)))
    attr.data.foreach_set('value', values)


def mesh(verts, faces, material, smooth=False, bev=0.0, name='m', loc=(0, 0, 0), rot=(0, 0, 0), seed=None,
         bias=0.0, tone=None, spread=0.55, jitter=0.34, bev_seg=2):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.update()
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    obj.location = loc
    obj.rotation_euler = rot
    for poly in me.polygons:
        poly.use_smooth = smooth
    me.materials.append(material)
    link(obj)
    bpy.context.view_layer.update()
    if seed is not None:
        tone_faces(obj, seed, bias, spread, jitter, tone)
    return bevel(obj, bev, bev_seg)


def extrude(pts, depth, material, y=0.0, bev=0.04, smooth=False, **kw):
    """Polygon in the XZ plane (list of (x, z)), extruded from y - depth/2 to y + depth/2."""
    n = len(pts)
    verts = [(x, y - depth / 2, z) for x, z in pts] + [(x, y + depth / 2, z) for x, z in pts]
    faces = [list(range(n)), [n + i for i in reversed(range(n))]]
    faces += [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)]
    obj = mesh(verts, faces, material, smooth=smooth, bev=bev, bev_seg=3, **kw)
    if smooth:
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        bpy.ops.object.shade_auto_smooth(angle=math.radians(40))
        obj.select_set(False)
    return obj


def box(center, size, material, bev=0.04, rot=(0, 0, 0)):
    x, y, z = (s / 2 for s in size)
    v = [(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z), (-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)]
    f = [[0, 1, 2, 3], [4, 7, 6, 5], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]]
    return mesh(v, f, material, bev=bev, loc=center, rot=rot, bev_seg=3)


def lathe(profile, material, seg=64, loc=(0, 0, 0), rot=(0, 0, 0), smooth=True, bev=0.0, scale=(1, 1, 1), **kw):
    """Revolve [(radius, z)] around Z."""
    verts, rings = [], []
    for r, z in profile:
        if r <= 1e-5:
            rings.append([len(verts)])
            verts.append((0, 0, z * scale[2]))
        else:
            rings.append(list(range(len(verts), len(verts) + seg)))
            verts += [(math.cos(i / seg * TAU) * r * scale[0], math.sin(i / seg * TAU) * r * scale[1], z * scale[2])
                      for i in range(seg)]
    faces = []
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            if len(a) == 1:
                faces.append([a[0], b[j], b[i]])
            elif len(b) == 1:
                faces.append([a[i], a[j], b[0]])
            else:
                faces.append([a[i], a[j], b[j], b[i]])
    obj = mesh(verts, faces, material, smooth=smooth, bev=bev, loc=loc, rot=rot, **kw)
    if smooth:
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        bpy.ops.object.shade_auto_smooth(angle=math.radians(35))
        obj.select_set(False)
    return obj


FRONT = (math.radians(90), 0, 0)  # lathe axis towards the camera


def tube(points, radius, material, cyclic=False, smooth=True, taper=None):
    cu = bpy.data.curves.new('t', 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = radius
    cu.bevel_resolution = 5
    cu.use_fill_caps = True
    sp = cu.splines.new('BEZIER' if smooth else 'POLY')
    if smooth:
        sp.bezier_points.add(len(points) - 1)
        for i, p in enumerate(points):
            bp = sp.bezier_points[i]
            bp.co = p
            bp.handle_left_type = bp.handle_right_type = 'AUTO'
            bp.radius = taper[i] if taper else 1.0
    else:
        sp.points.add(len(points) - 1)
        for i, p in enumerate(points):
            sp.points[i].co = (*p, 1)
            sp.points[i].radius = taper[i] if taper else 1.0
    sp.use_cyclic_u = cyclic
    cu.materials.append(material)
    obj = bpy.data.objects.new('t', cu)
    link(obj)
    return obj


def ball(center, r, material, scale=(1, 1, 1)):
    seg, rings = 32, 16
    prof = [(math.sin(i / rings * math.pi) * r, -math.cos(i / rings * math.pi) * r) for i in range(rings + 1)]
    prof[0], prof[-1] = (0, -r), (0, r)
    return lathe(prof, material, seg=seg, loc=center, scale=scale)


def ring(center, major, minor, material, rot=FRONT, seg=96):
    pts = [(math.cos(i / seg * TAU) * major, math.sin(i / seg * TAU) * major) for i in range(seg)]
    verts, faces, k = [], [], 12
    for cx, cy in pts:
        d = Vector((cx, cy, 0)).normalized()
        for j in range(k):
            a = j / k * TAU
            verts.append((cx + d.x * math.cos(a) * minor, cy + d.y * math.cos(a) * minor, math.sin(a) * minor))
    for i in range(seg):
        for j in range(k):
            a, b = i * k + j, ((i + 1) % seg) * k + j
            c, d = ((i + 1) % seg) * k + (j + 1) % k, i * k + (j + 1) % k
            faces.append([a, b, c, d])
    return mesh(verts, faces, material, smooth=True, loc=center, rot=rot)


def ngon(n, r, rot=0.0, cx=0.0, cz=0.0, sx=1.0, sz=1.0):
    return [(cx + math.cos(rot + i / n * TAU) * r * sx, cz + math.sin(rot + i / n * TAU) * r * sz) for i in range(n)]


def star_pts(n, outer, inner, rot=math.pi / 2, cx=0.0, cz=0.0):
    out = []
    for i in range(n * 2):
        a = rot + i * math.pi / n
        r = inner if i % 2 else outer
        out.append((cx + math.cos(a) * r, cz + math.sin(a) * r))
    return out


def cut(outline, depth, material, y=0.0, table=0.55, seed=1, center=None, back=0.6, bev=0.008, offset=0.5, **kw):
    """A brilliant-style stone seen from the front: girdle outline, raised table, star facets."""
    n = len(outline)
    cx = center[0] if center else sum(p[0] for p in outline) / n
    cz = center[1] if center else sum(p[1] for p in outline) / n
    verts = [(x, y, z) for x, z in outline]
    # the table is turned half a step so the crown splits into triangles
    for i in range(n):
        ax, az = outline[i]
        bx, bz = outline[(i + 1) % n]
        px, pz = ax + (bx - ax) * offset, az + (bz - az) * offset
        verts.append((cx + (px - cx) * table, y - depth, cz + (pz - cz) * table))
    verts.append((cx, y + depth * back, cz))
    faces = []
    for i in range(n):
        j = (i + 1) % n
        faces.append([i, j, n + i])
        faces.append([j, n + j, n + i])
        faces.append([j, i, 2 * n])
    faces.append([n + i for i in range(n)])
    return mesh(verts, faces, material, bev=bev, seed=seed, bev_seg=1, **kw)


def point_crystal(base, length, width, material, lean=0.0, depth_lean=0.0, seed=1, sides=6, tip=None, bias=0.0,
                  double=False, spin=None, **kw):
    """A hexagonal crystal point growing from base; lean tilts it sideways (positive = right)."""
    rnd = random.Random(seed)
    tip = tip if tip is not None else min(length * 0.34, width * 1.7)
    spin = spin if spin is not None else rnd.uniform(0.1, 0.9)
    verts = []
    low = tip * 0.6 if double else 0.0
    for level, (z, s) in enumerate([(low, 0.86), (length - tip, 1.0)]):
        for i in range(sides):
            a = spin + i / sides * TAU
            r = width * s * rnd.uniform(0.9, 1.1)
            dz = rnd.uniform(-0.05, 0.05) * length if level else 0.0
            verts.append((math.cos(a) * r, math.sin(a) * r, z + dz))
    verts.append((rnd.uniform(-0.25, 0.25) * width, -width * 0.18, length))
    top = len(verts) - 1
    faces = []
    for i in range(sides):
        j = (i + 1) % sides
        faces.append([i, j, sides + j, sides + i])
        faces.append([sides + i, sides + j, top])
    if double:
        verts.append((0, 0, 0))
        faces += [[(i + 1) % sides, i, len(verts) - 1] for i in range(sides)]
    else:
        faces.append(list(reversed(range(sides))))
    return mesh(verts, faces, material, bev=width * 0.045, loc=base, rot=(depth_lean, lean, 0), seed=seed, bias=bias,
                bev_seg=1, **kw)


def rock(center, size, material, seed=1, rough=0.18, sub=4, smooth=False, scale=(1, 1, 1)):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=size)
    off = Vector((seed * 1.37, seed * 2.11, seed * 0.73))
    for v in bm.verts:
        d = v.co.normalized()
        k = noise.fractal(d * 1.7 + off, 0.9, 2.1, 4)
        cell = noise.voronoi(d * 2.4 + off)[0][0]
        v.co *= 1.0 + k * rough + (cell - 0.35) * rough * 0.9
        v.co.x *= scale[0]
        v.co.y *= scale[1]
        v.co.z *= scale[2]
    me = bpy.data.meshes.new('rock')
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new('rock', me)
    obj.location = center
    for poly in me.polygons:
        poly.use_smooth = smooth
    me.materials.append(material)
    return link(obj)


def text(body, size, material, loc=(0, 0, 0), extrude_d=0.06, offset=0.0):
    cu = bpy.data.curves.new('f', 'FONT')
    cu.body = body
    cu.size = size
    cu.align_x = cu.align_y = 'CENTER'
    cu.extrude = extrude_d
    cu.bevel_depth = 0.014
    cu.offset = offset
    cu.materials.append(material)
    obj = bpy.data.objects.new('f', cu)
    obj.location = loc
    obj.rotation_euler = FRONT
    return link(obj)


def transform_all(objs, matrix):
    bpy.context.view_layer.update()
    for o in objs:
        o.matrix_world = matrix @ o.matrix_world


def objects_since(before):
    return [o for o in bpy.context.scene.collection.objects if o.name not in before]


def names():
    return {o.name for o in bpy.context.scene.collection.objects}


def turn(objs, angle, pivot=(0, 0, 0), axis='Y'):
    """Rotate already-built objects about an axis through pivot."""
    p = Vector(pivot)
    transform_all(objs, Matrix.Translation(p) @ Matrix.Rotation(angle, 4, axis) @ Matrix.Translation(-p))


# ---------- finishing ----------


def shoot(size, samples=None):
    scene = bpy.context.scene
    if samples:
        scene.cycles.samples = samples
    scene.render.resolution_x = scene.render.resolution_y = size
    with tempfile.TemporaryDirectory() as tmp:
        path = os.path.join(tmp, 'r.png')
        scene.render.filepath = path
        bpy.ops.render.render(write_still=True)
        return Image.open(path).convert('RGBA')


def keyline(img, px):
    if px <= 0:
        return img
    k = int(px * 2) | 1
    grown = img.getchannel('A').filter(ImageFilter.MaxFilter(max(3, k))).filter(ImageFilter.GaussianBlur(0.8))
    base = Image.new('RGBA', img.size, (*rig.INK, 0))
    base.putalpha(grown)
    base.alpha_composite(img)
    return base


def grade(img, sat=1.14, contrast=1.06, bright=1.02):
    a = img.getchannel('A')
    rgb = img.convert('RGB')
    rgb = ImageEnhance.Color(rgb).enhance(sat)
    rgb = ImageEnhance.Contrast(rgb).enhance(contrast)
    rgb = ImageEnhance.Brightness(rgb).enhance(bright)
    rgb.putalpha(a)
    return rgb


def sparkle(img, x, y, r, color=(255, 255, 255), a=255):
    """Four-point twinkle, x y r as fractions of the image."""
    w, h = img.size
    s = 4
    layer = Image.new('L', (w * s, h * s), 0)
    d = ImageDraw.Draw(layer)
    cx, cy, rr = x * w * s, y * h * s, r * w * s
    t = rr * 0.13
    d.polygon([(cx, cy - rr), (cx + t, cy - t), (cx + rr * 0.72, cy), (cx + t, cy + t), (cx, cy + rr),
               (cx - t, cy + t), (cx - rr * 0.72, cy), (cx - t, cy - t)], fill=a)
    d.ellipse([cx - t * 1.3, cy - t * 1.3, cx + t * 1.3, cy + t * 1.3], fill=a)
    layer = layer.resize((w, h), Image.LANCZOS)
    soft = layer.filter(ImageFilter.GaussianBlur(w * r * 0.22)).point(lambda v: min(255, int(v * 1.6)))
    for mask, col in ((soft, color), (layer, (255, 255, 255))):
        tint = Image.new('RGBA', (w, h), (*col, 0))
        tint.putalpha(mask)
        img.alpha_composite(tint)
    return img


def halo(img, color, radius, strength):
    """A soft coloured glow behind the sprite."""
    a = img.getchannel('A')
    k = max(3, int(radius * 0.6) | 1)
    glow = a.filter(ImageFilter.MaxFilter(k)).filter(ImageFilter.GaussianBlur(radius))
    glow = glow.point(lambda v: min(255, int(v * strength)))
    # fade out before the square edge
    w, h = img.size
    edge = Image.new('L', (w, h), 0)
    m = int(w * 0.035)
    ImageDraw.Draw(edge).rectangle([m, m, w - m, h - m], fill=255)
    glow = ImageChops.multiply(glow, edge.filter(ImageFilter.GaussianBlur(w * 0.025)))
    base = Image.new('RGBA', img.size, (*color, 0))
    base.putalpha(glow)
    base.alpha_composite(img)
    return base


def fit(img, size, margin, bottom=False):
    """Crop to the model and scale it to fill the square, less a margin."""
    box_ = img.getchannel('A').point(lambda v: 255 if v > 12 else 0).getbbox()
    img = img.crop(box_)
    room = size - 2 * margin
    k = min(room / img.width, room / img.height)
    img = img.resize((max(1, round(img.width * k)), max(1, round(img.height * k))), Image.LANCZOS)
    out = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    y = size - margin - img.height if bottom else (size - img.height) // 2
    out.alpha_composite(img, ((size - img.width) // 2, y))
    return out


def save(img, name, quality=84, alpha_quality=90):
    path = os.path.join(rig.ASSETS, name + '.webp')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path, 'WEBP', quality=quality, method=6, alpha_quality=alpha_quality)
    return path


# ---------- v4: fuller modelling and a richer finish ----------


def studio():
    """Extra lights over rig.reset(): hard coloured rims from behind and a small glint source."""
    rig._area((-3.6, 3.4, 2.8), 520, (0.55, 0.92, 1.0), 1.2)
    rig._area((4.2, 2.6, -1.2), 420, (1.0, 0.62, 0.32), 1.4)
    rig._area((-1.8, -4.6, 3.0), 90, (1.0, 0.98, 0.95), 0.45)
    rig._area((1.2, -1.5, -4.0), 60, (0.85, 0.55, 1.0), 2.0)


def _area2(pts):
    return sum(pts[i][0] * pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * pts[i][1]
               for i in range(len(pts)))


def _densify(pts, step):
    out = []
    for i, a in enumerate(pts):
        b = pts[(i + 1) % len(pts)]
        n = max(1, int(math.hypot(b[0] - a[0], b[1] - a[1]) / step))
        out += [(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) for k in range(n)]
    return out


def _inside(p, pts):
    x, z, hit = p[0], p[1], False
    for i, a in enumerate(pts):
        b = pts[(i + 1) % len(pts)]
        if (a[1] > z) != (b[1] > z) and x < a[0] + (z - a[1]) / (b[1] - a[1]) * (b[0] - a[0]):
            hit = not hit
    return hit


def _edge_dist(p, pts):
    best = 1e9
    for i, a in enumerate(pts):
        b = pts[(i + 1) % len(pts)]
        ex, ez = b[0] - a[0], b[1] - a[1]
        t = max(0.0, min(1.0, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ez) / (ex * ex + ez * ez + 1e-12)))
        best = min(best, math.hypot(p[0] - a[0] - ex * t, p[1] - a[1] - ez * t))
    return best


def pillow(pts, depth, material, y=0.0, bulge=0.2, width=0.25, step=0.045, crease=55.0, **kw):
    """An outline in XZ with a domed, rounded front: the soft, solid volume of a toy."""
    pts = _densify(pts, step)
    if _area2(pts) < 0:
        pts.reverse()
    n = len(pts)
    xs, zs = [p[0] for p in pts], [p[1] for p in pts]
    inner = []
    row, z = 0, min(zs) + step
    while z < max(zs):
        x = min(xs) + (step * 0.5 if row % 2 else step)
        while x < max(xs):
            if _inside((x, z), pts) and _edge_dist((x, z), pts) > step * 0.45:
                inner.append((x, z))
            x += step
        z += step * 0.866
        row += 1
    res = geometry.delaunay_2d_cdt([Vector(p) for p in pts + inner], [(i, (i + 1) % n) for i in range(n)],
                                   [list(range(n))], 1, 1e-6)
    flat, tris, orig = res[0], res[2], res[3]
    verts = []
    for v in flat:
        t = min(1.0, _edge_dist((v.x, v.y), pts) / width)
        verts.append((v.x, y - depth / 2 - bulge * math.sqrt(max(0.0, 1 - (1 - t) ** 2)), v.y))
    faces = [list(f) for f in tris]
    # side wall and flat back, sharing the front's boundary vertices
    where = {}
    for i, src in enumerate(orig):
        for s in src:
            if s < n:
                where[s] = i
    back = len(verts)
    verts += [(x, y + depth / 2, z) for x, z in pts]
    for i in range(n):
        j = (i + 1) % n
        faces.append([where[i], where[j], back + j, back + i])
    faces.append([back + i for i in range(n)])
    obj = mesh(verts, faces, material, smooth=True, **kw)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.shade_auto_smooth(angle=math.radians(crease))
    obj.select_set(False)
    return obj


def stroke(path, width, caps=8):
    """The closed outline of a thick polyline [(x, z)] with rounded ends and mitred joins."""
    pts = [Vector(p) for p in path]
    half = width / 2
    dirs = [(pts[i + 1] - pts[i]).normalized() for i in range(len(pts) - 1)]

    def side(sign):
        out = []
        for i, p in enumerate(pts):
            d0 = dirs[max(0, i - 1)]
            d1 = dirs[min(len(dirs) - 1, i)]
            n0, n1 = Vector((-d0.y, d0.x)) * sign, Vector((-d1.y, d1.x)) * sign
            m = (n0 + n1).normalized()
            out.append(p + m * (half / max(0.35, m.dot(n0))))
        return out

    def cap(p, d):
        a0 = math.atan2(d.x, -d.y)
        return [p + Vector((math.cos(a0 - math.pi * k / caps), math.sin(a0 - math.pi * k / caps))) * half
                for k in range(1, caps)]

    left, right = side(1), side(-1)
    out = left + cap(pts[-1], dirs[-1]) + list(reversed(right)) + cap(pts[0], -dirs[0])
    return [(v.x, v.y) for v in out]


def _tint(mask, color, k):
    solid = Image.new('RGB', mask.size, color)
    black = Image.new('RGB', mask.size, (0, 0, 0))
    return Image.composite(solid, black, mask.point(lambda v: min(255, int(v * k))))


def gloss_sheen(rgb, a, k):
    """The toy-gloss pass: a curved window reflection over the top half, a lit lip on every upper edge,
    a violet shade pooling underneath."""
    s = rgb.width
    box_ = a.point(lambda v: 255 if v > 12 else 0).getbbox() or (0, 0, s, s)
    x0, y0, x1, y1 = box_
    w, h = x1 - x0, y1 - y0
    ramp = Image.linear_gradient('L').resize((s, max(1, int(h * 0.56))))
    fade = Image.new('L', (s, s), 0)
    fade.paste(ramp.point(lambda v: int((255 - v) * 0.75 + 40)), (0, y0))
    dome = Image.new('L', (s, s), 0)
    ImageDraw.Draw(dome).ellipse([x0 - w * 0.25, y0 - h * 0.5, x1 + w * 0.25, y0 + h * 0.46], fill=255)
    shine = ImageChops.multiply(ImageChops.multiply(dome.filter(ImageFilter.GaussianBlur(s * 0.006)), fade), a)
    rgb = ImageChops.screen(rgb, _tint(shine, (255, 250, 255), 0.42 * k))
    d = max(2, round(s / 64))
    lip = ImageChops.subtract(a, ImageChops.offset(a, 0, d)).filter(ImageFilter.GaussianBlur(d * 0.35))
    rgb = ImageChops.screen(rgb, _tint(ImageChops.multiply(lip, a), (255, 255, 255), 0.75 * k))
    low = Image.new('L', (s, s), 0)
    low.paste(Image.linear_gradient('L').resize((s, max(1, int(h * 0.42)))), (0, y1 - int(h * 0.42)))
    shade = ImageChops.multiply(low, a).point(lambda v: int(v * 0.34 * k))
    return Image.composite(ImageChops.multiply(rgb, Image.new('RGB', rgb.size, (132, 84, 190))), rgb, shade)


def extruded(img, px):
    """Stack darkened copies of the sprite below itself, so it stands up like a moulded token."""
    a = img.getchannel('A')
    side = ImageChops.multiply(img.convert('RGB'), Image.new('RGB', img.size, (130, 72, 104)))
    side.putalpha(a)
    out = Image.new('RGBA', img.size, (0, 0, 0, 0))
    for i in range(px, 0, -1):
        layer = Image.new('RGBA', img.size, (0, 0, 0, 0))
        layer.paste(side, (0, i))
        out.alpha_composite(layer)
    out.alpha_composite(img)
    return out


def finish(img, size, margin=5, bounce=(130, 225, 255), rim=0.6, bloom=0.5, line=3.6, sparks=(), glow=None,
           sat=1.18, contrast=1.1, crop=True, gloss=0.0, thick=0.0):
    """Fit, grade, add edge light and bloom, ink the silhouette, drop a soft shadow and scale down.

    crop=False keeps the camera's framing (the rank medals must stay dead centre)."""
    s = size * 2
    pad = int((margin + line) * 2)
    img = fit(img, s, pad + round(s * thick * 0.6)) if crop else img.resize((s, s), Image.LANCZOS)
    img = grade(img, sat=sat, contrast=contrast, bright=1.01)
    a = img.getchannel('A')
    d = max(2, round(s / 80))
    rgb = img.convert('RGB')
    for dx, col, k in ((d, (255, 250, 232), rim), (-d, bounce, rim * 0.85)):
        edge = ImageChops.subtract(a, ImageChops.offset(a, dx, dx)).filter(ImageFilter.GaussianBlur(d * 0.4))
        rgb = ImageChops.screen(rgb, _tint(ImageChops.multiply(edge, a), col, k))
    hot = rgb.convert('L').point(lambda v: max(0, min(255, (v - 218) * 7)))
    hot = ImageChops.multiply(hot, a).filter(ImageFilter.GaussianBlur(s * 0.02))
    rgb = ImageChops.screen(rgb, _tint(hot, (255, 240, 210), bloom))
    if gloss:
        rgb = gloss_sheen(rgb, a, gloss)
    rgb.putalpha(a)
    if thick:
        rgb = extruded(rgb, round(s * thick))
    img = keyline(rgb, line * 2)
    under = Image.new('RGBA', (s, s), (16, 8, 34, 0))
    drop = Image.new('L', (s, s), 0)
    drop.paste(img.getchannel('A'), (0, round(s * 0.022)))  # pasted, not offset: offset wraps to the top edge
    under.putalpha(drop
                   .filter(ImageFilter.GaussianBlur(s * 0.014)).point(lambda v: int(v * 0.5)))
    under.alpha_composite(img)
    img = under
    if glow:
        img = halo(img, glow[0], s * 0.045, glow[1])
    for x, y, r in sparks:
        sparkle(img, x, y, r)
    img = img.resize((size, size), Image.LANCZOS)
    return img.filter(ImageFilter.UnsharpMask(radius=0.9, percent=55, threshold=1))


# ---------- shapes shared by every icon ----------


def disc(r, depth, material, y=0.0, bev=0.06, seg=96, x=0.0, z=0.0):
    return lathe([(0, -depth / 2), (r - bev, -depth / 2), (r, -depth / 2 + bev), (r, depth / 2 - bev),
                    (r - bev, depth / 2), (0, depth / 2)], material, seg=seg, rot=FRONT, loc=(x, y, z))


def grouped(before, angle=0.0, axis='Y', move=(0, 0, 0), scale=1.0):
    objs = objects_since(before)
    if scale != 1.0:
        transform_all(objs, Matrix.Scale(scale, 4))
    if angle:
        turn(objs, angle, axis=axis)
    if move != (0, 0, 0):
        transform_all(objs, Matrix.Translation(move))
    return objs


def circle(r, cx=0.0, cz=0.0, n=48, sx=1.0, sz=1.0):
    return ngon(n, r, 0, cx, cz, sx, sz)


def heart_pts(size, cx=0.0, cz=0.0, n=56):
    """A heart with its point at (cx, cz), lobes upwards, `size` tall."""
    out = []
    for i in range(n):
        t = math.pi + i / n * TAU
        x = 16 * math.sin(t) ** 3
        z = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        out.append((cx + x / 29 * size, cz + (z + 17) / 29 * size))
    return out


def arc_pts(r, a0, a1, n=20, cx=0.0, cz=0.0):
    return [(cx + math.cos(math.radians(a0 + (a1 - a0) * i / n)) * r, cz + math.sin(math.radians(a0 + (a1 - a0) * i / n)) * r)
            for i in range(n + 1)]


def curve(start, *segments, steps=14):
    """Sample a chain of cubic beziers [(c1, c2, end), ...] into a polygon."""
    out, p0 = [], Vector(start)
    for c1, c2, end in segments:
        p1, p2, p3 = Vector(c1), Vector(c2), Vector(end)
        for i in range(steps):
            t = i / steps
            out.append(tuple(p0 * (1 - t) ** 3 + p1 * 3 * t * (1 - t) ** 2 + p2 * 3 * t * t * (1 - t) + p3 * t ** 3))
        p0 = p3
    return out


def gear_pts(teeth, outer, inner, cx=0.0, cz=0.0, spin=0.0):
    pts = []
    for i in range(teeth):
        base = i / teeth * TAU + spin
        step = TAU / teeth
        for frac, r in ((-0.3, inner), (-0.17, outer), (0.17, outer), (0.3, inner), (0.5, inner * 0.99)):
            pts.append((cx + math.cos(base + frac * step) * r, cz + math.sin(base + frac * step) * r))
    return pts


# ---------- version 8: one toolbox (docs/DESIGN_V8.md, section 2) ----------
#
# Every symbol of the game is one function below. Each builds its model around the origin, about 2.4 units
# across, so any other script can call it, then move or shrink what it made with grouped().

rad = math.radians


def _worked(name, *tones, lift=0.0, **kw):
    """hammers_lib's worn material, with its wear and dirt sized for a model of icon proportions.

    lift = a little light of its own, so metal keeps its colour where a small picture has nothing to reflect.
    """
    unit, H.U = H.U, 1 / 26
    try:
        m = H.worked(*tones, name=name, **kw)
    finally:
        H.U = unit
    p = m.node_tree.nodes['Principled BSDF']
    if lift:
        m.node_tree.links.new(p.inputs['Base Color'].links[0].from_socket, p.inputs['Emission Color'])
        p.inputs['Emission Strength'].default_value = lift
    return m


def brass(rough=0.24):
    return _worked('brass', '#E2920F', '#FFC62C', '#FFD54A', edge='#FFF8D6', metal=0.72, rough=rough, coat=0.4,
                   lift=0.16, strength=0, dirt=0.8, soot='#6B3208', reach=6.0)


def pale_brass():
    return _worked('pale', '#FFDC84', '#FFE9A6', '#FFEFBC', edge='#FFFFFF', metal=0.3, rough=0.24, coat=0.7,
                   lift=0.22, strength=0, dirt=0.6, soot='#9A5A14', reach=4.0)


def old_brass():
    """The sunken parts: what a raised part stands out against."""
    return _worked('old', '#A85C0C', '#D8851A', '#E39426', edge='#FFD270', lift=0.05, metal=0.55, rough=0.42, coat=0.1,
                   strength=0, dirt=0.8, soot='#3C1A06')


def iron(rough=0.3):
    return _worked('iron', '#8FA3BE', '#C6D5E8', '#DDE8F5', edge='#FFFFFF', metal=0.72, rough=rough, coat=0.3,
                   strength=0, dirt=0.8, soot='#33404F', reach=6.0)


def walnut(axis='x', light=0.0):
    a, b, c = '#7A3D1B', '#B56A32', '#E0A05C'
    if light:
        a, b, c = (mix(h, '#FFD9A0', light) for h in (a, b, c))
    return _worked('walnut', a, b, c, edge='#FFD39A', grain=axis, rough=0.36, coat=0.5, strength=0.03, scale=0.55, lift=0.05,
                   dirt=0.7, reach=6.0)


def hide(dark, main, light):
    return _worked('hide', dark, main, mix(main, light, 0.25), edge=mix(light, '#FFFFFF', 0.35), rough=0.42, coat=0.35,
                   strength=0, dirt=0.6, lift=0.05)


def enamelled(color, glow=0.1, rough=0.14):
    return rig.material('e' + color, color, metal=0.0, rough=rough, coat=1.0, emit=color, emit_strength=glow)


STONES = {
    'cyan': ('#064C9C', '#08A6EE', '#70EAFF'),
    'ruby': ('#7C0A20', '#E5324A', '#FFA0A0'),
    'garnet': ('#6A0830', '#D21E58', '#FF9CBC'),
    'emerald': ('#05592F', '#1FCB74', '#A4FFC8'),
    'sapphire': ('#0C2F86', '#2F86F0', '#A8D8FF'),
    'amber': ('#A83A08', '#FF8A1F', '#FFDC8A'),
    'gilt': ('#C67A0C', '#FFD648', '#FFF8CC'),
}


def stone(kind, glow=0.3, cells=1.6, amount=0.2):
    deep, base, light = STONES[kind]
    m = jewel('st-' + kind, deep, base, light, glow=glow, metal=0.2, rough=0.08, cells=cells, amount=amount)
    return m


def facet(outline, y, height, mat_, table=0.55, seed=2, mid=0.82, back=0.4):
    """A brilliant seen from above: girdle, crown, a big bright table. For set stones, facing the camera."""
    n = len(outline)
    cx, cz = sum(p[0] for p in outline) / n, sum(p[1] for p in outline) / n

    def at(k, yy, half):
        out = []
        for i in range(n):
            a, b = outline[i], outline[(i + 1) % n]
            px, pz = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) if half else a
            out.append((cx + (px - cx) * k, yy, cz + (pz - cz) * k))
        return out

    verts = at(1, y, False) + at(mid * 1.05, y - height * 0.6, True) + at(table, y - height, False)
    verts.append((cx, y + height * back, cz))
    faces = [[2 * n + i for i in range(n)]]
    for i in range(n):
        j = (i + 1) % n
        faces += [[i, j, n + i], [n + i, j, n + j], [n + i, n + j, 2 * n + j], [2 * n + i, n + i, 2 * n + j],
                  [j, i, 3 * n]]

    def tone(k, c):
        if c.y < y - height * 0.99:
            return 0.66
        a = math.atan2(c.z - cz, c.x - cx)
        lit = math.cos(a - rad(125))
        cell = int((a + math.pi) / TAU * n * 2)
        return max(0.06, min(0.97, 0.45 + lit * 0.34 + (0.13, -0.1)[cell % 2]))

    return mesh(verts, faces, mat_, bev=0.012, bev_seg=1, seed=seed, tone=tone)


def set_stone(x, z, r, kind, y, bezel=None, n=8, glow=0.3):
    ring((x, y, z), r * 1.1, r * 0.24, bezel or brass())
    facet(ngon(n, r, rad(22.5), x, z), y - r * 0.05, r * 0.5, stone(kind, glow), seed=int(r * 100))


# the gem's side view, shared by the coin's relief
GEM_SIDE = [(-0.5, 0.62), (0.5, 0.62), (0.98, 0.14), (0.0, -0.92), (-0.98, 0.14)]


def gem_relief(size, y, mat_, height=0.2):
    """The gem symbol carved in metal: crown, girdle line, pavilion."""
    top = [(-0.5, 0.62), (0.0, 0.62), (0.5, 0.62)]
    mid = [(-0.98, 0.14), (-0.36, 0.14), (0.36, 0.14), (0.98, 0.14)]
    low = (0.0, -0.92)
    lift = {top[1]: 0.55, mid[1]: 1.0, mid[2]: 1.0}
    pts = top + mid + [low]
    verts = [(x * size, y - height * lift.get((x, z), 0.12), z * size) for x, z in pts]
    verts += [(x * size, y + 0.05, z * size) for x, z in pts]
    faces = [[0, 3, 4], [0, 4, 1], [1, 4, 5], [1, 5, 2], [2, 5, 6], [3, 7, 4], [4, 7, 5], [5, 7, 6]]
    rim = [0, 1, 2, 6, 7, 3]
    faces += [[a, b, b + 8, a + 8] for a, b in zip(rim, rim[1:] + rim[:1])]
    tones = iter((0.72, 0.98, 0.86, 0.5, 0.8, 0.62, 0.26, 0.44))
    return mesh(verts, faces, mat_, bev=size * 0.03, bev_seg=1, seed=1, tone=lambda k, c: next(tones, 0.4))


def coin():
    """Thick brass, a milled edge, the gem in relief."""
    before = names()
    b = brass()
    disc(1.0, 0.5, old_brass(), bev=0.06)
    for i in range(36):
        a = i / 36 * TAU
        box((math.cos(a) * 1.0, 0.02, math.sin(a) * 1.0), (0.1, 0.44, 0.1), b, bev=0.03, rot=(0, -a, 0))
    ring((0, -0.24, 0), 0.915, 0.15, b)
    disc(0.8, 0.06, old_brass(), y=-0.25, bev=0.01)
    gem_relief(0.68, -0.29, stone('gilt', 0.2, amount=0.0), 0.26)
    grouped(before, rad(-30), 'Z')
    return turn_all(before, rad(6), 'X')


def turn_all(before, angle, axis):
    objs = objects_since(before)
    turn(objs, angle, axis=axis)
    return objs


def gem(kind='cyan', tilt=10):
    """The brilliant: a visible table, a crown of kites and a deep pavilion."""
    m, n = stone(kind, 0.3, cells=1.5, amount=0.1), 8
    before = names()

    def level(r, z, off):
        return [(math.cos((i + off) / n * TAU - math.pi / 2) * r, math.sin((i + off) / n * TAU - math.pi / 2) * r, z)
                for i in range(n)]

    verts = level(0.72, 0.56, 0.5) + level(1.0, 0.36, 0.0) + level(1.24, 0.1, 0.5) + level(1.24, 0.0, 0.5)
    verts.append((0, 0, -1.3))
    faces = [list(range(n))]
    for i in range(n):
        j = (i + 1) % n
        faces += [[j, n + j, i], [i, n + j, n + i], [n + i, 2 * n + i, n + j], [n + j, 2 * n + i, 2 * n + j],
                  [2 * n + i, 2 * n + j, 3 * n + j, 3 * n + i], [3 * n + i, 4 * n, 3 * n + j]]

    def tone(k, c):
        a = math.atan2(c.x, -c.y)  # 0 faces the camera, negative is left
        cell = int(math.floor((a + math.pi) / (TAU / 16) + 0.01))
        if c.z > 0.55:
            return 0.7
        if c.z > 0.08:
            return max(0.2, min(0.99, 0.5 - a * 0.13 + (0.26, -0.14, 0.08, -0.2)[cell % 4]))
        if c.z > 0.0:
            return 0.95
        side = int(round(a / (TAU / n)))
        return {-2: 0.6, -1: 0.74, 0: 0.5, 1: 0.34, 2: 0.42}.get(side, 0.36)

    mesh(verts, faces, m, bev=0.022, bev_seg=1, seed=11, tone=tone)
    return grouped(before, rad(tilt), 'X')


def key():
    """Trefoil bow with a garnet, two teeth. Drawn upright and leaned over by the caller."""
    before = names()
    b = brass()
    for a in (90, 210, 330):
        ring((math.cos(rad(a)) * 0.43, 0, 0.78 + math.sin(rad(a)) * 0.43), 0.33, 0.145, b)
    disc(0.36, 0.34, b, z=0.78, bev=0.08)
    set_stone(0, 0.78, 0.25, 'garnet', -0.19, pale_brass(), glow=0.5)
    lathe([(0, 0.32), (0.2, 0.32), (0.27, 0.22), (0.2, 0.12), (0.145, 0.06), (0.145, -1.22), (0.21, -1.28), (0.21, -1.4),
           (0.12, -1.48), (0, -1.48)], b, seg=40)
    for z, w in ((-0.7, 0.52), (-1.12, 0.64)):
        box((0.08 + w / 2, 0, z), (w, 0.2, 0.25), b, bev=0.05)
    return grouped(before, move=(0, 0, 0.13))


def _vault(w, r, squash=0.8, n=14):
    """The curve of a barrel lid in the YZ plane."""
    return [(-math.cos(math.pi * i / n) * r, math.sin(math.pi * i / n) * r * squash) for i in range(n + 1)]


def _shell(x0, x1, profile, mat_, bev=0.03, z0=0.0):
    """Extrude a (y, z) profile along X."""
    n = len(profile)
    v = [(x0, y, z + z0) for y, z in profile] + [(x1, y, z + z0) for y, z in profile]
    f = [list(range(n)), [n + i for i in reversed(range(n))]]
    f += [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)]
    return mesh(v, f, mat_, bev=bev)


def chest(turned=-24, opened=0.0):
    """Walnut with brass bands and one ruby. opened = degrees the lid stands up."""
    before = names()
    w, d, low = 1.12, 0.72, 0.86
    b, wood_ = brass(), walnut('x')
    for i in range(3):  # planks
        box((0, 0, -0.72 + i * 0.285), (2 * w - 0.06, 2 * d - 0.06, 0.27), wood_, bev=0.035)
    for z, h in ((-0.86, 0.14), (0.0, 0.13)):
        box((0, 0, z), (2 * w + 0.08, 2 * d + 0.08, h), b, bev=0.035)
    for x in (-w + 0.07, w - 0.07):
        for y in (-d + 0.05, d - 0.05):
            box((x, y, -0.43), (0.24, 0.24, low), b, bev=0.04)
    for x in (-0.55, 0.55):
        box((x, 0, -0.43), (0.2, 2 * d + 0.05, low), b, bev=0.035)
    lid = names()
    _shell(-w + 0.02, w - 0.02, _vault(w, d - 0.02), wood_, z0=0.1)
    for x, ww in ((-w + 0.07, 0.25), (-0.55, 0.2), (0.55, 0.2), (w - 0.07, 0.25)):
        _shell(x - ww / 2, x + ww / 2, _vault(w, d + 0.05), b, z0=0.1, bev=0.035)
    box((0, -d - 0.02, 0.15), (2 * w + 0.08, 0.1, 0.14), b, bev=0.03)
    if opened:
        turn(objects_since(lid), rad(-opened), (0, d, 0.08), 'X')
    box((0, -d - 0.08, 0.0), (0.56, 0.16, 0.62), pale_brass(), bev=0.09)
    set_stone(0, 0.0, 0.19, 'ruby', -d - 0.18, b, glow=0.5)
    return grouped(before, rad(turned), 'Z')


def gift(turned=-28):
    """A wooden parcel in teal leather, strapped with brass, sealed with a gem under a bow."""
    before = names()
    skin = hide('#0A5C58', '#17998C', '#2CC4B0')
    strap, w = brass(), 0.92
    box((0, 0, -0.42), (2 * w, 2 * w, 1.14), skin, bev=0.09)
    box((0, 0, -1.0), (2 * w + 0.1, 2 * w + 0.1, 0.16), walnut('x'), bev=0.05)
    box((0, 0, 0.22), (2 * w + 0.16, 2 * w + 0.16, 0.34), hide('#0C7068', '#21B5A4', '#4ADCC6'), bev=0.09)
    for s in ((0.34, 2 * w + 0.2, 1.3), (2 * w + 0.2, 0.34, 1.3)):
        box((0, 0, -0.29), s, strap, bev=0.04)
    for s in (-1, 1):  # the bow
        tube([(0, 0, 0.44), (s * 0.34, -0.06, 0.9), (s * 0.8, -0.05, 0.98), (s * 0.84, 0, 0.66), (s * 0.4, 0, 0.5),
              (0, 0, 0.44)], 0.12, strap)
    ball((0, -0.02, 0.5), 0.2, strap)
    set_stone(0, 0.02, 0.2, 'ruby', -w - 0.14, pale_brass(), glow=0.5)
    return grouped(before, rad(turned), 'Z')


FLAME = curve((0.1, 1.2), ((0.14, 0.72), (0.86, 0.36), (0.84, -0.32)), ((0.82, -0.9), (0.4, -1.14), (0, -1.14)),
              ((-0.44, -1.14), (-0.86, -0.86), (-0.84, -0.28)), ((-0.82, 0.02), (-0.68, 0.24), (-0.56, 0.42)),
              ((-0.5, 0.2), (-0.42, 0.08), (-0.3, 0.02)), ((-0.36, 0.5), (-0.12, 0.92), (0.1, 1.2)))
TONGUE = curve((0.1, 1.0), ((0.12, 0.6), (0.72, 0.3), (0.7, -0.36)), ((0.68, -0.86), (0.34, -1.0), (0, -1.0)),
               ((-0.36, -1.0), (-0.7, -0.86), (-0.68, -0.36)), ((-0.62, 0.2), (0.04, 0.5), (0.1, 1.0)))


def flame(size=1.0, x=0.0, z=0.0, y=0.0):
    """Three layers of glass, ember outside, cream at the heart."""
    before = names()
    pillow(FLAME, 0.26, enamelled('#EE4A12', 0.28), bulge=0.28, width=0.42, step=0.05)
    pillow([(px * 0.72 + 0.02, pz * 0.7 - 0.3) for px, pz in TONGUE], 0.08, enamelled('#FF9A1C', 0.45), y=-0.36,
           bulge=0.16, width=0.3, step=0.045)
    pillow([(px * 0.42 + 0.02, pz * 0.42 - 0.56) for px, pz in TONGUE], 0.06, enamelled('#FFF0A8', 0.7), y=-0.52,
           bulge=0.1, width=0.2, step=0.035)
    return grouped(before, scale=size, move=(x, y, z))


def lantern():
    before = names()
    b = brass()
    ring((0, 0, 1.02), 0.36, 0.09, b)
    lathe([(0, 0.44), (0.8, 0.44), (0.84, 0.53), (0.74, 0.62), (0.42, 0.78), (0.3, 0.92), (0, 0.94)], b)
    glass = curve((0.5, -0.7), ((0.82, -0.46), (0.82, 0.1), (0.52, 0.44)), steps=10)
    lathe([(0, -0.7), *glass, (0, 0.44)], rig.material('glass', '#7A2C0A', rough=0.06, coat=1, emit='#C2480E',
                                                        emit_strength=0.3))
    for m, k, y in ((enamelled('#FFC42C', 0.9), 0.56, -0.74), (enamelled('#FFFBE0', 1.2), 0.3, -0.84)):
        pillow([(px * k, pz * k - 0.16 - (0.56 - k) * 0.7) for px, pz in TONGUE], 0.05, m, y=y, bulge=0.06, width=0.14,
               step=0.035)
    for a in (-48, 48, 180):
        x, y = math.sin(rad(a)), -math.cos(rad(a))
        tube([(x * 0.62, y * 0.62, -0.74), (x * 0.86, y * 0.86, -0.14), (x * 0.64, y * 0.64, 0.5)], 0.075, b)
    lathe([(0, -1.16), (0.84, -1.16), (0.92, -1.06), (0.84, -0.94), (0.66, -0.86), (0.62, -0.68), (0, -0.68)], b)
    return objects_since(before)


def trophy():
    before = names()
    b = brass()
    lathe([(0, -0.62), (0.15, -0.62), (0.13, -0.4), (0.3, -0.28), (0.62, 0.0), (0.76, 0.5), (0.8, 1.0), (0.89, 1.06),
           (0.89, 1.16), (0.76, 1.18), (0.7, 1.1), (0.62, 0.8), (0, 0.72)], b)
    for s in (-1, 1):
        tube([(s * 0.72, 0, 0.9), (s * 1.12, 0, 0.98), (s * 1.2, 0, 0.56), (s * 0.92, 0, 0.18), (s * 0.58, 0, 0.12)],
             0.1, b)
    lathe([(0, -0.8), (0.42, -0.8), (0.42, -0.7), (0.2, -0.58), (0, -0.56)], b)
    lathe([(0, -1.2), (0.72, -1.2), (0.72, -1.08), (0.58, -0.98), (0.54, -0.8), (0, -0.8)], walnut('x'))
    set_stone(0, 0.5, 0.26, 'ruby', -0.78, pale_brass(), glow=0.5)
    return objects_since(before)


def star(mat_=None, size=1.0, y=0.0):
    """Five ridged arms: one lit and one shaded plane each, so it is a star even in grey."""
    outer, inner = 1.26 * size, 0.6 * size
    pts = star_pts(5, outer, inner, cz=-0.06 * size)
    m = mat_ or _worked('star', '#FFB81E', '#FFC526', '#FFD040', edge='#FFFBE0', metal=0.6, rough=0.2, coat=0.6, lift=0.3,
                       strength=0, dirt=0)
    verts = [(x, y, z) for x, z in pts] + [(0, y - 0.46 * size, -0.06 * size)] + [(x, y + 0.3 * size, z) for x, z in pts]
    n = len(pts)
    faces = [[i, (i + 1) % n, n] for i in range(n)]
    faces += [[i, (i + 1) % n, n + 1 + (i + 1) % n, n + 1 + i] for i in range(n)]
    faces.append([n + 1 + i for i in reversed(range(n))])
    return mesh(verts, faces, m, bev=0.045 * size, bev_seg=2)


def medallion(color, r=1.16, rim=None):
    """A brass-rimmed enamel plate: the ground of xp, info, help and the bolt."""
    disc(r, 0.36, old_brass(), bev=0.06)
    ring((0, -0.14, 0), r - 0.09, 0.19, rim or brass())
    pillow(circle(r * 0.8), 0.08, enamelled(color, 0.1), y=-0.16, bulge=0.1, width=0.5, step=0.07)


BOLT = [(0.3, 1.3), (-0.72, -0.16), (-0.1, -0.16), (-0.36, -1.3), (0.74, 0.28), (0.1, 0.28), (0.62, 1.3)]


def bolt(mat_=None, size=1.0, y=0.0):
    return pillow([(x * size, z * size) for x, z in BOLT], 0.2, mat_ or pale_brass(), y=y, bulge=0.16, width=0.2,
                  step=0.05, crease=30)


def boost():
    before = names()
    medallion('#1668D8', 1.08)
    bolt(None, 1.0, -0.46)
    return objects_since(before)


def xp():
    """A brass nut with the letters standing on teal enamel."""
    before = names()
    hexa = ngon(6, 1.24, rad(90))
    pillow(hexa, 0.4, brass(), bulge=0.06, width=0.14, crease=30)
    pillow(ngon(6, 0.98, rad(90)), 0.08, enamelled('#0C7C78', 0.12), y=-0.27, bulge=0.05, width=0.3, step=0.07)
    text('XP', 1.12, pale_brass(), loc=(0, -0.46, -0.02), extrude_d=0.1, offset=0.045)
    return objects_since(before)


def streak():
    """Hits that follow each other: three chevrons climbing, each hotter than the last."""
    before = names()
    for i, color in enumerate(('#D22A18', '#FF6A14', '#FFE24A')):
        z = -0.74 + i * 0.66

        def chev(w, h, t):
            return [(-w, z - h), (0, z + t), (w, z - h), (w, z - h + t * 1.5), (0, z + t * 2.5), (-w, z - h + t * 1.5)]

        k = 1.0 - i * 0.1
        pillow(chev(1.12 * k, 0.42, 0.24), 0.36, brass(), y=i * 0.1, bulge=0.05, width=0.08, crease=30)
        inner = [(-1.0 * k, z - 0.29), (0, z + 0.33), (1.0 * k, z - 0.29), (1.0 * k, z - 0.13), (0, z + 0.5),
                 (-1.0 * k, z - 0.13)]
        pillow(inner, 0.08, enamelled(color, 0.45), y=i * 0.1 - 0.26, bulge=0.06, width=0.1, step=0.04, crease=40)
    return objects_since(before)


def stamp(turned=-20):
    """The goldsmith's hand stamp: turned walnut knob, brass foot, a ruby pad. One goal, one stamp."""
    before = names()
    wood_ = walnut('z', 0.08)
    knob = curve((0.28, -0.34), ((0.12, -0.1), (0.16, 0.16), (0.34, 0.32)), ((0.86, 0.72), (0.6, 1.24), (0, 1.24)), steps=16)
    lathe([(0, -0.34), *knob, (0, 1.24)], wood_)
    b = brass()
    ring((0, 0, -0.28), 0.26, 0.09, b, rot=(0, 0, 0))
    lathe([(0, -0.34), (0.5, -0.36), (0.66, -0.5), (0, -0.5)], b)
    box((0, 0, -0.68), (1.96, 1.3, 0.4), b, bev=0.1)
    box((0, 0, -0.98), (1.76, 1.12, 0.26), enamelled('#D8283E', 0.12, 0.35), bev=0.04)
    gem_relief(0.19, -0.66, stone('ruby', 0.3, amount=0.0), 0.05).location.z = -0.66
    return grouped(before, rad(turned), 'Z')


def mallet(head, band, grip, kind=None, length=2.5, w=0.72, r=0.44, thick=1.15):
    """The hammer of the set: barrel head with flared faces, straight handle, brass pommel."""
    before = names()
    top = length / 2
    hz, t = top - r, thick
    lathe([(0, -top + 0.05), (0.17 * t, -top + 0.05), (0.2 * t, -top + 0.25), (0.15 * t, -0.1), (0.15 * t, hz), (0, hz)], grip,
          seg=32)
    lathe([(0, -top - 0.1), (0.17 * t, -top - 0.08), (0.26 * t, -top + 0.04), (0.22 * t, -top + 0.2), (0, -top + 0.2)], band,
          seg=32)
    side = (0, rad(90), 0)
    lathe([(0, -w), (r * 0.94, -w), (r * 1.08, -w + 0.08), (r * 1.08, -w + 0.2), (r * 0.86, -w + 0.3),
           (r * 0.86, w - 0.3), (r * 1.08, w - 0.2), (r * 1.08, w - 0.08), (r * 0.94, w), (0, w)], head, seg=48,
          loc=(0, 0, hz), rot=side)
    lathe([(0, -0.22), (r * 0.98, -0.22), (r * 0.98, 0.22), (0, 0.22)], band, seg=48, loc=(0, 0, hz), rot=side,
          bev=0.04)
    if kind:
        set_stone(0, hz, 0.19, kind, -r - 0.0, pale_brass(), glow=0.5)
    return objects_since(before)


def power():
    """A blow landing: the hammer over a burst of ember."""
    before = names()
    burst_at = (-0.62, 0.0)
    pillow(star_pts(9, 1.0, 0.56, rad(8), *burst_at), 0.14, enamelled('#F5561A', 0.4), y=0.62, bulge=0.05, width=0.14,
           step=0.06, crease=30)
    pillow(star_pts(9, 0.7, 0.4, rad(28), *burst_at), 0.1, enamelled('#FFD23C', 0.6), y=0.46, bulge=0.04, width=0.1,
           step=0.05, crease=30)
    m = names()
    mallet(iron(), brass(), walnut('z', 0.1), 'amber', length=2.5, w=0.76, r=0.5)
    objs = objects_since(m)
    turn(objs, rad(18), axis='Z')
    turn(objs, rad(-42))
    transform_all(objs, Matrix.Translation((0.12, 0, 0.1)))
    return objects_since(before)


def fortune():
    """Four enamel leaves on a brass stem."""
    before = names()
    b = brass()
    tube([(0, 0.1, -0.1), (0.02, 0.1, -0.8), (0.2, 0.1, -1.24), (0.52, 0.1, -1.46)], 0.13, b)
    for k in range(4):
        leaf = names()
        pillow(heart_pts(1.2), 0.22, enamelled('#0E8A46', 0.08), bulge=0.12, width=0.16)
        pillow(heart_pts(0.94, 0, 0.12), 0.08, enamelled('#22C86E', 0.16), y=-0.2, bulge=0.2, width=0.32)
        tube([(0, -0.36, 0.1), (0.01, -0.47, 0.5), (0, -0.4, 0.84)], 0.035, enamelled('#B8FFD0', 0.3),
             taper=[1.0, 0.8, 0.2])
        grouped(leaf, rad(45 + 90 * k))
    disc(0.24, 0.3, b, y=-0.4, bev=0.07)
    ball((0, -0.52, 0), 0.15, pale_brass())
    return objects_since(before)


def cog(teeth, outer, inner, mat_, depth=0.4, y=0.0, x=0.0, z=0.0, spin=0.0):
    return extrude(gear_pts(teeth, outer, inner, x, z, spin), depth, mat_, y=y, bev=0.07)


def buddy():
    """A cog with two feet: a helper you wind up, not a face on a badge."""
    before = names()
    b = brass()
    cog(8, 1.12, 0.88, b, 0.5, z=0.16, spin=rad(22.5))
    ring((0, -0.26, 0.16), 0.74, 0.1, pale_brass())
    pillow(circle(0.7, 0, 0.16), 0.1, enamelled('#FFF0D2', 0.18, 0.3), y=-0.26, bulge=0.14, width=0.5, step=0.06)
    for s in (-1, 1):
        ball((s * 0.27, -0.5, 0.2), 0.165, enamelled('#2A130C', 0.0, 0.05), scale=(1, 0.5, 1.45))
        ball((s * 0.27 - 0.05, -0.6, 0.31), 0.06, enamelled('#FFFFFF', 1.0))
        ball((s * 0.52, -0.42, -0.06), 0.11, enamelled('#FF8A5C', 0.2, 0.4), scale=(1.2, 0.4, 0.7))
        tube([(s * 0.4, 0, -0.6), (s * 0.42, 0, -1.0)], 0.17, iron())
        ball((s * 0.48, -0.16, -1.08), 0.34, walnut('x', 0.05), scale=(1.15, 1.35, 0.66))
    tube([(-0.12, -0.5, -0.1), (0, -0.52, -0.16), (0.12, -0.5, -0.1)], 0.035, enamelled('#2A130C', 0.0, 0.05))
    return grouped(before, rad(-14), 'Z')


def _fold(xs, ys, z0, z1, thick, mat_a, mat_b, slope=0.16):
    for i in range(len(xs) - 1):
        a, c = (i % 2) * slope, ((i + 1) % 2) * slope
        v = [(xs[i], ys[i], z0 + a), (xs[i + 1], ys[i + 1], z0 + c), (xs[i + 1], ys[i + 1], z1 + c), (xs[i], ys[i], z1 + a)]
        v += [(x, y + thick, z) for x, y, z in v]
        mesh(v, [[0, 1, 2, 3], [7, 6, 5, 4], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]],
             mat_a if i % 2 == 0 else mat_b, bev=0.03)


def journey_map():
    """The folded path with a flag at its end."""
    before = names()
    xs, ys = [-1.24, -0.42, 0.42, 1.24], [0.0, -0.3, 0.0, -0.3]
    _fold(xs, ys, -1.12, 0.3, 0.16, mat('#FFE9BE', rough=0.6), mat('#E2B878', rough=0.6), 0.2)

    def front(x):
        for i in range(3):
            if x <= xs[i + 1] or i == 2:
                t = (x - xs[i]) / (xs[i + 1] - xs[i])
                return ys[i] + (ys[i + 1] - ys[i]) * t

    pillow([(-1.2, -0.52), (-0.94, -0.56), (-0.76, -0.74), (-0.8, -1.0), (-1.2, -1.06)], 0.05, enamelled('#12958A', 0.1),
           y=front(-1.0) - 0.07, bulge=0.04, width=0.1)
    ember = enamelled('#E8430E', 0.25)
    for x, z in ((-0.94, -0.06), (-0.6, -0.36), (-0.2, -0.56), (0.24, -0.5)):
        ball((x, front(x) - 0.04, z), 0.18, ember, scale=(1.1, 0.5, 0.85))
    b, x = brass(), 0.66
    y = front(x) - 0.12
    tube([(x, y, -0.42), (x, y, 1.42)], 0.11, b, smooth=False)
    ball((x, y, 1.46), 0.18, b)
    ball((x, y, -0.42), 0.2, b, scale=(1.2, 1, 0.6))
    wave = [(0, 1.4), (-0.4, 1.46), (-0.84, 1.32), (-1.36, 1.36), (-1.08, 1.0), (-1.36, 0.6), (-0.84, 0.56), (-0.4, 0.7),
            (0, 0.64)]
    pillow([(x - 0.04 + px, pz) for px, pz in wave], 0.14, enamelled('#E5324A', 0.16), y=y - 0.02, bulge=0.12, width=0.28,
           step=0.045)
    return objects_since(before)


def hammers():
    """Two crossed: iron in front, brass behind."""
    before = names()
    for angle, y, head, band, kind in ((47, 0.54, brass(), iron(), None), (-47, -0.54, iron(), brass(), 'ruby')):
        m = names()
        mallet(head, band, walnut('z', 0.08), kind, length=3.0, w=0.7, r=0.54, thick=1.45)
        objs = objects_since(m)
        turn(objs, rad(angle))
        transform_all(objs, Matrix.Translation((0, y, 0)))
    return objects_since(before)


def claw_gem(kind='emerald'):
    """Skills: a cut gem held up by a brass claw."""
    before = names()
    g = names()
    gem(kind, 6)
    grouped(g, scale=1.04, move=(0, 0, 0.5))
    b = brass()
    for a in (-72, 0, 72, 180):  # talons: out from the foot, up the pavilion, hooked over the girdle
        x, y = math.sin(rad(a)), -math.cos(rad(a))
        tube([(x * 0.1, y * 0.1, -0.92), (x * 0.62, y * 0.62, -0.62), (x * 1.1, y * 1.1, 0.02), (x * 1.33, y * 1.33, 0.5),
              (x * 1.1, y * 1.12, 0.84)], 0.15, b, taper=[1.5, 1.35, 1.15, 0.95, 0.35])
    lathe([(0, -1.3), (0.62, -1.3), (0.68, -1.2), (0.5, -1.08), (0.3, -0.98), (0.3, -0.74), (0, -0.66)], b)
    return objects_since(before)


def shard(base, h, w, kind, lean=0.0):
    """One broad cut crystal: a wide front face, a lit left side, a deep right side, light rising from its foot."""
    m = stone(kind, 0.34, amount=0.05)
    six = [rad(a) for a in (240, 300, 360, 60, 120, 180)]  # front left, front right, right, back, back, left
    # uneven heights: the cut lines run across the stone instead of ruling it like a pencil
    foot = [0.0] * 6
    glow = [h * k for k in (0.4, 0.17, 0.3, 0.3, 0.3, 0.24)]
    neck = [h * k for k in (0.66, 0.58, 0.7, 0.72, 0.72, 0.6)]
    verts = [(math.cos(a) * w * r, math.sin(a) * w * r, z)
             for zs, r in ((foot, 0.84), (glow, 0.94), (neck, 1.0)) for a, z in zip(six, zs)]
    verts.append((-w * 0.12, -w * 0.2, h))
    faces, tones = [], []
    # front, right front, right back, back, left back, left front
    for i, (low, mid, top) in enumerate(((0.76, 0.5, 0.64), (0.5, 0.16, 0.28), (0.3, 0.12, 0.2), (0.3, 0.3, 0.3),
                                         (0.7, 0.7, 0.7), (0.6, 0.74, 0.92))):
        j = (i + 1) % 6
        faces += [[i, j, 6 + j, 6 + i], [6 + i, 6 + j, 12 + j, 12 + i], [12 + i, 12 + j, 18]]
        tones += [low, mid, top]
    faces.append([5, 4, 3, 2, 1, 0])
    tones.append(0.3)
    it = iter(tones)
    before = names()
    mesh(verts, faces, m, bev=w * 0.035, bev_seg=1, seed=1, tone=lambda k, c: next(it, 0.4))
    # the edge that catches the lamp
    a, b, c = (Vector(verts[k]) * 1.0 for k in (6, 12, 18))
    lift = Vector((0, -0.015, 0))
    tube([a + lift, b + lift, b.lerp(c, 0.8) + lift], w * 0.085, enamelled('#FFFFFF', 0.9), taper=[0.3, 1.0, 0.3])
    grouped(before, lean, move=base)


def crystal_shelf():
    """Three crystals on a walnut shelf: the collection."""
    before = names()
    box((0, 0, -0.98), (2.16, 0.96, 0.28), walnut('x', 0.06), bev=0.06)
    b = brass()
    for s in (-1, 1):
        extrude([(s * 0.72 - 0.17, -1.1), (s * 0.72 + 0.17, -1.1), (s * 0.72, -1.4)], 0.66, b, bev=0.05)
        box((s * 1.05, 0, -0.98), (0.2, 1.04, 0.38), b, bev=0.06)
    for x, y, h, w, kind, lean in ((-0.6, -0.08, 1.36, 0.44, 'emerald', -20), (0.0, 0.1, 2.24, 0.58, 'cyan', 0),
                                   (0.62, -0.08, 1.62, 0.44, 'garnet', 18)):
        lathe([(0, 0), (w * 1.1, 0), (w * 1.16, 0.08), (w * 0.95, 0.17), (0, 0.17)], b, loc=(x, y, -0.86), seg=40)
        shard((x, y, -0.76), h, w, kind, rad(lean))
    return objects_since(before)


def medal():
    """Goals: a medal with a tick, on a short ribbon."""
    before = names()
    red, dark = hide('#8C1626', '#E5324A', '#F2566A'), hide('#5E0C1A', '#B81F36', '#C82A40')
    for s in (-1, 1):
        extrude([(s * 1.04, 1.3), (s * 0.4, 1.3), (s * -0.14, 0.5), (s * 0.44, 0.4)], 0.12, red if s < 0 else dark,
                y=0.26 + s * 0.05, bev=0.04)
    disc(1.06, 0.36, old_brass(), z=-0.3, bev=0.06)
    ring((0, -0.12, -0.3), 0.96, 0.19, brass())
    pillow(circle(0.84, 0, -0.3), 0.08, enamelled('#5C2F17', 0.02, 0.3), y=-0.14, bulge=0.06, width=0.4, step=0.07)
    tick(0.7, -0.42, 0.01, -0.33, enamelled('#2EDB80', 0.3), 0.5)
    return objects_since(before)


TICK = [(-0.98, 0.02), (-0.34, -0.62), (0.98, 0.72)]


def tick(size, y, x=0.0, z=0.0, mat_=None, width=0.42):
    pts = [(x + px * size, z + pz * size) for px, pz in TICK]
    return pillow(stroke(pts, width * size), 0.2 * size + 0.06, mat_, y=y, bulge=0.12 * size, width=0.16 * size,
                  step=0.05 * size)


def aim():
    """A target with the needle in its heart: hitting the middle."""
    before = names()
    red, cream = enamelled('#E5324A', 0.12), enamelled('#FFF0D2', 0.14)
    disc(1.14, 0.34, old_brass(), bev=0.06)
    ring((0, -0.12, 0), 1.06, 0.17, brass())
    for i, (r, m) in enumerate(((0.94, red), (0.66, cream), (0.38, red))):
        pillow(circle(r), 0.08, m, y=-0.16 - i * 0.07, bulge=0.05, width=0.12, step=0.07)
    grouped(before, rad(16), 'Z')
    b = pale_brass()
    tube([(0.0, -0.5, 0.0), (0.98, -1.0, 0.98)], 0.1, b, smooth=False, taper=[0.35, 1.0])
    ball((1.02, -1.0, 1.02), 0.24, brass())
    return objects_since(before)


def check():
    """A carved tick: green enamel let into brass."""
    before = names()
    tick(1.06, 0.12, 0, 0, brass(), 0.66)
    tick(1.03, -0.2, 0, 0, enamelled('#22C46C', 0.22), 0.36)
    return objects_since(before)


def close():
    before = names()
    a, b = 0.36, 1.36  # half the bar's width, half its length
    bars = [(b, a), (a, a), (a, b), (-a, b), (-a, a), (-b, a), (-b, -a), (-a, -a), (-a, -b), (a, -b), (a, -a), (b, -a)]
    c = math.sqrt(0.5)
    pillow([((x - z) * c, (x + z) * c) for x, z in bars], 0.4, pale_brass(), bulge=0.16, width=0.3, step=0.06)
    return objects_since(before)


def play():
    before = names()
    pts = curve((-0.72, 0.9), ((-0.72, 1.12), (-0.52, 1.2), (-0.34, 1.08)), ((0.2, 0.76), (0.7, 0.48), (1.06, 0.2)),
                ((1.2, 0.08), (1.2, -0.08), (1.06, -0.2)), ((0.7, -0.48), (0.2, -0.76), (-0.34, -1.08)),
                ((-0.52, -1.2), (-0.72, -1.12), (-0.72, -0.9)), ((-0.72, -0.3), (-0.72, 0.3), (-0.72, 0.9)), steps=8)
    pillow(pts, 0.5, brass(), bulge=0.24, width=0.4)
    return objects_since(before)


def replay():
    before = names()
    b = brass()
    pillow(stroke(arc_pts(0.82, 100, -190, 40), 0.42), 0.36, b, bulge=0.12, width=0.18, step=0.055)
    a = rad(108)
    c, t, n = Vector((math.cos(a), math.sin(a))) * 0.82, Vector((-math.sin(a), math.cos(a))), Vector((math.cos(a), math.sin(a)))
    head = [c + t * 0.72, c + n * 0.56 - t * 0.12, c - n * 0.56 - t * 0.12]
    pillow([(v.x, v.y) for v in head], 0.42, b, y=-0.04, bulge=0.12, width=0.2, crease=35)
    return objects_since(before)


def settings():
    """One brass cog with an iron hub. No feet, no face: never mistaken for the buddy."""
    before = names()
    cog(8, 1.2, 0.9, brass(), 0.44, spin=rad(22.5))
    ring((0, -0.2, 0), 0.72, 0.09, pale_brass())
    disc(0.62, 0.1, old_brass(), y=-0.2, bev=0.03)
    ring((0, -0.28, 0), 0.4, 0.17, iron())
    disc(0.3, 0.12, mat('#3A190C', rough=0.6), y=-0.27, bev=0.02)
    return grouped(before, rad(-20), 'Z')


def info():
    before = names()
    medallion('#1C74DE')
    pillow(stroke([(0, 0.16), (0, -0.58)], 0.4), 0.18, pale_brass(), y=-0.38, bulge=0.12, width=0.2, step=0.05)
    pillow(circle(0.25, 0, 0.6), 0.18, pale_brass(), y=-0.38, bulge=0.14, width=0.24, step=0.05)
    return objects_since(before)


def help_mark():
    before = names()
    medallion('#0E8E84')
    hook = curve((-0.38, 0.3), ((-0.4, 0.82), (0.44, 0.86), (0.42, 0.32)), ((0.4, 0.04), (0.02, 0.04), (0.0, -0.26)), steps=9)
    pillow(stroke([*hook, (0.0, -0.26)], 0.32), 0.18, pale_brass(), y=-0.38, bulge=0.12, width=0.16, step=0.05)
    pillow(circle(0.21, 0.0, -0.68), 0.18, pale_brass(), y=-0.38, bulge=0.14, width=0.2, step=0.045)
    return objects_since(before)


def lock():
    before = names()
    tube([(-0.56, 0, 0.0), (-0.56, 0, 0.62), (-0.4, 0, 1.0), (0, 0, 1.16), (0.4, 0, 1.0), (0.56, 0, 0.62), (0.56, 0, 0.0)], 0.17,
         iron())
    body = curve((-1.0, 0.06), ((-1.0, 0.22), (-0.92, 0.3), (-0.76, 0.3)), ((-0.3, 0.3), (0.3, 0.3), (0.76, 0.3)),
                 ((0.92, 0.3), (1.0, 0.22), (1.0, 0.06)), ((1.0, -0.8), (0.64, -1.2), (0, -1.2)),
                 ((-0.64, -1.2), (-1.0, -0.8), (-1.0, 0.06)), steps=10)
    pillow(body, 0.56, brass(), bulge=0.16, width=0.34, step=0.06)
    ink = enamelled('#2A130C', 0.0, 0.4)
    disc(0.4, 0.1, pale_brass(), y=-0.44, z=-0.36, bev=0.04)
    pillow(circle(0.18, 0, -0.27), 0.08, ink, y=-0.52, bulge=0.01, width=0.05, step=0.05)
    extrude([(-0.1, -0.3), (0.1, -0.3), (0.16, -0.66), (-0.16, -0.66)], 0.08, ink, y=-0.52, bev=0.02)
    return grouped(before, rad(-12), 'Z')


def shield():
    """The spare shield: a brass rim round teal enamel, one brass star."""
    before = names()

    def plate(k, z=0.0):
        half = [(0.0, 1.22), (0.5, 1.16), (0.84, 0.98), (1.08, 0.98), (1.12, 0.3), (0.98, -0.32), (0.62, -0.86), (0.0, -1.28)]
        pts = half + [(-x, zz) for x, zz in reversed(half[1:-1])]
        return [(x * k, zz * k + z) for x, zz in pts]

    extrude(plate(1.0), 0.4, brass(), bev=0.12)
    extrude(plate(0.8), 0.06, old_brass(), y=-0.2, bev=0.02)
    light, deep = enamelled('#2CC4B0', 0.16), enamelled('#0A5F5E', 0.06)
    field = plate(0.72)
    pillow([p for p in field if p[0] <= 0], 0.08, light, y=-0.24, bulge=0.12, width=0.3, step=0.06)
    pillow([p for p in field if p[0] >= 0], 0.08, deep, y=-0.24, bulge=0.12, width=0.3, step=0.06)
    star(None, 0.46, -0.42)
    return objects_since(before)


def speaker(x=0.0):
    """A little horn: walnut box, brass bell."""
    before = names()
    lathe([(0, 0.0), (0.3, 0.0), (0.34, 0.16), (0.52, 0.46), (0.92, 0.78), (0.98, 0.86), (0.9, 0.92), (0.8, 0.84), (0.3, 0.5),
           (0, 0.46)], brass(), rot=(0, rad(90), 0), loc=(-0.78, 0, 0))
    box((-0.92, 0, 0), (0.5, 0.66, 0.84), walnut('z', 0.1), bev=0.09)
    return grouped(before, rad(-24), 'Z', move=(x, 0, 0))


def sound_on():
    before = names()
    speaker(0.06)
    teal = enamelled('#2CC4B0', 0.3)
    for r, w in ((0.62, 0.24), (1.06, 0.24)):
        pillow(stroke(arc_pts(r, -44, 44, 14, 0.14, 0), w), 0.2, teal, y=-0.1, bulge=0.08, width=0.12, step=0.045)
    return objects_since(before)


def cross_out(x=0.0, z=0.0, size=0.4):
    red = enamelled('#E5324A', 0.22)
    for s in (-1, 1):
        pillow(stroke([(x - size, z - s * size), (x + size, z + s * size)], 0.3), 0.22, red, y=-0.6 - (s > 0) * 0.06, bulge=0.08,
               width=0.15, step=0.05)


def sound_off():
    before = names()
    speaker(0.06)
    cross_out(0.84, 0, 0.36)
    return objects_since(before)


def note():
    before = names()
    b = brass()
    for x, z in ((-0.42, -0.62), (0.74, -0.4)):
        tube([(x, 0, z), (x, 0, z + 1.42)], 0.115, b, smooth=False)
        head = names()
        ball((0, 0, 0), 0.4, b, scale=(1.12, 0.7, 0.78))
        grouped(head, rad(-22), move=(x - 0.3, -0.04, z - 0.06))
    pillow([(-0.54, 0.54), (0.86, 0.78), (0.86, 1.18), (-0.54, 0.94)], 0.32, b, bulge=0.06, width=0.12, crease=35)
    return objects_since(before)


def note_off():
    before = names()
    note()
    pillow(stroke([(-1.06, 0.9), (1.06, -0.9)], 0.3), 0.2, enamelled('#E5324A', 0.22), y=-0.6, bulge=0.08, width=0.15, step=0.05)
    return objects_since(before)


def haptic():
    """A phone of brass and teal glass that shakes."""
    before = names()
    phone = names()
    box((0, 0, 0), (1.12, 0.36, 2.0), brass(), bev=0.17)
    box((0, -0.18, 0.08), (0.84, 0.08, 1.44), enamelled('#0E8E84', 0.14, 0.06), bev=0.04)
    disc(0.1, 0.06, pale_brass(), y=-0.2, z=-0.82, bev=0.02)
    gem_relief(0.27, -0.23, stone('gilt', 0.4, amount=0.0), 0.06).location.z = 0.1
    grouped(phone, rad(12))
    for s in (-1, 1):
        for k, h in ((0.98, 0.5), (1.34, 0.32)):
            pillow(stroke([(s * k, h), (s * (k + 0.12), 0), (s * k, -h)], 0.2), 0.18, pale_brass(), bulge=0.06, width=0.1,
                   step=0.04)
    return objects_since(before)


# ---------- version 8: finishing ----------


def finish8(img, size, shown, sparks=(), side=0.055, below=0.08, sat=1.16, contrast=1.1, bright=1.02, form=0.62,
            frame=None):
    """Fit, a lit and a cool edge, warm ink, the soft shadow of the style guide, then half the size.

    shown = the CSS size the icon is mostly seen at; it sets the ink: 1.5 px from 48 up, 1.25 below.
    frame = the part of the render to fit, when it must not be the outline of the thing itself (a badge keeps its middle).
    """
    s = size * 2
    ink = (1.5 if shown >= 48 else 1.25) * s / shown
    box_ = img.getchannel('A').point(lambda v: 255 if v > 12 else 0).getbbox()
    img = img.crop(frame or box_)
    room_w, room_h = s * (1 - 2 * side) - 2 * ink, s * (1 - side - below) - 2 * ink
    k = min(room_w / img.width, room_h / img.height)
    img = img.resize((round(img.width * k), round(img.height * k)), Image.LANCZOS)
    page = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    page.alpha_composite(img, ((s - img.width) // 2, round(s * side + ink + (room_h - img.height) / 2)))
    img = grade(page, sat=sat, contrast=contrast, bright=bright)
    a, d = img.getchannel('A'), max(2, round(s / 90))
    rgb = img.convert('RGB')
    # form: the side away from the key falls into warm shade, whatever the material
    low = Image.linear_gradient('L').rotate(-28, Image.BICUBIC, expand=False).resize((s, s))
    low = ImageChops.multiply(low.point(lambda v: max(0, int((v - 120) * 1.5))), a).point(lambda v: int(v * form))
    rgb = Image.composite(ImageChops.multiply(rgb, Image.new('RGB', rgb.size, (184, 108, 62))), rgb, low)
    # polish: what is already bright gets a soft bloom of lamp light
    hot = ImageChops.multiply(rgb.convert('L').point(lambda v: max(0, min(255, (v - 205) * 5))), a)
    rgb = ImageChops.screen(rgb, _tint(hot.filter(ImageFilter.GaussianBlur(s * 0.012)), (255, 236, 196), 0.3))
    for dx, col, k in ((d, (255, 240, 210), 0.5), (-d, (140, 214, 255), 0.28)):
        lit = ImageChops.subtract(a, ImageChops.offset(a, dx, dx)).filter(ImageFilter.GaussianBlur(d * 0.4))
        rgb = ImageChops.screen(rgb, _tint(ImageChops.multiply(lit, a), col, k))
    rgb.putalpha(a)
    # a round pen: a square one makes the corners of the ink look cut
    grown = a.filter(ImageFilter.GaussianBlur(ink * 0.62)).point(lambda v: max(0, min(255, int((v - 14) * 7))))
    line = Image.new('RGBA', (s, s), (*rig.INK, 0))
    line.putalpha(ImageChops.lighter(grown, a).point(lambda v: int(v * 0.94)))
    line.alpha_composite(rgb)
    drop = Image.new('L', (s, s), 0)
    drop.paste(line.getchannel('A'), (0, round(s * 0.03)))
    # the shadow ends inside the picture: nothing is ever cut flat
    drop = drop.filter(ImageFilter.GaussianBlur(s * 0.014)).point(lambda v: int(v * 0.45))
    fade = Image.new('L', (s, s), 0)
    m = round(s * 0.024)
    ImageDraw.Draw(fade).rectangle([m, m, s - m, s - m], fill=255)
    drop = ImageChops.multiply(drop, fade.filter(ImageFilter.GaussianBlur(m * 0.4)))
    out = Image.new('RGBA', (s, s), (38, 18, 8, 0))
    out.putalpha(drop)
    out.alpha_composite(line)
    for x, y, r in sparks:
        sparkle(out, x, y, r)
    out = out.resize((size, size), Image.LANCZOS)
    return out.filter(ImageFilter.UnsharpMask(radius=0.8, percent=50, threshold=1))


def save_under(img, name, limit, best=86):
    """The best quality that stays under `limit` bytes: these pictures are inlined into the page."""
    for q in range(best, 40, -4):
        path = save(img, name, quality=q, alpha_quality=80)
        if os.path.getsize(path) <= limit:
            break
    return path


# ---------- version 8: what lies in the mine (the relics and finds of the Deep Dig) ----------
#
# Old finds: worn stone, brass that has seen use, one gem each. Built like the icons above, three-quarter view.


def old_stone(light=0.0):
    a, b, c = (mix(h, '#FFF0D8', light) for h in ('#6A5646', '#AC967C', '#D4C2A6'))
    return _worked('oldstone', a, b, c, edge='#FFF2DA', rough=0.62, coat=0.06, strength=0.12, scale=0.7, dirt=0.85,
                   soot='#3A2416', reach=6.0, lift=0.04)


def dark_iron():
    return _worked('darkiron', '#26303C', '#43526A', '#6A7C96', edge='#C4D6EC', metal=0.6, rough=0.28, coat=0.5,
                   strength=0, dirt=0.6, soot='#141820', reach=6.0, lift=0.04)


def _bail(z, r=0.24, y=0.0):
    ring((0, y, z), r, 0.085, brass())


def _inlaid(outline, small, kind, seed=3, y=0.0):
    """A stone slab, a brass rim, a cut gem of the same outline: the recipe of the pendants."""
    pillow(outline(1.0), 0.42, old_stone(), y=y, bulge=0.12, width=0.2, crease=35)
    pillow(outline(0.8), 0.1, brass(), y=y - 0.3, bulge=0.1, width=0.1, step=0.05, crease=45)
    facet(small(0.6), y - 0.4, 0.26, stone(kind, 0.34, amount=0.06), table=0.5, seed=seed)


def relic_heart():
    before = names()

    def heart(k, n=56):
        return heart_pts(2.3 * k, 0, -0.12 - 1.16 * k, n)

    _inlaid(heart, lambda k: heart(k * 1.04, 14), 'ruby')
    _bail(1.12)
    return grouped(before, rad(-20), 'Z')


def relic_star():
    before = names()

    def pts(k):
        return star_pts(5, 1.34 * k, 0.76 * k, cz=-0.05)

    _inlaid(pts, lambda k: star_pts(5, 0.86, 0.45, cz=-0.05), 'cyan')
    return grouped(before, rad(-18), 'Z')


def relic_drop():
    """A briolette of amber in a brass cap with three talons."""
    before = names()
    prof = curve((0.16, 0.72), ((0.3, 0.34), (0.9, 0.0), (0.9, -0.5)), ((0.9, -0.98), (0.5, -1.3), (0.0, -1.32)), steps=6)
    m = stone('amber', 0.36, amount=0.08)

    def tone(k, c):
        a = math.atan2(c.x, -c.y)
        cell = int(math.floor((a + math.pi) / (TAU / 9))) + int((c.z + 2) * 3.3)
        return max(0.1, min(0.97, 0.56 - a * 0.16 + (0.17, -0.12)[cell % 2]))

    n, rows = 9, [p for p in prof if p[0] > 0.01]
    verts = [(math.sin((i + (j % 2) * 0.5) / n * TAU) * r, -math.cos((i + (j % 2) * 0.5) / n * TAU) * r, z)
             for j, (r, z) in enumerate(rows) for i in range(n)]
    verts.append((0, 0, -1.34))
    faces = []
    for j in range(len(rows) - 1):
        for i in range(n):
            a, b, c, d = j * n + i, j * n + (i + 1) % n, (j + 1) * n + i, (j + 1) * n + (i + 1) % n
            faces += [[a, c, b], [b, c, d]] if j % 2 == 0 else [[a, c, d], [a, d, b]]
    last = (len(rows) - 1) * n
    faces += [[last + i, len(verts) - 1, last + (i + 1) % n] for i in range(n)]
    mesh(verts, faces, m, bev=0.012, bev_seg=1, seed=7, tone=tone)
    b = brass()
    lathe([(0, 0.5), (0.4, 0.42), (0.44, 0.52), (0.3, 0.74), (0.2, 0.84), (0.2, 0.96), (0, 1.0)], b)
    for a in (-62, 0, 62, 180):
        x, y = math.sin(rad(a)), -math.cos(rad(a))
        tube([(x * 0.34, y * 0.34, 0.5), (x * 0.66, y * 0.66, 0.16), (x * 0.92, y * 0.92, -0.26), (x * 0.92, y * 0.92, -0.56)],
             0.1, b, taper=[1.0, 1.1, 0.9, 0.3])
    _bail(1.18, 0.23)
    return grouped(before, rad(-14))


def relic_clover():
    """Four heart-cut emeralds in brass."""
    before = names()
    b = brass()
    tube([(0.1, 0.1, -0.2), (0.24, 0.1, -0.8), (0.52, 0.1, -1.2), (0.86, 0.1, -1.3)], 0.13, b)
    for k in range(4):
        leaf = names()
        pillow(heart_pts(1.26), 0.3, b, bulge=0.06, width=0.12)
        facet(heart_pts(0.94, 0, 0.16, 14), -0.2, 0.24, stone('emerald', 0.34, amount=0.06), table=0.5, seed=k + 2)
        grouped(leaf, rad(45 + 90 * k))
    disc(0.26, 0.3, b, y=-0.26, bev=0.07)
    ball((0, -0.46, 0), 0.16, pale_brass())
    return grouped(before, rad(-16), 'Z')


def relic_flame():
    """A stone oil lamp, still burning."""
    before = names()
    b = brass()
    lathe([(0, -1.3), (0.52, -1.3), (0.56, -1.18), (0.36, -1.08), (0.5, -0.92), (0.9, -0.66), (1.02, -0.36), (0.94, -0.28),
           (0, -0.3)], old_stone())
    ring((0, 0, -0.36), 0.98, 0.115, b, rot=(0, 0, 0))
    ring((1.12, 0, -0.62), 0.27, 0.095, b)
    set_stone(0, -0.76, 0.2, 'cyan', -0.88, b, glow=0.5)
    flame(0.8, 0.0, 0.54, -0.1)
    return grouped(before, rad(-10), 'Z')


def relic_bolt():
    """A bolt of flint with fire in its vein, held by two brass bands."""
    before = names()
    flint = _worked('flint', '#4A4A54', '#7C8090', '#A9AEBE', edge='#F4F8FF', rough=0.4, coat=0.4, strength=0.08, dirt=0.7,
                    soot='#2A2024', reach=6.0, lift=0.05)
    wide = [(0.42, 1.36), (-0.96, -0.24), (-0.24, -0.24), (-0.52, -1.42), (0.98, 0.36), (0.24, 0.36), (0.78, 1.36)]
    pillow(wide, 0.44, flint, bulge=0.14, width=0.16, crease=28)
    pillow([(x * 0.86, z * 0.78) for x, z in BOLT], 0.1, enamelled('#FFD226', 0.75), y=-0.3, bulge=0.16, width=0.16, step=0.04,
           crease=28)
    b = brass()
    for x, z, w in ((0.34, 0.98, 0.4), (-0.24, -0.92, 0.36)):
        box((x, -0.02, z), (w * 2, 0.78, 0.2), b, bev=0.05, rot=(0, rad(-18), 0))
    return grouped(before, rad(-18), 'Z')


def pouch(turned=-14):
    """A prospector's purse, one coin already out."""
    before = names()
    skin = hide('#6B2F14', '#B8602C', '#E0955A')
    lathe(curve((0.0, -1.14), ((0.7, -1.16), (1.08, -0.86), (1.04, -0.36)), ((1.0, 0.1), (0.5, 0.3), (0.34, 0.62)), steps=12)
          + [(0.34, 0.62), (0, 0.62)], skin, scale=(1, 0.82, 1))
    for i in range(9):  # the gathered mouth
        a = i / 9 * TAU
        tube([(math.cos(a) * 0.3, math.sin(a) * 0.24, 0.6), (math.cos(a) * 0.42, math.sin(a) * 0.34, 0.9),
              (math.cos(a) * 0.62, math.sin(a) * 0.5, 1.12)], 0.17, skin, taper=[0.8, 1.1, 0.8])
    b = brass()
    ring((0, 0, 0.6), 0.4, 0.12, b, rot=(0, 0, 0))
    set_stone(0.0, 0.58, 0.17, 'ruby', -0.44, b, glow=0.5)
    c = names()
    coin()
    grouped(c, rad(8), 'Z', move=(0.62, -1.15, -0.62), scale=0.62)
    return grouped(before, rad(turned), 'Z')


def relic_gem():
    """A gem still sitting in its rock."""
    before = names()
    rock((0, 0.1, -0.86), 0.86, old_stone(), seed=5, rough=0.2, sub=3, scale=(1.32, 1.0, 0.62))
    for x, z, s in ((-0.98, -0.62, 0.36), (0.94, -0.7, 0.4)):
        rock((x, -0.3, z), s, old_stone(), seed=int(s * 50), rough=0.2, sub=3)
    g = names()
    gem('garnet', 6)
    grouped(g, move=(0, -0.2, 0.36), scale=0.98)
    b = brass()
    ring((0, -0.2, -0.24), 0.66, 0.11, b, rot=(0, 0, 0))
    return grouped(before, rad(-10), 'Z')


def relic_cog():
    """A cog from an old machine: a tooth is gone, the bearing stone is still bright."""
    before = names()
    teeth, pts = 9, []
    whole = gear_pts(teeth, 1.26, 0.92)
    for i, p in enumerate(whole):
        tooth, k = divmod(i, 5)
        if tooth == 1 and k in (1, 2):  # the broken one
            r = 1.0 + 0.07 * (k == 1)
            a = math.atan2(p[1], p[0])
            p = (math.cos(a) * r, math.sin(a) * r)
        pts.append(p)
    extrude(pts, 0.5, brass(), bev=0.07)
    disc(0.74, 0.12, old_stone(), y=-0.27, bev=0.04)
    ring((0, -0.28, 0), 0.76, 0.1, pale_brass())
    set_stone(0, 0, 0.36, 'sapphire', -0.36, brass(), glow=0.45)
    return grouped(before, rad(-26), 'Z')


def relic_hourglass():
    before = names()
    b, st = brass(), old_stone()
    for s in (-1, 1):
        lathe([(0, s * 0.92), (0.88, s * 0.92), (0.94, s * 1.0), (0.94, s * 1.16), (0.84, s * 1.26), (0, s * 1.26)][::s], st)
        ring((0, 0, s * 0.92), 0.8, 0.09, b, rot=(0, 0, 0))
    glass = rig.material('glass', '#BFEDF6', rough=0.05, coat=1.0, emit='#8FDCEB', emit_strength=0.16)
    side = [(0.6, 0.9), (0.64, 0.62), (0.44, 0.24), (0.14, 0.0), (0.44, -0.24), (0.64, -0.62), (0.6, -0.9)]
    lathe([(0, 0.9), *side, (0, -0.9)][::-1], glass)
    sand = enamelled('#FF9A1C', 0.5, 0.4)
    lathe([(0, -0.9), (0.64, -0.9), (0.68, -0.62), (0.56, -0.38), (0.2, -0.16), (0, -0.1)], sand)
    lathe([(0, -0.3), (0.06, -0.3), (0.06, 0.06), (0.16, 0.02), (0.47, 0.26), (0.6, 0.44), (0, 0.44)], sand)
    for a in (-52, 52, 180):
        x, y = math.sin(rad(a)) * 0.82, -math.cos(rad(a)) * 0.82
        tube([(x, y, -0.95), (x, y, 0.95)], 0.095, b, smooth=False)
        ball((x, y, 0), 0.16, b)
    set_stone(0, 1.09, 0.15, 'ruby', -0.98, b, glow=0.5)
    return objects_since(before)


def eye(rays=True):
    """The seeing eye: a brass almond, ivory, an iris of cut sapphire."""
    before = names()
    almond = curve((-1.36, 0), ((-0.7, 0.98), (0.7, 0.98), (1.36, 0)), ((0.7, -0.98), (-0.7, -0.98), (-1.36, 0)), steps=22)
    pillow(almond, 0.36, brass(), y=0.08, bulge=0.12, width=0.16)
    pillow([(x * 0.78, z * 0.72) for x, z in almond], 0.08, enamelled('#FFF2DA', 0.12, 0.2), y=-0.16, bulge=0.2, width=0.4)
    set_stone(0, 0, 0.42, 'sapphire', -0.4, old_brass(), n=10, glow=0.5)
    ball((0, -0.62, 0), 0.19, enamelled('#2A130C', 0.0, 0.05), scale=(1, 0.4, 1))
    ball((-0.14, -0.7, 0.15), 0.09, enamelled('#FFFFFF', 1.0), scale=(1, 0.5, 1))
    if rays:
        for a, h in ((90, 0.5), (58, 0.42), (122, 0.42)):
            c, sn = math.cos(rad(a)), math.sin(rad(a))
            tube([(c * 1.0, 0.1, sn * 0.74), (c * (1.0 + h), 0.1, sn * (0.74 + h))], 0.15, pale_brass(), taper=[1.0, 0.7])
    return objects_since(before)


def relic_eye():
    before = names()
    eye()
    for s in (-1, 1):
        ring((s * 1.36, 0.0, 0), 0.2, 0.08, brass())
    return grouped(before, rad(-16), 'Z')


FEATHER_L = curve((0.0, -0.92), ((-0.3, -0.86), (-0.5, -0.62), (-0.54, -0.36)), ((-0.42, -0.36), (-0.36, -0.34), (-0.3, -0.28)),
                  ((-0.56, -0.2), (-0.68, 0.0), (-0.68, 0.22)), ((-0.54, 0.18), (-0.44, 0.2), (-0.36, 0.26)),
                  ((-0.62, 0.36), (-0.66, 0.62), (-0.56, 0.86)), ((-0.42, 1.16), (-0.2, 1.36), (0.06, 1.46)),
                  ((0.0, 0.7), (0.0, -0.2), (0.0, -0.92)), steps=7)
FEATHER_R = curve((0.0, -0.92), ((0.0, -0.2), (0.0, 0.7), (0.06, 1.46)), ((0.34, 1.26), (0.56, 0.98), (0.6, 0.66)),
                  ((0.5, 0.6), (0.4, 0.58), (0.32, 0.6)), ((0.56, 0.44), (0.66, 0.24), (0.64, 0.0)),
                  ((0.52, -0.04), (0.42, -0.04), (0.32, 0.0)), ((0.5, -0.2), (0.52, -0.66), (0.0, -0.92)), steps=7)


def feather():
    """Two vanes of enamel on a brass quill, a gem where the hand holds it."""
    before = names()
    pillow([(x * 1.02, z) for x, z in FEATHER_L], 0.12, enamelled('#2CD0BC', 0.18), bulge=0.18, width=0.34, crease=60)
    pillow([(x * 1.02, z) for x, z in FEATHER_R], 0.12, enamelled('#0C8C86', 0.1), bulge=0.18, width=0.34, crease=60)
    for z, s in ((-0.4, -1), (0.08, -1), (0.6, -1), (-0.16, 1), (0.36, 1), (0.84, 1)):
        tube([(s * 0.05, -0.24, z - 0.26), (s * 0.42, -0.25, z + 0.06)], 0.03, enamelled('#D8FFF4' if s < 0 else '#075E5E', 0.1),
             taper=[1, 0.4])
    b = brass()
    tube([(0.08, -0.16, 1.4), (0.0, -0.24, 0.5), (0.0, -0.24, -0.5), (0.0, -0.1, -1.1), (0.04, 0, -1.6)], 0.1, b,
         taper=[0.3, 0.8, 1.0, 1.1, 0.5])
    set_stone(0, -1.0, 0.2, 'amber', -0.26, b, glow=0.5)
    return grouped(before, rad(34))


def spark(x, z, size, y=-0.3):
    pillow(star_pts(8, size, size * 0.44, rad(12), x, z), 0.1, enamelled('#FF8A1F', 0.8), y=y, bulge=0.06, width=0.1, step=0.05,
           crease=30)
    pillow(star_pts(8, size * 0.56, size * 0.28, rad(34), x, z), 0.08, enamelled('#FFF6C8', 1.2), y=y - 0.14, bulge=0.04,
           width=0.08, step=0.04, crease=30)


def relic_bomb():
    before = names()
    b = brass()
    ball((-0.14, 0, -0.26), 1.02, dark_iron())
    neck = names()
    lathe([(0, 0.86), (0.42, 0.86), (0.46, 0.96), (0.42, 1.14), (0.3, 1.2), (0, 1.2)], b)
    grouped(neck, rad(28), move=(-0.14, 0, -0.26))
    ring((-0.14, 0, -0.26), 1.0, 0.1, b, rot=(rad(8), rad(28), 0))
    set_stone(-0.24, -0.36, 0.3, 'ruby', -1.04, b, glow=0.5)
    tube([(0.4, 0, 0.8), (0.52, 0, 1.06), (0.74, -0.05, 1.18), (0.96, -0.1, 1.08)], 0.085, mat('#E8C48A', rough=0.7))
    spark(1.02, 1.06, 0.46)
    return objects_since(before)


def relic_magnet():
    """A lodestone horseshoe in red enamel, iron shoes, a gem at the bend."""
    before = names()
    leg = [(-0.76, 0.6), *[(x, z) for x, z in arc_pts(0.76, 180, 360, 14, 0, -0.3)], (0.76, 0.6)]
    pillow(stroke(leg, 0.66, caps=2), 0.5, enamelled('#D8283E', 0.12), bulge=0.12, width=0.2, crease=40)
    for s in (-1, 1):
        box((s * 0.76, -0.02, 0.94), (0.74, 0.7, 0.62), iron(), bev=0.08)
        box((s * 0.76, -0.02, 0.56), (0.8, 0.78, 0.16), brass(), bev=0.05)
    set_stone(0, -1.06, 0.26, 'cyan', -0.42, brass(), glow=0.5)
    grouped(before, rad(-16), 'Z')
    return grouped(before, rad(-20))


def crown(spin=0):
    """A real ring of brass with five points, so it stands instead of lying flat."""
    before = names()
    b, n, points = brass(), 100, 5
    rows = []
    for j in range(5):
        row = []
        for i in range(n):
            a = i / n * TAU
            t = abs(((a / TAU * points + 0.25 * points) % 1.0) - 0.5) * 2  # 1 on a point, 0 in a valley
            top = 0.02 + 1.0 * t ** 1.3
            z = -0.72 + (top + 0.72) * j / 4
            r = 1.02 + 0.2 * max(0.0, z + 0.3)
            row.append((math.sin(a) * r, -math.cos(a) * r, z))
        rows.append(row)
    verts = [v for row in rows for v in row]
    faces = [[j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i] for j in range(4) for i in range(n)]
    wall = mesh(verts, faces, b, smooth=True)
    solid = wall.modifiers.new('solid', 'SOLIDIFY')
    solid.thickness, solid.offset = 0.13, -1
    for z, t in ((-0.66, 0.13), (-0.22, 0.075)):
        ring((0, 0, z), 1.06, t, b, rot=(0, 0, 0))
    for k in range(points):  # a point stands where the wave above is highest
        frac = ((k + 1.0 - 0.25 * points) % points) / points
        a = frac * TAU
        ball((math.sin(a) * 1.3, -math.cos(a) * 1.3, 1.08), 0.17, pale_brass())
    for a, kind, r in zip((-34, 0, 34), ('sapphire', 'ruby', 'emerald'), (0.15, 0.2, 0.15)):
        g = names()
        set_stone(0, -0.44, r, kind, -1.12, pale_brass(), glow=0.5)
        grouped(g, rad(a), 'Z')
    return grouped(before, rad(spin), 'Z')


def stone_mask():
    """A friendly guardian: stone face, stub horns, two fangs and a gem on the brow."""
    before = names()
    st = _worked('greystone', '#4F5A62', '#8D9AA0', '#BCC6C6', edge='#F0F6EE', rough=0.6, coat=0.08, strength=0.12, scale=0.7,
                 dirt=0.85, soot='#2C2A28', reach=6.0, lift=0.04)
    dark = mat('#33201A', rough=0.7)
    for s in (-1, 1):
        tube([(s * 0.7, 0.05, 0.62), (s * 1.08, 0.05, 0.92), (s * 1.12, 0.05, 1.34)], 0.27, old_brass(), taper=[1.2, 0.9, 0.25])
        pillow(circle(0.3, s * 1.08, 0.0), 0.3, st, y=0.1, bulge=0.08, width=0.14)
    face = curve((0, 1.02), ((0.62, 1.02), (1.04, 0.72), (1.04, 0.14)), ((1.04, -0.3), (0.86, -0.5), (0.8, -0.8)),
                 ((0.74, -1.16), (0.4, -1.26), (0, -1.26)))
    pts = [*face, (0, -1.26), *[(-x, z) for x, z in reversed(face[1:])]]
    pillow(pts, 0.5, st, bulge=0.3, width=0.5, step=0.06)
    b = brass()
    for s in (-1, 1):
        disc(0.33, 0.12, dark, y=-0.5, x=s * 0.42, z=0.06, bev=0.02)
        ring((s * 0.42, -0.54, 0.06), 0.33, 0.085, b)
        ball((s * 0.42, -0.56, 0.05), 0.2, enamelled('#3CF0DC', 0.7), scale=(1, 0.5, 1))
        ball((s * 0.42 - 0.06, -0.68, 0.13), 0.06, enamelled('#FFFFFF', 1.0))
        tube([(s * 0.16, -0.62, 0.52), (s * 0.44, -0.62, 0.62), (s * 0.74, -0.52, 0.5)], 0.105, st, taper=[1, 1.2, 0.6])
    mouth = arc_pts(0.68, 344, 196, 16, 0, -0.26) + arc_pts(0.98, 230, 310, 10, 0, 0.32)
    pillow(mouth, 0.1, dark, y=-0.52, bulge=0.03, width=0.08, step=0.05)
    for s in (-1, 1):
        extrude([(s * 0.46, -0.8), (s * 0.16, -0.92), (s * 0.4, -0.44)], 0.12, enamelled('#FFF6E0', 0.15, 0.25), y=-0.62, bev=0.02)
    pillow([(0, 0.0), (0.18, -0.34), (-0.18, -0.34)], 0.12, st, y=-0.54, bulge=0.12, width=0.12, step=0.04)
    set_stone(0, 0.74, 0.19, 'ruby', -0.52, b, glow=0.5)
    return grouped(before, rad(-20), 'Z')


def rope():
    """A hank of rope with a brass clasp and hook."""
    before = names()
    cord = [mat(c, rough=0.75) for c in ('#E8BE7C', '#C98F48', '#F4D6A0')]
    for m in cord:
        m.node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value = \
            m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value
        m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 0.08

    def strands(path, r=0.14, turns=11.0):
        for k, m in enumerate(cord):
            pts = []
            for i, (p, out) in enumerate(path):
                a = i / (len(path) - 1) * turns * TAU + k * TAU / 3
                pts.append(p + out * math.cos(a) * r * 0.62 + Vector((0, 1, 0)) * math.sin(a) * r * 0.62)
            tube(pts, r * 0.74, m)

    for k, (rr, y) in enumerate(((0.9, 0.24), (0.98, -0.06), (0.86, -0.34))):
        path = []
        for i in range(133):
            a = i / 132 * TAU + k
            out = Vector((math.cos(a), 0, math.sin(a)))
            path.append((Vector((out.x * rr * 0.98, y, out.z * rr * 1.02 - 0.08)), out))
        strands(path)
    b = brass()
    box((0, -0.05, 0.86), (0.46, 1.06, 0.62), b, bev=0.12)
    set_stone(0, 0.86, 0.17, 'emerald', -0.64, pale_brass(), glow=0.5)
    tube([(0.0, -0.2, -0.96), (0.0, -0.68, -0.78), (0.02, -0.74, -0.42), (0.04, -0.74, -0.2)], 0.1, cord[1])
    tube([(0.04, -0.74, -0.2), (0.04, -0.78, 0.0), (0.3, -0.8, 0.12), (0.42, -0.8, -0.1), (0.26, -0.8, -0.26)], 0.085, b,
         taper=[1.2, 1.1, 1, 1, 0.5])
    return grouped(before, rad(-14), 'Z')


def scales():
    """The assayer's scales: ore on one side, a gem on the other."""
    before = names()
    b = brass()
    lathe([(0, -1.26), (0.78, -1.26), (0.8, -1.14), (0.6, -1.02), (0.3, -0.96), (0.17, -0.8), (0.14, 0.9), (0, 0.9)], b)
    lathe([(0, -1.4), (0.92, -1.4), (0.92, -1.26), (0, -1.22)], walnut('x'))
    ball((0, 0, 1.12), 0.2, b)
    beam = names()
    tube([(-1.12, 0, -0.04), (-0.6, 0, 0.1), (0, 0, 0.06), (0.6, 0, 0.1), (1.12, 0, -0.04)], 0.16, b, taper=[0.8, 1, 1.4, 1, 0.8])
    grouped(beam, rad(8), move=(0, -0.06, 0.8))
    set_stone(0, 0.84, 0.17, 'ruby', -0.24, pale_brass(), glow=0.5)
    for s, top in ((-1, 0.9), (1, 0.6)):
        pan = top - 1.0
        for dx in (-0.4, 0.4):
            tube([(s * 1.1, -0.06, top), (s * 1.1 + dx, -0.06, pan + 0.06)], 0.06, pale_brass(), smooth=False)
        lathe([(0, -0.3), (0.3, -0.26), (0.54, -0.02), (0.6, 0.07), (0.5, 0.08), (0, -0.06)], b, loc=(s * 1.1, -0.06, pan))
    g = names()
    gem('cyan', 6)
    grouped(g, move=(1.1, -0.1, -0.16), scale=0.3)
    rock((-1.1, -0.1, 0.12), 0.27, old_stone(), seed=4, sub=2)
    return grouped(before, rad(-12), 'Z')


def relic_hammer():
    """A miner's stone hammer, bound in brass."""
    before = names()
    mallet(old_stone(), brass(), walnut('z', 0.08), 'emerald', length=2.7, w=0.86, r=0.54, thick=1.35)
    grouped(before, rad(20), 'Z')
    return grouped(before, rad(-38))


def satchel():
    """The bag that keeps the haul: oiled leather, a flap, one brass buckle."""
    before = names()
    skin, flap = hide('#5E2A12', '#A85526', '#D6874C'), hide('#7A3818', '#C96E34', '#EFA86C')
    b = brass()
    tube([(-0.96, 0.1, 0.2), (-0.86, 0.1, 0.94), (-0.36, 0.1, 1.36), (0.36, 0.1, 1.36), (0.86, 0.1, 0.94), (0.96, 0.1, 0.2)], 0.12,
         skin)
    body = curve((-1.06, 0.4), ((-0.4, 0.46), (0.4, 0.46), (1.06, 0.4)), ((1.14, -0.3), (1.16, -0.8), (1.06, -1.0)),
                 ((0.8, -1.2), (-0.8, -1.2), (-1.06, -1.0)), ((-1.16, -0.8), (-1.14, -0.3), (-1.06, 0.4)), steps=9)
    pillow(body, 0.7, skin, bulge=0.2, width=0.34, step=0.06)
    top = curve((-1.12, 0.5), ((-0.4, 0.6), (0.4, 0.6), (1.12, 0.5)), ((1.18, 0.1), (1.12, -0.2), (0.96, -0.3)),
                ((0.5, -0.56), (-0.5, -0.56), (-0.96, -0.3)), ((-1.12, -0.2), (-1.18, 0.1), (-1.12, 0.5)), steps=9)
    pillow(top, 0.2, flap, y=-0.5, bulge=0.14, width=0.24, step=0.06)
    for s in (-1, 1):
        ring((s * 0.96, 0.1, 0.4), 0.17, 0.07, b)
    box((0, -0.72, -0.42), (0.44, 0.16, 0.5), b, bev=0.07)
    set_stone(0, -0.42, 0.14, 'cyan', -0.82, pale_brass(), glow=0.5)
    return grouped(before, rad(-24), 'Z')


def pickaxe():
    before = names()
    b = brass()
    lathe([(0, -1.5), (0.17, -1.5), (0.2, -1.34), (0.14, -0.6), (0.16, 1.1), (0, 1.1)], walnut('z', 0.08))
    lathe([(0, -1.6), (0.2, -1.58), (0.25, -1.46), (0.2, -1.3), (0, -1.3)], b)
    head = curve((-1.46, 0.3), ((-1.0, 0.98), (-0.5, 1.22), (0, 1.22)), ((0.5, 1.22), (1.0, 0.98), (1.46, 0.3)),
                 ((0.96, 0.66), (0.5, 0.74), (0, 0.72)), ((-0.5, 0.74), (-0.96, 0.66), (-1.46, 0.3)), steps=12)
    pillow(head, 0.34, iron(), bulge=0.14, width=0.2, crease=40)
    box((0, 0, 0.96), (0.52, 0.62, 0.7), b, bev=0.1)
    set_stone(0, 0.96, 0.17, 'ruby', -0.4, pale_brass(), glow=0.5)
    grouped(before, rad(12), 'Z')
    return grouped(before, rad(-34))


def ore(seed=3):
    """Dark rock with bright metal and blue crystal growing out of it."""
    before = names()
    dark = _worked('orerock', '#2E3644', '#53617A', '#7787A2', edge='#C8D8F0', rough=0.5, coat=0.2, strength=0.1, dirt=0.7,
                   soot='#1A1C26', reach=6.0, lift=0.04)
    rock((0, 0.1, -0.44), 0.92, dark, seed=seed, rough=0.2, sub=3, scale=(1.2, 0.95, 0.8))
    rock((0.74, -0.42, -0.72), 0.46, dark, seed=seed + 4, rough=0.2, sub=3)
    for x, y, z, h, w, lean in ((-0.12, -0.06, -0.1, 1.42, 0.4, -4), (-0.7, -0.14, -0.2, 0.96, 0.3, -34), (0.5, -0.1, -0.16, 1.04, 0.32, 28)):
        shard((x, y, z), h, w, 'cyan', rad(lean))
    silver_ = pale_brass()
    for x, z, s in ((-0.5, -0.62, 0.24), (0.12, -0.78, 0.18), (0.78, -0.54, 0.17), (-0.02, -0.36, 0.12)):
        rock((x, -0.84 + abs(x) * 0.25, z), s, silver_, seed=int(s * 100), rough=0.12, sub=2)
    return objects_since(before)


def flask():
    """Lamp oil: a round bottle in a brass cage, stoppered."""
    before = names()
    b = brass()
    glass = curve((0.0, -1.2), ((0.66, -1.2), (1.0, -0.86), (1.0, -0.38)), ((1.0, 0.1), (0.5, 0.28), (0.34, 0.5)), steps=12)
    lathe([*glass, (0.34, 0.5), (0, 0.5)], rig.material('oil', '#0FB59A', rough=0.05, coat=1.0, emit='#18D8B0', emit_strength=0.42))
    ring((0, 0, -0.38), 1.0, 0.1, b, rot=(0, 0, 0))
    for a in (-58, 58, 180):
        x, y = math.sin(rad(a)), -math.cos(rad(a))
        tube([(x * 0.42, y * 0.42, 0.44), (x * 0.84, y * 0.84, 0.1), (x * 1.03, y * 1.03, -0.4), (x * 0.72, y * 0.72, -1.1)], 0.075, b)
    lathe([(0, 0.42), (0.46, 0.42), (0.48, 0.56), (0.38, 0.62), (0.38, 0.86), (0.48, 0.92), (0.46, 1.04), (0, 1.04)], b)
    lathe([(0, 1.0), (0.26, 1.0), (0.32, 1.36), (0.24, 1.44), (0, 1.44)], walnut('z', 0.15))
    pillow(BOLT_SMALL, 0.08, enamelled('#FFFBE0', 0.9), y=-1.06, bulge=0.05, width=0.1, step=0.05, crease=30)
    lathe([(0, -1.28), (0.6, -1.28), (0.64, -1.16), (0, -1.1)], b)
    return objects_since(before)


BOLT_SMALL = [(x * 0.42, z * 0.42 - 0.38) for x, z in BOLT]


def dynamite():
    before = names()
    red, cap, b = enamelled('#E02A34', 0.12, 0.3), enamelled('#8C1420', 0.05, 0.4), brass()
    for x, y in ((-0.6, 0.0), (0.6, 0.0), (0.0, -0.3)):
        lathe([(0, -1.2), (0.3, -1.2), (0.35, -1.14), (0.35, 0.52), (0.3, 0.6), (0, 0.6)], red, loc=(x, y, 0))
        lathe([(0, 0.56), (0.24, 0.56), (0.24, 0.68), (0, 0.7)], cap, loc=(x, y, 0))
    for z in (0.18, -0.8):
        pillow([(-0.98, z - 0.14), (0.98, z - 0.14), (0.98, z + 0.14), (-0.98, z + 0.14)], 0.9, b, y=-0.12, bulge=0.12, width=0.3,
               crease=40)
    set_stone(0, -0.31, 0.26, 'amber', -0.7, b, glow=0.6)
    tube([(0, -0.3, 0.66), (0.04, -0.3, 0.92), (0.34, -0.32, 1.06), (0.62, -0.34, 0.96)], 0.07, mat('#E8C48A', rough=0.7))
    spark(0.78, 1.0, 0.46, -0.44)
    return objects_since(before)


def earth(seed=1):
    """The ground a find still sticks in: broken clods banked up against its foot."""
    m = _worked('earth', '#3A2412', '#74502E', '#9A6E42', edge='#D8AC74', rough=0.8, coat=0.0, strength=0.2, dirt=0.6,
                soot='#1C1008', reach=6.0)
    for i, (x, y, z, s) in enumerate(((0.0, -0.95, -1.12, 0.46), (-0.58, -0.9, -1.0, 0.5), (0.6, -0.92, -0.98, 0.48),
                                      (-1.06, -0.6, -0.96, 0.4), (1.08, -0.6, -0.98, 0.38), (-0.28, -1.2, -1.2, 0.32),
                                      (0.34, -1.24, -1.16, 0.34), (0.0, 0.0, -1.2, 0.7))):
        rock((x, y, z), s, m, seed=seed * 5 + i * 3, rough=0.26, sub=2, scale=(1.12, 1, 0.92))


def in_earth(build, scale=1.0, sink=0.0, seed=1):
    before = names()
    build()
    grouped(before, scale=scale, move=(0, 0, 0.16 - sink))
    earth(seed=seed)
    return objects_since(before)


def coin_pile():
    before = names()
    for x, y, z, s, a, lean in ((-0.52, 0.2, 0.02, 0.78, -18, 6), (0.56, 0.0, 0.2, 0.72, 16, -12), (0.12, -0.5, -0.4, 0.66, 2, 10)):
        c = names()
        coin()
        grouped(c, rad(lean), scale=s)
        grouped(c, rad(a), 'Z', move=(x, y, z))
    return objects_since(before)


def picture(name, model, size, shown, tilt=10, lean=0, sparks=(), preview=None, limit=9000, rim=1.0, exposure=0.22, view=3.8,
            samples=24, **finishing):
    """One model, one small picture: src/assets/<name>.webp, or a quick look in the folder `preview`.

    rim = how strong the two edge lamps behind the object are; what lies in the dark mine takes more.
    """
    scene = rig.reset(view=view, tilt=tilt)
    if rim > 1:
        rig._area((4.4, 3.4, 2.6), 420 * (rim - 1), (0.5, 0.86, 1.0), 1.4)
        rig._area((-3.8, 3.6, 2.8), 300 * (rim - 1), (1.0, 0.86, 0.6), 1.4)
    scene.cycles.samples = 8 if preview else samples
    scene.cycles.adaptive_threshold = 0.04
    scene.view_settings.exposure = exposure
    objs = model()
    if lean:
        turn(objs, rad(lean))
    img = finish8(shoot(size * (1 if preview else 2)), size, shown, sparks, **finishing)
    if preview:
        img.save(os.path.join(preview, name.replace('/', '-') + '.png'))
    else:
        save_under(img, name, limit)
    print(name, flush=True)


# ---------- version 8: skills, traits and the last places ----------


def steady():
    """Steady Hand: a brass dial, a wide green zone, the needle still in its middle."""
    before = names()
    disc(1.16, 0.36, old_brass(), bev=0.06)
    ring((0, -0.14, 0), 1.06, 0.2, brass())
    pillow(circle(0.92), 0.08, enamelled('#4A2412', 0.03, 0.3), y=-0.14, bulge=0.04, width=0.3, step=0.08)

    def wedge(a0, a1, color, glow, y):
        pillow([(0, -0.3)] + arc_pts(1.02, a0, a1, 16, 0, -0.3), 0.06, enamelled(color, glow), y=y, bulge=0.06, width=0.1, step=0.06)

    wedge(12, 168, '#E5324A', 0.1, -0.2)
    wedge(44, 136, '#22C46C', 0.25, -0.26)
    b = pale_brass()
    pillow([(-0.12, -0.3), (0, 0.76), (0.12, -0.3), (0, -0.5)], 0.06, b, y=-0.42, bulge=0.12, width=0.1, step=0.035)
    set_stone(0, -0.3, 0.2, 'cyan', -0.5, brass(), glow=0.5)
    return objects_since(before)


def anvil():
    """Heavy Blow: an anvil and the flash of the strike."""
    before = names()
    body = [(-1.34, 0.12), (-0.66, 0.24), (0.98, 0.24), (0.98, -0.12), (0.5, -0.26), (0.36, -0.54), (0.62, -0.82), (0.86, -0.9),
            (0.86, -1.18), (-0.72, -1.18), (-0.72, -0.9), (-0.46, -0.82), (-0.2, -0.54), (-0.34, -0.26), (-0.84, -0.14)]
    pillow(body, 0.66, dark_iron(), bulge=0.12, width=0.14, crease=35)
    box((0.15, -0.02, 0.28), (1.72, 0.92, 0.2), iron(), bev=0.06)
    b = brass()
    box((0.07, -0.02, -1.06), (1.62, 0.94, 0.16), b, bev=0.04)
    set_stone(0.08, -0.5, 0.2, 'ruby', -0.5, b, glow=0.5)
    pillow(star_pts(9, 0.92, 0.4, rad(90), 0.16, 0.74), 0.1, enamelled('#F5661A', 0.5), y=0.3, bulge=0.04, width=0.12, step=0.06,
           crease=30)
    pillow(star_pts(9, 0.6, 0.28, rad(90), 0.16, 0.7), 0.1, enamelled('#FFE68A', 0.9), y=0.0, bulge=0.04, width=0.1, step=0.05,
           crease=30)
    return grouped(before, rad(-16), 'Z')


def links():
    """Combo Master: hits that hang together."""
    before = names()

    def link(cx, cz, mat_, tilt):
        pts, c, s = [], math.cos(rad(45)), math.sin(rad(45))
        for i in range(36):
            a = i / 36 * TAU
            px, pz = math.cos(a) * 0.42 + math.copysign(0.36, math.cos(a)), math.sin(a) * 0.46
            # each link leans in depth, so one side goes under its neighbour and the other over
            pts.append((cx + px * c - pz * s, tilt * math.sin(a) * 0.42, cz + px * s + pz * c))
        tube(pts, 0.21, mat_, cyclic=True)

    link(-0.5, -0.5, brass(), 1)
    link(0.5, 0.5, iron(), -1)
    pillow(star_pts(4, 0.52, 0.2, rad(90), -0.86, 0.8), 0.1, enamelled('#FF8A1F', 0.7), bulge=0.08, width=0.12, step=0.05)
    pillow(star_pts(4, 0.4, 0.16, rad(90), 0.88, -0.84), 0.1, enamelled('#FFD23C', 0.8), bulge=0.08, width=0.12, step=0.05)
    return objects_since(before)


def loupe():
    """Appraiser: a jeweller's glass over a cut stone."""
    before = names()
    b = brass()
    x, z, r = -0.2, 0.24, 0.9
    disc(r, 0.1, enamelled('#0C4A66', 0.12, 0.05), y=0.1, x=x, z=z)
    g = names()
    gem('cyan', 4)
    grouped(g, move=(x, 0.0, z + 0.05), scale=0.6)
    ring((x, -0.2, z), r, 0.17, b)
    ring((x, -0.3, z), r - 0.13, 0.05, pale_brass())
    c = math.sqrt(0.5)
    tube([(x + c * r, -0.2, z - c * r), (x + c * (r + 0.34), -0.2, z - c * (r + 0.34))], 0.17, b, smooth=False)
    tube([(x + c * (r + 0.3), -0.2, z - c * (r + 0.3)), (x + c * (r + 0.6), -0.2, z - c * (r + 0.6)),
          (x + c * (r + 1.0), -0.2, z - c * (r + 1.0))], 0.24, walnut('z', 0.1), taper=[0.85, 1.05, 0.9])
    ball((x + c * (r + 1.06), -0.2, z - c * (r + 1.06)), 0.24, b)
    tube([(x + math.cos(rad(a)) * 0.68, -0.72, z + math.sin(rad(a)) * 0.68) for a in (112, 138, 164)], 0.05,
         enamelled('#FFFFFF', 1.0), taper=[0.2, 1.0, 0.2])
    return objects_since(before)


def spyglass():
    """Treasure Hunter: a brass telescope drawn out."""
    before = names()
    b, p, w = brass(), pale_brass(), walnut('z', 0.06)
    lathe([(0, -1.46), (0.3, -1.46), (0.34, -1.34), (0.26, -1.24), (0.26, -0.74), (0, -0.74)], b)
    ring((0, 0, -0.74), 0.32, 0.09, p, rot=(0, 0, 0))
    lathe([(0, -0.74), (0.38, -0.7), (0.38, -0.1), (0, -0.1)], b)
    ring((0, 0, -0.06), 0.45, 0.1, p, rot=(0, 0, 0))
    lathe([(0, -0.06), (0.52, 0.0), (0.56, 1.06), (0, 1.06)], w)
    lathe([(0, 1.0), (0.62, 1.0), (0.7, 1.12), (0.72, 1.34), (0.62, 1.42), (0.5, 1.36), (0, 1.3)], b)
    ball((0, 0, 1.3), 0.5, stone('cyan', 0.5), scale=(1, 1, 0.24))
    grouped(before, rad(-38), 'X')
    set_stone(0, 0.62, 0.17, 'ruby', -0.98, p, glow=0.5)
    return grouped(before, rad(44))


def book():
    """Scholar: an open book, a star over it."""
    before = names()
    cover, page = hide('#0A4F52', '#12857D', '#2CC4B0'), enamelled('#FFEFD0', 0.12, 0.4)
    for s in (-1, 1):
        outer = curve((0, -0.5), ((s * 0.4, -0.2), (s * 0.96, -0.2), (s * 1.36, -0.34)),
                      ((s * 1.36, -0.7), (s * 1.36, -0.9), (s * 1.36, -1.08)), ((s * 0.9, -0.96), (s * 0.4, -0.96), (0, -1.24)),
                      ((0, -1.0), (0, -0.8), (0, -0.5)), steps=10)
        pillow(outer, 0.3, cover, y=0.16, bulge=0.06, width=0.1)
        leaf = curve((0, -0.36), ((s * 0.36, 0.06), (s * 0.9, 0.04), (s * 1.22, -0.12)),
                     ((s * 1.22, -0.5), (s * 1.22, -0.66), (s * 1.22, -0.86)), ((s * 0.86, -0.72), (s * 0.36, -0.7), (0, -1.02)),
                     ((0, -0.8), (0, -0.6), (0, -0.36)), steps=10)
        pillow(leaf, 0.2, page, y=-0.14, bulge=0.12, width=0.24)
        for i in range(2):
            z = -0.26 - i * 0.24
            tube([(s * 0.26, -0.38, z - 0.06), (s * 0.62, -0.4, z + 0.05), (s * 1.0, -0.37, z - 0.02)], 0.035,
                 enamelled('#B87A44', 0.0, 0.5))
    tube([(0, -0.3, -0.4), (0, -0.3, -1.2)], 0.075, brass(), smooth=False)
    s_ = names()
    star(None, 0.62, -0.1)
    grouped(s_, move=(0, 0, 0.72))
    return objects_since(before)


def fever_heart():
    """Fever Heart: a ruby heart in the fire."""
    before = names()
    flame(1.12, 0.0, 0.1, 0.3)
    pillow(heart_pts(1.36, 0, -1.02), 0.3, brass(), y=-0.42, bulge=0.1, width=0.14)
    facet(heart_pts(1.06, 0, -0.86, 14), -0.68, 0.3, stone('ruby', 0.4, amount=0.06), table=0.5, seed=5)
    return objects_since(before)


def whistle():
    """Buddy Trainer: the whistle they all come running to."""
    before = names()
    b = brass()
    ribbon = hide('#0A4F52', '#12958A', '#2CC4B0')
    tube([(-0.98, 0.1, 0.3), (-1.3, 0.1, 0.78), (-0.9, 0.1, 1.2), (-0.3, 0.1, 1.14), (0.1, 0.1, 1.34), (0.5, 0.1, 1.2)], 0.13, ribbon,
         taper=[1, 1, 1, 1, 1, 0.7])
    disc(0.86, 0.86, b, x=-0.36, z=-0.4, bev=0.12)
    ring((-0.36, -0.42, -0.4), 0.74, 0.08, pale_brass())
    box((0.56, 0, 0.16), (1.6, 0.86, 0.6), b, bev=0.1)
    box((1.26, 0, 0.16), (0.2, 0.96, 0.7), pale_brass(), bev=0.06)
    box((0.28, -0.04, 0.44), (0.36, 0.7, 0.14), mat('#3A190C', rough=0.6), bev=0.02)
    ring((-1.0, 0, 0.26), 0.2, 0.08, pale_brass())
    set_stone(-0.36, -0.4, 0.36, 'emerald', -0.5, pale_brass(), glow=0.5)
    return grouped(before, rad(-16), 'Z')


# the four odd rocks: one rock, one mark each, as they look on the bench


def field_stone():
    """A shade darker than the relics' stone, so the mark on it stands out."""
    return _worked('fieldstone', '#54443A', '#8E7B68', '#B8A48A', edge='#EADBC0', rough=0.62, coat=0.06, strength=0.12, scale=0.7,
                   dirt=0.9, soot='#2C1A10', reach=6.0, lift=0.04)


def _surface(rock_, x, z):
    """How far forward the rock reaches at (x, z)."""
    bpy.context.view_layer.update()
    hit, loc, *_ = rock_.ray_cast(rock_.matrix_world.inverted() @ Vector((x, -5, z)), Vector((0, 1, 0)))
    return (rock_.matrix_world @ loc).y if hit else 0.0


def odd_rock(seed=6, r=1.12, mat_=None, scale=(1.08, 0.86, 0.98), at=(0, 0, 0)):
    return rock(at, r, mat_ or field_stone(), seed=seed, rough=0.2, sub=3, scale=scale)


def trait_armored():
    """Iron bands and a lock."""
    before = names()
    rk, ir, b = odd_rock(4), iron(), brass()
    for z, k in ((0.52, 0.0), (-0.52, 0.0)):
        pts = []
        for i in range(25):
            x = -1.2 + 2.4 * i / 24
            pts.append((x, min(-0.08, _surface(rk, x * 0.94, z)) - 0.02, z))
        tube(pts, 0.17, ir)
        for x in (-0.72, 0.72):
            ball((x, _surface(rk, x, z) - 0.2, z), 0.12, b)
        del k
    pts = [(0, min(-0.1, _surface(rk, 0, -1.08 + 2.16 * i / 20)) - 0.05, -1.08 + 2.16 * i / 20) for i in range(21)]
    tube(pts, 0.19, ir)
    y = _surface(rk, 0, 0) - 0.18
    g = names()
    lock()
    grouped(g, scale=0.52, move=(0, y - 0.1, 0.02))
    return objects_since(before)


def trait_studded():
    """A belt of five gems."""
    before = names()
    rk, b = odd_rock(6), brass()
    for x, kind, r in ((-0.88, 'emerald', 0.21), (0.88, 'emerald', 0.21), (-0.48, 'ruby', 0.27), (0.48, 'ruby', 0.27), (0.0, 'cyan', 0.34)):
        z = -0.02 + 0.14 * x * x
        g = names()
        set_stone(0, 0, r, kind, 0.0, b, glow=0.55)
        turn(objects_since(g), rad(x * 40), axis='Z')
        transform_all(objects_since(g), Matrix.Translation((x, _surface(rk, x, z) - 0.06, z)))
    return objects_since(before)


def trait_twin():
    """Two rocks grown together, light in the waist."""
    before = names()
    st = field_stone()
    odd_rock(9, 0.9, st, (0.92, 0.9, 1.2), (-0.56, 0, 0.1))
    odd_rock(13, 0.88, st, (0.92, 0.9, 1.1), (0.58, 0.02, -0.08))
    for x, z, h, lean in ((0.0, 0.42, 0.98, 2), (-0.1, 0.42, 0.7, -30), (0.12, 0.4, 0.66, 32)):
        shard((x, -0.2, z), h, h * 0.27, 'cyan', rad(lean))
    tube([(0.06, -0.62, 0.5), (0.0, -0.66, 0.2), (0.05, -0.68, -0.14), (-0.01, -0.64, -0.48), (0.03, -0.44, -0.84)], 0.1,
         enamelled('#8CF0FF', 1.2), taper=[1.2, 0.9, 1.1, 0.9, 0.4])
    return objects_since(before)


def trait_volatile():
    """Swollen, with fire in the seams."""
    before = names()
    skin = _worked('hotrock', '#4A201A', '#8A3B28', '#B45A3A', edge='#FFB47A', rough=0.55, coat=0.15, strength=0.1, scale=0.7,
                   dirt=0.7, soot='#220C08', reach=6.0, lift=0.05)
    rk = odd_rock(8, 1.16, skin, (1.04, 0.9, 0.98))
    lava, hot = enamelled('#FF6A0C', 1.0), enamelled('#FFE05A', 1.4)
    for path in ([(0.1, 1.0), (-0.12, 0.6), (0.16, 0.22), (-0.1, -0.24), (0.14, -0.6), (-0.02, -1.0)],
                 [(0.16, 0.22), (0.54, 0.34), (0.74, 0.08), (1.04, 0.14)], [(-0.1, -0.24), (-0.5, -0.12), (-0.7, -0.42), (-1.0, -0.4)],
                 [(-0.12, 0.6), (-0.5, 0.52), (-0.74, 0.7)], [(0.14, -0.6), (0.5, -0.56), (0.7, -0.76)]):
        pts = [(x, _surface(rk, x, z) - 0.0, z) for x, z in path]
        wide = [0.5] + [1.3, 0.85, 1.2, 0.8][:len(pts) - 2] + [0.35]
        tube(pts, 0.12, lava, smooth=False, taper=wide)
        tube([(x, y - 0.09, z) for x, y, z in pts], 0.055, hot, smooth=False, taper=wide)
    for x, z, s in ((0.98, 1.06, 0.3), (-1.04, 0.98, 0.22), (1.22, 0.56, 0.16)):
        pillow(star_pts(4, s, s * 0.4, rad(90), x, z), 0.08, enamelled('#FFC83C', 1.0), y=-0.2, bulge=0.05, width=0.08, step=0.04)
    return objects_since(before)


def geode():
    """An open half: warm shell, bands of agate, blue crystal inside."""
    before = names()
    import random
    rnd = random.Random(4)
    outline = [(math.cos(a) * r, math.sin(a) * r * 0.95) for a, r in
               ((i / 20 * TAU, 1.2 * rnd.uniform(0.93, 1.05)) for i in range(20))]
    st = old_stone()
    extrude(outline, 0.6, st, y=0.16, bev=0.16)
    rock((0, 0.42, 0), 1.08, st, seed=9, rough=0.14, scale=(1.04, 0.62, 0.98))
    for k, y, col, g in ((0.84, -0.18, '#FFF0D2', 0.1), (0.76, -0.22, '#F0A24A', 0.12), (0.69, -0.26, '#FFF0D2', 0.12),
                         (0.63, -0.3, '#0A3C6A', 0.1)):
        extrude([(x * k, z * k) for x, z in outline], 0.08, enamelled(col, g, 0.3), y=y, bev=0.025)
    for i in range(11):
        a = i / 11 * TAU + 0.2
        h = rnd.uniform(0.44, 0.62)
        g = names()
        shard((0, 0, 0), h, h * 0.36, 'sapphire' if i % 2 else 'cyan')
        grouped(g, rad(90) - a + math.pi, move=(math.cos(a) * 0.76, -0.38, math.sin(a) * 0.72))
    for x, z, h, lean in ((0.0, -0.42, 0.8, 0), (-0.24, -0.34, 0.56, -34), (0.26, -0.36, 0.54, 36)):
        shard((x, -0.6, z), h, h * 0.3, 'cyan', rad(lean))
    return grouped(before, rad(-16), 'Z')


def crack():
    """The blow that opens it: hammer above, the rock parting on blue light."""
    before = names()
    st = field_stone()
    for x, seed, r in ((-0.66, 9, 0.96), (0.66, 4, 0.94)):
        h = names()
        rock((x, 0, -0.44), r, st, seed=seed, rough=0.22, sub=3, scale=(0.72, 0.86, 0.92))
        turn(objects_since(h), rad(13 if x > 0 else -13), pivot=(0, 0, -1.2))
    ball((0, 0.1, -0.5), 0.5, enamelled('#5CE4FF', 0.9), scale=(0.8, 0.5, 1.1))
    for x, y, z, h, lean in ((-0.06, -0.3, -0.62, 0.92, -14), (0.16, -0.36, -0.66, 0.74, 18), (0.0, -0.46, -0.84, 0.6, 2)):
        shard((x, y, z), h, h * 0.27, 'cyan', rad(lean))
    pillow(star_pts(9, 0.62, 0.3, rad(90), 0.06, 0.4), 0.1, enamelled('#FFC23A', 0.8), y=0.2, bulge=0.04, width=0.12, step=0.05,
           crease=30)
    m = names()
    mallet(iron(), brass(), walnut('z', 0.1), 'ruby', length=2.2, w=0.6, r=0.42)
    objs = objects_since(m)
    turn(objs, rad(16), axis='Z')
    turn(objs, rad(-118))
    transform_all(objs, Matrix.Translation((0.84, -0.5, 1.2)))
    return objects_since(before)


def star_shard():
    """Starlight: a long star of ice in a brass orbit."""
    before = names()

    def pointed(long, short, width, depth, y, kind, seed, glow):
        pts = []
        for i in range(8):
            a = i / 8 * TAU + math.pi / 2
            r = width if i % 2 else (long if i % 4 == 0 else short)
            pts.append((math.cos(a) * r, math.sin(a) * r))
        verts = [(x, y, z) for x, z in pts] + [(0, y - depth, 0), (0, y + depth, 0)]
        faces = [f for i in range(8) for f in ([i, (i + 1) % 8, 8], [(i + 1) % 8, i, 9])]
        tones = iter([t for t in (0.95, 0.4, 0.62, 0.2, 0.5, 0.14, 0.7, 0.3) for _ in (0, 1)])
        mesh(verts, faces, stone(kind, glow, amount=0.05), bev=0.02, bev_seg=1, seed=seed, tone=lambda k, c: next(tones, 0.4))

    pointed(1.44, 1.06, 0.5, 0.42, 0.0, 'cyan', 3, 0.45)
    g = names()
    pointed(0.76, 0.76, 0.3, 0.3, -0.34, 'gilt', 6, 0.5)
    grouped(g, rad(45))
    o = names()
    b = brass()
    ring((0, 0, 0), 1.1, 0.075, b, rot=(0, 0, 0))
    for a in (205, 338):
        ball((math.cos(rad(a)) * 1.1, math.sin(rad(a)) * 1.1, 0), 0.16, pale_brass())
    objs = objects_since(o)
    turn(objs, rad(16), axis='X')
    turn(objs, rad(-20))
    return objects_since(before)


def pin():
    before = names()
    pts = [(math.cos(rad(a)) * 0.86, math.sin(rad(a)) * 0.86 + 0.42) for a in range(-36, 217, 11)] + [(0, -1.34)]
    pillow([(x * 1.0, z) for x, z in pts], 0.36, brass(), bulge=0.12, width=0.2)
    pillow([(x * 0.8, (z - 0.3) * 0.8 + 0.3) for x, z in pts], 0.1, enamelled('#E5324A', 0.16), y=-0.28, bulge=0.2, width=0.36)
    set_stone(0, 0.42, 0.33, 'cyan', -0.5, pale_brass(), glow=0.5)
    return objects_since(before)


def workshop():
    """The house itself: walnut walls, teal roof, warm windows, a brass gable."""
    before = names()
    wall, b = walnut('x', 0.18), brass()
    roof = hide('#0A5C58', '#12958A', '#2CC4B0')
    box((0.62, 0.1, 0.72), (0.34, 0.4, 0.8), old_stone(), bev=0.04)
    box((0.62, 0.1, 1.14), (0.46, 0.52, 0.14), b, bev=0.04)
    for i in range(4):
        box((0, 0, -1.02 + i * 0.29), (1.9, 1.0, 0.275), wall, bev=0.035)
    extrude([(-1.1, -0.04), (0, 0.9), (1.1, -0.04)], 0.94, wall, y=0.02, bev=0.02)
    pillow([(-1.42, -0.12), (0, 1.16), (1.42, -0.12), (1.24, -0.28), (0, 0.84), (-1.24, -0.28)], 1.2, roof, bulge=0.08, width=0.1,
           crease=35)
    for s in (-1, 1):
        tube([(s * 1.34, -0.64, -0.2), (0, -0.64, 1.0)], 0.08, b, smooth=False)
    ball((0, -0.64, 1.06), 0.15, pale_brass())
    door = [(-0.32, -1.16), (0.32, -1.16), (0.32, -0.56), (0.22, -0.36), (0, -0.27), (-0.22, -0.36), (-0.32, -0.56)]
    pillow(door, 0.1, hide('#5A1420', '#B82A3C', '#E5546A'), y=-0.54, bulge=0.07, width=0.12)
    tube([(x, -0.6, z) for x, z in door[1:]] + [(-0.32, -0.6, -1.16)], 0.06, b, smooth=False)
    ball((0.16, -0.72, -0.78), 0.075, pale_brass())
    pane = enamelled('#FFD46A', 1.0)
    for x in (-0.64, 0.64):
        box((x, -0.52, -0.5), (0.46, 0.12, 0.5), b, bev=0.04)
        box((x, -0.58, -0.5), (0.32, 0.06, 0.36), pane, bev=0.02)
        box((x, -0.62, -0.5), (0.05, 0.04, 0.36), b, bev=0.01)
    set_stone(0, 0.34, 0.2, 'cyan', -0.56, b, glow=0.5)
    box((0, -0.1, -1.26), (2.3, 1.3, 0.16), old_stone(), bev=0.05)
    return grouped(before, rad(-18), 'Z')


def mastery_star():
    """Past the last level: a notched brass plate with a star standing on it."""
    before = names()
    extrude(gear_pts(12, 1.26, 1.08), 0.34, brass(), bev=0.06)
    ring((0, -0.18, 0), 0.92, 0.09, pale_brass())
    pillow(circle(0.88), 0.08, enamelled('#0E8E84', 0.1), y=-0.16, bulge=0.06, width=0.4, step=0.08)
    star(None, 0.72, -0.42)
    set_stone(0, -0.03, 0.17, 'ruby', -0.76, pale_brass(), glow=0.5)
    return objects_since(before)


def crystal_frame(tier):
    """How often a crystal was found: a bronze, a silver, a gold frame, each richer than the last."""
    before = names()
    m = (_worked('bronze', '#8A4014', '#D0703A', '#E89058', edge='#FFD0A4', metal=0.6, rough=0.3, coat=0.3, lift=0.08, strength=0,
                 dirt=0.8, soot='#4A1C0A', reach=6.0), iron(0.2), brass())[tier - 1]
    k = 0.96 if tier == 3 else 1.0
    shape = [(x * 1.2 * k, z * 1.36 * k) for x, z in ngon(8, 1.0, rad(22.5))]
    extrude(shape, 0.46, m, bev=0.08)
    pillow([(x * 0.68, z * 0.7) for x, z in shape], 0.06, enamelled('#2A1710', 0.02, 0.5), y=-0.24, bulge=0.02, width=0.1, step=0.08)
    tube([(x * 0.74, -0.24, z * 0.76) for x, z in shape], 0.07, pale_brass() if tier > 1 else m, cyclic=True, smooth=False)
    shard((0, -0.36, -0.66 * k), 1.24 * k, 0.33 * k, 'cyan')
    shard((-0.3, -0.34, -0.66 * k), 0.66 * k, 0.2, 'cyan', rad(-16))
    shard((0.3, -0.34, -0.66 * k), 0.76 * k, 0.2, 'cyan', rad(14))
    if tier > 1:
        for a in (45, 135, 225, 315):
            ball((math.cos(rad(a)) * 1.14 * k, -0.22, math.sin(rad(a)) * 1.28 * k), 0.18, pale_brass() if tier == 2 else m)
    if tier == 3:
        pillow([(-0.62, 1.06), (-0.34, 1.5), (0, 1.28), (0.34, 1.5), (0.62, 1.06), (0, 0.96)], 0.4, m, y=-0.1, bulge=0.1, width=0.14)
        set_stone(0, 1.18, 0.2, 'ruby', -0.42, pale_brass(), glow=0.5)
    return objects_since(before)
