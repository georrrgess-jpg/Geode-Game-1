/** Level Road, goals, chests and daily gifts. Pure data and pure functions; owned by the lead. */
import type { GoalDef, GoalState, GoalType, Reward } from '../shared/types';
import { crackReward, ROAD_MAX_LEVEL } from '../game/balance';
import { ERAS, getHammer, getTier } from './catalog';
import { skinById } from '../vault/catalog';
import { KEY_REWARD } from '../vault/types';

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

/** Coins worth this many plain cracks at a place, as a prize. */
export const crackCoins = (cracks: number, tier?: number): Reward => priced(coins(cracks), worthSource(tier));

/** Rewards for reaching an artisan level: a vault key with every even one. The road ends at level 60; Mastery Stars take over from there. */
export function levelRewards(level: number, worth: number = worthSource()): Reward[] {
  if (level < 2 || level > ROAD_MAX_LEVEL) return [];
  const prizes = ROAD[level]!.map((x) => priced(x, worth));
  return level % 2 === 0 ? [...prizes, r('keys', KEY_REWARD.road)] : prizes;
}

// ---------- Goals ----------
interface Template {
  type: GoalType;
  /** Target and reward the first time round. */
  target: number;
  /** The target the first time round before version 8, where it was another, and what version 7 added to it a step. */
  old?: number;
  oldGrow?: number;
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
 * rocks), so a goal takes about as long late in the game as early.
 */
/** The level whose reward on the road is this hammer, or null: the shop has to say so before it takes gems for it. */
export const freeHammerLevel = (id: string): number | null => {
  const at = Object.keys(ROAD).find((level) => ROAD[+level]!.some((x) => x.hammer === id));
  return at === undefined ? null : +at;
};

export const GOAL_LAPS = 12;
const goalSteps = (lap: number): number => Math.min(3, lap) + Math.max(0, Math.min(GOAL_LAPS, lap) - 3) / 3;

/**
 * A goal on the board remembers its target, and a coin goal also what a crack was worth when it was handed
 * out, so neither a richer player nor a new goal table moves it.
 */
export type PinnedGoal = GoalState & { worth?: number; target?: number };

/** From this lap on "Buy upgrades" asks for fewer. */
const UPGRADE_GOAL_EASES = 3;

const FIRST: Template[] = [
  { type: 'crack', target: 5, coinCracks: 30 },
  { type: 'perfect', target: 3, gems: 5 },
  { type: 'upgrade', target: 1, gems: 5 },
];
/**
 * Since version 8 these ask for about 2.5 times as much and pay that much more in gems: fewer goals, each worth more.
 * They grow more slowly than that and pay fewer coins: three slow ones side by side would leave long minutes
 * without a prize, and richer ones would open the places and fill the hammer rack early. `old` is the target
 * from before, for the saves of then. The gems grow fast from lap to lap: a hammer that is owned already is forged
 * by the level road now instead of paid out in gems, and the last hammers of the shop come on time through these.
 */
const CYCLE: Template[] = [
  { type: 'rare', old: 3, oldGrow: 2, target: 7.5, grow: 3.2, gems: 6.6, gemGrow: 6 },
  // stops at fifteen: longer ones are for the streak ladder, whose prizes nobody has to reach
  { type: 'streak', old: 3, oldGrow: 1, target: 7.5, grow: 1.6, most: 15, gems: 4.4, gemGrow: 3 },
  { type: 'crack', old: 20, oldGrow: 5, target: 40, grow: 5, coinCracks: 62 },
  { type: 'upgrade', old: 2, target: 5, gems: 4.4, gemGrow: 6 },
  { type: 'jackpot', old: 2, oldGrow: 2, target: 5, grow: 3.2, gems: 8.8, gemGrow: 6 },
  { type: 'mega', old: 1, oldGrow: 0.5, target: 2, grow: 0.8, gems: 6.6, gemGrow: 6 },
  { type: 'perfect', old: 10, oldGrow: 7, target: 25, grow: 11.2, gems: 6.6, gemGrow: 6 },
  { type: 'fever', old: 1, oldGrow: 0.4, target: 2.5, grow: 0.4, gems: 6.6, gemGrow: 6 },
  { type: 'coins', old: 150, oldGrow: 150, target: 375, grow: 240, gems: 4.4, gemGrow: 6 }, // the target is in cracks
  { type: 'recut', old: 1, oldGrow: 0.17, target: 2.5, grow: 0.17, gems: 8.8, gemGrow: 6 },
  { type: 'streak', old: 5, oldGrow: 1, target: 12.5, grow: 1.6, most: 15, gems: 11, gemGrow: 3 },
  { type: 'crack', old: 40, oldGrow: 2, target: 75, grow: 2, coinCracks: 69.7 },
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

const roundCount = (raw: number): number => (raw < 20 ? Math.floor(raw + 1e-9) : Math.round(raw / 5) * 5);

/**
 * Every fifth goal is a big one, once the first ten minutes with their own goals are over: a medal, a scene, taken by hand.
 * It pays what any goal pays. Shifting pay from the small ones to it moved places and idle minutes out of the pacing windows.
 */
export const isBigGoal = (index: number): boolean => index >= 12 && index % 5 === 2;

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
  const count = roundCount(Math.min(t.most ?? Infinity, t.target + (t.grow ?? 0) * steps));
  const target = Math.min(
    held,
    t.type === 'coins' ? crackReward(count, aim)
    // Upgrades get dearer and rarer, so this one shrinks instead.
    : t.type === 'upgrade' && lap >= UPGRADE_GOAL_EASES ? 4
    : count,
  );
  const rewards: Reward[] = t.coinCracks
    ? [priced(coins((t.coinCracks * count) / t.target), pay)]
    : [gems(Math.floor((t.gems ?? 5) + (t.gemGrow ?? 0) * steps + 1e-9))];
  return { type: t.type, target, title: goalTitle(t.type, target), rewards, ...(isBigGoal(index) && { big: true }) };
}

/** The table of version 7. */
function targetInV7(index: number, aim: number): number {
  const { t, lap } = templateOf(index);
  const raw = (t.old ?? t.target) + (t.oldGrow ?? 0) * goalSteps(lap);
  const count = roundCount(t.type === 'streak' ? Math.min(8, raw) : raw);
  return t.type === 'coins' ? crackReward(count, aim) : t.type === 'upgrade' && lap >= UPGRADE_GOAL_EASES ? 1 : count;
}

/**
 * The target of a goal that was saved without one. Version 7 left it out where it was that of its own table, version 6
 * never wrote it. Nobody can tell which it was, so the lower one counts: a goal finished then is finished today.
 */
export const targetBeforeV8 = (index: number, aim: number): number => Math.min(targetInV7(index, aim), targetBeforeV7(index, aim));

/** Version 6 and older: counts grew for three laps and then stood still. */
export function targetBeforeV7(index: number, aim: number): number {
  const { t, lap } = templateOf(index);
  const target = t.old ?? t.target;
  switch (t.type) {
    case 'coins': return crackReward(target * (1 + Math.min(3, lap)), aim);
    case 'streak': return Math.min(8, target + lap);
    case 'mega': case 'fever': case 'recut': return target + Math.min(2, lap);
    case 'upgrade': return target;
    default: return target * (1 + Math.min(3, lap));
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
    // the road's only single one is the first: it brings the egg
    case 'buddy': return x.amount === 1 ? "Pip's egg" : `+${n} Buddy levels`;
    case 'boost': return `2x coins, ${n} cracks`;
    case 'chest': return x.amount === 1 ? 'Geode chest' : `${n} geode chests`;
    case 'hammer': return getHammer(x.hammer!).name;
    case 'fever': return 'Gold Fever';
    case 'workshop': return `New bench${ERAS[x.era ?? 0] ? `: ${ERAS[x.era ?? 0]!.name}` : ''}`;
    case 'keys': return x.amount === 1 ? 'Vault key' : `${n} vault keys`;
    case 'skin': return skinById(x.skin ?? '')?.name ?? 'Hammer skin';
    case 'egg': return x.epic ? 'Epic egg for your nest' : 'Egg for your nest';
    case 'forge': return 'Free forge step';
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
  { form: 2, level: 10, name: 'Moss Golem' },
  { form: 3, level: 15, name: 'Crystal Sprite' },
  { form: 4, level: 20, name: 'Star Automaton' },
] as const;
