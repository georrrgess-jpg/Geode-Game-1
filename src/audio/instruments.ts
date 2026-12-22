/**
 * The band: every music instrument is rendered once per pitch zone and then only transposed,
 * so a note costs one buffer source. No samples are downloaded.
 */
import {
  createBuf, finish, fm, loopPartial, noise, normalise, partials, pluck, tone, RENDER_RATE, type Buf,
} from './synth';

export type InstrumentName =
  | 'kalimba' | 'ep' | 'guitar' | 'bell' | 'bass' | 'flute' | 'pad' | 'brass'
  | 'kick' | 'rim' | 'shaker' | 'brush' | 'clap' | 'ting';

export interface Instrument {
  /** MIDI notes actually rendered; other pitches transpose the nearest one. */
  zones: number[];
  dur: number;
  loop?: boolean;
  /** Gain ramp applied while playing (seconds). */
  attack: number;
  /** Damping time constant once the written note ends; 0 lets the sample ring. */
  release: number;
  /** Mix strip. */
  level: number;
  pan: number;
  send: number;
  render: (b: Buf, f: number) => void;
}

export const midiHz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

/** Higher notes die faster, as on real instruments. */
const ring = (f: number, at262: number): number => at262 * Math.pow(262 / f, 0.35);

export const INSTRUMENTS: Record<InstrumentName, Instrument> = {
  kalimba: {
    zones: [60, 67, 74, 81, 88], dur: 2.0, attack: 0, release: 0.25, level: 0.5, pan: -0.16, send: 0.28,
    render: (b, f) => {
      const tau = ring(f, 0.55);
      partials(b, 0, f, 1, [[1, 1, tau], [2.01, 0.16, tau * 0.45], [3.0, 0.07, tau * 0.3], [5.43, 0.12, 0.045], [8.9, 0.03, 0.018]], 0.003);
      noise(b, 0, 0.09, { type: 'bp', f: Math.min(5000, f * 6), q: 1.5, tau: 0.004 });
    },
  },
  ep: {
    zones: [48, 55, 62, 69, 76], dur: 3.0, attack: 0, release: 0.22, level: 0.21, pan: 0.18, send: 0.22,
    render: (b, f) => {
      const tau = ring(f, 0.95);
      fm(b, 0, f, 1, { index: 1.5, floor: 0.34, indexTau: 0.22, tau, a: 0.006, dur: 3 });
      fm(b, 0, f * 1.003, 0.4, { index: 0.5, floor: 0.1, indexTau: 0.3, tau: tau * 0.9, a: 0.008, dur: 3 });
      // The tine: a short bright "ping" at the front.
      if (f * 7 < RENDER_RATE * 0.4) tone(b, 0, f * 7, 0.05, { a: 0.002, tau: 0.045 });
    },
  },
  guitar: {
    zones: [45, 52, 59, 66, 73], dur: 2.0, attack: 0, release: 0.18, level: 0.3, pan: 0.32, send: 0.22,
    render: (b, f) => {
      pluck(b, 0, f, 1, ring(f, 2.2), 0.32);
      tone(b, 0, f, 0.12, { a: 0.008, tau: ring(f, 0.35) });
    },
  },
  bell: {
    zones: [72, 79, 86, 93], dur: 2.2, attack: 0, release: 0.4, level: 0.24, pan: 0.26, send: 0.45,
    render: (b, f) => {
      const tau = ring(f, 0.8);
      partials(b, 0, f, 1, [[1, 1, tau], [1.002, 0.35, tau], [3.0, 0.11, tau * 0.3], [4.17, 0.06, tau * 0.16]], 0.003);
    },
  },
  bass: {
    zones: [33, 39, 45, 51], dur: 2.2, attack: 0, release: 0.09, level: 0.26, pan: 0, send: 0.03,
    render: (b, f) => {
      tone(b, 0, f, 1, { a: 0.012, tau: 0.9, dur: 2.2 });
      // Upper partials keep the line audible on phone speakers.
      tone(b, 0, f * 2, 0.42, { a: 0.008, tau: 0.45, dur: 2.2 });
      tone(b, 0, f * 3, 0.14, { a: 0.006, tau: 0.2 });
      tone(b, 0, f * 4, 0.05, { a: 0.004, tau: 0.09 });
      noise(b, 0, 0.12, { type: 'lp', f: 700, q: 0.7, tau: 0.008 });
    },
  },
  flute: {
    zones: [62, 69, 76, 83], dur: 2, loop: true, attack: 0.07, release: 0.09, level: 0.15, pan: -0.06, send: 0.34,
    render: (b, f) => {
      const vib: [number, number] = [5, 0.0045];
      loopPartial(b, f, 1, 0, vib);
      loopPartial(b, f * 2, 0.16, 0.3, vib);
      loopPartial(b, f * 3, 0.07, 0.6, vib);
      // Breath: band-limited noise, cross-faded over the loop point.
      const n = b.data.length;
      const fade = 2048;
      const air = createBuf((n + fade) / RENDER_RATE, 77);
      noise(air, 0, 0.11, { type: 'bp', f: Math.min(5000, f * 2), q: 2.5, tau: 1e6, a: 0.001, dur: air.data.length / RENDER_RATE + 1 });
      for (let i = 0; i < n; i++) {
        const k = i < fade ? i / fade : 1;
        b.data[i]! += air.data[i]! * k + (i < fade ? air.data[n + i]! * (1 - k) : 0);
      }
    },
  },
  pad: {
    zones: [48, 55, 62, 69], dur: 4, loop: true, attack: 0.7, release: 0.45, level: 0.075, pan: 0, send: 0.5,
    render: (b, f) => {
      // Three slightly detuned voices with a soft, rounded saw spectrum.
      for (const [off, amp] of [[-0.75, 0.7], [0, 1], [0.75, 0.7]] as const) {
        for (let h = 1; h <= 6; h++) loopPartial(b, (f + off) * h, amp / Math.pow(h, 1.9), b.rand());
      }
    },
  },
  brass: {
    zones: [67, 74, 81], dur: 1.2, attack: 0, release: 0.07, level: 0.17, pan: -0.1, send: 0.25,
    render: (b, f) => {
      [1, 0.55, 0.32, 0.18, 0.1, 0.05].forEach((amp, i) => {
        tone(b, 0, f * (i + 1), amp, { a: 0.018 + i * 0.006, tau: 0.7, dur: 1.2, vib: [5.5, 0.004] });
      });
    },
  },
  // ----- Percussion (one zone each, played at 60) -----
  kick: {
    zones: [60], dur: 0.35, attack: 0, release: 0, level: 0.25, pan: 0, send: 0.04,
    render: (b) => {
      tone(b, 0, 125, 1, { to: 48, glide: 0.09, tau: 0.09, a: 0.003 });
      tone(b, 0, 250, 0.22, { to: 110, glide: 0.04, tau: 0.02 });
      noise(b, 0, 0.18, { type: 'lp', f: 1100, q: 0.7, tau: 0.004 });
    },
  },
  rim: {
    zones: [60], dur: 0.2, attack: 0, release: 0, level: 0.17, pan: -0.22, send: 0.3,
    render: (b) => {
      tone(b, 0, 410, 0.8, { to: 380, glide: 0.03, tau: 0.022 });
      tone(b, 0, 1180, 0.35, { tau: 0.012 });
      noise(b, 0, 0.7, { type: 'bp', f: 1900, q: 1.6, tau: 0.011 });
    },
  },
  shaker: {
    zones: [60], dur: 0.14, attack: 0, release: 0, level: 0.095, pan: 0.4, send: 0.1,
    render: (b) => {
      noise(b, 0, 1, { type: 'bp', f: 6200, q: 1.3, a: 0.014, tau: 0.019 });
    },
  },
  brush: {
    zones: [60], dur: 0.4, attack: 0, release: 0, level: 0.12, pan: -0.12, send: 0.2,
    render: (b) => {
      noise(b, 0, 1, { type: 'bp', f: 2600, to: 1500, q: 0.8, a: 0.03, tau: 0.07 });
      tone(b, 0, 196, 0.18, { tau: 0.035 });
    },
  },
  clap: {
    zones: [60], dur: 0.35, attack: 0, release: 0, level: 0.15, pan: 0.1, send: 0.3,
    render: (b) => {
      for (const at of [0, 0.011, 0.023]) noise(b, at, 0.8, { type: 'bp', f: 1500, q: 1.2, tau: 0.006 });
      noise(b, 0.028, 0.7, { type: 'bp', f: 1300, q: 0.9, tau: 0.05 });
    },
  },
  ting: {
    zones: [60], dur: 1.2, attack: 0, release: 0, level: 0.06, pan: -0.38, send: 0.4,
    render: (b) => {
      partials(b, 0, 3140, 1, [[1, 1, 0.25], [1.34, 0.6, 0.18], [1.71, 0.3, 0.1]], 0.001);
    },
  },
};

export const INSTRUMENT_NAMES = Object.keys(INSTRUMENTS) as InstrumentName[];

/** The rendered zone closest to a pitch. */
export function zoneFor(name: InstrumentName, midi: number): number {
  const zones = INSTRUMENTS[name].zones;
  let best = zones[0]!;
  for (const z of zones) if (Math.abs(z - midi) < Math.abs(best - midi)) best = z;
  return best;
}

export function renderInstrument(name: InstrumentName, zone: number): Float32Array {
  const inst = INSTRUMENTS[name];
  const b = createBuf(inst.dur, 4111 + zone * 31 + name.length);
  inst.render(b, midiHz(zone));
  return inst.loop ? normalise(b.data, 0.8) : finish(b, 0.85);
}
