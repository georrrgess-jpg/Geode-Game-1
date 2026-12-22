/** Plain-language words and numbers for upgrades, ranks and rewards. */
import { getHammer, getTier } from '../data/catalog';
import { BUDDY_FORMS, rewardLabel, UPGRADE_INFO } from '../data/rewards';
import {
  BOOST_MULT, buddyCount, chiselInterval, HAMMER_LOOK_LEVELS, hammerValueMult, MILESTONE_EVERY, MILESTONE_GEMS, masteryMult,
  masteryStars, nextMilestone, niceCoins, offlineCapHours, rarePercent, rarityOdds, rewardCoins,
} from '../game/balance';
import { formatNum } from '../shared/theme';
import type { Engine, Reward, UpgradeKind } from '../shared/types';
import {
  boostIcon, buddyIcon, chestIcon, cloverIcon, coinIcon, flameIcon, gemIcon, hammerIcon, hammersIcon, workshopIcon,
} from './icons';

export const UPGRADE_KINDS: UpgradeKind[] = ['hammer', 'luck', 'chisel'];

export const UPGRADE_LOOK: Record<UpgradeKind, { icon: () => string; hue: string; deep: string; burst: string[] }> = {
  hammer: { icon: hammerIcon, hue: '#FF8A4C', deep: '#C2461C', burst: ['#FF9A4D', '#FFD23F', '#FFF4DC'] },
  luck: { icon: cloverIcon, hue: '#3FCB7C', deep: '#137A50', burst: ['#7CF29C', '#FFD23F', '#FFF4DC'] },
  chisel: { icon: buddyIcon, hue: '#48B4F5', deep: '#1D62B8', burst: ['#5CC8FF', '#F2C14E', '#FFF4DC'] },
};

/** Past this level a buddy gains nothing new: top speed, all friends, final form. */
export const BUDDY_MAX = BUDDY_FORMS[BUDDY_FORMS.length - 1]!.level;

/** The buddy level that brings the second helper (usually between two milestones). */
const SECOND_BUDDY = Array.from({ length: BUDDY_MAX }, (_, i) => i + 1).find((l) => buddyCount(l) > 1) ?? BUDDY_MAX;

export const upgradeLevel = (engine: Engine, kind: UpgradeKind): number => {
  const s = engine.state();
  return kind === 'hammer' ? s.hammerLevel : kind === 'luck' ? s.luckLevel : s.chiselLevel;
};

export const isMaxed = (kind: UpgradeKind, level: number): boolean => kind === 'chisel' && level >= BUDDY_MAX;

export function coinsPerCrack(engine: Engine, hammerLevel: number): number {
  const s = engine.state();
  const stars = masteryStars(s.tierCracks[s.selectedTier - 1] ?? 0);
  return Math.max(
    1,
    niceCoins(getTier(s.selectedTier).baseValue * hammerValueMult(hammerLevel) * masteryMult(stars) * engine.coinMultiplier()),
  );
}

export const secondsText = (v: number): string => `${Number(v.toFixed(2))}s`;

export interface UpgradeText {
  name: string;
  level: number;
  /** What it does, in words. */
  effect: string;
  now: string;
  next: string | null;
  /** Filled pips (0..4) toward the next milestone. */
  pips: number;
  milestone: number;
  /** The next big unlock, short, and the level it arrives at (usually the milestone). */
  unlock: string;
  unlockAt: number;
  gain: string;
}

export function upgradeText(engine: Engine, kind: UpgradeKind): UpgradeText {
  const level = upgradeLevel(engine, kind);
  const s = engine.state();
  const milestone = nextMilestone(level);
  const pips = level - (milestone - MILESTONE_EVERY);
  const base = { name: UPGRADE_INFO[kind].name, level, pips, milestone, unlockAt: milestone };
  if (kind === 'hammer') {
    const now = coinsPerCrack(engine, level);
    const next = coinsPerCrack(engine, level + 1);
    const look = HAMMER_LOOK_LEVELS.find((l) => l.level === milestone);
    return {
      ...base,
      effect: 'Coins per crack',
      now: formatNum(now),
      next: formatNum(next),
      unlock: look ? look.name : `+${MILESTONE_GEMS} gems`,
      gain: `+${formatNum(Math.max(1, next - now))} coins a crack`,
    };
  }
  if (kind === 'luck') {
    let now = String(rarePercent(level, s.equippedHammer));
    let next = String(rarePercent(level + 1, s.equippedHammer));
    // late levels add less than a whole percent: show the tenth so the purchase reads as a gain
    if (now === next) {
      const exact = (l: number): string => ((1 - rarityOdds(l, s.equippedHammer).COMMON) * 100).toFixed(1);
      now = exact(level);
      next = exact(level + 1);
    }
    return {
      ...base,
      effect: 'Rare chance',
      now: `${now}%`,
      next: `${next}%`,
      unlock: `+${MILESTONE_GEMS} gems`,
      gain: 'Luckier geodes',
    };
  }
  const maxed = isMaxed(kind, level);
  const interval = chiselInterval(level);
  const after = chiselInterval(level + 1);
  const form = BUDDY_FORMS.find((f) => f.level === milestone);
  const friends = buddyCount(level + 1) > buddyCount(level) && level > 0;
  if (level === 0) {
    return { ...base, effect: 'Cracks for you', now: 'Off', next: `${secondsText(after)}`, unlock: 'Meet Pip', gain: 'Pip joins you' };
  }
  const faster = after < interval;
  const second = level < SECOND_BUDDY && milestone > SECOND_BUDDY;
  const morePocket = offlineCapHours(level + 1) > offlineCapHours(level);
  return {
    ...base,
    effect: 'Cracks every',
    now: secondsText(interval),
    next: maxed || !faster ? null : secondsText(after),
    unlock: maxed ? 'Fully grown' : second ? '2nd buddy' : form ? form.name : `+${MILESTONE_GEMS} gems`,
    unlockAt: second ? SECOND_BUDDY : milestone,
    gain: friends ? 'A new buddy joins' : faster ? 'Buddy is faster' : morePocket ? 'Longer offline' : 'Buddy level up',
  };
}

// ---------- ranks ----------
export interface Rank {
  level: number;
  name: string;
  hue: string;
  deep: string;
}

export const RANKS: Rank[] = [
  { level: 1, name: 'Pebble Picker', hue: '#C9B8A8', deep: '#76645A' },
  { level: 5, name: 'Stone Tapper', hue: '#E9A968', deep: '#8E5224' },
  { level: 10, name: 'Gem Cutter', hue: '#C3D2EA', deep: '#5C6C92' },
  { level: 15, name: 'Crystal Artisan', hue: '#FFD559', deep: '#B5720D' },
  { level: 20, name: 'Master Smith', hue: '#63E6B4', deep: '#127A62' },
  { level: 25, name: 'Geode Sage', hue: '#6CC4FF', deep: '#2055B0' },
  { level: 30, name: 'Royal Lapidary', hue: '#C98BFF', deep: '#5B23A5' },
  { level: 35, name: 'Star Forger', hue: '#FF8AB4', deep: '#A82062' },
  { level: 40, name: 'Cosmic Legend', hue: '#8BF5FF', deep: '#6A2FD0' },
];

export const rankFor = (level: number): Rank => {
  let r = RANKS[0]!;
  for (const x of RANKS) if (level >= x.level) r = x;
  return r;
};

/** A hexagonal rank medal with the level in the middle. */
export function rankEmblem(level: number, cls = '', showLevel = true): string {
  const r = rankFor(level);
  const tiers = RANKS.indexOf(r);
  return `<span class="emblem ${cls}" style="--hue:${r.hue};--deep:${r.deep}">
    <svg class="ico" viewBox="0 0 48 52" aria-hidden="true" focusable="false">
      <path d="M24 2l20 11.500v25L24 50 4 38.500v-25z" fill="var(--deep)" stroke="#1E1B2E" stroke-width="2.8" stroke-linejoin="round"/>
      <path d="M24 7l15.500 9v20L24 45 8.500 36V16z" fill="var(--hue)" stroke="#1E1B2E" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M24 7l15.500 9L24 26 8.500 16z" fill="#fff" opacity="0.38"/>
      ${tiers >= 4 ? '<path d="M24 1l3 5.500h-6zM45 38l-6 .5 3-5.500zM3 38l6 .5-3-5.500z" fill="#FFF4DC" stroke="#1E1B2E" stroke-width="1.4" stroke-linejoin="round"/>' : ''}
    </svg>${showLevel ? `<b>${level}</b>` : ''}</span>`;
}

// ---------- rewards ----------
export interface RewardTile {
  icon: string;
  /** A few characters for a small tile. */
  short: string;
  label: string;
  hue: string;
}

const HUES: Record<Reward['kind'], string> = {
  coins: '#FFC93C', gems: '#2FE6C8', power: '#FF8A4C', fortune: '#3FCB7C', buddy: '#48B4F5',
  boost: '#43A9F5', chest: '#E9A968', hammer: '#C98BFF', fever: '#FF6A3D', workshop: '#F2B8A0',
};

export function rewardTile(x: Reward, tier: number): RewardTile {
  const hue = HUES[x.kind];
  switch (x.kind) {
    case 'coins': {
      const n = rewardCoins(x.amount, tier);
      return { icon: coinIcon(), short: formatNum(n), label: rewardLabel({ ...x, amount: n }), hue };
    }
    case 'gems':
      return { icon: gemIcon(), short: formatNum(x.amount), label: rewardLabel(x), hue };
    case 'power':
      return { icon: hammerIcon(), short: `+${x.amount} Power`, label: `+${x.amount} Power ${x.amount === 1 ? 'level' : 'levels'}`, hue };
    case 'fortune':
      return { icon: cloverIcon(), short: `+${x.amount} Fortune`, label: `+${x.amount} Fortune ${x.amount === 1 ? 'level' : 'levels'}`, hue };
    case 'buddy':
      return { icon: buddyIcon(), short: `+${x.amount} Buddy`, label: rewardLabel(x), hue };
    case 'boost':
      return { icon: boostIcon(), short: `${BOOST_MULT}x · ${x.amount}`, label: rewardLabel(x), hue };
    case 'chest':
      return { icon: chestIcon(), short: x.amount === 1 ? 'Chest' : `${x.amount} chests`, label: rewardLabel(x), hue };
    case 'hammer':
      return { icon: hammersIcon(), short: 'Hammer', label: getHammer(x.hammer!).name, hue: getHammer(x.hammer!).accent };
    case 'fever':
      return { icon: flameIcon(), short: 'Fever', label: rewardLabel(x), hue };
    case 'workshop':
      return { icon: workshopIcon(), short: 'New room', label: rewardLabel(x), hue };
  }
}
