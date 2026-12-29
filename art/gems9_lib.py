"""Version 9: real gems. The materials, the light and the finish shared by art/crystals9.py (places 1 to 5) and the
later places. It takes the place of the painted `Gem` and `gem_obj` of art/crystals.py, so every shape written for that
script keeps working:

    import crystals as C, gems9_lib as G
    G.install(C)                         # C.Gem is now G.Glass, C.gem_obj cuts with round bevels and puts flaws inside
    pictures = G.render(C, row, model, stand, out)     # model(row, main, side, deep), stand(row)

How a stone gets its colour: Glass takes the wanted colour as what is left of white light after ONE crossing of the
stone, and works out the absorption from the thickness of each piece. Thin tips and bevels are bright, the heart is dark, by itself.
The far facets give a little light of their own (`glow`), brighter towards the tip: it stands for a lamp behind the stone and costs no noise.
"""
import colorsys
import math
import os
import random

import bpy
import bmesh
import numpy as np
from mathutils import Euler, Matrix, Vector
from PIL import Image, ImageChops, ImageFilter

import rig
import icons_lib as L

TAU = math.tau
rad = math.radians
linear = rig.linear


# ---------- small helper to write node trees ----------


class Tree:
    def __init__(self, name, world=False):
        self.owner = bpy.data.worlds.new(name) if world else bpy.data.materials.new(name)
        self.owner.use_nodes = True
        self.n, self.l = self.owner.node_tree.nodes, self.owner.node_tree.links
        self.n.clear()

    def new(self, kind, out=0, _set=None, **inputs):
        node = self.n.new('ShaderNode' + kind)
        for k, v in (_set or {}).items():
            setattr(node, k, v)
        for k, v in inputs.items():
            self.put(node.inputs[int(k[1:]) if k[0] == 'i' and k[1:].isdigit() else k.replace('_', ' ')], v)
        return node.outputs[out]

    def put(self, socket, v):
        if isinstance(v, bpy.types.NodeSocket):
            self.l.new(v, socket)
        elif isinstance(v, str):
            socket.default_value = linear(v)
        else:
            socket.default_value = v

    def math(self, op, a, b=0.0, c=0.0, clamp=False):
        return self.new('Math', _set=dict(operation=op, use_clamp=clamp), i0=a, i1=b, i2=c)

    def span(self, v, a, b, lo=0.0, hi=1.0, kind='SMOOTHSTEP'):
        return self.new('MapRange', _set=dict(interpolation_type=kind), Value=v, From_Min=a, From_Max=b, To_Min=lo, To_Max=hi)

    def ramp(self, v, *stops, kind='LINEAR'):
        node = self.n.new('ShaderNodeValToRGB')
        el = node.color_ramp.elements
        node.color_ramp.interpolation = kind
        el[0].position, el[0].color = stops[0][0], linear(stops[0][1])
        el[1].position, el[1].color = stops[-1][0], linear(stops[-1][1])
        for p, col in stops[1:-1]:
            el.new(p).color = linear(col)
        self.l.new(v, node.inputs[0])
        return node.outputs[0]

    def noise(self, at, scale, detail=3.0, rough=0.55, warp=0.0, out=0):
        return self.new('TexNoise', out, Vector=at, Scale=scale, Detail=detail, Roughness=rough, Distortion=warp)

    def cells(self, at, scale, feature='F1', out='Distance'):
        return self.new('TexVoronoi', out, _set=dict(feature=feature), Vector=at, Scale=scale)

    def coords(self, kind='Object', scale=(1, 1, 1), rot=(0, 0, 0), loc=(0, 0, 0)):
        node = self.n.new('ShaderNodeMapping')
        node.inputs['Scale'].default_value, node.inputs['Rotation'].default_value, node.inputs['Location'].default_value = scale, rot, loc
        self.l.new(self.new('TexCoord', kind), node.inputs[0])
        return node.outputs[0]

    def tint(self, fac, a, b, mode='MIX'):
        node = self.n.new('ShaderNodeMix')
        node.data_type, node.blend_type = 'RGBA', mode
        self.put(node.inputs[0], fac)
        self.put(node.inputs[6], a)
        self.put(node.inputs[7], b)
        return node.outputs[2]

    def bump(self, height, strength=0.3, distance=0.02, normal=None):
        kw = dict(Normal=normal) if normal else {}
        return self.new('Bump', Height=height, Strength=strength, Distance=distance, **kw)

    def mix(self, fac, a, b):
        return self.new('MixShader', i0=fac, i1=a, i2=b)

    def add(self, a, b):
        return self.new('AddShader', i0=a, i1=b)

    def out(self, surface=None, volume=None):
        node = self.n.new('ShaderNodeOutputMaterial')
        if surface:
            self.l.new(surface, node.inputs['Surface'])
        if volume:
            self.l.new(volume, node.inputs['Volume'])
        return self.owner

    def body(self, color, rough=0.5, metal=0.0, coat=0.0, normal=None, glow=None, glow_k=0.0, sheen=0.0, sub=0.0, ior=1.5, thin=0.0):
        kw = dict(Base_Color=color, Roughness=rough, Metallic=metal, Coat_Weight=coat, Coat_Roughness=0.08, IOR=ior)
        if normal:
            kw['Normal'] = normal
        if glow is not None:
            kw.update(Emission_Color=glow, Emission_Strength=glow_k)
        if thin:
            kw['Thin_Film_Thickness'] = thin
        if sub:
            kw.update(Subsurface_Weight=sub, Subsurface_Radius=(0.3, 0.3, 0.3), Subsurface_Scale=0.6)
        return self.new('BsdfPrincipled', **kw)


# ---------- glass ----------


def crossing(color):
    """The colour of white light after one crossing, as (absorption colour, density for a stone of thickness 1)."""
    c = [max(0.012, min(0.985, v)) for v in linear(color)[:3]]
    a = [-math.log(v) for v in c]
    k = max(a) * 1.02
    return [1 - v / k for v in a], k


class Glass:
    """One stone. `color` is seen through its thickness, `color2` in its lights and tips.
    milk = cloudiness that rises from the root (0..1); play = opal fire; frost = roughness of the skin; flaws = veils inside."""

    def __init__(self, name, color, color2='#FFFFFF', core=0.3, lift=0.0, clear=0.34, stops=None, stops2=None, ior=None, depth=None, glow=None,
                 milk=0.0, play=0.0, frost=0.0, lines=0.25, flaws=1.0, deep=None, ripple=0.16, **_older):
        h, s, v = _hsv(color)
        pale = s < 0.3 and v > 0.7
        self.name, self.color, self.color2, self.pale = name, color, color2, pale
        self.ior = ior or (1.5 if pale else 1.58)
        self.depth = depth or 1.0
        self.glow = (0.24 if pale else 0.42) if glow is None else glow
        self.glow *= 1 + lift * 2
        self.milk, self.play, self.frost, self.lines, self.flaws = milk, play, frost, lines, flaws
        self.ripple = ripple
        if pale:  # clear stones live on their shade: a cool, saturated depth between white lights
            hue = h if s > 0.07 else 0.58
            self.deep = deep or L.hexs(colorsys.hsv_to_rgb(hue + 0.02, 0.72, 0.55))
            self.through = L.hexs(colorsys.hsv_to_rgb(hue, min(0.62, s * 0.8 + 0.3), 0.86))
        else:
            self.deep, self.through = deep or _shade(color, 0.42, 0.12), color
        self.cache = {}

    def cut(self):
        """The same stone polished by a jeweller: true planes, stronger bending, few flaws."""
        if 'cut' not in self.__dict__:
            import copy
            g = copy.copy(self)
            g.cache, g.lines, g.ripple, g.flaws = {}, 0.0, 0.03, self.flaws * 0.5
            g.ior = max(self.ior, 1.72)
            g.name, g.cut = self.name + '-cut', lambda: g
            self.cut = lambda: g
        return self.cut()

    @property
    def mat(self):
        return self.at(0.5)

    def at(self, thick):
        """The material for a piece of this thickness (in steps, so that pieces share materials)."""
        step = round(math.log2(max(0.02, thick)) * 2) / 2
        if step not in self.cache:
            self.cache[step] = self._make(2 ** step)
        return self.cache[step]

    def _make(self, thick):
        t = Tree(self.name)
        at = t.coords('Object')
        tip = t.new('Attribute', 'Fac', _set=dict(attribute_name='tip'))
        back = t.new('NewGeometry', 'Backfacing')
        shadow = t.new('LightPath', 'Is Shadow Ray')
        # growth lines across the faces, and a breath of unevenness: a perfect plane looks like plastic
        long_ = t.coords('Object', scale=(1.5, 1.5, 26))
        ripple = t.math('ADD', t.math('MULTIPLY', t.noise(long_, 1.6, 4, 0.7), self.lines), t.math('MULTIPLY', t.noise(at, 5.0, 2), 0.35))
        nrm = t.bump(ripple, self.ripple, 0.05)
        rough = 0.0 if not self.frost else t.math('MULTIPLY', t.span(t.noise(at, 6, 4), 0.35, 0.7), self.frost)
        glass = t.new('BsdfGlass', Color=(1, 1, 1, 1), Roughness=rough, IOR=self.ior, Normal=nrm)
        # what the far side gives: veils and feathers of light, deeper at the heart, bright at the tip
        veil = t.noise(at, 2.6, 6, 0.62, 1.6)
        feather = t.span(t.math('ABSOLUTE', t.math('SUBTRACT', t.noise(at, 2.1, 5, 0.6, 2.4), 0.5)), 0.0, 0.045, 1.0, 0.0)
        k = t.math('ADD', t.math('MULTIPLY', tip, 0.62), t.math('MULTIPLY', t.span(veil, 0.32, 0.72), 0.14 if self.lines == 0 else 0.42))
        k = t.math('ADD', k, t.math('MULTIPLY', feather, 0.05 if self.lines == 0 else 0.2))
        plane = t.new('Attribute', 'Fac', _set=dict(attribute_name='plane'))  # every far facet answers the lamp in its own way
        k = t.math('ADD', k, t.math('MULTIPLY', t.math('SUBTRACT', plane, 0.5), 0.62 if self.lines == 0 else 0.34))
        tone = t.ramp(k, (0.0, self.deep), (0.42, self.color), (0.8, L.mix(self.color, self.color2, 0.7)), (1.0, L.mix(self.color2, '#FFFFFF', 0.45)))
        power = t.math('MULTIPLY', t.span(k, 0.05, 1.15, 0.03, 1.7, 'LINEAR'), self.glow)
        inner = t.new('Emission', Color=tone, Strength=t.math('MULTIPLY', power, back))
        skin = t.add(glass, inner)
        if self.milk:
            fog = t.span(t.math('SUBTRACT', t.math('MULTIPLY', t.noise(at, 3.2, 6, 0.66), 1.1), tip), -0.45, 0.42, 0.0, self.milk)
            cloud = t.tint(t.span(t.noise(at, 2.2, 3, 0.55, 0.6), 0.3, 0.62), L.mix(self.color, self.through, 0.8), L.mix(self.color, '#FFFFFF', 0.6 if self.pale else 0.35))
            body = t.body(t.tint(0.38, cloud, '#000000'), 0.3, coat=0.4, normal=nrm, glow=cloud, glow_k=0.2)
            skin = t.mix(fog, skin, body)
        if self.play:
            skin = t.add(skin, opal_fire(t, at, self.play))
        # light falls through the stone in its own colour
        veil_c = L.mix(self.color, '#FFFFFF', 0.35)
        skin = t.mix(shadow, skin, t.new('BsdfTransparent', Color=veil_c))
        c, dens = crossing(self.through)
        vol = t.new('VolumeAbsorption', Color=(*c, 1), Density=dens * self.depth / thick)
        return t.out(skin, vol)


def _hsv(color):
    return colorsys.rgb_to_hsv(*L.rgbf(color))


def _shade(color, k, drift=0.0):
    h, s, v = _hsv(color)
    warm = h < 0.17 or h > 0.9
    h = (h + (-0.035 if warm else 0.03) * (1 if drift else 0)) % 1
    return L.hexs(colorsys.hsv_to_rgb(h, min(1, s * 1.1 + 0.2), v * k))


def opal_fire(t, at, power):
    """Play of colour: broad flakes, each with a hue of its own that changes with the angle, sharp at their rims."""
    warp = t.new('VectorMath', _set=dict(operation='ADD'), i0=at, i1=t.new('VectorMath', _set=dict(operation='SCALE'), i0=t.noise(at, 2.2, 3, out=1), Scale=0.35))
    big, small = t.cells(warp, 3.4, out='Color'), t.cells(warp, 8.5, out='Color')
    face = t.new('LayerWeight', 'Facing', Blend=0.35)
    out = None
    for col, share, k in ((big, 0.42, 1.0), (small, 0.55, 0.9)):
        r = t.new('SeparateColor', 'Red', i0=col)
        g = t.new('SeparateColor', 'Green', i0=col)
        hue = t.math('FRACT', t.math('ADD', t.math('MULTIPLY', r, 1.0), t.math('MULTIPLY', face, 0.8)))
        c = t.new('CombineColor', _set=dict(mode='HSV'), i0=hue, i1=0.82, i2=1.0)
        on = t.math('MULTIPLY', t.span(g, share, share + 0.22), t.math('MULTIPLY', t.span(t.noise(at, 7, 2), 0.3, 0.7, 0.3, 1.2), power * k))
        e = t.new('Emission', Color=c, Strength=on)
        out = e if out is None else t.add(out, e)
    return out


def veil_mat(color):
    """A healed crack inside a stone: a glittering, half torn film."""
    t = Tree('veil')
    at = t.coords('Object')
    torn = t.math('MULTIPLY', t.span(t.noise(at, 7, 6, 0.7), 0.46, 0.66), t.span(t.cells(at, 26), 0.1, 0.5, 1.0, 0.15))
    film = t.add(t.new('Emission', Color=L.mix(color, '#FFFFFF', 0.72), Strength=0.55), t.new('BsdfGlossy', Color=(0.5, 0.5, 0.5, 1), Roughness=0.12))
    return t.out(t.mix(t.math('MULTIPLY', torn, 0.55), t.new('BsdfTransparent'), film))


def flaws(obj, gem, seed):
    """One or two veils and a few bubbles within a large stone: they give the eye something to look at inside."""
    pts = np.array([v.co[:] for v in obj.data.vertices])
    lo, hi = pts.min(0), pts.max(0)
    size = hi - lo
    if sorted(size)[1] < 0.42 or not gem.flaws:
        return
    rnd = random.Random(seed * 7 + 1)
    film = bpy.data.materials.get('veil-' + gem.name) or veil_mat(gem.color2)
    film.name = 'veil-' + gem.name
    mid, small = (lo + hi) / 2, min(size)
    tree = obj.matrix_basis.copy()
    for k in range(2):
        r = small * rnd.uniform(0.26, 0.36)
        at = Vector(mid) + Vector((rnd.uniform(-0.1, 0.1) * size[0], rnd.uniform(-0.04, 0.08) * size[1], rnd.uniform(-0.22, 0.2) * size[2]))
        turn = Euler((rnd.uniform(0.5, 1.2), rnd.uniform(-0.7, 0.7), rnd.uniform(0, 6))).to_matrix()
        n = 9
        vs = [at + turn @ Vector((math.cos(i * TAU / n) * r * rnd.uniform(0.7, 1.1), math.sin(i * TAU / n) * r * rnd.uniform(0.7, 1.1), rnd.uniform(-0.1, 0.1) * r)) for i in range(n)]
        me = bpy.data.meshes.new('veil')
        me.from_pydata([v[:] for v in vs], [], [list(range(n))])
        me.materials.append(film)
        o = bpy.data.objects.new('veil', me)
        o.matrix_basis = tree
        o['gem'] = 1
        L.link(o)


def install(C):
    """Puts real glass under the shapes of art/crystals.py."""
    C.Gem = Glass

    def gem_obj(verts, faces, gem, loc=(0, 0, 0), rot=(0, 0, 0), seed=1, bev=0.014, core=None, tips=(), **_painted):
        bm = bmesh.new()
        vs = [bm.verts.new(v) for v in verts]
        for f in faces:
            try:
                bm.faces.new([vs[i] for i in f])
            except ValueError:
                pass
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.normal_update()
        dims = [max(v.co[i] for v in bm.verts) - min(v.co[i] for v in bm.verts) for i in range(3)]
        thick = min(dims)
        ridge = bm.faces.layers.int.new('ridge')
        if bev > 0:
            sharp = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0.0) > rad(9)]
            res = bmesh.ops.bevel(bm, geom=sharp, offset=min(bev, thick * 0.05), offset_type='OFFSET', segments=2, affect='EDGES', profile=0.5, clamp_overlap=True)
            for f in res['faces']:
                f[ridge] = 1
        zs = [v.co.z for v in bm.verts]
        lo, hi = min(zs), max(zs)
        me = bpy.data.meshes.new('gem')
        bm.to_mesh(me)
        bm.free()
        tip = [max(0.0, min(1.0, 1.0 - core(v.co) * 1.1 if core else ((v.co.z - lo) / max(1e-6, hi - lo)) ** 1.4)) for v in me.vertices]
        me.attributes.new('tip', 'FLOAT', 'POINT').data.foreach_set('value', tip)
        rnd = random.Random(seed * 3 + 5)
        planes = [0.8 if q.value else rnd.random() for q in me.attributes['ridge'].data]
        me.attributes.new('plane', 'FLOAT', 'FACE').data.foreach_set('value', planes)
        for p in me.polygons:
            p.use_smooth = False
        me.materials.append(gem.at(thick) if isinstance(gem, Glass) else gem)
        obj = bpy.data.objects.new('gem', me)
        obj.location, obj.rotation_euler = loc, rot
        obj['gem'] = 1
        L.link(obj)
        if isinstance(gem, Glass):
            flaws(obj, gem, seed)
        world = Euler(rot).to_matrix().to_4x4()
        world.translation = Vector(loc)
        C.TIPS.extend(world @ Vector(p) for p in tips)
        return obj

    C.gem_obj = gem_obj

    def polished(fn):
        return lambda gem, *a, **k: fn(gem.cut() if isinstance(gem, Glass) else gem, *a, **k)

    for name in ('solid', 'ridge_blade', 'star_brilliant', 'star_cut', 'garnet_ball'):
        setattr(C, name, polished(getattr(C, name)))

    def brilliant(gem, outline, depth, y=0.0, seed=1, table=0.5, center=None, back=0.55, bev=0.009, rings=True, glint=(), rot=(0, 0, 0),
                  loc=(0, 0, 0), step=False):
        """A cut stone seen face on. Crown: girdle, stars, table. Behind: three rings of facets that throw the light back; they make
        the sparkle. `step` keeps every ring parallel, as in an emerald cut."""
        n = len(outline)
        cx, cz = center or (sum(p[0] for p in outline) / n, sum(p[1] for p in outline) / n)
        far = depth * back * 1.25

        def ring(k, yy, half):
            out = []
            for i in range(n):
                (ax, az), (bx, bz) = outline[i], outline[(i + 1) % n]
                x, z = ((ax + bx) / 2, (az + bz) / 2) if half and not step else (ax, az)
                out.append((cx + (x - cx) * k, yy, cz + (z - cz) * k))
            return out

        m = (1 + table) / 2
        rows = [(ring(0.16, y + far, 1), 1), (ring(0.44, y + far * 0.8, 0), 0), (ring(0.74, y + far * 0.45, 1), 1), (ring(1, y + depth * 0.05, 0), 0), (ring(1, y - depth * 0.05, 0), 0)]
        rows += [(ring(m * 0.98, y - depth * 0.68, 1), 1), (ring(table, y - depth, 0), 0)]
        verts, faces = [], []
        for r, _ in rows:
            verts += r
        for q in range(len(rows) - 1):
            a, b, ha, hb = q * n, q * n + n, rows[q][1], rows[q + 1][1]
            for i in range(n):
                j = (i + 1) % n
                if step or ha == hb:
                    faces.append([a + i, a + j, b + j, b + i])
                elif hb:  # the upper ring is turned half a step
                    faces += [[a + i, a + j, b + i], [a + j, b + j, b + i]]
                else:
                    faces += [[a + i, b + j, b + i], [a + i, a + j, b + j]]
        faces += [list(reversed(range(n))), list(range(6 * n, 7 * n))]
        big = max(abs(p[0] - cx) + abs(p[1] - cz) for p in outline)

        def core(v):
            return max(0.0, 0.9 - math.hypot(v.x - cx, v.z - cz + 0.1 * big) / big)

        return gem_obj(verts, faces, gem.cut() if isinstance(gem, Glass) else gem, loc=loc, rot=rot, seed=seed, bev=bev, core=core, tips=[verts[4 * n + i] for i in glint])

    C.brilliant = brilliant
    # the older shapes ask for their metals and their rock by these names
    L.brass, L.pale_brass = lambda *a: metal('brass'), lambda *a: metal('gold')
    L.gold, L.silver, L.iron = lambda *a: metal('gold'), lambda *a: metal('silver'), lambda *a: metal('steel')
    C.seat = lambda *a, **k: None  # real stones throw a real shadow


# ---------- opaque materials ----------


def opal(tones=('#C8DCFF', '#FFF4F8', '#FFC8DE'), power=0.7, scale=1.0):
    """Milk opal: a cloudy body whose tone drifts, flakes of pure colour deep inside, a wet polish."""
    t = Tree('opal')
    at = t.coords('Object', scale=(scale,) * 3)
    drift = t.noise(at, 1.3, 3, 0.5, 0.8)
    color = t.ramp(drift, (0.34, tones[0]), (0.5, tones[1]), (0.64, tones[2]))
    round_ = t.new('LayerWeight', 'Facing', Blend=0.3)
    color = t.tint(t.span(round_, 0.1, 0.9, 0.42, 0.0), color, '#6E78B8', 'MULTIPLY')
    s = t.body(t.tint(0.42, color, '#000000'), 0.07, coat=1.0, glow=color, glow_k=0.16)
    return t.out(t.add(s, opal_fire(t, at, power)))


def pearl(tones=('#F7BFCB', '#FFF0DC', '#BFDDF2'), scale=1.0):
    """Pearl: soft lustre from within, and a thin film whose colours turn towards the rim."""
    t = Tree('pearl')
    at = t.coords('Object', scale=(scale,) * 3)
    face = t.new('LayerWeight', 'Facing', Blend=0.45)
    k = t.math('ADD', t.math('MULTIPLY', face, 0.7), t.math('MULTIPLY', t.noise(at, 1.6, 3, 0.5, 1.0), 0.5))
    color = t.ramp(k, (0.2, tones[1]), (0.42, tones[0]), (0.6, tones[2]), (0.85, tones[0]))
    return t.out(t.body(color, 0.2, metal=0.25, coat=1.0, sub=0.4, glow=color, glow_k=0.16, thin=420.0, normal=t.bump(t.noise(at, 5, 3), 0.05, 0.02)))


def jade(color, light, deep=None):
    """Jade: waxy and translucent, clouds of darker and lighter green, glowing where it is thin."""
    t = Tree('jade')
    at = t.coords('Object')
    k = t.math('ADD', t.math('MULTIPLY', t.noise(at, 2.3, 6, 0.62, 1.2), 0.75), t.math('MULTIPLY', t.noise(at, 14, 3), 0.25))
    c = t.ramp(k, (0.32, deep or _shade(color, 0.42, 0.1)), (0.5, color), (0.74, L.mix(color, light, 0.6)))
    rim = t.new('LayerWeight', 'Facing', Blend=0.5)
    return t.out(t.body(c, 0.16, coat=0.8, sub=0.15, glow=t.tint(rim, c, light), glow_k=t.span(rim, 0.3, 0.95, 0.03, 0.4), normal=t.bump(k, 0.12, 0.02)))


def sugar(dark, mid, light, glint='#FFFFFF'):
    """Blades of gypsum with sand grown into them: a fine crust, grain by grain, that glitters."""
    t = Tree('sugar')
    at = t.coords('Object')
    a, b = t.noise(at, 3.2, 5, 0.6), t.noise(at, 42, 3, 0.7)
    color = t.ramp(t.math('ADD', t.math('MULTIPLY', a, 0.65), t.math('MULTIPLY', b, 0.35)), (0.34, dark), (0.5, mid), (0.66, light))
    color = t.tint(edges(t, 0.03), color, L.mix(light, '#FFFFFF', 0.5))
    color = t.tint(t.span(hollow(t, 0.4), 0.8, 0.1, 0.0, 0.8), color, dark)
    spark = t.math('MULTIPLY', t.span(t.cells(at, 40), 0.17, 0.06), t.span(t.noise(at, 11, 1), 0.5, 0.62))
    body = t.body(color, 0.62, sub=0.25, normal=t.bump(t.math('ADD', b, t.math('MULTIPLY', t.cells(at, 30), 0.6)), 0.6, 0.02))
    return t.out(t.add(body, t.new('Emission', Color=glint, Strength=t.math('MULTIPLY', spark, 1.1))))


def edges(t, wide=0.03):
    """1 on worn edges: where a rounded normal leaves the true one."""
    round_ = t.new('Bevel', _set=dict(samples=4), Radius=wide)
    d = t.new('VectorMath', 'Value', _set=dict(operation='DOT_PRODUCT'), i0=round_, i1=t.new('NewGeometry', 'Normal'))
    return t.span(d, 0.995, 0.9)


def hollow(t, far=0.16):
    """1 in the open, 0 in corners and grooves."""
    return t.new('AmbientOcclusion', 'AO', _set=dict(samples=5), Distance=far)


def stone(dark, mid, light, edge, layers=0.0, wet=0.0, glint=None, scale=1.0, moss=None, cracks=1.0):
    """Rock with grain, pits, layers and chipped edges. `glint` = colour of tiny crystals in it; `moss` grows on what looks up."""
    t = Tree('stone')
    at = t.coords('Object')
    n1, n2 = t.noise(at, 2.4 * scale, 7, 0.62, 0.5), t.noise(at, 15 * scale, 5, 0.7)
    grain = t.noise(at, 60 * scale, 2, 0.6)
    k = t.math('ADD', t.math('MULTIPLY', n1, 0.7), t.math('MULTIPLY', n2, 0.3))
    if layers:
        lay = t.noise(t.coords('Object', scale=(0.35, 0.35, 5.5)), 1.9, 3, 0.5, 0.15)
        k = t.math('ADD', t.math('MULTIPLY', k, 1 - layers), t.math('MULTIPLY', lay, layers))
    color = t.ramp(k, (0.3, dark), (0.47, mid), (0.62, light), (0.78, edge))
    color = t.tint(t.span(grain, 0.56, 0.72, 0, 0.5), color, dark)
    pits = t.span(t.cells(at, 13 * scale), 0.0, 0.28)
    crack = t.span(t.cells(at, 2.1 * scale, 'DISTANCE_TO_EDGE'), 0.0, 0.025) if cracks else 1.0
    open_ = hollow(t)
    color = t.tint(t.math('MULTIPLY', edges(t), t.span(n2, 0.3, 0.6)), color, edge)
    color = t.tint(t.span(open_, 0.85, 0.3, 0.0, 0.85), color, L.mix(dark, '#120A08', 0.6))
    if cracks:
        color = t.tint(t.span(crack, 0.7, 0.0, 0.0, 0.7 * cracks), color, L.mix(dark, '#120A08', 0.4))
    h = t.math('ADD', t.math('MULTIPLY', n2, 0.6), t.math('ADD', t.math('MULTIPLY', pits, 0.25), t.math('MULTIPLY', grain, 0.16)))
    h = t.math('ADD', t.math('ADD', h, t.math('MULTIPLY', n1, 0.8)), t.math('MULTIPLY', crack, 0.4 * cracks))
    if layers:
        h = t.math('ADD', h, t.math('MULTIPLY', lay, 0.7))
    rough = t.span(n2, 0.3, 0.7, 0.62 - wet * 0.45, 0.85 - wet * 0.4)
    if moss:
        up = t.new('SeparateXYZ', 2, i0=t.new('NewGeometry', 'Normal'))
        grow = t.math('MULTIPLY', t.span(up, 0.1, 0.75), t.span(t.noise(at, 3.1, 4), 0.42, 0.56))
        fur = t.noise(at, 46, 3, 0.7)
        color = t.tint(grow, color, t.ramp(fur, (0.3, '#20380C'), (0.52, moss), (0.74, L.mix(moss, '#F2FF9A', 0.6))))
        h = t.math('ADD', h, t.math('MULTIPLY', grow, t.math('ADD', t.math('MULTIPLY', fur, 1.2), 0.5)))
        rough = t.math('MAXIMUM', rough, t.math('MULTIPLY', grow, 0.9))
    s = t.body(color, rough, coat=wet * 0.7, normal=t.bump(h, 0.85, 0.045))
    if glint:
        spot = t.math('MULTIPLY', t.span(t.cells(at, 34 * scale, out='Distance'), 0.16, 0.05), t.span(n1, 0.42, 0.6))
        s = t.add(s, t.new('Emission', Color=glint, Strength=t.math('MULTIPLY', spot, 0.8)))
    return t.out(s)


def wood(dark='#4A1F0C', mid='#9A5426', light='#D99652', axis='x'):
    """Polished walnut with fibres, rings and worn, lighter edges."""
    t = Tree('wood')
    long_ = dict(x=(0.7, 9, 9), z=(9, 9, 0.7))[axis]
    fibre = t.noise(t.coords('Object', scale=long_), 2.6, 6, 0.7, 0.4)
    fine = t.noise(t.coords('Object', scale=tuple(v * 5 for v in long_)), 2.2, 2)
    rings = t.new('TexWave', _set=dict(bands_direction='Z'), Vector=t.coords('Object', scale=(0.35, 1, 1), rot=(0.4, 0.08, 0)), Scale=3.2, Distortion=5.0, Detail=3.0, Detail_Scale=1.2)
    k = t.math('ADD', t.math('MULTIPLY', fibre, 0.62), t.math('ADD', t.math('MULTIPLY', rings, 0.2), t.math('MULTIPLY', fine, 0.2)))
    color = t.ramp(k, (0.1, dark), (0.55, mid), (1.0, light))
    color = t.tint(t.math('MULTIPLY', edges(t, 0.025), 0.4), color, '#F6C27E')
    color = t.tint(t.span(hollow(t), 0.85, 0.25, 0.0, 0.85), color, '#1E0A04')
    h = t.math('ADD', t.math('MULTIPLY', fibre, 0.7), t.math('MULTIPLY', fine, 0.4))
    return t.out(t.body(color, t.span(fine, 0.3, 0.7, 0.24, 0.44), coat=0.6, normal=t.bump(h, 0.12, 0.015)))


def metal(kind='brass', engraved=0.0):
    """Cast metal: scratches, a dark patina in the grooves, bright rubbed edges."""
    base, light, dark, glow = dict(brass=('#F0A628', '#FFF0B4', '#5A2A08', 0.1), gold=('#FFC22E', '#FFFBD8', '#7A3606', 0.14), steel=('#8494A8', '#F4F8FF', '#1E2632', 0.05),
                                   silver=('#DCE6F2', '#FFFFFF', '#4A5A74', 0.08), copper=('#E07A45', '#FFD9B8', '#4A1A0C', 0.06), bronze=('#B97A36', '#FFDF9E', '#38200E', 0.06))[kind]
    t = Tree(kind)
    at = t.coords('Object')
    n = t.noise(at, 5, 5, 0.65)
    scratch = t.noise(t.coords('Object', scale=(3, 3, 40), rot=(0.2, 0.5, 0)), 3, 3)
    color = t.tint(t.span(n, 0.35, 0.7), base, L.mix(base, light, 0.35))
    color = t.tint(edges(t, 0.02), color, light)
    shut = t.span(hollow(t, 0.13), 0.88, 0.3)
    color = t.tint(shut, color, dark)
    h = t.math('ADD', t.math('MULTIPLY', n, 0.5), t.math('MULTIPLY', scratch, 0.2))
    rough = t.math('ADD', t.span(scratch, 0.3, 0.7, *((0.3, 0.46) if kind == 'steel' else (0.13, 0.3))), t.math('MULTIPLY', shut, 0.35))
    return t.out(t.body(color, rough, metal=0.9, coat=0.2, normal=t.bump(h, 0.12, 0.02), glow=color, glow_k=glow))


# ---------- shapes for stands ----------


def carved(profile, mat, lobes=0, cut=0.05, sy=0.7, seg=192, power=1.0, twist=0.0, loc=(0, 0, 0)):
    """A turned foot whose rim is cut into `lobes` round leaves or flutes. Profile rows: (radius, z, how deep the carving goes)."""
    rows = []
    for a, b in zip(profile, profile[1:]):
        steps = max(1, int(math.hypot(b[0] - a[0], b[1] - a[1]) / 0.035))
        rows += [[a[i] + (b[i] - a[i]) * q / steps for i in range(3)] for q in range(steps)]
    rows.append(list(profile[-1]))
    verts, faces = [], []
    for r, z, deep in rows:
        for i in range(seg):
            a = i * TAU / seg - math.pi / 2
            wave = abs(math.sin(lobes * a / 2 + twist * z)) ** power if lobes else 1.0
            q = max(0.0, r - cut * deep * (1 - wave))
            verts.append((math.cos(a) * q + loc[0], math.sin(a) * q * sy + loc[1], z + loc[2]))
    n = len(rows)
    for k in range(n - 1):
        for i in range(seg):
            j = (i + 1) % seg
            faces.append([k * seg + i, k * seg + j, (k + 1) * seg + j, (k + 1) * seg + i])
    faces += [list(reversed(range(seg))), list(range((n - 1) * seg, n * seg))]
    return smooth_mesh(verts, faces, mat, 38)


def smooth_mesh(verts, faces, mat, angle=40):
    me = bpy.data.meshes.new('m')
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.materials.append(mat)
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.set_sharp_from_angle(angle=rad(angle))
    obj = bpy.data.objects.new('m', me)
    L.link(obj)
    return obj


def rough_rock(at, size, mat, seed=1, planes=11, bumps=0.05, flat_top=True, sub=5, strata=0.0):
    """A weathered rock: a ball cut by planes, then worn by noise in the mesh itself, so that its outline is alive."""
    from mathutils import noise as N
    rnd = random.Random(seed)
    cuts = [(Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-0.5, 0.9))).normalized(), rnd.uniform(0.72, 0.92)) for _ in range(planes)]
    if flat_top:
        cuts.append((Vector((0.02, -0.08, 1)).normalized(), 0.62))
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    for v in bm.verts:
        p = v.co.copy()
        k = min([1.0] + [far / max(1e-4, p.dot(nr)) for nr, far in cuts if p.dot(nr) > 0])
        q = p * k
        w = Vector((q.x * size[0], q.y * size[1], q.z * size[2]))
        if strata:  # soft layers are worn back, hard ones stand out as ledges
            lie = w.z + 0.05 * w.x + 0.02 * math.sin(w.x * 5 + seed)
            k = strata * (N.noise(Vector((seed, 0, lie * 11))) + 0.5 * N.noise(Vector((seed, 9, lie * 27))))
            w.x, w.y = w.x * (1 + k), w.y * (1 + k)
        ds = N.fractal(w * 3.2 + Vector((seed, 0, 0)), 0.9, 2.1, 4) * bumps
        v.co = w + Vector(p) * ds + Vector(at)
    me = bpy.data.meshes.new('rock')
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    obj = bpy.data.objects.new('rock', me)
    L.link(obj)
    return obj


def beads(n, r, z, size, mat, sy=0.7, start=180, sweep=180):
    for i in range(n):
        a = rad(start + (i + 0.5) * sweep / n)
        L.ball((math.cos(a) * r, math.sin(a) * r * sy, z), size, mat)


def lamp(at, energy, color, size=0.3):
    light = bpy.data.lights.new('lamp', 'POINT')
    light.energy, light.color, light.shadow_soft_size = energy, linear(color)[:3], size
    obj = bpy.data.objects.new('lamp', light)
    obj.location = at
    bpy.context.scene.collection.objects.link(obj)
    return obj


# ---------- the light a gem looks into ----------

# (direction, cosine where it begins, cosine where it is full, colour, strength): windows of a dark workshop
WINDOWS = [
    ((-0.5, 0.75, 0.55), 0.90, 0.94, '#FFF3DC', 3.4), ((0.55, 0.8, 0.3), 0.93, 0.955, '#EAF6FF', 2.6), ((0.05, 0.9, -0.35), 0.955, 0.975, '#FFE2B8', 1.7),
    ((-0.1, 0.35, 0.95), 0.86, 0.93, '#FFFFFF', 1.3), ((-0.75, -0.45, 0.55), 0.90, 0.93, '#FFF6E4', 4.0), ((0.85, -0.3, 0.35), 0.95, 0.965, '#CFEAFF', 3.0),
    ((-0.9, 0.3, -0.1), 0.95, 0.97, '#FFD9A0', 1.6), ((0.9, 0.4, -0.25), 0.965, 0.98, '#B8DCFF', 1.8), ((0.0, -1, 0.1), 0.985, 0.992, '#FFFFFF', 0.8),
    ((-0.25, 0.95, 0.12), 0.985, 0.99, '#FFFFFF', 4.0), ((0.3, 0.93, 0.02), 0.988, 0.993, '#FFFFFF', 3.4),
]


def world(fire=0.0):
    """Diffuse things see the old warm sky; gems and metal see a dark room with bright windows, for they live on contrast.
    `fire` adds small coloured lights: the sparks of a diamond."""
    scene = bpy.context.scene
    t = Tree('gem-room', world=True)
    d = t.new('TexCoord', 'Generated')
    z = t.new('SeparateXYZ', 2, i0=d)
    y = t.new('SeparateXYZ', 1, i0=d)
    base = t.ramp(t.span(z, -1, 1, kind='LINEAR'), (0.0, '#2A1A12'), (0.42, '#5A4A48'), (0.62, '#A8B4C8'), (1.0, '#FFFFFF'))
    total = t.new('Background', Color=base, Strength=t.span(y, -0.6, 0.9, 0.35, 0.85))
    lights = list(WINDOWS)
    if fire:
        rnd = random.Random(5)
        for i in range(12):
            a, b = rnd.uniform(-1.1, 1.1), rnd.uniform(-0.5, 0.9)
            lights.append(((math.sin(a), math.cos(a), b), 0.988, 0.993, ('#FF5A7A', '#5AA8FF', '#7AFFB8', '#FFC24A', '#B07AFF', '#5AF0FF')[i % 6], 3.0 * fire))
    for way, a, b, color, power in lights:
        v = Vector(way).normalized()
        q = t.new('VectorMath', 'Value', _set=dict(operation='DOT_PRODUCT'), i0=d, i1=v[:])
        total = t.add(total, t.new('Background', Color=color, Strength=t.span(q, a, b, 0.0, power)))
    sky = t.new('Background', Color=t.ramp(t.span(z, -1, 1, kind='LINEAR'), (0.0, '#B07850'), (0.5, '#D8C4B4'), (1.0, '#F4F8FF')), Strength=0.5)
    node = t.n.new('ShaderNodeOutputWorld')
    t.l.new(t.mix(t.new('LightPath', 'Is Diffuse Ray'), total, sky), node.inputs[0])
    scene.world = t.owner


def studio(view=4.7, tilt=12, samples=64, fire=0.0, threads=0):
    scene = rig.reset(view=view, tilt=tilt)
    world(fire)
    cy = scene.cycles
    cy.samples, cy.adaptive_threshold, cy.max_bounces = samples, 0.05, 12
    cy.transmission_bounces, cy.glossy_bounces, cy.diffuse_bounces, cy.transparent_max_bounces = 12, 6, 3, 12
    cy.caustics_reflective = cy.caustics_refractive = False
    cy.sample_clamp_indirect = 6.0
    cy.volume_bounces = 0
    if threads:
        scene.render.threads = threads
    else:
        scene.render.threads_mode = 'AUTO'
    scene.view_settings.exposure = 0.05
    return scene


# ---------- the finish ----------


def finish(C, img, mask, points, c, size):
    """Fit, a warm and a cool edge, bloom from the hottest lights, a thin dark contour, at most one glint."""
    k = size / 256
    mythic = c['rarity'] == 'MYTHIC'
    place, at = C.fit(img, size * 2, round((12 if mythic else 8) * k * 2))
    img, mask = place(img), place(mask)
    points = [tuple(v / 2 for v in at(p)) for p in points]
    s = size * 2
    a = img.getchannel('A')
    img = L.grade(img, sat=1.14, contrast=1.08, bright=1.03)
    rgb = img.convert('RGB')
    d = max(2, round(s / 150))
    for dx, col, q in ((d, (255, 244, 222), 0.4), (-d, (150, 214, 255), 0.26)):
        lit = ImageChops.subtract(a, ImageChops.offset(a, dx, dx)).filter(ImageFilter.GaussianBlur(d * 0.4))
        rgb = ImageChops.screen(rgb, L._tint(ImageChops.multiply(lit, a), col, q))
    hot = Image.composite(rgb, Image.new('RGB', rgb.size, (0, 0, 0)), ImageChops.multiply(rgb.convert('L').point(lambda v: max(0, min(255, (v - 205) * 6))), mask))
    rgb = ImageChops.screen(rgb, hot.filter(ImageFilter.GaussianBlur(s * 0.011)).point(lambda v: int(v * 0.3)))
    rgb.putalpha(a)
    ink = 2.7 * k * 2 if size <= 400 else 4.6 * 2
    grown = a.filter(ImageFilter.GaussianBlur(ink * 0.62)).point(lambda v: max(0, min(255, int((v - 14) * 7))))
    line = Image.new('RGBA', (s, s), (*rig.INK, 0))
    line.putalpha(ImageChops.lighter(grown, a).point(lambda v: int(v * 0.94)))
    line.alpha_composite(rgb)
    img = line
    mx, my = (sum(p[i] for p in points) / max(1, len(points)) for i in (0, 1))
    points = [(x + (mx - x) * 0.07, y + (my - y) * 0.07) for x, y in points]
    chosen = C.pick(points, 5, size * 0.17, size)
    if chosen and c['rarity'] != 'COMMON':
        x, y = chosen[c['seed'] % min(3, len(chosen))]
        r = size * dict(RARE=0.045, EPIC=0.055, MYTHIC=0.062)[c['rarity']]
        r = min(r, (min(x, size - x, size - y) - 5 * k) / 0.75, y - 5 * k)
        if r > size * 0.03:
            L.sparkle(img, x / size, y / size, r / size, color=(255, 250, 238))
    img = img.resize((size, size), Image.LANCZOS)
    return img.filter(ImageFilter.UnsharpMask(radius=0.7 * k, percent=45, threshold=1)), chosen


SMALL, HERO = 384, 560


def render(C, c, model, stand, folder=None, samples=28, fire=0.0, shot=None, limit=(38000, 64000)):
    """One specimen: a preview (folder given, a PNG) or the finals of the game with the places of its tips."""
    C.TIPS.clear()
    hero = c['rarity'] in C.HERO_RARITIES
    shot = shot or (420 if folder else 880 if hero else 680)
    scene = studio(samples=24 if folder else samples, fire=fire)
    stand(c)
    before = L.names()
    model(c, *C.jewels(c))
    if c['rarity'] == 'MYTHIC':
        bpy.context.view_layer.update()
        grow = Matrix.Translation((0, 0, -0.64)) @ Matrix.Scale(1.18, 4) @ Matrix.Translation((0, 0, 0.58))
        L.transform_all(L.objects_since(before), grow)
        C.TIPS[:] = [grow @ Vector(p) for p in C.TIPS]
    # the stone's colour spills onto its stand, and a lamp stands behind it
    tone = c['color'] if not C.is_pale(c['color']) else c['color2']
    lamp((0, -0.75, -0.42), 3, L.mix(tone, '#FFFFFF', 0.15), 0.2)
    lamp((0.3, 1.6, 0.7), 40, L.mix(tone, '#FFFFFF', 0.6), 0.35)
    points = C.project(scene, shot)
    img = L.shoot(shot)
    mask = ImageChops.multiply(C.mask_pass(scene, shot), img.getchannel('A'))
    small, chosen = finish(C, img, mask, points, c, SMALL)
    if folder:
        small.save(os.path.join(folder, c['id'] + '.png'))
        return []
    C.save_fit(small, 'crystal/' + c['id'], limit[0], 88)
    if hero:
        C.save_fit(finish(C, img, mask, points, c, HERO)[0], 'crystal/hero/' + c['id'], limit[1], 84)
    return [[round(x / SMALL * 2 - 1, 3), round(y / SMALL * 2 - 1, 3)] for x, y in chosen]
