/**
 * An egg opens: it flies from the nest to the plinth, rocks twice while the cracks run round it, its shell
 * falls apart, and the buddy jumps out. The egg is drawn on the canvas over the whole screen, so no box can cut
 * it; the buddy stands on the canvas of the stage, sized by the widest it ever gets.
 */
import { buddyModule } from '../buddy/cast';
import { buddyExtent, buddyReady, drawBuddyModule, type Extent } from '../buddy/draw';
import { getBuddy, OLD_FORMS, type BuddyId } from '../buddy/roster';
import type { BuddyModule } from '../buddy/types';
import { drawBuddyPreview } from '../render/buddyArt';
import { drawSprite } from '../render/sprites';
import { clamp01, easeOut, flash, glow, rays } from './art';
import { SHELL } from './egg';

type Ctx = CanvasRenderingContext2D;
/** Seconds: in the air, rocking, the shell falling away, the jump. */
const FLY = 0.35;
const ROCK = 0.8;
const PART = 0.5;
const JUMP = 0.42;
/** The words come while the buddy lands. */
export const OUT = FLY + ROCK;
/** Without motion the egg simply gives way to the buddy. */
export const CALM_OUT = 0.3;

/** The buddy may take this much of the canvas across, and of its height, at the top of its jump. */
export const MOST_ACROSS = 0.86;
const MOST_UP = 0.8;
/** How far the pop swings past its size: a wide buddy has no room for more. */
const OVER = 1.05;
/** Arms on their way down swing out wider than in either pose. For that moment they may come near the edge, never over it. */
const SWING = 0.97;
const SQUASH = 1.04;

/** Where the buddy's feet are on a stage `h` high, and px of one drawn unit. */
export function standOn(m: BuddyModule, w: number, h: number): { y: number; k: number } {
  const { held, swing, up } = reachOf(m);
  const y = h * 0.86;
  return { y, k: Math.min(h * 0.0068 * m.size, (h * MOST_UP) / up / OVER, (w * MOST_ACROSS) / 2 / held / OVER, (w * SWING) / 2 / swing) };
}
/** Half the width it needs standing and cheering, the same between the two, and its height. */
interface Reach {
  held: number;
  swing: number;
  up: number;
}
const reaches = new WeakMap<BuddyModule, Reach>();
const half = (e: Extent): number => Math.max(-e.left, e.right);
export function reachOf(m: BuddyModule): Reach {
  let r = reaches.get(m);
  if (!r) {
    const idle = buddyExtent(m, 'idle');
    const cheer = buddyExtent(m, 'cheer');
    const between = [0.2, 0.35, 0.5, 0.65, 0.8].map((u) => half(buddyExtent(m, 'cheer', 'idle', u)) * SQUASH);
    r = { held: Math.max(half(idle), half(cheer)), swing: Math.max(...between), up: -Math.min(idle.top, cheer.top) };
    reaches.set(m, r);
  }
  return r;
}

/** `t`: seconds since the shell opened; before that there is only a low light. */
export function paintHatched(ctx: Ctx, id: BuddyId, color: string, w: number, h: number, time: number, t: number, calm: boolean): void {
  const cx = w / 2;
  const cy = h / 2;
  // everything that shines is gone before the edge of the canvas
  const reach = Math.min(w, h) * 0.5;
  const lit = calm ? clamp01(t / 0.3) : easeOut(t / 0.35);
  if (lit > 0) {
    rays(ctx, cx, cy, reach, 10, calm ? 0 : time * 0.4, color, 0.42 * lit);
    glow(ctx, cx, cy, reach * 0.96, color, 0.7 * lit);
  }
  if (t <= 0) return;
  const m = buddyModule(id);
  const ready = !!m && buddyReady(m);
  const at = m ? standOn(m, w, h) : { y: h * 0.86, k: h * 0.0068 };
  const u = calm ? 1 : clamp01(t / JUMP);
  // out of the lower half of the shell, up, and down on its feet
  const pop = calm ? 1 : u < 0.6 ? 0.25 + (OVER - 0.25) * easeOut(u / 0.6) : OVER - (OVER - 1) * ((u - 0.6) / 0.4);
  const hop = calm ? 0 : Math.sin(u * Math.PI) * h * 0.07;
  ctx.save();
  ctx.globalAlpha = calm ? lit : clamp01(t / 0.08);
  ctx.translate(cx, at.y - hop);
  ctx.scale(pop, pop);
  if (ready) {
    ctx.scale(at.k, at.k);
    // it comes out with its arms up
    const cheer = calm ? 0 : t < 1.7 ? 1 : 1 - clamp01((t - 1.7) / 0.25);
    drawBuddyModule(ctx, m, 'cheer', 'idle', cheer, time, calm ? STILL : MOVING);
  } else {
    const form = Math.max(0, OLD_FORMS.findIndex((f) => f.id === id));
    const size = Math.min(h * 0.62, w * 0.7);
    if (!drawSprite(ctx, `buddy/${form}-idle`, 0, -size * 0.52, size * 1.1)) drawBuddyPreview(ctx, form, 0, -size * 0.52, size, time);
  }
  ctx.restore();
  if (!calm) flash(ctx, cx, cy, reach * 0.75, t);
}
const STILL = { still: true };
const MOVING = {};

// ---------- the egg ----------

/** Half the egg's height is 50 of its own units; its foot is at (0, 0). */
const TALL = 100;
/** The line it breaks along, from the left edge to the right. */
const BREAK: ReadonlyArray<readonly [number, number]> = [[-40, -46], [-30, -56], [-20, -43], [-9, -57], [2, -42], [13, -57], [23, -44], [32, -55], [40, -47]];
/** Cracks that run out from it, one after the other. */
const CRACKS: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  [[-9, -57], [-14, -68], [-6, -76], [-9, -86]], [[13, -57], [20, -66], [14, -77]], [[-20, -43], [-14, -32], [-21, -22]], [[2, -42], [8, -30], [3, -20]], [[23, -44], [28, -34]],
];

function shape(ctx: Ctx): void {
  ctx.beginPath();
  ctx.moveTo(0, -TALL);
  ctx.bezierCurveTo(22, -TALL, 38, -62, 38, -38);
  ctx.bezierCurveTo(38, -14, 21, 0, 0, 0);
  ctx.bezierCurveTo(-21, 0, -38, -14, -38, -38);
  ctx.bezierCurveTo(-38, -62, -22, -TALL, 0, -TALL);
  ctx.closePath();
}

export interface Spot {
  x: number;
  y: number;
  size: number;
}
export interface HatchEgg {
  /** Paints it at `age` seconds: `from` is the nest, `to` the place where the buddy will stand. */
  paint(ctx: Ctx, age: number, from: Spot, to: Spot): void;
}

export function createHatchEgg(id: BuddyId, calm: boolean): HatchEgg {
  const [light, mid, dark] = SHELL[getBuddy(id).rarity];
  let skin: CanvasGradient | null = null;

  const shell = (ctx: Ctx): void => {
    if (!skin) {
      skin = ctx.createRadialGradient(-13, -70, 2, 0, -46, 62);
      skin.addColorStop(0, '#ffffff');
      skin.addColorStop(0.2, light);
      skin.addColorStop(0.62, mid);
      skin.addColorStop(1, dark);
    }
    shape(ctx);
    ctx.fillStyle = skin;
    ctx.fill();
    ctx.fillStyle = dark;
    ctx.globalAlpha *= 0.4;
    ctx.beginPath();
    for (const [x, y, r] of SPOTS) {
      ctx.moveTo(x + r, y);
      ctx.ellipse(x, y, r, r * 0.86, 0, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.globalAlpha /= 0.4;
  };
  const edge = (ctx: Ctx): void => {
    shape(ctx);
    ctx.lineWidth = 4.5;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#2a130c';
    ctx.stroke();
  };
  /** One half: everything on its side of the break. */
  const piece = (ctx: Ctx, upper: boolean): void => {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(BREAK[0]![0] - 8, upper ? -TALL - 8 : 8);
    for (const [x, y] of BREAK) ctx.lineTo(x, y);
    ctx.lineTo(48, upper ? -TALL - 8 : 8);
    ctx.closePath();
    ctx.clip();
    shell(ctx);
    edge(ctx);
    ctx.beginPath();
    for (const [x, y] of BREAK) ctx.lineTo(x, y);
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#2a130c';
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.strokeStyle = light;
    ctx.stroke();
    ctx.restore();
  };

  return {
    paint(ctx, age, from, to) {
      if (calm) {
        const a = 1 - clamp01(age / CALM_OUT);
        if (a <= 0) return;
        ctx.save();
        ctx.globalAlpha = a;
        ctx.translate(to.x, to.y);
        ctx.scale(to.size / TALL, to.size / TALL);
        shell(ctx);
        edge(ctx);
        ctx.restore();
        return;
      }
      const gone = age - OUT;
      if (gone > PART) return;
      const u = clamp01(age / FLY);
      const e = u * u * (3 - 2 * u);
      const k = (from.size + (to.size - from.size) * e) / TALL;
      // two knocks from inside, the second harder
      const r = clamp01((age - FLY) / ROCK);
      const beat = r <= 0 || r >= 1 ? 0 : (r * 2) % 1;
      const sway = beat ? Math.sin(beat * Math.PI * 2) * (1 - beat * 0.5) * (r < 0.5 ? 0.13 : 0.2) : 0;
      const land = age > FLY ? Math.exp(-(age - FLY) * 14) : 0;
      ctx.save();
      ctx.translate(from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e - Math.sin(u * Math.PI) * to.size * 0.45);
      ctx.scale(k * (1 + land * 0.12), k * (1 - land * 0.12));
      ctx.rotate(sway + (1 - e) * -0.5);
      if (gone < 0) {
        shell(ctx);
        // the break runs round it, then the cracks leave it one by one
        const run = clamp01(r * 1.25) * (BREAK.length - 1);
        ctx.lineCap = ctx.lineJoin = 'round';
        const trace = (pts: ReadonlyArray<readonly [number, number]>, far: number): void => {
          if (far <= 0) return;
          ctx.beginPath();
          ctx.moveTo(pts[0]![0], pts[0]![1]);
          for (let i = 1; i < pts.length && far > i - 1; i++) {
            const part = Math.min(1, far - i + 1);
            const [ax, ay] = pts[i - 1]!;
            const [bx, by] = pts[i]!;
            ctx.lineTo(ax + (bx - ax) * part, ay + (by - ay) * part);
          }
          ctx.lineWidth = 6;
          ctx.strokeStyle = '#2a130c';
          ctx.stroke();
          ctx.lineWidth = 2.2;
          ctx.strokeStyle = '#fff3c4';
          ctx.stroke();
        };
        if (r > 0) {
          trace(BREAK, run);
          for (let i = 0; i < CRACKS.length; i++) trace(CRACKS[i]!, (r * 6 - i) * 1.5);
        }
        edge(ctx);
      } else {
        const p = gone / PART;
        ctx.globalAlpha = 1 - clamp01((p - 0.55) / 0.45);
        for (const upper of [true, false]) {
          ctx.save();
          // the cap is thrown up and to the side, the cup tips over the other way
          if (upper) {
            ctx.translate(-95 * p, -70 * p + 120 * p * p);
            ctx.translate(0, -70);
            ctx.rotate(-2.1 * p);
            ctx.translate(0, 70);
          } else {
            ctx.translate(70 * p, 8 * p);
            ctx.rotate(0.9 * p);
          }
          piece(ctx, upper);
          ctx.restore();
        }
      }
      ctx.restore();
    },
  };
}
const SPOTS: ReadonlyArray<readonly [number, number, number]> = [[-17, -30, 5], [16, -72, 4.5], [13, -22, 4], [-22, -58, 3.2], [24, -44, 3.4], [-4, -84, 2.8]];
