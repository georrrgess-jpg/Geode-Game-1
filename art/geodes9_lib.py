"""Materials and small growth for the rocks of version 9: stone with grain, moss of single fibres, agate in hair-thin
bands and crystals of real glass. The shapes still come from geodes.py and geodes_lib.py; this file is what they are made of.

    Skin        a Paint that also knows how high the grain stands, where moss grows and how deep the agate lies
    lay         puts a skinned mesh into the scene, twice as fine as its field and with its grain raised
    stone       the material: colours of the skin, minerals, pits, wet or dry; agate where the skin says so
    Gems        six-sided crystals of glass with bevelled edges; same calls as geodes_lib.Crystals
    moss        cushions of fibres on every point of a mesh that wants them
"""
import math

import bpy
import numpy as np
from scipy import ndimage
from scipy.spatial import ConvexHull, HalfspaceIntersection, cKDTree

import geodes_lib as g
from geodes_lib import TAU, Paint, cells, col, fbm, lin, mix, noise, norm, smooth  # noqa: F401


# ====================================================================== the skin of a stone
class Skin(Paint):
    """high: units the surface stands out. moss: 0..1. aga: depth below the old outside. cut: 1 where a break is seen."""

    def __init__(self, n, color='#808080', rough=0.6, metal=0.0):
        super().__init__(n, color, rough, metal)
        self.high, self.moss, self.aga, self.cut = np.zeros(n), np.zeros(n), np.zeros(n), np.zeros(n)
        self.grain = np.ones(n)     # how much of the material's own minerals and pits show

    def finer(self, mids):
        """The same skin on a mesh whose edges were halved: mids are the pairs of old points."""
        out = Skin(0)
        for key in ('col', 'rough', 'metal', 'emit', 'high', 'moss', 'aga', 'cut', 'grain'):
            a = getattr(self, key)
            setattr(out, key, np.concatenate([a, (a[mids[:, 0]] + a[mids[:, 1]]) / 2]))
        return out


def halve(p, n, f):
    """Every triangle into four. Gives the new points, normals, faces and the pairs the new points lie between."""
    e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), axis=1)
    key = e[:, 0].astype(np.int64) * len(p) + e[:, 1]
    _, first, back = np.unique(key, return_index=True, return_inverse=True)
    mids = e[first]
    m = len(f)
    a, b, c = f.T
    ab, bc, ca = (back.reshape(-1)[i * m:(i + 1) * m] + len(p) for i in range(3))
    faces = np.concatenate([np.stack(t, 1) for t in ((a, ab, ca), (ab, b, bc), (ca, bc, c), (ab, bc, ca))])
    return (np.concatenate([p, (p[mids[:, 0]] + p[mids[:, 1]]) / 2]), norm(np.concatenate([n, n[mids[:, 0]] + n[mids[:, 1]]])),
            faces, mids)


def fine(body):
    """Halve the mesh of a Body in place, before it is painted, so that grain and bands have room."""
    body.p, body.n, body.f, _ = halve(body.p, body.n, body.f)
    return body


def _vertex_normals(p, f):
    a = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
    out = np.zeros_like(p)
    for i in range(3):
        for ax in range(3):
            out[:, ax] += np.bincount(f[:, i], a[:, ax], len(p))
    return norm(out)


def lay(p, f, skin, mat, n):
    """Raise the grain and put the mesh into the scene. Returns its points and normals (before SHIFT)."""
    f = np.asarray(f)
    q = p + n * skin.high[:, None]
    flat, rough = _vertex_normals(p, f), _vertex_normals(q, f)
    if np.mean(np.sum(flat * n, 1)) < 0:
        flat, rough = -flat, -rough
    n2 = norm(n + (rough - flat) * 1.15)    # the field's calm normals plus what the grain changes, without the ripple of the grid
    o = g.mesh(q, f, skin, mat, normals=n2)
    a = o.data.attributes.new('aga', 'FLOAT_COLOR', 'POINT')
    rgba = np.ones((len(q), 4), np.float32)
    rgba[:, 0], rgba[:, 1], rgba[:, 2] = skin.aga, skin.cut, skin.grain
    a.data.foreach_set('color', rgba.ravel())
    return q, n2


# ====================================================================== nodes
class Nodes:
    """Short words for node trees."""

    def __init__(self, name):
        self.m = bpy.data.materials.new(name)
        self.m.use_nodes = True
        self.N, self.L = self.m.node_tree.nodes, self.m.node_tree.links
        self.bsdf = self.N['Principled BSDF']
        self.out = self.N['Material Output']

    def __call__(self, kind, _out=0, **inputs):
        n = self.N.new('ShaderNode' + kind)
        for k, v in inputs.items():
            key = int(k[1:]) if k[0] == '_' and k[1:].isdigit() else k.replace('_', ' ')
            self.put(n.inputs[key], v)
        return n

    def put(self, socket, v):
        if hasattr(v, 'links') or isinstance(v, bpy.types.NodeSocket):
            self.L.new(v, socket)
        elif isinstance(v, bpy.types.Node):
            self.L.new(v.outputs[0], socket)
        elif isinstance(v, str) and v.startswith('#'):
            socket.default_value = (*lin(col(v)), 1)
        else:
            socket.default_value = v

    def attr(self, name):
        n = self.N.new('ShaderNodeAttribute')
        n.attribute_name = name
        return n

    def math(self, op, a, b=0.0, clamp=False):
        n = self.N.new('ShaderNodeMath')
        n.operation, n.use_clamp = op, clamp
        self.put(n.inputs[0], a), self.put(n.inputs[1], b)
        return n.outputs[0]

    def fit(self, v, a, b, c, d, soft=False):
        n = self.N.new('ShaderNodeMapRange')
        n.interpolation_type = 'SMOOTHSTEP' if soft else 'LINEAR'
        for i, x in enumerate((v, a, b, c, d)):
            self.put(n.inputs[i], x)
        return n.outputs[0]

    def blend(self, fac, a, b, how='MIX'):
        n = self.N.new('ShaderNodeMix')
        n.data_type, n.blend_type = 'RGBA', how
        self.put(n.inputs[0], fac), self.put(n.inputs[6], a), self.put(n.inputs[7], b)
        return n.outputs[2]

    def noise(self, at, scale, detail=3.0, rough=0.55):
        n = self('TexNoise', Vector=at, Scale=scale, Detail=detail, Roughness=rough)
        return n.outputs[0]

    def cells(self, at, scale, feature='F1'):
        n = self('TexVoronoi', Vector=at, Scale=scale)
        n.feature = feature
        return n


# ====================================================================== agate
def band_strip(colours, seed, wall, white=0.036, n=2048):
    """The section through the rind as a strip of n pixels, 0 the outside, 1 = wall: groups of hair-thin bands, each group
    around one colour, between them a few calm broad ones, at the end clear quartz."""
    rs = np.random.RandomState(seed)
    x = np.linspace(0, wall, n)
    out = np.tile(col(colours[0]), (n, 1))
    at, i = 0.0, 0
    while at < wall:
        base = col(colours[i % len(colours)])
        broad = rs.uniform(0.015, 0.036)
        out[x >= at] = base
        lines = rs.randint(1, 5)
        for j in range(lines):      # hairlines within the group
            a = at + broad * (j + rs.uniform(0.2, 0.7)) / lines
            w = rs.uniform(0.0011, 0.0030)
            tone = mix(base, col('#FFFFFF'), rs.uniform(0.35, 0.8)) if rs.rand() < 0.6 else base * rs.uniform(0.45, 0.7)
            k = np.exp(-((x - a) / w) ** 4)
            out = mix(out, tone, k * 0.9)
        at += broad
        i += 1
    k = smooth(wall - white, wall - white * 0.85, x)
    out = mix(out, col('#FFFFFF'), k)
    img = bpy.data.images.new('bands', n, 4, alpha=False)
    img.colorspace_settings.name = 'sRGB'
    rgba = np.ones((4, n, 4), np.float32)
    rgba[..., :3] = out[None]
    img.pixels.foreach_set(rgba.ravel())
    img.update()
    img.pack()
    return img


# ====================================================================== stone
def stone(speck=('#2B2A28', '#FFFFFF'), specks=0.35, size=60.0, pits=0.5, bump=0.5, coat=0.12, tint=0.16, bands=None, wall=0.25,
          glow=2.0, spec=0.5, ao=0.35, coat_rough=0.2, sparkle=0.0):
    """speck: a dark and a light mineral, specks how many. size: how fine the grain. bands: an image from band_strip."""
    t = Nodes('stone')
    p = t.bsdf
    at = t('TexCoord').outputs['Object']
    c, aga = t.attr('col').outputs['Color'], t('SeparateColor', _0=t.attr('aga').outputs['Color'])
    k, cut, grain = aga.outputs[0], aga.outputs[1], aga.outputs[2]
    broad, mid, tiny = t.noise(at, size * 0.13, 4), t.noise(at, size * 0.55, 4, 0.65), t.noise(at, size * 1.7, 2)
    # clouds of tone, then the minerals
    c = t.blend(1.0, c, t.blend(t.fit(broad, 0.32, 0.68, 0, 1), (*[1 - tint] * 3, 1), (*[1 + tint] * 3, 1)), 'MULTIPLY')
    c = t.blend(1.0, c, t.blend(t.fit(mid, 0.3, 0.7, 0, 1), (*[1 - tint * 1.3] * 3, 1), (*[1 + tint * 1.2] * 3, 1)), 'MULTIPLY')
    if specks:
        for i, (s, m) in enumerate(((0.55, speck[0]), (0.8, speck[1]))):
            v = t.cells(at, size * s)
            pick = t('SeparateColor', _0=v.outputs['Color']).outputs[0]
            dot = t.math('MULTIPLY', t.fit(v.outputs['Distance'], 0.22, 0.38, 1, 0), t.math('GREATER_THAN', pick, 1 - specks * 0.6))
            c = t.blend(t.math('MULTIPLY', t.math('MULTIPLY', dot, grain), 0.62), c, m)
    pit = t.cells(at, size * 0.32)
    hole = t.math('MULTIPLY', t.fit(pit.outputs['Distance'], 0.10, 0.30, 1, 0, True),
                  t.math('GREATER_THAN', t('SeparateColor', _0=pit.outputs['Color']).outputs[1], 0.62))
    hole = t.math('MULTIPLY', hole, t.math('MULTIPLY', grain, pits))
    c = t.blend(t.math('MULTIPLY', hole, 0.6), c, (0.02, 0.012, 0.01, 1))
    a = t('AmbientOcclusion', Distance=0.16)
    a.samples = 6
    shade = t.fit(a.outputs['AO'], 0.12, 0.85, ao, 1.0)
    c = t.blend(1.0, c, t('CombineColor', _0=shade, _1=shade, _2=shade), 'MULTIPLY')
    height = t.math('ADD', t.math('MULTIPLY', mid, 0.55), t.math('MULTIPLY', tiny, 0.22))
    height = t.math('SUBTRACT', height, t.math('MULTIPLY', hole, 0.8))
    pbr = t('SeparateColor', _0=t.attr('pbr').outputs['Color'])
    rough = t.math('ADD', pbr.outputs[0], t.math('MULTIPLY', t.fit(mid, 0.3, 0.7, -0.13, 0.13), grain), True)
    if bands:
        wave = t.math('MULTIPLY', t.math('SUBTRACT', t.noise(at, 9, 3), 0.5), 0.011)
        img = t('TexImage', Vector=t('CombineXYZ', X=t.math('DIVIDE', t.math('ADD', k, wave), wall), Y=0.5))
        img.image, img.extension = bands, 'EXTEND'
        cloudy = t.fit(t.noise(at, 5, 3), 0.3, 0.7, 0.84, 1.1)     # agate is never the same all along a band
        ag = t.blend(1.0, img.outputs['Color'], t('CombineColor', _0=cloudy, _1=cloudy, _2=cloudy), 'MULTIPLY')
        c = t.blend(cut, c, ag)
        rough = t.fit(cut, 0, 1, rough, 0.13)
        t.put(p.inputs['Coat Weight'], t.fit(cut, 0, 1, coat, 0.9))
    else:
        p.inputs['Coat Weight'].default_value = coat
    t.put(p.inputs['Base Color'], c)
    t.put(p.inputs['Roughness'], rough), t.put(p.inputs['Metallic'], pbr.outputs[1])
    p.inputs['Specular IOR Level'].default_value = spec
    p.inputs['Coat Roughness'].default_value = coat_rough
    t.put(p.inputs['Emission Color'], t.attr('emi').outputs['Color'])
    p.inputs['Emission Strength'].default_value = glow
    b = t('Bump', Strength=t.math('MULTIPLY', t.math('MULTIPLY', grain, t.math('SUBTRACT', 1.0, cut)), bump), Distance=0.012, Height=height)
    t.put(p.inputs['Normal'], b)
    return t.m


def ice(bands=None, wall=0.25, depth=0.55, clear=0.94, **_):
    """Old blue ice: clear where the skin's grain is 1, white frost where it is 0, agate on a cut. It is lit from within a little."""
    t = Nodes('ice')
    p = t.bsdf
    at = t('TexCoord').outputs['Object']
    c, aga = t.attr('col').outputs['Color'], t('SeparateColor', _0=t.attr('aga').outputs['Color'])
    k, cut, grain = aga.outputs[0], aga.outputs[1], aga.outputs[2]
    pbr = t('SeparateColor', _0=t.attr('pbr').outputs['Color'])
    rough = pbr.outputs[0]
    if bands:
        wave = t.math('MULTIPLY', t.math('SUBTRACT', t.noise(at, 9, 3), 0.5), 0.011)
        img = t('TexImage', Vector=t('CombineXYZ', X=t.math('DIVIDE', t.math('ADD', k, wave), wall), Y=0.5))
        img.image, img.extension = bands, 'EXTEND'
        c = t.blend(cut, c, img.outputs['Color'])
        rough = t.fit(cut, 0, 1, rough, 0.12)
    see = t.math('MULTIPLY', t.math('MULTIPLY', grain, t.math('SUBTRACT', 1.0, cut)), clear)
    t.put(p.inputs['Base Color'], c)
    t.put(p.inputs['Transmission Weight'], see)
    t.put(p.inputs['Metallic'], pbr.outputs[1])
    t.put(p.inputs['Roughness'], rough)
    p.inputs['IOR'].default_value = 1.33
    p.inputs['Coat Weight'].default_value, p.inputs['Coat Roughness'].default_value = 0.5, 0.05
    t.put(p.inputs['Emission Color'], t.attr('emi').outputs['Color'])
    p.inputs['Emission Strength'].default_value = 1.0
    wavy = t.math('ADD', t.noise(at, 5, 2), t.math('MULTIPLY', t.noise(at, 60, 3), t.math('MULTIPLY', t.math('SUBTRACT', 1.0, see), 0.4)))
    t.put(p.inputs['Normal'], t('Bump', Strength=0.35, Distance=0.05, Height=wavy))
    v = t('VolumeAbsorption', Color='#2E9CFF', Density=depth)
    t.L.new(v.outputs[0], t.out.inputs['Volume'])
    shadow = t.math('MULTIPLY', t('LightPath').outputs['Is Shadow Ray'], see)
    mixed = t('MixShader', _0=shadow, _1=p, _2=t('BsdfTransparent', Color=(0.72, 0.88, 1.0, 1)))
    t.L.new(mixed.outputs[0], t.out.inputs['Surface'])
    return t.m


def sheet(p, f):
    """A thin silvery film: a healed crack inside clear ice."""
    t = Nodes('film')
    t.bsdf.inputs['Base Color'].default_value = (0.85, 0.96, 1.0, 1)
    t.bsdf.inputs['Roughness'].default_value = 0.25
    t.bsdf.inputs['Emission Color'].default_value, t.bsdf.inputs['Emission Strength'].default_value = (0.6, 0.85, 1.0, 1), 0.35
    veil = t.fit(t.noise(t('TexCoord').outputs['Object'], 16, 3), 0.35, 0.7, 0.04, 0.55)
    x = t('MixShader', _0=veil, _1=t('BsdfTransparent'), _2=t.bsdf)
    t.L.new(x.outputs[0], t.out.inputs['Surface'])
    return g.mesh(p, f, Paint(len(p)), t.m)


# ====================================================================== crystals of glass
_forms = {}


def form(i, sides=6, point=1.7, flat=1.0):
    """One crystal in units of its width, its tip at z = 0 and its foot at z = -1 (stretched when it is set): the solid behind a
    prism and the uneven faces of its point, with a bevel on every edge."""
    key = (i, sides, round(point, 2), round(flat, 2))
    if key in _forms:
        return _forms[key]
    rs = np.random.RandomState(i * 7 + sides)
    half = []
    deep = point * 1.6
    for j in range(sides):
        a = (j + rs.uniform(-0.1, 0.1)) * TAU / sides
        d = np.array([math.cos(a), math.sin(a) / flat])
        d /= np.hypot(*d)
        half.append([d[0], d[1], 0, -rs.uniform(0.80, 1.0) * (1 if flat == 1 else math.hypot(math.cos(a), math.sin(a) * flat))])
        big = (0.80 if j % 2 else 1.18) if sides == 6 else 1.0       # quartz: three broad faces between three small ones
        n = norm((d[0] * point, d[1] * point, 1.0))
        half.append([*n, -rs.uniform(-0.02, 0.05) - (big - 1) * 0.35 * n[2]])
    half.append([0, 0, -1, -deep])
    hs = HalfspaceIntersection(np.array(half, float), np.array([0, 0, -deep * 0.8]))
    v = hs.intersections
    hull = ConvexHull(v)
    import bmesh
    bm = bmesh.new()
    vs = [bm.verts.new(p) for p in v[hull.vertices]]
    back = {k: j for j, k in enumerate(hull.vertices)}
    for s, eq in zip(hull.simplices, hull.equations):
        tri = [back[k] for k in s]
        a, b, c = (v[hull.vertices[k]] for k in tri)
        if np.cross(b - a, c - a) @ eq[:3] < 0:
            tri = tri[::-1]
        bm.faces.new([vs[k] for k in tri])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.03)
    bmesh.ops.dissolve_limit(bm, angle_limit=0.03, verts=bm.verts, edges=bm.edges)
    mark = bm.faces.layers.int.new('edge')
    edge = bmesh.ops.bevel(bm, geom=[e for e in bm.edges if max(x.co.z for x in e.verts) > -deep + 0.01], offset=0.04, segments=1, affect='EDGES', profile=0.5)['faces']
    for x in edge:
        x[mark] = 1
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.verts.index_update()
    pts = np.array([x.co for x in bm.verts])
    pts[:, 2] -= pts[:, 2].max()
    faces = np.array([[x.index for x in f.verts] for f in bm.faces])
    lit = np.repeat([float(x[mark]) for x in bm.faces], 3)      # 1 on the bevels, which catch the light
    bm.free()
    pts = pts[faces.reshape(-1)]        # no face shares its corners: each has its own tone
    faces = np.arange(len(pts)).reshape(-1, 3)
    foot = pts[:, 2] < -deep * 0.9
    pts[foot, 2] = -deep
    _forms[key] = (pts, faces, foot, deep, lit)
    return _forms[key]


def glass(ior=1.6, rough=0.035, clear=0.60, depth=9.0, glow=1.0, streak=0.45, edge=0.6):
    """Coloured by what light loses on its way through, not by paint. clear: how much is glass, the rest is the milky heart that
    keeps a crystal readable at the size of a fingernail. Shadow light passes tinted, or a druse would be black inside."""
    t = Nodes('glass')
    p = t.bsdf
    c, e = t.attr('col').outputs['Color'], t.attr('emi').outputs['Color']
    at = t('TexCoord').outputs['Object']
    veil = t.fit(t.noise(at, 14, 4, 0.7), 0.5, 0.72, 0, 1, True)        # inclusions: wisps of cloud
    t.put(p.inputs['Base Color'], t.blend(t.math('MULTIPLY', veil, streak), c, t.blend(0.6, c, (1, 1, 1, 1))))
    t.put(p.inputs['Transmission Weight'], t.math('SUBTRACT', clear, t.math('MULTIPLY', veil, 0.3 * streak)))
    p.inputs['IOR'].default_value, p.inputs['Roughness'].default_value = ior, rough
    p.inputs['Coat Weight'].default_value, p.inputs['Coat Roughness'].default_value = edge, 0.03
    t.put(p.inputs['Emission Color'], e)
    p.inputs['Emission Strength'].default_value = glow
    v = t('VolumeAbsorption', Color=t.attr('vol').outputs['Color'], Density=depth)
    t.L.new(v.outputs[0], t.out.inputs['Volume'])
    path = t('LightPath')
    m = t('MixShader', _0=path.outputs['Is Shadow Ray'], _1=p, _2=t('BsdfTransparent', Color=t.blend(0.45, c, (1, 1, 1, 1))))
    t.L.new(m.outputs[0], t.out.inputs['Surface'])
    return t.m


class Gems:
    """A bed of crystals. add and cluster take what geodes_lib.Crystals takes; deep is the heart, pale the tip."""

    def __init__(self, seed=1):
        self.rs, self.items, self.tips = np.random.RandomState(seed), [], []

    def add(self, at, axis, length, width, deep, pale, glow=0.2, sides=6, point=1.5, tip=True, flat=1.0, **_):
        w = norm(axis)
        u, v, _w = g.basis(w)
        a = self.rs.rand() * TAU
        u, v = u * math.cos(a) + v * math.sin(a), v * math.cos(a) - u * math.sin(a)
        self.items.append([np.asarray(at, float), np.stack([u, v, w]), length, width, col(deep), col(pale), glow, self.rs.randint(9), sides, point, flat, tip])
        if tip:
            self.tips.append(np.asarray(at, float) + w * length)

    def cluster(self, at, axis, length, width, deep, pale, n, glow=0.2, spread=0.7, **kw):
        u, v, w = g.basis(axis)
        self.add(at, w, length, width, deep, pale, glow, **kw)
        for i in range(n - 1):
            a = i * TAU / max(1, n - 1) + self.rs.rand() * 0.7
            s = u * math.cos(a) + v * math.sin(a)
            k = self.rs.uniform(0.38, 0.72)
            self.add(np.asarray(at) + s * width * 0.9, norm(w + s * spread * self.rs.uniform(0.6, 1.2)), length * k, width * (0.42 + k * 0.45),
                     deep, pale, glow, **{**kw, 'tip': False})

    def turn(self, r, move=(0, 0, 0)):
        for it in self.items:
            it[0], it[1] = r @ it[0] + move, it[1] @ r.T
        self.tips = [r @ t + move for t in self.tips]

    def build(self, mat=None, **kw):
        if not self.items:
            return None
        V, F, C, E, D = [], [], [], [], []
        n = 0
        for at, ax, ln, wd, deep, pale, glow, i, sides, point, flat, _ in self.items:
            pts, faces, foot, dp, lit = form(i, sides, point, flat)
            q = pts * wd
            cap = -pts[~foot, 2].min() * wd if (~foot).any() else 0
            q = np.where(foot[:, None], np.stack([q[:, 0] * 0.9, q[:, 1] * 0.9, np.full(len(q), -ln * 1.12)], 1), q)
            if cap > ln * 0.75:     # a stub: squeeze its point into the length it has
                q[~foot, 2] *= ln * 0.75 / cap
            t = np.clip(1 + q[:, 2] / ln, 0, 1)
            q = (q + (0, 0, ln)) @ ax
            V.append(at + q), F.append(faces + n)
            tri = q.reshape(-1, 3, 3)
            face = norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]))
            lean = np.repeat(face @ norm((-0.62, -0.5, 0.6)), 3)
            lean = 0.44 + 0.92 * smooth(-0.35, 0.9, lean)         # which way a face looks shows in its colour as well as in its light
            n += len(q)
            tone = self.rs.uniform(-0.1, 0.12)
            up = np.maximum(smooth(0.45, 1.15, t + tone), lit * (0.25 + 0.55 * t))
            c = mix(np.tile(np.clip(deep * (1 + tone), 0, 1), (len(q), 1)), pale, up) * lean[:, None]
            C.append(c), D.append(np.tile(mix(deep, pale, 0.30), (len(q), 1)))
            E.append(np.clip(mix(np.tile(deep, (len(q), 1)), pale, up * 0.7) * glow * (lean * (0.22 + 1.0 * t))[:, None], 0, 1))
        paint = Paint(n)
        paint.col, paint.emit = np.concatenate(C), np.concatenate(E)
        o = g.mesh(np.concatenate(V), np.concatenate(F), paint, mat or glass(**kw), soft=False)
        a = o.data.attributes.new('vol', 'FLOAT_COLOR', 'POINT')
        rgba = np.ones((n, 4), np.float32)
        rgba[:, :3] = lin(np.concatenate(D))
        a.data.foreach_set('color', rgba.ravel())
        return o


def spread(points, apart, n, rs, kept=None):
    """Indices of up to n points, none nearer than apart to another; kept = (points, apart) of what stands already."""
    order = rs.permutation(len(points))
    old = [] if kept is None else kept
    tree = cKDTree(np.array([q for q, _ in old])) if old else None
    gap = np.array([a for _, a in old]) if old else None
    if tree:
        near = tree.query_ball_point(points[order], 0.5 * (gap.max() + apart))
        ok = [all(np.sum((points[i] - old[j][0]) ** 2) > (0.5 * (old[j][1] + apart)) ** 2 for j in js) for i, js in zip(order, near)]
        order = order[np.array(ok, bool)] if len(order) else order
    cell, out = {}, []
    for i in order:
        c = tuple(np.floor(points[i] / apart).astype(int))
        if all(np.sum((points[i] - points[j]) ** 2) > apart * apart for dx in (-1, 0, 1) for dy in (-1, 0, 1) for dz in (-1, 0, 1)
               for j in cell.get((c[0] + dx, c[1] + dy, c[2] + dz), ())):
            cell.setdefault(c, []).append(i)
            out.append(i)
            old.append((points[i], apart))
            if len(out) == n:
                break
    return out


def lamp(at, colour, watts, size=0.12):
    """A light inside a stone."""
    d = bpy.data.lights.new('in', 'POINT')
    d.energy, d.color, d.shadow_soft_size = watts, lin(col(colour)), size
    o = bpy.data.objects.new('in', d)
    o.location = np.asarray(at) + g.SHIFT
    o.visible_camera = o.visible_glossy = o.visible_transmission = False     # its light, never its disc
    bpy.context.scene.collection.objects.link(o)
    return o


# ====================================================================== fibres
def fibres(points, sizes, radii, colours, rough=0.6):
    """Strands: points of all of them in a row, how many each has, radius and sRGB colour for each point."""
    c = bpy.data.hair_curves.new('hair')
    c.add_curves([int(s) for s in sizes])
    c.position_data.foreach_set('vector', (np.asarray(points) + g.SHIFT).astype(np.float32).ravel())
    r = c.attributes.get('radius') or c.attributes.new('radius', 'FLOAT', 'POINT')
    r.data.foreach_set('value', np.asarray(radii, np.float32))
    a = c.attributes.new('col', 'FLOAT_COLOR', 'POINT')
    rgba = np.ones((len(points), 4), np.float32)
    rgba[:, :3] = lin(np.asarray(colours))
    a.data.foreach_set('color', rgba.ravel())
    t = Nodes('hair')
    p = t.bsdf
    col_ = t.attr('col').outputs['Color']
    t.put(p.inputs['Base Color'], col_)
    p.inputs['Roughness'].default_value = rough
    p.inputs['Specular IOR Level'].default_value = 0.35
    light = t('BsdfTranslucent', Color=col_)            # leaves let the lamp through
    m = t('MixShader', _0=0.28, _1=p, _2=light)
    t.L.new(m.outputs[0], t.out.inputs['Surface'])
    c.materials.append(t.m)
    o = bpy.data.objects.new('hair', c)
    bpy.context.scene.collection.objects.link(o)
    return o


def moss(p, n, thick, seed=1, long=0.058, colours=('#1E4A12', '#4E9A1E', '#A6D83A', '#E2F57A'), apart=0.024, hairs=16):
    """Little stars of moss, close together: each a tuft of bent leaves, dark at the foot and lit at the tip. thick: 0..1 per point."""
    rs = np.random.RandomState(seed)
    at = np.where((thick > 0.35) & (n @ g.TOCAM > -0.35))[0]
    if not len(at):
        return None
    if len(at) > 260_000:
        at = rs.choice(at, 260_000, replace=False)
    roots = np.array(at)[spread(p[at], apart, 9000, rs)]
    P, N = p[roots], n[roots]
    m = len(roots)
    k = smooth(0.3, 0.8, thick[roots])
    # broad cushions: tone and length change from one to the next
    f1, _, who = cells(P + 0.03 * fbm(P, 4, 2, 2)[:, None], 4.4, 3)
    dome = np.clip(1 - f1, 0, 1)
    tone = np.clip(0.18 + 0.75 * dome + (who - 0.5) * 0.5 + rs.normal(size=m) * 0.10, 0, 1)
    steps = 5
    ln = long * (0.5 + 0.6 * k) * rs.uniform(0.75, 1.25, m) * (0.75 + 0.5 * dome)
    ref = norm(np.cross(N, np.tile((0.3, 0.2, 1.0), (m, 1))))
    other = np.cross(N, ref)
    a = (np.arange(hairs) * 2.399963)[None] + rs.uniform(0, TAU, (m, 1))
    lean = np.sqrt((np.arange(hairs) + 0.5) / hairs)[None] * rs.uniform(0.8, 1.15, (m, hairs))
    side = ref[:, None] * np.cos(a)[..., None] + other[:, None] * np.sin(a)[..., None]
    t = np.linspace(0, 1, steps)
    L = (ln[:, None] * rs.uniform(0.75, 1.15, (m, hairs)))[..., None, None]
    up = N[:, None, None] * (t * (1 - 0.35 * lean[..., None] * t))[..., None]
    out = side[:, :, None] * (lean[..., None] * (0.35 * t + 0.6 * t * t))[..., None]
    sag = np.array([0, 0, -0.22]) * (t * t)[None, None, :, None]
    pts = P[:, None, None] - N[:, None, None] * 0.006 + L * (up + out + sag)
    r = 0.0042 * (1 - 0.75 * t ** 1.5)[None, None] * np.ones((m, hairs, 1))
    ramp = [col(c) for c in colours]
    v = np.clip(tone[:, None, None] * 0.55 + t[None, None] * 0.62 - 0.12 + rs.normal(size=(m, hairs, 1)) * 0.05, 0, 1) * (len(ramp) - 1)
    i = np.minimum(v.astype(int), len(ramp) - 2)
    ramp = np.array(ramp)
    c = ramp[i] * (1 - (v - i))[..., None] + ramp[i + 1] * (v - i)[..., None]
    return fibres(pts.reshape(-1, 3), np.full(m * hairs, steps), r.reshape(-1), c.reshape(-1, 3))


def blade(points, normal, wide, colour, tip=None, rough=0.4, fold=0.25):
    """A leaf along points; wide is its half width. Folded a little along the middle."""
    pts = np.asarray(points, float)
    n = len(pts)
    t = np.linspace(0, 1, n)
    d = norm(np.gradient(pts, axis=0))
    s = norm(np.cross(d, normal))
    up = np.cross(s, d)
    w = wide * np.sin(np.pi * np.clip(t * 0.86 + 0.12, 0, 1)) ** 0.8
    w[-1] = 0
    v = np.concatenate([pts - s * w[:, None] + up * (w * fold)[:, None], pts, pts + s * w[:, None] + up * (w * fold)[:, None]])
    f = [[i + a * n, i + 1 + a * n, i + 1 + (a + 1) * n, i + (a + 1) * n] for a in (0, 1) for i in range(n - 1)]
    c = mix(np.tile(col(colour), (3 * n, 1)), col(tip or colour), np.tile(t, 3))
    c[n:2 * n] *= 0.8
    return v, np.array(f), c


def leaves(parts, rough=0.42):
    """Many blades as one mesh that lets the lamp through."""
    V, F, C, n = [], [], [], 0
    for v, f, c in parts:
        V.append(v), F.append(f + n), C.append(c)
        n += len(v)
    paint = Paint(n, rough=rough)
    paint.col = np.clip(np.concatenate(C), 0, 1)
    t = Nodes('leaf')
    c = t.attr('col').outputs['Color']
    t.put(t.bsdf.inputs['Base Color'], c)
    t.bsdf.inputs['Roughness'].default_value = rough
    m = t('MixShader', _0=0.35, _1=t.bsdf, _2=t('BsdfTranslucent', Color=c))
    t.L.new(m.outputs[0], t.out.inputs['Surface'])
    return g.mesh(np.concatenate(V), np.concatenate(F), paint, t.m)


def fern(at, out, long, seed=1, colours=('#0F5A2C', '#B4F06A')):
    """A frond: a bent stem with pairs of leaflets that grow smaller towards the tip."""
    rs = np.random.RandomState(seed)
    out = norm(out)
    side = norm(np.cross(out, (0.1, -1, 0.2)))
    up = np.cross(side, out)
    t = np.linspace(0, 1, 13)
    stem = np.asarray(at) + np.outer(t * long, out) + np.outer(-0.35 * long * t ** 2.2, (0, 0, 1)) + np.outer(0.12 * long * np.sin(t * 2), side)
    d = norm(np.gradient(stem, axis=0))
    parts = [blade(stem, up, long * 0.016, colours[0], colours[1])]
    for i in range(3, 13):
        k = math.sin(math.pi * min(1, 0.22 + 0.80 * t[i])) ** 0.8
        for s in (-1, 1):
            ln = long * 0.36 * k * rs.uniform(0.92, 1.08) + long * 0.02
            way = norm(np.cross(d[i], up) * s + d[i] * 0.5)
            q = np.linspace(0, 1, 6)
            parts.append(blade(stem[i] + np.outer(q * ln, way) - np.outer(0.16 * ln * q * q, up), up, long * 0.032 * (0.4 + 0.6 * k), colours[0], colours[1], fold=0.5))
    return parts


# ====================================================================== metal and cut stones
def metal(coat=0.15, grain=0.10, scratch=0.5, hammered=0.0):
    """Cast and worked metal in the colours of the paint: cloudy body, fine scratches, a dark patina in the corners."""
    t = Nodes('metal')
    p = t.bsdf
    at = t('TexCoord').outputs['Object']
    c, pbr = t.attr('col').outputs['Color'], t('SeparateColor', _0=t.attr('pbr').outputs['Color'])
    cloud, tiny = t.noise(at, 11, 4, 0.65), t.noise(at, 70, 3)
    c = t.blend(1.0, c, t.blend(t.fit(cloud, 0.3, 0.7, 0, 1), (*[1 - grain * 2] * 3, 1), (*[1 + grain] * 3, 1)), 'MULTIPLY')
    a = t('AmbientOcclusion', Distance=0.05)
    a.samples = 6
    c = t.blend(t.fit(a.outputs['AO'], 0.25, 0.8, 0.85, 0.0), c, t.blend(1.0, c, '#4A2A18', 'MULTIPLY'))
    t.put(p.inputs['Base Color'], c)
    t.put(p.inputs['Metallic'], pbr.outputs[1])
    t.put(p.inputs['Roughness'], t.math('ADD', pbr.outputs[0], t.fit(cloud, 0.3, 0.7, -0.07, 0.14), True))
    p.inputs['Coat Weight'].default_value, p.inputs['Coat Roughness'].default_value = coat, 0.1
    line = t.noise(t('Mapping', Vector=at, Scale=(12, 12, 160)).outputs[0], 1.0, 2)
    h = t.math('ADD', t.math('MULTIPLY', tiny, 0.5), t.math('MULTIPLY', line, scratch))
    if hammered:
        h = t.math('ADD', h, t.math('MULTIPLY', t.cells(at, 24).outputs['Distance'], hammered))
    t.put(p.inputs['Normal'], t('Bump', Strength=0.35, Distance=0.01, Height=h))
    return t.m


def brilliant(at, axis, r, deep, pale, mat, sides=8):
    """A round cut stone of glass over a dark back: table, star, kites, girdle, each edge bevelled."""
    import bmesh
    u, v, w = g.basis(axis)
    pts = [(0, 0, 0.50)]
    for k, h, off in ((1.0, -0.06, 0), (1.0, 0.04, 0), (0.80, 0.33, 0.5), (0.52, 0.50, 0)):
        pts += [(math.cos((i + off) * TAU / sides) * k, math.sin((i + off) * TAU / sides) * k, h) for i in range(sides)]
    pts.append((0, 0, -0.55))
    pts = np.array(pts)
    hull = ConvexHull(pts, qhull_options='QJ')
    bm = bmesh.new()
    vs = [bm.verts.new(p) for p in pts]
    for s, eq in zip(hull.simplices, hull.equations):
        a, b, c = pts[s]
        s = s if np.cross(b - a, c - a) @ eq[:3] > 0 else s[::-1]
        bm.faces.new([vs[i] for i in s])
    bmesh.ops.delete(bm, geom=[x for x in bm.verts if not x.link_faces], context='VERTS')
    bmesh.ops.dissolve_limit(bm, angle_limit=0.05, verts=bm.verts, edges=bm.edges)
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.025, segments=1, affect='EDGES', profile=0.5)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.verts.index_update()
    q = np.array([x.co for x in bm.verts])
    f = np.array([[x.index for x in y.verts] for y in bm.faces])
    bm.free()
    q = q[f.reshape(-1)]
    n = np.repeat(norm(np.cross(q[1::3] - q[::3], q[2::3] - q[::3])), 3, 0) @ np.stack([u, v, w])
    lit = 0.55 + 0.75 * smooth(-0.1, 0.95, n @ norm((-0.62, -0.5, 0.6)))
    paint = Paint(len(q))
    paint.col = np.clip(mix(np.tile(col(deep), (len(q), 1)), col(pale), 0.75 * smooth(1.08, 1.32, lit)) * lit[:, None], 0, 1)
    paint.emit = np.clip(paint.col * 0.5, 0, 1)
    o = g.mesh(np.asarray(at) + (q * r) @ np.stack([u, v, w]), np.arange(len(q)).reshape(-1, 3), paint, mat, soft=False)
    a = o.data.attributes.new('vol', 'FLOAT_COLOR', 'POINT')
    rgba = np.ones((len(q), 4), np.float32)
    rgba[:, :3] = lin(mix(col(deep), col(pale), 0.3))
    a.data.foreach_set('color', rgba.ravel())
    return o
