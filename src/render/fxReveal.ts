/**
 * The staged split. First the shell holds while light blades out of the seam; then the halves
 * part; then the find rises inside a fan of rays in its rarity's colour. A twin rock's second
 * crystal climbs out after the first. Everything is a function of the split's age.
 */
import { bodyFont, displayFont, RARITY_COLOR, RARITY_LABEL } from '../shared/theme';
import type { Stage } from '../shared/layout';
import type { BreakStyle, CrystalDef, FindQuality, Layout, Rarity } from '../shared/types';
import { CRYSTALS } from '../data/catalog';
import { GOLDEN_MULT } from '../game/balance';
import { RADIANT_HUSH, RADIANT_PAY } from '../game/radiant';
import { FLIGHT_TIME, isGreat, JUMP_HOLD, QUALITY_NAME, QUALITY_SCALE } from '../game/find';
import { drawSpecimenSprite, warmSpecimen } from './crystalArt';
import { drawRadiantGlints, drawRadiantSprite, RADIANT_GOLD, warmRadiant } from './crystalRadiant';
import { drawRarityBadge } from './rarity';
import { clamp, easeInCubic, easeOutBack, easeOutCubic, hash, sparkle, TAU, type Ctx } from './fxMath';
import { drawStrain } from './fxBreak';
import { drawSpikes, gradeOf, ROOM_ALPHA, roomSprite } from './fxRarity';
import { CRYSTAL_TIPS } from './crystalMeta';
import { drawWord, wordSize } from './fxShowcase';
import { backingSprite, drawBurstRays, glowSprite, shaftSprite, spotSprite } from './fxSprites';
import { makeCanvas, remember } from './geodeUtil';
import { Label } from './label';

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
  /** Seconds the find is shown; a tap may cut it short. */
  life: number;
  /** 0 while a great find is up at the lens, 1 once it stands on its stand. */
  settle: number;
}

const SEAM_TURN: Record<BreakStyle, number> = { halves: 0, peel: 0, lid: Math.PI / 2, shatter: 0.7, spin: -0.75 };

/** A great find gets the one beat: it comes to the lens, is named, and settles. */
export const great = (r: Reveal): boolean => !r.miss && !r.twin && (!!r.radiant || isGreat(r.rarity, r.golden, r.isNew));
/** A held find stays on its stand until the choice about it is made. */
const offered = (r: Reveal): boolean => r.rarity === 'EPIC' || r.rarity === 'MYTHIC';
/** The first find of a crystal has left for the Crystals tab. */
export const flown = (r: Reveal, t: number): boolean => (r.isNew || r.newTwin) && !offered(r) && t >= r.life - FLIGHT_TIME;
/** When a disguised shell shows its true colour. */
export const stepAt = (r: Reveal): number => (r.from ? r.hold * 0.5 : 0);
const COMMON_SEAM = '#FFF0CE';

export function splitHold(rarity: Rarity, golden: boolean, auto: boolean, fever: boolean, jump = false, radiant = false): number {
  if (auto) return 0;
  // the rarer the find, the longer the shell strains; common ones give at once
  const base = golden ? 0.36 : { COMMON: 0.14, RARE: 0.22, EPIC: 0.36, MYTHIC: 0.6 }[rarity];
  return fever ? Math.min(0.05, base) : base + (jump ? JUMP_HOLD : 0) + (radiant ? RADIANT_HUSH : 0);
}

/** The split age handed to the geode art: null (still whole) while the shell holds. */
export function warpSplit(t: number, hold: number): number | null {
  return t < hold ? null : t - hold;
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
export function drawRevealDim(ctx: Ctx, stage: Stage, layout: Layout, r: Reveal, t: number): void {
  if (r.miss) return;
  t -= stepAt(r); // a disguised rock keeps its secret until it changes colour
  if (t < 0) return;
  const grade = gradeOf(r);
  // a great find darkens the room slowly, so the wait itself says something is coming
  const a = ROOM_ALPHA[grade] * clamp(t / (grade === 'MYTHIC' ? 0.3 : 0.09), 0, 1);
  if (a <= 0) return;
  const { x, y } = stage.geode;
  const size = Math.max(layout.width * 2.3, stage.geode.r * 8.4);
  // only the stage band is ever seen, so only that band is blended
  const left = Math.max(0, x - size / 2);
  const right = Math.min(layout.width, x + size / 2);
  const top = Math.max(y - size / 2, stage.y - 24);
  const foot = Math.min(y + size / 2, stage.y + stage.h + 24);
  const dpr = layout.dpr;
  // the fan turns slowly behind the great finds
  const turns = grade === 'EPIC' || grade === 'MYTHIC' || grade === 'GOLDEN';
  const turn = turns ? Math.round((t * 0.32) / DIM_STEP) * DIM_STEP : 0;
  const px = Math.round(left * dpr);
  const py = Math.round(top * dpr);
  const pw = Math.max(1, Math.round(right * dpr) - px);
  const ph = Math.max(1, Math.round(foot * dpr) - py);
  const key = `${grade}|${r.crystal.color}|${turn.toFixed(3)}|${px},${py},${pw},${ph}|${x},${y},${size},${dpr}`;
  if (!dimCanvas) dimCanvas = makeCanvas(pw, ph);
  if (key !== dimKey) {
    dimKey = key;
    if (dimCanvas.width !== pw || dimCanvas.height !== ph) {
      dimCanvas.width = pw;
      dimCanvas.height = ph;
    }
    const c = dimCanvas.getContext('2d')!;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, pw, ph);
    c.setTransform(dpr, 0, 0, dpr, -px, -py);
    const img = grade === 'COMMON' ? spotSprite() : roomSprite(grade, r.crystal.color);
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

/** Behind the crystal, over the stone's own glow: the column of light the find rides up. */
export function drawRevealRays(ctx: Ctx, stage: Stage, r: Reveal, t: number, calm: boolean): void {
  const u = t - r.hold;
  if (u <= 0 || r.miss) return;
  const rank = rankOf(r);
  const { x, y } = stage.geode;
  const R = stage.geode.r;
  const color = revealColor(r);
  const rise = easeOutCubic(clamp((u - 0.05) / 0.55, 0, 1));
  const foot = y + R * 0.42 - rise * R * 0.34;
  // over the stone's glow and behind its halves
  drawSpikes(ctx, stage, r, u, calm);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const pillar = clamp(u / 0.2, 0, 1) * (1 - 0.4 * clamp(u - 0.6, 0, 1));
  ctx.globalAlpha *= pillar * (0.45 + rank * 0.12);
  ctx.drawImage(glowSprite(color), x - R * 0.55, foot - R * 2.3, R * 1.1, R * 3);
  ctx.restore();
}

/** In front: the straining seam, the break, and what drifts up afterwards. */
export function drawRevealFront(ctx: Ctx, stage: Stage, r: Reveal, t: number, time: number, calm: boolean): void {
  const { x, y } = stage.geode;
  const R = stage.geode.r;
  const hiding = r.from !== null && t < stepAt(r);
  const color = !hiding ? revealColor(r) : r.from === 'COMMON' ? COMMON_SEAM : RARITY_COLOR[r.from!];
  const rank = hiding ? { COMMON: 0, RARE: 1, EPIC: 2, MYTHIC: 3 }[r.from!] : rankOf(r);
  ctx.save();
  if (!r.miss && r.hold > 0 && t < r.hold + 0.14) {
    ctx.save();
    // the light runs where the shell will part
    ctx.translate(x, y);
    ctx.rotate(SEAM_TURN[r.style]);
    ctx.translate(-x, -y);
    // a jagged blade of light down the middle, swelling until the shell gives
    const k = clamp(t / r.hold, 0, 1);
    const fade = t > r.hold ? 1 - (t - r.hold) / 0.14 : 1;
    const top = y - R * (0.7 + 0.55 * easeOutCubic(k));
    const foot = y + R * (0.6 + 0.25 * easeOutCubic(k));
    const seam = (width: number): void => {
      ctx.beginPath();
      const steps = 8;
      for (let i = 0; i <= steps; i++) {
        const v = i / steps;
        const w = Math.sin(v * Math.PI) * width + 0.5;
        const px = x + (hash(r.seed + i * 3.7) - 0.5) * R * 0.2 * Math.sin(v * Math.PI);
        if (i === 0) ctx.moveTo(px, top);
        else ctx.lineTo(px - w, top + (foot - top) * v);
      }
      for (let i = steps - 1; i >= 0; i--) {
        const v = i / steps;
        const w = Math.sin(v * Math.PI) * width + 0.5;
        const px = x + (hash(r.seed + i * 3.7) - 0.5) * R * 0.2 * Math.sin(v * Math.PI);
        ctx.lineTo(px + w, top + (foot - top) * v);
      }
      ctx.closePath();
      ctx.fill();
    };
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = fade * 0.55;
    const wide = R * (0.2 + 0.3 * k);
    ctx.drawImage(glowSprite(color), x - wide, top, wide * 2, foot - top);
    // for the great ones, blades of light squeeze out to both sides
    const img = shaftSprite(color);
    for (let i = 0; i < (rank >= 2 ? 6 : 0); i++) {
      const side = i % 2 ? 1 : -1;
      const len = R * (0.7 + hash(r.seed + i) * 1.1) * easeInCubic(clamp(k * 1.5 - hash(r.seed + i * 9) * 0.4, 0, 1));
      if (len < 1) continue;
      ctx.save();
      ctx.translate(x, y + (hash(r.seed + i * 5) - 0.6) * R * 1.3);
      ctx.rotate(side * (Math.PI / 2) + (hash(r.seed + i * 13) - 0.5) * 1.1);
      ctx.drawImage(img, -R * 0.14, -len, R * 0.28, len);
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = fade;
    ctx.fillStyle = color;
    seam(R * (0.04 + 0.11 * k));
    ctx.fillStyle = '#FFFFFF';
    seam(R * (0.015 + 0.06 * k));
    ctx.globalAlpha = 1;
    drawStrain(ctx, x, y, R, color, rank, k, fade, r.seed, calm);
    ctx.restore();
    const since = t - stepAt(r);
    if (r.from && since >= 0 && since < 0.3) {
      // the true colour breaks through in one wave
      const p = since / 0.3;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = (1 - p) * 0.9;
      const w = R * (0.9 + easeOutCubic(p) * 1.3);
      ctx.drawImage(glowSprite(color), x - w, y - w, w * 2, w * 2);
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = color;
      ctx.lineWidth = 2 + R * 0.12 * (1 - p);
      ctx.beginPath();
      ctx.arc(x, y, w, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  const u = t - r.hold;
  if (u > 0 && !r.miss) {
    // motes of the find's colour streaming upwards
    if (!calm) {
      const n = [0, 4, 7, 10][rank]!;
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

/** The sprite of a find is painted once at this size (radii); every quality is drawn from it. */
const PAINTED = 1.9;
const TWIN_SIZE = 1.14;
/** Where the finds stand: their foot, below the rock's centre. */
const STAND = 0.66;

/** How large the find stands, in radii. */
const restSize = (r: Reveal): number => 1.5 * QUALITY_SCALE[r.quality]!;

/**
 * The star of the moment: the find grows out of the stone and is held above it on a dark backing,
 * so it reads on any rock, ice included. A great one comes right up to the lens first and then
 * settles on its stand; it is never shown again after that.
 */
export function drawHero(ctx: Ctx, stage: Stage, r: Reveal, t: number, time: number, calm: boolean): void {
  if (r.miss) return;
  const { x, y } = stage.geode;
  const R = stage.geode.r;
  const start = 0.06;
  const u = t - r.hold - start;
  if (u <= 0) {
    // paint them before they are needed, not on their first frame
    if (warmSpecimen(ctx, r.crystal, R * PAINTED)) return;
    if (r.radiant) warmRadiant(ctx, r.crystal, R * PAINTED);
    if (r.twin) warmSpecimen(ctx, r.twin, R * PAINTED);
    return;
  }
  if (flown(r, t)) return;
  if (r.twin) {
    // side by side at one size, each over its own half of the shell
    drawFind(ctx, r, r.crystal, x - R * 0.62, y + R * STAND, R * TWIN_SIZE, R, u, time, calm, r.crystal.color2, -0.05);
    drawFind(ctx, r, r.twin, x + R * 0.62, y + R * STAND, R * TWIN_SIZE, R, u - 0.09, time + 1.3, calm, r.twin.color2, 0.05);
    return;
  }
  const rest = restSize(r) * R;
  if (!great(r)) {
    drawFind(ctx, r, r.crystal, x, y + R * STAND, rest, R, u, time, calm, revealColor(r), r.tilt * 0.6);
    return;
  }
  const peak = Math.min(rest * 1.25, R * 2.1);
  const k = r.settle * r.settle * (3 - 2 * r.settle);
  const sway = calm ? 0 : Math.sin(u * 3.1) * 0.035 * (1 - k);
  drawFind(ctx, r, r.crystal, x, y + R * (0.92 + (STAND - 0.92) * k), peak + (rest - peak) * k, R, u, time, calm, revealColor(r), sway);
}

function drawFind(
  ctx: Ctx, r: Reveal, c: CrystalDef, x: number, foot: number, full: number, R: number, u: number, time: number, calm: boolean,
  light: string, lean: number,
): void {
  if (u <= 0) return;
  const rise = easeOutCubic(clamp(u / 0.34, 0, 1));
  const size = full * easeOutBack(clamp(u / 0.32, 0, 1), 1.7);
  const bob = calm ? 0 : Math.sin(time * 2.1) * R * 0.022 * clamp((u - 0.5) / 0.3, 0, 1);
  const cy = foot - size / 2 + (1 - rise) * R * 0.25 + bob;
  const back = clamp(u / 0.12, 0, 1);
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
  ctx.globalAlpha = base * back * (0.24 + good * 0.09);
  const halo = size * (0.62 + good * 0.05);
  ctx.drawImage(glowSprite(light), x - halo, cy - halo, halo * 2, halo * 2);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = base;
  // it turns once on its way up, catching the light
  const spin = calm ? 1 : easeOutCubic(clamp(u / 0.4, 0, 1));
  ctx.save();
  ctx.translate(x, cy);
  ctx.rotate(lean);
  ctx.scale(Math.max(0.5, Math.abs(Math.cos(spin * TAU))) * (r.mirror ? -1 : 1), 1);
  const shines = !!r.radiant && c === r.crystal;
  if (shines) drawRadiantSprite(ctx, c, 0, 0, size, R * PAINTED, time);
  else drawSpecimenSprite(ctx, c, 0, 0, size, R * PAINTED, false);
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

/** The find's rank and name, painted once: the rarity's shape, colour and word together. A twin's holds both names. */
function plateSprite(r: Reveal, width: number, h: number, dpr: number): HTMLCanvasElement {
  const key = `${r.crystal.id}|${r.twin?.id ?? ''}|${r.golden}|${r.radiant ? 1 : 0}|${Math.round(width)}|${Math.round(h)}|${dpr}`;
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
      drawRarityBadge(ctx, c.rarity, left + (i ? h * 0.42 : h * 0.5), h / 2, h * 0.34);
      const from = left + h * (i ? 0.82 : 0.9);
      const to = left + width / 2 - h * (i ? 0.4 : 0.14);
      writeLine(ctx, [[c.name, h * 0.36, c.rarity === 'COMMON' ? '#FFF4DC' : RARITY_COLOR[c.rarity]]], (from + to) / 2, h * 0.53, to - from, 0);
    });
    return remember(plates, key, canvas, 8);
  }
  drawRarityBadge(ctx, r.crystal.rarity, h * 0.54, h / 2, h * 0.5);
  const rank: readonly [string, number, string] = r.radiant
    ? [`Radiant x${RADIANT_PAY}`, h * 0.33, '#8A2B04'] : r.golden
    ? [`Golden x${GOLDEN_MULT}`, h * 0.33, '#8A2B04'] : [RARITY_LABEL[r.crystal.rarity], h * 0.32, colour];
  writeLine(ctx, [rank, [r.crystal.name, h * 0.38, gilt ? '#3A1604' : '#FFF4DC']], h * 0.5 + width / 2 - h * 0.12, h * 0.36, width - h * 1.55, h * 0.2);
  return remember(plates, key, canvas, 8);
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
export const nameAt = (r: Reveal): number => (great(r) ? 0.5 : 0.34);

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
  ctx.drawImage(img, -img.width / dpr / 2, -img.height / dpr / 2, img.width / dpr, img.height / dpr);
  if (!r.twin) detail.draw(ctx, tall * 0.4, tall * 0.23);
  ctx.restore();
  // The stamp comes down a moment later, where the sum never reaches: on the plate's lower corner, or,
  // as two names fill the plate of a twin, on the shell above its own crystal.
  const { x: gx, y: gy, r: R } = stage.geode;
  const right = x + w / 2 + width / 2;
  const high = gy - R * 0.62;
  if (r.isNew || r.newRadiant || r.best) {
    const at = r.twin ? gx - R * 0.55 : right - (r.isNew || r.newRadiant ? 30 : 39);
    drawWord(ctx, r.isNew || r.newRadiant ? 'new' : 'best', stage, dpr, at, r.twin ? high : cy + tall / 2 - 8, age - 0.16, 9, calm, Infinity, -0.05);
  }
  if (r.newTwin) drawWord(ctx, 'new', stage, dpr, gx + R * 0.65, high, age - 0.24, 9, calm, Infinity, 0.05);
  ctx.restore();
}

const RANK_WORD = { COMMON: null, RARE: 'rare', EPIC: 'epic', MYTHIC: 'mythic' } as const;

/** "Upgraded!" as the shell changes colour, then the rank as the crystal arrives. */
export function drawRevealWords(ctx: Ctx, stage: Stage, r: Reveal, t: number, dpr: number, calm: boolean): void {
  if (r.miss) return;
  const { x, y } = stage.geode;
  const R = stage.geode.r;
  if (r.from) drawWord(ctx, 'upgraded', stage, dpr, x, y - R * 0.1, t - stepAt(r) - 0.05, 0.5, calm, stage.w * 0.9);
  const word = r.radiant ? 'radiant' : r.golden ? 'golden' : great(r) || r.from ? RANK_WORD[r.rarity] : null;
  if (!word || (r.twin && !r.from && !r.radiant)) return;
  const wide = stage.w > stage.h * 2;
  // over the crystal, between the side buttons; a sideways phone has its room beside the rock
  const at = wide ? stage.news.x + stage.news.w / 2 : x;
  const top = wide ? stage.news.y + stage.news.h / 2 : stage.y + wordSize(stage) * 0.75 + 10;
  drawWord(ctx, word, stage, dpr, at, top, t - r.hold - 0.15, Math.max(0.6, r.life - r.hold - 0.3), calm, wide ? stage.news.w : stage.w - 150);
}

/** Whether a word has the top of the stage, so the place plate steps aside. */
export const wordsUp = (r: Reveal, t: number): boolean => !r.miss && (great(r) || !!r.radiant || r.from !== null) && t < r.life;

/** Seconds after the impact at which a find's coins set off: once it has been seen, and before the next rock. */
export function payAt(r: Reveal, fever: boolean): number {
  if (fever) return 0.2;
  return r.hold + (r.miss ? 0.25 : r.golden ? 1.05 : great(r) ? 0.8 : r.isNew || r.newTwin ? 0.62 : 0.44);
}
