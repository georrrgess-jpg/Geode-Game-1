import { describe, expect, it } from 'vitest';
import { CRYSTALS } from '../src/data/catalog';
import {
  breakLook, disguise, findMult, JUMP_SHARE, PLAIN_BREAKS, QUALITY_ODDS, qualityOdds, rollFind, rollLook,
} from '../src/game/find';
import type { BreakStyle, HitGrade, Rarity } from '../src/shared/types';

/** A plain repeatable generator. */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
}

const mean = (odds: number[]): number => odds.reduce((sum, p, i) => sum + p * findMult(i as 0), 0);

describe('the look of a rock', () => {
  it('is fixed by its seed and stays within bounds', () => {
    for (let seed = 1; seed < 500; seed++) {
      const look = rollLook(seed, 2);
      expect(rollLook(seed, 2)).toEqual(look);
      expect(Math.abs(look.tilt)).toBeLessThanOrEqual((8 * Math.PI) / 180);
      expect(look.scale).toBeGreaterThanOrEqual(0.9);
      expect(look.scale).toBeLessThanOrEqual(1.12);
      expect(PLAIN_BREAKS).toContain(look.breakStyle);
    }
  });

  it('never opens the same way twice in a row, and only a Jackpot spins', () => {
    for (const grade of ['GOOD', 'PERFECT', 'JACKPOT'] as HitGrade[]) {
      let last: BreakStyle | null = null;
      const seen = new Set<BreakStyle>();
      for (let seed = 1; seed < 3000; seed++) {
        const style: BreakStyle = breakLook(rollLook(seed, 1), seed, 1, grade, last).breakStyle;
        expect(style).not.toBe(last);
        seen.add((last = style));
      }
      expect(seen.size).toBe(grade === 'JACKPOT' ? 5 : 4);
      expect(seen.has('spin')).toBe(grade === 'JACKPOT');
    }
  });
});

describe('size and quality', () => {
  it('rolls the shares it promises', () => {
    const roll = rng(7);
    const n = 60_000;
    const got = [0, 0, 0, 0];
    for (let i = 0; i < n; i++) got[rollFind(roll, CRYSTALS[i % CRYSTALS.length]!, 'GOOD').quality]!++;
    got.forEach((c, q) => expect(Math.abs(c / n - QUALITY_ODDS[q]!)).toBeLessThan(0.01));
  });

  it('gives better blows better finds and leaves the average pay where it was', () => {
    expect(qualityOdds('GOOD')[0]).toBeCloseTo(0.6);
    expect(qualityOdds('PERFECT')[0]).toBeCloseTo(0.55);
    expect(qualityOdds('JACKPOT')[0]).toBeCloseTo(0.5);
    for (const grade of ['GOOD', 'PERFECT', 'JACKPOT'] as HitGrade[]) {
      const odds = qualityOdds(grade);
      expect(odds.reduce((a, b) => a + b)).toBeCloseTo(1);
      expect(mean(odds)).toBeGreaterThan(0.99);
      expect(mean(odds)).toBeLessThan(1.03);
    }
  });

  it('makes a better quality heavier', () => {
    const roll = rng(3);
    const band = [0, 1, 2, 3].map(() => [Infinity, 0]);
    for (let i = 0; i < 20_000; i++) {
      const f = rollFind(roll, CRYSTALS[0]!, 'JACKPOT');
      band[f.quality]![0] = Math.min(band[f.quality]![0]!, f.size);
      band[f.quality]![1] = Math.max(band[f.quality]![1]!, f.size);
    }
    for (let q = 1; q < 4; q++) expect(band[q]![0]).toBeGreaterThanOrEqual(band[q - 1]![1]!);
  });
});

describe('the rarity jump', () => {
  it('shows one step less for about a third of the better rocks, and never for a Common', () => {
    const below: Record<Rarity, Rarity | null> = { COMMON: null, RARE: 'COMMON', EPIC: 'RARE', MYTHIC: 'EPIC' };
    const roll = rng(11);
    for (const rarity of ['COMMON', 'RARE', 'EPIC', 'MYTHIC'] as Rarity[]) {
      let worn = 0;
      for (let i = 0; i < 20_000; i++) {
        const shown = disguise(roll, rarity);
        if (shown === null) continue;
        worn++;
        expect(shown).toBe(below[rarity]);
      }
      expect(Math.abs(worn / 20_000 - (rarity === 'COMMON' ? 0 : JUMP_SHARE))).toBeLessThan(0.015);
    }
  });
});
