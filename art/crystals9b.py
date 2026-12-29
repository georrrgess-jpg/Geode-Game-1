"""The crystals of places 6 to 9 as real gems (version 9): src/assets/crystal/<id>.webp at 384 px, heroes at 560 px.
Shapes come from art/crystals.py and art/lagoon_more.py, materials, light and finish from art/gems9_lib.py, the ladder of stands
from art/crystals9.py: one family with places 1 to 5. Here are the rocks of the four late places and what burns inside
their great stones: a sun of lava, a ring of light round nothing, a flame that never goes out, a galaxy with its stars.

    python art/crystals9b.py [--preview DIR | --out DIR] [--part 0/2] [id ...]
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import crystals as K  # noqa: E402
import lagoon_more  # noqa: E402
import gems9_lib as G  # noqa: E402
import crystals9 as A  # noqa: E402  (puts the glass under the shapes)
import bmesh  # noqa: E402
import bpy  # noqa: E402
import icons_lib as L  # noqa: E402
import rig  # noqa: E402
from mathutils import Vector  # noqa: E402

lagoon_more.crystal_shapes(K)
rad, TAU, Glass = math.radians, math.tau, G.Glass


# ---------- the rock of each place ----------


def lava_rock():
    """Basalt with a crust that glows from below: fire in its cracks, brightest low down."""
    t = G.Tree('lava-rock')
    at = t.coords('Object')
    warp = t.new('VectorMath', _set=dict(operation='ADD'), i0=at, i1=t.new('VectorMath', _set=dict(operation='SCALE'), i0=t.noise(at, 3.0, 5, out=1), Scale=0.45))
    crack = t.cells(warp, 2.5, 'DISTANCE_TO_EDGE')
    n1, n2 = t.noise(at, 3.0, 7, 0.65), t.noise(at, 22, 4, 0.7)
    color = t.ramp(t.math('ADD', t.math('MULTIPLY', n1, 0.6), t.math('MULTIPLY', n2, 0.4)), (0.32, '#120C0C'), (0.5, '#33262A'), (0.7, '#6E5A56'))
    color = t.tint(t.math('MULTIPLY', G.edges(t), 0.7), color, '#A08478')
    river = t.ramp(crack, (0.0, '#FFE25A'), (0.02, '#FF6A10'), (0.06, '#8A1400'), (0.1, '#000000'))
    h = t.math('ADD', t.math('MULTIPLY', n2, 0.7), t.span(crack, 0.0, 0.09, 0.0, 1.0))
    return t.out(t.body(color, 0.55, coat=0.15, normal=t.bump(h, 0.8, 0.045), glow=river, glow_k=2.4))


def marble():
    """The white marble of the vault with veins of gold."""
    t = G.Tree('marble')
    at = t.coords('Object')
    cloud = t.noise(at, 1.7, 6, 0.6, 0.8)
    vein = t.span(t.math('ABSOLUTE', t.math('SUBTRACT', t.noise(at, 1.5, 7, 0.62, 1.5), 0.5)), 0.0, 0.03, 1.0, 0.0)
    fine = t.span(t.math('ABSOLUTE', t.math('SUBTRACT', t.noise(at, 3.4, 7, 0.65, 1.2), 0.5)), 0.0, 0.02, 0.6, 0.0)
    color = t.ramp(cloud, (0.3, '#A89C92'), (0.5, '#E2D8CC'), (0.7, '#F8F2EA'))
    color = t.tint(fine, color, '#8A7468')
    color = t.tint(t.span(G.hollow(t), 0.85, 0.3, 0.0, 0.8), color, '#5A3A26')
    stone = t.body(color, 0.18, coat=0.7, sub=0.1)
    return t.out(t.mix(vein, stone, t.body('#FFC43A', 0.2, metal=1.0, normal=t.bump(vein, 0.4, 0.02))))


def place_stone(tier):
    return {6: lava_rock, 7: marble,
            8: lambda: G.stone('#141A34', '#36446E', '#6478A8', '#B4C4EC', wet=0.2, cracks=0.3, glint='#C89CFF', scale=1.2),
            9: lambda: G.stone('#7A5434', '#C89A68', '#ECCB96', '#FFF2D4', layers=0.45, wet=0.25, cracks=0.4, scale=1.3)}[tier]()


A.place_stone = place_stone


# ---------- the fire inside the great ones ----------


def light_mat(name, color, strength):
    m = bpy.data.materials.get(name)
    if m:
        return m
    t = G.Tree(name)
    return t.out(t.new('Emission', Color=color, Strength=strength))


def molten(name, dark, main_, hot, strength=2.2, scale=2.6):
    """Something that burns: dark skin, bright rivers."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    where, tex, ramp, e = (n.new('ShaderNode' + k) for k in ('TexCoord', 'TexNoise', 'ValToRGB', 'Emission'))
    tex.inputs['Scale'].default_value, tex.inputs['Detail'].default_value, tex.inputs['Distortion'].default_value = scale, 5.0, 1.4
    el = ramp.color_ramp.elements
    el[0].position, el[0].color = 0.36, rig.linear(dark)
    el[1].position, el[1].color = 0.68, rig.linear('#FFFFFF')
    el.new(0.47).color = rig.linear(main_)
    el.new(0.57).color = rig.linear(hot)
    e.inputs['Strength'].default_value = strength
    l.new(where.outputs['Object'], tex.inputs['Vector'])
    l.new(tex.outputs['Fac'], ramp.inputs['Fac'])
    l.new(ramp.outputs['Color'], e.inputs['Color'])
    l.new(e.outputs[0], n['Material Output'].inputs['Surface'])
    return m


def ember(at, r, mat, scale=(1, 1, 1)):
    o = L.ball(at, r, mat, scale=scale)
    o['gem'] = 1
    return o


def thread(points, r, color, strength, taper=None):
    o = L.tube(points, r, light_mat('thread' + color, color, strength), taper=taper)
    o['gem'] = 1
    return o


def twinkle(at, r, color='#FFFFFF', strength=3.0):
    """A star of four points, seen face on."""
    x, y, z = at
    pts = [(x + math.cos(rad(45 * i)) * r * (1 if i % 2 == 0 else 0.16), z + math.sin(rad(45 * i)) * r * (1 if i % 2 == 0 else 0.16)) for i in range(8)]
    o = L.mesh([(a, y, b) for a, b in pts], [list(range(8))], light_mat('twinkle' + color, color, strength))
    o['gem'] = 1


def fire_galaxy(c):
    """Stars strewn along the arms, a thread of light in each, and a sun with a halo in the middle."""
    rnd, cz = random.Random(11), 0.5
    for start, big, color in ((20, True, '#D8B8FF'), (200, True, '#C8FFFF'), (110, False, '#E0C0FF'), (290, False, '#FFD0F8')):
        def on(t, off=0.0):
            a, r = rad(start + t * (205 if big else 120)), 0.3 + (0.86 if big else 0.52) * t ** 0.85 + off
            return math.cos(a) * r, 0.0 if big else 0.12, cz + math.sin(a) * r * 0.96
        thread([on(0.1 + 0.8 * i / 12) for i in range(13)], 0.026 if big else 0.016, color, 2.4, taper=[0.3 + 0.7 * math.sin(math.pi * (i + 0.5) / 13) for i in range(13)])
        for _ in range(26 if big else 10):
            t = rnd.uniform(0.12, 0.9)
            x, y, z = on(t, rnd.gauss(0, 0.075 if big else 0.035))
            ember((x, y - rnd.uniform(-0.05, 0.09), z), rnd.choice((0.008, 0.01, 0.013, 0.02)), light_mat('star', '#FFFFFF', 4.0))
    twinkle((0, -0.5, cz), 0.26, '#FFFFFF', 2.0)


def v_infernal(c, m, side, deep):
    """A clear globe of fire opal; in it a sun of lava turns, wrapped in tongues of flame. Three claws hold it."""
    s, cz, r = c['seed'], 0.34, 0.78
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=r)
    verts, faces = [(v.co.x, v.co.y * 0.92, v.co.z + cz) for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces]
    bm.free()
    K.gem_obj(verts, faces, Glass('globe', '#FF8A3A', '#FFE2A0', depth=0.5, ior=1.32, glow=0.12, flaws=0, lines=0), seed=s, bev=0.008)
    core = molten('core', '#4A0400', '#FF3A00', '#FFC21E', 2.0, 2.3)
    ember((0, 0, cz), 0.44, core)
    rnd = random.Random(4)
    for i in range(16):
        a = i * TAU / 16 + rnd.uniform(-0.1, 0.1)
        q, bend = rnd.uniform(0.56, 0.68), 0.34
        thread([(math.cos(a) * 0.4, -0.06, cz + math.sin(a) * 0.4), (math.cos(a + bend * 0.5) * 0.52, -0.1, cz + math.sin(a + bend * 0.5) * 0.52),
                (math.cos(a + bend) * q, -0.04, cz + math.sin(a + bend) * q)], 0.075, '#FF8A14', 1.7, taper=[1, 0.7, 0.05])
    K.TIPS += [Vector((-0.3, -r * 0.8, cz + 0.36)), Vector((0.38, -r * 0.7, cz - 0.12))]
    z = K.BASE_Z - 0.14
    for i, (x, y, lean, ln, g) in enumerate([(-0.5, -0.2, -38, 0.7, side), (0.5, -0.2, 40, 0.64, deep), (-0.68, 0.1, -54, 0.62, deep), (0.7, 0.1, 56, 0.58, side)]):
        K.pt(g, x, z, ln, 0.12, lean=lean, y=y, seed=s + i)
    K.claws(c, [[(d * 0.42, -0.3, -0.62), (d * 0.8, -0.4, -0.2), (d * 0.76, -0.45, 0.2), (d * 0.6, -0.52, 0.36)] for d in (-1, 1)]
            + [[(0.0, -0.5, -0.66), (0.0, -0.84, -0.42), (0.0, -0.82, -0.2)]], 0.066)


def fire_void(c):
    """A black sun in the depth, and the ring of light that falls into it."""
    for z, r, thick, col, st in ((0.7, 0.62, 0.014, '#FFD6FF', 4.0), (0.62, 0.5, 0.01, '#8AD8FF', 3.0)):
        o = L.ring((0, 0, z), r, thick, light_mat('ring' + col, col, st), rot=(0, rad(5), 0))
        o['gem'] = 1
    rnd = random.Random(3)
    for _ in range(46):
        a, z = rnd.uniform(0, TAU), rnd.uniform(-0.1, 1.05)
        r = (0.2 + 0.72 * max(0.05, min(z + 0.3, 1.0))) * rnd.uniform(0.35, 0.8)
        ember((math.cos(a) * r, math.sin(a) * r * 0.6, z), rnd.choice((0.007, 0.01, 0.014)), light_mat('star', '#FFFFFF', 4.0))


def fire_phoenix(c):
    """A flame that never goes out, and a glowing quill in every feather."""
    for x, h, r, col in ((0, 0.86, 0.17, '#FF7A1E'), (-0.1, 0.5, 0.1, '#FFB02E'), (0.11, 0.58, 0.1, '#FFB02E'), (0, 0.5, 0.09, '#FFF0A8')):
        y = -0.3 if col != '#FFF0A8' else -0.42
        thread([(x, y, -0.42), (x * 1.3, y, -0.42 + h * 0.3), (x * 0.4, y, -0.42 + h * 0.7), (x * 0.7 + 0.03, y, -0.42 + h)], r, col, 1.5, taper=[0.5, 1.0, 0.5, 0.04])
    for d in (-1, 1):
        for z0, x0, ln, ang, r in ((-0.34, 0.26, 2.0, 66, 0.026), (-0.56, 0.22, 1.34, 100, 0.02)):
            pts = [(-d * (t ** 2.2) * ln * 0.66, t * ln) for t in (0.12, 0.3, 0.5, 0.7, 0.88)]
            flat = K.spun(pts, d * x0, z0, d * ang)
            thread([(x, 0.14 if ln == 2.0 else 0.04, z) for x, z in flat], r, '#FFC24A', 2.2, taper=[1, 1, 0.8, 0.6, 0.2])


def fire_heart(c):
    o = ember((0, 0.02, 0.36), 0.25, molten('blood', '#8A0A00', '#FF4A00', '#FFD23F', 1.8, 3.0), scale=(1.15, 0.45, 1.0))
    return o


def fire_charred(c):
    """The glass still smoulders at its root."""
    rnd = random.Random(6)
    for _ in range(26):
        z = -0.55 + abs(rnd.gauss(0, 0.34))
        ember((rnd.uniform(-0.75, 0.1), rnd.uniform(-0.05, 0.06), z), rnd.choice((0.01, 0.014, 0.022)), light_mat('cinder', '#FF7A1E', 3.5))


def fire_dust(c):
    for x, z, r in ((-0.3, 0.3, 0.2), (0.64, 0.98, 0.12), (0.72, -0.1, 0.12)):
        ember((x, 0, z), r * 0.42, light_mat('spark', '#FFF2C0', 3.2))
        twinkle((x, -0.05, z), r, '#FFE6A8', 3.0)


def fire_nebula(c):
    rnd = random.Random(8)
    for i in range(34):
        a = rad(rnd.uniform(80, 306))
        r = rnd.uniform(0.74, 0.92)
        ember((math.cos(a) * r, rnd.uniform(-0.14, 0.05), 0.42 + math.sin(a) * r), rnd.choice((0.009, 0.012, 0.02)), light_mat('star', '#FFFFFF', 4.0))
    thread([(math.cos(rad(90 + i * 20)) * 0.84, 0, 0.42 + math.sin(rad(90 + i * 20)) * 0.84) for i in range(11)], 0.05, '#7FE0FF', 1.5,
           taper=[0.2 + 0.8 * math.sin(math.pi * (i + 0.5) / 11) for i in range(11)])


def fire_pulsar(c):
    ember((0, -0.1, 0.42), 0.13, light_mat('pulse', '#FF9AE8', 1.5))


def fire_opal(c):
    """Flakes of pure colour hang in the five arms: the play that makes an opal."""
    rnd = random.Random(21)
    hues = ('#FF3D8A', '#FF9A1E', '#3DF07A', '#1EC8FF', '#8A5AFF', '#FFE04A')
    for i in range(70):
        a, q = rad(90 + 72 * (i % 5)), rnd.uniform(0.12, 0.8)
        off = rnd.uniform(-1, 1) * 0.24 * (1.0 - q)
        x, z, r = math.cos(a) * q - math.sin(a) * off, 0.42 + math.sin(a) * q + math.cos(a) * off, rnd.uniform(0.03, 0.075) * (1.15 - 0.7 * q)
        n, turn = rnd.choice((4, 5, 6)), rnd.uniform(0, 6)
        pts = [(x + math.cos(turn + k * TAU / n) * r * rnd.uniform(0.7, 1.2), rnd.uniform(-0.05, 0.05), z + math.sin(turn + k * TAU / n) * r * rnd.uniform(0.7, 1.2)) for k in range(n)]
        color = hues[(i * 5 + i // 5) % 6]
        L.mesh(pts, [list(range(n))], light_mat('flake' + color, color, 1.5))['gem'] = 1


SPECIAL = {'infernal-core': v_infernal}
FIRE = {'charred-glass': fire_charred, 'galaxy-soul': fire_galaxy, 'void-diamond': fire_void, 'phoenix-ruby': fire_phoenix, 'lava-heart': fire_heart,
        'dust-fragment': fire_dust, 'nebula-shard': fire_nebula, 'pulsar-crystal': fire_pulsar, 'starlight-opal': fire_opal}
SPARKS = {'void-diamond': 0.4, 'starlight-opal': 0.4, 'moon-quartz': 0.2}  # small coloured lights, as in a diamond
OLD_JEWELS = K.jewels


def jewels(c):
    a, b, d = OLD_JEWELS(c)
    if c['id'] == 'charred-glass':  # black glass, and one splinter that still glows
        b = Glass('b', '#FF6A14', '#FFD08A', depth=0.6, glow=0.9)
        a.cut, d.cut = lambda: a, lambda: d
    return a, b, d


K.jewels = jewels
A.WAYS.update({
    'charred-glass': dict(main='#3C2468', depth=1.7, glow=0.9, ior=1.38, lines=0.0), 'ember-flint': dict(main='#E8601C', depth=0.8, glow=0.5),
    'magma-garnet': dict(main='#E8183A', depth=1.9, glow=1.0, ior=1.5), 'phoenix-ruby': dict(main='#F01A5C', depth=0.8, glow=0.5), 'lava-heart': dict(depth=0.6, glow=0.5),
    'gilt-calcite': dict(depth=0.7, glow=0.5), 'imperial-topaz': dict(main='#FF7A10', depth=1.3, glow=0.6), 'crown-sapphire': dict(main='#2F5CF0', depth=0.7, glow=0.6),
    'starlight-opal': dict(play=0.8, glow=0.22, depth=1.5), 'moon-quartz': dict(milk=0.18, glow=0.24), 'dust-fragment': dict(main='#7A50EA', depth=2.4, glow=0.9),
    'nebula-shard': dict(depth=0.7, glow=0.5), 'pulsar-crystal': dict(depth=0.7, glow=0.5), 'void-diamond': dict(main='#5A26C8', ior=1.8, depth=1.25, glow=0.55),
    'galaxy-soul': dict(depth=0.7, glow=0.55), 'coral-branch': dict(main='#FF4238', milk=0.12, depth=1.1, glow=0.45), 'shell-agate': dict(milk=0.3), 'tide-queen': dict(depth=0.7, glow=0.5),
    'lagoon-aquamarine': dict(depth=0.7, glow=0.45),
})


def two_tone(name, color, color2, **kw):
    """The ametrine of the sceptre: gold above, violet below, as it grows. Its colour lies in the skin, so that it can change on the way."""
    if name != 'sceptre':
        return Glass(name, color, color2, **{k: v for k, v in kw.items() if k in ('core', 'lift')})
    g = Glass(name, '#F0B030', '#FFF0B0', glow=0.0)

    def make(thick):
        t = G.Tree(name)
        at = t.coords('Object')
        z = t.new('SeparateXYZ', 2, i0=at)
        x = t.new('SeparateXYZ', 0, i0=at)
        k = t.math('ADD', t.math('ADD', z, t.math('MULTIPLY', x, -0.3)), t.math('MULTIPLY', t.math('SUBTRACT', t.noise(at, 3, 4), 0.5), 0.3))
        q = t.span(k, 0.2, 0.75)
        color = t.tint(q, '#BE94FF', '#FFD65A')
        plane = t.new('Attribute', 'Fac', _set=dict(attribute_name='plane'))
        glass = t.new('BsdfGlass', Color=color, Roughness=0.0, IOR=1.7)
        back = t.new('NewGeometry', 'Backfacing')
        inner = t.new('Emission', Color=t.tint(q, '#8A3CFF', '#FFB010'), Strength=t.math('MULTIPLY', back, t.math('ADD', 0.1, t.math('MULTIPLY', plane, 0.8))))
        shadow = t.new('LightPath', 'Is Shadow Ray')
        return t.out(t.mix(shadow, t.add(glass, inner), t.new('BsdfTransparent', Color=color)))
    g._make = make
    return g


def sea_glass(name, color, color2, stops=None, **_):
    """Glass the sea has worn: a frosted skin, clouds of milk near its root, light all through it."""
    if name not in ('aqua', 'blue', 'warm'):
        return Glass(name, color, color2)
    return Glass(name, {'aqua': '#12CFA0', 'blue': '#1E86F0', 'warm': '#FF8A1E'}[name], stops[4], frost=0.3, milk=0.3, depth=1.3, glow=0.8, ior=1.33, lines=0.1)


def calcite(name, color, color2, **_):
    return Glass(name, L.mix(color, '#F09A1E', 0.45), color2, depth=1.0, glow=0.3, ior=1.6, lines=0.8)


def v_topaz(c, m, side, deep):
    """The great trillion with a small table and a deep back: more facets that catch fire, and golden needles within."""
    old = K.brilliant
    K.brilliant = lambda *a, **k: old(*a, **{**k, 'table': 0.3, 'back': 1.15})
    try:
        K.v_trillion(c, m, side, deep)
    finally:
        K.brilliant = old
    rnd = random.Random(9)
    for i in range(15):
        a, r0, r1 = rnd.uniform(0, TAU), rnd.uniform(0.02, 0.14), rnd.uniform(0.3, 0.56)
        thread([(math.cos(a) * r0, 0.02, 0.02 + math.sin(a) * r0), (math.cos(a) * r1, rnd.uniform(-0.12, 0.08), 0.02 + math.sin(a) * r1)], 0.011, '#FFE48A', 2.6, taper=[1, 0.2])


def quiet(**way):
    """A gem of large flat planes: less bending, so that they show its colour and not the grey of the room."""
    def make(name, color, color2='#FFFFFF', **_):
        g = Glass(name, way.get('main', color) if name != 'red2' else color, color2, **{k: v for k, v in way.items() if k != 'main'})
        g.cut, g.ripple = lambda: g, 0.03
        return g
    return make


SPECIAL.update({'magma-garnet': A.with_gem(K.v_garnet, quiet(main='#CC0A2C', depth=1.5, glow=0.8, ior=1.46, lines=0.0)), 'dust-fragment': A.with_gem(K.v_fragments, quiet(main='#6E3CE6', depth=1.4, glow=1.1, ior=1.42, lines=0.0)), 'imperial-topaz': v_topaz, 'sovereign-prism': A.with_gem(K.v_obelisk, two_tone), 'sea-glass': A.with_gem(K.VARIANTS['sea-glass'], sea_glass),
                'gilt-calcite': A.with_gem(K.v_giltstair, calcite)})


def model(c, m, side, deep):
    before = L.names()
    SPECIAL.get(c['id'], K.VARIANTS.get(c['id'], K.SHAPES[c['shape']]))(c, m, side, deep)
    if c['id'] == 'sea-glass':
        for o in L.objects_since(before):
            if o.type == 'MESH' and o.data.materials and o.data.materials[0].name.split('.')[0] in ('aqua', 'blue', 'warm'):
                o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
    if c['id'] in ('pearl-drop', 'pearl-moon', 'tide-queen'):  # their pearls get the new lustre
        lustre = G.pearl(('#D8809A', '#E8C49A', '#7FB0E0'))
        for o in L.objects_since(before):
            if o.type == 'MESH' and o.data.materials and o.data.materials[0] and 'pearl' in o.data.materials[0].name:
                o.data.materials[0] = lustre
    FIRE.get(c['id'], lambda _c: None)(c)


def main(wanted, preview=None, part=(0, 1)):
    rows = [c for c in K.catalog() if c['tier'] >= 6 and (not wanted or c['id'] in wanted)]
    for c in rows[part[0]::part[1]]:
        tips = G.render(K, c, model, A.stand, preview, samples=48, fire=SPARKS.get(c['id'], 0.0), limit=(40000, 64000))
        if not preview:
            K.write_meta({c['id']: tips})
        print('crystal', c['id'], flush=True)


if __name__ == '__main__':
    args, opts = sys.argv[1:], {}
    for flag in ('--preview', '--part', '--out'):
        if flag in args:
            i = args.index(flag)
            opts[flag] = args[i + 1]
            del args[i:i + 2]
    if '--preview' in opts:
        os.makedirs(opts['--preview'], exist_ok=True)
    if '--out' in opts:
        rig.ASSETS = opts['--out']
        K.META = os.path.join(rig.ASSETS, 'crystalMeta.ts')
        os.makedirs(os.path.join(rig.ASSETS, 'crystal', 'hero'), exist_ok=True)
    main(args, opts.get('--preview'), tuple(int(v) for v in opts.get('--part', '0/1').split('/')))
