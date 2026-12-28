import { describe, expect, it } from 'vitest';
import { MAX_TIER } from '../src/data/catalog';
import { sanitizeSave } from '../src/save/storage';
import type { SaveState } from '../src/shared/types';
import {
  closeTime, DRIFT_PHASE, DRIFT_SPEED, fightLength, GLOW_TIME, PAIR_GAP, PERFECT_BAND, PHASE_REST, PHASE_SPOTS, rankPrize, RANKS,
  RING_START, SPOT_COUNT, SPOT_RADIUS, TITAN_HP, TITAN_WAKE, titanFor, TITANS,
} from '../src/titan/data';
import { createFight, gradeFor, spotOrder } from '../src/titan/fight';
import { titanText } from '../src/titan/model';
import { defaultTitan, lossAt, mergeTitan, sanitizeTitan, starBit } from '../src/titan/save';
import type { FightResult, FightView, SpotView, TitanFight, TitanRank, TitanSave } from '../src/titan/types';
import { exact, playDuel } from './duelBots';
import { crack, type Harness, setup } from './harness';

const TIERS = TITANS.map((t) => t.tier);
const EACH = TIERS.flatMap((tier) => RANKS.map((rank) => [tier, rank] as const));

/** Seconds from a ring opening to it lying exactly on the spot. */
const toPerfect = (tier: number, phase: 0 | 1 | 2, rank: TitanRank): number =>
  (closeTime(tier, phase, rank) * (RING_START - 1)) / RING_START;

interface Bot {
  /** Seconds after the ring opened at which a spot is tapped; Infinity leaves it alone. */
  at(spot: SpotView, perfect: number): number;
  /** Tap the decoys too. */
  greedy?: boolean;
  dt?: number;
}
const PERFECT: Bot = { at: (_, perfect) => perfect };
const ASLEEP: Bot = { at: () => Infinity };

/** Plays a fight to the end and returns its last view. */
function play(
  fight: TitanFight, tier: number, { at, greedy = false, dt = 1 / 240 }: Bot, watch?: (v: FightView) => void,
): FightView {
  const view = fight.view();
  const due = new Map<number, number>();
  for (let n = 0; !view.done; n++) {
    if (n > 100 / dt) throw new Error('the fight never ended');
    fight.update(dt);
    watch?.(view);
    for (const spot of [...view.spots]) {
      if (spot.kind === 'decoy' && !greedy) continue;
      const opened = view.time - (1 - spot.ring / RING_START) * closeTime(tier, view.phase, view.rank);
      if (!due.has(spot.id)) due.set(spot.id, opened + at(spot, toPerfect(tier, view.phase, view.rank)));
      if (view.time >= due.get(spot.id)! - dt / 2) fight.tap(spot.x, spot.y);
      if (view.done) break;
    }
  }
  return view;
}

const solo = (tier: number, rank: TitanRank, bot: Bot, watch?: (v: FightView) => void): FightView =>
  play(createFight(titanFor(tier)!, tier, rank), tier, bot, watch);

/** A small seeded generator, so that the jittery players are the same in every run. */
function dice(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a * 1664525 + 1013904223) >>> 0;
    return a / 2 ** 32;
  };
}

describe('the Titans', () => {
  it('has one for each of the first eight places, with a name and one plain sentence', () => {
    expect(TIERS).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    for (const { blurb } of TITANS) expect(blurb).toMatch(/^[A-Z][^–—-]*\.$/);
    for (const tier of [9, 10, 11, 12]) expect(titanFor(tier)).toBeUndefined();
  });

  it('keeps the weak spots inside the body and apart from each other', () => {
    for (const { anchors } of TITANS) {
      expect(anchors).toHaveLength(7);
      for (const [i, [x, y]] of anchors.entries()) {
        expect(((x - 0.5) / 0.34) ** 2 + ((y - 0.52) / 0.36) ** 2).toBeLessThanOrEqual(1);
        for (const v of [x, y]) {
          expect(v).toBeGreaterThanOrEqual(0.13);
          expect(v).toBeLessThanOrEqual(0.87);
        }
        for (const [ox, oy] of anchors.slice(i + 1)) expect(Math.hypot(x - ox, y - oy)).toBeGreaterThanOrEqual(0.2);
      }
    }
  });

  it('never opens the same spot twice in a row, nor a pair too close for two fingers', () => {
    for (const def of TITANS) {
      const order = spotOrder(def, def.tier);
      expect(order).toHaveLength(SPOT_COUNT);
      expect(new Set(order).size).toBe(7);
      for (let i = 1; i < order.length; i++) {
        expect(order[i]).not.toBe(order[i - 1]);
        if (i < PHASE_SPOTS[0] || i % 2 === 0) continue;
        const [ax, ay] = def.anchors[order[i - 1]!]!;
        const [bx, by] = def.anchors[order[i]!]!;
        expect(Math.hypot(ax - bx, ay - by)).toBeGreaterThanOrEqual(PAIR_GAP);
      }
    }
  });

  it('lasts between 30 and 50 seconds when nobody taps, as long as fightLength says', () => {
    for (const [tier, rank] of EACH) {
      const length = fightLength(tier, rank);
      expect(length).toBeGreaterThan(30);
      expect(length).toBeLessThan(50);
      expect(solo(tier, rank, ASLEEP).time - GLOW_TIME[0]).toBeCloseTo(length, 6);
    }
  });
});

describe('a fight', () => {
  it('is won at every rank of every place by tapping each spot as its ring meets it', () => {
    for (const [tier, rank] of EACH) {
      const { done, time } = solo(tier, rank, PERFECT);
      const taps = Math.ceil(TITAN_HP / 3);
      const unopened = SPOT_COUNT - taps - 1; // the second of the last pair was open already
      expect(done).toEqual({
        won: true, rank, medal: rank, score: taps * 3 + unopened * 2, perfect: taps, good: 0, glance: 0,
        miss: 0, fooled: 0,
      });
      expect(time).toBeGreaterThan(18);
    }
  });

  it('is lost at every rank of every place by never tapping', () => {
    for (const [tier, rank] of EACH) {
      const view = solo(tier, rank, ASLEEP);
      expect(view.done).toMatchObject({ won: false, medal: 0, score: 0, miss: SPOT_COUNT, fooled: 0 });
      expect(view.hp).toBe(TITAN_HP);
      expect(view.spent).toHaveLength(SPOT_COUNT);
    }
  });

  it('is won by a finger 60 ms off and 250 ms slow, up to rank III at the first place', () => {
    for (const [tier, rank] of [...TIERS.map((t) => [t, 1] as const), [1, 3] as const]) {
      for (let seed = 1; seed <= 12; seed++) {
        const rand = dice(seed * 977 + tier);
        const human: Bot = { at: (_, perfect) => Math.max(0.25, perfect + (rand() * 2 - 1) * 0.06), dt: 1 / 60 };
        expect(solo(tier, rank, human).done).toMatchObject({ won: true });
      }
    }
  });

  it('is not won by tapping everything on sight', () => {
    for (const [tier, rank] of EACH) {
      const { done } = solo(tier, rank, { at: () => 0.2, greedy: true });
      expect(done).toMatchObject({ won: false, perfect: 0, fooled: rank > 1 ? 5 : 0 });
    }
  });

  it('punishes tapping decoys from rank II on and never counts one left alone', () => {
    for (const tier of TIERS) {
      expect(solo(tier, 1, { ...PERFECT, greedy: true }).done).toMatchObject({ miss: 0, fooled: 0 });
      for (const rank of [2, 3] as const) {
        const seen = new Set<number>();
        const greedy = solo(tier, rank, { ...PERFECT, greedy: true }, (v) => {
          for (const s of v.spots) if (s.kind === 'decoy') seen.add(s.id);
        });
        expect(greedy.done!.miss).toBeGreaterThanOrEqual(3);
        expect(greedy.done!.fooled).toBe(seen.size);
        expect(greedy.done!.fooled).toBe(greedy.done!.miss);
        expect(solo(tier, rank, PERFECT).done).toMatchObject({ won: true, miss: 0, fooled: 0 });
      }
    }
  });

  it('keeps every decoy out of reach of the spots it stands beside, even while they drift', () => {
    for (const tier of TIERS) {
      const decoys = [0, 0, 0];
      const known = new Set<number>();
      solo(tier, 3, ASLEEP, (v) => {
        const decoy = v.spots.find((s) => s.kind === 'decoy');
        if (!decoy) return;
        if (!known.has(decoy.id)) decoys[v.phase]!++;
        known.add(decoy.id);
        for (const s of v.spots) {
          if (s !== decoy) expect(Math.hypot(s.x - decoy.x, s.y - decoy.y)).toBeGreaterThan(2 * SPOT_RADIUS);
        }
      });
      expect(decoys).toEqual([0, 2, 3]);
    }
  });

  it('lets the weak spots from the second phase on drift at rank III, and is hit where they are', () => {
    const { anchors } = titanFor(2)!;
    const from = new Map<number, { x: number; y: number; time: number }>();
    let drifted = 0;
    solo(2, 3, ASLEEP, (v) => {
      for (const s of v.spots) {
        if (s.kind === 'decoy' || v.phase < DRIFT_PHASE) {
          expect([s.dx, s.dy]).toEqual([0, 0]);
          expect(anchors.some(([x, y]) => x === s.x && y === s.y)).toBe(true);
          continue;
        }
        const start = from.get(s.id);
        if (!start) from.set(s.id, { x: s.x, y: s.y, time: v.time });
        else {
          expect(Math.hypot(s.x - start.x, s.y - start.y)).toBeCloseTo(DRIFT_SPEED * (v.time - start.time), 6);
          drifted++;
        }
      }
    });
    expect(from.size).toBe(PHASE_SPOTS[1] + PHASE_SPOTS[2]);
    expect(drifted).toBeGreaterThan(100);

    const fight = createFight(titanFor(2)!, 2, 3);
    const view = fight.view();
    while (view.spots.filter((s) => s.kind === 'weak' && s.dx !== 0).length < 1) fight.update(1 / 60);
    for (let i = 0; i < 24; i++) fight.update(1 / 60);
    const spot = view.spots.find((s) => s.dx !== 0)!;
    // Just inside the reach of where it is now, and outside the reach of where it opened.
    const ahead = (SPOT_RADIUS - 0.005) / DRIFT_SPEED;
    expect(fight.tap(spot.x + spot.dx * ahead, spot.y + spot.dy * ahead)).toMatchObject({ id: spot.id, kind: 'weak' });
  });

  it('grades by the size of the ring', () => {
    expect([1, 0.999 + PERFECT_BAND, 1.001 - PERFECT_BAND].map(gradeFor)).toEqual(['PERFECT', 'PERFECT', 'PERFECT']);
    expect([1.13, 0.87, 1.29, 0.71].map(gradeFor)).toEqual(['GOOD', 'GOOD', 'GOOD', 'GOOD']);
    expect([1.31, 0.69, 2.6, 0].map(gradeFor)).toEqual(['GLANCE', 'GLANCE', 'GLANCE', 'GLANCE']);
  });

  it('answers a tap beside every spot with null and changes nothing', () => {
    const fight = createFight(titanFor(1)!, 1);
    fight.update(0.05);
    expect(fight.view().spots).toHaveLength(0);
    expect(fight.view().next).toHaveLength(1);
    const { x, y } = fight.view().next[0]!;
    expect(fight.tap(x, y)).toBeNull(); // still glowing
    while (fight.view().spots.length === 0) fight.update(1 / 60);
    const before = JSON.stringify(fight.view());
    expect(fight.tap(x + SPOT_RADIUS + 0.01, y)).toBeNull();
    expect(JSON.stringify(fight.view())).toBe(before);
    expect(fight.tap(x + SPOT_RADIUS - 0.01, y)).toMatchObject({ grade: 'GLANCE' });
    expect(fight.tap(x, y)).toBeNull(); // spent by its first tap
    expect(fight.view()).toMatchObject({ hp: TITAN_HP - 1, glance: 1 });
  });

  it('judges a late tap by the ring that was on the screen, within reason', () => {
    const grade = (late: number): string => {
      const fight = createFight(titanFor(1)!, 1);
      while (!(fight.view().spots[0] && fight.view().spots[0].ring < 0.86)) fight.update(1 / 240);
      const { x, y } = fight.view().spots[0]!;
      return fight.tap(x, y, late)!.grade;
    };
    expect(grade(0)).toBe('GOOD');
    expect(grade(0.05)).toBe('PERFECT');
    expect(grade(9)).toBe(grade(0.08));
  });

  it('rests between the phases', () => {
    const rests: number[] = [];
    let last = 0;
    solo(3, 1, ASLEEP, (v) => {
      if (v.rest > last) rests.push(v.phase);
      if (v.rest > 0) {
        expect(v.rest).toBeLessThanOrEqual(PHASE_REST);
        expect(v.spots.length + v.next.length).toBe(0);
      }
      last = v.rest;
    });
    expect(rests).toEqual([1, 2]);
  });

  it('knows when it can no longer be won', () => {
    let lost = Infinity;
    solo(1, 1, ASLEEP, (v) => {
      if (!v.winnable) lost = Math.min(lost, v.spent.length);
    });
    // 15 Perfect taps are needed, so the tenth miss decides it.
    expect(lost).toBe(SPOT_COUNT - Math.ceil(TITAN_HP / 3) + 1);
  });

  it('is the same fight for the same taps, whatever the frame rate', () => {
    for (const rank of RANKS) {
      const run = (dt = 1 / 240): FightView => {
        const rand = dice(rank);
        return solo(5, rank, { at: (_, perfect) => perfect + rand() * 0.1 - 0.05, greedy: rank === 2, dt });
      };
      expect(run()).toEqual(run());
      const slow = solo(5, rank, { ...ASLEEP, dt: 1 / 24 });
      expect(slow.time).toBeCloseTo(solo(5, rank, { ...ASLEEP, dt: 1 / 144 }).time, 9);
    }
  });

  it('does not close a ring behind a long hitch', () => {
    const fight = createFight(titanFor(1)!, 1);
    while (fight.view().spots.length === 0) fight.update(1 / 60);
    fight.update(5);
    expect(fight.view()).toMatchObject({ miss: 0 });
    expect(fight.view().spots).toHaveLength(1);
  });
});

/** An open workshop with these cracks at the first places and these ranks beaten there. */
const save = (tierCracks: number[], medals: number[] = [], more: Partial<SaveState> = {}): Partial<SaveState> => ({
  unlockedTier: Math.max(1, tierCracks.length), tierCracks,
  titan: { ...defaultTitan(), medals } as TitanSave, ...more,
});

const entry = (h: Harness, tier = 1) => h.engine.titan.view().titans[tier - 1]!;
const beat = (h: Harness, tier = 1): FightView => play(h.engine.titan.begin(tier)!, tier, { ...PERFECT, dt: 1 / 60 });

describe('waking', () => {
  it('sleeps for 24 cracks and wakes on the 25th, once', () => {
    const h = setup(save([24]));
    expect(entry(h)).toMatchObject({ state: 'asleep', rank: 0, nextRank: 1, cracksToWake: 1, fights: null });
    expect(h.engine.titan.begin(1)).toBeNull();
    crack(h);
    expect(h.of('titan-woke')).toEqual([{ type: 'titan-woke', tier: 1, rank: 1 }]);
    expect(entry(h)).toMatchObject({ state: 'awake', cracksToWake: 0, fights: 1 });
    crack(h);
    h.engine.flush();
    h.reload();
    crack(h);
    crack(h);
    expect(h.of('titan-woke')).toHaveLength(1);
  });

  it('hides the Titans of locked places and has none past the eighth', () => {
    const h = setup(save([0]));
    const { titans } = h.engine.titan.view();
    expect(titans.map((t) => t.state)).toEqual(['asleep', ...Array<string>(TITANS.length - 1).fill('hidden')]);
    for (let tier = 2; tier <= MAX_TIER + 4; tier++) expect(h.engine.titan.begin(tier)).toBeNull();
    expect(h.engine.titan.begin(0)).toBeNull();
    expect(h.engine.titan.begin(NaN)).toBeNull();
  });

  it('announces the places an old save is already past one crack at a time, never on the first', () => {
    const h = setup(save([400, 26, 120]));
    const told: number[] = [];
    for (let i = 0; i < 6; i++) {
      crack(h);
      told.push(h.of('titan-woke').length);
    }
    expect(told).toEqual([0, 1, 2, 3, 3, 3]);
    expect(h.of('titan-woke').map((e) => [e.tier, e.rank])).toEqual([[1, 1], [2, 1], [3, 1]]);
  });

  it('announces a higher rank once the one before it is beaten and the cracks are there', () => {
    const h = setup(save([99], [1]));
    expect(entry(h)).toMatchObject({ state: 'awake', nextRank: 2, cracksToWake: 1, fights: 1 });
    crack(h);
    expect(h.of('titan-woke')).toEqual([{ type: 'titan-woke', tier: 1, rank: 2 }]);
    expect(h.engine.state().titan.woken).toEqual([12]);

    const unbeaten = setup(save([99]));
    crack(unbeaten);
    crack(unbeaten);
    expect(unbeaten.of('titan-woke').map((e) => e.rank)).toEqual([1]);
  });

  it('gives no notice of a rank that has already been fought', () => {
    const h = setup(save([150]));
    beat(h);
    beat(h);
    expect(entry(h).rank).toBe(2);
    for (let i = 0; i < 3; i++) crack(h);
    expect(h.of('titan-woke')).toHaveLength(0);
  });
});

describe('ranks and rewards', () => {
  it('fights the ranks in order, each only once its cracks are there', () => {
    const h = setup(save([TITAN_WAKE[1] - 1]));
    expect(h.engine.titan.begin(1)!.view().rank).toBe(1);
    beat(h);
    expect(entry(h)).toMatchObject({ rank: 1, medal: 1, nextRank: 2, cracksToWake: 1, fights: 1, trophy: false });
    expect(h.engine.titan.begin(1)!.view().rank).toBe(1); // a replay
    crack(h);
    expect(h.engine.titan.begin(1)!.view().rank).toBe(2);

    const far = setup(save([1000]));
    expect(RANKS.map(() => beat(far).rank)).toEqual([1, 2, 3]);
    expect(entry(far)).toMatchObject({ rank: 3, nextRank: null, cracksToWake: 0, fights: 3, trophy: true });
  });

  it('gives the Titan Knuckle once, to whoever has beaten all eight', () => {
    const h = setup(save(Array.from({ length: 8 }, () => 60), [1, 1, 1, 1, 1, 1, 0, 1], { unlockedTier: 8 }));
    beat(h, 1);
    expect(h.stored().vault.owned.titanfist).toBeUndefined();
    beat(h, 7);
    expect(h.of('titan-result').at(-1)!.rewards).toContainEqual({ kind: 'skin', amount: 1, skin: 'titanfist' });
    expect(h.stored().vault.owned.titanfist).toBe(1);
    beat(h, 7);
    expect(h.stored().vault.owned.titanfist).toBe(1);
  });

  it('pays every rank once', () => {
    const h = setup(save([0, 300], [], { selectedTier: 2 }));
    const { keys } = h.engine.state().vault;
    const { gems } = h.engine.state();

    beat(h, 2);
    expect(h.of('titan-result').at(-1)).toEqual({
      type: 'titan-result', tier: 2, rank: 1, won: true, medal: 1, newMedal: true, score: 61,
      rewards: [{ kind: 'keys', amount: 3 }, { kind: 'coins', amount: expect.any(Number) }],
    });
    expect(h.of('vault-keys').at(-1)).toMatchObject({ amount: 3, source: 'titan', keys: keys + 3 });
    const coins = rankPrize(2, 1).rewards[1]!.amount;
    expect(h.of('payout').filter((e) => e.source === 'titan').at(-1)!.coins).toBe(coins);
    expect(coins).toBeGreaterThan(0);

    beat(h, 2);
    expect(h.of('titan-result').at(-1)!.rewards).toEqual([{ kind: 'gems', amount: 60 }]);
    expect(h.engine.state().gems).toBe(gems + 60);

    beat(h, 2);
    expect(h.of('titan-result').at(-1)!.rewards).toEqual([{ kind: 'keys', amount: 5 }]);
    expect(h.engine.state().vault.keys).toBe(keys + 8);

    beat(h, 2);
    expect(h.of('titan-result').at(-1)).toMatchObject({ rank: 3, won: true, medal: 3, newMedal: false, rewards: [] });
    expect(h.engine.state().vault.keys).toBe(keys + 8);
    expect(h.engine.state().gems).toBe(gems + 60);
    expect(entry(h, 2)).toMatchObject({ attempts: 4, best: 61 });

    // On disk already, without another save.
    h.reload();
    expect(entry(h, 2)).toMatchObject({ rank: 3, attempts: 4 });
    expect(h.engine.state().vault.keys).toBe(keys + 8);
  });

  it('adds exactly 5% to all coins for rank II and again for rank III, over all places', () => {
    const h = setup(save([300, 300]));
    const base = h.engine.coinMultiplier();
    const bonus = (): number => h.engine.coinMultiplier() / base;
    beat(h);
    expect(bonus()).toBe(1);
    beat(h);
    expect(bonus()).toBeCloseTo(1.05, 12);
    beat(h);
    expect(bonus()).toBeCloseTo(1.1, 12);
    beat(h);
    expect(bonus()).toBeCloseTo(1.1, 12);
    beat(h, 2);
    beat(h, 2);
    expect(bonus()).toBeCloseTo(1.15, 12);
    expect(h.engine.titan.view().coinBonus).toBe(0.15);
    expect(rankPrize(1, 1).coinBonus + rankPrize(1, 2).coinBonus + rankPrize(1, 3).coinBonus).toBeCloseTo(0.1, 12);
  });

  it('neither pays nor costs anything on a loss, and keeps the ranks already beaten', () => {
    const h = setup(save([300], [2]));
    const before = structuredClone(h.engine.state());
    play(h.engine.titan.begin(1)!, 1, { ...ASLEEP, dt: 1 / 30 });
    expect(h.of('titan-result')).toEqual([
      { type: 'titan-result', tier: 1, rank: 3, won: false, medal: 0, newMedal: false, score: 0, rewards: [] },
    ]);
    const after = h.engine.state();
    expect([after.gems, after.coins, after.vault.keys, after.chestsReady])
      .toEqual([before.gems, before.coins, before.vault.keys, before.chestsReady]);
    expect(entry(h)).toMatchObject({ rank: 2, attempts: 1, best: 0, fights: 3 });
  });

  it('lets a new fight take over from the last, which then pays nothing', () => {
    const h = setup(save([25]));
    const unseen = h.engine.titan.begin(1)!; // left before its first ring
    const left = h.engine.titan.begin(1)!;
    for (let i = 0; i < 90; i++) left.update(1 / 60);
    expect(entry(h).attempts).toBe(1);
    beat(h);
    expect(entry(h).attempts).toBe(2);
    const paid = h.of('titan-result').length;
    for (const fight of [unseen, left]) {
      const { time } = fight.view();
      fight.update(1);
      expect(fight.view().time).toBe(time);
      expect(fight.tap(0.5, 0.5)).toBeNull();
    }
    expect(h.of('titan-result')).toHaveLength(paid);
  });

  it('pays nothing into a workshop that was wiped during the fight', () => {
    const h = setup(save([25]));
    const fight = h.engine.titan.begin(1)!;
    h.engine.resetSave();
    play(fight, 1, { ...PERFECT, dt: 1 / 60 });
    expect(h.of('titan-result')).toHaveLength(0);
    expect(entry(h)).toMatchObject({ rank: 0, state: 'asleep' });
  });
});

describe('the save', () => {
  it('from before the Titans loads with nothing beaten, and plays', () => {
    const h = setup({ tierCracks: [60], titan: undefined });
    expect(h.engine.titan.view().coinBonus).toBe(0);
    expect(h.engine.state().titan).toEqual(defaultTitan());
    expect(entry(h)).toMatchObject({ state: 'awake', rank: 0, best: 0 });
    crack(h);
    expect(beat(h).done!.won).toBe(true);
    expect(h.stored().titan).toMatchObject({ woken: [11] });
    expect(h.stored().titan.medals[0]).toBe(1);
  });

  it('keeps only what it can read', () => {
    const woken = [11, 11, 83, 84, 80, 4, 1231, '12', null];
    const { titan } = sanitizeSave({ titan: { medals: [3, 9, -1, 'x'], best: [61.7], attempts: null, woken } });
    expect(titan.medals.slice(0, 4)).toEqual([3, 3, 0, 0]);
    expect(titan.medals).toHaveLength(MAX_TIER);
    expect(titan.best[0]).toBe(61);
    expect(titan.attempts).toEqual(Array(MAX_TIER).fill(0));
    expect(titan.woken).toEqual([11, 83]);
    for (const junk of [null, 7, 'x', []]) expect(sanitizeTitan(junk)).toEqual(defaultTitan());
  });
});

describe('a duel over a save', () => {
  const duel = (h: Harness, tier = 1, options = {}) => h.engine.titan.beginDuel(tier, options)!;

  it('pays the medal and its stars once', () => {
    const h = setup(save([300]));
    const { gems } = h.engine.state();
    const d = duel(h);
    expect(d.view()).toMatchObject({ tier: 1, stage: 1 });
    expect(d.paid()).toBeNull();
    playDuel(d, exact, 1 / 60);
    expect(d.paid()).toMatchObject({ newMedal: true, newStars: ['win', 'flames', 'clean'] });
    expect(entry(h)).toMatchObject({ rank: 1, attempts: 1, fights: 2, stars: 0b111 });
    expect(h.engine.state().gems).toBe(gems + 30);
    expect(h.of('titan-result').at(-1)).toMatchObject({ tier: 1, rank: 1, won: true, medal: 1, newMedal: true });

    const again = duel(h, 1, { stage: 1 });
    playDuel(again, exact, 1 / 60);
    expect(again.paid()).toEqual({ newMedal: false, newStars: [], rewards: [] });
    expect(h.engine.state().gems).toBe(gems + 30);

    // stage 2 pays gems of its own: one sum
    const second = duel(h);
    playDuel(second, exact, 1 / 60);
    expect(second.paid()!.rewards).toEqual([{ kind: 'gems', amount: 80 }]);
    h.reload();
    expect(entry(h)).toMatchObject({ rank: 2, attempts: 3, stars: 0b111_111 });
  });

  it('counts losses, goes on from the phase reached, and pays only a duel from the start', () => {
    const h = setup(save([300]));
    playDuel(duel(h), null, 1 / 60);
    playDuel(duel(h), null, 1 / 60);
    expect(entry(h)).toMatchObject({ losses: [2, 0, 0], goOn: [0, 0, 0], attempts: 2, rank: 0 });
    // answers well until the second phase, then puts the phone down
    const d = duel(h);
    const stop = new Error('phase 2');
    expect(() => playDuel(d, exact, 1 / 60, 400, (v) => { if (v.phase === 1) throw stop; })).toThrow(stop);
    playDuel(d, null, 1 / 60);
    expect(entry(h)).toMatchObject({ losses: [3, 0, 0], goOn: [1, 0, 0] });
    const on = duel(h, 1, { from: 2 }); // nobody may skip ahead
    expect(on.view().phase).toBe(1);
    playDuel(on, exact, 1 / 60);
    expect(on.view().done).toMatchObject({ won: true, counts: false });
    expect(on.paid()).toEqual({ newMedal: false, newStars: [], rewards: [] });
    expect(entry(h)).toMatchObject({ rank: 0, stars: 0, losses: [3, 0, 0] });
    playDuel(duel(h, 1, { slower: true }), exact, 1 / 60);
    expect(entry(h)).toMatchObject({ rank: 1, losses: [0, 0, 0], goOn: [0, 0, 0], stars: 0b111 });
  });

  it('lets nobody fight a stage that sleeps, and only the last one begun pays', () => {
    const h = setup(save([30]));
    expect(h.engine.titan.beginDuel(1, { stage: 2 })).toBeNull();
    expect(h.engine.titan.beginDuel(2)).toBeNull();
    expect(h.engine.titan.beginDuel(9)).toBeNull();
    const left = duel(h);
    left.update(0.05);
    expect(entry(h).attempts).toBe(0); // left during the entrance
    const d = duel(h);
    const { time } = left.view();
    left.update(1);
    expect(left.view().time).toBe(time);
    expect(left.press(0)).toBeNull();
    h.engine.resetSave();
    playDuel(d, exact, 1 / 60);
    expect(d.paid()).toBeNull();
    expect(h.of('titan-result')).toHaveLength(0);
  });
});

describe('two copies of one save', () => {
  it('join to the higher numbers and every star', () => {
    const a = { ...defaultTitan(), medals: [2, 0], best: [40, 9], stars: [starBit(1, 'win')], woken: [11] };
    const b = { ...defaultTitan(), medals: [1, 3], best: [60, 1], stars: [starBit(1, 'clean')], woken: [11, 23] };
    a.losses[lossAt(1, 3)] = 1;
    b.losses[lossAt(1, 3)] = 4;
    b.losses[lossAt(1, 2)] = 5; // b still loses at the stage a has beaten
    const m = mergeTitan(sanitizeTitan(a), sanitizeTitan(b));
    expect(m.medals.slice(0, 2)).toEqual([2, 3]);
    expect(m.best.slice(0, 2)).toEqual([60, 9]);
    expect(m.stars[0]).toBe(starBit(1, 'win') | starBit(1, 'clean'));
    expect(m.woken).toEqual([11, 23]);
    expect(m.losses.slice(0, 3)).toEqual([0, 0, 4]);
    expect(sanitizeTitan(m)).toEqual(m);
    expect(mergeTitan(a, a)).toMatchObject({ medals: a.medals, best: a.best });
  });

  it('from before the stars keep their medals and start with none', () => {
    const old = { medals: [3, 1], best: [61, 20], attempts: [9, 2], woken: [11, 12, 13] };
    expect(sanitizeTitan(old)).toMatchObject({ woken: [11, 12, 13] });
    expect(sanitizeTitan(old).medals.slice(0, 3)).toEqual([3, 1, 0]);
    expect(new Set(sanitizeTitan(old).stars)).toEqual(new Set([0]));
    expect(sanitizeTitan({ stars: [9999, -1], losses: 'x' }).stars.slice(0, 2)).toEqual([511, 0]);
  });
});

describe('the words at the end', () => {
  const result = (patch: Partial<FightResult>): FightResult => ({
    won: true, rank: 2, medal: 2, score: 50, perfect: 15, good: 0, glance: 0, miss: 0, fooled: 0, ...patch,
  });

  it('names the rank and says one plain thing', () => {
    expect(titanText(result({}))).toEqual({ headline: 'Rank II beaten', line: 'Flawless.' });
    expect(titanText(result({ good: 2 }))).toEqual({ headline: 'Rank II beaten', line: 'You never missed a spot.' });
    expect(titanText(result({ perfect: 12, good: 4, miss: 2 })).line).toBe('12 of 16 taps were Perfect.');
    expect(titanText(result({ won: false, medal: 0, miss: 3, fooled: 3 })))
      .toEqual({ headline: 'The Titan holds', line: 'Leave the false spots alone.' });
    expect(titanText(result({ won: false, medal: 0, miss: SPOT_COUNT })).line)
      .toBe('Tap each spot as its ring meets the edge.');
  });
});
