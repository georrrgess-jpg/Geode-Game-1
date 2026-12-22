/**
 * Shared rig for the auto-chisel buddies. Design space: feet centre at (0,0), the buddy is
 * about 100 units tall and faces +x.
 */
import { INK } from '../shared/theme';
import { disc, glow, inkStroke, lerp, sparkle, TAU, type Ctx } from './fxMath';
import { cached, type Box } from './hammerParts';

export type Mood = 'open' | 'blink' | 'focus' | 'happy';

export interface Rig {
  t: number;
  lw: number;
  slot: number; // 0 main, 1 and 2 helpers
  mood: Mood;
  /** Pupil offset, -1..1. */
  look: number;
  /** 0..1 pull-back before a strike. */
  wind: number;
  /** 0..1 arm extension of a strike that just landed. */
  hit: number;
  /** 0..1 arms-up celebration. */
  cheer: number;
  /** 0..1 toward the next strike. */
  charge: number;
  breathe: number;
  /** True for a brief moment after contact. */
  contact: number;
}

export interface FormDef {
  /** Head top, where helper accessories sit. */
  crest: readonly [number, number];
  /** Height the form hovers above the bench. */
  hover(t: number): number;
  /** Half width of the contact shadow. */
  shadow: number;
  draw(ctx: Ctx, rig: Rig): void;
}

export const TOOL_BOX: Box = [-16, -20, 62, 40];

export interface ArmStyle {
  sx: number;
  sy: number;
  width: number;
  color: string;
  hand: string;
  handR: number;
  toolKey: string;
  /** Distance from the grip to the tool's tip. */
  tip: number;
  glow: string;
  tool(c: Ctx, lw: number): void;
}

/** The tool arm posed by the rig: arm, tool, hand and tip effects. */
export function toolArm(ctx: Ctx, r: Rig, a: ArmStyle): void {
  let hx = a.sx + 13 + Math.sin(r.t * 2.4) * 0.8;
  let hy = a.sy + 8 + r.breathe * 0.8;
  let ang = -0.34 + Math.sin(r.t * 2.4 + 1) * 0.04;
  const to = (k: number, x: number, y: number, g: number): void => {
    hx = lerp(hx, x, k);
    hy = lerp(hy, y, k);
    ang = lerp(ang, g, k);
  };
  to(r.wind, a.sx + 14, a.sy - 7, -1.2);
  to(r.hit, a.sx + 22, a.sy + 5, 0.1);
  to(r.cheer, a.sx + 15, a.sy - 18, -1.4);
  if (r.wind > 0.8) {
    hx += Math.sin(r.t * 55) * 1.1 * r.wind;
    hy += Math.cos(r.t * 47) * 0.8 * r.wind;
  }

  // two-part arm with a soft elbow
  ctx.beginPath();
  ctx.moveTo(a.sx, a.sy);
  ctx.quadraticCurveTo((a.sx + hx) / 2 - 2, Math.max(a.sy, hy) + 9 - r.hit * 6, hx, hy);
  inkStroke(ctx, a.width + r.lw * 2);
  inkStroke(ctx, a.width, a.color);
  disc(ctx, a.sx, a.sy, a.width * 0.62, a.color);
  ctx.beginPath();
  ctx.arc(a.sx, a.sy, a.width * 0.62, 0, TAU);
  inkStroke(ctx, r.lw * 0.7);

  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(ang);
  if (r.wind > 0.15) glow(ctx, a.tip, 0, 9 + r.wind * 11 + Math.sin(r.t * 18) * 2, a.glow, r.wind * 0.95);
  cached(ctx, `tool:${a.toolKey}:${r.lw.toFixed(1)}`, TOOL_BOX, (c) => a.tool(c, r.lw));
  disc(ctx, 0, 0, a.handR, a.hand);
  ctx.beginPath();
  ctx.arc(0, 0, a.handR, 0, TAU);
  inkStroke(ctx, r.lw);
  disc(ctx, -a.handR * 0.3, -a.handR * 0.35, a.handR * 0.28, 'rgba(255,255,255,0.65)');
  if (r.wind > 0.55) sparkle(ctx, a.tip, 0, 4 + r.wind * 5, '#FFFFFF', r.t * 4);
  if (r.contact > 0) {
    const k = r.contact;
    sparkle(ctx, a.tip + 2, 0, 22 * k, '#FFF4A8', 0.2);
    sparkle(ctx, a.tip + 2, 0, 12 * k, '#FFFFFF', 0.9);
    for (let i = 0; i < 6; i++) {
      const g = -1.7 + i * 0.68;
      const d = 8 + (1 - k) * 22;
      ctx.beginPath();
      ctx.moveTo(a.tip + Math.cos(g) * d, Math.sin(g) * d);
      ctx.lineTo(a.tip + Math.cos(g) * (d + 7 * k), Math.sin(g) * (d + 7 * k));
      inkStroke(ctx, 2.6 * k + 0.5, i % 2 ? '#FFD23F' : '#FFFFFF');
    }
  }
  ctx.restore();
}

/** A big glossy cartoon eye. */
export function eye(
  ctx: Ctx, r: Rig, x: number, y: number, rx: number, ry: number, iris: string, lid: string, side: -1 | 1,
): void {
  if (r.mood === 'happy') {
    ctx.beginPath();
    ctx.moveTo(x - rx, y + ry * 0.3);
    ctx.quadraticCurveTo(x, y - ry * 0.95, x + rx, y + ry * 0.3);
    inkStroke(ctx, r.lw * 1.35);
    return;
  }
  if (r.mood === 'blink') {
    ctx.beginPath();
    ctx.moveTo(x - rx, y);
    ctx.quadraticCurveTo(x, y + ry * 0.55, x + rx, y);
    inkStroke(ctx, r.lw * 1.2);
    return;
  }
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.save();
  ctx.clip();
  const px = x + rx * 0.2 + r.look * rx * 0.18;
  const py = y + ry * 0.1;
  ctx.fillStyle = iris;
  ctx.beginPath();
  ctx.ellipse(px, py, rx * 0.76, ry * 0.76, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.ellipse(px, py, rx * 0.46, ry * 0.5, 0, 0, TAU);
  ctx.fill();
  disc(ctx, px - rx * 0.28, py - ry * 0.34, rx * 0.3, '#FFFFFF');
  disc(ctx, px + rx * 0.3, py + ry * 0.3, rx * 0.14, '#FFFFFF');
  if (r.mood === 'focus') {
    // determined brow cutting across the top
    ctx.fillStyle = lid;
    ctx.beginPath();
    ctx.moveTo(x - rx - 2, y - ry - 2);
    ctx.lineTo(x + rx + 2, y - ry - 2);
    ctx.lineTo(x + rx + 2, y - ry * (side < 0 ? 0.05 : 0.6));
    ctx.lineTo(x - rx - 2, y - ry * (side < 0 ? 0.6 : 0.05));
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + rx + 2, y - ry * (side < 0 ? 0.05 : 0.6));
    ctx.lineTo(x - rx - 2, y - ry * (side < 0 ? 0.6 : 0.05));
    inkStroke(ctx, r.lw);
  }
  ctx.restore();
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  inkStroke(ctx, r.lw * 0.9);
}

/** Glowing screen or visor eyes. */
export function ledEye(ctx: Ctx, r: Rig, x: number, y: number, s: number, color: string, side: -1 | 1): void {
  ctx.globalAlpha *= 0.4;
  disc(ctx, x, y, s * 1.5, color);
  ctx.globalAlpha /= 0.4;
  if (r.mood === 'happy') {
    ctx.beginPath();
    ctx.moveTo(x - s, y + s * 0.45);
    ctx.lineTo(x, y - s * 0.65);
    ctx.lineTo(x + s, y + s * 0.45);
    inkStroke(ctx, s * 0.62, color);
    return;
  }
  if (r.mood === 'blink') {
    ctx.beginPath();
    ctx.moveTo(x - s, y);
    ctx.lineTo(x + s, y);
    inkStroke(ctx, s * 0.5, color);
    return;
  }
  const squint = r.mood === 'focus';
  ctx.fillStyle = color;
  ctx.beginPath();
  if (squint) {
    ctx.moveTo(x - s, y - s * (side < 0 ? 0.7 : 0.05));
    ctx.lineTo(x + s, y - s * (side < 0 ? 0.05 : 0.7));
    ctx.quadraticCurveTo(x + s, y + s, x, y + s);
    ctx.quadraticCurveTo(x - s, y + s, x - s, y - s * (side < 0 ? 0.7 : 0.05));
  } else {
    ctx.ellipse(x, y, s * 0.82, s * 1.12, 0, 0, TAU);
  }
  ctx.fill();
  disc(ctx, x - s * 0.22 + r.look * s * 0.2, y - (squint ? -s * 0.1 : s * 0.42), s * 0.32, '#FFFFFF');
}

export function mouth(ctx: Ctx, r: Rig, x: number, y: number, w: number): void {
  if (r.mood === 'happy') {
    ctx.beginPath();
    ctx.moveTo(x - w, y - 1);
    ctx.quadraticCurveTo(x, y + w * 1.7, x + w, y - 1);
    ctx.closePath();
    ctx.fillStyle = '#7A1E33';
    ctx.fill();
    inkStroke(ctx, r.lw * 0.8);
    disc(ctx, x, y + w * 0.42, w * 0.34, '#FF7A8A');
    return;
  }
  ctx.beginPath();
  if (r.mood === 'focus') {
    ctx.moveTo(x - w * 0.8, y + 1);
    ctx.lineTo(x + w * 0.8, y - 0.5);
  } else {
    ctx.moveTo(x - w, y - 0.5);
    ctx.quadraticCurveTo(x, y + w * 0.9, x + w, y - 0.5);
  }
  inkStroke(ctx, r.lw * 0.85);
}

export function cheeks(ctx: Ctx, x1: number, x2: number, y: number): void {
  ctx.fillStyle = 'rgba(240,80,100,0.45)';
  ctx.beginPath();
  ctx.ellipse(x1, y, 4.6, 2.7, 0, 0, TAU);
  ctx.ellipse(x2, y, 4.6, 2.7, 0, 0, TAU);
  ctx.fill();
}
