/**
 * Everything that flies: the hammer swinging at one block, chips, dust, sparks, finds popping out and
 * flying to the haul, and the words that go with them. One canvas over the screen, drawn only while
 * something is moving.
 */
import { sprite } from '../render/sprites';
import { FONT_DISPLAY } from '../shared/theme';
import type { HammerVisual } from '../shared/types';
import { reducedMotion } from '../ui/dom';
import { drawSkinImpact, drawStageHammer } from '../vault/skinArt';
import { VEIN_COLORS, VEIN_CRYSTALS } from './uiArt';

export interface Spot {
  x: number;
  y: number;
}

export interface Fx {
  canvas: HTMLCanvasElement;
  resize(width: number, height: number): void;
  update(dt: number): void;
  clear(): void;
  /** The hammer comes down on a block; the blow lands IMPACT seconds later. */
  swing(at: Spot, size: number, visual: HammerVisual, fromLeft: boolean, hard: boolean): void;
  /** Bits of this mood's earth (0), stone (1) or hard rock (2) fly off. */
  chips(at: Spot, mood: string, kind: number, count: number, power: number, size: number): void;
  /** The block comes apart by what it is made of: earth crumbles, stone splits, hard rock splinters. */
  crumble(at: Spot, mood: string, kind: number, size: number, power: number): void;
  /** The block's own picture (cracks and all) breaks along jagged lines; its pieces lift, turn and drop. */
  shatter(at: Spot, tile: string, crack: string, size: number, power: number, few: boolean): void;
  /** A low cloud that rolls out along the ground, both ways. */
  roll(at: Spot, color: string, count: number, wide: number, size: number): void;
  /** Splinters of a vein's crystal, ringing away from it. */
  splinters(at: Spot, tint: number, count: number, power: number, size: number): void;
  /** Make the glows of these colours ahead of time, one a frame, and the white flash of this hammer, so no blow has to. */
  warm(colors: readonly string[], hammer: HammerVisual): void;
  /** The white star of a blow, for two or three frames. */
  star(at: Spot, size: number, color: string): void;
  /** Dynamite: fire that opens and tears into smoke, over what it scorched. */
  blast(at: Spot, size: number): void;
  /** A damage number jumps out of the block that was hit; several can be up at once. */
  number(at: Spot, text: string, size: number, color: string): void;
  /** Rings and light closing in on a spot: something is about to happen there. */
  /** What a swing cost, said once under its counter; the next one takes its place. */
  price(at: Spot, text: string): void;
  gather(at: Spot, radius: number, color: string): void;
  /** Where the blocks are: finds pop up inside it and rays stay over it. */
  arena(box: { left: number; top: number; right: number; bottom: number }): void;
  /** False: finds come out without rays (a lesson or a warning has the floor). */
  calm(on: boolean): void;
  dust(at: Spot, color: string, count: number, size: number): void;
  sparks(at: Spot, color: string, count: number, power: number): void;
  flash(at: Spot, radius: number, color: string, strength?: number): void;
  ring(at: Spot, radius: number, color: string, delay?: number): void;
  beam(at: Spot, width: number, color: string): void;
  /** A find pops out of a block, hangs a moment and flies home. A `hero` find gets rays and glints. */
  loot(at: Spot, to: Spot, name: string, size: number, delay: number, arrive?: () => void, hero?: boolean): void;
  /**
   * One message at a time: a new one takes the old one's place, unless the old one matters more (`rank`)
   * and has not been up long. `sub` is a smaller second line.
   */
  word(at: Spot, text: string, size: number, color: string, delay?: number, life?: number, rank?: number, sub?: string): void;
  /** Keep the hammer and the words off this box (the card with the objective). */
  avoid(box: { left: number; top: number; right: number; bottom: number } | null): void;
  /** The roof comes down: boulders fall and pile up over this box, and stay until clear(). `thud` as each of the big ones lands. */
  caveIn(mood: string, box: { left: number; top: number; right: number; bottom: number }, thud: (n: number) => void): void;
  /** Dust trickling from the roof, over the whole width. */
  trickle(color: string, count: number): void;
}

/** Seconds from a tap to the blow. */
export const IMPACT = 0.085;
const SWING_LIFE = 0.4;
/** So long the hammer stands in the block it struck. */
const BITE = 0.05;
const MAX_PARTS = 240;
interface Part {
  kind: 'bit' | 'shard' | 'boulder' | 'blast' | 'scorch' | 'star' | 'trail' | 'dust' | 'spark' | 'flash' | 'ring' | 'gather' | 'beam' | 'loot' | 'num' | 'word';
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  t: number; // negative while waiting to begin
  life: number;
  spin: number;
  angle: number;
  text?: string;
  name?: string;
  /** Where it comes to lie: a bit bounces there once, a boulder stays. */
  floor?: number;
  rests?: boolean;
  to?: Spot;
  arrive?: () => void;
  hero?: boolean;
  rank?: number;
  /** A shard: its outline in the block's own measure, 0 to 1, and the box round it. */
  cut?: readonly number[];
  box?: readonly number[];
  sub?: string;
  /** How wide its text is, measured once. */
  wide?: number;
}

/** Two ways a block falls apart: five pieces round a point off its middle, as outlines in the block's own measure. */
const CUTS: ReadonlyArray<readonly number[][]> = [
  [[0, 0, 0.46, 0, 0.4, 0.22, 0.5, 0.44, 0.2, 0.5, 0, 0.42], [0.46, 0, 1, 0, 1, 0.36, 0.76, 0.34, 0.5, 0.44, 0.4, 0.22],
    [1, 0.36, 1, 1, 0.7, 1, 0.66, 0.74, 0.5, 0.44, 0.76, 0.34], [0.7, 1, 0.24, 1, 0.34, 0.72, 0.5, 0.44, 0.66, 0.74],
    [0.24, 1, 0, 1, 0, 0.42, 0.2, 0.5, 0.5, 0.44, 0.34, 0.72]],
  [[0, 0, 0.3, 0, 0.36, 0.26, 0.54, 0.54, 0.26, 0.48, 0, 0.6], [0.3, 0, 0.8, 0, 0.66, 0.24, 0.54, 0.54, 0.36, 0.26],
    [0.8, 0, 1, 0, 1, 0.66, 0.78, 0.52, 0.54, 0.54, 0.66, 0.24], [1, 0.66, 1, 1, 0.48, 1, 0.6, 0.76, 0.54, 0.54, 0.78, 0.52],
    [0.48, 1, 0, 1, 0, 0.6, 0.26, 0.48, 0.54, 0.54, 0.6, 0.76]],
];
const BOXES = CUTS.map((cut) => cut.map((c) => {
  const xs = c.filter((_, i) => !(i % 2));
  const ys = c.filter((_, i) => i % 2);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as const;
}));

const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
const ease = (t: number): number => t * t * (3 - 2 * t);

export function createFx(): Fx {
  const canvas = document.createElement('canvas');
  canvas.className = 'dg-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  let width = 0;
  let height = 0;
  let dpr = 1;
  let parts: Part[] = [];
  let drawn = false;
  let clock = 0;
  let keepOff: { left: number; top: number; right: number; bottom: number } | null = null;
  let area: { left: number; top: number; right: number; bottom: number } | null = null;
  let plain = false;
  let hammer: { at: Spot; size: number; visual: HammerVisual; left: boolean; hard: boolean; t: number } | null = null;

  // ---------- pictures made once ----------
  const softCache = new Map<string, HTMLCanvasElement>();
  /** A soft round glow of one colour. */
  function soft(color: string): HTMLCanvasElement {
    let c = softCache.get(color);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    if (g) {
      const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      grad.addColorStop(0, color);
      grad.addColorStop(0.45, `${color}99`);
      grad.addColorStop(1, `${color}00`);
      g.fillStyle = grad;
      g.fillRect(0, 0, 64, 64);
    }
    softCache.set(color, c);
    return c;
  }

  /** Pictures still to be made: one on each frame, never on a blow. */
  let chores: Array<() => void> = [];

  const push = (p: Partial<Part> & Pick<Part, 'kind' | 'x' | 'y' | 'life'>): void => {
    if (parts.length >= MAX_PARTS && p.kind !== 'loot' && p.kind !== 'word' && p.kind !== 'num') return;
    parts.push({ vx: 0, vy: 0, size: 10, color: '#ffffff', t: 0, spin: 0, angle: 0, ...p });
  };

  /** Where the middle of something this wide may stand and still be whole: on the board, or on the screen when it is wider. */
  const inside = (x: number, wide: number): number => {
    const left = area && wide <= area.right - area.left ? area.left : 0;
    const right = area && wide <= area.right - area.left ? area.right : width;
    return Math.max(left + wide / 2, Math.min(right - wide / 2, x));
  };

  // ---------- drawing ----------
  function drawHammerSwing(g: CanvasRenderingContext2D): void {
    const h = hammer!;
    const t = h.t;
    const length = h.size * 1.42;
    const s = length / 100;
    // cocked back, whipped down onto the block, a small bounce, then away
    let angle: number;
    let lift = 0;
    let squash = 1;
    let alpha = 1;
    const down = -1.2;
    if (t < IMPACT * 0.55) {
      const k = t / (IMPACT * 0.55);
      angle = 0.25 + ease(k) * 0.55;
      lift = 1 - k * 0.2;
    } else if (t < IMPACT) {
      const k = (t - IMPACT * 0.55) / (IMPACT * 0.45);
      angle = 0.8 + (down - 0.8) * k * k;
      lift = 0.8 * (1 - k);
      squash = 1 + 0.12 * k;
    } else {
      // it bites and stands still for a moment, then springs back
      const k = Math.max(0, (t - IMPACT - BITE) / (SWING_LIFE - IMPACT - BITE));
      angle = down + Math.sin(Math.min(1, k * 2) * Math.PI / 2) * 0.62;
      squash = k === 0 ? 0.8 : Math.min(1, 0.86 + k * 1.2);
      alpha = k > 0.35 ? Math.max(0, 1 - (k - 0.35) / 0.65) : 1;
    }
    const head = 80 * s;
    // the grip sits where the head meets the middle of the block at the bottom of the swing
    const gx = h.at.x - Math.sin(down) * head + h.size * 0.1 * lift;
    const gy = h.at.y + Math.cos(down) * head - h.size * 0.3 * lift;
    g.save();
    if (keepOff) {
      // the hammer passes behind the objective card, never over it
      g.beginPath();
      g.rect(0, 0, width, height);
      g.rect(keepOff.left, keepOff.top, keepOff.right - keepOff.left, keepOff.bottom - keepOff.top);
      g.clip('evenodd');
    }
    g.save();
    g.translate(h.at.x, 0);
    if (h.left) g.scale(-1, 1);
    g.translate(-h.at.x, 0);
    // two faint ghosts of the fall
    if (t > IMPACT * 0.55 && t < IMPACT * 1.4) {
      for (const [back, a] of [[0.55, 0.18], [0.28, 0.32]] as const) {
        drawStageHammer(g, h.visual, { x: gx, y: gy, angle: angle + back, length, squash: 1, electric: 0, alpha: a, ghost: true }, clock);
      }
    }
    drawStageHammer(g, h.visual, {
      x: gx, y: gy, angle, length, squash, electric: h.hard ? 0.4 : 0, alpha,
      flash: t >= IMPACT && t < IMPACT + 0.06 ? (h.hard ? 0.3 : 0.15) : 0,
    }, clock);
    g.restore();
    if (t >= IMPACT) {
      g.globalAlpha = 0.7;
      drawSkinImpact(g, h.at.x, h.at.y, t - IMPACT, h.size * 0.4);
    }
    g.restore();
  }

  /** Light thrown round a crystal as it comes out, and two or three glints on it. */
  function rays(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, strength: number): void {
    g.save();
    g.translate(x, y);
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.55 * strength;
    g.drawImage(soft(color), -r, -r, r * 2, r * 2);
    g.rotate(clock * 1.4);
    g.fillStyle = color;
    g.globalAlpha = 0.4 * strength;
    g.beginPath();
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const len = r * (i % 2 ? 1.25 : 0.95);
      g.moveTo(0, 0);
      g.lineTo(Math.cos(a - 0.1) * len, Math.sin(a - 0.1) * len);
      g.lineTo(Math.cos(a + 0.1) * len, Math.sin(a + 0.1) * len);
    }
    g.fill();
    g.restore();
  }

  function glint(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
    if (!(r > 0.5)) return;
    g.fillStyle = '#ffffff';
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const d = i % 2 ? r * 0.18 : r;
      g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    }
    g.fill();
  }

  /** The way home of a find: out to the side, then up in one long curve to its counter. */
  function route(p: Part, u: number): Spot {
    const sx = p.x + p.vx;
    const sy = p.y - Math.sin(Math.PI * 0.72) * p.size * p.vy;
    const side = p.to!.x > sx ? 1 : -1;
    const cx = sx - side * (26 + Math.abs(p.vx) * 3);
    const cy = sy + (p.to!.y - sy) * 0.62;
    return { x: (1 - u) * (1 - u) * sx + 2 * u * (1 - u) * cx + u * u * p.to!.x, y: (1 - u) * (1 - u) * sy + 2 * u * (1 - u) * cy + u * u * p.to!.y };
  }

  function draw(g: CanvasRenderingContext2D, p: Part): void {
    const k = p.t / p.life;
    switch (p.kind) {
      case 'bit': {
        const img = sprite(p.name!);
        if (!img) return;
        g.globalAlpha = k > 0.75 ? (1 - k) / 0.25 : 1;
        const c = Math.cos(p.angle) * dpr;
        const s = Math.sin(p.angle) * dpr;
        g.setTransform(c, s, -s, c, p.x * dpr, p.y * dpr);
        g.drawImage(img, -p.size / 2, -p.size / 2, p.size, p.size);
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        break;
      }
      case 'shard': {
        const img = sprite(p.name!);
        if (!img) return;
        const [l, t, r, b] = p.box as [number, number, number, number];
        const cx = (l + r) / 2;
        const cy = (t + b) / 2;
        const cut = p.cut!;
        // comes forward as it is thrown, then shrinks into the hole
        const w = p.size * (1 + 0.16 * Math.sin(Math.min(1, k * 2) * Math.PI)) * (k > 0.7 ? 1 - (k - 0.7) * 1.2 : 1);
        g.save();
        g.globalAlpha = k > 0.8 ? (1 - k) / 0.2 : 1;
        g.translate(p.x, p.y);
        g.rotate(p.angle);
        g.beginPath();
        for (let i = 0; i < cut.length; i += 2) g.lineTo((cut[i]! - cx) * w, (cut[i + 1]! - cy) * w);
        g.closePath();
        g.save();
        g.clip();
        for (const pic of [img, p.sub ? sprite(p.sub) : null]) {
          if (!pic) continue;
          const iw = pic.naturalWidth;
          const ih = pic.naturalHeight;
          g.drawImage(pic, l * iw, t * ih, (r - l) * iw, (b - t) * ih, (l - cx) * w, (t - cy) * w, (r - l) * w, (b - t) * w);
        }
        g.restore();
        // the broken edge is dark below and catches the light above
        g.lineJoin = 'round';
        g.lineWidth = Math.max(1, w * 0.022);
        g.strokeStyle = 'rgba(44, 20, 8, 0.8)';
        g.stroke();
        g.lineWidth = Math.max(0.75, w * 0.014);
        g.strokeStyle = 'rgba(255, 236, 200, 0.75)';
        g.translate(0, w * 0.022);
        g.beginPath();
        for (let i = 0; i < 6; i += 2) g.lineTo((cut[i]! - cx) * w * 0.94, (cut[i + 1]! - cy) * w * 0.94);
        g.stroke();
        g.restore();
        break;
      }
      case 'boulder': {
        const img = sprite(p.name!);
        if (!img) return;
        // flattened for a moment as it lands
        const landed = p.rests ? Math.max(0, 1 - p.spin / 0.14) : 0;
        g.save();
        g.translate(p.x, p.y);
        g.scale(1 + 0.1 * landed, 1 - 0.12 * landed);
        g.rotate(p.angle);
        g.drawImage(img, -p.size / 2, -p.size / 2, p.size, p.size);
        g.restore();
        break;
      }
      case 'blast': {
        // three pictures that open one out of the other
        const grow = 1 - (1 - Math.min(1, k * 1.5)) ** 3;
        const d = p.size * (0.5 + 0.5 * grow + 0.12 * k);
        for (let n = 0; n < 3; n++) {
          const a = n === 0 ? 1 - Math.max(0, (k - 0.14) / 0.16) : n === 1 ? Math.min(1, k / 0.16) * (1 - Math.max(0, (k - 0.36) / 0.24))
            : Math.min(1, Math.max(0, (k - 0.3) / 0.2)) * (1 - Math.max(0, (k - 0.6) / 0.4));
          const img = a > 0.01 ? sprite(`dig/fx_blast${n}`) : null;
          if (!img) continue;
          g.globalAlpha = Math.min(1, a);
          g.save();
          g.translate(p.x, p.y);
          g.rotate(p.angle + k * 0.25 * (n % 2 ? -1 : 1));
          const w = d * (n === 0 ? 0.86 : n === 1 ? 1 : 1.16);
          g.drawImage(img, -w / 2, -w / 2, w, w);
          g.restore();
        }
        break;
      }
      case 'scorch': {
        g.globalAlpha = 0.7 * (1 - k) * Math.min(1, k * 20);
        g.drawImage(soft('#1c0a04'), p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        break;
      }
      case 'star': {
        const r = p.size * (0.5 + 0.7 * Math.min(1, k * 2.5));
        g.globalAlpha = 1 - k * k;
        g.fillStyle = p.color;
        g.beginPath();
        for (let i = 0; i < 16; i++) {
          const a = p.angle + (i / 16) * Math.PI * 2;
          const d = i % 2 ? r * 0.34 : r * (i % 4 ? 0.72 : 1);
          g.lineTo(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d);
        }
        g.fill();
        break;
      }
      case 'trail': {
        g.globalAlpha = 0.5 * Math.sin(Math.min(1, k * 1.2) * Math.PI);
        g.drawImage(soft(p.color), p.x - p.size / 2, p.y - p.size * 1.6, p.size, p.size * 3.2);
        break;
      }
      case 'gather': {
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = k * 0.75;
        const d = p.size * (0.5 + k * 0.9);
        g.drawImage(soft(p.color), p.x - d, p.y - d, d * 2, d * 2);
        g.globalAlpha = Math.sin(k * Math.PI);
        g.strokeStyle = p.color;
        g.lineWidth = 3;
        for (let i = 0; i < 2; i++) {
          const r = p.size * 1.7 * (1 - ((k * 2 + i * 0.5) % 1));
          g.beginPath();
          g.arc(p.x, p.y, r, 0, Math.PI * 2);
          g.stroke();
        }
        break;
      }
      case 'num': {
        // out of the block with a bounce, up and over, then gone
        const inK = Math.min(1, p.t / 0.16);
        const s = inK < 1 ? 0.3 + 1.15 * Math.sin((inK * Math.PI) / 1.5) : 1;
        g.font = `400 ${p.size}px ${FONT_DISPLAY}`;
        const rise = 1 - (1 - Math.min(1, k * 1.35)) ** 2;
        g.save();
        g.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
        p.wide ??= g.measureText(p.text!).width + p.size * 0.3;
        g.translate(inside(p.x + p.vx * k, p.wide * Math.max(1, s)), p.y - rise * p.size * 0.95);
        g.rotate(p.angle * (1 - inK * 0.5));
        g.scale(s, s);
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.lineJoin = 'round';
        g.lineWidth = p.size * 0.26;
        g.strokeStyle = '#2a0d04';
        g.strokeText(p.text!, 0, 0);
        g.fillStyle = p.color;
        g.fillText(p.text!, 0, 0);
        g.restore();
        break;
      }
      case 'dust': {
        const d = p.size * (0.5 + k * 1.1);
        g.globalAlpha = 0.55 * (1 - k);
        g.drawImage(soft(p.color), p.x - d / 2, p.y - d / 2, d, d);
        break;
      }
      case 'spark': {
        g.globalAlpha = 1 - k;
        g.globalCompositeOperation = 'lighter';
        g.strokeStyle = p.color;
        g.lineWidth = Math.max(1, p.size * (1 - k));
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(p.x, p.y);
        g.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035);
        g.stroke();
        break;
      }
      case 'flash': {
        const d = p.size * 2 * (0.45 + Math.min(1, k * 3) * 0.55);
        g.globalAlpha = (1 - k) * (p.spin || 0.5);
        g.globalCompositeOperation = 'lighter';
        g.drawImage(soft(p.color), p.x - d / 2, p.y - d / 2, d, d);
        break;
      }
      case 'ring': {
        g.globalAlpha = 1 - k;
        g.strokeStyle = p.color;
        g.lineWidth = Math.max(1.5, 9 * (1 - k));
        g.beginPath();
        g.arc(p.x, p.y, p.size * (1 - (1 - k) ** 3), 0, Math.PI * 2);
        g.stroke();
        break;
      }
      case 'beam': {
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = Math.sin(Math.min(1, k) * Math.PI) * 0.8;
        const w = p.size * (0.6 + k * 0.6);
        g.drawImage(soft(p.color), p.x - w / 2, p.y - w * 3.2, w, w * 3.7);
        g.drawImage(soft('#fff6d8'), p.x - w / 6, p.y - w * 2.4, w / 3, w * 2.8);
        break;
      }
      case 'loot': {
        const img = sprite(p.name!);
        if (!img) return;
        const hang = p.hero ? 0.6 : 0.42; // share of its life spent popping up where it was found
        let x: number;
        let y: number;
        let size: number;
        if (k < hang) {
          const u = k / hang;
          x = p.x + p.vx * u;
          y = p.y - Math.sin(Math.min(1, u * 1.25) * Math.PI * 0.72) * p.size * p.vy;
          size = p.size * (u < 0.3 ? 0.4 + u * 3 : 1.3 - Math.min(0.3, (u - 0.3)));
        } else {
          const u = ease((k - hang) / (1 - hang));
          ({ x, y } = route(p, u));
          // small before it crosses the numbers above the floor
          size = p.size + (Math.min(p.size, 24) - p.size) * Math.min(1, u * 2.6);
        }
        if (p.hero && !plain && k < hang + 0.08) {
          g.save();
          if (area) {
            g.beginPath();
            g.rect(area.left, area.top, area.right - area.left, area.bottom - area.top);
            g.clip();
          }
          rays(g, x, y, size * 1.05, p.color, k < hang ? Math.min(1, k * 8) : 1 - (k - hang) / 0.08);
          g.restore();
        }
        // on its way it draws a tail of its own light
        if (k > hang) {
          g.globalCompositeOperation = 'lighter';
          for (let i = 1; i <= 4; i++) {
            const u = ease(Math.max(0, (k - i * 0.035 - hang) / (1 - hang)));
            const q = route(p, u);
            const d = size * (0.95 - i * 0.17);
            g.globalAlpha = 0.42 - i * 0.08;
            g.drawImage(soft(p.color), q.x - d / 2, q.y - d / 2, d, d);
          }
        }
        g.globalAlpha = 0.6;
        g.globalCompositeOperation = 'lighter';
        g.drawImage(soft(p.color), x - size * 0.8, y - size * 0.8, size * 1.6, size * 1.6);
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = 1;
        const ratio = img.naturalHeight / img.naturalWidth || 1;
        // coins turn in the air; everything else rocks a little
        const coin = p.name === 'icon/coin';
        const turn = coin ? Math.max(0.24, Math.abs(Math.cos(p.t * 11 + p.x))) : 1;
        g.save();
        g.translate(x, y);
        if (!coin) g.rotate(Math.sin(p.t * 13 + p.x) * (p.hero ? 0.08 : 0.2));
        g.scale(turn, 1);
        g.drawImage(img, -size / 2, -(size * ratio) / 2, size, size * ratio);
        g.restore();
        if (p.hero && k < hang) {
          const u = k / hang;
          glint(g, x - size * 0.22, y - size * 0.26, size * 0.24 * Math.sin(Math.min(1, u * 1.6) * Math.PI));
          glint(g, x + size * 0.27, y - size * 0.04, size * 0.17 * Math.sin(Math.max(0, u * 1.8 - 0.7) * Math.PI));
        }
        break;
      }
      case 'word': {
        const inK = Math.min(1, p.t / 0.13);
        const scale = inK < 1 ? 1.9 - 0.9 * ease(inK) : 1;
        g.globalAlpha = k > 0.75 ? (1 - k) / 0.25 : Math.min(1, inK * 1.6);
        g.save();
        let y = p.y - ease(Math.min(1, k)) * 26;
        // words stay under the objective card when they would rise into it
        if (keepOff && p.x > keepOff.left && p.x < keepOff.right && y + p.size > keepOff.top) {
          if (y - p.size * 0.7 < keepOff.bottom) y = keepOff.bottom + p.size * 0.7;
        }
        // never over the edge of the board, the line below it included
        const small = Math.max(13, Math.round(p.size * 0.6));
        g.font = `400 ${p.size}px ${FONT_DISPLAY}`;
        if (p.wide === undefined) {
          p.wide = g.measureText(p.text!).width + p.size * 0.3;
          if (p.sub) {
            g.font = `400 ${small}px ${FONT_DISPLAY}`;
            p.wide = Math.max(p.wide, g.measureText(p.sub).width + small * 0.3);
            g.font = `400 ${p.size}px ${FONT_DISPLAY}`;
          }
        }
        g.translate(inside(p.x, p.wide * scale), y);
        g.scale(scale, scale);
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.lineJoin = 'round';
        g.lineWidth = Math.max(4, p.size * 0.24);
        g.strokeStyle = '#2a1208';
        g.strokeText(p.text!, 0, 0);
        g.fillStyle = p.color;
        g.fillText(p.text!, 0, 0);
        if (p.sub) {
          const below = p.size * 0.55 + small * 0.6;
          g.font = `400 ${small}px ${FONT_DISPLAY}`;
          g.lineWidth = Math.max(4, small * 0.26);
          g.strokeText(p.sub, 0, below);
          g.fillStyle = '#fff1d0';
          g.fillText(p.sub, 0, below);
        }
        g.restore();
        break;
      }
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }

  return {
    canvas,
    resize(w, h) {
      width = w;
      height = h;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    },
    update(dt) {
      clock += dt;
      chores.shift()?.();
      if (!ctx || (!parts.length && !hammer && !drawn)) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      drawn = false;
      let words = false;
      const keep: Part[] = [];
      const landed: Array<() => void> = [];
      for (const p of parts) {
        p.t += dt;
        if (p.t < 0) {
          keep.push(p);
          drawn = true;
          continue;
        }
        if (p.t >= p.life) {
          if (p.arrive && p.kind !== 'boulder') landed.push(p.arrive);
          continue;
        }
        if (p.kind === 'bit') {
          p.vy += 1500 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.angle += p.spin * dt;
          if (p.floor !== undefined && p.vy > 0 && p.y > p.floor) {
            // one bounce, then it lies there: nothing rains down over the buttons
            p.y = p.floor;
            p.vy = p.rests ? 0 : p.vy * -0.32;
            p.vx *= p.rests ? 0 : 0.5;
            p.spin *= p.rests ? 0 : 0.4;
            p.rests = true;
          }
        } else if (p.kind === 'shard') {
          p.vy += 1500 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.angle += p.spin * dt;
        } else if (p.kind === 'boulder') {
          if (p.rests) p.spin += dt;
          else {
            p.vy += 2300 * dt;
            p.y += p.vy * dt;
            p.angle += p.vx * dt;
            if (p.y >= p.floor!) {
              p.y = p.floor!;
              p.rests = true;
              p.spin = 0;
              landed.push(p.arrive!);
            }
          }
        } else if (p.kind === 'trail') {
          p.y += p.vy * dt;
        } else if (p.kind === 'dust') {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          const slow = 0.0018 ** dt;
          p.vx *= slow;
          p.vy *= slow;
        } else if (p.kind === 'spark') {
          p.vy += 500 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
        }
        keep.push(p);
        if (p.kind === 'word' || p.kind === 'num') words = true;
        else draw(ctx, p);
        drawn = true;
      }
      parts = keep;
      if (hammer) {
        hammer.t += dt;
        if (hammer.t >= SWING_LIFE) hammer = null;
        else {
          drawHammerSwing(ctx);
          drawn = true;
        }
      }
      // what is said is read over everything that flies
      if (words) {
        for (const p of parts) if (p.t >= 0 && (p.kind === 'num' || p.kind === 'word')) draw(ctx, p);
      }
      for (const fn of landed) fn();
    },
    clear() {
      parts = [];
      hammer = null;
      drawn = false;
      if (ctx) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    },
    swing(at, size, visual, fromLeft, hard) {
      hammer = { at, size, visual, left: fromLeft, hard, t: 0 };
    },
    chips(at, mood, kind, count, power, size) {
      if (reducedMotion()) return;
      for (let i = 0; i < count; i++) {
        push({
          kind: 'bit', name: `dig/${mood}_c${kind}${i % 3}`, x: at.x + rnd(-size, size) * 0.6, y: at.y + rnd(-size, size) * 0.6,
          vx: rnd(-1, 1) * power, vy: rnd(-1.4, -0.3) * power, size: rnd(0.6, 1.4) * size, life: rnd(0.5, 0.8),
          spin: rnd(-12, 12), angle: rnd(0, 6), floor: at.y + size * rnd(1.5, 4),
        });
      }
    },
    crumble(at, mood, kind, size, power) {
      if (reducedMotion()) return;
      const name = (n: number): string => `dig/${mood}_c${kind}${n % 3}`;
      if (kind === 0) {
        // earth gives way: lumps that hardly jump and a stream of crumbs after them
        for (let n = 0; n < 14; n++) {
          const big = n < 5;
          push({
            kind: 'bit', name: name(n), x: at.x + rnd(-0.34, 0.34) * size, y: at.y + rnd(-0.32, 0.2) * size,
            vx: rnd(-0.55, 0.55) * power, vy: rnd(-0.75, 0.05) * power, size: size * (big ? rnd(0.3, 0.42) : rnd(0.1, 0.2)),
            life: rnd(0.5, 0.75), spin: rnd(-5, 5), angle: rnd(0, 6), t: big ? 0 : -rnd(0, 0.09), floor: at.y + size * rnd(0.28, 0.62),
          });
        }
      } else if (kind === 1) {
        // stone splits: two big halves turn away from the crack, the rest follows
        for (let n = 0; n < 8; n++) {
          const big = n < 2;
          const side = n % 2 ? 1 : -1;
          push({
            kind: 'bit', name: name(n), x: at.x + side * size * (big ? 0.22 : rnd(0.02, 0.3)), y: at.y + rnd(-0.2, 0.15) * size,
            vx: side * power * (big ? rnd(0.5, 0.75) : rnd(0.3, 1.15)), vy: -power * (big ? rnd(0.7, 0.95) : rnd(0.4, 1.3)),
            size: size * (big ? 0.62 : rnd(0.18, 0.34)), life: big ? 0.72 : rnd(0.5, 0.75), spin: side * (big ? 3.4 : rnd(4, 11)),
            angle: big ? 0 : rnd(0, 6), floor: at.y + size * rnd(0.35, 0.75),
          });
        }
      } else {
        // hard rock bursts: long splinters, fast, all round
        for (let n = 0; n < 12; n++) {
          const a = (n / 12) * Math.PI * 2 + rnd(-0.2, 0.2);
          const v = power * rnd(0.9, 1.6);
          push({
            kind: 'bit', name: name(n), x: at.x + Math.cos(a) * size * 0.16, y: at.y + Math.sin(a) * size * 0.16,
            vx: Math.cos(a) * v, vy: Math.sin(a) * v - power * 0.55, size: size * (n % 3 ? rnd(0.22, 0.32) : rnd(0.4, 0.52)),
            life: rnd(0.5, 0.8), spin: rnd(-9, 9), angle: a + Math.PI / 2, floor: at.y + size * rnd(0.5, 1.1),
          });
        }
      }
    },
    shatter(at, tile, crack, size, power, few) {
      if (reducedMotion() || !sprite(tile)) return;
      const n = Math.random() < 0.5 ? 0 : 1;
      CUTS[n]!.forEach((cut, i) => {
        if (few && i % 2) return;
        const box = BOXES[n]![i]!;
        const dx = (box[0] + box[2]) / 2 - 0.5;
        const dy = (box[1] + box[3]) / 2 - 0.5;
        push({
          kind: 'shard', name: tile, sub: crack || undefined, cut, box, size, x: at.x + dx * size, y: at.y + dy * size,
          vx: dx * power * rnd(1.7, 2.5), vy: dy * power * 1.1 - power * rnd(0.75, 1.1), spin: (dx < 0 ? -1 : 1) * rnd(2, 6), life: rnd(0.5, 0.64),
        });
      });
    },
    roll(at, color, count, wide, size) {
      if (reducedMotion()) return;
      for (let i = 0; i < count; i++) {
        const side = i % 2 ? 1 : -1;
        const far = (Math.floor(i / 2) + 0.5) / (count / 2);
        push({
          kind: 'dust', x: at.x + side * far * wide * 0.4, y: at.y + rnd(-4, 6), color, vx: side * rnd(120, 260) * (0.5 + far), vy: rnd(-80, -10),
          size: size * rnd(0.8, 1.35), life: rnd(0.45, 0.8), t: -far * 0.05,
        });
      }
    },
    splinters(at, tint, count, power, size) {
      if (reducedMotion()) return;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + rnd(-0.25, 0.25);
        const v = power * rnd(0.6, 1.2);
        push({
          kind: 'bit', name: `dig/fx_g${tint}`, x: at.x, y: at.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - power * 0.5,
          size: size * rnd(0.6, 1.2), life: rnd(0.55, 0.85), spin: rnd(-10, 10), angle: a + Math.PI / 2, floor: at.y + size * rnd(2, 4),
        });
      }
    },
    warm(colors, visual) {
      chores = colors.map((c) => () => void soft(c));
      const white = (tries: number): void => {
        if (!ctx) return;
        // without its picture there is nothing to whiten yet: ask again next frame, for ten seconds at most
        if (!sprite(`hammer/${visual}`) && tries < 600) return void chores.push(() => white(tries + 1));
        ctx.save();
        ctx.globalAlpha = 0;
        drawStageHammer(ctx, visual, { x: 0, y: 0, angle: 0, length: 40, squash: 1, electric: 0, alpha: 0, flash: 1 }, clock);
        ctx.restore();
      };
      chores.push(() => white(0));
    },
    star(at, size, color) {
      push({ kind: 'star', x: at.x, y: at.y, size, color, life: 0.11, angle: rnd(0, 1) });
    },
    blast(at, size) {
      push({ kind: 'scorch', x: at.x, y: at.y, size: size * 1.15, life: 1.6 });
      push({ kind: 'blast', x: at.x, y: at.y, size, life: reducedMotion() ? 0.45 : 0.72, angle: rnd(0, 6) });
    },
    number(at, text, size, color) {
      push({ kind: 'num', x: at.x, y: at.y, vx: rnd(-26, 26), angle: rnd(-0.16, 0.16), text, size, color, life: 0.85 });
    },
    price(at, text) {
      parts = parts.filter((p) => p.kind !== 'num' || p.rank !== 1);
      push({ kind: 'num', x: at.x, y: at.y, text, size: 18, color: '#ffe2b8', life: 0.5, rank: 1 });
    },
    gather(at, radius, color) {
      push({ kind: 'gather', x: at.x, y: at.y, size: radius, color, life: 0.8 });
    },
    arena(box) {
      area = box;
    },
    calm(on) {
      plain = on;
    },
    dust(at, color, count, size) {
      if (reducedMotion()) count = Math.min(1, count);
      for (let i = 0; i < count; i++) {
        push({
          kind: 'dust', x: at.x + rnd(-size, size) * 0.3, y: at.y + rnd(-size, size) * 0.3, color,
          vx: rnd(-90, 90), vy: rnd(-70, 40), size: size * rnd(0.8, 1.4), life: rnd(0.35, 0.65),
        });
      }
    },
    sparks(at, color, count, power) {
      if (reducedMotion()) return;
      for (let i = 0; i < count; i++) {
        const a = rnd(0, Math.PI * 2);
        const v = rnd(0.4, 1) * power;
        push({ kind: 'spark', x: at.x, y: at.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, color, size: 4, life: rnd(0.2, 0.45) });
      }
    },
    flash(at, radius, color, strength = 0.5) {
      push({ kind: 'flash', x: at.x, y: at.y, size: radius, color, life: 0.26, spin: strength });
    },
    ring(at, radius, color, delay = 0) {
      if (reducedMotion()) return;
      push({ kind: 'ring', x: at.x, y: at.y, size: radius, color, life: 0.45, t: -delay });
    },
    beam(at, w, color) {
      push({ kind: 'beam', x: at.x, y: at.y, size: w, color, life: 1.3 });
    },
    loot(at, to, name, size, delay, arrive, hero = false) {
      if (reducedMotion()) {
        arrive?.();
        return;
      }
      const tint = VEIN_CRYSTALS.indexOf(name.slice('crystal/'.length) as (typeof VEIN_CRYSTALS)[number]);
      // how high it jumps, in its own heights: never out of the top of the floor
      const hop = area ? Math.max(0.15, Math.min(0.95, (at.y - area.top) / Math.max(1, size) - 0.55)) : 0.95;
      push({
        kind: 'loot', x: at.x, y: at.y, vx: rnd(-14, 14), vy: hop, name, size,
        color: tint >= 0 ? VEIN_COLORS[tint]! : name.includes('gem') ? '#4ff0dc' : '#ffd25a',
        to, life: hero ? 1.15 : rnd(0.72, 0.86), t: -delay, arrive, hero,
      });
    },
    word(at, text, size, color, delay = 0, life = 0.9, rank = 4, sub) {
      const now = parts.find((p) => p.kind === 'word');
      if (now && (now.rank ?? 0) > rank && now.t < 0.6) return;
      parts = parts.filter((p) => p.kind !== 'word');
      push({ kind: 'word', x: at.x, y: at.y, text, size, color, life, t: -delay, rank, sub });
    },
    avoid(box) {
      keepOff = box;
    },
    caveIn(mood, box, thud) {
      if (reducedMotion()) return;
      const wide = box.right - box.left;
      const each = Math.max(96, wide * 0.34);
      let n = 0;
      // rows of boulders, the lowest first, until most of the floor is buried
      for (let row = 0; row < 5; row++) {
        const count = 5 - (row % 2);
        const order = Array.from({ length: count }, (_, i) => i).sort(() => Math.random() - 0.5);
        for (const i of order) {
          const size = each * rnd(0.95, 1.2);
          const mine = n++;
          push({
            kind: 'boulder', name: `dig/${mood}_fall${mine % 3}`, x: box.left + ((i + 0.5) / count) * wide + rnd(-8, 8), y: -size,
            vy: rnd(500, 700), vx: rnd(-1.4, 1.4), angle: rnd(0, 6), size, life: 60, t: -(0.1 + mine * 0.038),
            floor: box.bottom - size * 0.34 - row * each * 0.62 + rnd(-6, 6), arrive: () => thud(mine),
          });
        }
      }
      for (let i = 0; i < 22; i++) {
        push({
          kind: 'bit', name: `dig/${mood}_c1${i % 3}`, x: rnd(box.left, box.right), y: rnd(-120, -20), vx: rnd(-30, 30), vy: rnd(250, 600),
          size: rnd(12, 30), life: rnd(0.9, 1.3), spin: rnd(-7, 7), angle: rnd(0, 6), t: -rnd(0, 0.6), floor: box.bottom - rnd(0, 40),
        });
      }
    },
    trickle(color, count) {
      if (reducedMotion()) return;
      for (let i = 0; i < count; i++) {
        push({ kind: 'trail', x: ((i + rnd(0.2, 0.8)) / count) * width, y: rnd(-20, 40), vy: rnd(260, 480), size: rnd(18, 40), color, life: rnd(0.5, 0.9), t: -rnd(0, 0.5) });
      }
    },
  };
}
