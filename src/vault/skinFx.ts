/**
 * Light and motion shared by the vault skins: prebaked soft dots, the swing trail, and the
 * pieces their impact bursts are built from. Everything is a function of time, so nothing
 * keeps particle state and a frame costs a handful of blits.
 */
import { clamp, hash, lerp, sparkle, TAU, withAlpha, type Ctx } from '../render/fxMath';

// ---------------------------------------------------------------- soft light
const dots = new Map<string, HTMLCanvasElement | null>();

function dotSprite(color: string): HTMLCanvasElement | null {
  let c = dots.get(color);
  if (c === undefined) {
    c = null;
    if (typeof document !== 'undefined') {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 64;
      const g = canvas.getContext('2d');
      if (g) {
        const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        grad.addColorStop(0, withAlpha(color, 1));
        grad.addColorStop(0.22, withAlpha(color, 0.8));
        grad.addColorStop(0.55, withAlpha(color, 0.24));
        grad.addColorStop(1, withAlpha(color, 0));
        g.fillStyle = grad;
        g.fillRect(0, 0, 64, 64);
        c = canvas;
      }
    }
    dots.set(color, c);
  }
  return c;
}

/** A soft round light. `color` is '#rrggbb'. */
export function soft(ctx: Ctx, x: number, y: number, r: number, color: string, alpha = 1): void {
  if (!(alpha > 0.004) || !(r > 0)) return;
  const img = dotSprite(color);
  if (!img) return;
  const base = ctx.globalAlpha;
  const quality = ctx.imageSmoothingQuality;
  ctx.globalAlpha = base * Math.min(1, alpha);
  ctx.imageSmoothingQuality = 'low'; // soft light needs no costly resampling
  ctx.drawImage(img, x - r, y - r, r * 2, r * 2);
  ctx.imageSmoothingQuality = quality;
  ctx.globalAlpha = base;
}

/** Run `fn` with additive blending. */
export function additive(ctx: Ctx, fn: () => void): void {
  const op = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = 'lighter';
  fn();
  ctx.globalCompositeOperation = op;
}

/** A bright speck: a coloured halo with a white heart. */
export function mote(ctx: Ctx, x: number, y: number, r: number, color: string, alpha: number): void {
  soft(ctx, x, y, r * 3, color, alpha * 0.75);
  soft(ctx, x, y, r, '#ffffff', alpha);
}

export function twinkle(ctx: Ctx, x: number, y: number, r: number, color: string, alpha: number, rot = 0): void {
  if (!(alpha > 0.01) || !(r > 0.3)) return;
  soft(ctx, x, y, r * 1.4, color, alpha * 0.6);
  const base = ctx.globalAlpha;
  ctx.globalAlpha = base * Math.min(1, alpha);
  sparkle(ctx, x, y, r, '#ffffff', rot);
  ctx.globalAlpha = base;
}

/** A jagged bolt from a to b that changes shape with `seed`. */
export function bolt(
  ctx: Ctx, ax: number, ay: number, bx: number, by: number, seed: number, width: number, glowColor: string, alpha: number,
): void {
  if (!(alpha > 0.01)) return;
  const n = 6;
  const nx = -(by - ay);
  const ny = bx - ax;
  const len = Math.hypot(nx, ny) || 1;
  const reach = len * 0.18;
  const trace = (): void => {
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    for (let i = 1; i < n; i++) {
      const j = (hash(seed + i * 7.3) - 0.5) * 2 * reach;
      ctx.lineTo(ax + ((bx - ax) * i) / n + (nx / len) * j, ay + ((by - ay) * i) / n + (ny / len) * j);
    }
    ctx.lineTo(bx, by);
  };
  const base = ctx.globalAlpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [color, w, a] of [[glowColor, width * 3.6, 0.3], [glowColor, width * 1.8, 0.8], ['#ffffff', width * 0.8, 1]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.globalAlpha = base * alpha * a;
    trace();
    ctx.stroke();
  }
  ctx.globalAlpha = base;
}

// ---------------------------------------------------------------- swing trail
export type SparkKind = 'drop' | 'spore' | 'brass' | 'snow' | 'shard' | 'petal' | 'bolt' | 'flame' | 'bubble' | 'star' | 'hex' | 'brick';

export interface TrailStyle {
  /** Ribbon colours from the outer edge to the white-hot core. */
  bands: readonly string[];
  kind: SparkKind;
  /** Flecks left in the wake. */
  flecks: number;
  /** How far the ribbon reaches in and out, in hammer lengths from the grip. */
  inner: number;
  outer: number;
  life: number;
}

interface Sample {
  t: number;
  x: number;
  y: number;
  angle: number;
  len: number;
}

const histories = new WeakMap<Ctx, Sample[]>();

/** One speck of a given kind, `k` being the life left (1 fresh, 0 gone). */
export function fleck(ctx: Ctx, kind: SparkKind, x: number, y: number, r: number, color: string, k: number, seed: number): void {
  if (!(k > 0.02) || !(r > 0.3)) return;
  const base = ctx.globalAlpha;
  ctx.globalAlpha = base * Math.min(1, k * 1.4);
  if (kind === 'star') {
    soft(ctx, x, y, r * 2.4, color, 0.7);
    sparkle(ctx, x, y, r * 1.7, '#ffffff', seed + k * 2);
  } else if (kind === 'snow') {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(0.8, r * 0.28);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = seed + k + (i * TAU) / 6;
      ctx.moveTo(x - Math.cos(a) * r, y - Math.sin(a) * r);
      ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    ctx.stroke();
    soft(ctx, x, y, r * 2, color, 0.5);
  } else if (kind === 'bubble') {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(0.8, r * 0.3);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.stroke();
    soft(ctx, x - r * 0.3, y - r * 0.3, r * 0.7, '#ffffff', 1);
  } else if (kind === 'shard' || kind === 'petal' || kind === 'brass') {
    const a = seed * 5 + k * 4;
    ctx.fillStyle = color;
    ctx.beginPath();
    if (kind === 'petal') {
      const ax = Math.cos(a) * r * 1.6;
      const ay = Math.sin(a) * r * 1.6;
      ctx.moveTo(x - ax, y - ay);
      ctx.quadraticCurveTo(x - ay * 0.85, y + ax * 0.85, x + ax, y + ay);
      ctx.quadraticCurveTo(x + ay * 0.3, y - ax * 0.3, x - ax, y - ay);
    } else if (kind === 'brass') {
      for (let i = 0; i < 16; i++) {
        const b = a + (i * TAU) / 16;
        const rr = r * (i % 4 < 2 ? 1.25 : 0.85);
        ctx.lineTo(x + Math.cos(b) * rr, y + Math.sin(b) * rr);
      }
    } else {
      ctx.moveTo(x + Math.cos(a) * r * 1.7, y + Math.sin(a) * r * 1.7);
      ctx.lineTo(x + Math.cos(a + 1.9) * r * 0.7, y + Math.sin(a + 1.9) * r * 0.7);
      ctx.lineTo(x + Math.cos(a + 3.14) * r * 1.2, y + Math.sin(a + 3.14) * r * 1.2);
      ctx.lineTo(x + Math.cos(a - 1.9) * r * 0.7, y + Math.sin(a - 1.9) * r * 0.7);
    }
    ctx.closePath();
    ctx.fill();
    soft(ctx, x, y, r * 2, color, 0.45);
    if (kind === 'petal') soft(ctx, x, y, r * 0.8, '#fff4c0', 0.8);
  } else if (kind === 'flame') {
    soft(ctx, x, y, r * 2.6 * k + r, color, 0.85);
    soft(ctx, x, y, r * (0.6 + k), '#fff3a0', 0.95);
  } else if (kind === 'hex') {
    // a cell of comb: a wax outline round a bead of honey
    const a = seed + k;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) ctx.lineTo(x + Math.cos(a + (i * TAU) / 6) * r * 1.3, y + Math.sin(a + (i * TAU) / 6) * r * 1.3);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = '#fff8d8';
    ctx.lineWidth = Math.max(0.8, r * 0.34);
    ctx.lineJoin = 'round';
    ctx.stroke();
  } else if (kind === 'brick') {
    // glazed brick, still white hot when it leaves the kiln
    const a = seed * 5 + k * 5;
    const c = Math.cos(a) * r;
    const n = Math.sin(a) * r;
    soft(ctx, x, y, r * 3.4, '#ff6a10', 0.9 * k);
    ctx.beginPath();
    ctx.moveTo(x - c * 1.5 + n * 0.8, y - n * 1.5 - c * 0.8);
    ctx.lineTo(x + c * 1.5 + n * 0.8, y + n * 1.5 - c * 0.8);
    ctx.lineTo(x + c * 1.5 - n * 0.8, y + n * 1.5 + c * 0.8);
    ctx.lineTo(x - c * 1.5 - n * 0.8, y - n * 1.5 + c * 0.8);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = '#7fa6ae';
    ctx.lineWidth = Math.max(0.6, r * 0.2);
    ctx.lineJoin = 'round';
    ctx.stroke();
    soft(ctx, x, y, r * 1.5, '#ffd060', clamp(k * 1.6 - 0.5, 0, 1));
  } else if (kind === 'bolt') {
    bolt(ctx, x - r * 1.6, y - r, x + r * 1.6, y + r, seed * 13 + Math.floor(k * 8), Math.max(0.7, r * 0.3), color, 1);
  } else {
    // drops and spores
    soft(ctx, x, y, r * 2.4, color, 0.8);
    soft(ctx, x, y, r, '#ffffff', 0.95);
  }
  ctx.globalAlpha = base;
}

/**
 * Remember where the hammer is and ribbon out where its head has just been. Call once a
 * frame for the solid hammer, before drawing it.
 */
export function drawTrail(ctx: Ctx, style: TrailStyle, x: number, y: number, angle: number, len: number, time: number): void {
  let h = histories.get(ctx);
  if (!h) histories.set(ctx, (h = []));
  const last = h[h.length - 1];
  if (last && (time < last.t || time - last.t > 0.12 || Math.hypot(x - last.x, y - last.y) > len * 1.6)) h.length = 0;
  if (!h.length || time - h[h.length - 1]!.t > 0.001) h.push({ t: time, x, y, angle, len });
  while (h.length && time - h[0]!.t > style.life) h.shift();
  if (h.length < 2) return;

  // resample the path finely, keeping only the stretches where the head was really moving
  const pts: Array<{ ox: number; oy: number; ix: number; iy: number; fresh: number }> = [];
  let fast = 0;
  for (let i = 1; i < h.length; i++) {
    const a = h[i - 1]!;
    const b = h[i]!;
    // only a turning hammer trails: one that is merely carried back to rest would draw a stick
    const turn = Math.abs(b.angle - a.angle) / Math.max(0.008, b.t - a.t);
    const power = clamp((turn - 2.6) / 4.5, 0, 1);
    fast = Math.max(fast, power);
    const steps = 4;
    for (let s = i === 1 ? 0 : 1; s <= steps; s++) {
      const u = s / steps;
      const g = lerp(a.angle, b.angle, u);
      const L = lerp(a.len, b.len, u);
      const gx = lerp(a.x, b.x, u);
      const gy = lerp(a.y, b.y, u);
      const fresh = clamp(1 - (time - lerp(a.t, b.t, u)) / style.life, 0, 1) * power;
      const out = L * (style.inner + (style.outer - style.inner) * (0.45 + 0.55 * fresh));
      pts.push({
        ox: gx + Math.sin(g) * out, oy: gy - Math.cos(g) * out,
        ix: gx + Math.sin(g) * L * style.inner, iy: gy - Math.cos(g) * L * style.inner,
        fresh,
      });
    }
  }
  if (fast <= 0) return;
  const head = pts[pts.length - 1]!;
  const tail = pts[0]!;
  const base = ctx.globalAlpha;
  const n = style.bands.length;
  // full width where the head has just been, drawn out to a point along the outside of the arc
  const edge = (p: (typeof pts)[number], at: number, half: number): void => {
    const w = Math.sqrt(p.fresh);
    const k = lerp(0.86, at, w) + half * w;
    ctx.lineTo(p.ix + (p.ox - p.ix) * k, p.iy + (p.oy - p.iy) * k);
  };
  const ribbon = (at: number, half: number): void => {
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) edge(pts[i]!, at, half);
    for (let i = pts.length - 1; i >= 0; i--) edge(pts[i]!, at, -half);
    ctx.closePath();
  };
  for (let b = 0; b < n; b++) {
    // each band is a slimmer ribbon nested inside the last
    const from = b / (n + 0.6);
    const to = 1 - b / (n * 2 + 1);
    const color = style.bands[b]!;
    const grad = ctx.createLinearGradient(tail.ox, tail.oy, head.ox, head.oy);
    grad.addColorStop(0, withAlpha(color, 0));
    grad.addColorStop(0.45, withAlpha(color, 0.36));
    grad.addColorStop(1, withAlpha(color, 0.66));
    ctx.fillStyle = grad;
    // two passes, wide then narrow, so the colours melt into one another instead of striping
    for (const spread of [1.3, 0.72]) {
      ribbon((from + to) / 2, ((to - from) / 2) * spread);
      ctx.fill();
    }
  }
  // thin bright threads of speed along the arc
  const thread = ctx.createLinearGradient(tail.ox, tail.oy, head.ox, head.oy);
  thread.addColorStop(0, 'rgba(255,255,255,0)');
  thread.addColorStop(1, 'rgba(255,255,255,0.9)');
  ctx.fillStyle = thread;
  for (const [at, half] of [[1.0, 0.022], [0.72, 0.014], [0.42, 0.009]] as const) {
    ribbon(at, half);
    ctx.fill();
  }
  const L = h[h.length - 1]!.len;
  for (let i = 0; i < style.flecks; i++) {
    const p = pts[Math.floor(hash(i * 3.7) * (pts.length - 1))]!;
    if (p.fresh <= 0.05) continue;
    const across = hash(i * 9.1) * 1.25 - 0.1;
    const drift = (1 - p.fresh) * L * 0.16;
    fleck(
      ctx, style.kind,
      p.ix + (p.ox - p.ix) * across + (hash(i + 0.5) - 0.5) * drift * 2,
      p.iy + (p.oy - p.iy) * across + (style.kind === 'bubble' || style.kind === 'flame' ? -drift : drift),
      L * (0.012 + hash(i * 1.3) * 0.022), style.bands[i % (n > 1 ? n - 1 : 1)]!, p.fresh * 1.2, i,
    );
  }
  ctx.globalAlpha = base;
}

// ---------------------------------------------------------------- impact pieces
/** A shockwave ring, squashed like it lies on the bench. */
export function ring(ctx: Ctx, x: number, y: number, radius: number, width: number, color: string, alpha: number, flat = 0.55): void {
  if (!(alpha > 0.01) || !(radius > 0)) return;
  const base = ctx.globalAlpha;
  ctx.globalAlpha = base * Math.min(1, alpha);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(0.5, width);
  ctx.beginPath();
  ctx.ellipse(x, y, radius, radius * flat, 0, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(0.5, width * 0.35);
  ctx.stroke();
  ctx.globalAlpha = base;
}

/** Spikes of light bursting from a point. */
export function rays(ctx: Ctx, x: number, y: number, r0: number, r1: number, n: number, color: string, alpha: number, spin: number): void {
  if (!(alpha > 0.01)) return;
  const base = ctx.globalAlpha;
  ctx.globalAlpha = base * Math.min(1, alpha);
  // light dies away along each spike, so a burst never reads as a cut-out wheel
  const grad = ctx.createRadialGradient(x, y, r0, x, y, Math.max(r0 + 1, r1));
  grad.addColorStop(0, withAlpha(color, 0));
  grad.addColorStop(0.28, withAlpha(color, 0.9));
  grad.addColorStop(0.6, withAlpha(color, 0.45));
  grad.addColorStop(1, withAlpha(color, 0));
  ctx.fillStyle = grad;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = spin + (i * TAU) / n;
    const far = r1 * (i % 2 ? 0.68 : 1);
    const w = 0.065;
    ctx.moveTo(x + Math.cos(a - w) * r0, y + Math.sin(a - w) * r0);
    ctx.lineTo(x + Math.cos(a) * far, y + Math.sin(a) * far);
    ctx.lineTo(x + Math.cos(a + w) * r0, y + Math.sin(a + w) * r0);
  }
  ctx.fill();
  ctx.globalAlpha = base;
}

/**
 * Throw `n` pieces out of (x, y) on arcs under gravity, mostly upward. Calls `piece` with
 * each one's place, the life left and its index.
 */
export function scatter(
  x: number, y: number, age: number, life: number, n: number, speed: number, gravity: number, seed: number,
  piece: (x: number, y: number, k: number, i: number) => void,
): void {
  if (age >= life) return;
  for (let i = 0; i < n; i++) {
    const own = life * (0.65 + 0.35 * hash(seed + i * 2.7));
    if (age >= own) continue;
    const a = -Math.PI / 2 + ((i + hash(seed + i)) / n - 0.5) * Math.PI * 1.7;
    const v = speed * (0.45 + 0.75 * hash(seed + i * 5.3));
    const drag = (1 - Math.exp(-age * 3.2)) / 3.2;
    piece(x + Math.cos(a) * v * drag, y + Math.sin(a) * v * drag + 0.5 * gravity * age * age, 1 - age / own, i);
  }
}

/** A ring of comb: a hexagon that grows on the bench, a paler one inside it. */
export function hexRing(ctx: Ctx, x: number, y: number, radius: number, width: number, color: string, alpha: number, spin: number): void {
  if (!(alpha > 0.01) || !(radius > 0)) return;
  const base = ctx.globalAlpha;
  ctx.globalAlpha = base * Math.min(1, alpha);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = spin + (i * TAU) / 6;
    ctx.lineTo(x + Math.cos(a) * radius, y + Math.sin(a) * radius * 0.6);
  }
  ctx.closePath();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(0.5, width);
  ctx.stroke();
  ctx.strokeStyle = '#fffbe0';
  ctx.lineWidth = Math.max(0.5, width * 0.35);
  ctx.stroke();
  ctx.globalAlpha = base;
}

/** Like scatter, for things that bounce: each piece leaves (x, y), lands on the bench at `floor` and hops on. */
export function bounce(
  x: number, y: number, age: number, life: number, n: number, speed: number, gravity: number, floor: number, seed: number,
  piece: (x: number, y: number, k: number, i: number) => void,
): void {
  if (age >= life) return;
  for (let i = 0; i < n; i++) {
    const own = life * (0.75 + 0.25 * hash(seed + i * 2.7));
    if (age >= own) continue;
    const vx = ((i + hash(seed + i)) / n - 0.5) * 2 * speed * (0.55 + 0.45 * hash(seed + i * 5.3));
    let vy = speed * (0.75 + 0.55 * hash(seed + i * 3.9));
    let from = y;
    let t = age;
    for (let hop = 0; hop < 4; hop++) {
      const land = (vy + Math.sqrt(vy * vy + 2 * gravity * Math.max(0, floor - from))) / gravity;
      if (t < land || hop === 3) break;
      t -= land;
      from = floor;
      vy *= 0.56;
    }
    piece(x + vx * age, Math.min(floor, from - vy * t + 0.5 * gravity * t * t), 1 - age / own, i);
  }
}
