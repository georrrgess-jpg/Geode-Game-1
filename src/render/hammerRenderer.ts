/**
 * Hammer drawing: the eleven designs, the posed in-game hammer and the portrait used by
 * the shop and reveal cards. drawHammerPreview's signature is used by the HUD.
 */
import type { HammerVisual } from '../shared/types';
import { INK } from '../shared/theme';
import { glow, hash, inkStroke, poly, sparkle, TAU, type Ctx } from './fxMath';
import {
  cached, HANDLE_BOX, HEAD_Y, liveHandle, paintHandle, UNIT_LENGTH, type Box, type HammerDesign,
} from './hammerParts';
import { STANDARD_DESIGNS } from './hammerStandard';
import { SPECIAL_DESIGNS } from './hammerSpecial';
import { setTrailVisual } from './hammerSwing';

const DESIGNS: Record<HammerVisual, HammerDesign> = { ...STANDARD_DESIGNS, ...SPECIAL_DESIGNS };

export const hammerDesign = (visual: HammerVisual): HammerDesign => DESIGNS[visual] ?? DESIGNS.wood;

/** Head-local bounds of every static head. */
const HEAD_BOX: Box = [-56, -54, 112, 98];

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
    let x = Math.cos(a) * 32;
    let y = Math.sin(a) * 21;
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

function paintHammer(
  ctx: Ctx, visual: HammerVisual, pose: HammerPose, time: number, headY: number, portrait = false,
): void {
  const d = hammerDesign(visual);
  const s = pose.length / UNIT_LENGTH;
  if (!(s > 0)) return;
  const lw = Math.min(4.2, Math.max(1.7, 2.9 / s));
  const lwKey = (Math.round(lw * 4) / 4).toFixed(2);
  ctx.save();
  ctx.globalAlpha = pose.alpha ?? 1;
  ctx.translate(pose.x, pose.y);
  ctx.rotate(pose.angle);
  ctx.scale(s, s);
  ctx.lineJoin = 'round';

  if (d.aura) glow(ctx, 0, headY, 54 + Math.sin(time * 2.6) * 3, d.aura, 0.4);

  cached(ctx, `handle:${visual}:${lwKey}:${headY}`, HANDLE_BOX, (c) => paintHandle(c, d.handle, lw, headY));
  // a dangling tassel would poke out of a portrait's box
  liveHandle(ctx, portrait ? { ...d.handle, tassel: undefined } : d.handle, lw, time, headY);

  ctx.translate(0, headY);
  const sq = pose.squash;
  ctx.scale(sq, 1 / Math.sqrt(sq));
  if (pose.electric > 0.01) electricBack(ctx, d, lw, time, pose.electric);
  d.under?.(ctx, lw, time);
  cached(ctx, `head:${visual}:${lwKey}`, HEAD_BOX, (c) => d.head(c, lw));
  d.live?.(ctx, lw, time);
  if (pose.electric > 0.01) {
    // warm gold wash over the head
    ctx.save();
    ctx.beginPath();
    d.outline(ctx);
    ctx.clip();
    ctx.globalCompositeOperation = 'color';
    ctx.fillStyle = `rgba(255,196,0,${0.74 * pose.electric})`;
    ctx.fillRect(-60, -54, 120, 98);
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = `rgba(255,170,0,${0.34 * pose.electric})`;
    ctx.fillRect(-60, -54, 120, 98);
    ctx.restore();
    bolts(ctx, time, pose.electric);
  }
  ctx.restore();
}

/** Draw a hammer with its grip at pose.x/y (the in-game hammer). */
export function drawHammer(ctx: Ctx, visual: HammerVisual, pose: HammerPose, time: number): void {
  setTrailVisual(visual);
  paintHammer(ctx, visual, pose, time, HEAD_Y);
}

/** Portraits use a shorter haft so the head is the hero. */
const PORTRAIT_HEAD_Y = -64;
const PORTRAIT_TILT = -0.62;

function backdrop(ctx: Ctx, d: HammerDesign, size: number, time: number): void {
  const r = size * 0.5;
  if (d.grade === 0) {
    glow(ctx, 0, 0, r, d.accent, 0.3);
    return;
  }
  glow(ctx, 0, 0, r, d.accent, d.grade === 2 ? 0.6 : 0.45);
  if (d.grade === 2) {
    ctx.save();
    ctx.rotate(time * 0.25);
    ctx.globalAlpha *= 0.2;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    for (let i = 0; i < 9; i++) {
      const a = (i * TAU) / 9;
      poly(ctx, [0, 0, Math.cos(a - 0.1) * r, Math.sin(a - 0.1) * r, Math.cos(a + 0.1) * r, Math.sin(a + 0.1) * r]);
    }
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.82, 0, TAU);
    ctx.globalAlpha *= 0.35;
    inkStroke(ctx, Math.max(0.8, size * 0.008), d.accent);
    ctx.globalAlpha /= 0.35;
  }
}

/** Portrait of a hammer centred at (x, y) inside a size x size box. */
export function drawHammerPreview(
  ctx: CanvasRenderingContext2D, visual: HammerVisual, x: number, y: number, size: number, time: number,
): void {
  if (!(size > 0)) return;
  const d = hammerDesign(visual);
  const s = size / 137;
  const angle = PORTRAIT_TILT + Math.sin(time * 1.6) * 0.045;
  const bob = Math.sin(time * 2.1) * size * 0.012 + size * 0.02;
  ctx.save();
  ctx.translate(x, y);
  backdrop(ctx, d, size, time);
  // put a point just below the head centre at the middle of the box
  const reach = -PORTRAIT_HEAD_Y * 0.8;
  paintHammer(
    ctx, visual,
    {
      x: -reach * Math.sin(angle) * s + size * 0.025,
      y: reach * Math.cos(angle) * s + bob,
      angle, length: UNIT_LENGTH * s, squash: 1, electric: 0,
    },
    time, PORTRAIT_HEAD_Y, true,
  );
  if (d.grade === 2) {
    for (let i = 0; i < 3; i++) {
      const p = Math.max(0, Math.sin(time * 1.9 + i * 2.2) - 0.5) / 0.5;
      sparkle(ctx, [-0.36, 0.34, 0.26][i]! * size, [0.2, -0.3, 0.3][i]! * size, p * size * 0.055, '#FFFFFF');
    }
  }
  ctx.restore();
}
