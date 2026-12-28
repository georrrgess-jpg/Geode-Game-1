/**
 * Tiny offline DSP toolkit. Every cue is rendered once into a mono Float32Array,
 * so a playing sound costs a single buffer source.
 */

/**
 * Samples a second. The browser mixes at 32 kHz, which carries everything a cue has and keeps the
 * buffers small; sfx/bake.mjs has the time to mix at 48.
 */
export let RENDER_RATE = 32000;
export function setRenderRate(rate: number): void {
  RENDER_RATE = rate;
}
const TAU = Math.PI * 2;

// Sine lookup: several times faster than Math.sin in the render loops.
const TABLE = 4096;
const SINE = new Float32Array(TABLE + 1);
for (let i = 0; i <= TABLE; i++) SINE[i] = Math.sin((TAU * i) / TABLE);
const sin = (cycles: number): number => SINE[((cycles - Math.floor(cycles)) * TABLE) | 0]!;

export interface Buf {
  data: Float32Array;
  rand: () => number;
}

export function createBuf(seconds: number, seed: number): Buf {
  let s = seed >>> 0 || 1;
  const rand = (): number => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
  return { data: new Float32Array(Math.ceil(seconds * RENDER_RATE)), rand };
}

export interface ToneOpts {
  /** Total length in seconds (defaults to attack + 6 decay constants). */
  dur?: number;
  /** Linear attack in seconds. */
  a?: number;
  /** Exponential decay constant in seconds. */
  tau?: number;
  /** Exponential pitch glide target, reached after `glide` seconds. */
  to?: number;
  glide?: number;
  shape?: 'sine' | 'tri';
  /** Vibrato [rate Hz, depth as a fraction of pitch]. */
  vib?: [number, number];
  /** Tremolo [rate Hz, depth 0..1]. */
  am?: [number, number];
}

export function tone(b: Buf, t: number, f: number, amp: number, o: ToneOpts = {}): void {
  const a = o.a ?? 0.002;
  const tau = o.tau ?? 0.1;
  const dur = o.dur ?? a + tau * 6;
  const start = Math.floor(t * RENDER_RATE);
  const n = Math.min(b.data.length - start, Math.floor(dur * RENDER_RATE));
  const to = o.to ?? f;
  const glide = o.glide ?? dur;
  const glideSamples = Math.floor(glide * RENDER_RATE);
  // Pitch glide and decay are exponential, so both advance by a constant factor.
  const bend = to === f ? 1 : Math.pow(to / f, 1 / Math.max(1, glideSamples));
  const decay = Math.exp(-1 / (tau * RENDER_RATE));
  const attack = Math.floor(a * RENDER_RATE);
  const tail = Math.floor(0.012 * RENDER_RATE);
  const full = Math.floor(dur * RENDER_RATE);
  const tri = o.shape === 'tri';
  const data = b.data;
  if (bend === 1 && !o.vib && !o.am && !tri) {
    // Plain decaying partial (most of the work): a two-pole recurrence, no lookups.
    const w = (TAU * f) / RENDER_RATE;
    const k = 2 * decay * Math.cos(w);
    const r2 = decay * decay;
    const rise = Math.min(n, attack);
    for (let i = 0; i < rise; i++) data[start + i]! += Math.sin(w * i) * ((amp * i) / attack);
    let y1 = (amp * Math.sin(w * (rise - 1))) / decay;
    let y2 = (amp * Math.sin(w * (rise - 2))) / r2;
    const fadeFrom = full - tail;
    for (let i = rise; i < n; i++) {
      const y = k * y1 - r2 * y2;
      y2 = y1;
      y1 = y;
      data[start + i]! += i > fadeFrom ? (y * (full - i)) / tail : y;
    }
    return;
  }
  let freq = f;
  let level = amp;
  let phase = 0;
  for (let i = 0; i < n; i++) {
    let step = freq;
    if (o.vib) step *= 1 + o.vib[1] * sin((o.vib[0] * i) / RENDER_RATE);
    if (i < glideSamples) freq *= bend;
    phase += step / RENDER_RATE;
    if (phase >= 1) phase -= Math.floor(phase);
    let env: number;
    if (i < attack) env = (amp * i) / attack;
    else {
      env = level;
      level *= decay;
    }
    if (full - i < tail) env *= (full - i) / tail;
    if (o.am) env *= 1 - o.am[1] * (0.5 + 0.5 * sin((o.am[0] * i) / RENDER_RATE));
    data[start + i]! += (tri ? 1 - 4 * Math.abs(phase - 0.5) : SINE[(phase * TABLE) | 0]!) * env;
  }
}

export interface NoiseOpts {
  dur?: number;
  a?: number;
  tau?: number;
  type?: 'lp' | 'hp' | 'bp';
  f?: number;
  to?: number;
  q?: number;
  am?: [number, number];
}

/** Filtered white noise (RBJ biquad, coefficients refreshed while the cutoff sweeps). */
export function noise(b: Buf, t: number, amp: number, o: NoiseOpts = {}): void {
  const a = o.a ?? 0.001;
  const tau = o.tau ?? 0.05;
  const dur = o.dur ?? a + tau * 6;
  const type = o.type ?? 'bp';
  const f0 = o.f ?? 1200;
  const f1 = o.to ?? f0;
  const q = o.q ?? 0.9;
  const start = Math.floor(t * RENDER_RATE);
  const n = Math.min(b.data.length - start, Math.floor(dur * RENDER_RATE));
  let b0 = 0, b1 = 0, b2 = 0, a1 = 0, a2 = 0, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  const decay = Math.exp(-1 / (tau * RENDER_RATE));
  let level = 1;
  for (let i = 0; i < n; i++) {
    const s = i / RENDER_RATE;
    if (i % 32 === 0) {
      const f = Math.min(RENDER_RATE * 0.45, f0 * Math.pow(f1 / f0, s / dur));
      const w = (TAU * f) / RENDER_RATE;
      const cw = Math.cos(w);
      const alpha = Math.sin(w) / (2 * q);
      const a0 = 1 + alpha;
      if (type === 'bp') {
        b0 = alpha / a0; b1 = 0; b2 = -alpha / a0;
      } else if (type === 'lp') {
        b0 = (1 - cw) / 2 / a0; b1 = (1 - cw) / a0; b2 = b0;
      } else {
        b0 = (1 + cw) / 2 / a0; b1 = -(1 + cw) / a0; b2 = b0;
      }
      a1 = (-2 * cw) / a0;
      a2 = (1 - alpha) / a0;
    }
    const x = b.rand() * 2 - 1;
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    let env: number;
    if (s < a) env = s / a;
    else {
      env = level;
      level *= decay;
    }
    const left = dur - s;
    if (left < 0.008) env *= left / 0.008;
    if (o.am) env *= 1 - o.am[1] * (0.5 + 0.5 * sin(o.am[0] * s));
    b.data[start + i]! += y * env * amp;
  }
}

/**
 * A heavy knock pushed into tanh, a little off centre: the note itself, and the second and third
 * harmonic a small speaker can say when it cannot say the note.
 */
export function driven(b: Buf, t: number, f: number, amp: number, tau: number, push = 2.4, a = 0.0015): void {
  const start = Math.floor(t * RENDER_RATE);
  const n = Math.min(b.data.length - start, Math.floor((a + tau * 6) * RENDER_RATE));
  const lean = 0.35;
  const rest = Math.tanh(push * lean);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const s = i / RENDER_RATE;
    // It starts a third high and sags, like anything that gives under a blow.
    phase += (f * (1 + 0.35 * Math.exp(-s / 0.012))) / RENDER_RATE;
    const env = Math.min(1, s / a) * Math.exp(-s / tau) * Math.min(1, (n - i) / 200);
    b.data[start + i]! += (Math.tanh(push * env * (sin(phase) + lean)) - Math.tanh(push * env * lean)) * amp / (1 + rest);
  }
}

/** The first answers of a small stone room, each darker and later than the last. */
export function answers(b: Buf, amp: number): void {
  const d = b.data;
  const dry = d.slice();
  for (const [ms, level, soft] of [[9.3, 0.5, 0.5], [16.1, -0.38, 0.4], [24.7, 0.3, 0.3], [37.9, -0.22, 0.22], [52.3, 0.15, 0.16]] as const) {
    const late = Math.floor((ms / 1000) * RENDER_RATE);
    const k = Math.min(1, soft * (32000 / RENDER_RATE));
    let low = 0;
    for (let i = late; i < d.length; i++) {
      low += k * (dry[i - late]! - low);
      d[i]! += low * level * amp;
    }
  }
}

/** [frequency ratio, relative level, decay constant] */
export type Partial3 = [number, number, number];

export function partials(b: Buf, t: number, f: number, amp: number, list: Partial3[], a = 0.002): void {
  for (const [ratio, level, tau] of list) {
    const freq = f * ratio;
    if (freq < RENDER_RATE * 0.44) tone(b, t, freq, amp * level, { a, tau, dur: a + tau * 5 });
  }
}

export interface FmOpts {
  /** Modulator frequency as a multiple of the carrier. */
  ratio?: number;
  /** Modulation index at the start, decaying toward `floor`. */
  index?: number;
  floor?: number;
  indexTau?: number;
  a?: number;
  tau?: number;
  dur?: number;
}

/** Two-operator FM: electric piano, glassy bells. */
export function fm(b: Buf, t: number, f: number, amp: number, o: FmOpts = {}): void {
  const ratio = o.ratio ?? 1;
  const floor = o.floor ?? 0.15;
  const a = o.a ?? 0.003;
  const tau = o.tau ?? 0.6;
  const dur = o.dur ?? a + tau * 5;
  const start = Math.floor(t * RENDER_RATE);
  const n = Math.min(b.data.length - start, Math.floor(dur * RENDER_RATE));
  const step = f / RENDER_RATE;
  const decay = Math.exp(-1 / (tau * RENDER_RATE));
  const iDecay = Math.exp(-1 / ((o.indexTau ?? 0.12) * RENDER_RATE));
  const attack = Math.max(1, Math.floor(a * RENDER_RATE));
  const tail = Math.floor(0.015 * RENDER_RATE);
  let level = 1;
  let index = (o.index ?? 1.4) - floor;
  for (let i = 0; i < n; i++) {
    const p = step * i;
    let env: number;
    if (i < attack) env = i / attack;
    else {
      env = level;
      level *= decay;
    }
    if (n - i < tail) env *= (n - i) / tail;
    const mod = sin(p * ratio) * ((floor + index) / TAU);
    index *= iDecay;
    b.data[start + i]! += sin(p + mod) * env * amp;
  }
}

/** Karplus-Strong plucked string. `t60` is the ring time, `bright` the pick hardness (0..1). */
export function pluck(b: Buf, t: number, f: number, amp: number, t60 = 1.6, bright = 0.5): void {
  const start = Math.floor(t * RENDER_RATE);
  const n = b.data.length - start;
  const delay = RENDER_RATE / f - 0.5;
  const size = Math.ceil(delay) + 3;
  const line = new Float32Array(size);
  const loss = Math.pow(0.001, 1 / (f * t60));
  const burst = Math.ceil(delay);
  const excite = new Float32Array(burst);
  let low = 0;
  let mean = 0;
  for (let i = 0; i < burst; i++) {
    low += (0.15 + 0.8 * bright) * (b.rand() * 2 - 1 - low);
    excite[i] = low;
    mean += low / burst;
  }
  const whole = Math.floor(delay);
  const frac = delay - whole;
  let w = 0;
  for (let i = 0; i < n; i++) {
    const r = (w - whole + size) % size;
    const r1 = (r - 1 + size) % size;
    const r2 = (r - 2 + size) % size;
    const x0 = line[r]! + (line[r1]! - line[r]!) * frac;
    const x1 = line[r1]! + (line[r2]! - line[r1]!) * frac;
    const y = (i < burst ? excite[i]! - mean : 0) + loss * 0.5 * (x0 + x1);
    line[w] = y;
    w = (w + 1) % size;
    b.data[start + i]! += y * amp;
  }
}

/**
 * One partial of a seamless loop covering the whole buffer: the pitch (and any vibrato) is
 * rounded to whole cycles, so the end meets the start without a click.
 */
export function loopPartial(
  b: Buf, f: number, amp: number, phase = 0, vib?: [rate: number, depth: number],
): void {
  const n = b.data.length;
  const seconds = n / RENDER_RATE;
  const cycles = Math.max(1, Math.round(f * seconds));
  if (cycles / seconds > RENDER_RATE * 0.44) return;
  const vibCycles = vib ? Math.max(1, Math.round(vib[0] * seconds)) : 0;
  const swing = vib ? (vib[1] * cycles) / (TAU * vibCycles) : 0;
  for (let i = 0; i < n; i++) {
    const x = i / n;
    b.data[i]! += sin(phase + cycles * x + (swing ? swing * sin(vibCycles * x) : 0)) * amp;
  }
}

/** Scale to a target peak without touching the ends (for loops). */
export function normalise(data: Float32Array, peak: number): Float32Array {
  let max = 0;
  for (let i = 0; i < data.length; i++) max = Math.max(max, Math.abs(data[i]!));
  const g = max > 0 ? peak / max : 0;
  for (let i = 0; i < data.length; i++) data[i]! *= g;
  return data;
}

/** Scale to a target peak and soften both ends so nothing clicks. */
export function finish(b: Buf, peak: number): Float32Array {
  const d = b.data;
  let max = 0;
  for (let i = 0; i < d.length; i++) max = Math.max(max, Math.abs(d[i]!));
  const g = max > 0 ? peak / max : 0;
  const fadeOut = Math.min(d.length, Math.floor(0.02 * RENDER_RATE));
  for (let i = 0; i < d.length; i++) {
    let v = d[i]! * g;
    if (i < 16) v *= i / 16;
    const left = d.length - 1 - i;
    if (left < fadeOut) v *= left / fadeOut;
    d[i] = v;
  }
  return d;
}

// ---------- Sample layers and mastering ----------

export interface LayerOpts {
  /** Play only this many seconds of the output, fading out at the end. */
  dur?: number;
  /** Fade-in, seconds. */
  a?: number;
  /** Start this far into the sample, seconds. */
  from?: number;
}

/** Mix a recorded stem into the buffer at time `t`, resampled by `rate` (cubic interpolation). */
export function mixSample(b: Buf, s: Float32Array, t: number, amp: number, rate = 1, o: LayerOpts = {}): void {
  const start = Math.max(0, Math.floor(t * RENDER_RATE));
  const from = (o.from ?? 0) * RENDER_RATE;
  let n = Math.min(b.data.length - start, Math.floor((s.length - from - 2) / rate));
  if (o.dur !== undefined) n = Math.min(n, Math.floor(o.dur * RENDER_RATE));
  if (n <= 0) return;
  const rise = Math.floor((o.a ?? (from > 0 ? 0.02 : 0)) * RENDER_RATE);
  const fall = Math.min(n, Math.floor((o.dur !== undefined ? Math.min(0.08, o.dur / 3) : 0.02) * RENDER_RATE));
  const data = b.data;
  for (let i = 0; i < n; i++) {
    const p = from + i * rate;
    const k = p | 0;
    const u = p - k;
    const x0 = k > 0 ? s[k - 1]! : 0;
    const x1 = s[k]!;
    const x2 = s[k + 1]!;
    const x3 = s[k + 2] ?? 0;
    let v = x1 + 0.5 * u * (x2 - x0 + u * (2 * x0 - 5 * x1 + 4 * x2 - x3 + u * (3 * (x1 - x2) + x3 - x0)));
    if (i < rise) v *= i / rise;
    if (n - i < fall) v *= (n - i) / fall;
    data[start + i]! += v * amp;
  }
}

/** One RBJ biquad section run over `d` in place. `c` is [b0, b1, b2, a1, a2]. */
function section(d: Float32Array, c: readonly [number, number, number, number, number]): void {
  const [b0, b1, b2, a1, a2] = c;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < d.length; i++) {
    const x = d[i]!;
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    d[i] = y;
  }
}

/** 24 dB/octave Butterworth low-pass, in place. */
export function lowpass(d: Float32Array, hz: number): void {
  const w = (TAU * Math.min(hz, RENDER_RATE * 0.45)) / RENDER_RATE;
  const cw = Math.cos(w);
  for (const q of [0.5412, 1.3066]) {
    const alpha = Math.sin(w) / (2 * q);
    const a0 = 1 + alpha;
    const b0 = (1 - cw) / 2 / a0;
    section(d, [b0, 2 * b0, b0, (-2 * cw) / a0, (1 - alpha) / a0]);
  }
}

/**
 * Loudest 400 ms of `d`, K-weighted (ITU-R BS.1770 "momentary" loudness) in LUFS.
 * Shorter sounds are measured as if followed by silence, the way an ear weighs a click.
 */
export function loudness(d: Float32Array): number {
  const k = d.slice();
  // Head shelf, then the RLB high-pass.
  {
    const f = 1681.974450955533, G = 3.999843853973347, Q = 0.7071752369554196;
    const K = Math.tan((Math.PI * f) / RENDER_RATE);
    const Vh = Math.pow(10, G / 20);
    const Vb = Math.pow(Vh, 0.4996667741545416);
    const a0 = 1 + K / Q + K * K;
    section(k, [
      (Vh + (Vb * K) / Q + K * K) / a0, (2 * (K * K - Vh)) / a0, (Vh - (Vb * K) / Q + K * K) / a0,
      (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0,
    ]);
  }
  {
    const f = 38.13547087602444, Q = 0.5003270373238773;
    const K = Math.tan((Math.PI * f) / RENDER_RATE);
    const a0 = 1 + K / Q + K * K;
    section(k, [1, -2, 1, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0]);
  }
  const win = Math.floor(0.4 * RENDER_RATE);
  const hop = Math.floor(0.05 * RENDER_RATE);
  let best = 0;
  for (let from = 0; from === 0 || from + win <= k.length; from += hop) {
    let sum = 0;
    for (let i = from, end = Math.min(k.length, from + win); i < end; i++) sum += k[i]! * k[i]!;
    best = Math.max(best, sum / win);
  }
  return best > 0 ? -0.691 + 10 * Math.log10(best) : -120;
}
