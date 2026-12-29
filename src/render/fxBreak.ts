/**
 * The cinematic side of a break: the camera push, the stones thrown out in slow motion, the rings behind
 * the rock, the points of crystal behind a find, dust on the bench and the last rock's exit. (The shell itself, its cracks
 * and its pieces are in geodeRenderer.ts.) All of it is a function of the split's age, so a tap skips it
 * cleanly; the pictures are cut once.
 */
import type { Stage } from '../shared/layout';
import type { CrystalDef, GeodeDrawOptions, RenderView } from '../shared/types';
import { drawSpecimenSprite } from './crystalArt';
import { clamp, easeInCubic, easeOutCubic, hash, shade, sparkle, TAU, withAlpha, type Ctx } from './fxMath';
import { drawRankFrame } from './fxRarity';
import { LEAP_LAND, STAND, beatOf, paintFind, rankOf, revealColor, soft, type Reveal } from './fxReveal';
import { rehearse } from './rehearse';
import { FLARE_H, FLARE_W, flareSprite, glowSprite, puffSprite } from './fxSprites';
import { drawGeodeExit, HALF_LANDS } from './geodeRenderer';
import { shardSprite, SHARDS } from './geodeSprites';
import { makeCanvas, remember } from './geodeUtil';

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

/** Once the find's rank is about to be said, loose stones keep out of the band it is said in. */
const lidOver = (stage: Stage, u: number): number =>
  stage.w > stage.h * 2 ? stage.y : stage.y + (stage.news.y + stage.news.h - stage.y) * smooth((u - 0.04) / 0.14);

// ---------- pictures ----------

/** A wave of light `R` px out: drawn as arcs, one laid over the other, as a picture of it would be mostly empty. */
function lightRing(ctx: Ctx, x: number, y: number, R: number, thick: number, color: string): void {
  const base = ctx.globalAlpha;
  ctx.beginPath();
  ctx.arc(x, y, R, 0, TAU);
  for (const [w, a, white] of [[1, 0.16, 0], [0.62, 0.22, 0], [0.32, 0.4, 0], [0.1, 0.95, 1]] as const) {
    ctx.globalAlpha = base * a;
    ctx.lineWidth = thick * w;
    ctx.strokeStyle = white ? '#FFFFFF' : color;
    ctx.stroke();
  }
  ctx.globalAlpha = base;
}

const SHARD_W = 56;
const SHARD_H = 150;
const cut = new Map<string, HTMLCanvasElement>();
/** A sliver of clear crystal with a point at both ends: lit facets, a bright ridge, light in its heart. */
function clearShard(color: string): HTMLCanvasElement {
  const hit = cut.get(color);
  if (hit) return hit;
  const img = makeCanvas(SHARD_W, SHARD_H);
  const c = img.getContext('2d')!;
  const face = (pts: number[], from: string, to: string, a: number): void => {
    const g = c.createLinearGradient(0, 8, 0, SHARD_H - 8);
    g.addColorStop(0, withAlpha(from, a));
    g.addColorStop(0.5, withAlpha(to, a * 0.78));
    g.addColorStop(1, withAlpha(from, a));
    c.beginPath();
    for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i]!, pts[i + 1]!);
    c.closePath();
    c.fillStyle = g;
    c.fill();
  };
  const glow = c.createRadialGradient(28, 75, 2, 28, 75, 72);
  glow.addColorStop(0, withAlpha(color, 0.75));
  glow.addColorStop(1, withAlpha(color, 0));
  c.fillStyle = glow;
  c.fillRect(0, 0, SHARD_W, SHARD_H);
  // clear glass: the far edges show through the near ones, and it is brightest where it is thin
  face([31, 6, 47, 58, 38, 104, 23, 144, 10, 88, 15, 44], shade(color, -0.3), shade(color, -0.55), 0.85);
  face([31, 6, 15, 44, 10, 88, 22, 78], shade(color, 0.8), shade(color, 0.35), 0.95);
  face([31, 6, 22, 78, 36, 70, 47, 58], shade(color, 0.45), shade(color, 0.05), 0.9);
  face([10, 88, 22, 78, 23, 144], shade(color, 0.3), shade(color, -0.2), 0.9);
  face([22, 78, 36, 70, 38, 104, 23, 144], shade(color, 0.6), shade(color, 0.1), 0.85);
  c.lineJoin = 'round';
  const edge = (w: number, a: number, ...pts: number[]): void => {
    c.strokeStyle = `rgba(255,255,255,${a})`;
    c.lineWidth = w;
    c.beginPath();
    for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i]!, pts[i + 1]!);
    c.stroke();
  };
  edge(1.2, 0.55, 31, 6, 47, 58, 38, 104, 23, 144, 10, 88, 15, 44, 31, 6);
  edge(2.2, 0.95, 31, 8, 22, 78, 23, 140);
  edge(1.4, 0.8, 10, 88, 22, 78, 36, 70, 47, 58);
  sparkle(c, 25, 40, 12, '#FFFFFF');
  return remember(cut, color, img, 32);
}

const DUST = '#E9D6B4';
/** Dust that leaves the foot of the rock in a flat ring: the far side of it behind the stone, the near side before it. */
function dustRing(ctx: Ctx, stage: Stage, k: number, near: boolean, strength: number): void {
  if (k <= 0 || k >= 1) return;
  const { x, r: R } = stage.geode;
  const img = puffSprite(DUST);
  const go = easeOutCubic(k);
  const base = ctx.globalAlpha;
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) / 16) * TAU;
    if (Math.sin(a) > 0 !== near) continue;
    const far = R * (0.74 + go * (0.72 + 0.22 * hash(i * 3.3)));
    const size = R * (0.09 + 0.17 * go) * (0.75 + 0.5 * hash(i * 7.1));
    const px = x + Math.cos(a) * far;
    const py = stage.benchY + Math.sin(a) * far * 0.17 - size * (0.25 + go * 0.4);
    // over the stone's own foot it stays thin
    ctx.globalAlpha = base * strength * (1 - k) * (near ? 0.35 + 0.65 * Math.abs(Math.cos(a)) : 1);
    ctx.drawImage(img, px - size, py - size * 0.8, size * 2, size * 1.6);
  }
  ctx.globalAlpha = base;
}

/** From the contact to the call of the blow's wave (s): the stage starts it late, the dust does not wait. */
const WAVE_LATE = 0.11;
/** The wave of the blow: dust thrown out along the bench and one soft ring of light from behind the rock. */
export function drawBlowRing(ctx: Ctx, stage: Stage, u: number, color: string, calm: boolean): void {
  const t = u + WAVE_LATE;
  if (calm || t <= 0 || t >= 0.46) return;
  const { x, y, r } = stage.geode;
  dustRing(ctx, stage, t / 0.46, false, 0.8);
  const k = t / 0.3;
  if (k >= 1) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha *= 0.6 * (1 - k) * (1 - k);
  lightRing(ctx, x, y, r * (0.88 + 0.55 * easeOutCubic(k)), r * (0.34 - 0.2 * k), color);
  ctx.restore();
}
rehearse('dust and light of a break', () => {
  for (const color of ['#FFF8E6', '#FFB52E', '#4DB8FF', '#E4F6FF']) glowSprite(color);
  puffSprite(DUST);
});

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
  // waves in the find's own light: one for a Rare, two of gold for a Mythic
  const waves = calm || soft(r) ? 0 : beatOf(r).rings;
  for (let i = 0; i < waves; i++) {
    const s = (u - i * 0.12) / 0.5;
    if (s <= 0 || s >= 1) continue;
    const reach = R * (0.7 + easeOutCubic(s) * 1.15);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = base * (1 - s) ** 1.3;
    lightRing(ctx, x, y - R * 0.05, reach, R * (0.42 - 0.24 * s), rank === 3 ? '#FFC23A' : '#48B4FF');
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.restore();
}

// ---------- crumbs, dust and what each rarity adds ----------

const GRAVITY = 6.2;
/** The crumbs have shrunk away by then (s after the shell gave). */
const CRUMBS_GONE = 1.1;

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

/** Shards of an Epic: how long they fly out, when the first is drawn back in, and how long its way takes (s after the shell gave). */
const HANG_OUT = 0.15;
const HANG_TILL = 0.32;
const HANG_IN = 0.2;

/** An Epic's burst: slivers of its crystal fly out, hang in the air as if time had stopped, and are drawn back in to become the find. */
function hangingShards(ctx: Ctx, stage: Stage, r: Reveal, u: number, lean: boolean): void {
  if (u >= HANG_TILL + HANG_IN + 0.2) return;
  const { x, y } = stage.geode;
  const R = stage.geode.r;
  const base = ctx.globalAlpha;
  const n = lean ? 8 : 12;
  const own = clearShard(r.crystal.color);
  const pale = clearShard(r.crystal.color2);
  const ceiling = lidOver(stage, u);
  for (let i = 0; i < n; i++) {
    const h = (j: number): number => hash(r.seed + i * 7.9 + j * 5.3);
    const back = clamp((u - HANG_TILL - i * 0.013) / HANG_IN, 0, 1);
    if (back >= 1) continue;
    // a fan over each half: the middle belongs to the find
    const side = i % 2 ? 1 : -1;
    const row = (i >> 1) / Math.max(1, (n >> 1) - 1);
    const a = -Math.PI / 2 + side * (0.42 + row * 1.35 + (h(1) - 0.5) * 0.16);
    const out = easeOutCubic(clamp(u / HANG_OUT, 0, 1)) * (1 - back * back * back);
    const far = R * (1.02 + ((i >> 1) % 2) * 0.36 + h(2) * 0.12) * out;
    const drift = Math.sin(u * 5 + i) * R * 0.02;
    const px = x + Math.cos(a) * far * 1.06;
    const long = R * (0.42 + h(4) ** 2 * 0.5) * clamp(u / 0.06, 0.3, 1) * (1 - 0.55 * back);
    // (the band of news above the rock stays free)
    const py = Math.max(ceiling + long * 0.46, y - R * 0.1 + Math.sin(a) * far * 0.98 + drift + back * back * R * 0.1);
    ctx.save();
    ctx.translate(px, py);
    // each points away from the heart, and turns slowly while it hangs
    ctx.rotate(a + Math.PI / 2 + (h(5) - 0.5) * 0.5 + (u - 0.1) * (h(6) - 0.5) * 1.6 * (1 - back));
    ctx.scale(1, 1 + 0.9 * Math.sin(back * Math.PI));
    ctx.drawImage(i % 3 ? own : pale, -long * (SHARD_W / SHARD_H) * 0.5, -long / 2, long * (SHARD_W / SHARD_H), long);
    ctx.restore();
    const wink = Math.sin(clamp((u - 0.14 - h(7) * 0.14) / 0.14, 0, 1) * Math.PI);
    if (wink > 0.05) sparkle(ctx, px, py - long * 0.2, R * 0.13 * wink, '#FFFFFF');
  }
  // the heart answers as they arrive
  const heart = clamp((u - HANG_TILL - 0.1) / 0.32, 0, 1);
  if (heart > 0 && heart < 1) {
    const s = R * (0.7 + 0.5 * heart);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = base * Math.sin(heart * Math.PI) * 0.8;
    ctx.drawImage(glowSprite(r.crystal.color), x - s, y - R * 0.15 - s, s * 2, s * 2);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = base;
  }
}

/** A Rare's shimmer: a curtain of blue light runs over the open stone, and glitter hangs in the air where it has passed. */
function blueShimmer(ctx: Ctx, stage: Stage, r: Reveal, u: number, lean: boolean): void {
  if (u < 0.08 || u > 1.5) return;
  const { x, y } = stage.geode;
  const R = stage.geode.r;
  const base = ctx.globalAlpha;
  const way = r.mirror ? -1 : 1;
  const k = (u - 0.08) / 0.5;
  const at = (-1.9 + 3.8 * smooth(k)) * way;
  if (k < 1) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = base * Math.sin(k * Math.PI) * 0.75;
    ctx.save();
    ctx.translate(x + at * R, y - R * 0.05);
    ctx.rotate(0.22 * way);
    ctx.drawImage(glowSprite('#4DB8FF'), -R * 0.42, -R * 1.15, R * 0.84, R * 2.3);
    ctx.drawImage(glowSprite('#E4F6FF'), -R * 0.09, -R * 1.05, R * 0.18, R * 2.1);
    ctx.restore();
    ctx.globalCompositeOperation = 'source-over';
  }
  const n = lean ? 12 : 22;
  for (let i = 0; i < n; i++) {
    const px = ((i + hash(i * 3.1 + r.seed)) / n) * 3.5 - 1.75;
    const since = u - 0.08 - 0.5 * ((px * way + 1.9) / 3.8);
    if (since <= 0) continue;
    const a = Math.min(1, since / 0.06) * Math.exp(-since * 2.6) * (0.55 + 0.45 * Math.sin(u * 17 + i * 2.1));
    if (a < 0.04) continue;
    const py = -0.95 + 1.6 * hash(i * 9.7 + 2) + since * 0.12;
    ctx.globalAlpha = base * a;
    sparkle(ctx, x + px * R, y + py * R, R * (0.05 + 0.08 * hash(i * 1.7)), i % 3 ? '#BFE8FF' : '#FFFFFF');
  }
  ctx.globalAlpha = base;
}

/** A Mythic pays for its held breath with gold: a fountain of it out of the open stone, that slows, hangs and comes down as glitter. */
function goldFountain(ctx: Ctx, stage: Stage, r: Reveal, u: number, lean: boolean): void {
  if (u > 2.4) return;
  const { x, y } = stage.geode;
  const R = stage.geode.r;
  const base = ctx.globalAlpha;
  const glowing = glowSprite('#FFB52E');
  const n = lean ? 20 : 34;
  for (let i = 0; i < n; i++) {
    const h = (j: number): number => hash(r.seed + i * 4.3 + j * 6.1);
    const t = u - 0.02 - h(1) * 0.22;
    const life = 1.2 + h(2) * 0.8;
    if (t <= 0 || t >= life) continue;
    const side = i % 2 ? 1 : -1;
    // thrown hard, stopped by the air, then falling slowly
    const go = 1 - Math.exp(-t * 6);
    const px = x + side * R * (0.12 + go * (0.35 + h(3) * 1.35)) + Math.sin(t * 3 + i) * R * 0.04;
    const py = y + R * 0.3 - go * R * (0.7 + h(4) * 1.15) + t * t * R * 0.42;
    if (py < stage.y + 4 || py > stage.benchY + R * 0.1) continue;
    const a = Math.min(1, (1 - t / life) * 2.2) * (t < 0.3 ? 1 : 0.6 + 0.4 * Math.sin(u * 14 + i * 1.9));
    const s = R * (0.045 + 0.06 * h(5));
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = base * a * 0.8;
    ctx.drawImage(glowing, px - s * 1.5, py - s * 1.5, s * 3, s * 3);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = base * a;
    sparkle(ctx, px, py, s * (1 + 0.4 * h(6)), i % 3 ? '#FFE9A6' : '#FFFFFF');
  }
  ctx.globalAlpha = base;
}

/** What the opening throws about: dust at the foot, crumbs off the edge of the shell, and the rarity's own light. Never anything over the find. */
export function drawBreakFront(
  ctx: Ctx, stage: Stage, r: Reveal, t: number, tier: number, lean: boolean, calm: boolean, width: number,
): void {
  const u = t - r.hold;
  if (!calm) dustRing(ctx, stage, (t + beatOf(r).contact / 1000) / 0.46, true, 0.7);
  if (u <= 0) return;
  const rank = r.miss ? 0 : rankOf(r);
  const { x, y } = stage.geode;
  const R = stage.geode.r;
  const color = revealColor(r);
  ctx.save();
  const base = ctx.globalAlpha;

  if (!calm && !soft(r) && u < CRUMBS_GONE) {
    // crumbs break off the outer rim and roll out to the sides
    const n = Math.round((r.miss ? 12 : beatOf(r).stones) * (lean ? 0.6 : 1));
    const floor = (stage.benchY - y) / R + 0.03;
    const fade = 1 - smooth((u - CRUMBS_GONE + 0.35) / 0.35);
    for (let i = 0; i < n; i++) {
      const h = (j: number): number => hash(r.seed + i * 13.7 + j * 3.1);
      const age = u - h(9) * 0.16;
      if (age <= 0) continue;
      const side = i % 2 ? 1 : -1;
      const [px, py, moved] = flight(
        age, side * (0.86 + h(1) * 0.2), -0.3 + h(2) * 0.95, side * (0.8 + h(3) * 1.05), -0.8 - h(4) * 0.9, floor + h(5) * 0.12,
      );
      if (Math.abs(px) > 1.95) continue;
      const look = shardSprite(tier, r.golden ? 'COMMON' : r.rarity, r.golden, i % SHARDS);
      if (!look) break;
      const size = R * (0.035 + h(6) ** 2 * 0.075) * (0.3 + 0.7 * fade);
      ctx.save();
      ctx.globalAlpha = base * clamp(fade * 4, 0, 1);
      ctx.translate(x + px * R, y + py * R);
      ctx.rotate(h(7) * TAU + moved * (h(8) - 0.5) * 16);
      ctx.drawImage(look, -size, -size, size * 2, size * 2);
      ctx.restore();
    }
    ctx.globalAlpha = base;
  }

  if (!calm && !r.miss && !soft(r)) {
    const kind = r.golden || r.radiant ? null : r.rarity;
    if (kind === 'RARE') blueShimmer(ctx, stage, r, u, lean);
    else if (kind === 'EPIC') hangingShards(ctx, stage, r, u, lean);
    else if (kind === 'MYTHIC') goldFountain(ctx, stage, r, u, lean);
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
  // the two halves come down: dust leaps out from under each of them, never over the find
  const land = (u - HALF_LANDS) / 0.42;
  if (!calm && land > 0 && land < 1 && !soft(r)) {
    const img = puffSprite(DUST);
    const go = easeOutCubic(land);
    ctx.globalAlpha = base * (1 - land) * 0.7;
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const size = R * (0.09 + 0.13 * go) * (1 - i * 0.1);
        const px = x + side * R * (0.98 + (i - 1.3) * (0.2 + 0.22 * go));
        ctx.drawImage(img, px - size, stage.benchY - size * (0.9 + 0.3 * go), size * 2, size * 1.5);
      }
    }
  }
  // a plain find comes down with a thud: dust leaps out from under its foot
  const thud = (u - beatOf(r).alone / 1000 - LEAP_LAND) / 0.34;
  if (!calm && !rank && !r.miss && !r.mega && !r.twin && thud > 0 && thud < 1) {
    const img = puffSprite(DUST);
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
