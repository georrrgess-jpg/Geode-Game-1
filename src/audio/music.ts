/**
 * Generative music box. A random-walk melody over C pentatonic with chord drones,
 * rests and remembered motifs, so it never settles into an audible loop.
 */
import type { CueName } from './cues';

export interface MusicNote {
  cue: CueName;
  at: number; // context time
  rate: number; // playback rate relative to C5
  vol: number;
}

/** Semitones above C5 for G4..E6, pentatonic. */
const SCALE = [-5, -3, 0, 2, 4, 7, 9, 12, 14, 16];
/** Drone roots as semitones from C, and the scale degrees each one favours. */
const CHORDS = [
  { root: 0, tones: [2, 4, 5, 7, 9] }, // C
  { root: -3, tones: [1, 2, 4, 6, 9] }, // Am
  { root: -5, tones: [0, 3, 5, 8] }, // G
  { root: 2, tones: [3, 6, 8, 1] }, // Dsus
];
const BEAT = 0.34;
const FEVER_STEP = 0.155;
const rateOf = (semi: number): number => Math.pow(2, semi / 12);

export class MusicBox {
  private next = 0;
  private feverNext = 0;
  private degree = 5;
  private chord = 0;
  private left = 0; // notes left in the phrase
  private motif: number[] = [];
  private replay: number[] = [];
  private feverStep = 0;

  reset(): void {
    this.next = 0;
    this.feverNext = 0;
    this.left = 0;
    this.replay = [];
  }

  /** Every note that starts before `until`. */
  schedule(now: number, until: number, fever: boolean, rand: () => number = Math.random): MusicNote[] {
    const out: MusicNote[] = [];
    if (this.next < now - 0.5) this.next = now + 0.15;
    while (this.next < until) this.melody(out, rand);
    if (fever) {
      if (this.feverNext < now - 0.3) this.feverNext = now + 0.05;
      while (this.feverNext < until) this.sparkle(out, rand);
    }
    return out;
  }

  private melody(out: MusicNote[], rand: () => number): void {
    if (this.left <= 0) {
      // New phrase: maybe change chord, lay a drone, maybe recall the last motif.
      if (rand() < 0.65) this.chord = (this.chord + 1 + Math.floor(rand() * (CHORDS.length - 1))) % CHORDS.length;
      const chord = CHORDS[this.chord]!;
      if (rand() < 0.75) out.push({ cue: 'drone', at: this.next, rate: rateOf(chord.root), vol: 0.8 + rand() * 0.2 });
      if (this.motif.length > 2 && rand() < 0.4) {
        const shift = Math.floor(rand() * 5) - 2;
        this.replay = this.motif.map((d) => Math.max(0, Math.min(SCALE.length - 1, d + shift)));
        this.left = this.replay.length;
      } else {
        this.replay = [];
        this.left = 3 + Math.floor(rand() * 6);
      }
      this.motif = [];
    }
    const chord = CHORDS[this.chord]!;
    const recalled = this.replay.shift();
    if (recalled !== undefined) {
      this.degree = recalled;
    } else {
      const steps = [-2, -1, -1, 1, 1, 2, 3, -3, 0];
      let d = this.degree + steps[Math.floor(rand() * steps.length)]!;
      if (rand() < 0.28) d = chord.tones[Math.floor(rand() * chord.tones.length)]!;
      if (d < 0) d = -d;
      if (d >= SCALE.length) d = 2 * (SCALE.length - 1) - d;
      this.degree = d;
    }
    this.motif.push(this.degree);
    out.push({ cue: 'tine', at: this.next + rand() * 0.012, rate: rateOf(SCALE[this.degree]!), vol: 0.65 + rand() * 0.35 });
    // Occasional soft harmony a few scale steps below.
    if (rand() < 0.22 && this.degree >= 3) {
      out.push({ cue: 'tineSoft', at: this.next + 0.03, rate: rateOf(SCALE[this.degree - 3]!), vol: 0.7 });
    }
    this.left--;
    const beats = rand() < 0.18 ? 0.5 : rand() < 0.7 ? 1 : 2;
    this.next += BEAT * beats * (0.97 + rand() * 0.06);
    if (this.left <= 0) this.next += BEAT * (2 + Math.floor(rand() * 5));
  }

  private sparkle(out: MusicNote[], rand: () => number): void {
    const i = this.feverStep++;
    const chord = CHORDS[this.chord]!;
    if (i % 2 === 0) out.push({ cue: 'feverPulse', at: this.feverNext, rate: i % 8 === 0 ? 0.8 : 1, vol: i % 4 === 0 ? 1 : 0.65 });
    if (i % 4 !== 3 || rand() < 0.4) {
      const tones = chord.tones;
      const d = tones[(i + (rand() < 0.2 ? 1 : 0)) % tones.length]!;
      out.push({ cue: 'tineSoft', at: this.feverNext, rate: rateOf(SCALE[d]! + 12), vol: 0.8 });
    }
    this.feverNext += FEVER_STEP;
  }
}
