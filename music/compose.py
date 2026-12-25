"""The Geode Crack soundtrack, written out bar by bar.

Six pieces: the title theme, two workshop pieces and a quiet interlude between them, the Deep Dig
and Gold Fever. Melodies are "NOTE:beats" tokens ("R" rests), "|" separates bars. Everything stays
on or around the C major / A minor family so the tuned sound effects always agree with the music.
"""
import random

# ---------- Theory ----------

PC = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
QUALITY = {
    "": [0, 4, 7], "m": [0, 3, 7], "maj7": [0, 4, 7, 11], "m7": [0, 3, 7, 10],
    "maj9": [0, 4, 7, 11, 14], "m9": [0, 3, 7, 10, 14], "add9": [0, 4, 7, 14], "7": [0, 4, 7, 10],
    "6": [0, 4, 7, 9], "m6": [0, 3, 7, 9], "7sus": [0, 5, 7, 10],
}


def pitch_class(name):
    return (PC[name[0]] + (1 if name[1:2] == "#" else -1 if name[1:2] == "b" else 0)) % 12


def note(name):
    return 12 * (int(name[-1]) + 1) + PC[name[0]] + (1 if "#" in name else -1 if "b" in name[1:] else 0)


def chord(name):
    body, _, slash = name.partition("/")
    n = 2 if len(body) > 1 and body[1] in "#b" else 1
    root = pitch_class(body[:n])
    steps = QUALITY[body[n:]]
    return {"root": root, "bass": pitch_class(slash) if slash else root, "pcs": [(root + s) % 12 for s in steps],
            "steps": steps}


def above(pc, floor):
    return floor + (pc - floor) % 12


def voicing(ch, floor, prev=None, size=3):
    """Close voicing near `floor`; picks the inversion that moves least from `prev`."""
    pcs = ch["pcs"]
    if len(pcs) > size:  # drop the root (the bass has it), then the fifth
        for d in (ch["root"], (ch["root"] + 7) % 12):
            if len(pcs) > size and d in pcs:
                pcs = [p for p in pcs if p != d]
        pcs = pcs[:size]
    options = [sorted(above(p, base) for p in pcs) for base in range(floor - 5, floor + 8)]
    centre = floor + 6
    target = sum(prev) / len(prev) if prev else centre

    # Keep semitones apart: a major seventh sits well above its root, never beside it.
    def cost(v):
        rub = 6 if any(b - a == 1 for a, b in zip(v, v[1:])) else 0
        return abs(sum(v) / len(v) - target) + 0.35 * abs(sum(v) / len(v) - centre) + rub

    return min(options, key=cost)


def bars(text, meter):
    """Parse a melody into (bar, beat, beats, midi)."""
    out = []
    for i, bar in enumerate(t.strip() for t in text.strip().split("|")):
        beat = 0.0
        for token in bar.split():
            name, d = token.split(":")
            if name != "R":
                out.append((i, beat, float(d), note(name)))
            beat += float(d)
        assert abs(beat - meter) < 1e-6, f"bar {i} '{bar}' has {beat} beats"
    return out


# ---------- Writing ----------


class Part:
    def __init__(self, name, sound, level, pan=0.0, send=0.25, bank=0, hp=60, lp=11700, drums=False,
                 chorus=0.0, trem=0.0, width=0.6):
        """`sound` is a General MIDI program number, or the name of a voice in voices.py."""
        self.name, self.bank, self.drums = name, bank, drums
        self.program = sound if isinstance(sound, int) else None
        self.voice = sound if isinstance(sound, str) else None
        self.level, self.pan, self.send, self.hp, self.lp = level, pan, send, hp, lp
        self.chorus, self.trem, self.width = chorus, trem, width
        self.notes = []  # (start beat, beats, midi, velocity)
        self.ccs = []  # (beat, controller, value)
        self.lead = False  # carries a written line, so the accompaniment gives way to it


class Track:
    def __init__(self, name, bpm, meter, n_bars, seed, swing=0.0, **mix):
        self.name, self.bpm, self.meter, self.n_bars = name, bpm, meter, n_bars
        self.swing = swing  # how late the off-beat eighth sits, in beats
        self.parts = {}
        self.rand = random.Random(seed)
        self.mix = mix
        self.chart = []  # one entry per bar; the game's per-place layers follow these chords

    @property
    def beats(self):
        return self.n_bars * self.meter

    def part(self, name, sound, level, **kw):
        self.parts[name] = Part(name, sound, level, **kw)
        return self.parts[name]

    def add(self, part, bar, beat, beats, midi, vel, loose=0.008):
        p = self.parts[part]
        if self.swing and abs(beat % 1 - 0.5) < 0.02:
            beat += self.swing
            beats = max(0.2, beats - self.swing)
        t = bar * self.meter + beat + self.rand.uniform(-loose, loose) * self.bpm / 60
        v = int(max(1, min(127, vel + self.rand.uniform(-4, 4))))
        p.notes.append((max(0.0, t), beats, midi, v))

    def melody(self, part, first_bar, text, vel, octave=0, legato=1.0, shape=8, offset=0.0):
        self.parts[part].lead = True
        for bar, beat, d, midi in bars(text, self.meter):
            # Phrases swell towards their middle; downbeats lean in a little.
            x = ((bar % shape) + beat / self.meter) / shape
            swell = 9 * (1 - (2 * x - 1) ** 2) - 4
            accent = 4 if beat == 0 else 0 if beat % 1 == 0 else -4
            self.add(part, first_bar + bar, beat + offset, d * legato, midi + 12 * octave, vel + swell + accent)

    def roll(self, part, bar, beat, beats, notes, vel, spread=0.03):
        for i, m in enumerate(notes):
            self.add(part, bar, beat + i * spread * self.bpm / 60, beats - i * spread, m, vel - (len(notes) - 1 - i) * 2,
                     loose=0.003)

    def pedal(self, part, bar):
        p = self.parts[part]
        p.ccs.append((bar * self.meter + 0.02, 64, 0))
        p.ccs.append((bar * self.meter + 0.14, 64, 127))

    def pads(self, part, progression, first_bar, vel, floor=55, size=3):
        prev = None
        for i, name in enumerate(progression):
            names = name.split()
            for j, one in enumerate(names):
                d = self.meter / len(names)
                prev = voicing(chord(one), floor, prev, size)
                for m in prev:
                    self.add(part, first_bar + i, j * d, d * 1.04, m, vel, loose=0.003)

    def basses(self, part, progression, first_bar, pattern, vel, floor=36):
        """pattern: (beat, beats, degree, gain); degree r=root, 5=fifth, o=octave."""
        for i, name in enumerate(progression):
            names = name.split()
            for beat, d, deg, gain in pattern:
                one = names[min(len(names) - 1, int(beat / self.meter * len(names)))]
                ch = chord(one)
                root = above(ch["bass"], floor)
                fifth = root + (7 if ch["bass"] == ch["root"] else 5)
                if fifth > floor + 14:
                    fifth -= 12
                m = {"r": root, "5": fifth, "o": root + 12}[deg]
                self.add(part, first_bar + i, beat, d, m, vel * gain)

    def comp(self, part, progression, first_bar, hits, floor=55, size=3, spread=0.014):
        """Chord stabs: hits are (beat, beats, velocity)."""
        prev = None
        for i, name in enumerate(progression):
            names = name.split()
            for beat, d, v in hits:
                one = names[min(len(names) - 1, int(beat / self.meter * len(names)))]
                prev = voicing(chord(one), floor, prev, size)
                self.roll(part, first_bar + i, beat, d, prev, v, spread=spread)

    def broken(self, part, progression, first_bar, shape, step, vel, floor=52, hold=1.6, skip=0.0):
        """Arpeggios: `shape` indexes chord tones stacked over two octaves."""
        prev = None
        for i, name in enumerate(progression):
            names = name.split()
            for k, t in enumerate(shape):
                beat = k * step
                if t is None or beat >= self.meter:
                    continue
                if skip and k and self.rand.random() < skip:
                    continue
                one = names[min(len(names) - 1, int(beat / self.meter * len(names)))]
                prev = voicing(chord(one), floor, prev, 3)
                tones = prev + [m + 12 for m in prev] + [prev[0] + 24]
                # Let the string ring, but not on into the next chord.
                ring = min(hold, self.meter - beat + 0.1)
                self.add(part, first_bar + i, beat, ring, tones[t], vel - (6 if k % 2 else 0) + (5 if k == 0 else 0))

    def hits(self, part, bar, pattern, midi=60):
        """Percussion: pattern is (beat, velocity) pairs."""
        for beat, v in pattern:
            self.add(part, bar, beat, 0.25, midi, v, loose=0.004)

    def tidy(self):
        """Drop accompaniment notes that would rub a semitone (or minor ninth) against a written line."""
        lines = [n for p in self.parts.values() if p.lead for n in p.notes]
        drums = {"kick", "brush", "shaker", "rim", "wood", "clap", "frame", "swell", "drip"}
        for p in self.parts.values():
            if p.lead or p.drums or p.voice in drums or p.name in ("bass", "drone"):
                continue
            p.notes = [
                (s, d, m, v) for s, d, m, v in p.notes
                if not any(min(s + d, ls + ld) - max(s, ls) > 0.3 and (lm - m) % 12 in (1, 11) for ls, ld, lm, _ in lines)
            ]
        return self


# ---------- 1. Title: "Heart of the Stone" ----------


def title():
    t = Track("title", bpm=74, meter=4, n_bars=28, seed=11, reverb=2.6, wet=1.0)
    t.part("piano", 0, -19, pan=-0.08, send=0.32, lp=5200, hp=90)
    t.part("hands", "rhodes", -26, pan=0.06, send=0.34, lp=3600, hp=110, chorus=0.6, trem=0.2)
    t.part("harp", 46, -26, pan=-0.32, send=0.42, lp=7800, hp=90)
    t.part("strings", 49, -24, pan=0.1, send=0.45, lp=5200, hp=130)
    t.part("warm", "pad", -27, pan=0.0, send=0.4, lp=2400, hp=140, chorus=0.8)
    t.part("lead_strings", 48, -22, pan=-0.12, send=0.45, lp=5600, hp=180)
    t.part("cello", 42, -24, pan=0.3, send=0.38, lp=4200, hp=80)
    t.part("bass", "upright", -23, send=0.14, lp=1600, hp=35)
    t.part("flute", 73, -27, pan=0.22, send=0.45, lp=6200, hp=250)
    t.part("horn", 60, -28, pan=-0.25, send=0.5, lp=3200, hp=110)
    t.part("choir", 53, -30, send=0.55, lp=3800, hp=200)
    t.part("celesta", 8, -28, pan=0.34, send=0.5, lp=8000, hp=300)
    t.part("sparkle", "glass", -33, pan=-0.34, send=0.6, lp=8500, hp=500)
    t.part("timpani", 47, -30, pan=-0.15, send=0.45, lp=1200, hp=35)
    t.part("swell", "swell", -36, send=0.5, hp=2500)

    intro = ["Fmaj9", "Bbmaj7/F", "Fmaj9", "C7sus"]
    a = ["Fadd9", "Am7", "Bbmaj7", "C", "Dm7", "Am7", "Bbmaj7", "C7sus"]
    b = ["Dm7", "Bbmaj7", "F/A", "C", "Gm7", "Am7", "Bbmaj7", "C7sus"]
    a2 = ["Fadd9", "Am7", "Bbmaj7", "C", "Dm7", "Bbm6", "F/C", "C7sus"]

    ripple = [0, 1, 2, 3, 4, 3, 2, 1]
    # Intro: electric piano breathing over a swelling pad, a celesta hint of the theme.
    t.broken("hands", intro, 0, ripple, 0.5, 58, floor=53, hold=1.6)
    t.pads("warm", intro, 0, 62, floor=53)
    t.pads("strings", intro, 0, 46, floor=55)
    t.basses("bass", intro, 0, [(0, 3.9, "r", 1)], 58)
    t.roll("harp", 0, 0, 4, [note(n) for n in ("F2", "C3", "A3", "E4", "G4", "C5")], 58, spread=0.09)
    t.melody("celesta", 2, "C5:1 F5:1 G5:.5 A5:1.5 | R:4", 52)

    theme = ("C5:1 F5:1 G5:.5 A5:1.5 | G5:1.5 E5:.5 C5:2 | D5:1 F5:1 G5:.5 A5:1.5 | G5:3 R:1 |"
             "C5:1 F5:1 G5:.5 A5:1.5 | C6:1.5 A5:.5 E5:2 | F5:1 E5:.5 D5:.5 F5:1 A4:1 | C5:2 D5:1 E5:.5 G5:.5")
    t.melody("piano", 4, theme, 62)
    t.broken("harp", a, 4, [0, 2, 3, 4, 5, 4, 3, 2], 0.5, 48, floor=48, hold=1.8)
    t.pads("strings", a, 4, 44, floor=53)
    t.pads("warm", a, 4, 48, floor=53)
    t.basses("bass", a, 4, [(0, 2.8, "r", 1), (3, 0.9, "5", 0.8)], 60)
    t.comp("hands", a, 4, [(0, 1.9, 46), (2, 1.9, 38)], floor=52)
    for i in range(24):
        t.pedal("piano", 4 + i)
    for bar in (7, 11):
        t.melody("sparkle", bar, "R:2 G5:.5 C6:.5 E6:1", 42)

    lift = ("A5:2 F5:1 D5:1 | D5:1.5 F5:.5 A5:2 | G5:1 A5:.5 G5:.5 F5:2 | E5:1.5 F5:.5 G5:2 |"
            "Bb5:2 A5:1 G5:1 | A5:1.5 G5:.5 E5:2 | F5:1 A5:1 D6:1.5 C6:.5 | Bb5:1 G5:1 F5:1 E5:1")
    t.add("swell", 11, 1, 3, 60, 60)
    t.melody("lead_strings", 12, lift, 70, legato=1.06)
    t.melody("lead_strings", 12, lift, 52, octave=-1, legato=1.06)
    t.melody("flute", 16, "|".join(lift.split("|")[4:]), 54)
    t.broken("harp", b, 12, [0, 1, 2, 3, 4, 5, 4, 3], 0.5, 54, floor=48, hold=1.8)
    t.pads("strings", b, 12, 50, floor=52)
    t.pads("warm", b, 12, 56, floor=52)
    t.pads("horn", b, 12, 46, floor=50, size=2)
    t.pads("choir", b[4:], 16, 44, floor=60)
    t.broken("hands", b, 12, ripple, 0.5, 48, floor=52, hold=1.4)
    t.basses("bass", b, 12, [(0, 1.9, "r", 1), (2, 1.9, "r", 0.8)], 68)
    for bar, v in ((12, 48), (16, 42), (18, 52)):
        t.add("timpani", bar, 0, 2, note("F2") if bar != 16 else note("G2"), v)
    for k in range(8):  # a soft roll back into the theme
        t.add("timpani", 19, 2 + k * 0.25, 0.3, note("C2"), 22 + k * 3)
    t.roll("harp", 20, 0, 4, [note(n) for n in ("F3", "A3", "C4", "F4", "G4", "A4", "C5", "F5")], 56, spread=0.05)

    back = ("C5:1 F5:1 G5:.5 A5:1.5 | G5:1.5 E5:.5 C5:2 | D5:1 F5:1 G5:.5 A5:1.5 | G5:3 R:1 |"
            "C5:1 F5:1 G5:.5 A5:1.5 | Db6:1.5 Bb5:.5 F5:2 | A5:2 F5:1 C5:1 | G5:2 F5:1 E5:1")
    t.melody("piano", 20, back, 60)
    t.melody("celesta", 20, back, 42)
    t.melody("cello", 20, "A3:2 C4:2 | E4:3 C4:1 | D4:2 F4:2 | E4:2 G4:2 | F4:2 A3:2 | G3:2 Db4:2 | C4:2 A3:2 |"
             "Bb3:2 G3:2", 60, legato=1.08)
    t.broken("harp", a2, 20, [0, 2, 3, 4, 5, 4, 3, 2], 0.5, 46, floor=48, hold=1.8)
    t.pads("strings", a2, 20, 44, floor=53)
    t.pads("warm", a2, 20, 50, floor=53)
    t.pads("horn", a2[:4], 20, 36, floor=50, size=2)
    t.comp("hands", a2, 20, [(0, 3.8, 40)], floor=52, spread=0.03)
    t.basses("bass", a2, 20, [(0, 3.8, "r", 1)], 60)
    for bar in (23, 27):
        t.melody("sparkle", bar, "R:2 G5:.5 C6:.5 E6:1", 40)
    return t.tidy()


# ---------- 2. Workshop: "Honey and Brass" (the main theme of the bench) ----------


def bench():
    t = Track("bench", bpm=84, meter=4, n_bars=60, seed=23, swing=0.09, reverb=1.7, wet=0.85)
    t.part("keys", "rhodes", -21.5, pan=0.12, send=0.24, lp=4200, hp=120, chorus=0.7, trem=0.22)
    t.part("guitar", 24, -25, pan=-0.34, send=0.26, lp=5200, hp=130)
    t.part("marimba", 12, -21, pan=-0.14, send=0.24, lp=5800, hp=140)
    t.part("vibes", 11, -22, pan=0.16, send=0.34, lp=6200, hp=150, trem=0.18)
    t.part("celesta", 8, -24, pan=0.22, send=0.36, lp=7200, hp=250)
    t.part("flute", 73, -23, pan=-0.1, send=0.36, lp=6000, hp=250)
    t.part("clarinet", 71, -24, pan=0.24, send=0.34, lp=4600, hp=150)
    t.part("kalimba", "kalimba", -27, pan=0.36, send=0.34, lp=6500, hp=250)
    t.part("warm", "pad", -30, send=0.4, lp=2100, hp=160, chorus=0.8)
    t.part("bass", "upright", -20.5, send=0.05, lp=1700, hp=40)
    t.part("kick", "kick", -26, send=0.04, lp=1800, hp=35)
    t.part("brush", "brush", -31, pan=-0.1, send=0.2, lp=8200, hp=160)
    t.part("shaker", "shaker", -36, pan=0.42, send=0.14, hp=3000)
    t.part("wood", "wood", -34, pan=-0.3, send=0.28, lp=5000, hp=300)
    t.part("swell", "swell", -38, send=0.5, hp=2500)

    intro = ["Cmaj7", "Am7", "Fmaj7", "G7sus"]
    a = ["Cmaj7", "Am7", "Dm7", "G7sus", "Em7", "Am7", "Dm7", "G7sus",
         "Cmaj7", "C7", "Fmaj7", "Fm6", "Em7", "A7", "Dm7 G7sus", "C6"]
    b = ["Fmaj7", "Em7", "Dm7", "Cmaj7", "Bbmaj7", "Am7", "Dm7", "G7sus"]
    c = ["Am7", "Fmaj7", "C/E", "G", "Am7", "Fmaj7", "Dm7", "G7sus"]
    whole = t.chart = intro + a + b + a + c + a[:8]
    at_a, at_b, at_a2, at_c, at_end = 4, 20, 28, 44, 52

    tune = ("E5:1.5 G5:.5 A5:1 G5:1 | E5:2 R:.5 C5:.5 D5:.5 E5:.5 | F5:1.5 A5:.5 C6:1 A5:1 | G5:3 R:1 |"
            "D5:.5 E5:.5 G5:1 B5:1.5 A5:.5 | G5:1 E5:1 C5:2 | D5:1 F5:.5 E5:.5 D5:1 A4:1 | C5:1 D5:2 R:1 |"
            "E5:1.5 G5:.5 A5:1 G5:1 | Bb5:1.5 G5:.5 E5:2 | A5:1 C6:.5 A5:.5 G5:1 F5:1 | Ab5:1.5 F5:.5 D5:2 |"
            "G5:1 B5:1 G5:1 E5:1 | C#5:1 E5:1 G5:1.5 E5:.5 | F5:1 E5:.5 D5:.5 F5:1 G5:1 | E5:1 C5:2 R:1")
    bridge = ("A5:2 E5:1 F5:1 | G5:2 B4:1 D5:1 | F5:2 A5:1 C6:1 | B5:2 G5:2 |"
              "A5:1.5 F5:.5 D5:2 | C6:1.5 A5:.5 E5:2 | F5:1 G5:1 A5:1 F5:1 | G5:3 R:1")

    # Intro: keys and guitar settle in, the bells hint at the tune.
    t.comp("keys", intro, 0, [(0, 2.4, 60), (2.5, 1.4, 46)], floor=55)
    t.broken("guitar", intro, 0, [0, 2, 3, 4, 3, 2, 3, 1], 0.5, 52, floor=48, hold=1.8)
    t.basses("bass", intro, 0, [(0, 3.5, "r", 1)], 70)
    t.melody("celesta", 2, "E5:.5 G5:.5 A5:.5 G5:2.5 | R:4", 46)

    # A: marimba carries the tune.
    t.melody("marimba", at_a, tune, 62, legato=0.9, shape=16)
    # A again: vibraphone, the marimba shadowing an octave down, clarinet long notes beneath.
    t.melody("vibes", at_a2, tune, 60, shape=16)
    t.melody("celesta", at_a2 + 8, "|".join(tune.split("|")[8:]), 42, shape=16)
    t.melody("clarinet", at_a2, "G4:2 B4:2 | C5:3 A4:1 | A4:4 | C5:2 B4:2 | G4:4 | C5:4 | A4:4 | G4:4 |"
             "G4:2 B4:2 | Bb4:4 | C5:4 | C5:2 Ab4:2 | B4:4 | A4:2 C#5:2 | C5:2 B4:2 | G4:3 R:1", 46,
             legato=1.05, shape=16)
    # B: the flute lifts it.
    t.add("swell", at_b - 1, 1, 3, 60, 60)
    t.melody("flute", at_b, bridge, 62, legato=1.05)
    t.melody("vibes", at_b, "E5:4 | D5:4 | C5:4 | E5:4 | D5:4 | E5:4 | C5:4 | D5:2 B4:2", 40)
    # C: the breakdown. No drums; thumb piano over the pad.
    t.melody("kalimba", at_c, "E5:1 A5:.5 G5:1.5 R:1 | E5:.5 F5:.5 A5:2 R:1 | G5:1 E5:.5 C5:1.5 R:1 | D5:3 R:1 |"
             "E5:1 A5:.5 C6:1.5 R:1 | A5:.5 G5:.5 F5:2 R:1 | D5:1 F5:1 A5:2 | G5:2 D5:1 R:1", 64)
    t.melody("celesta", at_c + 3, "R:2 G5:.5 B5:.5 D6:1", 34)
    t.melody("celesta", at_c + 7, "R:2 D5:.5 G5:.5 B5:1", 36)
    # Home: the first half of the tune, marimba and celesta together.
    head = "|".join(tune.split("|")[:8])
    t.melody("marimba", at_end, head, 56, legato=0.9)
    t.melody("celesta", at_end, head, 40)

    # Harmony: lazy electric piano on one and the "and" of two, brushed guitar answering.
    lilt = [(0, 1.3, 52), (1.5, 1.3, 40), (3, 0.9, 36)]
    t.comp("keys", a, at_a, lilt)
    t.comp("keys", a, at_a2, lilt)
    t.comp("keys", b, at_b, [(0, 3.8, 50)], spread=0.04)
    t.comp("keys", c, at_c, [(0, 3.8, 44)], spread=0.06)
    t.comp("keys", a[:8], at_end, lilt)
    t.broken("guitar", a, at_a, [None, None, None, None, 2, 3, 4, 3], 0.5, 44, floor=50, hold=1.5)
    t.broken("guitar", b, at_b, [0, 2, 3, 4, 5, 4, 3, 2], 0.5, 48, floor=48, hold=1.8)
    t.broken("guitar", a, at_a2, [0, None, 2, 3, None, 4, 3, None], 0.5, 46, floor=50, hold=1.3)
    t.broken("guitar", c, at_c, [0, 1, 2, 3, 4, 3, 2, 1], 0.5, 42, floor=48, hold=2.0)
    t.broken("guitar", a[:8], at_end, [None, None, 2, None, 3, None, 4, None], 0.5, 42, floor=50, hold=1.5)

    t.pads("warm", a[8:], at_a + 8, 44, floor=55)
    t.pads("warm", b, at_b, 56, floor=53)
    t.pads("warm", a, at_a2, 46, floor=55)
    t.pads("warm", c, at_c, 62, floor=52)

    walk = [(0, 1.4, "r", 1), (1.5, 0.45, "r", 0.55), (2, 1.4, "5", 0.85), (3.5, 0.45, "o", 0.5)]
    t.basses("bass", a, at_a, walk, 80)
    t.basses("bass", b, at_b, [(0, 1.9, "r", 1), (2, 1.7, "5", 0.8)], 80)
    t.basses("bass", a, at_a2, walk, 82)
    t.basses("bass", c, at_c, [(0, 3.8, "r", 1)], 62)
    t.basses("bass", a[:8], at_end, walk, 78)

    # Brushes, a soft kick and a shaker; nothing that would tire.
    for bar in range(4, 60):
        if at_c <= bar < at_end:
            if bar >= at_c + 6:
                t.hits("shaker", bar, [(k * 0.5, 26 + 3 * k) for k in range(8)])
            continue
        lift = bar >= at_b
        t.hits("kick", bar, [(0, 70), (2.5, 46)] if lift else [(0, 62)])
        t.hits("brush", bar, [(1, 62), (3, 70)])
        t.hits("shaker", bar, [(k * 0.5, 44 if k % 2 else 28) for k in range(8)])
        if bar % 2 == 1 and at_a2 <= bar:
            t.hits("wood", bar, [(3.5, 44)])
        if bar % 8 == 3 and lift:
            t.hits("wood", bar, [(1.5, 36), (2, 30)], midi=79)
    return t.tidy()


# ---------- 3. Workshop: "Lantern Grotto" (a slow waltz) ----------


def grotto():
    t = Track("grotto", bpm=96, meter=3, n_bars=56, seed=37, reverb=2.1, wet=0.95)
    t.part("vibes", 11, -20, pan=-0.1, send=0.34, lp=6200, hp=150, trem=0.2)
    t.part("clarinet", 71, -21, pan=0.14, send=0.36, lp=4800, hp=150)
    t.part("celesta", 8, -23, pan=0.26, send=0.45, lp=7400, hp=250)
    t.part("flute", 73, -27, pan=-0.24, send=0.42, lp=6000, hp=250)
    t.part("guitar", 24, -24, pan=0.3, send=0.28, lp=5200, hp=100)
    t.part("keys", "rhodes", -26, pan=-0.2, send=0.3, lp=3400, hp=130, chorus=0.7, trem=0.2)
    t.part("harp", 46, -26, pan=-0.34, send=0.42, lp=7000, hp=80)
    t.part("warm", "pad", -30, send=0.45, lp=2200, hp=150, chorus=0.8)
    t.part("cello", 42, -27, pan=0.22, send=0.4, lp=3800, hp=70)
    t.part("bass", "upright", -21, send=0.1, lp=1600, hp=40)
    t.part("kick", "kick", -29, send=0.06, lp=1400, hp=35)
    t.part("brush", "brush", -35, pan=0.1, send=0.3, lp=7800, hp=200)
    t.part("shaker", "shaker", -39, pan=-0.4, send=0.2, hp=3000)

    a = ["Fmaj7", "Fmaj7", "Dm7", "Dm7", "Gm7", "C7", "Fmaj7", "C7sus",
         "Am7", "Am7", "Bbmaj7", "Bbmaj7", "Gm7", "C7", "F6", "F6"]
    b = ["Dm", "A7/C#", "Dm7/C", "G/B", "Bbmaj7", "Am7", "Gm7", "A7",
         "Dm7", "G7", "Cmaj7", "Fmaj7", "Bbmaj7", "Gm7", "C7sus", "C7"]
    c = ["Bbmaj7", "Bbm6", "Am7", "Dm7", "Gm7", "C7sus", "Fmaj9", "C7sus"]

    tune_a = ("A4:1 C5:1 F5:1 | E5:2 C5:1 | D5:1 F5:1 A5:1 | F5:2 D5:1 | Bb4:1 D5:1 G5:1 | E5:2 G5:1 | A5:3 | G5:2 R:1 |"
              "C5:1 E5:1 A5:1 | G5:2 E5:1 | D5:1 F5:1 Bb5:1 | A5:2 F5:1 | G5:1 F5:1 D5:1 | E5:1 G5:1 Bb4:1 | F5:3 | R:2 C5:1")
    tune_b = ("A4:2 D5:1 | C#5:3 | F5:2 E5:1 | D5:3 | D5:1 F5:1 A5:1 | G5:2 E5:1 | F5:1 D5:1 Bb4:1 | C#5:2 E5:1 |"
              "F5:2 A5:1 | B4:1 D5:1 G5:1 | E5:3 | C5:2 E5:1 | D5:2 F5:1 | Bb5:2 G5:1 | F5:3 | E5:2 R:1")
    tune_c = "D5:1 F5:1 A5:1 | Db5:1 F5:1 G5:1 | C5:1 E5:1 G5:1 | F5:3 | Bb4:1 D5:1 F5:1 | G5:3 | A5:3 | R:3"

    t.melody("vibes", 0, tune_a, 60, shape=16)
    t.melody("clarinet", 16, tune_b, 60, legato=1.05, shape=16)
    t.melody("celesta", 32, tune_a, 54, shape=16)
    t.melody("vibes", 32, tune_a, 42, octave=-1, shape=16)
    t.melody("flute", 40, "|".join(tune_a.split("|")[8:]), 46, legato=1.04)
    t.melody("celesta", 48, tune_c, 54)
    t.melody("celesta", 7, "R:1 A5:1 C6:1", 36)
    t.melody("celesta", 15, "R:1 A5:1 F5:1", 38)

    # The waltz: bass on one, soft chords on two and three.
    whole = t.chart = a + b + a + c
    t.comp("guitar", whole[:48], 0, [(1, 0.9, 46), (2, 0.9, 38)], spread=0.022)
    t.comp("keys", a, 0, [(0, 2.8, 36)], floor=53, spread=0.03)
    t.comp("keys", b, 16, [(0, 2.8, 42)], floor=53, spread=0.03)
    t.comp("keys", a, 32, [(0, 2.8, 38)], floor=53, spread=0.03)
    t.comp("keys", c, 48, [(0, 2.8, 46)], floor=53, spread=0.07)
    t.basses("bass", whole[:48], 0, [(0, 2.2, "r", 1)], 80)
    t.basses("bass", c, 48, [(0, 2.9, "r", 1)], 64)
    t.broken("harp", a, 0, [0, None, 2, None, 3, None], 0.5, 40, floor=50, hold=2.0)
    t.broken("harp", b, 16, [0, 1, 2, 3, 4, 5], 0.5, 44, floor=48, hold=1.8)
    t.broken("harp", a, 32, [0, 2, 3, 4, 3, 2], 0.5, 44, floor=50, hold=1.8)
    t.broken("harp", c, 48, [0, 1, 2, 3, 4, 5], 0.5, 50, floor=50, hold=2.4)
    t.pads("warm", b, 16, 52, floor=55)
    t.pads("warm", a, 32, 48, floor=55)
    t.pads("warm", c, 48, 46, floor=55)
    t.melody("cello", 32, "A3:3 | C4:3 | A3:3 | C4:3 | D4:3 | Bb3:3 | C4:3 | Bb3:3 | C4:3 | E4:3 | D4:3 | F4:3 |"
             "D4:3 | E4:3 | C4:3 | A3:3", 50, legato=1.1, shape=16)
    for bar in range(16, 48):
        t.hits("kick", bar, [(0, 52)])
        t.hits("brush", bar, [(1, 44), (2, 36)])
        if bar >= 32:
            t.hits("shaker", bar, [(k * 0.5, 30 if k % 2 else 42) for k in range(6)])
    return t.tidy()


# ---------- 4. Deep Dig: "Under the Lanterns" ----------


def dig():
    t = Track("dig", bpm=92, meter=4, n_bars=44, seed=53, swing=0.05, reverb=2.8, wet=1.15)
    t.part("ostinato", 12, -23.5, pan=-0.2, send=0.26, lp=3200, hp=90)
    t.part("kalimba", "kalimba", -21.5, pan=0.18, send=0.38, lp=6000, hp=200)
    t.part("vibes", 11, -23, pan=-0.14, send=0.44, lp=5200, hp=150, trem=0.25)
    t.part("clarinet", 71, -23, pan=0.22, send=0.42, lp=3400, hp=110)
    t.part("horn", 60, -27, pan=-0.3, send=0.5, lp=2600, hp=100)
    t.part("pizz", 45, -26, pan=0.3, send=0.34, lp=4200, hp=120)
    t.part("warm", "pad", -28, send=0.45, lp=1500, hp=110, chorus=0.8)
    t.part("drone", "pad", -30, send=0.3, lp=700, hp=45)
    t.part("glass", "glass", -31, pan=0.36, send=0.7, lp=7500, hp=400)
    t.part("bass", "upright", -20.5, send=0.08, lp=1500, hp=40)
    t.part("frame", "frame", -25, pan=-0.08, send=0.3, lp=4200, hp=45)
    t.part("shaker", "shaker", -38, pan=0.4, send=0.22, hp=2800)
    t.part("wood", "wood", -34, pan=-0.36, send=0.5, lp=4600, hp=300)
    t.part("drip", "drip", -35, pan=0.5, send=0.8, hp=500)

    intro = ["Dm7", "Dm7", "Am7", "Am7"]
    a = ["Dm7", "Dm7", "Fmaj7", "G", "Dm7", "Dm7", "Em7", "Am7"]
    b = ["Bbmaj7", "Cmaj7", "Dm7", "Dm7", "Bbmaj7", "Cmaj7", "Am7", "Am7"]
    c = ["Fmaj7", "Em7", "Dm7", "Am7", "Fmaj7", "Em7", "Bbmaj7", "A7sus"]
    a2 = ["Dm7", "Dm7", "Fmaj7", "G", "Dm7", "Bbmaj7", "Em7 A7sus", "Dm7"]
    whole = t.chart = intro + a + b + a2 + c + b
    at_a, at_b, at_a2, at_c, at_b2 = 4, 12, 20, 28, 36

    tune = ("D5:.5 F5:.5 A5:1 G5:1 F5:1 | E5:.5 D5:.5 D5:2 R:1 | C5:.5 E5:.5 A5:1 G5:.5 E5:.5 F5:1 | D5:2.5 R:1.5 |"
            "D5:.5 F5:.5 A5:1 C6:1 A5:1 | G5:.5 F5:.5 D5:2 R:1 | E5:1 G5:1 B5:1 G5:1 | A5:3 R:1")
    call = ("F4:2 A4:1 D5:1 | E5:3 C5:1 | D5:2 F5:1 E5:1 | D5:3 R:1 |"
            "F5:2 D5:1 Bb4:1 | E5:2 G5:1 E5:1 | C5:2 E5:1 G5:1 | A4:3 R:1")

    # The walking figure the whole piece turns on: low marimba in eighths.
    for start, prog, vel in ((0, intro, 44), (at_a, a, 52), (at_b, b, 50), (at_a2, a2, 54), (at_b2, b, 52)):
        t.broken("ostinato", prog, start, [0, 2, 3, 2, 4, 2, 3, 1], 0.5, vel, floor=45, hold=0.55)

    t.melody("kalimba", at_a, tune, 66)
    t.melody("clarinet", at_b, call, 58, legato=1.05)
    t.melody("kalimba", at_a2, "|".join(tune.split("|")[:6]) + "| E5:1 G5:1 A5:1 E5:1 | D5:3 R:1", 64)
    t.melody("vibes", at_a2, "|".join(tune.split("|")[:6]) + "| E5:1 G5:1 A5:1 E5:1 | D5:3 R:1", 44, octave=-1)
    t.melody("vibes", at_c, "A5:3 E5:1 | G5:3 B4:1 | F5:3 A5:1 | E5:4 | A5:3 C6:1 | B5:3 G5:1 | D5:2 F5:2 | E5:3 R:1", 54)
    t.melody("horn", at_b2, call, 52, octave=0, legato=1.06)
    t.melody("kalimba", at_b2, "R:4 | R:2 G5:.5 E5:.5 C5:1 | R:4 | R:2 A5:.5 F5:.5 D5:1 |"
             "R:4 | R:2 B5:.5 G5:.5 E5:1 | R:4 | R:2 E5:.5 C5:.5 A4:1", 52)

    for i, name in enumerate(whole):
        root = above(chord(name.split()[0])["bass"], 36)
        if i % 2 == 0:
            t.add("drone", i, 0, 7.8, root, 52)
            t.add("drone", i, 0, 7.8, root + 7, 36)
    t.pads("warm", intro, 0, 44, floor=50)
    t.pads("warm", b, at_b, 50, floor=50)
    t.pads("warm", a2, at_a2, 42, floor=50)
    t.pads("warm", c, at_c, 66, floor=50)
    t.pads("warm", b, at_b2, 52, floor=50)
    pulse = [(0, 1.2, "r", 1), (1.5, 0.4, "r", 0.7), (2.5, 1.2, "5", 0.8)]
    for start, prog in ((at_a, a), (at_b, b), (at_a2, a2), (at_b2, b)):
        t.basses("bass", prog, start, pulse, 76)
    t.basses("bass", c, at_c, [(0, 3.8, "r", 1)], 58)
    for start, prog in ((at_b, b), (at_b2, b)):
        t.comp("pizz", prog, start, [(1, 0.5, 50), (3, 0.5, 42)], floor=57)

    for bar in range(44):
        breakdown = at_c <= bar < at_b2
        if bar >= 2 and not breakdown:
            t.hits("frame", bar, [(0, 74), (2.5, 52), (3, 40)])
            if bar >= at_a:
                t.hits("shaker", bar, [(k * 0.5, 40 if k % 2 else 26) for k in range(8)])
            if bar % 2 == 1:
                t.hits("wood", bar, [(1.5, 40), (2, 30)], midi=69 if bar % 4 == 1 else 76)
        elif breakdown:
            t.hits("frame", bar, [(0, 44)])
        if bar % 8 in (2, 7) or (breakdown and bar % 2 == 0):
            t.add("drip", bar, 1 + (bar % 3), 0.2, 84 + (bar * 5) % 12, 40)
        if bar % 4 == 3 and (breakdown or bar < at_a):
            name = whole[bar].split()[0]
            tones = voicing(chord(name), 79, size=3)
            for k, m in enumerate(tones):
                t.add("glass", bar, 1 + k * 0.5, 2, m, 40 - k * 4)
    return t.tidy()


# ---------- 5. Gold Fever ----------


def fever():
    t = Track("fever", bpm=114, meter=4, n_bars=24, seed=41, swing=0.07, reverb=1.3, wet=0.75)
    t.part("vibes", 11, -20, pan=-0.1, send=0.26, lp=6800, hp=180)
    t.part("marimba", 12, -23, pan=0.26, send=0.2, lp=6800, hp=150)
    t.part("ostinato", 12, -26, pan=-0.3, send=0.2, lp=5200, hp=140)
    t.part("flute", 73, -23, pan=0.1, send=0.34, lp=6500, hp=250)
    t.part("keys", "rhodes", -23, pan=0.18, send=0.2, lp=4600, hp=140, chorus=0.6)
    t.part("guitar", 28, -27, pan=-0.38, send=0.18, lp=5000, hp=220)
    t.part("strings", 48, -27, pan=0.05, send=0.36, lp=5000, hp=160)
    t.part("brass", 61, -26, pan=-0.22, send=0.3, lp=4200, hp=140)
    t.part("bass", "upright", -19, send=0.04, lp=2000, hp=40)
    t.part("kick", "kick", -21, send=0.03, lp=2600, hp=35)
    t.part("brush", "brush", -30, pan=0.1, send=0.16, hp=200)
    t.part("clap", "clap", -27, pan=-0.06, send=0.22, hp=300)
    t.part("shaker", "shaker", -32, pan=0.4, send=0.12, hp=3000)
    t.part("wood", "wood", -32, pan=-0.3, send=0.2, hp=300)
    t.part("swell", "swell", -34, send=0.4, hp=2500)

    p = ["C", "Am7", "Fmaj7", "G", "C", "Am7", "Dm7 G", "C"]
    q = ["Fmaj7", "G", "Em7", "Am7", "Dm7", "Em7", "Fmaj7", "G7sus"]
    whole = p + q + p

    tune_p = ("E5:.5 G5:.5 C6:.5 G5:.5 A5:1 G5:1 | E5:.5 G5:.5 A5:1 R:.5 C5:.5 D5:1 |"
              "F5:.5 A5:.5 C6:.5 A5:.5 G5:1 F5:1 | D5:.5 G5:.5 B5:1 R:.5 G5:.5 A5:.5 B5:.5 |"
              "C6:1 G5:.5 E5:.5 G5:1 A5:1 | G5:.5 E5:.5 C5:1 R:1 E5:.5 G5:.5 | A5:1 F5:1 G5:1 D5:1 |"
              "C5:.5 E5:.5 G5:1 C6:1 R:1")
    tune_q = ("A5:1.5 E5:.5 C5:2 | B5:1.5 G5:.5 D5:2 | G5:1.5 E5:.5 B4:2 | A5:1 B5:1 C6:2 |"
              "F5:1 A5:1 D6:1.5 C6:.5 | B5:1 G5:1 E5:2 | A5:1 C6:1 A5:1 F5:1 | G5:2 R:.5 D5:.5 E5:.5 G5:.5")

    t.melody("vibes", 0, tune_p, 68)
    t.melody("flute", 8, tune_q, 60, legato=1.0)
    t.melody("vibes", 8, tune_q, 46, octave=-1)
    t.melody("vibes", 16, tune_p, 66)
    t.melody("marimba", 16, tune_p, 58, octave=-1, legato=0.9)

    t.broken("ostinato", whole, 0, [0, 2, 1, 3, 2, 4, 3, 1], 0.5, 54, floor=55, hold=0.45)
    t.comp("keys", whole, 0, [(0, 0.4, 62), (1.5, 0.4, 56), (2.5, 0.9, 50)], spread=0.006)
    t.comp("guitar", whole, 0, [(1, 0.25, 50), (3, 0.25, 56), (3.5, 0.25, 42)], floor=62, spread=0.005)
    t.basses("bass", whole, 0, [(0, 0.8, "r", 1), (1, 0.4, "o", 0.7), (1.5, 0.4, "r", 0.6), (2, 0.8, "5", 0.85),
                                (3, 0.45, "o", 0.75), (3.5, 0.45, "5", 0.65)], 82)
    t.pads("strings", q, 8, 48, floor=55)
    t.pads("strings", p, 16, 52, floor=55)
    for start, prog in ((0, p[:4]), (16, p[:4])):
        t.comp("brass", [prog[3]], start + 3, [(3, 0.25, 58), (3.5, 0.4, 70)], floor=58)
    t.comp("brass", [q[7]], 15, [(2, 0.3, 60), (2.5, 0.3, 66), (3, 0.9, 76)], floor=58)
    t.comp("brass", p[4:], 20, [(0, 0.3, 56), (1.5, 0.4, 62)], floor=58)
    for bar in (7, 15, 23):
        t.add("swell", bar, 1, 3, 60, 62)
    for bar in range(24):
        t.hits("kick", bar, [(0, 90), (1, 62), (2, 84), (3, 62)])
        t.hits("brush", bar, [(1, 58), (3, 66)])
        t.hits("shaker", bar, [(k * 0.25, 62 if k % 4 == 2 else 30) for k in range(16)])
        t.hits("clap", bar, [(1, 60), (3, 72)])
        if bar % 2:
            t.hits("wood", bar, [(2.5, 52), (3.5, 40)], midi=76)
    return t.tidy()


# ---------- 6. The quiet minute between workshop pieces ----------


def rest():
    t = Track("rest", bpm=72, meter=4, n_bars=12, seed=71, reverb=3.0, wet=1.1)
    t.part("warm", "pad", -23, send=0.5, lp=1800, hp=110, chorus=0.8)
    t.part("keys", "rhodes", -24, pan=0.14, send=0.42, lp=3000, hp=130, chorus=0.7, trem=0.2)
    t.part("glass", "glass", -31, pan=-0.3, send=0.7, lp=7000, hp=400)
    t.part("harp", 46, -28, pan=-0.2, send=0.5, lp=5600, hp=90)
    t.part("bass", "upright", -25, send=0.15, lp=1200, hp=40)

    prog = t.chart = ["Fmaj7", "C/E", "Dm7", "Cmaj7", "Fmaj7", "Em7", "Dm7", "G7sus", "Am7", "Fmaj7", "Dm7", "G"]
    t.pads("warm", prog, 0, 62, floor=52)
    t.basses("bass", prog, 0, [(0, 3.6, "r", 1)], 52)
    t.broken("keys", prog, 0, [0, None, 2, None, 3, None, None, None], 0.5, 42, floor=55, hold=2.6)
    for bar in (1, 5, 9):
        t.broken("harp", [prog[bar]], bar, [None, None, None, None, 2, 3, 4, 5], 0.5, 40, floor=55, hold=2.4)
    for bar, line in ((3, "R:2 G5:1 E5:1"), (7, "R:2 D5:1 G5:1"), (11, "R:2 B5:1 D5:1")):
        t.melody("glass", bar, line, 46)
    return t.tidy()


# ---------- 7. The Titan fight ----------


def titan():
    """A drum circle in stone: D minor, short enough to stay urgent, open enough for the blows to be heard."""
    t = Track("titan", bpm=126, meter=4, n_bars=20, seed=83, reverb=1.7, wet=0.8)
    t.part("taiko", 116, -17, send=0.2, lp=2600, hp=34)
    t.part("frame", "frame", -20, pan=-0.16, send=0.16, lp=3000, hp=45)
    t.part("frame2", "frame", -23, pan=0.3, send=0.2, lp=3400, hp=70)
    t.part("kick", "kick", -20, send=0.03, lp=2400, hp=35)
    t.part("timp", 47, -24, send=0.26, lp=2200, hp=40)
    t.part("wood", "wood", -30, pan=0.34, send=0.2, hp=300)
    t.part("shaker", "shaker", -31, pan=-0.4, send=0.1, hp=3000)
    t.part("clap", "clap", -28, pan=0.08, send=0.3, hp=300)
    t.part("low", 48, -22, pan=0.12, send=0.18, lp=2600, hp=55)
    t.part("ostinato", 12, -25, pan=-0.3, send=0.22, lp=5000, hp=140)
    t.part("horns", 60, -22, pan=-0.14, send=0.36, lp=3600, hp=110)
    t.part("strings", 48, -26, pan=0.06, send=0.36, lp=4800, hp=160)
    t.part("bass", "upright", -20, send=0.04, lp=1800, hp=38)
    t.part("swell", "swell", -33, send=0.4, hp=2500)

    a = ["Dm", "Dm", "Bb", "C", "Dm", "Dm", "F", "C"]
    b = ["Gm7", "Dm", "Bb", "Am7", "Gm7", "Dm", "Bb", "C"]
    c = ["Dm", "Dm", "Bb", "C"]
    whole = t.chart = a + b + c

    # The low strings saw at the root while the drums push the off-beats.
    t.broken("low", whole, 0, [0, 0, 1, 0, 2, 0, 1, 0], 0.5, 66, floor=38, hold=0.4)
    t.broken("ostinato", whole, 0, [0, 2, 3, 1, 4, 2, 3, 1], 0.5, 52, floor=60, hold=0.45, skip=0.08)
    t.basses("bass", whole, 0, [(0, 0.8, "r", 1), (1.5, 0.45, "r", 0.75), (2, 0.8, "r", 0.85), (3.5, 0.45, "5", 0.7)], 86)
    t.pads("strings", b, 8, 54, floor=55)
    t.pads("strings", c, 16, 60, floor=57)
    horn = ("D4:1.5 A4:.5 A4:1 G4:1 | F4:1 E4:1 D4:2 | F4:1.5 D4:.5 F4:1 Bb4:1 | G4:3 R:1")
    t.melody("horns", 4, horn, 70)
    t.melody("horns", 12, "Bb4:1.5 A4:.5 G4:2 | A4:1.5 F4:.5 D4:2 | D4:1 F4:1 Bb4:1 D5:1 | C5:3 R:1", 72)
    t.melody("horns", 16, horn, 78)
    for bar in range(20):
        last = bar % 4 == 3
        t.hits("taiko", bar, [(0, 104), (1.5, 74), (2.5, 88), (3, 62)] if not last
               else [(0, 104), (1.5, 78), (2, 84), (2.5, 88), (3, 94), (3.25, 80), (3.5, 98), (3.75, 84)], midi=45)
        t.hits("frame", bar, [(0.5, 50), (1, 74), (2, 60), (2.75, 52), (3, 76), (3.5, 58)], midi=45)
        t.hits("frame2", bar, [(k * 0.5 + 0.25, 34 + 10 * (k % 3 == 1)) for k in range(8)], midi=52)
        t.hits("kick", bar, [(0, 92), (1, 66), (2, 88), (3, 66)])
        t.hits("shaker", bar, [(k * 0.25, 60 if k % 4 == 2 else 28) for k in range(16)])
        if bar >= 4:
            t.hits("clap", bar, [(1, 58), (3, 70)])
        if bar % 2:
            t.hits("wood", bar, [(1.75, 46), (2.5, 52), (3.25, 44)], midi=74)
    for bar in (0, 4, 8, 12, 16):
        t.hits("timp", bar, [(0, 92), (0.75, 60)], midi=38)
    for bar in (3, 7, 15, 19):
        t.add("swell", bar, 1, 3, 60, 58)
    return t.tidy()


TRACKS = {"title": title, "bench": bench, "grotto": grotto, "dig": dig, "fever": fever, "rest": rest,
          "titan": titan}
