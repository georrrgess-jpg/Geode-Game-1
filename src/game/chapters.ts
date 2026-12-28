/** Chapters: five ticks for every place, the long goal that gives old places a reason to be visited. */
import { MAX_TIER, getTier } from '../data/catalog';
import { MASTERY_THRESHOLDS, masteryStars } from './balance';
import { titanFor } from '../titan/data';
import type { SaveState } from '../shared/types';

export type ChapterTickId = 'crystals' | 'stars' | 'titan1' | 'titan3' | 'cracks1' | 'cracks3' | 'radiant';
export type ChapterPaid = 0 | 3 | 5;
/** Only places that have been paid something are listed. */
export type ChapterSave = Partial<Record<number, ChapterPaid>>;
export interface ChapterView {
  place: number;
  ticks: readonly { id: string; done: boolean; have: number; need: number }[];
  done: number;
  paid: ChapterPaid;
}
export type ChapterState = Pick<SaveState, 'discovered' | 'tierCracks' | 'titan' | 'radiant'> & { chapters?: ChapterSave };

const STARS_NEEDED = 4;
/** A place without a Titan asks for work there instead, in place of its stages 1 and 3. */
const NO_TITAN_CRACKS = [300, 1_000] as const;

/** What the ticks pay: at three the bench trophy, at five the hammer stand and a place egg. */
export const CHAPTER_PRIZES = [
  { at: 3, trophy: true, stand: false, egg: false },
  { at: 5, trophy: false, stand: true, egg: true },
] as const;
export type ChapterPrize = (typeof CHAPTER_PRIZES)[number];

/** The name under which a chapter's egg is laid (`from` in buddy/eggs.ts). */
export const chapterDeed = (place: number): string => `chapter-${place}`;

export function chapterOf(state: ChapterState, place: number): ChapterView {
  const cracks = state.tierCracks[place - 1] ?? 0;
  const medal = state.titan.medals[place - 1] ?? 0;
  const ids = getTier(place).crystalIds;
  const count = (finds: Record<string, number>): number => ids.filter((id) => (finds[id] ?? 0) > 0).length;
  const tick = (id: ChapterTickId, have: number, need: number): ChapterView['ticks'][number] =>
    ({ id, have: Math.min(have, need), need, done: have >= need });
  const ticks = [
    tick('crystals', count(state.discovered), ids.length),
    tick('stars', masteryStars(cracks), STARS_NEEDED),
    ...(titanFor(place)
      ? [tick('titan1', medal, 1), tick('titan3', medal, 3)]
      : [tick('cracks1', cracks, NO_TITAN_CRACKS[0]), tick('cracks3', cracks, NO_TITAN_CRACKS[1])]),
    tick('radiant', count(state.radiant), ids.length),
  ];
  return { place, ticks, done: ticks.filter((t) => t.done).length, paid: state.chapters?.[place] ?? 0 };
}

/** What a tick asks for, in the player's words. */
export function tickText(id: string, place: number): string {
  switch (id as ChapterTickId) {
    case 'crystals': return 'Find all six crystals';
    case 'stars': return `Earn ${STARS_NEEDED} stars: crack ${MASTERY_THRESHOLDS[STARS_NEEDED - 1]} rocks here`;
    case 'titan1': return `Beat ${titanFor(place)?.name ?? 'the Titan'}`;
    case 'titan3': return 'Beat it at stage 3';
    case 'cracks1': return `Crack ${NO_TITAN_CRACKS[0]} rocks here`;
    case 'cracks3': return `Crack ${NO_TITAN_CRACKS[1].toLocaleString('en-US')} rocks here`;
    case 'radiant': return 'Find all six as Radiant';
  }
}

/** Prizes reached and not paid yet; almost always none or one. */
export const chapterDue = (view: ChapterView): ChapterPrize[] =>
  CHAPTER_PRIZES.filter((p) => view.done >= p.at && view.paid < p.at);

/** Marks a place's reached prizes as paid and returns them, each only once in a save's life. */
export function payChapter(state: ChapterState & { chapters: ChapterSave }, place: number): ChapterPrize[] {
  const due = chapterDue(chapterOf(state, place));
  const last = due[due.length - 1];
  if (last) state.chapters[place] = last.at;
  return due;
}

/** Anything at all becomes a valid section; a save from before chapters has none. */
export function sanitiseChapters(raw: unknown): ChapterSave {
  const save: ChapterSave = {};
  if (typeof raw !== 'object' || raw === null) return save;
  for (let place = 1; place <= MAX_TIER; place++) {
    const v = (raw as Record<string, unknown>)[place];
    if (typeof v !== 'number' || !Number.isFinite(v)) continue;
    if (v >= 3) save[place] = v >= 5 ? 5 : 3;
  }
  return save;
}

export function mergeChapters(a: ChapterSave, b: ChapterSave): ChapterSave {
  const save: ChapterSave = {};
  for (let place = 1; place <= MAX_TIER; place++) {
    const paid = Math.max(a[place] ?? 0, b[place] ?? 0) as ChapterPaid;
    if (paid > 0) save[place] = paid;
  }
  return save;
}
