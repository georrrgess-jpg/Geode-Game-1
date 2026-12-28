import { describe, expect, it } from 'vitest';
import { MAX_TIER } from '../src/data/catalog';
import { sanitizeSave } from '../src/save/storage';
import type { SaveState } from '../src/shared/types';
import { minuteCoins, rankPrize, RANKS, REPLAYS_PAID, STAR_PRIZES, titanFor, TITANS, wakeAt } from '../src/titan/data';
import { DECKS } from '../src/titan/decks';
import type { DuelView } from '../src/titan/duel';
import { defaultTitan, lossAt, mergeTitan, sanitizeTitan, starBit } from '../src/titan/save';
import { exact, playDuel } from './duelBots';
import { aims } from '../src/game/aims';
import { defaultSave } from '../src/save/storage';
import { COMMON, crack, DAY, type Harness, setup } from './harness';

const TIERS = TITANS.map((t) => t.tier);

describe('the Titans', () => {
  it('has one for each of the first eight places, with a name and one plain sentence', () => {
    expect(TIERS).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    for (const { blurb } of TITANS) expect(blurb).toMatch(/^[A-Z][^\u2013\u2014-]*\.$/);
    for (const tier of [9, 10, 11, 12]) expect(titanFor(tier)).toBeUndefined();
  });

  it('tells the trick of each on its card without a dash', () => {
    for (const tier of TIERS) expect(DECKS.find((d) => d.tier === tier)!.trick).toMatch(/^[A-Z][^\u2013\u2014]*\.$/);
  });
});

/** An open workshop with these cracks at the first places and these stages beaten there. */
const save = (tierCracks: number[], medals: number[] = [], more: Partial<SaveState> = {}): Partial<SaveState> => ({
  unlockedTier: Math.max(1, tierCracks.length), tierCracks,
  titan: { ...defaultTitan(), medals } as SaveState['titan'], ...more,
});

/** Today's restless Titan has had its win: what is left is what a stage itself pays. */
const DAY0 = (() => { const d = new Date(1_750_000_000_000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
const quiet = (s: Partial<SaveState>, tier = 1): Partial<SaveState> =>
  ({ ...s, titan: { ...s.titan!, restlessDay: DAY0, restlessTier: tier, restlessPaid: 1, replays: REPLAYS_PAID } });

const entry = (h: Harness, tier = 1) => h.engine.titan.view().titans[tier - 1]!;
/** A duel without a mistake at the stage that is next. */
const beat = (h: Harness, tier = 1): DuelView => playDuel(h.engine.titan.beginDuel(tier)!, exact, 1 / 60);

describe('waking', () => {
  it('sleeps for 24 cracks and wakes on the 25th, once', () => {
    const h = setup(save([24]));
    expect(entry(h)).toMatchObject({ state: 'asleep', rank: 0, nextRank: 1, cracksToWake: 1, fights: null });
    expect(h.engine.titan.beginDuel(1)).toBeNull();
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
    for (let tier = 2; tier <= MAX_TIER + 4; tier++) expect(h.engine.titan.beginDuel(tier)).toBeNull();
    expect(h.engine.titan.beginDuel(0)).toBeNull();
    expect(h.engine.titan.beginDuel(NaN)).toBeNull();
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

describe('the late Titans sleep longer', () => {
  /** A save from before that: its Titan section has no `kept`. */
  const old = (cracks: number, medal = 1): Partial<SaveState> => {
    const s = save([0, 0, 0, 0, 0, 0, cracks], [0, 0, 0, 0, 0, 0, medal], { selectedTier: 7 });
    const titan: Partial<SaveState['titan']> = { ...s.titan! };
    delete titan.kept;
    return { ...s, titan: titan as SaveState['titan'] };
  };

  it('wakes at 25, 300 and 900 rocks from the sixth place on, and as before until there', () => {
    expect(TIERS.map((t) => wakeAt(t).join())).toEqual([...Array<string>(5).fill('25,100,300'), ...Array<string>(3).fill('25,300,900')]);
    const h = setup(save([0, 0, 0, 0, 0, 299], [0, 0, 0, 0, 0, 1], { selectedTier: 6 }));
    expect(entry(h, 6)).toMatchObject({ nextRank: 2, cracksToWake: 1, fights: 1 });
    crack(h);
    expect(h.of('titan-woke')).toEqual([{ type: 'titan-woke', tier: 6, rank: 2 }]);
    beat(h, 6);
    expect(entry(h, 6)).toMatchObject({ nextRank: 3, cracksToWake: 600 });
  });

  it('what an old save had awake stays awake, now and after every later start', () => {
    const h = setup(old(150));
    expect(entry(h, 7)).toMatchObject({ nextRank: 2, cracksToWake: 0, fights: 2 });
    h.engine.flush();
    h.reload();
    h.reload();
    expect(entry(h, 7)).toMatchObject({ cracksToWake: 0, fights: 2 });
    beat(h, 7);
    expect(entry(h, 7)).toMatchObject({ rank: 2, nextRank: 3, cracksToWake: 750 }); // this one had never been awake

    const far = setup(old(400));
    beat(far, 7);
    expect(entry(far, 7)).toMatchObject({ nextRank: 3, cracksToWake: 0, fights: 3 });
    const won = setup(old(320, 3));
    expect(entry(won, 7)).toMatchObject({ rank: 3, trophy: true, fights: 3 });
  });

  it('keeps nothing that slept, and nothing in a game begun since', () => {
    expect(entry(setup(old(99)), 7)).toMatchObject({ nextRank: 2, cracksToWake: 201 });
    const h = setup(save([0, 0, 0, 0, 0, 0, 98], [0, 0, 0, 0, 0, 0, 1], { selectedTier: 7 }));
    for (let i = 0; i < 4; i++) crack(h);
    h.engine.flush();
    h.reload();
    expect(h.stored().titan.kept).toEqual([]);
    expect(entry(h, 7)).toMatchObject({ nextRank: 2, cracksToWake: 198, fights: 1 });
  });

  it('counts for the long aim, for two tabs and for junk', () => {
    const cracks = [900, 900, 900, 900, 900, 150, 350];
    const titan = sanitizeTitan({ medals: [3, 3, 3, 3, 3, 1, 1] }, cracks);
    expect(titan.kept).toEqual([62, 72, 73]);
    const all = aims({ ...defaultSave(), unlockedTier: 8, tierCracks: [...cracks, 10, 0], titan });
    expect(all.filter((a) => a.kind === 'titan').map((a) => a.id)).toEqual(['beat-6-2', 'beat-7-2', 'wake-8-1']);
    const other = { ...defaultTitan(), kept: [82] };
    expect(mergeTitan(titan, other).kept).toEqual([62, 72, 73, 82]);
    expect(sanitizeTitan({ kept: ['x', 72, 72, 104, -1] }, cracks).kept).toEqual([72]);
    expect(sanitizeTitan(undefined, [0, 0, 0, 0, 0, 100]).kept).toEqual([62]);
  });
});

describe('ranks and rewards', () => {
  it('fights the ranks in order, each only once its cracks are there', () => {
    const h = setup(save([wakeAt(1)[1] - 1]));
    expect(h.engine.titan.beginDuel(1)!.view().stage).toBe(1);
    beat(h);
    expect(entry(h)).toMatchObject({ rank: 1, medal: 1, nextRank: 2, cracksToWake: 1, fights: 1, trophy: false });
    expect(h.engine.titan.beginDuel(1)!.view().stage).toBe(1); // a replay
    crack(h);
    expect(h.engine.titan.beginDuel(1)!.view().stage).toBe(2);

    const far = setup(save([1000]));
    expect(RANKS.map(() => beat(far).stage)).toEqual([1, 2, 3]);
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
    const h = setup(quiet(save([0, 300], [], { selectedTier: 2 }), 2));
    const { keys } = h.engine.state().vault;
    const { gems } = h.engine.state();

    beat(h, 2);
    expect(h.of('titan-result').at(-1)).toEqual({
      type: 'titan-result', tier: 2, rank: 1, won: true, medal: 1, newMedal: true, score: expect.any(Number),
      // three stars of 10 gems come with a clean win
      rewards: [{ kind: 'keys', amount: 3 }, { kind: 'coins', amount: expect.any(Number) }, { kind: 'gems', amount: 30 }],
    });
    expect(h.of('vault-keys').at(-1)).toMatchObject({ amount: 3, source: 'titan', keys: keys + 3 });
    const coins = rankPrize(2, 1).rewards[1]!.amount;
    expect(h.of('payout').filter((e) => e.source === 'titan').at(-1)!.coins).toBe(coins);
    expect(coins).toBeGreaterThan(0);

    beat(h, 2);
    expect(h.of('titan-result').at(-1)!.rewards).toEqual([{ kind: 'gems', amount: 90 }]);
    expect(h.engine.state().gems).toBe(gems + 120);

    beat(h, 2);
    expect(h.of('titan-result').at(-1)!.rewards).toEqual([{ kind: 'keys', amount: 5 }, { kind: 'gems', amount: 30 }]);
    expect(h.engine.state().vault.keys).toBe(keys + 8);

    beat(h, 2);
    expect(h.of('titan-result').at(-1)).toMatchObject({ rank: 3, won: true, medal: 3, newMedal: false, rewards: [] });
    expect(h.engine.state().vault.keys).toBe(keys + 8);
    expect(h.engine.state().gems).toBe(gems + 150);
    expect(entry(h, 2)).toMatchObject({ attempts: 4, best: expect.any(Number) });
    expect(entry(h, 2).best).toBeGreaterThan(50);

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
    playDuel(h.engine.titan.beginDuel(1)!, null, 1 / 30);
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
    const unseen = h.engine.titan.beginDuel(1)!; // left during its entrance
    const left = h.engine.titan.beginDuel(1)!;
    for (let i = 0; i < 200; i++) left.update(1 / 60);
    expect(entry(h).attempts).toBe(1);
    beat(h);
    expect(entry(h).attempts).toBe(2);
    const paid = h.of('titan-result').length;
    for (const duel of [unseen, left]) {
      const { time } = duel.view();
      duel.update(0.1);
      expect(duel.view().time).toBe(time);
      expect(duel.press(time)).toBeNull();
    }
    expect(h.of('titan-result')).toHaveLength(paid);
  });

  it('pays nothing into a workshop that was wiped during the fight', () => {
    const h = setup(save([25]));
    const duel = h.engine.titan.beginDuel(1)!;
    h.engine.resetSave();
    playDuel(duel, exact, 1 / 60);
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
    const h = setup(quiet(save([300])));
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
    expect(again.paid()).toEqual({ newMedal: false, newStars: [], rewards: [], restless: false, record: { time: expect.any(Number), mark: 3, before: expect.any(Number), isBest: expect.any(Boolean) }, dry: true });
    expect(h.engine.state().gems).toBe(gems + 30);

    // stage 2 pays gems of its own: one sum
    const second = duel(h);
    playDuel(second, exact, 1 / 60);
    expect(second.paid()!.rewards).toEqual([{ kind: 'gems', amount: 80 }]);
    h.reload();
    expect(entry(h)).toMatchObject({ rank: 2, attempts: 3, stars: 0b111_111 });
  });

  it('counts losses, goes on from the phase reached for the medal and its prize, and gives stars only to a whole duel', () => {
    const h = setup(quiet(save([300])));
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
    expect(on.paid()).toEqual({ newMedal: true, newStars: [], rewards: rankPrize(1, 1).rewards, restless: false, record: null, dry: false });
    expect(entry(h)).toMatchObject({ rank: 1, stars: 0, losses: [0, 0, 0], goOn: [0, 0, 0], best: 0 });
    // the prize once, the stars still to be won
    const again = duel(h, 1, { stage: 1, slower: true });
    playDuel(again, exact, 1 / 60);
    expect(again.paid()).toMatchObject({ newMedal: false, rewards: [{ kind: 'gems', amount: 30 }] });
    expect(entry(h)).toMatchObject({ rank: 1, losses: [0, 0, 0], goOn: [0, 0, 0], stars: 0b111 });
  });

  for (const way of ['erased', 'replaced'] as const) {
    it(`forgets how far a duel got when the save is ${way}`, () => {
      const h = setup(quiet(save([300])));
      const d = duel(h);
      const stop = new Error('phase 2');
      expect(() => playDuel(d, exact, 1 / 60, 400, (v) => { if (v.phase === 1) throw stop; })).toThrow(stop);
      playDuel(d, null, 1 / 60);
      expect(entry(h).goOn).toEqual([1, 0, 0]);
      if (way === 'erased') h.engine.resetSave();
      else h.engine.loadSave({ ...h.stored(), titan: { ...h.stored().titan, losses: h.stored().titan.losses.map(() => 0) } });
      expect(entry(h).goOn).toEqual([0, 0, 0]);
      if (way === 'replaced') expect(duel(h, 1, { from: 1 }).view().phase).toBe(0);
    });
  }

  it('pays and counts nothing into a save that was loaded during the duel', () => {
    const h = setup(quiet(save([300])));
    const d = duel(h);
    h.engine.loadSave(h.stored());
    const before = structuredClone(h.engine.state().titan);
    expect(playDuel(d, exact, 1 / 60).done!.won).toBe(true);
    expect(d.paid()).toBeNull();
    expect(h.of('titan-result')).toHaveLength(0);
    expect(h.engine.state().titan).toEqual(before);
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

describe('the restless Titan', () => {
  const day = (h: Harness) => h.engine.titan.view().restless!;
  const coinsOf = (h: Harness): number => h.of('titan-result').at(-1)!.rewards.filter((r) => r.kind === 'coins').reduce((n, r) => n + r.amount, 0);
  const all = (): Partial<SaveState> => save(Array(8).fill(300), Array(8).fill(1));

  it('is another one every day, always one that is awake, and one alone stays', () => {
    const h = setup(all());
    const seen: number[] = [];
    for (let i = 0; i < 40; i++) {
      const { tier } = day(h);
      expect(entry(h, tier).fights).not.toBeNull();
      expect(tier).not.toBe(seen.at(-1));
      expect(day(h).tier).toBe(tier);
      seen.push(tier);
      crack(h); // writes it down
      h.clock += DAY;
    }
    expect(new Set(seen).size).toBe(8);
    const one = setup(save([25]));
    expect(day(one).tier).toBe(1);
    one.clock += DAY;
    expect(day(one).tier).toBe(1);
    expect(setup(save([3])).engine.titan.view().restless).toBeNull();
    one.clock = NaN;
    expect(one.engine.titan.view().restless).toBeNull();
  });

  it('stays the same when another one wakes during the day', () => {
    const h = setup(save([300, 24], [1], { selectedTier: 2 }));
    crack(h);
    expect(entry(h, 2).fights).toBe(1);
    const { tier } = day(h);
    for (let i = 0; i < 5; i++) crack(h);
    h.reload();
    expect(day(h).tier).toBe(tier);
  });

  it('pays three minutes once a day, and one minute for three other wins', () => {
    const h = setup(save([300, 300], [3, 3]));
    const { tier } = day(h);
    const other = 3 - tier;
    const [three, one] = [minuteCoins(3, 2).amount, minuteCoins(1, 2).amount];
    expect(day(h)).toMatchObject({ done: false, coins: three });
    beat(h, tier);
    expect(coinsOf(h)).toBe(three);
    expect(day(h).done).toBe(true);
    h.reload();
    for (let i = 0; i < REPLAYS_PAID; i++) {
      beat(h, i % 2 ? tier : other);
      expect(coinsOf(h)).toBe(one);
    }
    const last = h.engine.titan.beginDuel(other)!;
    playDuel(last, exact, 1 / 60);
    expect(last.paid()).toMatchObject({ dry: true, restless: false });
    expect(coinsOf(h)).toBe(0);
    h.clock += DAY;
    expect(day(h)).toMatchObject({ tier: other, done: false });
    beat(h, other);
    expect(coinsOf(h)).toBe(three);
  });

  it('is paid beside the first win, never instead of it, and nothing for a loss', () => {
    const h = setup(save([25]));
    playDuel(h.engine.titan.beginDuel(1)!, null, 1 / 30);
    expect(day(h).done).toBe(false);
    beat(h);
    expect(coinsOf(h)).toBe(minuteCoins(3, 1).amount + rankPrize(1, 1).rewards.find((r) => r.kind === 'coins')!.amount);
  });

  it('does not start again with a clock set back by a day', () => {
    const h = setup(save([300, 300], [3, 3]));
    beat(h, day(h).tier);
    h.clock -= DAY;
    expect(day(h).done).toBe(true);
    h.clock -= 5 * DAY; // a wrong clock put right does not lock the days until then
    expect(day(h).done).toBe(false);
  });

  it('joins with another copy: the later day, and what either was paid', () => {
    const a = { ...defaultTitan(), restlessDay: '2026-03-02', restlessTier: 4, restlessPaid: 1, replays: 1 };
    const b = { ...defaultTitan(), restlessDay: '2026-03-02', restlessTier: 4, replays: 3 };
    for (const m of [mergeTitan(a, b), mergeTitan(b, a)]) expect(m).toMatchObject({ restlessTier: 4, restlessPaid: 1, replays: 3 });
    const next = { ...defaultTitan(), restlessDay: '2026-03-03', restlessTier: 6 };
    for (const m of [mergeTitan(a, next), mergeTitan(next, a)]) {
      expect(m).toMatchObject({ restlessDay: '2026-03-03', restlessTier: 6, restlessPaid: 0, replays: 0 });
    }
    expect(sanitizeTitan({ restlessDay: 'soon', restlessTier: 3, restlessPaid: 1 })).toEqual(defaultTitan());
    expect(sanitizeTitan({ restlessDay: '2026-13-41', starChest: 7, replays: -2 })).toMatchObject({ restlessDay: '', starChest: 1, replays: 0 });
  });
});

describe('stars over all Titans', () => {
  const FULL = 0b111_111_111;
  const stars = (n: number): Partial<SaveState> => {
    const s = quiet(save(Array(8).fill(300), Array(8).fill(3)), 8);
    s.titan!.stars = Array.from({ length: 9 }, (_, i) => (i < n ? FULL : 0));
    return s;
  };
  const chests = (h: Harness): number => h.engine.state().chestsReady;

  it('pay one chest with the star that makes 24', () => {
    const s = stars(2);
    s.titan!.stars[2] = 0b000_111_000; // 21: a clean win at stage 3 brings the last three
    const h = setup(s);
    expect(h.engine.titan.view()).toMatchObject({ stars: 21, chestWaits: false });
    expect(h.engine.titan.takeChest()).toBe(false);
    const before = chests(h);
    beat(h, 3);
    expect(h.engine.titan.view()).toMatchObject({ stars: STAR_PRIZES[0], chestWaits: false });
    expect(h.of('titan-result').at(-1)!.rewards).toContainEqual({ kind: 'chest', amount: 1 });
    expect(chests(h)).toBe(before + 1);
    beat(h, 4);
    expect(chests(h)).toBe(before + 1);
    expect(h.engine.titan.takeChest()).toBe(false);
  });

  it('that only two joined copies make 24 of leave the chest to be taken, once', () => {
    const a = sanitizeTitan({ stars: [FULL, 0b111_111] });
    const b = sanitizeTitan({ stars: [0, 0, FULL] });
    const h = setup({ ...stars(0), titan: { ...mergeTitan(a, b), medals: Array(9).fill(3) as number[] } }, COMMON);
    expect(h.engine.titan.view()).toMatchObject({ stars: 24, chestWaits: true });
    const before = chests(h);
    expect(h.engine.titan.takeChest()).toBe(true);
    expect(h.engine.titan.takeChest()).toBe(false);
    h.reload();
    expect(h.engine.titan.view().chestWaits).toBe(false);
    expect(chests(h)).toBe(before + 1);
    expect(h.of('titan-stars')).toHaveLength(1);
    // the copy that has not had it does not bring it back
    const joined = mergeTitan(sanitizeTitan(h.stored().titan), a);
    expect(joined.starChest).toBe(1);
    expect(mergeTitan(a, sanitizeTitan(h.stored().titan)).starChest).toBe(1);
  });
});
