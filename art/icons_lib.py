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
                  double=False, spin=None):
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
                bev_seg=1)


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
