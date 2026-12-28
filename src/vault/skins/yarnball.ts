import { at, clamp, free, head, headPart, mood, puffs, ring, TAU, TRAIL, type Ctx, type Paint, type SkinModule } from './_kit';
import meta from './yarnball.meta';

const PLY = [2.2, 1.9];

/** The path already on the canvas, drawn as a thread of two-ply wool `w` wide. */
function wool(c: Ctx, w: number): void {
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.strokeStyle = '#2a130c';
  c.lineWidth = w * 1.55;
  c.stroke();
  c.strokeStyle = '#b01a2c';
  c.lineWidth = w;
  c.stroke();
  c.strokeStyle = '#f4615c';
  c.lineWidth = w * 0.46;
  c.lineCap = 'butt';
  c.setLineDash(PLY);
  c.stroke();
  c.setLineDash(NONE);
}
const NONE: number[] = [];

// the loose end lags behind the head: it needs to know how fast the hammer turns
const last = { t: 0, down: 0, pull: 0 };
function lag(p: Paint): number {
  if (p.menu || p.still) return 0;
  const dt = p.t - last.t;
  if (dt > 0.12 || dt < 0) last.pull = 0;
  else if (dt > 0.001) last.pull += (clamp((p.down - last.down) / dt / 9, -1, 1) - last.pull) * Math.min(1, dt * 16);
  last.t = p.t;
  last.down = p.down;
  return last.pull;
}

function loose(p: Paint): void {
  const c = p.ctx;
  const pull = lag(p);
  const run = p.still ? 0.6 : p.t;
  // it slips out a little at a time; a blow rolls it up again
  const wound = !p.menu && !p.still && mood.since < 1.2 ? Math.sin(clamp(mood.since / 1.2, 0, 1) * Math.PI) * 0.5 : 0;
  const long = (34 + 8 * Math.sin(run * 0.7)) * (1 - wound) * (1 + 0.5 * Math.abs(pull));
  const sway = Math.sin(run * 1.6) * 5;
  const x = 23;
  const y = -56;
  const ex = x + 6 + sway + pull * 34;
  const ey = y + long * (1 - 0.35 * Math.abs(pull));
  c.beginPath();
  c.moveTo(x, y);
  c.bezierCurveTo(x + 8, y + long * 0.4, ex - 11, ey - long * 0.45, ex, ey);
  // a curl at the end, as wool has that was wound for a long time
  c.bezierCurveTo(ex + 4, ey + 6, ex + 12, ey + 3, ex + 9, ey - 3);
  c.quadraticCurveTo(ex + 6.5, ey - 6.5, ex + 3.5, ey - 3);
  wool(c, 2.7);
}

export default {
  def: { id: 'yarnball', name: 'Ball of Yarn', rarity: 'COMMON', blurb: 'Handle with kittens.' },
  meta,
  voice: 'wood',
  motes: 'petal',
  trail: TRAIL(['#c21f33', '#f4615c'], 'petal', 0, 1.02, 0.16, 0.88), // one thread, not a ribbon of light
  draw(p) {
    if (!p.ghost) loose(p);
    at(p, 'haft');
    head(p, () => headPart(p, 7));
  },
  impact(c, seed, age, u) {
    if (age < 0.4) {
      const k = 1 - age / 0.4;
      ring(c, 0, u * 8, u * (20 + 62 * (1 - k ** 3)), u * 4 * k, '#ffd9b8', k, 0.42);
    }
    puffs(c, age, 0.5, u, 5, '#f7c9bc', 50, seed + 101);
    // a small ball is thrown out, unrolls as it flies its loop and is wound back in
    const k = clamp(age / 1.05, 0, 1);
    const out = Math.sin(k * Math.PI);
    const x = -u * 108 * out;
    const y = -u * 50 * Math.sin(k * TAU) + u * 10 * out;
    const fade = clamp((1.12 - age) / 0.12, 0, 1);
    const base = c.globalAlpha;
    c.globalAlpha = base * fade;
    c.beginPath();
    c.moveTo(0, 0);
    // slack in the thread hangs down and swings
    c.bezierCurveTo(x * 0.3, y * 0.2 + u * 46 * out, x * 0.7, y + u * 34 * Math.cos(k * 9) * out, x, y);
    wool(c, u * 4.2);
    // it is smaller the more of it has run off
    const s = u * (1.6 - 0.45 * out);
    c.translate(x, y);
    c.scale(s, s);
    free(paint(c), 'ball', 0, 0, x / (u * 15));
    c.scale(1 / s, 1 / s);
    c.translate(-x, -y);
    c.globalAlpha = base;
  },
} satisfies SkinModule;

/** The burst has no Paint of its own: just enough of one to place a loose part. */
const stub = { ctx: null as unknown as Ctx, id: 'yarnball', meta, t: 0, squash: 1, flash: 0, ghost: false, still: false, spread: 1, down: 0, menu: false };
function paint(c: Ctx): Paint {
  stub.ctx = c;
  return stub;
}
