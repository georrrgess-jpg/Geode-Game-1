/**
 * Persistence (Agent 7). Every localStorage access is guarded: in a sandboxed frame even reading
 * `window.localStorage` can throw, and then the save lives in memory for the rest of the session.
 */
import { CRYSTALS, getCrystal, getTier, HAMMERS, MAX_TIER } from '../data/catalog';
import { goalFor, targetBeforeV8, type PinnedGoal } from '../data/rewards';
import {
  ARTISAN_MAX, CHEST_EVERY, CHEST_KEY_SURE, FEVER_EVERY, FORTUNE_STARS_MAX, GOAL_SLOTS, legacyPowerCredit, legacyShardFloor, SKILL_MAX, SKILL_POINTS_MAX,
  SKILL_ROW_LEVELS, TUTORIAL_DONE, xpForLevel,
} from '../game/balance';
import { getSkill } from '../data/skills';
import { blankBuddies, buddiesOf } from '../buddy/save';
import { blankWardrobe, sanitiseWardrobe } from '../vault/capsule';
import { sanitiseChapters } from '../game/chapters';
import { sanitiseForge, sanitiseGemBoosts } from '../game/forging';
import { blankRoadExtra, sanitiseRoadExtra } from '../game/roadExtra';
import { DIG_HAMMERS } from '../dig/data';
import { defaultDig, sanitizeDig } from '../dig/model';
import { defaultVault, sanitizeVault } from '../vault/model';
import { defaultTitan, sanitizeTitan } from '../titan/save';
import { defaultPass, keysOwedFromV7, sanitizePass } from '../pass/save';
import { joinTabs } from './merge';
import type { EquippedHammer, GoalState, HammerId, SaveState, SaveStorage, SkillId } from '../shared/types';

export const SAVE_KEY = 'geode_crack_v2';

/** Ceilings that only a corrupted or hand-edited save can reach. */
export const MAX_AMOUNT = 1e18;
export const MAX_LEVEL = 999;
export const MAX_CHESTS = 999;
export const MAX_BOOST = 100_000;
const MAX_GOAL_INDEX = 1_000_000;
const MAX_TIPS = 200;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const CRYSTAL_IDS = new Set(CRYSTALS.map((c) => c.id));
const HAMMER_IDS = new Set<string>([...HAMMERS.map((h) => h.id), ...DIG_HAMMERS]);

export function defaultSave(now: number = Date.now()): SaveState {
  return {
    version: 2, coins: 0, gems: 0, lifetimeCoins: 0, hammerLevel: 1, luckLevel: 1, chiselLevel: 0,
    unlockedTier: 1, selectedTier: 1, artisanLevel: 1, artisanXp: 0, tierCracks: Array.from({ length: MAX_TIER }, () => 0),
    discovered: {}, shelfClaimed: [], ownedHammers: [], equippedHammer: 'standard', totalShards: 0, shardFloor: 0,
    totalCracks: 0, rockCount: 0, feverCharge: 0, muted: false, music: true, lastSeen: now,
    claimedLevels: [], goals: [], nextGoalIndex: 0, chestCharge: 0, chestsReady: 0, boostCracks: 0,
    dailyLast: '', dailyCount: 0, tutorial: 0, tips: [], musicVol: 0.8, sfxVol: 1, haptics: true,
    skills: {}, hammerCracks: {}, masteryStars: 0, powerCredit: 0, dig: defaultDig(), vault: defaultVault(),
    titan: defaultTitan(), radiant: {}, radiantDry: 0, pass: defaultPass(), critter: { caught: 0, lastAt: 0 }, highFives: 0,
    records: { bestSize: {}, bestFever: 0, bestStreak: 0, bestRecut: 0 },
    chestKey: false, chestKeys: 0, chestDry: 1, freeCut: true, fortuneStar: 0,
    buddies: blankBuddies(), forge: {}, chapters: {}, roadExtra: blankRoadExtra(), wardrobe: blankWardrobe(),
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

const unit = (v: unknown, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback;

function crystalCounts(v: unknown): Record<string, number> {
  const counts: Record<string, number> = {};
  if (!isRecord(v)) return counts;
  for (const [id, count] of Object.entries(v)) {
    const n = int(count, 0, MAX_AMOUNT);
    if (CRYSTAL_IDS.has(id) && n > 0) counts[id] = n;
  }
  return counts;
}

/** The goals that are still usable, at most one per slot and never the same goal twice. */
function goalList(v: unknown): GoalState[] {
  const goals: PinnedGoal[] = [];
  for (const g of list(v)) {
    if (goals.length >= GOAL_SLOTS) break;
    if (!isRecord(g) || typeof g.index !== 'number' || !Number.isFinite(g.index)) continue;
    const index = int(g.index, 0, MAX_GOAL_INDEX);
    if (goals.some((other) => other.index === index)) continue;
    const tier = int(g.tier, 1, MAX_TIER);
    const worth = int(g.worth, 0, MAX_AMOUNT);
    const aim = worth || getTier(tier).baseValue;
    const today = goalFor(index, tier, aim).target;
    const target = Math.min(today, int(g.target, 1, MAX_AMOUNT, 0) || targetBeforeV8(index, aim));
    goals.push({
      index, tier, progress: int(g.progress, 0, target), ...(worth ? { worth } : {}), target,
    });
  }
  return goals;
}

/**
 * Learned ranks, each in a row the level has opened. More points spent than the level has earned can only
 * come from an edited save: the skills are then handed back unspent.
 */
function skillRanks(v: unknown, artisanLevel: number): SaveState['skills'] {
  const skills: SaveState['skills'] = {};
  if (!isRecord(v)) return skills;
  let spent = 0;
  for (const id of Object.keys(SKILL_MAX) as SkillId[]) {
    const rank = int(v[id], 0, SKILL_MAX[id]);
    if (rank === 0 || artisanLevel < SKILL_ROW_LEVELS[getSkill(id).row]!) continue;
    skills[id] = rank;
    spent += rank;
  }
  return spent <= Math.min(artisanLevel - 1, SKILL_POINTS_MAX) ? skills : {};
}

function hammerCrackCounts(v: unknown): SaveState['hammerCracks'] {
  const counts: SaveState['hammerCracks'] = {};
  if (!isRecord(v)) return counts;
  for (const id of ['standard', ...HAMMER_IDS] as EquippedHammer[]) {
    const n = int(v[id], 0, MAX_AMOUNT);
    if (n > 0) counts[id] = n;
  }
  return counts;
}

/**
 * Before v4 the artisan level had no end. Levels past the new maximum become Mastery Stars, and the
 * gifts of those not yet claimed (gems a level, two chests every fifth) are paid straight out.
 */
function foldLevels(save: SaveState, level: number, claimed: ReadonlySet<number>): void {
  if (level <= ARTISAN_MAX) return;
  save.masteryStars = Math.min(MAX_AMOUNT, save.masteryStars + level - ARTISAN_MAX);
  for (let l = ARTISAN_MAX + 1; l <= level; l++) {
    if (claimed.has(l)) continue;
    save.gems = Math.min(MAX_AMOUNT, save.gems + (l % 5 === 0 ? 30 : 20));
    if (l % 5 === 0) save.chestsReady = Math.min(MAX_CHESTS, save.chestsReady + 2);
  }
}

/** Before version 8 nobody wrote down whether a find had been re-cut or sold: an Epic on the shelf has been one of the two. */
const hasCut = (s: SaveState): boolean => s.records.bestRecut > 0 ||
  Object.keys(s.discovered).some((id) => ['EPIC', 'MYTHIC'].includes(getCrystal(id).rarity));

/** A save with anything achieved in it, which must never be sent back to the tutorial. */
const hasProgress = (s: SaveState): boolean =>
  s.totalCracks > 0 || s.lifetimeCoins > 0 || s.coins > 0 || s.gems > 0 || s.hammerLevel > 1 ||
  s.luckLevel > 1 || s.chiselLevel > 0 || s.unlockedTier > 1 || s.artisanLevel > 1 || s.totalShards > 0;

/** Turns anything at all into a valid SaveState, keeping every field that is still usable. */
export function sanitizeSave(raw: unknown, now: number = Date.now()): SaveState {
  const base = defaultSave(now);
  if (!isRecord(raw)) return base;

  const rawLevel = int(raw.artisanLevel, 1, MAX_LEVEL);
  const artisanLevel = Math.min(rawLevel, ARTISAN_MAX);
  const unlockedTier = int(raw.unlockedTier, 1, MAX_TIER);
  const cracks = list(raw.tierCracks);

  const discovered = crystalCounts(raw.discovered);
  const critter = isRecord(raw.critter) ? raw.critter : {};
  const records = isRecord(raw.records) ? raw.records : {};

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

  const claimed = [...new Set(list(raw.claimedLevels))]
    .filter((l): l is number => typeof l === 'number' && Number.isInteger(l) && l >= 2 && l <= MAX_LEVEL)
    .sort((a, b) => a - b);
  const claimedLevels = claimed.filter((l) => l <= ARTISAN_MAX);
  const goals = goalList(raw.goals);
  const tips = [...new Set(list(raw.tips))]
    .filter((t): t is string => typeof t === 'string' && t.length > 0 && t.length <= 40)
    .slice(0, MAX_TIPS);

  // before version 8 every chest paid a key: those earned or begun then still do
  const chestKey = raw.chestKey === undefined ? int(raw.chestCharge, 0, 1) > 0 : raw.chestKey === true;

  const save: SaveState = {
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
    // Shards got dearer twice. No such field: a save from before the first time; no forge: from before version 8.
    // What was waiting then is written down once.
    shardFloor: raw.shardFloor === undefined ? legacyShardFloor(int(raw.lifetimeCoins, 0, MAX_AMOUNT))
      : Math.max(int(raw.shardFloor, 0, MAX_AMOUNT), raw.forge === undefined ? legacyShardFloor(int(raw.lifetimeCoins, 0, MAX_AMOUNT), true) : 0),
    totalCracks: int(raw.totalCracks, 0, MAX_AMOUNT),
    rockCount: int(raw.rockCount, 0, MAX_AMOUNT),
    feverCharge: int(raw.feverCharge, 0, FEVER_EVERY),
    muted: bool(raw.muted, base.muted),
    music: bool(raw.music, base.music),
    lastSeen,
    claimedLevels,
    goals,
    nextGoalIndex: Math.max(int(raw.nextGoalIndex, 0, MAX_GOAL_INDEX), ...goals.map((g) => g.index + 1)),
    chestCharge: int(raw.chestCharge, 0, CHEST_EVERY - 1),
    chestsReady: int(raw.chestsReady, 0, MAX_CHESTS),
    boostCracks: int(raw.boostCracks, 0, MAX_BOOST),
    dailyLast: typeof raw.dailyLast === 'string' && DATE.test(raw.dailyLast) ? raw.dailyLast : '',
    dailyCount: int(raw.dailyCount, 0, MAX_AMOUNT),
    tutorial: int(raw.tutorial, 0, TUTORIAL_DONE),
    tips,
    musicVol: unit(raw.musicVol, base.musicVol),
    sfxVol: unit(raw.sfxVol, base.sfxVol),
    haptics: bool(raw.haptics, base.haptics),
    skills: skillRanks(raw.skills, artisanLevel),
    hammerCracks: hammerCrackCounts(raw.hammerCracks),
    masteryStars: int(raw.masteryStars, 0, MAX_AMOUNT),
    powerCredit: 0,
    dig: sanitizeDig(raw.dig),
    vault: sanitizeVault(raw.vault),
    titan: sanitizeTitan(raw.titan, raw.tierCracks),
    radiant: crystalCounts(raw.radiant),
    radiantDry: int(raw.radiantDry, 0, MAX_AMOUNT),
    pass: sanitizePass(raw.pass),
    critter: { caught: int(critter.caught, 0, MAX_AMOUNT), lastAt: int(critter.lastAt, 0, MAX_AMOUNT) },
    highFives: int(raw.highFives, 0, MAX_AMOUNT),
    records: {
      bestSize: crystalCounts(records.bestSize),
      bestFever: int(records.bestFever, 0, MAX_AMOUNT),
      bestStreak: int(records.bestStreak, 0, MAX_AMOUNT),
      bestRecut: int(records.bestRecut, 0, MAX_AMOUNT),
    },
    chestKey,
    chestKeys: int(raw.chestKeys, 0, int(raw.chestsReady, 0, MAX_CHESTS), int(raw.chestsReady, 0, MAX_CHESTS)),
    // the chest on the bench counts: without this the promised one in four could be the fifth
    chestDry: int(raw.chestDry, chestKey ? 0 : 1, CHEST_KEY_SURE - 1),
    freeCut: raw.freeCut === true,
    fortuneStar: int(raw.fortuneStar, 0, FORTUNE_STARS_MAX),
    buddies: buddiesOf(raw),
    forge: sanitiseForge(raw.forge),
    chapters: sanitiseChapters(raw.chapters),
    roadExtra: sanitiseRoadExtra(raw.roadExtra),
    wardrobe: sanitiseWardrobe(raw.wardrobe),
    ...(sanitiseGemBoosts(raw.gemBoosts) ? { gemBoosts: sanitiseGemBoosts(raw.gemBoosts) } : {}),
    ...(int(raw.born, 0, MAX_AMOUNT) > 0 ? { born: int(raw.born, 0, MAX_AMOUNT) } : {}),
  };
  const owed = keysOwedFromV7(raw.pass, save.pass);
  save.vault.keys = Math.min(MAX_AMOUNT, save.vault.keys + owed);
  save.vault.keysEarned = Math.min(MAX_AMOUNT, save.vault.keysEarned + owed);
  if (raw.freeCut === undefined) save.freeCut = !hasCut(save);
  // A save without the v4 fields is from before it (see legacyPowerCredit).
  save.powerCredit = raw.powerCredit === undefined && raw.skills === undefined
    ? legacyPowerCredit(save.hammerLevel)
    : int(raw.powerCredit, 0, save.hammerLevel - 1);
  foldLevels(save, rawLevel, new Set(claimed));
  // A save from before the tutorial existed: only a player with nothing yet needs it.
  if (typeof raw.tutorial !== 'number' && hasProgress(save)) save.tutorial = TUTORIAL_DONE;
  return save;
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
  /** Only a removal failed: what lies there was to be forgotten. */
  let removeFailed = false;
  /** What this page last read or wrote there. Anything else was written by another tab. */
  let known: string | null | undefined;
  /** The save of that other tab: the running game knows nothing of it, so it goes into every write. */
  let otherTab: string | null = null;

  const read = (): string | null => {
    try {
      return store!.getItem(SAVE_KEY);
    } catch {
      return null;
    }
  };

  return {
    load(): SaveState {
      if (store && !backendStale) {
        try {
          known = store.getItem(SAVE_KEY);
          otherTab = null;
          return parse(known ?? memory);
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
        const there = read();
        if (there !== null && known !== undefined && there !== known && !removeFailed) otherTab = there;
        store.setItem(SAVE_KEY, otherTab === null ? memory : joinTabs(memory, otherTab));
        known = read(); // the account's copy may add to what it is given
        backendStale = removeFailed = false;
      } catch {
        backendStale = true;
      }
    },
    clear(): void {
      memory = otherTab = null;
      known = null;
      if (!store) return;
      try {
        store.removeItem(SAVE_KEY);
        backendStale = removeFailed = false;
      } catch {
        backendStale = removeFailed = true;
      }
    },
  };
}
