import { describe, expect, it } from 'vitest';
import { ALL_HAMMERS } from '../src/data/catalog';
import {
  allForged, FORGE_COST, forgeBonus, forgeHammer, GEM_BOOST, gemBoostsLeft, mergeForge, nextForge, roadHammer, sanitiseForge, sanitiseGemBoosts, type ForgeState,
} from '../src/game/forging';

describe('forging', () => {
  it('takes 1,000, 2,500 and 5,000 gems for three steps of one per cent each', () => {
    const s: ForgeState = { gems: 8_600, ownedHammers: ['prism'], forge: {} };
    for (const step of [1, 2, 3] as const) {
      expect(nextForge(s, 'prism')).toEqual({ step, cost: FORGE_COST[step - 1] });
      expect(forgeHammer(s, 'prism')).toBe(true);
      expect(forgeBonus(s, 'prism')).toBeCloseTo(step / 100);
    }
    expect(s.gems).toBe(100);
    expect(nextForge(s, 'prism')).toBeNull();
    expect(forgeHammer(s, 'prism')).toBe(false);
    expect([forgeBonus(s, 'standard'), forgeBonus(s, 'lucky')]).toEqual([0, 0]);
    expect(ALL_HAMMERS.length * FORGE_COST.reduce((a, b) => a + b, 0)).toBe(76_500);
  });

  it('changes nothing without the gems or the hammer', () => {
    const s: ForgeState = { gems: 999, ownedHammers: ['prism'], forge: {} };
    expect(forgeHammer(s, 'prism')).toBe(false);
    s.gems = 9_999;
    expect(forgeHammer(s, 'ember')).toBe(false);
    expect(s).toEqual({ gems: 9_999, ownedHammers: ['prism'], forge: {} });
  });

  it('makes a hammer on the road worth having whether it is owned or not', () => {
    expect(roadHammer(false, 0)).toEqual({ hammer: true, step: 0, gems: 0 });
    expect(roadHammer(true, 0)).toEqual({ hammer: false, step: 1, gems: 100 });
    expect(roadHammer(true, 2)).toEqual({ hammer: false, step: 3, gems: 100 });
    expect(roadHammer(true, 3)).toEqual({ hammer: false, step: 3, gems: 500 });
  });

  it('cleans up and merges to the larger step', () => {
    for (const raw of [undefined, null, 3, 'x', [], { guard: 'x', standard: 2, sword: 1, fever: -1, prism: NaN, lucky: 0 }]) {
      expect(sanitiseForge(raw)).toEqual({});
    }
    expect(sanitiseForge({ guard: 2, ember: 99, drill: 1.7 })).toEqual({ guard: 2, ember: 3, drill: 1 });
    expect(mergeForge({ guard: 1, ember: 3 }, { guard: 2, magnet: 1 })).toEqual({ magnet: 1, guard: 2, ember: 3 });
  });

  it('has one more use for gems when nothing is left to forge: three a day', () => {
    const full = Object.fromEntries(ALL_HAMMERS.map(({ id }) => [id, 3])) as ForgeState['forge'];
    expect(allForged({ forge: full })).toBe(true);
    expect(allForged({ forge: { ...full, ember: 2 } })).toBe(false);
    expect(allForged({ forge: {} })).toBe(false);
    expect(GEM_BOOST).toEqual({ cost: 250, rocks: 20, perDay: 3 });
    expect(gemBoostsLeft(undefined, '2026-12-28')).toBe(3);
    expect(gemBoostsLeft({ day: '2026-12-28', n: 2 }, '2026-12-28')).toBe(1);
    expect(gemBoostsLeft({ day: '2026-12-28', n: 3 }, '2026-12-29')).toBe(3);
    for (const raw of [undefined, null, 1, {}, { day: 'x', n: 1 }, { day: '2026-12-28' }, { day: '2026-12-28', n: 0 }, { day: '2026-12-28', n: NaN }]) {
      expect(sanitiseGemBoosts(raw)).toBeUndefined();
    }
    expect(sanitiseGemBoosts({ day: '2026-12-28', n: 99 })).toEqual({ day: '2026-12-28', n: 3 });
  });
});
