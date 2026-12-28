#!/usr/bin/env python3
"""Render the sound-effect stems into src/assets/sfx/*.mp3.

    python3 sfx/render.py [stem ...]

Two sources: FluidSynth with the FluidR3 GM soundfont (MIT) for the tuned instruments,
numpy synthesis for rock, metal, air and sparkle. Every stem gets its own room, a gentle
top-end roll-off (up to 14 kHz where the thing itself is bright) and a peak of -1 dBFS. The game layers them into cues (src/audio/cues.ts),
so one stem serves many sounds. Needs numpy, fluidsynth and ffmpeg.
"""
from __future__ import annotations

import os
import struct
import subprocess
import sys
import tempfile
import zlib
from pathlib import Path

import numpy as np

SR = 48000
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'src' / 'assets' / 'sfx'
SF2 = os.environ.get('SF2', '/usr/share/sounds/sf2/FluidR3_GM.sf2')
TAU = 2 * np.pi

# ---------------------------------------------------------------- basics


def secs(t: float) -> int:
    return int(round(t * SR))


def blank(t: float) -> np.ndarray:
    return np.zeros(secs(t))


def place(dst: np.ndarray, src: np.ndarray, at: float, gain: float = 1.0) -> None:
    i = secs(at)
    n = min(len(src), len(dst) - i)
    if n > 0:
        dst[i:i + n] += src[:n] * gain


def env(n: int, attack: float, tau: float) -> np.ndarray:
    """Linear attack, exponential decay."""
    t = np.arange(n) / SR
    e = np.exp(-np.maximum(0.0, t - attack) / tau)
    if attack > 0:
        e *= np.minimum(1.0, t / attack)
    return e


def shape(x: np.ndarray, lo: float = 0.0, hi: float = 16000.0, order: int = 2) -> np.ndarray:
    """Zero-phase band shaping with Butterworth-like skirts (for noise, before enveloping)."""
    n = 1 << int(np.ceil(np.log2(len(x) + 512)))
    f = np.fft.rfftfreq(n, 1 / SR)
    g = 1 / np.sqrt(1 + (f / hi) ** (2 * order))
    if lo > 0:
        g *= 1 / np.sqrt(1 + (lo / np.maximum(f, 1e-6)) ** (2 * order))
    return np.fft.irfft(np.fft.rfft(x, n) * g, n)[:len(x)]


def biquad(x: np.ndarray, kind: str, f, q: float = 0.707, db: float = 0.0, block: int = 32) -> np.ndarray:
    """RBJ biquad; `f` may be an array (a moving cutoff, refreshed every block)."""
    out = [0.0] * len(x)
    xs = x.tolist()
    moving = isinstance(f, np.ndarray)
    x1 = x2 = y1 = y2 = 0.0
    b0 = b1 = b2 = a1 = a2 = 0.0
    for i, v in enumerate(xs):
        if i == 0 or (moving and i % block == 0):
            w = TAU * min(float(f[i] if moving else f), SR * 0.45) / SR
            cw, sw = float(np.cos(w)), float(np.sin(w))
            alpha = sw / (2 * q)
            A = 10 ** (db / 40)
            if kind == 'lp':
                c = ((1 - cw) / 2, 1 - cw, (1 - cw) / 2, 1 + alpha, -2 * cw, 1 - alpha)
            elif kind == 'hp':
                c = ((1 + cw) / 2, -(1 + cw), (1 + cw) / 2, 1 + alpha, -2 * cw, 1 - alpha)
            elif kind == 'bp':
                c = (alpha, 0.0, -alpha, 1 + alpha, -2 * cw, 1 - alpha)
            elif kind == 'peak':
                c = (1 + alpha * A, -2 * cw, 1 - alpha * A, 1 + alpha / A, -2 * cw, 1 - alpha / A)
            elif kind == 'highshelf':
                s = 2 * np.sqrt(A) * alpha
                c = (A * ((A + 1) + (A - 1) * cw + s), -2 * A * ((A - 1) + (A + 1) * cw),
                     A * ((A + 1) + (A - 1) * cw - s), (A + 1) - (A - 1) * cw + s,
                     2 * ((A - 1) - (A + 1) * cw), (A + 1) - (A - 1) * cw - s)
            else:
                raise ValueError(kind)
            b0, b1, b2, a1, a2 = c[0] / c[3], c[1] / c[3], c[2] / c[3], c[4] / c[3], c[5] / c[3]
        y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        x2, x1, y2, y1 = x1, v, y1, y
        out[i] = y
    return np.array(out)


def convolve(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    n = 1 << int(np.ceil(np.log2(len(a) + len(b))))
    return np.fft.irfft(np.fft.rfft(a, n) * np.fft.rfft(b, n), n)[:len(a) + len(b) - 1]


def room(x: np.ndarray, rt: float, wet: float, rng, predelay: float = 0.008, damp: float = 3500,
         early: int = 9) -> np.ndarray:
    """Convolution room: a few early reflections plus a tail whose highs die first."""
    n = secs(rt)
    t = np.arange(n) / SR
    decay = lambda r: np.exp(-6.9 * t / r)
    noise = rng.standard_normal(n)
    low = shape(noise, 150, damp * 0.45) * decay(rt)
    mid = shape(noise, damp * 0.45, damp) * decay(rt * 0.6)
    high = shape(noise, damp, 13000) * decay(rt * 0.28)
    tail = (low + mid * 0.8 + high * 0.5) * np.minimum(1.0, t / 0.012)
    tail /= np.sqrt(np.sum(tail ** 2))
    ir = np.concatenate([np.zeros(secs(predelay)), tail])
    for _ in range(early):
        d = secs(rng.uniform(0.004, 0.035))
        ir[d] += rng.choice([-1.0, 1.0]) * rng.uniform(0.08, 0.22)
    y = convolve(x, ir) * wet
    y[:len(x)] += x
    return y


def modes(freqs, amps, taus, dur: float, rng, attack: float = 0.0006, bend: float = 0.0) -> np.ndarray:
    """A struck body: decaying partials with random phase (bend > 0 drops the pitch at first)."""
    n = secs(dur)
    t = np.arange(n) / SR
    y = np.zeros(n)
    for f, a, tau in zip(freqs, amps, taus):
        if f > SR * 0.42:
            continue
        ph = TAU * f * (t + bend * 0.02 * (1 - np.exp(-t / 0.02)))
        y += a * np.sin(ph + rng.uniform(0, 0.4)) * np.exp(-t / tau)
    y *= np.minimum(1.0, t / max(attack, 1 / SR))
    return y


def click(dur: float, lo: float, hi: float, tau: float, rng) -> np.ndarray:
    n = secs(dur)
    return shape(rng.standard_normal(n), lo, hi) * env(n, 0.0003, tau)


def pebble(rng, size: float = 1.0) -> np.ndarray:
    """One small stone tapping another."""
    base = rng.uniform(900, 2600) / size
    y = modes([base, base * rng.uniform(1.4, 1.9), base * rng.uniform(2.3, 3.1)],
              [1.0, 0.5, 0.25], [0.006 * size, 0.004 * size, 0.003], 0.05, rng)
    y[:secs(0.012)] += click(0.012, 1500, 9000, 0.0015, rng) * 0.4
    return y


def grit(dur: float, count: int, rng, lo: float = 700, hi: float = 7500) -> np.ndarray:
    """Fracture noise: a shower of tiny breaks, dense at first."""
    y = blank(dur)
    for _ in range(count):
        at = dur * rng.beta(1.0, 3.5)
        f = rng.uniform(lo, hi)
        g = modes([f, f * rng.uniform(1.3, 1.8)], [1, 0.6], [rng.uniform(0.0008, 0.004)] * 2, 0.02, rng, 0.0002)
        place(y, g, at, rng.uniform(0.15, 1.0) * np.exp(-at / (dur * 0.45)))
    return y


# ---------------------------------------------------------------- percussive stems


def stone_crack(rng, f0: float, weight: float, grains: int, dur: float = 0.34) -> np.ndarray:
    y = blank(dur)
    place(y, click(0.02, 1800, 11000, 0.0022, rng), 0.0, 1.7)
    ratios = [1.0, 1.62, 2.21, 3.05, 4.3]
    place(y, modes([f0 * r * rng.uniform(0.95, 1.05) for r in ratios], [1.0, 0.8, 0.55, 0.35, 0.2],
                   [0.024, 0.016, 0.011, 0.008, 0.005], 0.16, rng), 0.0, 0.55)
    place(y, grit(dur * 0.8, grains, rng), 0.004, 0.75)
    place(y, modes([f0 * 0.22, f0 * 0.37], [1.0, 0.5], [0.045, 0.028], 0.2, rng, 0.002, 1.2), 0.0, weight)
    n = secs(0.14)
    place(y, shape(rng.standard_normal(n), 180, 1100) * env(n, 0.001, 0.028), 0.0, 0.9)
    return room(y, 0.32, 0.22, rng)


def stone_break(rng) -> np.ndarray:
    """A geode coming apart: two fractures, a hollow knock and a dry crumble."""
    y = blank(0.75)
    place(y, stone_crack(rng, 620, 0.9, 40), 0.0, 1.0)
    place(y, stone_crack(rng, 900, 0.4, 24), 0.042, 0.6)
    # The hollow of the geode.
    place(y, modes([236, 362, 585, 940], [1.0, 0.7, 0.4, 0.2], [0.09, 0.07, 0.045, 0.03], 0.4, rng, 0.001, 0.5),
          0.008, 0.55)
    place(y, grit(0.45, 70, rng, 500, 3600), 0.06, 0.5)
    return room(y, 0.45, 0.24, rng)


def debris(rng, count: int, dur: float) -> np.ndarray:
    y = blank(dur)
    for _ in range(count):
        at = rng.beta(1.1, 2.8) * dur * 0.82
        size = rng.uniform(0.7, 1.9)
        g = rng.uniform(0.25, 1.0) * np.exp(-at / (dur * 0.5))
        place(y, pebble(rng, size), at, g)
        # Some bounce once or twice more.
        if rng.random() < 0.3:
            gap = rng.uniform(0.05, 0.11)
            place(y, pebble(rng, size), at + gap, g * 0.45)
            place(y, pebble(rng, size), at + gap * 1.55, g * 0.22)
    n = len(y)
    y += shape(rng.standard_normal(n), 300, 2400) * env(n, 0.02, dur * 0.18) * 0.05
    return room(y, 0.4, 0.3, rng)


def thud(rng, f0: float) -> np.ndarray:
    """Hammer meeting rock: weight first, then the knock of the handle and stone."""
    dur = 0.42
    n = secs(dur)
    t = np.arange(n) / SR
    y = blank(dur)
    f = f0 * 0.42 + f0 * 0.58 * np.exp(-t / 0.035)
    y += np.sin(TAU * np.cumsum(f) / SR) * env(n, 0.0025, 0.085)
    y += np.sin(TAU * np.cumsum(f * 2.04) / SR) * env(n, 0.002, 0.04) * 0.45
    place(y, modes([292, 418, 671, 1130], [1.0, 0.75, 0.4, 0.2], [0.034, 0.024, 0.016, 0.01], 0.2, rng), 0.0, 0.34)
    place(y, shape(rng.standard_normal(secs(0.09)), 90, 900) * env(secs(0.09), 0.001, 0.016), 0.0, 1.1)
    place(y, click(0.012, 1200, 4200, 0.0018, rng), 0.0, 0.4)
    y = np.tanh(y * 1.25)
    return room(y, 0.3, 0.16, rng)


def boom(rng) -> np.ndarray:
    dur = 1.5
    n = secs(dur)
    t = np.arange(n) / SR
    f = 42 + 68 * np.exp(-t / 0.12)
    y = np.sin(TAU * np.cumsum(f) / SR) * env(n, 0.006, 0.34)
    y += np.sin(TAU * np.cumsum(f * 2) / SR) * env(n, 0.004, 0.2) * 0.4
    y += np.sin(TAU * np.cumsum(f * 3.02) / SR) * env(n, 0.003, 0.11) * 0.18
    y += shape(rng.standard_normal(n), 40, 260) * env(n, 0.004, 0.22) * 1.6
    y += shape(rng.standard_normal(n), 200, 1400) * env(n, 0.002, 0.05) * 0.5
    y = np.tanh(y * 1.1)
    return room(y, 1.3, 0.35, rng, damp=1800)


def whoosh(rng) -> np.ndarray:
    dur = 0.3
    n = secs(dur)
    u = np.arange(n) / n
    f = 280 + 1500 * np.exp(-((u - 0.62) / 0.24) ** 2)
    air = biquad(rng.standard_normal(n), 'bp', f, 1.5)
    low = shape(rng.standard_normal(n), 90, 520)
    bell = np.exp(-((u - 0.55) / 0.2) ** 2) * np.minimum(1, (1 - u) * 12) * np.minimum(1, u * 12)
    return (air + low * 0.45) * bell


def knock(rng) -> np.ndarray:
    """A small rounded wooden knock for the interface."""
    y = modes([512, 1108, 1870], [1.0, 0.32, 0.1], [0.028, 0.012, 0.006], 0.14, rng, 0.0015, 0.3)
    y[:secs(0.015)] += click(0.015, 600, 2600, 0.0016, rng) * 0.28
    return room(y, 0.25, 0.12, rng)


def coin(rng, f0: float) -> np.ndarray:
    """A brass disc dropped on wood: its five modes, then two bounces."""
    ratios = [1.0, 1.47, 2.09, 2.56, 3.4]
    disc = lambda g: modes([f0 * r * rng.uniform(0.997, 1.003) for r in ratios], [1.0, 0.7, 0.5, 0.36, 0.22],
                           [t * g for t in (0.05, 0.042, 0.034, 0.028, 0.02)], 0.3, rng, 0.0006)
    y = blank(0.4)
    place(y, disc(1.0), 0.0, 1.0)
    place(y, disc(0.7), 0.055, 0.42)
    place(y, disc(0.5), 0.085, 0.22)
    place(y, click(0.01, 3000, 12000, 0.0009, rng), 0.0, 0.3)
    return room(y, 0.35, 0.12, rng)


def anvil(rng) -> np.ndarray:
    f0 = 690.0
    ratios = [1.0, 1.506, 2.0, 2.756, 3.41, 4.07, 5.2]
    amps = [1.0, 0.75, 0.5, 0.42, 0.25, 0.16, 0.08]
    taus = [0.42, 0.3, 0.26, 0.18, 0.12, 0.08, 0.05]
    y = modes([f0 * r for r in ratios], amps, taus, 1.3, rng, 0.0008)
    y += modes([f0 * r * 1.0042 for r in ratios[:4]], [a * 0.6 for a in amps[:4]], taus[:4], 1.3, rng, 0.0008)
    place(y, click(0.02, 1500, 5500, 0.0025, rng), 0.0, 1.6)
    place(y, modes([150, 232], [1.0, 0.6], [0.05, 0.035], 0.2, rng, 0.001, 1.0), 0.0, 1.0)
    return room(y, 0.7, 0.2, rng)


def shatter(rng) -> np.ndarray:
    """Armour plate giving way: a clang, a split, and shards ringing on the bench."""
    y = blank(1.0)
    f0 = 430.0
    place(y, modes([f0, f0 * 1.71, f0 * 2.53, f0 * 3.9, f0 * 5.4], [1.0, 0.8, 0.55, 0.3, 0.16],
                   [0.16, 0.11, 0.085, 0.05, 0.035], 0.6, rng, 0.0008, 0.4), 0.0, 0.7)
    place(y, stone_crack(rng, 760, 0.8, 30), 0.0, 1.1)
    for _ in range(16):
        at = 0.04 + rng.beta(1.2, 2.6) * 0.5
        f = rng.uniform(1100, 3400)
        shard = modes([f, f * 1.59, f * 2.31], [1.0, 0.45, 0.2], [0.04, 0.028, 0.016], 0.2, rng)
        place(y, shard, at, rng.uniform(0.1, 0.34) * np.exp(-at * 2.2))
    return room(y, 0.55, 0.26, rng)


def fizz(rng) -> np.ndarray:
    """An unstable rock: crackle and hiss swelling over a low growl."""
    dur = 0.9
    n = secs(dur)
    u = np.arange(n) / n
    swell = np.minimum(1, u / 0.7) ** 1.6 * np.minimum(1, (1 - u) / 0.12) + 0.001
    y = blank(dur)
    for _ in range(190):
        at = dur * 0.92 * rng.beta(2.0, 1.5)
        f = rng.uniform(900, 4200)
        place(y, modes([f], [1], [rng.uniform(0.0008, 0.003)], 0.014, rng, 0.0002), at, rng.uniform(0.1, 0.8))
    y += shape(rng.standard_normal(n), 1400, 3800) * 0.22
    t = np.arange(n) / SR
    y += shape(rng.standard_normal(n), 50, 220) * (1 + 0.7 * np.sin(TAU * 17 * t)) * 0.8
    y += np.sin(TAU * np.cumsum(90 + 140 * u ** 2) / SR) * 0.3
    return room(y * swell, 0.35, 0.18, rng)


def blast(rng) -> np.ndarray:
    """The volatile rock going up: a round whump of air, not a bang."""
    dur = 1.1
    n = secs(dur)
    t = np.arange(n) / SR
    f = 160 + 2600 * np.exp(-t / 0.14)
    y = biquad(rng.standard_normal(n), 'lp', f, 0.9) * env(n, 0.012, 0.2)
    y += np.sin(TAU * np.cumsum(55 + 120 * np.exp(-t / 0.08)) / SR) * env(n, 0.004, 0.19) * 0.7
    place(y, grit(0.7, 90, rng, 600, 4200), 0.03, 0.35)
    return room(np.tanh(y), 0.9, 0.3, rng, damp=2600)


def sparkle(rng) -> np.ndarray:
    """Crystal dust: soft glassy grains, pentatonic, thinning out."""
    dur = 1.3
    y = blank(dur)
    notes = [2093.0, 2349.3, 2637.0, 3136.0, 3520.0, 4186.0, 4698.6, 5274.0]
    count = 54
    for i in range(count):
        at = (i / count) ** 1.25 * dur * 0.72 + rng.uniform(0, 0.045)
        f = notes[int(rng.integers(len(notes)))] * rng.uniform(0.997, 1.003)
        n = secs(0.3)
        t = np.arange(n) / SR
        g = np.sin(TAU * f * t) + 0.18 * np.sin(TAU * f * 1.502 * t)
        g += 0.3 * np.sin(TAU * f * 2.76 * t) * np.exp(-t / 0.02) * (f * 2.76 < 14000)
        g *= env(n, 0.003, rng.uniform(0.03, 0.09))
        place(y, g, at, rng.uniform(0.3, 1.0) * (1 - 0.55 * i / count) * (2600 / f) ** 0.4)
    return room(y, 1.4, 0.5, rng, damp=7000, early=4)


def riser(rng) -> np.ndarray:
    """The cavern holding its breath before the hammer lands (about 2.75 s)."""
    dur = 2.85
    n = secs(dur)
    u = np.arange(n) / n
    t = np.arange(n) / SR
    air = biquad(rng.standard_normal(n), 'bp', 180 * (16 ** (u ** 1.6)), 1.6, block=64) * u ** 2.2
    wind = shape(rng.standard_normal(n), 120, 700) * (0.55 + 0.45 * np.sin(TAU * 0.7 * t)) * np.minimum(1, t / 0.9)
    drone = np.zeros(n)
    for f, a in ((65.41, 0.6), (98.0, 0.42), (130.81, 0.34), (196.0, 0.2), (261.63, 0.12)):
        for det in (0.996, 1.004):
            drone += np.sin(TAU * f * det * t + rng.uniform(0, 6)) * a
    drone *= np.minimum(1, t / 1.6) * (0.35 + 0.65 * u ** 2)
    rise = np.sin(TAU * np.cumsum(98 * (4 ** (u ** 1.8))) / SR) * u ** 3
    y = air * 1.5 + wind * 0.3 + drone * 0.22 + rise * 0.22
    # Glints arriving faster and faster.
    notes = [1046.5, 1174.7, 1318.5, 1568.0, 1760.0, 2093.0, 2349.3, 2637.0]
    at, i = 0.35, 0
    while at < dur - 0.1:
        f = notes[i % len(notes)]
        m = secs(0.35)
        tm = np.arange(m) / SR
        place(y, np.sin(TAU * f * tm) * env(m, 0.008, 0.07), at, 0.06 + 0.11 * at / dur)
        at += max(0.055, 0.27 * 0.9 ** i)
        i += 1
    y *= np.minimum(1, (1 - u) / 0.025)
    return room(y, 1.0, 0.25, rng, damp=3000)


# ---------------------------------------------------------------- tuned stems (FluidSynth)


def vlq(v: int) -> bytes:
    out = [v & 0x7f]
    v >>= 7
    while v:
        out.append(0x80 | (v & 0x7f))
        v >>= 7
    return bytes(reversed(out))


def midi_file(path: str, tracks) -> None:
    """tracks: [(channel, program, [(start s, length s, key, velocity)], expression)]."""
    TPQ, bpm = 480, 120
    tick = lambda s: int(round(s * TPQ * bpm / 60))
    events = []  # (tick, order, bytes)
    for ch, program, notes, swell in tracks:
        events.append((0, 0, bytes([0xC0 | ch, program])))
        events.append((0, 0, bytes([0xB0 | ch, 7, 110])))
        events.append((0, 0, bytes([0xB0 | ch, 91, 0])))
        events.append((0, 0, bytes([0xB0 | ch, 93, 0])))
        for point, value in swell or []:
            events.append((tick(point), 1, bytes([0xB0 | ch, 11, value])))
        for start, length, key, vel in notes:
            events.append((tick(start), 2, bytes([0x90 | ch, key, vel])))
            events.append((tick(start + length), 1, bytes([0x80 | ch, key, 0])))
    events.sort(key=lambda e: (e[0], e[1]))
    body = b'\x00\xff\x51\x03' + struct.pack('>I', 60_000_000 // bpm)[1:]
    last = 0
    for at, _, data in events:
        body += vlq(at - last) + data
        last = at
    body += vlq(tick(3.5)) + b'\xff\x2f\x00'
    with open(path, 'wb') as fh:
        fh.write(b'MThd' + struct.pack('>IHHH', 6, 0, 1, TPQ) + b'MTrk' + struct.pack('>I', len(body)) + body)


def fluid(tracks, dur: float) -> np.ndarray:
    with tempfile.TemporaryDirectory() as tmp:
        mid, raw = os.path.join(tmp, 'a.mid'), os.path.join(tmp, 'a.raw')
        midi_file(mid, tracks)
        subprocess.run(['fluidsynth', '-ni', '-q', '-g', '0.5', '-R', '0', '-C', '0', '-r', str(SR),
                        '-T', 'raw', '-O', 'float', '-F', raw, SF2, mid], check=True, stdout=subprocess.DEVNULL)
        data = np.fromfile(raw, dtype=np.float32).reshape(-1, 2).mean(axis=1).astype(np.float64)
    # Start on the note, however long the file's silent lead-in is.
    top = np.max(np.abs(data))
    first = int(np.argmax(np.abs(data) > top * 0.004))
    data = data[max(0, first - 16):]
    out = blank(dur)
    place(out, data, 0.0)
    return out


def one(program: int, key: int, vel: int, hold: float, dur: float):
    return [(0, program, [(0.0, hold, key, vel)], None)], dur


def mallet(rng, program, key, vel, dur, rt=1.0, wet=0.22, air=0.0, attack=0.0, fade=0.3, lp=14000.0):
    y = fluid([(0, program, [(0.0, dur, key, vel)], None)], dur)
    if attack:
        n = secs(attack)
        y[:n] *= np.linspace(0, 1, n)
    y = biquad(y, 'highshelf', 4500, 0.7, air)
    y = biquad(y, 'lp', lp, 0.7)
    n = secs(fade)
    y[-n:] *= np.linspace(1, 0, n) ** 1.5
    return room(y, rt, wet, rng)


def horns(rng) -> np.ndarray:
    """A warm C major chord: horns and trombones with a touch of strings, swelling open."""
    swell = [(0.0, 80), (0.08, 100), (0.2, 116), (0.5, 127), (1.1, 108), (1.35, 70)]
    y = fluid([
        (0, 60, [(0.0, 1.35, k, v) for k, v in ((60, 92), (64, 90), (67, 94), (72, 100))], swell),
        (1, 57, [(0.0, 1.35, k, 80) for k in (48, 55)], swell),
        (2, 48, [(0.0, 1.35, k, 70) for k in (76, 79)], swell),
    ], 2.0)
    y = biquad(biquad(y, 'highshelf', 4500, 0.7, -3), 'lp', 11000)
    return room(y, 1.5, 0.3, rng)


def brass_stab(rng) -> np.ndarray:
    y = fluid([
        (0, 61, [(0.0, 0.16, 72, 104)], None),
        (1, 60, [(0.0, 0.18, 67, 96), (0.0, 0.18, 60, 92)], None),
    ], 0.55)
    y = biquad(biquad(y, 'highshelf', 4500, 0.7, -3), 'lp', 11000)
    return room(y, 0.9, 0.24, rng)


def choir(rng) -> np.ndarray:
    swell = [(0.0, 30), (0.15, 70), (0.35, 105), (0.6, 127), (1.5, 110), (1.9, 70)]
    y = fluid([(0, 52, [(0.0, 1.9, k, v) for k, v in ((60, 84), (67, 80), (72, 86), (76, 78))], swell)], 2.6)
    y = biquad(biquad(y, 'highshelf', 5000, 0.7, -2), 'lp', 12000)
    return room(y, 1.9, 0.45, rng)


def strings(rng) -> np.ndarray:
    swell = [(0.0, 40), (0.2, 80), (0.5, 112), (0.9, 127), (1.5, 100), (1.9, 60)]
    y = fluid([(0, 49, [(0.0, 1.9, k, 88) for k in (48, 55, 64, 72, 79)], swell)], 2.6)
    y = biquad(biquad(y, 'highshelf', 4500, 0.7, -2), 'lp', 11000)
    return room(y, 1.8, 0.4, rng)


def harp_gliss(rng) -> np.ndarray:
    keys = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84, 86, 88, 91, 93, 96]
    notes = [(i * 0.033, 1.6, k, 58 + i * 3) for i, k in enumerate(keys)]
    y = fluid([(0, 46, notes, None)], 2.1)
    y = biquad(biquad(y, 'highshelf', 5000, 0.7, -1), 'lp', 13000)
    n = secs(0.5)
    y[-n:] *= np.linspace(1, 0, n)
    return room(y, 1.6, 0.35, rng)


def timp(rng) -> np.ndarray:
    y = fluid([(0, 47, [(0.0, 1.3, 36, 118)], None), (1, 47, [(0.0, 1.3, 48, 70)], None)], 1.5)
    n = secs(0.4)
    y[-n:] *= np.linspace(1, 0, n)
    return room(y, 1.2, 0.25, rng, damp=2500)


def timp_roll(rng) -> np.ndarray:
    notes = [(i * 0.062, 0.3, 43, int(40 + 70 * (i / 14) ** 1.3)) for i in range(15)]
    y = fluid([(0, 47, notes, None)], 1.15)
    n = secs(0.12)
    y[-n:] *= np.linspace(1, 0, n)
    return room(y, 0.9, 0.2, rng, damp=2500)


def cymbal(rng) -> np.ndarray:
    """A soft cymbal swell (reverse cymbal), rolled off just under where it would hiss."""
    y = fluid([(0, 119, [(0.0, 1.5, 60, 96)], None)], 1.5)
    y = biquad(biquad(y, 'hp', 500), 'lp', 13000)
    n = secs(0.09)
    y[-n:] *= np.linspace(1, 0, n)
    return y


# ---------------------------------------------------------------- table

# name: (builder, roll-off Hz)
STEMS = {
    'crackA': (lambda r: stone_crack(r, 760, 0.55, 26), 13000),
    'crackB': (lambda r: stone_crack(r, 940, 0.45, 34), 13000),
    'crackC': (lambda r: stone_crack(r, 640, 0.7, 22), 12000),
    'break': (stone_break, 12000),
    'debrisA': (lambda r: debris(r, 24, 0.85), 11000),
    'debrisB': (lambda r: debris(r, 34, 1.05), 11000),
    'thudA': (lambda r: thud(r, 138), 9000),
    'thudB': (lambda r: thud(r, 118), 9000),
    'thudC': (lambda r: thud(r, 156), 9000),
    'boom': (boom, 4000),
    'whoosh': (whoosh, 9000),
    'knock': (knock, 8000),
    'coinA': (lambda r: coin(r, 2093.0), 14000),
    'coinB': (lambda r: coin(r, 2349.3), 14000),
    'anvil': (anvil, 13000),
    'shatter': (shatter, 13000),
    'fizz': (fizz, 11000),
    'blast': (blast, 9000),
    'sparkle': (sparkle, 14000),
    'riser': (riser, 11000),
    # tuned: the number is the MIDI note it sounds at
    'celesta72': (lambda r: mallet(r, 8, 72, 104, 1.5, 1.1, 0.24), 13000),
    'celesta84': (lambda r: mallet(r, 8, 84, 96, 1.2, 1.1, 0.26), 14000),
    'vibes60': (lambda r: mallet(r, 11, 60, 92, 1.7, 1.2, 0.2), 11000),
    'harp60': (lambda r: mallet(r, 46, 60, 100, 1.5, 1.0, 0.2), 12000),
    'harp72': (lambda r: mallet(r, 46, 72, 100, 1.25, 1.0, 0.22), 13000),
    'marimba72': (lambda r: mallet(r, 12, 72, 92, 0.45, 0.4, 0.14, fade=0.12), 10000),
    'bell72': (lambda r: mallet(r, 14, 72, 92, 2.3, 1.6, 0.24, -1, attack=0.002, fade=0.7), 12000),
    'horns': (horns, 10000),
    'stab': (brass_stab, 11000),
    'choir': (choir, 12000),
    'strings': (strings, 11000),
    'gliss': (harp_gliss, 13000),
    'timp': (timp, 4000),
    'roll': (timp_roll, 4000),
    'cymbal': (cymbal, 13000),
}

# MP3 quality (libmp3lame VBR, lower is better). Long soft beds can take more compression.
QUALITY = {'strings': 5, 'choir': 4, 'riser': 4, 'boom': 4, 'timp': 4, 'roll': 4, 'cymbal': 5, 'horns': 3}


def finish(y: np.ndarray, lp: float) -> np.ndarray:
    y = biquad(y - np.mean(y), 'hp', 28)
    y = biquad(y, 'lp', lp, 0.62)
    y *= 0.89 / max(1e-9, np.max(np.abs(y)))
    # Drop the inaudible end of the tail.
    loud = np.nonzero(np.abs(y) > 0.0022)[0]
    end = min(len(y), (loud[-1] if len(loud) else 0) + secs(0.03))
    y = y[:end].copy()
    n = min(len(y), secs(0.03))
    y[-n:] *= np.linspace(1, 0, n)
    return y


def encode(name: str, y: np.ndarray) -> int:
    path = OUT / f'{name}.mp3'
    subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1',
                    '-i', '-', '-c:a', 'libmp3lame', '-q:a', str(QUALITY.get(name, 2)), '-ar', str(SR),
                    '-map_metadata', '-1', '-id3v2_version', '0', str(path)],
                   input=y.astype(np.float32).tobytes(), check=True)
    return path.stat().st_size


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    only = sys.argv[1:]
    for name, (build, lp) in STEMS.items():
        if only and name not in only:
            continue
        rng = np.random.default_rng(zlib.crc32(name.encode()))
        y = finish(build(rng), lp)
        size = encode(name, y)
        print(f'{name:10s} {len(y) / SR:5.2f} s {size / 1024:6.1f} KiB')
    files = list(OUT.glob('*.mp3'))
    total = sum(f.stat().st_size for f in files)
    print(f'{len(files)} stems, {total} bytes ({total / 1024:.0f} KiB)')


if __name__ == '__main__':
    main()
