import { describe, expect, it } from 'vitest';
import { aims, awayText, createAimKeeper, nextAim, ROUND_ROCKS, roundRocks } from '../src/game/aims';
import { MASTERY_AT } from '../src/buddy/mastery';
import { ROAD_STOPS } from '../src/game/roadExtra';
import { MAX_TIER, TIERS } from '../src/data/catalog';
import { defaultSave } from '../src/save/storage';
import type { SaveState } from '../src/shared/types';

/** Somebody who has been everywhere and finished nothing. */
function late(): SaveState {
  const s = defaultSave();
  s.unlockedTier = s.selectedTier = MAX_TIER;
  s.tierCracks = TIERS.map(() => 60);
  s.artisanLevel = 40;
  s.titan.medals = TIERS.map(() => 1);
  for (const t of TIERS) for (const id of t.crystalIds) s.discovered[id] = 1;
  s.buddies.owned = { pip: { rocks: 350, seen: true }, mossy: { rocks: 0, seen: true } };
  s.buddies.lead = 'pip';
  return s;
}
const finished = (): SaveState => {
  const s = late();
  s.tierCracks = TIERS.map(() => 5_000);
  s.titan.medals = TIERS.map(() => 3);
  for (const t of TIERS) for (const id of t.crystalIds) s.radiant[id] = 1;
  s.buddies.owned = { pip: { rocks: MASTERY_AT[4], seen: true } };
  s.titan.times = s.titan.times.map(() => 1);
  s.artisanLevel = 60;
  return s;
};

describe('the long aim', () => {
  it('offers something of every kind to somebody who has seen all places', () => {
    const kinds = new Set(aims(late()).map((a) => a.kind));
    expect(kinds).toEqual(new Set(['titan', 'place', 'radiant', 'buddy', 'level']));
    const s = late();
    delete s.discovered[TIERS[2]!.crystalIds[5]!];
    expect(aims(s).find((a) => a.kind === 'crystals')).toMatchObject({ place: 3, have: 5, need: 6 });
  });
  it('never runs dry: with everything done the next chest of the Mastery Stars is left', () => {
    const left = aims(finished());
    expect(left.map((a) => a.kind)).toEqual(['level']);
    expect(left[0]!.need % 5).toBe(0);
    expect(aims({ ...finished(), masteryStars: 39 })[0]).toMatchObject({ text: 'Master level 100, chest', have: 99, need: 100 });
  });
  it('counts only what is still open, with sound numbers and one name each', () => {
    for (const s of [late(), finished(), defaultSave()]) {
      const all = aims(s);
      expect(new Set(all.map((a) => a.id)).size).toBe(all.length);
      for (const a of all) {
        expect(a.have, a.id).toBeLessThan(a.need);
        expect(a.have, a.id).toBeGreaterThanOrEqual(0);
        expect(a.rocks, a.id).toBeGreaterThan(0);
        expect(a.text.length, a.id).toBeLessThanOrEqual(36);
        expect(a.text).not.toMatch(/[\u2013\u2014]/);
      }
    }
  });
  it('says every stop of the road in a line that fits', () => {
    for (const stop of ROAD_STOPS) {
      const s = late();
      s.artisanLevel = stop.level - 1;
      expect(aims(s).find((a) => a.kind === 'level')).toMatchObject({ need: stop.level, have: stop.level - 1 });
    }
  });
  it('says so when another buddy has to come to the bench', () => {
    const texts = aims(late()).filter((a) => a.kind === 'buddy').map((a) => a.text);
    expect(texts).toEqual(["Pip's trick", 'Mossy as lead, first perk']);
  });
  it('says where to go to somebody who is elsewhere', () => {
    const all = aims(late());
    for (const a of all) {
      if (a.place) expect(awayText(a, a.place)).toBeNull();
      const text = awayText(a, 0);
      expect(!!text, a.id).toBe(!!a.place && !a.id.startsWith('beat'));
      expect((text ?? '').length, a.id).toBeLessThanOrEqual(38);
    }
    expect(awayText(all.find((a) => a.id === 'wake-3-2')!, 9)).toBe('Go to Sandstone Canyon: wake its Titan');
  });
  it('takes the nearest, and something else after one of a kind', () => {
    const all = aims(late());
    // fifty rocks for the lead; a Titan is forty off, and a journey
    expect(nextAim(all, MAX_TIER)!.id).toBe('buddy-pip-1');
    expect(nextAim(all, 4)!.id).toBe('wake-4-2');
    expect(nextAim(all, 4, 'titan')!.kind).toBe('buddy');
  });
  it('keeps its aim until it is reached, tells that once, and goes on', () => {
    const s = late();
    s.tierCracks[7] = 299;
    s.selectedTier = 8;
    const keeper = createAimKeeper();
    expect(keeper.look(s).aim!.id).toBe('wake-8-2');
    s.buddies.owned.pip!.rocks = 399.5; // nearer now, but one thing at a time
    expect(keeper.look(s).aim!.id).toBe('wake-8-2');
    s.tierCracks[7] = 300;
    const { aim, reached } = keeper.look(s);
    expect(reached!.id).toBe('wake-8-2');
    expect(aim!.kind).not.toBe('titan');
    expect(keeper.look(s).reached).toBeNull();
  });
  it('lets go of a place the player has left', () => {
    const s = late();
    s.tierCracks[7] = 299;
    s.selectedTier = 8;
    const keeper = createAimKeeper();
    keeper.look(s);
    s.selectedTier = 3;
    s.buddies.owned.pip!.rocks = 399;
    expect(keeper.look(s)).toMatchObject({ aim: { id: 'buddy-pip-1' }, reached: null });
  });
  it('lets an aim rest that luck keeps away, until something else is reached', () => {
    const s = late();
    s.buddies.owned = {};
    s.selectedTier = 1;
    s.tierCracks = TIERS.map(() => 5_000);
    s.titan.medals = TIERS.map(() => 3);
    s.artisanLevel = 60;
    for (const t of TIERS) for (const id of t.crystalIds) s.radiant[id] = 1;
    delete s.radiant[TIERS[0]!.crystalIds[0]!];
    const keeper = createAimKeeper();
    expect(keeper.look(s).aim!.id).toBe('radiant-1');
    s.totalCracks += 200;
    expect(keeper.look(s).aim!.id).toBe('radiant-1');
    s.totalCracks += 200;
    const { aim, reached } = keeper.look(s);
    expect(aim!.id).not.toBe('radiant-1');
    expect(reached).toBeNull();
    expect(keeper.look(s).aim!.id).toBe(aim!.id);
  });
  it('changes nothing in the save', () => {
    const s = late();
    const before = JSON.stringify(s);
    createAimKeeper().look(s);
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('round numbers of rocks', () => {
  it('are said once each, from the second on', () => {
    expect(roundRocks(ROUND_ROCKS - 1, ROUND_ROCKS)).toBeNull();
    expect(roundRocks(999, 1_000)?.title).toBe('1,000 rocks!');
    expect(roundRocks(1_000, 1_001)).toBeNull();
    expect(roundRocks(1_499, 1_503)?.title).toBe('1,500 rocks!');
    expect(roundRocks(5_000, 0)).toBeNull();
    for (let n = 1_000; n <= 6_000; n += ROUND_ROCKS) expect(roundRocks(n - 1, n)!.text.length).toBeLessThanOrEqual(28);
  });
});
