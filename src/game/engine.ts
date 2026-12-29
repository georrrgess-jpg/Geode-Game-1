/**
 * Core loop and state machine. Owned by the ENGINE agent.
 *
 * Driven only by update(dt) and the public actions: no timers, and all chance
 * and wall-clock time come from the injected rng/now. Events are queued while an
 * operation mutates state and delivered once the view is consistent again, so a
 * listener may safely call back into the engine.
 */
import { castIds } from '../buddy/cast';
import { buddySkin, BUDDY_SKINS, wearLooks } from '../buddy/skins';
import {
  eggRarity, eggShare, featProgress, FEATS, hatchEgg, layEgg, layFeatEgg, layFirstEgg, nestEgg, REPEAT_MASTERY, settleEggs, warmEggs,
  type EggContext, type EggOrder, type HatchResult,
} from '../buddy/eggs';
import { activePerk, addMastery, leadRock, stepOf, wholePerk, type ActivePerk } from '../buddy/mastery';
import { BUDDIES, OLD_FORMS, STREAK_KEPT, type BuddyId, type FeatId, type PerkKind } from '../buddy/roster';
import { bringBuddy, type Egg } from '../buddy/save';
import { ERAS, getCrystal, getHammer, getTier, MAX_TIER, TIERS } from '../data/catalog';
import { SKILLS } from '../data/skills';
import { DIG_HAMMERS, DIG_UNLOCK_CRACKS, MAX_LANTERNS } from '../dig/data';
import { createDig, type DigModel } from '../dig/model';
import type { DigController } from '../dig/types';
import { PASS_OPEN_LEVEL, passRewards } from '../pass/data';
import { createPass } from '../pass/model';
import type { PassController } from '../pass/types';
import { CAPSULE_GEMS, capsuleOffer, capsuleView, fillCapsule, skinFeat, takeSkin, winSkins, type Deeds, type WardrobeController } from '../vault/capsule';
import { createVault } from '../vault/model';
import { skinById, SKINS } from '../vault/catalog';
import { setStarFloor } from '../vault/stars';
import { DUPLICATE_DUST, type KeySource, type VaultController } from '../vault/types';
import { TITAN_FIST, titanFor, TITANS, wakeAt } from '../titan/data';
import { createTitans } from '../titan/model';
import type { TitanMedal } from '../titan/types';
import {
  chestRewards, dailyRewards, goalFor, levelRewards, setWorthSource, type PinnedGoal,
} from '../data/rewards';
import { MAX_AMOUNT, MAX_BOOST, MAX_CHESTS, MAX_LEVEL } from '../save/storage';
import type {
  ActiveGeode, BreakStyle, CrackResult, CrystalDef, DailyInfo, Engine, EngineDeps, EquippedHammer, FortuneStars, GameEvent, GamePhase,
  GoalType, HammerId, HitGrade, MasteryInfo, MegaSpot, PrestigeInfo, Rarity, RecutStage, RenderView, Reward, RockTrait, SaveState,
  SkillId, SkillsInfo, SkillView, UpgradeKind, UpgradeLimit, Zones,
} from '../shared/types';
import * as B from './balance';
import { installDebugHook } from './debugHook';
import { createFives, FRIEND_GEMS, FRIEND_STEPS, GIFT_MAX } from './buddies';
import { chapterDeed, chapterOf, payChapter } from './chapters';
import { createCritter, MOLE_FROM_PLACE } from './critter';
import { allForged, forgeBonus, forgeHammer, forgeStep, GEM_BOOST, gemBoostsLeft, roadHammer, type ForgeStep } from './forging';
import { LATE_GEMS, payPast, roadStops, stopAt, stopRewards, stopsDue, stopsLate, type ClaimMark, type RoadStop } from './roadExtra';
import { breakLook, disguise, findMult, rollFind, rollLook, showTime } from './find';
import { CHEST_OPENED, countFirstHit, onBoard, settleFirstGoals, stepFirstGoals } from './firstGoals';
import { createFrenzy, type Frenzy, type FrenzyHit } from './frenzy';
import { createPerks, perkCoins, PERKS } from './hammerPerks';
import { MEGA_SPOT_BONUS, MEGA_SPOT_DELAY, megaSpotsFor, spotUnder } from './megaSpots';
import {
  applyPattern, needleSpeedFor, PATTERN_AFTER_CRACKS, PATTERN_PAY, PATTERN_SHOW, PLAIN_ROLL, rollPattern, type PatternRoll,
} from './pattern';
import { createPlaceRules } from './placeRules';
import { RADIANT_HUSH, RADIANT_LINGER, RADIANT_PAY, radiantInfo, radiantRows, radiantOpen, rollRadiant } from './radiant';
import { afterGood, stepAt, stepPromise, stepRewards, streakNext, type StreakPromise } from './streak';
import { inArc, TAU, type RecutDialState } from './dialState';

/** A tap this long into a split (with nothing on offer) jumps to the next rock. */
const SKIP_AFTER = 0.34;
/** The find is shown first: the Sell or Re-cut choice appears, and its clock starts, this long into a split. */
/** The shortest showing before a choice is offered; the view holds the offer back until the find's own is over. */
export const OFFER_REVEAL_SECONDS = 1.5;
/** The lesson's step about coloured shells: the only one that puts a Rare rock on the bench. */
export const TUTORIAL_RARITY_STEP = 3;
/** Pip's egg is the prize of this level of the road; whoever has not fetched it by this rock is brought it. */
const PIP_LEVEL = 3;
const PIP_BY_ROCK = 40;
/** The tip of a save that has heard of the egg its old Buddy level brought. */
const WELCOME_EGG_TOLD = 'v8-welcome-egg';
/** The tip of a save that has been asked once whether to sell or to cut: from then on the question has a clock. */
export const CUT_ASKED = 'v8-cut-asked';
/** The first offer shows no clock, but a bench left alone goes on: it sells after this long. */
export const FIRST_OFFER_SECONDS = 20;
const WELCOME_EGG_AFTER = 1; // seconds of play
/** Shelves filled before there were eggs: this many lay one, a day apart, and each other pays gems. */
const OLD_SHELF_EGGS = 3;
const OLD_SHELF_GEMS = 40;
const DAY_MS = 86_400_000;
/** What every tenth Mastery Star gives, in this order; gems once all are owned. */
const PAST_SKINS = SKINS.filter((s) => s.rarity === 'LEGENDARY').map((s) => s.id);
/** Seconds between two goals that were finished together. */
const GOAL_REST = 6;
/** Dial taps this soon after the dial opens are treated as the tail of a double tap. */
const DIAL_ARM = 0.18;
/** Until the needle is this close before the green, in rad, a tap could only lose: the bench does not take it (tooEarly in dialState.ts). */
const DIAL_NEAR = 0.35;
/** A tap may dismiss the dial result after this long. */
const RESULT_SKIP_AFTER = 0.35;
/** Away for longer than this, a crystal in hand is sold and a Gold Fever paid. */
const AWAY_MS = 5 * 60_000;
const EPSILON = 1e-9;
/** Gems paid instead of a reward that cannot be given (an owned hammer pays its full gem price). */
const SPARE_LEVEL_GEMS = 5;
const SPARE_FEVER_GEMS = 20;
const SPARE_CHEST_GEMS = 10;
/** Dice cast by the rock itself, for the Radiants and the mole: they never shift the other dice. */
const rockDice = (seed: number): number => {
  let t = (seed ^ 0x5bac1c6) + 0x6d2b79f5;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** Nothing special about the rock: what the QA hook and the tutorial start from. */
const PLAIN = {
  isMega: false, isGolden: false, hitsNeeded: 1, trait: null, twinCrystalId: null, hidden: null, pattern: 'plain', patternBonus: 1,
} as const;
/** A last daily claim dated further ahead than this means the device clock was wrong then. */
const CLOCK_SLACK_MS = 2 * 86_400_000;

type PayoutSource = Extract<GameEvent, { type: 'payout' }>['source'];
/** What a key prize is called when it comes with something else. */
const KEYS_FROM: Partial<Record<PayoutSource, KeySource>> = { titan: 'titan', critter: 'critter', level: 'road', pass: 'pass', chest: 'chest', daily: 'daily' };

const LEVEL_KEY = { hammer: 'hammerLevel', luck: 'luckLevel', chisel: 'chiselLevel' } as const;
const REWARD_UPGRADE = { power: 'hammer', fortune: 'luck', buddy: 'chisel' } as const;

type Mode = 'ready' | 'swing' | 'split' | 'recut';

const RARITY_RANK: Record<Rarity, number> = { COMMON: 0, RARE: 1, EPIC: 2, MYTHIC: 3 };

export function createEngine(deps: EngineDeps): Engine {
  const rng = deps.rng ?? Math.random;
  const now = deps.now ?? Date.now;
  const storage = deps.storage;
  const state: SaveState = storage.load();
  state.selectedTier = Math.max(1, Math.min(state.selectedTier, state.unlockedTier));

  const listeners: Array<(e: GameEvent) => void> = [];
  const queue: GameEvent[] = [];
  let dispatching = false;
  let booted = false;

  // ----- clocks -----
  let time = 0; // always advances
  let play = 0; // advances only while unpaused
  let phaseTime = 0;
  let saveTimer = 0;
  const pauses = new Set<string>(); // paused while any reason is set
  let hidden = false; // the page is in the background
  let hiddenAt = 0; // since when, by the wall clock

  // ----- strike state -----
  let mode: Mode = 'ready';
  let geode: ActiveGeode;
  let nextGeodeId = 1;
  let needlePhase = 0.11;
  let locked: number | null = null;
  let recover = 0; // Mega-Geode pause between hits
  const swing = { t: 0, grade: 'GOOD' as HitGrade, fever: false };
  let welcomeIn = Infinity; // when the welcome egg is told, in seconds of play
  let goalRest = 0; // the next one is paid no sooner than this
  let settledOnce = state.tutorial < B.TUTORIAL_DONE; // the goals of a loaded save have been looked at
  let tipsSeen = -1;
  let goalsDue = true; // a finished goal waits to be paid; asked once on loading too
  let xpCarry = 0; // the fraction of an XP point Scholar has earned so far
  let split: { t: number; result: CrackResult; duration: number } | null = null;
  let offer: { value: number; timeLeft: number; duration: number; waits?: boolean } | null = null;
  let dial: RecutDialState | null = null;
  let dialStart = 0;
  let held = 0; // coins earned but not yet credited (offer or dial)
  let cutBase = 0; // what the find on the wheel was worth before the first cut
  let cutsMade = 0;
  let cutBest = 0; // the best re-cut before this one
  let banking = 0; // seconds left of showing off a banked find
  const cutStage: RecutStage = {
    cut: 1, maxCuts: B.RECUT_STEPS.length, win: 0, lose: 0, value: 0, made: 0, canBank: false, banked: false, best: 0, free: false,
  };
  let lastGrade: HitGrade | null = null;
  let hitAge: number | null = null;

  // ----- per-geode tallies -----
  let hitGrades: HitGrade[] = [];
  let patternAge = 0; // seconds the needle has been free since the last blow
  let crackGems = 0; // every gem this geode awarded
  let unpaidGems = 0; // credited but not yet announced with a payout
  let chips = 0; // buddy chips on the rock on the bench

  // ----- session state -----
  let feverActive = false;
  let feverLeft = 0;
  let feverLength = B.FEVER_DURATION; // of the Gold Fever now burning
  let frenzy: Frenzy | null = null;
  let spots: MegaSpot[] = [];
  let spotsIn = 0; // seconds until the weak spots of the last blow open: its word is up until then
  let spotBonus = 0; // earned on the weak spots of the rock on the bench
  let streak = 0;
  let stepPaid = 0; // highest step of the ladder paid since the streak began
  let streakIsBest = false; // this streak has passed the longest one ever
  let promised: StreakPromise | null = null; // what a step of the ladder said about the next rock
  let lastTapAt = -1e9; // in seconds of play
  let settleUntil = 0; // until then, taps in quick succession still belong to the frenzy
  let moleRolls = 0;
  const mole = createCritter({ rng: () => rockDice(geode.seed ^ ++moleRolls), worth: () => worthAt(), chosen: () => {
    emit({ type: 'critter-out' });
    save();
  } });
  let rigRadiant = false; // the next find is Radiant (tests)
  const rules = createPlaceRules({
    worth: () => worthAt(), knows: (tip) => state.tips.includes(tip),
    learn: (tip) => void (state.tips.includes(tip) || state.tips.push(tip)),
    pay: (coins, gems) => {
      state.gems += gems;
      payout(coins, gems, 'goal');
    },
  });
  let missStreak = 0;
  let guardReadyAt = 0;
  const perks = deps.perks ? createPerks() : null;
  let chiselTimer = 0;
  const fives = createFives();
  let giftChips = 0; // chips from high fives, waiting for a rock with room
  let catReadyAt = 0; // engine clock
  let dailyAnnounced = ''; // the day 'daily-ready' was last sent for
  let extras: { paid: number; list: ReturnType<typeof roadStops> } | null = null;
  let leadPerk: ActivePerk | null = null; // what the lead does, kept by refreshPerk()
  let sinceTrick = 0; // rocks since a perk that comes back after so many
  let feverPart = 0; // the part of a Fever pip the lead has added so far
  let secondTry = false; // this cut has had its second try
  let lessonRareDone = false; // the lesson's Rare rock has been cracked

  const view = {} as RenderView;
  const viewSwing = { t: 0, grade: 'GOOD' as HitGrade, isAuto: false };
  const viewWear = [0, 0, 0];
  const viewEgg: NonNullable<RenderView['egg']> = { share: 0, rarity: 'COMMON', line: 0 };
  const viewNext: NonNullable<RenderView['nextPlace']> = { name: '', share: 0, art: '' };
  const viewSplit = { t: 0, result: null as unknown as CrackResult, duration: 0 };
  const zones: Zones = { center: 0.5, second: null, jackpotHalf: 0, perfectHalf: 0, goodHalf: 0 };

  // ---------------------------------------------------------------- helpers

  const emit = (e: GameEvent): void => {
    queue.push(e);
  };

  const rank = (id: SkillId): number => state.skills[id] ?? 0;

  const hammerCracksOf = (id: EquippedHammer): number => state.hammerCracks[id] ?? 0;

  const crystalStarTotal = (): number => {
    let n = 0;
    for (const id in state.discovered) n += B.crystalStarsFor(state.discovered[id]!);
    return n;
  };

  const globalMult = (): number =>
    B.globalCoinMult({
      shelfCount: state.shelfClaimed.length, totalShards: state.totalShards, hammer: state.equippedHammer,
      hammerMastery: B.hammerMasteryLevel(hammerCracksOf(state.equippedHammer)),
      crystalStars: crystalStarTotal(), masteryStars: state.masteryStars, radiantRows: radiantRows(state),
    }) * (1 + titans.coinBonus()) * (1 + forgeBonus(state, state.equippedHammer)) * (1 + perkOf('coins'));

  /** The strength of the lead's perk if it is of this kind, else 0. */
  const perkOf = (kind: PerkKind): number => (leadPerk?.kind === kind ? leadPerk.amount : 0);
  const refreshPerk = (): void => {
    leadPerk = activePerk(state.buddies);
  };
  /** For a perk that comes back after so many rocks: true, and it starts over, when it is due. */
  const trickDue = (kind: PerkKind): boolean => {
    const every = perkOf(kind);
    if (every <= 0 || sinceTrick < every) return false;
    sinceTrick = 0;
    return true;
  };

  /** The highest level an upgrade can be bought up to right now. */
  const levelCap = (kind: UpgradeKind): number =>
    Math.min(MAX_LEVEL, kind === 'hammer' ? B.powerCap(state.artisanLevel) + state.powerCredit : B.upgradeCap(kind));

  /** Price of the next level, `ahead` levels further on. Levels carried over from before v4 are free. */
  const price = (kind: UpgradeKind, ahead = 0): number =>
    B.upgradeCost(kind, state[LEVEL_KEY[kind]] + ahead - (kind === 'hammer' ? state.powerCredit : 0));

  /** Whether the lead helps with the chest on the bench is fixed by the rock it began at. */
  const chestNeed = (): number =>
    B.chestNeed(rank('hunter'), state.equippedHammer) - (rockDice(state.totalCracks - state.chestCharge) < perkOf('chest') ? 1 : 0);

  /** The newest open place: older ones pay a share of it. */
  const bestPlace = (): { tier: number; stars: number } =>
    ({ tier: state.unlockedTier, stars: B.masteryStars(state.tierCracks[state.unlockedTier - 1] ?? 0) });

  /** What a crack pays right now at a place; coin rewards are priced by it. */
  const worthAt = (tier: number = state.selectedTier): number =>
    B.crackWorth({
      tier, hammerLevel: state.hammerLevel, stars: B.masteryStars(state.tierCracks[tier - 1] ?? 0),
      globalMult: globalMult(), best: bestPlace(),
    });
  setWorthSource(worthAt);
  setStarFloor(() => state.vault.starFloor);

  const nextCost = (): number | null => (state.unlockedTier >= MAX_TIER ? null : getTier(state.unlockedTier + 1).unlockCost);

  const feverNeed = (): number => (state.equippedHammer === 'fever' ? B.FEVER_EVERY_CRUSHER : B.FEVER_EVERY);

  const inTutorial = (): boolean => state.tutorial < B.TUTORIAL_DONE;

  function refreshZones(): void {
    Object.assign(
      zones,
      B.zonesFor({
        hammerLevel: state.hammerLevel, hammer: state.equippedHammer, fever: feverActive, missStreak,
        steady: rank('steady'),
      }),
    );
    if (geode) applyPattern(zones, geode, patternAge);
  }

  function sync(): void {
    const phase: GamePhase =
      mode === 'swing' ? 'SWINGING'
          : mode === 'split' ? 'SPLITTING'
            : mode === 'recut' ? 'RECUT'
              : feverActive ? 'FEVER' : 'IDLE';
    if (phase !== view.phase) phaseTime = 0;
    refreshZones();
    view.time = time;
    view.phase = phase;
    view.phaseTime = phaseTime;
    view.geode = geode;
    view.needle = locked ?? B.needleAt(needlePhase);
    view.zones = zones;
    view.rule = rules.sync(geode, zones, (mode === 'ready' || mode === 'swing') && !feverActive && !inTutorial());
    view.lockedNeedle = locked;
    view.lastGrade = lastGrade;
    view.hitAge = hitAge;
    view.streak = streak;
    view.feverActive = feverActive;
    view.feverTimeLeft = feverLeft;
    view.feverDuration = feverActive ? feverLength : B.feverDuration(rank('fever'), state.equippedHammer) + perkOf('feverTime');
    if (mode === 'swing') {
      viewSwing.t = Math.min(1, swing.t);
      viewSwing.grade = swing.grade;
      viewSwing.isAuto = false; // only the player swings
      view.swing = viewSwing;
    } else view.swing = null;
    if (split) {
      viewSplit.t = split.t;
      viewSplit.result = split.result;
      viewSplit.duration = split.duration;
      view.split = viewSplit;
    } else view.split = null;
    view.recut = dial;
    // the find is seen whole before the choice about it is asked
    view.recutOffer = offer && (!split || split.t >= split.duration) ? offer : null;
    view.hammerLevel = state.hammerLevel;
    view.luckLevel = state.luckLevel;
    view.chiselLevel = state.chiselLevel;
    view.chiselInterval = B.chiselInterval(state.chiselLevel, rank('trainer'));
    view.buddyChips = chips;
    view.buddyChipMax = B.buddyChipMax(state.chiselLevel);
    view.buddyBonus = chipBonus();
    // Progress toward the next chip; a fully chipped rock leaves the buddies resting.
    view.chiselProgress =
      state.chiselLevel > 0 && chips < view.buddyChipMax ? Math.min(1, chiselTimer / view.chiselInterval) : 0;
    view.equippedHammer = state.equippedHammer;
    view.artisanLevel = state.artisanLevel;
    view.era = B.eraForLevel(state.artisanLevel);
    view.selectedTier = state.selectedTier;
    view.boostCracks = state.boostCracks;
    view.tutorial = state.tutorial;
    view.frenzy = frenzy ? frenzy.view() : null;
    view.megaSpots = spots.length > 0 && spotsIn <= 0 ? spots : null;
    view.streakStep = stepAt(streak);
    view.streakNext = streakNext(streak);
    view.recutStage = cutBase > 0 ? cutStage : null;
    view.critter = mole.view();
    view.perk = perks?.view(state.equippedHammer) ?? null;
    const { buddies } = state;
    view.lead = buddies.lead;
    view.helpers = buddies.helpers;
    viewWear[0] = buddies.lead ? stepOf(buddies, buddies.lead) : 0;
    for (let i = 0; i < 2; i++) viewWear[i + 1] = buddies.helpers[i] ? stepOf(buddies, buddies.helpers[i]!) : 0;
    view.wear = viewWear;
    view.buddyForm = Math.max(0, OLD_FORMS.findIndex((f) => f.id === buddies.lead));
    view.buddyCount = buddies.lead ? 1 + buddies.helpers.length : 0;
    const nest = nestEgg(buddies);
    if (nest) {
      viewEgg.share = eggShare(nest);
      viewEgg.rarity = eggRarity(nest) ?? 'COMMON';
      viewEgg.line = buddies.eggs.length;
    }
    view.egg = nest ? viewEgg : null;
    view.forge = state.forge;
    const cost = nextCost();
    if (cost !== null) {
      const place = getTier(state.unlockedTier + 1);
      viewNext.name = place.name;
      viewNext.art = `map/${place.tier}`;
      viewNext.share = B.placeWay(state.coins, cost);
    }
    view.nextPlace = cost === null ? null : viewNext;
  }

  /** Bring the view up to date, then deliver queued events in order. */
  function commit(): void {
    if (goalsDue && booted && play >= goalRest && !inTutorial()) settleGoals();
    // whatever moves the first ten on has a word to say, or marks a tip
    if (!inTutorial() && (queue.length > 0 || state.tips.length !== tipsSeen)) {
      stepFirstGoals(state);
      tipsSeen = state.tips.length;
    }
    sync();
    if (dispatching) return;
    dispatching = true;
    try {
      for (let i = 0; i < queue.length; i++) {
        const e = queue[i]!;
        for (const fn of listeners.slice()) {
          try {
            fn(e);
          } catch (err) {
            // One broken listener must never leave the game half-updated.
            console.error(err);
          }
        }
      }
    } finally {
      queue.length = 0;
      dispatching = false;
    }
  }

  function op<T>(fn: () => T): T {
    const out = fn();
    commit();
    return out;
  }

  /**
   * The save as it would be if the crystal in hand were sold and a Gold Fever paid this moment: a tab that never comes
   * back has lost nothing. The running game keeps both, and pays them itself once they are over.
   */
  function settled(): SaveState {
    const rush = frenzy?.view();
    const coins = held + (rush ? Math.floor(rush.total) : 0);
    if (coins <= 0 && !rush?.count) return state;
    const { records } = state;
    const copy: SaveState = {
      ...state,
      coins: Math.min(MAX_AMOUNT, state.coins + coins),
      lifetimeCoins: Math.min(MAX_AMOUNT, state.lifetimeCoins + coins),
      gems: state.gems + (rush?.gems ?? 0),
      records: {
        ...records,
        bestFever: Math.max(records.bestFever, Math.floor(rush?.total ?? 0)),
        bestRecut: Math.max(records.bestRecut, cutsMade > 0 ? held : 0),
      },
      goals: state.goals.map((goal) => {
        const def = goalDef(goal);
        return def.type === 'coins' && goal.progress < def.target ? { ...goal, progress: Math.min(def.target, goal.progress + coins) } : goal;
      }),
    };
    if (rush) addXp(copy, rush.count * B.FEVER_ROCK_XP);
    return copy;
  }

  function save(): void {
    saveTimer = 0;
    // A hidden page was already stamped when it left the screen.
    if (!hidden) state.lastSeen = now();
    try {
      storage.save(settled());
    } catch (err) {
      console.warn('save failed', err);
    }
  }

  /** Credit coins and announce them with gems the caller has already added. */
  function payout(coins: number, gems: number, source: PayoutSource): void {
    const amount = Number.isFinite(coins) && coins > 0 ? Math.floor(coins) : 0;
    state.coins = Math.min(MAX_AMOUNT, state.coins + amount);
    state.lifetimeCoins = Math.min(MAX_AMOUNT, state.lifetimeCoins + amount);
    if (amount > 0 || gems > 0) emit({ type: 'payout', coins: amount, gems, source });
    // Only coins earned by cracking count toward a coin goal, not ones handed out as rewards.
    if (source === 'crack' || source === 'sell' || source === 'recut' || source === 'fever') {
      bumpGoals('coins', amount);
    }
  }

  // ---------------------------------------------------------------- goals

  const goalDef = (goal: PinnedGoal) => goalFor(goal.index, goal.tier, goal.worth, worthAt(), goal.target);

  /** Fix a goal's target as it is today, a coin goal's at today's crack worth. */
  const pinned = (goal: PinnedGoal): PinnedGoal => {
    if (goal.worth === undefined && goalDef(goal).type === 'coins') goal.worth = worthAt(goal.tier);
    goal.target ??= goalDef(goal).target;
    return goal;
  };

  /** A new goal. "Buy an upgrade" is passed over while every upgrade is at its maximum. */
  function newGoal(): PinnedGoal {
    const stuck = (['hammer', 'luck', 'chisel'] as const).every((k) => state[LEVEL_KEY[k]] >= levelCap(k));
    let goal: PinnedGoal;
    do goal = { index: state.nextGoalIndex++, tier: state.selectedTier, progress: 0 };
    while (stuck && goalDef(goal).type === 'upgrade');
    return pinned(goal);
  }

  function fillGoals(): void {
    state.goals.forEach(pinned);
    while (state.goals.length < B.GOAL_SLOTS) state.goals.push(newGoal());
  }

  /** Count n toward every unfinished goal of this type; `best` keeps the highest value instead of adding. */
  function bumpGoals(type: GoalType, n: number, best = false): void {
    if (!(n > 0)) return;
    state.goals.forEach((goal, slot) => {
      const def = goalDef(goal);
      if (def.type !== type || goal.progress >= def.target) return;
      const next = Math.min(def.target, best ? Math.max(goal.progress, n) : goal.progress + n);
      if (next === goal.progress) return;
      goal.progress = next;
      emit({ type: 'goal-progress', slot });
      if (next < def.target) return;
      // the lesson shows how a prize is taken, a big one is collected by hand; the others pay by themselves
      if (inTutorial() || def.big) emit({ type: 'goal-done', slot });
      goalsDue = true;
    });
  }

  function payGoal(slot: number): Reward[] {
    const { rewards } = goalDef(state.goals[slot]!);
    state.goals[slot] = newGoal();
    return grant(rewards, 'goal', (list) => ({ type: 'goal-claimed', slot, rewards: list }));
  }

  /**
   * Pay a finished goal and put the next one up. Runs once the blow or purchase that finished it is over. Several
   * finished together, as after the lesson, follow one another, so that each is seen for itself.
   */
  function settleGoals(): void {
    // a big one is collected by hand: it waits on its row
    const done = state.goals.flatMap((goal, slot) => {
      const def = goalDef(goal);
      return !def.big && goal.progress >= def.target ? [{ slot, def }] : [];
    });
    // what a save brings along finished is paid in one go: there is nothing to watch
    const now = settledOnce ? done.slice(0, 1) : done;
    settledOnce = true;
    goalsDue = done.length > now.length;
    if (now.length === 0) return;
    goalRest = play + GOAL_REST;
    for (const { slot, def } of now) {
      emit({ type: 'goal-done', slot, auto: true, def });
      payGoal(slot);
    }
    save();
  }

  // ---------------------------------------------------------------- chests and their keys

  /** Whether the next chest holds a key. Decided before it fills, so a reload cannot change it and the screen can show it. */
  function drawChestKey(salt = 0): boolean {
    const yes = state.chestDry >= B.CHEST_KEY_SURE - 1 ||
      rockDice(geode.seed ^ Math.imul(state.totalCracks * 8 + salt + 1, 0x9e3779b1)) < B.CHEST_KEY_CHANCE;
    state.chestDry = yes ? 0 : state.chestDry + 1;
    return yes;
  }

  /** The chest on the bench is full: it joins the waiting ones, and the next begins. */
  function finishChest(): void {
    state.chestCharge = 0;
    addChest(state.chestKey);
    state.chestKey = drawChestKey();
    emit({ type: 'chest-ready', ready: state.chestsReady });
  }

  function addChest(key: boolean): void {
    if (state.chestsReady >= MAX_CHESTS) return;
    state.chestsReady++;
    if (key) state.chestKeys++;
  }

  // ---------------------------------------------------------------- upgrades, XP and rewards

  /** Add upgrade levels and announce them. Returns the milestone gems added. */
  function raise(kind: UpgradeKind, levels: number): number {
    const key = LEVEL_KEY[kind];
    const from = state[key];
    const to = from + levels;
    if (kind === 'chisel' && from === 0) {
      chiselTimer = 0;
      if (!state.buddies.lead) hirePip();
    }
    state[key] = to;
    emit({ type: 'upgrade', kind, level: to });
    if (kind === 'hammer' && B.hammerLookForLevel(to) !== B.hammerLookForLevel(from)) {
      emit({ type: 'hammer-evolve', visual: B.hammerLookForLevel(to) });
    }
    let gems = 0;
    for (let level = from + 1; level <= to; level++) {
      if (!B.isMilestone(level)) continue;
      gems += B.MILESTONE_GEMS;
      emit({ type: 'milestone', kind, level, gems: B.MILESTONE_GEMS });
    }
    state.gems += gems;
    return gems;
  }

  /** Adds experience to a save, level by level. Returns the Mastery Stars it brought. */
  function addXp(s: SaveState, xp: number, reached?: (level: number) => void): number {
    s.artisanXp += xp;
    while (s.artisanLevel < B.ARTISAN_MAX && s.artisanXp >= B.xpForLevel(s.artisanLevel)) {
      s.artisanXp -= B.xpForLevel(s.artisanLevel);
      s.artisanLevel++;
      reached?.(s.artisanLevel);
    }
    if (s.artisanLevel < B.ARTISAN_MAX) return 0;
    const need = B.xpForLevel(B.ARTISAN_MAX);
    const stars = Math.floor(s.artisanXp / need);
    if (stars <= 0) return 0;
    s.artisanXp -= stars * need;
    s.masteryStars = Math.min(MAX_AMOUNT, s.masteryStars + stars);
    return stars;
  }

  function gainXp(xp: number): void {
    const stars = addXp(state, xp, (level) => {
      emit({ type: 'level-up', level });
      const era = B.eraForLevel(level);
      if (era !== B.eraForLevel(level - 1)) emit({ type: 'era-up', era });
    });
    if (stars <= 0) return;
    emit({ type: 'mastery-star', stars: state.masteryStars });
    payStars();
  }

  /**
   * Hand out a reward list. Anything that cannot be given turns into gems, so the returned list is
   * what was really paid. `announce` is delivered ahead of the events the rewards cause.
   * The caller has already marked the source as used, and saves afterwards.
   */
  function grant(
    rewards: Reward[], source: PayoutSource, announce: (paid: Reward[]) => GameEvent, keysFrom: KeySource = KEYS_FROM[source] ?? 'pass',
  ): Reward[] {
    const at = queue.length;
    const paid: Reward[] = [];
    let coins = 0;
    let gems = 0; // credited below
    let shown = 0; // already credited by raise()
    const spare = (n: number): void => {
      gems += n;
      paid.push({ kind: 'gems', amount: n });
    };
    for (const reward of rewards) {
      const { kind, amount } = reward;
      switch (kind) {
        case 'coins':
          coins += amount;
          paid.push({ ...reward });
          break;
        case 'gems':
          spare(amount);
          if (reward.follows) paid[paid.length - 1]!.follows = reward.follows;
          break;
        case 'power':
        case 'fortune':
        case 'buddy': {
          // The first buddy comes in an egg, and the first level of the upgrade with him.
          if (kind === 'buddy' && source === 'level' && state.chiselLevel === 0 && !state.buddies.lead) {
            if (firstEgg()) paid.push({ ...reward });
            else spare(amount * SPARE_LEVEL_GEMS);
            break;
          }
          const upgrade = REWARD_UPGRADE[kind];
          const levels = Math.max(0, Math.min(amount, levelCap(upgrade) - state[LEVEL_KEY[upgrade]]));
          if (levels > 0) {
            shown += raise(upgrade, levels);
            paid.push({ kind, amount: levels });
          }
          if (levels >= amount) break;
          // Levels held back only by rank are paid as the coins they would have cost.
          if (upgrade === 'hammer' && levelCap(upgrade) < MAX_LEVEL) {
            let worth = 0;
            for (let i = 0; i < amount - levels; i++) worth += price(upgrade, i);
            coins += worth;
            paid.push({ kind: 'coins', amount: worth });
          } else spare((amount - levels) * SPARE_LEVEL_GEMS);
          break;
        }
        case 'boost':
          state.boostCracks = Math.min(MAX_BOOST, state.boostCracks + amount);
          emit({ type: 'boost-start', cracks: state.boostCracks, ...(source === 'chest' || source === 'daily' ? { onPage: true as const } : {}) });
          paid.push({ ...reward });
          break;
        case 'chest': {
          const chests = Math.max(0, Math.min(amount, MAX_CHESTS - state.chestsReady));
          if (chests > 0) {
            for (let i = 0; i < chests; i++) addChest(plainChests-- > 0 ? false : drawChestKey(i + 1));
            emit({ type: 'chest-ready', ready: state.chestsReady });
            paid.push({ kind, amount: chests });
          }
          if (chests < amount) spare((amount - chests) * SPARE_CHEST_GEMS);
          break;
        }
        case 'fever':
          // A full meter ignites on the next ready rock; a second charge cannot be stored.
          if (state.feverCharge >= feverNeed()) spare(SPARE_FEVER_GEMS);
          else {
            state.feverCharge = feverNeed();
            paid.push({ ...reward });
          }
          break;
        case 'hammer': {
          const id = reward.hammer;
          if (!id) break;
          if (state.ownedHammers.includes(id)) {
            if (source !== 'level') spare(getHammer(id).gemCost);
            else {
              const { step, gems: extra } = roadHammer(true, forgeStep(state, id));
              if (step !== forgeStep(state, id)) forged(id, step);
              spare(extra);
            }
          }
          else {
            state.ownedHammers.push(id);
            emit({ type: 'buy-hammer', id });
            if (state.equippedHammer === 'standard') equip(id);
            paid.push({ ...reward });
          }
          break;
        }
        case 'keys': {
          const n = payKeys(keysFrom, amount);
          paid.push({ kind, amount: n });
          break;
        }
        case 'skin': {
          const skin = skinById(reward.skin ?? '');
          if (!skin) break;
          // a skin already owned pays what a second copy would in the vault
          if (vault.grant(skin.id)) paid.push({ ...reward });
          else spare(Math.max(5, Math.round(DUPLICATE_DUST[skin.rarity] / 5)));
          break;
        }
        case 'egg': case 'forge': // whoever pays them hands them over: see openStop
        case 'workshop':
          // Reaching the level already moved the player in; this only celebrates it.
          paid.push({ ...reward });
          break;
      }
    }
    plainChests = 0;
    queue.splice(at, 0, announce(paid));
    state.gems += gems;
    payout(coins, gems + shown, source);
    return paid;
  }

  /** Another copy of this save, now joined with it, has collected this prize: its key is in the vault already. */
  const claimedElsewhere = (mark: ClaimMark): boolean => state.roadExtra.elsewhere?.includes(mark) ?? false;

  let plainChests = 0; // of those about to be granted, without a key: it came over already
  /** What is left of a prize whose keys may have come over from another copy. Asked right before it is granted. */
  function withoutKeys(rewards: readonly Reward[], mark: ClaimMark): readonly Reward[] {
    if (!claimedElsewhere(mark)) return rewards;
    const rest = rewards.filter((x) => x.kind !== 'keys');
    for (const x of rest) if (x.kind === 'chest') plainChests += x.amount;
    return rest.length > 0 ? rest : [{ kind: 'gems', amount: SPARE_CHEST_GEMS }];
  }

  /** What a level of the road pays: a forge step that came over with another copy is its gems only. */
  const roadPrizes = (level: number): Reward[] =>
    withoutKeys(levelRewards(level, worthAt()), `road-${level}`).map((x) =>
      (x.hammer && claimedElsewhere(`step-${level}`) && state.ownedHammers.includes(x.hammer)
        ? { kind: 'gems', amount: roadHammer(true, forgeStep(state, x.hammer)).gems } : x));

  // ---------------------------------------------------------------- daily gift

  /** The player's local calendar day, or '' if the clock is unreadable. */
  function today(): string {
    const d = new Date(now());
    if (Number.isNaN(d.getTime())) return '';
    const two = (n: number): string => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  }

  function daily(): DailyInfo {
    const day = today();
    const last = state.dailyLast;
    const claimable =
      !inTutorial() && day !== '' &&
      (last === '' || day > last || Date.parse(last) - Date.parse(day) > CLOCK_SLACK_MS);
    const count = claimable ? state.dailyCount : Math.max(0, state.dailyCount - 1);
    return { claimable, day: (count % 7) + 1 };
  }

  function announceDaily(): void {
    if (!booted) return;
    pass.sync();
    const info = daily();
    if (!info.claimable || dailyAnnounced === today()) return;
    dailyAnnounced = today();
    emit({ type: 'daily-ready', day: info.day });
  }

  function deny(): false {
    emit({ type: 'denied' });
    return false;
  }

  // ---------------------------------------------------------------- the Treasure Vault

  const vault = createVault({
    data: () => state.vault,
    unlocked: () => !inTutorial(),
    unlockedTier: () => state.unlockedTier,
    today,
    rng,
  });

  function payKeys(source: KeySource, keys?: number): number {
    const amount = vault.earn(source, keys);
    announceKeys(source, amount);
    return amount;
  }

  function announceKeys(source: KeySource, amount: number): void {
    if (amount > 0) emit({ type: 'vault-keys', amount, source, keys: state.vault.keys });
  }

  /** Every place whose row of Radiants is full pays once: the last one found now, or a row filled before version 8. */
  function payRadiantRows(): void {
    radiantInfo(state).rows.forEach((row, i) => {
      if (row.full) announceKeys('radiant', vault.radiantRow(i + 1));
    });
  }

  /**
   * The welcome keys, once the tutorial is behind the player (old saves included). Written with the
   * next save; until then a reload simply hands them over again. The HUD finds them in the view.
   */
  function welcomeKeys(): void {
    vault.welcome();
  }

  /** Every change is saved before anyone hears of it, so no animation can be undone by a reload. */
  const vaultControls: VaultController = {
    view: () => vault.view(),
    open: (count) => op(() => {
      const results = vault.open(count);
      if (!results) return refuse();
      fillCapsule(state.wardrobe, results.length, rng);
      save();
      emit({ type: 'vault-opened', results });
      return results;
    }),
    wear: (id) => op(() => {
      if (!vault.wear(id)) return deny();
      save();
      emit({ type: 'vault-wear', id });
      return true;
    }),
    craft: (id) => op(() => {
      if (!vault.craft(id)) return deny();
      save();
      emit({ type: 'vault-craft', id });
      return true;
    }),
    acknowledge: () => {
      if (vault.acknowledge()) save();
    },
    favourite: (id) => {
      const on = vault.favourite(id);
      save();
      return on;
    },
    pin: (id) => {
      if (vault.pin(id)) save();
    },
    markSeen: (id) => {
      if (vault.markSeen(id)) save();
    },
  };

  // ---------------------------------------------------------------- the buddies' looks

  const friend = (id: BuddyId): boolean => state.buddies.owned[id] !== undefined;
  const wardrobe: WardrobeController = {
    get owned() {
      return state.wardrobe.owned;
    },
    get worn() {
      return state.wardrobe.worn;
    },
    get fresh() {
      return state.wardrobe.fresh;
    },
    capsule: () => capsuleView(state.wardrobe),
    offer: () => capsuleOffer(state.wardrobe, friend),
    // kept and saved before any show, like every prize of the vault
    take: (id) => op(() => {
      if (!wardrobe.offer().some((s) => s.id === id)) return deny();
      state.wardrobe.taken++;
      takeSkin(state.wardrobe, id);
      save();
      return true;
    }),
    takeGems: () => op(() => {
      const c = capsuleView(state.wardrobe);
      if (!c.ready || !c.gems) return 0;
      state.wardrobe.taken++;
      state.gems += CAPSULE_GEMS;
      payout(0, CAPSULE_GEMS, 'chest');
      save();
      return CAPSULE_GEMS;
    }),
    wear: (buddy, id) => op(() => {
      const w = state.wardrobe;
      if (!friend(buddy) || (id !== null && (buddySkin(id)?.buddy !== buddy || !w.owned.includes(id)))) return deny();
      if (id === null) delete w.worn[buddy];
      else w.worn[buddy] = id;
      wearLooks(w.worn);
      save();
      return true;
    }),
    deed: (feat) => skinFeat(feat, deeds()),
    look: (id) => {
      const at = state.wardrobe.fresh.indexOf(id);
      if (at < 0) return;
      state.wardrobe.fresh.splice(at, 1);
      save();
    },
  };

  function deeds(): Deeds {
    return {
      medals: state.titan.medals,
      places: Math.max(state.unlockedTier, ...state.tierCracks.map((n, i) => (n > 0 ? i + 1 : 0))),
      crystals: Object.values(state.discovered).filter((n) => n > 0).length,
    };
  }
  /** A deed that wins a Primordial look hands it over at once. */
  function winLooks(): void {
    for (const { id, buddy } of winSkins(state.wardrobe, deeds())) emit({ type: 'look-won', id, buddy });
  }

  // ---------------------------------------------------------------- the Titans

  const titans = createTitans({
    data: () => state.titan,
    cracks: (tier) => state.tierCracks[tier - 1] ?? 0,
    unlockedTier: () => state.unlockedTier,
    today,
    chest: (rewards) => op(() => {
      grant(rewards, 'titan', (paid) => ({ type: 'titan-stars', rewards: paid }));
      save();
    }),
    finish: (tier, { rank, won, medal, score }, newMedal, rewards) => op(() => {
      // whoever has beaten every one of them is given their fist
      const all = won && !state.vault.owned[TITAN_FIST] && TITANS.every((t) => (state.titan.medals[t.tier - 1] ?? 0) > 0);
      grant(all ? [...rewards, { kind: 'skin', amount: 1, skin: TITAN_FIST }] : rewards, 'titan', (paid) =>
        ({ type: 'titan-result', tier, rank, won, medal, newMedal, score, rewards: paid }));
      if (newMedal && medal === 3) lay({ kind: 'place', from: `titan-${tier}` });
      if (newMedal) layFeats();
      payPlace(tier);
      save();
    }),
  });

  // ---------------------------------------------------------------- the expedition pass

  const pass = createPass({
    data: () => state.pass,
    open: () => !inTutorial() && state.artisanLevel >= PASS_OPEN_LEVEL,
    today,
    has: (system) => (system === 'mole' ? state.unlockedTier >= MOLE_FROM_PLACE
      : system === 'dig' ? state.totalCracks >= DIG_UNLOCK_CRACKS && onBoard(state, 'dig')
      : state.unlockedTier >= 2 && titans.view().titans.some((t) => t.state === 'awake')),
    emit,
    pay: (level, rewards) => grant(rewards, 'pass', (paid) => ({ type: 'pass-claimed', level, rewards: paid })),
    save,
    prizes: (season, level) => withoutKeys(passRewards(level), `pass-${season}-${level}`),
  });
  listeners.push((e) => pass.hear(e));

  const passControls: PassController = {
    view: () => pass.view(),
    waiting: () => pass.waiting(),
    collect: (id) => op(() => {
      const stamps = pass.collect(id);
      if (stamps) save();
      return stamps;
    }),
    claim: (level) => op(() => {
      const paid = pass.claim(level);
      if (!paid) return refuse();
      save();
      return paid;
    }),
    claimAll: () => op(() => {
      const paid = pass.claimAll();
      if (!paid) return refuse();
      save();
      return paid;
    }),
    seenPaid: () => pass.seenPaid(),
  };

  // ---------------------------------------------------------------- the Deep Dig

  const dig: DigModel = createDig({
    data: () => state.dig,
    totalCracks: () => state.totalCracks,
    crackWorth: () => worthAt(),
    equippedHammer: () => state.equippedHammer,
    rng,
    pay: (coins, gems) => {
      state.gems += gems;
      payout(coins, gems, 'dig');
    },
    grantXp: (xp) => gainXp(xp),
    grantHammer: (id) => {
      if (state.ownedHammers.includes(id)) return;
      state.ownedHammers.push(id);
      emit({ type: 'buy-hammer', id });
      if (state.equippedHammer === 'standard') equip(id);
    },
    save,
  });

  // A Deep Dig boss pays vault keys, and a deep floor lays the egg of a feat.
  dig.on((e) => {
    layFeats();
    if (e.type !== 'boss-down') return;
    const keys = vault.boss(e.floor);
    if (state.dig.run) state.dig.run.bossKeys = keys;
    announceKeys('boss', keys);
    pass.boss();
    save();
  });

  /** The dig as the screen sees it: every action also delivers the game events it caused. */
  const digControls: DigController = {
    view: () => dig.view(),
    start: (floor) => op(() => {
      if (!dig.start(floor)) return false;
      const { run, runs } = state.dig;
      if (run) run.swings += wholePerk(perkOf('digSwing'), runs);
      return true;
    }),
    mine: (cell) => op(() => dig.mine(cell)),
    pickRelic: (id) => op(() => dig.pickRelic(id)),
    descend: () => op(() => dig.descend()),
    bank: () => op(() => dig.bank()),
    close: () => op(() => dig.close()),
    buyGear: (id) => op(() => dig.buyGear(id)),
    seenReturn: () => dig.seenReturn(),
    on: (fn) => dig.on(fn),
  };

  // ---------------------------------------------------------------- fever

  /** What a Perfect usually pays right now: the streak in hand, the skills, and the usual luck with shells. */
  function perfectWorth(): number {
    const odds = oddsNow();
    let luck = 0;
    for (const r of ['COMMON', 'RARE', 'EPIC', 'MYTHIC'] as const) luck += odds[r] * B.RARITY_MULT[r];
    return worthAt() * B.GRADE_MULT.PERFECT * luck * B.streakMult(streak, rank('combo')) * B.heavyMult(rank('heavy'), 'PERFECT');
  }

  function startFever(): void {
    feverActive = true;
    feverLength = B.feverDuration(rank('fever'), state.equippedHammer) + perkOf('feverTime');
    feverLeft = feverLength;
    state.feverCharge = 0;
    emit({ type: 'fever-start', duration: feverLength });
    frenzy = createFrenzy({
      rng, duration: feverLength, worth: perfectWorth(), best: state.records.bestFever, tier: state.selectedTier,
    });
    bumpGoals('fever', 1);
  }

  function endFever(): void {
    if (!feverActive) return;
    feverActive = false;
    feverLeft = 0;
    const waited = frenzy !== null;
    payFrenzy();
    emit({ type: 'fever-end' });
    if (!waited || mode !== 'ready') return;
    // The rock that stepped aside drops back in untouched, and the hand has to come to rest first:
    // the last frantic taps are not blows at it.
    settleUntil = play + 2;
    geode.spawnedAt = time;
    readyNeedle();
    emit({ type: 'spawn', geode });
  }

  /** The frenzy is over, or cut short: its whole total is paid at once. */
  function payFrenzy(): void {
    if (!frenzy) return;
    const { total, count, gems } = frenzy.view();
    frenzy = null;
    const coins = Math.floor(total);
    const isBest = coins > state.records.bestFever;
    if (isBest) state.records.bestFever = coins;
    emit({ type: 'frenzy-end', total: coins, count, best: state.records.bestFever, isBest });
    state.gems += gems;
    // the needle would have earned this in the same time
    gainXp(count * B.FEVER_ROCK_XP);
    dig.fever(coins / worthAt());
    payout(coins, gems, 'fever');
    save();
  }

  function frenzyHit(hit: FrenzyHit | null): void {
    if (hit) emit({ type: 'frenzy-hit', ...hit });
  }

  // ---------------------------------------------------------------- geodes

  const crystalFor = (tier: number, rarity: Rarity, rand: number): string =>
    getTier(tier).crystalIds[B.rollSlot(rarity, rand)]!;

  const oddsNow = (): Record<Rarity, number> => B.rarityOdds(state.luckLevel, state.equippedHammer, state.fortuneStar);
  const rollRarity = (): Rarity => B.rollRarity(rng(), oddsNow());

  /** The second crystal of a twin rock: of this rarity, and never the same crystal as the first. */
  function twinFor(tier: number, rarity: Rarity, firstId: string, rand: number): string {
    const id = crystalFor(tier, rarity, rand);
    if (id !== firstId) return id;
    // Common and Rare have a second crystal in their pair; a doubled Epic or Mythic comes with a Rare.
    const other = rarity === 'COMMON' || rarity === 'RARE' ? rarity : 'RARE';
    const next = crystalFor(tier, other, rand);
    return next !== firstId ? next : crystalFor(tier, other, rand < 0.5 ? 0.75 : 0.25);
  }

  /** The two crystals of a twin rock, the rarer one first: it is the one the shell shows. */
  function twinPair(tier: number, a: Rarity, b: Rarity, aId: string): { rarity: Rarity; crystalId: string; twinCrystalId: string } {
    if (RARITY_RANK[b] <= RARITY_RANK[a]) return { rarity: a, crystalId: aId, twinCrystalId: twinFor(tier, b, aId, rng()) };
    const bId = crystalFor(tier, b, rng());
    return { rarity: b, crystalId: bId, twinCrystalId: aId };
  }

  const hitsFor = (mega: boolean, trait: RockTrait | null): number =>
    mega ? B.MEGA_HITS : trait === 'armored' ? B.ARMORED_HITS : 1;

  const patternFor = (tier: number, rock: Pick<ActiveGeode, 'seed' | 'isMega' | 'isGolden' | 'trait'>): PatternRoll =>
    inTutorial() || state.totalCracks < PATTERN_AFTER_CRACKS ? PLAIN_ROLL : rollPattern(tier, rock);

  /** A patterned rock shows its green first: the needle waits at the end of the meter farthest from it. */
  function readyNeedle(): void {
    rules.spawn(geode, booted && !feverActive && !inTutorial());
    geode.shine = shines();
    patternAge = 0;
    if (!holdsNeedle()) return;
    refreshZones();
    needlePhase = zones.center < 0.5 ? 0.5 : 0;
  }

  const holdsNeedle = (): boolean =>
    geode.pattern !== 'plain' && geode.pattern !== 'shrink' && geode.hitsDone === 0 && !feverActive &&
    time - geode.spawnedAt < PATTERN_SHOW;

  function makeGeode(tier: number, mega: boolean): ActiveGeode {
    let rarity = rollRarity();
    // the ladder's promise is kept in the open: this shell never plays it down
    const sure = promised !== null && !inTutorial() && !(promised === 'golden' && mega) ? promised : null;
    if (sure) promised = null;
    if (sure === 'rare' && rarity === 'COMMON') rarity = 'RARE';
    // The coloured shell arrives with the step that explains it, and plain rock before it makes it stand out.
    if (inTutorial() && !lessonRareDone) rarity = state.tutorial === TUTORIAL_RARITY_STEP ? 'RARE' : 'COMMON';
    const def = getTier(tier);
    let crystalId = crystalFor(def.tier, rarity, rng());
    // The first gem-studded rock is handed to every player, at the first place too.
    const introduced = state.tips.includes(B.STUDDED_INTRO_DONE);
    const intro = !introduced && !mega && !inTutorial() && state.totalCracks >= B.STUDDED_INTRO_CRACKS;
    const isGolden =
      sure === 'golden' || (!intro && !mega && !inTutorial() && state.rockCount >= B.GOLDEN_AFTER_ROCKS &&
      rng() < B.goldenChance(rank('keen'), state.equippedHammer) * (1 + perkOf('golden')));
    const seed = Math.floor(rng() * 0x1_0000_0000) >>> 0;
    // A special rock: never a Mega or golden one, and none during the lesson.
    let trait: RockTrait | null = null;
    let twinCrystalId: string | null = null;
    const traits = def.tier > 1 || introduced ? B.traitsAt(def.tier) : [];
    if (intro && !isGolden) trait = 'studded';
    else if (!mega && !isGolden && !inTutorial() && traits.length && rng() < B.TRAIT_CHANCE) {
      trait = traits[Math.min(traits.length - 1, Math.floor(rng() * traits.length))]!;
      if (trait === 'twin') ({ rarity, crystalId, twinCrystalId } = twinPair(def.tier, rarity, rollRarity(), crystalId));
    }
    // some shells hide a rarer heart: they show the lower rarity until they break
    const plain = !mega && !isGolden && !trait && !inTutorial();
    const shown = plain && !sure ? disguise(rng, rarity) : null;
    const { pattern, bonus } = patternFor(def.tier, { seed, isMega: mega, isGolden, trait });
    return {
      id: nextGeodeId++,
      tier: def.tier,
      stars: B.masteryStars(state.tierCracks[def.tier - 1] ?? 0),
      seed,
      crystalId,
      rarity: shown ?? rarity,
      hidden: shown ? rarity : null,
      isTeaser: (shown ?? rarity) !== 'COMMON',
      look: rollLook(seed, def.tier),
      pattern,
      patternBonus: bonus,
      isGolden,
      isMega: mega,
      hitsNeeded: hitsFor(mega, trait),
      hitsDone: 0,
      spawnedAt: time,
      trait,
      twinCrystalId,
    };
  }

  function clearStrikeState(): void {
    split = null;
    offer = null;
    dial = null;
    cutBase = cutsMade = banking = 0;
    locked = null;
    recover = 0;
    hitAge = null;
    hitGrades = [];
    crackGems = 0;
    unpaidGems = 0;
    chips = 0;
    spots = [];
    spotBonus = 0;
  }

  /** Put a brand new rock on the bench. */
  function spawnNext(): void {
    if (held > 0) sellHeldCoins();
    clearStrikeState();
    mode = 'ready';
    state.rockCount++;
    const mega = !inTutorial() && state.rockCount % B.MEGA_EVERY === 0;
    geode = makeGeode(state.selectedTier, mega);
    readyNeedle();
    emit({ type: 'spawn', geode });
    // the new rock waits behind the frenzy, and is still there after it
    if (booted && !feverActive && state.feverCharge >= feverNeed()) startFever();
  }

  const untouched = (): boolean => mode === 'ready' && geode.hitsDone === 0;

  /** Whether a Perfect would open the waiting rock as a Radiant: its shell glints. */
  const shines = (): boolean =>
    rigRadiant || (!inTutorial() && radiantNow(getCrystal(geode.crystalId), geode.hidden ?? geode.rarity, 'JACKPOT'));

  /** A rock between two blows, or under a falling hammer, comes along as it is: only what belongs to a place changes. */
  function moveTouchedRock(): void {
    const { tier } = getTier(state.selectedTier);
    const crystalId = crystalFor(tier, geode.hidden ?? geode.rarity, rng());
    geode = {
      ...geode,
      tier,
      look: rollLook(geode.seed, tier),
      stars: B.masteryStars(state.tierCracks[tier - 1] ?? 0),
      crystalId,
      twinCrystalId: geode.twinCrystalId ? twinFor(tier, getCrystal(geode.twinCrystalId).rarity, crystalId, rng()) : null,
    };
    geode.shine = shines();
  }

  /**
   * Swap the untouched rock for one of the current tier. What shows on the shell (rarity, gold,
   * Mega) is kept, so switching places back and forth cannot fish for a better geode.
   */
  function moveToSelectedTier(): void {
    if (!untouched()) {
      if (mode === 'ready' || mode === 'swing') moveTouchedRock();
      return;
    }
    const tier = getTier(state.selectedTier).tier;
    // A special rock stays special unless its trait is unknown at that place.
    const trait = geode.trait && tier >= B.TRAIT_PLACE[geode.trait] ? geode.trait : null;
    const crystalId = crystalFor(tier, geode.hidden ?? geode.rarity, rng());
    const { pattern, bonus } = patternFor(tier, { ...geode, trait });
    geode = {
      ...geode,
      pattern,
      patternBonus: bonus,
      look: rollLook(geode.seed, tier),
      id: nextGeodeId++,
      tier,
      stars: B.masteryStars(state.tierCracks[tier - 1] ?? 0),
      crystalId,
      trait,
      twinCrystalId:
        trait === 'twin' && geode.twinCrystalId
          ? twinFor(tier, getCrystal(geode.twinCrystalId).rarity, crystalId, rng())
          : null,
      hitsNeeded: hitsFor(geode.isMega, trait),
      spawnedAt: time,
    };
    readyNeedle();
    emit({ type: 'spawn', geode });
  }

  // ---------------------------------------------------------------- held coins

  function keepBest(coins: number): void {
    if (coins > state.records.bestRecut) state.records.bestRecut = coins;
  }

  function sellHeldCoins(): void {
    const value = held;
    held = 0;
    offer = null;
    if (cutsMade > 0) keepBest(value);
    payout(value, 0, cutsMade > 0 ? 'recut' : 'sell');
  }

  /** Sell anything on offer or on the dial, leaving a valid phase behind. */
  function releaseHeld(): void {
    if (mode === 'recut') {
      if (held > 0) sellHeldCoins();
      spawnNext();
    } else if (held > 0) sellHeldCoins();
  }

  /** Someone looks at the page again. A choice and a Gold Fever have waited, unless it took too long. */
  function comeBack(): void {
    if (hidden && now() - hiddenAt >= AWAY_MS) {
      endFever();
      releaseHeld();
    }
    hidden = false;
    announceDaily();
    save();
  }

  // ---------------------------------------------------------------- strikes

  function startSwing(): void {
    refreshZones();
    const needle = B.needleAt(needlePhase);
    swing.t = 0;
    swing.fever = feverActive;
    swing.grade = rules.strike(needle, B.gradeForNeedle(needle, zones));
    if (swing.grade === 'GOOD' && !inTutorial() && trickDue('luckyPerfect')) swing.grade = 'PERFECT';
    locked = needle;
    recover = 0;
    mode = 'swing';
    emit({ type: 'swing', grade: swing.grade, duration: B.SWING_TIME, isAuto: false, needle });
  }

  const chipBonus = (): number => B.buddyBonus(state.chiselLevel, chips) + (chips > 0 ? perkOf('chipPay') : 0);

  /** A buddy strike: one more chip and a bigger payout, never a hit that opens the rock. */
  function chip(given = false): void {
    chips++;
    if (!given) chiselTimer = 0;
    emit({
      type: 'buddy-chip', chips, max: B.buddyChipMax(state.chiselLevel), bonus: chipBonus(),
    });
  }

  function scoreStreak(grade: HitGrade): void {
    if (grade === 'PERFECT' || grade === 'JACKPOT') {
      streak++;
      missStreak = 0;
      if (streak > state.records.bestStreak) {
        state.records.bestStreak = streak;
        streakIsBest = true;
      }
      const step = stepAt(streak);
      if (step > stepPaid) {
        stepPaid = step;
        promised = stepPromise(step) ?? promised;
        grant(stepRewards(step), 'goal', (rewards) => ({ type: 'streak-step', step, streak, rewards }), 'streak');
      }
      return;
    }
    missStreak = grade === 'MISS' ? missStreak + 1 : 0;
    if (streak === 0) return;
    if (state.equippedHammer === 'guard' && (play >= guardReadyAt || perks?.takeShield())) {
      if (play >= guardReadyAt) guardReadyAt = play + B.GUARD_COOLDOWN;
      emit({ type: 'streak-saved' });
    } else {
      const left = grade === 'GOOD' ? afterGood(streak) : 0;
      if (left > 0) {
        if (left < streak) emit({ type: 'streak-drop', from: streak, to: left });
        streak = left;
        return;
      }
      if (streak > STREAK_KEPT && trickDue('streakKeep')) {
        emit({ type: 'streak-drop', from: streak, to: STREAK_KEPT });
        streak = STREAK_KEPT;
        return;
      }
      emit({ type: 'streak-lost', from: streak, best: state.records.bestStreak, isBest: streakIsBest });
      streak = stepPaid = 0;
      streakIsBest = false;
    }
  }

  function impact(): void {
    const { grade, fever } = swing;
    geode.hitsDone++;
    if (geode.hitsDone < geode.hitsNeeded) patternAge = 0;
    hitAge = 0;
    lastGrade = grade;
    hitGrades.push(grade);
    scoreStreak(grade);
    countFirstHit(state, grade === 'PERFECT' || grade === 'JACKPOT', streak);
    if (grade === 'PERFECT' || grade === 'JACKPOT') bumpGoals('perfect', 1);
    bumpGoals('streak', streak, true);
    if (grade === 'JACKPOT') {
      bumpGoals('jackpot', 1);
      const gems = B.JACKPOT_GEMS + (state.equippedHammer === 'prism' ? B.PRISM_BONUS_GEMS : 0);
      state.gems += gems;
      crackGems += gems;
      unpaidGems += gems;
    }
    emit({
      type: 'impact', grade, hit: geode.hitsDone, hitsNeeded: geode.hitsNeeded,
      streak, isAuto: false, isMega: geode.isMega, streakPays: B.streakMult(streak, rank('combo')),
    });
    if (geode.hitsDone >= geode.hitsNeeded && !fever && !inTutorial() && state.chiselLevel > 0 && fives.blow(grade, state.totalCracks)) {
      emit({ type: 'five-up' });
    }
    const fires = chargePerk(grade);
    if (geode.hitsDone >= geode.hitsNeeded) {
      finalImpact(grade, fever);
      if (fires) firePerk(split!.result.coins);
    } else {
      mode = 'ready';
      recover = B.HIT_RECOVER_TIME;
      if (geode.isMega) {
        spots = megaSpotsFor(geode, geode.hitsDone);
        spotsIn = MEGA_SPOT_DELAY;
      }
      // a Mega's gems are announced with its coins: between its blows the eye belongs to the weak spots
      if (!geode.isMega) {
        payout(0, unpaidGems, 'crack');
        unpaidGems = 0;
      }
    }
  }

  /** A Perfect lights a pip of the hammer's perk. True when the perk was full and this blow sets it off. */
  function chargePerk(grade: HitGrade): boolean {
    if (!perks || (grade !== 'PERFECT' && grade !== 'JACKPOT')) return false;
    const step = perks.hit(state.equippedHammer, geode.hitsDone >= geode.hitsNeeded);
    const now = perks.view(state.equippedHammer);
    if (now && (step === 'pip' || step === 'full')) {
      emit({ type: 'perk-charge', id: now.id, pips: now.pips, max: now.max, full: step === 'full' });
    }
    return step === 'fire';
  }

  /** The perk pays a little on top of the crack that set it off. */
  function firePerk(coins: number): void {
    const id = perks?.view(state.equippedHammer)?.id;
    if (!perks || !id) return;
    const perk = PERKS[id];
    const extra = perkCoins(id, coins);
    let gems = perk.gems ?? 0;
    if (perk.shield) perks.addShield();
    if (perk.fever) {
      // no room left on the meter: a gem instead
      if (feverActive || state.feverCharge >= feverNeed()) gems++;
      else state.feverCharge += perk.fever;
    }
    if (perk.chest) {
      state.chestCharge += perk.chest;
      if (state.chestCharge >= chestNeed()) finishChest();
    }
    state.gems += gems;
    emit({ type: 'perk-fire', id, coins: extra, gems });
    payout(extra, gems, 'perk');
  }

  /** Count one crystal into the collection. True when it is the first of its kind. */
  function collect(id: string, gain: (gems: number) => void): boolean {
    const crystal = getCrystal(id);
    const seen = state.discovered[id] ?? 0;
    state.discovered[id] = seen + 1;
    if (seen <= 0) {
      gain(B.DISCOVERY_GEMS[crystal.rarity]);
      emit({ type: 'new-crystal', crystalId: id });
      if (crystal.rarity === 'EPIC' || crystal.rarity === 'MYTHIC') payKeys('crystal');
      if (shelfFull(crystal.tier)) {
        emit({ type: 'shelf-complete', tier: crystal.tier });
        if (!claimedElsewhere(`shelf-${crystal.tier}`)) payKeys('shelf');
        lay({ kind: 'place', from: `shelf-${crystal.tier}` });
      }
      return true;
    }
    const stars = B.crystalStarsFor(seen + 1);
    if (stars > B.crystalStarsFor(seen)) emit({ type: 'crystal-star', crystalId: id, stars });
    return false;
  }

  /** How the last rock opened: the next one opens another way. */
  let lastBreak: BreakStyle | null = null;

  /** Whether the waiting rock comes out Radiant when it is opened with this grade. */
  function radiantNow(crystal: CrystalDef, rarity: Rarity, grade: HitGrade): boolean {
    return rollRadiant(state, () => rockDice(geode.seed) / (1 + perkOf('radiant')), crystal, rarity, grade);
  }

  function finalImpact(grade: HitGrade, fever: boolean): void {
    const tier = geode.tier;
    const trait = geode.trait;
    const crystal = getCrystal(geode.crystalId);
    const twin = trait === 'twin' && geode.twinCrystalId ? getCrystal(geode.twinCrystalId) : null;
    const crystals = twin ? [crystal, twin] : [crystal];
    // Averaging the per-hit values is the same as averaging their grade multipliers.
    let sum = 0;
    const boost = state.boostCracks > 0;
    const mult = globalMult(); // before this crack adds to the collection or the hammer
    const blows = hitGrades.length;
    const bestOpen = bestPlace();
    for (let i = 0; i < blows; i++) {
      const g = hitGrades[i]!;
      // the shrinking green pays for the blow it made harder, not for the whole Mega
      const weight = geode.pattern === 'shrink' && i === blows - 1 ? geode.patternBonus : 1;
      for (const c of crystals) {
        sum += weight * B.crackValue({
          tier, hammerLevel: state.hammerLevel, grade: g, rarity: c.rarity, stars: geode.stars,
          streak, combo: rank('combo'), globalMult: mult, fever, mega: geode.isMega,
          golden: geode.isGolden, boost, best: bestOpen,
          bonus:
            B.heavyMult(rank('heavy'), g) * B.traitMult(trait, g) *
            B.appraiserMult(rank('appraiser'), (state.discovered[c.id] ?? 0) > 0),
        });
      }
    }
    const rarity = geode.hidden ?? geode.rarity; // what was really inside
    const find = rollFind(rng, crystal, grade);
    const chipped = 1 + chipBonus();
    const radiant = !inTutorial() && (rigRadiant || radiantNow(crystal, rarity, hitGrades[0] ?? grade));
    rigRadiant = false;
    const isNewRadiant = radiant && !(state.radiant[crystal.id]! > 0);
    const extra = findMult(find.quality) * (geode.pattern === 'shrink' ? 1 : geode.patternBonus) * (1 + spotBonus) * (radiant ? RADIANT_PAY : 1) * rules.bonus();
    const value = Math.max(1, B.niceCoins((sum / Math.max(1, hitGrades.length)) * chipped * extra));
    const gain = (gems: number): void => {
      state.gems += gems;
      crackGems += gems;
      unpaidGems += gems;
    };
    if (geode.isMega) gain(B.MEGA_GEMS);
    let traitGems = 0;
    if (trait === 'studded' && grade !== 'MISS') {
      traitGems = 1 + Math.min(B.STUDDED_GEMS_MAX - 1, Math.floor(rng() * B.STUDDED_GEMS_MAX));
      gain(traitGems);
    }
    state.totalCracks++;
    dig.crack(value / worthAt(tier));
    if (trait === 'studded' && !state.tips.includes(B.STUDDED_INTRO_DONE)) state.tips.push(B.STUDDED_INTRO_DONE);

    // 1. discovery and crystal stars
    const isNew = collect(crystal.id, gain);
    const isNewTwin = twin ? collect(twin.id, gain) : false;
    // the key meter, and today's wanted crystal
    for (const paid of vault.crack(crystals.map((c) => c.id))) {
      emit({ type: 'vault-keys', amount: paid.keys, source: paid.source, keys: state.vault.keys });
    }

    // 2. mastery of the place and of the hammer
    const before = state.tierCracks[tier - 1] ?? 0;
    state.tierCracks[tier - 1] = before + 1;
    const stars = B.masteryStars(before + 1);
    if (stars > B.masteryStars(before)) emit({ type: 'star-up', tier, stars });
    const woke = titans.crack(tier);
    if (woke) emit({ type: 'titan-woke', ...woke });
    const hammer = state.equippedHammer;
    const used = hammerCracksOf(hammer);
    state.hammerCracks = { ...state.hammerCracks, [hammer]: used + 1 };
    if (B.hammerMasteryLevel(used + 1) > B.hammerMasteryLevel(used)) {
      emit({ type: 'hammer-mastery', id: hammer, level: B.hammerMasteryLevel(used + 1) });
    }

    // 3. artisan XP (Level Road rewards are claimed by hand)
    const xp = hitGrades.reduce((n, g) => n + B.GRADE_XP[g], 0) * B.xpMult(rank('scholar')) * (1 + perkOf('xp')) + xpCarry;
    const whole = Math.floor(xp + EPSILON);
    xpCarry = Math.max(0, xp - whole);
    gainXp(whole);

    // 4. fever charge (a full charge ignites when the next rock lands)
    if (!fever) state.feverCharge = Math.min(feverNeed(), state.feverCharge + 1);

    // chest meter and goals
    state.chestCharge++;
    if (state.chestCharge >= chestNeed()) finishChest();
    bumpGoals('crack', 1);
    if (rarity !== 'COMMON') bumpGoals('rare', 1);
    if (geode.isMega) bumpGoals('mega', 1);
    if (state.tutorial === TUTORIAL_RARITY_STEP && geode.rarity !== 'COMMON') lessonRareDone = true;

    // 5. split
    const best = state.records.bestSize[crystal.id] ?? 0;
    if (find.size > best) state.records.bestSize = { ...state.records.bestSize, [crystal.id]: find.size };
    if (radiant) state.radiant = { ...state.radiant, [crystal.id]: (state.radiant[crystal.id] ?? 0) + 1 };
    if (radiant) state.radiantDry = 0;
    else if (radiantOpen(state)) state.radiantDry++;
    const burning = fever || feverActive;
    const found = {
      grade, tier, crystalId: crystal.id, rarity, coins: value, gems: crackGems,
      isMega: geode.isMega, isAuto: false, isNewCrystal: isNew, streak, fever,
      trait, twinCrystalId: twin?.id ?? null, traitGems, isNewTwin,
      radiant, isNewRadiant,
      look: breakLook(geode.look, geode.seed, tier, grade, lastBreak), size: find.size, quality: find.quality, isBest: best > 0 && find.size > best,
      jumpedFrom: geode.hidden ? geode.rarity : null, patternBonus: geode.patternBonus,
      collected: Object.values(state.discovered).filter((n) => n > 0).length,
    };
    lastBreak = found.look.breakStyle;
    const result: CrackResult = {
      ...found, showTime: showTime(found, burning, geode.isGolden) + (radiant && !burning ? RADIANT_HUSH + RADIANT_LINGER : 0),
    };
    split = { t: 0, result, duration: result.showTime };
    mode = 'split';
    emit({ type: 'split', result });
    rules.opened();
    if (radiant) emit({ type: 'radiant', crystalId: crystal.id, isNew: isNewRadiant, coins: value });
    if (isNew || isNewTwin) winLooks();
    if (isNewRadiant) {
      payRadiantRows();
      layFeats();
    }

    // 6. offer or pay
    if (B.offersRecut(rarity) && !radiant && !fever && !feverActive && !inTutorial()) {
      held = value;
      cutBase = value;
      cutsMade = 0;
      cutBest = state.records.bestRecut;
      openOffer();
      if (!state.tips.includes(CUT_ASKED)) {
        // the first time there is a lot to read ('recut' is the coach's tip, which older saves have had)
        if (state.freeCut && !state.tips.includes('recut')) Object.assign(offer!, { waits: true, timeLeft: FIRST_OFFER_SECONDS, duration: FIRST_OFFER_SECONDS });
        state.tips.push(CUT_ASKED);
      }
      payout(0, unpaidGems, 'crack');
      emit({ type: 'recut-offer', value, crystalId: crystal.id });
    } else payout(value, unpaidGems, 'crack');
    unpaidGems = 0;

    if (boost && !(rockDice(~geode.seed) < perkOf('boostTime'))) {
      state.boostCracks--;
      if (state.boostCracks <= 0) emit({ type: 'boost-end' });
    }
    afterRock(tier);
  }

  // ---------------------------------------------------------------- eggs, buddies, chapters, forging

  const eggs: EggContext = {
    available: new Set<BuddyId>([...(castIds() as ReadonlySet<BuddyId>), ...OLD_FORMS.map((f) => f.id)]),
    rand: () => rockDice(geode.seed ^ 0x2f6b1d3),
  };

  function lay(order: EggOrder): Egg | null {
    const egg = layEgg(state.buddies, order, eggs);
    if (egg) emit({ type: 'egg-laid', egg });
    return egg;
  }

  function firstEgg(): boolean {
    const egg = layFirstEgg(state.buddies, eggs);
    if (egg) emit({ type: 'egg-laid', egg });
    return egg !== null;
  }

  /**
   * There is one egg of Pip's. Brought to the nest it is the prize of level 3, and the road counts it as collected.
   * A game that has had it, with that level still open, gets there and then what the level would have paid.
   */
  function settlePip(): void {
    if (state.artisanLevel < PIP_LEVEL || inTutorial()) return;
    const open = !state.claimedLevels.includes(PIP_LEVEL);
    const had = state.buddies.firstDone;
    if (!had && (state.totalCracks < PIP_BY_ROCK || !firstEgg())) return;
    if (!open) return;
    state.claimedLevels = [...state.claimedLevels, PIP_LEVEL].sort((a, b) => a - b);
    if (had && state.buddies.lead && state.chiselLevel < levelCap('chisel')) return void raise('chisel', 1);
    // (the few gems the road always added to an egg that was there already)
    state.gems += SPARE_LEVEL_GEMS;
    payout(0, SPARE_LEVEL_GEMS, 'level');
  }

  /** A Buddy level before any egg has hatched: Pip comes by himself, out of his egg if it was waiting. */
  function hirePip(): void {
    const { buddies } = state;
    buddies.eggs = buddies.eggs.filter((e) => e.from !== 'first');
    if (!buddies.given.includes('first')) buddies.given.push('first');
    buddies.firstDone = true;
    buddies.owned.pip ??= { rocks: 0, seen: true };
    buddies.lead = 'pip';
    refreshPerk();
  }

  /** The prizes of a place's chapter that have been reached. `quiet` for those found on loading. */
  function payPlace(place: number, quiet = false): void {
    for (const { at, egg } of payChapter(state, place)) {
      if (!quiet) emit({ type: 'chapter-prize', place, at });
      if (egg) lay({ kind: 'place', from: chapterDeed(place) });
    }
  }

  function forged(id: HammerId, step: ForgeStep): void {
    state.forge = { ...state.forge, [id]: step };
    emit({ type: 'hammer-forged', id, step });
  }

  /** What the player's own rock does for the company: the egg warms, the lead learns, his perk comes round. */
  function afterRock(place: number): void {
    const { buddies } = state;
    sinceTrick++;
    if (trickDue('extraChip')) giftChips = Math.min(GIFT_MAX, giftChips + 1);
    if (trickDue('gem')) {
      state.gems++;
      payout(0, 1, 'perk');
    }
    feverPart += perkOf('fever');
    if (feverPart >= 1 && !feverActive) {
      feverPart--;
      state.feverCharge = Math.min(feverNeed(), state.feverCharge + 1);
    }
    settlePip();
    const news = warmEggs(buddies, eggs);
    if (news?.cracked) emit({ type: 'egg-crack', egg: news.cracked, share: eggShare(news.cracked) });
    if (news?.ready) emit({ type: 'egg-ready', egg: news.ready });
    if (news?.laid) emit({ type: 'egg-laid', egg: news.laid });
    if (news?.gems) {
      state.gems += news.gems;
      payout(0, news.gems, 'perk');
    }
    const step = leadRock(buddies);
    if (step !== null) grew(buddies.lead!, step);
    payPlace(place);
  }

  function grew(id: BuddyId, step: number): void {
    refreshPerk();
    emit({ type: 'buddy-mastery', id, step });
  }

  function hatch(): HatchResult | null {
    const { buddies } = state;
    const first = !buddies.lead;
    const result = hatchEgg(buddies, eggs);
    if (!result) return refuse();
    emit({ type: 'buddy-hatched', id: result.id, repeat: result.repeat, mastery: result.mastery });
    if (first && state.chiselLevel === 0) raise('chisel', 1);
    if (result.step !== null) grew(result.id, result.step);
    refreshPerk();
    save();
    return result;
  }

  // ---------------------------------------------------------------- the later prizes of the road

  /** Whether the thing itself can be handed over now. */
  function hasThing(stop: RoadStop): boolean {
    switch (stop.what) {
      case 'skin': return skinById(stop.skin ?? '') !== undefined;
      case 'bench': return ERAS[stop.era ?? 0] !== undefined;
      default: return true;
    }
  }

  /** The hammer a free forge step goes to: the one in hand, else the first with a step left. */
  const forgeFor = (): HammerId | undefined =>
    [state.equippedHammer, ...state.ownedHammers].find((id): id is HammerId => id !== 'standard' && forgeStep(state, id) < 3);

  /** Marks a stop as collected. `rewards` go into the list being paid, `then` runs after it. */
  function openStop(stop: RoadStop): { rewards: Reward[]; then(): void } {
    const { roadExtra } = state;
    const ready = hasThing(stop);
    let rewards = stopRewards(stop, ready);
    let then = (): void => undefined;
    // a skin that is owned, or a forge with nothing left to do, pays gems instead
    const instead = (): void => void (rewards = rewards.map((r) => (r.kind === stop.what ? { kind: 'gems', amount: LATE_GEMS } : r)));
    roadExtra.paid.push(stop.level);
    const id = forgeFor();
    if (!ready) roadExtra.late.push(stop.level);
    else if (stop.what === 'egg') then = () => void lay({ kind: stop.epic ? 'workshop' : 'place', epic: stop.epic, from: `road-${stop.level}` });
    else if (stop.what === 'skin' && state.vault.owned[stop.skin!]) instead();
    else if (stop.what === 'forge') {
      if (id) then = () => forged(id, (forgeStep(state, id) + 1) as ForgeStep);
      else instead();
    }
    return { rewards, then: () => then() };
  }

  /** Every fifth Mastery Star brings a chest, every tenth a skin too: always the next one of a fixed row. */
  function payStars(): void {
    const { chests, big } = payPast(state.roadExtra, state.masteryStars);
    if (chests === 0) return;
    const row = PAST_SKINS.filter((id) => !state.vault.owned[id]).slice(0, big);
    grant([
      { kind: 'chest', amount: chests }, ...row.map((skin): Reward => ({ kind: 'skin', amount: 1, skin })),
      ...(big > row.length ? [{ kind: 'gems', amount: (big - row.length) * LATE_GEMS } as Reward] : []),
    ], 'level', (rewards) => ({ type: 'level-reward', level: B.ARTISAN_MAX + state.masteryStars, rewards }));
  }

  /** The egg of a named feat lies in the nest the moment the feat is done. */
  function layFeats(): void {
    winLooks();
    for (const feat of Object.keys(FEATS) as FeatId[]) {
      if (state.buddies.feats.includes(feat) || !featProgress(state, feat).done) continue;
      const egg = layFeatEgg(state.buddies, feat, eggs);
      if (egg) emit({ type: 'egg-laid', egg });
    }
  }

  /** What an older save has earned already, and what this version has built since. Once after every load. */
  function catchUp(): void {
    const { roadExtra } = state;
    const known = queue.length;
    layFeats();
    oldShelves();
    for (const tier of TIERS) payPlace(tier.tier, true);
    for (const stop of stopsLate(roadExtra)) {
      if (!hasThing(stop)) continue;
      roadExtra.given.push(stop.level);
      if (stop.skin) vault.grant(stop.skin);
    }
    payStars();
    // with the other eggs, so that one line tells of all of them; alone it lets the bench arrive first
    welcomeIn = play + (queue.slice(known).some((e) => e.type === 'egg-laid') ? 0 : WELCOME_EGG_AFTER);
    if (welcomeIn <= play) tellWelcomeEgg();
    if (queue.length > known) save();
  }

  /** The egg an old Buddy level brought was laid while the save was read. It is told once, and never during the lesson. */
  function tellWelcomeEgg(): void {
    welcomeIn = Infinity;
    const egg = state.buddies.eggs.find((e) => e.from === 'welcome');
    if (!egg || inTutorial() || state.tips.includes(WELCOME_EGG_TOLD)) return;
    state.tips.push(WELCOME_EGG_TOLD);
    emit({ type: 'egg-laid', egg });
  }

  /** What a save is owed when it starts to be played. */
  function greet(): void {
    announceDaily();
    welcomeKeys();
    payRadiantRows();
    catchUp();
  }

  /** The game goes on from another save, a new one or one brought along; what was under way here is over. */
  /** Newer than any game before it, whatever the clock says. */
  const bornNow = (): number => Math.max(now(), (state.born ?? 0) + 1);

  function startFrom(find: () => SaveState): void {
    if (held > 0) sellHeldCoins();
    const { muted, music, musicVol, sfxVol, haptics } = state;
    resetSession();
    catReadyAt = 0;
    try {
      storage.clear();
    } catch (err) {
      console.warn('clear failed', err);
    }
    Object.assign(state, find(), { muted, music, musicVol, sfxVol, haptics });
    state.selectedTier = Math.max(1, Math.min(state.selectedTier, state.unlockedTier));
    extras = null;
    settleEggs(state.buddies, eggs);
    wearLooks(state.wardrobe.worn);
    refreshPerk();
    dig.sync();
    titans.reset();
    dailyAnnounced = '';
    lessonRareDone = false;
    goalsDue = false;
    goalRest = 0;
    tipsSeen = -1;
    fillGoals();
    emit({ type: 'reset' });
  }

  /** Shelves that were full before there were eggs. */
  function oldShelves(): void {
    const { given } = state.buddies;
    const open = TIERS.filter((t) => !given.includes(`shelf-${t.tier}`) && shelfFull(t.tier)).map((t) => `shelf-${t.tier}`);
    if (open.length === 0) return;
    const day = `shelfday-${Math.floor(now() / DAY_MS) % 10_000}`;
    const had = given.filter((g) => g.startsWith('shelfday-')).length;
    const spare = open.splice(Math.max(0, OLD_SHELF_EGGS - had));
    if (spare.length > 0) {
      given.push(...spare);
      state.gems += spare.length * OLD_SHELF_GEMS;
      payout(0, spare.length * OLD_SHELF_GEMS, 'shelf');
    }
    if (open[0] && !given.includes(day) && lay({ kind: 'place', from: open[0] })) given.push(day);
  }

  function shelfFull(tier: number): boolean {
    return getTier(tier).crystalIds.every((id) => (state.discovered[id] ?? 0) > 0);
  }

  /** Seconds after which a tap can win something in this round of the dial. */
  function dialArmsAt(d: RecutDialState): number {
    const lead = (((d.windowStart - dialStart) % TAU) + TAU) % TAU;
    return Math.max(DIAL_ARM, (lead - DIAL_NEAR) / (B.RECUT_DIAL_SPEED * B.RECUT_STEPS[cutsMade]!.speed));
  }

  function resolveDial(): void {
    if (!dial) return;
    const success = inArc(dial.angle, dial.windowStart, dial.windowSize);
    const cut = cutsMade + 1;
    if (!success && !secondTry && rockDice(geode.seed ^ cut) < perkOf('recut')) {
      // the lead steadies the wheel: the same cut goes round once more
      secondTry = true;
      dialStart = dial.angle;
      dial.t = 0;
      dial.armed = false;
      emit({ type: 'recut-start' });
      return;
    }
    const final = !success || cut >= B.RECUT_STEPS.length;
    const coins = success ? B.recutWorth(cutBase, cut) : cutLeft();
    if (success) cutsMade = cut;
    held = final ? 0 : coins;
    dial.result = success ? 'win' : 'miss';
    dial.resultT = 0;
    stageCut(coins, final);
    state.freeCut = false;
    if (success && final) keepBest(coins);
    emit({ type: 'recut-result', success, coins, cut, final });
    if (final) payout(coins, 0, 'recut');
    if (success && cut === 1) bumpGoals('recut', 1);
    save();
  }

  const cutIsFree = (): boolean => state.freeCut && cutsMade === 0;
  /** What a miss leaves: the very first cut of a save cannot lose. */
  const cutLeft = (): number => (cutIsFree() ? cutBase : B.recutLeft(cutBase));

  /** Bring what the panel and the stage show of the wheel up to date. */
  function stageCut(value: number, banked = false): void {
    const top = B.RECUT_STEPS.length;
    cutStage.cut = Math.min(top, cutsMade + 1);
    cutStage.win = B.recutWorth(cutBase, cutStage.cut);
    cutStage.lose = cutLeft();
    cutStage.free = cutIsFree();
    cutStage.value = value;
    cutStage.made = cutsMade;
    cutStage.canBank = cutsMade > 0 && !banked;
    cutStage.banked = banked;
    cutStage.best = cutBest;
  }

  /** Ask: take what is in hand, or put it on the wheel? */
  function openOffer(): void {
    offer = { value: held, timeLeft: B.RECUT_OFFER_SECONDS, duration: B.RECUT_OFFER_SECONDS };
    stageCut(held);
  }

  function offerAgain(): void {
    openOffer();
    emit({ type: 'recut-again', cut: cutStage.cut, win: cutStage.win, lose: cutStage.lose });
  }

  /** Take the coins of a won cut; the crystal is shown off for a moment before the next rock. */
  function bank(): void {
    if (mode !== 'recut' || cutsMade <= 0 || held <= 0 || dial?.result !== 'win') return;
    const coins = held;
    sellHeldCoins();
    stageCut(coins, true);
    banking = B.RECUT_BANK_TIME;
    save();
  }

  // ---------------------------------------------------------------- frame step

  function step(dt: number): void {
    play += dt;
    phaseTime += dt;
    if (play >= welcomeIn) tellWelcomeEgg();
    rules.step(dt);
    // the mole keeps clear of anything that must not be interrupted
    // (and stands still behind a frenzy or the Re-cut wheel, where every tap has another meaning)
    if (!frenzy && !dial) mole.update(dt, play - lastTapAt < 10 && !feverActive && !offer && !dial && !inTutorial() && state.unlockedTier >= MOLE_FROM_PLACE && !geode.isMega && geode.trait !== 'volatile');
    saveTimer += dt;
    if (saveTimer >= B.AUTOSAVE_SECONDS) {
      save();
      announceDaily(); // the date may have rolled over while playing
    }
    // A fever charge handed out as a reward starts on the rock already waiting.
    if (
      mode === 'ready' && recover <= 0 && !feverActive && state.feverCharge >= feverNeed() &&
      geode.hitsDone === 0
    ) startFever();

    if (frenzy) {
      // the frenzy keeps its own clock, and the waiting rock holds still behind it
      frenzy.update(dt);
      feverLeft = frenzy.view().timeLeft;
      if (frenzy.done()) endFever();
      return;
    }
    if (feverActive) {
      feverLeft -= dt;
      if (feverLeft <= 0) endFever();
    }
    if (spots.length > 0 && spotsIn > 0) {
      spotsIn -= dt;
      if (spotsIn <= 0) emit({ type: 'mega-spots', spots: spots.length });
    } else if (spots.length > 0) {
      for (const s of spots) s.timeLeft = Math.max(0, s.timeLeft - dt);
      if (spots.every((s) => s.hit || s.timeLeft <= 0)) spots = [];
    }
    if (hitAge !== null) hitAge += dt;
    if (locked === null) {
      const speed =
        needleSpeedFor(geode.tier, stepAt(streak)) *
        Math.pow(B.MEGA_SPEEDUP, Math.min(geode.hitsDone, B.MEGA_HITS - 1)) *
        (feverActive ? B.FEVER_NEEDLE_SPEED : 1) *
        (geode.trait === 'volatile' ? B.VOLATILE_SPEED : 1) *
        (inTutorial() ? B.TUTORIAL_NEEDLE_SPEED : 1);
      if (!holdsNeedle()) needlePhase = (needlePhase + dt * speed) % 1;
      patternAge += dt;
      rules.sweep(needlePhase);
    }
    // Buddies wait out the tutorial so every strike in it is the player's own.
    const interval = inTutorial() ? 0 : B.chiselInterval(state.chiselLevel, rank('trainer'));
    if (interval > 0) chiselTimer = Math.min(interval, chiselTimer + dt);
    fives.update(dt);

    switch (mode) {
      case 'ready':
        // the needle waits while weak spots are open
        if (recover > 0 && spots.length === 0) {
          recover -= dt;
          if (recover <= 0) {
            recover = 0;
            locked = null;
          }
        }
        if (giftChips > 0 && chips < B.buddyChipMax(state.chiselLevel) && time - geode.spawnedAt >= B.SPAWN_TIME) {
          giftChips--;
          chip(true);
        } else if (
          interval > 0 &&
          chiselTimer >= interval - EPSILON &&
          chips < B.buddyChipMax(state.chiselLevel) &&
          time - geode.spawnedAt >= B.SPAWN_TIME
        ) chip();
        break;
      case 'swing':
        swing.t += dt / B.SWING_TIME;
        if (swing.t >= 1 - EPSILON) impact();
        break;
      case 'split':
        if (!split) {
          spawnNext();
          break;
        }
        split.t += dt;
        if (offer) {
          if (split.t >= split.duration) offer.timeLeft = Math.max(0, offer.timeLeft - dt);
          if (offer.timeLeft <= 0) {
            sellHeldCoins();
            spawnNext();
          }
        } else if (split.t >= split.duration) spawnNext();
        break;
      case 'recut':
        if (!dial) {
          spawnNext();
          break;
        }
        if (split) split.t += dt;
        if (dial.result === null) {
          dial.t += dt;
          dial.armed = dial.t >= dialArmsAt(dial);
          dial.angle = (dialStart + B.RECUT_DIAL_SPEED * B.RECUT_STEPS[cutsMade]!.speed * dial.t) % TAU;
          // Ignored dial: what is in hand is paid.
          if (dial.t >= B.RECUT_TIMEOUT) spawnNext();
        } else {
          dial.resultT += dt;
          if (banking > 0) {
            banking -= dt;
            if (banking <= 0) spawnNext();
          } else if (offer) {
            offer.timeLeft = Math.max(0, offer.timeLeft - dt);
            if (offer.timeLeft <= 0) bank();
          } else if (dial.resultT >= (cutsMade >= B.RECUT_STEPS.length ? B.RECUT_FULL_TIME : B.RECUT_RESULT_TIME)) {
            if (held > 0) offerAgain();
            else spawnNext();
          }
        }
        break;
    }
  }

  // ---------------------------------------------------------------- actions

  function tap(): void {
    if (hidden) comeBack(); // a finger on the rock: the page never said so
    if (pauses.size > 0) return;
    const pause = play - lastTapAt;
    lastTapAt = play;
    if (frenzy) return frenzyHit(frenzy.tap());
    if (play < settleUntil && pause < 0.45) return;
    settleUntil = 0;
    // a thumb on CRACK, or the keyboard, takes the open weak spots in turn
    if (spots.length > 0) return hitSpot(spotsIn > 0 ? null : spots.find((s) => !s.hit));
    switch (mode) {
      case 'ready':
        if (recover > 0 || time - geode.spawnedAt < B.SPAWN_TIME / 2 || holdsNeedle()) return;
        startSwing();
        return;
      case 'split':
        // An open offer is decided by its own Sell and Re-cut buttons only (or its timer), so
        // tapping in rhythm can never sell by accident.
        if (!split) return;
        if (offer) {
          // a tap may bring the choice forward, never make it
          if (split.t >= SKIP_AFTER) split.duration = Math.min(split.duration, Math.max(split.t, split.result.showTime * 0.55));
          return;
        }
        if (split.t < SKIP_AFTER) return;
        // a find worth a longer show is brought forward, never lost before its shell has opened
        if (split.result.showTime >= 1.9) split.duration = Math.min(split.duration, Math.max(split.t, split.result.showTime * 0.45));
        else spawnNext();
        return;
      case 'recut':
        if (!dial) return;
        if (dial.result === null) {
          if (dial.t >= DIAL_ARM) resolveDial(); // (a finger waits longer: tooEarly in dialState.ts)
        } else if (banking > 0) {
          if (banking <= B.RECUT_BANK_TIME - RESULT_SKIP_AFTER) spawnNext();
        } else if (!offer && dial.resultT >= RESULT_SKIP_AFTER) {
          // as with the first offer, a tap in rhythm may hurry the choice along but never make it
          if (held > 0) offerAgain();
          else spawnNext();
        }
        return;
      default:
        return;
    }
  }

  function tapAt(u: number, v: number): void {
    if (hidden) comeBack();
    if (pauses.size > 0) return;
    if (!frenzy && spots.length === 0) return tap();
    lastTapAt = play;
    if (frenzy) frenzyHit(frenzy.tapAt(u, v));
    else if (spotsIn <= 0) hitSpot(spotUnder(spots, u, v));
  }

  function hitSpot(spot: MegaSpot | null | undefined): void {
    if (!spot) return;
    spot.hit = true;
    spotBonus = Math.round((spotBonus + MEGA_SPOT_BONUS) * 100) / 100;
    emit({ type: 'mega-spot', index: spot.index, bonus: spotBonus });
  }

  function spend(cost: number): boolean {
    if (!(state.coins >= cost)) return deny();
    state.coins -= cost;
    return true;
  }

  function buy(kind: UpgradeKind): boolean {
    const level = state[LEVEL_KEY[kind]];
    if (level >= levelCap(kind)) return deny();
    if (!spend(price(kind))) return false;
    payout(0, raise(kind, 1), 'level');
    bumpGoals('upgrade', 1);
    save();
    return true;
  }

  function prestigeInfo(): PrestigeInfo {
    const unlocked = state.unlockedTier >= B.PRESTIGE_TIER;
    const shards = B.prestigeShards(state.lifetimeCoins, state.totalShards, state.shardFloor);
    return {
      eligible: unlocked && shards > 0,
      unlocked,
      shards,
      totalShards: state.totalShards,
      multiplier: B.shardMult(state.totalShards),
      nextMultiplier: B.shardMult(state.totalShards + shards),
      nextShardAt: B.nextShardAt(state.lifetimeCoins, state.totalShards, state.shardFloor),
    };
  }

  function resetSession(): void {
    endFever();
    held = 0;
    streak = 0;
    stepPaid = 0;
    streakIsBest = false;
    promised = null;
    perks?.reset();
    missStreak = 0;
    guardReadyAt = 0;
    chiselTimer = 0;
    giftChips = 0;
    fives.reset();
    xpCarry = 0;
    sinceTrick = feverPart = 0;
    lastGrade = null;
  }

  /** Coin goals handed out at a later place would be out of reach after starting over. */
  function rescaleGoals(): void {
    for (const goal of state.goals as PinnedGoal[]) {
      if (goal.progress >= goalDef(goal).target) continue;
      goal.tier = 1;
      if (goal.worth !== undefined) goal.worth = worthAt(1);
      goal.progress = Math.min(goal.progress, goalDef(goal).target - 1);
    }
  }

  function setTutorial(step: number): void {
    if (!Number.isFinite(step)) return;
    const was = inTutorial();
    state.tutorial = Math.max(0, Math.min(B.TUTORIAL_DONE, Math.floor(step)));
    if (!was && inTutorial()) {
      // A replay: clear anything the lesson must not show.
      lessonRareDone = false;
      if (untouched() && (geode.isMega || geode.isGolden || geode.trait)) rigGeode({ ...PLAIN });
    }
    save();
    announceDaily();
    welcomeKeys();
  }

  // ---------------------------------------------------------------- QA hook

  /** Get back to an untouched, ready rock. */
  function readyUp(): void {
    if (mode === 'swing') impact();
    releaseHeld();
    if (mode !== 'ready') spawnNext();
    recover = 0;
    locked = null;
    hitGrades = [];
  }

  function rigGeode(patch: Partial<ActiveGeode>): void {
    chips = 0;
    geode = { ...geode, id: nextGeodeId++, hitsDone: 0, spawnedAt: time - B.SPAWN_TIME, ...patch };
    hitAge = null;
    emit({ type: 'spawn', geode });
  }

  function rigRarity(rarity: Rarity): void {
    rigGeode({ ...PLAIN, rarity, crystalId: crystalFor(geode.tier, rarity, 0), isTeaser: rarity !== 'COMMON' });
  }

  function rigTrait(trait: RockTrait): void {
    rigGeode({
      ...PLAIN, trait, hitsNeeded: hitsFor(false, trait),
      ...(trait === 'twin' ? { pattern: 'twin' as const, patternBonus: PATTERN_PAY.twin } : {}),
      twinCrystalId: trait === 'twin' ? twinFor(geode.tier, geode.rarity, geode.crystalId, rng()) : null,
    });
  }

  installDebugHook({
    phase: () => view.phase,
    coins: () => state.coins,
    gems: () => state.gems,
    streak: () => streak,
    artisanLevel: () => state.artisanLevel,
    tier: () => state.selectedTier,
    feverActive: () => feverActive,
    lastGrade: () => lastGrade,
    particles: () => 0,
    totalCracks: () => state.totalCracks,
    needle: () => view.needle,
    aim: () => zones.center,
    audioState: () => 'none',
    forceFever: () => op(() => {
      readyUp();
      if (!frenzy) startFever();
    }),
    forceRecut: () => op(() => {
      readyUp();
      endFever();
      rigRarity('EPIC');
    }),
    forcePerk: () => op(() => perks?.fill()),
    forceMega: () => op(() => {
      readyUp();
      endFever();
      rigGeode({ ...PLAIN, isMega: true, hitsNeeded: B.MEGA_HITS, pattern: 'shrink', patternBonus: PATTERN_PAY.shrink });
    }),
    forceGolden: () => op(() => {
      readyUp();
      rigGeode({ ...PLAIN, isGolden: true });
    }),
    forceRarity: (rarity) => op(() => {
      readyUp();
      rigRarity(rarity);
    }),
    forceTrait: (trait: RockTrait) => op(() => {
      readyUp();
      rigTrait(trait);
    }),
    forceRadiant: () => op(() => {
      readyUp();
      endFever();
      rigRadiant = true;
      geode.shine = true;
    }),
    forceCritter: (kind) => op(() => mole.force(kind)),
    forceChest: () => op(() => {
      addChest(drawChestKey(1));
      emit({ type: 'chest-ready', ready: state.chestsReady });
      save();
    }),
    skipTutorial: () => op(() => setTutorial(B.TUTORIAL_DONE)),
    grantXp: (n: number) => op(() => {
      if (!Number.isFinite(n) || n <= 0) return;
      gainXp(Math.floor(n));
      save();
    }),
    grantCoins: (n: number) => op(() => {
      if (!Number.isFinite(n) || n <= 0) return;
      state.coins += n;
      state.lifetimeCoins += n;
      save();
    }),
    forcePlace: (tier: number) => op(() => {
      state.unlockedTier = Math.max(state.unlockedTier, Math.min(MAX_TIER, Math.max(1, Math.floor(tier))));
      state.selectedTier = Math.min(state.unlockedTier, Math.max(1, Math.floor(tier)));
      emit({ type: 'select-tier', tier: state.selectedTier });
      spawnNext();
    }),
    openDig: (ore?: number) => op(() => {
      state.totalCracks = Math.max(state.totalCracks, DIG_UNLOCK_CRACKS);
      dig.sync();
      state.dig.lanterns = MAX_LANTERNS;
      if (ore && Number.isFinite(ore) && ore > 0) state.dig.ore += Math.floor(ore);
      save();
    }),
    mole: () => null, // the stage fills this in
    titanFight: () => null, // the screen fills this in
    openTitan: (tier: number, rank = 1) => op(() => {
      if (!titanFor(tier)) return;
      state.unlockedTier = Math.max(state.unlockedTier, tier);
      state.tierCracks[tier - 1] = Math.max(state.tierCracks[tier - 1] ?? 0, wakeAt(tier)[rank - 1]!);
      state.titan.medals[tier - 1] = (rank - 1) as TitanMedal;
      save();
    }),
    grant: (what: 'keys', n: number) => op(() => {
      if (what !== 'keys' || !Number.isFinite(n) || n <= 0) return;
      payKeys('welcome', n);
      save();
    }),
    forceSkin: (id) => vault.rig({ id }),
    forceRarity6: (rarity) => vault.rig({ rarity }),
    setLevel: (n: number) => op(() => {
      if (!Number.isFinite(n)) return;
      state.artisanLevel = Math.max(1, Math.min(B.ARTISAN_MAX, Math.floor(n)));
      state.artisanXp = 0;
      pass.sync();
      save();
    }),
    setPlace: (n: number) => op(() => {
      if (!Number.isFinite(n)) return;
      state.unlockedTier = state.selectedTier = Math.max(1, Math.min(MAX_TIER, Math.floor(n)));
      emit({ type: 'select-tier', tier: state.selectedTier });
      spawnNext();
      save();
    }),
    words: () => [], // the stage fills this in
    ask: () => null, // and the goal bar this
    layEgg: (kind, id) => op(() => {
      const { buddies } = state;
      const holds = BUDDIES.find((b) => b.id === id)?.id;
      const egg = kind === 'first' ? layFirstEgg(buddies, eggs) : layEgg(buddies, { kind: kind === 'place' ? 'place' : 'workshop' }, eggs);
      if (!egg) return;
      if (holds) {
        egg.holds = holds;
        const { feat } = BUDDIES.find((b) => b.id === holds)!;
        if (feat) Object.assign(egg, { kind: 'feat', from: feat });
      }
      egg.rocks = egg.need;
      emit({ type: 'egg-laid', egg });
      emit({ type: 'egg-ready', egg });
      save();
    }),
    hatch: (id) => op(() => {
      const buddy = BUDDIES.find((b) => b.id === id);
      if (!buddy) return;
      const repeat = state.buddies.owned[buddy.id] !== undefined;
      if (repeat) addMastery(state.buddies, buddy.id, REPEAT_MASTERY);
      else state.buddies.owned[buddy.id] = { rocks: 0, seen: false };
      const first = !state.buddies.lead;
      state.buddies.lead ??= buddy.id;
      emit({ type: 'buddy-hatched', id: buddy.id, repeat, mastery: repeat ? REPEAT_MASTERY : 0 });
      if (first && state.chiselLevel === 0) raise('chisel', 1);
      refreshPerk();
      save();
    }),
    forge: (id, step) => op(() => {
      if (!state.ownedHammers.includes(id)) state.ownedHammers.push(id);
      forged(id, step);
      save();
    }),
    setChapter: (place, n) => op(() => {
      const t = getTier(place);
      const some = (on: boolean): Record<string, number> => Object.fromEntries(t.crystalIds.map((id) => [id, on ? 1 : 0]));
      state.unlockedTier = Math.max(state.unlockedTier, t.tier);
      if (n >= 1) state.discovered = { ...state.discovered, ...some(true) };
      if (n >= 2) state.tierCracks[t.tier - 1] = Math.max(state.tierCracks[t.tier - 1] ?? 0, 1_000);
      if (n >= 3) state.titan.medals[t.tier - 1] = n >= 4 ? 3 : 1;
      if (n >= 5) state.radiant = { ...state.radiant, ...some(true) };
      payPlace(t.tier);
      save();
    }),
    grantLook: (id, wear = true) => op(() => {
      const s = buddySkin(id);
      if (!s) return;
      state.buddies.owned[s.buddy] ??= { rocks: 0, seen: true };
      state.buddies.lead ??= s.buddy;
      takeSkin(state.wardrobe, id);
      if (wear) state.wardrobe.worn[s.buddy] = id;
      wearLooks(state.wardrobe.worn);
      refreshPerk();
      save();
    }),
    grantCapsule: (opens = 5) => op(() => {
      fillCapsule(state.wardrobe, Math.max(0, Math.floor(opens)), rng);
      save();
    }),
    listLooks: () => BUDDY_SKINS.map((s) => ({ id: s.id, buddy: s.buddy, rarity: s.rarity, owned: state.wardrobe.owned.includes(s.id), worn: state.wardrobe.worn[s.buddy] === s.id })),
    listBuddies: () => BUDDIES.map((b) => ({
      id: b.id, owned: state.buddies.owned[b.id] !== undefined, rocks: state.buddies.owned[b.id]?.rocks ?? 0, module: castIds().has(b.id),
    })),
    grantGems: (n: number) => op(() => {
      if (!Number.isFinite(n) || n <= 0) return;
      state.gems += Math.floor(n);
      save();
    }),
  });

  // ---------------------------------------------------------------- boot

  fillGoals();
  settleFirstGoals(state);
  dig.sync(); // before anyone listens: nothing to celebrate on load
  spawnNext();
  settleEggs(state.buddies, eggs);
  wearLooks(state.wardrobe.worn);
  refreshPerk();
  queue.length = 0; // nobody is listening yet: the opening events go out with the first unpaused update
  sync();

  return {
    update(dt: number): void {
      const d = dt > 0 ? Math.min(dt, B.MAX_DT) : 0;
      if (!booted && pauses.size === 0) {
        booted = true;
        geode.spawnedAt = time; // drop in now, not behind the title screen
        emit({ type: 'spawn', geode });
        greet();
        commit();
      }
      time += d;
      if (pauses.size === 0 && !hidden && d > 0) step(d); // nothing runs out while nobody can see it
      commit();
    },
    view: () => view,
    state: () => state,
    on(fn) {
      listeners.push(fn);
      return () => {
        const i = listeners.indexOf(fn);
        if (i >= 0) listeners.splice(i, 1);
      };
    },
    tap: () => op(tap),
    tapAt: (u, v) => op(() => tapAt(u, v)),
    recutBank: () => op(bank),

    buyHammer: () => op(() => buy('hammer')),
    buyLuck: () => op(() => buy('luck')),
    buyChisel: () => op(() => buy('chisel')),

    unlockNextTier: () => op(() => {
      if (state.unlockedTier >= MAX_TIER) return deny();
      const tier = state.unlockedTier + 1;
      const cost = getTier(tier).unlockCost;
      if (!(state.coins >= cost)) return deny();
      const hadOffer = offer !== null || dial !== null;
      releaseHeld();
      state.coins -= cost;
      state.unlockedTier = tier;
      state.selectedTier = tier;
      emit({ type: 'unlock-tier', tier });
      winLooks();
      emit({ type: 'select-tier', tier });
      if (hadOffer && mode === 'split') spawnNext();
      else moveToSelectedTier();
      save();
      return true;
    }),

    selectTier: (tier: number) => op(() => {
      if (!Number.isInteger(tier) || tier < 1 || tier > state.unlockedTier) return deny();
      if (tier === state.selectedTier) return true;
      const hadOffer = offer !== null || dial !== null;
      releaseHeld();
      state.selectedTier = tier;
      emit({ type: 'select-tier', tier });
      // releaseHeld already spawned on the new tier if it came off the dial.
      if (hadOffer && mode === 'split') spawnNext();
      else moveToSelectedTier();
      save();
      return true;
    }),

    purchaseSpecialHammer: (id) => op(() => {
      const def = getHammer(id);
      // Deep Dig hammers are earned by depth, never bought.
      if (!def || DIG_HAMMERS.includes(id)) return deny();
      if (state.ownedHammers.includes(id) || !(state.gems >= def.gemCost)) return deny();
      state.gems -= def.gemCost;
      state.ownedHammers.push(id);
      emit({ type: 'buy-hammer', id });
      equip(id);
      save();
      return true;
    }),
    equipHammer: (id) => op(() => {
      if (id !== 'standard' && !state.ownedHammers.includes(id)) return deny();
      if (id === state.equippedHammer) return true;
      equip(id);
      save();
      return true;
    }),

    sellOffer: () => op(() => {
      if (offer && mode === 'recut') return bank();
      if (mode !== 'split' || !offer || !split) return;
      sellHeldCoins();
      save();
      if (split.t >= SKIP_AFTER) spawnNext();
    }),
    startRecut: () => op(() => {
      if (!offer || !(mode === 'split' || mode === 'recut')) return;
      offer = null;
      secondTry = false;
      stageCut(held);
      const windowSize = B.RECUT_WINDOW * B.RECUT_STEPS[cutsMade]!.window;
      mode = 'recut';
      dialStart = rng() * TAU;
      // The target sits well ahead of the needle so there is time to read it.
      const lead = 1.8 + rng() * (TAU - 1.8 - windowSize - 0.4);
      dial = {
        angle: dialStart, windowStart: (dialStart + lead) % TAU, windowSize,
        t: 0, armed: false, result: null, resultT: 0,
      };
      emit({ type: 'recut-start' });
    }),

    claimShelf: (tier: number) => op(() => {
      if (
        !Number.isInteger(tier) || tier < 1 || tier > MAX_TIER ||
        state.shelfClaimed.includes(tier) || !shelfFull(tier)
      ) return deny();
      state.shelfClaimed.push(tier);
      state.gems += B.SHELF_GEMS;
      emit({ type: 'shelf-claim', tier });
      payout(0, B.SHELF_GEMS, 'shelf');
      save();
      return true;
    }),

    // Nothing is earned while away (v3). Kept because the shared Engine contract still names them.
    pendingOffline: () => 0,
    claimOffline: () => 0,

    prestigeInfo,
    prestige: () => op(() => {
      if (!prestigeInfo().eligible) return deny();
      if (held > 0) sellHeldCoins();
      dig.forceBank(); // a haul found before starting over cannot be carried past it
      const shards = prestigeInfo().shards; // after the sale, which can only add
      resetSession();
      state.totalShards += shards;
      state.coins = 0;
      state.hammerLevel = 1;
      state.powerCredit = 0;
      state.luckLevel = 1;
      state.chiselLevel = 0;
      state.unlockedTier = 1;
      state.selectedTier = 1;
      state.feverCharge = Math.min(state.feverCharge, feverNeed());
      rescaleGoals();
      emit({ type: 'prestige', shards });
      spawnNext();
      save();
      return true;
    }),

    claimCritter: () => op(() => {
      const prize = mole.claim();
      if (!prize) return;
      state.critter = { caught: state.critter.caught + 1, lastAt: now() };
      const [paid] = grant([prize], 'critter', () => ({ type: 'critter', prize }));
      if (paid) save();
    }),
    highFive: () => op(() => {
      if (!fives.claim()) return false;
      state.highFives++;
      const gems = state.highFives % FRIEND_STEPS === 0 ? FRIEND_GEMS : 0;
      emit({ type: 'high-five', count: state.highFives, gems });
      if (gems > 0) {
        state.gems += gems;
        payout(0, gems, 'goal');
      }
      giftChips = Math.min(GIFT_MAX, giftChips + 1);
      save();
      return true;
    }),
    radiantInfo: () => radiantInfo(state),

    claimSecret: (id) => op(() => {
      emit({ type: 'secret', id });
      if (id !== 'cat' || time < catReadyAt) return 0;
      catReadyAt = time + B.CAT_COOLDOWN;
      state.gems += B.CAT_GEMS;
      payout(0, B.CAT_GEMS, 'secret');
      save();
      return B.CAT_GEMS;
    }),

    costs: () => ({
      hammer: price('hammer'),
      luck: price('luck'),
      chisel: price('chisel'),
      nextTier: nextCost(),
    }),
    coinMultiplier: globalMult,

    setPaused(paused: boolean, reason = 'default'): void {
      if (paused) pauses.add(reason);
      else pauses.delete(reason);
    },
    setOption: (key, value) => op(() => {
      state[key] = value;
      announceOptions();
    }),
    setVolume: (key, value) => op(() => {
      if (!Number.isFinite(value)) return;
      state[key] = Math.max(0, Math.min(1, value));
      announceOptions();
    }),

    levelRoad: () => {
      const claimable: number[] = [];
      for (let level = 2; level <= Math.min(state.artisanLevel, B.ARTISAN_MAX); level++) {
        if (!state.claimedLevels.includes(level) || (stopAt(level) && !state.roadExtra.paid.includes(level))) claimable.push(level);
      }
      if (!extras || extras.paid !== state.roadExtra.paid.length) extras = { paid: state.roadExtra.paid.length, list: roadStops(state.roadExtra, hasThing) };
      return {
        level: state.artisanLevel,
        xp: state.artisanXp,
        xpNeeded: B.xpForLevel(state.artisanLevel),
        claimed: [...state.claimedLevels],
        claimable,
        maxLevel: B.ARTISAN_MAX,
        masteryStars: state.masteryStars,
        extras: extras.list,
      };
    },
    claimLevel: (level: number) => op(() => {
      if (!Number.isInteger(level) || level < 2 || level > Math.min(state.artisanLevel, B.ARTISAN_MAX)) return refuse();
      const fresh = !state.claimedLevels.includes(level);
      const stop = stopAt(level);
      const extra = stop && stopsDue(state.roadExtra, level).includes(level) ? openStop(stop) : null;
      if (!fresh && !extra) return refuse();
      if (fresh) state.claimedLevels = [...state.claimedLevels, level].sort((a, b) => a - b);
      const paid = grant([...(fresh ? roadPrizes(level) : []), ...(extra?.rewards ?? [])], 'level', (list) =>
        ({ type: 'level-reward', level, rewards: list }));
      extra?.then();
      save();
      return paid;
    }),

    goals: () => state.goals.map((goal, slot) => {
      const def = goalDef(goal);
      return { slot, def, progress: goal.progress, done: goal.progress >= def.target };
    }),
    claimGoal: (slot: number) => op(() => {
      const goal = state.goals[slot];
      if (!goal) return refuse();
      if (goal.progress < goalDef(goal).target) return refuse();
      const paid = payGoal(slot);
      save();
      return paid;
    }),

    // Treasure Hunter can leave the charge at or past the new need until the next crack opens the chest.
    chest: () => ({
      ready: state.chestsReady, charge: Math.min(state.chestCharge, chestNeed() - 1), need: chestNeed(),
      key: state.chestsReady > 0 ? state.chestKeys > 0 : state.chestKey,
    }),
    openChest: () => op(() => {
      if (state.chestsReady <= 0) return refuse();
      state.chestsReady--;
      if (!state.tips.includes(CHEST_OPENED)) state.tips.push(CHEST_OPENED);
      const rewards = chestRewards(state.selectedTier, [rng(), rng(), rng()], worthAt());
      const paid = grant(rewards, 'chest', (list) => ({ type: 'chest-opened', rewards: list }));
      if (state.chestKeys > 0) {
        state.chestKeys--;
        payKeys('chest');
      }
      save();
      return paid;
    }),

    daily,
    claimDaily: () => op(() => {
      const info = daily();
      if (!info.claimable) return refuse();
      state.dailyLast = today();
      state.dailyCount++;
      const rewards = [...withoutKeys(dailyRewards(info.day, state.selectedTier, worthAt()), `day-${state.dailyLast}`)];
      const paid = grant(rewards, 'daily', (list) => ({ type: 'daily-claimed', day: info.day, rewards: list }));
      if (!claimedElsewhere(`day-${state.dailyLast}`)) payKeys('daily');
      save();
      return paid;
    }),

    setTutorial: (step: number) => op(() => setTutorial(step)),
    markTip: (id: string) => op(() => {
      if (typeof id !== 'string' || !id || state.tips.includes(id)) return;
      state.tips.push(id);
      save();
    }),

    onHidden: () => op(() => {
      if (mode === 'swing') impact(); // the blow already thrown still counts
      save(); // with what is in hand as if it were paid: this may be the last we hear
      if (!hidden) hiddenAt = now();
      hidden = true;
    }),
    onVisible: () => op(comeBack),

    resetSave: () => op(() => {
      startFrom(() => ({ ...storage.load(), born: bornNow() }));
      spawnNext();
      save();
    }),
    // Never by way of a reload: where the browser keeps nothing, that would lose both games.
    loadSave: (next: SaveState) => op(() => {
      startFrom(() => ({ ...next, born: bornNow() }));
      goalsDue = true; // finished ones are paid, as when a game is opened
      emit({ type: 'select-tier', tier: state.selectedTier });
      spawnNext();
      if (booted) greet();
      save();
    }),

    flush: () => op(() => {
      if (frenzy) endFever();
      releaseHeld();
      save();
    }),

    skills: skillsInfo,
    learnSkill: (id) => op(() => learnSkill(id)),
    respecSkills: () => op(respecSkills),
    hammerMastery,
    crystalStars: (crystalId) => B.crystalStarsFor(state.discovered[crystalId] ?? 0),
    upgradeLimit,
    fortuneStars,
    buyFortuneStar: () => op(buyFortuneStar),
    hatch: () => op(hatch),
    bring: (id, slot) => op(() => {
      if (!bringBuddy(state.buddies, id, slot)) return deny();
      refreshPerk();
      emit({ type: 'buddy-brought', id, slot });
      save();
      return true;
    }),
    meet: (id) => {
      const mine = state.buddies.owned[id];
      if (!mine || mine.seen) return;
      mine.seen = true;
      save();
    },
    forge: (id) => op(() => {
      if (!forgeHammer(state, id)) return deny();
      emit({ type: 'hammer-forged', id, step: forgeStep(state, id) });
      save();
      return true;
    }),
    gemBoostsLeft: () => (allForged(state) ? gemBoostsLeft(state.gemBoosts, today()) : null),
    buyGemBoost: () => op(() => {
      const day = today();
      const left = gemBoostsLeft(state.gemBoosts, day);
      if (!day || !allForged(state) || left <= 0 || state.gems < GEM_BOOST.cost || state.boostCracks + GEM_BOOST.rocks > MAX_BOOST) return deny();
      state.gems -= GEM_BOOST.cost;
      state.gemBoosts = { day, n: GEM_BOOST.perDay - left + 1 };
      state.boostCracks += GEM_BOOST.rocks;
      emit({ type: 'boost-start', cracks: state.boostCracks, onPage: true });
      save();
      return true;
    }),
    chapter: (place) => chapterOf(state, Math.max(1, Math.min(MAX_TIER, Math.floor(place) || 1))),
    dig: digControls,
    vault: vaultControls,
    wardrobe,
    titan: titans,
    pass: passControls,
  };

  // ---------------------------------------------------------------- skills, mastery, limits

  function skillsInfo(): SkillsInfo {
    const spent = SKILLS.reduce((n, s) => n + rank(s.id), 0);
    const points = Math.max(0, Math.min(state.artisanLevel - 1, B.SKILL_POINTS_MAX) - spent);
    const skills: SkillView[] = SKILLS.map((s) => {
      const at = rank(s.id);
      const minLevel = B.SKILL_ROW_LEVELS[s.row]!;
      const open = state.artisanLevel >= minLevel;
      return {
        id: s.id, name: s.name, branch: s.branch, row: s.row, rank: at, max: s.max, minLevel,
        now: s.effect(at),
        next: at < s.max ? s.effect(at + 1) : null,
        canLearn: open && at < s.max && points > 0,
        lockedReason: open ? null : `Reach artisan level ${minLevel}`,
      };
    });
    return { points, spent, skills, respecCost: B.RESPEC_GEMS };
  }

  function learnSkill(id: SkillId): boolean {
    if (!skillsInfo().skills.find((s) => s.id === id)?.canLearn) return deny();
    state.skills = { ...state.skills, [id]: rank(id) + 1 };
    // A faster buddy must not have more than one chip banked.
    if (id === 'trainer') chiselTimer = Math.min(chiselTimer, B.chiselInterval(state.chiselLevel, rank(id)));
    emit({ type: 'skill-learned', id, rank: rank(id) });
    save();
    return true;
  }

  function respecSkills(): boolean {
    if (skillsInfo().spent === 0 || !(state.gems >= B.RESPEC_GEMS)) return deny();
    state.gems -= B.RESPEC_GEMS;
    state.skills = {};
    xpCarry = 0;
    emit({ type: 'skills-reset' });
    save();
    return true;
  }

  function hammerMastery(id: EquippedHammer): MasteryInfo {
    const cracks = hammerCracksOf(id);
    const level = B.hammerMasteryLevel(cracks);
    return {
      level, max: B.HAMMER_MASTERY_AT.length, cracks,
      need: B.HAMMER_MASTERY_AT[level] ?? null,
      bonus: Math.round(level * B.HAMMER_MASTERY_BONUS * 100) / 100,
    };
  }

  /** Power already past its maximum (a raised save, the QA hook) stays, and reads as MAX. */
  function upgradeLimit(kind: UpgradeKind): UpgradeLimit {
    const ranked = kind === 'hammer' ? B.powerCap(state.artisanLevel) + state.powerCredit : Infinity;
    if (!Number.isFinite(ranked)) {
      return { cap: B.upgradeCap(kind), rankCap: false, nextCapLevel: null };
    }
    const cap = Math.max(ranked, state.hammerLevel);
    const next = B.POWER_CAPS.find((c) => c.level > state.artisanLevel && c.cap + state.powerCredit > cap);
    return { cap, rankCap: true, nextCapLevel: next?.level ?? null };
  }

  function fortuneStars(): FortuneStars {
    const stars = state.fortuneStar;
    return {
      open: state.luckLevel >= B.LUCK_MAX && state.unlockedTier >= B.FORTUNE_STAR_PLACE,
      stars, max: B.FORTUNE_STARS_MAX, step: B.FORTUNE_STAR_STEP,
      cost: stars >= B.FORTUNE_STARS_MAX ? null : B.crackReward(B.fortuneStarCracks(stars, state.unlockedTier), worthAt(state.unlockedTier)),
    };
  }

  function buyFortuneStar(): boolean {
    const { open, cost } = fortuneStars();
    if (!open || cost === null) return deny();
    if (!spend(cost)) return false;
    state.fortuneStar++;
    emit({ type: 'upgrade', kind: 'luck', level: state.luckLevel });
    bumpGoals('upgrade', 1);
    save();
    return true;
  }

  /** A claim that cannot be made. */
  function refuse(): null {
    deny();
    return null;
  }

  function announceOptions(): void {
    const { muted, music, musicVol, sfxVol, haptics } = state;
    emit({ type: 'options', muted, music, musicVol, sfxVol, haptics });
    save();
  }

  function equip(id: EquippedHammer): void {
    const full = state.feverCharge >= feverNeed();
    state.equippedHammer = id;
    // A shorter fever threshold must not leave the meter over-full, and a full one stays full.
    state.feverCharge = full ? feverNeed() : Math.min(state.feverCharge, feverNeed() - 1);
    emit({ type: 'equip-hammer', id });
  }
}
