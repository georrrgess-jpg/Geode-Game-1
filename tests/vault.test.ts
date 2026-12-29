import { describe, expect, it } from 'vitest';
import { CRYSTALS, getCrystal } from '../src/data/catalog';
import * as B from '../src/game/balance';
import { openCloudBackend, withVault } from '../src/save/cloud';
import { defaultSave, sanitizeSave } from '../src/save/storage';
import { SKINS, skinById } from '../src/vault/catalog';
import { maxStars, setStarFloor, STAR_COPIES, STAR_LOOK, starLine, starsBeforeV8, starsOf, toNextStar } from '../src/vault/stars';
import { createVault, defaultVault, inVault, mergeVault, pityFloor, rarityRank, rollRarity, sanitizeVault, shownOdds } from '../src/vault/model';
import {
  BOSS_KEYS_A_DAY, CRACKS_PER_KEY, CRAFT_COST, DUPLICATE_DUST, KEY_REWARD, PITY, SKIN_RARITIES, SKIN_RARITY, type SkinDef,
  type SkinRarity, type VaultSave,
} from '../src/vault/types';
import { crack, DAY, EPIC, setup } from './harness';

/** The rules alone, over a plain object. */
function bench(patch: Partial<VaultSave> = {}, day = '2026-03-01', skins?: readonly SkinDef[]) {
  const save: VaultSave = { ...defaultVault(), gifted: true, ...patch };
  const env = { day, tier: 3, unlocked: true };
  const vault = createVault({
    data: () => save,
    unlocked: () => env.unlocked,
    unlockedTier: () => env.tier,
    today: () => env.day,
    rng: () => 0.4242,
    ...(skins ? { skins } : {}),
  });
  return { save, env, vault };
}

/** A vault with `n` keys that have been earned, not conjured. */
const withKeys = (n: number, patch: Partial<VaultSave> = {}, skins?: readonly SkinDef[]) =>
  bench({ keys: n, keysEarned: n, ...patch }, undefined, skins);

/** The cabinet as version 10 plans it: 71 skins in the vault and one from the Titans. */
const PLAN: Record<SkinRarity, number> = { COMMON: 11, RARE: 15, EPIC: 17, LEGENDARY: 15, CELESTIAL: 10, PRIMORDIAL: 3 };
const FULL: readonly SkinDef[] = [
  ...SKIN_RARITIES.flatMap((rarity) => Array.from({ length: PLAN[rarity] }, (_, i): SkinDef => ({ id: `${rarity}${i}`, name: rarity, rarity, blurb: '' }))),
  { id: 'fist', name: 'Fist', rarity: 'LEGENDARY', blurb: '', source: 'titan' },
];

describe('the odds', () => {
  it('add up to one and roll in proportion', () => {
    expect(SKIN_RARITIES.reduce((n, r) => n + SKIN_RARITY[r].odds, 0)).toBeCloseTo(1, 10);
    const n = 200_000;
    const seen = Object.fromEntries(SKIN_RARITIES.map((r) => [r, 0]));
    for (let i = 0; i < n; i++) seen[rollRarity((i + 0.5) / n, 0, FULL)]!++;
    for (const r of SKIN_RARITIES) expect(seen[r]! / n).toBeCloseTo(SKIN_RARITY[r].odds, 3);
  });

  it('never goes under a guarantee that is due', () => {
    for (let i = 0; i < 100; i++) {
      expect(rarityRank(rollRarity(i / 100, 3))).toBeGreaterThanOrEqual(3);
      expect(rarityRank(rollRarity(i / 100, 4, FULL))).toBeGreaterThanOrEqual(4);
      expect(rollRarity(i / 100, 5, FULL)).toBe('PRIMORDIAL');
    }
    const none = { sinceEpic: 0, sinceLegendary: 0, sinceCelestial: 0, sincePrimordial: 0 };
    expect(pityFloor({ ...none, sinceEpic: PITY.EPIC - 1 })).toBe(2);
    expect(pityFloor({ ...none, sinceLegendary: PITY.LEGENDARY - 1 })).toBe(3);
    expect(pityFloor({ ...none, sinceEpic: 9, sinceLegendary: 39, sinceCelestial: PITY.CELESTIAL - 1 })).toBe(4);
    expect(pityFloor({ ...none, sincePrimordial: PITY.PRIMORDIAL - 1 }, FULL)).toBe(5);
  });

  it('skips a rarity that has no skins yet, scales the rest and never hangs on its guarantee', () => {
    const early = FULL.filter((s) => s.rarity !== 'PRIMORDIAL');
    const odds = shownOdds(early, { COMMON0: 1, RARE3: 2 });
    expect(odds.map((o) => o.rarity)).toEqual(['COMMON', 'RARE', 'EPIC', 'LEGENDARY', 'CELESTIAL']);
    expect(odds.reduce((n, o) => n + o.chance, 0)).toBeCloseTo(1, 12);
    expect(odds[0]).toMatchObject({ rarity: 'COMMON', total: 11, have: 1 });
    expect(odds[0]!.chance).toBeCloseTo(SKIN_RARITY.COMMON.odds / 0.999, 10);
    // the Titans' skin is not in the pool, so not in the count either
    expect(odds[3]!.total).toBe(PLAN.LEGENDARY);
    expect(shownOdds(FULL).at(-1)).toMatchObject({ rarity: 'PRIMORDIAL', total: 3, have: 0 });
    const due = { sinceEpic: 0, sinceLegendary: 0, sinceCelestial: 0, sincePrimordial: PITY.PRIMORDIAL - 1 };
    expect(pityFloor(due, early)).toBe(0);
    expect(rollRarity(0.5, 5, early)).toBe('CELESTIAL');
    // the count is kept, and honoured by the first open after they arrive
    const { vault, save } = withKeys(700, {}, early);
    for (let i = 0; i < 700; i++) vault.open(1);
    expect(save.sincePrimordial).toBe(PITY.PRIMORDIAL - 1);
    const next = createVault({ data: () => save, unlocked: () => true, unlockedTier: () => 1, today: () => '', rng: () => 0, skins: FULL });
    vault.earn('daily');
    expect(next.open(1)![0]!.rarity).toBe('PRIMORDIAL');
  });

  it('gives at least a Rare on the very first open', () => {
    for (let seed = 1; seed < 300; seed++) {
      expect(rarityRank(withKeys(1, { seed }).vault.open(1)![0]!.rarity)).toBeGreaterThanOrEqual(1);
    }
  });

  it('fills the whole cabinet of 71 after a median of about 900 opens', () => {
    const vaultIds = FULL.filter(inVault).map((s) => s.id);
    const opens: number[] = [];
    const firstPrimordial: number[] = [];
    for (let i = 0; i < 400; i++) {
      const { vault, save } = withKeys(5000, { seed: 1 + i * 7919 }, FULL);
      for (;;) {
        const [r] = vault.open(1)!;
        if (r!.rarity === 'PRIMORDIAL' && firstPrimordial.length <= i) firstPrimordial.push(save.opens);
        // dust is spent only when it buys everything that is still missing
        const missing = FULL.filter((s) => inVault(s) && !save.owned[s.id]).reduce((n, s) => n + CRAFT_COST[s.rarity], 0);
        if (save.dust >= missing) break;
      }
      opens.push(save.opens);
      expect(vaultIds.length).toBe(71);
    }
    const mid = (list: number[]): number => list.sort((a, b) => a - b)[list.length >> 1]!;
    expect(mid(opens), 'median opens to fill the cabinet').toBeGreaterThanOrEqual(800);
    expect(mid(opens), 'median opens to fill the cabinet').toBeLessThanOrEqual(1000);
    expect(Math.max(...firstPrimordial)).toBeLessThanOrEqual(PITY.PRIMORDIAL);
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
    const { vault } = withKeys(1, { opens: 5, sinceEpic: 9, sinceLegendary: 4, sinceCelestial: 100, sincePrimordial: 200 });
    expect(vault.view().pity).toEqual({ epic: 1, legendary: PITY.LEGENDARY - 4, celestial: PITY.CELESTIAL - 100, primordial: 400 });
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
  it('greets every player with the welcome keys, once, old saves included', () => {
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

  it('pays on the road for every even level, for a chest that holds one and for the daily gift', () => {
    const h = setup({ vault: after({}) as VaultSave, chestsReady: 2, chestKeys: 1, chestDry: 0, discovered: everyCrystal(), artisanLevel: 5 });
    const keys = (): number => h.engine.vault.view().keys;
    expect([2, 3, 4, 5].map((l) => h.engine.claimLevel(l)!.filter((r) => r.kind === 'keys').length)).toEqual([1, 0, 1, 0]);
    expect(h.of('vault-keys').map((e) => e.source)).toEqual(['road', 'road']);
    expect(keys()).toBe(2);
    // the one with the key is opened first, and says so before
    expect(h.engine.chest()).toMatchObject({ ready: 2, key: true });
    h.engine.openChest();
    expect(keys()).toBe(2 + KEY_REWARD.chest);
    expect(h.engine.chest()).toMatchObject({ ready: 1, key: false });
    h.engine.openChest();
    expect(keys()).toBe(2 + KEY_REWARD.chest);
    h.clock += DAY;
    h.engine.claimDaily();
    expect(keys()).toBe(2 + KEY_REWARD.chest + KEY_REWARD.daily);
  });

  it('pays nothing for a level by itself or for a new Epic crystal', () => {
    const h = setup({ vault: after({}) as VaultSave, artisanXp: 99 }, EPIC);
    crack(h);
    expect(h.of('level-up')).toHaveLength(1);
    expect(h.of('new-crystal').length).toBeGreaterThan(0);
    expect(h.of('vault-keys')).toHaveLength(0);
  });

  it('decides about a chest when it starts to fill, promises it openly, and gives a key at least every fourth time', () => {
    const h = setup({ vault: after({}) as VaultSave, discovered: everyCrystal(), chestDry: 0 });
    let dry = 0;
    let withKey = 0;
    const n = 30;
    for (let i = 0; i < n; i++) {
      const promised = h.engine.chest().key;
      h.reload();
      expect(h.engine.chest().key).toBe(promised);
      h.engine.flush();
      const had = h.engine.state().chestKeys;
      // the last crack before it is full
      (h.engine.state() as { chestCharge: number }).chestCharge = B.CHEST_EVERY - 1;
      crack(h);
      expect(h.engine.state().chestKeys - had).toBe(promised ? 1 : 0);
      dry = promised ? 0 : dry + 1;
      withKey += promised ? 1 : 0;
      expect(dry).toBeLessThan(B.CHEST_KEY_SURE);
      while (h.engine.chest().ready > 0) h.engine.openChest();
      h.engine.flush();
    }
    expect(withKey).toBeGreaterThanOrEqual(n / 4 - 1);
    expect(h.of('vault-keys').filter((e) => e.source === 'chest')).toHaveLength(withKey);
  });

  it('pays the first three Deep Dig bosses of a day, and every one from floor 10 down', () => {
    const { vault, save, env } = bench();
    expect([5, 5, 5, 5, 10, 15].map((floor) => vault.boss(floor))).toEqual([1, 1, 1, 0, 1, 1]);
    expect(vault.view().bossKeysLeft).toBe(0);
    env.day = '2026-02-28'; // the clock set back a day does not start the count again
    expect(vault.boss(5)).toBe(0);
    env.day = '2026-03-02';
    expect(vault.view().bossKeysLeft).toBe(BOSS_KEYS_A_DAY);
    expect(vault.boss(5)).toBe(1);
    expect(save.keys).toBe(6);
  });

  it('pays a full Radiant row once, whichever copy of the save it is', () => {
    const a = bench();
    const b = bench();
    expect(a.vault.radiantRow(2)).toBe(KEY_REWARD.radiant);
    expect(a.vault.radiantRow(2)).toBe(0);
    const merged = mergeVault(b.save, a.save);
    const again = createVault({ data: () => merged, unlocked: () => true, unlockedTier: () => 3, today: () => '', rng: () => 0 });
    expect(again.radiantRow(2)).toBe(0);
    expect(merged.keys).toBe(3);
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
    // from tomorrow it is one of the two newest places, so nobody is sent back
    for (const day of ['2026-03-02', '2026-03-03', '2026-03-04', '2026-03-05']) {
      env.day = day;
      expect(getCrystal(vault.view().wanted!.crystalId).tier).toBeGreaterThanOrEqual(7);
    }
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
    // Primordials arrive with their scenes; until then the rolls leave them out
    for (const r of SKIN_RARITIES.slice(0, 5)) expect(SKINS.some((s) => s.rarity === r)).toBe(true);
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
    expect([0, 1, 2, 3, 4, 5, 7, 8, 9, 500].map((n) => starsOf('driftwood', n))).toEqual([0, 0, 1, 2, 2, 3, 3, 4, 4, 4]);
    expect(STAR_COPIES.COMMON).toEqual([2, 3, 5, 8]);
    expect(STAR_LOOK).toHaveLength(STAR_COPIES.COMMON.length);
    // rarer skins ask for fewer copies
    expect([1, 2, 3, 4, 5, 6].map((n) => starsOf('phoenix', n))).toEqual([0, 1, 2, 3, 3, 4]);
    expect([3, 4, 5].map((n) => starsOf('starheart', n))).toEqual([2, 3, 4]);
    expect(STAR_COPIES.PRIMORDIAL).toEqual([2, 3, 4]);
    expect(maxStars('starheart')).toBe(4);
  });

  it('are never fewer than a save already had', () => {
    // no older save holds a Primordial: that rarity has three stars of its own
    for (const s of SKINS.filter((k) => k.rarity !== 'PRIMORDIAL')) for (let n = 0; n < 20; n++) expect(starsOf(s.id, n)).toBeGreaterThanOrEqual(starsBeforeV8(n));
    const old = sanitizeVault({ owned: { driftwood: 5, phoenix: 1 } });
    expect(old.starFloor).toEqual({ driftwood: 3 });
    // written once: more copies later do not move it
    expect(sanitizeVault({ ...old, owned: { driftwood: 8 } }).starFloor).toEqual({ driftwood: 3 });
    setStarFloor(() => ({ toadstool: 2 }));
    expect(starsOf('toadstool', 1)).toBe(2);
    expect(starsOf('toadstool', 0)).toBe(0);
    setStarFloor(() => ({}));
  });

  it('say how many copies the next one needs', () => {
    expect([1, 2, 3, 4, 5, 8].map((n) => toNextStar('driftwood', n))).toEqual([1, 1, 2, 1, 3, 0]);
    expect(starLine('driftwood', 1)).toBe('1 more copy for star 1');
    expect(starLine('driftwood', 5)).toBe('3 more copies for star 4');
    expect(starLine('driftwood', 8)).toBe('All four stars earned');
  });

  it('are read off what an old save already holds', () => {
    const old = sanitizeVault({ keys: 1, owned: { driftwood: 5, phoenix: 2, toadstool: 1 } });
    expect(Object.keys(old).sort()).toEqual(Object.keys(defaultVault()).sort());
    expect(starsOf('driftwood', old.owned.driftwood!)).toBe(3);
    expect(starsOf('phoenix', old.owned.phoenix!)).toBe(1);
    expect(starsOf('toadstool', old.owned.toadstool!)).toBe(0);
  });

  it('never fall when two copies of a save are merged', () => {
    const a = { ...defaultVault(), owned: { driftwood: 3 } };
    const b = { ...defaultVault(), owned: { driftwood: 8, phoenix: 2 } };
    const merged = mergeVault(a, b);
    expect(starsOf('driftwood', merged.owned.driftwood!)).toBe(4);
    expect(starsOf('phoenix', merged.owned.phoenix!)).toBe(1);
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

describe('hearts, goals and new marks', () => {
  it('mark only what is owned, and let go of a goal once it is reached', () => {
    const { vault, save } = bench({ owned: { driftwood: 1 }, dust: 10_000, dustEarned: 10_000 });
    expect(vault.favourite('phoenix')).toBe(false);
    expect(vault.favourite('driftwood')).toBe(true);
    expect(vault.view().favourites).toEqual(['driftwood']);
    expect(vault.favourite('driftwood')).toBe(false);
    expect(vault.pin('driftwood')).toBe(false);
    expect(vault.pin('phoenix')).toBe(true);
    vault.craft('phoenix');
    expect(save.pinned).toBeNull();
    vault.markSeen('phoenix');
    vault.markSeen('phoenix');
    expect(save.seen).toEqual(['phoenix']);
  });

  it('call nothing new in a cabinet from before them, and join when two copies are merged', () => {
    const old = sanitizeVault({ owned: { driftwood: 1, phoenix: 1 }, sinceCelestial: 180 });
    expect(old).toMatchObject({ seen: ['driftwood', 'phoenix'], favourites: [], pinned: null, sincePrimordial: 0, sinceCelestial: PITY.CELESTIAL - 1 });
    const a = { ...old, favourites: ['driftwood'], pinned: 'aurora' };
    const b = { ...old, owned: { ...old.owned, aurora: 1 }, favourites: ['phoenix', 'driftwood'], seen: ['aurora'] };
    const merged = mergeVault(a, b);
    expect(merged.favourites).toEqual(['driftwood', 'phoenix']);
    expect(merged.seen).toEqual(['driftwood', 'phoenix', 'aurora']);
    expect(merged.pinned).toBeNull();
    expect(mergeVault(merged, a)).toEqual(merged);
  });

  it('open what the debug hook asks for, once', () => {
    const { vault } = withKeys(3);
    vault.rig({ id: 'worldtree' });
    expect(vault.open(1)![0]).toMatchObject({ skinId: 'worldtree', rarity: 'CELESTIAL' });
    vault.rig({ rarity: 'LEGENDARY' });
    expect(vault.open(1)![0]!.rarity).toBe('LEGENDARY');
  });
});
