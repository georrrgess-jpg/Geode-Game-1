/**
 * The Treasure Vault's rules: keys in, skins out. No DOM, no timers; chance and the clock are injected.
 * The outcome of every open is fixed by the save's seed and written down before anything is shown.
 */
import { CRYSTALS } from '../data/catalog';
import { SKINS, skinById } from './catalog';
import {
  type SkinDef, CRACKS_PER_KEY, CRAFT_COST, DUPLICATE_DUST, KEY_REWARD, PITY, SKIN_RARITIES, SKIN_RARITY,
  type KeySource, type OpenResult, type SkinRarity, type VaultSave, type VaultView,
} from './types';

const MAX_COUNT = 1e9;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** A claim dated further ahead than this means the device clock was wrong when it was made. */
const CLOCK_SLACK_MS = 2 * 86_400_000;

export function defaultVault(): VaultSave {
  return {
    keys: 0, owned: {}, worn: null, sinceEpic: 0, sinceLegendary: 0, sinceCelestial: 0, opens: 0, dust: 0,
    crackMeter: 0, wantedClaimed: '', keysEarned: 0, keysSpent: 0, dustEarned: 0, dustSpent: 0, seed: 0,
    gifted: false, wantedDay: '', wantedId: '', unseen: [],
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
  const wantedClaimed = main.wantedClaimed > other.wantedClaimed ? main.wantedClaimed : other.wantedClaimed;
  return {
    keys,
    owned,
    worn: main.worn ?? (main.opens >= other.opens ? null : other.worn),
    sinceEpic: far.sinceEpic,
    sinceLegendary: far.sinceLegendary,
    sinceCelestial: far.sinceCelestial,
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
    unseen: far.unseen,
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

/** A rarity by the published odds, never below `floor` (a guarantee coming due). */
export function rollRarity(rand: number, floor = 0): SkinRarity {
  const pool = SKIN_RARITIES.slice(floor);
  const total = pool.reduce((n, r) => n + SKIN_RARITY[r].odds, 0);
  let left = rand * total;
  for (const r of pool) {
    left -= SKIN_RARITY[r].odds;
    if (left < 0) return r;
  }
  return pool[pool.length - 1]!;
}

/** In the vault's pool, as opposed to won some other way. */
export const inVault = (s: SkinDef): boolean => (s.source ?? 'vault') === 'vault';

export function rollSkin(rarity: SkinRarity, rand: number): string {
  const pool = SKINS.filter((s) => s.rarity === rarity && inVault(s));
  return pool[Math.min(pool.length - 1, Math.floor(rand * pool.length))]!.id;
}

/** The lowest rarity the next open may give, from the three guarantees. */
export function pityFloor(v: Pick<VaultSave, 'sinceEpic' | 'sinceLegendary' | 'sinceCelestial'>): number {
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
}

/** The vault over a save. Every method only changes `data()`; the caller saves and announces. */
export interface VaultModel {
  view(): VaultView;
  earn(source: KeySource, times?: number): number;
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
}

export function createVault(deps: VaultDeps): VaultModel {
  /** Today's wanted crystal: a Rare from a place the player can reach, the same all day. */
  function wantedId(): string {
    const v = deps.data();
    const day = deps.today();
    if (!day) return '';
    const tier = deps.unlockedTier();
    const pinned = CRYSTALS.find((c) => c.id === v.wantedId);
    if (v.wantedDay === day && pinned && pinned.tier <= tier) return pinned.id;
    // Picking again on the same day (after starting over) must not offer a second payment.
    const pool = CRYSTALS.filter((c) => c.rarity === 'RARE' && c.tier <= tier);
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

  function earn(source: KeySource, times = 1): number {
    const v = deps.data();
    const n = Math.max(0, Math.min(MAX_COUNT - v.keys, KEY_REWARD[source] * times));
    v.keys += n;
    v.keysEarned += n;
    return n;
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
      },
      crackMeter: { have: v.crackMeter, need: CRACKS_PER_KEY },
      wanted: id ? { crystalId: id, done: !wantedOpen(), keys: KEY_REWARD.wanted } : null,
      unseen: v.unseen,
    };
  }

  function openOne(): OpenResult {
    const v = deps.data();
    const rand = mix(v.seed ^ Math.imul(v.opens + 1, 0x9e3779b1));
    const rarity = rollRarity(rand(), pityFloor(v));
    const skinId = rollSkin(rarity, rand());
    const rank = rarityRank(rarity);
    v.opens++;
    v.sinceEpic = rank >= rarityRank('EPIC') ? 0 : v.sinceEpic + 1;
    v.sinceLegendary = rank >= rarityRank('LEGENDARY') ? 0 : v.sinceLegendary + 1;
    v.sinceCelestial = rank >= rarityRank('CELESTIAL') ? 0 : v.sinceCelestial + 1;
    const had = v.owned[skinId] ?? 0;
    v.owned = { ...v.owned, [skinId]: had + 1 };
    const dust = had > 0 ? DUPLICATE_DUST[rarity] : 0;
    v.dust += dust;
    v.dustEarned += dust;
    return { skinId, rarity, duplicate: had > 0, dust };
  }

  return {
    view,
    earn,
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
      return true;
    },
    grant(id) {
      const v = deps.data();
      if (!skinById(id) || v.owned[id]) return false;
      v.owned = { ...v.owned, [id]: 1 };
      return true;
    },
    acknowledge() {
      const v = deps.data();
      if (!v.unseen.length) return false;
      v.unseen = [];
      return true;
    },
  };
}
