/**
 * Pooled particle and feedback engine. Every pool is preallocated; nothing grows.
 * Particles + flying coins never exceed PARTICLE_CAP.
 */
import { displayFont, INK } from '../shared/theme';
import {
  clamp, easeInCubic, easeOutBack, easeOutCubic, gearPath, heartPath, lerp, poly, rand,
  sparkle, starPath, TAU, type Ctx,
} from './fxMath';
import { coinSprite, gemSprite, glowSprite } from './fxSprites';

export const PARTICLE_CAP = 180;
const COIN_POOL = 28;
const PARTICLE_POOL = PARTICLE_CAP - COIN_POOL;
const TEXT_POOL = 8;
const RAY_POOL = 3;
const BANNER_QUEUE = 3;

export type ParticleKind =
  | 'chip' | 'shard' | 'spark' | 'twinkle' | 'burst' | 'ring' | 'dust' | 'mote'
  | 'confetti' | 'clover' | 'gear' | 'heart' | 'rain' | 'star5';

export interface ParticleOpts {
  vx?: number;
  vy?: number;
  g?: number;
  drag?: number;
  rot?: number;
  vr?: number;
  size?: number;
  life?: number;
  delay?: number;
  color?: string;
  color2?: string;
  /** Orbiting particles: angle, angular speed and radial growth around (x, y). */
  ang?: number;
  angV?: number;
  rad?: number;
  radV?: number;
}

interface Particle extends Required<ParticleOpts> {
  on: boolean;
  kind: ParticleKind;
  x: number;
  y: number;
  age: number;
}

export type TextStyle =
  | 'perfect' | 'jackpot' | 'good' | 'miss' | 'coins' | 'gems' | 'status' | 'shield' | 'gold' | 'teal';
/** Each lane holds one message at a time, so text never piles up. */
export type Lane = 'status' | 'grade' | 'gain' | 'bonus';

interface Floater {
  on: boolean;
  lane: Lane;
  text: string;
  badge: string;
  style: TextStyle;
  x: number;
  y: number;
  size: number;
  age: number;
  life: number;
}

interface Coin {
  on: boolean;
  gem: boolean;
  sx: number;
  sy: number;
  mx: number;
  my: number;
  tx: number;
  ty: number;
  age: number;
  dur: number;
  size: number;
}

interface Ray {
  on: boolean;
  x: number;
  y: number;
  radius: number;
  color: string | null; // null = prismatic
  age: number;
  life: number;
}

export interface BannerSpec {
  title: string;
  sub?: string;
  color: string;
  color2: string;
  life?: number;
}

interface Banner extends Required<BannerSpec> {
  on: boolean;
  age: number;
}

export interface Bounds {
  width: number;
  height: number;
  /** Centre of the ribbon banner. */
  bannerY: number;
  /** Left strip covered by HUD buttons, and the y where that strip ends. */
  railWidth: number;
  railBottom: number;
}

const PRISM = ['#FF5D73', '#FFB020', '#FFE45C', '#4BE38A', '#4FB6FF', '#B36BFF'];

const TEXT_FILL: Record<TextStyle, [string, string]> = {
  perfect: ['#FFF7B0', '#FFA51F'],
  jackpot: ['#FFFFFF', '#FFE45C'],
  good: ['#E9FFF2', '#38D98A'],
  miss: ['#E4E0F2', '#9C93BC'],
  coins: ['#FFF3B8', '#FFC22E'],
  gems: ['#E2FFFA', '#2FE6C8'],
  status: ['#FFFFFF', '#FFD98A'],
  shield: ['#E8FFF4', '#2FD98B'],
  gold: ['#FFF3B8', '#FFC22E'],
  teal: ['#E2FFFA', '#2FE6C8'],
};

export class Vfx {
  private readonly parts: Particle[] = Array.from({ length: PARTICLE_POOL }, () => ({
    on: false, kind: 'chip' as ParticleKind, x: 0, y: 0, age: 0, vx: 0, vy: 0, g: 0, drag: 0, rot: 0, vr: 0,
    size: 1, life: 1, delay: 0, color: '#fff', color2: '#fff', ang: 0, angV: 0, rad: 0, radV: 0,
  }));
  private readonly coins: Coin[] = Array.from({ length: COIN_POOL }, () => ({
    on: false, gem: false, sx: 0, sy: 0, mx: 0, my: 0, tx: 0, ty: 0, age: 0, dur: 1, size: 20,
  }));
  private readonly texts: Floater[] = Array.from({ length: TEXT_POOL }, () => ({
    on: false, lane: 'grade' as Lane, text: '', badge: '', style: 'good' as TextStyle, x: 0, y: 0, size: 20, age: 0, life: 1,
  }));
  private readonly rays: Ray[] = Array.from({ length: RAY_POOL }, () => ({
    on: false, x: 0, y: 0, radius: 100, color: null as string | null, age: 0, life: 1,
  }));
  private readonly banners: Banner[] = Array.from({ length: BANNER_QUEUE }, () => ({
    on: false, age: 0, title: '', sub: '', color: '#fff', color2: '#fff', life: 1.7,
  }));
  private head = 0; // banner currently showing
  private cursor = 0;
  private time = 0;
  private flashColor = '#FFFFFF';
  private flashAge = 1;
  private flashLife = 0;
  private flashPeak = 0;

  /** Called when a flying coin or gem reaches its HUD target. */
  onArrive: (kind: 'coin' | 'gem') => void = () => {};

  clear(): void {
    for (const p of this.parts) p.on = false;
    for (const c of this.coins) c.on = false;
    for (const t of this.texts) t.on = false;
    for (const r of this.rays) r.on = false;
    for (const b of this.banners) b.on = false;
    this.flashLife = 0;
  }

  count(): number {
    let n = 0;
    for (const p of this.parts) if (p.on) n++;
    for (const c of this.coins) if (c.on) n++;
    return n;
  }

  emit(kind: ParticleKind, x: number, y: number, o: ParticleOpts = {}): void {
    let slot: Particle | null = null;
    for (let i = 0; i < PARTICLE_POOL; i++) {
      const p = this.parts[(this.cursor + i) % PARTICLE_POOL]!;
      if (!p.on) {
        slot = p;
        this.cursor = (this.cursor + i + 1) % PARTICLE_POOL;
        break;
      }
    }
    if (!slot) {
      slot = this.parts[this.cursor]!;
      this.cursor = (this.cursor + 1) % PARTICLE_POOL;
    }
    slot.on = true;
    slot.kind = kind;
    slot.x = x;
    slot.y = y;
    slot.delay = o.delay ?? 0;
    slot.age = -slot.delay;
    slot.vx = o.vx ?? 0;
    slot.vy = o.vy ?? 0;
    slot.g = o.g ?? 0;
    slot.drag = o.drag ?? 0;
    slot.rot = o.rot ?? rand(0, TAU);
    slot.vr = o.vr ?? 0;
    slot.size = o.size ?? 8;
    slot.life = o.life ?? 0.8;
    slot.color = o.color ?? '#FFFFFF';
    slot.color2 = o.color2 ?? '#FFFFFF';
    slot.ang = o.ang ?? 0;
    slot.angV = o.angV ?? 0;
    slot.rad = o.rad ?? 0;
    slot.radV = o.radV ?? 0;
  }

  // ---------- composite emitters ----------

  /** Radial spray of one kind of debris. angle/spread in radians (0 = right, -PI/2 = up). */
  spray(
    kind: ParticleKind, x: number, y: number, n: number,
    o: ParticleOpts & { speed: [number, number]; angle?: number; spread?: number },
  ): void {
    const angle = o.angle ?? -Math.PI / 2;
    const spread = o.spread ?? TAU;
    const size = o.size ?? 8;
    const life = o.life ?? 0.8;
    for (let i = 0; i < n; i++) {
      const a = angle + ((i + rand(0.15, 0.85)) / n - 0.5) * spread;
      const v = rand(o.speed[0], o.speed[1]);
      this.emit(kind, x, y, {
        ...o,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        size: size * rand(0.65, 1.3),
        life: life * rand(0.75, 1.2),
        vr: o.vr ?? rand(-9, 9),
        rot: o.rot ?? rand(0, TAU),
      });
    }
  }

  burst(x: number, y: number, size: number, color = '#FFE45C'): void {
    // born part-grown so it reads even while hit-stop holds the frame
    this.emit('burst', x, y, { size, life: 0.26, color, delay: -0.07 });
  }

  ring(x: number, y: number, size: number, color: string, life = 0.45, delay = 0): void {
    this.emit('ring', x, y, { size, life, color, delay });
  }

  flash(color: string, peak: number, life: number): void {
    this.flashColor = color;
    this.flashPeak = peak;
    this.flashLife = life;
    this.flashAge = 0;
  }

  raysAt(x: number, y: number, radius: number, color: string | null, life: number): void {
    const r = this.rays.find((q) => !q.on) ?? this.rays[0]!;
    r.on = true;
    r.x = x;
    r.y = y;
    r.radius = radius;
    r.color = color;
    r.age = 0;
    r.life = life;
  }

  say(lane: Lane, text: string, style: TextStyle, x: number, y: number, size: number, life = 1.05, badge = ''): void {
    let slot = this.texts.find((t) => t.on && t.lane === lane);
    slot ??= this.texts.find((t) => !t.on) ?? this.texts[0]!;
    slot.on = true;
    slot.lane = lane;
    slot.text = text;
    slot.badge = badge;
    slot.style = style;
    slot.x = x;
    slot.y = y;
    slot.size = size;
    slot.age = lane === 'grade' ? 0.09 : 0;
    slot.life = life;
  }

  banner(spec: BannerSpec): void {
    // drop an identical banner that is already queued
    if (this.banners.some((b) => b.on && b.title === spec.title)) return;
    for (let i = 0; i < BANNER_QUEUE; i++) {
      const b = this.banners[(this.head + i) % BANNER_QUEUE]!;
      if (b.on) continue;
      b.on = true;
      b.age = 0;
      b.title = spec.title;
      b.sub = spec.sub ?? '';
      b.color = spec.color;
      b.color2 = spec.color2;
      b.life = spec.life ?? 1.7;
      return;
    }
  }

  /** Launch n coin or gem icons on arcs from (x, y) into the HUD target. */
  fly(kind: 'coin' | 'gem', n: number, x: number, y: number, tx: number, ty: number, spread: number): void {
    let launched = 0;
    for (const c of this.coins) {
      if (launched >= n) break;
      if (c.on) continue;
      const a = rand(0, TAU);
      const d = rand(spread * 0.4, spread);
      c.on = true;
      c.gem = kind === 'gem';
      c.sx = x;
      c.sy = y;
      c.mx = x + Math.cos(a) * d * 1.5;
      c.my = y + Math.sin(a) * d - spread * 0.55;
      c.tx = tx;
      c.ty = ty;
      c.age = -launched * 0.045;
      c.dur = rand(0.6, 0.78);
      c.size = kind === 'gem' ? 23 : 22;
      launched++;
    }
    // Pool exhausted: still report the pickup so the HUD reacts.
    if (launched === 0 && n > 0) this.onArrive(kind);
  }

  update(dt: number): void {
    this.time += dt;
    this.flashAge += dt;
    for (const p of this.parts) {
      if (!p.on) continue;
      const before = p.age;
      p.age += dt;
      if (p.age < 0) continue;
      const step = before < 0 ? p.age : dt;
      if (p.age >= p.life) {
        p.on = false;
        continue;
      }
      p.vy += p.g * step;
      if (p.drag > 0) {
        const k = Math.max(0, 1 - p.drag * step);
        p.vx *= k;
        p.vy *= k;
      }
      p.x += p.vx * step;
      p.y += p.vy * step;
      p.rot += p.vr * step;
      p.ang += p.angV * step;
      p.rad += p.radV * step;
    }
    for (const c of this.coins) {
      if (!c.on) continue;
      c.age += dt;
      if (c.age >= c.dur) {
        c.on = false;
        this.emit('twinkle', c.tx, c.ty, { size: 12, life: 0.25, color: c.gem ? '#BFFFF3' : '#FFF3B0' });
        this.onArrive(c.gem ? 'gem' : 'coin');
      }
    }
    for (const t of this.texts) {
      if (!t.on) continue;
      t.age += dt;
      if (t.age >= t.life) t.on = false;
    }
    for (const r of this.rays) {
      if (!r.on) continue;
      r.age += dt;
      if (r.age >= r.life) r.on = false;
    }
    const b = this.banners[this.head]!;
    if (b.on) {
      b.age += dt;
      if (b.age >= b.life) {
        b.on = false;
        this.head = (this.head + 1) % BANNER_QUEUE;
      }
    } else if (this.banners.some((q) => q.on)) {
      this.head = (this.head + 1) % BANNER_QUEUE;
    }
  }

  /** Light rays that sit behind the geode. */
  drawRays(ctx: Ctx): void {
    for (const r of this.rays) {
      if (!r.on) continue;
      const p = r.age / r.life;
      const alpha = Math.min(1, p * 8) * (1 - easeInCubic(p));
      const radius = r.radius * (0.55 + 0.45 * easeOutCubic(Math.min(1, p * 3)));
      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.rotate(this.time * 0.6);
      ctx.globalCompositeOperation = 'lighter';
      const n = 12;
      for (let i = 0; i < n; i++) {
        const color = r.color ?? PRISM[i % PRISM.length]!;
        const a = (i / n) * TAU;
        const half = i % 2 === 0 ? 0.13 : 0.08;
        const g = ctx.createRadialGradient(0, 0, radius * 0.15, 0, 0, radius);
        g.addColorStop(0, color);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.globalAlpha = alpha * 0.55;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, radius, a - half, a + half);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  drawParticles(ctx: Ctx): void {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const p of this.parts) {
      if (p.on && p.age >= 0) this.drawOne(ctx, p);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  private drawOne(ctx: Ctx, p: Particle): void {
    const k = p.age / p.life;
    const fade = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
    const s = p.size;
    ctx.globalAlpha = clamp(fade, 0, 1);
    switch (p.kind) {
      case 'chip': {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.beginPath();
        poly(ctx, [-s, -s * 0.3, -s * 0.2, -s * 0.85, s * 0.9, -s * 0.35, s * 0.55, s * 0.7, -s * 0.55, s * 0.62]);
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.32)';
        ctx.beginPath();
        poly(ctx, [-s, -s * 0.3, -s * 0.2, -s * 0.85, s * 0.9, -s * 0.35, -s * 0.1, -s * 0.1]);
        ctx.fill();
        ctx.beginPath();
        poly(ctx, [-s, -s * 0.3, -s * 0.2, -s * 0.85, s * 0.9, -s * 0.35, s * 0.55, s * 0.7, -s * 0.55, s * 0.62]);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.restore();
        break;
      }
      case 'shard': {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.beginPath();
        poly(ctx, [0, -s * 1.5, s * 0.55, -s * 0.1, 0, s * 0.9, -s * 0.55, -s * 0.1]);
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = p.color2;
        ctx.beginPath();
        poly(ctx, [0, -s * 1.3, -s * 0.42, -s * 0.1, 0, s * 0.2]);
        ctx.fill();
        ctx.restore();
        break;
      }
      case 'spark': {
        const len = 0.045;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = s * (1 - k);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * len, p.y - p.vy * len);
        ctx.stroke();
        break;
      }
      case 'twinkle': {
        const r = s * Math.sin(Math.PI * Math.min(1, k * 1.05));
        sparkle(ctx, p.x, p.y, r * 1.35, p.color, p.vr * p.age * 0.15);
        sparkle(ctx, p.x, p.y, r * 0.6, '#FFFFFF', 0.78);
        break;
      }
      case 'burst': {
        const grow = easeOutBack(Math.min(1, k * 2.2), 2.4);
        const r = s * grow * (1 - 0.25 * k);
        ctx.globalAlpha = k < 0.55 ? 1 : 1 - (k - 0.55) / 0.45;
        ctx.beginPath();
        starPath(ctx, p.x, p.y, r, r * 0.46, 10, p.rot);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.beginPath();
        starPath(ctx, p.x, p.y, r * 0.58, r * 0.3, 10, p.rot + 0.31);
        ctx.fillStyle = p.color;
        ctx.fill();
        break;
      }
      case 'ring': {
        const r = s * easeOutCubic(k);
        ctx.globalAlpha = 1 - k;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.5 + 7 * (1 - k);
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, TAU);
        ctx.stroke();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2.4 * (1 - k);
        ctx.stroke();
        break;
      }
      case 'dust': {
        const r = s * (0.6 + easeOutCubic(k));
        ctx.globalAlpha = (1 - k) * 0.55;
        ctx.drawImage(glowSprite(p.color), p.x - r, p.y - r * 0.7, r * 2, r * 1.4);
        break;
      }
      case 'mote': {
        const r = s * (1 + 0.3 * Math.sin(p.age * 12 + p.rot));
        ctx.globalAlpha = Math.sin(Math.PI * k);
        ctx.drawImage(glowSprite(p.color), p.x - r * 2.2, p.y - r * 2.2, r * 4.4, r * 4.4);
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 0.4, 0, TAU);
        ctx.fill();
        break;
      }
      case 'confetti': {
        ctx.save();
        ctx.translate(p.x + Math.sin(p.age * 5 + p.rot) * 5, p.y);
        ctx.rotate(p.rot);
        const h = s * 0.62 * Math.abs(Math.cos(p.age * 7 + p.rot)) + 1.5;
        ctx.fillStyle = p.color;
        ctx.fillRect(-s / 2, -h / 2, s, h);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1;
        ctx.strokeRect(-s / 2, -h / 2, s, h);
        ctx.restore();
        break;
      }
      case 'clover': {
        const x = p.x + Math.cos(p.ang) * p.rad;
        const y = p.y + Math.sin(p.ang) * p.rad * 0.5 - p.age * 20;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(p.rot);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.5;
        ctx.fillStyle = p.color;
        for (let i = 0; i < 4; i++) {
          ctx.rotate(Math.PI / 2);
          ctx.beginPath();
          heartPath(ctx, 0, -s * 0.72, s * 0.64);
          ctx.fill();
          ctx.stroke();
        }
        sparkle(ctx, 0, 0, s * 0.55, '#FFFFFF');
        ctx.restore();
        break;
      }
      case 'gear': {
        ctx.beginPath();
        gearPath(ctx, p.x, p.y, s, 8, p.rot);
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(p.x, p.y, s * 0.32, 0, TAU);
        ctx.fillStyle = '#5A3D12';
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'heart': {
        const pop = s * easeOutBack(Math.min(1, p.age / 0.25));
        const x = p.x + Math.sin(p.age * 6 + p.rot) * 6;
        ctx.beginPath();
        heartPath(ctx, x, p.y, pop);
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(x - pop * 0.45, p.y - pop * 0.35, pop * 0.18, 0, TAU);
        ctx.fill();
        break;
      }
      case 'rain': {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.scale(Math.abs(Math.cos(p.age * 6 + p.rot)) * 0.85 + 0.15, 1);
        ctx.drawImage(coinSprite(), -s, -s, s * 2, s * 2);
        ctx.restore();
        break;
      }
      case 'star5': {
        const pop = s * easeOutBack(Math.min(1, p.age / 0.32), 3);
        const rot = -Math.PI / 2 + (1 - Math.min(1, p.age / 0.32)) * 2.4;
        ctx.drawImage(glowSprite('#FFD452'), p.x - pop * 2, p.y - pop * 2, pop * 4, pop * 4);
        ctx.beginPath();
        starPath(ctx, p.x, p.y, pop, pop * 0.48, 5, rot);
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.6;
        ctx.stroke();
        ctx.beginPath();
        starPath(ctx, p.x - pop * 0.08, p.y - pop * 0.12, pop * 0.48, pop * 0.24, 5, rot);
        ctx.fillStyle = '#FFF6B8';
        ctx.fill();
        break;
      }
    }
  }

  drawCoins(ctx: Ctx): void {
    for (const c of this.coins) {
      if (!c.on || c.age < 0) continue;
      const u = c.age / c.dur;
      const t = u * u * (1.6 - 0.6 * u); // burst out, then magnetise in
      const x = lerp(lerp(c.sx, c.mx, t), lerp(c.mx, c.tx, t), t);
      const y = lerp(lerp(c.sy, c.my, t), lerp(c.my, c.ty, t), t);
      const size = c.size * easeOutBack(Math.min(1, u * 5)) * (u > 0.82 ? 1 - (u - 0.82) * 1.6 : 1);
      const flip = c.gem ? 1 : Math.abs(Math.cos(c.age * 11)) * 0.7 + 0.3;
      ctx.drawImage(c.gem ? gemSprite() : coinSprite(), x - (size * flip) / 2, y - size / 2, size * flip, size);
    }
  }

  drawFlash(ctx: Ctx, b: Bounds): void {
    if (this.flashAge >= this.flashLife) return;
    ctx.save();
    ctx.globalAlpha = this.flashPeak * (1 - this.flashAge / this.flashLife) ** 2;
    ctx.fillStyle = this.flashColor;
    ctx.fillRect(0, 0, b.width, b.height);
    ctx.restore();
  }

  drawText(ctx: Ctx, b: Bounds): void {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (const t of this.texts) if (t.on) this.drawFloater(ctx, t, b);
    // the headline sits on top: where space is tight it covers text rather than mixing with it
    this.drawBanner(ctx, b);
    ctx.restore();
  }

  private drawFloater(ctx: Ctx, t: Floater, b: Bounds): void {
    const k = t.age / t.life;
    const pop = easeOutBack(Math.min(1, t.age / 0.2), 2.6);
    const rise = easeOutCubic(k) * 12;
    let size = t.size;
    ctx.font = displayFont(size);
    let tw = ctx.measureText(t.text).width;
    const icon = t.style === 'coins' || t.style === 'gems' ? size * 0.95 : 0;
    const badgeW = t.badge ? size * 1.5 : 0;
    // floating text never slides under the HUD rail
    const left = t.y - size < b.railBottom ? b.railWidth : 4;
    const max = b.width - left - 16;
    const total = (): number => tw + icon + badgeW;
    // 1.2 is the overshoot of the pop-in, so the text stays inside even at its largest
    if (total() * 1.2 > max) {
      size *= max / (total() * 1.2);
      ctx.font = displayFont(size);
      tw = ctx.measureText(t.text).width;
    }
    const full = tw + (icon ? size * 0.95 : 0) + (t.badge ? size * 1.5 : 0);
    const half = (full / 2) * 1.2 + 4;
    const x = clamp(t.x, left + half, Math.max(left + half, b.width - half));
    const shake = t.style === 'miss' ? Math.sin(t.age * 46) * 5 * Math.max(0, 1 - t.age * 3) : 0;

    ctx.save();
    ctx.globalAlpha = k > 0.74 ? 1 - (k - 0.74) / 0.26 : 1;
    ctx.translate(x + shake, t.y - rise);
    ctx.scale(pop, pop);
    if (t.style === 'jackpot' || t.style === 'perfect') ctx.rotate(Math.sin(t.age * 9) * 0.035 * (1 - k) - 0.03);

    const iconW = icon ? size * 0.95 : 0;
    const cx = -full / 2 + iconW + tw / 2;
    if (icon) {
      const img = t.style === 'coins' ? coinSprite() : gemSprite();
      ctx.drawImage(img, -full / 2 - size * 0.08, -size * 0.45, size * 0.86, size * 0.86);
    }

    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(4, size * 0.24);
    ctx.strokeText(t.text, cx, size * 0.11);
    ctx.strokeText(t.text, cx, 0);
    const [top, bottom] = TEXT_FILL[t.style];
    let fill: CanvasGradient;
    if (t.style === 'jackpot') {
      fill = ctx.createLinearGradient(cx - tw / 2, 0, cx + tw / 2, 0);
      const shift = Math.floor(t.age * 14);
      for (let i = 0; i < PRISM.length; i++) fill.addColorStop(i / (PRISM.length - 1), PRISM[(i + shift) % PRISM.length]!);
    } else {
      fill = ctx.createLinearGradient(0, -size * 0.45, 0, size * 0.45);
      fill.addColorStop(0.25, top);
      fill.addColorStop(0.8, bottom);
    }
    ctx.fillStyle = fill;
    ctx.fillText(t.text, cx, 0);

    if (t.badge) {
      const bx = cx + tw / 2 + size * 0.78;
      const r = size * 0.56 * easeOutBack(clamp((t.age - 0.08) / 0.2, 0, 1), 3);
      if (r > 1) {
        ctx.beginPath();
        starPath(ctx, bx, 0, r * 1.22, r * 0.96, 12, t.age * 2);
        ctx.fillStyle = '#FF5D4D';
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.font = displayFont(r * 1.05);
        ctx.fillStyle = '#FFF4DC';
        ctx.fillText(t.badge, bx, r * 0.06);
      }
    }
    ctx.restore();
  }

  private drawBanner(ctx: Ctx, b: Bounds): void {
    const n = this.banners[this.head]!;
    if (!n.on) return;
    const inK = easeOutBack(Math.min(1, n.age / 0.3), 2);
    const outK = clamp((n.age - (n.life - 0.25)) / 0.25, 0, 1);
    const h = n.sub ? 64 : 52;
    let w = Math.min(b.width - 44, 330);
    let cx = b.width / 2;
    // on small screens the ribbon moves aside rather than tuck its end under the HUD rail
    if (b.bannerY - h / 2 < b.railBottom && cx - w / 2 < b.railWidth) {
      w = b.width - b.railWidth - 16;
      cx = b.railWidth + 4 + w / 2;
    }
    let titleSize = n.sub ? 28 : 31;
    ctx.save();
    ctx.translate(cx, b.bannerY);
    ctx.globalAlpha = 1 - outK;
    ctx.scale(0.3 + 0.7 * inK, (0.3 + 0.7 * inK) * (1 - outK * 0.5));
    const half = w / 2;
    // folded tails (stay inside the canvas)
    const tail = Math.min(18, b.width - cx - w / 2 - 3);
    ctx.lineWidth = 3;
    ctx.strokeStyle = INK;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      poly(ctx, [
        side * (half - 14), -h / 2 + 12, side * (half + tail), -h / 2 + 12, side * (half + tail - 9), 8,
        side * (half + tail), h / 2 + 8, side * (half - 14), h / 2 + 8,
      ]);
      ctx.fillStyle = n.color2;
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(30,27,46,0.45)';
    ctx.fillRect(-half + 3, -h / 2 + 6, w - 6, h);
    const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    g.addColorStop(0, n.color);
    g.addColorStop(1, n.color2);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.rect(-half, -h / 2, w, h);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.fillRect(-half + 4, -h / 2 + 4, w - 8, h * 0.2);
    ctx.strokeStyle = 'rgba(255,244,220,0.85)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-half + 5, -h / 2 + 5, w - 10, h - 10);
    // travelling glint
    const sweep = ((n.age * 1.1) % 1.3) * (w + 60) - half - 30;
    ctx.save();
    ctx.beginPath();
    ctx.rect(-half, -h / 2, w, h);
    ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    poly(ctx, [sweep, -h / 2, sweep + 22, -h / 2, sweep, h / 2, sweep - 22, h / 2]);
    ctx.fill();
    ctx.restore();

    ctx.font = displayFont(titleSize);
    const tw = ctx.measureText(n.title).width;
    if (tw > w - 56) {
      titleSize *= (w - 56) / tw;
      ctx.font = displayFont(titleSize);
    }
    const ty = n.sub ? -9 : 1;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.strokeText(n.title, 0, ty + 2);
    ctx.strokeText(n.title, 0, ty);
    ctx.fillStyle = '#FFF4DC';
    ctx.fillText(n.title, 0, ty);
    if (n.sub) {
      let sub = 15;
      ctx.font = displayFont(sub);
      const sw = ctx.measureText(n.sub).width;
      if (sw > w - 32) {
        sub *= (w - 32) / sw;
        ctx.font = displayFont(sub);
      }
      ctx.lineWidth = 4;
      ctx.strokeText(n.sub, 0, 18);
      ctx.fillStyle = '#FFE9A8';
      ctx.fillText(n.sub, 0, 18);
    }
    sparkle(ctx, -half + 17, ty, 8 + Math.sin(n.age * 9) * 2.5, '#FFFFFF', n.age);
    sparkle(ctx, half - 17, ty, 8 + Math.cos(n.age * 9) * 2.5, '#FFFFFF', -n.age);
    ctx.restore();
  }
}
