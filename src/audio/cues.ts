/**
 * The sound palette: warm wood, stone, brass and crystal. No samples, no assets.
 *
 * Loudness ladder (max 400 ms K-weighted, measured through the mix): ticks, pickups and taps
 * about -40 LUFS, other interface -37 to -33, strikes miss < good < perfect < jackpot (-32 to
 * -12), claims and small rewards -20 to -12, rare moments -13 to -10. Peaks follow the same
 * order, so the reward is what you hear.
 * The more often a cue fires, the quieter, rounder and more varied it is.
 */
import { createBuf, finish, fm, noise, partials, pluck, tone, RENDER_RATE, type Buf } from './synth';

export type BusName = 'perc' | 'chime' | 'ui';

export interface CueDef {
  dur: number;
  /** Peak level the rendered buffer is normalised to. */
  peak: number;
  /** 1 ticks and pickups, 2 small cues, 3 strikes, 4 rewards, 5 celebrations. */
  prio: number;
  /** Seconds the music steps back while this plays. */
  duck?: number;
  /** How far it steps back (music gain while ducked). */
  duckTo?: number;
  /** Top-end roll-off in Hz (default 8000): lower for anything that rings in the 2-6 kHz band. */
  lp?: number;
  bus: BusName;
  /** Number of differently seeded takes, to stop repeats sounding mechanical. */
  variants?: number;
  render: (b: Buf) => void;
}

// Note frequencies (C pentatonic).
const C4 = 261.63, E4 = 329.63, F4 = 349.23, G4 = 392.0, A4 = 440.0;
const C3 = 130.81, G3 = 196.0, A3 = 220.0, F5 = 698.46;
const C5 = 523.25;
const D5 = 587.33, E5 = 659.25, G5 = 783.99, A5 = 880.0;
const C6 = 1046.5, D6 = 1174.66, E6 = 1318.51, G6 = 1567.98, A6 = 1760.0;
const C7 = 2093.0, D7 = 2349.32, E7 = 2637.02;
const HIGH = [C6, D6, E6, G6, A6, C7, D7, E7];

// ---------- Instruments ----------

/** Soft crystal chime. */
function chime(b: Buf, t: number, f: number, amp: number, tau = 0.3): void {
  partials(b, t, f, amp, [
    [1, 1, tau],
    [1.003, 0.35, tau * 0.9],
    [2.0, 0.22, tau * 0.55],
    [3.01, 0.1, tau * 0.35],
    [4.2, 0.05, tau * 0.2],
  ], 0.003);
}

/** Cast brass bell: hum, strike tone and inharmonic partials with a slow beat. */
function brassBell(b: Buf, t: number, f: number, amp: number, tau = 0.9): void {
  partials(b, t, f, amp, [
    [0.5, 0.3, tau * 1.3],
    [1, 1, tau],
    [1.004, 0.55, tau],
    [1.25, 0.22, tau * 0.7],
    [1.5, 0.32, tau * 0.65],
    [2.0, 0.42, tau * 0.6],
    [2.74, 0.2, tau * 0.4],
    [3.0, 0.14, tau * 0.35],
    [4.07, 0.08, tau * 0.22],
  ], 0.004);
  noise(b, t, amp * 0.5, { type: 'bp', f: 2600, q: 1.2, tau: 0.008 });
}

/** Wooden knock. */
function wood(b: Buf, t: number, f: number, amp: number): void {
  tone(b, t, f, amp, { to: f * 0.78, glide: 0.05, tau: 0.035 });
  tone(b, t, f * 2.42, amp * 0.35, { tau: 0.012 });
  noise(b, t, amp * 0.55, { type: 'bp', f: f * 3, q: 1.4, tau: 0.007 });
}

/** Stone fracture: a sharp snap followed by a few gritty micro-clicks. */
function crack(b: Buf, t: number, amp: number, bright = 2400, grains = 6, spread = 0.07): void {
  noise(b, t, amp, { type: 'bp', f: bright, q: 0.8, tau: 0.014 });
  noise(b, t, amp * 0.6, { type: 'lp', f: 900, q: 0.7, tau: 0.03 });
  for (let i = 0; i < grains; i++) {
    noise(b, t + 0.008 + b.rand() * spread, amp * (0.2 + b.rand() * 0.35), {
      type: 'bp', f: bright * (0.6 + b.rand()), q: 2.2, tau: 0.003 + b.rand() * 0.005,
    });
  }
}

/** Heavy body hit. The mid partials keep it audible on phone speakers. */
function thump(b: Buf, t: number, amp: number, f = 120): void {
  tone(b, t, f, amp, { to: f * 0.45, glide: 0.11, tau: 0.075, a: 0.003 });
  tone(b, t, f * 2.1, amp * 0.45, { to: f * 1.5, glide: 0.06, tau: 0.035 });
  noise(b, t, amp * 0.8, { type: 'lp', f: 520, q: 0.8, tau: 0.028 });
}

/** A scatter of tiny high pings. */
function shimmer(b: Buf, t: number, amp: number, count: number, spread: number, tau = 0.09): void {
  for (let i = 0; i < count; i++) {
    const at = t + (i / count) * spread + b.rand() * 0.03;
    const f = HIGH[Math.floor(b.rand() * HIGH.length)]!;
    const fall = 1 - (i / count) * 0.6;
    tone(b, at, f, amp * fall * (0.5 + b.rand() * 0.5), { tau, a: 0.004 });
  }
}

/** Ascending (or any) run of chimes. */
function arp(b: Buf, t: number, notes: number[], step: number, amp: number, tau = 0.3): void {
  notes.forEach((f, i) => chime(b, t + i * step, f, amp, tau));
}

/** Sustained, slightly detuned warm chord. */
function pad(b: Buf, t: number, notes: number[], amp: number, dur: number, a = 0.08): void {
  for (const f of notes) {
    for (const detune of [0.997, 1.003]) {
      tone(b, t, f * detune, amp, { a, tau: dur * 0.42, dur, vib: [4.6, 0.0025] });
    }
    tone(b, t, f * 2, amp * 0.18, { a: a * 1.5, tau: dur * 0.3, dur });
  }
}

/** Mellow brass fanfare note built from a few harmonics. */
function horn(b: Buf, t: number, f: number, amp: number, len: number): void {
  const levels = [1, 0.5, 0.3, 0.16, 0.08];
  levels.forEach((level, i) => {
    tone(b, t, f * (i + 1), amp * level, { a: 0.02 + i * 0.008, tau: len * 0.7, dur: len, vib: [5.2, 0.004] });
  });
}

/** Small metal ping (anvil / tool steel). */
function clank(b: Buf, t: number, f: number, amp: number, tau = 0.09): void {
  partials(b, t, f, amp, [
    [1, 1, tau],
    [1.59, 0.6, tau * 0.8],
    [2.33, 0.4, tau * 0.55],
    [3.71, 0.25, tau * 0.35],
  ], 0.001);
  noise(b, t, amp * 0.9, { type: 'bp', f: 3200, q: 1.1, tau: 0.006 });
}

/** Ratchet clicks that speed up then settle. */
function ratchet(b: Buf, t: number, count: number, amp: number, gap = 0.045, accel = 0.9): void {
  let at = t;
  let g = gap;
  for (let i = 0; i < count; i++) {
    noise(b, at, amp * (0.7 + b.rand() * 0.3), { type: 'bp', f: 2100 + (i % 2) * 700, q: 4, tau: 0.004 });
    tone(b, at, 900 + (i % 2) * 220, amp * 0.25, { tau: 0.008 });
    at += g;
    g *= accel;
  }
}

/** Soft "aah" choir: harmonics shaped by two vowel formants. */
function choir(b: Buf, t: number, notes: number[], amp: number, dur: number, a = 0.25): void {
  const formant = (hz: number): number =>
    1 + 2.4 * Math.exp(-(((hz - 720) / 260) ** 2)) + 1.4 * Math.exp(-(((hz - 1150) / 300) ** 2));
  for (const f of notes) {
    for (let h = 1; h <= 6; h++) {
      const level = (amp / Math.pow(h, 1.5)) * formant(f * h);
      // Vibrato only on the low harmonics: it is the costly part to render.
      tone(b, t, f * h * 0.998, level, { a, tau: dur * 0.45, dur, vib: h <= 2 ? [5.1, 0.006] : undefined });
      tone(b, t, f * h * 1.004, level * 0.6, { a: a * 1.3, tau: dur * 0.4, dur });
    }
  }
}

/** A spill of coins: little metal pings that thin out. */
function coinSpill(b: Buf, t: number, amp: number, count: number, spread: number): void {
  for (let i = 0; i < count; i++) {
    const at = t + Math.pow(i / count, 1.4) * spread + b.rand() * 0.025;
    const f = 1400 + b.rand() * 1200;
    partials(b, at, f, amp * (1 - (i / count) * 0.55), [[1, 1, 0.028], [1.47, 0.45, 0.02], [2.3, 0.2, 0.012]], 0.001);
  }
}

/** Deep impact with enough upper body to read on a phone speaker. */
function boom(b: Buf, t: number, amp: number): void {
  tone(b, t, 96, amp, { to: 38, glide: 0.35, tau: 0.28, a: 0.004 });
  tone(b, t, 190, amp * 0.45, { to: 90, glide: 0.2, tau: 0.16, a: 0.003 });
  noise(b, t, amp * 0.55, { type: 'lp', f: 900, to: 120, q: 0.8, tau: 0.17 });
}

/** Glassy FM bell. */
function glass(b: Buf, t: number, f: number, amp: number, tau = 0.3): void {
  fm(b, t, f, amp, { ratio: 3.5, index: 1.6, floor: 0.05, indexTau: tau * 0.25, tau, a: 0.003 });
}

/** Strummed or rolled notes on the plucked string. */
function strum(b: Buf, t: number, notes: number[], step: number, amp: number, t60 = 1.2): void {
  notes.forEach((f, i) => pluck(b, t + i * step, f, amp, t60, 0.55));
}

/** Loose stones settling after a break. */
function debris(b: Buf, t: number, amp: number, count: number, spread: number): void {
  for (let i = 0; i < count; i++) {
    const at = t + Math.pow(b.rand(), 1.5) * spread;
    noise(b, at, amp * (0.3 + b.rand() * 0.7), { type: 'bp', f: 700 + b.rand() * 2400, q: 3.5, tau: 0.004 + b.rand() * 0.01 });
  }
}

/** Warm low swell under the biggest moments: a soft hit and a held fifth. */
function crown(b: Buf, t: number, amp: number, dur: number): void {
  tone(b, t, 98, amp * 0.5, { to: 65.4, glide: 0.2, tau: 0.3, a: 0.008 });
  pad(b, t, [C3, G3, C4], amp * 0.13, dur, 0.05);
}

/** Held brass chord. */
function fanfare(b: Buf, t: number, notes: number[], amp: number, len: number): void {
  notes.forEach((f, i) => horn(b, t, f, amp * (1 - i * 0.14), len));
}

// ---------- Cue table ----------

function ladder(f: number): CueDef {
  return {
    dur: 0.8, peak: 0.216, prio: 3, bus: 'chime', lp: 5000,
    render: (b) => {
      chime(b, 0, f, 1, 0.2);
      chime(b, 0.05, f * 2, 0.18, 0.12);
    },
  };
}

export const CUES = {
  // ----- Interface -----
  uiTap: {
    dur: 0.12, peak: 0.2, prio: 2, bus: 'ui', variants: 3, lp: 4200,
    render: (b) => {
      const f = 560 + b.rand() * 60;
      tone(b, 0, f, 0.7, { to: f * 0.78, glide: 0.04, a: 0.004, tau: 0.022 });
      tone(b, 0, f / 2, 0.45, { a: 0.004, tau: 0.02 });
      noise(b, 0, 0.12, { type: 'bp', f: 1400, q: 1, a: 0.002, tau: 0.005 });
    },
  },
  /** The big chunky button: click, body and a tiny upward bounce. */
  uiPress: {
    dur: 0.24, peak: 0.3, prio: 3, bus: 'ui', variants: 4, lp: 5000,
    render: (b) => {
      // A cushioned "clunk-pop": body first, hardly any click.
      noise(b, 0, 0.16, { type: 'bp', f: 1500 + b.rand() * 400, q: 0.9, a: 0.002, tau: 0.006 });
      tone(b, 0, 230 + b.rand() * 30, 1, { to: 112, glide: 0.05, tau: 0.036, a: 0.004 });
      tone(b, 0.004, 420 + b.rand() * 40, 0.3, { to: 330, glide: 0.04, a: 0.004, tau: 0.024 });
      tone(b, 0.035, 300, 0.32, { to: 455, glide: 0.05, a: 0.01, tau: 0.03 });
    },
  },
  uiOpen: {
    dur: 0.34, peak: 0.22, prio: 2, bus: 'ui',
    render: (b) => {
      noise(b, 0, 0.45, { type: 'bp', f: 500, to: 2100, q: 1.2, a: 0.05, tau: 0.05 });
      wood(b, 0, 420, 0.55);
      pluck(b, 0.05, E5, 0.4, 0.35, 0.45);
      pluck(b, 0.1, A5, 0.4, 0.4, 0.45);
    },
  },
  uiClose: {
    dur: 0.3, peak: 0.16, prio: 2, bus: 'ui',
    render: (b) => {
      noise(b, 0, 0.4, { type: 'bp', f: 1800, to: 450, q: 1.2, a: 0.03, tau: 0.05 });
      pluck(b, 0, A5, 0.35, 0.25, 0.4);
      pluck(b, 0.05, E5, 0.35, 0.3, 0.4);
      wood(b, 0.08, 360, 0.55);
    },
  },
  uiTick: { dur: 0.14, peak: 0.14, prio: 1, bus: 'ui', lp: 3500, render: (b) => { wood(b, 0, 820, 1); } },
  step: {
    dur: 0.6, peak: 0.327, prio: 3, bus: 'chime',
    render: (b) => {
      strum(b, 0, [G5, C6], 0.075, 0.7, 0.5);
      chime(b, 0.075, C6, 0.35, 0.13);
    },
  },
  reward: {
    dur: 0.75, peak: 0.4, prio: 4, bus: 'chime', lp: 5000,
    render: (b) => {
      tone(b, 0, C5, 0.35, { to: C6, glide: 0.05, a: 0.004, tau: 0.04 });
      glass(b, 0.04, C6, 0.6, 0.18);
      chime(b, 0.09, E6, 0.45, 0.17);
      shimmer(b, 0.14, 0.1, 6, 0.2);
    },
  },

  // ----- Cinematic -----
  introRise: {
    dur: 3.2, peak: 0.466, prio: 5, bus: 'chime', duck: 3.2,
    render: (b) => {
      tone(b, 0, 65.4, 0.35, { to: C3, glide: 2.8, a: 2.4, tau: 0.18, shape: 'tri' });
      tone(b, 0, C3, 0.22, { to: C4, glide: 2.8, a: 2.6, tau: 0.14 });
      noise(b, 0, 0.3, { type: 'bp', f: 180, to: 4200, q: 1.7, a: 2.55, tau: 0.12, dur: 3.2 });
      pad(b, 0.3, [G3, C4, F4], 0.05, 2.9, 2.0);
      // Glints that come faster and faster.
      let at = 0.4;
      for (let i = 0; i < 26; i++) {
        tone(b, at, HIGH[i % HIGH.length]!, 0.05 + i * 0.006, { a: 0.006, tau: 0.09 });
        at += 0.24 * Math.pow(0.92, i);
      }
    },
  },
  introImpact: {
    dur: 2.8, peak: 0.95, prio: 5, bus: 'chime', duck: 2.2,
    render: (b) => {
      boom(b, 0, 1);
      crack(b, 0, 0.75, 2200, 16, 0.2);
      debris(b, 0.12, 0.35, 34, 1.1);
      choir(b, 0.03, [F4, A4, C5], 0.05, 2.5, 0.05);
      brassBell(b, 0.02, F5, 0.22, 0.8);
      shimmer(b, 0.12, 0.09, 34, 1.5, 0.13);
    },
  },
  logo: {
    dur: 2.4, peak: 0.534, prio: 5, bus: 'chime', duck: 2,
    render: (b) => {
      // The first four notes of the title theme.
      [C5, F5, G5, A5].forEach((f, i) => {
        chime(b, i * 0.13, f, 0.5, i === 3 ? 0.7 : 0.25);
        pluck(b, i * 0.13, f, 0.25, 0.8, 0.5);
      });
      pad(b, 0.39, [F4, C5, A5], 0.07, 1.9, 0.08);
      shimmer(b, 0.5, 0.09, 22, 1.1);
    },
  },
  denied: {
    dur: 0.3, peak: 0.15, prio: 2, bus: 'ui', variants: 2, lp: 2400,
    render: (b) => {
      // Two soft, round "bup"s: "not yet", never a buzzer.
      const f = 262 + b.rand() * 8;
      tone(b, 0, f, 0.8, { to: f * 0.92, glide: 0.06, a: 0.012, tau: 0.035 });
      tone(b, 0.1, f * 0.84, 0.65, { to: f * 0.78, glide: 0.08, a: 0.012, tau: 0.045 });
    },
  },
  claim: {
    dur: 0.9, peak: 0.44, prio: 4, bus: 'chime', lp: 5000,
    render: (b) => {
      wood(b, 0, 500, 0.5);
      arp(b, 0.02, [G5, C6, E6], 0.065, 0.6, 0.2);
      shimmer(b, 0.2, 0.12, 8, 0.25);
    },
  },
  buy: {
    dur: 0.5, peak: 0.4, prio: 3, bus: 'ui', lp: 4500,
    render: (b) => {
      wood(b, 0, 520, 0.7);
      clank(b, 0.04, 1480, 0.35, 0.07);
      chime(b, 0.07, E6, 0.3, 0.1);
    },
  },
  celebrate: {
    dur: 1.3, peak: 0.42, prio: 4, bus: 'chime',
    render: (b) => {
      arp(b, 0, [C5, E5, G5, C6], 0.075, 0.55, 0.3);
      pad(b, 0.22, [C5, E5, G5], 0.12, 0.9);
      shimmer(b, 0.25, 0.1, 14, 0.6);
    },
  },

  // ----- Workbench -----
  thud: {
    dur: 0.4, peak: 0.36, prio: 2, bus: 'perc', variants: 4, lp: 4500,
    render: (b) => {
      const f = 104 + b.rand() * 30;
      thump(b, 0, 0.9, f);
      wood(b, 0.006, 260 + b.rand() * 80, 0.2);
      debris(b, 0.02, 0.08, 3, 0.09);
      thump(b, 0.11 + b.rand() * 0.02, 0.18, f * 1.15);
    },
  },
  megaThud: {
    dur: 0.9, peak: 0.6, prio: 4, bus: 'perc',
    render: (b) => {
      thump(b, 0, 1, 92);
      wood(b, 0.01, 210, 0.35);
      crack(b, 0.02, 0.3, 1100, 10, 0.2);
      noise(b, 0.02, 0.35, { type: 'lp', f: 300, q: 0.8, a: 0.04, tau: 0.16 });
      thump(b, 0.15, 0.35, 105);
      brassBell(b, 0.12, G4, 0.14, 0.25);
    },
  },
  spawnRare: {
    dur: 0.9, peak: 0.24, prio: 2, bus: 'chime',
    render: (b) => {
      glass(b, 0, E5, 0.5, 0.2);
      glass(b, 0.09, A5, 0.5, 0.24);
      shimmer(b, 0.16, 0.09, 6, 0.28);
    },
  },
  spawnEpic: {
    dur: 1.4, peak: 0.453, prio: 4, bus: 'chime',
    render: (b) => {
      noise(b, 0, 0.14, { type: 'bp', f: 260, to: 2600, q: 2, a: 0.3, tau: 0.08 });
      choir(b, 0.1, [A3, E4], 0.05, 1.2, 0.3);
      arp(b, 0.22, [A5, C6, E6], 0.07, 0.3, 0.22);
      shimmer(b, 0.34, 0.09, 12, 0.5);
    },
  },
  spawnMythic: {
    dur: 2.4, peak: 0.718, prio: 5, bus: 'chime', duck: 2, duckTo: 0.28, lp: 6500,
    render: (b) => {
      crown(b, 0.42, 0.7, 1.8);
      noise(b, 0, 0.14, { type: 'bp', f: 400, to: 6000, q: 2, a: 0.45, tau: 0.09 });
      choir(b, 0.15, [C4, G4, E5], 0.05, 1.9, 0.3);
      brassBell(b, 0.42, C5, 0.3, 0.6);
      arp(b, 0.45, [G5, C6, E6, G6, C7], 0.06, 0.24, 0.35);
      shimmer(b, 0.55, 0.1, 28, 1.3, 0.12);
    },
  },
  spawnGold: {
    dur: 2.2, peak: 0.815, prio: 5, bus: 'chime', duck: 1.9, duckTo: 0.28, lp: 5500,
    render: (b) => {
      strum(b, 0, [C5, E5, G5, C6, E6, G6], 0.045, 0.4, 1.0);
      choir(b, 0.12, [G4, C5, E5], 0.05, 1.8, 0.2);
      coinSpill(b, 0.2, 0.14, 22, 0.9);
      brassBell(b, 0.3, G5, 0.24, 0.55);
      shimmer(b, 0.4, 0.1, 30, 1.4, 0.11);
    },
  },
  whoosh: {
    dur: 0.2, peak: 0.2, prio: 2, bus: 'perc', variants: 4, lp: 3200,
    render: (b) => {
      // Soft air moved by the swing: no hiss on top.
      const top = 900 + b.rand() * 400;
      noise(b, 0, 0.8, { type: 'bp', f: 260, to: top, q: 1.3, a: 0.09, tau: 0.028 });
      noise(b, 0.02, 0.5, { type: 'lp', f: 520, to: 280, a: 0.07, tau: 0.03 });
    },
  },
  miss: {
    dur: 0.32, peak: 0.34, prio: 3, bus: 'perc', variants: 4, lp: 3000,
    render: (b) => {
      // A dull, soft "tock": clearly weaker, never scolding.
      tone(b, 0, 180 + b.rand() * 30, 0.8, { to: 118, glide: 0.08, tau: 0.045, a: 0.004 });
      noise(b, 0, 0.45, { type: 'lp', f: 850 + b.rand() * 250, q: 0.8, a: 0.003, tau: 0.02 });
      wood(b, 0.002, 235, 0.3);
      debris(b, 0.04, 0.1, 3, 0.14);
    },
  },
  good: {
    dur: 0.7, peak: 0.62, prio: 3, bus: 'perc', variants: 4, lp: 4800,
    render: (b) => {
      noise(b, 0, 0.08, { type: 'hp', f: 3000, a: 0.002, tau: 0.003 });
      crack(b, 0, 0.4, 1800 + b.rand() * 400, 5, 0.05);
      thump(b, 0, 0.75, 140 + b.rand() * 18);
      wood(b, 0.003, 330 + b.rand() * 40, 0.35);
      glass(b, 0.014, E6, 0.17, 0.12);
      chime(b, 0.03, A5, 0.2, 0.12);
      debris(b, 0.08, 0.18, 6, 0.2);
    },
  },
  perfect: {
    dur: 1.4, peak: 0.8, prio: 4, bus: 'perc', variants: 3, lp: 6500,
    render: (b) => {
      noise(b, 0, 0.3, { type: 'hp', f: 3600, a: 0.002, tau: 0.003 });
      crack(b, 0, 0.7, 2200 + b.rand() * 300, 8, 0.08);
      thump(b, 0, 0.95, 128);
      tone(b, 0, 78, 0.45, { to: 50, glide: 0.2, tau: 0.12 });
      glass(b, 0.012, C6, 0.3, 0.3);
      chime(b, 0.02, G6, 0.2, 0.32);
      chime(b, 0.028, E5, 0.24, 0.34);
      chime(b, 0.04, C5, 0.16, 0.34);
      shimmer(b, 0.09, 0.12, 16, 0.6);
      debris(b, 0.12, 0.16, 9, 0.3);
    },
  },
  jackpot: {
    dur: 2.3, peak: 0.95, prio: 5, bus: 'perc', duck: 1.4, duckTo: 0.3, lp: 6500,
    render: (b) => {
      noise(b, 0, 0.7, { type: 'hp', f: 4200, tau: 0.003 });
      crack(b, 0, 0.8, 3000, 10, 0.09);
      boom(b, 0, 0.8);
      crown(b, 0.05, 0.7, 1.7);
      fanfare(b, 0.3, [C5, E5, G5, C6], 0.11, 1.1);
      noise(b, 0.02, 0.16, { type: 'bp', f: 500, to: 6000, q: 1.4, a: 0.3, tau: 0.12 });
      strum(b, 0.04, [C5, E5, G5, C6, E6, G6], 0.045, 0.3, 1.0);
      arp(b, 0.05, [C5, E5, G5, C6, D6, E6, G6], 0.055, 0.2, 0.42);
      choir(b, 0.2, [C4, E4, G4], 0.04, 1.8, 0.2);
      brassBell(b, 0.42, C6, 0.2, 0.55);
      coinSpill(b, 0.3, 0.1, 18, 0.8);
      shimmer(b, 0.35, 0.11, 30, 1.3, 0.11);
    },
  },
  ladder0: ladder(C5),
  ladder1: ladder(D5),
  ladder2: ladder(E5),
  ladder3: ladder(G5),
  ladder4: ladder(A5),
  ladder5: ladder(C6),
  megaHit: {
    dur: 0.5, peak: 0.46, prio: 3, bus: 'perc',
    render: (b) => {
      thump(b, 0, 0.8, 100);
      crack(b, 0.01, 0.6, 1600, 8, 0.14);
      tone(b, 0.02, 280, 0.2, { to: 560, glide: 0.2, a: 0.04, tau: 0.09, shape: 'tri' });
    },
  },
  splitStone: {
    dur: 0.7, peak: 0.357, prio: 3, bus: 'perc', variants: 4, lp: 4500,
    render: (b) => {
      noise(b, 0, 0.5, { type: 'bp', f: 600, to: 1500, q: 1, a: 0.015, tau: 0.05 });
      wood(b, 0.09, 290 + b.rand() * 50, 0.6);
      wood(b, 0.125 + b.rand() * 0.02, 240 + b.rand() * 50, 0.5);
      thump(b, 0.095, 0.3, 120);
      crack(b, 0.1, 0.22, 1800, 5, 0.14);
      debris(b, 0.14, 0.2, 8, 0.3);
    },
  },
  splitBig: {
    dur: 1.7, peak: 0.8, prio: 5, bus: 'perc', duck: 1,
    render: (b) => {
      boom(b, 0, 0.7);
      debris(b, 0.15, 0.3, 26, 0.9);
      thump(b, 0, 1, 90);
      crack(b, 0, 0.8, 2000, 18, 0.3);
      noise(b, 0.02, 0.4, { type: 'lp', f: 900, to: 200, a: 0.02, tau: 0.22 });
      arp(b, 0.14, [G4, C5, E5, G5, C6], 0.06, 0.2, 0.36);
      shimmer(b, 0.3, 0.1, 22, 0.8);
    },
  },
  // Break-open stings, one per rarity.
  splitRare: {
    dur: 1.0, peak: 0.34, prio: 3, bus: 'chime', lp: 5000,
    render: (b) => {
      arp(b, 0, [E5, A5, E6], 0.06, 0.45, 0.2);
      glass(b, 0.12, A6, 0.18, 0.2);
      shimmer(b, 0.14, 0.11, 9, 0.35);
    },
  },
  splitEpic: {
    dur: 1.5, peak: 0.66, prio: 4, bus: 'chime',
    render: (b) => {
      noise(b, 0, 0.1, { type: 'bp', f: 800, to: 5000, q: 1.6, a: 0.18, tau: 0.06 });
      strum(b, 0.04, [A4, C5, E5, A5, C6, E6], 0.04, 0.4, 1.1);
      choir(b, 0.16, [A3, C4, E4], 0.035, 1.2, 0.12);
      shimmer(b, 0.3, 0.12, 18, 0.8);
    },
  },
  splitMythic: {
    dur: 2.6, peak: 0.93, prio: 5, bus: 'chime', duck: 2.2, duckTo: 0.25, lp: 6500,
    render: (b) => {
      boom(b, 0, 0.45);
      crown(b, 0.2, 0.9, 2.2);
      fanfare(b, 0.34, [C5, E5, G5], 0.11, 1.5);
      strum(b, 0.02, [C4, G4, C5, E5, G5, C6, E6, G6], 0.038, 0.32, 1.5);
      choir(b, 0.2, [C4, G4, E5, A5], 0.035, 2.2, 0.2);
      brassBell(b, 0.34, C6, 0.22, 0.7);
      arp(b, 0.4, [G5, C6, E6, A6, C7], 0.075, 0.2, 0.4);
      shimmer(b, 0.45, 0.1, 40, 1.8, 0.12);
    },
  },
  splitGold: {
    dur: 2.4, peak: 0.95, prio: 5, bus: 'chime', duck: 2.2, duckTo: 0.28, lp: 5000,
    render: (b) => {
      boom(b, 0, 0.5);
      coinSpill(b, 0.04, 0.2, 46, 1.6);
      strum(b, 0.08, [C5, E5, G5, C6, E6], 0.05, 0.3, 1.0);
      horn(b, 0.2, C5, 0.1, 1.2);
      horn(b, 0.2, E5, 0.08, 1.2);
      horn(b, 0.2, G5, 0.07, 1.2);
      brassBell(b, 0.36, C6, 0.18, 0.6);
      shimmer(b, 0.4, 0.1, 30, 1.6, 0.11);
    },
  },

  // ----- Pickups and ticks -----
  coin: {
    dur: 0.2, peak: 0.228, prio: 1, bus: 'ui', variants: 4, lp: 4000,
    render: (b) => {
      // A small warm "plink" an octave under a real coin's ring, so a long fountain stays easy.
      const f = E6 * (0.99 + b.rand() * 0.02);
      tone(b, 0, f, 0.8, { a: 0.003, tau: 0.03 });
      tone(b, 0, f * 1.5, 0.2, { a: 0.003, tau: 0.018 });
      tone(b, 0.022, f * 2, 0.16, { a: 0.003, tau: 0.02 });
      tone(b, 0, f / 2, 0.25, { a: 0.003, tau: 0.02 });
    },
  },
  gem: {
    dur: 0.55, peak: 0.162, prio: 2, bus: 'chime', variants: 3, lp: 4500,
    render: (b) => {
      const f = C6 * (0.995 + b.rand() * 0.01);
      chime(b, 0, f, 0.7, 0.09);
      chime(b, 0.045, f * 1.5, 0.4, 0.11);
      tone(b, 0.08, f * 2, 0.1, { a: 0.006, tau: 0.07 });
    },
  },
  /** A buddy chips the waiting rock: a pebble-sized "tk", felt more than heard. */
  buddyChip: {
    dur: 0.1, peak: 0.186, prio: 1, bus: 'perc', variants: 4, lp: 3500,
    render: (b) => {
      const f = 620 + b.rand() * 220;
      tone(b, 0, f, 1, { to: f * 0.8, glide: 0.03, a: 0.004, tau: 0.014 });
      noise(b, 0.002, 0.2, { type: 'bp', f: 1500 + b.rand() * 500, q: 2, a: 0.002, tau: 0.004 });
    },
  },
  recutTick: {
    dur: 0.1, peak: 0.263, prio: 2, bus: 'ui', lp: 3500,
    render: (b) => {
      wood(b, 0, 880, 1);
      tone(b, 0, 1760, 0.2, { tau: 0.014 });
    },
  },
  recutOffer: {
    dur: 0.7, peak: 0.24, prio: 3, bus: 'chime',
    render: (b) => {
      chime(b, 0, D6, 0.6, 0.14);
      chime(b, 0.11, G6, 0.7, 0.18);
    },
  },
  recutWin: {
    dur: 1.6, peak: 0.442, prio: 5, bus: 'chime', duck: 1.3, lp: 5000,
    render: (b) => {
      clank(b, 0, 2100, 0.45, 0.1);
      arp(b, 0.04, [G5, C6, E6, G6, C7], 0.065, 0.4, 0.28);
      horn(b, 0.06, C5, 0.14, 0.8);
      horn(b, 0.06, G5, 0.1, 0.8);
      shimmer(b, 0.35, 0.11, 20, 0.7);
    },
  },
  recutFail: {
    dur: 0.7, peak: 0.36, prio: 4, bus: 'perc',
    render: (b) => {
      crack(b, 0, 0.8, 1300, 6, 0.1);
      wood(b, 0.02, 220, 0.6);
      tone(b, 0.1, A4, 0.3, { to: E4, glide: 0.25, tau: 0.12, shape: 'tri' });
    },
  },

  // ----- Fever and streak -----
  feverStart: {
    dur: 2.2, peak: 0.597, prio: 5, bus: 'chime', duck: 1.4, lp: 6000,
    render: (b) => {
      brassBell(b, 0, C5, 0.6, 0.7);
      brassBell(b, 0.16, G5, 0.48, 0.6);
      brassBell(b, 0.32, C6, 0.42, 0.55);
      horn(b, 0.32, C4, 0.12, 0.9);
      horn(b, 0.32, E4, 0.09, 0.9);
      horn(b, 0.32, G4, 0.09, 0.9);
      noise(b, 0, 0.12, { type: 'bp', f: 800, to: 5000, q: 1.5, a: 0.4, tau: 0.1 });
      shimmer(b, 0.45, 0.09, 24, 0.9);
    },
  },
  feverEnd: {
    dur: 1.1, peak: 0.255, prio: 4, bus: 'chime',
    render: (b) => {
      arp(b, 0, [C6, A5, G5, E5], 0.1, 0.35, 0.2);
      brassBell(b, 0.4, C5, 0.25, 0.3);
    },
  },
  streakSaved: {
    dur: 0.9, peak: 0.409, prio: 4, bus: 'chime',
    render: (b) => {
      clank(b, 0, 1180, 0.7, 0.18);
      chime(b, 0.07, E6, 0.4, 0.18);
      chime(b, 0.14, A6, 0.35, 0.2);
    },
  },
  streakLost: {
    dur: 0.55, peak: 0.167, prio: 2, bus: 'chime',
    render: (b) => {
      tone(b, 0, E5, 0.6, { tau: 0.09, a: 0.01, shape: 'tri' });
      tone(b, 0.12, C5, 0.6, { to: C5 * 0.94, glide: 0.2, tau: 0.11, a: 0.01, shape: 'tri' });
    },
  },

  // ----- Upgrades and unlocks -----
  upHammer: {
    dur: 0.9, peak: 0.62, prio: 4, bus: 'perc', lp: 5500,
    render: (b) => {
      thump(b, 0, 0.5, 160);
      clank(b, 0, 880, 0.8, 0.14);
      clank(b, 0.1, 1175, 0.5, 0.11);
      arp(b, 0.17, [E6, G6, C7], 0.045, 0.22, 0.14);
      shimmer(b, 0.26, 0.09, 8, 0.25);
    },
  },
  upLuck: {
    dur: 1.0, peak: 0.413, prio: 4, bus: 'chime', lp: 5000,
    render: (b) => {
      wood(b, 0, 480, 0.4);
      arp(b, 0.02, [G5, A5, C6, D6, E6, A6], 0.042, 0.32, 0.16);
      shimmer(b, 0.22, 0.14, 14, 0.45);
    },
  },
  upChisel: {
    dur: 0.9, peak: 0.586, prio: 4, bus: 'perc', lp: 5000,
    render: (b) => {
      ratchet(b, 0, 9, 0.6, 0.05, 0.88);
      clank(b, 0.33, 1320, 0.75, 0.12);
      arp(b, 0.38, [C6, G6], 0.06, 0.28, 0.14);
    },
  },
  milestone: {
    dur: 2.2, peak: 0.6, prio: 5, bus: 'chime', duck: 1.6, lp: 5500,
    render: (b) => {
      thump(b, 0, 0.6, 130);
      horn(b, 0, G4, 0.18, 0.2);
      horn(b, 0.13, C5, 0.18, 0.2);
      horn(b, 0.26, E5, 0.18, 0.2);
      horn(b, 0.4, G5, 0.16, 1.2);
      horn(b, 0.4, C5, 0.12, 1.2);
      horn(b, 0.4, E5, 0.1, 1.2);
      strum(b, 0.4, [C5, E5, G5, C6, E6, G6], 0.035, 0.25, 1.1);
      brassBell(b, 0.4, C6, 0.16, 0.6);
      coinSpill(b, 0.55, 0.09, 14, 0.6);
      shimmer(b, 0.5, 0.1, 24, 1.2);
    },
  },
  hammerEvolve: {
    dur: 2.0, peak: 0.828, prio: 5, bus: 'chime', duck: 1.5,
    render: (b) => {
      noise(b, 0, 0.2, { type: 'bp', f: 400, to: 5200, q: 2, a: 0.4, tau: 0.06 });
      tone(b, 0, C4, 0.18, { to: C5, glide: 0.42, a: 0.35, tau: 0.08, shape: 'tri' });
      thump(b, 0.44, 0.7, 130);
      clank(b, 0.44, 660, 0.7, 0.3);
      pad(b, 0.46, [C5, G5, E6], 0.1, 1.4, 0.03);
      arp(b, 0.5, [C6, E6, G6, C7], 0.07, 0.22, 0.3);
      shimmer(b, 0.62, 0.1, 22, 0.9);
    },
  },
  unlockTier: {
    dur: 2.8, peak: 0.95, prio: 5, bus: 'chime', duck: 2.4, duckTo: 0.25, lp: 6500,
    render: (b) => {
      // Stone door grinding open, then a fanfare into the new place.
      noise(b, 0, 0.45, { type: 'lp', f: 260, to: 700, q: 1.3, a: 0.12, tau: 0.16, am: [27, 0.7] });
      thump(b, 0.34, 0.6, 105);
      horn(b, 0.36, G4, 0.2, 0.28);
      horn(b, 0.52, C5, 0.2, 0.28);
      boom(b, 0.68, 0.45);
      crown(b, 0.68, 0.9, 2);
      fanfare(b, 0.68, [C5, E5, G5, C6], 0.19, 1.6);
      choir(b, 0.7, [C4, G4, E5], 0.033, 2, 0.14);
      brassBell(b, 0.68, C6, 0.16, 0.6);
      arp(b, 0.86, [G5, C6, E6, G6], 0.085, 0.18, 0.34);
      shimmer(b, 0.9, 0.08, 26, 1.4);
    },
  },
  selectTier: {
    dur: 0.45, peak: 0.373, prio: 2, bus: 'perc',
    render: (b) => {
      noise(b, 0, 0.45, { type: 'lp', f: 700, to: 350, a: 0.04, tau: 0.04 });
      wood(b, 0.1, 260, 0.8);
      wood(b, 0.17, 390, 0.5);
      chime(b, 0.18, G5, 0.2, 0.08);
    },
  },
  buyHammer: {
    dur: 2.4, peak: 0.95, prio: 5, bus: 'chime', duck: 2, duckTo: 0.25, lp: 6000,
    render: (b) => {
      // Two blows on the anvil, then the new hammer is raised.
      clank(b, 0, 740, 0.7, 0.22);
      thump(b, 0, 0.6, 140);
      clank(b, 0.19, 988, 0.6, 0.26);
      thump(b, 0.19, 0.5, 130);
      boom(b, 0.4, 0.55);
      crown(b, 0.4, 0.9, 1.9);
      fanfare(b, 0.4, [C5, E5, G5, C6], 0.18, 1.5);
      arp(b, 0.42, [E5, G5, C6, E6, G6], 0.065, 0.24, 0.3);
      choir(b, 0.44, [C4, G4, E5], 0.032, 1.8, 0.14);
      shimmer(b, 0.55, 0.09, 26, 1.3, 0.11);
    },
  },
  equipHammer: {
    dur: 0.45, peak: 0.293, prio: 3, bus: 'ui', lp: 4500,
    render: (b) => {
      noise(b, 0, 0.4, { type: 'bp', f: 600, to: 2400, q: 1.4, a: 0.06, tau: 0.02 });
      clank(b, 0.09, 960, 0.6, 0.08);
      wood(b, 0.09, 330, 0.6);
    },
  },

  // ----- Discoveries and progress -----
  crystalCommon: {
    dur: 0.7, peak: 0.36, prio: 3, bus: 'chime',
    render: (b) => { arp(b, 0, [G5, C6], 0.09, 0.6, 0.16); },
  },
  crystalRare: {
    dur: 1.0, peak: 0.46, prio: 4, bus: 'chime',
    render: (b) => {
      arp(b, 0, [E5, A5, C6, E6], 0.072, 0.45, 0.22);
      shimmer(b, 0.24, 0.1, 8, 0.3);
    },
  },
  crystalEpic: {
    dur: 1.7, peak: 0.66, prio: 5, bus: 'chime', duck: 1.8, duckTo: 0.3, lp: 6000,
    render: (b) => {
      arp(b, 0, [A4, C5, E5, A5, C6, E6], 0.065, 0.32, 0.34);
      pad(b, 0.3, [A4, E5, C6], 0.08, 1.2);
      shimmer(b, 0.34, 0.11, 20, 0.8);
    },
  },
  crystalMythic: {
    dur: 3, peak: 0.95, prio: 5, bus: 'chime', duck: 2.6, duckTo: 0.22, lp: 6500,
    render: (b) => {
      boom(b, 0, 0.5);
      crown(b, 0.45, 1, 2.4);
      fanfare(b, 0.62, [C5, E5, G5, C6], 0.14, 1.6);
      choir(b, 0.5, [C4, G4, E5, C6], 0.035, 2.4, 0.2);
      brassBell(b, 0, C5, 0.28, 0.65);
      noise(b, 0, 0.1, { type: 'bp', f: 700, to: 7000, q: 2, a: 0.45, tau: 0.12 });
      arp(b, 0.08, [C5, D5, E5, G5, A5, C6, D6, E6, G6, A6, C7], 0.05, 0.18, 0.4);
      pad(b, 0.45, [C4, G4, C5, E5, A5, D6], 0.055, 2.1, 0.22);
      shimmer(b, 0.6, 0.1, 40, 1.6, 0.12);
    },
  },
  starUp: {
    dur: 1.1, peak: 0.478, prio: 4, bus: 'chime', lp: 5000,
    render: (b) => {
      tone(b, 0, G5, 0.3, { to: G6, glide: 0.14, a: 0.01, tau: 0.08 });
      brassBell(b, 0.14, G6, 0.4, 0.3);
      shimmer(b, 0.18, 0.16, 10, 0.35);
    },
  },
  levelUp: {
    dur: 2.3, peak: 0.95, prio: 5, bus: 'chime', duck: 1.8, duckTo: 0.28, lp: 6500,
    render: (b) => {
      horn(b, 0, C5, 0.24, 0.18);
      horn(b, 0.11, E5, 0.24, 0.18);
      horn(b, 0.22, G5, 0.24, 0.18);
      crown(b, 0.34, 0.9, 1.7);
      fanfare(b, 0.34, [C5, E5, G5, C6], 0.19, 1.4);
      strum(b, 0.34, [C4, G4, C5, E5, G5, C6], 0.028, 0.24, 1.3);
      brassBell(b, 0.36, C6, 0.16, 0.6);
      choir(b, 0.4, [C4, G4, E5], 0.028, 1.6, 0.15);
      shimmer(b, 0.5, 0.08, 22, 1.2);
    },
  },
  eraUp: {
    dur: 2.6, peak: 0.576, prio: 5, bus: 'chime', duck: 1.3,
    render: (b) => {
      pad(b, 0, [C4, G4, E5], 0.1, 2.4, 0.35);
      noise(b, 0, 0.12, { type: 'bp', f: 300, to: 3200, q: 1.3, a: 0.6, tau: 0.2 });
      brassBell(b, 0.5, G4, 0.3, 0.55);
      brassBell(b, 0.82, C5, 0.3, 0.55);
      brassBell(b, 1.14, E5, 0.3, 0.55);
      arp(b, 1.25, [G5, C6, E6, G6], 0.075, 0.2, 0.34);
      shimmer(b, 1.3, 0.08, 20, 0.9);
    },
  },
  shelfComplete: {
    dur: 1.9, peak: 0.5, prio: 5, bus: 'chime', duck: 1.3,
    render: (b) => {
      // Six pedestals light one after another.
      [C5, D5, E5, G5, A5, C6].forEach((f, i) => {
        wood(b, i * 0.11, 420 + i * 40, 0.18);
        chime(b, i * 0.11, f, 0.36, 0.24);
      });
      pad(b, 0.72, [C5, E5, G5, C6], 0.075, 1.1, 0.05);
      shimmer(b, 0.76, 0.1, 18, 0.7);
    },
  },
  shelfClaim: {
    dur: 1.6, peak: 0.52, prio: 5, bus: 'chime', duck: 1.3, lp: 4500,
    render: (b) => {
      wood(b, 0, 300, 0.6);
      noise(b, 0.04, 0.2, { type: 'bp', f: 600, to: 2500, q: 2, a: 0.07, tau: 0.03 });
      for (let i = 0; i < 12; i++) clank(b, 0.14 + i * 0.045 + b.rand() * 0.02, 2200 + b.rand() * 1400, 0.16, 0.035);
      arp(b, 0.2, [C6, E6, G6, C7], 0.08, 0.3, 0.3);
      horn(b, 0.34, C5, 0.1, 0.9);
      horn(b, 0.34, E5, 0.08, 0.9);
    },
  },
  prestige: {
    dur: 3.4, peak: 0.95, prio: 5, bus: 'chime', duck: 2.8, duckTo: 0.22, lp: 6500,
    render: (b) => {
      noise(b, 0, 0.2, { type: 'bp', f: 200, to: 6500, q: 1.8, a: 0.9, tau: 0.08 });
      tone(b, 0, C4, 0.15, { to: C5 * 2, glide: 0.95, a: 0.8, tau: 0.08, shape: 'tri' });
      thump(b, 1.0, 0.7, 95);
      brassBell(b, 1.0, C4 * 2, 0.4, 0.9);
      brassBell(b, 1.02, G5, 0.24, 0.8);
      pad(b, 1.02, [C4, G4, D5, E5, A5], 0.07, 2.3, 0.1);
      arp(b, 1.15, [C6, D6, E6, G6, A6, C7, D7, E7], 0.09, 0.14, 0.45);
      shimmer(b, 1.2, 0.09, 45, 1.8, 0.13);
    },
  },

  // ----- Reward loops -----
  levelReward: {
    dur: 1.6, peak: 0.625, prio: 5, bus: 'chime', duck: 1.2, lp: 5500,
    render: (b) => {
      wood(b, 0, 420, 0.5);
      strum(b, 0.02, [G4, C5, E5, G5, C6], 0.04, 0.45, 1.0);
      horn(b, 0.22, C5, 0.12, 0.8);
      horn(b, 0.22, G5, 0.09, 0.8);
      glass(b, 0.24, E6, 0.25, 0.35);
      shimmer(b, 0.3, 0.1, 18, 0.8);
    },
  },
  /** Barely-there nudge when a goal moves on. */
  goalTick: {
    dur: 0.2, peak: 0.0973, prio: 1, bus: 'chime', lp: 3500,
    render: (b) => { chime(b, 0, E6, 1, 0.035); },
  },
  goalDone: {
    dur: 1.3, peak: 0.374, prio: 4, bus: 'chime',
    render: (b) => {
      strum(b, 0, [E5, G5, C6], 0.08, 0.55, 0.9);
      chime(b, 0.24, E6, 0.4, 0.3);
      chime(b, 0.24, G6, 0.25, 0.3);
      shimmer(b, 0.3, 0.1, 10, 0.5);
    },
  },
  goalClaim: {
    dur: 1.2, peak: 0.55, prio: 5, bus: 'chime', duck: 0.8, lp: 4500,
    render: (b) => {
      wood(b, 0, 500, 0.5);
      arp(b, 0.02, [C6, E6, G6, C7], 0.055, 0.4, 0.2);
      coinSpill(b, 0.14, 0.14, 12, 0.45);
      shimmer(b, 0.3, 0.09, 10, 0.4);
    },
  },
  chestReady: {
    dur: 1.2, peak: 0.38, prio: 4, bus: 'chime',
    render: (b) => {
      wood(b, 0, 300, 0.6);
      wood(b, 0.09, 350, 0.45);
      brassBell(b, 0.16, G5, 0.4, 0.3);
      brassBell(b, 0.32, C6, 0.4, 0.35);
    },
  },
  chestShake: {
    dur: 0.75, peak: 0.493, prio: 3, bus: 'perc', variants: 2,
    render: (b) => {
      for (let i = 0; i < 7; i++) {
        const at = i * 0.085 + b.rand() * 0.015;
        const lift = 0.45 + i * 0.09;
        wood(b, at, 210 + (i % 2) * 70 + i * 8, lift);
        coinSpill(b, at + 0.012, 0.09 * lift, 3, 0.03);
      }
      noise(b, 0, 0.18, { type: 'bp', f: 300, to: 1400, q: 1.5, a: 0.5, tau: 0.05 });
    },
  },
  chestOpen: {
    dur: 2.5, peak: 0.95, prio: 5, bus: 'chime', duck: 2.3, duckTo: 0.25, lp: 5500,
    render: (b) => {
      clank(b, 0, 900, 0.6, 0.1);
      tone(b, 0.02, 170, 0.18, { to: 340, glide: 0.18, a: 0.04, tau: 0.07, shape: 'tri', am: [33, 0.9] });
      boom(b, 0.17, 0.75);
      crown(b, 0.2, 0.85, 2);
      fanfare(b, 0.22, [C5, E5, G5, C6], 0.13, 1.4);
      choir(b, 0.2, [C4, G4, C5, E5], 0.035, 2.1, 0.12);
      strum(b, 0.2, [C5, E5, G5, C6, E6, G6], 0.04, 0.3, 1.2);
      coinSpill(b, 0.22, 0.14, 34, 1.3);
      brassBell(b, 0.34, C6, 0.18, 0.7);
      shimmer(b, 0.4, 0.1, 36, 1.8, 0.12);
    },
  },
  dailyReady: {
    dur: 1.2, peak: 0.241, prio: 3, bus: 'chime',
    render: (b) => {
      strum(b, 0, [C5, G5, E6], 0.12, 0.5, 1.0);
      chime(b, 0.36, C6, 0.3, 0.3);
    },
  },
  dailyClaim: {
    dur: 1.8, peak: 0.56, prio: 5, bus: 'chime', duck: 1.3, lp: 5000,
    render: (b) => {
      strum(b, 0, [F4, A4, C5, F5, A5], 0.045, 0.45, 1.2);
      glass(b, 0.2, C6, 0.3, 0.3);
      glass(b, 0.3, F5 * 2, 0.25, 0.3);
      choir(b, 0.2, [F4, C5], 0.04, 1.4, 0.15);
      shimmer(b, 0.34, 0.11, 22, 1.0);
    },
  },
  boostStart: {
    dur: 1.2, peak: 0.44, prio: 4, bus: 'chime', lp: 4500,
    render: (b) => {
      noise(b, 0, 0.3, { type: 'bp', f: 300, to: 4500, q: 1.8, a: 0.34, tau: 0.04 });
      tone(b, 0, C4, 0.3, { to: C5, glide: 0.34, a: 0.3, tau: 0.05, shape: 'tri' });
      arp(b, 0.36, [C6, G6, C7], 0.05, 0.4, 0.2);
      coinSpill(b, 0.38, 0.14, 12, 0.4);
    },
  },
  boostEnd: {
    dur: 0.8, peak: 0.169, prio: 3, bus: 'chime',
    render: (b) => { arp(b, 0, [G5, E5, C5], 0.1, 0.5, 0.16); },
  },

  // ----- Hidden delights -----
  catPurr: {
    dur: 2.0, peak: 0.276, prio: 4, bus: 'ui',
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
    dur: 1.2, peak: 0.261, prio: 3, bus: 'chime', lp: 3500,
    render: (b) => {
      partials(b, 0, 1870, 1, [[1, 1, 0.14], [1.41, 0.5, 0.1], [2.63, 0.3, 0.06]], 0.001);
      partials(b, 0.13, 1980, 0.45, [[1, 1, 0.1], [1.52, 0.4, 0.07]], 0.001);
      noise(b, 0, 0.3, { type: 'hp', f: 5000, tau: 0.003 });
      // Filament flicker.
      noise(b, 0.04, 0.12, { type: 'bp', f: 180, q: 3, a: 0.01, tau: 0.12, am: [17, 1] });
      tone(b, 0.3, 1870, 0.12, { tau: 0.16, am: [8, 0.7] });
    },
  },
  butterfly: {
    dur: 1.8, peak: 0.155, prio: 3, bus: 'chime', lp: 3500,
    render: (b) => {
      [E6, G6, A6, D7, C7, A6, E7].forEach((f, i) => {
        tone(b, i * 0.14 + b.rand() * 0.02, f, 0.45, { a: 0.03, tau: 0.13, am: [14, 0.75], vib: [5, 0.006] });
      });
      noise(b, 0, 0.06, { type: 'bp', f: 3200, to: 5200, q: 2, a: 0.4, tau: 0.4, dur: 1.4, am: [13, 1] });
    },
  },
  gearSpin: {
    dur: 1.1, peak: 0.283, prio: 3, bus: 'perc', lp: 3800,
    render: (b) => {
      ratchet(b, 0, 16, 0.6, 0.075, 0.91);
      noise(b, 0, 0.14, { type: 'bp', f: 500, to: 1500, q: 4, a: 0.4, tau: 0.15, am: [30, 0.6] });
      clank(b, 0.72, 1650, 0.5, 0.09);
      tone(b, 0.76, C6, 0.18, { to: E6, glide: 0.08, tau: 0.07 });
    },
  },
  gemSpark: {
    dur: 0.8, peak: 0.229, prio: 3, bus: 'chime', lp: 4500,
    render: (b) => {
      arp(b, 0, [C6, G6, C7], 0.07, 0.5, 0.16);
      shimmer(b, 0.15, 0.12, 6, 0.2);
    },
  },

  // ----- Money and housekeeping -----
  sell: {
    dur: 0.8, peak: 0.307, prio: 4, bus: 'ui', lp: 3800,
    render: (b) => {
      wood(b, 0, 450, 0.7);
      clank(b, 0.05, 1975, 0.45, 0.06);
      chime(b, 0.1, E6, 0.4, 0.14);
      chime(b, 0.17, C7, 0.35, 0.18);
    },
  },
  reset: {
    dur: 0.7, peak: 0.347, prio: 4, bus: 'ui',
    render: (b) => {
      noise(b, 0, 0.6, { type: 'bp', f: 2600, to: 250, q: 1.4, a: 0.08, tau: 0.12 });
      wood(b, 0.38, 200, 0.8);
    },
  },
} satisfies Record<string, CueDef>;

export type CueName = keyof typeof CUES;

/** 12 dB/octave low-pass, run over the finished take. */
function rollOff(d: Float32Array, hz: number): void {
  const w = (2 * Math.PI * hz) / RENDER_RATE;
  const alpha = Math.sin(w) / (2 * Math.SQRT1_2);
  const cw = Math.cos(w);
  const b0 = (1 - cw) / 2 / (1 + alpha);
  const a1 = (-2 * cw) / (1 + alpha);
  const a2 = (1 - alpha) / (1 + alpha);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < d.length; i++) {
    const x = d[i]!;
    const y = b0 * (x + 2 * x1 + x2) - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    d[i] = y;
  }
}

/** Render one take of a cue into samples at RENDER_RATE. */
export function renderCue(name: CueName, variant = 0): Float32Array {
  const def: CueDef = CUES[name];
  let seed = 2166136261;
  for (let i = 0; i < name.length; i++) seed = Math.imul(seed ^ name.charCodeAt(i), 16777619);
  const b = createBuf(def.dur, (seed + variant * 7919) >>> 0);
  def.render(b);
  rollOff(b.data, def.lp ?? 8000);
  return finish(b, def.peak);
}
