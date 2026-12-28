import { flash, settle, shock, sinceBlow, wasFine } from './_beats';
import {
  additive, at, bolt, clamp, free, hash, head, headPart, pic, puffs, scatter, soft, TAU, TRAIL,
  type Ctx, type Paint, type SkinModule,
} from './_kit';
import meta from './stormcrown.meta';

/** The floating circlet: its upper edge, its radii, and the bolts that stand on it. */
const CY = -117;
const RX = 50;
const RY = 11;
/** How far the points at the sides lean outward. */
const FAN = 0.88;
const POINTS = 8;
const LOW = 0.7;
const TALL = 0.84;
/** Where a bolt ends, from its foot. */
const TIP = [1.5, -66] as const;
/** Stones on the belt: a sapphire, a diamond, a sapphire. */
const STONES = 24;

const STARS = [
  [0.1, 0.86], [0.06, 0.4], [0.2, 0.62], [0.26, 0.2], [0.38, 0.54], [0.5, 0.06], [0.62, 0.54],
  [0.74, 0.2], [0.8, 0.62], [0.94, 0.4], [0.9, 0.86], [0.7, 0.95], [0.5, 0.8], [0.3, 0.95],
] as const;

/** Where a star of the constellation stands: the crown of stars is taller and wider than the hammer. */
const starX = (i: number, wide: number): number => (STARS[i]![0] - 0.5) * 186 * wide;
const starY = (i: number): number => -114 + (STARS[i]![1] - 0.5) * 124;
/** The peaks, the first of each run upward, are the great stars. */
const great = (i: number): boolean => i % 2 === 1 && i < 10;
const SKY = 1.15;

/** The crown written in stars behind the hammer, one star after the other, with a thread of light between them. */
function constellation(c: Ctx, age: number, wide: number): void {
  const shown = clamp(age / 0.45, 0, 1) * STARS.length;
  const fade = clamp((SKY - age) / 0.45, 0, 1);
  const base = c.globalAlpha;
  c.globalAlpha = base * fade * 0.35;
  c.strokeStyle = '#7cc4ff';
  c.lineWidth = 0.6;
  c.lineJoin = 'round';
  c.beginPath();
  for (let i = 0; i <= Math.min(STARS.length, Math.floor(shown)); i++) c.lineTo(starX(i % STARS.length, wide), starY(i % STARS.length));
  c.stroke();
  c.globalAlpha = base;
  for (let i = 0; i < shown; i++) {
    // each lights up large and settles
    const born = clamp((shown - i) / 2.5, 0, 1);
    const r = (great(i) ? 3.1 : 1.8) * (1 + 0.9 * (1 - born)) * (1 + 0.12 * Math.sin(age * 22 + i * 2));
    const x = starX(i, wide);
    const y = starY(i);
    soft(c, x, y, r * 4.2, '#3c9cff', fade * born * 0.75);
    soft(c, x, y, r * 1.5, '#ffffff', fade * born);
    if (great(i)) glint(c, x, y, r * 2.5, fade * born);
  }
}

/** Two hair-fine rays through a great star. */
function glint(c: Ctx, x: number, y: number, r: number, alpha: number): void {
  const base = c.globalAlpha;
  c.globalAlpha = base * alpha * 0.8;
  c.fillStyle = '#d8f2ff';
  c.beginPath();
  c.ellipse(x, y, r, 0.38, 0, 0, TAU);
  c.ellipse(x, y, 0.38, r * 1.25, 0, 0, TAU);
  c.fill();
  c.globalAlpha = base;
}

/** How far a bolt has strayed from its straight way after `i` of `n` bends; both ends hold still. */
const stray = (seed: number, i: number, n: number): number =>
  (hash(seed + i * 7.3) - 0.5) * (i === 0 || i === n ? 0 : 1) + Math.sin(seed + i * 0.8) * 0.5 * Math.sin((i / n) * Math.PI);

/** One stroke of lightning as a filled sliver: `w` wide where it starts, nothing where it ends. */
function sliver(c: Ctx, ax: number, ay: number, bx: number, by: number, reach: number, seed: number, n: number, w: number, color: string): void {
  const len = Math.hypot(bx - ax, by - ay) || 1;
  const nx = -(by - ay) / len;
  const ny = (bx - ax) / len;
  c.fillStyle = color;
  c.beginPath();
  for (let s = 0; s <= n * 2 + 1; s++) {
    // down one side and up the other
    const i = s <= n ? s : n * 2 + 1 - s;
    const half = (s <= n ? 0.5 : -0.5) * w * (1 - (i / n) ** 2 * 0.94);
    const off = stray(seed, i, n) * reach + half;
    c.lineTo(ax + ((bx - ax) * i) / n + nx * off, ay + ((by - ay) * i) / n + ny * off);
  }
  c.fill();
}

const BENDS = 12;

/** A bolt from the sky with two side branches and a splash of light where it lands. */
function strike(c: Ctx, ax: number, ay: number, bx: number, by: number, seed: number, u: number, k: number): void {
  const base = c.globalAlpha;
  const len = Math.hypot(bx - ax, by - ay) || 1;
  const reach = len * 0.15;
  for (let pass = 0; pass < 3; pass++) {
    const color = pass === 2 ? '#ffffff' : '#3c9cff';
    const w = u * (pass === 0 ? 13 : pass === 1 ? 6 : 2.6);
    c.globalAlpha = base * k * (pass === 0 ? 0.22 : pass === 1 ? 0.7 : 1);
    sliver(c, ax, ay, bx, by, reach, seed, BENDS, w, color);
    for (let n = 0; n < 2; n++) {
      // a branch leaves at a bend of the bolt and dies in the air
      const i = 4 + n * 3;
      const off = stray(seed, i, BENDS) * reach;
      const x = ax + ((bx - ax) * i) / BENDS - ((by - ay) / len) * off;
      const y = ay + ((by - ay) * i) / BENDS + ((bx - ax) / len) * off;
      const side = n ? 1 : -1;
      sliver(c, x, y, x + side * u * (46 - n * 12), y + u * (64 - n * 18), u * 14, seed + 31 + n, 5, w * 0.5, color);
    }
  }
  c.globalAlpha = base;
  // the splash: a pool of light on the bench and sparks that jump from it
  soft(c, bx, by, u * 30, '#3c9cff', k * 0.75);
  soft(c, bx, by, u * 9, '#ffffff', k);
  for (let i = 0; i < 4; i++) {
    const a = -Math.PI * (0.16 + 0.68 * ((i + hash(seed + i)) / 4));
    const d = u * (12 + 30 * (1 - k));
    soft(c, bx + Math.cos(a) * d * 1.4, by + Math.sin(a) * d, u * 4.5 * k, '#bfe8ff', k);
  }
}

/** Clouds that wander round the foot of the dome, and rain that falls upward past it. */
function weather(p: Paint, run: number, wide: number, front: boolean): void {
  const c = p.ctx;
  for (let i = 0; i < 5; i++) {
    const a = run * 0.42 + (i * TAU) / 5 + 0.4;
    const depth = Math.sin(a);
    if (depth > 0 !== front) continue;
    const base = c.globalAlpha;
    c.globalAlpha = base * (0.78 + 0.22 * depth);
    free(p, 'puff', Math.cos(a) * 52 * wide, -53 + depth * 6 + Math.sin(run * 1.7 + i) * 1.4, 0, 0.72 + 0.12 * depth + 0.1 * (i % 2));
    c.globalAlpha = base;
  }
  if (p.still) return;
  for (let i = 0; i < 9; i++) {
    if (i % 2 === 0 !== front) continue;
    const u = (run * (0.3 + 0.16 * hash(i)) + hash(i * 7.1)) % 1;
    const x = ((hash(i * 3.7) - 0.5) * 128) * wide;
    const base = c.globalAlpha;
    c.globalAlpha = base * Math.sin(u * Math.PI);
    free(p, 'drop', x, -40 - u * 118, 0, 0.42 + 0.26 * hash(i * 2.3));
    c.globalAlpha = base;
  }
}

export default {
  def: { id: 'stormcrown', name: 'Crown of Storms', rarity: 'CELESTIAL', blurb: 'The weather kneels.' },
  meta,
  voice: 'star',
  motes: 'star',
  half: 78,
  constellation: STARS,
  trail: TRAIL(['#0b2a5c', '#1e6ce0', '#7fe6ff', '#f4fcff'], 'bolt', 34, 1.5, 0.34, 0.34),
  draw(p) {
    const c = p.ctx;
    const since = sinceBlow(p);
    const fine = wasFine(p);
    const run = p.still ? 0 : p.t;
    const wide = 0.82 + 0.18 * p.spread;
    // near the edge of the screen the crown draws in the points on that side
    const rx = RX * (0.86 + 0.14 * p.spread);
    const lean = (a: number): number => Math.cos(a) * FAN * (Math.cos(a) > 0 ? 0.35 + 0.65 * p.spread : 1);
    if (!p.ghost) {
      // a pocket of midnight, so glass and lightning keep their light on a warm bench
      soft(c, 0, -96, 104, '#081a4c', 0.72);
      additive(c, () => {
        soft(c, 0, -130, 78, '#2c8cff', 0.36 + 0.05 * Math.sin(run * 2.1));
      });
      // a Perfect writes its constellation in the sky behind the hammer
      if (since < SKY && fine) additive(c, () => constellation(c, since, 0.76 + 0.24 * p.spread));
      weather(p, run, wide, false);
    }
    at(p, 'haft');
    head(p, () => headPart(p, 3.2));
    if (!p.ghost && !p.still) {
      // sheet lightning inside the dome: a cloud lights up, now here, now there
      additive(c, () => {
        for (let i = 0; i < 2; i++) {
          const beat = run * 0.62 + i * 0.47;
          const u = beat % 1;
          if (u > 0.4) continue;
          const x = (hash(Math.floor(beat) * 3.1 + i) - 0.5) * 46;
          soft(c, x, -82, 17, '#8ad8ff', Math.sin((u / 0.4) * Math.PI) * 0.6);
        }
        if (since < 0.5) soft(c, 0, -82, 34, '#a8e8ff', (1 - since / 0.5) * 0.6);
      });
    }
    // the crown floats clear, turns slowly, and spins once round at a Perfect
    const bob = Math.sin(run * 1.6) * 2.2 - 1.5 - p.flash * 8;
    const spin = run * 0.32 + (fine ? settle(since, 1.2) * TAU : 0);
    const tip = Math.sin(run * 0.9) * 0.03 - p.down * 0.1;
    c.save();
    c.translate(0, CY + bob);
    c.rotate(tip);
    const place = (i: number): number => spin + (i * TAU) / POINTS;
    // the near one is the peak, those at the sides reach out, the far ones stand back
    const size = (i: number, depth: number): number => TALL * (1 + 0.16 * depth - 0.2 * depth * depth) * (i % 2 ? LOW : 1);
    const points = (front: boolean): void => {
      // far to near, so that nearer bolts lie over farther ones
      for (let step = 0; step < 4; step++) {
        for (let i = 0; i < POINTS; i++) {
          const depth = Math.sin(place(i));
          if (depth > 0 !== front || Math.min(3, Math.floor(Math.abs(depth) * 4)) !== (front ? step : 3 - step)) continue;
          free(p, 'spike', Math.cos(place(i)) * rx, depth * RY, lean(place(i)), size(i, depth));
        }
      }
    };
    free(p, 'bandb', 0, 0, 0, rx / RX, 1);
    points(false);
    points(true);
    free(p, 'bandf', 0, 0, 0, rx / RX, 1);
    for (let i = 0; i < STONES; i++) {
      const a = spin + (i * TAU) / STONES + TAU / 4;
      const depth = Math.sin(a);
      // each turns away with the belt and is gone before the edge
      if (depth > 0.3) free(p, i % 2 ? 'diamond' : 'jewel', Math.cos(a) * (rx + 3.4), depth * (RY + 0.6) + 6.4, 0, 0.35 + 0.65 * depth, 1);
    }
    if (!p.ghost && !p.still) {
      // lightning walks round from point to point
      additive(c, () => {
        const beat = run * (since < 1.2 && fine ? 9 : 2.2);
        const i = Math.floor(beat) % POINTS;
        const k = Math.sin((beat % 1) * Math.PI);
        const tipOf = (n: number): [number, number] => {
          const at = place(n);
          const s = size(n % POINTS, Math.sin(at));
          const tilt = lean(at);
          const [x, y] = [TIP[0] * s, TIP[1] * s];
          return [Math.cos(at) * rx + x * Math.cos(tilt) - y * Math.sin(tilt), Math.sin(at) * RY + x * Math.sin(tilt) + y * Math.cos(tilt)];
        };
        const [ax, ay] = tipOf(i);
        const [bx, by] = tipOf(i + 1);
        bolt(c, ax, ay, bx, by, Math.floor(run * 12), 0.9, '#4cc4ff', k * 0.9);
        soft(c, ax, ay, 8, '#8ae0ff', k * 0.8);
        soft(c, bx, by, 8, '#8ae0ff', k * 0.8);
      });
    }
    c.restore();
    if (p.ghost) return;
    weather(p, run, wide, true);
  },
  impact(c, seed, age, u) {
    flash(c, age, u, '#7fd8ff');
    shock(c, age, u, 0.6, 30, 260, 7, '#4cb8ff', 0.4);
    shock(c, age - 0.12, u, 0.6, 20, 210, 5, '#dff6ff', 0.4);
    puffs(c, age, 0.75, u, 5, '#3c62b4', 130, seed + 81);
    if (age < 0.42) {
      // three bolts answer from the sky, one after the other: beside the rock and behind it, not through it
      additive(c, () => {
        for (let i = 0; i < 3; i++) {
          const t = age - i * 0.07;
          if (t < 0 || t > 0.27) continue;
          const x = u * ((i - 1) * 124 + 24 * (hash(seed + i) - 0.5));
          // it jumps to another path twice while it stands
          strike(c, x * 1.4 + u * 26 * (hash(seed + i * 3) - 0.5), -u * 300, x, u * (i === 1 ? -34 : 24), seed * 7 + i * 13 + Math.floor(t * 11) * 5, u, 1 - (t / 0.27) ** 2);
        }
      });
    }
    // the rain it knocks loose falls upward
    const img = pic('stormcrown', 'drop');
    const b = meta.parts.drop;
    if (img) {
      scatter(0, 0, age, 1.15, 13, u * 300, -u * 210, seed + 82, (x, y, k, i) => {
        const s = u * (0.8 + 0.7 * hash(seed + i)) * (0.4 + 0.6 * k);
        const base = c.globalAlpha;
        c.globalAlpha = base * Math.min(1, k * 2.4);
        c.drawImage(img, x + b[0] * s, y + b[1] * s, b[2] * s, b[3] * s);
        c.globalAlpha = base;
      });
    }
  },
} satisfies SkinModule;
