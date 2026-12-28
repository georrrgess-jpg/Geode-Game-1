#!/usr/bin/env python3
"""Render the three great openings of the Treasure Vault into src/assets/sfx/takes/.

    python3 sfx/vault.py [skinPrimordial skinLegendary skinCelestial] [--wav DIR]

Common, Rare and Epic are recipes in src/audio/cues.ts. These three are long and use more players, so
they are recorded here: FluidR3 (MIT) for cello, strings, horns, harp and choir, numpy for stone,
fire, glass and hearts. Each is written to the beat table of its scene (docs/v8/orders/scene-primordial.md,
scenes-forge.md, vault-ten.md): the times in BEATS are when something must be heard, and are checked
after the render. Loudness is that of the cue in cues.ts. Rerun one by name; each takes a few seconds.
"""
from __future__ import annotations

import re
import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy import signal
from scipy.ndimage import maximum_filter1d, uniform_filter1d
from scipy.io import wavfile

from check import CHAIN_DB, db, energy_400, k_weight
from render import OUT, ROOT, SR, TAU, blank, env, fluid, grit, modes, place, secs, shape

TAKES = OUT / 'takes'
RATE = 32000  # what the game keeps them at (src/audio/files.ts)
CEILING = 0.77
hz = lambda m: 440 * 2 ** ((m - 69) / 12)

HARP, TUBULAR, CELLO, STRINGS, TIMPANI, CHOIR, OOHS, HORNS, TROMBONE = 46, 14, 42, 48, 47, 52, 53, 60, 57


class Stage:
    """Two dry channels, and a hall that hears what is sent to it."""

    def __init__(self, dur: float, seed: int):
        self.dry = np.zeros((secs(dur), 2))
        self.send = np.zeros((secs(dur), 2))
        self.rng = np.random.default_rng(seed)

    def add(self, x: np.ndarray, at: float, amp: float, pan: float = 0.0, send: float = 0.25) -> None:
        """`amp` is the peak it is to have, whatever it came with."""
        x = x * (amp / max(1e-9, float(np.max(np.abs(x)))))
        a = (pan + 1) * np.pi / 4
        for c, g in enumerate((np.cos(a) * 1.414, np.sin(a) * 1.414)):
            place(self.dry[:, c], x, at, g)
            place(self.send[:, c], x, at, g * send)

    def hall(self, rt: float, damp: float = 4200) -> np.ndarray:
        n = secs(rt)
        t = np.arange(n) / SR
        wet = np.zeros_like(self.dry)
        for c in range(2):
            z = self.rng.standard_normal(n)
            ir = (shape(z, 160, damp * 0.4) * np.exp(-6.9 * t / rt) + shape(z, damp * 0.4, damp) * np.exp(-6.9 * t / (rt * 0.6)) * 0.8
                  + shape(z, damp, 12000) * np.exp(-6.9 * t / (rt * 0.3)) * 0.5) * np.minimum(1, t / 0.014)
            ir /= np.sqrt(np.sum(ir ** 2))
            wet[:, c] = signal.fftconvolve(self.send[:, c], np.concatenate([np.zeros(secs(0.018)), ir]))[:len(wet)]
        return self.dry + wet

    def u(self, lo: float, hi: float) -> float:
        return float(self.rng.uniform(lo, hi))

    def hiss(self, dur: float, lo: float, hi: float) -> np.ndarray:
        return shape(self.rng.standard_normal(secs(dur)), lo, hi)


def gm(program: int, notes, dur: float, swell=None) -> np.ndarray:
    """notes: (start, length, key, velocity); swell: (time, 0..127)."""
    y = fluid([(0, program, notes, swell)], dur)
    n = min(len(y), secs(0.25))
    y[-n:] *= np.linspace(1, 0, n) ** 1.5
    return y


def held(keys, length: float, vel: int):
    return [(0.0, length, k, vel) for k in keys]


def tone(f: float, dur: float, attack: float, tau: float, vib=(0.0, 0.0)) -> np.ndarray:
    n = secs(dur)
    t = np.arange(n) / SR
    y = np.sin(TAU * f * t + (vib[1] * f / max(vib[0], 1e-6)) * np.sin(TAU * vib[0] * t)) * env(n, attack, tau)
    k = min(n, secs(0.04))
    y[-k:] *= np.linspace(1, 0, k)
    return y


def armonica(st: Stage, at: float, midi: float, dur: float, amp: float, attack: float = 0.5, pan: float = 0.0) -> None:
    """A wet finger on a turning glass: it swells, breathes, and is let go."""
    n = secs(dur)
    u = np.arange(n) / n
    f = hz(midi)
    swell = np.minimum(1, u * dur / attack) ** 1.5 * np.minimum(1, (1 - u) / 0.12)
    y = (tone(f, dur, 0.01, 99, (4.6, 0.0016)) + 0.6 * tone(f * 1.0032, dur, 0.01, 99, (3.7, 0.0012))
         + 0.32 * tone(f * 2.003, dur, 0.01, 99) + 0.16 * tone(f * 3.01, dur, 0.01, 99) + 0.06 * tone(f * 5.42, dur, 0.01, 99))
    y += st.hiss(dur, f * 1.6, f * 2.6) * 0.12
    st.add(y * swell, at, amp, pan, 0.55)


def glass(st: Stage, at: float, midi: float, amp: float, ring: float, pan: float = 0.0, send: float = 0.45) -> None:
    f = hz(midi)
    y = modes([f, f * 1.004, f * 2.32, f * 4.25, f * 6.63], [1, 0.6, 0.42, 0.24, 0.1], [ring, ring * 1.1, ring * 0.55, ring * 0.3, ring * 0.12], ring * 4, st.rng, 0.0008)
    y[:secs(0.012)] += st.hiss(0.012, 3500, 9000) * env(secs(0.012), 0.0003, 0.002) * 0.5
    st.add(y, at, amp, pan, send)


def driven(f: float, tau: float, push: float = 2.6, sag: float = 0.5) -> np.ndarray:
    """A weight coming down, pushed until a small speaker can say it."""
    n = secs(tau * 7)
    t = np.arange(n) / SR
    y = np.sin(TAU * np.cumsum(f * (1 + sag * np.exp(-t / 0.02))) / SR) * env(n, 0.002, tau)
    return np.tanh(push * (y + 0.25 * env(n, 0.002, tau))) - np.tanh(push * 0.25 * env(n, 0.002, tau))


def heart(st: Stage, at: float, amp: float) -> None:
    for d, a, k in ((0.0, 1.0, 1.0), (0.2, 0.55, 1.13)):
        st.add(driven(55 * k, 0.1, 3.0, 0.35), at + d, amp * a, 0, 0.12)
        st.add(driven(180 * k, 0.05, 2.0, 0.25), at + d, amp * a * 0.5, 0, 0.2)
        st.add(modes([362 * k, 540 * k], [1, 0.5], [0.028, 0.018], 0.2, st.rng, 0.002), at + d, amp * a * 0.16, 0, 0.2)


def anvil(st: Stage, at: float, midi: float, amp: float, long: float = 1.0) -> None:
    f = hz(midi)
    r = [1, 1.0042, 1.506, 2.0, 2.756, 3.41, 4.07, 5.2]
    st.add(modes([f * x for x in r], [1, 0.6, 0.75, 0.5, 0.42, 0.25, 0.16, 0.1], [x * long for x in (0.42, 0.45, 0.3, 0.26, 0.18, 0.12, 0.08, 0.05)], 2.0 * long, st.rng, 0.0008), at, amp, 0, 0.3)
    st.add(st.hiss(0.03, 1800, 6500) * env(secs(0.03), 0.0003, 0.004), at, amp * 0.7, 0, 0.2)


def snapped(st: Stage, at: float, amp: float, grains: int, spread: float) -> None:
    """Something hard giving way."""
    st.add(st.hiss(0.05, 900, 9000) * env(secs(0.05), 0.0003, 0.006), at, amp, 0, 0.3)
    for pan in (-0.6, 0.6):
        st.add(grit(spread, grains, st.rng, 800, 6500), at + 0.002, amp * 0.6, pan, 0.3)
    st.add(modes([310, 487, 760, 1190], [1, 0.8, 0.6, 0.4], [0.07, 0.05, 0.035, 0.02], 0.4, st.rng, 0.001, 0.4), at, amp * 0.6, 0, 0.3)


# ---------------------------------------------------------------- the three


def primordial() -> tuple[np.ndarray, list, list[float]]:
    """Starts 0.9 s into the scene, in the dark that vaultHush made."""
    st = Stage(12.7, 77)
    heart(st, 0.0, 0.5)
    heart(st, 0.8, 0.6)
    # 1.5: the room cracks like black glass and its stone groans apart.
    snapped(st, 1.5, 0.42, 70, 0.9)
    for i in range(9):
        glass(st, 1.5 + (0 if i == 0 else st.u(0.05, 0.7)), st.u(74, 98), 0.07, st.u(0.05, 0.16), st.u(-0.9, 0.9))
    n = secs(1.7)
    t = np.arange(n) / SR
    pitch = 74 - 20 * t / 1.7 + 4 * np.sin(TAU * 0.9 * t)
    groan = sum(np.sin(TAU * np.cumsum(pitch * h) / SR + h) / h ** 0.7 for h in range(1, 15))
    stick = 1 + 0.7 * np.sin(TAU * np.cumsum(19 + 9 * np.sin(TAU * 0.7 * t)) / SR)
    groan = shape((groan + st.hiss(1.7, 100, 900) * 2) * stick, 60, 900) * np.minimum(1, t / 0.08) * (1 - t / 1.7) ** 0.7
    st.add(groan, 1.52, 0.3, 0, 0.4)
    # 2.9: the heart of the mountain. A cello, alone.
    line = [(0.0, 1.15, 48, 92), (1.1, 1.15, 45, 88), (2.2, 1.7, 43, 96)]
    swell = [(0, 70), (0.25, 108), (0.9, 84), (1.1, 80), (1.4, 112), (2.0, 84), (2.2, 86), (2.7, 122), (3.4, 90), (3.8, 40)]
    st.add(gm(CELLO, line, 4.1, swell), 2.9, 0.34, -0.1, 0.5)
    for at, m, p in ((3.35, 91, 0.7), (4.35, 86, -0.7), (4.9, 93, 0.4)):
        glass(st, at, m, 0.035, 0.12, p, 0.9)
    # 5.7: eight facets, 150 ms apart, each its own colour.
    for i, m in enumerate((72, 74, 76, 79, 81, 84, 86, 91)):
        glass(st, 5.7 + i * 0.15, m, 0.16 + i * 0.012, 0.3 + 0.05 * i, (-1) ** i * 0.6)
        st.add(st.hiss(0.05, 1500, 5000) * env(secs(0.05), 0.0004, 0.005), 5.7 + i * 0.15, 0.06, 0, 0.3)
    # The motif, slow and whole: C, F, G, A at the four last pictures. Every note brings more of the house.
    m1, m2, m3, m4 = 6.9, 7.6, 8.5, 9.7
    st.add(gm(CELLO, [(0, 0.9, 60, 104)], 1.4), m1, 0.34, -0.1, 0.4)
    st.add(gm(TUBULAR, [(0, 1.2, 60, 100)], 1.8), m1, 0.2, 0, 0.4)
    glass(st, m1, 84, 0.12, 0.7)
    st.add(gm(CELLO, [(0, 1.1, 65, 104)], 1.6), m2, 0.3, -0.1, 0.4)
    st.add(gm(STRINGS, held((41, 53, 57, 60, 65), 1.0, 96), 1.6, [(0, 100), (0.3, 122), (0.9, 100)]), m2, 0.3, 0.2, 0.45)
    st.add(gm(HARP, [(i * 0.05, 1.0, k, 92) for i, k in enumerate((53, 60, 65, 69, 72, 77))], 1.6), m2, 0.24, -0.4, 0.4)
    st.add(gm(TUBULAR, [(0, 1.2, 65, 100)], 1.8), m2, 0.2, 0, 0.4)
    st.add(gm(STRINGS, held((43, 55, 60, 62, 67), 1.35, 104), 1.9, [(0, 104), (0.5, 122), (1.3, 127)]), m3, 0.33, 0.2, 0.45)
    st.add(gm(CHOIR, held((55, 60, 62, 67, 74), 1.35, 100), 1.9, [(0, 84), (0.3, 112), (1.3, 127)]), m3, 0.34, -0.2, 0.5)
    st.add(gm(HORNS, [(0, 1.3, 67, 96), (0, 1.3, 55, 90)], 1.8, [(0, 104), (0.6, 112), (1.3, 127)]), m3, 0.26, 0.1, 0.4)
    st.add(gm(HARP, [(i * 0.045, 1.0, k, 96) for i, k in enumerate((55, 60, 62, 67, 72, 74, 79))], 1.6), m3, 0.22, -0.4, 0.4)
    st.add(gm(TUBULAR, [(0, 1.4, 67, 108)], 2.0), m3, 0.22, 0, 0.4)
    st.add(gm(TIMPANI, [(i * 0.06, 0.2, 41, 40 + i * 6) for i in range(13)], 0.9), m4 - 0.8, 0.26, 0, 0.3)
    # A, over the F below it: everything the workshop has, once.
    st.add(gm(TIMPANI, [(0, 1.5, 41, 124), (0, 1.5, 48, 100)], 2.0), m4, 0.55, 0, 0.35)
    st.add(driven(87, 0.2, 2.6), m4, 0.36, 0, 0.3)
    st.add(gm(HORNS, held((53, 60, 65, 69, 72), 2.1, 112), 2.9, [(0, 127), (0.7, 116), (1.5, 122), (2.1, 90)]), m4, 0.62, 0.25, 0.4)
    st.add(gm(TROMBONE, held((41, 53, 57), 2.0, 100), 2.8, [(0, 127), (0.6, 110), (2.0, 80)]), m4, 0.34, -0.3, 0.35)
    st.add(gm(CHOIR, held((53, 60, 65, 69, 72, 77, 81), 2.3, 118), 2.95, [(0, 118), (0.4, 127), (2.0, 110)]), m4, 0.6, -0.15, 0.5)
    st.add(gm(STRINGS, held((41, 53, 69, 77, 81, 84), 2.3, 112), 2.95, [(0, 120), (0.4, 127), (2.2, 90)]), m4, 0.46, 0.3, 0.45)
    st.add(gm(TUBULAR, [(0, 2.4, 69, 118), (0, 2.4, 57, 100)], 2.9), m4, 0.34, 0, 0.4)
    st.add(gm(HARP, [(0.02 + i * 0.045, 1.2, k, 100) for i, k in enumerate((53, 60, 65, 69, 72, 77, 81, 84, 89, 93))], 2.0), m4, 0.26, -0.5, 0.4)
    anvil(st, m4, 81, 0.13, 1.4)
    # The name burns in, letter by letter; then the heart beats once more, content.
    for i, m in enumerate((93, 96, 98, 101, 105, 98, 103, 105, 108, 110)):
        glass(st, m4 + i * 0.08, m, 0.1 - i * 0.004, 0.3, (-1) ** i * 0.8)
    armonica(st, m4 + 0.2, 81, 2.7, 0.1, 0.3)
    heart(st, 11.75, 0.16)
    plan = [(0, 9.5), (1.5, 8), (2.9, 9.5), (5.7, 10), (m1, 8.5), (m2, 6.5), (m3, 4), (m4, 0), (11.7, 7)]
    y = st.hall(3.0)
    mid = y.mean(axis=1, keepdims=True)
    # A phone plays the sum of both sides: keep most of it in the middle.
    return mid + (y - mid) * 0.7, plan, [0.0, 0.8, 1.5, 2.9, *[5.7 + i * 0.15 for i in range(8)], m1, m2, m3, m4]


def legendary() -> tuple[np.ndarray, list, list[float]]:
    """Starts 0.4 s into the scene, as the gold begins to run."""
    st = Stage(6.0, 41)
    # The pour thickens: a thin bright trickle turns into something heavy, until the mould is full.
    n = secs(1.42)
    u = np.arange(n) / n
    end = np.minimum(1, (1 - u) / 0.05)
    for lo, hi, a, e in ((1500, 4200, 0.12, (1 - u) ** 0.6 * np.minimum(1, u / 0.03)), (500, 1500, 0.17, np.sin(np.pi * np.minimum(1, u * 1.05)) ** 0.7), (110, 520, 0.42, u ** 1.4)):
        flutter = 1 + 0.45 * shape(st.rng.standard_normal(n), 0, 14) / 0.02
        st.add(st.hiss(1.42, lo, hi) * np.clip(flutter, 0.2, 2) * e * end, 0.0, a, 0, 0.2)
    for i in range(46):  # it gurgles as it fills, lower and lower
        at = 1.32 * (i / 46) ** 0.8 + st.u(0, 0.03)
        f = st.u(330, 620) * (1.15 - 0.55 * at / 1.4)
        m = secs(0.07)
        t = np.arange(m) / SR
        st.add(np.sin(TAU * np.cumsum(f * (1 + 0.5 * t / 0.07)) / SR) * env(m, 0.006, 0.016), at, st.u(0.05, 0.13) * (0.5 + at / 1.8), st.u(-0.5, 0.5), 0.2)
    t = np.arange(n) / SR
    glow = sum(np.sin(TAU * f * t + i) * a for i, (f, a) in enumerate(((65.4, 1), (65.7, 0.8), (98.1, 0.8), (130.8, 0.7), (196.3, 0.5), (261.9, 0.35))))
    st.add(glow * u ** 1.6 * end, 0.0, 0.2, 0, 0.3)
    # Three blows of the great hammer, in time.
    for i, (at, m) in enumerate(((1.4, 67), (1.9, 67), (2.4, 72))):
        big = 0.8 + i * 0.1
        st.add(driven(92 - i * 5, 0.11, 3.0), at, 0.6 * big, 0, 0.25)
        st.add(driven(205, 0.05, 2.0), at, 0.3 * big, 0, 0.25)
        anvil(st, at, m, 0.5 * big, 0.55 if i < 2 else 0.9)
        anvil(st, at, m - 12, 0.3 * big, 0.6)
        for _ in range(16):
            f = st.u(2600, 6500)
            st.add(modes([f], [1], [st.u(0.004, 0.02)], 0.08, st.rng), at + 0.03 + st.u(0, 0.3) ** 1.3, st.u(0.015, 0.05), st.u(-0.9, 0.9), 0.3)
    # Steam.
    m = secs(1.1)
    t = np.arange(m) / SR
    st.add((st.hiss(1.1, 2200, 7000) + 0.7 * st.hiss(1.1, 700, 2200)) * np.minimum(1, t / 0.16) * np.exp(-t / 0.28), 2.58, 0.12, 0.2, 0.35)
    # The horns, in C: they call as it turns, and stand as its name is stamped.
    st.add(gm(HORNS, [(0, 0.24, 60, 110), (0, 0.24, 67, 108), (0.26, 0.38, 64, 112), (0.26, 0.38, 72, 112)], 1.0), 2.9, 0.6, -0.15, 0.4)
    st.add(gm(TIMPANI, [(0, 0.6, 48, 104)], 0.9), 2.9, 0.34, 0, 0.3)
    st.add(gm(TROMBONE, [(0, 0.62, 48, 96), (0, 0.62, 55, 92)], 1.0), 2.9, 0.3, 0.25, 0.35)
    st.add(driven(170, 0.045, 2.6), 3.6, 0.42, 0, 0.25)
    anvil(st, 3.6, 60, 0.26, 0.8)
    st.add(gm(HORNS, held((60, 64, 67, 72, 76), 1.35, 118), 2.1, [(0, 127), (0.5, 112), (1.1, 122), (1.35, 80)]), 3.6, 0.72, -0.15, 0.42)
    st.add(gm(TROMBONE, held((36, 48, 55), 1.35, 104), 2.1, [(0, 127), (0.5, 104), (1.35, 80)]), 3.6, 0.42, 0.25, 0.35)
    st.add(gm(TIMPANI, [(0, 1.2, 36, 116), (0, 1.2, 48, 84)], 1.7), 3.6, 0.36, 0, 0.3)
    # Coins, at the back of the shop.
    for i in range(38):
        f = st.u(1900, 3300)
        y = modes([f, f * 1.47, f * 2.09, f * 2.56], [1, 0.62, 0.46, 0.3], [0.04, 0.034, 0.028, 0.02], 0.25, st.rng, 0.0008)
        st.add(shape(y, 0, 5200), 3.0 + 1.9 * (i / 38) ** 1.1 + st.u(0, 0.04), st.u(0.02, 0.05) * (1 - i / 60), st.u(-0.9, 0.9), 0.9)
    plan = [(0, 9), (1.4, 4), (1.9, 3.3), (2.4, 2.4), (2.9, 1.8), (3.6, 0)]
    return st.hall(1.7, 3600), plan, [1.4, 1.9, 2.4, 2.9, 3.6]


def celestial() -> tuple[np.ndarray, list, list[float]]:
    """From the first moment of the scene. No brass, no coins, nothing struck but glass and strings."""
    st = Stage(9.2, 19)
    n = secs(0.95)
    u = np.arange(n) / n
    # Two halves of a dome slide apart on their rail.
    st.add((st.hiss(0.95, 180, 700) + 0.25 * st.hiss(0.95, 900, 2200)) * (1 + 0.5 * np.sin(TAU * 21 * u * 0.95)) * np.sin(np.pi * u) ** 0.5, 0.0, 0.17, 0, 0.35)
    st.add(modes([196, 311, 498], [1, 0.7, 0.4], [0.09, 0.06, 0.04], 0.4, st.rng, 0.002), 0.8, 0.2, 0, 0.5)
    # Wind, high up.
    n = secs(4.7)
    t = np.arange(n) / SR
    for lo, hi, w, p in ((350, 900, 0.23, -0.6), (900, 2400, 0.31, 0.6)):
        st.add(st.hiss(4.7, lo, hi) * (0.55 + 0.45 * np.sin(TAU * w * t - 1)) * np.minimum(1, t / 1.4) * np.minimum(1, (4.7 - t) / 0.3), 0.1, 0.055, p, 0.4)
    armonica(st, 1.0, 72, 3.8, 0.13, 1.4, -0.3)
    armonica(st, 1.8, 79, 3.0, 0.1, 1.2, 0.3)
    armonica(st, 3.0, 86, 1.8, 0.07, 0.9, 0.0)
    rings = [1.8, 2.1, 2.4, 2.7]
    for i, (at, m) in enumerate(zip(rings, (67, 72, 74, 79))):
        glass(st, at, m, 0.22, 0.8, -0.6 + i * 0.4, 0.5)
        glass(st, at, m + 12, 0.1, 0.5, -0.6 + i * 0.4, 0.5)
    stars = [3.0 + i * 0.2 for i in range(8)]
    for i, (at, m) in enumerate(zip(stars, (76, 79, 81, 84, 83, 86, 88, 91))):
        st.add(gm(HARP, [(0, 0.8, m, 100)], 1.0), at, 0.24, (-1) ** i * 0.5, 0.4)
        glass(st, at, m + 12, 0.05, 0.14, (-1) ** i * 0.5)
    # 4.8 to 5.2: nothing at all (gated below). Then the choir opens its mouth.
    at = 5.2
    st.add(gm(OOHS, held((53, 60, 67, 72), 2.9, 104), 3.9, [(0, 104), (0.5, 120), (1.6, 124), (2.9, 90)]), at, 0.42, -0.3, 0.55)
    st.add(gm(CHOIR, held((60, 67, 69, 76, 79), 3.0, 106), 3.9, [(0, 92), (0.4, 116), (1.2, 127), (2.9, 90)]), at, 0.6, 0.3, 0.55)
    glass(st, at, 84, 0.3, 1.2, 0, 0.5)
    glass(st, at, 91, 0.16, 0.9, 0.4, 0.5)
    armonica(st, at + 0.1, 84, 3.6, 0.16, 0.5, -0.4)
    armonica(st, at + 0.5, 88, 3.2, 0.12, 0.6, 0.4)
    # 7.0: its name in starlight.
    for i, m in enumerate((91, 96, 98, 100, 103, 108)):
        glass(st, 7.0 + i * 0.075, m, 0.17 - i * 0.012, 0.6, (-1) ** i * 0.7, 0.6)
    y = st.hall(3.2, 5200)
    t = np.arange(len(y)) / SR
    shut = np.clip((t - 4.76) / 0.05, 0, 1) * (t < 5.197)
    y *= (1 - shut)[:, None]
    return y, [(0, 13), (1.8, 9), (3.0, 7.5), (5.2, 0)], [*rings, *stars, 5.2, 7.0]


CUES = {'skinPrimordial': primordial, 'skinLegendary': legendary, 'skinCelestial': celestial}


def aim(name: str) -> float:
    text = (ROOT / 'src/audio/cues.ts').read_text()
    return float(re.search(rf'\n  {name}: {{\s*dur: [\d.]+, lufs: (-[\d.]+)', text)[1])


def loud(x: np.ndarray) -> float:
    """Of the mono sum the phone plays."""
    return -0.691 + db(energy_400(k_weight(x.mean(axis=1), SR), SR)) + CHAIN_DB


def staged(x: np.ndarray, plan) -> np.ndarray:
    """Each part at its own loudness: (from, dB under the loudest). What comes before is what makes the end great."""
    t = np.arange(len(x)) / SR
    marks, gains = [], []
    for i, (start, under) in enumerate(plan):
        end = plan[i + 1][0] if i + 1 < len(plan) else len(x) / SR
        g = -under - (loud(x[secs(start):secs(end)]) - CHAIN_DB)
        # The level turns just before the new part speaks.
        marks += [start - 0.004 if i else 0, end - 0.044]
        gains += [g, g]
    return x * (10 ** (np.interp(t, marks, gains) / 20) / 10)[:, None]


def master(x: np.ndarray, plan, lufs: float) -> np.ndarray:
    # The sound font is dull above 2 kHz, and a phone says nothing under 60 Hz.
    x = x + 0.7 * signal.sosfilt(signal.butter(1, 2200, 'hp', fs=SR, output='sos'), x, axis=0)
    sos = np.concatenate([signal.butter(2, 46, 'hp', fs=SR, output='sos'), signal.butter(4, 13000, 'lp', fs=SR, output='sos')])
    x = signal.sosfilt(sos, x, axis=0)
    # The limiter takes from the great part only, so the parts are put back in their places every time round.
    for _ in range(12):
        x = staged(x, plan)
        x = x * 10 ** ((lufs - loud(x)) / 20)
        # Peaks are rounded off first (at most 3 dB), then held.
        knee = CEILING * 0.62
        over = np.maximum(0, np.abs(x) - knee)
        x = np.sign(x) * (np.minimum(np.abs(x), knee) + (CEILING * 1.12 - knee) * np.tanh(over / (CEILING * 1.12 - knee)))
        peak = maximum_filter1d(np.max(np.abs(x), axis=1), secs(0.006))
        gain = np.minimum(1, CEILING / np.maximum(peak, 1e-9))
        gain = uniform_filter1d(-maximum_filter1d(-gain, secs(0.02)), secs(0.012))
        x = np.clip(x * gain[:, None], -CEILING - 0.01, CEILING + 0.01)
    n = secs(0.7)
    x[-n:] *= (0.5 + 0.5 * np.cos(np.pi * np.arange(n) / n))[:, None]
    x[:secs(0.001)] *= np.linspace(0, 1, secs(0.001))[:, None]
    return x


def onset(x: np.ndarray, at: float) -> float:
    """How far from `at` the sound grows fastest (seconds), looking 60 ms to both sides."""
    mono = x.mean(axis=1)
    hop = secs(0.004)
    f, t, z = signal.stft(mono, SR, nperseg=secs(0.012), noverlap=secs(0.012) - hop, padded=False)
    e = np.log(np.abs(z[1:]) + 2e-3)
    rise = np.maximum(0, e[:, 3:] - e[:, :-3]).sum(axis=0)
    when = t[3:] - 0.006
    near = np.abs(when - at) < 0.06
    return float(when[near][np.argmax(rise[near])] - at)


def main() -> None:
    args = sys.argv[1:]
    out = Path(args[args.index('--wav') + 1]) if '--wav' in args else None
    names = [a for a in args if a in CUES] or list(CUES)
    for name in names:
        x, plan, beats = CUES[name]()
        x = master(x, plan, aim(name))
        low = signal.resample_poly(x, 2, 3, axis=0).astype(np.float32)
        path = TAKES / f'{name}_0.mp3'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '128k',
                        '-compression_level', '0', '-map_metadata', '-1', '-id3v2_version', '0', str(path)], input=low.tobytes(), check=True)
        if out:
            wavfile.write(out / f'{name}.wav', SR, x.astype(np.float32))
        off = [onset(x, b) * 1000 for b in beats]
        print(f'{name} {len(x) / SR:.1f} s, {loud(x):.1f} LUFS, {path.stat().st_size / 1000:.0f} kB; off the beats by (ms): {" ".join(f"{o:+.0f}" for o in off)}')


if __name__ == '__main__':
    main()
