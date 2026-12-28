/**
 * The sound palette: stone, wood, brass and crystal, built in layers.
 *
 * Every cue is a small recipe over the recorded stems in src/assets/sfx/ (rendered by
 * sfx/render.py: FluidR3 instruments and synthesised rock, metal and air) plus a little live
 * synthesis. A cue is mixed once into a mono buffer, so playing it costs one source.
 *
 * The cues listed in assets/sfx/takes.ts (the three great openings of the Vault, the dig's stairs and
 * boss) are recorded whole (sfx/vault.py, music/takes.py). Those play once they have been fetched;
 * the recipe here covers for them until then, and wherever files cannot be loaded.
 *
 * Loudness is written down, not left to chance: `lufs` is the loudest 400 ms (K-weighted) the
 * cue should reach at the speaker with the effects slider full. The ladder:
 * ticks, pickups and taps -39 to -34, interface -33 to -30, strikes miss < good < perfect <
 * jackpot, rarities common < rare < epic < mythic, claims and level-ups near the top.
 * The more often a cue fires, the quieter, rounder and more varied it is.
 */
import {
  answers, createBuf, driven, finish, loudness, lowpass, mixSample, noise, partials, tone, type Buf, type LayerOpts,
} from './synth';

/** Rock and hammer; what you get for it; clicks, ticks and pickups; everything with a throat. */
export type BusName = 'blow' | 'reward' | 'small' | 'voice';

export const STEM_NAMES = [
  'crackA', 'crackB', 'crackC', 'break', 'debrisA', 'debrisB', 'thudA', 'thudB', 'thudC',
  'boom', 'whoosh', 'knock', 'coinA', 'coinB', 'anvil', 'shatter', 'fizz', 'blast',
  'sparkle', 'riser', 'celesta72', 'celesta84', 'vibes60', 'harp60', 'harp72', 'marimba72',
  'bell72', 'horns', 'stab', 'choir', 'strings', 'gliss', 'timp', 'roll', 'cymbal',
] as const;

export type StemName = (typeof STEM_NAMES)[number];

export interface CueDef {
  dur: number;
  /** Target loudness at the speaker, LUFS over the loudest 400 ms. */
  lufs: number | readonly number[];
  /** 1 ticks and pickups, 2 small cues, 3 strikes, 4 rewards, 5 celebrations. */
  prio: number;
  /** Seconds the music steps back while this plays. */
  duck?: number;
  /** How far it steps back (music gain while ducked). */
  duckTo?: number;
  /** Legendary and better, or its equal: everything else steps back 14 dB for it. */
  grand?: boolean;
  /** Top-end roll-off in Hz, where it should not be that of its bus (`topOf`). */
  lp?: number;
  bus: BusName;
  /** Number of different takes, to stop repeats sounding mechanical. */
  variants?: number;
  /** A written ladder of takes instead: the caller says which one, and none of them is varied. */
  steps?: number;
  /** The note each take rests on (MIDI): the one that fits the music of the moment is chosen. */
  tones?: readonly number[];
  /** Random playback-rate spread of those takes (default 0.03; small for tuned sounds). */
  jitter?: number;
  render: (b: Buf, v: number) => void;
}

/**
 * The gain between a cue's buffer and the speaker with every slider full: the effects and master
 * gains of sound.ts, and the +2.2 dB make-up gain the Web Audio compressor adds by itself.
 */
export const CHAIN_GAIN = 0.8 * 0.92 * 1.29;

// ---------- Stems ----------

const stems = new Map<StemName, Float32Array>();

/** Hand a decoded stem (mono, RENDER_RATE) to the mixer. */
export function setStem(name: StemName, data: Float32Array): void {
  // Decoders pad the start of an MP3: cut the silence so hits land on time.
  let from = 0;
  while (from < data.length - 1 && Math.abs(data[from]!) < 0.004) from++;
  stems.set(name, data.subarray(Math.max(0, from - 24)));
}

export const stemCount = (): number => stems.size;

// ---------- Layer helpers ----------

/** A stem, moved by `semi` semitones. A stem that has not decoded yet is simply left out. */
function s(b: Buf, name: StemName, t: number, amp: number, semi = 0, o?: LayerOpts): void {
  const data = stems.get(name);
  if (data) mixSample(b, data, t, amp, Math.pow(2, semi / 12), o);
}

const ZONES = {
  celesta: [['celesta72', 72], ['celesta84', 84]],
  harp: [['harp60', 60], ['harp72', 72]],
  vibes: [['vibes60', 60]],
  marimba: [['marimba72', 72]],
  bell: [['bell72', 72]],
} as const satisfies Record<string, ReadonlyArray<readonly [StemName, number]>>;

type Inst = keyof typeof ZONES;

/** A note of a tuned stem (MIDI number). */
function note(b: Buf, inst: Inst, midi: number, t: number, amp: number, o?: LayerOpts): void {
  let best: readonly [StemName, number] = ZONES[inst][0];
  for (const zone of ZONES[inst]) if (Math.abs(midi - zone[1]) < Math.abs(midi - best[1])) best = zone;
  s(b, best[0], t, amp, midi - best[1], o);
}

/** A run of notes, `step` seconds apart. */
function run(b: Buf, inst: Inst, t: number, midis: number[], step: number, amp: number, o?: LayerOpts): void {
  midis.forEach((m, i) => note(b, inst, m, t + i * step, amp, o));
}

/** A spill of coins that thins out. */
function coins(b: Buf, t: number, amp: number, count: number, spread: number): void {
  for (let i = 0; i < count; i++) {
    const at = t + Math.pow(i / count, 1.4) * spread + b.rand() * 0.025;
    s(b, b.rand() < 0.5 ? 'coinA' : 'coinB', at, amp * (1 - (i / count) * 0.55) * (0.6 + b.rand() * 0.4),
      -3 + b.rand() * 6);
  }
}

/** Ratchet clicks that speed up then settle. */
function ratchet(b: Buf, t: number, count: number, amp: number, gap = 0.045, accel = 0.9): void {
  let at = t;
  let g = gap;
  for (let i = 0; i < count; i++) {
    s(b, 'knock', at, amp * (0.6 + b.rand() * 0.4), 9 + (i % 2) * 4, { dur: 0.05 });
    noise(b, at, amp * 0.5, { type: 'bp', f: 2100 + (i % 2) * 700, q: 4, tau: 0.004 });
    at += g;
    g *= accel;
  }
}

const CRACKS = ['crackA', 'crackB', 'crackC'] as const;
const THUDS = ['thudA', 'thudB', 'thudC'] as const;
const crackOf = (v: number): StemName => CRACKS[v % 3]!;
const thudOf = (v: number): StemName => THUDS[v % 3]!;

// MIDI note numbers (the game and its music live in C and F major).
const C4 = 60, E4 = 64, G4 = 67, A4 = 69;
const C5 = 72, D5 = 74, E5 = 76, F5 = 77, G5 = 79, A5 = 81;
const C6 = 84, D6 = 86, E6 = 88, F6 = 89, FS6 = 90, G6 = 91, A6 = 93, C7 = 96;
const D4 = 62, F4 = 65;

/** The pentatonic stairs a frenzy climbs: twelve steps, then it holds. */
const STAIRS = [C5, D5, E5, G5, A5, C6, D6, E6, G6, A6, C7, C7 + 2, C7 + 4];

/** A throat of stone: rough low noise that opens and closes, over a sagging drone. */
function roar(b: Buf, t: number, dur: number, amp: number, pitch = 58): void {
  noise(b, t, amp, { type: 'bp', f: 170, to: 330, q: 1.3, a: dur * 0.3, tau: dur * 0.35, dur, am: [23, 0.55] });
  noise(b, t + 0.05, amp * 0.55, { type: 'bp', f: 620, to: 380, q: 1.6, a: dur * 0.25, tau: dur * 0.3, dur: dur * 0.9, am: [31, 0.6] });
  for (const [k, a] of [[1, 0.5], [2.02, 0.4], [3.01, 0.26], [4.03, 0.16]] as const) {
    tone(b, t, pitch * k, amp * a, { to: pitch * k * 0.72, glide: dur, a: dur * 0.2, tau: dur * 0.4, dur, shape: 'tri', am: [23, 0.4] });
  }
}

/** The big drum of the Titan fights. */
function drum(b: Buf, t: number, amp: number, semi = 0): void {
  s(b, 'timp', t, amp, semi);
  s(b, 'thudB', t, amp * 0.9, -4 + semi / 2);
  s(b, 'boom', t, amp * 0.4, 2 + semi / 2, { dur: 0.5 });
}

const hz = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

/** A deep thump that swells just behind a crack, with overtones that small speakers can carry. */
function thump(b: Buf, t: number, amp: number, f: number, a = 0.01): void {
  tone(b, t, f * 2.2, amp * 0.8, { to: f, glide: 0.1, a, tau: 0.12, dur: 0.6 });
  tone(b, t, f * 4, amp * 0.8, { to: f * 2, glide: 0.09, a, tau: 0.1, dur: 0.5, shape: 'tri' });
  tone(b, t, f * 6.4, amp * 0.4, { to: f * 3.6, glide: 0.08, a: a * 0.7, tau: 0.06, dur: 0.3, shape: 'tri' });
  s(b, 'thudB', t, amp * 0.4, -6, { a });
}

/** Struck crystal: a few glassy overtones, the lowest two beating slowly against each other. */
function ring(b: Buf, t: number, midi: number, amp: number, tau: number): void {
  partials(b, t, hz(midi), amp, [
    [1, 1, tau], [1.004, 0.6, tau * 1.1], [2.32, 0.34, tau * 0.55], [4.25, 0.14, tau * 0.25],
  ], 0.004);
}

// ---------- Struck and bowed things, made here so that they sound the same without a single file ----------

/** No take of a blow at the pitch of another: ratios that make no tune with each other. */
const TAKE_PITCH = [1, 0.945, 1.062, 0.973, 1.115, 0.905];

/** Contact: a few milliseconds of edge between 2.5 and 6 kHz. */
function snap(b: Buf, t: number, amp: number, k: number): void {
  noise(b, t, amp * 1.3, { type: 'bp', f: Math.min(5600, 3500 * k), q: 0.9, a: 0.0003, tau: 0.0048 });
  noise(b, t, amp * 0.8, { type: 'bp', f: Math.min(9000, 6200 * k), q: 1, a: 0.0002, tau: 0.0018 });
  noise(b, t + 0.003, amp * 0.5, { type: 'bp', f: 2300 * k, q: 1.2, a: 0.0005, tau: 0.008 });
}

/** The body of a stone: four modes, rough rather than sung, gone within a tenth of a second. `long` stretches them. */
function stone(b: Buf, t: number, amp: number, k: number, long: number): void {
  for (const [f, a, tau] of [[420, 0.62, 0.04], [680, 0.7, 0.032], [1050, 0.6, 0.024], [1600, 0.42, 0.016]] as const) {
    const at = f * k * (0.96 + b.rand() * 0.08);
    tone(b, t, at * 1.05, amp * a * 0.62, { to: at, glide: 0.02, a: 0.0008, tau: tau * long });
    noise(b, t, amp * a * 1.5, { type: 'bp', f: at, q: 5, a: 0.0008, tau: tau * long * 0.8 });
  }
}

/** Fracture: tiny breaks, thick at first and thinning out. */
function grains(b: Buf, t: number, amp: number, count: number, spread: number, k: number): void {
  for (let i = 0; i < count; i++) {
    const u = b.rand() * b.rand();
    const f = (1100 + b.rand() * b.rand() * 5200) * k;
    noise(b, t + u * spread, amp * (0.3 + b.rand() * 0.7) * (1 - u * 0.6), { type: 'bp', f, q: 3.5, a: 0.0003, tau: 0.0012 + b.rand() * 0.004 });
  }
}

/** Walnut: a round knock without a note. */
function wood(b: Buf, t: number, amp: number, f: number, tau: number): void {
  tone(b, t, f * 1.06, amp, { to: f, glide: 0.015, a: 0.0012, tau });
  partials(b, t, f, amp, [[2.57, 0.34, tau * 0.5], [4.1, 0.13, tau * 0.3]], 0.0008);
  noise(b, t, amp * 0.5, { type: 'bp', f: f * 1.9, q: 1.1, a: 0.0006, tau: tau * 0.3 });
}

/** A piece of brass struck: detents, stamps, latches. */
function brass(b: Buf, t: number, f: number, amp: number, tau: number): void {
  partials(b, t, f, amp, [[1, 1, tau], [1.51, 0.6, tau * 0.8], [2.32, 0.45, tau * 0.6], [3.18, 0.26, tau * 0.45]], 0.0006);
}

/** The five modes of a coin. */
function disc(b: Buf, t: number, f: number, amp: number, long = 1): void {
  partials(b, t, f, amp, [
    [1, 1, 0.024 * long], [1.47, 0.62, 0.021 * long], [2.09, 0.46, 0.017 * long], [2.56, 0.32, 0.014 * long], [3.4, 0.2, 0.01 * long],
  ], 0.0006);
}

/** The anvil, tuned. */
function anvil(b: Buf, t: number, midi: number, amp: number, dur: number): void {
  s(b, 'anvil', t, amp, midi - 76.8, { dur });
}

/** A fingernail on a glass: a tick, then the glass. */
function tap(b: Buf, t: number, midi: number, amp: number, tau: number): void {
  noise(b, t, amp * 0.55, { type: 'bp', f: 5200, q: 1.2, a: 0.0002, tau: 0.0018 });
  partials(b, t, hz(midi), amp, [[1, 1, tau], [1.005, 0.45, tau * 1.1], [2.32, 0.55, tau * 0.7], [4.25, 0.4, tau * 0.4], [6.63, 0.26, tau * 0.25]], 0.0008);
}

/** A wet finger round the rim: it takes its time to speak, breathes a little, and never decays while it is rubbed. */
function bowed(b: Buf, t: number, midi: number, amp: number, dur: number, a: number): void {
  const f = hz(midi);
  const o = { a, tau: dur * 0.42, dur };
  tone(b, t, f, amp * 0.6, { ...o, vib: [4.6, 0.0016] });
  tone(b, t, f * 1.0035, amp * 0.4, { ...o, vib: [3.7, 0.0012] });
  tone(b, t, f * 2.003, amp * 0.24, o);
  tone(b, t, f * 3.01, amp * 0.15, { ...o, a: a * 1.4 });
  tone(b, t, f * 5.42, amp * 0.1, { ...o, a: a * 0.6, tau: dur * 0.2 });
  // The skin catching on the glass.
  noise(b, t, amp * 0.3, { type: 'bp', f: f * 2, q: 7, a: a * 0.8, tau: dur * 0.2, dur: dur * 0.8, am: [23, 0.5] });
  noise(b, t, amp * 0.09, { type: 'hp', f: 5200, q: 0.7, a: a * 0.7, tau: dur * 0.12, dur: dur * 0.5 });
}

/** Every act at a bench begins alike: the lever, its ratchet, and at 140 ms the brass stamp. What answers is the difference. */
function lever(b: Buf, amp: number): void {
  wood(b, 0, 0.5 * amp, 430, 0.02);
  for (let i = 0; i < 4; i++) brass(b, 0.03 + i * 0.026, 1500 + i * 130, 0.16 * amp, 0.008);
  driven(b, 0.14, 195, 0.55 * amp, 0.04);
  brass(b, 0.14, 784, 0.42 * amp, 0.05);
  noise(b, 0.14, 0.4 * amp, { type: 'bp', f: 2900, q: 1, tau: 0.006 });
}

/** Two lips and a breath: a note that slides into place. */
function whistle(b: Buf, t: number, midi: number, amp: number, dur: number): void {
  const f = hz(midi);
  tone(b, t, f * 0.94, amp, { to: f, glide: 0.05, a: 0.025, tau: dur * 0.6, dur, vib: [5.6, 0.006] });
  tone(b, t, f * 1.88, amp * 0.12, { to: f * 2, glide: 0.05, a: 0.03, tau: dur * 0.4, dur });
  noise(b, t, amp * 0.3, { type: 'bp', f, q: 9, a: 0.02, tau: dur * 0.5, dur });
}

/** Paper: a dry sweep with a grain in it. */
function paper(b: Buf, t: number, amp: number, dur: number, from: number, to: number): void {
  noise(b, t, amp, { type: 'bp', f: from, to, q: 0.8, a: dur * 0.45, tau: dur * 0.3, dur, am: [61, 0.55] });
  for (let i = 0; i < 9; i++) noise(b, t + b.rand() * dur * 0.9, amp * (0.3 + b.rand() * 0.5), { type: 'bp', f: 1800 + b.rand() * 2600, q: 2.5, a: 0.0004, tau: 0.002 });
}

/** A drop falling into still water. */
function drop(b: Buf, t: number, f: number, amp: number): void {
  noise(b, t, amp * 0.4, { type: 'bp', f: 3200, q: 1, a: 0.0004, tau: 0.003 });
  tone(b, t, f * 1.5, amp * 0.5, { to: f * 0.9, glide: 0.018, a: 0.0008, tau: 0.012 });
  tone(b, t + 0.022, f * 0.8, amp, { to: f * 1.9, glide: 0.07, a: 0.004, tau: 0.03 });
}

/** What a hammer in a skin is made of, as one short stamp: wood, glass, metal, stone, beast, star. */
function matter(b: Buf, t: number, kind: number, amp: number): void {
  if (kind === 0) {
    wood(b, t, amp, 620, 0.03);
    wood(b, t + 0.012, amp * 0.5, 940, 0.02);
  } else if (kind === 1) tap(b, t, G6, amp, 0.11);
  else if (kind === 2) {
    brass(b, t, 1318, amp * 0.7, 0.1);
    noise(b, t, amp * 0.4, { type: 'bp', f: 4200, q: 1, tau: 0.004 });
  } else if (kind === 3) {
    stone(b, t, amp, 1.25, 1);
    grains(b, t + 0.01, amp * 0.5, 12, 0.12, 1);
  } else if (kind === 4) {
    // A short breath through teeth, and claws on the bench.
    noise(b, t, amp, { type: 'bp', f: 520, to: 340, q: 2.2, a: 0.012, tau: 0.045, dur: 0.2, am: [38, 0.8] });
    noise(b, t, amp * 0.6, { type: 'bp', f: 1500, to: 900, q: 2, a: 0.01, tau: 0.04, dur: 0.18, am: [38, 0.8] });
    for (let i = 0; i < 3; i++) wood(b, t + i * 0.018, amp * 0.34, 1500 + i * 210, 0.006);
  } else [C7, C7 + 7, C7 + 12].forEach((m, i) => tone(b, t + i * 0.045, hz(m), amp * (0.5 - i * 0.1), { a: 0.002, tau: 0.06 + i * 0.03 }));
}

/** Every place's first chord. */
const PLACE_CHORDS = [
  [C5, E5, G5, C6], [D4, A4, D5, F5], [E4, G4, C5, E5], [F4, C5, E5, A5], [A5, C6, E6, A6],
  [D4, F4, A4, D5], [F4, A4, C5, F5], [G5, C6, D6, G6], [F5, G5, C6, E6],
];

// ---------- Cue table ----------

function ladder(midi: number): CueDef {
  return {
    dur: 0.8, lufs: -27, prio: 3, bus: 'reward', lp: 5000,
    render: (b) => {
      note(b, 'celesta', midi, 0, 1, { dur: 0.75 });
      note(b, 'harp', midi - 12, 0, 0.45, { dur: 0.6 });
      note(b, 'celesta', midi + 12, 0.045, 0.14, { dur: 0.4 });
    },
  };
}

/** Air round a hammer's head: `k` its pitch, `len` how long the gust is. It passes 30 ms after the start. */
function whoosh(k: number, len: number, lufs: number): CueDef {
  return {
    dur: len + 0.1, lufs, prio: 2, bus: 'blow', variants: 5, lp: 6500, jitter: 0.03,
    render: (b, v) => {
      const f = k * TAKE_PITCH[v]!;
      noise(b, 0, 1, { type: 'bp', f: 620 * f, to: 1900 * f, q: 1.3, a: 0.03, tau: len * 0.32, dur: len });
      noise(b, 0.008, 0.45, { type: 'bp', f: 2600 * f, to: 1300 * f, q: 1.1, a: 0.022, tau: len * 0.2, dur: len });
      if (k < 1) tone(b, 0, 150, 0.16, { to: 105, glide: len, a: 0.04, tau: len * 0.4, dur: len, shape: 'tri' });
    },
  };
}

export const CUES = {
  // ----- Interface -----
  // Wood and brass. What only answers a finger stays small, under 6 kHz and at most 0.25 s.
  uiTap: {
    dur: 0.12, lufs: -36, prio: 2, bus: 'small', variants: 5,
    render: (b, v) => {
      const k = [1, 1.09, 0.93, 1.16, 1.03][v % 5]!;
      wood(b, 0, 0.8, 760 * k, 0.014);
      noise(b, 0, 0.95, { type: 'bp', f: 3700 * k, q: 1, a: 0.0004, tau: 0.003 });
    },
  },
  /** The big chunky button: body, knock and a tiny upward bounce. */
  uiPress: {
    dur: 0.26, lufs: -30, prio: 3, bus: 'small', variants: 5,
    render: (b, v) => {
      const k = [1, 1.06, 0.95, 1.1, 0.98][v % 5]!;
      driven(b, 0, 190 * k, 0.35, 0.022);
      wood(b, 0, 0.8, 470 * k, 0.024);
      noise(b, 0, 0.4, { type: 'bp', f: 3000 * k, q: 1.1, a: 0.0005, tau: 0.004 });
      wood(b, 0.052, 0.26, 700 * k, 0.014);
    },
  },
  /** A drawer slides out and meets its brass stop. */
  uiOpen: {
    dur: 0.3, lufs: -30, prio: 2, bus: 'small', variants: 2,
    render: (b, v) => {
      noise(b, 0, 0.5, { type: 'bp', f: 620, to: 1500, q: 1.1, a: 0.07, tau: 0.045, dur: 0.15, am: [70, 0.35] });
      wood(b, 0.12, 0.7, 560 + v * 40, 0.016);
      brass(b, 0.122, 1568 + v * 90, 0.2, 0.026);
    },
  },
  /** And back in: wood against wood. */
  uiClose: {
    dur: 0.28, lufs: -31, prio: 2, bus: 'small', variants: 2,
    render: (b, v) => {
      noise(b, 0, 0.5, { type: 'bp', f: 1400, to: 560, q: 1.1, a: 0.03, tau: 0.05, dur: 0.12, am: [70, 0.35] });
      wood(b, 0.095, 0.9, 410 + v * 24, 0.022);
      driven(b, 0.095, 170, 0.22, 0.016);
    },
  },
  uiTick: {
    dur: 0.06, lufs: -37, prio: 1, bus: 'small', variants: 5,
    render: (b, v) => {
      const k = [1, 1.05, 0.96, 1.08, 0.93][v % 5]!;
      brass(b, 0, 1900 * k, 0.4, 0.008);
      noise(b, 0, 0.4, { type: 'bp', f: 3400 * k, q: 1.6, a: 0.0003, tau: 0.002 });
    },
  },
  /** A drawer's label turned over: a small brass detent on wood. */
  tabTick: {
    dur: 0.08, lufs: -34, prio: 2, bus: 'small', variants: 5,
    render: (b, v) => {
      const k = [1, 1.06, 0.95, 1.1, 0.98][v % 5]!;
      brass(b, 0, 1480 * k, 0.4, 0.01);
      wood(b, 0.002, 0.5, 660 * k, 0.01);
    },
  },
  /** Number wheels run and slow down: soft clicks, the last one a detent. */
  countUp: {
    dur: 1.0, lufs: -32, prio: 2, bus: 'small',
    render: (b) => {
      for (let i = 0, at = 0, gap = 0.026; i < 17; i++, at += gap, gap *= 1.09) {
        const last = i === 16;
        wood(b, at, last ? 0.8 : 0.34 + i * 0.012, last ? 560 : 880 - i * 9, last ? 0.018 : 0.006);
        brass(b, at, last ? 1318 : 1900 + (i % 2) * 180, last ? 0.34 : 0.14, last ? 0.04 : 0.006);
      }
    },
  },
  /** A leaf of the book: it lifts, bends, and lies down. */
  pageTurn: {
    dur: 0.5, lufs: -30, prio: 2, bus: 'small', variants: 3,
    render: (b, v) => {
      const k = [1, 1.08, 0.94][v % 3]!;
      paper(b, 0, 0.5, 0.13, 1500 * k, 3200 * k);
      paper(b, 0.13, 0.6, 0.2, 3300 * k, 1200 * k);
      wood(b, 0.31, 0.3, 300 * k, 0.016);
      noise(b, 0.31, 0.3, { type: 'bp', f: 1100, q: 0.9, tau: 0.01 });
    },
  },
  /** A brass padlock springs, swings on its hasp, and rings on the table. */
  padlock: {
    dur: 1.0, lufs: -21, prio: 3, bus: 'small', steps: 3, lp: 9000,
    render: (b, v) => {
      const k = Math.pow(2, [0, 2, 5][v]! / 12);
      brass(b, 0, 1046 * k, 0.6, 0.035);
      driven(b, 0, 215, 0.4, 0.025);
      noise(b, 0, 0.5, { type: 'bp', f: 3200, q: 1.2, tau: 0.004 });
      noise(b, 0.05, 0.12, { type: 'bp', f: 1500, to: 2300, q: 3, a: 0.04, tau: 0.03, dur: 0.12, am: [48, 0.8] });
      for (const [at, a] of [[0.3, 0.6], [0.39, 0.32], [0.45, 0.18], [0.49, 0.1]] as const) {
        wood(b, at, a * 0.7, 340, 0.02);
        brass(b, at, 784 * k, a * 0.8, 0.11);
      }
    },
  },
  /** String snaps, the paper opens at 200 ms, the lid is up at 500. */
  parcel: {
    dur: 1.0, lufs: -23, prio: 3, bus: 'small', lp: 9000,
    render: (b) => {
      tone(b, 0, 260, 0.3, { to: 520, glide: 0.06, a: 0.01, tau: 0.03, dur: 0.07, shape: 'tri' });
      noise(b, 0.06, 0.8, { type: 'bp', f: 2600, q: 0.9, a: 0.0004, tau: 0.007 });
      tone(b, 0.06, 390, 0.4, { to: 210, glide: 0.09, a: 0.001, tau: 0.03 });
      paper(b, 0.2, 0.8, 0.16, 1300, 3400);
      paper(b, 0.35, 0.6, 0.16, 2900, 1700);
      wood(b, 0.5, 0.7, 330, 0.03);
      driven(b, 0.5, 180, 0.3, 0.03);
      note(b, 'harp', C5, 0.52, 0.3, { dur: 0.45 });
      note(b, 'harp', G5, 0.58, 0.3, { dur: 0.4 });
    },
  },
  /** One stone further down the road. */
  roadStep: {
    dur: 0.4, lufs: -26, prio: 3, bus: 'small', variants: 4, lp: 7000,
    render: (b, v) => {
      const k = [1, 1.07, 0.94, 1.12][v % 4]!;
      driven(b, 0, 185 * k, 0.4, 0.028);
      stone(b, 0, 0.8, 0.9 * k, 1);
      grains(b, 0.02, 0.4, 12, 0.14, 0.8);
      stone(b, 0.085, 0.24, 1.25 * k, 0.7);
    },
  },
  /** Wax, and the brass that is pressed into it and pulled away. */
  roadStamp: {
    dur: 0.9, lufs: -20, prio: 4, bus: 'reward',
    render: (b) => {
      driven(b, 0, 172, 0.7, 0.045);
      wood(b, 0, 0.5, 300, 0.03);
      noise(b, 0.01, 0.3, { type: 'bp', f: 650, to: 380, q: 1.2, a: 0.02, tau: 0.05, dur: 0.2 });
      noise(b, 0.23, 0.16, { type: 'bp', f: 900, to: 2300, q: 2.5, a: 0.03, tau: 0.02, dur: 0.07 });
      brass(b, 0.28, 1046, 0.4, 0.14);
      note(b, 'vibes', C5, 0.28, 0.34, { dur: 0.6 });
      note(b, 'vibes', G5, 0.28, 0.26, { dur: 0.6 });
    },
  },
  /** The seal of a whole place: it comes down once, and the horns stand up. */
  placeSeal: {
    dur: 2.6, lufs: -15.5, prio: 5, bus: 'reward', duck: 1.8, duckTo: 0.3,
    render: (b) => {
      noise(b, 0, 0.16, { type: 'bp', f: 500, to: 1300, q: 1, a: 0.12, tau: 0.02, dur: 0.16 });
      driven(b, 0.16, 140, 0.9, 0.09, 3);
      wood(b, 0.16, 0.6, 260, 0.04);
      anvil(b, 0.16, F5 - 12, 0.4, 1.2);
      noise(b, 0.18, 0.22, { type: 'bp', f: 600, to: 340, q: 1.2, a: 0.02, tau: 0.07, dur: 0.3 });
      noise(b, 0.44, 0.14, { type: 'bp', f: 900, to: 2300, q: 2.5, a: 0.03, tau: 0.03, dur: 0.09 });
      s(b, 'horns', 0.52, 0.9, -7, { a: 0.02 });
      s(b, 'horns', 1.12, 0.8, 0, { a: 0.1 });
      note(b, 'vibes', C5, 1.12, 0.4);
    },
  },
  /** A tutorial step done. */
  step: {
    dur: 0.8, lufs: -26, prio: 3, bus: 'small',
    render: (b) => {
      note(b, 'marimba', G5, 0, 0.7);
      note(b, 'marimba', C6, 0.09, 0.8);
      note(b, 'celesta', C6, 0.09, 0.4);
      s(b, 'sparkle', 0.12, 0.1, 0, { dur: 0.45 });
    },
  },
  /** One reward card landing (the player climbs a chord by pitching this up). */
  reward: {
    dur: 0.8, lufs: -23, prio: 4, bus: 'reward',
    render: (b) => {
      noise(b, 0, 0.3, { type: 'bp', f: 1500, to: 700, q: 1, a: 0.02, tau: 0.02, dur: 0.07 });
      wood(b, 0.03, 0.7, 430, 0.024);
      note(b, 'vibes', C5, 0.035, 0.6, { dur: 0.7 });
      note(b, 'vibes', E5, 0.035, 0.35, { dur: 0.6 });
      tap(b, 0.09, C6, 0.3, 0.08);
    },
  },

  // ----- Cinematic -----
  introRise: {
    dur: 3.0, lufs: -17, prio: 5, bus: 'reward', duck: 3.2,
    render: (b) => {
      s(b, 'riser', 0, 0.9);
      s(b, 'strings', 0.5, 0.18, -5, { a: 1.2, dur: 2.4 });
      s(b, 'cymbal', 1.45, 0.28);
      s(b, 'roll', 1.85, 0.28, 0, { a: 0.5 });
    },
  },
  /** The film opens outdoors: a low wind, a few crickets and one far-off warm note. */
  introDusk: {
    dur: 3.1, lufs: -32, prio: 3, bus: 'reward',
    render: (b) => {
      noise(b, 0, 0.5, { type: 'lp', f: 380, to: 620, q: 0.8, a: 1.1, tau: 0.7, dur: 3.1, am: [0.45, 0.45] });
      for (const [at, f] of [[0.35, 4200], [0.95, 4650], [1.5, 4200], [2.15, 4650]] as const) {
        tone(b, at, f, 0.035, { a: 0.02, tau: 0.09, dur: 0.24, am: [31, 1] });
      }
      s(b, 'choir', 0.2, 0.16, -5, { a: 1.2, dur: 2.7 });
      note(b, 'vibes', G4, 0.9, 0.14);
    },
  },
  /** Rushing in, then light: the flash lands 0.35 s after the cue starts. */
  introFlash: {
    dur: 1.4, lufs: -21, prio: 4, bus: 'blow',
    render: (b) => {
      noise(b, 0, 0.6, { type: 'bp', f: 280, to: 5200, q: 1.1, a: 0.34, tau: 0.05, dur: 0.6 });
      s(b, 'whoosh', 0.1, 0.5, -3);
      s(b, 'thudB', 0.35, 0.45, -5);
      s(b, 'sparkle', 0.35, 0.4);
      note(b, 'celesta', C7, 0.36, 0.2);
      note(b, 'celesta', G6, 0.39, 0.22);
    },
  },
  /** The workshop opening up: air moving aside and a quiet run up the harp. */
  introSweep: {
    dur: 1.2, lufs: -27, prio: 3, bus: 'reward',
    render: (b) => {
      noise(b, 0, 0.3, { type: 'bp', f: 500, to: 2400, q: 0.9, a: 0.3, tau: 0.14, dur: 0.9 });
      s(b, 'whoosh', 0.05, 0.35, -6);
      run(b, 'harp', 0.12, [C5, E5, G5, A5, C6], 0.07, 0.3);
    },
  },
  introImpact: {
    dur: 2.6, lufs: -13, prio: 5, bus: 'reward', duck: 2.4,
    render: (b) => {
      // The hammer lands on the first geode: rock first, then horns over it, for a title.
      snap(b, 0, 1, 0.9);
      stone(b, 0, 1, 0.66, 2);
      stone(b, 0.05, 0.6, 0.95, 1.2);
      driven(b, 0, 158, 0.9, 0.08, 3.2);
      s(b, 'boom', 0, 0.4);
      s(b, 'break', 0.01, 0.6, -2);
      grains(b, 0.05, 0.5, 50, 0.8, 0.8);
      s(b, 'debrisB', 0.12, 0.6, -2);
      s(b, 'horns', 0.16, 0.6, 0, { a: 0.06 });
      s(b, 'timp', 0.16, 0.4);
      answers(b, 0.8);
    },
  },
  logo: {
    dur: 2.6, lufs: -16, prio: 5, bus: 'reward', duck: 2,
    render: (b) => {
      // The motif the whole game keeps: C, F, G, A, on harp and glass.
      [C5, F5, G5, A5].forEach((m, i) => {
        const at = [0, 0.18, 0.36, 0.5][i]!;
        note(b, 'harp', m, at, 0.6 + i * 0.08);
        note(b, 'harp', m - 12, at, 0.35);
        tap(b, at, m + 12, 0.2 + i * 0.05, 0.1);
      });
      bowed(b, 0.5, A5, 0.4, 2.0, 0.1);
      bowed(b, 0.56, F5, 0.28, 1.9, 0.14);
      note(b, 'vibes', F4, 0.5, 0.4);
    },
  },
  /** Two muted knocks on wood: "not yet", never a buzzer. */
  denied: {
    dur: 0.26, lufs: -29, prio: 2, bus: 'small', variants: 3, lp: 4000,
    render: (b, v) => {
      const k = [1, 1.03, 0.97][v % 3]!;
      for (const [at, f, a] of [[0, 380, 0.8], [0.1, 300, 0.7]] as const) {
        wood(b, at, a, f * k, 0.02);
        tone(b, at, f * 2 * k, a * 0.3, { a: 0.002, tau: 0.015 });
        noise(b, at, a * 0.2, { type: 'bp', f: 1700, q: 1, tau: 0.004 });
      }
    },
  },
  claim: {
    dur: 1.1, lufs: -19.5, prio: 4, bus: 'reward', variants: 2, jitter: 0.004,
    render: (b, v) => {
      // Coins run together and end on the root.
      wood(b, 0, 0.3, 520, 0.018);
      run(b, 'harp', 0.015, v ? [E5, G5, A5, C6] : [G5, A5, C6, G6], 0.055, 0.42, { dur: 0.5 });
      [G6, A6, C7, C7].forEach((m, i) => disc(b, 0.02 + i * 0.055, hz(m), 0.16));
      note(b, 'celesta', C6, 0.185, 0.55, { dur: 0.7 });
      note(b, 'vibes', C5, 0.185, 0.4, { dur: 0.7 });
    },
  },
  /** The lever, its ratchet, the brass stamp, and the price on the counter: the main act, so louder than a claim. */
  buy: {
    dur: 0.7, lufs: -17.5, prio: 3, bus: 'small', lp: 9000,
    render: (b) => {
      lever(b, 1);
      disc(b, 0.2, 2093, 0.24);
      disc(b, 0.26, 2637, 0.2);
    },
  },
  celebrate: {
    dur: 1.6, lufs: -18, prio: 4, bus: 'reward',
    render: (b) => {
      run(b, 'harp', 0, [C5, E5, G5, C6], 0.075, 0.55);
      run(b, 'celesta', 0.02, [C5, E5, G5, C6], 0.075, 0.35);
      note(b, 'celesta', G6, 0.32, 0.32);
      s(b, 'strings', 0.2, 0.35, 0, { a: 0.1, dur: 1.3 });
      s(b, 'sparkle', 0.28, 0.24);
    },
  },

  /** A fresh rock dropping onto the bench: stone on wood, and one small hop. */
  thud: {
    dur: 0.45, lufs: -28, prio: 2, bus: 'blow', variants: 5, lp: 7000, jitter: 0.03,
    render: (b, v) => {
      const k = TAKE_PITCH[v]!;
      driven(b, 0, 205 * k, 0.5, 0.03);
      stone(b, 0, 0.75, 0.78 * k, 0.8);
      wood(b, 0.002, 0.45, 330 * k, 0.03);
      stone(b, 0.105 + b.rand() * 0.02, 0.16, 1.05 * k, 0.5);
      s(b, 'debrisA', 0.03, 0.2, v - 2, { dur: 0.25 });
      answers(b, 0.6);
    },
  },
  /** A plank and a slab: the bench jumps and the tools on it rattle. */
  megaThud: {
    dur: 1.3, lufs: -16, prio: 5, bus: 'blow', duck: 0.7, duckTo: 0.4,
    render: (b) => {
      stone(b, 0, 1.4, 0.75, 2.2);
      wood(b, 0.004, 1.1, 390, 0.05);
      driven(b, 0, 205, 0.8, 0.07, 3.4);
      tone(b, 0, 84, 0.2, { to: 50, glide: 0.14, a: 0.005, tau: 0.09 });
      stone(b, 0.21, 0.35, 0.7, 1.4);
      wood(b, 0.21, 0.4, 240, 0.04);
      for (const [at, f] of [[0.16, 1760], [0.23, 2350], [0.29, 1480], [0.38, 1980], [0.5, 2350]] as const) brass(b, at, f, 0.13, 0.03);
      s(b, 'debrisB', 0.1, 0.24, -3, { dur: 0.4 });
      answers(b, 0.9);
    },
  },
  spawnRare: {
    dur: 1.0, lufs: -27, prio: 2, bus: 'small',
    render: (b) => {
      note(b, 'celesta', E6, 0, 0.45, { a: 0.008, dur: 0.8 });
      note(b, 'celesta', A6, 0.1, 0.5, { a: 0.008, dur: 0.8 });
      s(b, 'sparkle', 0.12, 0.18, 0, { dur: 0.7 });
    },
  },
  spawnEpic: {
    dur: 1.7, lufs: -23, prio: 4, bus: 'reward',
    render: (b) => {
      // Three glasses rubbed at once behind the stone.
      bowed(b, 0, A4, 0.4, 1.5, 0.4);
      bowed(b, 0.12, E5, 0.36, 1.45, 0.4);
      bowed(b, 0.24, C6, 0.26, 1.4, 0.4);
      s(b, 'sparkle', 0.5, 0.14, -5, { dur: 1 });
    },
  },
  spawnMythic: {
    dur: 2.4, lufs: -18, prio: 5, bus: 'reward', grand: true, duck: 1.8, duckTo: 0.28,
    render: (b) => {
      // A swell drawn in, then one deep bell under a string that will not settle.
      s(b, 'cymbal', 0, 0.35, 0, { from: 1.02 });
      partials(b, 0.44, hz(C4), 0.6, [[0.5, 0.7, 0.8], [1, 1, 0.7], [1.19, 0.6, 0.5], [1.5, 0.4, 0.4], [2, 0.5, 0.35], [2.66, 0.3, 0.2], [4.2, 0.2, 0.1]], 0.002);
      driven(b, 0.44, 131, 0.5, 0.12);
      for (const m of [G5, G5 + 0.12]) tone(b, 0.6, hz(m), 0.1, { a: 0.6, tau: 0.6, dur: 1.7, am: [9, 0.7], shape: 'tri' });
    },
  },
  spawnGold: {
    dur: 2.2, lufs: -17, prio: 5, bus: 'reward', duck: 1.6, duckTo: 0.3,
    render: (b) => {
      // A great coin set spinning on the bench: faster and lower until it lies still.
      let at = 0;
      for (let i = 0; at < 1.25; i++) {
        disc(b, at, 1175 * (i % 2 ? 1.006 : 1), 0.34 - at * 0.1, 1.5);
        disc(b, at, 2637 * (i % 2 ? 1.004 : 1), 0.12, 1.2);
        at += 0.1 * Math.pow(0.93, i) + 0.016;
      }
      brass(b, at + 0.03, 587, 0.5, 0.14);
      wood(b, at + 0.03, 0.3, 420, 0.02);
      note(b, 'bell', D6, at + 0.05, 0.36);
    },
  },
  /** The hammer cutting the air on its way down, by its weight. The gust passes just before contact. */
  whooshLight: whoosh(1.55, 0.13, -34),
  whoosh: whoosh(1, 0.16, -33),
  whooshHeavy: whoosh(0.64, 0.2, -31.5),
  miss: {
    dur: 0.36, lufs: -27, prio: 3, bus: 'blow', variants: 5, lp: 5200, jitter: 0.03,
    render: (b, v) => {
      // A dull wooden "tock" beside the seam: clearly weaker, never scolding.
      const k = TAKE_PITCH[v]!;
      wood(b, 0, 0.9, 405 * k, 0.03);
      driven(b, 0, 175 * k, 0.32, 0.03);
      noise(b, 0, 0.35, { type: 'bp', f: 1500 * k, q: 0.8, tau: 0.007 });
      s(b, 'debrisA', 0.04, 0.16, v - 3, { dur: 0.2 });
    },
  },
  /**
   * The blows. Four layers: a snap the ear takes for contact, the stone's own body where a phone can
   * say it, weight whose harmonics a phone can say, and a little under it for those who have more.
   */
  good: {
    dur: 0.45, lufs: -22, prio: 3, bus: 'blow', variants: 6, jitter: 0.03,
    render: (b, v) => {
      const k = TAKE_PITCH[v]!;
      snap(b, 0, 0.85, k);
      stone(b, 0, 1, k, 1);
      driven(b, 0.001, 205 * k, 0.62, 0.034);
      tone(b, 0.002, 96 * k, 0.24, { to: 66, glide: 0.05, a: 0.004, tau: 0.034 });
      grains(b, 0.012, 0.32, 13, 0.14, k);
      s(b, v % 2 ? 'debrisA' : 'debrisB', 0.05, 0.16, 1 + b.rand() * 3, { dur: 0.32 });
      answers(b, 0.7);
    },
  },
  /** The same rock hit dead on the seam: harder, deeper, a second crack behind the first, and glass wakes in it. */
  perfect: {
    dur: 0.52, lufs: -17, prio: 4, bus: 'blow', variants: 6, jitter: 0.02,
    render: (b, v) => {
      const k = TAKE_PITCH[v]!;
      snap(b, 0, 1, k * 1.06);
      stone(b, 0, 1, k * 0.94, 1.25);
      snap(b, 0.026, 0.42, k * 1.2);
      stone(b, 0.026, 0.42, k * 1.25, 0.8);
      driven(b, 0.001, 190 * k, 0.78, 0.045, 2.8);
      tone(b, 0.002, 92 * k, 0.18, { to: 58, glide: 0.06, a: 0.004, tau: 0.045 });
      grains(b, 0.014, 0.4, 20, 0.2, k);
      // C and G stay in tune whatever the stone does.
      [[2093, 0.17, 0.052], [3136, 0.12, 0.042], [4699, 0.075, 0.03]].forEach(([f, a, tau]) => {
        tone(b, 0.012, f!, a!, { a: 0.0015, tau: tau! });
        tone(b, 0.012, f! * 1.004, a! * 0.5, { a: 0.0015, tau: tau! * 1.2 });
      });
      s(b, v % 2 ? 'debrisB' : 'debrisA', 0.06, 0.16, 2 + b.rand() * 3, { dur: 0.36 });
      answers(b, 0.8);
    },
  },
  /**
   * Coins and the anvil, nothing else: the purse bursts over the ringing block. A good player hears
   * it more than any other blow, so each take empties the purse in another order: the chord stays C
   * major with its ninth and sixth, the block is struck at other points, the coins fall at other times.
   */
  jackpot: {
    dur: 1.7, lufs: -14, prio: 5, bus: 'reward', variants: 5, jitter: 0.004, duck: 1.2, duckTo: 0.4,
    render: (b, v) => {
      const k = TAKE_PITCH[v]!;
      snap(b, 0, 0.6, k);
      stone(b, 0, 0.55, 0.9 * k, 1.1);
      driven(b, 0, 196 * k, 0.5, 0.045, 2.8);
      // Where the hammer meets the block, and where it bounces to.
      const [low, high, again] = [[C6, G6, 0.13], [E6, C7, 0.105], [G5 + 12, E6, 0.155], [C6, E6, 0.09], [A5, G6, 0.14]][v]!;
      anvil(b, 0, low!, 0.5, 1.0);
      anvil(b, again!, high!, 0.34, 0.9);
      const purse = [G5, A5, C6, D6, E6, G6, A6, C7, C7 + 2, C7 + 4, C7 + 7, C7 + 9, C7 + 12];
      // Straight up; in two leaps; up and back; in pairs; from the top down and up again.
      const order = [
        [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
        [2, 4, 5, 7, 9, 3, 4, 6, 8, 10, 11, 12],
        [5, 6, 7, 8, 9, 10, 11, 10, 9, 7, 8, 9, 12],
        [2, 5, 3, 6, 4, 7, 5, 8, 7, 10, 9, 12],
        [11, 9, 7, 5, 4, 5, 7, 8, 9, 10, 12],
      ][v]!;
      const gap = [0.045, 0.05, 0.043, 0.05, 0.052][v]!;
      order.forEach((n, i) => disc(b, 0.17 + v * 0.012 + i * gap - i * i * 0.0008, hz(purse[n]!), 0.19 + i * 0.006));
      const count = [26, 21, 30, 24, 28][v]!;
      const lean = [1.5, 1.15, 1.8, 1.3, 1.6][v]!;
      for (let i = 0; i < count; i++) {
        const at = 0.42 + Math.pow(i / count, lean) * (0.84 + b.rand() * 0.12);
        disc(b, at, hz(purse[5 + Math.floor(b.rand() * 8)]!) * (0.99 + b.rand() * 0.02), 0.17 * (1 - i / (count * 1.23)));
      }
      anvil(b, [0.62, 0.52, 0.7, 0.58, 0.66][v]!, [C6, G5, E6, C6, G5][v]! + 12, 0.13, 0.9);
    },
  },
  ladder0: ladder(C5),
  ladder1: ladder(D5),
  ladder2: ladder(E5),
  ladder3: ladder(G5),
  ladder4: ladder(A5),
  ladder5: ladder(C6),
  /** A Mega-Geode taking a hit without opening: more rock than hammer. */
  megaHit: {
    dur: 0.6, lufs: -19, prio: 3, bus: 'blow', variants: 3,
    render: (b, v) => {
      const k = TAKE_PITCH[v]! * 0.72;
      snap(b, 0, 0.7, 0.9);
      stone(b, 0, 1, k, 1.6);
      stone(b, 0.02, 0.5, k * 1.4, 1.1);
      driven(b, 0, 165, 0.75, 0.055, 3);
      tone(b, 0, 84, 0.3, { to: 52, glide: 0.09, a: 0.004, tau: 0.06 });
      s(b, 'debrisB', 0.05, 0.35, -4, { dur: 0.5 });
      answers(b, 1);
    },
  },
  /** The shell gives way: a crack runs round it, the halves part, crumbs fall. */
  splitStone: {
    dur: 0.62, lufs: -21, prio: 3, bus: 'blow', variants: 6, jitter: 0.03,
    render: (b, v) => {
      const k = TAKE_PITCH[v]!;
      grains(b, 0, 0.3, 9, 0.05, k * 1.1);
      const at = 0.048;
      snap(b, at, 0.75, k * 0.92);
      stone(b, at, 1, k * 0.84, 1.15);
      const again = at + 0.03 + b.rand() * 0.014;
      snap(b, again, 0.4, k * 1.1);
      stone(b, again, 0.55, k * 1.12, 0.9);
      driven(b, at, 185 * k, 0.55, 0.036);
      tone(b, at, 88, 0.2, { to: 62, glide: 0.05, a: 0.004, tau: 0.034 });
      grains(b, at + 0.03, 0.4, 24, 0.24, k * 0.9);
      s(b, v % 2 ? 'debrisA' : 'debrisB', at + 0.05, 0.34, -1 + b.rand() * 4, { dur: 0.42 });
      answers(b, 0.8);
    },
  },
  splitBig: {
    dur: 1.5, lufs: -14, prio: 5, bus: 'blow', duck: 1, variants: 3, jitter: 0.03,
    render: (b, v) => {
      const k = TAKE_PITCH[v]! * 0.7;
      // Three cracks run through several tons, then it all comes down.
      [[0, 1], [0.07, 0.7], [0.15, 0.85]].forEach(([at, a], i) => {
        snap(b, at!, 0.8 * a!, 0.85 + i * 0.12);
        stone(b, at!, a!, k * (1 + i * 0.16), 1.7);
        driven(b, at!, 168 - i * 9, 0.6 * a!, 0.06, 3);
      });
      tone(b, 0.15, 90, 0.4, { to: 46, glide: 0.2, a: 0.005, tau: 0.11 });
      grains(b, 0.16, 0.5, 60, 0.8, 0.75);
      s(b, 'debrisB', 0.18, 0.7, -4);
      s(b, 'debrisA', 0.42, 0.5, -1);
      s(b, 'debrisB', 0.7, 0.3, 2);
      [0.34, 0.56, 0.71].forEach((at, i) => stone(b, at, 0.3 - i * 0.07, k * (1.2 + i * 0.2), 0.9));
      answers(b, 1);
    },
  },
  // ----- The finds: five pictures, five instruments -----
  // Common glass tapped, Rare glass bowed, Epic harp and low bell, Mythic a chord built note by
  // note, Radiant one glass harmonica note. No choir and no horns: those are for places and titles.
  /** A few loose pebbles after a break, at their own moment. */
  splitTail: {
    dur: 0.55, lufs: -31, prio: 1, bus: 'blow', variants: 5, lp: 9000, jitter: 0.03,
    render: (b, v) => {
      s(b, v % 2 ? 'debrisA' : 'debrisB', 0, 0.8, -1 + v, { dur: 0.45 });
      for (let i = 0; i < 3; i++) stone(b, 0.03 + b.rand() * 0.28, 0.12, 1.5 + b.rand(), 0.35);
    },
  },
  /** One fingernail against a glass. */
  splitCommon: {
    dur: 0.36, lufs: -26, prio: 3, bus: 'reward', variants: 5, jitter: 0.002, tones: [C6, D6, E6, G6, A6],
    render: (b, v) => tap(b, 0, [C6, D6, E6, G6, A6][v]!, 0.8, 0.075),
  },
  /** Question and answer on two bowed glasses. */
  splitRare: {
    dur: 1.3, lufs: -22, prio: 4, bus: 'reward', variants: 5, jitter: 0.002, duck: 0.6, duckTo: 0.6, tones: [C6, A5, D6, G5, E6],
    render: (b, v) => {
      const [x, y] = [[G5, C6], [E5, A5], [A5, D6], [D5, G5], [A5, E6]][v]!;
      // The answer comes a little sooner or later from take to take.
      const then = [0.26, 0.29, 0.24, 0.3, 0.27][v]!;
      bowed(b, 0, x!, 0.4, 0.5, 0.04);
      bowed(b, then, y!, 0.55, 0.95, 0.05);
      s(b, 'sparkle', 0.3, 0.22, 3, { dur: 0.8 });
    },
  },
  /** A harp's fourth over a low bell that hums on. */
  splitEpic: {
    dur: 2.1, lufs: -19, prio: 5, bus: 'reward', jitter: 0.002, variants: 3, duck: 1.6, duckTo: 0.4, tones: [C5, F5, D5],
    render: (b, v) => {
      const root = [C4, F4, D4][v]!;
      note(b, 'bell', root, 0, 0.75);
      partials(b, 0, hz(root), 0.4, [[0.5, 0.4, 0.8], [1.19, 0.35, 0.5], [2.44, 0.22, 0.3], [4.2, 0.12, 0.12]], 0.003);
      note(b, 'harp', root + 19, 0.015, 0.8);
      note(b, 'harp', root + 24, 0.06, 0.85);
      note(b, 'harp', root + 12, 0.0, 0.4);
      note(b, 'harp', root + 31, 0.42, 0.34);
      note(b, 'harp', root + 36, 0.5, 0.36);
      for (const [at, m] of [[0.07, 43], [0.44, 48], [0.52, 50]] as const) tap(b, at, root + m, 0.17, 0.09);
      s(b, 'sparkle', 0.5, 0.3, 2, { dur: 1.3 });
    },
  },
  /** Nothing at all for 180 ms. Then a chord that builds itself, crystal by crystal, until it stands. */
  splitMythic: {
    dur: 2.9, lufs: -14, prio: 5, bus: 'reward', grand: true, duck: 2.8, duckTo: 0.22, jitter: 0.002,
    render: (b) => {
      const rise = [C4, G4, C5, D5, E5, G5, C6, D6, E6, G6, C7];
      rise.forEach((m, i) => {
        const at = 0.18 + i * 0.105 - i * i * 0.0025;
        const a = 0.3 + i * 0.03;
        note(b, i < 3 ? 'bell' : 'vibes', m > C6 ? m - 12 : m, at, a * 0.8);
        ring(b, at, m + 12, a * 0.34, 0.75);
        if (i % 2 === 0) note(b, 'harp', m, at, a * 0.6);
      });
      s(b, 'strings', 0.3, 0.55, 0, { a: 1.0 });
      ring(b, 1.08, C7 + 12, 0.1, 0.5);
      s(b, 'sparkle', 1.05, 0.4);
      s(b, 'sparkle', 1.5, 0.2, 5, { dur: 1.2 });
    },
  },
  splitGold: {
    dur: 2.4, lufs: -14, prio: 5, bus: 'reward', grand: true, duck: 2.2, duckTo: 0.25, jitter: 0.004,
    render: (b) => {
      s(b, 'gliss', 0, 0.75);
      for (let i = 0; i < 40; i++) {
        const u = i / 40;
        disc(b, 0.06 + Math.pow(u, 0.9) * 1.6 + b.rand() * 0.02, hz([C6, E6, G6, A6, C7][Math.floor(b.rand() * 5)]!), 0.2 * Math.sin(Math.PI * (0.15 + 0.8 * u)));
      }
      anvil(b, 0.5, C6, 0.3, 1.2);
      anvil(b, 0.5, E6, 0.2, 1.0);
    },
  },

  // ----- Pickups and ticks -----
  /** A brass coin landing in the purse: six notes of the scale, C and up, in C major pentatonic. */
  coin: {
    dur: 0.2, lufs: -36, prio: 1, bus: 'small', steps: 6, lp: 5500,
    render: (b, v) => {
      const f = hz([C7 - 3, C7, C7 + 2, C7 + 4, C7 + 7, C7 + 9][v]!);
      // The higher the coin, the less of its rim: the run stays as bright from end to end.
      partials(b, 0, f, 0.8, [[1, 1, 0.026], [1.47, v === 5 ? 0.34 : 0.6, 0.022], [2.09, 0.4 - v * 0.05, 0.016], [2.56, 0.26 - v * 0.04, 0.013], [3.4, 0.16 - v * 0.03, 0.01]], 0.0006);
      partials(b, 0.055, f * 1.002, 0.26, [[1, 1, 0.015], [1.47, 0.5, 0.012]], 0.0006);
      partials(b, 0.085, f * 0.998, 0.12, [[1, 1, 0.011], [1.47, 0.5, 0.009]], 0.0006);
    },
  },
  /** A small cut gem: glass, and the fifth inside it. */
  gem: {
    dur: 0.32, lufs: -33, prio: 2, bus: 'small', variants: 5, lp: 10000, jitter: 0.003, tones: [A5, G5, C6, D6, F5],
    render: (b, v) => {
      const f = [3520, 3136, 4186, 4699, 2794][v]!;
      partials(b, 0, f, 0.6, [[1, 1, 0.055], [1.003, 0.5, 0.06], [1.5, 0.45, 0.045], [2.76, 0.2, 0.014]], 0.001);
      partials(b, 0, f / 2, 0.2, [[1, 1, 0.05]], 0.002);
      noise(b, 0, 0.12, { type: 'bp', f: 6500, q: 1, a: 0.0003, tau: 0.0015 });
    },
  },
  /** A buddy chips the waiting rock: a pebble-sized "tk", felt more than heard. */
  buddyChip: {
    dur: 0.09, lufs: -39, prio: 1, bus: 'small', variants: 5, jitter: 0.03,
    render: (b, v) => {
      stone(b, 0, 0.8, 1.7 * TAKE_PITCH[v]!, 0.3);
      noise(b, 0, 0.5, { type: 'bp', f: 3800, q: 1.4, a: 0.0004, tau: 0.002 });
    },
  },
  /**
   * What this place's rock adds to a blow: the one layer that changes from place to place, three
   * takes each. 1 river stone, 2 basalt, 3 sandstone, 4 druse, 5 ice, 6 hollow lava, 7 ringing ore,
   * 8 iron from the sky, 9 coral.
   */
  rockLayer: {
    dur: 0.34, lufs: -28, prio: 2, bus: 'blow', steps: 27, lp: 8500,
    render: (b, step) => {
      const v = step % 3;
      const k = [1, 1.07, 0.93][v]!;
      const at = (n: number, spread: number): number[] => Array.from({ length: n }, (_, i) => (i ? b.rand() * spread : 0));
      switch (Math.floor(step / 3)) {
        case 0: // worn round: two smooth clacks
          for (const [t, f, a] of [[0, 960, 0.8], [0.03 + v * 0.006, 1420, 0.4]] as const) {
            partials(b, t, f * k, a, [[1, 1, 0.02], [1.71, 0.4, 0.012]], 0.0008);
          }
          break;
        case 1: // dense and dull
          partials(b, 0, 330 * k, 0.9, [[1, 1, 0.024], [1.58, 0.7, 0.017], [2.4, 0.25, 0.009]], 0.001);
          noise(b, 0, 0.4, { type: 'lp', f: 900, q: 0.7, tau: 0.012 });
          break;
        case 2: // sand running out of the crack
          noise(b, 0, 0.5, { type: 'bp', f: 2300 * k, to: 1500, q: 1.4, a: 0.004, tau: 0.05, dur: 0.28, am: [90 + v * 20, 0.5] });
          for (const t of at(16, 0.2)) noise(b, t, 0.35, { type: 'bp', f: 1400 + b.rand() * 1500, q: 5, a: 0.0004, tau: 0.002 });
          break;
        case 3: // the lining tinkles
          for (const t of at(7, 0.17)) partials(b, t, hz([C7, C7 + 4, C7 + 7, C7 + 12][Math.floor(b.rand() * 4)]!), 0.3, [[1, 1, 0.022], [2.32, 0.3, 0.01]], 0.0006);
          break;
        case 4: // ice: dry ticks that run away
          for (let i = 0, t = 0; i < 9; i++, t += 0.008 + i * 0.0034 * k) {
            noise(b, t, 0.7 - i * 0.06, { type: 'bp', f: 2300 + ((i * 7 + v * 3) % 9) * 240, q: 7, a: 0.0002, tau: 0.0022 });
          }
          break;
        case 5: // a hollow full of gas
          partials(b, 0, 452 * k, 0.8, [[1, 1, 0.045], [2.7, 0.35, 0.02]], 0.002);
          noise(b, 0.02, 0.26, { type: 'hp', f: 4200, q: 0.7, a: 0.05, tau: 0.045, dur: 0.28 });
          break;
        case 6: // ore that rings
          partials(b, 0, hz([G5, C6, D6][v]!), 0.6, [[1, 1, 0.075], [1.003, 0.7, 0.08], [2.76, 0.35, 0.035], [5.4, 0.12, 0.014]], 0.0008);
          break;
        case 7: // iron
          partials(b, 0, 742 * k, 0.7, [[1, 1, 0.05], [1.51, 0.8, 0.042], [2.32, 0.6, 0.032], [3.18, 0.4, 0.022], [4.7, 0.25, 0.013]], 0.0005);
          noise(b, 0, 0.3, { type: 'bp', f: 3600, q: 1.2, a: 0.0004, tau: 0.004 });
          break;
        default: // tubes of coral, open at the end
          for (const [t, f] of [[0, 620], [0.024, 930], [0.052, 1240]] as const) {
            noise(b, t, 0.8, { type: 'bp', f: f * k, q: 11, a: 0.002, tau: 0.02 });
            tone(b, t, f * k, 0.35, { to: f * k * 1.08, glide: 0.04, a: 0.003, tau: 0.016 });
          }
      }
    },
  },
  /** The cutting wheel touches the stone once a turn: a tick with grit in it. */
  recutTick: {
    dur: 0.14, lufs: -30, prio: 2, bus: 'small', variants: 4, jitter: 0.012, lp: 7500,
    render: (b, v) => {
      const k = [1, 1.03, 0.97, 1.05][v % 4]!;
      wood(b, 0, 0.5, 980 * k, 0.007);
      brass(b, 0, 2350 * k, 0.3, 0.012);
      noise(b, 0.002, 0.5, { type: 'bp', f: 3900 * k, q: 1.4, a: 0.004, tau: 0.014, dur: 0.07, am: [190, 0.8] });
      grains(b, 0.004, 0.35, 7, 0.05, 1.1 * k);
    },
  },
  recutOffer: {
    dur: 1.0, lufs: -22, prio: 3, bus: 'reward',
    render: (b) => {
      note(b, 'celesta', D6, 0, 0.65, { dur: 0.7 });
      note(b, 'celesta', G6, 0.13, 0.7, { dur: 0.8 });
      note(b, 'harp', G5, 0.13, 0.35);
    },
  },
  recutWin: {
    dur: 1.9, lufs: -15, prio: 5, bus: 'reward', duck: 1.3,
    render: (b) => {
      // The last cut: the wheel sings, five facets catch the light, the stone rings by itself.
      noise(b, 0, 0.3, { type: 'bp', f: 3400, to: 7400, q: 3, a: 0.09, tau: 0.02, dur: 0.16 });
      [C6, E6, G6, C7, C7 + 4].forEach((m, i) => tap(b, 0.12 + i * 0.052, m, 0.4 + i * 0.03, 0.06));
      ring(b, 0.42, C7, 0.4, 0.45);
      ring(b, 0.42, G6, 0.34, 0.5);
      anvil(b, 0.42, C6, 0.3, 1.1);
    },
  },
  /** The stone chips: a glassy crack, then a small shrug. */
  recutFail: {
    dur: 1.1, lufs: -20, prio: 4, bus: 'blow',
    render: (b) => {
      s(b, 'crackB', 0, 0.8, 4);
      s(b, 'shatter', 0.006, 0.3, 3, { dur: 0.4 });
      note(b, 'celesta', FS6, 0, 0.16, { dur: 0.25 });
      s(b, 'thudB', 0, 0.4, -2);
      s(b, 'debrisA', 0.08, 0.25, 3);
      note(b, 'marimba', A4, 0.2, 0.5);
      note(b, 'marimba', E4, 0.35, 0.55);
    },
  },
  /** A clean cut: the blade rings, a step higher for every cut in a row. */
  recutCut: {
    dur: 1.4, lufs: [-18, -16.5, -15], prio: 5, bus: 'reward', steps: 3, duck: 0.6,
    render: (b, v) => {
      const root = [G5, A5, C6][v]!;
      noise(b, 0, 0.16, { type: 'bp', f: 2600, to: 6200, q: 1.4, a: 0.05, tau: 0.03 });
      s(b, 'anvil', 0.05, 0.42, 7 + v * 2, { dur: 0.7 });
      s(b, 'crackA', 0.05, 0.3, 5);
      run(b, 'celesta', 0.07, [root, root + (v === 1 ? 3 : 4), root + 7, root + 12], 0.055, 0.5);
      note(b, 'vibes', root - 12, 0.07, 0.4);
      s(b, 'sparkle', 0.18, 0.2 + v * 0.05, 0, { dur: 0.9 });
    },
  },
  /** Asked again: two held breaths, a little higher for the later cut. */
  recutAgain: {
    dur: 1.1, lufs: -25, prio: 3, bus: 'reward', steps: 3,
    render: (b, v) => {
      s(b, 'strings', 0, 0.35, v * 2, { a: 0.25, dur: 1.0 });
      note(b, 'marimba', D5 + v * 2, 0.02, 0.5);
      note(b, 'marimba', D5 + v * 2, 0.24, 0.6);
      note(b, 'celesta', A5 + v * 2, 0.24, 0.2);
    },
  },
  /** Taking the money: a stamp on the bill, then coins. */
  recutBank: {
    dur: 1.0, lufs: -17, prio: 4, bus: 'small', lp: 10000,
    render: (b) => {
      // A stamp on the bill, and the till drawer.
      driven(b, 0, 185, 0.7, 0.04);
      wood(b, 0, 0.8, 330, 0.03);
      noise(b, 0.09, 0.4, { type: 'bp', f: 700, to: 1500, q: 1, a: 0.05, tau: 0.04, dur: 0.14 });
      brass(b, 0.23, 1318, 0.55, 0.12);
      brass(b, 0.235, 1976, 0.35, 0.1);
      coins(b, 0.3, 0.3, 7, 0.4);
    },
  },

  // ----- Fever and streak -----
  feverStart: {
    dur: 2.2, lufs: -15, prio: 5, bus: 'reward', duck: 1.4,
    render: (b) => {
      // Fire takes hold, and a gong of gold with coins trembling on it.
      noise(b, 0, 0.6, { type: 'bp', f: 260, to: 2600, q: 0.8, a: 0.3, tau: 0.05, dur: 0.42, am: [31, 0.4] });
      s(b, 'roll', 0, 0.35, 5, { dur: 0.36 });
      partials(b, 0.34, 262, 0.55, [[1, 1, 0.5], [1.48, 0.8, 0.42], [2.03, 0.7, 0.36], [2.9, 0.6, 0.28], [4.1, 0.45, 0.2], [5.6, 0.3, 0.13]], 0.004);
      driven(b, 0.34, 175, 0.5, 0.07);
      for (let i = 0; i < 30; i++) disc(b, 0.4 + i * 0.05, hz(i % 3 ? C7 : C7 + 7), 0.15 * (1 - i / 34));
    },
  },
  feverEnd: {
    dur: 1.5, lufs: -24, prio: 4, bus: 'reward',
    render: (b) => {
      run(b, 'vibes', 0, [C6, A5, G5, E5], 0.11, 0.5);
      note(b, 'bell', C5, 0.44, 0.22);
    },
  },
  streakSaved: {
    dur: 1.0, lufs: -21, prio: 4, bus: 'reward',
    render: (b) => {
      // A shield takes the blow for you.
      brass(b, 0, 587, 0.6, 0.16);
      brass(b, 0.002, 880, 0.4, 0.12);
      noise(b, 0, 0.3, { type: 'bp', f: 2600, q: 1, tau: 0.006 });
      driven(b, 0, 196, 0.4, 0.035);
      note(b, 'harp', G5, 0.16, 0.45);
    },
  },
  /** The streak breaks: a pane cracks and its pieces fall. */
  streakLost: {
    dur: 1.3, lufs: -23, prio: 3, bus: 'reward',
    render: (b) => {
      s(b, 'crackA', 0, 0.6, 5);
      s(b, 'shatter', 0.01, 0.4, 2, { dur: 0.45 });
      run(b, 'celesta', 0.05, [G6, E6, C6, A5, F5], 0.085, 0.42, { dur: 0.3 });
      note(b, 'marimba', C5, 0.5, 0.5);
      s(b, 'debrisA', 0.3, 0.14, 5, { dur: 0.6 });
    },
  },
  /** Part of the streak slips away: a soft slide, no scolding. */
  streakDrop: {
    dur: 0.6, lufs: -28, prio: 2, bus: 'small', lp: 5800,
    render: (b) => {
      tone(b, 0, 587, 0.3, { to: 392, glide: 0.22, a: 0.02, tau: 0.09, shape: 'tri' });
      note(b, 'marimba', G5, 0, 0.5, { dur: 0.2 });
      note(b, 'marimba', D5, 0.13, 0.55);
      s(b, 'whoosh', 0, 0.2, -5);
    },
  },
  /** The six rungs of the streak ladder, each fuller than the one below. */
  streakStep: {
    dur: 2.8, lufs: [-21, -19.5, -18, -16, -14, -11.5], prio: 5, bus: 'reward', steps: 6, duck: 0.9, duckTo: 0.45,
    render: (b, v) => {
      const root = [C5, D5, E5, G5, A5, C6][v]!;
      const end = [0.9, 1.1, 1.3, 1.7, 2.1, 2.8][v]!;
      const chord = v === 1 || v === 2 || v === 4 ? [0, 3, 7, 12] : [0, 4, 7, 12];
      const o = { dur: end };
      run(b, 'celesta', 0, chord.slice(0, Math.min(4, 2 + v)).map((x) => root + x), 0.06, 0.5, o);
      run(b, 'harp', 0, chord.map((x) => root - 12 + x), 0.06, 0.35, o);
      if (v >= 1) s(b, 'sparkle', 0.12, 0.12 + v * 0.04, 0, { dur: end - 0.15 });
      if (v >= 2) note(b, 'bell', root - 12, 0.18, 0.2, o);
      if (v >= 3) {
        s(b, 'stab', 0, 0.3 + (v - 3) * 0.1, root - C6);
        s(b, 'gliss', 0.03, 0.3);
      }
      if (v >= 4) {
        s(b, 'horns', 0.2, 0.5, v === 4 ? -3 : 0);
        s(b, 'timp', 0.2, 0.4);
      }
      if (v >= 5) {
        s(b, 'cymbal', 0, 0.2, 0, { from: 0.9 });
        s(b, 'choir', 0.2, 0.45);
        s(b, 'boom', 0.2, 0.4, 2);
        coins(b, 0.35, 0.14, 26, 1.4);
        run(b, 'celesta', 0.42, [C6, E6, G6, C7], 0.09, 0.4);
      }
    },
  },
  /** One bar of the gold pulse that runs under a frenzy, at the fever piece's tempo. */
  feverPulse: {
    dur: 2.106, lufs: -33, prio: 2, bus: 'small',
    render: (b) => {
      for (let i = 0; i < 16; i++) {
        const at = i * (60 / 114 / 4);
        const loud = i % 4 === 0 ? 1 : i % 2 === 0 ? 0.55 : 0.28;
        s(b, i % 2 ? 'coinB' : 'coinA', at, loud * 0.6, -5, { dur: 0.09 });
        if (i % 4 === 0) note(b, 'marimba', C6, at, 0.35, { dur: 0.1 });
      }
    },
  },
  /** A tap on gold: a small bell made of a coin, higher for every hit in a row. */
  frenzyHit: {
    dur: 0.42, lufs: -25, prio: 3, bus: 'blow', steps: 13,
    render: (b, v) => {
      const m = STAIRS[v]!;
      s(b, crackOf(v), 0, 0.28, 3, { dur: 0.1 });
      s(b, v % 2 ? 'coinA' : 'coinB', 0, 0.4, -4 + v * 0.5, { dur: 0.2 });
      note(b, 'celesta', m, 0.002, 0.6, { dur: 0.36 });
      note(b, 'bell', m, 0.002, 0.14, { dur: 0.3 });
    },
  },
  /** A gold rock gives way and spills. */
  frenzyBreak: {
    dur: 0.62, lufs: -22, prio: 3, bus: 'blow', variants: 3, jitter: 0.03,
    render: (b, v) => {
      s(b, 'break', 0, 0.5, [2, 4, 0][v % 3]!, { dur: 0.3 });
      s(b, thudOf(v), 0, 0.5, 2, { dur: 0.2 });
      coins(b, 0.03, 0.42, 9, 0.36);
    },
  },
  /** The giant rolls up as it is struck; the last step is held. */
  giantHit: {
    dur: 0.75, lufs: [-20, -19, -18, -17.5, -17, -16.5, -16, -15.5], prio: 4, bus: 'blow', steps: 8,
    render: (b, v) => {
      stone(b, 0, 0.7, 0.8 + v * 0.03, 1.6);
      driven(b, 0, 190 + v * 8, 0.6, 0.05);
      s(b, 'thudB', 0, 0.45, v * 0.5);
      s(b, 'boom', 0, 0.16, 2 + v * 0.7, { dur: 0.4 });
      s(b, 'roll', 0.03, 0.3 + v * 0.05, v * 1.5, { a: 0.05, dur: 0.5 });
      note(b, 'bell', STAIRS[v]! - 12, 0.004, 0.32, { dur: 0.6 });
      coins(b, 0.03, 0.3, 6 + v, 0.34);
    },
  },
  /** The total runs up: ticks that crowd together towards the end. */
  frenzyCount: {
    dur: 1.2, lufs: -25, prio: 4, bus: 'small',
    render: (b) => {
      let at = 0;
      for (let i = 0; at < 1.08; i++) {
        s(b, i % 2 ? 'coinA' : 'coinB', at, 0.35 + at * 0.35, -6 + at * 9, { dur: 0.09 });
        note(b, 'marimba', C5 + Math.round(at * 12), at, 0.3 + at * 0.2, { dur: 0.09 });
        at += 0.115 - 0.075 * Math.min(1, at / 0.9);
      }
    },
  },
  frenzyTotal: {
    dur: 1.8, lufs: -16, prio: 5, bus: 'reward', duck: 1.3, duckTo: 0.35,
    render: (b) => {
      // Everything caught, tipped out on the counter; the total is struck once, at 0.3 s.
      for (let i = 0; i < 34; i++) disc(b, Math.pow(i / 34, 0.8) * 0.3, 1400 + b.rand() * 2200, 0.16);
      wood(b, 0.3, 0.7, 380, 0.03);
      anvil(b, 0.3, C6, 0.6, 1.3);
      anvil(b, 0.302, G6, 0.4, 1.2);
      driven(b, 0.3, 196, 0.5, 0.05);
      for (let i = 0; i < 6; i++) disc(b, 0.42 + i * 0.11, hz(G6 - i), 0.14 - i * 0.018);
    },
  },
  /** A new best: the counter is struck again, higher, and the horns stand up for it. */
  frenzyBest: {
    dur: 3.2, lufs: -14, prio: 5, bus: 'reward', duck: 2.6, duckTo: 0.22,
    render: (b) => {
      for (let i = 0; i < 34; i++) disc(b, Math.pow(i / 34, 0.8) * 0.3, 1400 + b.rand() * 2200, 0.15);
      anvil(b, 0.3, C6, 0.55, 0.6);
      driven(b, 0.3, 196, 0.5, 0.05);
      anvil(b, 0.6, F6, 0.55, 0.5);
      driven(b, 0.6, 196, 0.4, 0.05);
      s(b, 'timp', 0.9, 0.6, 5);
      s(b, 'horns', 0.9, 0.85, 5);
      anvil(b, 0.9, A6, 0.4, 1.2);
      coins(b, 1.0, 0.2, 36, 1.7);
    },
  },
  /** Weak spots light up on a Mega rock. */
  megaSpots: {
    dur: 0.7, lufs: -25, prio: 3, bus: 'reward',
    render: (b) => {
      run(b, 'celesta', 0, [E6, G6, C7], 0.07, 0.5, { dur: 0.4 });
      noise(b, 0, 0.05, { type: 'hp', f: 3500, a: 0.12, tau: 0.08 });
      s(b, 'sparkle', 0.1, 0.16, 0, { dur: 0.45 });
    },
  },
  /** A weak spot struck: a quick bright chip, climbing. */
  megaSpot: {
    dur: 0.6, lufs: -19, prio: 4, bus: 'blow', steps: 5,
    render: (b, v) => {
      const m = [C6, E6, G6, A6, C7][v]!;
      s(b, crackOf(v), 0, 0.7, 5);
      s(b, 'anvil', 0, 0.2, 12, { dur: 0.2 });
      note(b, 'celesta', m, 0.004, 0.6, { dur: 0.5 });
      note(b, 'celesta', m + 12, 0.04, 0.18, { dur: 0.3 });
      s(b, 'debrisA', 0.03, 0.2, 6, { dur: 0.3 });
    },
  },
  /**
   * A plain shell turns out to hide better: one note per step of rarity over a held breath. The last
   * lands as the shell changes colour, at 0.32, 0.39 or 0.51 s.
   */
  jump: {
    dur: 1.2, lufs: [-20, -17.5, -15.5], prio: 5, bus: 'reward', steps: 3, duck: 0.5, duckTo: 0.2,
    render: (b, v) => {
      const line = [[D5, A5], [D5, A5, D6], [D5, A5, D6, FS6]][v]!;
      const at = [0.32, 0.39, 0.51][v]!;
      s(b, 'riser', 0, 0.35, 0, { from: 2.15 - at, a: 0.03, dur: at + 0.05 });
      line.forEach((m, i) => {
        const t = 0.02 + ((at - 0.02) * i) / (line.length - 1);
        const last = i === line.length - 1;
        note(b, 'celesta', m, t, last ? 0.75 : 0.5, { dur: last ? 0.65 : 0.3 });
        note(b, 'vibes', m - 12, t, last ? 0.5 : 0.3, { dur: 0.4 });
      });
      s(b, 'sparkle', at, 0.24 + v * 0.06, 0, { dur: 0.6 });
    },
  },
  /** The needle of the next rock moves differently: "look". One little figure per pattern. */
  patternLook: {
    dur: 0.4, lufs: -30, prio: 2, bus: 'small', steps: 4,
    render: (b, v) => {
      const [x, y] = [[E6, G6], [G6, G6], [C6, D6], [G6, E6]][v]!;
      note(b, 'marimba', x!, 0, 0.6, { dur: 0.14 });
      note(b, 'marimba', y!, 0.1, 0.65, { dur: 0.25 });
      note(b, 'celesta', y!, 0.1, 0.25, { dur: 0.25 });
    },
  },

  // ----- Rare company -----
  /** The room holds its breath: air drawn in, then nothing. */
  radiantHush: {
    dur: 0.75, lufs: -30, prio: 5, bus: 'reward', duck: 0.65, duckTo: 0.04,
    render: (b) => {
      noise(b, 0, 0.5, { type: 'bp', f: 500, to: 3400, q: 1.1, a: 0.42, tau: 0.03, dur: 0.6 });
      s(b, 'choir', 0, 0.16, 12, { a: 0.4, dur: 0.6 });
    },
  },
  /** Out of nothing, one note on a glass harmonica. It holds, then opens into the chord of the place. */
  radiantChime: {
    dur: 4.2, lufs: -13, prio: 5, bus: 'reward', grand: true, steps: 9, duck: 3.2, duckTo: 0.08,
    render: (b, v) => {
      const c = PLACE_CHORDS[v]!;
      const top = c[3]! < C6 ? c[3]! + 12 : c[3]!;
      bowed(b, 0, top, 0.62, 3.6, 0.16);
      [...c].reverse().forEach((m, i) => bowed(b, 0.95 + i * 0.09, m < C5 ? m + 12 : m, 0.34, 3.0 - i * 0.09, 0.22));
      note(b, 'bell', c[0]! < C5 ? c[0]! + 12 : c[0]!, 0.95, 0.4);
      note(b, 'harp', c[0]!, 0.95, 0.35);
      s(b, 'choir', 1.0, 0.3, [0, 5, 0, 5, 0, 5, 5, 0, 5][v]!, { a: 0.5 });
      [12, 16, 19, 24].forEach((_, i) => ring(b, 1.12 + i * 0.12, c[i]! + 24 > C7 + 14 ? c[i]! + 12 : c[i]! + 24, 0.13, 0.6));
      s(b, 'sparkle', 1.0, 0.5, 3);
      s(b, 'sparkle', 1.9, 0.26, 0);
    },
  },
  /** A little cart on worn wooden wheels: one turn of a loop. */
  moleRoll: {
    dur: 2.4, lufs: -36, prio: 2, bus: 'voice', lp: 5100,
    render: (b) => {
      noise(b, 0, 0.12, { type: 'lp', f: 320, q: 0.8, a: 0.05, tau: 1e4, dur: 2.4, am: [7.5, 0.5] });
      for (let i = 0; i < 16; i++) {
        const at = i * 0.15 + (i % 2 ? 0.045 : 0);
        s(b, 'knock', at, (i % 2 ? 0.45 : 0.75) * (0.8 + b.rand() * 0.2), (i % 4 === 0 ? -7 : -3) + b.rand(), { dur: 0.1 });
      }
      for (const at of [0.5, 1.7]) tone(b, at, 1500, 0.05, { to: 1850, glide: 0.09, a: 0.02, tau: 0.03, shape: 'tri' });
    },
  },
  /** A surprised squeak, and the prize. */
  moleCatch: {
    dur: 1.0, lufs: -19, prio: 4, bus: 'voice', lp: 10000,
    render: (b) => {
      tone(b, 0, 780, 0.4, { to: 1650, glide: 0.07, a: 0.006, tau: 0.035, shape: 'tri', vib: [28, 0.03] });
      tone(b, 0.11, 1250, 0.34, { to: 2100, glide: 0.06, a: 0.006, tau: 0.03, shape: 'tri' });
      wood(b, 0, 0.5, 380, 0.025);
      // The cart tips over.
      wood(b, 0.24, 0.6, 300, 0.03);
      wood(b, 0.31, 0.4, 420, 0.024);
      [0.27, 0.35, 0.41, 0.5, 0.61].forEach((at, i) => disc(b, at, [2093, 1760, 2349, 2093, 2637][i]!, 0.3 - i * 0.03, 1.3));
      note(b, 'marimba', G5, 0.36, 0.5);
      note(b, 'marimba', C6, 0.46, 0.6);
    },
  },
  /** Off to another place: air rushing by, then that place's first chord in its own voice. */
  travel: {
    dur: 2.3, lufs: -19, prio: 4, bus: 'reward', steps: 9, duck: 1.2, duckTo: 0.4,
    render: (b, v) => {
      noise(b, 0, 0.4, { type: 'bp', f: 350, to: 3200, q: 0.9, a: 0.26, tau: 0.07, dur: 0.55 });
      s(b, 'whoosh', 0.08, 0.5, -4);
      const at = 0.36;
      const c = PLACE_CHORDS[v]!;
      const o = { dur: 1.85 };
      if (v === 0) run(b, 'marimba', at, c, 0.07, 0.6, o);
      if (v === 1) s(b, 'horns', at, 0.45, -10);
      if (v === 1 || v === 5) s(b, 'boom', at, 0.45);
      if (v === 2) run(b, 'harp', at, [...c, c[3]! + 7], 0.1, 0.6, o);
      if (v === 3) run(b, 'bell', at, c, 0.09, 0.3, o);
      if (v === 4) run(b, 'celesta', at, [...c].reverse(), 0.13, 0.5, o);
      if (v === 5) {
        s(b, 'debrisB', at, 0.25, -7);
        s(b, 'strings', at, 0.5, -10, { a: 0.08 });
      }
      if (v === 6) {
        s(b, 'horns', at, 0.6, 5);
        s(b, 'strings', at, 0.4, 5);
      }
      if (v === 7) s(b, 'choir', at, 0.6, 7, { a: 0.1 });
      if (v === 8) {
        noise(b, at - 0.1, 0.16, { type: 'lp', f: 900, to: 400, q: 0.7, a: 0.4, tau: 0.35, dur: 1.9 });
        run(b, 'vibes', at, c, 0.1, 0.5, o);
      }
      run(b, 'harp', at, c, 0.05, 0.35, o);
      note(b, 'vibes', c[0]!, at, 0.4, o);
      s(b, 'sparkle', at + 0.1, 0.14, 0, { dur: 1 });
    },
  },

  // ----- Titans -----
  // Still to come (sound-voices): each Titan its own voice and its own way to break. These are the
  // voices of all eight, mostly under 350 Hz: check.py names their faults without failing (WAITING).
  /** Something very large wakes up. */
  titanIntro: {
    dur: 3.6, lufs: -12, prio: 5, bus: 'voice', duck: 2.8, duckTo: 0.15,
    render: (b) => {
      drum(b, 0, 0.9, -5);
      s(b, 'roll', 0.2, 0.4, -5, { a: 0.3 });
      drum(b, 0.62, 1, -5);
      roar(b, 0.62, 2.0, 0.8, 55);
      s(b, 'horns', 0.66, 0.6, -10);
      s(b, 'horns', 1.7, 0.45, -5);
      s(b, 'debrisB', 0.75, 0.4, -5);
      s(b, 'debrisA', 1.5, 0.25, -7);
      note(b, 'bell', D4, 0.62, 0.3);
    },
  },
  /** A weak spot opens: a glint with a point to it. */
  titanSpot: {
    dur: 0.42, lufs: -28, prio: 2, bus: 'small', variants: 3, jitter: 0.004,
    render: (b, v) => {
      noise(b, 0, 0.1, { type: 'bp', f: 1800, to: 4200, q: 1.5, a: 0.05, tau: 0.02 });
      note(b, 'celesta', [A5, D6, F6][v % 3]!, 0.045, 0.6, { dur: 0.34 });
      s(b, 'knock', 0.045, 0.2, 8);
    },
  },
  /** Drum below, bell above: the bell climbs D minor for every Perfect in a row. */
  titanPerfect: {
    dur: 1.3, lufs: [-16.5, -16.2, -16, -15.7, -15.4, -15, -14.6, -14], prio: 4, bus: 'blow', steps: 8,
    render: (b, v) => {
      const m = [D5, F5, G5, A5, C6, D6, F6, A6][v]!;
      drum(b, 0, 0.8, v * 0.3);
      s(b, crackOf(v), 0, 0.7, 2);
      note(b, 'bell', m, 0.006, 0.5);
      note(b, 'celesta', m, 0.006, 0.5);
      note(b, 'celesta', m + 12, 0.05, 0.2, { dur: 0.6 });
      s(b, 'sparkle', 0.07, 0.12 + v * 0.025, 0, { dur: 0.8 });
      s(b, 'debrisA', 0.08, 0.2, v);
    },
  },
  titanGood: {
    dur: 0.8, lufs: -19.5, prio: 3, bus: 'blow', variants: 3,
    render: (b, v) => {
      drum(b, 0, 0.7, [0, 2, -1][v % 3]!);
      s(b, crackOf(v), 0, 0.5, -1);
      note(b, 'vibes', D5, 0.008, 0.3, { dur: 0.5 });
      s(b, 'debrisA', 0.06, 0.22, v - 1, { dur: 0.5 });
    },
  },
  /** The hammer skids off. */
  titanGlance: {
    dur: 0.5, lufs: -25, prio: 3, bus: 'blow', variants: 3, lp: 3800,
    render: (b, v) => {
      s(b, thudOf(v), 0, 0.9, -7);
      s(b, 'knock', 0.004, 0.5, -11);
      s(b, 'whoosh', 0.02, 0.2, -6);
      s(b, 'debrisB', 0.06, 0.14, -4, { dur: 0.3 });
    },
  },
  /** Wrong stone: a sour buzz, over quickly. */
  titanTrap: {
    dur: 0.75, lufs: -18, prio: 4, bus: 'blow', lp: 6100,
    render: (b) => {
      s(b, 'thudB', 0, 0.7, -3);
      for (const f of [146.8, 155.6, 220, 233]) {
        for (const [k, a] of [[1, 0.3], [2, 0.18], [3, 0.14], [5, 0.07]] as const) {
          tone(b, 0.01, f * k, a, { to: f * k * 0.9, glide: 0.5, a: 0.006, tau: 0.16, dur: 0.6, shape: 'tri', am: [38, 0.65] });
        }
      }
      noise(b, 0.01, 0.2, { type: 'bp', f: 700, q: 2, tau: 0.12, am: [38, 0.8] });
    },
  },
  /** It loses its temper. */
  titanPhase: {
    dur: 2.8, lufs: -12.5, prio: 5, bus: 'voice', duck: 1.8, duckTo: 0.25,
    render: (b) => {
      s(b, 'break', 0, 0.8, -5);
      s(b, 'boom', 0, 0.8, -2);
      roar(b, 0.05, 2.1, 1, 64);
      s(b, 'horns', 0.1, 0.55, -10, { a: 0.5 });
      s(b, 'horns', 0.75, 0.6, -4, { a: 0.35 });
      drum(b, 0.75, 0.8, -3);
      s(b, 'debrisB', 0.2, 0.4, -3);
    },
  },
  /** The body gives way: a long fall of stone, then everything it guarded sings. */
  titanBreak: {
    dur: 5.2, lufs: -10.5, prio: 5, bus: 'blow', duck: 4.2, duckTo: 0.08,
    render: (b) => {
      s(b, 'crackC', 0, 1, -5);
      s(b, 'boom', 0, 1);
      s(b, 'break', 0, 1, -4);
      s(b, 'shatter', 0.02, 0.6, -3);
      drum(b, 0.02, 0.8, -5);
      s(b, 'blast', 0.05, 0.6, -5);
      for (const [at, semi, a] of [[0.15, -4, 0.7], [0.45, -1, 0.55], [0.8, -6, 0.45], [1.2, 0, 0.3], [1.7, -3, 0.18]] as const) {
        s(b, at % 0.3 < 0.16 ? 'debrisB' : 'debrisA', at, a, semi);
      }
      s(b, 'shatter', 0.5, 0.35, 2);
      s(b, 'gliss', 0.75, 0.5);
      s(b, 'horns', 0.95, 0.85, 2);
      s(b, 'timp', 0.95, 0.7);
      s(b, 'choir', 0.95, 0.65, 2, { a: 0.06 });
      s(b, 'strings', 1.0, 0.5, 2);
      s(b, 'choir', 2.4, 0.35, 2, { a: 0.3 });
      note(b, 'bell', D5, 0.95, 0.45);
      run(b, 'celesta', 1.05, [D6, FS6, A6, D6 + 12, FS6 + 12], 0.1, 0.45);
      s(b, 'sparkle', 1.1, 0.45, 2);
      s(b, 'sparkle', 2.1, 0.3, -3);
      s(b, 'sparkle', 3.1, 0.16, 2);
    },
  },
  /** It stands. Rocks chuckle in its chest, not unkindly. */
  titanHeld: {
    dur: 2.3, lufs: -17, prio: 5, bus: 'voice', duck: 1.8, duckTo: 0.35, lp: 4800,
    render: (b) => {
      [0.05, 0.25, 0.44, 0.64, 0.88, 1.2].forEach((at, i) => {
        const a = [0.8, 1, 0.95, 0.8, 0.6, 0.45][i]!;
        const f = [98, 104, 96, 88, 80, 68][i]!;
        noise(b, at, a * 0.5, { type: 'bp', f: 340 - i * 22, q: 2, a: 0.02, tau: 0.05 });
        for (const [k, g] of [[1, 0.6], [2, 0.45], [3, 0.3], [4, 0.14]] as const) {
          tone(b, at, f * k, a * g, { to: f * k * 0.82, glide: 0.16, a: 0.018, tau: 0.06, shape: 'tri' });
        }
        s(b, 'debrisA', at + 0.01, a * 0.3, -7, { dur: 0.16 });
        s(b, thudOf(i), at, a * 0.3, -6, { dur: 0.15 });
      });
      s(b, 'horns', 0.9, 0.22, -17);
    },
  },
  titanPrize: {
    dur: 1.0, lufs: -20, prio: 4, bus: 'reward',
    render: (b) => {
      s(b, 'knock', 0, 0.4, 0);
      s(b, 'coinA', 0.01, 0.35);
      run(b, 'celesta', 0.01, [D6, A6], 0.07, 0.6, { dur: 0.7 });
      note(b, 'vibes', D5, 0.01, 0.4);
      s(b, 'sparkle', 0.09, 0.2, 2, { dur: 0.7 });
    },
  },

  // ----- Upgrades and unlocks -----
  /** The bench's three acts share the lever. Power answers with the anvil. */
  upHammer: {
    dur: 1.2, lufs: -17, prio: 4, bus: 'blow', lp: 12000,
    render: (b) => {
      lever(b, 0.8);
      anvil(b, 0.25, G5, 0.8, 0.85);
      driven(b, 0.25, 175, 0.5, 0.045, 2.8);
      snap(b, 0.25, 0.4, 1);
      grains(b, 0.27, 0.22, 14, 0.25, 1.4);
    },
  },
  /** Fortune: dry leaves shaken, and the bell they were hiding. */
  upLuck: {
    dur: 1.3, lufs: -17, prio: 4, bus: 'reward',
    render: (b) => {
      lever(b, 0.8);
      [0.2, 0.26, 0.31, 0.35].forEach((at, i) => noise(b, at, 0.36 + i * 0.05, { type: 'bp', f: 3300 + i * 200, q: 1.2, a: 0.018, tau: 0.012, dur: 0.07 }));
      note(b, 'bell', G5, 0.4, 0.75);
      note(b, 'bell', D6, 0.49, 0.6);
    },
  },
  /** Buddy: two whistled notes, and it comes. */
  upChisel: {
    dur: 1.0, lufs: -17, prio: 4, bus: 'reward',
    render: (b) => {
      lever(b, 0.8);
      whistle(b, 0.25, C6, 0.55, 0.16);
      whistle(b, 0.41, G6, 0.6, 0.34);
      wood(b, 0.66, 0.24, 900, 0.012);
      wood(b, 0.73, 0.2, 1020, 0.012);
    },
  },
  milestone: {
    dur: 1.7, lufs: -16, prio: 5, bus: 'reward', duck: 1.4,
    render: (b) => {
      // Three blows of the smith's hammer, up the chord, the last one held.
      [[0, C5], [0.13, E5], [0.26, G5], [0.42, C6]].forEach(([at, m], i) => {
        anvil(b, at!, m!, 0.45 + i * 0.08, i < 3 ? 0.2 : 1.2);
        driven(b, at!, 180 + i * 18, 0.35, 0.035);
        noise(b, at!, 0.25, { type: 'bp', f: 3000, q: 1, tau: 0.004 });
      });
      brass(b, 0.42, 523, 0.4, 0.3);
    },
  },
  hammerEvolve: {
    dur: 2.4, lufs: -15, prio: 5, bus: 'reward', duck: 1.5,
    render: (b) => {
      // The metal heats and hums up an octave, one blow sets it, and it goes on glowing.
      for (const k of [1, 2.01, 3.02]) tone(b, 0, 196 * k, 0.24 / k, { to: 392 * k, glide: 0.44, a: 0.4, tau: 0.03, dur: 0.48, shape: 'tri', am: [24, 0.3] });
      driven(b, 0.46, 165, 0.8, 0.09, 3);
      anvil(b, 0.46, G4, 0.8, 1.4);
      noise(b, 0.46, 0.4, { type: 'bp', f: 2600, q: 0.9, tau: 0.01 });
      noise(b, 0.55, 0.12, { type: 'hp', f: 3800, q: 0.7, a: 0.2, tau: 0.35, dur: 1.6, am: [11, 0.5] });
      bowed(b, 0.6, G5, 0.24, 1.7, 0.4);
      bowed(b, 0.6, D6, 0.18, 1.7, 0.5);
    },
  },
  unlockTier: {
    dur: 3.0, lufs: -14, prio: 5, bus: 'reward', duck: 2.4, duckTo: 0.25,
    render: (b) => {
      // A stone door grinds open and daylight comes in with the horns.
      noise(b, 0, 0.7, { type: 'bp', f: 420, to: 820, q: 1, a: 0.12, tau: 0.3, dur: 0.66, am: [19, 0.75] });
      s(b, 'debrisB', 0, 0.35, -7, { dur: 0.6 });
      stone(b, 0.62, 0.8, 0.6, 2);
      driven(b, 0.62, 150, 0.7, 0.07, 3);
      s(b, 'horns', 0.68, 0.7, 0, { a: 0.04 });
      s(b, 'horns', 1.35, 0.55, 5, { a: 0.1 });
      s(b, 'timp', 0.68, 0.45);
      note(b, 'bell', C6, 1.35, 0.3);
    },
  },
  selectTier: {
    dur: 0.65, lufs: -25, prio: 2, bus: 'blow',
    render: (b) => {
      s(b, 'whoosh', 0, 0.45, -5);
      s(b, 'knock', 0.1, 0.8, -6);
      s(b, 'knock', 0.17, 0.5, 1);
      note(b, 'celesta', G5, 0.18, 0.28, { dur: 0.45 });
    },
  },
  buyHammer: {
    dur: 2.2, lufs: -15, prio: 5, bus: 'reward', duck: 1.8, duckTo: 0.28,
    render: (b) => {
      // C, F, G on a real anvil, the last long and bright; then the head goes into the trough.
      [[0, C5], [0.19, F5], [0.4, G5]].forEach(([at, m], i) => {
        anvil(b, at!, m!, 0.8, i < 2 ? 0.3 : 1.3);
        anvil(b, at!, m! + 12, 0.24, i < 2 ? 0.2 : 0.8);
        driven(b, at!, [174, 196, 185][i]!, 0.6, 0.045, 2.8);
        snap(b, at!, 0.4, 1);
      });
      noise(b, 0.72, 0.5, { type: 'bp', f: 4200, to: 1500, q: 0.6, a: 0.05, tau: 0.3, dur: 1.4, am: [13, 0.35] });
    },
  },
  equipHammer: {
    dur: 0.6, lufs: -26, prio: 3, bus: 'small',
    render: (b) => {
      s(b, 'whoosh', 0, 0.35, 3);
      s(b, 'anvil', 0.09, 0.3, 7, { dur: 0.45 });
      s(b, 'knock', 0.09, 0.7, -4);
    },
  },

  // ----- Discoveries and progress -----
  crystalCommon: {
    dur: 0.7, lufs: -25, prio: 3, bus: 'reward',
    render: (b) => {
      tap(b, 0, G5, 0.6, 0.1);
      tap(b, 0.1, C6, 0.7, 0.13);
    },
  },
  crystalRare: {
    dur: 1.3, lufs: -22, prio: 4, bus: 'reward',
    render: (b) => {
      run(b, 'celesta', 0, [E5, A5, E6], 0.11, 0.55);
      bowed(b, 0.2, A5, 0.2, 1.0, 0.2);
    },
  },
  crystalEpic: {
    dur: 2.0, lufs: -18, prio: 5, bus: 'reward', duck: 1.6, duckTo: 0.3,
    render: (b) => {
      // Down the harp and up again, like light through a prism.
      run(b, 'harp', 0, [E6, C6, A5, E5, C5, A4], 0.06, 0.5, { dur: 0.7 });
      run(b, 'harp', 0.4, [A4, E5, A5, C6, E6, A6], 0.05, 0.6);
      note(b, 'vibes', A4, 0.4, 0.5);
      s(b, 'sparkle', 0.72, 0.24, 0, { dur: 1.1 });
    },
  },
  crystalMythic: {
    dur: 3.0, lufs: -14, prio: 5, bus: 'reward', grand: true, duck: 2.4, duckTo: 0.22,
    render: (b) => {
      // Two great bells answer each other across the hall, and the glass in the cabinet joins in.
      for (const [at, m, a] of [[0, G4, 0.8], [0.62, C5, 1]] as const) {
        note(b, 'bell', m, at, a);
        partials(b, at, hz(m), 0.3 * a, [[0.5, 0.8, 0.9], [1.19, 0.5, 0.6], [1.5, 0.3, 0.5], [2.66, 0.3, 0.25]], 0.002);
      }
      [G6, C7, C7 + 4, C7 + 7].forEach((m, i) => ring(b, 1.02 + i * 0.13, m, 0.13, 0.55));
    },
  },
  starUp: {
    dur: 1.3, lufs: -18, prio: 4, bus: 'reward',
    render: (b) => {
      // A brass star pinned on: the pin, the metal, one long shine.
      wood(b, 0, 0.4, 540, 0.018);
      brass(b, 0.02, 1568, 0.5, 0.11);
      anvil(b, 0.13, G5 + 12, 0.35, 0.9);
      ring(b, 0.17, D6, 0.26, 0.4);
    },
  },
  /** The motif, whole: C, F, G, and A over the horns' own F major. */
  levelUp: {
    dur: 2.4, lufs: -14.5, prio: 5, bus: 'reward', duck: 1.8, duckTo: 0.28,
    render: (b) => {
      [[0, 0], [0.18, 5], [0.36, 7]].forEach(([at, semi]) => {
        s(b, 'stab', at!, 0.6, semi! - 12, { dur: 0.3 });
        note(b, 'bell', C5 + semi!, at!, 0.35, { dur: 0.4 });
        wood(b, at!, 0.25, 420, 0.02);
      });
      s(b, 'timp', 0.56, 0.5, 5);
      s(b, 'horns', 0.56, 0.95, 5);
      note(b, 'bell', A5, 0.56, 0.5);
    },
  },
  eraUp: {
    dur: 2.8, lufs: -16, prio: 5, bus: 'reward', duck: 1.6,
    render: (b) => {
      // The workshop's own clock strikes three.
      ratchet(b, 0, 7, 0.4, 0.06, 0.96);
      [[0.5, G4], [0.86, C5], [1.22, E5]].forEach(([at, m]) => {
        note(b, 'bell', m!, at!, 0.7);
        partials(b, at!, hz(m!), 0.24, [[0.5, 0.7, 0.5], [2.66, 0.4, 0.18]], 0.002);
        brass(b, at!, hz(m!) * 4, 0.1, 0.04);
      });
    },
  },
  shelfComplete: {
    dur: 2.4, lufs: -15, prio: 5, bus: 'reward', duck: 1.3,
    render: (b) => {
      // Six pedestals light one after another.
      [C5, D5, E5, G5, A5, C6].forEach((m, i) => {
        s(b, 'knock', i * 0.115, 0.22, i * 1.6 - 3);
        note(b, 'celesta', m, i * 0.115, 0.55);
      });
      s(b, 'strings', 0.72, 0.45, 0, { a: 0.05 });
      note(b, 'vibes', C5, 0.74, 0.4);
      s(b, 'sparkle', 0.8, 0.3);
    },
  },
  shelfClaim: {
    dur: 1.5, lufs: -17, prio: 5, bus: 'reward', duck: 1.2,
    render: (b) => {
      // Down the row of plinths, and the drawer below them full.
      for (let i = 0; i < 5; i++) wood(b, i * 0.055, 0.6, 360 + i * 62, 0.022);
      noise(b, 0.24, 0.3, { type: 'bp', f: 700, to: 1500, q: 1, a: 0.05, tau: 0.04, dur: 0.16 });
      coins(b, 0.36, 0.42, 14, 0.5);
      note(b, 'harp', C5, 0.36, 0.5);
      note(b, 'harp', G5, 0.36, 0.45);
    },
  },
  prestige: {
    dur: 3.8, lufs: -13, prio: 5, bus: 'reward', grand: true, duck: 2.8, duckTo: 0.18,
    render: (b) => {
      // Everything is drawn into one point, half a breath of nothing, and it opens again.
      s(b, 'cymbal', 0, 0.45, 0, { from: 0.55 });
      for (const k of [1, 2, 3.01]) tone(b, 0, 131 * k, 0.16 / k, { to: 1046 * k, glide: 0.86, a: 0.7, tau: 0.04, dur: 0.9, shape: 'tri' });
      s(b, 'strings', 1.02, 0.75, 0, { a: 0.05 });
      s(b, 'choir', 1.02, 0.6, 0, { a: 0.1 });
      driven(b, 1.0, 131, 0.8, 0.14, 3);
      [C4, G4, C5].forEach((m) => note(b, 'bell', m, 1.0, 0.5));
      run(b, 'harp', 1.4, [C6, G5, E5, C5, G4, C4], 0.16, 0.4);
    },
  },

  // ----- Reward loops -----
  levelReward: {
    dur: 1.5, lufs: -17, prio: 5, bus: 'reward', duck: 1.1,
    render: (b) => {
      // One broad stroke over the harp, and what was tied to it falls down.
      run(b, 'harp', 0, [C4, G4, C5, E5, G5, C6, E6], 0.022, 0.55);
      wood(b, 0.36, 0.5, 440, 0.024);
      [0.38, 0.46, 0.53, 0.59].forEach((at, i) => disc(b, at, [1568, 2093, 1760, 2349][i]!, 0.3 - i * 0.05, 1.3));
    },
  },
  /** Barely-there nudge when a goal moves on. */
  goalTick: {
    dur: 0.2, lufs: -39, prio: 1, bus: 'small', lp: 5600,
    render: (b) => { note(b, 'celesta', E6, 0, 1, { a: 0.004, dur: 0.16 }); },
  },
  goalDone: {
    dur: 0.9, lufs: -21, prio: 4, bus: 'reward',
    render: (b) => {
      // A tick on a slate: two strokes of chalk, and a wooden third.
      noise(b, 0, 0.4, { type: 'bp', f: 2700, to: 2100, q: 2, a: 0.012, tau: 0.014, dur: 0.05 });
      noise(b, 0.07, 0.5, { type: 'bp', f: 2300, to: 3900, q: 2, a: 0.03, tau: 0.02, dur: 0.1 });
      note(b, 'marimba', E5, 0.17, 0.8);
      note(b, 'marimba', G5, 0.17, 0.7);
      note(b, 'marimba', C6, 0.29, 0.9);
      note(b, 'vibes', C5, 0.29, 0.3, { dur: 0.6 });
    },
  },
  goalClaim: {
    dur: 1.1, lufs: -17, prio: 5, bus: 'reward', duck: 0.8,
    render: (b) => {
      // The stamp comes down, and the counter pays.
      driven(b, 0, 180, 0.7, 0.04);
      wood(b, 0, 0.7, 350, 0.03);
      brass(b, 0.004, 1046, 0.35, 0.05);
      [E6, G6, C7, C7 + 4].forEach((m, i) => disc(b, 0.15 + i * 0.07, hz(m), 0.34, 1.4));
      note(b, 'vibes', C5, 0.36, 0.5, { dur: 0.7 });
      note(b, 'vibes', G5, 0.36, 0.35, { dur: 0.7 });
    },
  },
  chestReady: {
    dur: 1.6, lufs: -22, prio: 4, bus: 'reward',
    render: (b) => {
      s(b, 'knock', 0, 0.7, -5);
      s(b, 'knock', 0.1, 0.55, -2);
      note(b, 'bell', G5, 0.18, 0.28);
      note(b, 'celesta', C6, 0.34, 0.55);
    },
  },
  /** The chest rattling harder and harder until it opens. */
  chestShake: {
    dur: 1.7, lufs: -21, prio: 3, bus: 'blow', variants: 2, jitter: 0.012,
    render: (b) => {
      let at = 0;
      for (let i = 0; i < 16; i++) {
        const lift = 0.3 + i * 0.05;
        s(b, 'knock', at, lift, -7 + (i % 2) * 4 + i * 0.35);
        s(b, thudOf(i), at, lift * 0.25, 4, { dur: 0.1 });
        coins(b, at + 0.012, 0.09 * lift, 2, 0.03);
        at += 0.135 * Math.pow(0.958, i) + b.rand() * 0.01;
      }
      s(b, 'roll', 0.35, 0.35, 0, { a: 0.4 });
      noise(b, 0, 0.12, { type: 'bp', f: 300, to: 1400, q: 1.5, a: 1.3, tau: 0.07 });
    },
  },
  /** Latch, creak, the lid falls back; then the first two notes of the motif over a pour of coins. */
  chestOpen: {
    dur: 2.6, lufs: -15, prio: 5, bus: 'reward', duck: 2.1, duckTo: 0.28,
    render: (b) => {
      brass(b, 0, 1175, 0.5, 0.03);
      tone(b, 0.02, 230, 0.22, { to: 460, glide: 0.15, a: 0.03, tau: 0.06, dur: 0.17, shape: 'tri', am: [37, 0.9] });
      noise(b, 0.02, 0.2, { type: 'bp', f: 900, to: 1700, q: 4, a: 0.03, tau: 0.06, dur: 0.17, am: [37, 0.9] });
      wood(b, 0.19, 1, 240, 0.045);
      driven(b, 0.19, 160, 0.7, 0.06, 2.8);
      for (let i = 0; i < 46; i++) {
        disc(b, 0.26 + Math.pow(i / 46, 1.2) * 1.5 + b.rand() * 0.02, 1300 + b.rand() * 2300, 0.13 * (1 - i / 60), 1.2);
      }
      for (const [at, m] of [[0.4, C5], [0.72, F5]] as const) {
        note(b, 'bell', m, at, 0.55);
        note(b, 'harp', m, at, 0.6);
        note(b, 'harp', m - 12, at, 0.5);
      }
    },
  },
  dailyReady: {
    dur: 1.5, lufs: -26, prio: 3, bus: 'small',
    render: (b) => {
      run(b, 'harp', 0, [C5, G5, E6], 0.13, 0.55);
      note(b, 'celesta', C6, 0.39, 0.4);
    },
  },
  dailyClaim: {
    dur: 2.0, lufs: -17, prio: 5, bus: 'reward', duck: 1.3,
    render: (b) => {
      // The bow is pulled, and a music box inside goes round once.
      noise(b, 0, 0.4, { type: 'bp', f: 2400, to: 5200, q: 1.1, a: 0.08, tau: 0.03, dur: 0.17 });
      [F5, A5, C6, F6, C6, A6].forEach((m, i) => {
        const at = 0.2 + i * 0.15;
        note(b, 'celesta', m, at, i % 3 === 0 ? 0.8 : 0.5, { dur: 0.5 });
        noise(b, at - 0.01, 0.05, { type: 'bp', f: 3200, q: 3, tau: 0.003 });
      });
      note(b, 'vibes', F4, 0.2, 0.4);
      note(b, 'vibes', C5, 0.65, 0.35);
    },
  },
  boostStart: {
    dur: 1.5, lufs: -20, prio: 4, bus: 'reward',
    render: (b) => {
      s(b, 'cymbal', 0, 0.28, 0, { from: 0.95 });
      tone(b, 0, 261.6, 0.18, { to: 523.3, glide: 0.34, a: 0.3, tau: 0.05, shape: 'tri' });
      s(b, 'stab', 0.36, 0.45);
      run(b, 'celesta', 0.36, [C6, G6, C7], 0.06, 0.45);
      coins(b, 0.38, 0.2, 12, 0.45);
    },
  },
  boostEnd: {
    dur: 1.0, lufs: -29, prio: 3, bus: 'small',
    render: (b) => { run(b, 'vibes', 0, [G5, E5, C5], 0.12, 0.6); },
  },

  // ----- Hidden delights -----
  catPurr: {
    dur: 2.0, lufs: -25, prio: 4, bus: 'voice',
    render: (b) => {
      // "Mrrp": a nasal glide up and down.
      for (const [h, level] of [[1, 1], [2, 0.6], [3, 0.42], [4, 0.2], [5, 0.08]] as const) {
        tone(b, 0, 520 * h, 0.32 * level, { to: 800 * h, glide: 0.16, a: 0.05, tau: 0.12, dur: 0.24, vib: [6, 0.01] });
        tone(b, 0.22, 800 * h, 0.22 * level, { to: 570 * h, glide: 0.24, a: 0.02, tau: 0.13, dur: 0.34, vib: [7, 0.015] });
      }
      // Purr: fluttering low rumble, one breath in and one out.
      for (const [t, amp] of [[0.55, 0.9], [1.2, 0.7]] as const) {
        noise(b, t, amp, { type: 'lp', f: 340, q: 1.2, a: 0.18, tau: 0.3, dur: 0.72, am: [25, 0.95] });
        tone(b, t, 96, amp * 0.28, { a: 0.18, tau: 0.3, dur: 0.72, am: [25, 0.95], shape: 'tri' });
        tone(b, t, 192, amp * 0.12, { a: 0.18, tau: 0.3, dur: 0.72, am: [25, 0.95] });
      }
    },
  },
  lampClink: {
    dur: 1.2, lufs: -28, prio: 3, bus: 'reward',
    render: (b) => {
      partials(b, 0, 1870, 0.7, [[1, 1, 0.14], [1.41, 0.5, 0.1], [2.63, 0.3, 0.06]], 0.001);
      s(b, 'coinB', 0.13, 0.35, 2);
      // Filament flicker.
      noise(b, 0.04, 0.12, { type: 'bp', f: 180, q: 3, a: 0.01, tau: 0.12, am: [17, 1] });
      tone(b, 0.3, 1870, 0.1, { tau: 0.16, am: [8, 0.7] });
    },
  },
  butterfly: {
    dur: 2.2, lufs: -30, prio: 3, bus: 'voice',
    render: (b) => {
      [E6, G6, A6, D6, C7, A6, E6].forEach((m, i) => {
        note(b, 'celesta', m, i * 0.14 + b.rand() * 0.025, 0.45, { a: 0.02, dur: 0.6 });
      });
      noise(b, 0, 0.03, { type: 'bp', f: 2400, to: 4200, q: 2, a: 0.4, tau: 0.4, dur: 1.4, am: [13, 1] });
    },
  },
  gearSpin: {
    dur: 1.5, lufs: -24, prio: 3, bus: 'blow',
    render: (b) => {
      ratchet(b, 0, 16, 0.5, 0.075, 0.91);
      noise(b, 0, 0.08, { type: 'bp', f: 500, to: 1500, q: 4, a: 0.4, tau: 0.15, am: [30, 0.6] });
      s(b, 'anvil', 0.74, 0.3, 9, { dur: 0.5 });
      note(b, 'celesta', E6, 0.8, 0.4, { dur: 0.6 });
    },
  },
  gemSpark: {
    dur: 1.1, lufs: -22, prio: 3, bus: 'reward',
    render: (b) => {
      run(b, 'celesta', 0, [C6, G6, C7], 0.08, 0.5);
      s(b, 'sparkle', 0.15, 0.2, 0, { dur: 0.6 });
    },
  },

  // ----- Money and housekeeping -----
  sell: {
    dur: 0.9, lufs: -20, prio: 4, bus: 'small',
    render: (b) => {
      s(b, 'knock', 0, 0.6, -3);
      s(b, 'coinA', 0.04, 0.75, -2);
      s(b, 'coinB', 0.1, 0.65);
      coins(b, 0.12, 0.25, 7, 0.3);
      note(b, 'celesta', E6, 0.11, 0.35, { dur: 0.6 });
      note(b, 'celesta', C7, 0.19, 0.25, { dur: 0.6 });
    },
  },
  reset: {
    dur: 0.8, lufs: -24, prio: 4, bus: 'small',
    render: (b) => {
      s(b, 'whoosh', 0, 0.8, -8);
      noise(b, 0, 0.3, { type: 'bp', f: 2200, to: 250, q: 1.4, a: 0.08, tau: 0.12 });
      s(b, 'knock', 0.38, 0.8, -10);
    },
  },

  // ----- v4: skills and long-term goals -----
  /** A gem pressed into its claw, and a string plucked: one more, and one higher, for every rank. */
  skillLearn: {
    dur: 1.3, lufs: [-19.5, -19, -18.5, -18, -17], prio: 5, bus: 'reward', steps: 5, duck: 0.8,
    render: (b, v) => {
      brass(b, 0, 1318, 0.35, 0.02);
      wood(b, 0.03, 0.5, 460, 0.02);
      for (let i = 0; i <= v; i++) {
        const last = i === v;
        note(b, 'harp', [C5, E5, G5, A5, C6][i]!, 0.07 + i * 0.075, last ? 0.95 : 0.45);
        if (last) {
          note(b, 'harp', [C5, E5, G5, A5, C6][i]! - 12, 0.07 + i * 0.075, 0.5);
          tap(b, 0.2 + i * 0.075, [C6, E6, G6, A6, C7][i]!, 0.36, 0.1 + v * 0.02);
        }
      }
    },
  },
  /** The last rank of a skill. Strike: the anvil. Fortune: the harp. Workshop: a clock that strikes. */
  learnMaster: {
    dur: 2.6, lufs: -15, prio: 5, bus: 'reward', steps: 3, duck: 1.8, duckTo: 0.3,
    render: (b, v) => {
      if (v === 0) {
        [[0, C5], [0.16, G5], [0.32, C6], [0.56, C5]].forEach(([at, m], i) => {
          anvil(b, at!, m!, 0.5 + i * 0.1, i < 3 ? 0.26 : 1.9);
          driven(b, at!, 172 + i * 10, 0.45 + i * 0.1, 0.045, 2.8);
          snap(b, at!, 0.3, 1);
        });
        anvil(b, 0.56, G5, 0.5, 1.9);
        anvil(b, 0.56, E5 + 12, 0.26, 1.6);
        grains(b, 0.58, 0.3, 30, 0.7, 1.3);
      } else if (v === 1) {
        s(b, 'gliss', 0, 0.5);
        run(b, 'harp', 0.46, [C4, G4, C5, E5, G5, A5, D6], 0.03, 0.62);
        run(b, 'harp', 1.0, [E6, D6, G6], 0.11, 0.4);
        bowed(b, 0.5, G5, 0.16, 1.9, 0.3);
      } else {
        // The wheels run up, the hammer falls, and three bells tell the hour.
        for (let i = 0; i < 12; i++) {
          brass(b, i * 0.05, i % 2 ? 2100 : 1680, 0.24 + i * 0.02, 0.011);
          wood(b, i * 0.05, 0.22, i % 2 ? 900 : 720, 0.007);
        }
        for (const [at, m, a] of [[0.62, C5, 0.6], [0.92, E5, 0.6], [1.22, G4, 0.85]] as const) {
          wood(b, at, 0.35, 380, 0.02);
          note(b, 'bell', m + 12, at, a);
          brass(b, at, hz(m), a * 0.5, 0.32);
        }
        for (let i = 0; i < 6; i++) brass(b, 1.42 + i * 0.16, i % 2 ? 2100 : 1680, 0.09, 0.009);
      }
    },
  },
  skillsReset: {
    dur: 1.2, lufs: -23, prio: 4, bus: 'reward',
    render: (b) => {
      s(b, 'whoosh', 0, 0.4, -4);
      run(b, 'vibes', 0.03, [C6, A5, G5, E5, C5], 0.065, 0.5);
      s(b, 'knock', 0.4, 0.7, -7);
    },
  },
  /** A hammer gains a mastery level. */
  masteryUp: {
    dur: 1.9, lufs: -15, prio: 5, bus: 'reward', duck: 1.4,
    render: (b) => {
      // Wound up tooth by tooth until the spring catches; then its own bell.
      ratchet(b, 0, 8, 0.8, 0.055, 0.96);
      brass(b, 0.42, 880, 0.5, 0.05);
      driven(b, 0.42, 190, 0.6, 0.04);
      note(b, 'bell', F5, 0.44, 0.8);
      note(b, 'bell', C6, 0.6, 0.6);
      anvil(b, 0.44, F5, 0.3, 1.0);
    },
  },
  /** A crystal earns a star (pitched up for silver and gold). */
  crystalStar: {
    dur: 1.2, lufs: -18, prio: 4, bus: 'reward',
    render: (b) => {
      tap(b, 0, C6, 0.5, 0.07);
      tap(b, 0.09, C6, 0.4, 0.07);
      tap(b, 0.18, G6, 0.8, 0.24);
      ring(b, 0.18, C6, 0.3, 0.3);
    },
  },
  /** A Mastery Star beyond the level cap. */
  masteryStar: {
    dur: 2.6, lufs: -15, prio: 5, bus: 'reward', duck: 1.6, duckTo: 0.3,
    render: (b) => {
      // It falls the length of the keyboard and is caught on a bowed glass.
      [C7 + 12, C7 + 9, C7 + 7, C7 + 4, C7 + 2, C7, A6, G6, E6, D6].forEach((m, i) => tap(b, i * 0.042, m, 0.22 + i * 0.02, 0.05));
      bowed(b, 0.42, C6, 0.6, 2.1, 0.07);
      bowed(b, 0.5, G5, 0.4, 2.0, 0.1);
      note(b, 'bell', C5, 0.42, 0.5);
    },
  },

  // ----- v4: special rocks -----
  spawnStudded: {
    dur: 0.9, lufs: -28, prio: 2, bus: 'small',
    render: (b) => {
      s(b, 'coinB', 0, 0.25, 7);
      note(b, 'celesta', G6, 0.02, 0.45, { a: 0.006, dur: 0.6 });
      note(b, 'celesta', E6, 0.11, 0.4, { a: 0.006, dur: 0.6 });
      note(b, 'celesta', C7, 0.2, 0.3, { a: 0.006, dur: 0.6 });
    },
  },
  spawnVolatile: {
    dur: 1.1, lufs: -24, prio: 3, bus: 'blow',
    render: (b) => {
      s(b, 'fizz', 0, 0.9);
      s(b, 'thudB', 0, 0.3, -6);
    },
  },
  spawnArmored: {
    dur: 0.9, lufs: -25, prio: 3, bus: 'blow',
    render: (b) => {
      s(b, 'anvil', 0, 0.45, -7, { dur: 0.6 });
      s(b, 'knock', 0, 0.7, -9);
      s(b, 'anvil', 0.11, 0.18, -5, { dur: 0.45 });
    },
  },
  spawnTwin: {
    dur: 1.0, lufs: -27, prio: 2, bus: 'small',
    render: (b) => {
      note(b, 'celesta', C6, 0, 0.45, { a: 0.008, dur: 0.6 });
      note(b, 'celesta', E6, 0, 0.4, { a: 0.008, dur: 0.6 });
      note(b, 'celesta', C6, 0.15, 0.3, { a: 0.008, dur: 0.6 });
      note(b, 'celesta', E6, 0.15, 0.25, { a: 0.008, dur: 0.6 });
    },
  },
  /** The first hit on an armoured rock: the plate splits off. */
  armorBreak: {
    dur: 1.2, lufs: -16, prio: 4, bus: 'blow',
    render: (b) => {
      s(b, 'shatter', 0, 1);
      s(b, 'anvil', 0, 0.4, -9, { dur: 0.8 });
      s(b, 'thudB', 0, 0.6, -2);
      s(b, 'debrisA', 0.1, 0.3, -2);
    },
  },
  studdedBurst: {
    dur: 1.2, lufs: -20, prio: 4, bus: 'reward',
    render: (b) => {
      coins(b, 0, 0.3, 7, 0.3);
      run(b, 'celesta', 0.03, [E6, G6, C7, G6, C7], 0.065, 0.42);
      s(b, 'sparkle', 0.08, 0.3, 0, { dur: 0.9 });
    },
  },
  /** Air sucked in for 150 ms, a blink of nothing, then one dry whump. */
  volatileBlast: {
    dur: 1.2, lufs: -14, prio: 5, bus: 'blow', duck: 1.0, duckTo: 0.3, variants: 2,
    render: (b, v) => {
      noise(b, 0, 0.55, { type: 'bp', f: 420, to: 4600, q: 1.3, a: 0.14, tau: 0.004, dur: 0.15 });
      tone(b, 0, 180, 0.16, { to: 720, glide: 0.14, a: 0.13, tau: 0.004, dur: 0.15, shape: 'tri' });
      const at = 0.165;
      driven(b, at, 184 - v * 8, 0.62, 0.085, 4, 0.004);
      noise(b, at, 1.9, { type: 'bp', f: 1100, to: 420, q: 0.6, a: 0.004, tau: 0.07, dur: 0.4 });
      noise(b, at, 0.5, { type: 'bp', f: 2600, to: 900, q: 0.7, a: 0.002, tau: 0.03 });
      tone(b, at, 110, 0.26, { to: 46, glide: 0.16, a: 0.005, tau: 0.09 });
      grains(b, at + 0.09, 0.22, 30, 0.6, 0.8);
      s(b, 'debrisB', at + 0.14, 0.3, -3);
    },
  },
  /** A volatile rock hit badly: it fizzles out. */
  volatileFizz: {
    dur: 0.9, lufs: -26, prio: 3, bus: 'blow',
    render: (b) => {
      s(b, 'fizz', 0, 0.6, -5, { from: 0.6 });
      s(b, 'thudA', 0, 0.4, -6);
      note(b, 'marimba', E4, 0.16, 0.45);
      note(b, 'marimba', C4, 0.3, 0.5);
    },
  },
  /** Two crystals tumble out. */
  twinSplit: {
    dur: 0.9, lufs: -21, prio: 4, bus: 'reward',
    render: (b) => {
      tap(b, 0, E6, 0.7, 0.1);
      stone(b, 0, 0.2, 1.6, 0.5);
      tap(b, 0.19, G6, 0.75, 0.12);
      stone(b, 0.19, 0.18, 1.9, 0.5);
      tap(b, 0.27, G6, 0.2, 0.06);
      tap(b, 0.32, G6, 0.1, 0.05);
    },
  },

  // ----- Treasure Vault -----
  // Six rarities, six instruments, written to the beat tables of their scenes. Legendary, Celestial and
  // Primordial are recorded (sfx/vault.py); their recipes here stand in where files cannot be had.
  /** In over its wards, a turn, and the lock's clunk at 250 ms. */
  vaultKey: {
    dur: 0.6, lufs: -21, prio: 4, bus: 'small', variants: 2, jitter: 0.01, lp: 8000,
    render: (b, v) => {
      for (let i = 0; i < 4; i++) brass(b, 0.004 + i * 0.03, 1650 + i * 170 + v * 90, 0.22, 0.007);
      noise(b, 0.13, 0.14, { type: 'bp', f: 1300, to: 2100, q: 2, a: 0.05, tau: 0.03, dur: 0.11, am: [55, 0.6] });
      wood(b, 0.25, 0.7, 300 + v * 16, 0.03);
      driven(b, 0.25, 175, 0.6, 0.035);
      brass(b, 0.252, 620, 0.35, 0.06);
    },
  },
  /** The key's clunk, then a rough stone that comes nearer on a brass track. The scene that follows cuts it off. */
  vaultRoll: {
    dur: 2.3, lufs: -26, prio: 4, bus: 'blow', duck: 2, duckTo: 0.5, lp: 7000,
    render: (b) => {
      for (let i = 0; i < 4; i++) brass(b, 0.01 + i * 0.035, 1650 + i * 170, 0.2, 0.007);
      wood(b, 0.25, 0.8, 300, 0.03);
      driven(b, 0.25, 175, 0.6, 0.04);
      brass(b, 0.252, 620, 0.35, 0.06);
      noise(b, 0.45, 0.24, { type: 'bp', f: 260, to: 480, q: 1.6, a: 0.05, tau: 0.09, dur: 0.3, am: [27, 0.7] });
      noise(b, 0.55, 0.62, { type: 'bp', f: 240, to: 520, q: 0.9, a: 1.3, tau: 0.5, dur: 1.72, am: [9, 0.5] });
      noise(b, 0.55, 0.3, { type: 'bp', f: 700, to: 1700, q: 1.1, a: 1.35, tau: 0.5, dur: 1.72, am: [18, 0.6] });
      // The joints of the track, closer together as it gathers way.
      for (let at = 0.62, gap = 0.21; at < 2.2; at += gap, gap *= 0.93) {
        const near = 0.2 + 0.5 * ((at - 0.55) / 1.7);
        stone(b, at, near * 0.8, 0.8 + b.rand() * 0.15, 0.8);
        brass(b, at + 0.006, 1050 + b.rand() * 260, near * 0.22, 0.016);
      }
    },
  },
  /** The seam climbs a rarity: wood, glass, silver, gold, star, and for the last one a low bell with nothing on top. */
  rollStep: {
    dur: 0.9, lufs: [-26, -25, -24, -23, -22, -21], prio: 4, bus: 'reward', steps: 6,
    render: (b, v) => {
      wood(b, 0, 0.18, 420, 0.012);
      if (v === 0) note(b, 'marimba', C5, 0, 0.9);
      else if (v === 1) tap(b, 0, E5 + 12, 0.7, 0.12);
      else if (v === 2) brass(b, 0, hz(G5), 0.6, 0.18);
      else if (v === 3) {
        note(b, 'bell', A5, 0, 0.8, { dur: 0.8 });
        anvil(b, 0, A5, 0.3, 0.6);
      } else if (v === 4) {
        [C6, G6, C7 + 2].forEach((m, i) => ring(b, i * 0.014, m, 0.4 - i * 0.08, 0.22));
      } else {
        partials(b, 0, hz(G4 - 12), 0.8, [[1, 0.8, 0.26], [2, 0.9, 0.24], [2.4, 0.6, 0.2], [3, 0.5, 0.16], [4.5, 0.25, 0.1]], 0.002);
        driven(b, 0, 98, 0.4, 0.09);
      }
    },
  },
  vaultDoor: {
    dur: 3.0, lufs: -15, prio: 5, bus: 'blow', duck: 3.4, duckTo: 0.3, jitter: 0,
    render: (b) => {
      ratchet(b, 0, 16, 0.4, 0.035, 1.03);
      for (const [at, semi] of [[0.95, -3], [1.1, -5], [1.25, -7]] as const) {
        s(b, 'knock', at, 0.9, semi);
        s(b, 'anvil', at, 0.2, semi - 10, { dur: 0.3 });
      }
      noise(b, 1.4, 0.3, { type: 'lp', f: 220, to: 600, q: 1.2, a: 0.4, tau: 0.3, am: [23, 0.7] });
      s(b, 'thudB', 2.2, 0.8, -5);
      s(b, 'choir', 1.8, 0.35, 0, { a: 0.4, dur: 1.2 });
      s(b, 'sparkle', 2.25, 0.3);
    },
  },
  /** One cell passing the reel's pointer: fires many times a second. */
  reelTick: {
    dur: 0.07, lufs: -31, prio: 1, bus: 'small', variants: 3, jitter: 0.02,
    render: (b, v) => { s(b, 'knock', 0, 1, [12, 11, 13][v % 3]!, { dur: 0.05 }); },
  },
  reelStop: {
    dur: 0.8, lufs: -18, prio: 4, bus: 'small', variants: 2, jitter: 0.006,
    render: (b, v) => {
      s(b, 'knock', 0, 0.8, -6);
      s(b, 'thudA', 0.01, 0.5, 2);
      note(b, 'celesta', v ? A5 : G5, 0.03, 0.55, { dur: 0.6 });
      note(b, 'celesta', v ? E6 : D6, 0.08, 0.4, { dur: 0.6 });
    },
  },
  // Skin reveals: each rarity is longer, fuller and louder than the one below.
  /** A crate of straw. 0 the planks fall, 0.35 the lid pops, 0.5 it hops onto the bench: two notes of a harp. */
  skinCommon: {
    dur: 1.6, lufs: -26, prio: 4, bus: 'reward', variants: 2, jitter: 0.004, duck: 0.8, duckTo: 0.6,
    render: (b, v) => {
      wood(b, 0, 0.8, 330, 0.034);
      wood(b, 0.05, 0.45, 450, 0.024);
      wood(b, 0.115, 0.35, 390, 0.026);
      noise(b, 0.16, 0.12, { type: 'bp', f: 900, to: 1500, q: 1.5, a: 0.06, tau: 0.04, dur: 0.17, am: [44, 0.8] }); // the rope
      wood(b, 0.35, 0.95, 640, 0.02);
      paper(b, 0.36, 0.2, 0.2, 2600, 3600); // straw
      wood(b, 0.5, 0.5, 270, 0.03);
      note(b, 'harp', v ? A4 : G4, 0.5, 0.6);
      note(b, 'harp', v ? D5 : C5, 0.66, 0.8);
    },
  },
  /** Ten crates at once: the ripple after the first, up a wooden ladder. */
  crateKnock: {
    dur: 0.35, lufs: -29, prio: 3, bus: 'small', steps: 10,
    render: (b, v) => {
      wood(b, 0, 0.8, 340 + v * 34, 0.026);
      wood(b, 0.028, 0.3, 560 + v * 40, 0.014);
      note(b, 'marimba', STAIRS[v]! - 12, 0.002, 0.34, { dur: 0.3 });
    },
  },
  /** A tide pool. 0 a drop, 0.2 the ring of water, a rim tone that swells to 1.1, where the glass opens into drops: four notes. */
  skinRare: {
    dur: 2.6, lufs: -22, prio: 4, bus: 'reward', variants: 2, jitter: 0.004, duck: 2, duckTo: 0.4,
    render: (b, v) => {
      const up = v ? [D5, A5, D6, F6] : [C5, G5, C6, E6];
      drop(b, 0, 760, 0.62);
      noise(b, 0.2, 0.1, { type: 'bp', f: 700, to: 1500, q: 1.2, a: 0.25, tau: 0.2, dur: 0.8, am: [2.6, 0.6] });
      bowed(b, 0.2, up[1]!, 0.5, 1.5, 0.8);
      bowed(b, 0.5, up[2]!, 0.3, 1.3, 0.55);
      up.forEach((m, i) => {
        note(b, 'celesta', m + 12, 1.1 + i * 0.09, 0.62 + i * 0.06);
        tap(b, 1.1 + i * 0.09, m + 12, 0.13, 0.07);
      });
      for (let i = 0; i < 7; i++) drop(b, 1.48 + i * 0.075 + b.rand() * 0.03, 800 + b.rand() * 900, 0.24 * (1 - i / 11));
    },
  },
  /** A geode that opens from inside. Blows at 0.5, 0.9 and 1.2, silence from 1.5, the halves at 1.7, crystals from 1.75, the skin at 2.1. */
  skinEpic: {
    dur: 4.2, lufs: -19, prio: 5, bus: 'reward', variants: 2, jitter: 0.004, duck: 3.4, duckTo: 0.25,
    render: (b, v) => {
      const low = v ? -2 : 0;
      driven(b, 0, 150, 0.34, 0.05);
      stone(b, 0, 0.3, 0.6, 1.6);
      [0.5, 0.9, 1.2].forEach((at, i) => {
        // Muffled by the shell; the crack it leaves is not.
        driven(b, at, 104 + i * 9, 0.62 + i * 0.12, 0.07, 3);
        driven(b, at, 214 + i * 14, 0.3 + i * 0.06, 0.04, 2);
        note(b, 'harp', [A4, C5, D5][i]! - 12 + low, at, 0.42);
        snap(b, at + 0.006, 0.14 + i * 0.07, 0.8);
        grains(b, at + 0.01, 0.2 + i * 0.1, 12 + i * 6, 0.1, 0.9);
      });
      // Not even an echo until the shell gives.
      const from = Math.floor(1.5 * b.data.length / 4.2);
      const fade = Math.floor(0.03 * b.data.length / 4.2);
      for (let i = from - fade; i < b.data.length; i++) b.data[i]! *= Math.max(0, (from - i) / fade);
      s(b, 'break', 1.7, 0.3, -3);
      note(b, 'bell', A4 - 12 + low, 1.7, 0.9);
      partials(b, 1.7, hz(A4 - 12 + low), 0.4, [[1, 0.8, 0.9], [2, 0.7, 0.7], [2.4, 0.4, 0.5], [3, 0.3, 0.4]], 0.002);
      [A4 - 12, E4, A4, C5, E5].forEach((m, i) => note(b, 'harp', m + low, 1.7 + i * 0.012, 0.6));
      const crown = [A5, C6, D6, E6, G6, A6, C7, C7 + 2, C7 + 4, C7 + 2, C7 + 7, C7 + 9];
      crown.forEach((m, i) => tap(b, 1.75 + i * 0.04, m + low, 0.21 + i * 0.012, 0.09 + i * 0.01));
      [A4, E5, A5, C6].forEach((m, i) => note(b, 'harp', m + low, 2.1 + i * 0.035, 0.72));
      note(b, 'bell', E5 + low, 2.1, 0.6);
      note(b, 'harp', C6 + 9 + low, 2.7, 0.34);
      for (let i = 0; i < 10; i++) tap(b, 2.3 + i * 0.11 + b.rand() * 0.05, [C7, C7 + 4, C7 + 7, A6][i % 4]! + low, 0.11 * (1 - i / 13), 0.1);
    },
  },
  /** The forge: gold runs, three blows at 1.4, 1.9 and 2.4, steam, horns at 2.9 and 3.6. */
  skinLegendary: {
    dur: 5.8, lufs: -16, prio: 5, bus: 'reward', grand: true, jitter: 0, duck: 5, duckTo: 0.18,
    render: (b) => {
      noise(b, 0, 0.3, { type: 'bp', f: 2400, to: 420, q: 0.8, a: 0.05, tau: 1.2, dur: 1.4, am: [11, 0.6] });
      noise(b, 0, 0.7, { type: 'bp', f: 320, to: 200, q: 0.8, a: 1.3, tau: 0.1, dur: 1.42, am: [8, 0.4] });
      ([[1.4, G4], [1.9, G4], [2.4, C5]] as const).forEach(([at, m], i) => {
        anvil(b, at, m, 0.5 + i * 0.08, 0.5 + i * 0.2);
        driven(b, at, 100, 0.8, 0.11, 3);
        driven(b, at, 205, 0.4, 0.05);
        grains(b, at + 0.02, 0.2, 14, 0.4, 1.4);
      });
      noise(b, 2.58, 0.2, { type: 'hp', f: 2600, q: 0.7, a: 0.16, tau: 0.25, dur: 1.1 });
      s(b, 'stab', 2.9, 0.7, -12);
      s(b, 'stab', 3.16, 0.7, -8);
      s(b, 'horns', 3.6, 1.1);
      s(b, 'timp', 3.6, 0.5);
      driven(b, 3.6, 170, 0.4, 0.045);
      for (let i = 0; i < 26; i++) disc(b, 3 + i * 0.07 + b.rand() * 0.03, 1900 + b.rand() * 1200, 0.05 * (1 - i / 40), 1.4);
    },
  },
  /** The observatory: a dome slides, rings from 1.8, star lines from 3.0, nothing from 4.8, the choir at 5.2, the name at 7.0. */
  skinCelestial: {
    dur: 9.0, lufs: -13, prio: 5, bus: 'reward', grand: true, jitter: 0, duck: 8, duckTo: 0.08,
    render: (b) => {
      noise(b, 0, 0.3, { type: 'bp', f: 380, q: 0.9, a: 0.3, tau: 0.3, dur: 0.95, am: [21, 0.5] });
      wood(b, 0.8, 0.3, 230, 0.06);
      noise(b, 0.3, 0.1, { type: 'bp', f: 700, to: 1500, q: 1, a: 2, tau: 1.5, dur: 4.4, am: [0.4, 0.5] });
      bowed(b, 1, C5, 0.2, 3.7, 1.4);
      bowed(b, 1.8, G5, 0.16, 2.9, 1.1);
      [G4, C5, D5, G5].forEach((m, i) => ring(b, 1.8 + i * 0.3, m, 0.34, 0.55));
      [E5, G5, A5, C6, C6 - 1, D6, E6, G6].forEach((m, i) => note(b, 'harp', m, 3 + i * 0.2, 0.42, { dur: Math.min(1, 1.78 - i * 0.2) }));
      s(b, 'choir', 5.2, 0.9, 0, { a: 0.08 });
      s(b, 'choir', 5.21, 0.6, 5, { a: 0.1 });
      s(b, 'choir', 6.2, 0.7, 7, { a: 0.6 });
      ring(b, 5.2, C6, 0.34, 0.8);
      bowed(b, 5.3, C6, 0.26, 3.4, 0.5);
      [G6, C7, C7 + 2, C7 + 4, C7 + 7].forEach((m, i) => ring(b, 7 + i * 0.075, m, 0.2, 0.4));
    },
  },
  /** Starts 0.9 s into its scene, in the dark: a heart, the stone, a voice alone, and the motif with all that the house has. */
  skinPrimordial: {
    dur: 12.6, lufs: -11, prio: 5, bus: 'reward', grand: true, jitter: 0, duck: 11.6, duckTo: 0,
    render: (b) => {
      for (const at of [0, 0.2, 0.8, 1]) {
        const a = at === 0.2 || at === 1 ? 0.28 : 0.5;
        driven(b, at, 55, a, 0.1, 3);
        driven(b, at, 180, a * 0.6, 0.05, 2);
      }
      snap(b, 1.5, 0.8, 0.8);
      grains(b, 1.5, 0.6, 60, 0.8, 0.9);
      roar(b, 1.52, 1.5, 0.3, 70);
      // One string, bowed low.
      for (const [at, m, dur] of [[2.9, 48, 1.2], [4, 45, 1.2], [5.1, 43, 1.7], [6.9, 60, 0.9], [7.6, 65, 1], [8.5, 67, 1.3]] as const) {
        [1, 0.7, 0.5, 0.34, 0.2, 0.12].forEach((a, i) => tone(b, at, hz(m) * (i + 1), a * 0.2, { a: 0.09, tau: dur * 0.6, dur, vib: [5.4, 0.004] }));
      }
      [C5, D5, E5, G5, A5, C6, D6, G6].forEach((m, i) => tap(b, 5.7 + i * 0.15, m, 0.24 + i * 0.015, 0.2));
      note(b, 'bell', C5, 6.9, 0.4);
      s(b, 'strings', 7.6, 0.3, 5, { a: 0.05, dur: 1 });
      note(b, 'bell', F5, 7.6, 0.4);
      s(b, 'strings', 8.5, 0.4, 7, { a: 0.05, dur: 1.2 });
      s(b, 'choir', 8.5, 0.4, 7, { a: 0.1, dur: 1.2 });
      note(b, 'bell', G5, 8.5, 0.45);
      s(b, 'roll', 8.85, 0.3);
      for (const [name, a, semi] of [['timp', 0.7, 5], ['boom', 0.4, 0], ['horns', 1.1, 5], ['choir', 0.9, 5], ['strings', 0.8, 5], ['gliss', 0.4, 5]] as const) s(b, name, 9.7, a, semi);
      note(b, 'bell', A5, 9.7, 0.7);
      for (let i = 0; i < 10; i++) tap(b, 9.7 + i * 0.08, [A6, C7, C7 + 5, C7 + 9][i % 4]!, 0.14, 0.2);
      driven(b, 11.75, 55, 0.2, 0.1, 3);
      driven(b, 11.75, 180, 0.12, 0.05, 2);
    },
  },
  /** One more of what you have: two tones melt into one, and the dust runs off. */
  dustPour: {
    dur: 1.6, lufs: -24, prio: 4, bus: 'reward', duck: 1, duckTo: 0.5,
    render: (b) => {
      for (const k of [1, 2.004]) {
        tone(b, 0, hz(E5) * k, 0.36 / k, { to: hz(G5) * k, glide: 0.3, a: 0.05, tau: 0.32, dur: 1.2 });
        tone(b, 0, hz(C6) * k, 0.3 / k, { to: hz(G5) * k, glide: 0.3, a: 0.05, tau: 0.32, dur: 1.2 });
      }
      tap(b, 0.32, G6, 0.2, 0.14);
      noise(b, 0.34, 0.12, { type: 'bp', f: 4200, to: 2600, q: 0.8, a: 0.12, tau: 0.3, dur: 1.1 });
      for (let i = 0; i < 44; i++) noise(b, 0.36 + Math.pow(i / 44, 1.3) * 0.95 + b.rand() * 0.02, 0.4 * (1 - i / 60), { type: 'bp', f: 2300 + b.rand() * 3400, q: 9, a: 0.0004, tau: 0.004 });
    },
  },
  /** A skin put on: what it is made of, set down on the bench. In the order of `matter`. */
  skinEquip: {
    dur: 0.8, lufs: -24, prio: 3, bus: 'reward', steps: 6,
    render: (b, v) => {
      noise(b, 0, 0.16, { type: 'bp', f: 800, to: 1700, q: 1, a: 0.05, tau: 0.03, dur: 0.12 });
      wood(b, 0.1, 0.3, 360, 0.022);
      matter(b, 0.1, v, 0.8);
      matter(b, 0.23, v, 0.34);
    },
  },
  /** The same under a blow, 8 dB below a Perfect. */
  skinBlow: {
    dur: 0.45, lufs: -25, prio: 2, bus: 'blow', steps: 6,
    render: (b, v) => { matter(b, 0.004, v, 0.8); },
  },

  // ----- Deep Dig -----
  // Blows and finds are new; the stairs and the boss of the dig wait for sound-voices.
  mineHit: {
    dur: 0.34, lufs: -22, prio: 3, bus: 'blow', variants: 6, jitter: 0.03,
    render: (b, v) => {
      // A steel point, not a hammer: higher, drier, with a tick of metal on top.
      const k = TAKE_PITCH[v]!;
      snap(b, 0, 0.7, k * 1.15);
      stone(b, 0, 1, k * 1.14, 0.75);
      driven(b, 0, 225 * k, 0.45, 0.024);
      brass(b, 0, 1980 * k, 0.12, 0.022);
      grains(b, 0.012, 0.3, 9, 0.1, k * 1.2);
      answers(b, 0.9);
    },
  },
  mineBreak: {
    dur: 0.6, lufs: -20, prio: 3, bus: 'blow', variants: 6, jitter: 0.03,
    render: (b, v) => {
      const k = TAKE_PITCH[v]!;
      snap(b, 0, 0.8, k * 0.95);
      stone(b, 0, 1, k * 0.82, 1.1);
      stone(b, 0.034, 0.6, k * 1.2, 0.8);
      driven(b, 0, 182 * k, 0.6, 0.042);
      tone(b, 0, 92, 0.2, { to: 60, glide: 0.06, a: 0.004, tau: 0.04 });
      grains(b, 0.04, 0.45, 26, 0.26, k * 0.8);
      s(b, v % 2 ? 'debrisA' : 'debrisB', 0.05, 0.4, -4 + v, { dur: 0.42 });
      answers(b, 1);
    },
  },
  mineFind: {
    dur: 0.7, lufs: -21, prio: 4, bus: 'reward', variants: 5, jitter: 0.003,
    render: (b, v) => {
      // Earth falls away from something that shines.
      grains(b, 0, 0.5, 14, 0.16, 0.7);
      const [x, y] = [[A5, E6], [G5, D6], [C6, G6], [D6, A6], [E5, C6]][v % 5]!;
      ring(b, 0.05, x!, 0.4, 0.12);
      ring(b, 0.14, y!, 0.5, 0.2);
    },
  },
  mineStairs: {
    dur: 2.0, lufs: -17, prio: 5, bus: 'reward', jitter: 0.004, duck: 1.6, duckTo: 0.45,
    render: (b) => {
      for (let i = 0; i < 4; i++) s(b, thudOf(i), i * 0.13, 0.5, -2 * i, { dur: 0.18 });
      run(b, 'harp', 0.05, [E5, C5, A4, E4], 0.13, 0.5);
      s(b, 'choir', 0.55, 0.35, -3, { a: 0.15, dur: 1.3 });
      note(b, 'celesta', E6, 0.65, 0.35);
    },
  },
  mineBoss: {
    dur: 2.4, lufs: -13, prio: 5, bus: 'voice', jitter: 0.004, duck: 2.2, duckTo: 0.3,
    render: (b) => {
      for (const at of [0, 0.42]) {
        s(b, 'boom', at, 0.7, -2);
        s(b, 'timp', at, 0.7, -4);
      }
      s(b, 'horns', 0.42, 0.6, -12, { dur: 0.55 });
      s(b, 'horns', 0.98, 0.5, -11);
      noise(b, 0, 0.3, { type: 'lp', f: 180, q: 1, a: 0.3, tau: 0.45, am: [19, 0.6] });
      s(b, 'debrisB', 0.5, 0.3, -5);
    },
  },

  // ----- Buddies -----
  // Still to come (sound-voices): one call for each buddy, chips by the tool, eggs and the hatching.
  /** A buddy's pick on the rock: a pin-prick of steel and the chip it knocks loose. */
  buddyPick: {
    dur: 0.2, lufs: -33, prio: 1, bus: 'voice', variants: 3, jitter: 0.035,
    render: (b, v) => {
      s(b, 'anvil', 0, 0.3, [16, 19, 14][v % 3]!, { dur: 0.12 });
      s(b, 'knock', 0, 0.75, [9, 12, 7][v % 3]!, { dur: 0.07 });
      s(b, crackOf(v), 0.002, 0.4, 6, { dur: 0.06 });
      s(b, 'knock', 0.085 + v * 0.014, 0.18, 17 - v * 2, { dur: 0.05 });
    },
  },
  /** Two small hands meet: three ragged slaps inside a fiftieth of a second, then a happy chirp. */
  highFive: {
    dur: 0.85, lufs: -20, prio: 4, bus: 'voice', variants: 2, jitter: 0.008,
    render: (b, v) => {
      for (const [at, a, tau] of [[0, 0.9, 0.004], [0.008, 1, 0.004], [0.017, 1.7, 0.026]] as const) {
        noise(b, at, a, { type: 'bp', f: 1350, q: 0.9, a: 0.0008, tau });
      }
      noise(b, 0.017, 0.6, { type: 'bp', f: 3300, q: 1.2, tau: 0.011 });
      s(b, 'thudA', 0.016, 0.45, 9, { dur: 0.1 });
      for (const [m, at] of [[v ? G6 : E6, 0.105], [v ? C7 : A6, 0.195]] as const) {
        tone(b, at, hz(m) * 0.84, 0.24, { to: hz(m), glide: 0.035, a: 0.008, tau: 0.045, dur: 0.2 });
        note(b, 'celesta', m, at, 0.45, { dur: 0.55 });
        note(b, 'marimba', m - 12, at, 0.25, { dur: 0.2 });
      }
      s(b, 'sparkle', 0.2, 0.16, 0, { dur: 0.55 });
    },
  },

  // ----- The pass, stars and seals -----
  /** The pass pays out: a purse set down, the coins in it, and a peal of small bells. */
  passClaim: {
    dur: 1.6, lufs: -17, prio: 4, bus: 'reward', duck: 0.6, duckTo: 0.6,
    render: (b) => {
      noise(b, 0, 0.3, { type: 'bp', f: 900, to: 450, q: 1.4, a: 0.02, tau: 0.03 });
      driven(b, 0.02, 190, 0.6, 0.035);
      for (let i = 0; i < 7; i++) disc(b, 0.03 + i * 0.03, 1700 + b.rand() * 1100, 0.2);
      [[0.2, G5], [0.4, E5], [0.6, C5], [0.8, G5]].forEach(([at, m]) => {
        note(b, 'bell', m!, at!, 0.6, { dur: 0.75 });
        brass(b, at!, hz(m!) * 3, 0.06, 0.03);
      });
    },
  },
  /** A star stamped on the card. First, second, third: each higher, and the last brings its chord. */
  starLand: {
    dur: 1.6, lufs: [-20, -18.5, -16], prio: 4, bus: 'reward', steps: 3,
    render: (b, v) => {
      const m = [G5, C6, E6][v]!;
      s(b, thudOf(v), 0, 0.85, 2 + v, { dur: 0.2 });
      s(b, 'knock', 0, 0.8, -4 + v * 2);
      s(b, 'anvil', 0.004, 0.15, 12, { dur: 0.3 });
      note(b, 'celesta', m, 0.012, 0.65);
      note(b, 'celesta', m + 12, 0.05, 0.26);
      note(b, 'vibes', m - 12, 0.012, 0.4, { dur: 0.8 });
      s(b, 'sparkle', 0.06, 0.24 + v * 0.06, 0, { dur: 0.75 + v * 0.3 });
      if (v < 2) return;
      s(b, 'stab', 0, 0.34);
      run(b, 'harp', 0.04, [C5, E5, G5, C6], 0.05, 0.34);
      note(b, 'bell', C6, 0.012, 0.2);
      note(b, 'celesta', G6, 0.1, 0.35);
      note(b, 'celesta', C7, 0.17, 0.4);
    },
  },
  /** A stiff card turned over: the flick of its edge, a breath of air, its face on the table. */
  cardFlip: {
    dur: 0.42, lufs: -29, prio: 2, bus: 'small', variants: 3, jitter: 0.03,
    render: (b, v) => {
      noise(b, 0, 0.55, { type: 'bp', f: 2600 + v * 250, q: 1.6, tau: 0.007 });
      noise(b, 0.01, 0.42, { type: 'bp', f: 900, to: 3600, q: 0.9, a: 0.06, tau: 0.03, dur: 0.2 });
      s(b, 'whoosh', 0, 0.3, 5 + v, { dur: 0.22 });
      s(b, 'knock', 0.13, 0.8, -1 + v, { dur: 0.1 });
      noise(b, 0.13, 0.4, { type: 'bp', f: 1700, q: 1.1, tau: 0.01 });
      note(b, 'marimba', [G5, A5, C6][v % 3]!, 0.132, 0.2, { dur: 0.15 });
    },
  },
  /** One more seal: a brass stamp pressed into wax, a step up the scale each time. */
  sealStep: {
    dur: 0.95, lufs: [-24, -23.4, -22.8, -22.2, -21.6, -21, -20.4, -19.5], prio: 3, bus: 'reward', steps: 8,
    render: (b, v) => {
      const m = STAIRS[v]!;
      s(b, 'thudA', 0, 0.55, 3, { dur: 0.14 });
      s(b, 'knock', 0, 0.6, -2 + v * 0.7);
      noise(b, 0.01, 0.14, { type: 'lp', f: 900, to: 400, q: 1, a: 0.015, tau: 0.03 });
      note(b, 'marimba', m, 0.02, 0.6);
      note(b, 'celesta', m, 0.02, 0.5);
      note(b, 'harp', m - 12, 0.02, 0.35);
      note(b, 'celesta', m + 12, 0.06, 0.16, { dur: 0.5 });
      if (v > 3) s(b, 'sparkle', 0.08, 0.06 + (v - 3) * 0.04, 0, { dur: 0.6 });
    },
  },

  // ----- Arriving -----
  /** Coming into a place: wind gathers and lifts, the view opens on that place's chord, the air settles. */
  arrival: {
    dur: 3.5, lufs: -16.5, prio: 5, bus: 'reward', steps: 9, duck: 2.6, duckTo: 0.28,
    render: (b, v) => {
      const at = 1.05;
      const c = PLACE_CHORDS[v]!;
      // The pads are major chords: over a minor place they stand a third up and turn it into a seventh.
      const pad = [0, 5, 0, 5, 0, 5, 5, 0, 5][v]!;
      noise(b, 0, 0.5, { type: 'lp', f: 260, to: 820, q: 0.8, a: 0.95, tau: 0.7, dur: 3.4, am: [0.8, 0.3] });
      noise(b, 0.05, 0.28, { type: 'bp', f: 420, to: 4200, q: 1.2, a: 0.98, tau: 0.09, dur: 1.5 });
      s(b, 'riser', 0, 0.26, 0, { from: 2.15 - at, a: 0.5, dur: at + 0.05 });
      s(b, 'strings', 0.2, 0.42, pad, { a: 0.8 });
      s(b, 'horns', at - 0.06, 0.5, pad, { a: 0.05 });
      s(b, 'timp', at, 0.42, [0, 2, 0, 5, -3, 2, 5, -5, 5][v]!);
      s(b, 'boom', at, 0.28);
      run(b, 'harp', at, c, 0.07, 0.45, { dur: 2 });
      run(b, 'celesta', at + 0.03, c.map((m) => (m > G5 + 2 ? m : m + 12)), 0.07, 0.36, { dur: 1.6 });
      note(b, 'bell', c[0]! < G4 ? c[0]! + 12 : c[0]!, at, 0.26);
      note(b, 'vibes', c[0]!, at, 0.4);
      s(b, 'sparkle', at + 0.12, 0.28);
      s(b, 'sparkle', at + 1.0, 0.12, -5);
      // One small sign of life or danger from the place itself.
      if (v === 0) for (const [t, f] of [[1.85, 2500], [1.97, 2900], [2.4, 2700]] as const) {
        tone(b, t, f, 0.045, { to: f * 1.3, glide: 0.07, a: 0.015, tau: 0.03 });
      }
      if (v === 1 || v === 5) s(b, 'debrisB', at + 0.02, 0.26, -7);
      if (v === 4) run(b, 'celesta', at + 0.7, [C7 + 4, C7, A6, E6], 0.11, 0.16, { dur: 0.6 });
      if (v === 5) noise(b, at, 0.5, { type: 'lp', f: 150, q: 1.1, a: 0.1, tau: 0.6, dur: 2.2, am: [7, 0.5] });
      if (v === 8) noise(b, at + 0.35, 0.22, { type: 'bp', f: 2400, to: 700, q: 0.7, a: 0.5, tau: 0.4, dur: 1.9 });
    },
  },

  // ----- Bosses -----
  // Still to come (sound-voices): these three share the Titans' old rumble.
  /** The boss gets up: two deep drums, the slab it lay on dragged aside, and a groan out of the rock. */
  bossEnter: {
    dur: 3.3, lufs: -12.5, prio: 5, bus: 'voice', duck: 2.6, duckTo: 0.18,
    render: (b) => {
      drum(b, 0, 0.75, -4);
      s(b, 'crackC', 0, 0.5, -5);
      // Stone dragged over stone, in the middle register so that a phone can say it too.
      noise(b, 0.1, 0.8, { type: 'bp', f: 380, to: 760, q: 1.1, a: 0.28, tau: 0.45, dur: 1.4, am: [17, 0.75] });
      s(b, 'debrisB', 0.16, 0.55, -5);
      drum(b, 0.55, 0.85, -4);
      roar(b, 0.58, 2.4, 1.5, 66);
      // It sags in pitch like a door that weighs a ton.
      for (const [k, a] of [[1, 0.24], [2, 0.32], [3, 0.3], [4, 0.2], [5.02, 0.12]] as const) {
        tone(b, 0.62, 98 * k, a, { to: 65.4 * k, glide: 1.7, a: 0.22, tau: 0.75, dur: 2.3, shape: 'tri', am: [13, 0.5] });
      }
      s(b, 'horns', 0.58, 1, -12);
      s(b, 'horns', 1.35, 0.8, -14);
      s(b, 'strings', 0.3, 0.45, -12, { a: 0.6 });
      drum(b, 1.35, 0.5, -6);
      s(b, 'debrisA', 1.2, 0.5, -4);
      s(b, 'debrisB', 1.85, 0.35, -2);
    },
  },
  /** Hurt, and angrier: the shell splits, it roars higher, and the drums close in. */
  bossPhase: {
    dur: 2.4, lufs: -13, prio: 5, bus: 'voice', duck: 1.6, duckTo: 0.28,
    render: (b) => {
      s(b, 'break', 0, 1, -2);
      s(b, 'crackC', 0, 0.8, -1);
      s(b, 'shatter', 0.01, 0.35, -5);
      s(b, 'boom', 0, 0.4, 0);
      roar(b, 0.06, 1.6, 1.6, 82);
      [0.5, 0.72, 0.9, 1.04].forEach((at, i) => drum(b, at, 0.42 + i * 0.1, -4 + i * 2));
      s(b, 'horns', 0.5, 0.75, -9, { dur: 0.56 });
      s(b, 'horns', 1.04, 1, -7);
      s(b, 'debrisB', 0.13, 0.6, -2);
      s(b, 'debrisA', 1.08, 0.4, -1);
    },
  },
  /** It comes apart and settles; then brass, bells and everything it was sitting on. */
  bossDown: {
    dur: 4.6, lufs: -11, prio: 5, bus: 'blow', duck: 3.4, duckTo: 0.1,
    render: (b) => {
      s(b, 'crackC', 0, 1, -3);
      s(b, 'break', 0, 1, -2);
      s(b, 'boom', 0, 0.9, -1);
      thump(b, 0, 0.8, 44);
      s(b, 'shatter', 0.02, 0.4, -4);
      for (const [at, semi, a] of [[0.12, -3, 0.65], [0.34, 0, 0.5], [0.62, -5, 0.4]] as const) {
        s(b, at < 0.3 ? 'debrisB' : 'debrisA', at, a, semi);
      }
      // Boulders bounce away, each hop shorter than the last.
      [0.3, 0.48, 0.61, 0.7].forEach((at, i) => s(b, thudOf(i), at, 0.5 - i * 0.09, -4 + i * 2, { dur: 0.25 }));
      s(b, 'stab', 0.86, 0.42, -5);
      s(b, 'stab', 1.0, 0.5, -5);
      s(b, 'stab', 1.14, 0.58);
      s(b, 'horns', 1.3, 0.95);
      s(b, 'timp', 1.3, 0.75);
      s(b, 'boom', 1.3, 0.35, 2);
      s(b, 'choir', 1.26, 0.5, 0, { a: 0.06 });
      s(b, 'strings', 1.35, 0.45);
      s(b, 'gliss', 1.26, 0.45);
      note(b, 'bell', C6, 1.3, 0.28);
      note(b, 'bell', G5, 1.3, 0.22);
      run(b, 'celesta', 1.42, [C6, E6, G6, C7, C7 + 4], 0.09, 0.42);
      coins(b, 1.5, 0.14, 22, 1.3);
      s(b, 'sparkle', 1.45, 0.4);
      s(b, 'sparkle', 2.5, 0.22, -5);
    },
  },

  // ----- Perks and the rules of a place -----
  /** The charge fills to the brim and locks: a climbing hum, the catch, a held fifth. */
  perkFull: {
    dur: 1.5, lufs: -18, prio: 4, bus: 'reward', duck: 0.8, duckTo: 0.6,
    render: (b) => {
      const at = 0.42;
      for (const k of [1, 2.01, 3]) {
        tone(b, 0, 196 * k, 0.22 / k, { to: 392 * k, glide: at, a: at * 0.92, tau: 0.03, dur: at + 0.05, shape: 'tri', am: [26, 0.35] });
      }
      noise(b, 0, 0.18, { type: 'bp', f: 700, to: 5200, q: 1.6, a: at, tau: 0.02, dur: at + 0.04 });
      ratchet(b, 0.09, 5, 0.3, 0.075, 0.84);
      s(b, 'knock', at, 1, -4);
      s(b, 'thudA', at, 0.6, 1, { dur: 0.2 });
      s(b, 'anvil', at, 0.3, 7, { dur: 0.7 });
      run(b, 'celesta', at + 0.01, [G5, D6, G6], 0.045, 0.52);
      note(b, 'bell', G5, at + 0.01, 0.26);
      note(b, 'vibes', G4, at + 0.01, 0.4);
      s(b, 'sparkle', at + 0.08, 0.24, 2, { dur: 0.9 });
    },
  },
  /** All of it let go at once: a rush, a push, and a shower of light. */
  perkSpend: {
    dur: 1.3, lufs: -17, prio: 4, bus: 'reward', duck: 0.7, duckTo: 0.55,
    render: (b) => {
      noise(b, 0, 0.8, { type: 'bp', f: 420, to: 3600, q: 0.9, a: 0.13, tau: 0.1, dur: 0.6 });
      driven(b, 0.14, 215, 0.7, 0.045);
      noise(b, 0.14, 0.5, { type: 'bp', f: 2400, to: 900, q: 0.7, a: 0.002, tau: 0.03 });
      for (let i = 0; i < 14; i++) tap(b, 0.17 + i * i * 0.0042, [C7 + 12, C7 + 7, C7 + 4, C7, A6][i % 5]!, 0.2 * (1 - i / 20), 0.05);
    },
  },
  /** The place's own mark, struck clean: one clear ring. */
  ruleHit: {
    dur: 1.2, lufs: -21, prio: 3, bus: 'reward',
    render: (b) => {
      s(b, 'knock', 0, 0.22, 5);
      s(b, 'anvil', 0, 0.14, 12, { dur: 0.3 });
      ring(b, 0, G6, 0.3, 0.26);
      note(b, 'celesta', G6, 0, 0.42);
      note(b, 'bell', G5, 0, 0.18, { dur: 1 });
      note(b, 'vibes', C5, 0, 0.24, { dur: 0.7 });
    },
  },
  /** One piece of a star: a pling that climbs while they keep coming. */
  rulePiece: {
    dur: 0.65, lufs: -27, prio: 2, bus: 'small', steps: 8,
    render: (b, v) => {
      const m = STAIRS[v + 5]!;
      note(b, 'celesta', m, 0, 0.8, { dur: 0.6 });
      note(b, 'marimba', m - 12, 0, 0.3, { dur: 0.18 });
      tone(b, 0.002, hz(m + 12), 0.08, { a: 0.003, tau: 0.07 });
      note(b, 'celesta', m + 7, 0.05, 0.2, { dur: 0.35 });
      s(b, 'sparkle', 0.03, 0.12 + v * 0.012, 0, { dur: 0.4 });
    },
  },
} satisfies Record<string, CueDef>;

export type CueName = keyof typeof CUES;

/** Highest sample a cue may reach; anything over it is rounded off softly. */
const CEILING = 0.79;

/** Scale a finished take to its target loudness, rounding off any peak that would clip. */
function master(d: Float32Array, lufs: number): void {
  const knee = CEILING * 0.7;
  // Rounding takes a little back, so a peaky take is aimed twice.
  for (let round = 0; round < 3; round++) {
    const off = lufs - 20 * Math.log10(CHAIN_GAIN) - loudness(d);
    if (round && off < 0.3) return;
    const gain = Math.pow(10, off / 20);
    for (let i = 0; i < d.length; i++) {
      const v = d[i]! * gain;
      const a = Math.abs(v);
      d[i] = a <= knee ? v : Math.sign(v) * (knee + (CEILING - knee) * Math.tanh((a - knee) / (CEILING - knee)));
    }
  }
}

/** Ticks and the interface stay under 6 kHz, blows go to 10, what is worth having to 13. */
export function topOf(def: CueDef): number {
  if (def.lp) return def.lp;
  if (def.bus === 'small') return 5800;
  if (def.bus === 'blow') return 10000;
  return def.bus === 'reward' && def.prio >= 4 ? 13000 : 9000;
}

/** Render one take of a cue into samples at RENDER_RATE. */
export function renderCue(name: CueName, variant = 0): Float32Array {
  const def: CueDef = CUES[name];
  let seed = 2166136261;
  for (let i = 0; i < name.length; i++) seed = Math.imul(seed ^ name.charCodeAt(i), 16777619);
  const b = createBuf(def.dur, (seed + variant * 7919) >>> 0);
  def.render(b, variant);
  lowpass(b.data, topOf(def));
  // A long sound is let go of, never cut off.
  if (def.dur > 0.9 && (def.bus === 'reward' || def.prio >= 4)) {
    const from = Math.floor(b.data.length * 0.66);
    const n = b.data.length - from;
    for (let i = 0; i < n; i++) b.data[from + i]! *= 0.5 + 0.5 * Math.cos((Math.PI * i) / n);
  }
  // finish() softens both ends so nothing clicks; master() then sets the level.
  const d = finish(b, 0.5);
  master(d, typeof def.lufs === 'number' ? def.lufs : def.lufs[Math.min(variant, def.lufs.length - 1)]!);
  return d;
}
