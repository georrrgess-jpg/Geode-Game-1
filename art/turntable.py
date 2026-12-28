"""Turntables: an object seen from a little above, turned about its upright axis under still light.

    from turntable import turn, bench
    python art/hammers.py turn wood        # the caller's own command, see there

`build()` makes the object upright with the middle of its head at the origin and returns nothing;
everything it links without a parent is turned together. Frame 8 of the 16 is the object at rest.
Frames are kept in GEAR_SCRATCH/turn/<name>, so a render that was stopped goes on where it was.
"""
import math
import os

import bpy
from mathutils import Vector
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

import hammers_lib as L
import rig
from hammers_lib import U

SCRATCH = os.environ.get('GEAR_SCRATCH', '/tmp/gear')
FRAMES, REST, COLS = 16, 8, 4
W, H = 384, 512          # one frame
SWEEP = 70.0             # degrees from the first frame to the last
YAW = 28.0               # how far the head is turned at rest
TILT = 18.0              # camera height, degrees
SPAN = 160.0             # units shown over the full height
DROP = 26.0              # the origin sits this far above the middle of the picture
FOOT = 93.0              # where the foot of the haft shows, units below the origin
SHADOW = (38, 18, 8)


def stage(build, yaw=YAW, span=SPAN, drop=DROP, tilt=TILT):
    """The scene with the object on its turntable. Returns the empty that turns it."""
    scene = rig.reset(view=span * U, tilt=tilt)
    cam = scene.camera
    a = math.radians(tilt)
    up = Vector((0, math.sin(a), math.cos(a)))
    aim = up * (-drop * U)
    far = 12.0
    cam.data.type = 'PERSP'
    cam.data.sensor_fit = 'VERTICAL'
    cam.data.sensor_height = cam.data.sensor_width = 36
    cam.data.lens = 18 / (span * U / 2 / far)
    cam.location = aim + Vector((0, -math.cos(a), math.sin(a))) * far
    # the light belongs round the object, wherever the camera points
    # what glass refracts is the dark of the room, not the bright studio
    scene.world.cycles_visibility.transmission = False
    scene.view_settings.exposure = 0.28
    # a long soft strip over the shoulder draws the bright line along metal and glass that a photograph has
    strip = rig._area((-1.2, -5.2, 5.4), 150, (1.0, 0.95, 0.86), 4.0)
    strip.data.shape, strip.data.size_y = 'RECTANGLE', 0.35
    root = L.group(L.collect(build))
    root['yaw'] = yaw
    root.rotation_euler = (0, 0, math.radians(yaw))
    return root


def shoot(root, frame, size, samples=32):
    """One frame as an RGBA image."""
    scene = bpy.context.scene
    root.rotation_euler = (0, 0, math.radians(root['yaw'] + (frame - REST) * SWEEP / (FRAMES - 1)))
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.cycles.samples = samples
    scene.cycles.adaptive_threshold = 0.04  # the empty part and the plain wood are done early
    # the same noise in every frame, or the metal crawls while it turns
    scene.cycles.seed = 3
    scene.render.use_persistent_data = True
    path = os.path.join(SCRATCH, 'turn', '_%d.png' % os.getpid())
    os.makedirs(os.path.dirname(path), exist_ok=True)
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    img = Image.open(path).convert('RGBA')
    img.load()
    os.remove(path)
    return img


def keyline(img, px=1.8, strength=0.9):
    """The warm ink edge every picture in the game has."""
    a = img.getchannel('A')
    big = a.resize((a.width * 2, a.height * 2), Image.LANCZOS)
    grown = big.filter(ImageFilter.MaxFilter(int(px * 2) * 2 + 1)).filter(ImageFilter.GaussianBlur(1.0))
    base = Image.new('RGBA', img.size, (*rig.INK, 0))
    base.putalpha(grown.resize(a.size, Image.LANCZOS).point(lambda v: int(v * strength)))
    base.alpha_composite(img)
    return base


def grounded(img):
    """The shadow where the foot meets the stand, 45 %, leaning away from the key light."""
    w, h = img.size
    k = h / SPAN
    x, y = w / 2, h / 2 + (FOOT - DROP) * k - 2 * k
    mask = Image.new('L', (w, h), 0)
    d = ImageDraw.Draw(mask)
    d.ellipse((x - 13 * k, y - 4 * k, x + 19 * k, y + 5 * k), fill=115)
    out = Image.new('RGBA', (w, h), (*SHADOW, 0))
    out.putalpha(mask.filter(ImageFilter.GaussianBlur(2.2 * k)))
    out.alpha_composite(img)
    return out


def _dress(img, glow, foot):
    alpha = img.getchannel('A')
    img = ImageEnhance.Color(img.convert('RGB')).enhance(1.12)
    img.putalpha(alpha)
    img = keyline(img)
    if glow:
        img = L.bloom(img, glow)
    return grounded(img) if foot else img


def frames_dir(name):
    return os.path.join(SCRATCH, 'turn', name)


def turn(build, name, frames=range(FRAMES), glow=0.0, samples=32):
    """Render what is missing of the 16 frames, then write hammer/<name>_turn.webp once all are there."""
    folder = frames_dir(name)
    os.makedirs(folder, exist_ok=True)
    root = None
    for i in frames:
        path = os.path.join(folder, '%02d.png' % i)
        if os.path.exists(path):
            continue
        root = root or stage(build)
        shoot(root, i, (W, H), samples).save(path)
        print('FRAME', name, i, flush=True)
    return sheet(name, glow)


def sheet(name, glow=0.0, group='hammer', limit=300_000):
    paths = [os.path.join(frames_dir(name), '%02d.png' % i) for i in range(FRAMES)]
    if not all(os.path.exists(p) for p in paths):
        return None
    page = Image.new('RGBA', (W * COLS, H * (FRAMES // COLS)), (0, 0, 0, 0))
    for i, p in enumerate(paths):
        page.paste(_dress(Image.open(p).convert('RGBA'), glow, True), ((i % COLS) * W, (i // COLS) * H))
    out = os.path.join(rig.ASSETS, group, name + '_turn.webp')
    for quality in (82, 76, 70, 64, 58):
        page.save(out, 'WEBP', quality=quality, alpha_quality=80, method=6)
        if os.path.getsize(out) <= limit:
            break
    print('SHEET', name, 'quality', quality, os.path.getsize(out), flush=True)
    return out


def bench(build, name, glow=0.0, size=448, samples=48, out=None):
    """The picture of the object at rest, square, in the frame src/render/hammerRenderer.ts slices."""
    img = _dress(shoot(stage(build), REST, (size, size), samples), glow, False)
    out = out or os.path.join(rig.ASSETS, 'hammer', name + '.webp')
    img.save(out, 'WEBP', quality=84, alpha_quality=90, method=6)
    a = img.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
    k = size / SPAN
    row = img.getchannel('A').point(lambda v: 255 if v > 160 else 0)
    face = row.crop((0, int((54 - 12) * k), size // 2, int((54 + 12) * k))).getbbox()
    print('BENCH', name, 'bounds %', [round(v / size * 100, 1) for v in a], 'face %.1f' % (80 - face[0] / k),
          os.path.getsize(out), flush=True)
    return img
