/**
 * The wardrobe: which looks of the buddies are owned and worn, and the buddy capsule that brings them. Every open of the
 * vault fills the capsule by one; a full one offers three looks of which the player keeps one. What is offered follows
 * from a seed in the save, so no reload changes it. The Primordial looks never lie in a capsule: a deed wins each.
 * Plain rules over a part of the save; the choosing itself is capsuleShow.ts, the picture on the page capsuleBadge.ts.
 */
import { isBuddyId, type BuddyId } from '../buddy/roster';
import { BUDDY_SKINS, type BuddySkin, type SkinFeat, type Worn } from '../buddy/skins';

export interface WardrobeSave {
  /** Looks owned, in the order they came. */
  owned: string[];
  worn: Worn;
  /** Opens of the vault counted toward capsules, ever, and capsules opened, ever. */
  opens: number;
  taken: number;
  /** 0 until the first open. */
  seed: number;
  /** Deeds done. A deed stays done when a place is counted anew after starting over. */
  feats: SkinFeat[];
  /** Owned, and not looked at in the wardrobe yet. */
  fresh: string[];
}

export const FIRST_CAPSULE = 5;
export const NEXT_CAPSULE = 20;
export const CAPSULE_CHOICE = 3;
/** What a capsule holds once every look is owned. */
export const CAPSULE_GEMS = 40;

export const SKIN_FEATS: Readonly<Record<SkinFeat, { need: number; line: string; unit: string }>> = {
  stars24: { need: 24, line: 'Win 24 Titan stars', unit: 'stars' },
  places9: { need: 9, line: 'Reach all nine places', unit: 'places' },
  crystals54: { need: 54, line: 'Find all 54 crystals', unit: 'crystals' },
};

const MAX = 1e9;
const MOST_LOOKS = 200;
const ID = /^[a-z]{3,40}$/i;
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const int = (v: unknown, max = MAX): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0);
const isFeat = (v: unknown): v is SkinFeat => typeof v === 'string' && Object.prototype.hasOwnProperty.call(SKIN_FEATS, v);
const ids = (v: unknown): string[] =>
  (Array.isArray(v) ? [...new Set(v as unknown[])] : []).filter((s): s is string => typeof s === 'string' && ID.test(s)).slice(0, MOST_LOOKS);

export const blankWardrobe = (): WardrobeSave => ({ owned: [], worn: {}, opens: 0, taken: 0, seed: 0, feats: [], fresh: [] });

/** Opens that `taken` capsules have used up. */
const used = (taken: number): number => (taken > 0 ? FIRST_CAPSULE + (taken - 1) * NEXT_CAPSULE : 0);
/** Capsules that so many opens have filled. */
const filled = (opens: number): number => (opens < FIRST_CAPSULE ? 0 : 1 + Math.floor((opens - FIRST_CAPSULE) / NEXT_CAPSULE));

/** Anything at all becomes a valid wardrobe. A look this build does not know stays: a newer one may. */
export function sanitiseWardrobe(raw: unknown): WardrobeSave {
  const save = blankWardrobe();
  if (!isRecord(raw)) return save;
  save.owned = ids(raw.owned);
  save.fresh = ids(raw.fresh).filter((id) => save.owned.includes(id));
  save.feats = (Array.isArray(raw.feats) ? [...new Set(raw.feats as unknown[])] : []).filter(isFeat);
  save.opens = int(raw.opens);
  save.taken = Math.min(int(raw.taken), filled(save.opens));
  save.seed = int(raw.seed, 0xffff_ffff);
  if (isRecord(raw.worn)) {
    for (const [buddy, id] of Object.entries(raw.worn)) {
      if (isBuddyId(buddy) && typeof id === 'string' && save.owned.includes(id)) save.worn[buddy] = id;
    }
  }
  return save;
}

/** Two copies of one wardrobe; `a` is the one being played. No look is lost, and no capsule opens twice. */
export function mergeWardrobe(a: WardrobeSave, b: WardrobeSave): WardrobeSave {
  const both = <T>(x: readonly T[], y: readonly T[]): T[] => [...new Set([...x, ...y])];
  const opens = Math.max(a.opens, b.opens);
  return {
    owned: both(a.owned, b.owned), worn: a.owned.length || a.opens ? { ...a.worn } : { ...b.worn },
    opens, taken: Math.min(filled(opens), Math.max(a.taken, b.taken)), seed: (b.opens > a.opens ? b.seed || a.seed : a.seed || b.seed),
    feats: both(a.feats, b.feats),
    // new is what neither copy has looked at
    fresh: both(a.fresh, b.fresh).filter((id) => (a.fresh.includes(id) || !a.owned.includes(id)) && (b.fresh.includes(id) || !b.owned.includes(id))),
  };
}

export interface CapsuleView {
  /** Opens in the capsule now filling, and how many it takes. A full one shows need of need. */
  have: number;
  need: number;
  /** Full capsules waiting. */
  ready: number;
  /** Nothing is left to win: it gives gems. */
  gems: boolean;
}

export interface WardrobeController {
  readonly owned: readonly string[];
  readonly worn: Readonly<Worn>;
  readonly fresh: readonly string[];
  capsule(): CapsuleView;
  /** The looks the full capsule offers, at most three; empty when none is full or nothing is left. */
  offer(): BuddySkin[];
  /** Keeps one of those offered and closes the capsule. The show is up to whoever asked. */
  take(id: string): boolean;
  /** Everything owned: the full capsule pays gems. Returns how many. */
  takeGems(): number;
  /** Puts a look on, or his own with null. Free, always. */
  wear(buddy: BuddyId, id: string | null): boolean;
  /** How far a deed is, up to its need. */
  deed(feat: SkinFeat): number;
  /** The look has been looked at in the wardrobe. */
  look(id: string): void;
}

const inCapsule = (s: BuddySkin): boolean => s.feat === undefined && s.rarity !== 'PRIMORDIAL';

export function capsuleView(save: WardrobeSave, skins: readonly BuddySkin[] = BUDDY_SKINS): CapsuleView {
  const ready = filled(save.opens) - save.taken;
  const need = save.taken === 0 ? FIRST_CAPSULE : NEXT_CAPSULE;
  return { have: ready > 0 ? need : save.opens - used(save.taken), need, ready, gems: !skins.some((s) => inCapsule(s) && !save.owned.includes(s.id)) };
}

function rank(seed: number, capsule: number, id: string): number {
  let h = (seed ^ Math.imul(capsule + 1, 0x9e3779b1)) >>> 0;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  return (h ^ (h >>> 13)) >>> 0;
}

/** The looks in the capsule that is full now. First those of friends one has, and rather of three friends than of one. */
export function capsuleOffer(save: WardrobeSave, friends: (id: BuddyId) => boolean, skins: readonly BuddySkin[] = BUDDY_SKINS): BuddySkin[] {
  if (filled(save.opens) <= save.taken) return [];
  const left = skins.filter((s) => inCapsule(s) && !save.owned.includes(s.id))
    .sort((a, b) => Number(friends(b.buddy)) - Number(friends(a.buddy)) || rank(save.seed, save.taken, a.id) - rank(save.seed, save.taken, b.id));
  const out: BuddySkin[] = [];
  for (const twice of [false, true]) {
    for (const mine of [true, false]) {
      for (const s of left) {
        if (out.length >= CAPSULE_CHOICE) return out;
        if (out.includes(s) || friends(s.buddy) !== mine || (!twice && out.some((o) => o.buddy === s.buddy))) continue;
        out.push(s);
      }
    }
  }
  return out;
}

/** Vault opens go into the capsule. `rand` chooses the seed, once in a save's life. */
export function fillCapsule(save: WardrobeSave, opens: number, rand: () => number): void {
  if (save.seed === 0) save.seed = 1 + Math.floor(rand() * 0xffff_fffe);
  save.opens = Math.min(MAX, save.opens + opens);
}

export function takeSkin(save: WardrobeSave, id: string): void {
  if (save.owned.includes(id)) return;
  save.owned.push(id);
  save.fresh.push(id);
}

/** What a deed's count is made of. */
export interface Deeds {
  medals: readonly number[];
  places: number;
  crystals: number;
}
export const skinFeat = (feat: SkinFeat, d: Deeds): number =>
  Math.min(SKIN_FEATS[feat].need, feat === 'stars24' ? d.medals.reduce((n, m) => n + m, 0) : feat === 'places9' ? d.places : d.crystals);

/** Marks the deeds done and hands over their looks. Returns the looks that are new. */
export function winSkins(save: WardrobeSave, deeds: Deeds, skins: readonly BuddySkin[] = BUDDY_SKINS): BuddySkin[] {
  for (const feat of Object.keys(SKIN_FEATS) as SkinFeat[]) {
    if (!save.feats.includes(feat) && skinFeat(feat, deeds) >= SKIN_FEATS[feat].need) save.feats.push(feat);
  }
  const won = skins.filter((s) => s.feat && save.feats.includes(s.feat) && !save.owned.includes(s.id));
  for (const s of won) takeSkin(save, s.id);
  return won;
}
