/**
 * The weight of a blow: stones that turn in a light that stays put, the roll of dust they send along
 * the bench, the crisp wave of the hit and the tail behind a coin on its way home. Every picture is
 * painted once and then only copied.
 */
import { clamp, easeOutCubic, hash, poly, shade, TAU, withAlpha, type Ctx } from './fxMath';
import { makeCanvas, remember } from './geodeUtil';

// ---------- tumbling stones ----------

const CELL = 40;
/** Pictures of one full turn. */
const TURNS = 16;
export const STONE_KINDS = 3;

type Vec = [number, number, number];

const PHI = 1.618;
const ROUND: readonly Vec[] = [
  [-1, PHI, 0], [1, PHI, 0], [-1, -PHI, 0], [1, -PHI, 0], [0, -1, PHI], [0, 1, PHI], [0, -1, -PHI], [0, 1, -PHI],
  [PHI, 0, -1], [PHI, 0, 1], [-PHI, 0, -1], [-PHI, 0, 1],
];
const ROUND_FACES = [
  0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8,
  3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1,
];
const SHARP: readonly Vec[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const SHARP_FACES = [0, 2, 4, 2, 1, 4, 1, 3, 4, 3, 0, 4, 2, 0, 5, 1, 2, 5, 3, 1, 5, 0, 3, 5];

/** A chunk, a flake and a splinter: how each is squashed out of a round or a pointed body. */
const SHAPES: ReadonlyArray<{ body: readonly Vec[]; faces: readonly number[]; squash: Vec; axis: Vec }> = [
  { body: ROUND, faces: ROUND_FACES, squash: [1, 0.86, 0.78], axis: [0.62, 0.38, 0.69] },
  { body: ROUND, faces: ROUND_FACES, squash: [1, 0.5, 0.82], axis: [0.72, 0.2, 0.66] },
  { body: SHARP, faces: SHARP_FACES, squash: [0.68, 1, 0.6], axis: [0.5, 0.3, 0.81] },
];

/** Up and to the left, a little towards us: the workshop lamp. */
const LIGHT: Vec = [-0.5, -0.74, 0.45];

const rows = new Map<string, HTMLCanvasElement>();

function bodyOf(kind: number): Vec[] {
  const { body, squash } = SHAPES[kind]!;
  const pts = body.map((v, i): Vec => {
    const k = (0.8 + hash(kind * 41 + i * 7.3) * 0.34) / Math.hypot(...v);
    return [v[0] * k * squash[0], v[1] * k * squash[1], v[2] * k * squash[2]];
  });
  const far = Math.max(...pts.map((p) => Math.hypot(...p)));
  return pts.map((p): Vec => [p[0] / far, p[1] / far, p[2] / far]);
}

function turned(p: Vec, axis: Vec, a: number): Vec {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const [x, y, z] = p;
  const [u, v, w] = axis;
  const d = (u * x + v * y + w * z) * (1 - c);
  return [u * d + x * c + (v * z - w * y) * s, v * d + y * c + (w * x - u * z) * s, w * d + z * c + (u * y - v * x) * s];
}

/** One stone of a colour in every pose of a full turn, always lit from the same side. */
export function stoneRow(color: string, kind: number): HTMLCanvasElement {
  const key = `${color}|${kind}`;
  const hit = rows.get(key);
  if (hit) return hit;
  const canvas = makeCanvas(CELL * TURNS, CELL);
  const c = canvas.getContext('2d')!;
  c.lineJoin = 'round';
  const body = bodyOf(kind);
  const { faces, axis } = SHAPES[kind]!;
  const half = CELL / 2 - 3;
  for (let turn = 0; turn < TURNS; turn++) {
    const pts = body.map((p) => turned(p, axis, (turn / TURNS) * TAU));
    const mx = CELL * (turn + 0.5);
    const my = CELL / 2;
    const seen: Array<{ at: number[]; lit: number }> = [];
    for (let f = 0; f < faces.length; f += 3) {
      const a = pts[faces[f]!]!;
      const b = pts[faces[f + 1]!]!;
      const d = pts[faces[f + 2]!]!;
      let nx = (b[1] - a[1]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[1] - a[1]);
      let ny = (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]);
      let nz = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
      const out = nx * (a[0] + b[0] + d[0]) + ny * (a[1] + b[1] + d[1]) + nz * (a[2] + b[2] + d[2]) < 0 ? -1 : 1;
      const len = (Math.hypot(nx, ny, nz) || 1) * out;
      nx /= len;
      ny /= len;
      nz /= len;
      if (nz <= 0) continue; // turned away from us
      seen.push({
        at: [mx + a[0] * half, my + a[1] * half, mx + b[0] * half, my + b[1] * half, mx + d[0] * half, my + d[1] * half],
        lit: nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2],
      });
    }
    c.beginPath();
    for (const face of seen) poly(c, face.at);
    c.strokeStyle = 'rgba(30,14,34,0.95)';
    c.lineWidth = 4.5;
    c.stroke();
    for (const face of seen) {
      c.beginPath();
      poly(c, face.at);
      c.fillStyle = c.strokeStyle = shade(color, face.lit > 0 ? 0.06 + face.lit * 0.6 : face.lit * 0.6);
      c.fill();
      c.lineWidth = 0.8;
      c.stroke();
    }
  }
  return remember(rows, key, canvas, 60);
}

/** Which of the stones a piece is: it follows from its random size, so it never changes in the air. */
export const stoneKind = (size: number, life: number): number => Math.floor(size * 7 + life * 31) % STONE_KINDS;

/** While a rock flies apart no strip is painted: a stone nobody foresaw borrows the nearest one there is. */
let holding = false;
export const holdStones = (on: boolean): void => {
  holding = on;
};
const standIns = new Map<string, string>();

function nearestRow(color: string, kind: number): HTMLCanvasElement | null {
  const key = `${color}|${kind}`;
  const hit = rows.get(key) ?? rows.get(standIns.get(key) ?? '');
  if (hit) return hit;
  const channel = (c: string, i: number): number => parseInt(c.slice(1 + i * 2, 3 + i * 2), 16) || 0;
  let best = '';
  let least = Infinity;
  for (const name of rows.keys()) {
    let far = name.endsWith(`|${kind}`) ? 0 : 60;
    for (let i = 0; i < 3; i++) far += Math.abs(channel(name, i) - channel(color, i));
    if (far < least) {
      least = far;
      best = name;
    }
  }
  if (best) remember(standIns, key, best, 40);
  return rows.get(best) ?? null;
}

export function drawStone(ctx: Ctx, color: string, kind: number, turn: number, x: number, y: number, half: number): void {
  const at = ((Math.floor((turn / TAU) * TURNS) % TURNS) + TURNS) % TURNS;
  const row = holding ? nearestRow(color, kind) : stoneRow(color, kind);
  if (!row) return;
  ctx.drawImage(row, at * CELL, 0, CELL, CELL, x - half, y - half, half * 2, half * 2);
}

// ---------- the roll of dust ----------

const KICK_W = 176;
const KICK_H = 72;
const kicks = new Map<string, HTMLCanvasElement>();

/** A low bank of dust rolling to the right: a curl in front, wisps behind. */
export function kickSprite(color: string): HTMLCanvasElement {
  let img = kicks.get(color);
  if (img) return img;
  img = makeCanvas(KICK_W, KICK_H);
  const c = img.getContext('2d')!;
  const puff = (x: number, y: number, r: number, tone: string, a: number): void => {
    const g = c.createRadialGradient(x - r * 0.25, y - r * 0.35, r * 0.1, x, y, r);
    g.addColorStop(0, withAlpha(tone, a));
    g.addColorStop(0.6, withAlpha(tone, a * 0.72));
    g.addColorStop(1, withAlpha(tone, 0));
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  };
  // the shaded foot first, the lit tops over it
  for (let i = 0; i < 9; i++) puff(18 + i * 17, KICK_H - 13 - i * 0.7, 11 + i * 1.5, shade(color, -0.3), 0.35 + i * 0.05);
  for (let i = 0; i < 10; i++) {
    const k = i / 9;
    puff(12 + k * 142, KICK_H - 15 - k * 13 - hash(i * 3.7) * 7, 9 + k * 14 + hash(i * 9.1) * 4, color, 0.3 + k * 0.6);
  }
  puff(150, KICK_H - 38, 20, shade(color, 0.45), 0.85);
  puff(132, KICK_H - 44, 14, shade(color, 0.45), 0.7);
  return remember(kicks, color, img, 8);
}

/** `side` is the way it rolls, `s` half its length, `k` how much of its life is gone. y is the bench. */
export function drawKick(ctx: Ctx, color: string, x: number, y: number, s: number, side: number, k: number): void {
  const w = s * 2 * (0.45 + 0.75 * easeOutCubic(k));
  const h = w * (KICK_H / KICK_W) * (1.15 - 0.45 * k);
  ctx.save();
  ctx.globalAlpha = Math.min(1, k * 14) * (1 - k) ** 1.4;
  ctx.translate(x, y);
  ctx.scale(side, 1);
  ctx.drawImage(kickSprite(color), -w * 0.5, -h * 0.9, w, h);
  ctx.restore();
}

// ---------- the wave of the hit ----------

/** A pressure wave: a hard bright edge running ahead of its own fading colour. `flat` lays it on the bench. */
export function drawWave(ctx: Ctx, x: number, y: number, r: number, flat: number, k: number, color: string): void {
  const left = 1 - k;
  const base = left * (1 - k * 0.25);
  const band = 2 + 9 * left;
  ctx.strokeStyle = color;
  ctx.globalAlpha = base * 0.3;
  ctx.lineWidth = band * 2.1;
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.1, r - band * 1.5), Math.max(0.1, (r - band * 1.5) * flat), 0, 0, TAU);
  ctx.stroke();
  ctx.globalAlpha = base;
  ctx.lineWidth = band * 0.72;
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.1, r - band * 0.45), Math.max(0.1, (r - band * 0.45) * flat), 0, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 0.8 + 2.6 * left;
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * flat, 0, 0, TAU);
  ctx.stroke();
}

const LINES = 15;

/** Lines of force thrown outwards from the blow. They start beyond the rock and never cross it. */
export function drawForce(ctx: Ctx, x: number, y: number, s: number, k: number, seed: number, color: string): void {
  const run = easeOutCubic(clamp(k * 1.25, 0, 1));
  ctx.globalAlpha = (1 - k) ** 1.3;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < LINES; i++) {
    // up and to the sides only: the meter below stays clear
    const a = Math.PI * (0.94 + 1.12 * ((i + hash(i * 5.3 + seed) * 0.8) / LINES));
    const long = 0.55 + hash(i * 2.9 + seed) * 0.75;
    const near = s * (0.62 + 0.6 * run + (1 - long) * 0.1);
    const far = near + s * 0.5 * long * (1 - run * 0.75);
    const half = s * 0.017 * (1 + long) * (1 - k * 0.6);
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    ctx.moveTo(x + cos * near, y + sin * near);
    ctx.lineTo(x + cos * (near + far) * 0.5 - sin * half, y + sin * (near + far) * 0.5 + cos * half);
    ctx.lineTo(x + cos * far, y + sin * far);
    ctx.lineTo(x + cos * (near + far) * 0.5 + sin * half, y + sin * (near + far) * 0.5 - cos * half);
    ctx.closePath();
  }
  ctx.fill();
}

// ---------- the tail of a coin ----------

const TAIL_W = 112;
const TAIL_H = 24;
const tails: Array<HTMLCanvasElement | null> = [null, null];

function tailSprite(gem: boolean): HTMLCanvasElement {
  const at = gem ? 1 : 0;
  let img = tails[at];
  if (img) return img;
  img = makeCanvas(TAIL_W, TAIL_H);
  const c = img.getContext('2d')!;
  const [glow, core] = gem ? ['#2FE3C4', '#D8FFF6'] : ['#FFB81F', '#FFF3B8'];
  for (const [half, color, a] of [[11, glow, 0.5], [7, glow, 0.85], [3, core, 1]] as const) {
    const g = c.createLinearGradient(0, 0, TAIL_W, 0);
    g.addColorStop(0, withAlpha(color, 0));
    g.addColorStop(0.55, withAlpha(color, a * 0.4));
    g.addColorStop(1, withAlpha(color, a));
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(0, TAIL_H / 2);
    c.quadraticCurveTo(TAIL_W * 0.7, TAIL_H / 2 - half * 0.7, TAIL_W - half, TAIL_H / 2 - half);
    c.arc(TAIL_W - half, TAIL_H / 2, half, -Math.PI / 2, Math.PI / 2);
    c.quadraticCurveTo(TAIL_W * 0.7, TAIL_H / 2 + half * 0.7, 0, TAIL_H / 2);
    c.fill();
  }
  return (tails[at] = img);
}

/** Both tails, painted while nothing else is going on. */
export const bakeTails = (): boolean => (tailSprite(false), tailSprite(true), true);

/** The streak from where the coin was (fx, fy) to where it is. */
export function drawTail(ctx: Ctx, gem: boolean, fx: number, fy: number, x: number, y: number, wide: number, alpha: number): void {
  const dx = x - fx;
  const dy = y - fy;
  const long = Math.hypot(dx, dy);
  if (long < 3) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(dy, dx));
  ctx.drawImage(tailSprite(gem), -long, -wide / 2, long + wide * 0.3, wide);
  ctx.restore();
}
