#!/usr/bin/env python3
"""The air of each place: two loops that never restart together, under the music.

    python3 sfx/ambience.py [--wav DIR]

Writes src/assets/sfx/pack-places.mp3 (one small MP3 after another, a place each; the game cuts out
the one it needs) and places.ts, which says where each begins. 48 kbit/s and 110 kB a place leave room for 17.5 s:
a loop of 9.6 s and one of 7.9 s, so the pair repeats only after twelve minutes. Everything is made on a circle: noise from a
spectrum that fits the loop, slow waves in whole turns, and what is struck near the end rings on over the start.
Needs numpy, scipy and ffmpeg.
"""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy.io import wavfile

from check import db, energy_400, k_weight

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'src/assets/sfx'
SR = 32000
TAU = 2 * np.pi
LONG, SHORT = 9.6, 7.9
ROLL, GAP = 0.1, 0.06
#: Loudness of both loops together in the file; AIR_GAIN in src/audio/air.ts brings it to -40 LUFS.
LUFS = -28.0
#: Birds, drips and steps stand this far in front of the noise behind them, or nobody hears them at -40.
EVENT = 2.8
hz = lambda m: 440 * 2 ** ((m - 69) / 12)


class Loop:
    def __init__(self, dur: float, seed: int):
        self.n = int(dur * SR)
        self.dur = self.n / SR
        self.t = np.arange(self.n) / SR
        self.x = np.zeros(self.n)
        self.rng = np.random.default_rng(seed)

    def u(self, lo: float, hi: float) -> float:
        return float(self.rng.uniform(lo, hi))

    def air(self, lo: float, hi: float, order: int = 2) -> np.ndarray:
        """Noise between two pitches that meets itself, at a level of one."""
        f = np.fft.rfftfreq(self.n, 1 / SR)
        g = 1 / np.sqrt(1 + (f / hi) ** (2 * order)) / np.sqrt(1 + (lo / np.maximum(f, 1e-3)) ** (2 * order))
        g[0] = 0
        y = np.fft.irfft(g * np.exp(1j * self.rng.uniform(0, TAU, len(f))), self.n)
        return y / np.sqrt(np.mean(y ** 2))

    def wave(self, turns: int, phase: float = 0.0, depth: float = 1.0) -> np.ndarray:
        """Between 1 - depth and 1, in whole turns of the loop."""
        return 1 - depth * (0.5 + 0.5 * np.cos(TAU * (turns * self.t / self.dur + phase)))

    def add(self, y: np.ndarray, amp: float) -> None:
        self.x += y * amp

    def put(self, y: np.ndarray, at: float, amp: float) -> None:
        i = (int(at * SR) + np.arange(len(y))) % self.n
        np.add.at(self.x, i, y * amp * EVENT)


def ping(f: float, tau: float, partials=((1, 1.0),), attack: float = 0.002, bend: float = 1.0) -> np.ndarray:
    n = int(tau * 7 * SR)
    t = np.arange(n) / SR
    y = sum(a * np.sin(TAU * f * k * (t + (bend - 1) * tau * (1 - np.exp(-t / tau)))) * np.exp(-t * k ** 0.5 / tau) for k, a in partials)
    return y * np.minimum(1, t / attack)


def swept(path, dur: float) -> np.ndarray:
    """A whistle that follows `path` (Hz at even steps)."""
    n = int(dur * SR)
    f = np.interp(np.linspace(0, len(path) - 1, n), np.arange(len(path)), path)
    return np.sin(TAU * np.cumsum(f) / SR) * np.sin(np.pi * np.arange(n) / n) ** 0.7


def burst(l: Loop, dur: float, lo: float, hi: float, rise: float = 0.1) -> np.ndarray:
    n = int(dur * SR)
    y = np.fft.rfft(l.rng.standard_normal(n))
    f = np.fft.rfftfreq(n, 1 / SR)
    y = np.fft.irfft(y / np.sqrt(1 + (f / hi) ** 4) / np.sqrt(1 + (lo / np.maximum(f, 1)) ** 4), n)
    u = np.arange(n) / n
    y *= np.minimum(1, u / rise) * (1 - u) ** 2
    return y / (np.max(np.abs(y)) + 1e-9)


def spread(l: Loop, count: int):
    """Times that are neither even nor crowded."""
    return [(i + l.u(0.1, 0.9)) * l.dur / count for i in range(count)]


GLASS = ((1, 1.0), (2.32, 0.4), (4.25, 0.15))


def forge(l: Loop, amp: float) -> None:
    """The bellows of the workshop, far below: in and out, about eight breaths a minute."""
    breath = np.maximum(0, np.sin(TAU * l.t / l.dur * round(l.dur / 4.4)))
    l.add(l.air(170, 420) * (0.25 + 0.75 * breath ** 1.5), amp)
    l.add(l.air(600, 1100) * breath ** 3, amp * 0.25)


# Each place: what goes on without end in the long loop, what happens now and then in the short one.

def river(a: Loop, b: Loop) -> None:
    a.add(a.air(350, 1500) * a.wave(3, 0.1, 0.35), 0.5)
    a.add(a.air(1500, 3600) * a.wave(5, 0.4, 0.5), 0.2)
    for at in spread(a, 70):
        a.put(ping(a.u(380, 1100), 0.018, bend=1.5), at, a.u(0.1, 0.5))
    b.add(b.air(500, 1700) * b.wave(2, 0.3, 0.5), 0.28)
    for at, song in ((0.7, 0), (2.9, 1), (3.35, 1), (5.8, 2)):
        if song == 0:
            for i in range(4):
                b.put(swept([2500, 3300, 2700], 0.09), at + i * 0.13, 0.5 - i * 0.07)
        elif song == 1:
            b.put(swept([2100, 2050, 2700, 2650], 0.26), at, 0.4)
        else:
            for i, f in enumerate((3100, 2600, 2900, 2300, 2500)):
                b.put(swept([f, f * 1.12], 0.07), at + i * 0.1, 0.34)


def surf(a: Loop, b: Loop, gulls: bool = True) -> None:
    swell = a.wave(1, 0.0) ** 2.2
    a.add(a.air(200, 900) * (0.2 + swell), 0.6)
    a.add(a.air(1200, 4200) * (0.08 + np.roll(swell, int(0.5 * SR)) ** 1.6), 0.4)
    swell = b.wave(1, 0.35) ** 2.5
    b.add(b.air(260, 1100) * (0.1 + swell), 0.4)
    b.add(b.air(1600, 4600) * np.roll(swell, int(0.6 * SR)) ** 2, 0.25)
    if gulls:
        for at, k in ((1.2, 1.0), (1.62, 0.96), (2.0, 0.9), (5.6, 1.12)):
            n = int(0.34 * SR)
            f = np.interp(np.linspace(0, 1, n), [0, 0.25, 1], [900 * k, 1450 * k, 1050 * k])
            ph = TAU * np.cumsum(f) / SR
            b.put((np.sin(ph) + 0.6 * np.sin(2 * ph) + 0.3 * np.sin(3 * ph)) * np.sin(np.pi * np.arange(n) / n) ** 0.8, at, 0.16)


def canyon(a: Loop, b: Loop) -> None:
    a.add(a.air(260, 620) * a.wave(2, 0.2, 0.8), 0.6)
    a.add(a.air(620, 1000, 4) * a.wave(3, 0.55, 0.95) ** 2, 0.35)
    b.add(b.air(2200, 5000) * b.wave(2, 0.1, 0.9) ** 2 * b.wave(37, 0, 0.3), 0.26)
    b.add(b.air(900, 2200) * b.wave(1, 0.6, 0.9) ** 2, 0.3)
    for at in spread(b, 22):
        b.put(burst(b, 0.012, 1800, 5000), at, b.u(0.05, 0.2))


def grotto(a: Loop, b: Loop) -> None:
    for m, g in ((53, 0.5), (60, 0.35), (65, 0.2), (72, 0.08)):
        f = round(hz(m) * a.dur) / a.dur
        f2 = f + 3 / a.dur
        a.add(np.sin(TAU * f * a.t) + 0.8 * np.sin(TAU * f2 * a.t + m), g * 0.4)
    a.add(a.air(200, 700) * a.wave(1, 0.2, 0.5), 0.16)
    for l, count in ((a, 5), (b, 7)):
        for at in spread(l, count):
            f = l.u(1100, 2300)
            y = ping(f, 0.028, bend=1.35)
            for i, g in enumerate((1, 0.4, 0.22, 0.12, 0.06)):
                l.put(y, at + i * 0.19, 0.6 * g)
    b.add(b.air(300, 900) * b.wave(2, 0.5, 0.6), 0.12)


def glacier(a: Loop, b: Loop) -> None:
    a.add(a.air(420, 900, 3) * a.wave(2, 0.3, 0.85), 0.5)
    a.add(a.air(1100, 1500, 6) * a.wave(3, 0.8, 0.95) ** 2, 0.2)
    b.add(b.air(700, 1300, 4) * b.wave(1, 0.1, 0.9) ** 1.5, 0.3)
    for at in spread(b, 13):
        f = b.u(1500, 3400)
        for i in range(int(b.u(1, 4))):
            b.put(ping(f * (1 - 0.06 * i), 0.012, GLASS), at + i * 0.05, b.u(0.2, 0.6))
    for at in (2.2, 6.4):
        n = int(0.5 * SR)
        t = np.arange(n) / SR
        b.put(np.sin(TAU * np.cumsum(420 + 900 * np.exp(-t / 0.05)) / SR) * np.exp(-t / 0.09), at, 0.3)


def rift(a: Loop, b: Loop) -> None:
    a.add(a.air(130, 360) * a.wave(2, 0.4, 0.5) * a.wave(61, 0, 0.35), 0.8)
    a.add(a.air(360, 800) * a.wave(3, 0.1, 0.8), 0.24)
    for l, count in ((a, 9), (b, 13)):
        for at in spread(l, count):  # thick bubbles: slow to rise, and they burst
            f = l.u(170, 330)
            l.put(ping(f, 0.06, ((1, 1.0), (2, 0.5), (3, 0.25)), 0.012, 1.7), at, l.u(0.4, 1.0))
            l.put(burst(l, 0.05, 700, 2200, 0.03), at + 0.11, 0.25)
    for at in spread(b, 60):
        b.put(burst(b, 0.01, 1200, 3800), at, b.u(0.03, 0.22))


def vault(a: Loop, b: Loop) -> None:
    beat = a.dur / 16
    for i in range(16):
        a.put(ping(1500 if i % 2 else 1180, 0.012, ((1, 1.0), (1.51, 0.6), (2.32, 0.3))), i * beat, 0.4)
    slow = a.dur / 5
    for i in range(5):
        a.put(ping(640, 0.03, ((1, 1.0), (2.6, 0.4))), i * slow + 0.2, 0.5)
    a.add(a.air(220, 600), 0.09)
    for i in range(6):  # someone walks a gallery two floors up, and stops
        y = ping(190, 0.03, ((1, 1.0), (2.2, 0.7), (3.4, 0.4)), 0.004)
        for d, g in ((0, 1), (0.13, 0.35), (0.27, 0.16)):
            b.put(y, 1.0 + i * 0.62 + (i % 2) * 0.03 + d, 0.5 * g * (1 - abs(i - 2.5) / 5))
    for i in range(19):
        b.put(ping(2300, 0.006, ((1, 1.0), (1.4, 0.6))), i * b.dur / 19, 0.12)
    b.put(ping(hz(60), 0.7, ((1, 0.8), (2, 0.6), (2.98, 0.4), (4.2, 0.15))), 5.7, 0.14)
    b.add(b.air(260, 700) * b.wave(1), 0.08)


def crown(a: Loop, b: Loop) -> None:
    a.add(a.air(300, 640, 3) * a.wave(1, 0.2, 0.8), 0.45)
    a.add(a.air(800, 1500, 3) * a.wave(2, 0.7, 0.95) ** 2, 0.16)
    for l, count in ((a, 6), (b, 16)):
        for at in spread(l, count):
            m = float(l.rng.choice([84, 86, 88, 91, 93, 96]))
            l.put(ping(hz(m), 0.3 if count < 10 else 0.12, GLASS, 0.02), at, l.u(0.05, 0.2))
    for m, g in ((72, 0.05), (79, 0.04)):
        f = round(hz(m) * b.dur) / b.dur
        b.add((np.sin(TAU * f * b.t) + np.sin(TAU * (f + 2 / b.dur) * b.t)) * b.wave(1, m / 7), g)


def coral(a: Loop, b: Loop) -> None:
    surf(a, b, False)
    a.x *= 0.7
    b.x *= 0.5
    for l, count in ((a, 5), (b, 8)):
        for at in spread(l, count):
            m = float(l.rng.choice([72, 77, 79, 81, 84]))
            l.put(ping(hz(m), 0.32, ((1, 1.0), (2.01, 0.35), (2.76, 0.3), (5.4, 0.1)), 0.004), at, l.u(0.12, 0.3))


def dig(a: Loop, b: Loop) -> None:
    a.add(a.air(150, 420) * a.wave(1, 0.3, 0.6), 0.5)
    a.add(a.air(420, 760, 4) * a.wave(2, 0.8, 0.95) ** 2, 0.2)
    for at in spread(a, 4):
        y = ping(a.u(900, 1500), 0.024, bend=1.3)
        for i in range(4):
            a.put(y, at + i * 0.24, 0.4 * 0.45 ** i)
    n = int(0.9 * SR)
    t = np.arange(n) / SR
    for at in (1.4, 5.3):  # timber takes the weight
        f = 260 + 50 * np.sin(TAU * 1.3 * t)
        ph = np.cumsum(f) / SR
        stick = np.maximum(0, np.sin(TAU * np.cumsum(17 + 9 * np.sin(np.pi * t / 0.9)) / SR)) ** 3
        b.put((np.sin(TAU * ph) + 0.7 * np.sin(TAU * 2.1 * ph) + 0.4 * np.sin(TAU * 3.7 * ph)) * stick * np.sin(np.pi * t / 0.9), at, 0.35)
    for at in spread(b, 16):
        b.put(ping(b.u(700, 1700), 0.008, ((1, 1.0), (1.6, 0.6))), at, b.u(0.05, 0.25))
    b.add(b.air(200, 500) * b.wave(1), 0.12)


PLACES = [river, surf, canyon, grotto, glacier, rift, vault, crown, coral, dig]


def loudness(x: np.ndarray) -> float:
    """Of the whole loop, not of its loudest moment: it is meant to be lived in."""
    return -0.691 + db(float(np.mean(k_weight(np.tile(x, 2), SR)[len(x):] ** 2)))


def seam(x: np.ndarray) -> float:
    """Step at the seam against the steps in the 20 ms on both sides of it (1 = one like any other)."""
    n = int(0.02 * SR)
    around = np.concatenate([x[-n:], x[:n]])
    d = np.abs(np.diff(around))
    return float(d[n - 1] / (np.percentile(np.delete(d, n - 1), 99) + 1e-9))


def main() -> None:
    out = Path(sys.argv[sys.argv.index('--wav') + 1]) if '--wav' in sys.argv else None
    mark = np.zeros(int(0.16 * SR))
    mark[int(0.05 * SR):int(0.06 * SR)] = 0.9 * np.sin(TAU * 1000 * np.arange(int(0.01 * SR)) / SR)
    data, slices, tables = b'', [], []
    for i, make in enumerate(PLACES):
        a, b = Loop(LONG, 100 + i), Loop(SHORT, 200 + i)
        make(a, b)
        rms = np.sqrt((np.mean(a.x ** 2) + np.mean(b.x ** 2)) / 2)
        forge(a, rms * 0.2)
        b.x *= 10 ** ((loudness(a.x) - 4 - loudness(b.x)) / 20)  # what happens is heard, a little behind what is always there
        both = 10 * np.log10((10 ** (loudness(a.x) / 10) + 10 ** (loudness(b.x) / 10)))
        gain = 10 ** ((LUFS - both) / 20)
        parts, table, at = [mark], [], len(mark)
        for name, l in (('a', a), ('b', b)):
            x = np.tanh(l.x * gain / 0.7) * 0.7
            k = int(ROLL * SR)
            parts += [x[-k:], x, x[:k], np.zeros(int(GAP * SR))]
            table.append((name, (at + k) / SR, l.n / SR))
            at += l.n + 2 * k + int(GAP * SR)
            print(f'{make.__name__:8s} {name} {l.dur:.1f} s, seam {seam(x):.2f}, peak {np.max(np.abs(x)):.2f}, {loudness(x):.1f} LUFS')
            if out:
                wavfile.write(out / f'place{i + 1}_{name}.wav', SR, x.astype(np.float32))
        mp3 = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '40k',
                              '-compression_level', '0', '-map_metadata', '-1', '-id3v2_version', '0', '-write_xing', '0', '-f', 'mp3', '-'],
                             input=np.concatenate(parts).astype(np.float32).tobytes(), capture_output=True, check=True).stdout
        slices.append((len(data), len(data) + len(mp3)))
        data += mp3
        tables.append(table)
        print(f'         {len(mp3) / 1000:.0f} kB')
    (OUT / 'pack-places.mp3').write_bytes(data)
    rows = [f"  place{i + 1}: {{ bytes: [{s}, {e}], loops: {{ {', '.join(f'{n}: [{at:.4f}, {d:.4f}]' for n, at, d in t)} }} }}," for i, ((s, e), t) in enumerate(zip(slices, tables))]
    (OUT / 'places.ts').write_text('// Generated by sfx/ambience.py. Do not edit by hand.\n\n'
                                   '/** Each place in pack-places.mp3: its bytes, and start and length of its two loops in seconds. Number ten is the Deep Dig. */\n'
                                   'export const PLACES = {\n' + '\n'.join(rows) + '\n} as const;\n')
    print(f'total {len(data) / 1000:.0f} kB')


if __name__ == '__main__':
    main()
