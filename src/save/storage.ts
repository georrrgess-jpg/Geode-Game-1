/**
 * Persistence (Agent 7). Every localStorage access is guarded: in a sandboxed frame even reading
 * `window.localStorage` can throw, and then the save lives in memory for the rest of the session.
 */
import { CRYSTALS, HAMMERS, MAX_TIER } from '../data/catalog';
import { FEVER_EVERY, xpForLevel } from '../game/balance';
import type { EquippedHammer, HammerId, SaveState, SaveStorage } from '../shared/types';

export const SAVE_KEY = 'geode_crack_v2';

/** Ceilings that only a corrupted or hand-edited save can reach. */
const MAX_AMOUNT = 1e18;
const MAX_LEVEL = 999;

const CRYSTAL_IDS = new Set(CRYSTALS.map((c) => c.id));
const HAMMER_IDS = new Set<string>(HAMMERS.map((h) => h.id));

export function defaultSave(now: number = Date.now()): SaveState {
  return {
    version: 2, coins: 0, gems: 0, lifetimeCoins: 0, hammerLevel: 1, luckLevel: 1, chiselLevel: 0,
    unlockedTier: 1, selectedTier: 1, artisanLevel: 1, artisanXp: 0, tierCracks: [0, 0, 0, 0, 0, 0, 0, 0],
    discovered: {}, shelfClaimed: [], ownedHammers: [], equippedHammer: 'standard', totalShards: 0,
    totalCracks: 0, rockCount: 0, feverCharge: 0, muted: false, music: true, lastSeen: now,
  };
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** A whole number in [min, max]; anything that is not a finite number becomes `fallback`. */
function int(v: unknown, min: number, max: number, fallback: number = min): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(v)));
}

const bool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);

const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** Turns anything at all into a valid SaveState, keeping every field that is still usable. */
export function sanitizeSave(raw: unknown, now: number = Date.now()): SaveState {
  const base = defaultSave(now);
  if (!isRecord(raw)) return base;

  const artisanLevel = int(raw.artisanLevel, 1, MAX_LEVEL);
  const unlockedTier = int(raw.unlockedTier, 1, MAX_TIER);
  const cracks = list(raw.tierCracks);

  const discovered: Record<string, number> = {};
  if (isRecord(raw.discovered)) {
    for (const [id, count] of Object.entries(raw.discovered)) {
      const n = int(count, 0, MAX_AMOUNT);
      if (CRYSTAL_IDS.has(id) && n > 0) discovered[id] = n;
    }
  }

  const shelfClaimed = [...new Set(list(raw.shelfClaimed))].filter(
    (t): t is number => typeof t === 'number' && Number.isInteger(t) && t >= 1 && t <= MAX_TIER,
  );
  const ownedHammers = [...new Set(list(raw.ownedHammers))].filter(
    (h): h is HammerId => typeof h === 'string' && HAMMER_IDS.has(h),
  );
  const equippedHammer: EquippedHammer =
    ownedHammers.find((h) => h === raw.equippedHammer) ?? 'standard';

  const seen = raw.lastSeen;
  const lastSeen = typeof seen === 'number' && Number.isFinite(seen) && seen > 0 ? Math.min(seen, now) : now;

  return {
    version: 2,
    coins: int(raw.coins, 0, MAX_AMOUNT),
    gems: int(raw.gems, 0, MAX_AMOUNT),
    lifetimeCoins: int(raw.lifetimeCoins, 0, MAX_AMOUNT),
    hammerLevel: int(raw.hammerLevel, 1, MAX_LEVEL),
    luckLevel: int(raw.luckLevel, 1, MAX_LEVEL),
    chiselLevel: int(raw.chiselLevel, 0, MAX_LEVEL),
    unlockedTier,
    selectedTier: int(raw.selectedTier, 1, unlockedTier),
    artisanLevel,
    artisanXp: int(raw.artisanXp, 0, xpForLevel(artisanLevel) - 1),
    tierCracks: base.tierCracks.map((_, i) => int(cracks[i], 0, MAX_AMOUNT)),
    discovered,
    shelfClaimed,
    ownedHammers,
    equippedHammer,
    totalShards: int(raw.totalShards, 0, MAX_AMOUNT),
    totalCracks: int(raw.totalCracks, 0, MAX_AMOUNT),
    rockCount: int(raw.rockCount, 0, MAX_AMOUNT),
    feverCharge: int(raw.feverCharge, 0, FEVER_EVERY),
    muted: bool(raw.muted, base.muted),
    music: bool(raw.music, base.music),
    lastSeen,
  };
}

type Backend = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function browserStorage(): Backend | null {
  try {
    return typeof window !== 'undefined' ? (window.localStorage ?? null) : null;
  } catch {
    return null;
  }
}

function parse(json: string | null): SaveState {
  if (json === null) return defaultSave();
  try {
    return sanitizeSave(JSON.parse(json));
  } catch {
    return defaultSave();
  }
}

/** backend defaults to window.localStorage when available. */
export function createStorage(backend?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>): SaveStorage {
  const store = backend ?? browserStorage();
  let memory: string | null = null;
  /** True once a write or removal failed: the backend is then older than the in-memory copy. */
  let backendStale = false;

  return {
    load(): SaveState {
      if (store && !backendStale) {
        try {
          return parse(store.getItem(SAVE_KEY) ?? memory);
        } catch {
          // Unreadable backend: fall through to the in-memory copy.
        }
      }
      return parse(memory);
    },
    save(state: SaveState): void {
      try {
        memory = JSON.stringify(state);
      } catch {
        return;
      }
      if (!store) return;
      try {
        store.setItem(SAVE_KEY, memory);
        backendStale = false;
      } catch {
        backendStale = true;
      }
    },
    clear(): void {
      memory = null;
      if (!store) return;
      try {
        store.removeItem(SAVE_KEY);
        backendStale = false;
      } catch {
        backendStale = true;
      }
    },
  };
}
