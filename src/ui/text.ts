/** Plain-language words and numbers for upgrades, ranks and rewards. */
import { benchArt, goldRockIcon, pipEggIcon, placeEggIcon, spriteHtml } from './art';
import { eggPicture } from './egg';
import { getHammer } from '../data/catalog';
import { V4_RANKS } from '../data/ranks';
import { rewardLabel, UPGRADE_INFO } from '../data/rewards';
import {
  BOOST_MULT, crackWorth, buddyChipMax, buddyFullBonus, HAMMER_LOOK_LEVELS, MILESTONE_EVERY, MILESTONE_GEMS,
  masteryStars, nextMilestone, POWER_SURGE_EVERY, POWER_SURGE_MULT, rarePercent, rewardCoins,
  upgradeCap,
} from '../game/balance';
import { spriteUrl } from '../render/sprites';
import { formatNum } from '../shared/theme';
import type { Engine, Reward, UpgradeKind } from '../shared/types';
import {
  boostIcon, buddyIcon, chestIcon, cloverIcon, coinIcon, gemIcon, hammerIcon, hammersIcon, keyIcon, workshopIcon,
} from './icons';

export const UPGRADE_KINDS: UpgradeKind[] = ['hammer', 'luck', 'chisel'];

export const UPGRADE_LOOK: Record<UpgradeKind, { icon: () => string; hue: string; deep: string; burst: string[] }> = {
  hammer: { icon: hammerIcon, hue: '#FF8A4C', deep: '#C2461C', burst: ['#FF9A4D', '#FFD23F', '#FFF4DC'] },
  luck: { icon: cloverIcon, hue: '#3FCB7C', deep: '#137A50', burst: ['#7CF29C', '#FFD23F', '#FFF4DC'] },
  chisel: { icon: buddyIcon, hue: '#48B4F5', deep: '#1D62B8', burst: ['#5CC8FF', '#F2C14E', '#FFF4DC'] },
};

export const upgradeLevel = (engine: Engine, kind: UpgradeKind): number => {
  const s = engine.state();
  return kind === 'hammer' ? s.hammerLevel : kind === 'luck' ? s.luckLevel : s.chiselLevel;
};

/** At the highest level this artisan rank allows. */
export const atLimit = (engine: Engine, kind: UpgradeKind): boolean => upgradeLevel(engine, kind) >= engine.upgradeLimit(kind).cap;

/** "34 / 55"; the sign for "no maximum" once Power's cap is gone. Rewards can lift a level past its cap: "22, highest". */
export const levelOfMax = (engine: Engine, kind: UpgradeKind): string => {
  const { cap } = engine.upgradeLimit(kind);
  const level = upgradeLevel(engine, kind);
  return level > cap ? `${level}, highest` : `${level} / ${Number.isFinite(cap) ? cap : '\u221e'}`;
};

/** What a plain rock pays at a place, as the engine pays it: an older place takes its share of the newest one. */
export function rockPays(engine: Engine, tier: number, hammerLevel = engine.state().hammerLevel): number {
  const { tierCracks, unlockedTier } = engine.state();
  const stars = (t: number): number => masteryStars(tierCracks[t - 1] ?? 0);
  return crackWorth({
    tier, hammerLevel, stars: stars(tier), globalMult: engine.coinMultiplier(), best: { tier: unlockedTier, stars: stars(unlockedTier) },
  });
}

/** The same for the place the player stands in, at any Power. */
export const coinsPerCrack = (engine: Engine, hammerLevel: number): number => rockPays(engine, engine.state().selectedTier, hammerLevel);

export const secondsText = (v: number): string => `${Number(v.toFixed(2))}s`;
export const bonusText = (v: number): string => `+${Math.round(v * 100)}%`;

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
  /** What the next purchase adds. */
  gain: string;
  /** What the purchase that reached this level added: said out loud, in big letters. */
  bought: string;
  /** The level `next` belongs to, where one level alone adds nothing. */
  later?: number;
}

/**
 * The first Power above this one that pays more. Pay is rounded to three figures (niceCoins), and late in the game a
 * single level can be too small to move them: then the level after it does.
 */
export function growsAt(engine: Engine, level: number): number {
  const now = formatNum(coinsPerCrack(engine, level));
  let at = level + 1;
  while (at < level + 10 && formatNum(coinsPerCrack(engine, at)) === now) at++;
  return at;
}

export function upgradeText(engine: Engine, kind: UpgradeKind): UpgradeText {
  const level = upgradeLevel(engine, kind);
  const s = engine.state();
  const maxed = atLimit(engine, kind);
  const cap = upgradeCap(kind);
  const milestone = Math.min(cap, nextMilestone(level));
  // a cap between milestones (Fortune's) is the last step: it fills as the cap closes in
  const lastStretch = nextMilestone(level) > cap;
  const pips = Math.max(0, lastStretch ? MILESTONE_EVERY - (cap - level) : level - (nextMilestone(level) - MILESTONE_EVERY));
  const base = { name: UPGRADE_INFO[kind].name, level, pips, milestone, unlockAt: milestone };
  if (kind === 'hammer') {
    const now = coinsPerCrack(engine, level);
    const grows = growsAt(engine, level);
    const next = coinsPerCrack(engine, grows);
    const before = coinsPerCrack(engine, Math.max(1, level - 1));
    const look = HAMMER_LOOK_LEVELS.find((l) => l.level === milestone);
    return {
      ...base,
      effect: maxed || grows === level + 1 ? 'Coins per crack' : `At level ${grows}`,
      now: formatNum(now),
      next: maxed ? null : formatNum(next),
      unlock: maxed ? 'Max for now' : look ? look.name : milestone % POWER_SURGE_EVERY === 0 ? `Pay ×${POWER_SURGE_MULT}` : `+${MILESTONE_GEMS} gems`,
      later: maxed || grows === level + 1 ? undefined : grows,
      gain: maxed ? 'Maxed for your level' : `+${formatNum(next - now)} coins ${grows === level + 1 ? 'a crack' : `at level ${grows}`}`,
      bought: now > before ? `+${formatNum(now - before)} coins per crack` : `${formatNum(now)} coins per crack`,
    };
  }
  if (kind === 'luck') {
    const percent = (l: number): number => rarePercent(l, s.equippedHammer);
    const now = percent(level);
    const next = percent(level + 1);
    return {
      ...base,
      effect: 'Rare geodes',
      now: `${now}%`,
      next: maxed ? null : `${next}%`,
      unlock: maxed ? 'Fully lucky' : lastStretch ? 'Max luck' : `+${MILESTONE_GEMS} gems`,
      gain: maxed ? 'As lucky as it gets' : `+${next - now}% rare geodes`,
      bought: `+${now - percent(Math.max(1, level - 1))}% rare geodes`,
    };
  }
  if (level === 0) {
    return {
      ...base, effect: 'Bonus pay', now: 'Off', next: bonusText(buddyFullBonus(1)), unlock: s.buddies.lead ? '3 chips a rock' : 'Meet Pip',
      gain: s.buddies.lead ? 'Your buddy chips rocks for you' : 'Pip chips rocks for you', bought: '',
    };
  }
  const full = buddyFullBonus(level);
  const moreChips = buddyChipMax(level) > buddyChipMax(level - 1);
  // New friends come out of eggs. Only Pip ever came with a level: the first one, when nobody was there yet.
  const pipCame = level === 1 && s.buddies.lead === 'pip' && s.buddies.owned.pip?.rocks === 0;
  return {
    ...base,
    effect: 'Chip bonus',
    now: bonusText(full),
    next: maxed ? null : bonusText(buddyFullBonus(level + 1)),
    unlock: maxed ? 'Best chip bonus' : `+${MILESTONE_GEMS} gems`,
    gain: maxed ? 'Best chip bonus' : `Chip bonus ${bonusText(buddyFullBonus(level + 1))}`,
    bought: pipCame ? 'Pip joins you!' : level > 1 && moreChips ? '+1 chip per rock!' : `Chip bonus ${bonusText(full)}`,
  };
}

// ---------- Fortune's odds ----------

export const percentText = (v: number): string => `${v >= 0.1 ? Math.round(v * 100) : Number((v * 100).toFixed(v >= 0.01 ? 1 : 2))}%`;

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
  { level: 40, name: 'Cosmic Legend', hue: '#8BF5FF', deep: '#0C2F72' },
  ...V4_RANKS.map((r): Rank => ({ ...r })),
];

export const rankFor = (level: number): Rank => {
  let r = RANKS[0]!;
  for (const x of RANKS) if (level >= x.level) r = x;
  return r;
};

/** The rendered badge for a level's rank, once that art exists. */
export const rankArt = (level: number): string | undefined => spriteUrl(`rank/${RANKS.indexOf(rankFor(level)) + 1}`);

/** A rank medal with the level on it: the rendered badge, or a drawn hexagon until then. */
export function rankEmblem(level: number, cls = '', showLevel = true): string {
  const r = rankFor(level);
  const tiers = RANKS.indexOf(r);
  const art = rankArt(level);
  const number = showLevel ? `<b>${level}</b>` : '';
  if (art) return `<span class="emblem has-art ${cls}" style="--hue:${r.hue};--deep:${r.deep}"><img class="ico" alt="" src="${art}">${number}</span>`;
  return `<span class="emblem ${cls}" style="--hue:${r.hue};--deep:${r.deep}">
    <svg class="ico" viewBox="0 0 48 52" aria-hidden="true" focusable="false">
      <path d="M24 2l20 11.500v25L24 50 4 38.500v-25z" fill="var(--deep)" stroke="#1E1B2E" stroke-width="2.8" stroke-linejoin="round"/>
      <path d="M24 7l15.500 9v20L24 45 8.500 36V16z" fill="var(--hue)" stroke="#1E1B2E" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M24 7l15.500 9L24 26 8.500 16z" fill="#fff" opacity="0.38"/>
      ${tiers >= 4 ? '<path d="M24 1l3 5.500h-6zM45 38l-6 .5 3-5.500zM3 38l6 .5-3-5.500z" fill="#FFF4DC" stroke="#1E1B2E" stroke-width="1.4" stroke-linejoin="round"/>' : ''}
    </svg>${number}</span>`;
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
  keys: '#F0C24A', skin: '#FF7FB0', egg: '#E8C48C', forge: '#FF8A4C',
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
      return x.amount === 1 ? { icon: pipEggIcon(), short: 'Egg', label: rewardLabel(x), hue: HUES.egg }
        : { icon: buddyIcon(), short: `+${x.amount} Buddy`, label: rewardLabel(x), hue };
    case 'boost':
      return { icon: boostIcon(), short: `${BOOST_MULT}x · ${x.amount}`, label: rewardLabel(x), hue };
    case 'chest':
      return { icon: chestIcon(), short: x.amount === 1 ? 'Chest' : `${x.amount} chests`, label: rewardLabel(x), hue };
    case 'hammer':
      return { icon: hammersIcon(), short: 'Hammer', label: getHammer(x.hammer!).name, hue: getHammer(x.hammer!).accent };
    case 'fever':
      return { icon: goldRockIcon(), short: 'Fever', label: rewardLabel(x), hue };
    case 'workshop':
      return { icon: spriteHtml(benchArt(x.era ?? 0), 'ico', workshopIcon()), short: 'New bench', label: rewardLabel(x), hue };
    case 'keys':
      return { icon: keyIcon(), short: x.amount === 1 ? '1 key' : `${x.amount} keys`, label: rewardLabel(x), hue };
    case 'skin':
      return { icon: hammersIcon(), short: 'Skin', label: rewardLabel(x), hue };
    case 'egg':
      return { icon: x.epic ? spriteHtml('nest/egg_epic', 'ico', eggPicture('EPIC', 'ico')) : placeEggIcon(), short: x.epic ? 'Epic egg' : 'Egg', label: rewardLabel(x), hue: x.epic ? '#C98BFF' : hue };
    case 'forge':
      return { icon: hammerIcon(), short: 'Forge', label: rewardLabel(x), hue };
  }
}
