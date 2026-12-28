/**
 * The cinematic side of a break: the camera push, the stones thrown out in slow motion, the rings behind
 * the rock, the points of crystal behind a find, dust on the bench and the last rock's exit. (The shell itself, its cracks
 * and its pieces are in geodeRenderer.ts.) All of it is a function of the split's age, so a tap skips it
 * cleanly; the pictures are cut once.
 */
import type { Stage } from '../shared/layout';
import type { CrystalDef, GeodeDrawOptions, RenderView } from '../shared/types';
import { drawSpecimenSprite } from './crystalArt';
import { clamp, easeInCubic, easeOutBack, easeOutCubic, hash, shade, sparkle, TAU, type Ctx } from './fxMath';
import { drawRankFrame } from './fxRarity';
import { LEAP_LAND, STAND, beatOf, paintFind, rankOf, revealColor, soft, type Reveal } from './fxReveal';
import { FLARE_H, FLARE_W, flareSprite, glowSprite, SPLINTER_H, SPLINTER_W, splinterSprite } from './fxSprites';
import { drawGeodeExit } from './geodeRenderer';
import { shardSprite, SHARDS } from './geodeSprites';
import { makeCanvas, remember } from './geodeUtil';
import { INK } from '../shared/theme';
import { rarityOutline } from './rarity';

const smooth = (t: number): number => {
  const k = clamp(t, 0, 1);
  return k * k * (3 - 2 * k);
};

/** Debris time: full speed off the blow, then a slow-motion beat (longer for rarer finds). */
export function breakClock(u: number, rank: number): number {
  const slow = [0.12, 0.45, 0.6, 0.68][rank]!;
  const span = [0.14, 0.24, 0.32, 0.4][rank]!;
  return u - slow * span * smooth((u - 0.05) / span);
}

// ---------- camera ----------

/** Extra zoom on the rock this instant. */
export function breakZoom(view: RenderView, r: Reveal | null): number {
  const g = view.geode;
  if (view.swing && !view.swing.isAuto && g.hitsDone >= g.hitsNeeded - 1) return 0.02 * view.swing.t ** 2;
  if (!view.split || !r || r.miss || view.recut) return 0;
  const rank = rankOf(r);
  const scale = view.feverActive ? 0.4 : 1;
  const t = view.split.t;
  if (t < r.hold) return (0.02 + [0, 0.01, 0.03, 0.06][rank]! * (t / r.hold) ** 2) * scale;
  const u = t - r.hold;
  const kick = [0.02, 0.035, 0.05, 0.075][rank]! * Math.exp(-u * 6.5);
  // then a slow lean in on the find, let go before the next rock
  const lean = [0, 0.012, 0.03, 0.05][rank]! * smooth(u / 0.7) * (1 - smooth((t - Math.max(0.9, view.split.duration - 0.5)) / 0.45));
  return (kick + lean) * scale;
}

/** Nothing is cut by the header: what comes near it grows faint over the last stretch. */
const VEIL = 24;
const under = (top: number, y: number): number => clamp((y - top) / VEIL, 0, 1);
/** Once the find's rank is about to be said, loose stones keep out of the band it is said in. */
const lidOver = (stage: Stage, u: number): number =>
  stage.w > stage.h * 2 ? stage.y : stage.y + (stage.news.y + stage.news.h - VEIL * 0.5 - stage.y) * smooth((u - 0.04) / 0.14);

// ---------- the points behind a find ----------

const POINT_W = 72;
const POINT_H = 200;
const pointed = new Map<string, HTMLCanvasElement>();

/** A single quartz point, its foot at the bottom: three long faces, a cut tip and one glint. */
function pointSprite(color: string): HTMLCanvasElement {
  const hit = pointed.get(color);
  if (hit) return hit;
  const img = makeCanvas(POINT_W, POINT_H);
  const c = img.getContext('2d')!;
  c.lineJoin = 'round';
  const face = (pts: number[], fill: string): void => {
    c.beginPath();
    for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i]!, pts[i + 1]!);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  };
  const shape = [38, 5, 64, 48, 58, 196, 15, 196, 7, 58];
  c.beginPath();
  for (let i = 0; i < shape.length; i += 2) c.lineTo(shape[i]!, shape[i + 1]!);
  c.closePath();
  c.strokeStyle = INK;
  c.lineWidth = 7;
  c.stroke();
  face([7, 58, 26, 64, 27, 196, 15, 196], shade(color, 0.34));
  face([26, 64, 48, 60, 45, 196, 27, 196], color);
  face([48, 60, 64, 48, 58, 196, 45, 196], shade(color, -0.36));
  face([38, 5, 26, 64, 7, 58], shade(color, 0.62));
  face([38, 5, 48, 60, 26, 64], shade(color, 0.36));
  face([38, 5, 64, 48, 48, 60], shade(color, -0.12));
  // it glows from its root, and its near edge catches the lamp
  const g = c.createLinearGradient(0, 90, 0, 196);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(255,255,255,0.42)');
  c.globalCompositeOperation = 'source-atop';
  c.fillStyle = g;
  c.fillRect(0, 90, POINT_W, 106);
  c.strokeStyle = 'rgba(255,255,255,0.9)';
  c.lineWidth = 2.6;
  c.beginPath();
  c.moveTo(26, 66);
  c.lineTo(27, 150);
  c.stroke();
  c.globalCompositeOperation = 'source-over';
  sparkle(c, 24, 44, 11, '#FFFFFF');
  return remember(pointed, color, img, 24);
}

/** Degrees from upright and length in radii, in the order in which they grow. */
const FANS: Readonly<Record<number, ReadonlyArray<readonly [number, number]>>> = {
  0: [],
  2: [[-40, 1.5], [44, 1.36]],
  5: [[-70, 1.4], [52, 1.62], [-42, 1.66], [78, 1.3], [26, 1.56]],
  9: [[-88, 1.5], [88, 1.5], [-68, 1.75], [70, 1.7], [-50, 1.8], [50, 1.85], [-31, 1.75], [31, 1.7], [-13, 1.6]],
};

/** `u` seconds after the find itself began to rise. */
export function drawPoints(ctx: Ctx, stage: Stage, r: Reveal, u: number, calm: boolean): void {
  const fan = FANS[beatOf(r).points] ?? [];
  if (!fan.length || u <= 0) return;
  const { x, y } = stage.geode;
  const R = stage.geode.r;
  const own = r.golden || r.radiant ? '#FFC52E' : r.rarity === 'RARE' ? '#48A8FF' : r.crystal.color;
  const second = r.golden || r.radiant ? '#FFE680' : r.rarity === 'RARE' ? '#9ADBFF' : r.crystal.color2;
  const apart = fan.length > 2 ? 0.075 : 0.06;
  fan.forEach(([deg, reach], i) => {
    const k = calm ? clamp(u / 0.2, 0, 1) : clamp((u - 0.08 - i * apart) / 0.2, 0, 1);
    if (k <= 0) return;
    const long = R * reach * (calm ? 1 : easeOutBack(k, 1.7));
    const wide = R * 0.42;
    const a = (deg * Math.PI) / 180;
    ctx.save();
    ctx.translate(x + Math.sin(a) * R * 0.2, y + R * 0.62);
    ctx.rotate(a);
    if (calm) ctx.globalAlpha *= k;
    // a Mythic grows its first colour, then its second
    ctx.drawImage(pointSprite((fan.length > 5 ? i > 4 : i % 2) ? second : own), -wide / 2, -long, wide, long);
    ctx.restore();
  });
}

/** The wave of the blow: one thin outline that leaves from behind the rock. `u` seconds after the contact. */
export function drawBlowRing(ctx: Ctx, stage: Stage, u: number, color: string, calm: boolean): void {
  const k = u / 0.3;
  if (calm || k <= 0 || k >= 1) return;
  const { x, y, r } = stage.geode;
  ctx.save();
  ctx.globalAlpha *= 0.45 * (1 - k * k);
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(x, y, r * (0.86 + 0.42 * easeOutCubic(k)), 0, TAU);
  ctx.stroke();
  ctx.restore();
}

/** Behind the stone: light on the bench and the rings of the rarity's own shape. */
export function drawBreakBack(ctx: Ctx, stage: Stage, r: Reveal, t: number, calm: boolean): void {
  const u = t - r.hold;
  if (r.miss) return;
  const rank = rankOf(r);
  const { x, y } = stage.geode;
  const R = stage.geode.r;
  const color = revealColor(r);
  ctx.save();
  const base = ctx.globalAlpha;
  if (u <= 0) {
    ctx.restore();
    return;
  }
  if (!rank && !calm && u < 0.24) {
    // a plain rock too lets its light out at once, for a blink
    const s = R * (0.85 + 0.4 * easeOutCubic(u / 0.24));
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = base * 0.8 * (1 - u / 0.24);
    ctx.drawImage(glowSprite(color), x - s, y - s, s * 2, s * 2);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = base;
  }
  if (rank && !r.twin) {
    // light pooling on the bench under the find
    ctx.globalCompositeOperation = 'lighter';
    const pool = smooth(u / 0.25) * (1 - 0.55 * smooth((u - 0.5) / 0.9));
    const pw = R * (1.5 + rank * 0.25);
    ctx.globalAlpha = base * pool * (0.2 + rank * 0.07);
    ctx.drawImage(glowSprite(color), x - pw, stage.benchY - pw * 0.16, pw * 2, pw * 0.32);
    ctx.globalCompositeOperation = 'source-over';
  }
  const outline = calm || r.golden || r.radiant ? [] : rarityOutline(r.rarity);
  for (let wave = 0; wave < (outline.length ? beatOf(r).rings : 0); wave++) {
    const s = (u - 0.02 - wave * 0.13) / 0.55;
    if (s <= 0 || s >= 1) continue;
    const reach = R * (0.85 + easeOutCubic(s) * 0.75);
    ctx.save();
    ctx.translate(x, y - R * 0.05);
    ctx.beginPath();
    outline.forEach(([px, py], i) => (i ? ctx.lineTo(px * reach, py * reach) : ctx.moveTo(px * reach, py * reach)));
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.globalAlpha = base * (1 - s) ** 0.8;
    ctx.strokeStyle = wave === 2 ? '#FF5FD0' : color;
    ctx.lineWidth = 9 * (1 - s) + 2;
    ctx.stroke();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3 * (1 - s) + 0.6;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

// ---------- slabs of the shell ----------

const GRAVITY = 6.2;
const FADE_FROM = 1.05;
const FADE_FOR = 0.35;

/** Flight with two dying bounces off the bench, in radii. Returns x, y and time spent moving. */
function flight(t: number, x0: number, y0: number, vx: number, vy: number, floor: number): [number, number, number] {
  let x = x0;
  let y = y0;
  let used = 0;
  for (let hop = 0; hop < 3; hop++) {
    const hit = (-vy + Math.sqrt(vy * vy + 2 * GRAVITY * Math.max(0, floor - y))) / GRAVITY;
    if (t - used < hit) {
      const s = t - used;
      return [x + vx * s, y + vy * s + (GRAVITY / 2) * s * s, t];
    }
    used += hit;
    x += vx * hit;
    y = floor;
    vy = -(vy + GRAVITY * hit) * 0.3;
    vx *= 0.5;
  }
  return [x, floor, used];
}

/** The burst itself: the stones it throws, slivers of the crystal, the dust where the shell lands. */
export function drawBreakFront(
  ctx: Ctx, stage: Stage, r: Reveal, t: number, tier: number, lean: boolean, calm: boolean, width: number,
): void {
  const u = t - r.hold;
  if (u <= 0) return;
  const rank = r.miss ? 0 : rankOf(r);
  const { x, y } = stage.geode;
  const R = stage.geode.r;
  const color = revealColor(r);
  ctx.save();
  const base = ctx.globalAlpha;
  const ceiling = lidOver(stage, u);

  if (!calm && u < FADE_FROM + FADE_FOR) {
    const n = Math.round((r.miss ? 7 : beatOf(r).stones) * (lean ? 0.6 : 1));
    const tw = breakClock(u, rank);
    const floor = (stage.benchY - y) / R + 0.04;
    const fade = 1 - smooth((u - FADE_FROM) / FADE_FOR);
    for (let i = 0; i < n; i++) {
      const h = (j: number): number => hash(r.seed + i * 13.7 + j * 3.1);
      // fanned over the upper half circle, the odd ones low and wide
      const a = -Math.PI / 2 + (((i * 7) % n + h(1)) / n - 0.5) * Math.PI * 1.75;
      const speed = (r.miss ? 1.6 : 2.3 + rank * 0.2) * (0.7 + h(2) * 0.6);
      const [px, py, moved] = flight(
        tw, Math.cos(a) * 0.55, Math.sin(a) * 0.5,
        Math.cos(a) * speed * 1.05, Math.sin(a) * speed * 0.72 - 0.7, floor + h(3) * 0.14,
      );
      const look = shardSprite(tier, r.golden ? 'COMMON' : r.rarity, r.golden, i % SHARDS);
      if (!look) break;
      // solid to the end: they shrink away rather than turning see-through. A few heavy slabs, many crumbs.
      const size = R * (0.08 + h(4) ** 2 * 0.17) * clamp(u / 0.04, 0.5, 1) * (0.4 + 0.6 * fade);
      const tumble = 0.86 + 0.14 * Math.cos(h(5) * TAU + moved * (5 + h(6) * 9));
      ctx.save();
      ctx.globalAlpha = base * clamp(fade * 4, 0, 1) * under(ceiling, y + py * R - size);
      ctx.translate(x + px * R, y + py * R);
      ctx.rotate(h(7) * TAU + moved * (h(8) - 0.5) * 13);
      ctx.scale(tumble, 1);
      ctx.drawImage(look, -size, -size, size * 2, size * 2);
      ctx.restore();
    }
  }

  // slivers of the crystal itself fly further and faster than the stone, flashing as they turn
  if (!calm && !r.miss && u < 0.9) {
    const n = soft(r) ? 0 : Math.round([4, 5, 8, 12][rank]! * (lean ? 0.55 : 1));
    const floor = (stage.benchY - y) / R + 0.06;
    const tw = breakClock(u, rank);
    const fade = 1 - smooth((u - 0.6) / 0.3);
    const look = splinterSprite(r.golden ? '#FFC82E' : r.crystal.color);
    const second = splinterSprite(color);
    for (let i = 0; i < n; i++) {
      const h = (j: number): number => hash(r.seed + i * 7.9 + j * 5.3);
      const a = -Math.PI / 2 + ((i + h(1)) / n - 0.5) * Math.PI * 1.9;
      const speed = 2.8 + h(2) * 1.6 + rank * 0.2;
      const vx = Math.cos(a) * speed;
      const vy = Math.sin(a) * speed * 0.74 - 0.6;
      const [px, py, moved] = flight(tw, Math.cos(a) * 0.3, Math.sin(a) * 0.3, vx, vy, floor + h(3) * 0.12);
      const long = R * (0.2 + h(4) * 0.2) * fade;
      if (long < 1) continue;
      const wide = long * (SPLINTER_W / SPLINTER_H) * (0.35 + 0.65 * Math.abs(Math.cos(moved * 11 + i)));
      ctx.save();
      ctx.globalAlpha = base * under(ceiling, y + py * R - long * 0.5);
      ctx.translate(x + px * R, y + py * R);
      // pointing along the way it flies, then tumbling to rest
      ctx.rotate(Math.atan2(vy + GRAVITY * moved, vx) + Math.PI / 2 + moved * moved * (h(5) - 0.5) * 9);
      ctx.drawImage(i % 3 ? look : second, -wide / 2, -long / 2, wide, long);
      ctx.restore();
    }
  }

  if (!r.miss) {
    paintFind('front', ctx, stage, r, t, width, calm);
    drawRankFrame(ctx, stage, width, r, u, calm);
  }

  ctx.globalCompositeOperation = 'lighter';
  if (rank) {
    // a great find: a thin streak of light across the lens at the instant of the break
    const k = u / 0.3;
    if (rank >= 2 && k < 1 && !soft(r)) {
      const w = R * (2.2 + rank * 0.3) * (0.55 + 0.45 * easeOutCubic(clamp(u / 0.07, 0, 1)));
      const hh = w * (FLARE_H / FLARE_W) * (1.3 - k);
      ctx.globalAlpha = base * clamp((1 - k) * 4, 0, 1);
      ctx.drawImage(flareSprite(color), x - w / 2, y - hh / 2, w, hh);
    }
    // glitter drifting down through the light afterwards
    const settle = smooth((u - 0.3) / 0.3);
    if (!calm && settle > 0 && !soft(r)) {
      const n = (lean ? 2 : 3) * rank;
      for (let i = 0; i < n; i++) {
        const phase = (u * (0.22 + hash(i * 4.2) * 0.2) + hash(i + r.seed)) % 1;
        const px = x + (hash(i * 8.8 + r.seed) - 0.5) * R * 3.4 + Math.sin(u * 2 + i) * R * 0.08;
        const py = y - R * 1.5 + phase * R * 2.1;
        ctx.globalAlpha = base * settle * Math.sin(phase * Math.PI) * (0.5 + 0.5 * Math.sin(u * 9 + i * 2));
        sparkle(ctx, px, py, R * (0.035 + hash(i * 2.9) * 0.045), i % 3 ? '#FFFFFF' : color);
      }
    }
  }
  ctx.globalCompositeOperation = 'source-over';
  // the shell comes down: dust along the bench line on both sides, never over the find
  const land = (u - (r.style === 'spin' ? 0.55 : 0.4)) / 0.4;
  if (!calm && land > 0 && land < 1 && !soft(r)) {
    const img = glowSprite('#E8CFA8');
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const s = R * (0.12 + i * 0.03 + easeOutCubic(land) * 0.12);
        const px = x + side * R * (0.75 + i * 0.26 + easeOutCubic(land) * (0.2 + i * 0.12));
        ctx.globalAlpha = base * (1 - land) * 0.55;
        ctx.drawImage(img, px - s, stage.benchY - s * 0.2, s * 2, s * 0.8);
      }
    }
  }
  // a plain find comes down with a thud: dust leaps out from under its foot
  const thud = (u - beatOf(r).alone / 1000 - LEAP_LAND) / 0.34;
  if (!calm && !rank && !r.miss && !r.mega && !r.twin && thud > 0 && thud < 1) {
    const img = glowSprite('#E8CFA8');
    const go = easeOutCubic(thud);
    ctx.globalAlpha = base * Math.min(1, (1 - thud) * 1.4);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const s = R * (0.2 + 0.16 * go) * (1 - i * 0.15);
        const px = x + side * R * (0.66 + go * (0.24 + i * 0.2));
        const py = y + R * (STAND - 0.02 - go * i * 0.09);
        ctx.drawImage(img, px - s * 1.25, py - s * 0.7, s * 2.5, s * 1.4);
      }
    }
  }
  ctx.restore();
}

/** A few slabs that come straight at the lens, huge and gone in half a second. */
export function drawBreakNear(ctx: Ctx, stage: Stage, r: Reveal, t: number, tier: number, calm: boolean): void {
  const u = t - r.hold;
  if (u <= 0 || r.miss || calm || soft(r)) return;
  const rank = rankOf(r);
  const k = breakClock(u, rank) / 0.5;
  if (k >= 1) return;
  const { x, y } = stage.geode;
  const R = stage.geode.r;
  const base = ctx.globalAlpha;
  const n = [0, 0, 2, 5][rank]!;
  for (let i = 0; i < n; i++) {
    const look = shardSprite(tier, r.golden ? 'COMMON' : r.rarity, r.golden, (i * 3 + 1) % SHARDS);
    if (!look) return;
    // out to the sides and downwards, never across the find
    const a = [0.25, 2.8, 0.95, 2.1, -0.15][i]! + (hash(r.seed + i * 5) - 0.5) * 0.3;
    const d = R * (0.8 + k * (2.4 + hash(i + r.seed) * 1.2));
    const size = R * (0.13 + k * k * 0.3 + k * 0.1);
    ctx.save();
    ctx.globalAlpha = base * (1 - k * k);
    ctx.translate(x + Math.cos(a) * d, y + Math.sin(a) * d);
    ctx.rotate(hash(i * 9) * TAU + k * (i % 2 ? 4 : -4));
    ctx.drawImage(look, -size, -size, size * 2, size * 2);
    ctx.restore();
  }
}

// ---------- the last rock leaving ----------

export interface Exit {
  o: GeodeDrawOptions;
  crystal: CrystalDef | null;
  t: number;
  life: number;
}

/** The old halves slide off and the find flies up to be kept, while the next rock drops in. */
export function drawExit(ctx: Ctx, stage: Stage, e: Exit, calm: boolean): void {
  const k = clamp(e.t / e.life, 0, 1);
  if (calm) return;
  drawGeodeExit(ctx, e.o, k);
  if (!e.crystal) return;
  const { x, y } = stage.geode;
  const R = stage.geode.r;
  const size = R * 1.6 * (1 - 0.8 * easeInCubic(k));
  const py = y - R * 0.16 - (y - stage.y) * easeInCubic(k);
  ctx.save();
  ctx.globalAlpha *= 1 - easeInCubic(k);
  drawSpecimenSprite(ctx, e.crystal, x - R * 0.9 * k * k, py, size, R * 1.6, false);
  ctx.restore();
}
