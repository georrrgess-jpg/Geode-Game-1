/**
 * Synthesised stand-ins for the recorded stems, used when a stem file cannot be fetched (a page
 * opened from disk, say). Rougher than the recordings, but every cue still speaks.
 */
import type { StemName } from './cues';
import { createBuf, finish, noise, partials, tone, RENDER_RATE, type Buf } from './synth';

const hz = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

function crack(b: Buf, centre: number): void {
  noise(b, 0, 1, { type: 'hp', f: 900, tau: 0.006 });
  noise(b, 0.008, 0.6, { type: 'bp', f: centre, q: 1.4, tau: 0.02 });
  for (let i = 0; i < 8; i++) noise(b, 0.01 + b.rand() * 0.07, 0.3, { type: 'bp', f: centre * (0.6 + b.rand()), q: 3, tau: 0.003 });
}

function thud(b: Buf, from: number): void {
  tone(b, 0, from, 1, { to: from * 0.4, glide: 0.08, tau: 0.06, a: 0.002 });
  noise(b, 0, 0.5, { type: 'lp', f: 600, tau: 0.02 });
}

function grit(b: Buf, count: number, spread: number): void {
  for (let i = 0; i < count; i++) {
    const at = b.rand() * b.rand() * spread;
    noise(b, at, 0.3 + b.rand() * 0.6, { type: 'bp', f: 1200 + b.rand() * 3000, q: 5, tau: 0.004 });
  }
}

function mallet(b: Buf, midi: number, tau: number): void {
  partials(b, 0, hz(midi), 0.8, [[1, 1, tau], [2.01, 0.2, tau * 0.4], [3, 0.08, tau * 0.25]]);
}

function metal(b: Buf, f: number, tau: number): void {
  partials(b, 0, f, 0.6, [[1, 1, tau], [1.51, 0.6, tau * 0.7], [2.32, 0.4, tau * 0.5], [3.18, 0.25, tau * 0.3]], 0.001);
}

/** Five modes of a brass disc, and two bounces. */
function coin(b: Buf, f: number): void {
  for (const [at, amp] of [[0, 0.7], [0.055, 0.28], [0.085, 0.14]] as const) {
    partials(b, at, f, amp, [[1, 1, 0.045], [1.47, 0.7, 0.038], [2.09, 0.5, 0.03], [2.56, 0.36, 0.025], [3.4, 0.22, 0.018]], 0.0006);
  }
}

function chord(b: Buf, midis: number[], a: number, tau: number): void {
  for (const m of midis) {
    [1, 0.45, 0.22, 0.1].forEach((amp, i) => tone(b, 0, hz(m) * (i + 1), amp * 0.3, { a, tau, dur: b.data.length / RENDER_RATE }));
  }
}

const RECIPES: Record<StemName, [seconds: number, render: (b: Buf) => void]> = {
  crackA: [0.2, (b) => crack(b, 2200)],
  crackB: [0.2, (b) => crack(b, 2900)],
  crackC: [0.2, (b) => crack(b, 1600)],
  break: [0.35, (b) => { crack(b, 1800); thud(b, 180); grit(b, 14, 0.25); }],
  debrisA: [0.6, (b) => grit(b, 22, 0.5)],
  debrisB: [0.8, (b) => grit(b, 30, 0.7)],
  thudA: [0.25, (b) => thud(b, 170)],
  thudB: [0.25, (b) => thud(b, 140)],
  thudC: [0.25, (b) => thud(b, 200)],
  boom: [0.6, (b) => { tone(b, 0, 110, 1, { to: 38, glide: 0.25, tau: 0.16 }); noise(b, 0, 0.5, { type: 'lp', f: 220, tau: 0.09 }); }],
  whoosh: [0.3, (b) => noise(b, 0, 1, { type: 'bp', f: 500, to: 2600, q: 1.2, a: 0.11, tau: 0.05 })],
  knock: [0.12, (b) => { tone(b, 0, 520, 1, { to: 420, glide: 0.03, tau: 0.018, shape: 'tri' }); noise(b, 0, 0.4, { f: 1800, tau: 0.004 }); }],
  coinA: [0.25, (b) => coin(b, 2093)],
  coinB: [0.25, (b) => coin(b, 2349)],
  // The pitch of the recording: tuned layers move it by what it is off a C.
  anvil: [0.9, (b) => metal(b, 690, 0.22)],
  shatter: [0.5, (b) => { noise(b, 0, 1, { type: 'hp', f: 2500, tau: 0.05 }); grit(b, 20, 0.3); }],
  fizz: [1.0, (b) => noise(b, 0, 0.8, { type: 'hp', f: 3000, a: 0.05, tau: 0.22, am: [38, 0.8] })],
  blast: [0.7, (b) => { noise(b, 0, 1, { type: 'lp', f: 1800, to: 200, tau: 0.14 }); thud(b, 150); }],
  sparkle: [1.2, (b) => {
    for (let i = 0; i < 22; i++) tone(b, b.rand() * 0.8, hz([96, 98, 100, 103, 105][Math.floor(b.rand() * 5)]!), 0.18, { tau: 0.04 });
  }],
  riser: [2.6, (b) => noise(b, 0, 0.8, { type: 'bp', f: 250, to: 3800, q: 2, a: 2.2, tau: 0.1 })],
  celesta72: [1.0, (b) => mallet(b, 72, 0.3)],
  celesta84: [0.9, (b) => mallet(b, 84, 0.24)],
  vibes60: [1.2, (b) => mallet(b, 60, 0.45)],
  harp60: [1.1, (b) => mallet(b, 60, 0.35)],
  harp72: [1.0, (b) => mallet(b, 72, 0.28)],
  marimba72: [0.5, (b) => mallet(b, 72, 0.11)],
  bell72: [1.6, (b) => metal(b, hz(72), 0.45)],
  horns: [1.6, (b) => chord(b, [60, 64, 67, 72], 0.06, 0.5)],
  stab: [0.5, (b) => chord(b, [60, 67, 72], 0.01, 0.1)],
  choir: [1.9, (b) => chord(b, [60, 67, 72, 76], 0.25, 0.7)],
  strings: [1.7, (b) => chord(b, [48, 60, 64, 67], 0.15, 0.6)],
  gliss: [1.3, (b) => [60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84].forEach((m, i) => {
    tone(b, i * 0.04, hz(m), 0.35, { tau: 0.12 });
  })],
  timp: [0.8, (b) => { tone(b, 0, 98, 1, { to: 87, glide: 0.1, tau: 0.18 }); noise(b, 0, 0.4, { type: 'lp', f: 500, tau: 0.03 }); }],
  roll: [0.9, (b) => {
    for (let i = 0; i < 16; i++) tone(b, i * 0.05, 92, 0.2 + i * 0.04, { to: 85, glide: 0.04, tau: 0.04 });
  }],
  cymbal: [1.8, (b) => noise(b, 0, 0.8, { type: 'hp', f: 4200, a: 0.9, tau: 0.2 })],
};

export function standIn(name: StemName): Float32Array {
  const [seconds, render] = RECIPES[name];
  const b = createBuf(seconds, 907 + name.length * 131 + name.charCodeAt(0));
  render(b);
  return finish(b, 0.7);
}
