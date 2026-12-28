/** The rules version 8 changed that belong to no single system: old saves, the two copies of a save, the debug hook, Fortune stars. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TIERS } from '../src/data/catalog';
import { goalFor, targetBeforeV7, targetBeforeV8, type PinnedGoal } from '../src/data/rewards';
import * as B from '../src/game/balance';
import { waitingCounts } from '../src/game/waiting';
import { withVault } from '../src/save/cloud';
import { defaultSave, sanitizeSave } from '../src/save/storage';
import type { GeodeDebug, SaveState } from '../src/shared/types';
import { SKINS } from '../src/vault/catalog';
import { passRewards } from '../src/pass/data';
import { defaultVault } from '../src/vault/model';
import { starsBeforeV8, starsOf } from '../src/vault/stars';
import { PITY } from '../src/vault/types';
import { crack, DAY, setup, T0 } from './harness';

afterEach(() => vi.unstubAllGlobals());

const everything = Object.fromEntries(TIERS.flatMap((t) => t.crystalIds).map((id) => [id, 7]));
const radiant = (...tiers: number[]) => Object.fromEntries(tiers.flatMap((t) => TIERS[t - 1]!.crystalIds).map((id) => [id, 1]));
const vault7 = (patch: object): object => ({
  owned: {}, equipped: null, dust: 0, keys: 0, keysEarned: 0, keysSpent: 0, dustEarned: 0, dustSpent: 0, seed: 99, opens: 0,
  sinceEpic: 0, sinceLegendary: 0, sinceCelestial: 0, gifted: true, crackMeter: 0, ...patch,
});

/** Saves as versions 6 and 7 wrote them: none has a field of version 8. */
const OLD: Record<string, object> = {
  new: { version: 2 },
  early: {
    version: 2, tutorial: 99, coins: 48_000, gems: 140, lifetimeCoins: 150_000, hammerLevel: 9, luckLevel: 5, chiselLevel: 2, unlockedTier: 2,
    selectedTier: 2, artisanLevel: 5, artisanXp: 40, claimedLevels: [2, 3], totalCracks: 160, chestCharge: 24, chestsReady: 1, discovered: { 'chalk-quartz': 4 },
    goals: [{ index: 5, tier: 2, progress: 8, target: 20 }, { index: 6, tier: 2, progress: 1, target: 2 }, { index: 7, tier: 2, progress: 1 }],
    vault: vault7({ keys: 4, keysEarned: 6, keysSpent: 2, opens: 2, crackMeter: 24, owned: { driftwood: 2 }, dust: 5, dustEarned: 5, equipped: 'driftwood' }),
    pass: { season: 1, xp: 130, claimed: [], day: '2026-02-02', daily: [], week: 0, weekly: [], retired: [] },
  },
  mid: {
    version: 2, tutorial: 99, coins: 9e6, gems: 1900, lifetimeCoins: 9e7, hammerLevel: 34, luckLevel: 18, chiselLevel: 11, unlockedTier: 4, selectedTier: 4,
    artisanLevel: 19, artisanXp: 200, claimedLevels: [2, 3, 4, 5, 6], totalCracks: 1700, chestCharge: 59, chestsReady: 3, shelfClaimed: [1],
    ownedHammers: ['magnet', 'drill'], equippedHammer: 'drill', discovered: { 'chalk-quartz': 90, 'dawn-star': 2 }, records: { bestCrack: 9000, bestStreak: 14, bestRecut: 0 },
    vault: vault7({ keys: 9, keysEarned: 80, keysSpent: 71, opens: 71, owned: { driftwood: 5, toadstool: 3, phoenix: 1 }, sinceLegendary: 39, sinceCelestial: 71, dust: 640, dustEarned: 640 }),
    dig: { opened: true, lanterns: 2, bestFloor: 5, runs: 4, bossKills: 1, ore: 90 },
    pass: { season: 1, xp: 860, claimed: [1, 2, 3], day: '2026-02-02', daily: [], week: 0, weekly: [], retired: [] },
  },
  late: {
    version: 2, tutorial: 99, coins: 9e12, gems: 9000, lifetimeCoins: 4e13, hammerLevel: 95, luckLevel: 45, chiselLevel: 22, unlockedTier: 9, selectedTier: 8,
    artisanLevel: 46, artisanXp: 900, claimedLevels: [2, 3], totalCracks: 7000, chestsReady: 9, chestCharge: 3, discovered: everything, radiant: radiant(1, 2),
    vault: vault7({ keys: 40, keysEarned: 500, keysSpent: 460, opens: 460, owned: Object.fromEntries(SKINS.filter((s) => s.rarity !== 'PRIMORDIAL').map((s, i) => [s.id, 1 + (i % 9)])), sinceCelestial: 190, dust: 7000, dustEarned: 9000, dustSpent: 2000 }),
  },
  v6: {
    version: 2, tutorial: 99, coins: 500_000, gems: 300, lifetimeCoins: 4e7, hammerLevel: 25, luckLevel: 12, chiselLevel: 6, unlockedTier: 3, selectedTier: 3, artisanLevel: 14,
    totalCracks: 1100, chestsReady: 2, discovered: { 'chalk-quartz': 30 }, goals: [{ index: 30, tier: 3, progress: 5 }, { index: 31, tier: 3, progress: 1 }],
    vault: { owned: { toadstool: 2 }, equipped: 'toadstool', dust: 30, keys: 3, seed: 5, opens: 4, gifted: true, crackMeter: 10 },
  },
  hoarder: { version: 2, tutorial: 99, totalCracks: 9000, unlockedTier: 9, artisanLevel: 44, vault: vault7({ keys: 300, keysEarned: 320, keysSpent: 20, opens: 20, owned: { phoenix: 2 } }) },
};

/** What a player owns, as numbers. None may get smaller. */
function owned(s: SaveState): Record<string, number> {
  const all: Record<string, number> = {
    coins: s.coins, gems: s.gems, power: s.hammerLevel, fortune: s.luckLevel, buddy: s.chiselLevel, places: s.unlockedTier, level: s.artisanLevel,
    chests: s.chestsReady, chestCharge: s.chestCharge, hammers: s.ownedHammers.length, keys: s.vault.keys, dust: s.vault.dust, meter: s.vault.crackMeter,
    lanterns: s.dig.lanterns, ore: s.dig.ore, floor: s.dig.bestFloor, epic: s.vault.sinceEpic, legendary: s.vault.sinceLegendary, celestial: s.vault.sinceCelestial,
    cracks: s.totalCracks, lifetime: s.lifetimeCoins, radiants: Object.keys(s.radiant).length,
  };
  for (const [id, n] of Object.entries(s.vault.owned)) all[`skin ${id}`] = n;
  for (const [id, n] of Object.entries(s.discovered)) all[`crystal ${id}`] = n;
  return all;
}

describe('saves from before version 8', () => {
  it.each(Object.keys(OLD))('%s: nothing owned gets smaller, on loading or in the first second of play', (name) => {
    const raw = JSON.parse(JSON.stringify(OLD[name])) as Record<string, any>;
    const loaded = owned(sanitizeSave(raw, T0));
    const flat: Record<string, unknown> = {
      coins: raw.coins, gems: raw.gems, power: raw.hammerLevel, fortune: raw.luckLevel, chests: raw.chestsReady, chestCharge: raw.chestCharge,
      keys: raw.vault?.keys, dust: raw.vault?.dust, meter: raw.vault?.crackMeter, legendary: raw.vault?.sinceLegendary,
      // the guarantee comes sooner now: who waited longer than it asks for is one open away
      celestial: raw.vault && Math.min(raw.vault.sinceCelestial ?? 0, PITY.CELESTIAL - 1),
      ...Object.fromEntries(Object.entries(raw.vault?.owned ?? {}).map(([id, n]) => [`skin ${id}`, n])),
    };
    for (const [what, n] of Object.entries(flat)) if (typeof n === 'number') expect(loaded[what], what).toBeGreaterThanOrEqual(n);

    const h = setup({ ...raw, chestKey: undefined, chestKeys: undefined, chestDry: undefined, freeCut: undefined, fortuneStar: undefined } as Partial<SaveState>);
    h.step(1);
    const after = owned(h.engine.state() as SaveState);
    for (const [what, n] of Object.entries(loaded)) expect(after[what], what).toBeGreaterThanOrEqual(n);
    // stars as before or better
    for (const [id, n] of Object.entries(raw.vault?.owned ?? {})) expect(starsOf(id, n as number), id).toBeGreaterThanOrEqual(starsBeforeV8(n as number));
    // every waiting chest was promised a key
    const keys = h.engine.state().vault.keys;
    const chests = h.engine.chest().ready;
    for (let i = 0; i < chests; i++) h.engine.openChest();
    expect(h.of('vault-keys').filter((e) => e.source === 'chest')).toHaveLength(Number(raw.chestsReady ?? 0));
    expect(h.engine.state().vault.keys).toBeGreaterThanOrEqual(keys + chests);
    // and saving it again changes nothing
    h.engine.flush();
    const once = h.stored();
    expect(sanitizeSave(JSON.parse(JSON.stringify(once)), T0)).toEqual(once);
  });

  it('keep a half-done goal at least as near to its end, and the crack count of the key meter', () => {
    const s = sanitizeSave(OLD.early, T0);
    expect(s.goals.map((g) => [g.progress, (g as { target?: number }).target])).toEqual([[8, 20], [1, 2], [1, 2]]);
    expect(s.vault.crackMeter).toBe(24);
    for (const g of s.goals) expect(g.progress / goalFor(g.index, g.tier, 1, 1, (g as { target?: number }).target).target).toBeGreaterThanOrEqual(0.4);
  });
});

/** The table of version 7, written out: [type, target, grow a step, most]. */
const V7: Array<[string, number, number, number?]> = [
  ['rare', 3, 2], ['streak', 3, 1, 8], ['crack', 20, 5], ['upgrade', 2, 0], ['jackpot', 2, 2], ['mega', 1, 0.5], ['perfect', 10, 7],
  ['fever', 1, 0.4], ['coins', 150, 150], ['recut', 1, 0.17], ['streak', 5, 1, 8], ['crack', 40, 2],
];
function targetV7(index: number, worth: number): number {
  if (index < 3) return [5, 3, 1][index]!;
  const [type, target, grow, most = Infinity] = V7[(index - 3) % 12]!;
  const lap = Math.floor((index - 3) / 12);
  const raw = Math.min(most, target + grow * (Math.min(3, lap) + Math.max(0, Math.min(12, lap) - 3) / 3));
  const count = raw < 20 ? Math.floor(raw + 1e-9) : Math.round(raw / 5) * 5;
  return type === 'coins' ? B.crackReward(count, worth) : type === 'upgrade' && lap >= 3 ? 1 : count;
}

describe('goals on the board of an old save', () => {
  it('finished under version 7 load as finished and are paid once; no share of progress falls', () => {
    const worth = 5_000;
    for (let index = 0; index <= 150; index++) {
      const then = targetV7(index, worth);
      expect(targetBeforeV8(index, worth), `goal ${index}`).toBe(Math.min(then, targetBeforeV7(index, worth)));
      for (const progress of new Set([then, Math.floor(then / 2), then - 1])) {
        const [goal] = sanitizeSave({ version: 2, goals: [{ index, tier: 3, progress, worth }] }, T0).goals as PinnedGoal[];
        expect(goal!.progress / goal!.target!, `goal ${index} at ${progress} of ${then}`).toBeGreaterThanOrEqual(progress / then);
      }
      // one that carried its target keeps it
      const kept = Math.max(1, Math.floor(then / 2));
      expect(sanitizeSave({ version: 2, goals: [{ index, tier: 3, progress: 0, worth, target: kept }] }, T0).goals[0]).toMatchObject({ target: kept });
    }
    const goals = [40, 77, 101].map((index) => ({ index, tier: 3, progress: targetV7(index, worth), worth }));
    const h = setup({ goals, nextGoalIndex: 102, unlockedTier: 3, selectedTier: 3 });
    h.step(1);
    // number 77 is a big one: it is handed over, the others pay by themselves
    expect(h.of('goal-claimed').map((e) => e.slot)).toEqual([0, 2]);
    expect(h.engine.claimGoal(1)).not.toBeNull();
    expect(h.of('goal-claimed').map((e) => e.slot)).toEqual([0, 2, 1]);
    h.reload();
    h.step(1);
    expect(h.of('goal-claimed')).toHaveLength(3);
  });
});

describe('pass levels reached under version 7 and not claimed', () => {
  const oldKeys = (level: number): number => ({ 4: 1, 10: 3, 13: 1, 20: 5 })[level] ?? (level > 20 ? 1 : 0);
  it.each([[40, []], [40, [4, 10, 21, 22]], [20, []], [9, [1, 2, 3]], [60, Array.from({ length: 20 }, (_, i) => i + 1)]])('level %i, claimed %j: as many keys as were waiting', (level, claimed) => {
    const pass = { season: 1, xp: level * 100 + 30, claimed, day: '', daily: [], week: 0, weekly: [], retired: [] };
    const raw = { version: 2, tutorial: 99, totalCracks: 900, artisanLevel: 12, pass, vault: vault7({ keys: 4, keysEarned: 6, keysSpent: 2 }) };
    let owed = 0;
    for (let l = 1; l <= level; l++) if (!(claimed as number[]).includes(l)) owed += oldKeys(l);
    const s = sanitizeSave(raw, T0);
    const later = s.pass.claimed.length;
    let waiting = 0;
    for (let l = 1; l <= level; l++) if (!s.pass.claimed.includes(l)) waiting += passRewards(l).reduce((n, r) => n + (r.kind === 'keys' ? r.amount : 0), 0);
    expect(later).toBe((claimed as number[]).length);
    expect(s.vault.keys - 4 + waiting).toBeGreaterThanOrEqual(owed);
    expect(s.vault.keysEarned - s.vault.keysSpent).toBe(s.vault.keys);
    // handed over once
    const again = sanitizeSave(JSON.parse(JSON.stringify(s)), T0);
    expect(again.vault.keys).toBe(s.vault.keys);
  });
});

describe('the key in one chest of four', () => {
  it('comes with the fourth chest at the latest, in a new save and in an old one with an empty meter', () => {
    const firsts = new Set<number>();
    for (let seed = 0; seed < 60; seed++) {
      const from = seed % 2 ? {} : { chestKey: undefined, chestDry: undefined, chestKeys: undefined };
      const h = setup({ ...from, vault: { ...defaultVault(), gifted: true }, totalCracks: 100 + seed * 7, artisanLevel: 5 }, (seed + 0.5) / 60);
      let first = 0;
      for (let chest = 1; chest <= 8 && !first; chest++) {
        (h.engine.state() as { chestCharge: number }).chestCharge = B.CHEST_EVERY - 1; // the last crack before it is full
        const { ready } = h.engine.chest();
        crack(h);
        expect(h.engine.chest().ready).toBeGreaterThan(ready);
        while (h.engine.chest().ready > 0) h.engine.openChest();
        if (h.of('vault-keys').some((e) => e.source === 'chest')) first = chest;
      }
      firsts.add(first);
    }
    expect(Math.min(...firsts)).toBeGreaterThan(0);
    expect(Math.max(...firsts)).toBeLessThanOrEqual(4);
  });
});

describe('two copies of a save', () => {
  it('join hearts, stars and once-only prizes, in either order, without paying twice', () => {
    const a = { ...defaultSave(T0), totalCracks: 9, vault: { ...defaultVault(), owned: { driftwood: 5 }, starFloor: { driftwood: 3 }, favourites: ['driftwood'], radiantRowPaid: [1], keys: 4, keysEarned: 4 } };
    const b = { ...defaultVault(), owned: { driftwood: 2, phoenix: 1 }, favourites: ['phoenix'], radiantRowPaid: [2], bossDay: '2026-01-02', bossCount: 2, keys: 1, keysEarned: 3, keysSpent: 2 };
    const joined = JSON.parse(withVault(JSON.stringify(a), b)!) as SaveState;
    expect(joined.vault).toMatchObject({ owned: { driftwood: 5, phoenix: 1 }, starFloor: { driftwood: 3 }, radiantRowPaid: [1, 2], bossDay: '2026-01-02', bossCount: 2 });
    expect([...joined.vault.favourites].sort()).toEqual(['driftwood', 'phoenix']);
    const text = JSON.stringify(joined);
    expect(withVault(text, b)).toBe(text);
  });
});

describe('Fortune stars', () => {
  it('open at the last Fortune level from place 6, cost coins and stop at ten', () => {
    const rich = { coins: 1e15, unlockedTier: 6, selectedTier: 6, artisanLevel: 40 };
    expect(setup({ ...rich, luckLevel: B.LUCK_MAX - 1 }).engine.buyFortuneStar()).toBe(false);
    expect(setup({ ...rich, luckLevel: B.LUCK_MAX, unlockedTier: 5, selectedTier: 5 }).engine.fortuneStars().open).toBe(false);
    const h = setup({ ...rich, luckLevel: B.LUCK_MAX });
    const costs: number[] = [];
    for (let i = 0; i < 10; i++) {
      costs.push(h.engine.fortuneStars().cost!);
      const { coins } = h.engine.state();
      expect(h.engine.buyFortuneStar()).toBe(true);
      expect(h.engine.state().coins).toBeLessThanOrEqual(coins - costs[i]! + 1e13);
    }
    expect([...costs].sort((a, b) => a - b)).toEqual(costs);
    expect(h.engine.fortuneStars()).toMatchObject({ stars: 10, max: 10, cost: null });
    expect(h.engine.buyFortuneStar()).toBe(false);
    h.reload();
    expect(h.engine.state().fortuneStar).toBe(10);
  });

  it('add two in a hundred of the Mythic chance each, off the Common one', () => {
    const none = B.rarityOdds(B.LUCK_MAX);
    const ten = B.rarityOdds(B.LUCK_MAX, 'standard', 10);
    expect(ten.MYTHIC / none.MYTHIC).toBeCloseTo(1.2, 10);
    expect([ten.RARE, ten.EPIC]).toEqual([none.RARE, none.EPIC]);
    expect(ten.COMMON + ten.RARE + ten.EPIC + ten.MYTHIC).toBeCloseTo(1, 10);
    expect(ten.COMMON).toBeGreaterThan(0);
  });
});

describe('what waits', () => {
  it('is counted once, from the save', () => {
    const h = setup({ chestsReady: 2, artisanLevel: 10, skills: {}, vault: { ...defaultVault(), gifted: true, keys: 5 } });
    expect(waitingCounts(h.engine.state())).toEqual({ chests: 2, lanterns: h.engine.state().dig.lanterns, eggs: 0, keys: 5, goals: 0, points: 9, tasks: 0, prizes: 0 });
    const lesson = setup({ tutorial: 5, goals: [{ index: 0, tier: 1, progress: 5 }] });
    expect(waitingCounts(lesson.engine.state())).toMatchObject({ goals: 1, keys: 0 });
  });
});

describe('the debug hook', () => {
  it('grants keys, forces a skin or a rarity, and sets level and place', () => {
    const win: { __GEODE_DEBUG__?: GeodeDebug } = {};
    vi.stubGlobal('window', win);
    const h = setup();
    const debug = win.__GEODE_DEBUG__!;
    const { keys } = h.engine.state().vault;
    debug.grant('keys', 12);
    expect(h.engine.state().vault.keys).toBe(keys + 12);
    debug.forceSkin('phoenix');
    expect(h.engine.vault.open(1)![0]!.skinId).toBe('phoenix');
    debug.forceRarity6('CELESTIAL');
    expect(h.engine.vault.open(1)![0]!.rarity).toBe('CELESTIAL');
    debug.setLevel(33);
    debug.setPlace(5);
    expect(h.engine.state()).toMatchObject({ artisanLevel: 33, unlockedTier: 5, selectedTier: 5 });
    h.clock += DAY;
    h.step(1);
    expect(h.engine.view().phase).toBe('IDLE');
  });
});
