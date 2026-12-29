/**
 * Two copies of one save joined: this device and the account, or two tabs. Coins, gems and levels come from the copy
 * being played. What is had once (skins, buddies, medals, prizes of deeds) comes from both, and is never paid twice.
 */
import { buddiesOf, mergeBuddies } from '../buddy/save';
import { levelRewards } from '../data/rewards';
import { legacyShardFloor } from '../game/balance';
import { mergeChapters, sanitiseChapters } from '../game/chapters';
import { mergeForge, sanitiseForge } from '../game/forging';
import { type ClaimMark, mergeRoadExtra, sanitiseRoadExtra } from '../game/roadExtra';
import { passRewards } from '../pass/data';
import { keysOwedFromV7, sanitizePass } from '../pass/save';
import type { Reward, SaveState } from '../shared/types';
import { mergeTitan, sanitizeTitan } from '../titan/save';
import { mergeWardrobe, sanitiseWardrobe } from '../vault/capsule';
import { mergeVault, sanitizeVault } from '../vault/model';
import { KEY_REWARD, type VaultSave } from '../vault/types';

type Raw = Record<string, unknown>;
/** What another copy of the save adds to the one being played: never coins or levels, only things that are had once. */
type Sections = Pick<SaveState, 'vault' | 'titan' | 'buddies' | 'forge' | 'chapters' | 'roadExtra' | 'wardrobe'>;
interface Paid {
  keys: number;
  chests: number;
}
/** Prizes a copy has collected, with what may have held keys in them, its steps of the forge, and the keys that still lie in its chests. */
interface Claims {
  paid: Map<ClaimMark, Paid>;
  steps: Set<number>;
  chestKeys: number;
}
export type OtherCopy = Sections & { claims: Claims };

const amountOf = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);
const numbers = (v: unknown): number[] => (Array.isArray(v) ? (v as unknown[]).filter((n): n is number => Number.isInteger(n)) : []);
const sumOf = (kind: 'keys' | 'chest', rewards: readonly Reward[]): number => rewards.reduce((n, r) => n + (r.kind === kind ? r.amount : 0), 0);

/** What the prize of a mark holds: a level of the road, a shelf, a level of a pass season, a day's gift. */
function prizeOf(mark: ClaimMark): Paid {
  const [kind, x, y] = mark.split('-');
  if (kind === 'shelf') return { keys: KEY_REWARD.shelf, chests: 0 };
  if (kind === 'day') return { keys: KEY_REWARD.daily, chests: 0 };
  const rewards = kind === 'road' ? levelRewards(Number(x), 1) : kind === 'pass' ? passRewards(Number(y)) : [];
  return { keys: sumOf('keys', rewards), chests: sumOf('chest', rewards) };
}

function claimsOf(raw: Raw, given: readonly string[]): Claims {
  const pass = sanitizePass(raw.pass);
  const levels = numbers(raw.claimedLevels);
  // what a third copy had collected before is in this one's vault as well
  const older = sanitiseRoadExtra(raw.roadExtra).elsewhere ?? [];
  const marks = [
    ...levels.map((l): ClaimMark => `road-${l}`), ...given.filter((d) => d.startsWith('shelf-')).map((d) => d as ClaimMark),
    ...pass.claimed.map((l): ClaimMark => `pass-${pass.season}-${l}`), ...(typeof raw.dailyLast === 'string' ? [`day-${raw.dailyLast}` as const] : []), ...older,
  ];
  const ready = amountOf(raw.chestsReady);
  return {
    paid: new Map(marks.map((m) => [m, prizeOf(m)])),
    steps: new Set([...levels, ...older.filter((m) => m.startsWith('step-')).map((m) => Number(m.slice(5)))]),
    chestKeys: raw.chestKeys === undefined ? ready : Math.min(ready, amountOf(raw.chestKeys)),
  };
}

const sectionsOf = (raw: Raw): Sections => ({
  vault: sanitizeVault(raw.vault), titan: sanitizeTitan(raw.titan, raw.tierCracks), buddies: buddiesOf(raw), forge: sanitiseForge(raw.forge),
  chapters: sanitiseChapters(raw.chapters), roadExtra: sanitiseRoadExtra(raw.roadExtra),
  wardrobe: sanitiseWardrobe(raw.wardrobe),
});

/** Merges the other copy into the one being played, section by section: nothing is lost and nothing counts twice. */
const mergeSections = (mine: Sections, other: Sections): Sections => ({
  vault: mergeVault(mine.vault, other.vault), titan: mergeTitan(mine.titan, other.titan),
  buddies: mergeBuddies(mine.buddies, other.buddies), forge: mergeForge(mine.forge, other.forge),
  chapters: mergeChapters(mine.chapters, other.chapters), roadExtra: mergeRoadExtra(mine.roadExtra, other.roadExtra),
  wardrobe: mergeWardrobe(mine.wardrobe, other.wardrobe),
});

/**
 * The joined vault holds the keys of the copy that has earned more. Those of them that came from prizes still open in
 * the played copy would be paid again there: those prizes are marked, up to the number of keys that came over. What came
 * over beside them lay in chests: the chests of a marked prize, and as many of those waiting here, hold everything but
 * a key. Returns the keys left in the waiting ones.
 */
function markClaimed(mine: Sections, other: OtherCopy, own: Claims, merged: Sections): number {
  let over = other.vault.keysEarned - mine.vault.keysEarned;
  const marks = new Set<ClaimMark>(mine.roadExtra.elsewhere);
  const take = (mark: ClaimMark, keys: number): void => {
    if (over <= 0 || own.paid.has(mark) || marks.has(mark)) return;
    marks.add(mark);
    over = Math.max(0, over - keys);
  };
  for (const [mark, { keys }] of other.claims.paid) if (keys > 0 && keys <= over) take(mark, keys);
  // how many of these chests held a key nobody wrote down: rather one key too few than one twice
  for (const [mark, { keys, chests }] of other.claims.paid) if (keys === 0 && chests > 0) take(mark, 0);
  // a forge step of the road likewise
  for (const level of other.claims.steps) {
    const hammer = own.steps.has(level) ? undefined : levelRewards(level, 1).find((r) => r.kind === 'hammer')?.hammer;
    if (hammer && (other.forge[hammer] ?? 0) > (mine.forge[hammer] ?? 0)) marks.add(`step-${level}`);
  }
  if (marks.size > 0) merged.roadExtra.elsewhere = [...marks];
  return own.chestKeys - Math.max(0, Math.min(over, own.chestKeys - other.claims.chestKeys));
}

const parsed = (json: string | null): Raw | null => {
  if (json === null) return null;
  try {
    const raw: unknown = JSON.parse(json);
    return typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? (raw as Raw) : null;
  } catch {
    return null;
  }
};

/** The sections of a stored save, or null where there is nothing to speak of. */
export function otherCopy(json: string | null): OtherCopy | null {
  const raw = parsed(json);
  if (!raw) return null;
  const sections = sectionsOf(raw);
  // a save from before all of them still has friends, from its Buddy level
  return sections.buddies.lead || Object.keys(sections).some((k) => raw[k] !== undefined)
    ? { ...sections, claims: claimsOf(raw, sections.buddies.given) } : null;
}

/** `json`, the save being played, with what only the other copy has. The same text when that is nothing. */
export function withOther(json: string | null, other: OtherCopy | null): string | null {
  const save = other && parsed(json);
  if (!save || !other) return json;
  const mine = sectionsOf(save);
  // Keys an older version still owes for its pass are in the other copy already, if that has been opened since.
  const owed = keysOwedFromV7(save.pass, sanitizePass(save.pass));
  mine.vault.keys += owed;
  mine.vault.keysEarned += owed;
  const before = JSON.stringify(mine); // the merges may hand parts of either on
  const joined = mergeSections(mine, other);
  const own = claimsOf(save, mine.buddies.given);
  const chestKeys = markClaimed(mine, other, own, joined);
  const merged = JSON.stringify(joined);
  if (merged === before && save.vault !== undefined) return json;
  // A save of version 7 is known by its missing `forge`, which is about to be added: note what its shards were worth
  // first. Without any floor it is older still, and is known by that.
  const floor = save.forge === undefined && save.shardFloor !== undefined
    ? { shardFloor: Math.max(amountOf(save.shardFloor), legacyShardFloor(amountOf(save.lifetimeCoins), true)) } : null;
  return JSON.stringify({
    ...save, ...floor, ...(owed > 0 ? { pass: sanitizePass(save.pass) } : null),
    ...(chestKeys !== own.chestKeys ? { chestKeys } : null), ...(JSON.parse(merged) as Sections),
  });
}

/** The same for the vault alone. */
export function withVault(json: string | null, other: VaultSave | null): string | null {
  const save = other && parsed(json);
  if (!save) return json;
  const mine = sectionsOf(save);
  return withOther(json, { ...mine, vault: other, claims: claimsOf(save, mine.buddies.given) });
}

/**
 * Two tabs write to one place. The game with more rocks goes on (of two equal ones the later), and what is had once
 * comes from both: a tab forgotten in the background can no longer put an old game over an evening's play.
 */
export function joinTabs(mine: string, theirs: string): string {
  const [a, b] = [parsed(mine), parsed(theirs)];
  if (!a || !b) return mine;
  // begun over or loaded in one of them: that was meant, and the old game does not come back
  const born = amountOf(b.born) - amountOf(a.born);
  if (born !== 0) return born > 0 ? theirs : mine;
  const ahead = amountOf(b.totalCracks) - amountOf(a.totalCracks) || amountOf(b.lastSeen) - amountOf(a.lastSeen);
  return (ahead > 0 ? withOther(theirs, otherCopy(mine)) : withOther(mine, otherCopy(theirs))) ?? mine;
}
