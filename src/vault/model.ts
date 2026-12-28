/**
 * The Treasure Vault's rules: keys in, skins out. No DOM, no timers; chance and the clock are injected.
 * The outcome of every open is fixed by the save's seed and written down before anything is shown.
 */
import { CRYSTALS, MAX_TIER } from '../data/catalog';
import { SKINS, skinById } from './catalog';
import { starsBeforeV8 } from './stars';
import {
  type SkinDef, type SkinOdds, BOSS_KEY_FLOOR, BOSS_KEYS_A_DAY, CRACKS_PER_KEY, CRAFT_COST, DUPLICATE_DUST, KEY_REWARD, PITY, SKIN_RARITIES, SKIN_RARITY,
  type KeySource, type OpenResult, type SkinRarity, type VaultSave, type VaultView,
} from './types';

const MAX_COUNT = 1e9;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** A claim dated further ahead than this means the device clock was wrong when it was made. */
const CLOCK_SLACK_MS = 2 * 86_400_000;

export function defaultVault(): VaultSave {
  return {
    keys: 0, owned: {}, worn: null, sinceEpic: 0, sinceLegendary: 0, sinceCelestial: 0, sincePrimordial: 0, opens: 0, dust: 0,
    crackMeter: 0, wantedClaimed: '', keysEarned: 0, keysSpent: 0, dustEarned: 0, dustSpent: 0, seed: 0,
    gifted: false, wantedDay: '', wantedId: '', unseen: [],
    favourites: [], pinned: null, seen: [], starFloor: {}, radiantRowPaid: [], bossDay: '', bossCount: 0,
  };
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const int = (v: unknown, max: number = MAX_COUNT): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0;

const date = (v: unknown): string => (typeof v === 'string' && DATE.test(v) ? v : '');

const CRYSTAL_IDS = new Set(CRYSTALS.map((c) => c.id));

function sanitizeFinds(raw: unknown, owned: Record<string, number>): OpenResult[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 10).flatMap((find: unknown) => {
    const skin = isRecord(find) && typeof find.skinId === 'string' ? skinById(find.skinId) : undefined;
    if (!isRecord(find) || !skin || !owned[skin.id]) return [];
    return [{ skinId: skin.id, rarity: skin.rarity, duplicate: find.duplicate === true, dust: int(find.dust) }];
  });
}

/** Ids of skins the player owns, each once. */
const ownedIds = (raw: unknown, owned: Record<string, number>): string[] =>
  Array.isArray(raw) ? [...new Set(raw as unknown[])].filter((id): id is string => typeof id === 'string' && !!owned[id]) : [];

/** Written down once, by the rule of the day the save was made, and only ever kept from then on. */
function starFloors(raw: unknown, owned: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id in owned) {
    const n = isRecord(raw) ? int(raw[id], 4) : raw === undefined ? starsBeforeV8(owned[id]!) : 0;
    if (n > 0) out[id] = n;
  }
  return out;
}

const places = (raw: unknown): number[] =>
  (Array.isArray(raw) ? [...new Set(raw as unknown[])] : [])
    .filter((t): t is number => Number.isInteger(t) && (t as number) >= 1 && (t as number) <= MAX_TIER).sort((a, b) => a - b);

/** Anything at all becomes a valid vault; a save from before the vault gets an empty one. */
export function sanitizeVault(raw: unknown): VaultSave {
  const base = defaultVault();
  if (!isRecord(raw)) return base;

  const owned: Record<string, number> = {};
  if (isRecord(raw.owned)) {
    for (const skin of SKINS) {
      const n = int(raw.owned[skin.id]);
      if (n > 0) owned[skin.id] = n;
    }
  }
  const keys = int(raw.keys);
  const dust = int(raw.dust);
  const keysSpent = int(raw.keysSpent);
  const dustSpent = int(raw.dustSpent);
  // The balance on show is what counts; the totals are raised to agree with it.
  const worn = typeof raw.worn === 'string' && owned[raw.worn] ? raw.worn : null;
  return {
    keys,
    owned,
    worn,
    sinceEpic: int(raw.sinceEpic, PITY.EPIC - 1),
    sinceLegendary: int(raw.sinceLegendary, PITY.LEGENDARY - 1),
    sinceCelestial: int(raw.sinceCelestial, PITY.CELESTIAL - 1),
    sincePrimordial: int(raw.sincePrimordial, PITY.PRIMORDIAL - 1),
    opens: int(raw.opens),
    dust,
    crackMeter: int(raw.crackMeter, CRACKS_PER_KEY - 1),
    wantedClaimed: date(raw.wantedClaimed),
    keysEarned: keysSpent + keys,
    keysSpent,
    dustEarned: dustSpent + dust,
    dustSpent,
    seed: int(raw.seed, 0xffff_ffff),
    gifted: raw.gifted === true,
    wantedDay: date(raw.wantedDay),
    wantedId: typeof raw.wantedId === 'string' && CRYSTAL_IDS.has(raw.wantedId) ? raw.wantedId : '',
    unseen: sanitizeFinds(raw.unseen, owned),
    favourites: ownedIds(raw.favourites, owned),
    pinned: typeof raw.pinned === 'string' && skinById(raw.pinned) && !owned[raw.pinned] ? raw.pinned : null,
    // a cabinet from before the "new" marks has been looked at long ago
    seen: raw.seen === undefined ? Object.keys(owned) : ownedIds(raw.seen, owned),
    starFloor: starFloors(raw.starFloor, owned),
    radiantRowPaid: places(raw.radiantRowPaid),
    bossDay: date(raw.bossDay),
    bossCount: int(raw.bossCount),
  };
}

/**
 * Two copies of one player's vault (this device and the account). `main` is the copy the game goes
 * on with. No skin is lost and nothing is paid twice: totals take the larger of the two, never the sum,
 * so a key spent on either copy stays spent.
 */
export function mergeVault(main: VaultSave, other: VaultSave): VaultSave {
  const owned: Record<string, number> = {};
  for (const skin of SKINS) {
    const n = Math.max(main.owned[skin.id] ?? 0, other.owned[skin.id] ?? 0);
    if (n > 0) owned[skin.id] = n;
  }
  const keysEarned = Math.max(main.keysEarned, other.keysEarned);
  const keysSpent = Math.max(main.keysSpent, other.keysSpent);
  const dustEarned = Math.max(main.dustEarned, other.dustEarned);
  const dustSpent = Math.max(main.dustSpent, other.dustSpent);
  const keys = Math.max(0, keysEarned - keysSpent);
  const dust = Math.max(0, dustEarned - dustSpent);
  /** The copy that has opened more knows the state of the guarantees. */
  const far = other.opens > main.opens ? other : main;
  const starFloor: Record<string, number> = {};
  for (const id in owned) {
    const n = Math.max(main.starFloor[id] ?? 0, other.starFloor[id] ?? 0);
    if (n > 0) starFloor[id] = n;
  }
  const both = <T>(a: readonly T[], b: readonly T[]): T[] => [...new Set([...a, ...b])];
  /** The copy that has seen the later day counts its bosses; on the same day the larger count holds. */
  const dug = main.bossDay === other.bossDay ? (main.bossCount >= other.bossCount ? main : other)
    : main.bossDay > other.bossDay ? main : other;
  const wantedClaimed = main.wantedClaimed > other.wantedClaimed ? main.wantedClaimed : other.wantedClaimed;
  return {
    keys,
    owned,
    worn: main.worn ?? (main.opens >= other.opens ? null : other.worn),
    sinceEpic: far.sinceEpic,
    sinceLegendary: far.sinceLegendary,
    sinceCelestial: far.sinceCelestial,
    sincePrimordial: far.sincePrimordial,
    opens: far.opens,
    dust,
    crackMeter: main.crackMeter,
    wantedClaimed,
    keysEarned: keysSpent + keys,
    keysSpent,
    dustEarned: dustSpent + dust,
    dustSpent,
    seed: far.seed || main.seed || other.seed,
    gifted: main.gifted || other.gifted,
    wantedDay: main.wantedDay,
    wantedId: main.wantedId,
    // a prize this copy has opened and not shown yet goes first
    unseen: main.unseen.length ? main.unseen : far.unseen,
    favourites: both(main.favourites, other.favourites),
    pinned: main.pinned && !owned[main.pinned] ? main.pinned : null,
    seen: both(main.seen, other.seen),
    starFloor,
    radiantRowPaid: both(main.radiantRowPaid, other.radiantRowPaid).sort((a, b) => a - b),
    bossDay: dug.bossDay,
    bossCount: dug.bossCount,
  };
}

/** A small fast generator (mulberry32) over a 32-bit state. */
function mix(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 0x1_0000_0000;
  };
}

const hash = (text: string): number => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
};

export const rarityRank = (r: SkinRarity): number => SKIN_RARITIES.indexOf(r);

/** In the vault's pool, as opposed to won some other way. */
export const inVault = (s: SkinDef): boolean => (s.source ?? 'vault') === 'vault';

type Pools = Record<SkinRarity, readonly SkinDef[]>;
const sorted = new WeakMap<readonly SkinDef[], Pools>();
/** The vault's skins by rarity. Sorted once: the view asks every frame. */
function poolsOf(skins: readonly SkinDef[]): Pools {
  let pools = sorted.get(skins);
  if (!pools) {
    pools = Object.fromEntries(SKIN_RARITIES.map((r) => [r, skins.filter((s) => s.rarity === r && inVault(s))])) as unknown as Pools;
    sorted.set(skins, pools);
  }
  return pools;
}

/** The one table behind every roll and every number on screen: a rarity without skins is skipped and the rest scaled up. */
function oddsTable(skins: readonly SkinDef[], floor = 0): { rarity: SkinRarity; chance: number }[] {
  const pools = poolsOf(skins);
  const stocked = SKIN_RARITIES.filter((r) => pools[r].length > 0);
  const from = stocked.filter((r) => rarityRank(r) >= floor);
  // nothing that high yet: the best there is
  const open = from.length ? from : stocked.slice(-1);
  const total = open.reduce((n, r) => n + SKIN_RARITY[r].odds, 0);
  return open.map((rarity) => ({ rarity, chance: SKIN_RARITY[rarity].odds / total }));
}

/** The chances as a screen shows them, with how much of each rarity is owned. */
export function shownOdds(skins: readonly SkinDef[] = SKINS, owned: Readonly<Record<string, number>> = {}): SkinOdds[] {
  const pools = poolsOf(skins);
  return oddsTable(skins).map(({ rarity, chance }) => ({
    rarity, chance, total: pools[rarity].length, have: pools[rarity].filter((s) => owned[s.id]).length,
  }));
}

/** A rarity by the published odds, never below `floor` (a guarantee coming due). */
export function rollRarity(rand: number, floor = 0, skins: readonly SkinDef[] = SKINS): SkinRarity {
  const table = oddsTable(skins, floor);
  let left = rand;
  for (const { rarity, chance } of table) {
    left -= chance;
    if (left < 0) return rarity;
  }
  return table[table.length - 1]!.rarity;
}

/** A skin of this rarity. One already owned is drawn once more with `again`, so a full cabinet is not forever away. */
export function rollSkin(
  rarity: SkinRarity, rand: number, again = rand, owned: Readonly<Record<string, number>> = {}, skins: readonly SkinDef[] = SKINS,
): string {
  const pool = poolsOf(skins)[rarity];
  const at = (x: number): string => pool[Math.min(pool.length - 1, Math.floor(x * pool.length))]!.id;
  const first = at(rand);
  return owned[first] ? at(again) : first;
}

type Pity = Pick<VaultSave, 'sinceEpic' | 'sinceLegendary' | 'sinceCelestial' | 'sincePrimordial'>;

/** The lowest rarity the next open may give, from the four guarantees. */
export function pityFloor(v: Pity, skins: readonly SkinDef[] = SKINS): number {
  // the count toward a Primordial goes on while there is none to give, and is honoured once there is
  if (v.sincePrimordial >= PITY.PRIMORDIAL - 1 && poolsOf(skins).PRIMORDIAL.length) return rarityRank('PRIMORDIAL');
  if (v.sinceCelestial >= PITY.CELESTIAL - 1) return rarityRank('CELESTIAL');
  if (v.sinceLegendary >= PITY.LEGENDARY - 1) return rarityRank('LEGENDARY');
  if (v.sinceEpic >= PITY.EPIC - 1) return rarityRank('EPIC');
  return 0;
}

export interface VaultDeps {
  data(): VaultSave;
  /** Past the tutorial: the vault can be seen and opened. */
  unlocked(): boolean;
  unlockedTier(): number;
  /** The player's local day, YYYY-MM-DD ('' if the clock is unreadable). */
  today(): string;
  rng(): number;
  /** Skins won elsewhere that dust may now make. */
  craftable?(id: string): boolean;
  /** The skins there are; the catalogue unless a test brings its own. */
  skins?: readonly SkinDef[];
}

/** The vault over a save. Every method only changes `data()`; the caller saves and announces. */
export interface VaultModel {
  view(): VaultView;
  /** Pay what the source pays, or this many keys. */
  earn(source: KeySource, keys?: number): number;
  /** A Deep Dig boss is down: the first few a day pay, and every one deep down. */
  boss(floor: number): number;
  /** A place's Radiant row is full: pays once, ever. */
  radiantRow(tier: number): number;
  /** Hand over the welcome keys once the vault is open to the player. Returns the keys given. */
  welcome(): number;
  /** One crack of the player's own: fills the key meter and may find the wanted crystal. */
  crack(crystalIds: string[]): Array<{ source: KeySource; keys: number }>;
  open(count: number): OpenResult[] | null;
  wear(id: string | null): boolean;
  craft(id: string): boolean;
  /** Hand over a skin won elsewhere. False if it was already owned. */
  grant(id: string): boolean;
  /** The last opening has been shown. False if there was nothing waiting. */
  acknowledge(): boolean;
  favourite(id: string): boolean;
  pin(id: string | null): boolean;
  markSeen(id: string): boolean;
  /** The next open gives this skin, or one of this rarity (tests and film strips). */
  rig(next: { id?: string; rarity?: SkinRarity }): void;
}

export function createVault(deps: VaultDeps): VaultModel {
  const skins = deps.skins ?? SKINS;
  let rigged: { id?: string; rarity?: SkinRarity } | null = null;

  /** Today's wanted crystal: a Rare from one of the two newest places, the same all day. */
  function wantedId(): string {
    const v = deps.data();
    const day = deps.today();
    if (!day) return '';
    const tier = deps.unlockedTier();
    const pinned = CRYSTALS.find((c) => c.id === v.wantedId);
    if (v.wantedDay === day && pinned && pinned.tier <= tier) return pinned.id;
    // Picking again on the same day (after starting over) must not offer a second payment.
    const pool = CRYSTALS.filter((c) => c.rarity === 'RARE' && c.tier <= tier && c.tier >= tier - 1);
    const picked = pool[hash(`wanted ${day}`) % pool.length];
    v.wantedDay = day;
    v.wantedId = picked?.id ?? '';
    return v.wantedId;
  }

  function wantedOpen(): boolean {
    const last = deps.data().wantedClaimed;
    const day = deps.today();
    return !!day && (last === '' || day > last || Date.parse(last) - Date.parse(day) > CLOCK_SLACK_MS);
  }

  function earn(source: KeySource, keys = KEY_REWARD[source]): number {
    const v = deps.data();
    const n = Math.max(0, Math.min(MAX_COUNT - v.keys, Math.floor(keys)));
    v.keys += n;
    v.keysEarned += n;
    return n;
  }

  /** Bosses beaten today, or 0 on a new day. A clock set back a little stays on the later day. */
  function bossesToday(): number {
    const { bossDay, bossCount } = deps.data();
    const day = deps.today();
    return !day || (bossDay !== '' && day <= bossDay && Date.parse(bossDay) - Date.parse(day) <= CLOCK_SLACK_MS) ? bossCount : 0;
  }

  /** A skin has arrived: a goal that was this skin is reached. */
  function arrived(id: string): void {
    const v = deps.data();
    if (v.pinned === id) v.pinned = null;
  }

  function view(): VaultView {
    const v = deps.data();
    const id = deps.unlocked() ? wantedId() : '';
    return {
      unlocked: deps.unlocked(),
      keys: v.keys,
      dust: v.dust,
      worn: v.worn,
      owned: v.owned,
      opens: v.opens,
      pity: {
        epic: PITY.EPIC - v.sinceEpic,
        legendary: PITY.LEGENDARY - v.sinceLegendary,
        celestial: PITY.CELESTIAL - v.sinceCelestial,
        primordial: Math.max(1, PITY.PRIMORDIAL - v.sincePrimordial),
      },
      odds: shownOdds(skins, v.owned),
      favourites: v.favourites,
      pinned: v.pinned,
      seen: v.seen,
      starFloor: v.starFloor,
      bossKeysLeft: Math.max(0, BOSS_KEYS_A_DAY - bossesToday()),
      crackMeter: { have: v.crackMeter, need: CRACKS_PER_KEY },
      wanted: id ? { crystalId: id, done: !wantedOpen(), keys: KEY_REWARD.wanted } : null,
      unseen: v.unseen,
    };
  }

  function openOne(): OpenResult {
    const v = deps.data();
    const rand = mix(v.seed ^ Math.imul(v.opens + 1, 0x9e3779b1));
    // the very first open of a save is never a Common
    const floor = Math.max(v.opens === 0 ? rarityRank('RARE') : 0, pityFloor(v, skins));
    let rarity = rollRarity(rand(), floor, skins);
    let skinId = rollSkin(rarity, rand(), rand(), v.owned, skins);
    if (rigged) {
      const want = rigged.id ? skinById(rigged.id) : undefined;
      if (want) [rarity, skinId] = [want.rarity, want.id];
      else if (rigged.rarity && poolsOf(skins)[rigged.rarity].length) {
        rarity = rigged.rarity;
        skinId = rollSkin(rarity, rand(), rand(), v.owned, skins);
      }
      rigged = null;
    }
    const rank = rarityRank(rarity);
    v.opens++;
    v.sinceEpic = rank >= rarityRank('EPIC') ? 0 : v.sinceEpic + 1;
    v.sinceLegendary = rank >= rarityRank('LEGENDARY') ? 0 : v.sinceLegendary + 1;
    v.sinceCelestial = rank >= rarityRank('CELESTIAL') ? 0 : v.sinceCelestial + 1;
    v.sincePrimordial = rarity === 'PRIMORDIAL' ? 0 : Math.min(PITY.PRIMORDIAL - 1, v.sincePrimordial + 1);
    const had = v.owned[skinId] ?? 0;
    v.owned = { ...v.owned, [skinId]: had + 1 };
    const dust = had > 0 ? DUPLICATE_DUST[rarity] : 0;
    v.dust += dust;
    v.dustEarned += dust;
    arrived(skinId);
    return { skinId, rarity, duplicate: had > 0, dust };
  }

  return {
    view,
    earn,
    boss(floor) {
      const v = deps.data();
      const today = bossesToday();
      v.bossDay = deps.today() > v.bossDay || today === 0 ? deps.today() : v.bossDay;
      v.bossCount = today + 1;
      return floor >= BOSS_KEY_FLOOR || today < BOSS_KEYS_A_DAY ? earn('boss') : 0;
    },
    radiantRow(tier) {
      const v = deps.data();
      if (v.radiantRowPaid.includes(tier)) return 0;
      v.radiantRowPaid = [...v.radiantRowPaid, tier].sort((a, b) => a - b);
      return earn('radiant');
    },
    welcome() {
      const v = deps.data();
      if (v.gifted || !deps.unlocked()) return 0;
      v.gifted = true;
      return earn('welcome');
    },
    crack(crystalIds) {
      const v = deps.data();
      const paid: Array<{ source: KeySource; keys: number }> = [];
      if (++v.crackMeter >= CRACKS_PER_KEY) {
        v.crackMeter = 0;
        paid.push({ source: 'cracks', keys: earn('cracks') });
      }
      if (deps.unlocked() && wantedOpen()) {
        const id = wantedId();
        if (id && crystalIds.includes(id)) {
          v.wantedClaimed = deps.today();
          paid.push({ source: 'wanted', keys: earn('wanted') });
        }
      }
      return paid;
    },
    open(count) {
      const v = deps.data();
      if (!deps.unlocked() || (count !== 1 && count !== 10) || v.keys < count) return null;
      if (!v.seed) v.seed = (Math.floor(deps.rng() * 0x1_0000_0000) >>> 0) || 1;
      v.keys -= count;
      v.keysSpent += count;
      const results = Array.from({ length: count }, openOne);
      v.unseen = results;
      return results;
    },
    wear(id) {
      const v = deps.data();
      if (id !== null && !v.owned[id]) return false;
      v.worn = id;
      return true;
    },
    craft(id) {
      const v = deps.data();
      const skin = skinById(id);
      if (!deps.unlocked() || !skin || v.owned[id] || !(inVault(skin) || deps.craftable?.(id)) || v.dust < CRAFT_COST[skin.rarity]) return false;
      v.dust -= CRAFT_COST[skin.rarity];
      v.dustSpent += CRAFT_COST[skin.rarity];
      v.owned = { ...v.owned, [id]: 1 };
      arrived(id);
      return true;
    },
    grant(id) {
      const v = deps.data();
      if (!skinById(id) || v.owned[id]) return false;
      v.owned = { ...v.owned, [id]: 1 };
      arrived(id);
      return true;
    },
    acknowledge() {
      const v = deps.data();
      if (!v.unseen.length) return false;
      v.unseen = [];
      return true;
    },
    favourite(id) {
      const v = deps.data();
      const was = v.favourites.includes(id);
      if (!was && !v.owned[id]) return false;
      v.favourites = was ? v.favourites.filter((x) => x !== id) : [...v.favourites, id];
      return !was;
    },
    pin(id) {
      const v = deps.data();
      if (id !== null && (!skinById(id) || v.owned[id])) return false;
      v.pinned = id;
      return true;
    },
    markSeen(id) {
      const v = deps.data();
      if (!v.owned[id] || v.seen.includes(id)) return false;
      v.seen = [...v.seen, id];
      return true;
    },
    rig(next) {
      rigged = next;
    },
  };
}
