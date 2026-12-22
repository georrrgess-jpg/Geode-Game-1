/**
 * Turns game events and secret pokes into one readable sequence: impact and grade, the split,
 * then the reward and coins flying to the bank. Progression events are effects only where the
 * menus already announce them.
 */
import { getCrystal, getHammer, getTier, TIERS } from '../data/catalog';
import { drawCrystal } from './crystalArt';
import { BOOST_MULT, FEVER_PAYOUT, GOLDEN_MULT, SPAWN_TIME, streakMult } from '../game/balance';
import { BANNER_HEIGHT, BANNER_TOP, SIDE_WIDTH, type Stage } from '../shared/layout';
import { COIN_GOLD, EMBER, EMERALD, formatNum, GEM_TEAL, RARITY_COLOR } from '../shared/theme';
import type { ActiveGeode, CrackResult, GameEvent, HitGrade, Layout, Point, Rarity, SecretId } from '../shared/types';
import { clamp, rand, shade, TAU } from './fxMath';
import type { Tone } from './fxHeadline';
import type { Vfx } from './vfx';

/** What the celebrations need from the renderer. */
export interface Scene {
  vfx: Vfx;
  stage: Stage;
  layout: Layout;
  reduced: boolean;
  tier: number;
  /** 2x coins are running. */
  boost: boolean;
  /** What the last split was, for the reward that follows it. */
  last: { auto: boolean; fever: boolean; golden: boolean };
  /** News to put under the next grade word. */
  note: string;
  /** Current head position of the hammer. */
  hammerHead(): { x: number; y: number };
  spinHammer(turns: number, seconds: number): void;
  /** Every buddy on the bench does a little cheer. */
  cheer(): void;
  /** One buddy was tapped. */
  pokeBuddy(slot: number): void;
  shake(px: number): void;
  hitStop(seconds: number): void;
}

const CONFETTI = ['#FF5D73', '#FFB020', '#FFE45C', '#4BE38A', '#4FB6FF', '#B36BFF', '#FFF4DC'];
const GOLD_BITS = ['#FFF2A8', '#FFD24A', '#FFB31F', '#FFFFFF'];

/** Headline priorities: the newest of equals wins. */
const P_GRADE = 2;
const P_REWARD = 2;
const P_SPAWN = 3;
const P_EVENT = 4;

/** Where the DOM badges sit, so effects can point at them. The goal bar tops the dock. */
export function anchors(s: Scene): { chest: Point; streak: Point; goal: Point; level: Point } {
  const y = s.stage.y + BANNER_TOP + BANNER_HEIGHT / 2;
  return {
    chest: { x: SIDE_WIDTH / 2, y },
    streak: { x: s.layout.width - SIDE_WIDTH / 2, y },
    goal: { x: s.layout.width / 2, y: s.layout.height - s.layout.safeBottom + 22 },
    level: { x: 30, y: Math.max(14, s.layout.safeTop - 30) },
  };
}

/** The single spot every headline uses: above the rock, below the place banner and its news. */
export function headlineSpot(stage: Stage, width: number): { x: number; y: number; maxWidth: number } {
  // short landscape: there is no room above the rock, but plenty beside it
  if (stage.h < 300 && width > stage.h * 2) return { x: width * 0.2, y: stage.y + stage.h * 0.68, maxWidth: width * 0.32 };
  // far enough down that the news pill under the banner never covers the words
  const clear = BANNER_TOP + BANNER_HEIGHT + 34 + 34 * clamp(stage.geode.r / 96, 0.6, 1.15);
  return { x: width / 2, y: Math.max(stage.floatText.y, stage.y + clear), maxWidth: width - 28 };
}

const count = (s: Scene, n: number): number => Math.max(1, Math.round(s.reduced ? n * 0.4 : n));
const textSize = (s: Scene, size: number): number => Math.round(size * clamp(s.stage.geode.r / 96, 0.76, 1.15));

function confetti(
  s: Scene, x: number, y: number, n: number, angle = -Math.PI / 2, spread = Math.PI, colors = CONFETTI,
): void {
  for (let i = 0; i < count(s, n); i++) {
    const a = angle + rand(-spread / 2, spread / 2);
    const v = rand(150, 420);
    s.vfx.emit('confetti', x, y, {
      vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 420, drag: 1.7, size: rand(7, 12),
      life: rand(1.1, 1.8), color: colors[i % colors.length]!, vr: rand(-10, 10),
    });
  }
}

function twinkles(s: Scene, x: number, y: number, radius: number, n: number, color: string, spreadTime = 0.5): void {
  for (let i = 0; i < count(s, n); i++) {
    const a = rand(0, TAU);
    const d = Math.sqrt(Math.random()) * radius;
    s.vfx.emit('twinkle', x + Math.cos(a) * d, y + Math.sin(a) * d * 0.85, {
      size: rand(5, 12), life: rand(0.35, 0.6), delay: (i / n) * spreadTime, color, vr: rand(-4, 4),
    });
  }
}

function chips(s: Scene, x: number, y: number, n: number, color: string, speed: number, size: number): void {
  s.vfx.spray('chip', x, y, count(s, n), {
    angle: -Math.PI / 2, spread: Math.PI * 1.35, speed: [speed * 0.5, speed], g: 900, drag: 0.6,
    size, life: 0.75, color,
  });
}

function hammerSparks(s: Scene, color: string, n: number): void {
  const h = s.hammerHead();
  s.vfx.spray('spark', h.x, h.y, count(s, n), { speed: [140, 320], g: 500, drag: 2, size: 4, life: 0.55, color });
  twinkles(s, h.x, h.y, s.stage.geode.r * 0.6, 8, color, 0.45);
  s.vfx.ring(h.x, h.y, s.stage.geode.r * 0.75, color, 0.45);
}

/** Sparks arc up to a DOM badge and ring it, so the eye follows. */
function beckon(s: Scene, to: Point, color: string, n = 7): void {
  const { x, y, r } = s.stage.geode;
  s.vfx.stream(x, y - r * 0.4, to.x, to.y, count(s, n), color);
  s.vfx.ring(to.x, to.y, 52, color, 0.5, 0.55);
  s.vfx.ring(to.x, to.y, 40, '#FFF4DC', 0.45, 0.66);
}

// ---------- impacts and splits ----------

const GRADE_TEXT: Record<HitGrade, [string, Tone, number]> = {
  MISS: ['MISS', 'miss', 28],
  GOOD: ['GOOD', 'good', 31],
  PERFECT: ['PERFECT!', 'perfect', 38],
  JACKPOT: ['JACKPOT!', 'jackpot', 44],
};

const trimMult = (m: number): string => (Number.isInteger(m) ? String(m) : m.toFixed(2).replace(/0$/, ''));

export function onImpact(s: Scene, e: Extract<GameEvent, { type: 'impact' }>): void {
  const { stage, vfx } = s;
  const r = stage.geode.r;
  const shell = shade(getTier(s.tier).shell, 0.14);
  const final = e.hit >= e.hitsNeeded;

  if (e.isAuto) {
    const x = stage.geode.x - r * 0.84;
    const y = stage.geode.y + r * 0.45;
    vfx.burst(x, y, r * 0.22, '#8CFFC0');
    vfx.spray('chip', x, y, count(s, 4), {
      angle: -Math.PI * 0.75, spread: Math.PI * 0.8, speed: [80, 210], g: 800, size: 4, life: 0.55, color: shell,
    });
    return;
  }

  const { x, y } = stage.hammer.impact;
  const big = e.grade === 'PERFECT' || e.grade === 'JACKPOT';
  const burstSize = r * { MISS: 0.24, GOOD: 0.36, PERFECT: 0.5, JACKPOT: 0.62 }[e.grade];
  vfx.burst(x, y, burstSize, e.grade === 'MISS' ? '#C9C3DD' : '#FFE45C');
  chips(s, x, y, { MISS: 4, GOOD: 8, PERFECT: 12, JACKPOT: 16 }[e.grade], shell, big ? 360 : 260, r * 0.062);
  for (const side of [-1, 1]) {
    vfx.emit('dust', x + side * r * 0.35, y + 6, { vx: side * 70, drag: 3, size: r * 0.24, life: 0.45, color: '#E9D3AE' });
  }
  if (big) {
    const color = e.grade === 'JACKPOT' ? '#FFE45C' : '#5BF0A6';
    vfx.ring(x, y, r * (e.grade === 'JACKPOT' ? 1.5 : 1.1), color);
    vfx.spray('spark', x, y, count(s, e.grade === 'JACKPOT' ? 14 : 8), {
      speed: [220, 460], drag: 3.5, size: 4.5, life: 0.4, color: e.grade === 'JACKPOT' ? '#FFF3B0' : '#C8FFE2',
    });
    s.cheer();
  }

  const finale = e.isMega && final;
  s.shake(finale ? 11 : { MISS: 2, GOOD: 4, PERFECT: 6.5, JACKPOT: 9 }[e.grade]);
  if (finale || e.grade === 'JACKPOT') s.hitStop(0.06);
  else if (e.grade === 'PERFECT') s.hitStop(0.045);
  if (e.grade === 'JACKPOT') {
    vfx.flash('#FFF4B0', 0.55, 0.34);
    vfx.raysAt(s.stage.geode.x, s.stage.geode.y, r * 2.4, COIN_GOLD, 1);
    confetti(s, x, y, 22, -Math.PI / 2, Math.PI * 1.3, GOLD_BITS);
    vfx.ring(x, y, r * 2, '#FFF2A8', 0.55, 0.08);
  }

  const [text, tone, size] = GRADE_TEXT[e.grade];
  const mult = streakMult(e.streak);
  let sub = '';
  if (e.isMega && !final) sub = `${e.hitsNeeded - e.hit} more!`;
  else if (big && e.streak === 8) sub = `UNSTOPPABLE!  x${trimMult(mult)}`;
  else if (big && e.streak === 5) sub = `ON FIRE!  x${trimMult(mult)}`;
  else if (big && mult > 1) sub = `Streak x${trimMult(mult)}`;
  else sub = s.note;
  s.note = '';
  vfx.headline.clear(); // this blow is the news now
  vfx.headline.show({ text, tone, size: textSize(s, size), sub, prio: P_GRADE, life: final ? 0.85 : 0.7 });

  // streak escalation: a burst of fire that climbs to the streak badge
  if (big && (e.streak === 5 || e.streak === 8)) {
    const hot = e.streak === 8;
    beckon(s, anchors(s).streak, hot ? '#FF5D4D' : EMBER, hot ? 11 : 7);
    vfx.ring(stage.geode.x, stage.geode.y, r * (hot ? 2 : 1.6), EMBER, 0.6, 0.06);
    hammerSparks(s, hot ? '#FF6B4A' : '#FFB020', hot ? 18 : 12);
    if (hot) {
      vfx.raysAt(stage.geode.x, stage.geode.y, r * 2.2, EMBER, 1);
      confetti(s, stage.geode.x, stage.geode.y, 14, -Math.PI / 2, Math.PI, ['#FF5D4D', '#FFB020', '#FFE45C']);
    }
  }
}

export function onSplit(s: Scene, e: Extract<GameEvent, { type: 'split' }>): void {
  const { stage, vfx } = s;
  const { x, y, r } = stage.geode;
  const res = e.result;
  const crystal = getCrystal(res.crystalId);
  const shell = shade(getTier(res.tier).shell, 0.14);
  const k = res.isAuto ? 0.35 : res.fever ? 0.7 : res.isMega ? 1.6 : 1;

  chips(s, x, y - r * 0.2, Math.round(10 * k), shell, 390, r * 0.075);
  vfx.spray('shard', x, y - r * 0.15, count(s, 12 * k), {
    angle: -Math.PI / 2, spread: Math.PI * 1.25, speed: [160, 430], g: 700, drag: 0.8,
    size: r * 0.075, life: 0.9, color: crystal.color, color2: crystal.color2,
  });
  twinkles(s, x, y, r * 1.1, Math.round(8 * k), crystal.color2);
  if (res.isAuto) return;

  if (res.rarity !== 'COMMON') vfx.ring(x, y, r * 1.55, crystal.color, 0.5);
  if (res.rarity === 'MYTHIC') {
    vfx.raysAt(x, y, r * 2.7, null, 1.35);
    vfx.flash('#FFF4DC', 0.5, 0.4);
    vfx.ring(x, y, r * 2, '#FF7AD9', 0.65, 0.08);
    vfx.ring(x, y, r * 2.3, '#4FB6FF', 0.75, 0.16);
    confetti(s, x, y, 24, -Math.PI / 2, TAU);
    s.shake(10);
  } else if (res.rarity === 'EPIC') {
    vfx.raysAt(x, y, r * 2.1, RARITY_COLOR.EPIC, 1.1);
    twinkles(s, x, y, r * 1.5, 10, '#E9B6FF', 0.7);
  } else if (res.rarity === 'RARE') {
    vfx.raysAt(x, y, r * 1.6, RARITY_COLOR.RARE, 0.8);
  }
  if (res.isMega) {
    vfx.raysAt(x, y, r * 2.4, COIN_GOLD, 1.2);
    vfx.ring(x, y, r * 2.2, COIN_GOLD, 0.7, 0.05);
    vfx.flash('#FFD76A', 0.35, 0.35);
    confetti(s, x, y, 18, -Math.PI / 2, Math.PI * 1.4, GOLD_BITS);
  }
  if (s.last.golden) {
    vfx.raysAt(x, y, r * 2.6, COIN_GOLD, 1.3);
    confetti(s, x, y, 30, -Math.PI / 2, Math.PI * 1.5, GOLD_BITS);
    vfx.flash('#FFE27A', 0.4, 0.35);
    s.shake(8);
  }
  if (res.rarity === 'MYTHIC' || s.last.golden) s.cheer();
  showFind(s, res);
}

const SHOW_LOOK = {
  EPIC: { title: 'EPIC!', colors: ['#FFFFFF', '#E3B8FF', '#A637FF'], glow: '#C86BFF' },
  GOLDEN: { title: 'GOLDEN!', colors: ['#FFFFF0', '#FFE14D', '#FF9D00'], glow: '#FFC22E' },
  MYTHIC: { title: 'MYTHIC!', colors: ['#FFFFFF', '#FFF07A', '#FF9A3C', '#FF3D9A'], glow: '#FFB020' },
} as const;

/** The loudest moments hold the crystal up: every Mythic, Golden rocks and new Epics. */
function showFind(s: Scene, res: CrackResult): void {
  const mythic = res.rarity === 'MYTHIC';
  const golden = s.last.golden;
  const epic = res.rarity === 'EPIC' && res.isNewCrystal;
  if (!mythic && !golden && !epic) {
    if (res.isNewCrystal) {
      const { x, y, r } = s.stage.geode;
      s.vfx.tag('NEW CRYSTAL!', '#8CFFC0', x, y - r * 0.95);
      twinkles(s, x, y - r * 0.3, r, 10, '#D5FFE9', 0.6);
    }
    return;
  }
  const crystal = getCrystal(res.crystalId);
  const look = SHOW_LOOK[mythic ? 'MYTHIC' : golden ? 'GOLDEN' : 'EPIC'];
  const level = mythic ? 3 : golden ? 2 : 1;
  // a slow-motion beat on the blow, longer the rarer the find
  s.hitStop(level === 3 ? 0.4 : level === 2 ? 0.26 : 0.16);
  s.shake(level === 3 ? 13 : 8);
  s.vfx.flash('#FFFFFF', level === 3 ? 0.5 : 0.35, level === 3 ? 0.2 : 0.16);
  s.vfx.headline.clear();
  s.vfx.showcase({
    level,
    box: { x: 0, y: s.stage.y, w: s.layout.width, h: s.stage.h },
    title: look.title,
    colors: look.colors,
    glow: look.glow,
    name: crystal.name,
    tag: res.isNewCrystal ? 'NEW CRYSTAL' : golden ? `${GOLDEN_MULT}x COINS` : undefined,
    sprite: `crystal/${crystal.id}`,
    paint: (ctx, size, time) => drawCrystal(ctx, crystal, 0, 0, size, time, { glow: true }),
    life: level === 3 ? 1.9 : level === 2 ? 1.6 : 1.3,
    delay: 0.04,
    calm: s.reduced,
  });
}

// ---------- payouts ----------

export function onPayout(s: Scene, e: Extract<GameEvent, { type: 'payout' }>): void {
  const { stage, layout, vfx } = s;
  const { x, y, r } = stage.geode;
  const coins = Math.max(0, e.coins);
  const gems = Math.max(0, e.gems);
  const auto = e.source === 'crack' && s.last.auto;
  const nCoins = coins > 0 ? Math.min(14, Math.max(3, Math.round(2 + Math.log10(coins + 1) * 3))) : 0;

  // when the words appear, the coins leave: grade first, reward second
  const wait =
    e.source === 'crack' && coins > 0 && !auto ? (s.last.fever ? 0.26 : 0.55)
      : e.source === 'recut' ? 0.55 : 0;

  let ox = x;
  let oy = y;
  let spread = r * 0.9;
  if (e.source === 'secret') {
    ox = stage.cat.x - 12;
    oy = stage.cat.y - 20;
    spread = 50;
  }
  if (nCoins) {
    vfx.fly('coin', auto ? 3 : count(s, nCoins), ox, oy, layout.coinTarget.x, layout.coinTarget.y, spread, wait);
  }
  if (gems) {
    vfx.fly('gem', Math.min(gems, count(s, 8)), ox, oy, layout.gemTarget.x, layout.gemTarget.y, spread * 0.8, wait);
  }

  if (auto) {
    const c = stage.buddies[0]!;
    if (coins) vfx.tag(`+${formatNum(coins)}`, '#FFD75E', c.x + r * 0.1, c.y - c.size * 1.3);
    return;
  }
  if (e.source === 'secret') {
    if (gems) vfx.tag(`+${gems}`, '#8CFFE8', stage.cat.x - 20, stage.cat.y - 46);
    return;
  }
  // claims, chests and gifts are spelled out by their own cards: here the coins just fly home
  if (e.source !== 'crack' && e.source !== 'sell' && e.source !== 'recut') return;
  if (!coins) return;
  let sub = '';
  if (gems) sub = `+${formatNum(gems)}`;
  else if (s.last.golden) sub = `Golden x${GOLDEN_MULT}`;
  else if (s.boost) sub = `${BOOST_MULT}x boost`;
  const big = e.source === 'recut' || s.last.golden;
  if (vfx.showcasing && e.source !== 'recut') {
    vfx.showcaseReward(`+${formatNum(coins)} coins`);
    return;
  }
  vfx.headline.show({
    text: `+${formatNum(coins)}`, tone: s.last.golden ? 'gold' : 'coins', coin: true, sub, gemSub: gems > 0,
    size: textSize(s, big ? 42 : 34), delay: wait, prio: P_REWARD, life: e.source === 'recut' ? 1.3 : 0.95,
  });
}

// ---------- new geode ----------

const FLOURISH: Record<Exclude<Rarity, 'COMMON'>, { text: string; tone: Tone; size: number }> = {
  RARE: { text: 'RARE!', tone: 'rare', size: 33 },
  EPIC: { text: 'EPIC!', tone: 'epic', size: 39 },
  MYTHIC: { text: 'MYTHIC!', tone: 'mythic', size: 45 },
};

/** The new rock has landed: say what it is. quiet keeps only the effects (buddy at work). */
export function flourish(s: Scene, g: ActiveGeode, quiet: boolean): void {
  const { stage, vfx } = s;
  const { x, y, r } = stage.geode;
  const delay = SPAWN_TIME * 0.55;
  const rarity = g.rarity === 'COMMON' ? null : g.rarity;
  if (!rarity && !g.isGolden && !g.isMega) return;

  if (rarity) {
    const color = RARITY_COLOR[rarity];
    vfx.ring(x, y, r * 1.45, color, 0.55, delay);
    twinkles(s, x, y, r * 1.3, rarity === 'RARE' ? 7 : 11, rarity === 'MYTHIC' ? '#FFE9A8' : color, 0.6);
    if (rarity === 'EPIC') {
      vfx.raysAt(x, y, r * 1.9, color, 1.1);
      vfx.spray('spark', x, y, count(s, 10), { speed: [160, 320], drag: 3, size: 4, life: 0.5, delay, color });
      s.shake(3);
    } else if (rarity === 'MYTHIC') {
      vfx.raysAt(x, y, r * 2.5, null, 1.4);
      vfx.ring(x, y, r * 1.8, '#FF7AD9', 0.65, delay + 0.08);
      vfx.ring(x, y, r * 2.1, '#4FB6FF', 0.75, delay + 0.16);
      vfx.flash('#FFF4DC', 0.3, 0.35);
      confetti(s, x, y - r * 0.5, 16, -Math.PI / 2, TAU);
      s.shake(6);
      s.cheer();
    }
  }
  if (g.isGolden) {
    vfx.raysAt(x, y, r * 2.4, COIN_GOLD, 1.3);
    vfx.ring(x, y, r * 1.9, COIN_GOLD, 0.7, delay);
    twinkles(s, x, y, r * 1.3, 14, '#FFF2A8', 0.8);
    s.shake(5);
    s.cheer();
  }
  if (g.isMega) {
    vfx.ring(x, y, r * 1.7, '#FFB020', 0.6, delay + 0.05);
    s.shake(5);
  }
  if (quiet && !g.isGolden && rarity !== 'MYTHIC') return;

  let text: string;
  let tone: Tone;
  let size: number;
  let sub = '';
  if (g.isGolden) {
    text = 'GOLDEN!';
    tone = 'gold';
    size = 44;
    sub = `${GOLDEN_MULT}x coins`;
  } else if (g.isMega) {
    text = 'MEGA GEODE!';
    tone = 'fever';
    size = 36;
    sub = rarity ? `${FLOURISH[rarity].text.slice(0, -1)}  \u00B7  ${g.hitsNeeded} hits` : `${g.hitsNeeded} hits`;
  } else {
    ({ text, tone, size } = FLOURISH[rarity!]);
  }
  vfx.headline.show({ text, tone, size: textSize(s, size), sub, delay, prio: P_SPAWN, life: 1 });
}

// ---------- progression ----------

/** A burst of festivity centred on whatever just reached a milestone. */
function milestoneBurst(s: Scene, at: Point): void {
  const { vfx } = s;
  const r = s.stage.geode.r;
  vfx.raysAt(at.x, at.y, r * 1.9, COIN_GOLD, 1.2);
  vfx.ring(at.x, at.y, r * 1.1, COIN_GOLD, 0.6);
  vfx.ring(at.x, at.y, r * 1.45, GEM_TEAL, 0.7, 0.12);
  for (let i = 0; i < 5; i++) {
    vfx.emit('star5', at.x + (i - 2) * r * 0.3, at.y - r * 0.45 + Math.abs(i - 2) * r * 0.09, {
      size: r * 0.12, life: 1.2, delay: 0.08 * i, color: '#FFC22E', vy: -14,
    });
  }
  confetti(s, at.x, at.y, 20, -Math.PI / 2, Math.PI * 1.3);
}

const UPGRADE_FX = {
  hammer: { color: '#FFC22E', light: '#FFF2A8', text: 'POWER UP!', tone: 'gold' },
  luck: { color: '#19F08C', light: '#C8FFE0', text: 'FORTUNE UP!', tone: 'perfect' },
  chisel: { color: '#3FC8FF', light: '#D5F4FF', text: 'BUDDY UP!', tone: 'rare' },
} as const;

/** A column of light, rings and the words, so no purchase goes unseen. */
function upgradeFanfare(s: Scene, kind: keyof typeof UPGRADE_FX, level: number): void {
  const { x, y, r } = s.stage.geode;
  const fx = UPGRADE_FX[kind];
  const at = kind === 'chisel' ? { x: s.stage.buddies[0]!.x, y: s.stage.buddies[0]!.y - s.stage.buddies[0]!.size * 0.5 } : { x, y };
  s.vfx.ring(at.x, at.y, r * 1.5, fx.color, 0.55);
  s.vfx.ring(at.x, at.y, r * 1.05, fx.light, 0.45, 0.08);
  for (let i = 0; i < count(s, 16); i++) {
    s.vfx.emit('mote', at.x + rand(-r * 0.7, r * 0.7), at.y + rand(-r * 0.1, r * 0.8), {
      vy: rand(-260, -130), drag: 0.8, size: rand(3, 6), life: rand(0.6, 1), delay: rand(0, 0.25), color: fx.color,
    });
  }
  s.vfx.headline.show({
    text: fx.text, tone: fx.tone, size: textSize(s, 34), sub: `Level ${level}`, prio: P_GRADE, life: 0.8,
  });
}

export function celebrate(s: Scene, e: GameEvent): void {
  const { stage, layout, vfx } = s;
  const { x, y, r } = stage.geode;
  switch (e.type) {
    case 'spawn': {
      for (const side of [-1, 1]) {
        vfx.emit('dust', x + side * r * 0.65, stage.benchY, {
          vx: side * 80, drag: 3.5, size: r * 0.3, life: 0.5, delay: SPAWN_TIME * 0.4, color: '#E9D3AE',
        });
      }
      break;
    }
    case 'upgrade': {
      upgradeFanfare(s, e.kind, e.level);
      if (e.kind === 'hammer') {
        s.spinHammer(1, 0.7);
        hammerSparks(s, '#FFD24A', 16);
      } else if (e.kind === 'luck') {
        for (let i = 0; i < count(s, 12); i++) {
          vfx.emit('clover', x, y + r * 0.35, {
            ang: (i / 12) * TAU, angV: 4.2, rad: r * 0.85, radV: r * 0.32, size: rand(7, 10), life: 1.25,
            delay: (i % 4) * 0.05, color: i % 3 === 0 ? '#8CF5B4' : '#2FC974', vr: 3,
          });
        }
        vfx.ring(x, y, r * 1.5, EMERALD, 0.6);
        twinkles(s, x, y, r * 1.3, 10, '#B9FFD3', 0.8);
      } else {
        s.cheer();
        const c = stage.buddies[0]!;
        const cy = c.y - c.size * 0.5;
        vfx.spray('gear', c.x, cy, count(s, 9), {
          angle: -Math.PI / 2, spread: Math.PI * 1.3, speed: [130, 300], g: 650, size: r * 0.085,
          life: 1, color: '#F2BC4E',
        });
        vfx.ring(c.x, cy, r * 0.7, '#FFD24A');
        twinkles(s, c.x, cy, r * 0.6, 8, '#FFF0B0');
      }
      break;
    }
    case 'buddy-chip': {
      const c = stage.buddies[0]!;
      const cy = c.y - c.size * 0.6;
      const hitX = x - r * 0.62;
      const hitY = y + r * 0.18;
      vfx.stream(c.x, cy, hitX, hitY, count(s, 3), '#7FE9FF');
      vfx.spray('chip', hitX, hitY, count(s, 4), {
        angle: -Math.PI * 0.72, spread: Math.PI * 0.8, speed: [70, 180], g: 800, size: 4, life: 0.55,
        color: shade(getTier(s.tier).shell, 0.2),
      });
      vfx.ring(hitX, hitY, r * 0.26, '#7FE9FF', 0.32, 0.45);
      vfx.tag(`Chip bonus +${Math.round(e.bonus * 100)}%`, '#9DEEFF', Math.max(64, c.x), c.y - c.size * 1.35);
      break;
    }
    case 'milestone': {
      s.cheer();
      if (e.kind === 'hammer') {
        s.spinHammer(2, 1.1);
        milestoneBurst(s, s.hammerHead());
      } else if (e.kind === 'chisel') {
        const c = stage.buddies[0]!;
        milestoneBurst(s, { x: c.x, y: c.y - c.size * 0.5 });
      } else milestoneBurst(s, { x, y });
      break;
    }
    case 'hammer-evolve': {
      const h = s.hammerHead();
      s.spinHammer(2, 1.15);
      vfx.raysAt(h.x, h.y, r * 1.7, null, 1.2);
      vfx.flash('#FFF4DC', 0.4, 0.35);
      hammerSparks(s, '#FFE45C', 20);
      confetti(s, x, y - r * 0.4, 22);
      break;
    }
    case 'buy-hammer': {
      const def = getHammer(e.id);
      const h = s.hammerHead();
      s.spinHammer(2, 1.1);
      vfx.raysAt(h.x, h.y, r * 1.6, def.accent, 1.1);
      hammerSparks(s, def.accent, 18);
      confetti(s, x, y - r * 0.4, 18);
      break;
    }
    case 'equip-hammer': {
      s.spinHammer(1, 0.75);
      hammerSparks(s, e.id === 'standard' ? '#FFD24A' : getHammer(e.id).accent, 14);
      break;
    }
    case 'unlock-tier': {
      const tier = TIERS[e.tier - 1] ?? getTier(e.tier);
      vfx.ring(x, y, r * 1.4, tier.accent, 0.55);
      vfx.ring(x, y, r * 1.9, '#FFF4DC', 0.65, 0.12);
      vfx.raysAt(x, y, r * 2.3, tier.accent, 1.3);
      chips(s, x, y + r * 0.6, 14, shade(tier.shell, 0.14), 420, r * 0.08);
      confetti(s, x, y, 24, -Math.PI / 2, Math.PI * 1.4);
      s.shake(7);
      break;
    }
    case 'select-tier': {
      twinkles(s, x, y, r * 1.1, 8, getTier(e.tier).accent, 0.3);
      vfx.ring(x, y, r * 1.25, getTier(e.tier).accent, 0.4);
      break;
    }
    case 'star-up': {
      const n = Math.min(5, Math.max(1, e.stars));
      const gap = Math.min(r * 0.36, (layout.width - 60) / 5);
      for (let i = 0; i < n; i++) {
        const off = i - (n - 1) / 2;
        const sx = x + off * gap;
        const sy = y + r * 0.02 - r * 0.2 + off * off * r * 0.045;
        vfx.emit('star5', sx, sy, { size: r * 0.155, life: 1.4, delay: 0.3 + i * 0.09, color: '#FFC22E', vy: -10 });
      }
      break;
    }
    case 'level-up': {
      confetti(s, 12, stage.benchY + r * 0.4, 14, -Math.PI * 0.34, 0.8);
      confetti(s, layout.width - 12, stage.benchY + r * 0.4, 14, -Math.PI * 0.66, 0.8);
      vfx.ring(x, y, r * 1.7, GEM_TEAL, 0.7);
      beckon(s, anchors(s).level, GEM_TEAL, 8);
      s.cheer();
      break;
    }
    case 'level-reward': {
      vfx.raysAt(x, y, r * 2, GEM_TEAL, 1);
      confetti(s, x, y, 18, -Math.PI / 2, Math.PI * 1.2);
      break;
    }
    case 'goal-done': {
      beckon(s, anchors(s).goal, EMERALD);
      s.cheer();
      break;
    }
    case 'goal-claimed': {
      const g = anchors(s).goal;
      confetti(s, g.x, g.y + 20, 20, Math.PI / 2, Math.PI * 1.4);
      vfx.ring(x, y, r * 1.5, EMERALD, 0.55);
      break;
    }
    case 'chest-ready': {
      beckon(s, anchors(s).chest, COIN_GOLD, 10);
      s.cheer();
      break;
    }
    case 'chest-opened':
    case 'daily-claimed': {
      vfx.raysAt(x, y, r * 2.2, COIN_GOLD, 1.2);
      vfx.ring(x, y, r * 1.6, COIN_GOLD, 0.6);
      confetti(s, x, y, 26, -Math.PI / 2, Math.PI * 1.4);
      s.cheer();
      break;
    }
    case 'boost-start': {
      vfx.ring(x, y, r * 1.9, COIN_GOLD, 0.7);
      vfx.ring(x, y, r * 2.2, '#FFF2A8', 0.8, 0.12);
      for (let i = 0; i < count(s, 18); i++) {
        vfx.emit('rain', rand(20, layout.width - 20), stage.y + rand(0, 30), {
          vy: rand(160, 280), g: 140, size: rand(5, 8), life: rand(0.8, 1.3), delay: rand(0, 0.45),
        });
      }
      s.cheer();
      break;
    }
    case 'boost-end': {
      twinkles(s, x, y, r * 1.3, 7, '#C9C3DD', 0.4);
      break;
    }
    case 'era-up': {
      vfx.flash('#FFF0CF', 0.6, 0.55);
      for (let i = 0; i < count(s, 26); i++) {
        vfx.emit('twinkle', rand(16, layout.width - 16), stage.y + rand(20, stage.h - 40), {
          size: rand(6, 14), life: rand(0.45, 0.75), delay: rand(0, 0.8), color: '#FFE9A8',
        });
      }
      break;
    }
    case 'new-crystal': {
      twinkles(s, x, y - r * 0.2, r, 12, getCrystal(e.crystalId).color2, 0.8);
      break;
    }
    case 'shelf-complete': {
      for (let i = 0; i < count(s, 30); i++) {
        vfx.emit('confetti', rand(10, layout.width - 10), stage.y + rand(0, 40), {
          vx: rand(-30, 30), vy: rand(30, 140), g: 160, drag: 0.6, size: rand(7, 12), life: rand(1.4, 2),
          delay: rand(0, 0.5), color: CONFETTI[i % CONFETTI.length]!, vr: rand(-8, 8),
        });
      }
      break;
    }
    case 'shelf-claim': {
      confetti(s, x, y, 26, -Math.PI / 2, Math.PI * 1.2);
      vfx.raysAt(x, y, r * 2.2, GEM_TEAL, 1.2);
      vfx.spray('shard', x, y, count(s, 12), {
        speed: [200, 420], g: 700, size: r * 0.075, life: 1, color: GEM_TEAL, color2: '#D8FFF8',
      });
      break;
    }
    case 'prestige': {
      vfx.clear();
      vfx.flash('#FFFFFF', 0.92, 1);
      vfx.raysAt(x, y, r * 3, null, 2.2);
      for (let i = 0; i < count(s, 40); i++) {
        const a = i * 0.52;
        const d = r * (0.25 + i * 0.045);
        vfx.emit('twinkle', x + Math.cos(a) * d, y + Math.sin(a) * d, {
          size: rand(8, 15), life: 0.7, delay: i * 0.022, color: i % 2 ? '#CFE6FF' : '#FFE9A8',
        });
      }
      for (let i = 0; i < 4; i++) vfx.ring(x, y, r * (1.3 + i * 0.4), ['#FFE45C', '#FF7AD9', '#4FB6FF', '#B36BFF'][i]!, 0.9, i * 0.16);
      confetti(s, x, y, 30, -Math.PI / 2, TAU);
      s.shake(10);
      break;
    }
    case 'recut-offer': {
      twinkles(s, x, y, r * 0.95, 9, getCrystal(e.crystalId).color2, 0.9);
      break;
    }
    case 'recut-start': {
      vfx.headline.clear();
      vfx.ring(x, y, stage.dial.r, '#FFD24A', 0.4);
      break;
    }
    case 'recut-result': {
      vfx.headline.clear();
      if (e.success) {
        vfx.burst(x, y, r * 0.6);
        vfx.raysAt(x, y, r * 2.3, COIN_GOLD, 1.2);
        vfx.flash('#FFE27A', 0.4, 0.35);
        confetti(s, x, y, 24, -Math.PI / 2, Math.PI * 1.5);
        twinkles(s, x, y, r * 1.4, 14, '#FFF3B0', 0.6);
        vfx.headline.show({ text: 'CLEAN CUT!', tone: 'jackpot', size: textSize(s, 40), prio: P_EVENT, life: 0.8 });
        s.shake(7);
        s.cheer();
      } else {
        chips(s, x, y, 9, '#9A93AE', 240, r * 0.06);
        vfx.burst(x, y, r * 0.3, '#C9C3DD');
        vfx.headline.show({ text: 'CHIPPED', tone: 'miss', size: textSize(s, 32), prio: P_EVENT, life: 0.8 });
        s.shake(3);
      }
      break;
    }
    case 'fever-start': {
      vfx.flash('#FFD34D', 0.5, 0.5);
      vfx.ring(x, y, r * 2.1, COIN_GOLD, 0.7);
      vfx.ring(x, y, r * 2.4, EMBER, 0.8, 0.12);
      confetti(s, x, stage.benchY, 18, -Math.PI / 2, Math.PI, GOLD_BITS);
      s.shake(8);
      s.cheer();
      vfx.headline.show({
        text: 'GOLD FEVER!', tone: 'fever', size: textSize(s, 42), sub: `${FEVER_PAYOUT}x coins`, prio: P_EVENT, life: 1.2,
      });
      break;
    }
    case 'fever-end': {
      twinkles(s, x, y, r * 1.4, 7, '#FFD24A', 0.4);
      break;
    }
    case 'streak-saved': {
      s.note = 'Streak saved!';
      vfx.ring(x, y, r * 1.45, EMERALD, 0.55);
      beckon(s, anchors(s).streak, '#5BF0A6', 6);
      break;
    }
    case 'streak-lost': {
      if (e.from >= 3) s.note = 'Streak lost';
      break;
    }
    default:
      break;
  }
}

/** Reaction to poking a hidden spot. buddy is the slot tapped when id is 'chisel'. */
export function pokeFx(s: Scene, id: SecretId, buddy = 0): void {
  const { stage, vfx } = s;
  if (id === 'lamp') {
    const l = stage.lamp;
    for (let i = 0; i < count(s, 14); i++) {
      vfx.emit('mote', l.x + rand(-22, 22), l.y + rand(2, 20), {
        vx: rand(-22, 22), vy: rand(14, 58), drag: 0.5, size: rand(2.5, 4.5), life: rand(0.9, 1.7),
        delay: rand(0, 0.35), color: '#FFD98A',
      });
    }
    vfx.ring(l.x, l.y, l.r * 1.3, '#FFE7A8', 0.4);
  } else if (id === 'window') {
    const w = stage.window;
    for (let i = 0; i < count(s, 12); i++) {
      vfx.emit('twinkle', w.x - 45 + i * 9, w.y + Math.sin(i * 0.9) * 16, {
        size: rand(5, 9), life: 0.5, delay: i * 0.075, color: i % 2 ? '#BDEBFF' : '#FFD6F2',
      });
    }
  } else if (id === 'cat') {
    const c = stage.cat;
    for (let i = 0; i < count(s, 6); i++) {
      vfx.emit('heart', c.x - 12 + rand(-26, 16), c.y - 22 + rand(-8, 8), {
        vx: rand(-20, 12), vy: rand(-85, -45), drag: 0.8, size: rand(7, 11), life: rand(0.9, 1.35),
        delay: i * 0.09, color: i % 2 ? '#FF6F91' : '#FF9BB5',
      });
    }
    vfx.tag('purrr', '#FFD98A', c.x - 34, c.y - 58);
  } else {
    s.pokeBuddy(buddy);
    const c = stage.buddies[buddy] ?? stage.buddies[0]!;
    const cy = c.y - c.size * 0.6;
    vfx.spray('gear', c.x, cy, count(s, 4), {
      angle: -Math.PI / 2, spread: 2, speed: [120, 220], g: 620, size: stage.geode.r * 0.07, life: 0.8, color: '#F2BC4E',
    });
    twinkles(s, c.x, cy, c.size * 0.7, 7, '#FFF0B0', 0.4);
  }
}
