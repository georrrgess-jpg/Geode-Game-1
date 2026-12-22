/**
 * The light show of a vault opening, on one canvas. Glows, ray wheels and sparks are painted once and
 * then only copied, rotated and faded: no gradients or shadows are built per frame.
 */
type Ctx = CanvasRenderingContext2D;

const MAX_PARTS = 280;

export type PartKind = 'spark' | 'star' | 'confetti' | 'coin' | 'ember' | 'streak';

interface Part {
  kind: PartKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  g: number;
  drag: number;
  size: number;
  spin: number;
  rot: number;
  age: number;
  life: number;
  color: string;
}

interface Ring {
  x: number;
  y: number;
  r0: number;
  r1: number;
  age: number;
  life: number;
  color: string;
  width: number;
}

interface Flash {
  age: number;
  life: number;
  color: string;
  peak: number;
}

export interface Wheel {
  x: number;
  y: number;
  r: number;
  color: string;
  alpha: number;
  speed: number;
  n: number;
}

const cache = new Map<string, HTMLCanvasElement>();

function baked(key: string, size: number, paint: (ctx: Ctx, size: number) => void): HTMLCanvasElement {
  let c = cache.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    if (ctx) paint(ctx, size);
    cache.set(key, c);
  }
  return c;
}

const rgba = (hex: string, a: number): string => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

/** A soft round light. */
export const glowSprite = (color: string): HTMLCanvasElement =>
  baked(`glow ${color}`, 128, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, rgba(color, 1));
    g.addColorStop(0.35, rgba(color, 0.55));
    g.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });

/** A four-pointed twinkle. */
const starSprite = (color: string): HTMLCanvasElement =>
  baked(`star ${color}`, 48, (ctx, s) => {
    const r = s / 2;
    ctx.translate(r, r);
    ctx.drawImage(glowSprite(color), -r, -r, s, s);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(r * 0.12, -r * 0.12, r, 0);
    ctx.quadraticCurveTo(r * 0.12, r * 0.12, 0, r);
    ctx.quadraticCurveTo(-r * 0.12, r * 0.12, -r, 0);
    ctx.quadraticCurveTo(-r * 0.12, -r * 0.12, 0, -r);
    ctx.fill();
  });

export const PRISM = ['#ff5fa8', '#ffb84a', '#fff27a', '#6dffb0', '#5ce1ff', '#9b7bff'];

/** Soft-edged beams from a centre. 'prism' gives each beam its own colour. */
const raySprite = (color: string, n: number): HTMLCanvasElement =>
  baked(`rays ${color} ${n}`, 512, (ctx, s) => {
    const r = s / 2;
    ctx.translate(r, r);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const half = (Math.PI / n) * (i % 2 ? 0.3 : 0.52);
      const hue = color === 'prism' ? PRISM[i % PRISM.length]! : color;
      const g = ctx.createRadialGradient(0, 0, r * 0.05, 0, 0, r);
      g.addColorStop(0, rgba(hue, 0.95));
      g.addColorStop(0.55, rgba(hue, 0.4));
      g.addColorStop(1, rgba(hue, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r, a - half, a + half);
      ctx.closePath();
      ctx.fill();
    }
  });

/** A column of light, bright down the middle. */
const beamSprite = (color: string): HTMLCanvasElement =>
  baked(`beam ${color}`, 128, (ctx, s) => {
    const g = ctx.createLinearGradient(0, 0, s, 0);
    g.addColorStop(0, rgba(color, 0));
    g.addColorStop(0.3, rgba(color, 0.45));
    g.addColorStop(0.5, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.7, rgba(color, 0.45));
    g.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    ctx.globalCompositeOperation = 'destination-in';
    const v = ctx.createLinearGradient(0, 0, 0, s);
    v.addColorStop(0, 'rgba(0,0,0,0.15)');
    v.addColorStop(0.75, 'rgba(0,0,0,1)');
    v.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, s, s);
  });

/** A ribbon of aurora: a soft wave, drawn once. */
const auroraSprite = (color: string): HTMLCanvasElement =>
  baked(`aurora ${color}`, 256, (ctx, s) => {
    for (let x = 0; x < s; x += 2) {
      const k = x / s;
      const y = s * 0.45 + Math.sin(k * Math.PI * 4) * s * 0.13;
      const h = s * (0.2 + 0.09 * Math.sin(k * Math.PI * 10));
      const g = ctx.createLinearGradient(0, y - h, 0, y + h * 0.5);
      g.addColorStop(0, rgba(color, 0));
      g.addColorStop(0.7, rgba(color, 0.75 * Math.sin(k * Math.PI)));
      g.addColorStop(1, rgba(color, 0));
      ctx.fillStyle = g;
      ctx.fillRect(x, y - h, 2, h * 1.5);
    }
  });

export interface Fx {
  /** Size the canvas, in CSS pixels. */
  resize(w: number, h: number): void;
  emit(part: Partial<Part> & { x: number; y: number; kind: PartKind; color: string }): void;
  burst(x: number, y: number, n: number, colors: string[], speed: number, kind?: PartKind, gravity?: number): void;
  ring(x: number, y: number, r0: number, r1: number, life: number, color: string, width?: number): void;
  flash(color: string, life: number, peak?: number): void;
  rays(w: Wheel, strength?: number): void;
  glow(x: number, y: number, r: number, color: string, alpha: number, squash?: number): void;
  beam(x: number, top: number, bottom: number, width: number, color: string, alpha: number): void;
  aurora(y: number, width: number, height: number, color: string, alpha: number, drift: number): void;
  /** Clear and paint everything that lives on its own, then let `scene` add the rest behind the sparks. */
  frame(dt: number, scene: (ctx: Ctx, time: number) => void): void;
  clear(): void;
  count(): number;
}

export function createFx(canvas: HTMLCanvasElement): Fx {
  const ctx = canvas.getContext('2d')!;
  let parts: Part[] = [];
  let rings: Ring[] = [];
  let flashes: Flash[] = [];
  let w = 0;
  let h = 0;
  let dpr = 1;
  let time = 0;

  const emit: Fx['emit'] = (p) => {
    if (parts.length >= MAX_PARTS) parts.shift();
    parts.push({ vx: 0, vy: 0, g: 0, drag: 0, size: 6, spin: 0, rot: 0, age: 0, life: 1, ...p });
  };

  const glow: Fx['glow'] = (x, y, r, color, alpha, squash = 1) => {
    if (alpha <= 0 || r <= 0) return;
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.drawImage(glowSprite(color), x - r, y - r * squash, r * 2, r * 2 * squash);
    ctx.globalAlpha = 1;
  };

  function drawPart(p: Part): void {
    const k = p.age / p.life;
    const fade = k < 0.12 ? k / 0.12 : 1 - Math.max(0, (k - 0.6) / 0.4);
    ctx.globalAlpha = Math.max(0, Math.min(1, fade));
    const s = p.size;
    switch (p.kind) {
      case 'star':
        ctx.drawImage(starSprite(p.color), p.x - s, p.y - s, s * 2, s * 2);
        break;
      case 'spark':
      case 'ember':
        ctx.drawImage(glowSprite(p.color), p.x - s, p.y - s, s * 2, s * 2);
        break;
      case 'confetti': {
        const c = Math.cos(p.rot);
        const sn = Math.sin(p.rot);
        const flip = Math.cos(p.rot * 1.7);
        ctx.setTransform(dpr * c, dpr * sn, -dpr * sn * flip, dpr * c * flip, p.x * dpr, p.y * dpr);
        ctx.fillStyle = p.color;
        ctx.fillRect(-s / 2, -s * 0.3, s, s * 0.6);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        break;
      }
      case 'coin': {
        const squash = Math.abs(Math.cos(p.rot)) * 0.85 + 0.15;
        ctx.fillStyle = '#c4790e';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, s * squash, s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y - 1, s * squash * 0.76, s * 0.76, 0, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'streak': {
        const len = Math.min(34, Math.hypot(p.vx, p.vy) * 0.05);
        const a = Math.atan2(p.vy, p.vx);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = s * 0.45;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - Math.cos(a) * len, p.y - Math.sin(a) * len);
        ctx.stroke();
        break;
      }
    }
  }

  return {
    resize(width, height) {
      w = width;
      h = height;
      // soft light and sparks need no more than this, and every full-screen frame costs its pixels
      dpr = 1;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    },
    emit,
    burst(x, y, n, colors, speed, kind = 'spark', gravity = 0) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = speed * (0.25 + Math.random() * 0.75);
        emit({
          kind, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (gravity ? speed * 0.35 : 0), g: gravity,
          drag: kind === 'confetti' ? 2.2 : 1.6, color: colors[i % colors.length]!,
          size: kind === 'confetti' ? 7 + Math.random() * 6 : kind === 'star' ? 6 + Math.random() * 9 : 3 + Math.random() * 6,
          rot: Math.random() * 6.3, spin: (Math.random() - 0.5) * 14, life: 0.7 + Math.random() * 0.9,
        });
      }
    },
    ring(x, y, r0, r1, life, color, width = 8) {
      rings.push({ x, y, r0, r1, age: 0, life, color, width });
    },
    flash(color, life, peak = 1) {
      flashes.push({ age: 0, life, color, peak });
    },
    rays(wheel, strength = 1) {
      const a = wheel.alpha * strength;
      if (a <= 0.01 || wheel.r <= 1) return;
      ctx.save();
      ctx.translate(wheel.x, wheel.y);
      ctx.rotate(time * wheel.speed);
      ctx.globalAlpha = Math.min(1, a);
      ctx.drawImage(raySprite(wheel.color, wheel.n), -wheel.r, -wheel.r, wheel.r * 2, wheel.r * 2);
      ctx.restore();
    },
    glow,
    beam(x, top, bottom, width, color, alpha) {
      if (alpha <= 0.01) return;
      ctx.globalAlpha = Math.min(1, alpha);
      ctx.drawImage(beamSprite(color), x - width / 2, top, width, bottom - top);
      ctx.globalAlpha = 1;
    },
    aurora(y, width, height, color, alpha, drift) {
      if (alpha <= 0.01) return;
      ctx.globalAlpha = Math.min(1, alpha);
      const sprite = auroraSprite(color);
      const sway = Math.sin(time * 0.6 + drift) * width * 0.12;
      ctx.drawImage(sprite, (w - width) / 2 + sway, y - height / 2 + Math.sin(time * 0.9 + drift * 2) * 8, width, height);
      ctx.globalAlpha = 1;
    },
    frame(dt, scene) {
      time += dt;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      scene(ctx, time);
      for (const r of rings) {
        r.age += dt;
        const k = r.age / r.life;
        if (k >= 1) continue;
        const e = 1 - Math.pow(1 - k, 3);
        ctx.globalAlpha = 1 - k;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = r.width * (1 - k * 0.7);
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r0 + (r.r1 - r.r0) * e, 0, Math.PI * 2);
        ctx.stroke();
      }
      rings = rings.filter((r) => r.age < r.life);
      for (const p of parts) {
        p.age += dt;
        const slow = Math.max(0, 1 - p.drag * dt);
        p.vx *= slow;
        p.vy = p.vy * slow + p.g * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.spin * dt;
        if (p.age < p.life) drawPart(p);
      }
      parts = parts.filter((p) => p.age < p.life);
      for (const f of flashes) {
        f.age += dt;
        const k = f.age / f.life;
        if (k >= 1) continue;
        ctx.globalAlpha = f.peak * Math.pow(1 - k, 2);
        ctx.fillStyle = f.color;
        ctx.fillRect(0, 0, w, h);
      }
      flashes = flashes.filter((f) => f.age < f.life);
      ctx.globalAlpha = 1;
    },
    clear() {
      parts = [];
      rings = [];
      flashes = [];
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    },
    count: () => parts.length,
  };
}
