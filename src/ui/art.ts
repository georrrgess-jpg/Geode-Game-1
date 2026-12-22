/** Canvas painters shared by the menus and reward sequences. */
import { INK } from '../shared/theme';
import { reducedMotion } from './dom';

type Ctx = CanvasRenderingContext2D;

export const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
export const easeOut = (k: number): number => 1 - Math.pow(1 - clamp01(k), 3);
export const easeOutBack = (k: number): number => {
  const t = clamp01(k) - 1;
  return 1 + 2.7 * t * t * t + 1.7 * t * t;
};
export const spring = (t: number): number => (t <= 0 ? 0 : 1 - Math.exp(-7 * t) * Math.cos(13 * t));

export function sparkle(ctx: Ctx, x: number, y: number, r: number, color: string, rot = 0): void {
  if (r <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(r * 0.14, -r * 0.14, r, 0);
  ctx.quadraticCurveTo(r * 0.14, r * 0.14, 0, r);
  ctx.quadraticCurveTo(-r * 0.14, r * 0.14, -r, 0);
  ctx.quadraticCurveTo(-r * 0.14, -r * 0.14, 0, -r);
  ctx.fill();
  ctx.restore();
}

export function glow(ctx: Ctx, x: number, y: number, r: number, color: string, alpha: number): void {
  if (alpha <= 0 || r <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.save();
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function rays(ctx: Ctx, x: number, y: number, r: number, n: number, rot: number, color: string, alpha: number): void {
  if (r <= 1) return;
  const g = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * Math.PI * 2;
    const half = (Math.PI / n) * 0.46;
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a - half) * r, y + Math.sin(a - half) * r);
    ctx.lineTo(x + Math.cos(a + half) * r, y + Math.sin(a + half) * r);
    ctx.closePath();
  }
  ctx.fill();
  ctx.restore();
}

export function flash(ctx: Ctx, x: number, y: number, r: number, since: number): void {
  if (since < 0 || since > 0.4) return;
  glow(ctx, x, y, r * (0.5 + since * 2), '#FFFFFF', 1 - since / 0.4);
}

export function pedestalBase(ctx: Ctx, x: number, y: number, rx: number): void {
  const ry = rx * 0.3;
  ctx.save();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = INK;
  const disc = (dy: number, fill: string): void => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.ellipse(x, y + dy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  };
  disc(ry * 0.9, '#8A5A12');
  disc(ry * 0.35, '#D99A2B');
  disc(0, '#3A2A58');
  ctx.strokeStyle = 'rgba(255,226,150,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(x, y, rx * 0.76, ry * 0.72, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** A stage spotlight falling from above onto (x, floorY). */
export function spotlight(ctx: Ctx, w: number, x: number, floorY: number, spread: number, color: string, time: number): void {
  const sway = reducedMotion() ? 0 : Math.sin(time * 0.7) * spread * 0.06;
  const beam = ctx.createLinearGradient(0, 0, 0, floorY);
  beam.addColorStop(0, 'rgba(255,246,214,0.5)');
  beam.addColorStop(1, 'rgba(255,246,214,0.04)');
  ctx.save();
  for (const [wide, alpha] of [[1, 0.55], [0.6, 0.65]] as const) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.035, -2);
    ctx.lineTo(x + w * 0.035, -2);
    ctx.lineTo(x + spread * wide + sway, floorY);
    ctx.lineTo(x - spread * wide + sway, floorY);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  ctx.save();
  ctx.translate(x + sway, floorY);
  ctx.scale(1, 0.26);
  glow(ctx, 0, 0, spread * 1.15, color, 0.8);
  glow(ctx, 0, 0, spread * 0.7, '#FFF6D6', 0.75);
  ctx.restore();
  ctx.save();
  for (let i = 0; i < 9; i++) {
    const p = (time * (0.06 + (i % 3) * 0.02) + i * 0.137) % 1;
    const px = x + Math.sin(i * 2.3 + time * 0.5) * spread * 0.8 * p;
    sparkle(ctx, px, floorY * (1 - p), 2 + (i % 3), `rgba(255,248,220,${(Math.sin(p * Math.PI) * 0.8).toFixed(2)})`);
  }
  ctx.restore();
}

export function coin(ctx: Ctx, x: number, y: number, r: number, squash = 1): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(squash, 1);
  ctx.fillStyle = '#FFC93C';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#E8930C';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.58, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#FFF3C4';
  ctx.beginPath();
  ctx.arc(-r * 0.35, -r * 0.38, r * 0.17, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export interface ChestPose {
  /** Seconds since the chest appeared. */
  age: number;
  /** Seconds since it burst open, or -1 while closed. */
  since: number;
  /** 0..1 violence of the shake while it builds up; null = idle hop. */
  shake: number | null;
  fountain?: boolean;
}

/** The treasure chest, centred in a w x h box. */
export function paintChest(ctx: Ctx, w: number, h: number, pose: ChestPose): void {
  const { age, since, shake } = pose;
  const s = Math.min(w / 190, h / 160);
  ctx.save();
  ctx.translate(w / 2, h / 2 + 10 * s);
  ctx.scale(s, s);
  const cycle = age % 2.2;
  const hop = since < 0 && shake === null && cycle < 0.5 ? Math.sin((cycle / 0.5) * Math.PI) : 0;
  const peek = since >= 0 ? Math.min(1, since / 0.18) : shake !== null ? shake * 0.16 : hop * 0.22;

  if (since >= 0) rays(ctx, 0, -8, 80 * easeOut(since / 0.35), 12, age * 0.5, '#FFE28A', 0.95);
  glow(ctx, 0, -8, 70 + peek * 9, '#FFE078', 0.4 + peek * 0.5);

  ctx.fillStyle = 'rgba(10,6,24,0.45)';
  ctx.beginPath();
  ctx.ellipse(0, 58, 74 - hop * 6, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  const jitter = shake !== null && since < 0 && !reducedMotion() ? shake : 0;
  ctx.translate(Math.sin(age * 61) * jitter * 5, -hop * 10 - Math.abs(Math.sin(age * 27)) * jitter * 5);
  ctx.rotate(hop * Math.sin(age * 34) * 0.04 + Math.sin(age * 47) * jitter * 0.07);
  ctx.lineJoin = 'round';

  for (let i = 0; i < 11; i++) coin(ctx, -48 + i * 9.6, -8 - Math.sin((i / 10) * Math.PI) * 14 - (i % 3) * 3, 10);

  const wood = ctx.createLinearGradient(0, -4, 0, 54);
  wood.addColorStop(0, '#C9813F');
  wood.addColorStop(1, '#7A441C');
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.5;
  ctx.fillStyle = wood;
  ctx.beginPath();
  ctx.roundRect(-62, -4, 124, 58, [4, 4, 14, 14]);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#5E3214';
  ctx.lineWidth = 2;
  for (const y of [17, 35]) {
    ctx.beginPath();
    ctx.moveTo(-60, y);
    ctx.lineTo(60, y);
    ctx.stroke();
  }
  const brass = ctx.createLinearGradient(0, -6, 0, 56);
  brass.addColorStop(0, '#FFE58A');
  brass.addColorStop(1, '#C8861A');
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.fillStyle = brass;
  for (const x of [-46, 34]) {
    ctx.beginPath();
    ctx.rect(x, -4, 12, 58);
    ctx.fill();
    ctx.stroke();
  }

  ctx.save();
  ctx.translate(0, -6 - (since >= 0 ? peek * 42 : peek * 34));
  ctx.scale(1, since >= 0 ? 1 - peek * 0.4 : 1);
  ctx.lineWidth = 3.5;
  ctx.fillStyle = wood;
  ctx.beginPath();
  ctx.moveTo(-66, 2);
  ctx.quadraticCurveTo(-64, -40, -30, -42);
  ctx.lineTo(30, -42);
  ctx.quadraticCurveTo(64, -40, 66, 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,230,180,0.3)';
  ctx.beginPath();
  ctx.ellipse(-26, -30, 26, 7, -0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = brass;
  ctx.lineWidth = 3;
  for (const x of [-46, 34]) {
    ctx.beginPath();
    ctx.rect(x, -41, 12, 43);
    ctx.fill();
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.roundRect(-67, -3, 134, 9, 3);
  ctx.fill();
  ctx.stroke();
  if (since < 0) {
    ctx.beginPath();
    ctx.roundRect(-13, -6, 26, 28, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(0, 5, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-2, 6, 4, 9);
  }
  ctx.restore();

  if (since >= 0 && pose.fountain && !reducedMotion()) {
    for (let i = 0; i < 22; i++) {
      const t = since - (i % 8) * 0.03;
      if (t < 0 || t > 1.4) continue;
      const vx = ((i * 47) % 23) / 23 - 0.5;
      const vy = 190 + ((i * 31) % 90);
      coin(ctx, vx * 300 * t, -14 - vy * t + 320 * t * t, 8, Math.abs(Math.cos(t * 14 + i)) * 0.8 + 0.2);
    }
  }

  for (let i = 0; i < 5; i++) {
    const p = (age * 0.7 + i * 0.21) % 1;
    const x = [-84, 78, -60, 66, 6][i]!;
    const y = [-30, -38, 24, 30, -66][i]!;
    sparkle(ctx, x, y, Math.sin(p * Math.PI) * 8, '#FFFDF0');
  }
  ctx.restore();
}
