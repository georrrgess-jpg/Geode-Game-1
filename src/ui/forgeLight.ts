/**
 * The light and the weight of the forge scenes (forge.ts, evolve.ts): the needles of a blow, the shafts behind a new
 * hammer, dust from under the stand, and the moment in which it is taken in the hand. Every picture is painted once,
 * before a show begins.
 */
type Ctx = CanvasRenderingContext2D;

const kept = new Map<string, HTMLCanvasElement>();
const noise = (n: number): number => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

function made(key: string, size: number, paint: (g: Ctx) => void): HTMLCanvasElement {
  let c = kept.get(key);
  if (!c) {
    if (kept.size > 16) kept.clear();
    c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    if (g) {
      g.translate(size / 2, size / 2);
      paint(g);
    }
    kept.set(key, c);
  }
  return c;
}

const glow = (g: Ctx, r: number, color: string, alpha: number): void => {
  const grad = g.createRadialGradient(0, 0, 0, 0, 0, r);
  grad.addColorStop(0, color);
  grad.addColorStop(0.4, `${color}66`);
  grad.addColorStop(1, `${color}00`);
  g.globalAlpha = alpha;
  g.fillStyle = grad;
  g.fillRect(-r, -r, r * 2, r * 2);
  g.globalAlpha = 1;
};

const needles = (color: string): HTMLCanvasElement => made(`needles ${color}`, 320, (g) => {
  glow(g, 160, color, 0.7);
  for (const [n, long, thin, paint] of [[14, 158, 8, color], [14, 132, 6.5, '#FFF3C4'], [4, 152, 9, '#FFFFFF']] as const) {
    g.fillStyle = paint;
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const a = 0.12 + (i * Math.PI * 2) / n;
      const far = long * (i % 2 ? 0.58 : 1) * (0.84 + 0.16 * noise(i + n));
      g.moveTo(Math.cos(a) * far, Math.sin(a) * far);
      g.lineTo(-Math.sin(a) * thin, Math.cos(a) * thin);
      g.lineTo(Math.sin(a) * thin, -Math.cos(a) * thin);
      g.closePath();
    }
    g.fill();
  }
  glow(g, 44, '#FFFFFF', 1);
});

/** A wheel of uneven shafts that die away outwards. */
const shafts = (color: string): HTMLCanvasElement => made(`shafts ${color}`, 384, (g) => {
  const grad = g.createRadialGradient(0, 0, 18, 0, 0, 190);
  grad.addColorStop(0, `${color}00`);
  grad.addColorStop(0.2, `${color}D0`);
  grad.addColorStop(0.55, `${color}55`);
  grad.addColorStop(1, `${color}00`);
  g.fillStyle = grad;
  for (let i = 0; i < 13; i++) {
    const a = ((i + noise(i) * 0.5) * Math.PI * 2) / 13;
    const w = 0.035 + noise(i + 20) * 0.075;
    // soft sides: three wedges, one in the other
    for (const [k, alpha] of [[1.5, 0.25], [1, 0.35], [0.5, 0.5]] as const) {
      g.globalAlpha = alpha;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(Math.cos(a - w * k) * 190, Math.sin(a - w * k) * 190);
      g.lineTo(Math.cos(a + w * k) * 190, Math.sin(a + w * k) * 190);
      g.fill();
    }
  }
});

const puff = (): HTMLCanvasElement => made('puff', 96, (g) => glow(g, 48, '#D8BFA0', 0.9));

/** Paint them now: a show makes nothing. */
export function warmLight(...colors: string[]): void {
  for (const c of colors) {
    needles(c);
    shafts(c);
  }
  puff();
}

function put(ctx: Ctx, img: HTMLCanvasElement, x: number, y: number, size: number, alpha: number, turn = 0): void {
  if (alpha <= 0.01 || size < 1) return;
  ctx.save();
  ctx.globalAlpha *= Math.min(1, alpha);
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.drawImage(img, -size / 2, -size / 2, size, size);
  ctx.restore();
}

/** Two wheels of light turning against each other. */
export function drawShafts(ctx: Ctx, x: number, y: number, size: number, time: number, color: string, alpha: number): void {
  if (alpha <= 0.01) return;
  const op = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = 'lighter';
  const img = shafts(color);
  put(ctx, img, x, y, size, alpha, time * 0.16);
  put(ctx, img, x, y, size * 0.82, alpha * 0.7, 1.3 - time * 0.11);
  ctx.globalCompositeOperation = op;
}

/** The blow itself: needles that are longest at once and shrink to a point, and a long flat gleam across. */
export function drawNeedles(ctx: Ctx, x: number, y: number, size: number, age: number, color: string, turn: number): void {
  const k = 1 - age / 0.2;
  if (age < 0 || k <= 0) return;
  const op = ctx.globalCompositeOperation;
  put(ctx, needles(color), x, y, size * (0.4 + 0.6 * k), k * 1.6, turn + (1 - k) * 0.25);
  ctx.globalCompositeOperation = 'lighter';
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = k;
  ctx.fillStyle = '#FFF6D8';
  const far = size * (0.7 + 0.5 * (1 - k));
  const w = size * 0.022 * k;
  ctx.beginPath();
  ctx.moveTo(-far, 0);
  ctx.lineTo(0, -w);
  ctx.lineTo(far, 0);
  ctx.lineTo(0, w);
  ctx.fill();
  ctx.restore();
  ctx.globalCompositeOperation = op;
}

/** Dust that a heavy blow shakes out from under the stand, low and to both sides. */
export function drawQuake(ctx: Ctx, x: number, y: number, size: number, age: number, seed: number): void {
  if (age < 0 || age > 0.75) return;
  for (let i = 0; i < 12; i++) {
    const p = clamp01(age / (0.45 + 0.3 * noise(i + seed)));
    if (p >= 1) continue;
    const side = i % 2 ? 1 : -1;
    const out = 1 - (1 - p) ** 3;
    put(
      ctx, puff(), x + side * size * (0.1 + 0.16 * noise(i * 5 + seed) + out * (0.2 + 0.45 * noise(i * 3 + seed))), y - size * 0.1 * out * noise(i + 9),
      size * (0.08 + 0.24 * out) * (0.7 + 0.6 * noise(i * 7 + seed)), 0.42 * Math.min(1, age / 0.05) * (1 - p) ** 1.4,
    );
  }
}

/** How far the camera is pushed in by a blow: a kick that is gone in a third of a second. */
export const kick = (age: number, much: number): number => (age < 0 || age > 0.4 ? 1 : 1 + much * Math.exp(-age * 11));

/** The hand closes on it: 0 on the stand, 1 held up. A little too high at first, then it finds its weight. */
export function taken(since: number): number {
  const u = clamp01(since / 0.55);
  return u === 0 ? 0 : 1 + 2.4 * (u - 1) ** 3 + 1.4 * (u - 1) ** 2;
}

/** A gleam that runs along the hammer from the pommel to the head as it is taken. */
export function drawTaken(ctx: Ctx, x: number, foot: number, head: number, size: number, since: number, color: string): void {
  if (since < 0.05 || since > 0.75) return;
  const run = clamp01((since - 0.05) / 0.3);
  const y = foot + (head - foot) * run;
  const bloom = clamp01((since - 0.35) / 0.4);
  const at = run < 1 ? 0.24 : 0.24 + 0.5 * Math.sin(Math.min(1, bloom * 2) * Math.PI * 0.5);
  put(ctx, needles(color), x, y, size * at, run < 1 ? 0.9 : 1 - bloom, bloom * 0.5);
}
