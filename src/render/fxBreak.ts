/**
 * The cinematic side of a break: the camera push, the shell straining, slabs of the very stone
 * thrown out in slow motion, shockwaves, light on the bench and the last rock's exit. All of it
 * is a function of the split's age, so a tap skips it cleanly; the pictures are cut once.
 */
import type { Stage } from '../shared/layout';
import type { CrystalDef, GeodeDrawOptions, RenderView } from '../shared/types';
import { drawSpecimenSprite } from './crystalArt';
import { clamp, easeInCubic, easeOutCubic, hash, lerp, sparkle, TAU, type Ctx } from './fxMath';
import { rankOf, revealColor, type Reveal } from './fxReveal';
import { FLARE_H, FLARE_W, flareSprite, glowSprite, SPLINTER_H, SPLINTER_W, splinterSprite } from './fxSprites';
import { drawGeodeExit } from './geodeRenderer';
import { shardSprite, SHARDS } from './geodeSprites';
import { SpriteCache } from './geodeUtil';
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
  if (view.swing && !view.swing.isAuto && g.hitsDone >= g.hitsNeeded - 1) return 0.028 * view.swing.t ** 2;
  if (!view.split || !r || r.miss || view.recut) return 0;
  const rank = rankOf(r);
  const scale = view.feverActive ? 0.4 : 1;
  const t = view.split.t;
  if (t < r.hold) return (0.028 + [0, 0.012, 0.028, 0.045][rank]! * (t / r.hold) ** 2) * scale;
  const u = t - r.hold;
  const kick = [0.055, 0.075, 0.1, 0.13][rank]! * Math.exp(-u * 6.5);
  // then a slow lean in on the find, let go before the next rock
  const lean = [0.018, 0.028, 0.045, 0.06][rank]! * smooth(u / 0.7) * (1 - smooth((t - 1.05) / 0.45));
  return (kick + lean) * scale;
}

// ---------- the straining shell ----------

/** Fissures of light running out from the seam, and for great finds the light drawn inwards. */
export function drawStrain(
  ctx: Ctx, x: number, y: number, R: number, color: string, rank: number, k: number, fade: number, seed: number,
  calm: boolean,
): void {
  if (k <= 0 || fade <= 0) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalCompositeOperation = 'lighter';
  const n = 4 + rank * 2;
  const paths: number[][] = [];
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? 1 : -1;
    let px = x;
    let py = y + (((i >> 1) + 0.5) / Math.ceil(n / 2) - 0.5) * R * 1.05 + (hash(seed + i) - 0.5) * R * 0.2;
    const pts = [px, py];
    const reach = clamp(k * 1.5 - hash(seed + i * 9) * 0.4, 0, 1) * (0.55 + hash(seed + i * 3) * 0.3);
    for (let j = 1; j <= 4; j++) {
      px += side * R * 0.21 * reach;
      py += (hash(seed + i * 17 + j * 5) - 0.5) * R * 0.36 * reach;
      pts.push(px, py);
    }
    paths.push(pts);
  }
  for (const [width, alpha, stroke] of [[0.11, 0.35, color], [0.045, 0.8, color], [0.016, 1, '#FFFFFF']] as const) {
    ctx.globalAlpha = alpha * fade;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = Math.max(1, R * width * (0.4 + 0.6 * k));
    ctx.beginPath();
    for (const p of paths) {
      ctx.moveTo(p[0]!, p[1]!);
      for (let j = 2; j < p.length; j += 2) ctx.lineTo(p[j]!, p[j + 1]!);
    }
    ctx.stroke();
  }
  if (rank >= 1 && !calm) {
    const img = glowSprite(color);
    for (let i = 0; i < rank * 6; i++) {
      const a = hash(seed + i * 7.1) * TAU;
      const u = clamp(k * 1.35 - hash(seed + i * 2.3) * 0.35, 0, 1);
      const d = R * lerp(2.1, 0.45, easeInCubic(u));
      const s = R * (0.05 + hash(i) * 0.06);
      ctx.globalAlpha = Math.sin(u * Math.PI) * fade;
      ctx.save();
      ctx.translate(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8);
      ctx.rotate(a);
      ctx.drawImage(img, -s * 2.6, -s * 0.7, s * 5.2, s * 1.4);
      ctx.restore();
    }
  }
  ctx.restore();
}

// ---------- shockwave ----------

const rings = new SpriteCache(8, 560_000);

const ringSprite = (color: string): HTMLCanvasElement => rings.get(color, 256, 256, (c) => {
  const band = (inner: number, outer: number, fill: string, peak: number): void => {
    const g = c.createRadialGradient(128, 128, inner, 128, 128, outer);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.75, fill);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.globalAlpha = peak;
    c.fillStyle = g;
    c.beginPath();
    c.arc(128, 128, outer, 0, TAU);
    c.fill();
  };
  band(96, 127, color, 0.9);
  band(114, 124, '#FFFFFF', 0.85);
});

/** Behind the stone: the wave along the bench and, for better finds, one through the air. */
export function drawBreakBack(ctx: Ctx, stage: Stage, r: Reveal, t: number, calm: boolean): void {
  const u = t - r.hold;
  if (u <= 0 || r.miss) return;
  const rank = rankOf(r);
  const { x, y } = stage.geode;
  const R = stage.geode.r;
  const color = revealColor(r);
  ctx.save();
  const base = ctx.globalAlpha;
  ctx.globalCompositeOperation = 'lighter';
  // light pooling on the bench under the find
  const pool = smooth(u / 0.18) * (1 - 0.55 * smooth((u - 0.5) / 0.9));
  const pw = R * (2.1 + rank * 0.35);
  ctx.globalAlpha = base * pool * (0.28 + rank * 0.07);
  ctx.drawImage(glowSprite(color), x - pw, stage.benchY - pw * 0.2, pw * 2, pw * 0.4);
  if (!calm) {
    const k = u / (0.42 + rank * 0.05);
    if (k < 1) {
      const w = R * (0.8 + easeOutCubic(k) * (2 + rank * 0.45));
      ctx.globalAlpha = base * (1 - k) ** 2 * 0.75;
      ctx.drawImage(ringSprite(color), x - w, stage.benchY - w * 0.24, w * 2, w * 0.48);
      ctx.globalAlpha *= 0.6;
      if (rank >= 1) ctx.drawImage(ringSprite(color), x - w * 0.9, y - w * 0.9, w * 1.8, w * 1.8);
    }
    // the wave through the air takes the rarity's own shape: diamond, hexagon or starburst
    const s = (u - 0.04) / (0.5 + rank * 0.08);
    const outline = rank > 0 && !r.golden ? rarityOutline(r.rarity) : [];
    if (outline.length && s > 0 && s < 1) {
      const reach = R * (0.9 + easeOutCubic(s) * (1.5 + rank * 0.3));
      ctx.save();
      ctx.translate(x, y - R * 0.1);
      ctx.rotate(s * 0.5);
      ctx.beginPath();
      outline.forEach(([px, py], i) => (i ? ctx.lineTo(px * reach, py * reach) : ctx.moveTo(px * reach, py * reach)));
      ctx.closePath();
      ctx.lineJoin = 'round';
      ctx.globalAlpha = base * (1 - s) ** 1.4;
      ctx.strokeStyle = color;
      ctx.lineWidth = R * 0.16 * (1 - s) + 1.5;
      ctx.stroke();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = R * 0.04 * (1 - s) + 0.5;
      ctx.stroke();
      ctx.restore();
    }
    const k2 = (u - 0.12) / 0.5;
    if (rank >= 3 && k2 > 0 && k2 < 1) {
      const w = R * (0.7 + easeOutCubic(k2) * 2.6);
      ctx.globalAlpha = base * (1 - k2) ** 1.5;
      ctx.drawImage(ringSprite('#FF5FD0'), x - w, y - w, w * 2, w * 2);
    }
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

/** The burst itself: slabs, the flare across the lens, the dust where the halves land. */
export function drawBreakFront(
  ctx: Ctx, stage: Stage, r: Reveal, t: number, tier: number, lean: boolean, calm: boolean,
): void {
  const u = t - r.hold;
  if (u <= 0) return;
  const rank = r.miss ? 0 : rankOf(r);
  const { x, y } = stage.geode;
  const R = stage.geode.r;
  const color = revealColor(r);
  ctx.save();
  const base = ctx.globalAlpha;

  if (!calm && u < FADE_FROM + FADE_FOR) {
    const n = Math.round((r.miss ? 7 : [11, 15, 20, 26][rank]!) * (lean ? 0.6 : 1));
    const tw = breakClock(u, rank);
    const floor = (stage.benchY - y) / R + 0.04;
    const fade = 1 - smooth((u - FADE_FROM) / FADE_FOR);
    for (let i = 0; i < n; i++) {
      const h = (j: number): number => hash(r.seed + i * 13.7 + j * 3.1);
      // fanned over the upper half circle, the odd ones low and wide
      const a = -Math.PI / 2 + (((i * 7) % n + h(1)) / n - 0.5) * Math.PI * 1.75;
      const speed = (r.miss ? 1.6 : 2.7 + rank * 0.25) * (0.7 + h(2) * 0.75);
      const [px, py, moved] = flight(
        tw, Math.cos(a) * 0.55, Math.sin(a) * 0.5,
        Math.cos(a) * speed * 1.15, Math.sin(a) * speed - 0.9, floor + h(3) * 0.14,
      );
      const look = shardSprite(tier, r.golden ? 'COMMON' : r.rarity, r.golden, i % SHARDS);
      if (!look) break;
      // solid to the end: they shrink away rather than turning see-through. A few heavy slabs, many crumbs.
      const size = R * (0.07 + h(4) ** 3 * 0.29) * clamp(u / 0.04, 0.5, 1) * (0.4 + 0.6 * fade);
      const tumble = 0.86 + 0.14 * Math.cos(h(5) * TAU + moved * (5 + h(6) * 9));
      // a short smear behind each while it is still fast
      if (u < 0.2 && !lean) {
        const [bx, by] = flight(Math.max(0, tw - 0.035), Math.cos(a) * 0.55, Math.sin(a) * 0.5,
          Math.cos(a) * speed * 1.15, Math.sin(a) * speed - 0.9, floor + h(3) * 0.14);
        ctx.globalAlpha = base * 0.32;
        ctx.drawImage(look, x + bx * R - size * 0.85, y + by * R - size * 0.85, size * 1.7, size * 1.7);
        ctx.globalAlpha = base;
      }
      ctx.save();
      ctx.globalAlpha = base * clamp(fade * 4, 0, 1);
      ctx.translate(x + px * R, y + py * R);
      ctx.rotate(h(7) * TAU + moved * (h(8) - 0.5) * 13);
      ctx.scale(tumble, 1);
      ctx.drawImage(look, -size, -size, size * 2, size * 2);
      ctx.restore();
    }
  }

  // slivers of the crystal itself fly further and faster than the stone, flashing as they turn
  if (!calm && !r.miss && u < 0.9) {
    const n = Math.round([7, 11, 16, 24][rank]! * (lean ? 0.55 : 1));
    const floor = (stage.benchY - y) / R + 0.06;
    const tw = breakClock(u, rank);
    const fade = 1 - smooth((u - 0.6) / 0.3);
    const look = splinterSprite(r.golden ? '#FFC82E' : r.crystal.color);
    const second = splinterSprite(color);
    for (let i = 0; i < n; i++) {
      const h = (j: number): number => hash(r.seed + i * 7.9 + j * 5.3);
      const a = -Math.PI / 2 + ((i + h(1)) / n - 0.5) * Math.PI * 1.9;
      const speed = 3.6 + h(2) * 2.6 + rank * 0.3;
      const vx = Math.cos(a) * speed;
      const vy = Math.sin(a) * speed - 0.6;
      const [px, py, moved] = flight(tw, Math.cos(a) * 0.3, Math.sin(a) * 0.3, vx, vy, floor + h(3) * 0.12);
      const long = R * (0.2 + h(4) * 0.2) * fade;
      if (long < 1) continue;
      const wide = long * (SPLINTER_W / SPLINTER_H) * (0.35 + 0.65 * Math.abs(Math.cos(moved * 11 + i)));
      ctx.save();
      ctx.translate(x + px * R, y + py * R);
      // pointing along the way it flies, then tumbling to rest
      ctx.rotate(Math.atan2(vy + GRAVITY * moved, vx) + Math.PI / 2 + moved * moved * (h(5) - 0.5) * 9);
      ctx.drawImage(i % 3 ? look : second, -wide / 2, -long / 2, wide, long);
      ctx.restore();
    }
  }

  ctx.globalCompositeOperation = 'lighter';
  if (!r.miss) {
    // a streak of light across the lens at the instant of the break
    const k = u / (0.24 + rank * 0.07);
    if (k < 1) {
      const w = R * (3.2 + rank * 0.9) * (0.55 + 0.45 * easeOutCubic(clamp(u / 0.07, 0, 1)));
      const hh = w * (FLARE_H / FLARE_W) * (1.3 - k);
      ctx.globalAlpha = base * clamp((1 - k) * 4, 0, 1);
      ctx.drawImage(flareSprite(color), x - w / 2, y - hh / 2, w, hh);
    }
    // glitter drifting down through the light afterwards
    const settle = smooth((u - 0.3) / 0.3);
    if (!calm && settle > 0) {
      const n = lean ? 6 : 8 + rank * 5;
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
  // the halves come down: dust off the bench on both sides
  const land = (u - 0.33) / 0.4;
  if (!calm && land > 0 && land < 1) {
    const img = glowSprite('#E8CFA8');
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const s = R * (0.16 + i * 0.05 + easeOutCubic(land) * 0.2);
        const px = x + side * R * (0.7 + i * 0.3 + easeOutCubic(land) * (0.2 + i * 0.12));
        ctx.globalAlpha = base * (1 - land) * 0.7;
        ctx.drawImage(img, px - s, stage.benchY - s * (0.5 + land * 0.3), s * 2, s);
      }
    }
  }
  ctx.restore();
}

/** A few slabs that come straight at the lens, huge and gone in half a second. */
export function drawBreakNear(ctx: Ctx, stage: Stage, r: Reveal, t: number, tier: number, calm: boolean): void {
  const u = t - r.hold;
  if (u <= 0 || r.miss || calm) return;
  const rank = rankOf(r);
  const k = breakClock(u, rank) / 0.5;
  if (k >= 1) return;
  const { x, y } = stage.geode;
  const R = stage.geode.r;
  const base = ctx.globalAlpha;
  const n = [0, 2, 3, 5][rank]!;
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
