/** Level Road, goals, chests and daily gifts. Pure data and pure functions; owned by the lead. */
import type { GoalDef, GoalType, Reward } from '../shared/types';
import { niceCoins, ROAD_MAX_LEVEL } from '../game/balance';
import { ERAS, getHammer, getTier } from './catalog';

const r = (kind: Reward['kind'], amount = 1, extra: Partial<Reward> = {}): Reward => ({ kind, amount, ...extra });
const gems = (n: number): Reward => r('gems', n);
const coins = (n: number): Reward => r('coins', n);
const workshop = (era: number): Reward => r('workshop', 1, { era });

const ROAD: Record<number, Reward[]> = {
  2: [coins(100)],
  3: [r('buddy', 1)],
  4: [workshop(1), gems(10)],
  5: [r('power', 2)],
  6: [r('boost', 20)],
  7: [gems(20)],
  8: [workshop(2), r('chest', 1)],
  9: [r('fortune', 2)],
  10: [r('hammer', 1, { hammer: 'magnet' }), gems(10)],
  11: [coins(5_000)],
  12: [r('fever', 1), gems(10)],
  13: [workshop(3), gems(25)],
  14: [r('buddy', 2)],
  15: [r('chest', 2)],
  16: [r('power', 3)],
  17: [gems(30)],
  18: [r('boost', 40)],
  19: [workshop(4), gems(30)],
  20: [r('hammer', 1, { hammer: 'guard' }), r('chest', 1)],
  21: [coins(50_000)],
  22: [r('fortune', 3)],
  23: [r('chest', 2)],
  24: [gems(40)],
  25: [workshop(5), gems(50)],
  26: [r('power', 3)],
  27: [r('boost', 50)],
  28: [r('buddy', 2)],
  29: [coins(250_000)],
  30: [r('hammer', 1, { hammer: 'prism' }), r('chest', 2)],
  31: [gems(50)],
  32: [r('power', 4)],
  33: [r('chest', 3)],
  34: [coins(1_000_000)],
  35: [r('hammer', 1, { hammer: 'lucky' }), gems(30)],
  36: [r('fortune', 4)],
  37: [r('boost', 80)],
  38: [gems(80)],
  39: [r('chest', 4)],
  40: [r('hammer', 1, { hammer: 'cosmic' }), gems(100)],
};

/** Rewards for reaching an artisan level. Past the end of the road: a steady gem gift. */
export function levelRewards(level: number): Reward[] {
  if (level < 2) return [];
  if (level > ROAD_MAX_LEVEL) return level % 5 === 0 ? [r('chest', 2), gems(30)] : [gems(20)];
  return ROAD[level]!;
}

// ---------- Goals ----------
interface Template { type: GoalType; target: number; gems?: number; coinCracks?: number }

const FIRST: Template[] = [
  { type: 'crack', target: 5, coinCracks: 20 },
  { type: 'perfect', target: 3, gems: 5 },
  { type: 'upgrade', target: 1, gems: 5 },
];
const CYCLE: Template[] = [
  { type: 'rare', target: 2, gems: 8 },
  { type: 'streak', target: 3, gems: 8 },
  { type: 'crack', target: 20, coinCracks: 40 },
  { type: 'upgrade', target: 3, gems: 6 },
  { type: 'jackpot', target: 1, gems: 10 },
  { type: 'mega', target: 1, gems: 10 },
  { type: 'perfect', target: 8, gems: 10 },
  { type: 'fever', target: 1, gems: 10 },
  { type: 'coins', target: 100, gems: 8 },
  { type: 'recut', target: 1, gems: 10 },
  { type: 'streak', target: 5, gems: 15 },
  { type: 'crack', target: 40, coinCracks: 60 },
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

/** Goal number `index` (0, 1, 2 ...) as handed out at `tier`. Deterministic. */
export function goalFor(index: number, tier: number): GoalDef {
  const lap = index < FIRST.length ? 0 : Math.floor((index - FIRST.length) / CYCLE.length);
  const t = index < FIRST.length ? FIRST[index]! : CYCLE[(index - FIRST.length) % CYCLE.length]!;
  const base = getTier(tier).baseValue;
  // Streak targets stay reachable; counts grow each lap.
  const target =
    t.type === 'coins' ? niceCoins(base * 100 * (1 + lap))
    : t.type === 'streak' ? Math.min(8, t.target + lap)
    : t.type === 'mega' || t.type === 'fever' || t.type === 'recut' ? t.target + Math.min(2, lap)
    : t.target * (1 + Math.min(3, lap));
  const rewards: Reward[] = t.coinCracks ? [coins(niceCoins(base * t.coinCracks))] : [gems((t.gems ?? 5) + lap * 2)];
  return { type: t.type, target, title: goalTitle(t.type, target), rewards };
}

// ---------- Chest ----------
/** Three rewards. `rolls` are three numbers in [0,1). */
export function chestRewards(tier: number, rolls: [number, number, number]): Reward[] {
  const base = getTier(tier).baseValue;
  const bonus: Reward[] = [r('boost', 20), r('power', 1), r('fortune', 1), r('fever', 1), gems(20)];
  return [
    coins(niceCoins(base * (30 + 40 * rolls[0]))),
    gems(5 + Math.floor(rolls[1] * 8)),
    bonus[Math.min(bonus.length - 1, Math.floor(rolls[2] * bonus.length))]!,
  ];
}

// ---------- Daily gift ----------
/** day is 1..7. */
export function dailyRewards(day: number, tier: number): Reward[] {
  const base = getTier(tier).baseValue;
  const week: Reward[][] = [
    [coins(niceCoins(base * 50))],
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
  }
}

// ---------- Plain-language upgrade and buddy text ----------
export const UPGRADE_INFO = {
  hammer: { name: 'Power', tagline: 'Every crack pays more', effect: 'Coins per crack' },
  luck: { name: 'Fortune', tagline: 'More rare geodes', effect: 'Rare chance' },
  chisel: { name: 'Buddy', tagline: 'Cracks geodes for you', effect: 'Cracks every' },
} as const;

export const BUDDY_FORMS = [
  { form: 0, level: 1, name: 'Pip the Cogling' },
  { form: 1, level: 5, name: 'Sprocket' },
  { form: 2, level: 10, name: 'Brass Golem' },
  { form: 3, level: 15, name: 'Crystal Sprite' },
  { form: 4, level: 20, name: 'Star Automaton' },
] as const;
