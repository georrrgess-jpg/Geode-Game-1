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


def shoot(size):
    scene = bpy.context.scene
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


def finish8(img, size, shown, sparks=(), side=0.055, below=0.08, sat=1.16, contrast=1.1, bright=1.02, form=0.62):
    """Fit, a lit and a cool edge, warm ink, the soft shadow of the style guide, then half the size.

    shown = the CSS size the icon is mostly seen at; it sets the ink: 1.5 px from 48 up, 1.25 below.
    """
    s = size * 2
    ink = (1.5 if shown >= 48 else 1.25) * s / shown
    box_ = img.getchannel('A').point(lambda v: 255 if v > 12 else 0).getbbox()
    img = img.crop(box_)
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
