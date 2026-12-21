/**
 * Hammer drawing: the eleven designs, the posed in-game hammer and the portrait used by
 * the shop and reveal cards. drawHammerPreview's signature is used by the HUD.
 */
import type { HammerVisual } from '../shared/types';
import { INK } from '../shared/theme';
import { glow, hash, sparkle, type Ctx } from './fxMath';
import { drawHandle, HEAD_Y, UNIT_LENGTH, type HammerDesign } from './hammerParts';
import { STANDARD_DESIGNS } from './hammerStandard';
import { SPECIAL_DESIGNS } from './hammerSpecial';

const DESIGNS: Record<HammerVisual, HammerDesign> = { ...STANDARD_DESIGNS, ...SPECIAL_DESIGNS };

export const hammerDesign = (visual: HammerVisual): HammerDesign => DESIGNS[visual] ?? DESIGNS.wood;

export interface HammerPose {
  x: number; // grip position, CSS px
  y: number;
  angle: number; // 0 = upright, negative tilts the head left
  length: number;
  /** Head squash along the strike axis: > 1 stretched, < 1 squashed. */
  squash: number;
  /** 0..1 electric-gold charge (streak >= 5). */
  electric: number;
  alpha?: number;
}

function electricBack(ctx: Ctx, d: HammerDesign, lw: number, time: number, k: number): void {
  const flick = 0.85 + 0.15 * Math.sin(time * 23);
  glow(ctx, 0, 0, 66 * flick, '#FFD21F', 0.8 * k);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.beginPath();
  d.outline(ctx);
  ctx.strokeStyle = `rgba(255,186,20,${0.75 * k})`;
  ctx.lineWidth = lw * 5.2 * flick;
  ctx.stroke();
  ctx.strokeStyle = `rgba(255,248,180,${0.95 * k})`;
  ctx.lineWidth = lw * 2.8;
  ctx.stroke();
  ctx.restore();
}

function bolts(ctx: Ctx, time: number, k: number): void {
  const frame = Math.floor(time * 14);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < 4; i++) {
    const seed = frame * 7 + i * 31;
    const a = hash(seed) * Math.PI * 2;
    let x = Math.cos(a) * 30;
    let y = Math.sin(a) * 19;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let j = 1; j <= 3; j++) {
      x += Math.cos(a) * 7 + (hash(seed + j) - 0.5) * 14;
      y += Math.sin(a) * 7 + (hash(seed + j * 5) - 0.5) * 14;
      ctx.lineTo(x, y);
    }
    ctx.globalAlpha = k;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.4;
    ctx.stroke();
    ctx.strokeStyle = '#FFE234';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    if (i < 2) sparkle(ctx, x, y, 5, '#FFF7B0');
  }
  ctx.globalAlpha = 1;
}

/** Draw a hammer with its grip at pose.x/y. */
export function drawHammer(ctx: Ctx, visual: HammerVisual, pose: HammerPose, time: number): void {
  const d = hammerDesign(visual);
  const s = pose.length / UNIT_LENGTH;
  if (!(s > 0)) return;
  const lw = Math.min(4.2, Math.max(1.7, 2.9 / s));
  ctx.save();
  ctx.globalAlpha = pose.alpha ?? 1;
  ctx.translate(pose.x, pose.y);
  ctx.rotate(pose.angle);
  ctx.scale(s, s);
  ctx.lineJoin = 'round';

  if (d.aura) glow(ctx, 0, HEAD_Y, 52 + Math.sin(time * 2.6) * 3, d.aura, 0.34);

  drawHandle(ctx, d.handle, lw, time);

  ctx.translate(0, HEAD_Y);
  const sq = pose.squash;
  ctx.scale(sq, 1 / Math.sqrt(sq));
  if (pose.electric > 0.01) electricBack(ctx, d, lw, time, pose.electric);
  d.behind?.(ctx, lw, time);
  d.head(ctx, lw, time);
  if (pose.electric > 0.01) {
    // warm gold wash over the head
    ctx.save();
    ctx.beginPath();
    d.outline(ctx);
    ctx.clip();
    ctx.globalCompositeOperation = 'color';
    ctx.fillStyle = `rgba(255,196,0,${0.74 * pose.electric})`;
    ctx.fillRect(-60, -40, 120, 80);
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = `rgba(255,170,0,${0.34 * pose.electric})`;
    ctx.fillRect(-60, -40, 120, 80);
    ctx.restore();
  }
  d.front?.(ctx, lw, time);
  if (pose.electric > 0.01) bolts(ctx, time, pose.electric);
  ctx.restore();
}

/** Portrait of a hammer centred at (x, y) inside a size x size box. */
export function drawHammerPreview(
  ctx: CanvasRenderingContext2D, visual: HammerVisual, x: number, y: number, size: number, time: number,
): void {
  const s = size / 137;
  const angle = -0.6 + Math.sin(time * 1.6) * 0.05;
  const c = Math.cos(angle);
  const sn = Math.sin(angle);
  // Centre of the tilted silhouette in design space is about (-10,-6) from local (0,-50).
  const cx = x + 10 * s;
  const cy = y + 6 * s + Math.sin(time * 2.1) * size * 0.012;
  drawHammer(
    ctx, visual,
    { x: cx - 50 * sn * s, y: cy + 50 * c * s, angle, length: UNIT_LENGTH * s, squash: 1, electric: 0 },
    time,
  );
}
