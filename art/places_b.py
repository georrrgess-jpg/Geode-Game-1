"""Stage backdrops for places 5 to 8: Frozen Cavern, Magma Rift, Royal Vault, Meteor Crater.

    python art/places_b.py                    # all four, back and front -> src/assets/place/
    python art/places_b.py 5 7                # only these places
    python art/places_b.py 5 --preview DIR    # small quick pictures into DIR instead
    python art/places_b.py 5 --back           # only the back (or --front)

Everything is laid out in picture pixels (780 x 840, y down), because the composition contract in
docs/DESIGN_V7.md is written that way: at() turns a pixel and a depth into a world position.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402  (must come before bmesh)
import bmesh  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Matrix, Vector, noise  # noqa: E402

import rig  # noqa: E402
import places_lib as pl  # noqa: E402

PI, TAU = math.pi, math.tau
NEAR, FAR, FLOOR_ROW = -1.5, 8.0, 500  # the ground runs from below the frame up to this row


# ------------------------------------------------------------------ layout in pixels

at = pl.at


def row_of(y):
    """The picture row of the bare ground at depth y."""
    t = (y - NEAR) / (FAR - NEAR)
    return 885 + (FLOOR_ROW - 885) * t


def depth_of(py):
    return NEAR + (py - 885) / (FLOOR_ROW - 885) * (FAR - NEAR)


def on(px, py, lift=0.0):
    """The ground point under a pixel."""
    y = depth_of(py)
    return at(px, py, y) + Vector((0, 0, lift))


def touch(o, px, py, sink=0.0):
    """The point of object `o` seen at a pixel, pushed `sink` deeper into it: for things resting on a mound."""
    bpy.context.view_layer.update()
    ok, spot, _, _ = o.ray_cast(at(px, py, -30), Vector((0, pl.COS, -pl.SIN)))
    return (spot if ok else on(px, py)) + Vector((0, sink, -sink))


def smooth(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def fbm(x, y, seed=0.0, octaves=4):
    return noise.fractal(Vector((x, y, seed * 7.3)), 1.0, 2.0, octaves)


def path_gap(px, py, pts, squash=1.7):
    """Distance in pixels from a polyline of (px, py, half width), negative inside."""
    best = 1e9
    for (ax, ay, aw), (bx, by, bw) in zip(pts, pts[1:]):
        dx, dy = bx - ax, (by - ay) * squash
        qx, qy = px - ax, (py - ay) * squash
        t = min(1.0, max(0.0, (qx * dx + qy * dy) / (dx * dx + dy * dy + 1e-6)))
        best = min(best, math.hypot(qx - dx * t, qy - dy * t) - (aw + (bw - aw) * t))
    return best


# ------------------------------------------------------------------ materials

def _ramp(nt, stops):
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    el = ramp.color_ramp.elements
    el[0].position, el[0].color = stops[0][0], rig.linear(stops[0][1])
    el[1].position, el[1].color = stops[-1][0], rig.linear(stops[-1][1])
    for pos, col in stops[1:-1]:
        el.new(pos).color = rig.linear(col)
    return ramp


def _spread(colors, lo=0.36, hi=0.66):
    n = len(colors)
    return [(lo + (hi - lo) * i / (n - 1), c) for i, c in enumerate(colors)]


def _mix(nt, fac, a, b):
    m = nt.nodes.new('ShaderNodeMix')
    m.data_type = 'RGBA'
    if hasattr(fac, 'links') or not isinstance(fac, (int, float)):
        nt.links.new(fac, m.inputs[0])
    else:
        m.inputs[0].default_value = fac
    for value, slot in ((a, 6), (b, 7)):
        if isinstance(value, str):
            m.inputs[slot].default_value = rig.linear(value)
        else:
            nt.links.new(value, m.inputs[slot])
    return m.outputs[2]


def surface(name, colors, scale=1.4, rough=0.5, bump=0.25, coat=0.0, top=None, top_at=(0.55, 0.8),
            edge=None, edge_amount=0.6, glow=0.0, haze=None, metal=0.0, stretch=(1, 1, 1), detail=3.0):
    """Mottled matter. `top` colours what faces up (snow, dust), `edge` lights the silhouette,
    `glow` lifts it from inside, `haze` = (colour, amount) sinks it into the distance."""
    m = rig.material(name, colors[0], metal=metal, rough=rough, coat=coat)
    nt = m.node_tree
    p = nt.nodes['Principled BSDF']
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    mapping = nt.nodes.new('ShaderNodeMapping')
    mapping.inputs['Scale'].default_value = stretch
    nt.links.new(geo.outputs['Position'], mapping.inputs['Vector'])
    nz = nt.nodes.new('ShaderNodeTexNoise')
    nz.inputs['Scale'].default_value = scale
    nz.inputs['Detail'].default_value = detail
    nt.links.new(mapping.outputs['Vector'], nz.inputs['Vector'])
    ramp = _ramp(nt, _spread(colors))
    nt.links.new(nz.outputs['Fac'], ramp.inputs['Fac'])
    col = ramp.outputs['Color']
    if edge:
        lw = nt.nodes.new('ShaderNodeLayerWeight')
        lw.inputs['Blend'].default_value = 0.42
        k = nt.nodes.new('ShaderNodeMath')
        k.operation = 'MULTIPLY'
        k.inputs[1].default_value = edge_amount
        nt.links.new(lw.outputs['Facing'], k.inputs[0])
        col = _mix(nt, k.outputs[0], col, edge)
    if top:
        sep = nt.nodes.new('ShaderNodeSeparateXYZ')
        nt.links.new(geo.outputs['Normal'], sep.inputs[0])
        wob = nt.nodes.new('ShaderNodeMath')
        wob.operation = 'MULTIPLY_ADD'
        wob.inputs[1].default_value = 0.35
        wob.inputs[2].default_value = -0.17
        nt.links.new(nz.outputs['Fac'], wob.inputs[0])
        add = nt.nodes.new('ShaderNodeMath')
        nt.links.new(sep.outputs['Z'], add.inputs[0])
        nt.links.new(wob.outputs[0], add.inputs[1])
        rng = nt.nodes.new('ShaderNodeMapRange')
        rng.interpolation_type = 'SMOOTHSTEP'
        rng.inputs['From Min'].default_value, rng.inputs['From Max'].default_value = top_at
        nt.links.new(add.outputs[0], rng.inputs['Value'])
        col = _mix(nt, rng.outputs['Result'], col, top)
    base = col
    if haze:
        base = _mix(nt, haze[1], col, '#000000')
        air = _mix(nt, haze[1], '#000000', haze[0])
        if glow:
            air = _mix(nt, haze[1], _mix(nt, glow, '#000000', col), haze[0])
        nt.links.new(air, p.inputs['Emission Color'])
        p.inputs['Emission Strength'].default_value = 1.0
        p.inputs['Specular IOR Level'].default_value = 0.5 * (1 - haze[1])
    elif glow:
        nt.links.new(col, p.inputs['Emission Color'])
        p.inputs['Emission Strength'].default_value = glow
    nt.links.new(base, p.inputs['Base Color'])
    if bump:
        bp = nt.nodes.new('ShaderNodeBump')
        bp.inputs['Strength'].default_value = bump
        bp.inputs['Distance'].default_value = 0.12
        fine = nt.nodes.new('ShaderNodeTexNoise')
        fine.inputs['Scale'].default_value = scale * 3
        fine.inputs['Detail'].default_value = 2
        nt.links.new(mapping.outputs['Vector'], fine.inputs['Vector'])
        nt.links.new(fine.outputs['Fac'], bp.inputs['Height'])
        nt.links.new(bp.outputs['Normal'], p.inputs['Normal'])
        if coat and 'Coat Normal' in p.inputs:
            nt.links.new(bp.outputs['Normal'], p.inputs['Coat Normal'])
    return m


def molten(name, scale=1.6, stretch=(1, 1, 1), strength=1.05,
           colors=('#C42200', '#FF5A05', '#FF9718', '#FFD95A'), lo=0.34, hi=0.66):
    """Lava as pure light, so it keeps its colour under any lamp."""
    m = rig.material(name, '#1A0500', rough=0.35, coat=0.3)
    nt = m.node_tree
    p = nt.nodes['Principled BSDF']
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    mapping = nt.nodes.new('ShaderNodeMapping')
    mapping.inputs['Scale'].default_value = stretch
    nz = nt.nodes.new('ShaderNodeTexNoise')
    nz.inputs['Scale'].default_value = scale
    nz.inputs['Detail'].default_value = 2.5
    nz.inputs['Distortion'].default_value = 0.6
    ramp = _ramp(nt, _spread(colors, lo, hi))
    nt.links.new(geo.outputs['Position'], mapping.inputs['Vector'])
    nt.links.new(mapping.outputs['Vector'], nz.inputs['Vector'])
    nt.links.new(nz.outputs['Fac'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = strength
    return m


def lit(name, color, strength=1.0):
    return rig.material(name, '#000000', rough=1.0, emit=color, emit_strength=strength)


# ------------------------------------------------------------------ flat light: painted panels and glows

def panel(img, px0, py0, px1, py1, y):
    """A painted picture hung at depth y, seen by the camera only. `img` = rows x cols x 3, 0..1 sRGB."""
    rows, cols = img.shape[:2]
    pic = bpy.data.images.new('panel', cols, rows)
    flat = np.ones((rows, cols, 4), np.float32)
    flat[..., :3] = np.clip(img[::-1], 0, 1)
    pic.pixels.foreach_set(flat.ravel())
    pic.pack()
    m = bpy.data.materials.new('panel')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = pic
    em = nt.nodes.new('ShaderNodeEmission')
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(tex.outputs['Color'], em.inputs['Color'])
    nt.links.new(em.outputs[0], out.inputs['Surface'])
    return _card(m, px0, py0, px1, py1, y)


def _card(material, px0, py0, px1, py1, y):
    me = bpy.data.meshes.new('card')
    corners = [at(px0, py1, y), at(px1, py1, y), at(px1, py0, y), at(px0, py0, y)]
    me.from_pydata(corners, [], [(0, 1, 2, 3)])
    uv = me.uv_layers.new(name='uv')
    for i, c in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))):
        uv.data[i].uv = c
    me.materials.append(material)
    o = bpy.data.objects.new('card', me)
    bpy.context.scene.collection.objects.link(o)
    o.visible_diffuse = o.visible_glossy = o.visible_shadow = False
    return o


def glow(px, py, rx, color, strength=0.6, y=1.0, ry=None, power=2.0):
    """A soft additive halo. Never used in the front picture: light without matter has no alpha."""
    m = bpy.data.materials.new('glow')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    uv = nt.nodes.new('ShaderNodeTexCoord')
    sub = nt.nodes.new('ShaderNodeVectorMath')
    sub.operation = 'SUBTRACT'
    sub.inputs[1].default_value = (0.5, 0.5, 0)
    ln = nt.nodes.new('ShaderNodeVectorMath')
    ln.operation = 'LENGTH'
    rng = nt.nodes.new('ShaderNodeMapRange')
    rng.inputs['From Min'].default_value, rng.inputs['From Max'].default_value = 0.5, 0.0
    pw = nt.nodes.new('ShaderNodeMath')
    pw.operation = 'POWER'
    pw.inputs[1].default_value = power
    k = nt.nodes.new('ShaderNodeMath')
    k.operation = 'MULTIPLY'
    k.inputs[1].default_value = strength
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = rig.linear(color)
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    add = nt.nodes.new('ShaderNodeAddShader')
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(uv.outputs['UV'], sub.inputs[0])
    nt.links.new(sub.outputs[0], ln.inputs[0])
    nt.links.new(ln.outputs['Value'], rng.inputs['Value'])
    nt.links.new(rng.outputs[0], pw.inputs[0])
    nt.links.new(pw.outputs[0], k.inputs[0])
    nt.links.new(k.outputs[0], em.inputs['Strength'])
    nt.links.new(em.outputs[0], add.inputs[0])
    nt.links.new(tr.outputs[0], add.inputs[1])
    nt.links.new(add.outputs[0], out.inputs['Surface'])
    ry = ry or rx
    return _card(m, px - rx, py - ry, px + rx, py + ry, y)


def veil(px, py, rx, ry, color, strength, y):
    """A soft pool of shade in the air: keeps the space behind the geode deep without touching the sides."""
    m = bpy.data.materials.new('veil')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    uv = nt.nodes.new('ShaderNodeTexCoord')
    sub = nt.nodes.new('ShaderNodeVectorMath')
    sub.operation = 'SUBTRACT'
    sub.inputs[1].default_value = (0.5, 0.5, 0)
    ln = nt.nodes.new('ShaderNodeVectorMath')
    ln.operation = 'LENGTH'
    rng = nt.nodes.new('ShaderNodeMapRange')
    rng.interpolation_type = 'SMOOTHERSTEP'
    rng.inputs['From Min'].default_value, rng.inputs['From Max'].default_value = 0.5, 0.1
    rng.inputs['To Max'].default_value = strength
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = rig.linear(color)
    mix = nt.nodes.new('ShaderNodeMixShader')
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(uv.outputs['UV'], sub.inputs[0])
    nt.links.new(sub.outputs[0], ln.inputs[0])
    nt.links.new(ln.outputs['Value'], rng.inputs['Value'])
    nt.links.new(rng.outputs[0], mix.inputs[0])
    nt.links.new(nt.nodes.new('ShaderNodeBsdfTransparent').outputs[0], mix.inputs[1])
    nt.links.new(em.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs['Surface'])
    return _card(m, px - rx, py - ry, px + rx, py + ry, y)


def beam(top, bottom, w0, w1, color, strength, y):
    """A slanted shaft of light, brightest where it enters and gone where it lands."""
    m = bpy.data.materials.new('beam')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    uv = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    side = nt.nodes.new('ShaderNodeMath')  # 0 at the borders, 1 in the middle
    side.operation = 'PINGPONG'
    side.inputs[1].default_value = 0.5
    soft = nt.nodes.new('ShaderNodeMapRange')
    soft.interpolation_type = 'SMOOTHSTEP'
    soft.inputs['From Max'].default_value = 0.42
    k = nt.nodes.new('ShaderNodeMath')
    k.operation = 'MULTIPLY'
    s = nt.nodes.new('ShaderNodeMath')
    s.operation = 'MULTIPLY'
    s.inputs[1].default_value = strength
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = rig.linear(color)
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    add = nt.nodes.new('ShaderNodeAddShader')
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(uv.outputs['UV'], sep.inputs[0])
    nt.links.new(sep.outputs['X'], side.inputs[0])
    nt.links.new(side.outputs[0], soft.inputs['Value'])
    nt.links.new(soft.outputs[0], k.inputs[0])
    nt.links.new(sep.outputs['Y'], k.inputs[1])
    nt.links.new(k.outputs[0], s.inputs[0])
    nt.links.new(s.outputs[0], em.inputs['Strength'])
    nt.links.new(em.outputs[0], add.inputs[0])
    nt.links.new(tr.outputs[0], add.inputs[1])
    nt.links.new(add.outputs[0], out.inputs['Surface'])
    me = bpy.data.meshes.new('beam')
    # a few rows, so the shaft widens without the UV tearing along a diagonal
    verts, faces, coords, n = [], [], [], 10
    for i in range(n + 1):
        t = i / n
        x, r, w = bottom[0] + (top[0] - bottom[0]) * t, bottom[1] + (top[1] - bottom[1]) * t, w1 + (w0 - w1) * t
        verts += [at(x - w, r, y), at(x + w, r, y)]
        if i:
            faces.append((2 * i - 2, 2 * i - 1, 2 * i + 1, 2 * i))
            coords += [(0, (i - 1) / n), (1, (i - 1) / n), (1, t), (0, t)]
    me.from_pydata(verts, [], faces)
    layer = me.uv_layers.new(name='uv')
    for i, c in enumerate(coords):
        layer.data[i].uv = c
    me.materials.append(m)
    o = bpy.data.objects.new('beam', me)
    bpy.context.scene.collection.objects.link(o)
    o.visible_diffuse = o.visible_glossy = o.visible_shadow = False
    return o


def paint(cols, rows, fn_stops):
    """Vertical gradient as an array to paint clouds, stars or an aurora on."""
    ys = np.linspace(0, 1, rows)
    pos = [s[0] for s in fn_stops]
    rgb = np.array([[int(s[1][i:i + 2], 16) / 255 for i in (1, 3, 5)] for s in fn_stops])
    col = np.stack([np.interp(ys, pos, rgb[:, c]) for c in range(3)], 1)
    return np.repeat(col[:, None, :], cols, 1)


def hexrgb(c):
    return np.array([int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)])


def cloud(cols, rows, sx, sy, seed, octaves=4):
    """Smooth value noise, 0..1."""
    rnd = np.random.default_rng(seed)
    out, amp, total = np.zeros((rows, cols)), 1.0, 0.0
    for o in range(octaves):
        nx, ny = max(2, int(sx * 2 ** o)) + 2, max(2, int(sy * 2 ** o)) + 2
        grid = rnd.random((ny, nx))
        gx, gy = np.linspace(0, nx - 1.001, cols), np.linspace(0, ny - 1.001, rows)
        x0, y0 = gx.astype(int), gy.astype(int)
        fx, fy = gx - x0, gy - y0
        fx, fy = fx * fx * (3 - 2 * fx), (fy * fy * (3 - 2 * fy))[:, None]
        a = grid[y0][:, x0] * (1 - fx) + grid[y0][:, x0 + 1] * fx
        b = grid[y0 + 1][:, x0] * (1 - fx) + grid[y0 + 1][:, x0 + 1] * fx
        out += amp * (a * (1 - fy) + b * fy)
        total += amp
        amp *= 0.5
    return out / total


def lamp(pos, color, energy, radius=0.25):
    # the bulb itself must not show up as a white blot in polished floors and wet stone
    pl.point(pos, color, energy, radius).visible_glossy = False


def air(*tones):
    """What glossy and down-facing sides see, from below to above. The studio's orange horizon
    muddies ice and night rock, so each place brings its own."""
    el = bpy.context.scene.world.node_tree.nodes['Color Ramp'].color_ramp.elements
    n = len(el) - 1
    for i, e in enumerate(el):
        t = i / n * (len(tones) - 1)
        j = min(len(tones) - 2, int(t))
        a, b = rig.linear(tones[j]), rig.linear(tones[j + 1])
        e.color = [a[c] + (b[c] - a[c]) * (t - j) for c in range(3)] + [1]


def side_lights(rim, k=1.0, fill=None):
    """Recolour the shared light from behind (its amber turns ice and teal stone brown) and the cool fill."""
    suns = [o.data for o in bpy.data.objects if o.type == 'LIGHT' and o.data.type == 'SUN']
    suns[-1].color = rig.linear(rim)[:3]
    suns[-1].energy *= k
    if fill:
        suns[1].color = rig.linear(fill)[:3]


# ------------------------------------------------------------------ big shapes

def grid_mesh(name, material, points, nu, nv, keep=None):
    """points[iv][iu] -> a smooth sheet; faces with a dropped corner are left out."""
    bm = bmesh.new()
    vs = [[None if points[j][i] is None else bm.verts.new(points[j][i]) for i in range(nu)] for j in range(nv)]
    for j in range(nv - 1):
        for i in range(nu - 1):
            q = (vs[j][i], vs[j][i + 1], vs[j + 1][i + 1], vs[j + 1][i])
            if all(q):
                bm.faces.new(q)
    bm.normal_update()
    # sheets must face the viewer, or the light treats them as their own back side
    if sum(f.normal.y - f.normal.z for f in bm.faces) > 0:
        for f in bm.faces:
            f.normal_flip()
    return pl.obj(name, bm, material)


def land(material, height, seed=1.0, nu=170, nv=170, rolling=0.05):
    """The ground from below the frame to the floor line; `height(px, py)` in world units."""
    pts = []
    for j in range(nv):
        y = NEAR + (FAR + 0.4 - NEAR) * j / (nv - 1)
        py = row_of(y)
        line = []
        for i in range(nu):
            px = -40 + 860 * i / (nu - 1)
            h = height(px, py) + rolling * fbm(px / 130, py / 60, seed)
            line.append(at(px, py, y) + Vector((0, 0, h)))
        pts.append(line)
    return grid_mesh('land', material, pts, nu, nv)


def sheet(material, lower, ripple=0.0, seed=2.0, rows=(495, 890)):
    """Water, ice or lava: level with the ground, showing wherever the land dips under it."""
    nu, nv = 60, 60
    pts = []
    for j in range(nv):
        py = rows[1] + (rows[0] - rows[1]) * j / (nv - 1)
        pts.append([on(-40 + 860 * i / (nu - 1), py, -lower + ripple * fbm(i * 0.35, j * 0.5, seed, 2))
                    for i in range(nu)])
    return grid_mesh('sheet', material, pts, nu, nv)


def ridge(material, top, y, base=540, run=1.6, seed=1.0, amp=0.25, x0=-60, x1=840, scale=70.0, nu=150, nv=46):
    """A hill, cliff or mesa given by its skyline `top(px)` -> row, sloping toward the viewer."""
    pts = []
    for j in range(nv):
        t = j / (nv - 1)
        line = []
        for i in range(nu):
            px = x0 + (x1 - x0) * i / (nu - 1)
            crest = top(px)
            py = crest + (base - crest) * t
            lip = math.sqrt(max(0.0, 1 - (1 - min(1.0, t * 6)) ** 2))  # rounded shoulder at the skyline
            d = y - run * (0.35 * lip + 0.65 * t) - amp * fbm(px / scale, py / scale, seed) * lip
            line.append(at(px, py, d))
        pts.append(line)
    return grid_mesh('ridge', material, pts, nu, nv)


def cave_wall(material, gap, y, seed=1.0, lip=60.0, deep=1.3, flute=(60.0, 260.0), amp=0.35,
              box=(-40, 820, 90, 540), step=5.0):
    """A rock curtain with openings. `gap(px, py)` = pixels to the nearest opening, negative inside it."""
    x0, x1, r0, r1 = box
    nu, nv = int((x1 - x0) / step) + 1, int((r1 - r0) / step) + 1
    pts = []
    for j in range(nv):
        row = r0 + (r1 - r0) * j / (nv - 1)
        line = []
        for i in range(nu):
            px, py = x0 + (x1 - x0) * i / (nu - 1), row
            d = gap(px, py)
            if d < -step * 1.5:
                line.append(None)
                continue
            for _ in range(3 if d < 0 else 0):  # slide the border corners onto the outline: no saw teeth
                gx, gy = gap(px + 1, py) - d, gap(px, py + 1) - d
                k = d / max(0.2, gx * gx + gy * gy)
                px, py = px - gx * k, py - gy * k
                d = gap(px, py)
            curl = 1 - smooth(0, lip, d)
            line.append(at(px, py, y + deep * curl * curl - amp * fbm(px / flute[0], py / flute[1], seed)))
        pts.append(line)
    return grid_mesh('wall', material, pts, nu, nv)


def lump(material, pos, half, seed=1, wobble=0.12, power=2.0, cuts=0, sub=5, scale=1.4, turn=0.0, foot=None):
    """A soft mound (power 2) up to a worn block (power 6), with optional flat fracture faces.
    foot = how far down it goes, in half heights, before it is cut level to sit on something."""
    rnd = random.Random(seed)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
    planes = [(Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 0.3), rnd.uniform(-0.3, 1))).normalized(),
               rnd.uniform(0.7, 0.92)) for _ in range(cuts)]
    off = Vector((seed * 1.7, seed * 0.9, seed * 2.3))
    spin = Matrix.Rotation(turn, 3, 'Z')
    for v in bm.verts:
        d = v.co.normalized()
        r = (abs(d.x) ** power + abs(d.y) ** power + abs(d.z) ** power) ** (-1 / power)
        p = d * r * (1 + wobble * noise.fractal(d * scale + off, 0.9, 2.0, 3))
        for n, lim in planes:
            over = p.dot(n) - lim
            if over > 0:
                p -= n * over * 0.9
        if foot is not None and p.z < -foot:
            p.z = -foot
        v.co = spin @ Vector((p.x * half[0], p.y * half[1], p.z * half[2])) + Vector(pos)
    return pl.obj('lump', bm, material)


def pillar(material, px, y, top, bottom, rmid, rend, seed=1, lobes=0.12, power=3.0, sway=0.12, waist=0.5):
    """A column of ice or rock that flares into roof and floor."""
    n, rings = 40, 44
    bm = bmesh.new()
    made = []
    a0, b0 = at(px, bottom, y), at(px, top, y)
    for i in range(rings + 1):
        t = i / rings
        k = abs(t - waist) / (waist if t < waist else 1 - waist)
        r = rmid + (rend - rmid) * k ** power
        c = a0.lerp(b0, t) + Vector((sway * noise.noise(Vector((t * 2.2, seed * 3.1, 0))), 0, 0))
        ring = []
        for j in range(n):
            a = j / n * TAU
            f = 1 + lobes * noise.fractal(Vector((math.cos(a) * 1.9 + seed, math.sin(a) * 1.9, t * 2.4)), 0.9, 2.0, 3)
            ring.append(bm.verts.new((c.x + math.cos(a) * r * f, c.y + math.sin(a) * r * f, c.z)))
        made.append(ring)
    for i in range(rings):
        for j in range(n):
            bm.faces.new((made[i][j], made[i][(j + 1) % n], made[i + 1][(j + 1) % n], made[i + 1][j]))
    bm.faces.new(made[-1])
    bm.normal_update()
    return pl.obj('pillar', bm, material)


def spike(material, px, py, y, r, length, seed=1, up=False, lean=0.0):
    """An icicle hanging from (px, py), or a stalagmite standing there."""
    n, rings = 16, 14
    bm = bmesh.new()
    base, made = at(px, py, y), []
    for i in range(rings):
        t = i / (rings - 1)
        rr = r * (1 - t) ** 0.8 * (1 + 0.12 * math.sin(t * 9 + seed)) + 0.012 * (1 - t)
        z = (length * t) if up else (-length * t)
        made.append([bm.verts.new((base.x + lean * t * length + math.cos(j / n * TAU) * rr,
                                   base.y + math.sin(j / n * TAU) * rr, base.z + z)) for j in range(n)])
    for i in range(rings - 1):
        for j in range(n):
            q = (made[i][j], made[i][(j + 1) % n], made[i + 1][(j + 1) % n], made[i + 1][j])
            bm.faces.new(q if up else q[::-1])
    bm.normal_update()
    return pl.obj('spike', bm, material)


def box(material, pos, half, bevel=0.03, rot=None, seg=2):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=2.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * half[0], v.co.y * half[1], v.co.z * half[2]))
    if rot:
        bmesh.ops.transform(bm, matrix=rot.to_4x4(), verts=bm.verts[:])
    bmesh.ops.translate(bm, verts=bm.verts[:], vec=Vector(pos))
    bm.normal_update()
    o = pl.obj('box', bm, material, bevel=bevel)
    o.modifiers['bv'].segments = seg
    return o


def lathe(material, profile, pos, axis='Z', seg=64, turn=None, caps=True):
    """Spin (radius, along) pairs around an axis; axis 'Y' faces the viewer."""
    bm = bmesh.new()
    rings = []
    for r, h in profile:
        rings.append([bm.verts.new((math.cos(j / seg * TAU) * r, math.sin(j / seg * TAU) * r, h)) for j in range(seg)])
    for a, b in zip(rings, rings[1:]):
        for j in range(seg):
            bm.faces.new((a[j], a[(j + 1) % seg], b[(j + 1) % seg], b[j]))
    if caps and profile[0][0] > 1e-6:
        bm.faces.new(rings[0][::-1])
    if caps and profile[-1][0] > 1e-6:
        bm.faces.new(rings[-1])
    if axis == 'Y':
        bmesh.ops.transform(bm, matrix=Matrix.Rotation(PI / 2, 4, 'X'), verts=bm.verts[:])
    if turn:
        bmesh.ops.transform(bm, matrix=turn, verts=bm.verts[:])
    bmesh.ops.translate(bm, verts=bm.verts[:], vec=Vector(pos))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return pl.obj('lathe', bm, material)


def star_mesh(material, pos, r, depth, spin=0.0, points=5, inner=0.56, puff=0.08):
    """A fat rounded star facing the viewer."""
    bm = bmesh.new()
    n = points * 2
    rim = []
    for i in range(n):
        a = PI / 2 + spin + i / n * TAU
        rr = r if i % 2 == 0 else r * inner
        rim.append((math.cos(a) * rr, math.sin(a) * rr))
    front = bm.verts.new((0, -depth, 0))
    back = bm.verts.new((0, depth, 0))
    f = [bm.verts.new((x, -depth * 0.35, z)) for x, z in rim]
    b = [bm.verts.new((x, depth * 0.35, z)) for x, z in rim]
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((front, f[j], f[i]))
        bm.faces.new((back, b[i], b[j]))
        bm.faces.new((f[i], f[j], b[j], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bmesh.ops.translate(bm, verts=bm.verts[:], vec=Vector(pos))
    o = pl.obj('star', bm, material, smooth=False, bevel=puff)
    o.modifiers['bv'].segments = 4
    o.modifiers['bv'].angle_limit = math.radians(18)
    for poly in o.data.polygons:
        poly.use_smooth = True
    return o


def gem_cluster(material, px, py, scale, seed, count=5, spread=0.7, fat=0.24, y=None, tall=1.0, base=None):
    """Chunky pointed crystals fanned out from one spot on the ground."""
    rnd = random.Random(seed)
    p = base or (on(px, py, -0.09 * scale) if y is None else at(px, py, y))
    pl.prism(material, p, scale * tall, scale * fat, (rnd.uniform(-0.05, 0.1), rnd.uniform(-0.08, 0.08)), bevel=0.02)
    for i in range(count):
        side = (i / max(1, count - 1) - 0.5) * 2
        h = scale * rnd.uniform(0.45, 0.72) * (1.1 - 0.3 * abs(side))
        pl.prism(material, p + Vector((side * scale * 0.3, -0.06 - 0.14 * (1 - abs(side)), -0.05 * scale)), h, h * (fat + 0.03),
                 (rnd.uniform(0.0, 0.25), side * spread + rnd.uniform(-0.1, 0.1)), bevel=0.018)


# ------------------------------------------------------------------ 5 Frozen Cavern

def frozen_kit():
    return dict(
        snow=surface('snow', ['#C9E4F6', '#EAF6FF', '#FFFFFF'], 0.9, 0.55, 0.22, coat=0.25, glow=0.08),
        ice=surface('ice', ['#2FA3E0', '#6CCBF4', '#BDEDFF'], 1.1, 0.12, 0.22, coat=0.9, edge='#F4FDFF',
                    edge_amount=0.7, glow=0.2, stretch=(1, 1, 0.45)),
        block=surface('block', ['#7FD0F2', '#B4E9FB', '#E6FAFF'], 2.0, 0.1, 0.15, coat=1.0, edge='#FFFFFF',
                      edge_amount=0.7, glow=0.2, top='#FFFFFF', top_at=(0.62, 0.8)),
        block2=surface('block2', ['#49AFE4', '#7CCDF0', '#B5E9FB'], 2.0, 0.1, 0.15, coat=1.0, edge='#F2FCFF',
                       edge_amount=0.7, glow=0.2, top='#FFFFFF', top_at=(0.62, 0.8)),
        gem=surface('gem', ['#19B4EC', '#4FD6FA', '#A9F3FF'], 1.6, 0.08, 0.0, coat=1.0, edge='#E9FDFF',
                    edge_amount=0.6, glow=0.32),
        rock=surface('frock', ['#3480BC', '#58A8DA', '#8FD0F0'], 1.0, 0.36, 0.12, coat=0.5, glow=0.1, top='#F6FCFF',
                     top_at=(0.45, 0.66)),
        wood=surface('wood', ['#6B3F20', '#9A6234'], 3.0, 0.6, 0.3, coat=0.2),
        brass=rig.gold('brass', '#F2B13C', 0.25),
        flame=lit('flame', '#FFC24A', 1.25),
    )


def lantern(kit, pos, s=1.0, energy=14, halo=None):
    """A small brass storm lantern, lit. Hangs from `pos`."""
    x, y, z = pos
    pl.torus(kit['brass'], (x, y, z - 0.05 * s), 0.05 * s, 0.014 * s, upright=True, seg=24)
    lathe(kit['brass'], [(0.03 * s, 0), (0.05 * s, -0.03 * s), (0.13 * s, -0.1 * s), (0.145 * s, -0.14 * s)][::-1],
          (x, y, z - 0.08 * s), seg=24)
    lathe(kit['flame'], [(0.09 * s, 0), (0.125 * s, 0.05 * s), (0.125 * s, 0.17 * s), (0.1 * s, 0.22 * s)],
          (x, y, z - 0.44 * s), seg=24)
    lathe(kit['brass'], [(0.1 * s, 0), (0.15 * s, 0.03 * s), (0.15 * s, 0.07 * s), (0.11 * s, 0.09 * s)],
          (x, y, z - 0.52 * s), seg=24)
    for i in range(6):
        a = (i + 0.5) / 6 * TAU
        box(kit['brass'], (x + math.cos(a) * 0.128 * s, y + math.sin(a) * 0.128 * s, z - 0.33 * s),
            (0.011 * s, 0.011 * s, 0.12 * s), 0.004)
    lamp((x, y - 0.35 * s, z - 0.33 * s), '#FFB347', energy)
    if halo:
        glow(390 + x * 100, 840 - 100 * ((z - 0.33 * s) * pl.COS + y * pl.SIN), halo, '#FFA83A', 0.55, y - 0.6)


def snowy_pine(px, py, h, seed, y=None, leaves=None):
    leaf = leaves or surface('pine', ['#0F6A72', '#1E8F88', '#4FBFA6'], 3.0, 0.5, 0.4, coat=0.3, top='#F4FBFF',
                             top_at=(0.5, 0.72))
    p = on(px, py) if y is None else at(px, py, y)
    lathe(surface('trunk', ['#5E3A22', '#8A5A34'], 4), [(0.07 * h, 0), (0.05 * h, 0.3 * h)], p, seg=12)
    for i in range(4):
        r, z = h * (0.33 - i * 0.065), h * (0.2 + i * 0.185)
        n, bm = 40, bmesh.new()
        tip = bm.verts.new(p + Vector((0, 0, z + h * 0.34)))
        rings = []
        for t in (0.35, 0.75, 1.0):
            ring = []
            for j in range(n):
                a = j / n * TAU
                k = 1 + 0.13 * math.cos(a * 7 + seed + i) * t
                ring.append(bm.verts.new(p + Vector((math.cos(a) * r * t * k, math.sin(a) * r * t * k,
                                                     z + h * 0.34 * (1 - t) ** 1.2 - 0.03 * h * math.cos(a * 7 + seed + i) * t))))
            rings.append(ring)
        under = bm.verts.new(p + Vector((0, 0, z + 0.04 * h)))
        for j in range(n):
            k = (j + 1) % n
            bm.faces.new((tip, rings[0][j], rings[0][k]))
            bm.faces.new((rings[0][j], rings[1][j], rings[1][k], rings[0][k]))
            bm.faces.new((rings[1][j], rings[2][j], rings[2][k], rings[1][k]))
            bm.faces.new((under, rings[2][k], rings[2][j]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        pl.obj('pine', bm, leaf)


def frozen():
    pl.reset(ambient=0.5, key=2.3)
    side_lights('#BFEFFF', 0.7)
    air('#2F7CB8', '#6FBCE8', '#D4F1FF', '#F1FAFF', '#CDEBFF', '#FFFFFF')
    k = frozen_kit()
    pl.awning('#F7FBFF', '#2FB4DA')
    # open sky seen through the crevasse, warm at its foot
    pl.sky('#5FB6E6', '#8FD2F2', '#BFE9FB')  # mirrored in the ice, so no warm tone here: it turns pink
    sky_pic = paint(200, 120, [(0, '#74C6F0'), (0.45, '#C4ECFB'), (0.8, '#FFE9C8'), (1, '#FFD9A6')])
    puff = cloud(200, 120, 5, 6, 4)[..., None]
    sky_pic = sky_pic + (1 - sky_pic) * np.clip((puff - 0.52) * 3, 0, 0.8)
    panel(sky_pic, 290, 80, 580, 330, 12.5)
    # the night behind the arch, with its curtains of light
    cols, rows = 260, 260
    north = paint(cols, rows, [(0, '#0B2A66'), (0.6, '#114A8A'), (1, '#1E78A8')])
    gx, gy = np.meshgrid(np.linspace(0, 1, cols), np.linspace(0, 1, rows))
    for base, amp, freq, phase, tone, height in ((0.62, 0.09, 5.2, 0.4, '#35F0A0', 0.42), (0.5, 0.08, 6.4, 2.2, '#2FE6E0', 0.36),
                                                 (0.76, 0.06, 7.7, 4.0, '#8CF5B4', 0.3)):
        foot = base + amp * np.sin(gx * freq + phase) + 0.03 * np.sin(gx * 17 + phase)
        up = (foot - gy) / height
        fold = 0.72 + 0.28 * np.sin(gx * 46 + 5 * np.sin(gx * 9 + phase))
        a = np.where(up > 0, np.clip(up * 9, 0, 1) * np.clip(1 - up, 0, 1) ** 1.5, 0) * fold * 0.95
        north = north + (hexrgb(tone) - north) * np.clip(a, 0, 1)[..., None]
    rnd = np.random.default_rng(5)
    for _ in range(26):
        x, y = rnd.integers(4, cols - 4), rnd.integers(4, 110)
        north[y:y + 2, x:x + 2] = 1.0
    panel(north, 20, 150, 330, 440, 12.0)

    # the hall itself
    deep = surface('wall', ['#1F62A6', '#3389C8', '#5FB4E4'], 0.7, 0.3, 0.2, coat=0.6, edge='#CFF1FF',
                   edge_amount=0.5, glow=0.08, stretch=(1, 1, 0.35))

    def gap(px, py):
        half = 104 * max(0.0, 1 - (py - 95) / 150) ** 0.75
        mid = 442 + 10 * math.sin(py / 26)
        crack = abs(px - mid) - half if py < 247 else math.hypot(px - mid, py - 245)
        hole = (math.hypot((px - 172) / 118, (py - 306) / 112) - 1) * 112
        return min(crack, hole) + 9 * noise.noise(Vector((px / 34, py / 34, 2.0)))

    cave_wall(deep, gap, 8.4, seed=3.0, lip=46, deep=1.6, flute=(46, 210), amp=0.55)
    far = surface('farice', ['#3F8FC4', '#69B4DC', '#A2DBF1'], 1.0, 0.25, 0.15, coat=0.7, edge='#DDF6FF',
                  edge_amount=0.6, glow=0.1, stretch=(1, 1, 0.4), haze=('#2F6FA5', 0.35))
    pillar(far, 316, 7.4, 80, 520, 0.2, 0.62, 4)
    pillar(far, 545, 7.2, 80, 520, 0.26, 0.74, 7)
    veil(395, 420, 270, 290, '#123A5C', 0.9, 6.9)
    pillar(k['ice'], -4, 3.4, 60, 560, 0.42, 0.98, 2, waist=0.55)
    pillar(k['ice'], 788, 3.0, 60, 600, 0.44, 1.1, 9, waist=0.55)
    for px, py, r, ln, s in ((92, 92, .17, .8, 1), (128, 92, .11, .45, 2), (250, 92, .16, .75, 3), (292, 92, .22, 1.25, 4),
                             (338, 92, .13, .55, 5), (540, 92, .2, .75, 6), (584, 92, .14, .45, 7), (676, 92, .15, .5, 8),
                             (716, 92, .23, 1.15, 9), (58, 92, .2, 1.2, 10)):
        spike(k['ice'], px, py, 4.6 + (s % 3) * 0.3, r, ln, s)

    # frozen waterfall on the right, one step paler and calmer than the landmark
    fall = surface('fall', ['#86CBEB', '#A9DFF5', '#D3F2FD'], 1.2, 0.16, 0.12, coat=0.8, edge='#F4FDFF',
                   edge_amount=0.6, glow=0.12, stretch=(1.6, 1, 0.3), haze=('#5FA9D2', 0.22))
    lump(k['rock'], at(690, 356, 6.3), (1.15, 0.8, 0.42), 31, 0.16, 3.0)
    rnd = random.Random(8)
    for i in range(11):
        px = 604 + i * 17
        y = 5.5 - 0.42 * math.sin(i / 10 * PI) + rnd.uniform(-0.05, 0.05)
        pillar(fall, px, y, 322 + abs(i - 5) * 4 + rnd.uniform(-5, 5), 506, 0.125 + rnd.uniform(0, 0.05), 0.17, 40 + i,
               lobes=0.14, power=2.0, sway=0.1)
    lump(k['snow'], at(690, 522, 5.0), (1.35, 0.6, 0.3), 60, 0.16, scale=2.2)

    # the ledge, the arch and its lantern
    lump(k['rock'], at(158, 470, 6.0), (1.65, 0.95, 0.78), 12, 0.13, 3.4, cuts=5)
    lump(k['snow'], at(158, 414, 5.8), (1.62, 0.9, 0.24), 13, 0.08, 2.6)
    for i, (px, py, w) in enumerate(((186, 436, .42), (202, 462, .48), (222, 490, .54))):
        lump(k['block2'], at(px, py + 14, 4.9 - i * 0.42), (w, 0.3, 0.3), 20 + i, 0.05, 5.0, sub=4)
    cx, cy, ya = 172, 338, 5.3
    n = 9
    for i in range(n):
        a = PI * (i + 0.5) / n
        c = at(cx - math.cos(a) * 66, cy - math.sin(a) * 78, ya)
        o = lump(k['block'] if i % 2 else k['block2'], (0, 0, 0), (0.155, 0.23, 0.185), 80 + i, 0.05, 5.0, sub=4)
        o.matrix_world = Matrix.Translation(c) @ Matrix.Rotation(-(PI / 2 - a) + PI / 2, 4, 'Y')
    for i, (dx, h) in enumerate(((-67, 350), (67, 350), (-69, 380), (69, 380), (-72, 406), (72, 406))):
        lump(k['block2'] if i in (0, 1, 4, 5) else k['block'], at(cx + dx, h, ya), (0.175 + 0.02 * (i // 2), 0.25, 0.165), 95 + i, 0.05,
             5.0, sub=4)
    for i in range(7):
        a = PI * (0.2 + 0.6 * i / 6)
        lump(k['snow'], at(cx - math.cos(a) * 82, cy - math.sin(a) * 95, ya), (0.19, 0.25, 0.085 + 0.03 * math.sin(a)),
             110 + i, 0.1, sub=4)
    for i, (a, ln) in enumerate(((0.28, 0.2), (0.4, 0.28), (0.62, 0.3), (0.72, 0.18))):
        a *= PI
        spike(k['block'], cx - math.cos(a) * 48, cy - math.sin(a) * 58, ya - 0.05, 0.045, ln, i)
    lantern(k, at(cx, 282, ya - 0.05), 1.05, energy=8, halo=66)
    glow(cx, 392, 74, '#FFB45A', 0.35, 4.2, ry=18)
    snowy_pine(66, 402, 1.05, 3, y=5.4)
    snowy_pine(104, 412, 0.62, 5, y=5.0)

    # snow floor around a frozen pool
    pool = surface('pool', ['#123F63', '#1D5680', '#2F739F'], 0.55, 0.12, 0.05, coat=0.5, glow=0.0, stretch=(1, 0.5, 1))
    sheet(pool, 0.05)

    def drift(px, py):
        d = (math.hypot((px - 396) / 208, (py - 598) / 88) - 1) * 100 + 22 * noise.noise(Vector((px / 70, py / 40, 5)))
        bank = smooth(-14, 26, d)
        return -0.22 + 0.34 * bank + 0.14 * smooth(20, 170, d) + 0.1 * bank * fbm(px / 120, py / 46, 6)

    land(k['snow'], drift, 4.0)
    for px, py, s, sd in ((258, 516, 0.42, 1), (560, 540, 0.34, 2), (592, 508, 0.5, 3)):
        lump(k['rock'], on(px, py, 0.05), (s, s * 0.8, s * 0.55), 130 + sd, 0.2, 2.4, cuts=5)
    gem_cluster(k['gem'], 646, 548, 0.85, 4, 5, 0.6)
    gem_cluster(k['gem'], 40, 560, 0.95, 6, 5, 0.6)
    veil(395, 560, 290, 190, '#16344C', 0.6, 1.95)
    beam((420, 100), (120, 600), 56, 120, '#D6F1FF', 0.16, 3.6)
    lamp(on(120, 560, 0.9), '#FFAE4A', 34, 0.5)  # lantern light spilling over the snow

    with pl.front():
        lump(k['snow'], on(32, 806, 0.0), (0.98, 0.7, 0.4), 201, 0.1, foot=0.1)
        lump(k['rock'], on(22, 776, 0.2), (0.52, 0.5, 0.62), 202, 0.18, 2.6, cuts=6, foot=0.4)
        gem_cluster(k['gem'], 74, 776, 1.15, 7, 5, 0.42)
        lump(k['snow'], on(96, 814, 0.0), (0.36, 0.3, 0.2), 203, 0.08, foot=0.1)
        lump(k['snow'], on(752, 806, 0.0), (0.98, 0.7, 0.4), 211, 0.1, foot=0.1)
        snowy_pine(738, 780, 1.55, 4)
        lump(k['rock'], on(700, 794, 0.12), (0.32, 0.34, 0.36), 212, 0.18, 2.6, cuts=6, foot=0.2)
        gem_cluster(k['gem'], 684, 800, 0.6, 9, 3, 0.4)


# ------------------------------------------------------------------ 6 Magma Rift

def fall(material, px, rows, bulge=0.16, ropes=3.0, seed=1.0):
    """A curtain of lava through rows = [(py, half width, depth[, drift]), ...], swelling toward the viewer."""
    nu, nv = 26, 54
    pts = []
    for j in range(nv):
        t = j / (nv - 1) * (len(rows) - 1)
        i0 = min(len(rows) - 2, int(t))
        f = t - i0
        g = f * f * (3 - 2 * f)
        py, w, y, dx = (a + (b - a) * (f if n == 0 else g) for n, (a, b) in enumerate(
            zip((*rows[i0], 0)[:4], (*rows[i0 + 1], 0)[:4])))
        line = []
        for i in range(nu):
            u = i / (nu - 1) * 2 - 1
            wob = 1 + 0.12 * noise.noise(Vector((py / 40, seed, 1.0 if u > 0 else 5.0)))
            d = bulge * math.sqrt(max(0.0, 1 - u * u)) + 0.035 * math.sin(u * ropes * PI + 0.8 * math.sin(py / 30))
            line.append(at(px + dx + u * w * wob * 100, py, y - d))
        pts.append(line)
    return grid_mesh('fall', material, pts, nu, nv)


def magma_kit():
    return dict(
        obsidian=surface('obsidian', ['#1B191B', '#272427', '#373335'], 0.8, 0.24, 0.05, coat=0.8, edge='#E07A3A',
                         edge_amount=0.26, detail=1.5),
        ledge=surface('ledge', ['#2F2B2B', '#433D3C', '#5A5250'], 0.9, 0.4, 0.06, coat=0.4, edge='#E08A4C',
                      edge_amount=0.26, top='#6E625A', top_at=(0.6, 0.85), detail=2.0),
        carved=surface('carved', ['#5E4F47', '#7B675B', '#9C8672'], 1.2, 0.34, 0.06, coat=0.5, edge='#FFC081',
                       edge_amount=0.35, top='#B4937A', top_at=(0.6, 0.85), detail=2.0),
        lava=molten('lava', 1.7, (1, 1, 1)),
        flow=molten('flow', 2.3, (1.7, 1, 0.42), 1.08),
        ember=surface('ember', ['#F0480A', '#FF8A1C', '#FFC64A'], 1.8, 0.08, 0.0, coat=1.0, edge='#FFE9A8',
                      edge_amount=0.55, glow=0.5),
        shard=surface('shard', ['#1E1A1D', '#302B2F', '#4C4548'], 1.2, 0.07, 0.0, coat=1.0, edge='#FFAE72',
                      edge_amount=0.55),
    )


def magma():
    pl.reset(ambient=0.42, key=2.5, key_color=(1.0, 0.84, 0.64))
    side_lights('#FF8A3C', 1.0, '#FFA26A')
    air('#8E3A18', '#E07A3C', '#E8A468', '#94726A', '#7C7078', '#FFE2C4')
    k = magma_kit()
    pl.awning('#453A3A', '#F0781E')
    pl.sky('#A33A1A', '#F08428', '#FFC468')
    cols, rows = 390, 230
    sky = paint(cols, rows, [(0, '#8A3018'), (0.3, '#CF5A1E'), (0.62, '#F59032'), (1, '#FFCB72')])
    for seed, tone, sx, sy, cut, amount in ((3, '#6A2E22', 3, 5, 0.5, 0.85), (8, '#97401F', 4, 7, 0.52, 0.7)):
        c = np.clip((cloud(cols, rows, sx, sy, seed) - cut) * 7, 0, 1) * np.linspace(1, 0.35, rows)[:, None]
        sky = sky + (hexrgb(tone) - sky) * (c * amount)[..., None]
        under = np.clip(np.roll(c, 5, 0) - c, 0, 1)[..., None]  # undersides catch the fire below
        sky = sky + (hexrgb('#FFB45A') - sky) * under * 0.7
    panel(sky, 0, 70, 780, 530, 14.0)

    # the great volcano, a calm dark shape behind the geode
    cone = surface('cone', ['#4A3733', '#574039', '#664A40'], 0.5, 0.8, 0.0, haze=('#7A3E26', 0.32), stretch=(1.6, 1, 0.5))

    def slope(px):
        d = abs(px - 452)
        if d < 40:
            return 196 + 9 * math.cos(d / 40 * PI) - 9
        return 196 + (d - 40) * (0.86 if px > 452 else 0.62) + 10 * noise.noise(Vector((px / 40, 1, 0)))

    ridge(cone, slope, 11.5, base=560, run=2.2, seed=4, amp=0.16, scale=90)
    far_lava = molten('farlava', 1.4, (2, 1, 0.5), 0.9, ('#B8380C', '#F0641A', '#FFA040'))
    fall(far_lava, 444, [(186, .05, 9.0), (206, .06, 9.0), (236, .045, 9.0, -9), (262, .05, 9.0, 4), (300, .012, 9.0, -6)], 0.05)
    fall(far_lava, 476, [(188, .035, 9.0), (212, .045, 9.0, 8), (240, .03, 9.0, 12), (262, .01, 9.0, 24)], 0.04)
    glow(452, 184, 110, '#FF8A2A', 0.6, 8.9, ry=56)
    hills = surface('hills', ['#3B2C2A', '#453430', '#533E38'], 0.6, 0.7, 0.05, haze=('#6A3822', 0.16))
    ridge(hills, lambda px: 418 - 44 * math.exp(-((px - 330) / 90) ** 2) - 50 * math.exp(-((px - 585) / 70) ** 2)
          + 14 * noise.noise(Vector((px / 30, 7, 0))), 9.2, base=570, run=1.6, seed=9, amp=0.2, scale=90)

    # landmark: lava pouring from a stone gate into a basin, then on into the river
    ob, led, lava, flow = k['obsidian'], k['ledge'], k['lava'], k['flow']
    lump(ob, at(170, 352, 7.6), (1.2, 0.7, 1.32), 11, 0.1, 3.6, cuts=9)
    lump(ob, at(62, 372, 7.0), (0.62, 0.6, 1.5), 12, 0.12, 3.6, cuts=9)
    lump(ob, at(278, 408, 7.0), (0.52, 0.6, 1.06), 13, 0.12, 3.6, cuts=9)
    lump(led, at(20, 470, 6.4), (0.66, 0.6, 0.98), 14, 0.12, 3.6, cuts=7)
    lump(ob, at(172, 498, 6.5), (1.02, 0.62, 0.86), 15, 0.1, 3.4, cuts=8)
    fall(flow, 172, [(244, .25, 6.7), (256, .28, 6.6), (310, .29, 6.55), (388, .38, 6.4)], 0.2)
    gate = k['carved']
    for side in (-1, 1):
        for i, (py, w, h) in enumerate(((352, .235, .21), (311, .205, .19), (272, .19, .19))):
            lump(gate, at(172 + side * (55 + 2 * (i == 0)), py, 6.7), (w, 0.3, h), 30 + i + 5 * (side + 1), 0.05, 6.0, cuts=2, sub=4)
    lump(gate, at(172, 234, 6.7), (0.86, 0.36, 0.17), 46, 0.04, 6.0, cuts=2)
    lump(gate, at(172, 206, 6.75), (0.6, 0.32, 0.13), 47, 0.04, 6.0, cuts=2)
    o = lathe(k['ember'], [(0.11, 0), (0.09, 0.03), (0.0, 0.04)], at(172, 232, 6.33), axis='Y', seg=4)  # the keystone gem
    for poly in o.data.polygons:
        poly.use_smooth = False
    gem_cluster(k['ember'], 172, 198, 0.36, 5, 3, 0.6, y=6.5)
    n = 40
    bm = bmesh.new()
    pool = [bm.verts.new(at(172 + math.cos(i / n * TAU) * 88, 392 + math.sin(i / n * TAU) * 20,
                            6.05 - math.sin(i / n * TAU) * 0.6)) for i in range(n)]
    bm.faces.new(pool[::-1])
    pl.obj('pool', bm, lava)
    for i in range(15):
        a = (i + 0.5) / 15 * TAU
        front_gap = abs(a - PI / 2) < 0.3
        if front_gap:
            continue
        lump(gate if i % 3 else led, at(172 + math.cos(a) * 95, 396 + math.sin(a) * 24, 6.05 - math.sin(a) * 0.7),
             (0.2, 0.17, 0.12 + 0.03 * (i % 3)), 50 + i, 0.12, 2.8, cuts=4, sub=4)
    fall(flow, 176, [(404, .2, 5.42), (416, .2, 5.3), (500, .2, 5.5), (572, .27, 5.5), (604, .42, 5.3), (632, .5, 5.2)], 0.14, 2.0, 3.0)
    glow(176, 588, 90, '#FFB04A', 0.5, 4.6, ry=44)
    glow(172, 310, 130, '#FF7A1E', 0.26, 5.0)
    glow(172, 392, 120, '#FFA23A', 0.22, 5.0, ry=50)
    lamp(at(172, 320, 5.2), '#FF7A20', 70, 0.4)
    lamp(at(172, 372, 4.9), '#FF9A3A', 40, 0.4)

    # right: stepped ledges with one thin, quiet fall
    lump(led, at(752, 420, 7.4), (0.92, 0.7, 1.5), 21, 0.11, 3.6, cuts=9)
    lump(ob, at(672, 478, 7.0), (0.86, 0.6, 0.95), 22, 0.11, 3.6, cuts=9)
    lump(led, at(588, 528, 6.6), (0.5, 0.5, 0.5), 23, 0.12, 3.2, cuts=7)
    lump(ob, at(776, 520, 6.3), (0.5, 0.5, 0.9), 24, 0.11, 3.4, cuts=8)
    fall(molten('thin', 2.4, (1.7, 1, 0.42), 0.88, ('#B8300A', '#EE5C14', '#FF9A34')), 706,
         [(384, .07, 6.42), (392, .1, 6.3), (470, .1, 6.25), (556, .13, 6.2), (582, .24, 6.05), (606, .3, 6.0)], 0.07, 1.5, 7.0)
    glow(706, 480, 80, '#FF6A1E', 0.22, 5.4, ry=110)
    gem_cluster(k['shard'], 628, 556, 0.95, 4, 4, 0.5)

    # cracked black ground, the river keeps to the edges
    floor = surface('floor', ['#2B2626', '#3A3331', '#4C433F'], 0.7, 0.5, 0.12, coat=0.3, detail=2.0)
    river = [(176, 590, 36), (128, 616, 36), (92, 660, 40), (140, 712, 46), (100, 800, 56), (90, 900, 70)]
    brook = [(706, 572, 18), (712, 600, 20), (690, 646, 24), (720, 716, 30), (690, 800, 40), (700, 900, 50)]
    sheet(molten('river', 1.3, (1, 0.8, 1), 1.0), 0.06)

    def crust(px, py):
        d = min(path_gap(px, py, river), path_gap(px, py, brook)) + 9 * noise.noise(Vector((px / 28, py / 16, 3)))
        return -0.3 + 0.36 * smooth(-10, 8, d) + 0.1 * math.exp(-((d - 20) / 16) ** 2) + 0.12 * smooth(
            0.05, 0.3, noise.noise(Vector((px / 62, py / 26, 8)))) * smooth(20, 60, d)

    land(floor, crust, 6.0)
    for i, (px, py, s) in enumerate(((246, 560, .26), (40, 570, .34), (212, 640, .2), (620, 610, .22), (764, 610, .36))):
        lump(ob, on(px, py, 0.06), (s, s * 0.8, s * 0.7), 160 + i, 0.18, 2.6, cuts=7, sub=4)
    lamp(on(110, 640, 0.7), '#FF7A22', 26, 0.5)
    lamp(on(710, 640, 0.6), '#FF7A22', 12, 0.4)
    veil(400, 420, 240, 230, '#2A1A17', 0.3, 8.0)

    with pl.front():
        pl.rock(ob, on(16, 764, 0.25), 0.74, 201, (0.95, 0.8, 1.2), 0.12, 9, 5)
        pl.rock(led, on(56, 806, 0.12), 0.38, 206, (1.1, 0.9, 0.9), 0.14)
        gem_cluster(k['ember'], 88, 798, 0.95, 7, 4, 0.45)
        pl.rock(ob, on(120, 820, 0.06), 0.2, 203, (1.1, 0.9, 0.8), 0.14)
        pl.rock(ob, on(770, 768, 0.2), 0.66, 211, (0.95, 0.8, 1.1), 0.12, 9, 5)
        pl.rock(led, on(720, 806, 0.1), 0.36, 214, (1.15, 0.9, 0.9), 0.14)
        gem_cluster(k['shard'], 738, 790, 1.15, 9, 4, 0.42)
        gem_cluster(k['ember'], 682, 808, 0.55, 3, 3, 0.45)
        lamp(on(100, 838, 0.8), '#FF8A2A', 7, 0.3)
        lamp(on(690, 830, 0.7), '#FF8A2A', 5, 0.3)


# ------------------------------------------------------------------ 7 Royal Vault

def vault_kit():
    return dict(
        stone=surface('stone', ['#1F6A6C', '#2F8A86', '#58B3A6'], 0.9, 0.26, 0.15, coat=0.7),
        dark=surface('darkstone', ['#123F45', '#1A535A', '#256A6E'], 0.8, 0.38, 0.15, coat=0.4),
        gold=rig.gold('gold', '#FFC73A', 0.2),
        brass=rig.gold('brass', '#D9912E', 0.28),
        bright=surface('bright', ['#F0A41E', '#FFC93C', '#FFE98A'], 3.0, 0.16, 0.0, metal=0.85, coat=0.6, glow=0.1),
        crimson=surface('crimson', ['#9E1230', '#C81E3E', '#E5405A'], 1.2, 0.5, 0.12, coat=0.25),
        enamel=surface('enamel', ['#0E4A52', '#176670', '#238890'], 1.2, 0.12, 0.0, coat=1.0),
        ruby=surface('ruby', ['#D80F36', '#F02A4C'], 2, 0.05, 0.0, coat=1.0, metal=0.3, glow=0.12),
        emerald=surface('emerald', ['#0B9A50', '#1FC072'], 2, 0.05, 0.0, coat=1.0, metal=0.3, glow=0.12),
        sapphire=surface('sapphire', ['#1668D8', '#2F92F2'], 2, 0.05, 0.0, coat=1.0, metal=0.3, glow=0.12),
        wood=surface('chest', ['#7A3C1C', '#A45A2A'], 2.5, 0.4, 0.2, coat=0.6),
    )


def arch(material, trim, px, half, spring, top, y, thick):
    """The wall over a bay: a round opening of half width `half` (pixels) whose curve starts at row `spring`."""
    n = 28
    bm = bmesh.new()
    ring = []
    for i in range(n + 1):
        a = PI * i / n
        x, r = px - math.cos(a) * half, spring - math.sin(a) * half
        row = []
        for ppx, ppy, yy in ((x, top, y), (x, r, y), (x, r, y + thick)):
            row.append(bm.verts.new(at(ppx, ppy, yy)))
        ring.append(row)
    for a, b in zip(ring, ring[1:]):
        bm.faces.new((a[0], a[1], b[1], b[0]))
        bm.faces.new((a[1], a[2], b[2], b[1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    pl.obj('arch', bm, material)
    c = at(px, spring, y - 0.03)
    pl.torus(trim, c, half / 100 + 0.02, 0.045, upright=True, seg=48, arc=PI)
    pl.torus(material, c, half / 100 + 0.14, 0.06, upright=True, seg=48, arc=PI)


def coin_mesh(material):
    o = lathe(material, [(0.0, 0.012), (0.066, 0.012), (0.07, 0.02), (0.092, 0.02), (0.096, 0.012), (0.096, -0.012),
                         (0.092, -0.02), (0.0, -0.02)], (0, 0, 0), seg=18)
    me = o.data
    bpy.data.objects.remove(o)
    return me


def heap(kit, coins, pos, half, n, seed, big=1.0):
    """A pile of coins: a gold mound with loose coins shingled over its near side."""
    rnd = random.Random(seed)
    # a little smaller than the shell of coins, or its bare rim shows as a gold tray
    lump(kit['bright'], pos, (half[0] * 0.9, half[1] * 0.9, half[2] * 0.96), seed, 0.12, 1.7, foot=0.05)
    off = Vector((seed * 1.7, seed * 0.9, seed * 2.3))
    for i in range(n):
        a, e = rnd.uniform(-PI, 0.0), math.asin(rnd.uniform(0.0, 1.0))
        d = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)))
        r = (abs(d.x) ** 1.7 + abs(d.y) ** 1.7 + abs(d.z) ** 1.7) ** (-1 / 1.7)
        q = d * r * (1 + 0.12 * noise.fractal(d * 1.4 + off, 0.9, 2.0, 3))
        p = Vector((q.x * half[0], q.y * half[1], q.z * half[2])) + Vector(pos)
        nrm = Vector((d.x / half[0], d.y / half[1], d.z / half[2])).normalized()
        nrm = (nrm + Vector((rnd.gauss(0, 0.3), rnd.gauss(0, 0.3), 0.35 + rnd.gauss(0, 0.2)))).normalized()
        o = bpy.data.objects.new('coin', coins[i % len(coins)])
        o.matrix_world = (Matrix.Translation(p + nrm * 0.02) @ nrm.to_track_quat('Z', 'Y').to_matrix().to_4x4()
                          @ Matrix.Scale(big * rnd.uniform(0.9, 1.15), 4))
        pl.link(o)
    foot = pos[2]
    for i in range(n // 7):  # a few that rolled away
        a = rnd.uniform(-PI, 0)
        o = bpy.data.objects.new('coin', coins[0])
        o.matrix_world = (Matrix.Translation((pos[0] + math.cos(a) * half[0] * rnd.uniform(1.0, 1.2),
                                              pos[1] + math.sin(a) * half[1] * 1.1, foot))
                          @ Matrix.Rotation(rnd.uniform(-0.2, 0.5), 4, 'X') @ Matrix.Scale(big, 4))
        pl.link(o)


def jewel(material, pos, r, seed=0):
    """A round brilliant, table up and tipped toward the viewer."""
    turn = Matrix.Rotation(0.9 + 0.2 * math.sin(seed), 4, 'X') @ Matrix.Rotation(seed * 1.3, 4, 'Z')
    o = lathe(material, [(0, -0.75 * r), (r, -0.02 * r), (r, 0.1 * r), (r * 0.6, 0.5 * r), (0, 0.5 * r)], pos, seg=8, turn=turn)
    for poly in o.data.polygons:
        poly.use_smooth = False


def banner(kit, px, top, bottom, half, y):
    """A crimson pennant with a gold hem and a gold diamond, hung on a rod."""
    for mat_, grow, off in ((kit['gold'], 4.0, 0.0), (kit['crimson'], 0.0, -0.03)):
        nu, nv = 13, 26
        pts = []
        for j in range(nv):
            t = j / (nv - 1)
            line = []
            for i in range(nu):
                u = i / (nu - 1) * 2 - 1
                w = half + grow
                low = bottom + grow * 1.6 - 34 * (1 - abs(u))  # swallow tail
                line.append(at(px + u * w, top + (low - top) * t, y + off - 0.05 * math.cos(u * 2.4 + 0.6) - 0.03 * math.sin(t * 7)))
            pts.append(line)
        grid_mesh('banner', mat_, pts, nu, nv)
    a, b = at(px - half - 12, top, y - 0.06), at(px + half + 12, top, y - 0.06)
    pl.rod(kit['gold'], a, b, 0.035)
    for p in (a, b):
        pl.ball(kit['gold'], p, 0.06)
    c = at(px, (top + bottom) / 2 - 18, y - 0.13)
    o = lathe(kit['gold'], [(0.15, 0), (0.13, 0.03), (0.0, 0.05)], c, axis='Y', seg=4)
    for poly in o.data.polygons:
        poly.use_smooth = False


def treasure_chest(kit, pos, s, turn):
    m = Matrix.Translation(Vector(pos)) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Scale(s, 4)
    before = set(bpy.data.objects)
    box(kit['wood'], (0, 0, 0.22), (0.46, 0.3, 0.22), 0.03)
    for x in (-0.4, 0.0, 0.4):
        box(kit['gold'], (x, 0, 0.22), (0.05, 0.32, 0.235), 0.012)
    box(kit['gold'], (0, 0, 0.42), (0.49, 0.33, 0.035), 0.012)
    box(kit['gold'], (0, -0.33, 0.32), (0.09, 0.03, 0.1), 0.02)
    lid = Matrix.Translation((0, 0.28, 0.46)) @ Matrix.Rotation(-1.05, 4, 'X')
    n = 14
    for x0, x1, r, mt in ((-0.46, 0.46, 0.3, kit['wood']), (-0.46, -0.35, 0.325, kit['gold']),
                          (-0.055, 0.055, 0.325, kit['gold']), (0.35, 0.46, 0.325, kit['gold'])):
        bm = bmesh.new()
        ends = []
        for x in (x0, x1):
            ends.append([bm.verts.new(lid @ Vector((x, -0.3 + math.cos(PI * i / n) * r, math.sin(PI * i / n) * r * 0.8)))
                         for i in range(n + 1)])
        for i in range(n):
            bm.faces.new((ends[0][i], ends[0][i + 1], ends[1][i + 1], ends[1][i]))
        for e in ends:
            bm.faces.new(e)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        pl.obj('lid', bm, mt, bevel=0.012)
    for i, (x, y, z, g) in enumerate(((-0.2, -0.12, 0.52, 'emerald'), (0.18, -0.14, 0.52, 'ruby'), (0.0, 0.05, 0.58, 'sapphire'))):
        jewel(kit[g], (x, y, z), 0.13, i)
    for o in set(bpy.data.objects) - before:
        o.matrix_world = m @ o.matrix_world


def vault_door(kit, px, py, y):
    """Brass and gold, a spoked wheel, standing a hand's width open on a room full of light."""
    gold, brass, dark = kit['gold'], kit['brass'], kit['enamel']
    c = at(px, py, y)
    lathe(brass, [(0.73, -0.1), (0.73, 0.16), (0.77, 0.21), (0.89, 0.21), (0.93, 0.15), (0.93, -0.1)], c, axis='Y', caps=False)
    pl.torus(gold, c + Vector((0, -0.21, 0)), 0.83, 0.035, upright=True, seg=64)
    for i in range(16):
        a = (i + 0.5) / 16 * TAU
        pl.ball(gold, c + Vector((math.cos(a) * 0.83, -0.23, math.sin(a) * 0.83)), 0.045, sub=2)
    cols = 120
    gx, gy = np.meshgrid(np.linspace(-1, 1, cols), np.linspace(-1, 1, cols))
    near = np.clip(1 - np.hypot(gx, gy * 0.9), 0, 1)[..., None] ** 0.6
    room = hexrgb('#F58A1E') + (hexrgb('#FFF2B4') - hexrgb('#F58A1E')) * near
    disc = _round_window(room, px, py, 75, y + 0.12)
    disc.visible_diffuse = False
    # the leaf of the door, built flat then swung on its left hinge
    before = set(bpy.data.objects)
    o0 = (0, 0, 0)
    lathe(brass, [(0.68, -0.04), (0.71, 0.0), (0.71, 0.13), (0.67, 0.18), (0.53, 0.18), (0.51, 0.13), (0.51, 0.0)], o0, axis='Y')
    lathe(dark, [(0.52, 0.0), (0.52, 0.12), (0.3, 0.15), (0.0, 0.15)], o0, axis='Y')
    pl.torus(gold, (0, -0.15, 0), 0.5, 0.032, upright=True, seg=64)
    pl.torus(gold, (0, -0.16, 0), 0.4, 0.018, upright=True, seg=64)
    for i in range(12):
        a = (i + 0.5) / 12 * TAU
        pl.ball(gold, (math.cos(a) * 0.605, -0.185, math.sin(a) * 0.605), 0.042, sub=2)
    lathe(gold, [(0.15, 0.1), (0.15, 0.26), (0.11, 0.34), (0.0, 0.36)], o0, axis='Y', seg=32)
    pl.torus(gold, (0, -0.33, 0), 0.27, 0.036, upright=True, seg=48)
    for i in range(6):
        a = i / 6 * TAU + 0.26
        tip = (math.cos(a) * 0.4, -0.33, math.sin(a) * 0.4)
        pl.rod(gold, (0, -0.3, 0), tip, 0.028)
        pl.ball(gold, tip, 0.052, sub=3)
    jewel(kit['ruby'], (0, -0.38, 0), 0.085, 0)
    for a in (-0.5, 0.0, 0.5):  # the bolts that held it shut
        pl.rod(gold, (math.cos(a) * 0.6, -0.06, math.sin(a) * 0.6), (math.cos(a) * 0.83, -0.06, math.sin(a) * 0.83), 0.05, seg=20)
    swing = (Matrix.Translation(c + Vector((-0.72, -0.2, 0))) @ Matrix.Rotation(-0.56, 4, 'Z')
             @ Matrix.Translation((0.72, 0, 0)))
    for o in set(bpy.data.objects) - before:
        o.matrix_world = swing @ o.matrix_world
    for z in (-0.3, 0.3):
        pl.cyl(gold, c + Vector((-0.8, -0.3, z - 0.11)), 0.075, 0.075, 0.22, 20)
    lamp(c + Vector((0.62, -0.3, 0)), '#FFC25A', 26, 0.2)
    glow(px + 62, py, 74, '#FFC25A', 0.62, y - 1.4, ry=120)


def _round_window(img, px, py, r, y):
    """A painted panel cut to a circle."""
    o = panel(img, px - r, py - r, px + r, py + r, y)
    me = bpy.data.meshes.new('round')
    n = 48
    pts = [at(px + math.cos(i / n * TAU) * r, py - math.sin(i / n * TAU) * r, y) for i in range(n)]
    me.from_pydata(pts, [], [tuple(range(n))])
    uv = me.uv_layers.new(name='uv')
    for i in range(n):
        uv.data[i].uv = (0.5 + math.cos(i / n * TAU) * 0.5, 0.5 + math.sin(i / n * TAU) * 0.5)
    me.materials.append(o.data.materials[0])
    o.data = me
    return o


def vault():
    pl.reset(ambient=0.5, key=2.1)
    side_lights('#FFD08A', 0.7)
    air('#6E4A22', '#D89A48', '#FFE0A0', '#8FD0C4', '#FFF2D0', '#FFFFFF')
    k = vault_kit()
    pl.awning('#C4213F', '#F4B63A', '#E0A63A')
    pl.sky('#0E3238', '#123F45', '#1A535A')
    posts, half = (50, 294, 520, 745), 27
    bays = ((172, 95), (407, 86), (632.5, 85.5))
    # back wall of big worn blocks
    rnd = random.Random(2)
    for r in range(8):
        for i in range(-1, 8):
            w = 116
            px = i * w + (w / 2 if r % 2 else 0) + 20
            box(k['dark'], at(px, 120 + r * 62, 8.5 + rnd.uniform(0, 0.05)), (w / 200 - 0.008, 0.2, 0.3), 0.035)
    # arcade
    y = 7.4
    for px, h in bays:
        arch(k['stone'], k['gold'], px, h, 236, 60, y, 0.9)
    arch(k['stone'], k['gold'], 835, 63, 236, 60, y, 0.9)
    for px in posts:
        foot, head = at(px, 536, y), at(px, 236, y)
        mid = (foot + head) / 2
        box(k['stone'], mid, (0.25, 0.25, (head.z - foot.z) / 2), 0.05, seg=3)
        box(k['stone'], at(px, 150, y + 0.05), (0.3, 0.2, 1.0), 0.02)
        for row, w, h, m in ((528, 0.36, 0.1, 'stone'), (508, 0.31, 0.07, 'gold'), (252, 0.3, 0.045, 'gold'),
                             (236, 0.36, 0.09, 'stone'), (222, 0.33, 0.05, 'gold')):
            box(k[m], at(px, row, y), (w, w, h), 0.03)
    # quiet bay: one large plain panel with a soft moulding
    box(k['dark'], at(407, 392, 8.3), (0.72, 0.1, 1.05), 0.08, seg=3)
    box(k['dark'], at(407, 392, 8.2), (0.56, 0.1, 0.88), 0.1, seg=3)
    veil(407, 420, 190, 260, '#0A2A30', 0.45, 7.0)

    # the door on its stair, with the carpet coming down
    vault_door(k, 172, 300, 7.5)
    for i, (row, w, yy) in enumerate(((404, 0.86, 7.0), (440, 0.98, 6.75), (476, 1.1, 6.5))):
        top_z, low_z = at(172, row, yy - 0.3).z, at(172, 590, yy).z
        box(k['stone'], (-2.18, yy, (top_z + low_z) / 2), (w, 0.34, (top_z - low_z) / 2), 0.04, seg=3)
        box(k['gold'], (-2.18, yy - 0.335, top_z - 0.045), (w + 0.01, 0.02, 0.028), 0.01)
        box(k['crimson'], (-2.18, yy - 0.01, (top_z + low_z) / 2 + 0.018), (0.36, 0.345, (top_z - low_z) / 2), 0.03, seg=3)
    for wide, m, lift in ((44, 'gold', 0.012), (38, 'crimson', 0.03)):
        pts = [[on(172 + (u - 0.5) * 2 * wide * (1 + (row - 540) / 1500) - (row - 540) * 0.05, row, lift)
                for u in (0, 0.25, 0.5, 0.75, 1)] for row in range(540, 900, 18)]
        grid_mesh('carpet', k[m], pts, 5, len(pts))

    # polished floor, big calm tiles
    m = surface('tiles', ['#1B5257', '#236468', '#2F777A'], 0.6, 0.14, 0.03, coat=0.9)
    nt = m.node_tree
    p = nt.nodes['Principled BSDF']
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    flat = nt.nodes.new('ShaderNodeVectorMath')
    flat.operation = 'MULTIPLY'
    flat.inputs[1].default_value = (1.0, 0.62, 0.0)
    spin = nt.nodes.new('ShaderNodeMapping')
    spin.inputs['Rotation'].default_value = (0, 0, PI / 4)
    chk = nt.nodes.new('ShaderNodeTexChecker')
    chk.inputs['Scale'].default_value = 1.35
    nt.links.new(geo.outputs['Position'], flat.inputs[0])
    nt.links.new(flat.outputs[0], spin.inputs[0])
    nt.links.new(spin.outputs[0], chk.inputs['Vector'])
    nt.links.new(_mix(nt, chk.outputs['Fac'], '#1D5358', '#327678'), p.inputs['Base Color'])
    land(m, lambda px, py: 0.0, rolling=0.0, nu=8, nv=8)

    # riches: the big pile on the right, small ones at the edges
    coins = [coin_mesh(k['bright']), coin_mesh(k['gold'])]
    heap(k, coins, on(640, 556), (1.02, 0.75, 1.28), 330, 5)
    treasure_chest(k, at(668, 440, 5.75), 0.82, -0.28)
    heap(k, coins, on(752, 590), (0.62, 0.5, 0.62), 120, 9)
    heap(k, coins, on(12, 590), (0.62, 0.5, 0.7), 120, 12)
    for i, (px, py, yy, r, g) in enumerate(((590, 506, 4.95, .15, 'emerald'), (726, 548, 4.6, .16, 'ruby'), (640, 545, 4.7, .13, 'sapphire'),
                                            (44, 560, 4.5, .15, 'sapphire'), (12, 538, 4.7, .13, 'ruby'))):
        jewel(k[g], at(px, py, yy), r, i)
    banner(k, 50, 268, 452, 21, y - 0.3)
    banner(k, 745, 268, 440, 21, y - 0.3)
    pl.shaft('#FFD9A0', 60, 210, slant=240, y=5.0, strength=0.2)
    lamp(at(110, 200, 5.0), '#FFC987', 60, 0.6)
    lamp(at(640, 330, 4.6), '#FFC070', 34, 0.6)

    with pl.front():
        coins = [coin_mesh(k['bright']), coin_mesh(k['gold'])]
        heap(k, coins, on(14, 806), (0.95, 0.7, 1.12), 230, 21, 1.15)
        lathe(k['gold'], [(0.2, 0), (0.2, 0.03), (0.05, 0.1), (0.045, 0.24), (0.16, 0.34), (0.22, 0.5), (0.22, 0.66),
                          (0.19, 0.66), (0.17, 0.48), (0.0, 0.4)], on(112, 818, 0.02), seg=36)
        jewel(k['ruby'], on(112, 818, 0.56) + Vector((0, -0.22, 0)), 0.08, 0)
        jewel(k['emerald'], on(34, 806, 0.6) + Vector((0, -0.62, 0)), 0.18, 1)
        jewel(k['sapphire'], on(76, 832, 0.1), 0.13, 2)
        heap(k, coins, on(768, 806), (0.95, 0.7, 0.72), 200, 23, 1.15)
        crown(k, on(736, 806, 0.6) + Vector((0, -0.1, 0)), 0.37)
        jewel(k['ruby'], on(668, 828, 0.1), 0.15, 3)


def crown(kit, pos, r):
    """Five points, a jewel on each, tipped back on its coins."""
    n = 60
    turn = Matrix.Translation(Vector(pos)) @ Matrix.Rotation(-0.16, 4, 'Y') @ Matrix.Rotation(-0.06, 4, 'X')
    bm = bmesh.new()
    rows = []
    for rr, z in ((r, 0.0), (r * 1.03, 0.1), (r * 1.12, None), (r * 1.02, None), (r * 0.94, 0.1), (r * 0.92, 0.0)):
        line = []
        for i in range(n):
            a = i / n * TAU
            t = abs(((i / n * 5) % 1) - 0.5) * 2
            zz = z if z is not None else r * (0.62 + 0.66 * t ** 1.3)
            line.append(bm.verts.new((math.sin(a) * rr, -math.cos(a) * rr, zz)))
        rows.append(line)
    for a, b in zip(rows, rows[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bmesh.ops.transform(bm, matrix=turn, verts=bm.verts[:])
    pl.obj('crown', bm, kit['gold'])
    for i in range(5):
        a = i / 5 * TAU
        pl.ball(kit['bright'], turn @ Vector((math.sin(a) * r * 1.12, -math.cos(a) * r * 1.12, r * 1.34)), r * 0.13)
        if math.cos(a) > 0:
            jewel(kit['ruby' if i == 0 else 'emerald'], turn @ Vector((math.sin(a) * r * 1.03, -math.cos(a) * r * 1.05, r * 0.3)),
                  r * 0.17, 0)


# ------------------------------------------------------------------ 8 Meteor Crater

def veined(name, colors, vein, cells=1.5, width=0.05, strength=1.4, **kw):
    """Rock with light in its cracks."""
    m = surface(name, colors, **kw)
    nt = m.node_tree
    p = nt.nodes['Principled BSDF']
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    nz = nt.nodes.new('ShaderNodeTexNoise')
    nz.inputs['Scale'].default_value = 1.6
    warp = nt.nodes.new('ShaderNodeVectorMath')
    warp.operation = 'MULTIPLY_ADD'
    warp.inputs[1].default_value = (0.5, 0.5, 0.5)
    vor = nt.nodes.new('ShaderNodeTexVoronoi')
    vor.feature = 'DISTANCE_TO_EDGE'
    vor.inputs['Scale'].default_value = cells
    rng = nt.nodes.new('ShaderNodeMapRange')
    rng.interpolation_type = 'SMOOTHSTEP'
    rng.inputs['From Min'].default_value, rng.inputs['From Max'].default_value = width, width * 0.3
    rng.inputs['To Max'].default_value = strength
    nt.links.new(geo.outputs['Position'], nz.inputs['Vector'])
    nt.links.new(nz.outputs['Color'], warp.inputs[0])
    nt.links.new(geo.outputs['Position'], warp.inputs[2])
    nt.links.new(warp.outputs[0], vor.inputs['Vector'])
    nt.links.new(vor.outputs['Distance'], rng.inputs['Value'])
    p.inputs['Emission Color'].default_value = rig.linear(vein)
    nt.links.new(rng.outputs['Result'], p.inputs['Emission Strength'])
    return m


def crater_kit():
    return dict(
        dust=surface('dust', ['#3A5C9A', '#4468A8', '#5078B6'], 0.6, 0.7, 0.08, coat=0.0, detail=1.5),
        rock=surface('mrock', ['#28407C', '#335294', '#4469AE'], 0.8, 0.34, 0.05, coat=0.5, edge='#7FD6F0', edge_amount=0.3, detail=1.5),
        cyan=surface('cyan', ['#0FA2D8', '#3AD6F5', '#A6F8FF'], 1.5, 0.07, 0.0, coat=1.0, edge='#EAFEFF', edge_amount=0.6,
                     glow=0.42),
        star=surface('stargold', ['#FFAA18', '#FFCB38', '#FFE276'], 1.6, 0.14, 0.0, coat=1.0, edge='#FFF9D8',
                     edge_amount=0.5, glow=0.3),
    )


def night_sky():
    cols, rows = 780, 470
    sky = paint(cols, rows, [(0, '#0B1440'), (0.4, '#14286C'), (0.72, '#1F539A'), (1, '#4FB4CC')])
    gx, gy = np.meshgrid(np.arange(cols), np.arange(rows) + 70)
    # a river of star dust from the upper left, teal and never violet
    lane = np.exp(-(((gy - 250) - (gx - 300) * 0.42) / 74.0) ** 2)
    dust = np.clip((cloud(cols, rows, 7, 5, 11) - 0.34) * 2.2, 0, 1) * lane
    sky = sky + (hexrgb('#4C9BD8') - sky) * (dust * 0.5)[..., None]
    heart = np.clip((cloud(cols, rows, 10, 7, 21) - 0.5) * 3.2, 0, 1) * lane ** 2
    sky = sky + (hexrgb('#BDEBFF') - sky) * (heart * 0.4)[..., None]
    rnd = np.random.default_rng(12)
    for i in range(330):
        x, y = rnd.uniform(0, cols), rnd.uniform(108, 420) ** 1.0
        if 225 < x < 555 and y > 246:
            continue
        if math.hypot(x - 620, y - 215) < 92 and i % 6:
            continue
        big = i % 11 == 0
        r = rnd.uniform(1.9, 2.7) if big else rnd.uniform(0.7, 1.4)
        tone = hexrgb(('#FFFFFF', '#CFF6FF', '#FFE7A8')[i % 3])
        x0, x1, y0, y1 = int(max(0, x - 14)), int(min(cols, x + 14)), int(max(0, y - 84)), int(min(rows, y - 56))
        if y1 <= y0:
            continue
        dx, dy = gx[y0:y1, x0:x1] - x, gy[y0:y1, x0:x1] - y
        a = np.exp(-(dx * dx + dy * dy) / (r * r)) * rnd.uniform(0.55, 1.0)
        if big:  # four soft points
            a = np.maximum(a, np.exp(-np.abs(dx) / 3.4 - np.abs(dy) * 1.5) * 0.9)
            a = np.maximum(a, np.exp(-np.abs(dy) / 3.4 - np.abs(dx) * 1.5) * 0.9)
        sky[y0:y1, x0:x1] += (tone - sky[y0:y1, x0:x1]) * np.clip(a, 0, 1)[..., None]
    return sky


def broken_shell(material, inner, pos, r, look, cone, seed, thick=0.13):
    """A hollow boulder with a jagged hole facing `look`."""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=5, radius=1.0)
    look = Vector(look).normalized()
    rnd = random.Random(seed)
    planes = [(Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-0.6, 1))).normalized(), rnd.uniform(0.8, 0.93))
              for _ in range(12)]
    off = Vector((seed, seed * 2.0, seed * 0.5))
    drop = [v for v in bm.verts if v.co.angle(look) < cone + 0.3 * noise.noise(v.co * 2.6 + off) + 0.1 * noise.noise(v.co * 7 + off)]
    bmesh.ops.delete(bm, geom=drop, context='VERTS')
    for _ in range(4):  # relax the torn border
        edge = [v for v in bm.verts if v.is_boundary]
        new = {v: sum((e.other_vert(v).co for e in v.link_edges if e.is_boundary), Vector()) /
               max(1, sum(e.is_boundary for e in v.link_edges)) for v in edge}
        for v, c in new.items():
            v.co = v.co.lerp(c, 0.5)
    for v in bm.verts:
        p = v.co * (1 + 0.14 * noise.fractal(v.co * 1.5 + off, 1.0, 2.0, 3))
        for n, lim in planes:
            over = p.dot(n) - lim
            if over > 0:
                p -= n * over * 0.88
        v.co = p * r + Vector(pos)
    o = pl.obj('shell', bm, material)
    o.data.materials.append(inner)
    mod = o.modifiers.new('thick', 'SOLIDIFY')
    mod.thickness, mod.offset, mod.material_offset, mod.material_offset_rim = thick, -1, 1, 0
    bv = o.modifiers.new('bv', 'BEVEL')
    bv.width, bv.segments, bv.limit_method = 0.02, 2, 'ANGLE'
    return o


def crater():
    pl.reset(ambient=0.44, key=2.7, key_color=(1.0, 0.9, 0.74))
    side_lights('#5FE0FF', 1.5)
    air('#1E3A78', '#3F86C8', '#8FDCF0', '#FFE6B0', '#5E8CD8', '#DCEBFF')
    k = crater_kit()
    pl.awning('#1F4FA4', '#35C6E4')
    pl.sky('#0B1440', '#1F4A94', '#4FB4CC')
    panel(night_sky(), 0, 70, 780, 540, 16.0)
    # a large pale moon, half sunk behind the rim, dim enough to stay behind the geode
    moon = surface('moon', ['#5E86C6', '#7FA8DC', '#A9CCEE'], 1.6, 0.8, 0.5, haze=('#3F78BE', 0.35))
    pl.ball(moon, at(436, 214, 13.5), 0.72, sub=5)
    glow(436, 214, 150, '#7FC4FF', 0.22, 12.4)
    for px, py, rx, ry, a in ((650, 340, 260, 130, 0.5), (40, 330, 220, 120, 0.4)):  # last light on the horizon
        glow(px, py, rx, '#46C8E6', a, 14.0, ry=ry)
    rim = surface('rim', ['#24376F', '#2E4684', '#3C5A9A'], 0.6, 0.8, 0.1, haze=('#2F6296', 0.42))
    ridge(rim, lambda px: 336 - 46 * math.exp(-((px - 250) / 90) ** 2) - 58 * math.exp(-((px - 610) / 80) ** 2)
          - 64 * math.exp(-((px - 20) / 70) ** 2) + 26 * noise.noise(Vector((px / 34, 2, 0))) + 9 * noise.noise(Vector((px / 11, 4, 0))),
          12.0, base=560, run=2.4, seed=3, amp=0.4, scale=64)
    near = surface('near', ['#1D2B5C', '#25366C', '#304682'], 0.6, 0.7, 0.1, haze=('#25508A', 0.18))
    ridge(near, lambda px: 430 - 30 * math.exp(-((px - 560) / 90) ** 2) - 60 * math.exp(-((px - 790) / 90) ** 2)
          + 20 * noise.noise(Vector((px / 40, 9, 0))) + 6 * noise.noise(Vector((px / 12, 3, 0))),
          9.6, base=580, run=1.8, seed=5, amp=0.25, scale=90)

    # the bank the star came down on
    bank = k['rock']
    hill = lump(k['dust'], at(150, 520, 7.4), (2.0, 0.9, 1.36), 31, 0.07, 2.2, scale=1.8)
    beam((166, 286), (34, 92), 70, 12, '#FFC250', 0.6, 8.6)
    beam((166, 286), (44, 92), 26, 3, '#C6FAFF', 0.6, 8.5)
    glow(172, 300, 170, '#FFC24A', 0.42, 7.8)
    shell = veined('shell', ['#1C2148', '#2B3468', '#455294'], '#49E6FF', 1.7, 0.045, 1.3, scale=1.4, rough=0.3, bump=0.35,
                   coat=0.7, edge='#8FE6FF', edge_amount=0.35)
    core = surface('core', ['#0E8FC4', '#22C0E8', '#8CF4FF'], 1.6, 0.2, 0.1, glow=0.6)
    c = at(172, 306, 6.6)
    broken_shell(shell, core, c, 0.86, (0.1, -1.0, 0.34), 0.92, 7)
    star_mesh(k['star'], at(172, 296, 6.0), 0.56, 0.24, spin=0.16, puff=0.07)
    for i, (a, d, h) in enumerate(((2.75, .58, .4), (3.4, .6, .5), (4.1, .62, .42), (5.2, .62, .46), (5.85, .6, .5), (0.25, .58, .38))):
        p = c + Vector((math.cos(a) * d * 0.62, -0.42, math.sin(a) * d * 0.62))
        pl.prism(k['cyan'], p, h, h * 0.24, (0.35, PI / 2 - a), bevel=0.014)
    for i, (px, py, s) in enumerate(((84, 392, .2), (112, 404, .15), (236, 398, .22), (264, 412, .14), (172, 408, .17), (206, 412, .12))):
        lump(shell if i % 2 else bank, at(px, py, 5.95), (s, s * 0.8, s * 0.8), 60 + i, 0.16, 2.6, cuts=8, sub=4)
    pl.prism(k['cyan'], at(70, 416, 6.2), 0.42, 0.1, (0.1, -0.35))
    pl.prism(k['cyan'], at(276, 424, 6.2), 0.36, 0.09, (0.1, 0.4))
    glow(172, 298, 96, '#FFD070', 0.16, 5.0)
    lamp(at(172, 300, 5.0), '#FFC85A', 40, 0.35)
    lamp(at(120, 420, 5.2), '#46DCFF', 14, 0.4)

    # right: tall shards from an older fall, dimmer than the star
    calm = surface('calm', ['#1583B4', '#2FAED6', '#6FDCF0'], 1.4, 0.12, 0.0, coat=0.9, edge='#CDF8FF', edge_amount=0.5,
                   glow=0.22, haze=('#2A6CA8', 0.15))
    knoll = lump(k['dust'], at(706, 566, 6.3), (1.6, 0.55, 0.62), 41, 0.08, 2.2, scale=1.8)
    gem_cluster(calm, 700, 540, 1.74, 8, 4, 0.42, 0.2, y=6.5)
    for i, (px, py, r) in enumerate(((606, 548, .24), (640, 540, .13), (770, 530, .24), (586, 562, .12))):
        pl.rock(bank, touch(knoll, px, py), r, 70 + i, (1.1, 0.9, 0.85), 0.14)
    # the bank under the star: a few stones and splinters it threw up
    for i, (px, py, r) in enumerate(((24, 462, .24), (60, 482, .13), (226, 470, .2), (250, 488, .11), (142, 520, .16), (12, 520, .18))):
        pl.rock(bank, touch(hill, px, py), r, 80 + i, (1.1, 0.9, 0.85), 0.14)
    gem_cluster(k['cyan'], 98, 500, 0.5, 4, 3, 0.5, base=touch(hill, 98, 504, 0.05))
    glow(696, 440, 130, '#2FC8F0', 0.16, 5.6)

    # dusty ground with old dents
    pits = ((392, 566, 92), (250, 640, 60), (560, 636, 70), (90, 640, 54), (700, 690, 80), (400, 730, 110), (150, 780, 80))

    def dents(px, py):
        h = 0.0
        for cx, cy, r in pits:
            d = math.hypot(px - cx, (py - cy) * 2.3) / r
            if d < 1.8:
                h += (-0.2 * (1 - d * d) if d < 1 else 0.0) + 0.2 * math.exp(-((d - 1.05) / 0.16) ** 2)
        return h

    land(k['dust'], dents, 8.0, rolling=0.06)
    for i, (px, py, s) in enumerate(((226, 548, .2), (30, 566, .34), (570, 590, .16), (756, 600, .34), (320, 516, .13))):
        lump(bank, on(px, py, 0.04), (s, s * 0.8, s * 0.7), 160 + i, 0.18, 2.6, cuts=8, sub=4)
    gem_cluster(k['cyan'], 52, 590, 0.62, 3, 4, 0.55)
    gem_cluster(k['cyan'], 742, 622, 0.5, 6, 3, 0.55)
    lamp(on(60, 610, 0.5), '#3FDCFF', 8, 0.3)
    lamp(on(730, 640, 0.5), '#3FDCFF', 6, 0.3)
    veil(395, 450, 270, 220, '#242E43', 0.75, 8.6)
    veil(395, 560, 300, 200, '#2C3444', 0.55, 1.95)

    with pl.front():
        pl.rock(bank, on(20, 772, 0.2), 0.66, 201, (1, 0.8, 1.05), 0.14, 9, 5)
        gem_cluster(k['cyan'], 76, 796, 1.16, 7, 5, 0.42)
        pl.rock(bank, on(112, 822, 0.08), 0.24, 204, (1.1, 0.9, 0.8), 0.14)
        pl.rock(bank, on(766, 774, 0.2), 0.68, 211, (1, 0.8, 0.95), 0.14, 9, 5)
        pl.rock(bank, on(716, 812, 0.1), 0.34, 214, (1.1, 0.9, 0.8), 0.14)
        gem_cluster(k['cyan'], 742, 800, 0.95, 5, 4, 0.42)
        star_mesh(k['star'], on(690, 822, 0.32) + Vector((0, -0.4, 0)), 0.33, 0.16, spin=-0.25, puff=0.045)
        pl.rock(bank, on(660, 826, 0.05), 0.16, 212, (1.1, 0.9, 0.8), 0.14)
        lamp(on(60, 832, 0.8), '#46DCFF', 5, 0.3)
        lamp(on(694, 834, 0.6), '#FFC85A', 4, 0.3)


# ------------------------------------------------------------------ run

SCENES = {5: frozen, 6: magma, 7: vault, 8: crater}

if __name__ == '__main__':
    pl.run(SCENES)
