/** The buddies: who they are, how rare they are and what each does as the lead. Pure data, no pictures. */

export type BuddyRarity = 'COMMON' | 'RARE' | 'EPIC' | 'LEGENDARY' | 'CELESTIAL';

export type BuddyId =
  | 'pip' | 'sprocket' | 'mossy' | 'button' | 'flint'
  | 'golem' | 'lamplighter' | 'barnaby' | 'quill'
  | 'sprite' | 'automaton' | 'gearwing' | 'frostkit'
  | 'emberpup' | 'delver' | 'prismfox'
  | 'atlas';

/** The feats that lay an egg with one named buddy in it. */
export type FeatId = 'furnace' | 'deep15' | 'prism3' | 'titans3';

export type PerkKind =
  | 'coins' | 'xp' | 'chipPay' | 'fever' | 'feverTime' | 'golden' | 'boostTime' | 'radiant' | 'recut'
  | 'extraChip' | 'streakKeep' | 'gem' | 'luckyPerfect'
  | 'chest' | 'digSwing' | 'digLamp'
  | 'borrow';

/**
 * How `full` is meant, and so how a perk at 60 % is weaker.
 * share: a part of one (0.02 = 2 %); seconds: time added; both simply shrink.
 * every: comes back after so many rocks, so a weaker perk waits longer.
 * whole: whole things only (one swing); a weaker perk skips some turns (see `wholePerk` in mastery.ts).
 */
export type PerkUnit = 'share' | 'seconds' | 'every' | 'whole' | 'borrow';

export const PERK_UNIT: Readonly<Record<PerkKind, PerkUnit>> = {
  coins: 'share', xp: 'share', chipPay: 'share', fever: 'share', golden: 'share', boostTime: 'share', radiant: 'share',
  recut: 'share', feverTime: 'seconds', extraChip: 'every', streakKeep: 'every', gem: 'every', luckyPerfect: 'every',
  chest: 'whole', digSwing: 'whole', digLamp: 'whole', borrow: 'borrow',
};

/** Streak steps left standing by the perk `streakKeep`. */
export const STREAK_KEPT = 2;

export interface BuddyDef {
  id: BuddyId;
  name: string;
  rarity: BuddyRarity;
  /** One sentence, at most 60 characters. */
  blurb: string;
  /** Set for a buddy that comes only from this feat. */
  feat?: FeatId;
  /** `full` is the perk at full strength, `line` says it in words; `perkText` (mastery.ts) adds today's number. */
  perk: { kind: PerkKind; full: number; line: string };
  /** The word for this buddy in 'Meet your buddy', unless it is 'him'. */
  whom?: 'her' | 'it';
  /** What the buddy shows after a Perfect, from mastery step 2. */
  trick: string;
}

/** In order of rarity: the order of the page. */
export const BUDDIES: readonly BuddyDef[] = [
  {
    id: 'pip', name: 'Pip the Cogling', rarity: 'COMMON', blurb: 'He is ready. He has been ready since breakfast.',
    perk: { kind: 'coins', full: 0.01, line: 'More coins from every crack' }, trick: 'Spins on one tooth and stops dizzy',
  },
  {
    id: 'sprocket', name: 'Sprocket', rarity: 'COMMON', blurb: 'Measures twice, chips once, then measures again.',
    perk: { kind: 'xp', full: 0.02, line: 'Levels come a little sooner' }, trick: 'Gives the cut a small approving nod',
  },
  {
    id: 'mossy', name: 'Mossy', rarity: 'COMMON', blurb: 'Carries a geode for a house and never locks the door.',
    perk: { kind: 'extraChip', full: 12, line: 'Now and then a rock gets one more chip' }, trick: 'Hides, and the shell sparkles',
  },
  {
    id: 'button', whom: 'her', name: 'Button', rarity: 'COMMON', blurb: 'She can mend anything, except her own left sleeve.',
    perk: { kind: 'chipPay', full: 0.02, line: 'Buddy chips pay more' }, trick: 'Threads a needle without looking',
  },
  {
    id: 'flint', name: 'Flint', rarity: 'COMMON', blurb: 'Prickly outside, and rather prickly inside too.',
    perk: { kind: 'fever', full: 0.01, line: 'The Fever meter fills faster' }, trick: 'Rolls up and strikes a spark',
  },
  {
    id: 'golem', name: 'Moss Golem', rarity: 'RARE', blurb: 'Lifts boulders all day and spiders very gently.',
    perk: { kind: 'chest', full: 1, line: 'Brings chests sooner' }, trick: 'Claps once, and the dust jumps',
  },
  {
    id: 'lamplighter', whom: 'it', name: 'Lamplighter', rarity: 'RARE', blurb: 'Afraid of the dark, so it brought its own light.',
    perk: { kind: 'feverTime', full: 0.3, line: 'Gold Fever lasts longer' }, trick: 'Writes a loop of light in the air',
  },
  {
    id: 'barnaby', name: 'Barnaby', rarity: 'RARE', blurb: 'Late for everything since the workbench on his back.',
    perk: { kind: 'streakKeep', full: 30, line: `A broken streak keeps ${STREAK_KEPT}` }, trick: 'Tidies one tool into its place',
  },
  {
    id: 'quill', name: 'Quill', rarity: 'RARE', blurb: 'Never steals. Finds things before they are lost.',
    perk: { kind: 'gem', full: 180, line: 'Finds a gem now and then' }, trick: 'Tosses a bead and catches it',
  },
  {
    id: 'sprite', name: 'Crystal Sprite', rarity: 'EPIC', blurb: 'Hums one clear note and is shy about it.',
    perk: { kind: 'golden', full: 0.1, line: 'Golden rocks come more often' }, trick: 'Leaves two bright copies behind',
  },
  {
    id: 'automaton', name: 'Star Automaton', rarity: 'EPIC', blurb: 'Bows after every crack, even when it was yours.',
    perk: { kind: 'recut', full: 0.1, line: 'A missed re-cut may get a second try' }, trick: 'Sends a star around the baton',
  },
  {
    id: 'gearwing', name: 'Gearwing', rarity: 'EPIC', blurb: 'Wise at night, wound up by noon.',
    perk: { kind: 'boostTime', full: 0.1, line: 'Coin boosts last longer' }, trick: 'Turns its head all the way round',
  },
  {
    id: 'frostkit', name: 'Frostkit', rarity: 'EPIC', blurb: 'Slides everywhere, even where there is no ice.',
    perk: { kind: 'digSwing', full: 1, line: 'One more swing in the Deep Dig' }, trick: 'Juggles a snowball on its nose',
  },
  {
    id: 'emberpup', name: 'Emberpup', rarity: 'LEGENDARY', feat: 'furnace', blurb: 'Warms the whole workshop when his tail wags.',
    perk: { kind: 'luckyPerfect', full: 40, line: 'Turns a Good into a Perfect' }, trick: 'Chases his own sparks',
  },
  {
    id: 'delver', name: 'Delver', rarity: 'LEGENDARY', feat: 'deep15', blurb: 'Knows each tunnel by smell. Prefers the third one.',
    perk: { kind: 'digLamp', full: 1, line: 'The dig starts with a brighter lamp' }, trick: 'Pops down and up somewhere else',
  },
  {
    id: 'prismfox', whom: 'her', name: 'Prism Fox', rarity: 'LEGENDARY', feat: 'prism3', blurb: 'Seven colours, and she knows which suits her best.',
    perk: { kind: 'radiant', full: 0.1, line: 'Radiant crystals come more often' }, trick: 'Paints a rainbow with her tail',
  },
  {
    id: 'atlas', name: 'Atlas, the little mountain', rarity: 'CELESTIAL', feat: 'titans3',
    blurb: 'The smallest mountain, and the proudest.',
    perk: { kind: 'borrow', full: 1, line: 'Wears the perk of a mastered buddy' }, trick: 'Snow falls on his peak, just for you',
  },
];

const byId = new Map<string, BuddyDef>(BUDDIES.map((b) => [b.id, b]));
export const isBuddyId = (v: unknown): v is BuddyId => typeof v === 'string' && byId.has(v);
export const getBuddy = (id: BuddyId): BuddyDef => byId.get(id)!;

/** Everybody who can sit in a workshop or place egg; the others are each earned by a feat. */
export const HATCHABLE: readonly BuddyDef[] = BUDDIES.filter((b) => !b.feat);

/** The five forms the Buddy upgrade used to show, and the Buddy level each came at. */
export const OLD_FORMS: readonly { id: BuddyId; level: number }[] = [
  { id: 'pip', level: 1 }, { id: 'sprocket', level: 5 }, { id: 'golem', level: 10 }, { id: 'sprite', level: 15 },
  { id: 'automaton', level: 20 },
];
