import { blankBuddies, EGG_ROCKS } from '../src/buddy/save';
import { OLD_FORMS } from '../src/buddy/roster';
import { CRYSTALS, MAX_TIER } from '../src/data/catalog';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { goalFor, targetBeforeV7, type PinnedGoal } from '../src/data/rewards';
import { CHEST_EVERY, FEVER_EVERY, xpForLevel } from '../src/game/balance';
import { SAVE_KEY, createStorage, defaultSave, sanitizeSave } from '../src/save/storage';
import type { SaveState } from '../src/shared/types';
import { createEngine } from '../src/game/engine';

const NOW = 1_750_000_000_000;

function mapBackend(initial?: string) {
  const data = new Map<string, string>();
  if (initial !== undefined) data.set(SAVE_KEY, initial);
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

const throwing = () => {
  const fail = (): never => {
    throw new Error('SecurityError: storage is not available');
  };
  return { getItem: fail, setItem: fail, removeItem: fail };
};

const rich = (): SaveState => ({
  ...defaultSave(NOW - 5_000),
  coins: 1234, gems: 56, lifetimeCoins: 9999, hammerLevel: 7, luckLevel: 3, chiselLevel: 2,
  unlockedTier: 4, selectedTier: 3, artisanLevel: 5, artisanXp: 12, tierCracks: [31, 4, 2, ...Array(MAX_TIER - 3).fill(0)],
  discovered: { 'chalk-quartz': 3, 'dawn-star': 1 }, shelfClaimed: [1], ownedHammers: ['magnet', 'cosmic'],
  equippedHammer: 'cosmic', totalShards: 2, totalCracks: 37, rockCount: 38, feverCharge: 7,
  muted: true, music: false, claimedLevels: [2, 3, 5], nextGoalIndex: 6,
  goals: [{ index: 3, tier: 4, progress: 1, target: 7 }, { index: 4, tier: 4, progress: 3, target: 7 }, { index: 5, tier: 2, progress: 0, target: 40 }] as PinnedGoal[],
  chestCharge: 11, chestsReady: 2, boostCracks: 14, dailyLast: '2025-06-14', dailyCount: 9, tutorial: 3,
  tips: ['recut', 'fever'], musicVol: 0.25, sfxVol: 0, haptics: false,
  buddies: {
    ...blankBuddies(), owned: { pip: { rocks: 120, seen: true }, golem: { rocks: 3, seen: false } }, lead: 'golem', helpers: ['pip'],
    eggs: [{ n: 3, kind: 'place', holds: 'sprite', rocks: 12, need: EGG_ROCKS, from: 'shelf-1' }],
    meter: 40, laid: 3, sinceEpic: 1, seed: 77, given: ['first', 'shelf-1'], firstDone: true,
  },
  forge: { cosmic: 2 }, chapters: { 1: 3 }, roadExtra: { paid: [42, 44], late: [44], given: [], past: 7 },
});

/** A save written by v1: every v1 field, none of the v2 ones. */
const v1Save = () => ({
  version: 2, coins: 5321, gems: 140, lifetimeCoins: 90_000, hammerLevel: 12, luckLevel: 6, chiselLevel: 4,
  unlockedTier: 4, selectedTier: 4, artisanLevel: 11, artisanXp: 30, tierCracks: [80, 40, 20, 9, 0, 0, 0, 0],
  discovered: { 'chalk-quartz': 12, 'royal-amethyst': 2 }, shelfClaimed: [1], ownedHammers: ['magnet'],
  equippedHammer: 'magnet', totalShards: 1, totalCracks: 149, rockCount: 160, feverCharge: 4, muted: false,
  music: true, lastSeen: NOW - 60_000,
});

afterEach(() => vi.unstubAllGlobals());

describe('sanitizeSave', () => {
  it('keeps a valid save exactly as it is', () => {
    expect(sanitizeSave(rich(), NOW)).toEqual(rich());
  });

  it('writes down once the shards earned before they got dearer', () => {
    const { shardFloor: _, ...old } = { ...rich(), lifetimeCoins: 4e11 };
    expect(sanitizeSave(old, NOW).shardFloor).toBe(13);
    expect(sanitizeSave({ ...old, lifetimeCoins: 13_000_000 }, NOW).shardFloor).toBe(1);
    expect(sanitizeSave({ ...old, shardFloor: 2 }, NOW).shardFloor).toBe(2);
    // the second time, with version 8: 30^4 x 16M coins were 30 shards in version 7 and stay 30
    const { forge: _forge, ...seven } = { ...old, shardFloor: 2, lifetimeCoins: 30 ** 4 * 16_000_000 };
    expect(sanitizeSave(seven, NOW).shardFloor).toBe(30);
    expect(sanitizeSave(sanitizeSave(seven, NOW), NOW).shardFloor).toBe(30);
  });

  it.each([undefined, null, 0, 'junk', true, [], [1, 2]])('returns defaults for %j', (raw) => {
    expect(sanitizeSave(raw, NOW)).toEqual(defaultSave(NOW));
  });

  it('fills every missing field', () => {
    expect(sanitizeSave({}, NOW)).toEqual(defaultSave(NOW));
    // Coins are progress, so this player is not sent to the tutorial.
    expect(sanitizeSave({ coins: 80 }, NOW)).toEqual({ ...defaultSave(NOW), coins: 80, tutorial: 99 });
  });

  it('clamps NaN, negative, infinite and wrong-typed numbers', () => {
    const s = sanitizeSave(
      {
        coins: -50, gems: Number.NaN, lifetimeCoins: '1000', hammerLevel: 0, luckLevel: -3, chiselLevel: -1,
        unlockedTier: 99, selectedTier: -2, artisanLevel: Number.POSITIVE_INFINITY, artisanXp: -9,
        totalShards: null, totalCracks: {}, rockCount: 4.9, feverCharge: 500, muted: 'yes', music: 0,
      },
      NOW,
    );
    expect(s).toEqual({ ...defaultSave(NOW), unlockedTier: MAX_TIER, rockCount: 4, feverCharge: FEVER_EVERY, tutorial: 99 });
  });

  it('keeps levels finite and XP inside the current level', () => {
    const s = sanitizeSave({ hammerLevel: 1e12, artisanLevel: 2, artisanXp: 1e12 }, NOW);
    expect(s.hammerLevel).toBeLessThanOrEqual(999);
    expect(s.artisanXp).toBe(xpForLevel(2) - 1);
  });

  it('never selects a tier above the unlocked one', () => {
    expect(sanitizeSave({ unlockedTier: 2, selectedTier: 7 }, NOW).selectedTier).toBe(2);
  });

  it('keeps one tierCracks entry per place', () => {
    expect(sanitizeSave({ tierCracks: [5, -1, 'x', null, 2.7] }, NOW).tierCracks).toEqual([5, 0, 0, 0, 2, ...Array(MAX_TIER - 5).fill(0)]);
    expect(sanitizeSave({ tierCracks: Array(20).fill(3) }, NOW).tierCracks).toEqual(Array(MAX_TIER).fill(3));
    expect(sanitizeSave({ tierCracks: 'no' }, NOW).tierCracks).toEqual(Array(MAX_TIER).fill(0));
  });

  it('loads a finished save from before the ninth place and loses nothing', () => {
    const eight = Array.from({ length: 8 }, (_, i) => i + 1);
    const old = {
      ...defaultSave(NOW), coins: 3e12, gems: 900, unlockedTier: 8, selectedTier: 8, tutorial: 99,
      tierCracks: eight.map((n) => n * 100), shelfClaimed: eight,
      discovered: Object.fromEntries(CRYSTALS.filter((c) => c.tier <= 8).map((c) => [c.id, c.slot + 1])),
      titan: { medals: [3, 3, 2, 2, 1, 1, 0, 0], best: eight, attempts: eight, woken: [11, 82] },
    };
    const s = sanitizeSave(JSON.parse(JSON.stringify(old)), NOW);
    const rest = Array(MAX_TIER - 8).fill(0);
    expect(s).toEqual({
      ...old, tierCracks: [...old.tierCracks, ...rest],
      titan: { ...defaultSave(NOW).titan, medals: [...old.titan.medals, ...rest], best: [...eight, ...rest], attempts: [...eight, ...rest], woken: [11, 82],
        kept: [62, 63, 72, 73, 82, 83] }, // awake after 100 and 300 rocks, as it was then
    });
    expect(Object.keys(s.discovered)).toHaveLength(48);
  });

  it('drops unknown and duplicate ids', () => {
    const s = sanitizeSave(
      JSON.parse(
        '{"discovered":{"chalk-quartz":2,"fake-gem":4,"__proto__":9,"constructor":1,"dawn-star":-1,"dew-prism":"2"},' +
          '"shelfClaimed":[1,1,0,99,2.5,"3",4],"ownedHammers":["magnet","magnet","excalibur",7]}',
      ),
      NOW,
    );
    expect(s.discovered).toEqual({ 'chalk-quartz': 2 });
    expect(Object.getPrototypeOf(s.discovered)).toBe(Object.prototype);
    expect(s.shelfClaimed).toEqual([1, 4]);
    expect(s.ownedHammers).toEqual(['magnet']);
  });

  it('only equips an owned hammer', () => {
    expect(sanitizeSave({ equippedHammer: 'cosmic' }, NOW).equippedHammer).toBe('standard');
    expect(sanitizeSave({ equippedHammer: 'cosmic', ownedHammers: ['cosmic'] }, NOW).equippedHammer).toBe('cosmic');
  });

  it('preserves a past lastSeen and never allows the future', () => {
    expect(sanitizeSave({ lastSeen: NOW - 7_200_000 }, NOW).lastSeen).toBe(NOW - 7_200_000);
    for (const lastSeen of [NOW + 1e9, -4, 0, Number.NaN, 'yesterday', undefined]) {
      expect(sanitizeSave({ lastSeen }, NOW).lastSeen).toBe(NOW);
    }
  });
});

describe('v2 fields', () => {
  it('loads a v1 save with its progress intact and no tutorial', () => {
    const old = v1Save();
    const s = sanitizeSave(old, NOW);
    // it has started over once, so every friend of the old Buddy upgrade is there
    expect(Object.keys(s.buddies.owned)).toEqual(OLD_FORMS.map((f) => f.id));
    expect(s).toEqual({ ...defaultSave(NOW), ...old, buddies: s.buddies, tierCracks: [...old.tierCracks, ...Array(MAX_TIER - 8).fill(0)], tutorial: 99 });
    expect(createStorage(mapBackend(JSON.stringify(old))).load()).toMatchObject({ coins: 5321, tutorial: 99 });
  });

  it('still teaches a player who never cracked anything', () => {
    expect(sanitizeSave({ rockCount: 1, muted: true }, NOW).tutorial).toBe(0);
    expect(sanitizeSave({ totalCracks: 1 }, NOW).tutorial).toBe(99);
    expect(sanitizeSave({ totalCracks: 1, tutorial: 2 }, NOW).tutorial).toBe(2);
  });

  it('cleans up the Level Road, tips and volumes', () => {
    const s = sanitizeSave(
      {
        claimedLevels: [5, 2, 2, 1, -3, 2.5, '4', 1e9, null], tips: ['fever', 'fever', '', 7, 'x'.repeat(80)],
        musicVol: 3, sfxVol: -1, haptics: 'no', tutorial: 500,
      },
      NOW,
    );
    expect(s.claimedLevels).toEqual([2, 5]);
    expect(s.tips).toEqual(['fever']);
    expect([s.musicVol, s.sfxVol, s.haptics, s.tutorial]).toEqual([1, 0, true, 99]);
    expect(sanitizeSave({ musicVol: Number.NaN, sfxVol: 'loud' }, NOW)).toMatchObject({ musicVol: 0.8, sfxVol: 1 });
  });

  it('keeps only usable goals, at most three, and never reuses a goal number', () => {
    const s = sanitizeSave(
      {
        nextGoalIndex: 1,
        goals: [
          null, { index: 'a' }, { index: 7, tier: 99, progress: 1e9 }, { index: 7, tier: 1, progress: 0 },
          { index: 1, tier: 1, progress: -4 }, { index: 2 }, { index: 9 },
        ],
      },
      NOW,
    );
    expect(s.goals.map((g) => g.index)).toEqual([7, 1, 2]);
    const before = targetBeforeV7(7, 1);
    expect(s.goals[0]).toEqual({ index: 7, tier: MAX_TIER, progress: before, target: before });
    expect(s.goals[1]).toEqual({ index: 1, tier: 1, progress: 0, target: 3 });
    expect(s.nextGoalIndex).toBe(8);
    expect(sanitizeSave({ goals: 'none' }, NOW).goals).toEqual([]);
  });

  it('keeps the goals of a v6 save as near to done as they were', () => {
    const lap = (n: number, slot: number): number => 3 + n * 12 + slot;
    const worth = 5_000;
    // "Earn 3,000,000 coins" and "Hit 8 Jackpots", both finished, and one Jackpot short of the same goal
    const goals = [
      { index: lap(4, 8), tier: 3, progress: 3_000_000, worth }, { index: lap(5, 4), tier: 3, progress: 8 },
      { index: lap(9, 4), tier: 3, progress: 7 },
    ];
    const s = sanitizeSave({ version: 2, tutorial: 99, totalCracks: 500, unlockedTier: 3, goals }, NOW);
    expect(s.goals.map((g) => g.progress)).toEqual([3_000_000, 8, 7]);
    const engine = createEngine({ storage: createStorage(mapBackend(JSON.stringify(s))), rng: () => 0.5, now: () => NOW });
    expect(engine.goals().map((g) => [g.def.title, g.done])).toEqual([
      ['Earn 3,000,000 coins', true], ['Hit 8 Jackpots', true], ['Hit 8 Jackpots', false],
    ]);
    // out of the lesson an ordinary one is paid as the game begins; a big one waits to be collected, and the unfinished one stays
    const gems = engine.state().gems;
    engine.setPaused(false);
    engine.update(1 / 30);
    expect(engine.goals().map((g) => g.done)).toEqual([false, true, false]);
    expect(engine.goals()[1]!.def.big).toBe(true);
    expect(engine.claimGoal(1)).not.toBeNull();
    expect(engine.state().gems).toBeGreaterThan(gems);
    expect(engine.goals()[2]).toMatchObject({ progress: 7, def: { title: 'Hit 8 Jackpots' } });
    expect(engine.goals().some((g) => g.done)).toBe(false);
    // every finished goal of the first twenty laps, at any place
    for (let index = 0; index < 243; index++) {
      const progress = targetBeforeV7(index, worth);
      const [goal] = sanitizeSave({ goals: [{ index, tier: 3, progress, worth }] }, NOW).goals as PinnedGoal[];
      expect(goal!.progress, `goal ${index}`).toBeGreaterThanOrEqual(goalFor(index, 3, worth, worth, goal!.target).target);
    }
  });

  it('keeps the smaller target of a goal from version 7 for good, and a new one its own', () => {
    let save = sanitizeSave({ goals: [{ index: 3, tier: 3, progress: 2 }, { index: 15, tier: 3, progress: 4, target: 5 }, { index: 7, tier: 3, progress: 1, target: 5 }] }, NOW);
    for (let i = 0; i < 3; i++) save = sanitizeSave(JSON.parse(JSON.stringify(save)), NOW);
    expect(save.goals).toEqual([
      { index: 3, tier: 3, progress: 2, target: 3 }, { index: 15, tier: 3, progress: 4, target: 5 }, { index: 7, tier: 3, progress: 1, target: 5 },
    ]);
  });

  it('gives every chest earned before version 8 the key it was promised, and one free cut to who never cut', () => {
    const old = sanitizeSave({ chestsReady: 3, chestCharge: 20 }, NOW);
    expect(old).toMatchObject({ chestsReady: 3, chestKeys: 3, chestKey: true, chestDry: 0, freeCut: true, fortuneStar: 0 });
    expect(sanitizeSave({ chestsReady: 0, chestCharge: 0 }, NOW)).toMatchObject({ chestKeys: 0, chestKey: false });
    expect(sanitizeSave({ records: { bestRecut: 900 } }, NOW).freeCut).toBe(false);
    expect(sanitizeSave({ discovered: { 'dawn-star': 1 } }, NOW).freeCut).toBe(false);
    expect(sanitizeSave({ chestsReady: 1, chestKeys: 9, chestKey: 'x', chestDry: 9, freeCut: 'yes', fortuneStar: 99 }, NOW))
      .toMatchObject({ chestKeys: 1, chestKey: false, chestDry: 3, freeCut: false, fortuneStar: 10 });
  });

  it('bounds the chest, boost and daily fields', () => {
    const s = sanitizeSave(
      { chestCharge: 500, chestsReady: -2, boostCracks: 1e12, dailyLast: 'yesterday', dailyCount: 3.7 },
      NOW,
    );
    expect([s.chestCharge, s.chestsReady, s.boostCracks, s.dailyLast, s.dailyCount]).toEqual([CHEST_EVERY - 1, 0, 100_000, '', 3]);
  });
});

describe('saves from before v3', () => {
  it('keeps levels, hammers, places and coins, even past the new Fortune cap', () => {
    const old = { ...v1Save(), hammerLevel: 60, luckLevel: 45, chiselLevel: 20, unlockedTier: 8, coins: 2e10 };
    expect(sanitizeSave(old, NOW)).toMatchObject({
      hammerLevel: 60, luckLevel: 45, chiselLevel: 20, unlockedTier: 8, coins: 2e10, ownedHammers: ['magnet'],
    });
  });
});

describe('createStorage', () => {
  it('round-trips under the geode_crack_v2 key', () => {
    const backend = mapBackend();
    createStorage(backend).save(rich());
    expect(SAVE_KEY).toBe('geode_crack_v2');
    expect(backend.data.has('geode_crack_v2')).toBe(true);
    expect(createStorage(backend).load()).toEqual(rich());
  });

  it('returns a fresh object on every load', () => {
    const storage = createStorage(mapBackend());
    storage.save(rich());
    storage.load().tierCracks[0] = 999;
    expect(storage.load().tierCracks[0]).toBe(31);
  });

  it.each(['{not json', '"text"', 'null', '[]', '', '{"coins":'])('recovers from a corrupted save %j', (junk) => {
    const s = createStorage(mapBackend(junk)).load();
    expect(s).toEqual({ ...defaultSave(s.lastSeen), lastSeen: s.lastSeen });
  });

  it('salvages the good fields of a half-broken save', () => {
    const s = createStorage(mapBackend('{"coins":500,"gems":-1,"hammerLevel":"9","unlockedTier":3}')).load();
    expect([s.coins, s.gems, s.hammerLevel, s.unlockedTier]).toEqual([500, 0, 1, 3]);
  });

  it('clear() removes the save', () => {
    const backend = mapBackend();
    const storage = createStorage(backend);
    storage.save(rich());
    storage.clear();
    expect(backend.data.size).toBe(0);
    expect(storage.load().coins).toBe(0);
  });

  it('keeps an in-memory copy when every storage call throws', () => {
    const storage = createStorage(throwing());
    expect(storage.load().coins).toBe(0);
    expect(() => storage.save(rich())).not.toThrow();
    expect(storage.load()).toEqual(rich());
    expect(() => storage.clear()).not.toThrow();
    expect(storage.load().coins).toBe(0);
  });

  it('prefers the newer in-memory copy when writes fail but reads work', () => {
    const backend = mapBackend(JSON.stringify({ coins: 1 }));
    const storage = createStorage({
      ...backend,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    });
    expect(storage.load().coins).toBe(1);
    storage.save(rich());
    expect(storage.load().coins).toBe(1234);
  });

  it('survives a window whose localStorage getter throws', () => {
    vi.stubGlobal('window', {
      get localStorage(): Storage {
        throw new Error('SecurityError');
      },
    });
    const storage = createStorage();
    storage.save(rich());
    expect(storage.load()).toEqual(rich());
  });

  it('works with no window at all', () => {
    const storage = createStorage();
    storage.save(rich());
    expect(storage.load()).toEqual(rich());
  });
});
