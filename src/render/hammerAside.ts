/**
 * A worn skin beside a find: while a crystal of Rare or better stands in the dark, the hammer goes into the dark too,
 * smaller and a little aside, so that the eye stays with the crystal. It is painted on a canvas of its own, which is
 * darkened; once it is all the way aside that picture stands still, and a frame only copies it.
 */
import { drawStageHammer } from '../vault/skinArt';
import type { HammerVisual, Layout } from '../shared/types';
import type { Stage } from '../shared/layout';
import type { HammerPose } from './hammerRenderer';
import { clamp, type Ctx } from './fxMath';
import { makeCanvas } from './geodeUtil';

const SECONDS = 0.2;
const DARK = 0.55;
const SMALLER = 0.15;
const ASIDE = 24;

let pic: HTMLCanvasElement | null = null;
let k = 0;
let still = false;
let last = 0;

/** What the picture shows of the stage: from left of the head to the right edge, where a wide head folds as it does on the stage. */
const box = (stage: Stage, layout: Layout): { x: number; y: number; w: number; h: number } => {
  const { pivot, length } = stage.hammer;
  const x = Math.floor(pivot.x - length * 1.35);
  const y = Math.floor(stage.benchY - length * 1.85);
  return { x, y, w: layout.width - x, h: Math.ceil(stage.benchY + length * 0.3 - y) };
};

/** The canvas, made on a quiet bench: a break makes none. */
export function readyAside(stage: Stage, layout: Layout): HTMLCanvasElement {
  const b = box(stage, layout);
  const w = Math.round(b.w * layout.dpr);
  const h = Math.round(b.h * layout.dpr);
  if (!pic) pic = makeCanvas(w, h);
  else if (pic.width !== w || pic.height !== h) {
    pic.width = w;
    pic.height = h;
    still = false;
  }
  return pic;
}

/** Moves it on by a frame. True while the hammer is not simply in the hand, and drawAside() is to draw it. */
export function stepAside(want: boolean, swinging: boolean, time: number, calm: boolean): boolean {
  const dt = clamp(time - last, 0, 0.1);
  last = time;
  if (swinging) k = 0;
  else k = calm ? +want : clamp(k + (want ? dt : -dt) / SECONDS, 0, 1);
  if (k < 1) still = false;
  return k > 0;
}

export function drawAside(ctx: Ctx, visual: HammerVisual, pose: HammerPose, time: number, stage: Stage, layout: Layout): void {
  const img = readyAside(stage, layout);
  const b = box(stage, layout);
  const g = img.getContext('2d');
  if (!g) return;
  const by = k * k * (3 - 2 * k);
  if (!still) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, img.width, img.height);
    g.setTransform(layout.dpr, 0, 0, layout.dpr, -b.x * layout.dpr, -b.y * layout.dpr);
    drawStageHammer(g, visual, { ...pose, electric: 0, alpha: 1 }, time, true);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = '#140a12';
    g.globalAlpha = DARK * by;
    g.fillRect(0, 0, img.width, img.height);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    still = k === 1;
  }
  const size = 1 - SMALLER * by;
  ctx.save();
  ctx.globalAlpha *= pose.alpha ?? 1;
  ctx.translate(pose.x + ASIDE * by, pose.y);
  ctx.scale(size, size);
  ctx.drawImage(img, b.x - pose.x, b.y - pose.y, b.w, b.h);
  ctx.restore();
}
