/**
 * Saves as they lie in players' browsers: every version, every stage, and the damaged ones. Raw, as JSON gives them
 * back, for saves.test.ts and the browser spec. `play` is a player who strikes and collects, and buys nothing.
 */
import { BUDDIES } from '../src/buddy/roster';
import { CRYSTALS, MAX_TIER } from '../src/data/catalog';
import { createEngine } from '../src/game/engine';
import { defaultDig, makeFloor } from '../src/dig/model';
import { seasonOf } from '../src/pass/data';
import { createStorage, defaultSave } from '../src/save/storage';
import type { Engine, GameEvent } from '../src/shared/types';
import { SKINS } from '../src/vault/catalog';

export type Raw = Record<string, unknown>;
export const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i + 1);
const dayOf = (ms: number): string => {
  const d = new Date(ms);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
};

/** The fields each version added to the save (see SaveState): an older save has none of them. */
const ADDED: Readonly<Record<number, readonly string[]>> = {
  2: ['claimedLevels', 'goals', 'nextGoalIndex', 'chestCharge', 'chestsReady', 'boostCracks', 'dailyLast', 'dailyCount', 'tutorial', 'tips', 'musicVol', 'sfxVol', 'haptics'],
  4: ['skills', 'hammerCracks', 'masteryStars', 'powerCredit'],
  5: ['dig'],
  6: ['vault'],
  7: ['titan', 'radiant', 'radiantDry', 'pass', 'critter', 'highFives', 'records', 'shardFloor'],
  8: ['chestKey', 'chestKeys', 'chestDry', 'freeCut', 'fortuneStar', 'buddies', 'forge', 'chapters', 'roadExtra'],
  9: ['wardrobe'],
};

/** This save as the given version would have written it. */
export function asVersion(save: Raw, version: number): Raw {
  const old = JSON.parse(JSON.stringify(save)) as Raw;
  for (const [added, fields] of Object.entries(ADDED)) if (Number(added) > version) for (const f of fields) delete old[f];
  if (version < 8) {
    for (const f of ['starFloor', 'seen', 'favourites', 'pinned', 'radiantRowPaid', 'bossDay', 'bossCount', 'sincePrimordial']) delete (old.vault as Raw | undefined)?.[f];
    for (const f of ['stars', 'losses', 'starChest', 'restlessDay', 'restlessTier', 'restlessPaid', 'replays']) delete (old.titan as Raw | undefined)?.[f];
    delete (old.pass as Raw | undefined)?.per;
  }
  return old;
}

/** `skins`: the ids there are. Outside Vite nothing can list them, so the browser spec reads the file names. */
export function makeSaves(now: number, skins: readonly string[] = SKINS.map((s) => s.id)): Record<string, Raw> {
  const day = dayOf(now);
  const base = { ...defaultSave(now - 3_600_000), tutorial: 99, tips: ['vault-intro', 'v8-studded'] };
  const finds = (places: number, each: number): Record<string, number> =>
    Object.fromEntries(CRYSTALS.filter((c) => c.tier <= places).map((c) => [c.id, each]));
  const cracks = (n: number, each: number): number[] => range(MAX_TIER).map((t) => (t <= n ? each : 0));
  const titan = defaultSave(now).titan;
  const vault = defaultSave(now).vault;

  const early = {
    ...base, coins: 48_000, gems: 140, lifetimeCoins: 150_000, hammerLevel: 9, luckLevel: 5, chiselLevel: 2, unlockedTier: 2, selectedTier: 2,
    artisanLevel: 5, artisanXp: 40, claimedLevels: [2, 3], totalCracks: 190, rockCount: 190, tierCracks: cracks(2, 95), chestCharge: 30, chestsReady: 1,
    chestKeys: 1, dailyLast: day, dailyCount: 2, discovered: finds(1, 2), vault: { ...vault, keys: 2, keysEarned: 2, gifted: true },
  };
  const mid = {
    ...base, coins: 9e6, gems: 1900, lifetimeCoins: 9e7, hammerLevel: 34, luckLevel: 18, chiselLevel: 11, unlockedTier: 4, selectedTier: 4,
    artisanLevel: 19, artisanXp: 200, claimedLevels: range(17).slice(1), totalCracks: 1700, rockCount: 1700, tierCracks: cracks(4, 425),
    ownedHammers: ['magnet', 'guard'], equippedHammer: 'magnet', chestsReady: 3, chestKeys: 1, dailyLast: day, dailyCount: 6, discovered: finds(3, 4), shelfClaimed: [1, 2],
    skills: { steady: 2 }, hammerCracks: { magnet: 900, standard: 800 }, highFives: 12, critter: { caught: 9, lastAt: 5 },
    titan: { ...titan, medals: cracks(2, 1), attempts: cracks(2, 3), best: cracks(2, 900) },
    records: { bestSize: finds(3, 80), bestFever: 90_000, bestStreak: 41, bestRecut: 70_000 },
    vault: { ...vault, keys: 6, keysEarned: 21, keysSpent: 15, opens: 15, seed: 77, dust: 90, dustEarned: 90, gifted: true, sinceEpic: 3, crackMeter: 20,
      owned: Object.fromEntries(skins.slice(0, 11).map((id, i) => [id, i < 4 ? 2 : 1])), worn: skins[3] },
    dig: { ...defaultDig(), opened: true, lanterns: 1, ore: 340, bestFloor: 6, runs: 9, milestones: [5], gear: { picks: 2, lamp: 1, satchel: 1, rope: 0, assay: 0 } },
    // the middle of a season: seven levels reached, five collected
    pass: { ...base.pass, season: seasonOf(day), xp: 7 * base.pass.per + 40, claimed: range(5), day, daily: [] },
  };
  const late = {
    ...mid, coins: 9e12, gems: 9000, lifetimeCoins: 4e13, hammerLevel: 95, luckLevel: 45, chiselLevel: 22, unlockedTier: 9, selectedTier: 8, artisanLevel: 46,
    artisanXp: 900, claimedLevels: range(45).slice(1), totalCracks: 9500, rockCount: 9500, tierCracks: cracks(9, 1055), totalShards: 3, shardFloor: 5,
    ownedHammers: ['magnet', 'guard', 'fever', 'prism', 'lucky', 'cosmic'], equippedHammer: 'cosmic', chestsReady: 2, chestKeys: 2, dailyCount: 30,
    discovered: finds(8, 9), shelfClaimed: range(8), titan: { ...mid.titan, medals: [3, 3, 3, 2, 2, 1, 1, 0, 0] }, radiant: finds(3, 1),
    dig: { ...mid.dig, bestFloor: 16, runs: 60, milestones: [5, 10, 15] },
  };
  const eight = {
    ...late, forge: { cosmic: 2, magnet: 1 }, chapters: { 1: 5, 2: 5, 3: 3 }, roadExtra: { paid: [42, 44], late: [], given: [], past: 0 },
    buddies: {
      owned: { pip: { rocks: 900, seen: true }, golem: { rocks: 120, seen: true }, quill: { rocks: 5, seen: false } }, lead: 'pip', helpers: ['golem'], wears: null,
      eggs: [{ n: 9, kind: 'workshop', holds: 'flint', rocks: 22, need: 60 }, { n: 10, kind: 'feat', holds: 'emberpup', rocks: 0, need: 60, from: 'furnace' }],
      meter: 130, laid: 10, sinceEpic: 2, seed: 4242, feats: ['furnace'], given: ['first', ...range(5).map((n) => `shelf-${n}`), 'chapter-1', 'chapter-2', 'road-42'], firstDone: true,
    },
  };
  const floor = makeFloor(99, 5);
  const all: Record<string, Raw> = {
    new: {}, early, mid, late: eight,
    v1: asVersion(mid, 1), v2: asVersion(early, 2), v3: asVersion(mid, 3), v4: asVersion(mid, 4), v5: asVersion(late, 5), v6: asVersion(late, 6), v7: asVersion(late, 7),
    'v7 fresh': asVersion(early, 7),
    broken: {
      version: 'x', coins: 700, gems: 'many', hammerLevel: null, luckLevel: [3], chiselLevel: {}, unlockedTier: 3, tierCracks: 'none', discovered: [1], shelfClaimed: { 0: 1 },
      ownedHammers: ['magnet', 4, null], equippedHammer: 7, goals: [{}, null, 3], tips: [1, 'fever'], skills: 'all', titan: [], dig: { run: { phase: 'floor', floor: 3 }, gear: 4 },
      vault: { keys: 5, owned: { nothing: 2 }, unseen: [{}] }, pass: { xp: 'a', daily: [null] }, buddies: { eggs: [{}], owned: [] }, forge: [9], chapters: 'x',
      roadExtra: { paid: 'all', elsewhere: [1, 'road-x', 'road-4'] }, records: null, critter: 3, lastSeen: 'now', dailyLast: 20260101,
    },
    'half gone': { version: 2, coins: 5e5, totalCracks: 600, unlockedTier: 3, artisanLevel: 12, vault: null, titan: null, dig: null, pass: null, buddies: null, chiselLevel: 6 },
    '300 keys': { ...mid, vault: { ...mid.vault, keys: 300, keysEarned: 315 } },
    'full shelves': {
      ...eight, discovered: finds(MAX_TIER, 60), shelfClaimed: range(MAX_TIER), radiant: finds(MAX_TIER, 2), tierCracks: cracks(MAX_TIER, 3000), totalCracks: 27_000,
      titan: { ...titan, medals: range(MAX_TIER).map(() => 3), stars: range(MAX_TIER).map(() => 511), starChest: 1 },
      vault: { ...mid.vault, owned: Object.fromEntries(skins.map((id) => [id, 5])), seen: skins, radiantRowPaid: range(MAX_TIER) },
      buddies: { ...eight.buddies, owned: Object.fromEntries(BUDDIES.map((b) => [b.id, { rocks: 9000, seen: true }])), eggs: [] },
    },
    'past level 60': { ...asVersion(late, 3), artisanLevel: 83, claimedLevels: range(70).slice(1) },
    stars: { ...eight, artisanLevel: 60, masteryStars: 14, claimedLevels: range(60).slice(1), roadExtra: { paid: [42, 44, 47], late: [47], given: [], past: 9 } },
    'in a dig': {
      ...mid, dig: { ...mid.dig, run: {
        seed: 99, floor: 5, swings: 11, used: 30, cells: floor.cells, boss: floor.boss, haul: { coins: 5e5, gems: 7, ore: 60 }, relics: [], offer: [], chain: 2, phase: 'floor',
        hammer: 'magnet', spent: [],
      } },
    },
    unseen: { ...mid, vault: { ...mid.vault, unseen: [{ skinId: skins[3], duplicate: true, dust: 5 }] } },
  };
  return JSON.parse(JSON.stringify(all)) as Record<string, Raw>;
}

export interface Bench {
  engine: Engine;
  events: GameEvent[];
  text(): string;
  clock: { now: number };
  backend: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
}

/** The game opened on this text, begun as a page would begin it. */
export function openGame(raw: Raw | string, now: number, backend?: Bench['backend']): Bench {
  let memory: string | null = typeof raw === 'string' ? raw : JSON.stringify(raw);
  const clock = { now };
  let dice = 4321;
  const own = backend ?? { getItem: () => memory, setItem: (_k: string, v: string) => void (memory = v), removeItem: () => void (memory = null) };
  const engine = createEngine({
    storage: createStorage(own), now: () => clock.now, rng: () => (dice = (dice * 16_807) % 2_147_483_647) / 2_147_483_647, perks: true,
  });
  const events: GameEvent[] = [];
  engine.on((e) => events.push(e));
  engine.update(1 / 60);
  return { engine, events, text: () => own.getItem('geode_crack_v2') ?? '{}', clock, backend: own };
}

/** Takes everything that can be taken without paying. */
export function collect(engine: Engine): void {
  for (const level of engine.levelRoad().claimable) engine.claimLevel(level);
  for (const goal of engine.goals()) if (goal.done) engine.claimGoal(goal.slot);
  while (engine.chest().ready > 0) engine.openChest();
  if (engine.daily().claimable) engine.claimDaily();
  engine.pass.claimAll();
  for (let t = 1; t <= MAX_TIER; t++) engine.claimShelf(t);
  while (engine.view().egg?.share === 1 && engine.hatch());
}

export function play({ engine, clock }: Bench, minutes: number, taking = true): void {
  engine.setTutorial(99);
  let rest = 0;
  let shop = 0;
  for (let t = 0; t < minutes * 60;) {
    const v = engine.view();
    const near = v.phase === 'IDLE' && rest <= 0;
    const dt = near ? Math.max(0.004, Math.min(0.05, Math.abs(v.needle - v.zones.center) * 0.8)) : 0.05;
    t += dt;
    clock.now += dt * 1000;
    rest -= dt;
    shop -= dt;
    engine.update(dt);
    if (v.recutOffer) engine.sellOffer();
    else if (rest <= 0 && (v.frenzy || v.megaSpots || (near && Math.abs(v.needle - v.zones.center) < 0.02))) {
      engine.tap();
      rest = 0.4;
    }
    if (taking && shop <= 0) {
      collect(engine);
      shop = 5;
    }
  }
}
