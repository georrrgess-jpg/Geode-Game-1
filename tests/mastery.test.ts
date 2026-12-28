import { describe, expect, it } from 'vitest';
import {
  activePerk, addMastery, leadRock, masteryProgress, masteryStep, perkAmount, perkShare, perkText, wholePerk,
} from '../src/buddy/mastery';
import { BUDDIES, PERK_UNIT } from '../src/buddy/roster';
import { sanitiseBuddies } from '../src/buddy/save';

const withRocks = (owned: Record<string, number>, lead: string) =>
  sanitiseBuddies({ owned: Object.fromEntries(Object.entries(owned).map(([id, rocks]) => [id, { rocks, seen: true }])), lead }, 0);

describe('mastery', () => {
  it('has steps at 100, 400, 1,000, 2,200 and 4,500 rocks', () => {
    expect([0, 99, 100, 399, 400, 1_000, 2_199, 2_200, 4_500, 1e9].map(masteryStep)).toEqual([0, 0, 1, 1, 2, 3, 3, 4, 5, 5]);
    expect([0, 1, 2, 3, 4, 5].map(perkShare)).toEqual([0, 0.6, 0.6, 0.6, 1, 1]);
    expect(masteryProgress(250)).toEqual({ step: 1, have: 250, next: 400, ratio: 0.5 });
    expect(masteryProgress(9_000)).toMatchObject({ step: 5, next: null, ratio: 1 });
  });

  it('grows the lead only, and tells each step once', () => {
    const s = withRocks({ pip: 98, golem: 98 }, 'pip');
    expect([leadRock(s), leadRock(s), leadRock(s)]).toEqual([null, 1, null]);
    expect(s.owned.golem!.rocks).toBe(98);
    expect(addMastery(s, 'golem', 400)).toBe(2);
    expect(addMastery(s, 'atlas', 400)).toBeNull();
  });

  it('gives the perk of the lead, at 60 % and then in full', () => {
    expect(activePerk(withRocks({ pip: 99 }, 'pip'))).toBeNull();
    expect(activePerk(withRocks({ pip: 100, golem: 9_999 }, 'pip'))).toEqual({ kind: 'coins', amount: 0.006, from: 'pip' });
    expect(activePerk(withRocks({ emberpup: 100 }, 'emberpup'))!.amount).toBe(67);
    expect(activePerk(withRocks({ emberpup: 2_200 }, 'emberpup'))!.amount).toBe(40);
  });

  it('lets atlas wear the perk of a buddy that has it in full', () => {
    const s = withRocks({ atlas: 2_200, pip: 2_199, quill: 2_200, flint: 5_000 }, 'atlas');
    expect(activePerk(s)).toEqual({ kind: 'fever', amount: 0.01, from: 'flint' });
    s.wears = 'quill';
    expect(activePerk(s)).toEqual({ kind: 'gem', amount: 180, from: 'quill' });
    s.wears = 'pip';
    expect(activePerk(s)!.from).toBe('flint');
    expect(activePerk(withRocks({ atlas: 2_200, pip: 5 }, 'atlas'))).toBeNull();
  });

  it('spreads a weak whole perk over the turns: three in five', () => {
    const turns = Array.from({ length: 10 }, (_, i) => wholePerk(0.6, i));
    expect(turns.reduce((a, b) => a + b, 0)).toBe(6);
    expect(Array.from({ length: 5 }, (_, i) => wholePerk(1, i))).toEqual([1, 1, 1, 1, 1]);
    expect(wholePerk(0, 3)).toBe(0);
  });

  it('keeps every perk small and says its number plainly', () => {
    expect(BUDDIES.find((b) => b.perk.kind === 'coins')!.perk.full).toBeLessThanOrEqual(0.04);
    const said = Object.fromEntries(BUDDIES.map(({ perk }) => [perk.kind, [0.6, 1].map((s) => perkText(perk.kind, perkAmount(perk.kind, perk.full, s)))]));
    expect(said).toMatchObject({
      coins: ['+0.6%', '+1%'], xp: ['+1.2%', '+2%'], feverTime: ['+0.18s', '+0.3s'], gem: ['every 300 rocks', 'every 180 rocks'],
      extraChip: ['every 20 rocks', 'every 12 rocks'], recut: ['6% of the time', '10% of the time'],
      digSwing: ['3 times in 5', 'every time'], borrow: ['', ''],
    });
    for (const { perk } of BUDDIES) if (PERK_UNIT[perk.kind] === 'share') expect(perk.full).toBeLessThanOrEqual(0.1);
  });
});
