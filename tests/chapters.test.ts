import { describe, expect, it } from 'vitest';
import { getTier, MAX_TIER } from '../src/data/catalog';
import { chapterOf, mergeChapters, payChapter, sanitiseChapters, tickText, type ChapterSave } from '../src/game/chapters';
import { defaultSave } from '../src/save/storage';

const fresh = () => ({ ...defaultSave(1), chapters: {} as ChapterSave });
const all = (place: number): Record<string, number> => Object.fromEntries(getTier(place).crystalIds.map((id) => [id, 1]));

describe('chapters', () => {
  it('has five ticks at every place, with work instead of a Titan where there is none', () => {
    const s = fresh();
    for (let place = 1; place <= MAX_TIER; place++) {
      const v = chapterOf(s, place);
      expect(v.ticks).toHaveLength(5);
      expect([v.done, v.paid]).toEqual([0, 0]);
      for (const t of v.ticks) expect(tickText(t.id, place).length).toBeGreaterThan(5);
    }
    expect(chapterOf(s, 3).ticks.map((t) => t.id)).toEqual(['crystals', 'stars', 'titan1', 'titan3', 'radiant']);
    expect(chapterOf(s, 9).ticks.map((t) => [t.id, t.need])).toEqual([['crystals', 6], ['stars', 4], ['cracks1', 300], ['cracks3', 1_000], ['radiant', 6]]);
  });

  it('counts each tick from the save', () => {
    const s = fresh();
    s.discovered = all(2);
    s.tierCracks[1] = 299;
    s.titan.medals[1] = 2;
    s.radiant = { [getTier(2).crystalIds[0]!]: 4 };
    expect(chapterOf(s, 2).ticks.map((t) => [t.done, t.have])).toEqual([[true, 6], [false, 3], [true, 1], [false, 2], [false, 1]]);
    s.tierCracks[1] = 300;
    expect(chapterOf(s, 2).done).toBe(3);
    s.tierCracks[8] = 1_000;
    expect(chapterOf(s, 9).done).toBe(3);
  });

  it('pays the trophy at three and the stand with an egg at five, once', () => {
    const s = fresh();
    s.discovered = all(1);
    s.tierCracks[0] = 300;
    expect(payChapter(s, 1)).toEqual([]);
    s.titan.medals[0] = 1;
    expect(payChapter(s, 1).map((p) => [p.at, p.trophy, p.egg])).toEqual([[3, true, false]]);
    expect(payChapter(s, 1)).toEqual([]);
    s.titan.medals[0] = 3;
    s.radiant = all(1);
    expect(payChapter(s, 1).map((p) => [p.at, p.stand, p.egg])).toEqual([[5, true, true]]);
    expect(payChapter(s, 1)).toEqual([]);
    expect(chapterOf(s, 1)).toMatchObject({ done: 5, paid: 5 });
    // an old save that has it all already is paid both at once
    expect(payChapter({ ...s, chapters: {} }, 1).map((p) => p.at)).toEqual([3, 5]);
  });

  it('cleans up and merges to the larger prize', () => {
    for (const raw of [undefined, null, 'x', [], { 0: 5, 10: 5, 2: 1, 3: '5', 4: NaN }]) expect(sanitiseChapters(raw)).toEqual({});
    expect(sanitiseChapters({ 1: 3, 2: 4, 9: 77 })).toEqual({ 1: 3, 2: 3, 9: 5 });
    expect(mergeChapters({ 1: 3, 2: 5 }, { 1: 5, 7: 3 })).toEqual({ 1: 5, 2: 5, 7: 3 });
  });
});
