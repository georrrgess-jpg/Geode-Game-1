/** Canvas painters and picture helpers shared by the menus and reward sequences. */
import { hasSprite, spriteArrived, spriteUrl } from '../render/sprites';
import { INK } from '../shared/theme';
import { el, reducedMotion } from './dom';
import { eggPicture } from './egg';
import { geodeIcon, hammersIcon } from './icons';

type Ctx = CanvasRenderingContext2D;

function pictureOf(url: string, cls: string): HTMLImageElement {
  const img = el('img', cls);
  img.src = url;
  img.alt = '';
  img.draggable = false;
  img.decoding = 'async';
  return img;
}

/** The fallback that waits for a picture gives way to it as soon as its pack is here. */
function giveWay(node: Element, name: string): void {
  void spriteArrived(name).then((url) => {
    if (url) node.replaceWith(pictureOf(url, node.className));
  });
}

/** A rendered sprite as an <img>, or the fallback markup until it has arrived (for good, if there is none). */
export function spriteImg(name: string, cls: string, fallback = ''): HTMLElement {
  const url = spriteUrl(name);
  if (url) return pictureOf(url, cls);
  const node = el('span', cls, fallback);
  if (hasSprite(name)) giveWay(node, name);
  return node;
}

/** The same as markup, for screens that are written as text. Put it on the page in the same breath. */
export function spriteHtml(name: string, cls: string, fallback = ''): string {
  const url = spriteUrl(name);
  if (url) return `<img class="${cls}" alt="" draggable="false" src="${url}">`;
  if (hasSprite(name)) {
    queueMicrotask(() => {
      for (const node of document.querySelectorAll(`[data-awaits="${name}"]`)) {
        node.removeAttribute('data-awaits');
        giveWay(node, name);
      }
    });
  }
  return `<span class="${cls}" data-awaits="${name}">${fallback}</span>`;
}

/** Pip's egg is the one that lies in the nest on the bench: the same shell wherever it is spoken of. */
export const PIP_EGG = 'nest/egg_common';
/** An egg nobody has laid yet, as the road and the places promise it. */
export const PLACE_EGG = 'land/road_egg';
/** The bench of an era, for every place that names it as a prize. */
export const benchArt = (era: number): string => [`land/road_bench${era}`, 'land/road_bench'].find(hasSprite) ?? '';
export const pipEggIcon = (): string => spriteHtml(PIP_EGG, 'ico', eggPicture('COMMON', 'ico'));
export const placeEggIcon = (): string => spriteHtml(PLACE_EGG, 'ico', eggPicture('COMMON', 'ico'));
/** Gold Fever is a run of golden rocks, and that is its picture. The flame belongs to the streak. */
export function goldRockIcon(cls = ''): string {
  return spriteHtml('geode/1-golden', `ico is-gold-rock ${cls}`.trim(), geodeIcon());
}
export const standIcon = (): string => spriteHtml('hammer/shop_stand', 'ico is-stand', hammersIcon());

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
  disc(0, '#0F4247');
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
  /** The lid has cracked and light is spilling out. */
  ajar?: boolean;
  fountain?: boolean;
  /** Below 1 leaves room round the chest for the light and the coins to fly. */
  room?: number;
}

export function jewel(ctx: Ctx, x: number, y: number, r: number, color: string, rot = 0): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  const path = (k: number): void => {
    ctx.beginPath();
    ctx.moveTo(0, -r * k);
    ctx.lineTo(r * 0.78 * k, -r * 0.2 * k);
    ctx.lineTo(0, r * k);
    ctx.lineTo(-r * 0.78 * k, -r * 0.2 * k);
    ctx.closePath();
  };
  path(1);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  path(0.45);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.fill();
  ctx.restore();
}

