/**
 * The stand-in score for the synthesised fallback band (the soundtrack proper is composed in
 * music/compose.py and played by music.ts). The arranger at the end turns it into notes.
 *
 * The written music. Melodies are note:beats tokens ("R" is a rest), one string per 4/4 bar.
 * Home key is F major / C major so the pentatonic effects always agree with the band.
 */

import type { InstrumentName } from './instruments';

export interface Section {
  id: string;
  /** One chord per bar. */
  chords: string[];
  melody: string[] | null;
}

// ---------- Title: "The First Crack" ----------

export const TITLE_A: Section = {
  id: 'titleA',
  chords: ['Fmaj7', 'Am7', 'Bbmaj7', 'C', 'Dm7', 'Am7', 'Gm7', 'C7sus'],
  melody: [
    'C5:1 F5:1.5 E5:.5 C5:1',
    'E5:2 R:1 C5:.5 D5:.5',
    'D5:1 F5:1.5 G5:.5 A5:1',
    'G5:3 R:1',
    'A5:1 F5:1.5 E5:.5 D5:1',
    'E5:1.5 C5:.5 A4:2',
    'Bb4:1 D5:1 F5:1 A5:1',
    'G5:2 E5:1 R:1',
  ],
};

export const TITLE_B: Section = {
  id: 'titleB',
  chords: ['Bbmaj7', 'C', 'Am7', 'Dm7', 'Bbmaj7', 'C', 'Fmaj7', 'F6'],
  melody: [
    'F5:.5 G5:.5 A5:2 D5:1',
    'G5:1.5 E5:.5 C5:2',
    'E5:.5 F5:.5 G5:2 C5:1',
    'F5:1.5 E5:.5 D5:2',
    'D5:1 F5:1 A5:1.5 Bb5:.5',
    'C6:2 G5:1 E5:1',
    'F5:1.5 G5:.5 A5:1 C5:1',
    'F5:3 R:1',
  ],
};

// ---------- At the bench ----------

export const BENCH: Record<'workbench' | 'river' | 'grotto' | 'sunny' | 'lantern' | 'breather' | 'stroll', Section> = {
  workbench: {
    id: 'workbench',
    chords: ['Fmaj7', 'Em7', 'Dm7', 'Cmaj7', 'Fmaj7', 'G', 'Am7', 'G'],
    melody: [
      'A4:.5 C5:.5 E5:1 D5:.5 C5:1 R:.5',
      'B4:1.5 G4:.5 E4:1 R:1',
      'F4:.5 A4:.5 C5:1 B4:.5 A4:1 R:.5',
      'G4:2 R:1 E4:.5 G4:.5',
      'A4:.5 C5:.5 E5:1 G5:.5 E5:1 R:.5',
      'D5:1.5 B4:.5 G4:1 R:1',
      'C5:.5 E5:.5 A5:1 G5:.5 E5:1 D5:.5',
      'D5:3 R:1',
    ],
  },
  river: {
    id: 'river',
    chords: ['Am7', 'Fmaj7', 'Cmaj7', 'G', 'Am7', 'Fmaj7', 'Dm7', 'G7sus'],
    melody: [
      'E5:1 A4:.5 C5:.5 E5:1.5 D5:.5',
      'C5:2 A4:1 R:1',
      'G4:.5 C5:.5 E5:1 G5:1.5 E5:.5',
      'D5:3 R:1',
      'E5:1 A4:.5 C5:.5 E5:1 A5:1',
      'G5:1.5 F5:.5 E5:1 C5:1',
      'D5:.5 E5:.5 F5:1 A5:1 F5:1',
      'G5:2.5 R:.5 D5:.5 E5:.5',
    ],
  },
  grotto: {
    id: 'grotto',
    chords: ['Dm9', 'Bbmaj7', 'Fmaj7', 'C', 'Dm7', 'Bbmaj7', 'Gm7', 'A7sus'],
    melody: [
      'F5:3 E5:.5 D5:.5',
      'D5:2 A4:2',
      'C5:1.5 E5:.5 A5:2',
      'G5:3.5 R:.5',
      'F5:2 A5:1 D6:1',
      'C6:1.5 A5:.5 F5:2',
      'Bb4:1 D5:1 F5:1.5 D5:.5',
      'E5:3 R:1',
    ],
  },
  sunny: {
    id: 'sunny',
    chords: ['C', 'G/B', 'Am7', 'Em7', 'Fmaj7', 'C/E', 'Dm7', 'G'],
    melody: [
      'E5:.5 G5:.5 R:.5 G5:.5 A5:.5 G5:.5 E5:1',
      'D5:.5 G5:.5 R:.5 D5:.5 B4:2',
      'C5:.5 E5:.5 R:.5 E5:.5 G5:.5 E5:.5 C5:1',
      'B4:3 R:1',
      'A4:.5 C5:.5 R:.5 C5:.5 E5:.5 D5:.5 C5:1',
      'G4:.5 C5:.5 R:.5 E5:.5 G5:2',
      'F5:1 E5:.5 D5:.5 F5:1 A5:1',
      'G5:2 D5:1 R:1',
    ],
  },
  lantern: {
    id: 'lantern',
    chords: ['Fmaj7', 'Fm6', 'Em7', 'A7', 'Dm7', 'G7sus', 'Cmaj7', 'C7'],
    melody: [
      'R:1 A5:1 E5:2',
      'R:1 Ab5:1 D5:2',
      'R:1 G5:1 D5:1 B4:1',
      'C#5:3 E5:1',
      'F5:1.5 D5:.5 A4:2',
      'C5:1.5 D5:.5 F5:2',
      'E5:3.5 R:.5',
      'R:2 Bb4:1 G4:1',
    ],
  },
  stroll: {
    id: 'stroll',
    chords: ['Cmaj7', 'Am7', 'Dm7', 'G', 'Em7', 'Am7', 'Fmaj7', 'G7sus'],
    melody: [
      'R:.5 E5:.5 G5:.5 E5:.5 B4:2',
      'R:.5 C5:.5 E5:.5 C5:.5 A4:2',
      'R:.5 D5:.5 F5:.5 A5:.5 G5:1 F5:1',
      'D5:2 R:2',
      'R:.5 B4:.5 D5:.5 G5:.5 E5:2',
      'R:.5 C5:.5 E5:.5 A5:.5 G5:2',
      'A5:1 E5:1 F5:1 C5:1',
      'D5:3 R:1',
    ],
  },
  // No tune at all: the ear gets a rest between melodies.
  breather: {
    id: 'breather',
    chords: ['Cmaj7', 'Am7', 'Fmaj7', 'G7sus', 'Em7', 'Am7', 'Dm7', 'G7sus'],
    melody: null,
  },
};

// ---------- Gold Fever ----------

export const FEVER: Section = {
  id: 'fever',
  chords: ['C', 'Bbmaj7', 'F', 'G'],
  melody: [
    'C5:.5 E5:.5 G5:.5 C6:1 G5:.5 E5:.5 G5:.5',
    'D5:.5 F5:.5 Bb5:.5 D6:1 Bb5:.5 F5:.5 Bb5:.5',
    'C5:.5 F5:.5 A5:.5 C6:1 A5:.5 F5:.5 A5:.5',
    'D5:.5 G5:.5 B5:.5 D6:1.5 B5:.5 G5:.5',
  ],
};

// ---------- Arranger ----------

export interface Note {
  inst: InstrumentName;
  midi: number;
  /** Context time. */
  at: number;
  /** Written length in seconds. */
  dur: number;
  vel: number;
}

export type Scene = 'title' | 'game' | 'dig' | 'titan';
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

export const TEMPO = { title: 80, game: 84, dig: 76, titan: 126, fever: 116 } as const;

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

/** The synthesised band: it plays only if the recorded soundtrack cannot be decoded. */
export class SynthArranger {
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

// ---------- Places ----------

/**
 * Each place dresses the two workshop recordings differently: which plays when,
 * how the room sounds, and a sparse synthesised layer that follows the recording's own chords.
 */
export interface Place {
  /** Turns, taken in order: a workshop theme so many times round, or a quiet interlude. */
  order: ReadonlyArray<readonly ['bench' | 'grotto' | 'rest', number]>;
  /** Room: tone filters (Hz), hall level, echo level and echo time in beats. */
  lowpass: number;
  highpass: number;
  hall: number;
  echo: number;
  echoBeats: number;
  motif: Motif;
}

export type Motif = 'drops' | 'drone' | 'strum' | 'glass' | 'frost' | 'embers' | 'court' | 'stars';

export const PLACES: readonly Place[] = [
  // Riverbank: open and dry, kalimba drops.
  { order: [['bench', 2], ['grotto', 1], ['rest', 1]], lowpass: 16000, highpass: 20, hall: 0.05, echo: 0, echoBeats: 1, motif: 'drops' },
  // Basalt Cliffs: warm and low, a slow drone.
  { order: [['grotto', 2], ['rest', 1], ['bench', 1]], lowpass: 3600, highpass: 20, hall: 0.16, echo: 0, echoBeats: 1, motif: 'drone' },
  // Sandstone Canyon: plucked strings answering across the canyon.
  { order: [['bench', 1], ['grotto', 1], ['bench', 1], ['rest', 1]], lowpass: 8000, highpass: 70, hall: 0.08, echo: 0.3, echoBeats: 1.5, motif: 'strum' },
  // Amethyst Grotto: glass chimes in a big hall.
  { order: [['grotto', 2], ['bench', 1], ['rest', 1]], lowpass: 9000, highpass: 40, hall: 0.34, echo: 0.14, echoBeats: 1, motif: 'glass' },
  // Frozen Cavern: thin, airy, long tails.
  { order: [['rest', 1], ['grotto', 2], ['bench', 1]], lowpass: 11000, highpass: 190, hall: 0.42, echo: 0.1, echoBeats: 2, motif: 'frost' },
  // Magma Rift: deep and close.
  { order: [['bench', 2], ['rest', 1], ['grotto', 1]], lowpass: 2800, highpass: 20, hall: 0.12, echo: 0.12, echoBeats: 2, motif: 'embers' },
  // Royal Vault: a flute over marble.
  { order: [['grotto', 1], ['bench', 2], ['rest', 1]], lowpass: 12000, highpass: 40, hall: 0.26, echo: 0, echoBeats: 1, motif: 'court' },
  // Meteor Crater: slow starlight.
  { order: [['rest', 1], ['bench', 1], ['grotto', 2]], lowpass: 7000, highpass: 60, hall: 0.38, echo: 0.28, echoBeats: 1.5, motif: 'stars' },
  // Coral Lagoon: bright and open, kalimba drops ringing back off the reef.
  { order: [['bench', 1], ['rest', 1], ['bench', 1], ['grotto', 1]], lowpass: 14000, highpass: 90, hall: 0.24, echo: 0.24, echoBeats: 1.5, motif: 'drops' },
];

export interface LayerNote {
  inst: InstrumentName;
  midi: number;
  /** Beats after the beat being written. */
  late: number;
  /** Length in beats. */
  beats: number;
  vel: number;
}

/** Chord tones without sevenths, so the layer never rubs against the recording. */
function tones(chord: string, floor: number): number[] {
  const c = parseChord(chord);
  return c.steps
    .filter((s) => s <= 7)
    .map((s) => floor + ((((c.root + s - floor) % 12) + 12) % 12))
    .sort((x, y) => x - y);
}

/** A steady pseudo-random number for a bar, so a turn is varied but not jittery. */
function chance(a: number, b: number, c: number): number {
  let h = (Math.imul(a + 1, 374761393) + Math.imul(b + 1, 668265263) + Math.imul(c + 1, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Every instrument `layerNotes` can ask for. */
export const LAYER_INSTRUMENTS: InstrumentName[] = ['bell', 'ep', 'flute', 'guitar', 'kalimba', 'pad', 'kick', 'rim', 'shaker', 'clap'];

/**
 * What the place adds on one beat. `bar` counts from the start of the piece, `turn` tells
 * rounds apart. Phrases of eight bars: now and then one is left alone.
 */
export function layerNotes(
  motif: Motif, chord: string, bar: number, beat: number, meter: number, turn: number, rest: boolean,
): LayerNote[] {
  const roll = chance(bar, turn, motif.length);
  const resting = !rest && (Math.floor(bar / 8) + turn) % 3 === 2;
  const out: LayerNote[] = [];
  const add = (inst: InstrumentName, midi: number, beats: number, vel: number, late = 0): void => {
    out.push({ inst, midi, beats, vel, late });
  };
  if (resting) return out;
  const high = tones(chord, 72);
  const mid = tones(chord, 60);
  const pick = <T>(list: T[]): T => list[Math.floor(chance(bar, beat, turn) * list.length)]!;
  switch (motif) {
    case 'drops':
      if (beat === 1 && (bar % 4 === 3 || (bar % 4 === 1 && roll < 0.5) || (rest && roll < 0.6))) {
        mid.concat(mid[0]! + 12).slice(0, 3).forEach((m, i) => add('kalimba', m + 12, 1, 0.5 - i * 0.08, i * 0.5));
      }
      break;
    case 'drone':
      if (beat === 0 && bar % 2 === 0) {
        const low = tones(chord, 48);
        add('pad', low[0]!, meter * 2, 1.6);
        add('pad', low[low.length - 1]!, meter * 2, 1.1);
      }
      if (beat === 2 && roll < 0.25) add('ep', pick(mid), 2, 0.45);
      break;
    case 'strum':
      if (beat === meter - 1 && (bar % 2 === 1 || (rest && roll < 0.5))) {
        tones(chord, 57).forEach((m, i) => add('guitar', m + (i ? 0 : 12), 1.5, 0.55, i * 0.08));
      }
      break;
    case 'glass':
      if (beat === 1 && (bar % 2 === 0 || roll < 0.3)) {
        add('bell', pick(high), 2, 0.4);
        if (roll < 0.5) add('bell', pick(high), 2, 0.28, 0.5);
      }
      break;
    case 'frost':
      if (beat === 0 && bar % 4 === 2) {
        [...high].reverse().forEach((m, i) => add('bell', m, 2, 0.36 - i * 0.05, i * 0.75));
      }
      if (beat === 0 && bar % 4 === 0) add('pad', high[0]! - 12, meter * 2, 0.9);
      break;
    case 'embers':
      if (bar % 2 === 1 && (beat === 0 || (beat === 2 && roll < 0.5))) add('ep', pick(tones(chord, 55)), 2, 0.5);
      if (beat === 0 && bar % 4 === 0) add('pad', tones(chord, 48)[0]!, meter * 2, 1.2);
      break;
    case 'court':
      if (beat === 0 && bar % 8 >= 4 && bar % 2 === 0) add('flute', tones(chord, 67)[roll < 0.5 ? 1 : 2] ?? mid[0]!, meter * 0.85, 0.6);
      if (beat === 0 && bar % 8 === 0) add('bell', pick(high), 2, 0.3);
      break;
    case 'stars':
      if (bar % 4 === 0 && beat === 0) {
        add('pad', mid[0]!, meter * 2, 1);
        high.concat(high[0]! + 12).forEach((m, i) => add('bell', m, 2, 0.24 + i * 0.03, i * 0.5));
      } else if (beat === 2 && roll < 0.2) add('bell', pick(high), 2, 0.25);
      break;
  }
  return out;
}

/**
 * The last part of a Titan fight: a drum over the running piece that beats twice as fast as the piece does,
 * so that it presses without a change of tempo. `since` counts the beats since it came in: the first bar only
 * gathers, and every fourth bar runs up into the next.
 */
export function urgentNotes(chord: string, beat: number, meter: number, since: number): LayerNote[] {
  const inBar = beat % meter;
  const bar = Math.floor(beat / meter) % 4;
  const grown = Math.min(1, 0.55 + since / (meter * 4));
  const runUp = bar === 3 && inBar >= meter - 2;
  const root = 36 + ((parseChord(chord).root + 12) % 12);
  const out: LayerNote[] = [];
  const hit = (inst: InstrumentName, late: number, vel: number, midi = 60): void => {
    out.push({ inst, midi, beats: 0.2, vel: vel * grown, late });
  };
  hit('kick', 0, 1);
  hit('kick', 0.5, 0.72);
  for (let i = 0; i < 4; i++) hit('rim', i / 4, runUp ? 0.55 + i * 0.12 : i === 2 ? 0.8 : i === 0 ? 0.3 : 0.42);
  hit('shaker', 0.25, 0.7);
  hit('shaker', 0.75, 0.9);
  if (inBar % 2 === 1) hit('clap', 0, 0.75);
  // A clock that climbs: the root and its fifth in eighths, high enough for a small speaker.
  hit('kalimba', 0, 0.5, root + 36);
  hit('kalimba', 0.5, 0.38, root + (runUp ? 48 : 43));
  return out;
}
