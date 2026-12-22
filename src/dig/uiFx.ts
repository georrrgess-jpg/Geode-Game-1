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
  chips(at: Spot, color: string, count: number, power: number, size: number): void;
  dust(at: Spot, color: string, count: number, size: number): void;
  sparks(at: Spot, color: string, count: number, power: number): void;
  flash(at: Spot, radius: number, color: string): void;
  ring(at: Spot, radius: number, color: string, delay?: number): void;
  beam(at: Spot, width: number, color: string): void;
  /** A find pops out of a block, hangs a moment and flies home. */
  loot(at: Spot, to: Spot, name: string, size: number, delay: number, arrive?: () => void): void;
  word(at: Spot, text: string, size: number, color: string, delay?: number, life?: number): void;
  rubble(count: number): void;
}

/** Seconds from a tap to the blow. */
export const IMPACT = 0.085;
const SWING_LIFE = 0.46;
const MAX_PARTS = 240;

interface Part {
  kind: 'chip' | 'dust' | 'spark' | 'flash' | 'ring' | 'beam' | 'loot' | 'word';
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
  to?: Spot;
  arrive?: () => void;
}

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
  let hammer: { at: Spot; size: number; visual: HammerVisual; left: boolean; hard: boolean; t: number } | null = null;

  // ---------- pictures made once ----------
  const chipCache = new Map<string, HTMLCanvasElement>();
  function chipImage(color: string, n: number): HTMLCanvasElement | null {
    const key = `${color}${n}`;
    let c = chipCache.get(key);
    if (c) return c;
    const img = sprite(`dig/chunk-${n}`);
    if (!img) return null;
    c = document.createElement('canvas');
    c.width = c.height = 48;
    const g = c.getContext('2d');
    if (!g) return null;
    g.drawImage(img, 0, 0, 48, 48);
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = color;
    g.fillRect(0, 0, 48, 48);
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(img, 0, 0, 48, 48);
    chipCache.set(key, c);
    return c;
  }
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

  const push = (p: Partial<Part> & Pick<Part, 'kind' | 'x' | 'y' | 'life'>): void => {
    if (parts.length >= MAX_PARTS && p.kind !== 'loot' && p.kind !== 'word') return;
    parts.push({ vx: 0, vy: 0, size: 10, color: '#ffffff', t: 0, spin: 0, angle: 0, ...p });
  };

  // ---------- drawing ----------
  function drawHammerSwing(g: CanvasRenderingContext2D): void {
    const h = hammer!;
    const t = h.t;
    const length = h.size * 1.55;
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
      const k = (t - IMPACT) / (SWING_LIFE - IMPACT);
      angle = down + Math.sin(Math.min(1, k * 2.2) * Math.PI / 2) * 0.62;
      squash = k < 0.14 ? 0.82 + k * 1.3 : 1;
      alpha = k > 0.6 ? Math.max(0, 1 - (k - 0.6) / 0.4) : 1;
    }
    const head = 80 * s;
    // the grip sits where the head meets the middle of the block at the bottom of the swing
    const gx = h.at.x - Math.sin(down) * head + h.size * 0.1 * lift;
    const gy = h.at.y + Math.cos(down) * head - h.size * 0.55 * lift;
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
      x: gx, y: gy, angle, length, squash, electric: h.hard ? 1 : 0, alpha,
      flash: t >= IMPACT && t < IMPACT + 0.07 ? (h.hard ? 0.9 : 0.5) : 0,
    }, clock);
    g.restore();
    if (t >= IMPACT) drawSkinImpact(g, h.at.x, h.at.y, t - IMPACT, h.size * 0.6);
  }

  function draw(g: CanvasRenderingContext2D, p: Part): void {
    const k = p.t / p.life;
    switch (p.kind) {
      case 'chip': {
        const img = chipImage(p.color, 1 + (Math.abs(Math.round(p.spin)) % 3));
        if (!img) return;
        g.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
        g.save();
        g.translate(p.x, p.y);
        g.rotate(p.angle);
        g.drawImage(img, -p.size / 2, -p.size / 2, p.size, p.size);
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
        g.globalAlpha = (1 - k) * 0.95;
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
        const hang = 0.42; // share of its life spent popping up where it was found
        let x: number;
        let y: number;
        let size: number;
        if (k < hang) {
          const u = k / hang;
          x = p.x + p.vx * u;
          y = p.y - Math.sin(Math.min(1, u * 1.25) * Math.PI * 0.72) * p.size * 0.95;
          size = p.size * (u < 0.3 ? 0.4 + u * 3 : 1.3 - Math.min(0.3, (u - 0.3)));
        } else {
          const u = ease((k - hang) / (1 - hang));
          const sx = p.x + p.vx;
          const sy = p.y - Math.sin(Math.PI * 0.72) * p.size * 0.95;
          const cx = sx + (p.to!.x - sx) * 0.2 + p.vx * 2;
          const cy = sy - 70;
          x = (1 - u) * (1 - u) * sx + 2 * u * (1 - u) * cx + u * u * p.to!.x;
          y = (1 - u) * (1 - u) * sy + 2 * u * (1 - u) * cy + u * u * p.to!.y;
          size = p.size * (1 - u * 0.5);
        }
        g.globalAlpha = 0.6;
        g.globalCompositeOperation = 'lighter';
        g.drawImage(soft(p.color), x - size * 0.8, y - size * 0.8, size * 1.6, size * 1.6);
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = 1;
        const ratio = img.naturalHeight / img.naturalWidth || 1;
        g.drawImage(img, x - size / 2, y - (size * ratio) / 2, size, size * ratio);
        break;
      }
      case 'word': {
        const inK = Math.min(1, p.t / 0.13);
        const scale = inK < 1 ? 1.9 - 0.9 * ease(inK) : 1;
        g.globalAlpha = k > 0.75 ? (1 - k) / 0.25 : Math.min(1, inK * 1.6);
        g.save();
        const y = p.y - ease(Math.min(1, k)) * 26;
        g.translate(p.x, y);
        g.scale(scale, scale);
        g.font = `400 ${p.size}px ${FONT_DISPLAY}`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        // never off the side of the screen
        const half = g.measureText(p.text!).width / 2 + 6;
        const shift = Math.max(half - p.x, Math.min(0, width - half - p.x));
        g.lineJoin = 'round';
        g.lineWidth = Math.max(4, p.size * 0.24);
        g.strokeStyle = '#2a1208';
        g.strokeText(p.text!, shift, 0);
        g.fillStyle = p.color;
        g.fillText(p.text!, shift, 0);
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
      if (!ctx || (!parts.length && !hammer && !drawn)) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      drawn = false;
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
          if (p.arrive) landed.push(p.arrive);
          continue;
        }
        if (p.kind === 'chip') {
          p.vy += 1500 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.angle += p.spin * dt;
        } else if (p.kind === 'dust') {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vx *= 0.9;
          p.vy *= 0.9;
        } else if (p.kind === 'spark') {
          p.vy += 500 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
        }
        keep.push(p);
        draw(ctx, p);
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
    chips(at, color, count, power, size) {
      if (reducedMotion()) return;
      for (let i = 0; i < count; i++) {
        push({
          kind: 'chip', x: at.x + rnd(-size, size) * 0.6, y: at.y + rnd(-size, size) * 0.6, color,
          vx: rnd(-1, 1) * power, vy: rnd(-1.5, -0.25) * power, size: rnd(0.6, 1.5) * size, life: rnd(0.45, 0.8),
          spin: rnd(-12, 12), angle: rnd(0, 6),
        });
      }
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
    flash(at, radius, color) {
      push({ kind: 'flash', x: at.x, y: at.y, size: radius, color, life: 0.28 });
    },
    ring(at, radius, color, delay = 0) {
      if (reducedMotion()) return;
      push({ kind: 'ring', x: at.x, y: at.y, size: radius, color, life: 0.45, t: -delay });
    },
    beam(at, w, color) {
      push({ kind: 'beam', x: at.x, y: at.y, size: w, color, life: 1.3 });
    },
    loot(at, to, name, size, delay, arrive) {
      if (reducedMotion()) {
        arrive?.();
        return;
      }
      push({
        kind: 'loot', x: at.x, y: at.y, vx: rnd(-14, 14), name, size, color: name.includes('gem') ? '#4ff0dc' : '#ffd25a',
        to, life: rnd(0.72, 0.86), t: -delay, arrive,
      });
    },
    word(at, text, size, color, delay = 0, life = 0.9) {
      push({ kind: 'word', x: at.x, y: at.y, text, size, color, life, t: -delay });
    },
    rubble(count) {
      if (reducedMotion()) return;
      for (let i = 0; i < count; i++) {
        push({
          kind: 'chip', x: rnd(0, width), y: rnd(-height * 0.5, -20), color: ['#8a5a3c', '#6e4a3a', '#a8805c'][i % 3]!,
          vx: rnd(-40, 40), vy: rnd(100, 380), size: rnd(14, 52), life: rnd(1.1, 1.7), spin: rnd(-6, 6), angle: rnd(0, 6),
        });
      }
    },
  };
}
