/**
 * The four special rocks, each readable at a glance. Studded: cut gems set in the stone. Volatile:
 * scorched, split by pulsing red fissures and spitting sparks. Armored: riveted plate that flies off
 * at the first blow. Twin: two colours, two clusters and two lights circling each other.
 * Overlays are renders of an average body (art/geodes.py), fitted to each place's silhouette.
 */
import type { GeodeDrawOptions } from '../shared/types';
import {
  TAU, type Ctx, type Pt, type RGB, clamp, css, dprOf, easeOutCubic, fillPoly, glint, lerp, orb, reducedMotion, rng,
  strokeLine, tracePoly, bucket,
} from './geodeUtil';
import { type Geometry, FLOOR, pairs, tracePath, wedge } from './geodeShell';
import { BOX_TOP, BOX_W, BOX_X, tintSprite } from './geodeSprites';
import { META } from './geodeMeta';
import { sprite } from './sprites';

const RED: RGB = [255, 42, 20];
const EMBER: RGB = [255, 140, 30];
const CYAN: RGB = [20, 210, 255];
const MAGENTA: RGB = [255, 40, 160];
const STEEL: RGB = [170, 200, 255];
const GEM_GLINT = ['#FFD0D8', '#CFE4FF', '#D2FFE6', '#EFD8FF', '#FFEBC0', '#FFFFFF'];

/** Seconds the armour takes to fly apart. */
const BREAK_TIME = 0.9;

/** A volatile rock's heartbeat, 0..1: two quick thuds, then a gap. */
export function heartbeat(time: number): number {
  if (reducedMotion()) return 0.4;
  const t = (time * 1.25) % 1;
  return Math.exp(-((t - 0.12) ** 2) / 0.004) + 0.7 * Math.exp(-((t - 0.38) ** 2) / 0.006);
}

// ---------- Fitting an overlay to a place ----------
interface Fit {
  sx: number;
  sy: number;
  dx: number;
  dy: number;
}

const fits = new Map<number, Fit>();

/** Maps the average body's silhouette box onto this place's. */
function fitOf(tier: number): Fit {
  let f = fits.get(tier);
  if (f) return f;
  const out = pairs(META.outline[String(tier)] ?? []);
  const [gx0, gy0, gx1, gy1] = META.trait.box as [number, number, number, number];
  if (!out.length) return { sx: 1, sy: 1, dx: 0, dy: 0 };
  const xs = out.map((p) => p[0]);
  const ys = out.map((p) => p[1]);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const sx = (x1 - x0) / (gx1 - gx0);
  const sy = (y1 - y0) / (gy1 - gy0);
  f = { sx, sy, dx: (x0 + x1) / 2 - ((gx0 + gx1) / 2) * sx, dy: (y0 + y1) / 2 - ((gy0 + gy1) / 2) * sy };
  fits.set(tier, f);
  return f;
}

/** Run `fn` with the context in the overlay's own canvas units (the context is already in radii). */
function fitted(ctx: Ctx, tier: number, fn: () => void): void {
  const f = fitOf(tier);
  ctx.save();
  ctx.translate(f.dx, f.dy);
  ctx.scale(f.sx, f.sy);
  fn();
  ctx.restore();
}

const paintOverlay = (ctx: Ctx, img: CanvasImageSource): void => {
  ctx.drawImage(img, -BOX_X, -BOX_TOP, BOX_W, BOX_W);
};

/** Make sure the overlay of the waiting rock's trait is decoding. */
export function warmTrait(o: GeodeDrawOptions): void {
  if (o.trait === 'studded' || o.trait === 'twin') sprite(`geode/trait-${o.trait}`);
  else if (o.trait === 'armored') sprite('geode/trait-armor');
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

/** Trace one armour plate, grown a little so its brass edge comes with it. */
function platePath(ctx: Ctx, poly: readonly Pt[], cx: number, cy: number): void {
  ctx.beginPath();
  tracePoly(ctx, poly.map(([x, y]) => [cx + (x - cx) * 1.07, cy + (y - cy) * 1.07] as Pt));
}

function armorSkin(ctx: Ctx, o: GeodeDrawOptions): void {
  const img = sprite('geode/trait-armor');
  if (!img || o.hitsDone > 0) return;
  ctx.save();
  ctx.scale(o.r, o.r);
  fitted(ctx, o.tier, () => {
    paintOverlay(ctx, img);
    if (reducedMotion()) return;
    // light sliding over the steel
    const k = ((o.time + (o.seed % 31) / 10) % 2.6) / 0.8;
    if (k >= 1) return;
    ctx.beginPath();
    for (const flat of META.trait.armor) tracePoly(ctx, pairs(flat));
    ctx.clip();
    ctx.rotate(0.6);
    const x = lerp(-1.6, 1.6, k);
    const g = ctx.createLinearGradient(x - 0.28, 0, x + 0.28, 0);
    g.addColorStop(0, 'rgba(200,225,255,0)');
    g.addColorStop(0.5, 'rgba(235,245,255,0.75)');
    g.addColorStop(1, 'rgba(200,225,255,0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g;
    ctx.fillRect(x - 0.28, -1.8, 0.56, 3.6);
  });
  ctx.restore();
}

function studdedSkin(ctx: Ctx, o: GeodeDrawOptions): void {
  const img = sprite('geode/trait-studded');
  if (!img) return;
  const { r, time } = o;
  ctx.save();
  ctx.scale(r, r);
  fitted(ctx, o.tier, () => {
    paintOverlay(ctx, img);
    const g = META.trait.gems;
    const calm = reducedMotion();
    for (let i = 0; i * 3 < g.length; i++) {
      const x = g[i * 3]!;
      const y = g[i * 3 + 1]!;
      const size = g[i * 3 + 2]!;
      const a = calm ? (i < 3 ? 0.8 : 0) : clamp(Math.sin(time * 2.5 + i * 2.2) * 2 - 0.85);
      if (a <= 0) continue;
      ctx.globalCompositeOperation = 'lighter';
      orb(ctx, x, y, size * 1.5, [255, 250, 230], a * 0.55);
      ctx.globalCompositeOperation = 'source-over';
      glint(ctx, x - size * 0.2, y - size * 0.3, size * 1.7 * (0.5 + a * 0.5), GEM_GLINT[i % GEM_GLINT.length]!, a);
    }
  });
  ctx.restore();
}

function twinSkin(ctx: Ctx, o: GeodeDrawOptions): void {
  const { r, time } = o;
  const calm = reducedMotion();
  const tint = tintSprite(o.tier, o.rarity, o.golden, 'twin', bucket(r * dprOf(ctx)));
  const img = sprite('geode/trait-twin');
  ctx.save();
  ctx.scale(r, r);
  if (tint) paintOverlay(ctx, tint);
  if (img) {
    fitted(ctx, o.tier, () => {
      paintOverlay(ctx, img);
      const seam = pairs(META.trait.seam);
      const beat = calm ? 0.5 : 0.5 + 0.5 * Math.sin(time * 3.6);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.globalCompositeOperation = 'lighter';
      strokeLine(ctx, seam, `rgba(190,160,255,${(0.14 + beat * 0.2).toFixed(3)})`, 0.14);
      strokeLine(ctx, seam, `rgba(255,250,255,${(0.2 + beat * 0.3).toFixed(3)})`, 0.045);
      if (!calm) {
        // two sparks running the seam from opposite ends
        for (const [from, col] of [[0, CYAN], [1, MAGENTA]] as const) {
          const u = (time * 0.6) % 1;
          const k = (from ? 1 - u : u) * (seam.length - 1);
          const p = seam[Math.floor(k)]!;
          const q = seam[Math.min(seam.length - 1, Math.floor(k) + 1)]!;
          const x = lerp(p[0], q[0], k % 1);
          const y = lerp(p[1], q[1], k % 1);
          orb(ctx, x, y, 0.2, col, 0.95);
          glint(ctx, x, y, 0.11, '#FFFFFF', 0.95);
        }
      }
    });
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
  const img = sprite('geode/trait-armor');
  const age = o.hitAge;
  if (!img || age === null || age >= BREAK_TIME || o.hitsDone < 1) return;
  const { r } = o;
  const calm = reducedMotion();
  const rand = rng(o.seed ^ 0xa4a4);
  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.scale(r, r);
  fitted(ctx, o.tier, () => {
    META.trait.armor.forEach((flat, i) => {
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
      platePath(ctx, poly, cx, cy);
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
  });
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
    const img = sprite('geode/trait-studded');
    if (!img || t > 1.1) return;
    const g = META.trait.gems;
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
