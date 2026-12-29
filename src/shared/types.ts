/**
 * FROZEN SHARED CONTRACT. Every module builds against these types.
 * Owned by the lead orchestrator; the engine agent may extend it, others must not edit.
 */

import type { WardrobeController, WardrobeSave } from '../vault/capsule';
import type { PassController, PassSave } from '../pass/types';
import type { HatchResult } from '../buddy/eggs';
import type { BuddyId, BuddyRarity } from '../buddy/roster';
import type { BuddiesSave, Egg } from '../buddy/save';
import type { ChapterSave, ChapterView } from '../game/chapters';
import type { ForgeSave, ForgeStep, GemBoostSave } from '../game/forging';
import type { RoadExtraSave, RoadExtraView } from '../game/roadExtra';
import type { DuelAct } from '../titan/duel';
import type { TitanController, TitanMedal, TitanRank, TitanSave } from '../titan/types';
import type { Side, Verb } from '../titan/verbs';
import type { DigController, DigSave } from '../dig/types';
import type { KeySource, OpenResult, SkinRarity, VaultController, VaultSave } from '../vault/types';

export type GamePhase = 'IDLE' | 'SWINGING' | 'SPLITTING' | 'RECUT' | 'FEVER' | 'OFFLINE_CLAIM';
export type HitGrade = 'MISS' | 'GOOD' | 'PERFECT' | 'JACKPOT';
export type Rarity = 'COMMON' | 'RARE' | 'EPIC' | 'MYTHIC';

export type Silhouette =
  | 'pebble' | 'cobble' | 'sandstone' | 'slate' | 'frost' | 'obsidian' | 'royal' | 'meteor' | 'coral';

export interface GeodeTierDef {
  tier: number; // 1 and up
  name: string;
  place: string; // where it is dug, for the Map
  unlockCost: number;
  baseValue: number;
  shell: string; // hex
  accent: string; // hex
  silhouette: Silhouette;
  crystalIds: string[]; // 6 ids in slot order: C, C, R, R, E, M
}

export type CrystalShape =
  | 'point' | 'cluster' | 'nugget' | 'prism' | 'shard' | 'star'
  | 'crown' | 'heart' | 'needle' | 'orb' | 'drop' | 'leaf';

export interface CrystalDef {
  id: string;
  name: string;
  tier: number; // 1 and up
  slot: number; // 0..5
  rarity: Rarity;
  color: string; // main body hex
  color2: string; // highlight / secondary hex
  shape: CrystalShape;
}

export type HammerId = 'magnet' | 'guard' | 'fever' | 'prism' | 'lucky' | 'cosmic' | 'drill' | 'ember' | 'starfall';
export type EquippedHammer = HammerId | 'standard';
/** Which hammer to draw: a level look (standard) or a special hammer. */
export type HammerVisual = 'wood' | 'iron' | 'brass' | 'gold' | 'plasma' | HammerId;

export interface HammerDef {
  id: HammerId;
  name: string;
  /** Infinity for a hammer that cannot be bought. */
  gemCost: number;
  /** Deep Dig floor that grants it. */
  digFloor?: number;
  perk: string;
  accent: string;
}

export interface WorkshopEraDef {
  index: number; // 0..5
  name: string;
  minLevel: number;
  maxLevel: number; // Infinity for the last
  blurb: string;
}

// ---- v4 ----
/** A special rock. See docs/DESIGN_V4.md. */
export type RockTrait = 'studded' | 'volatile' | 'armored' | 'twin';

export type SkillId =
  | 'steady' | 'heavy' | 'combo' | 'keen' | 'appraiser' | 'hunter' | 'scholar' | 'fever' | 'trainer';
export type SkillBranch = 'strike' | 'fortune' | 'workshop';

export interface SkillView {
  id: SkillId;
  name: string;
  branch: SkillBranch;
  row: number; // 0..2
  rank: number;
  max: number;
  minLevel: number; // artisan level that opens this row
  now: string; // effect at the current rank, plain words
  next: string | null; // effect at the next rank; null when maxed
  canLearn: boolean;
  lockedReason: string | null; // why it cannot be learned yet (level), else null
}

export interface SkillsInfo {
  points: number; // unspent
  spent: number;
  skills: SkillView[];
  respecCost: number; // gems
}

export interface MasteryInfo {
  level: number; // 0..max
  max: number;
  cracks: number; // made with this hammer
  need: number | null; // cracks for the next level; null when maxed
  bonus: number; // coin bonus while equipped, 0.1 = +10%
}

export interface UpgradeLimit {
  cap: number; // Infinity when there is none
  /** True when a higher artisan level will raise this cap. */
  rankCap: boolean;
  nextCapLevel: number | null; // artisan level that raises it
}

export interface SaveState {
  version: 2;
  coins: number;
  gems: number;
  lifetimeCoins: number;
  hammerLevel: number; // >= 1
  luckLevel: number; // >= 1
  chiselLevel: number; // >= 0 (0 = locked)
  unlockedTier: number; // 1 and up
  selectedTier: number; // 1..unlockedTier
  artisanLevel: number; // >= 1
  artisanXp: number; // xp inside the current level
  tierCracks: number[]; // one per place, cumulative cracks
  discovered: Record<string, number>; // crystalId -> times found
  shelfClaimed: number[]; // tier numbers whose shelf bonus was claimed
  ownedHammers: HammerId[];
  equippedHammer: EquippedHammer;
  totalShards: number; // prestige Star Shards owned
  shardFloor: number; // shards (owned and waiting) earned under the older, cheaper price; never taken back
  totalCracks: number;
  rockCount: number; // rocks spawned, drives the Mega-Geode cadence
  feverCharge: number; // cracks toward next Gold Fever
  muted: boolean;
  music: boolean;
  lastSeen: number; // epoch ms
  // ---- v2 ----
  claimedLevels: number[]; // Level Road levels already claimed
  goals: GoalState[]; // exactly GOAL_SLOTS entries once initialised
  nextGoalIndex: number; // index of the next goal to hand out
  chestCharge: number; // cracks toward the next chest
  chestsReady: number;
  boostCracks: number; // cracks left with 2x coins
  dailyLast: string; // local YYYY-MM-DD of the last daily claim ('' never)
  dailyCount: number; // daily gifts claimed so far
  tutorial: number; // onboarding step; TUTORIAL_DONE when finished or skipped
  tips: string[]; // one-time tips already shown
  musicVol: number; // 0..1
  sfxVol: number; // 0..1
  haptics: boolean;
  // ---- v4 ----
  skills: Partial<Record<SkillId, number>>; // ranks learned
  hammerCracks: Partial<Record<EquippedHammer, number>>; // for hammer mastery
  masteryStars: number; // earned past the level cap
  /** Power levels carried over from before v4: they count toward neither the price nor the rank maximum. */
  powerCredit: number;
  // ---- v5 ----
  dig: DigSave;
  // ---- v6 ----
  vault: VaultSave;
  // ---- v7 ----
  titan: TitanSave;
  /** crystalId -> Radiant finds. */
  radiant: Record<string, number>;
  /** Cracks since the last Radiant one, for the guarantee on show. */
  radiantDry: number;
  pass: PassSave;
  critter: { caught: number; lastAt: number };
  /** High fives with the main buddy, ever: every tenth pays gems. */
  highFives: number;
  /** Personal bests. bestSize: crystalId -> grams. */
  records: { bestSize: Record<string, number>; bestFever: number; bestStreak: number; bestRecut: number };
  // ---- v8 ----
  /** The chest now filling holds a key: decided when it starts, so it can be promised in the open. */
  chestKey: boolean;
  /** How many of the waiting chests hold a key; those are opened first. */
  chestKeys: number;
  /** Chests in a row without a key: the fourth is certain. */
  chestDry: number;
  /** The first re-cut ever cannot lose, and has not been made yet. */
  freeCut: boolean;
  /** 0..10, bought after Fortune's last level: each makes Mythic a little likelier. */
  fortuneStar: number;
  buddies: BuddiesSave;
  /** Steps forged into the special hammers. */
  forge: ForgeSave;
  /** Double coins bought with gems on one day (game/forging.ts); absent until the first. */
  gemBoosts?: GemBoostSave;
  /** What each place's chapter has paid. */
  chapters: ChapterSave;
  /** The later prizes of the level road, kept apart from `claimedLevels`. */
  roadExtra: RoadExtraSave;
  /** Looks of the buddies: owned, worn, and the capsule that brings them. */
  wardrobe: WardrobeSave;
  /** When this game was begun over or loaded from a file (ms); missing in a first game. Of two tabs the newer game stands. */
  born?: number;
}

export type RewardKind =
  | 'coins' | 'gems' | 'power' | 'fortune' | 'buddy' | 'boost' | 'chest' | 'hammer' | 'fever' | 'workshop'
  | 'keys' | 'skin'
  /** An egg laid in the nest, and a free step at the forge: told by a reward, carried out by whoever pays it. */
  | 'egg' | 'forge';

export interface Reward {
  kind: RewardKind;
  amount: number; // coins, gems, levels, boost cracks or chests; 1 for one-offs
  hammer?: HammerId; // kind 'hammer'
  era?: number; // kind 'workshop'
  skin?: string; // kind 'skin'
  epic?: boolean; // kind 'egg'
  follows?: string; // paid instead of this thing, which comes later by itself
}

export type GoalType =
  | 'crack' | 'perfect' | 'jackpot' | 'rare' | 'streak' | 'upgrade' | 'mega' | 'fever' | 'recut' | 'coins';

export interface GoalDef {
  type: GoalType;
  target: number;
  title: string; // plain words, e.g. "Land 5 Perfect hits"
  rewards: Reward[];
  /** Every fifth one: three times the prize, and it waits to be collected by hand. */
  big?: boolean;
}

export interface GoalState {
  index: number; // goal number, fed to goalFor()
  tier: number; // tier when handed out (scales coin goals)
  progress: number;
}

export interface GoalView {
  slot: number;
  def: GoalDef;
  progress: number;
  done: boolean;
}

export interface LevelRoadInfo {
  level: number;
  xp: number;
  xpNeeded: number;
  claimed: number[];
  claimable: number[]; // reached and not yet claimed, ascending
  maxLevel: number;
  masteryStars: number; // past maxLevel, xp / xpNeeded count toward the next star
  /** The named prizes from level 42 on, next to levelRewards(). */
  extras: readonly RoadExtraView[];
}

export interface ChestInfo {
  ready: number;
  charge: number;
  need: number;
  /** The chest on show holds a key: the next one to open, or else the one filling. */
  key: boolean;
}

export interface DailyInfo {
  claimable: boolean;
  day: number; // 1..7, the day that is (or was last) claimable
}

export type BreakStyle = 'halves' | 'lid' | 'shatter' | 'peel' | 'spin';
/** How one rock differs from the next of its kind. Fixed by its seed. */
export interface RockLook {
  mirror: boolean;
  tilt: number; // radians, about -0.14..0.14
  scale: number; // 0.9..1.12
  hue: number; // degrees, about -6..6
  breakStyle: BreakStyle;
}
export type NeedlePattern = 'plain' | 'offset' | 'twin' | 'drift' | 'shrink';
/** 0 Small, 1 Fine, 2 Huge, 3 Flawless. */
export type FindQuality = 0 | 1 | 2 | 3;

/** Positions are in rock units: (0, 0) is the rock's centre, 1 is its radius, y down. */
export interface FrenzyRock {
  id: number;
  u: number;
  v: number;
  r: number;
  hits: number;
  hitsNeeded: number;
  age: number;
  giant: boolean;
}
export interface FrenzyView {
  timeLeft: number;
  duration: number;
  total: number;
  count: number;
  best: number;
  rocks: readonly FrenzyRock[];
}
export interface MegaSpot {
  index: number;
  u: number;
  v: number;
  timeLeft: number;
  hit: boolean;
}

/** The mole's crossing: `t` runs 0..1, and what rides in the cart is seen from the start. */
export interface CritterView {
  t: number;
  prize: Reward;
  golden: boolean;
}
/** Everything the Crystals sheet says about Radiant finds. */
export interface RadiantInfo {
  open: boolean;
  /** Cracks since the last one, and the count at which the next is certain. */
  dry: number;
  sureAt: number;
  /** Chance of each rarity on a Perfect opening hit, 0..1. */
  odds: Record<Rarity, number>;
  /** Radiant kinds found at each place, in place order, and whether the row is full. */
  rows: { found: number; full: boolean }[];
}

export interface ActiveGeode {
  id: number; // unique per spawn
  tier: number;
  stars: number; // 1..5 mastery of that tier at spawn
  seed: number; // uint32, stable procedural shape
  crystalId: string;
  rarity: Rarity;
  isTeaser: boolean; // true for every non-common geode: rarity shows on the shell
  isGolden: boolean; // rare surprise, pays GOLDEN_MULT
  isMega: boolean;
  hitsNeeded: number; // 1, or 3 for Mega
  hitsDone: number;
  spawnedAt: number; // engine time (s)
  trait: RockTrait | null;
  twinCrystalId: string | null; // the second crystal of a twin rock
  look: RockLook;
  pattern: NeedlePattern;
  /** Pay for the harder pattern: 1, or 1.25 to 2. Shown on the meter. */
  patternBonus: number;
  /** A good enough blow could make this one Radiant. Only for painting ahead: never shown. */
  shine?: boolean;
  /** The rarity really inside when the shell shows a lower one (a rarity jump). Null for most rocks. */
  hidden: Rarity | null;
}

export interface CrackResult {
  grade: HitGrade;
  tier: number;
  crystalId: string;
  rarity: Rarity;
  coins: number; // value of this crack (pending if a re-cut offer follows)
  gems: number; // gems awarded by this crack (already credited)
  isMega: boolean;
  isAuto: boolean;
  isNewCrystal: boolean;
  streak: number;
  fever: boolean;
  trait: RockTrait | null;
  twinCrystalId: string | null;
  /** Gems a gem-studded rock dropped (already counted in `gems`); 0 otherwise. */
  traitGems: number;
  /** The second crystal of a twin rock was found for the first time. */
  isNewTwin: boolean;
  /** The shining variant of a crystal already on the shelf. */
  radiant: boolean;
  isNewRadiant: boolean;
  look: RockLook;
  /** Grams, for the plate and the records. */
  size: number;
  quality: FindQuality;
  /** Bigger than any earlier find of this crystal (never true for the first). */
  isBest: boolean;
  /** The rarity the shell showed before the jump, or null. `rarity` is always the true one. */
  jumpedFrom: Rarity | null;
  patternBonus: number;
  /** Seconds the find is shown before the next rock drops or an offer opens. */
  showTime: number;
  /** How many different crystals have been found, this one included. */
  collected?: number;
}

export type SecretId = 'lamp' | 'window' | 'cat' | 'chisel';
export type UpgradeKind = 'hammer' | 'luck' | 'chisel';

/** Everything the engine announces. Renderer, audio and HUD subscribe to these. */
export type GameEvent =
  | { type: 'spawn'; geode: ActiveGeode }
  | { type: 'swing'; grade: HitGrade; duration: number; isAuto: boolean; needle: number }
  | { type: 'impact'; grade: HitGrade; hit: number; hitsNeeded: number; streak: number; isAuto: boolean; isMega: boolean; /** What the streak pays, skills and all. */ streakPays?: number }
  | { type: 'split'; result: CrackResult }
  /** Coins/gems were credited. The renderer flies icons to the HUD. */
  | { type: 'payout'; coins: number; gems: number; source: 'crack' | 'sell' | 'recut' | 'offline' | 'shelf' | 'secret' | 'level' | 'goal' | 'chest' | 'daily' | 'dig' | 'titan' | 'critter' | 'pass' | 'fever' | 'perk' }
  | { type: 'recut-offer'; value: number; crystalId: string }
  | { type: 'recut-start' }
  | { type: 'recut-result'; success: boolean; coins: number; cut: number; final: boolean }
  | { type: 'fever-start'; duration: number }
  | { type: 'fever-end' }
  | { type: 'streak-saved' }
  | { type: 'streak-lost'; from: number; best: number; isBest: boolean }
  | { type: 'upgrade'; kind: UpgradeKind; level: number }
  | { type: 'hammer-evolve'; visual: HammerVisual }
  | { type: 'unlock-tier'; tier: number }
  | { type: 'select-tier'; tier: number }
  | { type: 'buy-hammer'; id: HammerId }
  | { type: 'equip-hammer'; id: EquippedHammer }
  | { type: 'star-up'; tier: number; stars: number }
  | { type: 'level-up'; level: number }
  | { type: 'era-up'; era: number }
  | { type: 'new-crystal'; crystalId: string }
  | { type: 'shelf-complete'; tier: number }
  | { type: 'shelf-claim'; tier: number }
  | { type: 'prestige'; shards: number }
  | { type: 'offline-ready'; coins: number }
  | { type: 'secret'; id: SecretId }
  | { type: 'denied' }
  | { type: 'options'; muted: boolean; music: boolean; musicVol: number; sfxVol: number; haptics: boolean }
  | { type: 'reset' }
  // ---- v2 ----
  | { type: 'level-reward'; level: number; rewards: Reward[] }
  | { type: 'goal-progress'; slot: number }
  /** `auto`: its prize is paid in the same breath and 'goal-claimed' follows. `def` is that goal: the next one has its place by now. */
  | { type: 'goal-done'; slot: number; auto?: boolean; def?: GoalDef }
  | { type: 'goal-claimed'; slot: number; rewards: Reward[] }
  | { type: 'chest-ready'; ready: number }
  | { type: 'chest-opened'; rewards: Reward[] }
  | { type: 'daily-ready'; day: number }
  | { type: 'daily-claimed'; day: number; rewards: Reward[] }
  | { type: 'boost-start'; cracks: number; /** Out of a chest or a gift, whose page has shown it. */ onPage?: true }
  | { type: 'boost-end' }
  | { type: 'milestone'; kind: UpgradeKind; level: number; gems: number }
  // ---- v3 ----
  /** A buddy chipped the waiting rock. Chips add a payout bonus; they never open it. */
  | { type: 'buddy-chip'; chips: number; max: number; bonus: number }
  // ---- v4 ----
  | { type: 'skill-learned'; id: SkillId; rank: number }
  | { type: 'skills-reset' }
  | { type: 'hammer-mastery'; id: EquippedHammer; level: number }
  /** Silver (2) or gold (3); the bronze of a first find is told by 'new-crystal'. */
  | { type: 'crystal-star'; crystalId: string; stars: number }
  | { type: 'mastery-star'; stars: number }
  // ---- v6: the Treasure Vault ----
  /** Keys earned; `keys` is the balance afterwards. */
  | { type: 'vault-keys'; amount: number; source: KeySource; keys: number }
  /** Sent once the outcome is decided and saved. */
  | { type: 'vault-opened'; results: OpenResult[] }
  | { type: 'vault-wear'; id: string | null }
  | { type: 'vault-craft'; id: string }
  // ---- v7 ----
  /** A place's Titan can now be fought at this rank. */
  | { type: 'titan-woke'; tier: number; rank: TitanRank }
  | {
    /** `medal` is the rank for a win and 0 for a loss; `newMedal` when that rank was beaten for the first time. */
    type: 'titan-result'; tier: number; rank: TitanRank; won: boolean; medal: TitanMedal; newMedal: boolean;
    score: number; rewards: Reward[];
  }
  /** The chest for a number of Titan stars was taken by hand. */
  | { type: 'titan-stars'; rewards: Reward[] }
  | { type: 'radiant'; crystalId: string; isNew: boolean; coins: number }
  | { type: 'critter'; prize: Reward }
  /** The cart mole has set out across the bench. */
  | { type: 'critter-out' }
  /** The main buddy raises a hand after a great hit. */
  | { type: 'five-up' }
  /** The hand was met: how many ever, and the gems this one paid. */
  | { type: 'high-five'; count: number; gems: number }
  /** A step of the streak ladder was reached and paid. */
  | { type: 'streak-step'; step: number; streak: number; rewards: Reward[] }
  /** A Good hit cost part of the streak, not all of it. */
  | { type: 'streak-drop'; from: number; to: number }
  | { type: 'frenzy-hit'; id: number; broke: boolean; giant: boolean; coins: number; total: number }
  | { type: 'frenzy-end'; total: number; count: number; best: number; isBest: boolean }
  /** A Perfect lit a pip of the hammer's perk; `full` when the next one sets it off. */
  | { type: 'perk-charge'; id: HammerId; pips: number; max: number; full: boolean }
  /** The perk went off, with the coins and gems it paid. */
  | { type: 'perk-fire'; id: HammerId; coins: number; gems: number }
  | { type: 'mega-spots'; spots: number }
  | { type: 'mega-spot'; index: number; bonus: number }
  | { type: 'recut-again'; cut: number; win: number; lose: number }
  | { type: 'pass-xp'; xp: number; level: number }
  | { type: 'pass-claimed'; level: number; rewards: Reward[] }
  // ---- v8 ----
  | { type: 'egg-laid'; egg: Egg }
  /** Its shell cracked further: `share` of the way to hatching. */
  | { type: 'egg-crack'; egg: Egg; share: number }
  | { type: 'egg-ready'; egg: Egg }
  | { type: 'buddy-hatched'; id: BuddyId; repeat: boolean; mastery: number }
  /** The lead or a helper changed place. */
  /** A deed has won this look; it is owned already. */
  | { type: 'look-won'; id: string; buddy: BuddyId }
  | { type: 'buddy-brought'; id: BuddyId; slot: 0 | 1 | 2 }
  /** The lead reached a mastery step. */
  | { type: 'buddy-mastery'; id: BuddyId; step: number }
  | { type: 'hammer-forged'; id: HammerId; step: ForgeStep }
  | { type: 'chapter-prize'; place: number; at: 3 | 5 };

/** Alias kept for the spec's naming. */
export type RenderEvent = GameEvent;

export interface Zones {
  /** Centre of the green, 0..1. 0.5 unless the rock has a pattern. */
  center: number;
  /** A second green of a twin pattern: hitting either counts. `scale` multiplies the half-widths. */
  second: { center: number; scale: number } | null;
  /** Half-widths around the centre, in normalized bar units. */
  jackpotHalf: number;
  perfectHalf: number;
  goodHalf: number;
}

export interface RecutDial {
  angle: number; // radians, current needle angle (0 = 3 o'clock, clockwise)
  windowStart: number; // radians
  windowSize: number; // radians
}

/** The find on the cutting wheel, from the first offer until the next rock. */
export interface RecutStage {
  /** The cut on offer or in progress, 1 to maxCuts. */
  cut: number;
  maxCuts: number;
  /** Coins in hand after a win or a miss at this cut. */
  win: number;
  lose: number;
  /** Coins in hand now. */
  value: number;
  /** Clean cuts so far. */
  made: number;
  /** A win is in hand and waiting to be banked or risked. */
  canBank: boolean;
  /** The coins have been taken. */
  banked: boolean;
  /** The best re-cut before this one. */
  best: number;
  /** This cut cannot lose: a miss pays the sell price. */
  free: boolean;
}

/** The perk of the special hammer in hand (game/hammerPerks.ts). */
export interface PerkView {
  id: HammerId;
  pips: number;
  max: number;
  /** The next Perfect that opens a rock sets it off. */
  ready: boolean;
  /** A spare shield is up (Streak-Guard). */
  shield: boolean;
}

export interface RenderView {
  time: number; // engine seconds since start
  phase: GamePhase;
  phaseTime: number; // seconds in current phase
  geode: ActiveGeode;
  needle: number; // 0..1
  zones: Zones;
  lockedNeedle: number | null; // needle position locked by the last tap, while it is shown
  lastGrade: HitGrade | null;
  /** Seconds since the latest impact on this geode, or null. */
  hitAge: number | null;
  streak: number;
  feverActive: boolean;
  feverTimeLeft: number;
  feverDuration: number;
  swing: { t: number; grade: HitGrade; isAuto: boolean } | null; // t 0..1 up to impact
  /** t = seconds since the final impact; duration = when the next rock comes (unless a re-cut is offered). */
  split: { t: number; result: CrackResult; duration: number } | null;
  recut: RecutDial | null;
  /** `waits`: the first offer of a save, which shows no clock and has plenty of time. */
  recutOffer: { value: number; timeLeft: number; duration: number; waits?: boolean } | null;
  hammerLevel: number;
  luckLevel: number;
  chiselLevel: number;
  chiselInterval: number; // seconds between auto strikes (0 when locked)
  chiselProgress: number; // 0..1 toward the next auto strike
  equippedHammer: EquippedHammer;
  artisanLevel: number;
  era: number; // 0..5
  selectedTier: number;
  // ---- v2 ----
  boostCracks: number;
  tutorial: number;
  buddyForm: number; // 0..4
  buddyCount: number; // 0..3
  // ---- v3 ----
  buddyChips: number; // chips on the current rock
  buddyChipMax: number; // 0 while there is no buddy
  buddyBonus: number; // extra payout those chips have earned, 0.2 = +20%
  // ---- v7 ----
  frenzy: FrenzyView | null;
  megaSpots: readonly MegaSpot[] | null;
  /** The step of the streak ladder reached (0 = none) and the next one ahead. */
  streakStep: number;
  streakNext: { at: number; label: string } | null;
  recutStage: RecutStage | null;
  /** The cart mole while he crosses the bench. */
  critter: CritterView | null;
  /** The rule the waiting rock plays by (game/placeRules.ts), and the stars of a shower. */
  rule?: import('../game/placeRules').RuleView;
  /** The pips of the hammer in hand; null for one without a perk. */
  perk: PerkView | null;
  // ---- v8 ----
  lead: BuddyId | null;
  /** At most two. */
  helpers: readonly BuddyId[];
  /** Their mastery steps, 0 to 5: the lead's, then the helpers'. */
  wear: readonly number[];
  /** The egg in the nest: how warm it is, the colour of its shell, and how many wait in all. */
  egg: { share: number; rarity: BuddyRarity; line: number } | null;
  /** The place being saved for, `art` its picture's name. Null at the last place. */
  nextPlace: { name: string; share: number; art: string } | null;
  forge: Partial<Record<HammerId, ForgeStep>>;
}

export interface PrestigeInfo {
  eligible: boolean; // T6+ unlocked and shards > 0
  unlocked: boolean; // T6+ unlocked
  shards: number; // shards that would be earned now
  totalShards: number;
  multiplier: number; // current permanent multiplier
  nextMultiplier: number; // after prestiging now
  nextShardAt: number; // lifetime coins needed for one more shard than projected
}

/** What comes after Fortune's last level. */
export interface FortuneStars {
  /** Fortune is at its maximum and the player has come far enough. */
  open: boolean;
  stars: number;
  max: number;
  /** Null once all of them are bought. */
  cost: number | null;
  /** What one star adds to the Mythic chance: 0.02 = 2% of it. */
  step: number;
}

export interface UpgradeCosts {
  hammer: number;
  luck: number;
  chisel: number;
  nextTier: number | null; // null when all tiers are unlocked
}

export interface SaveStorage {
  load(): SaveState;
  save(state: SaveState): void;
  clear(): void;
}

export interface EngineDeps {
  storage: SaveStorage;
  rng?: () => number; // [0,1)
  now?: () => number; // epoch ms
  /** Hammer perks charge and pay: the live stage asks for them, the simulated player goes without. */
  perks?: boolean;
}

export interface Engine {
  update(dt: number): void;
  view(): RenderView;
  state(): Readonly<SaveState>;
  on(fn: (e: GameEvent) => void): () => void;
  /** One strike: swing when ready, resolve the dial in RECUT. Ignored while a sell or re-cut offer is up. */
  tap(): void;
  /** A tap on the stage, in rock units. Hits a frenzy rock or a Mega weak spot under it; otherwise the same as tap(). */
  tapAt(u: number, v: number): void;
  /** Take the coins after a winning cut instead of cutting again. */
  recutBank(): void;
  /** The mole was tapped. */
  claimCritter(): void;
  /** The buddy's raised hand was tapped. True when it was still up. */
  highFive(): boolean;
  radiantInfo(): RadiantInfo;
  buyHammer(): boolean;
  buyLuck(): boolean;
  buyChisel(): boolean;
  unlockNextTier(): boolean;
  selectTier(tier: number): boolean;
  purchaseSpecialHammer(id: HammerId): boolean;
  equipHammer(id: EquippedHammer): boolean;
  sellOffer(): void;
  startRecut(): void;
  claimShelf(tier: number): boolean;
  pendingOffline(): number;
  claimOffline(): number;
  prestigeInfo(): PrestigeInfo;
  prestige(): boolean;
  /** Returns gems awarded (0 if on cooldown or no reward). Always emits 'secret'. */
  claimSecret(id: SecretId): number;
  costs(): UpgradeCosts;
  coinMultiplier(): number; // shelf x prestige x hammer perk and mastery x crystal stars x Mastery Stars x Titan ranks
  /** The engine stays paused while any reason is set. */
  setPaused(paused: boolean, reason?: string): void;
  setOption(key: 'muted' | 'music' | 'haptics', value: boolean): void;
  setVolume(key: 'musicVol' | 'sfxVol', value: number): void;
  levelRoad(): LevelRoadInfo;
  claimLevel(level: number): Reward[] | null;
  goals(): GoalView[];
  /** Only a goal of the lesson and a big one wait for this; every other one pays by itself. */
  claimGoal(slot: number): Reward[] | null;
  chest(): ChestInfo;
  openChest(): Reward[] | null;
  daily(): DailyInfo;
  claimDaily(): Reward[] | null;
  setTutorial(step: number): void;
  markTip(id: string): void;
  onHidden(): void; // page hidden: stamp lastSeen and save
  onVisible(): void; // page visible again: compute offline earnings
  resetSave(): void;
  /** Another save takes the place of this one, on the spot; the sound settings of this phone stay. */
  loadSave(next: SaveState): void;
  flush(): void; // save now
  // ---- v4 ----
  skills(): SkillsInfo;
  learnSkill(id: SkillId): boolean;
  respecSkills(): boolean;
  hammerMastery(id: EquippedHammer): MasteryInfo;
  crystalStars(crystalId: string): number; // 0..3
  upgradeLimit(kind: UpgradeKind): UpgradeLimit;
  // ---- v8 ----
  fortuneStars(): FortuneStars;
  buyFortuneStar(): boolean;
  /** Opens the egg that is ready; what is in it was fixed when it was laid. */
  hatch(): HatchResult | null;
  /** Brings an owned buddy along: 0 leads, 1 and 2 keep him company. */
  bring(id: BuddyId, slot: 0 | 1 | 2): boolean;
  /** The player has looked at an owned buddy: he is no longer new. */
  meet(id: BuddyId): void;
  /** Pays gems for the next forge step of an owned hammer. */
  forge(id: HammerId): boolean;
  /** Double coins for gems, once every hammer has its third step: how many are left today, null while it is not on offer. */
  gemBoostsLeft(): number | null;
  buyGemBoost(): boolean;
  chapter(place: number): ChapterView;
  // ---- v5 ----
  readonly dig: DigController;
  // ---- v6 ----
  readonly vault: VaultController;
  /** The buddies' looks and the capsule. */
  readonly wardrobe: WardrobeController;
  // ---- v7 ----
  readonly titan: TitanController;
  readonly pass: PassController;
}

export interface Point {
  x: number;
  y: number;
}

/** Input to the geode drawing functions (geodeRenderer.ts). Positions are CSS px. */
export interface GeodeDrawOptions {
  x: number; // geode centre
  y: number;
  r: number; // radius
  tier: number; // 1 and up
  stars: number; // 1..5
  seed: number;
  crystal: CrystalDef;
  time: number; // seconds, for ambient animation
  spawnAge: number; // seconds since this geode appeared (drop-in squash)
  teaser: Rarity | null; // non-null: tremble and glow hairline cracks in that rarity's colour
  hitsDone: number; // Mega-Geode progress
  hitsNeeded: number; // 1 or 3
  hitAge: number | null; // seconds since the latest impact
  splitAge: number | null; // null while intact; seconds since the final impact once split
  grade: HitGrade | null; // grade of the latest impact
  fever: boolean;
  rarity: Rarity; // drives the shell's look
  golden: boolean;
  trait?: RockTrait | null; // v4 special rock
  look?: RockLook; // how this rock differs from its kind; none in portraits
}

/** Input to drawBuddy (buddyArt.ts). */
export interface BuddyDrawOptions {
  x: number; // centre
  y: number; // feet (bench line)
  size: number; // height in px
  form: number; // 0..4
  slot: number; // 0 main buddy, 1 and 2 helpers
  time: number;
  charge: number; // 0..1 toward the next strike
  strikeAge: number | null; // seconds since its last auto strike
  pokeAge: number | null; // seconds since the player tapped it
  cheerAge: number | null; // seconds since something worth cheering
}

export interface BackgroundView {
  era: number; // 0..5
  place: number; // the selected place, 1 and up
  /** Where a trip already ordered will lead while the clouds still cover the stage: its scene is painted meanwhile. */
  bound?: number;
  time: number;
  feverActive: boolean;
  /** A rock is open: nobody looks at the room, and no new one is made. Pictures that come late wait. */
  breaking?: boolean;
}

/** CSS-pixel layout of the shell. The canvas fills the whole shell. */
export interface Layout {
  width: number;
  height: number;
  dpr: number; // already capped at 2
  safeTop: number; // height covered by the HUD top bar
  safeBottom: number; // height covered by the bottom dock
  coinTarget: Point; // centre of the coin pill icon
  gemTarget: Point; // centre of the gem pill icon
  /** Set on a device that is struggling: fewer particles. */
  lean?: boolean;
}

export interface Renderer {
  setLayout(layout: Layout): void;
  /** Advance visual effects. Returns the dt the engine should simulate (0 during hit-stop). */
  update(dt: number, view: RenderView): number;
  render(view: RenderView): void;
  /** Make one slice of the pictures the bench will need. True once nothing is left to make; call it before the title lifts. */
  prepare?(view: RenderView): boolean;
  handle(e: GameEvent, view: RenderView): void;
  /** Hit-test hidden interactive spots. Returns the secret poked (and animates it), else null. */
  pointer(x: number, y: number, view: RenderView): SecretId | 'critter' | 'block' | null;
  /** Shell pixels to rock units, for Engine.tapAt. */
  toRock(x: number, y: number): { u: number; v: number };
  /** `left`: how many of that kind are still on their way. */
  onPickup(fn: (kind: 'coin' | 'gem', left: number) => void): void;
  particleCount(): number;
  /** Where the stage has words up now, in shell pixels. */
  words?(): readonly { x: number; y: number; w: number; h: number }[];
}

export type UiSound =
  | 'tap' | 'open' | 'close' | 'denied' | 'claim' | 'buy' | 'celebrate' | 'tick'
  | 'press' | 'chestShake' | 'chestOpen' | 'reward' | 'step' | 'introRise' | 'introImpact' | 'logo' | 'forge'
  | 'introDusk' | 'introFlash' | 'introSweep'
  | 'vaultKey' | 'vaultDoor' | 'reelTick' | 'reelStop'
  | 'skinCommon' | 'skinRare' | 'skinEpic' | 'skinLegendary' | 'skinCelestial'
  | 'mineHit' | 'mineBreak' | 'mineFind' | 'mineStairs' | 'mineBoss'
  | 'titanIntro' | 'titanSpot' | 'titanPerfect' | 'titanGood' | 'titanGlance' | 'titanTrap' | 'titanPhase'
  | 'titanBreak' | 'titanHeld' | 'titanPrize' | 'titanWake'
  | 'radiantHush' | 'radiantChime' | 'moleRoll' | 'moleCatch'
  | 'buddyPick' | 'highFive' | 'passClaim' | 'arrival' | 'bossEnter' | 'bossPhase' | 'bossDown'
  | 'perkFull' | 'perkSpend' | 'ruleHit' | 'rulePiece' | 'starLand' | 'cardFlip' | 'sealStep'
  // ---- v8 ----
  | 'skinPrimordial' | 'vaultRoll' | 'vaultHush' | 'skinEquip' | 'dustPour'
  | 'eggLand' | 'eggCrack' | 'buddyHatch' | 'buddyCall' | 'buddyEquip'
  | 'duelWindup' | 'duelParry' | 'duelPerfect' | 'duelDodge' | 'duelHold' | 'duelStrike' | 'duelHurt' | 'duelArmour'
  | 'duelFinish' | 'duelLaugh'
  | 'hammerForged' | 'learn' | 'learnMaster' | 'roadStep' | 'roadStamp' | 'tabTick' | 'countUp' | 'padlock' | 'parcel'
  | 'pageTurn' | 'placeSeal' | 'recutOffer';

export interface SoundSystem {
  /** Attach the capture-phase pointerdown/keydown listeners that create and resume the AudioContext. */
  install(target: Window): void;
  handle(e: GameEvent): void;
  setOptions(muted: boolean, music: boolean): void;
  setVolumes(music: number, sfx: number): void;
  setHaptics(on: boolean): void;
  /** Which soundtrack to play. */
  setScene(scene: 'title' | 'game' | 'dig' | 'titan'): void;
  ui(kind: UiSound): void;
  pickup(kind: 'coin' | 'gem'): void;
  status(): { state: AudioContextState | 'none'; voices: number };
}

export interface Hud {
  /** Current insets and icon targets, in shell CSS pixels. */
  insets(): { safeTop: number; safeBottom: number; coinTarget: Point; gemTarget: Point };
  update(dt: number, view: RenderView): void;
  handle(e: GameEvent): void;
  /** A flying coin/gem arrived: bounce the matching pill. */
  bump(kind: 'coin' | 'gem', left: number): void;
  /** The page of the buddies, unless something else has the screen. */
  openBuddies(): void;
}

export interface GeodeDebug {
  readonly phase: GamePhase;
  readonly coins: number;
  readonly gems: number;
  readonly streak: number;
  readonly artisanLevel: number;
  readonly tier: number;
  readonly feverActive: boolean;
  readonly lastGrade: HitGrade | null;
  readonly particles: number;
  readonly totalCracks: number;
  readonly needle: number;
  /** Where the green sits on the meter now: tests aim here. */
  readonly aim: number;
  readonly audioState: string;
  forceFever(): void;
  forceRecut(): void;
  grantCoins(n: number): void;
  grantGems(n: number): void;
  forceMega(): void;
  /** Every pip of the hammer's perk is lit. */
  forcePerk(): void;
  forceGolden(): void;
  forceChest(): void;
  /** Where the cart mole is, in shell pixels, and the band that takes no swings meanwhile. */
  readonly mole: { x: number; y: number; w: number; h: number; bandTop: number; bandFoot: number } | null;
  /** The next find is Radiant. */
  forceRadiant(): void;
  /** The cart mole steps out, with this prize or a rolled one. */
  forceCritter(kind?: 'coins' | 'boost' | 'keys' | 'chest'): void;
  forceRarity(r: Rarity): void;
  skipTutorial(): void;
  grantXp(n: number): void;
  /** The waiting rock gets this trait. */
  forceTrait(trait: RockTrait): void;
  /** Open the Deep Dig with full lanterns, plus this much ore. */
  openDig(ore?: number): void;
  /** Wake a place's Titan at this rank (rank I by default) and open its fight. */
  openTitan(tier: number, rank?: TitanRank): void;
  /** The Titan duel on screen, with everything a test needs to play it (places in shell pixels); null outside one. */
  readonly titanFight: {
    act: DuelAct; stage: TitanRank; phase: number; time: number; flames: number; armour: number[]; opening: string; dial: number;
    move: {
      id: number; verb: Verb; left: number; answered: boolean; held: boolean; beam: number; real: boolean; side: Side | null; blocked: boolean;
      order: number[] | null; answer: boolean; tapped: number;
    } | null;
    /** The seals the Sphinx wears, where they may be tapped as well: left, middle, right. */
    readonly seals: ReadonlyArray<{ x: number; y: number } | null>;
    cores: Array<{ id: number; x: number; y: number }>; needle: number | null; green: number; seen: number;
  } | null;
  /** Open every place up to this one and go there. */
  forcePlace(tier: number): void;
  // ---- v8 ----
  grant(what: 'keys', n: number): void;
  /** The next key opened gives this skin, or a skin of this rarity. */
  forceSkin(id: string): void;
  forceRarity6(rarity: SkinRarity): void;
  /** Exactly this player level, without its prizes. */
  setLevel(n: number): void;
  /** Exactly the places up to this one, and go there. */
  setPlace(n: number): void;
  /** Put a celebration on screen now (hud.ts), with its longest words if asked. */
  forceReveal?(kind: string, o?: { longest?: boolean; level?: number }): void;
  /** Words the stage has up now, in shell pixels. */
  readonly words: readonly { x: number; y: number; w: number; h: number }[];
  /** An egg, warm enough to hatch, with this buddy in it if one is named. */
  layEgg(kind: 'workshop' | 'place' | 'feat' | 'first', id?: string): void;
  /** This buddy joins at once, with the show. */
  hatch(id: string): void;
  forge(id: HammerId, step: ForgeStep): void;
  /** So many ticks of a place's chapter done, and paid. */
  setChapter(place: number, n: number): void;
  /** What the goal bar, the stage badge and the dock say now; null before the screen is up. */
  ask(): import('../ui/ask').Asks | null;
  /** Owns this buddy look, and its buddy, and wears it unless told not to. */
  grantLook(id: string, wear?: boolean): void;
  /** So many opens go into the buddy capsule: 5 fill the first one. */
  grantCapsule(opens?: number): void;
  /** The full capsule opens now. */
  openCapsule?(): void;
  listLooks(): Array<{ id: string; buddy: BuddyId; rarity: string; owned: boolean; worn: boolean }>;
  listBuddies(): Array<{ id: BuddyId; owned: boolean; rocks: number; module: boolean }>;
}

declare global {
  interface Window {
    __GEODE_DEBUG__?: GeodeDebug;
    /** Set before load (tests) to go straight to the workbench. */
    __SKIP_INTRO__?: boolean;
  }
}
