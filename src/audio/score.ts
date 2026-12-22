/**
 * The written music. Melodies are note:beats tokens ("R" is a rest), one string per 4/4 bar.
 * Home key is F major / C major so the pentatonic effects always agree with the band.
 */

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
