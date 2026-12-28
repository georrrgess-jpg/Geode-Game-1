/**
 * The thing you improved answers for itself: the hammer lifts and heat runs down its head, the seam of the
 * waiting rock lights up and a clover crosses it, or the lead hops and swings once. The bench plays it when an
 * upgrade is bought; the upgrade sheet plays the same shapes on its own stage.
 * Hot path: pictures are painted ahead (rehearse), a frame only copies them.
 */
import type { UpgradeKind } from '../shared/types';
import { clamp, easeInOut, easeOutCubic, TAU, type Ctx } from './fxMath';
import { calm } from './fxGold';
import { glowSprite } from './fxSprites';
import { bucket, dprOf, makeCanvas } from './geodeUtil';
import { setEarlyPower } from './hammerDesigns';
import { addLayer } from './layers';
import { rehearse } from './rehearse';

/** Seconds from the purchase until the spark has reached its owner (upgradeShow.ts flies it). */
export const ANSWER_WAIT = 0.26;
/** Quick buys answer together: never sooner than this after the last answer. */
export const ANSWER_GAP = 0.9;
/** How long the longest answer runs. */
export const ANSWER_TIME = 0.8;
const LIFT = 14;
/** How far the hammer on the bench comes into the stage, in px, and how much it grows there. */
const PUSH = 24;
const GROW = 0.25;
const HOP = 20;
const IDLE = 99;

interface Clock { wait: number; t: number; big: boolean }
const rest = (): Clock => ({ wait: -1, t: IDLE, big: false });
const clocks: Record<UpgradeKind, Clock> = { hammer: rest(), luck: rest(), chisel: rest() };
const spots: Record<UpgradeKind, { x: number; y: number }> = { hammer: { x: 0, y: 0 }, luck: { x: 0, y: 0 }, chisel: { x: 0, y: 0 } };

/** A new hammer has a scene of its own (celebrate.ts): the one on the bench does not answer first. */
export function hushHammer(): void {
  Object.assign(clocks.hammer, rest());
  hushed = performance.now() + 700;
}
let hushed = 0;

/** An upgrade arrived. `big`: it filled the fifth segment. */
export function answerUpgrade(kind: UpgradeKind, big = false): void {
  if (kind === 'hammer' && performance.now() < hushed) return;
  const c = clocks[kind];
  if (c.wait < 0) {
    c.wait = Math.max(ANSWER_WAIT, ANSWER_GAP - c.t);
    c.big = false;
  }
  c.big ||= big;
}

/** Where the owner stands on the stage right now, in stage px. */
export const ownerSpot = (kind: UpgradeKind): { x: number; y: number } => spots[kind];

// ---------------------------------------------------------------- the shapes, `t` seconds into the answer

/** How far the hammer is raised, in px. */
export const liftAt = (t: number): number =>
  t < 0 || t > 0.5 || calm() ? 0 : LIFT * (t < 0.14 ? easeOutCubic(t / 0.14) : 1 - easeInOut((t - 0.14) / 0.36));
/** How far the hammer has come forward: out fast, held while the heat runs down it, home without a jerk. */
export const forwardAt = (t: number): number =>
  t < 0 || t > 0.78 || calm() ? 0 : t < 0.13 ? easeOutCubic(t / 0.13) : t < 0.46 ? 1 : 1 - easeInOut((t - 0.46) / 0.32);
export const hopAt = (t: number): number => (t < 0 || t > 0.3 || calm() ? 0 : HOP * Math.sin((t / 0.3) * Math.PI));
/** The one swing he makes as he comes down, as the age of the blow; null while he has none. */
export const swingAt = (t: number): number | null => (t < 0.16 || t > 0.6 ? null : t - 0.16);

function ring(ctx: Ctx, x: number, y: number, r: number, wide: number, color: string, alpha: number): void {
  if (alpha <= 0.01) return;
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = wide;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.stroke();
}

/** A line of heat from the crown of the head to its foot, and one ring. (0, 0) is the head, `s` px a design unit. */
export function paintHeat(ctx: Ctx, t: number, x: number, y: number, angle: number, s: number, big = false): void {
  if (t < 0 || t > ANSWER_TIME) return;
  ctx.save();
  const base = ctx.globalAlpha;
  ctx.translate(x, y);
  ctx.save();
  ctx.rotate(angle);
  ctx.scale(s, s);
  ctx.globalCompositeOperation = 'lighter';
  const p = clamp(t / 0.34, 0, 1);
  const fade = Math.sin(p * Math.PI) ** 0.6;
  // the whole head warms as the line passes, so it reads on a dark hammer and on a pale one
  ctx.globalAlpha = base * 0.85 * Math.min(1, t / 0.12) * clamp((ANSWER_TIME - t) / 0.42, 0, 1);
  ctx.drawImage(glowSprite('#FF7A1E'), -66, -56, 132, 112);
  if (p < 1) {
    const at = -34 + 62 * (calm() ? 0.5 : easeInOut(p));
    ctx.globalAlpha = base * fade;
    ctx.drawImage(glowSprite('#FF9A2E'), -60, at - 24, 120, 48);
    ctx.drawImage(glowSprite('#FFF4C0'), -56, at - 10, 112, 20);
    ctx.drawImage(glowSprite('#FFFFFF'), -46, at - 5, 92, 10);
  }
  // what the line drives out of the metal falls off its foot
  if (!calm()) {
    for (let i = 0; i < 8; i++) {
      const u = (t - 0.14 - (i % 4) * 0.045) / 0.4;
      if (u <= 0 || u >= 1) continue;
      const side = (i % 2 ? 1 : -1) * (12 + ((i * 17) % 23));
      const wide = 9 * (1 - u) + 3;
      ctx.globalAlpha = base * (1 - u * u);
      ctx.drawImage(glowSprite(i % 3 ? '#FFB03A' : '#FFF4C0'), side * (1 + u * 1.5) - wide / 2, 10 - 26 * u + 92 * u * u - wide / 2, wide, wide);
    }
  }
  ctx.restore();
  const k = clamp((t - 0.04) / (big ? 0.5 : 0.36), 0, 1);
  if (!calm()) ring(ctx, 0, 0, 22 + (big ? 58 : 38) * easeOutCubic(k), 5 * (1 - k) + 0.6, '#FFD27A', base * (1 - k) * (t > 0.04 ? 1 : 0));
  ctx.restore();
}

/** The crack every rock shows here, in radii: one long wandering line and four side roads. */
const SEAM: ReadonlyArray<readonly number[]> = [
  [-0.62, -0.42, -0.4, -0.3, -0.3, -0.38, -0.1, -0.12, 0.04, -0.16, 0.16, 0.1, 0.32, 0.08, 0.44, 0.34, 0.6, 0.4],
  [-0.3, -0.38, -0.2, -0.62, -0.06, -0.72],
  [-0.1, -0.12, -0.26, 0.12, -0.2, 0.3, -0.36, 0.52],
  [0.04, -0.16, 0.22, -0.4, 0.42, -0.44],
  [0.16, 0.1, 0.06, 0.36, 0.14, 0.62],
];
const pictures = new Map<string, HTMLCanvasElement>();

function picture(key: string, side: number, paint: (c: Ctx) => void): HTMLCanvasElement {
  let img = pictures.get(key);
  if (img) return img;
  if (pictures.size > 6) pictures.clear();
  img = makeCanvas(side, side);
  const c = img.getContext('2d')!;
  c.translate(side / 2, side / 2);
  paint(c);
  pictures.set(key, img);
  return img;
}

function seamPicture(r: number, dpr: number): HTMLCanvasElement {
  const px = bucket(r * dpr);
  return picture(`seam${px}`, Math.ceil(px * 2), (c) => {
    c.lineJoin = c.lineCap = 'round';
    for (const [wide, color, alpha] of [[0.2, '#2F7BFF', 0.16], [0.11, '#3F9DFF', 0.42], [0.055, '#8CD6FF', 0.95], [0.022, '#FFFFFF', 1]] as const) {
      c.globalAlpha = alpha;
      c.strokeStyle = color;
      SEAM.forEach((pts, i) => {
        c.lineWidth = wide * px * (i ? 0.66 : 1);
        c.beginPath();
        for (let k = 0; k < pts.length; k += 2) c.lineTo(pts[k]! * px, pts[k + 1]! * px);
        c.stroke();
      });
    }
  });
}

function cloverPicture(dpr: number): HTMLCanvasElement {
  const u = 24 * dpr;
  return picture(`clover${u}`, Math.ceil(u * 2), (c) => {
    c.drawImage(glowSprite('#59F39A'), -u, -u, u * 2, u * 2);
    for (const [grow, color] of [[1.18, '#0B5A34'], [1, '#C8FFE0'], [0.76, '#3FE08A']] as const) {
      c.fillStyle = c.strokeStyle = color;
      c.lineWidth = 0.13 * u * grow;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(0.05 * u, 0.4 * u, 0.24 * u, 0.58 * u);
      c.stroke();
      for (let i = 0; i < 4; i++) {
        c.save();
        c.rotate((i * TAU) / 4 + TAU / 8);
        const s = 0.42 * u * grow;
        c.translate(0, -0.05 * u);
        c.beginPath();
        c.moveTo(0, 0);
        c.bezierCurveTo(-s * 1.05, -s * 0.5, -s * 0.72, -s * 1.42, 0, -s * 0.98);
        c.bezierCurveTo(s * 0.72, -s * 1.42, s * 1.05, -s * 0.5, 0, 0);
        c.fill();
        c.restore();
      }
    }
  });
}
rehearse('the rock answers Fortune', ({ ctx, r }) => {
  seamPicture(r, dprOf(ctx));
  cloverPicture(dprOf(ctx));
  for (const hue of ['#FF7A1E', '#FF9A2E', '#FFB03A', '#FFF4C0', '#FFFFFF', '#3F9DFF', '#48B4F5']) glowSprite(hue);
});

/** The seam lights up in Rare blue and a clover glides across it. */
export function paintSeam(ctx: Ctx, t: number, x: number, y: number, r: number, big = false): void {
  if (t < 0 || t > ANSWER_TIME) return;
  const dpr = dprOf(ctx);
  ctx.save();
  const base = ctx.globalAlpha;
  const lit = Math.min(1, t / 0.07) * clamp((0.66 - t) / 0.26, 0, 1);
  if (lit > 0.01) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = base * lit * 0.6;
    ctx.drawImage(glowSprite('#3F9DFF'), x - r * 1.25, y - r * 1.25, r * 2.5, r * 2.5);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = base * lit;
    ctx.drawImage(seamPicture(r, dpr), x - r, y - r, r * 2, r * 2);
  }
  // three clovers cross it one after another, the first the largest
  for (let i = 0; i < (calm() ? 1 : 3); i++) {
    const p = clamp((t - 0.04 - i * 0.11) / 0.48, 0, 1);
    if (p <= 0 || p >= 1) continue;
    const u = calm() ? 0.5 : p;
    const size = (big ? 92 : 76) * (1 - i * 0.24) * (0.7 + 0.3 * Math.sin(u * Math.PI));
    const low = [0.42, 0.74, 0.08][i]!;
    ctx.save();
    ctx.globalAlpha = base * Math.min(1, Math.sin(p * Math.PI) * 2.2);
    ctx.translate(x + (u * 1.7 - 0.85) * r, y + (low - u * 0.84) * r - Math.sin(u * Math.PI) * r * 0.2);
    if (!calm()) ctx.rotate(-0.7 + u * 1.5 + i);
    ctx.drawImage(cloverPicture(dpr), -size / 2, -size / 2, size, size);
    ctx.restore();
  }
  ctx.restore();
}

/** Light on the boards where he lands. (x, y) are his feet. */
export function paintLanding(ctx: Ctx, t: number, x: number, y: number, size: number, big = false): void {
  if (t < 0 || t > ANSWER_TIME) return;
  ctx.save();
  const base = ctx.globalAlpha;
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = base * 0.85 * Math.sin(clamp(t / 0.72, 0, 1) * Math.PI);
  ctx.drawImage(glowSprite('#48B4F5'), x - size * 0.85, y - size * 1.25, size * 1.7, size * 1.7);
  ctx.globalCompositeOperation = 'source-over';
  ctx.translate(x, y);
  ctx.scale(1, 0.32);
  for (const [from, wide] of [[0.27, 0.62], [0.38, 0.4]] as const) {
    const k = clamp((t - from) / 0.34, 0, 1);
    if (k > 0 && k < 1 && !calm()) ring(ctx, 0, 0, size * ((big ? 0.35 : 0.25) + wide * easeOutCubic(k)), 7 * (1 - k) + 1, '#BFE8FF', base * (1 - k));
  }
  ctx.restore();
}

// ---------------------------------------------------------------- on the bench (called by renderer.ts and by this layer)
export const benchLift = (): number => liftAt(clocks.hammer.t);
export const benchPush = (): number => PUSH * forwardAt(clocks.hammer.t);
export const benchGrow = (): number => 1 + GROW * forwardAt(clocks.hammer.t);
export const benchHop = (): number => hopAt(clocks.chisel.t);
export const benchSwing = (): number | null => swingAt(clocks.chisel.t);

/** Right after the hammer: `length` is how long it is drawn. */
export function benchHeat(ctx: Ctx, pose: { x: number; y: number; angle: number }, length: number): void {
  const spot = spots.hammer;
  spot.x = pose.x + Math.sin(pose.angle) * length * 0.8;
  spot.y = pose.y - Math.cos(pose.angle) * length * 0.8;
  const { t, big } = clocks.hammer;
  if (t <= ANSWER_TIME) paintHeat(ctx, t, spot.x, spot.y, pose.angle, length / 100, big);
}

addLayer({
  handle(e) {
    if (e.type !== 'reset') return;
    for (const c of Object.values(clocks)) Object.assign(c, rest());
  },
  update(dt, view, stage) {
    setEarlyPower(view.hammerLevel);
    for (const kind in clocks) {
      const c = clocks[kind as UpgradeKind];
      c.t = Math.min(IDLE, c.t + dt);
      if (c.wait < 0) continue;
      c.wait -= dt;
      if (c.wait < 0) c.t = 0;
    }
    spots.luck.x = stage.geode.x;
    spots.luck.y = stage.geode.y;
    const b = stage.buddies[0]!;
    spots.chisel.x = b.x;
    spots.chisel.y = b.y - b.size * 0.5;
  },
  drawFront(ctx, view, stage) {
    if (view.frenzy || view.recut) return;
    const { luck, chisel } = clocks;
    if (luck.t <= ANSWER_TIME && !view.split) paintSeam(ctx, luck.t, stage.geode.x, stage.geode.y, stage.geode.r, luck.big);
    const b = stage.buddies[0]!;
    if (chisel.t <= ANSWER_TIME && view.buddyCount > 0) paintLanding(ctx, chisel.t, b.x, b.y, b.size, chisel.big);
  },
});
