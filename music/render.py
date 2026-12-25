"""Render, mix, master and encode the soundtrack.

    python music/render.py --work DIR [--only title,bench]

Needs fluidsynth, the FluidR3 GM soundfont (MIT), ffmpeg and `pip install mido numpy scipy`.
Each part is rendered dry as its own stem (acoustic instruments by FluidSynth, electric piano,
pads, thumb piano and drums by voices.py), balanced by measured level, placed and sent to a
synthesised hall. The tail is folded back into the start and the master chain runs over a
repeated copy, so every file loops without a seam. Writes src/assets/music/*.mp3 and tracks.ts.
"""
import argparse
import math
import os
import subprocess
import sys

import mido
import numpy as np
from scipy import signal
from scipy.io import wavfile
from scipy.ndimage import minimum_filter1d, uniform_filter1d

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from compose import TRACKS  # noqa: E402
from voices import VOICES, midi_hz  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "src", "assets", "music")
SOUNDFONT = os.environ.get("SOUNDFONT", "/usr/share/sounds/sf2/FluidR3_GM.sf2")
SR = 44100
OUT_SR = 32000
ROLL = 0.5  # seconds of the loop repeated before and after it, so decoder padding never matters
BITRATE = "88k"
LOUDNESS = {"title": -18.0, "bench": -18.5, "grotto": -19.0, "dig": -19.0, "fever": -17.5, "rest": -22.0, "titan": -17.5}
CEILING = 10 ** (-3.5 / 20)
TPB = 480


def run(args):
    subprocess.run(args, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


# ---------- Stems ----------


def stem(track, part, work):
    mid = mido.MidiFile(ticks_per_beat=TPB)
    seq = mido.MidiTrack()
    mid.tracks.append(seq)
    ch = 9 if part.drums else 0
    events = [(0, 0, mido.Message("control_change", channel=ch, control=0, value=0 if part.drums else part.bank)),
              (0, 1, mido.Message("program_change", channel=ch, program=part.program)),
              (0, 1, mido.Message("control_change", channel=ch, control=7, value=100))]
    for beat, control, value in part.ccs:
        events.append((int(beat * TPB), 2, mido.Message("control_change", channel=ch, control=control, value=value)))
    # A repeated pitch is released just before it is struck again.
    by_pitch = {}
    for start, beats, midi, vel in part.notes:
        by_pitch.setdefault(midi, []).append((int(start * TPB), int((start + beats) * TPB), vel))
    for midi, notes in by_pitch.items():
        notes.sort()
        for i, (on, off, vel) in enumerate(notes):
            if i + 1 < len(notes):
                off = min(off, notes[i + 1][0] - 2)
            if off <= on:
                continue
            events.append((on, 4, mido.Message("note_on", channel=ch, note=midi, velocity=vel)))
            events.append((off, 3, mido.Message("note_off", channel=ch, note=midi)))
    end = int((track.beats + 7 * track.bpm / 60) * TPB)
    events.append((end - TPB, 5, mido.Message("control_change", channel=ch, control=64, value=0)))
    events.append((end, 5, mido.Message("control_change", channel=ch, control=11, value=127)))
    events.sort(key=lambda e: (e[0], e[1]))
    seq.append(mido.MetaMessage("set_tempo", tempo=mido.bpm2tempo(track.bpm), time=0))
    now = 0
    for tick, _, msg in events:
        seq.append(msg.copy(time=tick - now))
        now = tick
    path = os.path.join(work, f"{track.name}_{part.name}")
    mid.save(path + ".mid")
    run(["fluidsynth", "-ni", "-q", "-R", "0", "-C", "0", "-g", "0.5", "-r", str(SR), "-F", path + ".wav",
         SOUNDFONT, path + ".mid"])
    rate, data = wavfile.read(path + ".wav")
    assert rate == SR
    os.remove(path + ".wav")
    return data.astype(np.float64) / 32768.0


def voiced(track, part, total):
    """A part played by one of the hand-built voices."""
    out = np.zeros(total)
    rng = np.random.default_rng(len(part.name) * 977 + track.n_bars)
    fn = VOICES[part.voice]
    for start, beats, midi, vel in part.notes:
        at = int(start * 60 / track.bpm * SR)
        x = fn(midi_hz(midi), vel / 127, beats * 60 / track.bpm, rng)
        n = min(len(x), total - at)
        if n > 0:
            out[at: at + n] += x[:n]
    return np.stack([out, out], axis=1)


def chorus(x, amount):
    """Two slowly wandering delay taps, one per side: width and a little warmth."""
    n = len(x)
    t = np.arange(n) / SR
    out = x.copy()
    for c, (base, rate, phase) in enumerate(((0.011, 0.47, 0.0), (0.017, 0.61, 2.1))):
        delay = (base + 0.0032 * np.sin(2 * math.pi * rate * t + phase)) * SR
        out[:, c] += amount * np.interp(np.arange(n) - delay, np.arange(n), x[:, c], left=0.0)
    return out / (1 + amount * 0.5)


def tremolo(x, depth):
    """The stereo tremolo of an electric piano or vibraphone motor."""
    t = np.arange(len(x)) / SR
    wave = np.sin(2 * math.pi * 4.3 * t)
    return x * np.stack([1 - depth * 0.5 * (1 + wave), 1 - depth * 0.5 * (1 - wave)], axis=1)


# ---------- DSP ----------


def butter(x, kind, freq, order=2):
    return signal.sosfilt(signal.butter(order, freq, kind, fs=SR, output="sos"), x, axis=0)


def biquad(x, kind, freq, gain_db, q=0.7):
    """RBJ shelf / peak."""
    a_ = 10 ** (gain_db / 40)
    w = 2 * math.pi * freq / SR
    cw, alpha = math.cos(w), math.sin(w) / (2 * q)
    if kind == "peak":
        b = [1 + alpha * a_, -2 * cw, 1 - alpha * a_]
        a = [1 + alpha / a_, -2 * cw, 1 - alpha / a_]
    else:
        s = 1 if kind == "high" else -1
        r = 2 * math.sqrt(a_) * alpha
        b = [a_ * ((a_ + 1) + s * (a_ - 1) * cw + r), -2 * s * a_ * ((a_ - 1) + s * (a_ + 1) * cw),
             a_ * ((a_ + 1) + s * (a_ - 1) * cw - r)]
        a = [(a_ + 1) - s * (a_ - 1) * cw + r, 2 * s * ((a_ - 1) - s * (a_ + 1) * cw),
             (a_ + 1) - s * (a_ - 1) * cw - r]
    return signal.lfilter(np.array(b) / a[0], np.array(a) / a[0], x, axis=0)


def active_rms(x):
    """RMS over the 100 ms blocks in which the part is actually playing."""
    n = SR // 10
    mono = x.mean(axis=1)
    blocks = mono[: len(mono) // n * n].reshape(-1, n)
    power = (blocks ** 2).mean(axis=1)
    live = power[power > power.max() * 10 ** (-30 / 10)]
    return math.sqrt(live.mean())


def place(x, pan, width):
    """Balance a stereo stem (equal power) and narrow it so the pan reads."""
    mid = x.mean(axis=1, keepdims=True)
    x = mid + (x - mid) * width
    a = (pan + 1) * math.pi / 4
    return x * np.array([math.cos(a), math.sin(a)]) * math.sqrt(2)


def hall(seconds, seed=5):
    """Stereo impulse response: early reflections, then a dense tail whose highs die first."""
    rng = np.random.default_rng(seed)
    n = int(seconds * SR)
    t = np.arange(n) / SR
    ir = np.zeros((n, 2))
    for c in range(2):
        noise = rng.standard_normal(n)
        for lo, hi, rt in ((20, 500, 1.0), (500, 2000, 0.85), (2000, 5000, 0.55), (5000, 9000, 0.3)):
            band = signal.sosfilt(signal.butter(2, [lo, hi], "bandpass", fs=SR, output="sos"), noise)
            ir[:, c] += band * np.exp(-6.9 * t / (seconds * rt))
        ir[:, c] *= np.clip((t - 0.018) / 0.04, 0, 1)
        for _ in range(9):
            at = int(rng.uniform(0.012, 0.07) * SR)
            ir[at, c] += rng.uniform(-1, 1) * 5
    ir = butter(butter(ir, "highpass", 220), "lowpass", 6500, 1)
    return ir / np.sqrt((ir ** 2).sum(axis=0))


def fold(x, length):
    """Add everything past the loop end back onto the start."""
    out = x[:length].copy()
    at = length
    while at < len(x):
        chunk = x[at: at + length]
        out[: len(chunk)] += chunk
        at += length
    return out


def follower(x, attack, release, step=64):
    """Envelope of |x| at a reduced rate, then stretched back to audio rate."""
    peak = np.abs(x).max(axis=1)
    pad = (-len(peak)) % step
    blocks = np.concatenate([peak, np.zeros(pad)]).reshape(-1, step).max(axis=1)
    ka = math.exp(-step / (attack * SR))
    kr = math.exp(-step / (release * SR))
    env = np.empty_like(blocks)
    level = 0.0
    for i, v in enumerate(blocks):
        k = ka if v > level else kr
        level = v + k * (level - v)
        env[i] = level
    return np.interp(np.arange(len(x)), np.arange(len(env)) * step + step / 2, env)


def compress(x, threshold_db, ratio, attack=0.03, release=0.25):
    env = follower(x, attack, release)
    over = np.maximum(0, 20 * np.log10(env + 1e-9) - threshold_db)
    return x * (10 ** (-over * (1 - 1 / ratio) / 20))[:, None]


def limit(x, ceiling):
    """Look-ahead limiter: the gain is already down when the peak arrives."""
    peak = np.abs(x).max(axis=1)
    gain = np.minimum(1.0, ceiling / (peak + 1e-9))
    look = int(0.006 * SR)
    gain = minimum_filter1d(gain, 2 * look + 1)
    gain = uniform_filter1d(gain, look)
    return x * gain[:, None]


def lufs(x, rate):
    """BS.1770 integrated loudness with its absolute and relative gates."""
    # K-weighting designed for any sample rate (as in libebur128).
    f0, g, q = 1681.974450955533, 3.999843853973347, 0.7071752369554196
    k = math.tan(math.pi * f0 / rate)
    vh = 10 ** (g / 20)
    vb = vh ** 0.4996667741545416
    a0 = 1 + k / q + k * k
    y = signal.lfilter([(vh + vb * k / q + k * k) / a0, 2 * (k * k - vh) / a0, (vh - vb * k / q + k * k) / a0],
                       [1, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0], x, axis=0)
    f0, q = 38.13547087602444, 0.5003270373238773
    k = math.tan(math.pi * f0 / rate)
    a0 = 1 + k / q + k * k
    y = signal.lfilter([1, -2, 1], [1, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0], y, axis=0)
    block, hop = int(0.4 * rate), int(0.1 * rate)
    z = np.array([(y[i: i + block] ** 2).mean(axis=0).sum() for i in range(0, len(y) - block, hop)])
    loud = -0.691 + 10 * np.log10(z + 1e-12)
    z = z[loud > -70]
    gate = -0.691 + 10 * np.log10(z.mean()) - 10
    z = z[-0.691 + 10 * np.log10(z) > gate]
    return -0.691 + 10 * math.log10(z.mean())


def master(loop, target):
    """EQ, glue, level and limit a periodic signal; returns one period."""
    length = len(loop)
    x = np.concatenate([loop] * 3)
    x = butter(x, "highpass", 34)
    x = biquad(x, "low", 140, -1.0)
    x = biquad(x, "peak", 320, -1.8, 0.8)
    x = biquad(x, "peak", 2900, -1.5, 0.9)
    x = biquad(x, "high", 5500, -1.5)
    x = butter(x, "lowpass", 12500)
    rms = 20 * math.log10(active_rms(x))
    x = compress(x, rms + 4, 1.8)
    # A breath of tape: rounds the peaks and thickens the middle.
    drive = 0.45 / (10 ** ((rms + 12) / 20))
    x = np.tanh(x * drive) / drive
    x *= 10 ** ((target - lufs(x[length: 2 * length], SR)) / 20)
    x = limit(x, CEILING)
    x *= 10 ** ((target - lufs(x[length: 2 * length], SR)) / 20)
    x = limit(x, CEILING)
    return x[length: 2 * length]


def loop_samples(track):
    """Loop length at 44.1 kHz: a whole number of 10 ms, so both sample rates hold it exactly."""
    return round(track.beats * 60 / track.bpm * 100) * (SR // 100)


def render(name, work):
    track = TRACKS[name]()
    length = loop_samples(track)
    total = length + int(8 * SR)
    dry = np.zeros((total, 2))
    send = np.zeros((total, 2))
    for part in track.parts.values():
        if not part.notes:
            continue
        if part.voice:
            x = voiced(track, part, total)
        else:
            x = stem(track, part, work)[:total]
            x = np.concatenate([x, np.zeros((total - len(x), 2))])
        x = butter(butter(x, "highpass", part.hp), "lowpass", part.lp)
        if part.chorus:
            x = chorus(x, part.chorus)
        if part.trem:
            x = tremolo(x, part.trem)
        x = place(x, part.pan, 1.0 if part.chorus else part.width)
        x *= 10 ** (part.level / 20) / active_rms(x)
        dry += x
        send += x * part.send
    ir = hall(track.mix["reverb"])
    wet = np.stack([signal.fftconvolve(send[:, c], ir[:, c])[:total] for c in range(2)], axis=1)
    loop = fold(dry + wet * track.mix["wet"] * 1.6, length)
    out = master(loop, LOUDNESS[name])
    wavfile.write(os.path.join(work, name + ".wav"), SR, out.astype(np.float32))

    # Resample the periodic signal, then wrap it with half a second of itself on both sides.
    n_out = length * (OUT_SR // 100) // (SR // 100)
    low = signal.resample_poly(np.concatenate([out] * 3), OUT_SR // 100, SR // 100, axis=0)[n_out: 2 * n_out]
    roll = int(ROLL * OUT_SR)
    padded = np.concatenate([low[-roll:], low, low[:roll]])
    tmp = os.path.join(work, name + "_32k.wav")
    wavfile.write(tmp, OUT_SR, padded.astype(np.float32))
    run(["ffmpeg", "-y", "-i", tmp, "-c:a", "libmp3lame", "-b:a", BITRATE, "-abr", "1", "-joint_stereo", "1",
         "-compression_level", "0", "-map_metadata", "-1", "-id3v2_version", "0", os.path.join(OUT, name + ".mp3")])
    run(["ffmpeg", "-y", "-i", os.path.join(work, name + ".wav"), "-c:a", "libmp3lame", "-b:a", "160k",
         os.path.join(work, name + "_preview.mp3")])
    os.remove(tmp)


def verify(name, work):
    """Measure the file the game will play: decode the MP3 and read it the way music.ts does."""
    n_out = loop_samples(TRACKS[name]()) * (OUT_SR // 100) // (SR // 100)
    path = os.path.join(work, name + "_decoded.wav")
    run(["ffmpeg", "-y", "-i", os.path.join(OUT, name + ".mp3"), "-c:a", "pcm_f32le", path])
    rate, x = wavfile.read(path)
    os.remove(path)
    x = x.astype(np.float64)
    start = int(ROLL * rate)
    loop = x[start: start + n_out]
    spectrum = np.abs(np.fft.rfft(loop.mean(axis=1))) ** 2
    freq = np.fft.rfftfreq(len(loop), 1 / rate)
    share = spectrum[freq > 5000].sum() / spectrum.sum()
    # A click shows as a spike in the second difference: compare the spliced junction with the rest.
    bend = np.abs(np.diff(loop, 2, axis=0)).max(axis=1)
    joint = np.concatenate([loop[-64:], loop[:64]])
    spike = np.abs(np.diff(joint, 2, axis=0)).max(axis=1)[58:68].max()
    # The same must hold wherever a decoder's delay puts the loop window.
    for shift in (-1105, 529, 1105, 2257):
        at = start + shift
        joint = np.concatenate([x[at + n_out - 64: at + n_out], x[at: at + 64]])
        spike = max(spike, np.abs(np.diff(joint, 2, axis=0)).max(axis=1)[58:68].max())
    size = os.path.getsize(os.path.join(OUT, name + ".mp3"))
    print(f"{name:7s} {n_out / rate:6.1f}s {size / 1000:7.0f} kB  {lufs(loop, rate):6.1f} LUFS  "
          f"peak {20 * math.log10(np.abs(x).max()):5.1f} dBFS  >5kHz {share * 100:5.2f}%  "
          f"worst seam spike {spike:.4f} (loop max {bend.max():.4f})")
    return size


def write_tracks():
    names = list(TRACKS)
    lines = ["// Generated by music/render.py. Do not edit by hand."]
    lines += ["/** Every file holds this much of its own loop before and after it. */",
              f"export const LOOP_START = {ROLL};", "",
              "/** Path under the build's audio/ folder; loop length in seconds. */",
              "export const TRACKS = {"]
    for n in names:
        t = TRACKS[n]()
        chart = f", meter: {t.meter}, chart: '{'|'.join(t.chart)}'" if t.chart else ""
        assert not t.chart or len(t.chart) == t.n_bars
        lines.append(f"  {n}: {{ file: 'music/{n}.mp3', loop: {loop_samples(t) / SR}{chart} }},")
    lines += ["};", "", "export type TrackId = keyof typeof TRACKS;", ""]
    with open(os.path.join(OUT, "tracks.ts"), "w") as f:
        f.write("\n".join(lines))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--work", required=True, help="scratch directory for MIDI, WAV and previews")
    ap.add_argument("--only", default="")
    args = ap.parse_args()
    os.makedirs(args.work, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    chosen = [n for n in TRACKS if not args.only or n in args.only.split(",")]
    for n in chosen:
        render(n, args.work)
    total = sum(verify(n, args.work) for n in chosen)
    write_tracks()  # lengths and chords come from compose.py, so a single piece may be rendered alone
    print(f"total {total / 1000:.0f} kB")


if __name__ == "__main__":
    main()
