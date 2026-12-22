"""Render the recorded takes: geode breaks, hammer hits, the Treasure Vault and the Deep Dig.

    python music/takes.py --work DIR [--only splitStone,skinCelestial]

Every cue gets several takes that differ in their notes and their physics, not just in pitch, so
the game can rotate through them without ever playing the same thing twice in a row. Rock, metal
and glass are modal synthesis and filtered noise; choir, brass, harp and timpani come from the
FluidR3 GM soundfont (MIT). Writes src/assets/sfx/takes/*.mp3 and src/assets/sfx/takes.ts.
Same requirements as render.py.
"""
import argparse
import math
import os
import subprocess

import mido
import numpy as np
from scipy import signal
from scipy.io import wavfile

from render import ROOT, SOUNDFONT, SR, hall, limit, run

OUT = os.path.join(ROOT, "src", "assets", "sfx", "takes")
OUT_SR = 32000
TAU = 2 * math.pi
# effects gain * master gain * the compressor's make-up gain: see CHAIN_GAIN in cues.ts.
CHAIN_DB = 20 * math.log10(0.8 * 0.92 * 1.29)
WORK = "."

# ---------- Basics ----------


def secs(t):
    return int(round(t * SR))


class Mix:
    """A stereo buffer with a dry bus and a reverb send."""

    def __init__(self, seconds, seed):
        self.dry = np.zeros((secs(seconds), 2))
        self.send = np.zeros((secs(seconds), 2))
        self.rng = np.random.default_rng(seed)

    def add(self, x, at, gain=1.0, pan=0.0, send=0.15):
        i = secs(at)
        if x.ndim == 1:
            a = (pan + 1) * math.pi / 4
            x = np.stack([x * math.cos(a), x * math.sin(a)], axis=1) * math.sqrt(2)
        n = min(len(x), len(self.dry) - i)
        if n > 0:
            self.dry[i: i + n] += x[:n] * gain
            self.send[i: i + n] += x[:n] * gain * send

    def u(self, lo, hi):
        return float(self.rng.uniform(lo, hi))

    def render(self, room=1.0, wet=1.0):
        ir = hall(room, seed=9)
        wet_sig = np.stack([signal.fftconvolve(self.send[:, c], ir[:, c])[: len(self.dry)] for c in range(2)], axis=1)
        return self.dry + wet_sig * wet


def noise(mix, seconds):
    return mix.rng.standard_normal(secs(seconds))


def bp(x, lo, hi, order=2):
    return signal.sosfilt(signal.butter(order, [lo, min(hi, SR * 0.45)], "bandpass", fs=SR, output="sos"), x)


def lp(x, hz, order=2):
    return signal.sosfilt(signal.butter(order, hz, "lowpass", fs=SR, output="sos"), x, axis=0)


def hp(x, hz, order=2):
    return signal.sosfilt(signal.butter(order, hz, "highpass", fs=SR, output="sos"), x, axis=0)


def env(n, attack, tau):
    t = np.arange(n) / SR
    e = np.exp(-np.maximum(0.0, t - attack) / tau)
    if attack > 0:
        e *= np.minimum(1.0, t / attack)
    return e


def modes(mix, f, partials, seconds, attack=0.001, beat=0.0):
    """A struck object: damped sines, (ratio, level, decay seconds)."""
    n = secs(seconds)
    t = np.arange(n) / SR
    x = np.zeros(n)
    for ratio, level, tau in partials:
        g = f * ratio
        if g < SR * 0.42:
            x += level * np.sin(TAU * g * t + mix.u(0, TAU)) * np.exp(-t / tau)
            if beat:
                x += level * 0.5 * np.sin(TAU * (g + beat) * t + mix.u(0, TAU)) * np.exp(-t / tau)
    x *= np.minimum(1, t / attack)
    k = min(n, secs(0.01))
    x[-k:] *= np.linspace(1, 0, k)
    return x


def hz(midi):
    return 440 * 2 ** ((midi - 69) / 12)


# ---------- Materials ----------

CRYSTAL = [(1, 1, 1.0), (2.0, 0.18, 0.55), (2.76, 0.26, 0.32), (5.4, 0.1, 0.14), (8.93, 0.035, 0.06)]
METAL = [(1, 1, 1.0), (1.51, 0.6, 0.8), (2.32, 0.55, 0.6), (3.18, 0.35, 0.45), (4.7, 0.22, 0.3), (6.3, 0.12, 0.2)]
WOOD = [(1, 1, 1.0), (2.57, 0.4, 0.5), (4.1, 0.16, 0.3)]


def crystal(mix, at, midi, amp, ring=0.7, pan=0.0, send=0.35, soft=0.002):
    """One struck crystal: the two sides beat at slightly different rates, so it shimmers wide."""
    n = ring * 3.2
    sides = [modes(mix, hz(midi), [(r, a, d * ring) for r, a, d in CRYSTAL], n, soft, beat=mix.u(0.8, 3.0))
             for _ in range(2)]
    a = (pan + 1) * math.pi / 4
    x = np.stack([sides[0] * math.cos(a), sides[1] * math.sin(a)], axis=1)
    mix.add(x, at, amp * 0.8, send=send)


def tinkles(mix, at, spread, count, amp, notes=(96, 98, 100, 103, 105, 108), send=0.45):
    """Splinters of crystal settling: tiny high pings, thinning out."""
    for i in range(count):
        t = at + spread * (i / max(1, count)) ** 1.3 + mix.u(0, spread / count * 2)
        f = hz(float(mix.rng.choice(notes)) + mix.u(-0.12, 0.12))
        x = modes(mix, f, [(1, 1, mix.u(0.02, 0.07)), (2.76, 0.2, 0.012)], 0.3, 0.0006)
        mix.add(x, t, amp * mix.u(0.35, 1.0) * (1 - 0.6 * i / count), pan=mix.u(-0.85, 0.85), send=send)


def click(mix, at, lo, hi, tau, amp, pan=0.0, send=0.1):
    x = bp(noise(mix, tau * 7 + 0.004), lo, hi) * env(secs(tau * 7 + 0.004), 0.0003, tau)
    mix.add(x, at, amp, pan=pan, send=send)


def thump(mix, at, f0, f1, tau, amp, send=0.08):
    n = secs(tau * 6)
    t = np.arange(n) / SR
    pitch = f1 + (f0 - f1) * np.exp(-t / 0.028)
    x = np.sin(TAU * np.cumsum(pitch) / SR) * env(n, 0.002, tau)
    x = np.tanh(x * 1.7) / math.tanh(1.7)  # harmonics, so a phone speaker still hears the weight
    mix.add(x, at, amp, send=send)


def fracture(mix, at, amp, bright=1.0, grains=42):
    """Stone giving way: one hard snap, then a quick tearing run of smaller ones."""
    for d in (0.0, mix.u(0.004, 0.009), mix.u(0.013, 0.024)):
        x = hp(noise(mix, 0.03), 650) * env(secs(0.03), 0.0002, mix.u(0.0025, 0.005))
        mix.add(lp(x, 9000 * bright), at + d, amp * (1.0 if d == 0 else 0.55), pan=mix.u(-0.2, 0.2), send=0.2)
    for _ in range(grains):
        d = float(mix.rng.exponential(0.035))
        centre = math.exp(mix.u(math.log(700), math.log(5200 * bright)))
        click(mix, at + d, centre * 0.7, centre * 1.45, mix.u(0.0008, 0.0035), amp * mix.u(0.2, 0.75) * math.exp(-d / 0.09),
              pan=mix.u(-0.5, 0.5))
    body = modes(mix, 1.0, [(math.exp(mix.u(math.log(170), math.log(1900))), mix.u(0.3, 1.0), mix.u(0.012, 0.055))
                            for _ in range(8)], 0.35, 0.001)
    mix.add(body, at, amp * 0.16, send=0.15)


def pebbles(mix, at, count, spread, amp):
    """Chips landing on the bench, each with a smaller bounce."""
    for i in range(count):
        t = at + spread * float(mix.rng.beta(1.3, 2.6))
        f = math.exp(mix.u(math.log(900), math.log(4200)))
        weight = amp * mix.u(0.3, 1.0) * (1 - 0.6 * (t - at) / max(spread, 0.01))
        pan = mix.u(-0.7, 0.7)
        for bounce, level in ((0.0, 1.0), (mix.u(0.035, 0.09), 0.35)):
            x = modes(mix, f, [(1, 1, mix.u(0.003, 0.011)), (mix.u(1.4, 2.4), 0.5, 0.004)], 0.05, 0.0004)
            mix.add(x, t + bounce, weight * level, pan=pan, send=0.22)
            click(mix, t + bounce, f * 0.8, f * 2.2, 0.0012, weight * level * 0.5, pan=pan)


def dust(mix, at, seconds, amp):
    n = secs(seconds)
    x = bp(noise(mix, seconds), 1800, 6500, 1) * env(n, 0.06, seconds / 4)
    mix.add(x, at, amp, send=0.3)


def fluid(program, notes, seconds, bank=0):
    """Play (start, length, midi, velocity) on a soundfont instrument."""
    mid = mido.MidiFile(ticks_per_beat=480)
    track = mido.MidiTrack()
    mid.tracks.append(track)
    events = []
    for start, length, midi, vel in notes:
        events.append((int(start * 960), 1, mido.Message("note_on", note=midi, velocity=vel)))
        events.append((int((start + length) * 960), 0, mido.Message("note_off", note=midi)))
    events.append((int(seconds * 960), 2, mido.Message("control_change", control=11, value=127)))
    events.sort(key=lambda e: (e[0], e[1]))
    track.append(mido.Message("control_change", control=0, value=bank))
    track.append(mido.Message("program_change", program=program))
    now = 0
    for tick, _, msg in events:
        track.append(msg.copy(time=tick - now))
        now = tick
    path = os.path.join(WORK, "note")
    mid.save(path + ".mid")
    run(["fluidsynth", "-ni", "-q", "-R", "0", "-C", "0", "-g", "0.6", "-r", str(SR), "-F", path + ".wav",
         SOUNDFONT, path + ".mid"])
    _, data = wavfile.read(path + ".wav")
    x = data.astype(np.float64)[: secs(seconds)] / 32768.0
    k = min(len(x), secs(0.05))
    x[-k:] *= np.linspace(1, 0, k)[:, None]
    return x


def chord(mix, program, at, length, midis, amp, vel=80, stagger=0.0, send=0.4, tail=1.2):
    notes = [(i * stagger, length - i * stagger, m, vel) for i, m in enumerate(midis)]
    mix.add(fluid(program, notes, length + tail), at, amp, send=send)


CHOIR, HORNS, BRASS, HARP, STRINGS, TUBULAR, TIMPANI, GLOCK, CELESTA = 52, 60, 61, 46, 48, 14, 47, 9, 8


def boom(mix, at, amp, f=44):
    thump(mix, at, f * 3.2, f, 0.28, amp, send=0.2)
    x = lp(noise(mix, 0.9), 240) * env(secs(0.9), 0.004, 0.16)
    mix.add(x, at, amp * 1.2, send=0.25)


def reverse_swell(mix, at, seconds, amp):
    n = secs(seconds)
    x = bp(noise(mix, seconds), 2500, 8000, 1) * (np.arange(n) / n) ** 2.6
    x[-secs(0.004):] *= np.linspace(1, 0, secs(0.004))
    mix.add(x, at, amp, send=0.4)


# Pentatonic C, so every take agrees with the soundtrack.
PENTA = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84, 86, 88, 91, 93, 96]


def pick(mix, options):
    return options[int(mix.rng.integers(len(options)))]


# ---------- Geode breaks ----------


def split_stone(mix, i):
    f0 = [150, 135, 168, 126, 158, 142][i]
    fracture(mix, 0.0, 0.85, bright=[1.0, 0.85, 1.15, 0.9, 1.05, 0.95][i], grains=34 + 5 * i % 23 + 8)
    thump(mix, 0.002, f0 * 1.6, f0 * 0.4, 0.075, 0.95)
    x = lp(noise(mix, 0.3), 520) * env(secs(0.3), 0.002, 0.045)
    mix.add(x, 0.0, 0.7, send=0.1)
    pebbles(mix, 0.07, 14 + (i * 5) % 11, mix.u(0.45, 0.75), 0.26)
    dust(mix, 0.04, 0.6, 0.035)
    return mix.render(0.7, 0.9)


def split_big(mix, i):
    fracture(mix, 0.0, 0.95, bright=0.85, grains=70)
    fracture(mix, mix.u(0.07, 0.12), 0.55, bright=0.7, grains=30)
    boom(mix, 0.0, 0.75, [42, 46, 39][i])
    thump(mix, 0.004, 190, 52, 0.16, 1.0)
    pebbles(mix, 0.1, 42, 1.2, 0.3)
    for k in range(3):
        thump(mix, mix.u(0.2, 0.75), 200, 75, 0.035, 0.22 - 0.05 * k)
    dust(mix, 0.08, 1.4, 0.06)
    chord(mix, TIMPANI, 0.01, 0.9, [36 + 2 * i], 0.6, vel=105, send=0.3)
    return mix.render(1.4, 1.1)


def split_tail(mix, i):
    pebbles(mix, 0.0, 9 + 2 * i, 0.45 + 0.07 * i, 0.5)
    dust(mix, 0.0, 0.45, 0.04)
    return mix.render(0.6, 0.9)


def bloom_common(mix, i):
    figures = [[84, 91], [88, 93], [86, 91], [91, 96], [84, 88, 91]]
    for k, m in enumerate(figures[i]):
        crystal(mix, k * mix.u(0.045, 0.07), m, 0.5 - 0.06 * k, ring=0.26, pan=(-1) ** k * 0.3)
    tinkles(mix, 0.02, 0.4, 7 + i, 0.14)
    click(mix, 0.0, 2500, 9000, 0.004, 0.22)
    return mix.render(0.8, 0.8)


def bloom_rare(mix, i):
    figures = [[76, 81, 84, 88], [79, 84, 86, 91], [81, 84, 88, 93], [76, 79, 84, 91]]
    step = [0.062, 0.07, 0.055, 0.075][i]
    for k, m in enumerate(figures[i]):
        crystal(mix, k * step, m, 0.46, ring=0.5, pan=-0.5 + k / 3)
    crystal(mix, 0.0, figures[i][0] - 12, 0.3, ring=0.65, soft=0.02)
    tinkles(mix, 0.12, 0.8, 16, 0.15)
    click(mix, 0.0, 2500, 10000, 0.006, 0.25)
    chord(mix, HARP, 0.0, 0.9, [figures[i][0] - 24, figures[i][1] - 12], 0.5, vel=62, stagger=0.05)
    return mix.render(1.3, 1.0)


def bloom_epic(mix, i):
    voicing = [[60, 64, 69, 72], [57, 64, 67, 72], [62, 65, 69, 76]][i]
    arps = [[72, 76, 81, 84, 88, 93], [76, 79, 84, 88, 91, 96], [74, 81, 84, 89, 93, 96]][i]
    reverse_swell(mix, 0.0, 0.2, 0.12)
    start = 0.2
    thump(mix, start, 180, 60, 0.11, 0.55)
    chord(mix, CHOIR, start, 1.5, voicing, 1.1, vel=76, send=0.5)
    chord(mix, HARP, start, 1.2, [m - 12 for m in arps], 0.6, vel=70, stagger=0.045)
    for k, m in enumerate(arps):
        crystal(mix, start + k * 0.062, m, 0.38, ring=0.6 if k < 5 else 1.0, pan=-0.6 + k * 0.24)
    crystal(mix, start, arps[0] - 12, 0.32, ring=1.0)
    chord(mix, GLOCK, start + 0.42, 0.8, [arps[-1]], 0.35, vel=70)
    tinkles(mix, start + 0.2, 1.5, 34, 0.15)
    return mix.render(2.0, 1.2)


def bloom_mythic(mix, i):
    low = [48, 45, 41][i]
    voicing = [[60, 64, 67, 72, 76], [57, 64, 69, 72, 76], [53, 60, 69, 72, 76]][i]
    melody = [[72, 79, 84, 88, 91, 96], [69, 76, 81, 84, 88, 93], [72, 77, 81, 84, 89, 96]][i]
    reverse_swell(mix, 0.0, 0.26, 0.16)
    start = 0.26
    boom(mix, start, 0.6, 41)
    chord(mix, TIMPANI, start, 1.0, [low - 12], 0.7, vel=110)
    chord(mix, HORNS, start + 0.02, 1.9, voicing[:4], 0.9, vel=96, stagger=0.02)
    chord(mix, CHOIR, start, 2.6, voicing, 1.1, vel=92, send=0.55)
    chord(mix, STRINGS, start + 0.1, 2.3, [low, low + 12, voicing[-1] + 12], 0.6, vel=72)
    chord(mix, TUBULAR, start + 0.02, 1.8, [voicing[-2]], 0.4, vel=74)
    chord(mix, HARP, start, 1.6, [low + 12 + d for d in (0, 7, 12, 16, 19, 24, 28)], 0.7, vel=82, stagger=0.04)
    for k, m in enumerate(melody):
        crystal(mix, start + 0.12 + k * 0.085, m, 0.42, ring=0.7 if k < 5 else 1.6, pan=-0.7 + k * 0.28)
    for k, m in enumerate(melody[-3:]):
        crystal(mix, start + 0.95 + k * 0.11, m - 12 if k < 2 else m, 0.25, ring=1.1, pan=0.6 - k * 0.6)
    tinkles(mix, start + 0.25, 2.4, 60, 0.15)
    thump(mix, start, 190, 55, 0.18, 0.6)
    return mix.render(2.8, 1.3)


def coin(mix, at, amp, pan):
    f = mix.u(2100, 3400)
    x = modes(mix, f, [(1, 1, mix.u(0.03, 0.09)), (1.51, 0.7, 0.04), (2.32, 0.4, 0.025), (0.62, 0.3, 0.03)], 0.3, 0.0005)
    mix.add(x, at, amp, pan=pan, send=0.25)
    click(mix, at, 3000, 9000, 0.0012, amp * 0.4, pan=pan)


def bloom_gold(mix, i):
    for k in range(52 + 6 * i):
        t = 0.03 + 1.5 * (k / (52 + 6 * i)) ** 1.35 + mix.u(0, 0.035)
        coin(mix, t, mix.u(0.07, 0.17) * (1 - 0.5 * k / 60), mix.u(-0.8, 0.8))
    boom(mix, 0.0, 0.32, 55)
    top = [[72, 76, 79, 84, 88], [72, 77, 81, 84, 89], [74, 79, 83, 86, 91]][i]
    chord(mix, BRASS, 0.12, 1.2, [top[0] - 12, top[1] - 12, top[2] - 12], 0.75, vel=92, stagger=0.02)
    chord(mix, HORNS, 0.12, 1.4, [top[0] - 24, top[2] - 12], 0.6, vel=85)
    chord(mix, CHOIR, 0.2, 1.6, [top[0] - 12, top[2] - 12, top[3] - 12], 0.6, vel=70)
    for k, m in enumerate(top):
        crystal(mix, 0.3 + k * 0.085, m, 0.34, ring=0.6 if k < 4 else 1.2, pan=-0.5 + k * 0.25)
    tinkles(mix, 0.4, 1.4, 26, 0.12)
    return mix.render(1.8, 1.1)


# ---------- Hammer hits ----------


def hit_good(mix, i):
    fracture(mix, 0.0, 0.5, bright=[0.8, 0.95, 0.7, 0.88, 0.76][i], grains=12 + 2 * i)
    thump(mix, 0.0, [230, 205, 250, 215, 240][i], 78, 0.05, 1.0)
    head = modes(mix, [620, 560, 690, 590, 650][i], [(r, a, d * 0.03) for r, a, d in WOOD], 0.12, 0.0006)
    mix.add(head, 0.0, 0.3, send=0.1)
    crystal(mix, 0.012, [88, 86, 91, 88, 84][i], 0.11, ring=0.12)
    pebbles(mix, 0.05, 4 + i, 0.22, 0.16)
    return mix.render(0.6, 0.8)


def hit_perfect(mix, i):
    fracture(mix, 0.0, 0.7, bright=1.15, grains=20)
    thump(mix, 0.0, 260, 70, 0.075, 1.0)
    anvil = modes(mix, [1046, 1175, 988, 1318][i], [(r, a, d * 0.16) for r, a, d in METAL], 0.6, 0.0006, beat=3.0)
    mix.add(anvil, 0.0, 0.1, send=0.3)
    a, b = [(84, 91), (86, 93), (88, 91), (84, 96)][i]
    crystal(mix, 0.008, a, 0.42, ring=0.42, pan=-0.25)
    crystal(mix, 0.042, b, 0.3, ring=0.5, pan=0.25)
    tinkles(mix, 0.05, 0.45, 9, 0.11)
    pebbles(mix, 0.07, 6, 0.28, 0.14)
    return mix.render(1.0, 0.9)


# ---------- Treasure Vault ----------


def tick(mix, at, f, amp, pan=0.0):
    x = modes(mix, f, [(1, 1, 0.007), (2.57, 0.45, 0.004), (4.1, 0.2, 0.002)], 0.045, 0.0003)
    mix.add(x, at, amp, pan=pan, send=0.06)
    click(mix, at, 3000, 8000, 0.0009, amp * 0.5, pan=pan, send=0.04)


def clunk(mix, at, f, amp, ring=0.11):
    x = modes(mix, f, [(r, a, d * ring) for r, a, d in METAL], ring * 4, 0.0008, beat=2.0)
    mix.add(x, at, amp * 0.4, send=0.3)
    thump(mix, at, f * 0.9, f * 0.28, 0.05, amp)
    click(mix, at, 1200, 5000, 0.003, amp * 0.6)


def vault_key(mix, i):
    # The key slides in over its wards, turns in two catches, and the lock answers.
    for k in range(5):
        tick(mix, 0.01 + k * 0.026 + mix.u(0, 0.006), 1700 + 190 * k + 110 * i, 0.3 + 0.04 * k)
    tick(mix, 0.2, 1300 + 90 * i, 0.75)
    tick(mix, 0.31, 1150 + 90 * i, 0.9)
    clunk(mix, 0.41, 370 + 25 * i, 0.9, 0.13)
    crystal(mix, 0.47, [88, 91][i], 0.2, ring=0.35)
    crystal(mix, 0.53, [93, 96][i], 0.16, ring=0.45)
    return mix.render(0.9, 0.9)


def vault_door(mix, i):
    # Lock wheels spin and slow, three bolts draw back, the door swings, light spills out.
    at, gap = 0.0, 0.026
    for k in range(24):
        tick(mix, at, 1500 + (k % 3) * 230, 0.3 + 0.2 * (k % 4 == 0), pan=math.sin(k * 0.7) * 0.3)
        at += gap
        gap *= 1.045 if k > 10 else 0.985
    for k, (t, f) in enumerate(((1.02, 250), (1.18, 215), (1.34, 185))):
        clunk(mix, t, f, 0.7 + 0.12 * k, 0.14)
    n = secs(1.1)
    t = np.arange(n) / SR
    stick = 1 + 0.6 * np.sin(TAU * np.cumsum(23 + 14 * np.sin(TAU * 0.9 * t)) / SR)
    groan = np.zeros(n)
    for h in range(1, 9):
        groan += np.sin(TAU * np.cumsum((62 + 14 * t) * h) / SR + h) / h
    groan = bp(groan + 0.4 * noise(mix, 1.1), 90, 900) * stick * np.sin(math.pi * t / 1.1) ** 0.8
    mix.add(groan, 1.45, 0.16, send=0.35)
    dust(mix, 1.45, 1.1, 0.1)
    clunk(mix, 2.42, 120, 0.7, 0.2)
    boom(mix, 2.42, 0.25, 48)
    reverse_swell(mix, 1.7, 0.75, 0.14)
    chord(mix, CHOIR, 1.8, 1.3, [60, 67, 72, 76], 0.8, vel=62, send=0.55)
    for k, m in enumerate([84, 88, 91, 96]):
        crystal(mix, 2.36 + k * 0.07, m, 0.2, ring=0.7, pan=-0.5 + k / 3)
    tinkles(mix, 2.4, 0.9, 22, 0.11)
    return mix.render(2.2, 1.1)


def reel_tick(mix, i):
    tick(mix, 0.0, [2090, 1975, 2215, 2035, 2150][i], 0.9)
    thump(mix, 0.0, 420 + 14 * i, 180, 0.008, 0.45, send=0.02)
    return mix.render(0.25, 0.4)[: secs(0.08)]


def reel_stop(mix, i):
    tick(mix, 0.0, 1400, 0.8)
    clunk(mix, 0.012, 300 + 30 * i, 0.9, 0.1)
    crystal(mix, 0.03, [79, 81][i], 0.34, ring=0.45)
    crystal(mix, 0.075, [86, 88][i], 0.24, ring=0.5)
    return mix.render(0.9, 0.9)


def skin_common(mix, i):
    clunk(mix, 0.0, 420, 0.4, 0.05)
    for k, m in enumerate([[72, 79], [74, 81]][i]):
        chord(mix, HARP, k * 0.09, 0.5, [m], 0.7, vel=72, tail=0.5)
        crystal(mix, k * 0.09, m + 12, 0.28, ring=0.3)
    return mix.render(0.8, 0.8)


def skin_rare(mix, i):
    clunk(mix, 0.0, 300, 0.45, 0.08)
    notes = [[72, 76, 79, 84], [69, 74, 76, 81]][i]
    chord(mix, HARP, 0.0, 0.8, notes, 0.75, vel=78, stagger=0.07, tail=0.6)
    for k, m in enumerate(notes):
        crystal(mix, k * 0.07, m + 12, 0.34, ring=0.45 if k < 3 else 0.8, pan=-0.4 + k * 0.27)
    tinkles(mix, 0.2, 0.8, 14, 0.13)
    return mix.render(1.4, 1.0)


def skin_epic(mix, i):
    reverse_swell(mix, 0.0, 0.3, 0.16)
    top = [[72, 76, 81, 84, 88, 93], [74, 77, 81, 86, 89, 93]][i]
    start = 0.3
    thump(mix, start, 190, 60, 0.12, 0.7)
    chord(mix, CHOIR, start, 1.6, [top[0] - 12, top[1] - 12, top[2] - 12, top[3] - 12], 1.1, vel=82, send=0.5)
    chord(mix, BRASS, start, 0.9, [top[0] - 12, top[2] - 12], 0.5, vel=84)
    chord(mix, HARP, 0.05, 1.3, [m - 12 for m in top], 0.7, vel=78, stagger=0.045)
    for k, m in enumerate(top):
        crystal(mix, start + k * 0.072, m, 0.38, ring=0.55 if k < 5 else 1.1, pan=-0.6 + k * 0.24)
    tinkles(mix, start + 0.25, 1.4, 30, 0.14)
    return mix.render(2.0, 1.2)


def fanfare_brass(mix, at, steps, amp):
    """Short pickup notes into a held chord: steps are (offset, length, notes)."""
    for offset, length, midis in steps:
        chord(mix, BRASS, at + offset, length, midis, amp, vel=104, tail=0.5)
        chord(mix, HORNS, at + offset, length, [m - 12 for m in midis], amp * 0.8, vel=96, tail=0.5)


def skin_legendary(mix, i):
    # A roll and a rising wind, then the hit: brass, choir, coins.
    chord(mix, TIMPANI, 0.0, 0.06, [43], 0.3, vel=50, tail=0.2)
    for k in range(9):
        chord(mix, TIMPANI, k * 0.052, 0.06, [43], 0.3 + k * 0.035, vel=55 + k * 6, tail=0.15)
    reverse_swell(mix, 0.0, 0.5, 0.2)
    start = 0.5
    boom(mix, start, 0.6, 43)
    thump(mix, start, 200, 58, 0.16, 0.8)
    key = [0, 2][i]
    chords = [[(0.0, 0.16, [67, 72]), (0.18, 0.16, [67, 72]), (0.36, 1.7, [72, 76, 79])],
              [(0.0, 0.2, [65, 69]), (0.22, 0.2, [67, 71]), (0.44, 1.7, [72, 76, 79])]][i]
    fanfare_brass(mix, start, chords, 0.75)
    chord(mix, CHOIR, start + 0.36, 2.0, [60, 64, 67, 72, 76], 1.1, vel=96, send=0.55)
    chord(mix, TUBULAR, start + 0.36, 1.6, [72 + key], 0.35, vel=78)
    chord(mix, HARP, start + 0.3, 1.3, [60, 64, 67, 72, 76, 79, 84, 88], 0.6, vel=84, stagger=0.036)
    for k, m in enumerate([84, 88, 91, 96]):
        crystal(mix, start + 0.6 + k * 0.1, m, 0.3, ring=0.9, pan=-0.6 + k * 0.4)
    for k in range(34):
        coin(mix, start + 0.4 + 1.5 * (k / 34) ** 1.3, mix.u(0.05, 0.11), mix.u(-0.8, 0.8))
    tinkles(mix, start + 0.5, 2.0, 44, 0.12)
    return mix.render(2.6, 1.25)


def skin_celestial(mix, i):
    # The rarest thing in the game: a hit of its own at once, a second bigger one, then a sky of bells.
    boom(mix, 0.0, 0.55, 40)
    crystal(mix, 0.0, 96, 0.45, ring=1.6)
    crystal(mix, 0.0, 84, 0.45, ring=1.9)
    chord(mix, TUBULAR, 0.0, 1.6, [60], 0.45, vel=92)
    chord(mix, CHOIR, 0.05, 1.5, [60, 67, 74], 0.7, vel=66, send=0.6)
    chord(mix, STRINGS, 0.05, 1.5, [48, 55, 62], 0.5, vel=60)
    climb = [60, 64, 67, 69, 72, 74, 76, 79, 81, 84, 86, 88, 91, 93, 96]
    at, gap = 0.28, 0.105
    for k, m in enumerate(climb):
        chord(mix, HARP, at, 0.5, [m], 0.5 + k * 0.02, vel=66 + k * 3, tail=0.6)
        crystal(mix, at, m + 12, 0.14 + k * 0.012, ring=0.35, pan=math.sin(k) * 0.7)
        at += gap
        gap *= 0.96
    reverse_swell(mix, 0.55, 0.95, 0.26)
    for k in range(12):
        chord(mix, TIMPANI, 0.86 + k * 0.053, 0.06, [36], 0.2 + k * 0.035, vel=45 + k * 6, tail=0.15)
    hit = 1.52
    boom(mix, hit, 0.85, 37)
    thump(mix, hit, 220, 52, 0.22, 1.0)
    fanfare_brass(mix, hit, [(0.0, 0.5, [67, 72, 76]), (0.55, 0.3, [69, 74, 77]), (0.9, 2.6, [72, 76, 79, 84])], 0.8)
    chord(mix, CHOIR, hit, 4.0, [48, 60, 64, 67, 72, 76, 79], 1.35, vel=104, send=0.6)
    chord(mix, STRINGS, hit + 0.1, 3.8, [36, 48, 76, 84, 88], 0.75, vel=86)
    chord(mix, TUBULAR, hit, 2.8, [72, 79], 0.45, vel=96)
    chord(mix, TIMPANI, hit, 1.4, [36], 0.9, vel=120)
    theme = [(0.1, 84), (0.34, 88), (0.58, 91), (0.9, 96), (1.35, 93), (1.6, 96), (1.95, 100), (2.45, 103)]
    for k, (t, m) in enumerate(theme):
        crystal(mix, hit + t, m, 0.36, ring=1.0 if k < 7 else 2.0, pan=(-1) ** k * 0.55)
        chord(mix, GLOCK, hit + t, 0.6, [m - 12], 0.22, vel=80)
    for k in range(60):
        coin(mix, hit + 0.1 + 2.4 * (k / 60) ** 1.4, mix.u(0.03, 0.09), mix.u(-0.9, 0.9))
    tinkles(mix, hit, 4.2, 150, 0.12, notes=(96, 100, 103, 108, 112))
    return mix.render(3.6, 1.35)


# ---------- Deep Dig ----------


def mine_hit(mix, i):
    pick_f = [2350, 2620, 2180, 2880, 2470, 2040][i]
    x = modes(mix, pick_f, [(1, 1, 0.035), (1.47, 0.6, 0.025), (2.53, 0.3, 0.012)], 0.2, 0.0003, beat=7)
    mix.add(x, 0.0, 0.14, send=0.35)
    click(mix, 0.0, 1500, 7000, 0.0022, 0.6)
    thump(mix, 0.0, [240, 205, 260, 190, 225, 215][i], 82, 0.04, 0.85)
    fracture(mix, 0.002, 0.25, bright=0.75, grains=7 + i)
    pebbles(mix, 0.04, 3 + i % 3, 0.18, 0.17)
    return mix.render(1.1, 0.9)


def mine_break(mix, i):
    fracture(mix, 0.0, 0.6, bright=[0.7, 0.62, 0.82, 0.66, 0.75][i], grains=26 + 3 * i)
    thump(mix, 0.0, 170, 52, 0.08, 0.85)
    x = lp(noise(mix, 0.4), 700) * env(secs(0.4), 0.006, 0.075)
    mix.add(x, 0.0, 0.55, send=0.15)
    pebbles(mix, 0.05, 13 + 2 * i, 0.45, 0.3)
    dust(mix, 0.03, 0.55, 0.06)
    return mix.render(1.1, 0.9)


def mine_find(mix, i):
    a, b, c = [(81, 84, 88), (79, 84, 91), (84, 88, 93), (81, 86, 89)][i]
    click(mix, 0.0, 2500, 9000, 0.003, 0.3)
    thump(mix, 0.0, 520, 260, 0.025, 0.35)
    for k, m in enumerate((a, b, c)):
        crystal(mix, 0.01 + k * 0.058, m, 0.42, ring=0.28 if k < 2 else 0.5, pan=-0.35 + k * 0.35)
    tinkles(mix, 0.1, 0.4, 8, 0.13)
    return mix.render(1.0, 0.9)


def mine_stairs(mix, i):
    # Stone steps going down into the dark, then a warm chord that says "onward".
    for k in range(5):
        t = k * 0.13
        thump(mix, t, 200 - 22 * k, 66 - 5 * k, 0.05, 0.6 - 0.04 * k)
        fracture(mix, t + 0.002, 0.14, bright=0.6 - 0.05 * k, grains=6)
    chord(mix, HARP, 0.05, 1.1, [[76, 72, 69, 67, 64], [79, 76, 72, 69, 67]][i], 0.6, vel=72, stagger=0.13)
    chord(mix, CHOIR, 0.65, 0.9, [[57, 60, 64, 69], [55, 60, 64, 67]][i], 0.8, vel=70, send=0.55)
    crystal(mix, 0.72, [88, 91][i], 0.3, ring=0.8)
    tinkles(mix, 0.75, 0.7, 12, 0.1)
    return mix.render(2.2, 1.3)


def mine_boss(mix, i):
    # Something big wakes: two deep drum blows, low horns leaning on a half step, falling grit.
    for t, level in ((0.0, 0.9), (0.42, 1.0)):
        boom(mix, t, 0.6 * level, 36)
        chord(mix, TIMPANI, t, 0.5, [38 - 2 * i], 0.8 * level, vel=116, send=0.4)
    low = [[38, 45, 50], [36, 43, 48]][i]
    chord(mix, HORNS, 0.42, 0.55, low, 0.9, vel=100)
    chord(mix, BRASS, 0.98, 1.0, [m + 1 for m in low], 0.75, vel=102)
    chord(mix, STRINGS, 0.0, 1.9, [low[0], low[0] + 13], 0.45, vel=70)
    x = lp(noise(mix, 1.8), 190) * env(secs(1.8), 0.25, 0.5) * (1 + 0.6 * np.sin(TAU * 19 * np.arange(secs(1.8)) / SR))
    mix.add(x, 0.0, 0.55, send=0.3)
    pebbles(mix, 0.45, 20, 1.2, 0.14)
    return mix.render(2.4, 1.2)


# ---------- The list ----------

# cue -> (maker, takes, seconds, loudness at the speaker in LUFS, stereo, load group)
CUES = {
    "splitStone": (split_stone, 6, 1.5, -20.0, False, "core"),
    "splitBig": (split_big, 3, 2.6, -13.0, False, "core"),
    "splitTail": (split_tail, 5, 1.3, -31.0, False, "core"),
    "splitCommon": (bloom_common, 5, 1.4, -25.0, False, "core"),
    "splitRare": (bloom_rare, 4, 2.2, -20.0, True, "core"),
    "splitEpic": (bloom_epic, 3, 3.6, -15.5, True, "core"),
    "splitMythic": (bloom_mythic, 3, 4.8, -12.0, True, "core"),
    "splitGold": (bloom_gold, 3, 3.6, -12.5, True, "core"),
    "good": (hit_good, 5, 0.9, -21.0, False, "core"),
    "perfect": (hit_perfect, 4, 1.6, -16.5, False, "core"),
    "vaultKey": (vault_key, 2, 1.4, -19.0, False, "vault"),
    "vaultDoor": (vault_door, 1, 4.2, -15.0, True, "vault"),
    "reelTick": (reel_tick, 5, 0.3, -31.0, False, "vault"),
    "reelStop": (reel_stop, 2, 1.3, -18.0, False, "vault"),
    "skinCommon": (skin_common, 2, 1.4, -21.0, False, "vault"),
    "skinRare": (skin_rare, 2, 2.2, -18.0, True, "vault"),
    "skinEpic": (skin_epic, 2, 3.4, -15.0, True, "vault"),
    "skinLegendary": (skin_legendary, 2, 4.8, -12.5, True, "vault"),
    "skinCelestial": (skin_celestial, 1, 8.0, -10.5, True, "vault"),
    "mineHit": (mine_hit, 6, 0.8, -22.0, False, "mine"),
    "mineBreak": (mine_break, 5, 1.2, -20.0, False, "mine"),
    "mineFind": (mine_find, 4, 1.5, -20.0, False, "mine"),
    "mineStairs": (mine_stairs, 2, 2.8, -17.0, False, "mine"),
    "mineBoss": (mine_boss, 2, 3.2, -13.0, False, "mine"),
}


def momentary(x):
    """Loudest 400 ms, K-weighted (as cues.ts measures the synthesised cues)."""
    f0, g, q = 1681.974450955533, 3.999843853973347, 0.7071752369554196
    k = math.tan(math.pi * f0 / SR)
    vh = 10 ** (g / 20)
    vb = vh ** 0.4996667741545416
    a0 = 1 + k / q + k * k
    y = signal.lfilter([(vh + vb * k / q + k * k) / a0, 2 * (k * k - vh) / a0, (vh - vb * k / q + k * k) / a0],
                       [1, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0], x, axis=0)
    f0, q = 38.13547087602444, 0.5003270373238773
    k = math.tan(math.pi * f0 / SR)
    a0 = 1 + k / q + k * k
    y = signal.lfilter([1, -2, 1], [1, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0], y, axis=0)
    win, hop = int(0.4 * SR), int(0.05 * SR)
    best = 0.0
    at = 0
    while at == 0 or at + win <= len(y):
        # Shorter sounds are weighed as if followed by silence.
        best = max(best, float((y[at: at + win] ** 2).sum(axis=0).mean()) / win)
        at += hop
    return -0.691 + 10 * math.log10(best + 1e-12)


def master(x, target, stereo):
    if not stereo:
        x = x.mean(axis=1, keepdims=True)
    x = hp(x, 38)
    x = lp(x, 11000)
    for _ in range(2):  # the limiter takes a little back, so aim twice
        x = x * 10 ** ((target - CHAIN_DB - momentary(x)) / 20)
        x = limit(x, 0.84)
    # Cut the silent tail and close the end softly.
    loud = np.nonzero(np.abs(x).max(axis=1) > 10 ** (-52 / 20))[0]
    end = min(len(x), (loud[-1] if len(loud) else len(x)) + secs(0.02))
    x = x[:end].copy()
    fade = min(end, secs(min(0.12, end / SR / 3)))
    x[-fade:] *= np.linspace(1, 0, fade)[:, None] ** 1.5
    x[: secs(0.0004)] *= np.linspace(0, 1, secs(0.0004))[:, None]
    return x


def encode(x, path, stereo):
    low = signal.resample_poly(x, OUT_SR // 100, SR // 100, axis=0)
    wav = os.path.join(WORK, "take.wav")
    wavfile.write(wav, OUT_SR, low.astype(np.float32))
    run(["ffmpeg", "-y", "-i", wav, "-c:a", "libmp3lame", "-b:a", "112k" if stereo else "72k",
         "-compression_level", "0", "-map_metadata", "-1", "-id3v2_version", "0", path])


def verify(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-ar", str(SR), "-"],
                         check=True, capture_output=True).stdout
    probe = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=channels", "-of", "csv=p=0", path],
                           check=True, capture_output=True, text=True).stdout
    x = np.frombuffer(raw, np.float32).astype(np.float64).reshape(-1, int(probe.strip()))
    return momentary(x) + CHAIN_DB, 20 * math.log10(np.abs(x).max() + 1e-12), len(x) / SR, os.path.getsize(path)


def write_manifest():
    lines = ["// Generated by music/takes.py. Do not edit by hand.", "",
             "/** Recorded takes of a cue: audio/takes/<cue>_<n>.mp3. `group` says when they are fetched. */",
             "export const TAKES = {"]
    lines += [f"  {name}: {{ count: {spec[1]}, group: '{spec[5]}' }}," for name, spec in CUES.items()]
    lines += ["} as const;", ""]
    with open(os.path.join(ROOT, "src", "assets", "sfx", "takes.ts"), "w") as f:
        f.write("\n".join(lines))


def main():
    global WORK
    ap = argparse.ArgumentParser()
    ap.add_argument("--work", required=True)
    ap.add_argument("--only", default="")
    args = ap.parse_args()
    WORK = args.work
    os.makedirs(WORK, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    only = set(args.only.split(",")) if args.only else None
    total = 0
    for number, (name, (make, count, seconds, target, stereo, _)) in enumerate(CUES.items()):
        if only and name not in only:
            continue
        for i in range(count):
            mix = Mix(seconds, 1000 + number * 100 + i)
            path = os.path.join(OUT, f"{name}_{i}.mp3")
            encode(master(make(mix, i), target, stereo), path, stereo)
            loud, peak, length, size = verify(path)
            total += size
            print(f"{name}_{i:<3d} {length:5.2f}s {size / 1000:6.1f} kB {loud:6.1f} LUFS (aim {target}) peak {peak:5.1f} dBFS")
    write_manifest()
    print(f"total {total / 1000:.0f} kB")


if __name__ == "__main__":
    main()
