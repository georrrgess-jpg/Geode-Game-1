/**
 * Who lives in the game, and how each of them sounds: eight Titans, seventeen buddies, and the beats of a duel.
 * Synthesised from first to last, so that they are the same with every file blocked; sfx/bake.mjs mixes them ahead.
 *
 * A Titan is two things: `say`, one note in its own throat, and `hit`, one piece of its own material. Every
 * phrase is written with these two, so what it is made of can be heard in a grunt as well as in its fall.
 */
import type { CueDef } from './cues';
import { driven, noise, partials, RENDER_RATE, tone, type Buf } from './synth';

const hz = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);
const TAU = Math.PI * 2;

// ---------- A throat ----------

interface Sing {
  /** Two formants (Hz) at the start, and where they go: the vowel. */
  from: readonly [number, number];
  to?: readonly [number, number];
  /** Ends this many semitones away. */
  bend?: number;
  a?: number;
  /** Fade at the end (seconds). */
  r?: number;
  vib?: readonly [number, number];
  /** How much each period differs from the last, 0 to 1: a rattle in the chest. */
  rough?: number;
  /** Air beside the note. */
  breath?: number;
  /** Only every second harmonic: a reed in a closed pipe. */
  odd?: boolean;
  /** Fall of the harmonics: 1 bright, 2 dull. */
  slope?: number;
  /** Width of the formants as a share of their pitch. */
  wide?: number;
}

/** One sung note: harmonics of a pitch, shaped by two moving formants and the lift of a third at 2.6 kHz. */
function sing(b: Buf, t: number, midi: number, dur: number, amp: number, o: Sing): void {
  const start = Math.floor(t * RENDER_RATE);
  const n = Math.min(b.data.length - start, Math.floor(dur * RENDER_RATE));
  if (n <= 0) return;
  const f0 = hz(midi);
  const to = o.to ?? o.from;
  const slope = o.slope ?? 1;
  const wide = o.wide ?? 0.2;
  const count = Math.min(26, Math.floor(4200 / f0));
  const levels = new Float32Array(count);
  const next = new Float32Array(count);
  const BLOCK = 256;
  const weigh = (out: Float32Array, u: number): void => {
    const f1 = o.from[0] * Math.pow(to[0] / o.from[0], u);
    const f2 = o.from[1] * Math.pow(to[1] / o.from[1], u);
    const pitch = f0 * Math.pow(2, ((o.bend ?? 0) * u) / 12);
    let all = 0;
    for (let k = 0; k < count; k++) {
      const h = o.odd ? k * 2 + 1 : k + 1;
      const f = pitch * h;
      const peak = (at: number, g: number): number => g / (1 + ((f - at) / (at * wide)) ** 2);
      const v = f > 7000 ? 0 : (0.05 + peak(f1, 1) + peak(f2, 0.7) + peak(2600, 0.22)) / Math.pow(h, slope * 0.5);
      out[k] = v;
      all += v * v;
    }
    const g = 1 / Math.sqrt(all + 1e-9);
    for (let k = 0; k < count; k++) out[k]! *= g;
  };
  weigh(next, 0);
  let phase = 0;
  let shake = 0;
  let shakeTo = 0;
  const attack = Math.max(1, (o.a ?? 0.02) * RENDER_RATE);
  const release = Math.max(1, Math.max(o.r ?? 0.06, dur * 0.22) * RENDER_RATE);
  const rough = o.rough ?? 0;
  for (let i = 0; i < n; i += BLOCK) {
    levels.set(next);
    weigh(next, Math.min(1, (i + BLOCK) / n));
    const end = Math.min(n, i + BLOCK);
    for (let j = i; j < end; j++) {
      const u = j / n;
      const s = j / RENDER_RATE;
      let f = f0 * Math.pow(2, ((o.bend ?? 0) * u) / 12);
      if (o.vib) f *= 1 + o.vib[1] * Math.sin(TAU * o.vib[0] * s) * Math.min(1, s / 0.2);
      const before = phase;
      phase += (f * (1 + shake * 0.05)) / RENDER_RATE;
      if (Math.floor(phase) !== Math.floor(before)) shakeTo = (b.rand() * 2 - 1) * rough;
      shake += (shakeTo - shake) * 0.02;
      const x = (j - i) / BLOCK;
      let y = 0;
      for (let k = 0; k < count; k++) {
        const lv = levels[k]! + (next[k]! - levels[k]!) * x;
        if (lv > 0.004) y += Math.sin(TAU * phase * (o.odd ? k * 2 + 1 : k + 1)) * lv;
      }
      // A rattling chest lets every other beat through weaker.
      const gate = 1 - rough * 0.55 * (0.5 + 0.5 * Math.sin(Math.PI * phase)) + shake * 0.4;
      // A push at the start, then it gives a little.
      b.data[start + j]! += y * gate * amp * (0.72 + 0.42 * Math.exp(-s / 0.09) - 0.16 * u) * Math.min(1, j / attack) * Math.min(1, (n - j) / release);
    }
  }
  if (o.breath) {
    const opts = { a: Math.max(0.01, dur * 0.2), tau: dur * 0.5, dur, q: 1.6 };
    noise(b, t, amp * o.breath * 2, { ...opts, type: 'bp', f: o.from[0] * 1.3, to: to[0] * 1.3 });
    noise(b, t, amp * o.breath * 1.4, { ...opts, type: 'bp', f: o.from[1] * 1.2, to: to[1] * 1.2 });
  }
}

/** A bubble: a small hollow that rises as it closes. */
function bubble(b: Buf, t: number, f: number, amp: number, tau = 0.022): void {
  tone(b, t, f, amp, { to: f * 1.9, glide: tau * 3.4, a: 0.004, tau, dur: tau * 4.5 });
}
/** A hollow log. */
function log(b: Buf, t: number, f: number, amp: number, tau = 0.05): void {
  tone(b, t, f * 1.05, amp, { to: f, glide: 0.012, a: 0.001, tau });
  partials(b, t, f, amp, [[1.52, 0.5, tau * 0.6], [2.74, 0.35, tau * 0.4], [4.2, 0.12, tau * 0.2]], 0.0008);
  noise(b, t, amp * 0.5, { type: 'bp', f: f * 2.4, q: 1.2, a: 0.0006, tau: 0.007 });
}
/** Two hard stones clapped: short, dry, a hint of a note. */
function clack(b: Buf, t: number, f: number, amp: number, tau = 0.018): void {
  for (const [k, a] of [[1, 1], [1.43, 0.8], [2.17, 0.55], [3.3, 0.3]] as const) {
    noise(b, t, amp * a * 1.7, { type: 'bp', f: f * k, q: 7, a: 0.0006, tau });
    tone(b, t, f * k * 1.03, amp * a * 0.4, { to: f * k, glide: 0.01, a: 0.0006, tau: tau * 0.9 });
  }
  noise(b, t, amp * 0.6, { type: 'bp', f: 4200, q: 1, a: 0.0003, tau: 0.002 });
}
/** Fine grains running. */
function sand(b: Buf, t: number, dur: number, amp: number, f: number, to = f): void {
  noise(b, t, amp, { type: 'bp', f, to, q: 0.9, a: dur * 0.3, tau: dur * 0.3, dur, am: [31, 0.35] });
  noise(b, t, amp * 0.5, { type: 'bp', f: f * 0.45, to: to * 0.45, q: 1.2, a: dur * 0.2, tau: dur * 0.35, dur, am: [13, 0.4] });
}
/** Struck glass. */
function glass(b: Buf, t: number, midi: number, amp: number, tau: number): void {
  partials(b, t, hz(midi), amp, [[1, 1, tau], [1.004, 0.6, tau * 1.1], [2.32, 0.42, tau * 0.5], [4.25, 0.2, tau * 0.22]], 0.0008);
  noise(b, t, amp * 0.3, { type: 'bp', f: 5200, q: 1.2, a: 0.0002, tau: 0.0015 });
}
/** The rim of a bowl, bowed. */
function bowl(b: Buf, t: number, midi: number, dur: number, amp: number, bend = 0): void {
  const f = hz(midi);
  const o = { a: dur * 0.3, tau: dur * 0.5, dur, to: f * Math.pow(2, bend / 12), glide: dur };
  tone(b, t, f, amp * 0.7, { ...o, vib: [5.1, 0.004] });
  tone(b, t, f * 1.006, amp * 0.5, { ...o, to: o.to * 1.006, vib: [4.3, 0.003] });
  tone(b, t, f * 2.71, amp * 0.35, { ...o, to: o.to * 2.71 });
  tone(b, t, f * 5.15, amp * 0.14, { ...o, to: o.to * 5.15 });
}
/** Ice under load: a sharp tick, and the crack racing away through the sheet, falling as it goes. */
function ice(b: Buf, t: number, amp: number, f: number, tau = 0.045): void {
  noise(b, t, amp * 0.9, { type: 'bp', f: 3600, q: 0.9, a: 0.0002, tau: 0.003 });
  tone(b, t, f * 2.6, amp * 0.8, { to: f, glide: tau * 1.3, a: 0.0006, tau });
  tone(b, t + 0.004, f * 4.1, amp * 0.35, { to: f * 1.5, glide: tau, a: 0.0006, tau: tau * 0.6 });
  noise(b, t, amp * 0.8, { type: 'bp', f: f * 1.5, to: f * 0.8, q: 2.5, a: 0.001, tau: tau * 0.6 });
}
/** A piece of iron: beaten, or with `long` left to ring. */
function iron(b: Buf, t: number, f: number, amp: number, long = 1): void {
  partials(b, t, f, amp, [
    [1, 1, 0.13 * long], [1.506, 0.8, 0.1 * long], [2.0, 0.5, 0.08 * long], [2.76, 0.42, 0.06 * long], [4.07, 0.2, 0.03 * long],
  ], 0.0006);
  noise(b, t, amp * 0.7, { type: 'bp', f: 3000, q: 1, a: 0.0003, tau: 0.004 });
}
/** A clock's escapement. */
function tock(b: Buf, t: number, amp: number, high: boolean): void {
  partials(b, t, high ? 1480 : 1110, amp * 0.8, [[1, 1, 0.012], [1.51, 0.7, 0.009], [2.32, 0.4, 0.006]], 0.0004);
  noise(b, t, amp * 0.8, { type: 'bp', f: high ? 2600 : 1900, q: 3, a: 0.0003, tau: 0.004 });
}
function coin(b: Buf, t: number, amp: number): void {
  partials(b, t, 1700 + b.rand() * 1100, amp, [[1, 1, 0.03], [1.47, 0.62, 0.026], [2.09, 0.46, 0.02], [2.56, 0.3, 0.014]], 0.0006);
}
/** Weight under a blow that a small speaker can still say. */
function weight(b: Buf, t: number, amp: number, f = 190): void {
  driven(b, t, f, amp, 0.05, 2.8);
  noise(b, t, amp * 0.7, { type: 'bp', f: 620, q: 1, a: 0.001, tau: 0.03 });
}

/** The hall it stands in: four echoes going round, darker each time. Laid over the whole take. */
function hall(b: Buf, wet: number, seconds: number): void {
  const d = b.data;
  const out = new Float32Array(d.length);
  for (const [delay, sign] of [[0.0297, 1], [0.0371, -1], [0.0411, 1], [0.0437, -1]] as const) {
    const n = Math.floor(delay * RENDER_RATE);
    const line = new Float32Array(n);
    const back = Math.pow(0.001, delay / seconds);
    const dull = 1 - Math.exp((-TAU * 2600) / RENDER_RATE);
    let low = 0;
    for (let i = 0; i < d.length; i++) {
      const j = i % n;
      const y = line[j]!;
      low += dull * (y - low);
      line[j] = d[i]! + low * back;
      out[i]! += y * sign;
    }
  }
  // Two all-passes make a wash of the four.
  for (const [delay, g] of [[0.0091, 0.6], [0.0033, 0.6]] as const) {
    const n = Math.floor(delay * RENDER_RATE);
    const line = new Float32Array(n);
    for (let i = 0; i < out.length; i++) {
      const j = i % n;
      const y = line[j]! - g * out[i]!;
      line[j] = out[i]! + g * y;
      out[i] = y;
    }
  }
  for (let i = 0; i < d.length; i++) d[i]! += out[i]! * wet;
}

// ---------- The Titans ----------

type Say = (b: Buf, t: number, midi: number, dur: number, amp: number, bend: number) => void;
type Hit = (b: Buf, t: number, amp: number, i: number) => void;

/** One note of a phrase: [when, MIDI, how long, how loud, bend]. */
type Phrase = ReadonlyArray<readonly [number, number, number, number, number?]>;
/** Its material: [when, how loud]. */
type Hits = ReadonlyArray<readonly [number, number]>;

interface TitanVoice {
  say: Say;
  hit: Hit;
  enter: readonly [Phrase, Hits];
  grunt: readonly [Phrase, Phrase, Phrase];
  hurt: readonly [Phrase, Phrase, Phrase, Phrase, Phrase];
  angry: readonly [Phrase, Hits];
  laugh: readonly [Phrase, Hits];
  /** When it sings each note of the motif as it gives itself up: everyone at their own pace. */
  yields: readonly [number, number, number, number];
  /** Its own material falling, a second and a half of it. */
  fall: (b: Buf) => void;
}

const TITANS: readonly TitanVoice[] = [
  { // 1 River Warden: a pond, a hollow log, a frog on the beat
    say: (b, t, m, dur, amp, bend) => {
      // A frog: the throat opens some thirty times a second, each time a small hollow pop.
      const step = 0.034;
      const count = Math.max(2, Math.round(dur / step));
      for (let i = 0; i < count; i++) {
        const u = i / count;
        const f = hz(m + bend * u);
        const a = amp * 0.85 * (0.6 + 0.4 * Math.sin(Math.PI * Math.min(1, u * 1.6 + 0.2)));
        partials(b, t + i * step, f, a, [[1, 0.8, 0.012], [2, 1, 0.011], [3, 0.6, 0.008], [4, 0.24, 0.006]], 0.002);
      }
      log(b, t, hz(m), amp * 0.9, 0.07);
    },
    hit: (b, t, amp, i) => {
      if (i % 3 === 0) log(b, t, [330, 392, 440][(i / 3) % 3 | 0]!, amp, 0.06);
      else bubble(b, t, 380 + b.rand() * 520, amp * 0.9, 0.018 + b.rand() * 0.02);
    },
    enter: [[[0.42, 60, 0.2, 0.9], [0.72, 60, 0.12, 0.8], [0.9, 67, 0.34, 1, 2]], [[0, 0.9], [0.07, 0.5], [0.15, 0.6], [0.24, 0.8], [0.3, 0.5], [0.38, 0.6], [0.6, 0.6], [0.66, 0.5], [0.84, 0.7], [1.26, 0.6], [1.32, 0.5], [1.4, 0.4]]],
    grunt: [[[0, 60, 0.1, 0.8], [0.12, 65, 0.16, 1, 2]], [[0, 62, 0.22, 1, -3]], [[0, 62, 0.12, 0.9], [0.14, 65, 0.18, 1, 1]]],
    hurt: [[[0, 67, 0.09, 1, 4], [0.11, 62, 0.16, 0.9, -5]], [[0, 69, 0.24, 1, -9]], [[0, 64, 0.07, 1], [0.08, 67, 0.07, 1], [0.16, 60, 0.14, 0.9, -4]], [[0, 65, 0.2, 1, -6], [0.22, 60, 0.12, 0.8]], [[0, 70, 0.08, 1], [0.1, 65, 0.2, 0.9, -8]]],
    angry: [[[0, 55, 0.16, 1], [0.18, 55, 0.16, 1], [0.36, 58, 0.16, 1], [0.54, 62, 0.56, 1.2, 5]], [[0, 1], [0.18, 1], [0.27, 0.6], [0.36, 1], [0.54, 0.9], [0.6, 0.6], [0.7, 0.6], [0.78, 0.6], [0.9, 0.7]]],
    laugh: [[[0, 74, 0.08, 1], [0.13, 74, 0.08, 0.9], [0.34, 72, 0.08, 0.9], [0.47, 72, 0.08, 0.8], [0.78, 69, 0.34, 0.8, -5]], [[0.07, 0.5], [0.22, 0.6], [0.4, 0.5], [0.8, 0.5], [0.86, 0.5], [0.95, 0.4]]],
    yields: [0, 0.18, 0.6, 0.78],
    fall: (b) => {
      noise(b, 0, 0.55, { type: 'bp', f: 520, to: 1500, q: 0.7, a: 0.25, tau: 0.5, dur: 1.7, am: [9, 0.35] });
      noise(b, 0.1, 0.3, { type: 'bp', f: 2600, to: 1500, q: 0.8, a: 0.3, tau: 0.45, dur: 1.6, am: [17, 0.5] });
      for (let i = 0; i < 38; i++) bubble(b, 0.05 + b.rand() * 1.5, 300 + b.rand() * 700, 0.2 + b.rand() * 0.25, 0.014 + b.rand() * 0.02);
      [0, 0.13, 0.31, 0.44, 0.66, 0.92].forEach((t, i) => log(b, t, [523, 440, 392, 330, 294, 247][i]!, 0.9 - i * 0.09, 0.07));
    },
  },
  { // 2 Basalt Colossus: columns blown like pipes, stone on stone, never a vowel
    say: (b, t, m, dur, amp, bend) => {
      const f = hz(m);
      const to = f * Math.pow(2, bend / 12);
      for (const [k, a] of [[1, 0.7], [2, 0.6], [3, 0.42], [4, 0.2], [6, 0.1]] as const) {
        tone(b, t, f * k, amp * a, { to: to * k, glide: dur, a: 0.012, tau: dur * 1.4, dur, shape: k < 3 ? 'tri' : 'sine' });
      }
      noise(b, t, amp * 0.6, { type: 'bp', f: f * 4, q: 2, a: 0.004, tau: 0.016 });
      noise(b, t, amp * 0.24, { type: 'bp', f: f * 2, q: 5, a: 0.02, tau: dur * 0.6, dur });
    },
    hit: (b, t, amp, i) => clack(b, t, [610, 480, 720, 540][i % 4]!, amp * 1.3, 0.024),
    enter: [[[0.1, 55, 0.24, 1], [0.5, 55, 0.24, 1], [0.9, 62, 0.5, 1.1]], [[0, 1], [0.4, 1], [0.8, 1.1], [1.0, 0.6], [1.2, 0.7]]],
    grunt: [[[0.03, 58, 0.18, 1]], [[0, 55, 0.09, 0.9], [0.13, 60, 0.15, 1]], [[0, 53, 0.24, 1]]],
    hurt: [[[0, 65, 0.08, 1], [0.1, 58, 0.18, 0.9]], [[0, 62, 0.26, 1, -4]], [[0, 60, 0.06, 1], [0.08, 60, 0.06, 1], [0.16, 53, 0.16, 1]], [[0, 58, 0.08, 1], [0.1, 63, 0.18, 1, -3]], [[0, 67, 0.14, 1, -5], [0.16, 55, 0.16, 0.9]]],
    angry: [[[0, 55, 0.12, 1], [0.25, 56, 0.12, 1], [0.5, 58, 0.12, 1], [0.75, 61, 0.5, 1.2]], [[0.125, 0.8], [0.25, 0.9], [0.375, 0.9], [0.5, 1], [0.6, 1], [0.69, 1], [0.75, 1.2]]],
    laugh: [[[0.04, 62, 0.08, 0.9], [0.24, 62, 0.08, 0.9], [0.44, 58, 0.08, 0.9], [0.84, 55, 0.3, 0.9]], [[0, 1], [0.2, 1], [0.4, 1], [0.6, 0.6], [0.8, 1]]],
    yields: [0, 0.25, 0.5, 1],
    fall: (b) => {
      [0, 0.25, 0.5, 0.75, 1, 1.25].forEach((t, i) => {
        clack(b, t, 760 - i * 75, 1.2, 0.05);
        const f = hz(67 - i * 2.4);
        for (const [k, a] of [[1, 0.5], [2, 0.5], [3, 0.35], [5, 0.12]] as const) tone(b, t, f * k, a, { to: f * k * 0.86, glide: 0.2, a: 0.002, tau: 0.09 });
        weight(b, t, 0.4 + i * 0.06, 200 - i * 8);
        for (let j = 0; j < 5; j++) clack(b, t + 0.05 + b.rand() * 0.16, 900 + b.rand() * 1500, 0.2, 0.006);
      });
    },
  },
  { // 3 Canyon Sphinx: sand, and a low reed that knows something
    say: (b, t, m, dur, amp, bend) => {
      sing(b, t, m - 5, dur, amp, { from: [700, 1450], to: [980, 1750], bend, odd: true, a: 0.045, r: 0.05, vib: [6.2, 0.012], wide: 0.13, breath: 0.09 });
      sand(b, t, dur * 1.1, amp * 0.35, 2300, 3200);
    },
    hit: (b, t, amp) => sand(b, t, 0.34, amp * 1.2, 1700, 2900),
    enter: [[[0.35, 58, 0.42, 0.8, 0], [0.8, 59, 0.22, 0.9, 1], [1.05, 62, 0.5, 1, 5]], [[0, 0.9], [0.22, 0.7], [0.62, 0.5]]],
    grunt: [[[0, 62, 0.3, 1, 5]], [[0, 65, 0.13, 1], [0.15, 66, 0.15, 0.9, 3]], [[0, 60, 0.24, 1, 4]]],
    hurt: [[[0, 70, 0.28, 1, -7]], [[0, 68, 0.1, 1, 3], [0.12, 65, 0.18, 1, -5]], [[0, 72, 0.14, 1, -3], [0.15, 67, 0.14, 0.8, -3]], [[0, 67, 0.08, 1, 5], [0.1, 72, 0.2, 1, -9]], [[0, 65, 0.3, 1, -4]]],
    angry: [[[0, 55, 0.36, 1, 3], [0.38, 59, 0.28, 1, 3], [0.68, 62, 0.6, 1.2, 8]], [[0, 1], [0.3, 1], [0.6, 1.2], [0.85, 1.2]]],
    laugh: [[[0, 70, 0.12, 0.9, 1], [0.16, 69, 0.12, 0.9, 1], [0.32, 67, 0.12, 0.9, 1], [0.48, 65, 0.12, 0.8, 1], [0.76, 62, 0.42, 0.9, 6]], [[0.1, 0.5], [0.6, 0.6]]],
    yields: [0, 0.42, 0.62, 1.14],
    fall: (b) => {
      noise(b, 0, 0.8, { type: 'bp', f: 1100, to: 3600, q: 1.1, a: 0.1, tau: 0.8, dur: 1.6, am: [37, 0.3] });
      noise(b, 0, 0.5, { type: 'bp', f: 480, to: 1300, q: 1.5, a: 0.06, tau: 0.5, dur: 1.5, am: [19, 0.4] });
      for (let i = 0; i < 90; i++) {
        const t = 1.5 * (i / 90) ** 0.7;
        noise(b, t, 0.3, { type: 'bp', f: 1500 + b.rand() * 2600, q: 5, a: 0.0004, tau: 0.004 });
      }
      sing(b, 0.05, 67, 1.3, 0.35, { from: [900, 1700], to: [600, 1250], bend: -14, odd: true, a: 0.1, r: 0.4, wide: 0.13 });
      glass(b, 1.5, 84, 0.25, 0.1);
    },
  },
  { // 4 Grotto Heart: a bowed bowl, cave drips, a diva's slide
    say: (b, t, m, dur, amp, bend) => {
      sing(b, t, m + 4, dur, amp * 0.8, { from: [420, 900], to: [820, 1250], bend, a: Math.min(0.09, dur * 0.3), r: 0.09, vib: [5.6, 0.022], slope: 1.6, wide: 0.22 });
      bowl(b, t, m + 16, dur * 1.1, amp * 0.35, bend);
    },
    hit: (b, t, amp, i) => {
      const f = [1250, 1660, 940, 1870][i % 4]!;
      tone(b, t, f * 0.7, amp * 0.6, { to: f * 1.25, glide: 0.035, a: 0.002, tau: 0.02 });
      tone(b, t + 0.09, f * 0.72, amp * 0.18, { to: f * 1.2, glide: 0.035, a: 0.002, tau: 0.018 });
    },
    enter: [[[0.18, 60, 0.46, 0.8, 7], [0.64, 67, 0.9, 1, -2]], [[0, 1], [0.12, 0.7], [0.5, 0.6], [1.0, 0.5], [1.34, 0.6]]],
    grunt: [[[0, 65, 0.36, 1, -7]], [[0, 60, 0.32, 1, 7]], [[0, 67, 0.16, 0.9, -3], [0.17, 62, 0.2, 1, 3]]],
    hurt: [[[0, 74, 0.33, 1, -12]], [[0, 70, 0.12, 0.9, 5], [0.13, 74, 0.2, 1, -5]], [[0, 77, 0.3, 0.9, -5]], [[0, 72, 0.12, 1, -4], [0.14, 67, 0.2, 0.9, -7]], [[0, 67, 0.32, 1, 9]]],
    angry: [[[0, 62, 0.4, 1, -1], [0.4, 61, 0.9, 1.2, 14]], [[0, 0.8], [0.06, 0.8], [0.12, 0.8], [0.18, 0.8], [0.4, 0.8]]],
    laugh: [[[0, 72, 0.15, 0.9, -2], [0.17, 74, 0.15, 0.9, -2], [0.34, 76, 0.15, 0.9, -2], [0.51, 72, 0.15, 0.9, -2], [0.68, 67, 0.6, 1, -5]], [[0.1, 0.4], [0.9, 0.5]]],
    yields: [0, 0.38, 0.76, 1.14],
    fall: (b) => {
      // A chandelier lets go of its hook and comes down through itself.
      for (let i = 0; i < 54; i++) {
        const u = i / 54;
        glass(b, 0.02 + 1.45 * u ** 0.8 + b.rand() * 0.04, [96, 93, 91, 88, 86, 84, 81, 79][Math.min(7, (u * 8) | 0)]! + [0, 3, 7][i % 3]!, 0.16 + b.rand() * 0.16, 0.05 + b.rand() * 0.12);
      }
      bowl(b, 0, 72, 1.5, 0.45, -5);
      noise(b, 1.25, 0.5, { type: 'bp', f: 2600, to: 1600, q: 0.8, a: 0.003, tau: 0.09 });
    },
  },
  { // 5 Glacier King: a sheet that cracks, wind across a bone flute, a huff
    say: (b, t, m, dur, amp, bend) => {
      const f = hz(m + 7);
      const o = { a: dur * 0.25, tau: dur * 0.7, dur };
      const to = f * Math.pow(2, bend / 12);
      noise(b, t, amp * 2.6, { ...o, type: 'bp', f, to, q: 14 });
      noise(b, t, amp * 1.6, { ...o, type: 'bp', f: f * 2, to: to * 2, q: 12 });
      noise(b, t, amp * 0.5, { ...o, type: 'bp', f: 700, to: 460, q: 0.8 });
      tone(b, t, f, amp * 0.35, { ...o, to, glide: dur, vib: [4.2, 0.02] });
    },
    hit: (b, t, amp, i) => ice(b, t, amp, [520, 690, 430, 800][i % 4]!),
    enter: [[[0.3, 58, 0.5, 1, 2], [0.88, 65, 0.66, 1.1, -5]], [[0, 1.1], [0.05, 0.5], [0.21, 0.8], [0.8, 0.9], [0.84, 0.5]]],
    grunt: [[[0.02, 62, 0.34, 1.2, -4]], [[0, 65, 0.12, 1], [0.16, 60, 0.2, 1.1, -3]], [[0, 60, 0.1, 1], [0.13, 64, 0.22, 1.1, -5]]],
    hurt: [[[0, 72, 0.3, 1.1, -10]], [[0, 65, 0.1, 1.1], [0.12, 70, 0.2, 1, -6]], [[0, 67, 0.3, 1.1, 6]], [[0, 69, 0.12, 1.1, -5], [0.14, 64, 0.18, 1, -5]], [[0, 74, 0.22, 1.1, -12]]],
    angry: [[[0.08, 62, 0.14, 0.9, 0], [0.32, 62, 0.14, 0.9, 0], [0.62, 60, 0.7, 1.2, 12]], [[0, 1.4], [0.03, 1], [0.24, 1.4], [0.28, 1], [0.46, 1], [0.51, 1.2], [0.56, 1.5]]],
    laugh: [[[0, 60, 0.16, 1.1, -3], [0.22, 60, 0.16, 1.1, -3], [0.44, 58, 0.16, 1, -3], [0.66, 55, 0.16, 1, -3], [0.95, 53, 0.4, 1, -4]], [[0.95, 0.5]]],
    yields: [0, 0.5, 0.75, 1],
    fall: (b) => {
      [0, 0.06, 0.17, 0.33, 0.4].forEach((t, i) => ice(b, t, 1 - i * 0.08, 760 - i * 70, 0.07));
      noise(b, 0.35, 0.9, { type: 'bp', f: 1400, to: 420, q: 1.3, a: 0.4, tau: 0.3, dur: 1.2, am: [26, 0.55] });
      noise(b, 0.35, 0.35, { type: 'bp', f: 3000, to: 1700, q: 1, a: 0.4, tau: 0.25, dur: 1.1, am: [41, 0.6] });
      for (let i = 0; i < 16; i++) ice(b, 1.1 + b.rand() * 0.42, 0.3, 500 + b.rand() * 900, 0.02);
      weight(b, 1.32, 0.8, 185);
    },
  },
  { // 6 Rift Furnace: a bellows for lungs, a grate for teeth, an anvil for a tongue
    say: (b, t, m, dur, amp, bend) => {
      noise(b, t, amp * 1.5, { type: 'bp', f: 480, to: 1150, q: 1.6, a: dur * 0.45, tau: dur * 0.3, dur, am: [13, 0.6] });
      noise(b, t, amp * 0.8, { type: 'bp', f: 1500, to: 900, q: 1.6, a: dur * 0.3, tau: dur * 0.35, dur, am: [44, 0.5] });
      sing(b, t, m - 12, dur, amp * 0.8, { from: [620, 1250], to: [880, 1800], bend, rough: 0.7, a: dur * 0.25, r: dur * 0.3, slope: 0.7 });
    },
    hit: (b, t, amp, i) => {
      if (i % 2) for (let j = 0; j < 7; j++) partials(b, t + j * 0.017, 820 + j * 26, amp * 0.4, [[1, 1, 0.014], [1.73, 0.7, 0.01], [2.9, 0.4, 0.007]], 0.0008);
      else iron(b, t, 587, amp * 0.8, 0.9);
    },
    enter: [[[0.02, 52, 0.42, 0.9, 2], [0.56, 55, 0.62, 1.2, 4]], [[0.44, 1], [0.5, 0.8], [1.16, 1.1]]],
    grunt: [[[0, 56, 0.3, 1.2, 3]], [[0, 52, 0.12, 1], [0.15, 58, 0.24, 1.2, -2]], [[0, 54, 0.1, 1.1], [0.13, 51, 0.24, 1.2, 2]]],
    hurt: [[[0, 63, 0.28, 1.2, -6]], [[0, 60, 0.09, 1.1], [0.11, 65, 0.2, 1.2, -4]], [[0, 66, 0.32, 1.1, -10]], [[0, 58, 0.3, 1.2, 5]], [[0, 67, 0.1, 1.1, -3], [0.12, 59, 0.2, 1.2, -5]]],
    angry: [[[0.06, 52, 0.2, 0.8, 3], [0.42, 53, 0.2, 0.8, 3], [0.98, 56, 0.4, 1.1, 5]], [[0, 1.5], [0.2, 0.9], [0.36, 1.5], [0.56, 0.9], [0.72, 1.5], [0.78, 0.9], [0.84, 1.5], [0.9, 0.9], [0.96, 1.8]]],
    laugh: [[[0, 58, 0.17, 1.1, -2], [0.2, 57, 0.17, 1.1, -2], [0.4, 56, 0.17, 1.1, -2], [0.72, 52, 0.5, 1.1, -5]], [[0.64, 0.5], [0.9, 0.7]]],
    yields: [0, 0.2, 0.4, 0.6],
    fall: (b) => {
      // The iron door drops off its hinge, rocks, and the coals pour after it.
      iron(b, 0, 392, 1, 2.2); weight(b, 0, 0.9, 200);
      for (const [t, a] of [[0.34, 0.8], [0.55, 0.6], [0.69, 0.45], [0.78, 0.32], [0.84, 0.22]] as const) iron(b, t, 440, a, 1.1);
      noise(b, 0.05, 0.9, { type: 'bp', f: 1300, to: 420, q: 0.8, a: 0.05, tau: 0.5, dur: 1.6 });
      for (let i = 0; i < 60; i++) {
        const t = 0.5 + b.rand() ** 0.8 * 1.05;
        noise(b, t, 0.3 + b.rand() * 0.4, { type: 'bp', f: 700 + b.rand() * 1900, q: 6, a: 0.0005, tau: 0.006 + b.rand() * 0.008 });
      }
      noise(b, 0.8, 0.3, { type: 'bp', f: 2600, q: 0.8, a: 0.2, tau: 0.25, dur: 1, am: [33, 0.6] });
    },
  },
  { // 7 Crowned Vault: clockwork, and court brass with a hand in the bell
    say: (b, t, m, dur, amp, bend) => {
      sing(b, t, m, dur, amp, { from: [620, 1500], to: [1150, 2100], bend, a: 0.018, r: 0.03, slope: 0.3, wide: 0.1 });
      noise(b, t, amp * 0.2, { type: 'bp', f: 1500, q: 3, a: 0.004, tau: 0.02 });
    },
    hit: (b, t, amp, i) => tock(b, t, amp, i % 2 === 0),
    enter: [[[0.5, 60, 0.1, 0.9], [0.62, 60, 0.1, 0.9], [0.75, 67, 0.2, 1], [1.0, 72, 0.56, 1.1]], [[0, 1], [0.125, 0.8], [0.25, 1], [0.375, 0.8], [0.5, 0.6], [0.62, 0.6]]],
    grunt: [[[0, 65, 0.08, 1], [0.1, 60, 0.22, 1]], [[0, 60, 0.08, 1], [0.1, 64, 0.08, 1], [0.2, 67, 0.16, 1]], [[0, 62, 0.26, 1, 2]]],
    hurt: [[[0, 72, 0.1, 1, 1], [0.12, 66, 0.2, 1, -3]], [[0, 71, 0.3, 1, -8]], [[0, 73, 0.07, 1], [0.09, 72, 0.07, 1], [0.18, 65, 0.15, 1, -4]], [[0, 68, 0.14, 1, 4], [0.16, 74, 0.16, 1, -6]], [[0, 67, 0.08, 1], [0.1, 63, 0.22, 1, -5]]],
    angry: [[[0, 60, 0.12, 1], [0.15, 61, 0.12, 1], [0.3, 63, 0.12, 1], [0.45, 66, 0.12, 1], [0.6, 69, 0.66, 1.2, 1]], [[0, 0.8], [0.07, 0.8], [0.14, 0.8], [0.21, 0.8], [0.28, 0.8], [0.35, 0.8], [0.42, 0.8], [0.49, 0.8]]],
    laugh: [[[0, 67, 0.08, 1], [0.12, 69, 0.08, 1], [0.24, 67, 0.08, 1], [0.36, 65, 0.08, 1], [0.6, 64, 0.08, 1], [0.72, 60, 0.42, 1, -1]], [[0.48, 1], [0.54, 0.8], [1.2, 0.8]]],
    yields: [0, 0.12, 0.24, 0.5],
    fall: (b) => {
      [0, 0.12, 0.24, 0.36].forEach((t, i) => { iron(b, t, 880 - i * 90, 0.7, 0.35); tock(b, t + 0.03, 0.8, i % 2 === 0); });
      for (let i = 0; i < 52; i++) coin(b, 0.42 + b.rand() ** 0.85 * 1.05, 0.12 + b.rand() * 0.16);
      noise(b, 0.45, 0.4, { type: 'bp', f: 620, to: 380, q: 2, a: 0.35, tau: 0.3, dur: 0.95, am: [23, 0.6] });
      weight(b, 1.36, 1.2, 180); iron(b, 1.36, 349, 0.9, 1.4);
    },
  },
  { // 8 Fallen Star: glass coming down, a slow choir, and a puppy's yelp
    say: (b, t, m, dur, amp, bend) => {
      if (dur < 0.24) { // it is young: anything short is a yelp
        sing(b, t, m + 8, dur, amp, { from: [650, 1500], to: [900, 1750], bend: bend + 5, a: 0.01, r: 0.05, slope: 1.3, breath: 0.08 });
        return;
      }
      for (const [d, k] of [[0, 1], [7, 0.7], [12.08, 0.6], [0.1, 0.8]] as const) {
        sing(b, t, m + d, dur, amp * 0.5 * k, { from: [560, 1050], to: [780, 1250], bend, a: dur * 0.35, r: dur * 0.35, vib: [3.1 + d * 0.1, 0.008], slope: 1.3 });
      }
    },
    hit: (b, t, amp, i) => glass(b, t, 98 - (i % 7) * 3, amp * 0.5, 0.12),
    enter: [[[0.5, 60, 0.95, 1.1, 0], [1.24, 67, 0.12, 1.1], [1.4, 72, 0.14, 1.2]], [[0, 1], [0.07, 1], [0.14, 0.9], [0.21, 0.9], [0.28, 0.9], [0.35, 0.8], [0.42, 0.8]]],
    grunt: [[[0, 62, 0.16, 1.1]], [[0, 60, 0.1, 1], [0.13, 65, 0.14, 1.1]], [[0, 65, 0.1, 1], [0.12, 58, 0.2, 1.1, 2]]],
    hurt: [[[0, 72, 0.16, 1.1, -9], [0.18, 67, 0.12, 0.8, -7]], [[0, 74, 0.2, 1.1, -14]], [[0, 70, 0.1, 1.1], [0.12, 65, 0.18, 1, -11]], [[0, 77, 0.12, 1.1, -7], [0.14, 72, 0.18, 1, -12]], [[0, 65, 0.26, 1.1, 8]]],
    angry: [[[0, 56, 0.6, 1.2, 2], [0.62, 68, 0.12, 1.1], [0.77, 70, 0.12, 1.1], [0.92, 74, 0.2, 1.3]], [[0, 1], [0.05, 1], [0.1, 0.9], [0.15, 0.9], [0.62, 0.8], [0.77, 0.8], [0.92, 1]]],
    laugh: [[[0, 67, 0.1, 1.1], [0.14, 71, 0.1, 1.1], [0.28, 67, 0.1, 1.1], [0.42, 71, 0.1, 1.1], [0.62, 74, 0.2, 1.2]], [[0.7, 0.8], [0.77, 0.8], [0.84, 0.7], [0.91, 0.7], [0.98, 0.6]]],
    yields: [0, 0.12, 0.56, 0.68],
    fall: (b) => {
      for (let i = 0; i < 15; i++) glass(b, i * 0.055, 100 - i * 2, 0.35, 0.09);
      noise(b, 0.5, 0.6, { type: 'bp', f: 700, to: 3400, q: 2.2, a: 0.75, tau: 0.12, dur: 1.2 });
      tone(b, 0.5, 440, 0.4, { to: 1900, glide: 1.0, a: 0.6, tau: 0.15, dur: 1.15 });
      for (let i = 0; i < 24; i++) glass(b, 0.8 + 0.75 * (i / 24), 90 + b.rand() * 14, 0.1, 0.06);
    },
  },
];

function phrase(b: Buf, v: TitanVoice, notes: Phrase, hits: Hits = [], at = 0): void {
  for (const [t, m, d, a, bend] of notes) v.say(b, at + t, m, d, a, bend ?? 0);
  hits.forEach(([t, a], i) => v.hit(b, at + t, a * 0.8, i));
}

/** C F G A in the Titan's own voice: it gives itself up. */
const MOTIF = [60, 65, 67, 69] as const;

export const GRUNTS = 3;
export const HURTS = 5;
const eight = (lufs: number): Pick<CueDef, 'lufs' | 'steps' | 'bus'> => ({ lufs, steps: 8, bus: 'voice' });

const TITAN_CUES = {
  /** It wakes: who it is, in a second and a half. */
  titanIntro: {
    ...eight(-13), dur: 1.95, prio: 5, duck: 1.6, duckTo: 0.18, lp: 9000,
    render: (b, v) => {
      const who = TITANS[v]!;
      weight(b, 0, 0.6, 178);
      phrase(b, who, ...who.enter);
      hall(b, 0.16, 0.8);
    },
  },
  /** It loses its temper. */
  titanPhase: {
    ...eight(-12.5), dur: 1.6, prio: 5, duck: 1.2, duckTo: 0.25, lp: 9000,
    render: (b, v) => {
      const who = TITANS[v]!;
      weight(b, 0, 0.7, 185);
      phrase(b, who, ...who.angry);
      hall(b, 0.16, 0.8);
    },
  },
  /** It stands, and is amused. Not unkindly. */
  titanHeld: {
    ...eight(-17), dur: 1.5, prio: 5, duck: 1.2, duckTo: 0.35, lp: 8000,
    render: (b, v) => {
      phrase(b, TITANS[v]!, ...TITANS[v]!.laugh);
      hall(b, 0.12, 0.6);
    },
  },
  /** The breath before its blow. Three takes for each Titan. */
  titanGrunt: {
    dur: 0.46, lufs: -22, prio: 3, bus: 'voice', steps: 8 * GRUNTS, lp: 8000,
    render: (b, v) => {
      const who = TITANS[(v / GRUNTS) | 0]!;
      phrase(b, who, who.grunt[v % GRUNTS]!);
      hall(b, 0.1, 0.4);
    },
  },
  /** That one told. Five takes for each Titan. */
  titanHurt: {
    dur: 0.4, lufs: -20, prio: 3, bus: 'voice', steps: 8 * HURTS, lp: 8000,
    render: (b, v) => {
      const who = TITANS[(v / HURTS) | 0]!;
      who.hit(b, 0, 0.5, v % HURTS);
      phrase(b, who, who.hurt[v % HURTS]!);
      hall(b, 0.1, 0.4);
    },
  },
  /** What it is made of comes down. */
  titanBreak: {
    dur: 2.1, lufs: -15, prio: 5, bus: 'blow', steps: 8, duck: 1.6, duckTo: 0.08, lp: 10000,
    render: (b, v) => {
      weight(b, 0, 0.9, 190);
      TITANS[v]!.fall(b);
      hall(b, 0.2, 1);
    },
  },
  /** And its own voice sings the motif, and lets go: Victory. */
  titanYield: {
    dur: 2.6, lufs: -13, prio: 5, bus: 'voice', steps: 8, duck: 2.2, duckTo: 0.06, lp: 10000,
    render: (b, v) => {
      const who = TITANS[v]!;
      MOTIF.forEach((m, i) => {
        const at = who.yields[i]!;
        const last = i === 3;
        who.say(b, at, m, last ? 1.05 : who.yields[i + 1]! - at - 0.015, last ? 0.85 : 0.68, 0);
        // One of its own kind of piece for every note, and the workshop's chord under the last.
        who.hit(b, at, 0.5, i);
        if (last) for (const c of [65, 72, 77]) partials(b, at, hz(c), 0.2, [[1, 1, 0.5], [2, 0.4, 0.3], [3, 0.16, 0.2]], 0.01);
      });
      hall(b, 0.2, 1.3);
    },
  },
} satisfies Record<string, CueDef>;

// ---------- A duel by ear ----------

/** Parry, Dodge, Hold, Strike: the first beat, and the second a fourth above it. */
export const VERBS = ['parry', 'dodge', 'hold', 'strike'] as const;

/** A sword's edge on a sword's edge. */
function steel(b: Buf, t: number, f: number, amp: number, tau: number): void {
  partials(b, t, f, amp, [
    [1, 0.5, tau], [1.007, 0.35, tau * 1.1], [2.76, 1, tau * 0.8], [2.79, 0.5, tau * 0.8], [4.1, 0.6, tau * 0.6], [5.4, 0.55, tau * 0.45], [8.93, 0.16, tau * 0.25],
  ], 0.0008);
  noise(b, t, amp * 0.7, { type: 'bp', f: 3400, q: 0.9, a: 0.0003, tau: 0.004 });
  noise(b, t, amp * 0.4, { type: 'bp', f: f * 1.6, q: 2, a: 0.0006, tau: 0.02 });
}

const DUEL_CUES = {
  duelWindup: {
    dur: 0.24, lufs: -23, prio: 4, bus: 'voice', steps: 8, lp: 9000,
    render: (b, v) => {
      const up = v % 2;
      const f = hz(up ? 72 : 67);
      switch (VERBS[v >> 1]) {
        case 'parry':
          steel(b, 0, f, 0.8, 0.045);
          tone(b, 0, f, 0.3, { a: 0.002, tau: 0.05, shape: 'tri' });
          break;
        case 'dodge':
          noise(b, 0, 1.2, { type: 'bp', f: f * 1.1, to: f * 2.4, q: 2.2, a: 0.07, tau: 0.035, dur: 0.22 });
          tone(b, 0, f * 0.94, 0.42, { to: f * 1.02, glide: 0.06, a: 0.012, tau: 0.05, shape: 'tri' });
          break;
        case 'hold':
          for (const [k, a] of [[1, 0.6], [2, 0.4], [3, 0.2]] as const) tone(b, 0, f * k, a, { a: up ? 0.14 : 0.1, tau: 0.06, dur: 0.235, vib: [7, 0.006] });
          break;
        default:
          glass(b, 0, up ? 84 : 79, 0.7, 0.05);
          tone(b, 0, f, 0.35, { a: 0.001, tau: 0.03 });
      }
    },
  },
  /** Turned aside. */
  duelParry: {
    dur: 0.75, lufs: -18, prio: 4, bus: 'blow', variants: 3, jitter: 0.004, lp: 11000,
    render: (b, v) => {
      weight(b, 0, 0.6, 205 + v * 9);
      steel(b, 0, hz(67), 0.8, 0.14 + v * 0.02);
      steel(b, 0.018 + v * 0.006, hz(67) * 1.5, 0.3, 0.06);
      noise(b, 0.02, 0.2, { type: 'bp', f: 2600 + v * 500, to: 4200, q: 3, a: 0.02, tau: 0.05 });
    },
  },
  /** The same blade a fifth higher, and a bell that agrees. */
  duelPerfect: {
    dur: 1.1, lufs: -15.5, prio: 4, bus: 'blow', variants: 3, jitter: 0.004, lp: 12000,
    render: (b, v) => {
      weight(b, 0, 0.8, 215 + v * 9);
      steel(b, 0, hz(74), 0.75, 0.18 + v * 0.02);
      steel(b, 0.012 + v * 0.005, hz(81), 0.3, 0.09);
      partials(b, 0.004, hz(74), 0.5, [[0.5, 0.5, 0.35], [1, 1, 0.32], [1.19, 0.4, 0.22], [2, 0.5, 0.18], [3.01, 0.25, 0.1]], 0.002);
      glass(b, 0.05, 86 + [0, 3, 5][v]!, 0.24, 0.14);
    },
  },
  /** It goes past: a rush of air with a gap where you were. */
  duelDodge: {
    dur: 0.42, lufs: -21, prio: 4, bus: 'blow', variants: 3, lp: 8000,
    render: (b, v) => {
      noise(b, 0, 1.1, { type: 'bp', f: 700 + v * 90, to: 2300, q: 1.7, a: 0.09, tau: 0.03, dur: 0.24 });
      noise(b, 0.12, 0.9, { type: 'bp', f: 1700, to: 520, q: 1.7, a: 0.03, tau: 0.06, dur: 0.28 });
      tone(b, 0, 392, 0.24, { to: 588, glide: 0.12, a: 0.05, tau: 0.05, dur: 0.24, shape: 'tri' });
    },
  },
  /** It swells for as long as it is to be held, and the game cuts it when to let go. */
  duelHold: {
    dur: 2.4, lufs: -19.5, prio: 4, bus: 'voice', lp: 7000,
    render: (b) => {
      const f = hz(72);
      // The very end is never heard: the level must keep rising until the cut.
      for (const [k, a, late] of [[0.5, 0.35, 0.7], [1, 0.55, 1.2], [1.5, 0.35, 1.7], [2, 0.32, 1.9], [3, 0.2, 2]] as const) {
        tone(b, 0, f * k, a, { to: f * k * 1.03, glide: 2.2, a: late, tau: 3, dur: 2.4, vib: [6, 0.004], am: [8, 0.25] });
      }
      noise(b, 0, 0.35, { type: 'bp', f: 500, to: 2400, q: 1.6, a: 1.7, tau: 2, dur: 2.4, am: [8, 0.4] });
    },
  },
  /** The hammer gets home: stone, and a crystal that answers. */
  duelStrike: {
    dur: 0.7, lufs: -17, prio: 4, bus: 'blow', variants: 4, jitter: 0.01, lp: 11000,
    render: (b, v) => {
      const k = [1, 0.94, 1.07, 0.98][v]!;
      weight(b, 0, 1, 195 * k);
      clack(b, 0, 560 * k, 1.2, 0.03);
      for (let i = 0; i < 12; i++) clack(b, 0.02 + b.rand() * b.rand() * 0.25, (1100 + b.rand() * 1900) * k, 0.22, 0.004);
      glass(b, 0.006, 79 + [0, 2, 5, -3][v]!, 0.4, 0.13);
    },
  },
  /** Your flame, blown out: a puff, a flutter, a small note down. */
  duelHurt: {
    dur: 0.7, lufs: -18.5, prio: 4, bus: 'voice', lp: 7000,
    render: (b) => {
      weight(b, 0, 0.45, 180);
      noise(b, 0, 1.3, { type: 'bp', f: 1300, to: 380, q: 1, a: 0.02, tau: 0.09, dur: 0.5 });
      noise(b, 0.1, 0.8, { type: 'bp', f: 900, to: 500, q: 2.4, a: 0.02, tau: 0.09, dur: 0.45, am: [27, 0.9] });
      tone(b, 0.05, hz(63), 0.4, { to: hz(58), glide: 0.3, a: 0.02, tau: 0.13, shape: 'tri' });
      tone(b, 0.05, hz(75), 0.18, { to: hz(70), glide: 0.3, a: 0.02, tau: 0.1, shape: 'tri' });
    },
  },
  /** A plate of it cracks: hard, dry, and pieces. */
  duelArmour: {
    dur: 0.7, lufs: -19, prio: 4, bus: 'blow', variants: 3, lp: 9000,
    render: (b, v) => {
      const k = [1, 0.9, 1.1][v]!;
      weight(b, 0, 0.6, 200 * k);
      // It holds, gives, and gives way: the gaps close, then a piece drops.
      [0, 0.09, 0.15, 0.19].forEach((t, i) => clack(b, t, (940 - i * 130) * k, 0.8 + i * 0.15, 0.022));
      clack(b, 0.36, 470 * k, 0.8, 0.035);
      for (let i = 0; i < 26; i++) clack(b, 0.19 + b.rand() * b.rand() * 0.4, (700 + b.rand() * 1900) * k, 0.1 + b.rand() * 0.25, 0.007);
    },
  },
  /** After 200 ms of nothing (sound.ts makes them): the blow that ends it. */
  duelFinish: {
    dur: 2.4, lufs: -11.3, prio: 5, bus: 'blow', grand: true, duck: 1.6, duckTo: 0.05, lp: 11000,
    render: (b) => {
      const at = 0.004;
      weight(b, at, 1.3, 176); weight(b, at, 0.9, 262);
      tone(b, at, 120, 0.7, { to: 58, glide: 0.12, a: 0.003, tau: 0.14 });
      clack(b, at, 430, 1.8, 0.07); clack(b, at + 0.012, 690, 1.3, 0.05);
      steel(b, at, hz(60), 0.6, 0.2);
      partials(b, at, hz(67), 0.36, [[1, 1, 0.3], [1.5, 0.6, 0.25], [2, 0.7, 0.2], [2.67, 0.4, 0.15], [4, 0.24, 0.1]], 0.002);
      noise(b, at, 2.2, { type: 'bp', f: 1700, to: 420, q: 0.6, a: 0.001, tau: 0.2 });
      for (let i = 0; i < 46; i++) clack(b, 0.05 + b.rand() ** 1.6 * 1.3, 600 + b.rand() * 2400, 0.12 + b.rand() * 0.3, 0.009);
      [72, 77, 79, 84].forEach((m, i) => glass(b, 0.45 + i * 0.09, m + 12, 0.2, 0.3));
      // And the whole of it goes down on its knees.
      weight(b, 0.62, 1, 172); clack(b, 0.62, 380, 1.2, 0.06);
      noise(b, 0.6, 0.9, { type: 'bp', f: 700, to: 330, q: 0.8, a: 0.03, tau: 0.2 });
      hall(b, 0.2, 1.4);
    },
  },
} satisfies Record<string, CueDef>;

// ---------- The buddies ----------

type Call = (b: Buf) => void;

/** One call each, in the order of the roster: two or three notes that answer C F G A. */
const CALLS: Record<string, Call> = {
  pip: (b) => { // a clock key wound twice, and a squeak
    for (let i = 0; i < 5; i++) tock(b, i * 0.026, 0.7, i % 2 === 0);
    sing(b, 0.17, 84, 0.09, 0.8, { from: [1100, 2200], bend: 5, a: 0.006, r: 0.03, slope: 2 });
    sing(b, 0.29, 89, 0.12, 0.9, { from: [1300, 2400], bend: 3, a: 0.006, r: 0.05, slope: 2 });
  },
  sprocket: (b) => { // a bicycle bell: the clapper runs back and forth
    for (const [t, m] of [[0, 81], [0.22, 84]] as const) for (let i = 0; i < 5; i++) {
      partials(b, t + i * 0.034, hz(m), 0.6 - i * 0.05, [[1, 1, 0.09], [1.01, 0.6, 0.1], [2.41, 0.5, 0.05], [4.2, 0.2, 0.025]], 0.0006);
    }
  },
  mossy: (b) => { // a wet hum with its mouth shut
    sing(b, 0, 60, 0.2, 1, { from: [330, 760], to: [420, 900], a: 0.04, r: 0.06, slope: 1.8, vib: [7, 0.01] });
    sing(b, 0.2, 65, 0.28, 1, { from: [420, 900], to: [340, 760], a: 0.03, r: 0.12, slope: 1.8, vib: [6, 0.014] });
    bubble(b, 0.03, 520, 0.4); bubble(b, 0.21, 700, 0.35); bubble(b, 0.4, 620, 0.25);
  },
  button: (b) => { // two tiny whistles
    for (const [t, m, d] of [[0, 91, 0.1], [0.15, 96, 0.19]] as const) {
      tone(b, t, hz(m) * 0.9, 0.8, { to: hz(m), glide: 0.04, a: 0.012, tau: 0.14, dur: d, vib: [9, 0.008] });
      noise(b, t, 0.4, { type: 'bp', f: hz(m), q: 8, a: 0.01, tau: 0.05, dur: d });
    }
  },
  flint: (b) => { // a grumble, and sparks
    sing(b, 0, 50, 0.24, 1.1, { from: [480, 1100], to: [380, 850], bend: -3, rough: 1, a: 0.02, r: 0.05 });
    for (const [t, a] of [[0.25, 1], [0.35, 1.1]] as const) {
      noise(b, t, a, { type: 'bp', f: 2300, to: 3600, q: 1.4, a: 0.012, tau: 0.018, dur: 0.08 });
      for (let i = 0; i < 6; i++) noise(b, t + 0.02 + b.rand() * 0.07, 0.5, { type: 'bp', f: 3000 + b.rand() * 1500, q: 6, a: 0.0003, tau: 0.003 });
    }
  },
  golem: (b) => { // a tuba made of a pot
    for (const [t, m, d] of [[0, 48, 0.16], [0.2, 53, 0.28]] as const) {
      sing(b, t, m, d, 1.1, { from: [330, 760], to: [470, 980], a: 0.02, r: 0.06, slope: 0.7 });
      partials(b, t, hz(m) * 4.7, 0.3, [[1, 1, 0.05], [1.6, 0.6, 0.035], [2.5, 0.4, 0.02]], 0.001);
    }
  },
  lamplighter: (b) => { // the gas, the flame, a chime
    noise(b, 0, 0.55, { type: 'bp', f: 2500, to: 1500, q: 1, a: 0.1, tau: 0.09, dur: 0.3 });
    noise(b, 0.17, 0.8, { type: 'bp', f: 500, to: 900, q: 1.6, a: 0.012, tau: 0.03 });
    partials(b, 0.22, hz(77), 0.75, [[1, 1, 0.13], [2.76, 0.3, 0.05], [5.4, 0.1, 0.02]], 0.001);
    partials(b, 0.31, hz(81), 0.6, [[1, 1, 0.14], [2.76, 0.3, 0.05], [5.4, 0.1, 0.02]], 0.001);
  },
  barnaby: (b) => { // knock knock
    log(b, 0, 349, 1, 0.035); log(b, 0.14, 349, 0.9, 0.035); log(b, 0.33, 466, 1, 0.045);
  },
  quill: (b) => { // a rattle, and silver that was not hers
    for (let i = 0; i < 9; i++) noise(b, i * 0.021, 0.8 + (i % 2) * 0.3, { type: 'bp', f: 1350 + (i % 2) * 300, q: 4, a: 0.001, tau: 0.007 });
    for (const [t, f] of [[0.23, 1760], [0.27, 2349], [0.34, 2093]] as const) partials(b, t, f, 0.45, [[1, 1, 0.06], [1.47, 0.6, 0.05], [2.09, 0.35, 0.03]], 0.0006);
  },
  sprite: (b) => { [79, 84, 86, 91, 96].forEach((m, i) => glass(b, i * 0.05, m, 0.5, i === 4 ? 0.11 : 0.05)); },
  automaton: (b) => { // a music box, a tooth at a time
    [[0, 72], [0.13, 77], [0.26, 84]].forEach(([t, m]) => {
      partials(b, t!, hz(m!), 0.8, [[1, 1, 0.13], [3.0, 0.2, 0.05], [6.2, 0.16, 0.02]], 0.0008);
      tock(b, t! + 0.004, 0.22, false);
    });
  },
  gearwing: (b) => { // two hoots on the spring of a clock
    for (const [t, m, d] of [[0.05, 69, 0.13], [0.24, 65, 0.24]] as const) {
      tone(b, t, hz(m), 0.9, { a: 0.03, tau: 0.2, dur: d, vib: [11, 0.012] });
      tone(b, t, hz(m) * 2, 0.3, { a: 0.03, tau: 0.1, dur: d });
      noise(b, t, 0.5, { type: 'bp', f: hz(m) * 1.02, q: 6, a: 0.03, tau: 0.08, dur: d });
    }
    tock(b, 0, 0.8, true); tock(b, 0.03, 0.6, false);
    tone(b, 0.2, 1500, 0.14, { to: 900, glide: 0.2, tau: 0.09, am: [36, 0.9] });
  },
  frostkit: (b) => { // a trill of ice
    for (let i = 0; i < 9; i++) glass(b, i * 0.036, i % 2 ? 93 : 89, 0.45 + i * 0.03, 0.03);
    sing(b, 0.3, 77, 0.16, 0.6, { from: [900, 2000], bend: 5, a: 0.02, r: 0.07, slope: 1.6 });
  },
  emberpup: (b) => { // a bark in a stove
    for (const [t, m] of [[0, 57], [0.21, 62]] as const) {
      sing(b, t, m, 0.12, 1.2, { from: [560, 1150], to: [820, 1500], bend: -5, rough: 0.35, a: 0.006, r: 0.05, breath: 0.25 });
      partials(b, t + 0.01, 610, 0.3, [[1, 1, 0.07], [1.52, 0.6, 0.05], [2.4, 0.3, 0.03]], 0.004);
    }
    for (let i = 0; i < 6; i++) noise(b, 0.3 + b.rand() * 0.14, 0.4, { type: 'bp', f: 1700 + b.rand() * 1500, q: 5, a: 0.0004, tau: 0.004 });
  },
  delver: (b) => { // click goes the lamp; then he hums on his way
    tock(b, 0, 1.2, true); noise(b, 0, 0.9, { type: 'bp', f: 900, q: 1.5, a: 0.0005, tau: 0.008 });
    for (const [t, m, d] of [[0.1, 53, 0.11], [0.22, 57, 0.1], [0.33, 60, 0.18]] as const) sing(b, t, m, d, 1, { from: [450, 1000], a: 0.02, r: 0.05, slope: 1.5, vib: [6, 0.01] });
  },
  prismfox: (b) => { bowl(b, 0, 81, 0.5, 0.8, -4); bowl(b, 0.06, 88, 0.44, 0.4, -4); noise(b, 0, 0.18, { type: 'bp', f: 2400, to: 1400, q: 2, a: 0.15, tau: 0.12, dur: 0.45 }); },
  atlas: (b) => { // a horn blown a long way inside a mountain
    for (const [d, g] of [[0, 1], [0.13, 0.3]] as const) {
      sing(b, d, 53, 0.17, g, { from: [420, 800], to: [560, 950], a: 0.04, r: 0.06, slope: 1.3 });
      sing(b, 0.16 + d, 60, 0.3, g, { from: [480, 850], to: [620, 1050], a: 0.05, r: 0.14, slope: 1.2 });
    }
  },
};
export const CALLERS = Object.keys(CALLS);

/** What a buddy works with. */
export const TOOLS = ['metal', 'needle', 'stone', 'glass', 'paw'] as const;
export const TOOL_TAKES = 3;
export type Tool = (typeof TOOLS)[number];
export const TOOL_OF: Record<string, Tool> = {
  pip: 'metal', sprocket: 'metal', mossy: 'stone', button: 'needle', flint: 'stone', golem: 'metal', lamplighter: 'metal', barnaby: 'metal',
  quill: 'needle', sprite: 'glass', automaton: 'needle', gearwing: 'metal', frostkit: 'glass', emberpup: 'paw', delver: 'metal', prismfox: 'glass', atlas: 'stone',
};

const BUDDY_CUES = {
  buddyCall: {
    dur: 0.62, lufs: -24, prio: 3, bus: 'voice', steps: 17, lp: 8500,
    render: (b, v) => {
      CALLS[CALLERS[v]!]!(b);
      hall(b, 0.05, 0.25);
    },
  },
  /** A buddy's tool on the rock, by what it is made of: a pin-prick, and the chip it knocks loose. */
  buddyPick: {
    dur: 0.13, lufs: -33, prio: 1, bus: 'voice', steps: TOOLS.length * TOOL_TAKES, lp: 7000,
    render: (b, v) => {
      const k = [1, 1.12, 0.91][v % TOOL_TAKES]!;
      switch (TOOLS[(v / TOOL_TAKES) | 0]) {
        case 'metal': partials(b, 0, 1568 * k, 0.7, [[1, 1, 0.014], [1.51, 0.6, 0.011], [2.32, 0.4, 0.008]], 0.0005); clack(b, 0, 900 * k, 0.5, 0.006); break;
        case 'needle': partials(b, 0, 2480 * k, 0.7, [[1, 1, 0.012], [1.8, 0.3, 0.006]], 0.0004); noise(b, 0, 0.4, { type: 'bp', f: 1500 * k, q: 3, a: 0.0004, tau: 0.004 }); break;
        case 'stone': clack(b, 0, 640 * k, 1, 0.011); break;
        case 'glass': partials(b, 0, 2093 * k, 0.6, [[1, 1, 0.017], [2.32, 0.4, 0.009]], 0.0005); clack(b, 0, 1200 * k, 0.25, 0.004); break;
        default: noise(b, 0, 1, { type: 'bp', f: 520 * k, q: 1.2, a: 0.004, tau: 0.012 }); noise(b, 0.022, 0.7, { type: 'bp', f: 1500 * k, q: 1.6, a: 0.003, tau: 0.008 });
      }
      clack(b, 0.045 + (v % TOOL_TAKES) * 0.006, 2100 * k, 0.16, 0.003);
    },
  },
  /** An egg is set down: straw, a heavy shell, one rock to and fro. */
  eggLand: {
    dur: 0.75, lufs: -22, prio: 4, bus: 'reward', lp: 7000,
    render: (b) => {
      for (let i = 0; i < 14; i++) noise(b, b.rand() * 0.22, 0.35, { type: 'bp', f: 1500 + b.rand() * 2200, q: 2.5, a: 0.002, tau: 0.008 });
      weight(b, 0.02, 0.8, 200);
      partials(b, 0.02, 523, 0.5, [[1, 1, 0.06], [2.3, 0.5, 0.04], [3.7, 0.2, 0.02]], 0.001);
      log(b, 0.25, 392, 0.4, 0.04); log(b, 0.39, 440, 0.22, 0.035);
      glass(b, 0.06, 84, 0.18, 0.18);
    },
  },
  /** The shell gives a little, and more each time; light gets out. */
  eggCrack: {
    dur: 0.95, lufs: [-23, -21.5, -20], prio: 4, bus: 'reward', steps: 3, lp: 9000,
    render: (b, v) => {
      for (let i = 0; i < 2 + v; i++) clack(b, 0.12 + i * (0.06 - v * 0.008), 760 - i * 70, 1.3 - i * 0.12, 0.02);
      // It creaks before it gives.
      for (let i = 0; i < 6; i++) partials(b, i * 0.019, 520 + i * 45 + v * 40, 0.4, [[1, 1, 0.01], [2.3, 0.6, 0.007]], 0.001);
      for (let i = 0; i < 6 + v * 6; i++) clack(b, 0.15 + b.rand() * 0.18, 1500 + b.rand() * 1500, 0.18, 0.004);
      [72, 77, 79].slice(0, v + 1).forEach((m, i) => glass(b, 0.24 + i * 0.09, m + 12, 0.32, 0.2));
    },
  },
  /** The shell flies apart, by rarity: the rarer, the longer the light has to climb. The call comes after it, from sound.ts. */
  buddyHatch: {
    dur: 2.6, lufs: [-19, -18, -17, -15.5, -14], prio: 5, bus: 'reward', steps: 5, duck: 1.8, duckTo: 0.35, lp: 11000,
    render: (b, v) => {
      [0, 0.05, 0.085].forEach((t, i) => clack(b, t, 860 - i * 130, 1.2 - i * 0.2, 0.026));
      weight(b, 0, 0.7, 200);
      for (let i = 0; i < 18 + v * 6; i++) clack(b, 0.05 + b.rand() ** 1.5 * 0.7, 900 + b.rand() * 2000, 0.12 + b.rand() * 0.22, 0.006);
      const climb = [72, 77, 79, 81, 84, 89, 91, 93].slice(0, 4 + v);
      climb.forEach((m, i) => {
        glass(b, 0.12 + i * 0.075, m, 0.42, i === climb.length - 1 ? 0.4 : 0.16);
        if (v > 1) partials(b, 0.12 + i * 0.075, hz(m - 12), 0.3, [[1, 1, 0.2], [2, 0.4, 0.12], [3, 0.2, 0.07]], 0.002);
      });
      if (v > 2) for (const m of [60, 65, 69]) sing(b, 0.5, m, 1.5, 0.22, { from: [500, 900], to: [760, 1150], a: 0.4, r: 0.6, slope: 0.9, vib: [5, 0.006] });
      if (v > 3) for (const m of [72, 77]) sing(b, 0.6, m, 1.6, 0.2, { from: [560, 950], to: [800, 1200], a: 0.4, r: 0.7, slope: 1.2, vib: [5.4, 0.008] });
    },
  },
  /** Come along: a latch on the belt, two notes up. */
  buddyEquip: {
    dur: 0.6, lufs: -23, prio: 4, bus: 'reward', lp: 8000,
    render: (b) => {
      log(b, 0, 420, 0.7, 0.025); tock(b, 0.05, 0.8, true);
      partials(b, 0.09, hz(72), 0.6, [[1, 1, 0.1], [2.76, 0.3, 0.05]], 0.001);
      partials(b, 0.19, hz(77), 0.7, [[1, 1, 0.15], [2.76, 0.3, 0.06]], 0.001);
    },
  },
} satisfies Record<string, CueDef>;

export const VOICE_CUES = { ...TITAN_CUES, ...DUEL_CUES, ...BUDDY_CUES };

