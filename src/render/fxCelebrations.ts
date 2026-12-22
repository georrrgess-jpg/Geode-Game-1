/**
 * Turns game events and secret pokes into one readable sequence: impact and grade, the split,
 * then the reward and coins flying to the bank. Progression events are effects only where the
 * menus already announce them.
 */
import { getCrystal, getHammer, getTier, TIERS } from '../data/catalog';
import { V4_RANKS } from '../data/ranks';
import { getSkill } from '../data/skills';
import { drawCrystal } from './crystalArt';
import {
  BOOST_MULT, FEVER_PAYOUT, GOLDEN_MULT, SPAWN_TIME, streakMult, HAMMER_LOOK_LEVELS, POWER_SURGE_EVERY, POWER_SURGE_MULT,
} from '../game/balance';
import { BANNER_HEIGHT, BANNER_TOP, SIDE_WIDTH, type Stage } from '../shared/layout';
import { COIN_GOLD, EMBER, EMERALD, formatNum, GEM_TEAL, RARITY_COLOR } from '../shared/theme';
import type {
  ActiveGeode, CrackResult, GameEvent, HitGrade, Layout, Point, Rarity, RockTrait, SecretId,
} from '../shared/types';
import { clamp, rand, shade, TAU } from './fxMath';
import type { Tone } from './fxHeadline';
import type { Vfx } from './vfx';

/** What the celebrations need from the renderer. */
export interface Scene {
  vfx: Vfx;
  stage: Stage;
  layout: Layout;
  reduced: boolean;
  readonly lean: boolean;
  tier: number;
  /** The rock on the bench: its rarity colours the blows, its trait changes them. */
  rarity: Rarity;
  trait: RockTrait | null;
  /** 2x coins are running. */
  boost: boolean;
  /** What the last split was, for the reward that follows it. */
  last: { auto: boolean; fever: boolean; golden: boolean };
  /** Gold Fever is running: hits come fast, so each one stays light. */
  readonly inFever: boolean;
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
  /** A quick camera shove towards (x, y). */
  punch(x: number, y: number, amount: number): void;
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
  // the top of the stage, just under the location banner: the rock and the find stay clear
  const clear = BANNER_TOP + BANNER_HEIGHT + 42 * clamp(stage.geode.r / 96, 0.6, 1.15);
  return { x: width / 2, y: stage.y + clear, maxWidth: width - 28 };
}

const count = (s: Scene, n: number): number => Math.max(1, Math.round(s.reduced ? n * 0.4 : s.lean ? n * 0.6 : n));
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
  MISS: ['MISS', 'miss', 30],
  GOOD: ['GOOD', 'good', 35],
  PERFECT: ['PERFECT!', 'perfect', 40],
  JACKPOT: ['JACKPOT!', 'jackpot', 45],
};
const GRADE_SPLASH: Partial<Record<HitGrade, string>> = { PERFECT: '#12A366', JACKPOT: '#F0651B' };

const trimMult = (m: number): string => (Number.isInteger(m) ? String(m) : m.toFixed(2).replace(/0$/, ''));

const STEEL = '#9DA9C8';
const DUST = '#F1DDBB';
const SMOKE = '#8E88A6';

/** Heavy chunks of the shell that tumble, fall and bounce on the bench. */
function debris(s: Scene, x: number, y: number, n: number, color: string, speed: number, size: number, rim = 0): void {
  const floor = s.stage.benchY + s.stage.geode.r * 0.14;
  for (let i = 0; i < count(s, n); i++) {
    const a = -Math.PI / 2 + ((i + rand(0, 1)) / n - 0.5) * Math.PI * 1.55;
    const v = rand(speed * 0.45, speed);
    const vx = Math.cos(a) * v;
    const vy = Math.sin(a) * v - speed * 0.12;
    // born already clear of the blow (and, with a rim, outside the rock), so the middle stays clean
    s.vfx.emit('rock', x + Math.cos(a) * rim + vx * 0.07, y + Math.sin(a) * rim + vy * 0.07, {
      vx, vy, g: 1250, drag: 0.25,
      size: size * rand(0.55, 1.35), life: rand(0.85, 1.35), color: i % 3 === 0 ? shade(color, -0.22) : color,
      vr: rand(-13, 13), floor: floor + rand(-4, 10),
    });
  }
}

/** Dust or smoke rolling out sideways. */
function billow(s: Scene, x: number, y: number, n: number, color: string, size: number, speed: number, lift = 26): void {
  for (let i = 0; i < count(s, n); i++) {
    const side = i % 2 ? 1 : -1;
    s.vfx.emit('puff', x + side * rand(0, size), y + rand(-size * 0.2, size * 0.2), {
      vx: side * rand(speed * 0.35, speed), vy: -rand(lift * 0.3, lift * 1.6), drag: 3.2,
      size: size * rand(0.7, 1.3), life: rand(0.45, 0.8), color,
    });
  }
}

function fireball(s: Scene, x: number, y: number, r: number): void {
  billow(s, x, y, 6, '#FF8A1F', r * 0.42, 240, 70);
  billow(s, x, y - r * 0.2, 4, '#FFD24A', r * 0.3, 150, 60);
  billow(s, x, y, 4, '#4A3550', r * 0.4, 190, 120);
  s.vfx.spray('spark', x, y, count(s, 16), { speed: [260, 560], g: 420, drag: 2.6, size: 5, life: 0.55, color: '#FFC24A' });
  for (let i = 0; i < count(s, 9); i++) {
    s.vfx.emit('flame', x + rand(-r * 0.7, r * 0.7), y + rand(-r * 0.3, r * 0.5), {
      vx: rand(-60, 60), vy: rand(-200, -70), drag: 1.4, size: rand(r * 0.08, r * 0.16), life: rand(0.45, 0.8),
      color: i % 2 ? '#FF5A1F' : '#FFA21F',
    });
  }
  s.vfx.ring(x, y, r * 2.2, '#FF7A2F', 0.55);
  s.vfx.emit('shock', x, s.stage.benchY, { size: r * 2.5, life: 0.55, color: '#FF9A3A' });
  s.vfx.flare(x, y, r * 2.2, '#FF9A3A', 0.4);
}

/** What a special rock does as it is struck. Returns the words to put under the grade, if any. */
function traitImpact(s: Scene, grade: HitGrade, final: boolean, x: number, y: number): string | null {
  const { vfx, stage } = s;
  const r = stage.geode.r;
  const good = grade !== 'MISS';
  const big = grade === 'PERFECT' || grade === 'JACKPOT';
  if (s.trait === 'armored') {
    if (final) return 'x2.5 armour pay!';
    // the plates burst off in a shower of steel and sparks
    debris(s, stage.geode.x, stage.geode.y, 14, STEEL, 560, r * 0.12);
    vfx.spray('spark', x, y, count(s, 16), { speed: [240, 520], g: 700, drag: 2, size: 4.5, life: 0.5, color: '#DDE7FF' });
    vfx.ring(stage.geode.x, stage.geode.y, r * 1.6, STEEL, 0.45);
    vfx.flare(x, y, r * 1.6, '#AFC4FF');
    s.shake(9);
    s.hitStop(0.07);
    return 'ARMOUR BROKEN!';
  }
  if (!final) return null;
  if (s.trait === 'volatile') {
    if (big) {
      fireball(s, stage.geode.x, stage.geode.y, r);
      vfx.flash('#FF9A2F', 0.3, 0.32);
      s.shake(14);
      s.hitStop(0.13);
      s.punch(stage.geode.x, stage.geode.y, 0.07);
      return 'BOOM!  x3';
    }
    if (!good) {
      billow(s, stage.geode.x, stage.geode.y, 9, SMOKE, r * 0.4, 130, 130);
      return 'Fizzled: half pay';
    }
    billow(s, stage.geode.x, stage.geode.y, 4, '#FFB15A', r * 0.26, 140, 50);
    return 'A small bang';
  }
  if (s.trait === 'studded' && good) {
    vfx.spray('shard', stage.geode.x, stage.geode.y, count(s, big ? 16 : 10), {
      speed: [220, 480], g: 800, drag: 0.8, size: r * 0.085, life: 1, color: GEM_TEAL, color2: '#D8FFF8',
    });
    twinkles(s, stage.geode.x, stage.geode.y, r * 1.3, 10, '#BFFFF3', 0.4);
    return 'Studs shaken loose!';
  }
  if (s.trait === 'twin') return 'TWO CRYSTALS!';
  return null;
}

export function onImpact(s: Scene, e: Extract<GameEvent, { type: 'impact' }>): void {
  const { stage, vfx } = s;
  const r = stage.geode.r;
  const gx = stage.geode.x;
  const gy = stage.geode.y;
  const shell = shade(getTier(s.tier).shell, 0.14);
  const final = e.hit >= e.hitsNeeded;

  if (e.isAuto) {
    const x = gx - r * 0.84;
    const y = gy + r * 0.45;
    vfx.burst(x, y, r * 0.22, '#8CFFC0');
    vfx.spray('chip', x, y, count(s, 4), {
      angle: -Math.PI * 0.75, spread: Math.PI * 0.8, speed: [80, 210], g: 800, size: 4, life: 0.55, color: shell,
    });
    return;
  }

  const { x, y } = stage.hammer.impact;
  const big = e.grade === 'PERFECT' || e.grade === 'JACKPOT';
  const jackpot = e.grade === 'JACKPOT';
  const finale = e.isMega && final;
  const tint = s.rarity !== 'COMMON' ? RARITY_COLOR[s.rarity]
    : { MISS: '#C9C3DD', GOOD: '#FFB02E', PERFECT: '#3CF09A', JACKPOT: '#FFD23A' }[e.grade];

  // one clean blow: a star where the head lands, one wave along the bench, rubble thrown clear
  vfx.burst(x, y, r * { MISS: 0.24, GOOD: 0.34, PERFECT: 0.42, JACKPOT: 0.5 }[e.grade], e.grade === 'MISS' ? '#C9C3DD' : '#FFE45C');
  if (e.grade !== 'MISS') {
    vfx.emit('shock', gx, stage.benchY, {
      size: r * { GOOD: 1.5, PERFECT: 1.85, JACKPOT: 2.2 }[e.grade], life: 0.34, color: jackpot ? '#FFD454' : DUST,
    });
  }
  // Gold Fever cracks come in a flurry: less rubble
  const lean = s.inFever ? 0.5 : 1;
  debris(s, gx, gy, Math.round({ MISS: 3, GOOD: 5, PERFECT: 7, JACKPOT: 9 }[e.grade] * lean), shell, big ? 430 : 300, r * 0.085, r * 0.92);
  const dust = Math.round({ MISS: 1, GOOD: 2, PERFECT: 3, JACKPOT: 4 }[e.grade] * lean);
  billow(s, gx - r * 0.95, stage.benchY, dust, DUST, r * 0.22, 170);
  billow(s, gx + r * 0.95, stage.benchY, dust, DUST, r * 0.22, 170);
  if (big) {
    vfx.spray('spark', x, y, count(s, jackpot ? 9 : 6), {
      angle: -Math.PI / 2, spread: Math.PI * 0.9, speed: [300, 600], drag: 3.5, size: 5, life: 0.34,
      color: jackpot ? '#FFF3B0' : tint,
    });
    s.cheer();
  }

  s.shake(finale ? 13 : { MISS: 2.5, GOOD: 4, PERFECT: 7, JACKPOT: 10 }[e.grade]);
  s.punch(x, y, finale ? 0.07 : { MISS: 0, GOOD: 0.018, PERFECT: 0.035, JACKPOT: 0.05 }[e.grade]);
  s.hitStop(finale ? 0.12 : { MISS: 0.02, GOOD: 0.04, PERFECT: 0.065, JACKPOT: 0.085 }[e.grade]);

  const special = traitImpact(s, e.grade, final, x, y);
  const [text, tone, size] = GRADE_TEXT[e.grade];
  const mult = streakMult(e.streak);
  let sub = '';
  if (special) sub = special;
  else if (e.isMega && !final) sub = `${e.hitsNeeded - e.hit} more!`;
  else if (big && e.streak === 8) sub = `UNSTOPPABLE!  x${trimMult(mult)}`;
  else if (big && e.streak === 5) sub = `ON FIRE!  x${trimMult(mult)}`;
  else if (big && mult > 1) sub = `Streak x${trimMult(mult)}`;
  else sub = s.note;
  s.note = '';
  vfx.headline.clear(); // this blow is the news now
  vfx.headline.show({
    text, tone, size: textSize(s, size), sub, prio: P_GRADE, life: 0.78, splash: GRADE_SPLASH[e.grade],
  });

  // streak escalation: a burst of fire that climbs to the streak badge
  if (big && (e.streak === 5 || e.streak === 8)) {
    const hot = e.streak === 8;
    beckon(s, anchors(s).streak, hot ? '#FF5D4D' : EMBER, hot ? 11 : 7);
    vfx.ring(gx, gy, r * (hot ? 2 : 1.6), EMBER, 0.6, 0.06);
    hammerSparks(s, hot ? '#FF6B4A' : '#FFB020', hot ? 18 : 12);
    for (let i = 0; i < count(s, hot ? 20 : 12); i++) {
      vfx.emit('flame', gx + rand(-r * 1.4, r * 1.4), stage.benchY + rand(-4, 12), {
        vy: rand(-260, -90), drag: 1.2, size: rand(r * 0.08, r * 0.17), life: rand(0.5, 0.95), delay: rand(0, 0.15),
        color: i % 2 ? '#FF4A1F' : '#FF9A1F',
      });
    }
    if (hot) {
      vfx.raysAt(gx, gy, r * 2.2, EMBER, 1);
      confetti(s, gx, gy, 14, -Math.PI / 2, Math.PI, ['#FF5D4D', '#FFB020', '#FFE45C']);
    }
  }
}

/** The shell gives way: the moment the halves start to part. */
export function onBreak(s: Scene, e: Extract<GameEvent, { type: 'split' }>): void {
  const { stage, vfx } = s;
  const { x, y, r } = stage.geode;
  const res = e.result;
  const crystal = getCrystal(res.crystalId);
  const shell = shade(getTier(res.tier).shell, 0.14);
  const k = res.isAuto ? 0.35 : res.fever ? 0.6 : res.isMega ? 1.5 : 1;
  const miss = res.grade === 'MISS';

  // everything leaves from the rim: the middle belongs to the crystal
  // (the shell's own slabs are thrown by fxBreak; this is the grit between them)
  debris(s, x, y, Math.round(4 * k), shell, 520, r * 0.075, r * 0.95);
  billow(s, x - r * 1.05, stage.benchY, Math.round(2 * k), DUST, r * 0.24, 220);
  billow(s, x + r * 1.05, stage.benchY, Math.round(2 * k), DUST, r * 0.24, 220);
  if (res.isAuto) return;
  // a studded rock flings its gems out as it opens
  if (res.traitGems > 0) {
    vfx.spray('shard', x, y - r * 0.7, count(s, 3 * res.traitGems), {
      angle: -Math.PI / 2, spread: Math.PI * 1.1, speed: [280, 540], g: 800, drag: 0.8,
      size: r * 0.11, life: 1, color: GEM_TEAL, color2: '#E6FFFB',
    });
  }
  s.shake(miss ? 3 : 4);
  if (miss) return;

  const golden = s.last.golden;
  const color = golden ? COIN_GOLD : res.rarity === 'COMMON' ? crystal.color2 : RARITY_COLOR[res.rarity];
  const rank = golden ? 2 : { COMMON: 0, RARE: 1, EPIC: 2, MYTHIC: 3 }[res.rarity];
  s.punch(x, y, 0.018 + rank * 0.012);
  // the rarer the find, the more the room answers: always behind or around it, never across it
  if (rank >= 2) vfx.flash(color, rank === 3 ? 0.28 : 0.14, 0.3);
  if (rank) twinkles(s, x, y - r * 0.2, r * 1.5, 2 + rank * 3, color, 0.6);
  if (res.rarity === 'MYTHIC') {
    // the showcase that follows brings its own light and confetti
    s.shake(8);
  } else if (res.rarity === 'EPIC') {
    vfx.raysAt(x, y, r * 2, RARITY_COLOR.EPIC, 1);
    s.shake(7);
  }
  if (res.isMega) {
    vfx.raysAt(x, y, r * 2.4, COIN_GOLD, 1.1);
    confetti(s, x, y - r * 1.1, 16, -Math.PI / 2, Math.PI * 1.4, GOLD_BITS);
  }
  if (golden) {
    vfx.raysAt(x, y, r * 2.6, COIN_GOLD, 1.2);
    confetti(s, x, y - r * 1.1, 20, -Math.PI / 2, Math.PI * 1.5, GOLD_BITS);
    s.shake(9);
  }
  if (res.rarity === 'MYTHIC' || golden) s.cheer();
  // a twin's second crystal that is a first find says so, unless the showcase has the floor
  if (res.isNewTwin && !showcased(s, res)) vfx.tag('NEW CRYSTAL!', '#8CFFC0', x + r, y + r * 0.2);
  showFind(s, res);
}

const SHOW_LOOK = {
  EPIC: { title: 'EPIC!', colors: ['#FFFFFF', '#E3B8FF', '#A637FF'], glow: '#C86BFF' },
  GOLDEN: { title: 'GOLDEN!', colors: ['#FFFFF0', '#FFE14D', '#FF9D00'], glow: '#FFC22E' },
  MYTHIC: { title: 'MYTHIC!', colors: ['#FFFFFF', '#FFF07A', '#FF9A3C', '#FF3D9A'], glow: '#FFB020' },
} as const;

const showcased = (s: Scene, res: CrackResult): boolean =>
  res.rarity === 'MYTHIC' || s.last.golden || (res.rarity === 'EPIC' && res.isNewCrystal);

/** The loudest moments hold the crystal up: every Mythic, Golden rocks and new Epics. */
function showFind(s: Scene, res: CrackResult): void {
  const mythic = res.rarity === 'MYTHIC';
  const golden = s.last.golden;
  if (!showcased(s, res)) {
    if (res.isNewCrystal) {
      const { x, y, r } = s.stage.geode;
      // under the find: the grade has the space above it
      s.vfx.tag('NEW CRYSTAL!', '#8CFFC0', x, y + r * 1.02);
    }
    return;
  }
  const crystal = getCrystal(res.crystalId);
  const look = SHOW_LOOK[mythic ? 'MYTHIC' : golden ? 'GOLDEN' : 'EPIC'];
  const level = mythic ? 3 : golden ? 2 : 1;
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
    life: level === 3 ? 1.7 : level === 2 ? 1.4 : 1.15,
    // the break is seen first: the slabs fly, then the find is held up
    delay: level === 3 ? 0.36 : 0.3,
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
  const nCoins = coins > 0 ? Math.min(18, Math.max(4, Math.round(3 + Math.log10(coins + 1) * 3.4))) : 0;

  // when the words appear, the coins leave: grade first, reveal second, reward third
  const wait =
    e.source === 'crack' && !auto ? (s.last.fever ? 0.26 : 0.75)
      : e.source === 'recut' ? 0.55 : 0;

  // from the foot of the rock, fanned wide, so they never cross the crystal in a lump
  let ox = x;
  let oy = y + r * 0.75;
  let spread = r * 1.5;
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

const TRAIT_NEWS: Record<RockTrait, { text: string; tone: Tone; color: string; rule: string }> = {
  studded: { text: 'GEM ROCK!', tone: 'perfect', color: GEM_TEAL, rule: 'Good hit drops gems' },
  volatile: { text: 'VOLATILE!', tone: 'fever', color: '#FF6A1F', rule: 'Faster, pays x3' },
  armored: { text: 'ARMORED!', tone: 'miss', color: STEEL, rule: 'Two hits, pays x2.5' },
  twin: { text: 'TWIN ROCK!', tone: 'rare', color: '#5CC8FF', rule: 'Two crystals inside' },
};

/** The new rock has landed: say what it is. quiet keeps only the effects (buddy at work). */
export function flourish(s: Scene, g: ActiveGeode, quiet: boolean): void {
  const { stage, vfx } = s;
  const { x, y, r } = stage.geode;
  const delay = SPAWN_TIME * 0.55;
  const rarity = g.rarity === 'COMMON' ? null : g.rarity;
  const trait = g.trait ? TRAIT_NEWS[g.trait] : null;
  if (!rarity && !g.isGolden && !g.isMega && !trait) return;
  if (trait) {
    vfx.ring(x, y, r * 1.55, trait.color, 0.55, delay + 0.05);
    vfx.emit('shock', x, stage.benchY, { size: r * 2, life: 0.55, color: trait.color, delay });
    twinkles(s, x, y, r * 1.25, 9, trait.color, 0.6);
    s.shake(3);
  }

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
  if (quiet && !g.isGolden && rarity !== 'MYTHIC' && !trait) return;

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
  } else if (rarity) {
    ({ text, tone, size } = FLOURISH[rarity]);
    if (trait) sub = `${trait.text.slice(0, -1)}  \u00B7  ${trait.rule}`;
  } else {
    text = trait!.text;
    tone = trait!.tone;
    size = 36;
    sub = trait!.rule;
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

/** A column of light from the bench with stars riding up it: something of yours grew. */
function ascend(s: Scene, x: number, color: string, stars: number): void {
  const { stage, vfx } = s;
  const r = stage.geode.r;
  vfx.shafts(x, stage.benchY, count(s, 7), r * 3.1, color, -Math.PI / 2, 1.1, 1.1);
  vfx.emit('shock', x, stage.benchY, { size: r * 2.3, life: 0.7, color });
  for (let i = 0; i < count(s, stars); i++) {
    vfx.emit('star5', x + (i - (stars - 1) / 2) * r * 0.34 + rand(-6, 6), stage.benchY - r * 0.4, {
      vy: rand(-250, -170), drag: 1.5, size: r * rand(0.09, 0.14), life: 1.3, delay: i * 0.07, color: '#FFC22E',
    });
  }
  for (let i = 0; i < count(s, 14); i++) {
    vfx.emit('mote', x + rand(-r, r), stage.benchY + rand(-r * 0.2, r * 0.2), {
      vy: rand(-280, -110), drag: 0.8, size: rand(3, 5.5), life: rand(0.8, 1.3), delay: rand(0, 0.3), color,
    });
  }
}

const STAR_METAL = [
  { name: 'Bronze', color: '#D98E55', deep: '#6E3A14' },
  { name: 'Silver', color: '#AFC0E0', deep: '#44517A' },
  { name: 'Gold', color: '#F2B630', deep: '#7A4A06' },
] as const;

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
      const look = e.kind === 'hammer' ? HAMMER_LOOK_LEVELS.find((l) => l.level === e.level) : undefined;
      const track = { hammer: 'Power', luck: 'Fortune', chisel: 'Buddy' }[e.kind];
      vfx.banner.show({
        icon: 'gem', title: `+${e.gems} GEMS!`,
        sub: look ? `${look.name} unlocked`
          : e.kind === 'hammer' && e.level % POWER_SURGE_EVERY === 0 ? `All pay x${POWER_SURGE_MULT} from now`
          : `${track} ${e.level} milestone`,
        color: '#FF9A3C', deep: '#8E2E0E',
      });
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
      const rank = V4_RANKS.find((q) => q.level === e.level);
      vfx.banner.show({
        key: 'level', icon: 'level', title: `LEVEL ${e.level}!`, sub: rank ? `New rank: ${rank.name}` : 'Artisan level up',
        color: '#2BC8B0', deep: '#0B4F63',
      });
      ascend(s, x, rank ? rank.hue : '#4FF0D8', 5);
      vfx.flare(x, y - r * 0.4, r * 2.4, GEM_TEAL, 0.6);
      vfx.raysAt(x, y, r * 2.4, GEM_TEAL, 1.2);
      s.shake(4);
      confetti(s, 12, stage.benchY + r * 0.4, 14, -Math.PI * 0.34, 0.8);
      confetti(s, layout.width - 12, stage.benchY + r * 0.4, 14, -Math.PI * 0.66, 0.8);
      vfx.ring(x, y, r * 1.7, GEM_TEAL, 0.7);
      beckon(s, anchors(s).level, GEM_TEAL, 8);
      s.cheer();
      break;
    }
    case 'hammer-mastery': {
      const name = e.id === 'standard' ? 'Trusty Hammer' : getHammer(e.id).name;
      const accent = e.id === 'standard' ? '#FFC22E' : getHammer(e.id).accent;
      vfx.banner.show({
        icon: 'hammer', title: `HAMMER MASTERY ${e.level}`, sub: `${name}: +${e.level * 2}% coins`,
        color: '#E8892B', deep: '#6B2A0A',
      });
      const h = s.hammerHead();
      s.spinHammer(2, 1.1);
      vfx.flare(h.x, h.y, r * 1.9, accent, 0.6);
      vfx.raysAt(h.x, h.y, r * 1.7, accent, 1.1);
      hammerSparks(s, accent, 18);
      for (let i = 0; i < e.level; i++) {
        vfx.emit('star5', h.x + (i - (e.level - 1) / 2) * r * 0.22, h.y - r * 0.5, {
          size: r * 0.11, life: 1.4, delay: 0.15 + i * 0.1, color: '#FFC22E', vy: -16,
        });
      }
      break;
    }
    case 'mastery-star': {
      vfx.banner.show({
        key: 'mastery', icon: 'star', title: `MASTERY STAR ${e.stars}`, sub: `+${e.stars}% coins, forever`,
        color: '#8A4BE8', deep: '#2E1070',
      });
      ascend(s, x, '#C79BFF', 3);
      const to = anchors(s).level;
      vfx.stream(x, y - r * 0.5, to.x, to.y, count(s, 12), '#FFE45C', 0.25);
      vfx.ring(to.x, to.y, 58, '#FFE45C', 0.55, 0.85);
      s.cheer();
      break;
    }
    case 'crystal-star': {
      const metal = STAR_METAL[Math.min(3, Math.max(1, e.stars)) - 1]!;
      vfx.banner.show({
        icon: 'crystal', title: `${metal.name.toUpperCase()} STAR`, sub: `${getCrystal(e.crystalId).name}: +0.1% coins`,
        color: metal.color, deep: metal.deep,
      });
      for (let i = 0; i < e.stars; i++) {
        vfx.emit('star5', x + (i - (e.stars - 1) / 2) * r * 0.36, y - r * 0.75, {
          size: r * 0.13, life: 1.5, delay: 0.35 + i * 0.14, color: metal.color, vy: -12,
        });
      }
      twinkles(s, x, y - r * 0.5, r, 10, metal.color, 0.8);
      break;
    }
    case 'skill-learned': {
      const skill = getSkill(e.id);
      vfx.banner.show({
        key: 'skill', icon: 'skill', title: skill.name, sub: e.rank >= skill.max ? `Rank ${e.rank}: mastered!` : `Skill rank ${e.rank}`,
        color: '#3C8CF0', deep: '#122E78',
      });
      ascend(s, x, '#8FD0FF', e.rank >= skill.max ? 5 : 2);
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
