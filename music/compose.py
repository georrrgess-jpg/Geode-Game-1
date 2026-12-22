"""The four pieces of the Geode Crack soundtrack, written out bar by bar.

Melodies are "NOTE:beats" tokens ("R" rests), "|" separates bars. Keys stay in the F / C major
family so the pentatonic sound effects always agree with the music.
"""
import random

# ---------- Theory ----------

PC = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
QUALITY = {
    "": [0, 4, 7], "m": [0, 3, 7], "maj7": [0, 4, 7, 11], "m7": [0, 3, 7, 10],
    "maj9": [0, 4, 7, 11, 14], "add9": [0, 4, 7, 14], "7": [0, 4, 7, 10], "6": [0, 4, 7, 9],
    "m6": [0, 3, 7, 9], "7sus": [0, 5, 7, 10],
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
        drop = [ch["root"], (ch["root"] + 7) % 12]
        for d in drop:
            if len(pcs) > size and d in pcs:
                pcs = [p for p in pcs if p != d]
        pcs = pcs[:size]
    options = []
    for base in range(floor - 5, floor + 8):
        v = sorted(above(p, base) for p in pcs)
        options.append(v)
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
    def __init__(self, name, program, level, pan=0.0, send=0.25, bank=0, hp=60, lp=11700, drums=False):
        self.name, self.program, self.bank, self.drums = name, program, bank, drums
        self.level, self.pan, self.send, self.hp, self.lp = level, pan, send, hp, lp
        self.notes = []  # (start beat, beats, midi, velocity)
        self.ccs = []  # (beat, controller, value)
        self.lead = False  # carries a written line, so the accompaniment gives way to it


class Track:
    def __init__(self, name, bpm, meter, n_bars, seed, **mix):
        self.name, self.bpm, self.meter, self.n_bars = name, bpm, meter, n_bars
        self.parts = {}
        self.rand = random.Random(seed)
        self.mix = mix
        self.chart = []  # one entry per bar; the game's per-place layers follow these chords

    @property
    def beats(self):
        return self.n_bars * self.meter

    def part(self, name, program, level, **kw):
        self.parts[name] = Part(name, program, level, **kw)
        return self.parts[name]

    def add(self, part, bar, beat, beats, midi, vel, loose=0.010):
        p = self.parts[part]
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
                     loose=0.004)

    def pedal(self, part, bar):
        p = self.parts[part]
        p.ccs.append((bar * self.meter + 0.02, 64, 0))
        p.ccs.append((bar * self.meter + 0.14, 64, 127))

    def pads(self, part, progression, first_bar, vel, floor=55, size=3, bars_each=1, expr=True):
        prev = None
        for i, name in enumerate(progression):
            names = name.split()
            for j, one in enumerate(names):
                d = self.meter / len(names)
                prev = voicing(chord(one), floor, prev, size)
                for m in prev:
                    self.add(part, first_bar + i, j * d, d * 1.04, m, vel, loose=0.004)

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

    def tidy(self):
        """Drop accompaniment notes that would rub a semitone (or minor ninth) against a written line."""
        lines = [n for p in self.parts.values() if p.lead for n in p.notes]
        for p in self.parts.values():
            if p.lead or p.drums or p.name == "bass":
                continue
            p.notes = [
                (s, d, m, v) for s, d, m, v in p.notes
                if not any(min(s + d, ls + ld) - max(s, ls) > 0.3 and (lm - m) % 12 in (1, 11) for ls, ld, lm, _ in lines)
            ]
        return self


# ---------- 1. Title: "Heart of the Stone" ----------


def title():
    t = Track("title", bpm=74, meter=4, n_bars=28, seed=11, reverb=2.6, wet=1.0)
    t.part("piano", 0, -19, pan=-0.08, send=0.34, lp=5500, hp=90)
    t.part("hands", 0, -27, pan=0.06, send=0.34, lp=3600, hp=80)
    t.part("harp", 46, -26, pan=-0.32, send=0.42, lp=7800, hp=90)
    t.part("strings", 49, -24, pan=0.1, send=0.45, lp=5800, hp=130)
    t.part("lead_strings", 48, -22, pan=-0.12, send=0.45, lp=6200, hp=180)
    t.part("cello", 42, -24, pan=0.3, send=0.38, lp=4600, hp=80)
    t.part("bass", 43, -25, pan=0.05, send=0.2, lp=1600, hp=35)
    t.part("flute", 73, -27, pan=0.22, send=0.45, lp=6800, hp=250)
    t.part("horn", 60, -28, pan=-0.25, send=0.5, lp=3400, hp=110)
    t.part("choir", 53, -30, pan=0.0, send=0.55, lp=4200, hp=200)
    t.part("celesta", 8, -28, pan=0.34, send=0.5, lp=8400, hp=300)
    t.part("timpani", 47, -30, pan=-0.15, send=0.45, lp=1200, hp=35)

    intro = ["Fmaj9", "Bbmaj7/F", "Fmaj9", "C7sus"]
    a = ["Fadd9", "Am7", "Bbmaj7", "C", "Dm7", "Am7", "Bbmaj7", "C7sus"]
    b = ["Dm7", "Bbmaj7", "F/A", "C", "Gm7", "Am7", "Bbmaj7", "C7sus"]
    a2 = ["Fadd9", "Am7", "Bbmaj7", "C", "Dm7", "Bbm6", "F/C", "C7sus"]

    ripple = [0, 1, 2, 3, 4, 3, 2, 1]
    # Intro: piano breathing over swelling strings, a celesta hint of the theme.
    t.broken("hands", intro, 0, ripple, 0.5, 50, floor=53, hold=1.4)
    for i in range(4):
        t.pedal("hands", i)
    t.pads("strings", intro, 0, 52, floor=55)
    t.basses("bass", intro, 0, [(0, 3.9, "r", 1)], 52)
    t.roll("harp", 0, 0, 4, [note(n) for n in ("F2", "C3", "A3", "E4", "G4", "C5")], 58, spread=0.09)
    t.melody("celesta", 2, "C5:1 F5:1 G5:.5 A5:1.5 | R:4", 50)

    # A: the theme on felt piano.
    theme = ("C5:1 F5:1 G5:.5 A5:1.5 | G5:1.5 E5:.5 C5:2 | D5:1 F5:1 G5:.5 A5:1.5 | G5:3 R:1 |"
             "C5:1 F5:1 G5:.5 A5:1.5 | C6:1.5 A5:.5 E5:2 | F5:1 E5:.5 D5:.5 F5:1 A4:1 | C5:2 D5:1 E5:.5 G5:.5")
    t.melody("piano", 4, theme, 62)
    t.broken("harp", a, 4, [0, 2, 3, 4, 5, 4, 3, 2], 0.5, 48, floor=48, hold=1.8)
    t.pads("strings", a, 4, 46, floor=53)
    t.basses("bass", a, 4, [(0, 2.8, "r", 1), (3, 0.9, "5", 0.8)], 54)
    t.broken("hands", a, 4, [0, None, 2, None, 1, None, None, None], 0.5, 40, floor=50, hold=2.0)
    for i in range(24):
        t.pedal("piano", 4 + i)
        t.pedal("hands", 4 + i)

    # B: the strings open out.
    lift = ("A5:2 F5:1 D5:1 | D5:1.5 F5:.5 A5:2 | G5:1 A5:.5 G5:.5 F5:2 | E5:1.5 F5:.5 G5:2 |"
            "Bb5:2 A5:1 G5:1 | A5:1.5 G5:.5 E5:2 | F5:1 A5:1 D6:1.5 C6:.5 | Bb5:1 G5:1 F5:1 E5:1")
    t.melody("lead_strings", 12, lift, 70, legato=1.06)
    t.melody("lead_strings", 12, lift, 52, octave=-1, legato=1.06)
    t.melody("flute", 16, "|".join(lift.split("|")[4:]), 54)
    t.broken("harp", b, 12, [0, 1, 2, 3, 4, 5, 4, 3], 0.5, 56, floor=48, hold=1.8)
    t.pads("strings", b, 12, 50, floor=52, size=3)
    t.pads("horn", b, 12, 46, floor=50, size=2)
    t.pads("choir", b[4:], 16, 44, floor=60)
    t.broken("hands", b, 12, ripple, 0.5, 44, floor=52, hold=1.4)
    t.basses("bass", b, 12, [(0, 1.9, "r", 1), (2, 1.9, "r", 0.8)], 62)
    for bar, v in ((12, 48), (16, 42), (18, 52)):
        t.add("timpani", bar, 0, 2, note("F2") if bar != 16 else note("G2"), v)
    for k in range(8):  # a soft roll back into the theme
        t.add("timpani", 19, 2 + k * 0.25, 0.3, note("C2"), 22 + k * 3)
    t.roll("harp", 20, 0, 4, [note(n) for n in ("F3", "A3", "C4", "F4", "G4", "A4", "C5", "F5")], 56, spread=0.05)

    # A': the theme again, with a cello line underneath and bells on top.
    back = ("C5:1 F5:1 G5:.5 A5:1.5 | G5:1.5 E5:.5 C5:2 | D5:1 F5:1 G5:.5 A5:1.5 | G5:3 R:1 |"
            "C5:1 F5:1 G5:.5 A5:1.5 | Db6:1.5 Bb5:.5 F5:2 | A5:2 F5:1 C5:1 | G5:2 F5:1 E5:1")
    t.melody("piano", 20, back, 60)
    t.melody("celesta", 20, back, 42)
    t.melody("cello", 20, "A3:2 C4:2 | E4:3 C4:1 | D4:2 F4:2 | E4:2 G4:2 | F4:2 A3:2 | G3:2 Db4:2 | C4:2 A3:2 |"
             "Bb3:2 G3:2", 60, legato=1.08)
    t.broken("harp", a2, 20, [0, 2, 3, 4, 5, 4, 3, 2], 0.5, 48, floor=48, hold=1.8)
    t.pads("strings", a2, 20, 46, floor=53)
    t.pads("horn", a2[:4], 20, 36, floor=50, size=2)
    t.basses("bass", a2, 20, [(0, 3.8, "r", 1)], 54)
    return t.tidy()


# ---------- 2. Workshop: "Morning at the Bench" ----------


def bench():
    t = Track("bench", bpm=88, meter=4, n_bars=36, seed=23, reverb=1.7, wet=0.85)
    t.part("marimba", 12, -20, pan=-0.14, send=0.24, lp=6500, hp=140)
    t.part("celesta", 8, -22, pan=0.2, send=0.36, lp=7800, hp=250)
    t.part("vibes", 11, -22, pan=0.16, send=0.34, lp=6800, hp=150)
    t.part("flute", 73, -22, pan=-0.1, send=0.36, lp=6800, hp=250)
    t.part("clarinet", 71, -27, pan=0.24, send=0.34, lp=5500, hp=150)
    t.part("piano", 0, -25, pan=0.12, send=0.26, lp=3900, hp=100)
    t.part("harp", 46, -27, pan=-0.36, send=0.38, lp=7200, hp=100)
    t.part("kalimba", 108, -30, pan=0.38, send=0.34, lp=6500, hp=250)
    t.part("strings", 49, -28, pan=0.0, send=0.42, lp=4900, hp=150)
    t.part("bass", 32, -23, pan=0.0, send=0.08, lp=1500, hp=40)
    t.part("perc", 40, -33, pan=0.08, send=0.2, bank=128, drums=True, lp=9100, hp=45)

    intro = ["Cmaj7", "Fmaj7/C", "Cmaj7", "G7sus"]
    a = ["C", "Am7", "Fmaj7", "G", "Em7", "Am7", "Dm7", "G7sus"]
    a2 = ["C", "Am7", "Fmaj7", "G", "Em7", "A7", "Dm7 G", "C"]
    b = ["Fmaj7", "Em7", "Dm7", "Cmaj7", "Fmaj7", "Fm6", "C/E", "G7sus"]
    whole = intro + a + a2 + b + a2

    head = ("E5:.5 G5:.5 R:.5 A5:.5 G5:1 E5:1 | C5:.5 D5:.5 E5:2 R:1 |"
            "F5:.5 A5:.5 R:.5 C6:.5 A5:1 F5:1 | G5:1.5 D5:1.5 R:1 |")
    tune_a = head + ("E5:.5 G5:.5 R:.5 B5:.5 G5:1 D5:1 | E5:.5 D5:.5 C5:2 R:1 |"
                     "F5:1 E5:.5 D5:.5 A4:1 C5:1 | D5:2.5 R:1.5")
    tune_a2 = head + ("E5:.5 G5:.5 R:.5 B5:.5 G5:1 E5:1 | C#5:1 E5:1 A5:1 G5:1 |"
                      "F5:1 A5:1 G5:1 B4:1 | C5:2.5 R:1.5")
    tune_b = ("A5:2 G5:.5 F5:.5 E5:1 | G5:3 E5:1 | F5:2 E5:.5 D5:.5 C5:1 | E5:3 R:1 |"
              "A5:2 C6:1 A5:1 | Ab5:3 F5:1 | G5:2 E5:1 C5:1 | D5:3 R:1")

    # Intro: harp and piano wake up, the bells hint at the tune.
    t.chart = whole
    t.broken("harp", intro, 0, [0, 1, 2, 3, 4, 5, 4, 2], 0.5, 52, floor=50)
    t.melody("celesta", 2, "E5:.5 G5:.5 R:.5 A5:.5 G5:2 | R:4", 48)
    t.melody("marimba", 4, tune_a, 58, legato=0.9)
    t.melody("celesta", 12, tune_a2, 56)
    t.melody("marimba", 12, tune_a2, 40, octave=-1, legato=0.9)
    t.melody("flute", 20, tune_b, 58, legato=1.04)
    t.melody("clarinet", 20, "C5:4 | B4:4 | A4:4 | G4:2 B4:2 | C5:4 | C5:2 Ab4:2 | G4:4 | A4:2 B4:2", 48, legato=1.05)
    t.melody("vibes", 28, tune_a2, 58)
    t.melody("marimba", 28, tune_a2, 46, octave=-1, legato=0.9)
    t.melody("clarinet", 28, "G4:2 C5:2 | E5:3 C5:1 | A4:2 C5:2 | B4:2 D5:2 | G4:2 B4:2 | A4:2 C#5:2 |"
             "D5:2 B4:2 | G4:2 E4:2", 46, legato=1.05)

    # Felt piano: a relaxed lilt under everything.
    prev = None
    for i, name in enumerate(whole):
        names = name.split()
        for beat, d, v in ((0, 1.4, 50), (1.5, 0.9, 40), (2.5, 1.4, 44)):
            one = names[min(len(names) - 1, int(beat / 4 * len(names)))]
            prev = voicing(chord(one), 55, prev, 3)
            t.roll("piano", i, beat, d, prev, v, spread=0.018)
        t.pedal("piano", i)

    t.basses("bass", whole[:4], 0, [(0, 3.5, "r", 1)], 56)
    t.basses("bass", whole[4:], 4, [(0, 1.3, "r", 1), (1.5, 0.45, "r", 0.6), (2, 1.6, "5", 0.85)], 64)
    t.pads("strings", a2, 12, 42, floor=55)
    t.pads("strings", b, 20, 50, floor=55)
    t.pads("strings", a2, 28, 46, floor=55)
    t.broken("harp", b, 20, [0, 2, 3, 4, 5, 4, 3, 2], 0.5, 50, floor=50)
    t.broken("harp", a2, 12, [None, None, None, None, 2, 3, 4, 5], 0.5, 44, floor=55)
    t.broken("kalimba", a2, 28, [0, None, 2, 3, None, 4, 2, None], 0.5, 48, floor=60, hold=0.9)

    # Light percussion: shaker, side stick, a soft brushed kick.
    for bar in range(4, 36):
        in_b = 20 <= bar < 28
        for k in range(8):
            t.add("perc", bar, k * 0.5, 0.2, 70, (34 if k % 2 else 20) - (6 if in_b else 0))
        t.add("perc", bar, 0, 0.5, 36, 44)
        t.add("perc", bar, 3, 0.3, 37, 30 if in_b else 40)
        if bar >= 12:
            t.add("perc", bar, 1, 0.3, 37, 22)
            t.add("perc", bar, 2.5, 0.5, 36, 30)
        if bar % 8 == 3 and bar > 10:
            t.add("perc", bar, 3.5, 1, 81, 30)
    return t.tidy()


# ---------- 3. Workshop: "Lantern Grotto" (a slow waltz) ----------


def grotto():
    t = Track("grotto", bpm=100, meter=3, n_bars=56, seed=37, reverb=2.1, wet=0.95)
    t.part("vibes", 11, -20, pan=-0.1, send=0.34, lp=6800, hp=150)
    t.part("clarinet", 71, -21, pan=0.14, send=0.36, lp=5800, hp=150)
    t.part("celesta", 8, -23, pan=0.26, send=0.45, lp=7800, hp=250)
    t.part("flute", 73, -27, pan=-0.24, send=0.42, lp=6500, hp=250)
    t.part("guitar", 24, -25, pan=0.3, send=0.28, lp=5800, hp=100)
    t.part("harp", 46, -26, pan=-0.34, send=0.42, lp=7200, hp=80)
    t.part("strings", 49, -28, pan=0.05, send=0.45, lp=4900, hp=150)
    t.part("cello", 42, -27, pan=0.22, send=0.4, lp=4200, hp=70)
    t.part("bass", 32, -23, pan=0.0, send=0.12, lp=1500, hp=40)
    t.part("perc", 40, -35, pan=-0.05, send=0.3, bank=128, drums=True, lp=8400, hp=45)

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
    t.melody("clarinet", 16, tune_b, 62, legato=1.05, shape=16)
    t.melody("celesta", 32, tune_a, 56, shape=16)
    t.melody("vibes", 32, tune_a, 42, octave=-1, shape=16)
    t.melody("flute", 40, "|".join(tune_a.split("|")[8:]), 48, legato=1.04)
    t.melody("celesta", 48, tune_c, 56)
    t.melody("celesta", 7, "R:1 A5:1 C6:1", 38)
    t.melody("celesta", 15, "R:1 A5:1 F5:1", 40)

    # The waltz: bass on one, soft chords on two and three.
    whole = t.chart = a + b + a + c
    prev = None
    for i, name in enumerate(whole):
        prev = voicing(chord(name), 55, prev, 3)
        if i < 48:
            t.roll("guitar", i, 1, 0.9, prev, 46, spread=0.02)
            t.roll("guitar", i, 2, 0.9, prev, 40, spread=0.016)
    t.basses("bass", whole[:48], 0, [(0, 2.2, "r", 1)], 62)
    t.basses("bass", c, 48, [(0, 2.9, "r", 1)], 50)
    t.broken("harp", a, 0, [0, None, 2, None, 3, None], 0.5, 44, floor=50, hold=2.0)
    t.broken("harp", b, 16, [0, 1, 2, 3, 4, 5], 0.5, 46, floor=48, hold=1.8)
    t.broken("harp", a, 32, [0, 2, 3, 4, 3, 2], 0.5, 46, floor=50, hold=1.8)
    t.broken("harp", c, 48, [0, 1, 2, 3, 4, 5], 0.5, 52, floor=50, hold=2.4)
    t.pads("strings", b, 16, 46, floor=55)
    t.pads("strings", a, 32, 44, floor=55)
    t.pads("strings", c, 48, 40, floor=55)
    t.melody("cello", 32, "A3:3 | C4:3 | A3:3 | C4:3 | D4:3 | Bb3:3 | C4:3 | Bb3:3 | C4:3 | E4:3 | D4:3 | F4:3 |"
             "D4:3 | E4:3 | C4:3 | A3:3", 52, legato=1.1, shape=16)
    for bar in range(16, 48):
        t.add("perc", bar, 0, 0.4, 36, 32)
        t.add("perc", bar, 1, 0.2, 70, 28)
        t.add("perc", bar, 2, 0.2, 70, 22)
        if bar >= 32:
            t.add("perc", bar, 2, 0.3, 37, 24)
        if bar % 8 == 7:
            t.add("perc", bar, 2, 1, 81, 24)
    return t.tidy()


# ---------- 4. Gold Fever ----------


def fever():
    t = Track("fever", bpm=112, meter=4, n_bars=24, seed=41, reverb=1.3, wet=0.75)
    t.part("vibes", 11, -20, pan=-0.1, send=0.26, lp=6800, hp=180)
    t.part("marimba", 12, -23, pan=0.26, send=0.2, lp=6800, hp=150)
    t.part("ostinato", 12, -26, pan=-0.3, send=0.2, lp=5500, hp=140)
    t.part("kalimba", 108, -29, pan=0.36, send=0.3, lp=6500, hp=250)
    t.part("flute", 73, -23, pan=0.1, send=0.34, lp=6800, hp=250)
    t.part("pizz", 45, -24, pan=-0.16, send=0.3, lp=6200, hp=130)
    t.part("strings", 48, -27, pan=0.05, send=0.36, lp=5200, hp=160)
    t.part("horn", 60, -27, pan=-0.28, send=0.42, lp=3600, hp=120)
    t.part("bass", 32, -21, pan=0.0, send=0.06, lp=1800, hp=40)
    t.part("perc", 40, -28, pan=0.04, send=0.14, bank=128, drums=True, lp=9800, hp=45)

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
    t.melody("flute", 8, tune_q, 62, legato=1.0)
    t.melody("vibes", 8, tune_q, 46, octave=-1)
    t.melody("vibes", 16, tune_p, 66)
    t.melody("marimba", 16, tune_p, 58, octave=-1, legato=0.9)

    t.broken("ostinato", whole, 0, [0, 2, 1, 3, 2, 4, 3, 1], 0.5, 58, floor=55, hold=0.45)
    t.broken("kalimba", q, 8, [3, None, 4, None, 5, None, 4, None], 0.5, 50, floor=55, hold=0.6)
    prev = None
    for i, name in enumerate(whole):
        names = name.split()
        for beat, v in ((0.5, 46), (1.5, 56), (2.5, 46), (3.5, 58)):
            one = names[min(len(names) - 1, int(beat / 4 * len(names)))]
            prev = voicing(chord(one), 55, prev, 3)
            t.roll("pizz", i, beat, 0.4, prev, v, spread=0.008)
    t.basses("bass", whole, 0, [(0, 0.9, "r", 1), (1, 0.9, "5", 0.8), (2, 0.9, "o", 0.85), (3, 0.45, "5", 0.8),
                                (3.5, 0.45, "r", 0.7)], 70)
    t.pads("strings", q, 8, 48, floor=55)
    t.pads("strings", p, 16, 52, floor=55)
    t.pads("horn", p[:4], 16, 50, floor=50, size=2)
    t.pads("horn", q[4:], 12, 46, floor=50, size=2)
    for bar in range(24):
        for k in range(8):
            t.add("perc", bar, k * 0.5, 0.2, 70, 48 if k % 2 else 30)
        for beat in (0, 2):
            t.add("perc", bar, beat, 0.4, 36, 62)
        t.add("perc", bar, 1, 0.3, 37, 46)
        t.add("perc", bar, 3, 0.3, 37, 52)
        if bar >= 8:
            t.add("perc", bar, 2.5, 0.4, 36, 38)
            for beat in (1, 3):
                t.add("perc", bar, beat, 0.3, 39, 26)
        if bar % 8 == 0:
            t.add("perc", bar, 0, 2, 81, 40)
    return t.tidy()


TRACKS = {"title": title, "bench": bench, "grotto": grotto, "fever": fever}
