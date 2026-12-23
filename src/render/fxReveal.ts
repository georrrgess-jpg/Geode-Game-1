/**
 * The staged split. First the shell holds while light blades out of the seam; then the halves
 * part; then the find rises inside a fan of rays in its rarity's colour. A twin rock's second
 * crystal climbs out after the first. Everything is a function of the split's age.
 */
import { RARITY_COLOR } from '../shared/theme';
import type { Stage } from '../shared/layout';
import type { CrystalDef, Layout, Rarity } from '../shared/types';
import { drawSpecimenSprite, warmSpecimen } from './crystalArt';
import { drawRarityBadge } from './rarity';
import { displayFont } from '../shared/theme';
import { clamp, easeInCubic, easeOutBack, easeOutCubic, hash, sparkle, TAU, type Ctx } from './fxMath';
import { drawStrain } from './fxBreak';
import { drawSpikes, gradeOf, ROOM_ALPHA, roomSprite } from './fxRarity';
import { CRYSTAL_TIPS } from './crystalMeta';
import { backingSprite, glowSprite, shaftSprite, spotSprite } from './fxSprites';

export interface Reveal {
  rarity: Rarity;
  golden: boolean;
  miss: boolean;
  /** Seconds the shell holds before it parts. */
  hold: number;
  seed: number;
  crystal: CrystalDef;
  twin: CrystalDef | null;
}

export function splitHold(rarity: Rarity, golden: boolean, auto: boolean, fever: boolean): number {
  if (auto) return 0;
  // the rarer the find, the longer the shell strains; common ones give at once
  const base = golden ? 0.3 : { COMMON: 0.06, RARE: 0.16, EPIC: 0.34, MYTHIC: 0.62 }[rarity];
  return fever ? Math.min(0.05, base) : base;
}

/** The split age handed to the geode art: null (still whole) while the shell holds. */
export function warpSplit(t: number, hold: number): number | null {
  return t < hold ? null : t - hold;
}

export function revealColor(r: Reveal): string {
  if (r.golden) return '#FFC82E';
  return r.rarity === 'COMMON' ? r.crystal.color2 : RARITY_COLOR[r.rarity];
}

export const rankOf = (r: Reveal): number => (r.golden ? 2 : { COMMON: 0, RARE: 1, EPIC: 2, MYTHIC: 3 }[r.rarity]);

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
  const key = `${grade}|${turn.toFixed(3)}|${px},${py},${pw},${ph}|${x},${y},${size},${dpr}`;
  if (!dimCanvas) dimCanvas = document.createElement('canvas');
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
    const img = grade === 'COMMON' ? spotSprite() : roomSprite(grade);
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
  const color = revealColor(r);
  const rank = rankOf(r);
  ctx.save();
  if (!r.miss && r.hold > 0 && t < r.hold + 0.14) {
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

/**
 * The star of the moment: the find grows out of the stone and is held above it on a dark
 * backing, so it reads on any rock, ice included. It covers the smaller one the art draws.
 */
export function drawHero(ctx: Ctx, stage: Stage, r: Reveal, t: number, time: number, calm: boolean): void {
  const u = t - r.hold;
  if (r.miss) return;
  const { x, y } = stage.geode;
  const R = stage.geode.r;
  const rest = R * 1.6;
  if (u <= 0.08) {
    warmSpecimen(ctx, r.crystal, rest); // paint it before it is needed, not on its first frame
    return;
  }
  const rise = easeOutCubic(clamp((u - 0.08) / 0.4, 0, 1));
  const grow = easeOutBack(clamp((u - 0.08) / 0.34, 0, 1), 1.9);
  const bob = calm ? 0 : Math.sin(time * 2.1) * R * 0.025 * clamp((u - 0.6) / 0.3, 0, 1);
  const cy = y + R * 0.4 - rise * R * 0.56 + bob;
  const size = rest * grow;
  const back = clamp((u - 0.08) / 0.12, 0, 1);
  ctx.save();
  const base = ctx.globalAlpha;
  // a soft shade under the find only: the opened halves beside it stay solid
  const br = R * (0.62 + 0.18 * rise);
  ctx.globalAlpha = base * back * 0.6;
  ctx.drawImage(backingSprite(), x - br, cy - br, br * 2, br * 2);
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = base * back * 0.3;
  const halo = size * 0.66;
  ctx.drawImage(glowSprite(revealColor(r)), x - halo, cy - halo, halo * 2, halo * 2);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = base;
  // it turns once on its way up, catching the light
  const spin = calm ? 1 : easeOutCubic(clamp((u - 0.08) / 0.46, 0, 1));
  ctx.save();
  ctx.translate(x, cy);
  ctx.scale(Math.max(0.5, Math.abs(Math.cos(spin * TAU))), 1);
  drawSpecimenSprite(ctx, r.crystal, 0, 0, size, rest, false);
  ctx.restore();
  // glints as it arrives, one after another on its points
  const tips = CRYSTAL_TIPS[r.crystal.id];
  const glints = 1 + rankOf(r);
  for (let i = 0; i < glints; i++) {
    const g = (u - 0.4 - i * 0.11) / 0.36;
    if (g <= 0 || g >= 1) continue;
    const spot = tips?.[i % tips.length] ?? [0.34, -0.48];
    sparkle(ctx, x + spot[0] * size / 2, cy + spot[1] * size / 2, R * 0.3 * Math.sin(g * Math.PI), '#FFFFFF');
  }
  if (r.twin && u > 0.2) drawTwin(ctx, stage, r.twin, u - 0.2, time, calm);
  ctx.restore();
}

const plates = new Map<string, HTMLCanvasElement>();

/** The find's rank and name on one line, painted once: the rarity's shape, colour and word together. */
function plateSprite(c: CrystalDef, width: number, h: number, dpr: number): HTMLCanvasElement {
  const key = `${c.id}|${Math.round(width)}|${Math.round(h)}|${dpr}`;
  let canvas = plates.get(key);
  if (canvas) return canvas;
  canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const pad = 3;
  canvas.width = Math.ceil((width + pad * 2) * dpr);
  canvas.height = Math.ceil((h + pad * 2) * dpr);
  ctx.scale(dpr, dpr);
  ctx.translate(pad, pad);
  const colour = RARITY_COLOR[c.rarity];
  ctx.beginPath();
  ctx.roundRect(0, 0, width, h, h / 2);
  ctx.fillStyle = '#220f08';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = colour;
  ctx.stroke();
  drawRarityBadge(ctx, c.rarity, h * 0.56, h / 2, h * 0.56);
  let size = h * 0.5;
  const small = (): string => displayFont(size * 0.74);
  const room = width - h * 1.5;
  const measure = (): [number, number] => {
    ctx.font = small();
    const rank = ctx.measureText(c.rarity).width;
    ctx.font = displayFont(size);
    return [rank, ctx.measureText(c.name).width];
  };
  let [rank, name] = measure();
  const gap = h * 0.28;
  if (rank + gap + name > room) {
    size *= room / (rank + gap + name);
    [rank, name] = measure();
  }
  const left = h + (width - h * 1.2 - rank - gap - name) / 2;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = colour;
  ctx.font = small();
  ctx.fillText(c.rarity, left, h * 0.54);
  ctx.font = displayFont(size);
  ctx.fillStyle = '#FFF4DC';
  ctx.fillText(c.name, left + rank + gap, h * 0.53);
  if (plates.size >= 8) plates.clear();
  plates.set(key, canvas);
  return canvas;
}

/**
 * The find's name, once it has risen. It takes the place of the resting sweep meter (drawn after
 * it, in stage coordinates), so nothing of the opened rock or the crystal is ever covered.
 */
export function drawRevealPlate(ctx: Ctx, stage: Stage, r: Reveal, t: number, calm: boolean): void {
  if (r.miss) return;
  const k = clamp((t - r.hold - 0.26) / 0.2, 0, 1);
  if (k <= 0) return;
  const dpr = ctx.getTransform().a;
  const { x, y, w, h } = stage.bar;
  // a touch larger than the meter, so its needle and end studs do not peep out round the edges
  const width = Math.min(w + 26, stage.w - 10);
  const tall = h + 16;
  const img = plateSprite(r.crystal, width, tall, dpr);
  const pop = calm ? 1 : easeOutBack(k, 2);
  ctx.save();
  ctx.globalAlpha = clamp(k * 2, 0, 1);
  ctx.translate(x + w / 2, y + h / 2 - 3);
  ctx.scale(pop, pop);
  ctx.drawImage(img, -img.width / dpr / 2, -img.height / dpr / 2, img.width / dpr, img.height / dpr);
  ctx.restore();
}

/** The second crystal of a twin rock: flies up out of the heart and hangs over the right half. */
function drawTwin(ctx: Ctx, stage: Stage, c: CrystalDef, u: number, time: number, calm: boolean): void {
  const { x, y } = stage.geode;
  const R = stage.geode.r;
  const k = easeOutCubic(clamp(u / 0.4, 0, 1));
  const px = x + R * 1.18 * k;
  const py = y - R * 0.62 * k - Math.sin(k * Math.PI) * R * 0.45 + (calm ? 0 : Math.sin(time * 2.4) * R * 0.03 * k);
  const size = R * 0.86 * easeOutBack(clamp(u / 0.35, 0, 1), 2.4);
  if (size < 2) return;
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(glowSprite(c.color2), px - size * 0.8, py - size * 0.8, size * 1.6, size * 1.6);
  ctx.globalCompositeOperation = 'source-over';
  drawSpecimenSprite(ctx, c, px, py, size, R * 0.86, false);
  for (let i = 0; i < 3; i++) {
    const a = time * 2.2 + (i * TAU) / 3;
    sparkle(ctx, px + Math.cos(a) * size * 0.55, py + Math.sin(a) * size * 0.35, size * 0.09, '#FFFFFF');
  }
}
