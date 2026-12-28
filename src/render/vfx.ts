/**
 * Pooled particle and feedback engine. Every pool is preallocated; nothing grows.
 * Particles + flying coins never exceed PARTICLE_CAP. The one big message is in Headline.
 */
import { displayFont, INK } from '../shared/theme';
import {
  clamp, easeInCubic, easeOutBack, easeOutCubic, gearPath, heartPath, lerp, poly, rand,
  sparkle, starPath, TAU, type Ctx,
} from './fxMath';
import { Banner } from './fxBanner';
import { Headline } from './fxHeadline';
import {
  coinSprite, drawBurstRays, FLARE_H, FLARE_W, flareSprite, gemSprite, glowSprite, puffSprite, shaftSprite,
} from './fxSprites';
import { GradeWord } from './fxGrade';
import {
  drawStone, drawTail, drawWave, STONE_KINDS, stoneKind, stoneRow,
} from './fxImpact';
import { Label } from './label';
import { PayWord } from './fxPay';

export const PARTICLE_CAP = 180;
const COIN_POOL = 44;
const PARTICLE_POOL = PARTICLE_CAP - COIN_POOL;
const TAG_POOL = 3;
const RAY_POOL = 3;
/** The colour of a shadow on the bench. */
const SHADE = '#1A0A06';

export type ParticleKind =
  | 'chip' | 'shard' | 'spark' | 'twinkle' | 'burst' | 'ring' | 'dust' | 'mote'
  | 'confetti' | 'clover' | 'gear' | 'heart' | 'rain' | 'star5' | 'wisp'
  /** v4: heavy debris that bounces, billowing dust, a ground shock, a lens glint, a light blade, a flame. */
  | 'rock' | 'puff' | 'shock' | 'flare' | 'shaft' | 'flame';

export interface ParticleOpts {
  vx?: number;
  vy?: number;
  g?: number;
  drag?: number;
  rot?: number;
  vr?: number;
  size?: number;
  /** Strength of a ring or a ground shock: 1 unless said otherwise. */
  loud?: number;
  life?: number;
  delay?: number;
  color?: string;
  color2?: string;
  /** Orbiting particles: angle, angular speed and radial growth around (x, y). */
  ang?: number;
  angV?: number;
  rad?: number;
  radV?: number;
  /** Debris bounces on this y (0 = falls away). */
  floor?: number;
}

interface Particle extends Required<ParticleOpts> {
  on: boolean;
  kind: ParticleKind;
  x: number;
  y: number;
  age: number;
}

/** A small label beside something that happened (a buddy's earnings, a purr). */
interface Tag {
  on: boolean;
  label: Label;
  /** What its picture says now, and at which density. */
  painted: string;
  tint: string;
  dpr: number;
  half: number;
  text: string;
  color: string;
  x: number;
  y: number;
  age: number;
}

/** A coin is thrown out, falls and hops on the bench, and is then drawn home. */
interface Coin {
  on: boolean;
  gem: boolean;
  /** Where it is, and how fast it goes. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** What it bounces on (0 = nothing). */
  floor: number;
  /** Where the pull home began, and the way it was going then. */
  hx: number;
  hy: number;
  mx: number;
  my: number;
  tx: number;
  ty: number;
  age: number;
  /** Seconds of free flight before the pull. */
  loose: number;
  dur: number;
  size: number;
  spin: number;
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

const COIN_FALL = 2300;
/** A stone's shadow is gone once it is this far above the bench. */
const SHADOW_REACH = 150;

/** A coin's way home along one axis: it keeps its swing for a moment, then rushes in. */
function flight(from: number, mid: number, to: number, u: number): number {
  const t = u * u * (1.6 - 0.6 * u);
  return lerp(lerp(from, mid, t), lerp(mid, to, t), t);
}

/** Solid bits that would look cut off at the header's edge. */
const DEBRIS: ReadonlySet<ParticleKind> = new Set<ParticleKind>(['chip', 'rock', 'shard', 'confetti', 'spark', 'star5']);

export class Vfx {
  private readonly parts: Particle[] = Array.from({ length: PARTICLE_POOL }, () => ({
    on: false, kind: 'chip' as ParticleKind, x: 0, y: 0, age: 0, vx: 0, vy: 0, g: 0, drag: 0, rot: 0, vr: 0,
    size: 1, life: 1, delay: 0, loud: 1, color: '#fff', color2: '#fff', ang: 0, angV: 0, rad: 0, radV: 0, floor: 0,
  }));
  private readonly coins: Coin[] = Array.from({ length: COIN_POOL }, () => ({
    on: false, gem: false, x: 0, y: 0, vx: 0, vy: 0, floor: 0, hx: 0, hy: 0, mx: 0, my: 0, tx: 0, ty: 0,
    age: 0, loose: 0, dur: 1, size: 20, spin: 0,
  }));
  private readonly tags: Tag[] = Array.from({ length: TAG_POOL }, () => ({
    on: false, label: new Label(), painted: '', tint: '', dpr: 0, half: 0, text: '', color: '#fff', x: 0, y: 0, age: 0,
  }));
  private readonly rays: Ray[] = Array.from({ length: RAY_POOL }, () => ({
    on: false, x: 0, y: 0, radius: 100, color: null as string | null, age: 0, life: 1,
  }));
  readonly headline = new Headline();
  /** Milestone ribbons, shown one after another near the bench. */
  readonly banner = new Banner();
  /** Set by the renderer while a split is opening or Gold Fever runs, so ribbons never cover the find or the total. */
  holdBanner = false;
  /** The game is paused for a tip or a sheet: words wait, unseen, until it closes. */
  hushed = false;
  /** Reduced motion: whole-screen flashes are turned well down. */
  calm = false;
  /** The words on the last blow, and what the find paid. */
  readonly verdict = new GradeWord();
  readonly pay = new PayWord();
  /** Set by the renderer while a great find's words have the top of the stage. */
  words = false;
  /** Everything thrown now waits this much longer (s). */
  lag = 0;
  /** Where the header ends: what flies near it grows faint, so nothing is cut off (px). */
  ceiling = -999;
  /** A ring that grows larger than this is drawn behind the rock (px). */
  wide = 999;
  private cursor = 0;
  private time = 0;
  private flashColor = '#FFFFFF';
  private flashAge = 1;
  private flashLife = 0;
  private flashPeak = 0;

  /** Called when a flying coin or gem reaches its HUD target. */
  onArrive: (kind: 'coin' | 'gem', left: number) => void = () => {};

  clear(): void {
    for (const p of this.parts) p.on = false;
    for (const c of this.coins) c.on = false;
    for (const t of this.tags) t.on = false;
    for (const r of this.rays) r.on = false;
    this.headline.clear();
    this.banner.clear();
    this.flashLife = 0;
    this.verdict.clear();
    this.pay.clear();
  }

  /** A word or a ribbon is in the news band right now. */
  get newsUp(): boolean {
    return !this.hushed && (this.words || this.verdict.up || this.headline.text !== null || this.banner.text !== null);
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
    slot.delay = (o.delay ?? 0) + this.lag;
    slot.age = -slot.delay;
    slot.vx = o.vx ?? 0;
    slot.vy = o.vy ?? 0;
    slot.g = o.g ?? 0;
    slot.drag = o.drag ?? 0;
    slot.rot = o.rot ?? rand(0, TAU);
    slot.vr = o.vr ?? 0;
    slot.size = o.size ?? 8;
    slot.loud = o.loud ?? 1;
    slot.life = o.life ?? 0.8;
    slot.color = o.color ?? '#FFFFFF';
    slot.color2 = o.color2 ?? '#FFFFFF';
    slot.ang = o.ang ?? 0;
    slot.angV = o.angV ?? 0;
    slot.rad = o.rad ?? 0;
    slot.radV = o.radV ?? 0;
    slot.floor = o.floor ?? 0;
  }

  /** A lens glint. size is its half width. */
  flare(x: number, y: number, size: number, color: string, life = 0.34, delay = 0): void {
    this.emit('flare', x, y, { size, color, life, delay: delay - 0.03, rot: 0 });
  }

  /** Blades of light out of a crack, fanned around `angle`. */
  shafts(x: number, y: number, n: number, length: number, color: string, angle: number, spread: number, life: number, delay = 0): void {
    for (let i = 0; i < n; i++) {
      const a = angle + ((i + rand(0.2, 0.8)) / n - 0.5) * spread;
      // rooted a little way out along its own direction, so many blades never pile into a white blot
      this.emit('shaft', x + Math.cos(a) * length * 0.2, y + Math.sin(a) * length * 0.2, {
        rot: a, size: length * rand(0.65, 1.15), color, life: life * rand(0.8, 1.15), delay: delay + rand(0, 0.05),
        vr: rand(-0.35, 0.35),
      });
    }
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
    // `emit` copies what it is given, so one set of options serves the whole spray
    const one: ParticleOpts = { ...o };
    for (let i = 0; i < n; i++) {
      const a = angle + ((i + rand(0.15, 0.85)) / n - 0.5) * spread;
      const v = rand(o.speed[0], o.speed[1]);
      one.vx = Math.cos(a) * v;
      one.vy = Math.sin(a) * v;
      one.size = size * rand(0.65, 1.3);
      one.life = life * rand(0.75, 1.2);
      one.vr = o.vr ?? rand(-9, 9);
      one.rot = o.rot ?? rand(0, TAU);
      this.emit(kind, x, y, one);
    }
  }

  burst(x: number, y: number, size: number, color = '#FFE45C'): void {
    // born part-grown so it reads even while hit-stop holds the frame
    this.emit('burst', x, y, { size, life: 0.26, color, delay: -0.07 });
  }

  ring(x: number, y: number, size: number, color: string, life = 0.45, delay = 0, loud = 1): void {
    this.emit('ring', x, y, { size, life, color, delay, loud });
  }

  flash(color: string, peak: number, life: number): void {
    this.flashColor = color;
    this.flashPeak = this.calm ? peak * 0.4 : peak;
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

  tag(text: string, color: string, x: number, y: number): void {
    const slot = this.tags.find((t) => !t.on) ?? this.tags[0]!;
    slot.on = true;
    slot.text = text;
    slot.color = color;
    slot.x = x;
    slot.y = y;
    slot.age = 0;
  }

  /** A stream of sparks that arcs from one spot to another (towards a DOM badge). */
  stream(x: number, y: number, tx: number, ty: number, n: number, color: string, delay = 0): void {
    for (let i = 0; i < n; i++) {
      this.emit('wisp', x + rand(-14, 14), y + rand(-10, 10), {
        vx: tx, vy: ty, rad: rand(-70, 70), size: rand(3.5, 5.5), life: rand(0.5, 0.62),
        delay: delay + i * 0.035, color,
      });
    }
  }

  /**
   * Send n coins or gems out of (x, y), one after another, in an arc to the wallet. A brisk payout is home
   * before the next rock is.
   */
  fly(
    kind: 'coin' | 'gem', n: number, x: number, y: number, tx: number, ty: number, spread: number, delay = 0, brisk = false,
    /** Out from behind the sum to both sides of the rock, clear of the crystal. */
    aside = false,
  ): void {
    let launched = 0;
    const apart = brisk ? Math.min(0.026, 0.22 / n) : 0.042;
    const push = this.calm ? 0.45 : 1;
    for (const c of this.coins) {
      if (launched >= n) break;
      if (c.on) continue;
      // fanned evenly to both sides; every other one is thrown high, the rest low enough to hop
      const side = (launched % 2 ? 1 : -1) * (0.4 + 0.6 * (((launched * 0.618) % 1) * 0.8 + rand(0, 0.2)));
      c.on = true;
      c.gem = kind === 'gem';
      c.x = x + side * spread * (aside ? 0.75 : 0.4); // from beside the crystal, never through it
      c.y = y;
      c.vx = side * spread * 2.5 * push;
      c.vy = -rand(260, 400) * push;
      c.tx = tx;
      c.ty = ty;
      c.age = -delay - launched * apart;
      c.loose = 0.16;
      c.dur = c.loose + (brisk ? rand(0.25, 0.29) : rand(0.36, 0.44));
      c.size = 23;
      c.spin = rand(0, 3);
      launched++;
    }
    // Pool exhausted: still report the pickup so the HUD reacts.
    if (launched === 0 && n > 0) this.onArrive(kind, 0);
  }

  /** How many of a kind are still in the air. */
  private aloft(gem: boolean): number {
    let n = 0;
    for (const c of this.coins) if (c.on && c.gem === gem) n++;
    return n;
  }

  /** dt is the world's time (slowed by hit-stop); real is the wall's, for words and flashes. */
  update(dt: number, real: number = dt): void {
    this.time += dt;
    this.flashAge += real;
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
      if (p.kind === 'wisp') continue; // vx/vy hold its destination
      p.vy += p.g * step;
      if (p.floor > 0 && p.vy > 0 && p.y >= p.floor) {
        p.y = p.floor;
        // the first landing of a heavy piece raises a little dust
        if (p.kind === 'rock' && p.vy > 330 && p.size > 7) {
          this.emit('puff', p.x, p.floor + 2, { vy: -14, vx: p.vx * 0.12, drag: 3, size: p.size * 0.9, life: 0.32, color: '#F1DDBB' });
        }
        p.vy *= -0.42;
        p.vx *= 0.62;
        p.vr *= 0.55;
        if (p.vy > -40) p.vy = p.vx = p.vr = p.g = 0; // settled
      }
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
      const was = c.age;
      c.age += dt;
      if (c.age < 0) continue;
      if (was < c.loose) {
        const step = Math.min(dt, c.age);
        c.vy += COIN_FALL * step;
        c.x += c.vx * step;
        c.y += c.vy * step;
        // it keeps its swing as the pull takes over
        c.hx = c.x;
        c.hy = c.y;
        c.mx = c.x + c.vx * 0.09;
        c.my = c.y + Math.min(c.vy, 0) * 0.09 - 14;
      }
      if (c.age >= c.dur) {
        c.on = false;
        this.emit('twinkle', c.tx, c.ty, { size: 17, life: 0.3, color: c.gem ? '#BFFFF3' : '#FFF3B0' });
        this.ring(c.tx, c.ty, 24, c.gem ? '#5CF5D8' : '#FFD452', 0.25);
        this.onArrive(c.gem ? 'gem' : 'coin', this.aloft(c.gem));
      }
    }
    for (const t of this.tags) {
      if (!t.on) continue;
      t.age += dt;
      if (t.age >= 0.95) t.on = false;
    }
    // one word at a time: news waits while the blow or the find is being named
    const taken = this.words || this.verdict.up;
    if (!this.hushed && !taken) this.headline.update(real);
    this.verdict.update(real);
    this.pay.update(dt); // in step with its coins
    // ribbons take turns with the grade words for the one band at the top
    if (!taken && !this.hushed) this.banner.update(real, !this.holdBanner && !this.headline.busy);
    for (const r of this.rays) {
      if (!r.on) continue;
      r.age += dt;
      if (r.age >= r.life) r.on = false;
    }
  }

  private behind(p: Particle): boolean {
    return p.kind === 'ring' && p.size > this.wide;
  }

  /** Light rays and wide rings that sit behind the geode. */
  drawRays(ctx: Ctx): void {
    for (const p of this.parts) if (p.on && p.age >= 0 && this.behind(p)) this.drawOne(ctx, p);
    ctx.globalAlpha = 1;
    for (const r of this.rays) {
      if (!r.on) continue;
      const p = r.age / r.life;
      const alpha = Math.min(1, p * 8) * (1 - easeInCubic(p));
      const radius = r.radius * 0.92 * (0.55 + 0.45 * easeOutCubic(Math.min(1, p * 3)));
      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.rotate(this.time * 0.6);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * 0.55;
      ctx.scale(radius, radius);
      drawBurstRays(ctx, r.color);
      ctx.restore();
    }
  }

  drawParticles(ctx: Ctx): void {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    this.drawShadows(ctx);
    for (const p of this.parts) {
      if (p.on && p.age >= 0 && !this.behind(p)) this.drawOne(ctx, p);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  /** The nearer a stone is to the bench, the darker and tighter the shadow it throws there. */
  private drawShadows(ctx: Ctx): void {
    const dark = glowSprite(SHADE);
    for (const p of this.parts) {
      if (!p.on || p.age < 0 || p.floor <= 0 || (p.kind !== 'rock' && p.kind !== 'chip')) continue;
      const near = 1 - (p.floor - p.y) / SHADOW_REACH;
      if (near <= 0.05) continue;
      const k = p.age / p.life;
      const w = p.size * (2.9 - near * 0.9);
      ctx.globalAlpha = 0.75 * near * near * (k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1);
      ctx.drawImage(dark, p.x - w, p.floor + p.size * 0.55 - w * 0.2, w * 2, w * 0.4);
    }
  }

  /** Ask for every picture the particles and rays now alive will need, for painting ahead of time. */
  rehearse(ctx: Ctx): void {
    this.drawRays(ctx);
    glowSprite(SHADE);
    for (const p of this.parts) {
      if (!p.on) continue;
      // which of the stones a piece shows follows from its random size
      if (p.kind === 'chip' || p.kind === 'rock') for (let v = 0; v < STONE_KINDS; v++) stoneRow(p.color, v);
      if (p.kind === 'rock') puffSprite('#F1DDBB');
      p.age = p.life * 0.3;
      this.drawOne(ctx, p);
    }
  }

  private drawOne(ctx: Ctx, p: Particle): void {
    const k = p.age / p.life;
    const fade = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
    const s = p.size;
    ctx.globalAlpha = clamp(fade, 0, 1);
    if (DEBRIS.has(p.kind)) {
      const veil = clamp((p.y - s - this.ceiling) / 24, 0, 1);
      if (veil <= 0) return;
      ctx.globalAlpha *= veil;
    }
    switch (p.kind) {
      case 'chip':
      case 'rock': {
        // it turns by changing its picture, so the light on it never turns with it
        drawStone(ctx, p.color, stoneKind(p.size, p.life), p.rot, p.x, p.y, s * (p.kind === 'rock' ? 1.3 : 1.2));
        break;
      }
      case 'puff': {
        const r = s * (0.55 + 0.95 * easeOutCubic(k));
        ctx.globalAlpha = (1 - k) * (1 - k) * 0.9;
        ctx.drawImage(puffSprite(p.color), p.x - r, p.y - r * 0.82, r * 2, r * 1.64);
        break;
      }
      case 'shock':
        drawWave(ctx, p.x, p.y, s * (0.3 + 0.7 * easeOutCubic(k)), 0.22, k, p.color, p.loud);
        break;
      case 'flare': {
        const grow = easeOutBack(Math.min(1, p.age / 0.09), 2);
        const w = s * 2 * grow * (1 - 0.25 * k);
        const h = w * (FLARE_H / FLARE_W) * (1 - 0.5 * k);
        ctx.globalAlpha = 1 - easeInCubic(k);
        ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(flareSprite(p.color), p.x - w / 2, p.y - h / 2, w, h);
        ctx.globalCompositeOperation = 'source-over';
        break;
      }
      case 'shaft': {
        const len = s * easeOutCubic(Math.min(1, k * 3.2));
        const w = s * 0.34 * (1 - 0.5 * k);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot + p.vr * p.age + Math.PI / 2);
        ctx.globalAlpha = 0.8 * Math.min(1, k * 10) * (1 - easeInCubic(k));
        ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(shaftSprite(p.color), -w / 2, -len, w, len);
        ctx.restore();
        break;
      }
      case 'flame': {
        const r = s * (1 - 0.65 * k) * easeOutBack(Math.min(1, p.age / 0.12));
        const x = p.x + Math.sin(p.age * 13 + p.rot) * r * 0.35;
        ctx.globalAlpha = Math.min(1, (1 - k) * 1.6);
        ctx.drawImage(glowSprite(p.color), x - r * 1.5, p.y - r * 2.4, r * 3, r * 4);
        ctx.drawImage(glowSprite('#FFF0A0'), x - r * 0.55, p.y - r * 0.7, r * 1.1, r * 1.5);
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
      case 'ring':
        // born around the blow, never as a small target on top of the find
        drawWave(ctx, p.x, p.y, s * (0.3 + 0.7 * easeOutCubic(k)), 1, k, p.color, p.loud);
        break;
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
      case 'wisp': {
        const u = k * k * (2 - k); // eases out of the start, rushes into the target
        const bow = Math.sin(Math.PI * u) * p.rad;
        const x = lerp(p.x, p.vx, u) + bow;
        const y = lerp(p.y, p.vy, u) - Math.abs(bow) * 0.4;
        const r = s * (1 - 0.3 * u);
        ctx.globalAlpha = 1;
        ctx.drawImage(glowSprite(p.color), x - r * 3, y - r * 3, r * 6, r * 6);
        sparkle(ctx, x, y, r * 1.6, '#FFFFFF', p.rot);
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
      const img = c.gem ? gemSprite() : coinSprite();
      const home = clamp((c.age - c.loose) / (c.dur - c.loose), 0, 1);
      const size = c.size * 1.08 * easeOutBack(Math.min(1, c.age / 0.1)) * (home > 0.75 ? 1 - (home - 0.75) * 1.3 : 1);
      let x = c.x;
      let y = c.y;
      if (home > 0) {
        x = flight(c.hx, c.mx, c.tx, home);
        y = flight(c.hy, c.my, c.ty, home);
        const back = Math.max(0, home - 0.17);
        drawTail(ctx, c.gem, flight(c.hx, c.mx, c.tx, back), flight(c.hy, c.my, c.ty, back), x, y, size * 0.95, Math.min(1, home * 4));
      }
      ctx.globalAlpha = 1;
      const flip = c.gem ? 1 : Math.abs(Math.cos(c.age * 13 + c.spin)) * 0.72 + 0.28;
      ctx.drawImage(img, x - (size * flip) / 2, y - size / 2, size * flip, size);
    }
  }

  drawFlash(ctx: Ctx, width: number, height: number): void {
    if (this.flashAge >= this.flashLife) return;
    ctx.save();
    ctx.globalAlpha = this.flashPeak * (1 - this.flashAge / this.flashLife) ** 2;
    ctx.fillStyle = this.flashColor;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  /** The small tags, then the headline. */
  drawText(ctx: Ctx, x: number, y: number, maxWidth: number, maxHeight: number, width: number, dpr: number): void {
    for (const t of this.tags) {
      // room for a usual label is found with the first frame, not in the middle of a break
      if (!t.dpr) t.label.reserve(170, 26, dpr);
      if (!t.on) {
        t.dpr ||= dpr;
        continue;
      }
      if (t.painted !== t.text || t.tint !== t.color || t.dpr !== dpr) this.writeTag(ctx, t, dpr);
      const k = t.age / 0.95;
      ctx.globalAlpha = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
      // a tag beside something at the edge of the screen stays whole
      const tx = Math.min(Math.max(t.x, t.half), Math.max(t.half, width - t.half));
      t.label.draw(ctx, tx, t.y - easeOutCubic(k) * 10);
    }
    ctx.globalAlpha = 1;
    if (!this.words && !this.hushed) this.headline.draw(ctx, x, y, maxWidth, maxHeight, width, dpr);
  }

  private writeTag(ctx: Ctx, t: Tag, dpr: number): void {
    ctx.font = displayFont(15);
    const w = ctx.measureText(t.text).width;
    t.half = w / 2 + 3;
    t.painted = t.text;
    t.tint = t.color;
    t.dpr = dpr;
    t.label.paint(w + 8, 26, dpr, (c) => {
      c.font = displayFont(15);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.lineJoin = 'round';
      c.strokeStyle = INK;
      c.lineWidth = 3.5;
      c.strokeText(t.text, 0, 0);
      c.fillStyle = t.color;
      c.fillText(t.text, 0, 0);
    });
  }
}
