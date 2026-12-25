/**
 * What each Titan's own place and body look like, baked as pictures before a fight starts: the floor it
 * stands on, its weather, the cracks in it, the pieces that break off and the crystals it bursts into.
 */
import { INK } from '../shared/theme';
import type { TitanDef } from './types';
import type { TitanLook } from './uiFight';

type Ctx = CanvasRenderingContext2D;
type Point = readonly [x: number, y: number];
const TAU = Math.PI * 2;

export interface TitanPlace {
  weather: 'leaf' | 'dot' | 'streak' | 'glint';
  /** The colour of what is in the air. */
  air: string;
  /** Its way over the screen, in screen heights a second. */
  vx: number;
  vy: number;
  sway: number;
  size: number;
  spin: number;
  /** Shines (added to the picture) or is simply there. */
  shines: boolean;
  /** Top, side and seams of the floor. */
  floor: readonly [string, string, string];
  eyes: readonly Point[];
  /** Where pieces break off, the first three as phase 2 starts, the rest as phase 3 does. Clear of every gem. */
  loose: readonly Point[];
}

const PLACES: Record<number, TitanPlace> = {
  1: { weather: 'leaf', air: '#8fd05a', vx: 0.03, vy: 0.1, sway: 0.05, size: 19, spin: 1.5, shines: false, floor: ['#86a56a', '#33503c', '#5df4ff'], eyes: [[0.35, 0.465], [0.61, 0.457]], loose: [[0.14, 0.36], [0.88, 0.68], [0.34, 0.13], [0.86, 0.4], [0.13, 0.66], [0.72, 0.8]] },
  2: { weather: 'dot', air: '#ffcf33', vx: 0.01, vy: -0.13, sway: 0.02, size: 13, spin: 0, shines: true, floor: ['#6079a6', '#22304c', '#ffcf33'], eyes: [[0.447, 0.25], [0.553, 0.25]], loose: [[0.14, 0.32], [0.87, 0.78], [0.5, 0.09], [0.86, 0.32], [0.13, 0.78], [0.5, 0.76]] },
  3: { weather: 'streak', air: '#ffe2ae', vx: 0.55, vy: 0.03, sway: 0.01, size: 84, spin: 0, shines: false, floor: ['#edb878', '#8f4c26', '#fff0c0'], eyes: [[0.407, 0.3], [0.593, 0.3]], loose: [[0.33, 0.18], [0.87, 0.74], [0.25, 0.87], [0.67, 0.18], [0.13, 0.75], [0.76, 0.87]] },
  4: { weather: 'dot', air: '#ffa2ff', vx: 0, vy: -0.05, sway: 0.05, size: 19, spin: 0, shines: true, floor: ['#45909a', '#17323f', '#ffa2ff'], eyes: [[0.37, 0.535], [0.63, 0.535]], loose: [[0.17, 0.15], [0.9, 0.7], [0.22, 0.33], [0.83, 0.15], [0.1, 0.7], [0.8, 0.32]] },
  5: { weather: 'dot', air: '#ffffff', vx: -0.05, vy: 0.15, sway: 0.03, size: 13, spin: 0, shines: false, floor: ['#d3f0ff', '#3f7fc4', '#ffffff'], eyes: [[0.407, 0.493], [0.587, 0.493]], loose: [[0.1, 0.3], [0.88, 0.62], [0.5, 0.18], [0.9, 0.3], [0.12, 0.62], [0.3, 0.22]] },
  6: { weather: 'dot', air: '#ff9a2e', vx: 0.03, vy: -0.26, sway: 0.03, size: 14, spin: 0, shines: true, floor: ['#54382f', '#1b0f10', '#ff7a1f'], eyes: [[0.36, 0.303], [0.633, 0.293]], loose: [[0.84, 0.17], [0.17, 0.52], [0.32, 0.9], [0.56, 0.1], [0.87, 0.42], [0.64, 0.88]] },
  7: { weather: 'glint', air: '#ffe99a', vx: 0, vy: 0.07, sway: 0.03, size: 17, spin: 1.8, shines: true, floor: ['#f3e3b4', '#8f6018', '#2aa58c'], eyes: [[0.413, 0.357], [0.587, 0.357]], loose: [[0.33, 0.11], [0.85, 0.84], [0.34, 0.63], [0.67, 0.11], [0.12, 0.82], [0.67, 0.63]] },
  8: { weather: 'streak', air: '#9ff4ff', vx: -0.6, vy: 0.42, sway: 0, size: 96, spin: 0, shines: true, floor: ['#66758a', '#1d2430', '#54e6f2'], eyes: [[0.483, 0.653]], loose: [[0.17, 0.52], [0.84, 0.28], [0.36, 0.13], [0.22, 0.7], [0.15, 0.2], [0.55, 0.09]] },
};
export const placeOf = (tier: number): TitanPlace => PLACES[tier] ?? PLACES[2]!;

/** Its own dice, so the same Titan always cracks the same way. */
function dice(seed: number): () => number {
  let a = seed * 7919 + 13;
  return () => {
    a = (a * 16807) % 2147483647;
    return a / 2147483647;
  };
}

function sheet(w: number, h = w): [HTMLCanvasElement, Ctx | null] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

// ------------------------------------------------------------ the air
export function bakeWeather(place: TitanPlace): HTMLCanvasElement {
  const { weather, air } = place;
  const [c, g] = sheet(weather === 'streak' ? 128 : 48, weather === 'streak' ? 12 : 48);
  if (!g) return c;
  if (weather === 'streak') {
    const fade = g.createLinearGradient(0, 0, 128, 0);
    fade.addColorStop(0, `${air}00`);
    fade.addColorStop(0.75, `${air}aa`);
    fade.addColorStop(0.95, '#ffffff');
    fade.addColorStop(1, '#ffffff00');
    g.fillStyle = fade;
    g.beginPath();
    g.moveTo(0, 6);
    g.quadraticCurveTo(100, 1, 126, 6);
    g.quadraticCurveTo(100, 11, 0, 6);
    g.fill();
    return c;
  }
  g.translate(24, 24);
  if (weather === 'leaf') {
    g.beginPath();
    g.moveTo(-19, 0);
    g.quadraticCurveTo(-4, -15, 19, -2);
    g.quadraticCurveTo(-2, 14, -19, 0);
    g.fillStyle = air;
    g.fill();
    g.strokeStyle = '#2f5a22';
    g.lineWidth = 2.5;
    g.stroke();
    g.beginPath();
    g.moveTo(-15, 0);
    g.lineTo(13, -1);
    g.stroke();
    return c;
  }
  if (weather === 'glint') {
    g.fillStyle = air;
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      const r = i % 2 ? 4 : 21;
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.fill();
    return c;
  }
  const dot = g.createRadialGradient(0, 0, 0, 0, 0, 23);
  dot.addColorStop(0, '#ffffff');
  dot.addColorStop(0.28, `${air}ee`);
  dot.addColorStop(0.6, `${air}44`);
  dot.addColorStop(1, `${air}00`);
  g.fillStyle = dot;
  g.fillRect(-24, -24, 48, 48);
  return c;
}

// ------------------------------------------------------------ the floor
function spike(g: Ctx, x: number, y: number, tall: number, lean: number, color: string): void {
  const half = tall * 0.17;
  const tipX = x + lean * tall;
  const path = (points: readonly Point[], fill: string): void => {
    g.beginPath();
    for (const [px, py] of points) g.lineTo(px, py);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  };
  const neck = y - tall * 0.74;
  const l: Point = [x - half + lean * tall * 0.74, neck];
  const r: Point = [x + half + lean * tall * 0.74, neck];
  const m: Point = [x + half * 0.2 + lean * tall * 0.7, neck + tall * 0.05];
  const tip: Point = [tipX, y - tall];
  const outline: Point[] = [[x - half, y], l, tip, r, [x + half, y]];
  path(outline, color);
  path([[x - half, y], l, m, [x + half * 0.2, y]], 'rgba(255, 255, 255, 0.3)');
  path([l, tip, m], 'rgba(255, 255, 255, 0.55)');
  path([m, r, [x + half, y], [x + half * 0.2, y]], 'rgba(20, 6, 40, 0.34)');
  g.beginPath();
  for (const [px, py] of outline) g.lineTo(px, py);
  g.strokeStyle = INK;
  g.lineWidth = 3;
  g.stroke();
}

/** A slab of the place under the Titan's feet, with its crystals on both sides. */
export function drawFloor(g: Ctx, cx: number, cy: number, side: number, w: number, h: number, look: TitanLook, tier: number): void {
  const [top, wall, seam] = placeOf(tier).floor;
  const rnd = dice(tier + 40);
  const rx = side * 0.6;
  const ry = side * 0.125;
  const deep = side * 0.075;
  g.lineJoin = 'round';
  const ground = g.createLinearGradient(0, cy - ry * 2.2, 0, h);
  ground.addColorStop(0, `${wall}00`);
  ground.addColorStop(0.3, `${wall}f0`);
  ground.addColorStop(1, '#0b0610');
  g.fillStyle = ground;
  g.fillRect(0, cy - ry * 2.2, w, h);
  const reach = Math.min(rx * 0.92, w * 0.47);
  for (const dir of [-1, 1]) {
    for (let i = 3; i >= 0; i--) {
      const tall = side * (0.36 - i * 0.055) * (0.85 + rnd() * 0.3);
      spike(g, cx + dir * (reach - side * 0.075 * (i - 1.4)), cy - ry * (0.62 - i * 0.12), tall, dir * (0.32 - i * 0.12), i % 2 ? look.chips[0] : look.hue);
    }
  }
  // the edge of the slab, then its top
  g.beginPath();
  g.moveTo(cx - rx, cy);
  g.lineTo(cx - rx, cy + deep);
  g.ellipse(cx, cy + deep, rx, ry, 0, Math.PI, 0, true);
  g.lineTo(cx + rx, cy);
  g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI);
  g.closePath();
  const edge = g.createLinearGradient(cx - rx, 0, cx + rx, 0);
  edge.addColorStop(0, '#0d0710');
  edge.addColorStop(0.5, wall);
  edge.addColorStop(1, '#0d0710');
  g.fillStyle = edge;
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 4;
  g.stroke();
  g.save();
  g.translate(cx, cy);
  g.scale(1, ry / rx);
  g.beginPath();
  g.arc(0, 0, rx, 0, TAU);
  const lit = g.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
  lit.addColorStop(0, look.light);
  lit.addColorStop(0.45, top);
  lit.addColorStop(1, wall);
  g.fillStyle = lit;
  g.fill();
  g.strokeStyle = seam;
  g.lineWidth = 5;
  g.stroke();
  g.globalAlpha = 0.5;
  g.lineWidth = 4;
  for (const k of [0.84, 0.6]) {
    g.beginPath();
    g.arc(0, 0, rx * k, 0, TAU);
    g.stroke();
  }
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU + rnd() * 0.2;
    g.beginPath();
    g.moveTo(Math.cos(a) * rx * 0.6, Math.sin(a) * rx * 0.6);
    g.lineTo(Math.cos(a + 0.06) * rx * 0.74, Math.sin(a + 0.06) * rx * 0.74);
    g.lineTo(Math.cos(a) * rx * (0.84 + rnd() * 0.14), Math.sin(a) * rx * 0.94);
    g.stroke();
  }
  g.restore();
}

// ------------------------------------------------------------ the body
const CRACK_INKS = [['rgba(16, 4, 14, 0.8)', 11], ['', 6.5], ['#ffffff', 2.4]] as const;

function strokeCracks(g: Ctx, path: Path2D, hue: string, k: number): void {
  g.lineCap = g.lineJoin = 'round';
  for (const [ink, width] of CRACK_INKS) {
    g.strokeStyle = ink || hue;
    g.lineWidth = width * k;
    g.stroke(path);
  }
}

/** A line that a break would take from one point to another, with splinters off it. */
function jag(path: Path2D, x0: number, y0: number, x1: number, y1: number, rnd: () => number): void {
  const steps = 4;
  const dx = x1 - x0;
  const dy = y1 - y0;
  path.moveTo(x0, y0);
  for (let i = 1; i <= steps; i++) {
    const off = i === steps ? 0 : (rnd() - 0.5) * 0.36;
    const x = x0 + (dx * i) / steps - dy * off;
    const y = y0 + (dy * i) / steps + dx * off;
    path.lineTo(x, y);
    if (i < steps && rnd() > 0.76) {
      const turn = rnd() > 0.5 ? 0.24 : -0.24;
      path.lineTo(x + dx * 0.26 - dy * turn, y + dy * 0.26 + dx * turn);
      path.moveTo(x, y);
    }
  }
}

/** Three sets of cracks over the whole body, each worse than the last; the face stays clear. */
export function drawCracks(g: Ctx, size: number, def: TitanDef, look: TitanLook, level: number, body: CanvasImageSource | null): void {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, size, size);
  const rnd = dice(def.tier * 10 + level);
  const path = new Path2D();
  const { anchors } = def;
  const at = (i: number): Point => [anchors[i % 7]![0] * size, anchors[i % 7]![1] * size];
  if (level === 0) {
    for (const i of [0, 3, 5]) {
      const [x, y] = at(i);
      for (let n = 0; n < 3; n++) {
        const a = rnd() * TAU;
        const far = size * (0.13 + rnd() * 0.08);
        jag(path, x + Math.cos(a) * size * 0.05, y + Math.sin(a) * size * 0.05, x + Math.cos(a) * far, y + Math.sin(a) * far, rnd);
      }
    }
  } else if (level === 1) {
    for (const i of [0, 1, 2, 4, 5]) {
      const [x0, y0] = at(i);
      const [x1, y1] = at(i + 1);
      jag(path, x0, y0, x1, y1, rnd);
    }
  } else {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + rnd() * 0.5;
      jag(path, size * (0.5 + Math.cos(a) * 0.47), size * (0.52 + Math.sin(a) * 0.47), size * (0.5 + Math.cos(a) * 0.17), size * (0.54 + Math.sin(a) * 0.17), rnd);
    }
  }
  strokeCracks(g, path, look.hue, (size / 512) * 0.86);
  // the face stays awake: nothing runs over it
  const [fx, fy, frx, fry] = look.face;
  g.save();
  g.globalCompositeOperation = 'destination-out';
  g.translate(fx * size, fy * size);
  g.scale(1, fry / frx);
  const hole = g.createRadialGradient(0, 0, frx * size * 0.6, 0, 0, frx * size * 1.15);
  hole.addColorStop(0, '#000');
  hole.addColorStop(1, 'rgba(0, 0, 0, 0)');
  g.fillStyle = hole;
  g.beginPath();
  g.arc(0, 0, frx * size * 1.15, 0, TAU);
  g.fill();
  g.restore();
  if (body) {
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(body, 0, 0, size, size);
    g.globalCompositeOperation = 'source-over';
  }
}

/** The Titan before the lights go up: a black shape with a thin edge of its place's colour. */
export function drawShape(g: Ctx, size: number, body: CanvasImageSource, hue: string): void {
  const [tint, t] = sheet(size);
  if (!t) return;
  const cast = (ink: string): void => {
    t.globalCompositeOperation = 'source-over';
    t.clearRect(0, 0, size, size);
    t.drawImage(body, 0, 0, size, size);
    t.globalCompositeOperation = 'source-in';
    t.fillStyle = ink;
    t.fillRect(0, 0, size, size);
  };
  g.clearRect(0, 0, size, size);
  cast(hue);
  g.globalAlpha = 0.75;
  for (const [x, y] of [[-2.5, -2], [2.5, -2], [0, -3.5]] as const) g.drawImage(tint, x, y);
  g.globalAlpha = 1;
  cast('#0b0613');
  g.drawImage(tint, 0, 1);
}

export interface Loose {
  /** The piece itself, and the hole it leaves. */
  piece: HTMLCanvasElement;
  hole: HTMLCanvasElement;
  u: number;
  v: number;
}
/** Side of a piece's picture, in widths of the Titan's picture. */
export const LOOSE_SIZE = 0.25;

export function cutLoose(tier: number, look: TitanLook, body: HTMLImageElement): Loose[] {
  const px = 128;
  const rnd = dice(tier + 90);
  return placeOf(tier).loose.map(([u, v]) => {
    const [piece, p] = sheet(px);
    const [hole, o] = sheet(px);
    const shape = new Path2D();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + rnd() * 0.4;
      const r = px * (0.3 + rnd() * 0.16);
      shape.lineTo(px / 2 + Math.cos(a) * r, px / 2 + Math.sin(a) * r);
    }
    shape.closePath();
    const natural = body.naturalWidth;
    const cut = (g: Ctx): void => g.drawImage(body, (u - LOOSE_SIZE / 2) * natural, (v - LOOSE_SIZE / 2) * natural, LOOSE_SIZE * natural, LOOSE_SIZE * natural, 0, 0, px, px);
    if (p) {
      p.save();
      p.clip(shape);
      cut(p);
      p.restore();
      p.globalCompositeOperation = 'source-atop';
      p.lineJoin = 'round';
      p.strokeStyle = INK;
      p.lineWidth = 9;
      p.stroke(shape);
      p.strokeStyle = look.hue;
      p.lineWidth = 3;
      p.stroke(shape);
    }
    if (o) {
      const deep = o.createRadialGradient(px / 2, px / 2, 0, px / 2, px / 2, px * 0.46);
      deep.addColorStop(0, '#ffffff');
      deep.addColorStop(0.22, look.hue);
      deep.addColorStop(0.62, '#3a1638');
      deep.addColorStop(1, '#14060f');
      o.fillStyle = deep;
      o.fill(shape);
      // crystals pointing in from the edge
      o.save();
      o.clip(shape);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU + rnd() * 0.4;
        const tip = px * (0.1 + rnd() * 0.1);
        o.beginPath();
        o.moveTo(px / 2 + Math.cos(a - 0.3) * px * 0.48, px / 2 + Math.sin(a - 0.3) * px * 0.48);
        o.lineTo(px / 2 + Math.cos(a) * tip, px / 2 + Math.sin(a) * tip);
        o.lineTo(px / 2 + Math.cos(a + 0.3) * px * 0.48, px / 2 + Math.sin(a + 0.3) * px * 0.48);
        o.closePath();
        o.fillStyle = i % 2 ? look.hue : look.light;
        o.globalAlpha = 0.85;
        o.fill();
        o.globalAlpha = 1;
        o.strokeStyle = 'rgba(20, 6, 20, 0.7)';
        o.lineWidth = 2;
        o.stroke();
      }
      o.restore();
      o.lineJoin = 'round';
      o.strokeStyle = INK;
      o.lineWidth = 6;
      o.stroke(shape);
      // never past the edge of the body
      o.globalCompositeOperation = 'destination-in';
      cut(o);
    }
    return { piece, hole, u, v };
  });
}

// ------------------------------------------------------------ bits of light and crystal
/** Cracks round a struck spot; the gem in the middle stays whole. */
export function bakeWound(hue: string, seed: number): HTMLCanvasElement {
  const [c, g] = sheet(192);
  if (!g) return c;
  const rnd = dice(seed + 7);
  const path = new Path2D();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + rnd() * 0.7;
    const far = 60 + rnd() * 34;
    jag(path, 96 + Math.cos(a) * 32, 96 + Math.sin(a) * 32, 96 + Math.cos(a) * far, 96 + Math.sin(a) * far, rnd);
  }
  strokeCracks(g, path, hue, 0.66);
  return c;
}

/** A crystal of the place, with its light and dark faces. */
export function bakeCrystal(color: string): HTMLCanvasElement {
  const [c, g] = sheet(64);
  if (!g) return c;
  const face = (ink: string, ...points: Point[]): void => {
    g.beginPath();
    for (const [x, y] of points) g.lineTo(x, y);
    g.closePath();
    g.fillStyle = ink;
    g.fill();
  };
  const rim: Point[] = [[32, 3], [49, 20], [45, 48], [32, 61], [19, 48], [15, 20]];
  face(color, ...rim);
  face('rgba(255, 255, 255, 0.62)', [32, 3], [15, 20], [30, 24]);
  face('rgba(255, 255, 255, 0.28)', [15, 20], [30, 24], [30, 52], [19, 48]);
  face('rgba(30, 0, 50, 0.34)', [30, 24], [49, 20], [45, 48], [30, 52]);
  face('rgba(30, 0, 50, 0.5)', [30, 52], [45, 48], [32, 61], [19, 48]);
  g.beginPath();
  for (const [x, y] of rim) g.lineTo(x, y);
  g.closePath();
  g.lineJoin = 'round';
  g.strokeStyle = INK;
  g.lineWidth = 4;
  g.stroke();
  return c;
}

/** The flash of a Perfect hit: a four-pointed star. */
export function bakeFlare(color: string): HTMLCanvasElement {
  const [c, g] = sheet(256);
  if (!g) return c;
  g.translate(128, 128);
  const core = g.createRadialGradient(0, 0, 0, 0, 0, 126);
  core.addColorStop(0, '#ffffff');
  core.addColorStop(0.2, `${color}cc`);
  core.addColorStop(0.55, `${color}22`);
  core.addColorStop(1, `${color}00`);
  g.fillStyle = core;
  g.fillRect(-128, -128, 256, 256);
  g.fillStyle = '#ffffff';
  g.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    const r = i % 2 ? 11 : i % 4 ? 52 : 124;
    g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.fill();
  return c;
}

/** One ray, widening from its left end: light coming out of a crack. */
export function bakeRay(color: string): HTMLCanvasElement {
  const [c, g] = sheet(256, 64);
  if (!g) return c;
  const fade = g.createLinearGradient(0, 0, 256, 0);
  fade.addColorStop(0, '#ffffff');
  fade.addColorStop(0.25, `${color}cc`);
  fade.addColorStop(1, `${color}00`);
  g.fillStyle = fade;
  g.beginPath();
  g.moveTo(0, 28);
  g.lineTo(256, 2);
  g.lineTo(256, 62);
  g.lineTo(0, 36);
  g.fill();
  return c;
}

/** A soft ball of dust, thrown up by a foot coming down. */
export function bakeDust(color: string): HTMLCanvasElement {
  const [c, g] = sheet(96);
  if (!g) return c;
  const puff = g.createRadialGradient(48, 48, 4, 48, 48, 47);
  puff.addColorStop(0, `${color}cc`);
  puff.addColorStop(0.55, `${color}66`);
  puff.addColorStop(1, `${color}00`);
  g.fillStyle = puff;
  g.fillRect(0, 0, 96, 96);
  return c;
}
