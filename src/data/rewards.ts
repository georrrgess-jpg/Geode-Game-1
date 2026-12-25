/** Level Road, goals, chests and daily gifts. Pure data and pure functions; owned by the lead. */
import type { GoalDef, GoalState, GoalType, Reward } from '../shared/types';
import { crackReward, ROAD_MAX_LEVEL } from '../game/balance';
import { ERAS, getHammer, getTier } from './catalog';
import { skinById } from '../vault/catalog';

const r = (kind: Reward['kind'], amount = 1, extra: Partial<Reward> = {}): Reward => ({ kind, amount, ...extra });
const gems = (n: number): Reward => r('gems', n);
/** In the tables below a coin amount is a number of cracks; priced() turns it into coins. */
const coins = (cracks: number): Reward => r('coins', cracks);
const workshop = (era: number): Reward => r('workshop', 1, { era });

// ---------- What a crack is worth ----------
let worthSource = (tier?: number): number => getTier(tier ?? 1).baseValue;

/**
 * The running engine says what a crack pays at a place (the current one when `tier` is left out).
 * The functions below use it by default, so screens that preview a reward show what will be paid.
 */
export function setWorthSource(source: (tier?: number) => number): void {
  worthSource = source;
}

const priced = (reward: Reward, worth: number): Reward =>
  reward.kind === 'coins' ? { ...reward, amount: crackReward(reward.amount, worth) } : reward;

const ROAD: Record<number, Reward[]> = {
  2: [coins(30)],
  3: [r('buddy', 1)],
  4: [workshop(1), gems(10)],
  5: [r('power', 2)],
  6: [r('boost', 20)],
  7: [gems(20)],
  8: [workshop(2), r('chest', 1)],
  9: [r('fortune', 2)],
  10: [r('hammer', 1, { hammer: 'magnet' }), gems(10)],
  11: [coins(100)],
  12: [r('fever', 1), gems(10)],
  13: [workshop(3), gems(25)],
  14: [r('buddy', 2)],
  15: [r('chest', 2)],
  16: [r('power', 3)],
  17: [gems(30)],
  18: [r('boost', 40)],
  19: [workshop(4), gems(30)],
  20: [r('hammer', 1, { hammer: 'guard' }), r('chest', 1)],
  21: [coins(150)],
  22: [r('fortune', 3)],
  23: [r('chest', 2)],
  24: [gems(40)],
  25: [workshop(5), gems(50)],
  26: [r('power', 3)],
  27: [r('boost', 50)],
  28: [r('buddy', 2)],
  29: [coins(200)],
  30: [r('hammer', 1, { hammer: 'prism' }), r('chest', 2)],
  31: [gems(50)],
  32: [r('power', 4)],
  33: [r('chest', 3)],
  34: [coins(250)],
  35: [r('hammer', 1, { hammer: 'lucky' }), gems(30)],
  36: [r('fortune', 4)],
  37: [r('boost', 80)],
  38: [gems(80)],
  39: [r('chest', 4)],
  40: [r('hammer', 1, { hammer: 'cosmic' }), gems(100)],
  // v4: the road runs on to 60. Ranks 10 to 12 (45, 50, 55) and the last step are the big ones.
  41: [coins(220), gems(30)],
  42: [r('power', 4)],
  43: [r('chest', 3)],
  44: [gems(80)],
  45: [r('chest', 4), gems(100), r('boost', 60)],
  46: [coins(230), gems(30)],
  47: [r('boost', 100)],
  48: [r('power', 5)],
  49: [gems(100)],
  50: [r('chest', 5), gems(150), r('fever', 1)],
  51: [coins(240), gems(30)],
  52: [r('fever', 1), gems(60)],
  53: [r('power', 5)],
  54: [r('chest', 4)],
  55: [r('chest', 6), gems(200), r('boost', 100)],
  56: [coins(240), gems(40)],
  57: [gems(150)],
  58: [r('power', 6)],
  59: [r('chest', 5)],
  60: [r('chest', 10), gems(500), coins(250)],
};

/** Rewards for reaching an artisan level. The road ends at level 60; Mastery Stars take over from there. */
export function levelRewards(level: number, worth: number = worthSource()): Reward[] {
  if (level < 2 || level > ROAD_MAX_LEVEL) return [];
  return ROAD[level]!.map((x) => priced(x, worth));
}

// ---------- Goals ----------
interface Template {
  type: GoalType;
  /** Target and reward the first time round. */
  target: number;
  gems?: number;
  coinCracks?: number;
  /** Added to the target and to the gems for each of goalSteps(). */
  grow?: number;
  gemGrow?: number;
  /** The target stops here. */
  most?: number;
}

/**
 * Goals grow for this many laps of CYCLE, about five hours: one step a lap for the first three, then a
 * third of a step. That follows what a player gains in the time (wider Perfect zones, more rares, dearer
 * rocks), so a goal stays one to three minutes of cracking.
 */
export const GOAL_LAPS = 12;
const goalSteps = (lap: number): number => Math.min(3, lap) + Math.max(0, Math.min(GOAL_LAPS, lap) - 3) / 3;

/**
 * A goal on the board remembers its target, and a coin goal also what a crack was worth when it was handed
 * out, so neither a richer player nor a new goal table moves it.
 */
export type PinnedGoal = GoalState & { worth?: number; target?: number };

/** From this lap on "Buy an upgrade" asks for one, not two. */
const UPGRADE_GOAL_EASES = 3;

const FIRST: Template[] = [
  { type: 'crack', target: 5, coinCracks: 30 },
  { type: 'perfect', target: 3, gems: 5 },
  { type: 'upgrade', target: 1, gems: 5 },
];
const CYCLE: Template[] = [
  { type: 'rare', target: 3, grow: 2, gems: 3, gemGrow: 1 },
  { type: 'streak', target: 3, grow: 1, most: 8, gems: 2, gemGrow: 0.5 }, // reached in seconds, so it pays little more
  { type: 'crack', target: 20, grow: 5, coinCracks: 40 },
  { type: 'upgrade', target: 2, gems: 2, gemGrow: 1 },
  { type: 'jackpot', target: 2, grow: 2, gems: 4, gemGrow: 1 },
  { type: 'mega', target: 1, grow: 0.5, gems: 3, gemGrow: 1 },
  { type: 'perfect', target: 10, grow: 7, gems: 3, gemGrow: 1 },
  { type: 'fever', target: 1, grow: 0.4, gems: 3, gemGrow: 1 },
  { type: 'coins', target: 150, grow: 150, gems: 2, gemGrow: 1 }, // the target is in cracks
  { type: 'recut', target: 1, grow: 0.17, gems: 4, gemGrow: 1 },
  { type: 'streak', target: 5, grow: 1, most: 8, gems: 5, gemGrow: 0.5 },
  { type: 'crack', target: 40, grow: 2, coinCracks: 60 },
];

function goalTitle(type: GoalType, n: number): string {
  switch (type) {
    case 'crack': return `Crack ${n} geodes`;
    case 'perfect': return `Land ${n} Perfect hits`;
    case 'jackpot': return n === 1 ? 'Hit a Jackpot' : `Hit ${n} Jackpots`;
    case 'rare': return `Open ${n} rare or better`;
    case 'streak': return `Reach a x${n} streak`;
    case 'upgrade': return n === 1 ? 'Buy an upgrade' : `Buy ${n} upgrades`;
    case 'mega': return n === 1 ? 'Break a Mega Geode' : `Break ${n} Mega Geodes`;
    case 'fever': return n === 1 ? 'Start Gold Fever' : `Start Gold Fever ${n} times`;
    case 'recut': return n === 1 ? 'Win a re-cut' : `Win ${n} re-cuts`;
    case 'coins': return `Earn ${n.toLocaleString('en-US')} coins`;
  }
}

const templateOf = (index: number): { t: Template; lap: number } =>
  index < FIRST.length
    ? { t: FIRST[index]!, lap: 0 }
    : { t: CYCLE[(index - FIRST.length) % CYCLE.length]!, lap: Math.floor((index - FIRST.length) / CYCLE.length) };

/**
 * Goal number `index` (0, 1, 2 ...) as handed out at `tier`. `aim` is the crack worth a coin goal's
 * target is set by (the one at hand-out), `pay` the one a coin reward is paid at (the current one).
 * `held` is the target a goal already on the board came with: it counts unless today's is lower.
 */
export function goalFor(
  index: number, tier: number, aim: number = worthSource(tier), pay: number = worthSource(), held = Infinity,
): GoalDef {
  const { t, lap } = templateOf(index);
  const steps = goalSteps(lap);
  const raw = Math.min(t.most ?? Infinity, t.target + (t.grow ?? 0) * steps);
  const count = raw < 20 ? Math.floor(raw + 1e-9) : Math.round(raw / 5) * 5;
  const target = Math.min(
    held,
    t.type === 'coins' ? crackReward(count, aim)
    // Upgrades get dearer and rarer, so this one shrinks instead.
    : t.type === 'upgrade' && lap >= UPGRADE_GOAL_EASES ? 1
    : count,
  );
  const rewards: Reward[] = t.coinCracks
    ? [priced(coins((t.coinCracks * count) / t.target), pay)]
    : [gems(Math.floor((t.gems ?? 5) + (t.gemGrow ?? 0) * steps + 1e-9))];
  return { type: t.type, target, title: goalTitle(t.type, target), rewards };
}

/**
 * The target of a goal handed out before goals carried theirs (v6 and older): counts grew for three laps and
 * then stood still. A goal finished back then must still be finished when its save is loaded today.
 */
export function targetBeforeV7(index: number, aim: number): number {
  const { t, lap } = templateOf(index);
  switch (t.type) {
    case 'coins': return crackReward(t.target * (1 + Math.min(3, lap)), aim);
    case 'streak': return Math.min(8, t.target + lap);
    case 'mega': case 'fever': case 'recut': return t.target + Math.min(2, lap);
    case 'upgrade': return t.target;
    default: return t.target * (1 + Math.min(3, lap));
  }
}

// ---------- Chest ----------
/** Three rewards. `rolls` are three numbers in [0,1). */
export function chestRewards(
  tier: number, rolls: [number, number, number], worth: number = worthSource(tier),
): Reward[] {
  // Ten equal slots: a big gem find is the rare prize (one chest in ten).
  const boost = r('boost', 15);
  const bonus: Reward[] = [boost, boost, boost, boost, gems(8), gems(8), gems(8), r('fever', 1), r('fever', 1), gems(12)];
  return [
    priced(coins(40 + 40 * rolls[0]), worth),
    gems(3 + Math.floor(rolls[1] * 6)),
    bonus[Math.min(bonus.length - 1, Math.floor(rolls[2] * bonus.length))]!,
  ];
}

// ---------- Daily gift ----------
/** day is 1..7. */
export function dailyRewards(day: number, tier: number, worth: number = worthSource(tier)): Reward[] {
  const week: Reward[][] = [
    [priced(coins(50), worth)],
    [gems(10)],
    [r('boost', 30)],
    [gems(15)],
    [r('chest', 1)],
    [r('power', 2)],
    [gems(40), r('chest', 1)],
  ];
  return week[(Math.max(1, day) - 1) % 7]!;
}

// ---------- Words ----------
/** Short player-facing name of a reward, the same everywhere in the UI. */
export function rewardLabel(x: Reward): string {
  const n = x.amount.toLocaleString('en-US');
  switch (x.kind) {
    case 'coins': return `${n} coins`;
    case 'gems': return `${n} gems`;
    case 'power': return `+${n} Power`;
    case 'fortune': return `+${n} Fortune`;
    case 'buddy': return x.amount === 1 ? 'Buddy level' : `+${n} Buddy levels`;
    case 'boost': return `2x coins, ${n} cracks`;
    case 'chest': return x.amount === 1 ? 'Geode chest' : `${n} geode chests`;
    case 'hammer': return getHammer(x.hammer!).name;
    case 'fever': return 'Gold Fever';
    case 'workshop': return ERAS[x.era ?? 0]!.name;
    case 'keys': return x.amount === 1 ? 'Vault key' : `${n} vault keys`;
    case 'skin': return skinById(x.skin ?? '')?.name ?? 'Hammer skin';
  }
}

// ---------- Plain-language upgrade and buddy text ----------
export const UPGRADE_INFO = {
  hammer: { name: 'Power', tagline: 'Every crack pays more', effect: 'Coins per crack' },
  luck: { name: 'Fortune', tagline: 'More rare geodes', effect: 'Rare chance' },
  chisel: { name: 'Buddy', tagline: 'Chips rocks for a bonus', effect: 'Chips every' },
} as const;

export const BUDDY_FORMS = [
  { form: 0, level: 1, name: 'Pip the Cogling' },
  { form: 1, level: 5, name: 'Sprocket' },
  { form: 2, level: 10, name: 'Brass Golem' },
  { form: 3, level: 15, name: 'Crystal Sprite' },
  { form: 4, level: 20, name: 'Star Automaton' },
] as const;
