"""The star shard at its proper size: a cut sapphire star in a gold ring, for the prestige scene and its sheet.

    foot    the turned walnut and brass foot a won trophy stands on (land/foot)

python art/star.py [folder for a look instead of the asset] [foot]
"""
import itertools
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: F401,E402  before bmesh
import icons_lib as L  # noqa: E402
import rig  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402

TAU = math.tau
KEY = Vector((-0.5, -0.55, 0.68)).normalized()


def cut_star():
    """Eight points, four long: a ridge to every tip, a crown of kites and an eight-sided table that catches the lamp."""
    reach = [1.5, 1.0, 1.3, 1.0, 1.5, 1.0, 1.3, 1.0]
    tip, dale, crown, table = [], [], [], []
    for i in range(8):
        a, b = i / 8 * TAU + math.pi / 2, (i + 0.5) / 8 * TAU + math.pi / 2
        tip.append((math.cos(a) * reach[i], 0, math.sin(a) * reach[i]))
        dale.append((math.cos(b) * 0.66, -0.06, math.sin(b) * 0.66))
        crown.append((math.cos(a) * 0.56, -0.36, math.sin(a) * 0.56))
        table.append((math.cos(b) * 0.33, -0.5, math.sin(b) * 0.33))
    verts = tip + dale + crown + table + [(0, 0.45, 0)]
    T, D, C, B = 0, 8, 16, 24
    faces = []
    for i in range(8):
        j, p = (i + 1) % 8, (i - 1) % 8
        faces += [[T + i, D + i, C + i], [T + i, C + i, D + p],          # the two flanks of a point
                  [C + i, D + i, B + i], [D + i, C + j, B + i],          # kites round the crown
                  [C + i, B + i, B + p], [D + i, T + i, 32], [T + j, D + i, 32]]
    faces.append([B + i for i in range(8)])
    pts = [Vector(v) for v in verts]

    order = itertools.count()

    def tone(_, __):  # called face by face, in order
        k = next(order)
        f = faces[k % len(faces)]
        if len(f) == 8:
            return 0.66
        n = (pts[f[1]] - pts[f[0]]).cross(pts[f[2]] - pts[f[0]]).normalized()
        n = -n if n.y > 0 else n
        lit = max(0.0, n.dot(KEY))
        return min(0.8, 0.12 + 0.56 * lit ** 1.4 + (0.1 if (k * 5) % 7 == 0 else 0))

    L.mesh(verts, faces, L.stone('sapphire', 0.34, cells=2.4, amount=0.16), bev=0.012, bev_seg=1, seed=3, tone=tone)


def model():
    before = L.names()
    cut_star()
    gold = L.names()
    m = L.brass()
    L.ring((0, 0, 0), 1.08, 0.085, m, rot=(0, 0, 0))
    for a in (28, 152, 270):
        L.ball((math.cos(math.radians(a)) * 1.08, math.sin(math.radians(a)) * 1.08, 0), 0.15, L.pale_brass())
    ring = L.objects_since(gold)
    L.turn(ring, math.radians(20), axis='X')
    L.turn(ring, math.radians(-18))
    return L.objects_since(before)


def foot():
    """Seen a little from above: a brass dish on a short neck, a round of walnut, a brass rim under it, a plaque."""
    m, b, p = L.walnut('x'), L.brass(), L.pale_brass()
    L.lathe([(0, 0.62), (1.24, 0.62), (1.32, 0.56), (1.3, 0.48), (1.0, 0.38), (0.62, 0.3), (0.5, 0.2), (0.58, 0.1), (0.86, 0.04), (0, 0.04)], b)
    L.ring((0, 0, 0.6), 1.27, 0.05, p, rot=(0, 0, 0))
    L.lathe([(0, 0.06), (0.98, 0.06), (1.08, 0.0), (1.16, -0.12), (1.2, -0.42), (0, -0.42)], m)
    L.lathe([(0, -0.4), (1.27, -0.4), (1.33, -0.46), (1.33, -0.55), (1.27, -0.61), (0, -0.61)], b)
    L.pillow([(-0.42, -0.35), (0.42, -0.35), (0.42, -0.07), (-0.42, -0.07)], 0.08, p, y=-1.17, bulge=0.1, width=0.12)


def main_foot(folder=None):
    rig.reset(view=3.2, tilt=16)
    foot()
    L.bpy.context.scene.view_settings.exposure = -0.4
    img = L.shoot(900, 32)
    img = img.crop(img.getchannel('A').point(lambda v: 255 if v > 12 else 0).getbbox())
    img = L.grade(img, sat=1.1, contrast=1.08).resize((400, round(img.height * 400 / img.width)), L.Image.LANCZOS)
    if folder:
        img.save(os.path.join(folder, 'foot.png'))
    else:
        print(img.size, L.save(img, 'land/foot', quality=84))


def main(folder=None):
    rig.reset(view=3.8, tilt=4)
    L.studio()
    model()
    L.bpy.context.scene.view_settings.exposure = -0.45
    img = L.shoot(1024, 48)
    img = L.finish(img, 512, margin=10, bounce=(150, 220, 255), rim=0.45, bloom=0.35, line=0, sat=1.1, contrast=1.12)
    if folder:
        img.save(os.path.join(folder, 'shard.png'))
    else:
        print(L.save(img, 'land/shard', quality=84))


if __name__ == '__main__':
    where = [a for a in sys.argv[1:] if a != 'foot'][:1]
    main_foot(*where) if 'foot' in sys.argv else main(*where)
