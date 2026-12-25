import { describe, expect, it } from 'vitest';
import { CRYSTALS, getCrystal } from '../src/data/catalog';
import * as B from '../src/game/balance';
import { openCloudBackend, withVault } from '../src/save/cloud';
import { defaultSave, sanitizeSave } from '../src/save/storage';
import { SKINS, skinById } from '../src/vault/catalog';
import { STAR_COPIES, STAR_LOOK, starLine, starsOf, toNextStar } from '../src/vault/stars';
import { createVault, defaultVault, mergeVault, pityFloor, rarityRank, rollRarity, sanitizeVault } from '../src/vault/model';
import {
  CRACKS_PER_KEY, CRAFT_COST, DUPLICATE_DUST, KEY_REWARD, PITY, SKIN_RARITIES, SKIN_RARITY, type VaultSave,
} from '../src/vault/types';
import { crack, DAY, EPIC, setup } from './harness';

/** The rules alone, over a plain object. */
function bench(patch: Partial<VaultSave> = {}, day = '2026-03-01') {
  const save: VaultSave = { ...defaultVault(), gifted: true, ...patch };
  const env = { day, tier: 3, unlocked: true };
  const vault = createVault({
    data: () => save,
    unlocked: () => env.unlocked,
    unlockedTier: () => env.tier,
    today: () => env.day,
    rng: () => 0.4242,
  });
  return { save, env, vault };
}

/** A vault with `n` keys that have been earned, not conjured. */
const withKeys = (n: number, patch: Partial<VaultSave> = {}) => bench({ keys: n, keysEarned: n, ...patch });

describe('the odds', () => {
  it('add up to one and roll in proportion', () => {
    expect(SKIN_RARITIES.reduce((n, r) => n + SKIN_RARITY[r].odds, 0)).toBeCloseTo(1, 10);
    const n = 200_000;
    const seen = Object.fromEntries(SKIN_RARITIES.map((r) => [r, 0]));
    for (let i = 0; i < n; i++) seen[rollRarity((i + 0.5) / n)]!++;
    for (const r of SKIN_RARITIES) expect(seen[r]! / n).toBeCloseTo(SKIN_RARITY[r].odds, 3);
  });

  it('never goes under a guarantee that is due', () => {
    for (let i = 0; i < 100; i++) {
      expect(rarityRank(rollRarity(i / 100, 3))).toBeGreaterThanOrEqual(3);
      expect(rollRarity(i / 100, 4)).toBe('CELESTIAL');
    }
    expect(pityFloor({ sinceEpic: PITY.EPIC - 1, sinceLegendary: 0, sinceCelestial: 0 })).toBe(2);
    expect(pityFloor({ sinceEpic: 0, sinceLegendary: PITY.LEGENDARY - 1, sinceCelestial: 0 })).toBe(3);
    expect(pityFloor({ sinceEpic: 9, sinceLegendary: 39, sinceCelestial: PITY.CELESTIAL - 1 })).toBe(4);
  });

  it('keeps every guarantee over thousands of opens, and ten keys always hold an Epic or better', () => {
    const { vault } = withKeys(20_000);
    let sinceEpic = 0;
    let sinceLegendary = 0;
    let sinceCelestial = 0;
    for (let k = 0; k < 2000; k++) {
      const ten = vault.open(10)!;
      expect(ten.some((r) => rarityRank(r.rarity) >= 2)).toBe(true);
      for (const r of ten) {
        const rank = rarityRank(r.rarity);
        expect(skinById(r.skinId)!.rarity).toBe(r.rarity);
        sinceEpic = rank >= 2 ? 0 : sinceEpic + 1;
        sinceLegendary = rank >= 3 ? 0 : sinceLegendary + 1;
        sinceCelestial = rank >= 4 ? 0 : sinceCelestial + 1;
        expect(sinceEpic).toBeLessThan(PITY.EPIC);
        expect(sinceLegendary).toBeLessThan(PITY.LEGENDARY);
        expect(sinceCelestial).toBeLessThan(PITY.CELESTIAL);
      }
    }
  });

  it('counts the guarantees down where the menu can show them', () => {
    const { vault } = withKeys(1, { sinceEpic: 9, sinceLegendary: 4, sinceCelestial: 100 });
    expect(vault.view().pity).toEqual({ epic: 1, legendary: PITY.LEGENDARY - 4, celestial: PITY.CELESTIAL - 100 });
    expect(rarityRank(vault.open(1)![0]!.rarity)).toBeGreaterThanOrEqual(2);
    expect(vault.view().pity.epic).toBe(PITY.EPIC);
  });
});

describe('opening', () => {
  it('spends exactly the keys it opens and refuses without them', () => {
    const { vault, save } = withKeys(10);
    expect(vault.open(1)).toHaveLength(1);
    expect(save.keys).toBe(9);
    expect(vault.open(10)).toBeNull();
    expect(save.keys).toBe(9);
    expect(save.opens).toBe(1);
    expect(save.keysSpent).toBe(1);
  });

  it('turns a duplicate into dust', () => {
    const { vault, save } = withKeys(60);
    let dust = 0;
    const had = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const [r] = vault.open(1)!;
      expect(r!.duplicate).toBe(had.has(r!.skinId));
      expect(r!.dust).toBe(r!.duplicate ? DUPLICATE_DUST[r!.rarity] : 0);
      dust += r!.dust;
      had.add(r!.skinId);
    }
    expect(save.dust).toBe(dust);
    expect(save.dustEarned).toBe(dust);
  });

  it('fixes the result of each open: the same save always opens the same skins', () => {
    const a = withKeys(10, { seed: 12345 });
    const b = withKeys(10, { seed: 12345 });
    const first = a.vault.open(1)![0];
    expect(b.vault.open(1)![0]).toEqual(first);
    // ten at once is the same run of results as one at a time
    const c = withKeys(10, { seed: 999 });
    const d = withKeys(10, { seed: 999 });
    expect(c.vault.open(10)).toEqual(Array.from({ length: 10 }, () => d.vault.open(1)![0]));
  });

  it('crafts a missing skin for dust, once', () => {
    const { vault, save } = bench({ dust: CRAFT_COST.LEGENDARY + 10, dustEarned: CRAFT_COST.LEGENDARY + 10 });
    expect(vault.craft('phoenix')).toBe(true);
    expect(save.owned.phoenix).toBe(1);
    expect(save.dust).toBe(10);
    expect(vault.craft('phoenix')).toBe(false);
    expect(vault.craft('starheart')).toBe(false);
    expect(vault.craft('nonsense')).toBe(false);
  });

  it('wears only what is owned, and takes it off again', () => {
    const { vault, save } = bench({ owned: { driftwood: 1 } });
    expect(vault.wear('starheart')).toBe(false);
    expect(vault.wear('driftwood')).toBe(true);
    expect(save.worn).toBe('driftwood');
    expect(vault.wear(null)).toBe(true);
    expect(save.worn).toBeNull();
  });
});

describe('keys', () => {
  it('greets every player with three, once, old saves included', () => {
    const old = JSON.parse(JSON.stringify(defaultSave())) as Record<string, unknown>;
    delete old.vault;
    const h = setup(sanitizeSave({ ...old, tutorial: B.TUTORIAL_DONE, totalCracks: 500 }));
    expect(h.engine.vault.view().keys).toBe(KEY_REWARD.welcome);
    h.reload();
    h.engine.flush();
    expect(h.stored().vault).toMatchObject({ keys: KEY_REWARD.welcome, gifted: true });
    h.reload();
    expect(h.engine.vault.view().keys).toBe(KEY_REWARD.welcome);
  });

  it('waits for the tutorial to end before opening the vault', () => {
    const h = setup({ tutorial: 0 });
    expect(h.engine.vault.view()).toMatchObject({ unlocked: false, keys: 0 });
    expect(h.engine.vault.open(1)).toBeNull();
    h.engine.setTutorial(B.TUTORIAL_DONE);
    expect(h.engine.vault.view()).toMatchObject({ unlocked: true, keys: KEY_REWARD.welcome });
  });

  const after = (vault: Partial<VaultSave>): Partial<VaultSave> => ({ ...defaultVault(), gifted: true, ...vault });

  it('pays one for every so many cracks', () => {
    const h = setup({ vault: after({ crackMeter: CRACKS_PER_KEY - 2 }) as VaultSave, discovered: everyCrystal() });
    crack(h);
    expect(h.engine.vault.view()).toMatchObject({ keys: 0, crackMeter: { have: CRACKS_PER_KEY - 1, need: CRACKS_PER_KEY } });
    crack(h);
    const view = h.engine.vault.view();
    expect(view.crackMeter.have).toBe(0);
    expect(h.of('vault-keys').filter((e) => e.source === 'cracks')).toHaveLength(1);
  });

  it('pays for a rank, a geode chest and the daily gift', () => {
    const h = setup({ vault: after({}) as VaultSave, chestsReady: 1, discovered: everyCrystal(), artisanXp: 99 });
    crack(h);
    expect(h.of('vault-keys').filter((e) => e.source === 'rank')).toHaveLength(1);
    let keys = h.engine.vault.view().keys;
    const levels = (): number => h.of('vault-keys').filter((e) => e.source === 'rank').length;
    let ranks = levels();
    h.engine.openChest();
    expect(h.engine.vault.view().keys).toBe(keys + KEY_REWARD.chest + (levels() - ranks) * KEY_REWARD.rank);
    keys = h.engine.vault.view().keys;
    ranks = levels();
    h.clock += DAY;
    h.engine.claimDaily();
    expect(h.engine.vault.view().keys).toBe(keys + KEY_REWARD.daily + (levels() - ranks) * KEY_REWARD.rank);
  });

  it('pays for a new Epic or Mythic crystal', () => {
    const h = setup({ vault: after({}) as VaultSave }, EPIC);
    crack(h);
    expect(h.of('vault-keys').map((e) => e.source)).toContain('crystal');
  });

  it('pays for a full shelf', () => {
    // the one crystal left to find on the first shelf is the one in the waiting rock
    const id = setup({ vault: after({}) as VaultSave }).engine.view().geode.crystalId;
    const rest = everyCrystal();
    delete rest[id];
    const g = setup({ vault: after({}) as VaultSave, discovered: rest });
    expect(g.engine.view().geode.crystalId).toBe(id);
    crack(g);
    expect(g.of('vault-keys').map((e) => e.source)).toContain('shelf');
  });

  it("pays for today's wanted crystal once a day", () => {
    const { vault, save, env } = bench();
    const wanted = vault.view().wanted!;
    expect(getCrystal(wanted.crystalId).rarity).toBe('RARE');
    expect(getCrystal(wanted.crystalId).tier).toBeLessThanOrEqual(env.tier);
    expect(wanted.done).toBe(false);
    expect(vault.crack(['nothing'])).toEqual([]);
    expect(vault.crack([wanted.crystalId])).toEqual([{ source: 'wanted', keys: KEY_REWARD.wanted }]);
    expect(vault.view().wanted!.done).toBe(true);
    expect(vault.crack([wanted.crystalId])).toEqual([]);
    expect(save.keys).toBe(KEY_REWARD.wanted);
    // putting the clock back a day does not offer it again
    env.day = '2026-02-28';
    expect(vault.crack([vault.view().wanted!.crystalId])).toEqual([]);
    env.day = '2026-03-02';
    expect(vault.view().wanted!.done).toBe(false);
  });

  it('keeps the same wanted crystal all day, even as places open', () => {
    const { vault, env } = bench();
    const first = vault.view().wanted!.crystalId;
    env.tier = 8;
    expect(vault.view().wanted!.crystalId).toBe(first);
    env.tier = 1;
    expect(getCrystal(vault.view().wanted!.crystalId).tier).toBe(1);
  });
});

describe('saved before shown', () => {
  it('writes the result down before it announces it, so a reload cannot roll again', () => {
    const h = setup();
    let storedAtAnnounce: VaultSave | null = null;
    h.engine.on((e) => {
      if (e.type === 'vault-opened') storedAtAnnounce = h.stored().vault;
    });
    const [result] = h.engine.vault.open(1)!;
    expect(storedAtAnnounce).not.toBeNull();
    expect(storedAtAnnounce!.owned[result!.skinId]).toBe(1);
    expect(storedAtAnnounce!.keys).toBe(KEY_REWARD.welcome - 1);
    h.reload();
    expect(h.engine.vault.view().keys).toBe(KEY_REWARD.welcome - 1);
    expect(h.engine.vault.view().owned[result!.skinId]).toBe(1);
    expect(h.engine.vault.view().opens).toBe(1);
  });

  it('refuses, and says so, without the keys', () => {
    const h = setup();
    expect(h.engine.vault.open(10)).toBeNull();
    expect(h.of('denied')).toHaveLength(1);
  });

  it('keeps the vault through starting over at the Map, and empties it on a full reset', () => {
    const h = setup();
    const [r] = h.engine.vault.open(1)!;
    h.engine.vault.wear(r!.skinId);
    h.reload();
    expect(h.stored().vault.worn).toBe(r!.skinId);
    h.engine.resetSave();
    expect(h.stored().vault.owned).toEqual({});
    expect(h.stored().vault.worn).toBeNull();
  });
});

describe('loading', () => {
  it('leaves a sound vault exactly as it was', () => {
    const { vault, save } = withKeys(25, { seed: 7 });
    vault.open(10);
    vault.wear(Object.keys(save.owned)[0]!);
    expect(sanitizeVault(JSON.parse(JSON.stringify(save)))).toEqual(save);
    expect(sanitizeSave(JSON.parse(JSON.stringify(defaultSave(0))), 0).vault).toEqual(defaultVault());
  });

  it('cleans a damaged one', () => {
    const v = sanitizeVault({
      keys: -4, owned: { driftwood: 2.9, fake: 3, starheart: 0 }, worn: 'starheart', sinceEpic: 1e9, dust: 'lots',
      seed: -1, wantedId: 'x', gifted: 'yes', crackMeter: 999,
    });
    expect(v).toMatchObject({
      keys: 0, owned: { driftwood: 2 }, worn: null, sinceEpic: PITY.EPIC - 1, dust: 0, seed: 0, wantedId: '',
      gifted: false, crackMeter: CRACKS_PER_KEY - 1,
    });
    expect(sanitizeVault(null)).toEqual(defaultVault());
  });
});

describe('merging two copies', () => {
  const base = (): VaultSave => ({ ...defaultVault(), gifted: true, keys: 3, keysEarned: 3, seed: 5 });
  const run = (patch: (v: ReturnType<typeof createVault>) => void): VaultSave => {
    const save = base();
    patch(createVault({
      data: () => save, unlocked: () => true, unlockedTier: () => 1, today: () => '2026-03-01', rng: () => 0.5,
    }));
    return save;
  };

  it('never brings a spent key back, and keeps every skin', () => {
    const spent = run((v) => { v.open(1); v.open(1); v.open(1); });
    for (const merged of [mergeVault(spent, base()), mergeVault(base(), spent)]) {
      expect(merged.keys).toBe(0);
      expect(merged.owned).toEqual(spent.owned);
      expect(merged.opens).toBe(3);
    }
  });

  it('does not add the same keys twice', () => {
    const merged = mergeVault(base(), base());
    expect(merged).toEqual(base());
  });

  it('keeps keys earned on one copy and skins won on the other', () => {
    const earned = run((v) => { v.earn('daily'); });
    const spent = run((v) => { v.open(1); });
    const merged = mergeVault(earned, spent);
    expect(merged.keys).toBe(3 + KEY_REWARD.daily - 1);
    expect(merged.owned).toEqual(spent.owned);
    expect(mergeVault(merged, spent)).toEqual(merged);
    expect(mergeVault(merged, earned)).toEqual(merged);
  });

  it('keeps the account skins when another copy of the save is the newer one', () => {
    const rich = JSON.stringify({ totalCracks: 10, lastSeen: 1, vault: run((v) => { v.open(1); }) });
    const plain = JSON.stringify({ totalCracks: 20, lastSeen: 2, vault: base() });
    const merged = JSON.parse(withVault(plain, sanitizeVault(JSON.parse(rich).vault))!) as {
      totalCracks: number; vault: VaultSave;
    };
    expect(merged.totalCracks).toBe(20);
    expect(merged.vault.keys).toBe(2);
    expect(Object.keys(merged.vault.owned)).toHaveLength(1);
    // nothing to merge: the copy is passed on untouched
    expect(withVault(plain, null)).toBe(plain);
    expect(withVault(plain, base())).toBe(plain);
  });

  it('merges as the cloud backend links', async () => {
    const theirs = JSON.stringify({ totalCracks: 5, lastSeen: 1, vault: run((v) => { v.open(1); }) });
    let local: string | null = JSON.stringify({ totalCracks: 9, lastSeen: 2, vault: base() });
    const g = globalThis as unknown as Record<string, unknown>;
    g.window = {
      setTimeout, clearTimeout,
      localStorage: { getItem: () => local, setItem: (_k: string, v: string) => { local = v; }, removeItem: () => { local = null; } },
    };
    g.document = { visibilityState: 'hidden' };
    try {
      const writes: string[] = [];
      const doc = {
        get: async () => ({ exists: true, data: () => ({ json: theirs }), metadata: { fromCache: false } }),
        set: async (d: Record<string, unknown>) => void writes.push(d.json as string),
      };
      const backend = await openCloudBackend({
        use: async (name) => (name === 'db' ? { collection: () => ({ doc: () => doc }) } : { id: async () => 'u' }),
      }, 1000);
      const got = JSON.parse(backend.getItem('k')!) as { totalCracks: number; vault: VaultSave };
      expect(got.totalCracks).toBe(9);
      expect(got.vault.keys).toBe(2);
      expect(Object.keys(got.vault.owned)).toHaveLength(1);
    } finally {
      delete g.window;
      delete g.document;
    }
  });
});

function everyCrystal(): Record<string, number> {
  return Object.fromEntries(CRYSTALS.map((c) => [c.id, 1]));
}

// SKINS has at least one skin of every rarity, or a roll could find nothing to give.
describe('the catalogue', () => {
  it('has a skin of every rarity', () => {
    for (const r of SKIN_RARITIES) expect(SKINS.some((s) => s.rarity === r)).toBe(true);
  });
});

describe('finds not yet shown', () => {
  it('are remembered through a reload until they have been seen', () => {
    const { vault, save } = withKeys(12);
    const results = vault.open(10)!;
    expect(save.unseen).toEqual(results);
    expect(sanitizeVault(JSON.parse(JSON.stringify(save))).unseen).toEqual(results);
    expect(vault.acknowledge()).toBe(true);
    expect(save.unseen).toEqual([]);
    expect(vault.acknowledge()).toBe(false);
  });

  it('are cleaned like the rest of the save', () => {
    const owned = { driftwood: 1 };
    const unseen = [{ skinId: 'driftwood', rarity: 'CELESTIAL', duplicate: false, dust: -4 }, { skinId: 'nothing' }, { skinId: 'starheart' }, 7];
    expect(sanitizeVault({ owned, unseen }).unseen).toEqual([{ skinId: 'driftwood', rarity: 'COMMON', duplicate: false, dust: 0 }]);
    expect(sanitizeVault({ owned, unseen: 'x' }).unseen).toEqual([]);
  });
});

describe('stars from copies', () => {
  it('come at 2, 3, 5 and 8 copies and stop at four', () => {
    expect([0, 1, 2, 3, 4, 5, 7, 8, 9, 500].map(starsOf)).toEqual([0, 0, 1, 2, 2, 3, 3, 4, 4, 4]);
    expect(STAR_COPIES).toEqual([2, 3, 5, 8]);
    expect(STAR_LOOK).toHaveLength(STAR_COPIES.length);
  });

  it('say how many copies the next one needs', () => {
    expect([1, 2, 3, 4, 5, 8].map(toNextStar)).toEqual([1, 1, 2, 1, 3, 0]);
    expect(starLine(1)).toBe('1 more copy for star 1');
    expect(starLine(5)).toBe('3 more copies for star 4');
    expect(starLine(8)).toBe('All four stars earned');
  });

  it('are read off what an old save already holds, with nothing new saved', () => {
    const old = sanitizeVault({ keys: 1, owned: { driftwood: 5, phoenix: 2, toadstool: 1 } });
    expect(Object.keys(old).sort()).toEqual(Object.keys(defaultVault()).sort());
    expect(starsOf(old.owned.driftwood!)).toBe(3);
    expect(starsOf(old.owned.phoenix!)).toBe(1);
    expect(starsOf(old.owned.toadstool!)).toBe(0);
  });

  it('never fall when two copies of a save are merged', () => {
    const a = { ...defaultVault(), owned: { driftwood: 3 } };
    const b = { ...defaultVault(), owned: { driftwood: 8, phoenix: 2 } };
    const merged = mergeVault(a, b);
    expect(starsOf(merged.owned.driftwood!)).toBe(4);
    expect(starsOf(merged.owned.phoenix!)).toBe(1);
  });

  it('a duplicate still pays its dust and brings the skin one copy closer', () => {
    const { vault, save } = withKeys(40);
    for (let i = 0; i < 40; i++) {
      const before = { ...save.owned };
      const [r] = vault.open(1)!;
      expect(save.owned[r!.skinId]).toBe((before[r!.skinId] ?? 0) + 1);
      expect(r!.dust).toBe(r!.duplicate ? DUPLICATE_DUST[r!.rarity] : 0);
    }
  });
});
