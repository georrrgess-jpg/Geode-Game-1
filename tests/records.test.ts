/** Best times over the Titans: the clock tells good play from poor, they are kept, joined and never paid. */
import { describe, expect, it } from 'vitest';
import { createDuel } from '../src/titan/duel';
import { clockText, markLimit, markOf, MARKS_ALL, marksWon, recordTime } from '../src/titan/records';
import { defaultTitan, lossAt, mergeTitan, sanitizeTitan } from '../src/titan/save';
import { human, playDuel } from './duelBots';

const STAGES = [1, 2, 3] as const;
const TIERS = [1, 2, 3, 4, 5, 6, 7, 8];

describe('the marks', () => {
  it('go up in time from gold to bronze at every stage', () => {
    for (const tier of TIERS) for (const stage of STAGES) {
      expect(markLimit(tier, stage, 3)).toBeGreaterThan(20);
      expect(markLimit(tier, stage, 2)).toBeGreaterThanOrEqual(markLimit(tier, stage, 3) + 5);
      expect(markLimit(tier, stage, 1)).toBeGreaterThanOrEqual(markLimit(tier, stage, 2) + 8);
    }
    expect(markOf(1, 1, 510)).toBe(3);
    expect(markOf(1, 1, 511)).toBe(2);
    expect(markOf(1, 1, 791)).toBe(0);
    expect(markOf(1, 1, 0)).toBe(0);
    expect(clockText(482)).toBe('0:48.2');
    expect(clockText(605)).toBe('1:00.5');
  });

  it.each(TIERS)('reward skill, not luck, at Titan %i', (tier) => {
    for (const stage of STAGES) {
      const marks = (late: number, spread: number): number[] => Array.from({ length: 30 }, (_, attempt) => {
        const v = playDuel(createDuel({ tier, stage, attempt }), human(attempt + 1, late, spread), 1 / 60);
        return v.done?.won ? markOf(tier, stage, recordTime(v.done)) : 0;
      });
      const share = (list: number[], mark: number): number => list.filter((m) => m >= mark).length / list.length;
      const sharp = marks(0.06, 0.03);
      const usual = marks(0.12, 0.02);
      expect(share(sharp, 3), `gold for a sharp player, stage ${stage}`).toBeGreaterThan(0.6);
      expect(share(usual, 1), `bronze for an average one, stage ${stage}`).toBeGreaterThan(0.6);
      // the Basalt Colossus strikes to a beat anyone can follow: there the times lie closest
      expect(share(usual, 3), `gold for an average one, stage ${stage}`).toBeLessThan(tier === 2 ? 0.65 : 0.4);
      expect(share(usual, 3)).toBeLessThan(share(sharp, 3));
    }
  });
});

describe('best times in the save', () => {
  it('start empty in an old save and drop nonsense', () => {
    const old = sanitizeTitan({ medals: [3, 1], stars: [511], best: [61] });
    expect(old.times).toEqual(defaultTitan().times);
    expect(old.medals.slice(0, 2)).toEqual([3, 1]);
    const { times } = sanitizeTitan({ times: [480.7, -3, 'x', NaN, 1e9] });
    expect(times.slice(0, 5)).toEqual([480, 0, 0, 0, 36_000]);
    expect(times).toHaveLength(27);
  });

  it('keep the quicker of two copies', () => {
    const a = defaultTitan();
    const b = defaultTitan();
    a.times[lossAt(1, 1)] = 600;
    b.times[lossAt(1, 1)] = 550;
    a.times[lossAt(4, 3)] = 700;
    for (const joined of [mergeTitan(a, b), mergeTitan(b, a)]) {
      expect(joined.times[lossAt(1, 1)]).toBe(550);
      expect(joined.times[lossAt(4, 3)]).toBe(700);
      expect(joined.times[lossAt(8, 3)]).toBe(0);
    }
  });

  it('count marks at every stage of all eight', () => {
    const { times } = defaultTitan();
    expect(marksWon(times, 1)).toBe(0);
    expect(marksWon(times.map(() => 10), 3)).toBe(MARKS_ALL);
  });
});
