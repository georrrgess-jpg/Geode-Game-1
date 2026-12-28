/**
 * The four special rocks, each readable at a glance. Studded: five cut gems on a gold chain. Volatile:
 * swollen, split by pulsing hot seams and spitting sparks. Armored: iron bands and a lock that fly off
 * at the first blow. Twin: two stones grown together at the waist, one cyan and one magenta.
 * The bands and the chain are rendered on each place's own stone (art/geodes.py).
 */
import type { GeodeDrawOptions, RockTrait } from '../shared/types';
import {
  TAU, type Ctx, type Pt, type RGB, clamp, css, dprOf, easeOutCubic, fillPoly, glint, lerp, orb, reducedMotion, rng,
  strokeLine, tracePoly, bucket,
} from './geodeUtil';
import { TONES } from './geodeRarity';
import { type Geometry, FLOOR, pairs, tracePath, wedge } from './geodeShell';
import { BOX_TOP, BOX_W, BOX_X, tintSprite } from './geodeSprites';
import { META } from './geodeMeta';
import { sprite } from './sprites';

const RED: RGB = [255, 42, 20];
const EMBER: RGB = [255, 140, 30];
const CYAN: RGB = [20, 210, 255];
const MAGENTA: RGB = [255, 40, 160];
const STEEL: RGB = [170, 200, 255];

/** Seconds the armour takes to fly apart. */
const BREAK_TIME = 0.9;

/** A volatile rock's heartbeat, 0..1: two quick thuds, then a gap. */
export function heartbeat(time: number): number {
  if (reducedMotion()) return 0.4;
  const t = (time * 1.25) % 1;
  return Math.exp(-((t - 0.12) ** 2) / 0.004) + 0.7 * Math.exp(-((t - 0.38) ** 2) / 0.006);
}

// ---------- The pictures ----------
const WORN: Partial<Record<RockTrait, (tier: number) => string>> = {
  studded: (tier) => `geode/${tier}-studded`,
  armored: (tier) => `geode/${tier}-armor`,
  twin: () => 'geode/trait-twin',
};

/** The picture a special rock of this place wears, if it has one. */
export function traitArt(tier: number, trait: RockTrait): string[] {
  const name = WORN[trait]?.(tier);
  return name ? [name] : [];
}

const worn = (o: GeodeDrawOptions): HTMLImageElement | null => sprite(WORN[o.trait!]!(o.tier));

const paintOverlay = (ctx: Ctx, img: CanvasImageSource): void => {
  ctx.drawImage(img, -BOX_X, -BOX_TOP, BOX_W, BOX_W);
};

/** Make sure the picture of the waiting rock's trait is decoding. */
export function warmTrait(o: GeodeDrawOptions): void {
  if (o.trait && WORN[o.trait]) worn(o);
}

// ---------- Behind the stone ----------
export function traitAura(ctx: Ctx, o: GeodeDrawOptions, a: number): void {
  const { x, r, time } = o;
  const y = o.y - r * 0.05;
  const calm = reducedMotion();
  if (o.trait === 'volatile') {
    const b = heartbeat(time);
    orb(ctx, x, y, r * (1.62 + b * 0.2), RED, (0.55 + b * 0.4) * a);
    orb(ctx, x, y + r * 0.8, r * 1.35, EMBER, (0.5 + b * 0.35) * a, r * 0.34);
    if (!calm) {
      // warning rings leaving on each beat
      const k = ((time * 1.25) % 1) / 0.8;
      if (k < 1) {
        ctx.beginPath();
        ctx.ellipse(x, y, r * (1 + k * 0.55), r * (0.95 + k * 0.5), 0, 0, TAU);
        ctx.strokeStyle = css(RED, (1 - k) * 0.7 * a);
        ctx.lineWidth = r * 0.075 * (1 - k) + 1;
        ctx.stroke();
      }
    }
  } else if (o.trait === 'twin') {
    const sway = calm ? 0 : Math.sin(time * 1.8) * 0.06;
    orb(ctx, x - r * (0.55 + sway), y, r * 1.3, CYAN, 0.75 * a);
    orb(ctx, x + r * (0.55 + sway), y, r * 1.3, MAGENTA, 0.75 * a);
    orb(ctx, x - r * 0.6, y + r * 0.82, r * 0.85, CYAN, 0.65 * a, r * 0.24);
    orb(ctx, x + r * 0.6, y + r * 0.82, r * 0.85, MAGENTA, 0.65 * a, r * 0.24);
    twinOrbit(ctx, o, false);
  } else if (o.trait === 'studded') {
    orb(ctx, x, y, r * 1.45, [255, 224, 150], (0.34 + (calm ? 0 : Math.sin(time * 2) * 0.08)) * a);
  } else if (o.trait === 'armored' && o.hitsDone === 0) {
    orb(ctx, x, y, r * 1.4, STEEL, 0.34 * a);
  }
}

// ---------- On the stone (inside the drop/shake pose, in px around the centre) ----------
const fissureCache = new Map<number, Pt[][]>();

/** Jagged splits running out from a hot spot, in radius units. */
function fissures(seed: number): Pt[][] {
  let out = fissureCache.get(seed);
  if (out) return out;
  const r = rng(seed ^ 0x51f15e);
  out = [];
  const hx = (r() - 0.5) * 0.25;
  const hy = -0.05 + (r() - 0.5) * 0.25;
  for (let i = 0; i < 6; i++) {
    let a = (i / 6) * TAU + r() * 0.6;
    let x = hx;
    let y = hy;
    const line: Pt[] = [[x, y]];
    for (let s = 0; s < 6; s++) {
      a += (s % 2 ? 1 : -1) * (0.3 + r() * 0.6);
      const l = 0.12 + r() * 0.1;
      x += Math.cos(a) * l;
      y += Math.sin(a) * l * 0.9;
      line.push([x, y]);
      if (s === 2) {
        const b = a + (r() < 0.5 ? 1.1 : -1.1);
        out.push([[x, y], [x + Math.cos(b) * 0.13, y + Math.sin(b) * 0.12], [x + Math.cos(b + 0.6) * 0.27, y + Math.sin(b + 0.6) * 0.23]]);
      }
    }
    out.push(line);
  }
  fissureCache.set(seed, out);
  if (fissureCache.size > 12) fissureCache.delete(fissureCache.keys().next().value as number);
  return out;
}

function volatileSkin(ctx: Ctx, o: GeodeDrawOptions, geo: Geometry): void {
  const { r, time } = o;
  const b = heartbeat(time);
  const tint = tintSprite(o.tier, o.rarity, o.golden, 'volatile', bucket(r * dprOf(ctx)));
  ctx.save();
  ctx.scale(r, r);
  if (tint) paintOverlay(ctx, tint);
  ctx.beginPath();
  tracePath(ctx, geo);
  ctx.clip();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // heat building under the crust
  ctx.globalCompositeOperation = 'lighter';
  orb(ctx, 0, 0, 0.9, RED, 0.16 + b * 0.34);
  ctx.globalCompositeOperation = 'source-over';
  const paths = fissures(o.seed);
  const swell = 1 + b * 0.55;
  const base = ctx.globalAlpha;
  for (const p of paths) {
    const main = p.length > 4;
    const w = (main ? 0.062 : 0.038) * swell;
    ctx.globalAlpha = base * (0.28 + b * 0.3);
    strokeLine(ctx, p, '#FF2400', w * 2.6);
    ctx.globalAlpha = base;
    wedge(ctx, p, w * 1.7, w * 0.3, '#240408');
    wedge(ctx, p, w * 1.05, w * 0.12, '#FF2A08');
    wedge(ctx, p, w * 0.52, w * 0.04, b > 0.5 ? '#FFF6B0' : '#FFB81E');
  }
  const hot = paths[0]?.[0];
  if (hot) {
    ctx.globalCompositeOperation = 'lighter';
    orb(ctx, hot[0], hot[1], 0.24 + b * 0.12, [255, 210, 90], 0.9);
  }
  ctx.restore();
}

function armorSkin(ctx: Ctx, o: GeodeDrawOptions): void {
  if (o.hitsDone > 0) return;
  const img = worn(o);
  if (!img) return;
  ctx.save();
  ctx.scale(o.r, o.r);
  paintOverlay(ctx, img);
  // the lock catches the lamp now and then
  const lock = META.trait.armor[String(o.tier)]?.[5];
  const k = ((o.time + (o.seed % 31) / 10) % 3.4) / 0.6;
  if (lock && k < 1 && !reducedMotion()) {
    const a = Math.sin(k * Math.PI);
    glint(ctx, lock[0]! + 0.12, lock[1]! + 0.16, 0.2 * a, '#FFF8DC', a);
  }
  ctx.restore();
}

function studdedSkin(ctx: Ctx, o: GeodeDrawOptions): void {
  const img = worn(o);
  if (!img) return;
  const { r, time } = o;
  ctx.save();
  ctx.scale(r, r);
  paintOverlay(ctx, img);
  const g = META.trait.gems[String(o.tier)] ?? [];
  const calm = reducedMotion();
  for (let i = 0; i * 3 < g.length; i++) {
    const x = g[i * 3]!;
    const y = g[i * 3 + 1]!;
    const size = g[i * 3 + 2]!;
    // one after the other: two stars at most stand on a waiting rock (geodeRenderer.ts)
    const at = time * 0.7;
    const a = calm ? (i ? 0 : 0.8) : Math.floor(at) % (g.length / 3) === i ? Math.sin((at % 1) * Math.PI) : 0;
    if (a <= 0) continue;
    orb(ctx, x, y, size * 1.7, [255, 250, 230], a * 0.4);
    glint(ctx, x - size * 0.25, y - size * 0.35, size * 1.8 * (0.5 + a * 0.5), o.golden ? '#FFE48A' : o.rarity === 'COMMON' ? '#FFFFFF' : TONES[o.rarity].pale, a);
  }
  ctx.restore();
}

/** The waist: top to foot, in radii. */
const SEAM: Pt[] = [[0, -0.3], [0.03, -0.12], [-0.03, 0.08], [0.03, 0.28], [-0.02, 0.5], [0, 0.7]];

function twinSkin(ctx: Ctx, o: GeodeDrawOptions): void {
  const { r, time } = o;
  const calm = reducedMotion();
  const img = worn(o);
  ctx.save();
  ctx.scale(r, r);
  if (img) paintOverlay(ctx, img);
  if (!calm) {
    // two sparks running the waist from opposite ends
    ctx.globalCompositeOperation = 'lighter';
    for (const [from, tone] of [[0, CYAN], [1, MAGENTA]] as const) {
      const u = (time * 0.6) % 1;
      const k = (from ? 1 - u : u) * (SEAM.length - 1);
      const p = SEAM[Math.floor(k)]!;
      const q = SEAM[Math.min(SEAM.length - 1, Math.floor(k) + 1)]!;
      const x = lerp(p[0], q[0], k % 1);
      const y = lerp(p[1], q[1], k % 1);
      const a = Math.sin(u * Math.PI);
      orb(ctx, x, y, 0.18, tone, 0.8 * a);
      glint(ctx, x, y, 0.1, '#FFFFFF', a);
    }
  }
  ctx.restore();
}

/** The trait's dressing over the shell. Call inside the geode's pose, at its centre. */
export function traitSkin(ctx: Ctx, o: GeodeDrawOptions, geo: Geometry): void {
  if (o.trait === 'volatile') volatileSkin(ctx, o, geo);
  else if (o.trait === 'armored') armorSkin(ctx, o);
  else if (o.trait === 'studded') studdedSkin(ctx, o);
  else if (o.trait === 'twin') twinSkin(ctx, o);
}

// ---------- In front of the stone ----------
/** Sparks and smoke spat from the fissures. */
function volatileSparks(ctx: Ctx, o: GeodeDrawOptions): void {
  if (reducedMotion()) return;
  const { r, time } = o;
  const paths = fissures(o.seed);
  const rand = rng(o.seed ^ 0x5bab);
  for (let i = 0; i < 5; i++) {
    const phase = (time * (0.35 + rand() * 0.2) + rand()) % 1;
    const x = o.x + (rand() - 0.5) * r * 1.2 + Math.sin(phase * 5 + i) * r * 0.12;
    const y = o.y - r * (0.55 + phase * 0.95);
    orb(ctx, x, y, r * (0.1 + phase * 0.22), [52, 20, 34], Math.sin(phase * Math.PI) * 0.55);
  }
  ctx.lineCap = 'round';
  for (let i = 0; i < 18; i++) {
    const path = paths[Math.floor(rand() * paths.length)]!;
    const from = path[Math.floor(rand() * path.length)]!;
    const speed = 1.5 + rand() * 1.6;
    const phase = (time * speed * 0.55 + rand()) % 1;
    const dir = Math.atan2(from[1] + 0.05, from[0]) + (rand() - 0.5) * 0.9;
    const reach = 0.3 + rand() * 0.55;
    const at = (k: number): Pt => [
      o.x + (from[0] + Math.cos(dir) * reach * k) * r,
      o.y + (from[1] + Math.sin(dir) * reach * k - 0.35 * k + 0.55 * k * k) * r,
    ];
    const head = at(phase);
    const tail = at(Math.max(0, phase - 0.11));
    const a = 1 - phase;
    strokeLine(ctx, [tail, head], `rgba(255,${(150 + 90 * a) | 0},60,${a.toFixed(3)})`, Math.max(1.2, r * 0.022 * a));
    orb(ctx, head[0], head[1], r * 0.055, EMBER, a * 0.9);
  }
}

/** The plates knocked off by the first blow, tumbling away. */
function armorBurst(ctx: Ctx, o: GeodeDrawOptions): void {
  const age = o.hitAge;
  const img = o.trait === 'armored' ? worn(o) : null;
  if (!img || age === null || age >= BREAK_TIME || o.hitsDone !== 1) return;
  const { r } = o;
  const calm = reducedMotion();
  const rand = rng(o.seed ^ 0xa4a4);
  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.scale(r, r);
  {
    (META.trait.armor[String(o.tier)] ?? []).forEach((flat, i) => {
      const poly = pairs(flat);
      const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length;
      const cy = poly.reduce((s, p) => s + p[1], 0) / poly.length;
      const side = Math.abs(cx) < 0.15 ? (i % 2 ? 1 : -1) : Math.sign(cx);
      const vx = side * (0.9 + rand() * 1.1) + cx * 1.2;
      const vy = -1.3 - rand() * 1.1 + cy;
      const spin = side * (2 + rand() * 4);
      const t = calm ? 0 : age;
      ctx.save();
      ctx.globalAlpha *= clamp((BREAK_TIME - age) / 0.3);
      ctx.translate(cx + vx * t, cy + vy * t + 3.6 * t * t);
      ctx.rotate(spin * t);
      ctx.translate(-cx, -cy);
      ctx.beginPath();
      tracePoly(ctx, poly);
      ctx.clip();
      paintOverlay(ctx, img);
      ctx.restore();
    });
    // shards and sparks of metal
    if (!calm && age < 0.5) {
      const k = easeOutCubic(age / 0.5);
      for (let i = 0; i < 22; i++) {
        const a = rand() * TAU;
        const d = 0.55 + rand() * 1.0;
        const x = Math.cos(a) * d * (0.4 + k * 0.7);
        const y = Math.sin(a) * d * (0.4 + k * 0.6) + age * age * 2;
        if (i % 3) {
          strokeLine(ctx, [[x, y], [x - Math.cos(a) * 0.16 * (1 - k), y - Math.sin(a) * 0.16 * (1 - k)]],
            i % 2 ? '#FFE9A0' : '#E6F2FF', 0.022);
        } else {
          const s = 0.035 + rand() * 0.04;
          fillPoly(ctx, [[x, y - s], [x + s, y + s * 0.4], [x - s * 0.7, y + s * 0.8]], '#9FB0D8');
        }
      }
    }
  }
  if (age < 0.22) {
    ctx.globalCompositeOperation = 'lighter';
    orb(ctx, 0, -0.05, 1.3, [220, 235, 255], (1 - age / 0.22) * 0.9);
    glint(ctx, 0, -0.1, 1.2 * (0.4 + age * 3), '#FFFFFF', 1 - age / 0.22);
  }
  ctx.restore();
}

/** Two lights circling each other round a twin rock: the far half of the ring, or the near one. */
function twinOrbit(ctx: Ctx, o: GeodeDrawOptions, front: boolean): void {
  const { r, time } = o;
  const spin = reducedMotion() ? 0.6 : time * 2;
  for (const [turn, colour] of [[0, CYAN], [Math.PI, MAGENTA]] as const) {
    for (let k = 7; k >= 0; k--) {
      const b = spin + turn - k * 0.11;
      if (Math.sin(b) >= 0 !== front) continue;
      const x = o.x + Math.cos(b) * r * 1.2;
      const y = o.y + Math.sin(b) * r * 0.34 - Math.cos(b) * r * 0.2;
      orb(ctx, x, y, r * (0.15 - k * 0.013), colour, 0.95 - k * 0.1);
      if (!k) glint(ctx, x, y, r * 0.13, '#FFFFFF', 1);
    }
  }
}

/** Effects that leave the silhouette. Canvas px, outside the pose. */
export function traitFront(ctx: Ctx, o: GeodeDrawOptions): void {
  if (o.trait === 'volatile') volatileSparks(ctx, o);
  else if (o.trait === 'armored') armorBurst(ctx, o);
  else if (o.trait === 'twin') twinOrbit(ctx, o, true);
}

// ---------- After the split ----------
/** What a special rock leaves in the air as it opens. `halfX` is how far each half sits from the centre. */
export function traitSplit(ctx: Ctx, o: GeodeDrawOptions, t: number, halfX: number, miss: boolean): void {
  const { x, y, r, time } = o;
  const a = easeOutCubic(clamp(t / 0.4)) * (miss ? 0.4 : 1);
  if (o.trait === 'twin') {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    orb(ctx, x - halfX * r, y, r * 0.8, CYAN, 0.2 * a);
    orb(ctx, x + halfX * r, y, r * 0.8, MAGENTA, 0.2 * a);
    ctx.restore();
    // each half stands on a pool of its own colour
    orb(ctx, x - halfX * r, y + r * 0.82, r * 0.9, CYAN, 0.7 * a, r * 0.24);
    orb(ctx, x + halfX * r, y + r * 0.82, r * 0.9, MAGENTA, 0.7 * a, r * 0.24);
    // a double helix of light rising from the two hearts
    if (!miss && !reducedMotion()) {
      for (let i = 0; i < 16; i++) {
        const u = (time * 0.45 + i / 16) % 1;
        for (const [turn, col] of [[0, CYAN], [Math.PI, MAGENTA]] as const) {
          const px = x + Math.sin(u * 9 + turn + time) * r * 0.55 * (1 - u * 0.5);
          const py = y + r * (0.3 - u * 1.9);
          orb(ctx, px, py, r * 0.085 * (1 - u * 0.5), col, Math.sin(u * Math.PI) * a);
        }
      }
    }
  } else if (o.trait === 'volatile' && !miss) {
    const k = clamp(t / 0.6);
    if (k < 1) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      orb(ctx, x, y, r * (0.8 + k * 1.3), EMBER, (1 - k) * 0.85);
      ctx.restore();
      for (let i = 0; i < 2; i++) {
        const q = clamp((t - i * 0.1) / 0.55);
        if (q <= 0 || q >= 1) continue;
        ctx.beginPath();
        ctx.arc(x, y, r * lerp(0.4, 1.9, easeOutCubic(q)), 0, TAU);
        ctx.strokeStyle = css(i ? EMBER : RED, 1 - q);
        ctx.lineWidth = r * 0.11 * (1 - q) + 1;
        ctx.stroke();
      }
    }
    if (!reducedMotion() && t < 1.3) {
      const rand = rng(o.seed ^ 0xb00);
      ctx.lineCap = 'round';
      for (let i = 0; i < 26; i++) {
        const dir = rand() * TAU;
        const v = 1.2 + rand() * 2.2;
        const at = (s: number): Pt => [x + Math.cos(dir) * v * s * r, y + (Math.sin(dir) * v * s + 1.8 * s * s) * r];
        strokeLine(ctx, [at(Math.max(0, t - 0.05)), at(t)], css(i % 2 ? EMBER : RED, clamp(1.3 - t)), r * 0.03);
      }
    }
  } else if (o.trait === 'studded' && !miss) {
    // the set stones pop loose and arc away
    const img = worn(o);
    if (!img || t > 1.1) return;
    const g = META.trait.gems[String(o.tier)] ?? [];
    const rand = rng(o.seed ^ 0x6e3);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(r, r);
    for (let i = 0; i * 3 < g.length; i++) {
      const gx = g[i * 3]!;
      const gy = g[i * 3 + 1]!;
      const size = g[i * 3 + 2]! * 1.3;
      const vx = gx * 1.9 + (rand() - 0.5) * 0.8;
      const vy = -1.7 - rand() * 1.5;
      ctx.save();
      ctx.globalAlpha *= clamp((1.1 - t) / 0.3);
      ctx.translate(gx + vx * t, gy + vy * t + 3.4 * t * t + FLOOR * 0.05);
      ctx.rotate((rand() - 0.5) * 9 * t);
      ctx.beginPath();
      ctx.arc(0, 0, size, 0, TAU);
      ctx.save();
      ctx.clip();
      ctx.translate(-gx, -gy);
      paintOverlay(ctx, img);
      ctx.restore();
      glint(ctx, 0, -size * 0.3, size * 1.6, '#FFFFFF', 0.5 + 0.5 * Math.sin(t * 14 + i));
      ctx.restore();
    }
    ctx.restore();
  }
}
