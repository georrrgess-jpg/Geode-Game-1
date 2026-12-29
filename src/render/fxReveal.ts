/**
 * The staged split: contact, the shell answers, the shell gives way alone, and only then the crystal.
 * When each of these happens is written in BEATS, one row for each rarity. A twin rock's second
 * crystal climbs out after the first. Everything is a function of the split's age.
 */
import { bodyFont, displayFont, RARITY_COLOR, RARITY_LABEL } from '../shared/theme';
import type { Stage } from '../shared/layout';
import type { BreakStyle, CrystalDef, FindQuality, GeodeDrawOptions, Layout, Rarity } from '../shared/types';
import { CRYSTALS } from '../data/catalog';
import { GOLDEN_MULT } from '../game/balance';
import { RADIANT_PAY } from '../game/radiant';
import { FLIGHT_TIME, isGreat, JUMP_HOLD, QUALITY_NAME, QUALITY_SCALE } from '../game/find';
import { drawSpecimenSprite, warmSpecimen } from './crystalArt';
import { drawCrystalLight } from './crystalLight';
import { drawRadiantGlints, drawRadiantSprite, RADIANT_GOLD, warmRadiant } from './crystalRadiant';
import { drawRadiantBadge, drawRarityBadge } from './rarity';
import { clamp, easeInOut, easeOutBack, easeOutCubic, hash, sparkle, TAU, type Ctx } from './fxMath';
import { gradeOf, MYTHIC_WORD, mythicFind, mythicTurn, ROOM_ALPHA, roomOf, roomSprite, twinFind, type Grade } from './fxRarity';
import { CRYSTAL_TIPS } from './crystalMeta';
import { drawWord, type ShowWord } from './fxShowcase';
import { backingSprite, drawBurstRays, glowSprite } from './fxSprites';
import { makeCanvas, remember, SpriteCache } from './geodeUtil';
import { payHeight } from './fxPay';
import { Label } from './label';
import { sprite } from './sprites';

export interface Reveal {
  rarity: Rarity;
  golden: boolean;
  miss: boolean;
  /** Seconds the shell holds before it parts. */
  hold: number;
  seed: number;
  crystal: CrystalDef;
  twin: CrystalDef | null;
  style: BreakStyle;
  /** What the shell showed when it hid something rarer, or null. */
  from: Rarity | null;
  quality: FindQuality;
  grams: number;
  best: boolean;
  isNew: boolean;
  newTwin: boolean;
  collected: number;
  mirror: boolean;
  tilt: number;
  /** The shining version of the crystal, and whether it is the first of its kind. */
  radiant?: boolean;
  newRadiant?: boolean;
  /** It lay in a Mega: whatever it is, it gets an ending of that size. */
  mega?: boolean;
  /** Seconds the find is shown; a tap may cut it short. */
  life: number;
  /** 0 while a great find is up at the lens, 1 once it stands on its stand. */
  settle: number;
  /** The rock as the stage draws it (its shell, size and lean), for painters that turn the shell into something else. */
  rock?: GeodeDrawOptions;
}

/** One rarity's break. Every time is in milliseconds from the impact. */
export interface Beat {
  /** The hammer stands on the stone and nothing else moves. */
  contact: number;
  /** How the shell answers: how many cracks run, and how far (px) the rock is lifted meanwhile. */
  cracks: number;
  lift: number;
  /** The shell gives. Just before it everything holds its breath for `still`; after it time runs at half speed for `slow`. */
  burst: number;
  still: number;
  slow: number;
  stones: number;
  /** Waves of its own light running out from the rock. */
  rings: number;
  /** After the burst the shell has the stage to itself this long. */
  alone: number;
  /** How far above the rock's centre the crystal reaches, in radii. */
  rise: number;
  /** The coins set off. */
  coins: number;
}

export const BEATS: Record<Rarity, Beat> = {
  COMMON: { contact: 50, cracks: 1, lift: 0, burst: 180, still: 0, slow: 0, stones: 6, rings: 0, alone: 120, rise: 0.9, coins: 780 },
  RARE: { contact: 60, cracks: 2, lift: 0, burst: 260, still: 0, slow: 0, stones: 10, rings: 1, alone: 180, rise: 1.1, coins: 920 },
  EPIC: { contact: 80, cracks: 14, lift: 10, burst: 480, still: 60, slow: 200, stones: 14, rings: 0, alone: 260, rise: 1.35, coins: 1220 },
  MYTHIC: { contact: 110, cracks: 14, lift: 28, burst: 800, still: 60, slow: 200, stones: 18, rings: 2, alone: 300, rise: 1.6, coins: 1700 },
};
/** What the shining version of any crystal changes about its beats. */
const RADIANT_BEAT: Beat = {
  contact: 110, cracks: 0, lift: 0, burst: 940, still: 180, slow: 0, stones: 0, rings: 0, alone: 400, rise: 1.7, coins: 2000,
};
/** Gold melts: it glows, softens and runs, and nothing flies. */
const GOLDEN_BEAT: Beat = {
  contact: 80, cracks: 0, lift: 0, burst: 480, still: 0, slow: 0, stones: 0, rings: 0, alone: 350, rise: 1.45, coins: 1250,
};
/** The shell of a Radiant turns to glass: from when (s after the impact) and for how long. */
export const RADIANT_GLASS = { from: 0.11, takes: 0.5 } as const;

/** What a Mega adds to a plain find: more stillness before it gives, and a crystal at least this tall. */
const MEGA_BEATS = {
  COMMON: { ...BEATS.COMMON, cracks: 2, burst: 250, rise: 1.6, coins: 850 },
  RARE: { ...BEATS.RARE, burst: 300, rise: 1.6, coins: 960 },
  EPIC: { ...BEATS.EPIC, rise: 1.6 },
  MYTHIC: BEATS.MYTHIC,
} satisfies Record<Rarity, Beat>;

export const beatOf = (r: { rarity: Rarity; golden: boolean; radiant?: boolean; mega?: boolean }): Beat =>
  r.radiant ? RADIANT_BEAT : r.golden ? GOLDEN_BEAT : r.mega ? MEGA_BEATS[r.rarity] : BEATS[r.rarity];
/** These have no blast, only their own quiet way of opening. */
export const soft = (r: Reveal): boolean => !r.miss && (!!r.radiant || r.golden) && !r.mega;

/**
 * How much of the ordinary shell is seen: a Radiant's turns to glass and a Golden's runs away, and both
 * are painted by the find itself.
 */
export function shellLeft(r: Reveal, t: number): number {
  if (!soft(r) || r.hold < 0.1) return 1;
  if (!r.radiant) return t < r.hold ? 1 : 0;
  const k = clamp((beatOf(r).contact / 1000 + t - RADIANT_GLASS.from) / RADIANT_GLASS.takes, 0, 1);
  return r.from && t < stepAt(r) ? 1 : 1 - k * k * (3 - 2 * k);
}

/** What a painter of one kind of find is told. The same object is used for every frame: do not keep it. */
export interface FindMoment {
  ctx: Ctx;
  stage: Stage;
  reveal: Reveal;
  /** Milliseconds from the impact, and seconds since the shell gave (negative before). */
  ms: number;
  since: number;
  color: string;
  width: number;
  calm: boolean;
}
export interface FindPainter {
  /** Behind the shell and the crystal. */
  back?(at: FindMoment): void;
  /** Over the shell, still behind the crystal. */
  front?(at: FindMoment): void;
  /** On the shell itself, while it still holds. */
  skin?(at: FindMoment): void;
  /** Over the crystal's foot. Keep it low: nothing may hide the find. */
  near?(at: FindMoment): void;
}
export type FindKind = Grade | 'RADIANT' | 'TWIN' | 'MEGA';
const painters = new Map<FindKind, FindPainter>();
/** Give a kind of find its own ceremony. The last one registered for a kind is the one shown. */
export function registerFind(kind: FindKind, painter: FindPainter): void {
  painters.set(kind, painter);
}

const moment = {} as FindMoment;
/** Lets the find's own painter draw, on one side of the shell. */
export function paintFind(side: 'back' | 'front' | 'near' | 'skin', ctx: Ctx, stage: Stage, r: Reveal, t: number, width: number, calm: boolean): void {
  const extra = r.mega && !r.miss ? painters.get('MEGA') : undefined;
  const paint = painters.get(roomOf(r) ?? gradeOf(r));
  if ((!paint?.[side] && !extra?.[side]) || r.miss) return;
  moment.ctx = ctx;
  moment.stage = stage;
  moment.reveal = r;
  moment.ms = beatOf(r).contact + t * 1000;
  moment.since = t - r.hold;
  moment.color = revealColor(r);
  moment.width = width;
  moment.calm = calm;
  ctx.save();
  extra?.[side]?.(moment);
  paint?.[side]?.(moment);
  ctx.restore();
}
// (looked up when they paint: these two files know each other)
registerFind('TWIN', { near: (at) => twinFind.near!(at) });
registerFind('MYTHIC', {
  back(at) {
    mythicFind.back!(at);
    mythicFind.near!(at);
  },
});

/** The ending of a Mega: a wheel of gold that opens behind the crystal and stays, with light running round its rim. */
registerFind('MEGA', {
  back({ ctx, stage, since, reveal, calm }) {
    const u = since - beatOf(reveal).alone / 1000;
    if (u <= 0) return;
    const { x, y, r } = stage.geode;
    const k = calm ? 1 : easeOutBack(clamp(u / 0.32, 0, 1), 1.6);
    const R = r * 1.02 * k;
    const cy = y - r * 0.12;
    const base = ctx.globalAlpha * clamp(u / 0.1, 0, 1);
    ctx.globalAlpha = base * 0.85;
    ctx.drawImage(backingSprite(), x - R * 1.12, cy - R * 1.12, R * 2.24, R * 2.24);
    ctx.globalAlpha = base;
    for (const [w, tone] of [[0.17, '#3A1604'], [0.135, '#C97A12'], [0.085, '#FFC93A'], [0.03, '#FFF3B4']] as const) {
      ctx.beginPath();
      ctx.arc(x, cy - (w < 0.05 ? r * 0.012 : 0), R, 0, TAU);
      ctx.lineWidth = r * w;
      ctx.strokeStyle = tone;
      ctx.stroke();
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + (calm ? 0 : since * 0.5);
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * R, cy + Math.sin(a) * R, r * 0.045, 0, TAU);
      ctx.fillStyle = i % 3 ? '#FFF1B0' : '#FF7A2E';
      ctx.fill();
    }
    if (calm) return;
    const run = since * 3.2;
    ctx.globalCompositeOperation = 'lighter';
    const s = r * 0.3;
    for (const turn of [0, Math.PI]) {
      ctx.drawImage(glowSprite('#FFE58A'), x + Math.cos(run + turn) * R - s, cy + Math.sin(run + turn) * R - s, s * 2, s * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
  },
});

/** A great find gets the one beat: it comes to the lens, is named, and settles. */
export const great = (r: Reveal): boolean => !r.miss && !r.twin && (!!r.radiant || !!r.mega || isGreat(r.rarity, r.golden, r.isNew));
/** A held find stays on its stand until the choice about it is made. */
const offered = (r: Reveal): boolean => r.rarity === 'EPIC' || r.rarity === 'MYTHIC';
/** The first find of a crystal has left for the Crystals tab. */
export const flown = (r: Reveal, t: number): boolean => (r.isNew || r.newTwin) && !offered(r) && !r.mega && t >= r.life - FLIGHT_TIME;
/** When a disguised shell shows its true colour. */
export const stepAt = (r: Reveal): number => (r.from ? r.hold * 0.5 : 0);

export function splitHold(rarity: Rarity, golden: boolean, auto: boolean, fever: boolean, jump = false, radiant = false, mega = false): number {
  if (auto) return 0;
  // (the split's own clock starts once the contact is over)
  const beat = beatOf({ rarity, golden, radiant, mega });
  const base = (beat.burst - beat.contact) / 1000;
  return fever ? Math.min(0.05, base) : base + (jump ? JUMP_HOLD : 0);
}

/** The split age handed to the geode art: null (still whole) while the shell holds, and slow at first for a great find. */
export function warpSplit(t: number, r: Reveal | null): number | null {
  const u = t - (r?.hold ?? 0);
  if (u < 0) return null;
  const slow = r && !r.miss ? beatOf(r).slow / 1000 : 0;
  return u < slow ? u * 0.5 : u - slow * 0.5;
}

export function revealColor(r: Reveal): string {
  if (r.radiant) return RADIANT_GOLD;
  if (r.golden) return '#FFC82E';
  // an Epic shines in its crystal's own colour: purple stays on its badge
  return r.rarity === 'COMMON' ? r.crystal.color2 : r.rarity === 'EPIC' ? r.crystal.color : RARITY_COLOR[r.rarity];
}

export const rankOf = (r: Reveal): number => (r.golden || r.radiant ? 2 : { COMMON: 0, RARE: 1, EPIC: 2, MYTHIC: 3 }[r.rarity]);

/** How far the fan turns (radians) before its picture is redrawn: under two pixels near its bright heart. */
const DIM_STEP = 0.016;
let dimCanvas: HTMLCanvasElement | null = null;
let dimKey = '';

/**
 * Behind everything: the room takes the find's colour and a spotlight finds the rock. A stretched,
 * turning picture over the whole stage is the dearest thing a break draws, so it is painted to a
 * canvas of the stage's size only when it has visibly changed, and copied from there. It stays put
 * while the camera shakes: in light this soft that cannot be seen.
 */
/** Has the colour of the room come up in full, and does it stand still? Then it can be kept with the picture of the room. */
export function dimStands(r: Reveal, t: number): boolean {
  if (r.miss) return false;
  const kind = roomOf(r);
  return !!kind && kind !== 'EPIC' && t - (kind === 'RARE' || kind === 'TWIN' ? r.hold : stepAt(r)) >= dimTime(kind);
}
const dimTime = (kind: string): number => (kind === 'RARE' || kind === 'MYTHIC' ? 0.2 : kind === 'RADIANT' ? 0.45 : 0.3);

export function drawRevealDim(ctx: Ctx, stage: Stage, layout: Layout, r: Reveal, t: number): void {
  if (r.miss) return;
  // nothing for a Common; a Rare colours the room as it opens; a great one darkens it while the shell strains
  const kind = roomOf(r);
  if (!kind) return;
  t -= kind === 'RARE' || kind === 'TWIN' ? r.hold : stepAt(r);
  if (t < 0) return;
  const a = ROOM_ALPHA[kind] * clamp(t / dimTime(kind), 0, 1);
  if (a <= 0) return;
  const { x, y } = stage.geode;
  const size = Math.max(layout.width * 2.3, stage.geode.r * 8.4);
  // only the stage band is ever seen, so only that band is blended
  const left = Math.max(0, x - size / 2);
  const right = Math.min(layout.width, x + size / 2);
  const top = Math.max(y - size / 2, stage.y - 24);
  const foot = Math.min(y + size / 2, stage.y + stage.h + 24);
  const dpr = layout.dpr;
  // the fan turns slowly behind an Epic
  const turns = kind === 'EPIC';
  const turn = turns ? Math.round((t * 0.32) / DIM_STEP) * DIM_STEP : 0;
  const px = Math.round(left * dpr);
  const py = Math.round(top * dpr);
  const pw = Math.max(1, Math.round(right * dpr) - px);
  const ph = Math.max(1, Math.round(foot * dpr) - py);
  const key = `${kind}|${r.crystal.color}|${turn.toFixed(3)}|${px},${py},${pw},${ph}|${x},${y},${size},${dpr}`;
  if (!dimCanvas) dimCanvas = makeCanvas(pw, ph);
  if (key !== dimKey) {
    // (first: a rehearsal that runs out of its ration here must not leave an empty room behind)
    const img = roomSprite(kind, r.crystal.color);
    dimKey = key;
    if (dimCanvas.width !== pw || dimCanvas.height !== ph) {
      dimCanvas.width = pw;
      dimCanvas.height = ph;
    }
    const c = dimCanvas.getContext('2d')!;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, pw, ph);
    c.setTransform(dpr, 0, 0, dpr, -px, -py);
    if (turns) {
      c.translate(x, y);
      c.rotate(turn);
      c.drawImage(img, -size * 0.55, -size * 0.55, size * 1.1, size * 1.1);
    } else {
      c.drawImage(img, x - size / 2, y - size / 2, size, size);
    }
  }
  ctx.save();
  ctx.globalAlpha *= a;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(dimCanvas, px, py);
  ctx.restore();
}

/** Behind the crystal, over the stone's own glow: a slim column of light, and what stands round the find. */
export function drawRevealRays(ctx: Ctx, stage: Stage, r: Reveal, t: number, calm: boolean): void {
  const u = t - r.hold;
  if (r.miss) return;
  if (u <= 0) return paintFind('back', ctx, stage, r, t, stage.w, calm);
  const rank = rankOf(r);
  const { x, y } = stage.geode;
  const R = stage.geode.r;
  // (a Mythic has its column, a Radiant its prism, and gold needs no light but its own)
  if (rank === 1 || (rank === 2 && !soft(r))) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha *= clamp(u / 0.2, 0, 1) * (1 - 0.4 * clamp(u - 0.6, 0, 1)) * (0.4 + rank * 0.12);
    const wide = R * (0.3 + rank * 0.12);
    ctx.drawImage(glowSprite(revealColor(r)), x - wide, y - R * 1.6, wide * 2, R * 2.4);
    ctx.restore();
  }
  paintFind('back', ctx, stage, r, t, stage.w, calm);
}

/** In front: the true colour of a disguised shell breaking through, and what drifts up afterwards. */
export function drawRevealFront(ctx: Ctx, stage: Stage, r: Reveal, t: number, time: number, calm: boolean): void {
  const { x, y } = stage.geode;
  const R = stage.geode.r;
  const color = revealColor(r);
  const rank = rankOf(r);
  ctx.save();
  const since = t - stepAt(r);
  if (!r.miss && r.from && since >= 0 && since < 0.3) {
    const p = since / 0.3;
    const w = R * (0.9 + easeOutCubic(p) * 0.7);
    ctx.globalAlpha = 1 - p;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2 + R * 0.1 * (1 - p);
    ctx.beginPath();
    ctx.arc(x, y, w, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  const u = t - r.hold;
  if (u > 0 && !r.miss) {
    // motes of the find's colour streaming upwards
    if (!calm) {
      const n = soft(r) ? 0 : [0, 2, 5, 6][rank]!;
      ctx.globalCompositeOperation = 'lighter';
      const img = glowSprite(color);
      for (let i = 0; i < n; i++) {
        const phase = (u * (0.55 + hash(i + r.seed) * 0.5) + hash(i * 7.3)) % 1;
        const side = hash(i * 3.1 + r.seed) - 0.5;
        const px = x + (side + Math.sign(side) * 0.45) * R * 1.7 + Math.sin(time * 2 + i) * R * 0.07;
        const py = y + R * 0.6 - phase * R * 2.3;
        const s = R * (0.06 + hash(i * 5.9) * 0.07);
        ctx.globalAlpha = Math.sin(phase * Math.PI) * clamp(u / 0.3, 0, 1);
        ctx.drawImage(img, px - s, py - s * 1.6, s * 2, s * 3.2);
        sparkle(ctx, px, py, s * 0.55, '#FFFFFF');
      }
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  ctx.restore();
}

/** How far the opened shell goes into shade while the find stands before it. */
const SHADE = 0.4;
let shadeImg: HTMLCanvasElement | null = null;
/** Over the opened shell, under the crystal: whatever colour the two share, one is lit and the other is not. */
export function drawFindShade(ctx: Ctx, stage: Stage, r: Reveal, t: number): void {
  if (r.miss) return;
  // (once the light has gone: laid over what is still white it would make it grey)
  const u = t - r.hold - beatOf(r).alone / 1000 - 0.1;
  if (u <= 0) return;
  if (!shadeImg) {
    const img = makeCanvas(128, 128);
    const c = img.getContext('2d')!;
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(16,7,16,1)');
    g.addColorStop(0.68, 'rgba(16,7,16,0.96)');
    g.addColorStop(0.86, 'rgba(16,7,16,0.4)');
    g.addColorStop(1, 'rgba(16,7,16,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
    shadeImg = img;
  }
  const { x, y, r: R } = stage.geode;
  // only the middle: the glittering insides stay bright on both sides of it
  const wide = R * (r.twin ? 1.7 : 1.05);
  const top = y - R * 1.3;
  ctx.save();
  ctx.globalAlpha *= SHADE * clamp(u / 0.22, 0, 1);
  ctx.drawImage(shadeImg, x - wide, top, wide * 2, stage.benchY + R * 0.42 - top);
  ctx.restore();
}

const RIM_PX = 300;
/** How much of the rim's picture the crystal itself takes: the rest is its light. */
const RIM_FILL = 0.86;
const rims = new SpriteCache(6, 600_000);
/** A thin rim of light round a crystal, in the tone it does not have itself: warm for a cool one and cool for a warm one. */
function rimSprite(c: CrystalDef, rest: number): HTMLCanvasElement {
  const key = `${c.id}|${sprite(`crystal/${c.id}`) ? 1 : 0}`;
  return rims.get(key, RIM_PX, RIM_PX, (g) => paintRim(g, c, rest));
}

function paintRim(g: Ctx, c: CrystalDef, rest: number): void {
  const red = parseInt(c.color.slice(1, 3), 16);
  const blue = parseInt(c.color.slice(5, 7), 16);
  const size = RIM_PX * RIM_FILL;
  g.shadowColor = red > blue + 24 ? '#C9F6FF' : '#FFEFC2';
  for (const blur of [3, 3, 4, 14]) {
    g.shadowBlur = blur;
    g.shadowOffsetX = blur < 10 ? -1 : 0;
    g.shadowOffsetY = blur < 10 ? -1 : 0;
    drawSpecimenSprite(g, c, RIM_PX / 2, RIM_PX / 2, size, rest, false);
  }
}

const sheens = new SpriteCache(6, 600_000);
/** The same crystal with the lamp full on it. Only a band of it is ever shown: see sweep(). */
const sheenSprite = (c: CrystalDef, rest: number): HTMLCanvasElement =>
  sheens.get(`${c.id}|${sprite(`crystal/${c.id}`) ? 1 : 0}`, RIM_PX, RIM_PX, (g) => {
    drawSpecimenSprite(g, c, RIM_PX / 2, RIM_PX / 2, RIM_PX * RIM_FILL, rest, false);
    // the facets stay: light on them, not paint over them
    for (const [mode, a] of [['overlay', 0.8], ['source-atop', 0.3]] as const) {
      g.globalCompositeOperation = mode;
      g.fillStyle = `rgba(255,255,255,${a})`;
      g.fillRect(0, 0, RIM_PX, RIM_PX);
    }
    // (an overlay also paints where there was nothing)
    g.globalCompositeOperation = 'destination-in';
    drawSpecimenSprite(g, c, RIM_PX / 2, RIM_PX / 2, RIM_PX * RIM_FILL, rest, false);
  });
/** Half widths of the band, one laid over the other, so that it is soft on both sides. */
const BAND = [0.15, 0.1, 0.055] as const;
const SLANT = 0.16;
/** A slanting band of light runs over a crystal of this size, standing at the origin: `k` from 0 to 1. */
function sweep(ctx: Ctx, img: HTMLCanvasElement, size: number, k: number): void {
  if (k <= 0 || k >= 1) return;
  const full = size / RIM_FILL;
  const mid = -0.75 + 1.5 * k;
  const base = ctx.globalAlpha;
  for (const half of BAND) {
    const from = Math.max(-0.5, mid - half - SLANT);
    const to = Math.min(0.5, mid + half + SLANT);
    if (to <= from) continue;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo((mid - half + SLANT) * full, -full / 2);
    ctx.lineTo((mid + half + SLANT) * full, -full / 2);
    ctx.lineTo((mid + half - SLANT) * full, full / 2);
    ctx.lineTo((mid - half - SLANT) * full, full / 2);
    ctx.closePath();
    ctx.clip();
    ctx.globalAlpha = base * 0.42;
    ctx.drawImage(img, (from + 0.5) * RIM_PX, 0, (to - from) * RIM_PX, RIM_PX, from * full, -full / 2, (to - from) * full, full);
    ctx.restore();
  }
}

/** The sprite of a find is painted once at this size (radii); every quality is drawn from it. */
const PAINTED = 1.9;
const TWIN_SIZE = 1.42;
/** The second one of a pair comes up this much later (s), and they stand this far apart (px). */
export const TWIN_LATE = 0.26;
const TWIN_GAP = 20;
/** Where the finds stand at most: their foot, below the rock's centre. */
export const STAND = 0.66;
/** How high the sum stands above the plate. */
const PAY_GAP = 8;
/** The row of the sum: its lower edge. */
export const payFootOf = (stage: Stage): number => plateTop(stage) - PAY_GAP;
/** A find that is paid at once stands above its sum, which would hide its foot; one that is offered has the bench to itself. */
const standOf = (stage: Stage, r: Reveal): number =>
  offered(r) && !r.golden && !r.radiant && !r.isNew && !r.newTwin ? STAND : Math.min(STAND, (payFootOf(stage) - payHeight(stage.geode.r) - stage.geode.y) / stage.geode.r + 0.05);

/**
 * How tall the find stands, in radii: its rarity says how far it reaches above the rock's centre, and a
 * better piece is a little larger. It never grows into the band where its name is said.
 */
function heroSize(stage: Stage, r: Reveal, foot: number): number {
  const wide = stage.w > stage.h * 2;
  const top = r.rarity === 'COMMON' && !r.golden && !r.radiant && !r.mega || wide ? stage.y + 6 : stage.news.y + stage.news.h + 1;
  const room = (stage.geode.y - top) / stage.geode.r + foot;
  return Math.min(room, (beatOf(r).rise + (STAND + foot) / 2) * (0.5 + 0.5 * QUALITY_SCALE[r.quality]!));
}

/** How tall each of a pair stands (radii), and how far from the middle its own middle is (px). */
export const twinSize = (stage: Stage): number => Math.min(TWIN_SIZE, (stage.geode.y - stage.y - 6) / stage.geode.r + STAND);
export const twinApart = (stage: Stage): number => (twinSize(stage) * stage.geode.r * 0.9 + TWIN_GAP) / 2;

/**
 * The star of the moment: the find grows out of the stone and is held above it on a dark backing,
 * so it reads on any rock, ice included. A great one comes right up to the lens first and then
 * settles on its stand; it is never shown again after that.
 */
export function drawHero(ctx: Ctx, stage: Stage, r: Reveal, t: number, time: number, calm: boolean): void {
  if (r.miss) return;
  const { x, y } = stage.geode;
  const R = stage.geode.r;
  // glass and running gold show it as they give way; any other shell has the stage to itself first
  const bare = soft(r) && !r.twin && r.hold > 0.1;
  const u = t - r.hold - (bare ? 0 : beatOf(r).alone / 1000);
  if (u <= 0) {
    // paint them before they are needed, not on their first frame
    if (warmSpecimen(ctx, r.crystal, R * PAINTED)) return;
    rimSprite(r.crystal, R * PAINTED);
    sheenSprite(r.crystal, R * PAINTED);
    if (r.radiant && t < 0.05) warmRadiant(ctx, r.crystal, R * PAINTED);
    if (r.twin) {
      warmSpecimen(ctx, r.twin, R * PAINTED);
      rimSprite(r.twin, R * PAINTED);
      sheenSprite(r.twin, R * PAINTED);
    }
    return;
  }
  if (flown(r, t)) return paintFind('near', ctx, stage, r, t, stage.w, calm);
  const above = standOf(stage, r);
  const big = great(r);
  // it stands on the bench, and lifts a little as its sum comes in under it
  const lift = clamp((t - payAt(r, false) + 0.16) / 0.2, 0, 1);
  const stand = big || calm ? above : STAND + (above - STAND) * lift * lift * (3 - 2 * lift);
  if (r.twin) {
    // side by side at one size, each over its own half of the shell
    const size = twinSize(stage) * R;
    const apart = twinApart(stage);
    // (a frame's shape fills about nine tenths of its square)
    drawFind(ctx, r, r.crystal, x - apart, y + R * stand, size, R, u, time, calm, r.crystal.color2, 0);
    drawFind(ctx, r, r.twin, x + apart, y + R * stand, size, R, u - TWIN_LATE, time + 1.3, calm, r.twin.color2, 0);
    paintFind('near', ctx, stage, r, t, stage.w, calm);
    return;
  }
  // a great one stands lower, before the shell: it is the larger for it
  const foot = big && above === STAND ? 0.88 : stand;
  const rest = heroSize(stage, r, big ? foot : above) * R;
  if (!big) {
    drawFind(ctx, r, r.crystal, x, y + R * foot, rest, R, u, time, calm, revealColor(r), r.tilt * 0.6);
    return;
  }
  const k = r.settle * r.settle * (3 - 2 * r.settle);
  const sway = calm ? 0 : Math.sin(u * 3.1) * 0.03 * (1 - k);
  let size = rest * (1 - 0.14 * k);
  let at = y + R * (foot + (stand - foot) * k);
  if (bare) {
    // it stood inside all along: from there it grows and rises, without a jump
    const g = calm ? 1 : easeInOut(clamp((u - (r.radiant ? 0.06 : 0.2)) / (r.radiant ? 0.95 : 0.5), 0, 1));
    const inside = r.radiant ? R * 1.32 : R * 1.3;
    size = inside + (size - inside) * g;
    at = y + R * 0.02 + inside / 2 + (at - y - R * 0.02 - inside / 2) * g;
  } else if (r.rarity === 'MYTHIC' && !r.golden && !calm) {
    // right up to the lens, a breath too close, and back to its place
    const close = clamp(u / 0.95, 0, 1);
    size *= 1 + 0.16 * Math.sin(close * Math.PI) ** 2;
  }
  drawFind(ctx, r, r.crystal, x, at, size, R, u, time, calm, revealColor(r), sway);
  paintFind('near', ctx, stage, r, t, stage.w, calm);
}

/** A plain find's leap: how high (radii), when it is at the top and when it lands (s after it shows). */
const LEAP = 0.42;
const LEAP_TOP = 0.13;
export const LEAP_LAND = 0.25;

function drawFind(
  ctx: Ctx, r: Reveal, c: CrystalDef, x: number, foot: number, full: number, R: number, u: number, time: number, calm: boolean,
  light: string, lean: number,
): void {
  if (u <= 0) return;
  const bare = soft(r) && !r.twin && r.hold > 0.1;
  const mythic = r.rarity === 'MYTHIC' && !r.golden && !r.radiant && !r.twin;
  // a plain find is thrown up and comes down on the bench with its whole weight
  const plain = !calm && r.rarity === 'COMMON' && !soft(r) && !r.mega && !r.twin;
  const up = clamp(u / LEAP_TOP, 0, 1);
  const down = clamp((u - LEAP_TOP) / (LEAP_LAND - LEAP_TOP), 0, 1);
  const leap = plain ? R * LEAP * (up * (2 - up) - down * down) : 0;
  const since = u - LEAP_LAND;
  const give = plain && since > 0 ? 0.17 * Math.cos(since * 24) * Math.exp(-since * 13) : 0;
  // an Epic grows as its shards come back to it: see hangingShards()
  const late = !calm && r.rarity === 'EPIC' && !r.twin && !r.golden && !r.radiant ? 0.08 : 0;
  const rise = bare ? 1 : easeOutCubic(clamp((u - late) / (plain ? LEAP_TOP : 0.34), 0, 1));
  const size = bare ? full : plain ? full * (0.35 + 0.65 * rise) : full * easeOutBack(clamp((u - late) / (mythic ? 0.42 : 0.32), 0, 1), mythic ? 1.2 : 1.7);
  const bob = calm ? 0 : Math.sin(time * 2.1) * R * 0.022 * clamp((u - 0.5) / 0.3, 0, 1);
  // it comes up out of the light between the halves
  const deep = plain || bare ? 0.3 : 0.55;
  const cy = foot - (size * (1 - give)) / 2 + (1 - rise) * R * deep + bob - leap;
  const back = clamp(u / 0.12, 0, 1);
  // tipped as it comes, upright as it stands
  const hand = r.seed & 1 ? 1 : -1;
  const tip = calm || bare || mythic ? 0
    : plain ? hand * (0.2 * Math.sin(clamp(u / LEAP_LAND, 0, 1) * Math.PI) + (since > 0 ? 0.075 * Math.sin(since * 21) * Math.exp(-since * 8) : 0))
    : hand * (0.34 * (1 - rise) + 0.09 * Math.sin(u * 13) * Math.exp(-u * 5));
  const good = r.quality;
  ctx.save();
  const base = ctx.globalAlpha;
  if (good === 3) {
    // only a Flawless one has its own star of light
    const star = size * (0.95 + 0.04 * Math.sin(time * 4));
    ctx.save();
    ctx.translate(x, cy);
    ctx.rotate(calm ? 0 : time * 0.5);
    ctx.scale(star, star);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = base * back * 0.6;
    drawBurstRays(ctx, '#FFF3B0');
    ctx.restore();
  }
  // a soft shade under the find only: the opened shell beside it stays solid
  const br = size * 0.52;
  ctx.globalAlpha = base * back * 0.6;
  ctx.drawImage(backingSprite(), x - br, cy - br, br * 2, br * 2);
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = base * back * (0.12 + good * 0.08);
  const halo = size * (0.62 + good * 0.05);
  ctx.drawImage(glowSprite(light), x - halo, cy - halo, halo * 2, halo * 2);
  const birth = calm || bare ? 0 : clamp(1 - u / 0.3, 0, 1);
  if (birth > 0) {
    // the light it is born from
    const s = R * (0.75 + 0.35 * (1 - birth));
    ctx.globalAlpha = base * 0.85 * birth;
    ctx.drawImage(glowSprite('#FFF8E6'), x - s, cy - s, s * 2, s * 2);
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = base;
  // a Mythic turns right round before our eyes; any other swings its face to us as it rises
  const face = bare || calm ? 1 : mythic ? mythicTurn(u) : 1 - 0.32 * (1 - easeOutCubic(clamp(u / 0.32, 0, 1)));
  ctx.save();
  ctx.translate(x, cy);
  ctx.rotate(lean + tip);
  ctx.scale(face * (r.mirror ? -1 : 1) * (1 + give * 0.6), 1 - give);
  const shines = !!r.radiant && c === r.crystal;
  const rim = size / RIM_FILL;
  ctx.globalAlpha = base * back;
  ctx.drawImage(rimSprite(c, R * PAINTED), -rim / 2, -rim / 2, rim, rim);
  ctx.globalAlpha = base;
  if (shines) drawRadiantSprite(ctx, c, 0, 0, size, R * PAINTED, time);
  else {
    drawSpecimenSprite(ctx, c, 0, 0, size, R * PAINTED, false);
    // the light that wanders over its facets, as in the Crystals cabinet
    if (!calm) drawCrystalLight(ctx, c, 0, 0, size, time, clamp((u - 0.15) / 0.4, 0, 1));
    // it stands, and catches the light: once at once, and again for as long as it is shown
    const stood = u - (mythic ? 0.95 : plain ? LEAP_LAND + 0.05 : 0.34);
    if (!calm && stood > 0) sweep(ctx, sheenSprite(c, R * PAINTED), size, (stood % 1.9) / 0.42);
  }
  ctx.restore();
  // small glints on its own points: the better the piece, the more of them
  if (shines && u > 0.3) drawRadiantGlints(ctx, c, x, cy, size, time, r.mirror);
  const tips = CRYSTAL_TIPS[c.id];
  if (tips && !calm && !shines) {
    const n = Math.min(tips.length, 1 + good);
    for (let i = 0; i < n; i++) {
      const wave = Math.sin(time * 2.7 + i * 2.1 + r.seed);
      if (wave < 0.4 || u < 0.4) continue;
      const spot = tips[i]!;
      sparkle(ctx, x + (spot[0] * size * (r.mirror ? -1 : 1)) / 2, cy + (spot[1] * size) / 2, R * (0.1 + good * 0.025) * ((wave - 0.4) / 0.6), '#FFFFFF');
    }
  }
  if (good === 3 && !calm) {
    const p = clamp((u - 0.3) / 0.45, 0, 1);
    if (p > 0 && p < 1) sparkle(ctx, x + size * 0.2, cy - size * 0.34, size * 0.36 * Math.sin(p * Math.PI), '#FFFFFF', p * 0.5);
  }
  ctx.restore();
}

const plates = new Map<string, HTMLCanvasElement>();

function plateBody(ctx: Ctx, width: number, h: number, colour: string, golden: boolean): void {
  ctx.beginPath();
  ctx.roundRect(0, 0, width, h, h / 2);
  if (golden) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#FFF0A0');
    g.addColorStop(0.45, '#FFC630');
    g.addColorStop(1, '#D98608');
    ctx.fillStyle = g;
  } else ctx.fillStyle = '#220f08';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = golden ? '#5A2A06' : colour;
  ctx.stroke();
}

/** Write `parts` centred on (x, y), shrunk together until they fit `room`. */
function writeLine(ctx: Ctx, parts: ReadonlyArray<readonly [string, number, string]>, x: number, y: number, room: number, gap: number): void {
  const measure = (k: number): number => parts.reduce((w, [text, size]) => {
    ctx.font = displayFont(size * k);
    return w + ctx.measureText(text).width;
  }, gap * (parts.length - 1) * k);
  let k = 1;
  const wide = measure(1);
  if (wide > room) k = room / wide;
  let at = x - measure(k) / 2;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (const [text, size, colour] of parts) {
    ctx.font = displayFont(size * k);
    ctx.fillStyle = colour;
    ctx.fillText(text, at, y);
    at += ctx.measureText(text).width + gap * k;
  }
}

/** A stamp hangs on the plate's right corner: the words of the plate leave it this much room. */
const STAMP = 50;
const SHELF_STAMP = 94;
/** The first of its kind, alone on its plate: it is stamped for the cabinet. */
const forShelf = (r: Reveal): boolean => r.isNew && !r.twin;
const stampRoom = (r: Reveal): number => (!stamped(r) ? 0 : forShelf(r) ? SHELF_STAMP : STAMP);
/** Seconds after the plate at which that stamp lands. */
const SHELF_LANDS = 0.42;
const stamped = (r: Reveal): boolean => !r.twin && (r.isNew || !!r.newRadiant || !!r.best);

/** The find's rank and name, painted once: the rarity's shape, colour and word together. A twin's holds both names. */
function plateSprite(r: Reveal, width: number, h: number, dpr: number): HTMLCanvasElement {
  const key = `${r.crystal.id}|${r.twin?.id ?? ''}|${r.golden}|${r.radiant ? 1 : 0}|${stampRoom(r)}|${Math.round(width)}|${Math.round(h)}|${dpr}`;
  let canvas = plates.get(key);
  if (canvas) return canvas;
  const pad = 3;
  canvas = makeCanvas(Math.ceil((width + pad * 2) * dpr), Math.ceil((h + pad * 2) * dpr));
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);
  ctx.translate(pad, pad);
  const colour = RARITY_COLOR[r.crystal.rarity];
  // one alone is named on gold; a twin's plate keeps both names readable
  const gilt = r.golden || (!!r.radiant && !r.twin);
  plateBody(ctx, width, h, colour, gilt);
  if (r.twin) {
    ctx.fillStyle = 'rgba(255,244,220,0.35)';
    ctx.fillRect(width / 2 - 1, h * 0.18, 2, h * 0.64);
    [r.crystal, r.twin].forEach((c, i) => {
      const left = (width / 2) * i;
      const at = left + (i ? h * 0.42 : h * 0.5);
      if (r.radiant && !i) drawRadiantBadge(ctx, at, h / 2, h * 0.34);
      else drawRarityBadge(ctx, c.rarity, at, h / 2, h * 0.34);
      const from = left + h * (i ? 0.82 : 0.9);
      const to = left + width / 2 - h * (i ? 0.4 : 0.14);
      writeLine(ctx, [[c.name, h * 0.36, c.rarity === 'COMMON' ? '#FFF4DC' : RARITY_COLOR[c.rarity]]], (from + to) / 2, h * 0.53, to - from, 0);
    });
    return remember(plates, key, canvas, 12);
  }
  if (r.radiant) drawRadiantBadge(ctx, h * 0.52, h / 2, h * 0.42);
  else drawRarityBadge(ctx, r.crystal.rarity, h * 0.54, h / 2, h * 0.5);
  const free = stampRoom(r);
  const rank: readonly [string, number, string] = r.radiant
    ? [`Radiant x${RADIANT_PAY}`, h * 0.33, '#8A2B04'] : r.golden
    ? [`Golden x${GOLDEN_MULT}`, h * 0.33, '#8A2B04'] : [RARITY_LABEL[r.crystal.rarity], h * 0.32, colour];
  writeLine(ctx, [rank, [r.crystal.name, h * 0.38, gilt ? '#3A1604' : '#FFF4DC']], h * 0.5 + (width - free) / 2 - h * 0.12, h * 0.36, width - free - h * 1.55, h * 0.2);
  return remember(plates, key, canvas, 12);
}

/** The line under the name is this very find's: its weight, its quality and the count of kinds. */
const detail = new Label();
let detailSays = '';
const DETAIL_W = 230;
const DETAIL_H = 20;

function writeDetail(r: Reveal, size: number, dpr: number): void {
  const weight = `${r.grams} g, ${QUALITY_NAME[r.quality]}`;
  const count = r.isNew ? `${r.collected} / ${CRYSTALS.length}` : '';
  const gilt = r.golden || !!r.radiant;
  const says = `${weight}|${count}|${gilt}|${size}|${dpr}`;
  if (says === detailSays) return;
  const tone = gilt ? '#5A2206' : ['#D9C8AE', '#F3E4C6', '#FFD452', '#8DFFF0'][r.quality]!;
  detail.paint(DETAIL_W, DETAIL_H, dpr, (c) => {
    c.font = bodyFont(size, 900);
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    const a = c.measureText(weight).width;
    const b = count ? c.measureText(count).width + size * 1.1 : 0;
    c.fillStyle = tone;
    c.fillText(weight, -(a + b) / 2, 0);
    if (!count) return;
    c.fillStyle = gilt ? '#8A2B04' : '#FFD452';
    c.fillText(count, -(a + b) / 2 + a + size * 1.1, 0);
  });
  detailSays = says; // only now: a rehearsal may be cut short while it paints
}

/** When the name comes, after the shell gives: the crystal has been seen by then. */
export const nameAt = (r: Reveal): number => beatOf(r).alone / 1000 + (great(r) ? 0.2 : 0.16);

/**
 * The find's name, once it has risen. It takes the place of the resting sweep meter (drawn after
 * it, in stage coordinates), so nothing of the opened rock or the crystal is ever covered.
 */
export function drawRevealPlate(ctx: Ctx, stage: Stage, r: Reveal, t: number, calm: boolean): void {
  if (r.miss) return;
  const { x, y, w, h } = stage.bar;
  // a touch larger than the meter, so its needle and end studs do not peep out round the edges
  const width = Math.min(w + 26, stage.w - 10);
  const tall = h + 20;
  const dpr = ctx.getTransform().a;
  const small = Math.max(11, tall * 0.25);
  // written on a quiet frame before it shows
  if (!r.twin) writeDetail(r, small, dpr);
  const age = t - r.hold - nameAt(r);
  const k = clamp(age / 0.2, 0, 1);
  if (k <= 0) return;
  const img = plateSprite(r, width, tall, dpr);
  const pop = calm ? 1 : easeOutBack(k, 2);
  const cy = y + h / 2 - 3;
  ctx.save();
  ctx.globalAlpha *= clamp(k * 2, 0, 1);
  ctx.save();
  ctx.translate(x + w / 2, cy);
  ctx.scale(pop, pop);
  // the stamp's blow goes through the plate
  const hit = forShelf(r) && !calm ? age - SHELF_LANDS : -1;
  if (hit > 0 && hit < 0.4) ctx.translate(0, Math.exp(-hit * 11) * Math.cos(hit * 36) * 3);
  ctx.drawImage(img, -img.width / dpr / 2, -img.height / dpr / 2, img.width / dpr, img.height / dpr);
  if (!r.twin) detail.draw(ctx, tall * 0.4 - stampRoom(r) / 2, tall * 0.23);
  ctx.restore();
  // The stamp comes down a moment later, where the sum never reaches: on the plate's lower corner, or,
  // as two names fill the plate of a twin, on the shell above its own crystal.
  const { x: gx, y: gy, r: R } = stage.geode;
  const right = x + w / 2 + width / 2;
  const high = gy - R * 0.62;
  // (a pair's stamps hang on its crystals, and go when they do)
  const gone = !!r.twin && flown(r, t);
  if (forShelf(r)) {
    const [sx, sy, since] = [right - 43, cy, age - SHELF_LANDS + 0.13];
    drawWord(ctx, 'shelf', dpr, sx, sy, since, 9, calm, Infinity, -0.06);
    // sparks jump from under it as it lands, then one more now and then while it is read
    const fly = clamp((age - SHELF_LANDS) / 0.5, 0, 1);
    if (!calm && fly > 0 && fly < 1) {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + 0.3;
        const far = easeOutCubic(fly);
        sparkle(ctx, sx + Math.cos(a) * (30 + 26 * far), sy + Math.sin(a) * (12 + 20 * far), (i % 2 ? 6 : 9) * (1 - fly), i % 2 ? '#FFD23F' : '#FFFFFF', fly);
      }
    }
    const wink = (age - SHELF_LANDS) % 0.9;
    if (!calm && age > SHELF_LANDS + 0.6 && wink < 0.4) sparkle(ctx, sx + 34, sy - 13, 9 * Math.sin((wink / 0.4) * Math.PI), '#FFFFFF');
  } else if (!gone && (r.isNew || r.newRadiant || r.best)) {
    const at = r.twin ? gx - R * 0.55 : right - (r.isNew || r.newRadiant ? 30 : 39);
    drawWord(ctx, r.isNew || r.newRadiant ? 'new' : 'best', dpr, at, r.twin ? high : cy + tall / 2 - (stage.h < 270 ? 16 : 8), age - 0.16, 9, calm, Infinity, -0.05);
  }
  if (r.newTwin && !gone) drawWord(ctx, 'new', dpr, gx + R * 0.65, high, age - 0.24, 9, calm, Infinity, 0.05);
  ctx.restore();
}

const RANK_WORD = { COMMON: null, RARE: 'rare', EPIC: 'epic', MYTHIC: 'mythic' } as const;
/** The verdict on the blow has left the band by then (s after the burst). */
const RANK_AT = 0.15;
/** A cap that flips over needs a little longer to be out of the band. */
const RANK_AT_LID = 0.22;
/** The pieces of a Mega are half as large again. */
const RANK_AT_MEGA = 0.32;

const rankWord = (r: Reveal): ShowWord | null =>
  r.miss || (r.twin && !r.from && !r.radiant) ? null : r.radiant ? 'radiant' : r.golden ? 'golden' : r.mega && r.rarity !== 'MYTHIC' ? 'mega' : RANK_WORD[r.rarity];

/**
 * What the band of news says about the find: "Upgraded" as the shell changes colour, then its rank. One at
 * a time, and never over the rock: `band` is the middle of the band and the most a word may take of it.
 */
export function drawRevealWords(
  ctx: Ctx, r: Reveal, t: number, band: { x: number; y: number; maxWidth: number }, dpr: number, calm: boolean,
): void {
  if (r.miss) return;
  const at = rankAt(r);
  if (r.from) {
    const from = Math.max(stepAt(r) + 0.05, WORD_FREE);
    drawWord(ctx, 'upgraded', dpr, band.x, band.y, t - from, at - from, calm, band.maxWidth);
  }
  const word = rankWord(r);
  if (word) drawWord(ctx, word, dpr, band.x, band.y, t - at, Math.max(0.6, r.life - at - 0.15), calm, band.maxWidth);
}
/** When the verdict is gone (s of the split): in Gold Fever the shell gives sooner than that. */
const WORD_FREE = 0.34;
export const rankAt = (r: Reveal): number =>
  Math.max(r.hold + (r.radiant ? 0.55 : r.golden ? 0.3 : r.rarity === 'MYTHIC' ? MYTHIC_WORD : r.mega ? RANK_AT_MEGA
    : r.style === 'lid' && !r.twin ? RANK_AT_LID : RANK_AT), WORD_FREE);

/** The word the band is saying at this moment, for what lies under it and for the list of words. */
export function wordNow(r: Reveal, t: number): ShowWord | null {
  if (r.miss) return null;
  const at = rankAt(r);
  if (t >= at) return t < at + Math.max(0.6, r.life - at - 0.15) ? rankWord(r) : null;
  return r.from && t >= Math.max(stepAt(r) + 0.05, WORD_FREE) ? 'upgraded' : null;
}

/** Whether a word has the top of the stage, so the place plate steps aside. */
export const wordsUp = (r: Reveal, t: number): boolean => !r.miss && (rankWord(r) !== null || r.from !== null) && t < r.life;

/** Seconds of the split at which a find's coins set off: once it has been seen, and before the next rock. */
export function payAt(r: Reveal, fever: boolean): number {
  if (fever) return 0.2;
  if (r.miss) return r.hold + 0.25;
  const beat = beatOf(r);
  return r.hold + (beat.coins - beat.burst) / 1000;
}

/** The box the find's plate takes, CSS px. */
export function plateBox(stage: Stage, r: Reveal, t: number): { text: string; x: number; y: number; w: number; h: number } | null {
  if (r.miss || t < r.hold + nameAt(r)) return null;
  const { x, w, h } = stage.bar;
  const width = Math.min(w + 26, stage.w - 10);
  return { text: r.crystal.name, x: x + (w - width) / 2, y: plateTop(stage), w: width, h: h + 20 };
}
/** Where the find's plate begins: the sum stands clear above it. */
export const plateTop = (stage: Stage): number => stage.bar.y - 13;
