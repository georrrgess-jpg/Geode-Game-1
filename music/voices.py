"""Hand-built instruments for the soundtrack, where the General MIDI soundfont sounds thin or cheap.

Each voice is `fn(freq, velocity 0..1, seconds held, rng) -> mono float array` at SR, its release
included. Everything is plain additive / FM / filtered-noise synthesis (numpy and scipy only).
"""
import math

import numpy as np
from scipy import signal

SR = 44100
TAU = 2 * math.pi


def _t(seconds):
    return np.arange(int(seconds * SR)) / SR


def _release(x, held, release):
    """Damp the note once the key is let go."""
    at = int(held * SR)
    if at < len(x):
        x[at:] *= np.exp(-np.arange(len(x) - at) / (release * SR))
    n = min(len(x), int(0.008 * SR))
    x[-n:] *= np.linspace(1, 0, n)
    return x


def _band(noise, lo, hi, order=2):
    return signal.sosfilt(signal.butter(order, [lo, hi], "bandpass", fs=SR, output="sos"), noise)


def _low(x, hz, order=2):
    return signal.sosfilt(signal.butter(order, hz, "lowpass", fs=SR, output="sos"), x)


def _high(x, hz, order=2):
    return signal.sosfilt(signal.butter(order, hz, "highpass", fs=SR, output="sos"), x)


def rhodes(f, vel, held, rng):
    """Tine electric piano: soft FM body that barks a little when struck harder."""
    ring = 2.6 * (262 / f) ** 0.35
    t = _t(min(held + 0.6, ring * 2))
    index = (0.35 + 1.7 * vel ** 2) * np.exp(-t / 0.35) + 0.22
    body = np.sin(TAU * f * t + index * np.sin(TAU * f * t))
    twin = np.sin(TAU * f * 1.0028 * t + 0.4 * np.exp(-t / 0.5) * np.sin(TAU * f * 1.0028 * t))
    x = (body + 0.55 * twin) * np.exp(-t / ring)
    if f * 7.1 < SR * 0.4:
        x += 0.10 * vel * np.sin(TAU * f * 7.1 * t) * np.exp(-t / 0.06)
    x *= np.minimum(1, t / 0.004)
    return _release(x, held, 0.16) * (0.35 + 0.65 * vel)


def pad(f, vel, held, rng):
    """A slow, woolly string pad: detuned partial stacks whose top opens and closes."""
    t = _t(held + 1.6)
    x = np.zeros(len(t))
    for cents, amp in ((-9, 0.7), (-3, 1.0), (4, 1.0), (10, 0.7)):
        g = f * 2 ** (cents / 1200)
        drift = 0.0012 * np.sin(TAU * (0.17 + rng.random() * 0.2) * t + rng.random() * TAU)
        phase = TAU * np.cumsum(g * (1 + drift)) / SR + rng.random() * TAU
        for h in range(1, 13):
            if g * h > 3600:
                break
            x += amp * np.sin(h * phase) / h ** 1.7
    swell = np.minimum(1, t / min(1.1, held * 0.5 + 0.2))
    swell = swell * swell * (3 - 2 * swell)
    return _release(x * swell / 3.4, held, 0.5) * vel


def kalimba(f, vel, held, rng):
    """Thumb piano: a pure tongue, its high clank and the wooden box under the thumb."""
    ring = 1.3 * (330 / f) ** 0.4
    t = _t(ring * 2.6)
    x = np.sin(TAU * f * t) * np.exp(-t / ring)
    x += 0.16 * np.sin(TAU * f * 2.01 * t) * np.exp(-t / (ring * 0.35))
    if f * 5.95 < SR * 0.4:
        x += (0.10 + 0.14 * vel) * np.sin(TAU * f * 5.95 * t) * np.exp(-t / 0.035)
    x += 0.12 * np.sin(TAU * 190 * t) * np.exp(-t / 0.02)
    x[: int(0.012 * SR)] += 0.08 * _band(rng.standard_normal(int(0.012 * SR)), 1500, 5000) * np.linspace(1, 0, int(0.012 * SR))
    x *= np.minimum(1, t / 0.0025)
    return _release(x, max(held, ring * 0.9), 0.3) * vel


def glass(f, vel, held, rng):
    """A struck crystal bowl: slow, slightly beating partials."""
    ring = 1.6 * (523 / f) ** 0.3
    t = _t(ring * 2.8)
    x = np.zeros(len(t))
    for ratio, amp, decay in ((1, 1, 1.0), (1.0035, 0.5, 1.0), (2.76, 0.16, 0.35), (5.4, 0.05, 0.14)):
        if f * ratio < SR * 0.4:
            x += amp * np.sin(TAU * f * ratio * t + rng.random() * TAU) * np.exp(-t / (ring * decay))
    x *= np.minimum(1, t / 0.006)
    return _release(x / 1.5, ring * 2.4, 0.3) * vel


def upright(f, vel, held, rng):
    """A round, finger-plucked double bass that still reads on a phone speaker."""
    t = _t(held + 0.3)
    x = np.zeros(len(t))
    for h, amp, decay in ((1, 1.0, 1.4), (2, 0.55, 0.7), (3, 0.26, 0.35), (4, 0.12, 0.2), (5, 0.06, 0.12)):
        x += amp * np.sin(TAU * f * h * t) * np.exp(-t / decay)
    x *= np.minimum(1, t / 0.012)
    n = min(len(t), int(0.03 * SR))
    x[:n] += 0.25 * _low(rng.standard_normal(n), 900) * np.exp(-np.arange(n) / (0.006 * SR))
    return _release(x, held, 0.07) * vel


# ---------- Percussion ----------


def kick(f, vel, held, rng):
    t = _t(0.4)
    pitch = 46 + 70 * np.exp(-t / 0.028)
    x = np.sin(TAU * np.cumsum(pitch) / SR) * np.exp(-t / 0.11) * np.minimum(1, t / 0.004)
    x += 0.05 * _low(rng.standard_normal(len(t)), 1400) * np.exp(-t / 0.008)
    return x * vel


def brush(f, vel, held, rng):
    """A wire brush swept across the snare head."""
    t = _t(0.42)
    env = np.minimum(1, t / 0.045) * np.exp(-np.maximum(0, t - 0.045) / 0.09)
    grain = 1 + 0.5 * _low(rng.standard_normal(len(t)), 45) * 8
    x = _band(rng.standard_normal(len(t)), 1100, 6800, 1) * env * np.clip(grain, 0.2, 2)
    x += 0.18 * np.sin(TAU * 186 * t) * np.exp(-t / 0.04)
    return x * vel * 0.7


def shaker(f, vel, held, rng):
    t = _t(0.14)
    env = np.minimum(1, t / 0.022) * np.exp(-np.maximum(0, t - 0.022) / 0.028)
    return _band(rng.standard_normal(len(t)), 4200, 9500) * env * vel


def rim(f, vel, held, rng):
    t = _t(0.18)
    x = 0.8 * np.sin(TAU * 430 * t) * np.exp(-t / 0.022) + 0.4 * np.sin(TAU * 1720 * t) * np.exp(-t / 0.01)
    x += 0.5 * _band(rng.standard_normal(len(t)), 1400, 3600) * np.exp(-t / 0.008)
    return x * np.minimum(1, t / 0.001) * vel


def wood(f, vel, held, rng):
    """Wood block: the workshop's own tick."""
    g = f if f > 300 else 820
    t = _t(0.2)
    x = np.sin(TAU * g * t) * np.exp(-t / 0.028) + 0.35 * np.sin(TAU * g * 2.6 * t) * np.exp(-t / 0.012)
    return x * np.minimum(1, t / 0.0015) * vel


def clap(f, vel, held, rng):
    t = _t(0.32)
    noise = _band(rng.standard_normal(len(t)), 900, 3400)
    env = np.zeros(len(t))
    for at in (0.0, 0.011, 0.024):
        k = t >= at
        env[k] += np.exp(-(t[k] - at) / 0.007)
    k = t >= 0.028
    env[k] += 0.8 * np.exp(-(t[k] - 0.028) / 0.06)
    return noise * env * vel * 0.7


def frame(f, vel, held, rng):
    """Frame drum, struck with the palm: the heartbeat of the mine."""
    g = f if 50 < f < 200 else 92
    t = _t(0.7)
    pitch = g * (1 + 0.5 * np.exp(-t / 0.02))
    phase = TAU * np.cumsum(pitch) / SR
    x = np.sin(phase) * np.exp(-t / 0.2) + 0.35 * np.sin(1.59 * phase) * np.exp(-t / 0.09)
    x += 0.2 * np.sin(2.14 * phase) * np.exp(-t / 0.05)
    x += 0.3 * _band(rng.standard_normal(len(t)), 200, 1800) * np.exp(-t / 0.015)
    return x * np.minimum(1, t / 0.002) * vel


def swell(f, vel, held, rng):
    """A soft cymbal swell into a new section."""
    t = _t(max(1.2, held))
    peak = held * 0.75
    env = np.where(t < peak, (t / peak) ** 2.4, np.exp(-(t - peak) / 0.3))
    x = _band(rng.standard_normal(len(t)), 3500, 9000) * env
    return _release(x, len(t) / SR - 0.05, 0.02) * vel * 0.6


def drip(f, vel, held, rng):
    """A single water drop in a cave."""
    t = _t(0.25)
    pitch = f * (0.75 + 0.55 * (1 - np.exp(-t / 0.018)))
    x = np.sin(TAU * np.cumsum(pitch) / SR) * np.exp(-t / 0.045)
    return x * np.minimum(1, t / 0.004) * vel


VOICES = {
    "rhodes": rhodes, "pad": pad, "kalimba": kalimba, "glass": glass, "upright": upright, "kick": kick,
    "brush": brush, "shaker": shaker, "rim": rim, "wood": wood, "clap": clap, "frame": frame,
    "swell": swell, "drip": drip,
}


def midi_hz(m):
    return 440 * 2 ** ((m - 69) / 12)
