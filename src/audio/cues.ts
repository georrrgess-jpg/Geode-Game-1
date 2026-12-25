/**
 * The sound palette: stone, wood, brass and crystal, built in layers.
 *
 * Every cue is a small recipe over the recorded stems in src/assets/sfx/ (rendered by
 * sfx/render.py: FluidR3 instruments and synthesised rock, metal and air) plus a little live
 * synthesis. A cue is mixed once into a mono buffer, so playing it costs one source.
 *
 * The cues listed in assets/sfx/takes.ts (breaks, strikes, the vault and the mine) also have
 * several richer recorded takes (music/takes.py). Those play once they have been fetched; the
 * recipe here covers for them until then, and wherever files cannot be loaded.
 *
 * Loudness is written down, not left to chance: `lufs` is the loudest 400 ms (K-weighted) the
 * cue should reach at the speaker with the effects slider full. The ladder:
 * ticks, pickups and taps -39 to -34, interface -33 to -30, strikes miss < good < perfect <
 * jackpot, rarities common < rare < epic < mythic, claims and level-ups near the top.
 * The more often a cue fires, the quieter, rounder and more varied it is.
 */
import {
  createBuf, finish, loudness, lowpass, mixSample, noise, partials, tone, type Buf, type LayerOpts,
} from './synth';

export type BusName = 'perc' | 'chime' | 'ui';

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
  /** Top-end roll-off in Hz (default 6800): lower for anything that fires often. */
  lp?: number;
  bus: BusName;
  /** Number of different takes, to stop repeats sounding mechanical. */
  variants?: number;
  /** A written ladder of takes instead: the caller says which one, and none of them is varied. */
  steps?: number;
  /** Random playback-rate spread of those takes (default 0.025; small for tuned sounds). */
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

// ---------- Cue table ----------

function ladder(midi: number): CueDef {
  return {
    dur: 0.8, lufs: -27, prio: 3, bus: 'chime', lp: 5000,
    render: (b) => {
      note(b, 'celesta', midi, 0, 1, { dur: 0.75 });
      note(b, 'harp', midi - 12, 0, 0.45, { dur: 0.6 });
      note(b, 'celesta', midi + 12, 0.045, 0.14, { dur: 0.4 });
    },
  };
}

export const CUES = {
  // ----- Interface -----
  uiTap: {
    dur: 0.16, lufs: -36, prio: 2, bus: 'ui', variants: 4, lp: 4500,
    render: (b, v) => {
      s(b, 'knock', 0, 0.9, [3, 4, 2, 5][v % 4]!, { dur: 0.1 });
      note(b, 'marimba', C6, 0.004, 0.12, { dur: 0.09 });
    },
  },
  /** The big chunky button: body, knock and a tiny upward bounce. */
  uiPress: {
    dur: 0.28, lufs: -30, prio: 3, bus: 'ui', variants: 4, lp: 5000,
    render: (b, v) => {
      s(b, thudOf(v), 0, 0.45, 8, { dur: 0.14 });
      s(b, 'knock', 0, 0.9, -3 + (v % 2));
      s(b, 'knock', 0.05, 0.35, 5 + (v % 3));
      note(b, 'marimba', G5, 0.05, 0.14, { dur: 0.16 });
    },
  },
  uiOpen: {
    dur: 0.55, lufs: -31, prio: 2, bus: 'ui',
    render: (b) => {
      s(b, 'whoosh', 0, 0.45, 4);
      s(b, 'knock', 0.02, 0.35, -2);
      note(b, 'harp', E5, 0.05, 0.4);
      note(b, 'harp', A5, 0.105, 0.45);
      note(b, 'celesta', E6, 0.11, 0.12);
    },
  },
  uiClose: {
    dur: 0.45, lufs: -33, prio: 2, bus: 'ui', lp: 6000,
    render: (b) => {
      s(b, 'whoosh', 0, 0.4, -3);
      note(b, 'harp', A5, 0, 0.35, { dur: 0.3 });
      note(b, 'harp', E5, 0.06, 0.4, { dur: 0.35 });
      s(b, 'knock', 0.1, 0.5, -5);
    },
  },
  uiTick: {
    dur: 0.09, lufs: -37, prio: 1, bus: 'ui', lp: 4000,
    render: (b) => { s(b, 'knock', 0, 1, 9, { dur: 0.08 }); },
  },
  /** A tutorial step done. */
  step: {
    dur: 0.8, lufs: -26, prio: 3, bus: 'chime',
    render: (b) => {
      note(b, 'marimba', G5, 0, 0.7);
      note(b, 'marimba', C6, 0.09, 0.8);
      note(b, 'celesta', C6, 0.09, 0.4);
      s(b, 'sparkle', 0.12, 0.1, 0, { dur: 0.45 });
    },
  },
  /** One reward card landing (the player climbs a chord by pitching this up). */
  reward: {
    dur: 0.8, lufs: -23, prio: 4, bus: 'chime', lp: 6000,
    render: (b) => {
      s(b, 'knock', 0, 0.35, 2);
      note(b, 'celesta', C6, 0.01, 0.75, { dur: 0.7 });
      note(b, 'celesta', E6, 0.075, 0.55, { dur: 0.6 });
      note(b, 'vibes', C5, 0.01, 0.35, { dur: 0.6 });
      s(b, 'sparkle', 0.08, 0.16, 0, { dur: 0.5 });
    },
  },

  // ----- Cinematic -----
  introRise: {
    dur: 3.0, lufs: -17, prio: 5, bus: 'chime', duck: 3.2, lp: 5200,
    render: (b) => {
      s(b, 'riser', 0, 0.9);
      s(b, 'strings', 0.5, 0.18, -5, { a: 1.2, dur: 2.4 });
      s(b, 'cymbal', 1.45, 0.28);
      s(b, 'roll', 1.85, 0.28, 0, { a: 0.5 });
    },
  },
  /** The film opens outdoors: a low wind, a few crickets and one far-off warm note. */
  introDusk: {
    dur: 3.1, lufs: -32, prio: 3, bus: 'chime', lp: 6500,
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
    dur: 1.4, lufs: -21, prio: 4, bus: 'perc', lp: 6500,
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
    dur: 1.2, lufs: -27, prio: 3, bus: 'chime', lp: 5200,
    render: (b) => {
      noise(b, 0, 0.3, { type: 'bp', f: 500, to: 2400, q: 0.9, a: 0.3, tau: 0.14, dur: 0.9 });
      s(b, 'whoosh', 0.05, 0.35, -6);
      run(b, 'harp', 0.12, [C5, E5, G5, A5, C6], 0.07, 0.3);
    },
  },
  introImpact: {
    dur: 3.4, lufs: -10, prio: 5, bus: 'chime', duck: 2.6,
    render: (b) => {
      s(b, 'boom', 0, 0.85);
      s(b, 'timp', 0, 0.7);
      s(b, 'break', 0, 1, -2);
      s(b, 'crackC', 0.005, 0.8, -3);
      s(b, 'debrisB', 0.14, 0.55);
      s(b, 'debrisA', 0.6, 0.3, -2);
      s(b, 'horns', 0.03, 0.6);
      s(b, 'choir', 0.04, 0.5);
      s(b, 'gliss', 0.06, 0.35);
      note(b, 'bell', C5, 0.02, 0.28);
      s(b, 'sparkle', 0.18, 0.4);
      s(b, 'sparkle', 0.9, 0.2, -5);
    },
  },
  logo: {
    dur: 2.8, lufs: -16, prio: 5, bus: 'chime', duck: 2,
    render: (b) => {
      // The first four notes of the title theme.
      [C5, F5, G5, A5].forEach((m, i) => {
        const at = [0, 0.18, 0.36, 0.46][i]!;
        note(b, 'celesta', m, at, i === 3 ? 0.8 : 0.6);
        note(b, 'harp', m - 12, at, 0.4);
      });
      s(b, 'strings', 0.42, 0.45, 5, { a: 0.12 });
      note(b, 'vibes', F5 - 12, 0.46, 0.4);
      note(b, 'celesta', A5 + 12, 0.62, 0.22);
      s(b, 'sparkle', 0.55, 0.28);
    },
  },
  denied: {
    dur: 0.34, lufs: -33, prio: 2, bus: 'ui', variants: 2, lp: 2200, jitter: 0.012,
    render: (b, v) => {
      // Two soft, round "bup"s: "not yet", never a buzzer.
      note(b, 'marimba', C4 + v * 0.2, 0, 0.8, { a: 0.012, dur: 0.12 });
      note(b, 'marimba', C4 - 3 + v * 0.2, 0.11, 0.7, { a: 0.012, dur: 0.18 });
      s(b, 'knock', 0, 0.2, -9);
    },
  },
  claim: {
    dur: 1.1, lufs: -18, prio: 4, bus: 'chime', lp: 6000,
    render: (b) => {
      s(b, 'knock', 0, 0.45);
      s(b, 'coinA', 0.015, 0.25);
      note(b, 'harp', G5, 0.02, 0.6);
      note(b, 'harp', C6, 0.09, 0.65);
      note(b, 'celesta', E6, 0.16, 0.6);
      note(b, 'vibes', C5, 0.16, 0.4);
      s(b, 'sparkle', 0.18, 0.22, 0, { dur: 0.8 });
    },
  },
  buy: {
    dur: 0.6, lufs: -21, prio: 3, bus: 'ui', lp: 5500,
    render: (b) => {
      s(b, 'knock', 0, 0.55, -2);
      s(b, 'coinA', 0.02, 0.7, -2);
      s(b, 'coinB', 0.085, 0.5);
      s(b, 'anvil', 0.03, 0.12, 12, { dur: 0.3 });
      note(b, 'celesta', E6, 0.1, 0.3, { dur: 0.45 });
    },
  },
  celebrate: {
    dur: 1.6, lufs: -18, prio: 4, bus: 'chime',
    render: (b) => {
      run(b, 'harp', 0, [C5, E5, G5, C6], 0.075, 0.55);
      run(b, 'celesta', 0.02, [C5, E5, G5, C6], 0.075, 0.35);
      note(b, 'celesta', G6, 0.32, 0.32);
      s(b, 'strings', 0.2, 0.35, 0, { a: 0.1, dur: 1.3 });
      s(b, 'sparkle', 0.28, 0.24);
    },
  },

  // ----- Workbench -----
  /** A fresh rock dropping onto the bench. */
  thud: {
    dur: 0.5, lufs: -28, prio: 2, bus: 'perc', variants: 4, lp: 4200,
    render: (b, v) => {
      s(b, thudOf(v), 0, 0.85, -2 + b.rand() * 3);
      s(b, 'knock', 0.006, 0.16, -10);
      s(b, 'debrisA', 0.025, 0.16, -3 + v, { dur: 0.32 });
      s(b, thudOf(v + 1), 0.12 + b.rand() * 0.02, 0.16, 2, { dur: 0.2 });
    },
  },
  /** Several tons land: the bench jumps and the tools on it rattle. */
  megaThud: {
    dur: 1.5, lufs: -15, prio: 5, bus: 'perc', lp: 5500, duck: 0.7, duckTo: 0.4,
    render: (b) => {
      s(b, 'thudB', 0, 1, -5);
      s(b, 'boom', 0, 0.8, 1);
      s(b, 'timp', 0, 0.55, -5);
      s(b, 'crackC', 0.02, 0.4, -4);
      s(b, 'debrisB', 0.08, 0.4, -3);
      s(b, 'thudA', 0.19, 0.4, -2);
      for (const [at, semi] of [[0.2, 7], [0.27, 12], [0.36, 4]] as const) s(b, 'anvil', at, 0.07, semi, { dur: 0.2 });
      note(b, 'bell', G4, 0.13, 0.13);
    },
  },
  spawnRare: {
    dur: 1.0, lufs: -27, prio: 2, bus: 'chime', lp: 6000,
    render: (b) => {
      note(b, 'celesta', E6, 0, 0.45, { a: 0.008, dur: 0.8 });
      note(b, 'celesta', A6, 0.1, 0.5, { a: 0.008, dur: 0.8 });
      s(b, 'sparkle', 0.12, 0.18, 0, { dur: 0.7 });
    },
  },
  spawnEpic: {
    dur: 1.8, lufs: -22, prio: 4, bus: 'chime',
    render: (b) => {
      s(b, 'cymbal', 0, 0.2, 0, { from: 0.85, a: 0.2, dur: 0.6 });
      s(b, 'choir', 0.05, 0.4, 5, { a: 0.15, dur: 1.6 });
      run(b, 'celesta', 0.24, [A5, C6, E6], 0.085, 0.5);
      note(b, 'vibes', A4, 0.24, 0.35);
      s(b, 'sparkle', 0.4, 0.26);
    },
  },
  spawnMythic: {
    dur: 2.9, lufs: -16, prio: 5, bus: 'chime', duck: 2, duckTo: 0.28,
    render: (b) => {
      s(b, 'cymbal', 0, 0.3, 0, { from: 0.8 });
      s(b, 'choir', 0.12, 0.55, 0, { a: 0.2 });
      s(b, 'timp', 0.44, 0.55);
      s(b, 'boom', 0.44, 0.35);
      s(b, 'strings', 0.42, 0.3);
      note(b, 'bell', C5, 0.44, 0.45);
      run(b, 'celesta', 0.48, [G5, C6, E6, G6, C7], 0.07, 0.4);
      s(b, 'sparkle', 0.6, 0.36);
      s(b, 'sparkle', 1.25, 0.18, -5);
    },
  },
  spawnGold: {
    dur: 2.8, lufs: -15, prio: 5, bus: 'chime', duck: 1.9, duckTo: 0.28, lp: 6000,
    render: (b) => {
      s(b, 'gliss', 0, 0.6);
      s(b, 'choir', 0.1, 0.35, 7, { a: 0.15 });
      coins(b, 0.18, 0.22, 24, 1.0);
      note(b, 'bell', G5, 0.34, 0.3);
      run(b, 'celesta', 0.36, [C6, E6, G6, C7], 0.09, 0.3);
      s(b, 'sparkle', 0.45, 0.35, 0);
    },
  },
  whoosh: {
    dur: 0.32, lufs: -33, prio: 2, bus: 'perc', variants: 4, lp: 3400,
    render: (b, v) => {
      s(b, 'whoosh', 0, 1, [-2, 0, 1.5, -1][v % 4]!);
    },
  },
  miss: {
    dur: 0.45, lufs: -28, prio: 3, bus: 'perc', variants: 4, lp: 2600,
    render: (b, v) => {
      // A dull, soft "tock": clearly weaker, never scolding.
      s(b, 'knock', 0, 0.8, -9 + (v % 3));
      s(b, thudOf(v), 0, 0.45, -3, { dur: 0.22 });
      s(b, 'debrisA', 0.05, 0.12, -5 + v, { dur: 0.25 });
    },
  },
  good: {
    dur: 0.8, lufs: -21, prio: 3, bus: 'perc', variants: 4, lp: 5600, jitter: 0.02,
    render: (b, v) => {
      s(b, crackOf(v), 0, 0.6, -1 + b.rand() * 2);
      s(b, thudOf(v), 0, 0.8, -1 + b.rand() * 2);
      s(b, 'knock', 0.004, 0.25, -2);
      note(b, 'celesta', E6, 0.014, 0.2, { dur: 0.5 });
      note(b, 'vibes', E5, 0.014, 0.16, { dur: 0.4 });
      s(b, v % 2 ? 'debrisA' : 'debrisB', 0.07, 0.18, b.rand() * 3, { dur: 0.6 });
    },
  },
  perfect: {
    dur: 1.6, lufs: -16, prio: 4, bus: 'perc', variants: 3, jitter: 0.008,
    render: (b, v) => {
      s(b, crackOf(v + 1), 0, 0.8, 1);
      s(b, thudOf(v), 0, 0.85);
      s(b, 'thudB', 0, 0.3, -7);
      note(b, 'vibes', C5, 0.008, 0.45);
      note(b, 'celesta', C6, 0.012, 0.5);
      note(b, 'celesta', G6, 0.045, 0.36);
      note(b, 'harp', E5, 0.022, 0.3);
      s(b, 'sparkle', 0.08, 0.28, [0, -5, 5][v % 3]!, { dur: 1.1 });
      s(b, 'debrisA', 0.11, 0.2, v);
    },
  },
  jackpot: {
    dur: 2.9, lufs: -11, prio: 5, bus: 'perc', duck: 1.6, duckTo: 0.3,
    render: (b) => {
      s(b, 'crackB', 0, 0.9, 1);
      s(b, 'break', 0, 0.8);
      s(b, 'boom', 0, 0.55, 3);
      s(b, 'timp', 0.01, 0.5);
      s(b, 'gliss', 0.03, 0.6);
      s(b, 'stab', 0.1, 0.55);
      s(b, 'horns', 0.27, 0.65);
      s(b, 'choir', 0.24, 0.3);
      coins(b, 0.3, 0.16, 18, 0.9);
      run(b, 'celesta', 0.3, [C6, E6, G6, C7], 0.085, 0.38);
      note(b, 'bell', C6, 0.3, 0.22);
      s(b, 'sparkle', 0.4, 0.4);
    },
  },
  ladder0: ladder(C5),
  ladder1: ladder(D5),
  ladder2: ladder(E5),
  ladder3: ladder(G5),
  ladder4: ladder(A5),
  ladder5: ladder(C6),
  /** A Mega-Geode taking a hit without opening. */
  megaHit: {
    dur: 0.65, lufs: -19, prio: 3, bus: 'perc', lp: 5000,
    render: (b) => {
      s(b, 'thudB', 0, 0.9, -3);
      s(b, 'crackC', 0.008, 0.7, -4);
      s(b, 'debrisA', 0.05, 0.35, -3);
      tone(b, 0.02, 280, 0.12, { to: 560, glide: 0.2, a: 0.04, tau: 0.09, shape: 'tri' });
    },
  },
  splitStone: {
    dur: 0.95, lufs: -21, prio: 3, bus: 'perc', variants: 4, lp: 4800, jitter: 0.045,
    render: (b, v) => {
      s(b, 'whoosh', 0, 0.16, -6);
      s(b, 'break', 0.085, 0.55, [-2, 1, 3, 0][v % 4]!);
      s(b, 'knock', 0.1, 0.4, -5 + v);
      s(b, v % 2 ? 'debrisA' : 'debrisB', 0.13, 0.42, -2 + b.rand() * 4);
    },
  },
  splitBig: {
    dur: 2.0, lufs: -13, prio: 5, bus: 'perc', duck: 1, jitter: 0.03,
    render: (b) => {
      s(b, 'boom', 0, 0.75);
      s(b, 'timp', 0, 0.5);
      s(b, 'break', 0, 1, -3);
      s(b, 'crackC', 0.005, 0.7, -2);
      s(b, 'debrisB', 0.12, 0.55, -2);
      s(b, 'debrisA', 0.5, 0.35, 1);
      run(b, 'harp', 0.14, [G4, C5, E5, G5, C6], 0.065, 0.4);
      s(b, 'sparkle', 0.34, 0.3);
    },
  },
  // Break-open stings, one per rarity.
  /** A few loose pebbles after a break, at their own moment. */
  splitTail: {
    dur: 0.6, lufs: -31, prio: 1, bus: 'perc', variants: 4, lp: 4500, jitter: 0.07,
    render: (b, v) => {
      s(b, v % 2 ? 'debrisA' : 'debrisB', 0, 0.8, -1 + v, { dur: 0.45 });
    },
  },
  splitCommon: {
    dur: 0.8, lufs: -25, prio: 3, bus: 'chime', variants: 3, lp: 6000, jitter: 0.004,
    render: (b, v) => {
      const [a, c] = [[C6, G6], [E6, A6], [D6, G6]][v % 3]!;
      note(b, 'celesta', a!, 0, 0.5, { dur: 0.5 });
      note(b, 'celesta', c!, 0.055, 0.4, { dur: 0.6 });
    },
  },
  splitRare: {
    dur: 1.1, lufs: -20, prio: 3, bus: 'chime', lp: 6000, jitter: 0.004, duck: 0.6, duckTo: 0.6,
    render: (b) => {
      run(b, 'celesta', 0, [E6, A6], 0.075, 0.5, { dur: 0.9 });
      note(b, 'harp', E5, 0, 0.4);
      s(b, 'sparkle', 0.1, 0.2, 0, { dur: 0.8 });
    },
  },
  splitEpic: {
    dur: 1.9, lufs: -16, prio: 4, bus: 'chime', jitter: 0.004, duck: 1.6, duckTo: 0.4,
    render: (b) => {
      s(b, 'cymbal', 0, 0.16, 0, { from: 1.0 });
      s(b, 'gliss', 0.04, 0.5);
      s(b, 'choir', 0.12, 0.4, 5, { a: 0.1, dur: 1.6 });
      run(b, 'celesta', 0.2, [A5, C6, E6, A6], 0.07, 0.42);
      s(b, 'sparkle', 0.34, 0.3);
    },
  },
  splitMythic: {
    dur: 3.0, lufs: -12, prio: 5, bus: 'chime', duck: 2.8, duckTo: 0.22, jitter: 0.004,
    render: (b) => {
      s(b, 'boom', 0, 0.45);
      s(b, 'gliss', 0.02, 0.55);
      s(b, 'timp', 0.3, 0.6);
      s(b, 'stab', 0.14, 0.4, -5);
      s(b, 'horns', 0.32, 0.65);
      s(b, 'choir', 0.2, 0.5, 0, { a: 0.12 });
      s(b, 'strings', 0.3, 0.35);
      note(b, 'bell', C6, 0.34, 0.25);
      run(b, 'celesta', 0.42, [G5, C6, E6, A6, C7], 0.085, 0.38);
      s(b, 'sparkle', 0.5, 0.42);
      s(b, 'sparkle', 1.3, 0.2, -5);
    },
  },
  splitGold: {
    dur: 2.8, lufs: -12, prio: 5, bus: 'chime', duck: 2.4, duckTo: 0.25, lp: 6000, jitter: 0.006,
    render: (b) => {
      s(b, 'boom', 0, 0.45, 3);
      coins(b, 0.04, 0.3, 46, 1.6);
      s(b, 'gliss', 0.08, 0.45);
      s(b, 'horns', 0.2, 0.55);
      note(b, 'bell', C6, 0.36, 0.22);
      run(b, 'celesta', 0.4, [C6, E6, G6, C7], 0.09, 0.3);
      s(b, 'sparkle', 0.4, 0.34, 0);
    },
  },

  // ----- Pickups and ticks -----
  coin: {
    dur: 0.22, lufs: -36, prio: 1, bus: 'ui', variants: 4, lp: 4200, jitter: 0.01,
    render: (b, v) => {
      // A small warm "plink" well under a real coin's ring, so a long fountain stays easy.
      s(b, v % 2 ? 'coinA' : 'coinB', 0, 0.9, v % 2 ? -3 : -5, { a: 0.002, dur: 0.18 });
      note(b, 'marimba', E6, 0.002, 0.18, { dur: 0.14 });
    },
  },
  gem: {
    dur: 0.6, lufs: -34, prio: 2, bus: 'chime', variants: 3, lp: 5000, jitter: 0.006,
    render: (b, v) => {
      note(b, 'celesta', C6, 0, 0.8, { a: 0.004, dur: 0.45 });
      note(b, 'celesta', G6, 0.048, 0.45, { a: 0.004, dur: 0.45 });
      s(b, 'sparkle', 0.05, 0.08, [0, -5, 5][v % 3]!, { dur: 0.3 });
    },
  },
  /** A buddy chips the waiting rock: a pebble-sized "tk", felt more than heard. */
  buddyChip: {
    dur: 0.1, lufs: -39, prio: 1, bus: 'perc', variants: 4, lp: 3500,
    render: (b, v) => {
      s(b, 'knock', 0, 0.9, [7, 10, 8, 12][v % 4]!, { dur: 0.07 });
      s(b, crackOf(v), 0.002, 0.22, 7, { dur: 0.05 });
    },
  },
  recutTick: {
    dur: 0.12, lufs: -32, prio: 2, bus: 'ui', lp: 4000,
    render: (b) => {
      note(b, 'marimba', C6, 0, 0.8, { dur: 0.1 });
      s(b, 'knock', 0, 0.5, 7, { dur: 0.08 });
    },
  },
  recutOffer: {
    dur: 1.0, lufs: -22, prio: 3, bus: 'chime', lp: 6000,
    render: (b) => {
      note(b, 'celesta', D6, 0, 0.65, { dur: 0.7 });
      note(b, 'celesta', G6, 0.13, 0.7, { dur: 0.8 });
      note(b, 'harp', G5, 0.13, 0.35);
    },
  },
  recutWin: {
    dur: 2.0, lufs: -13, prio: 5, bus: 'chime', duck: 1.3, lp: 6500,
    render: (b) => {
      s(b, 'anvil', 0, 0.2, 9, { dur: 0.6 });
      s(b, 'stab', 0.03, 0.5);
      s(b, 'horns', 0.18, 0.55, 0, { dur: 1.5 });
      run(b, 'celesta', 0.04, [G5, C6, E6, G6, C7], 0.07, 0.45);
      coins(b, 0.2, 0.14, 12, 0.6);
      s(b, 'sparkle', 0.36, 0.32);
    },
  },
  /** The stone chips: a glassy crack, then a small shrug. */
  recutFail: {
    dur: 1.1, lufs: -20, prio: 4, bus: 'perc', lp: 6000,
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
    dur: 1.4, lufs: [-18, -16.5, -15], prio: 5, bus: 'chime', steps: 3, lp: 7000, duck: 0.6,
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
    dur: 1.1, lufs: -25, prio: 3, bus: 'chime', steps: 3, lp: 5000,
    render: (b, v) => {
      s(b, 'strings', 0, 0.35, v * 2, { a: 0.25, dur: 1.0 });
      note(b, 'marimba', D5 + v * 2, 0.02, 0.5);
      note(b, 'marimba', D5 + v * 2, 0.24, 0.6);
      note(b, 'celesta', A5 + v * 2, 0.24, 0.2);
    },
  },
  /** Taking the money: a stamp on the bill, then coins. */
  recutBank: {
    dur: 1.2, lufs: -17, prio: 4, bus: 'ui', lp: 6000,
    render: (b) => {
      s(b, 'thudA', 0, 0.8, 1, { dur: 0.2 });
      s(b, 'knock', 0, 0.8, -6);
      coins(b, 0.1, 0.4, 14, 0.6);
      run(b, 'celesta', 0.12, [G5, C6, E6], 0.06, 0.4);
      note(b, 'harp', C5, 0.12, 0.4);
    },
  },

  // ----- Fever and streak -----
  feverStart: {
    dur: 2.6, lufs: -13, prio: 5, bus: 'chime', duck: 1.4,
    render: (b) => {
      s(b, 'cymbal', 0, 0.22, 0, { from: 0.9 });
      s(b, 'stab', 0, 0.55, -5);
      s(b, 'stab', 0.16, 0.6);
      note(b, 'bell', C5, 0, 0.4);
      note(b, 'bell', G5, 0.16, 0.3);
      s(b, 'horns', 0.34, 0.75);
      s(b, 'timp', 0.34, 0.5);
      run(b, 'harp', 0.34, [C5, E5, G5, C6, E6, G6], 0.05, 0.35);
      s(b, 'sparkle', 0.46, 0.36);
    },
  },
  feverEnd: {
    dur: 1.5, lufs: -24, prio: 4, bus: 'chime', lp: 5500,
    render: (b) => {
      run(b, 'vibes', 0, [C6, A5, G5, E5], 0.11, 0.5);
      note(b, 'bell', C5, 0.44, 0.22);
    },
  },
  streakSaved: {
    dur: 1.0, lufs: -21, prio: 4, bus: 'chime', lp: 6000,
    render: (b) => {
      s(b, 'anvil', 0, 0.35, 5, { dur: 0.7 });
      note(b, 'celesta', E6, 0.07, 0.5);
      note(b, 'celesta', A6, 0.15, 0.45);
    },
  },
  /** The streak breaks: a pane cracks and its pieces fall. */
  streakLost: {
    dur: 1.3, lufs: -23, prio: 3, bus: 'chime', lp: 5600,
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
    dur: 0.6, lufs: -28, prio: 2, bus: 'chime', lp: 3600,
    render: (b) => {
      tone(b, 0, 587, 0.3, { to: 392, glide: 0.22, a: 0.02, tau: 0.09, shape: 'tri' });
      note(b, 'marimba', G5, 0, 0.5, { dur: 0.2 });
      note(b, 'marimba', D5, 0.13, 0.55);
      s(b, 'whoosh', 0, 0.2, -5);
    },
  },
  /** The six rungs of the streak ladder, each fuller than the one below. */
  streakStep: {
    dur: 2.8, lufs: [-21, -19.5, -18, -16, -14, -11.5], prio: 5, bus: 'chime', steps: 6, duck: 0.9, duckTo: 0.45, lp: 6800,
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
    dur: 2.106, lufs: -33, prio: 2, bus: 'ui', lp: 5200,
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
    dur: 0.42, lufs: -25, prio: 3, bus: 'perc', steps: 13, lp: 6200,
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
    dur: 0.62, lufs: -22, prio: 3, bus: 'perc', variants: 3, lp: 5600, jitter: 0.03,
    render: (b, v) => {
      s(b, 'break', 0, 0.5, [2, 4, 0][v % 3]!, { dur: 0.3 });
      s(b, thudOf(v), 0, 0.5, 2, { dur: 0.2 });
      coins(b, 0.03, 0.42, 9, 0.36);
    },
  },
  /** The giant rolls up as it is struck; the last step is held. */
  giantHit: {
    dur: 0.75, lufs: [-20, -19, -18, -17.5, -17, -16.5, -16, -15.5], prio: 4, bus: 'perc', steps: 8, lp: 5600,
    render: (b, v) => {
      s(b, 'thudB', 0, 0.9, -3 + v * 0.5);
      s(b, 'boom', 0, 0.35, 2 + v * 0.7, { dur: 0.4 });
      s(b, 'roll', 0.03, 0.3 + v * 0.05, v * 1.5, { a: 0.05, dur: 0.5 });
      note(b, 'bell', STAIRS[v]! - 12, 0.004, 0.32, { dur: 0.6 });
      coins(b, 0.03, 0.3, 6 + v, 0.34);
    },
  },
  /** The total runs up: ticks that crowd together towards the end. */
  frenzyCount: {
    dur: 1.2, lufs: -25, prio: 4, bus: 'ui', lp: 5600,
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
    dur: 2.3, lufs: -14.5, prio: 5, bus: 'chime', duck: 1.5, duckTo: 0.35,
    render: (b) => {
      s(b, 'stab', 0, 0.55, -5);
      s(b, 'stab', 0.15, 0.6);
      s(b, 'horns', 0.3, 0.7);
      s(b, 'timp', 0.3, 0.45);
      coins(b, 0.05, 0.28, 34, 1.3);
      run(b, 'celesta', 0.3, [C6, E6, G6, C7], 0.075, 0.42);
      note(b, 'bell', C5, 0.3, 0.3);
      s(b, 'sparkle', 0.45, 0.3);
    },
  },
  /** A new best: the same fanfare goes on to a second, higher hall. */
  frenzyBest: {
    dur: 3.8, lufs: -11, prio: 5, bus: 'chime', duck: 2.8, duckTo: 0.22,
    render: (b) => {
      s(b, 'stab', 0, 0.55, -5);
      s(b, 'stab', 0.15, 0.6);
      s(b, 'horns', 0.3, 0.7);
      s(b, 'timp', 0.3, 0.5);
      s(b, 'cymbal', 0, 0.3, 0, { from: 0.25 });
      coins(b, 0.05, 0.26, 60, 2.4);
      run(b, 'harp', 0.3, [C5, E5, G5, C6, E6, G6], 0.075, 0.4);
      s(b, 'boom', 0.9, 0.7, 2);
      s(b, 'timp', 0.9, 0.7);
      s(b, 'horns', 0.9, 0.85, 5);
      s(b, 'choir', 0.9, 0.6, 5);
      s(b, 'gliss', 0.86, 0.45);
      note(b, 'bell', F5, 0.9, 0.4);
      run(b, 'celesta', 1.0, [F6, A6, C7, C7 + 5], 0.09, 0.42);
      s(b, 'sparkle', 1.05, 0.4);
      s(b, 'sparkle', 2.0, 0.22, -5);
    },
  },
  /** Weak spots light up on a Mega rock. */
  megaSpots: {
    dur: 0.7, lufs: -25, prio: 3, bus: 'chime', lp: 6500,
    render: (b) => {
      run(b, 'celesta', 0, [E6, G6, C7], 0.07, 0.5, { dur: 0.4 });
      noise(b, 0, 0.05, { type: 'hp', f: 3500, a: 0.12, tau: 0.08 });
      s(b, 'sparkle', 0.1, 0.16, 0, { dur: 0.45 });
    },
  },
  /** A weak spot struck: a quick bright chip, climbing. */
  megaSpot: {
    dur: 0.6, lufs: -19, prio: 4, bus: 'perc', steps: 5, lp: 6800,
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
    dur: 1.2, lufs: [-20, -17.5, -15.5], prio: 5, bus: 'chime', steps: 3, lp: 6500, duck: 0.5, duckTo: 0.2,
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
    dur: 0.4, lufs: -30, prio: 2, bus: 'ui', steps: 4, lp: 5000,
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
    dur: 0.75, lufs: -30, prio: 5, bus: 'chime', lp: 5000, duck: 0.65, duckTo: 0.04,
    render: (b) => {
      noise(b, 0, 0.5, { type: 'bp', f: 500, to: 3400, q: 1.1, a: 0.42, tau: 0.03, dur: 0.6 });
      s(b, 'choir', 0, 0.16, 12, { a: 0.4, dur: 0.6 });
    },
  },
  /** Pure light: high bells over a glass chord that takes its time to leave. */
  radiantChime: {
    dur: 4.4, lufs: -13, prio: 5, bus: 'chime', duck: 3, duckTo: 0.12, lp: 9000,
    render: (b) => {
      for (const [m, a] of [[C6, 0.3], [G6, 0.24], [C7, 0.2], [C7 + 4, 0.14], [C7 + 7, 0.09]] as const) {
        const f = 440 * Math.pow(2, (m - 69) / 12);
        tone(b, 0.01, f, a, { a: 0.01, tau: 1.0, dur: 4.2, am: [4.5, 0.18] });
        tone(b, 0.01, f * 1.003, a * 0.6, { a: 0.02, tau: 1.2, dur: 4.2 });
      }
      note(b, 'bell', C6, 0, 0.4);
      s(b, 'choir', 0.05, 0.5, 12, { a: 0.08 });
      s(b, 'choir', 0.9, 0.3, 7, { a: 0.4 });
      run(b, 'celesta', 0.12, [G6, C7, C7 + 4, C7 + 7, C7 + 12], 0.09, 0.4);
      run(b, 'harp', 0.1, [C5, G5, C6, E6, G6, C7], 0.07, 0.3);
      s(b, 'sparkle', 0.1, 0.45, 5);
      s(b, 'sparkle', 1.0, 0.3, 0);
      s(b, 'sparkle', 2.1, 0.18, -5);
    },
  },
  /** A little cart on worn wooden wheels: one turn of a loop. */
  moleRoll: {
    dur: 2.4, lufs: -36, prio: 2, bus: 'perc', lp: 3200,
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
    dur: 1.2, lufs: -18, prio: 4, bus: 'chime', lp: 6800,
    render: (b) => {
      tone(b, 0, 780, 0.4, { to: 1650, glide: 0.07, a: 0.006, tau: 0.035, shape: 'tri', vib: [28, 0.03] });
      tone(b, 0.11, 1250, 0.34, { to: 2100, glide: 0.06, a: 0.006, tau: 0.03, shape: 'tri' });
      s(b, 'knock', 0, 0.6, -2);
      run(b, 'celesta', 0.2, [G5, C6, E6, G6], 0.06, 0.55);
      note(b, 'harp', C5, 0.2, 0.4);
      coins(b, 0.24, 0.2, 7, 0.35);
      s(b, 'sparkle', 0.32, 0.22, 0, { dur: 0.8 });
    },
  },
  /** Off to another place: air rushing by, then that place's first chord in its own voice. */
  travel: {
    dur: 2.3, lufs: -19, prio: 4, bus: 'chime', steps: 9, lp: 6500, duck: 1.2, duckTo: 0.4,
    render: (b, v) => {
      noise(b, 0, 0.4, { type: 'bp', f: 350, to: 3200, q: 0.9, a: 0.26, tau: 0.07, dur: 0.55 });
      s(b, 'whoosh', 0.08, 0.5, -4);
      const at = 0.36;
      const c = [[C5, E5, G5, C6], [D4, A4, D5, F5], [E4, G4, C5, E5], [F4, C5, E5, A5], [A5, C6, E6, A6],
        [D4, F4, A4, D5], [F4, A4, C5, F5], [G5, C6, D6, G6], [F5, G5, C6, E6]][v]!;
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
  /** Something very large wakes up. */
  titanIntro: {
    dur: 3.6, lufs: -12, prio: 5, bus: 'perc', duck: 2.8, duckTo: 0.15, lp: 5200,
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
    dur: 0.42, lufs: -28, prio: 2, bus: 'chime', variants: 3, lp: 6000, jitter: 0.004,
    render: (b, v) => {
      noise(b, 0, 0.1, { type: 'bp', f: 1800, to: 4200, q: 1.5, a: 0.05, tau: 0.02 });
      note(b, 'celesta', [A5, D6, F6][v % 3]!, 0.045, 0.6, { dur: 0.34 });
      s(b, 'knock', 0.045, 0.2, 8);
    },
  },
  /** Drum below, bell above: the bell climbs D minor for every Perfect in a row. */
  titanPerfect: {
    dur: 1.3, lufs: [-16.5, -16.2, -16, -15.7, -15.4, -15, -14.6, -14], prio: 4, bus: 'perc', steps: 8, lp: 6800,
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
    dur: 0.8, lufs: -19.5, prio: 3, bus: 'perc', variants: 3, lp: 5200,
    render: (b, v) => {
      drum(b, 0, 0.7, [0, 2, -1][v % 3]!);
      s(b, crackOf(v), 0, 0.5, -1);
      note(b, 'vibes', D5, 0.008, 0.3, { dur: 0.5 });
      s(b, 'debrisA', 0.06, 0.22, v - 1, { dur: 0.5 });
    },
  },
  /** The hammer skids off. */
  titanGlance: {
    dur: 0.5, lufs: -25, prio: 3, bus: 'perc', variants: 3, lp: 2400,
    render: (b, v) => {
      s(b, thudOf(v), 0, 0.9, -7);
      s(b, 'knock', 0.004, 0.5, -11);
      s(b, 'whoosh', 0.02, 0.2, -6);
      s(b, 'debrisB', 0.06, 0.14, -4, { dur: 0.3 });
    },
  },
  /** Wrong stone: a sour buzz, over quickly. */
  titanTrap: {
    dur: 0.75, lufs: -18, prio: 4, bus: 'perc', lp: 3800,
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
    dur: 2.8, lufs: -12.5, prio: 5, bus: 'perc', duck: 1.8, duckTo: 0.25, lp: 5200,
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
    dur: 5.2, lufs: -10.5, prio: 5, bus: 'perc', duck: 4.2, duckTo: 0.08, lp: 7200,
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
    dur: 2.3, lufs: -17, prio: 5, bus: 'perc', duck: 1.8, duckTo: 0.35, lp: 3000,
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
    dur: 1.0, lufs: -20, prio: 4, bus: 'chime', lp: 6500,
    render: (b) => {
      s(b, 'knock', 0, 0.4, 0);
      s(b, 'coinA', 0.01, 0.35);
      run(b, 'celesta', 0.01, [D6, A6], 0.07, 0.6, { dur: 0.7 });
      note(b, 'vibes', D5, 0.01, 0.4);
      s(b, 'sparkle', 0.09, 0.2, 2, { dur: 0.7 });
    },
  },

  // ----- Upgrades and unlocks -----
  upHammer: {
    dur: 1.2, lufs: -17, prio: 4, bus: 'perc', lp: 6500,
    render: (b) => {
      s(b, 'thudA', 0, 0.55, 2);
      s(b, 'anvil', 0, 0.6, 2);
      s(b, 'anvil', 0.11, 0.35, 7);
      run(b, 'celesta', 0.18, [E6, G6, C7], 0.055, 0.32);
      s(b, 'sparkle', 0.26, 0.2, 0, { dur: 0.8 });
    },
  },
  upLuck: {
    dur: 1.3, lufs: -18, prio: 4, bus: 'chime', lp: 6500,
    render: (b) => {
      s(b, 'knock', 0, 0.4);
      run(b, 'harp', 0.02, [G5, A5, C6, D6, E6, G6], 0.05, 0.42);
      note(b, 'celesta', C7, 0.33, 0.3);
      note(b, 'celesta', C6, 0.33, 0.4);
      s(b, 'sparkle', 0.2, 0.3, 0);
    },
  },
  upChisel: {
    dur: 1.2, lufs: -18, prio: 4, bus: 'perc', lp: 6000,
    render: (b) => {
      ratchet(b, 0, 9, 0.5, 0.05, 0.88);
      s(b, 'anvil', 0.33, 0.45, 10);
      note(b, 'marimba', G5, 0.34, 0.55);
      run(b, 'celesta', 0.39, [C6, G6], 0.07, 0.45);
    },
  },
  milestone: {
    dur: 2.6, lufs: -14, prio: 5, bus: 'chime', duck: 1.6,
    render: (b) => {
      s(b, 'thudA', 0, 0.55);
      s(b, 'stab', 0, 0.5, -7);
      s(b, 'stab', 0.13, 0.55, -5);
      s(b, 'stab', 0.26, 0.55);
      s(b, 'horns', 0.42, 0.75);
      s(b, 'timp', 0.42, 0.45);
      s(b, 'gliss', 0.36, 0.35);
      note(b, 'bell', C6, 0.42, 0.18);
      coins(b, 0.55, 0.14, 14, 0.7);
      s(b, 'sparkle', 0.52, 0.3);
    },
  },
  hammerEvolve: {
    dur: 2.5, lufs: -13, prio: 5, bus: 'chime', duck: 1.5,
    render: (b) => {
      s(b, 'cymbal', 0, 0.35, 0, { from: 0.8, dur: 0.6 });
      tone(b, 0, 261.6, 0.14, { to: 523.3, glide: 0.44, a: 0.35, tau: 0.08, shape: 'tri' });
      s(b, 'anvil', 0.46, 0.8, -3);
      s(b, 'thudB', 0.46, 0.65);
      s(b, 'strings', 0.46, 0.5);
      s(b, 'horns', 0.56, 0.4);
      run(b, 'celesta', 0.52, [C6, E6, G6, C7], 0.085, 0.4);
      s(b, 'sparkle', 0.66, 0.3);
    },
  },
  unlockTier: {
    dur: 3.4, lufs: -11, prio: 5, bus: 'chime', duck: 2.4, duckTo: 0.25,
    render: (b) => {
      // A stone door grinding open, then a fanfare into the new place.
      noise(b, 0, 0.35, { type: 'lp', f: 260, to: 700, q: 1.3, a: 0.12, tau: 0.16, am: [27, 0.7] });
      s(b, 'debrisB', 0, 0.25, -7);
      s(b, 'thudB', 0.34, 0.6, -3);
      s(b, 'stab', 0.36, 0.5, -5);
      s(b, 'stab', 0.52, 0.55);
      s(b, 'boom', 0.68, 0.45);
      s(b, 'timp', 0.68, 0.7);
      s(b, 'horns', 0.68, 0.9);
      s(b, 'choir', 0.7, 0.5);
      s(b, 'gliss', 0.66, 0.4);
      note(b, 'bell', C6, 0.68, 0.2);
      run(b, 'celesta', 0.9, [G5, C6, E6, G6], 0.095, 0.35);
      s(b, 'sparkle', 0.95, 0.32);
    },
  },
  selectTier: {
    dur: 0.65, lufs: -25, prio: 2, bus: 'perc', lp: 4500,
    render: (b) => {
      s(b, 'whoosh', 0, 0.45, -5);
      s(b, 'knock', 0.1, 0.8, -6);
      s(b, 'knock', 0.17, 0.5, 1);
      note(b, 'celesta', G5, 0.18, 0.28, { dur: 0.45 });
    },
  },
  buyHammer: {
    dur: 3.0, lufs: -11, prio: 5, bus: 'chime', duck: 2, duckTo: 0.25,
    render: (b) => {
      // Two blows on the anvil, then the new hammer is raised.
      s(b, 'anvil', 0, 0.75, -2);
      s(b, 'thudA', 0, 0.6);
      s(b, 'anvil', 0.19, 0.6, 3);
      s(b, 'thudB', 0.19, 0.5);
      s(b, 'boom', 0.4, 0.45);
      s(b, 'timp', 0.4, 0.6);
      s(b, 'horns', 0.4, 0.85);
      s(b, 'gliss', 0.38, 0.4);
      s(b, 'choir', 0.45, 0.35);
      run(b, 'celesta', 0.46, [E5, G5, C6, E6, G6], 0.08, 0.36);
      s(b, 'sparkle', 0.6, 0.3);
    },
  },
  equipHammer: {
    dur: 0.6, lufs: -26, prio: 3, bus: 'ui', lp: 5500,
    render: (b) => {
      s(b, 'whoosh', 0, 0.35, 3);
      s(b, 'anvil', 0.09, 0.3, 7, { dur: 0.45 });
      s(b, 'knock', 0.09, 0.7, -4);
    },
  },

  // ----- Discoveries and progress -----
  crystalCommon: {
    dur: 1.0, lufs: -23, prio: 3, bus: 'chime', lp: 6000,
    render: (b) => {
      note(b, 'celesta', G5, 0, 0.7);
      note(b, 'celesta', C6, 0.1, 0.65);
      s(b, 'sparkle', 0.12, 0.1, 0, { dur: 0.5 });
    },
  },
  crystalRare: {
    dur: 1.4, lufs: -20, prio: 4, bus: 'chime', lp: 6500,
    render: (b) => {
      run(b, 'celesta', 0, [E5, A5, C6, E6], 0.085, 0.55);
      note(b, 'harp', A4, 0, 0.45);
      s(b, 'sparkle', 0.26, 0.24);
    },
  },
  crystalEpic: {
    dur: 2.2, lufs: -16, prio: 5, bus: 'chime', duck: 1.8, duckTo: 0.3,
    render: (b) => {
      s(b, 'gliss', 0, 0.35);
      run(b, 'celesta', 0.04, [A4, C5, E5, A5, C6, E6], 0.072, 0.45);
      s(b, 'choir', 0.24, 0.4, 5, { a: 0.15 });
      note(b, 'vibes', A4, 0.44, 0.45);
      note(b, 'bell', E5, 0.44, 0.18);
      s(b, 'sparkle', 0.4, 0.32);
    },
  },
  crystalMythic: {
    dur: 3.5, lufs: -11, prio: 5, bus: 'chime', duck: 2.6, duckTo: 0.22,
    render: (b) => {
      s(b, 'boom', 0, 0.45);
      note(b, 'bell', C5, 0, 0.4);
      s(b, 'cymbal', 0, 0.18, 0, { from: 0.75, dur: 0.7 });
      s(b, 'gliss', 0.06, 0.5);
      s(b, 'timp', 0.46, 0.6);
      s(b, 'strings', 0.46, 0.45);
      s(b, 'choir', 0.5, 0.5, 0, { a: 0.12 });
      s(b, 'horns', 0.62, 0.75);
      run(b, 'celesta', 0.7, [C6, D6, E6, G6, A6, C7], 0.075, 0.35);
      note(b, 'bell', G5, 0.62, 0.22);
      s(b, 'sparkle', 0.65, 0.42);
      s(b, 'sparkle', 1.5, 0.24, -5);
    },
  },
  starUp: {
    dur: 1.5, lufs: -17, prio: 4, bus: 'chime', lp: 6000,
    render: (b) => {
      run(b, 'harp', 0, [C5, E5, G5, C6], 0.04, 0.4);
      note(b, 'celesta', G6, 0.17, 0.5);
      note(b, 'bell', G5, 0.17, 0.32);
      s(b, 'sparkle', 0.2, 0.34);
    },
  },
  levelUp: {
    dur: 3.0, lufs: -11, prio: 5, bus: 'chime', duck: 1.8, duckTo: 0.28,
    render: (b) => {
      s(b, 'stab', 0, 0.55, -7);
      s(b, 'stab', 0.11, 0.6, -5);
      s(b, 'stab', 0.22, 0.65);
      s(b, 'timp', 0.34, 0.65);
      s(b, 'boom', 0.34, 0.3, 3);
      s(b, 'horns', 0.34, 0.95);
      s(b, 'gliss', 0.3, 0.55);
      s(b, 'choir', 0.4, 0.4);
      note(b, 'bell', C6, 0.36, 0.22);
      run(b, 'celesta', 0.55, [C6, E6, G6, C7], 0.095, 0.36);
      s(b, 'sparkle', 0.55, 0.34);
    },
  },
  eraUp: {
    dur: 3.2, lufs: -14, prio: 5, bus: 'chime', duck: 1.3,
    render: (b) => {
      s(b, 'strings', 0, 0.6, 0, { a: 0.3 });
      s(b, 'choir', 0.25, 0.3, 0, { a: 0.2 });
      note(b, 'bell', G4, 0.5, 0.45);
      note(b, 'bell', C5, 0.84, 0.45);
      note(b, 'bell', E5, 1.18, 0.4);
      run(b, 'celesta', 1.3, [G5, C6, E6, G6], 0.095, 0.36);
      s(b, 'sparkle', 1.35, 0.28);
    },
  },
  shelfComplete: {
    dur: 2.4, lufs: -15, prio: 5, bus: 'chime', duck: 1.3,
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
    dur: 2.0, lufs: -14, prio: 5, bus: 'chime', duck: 1.3, lp: 6000,
    render: (b) => {
      s(b, 'knock', 0, 0.6, -6);
      s(b, 'whoosh', 0.03, 0.2, 2);
      coins(b, 0.14, 0.2, 16, 0.6);
      s(b, 'gliss', 0.16, 0.35);
      run(b, 'celesta', 0.24, [C6, E6, G6, C7], 0.09, 0.4);
      s(b, 'horns', 0.36, 0.45, 0, { dur: 1.4 });
    },
  },
  prestige: {
    dur: 4.0, lufs: -10, prio: 5, bus: 'chime', duck: 2.8, duckTo: 0.22,
    render: (b) => {
      s(b, 'cymbal', 0, 0.45, 0, { dur: 1.3 });
      tone(b, 0, 261.6, 0.11, { to: 1046.5, glide: 0.95, a: 0.8, tau: 0.08, shape: 'tri' });
      s(b, 'roll', 0.1, 0.4);
      s(b, 'boom', 1.0, 0.7);
      s(b, 'timp', 1.0, 0.7);
      s(b, 'horns', 1.0, 0.8);
      s(b, 'choir', 1.0, 0.6);
      s(b, 'strings', 1.05, 0.45);
      s(b, 'gliss', 1.0, 0.45);
      note(b, 'bell', C5, 1.0, 0.45);
      run(b, 'celesta', 1.2, [C6, D6, E6, G6, A6, C7], 0.1, 0.3);
      s(b, 'sparkle', 1.25, 0.4);
      s(b, 'sparkle', 2.1, 0.22, -5);
    },
  },

  // ----- Reward loops -----
  levelReward: {
    dur: 1.9, lufs: -14, prio: 5, bus: 'chime', duck: 1.2,
    render: (b) => {
      s(b, 'knock', 0, 0.5, -2);
      run(b, 'harp', 0.02, [G4, C5, E5, G5, C6], 0.045, 0.5);
      s(b, 'stab', 0.22, 0.5);
      note(b, 'celesta', E6, 0.25, 0.42);
      note(b, 'celesta', G6, 0.34, 0.3);
      coins(b, 0.25, 0.1, 8, 0.4);
      s(b, 'sparkle', 0.3, 0.3);
    },
  },
  /** Barely-there nudge when a goal moves on. */
  goalTick: {
    dur: 0.2, lufs: -39, prio: 1, bus: 'chime', lp: 3500,
    render: (b) => { note(b, 'celesta', E6, 0, 1, { a: 0.004, dur: 0.16 }); },
  },
  goalDone: {
    dur: 1.5, lufs: -19, prio: 4, bus: 'chime', lp: 6500,
    render: (b) => {
      run(b, 'harp', 0, [E5, G5, C6], 0.085, 0.55);
      note(b, 'celesta', E6, 0.25, 0.5);
      note(b, 'celesta', G6, 0.25, 0.3);
      note(b, 'vibes', C5, 0.25, 0.35);
      s(b, 'sparkle', 0.3, 0.2);
    },
  },
  goalClaim: {
    dur: 1.6, lufs: -15, prio: 5, bus: 'chime', duck: 0.8, lp: 6000,
    render: (b) => {
      s(b, 'knock', 0, 0.5);
      s(b, 'stab', 0.02, 0.35);
      run(b, 'celesta', 0.03, [C6, E6, G6, C7], 0.065, 0.45);
      note(b, 'vibes', C5, 0.03, 0.4);
      coins(b, 0.14, 0.24, 14, 0.55);
      s(b, 'sparkle', 0.3, 0.24);
    },
  },
  chestReady: {
    dur: 1.6, lufs: -22, prio: 4, bus: 'chime', lp: 5500,
    render: (b) => {
      s(b, 'knock', 0, 0.7, -5);
      s(b, 'knock', 0.1, 0.55, -2);
      note(b, 'bell', G5, 0.18, 0.28);
      note(b, 'celesta', C6, 0.34, 0.55);
    },
  },
  /** The chest rattling harder and harder until it opens. */
  chestShake: {
    dur: 1.7, lufs: -21, prio: 3, bus: 'perc', variants: 2, lp: 5000, jitter: 0.012,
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
  chestOpen: {
    dur: 3.2, lufs: -11, prio: 5, bus: 'chime', duck: 2.3, duckTo: 0.25, lp: 6500,
    render: (b) => {
      s(b, 'anvil', 0, 0.2, 3, { dur: 0.4 });
      // The hinge creaking up.
      tone(b, 0.02, 170, 0.12, { to: 340, glide: 0.18, a: 0.04, tau: 0.07, shape: 'tri', am: [33, 0.9] });
      s(b, 'boom', 0.16, 0.6);
      s(b, 'timp', 0.18, 0.65);
      s(b, 'horns', 0.2, 0.75);
      s(b, 'gliss', 0.16, 0.55);
      s(b, 'choir', 0.22, 0.4);
      coins(b, 0.22, 0.24, 36, 1.4);
      note(b, 'bell', C6, 0.34, 0.2);
      run(b, 'celesta', 0.42, [C6, E6, G6, C7], 0.09, 0.32);
      s(b, 'sparkle', 0.4, 0.4);
      s(b, 'sparkle', 1.2, 0.22, -5);
    },
  },
  dailyReady: {
    dur: 1.5, lufs: -26, prio: 3, bus: 'chime', lp: 5500,
    render: (b) => {
      run(b, 'harp', 0, [C5, G5, E6], 0.13, 0.55);
      note(b, 'celesta', C6, 0.39, 0.4);
    },
  },
  dailyClaim: {
    dur: 2.3, lufs: -14, prio: 5, bus: 'chime', duck: 1.3, lp: 6500,
    render: (b) => {
      run(b, 'harp', 0, [F5 - 12, A4, C5, F5, A5], 0.05, 0.55);
      s(b, 'gliss', 0.14, 0.3, 5);
      s(b, 'choir', 0.18, 0.38, 5, { a: 0.12 });
      note(b, 'celesta', C6, 0.22, 0.45);
      note(b, 'celesta', F6, 0.33, 0.4);
      coins(b, 0.24, 0.12, 10, 0.5);
      s(b, 'sparkle', 0.36, 0.3);
    },
  },
  boostStart: {
    dur: 1.5, lufs: -20, prio: 4, bus: 'chime', lp: 5500,
    render: (b) => {
      s(b, 'cymbal', 0, 0.28, 0, { from: 0.95 });
      tone(b, 0, 261.6, 0.18, { to: 523.3, glide: 0.34, a: 0.3, tau: 0.05, shape: 'tri' });
      s(b, 'stab', 0.36, 0.45);
      run(b, 'celesta', 0.36, [C6, G6, C7], 0.06, 0.45);
      coins(b, 0.38, 0.2, 12, 0.45);
    },
  },
  boostEnd: {
    dur: 1.0, lufs: -29, prio: 3, bus: 'chime', lp: 4500,
    render: (b) => { run(b, 'vibes', 0, [G5, E5, C5], 0.12, 0.6); },
  },

  // ----- Hidden delights -----
  catPurr: {
    dur: 2.0, lufs: -25, prio: 4, bus: 'ui', lp: 4500,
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
    dur: 1.2, lufs: -28, prio: 3, bus: 'chime', lp: 4000,
    render: (b) => {
      partials(b, 0, 1870, 0.7, [[1, 1, 0.14], [1.41, 0.5, 0.1], [2.63, 0.3, 0.06]], 0.001);
      s(b, 'coinB', 0.13, 0.35, 2);
      // Filament flicker.
      noise(b, 0.04, 0.12, { type: 'bp', f: 180, q: 3, a: 0.01, tau: 0.12, am: [17, 1] });
      tone(b, 0.3, 1870, 0.1, { tau: 0.16, am: [8, 0.7] });
    },
  },
  butterfly: {
    dur: 2.2, lufs: -30, prio: 3, bus: 'chime', lp: 4500,
    render: (b) => {
      [E6, G6, A6, D6, C7, A6, E6].forEach((m, i) => {
        note(b, 'celesta', m, i * 0.14 + b.rand() * 0.025, 0.45, { a: 0.02, dur: 0.6 });
      });
      noise(b, 0, 0.03, { type: 'bp', f: 2400, to: 4200, q: 2, a: 0.4, tau: 0.4, dur: 1.4, am: [13, 1] });
    },
  },
  gearSpin: {
    dur: 1.5, lufs: -24, prio: 3, bus: 'perc', lp: 4500,
    render: (b) => {
      ratchet(b, 0, 16, 0.5, 0.075, 0.91);
      noise(b, 0, 0.08, { type: 'bp', f: 500, to: 1500, q: 4, a: 0.4, tau: 0.15, am: [30, 0.6] });
      s(b, 'anvil', 0.74, 0.3, 9, { dur: 0.5 });
      note(b, 'celesta', E6, 0.8, 0.4, { dur: 0.6 });
    },
  },
  gemSpark: {
    dur: 1.1, lufs: -22, prio: 3, bus: 'chime', lp: 6000,
    render: (b) => {
      run(b, 'celesta', 0, [C6, G6, C7], 0.08, 0.5);
      s(b, 'sparkle', 0.15, 0.2, 0, { dur: 0.6 });
    },
  },

  // ----- Money and housekeeping -----
  sell: {
    dur: 0.9, lufs: -20, prio: 4, bus: 'ui', lp: 5000,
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
    dur: 0.8, lufs: -24, prio: 4, bus: 'ui', lp: 4500,
    render: (b) => {
      s(b, 'whoosh', 0, 0.8, -8);
      noise(b, 0, 0.3, { type: 'bp', f: 2200, to: 250, q: 1.4, a: 0.08, tau: 0.12 });
      s(b, 'knock', 0.38, 0.8, -10);
    },
  },

  // ----- v4: skills and long-term goals -----
  skillLearn: {
    dur: 1.8, lufs: -16, prio: 5, bus: 'chime', duck: 0.9,
    render: (b) => {
      s(b, 'knock', 0, 0.55, -3);
      s(b, 'thudC', 0, 0.3);
      run(b, 'harp', 0.02, [C5, E5, G5, C6], 0.055, 0.55);
      note(b, 'vibes', C5, 0.23, 0.55);
      note(b, 'celesta', G6, 0.23, 0.45);
      note(b, 'bell', C6, 0.23, 0.14);
      s(b, 'sparkle', 0.25, 0.3);
    },
  },
  skillsReset: {
    dur: 1.2, lufs: -23, prio: 4, bus: 'chime', lp: 5500,
    render: (b) => {
      s(b, 'whoosh', 0, 0.4, -4);
      run(b, 'vibes', 0.03, [C6, A5, G5, E5, C5], 0.065, 0.5);
      s(b, 'knock', 0.4, 0.7, -7);
    },
  },
  /** A hammer gains a mastery level. */
  masteryUp: {
    dur: 2.4, lufs: -13, prio: 5, bus: 'chime', duck: 1.4,
    render: (b) => {
      s(b, 'thudA', 0, 0.55);
      s(b, 'anvil', 0, 0.6, -4);
      s(b, 'anvil', 0.14, 0.45, 3);
      s(b, 'stab', 0.28, 0.45);
      s(b, 'horns', 0.42, 0.55, 5);
      run(b, 'celesta', 0.44, [F6, A6, C7], 0.085, 0.36);
      s(b, 'sparkle', 0.46, 0.3);
    },
  },
  /** A crystal earns a star (pitched up for silver and gold). */
  crystalStar: {
    dur: 1.7, lufs: -17, prio: 4, bus: 'chime', lp: 6500,
    render: (b) => {
      run(b, 'celesta', 0, [C6, E6, G6], 0.1, 0.55);
      note(b, 'bell', G5, 0.2, 0.25);
      note(b, 'harp', C5, 0, 0.45);
      s(b, 'sparkle', 0.22, 0.32);
    },
  },
  /** A Mastery Star beyond the level cap. */
  masteryStar: {
    dur: 2.8, lufs: -13, prio: 5, bus: 'chime', duck: 1.6, duckTo: 0.3,
    render: (b) => {
      s(b, 'gliss', 0, 0.45);
      s(b, 'strings', 0.2, 0.4, 0, { a: 0.1 });
      note(b, 'bell', C5, 0.36, 0.38);
      note(b, 'bell', G5, 0.52, 0.3);
      run(b, 'celesta', 0.4, [C6, E6, G6, C7], 0.1, 0.4);
      s(b, 'sparkle', 0.55, 0.4);
    },
  },

  // ----- v4: special rocks -----
  spawnStudded: {
    dur: 0.9, lufs: -28, prio: 2, bus: 'chime', lp: 6000,
    render: (b) => {
      s(b, 'coinB', 0, 0.25, 7);
      note(b, 'celesta', G6, 0.02, 0.45, { a: 0.006, dur: 0.6 });
      note(b, 'celesta', E6, 0.11, 0.4, { a: 0.006, dur: 0.6 });
      note(b, 'celesta', C7, 0.2, 0.3, { a: 0.006, dur: 0.6 });
    },
  },
  spawnVolatile: {
    dur: 1.1, lufs: -24, prio: 3, bus: 'perc', lp: 5000,
    render: (b) => {
      s(b, 'fizz', 0, 0.9);
      s(b, 'thudB', 0, 0.3, -6);
    },
  },
  spawnArmored: {
    dur: 0.9, lufs: -25, prio: 3, bus: 'perc', lp: 4500,
    render: (b) => {
      s(b, 'anvil', 0, 0.45, -7, { dur: 0.6 });
      s(b, 'knock', 0, 0.7, -9);
      s(b, 'anvil', 0.11, 0.18, -5, { dur: 0.45 });
    },
  },
  spawnTwin: {
    dur: 1.0, lufs: -27, prio: 2, bus: 'chime', lp: 5500,
    render: (b) => {
      note(b, 'celesta', C6, 0, 0.45, { a: 0.008, dur: 0.6 });
      note(b, 'celesta', E6, 0, 0.4, { a: 0.008, dur: 0.6 });
      note(b, 'celesta', C6, 0.15, 0.3, { a: 0.008, dur: 0.6 });
      note(b, 'celesta', E6, 0.15, 0.25, { a: 0.008, dur: 0.6 });
    },
  },
  /** The first hit on an armoured rock: the plate splits off. */
  armorBreak: {
    dur: 1.2, lufs: -16, prio: 4, bus: 'perc', lp: 6500,
    render: (b) => {
      s(b, 'shatter', 0, 1);
      s(b, 'anvil', 0, 0.4, -9, { dur: 0.8 });
      s(b, 'thudB', 0, 0.6, -2);
      s(b, 'debrisA', 0.1, 0.3, -2);
    },
  },
  studdedBurst: {
    dur: 1.2, lufs: -20, prio: 4, bus: 'chime', lp: 6500,
    render: (b) => {
      coins(b, 0, 0.3, 7, 0.3);
      run(b, 'celesta', 0.03, [E6, G6, C7, G6, C7], 0.065, 0.42);
      s(b, 'sparkle', 0.08, 0.3, 0, { dur: 0.9 });
    },
  },
  volatileBlast: {
    dur: 2.0, lufs: -12, prio: 5, bus: 'perc', duck: 1.4, duckTo: 0.3, lp: 6000,
    render: (b) => {
      s(b, 'blast', 0, 0.95);
      s(b, 'boom', 0, 0.7);
      s(b, 'crackC', 0, 0.6, -3);
      s(b, 'debrisB', 0.14, 0.5);
      s(b, 'horns', 0.14, 0.45, -7, { dur: 1.4 });
      s(b, 'sparkle', 0.22, 0.3, -5);
    },
  },
  /** A volatile rock hit badly: it fizzles out. */
  volatileFizz: {
    dur: 0.9, lufs: -26, prio: 3, bus: 'perc', lp: 4000,
    render: (b) => {
      s(b, 'fizz', 0, 0.6, -5, { from: 0.6 });
      s(b, 'thudA', 0, 0.4, -6);
      note(b, 'marimba', E4, 0.16, 0.45);
      note(b, 'marimba', C4, 0.3, 0.5);
    },
  },
  /** Two crystals tumble out. */
  twinSplit: {
    dur: 1.4, lufs: -20, prio: 4, bus: 'chime', lp: 6500,
    render: (b) => {
      note(b, 'celesta', E6, 0, 0.55);
      note(b, 'harp', G5, 0, 0.5);
      note(b, 'celesta', G6, 0.19, 0.55);
      note(b, 'harp', C6, 0.19, 0.5);
      s(b, 'sparkle', 0.24, 0.18, 0, { dur: 0.7 });
    },
  },

  // ----- Treasure Vault -----
  vaultKey: {
    dur: 0.9, lufs: -19, prio: 4, bus: 'ui', variants: 2, lp: 5500, jitter: 0.01,
    render: (b, v) => {
      ratchet(b, 0, 4, 0.45, 0.07, 1);
      s(b, 'knock', 0.32, 0.9, -7 + v);
      s(b, 'thudA', 0.34, 0.5, -2);
      note(b, 'celesta', E6, 0.4, 0.2, { dur: 0.45 });
    },
  },
  vaultDoor: {
    dur: 3.0, lufs: -15, prio: 5, bus: 'perc', duck: 3.4, duckTo: 0.3, jitter: 0,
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
    dur: 0.07, lufs: -31, prio: 1, bus: 'ui', variants: 4, lp: 4500, jitter: 0.02,
    render: (b, v) => { s(b, 'knock', 0, 1, [12, 11, 13, 12][v % 4]!, { dur: 0.05 }); },
  },
  reelStop: {
    dur: 0.8, lufs: -18, prio: 4, bus: 'ui', variants: 2, lp: 6000, jitter: 0.006,
    render: (b, v) => {
      s(b, 'knock', 0, 0.8, -6);
      s(b, 'thudA', 0.01, 0.5, 2);
      note(b, 'celesta', v ? A5 : G5, 0.03, 0.55, { dur: 0.6 });
      note(b, 'celesta', v ? E6 : D6, 0.08, 0.4, { dur: 0.6 });
    },
  },
  // Skin reveals: each rarity is longer, fuller and louder than the one below.
  skinCommon: {
    dur: 0.9, lufs: -21, prio: 4, bus: 'chime', variants: 2, lp: 6000, jitter: 0.004,
    render: (b, v) => {
      note(b, 'harp', v ? D5 : C5, 0, 0.6);
      note(b, 'harp', v ? A5 : G5, 0.09, 0.6);
    },
  },
  skinRare: {
    dur: 1.5, lufs: -18, prio: 4, bus: 'chime', variants: 2, lp: 6500, jitter: 0.004, duck: 1.2, duckTo: 0.45,
    render: (b) => {
      run(b, 'celesta', 0, [C5, E5, G5, C6], 0.075, 0.55);
      run(b, 'harp', 0, [C5, E5, G5, C6], 0.075, 0.4);
      s(b, 'sparkle', 0.24, 0.2);
    },
  },
  skinEpic: {
    dur: 2.6, lufs: -15, prio: 5, bus: 'chime', variants: 2, jitter: 0.004, duck: 2.4, duckTo: 0.3,
    render: (b) => {
      s(b, 'gliss', 0, 0.5);
      s(b, 'choir', 0.25, 0.5, 0, { a: 0.15 });
      s(b, 'thudB', 0.28, 0.6);
      run(b, 'celesta', 0.3, [C5, E5, A5, C6, E6, A6], 0.075, 0.45);
      s(b, 'sparkle', 0.5, 0.35);
    },
  },
  skinLegendary: {
    dur: 3.8, lufs: -12.5, prio: 5, bus: 'chime', jitter: 0.004, duck: 3.8, duckTo: 0.18,
    render: (b) => {
      s(b, 'roll', 0, 0.4, 0, { dur: 0.5 });
      s(b, 'boom', 0.45, 0.6);
      s(b, 'timp', 0.45, 0.6);
      s(b, 'stab', 0.45, 0.55);
      s(b, 'stab', 0.62, 0.55, 2);
      s(b, 'horns', 0.8, 0.8);
      s(b, 'choir', 0.8, 0.55);
      coins(b, 0.85, 0.16, 30, 1.5);
      run(b, 'celesta', 0.9, [C6, E6, G6, C7], 0.095, 0.38);
      s(b, 'sparkle', 1.0, 0.35);
      s(b, 'sparkle', 2.0, 0.2, -5);
    },
  },
  skinCelestial: {
    dur: 6.5, lufs: -10.5, prio: 5, bus: 'chime', jitter: 0, duck: 7, duckTo: 0.08,
    render: (b) => {
      s(b, 'boom', 0, 0.6);
      s(b, 'bell72', 0, 0.45);
      s(b, 'choir', 0.05, 0.3, 0, { a: 0.2 });
      run(b, 'harp', 0.25, [C4, E4, G4, A4, C5, E5, G5, A5, C6, E6, G6], 0.11, 0.4);
      s(b, 'riser', 0, 0.45, 0, { from: 1.2 });
      s(b, 'boom', 1.5, 0.9);
      s(b, 'timp', 1.5, 0.8);
      s(b, 'stab', 1.5, 0.6);
      s(b, 'horns', 1.55, 0.85);
      s(b, 'horns', 2.45, 0.75, 7);
      s(b, 'choir', 1.5, 0.7, 0, { a: 0.1 });
      s(b, 'choir', 3.0, 0.6, 5, { a: 0.3 });
      s(b, 'strings', 1.6, 0.6, 0);
      s(b, 'gliss', 1.5, 0.45);
      coins(b, 1.6, 0.13, 40, 2.4);
      run(b, 'celesta', 1.6, [C6, E6, G6, C7, A6, C7], 0.24, 0.45);
      for (const [at, semi] of [[1.6, 0], [2.5, -5], [3.5, 3], [4.4, -2]] as const) s(b, 'sparkle', at, 0.35, semi);
    },
  },

  // ----- Deep Dig -----
  mineHit: {
    dur: 0.35, lufs: -22, prio: 3, bus: 'perc', variants: 4, lp: 5000, jitter: 0.04,
    render: (b, v) => {
      s(b, thudOf(v), 0, 0.8, 1 + b.rand() * 2);
      s(b, 'anvil', 0, 0.14, [10, 12, 9, 14][v % 4]!, { dur: 0.14 });
      s(b, crackOf(v), 0.004, 0.3, 3, { dur: 0.1 });
    },
  },
  mineBreak: {
    dur: 0.8, lufs: -20, prio: 3, bus: 'perc', variants: 4, lp: 4500, jitter: 0.045,
    render: (b, v) => {
      s(b, crackOf(v), 0, 0.6, -4);
      s(b, thudOf(v + 1), 0, 0.8, -2);
      s(b, v % 2 ? 'debrisA' : 'debrisB', 0.05, 0.55, -3 + v, { dur: 0.55 });
    },
  },
  mineFind: {
    dur: 0.8, lufs: -20, prio: 4, bus: 'chime', variants: 3, lp: 6000, jitter: 0.006,
    render: (b, v) => {
      run(b, 'celesta', 0, [[A5, C6, E6], [G5, C6, G6], [C6, E6, A6]][v % 3]!, 0.06, 0.55, { dur: 0.5 });
      s(b, 'sparkle', 0.1, 0.15, 0, { dur: 0.45 });
    },
  },
  mineStairs: {
    dur: 2.0, lufs: -17, prio: 5, bus: 'chime', jitter: 0.004, duck: 1.6, duckTo: 0.45,
    render: (b) => {
      for (let i = 0; i < 4; i++) s(b, thudOf(i), i * 0.13, 0.5, -2 * i, { dur: 0.18 });
      run(b, 'harp', 0.05, [E5, C5, A4, E4], 0.13, 0.5);
      s(b, 'choir', 0.55, 0.35, -3, { a: 0.15, dur: 1.3 });
      note(b, 'celesta', E6, 0.65, 0.35);
    },
  },
  mineBoss: {
    dur: 2.4, lufs: -13, prio: 5, bus: 'perc', jitter: 0.004, duck: 2.2, duckTo: 0.3, lp: 5000,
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
} satisfies Record<string, CueDef>;

export type CueName = keyof typeof CUES;

/** Highest sample a cue may reach; anything over it is rounded off softly. */
const CEILING = 0.87;

/** Scale a finished take to its target loudness, rounding off any peak that would clip. */
function master(d: Float32Array, lufs: number): void {
  const gain = Math.pow(10, (lufs - 20 * Math.log10(CHAIN_GAIN) - loudness(d)) / 20);
  const knee = CEILING * 0.7;
  for (let i = 0; i < d.length; i++) {
    const v = d[i]! * gain;
    const a = Math.abs(v);
    d[i] = a <= knee ? v : Math.sign(v) * (knee + (CEILING - knee) * Math.tanh((a - knee) / (CEILING - knee)));
  }
}

/** Render one take of a cue into samples at RENDER_RATE. */
export function renderCue(name: CueName, variant = 0): Float32Array {
  const def: CueDef = CUES[name];
  let seed = 2166136261;
  for (let i = 0; i < name.length; i++) seed = Math.imul(seed ^ name.charCodeAt(i), 16777619);
  const b = createBuf(def.dur, (seed + variant * 7919) >>> 0);
  def.render(b, variant);
  lowpass(b.data, def.lp ?? 6800);
  // finish() softens both ends so nothing clicks; master() then sets the level.
  const d = finish(b, 0.5);
  master(d, typeof def.lufs === 'number' ? def.lufs : def.lufs[Math.min(variant, def.lufs.length - 1)]!);
  return d;
}
