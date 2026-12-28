"""Runs a script of buddies built on buddies2.py, with notes and a boxes file of its own.

    import buddies2 as B
    from buddies_run import run
    run('buddies3', '_boxesB1', CAST, HATCH, effects)     # at the end, under __main__

CAST: id -> function that builds a Figure. HATCH: id -> (make(which), names). effects: a function, or None;
it draws the small extras (B.painted). A hatch picture that reaches below the feet: HATCH[id] = (make, names, up).

    python art/<script>.py black [id ...] | look <id> | parts <id> [part ...|rest] | still <id> | effects | hatch <id> [name ...] | boxes
"""
import json
import os
import sys

import buddies2 as B
from PIL import Image


def still(who):
    """The portrait of the roster, 320 px, laid together from the finished parts."""
    fig_order = list(B.CAST[who]().parts)
    have = json.load(open(B.BOXES))
    size, k = 320, 2.0
    names = [n for n in fig_order if n not in B.EXTRA and f'{who}_{n}' in have]
    bx = [have[f'{who}_{n}']['box'] for n in names]
    x0, y0 = min(b[0] for b in bx), min(b[1] for b in bx)
    x1, y1 = max(b[0] + b[2] for b in bx), max(b[1] + b[3] for b in bx)
    k = min(size * 0.89 / (x1 - x0), size * 0.865 / (y1 - y0))
    ox, oy = size / 2 - k * (x0 + x1) / 2, size * 0.92 - k * y1
    big = Image.new('RGBA', (size * 3, size * 3))
    for n, b in zip(names, bx):
        img = Image.open(os.path.join(B.rig.ASSETS, 'buddy', f'{who}_{n}.webp')).convert('RGBA')
        img = img.resize((max(1, round(b[2] * k * 3)), max(1, round(b[3] * k * 3))), Image.LANCZOS)
        layer = Image.new('RGBA', big.size)
        layer.paste(img, (round((ox + b[0] * k) * 3), round((oy + b[1] * k) * 3)))
        big.alpha_composite(layer)
    print('STILL', who, B.save(big.resize((size, size), Image.LANCZOS), f'buddy/{who}_still', 84), flush=True)


def boxes(script, file):
    have = json.load(open(B.BOXES))
    row = lambda k, v: f"  {k}: [{', '.join(map(str, v))}],"  # noqa: E731
    out = [f'/** Written by art/{script}.py: where each picture lies and turns, in drawn units (feet at 0,0, 100 tall). */',
           'type Box = readonly [number, number, number, number];', 'export const BOX: Readonly<Record<string, Box>> = {']
    out += [row(k, v['box']) for k, v in sorted(have.items()) if v.get('box')]
    out += ['};', 'export const JOINT: Readonly<Record<string, readonly [number, number]>> = {']
    out += [row(k, v['joint']) for k, v in sorted(have.items()) if v.get('joint')]
    out += ['};', '/** Where the business end of the tool is at rest. */',
            'export const TIP: Readonly<Record<string, readonly [number, number]>> = {']
    out += [row(k.split('.')[0], v['points']['tip']) for k, v in sorted(have.items()) if 'tip' in (v.get('points') or {})]
    out += ['};', '']
    with open(os.path.join(B.rig.ROOT, 'src', 'buddy', 'cast', file + '.ts'), 'w') as f:
        f.write('\n'.join(out))


def run(script, boxes_file, cast, hatch, effects=None):
    B.BOXES = os.path.join(B.rig.ROOT, 'art', script + '.json')
    B.CAST, B.HATCH = cast, hatch
    what, args = sys.argv[1], sys.argv[2:]
    os.makedirs(B.SCRATCH, exist_ok=True)
    if what == 'black':
        B.black(args or list(cast))
    elif what == 'look':
        for k in args:
            B.whole(cast[k](), 4.48, 10).save(os.path.join(B.SCRATCH, f'look_{k}.png'))
    elif what == 'parts':
        B.finals(args[0], args[1:], 24)
    elif what == 'still':
        still(args[0])
    elif what == 'effects':
        effects()
    elif what == 'hatch':
        make, names, *up = hatch[args[0]]
        for n in names:
            if not args[1:] or n in args[1:]:
                B.shot(f'{args[0]}_{n}', lambda n=n: make(n), px=3.7, samples=24, line=1.4, up=up[0] if up else 0)
    elif what == 'boxes':
        boxes(script, boxes_file)
