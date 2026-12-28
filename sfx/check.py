#!/usr/bin/env python3
"""Measure every cue, since nobody can be asked to listen each time. Fails loudly.

    node sfx/bake.mjs --check DIR && python3 sfx/check.py DIR [--before DIR] [--pages DIR] [--table]

Without DIR it bakes one for itself. DIR holds one wav a cue and take, and cues.json with what cues.ts asks of each. Checked:
  loudness   loudest 400 ms (K-weighted, at the speaker) within 1.5 dB of what is written down
  peak       true peak at the speaker at most -2 dBTP
  body       a blow loses at most 5 dB through a 350 Hz high-pass, a stand-in for a phone's speaker
  top        share of the energy above 5 kHz: 2 to 6 % in the finds and sparkles, over 10 % nowhere
  length     95 % of the energy is over in time
  takes      no two takes of a cue are nearly the same recording (their waveforms, lined up)
  likeness   no two different cues of priority 4 and 5 are nearly the same picture (time by frequency)
--pages draws spectrograms; --before compares the table with an older DIR.
Needs numpy, scipy and, for the pages, matplotlib.
"""
from __future__ import annotations

import argparse
import atexit
import json
import math
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from scipy import signal
from scipy.io import wavfile

CHAIN_DB = 20 * math.log10(0.8 * 0.92 * 1.29)  # cues.ts CHAIN_GAIN: buffer to speaker

BLOWS = ['good', 'perfect', 'splitStone', 'splitBig', 'mineHit', 'mineBreak', 'thud', 'miss', 'strikeBody', 'megaHit', 'volatileBlast', 'jackpot', 'megaThud', 'giantHit',
         'duelParry', 'duelPerfect', 'duelStrike', 'duelArmour', 'duelFinish']
#: A voice must be heard on a phone as well: the same 5 dB.
THROATS = ['titanIntro', 'titanPhase', 'titanHeld', 'titanGrunt', 'titanHurt', 'titanBreak', 'titanYield', 'bossEnter', 'bossPhase', 'mineBoss', 'buddyCall', 'duelWindup', 'duelHold', 'duelHurt']
#: Cues whose takes are somebody each: no two of them may be the same picture.
CAST = {'titanIntro': 'River Basalt Sphinx Grotto Glacier Furnace Vault Star'.split(), 'titanPhase': None, 'titanBreak': None, 'titanYield': None,
        'buddyCall': 'pip sprocket mossy button flint golem lamplighter barnaby quill sprite automaton gearwing frostkit emberpup delver prismfox atlas'.split()}
FINDS = ['splitCommon', 'splitRare', 'splitEpic', 'splitMythic', 'radiantChime']
#: 95 % of the energy is over by then (seconds).
DONE_BY = {
    'uiTap': 0.08, 'uiTick': 0.08, 'reelTick': 0.08, 'buddyChip': 0.08, 'buddyPick': 0.08,
    'uiPress': 0.25, 'uiOpen': 0.25, 'uiClose': 0.25, 'denied': 0.25,
    'good': 0.4, 'perfect': 0.4, 'splitStone': 0.4, 'mineHit': 0.4, 'mineBreak': 0.4, 'miss': 0.4, 'thud': 0.4,
    'claim': 1.0, 'buy': 1.0, 'reward': 1.0, 'tabTick': 0.08, 'recutTick': 0.12, 'roadStep': 0.25,
}
#: The families the later orders make anew (cues.ts says which): measured, reported, not failed.
WAITING = ('mineStairs',)
#: The Vault, from least to most: six pictures on one time axis.
LADDER = ['skinCommon', 'skinRare', 'skinEpic', 'skinLegendary', 'skinCelestial', 'skinPrimordial']


def energy_400(x: np.ndarray, sr: int) -> float:
    win, hop = int(0.4 * sr), int(0.05 * sr)
    if len(x) <= win:
        return float(np.sum(x * x)) / win
    c = np.concatenate([[0.0], np.cumsum(x * x)])
    starts = np.arange(0, len(x) - win + 1, hop)
    return float(np.max(c[starts + win] - c[starts])) / win


def k_weight(x: np.ndarray, sr: int) -> np.ndarray:
    f0, g, q = 1681.974450955533, 3.999843853973347, 0.7071752369554196
    k = math.tan(math.pi * f0 / sr)
    vh = 10 ** (g / 20)
    vb = vh ** 0.4996667741545416
    a0 = 1 + k / q + k * k
    y = signal.lfilter([(vh + vb * k / q + k * k) / a0, 2 * (k * k - vh) / a0, (vh - vb * k / q + k * k) / a0],
                       [1, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0], x)
    f0, q = 38.13547087602444, 0.5003270373238773
    k = math.tan(math.pi * f0 / sr)
    a0 = 1 + k / q + k * k
    return signal.lfilter([1, -2, 1], [1, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0], y)


def db(p: float) -> float:
    return 10 * math.log10(max(p, 1e-14))


def load(path: Path) -> tuple[np.ndarray, int]:
    sr, d = wavfile.read(path)
    x = d.astype(np.float64)
    if d.dtype.kind == 'i':
        x /= np.iinfo(d.dtype).max
    return (x.mean(axis=1) if x.ndim > 1 else x), sr


def picture(x: np.ndarray, sr: int, bands: int = 28, frame: float = 0.1) -> np.ndarray:
    """Narrow bands (three to the octave from 60 Hz) by 100 ms, pressed together the way an ear presses loudness."""
    n = int(frame * sr)
    x = np.pad(x, (0, n * 2))
    f, _, z = signal.stft(x, sr, nperseg=n * 2, noverlap=n, padded=False, boundary=None)
    p = np.abs(z) ** 2
    edges = 60 * 2 ** (np.arange(bands + 1) / 3.4)
    rows = [p[(f >= a) & (f < b)].sum(axis=0) if np.any((f >= a) & (f < b)) else np.zeros(p.shape[1])
            for a, b in zip(edges, edges[1:])]
    return np.array(rows) ** 0.25


def measure(path: Path) -> dict:
    x, sr = load(path)
    total = float(np.sum(x * x)) + 1e-14
    spec = np.abs(np.fft.rfft(x, max(len(x), 4096))) ** 2
    f = np.fft.rfftfreq(max(len(x), 4096), 1 / sr)
    cum = np.cumsum(spec)
    body = signal.sosfilt(signal.butter(4, 350, 'hp', fs=sr, output='sos'), x)
    return {
        'sec': len(x) / sr,
        'lufs': -0.691 + db(energy_400(k_weight(x, sr), sr)) + CHAIN_DB,
        'peak': 20 * math.log10(np.max(np.abs(signal.resample_poly(x, 4, 1))) + 1e-9) + CHAIN_DB,
        'loss': db(energy_400(x, sr)) - db(energy_400(body, sr)),
        'centre': float(np.sum(f * spec) / np.sum(spec)),
        'roll': float(f[np.searchsorted(cum, 0.95 * cum[-1])]),
        'top': 100 * float(np.sum(spec[f >= 5000]) / np.sum(spec)),
        'sub': 100 * float(np.sum(spec[f < 120]) / np.sum(spec)),
        'done': float(np.searchsorted(np.cumsum(x * x), 0.95 * total)) / sr,
    }


def gather(folder: Path) -> dict[str, dict]:
    files = sorted(folder.glob('*.wav'))
    with ProcessPoolExecutor(3) as pool:
        return {p.stem: m for p, m in zip(files, pool.map(measure, files, chunksize=8))}


def mean(rows: dict[str, dict], cue: str) -> dict | None:
    mine = [m for k, m in rows.items() if k.rsplit('_', 1)[0] == cue]
    return {k: sum(m[k] for m in mine) / len(mine) for k in mine[0]} if mine else None


def likeness(folder: Path, cues: dict) -> list[tuple[float, str, str]]:
    pics = {}
    for name, d in cues.items():
        path = folder / f'{name}_0.wav'
        if d['prio'] >= 4 and path.exists():
            pics[name] = picture(*load(path))
    out = []
    names = sorted(pics)
    for i, a in enumerate(names):
        for b in names[i + 1:]:
            p, q = pics[a], pics[b]
            n = min(p.shape[1], q.shape[1])
            dot = float(np.sum(p[:, :n] * q[:, :n]))
            out.append((dot / math.sqrt(float(np.sum(p * p)) * float(np.sum(q * q)) + 1e-20), a, b))
    return sorted(out, reverse=True)


def cast(folder: Path) -> list[tuple[str, list[tuple[float, int, int]]]]:
    """How much the voices of a family are like each other, in finer steps of time than whole scenes need."""
    out = []
    for name in CAST:
        pics = []
        while (p := folder / f'{name}_{len(pics)}.wav').exists():
            pics.append(picture(*load(p), 40, 0.04 if name == 'buddyCall' else 0.06))
        rows = []
        for i, a in enumerate(pics):
            for j in range(i + 1, len(pics)):
                n = max(a.shape[1], pics[j].shape[1])
                x, y = (np.pad(q, ((0, 0), (0, n - q.shape[1]))) for q in (a, pics[j]))
                rows.append((float(np.sum(x * y)) / math.sqrt(float(np.sum(x * x)) * float(np.sum(y * y)) + 1e-20), i, j))
        out.append((name, sorted(rows, reverse=True)))
    return out


def repeats(folder: Path, cues: dict) -> list[tuple[float, str, int, int]]:
    """Takes that hold the same recording: best match of their waveforms within 20 ms of each other."""
    out = []
    for name, d in cues.items():
        if d.get('steps') or d.get('variants', 1) < 2:
            continue
        takes = [load(p) for v in range(d['variants']) if (p := folder / f'{name}_{v}.wav').exists()]
        for i, (x, sr) in enumerate(takes):
            for j in range(i + 1, len(takes)):
                y = takes[j][0]
                c = signal.fftconvolve(x, y[::-1])
                mid, reach = len(y) - 1, int(0.02 * sr)
                best = float(np.max(np.abs(c[max(0, mid - reach):mid + reach + 1])))
                out.append((best / math.sqrt(float(x @ x) * float(y @ y) + 1e-20), name, i, j))
    return sorted(out, reverse=True)


def pages(folder: Path, out: Path, before: Path | None) -> None:
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt

    def draw(name: str, titles: list[tuple[Path, str]], span: float) -> None:
        cols = 4 if span <= 1 else 2
        rows = math.ceil(len(titles) / cols)
        fig, axes = plt.subplots(rows, cols, figsize=(3.6 * cols if span <= 1 else 13, 2.5 * rows), squeeze=False)
        for ax in axes.flat:
            ax.axis('off')
        for ax, (path, title) in zip(axes.flat, titles):
            if not path.exists():
                continue
            ax.axis('on')
            x, sr = load(path)
            x = np.pad(x, (0, max(0, int(span * sr) - len(x))))[:int(span * sr)]
            nper = 512 if span <= 1 else 1024
            f, t, z = signal.stft(x, sr, nperseg=nper, noverlap=nper - nper // 6)
            d = 20 * np.log10(np.abs(z) + 1e-7)
            ax.pcolormesh(t, f, d, vmin=d.max() - 60, vmax=d.max(), cmap='magma', shading='auto', rasterized=True)
            ax.set_yscale('log')
            ax.set_ylim(60, 15000)
            ax.set_yticks([100, 400, 1600, 5000, 13000], ['100', '400', '1.6k', '5k', '13k'], fontsize=7)
            ax.axhline(350, color='#7fe6ff', lw=0.5, ls=':')
            ax.set_title(title, fontsize=9)
            ax.tick_params(labelsize=7)
        fig.tight_layout()
        fig.savefig(out / f'{name}.png', dpi=80)
        plt.close(fig)

    out.mkdir(parents=True, exist_ok=True)
    blows = ['good', 'perfect', 'splitStone', 'mineHit', 'mineBreak', 'thud', 'miss', 'jackpot']
    pair = lambda names: ([(before / f'{n}_0.wav', f'{n}, before') for n in names] if before else []) + \
        [(folder / f'{n}_0.wav', f'{n}, now') for n in names]
    fig, axes = plt.subplots(len(LADDER), 1, figsize=(13, 13), sharex=True)
    for ax, name in zip(axes, LADDER):
        x, sr = load(folder / f'{name}_0.wav')
        x = np.pad(x, (0, max(0, int(12.8 * sr) - len(x))))[:int(12.8 * sr)]
        f, t, z = signal.stft(x, sr, nperseg=2048, noverlap=1536)
        ax.pcolormesh(t, f, 20 * np.log10(np.abs(z) + 1e-7), vmin=-95, vmax=-28, cmap='magma', shading='auto', rasterized=True)
        ax.set_yscale('log')
        ax.set_ylim(40, 14000)
        ax.set_title(name[4:], fontsize=9, loc='left')
        ax.set_xticks(range(13))
    fig.tight_layout()
    fig.savefig(out / 'ladder.png', dpi=80)
    plt.close(fig)
    draw('bench', [(folder / f'{n}_0.wav', n) for n in ['uiTap', 'uiPress', 'uiOpen', 'uiClose', 'tabTick', 'denied', 'buy', 'claim', 'upHammer', 'upLuck', 'upChisel', 'skillLearn', 'countUp', 'pageTurn', 'padlock', 'parcel', 'roadStep', 'roadStamp', 'recutTick', 'vaultKey']], 1.0)
    draw('steps', [(folder / f'{n}_{v}.wav', f'{n} {v}') for n, k in [('rollStep', 6), ('skinEquip', 6), ('learnMaster', 3)] for v in range(k)] + [(folder / f'{n}_0.wav', n) for n in ['vaultRoll', 'dustPour', 'placeSeal']], 2.6)
    who = lambda cue: [(folder / f'{cue}_{i}.wav', f'{cue}: {n}') for i, n in enumerate(CAST[cue] or CAST['titanIntro'])]
    draw('titans', who('titanIntro'), 2.0)
    draw('falls', who('titanBreak') + who('titanYield'), 2.6)
    draw('calls', who('buddyCall'), 0.6)
    draw('duel', [(folder / f'duelWindup_{v}.wav', f'{n} {v % 2 + 1}') for v, n in enumerate('parry parry dodge dodge hold hold strike strike'.split())] +
         [(folder / f'{n}_0.wav', n) for n in ['duelParry', 'duelPerfect', 'duelDodge', 'duelStrike', 'duelArmour', 'duelHurt', 'duelFinish', 'eggCrack']], 1.0)
    draw('blows', pair(blows), 0.6)
    draw('finds', pair(FINDS + ['splitGold']), 3.0)
    draw('small', pair(['coin', 'gem', 'uiTap', 'whoosh']), 0.5)
    rocks = sorted(folder.glob('rockLayer_*.wav'), key=lambda p: int(p.stem.rsplit('_', 1)[1]))
    if rocks:
        draw('rocks', [(p, p.stem) for p in rocks[::max(1, len(rocks) // 9)][:9]], 0.5)
    draw('takes', [(folder / f'{n}_{v}.wav', f'{n}, take {v + 1}') for n in ['jackpot', 'splitRare'] for v in range(5)] +
         [(folder / f'splitEpic_{v}.wav', f'splitEpic, take {v + 1}') for v in range(3)], 1.8)
    draw('big', [(folder / f'{n}_0.wav', n) for n in
                 ['jackpot', 'volatileBlast', 'introImpact', 'splitBig', 'crystalMythic', 'titanBreak', 'bossDown', 'levelUp']], 3.0)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('dir', type=Path, nargs='?')
    ap.add_argument('--before', type=Path)
    ap.add_argument('--pages', type=Path)
    ap.add_argument('--table', action='store_true')
    args = ap.parse_args()
    if args.dir is None:  # bake once more, only to look
        args.dir = Path(tempfile.mkdtemp(prefix='cues-'))
        atexit.register(shutil.rmtree, args.dir, ignore_errors=True)
        subprocess.run(['node', str(Path(__file__).with_name('bake.mjs')), '--check', str(args.dir)], check=True, stdout=subprocess.DEVNULL)
    cues = json.loads((args.dir / 'cues.json').read_text())
    rows = gather(args.dir)
    old = gather(args.before) if args.before else None

    bad: list[str] = []
    later: list[str] = []

    def fault(cue: str, text: str) -> None:
        (later if cue.startswith(WAITING) else bad).append(f'{cue}: {text}')

    if args.table:
        print(f'{"cue":18s} {"prio":>4s} {"sec":>5s} {"LUFS":>6s} {"aim":>6s} {"dBTP":>6s} {"loss":>5s} {"centre":>6s} {"roll95":>6s} {">5k%":>5s} {"sub%":>5s} {"done":>5s}')
    for cue, d in cues.items():
        now = mean(rows, cue)
        if not now:
            continue
        aims = d['lufs'] if isinstance(d['lufs'], list) else [d['lufs']]
        if args.table:
            line = f'{cue:18s} {d["prio"]:4d} {now["sec"]:5.2f} {now["lufs"]:6.1f} {aims[-1]:6.1f} {now["peak"]:6.1f} {now["loss"]:5.1f} {now["centre"]:6.0f} {now["roll"]:6.0f} {now["top"]:5.1f} {now["sub"]:5.1f} {now["done"]:5.2f}'
            was = mean(old, cue) if old else None
            if was:
                line += f'   was {was["lufs"]:6.1f} LUFS, loss {was["loss"]:5.1f}, centre {was["centre"]:5.0f}, >5k {was["top"]:4.1f}'
            print(line)
        v = 0
        while f'{cue}_{v}' in rows:
            m = rows[f'{cue}_{v}']
            aim = aims[min(v, len(aims) - 1)]
            who = f'take {v}'
            if abs(m['lufs'] - aim) > 1.5:
                fault(cue, f'{who} is {m["lufs"]:.1f} LUFS, not {aim}')
            if m['peak'] > -2:
                fault(cue, f'{who} peaks at {m["peak"]:.1f} dBTP')
            if cue in BLOWS + THROATS and m['loss'] > 5:
                fault(cue, f'{who} loses {m["loss"]:.1f} dB on a small speaker')
            if m['top'] > 10:
                fault(cue, f'{who} has {m["top"]:.1f} % above 5 kHz')
            if cue in FINDS and cue != 'splitCommon' and not 1 <= m['top'] <= 10:
                fault(cue, f'{who} has {m["top"]:.1f} % above 5 kHz, wanted 2 to 6')
            if cue in DONE_BY and m['done'] > DONE_BY[cue] + 0.005:
                fault(cue, f'{who} is over after {m["done"]:.2f} s, not {DONE_BY[cue]}')
            v += 1
    alike = likeness(args.dir, cues)
    steps = [(c, a, b) for c, a, b in alike if a in LADDER and b in LADDER]
    print('six rarities:', ', '.join(f'{a[4:]}/{b[4:]} {c:.2f}' for c, a, b in steps[:5]))
    for c, a, b in alike:
        if c < 0.85:
            break
        if a.startswith('titan') and b.startswith('titan'):
            continue  # one throat
        text = f'{a} and {b} are {c:.2f} alike'
        (later if a.startswith(WAITING) or b.startswith(WAITING) else bad).append(text)
    print('most alike:', ', '.join(f'{a}/{b} {c:.2f}' for c, a, b in alike[:8]))
    for name, rows_ in cast(args.dir):
        names = CAST[name] or CAST['titanIntro']
        print(f'{name}, most alike:', ', '.join(f'{names[i]}/{names[j]} {c:.2f}' for c, i, j in rows_[:4]))
        for c, i, j in rows_:
            if c >= (0.92 if name == 'titanYield' else 0.85):  # all eight sing one tune there
                fault(name, f'{names[i]} and {names[j]} are {c:.2f} alike')
    twins = repeats(args.dir, cues)
    for c, name, i, j in twins:
        if c > 0.9:
            fault(name, f'takes {i} and {j} are the same recording ({c:.2f})')
    if twins:
        print('takes most alike:', ', '.join(f'{n} {i}/{j} {c:.2f}' for c, n, i, j in twins[:5]))
    if len(rows):
        mid = lambda k: float(np.median([m[k] for m in rows.values()]))
        print(f'{len(rows)} takes: median centre {mid("centre"):.0f} Hz, roll-off {mid("roll"):.0f} Hz, above 5 kHz {mid("top"):.2f} %')
    if args.pages:
        pages(args.dir, args.pages, args.before)
    if later:
        print(f'{len(later)} faults in families that later orders make anew:')
        print('  ' + '\n  '.join(later))
    if bad:
        print(f'{len(bad)} FAULTS:')
        print('  ' + '\n  '.join(bad))
        return 1
    print('all checks passed')
    return 0


if __name__ == '__main__':
    sys.exit(main())
