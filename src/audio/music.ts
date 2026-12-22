/**
 * The arranger. It turns the written sections into notes one bar at a time: each pass picks
 * who carries the tune, how the chords are played and how busy the percussion is, so a long
 * session never hears the same half minute twice in a row.
 */
import type { InstrumentName } from './instruments';
import { BENCH, FEVER, TITLE_A, TITLE_B, type Section } from './score';

export interface Note {
  inst: InstrumentName;
  midi: number;
  /** Context time. */
  at: number;
  /** Written length in seconds. */
  dur: number;
  vel: number;
}

export type Scene = 'title' | 'game';
type Comp = 'held' | 'charleston' | 'offbeat' | 'none';
type Arp = 'guitar' | 'kalimba' | 'none';
type Bass = 'held' | 'two' | 'walk' | 'drive' | 'none';
type Drums = 'none' | 'light' | 'brush' | 'full' | 'fever';

export interface Arrangement {
  section: Section;
  lead: InstrumentName | null;
  double?: InstrumentName;
  comp: Comp;
  arp: Arp;
  bass: Bass;
  drums: Drums;
  pad: boolean;
  /** Extra bell glints in the gaps. */
  sparkle: number;
}

export const TEMPO = { title: 80, game: 84, fever: 116 } as const;

// ---------- Theory ----------

const PITCH: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const QUALITY: Record<string, number[]> = {
  '': [0, 4, 7], m: [0, 3, 7], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], m9: [0, 3, 10, 14],
  '7': [0, 4, 7, 10], '6': [0, 4, 7, 9], m6: [0, 3, 7, 9], '7sus': [0, 5, 7, 10],
};

export interface Chord {
  root: number; // pitch class
  bass: number; // pitch class
  steps: number[];
}

function pitchClass(name: string): number {
  return (PITCH[name[0]!]! + (name[1] === '#' ? 1 : name[1] === 'b' ? 11 : 0)) % 12;
}

export function parseChord(name: string): Chord {
  const [body, slash] = name.split('/') as [string, string?];
  const m = /^([A-G][#b]?)(.*)$/.exec(body)!;
  const root = pitchClass(m[1]!);
  return { root, bass: slash ? pitchClass(slash) : root, steps: QUALITY[m[2]!] ?? QUALITY['']! };
}

export function parseNote(token: string): number | null {
  if (token === 'R') return null;
  const m = /^([A-G][#b]?)(\d)$/.exec(token)!;
  const name = m[1]!;
  return 12 * (Number(m[2]) + 1) + PITCH[name[0]!]! + (name[1] === '#' ? 1 : name[1] === 'b' ? -1 : 0);
}

export function parseBar(bar: string): Array<{ midi: number | null; beats: number }> {
  return bar.split(' ').map((t) => {
    const [n, d] = t.split(':') as [string, string];
    return { midi: parseNote(n), beats: Number(d) };
  });
}

/** Chord tones folded into one octave starting at `floor`, lowest first. */
export function voicing(chord: Chord, floor: number, key: number): number[] {
  // Four-note chords drop the fifth, which the bass already implies.
  const steps = chord.steps.length > 3 ? chord.steps.filter((s) => s !== 7) : chord.steps;
  return steps
    .map((s) => floor + ((((chord.root + s + key - floor) % 12) + 12) % 12))
    .sort((a, b) => a - b);
}

// ---------- Form ----------

const a = (
  section: Section, lead: InstrumentName | null, comp: Comp, arp: Arp, bass: Bass, drums: Drums,
  extra: Partial<Arrangement> = {},
): Arrangement => ({ section, lead, comp, arp, bass, drums, pad: true, sparkle: 0.06, ...extra });

const TITLE_FORM: Arrangement[] = [
  a(TITLE_A, 'bell', 'held', 'guitar', 'held', 'none'),
  a(TITLE_B, 'kalimba', 'held', 'guitar', 'two', 'light'),
  a(TITLE_A, 'flute', 'charleston', 'guitar', 'two', 'brush', { double: 'bell' }),
  a(TITLE_B, 'flute', 'charleston', 'guitar', 'walk', 'brush', { double: 'kalimba' }),
  a(TITLE_A, null, 'held', 'kalimba', 'held', 'none', { sparkle: 0.2 }),
  a(TITLE_B, 'ep', 'held', 'guitar', 'two', 'light'),
];

const B = BENCH;
/** Six movements of an arc: settle in, get going, open out, lift, glow, rest. Most end with air. */
const MOVEMENTS: Arrangement[][] = [
  [
    a(B.workbench, 'kalimba', 'held', 'none', 'held', 'none'),
    a(B.workbench, 'kalimba', 'held', 'guitar', 'two', 'light'),
  ],
  [
    a(B.river, 'ep', 'none', 'guitar', 'two', 'brush'),
    a(B.workbench, 'flute', 'charleston', 'none', 'two', 'light'),
    a(B.breather, null, 'held', 'guitar', 'held', 'none', { sparkle: 0.1 }),
  ],
  [
    a(B.stroll, 'kalimba', 'charleston', 'none', 'two', 'brush'),
    a(B.grotto, 'flute', 'held', 'kalimba', 'held', 'light'),
    a(B.river, 'guitar', 'held', 'none', 'two', 'light'),
    a(B.breather, null, 'held', 'none', 'held', 'none', { sparkle: 0.08 }),
  ],
  [
    a(B.sunny, 'kalimba', 'offbeat', 'guitar', 'walk', 'brush'),
    a(B.sunny, 'flute', 'offbeat', 'guitar', 'walk', 'full', { double: 'bell' }),
    a(B.stroll, 'ep', 'none', 'guitar', 'two', 'light'),
    a(B.breather, null, 'held', 'kalimba', 'held', 'none', { sparkle: 0.08 }),
  ],
  [
    a(B.lantern, 'bell', 'held', 'none', 'held', 'none'),
    a(B.grotto, 'ep', 'none', 'guitar', 'two', 'light'),
    a(B.lantern, 'flute', 'held', 'kalimba', 'held', 'light'),
  ],
  [
    a(B.river, 'kalimba', 'held', 'guitar', 'held', 'light'),
    a(B.breather, null, 'held', 'kalimba', 'held', 'none', { sparkle: 0.18 }),
  ],
];

/** Who may take over a tune on later rounds. */
const UNDERSTUDY: Partial<Record<InstrumentName, InstrumentName[]>> = {
  kalimba: ['kalimba', 'ep', 'guitar', 'bell'],
  ep: ['ep', 'kalimba', 'flute'],
  flute: ['flute', 'bell', 'ep'],
  guitar: ['guitar', 'kalimba', 'ep'],
  bell: ['bell', 'ep', 'flute'],
};
/** Keys (semitones) that keep the pentatonic effects consonant. */
const KEYS = [0, 0, -5, 0, -5];

const SWING = 0.09; // beats the off-beat eighth is late by, at the bench

export class Arranger {
  scene: Scene = 'game';
  private fever = false;
  private pending: Note[] = [];
  private barAt = 0; // start of the next bar to write
  private lastBar = 0; // start of the bar written last
  private spb = 60 / TEMPO.game;
  private bar = 0;
  private slot = 0;
  private round = 0;
  private movement = 0;
  private queue: Arrangement[] = [];
  private current: Arrangement | null = null;
  private feverBar = 0;
  private readonly rand: () => number;

  constructor(rand: () => number = Math.random) {
    this.rand = rand;
  }

  /** Forget scheduled notes; the next call starts a fresh bar (the form position is kept). */
  reset(): void {
    this.pending = [];
    this.barAt = 0;
    this.lastBar = 0;
  }

  setScene(scene: Scene): void {
    if (scene === this.scene) return;
    this.scene = scene;
    this.fever = false;
    this.current = null;
    this.queue = [];
    this.bar = 0;
    this.slot = 0;
    this.movement = 0;
    this.reset();
  }

  /**
   * Switch to or from the fever tune on the next beat after `from`.
   * Returns that moment, so sustained voices can be let go there.
   */
  setFever(on: boolean, from: number): number {
    if (on === this.fever) return from;
    this.fever = on;
    this.feverBar = 0;
    if (this.barAt <= 0) return from;
    const anchor = this.lastBar;
    const beat = anchor + Math.ceil(Math.max(0, from - anchor) / this.spb) * this.spb;
    this.pending = this.pending.filter((n) => n.at < beat);
    this.barAt = beat;
    // The interrupted section starts over from its current bar afterwards.
    if (on && this.current && this.bar > 0) this.bar--;
    return beat;
  }

  get sectionId(): string {
    return this.fever ? 'fever' : (this.current?.section.id ?? '');
  }

  /** Every note that starts before `until`, in time order. */
  schedule(now: number, until: number): Note[] {
    if (this.barAt < now - 0.3) {
      // First call, or the timer slept: start again just ahead rather than in a burst.
      this.pending = [];
      this.barAt = now + 0.12;
    }
    while (this.barAt < until) this.writeBar();
    let n = 0;
    while (n < this.pending.length && this.pending[n]!.at < until) n++;
    return this.pending.splice(0, n);
  }

  // ---------- Bars ----------

  private nextArrangement(): Arrangement {
    if (this.scene === 'title') return TITLE_FORM[this.slot++ % TITLE_FORM.length]!;
    if (!this.queue.length) {
      if (this.movement >= MOVEMENTS.length) {
        this.movement = 0;
        this.round++;
      }
      const list = MOVEMENTS[this.movement++]!.slice();
      if (this.round > 0) {
        // Later rounds: new running order, new soloists, sometimes a part left out.
        for (let i = list.length - 1; i > 0; i--) {
          const j = Math.floor(this.rand() * (i + 1));
          [list[i], list[j]] = [list[j]!, list[i]!];
        }
      }
      this.queue = list.map((arr) => {
        if (this.round === 0 || !arr.lead) return arr;
        const pool = UNDERSTUDY[arr.lead] ?? [arr.lead];
        return {
          ...arr,
          lead: pool[Math.floor(this.rand() * pool.length)]!,
          drums: arr.drums !== 'none' && this.rand() < 0.3 ? 'none' : arr.drums,
          arp: this.rand() < 0.25 ? 'none' : arr.arp,
          comp: arr.comp === 'offbeat' && this.rand() < 0.4 ? 'charleston' : arr.comp,
        };
      });
    }
    return this.queue.shift()!;
  }

  private writeBar(): void {
    const notes: Note[] = [];
    const start = this.barAt;
    let arr: Arrangement;
    let index: number;
    let key = 0;
    if (this.fever) {
      this.spb = 60 / TEMPO.fever;
      index = this.feverBar++ % FEVER.chords.length;
      arr = a(FEVER, 'brass', 'offbeat', 'kalimba', 'drive', 'fever', { double: 'bell', sparkle: 0 });
    } else {
      this.spb = 60 / TEMPO[this.scene];
      if (!this.current || this.bar >= this.current.section.chords.length) {
        this.current = this.nextArrangement();
        this.bar = 0;
      }
      arr = this.current;
      index = this.bar++;
      if (this.scene === 'game') key = KEYS[this.round % KEYS.length]!;
    }
    const chords = arr.section.chords;
    const chord = parseChord(chords[index]!);
    const next = parseChord(chords[(index + 1) % chords.length]!);
    const spb = this.spb;
    const swing = this.scene === 'game' && !this.fever ? SWING : 0;
    const rand = this.rand;

    const add = (inst: InstrumentName, midi: number, beat: number, beats: number, vel: number, loose = true): void => {
      const late = Math.abs((beat % 1) - 0.5) < 0.01 ? swing : 0;
      const jitter = loose ? (rand() - 0.5) * 0.012 : 0;
      notes.push({
        inst, midi,
        at: Math.max(start, start + (beat + late) * spb + jitter),
        dur: beats * spb,
        vel: vel * (loose ? 0.92 + rand() * 0.14 : 1),
      });
    };

    const low = voicing(chord, 53, key);
    if (arr.pad) for (const m of low) add('pad', m, 0, 4, 0.8, false);

    // Chords.
    const comp = voicing(chord, 57, key);
    const strike = (beat: number, beats: number, vel: number): void => {
      comp.forEach((m, i) => add('ep', m, beat + i * 0.025, beats, vel));
    };
    if (arr.comp === 'held') strike(0, 3.6, 0.75);
    else if (arr.comp === 'charleston') {
      strike(0, 1.2, 0.72);
      strike(1.5, 1.8, 0.58);
    } else if (arr.comp === 'offbeat') {
      strike(1.5, 0.4, 0.62);
      strike(3.5, 0.4, 0.55);
      if (rand() < 0.5) strike(0, 0.8, 0.55);
    }

    // Broken chords.
    if (arr.arp !== 'none') {
      const base = voicing(chord, arr.arp === 'guitar' ? 50 : 67, key);
      const tones = [...base, base[0]! + 12, base[1]! + 12];
      const shape = this.fever ? [0, 1, 2, 3, 4, 3, 2, 1] : index % 2 ? [0, 2, 1, 3, 2, 4, 3, 1] : [0, 1, 2, 3, 4, 2, 3, 1];
      shape.forEach((t, i) => {
        // At the bench the broken chords leave gaps.
        if (!this.fever && i > 0 && rand() < (i % 2 ? 0.45 : 0.12)) return;
        add(arr.arp as InstrumentName, tones[t % tones.length]!, i * 0.5, 0.9, (i % 2 ? 0.42 : 0.56) * (arr.arp === 'kalimba' ? 0.6 : 1));
      });
    }

    // Bass.
    const root = 33 + ((((chord.bass + key - 33) % 12) + 12) % 12);
    const fifth = root + (chord.bass === chord.root ? 7 : 5);
    const toward = 33 + ((((next.bass + key - 33) % 12) + 12) % 12);
    const approach = toward > root ? toward - 2 : toward + 2;
    if (arr.bass === 'held') add('bass', root, 0, 3.7, 0.8);
    else if (arr.bass === 'two') {
      add('bass', root, 0, 1.7, 0.85);
      add('bass', fifth, 2, 1.3, 0.65);
      if (rand() < 0.45) add('bass', approach, 3.5, 0.4, 0.5);
    } else if (arr.bass === 'walk') {
      add('bass', root, 0, 1.2, 0.88);
      add('bass', root, 1.5, 0.4, 0.55);
      add('bass', fifth, 2, 0.9, 0.7);
      add('bass', rand() < 0.5 ? root + 12 : fifth, 3, 0.4, 0.5);
      add('bass', approach, 3.5, 0.45, 0.55);
    } else if (arr.bass === 'drive') {
      for (let i = 0; i < 8; i++) add('bass', i % 2 ? root + 12 : root, i * 0.5, 0.35, i % 2 ? 0.55 : 0.85, false);
    }

    // Percussion.
    const hit = (inst: InstrumentName, beat: number, vel: number): void => add(inst, 60, beat, 0.5, vel);
    if (arr.drums === 'light') {
      hit('shaker', 1.5, 0.45);
      hit('shaker', 3.5, 0.5);
      hit('rim', 3, 0.42);
    } else if (arr.drums === 'brush' || arr.drums === 'full') {
      const full = arr.drums === 'full';
      hit('kick', 0, 0.85);
      hit('kick', 2.5, 0.55);
      hit(full ? 'brush' : 'rim', 1, 0.7);
      hit(full ? 'brush' : 'rim', 3, 0.75);
      for (let i = 0; i < 4; i++) hit('shaker', i + 0.5, 0.6);
      if (full) hit('rim', 3.75, 0.3);
      if (index === chords.length - 1) {
        hit('brush', 3.5, 0.5);
        hit('ting', 0, 0.7);
      }
    } else if (arr.drums === 'fever') {
      for (let i = 0; i < 4; i++) hit('kick', i, 0.9);
      hit('clap', 1, 0.8);
      hit('clap', 3, 0.85);
      for (let i = 0; i < 8; i++) hit('shaker', i * 0.5, i % 2 ? 0.85 : 0.45);
      if (index === 0) hit('ting', 0, 1);
    }

    // The tune.
    const line = arr.section.melody;
    if (line && arr.lead) {
      const lead = arr.lead;
      // Bell and flute read an octave above the guitar and electric piano's comfortable range.
      const octave = lead === 'guitar' ? -12 : 0;
      let beat = 0;
      for (const n of parseBar(line[index]!)) {
        if (n.midi !== null) {
          const midi = n.midi + key + octave;
          const accent = beat % 2 === 0 ? 1 : beat % 1 === 0 ? 0.9 : 0.8;
          add(lead, midi, beat, n.beats * 0.96, 0.88 * accent);
          if (arr.double) add(arr.double, midi + (arr.double === 'bell' ? 12 : 0), beat, n.beats * 0.96, 0.4 * accent);
          // A quick grace note now and then, once the tune is familiar.
          if (this.round > 0 && n.beats >= 1.5 && beat >= 0.25 && rand() < 0.18) add(lead, midi - 2, beat - 0.17, 0.15, 0.4);
        }
        beat += n.beats;
      }
    }

    // Glints.
    if (arr.sparkle > 0 && rand() < arr.sparkle * 4) {
      const high = voicing(chord, 79, key);
      const beat = 1 + Math.floor(rand() * 5) * 0.5;
      add('bell', high[Math.floor(rand() * high.length)]!, beat, 1, 0.35);
      if (rand() < 0.5) add('bell', high[Math.floor(rand() * high.length)]!, beat + 0.5, 1, 0.25);
    }

    notes.sort((x, y) => x.at - y.at);
    this.pending.push(...notes);
    this.pending.sort((x, y) => x.at - y.at);
    this.lastBar = start;
    this.barAt = start + 4 * spb;
  }
}
