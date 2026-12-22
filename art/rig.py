"""Shared render rig so every sprite in the game has the same light, camera and finish.

Run a script with the bpy interpreter:  python art/<script>.py
    import rig
    rig.reset()                      # empty scene, lights, camera
    ...build objects around the origin, up = +Z, facing -Y...
    rig.render('icon/coin', 160)     # writes src/assets/icon/coin.webp
"""
import math
import os
import tempfile

import bpy
from mathutils import Vector
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, 'src', 'assets')
INK = (30, 27, 46)


def linear(hex_color):
    """'#RRGGBB' to the linear RGBA tuple Blender expects."""
    h = hex_color.lstrip('#')
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, 1.0)


def _area(loc, energy, color, size):
    light = bpy.data.lights.new('a', 'AREA')
    light.energy, light.color, light.size = energy, color, size
    obj = bpy.data.objects.new('a', light)
    obj.location = loc
    obj.rotation_euler = (-Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(obj)
    return obj


def _studio(scene):
    """A bright gradient sky with soft bands: what metal and gems reflect. Never visible itself."""
    world = bpy.data.worlds.new('w')
    scene.world = world
    world.use_nodes = True
    nodes, links = world.node_tree.nodes, world.node_tree.links
    coord = nodes.new('ShaderNodeTexCoord')
    split = nodes.new('ShaderNodeSeparateXYZ')
    remap = nodes.new('ShaderNodeMapRange')
    ramp = nodes.new('ShaderNodeValToRGB')
    links.new(coord.outputs['Generated'], split.inputs[0])
    links.new(split.outputs['Z'], remap.inputs['Value'])
    remap.inputs['From Min'].default_value = -1.0
    remap.inputs['From Max'].default_value = 1.0
    links.new(remap.outputs['Result'], ramp.inputs['Fac'])
    stops = [(0.0, '#5A3D8C'), (0.3, '#FF9D5C'), (0.46, '#FFD9A0'), (0.54, '#FFE9B8'), (0.62, '#FFF4DC'),
             (0.74, '#8FB8FF'), (0.9, '#FFFFFF'), (1.0, '#BFD4FF')]
    elements = ramp.color_ramp.elements
    elements[0].position, elements[0].color = stops[0][0], linear(stops[0][1])
    elements[1].position, elements[1].color = stops[-1][0], linear(stops[-1][1])
    for pos, col in stops[1:-1]:
        elements.new(pos).color = linear(col)
    bg = nodes['Background']
    links.new(ramp.outputs['Color'], bg.inputs['Color'])
    bg.inputs['Strength'].default_value = 1.0


def reset(view=2.6, tilt=14.0):
    """view = world units covered by the square image; tilt = camera elevation in degrees."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    cam = bpy.data.cameras.new('cam')
    cam.type, cam.ortho_scale = 'ORTHO', view
    obj = bpy.data.objects.new('cam', cam)
    a = math.radians(tilt)
    obj.location = (0, -10 * math.cos(a), 10 * math.sin(a))
    obj.rotation_euler = (math.radians(90) - a, 0, 0)
    scene.collection.objects.link(obj)
    scene.camera = obj
    # warm key from the upper left, cool fill from the right, two coloured rims from behind
    _area((-4, -5, 5), 650, (1.0, 0.94, 0.84), 3.0)
    _area((5, -3, 0.5), 220, (0.66, 0.78, 1.0), 4.0)
    _area((3.5, 4, 3), 500, (1.0, 0.55, 0.9), 2.0)
    _area((-4, 3, -1), 300, (0.45, 0.85, 1.0), 2.0)
    _studio(scene)
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 40
    scene.cycles.use_denoising = True
    scene.render.threads_mode = 'FIXED'
    scene.render.threads = 2  # several art jobs share four cores
    scene.render.film_transparent = True
    scene.view_settings.view_transform = 'Standard'
    return scene


def material(name, color, metal=0.0, rough=0.4, coat=0.0, emit=None, emit_strength=0.0,
             transmission=0.0, ior=1.45):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']

    def put(key, value):
        if key in p.inputs:
            p.inputs[key].default_value = value

    put('Base Color', linear(color) if isinstance(color, str) else color)
    put('Metallic', metal)
    put('Roughness', rough)
    put('Coat Weight', coat)
    put('Transmission Weight', transmission)
    put('IOR', ior)
    if emit:
        put('Emission Color', linear(emit))
        put('Emission Strength', emit_strength)
    return m


def gem(name, color, glow=0.12):
    """A saturated, glossy crystal that stays bright on a small sprite."""
    return material(name, color, metal=0.45, rough=0.07, coat=0.6, emit=color, emit_strength=glow)


def gold(name='gold', color='#FFD24A', rough=0.16):
    return material(name, color, metal=1.0, rough=rough, coat=0.4)


def steel(name='steel', color='#B9C4D6', rough=0.28):
    return material(name, color, metal=1.0, rough=rough)


def render(name, size, outline=2.0, quality=84, samples=None):
    """Render to src/assets/<name>.webp. outline = dark keyline in pixels (0 for none)."""
    scene = bpy.context.scene
    if samples:
        scene.cycles.samples = samples
    scene.render.resolution_x = scene.render.resolution_y = size
    with tempfile.TemporaryDirectory() as tmp:
        png = os.path.join(tmp, 'r.png')
        scene.render.filepath = png
        bpy.ops.render.render(write_still=True)
        img = Image.open(png).convert('RGBA')
    if outline > 0:
        k = int(outline * 2) | 1
        grown = img.getchannel('A').filter(ImageFilter.MaxFilter(max(3, k))).filter(ImageFilter.GaussianBlur(0.6))
        base = Image.new('RGBA', img.size, (*INK, 0))
        base.putalpha(grown)
        base.alpha_composite(img)
        img = base
    path = os.path.join(ASSETS, name + '.webp')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path, 'WEBP', quality=quality, method=6)
    return path
