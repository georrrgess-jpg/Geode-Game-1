/**
 * The forging of a hammer, played when one is bought, found or evolves: a bar of hot metal is beaten
 * into shape on the anvil with three blows, the white-hot shape leaps up and gathers its element,
 * bursts into the light, then strikes the anvil itself and is raised.
 * One canvas; every glow and particle is painted once into a small sprite and then only blitted.
 */
import { drawHammer, hammerDesign } from '../render/hammerRenderer';
import { sprite } from '../render/sprites';
import type { HammerVisual } from '../shared/types';
import { drawStand, drawStanding, STAND_LOW, standReady } from './hammerStand';
import { clamp01, easeOut, easeOutBack } from './art';

type Ctx = CanvasRenderingContext2D;

/** The smith's three blows. */
const BLOWS = [0.75, 1.3, 1.9] as const;
/** The shaped metal leaves the anvil. */
const RISE = 2.15;
const REVEAL = 2.95;
const WIND = 3.3;
const STRIKE = 3.68;
const LIFT = 3.82;
const DONE = 4.35;

type Mote = 'spark' | 'leaf' | 'chip' | 'bolt' | 'ring' | 'shard' | 'clover' | 'star' | 'coin';
/** How the element moves once the hammer is out. */
type Flow = 'rise' | 'fall' | 'orbit';

interface Theme {
  colors: readonly [string, string, string];
  mote: Mote;
  flow: Flow;
}

const THEMES: Record<HammerVisual, Theme> = {
  wood: { colors: ['#E3A45C', '#B8F27A', '#FFE9B0'], mote: 'leaf', flow: 'fall' },
  iron: { colors: ['#8FC3F0', '#FFD98A', '#FFFFFF'], mote: 'spark', flow: 'rise' },
  brass: { colors: ['#FFC54A', '#E8883A', '#FFF0B0'], mote: 'ring', flow: 'rise' },
  gold: { colors: ['#FFD23F', '#FFF3A0', '#FF9A20'], mote: 'coin', flow: 'fall' },
  plasma: { colors: ['#7CF6FF', '#B77BFF', '#FF8BE8'], mote: 'bolt', flow: 'orbit' },
  magnet: { colors: ['#5CCBFF', '#3B82F6', '#FF5468'], mote: 'bolt', flow: 'orbit' },
  guard: { colors: ['#4CF0A0', '#C9FFE0', '#FFE680'], mote: 'ring', flow: 'orbit' },
  fever: { colors: ['#FF7A18', '#FF3A10', '#FFD04A'], mote: 'spark', flow: 'rise' },
  prism: { colors: ['#FF6FB8', '#6FD3FF', '#FFE066'], mote: 'shard', flow: 'orbit' },
  lucky: { colors: ['#5CF09A', '#A878FF', '#FFE066'], mote: 'clover', flow: 'fall' },
  cosmic: { colors: ['#00E5FF', '#9D6BFF', '#FF7AD9'], mote: 'star', flow: 'orbit' },
  drill: { colors: ['#FF9A1A', '#FFD04A', '#C4CEE0'], mote: 'chip', flow: 'fall' },
  ember: { colors: ['#FF4A10', '#FFB02E', '#C2142A'], mote: 'spark', flow: 'rise' },
  starfall: { colors: ['#BFD8FF', '#FFF3B0', '#C9A6FF'], mote: 'star', flow: 'fall' },
};

// ---------- cached sprites ----------
const cache = new Map<string, HTMLCanvasElement>();

function cached(key: string, size: number, paint: (g: Ctx, s: number) => void): HTMLCanvasElement {
  let c = cache.get(key);
  if (!c) {
    if (cache.size > 80) cache.clear();
    c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    if (g) paint(g, size);
    cache.set(key, c);
  }
  return c;
}

const alphaOf = (hex: string, a: number): string =>
  hex + Math.round(a * 255).toString(16).padStart(2, '0');

const glowSprite = (color: string): HTMLCanvasElement =>
  cached(`glow ${color}`, 128, (g, s) => {
    const r = s / 2;
    const grad = g.createRadialGradient(r, r, 0, r, r, r);
    grad.addColorStop(0, alphaOf(color, 1));
    grad.addColorStop(0.4, alphaOf(color, 0.45));
    grad.addColorStop(1, alphaOf(color, 0));
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
  });

const moteSprite = (kind: Mote, color: string): HTMLCanvasElement =>
  cached(`${kind} ${color}`, 64, (g) => {
    g.drawImage(glowSprite(color), 0, 0, 64, 64);
    g.translate(32, 32);
    g.fillStyle = color;
    g.strokeStyle = color;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const path = (pts: number[]): void => {
      g.beginPath();
      for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i]!, pts[i + 1]!);
      g.closePath();
    };
    const disc = (x: number, y: number, r: number): void => {
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    };
    if (kind === 'spark') {
      disc(0, 0, 8);
      g.fillStyle = '#FFFFFF';
      disc(0, 0, 4);
    } else if (kind === 'leaf') {
      g.beginPath();
      g.moveTo(-18, 0);
      g.quadraticCurveTo(0, -15, 18, 0);
      g.quadraticCurveTo(0, 15, -18, 0);
      g.fill();
    } else if (kind === 'chip') {
      path([-14, -6, 2, -16, 16, -2, 6, 14, -10, 11]);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.65)';
      path([-14, -6, 2, -16, 1, 0]);
      g.fill();
    } else if (kind === 'bolt') {
      path([4, -22, -11, 3, -1, 3, -5, 22, 12, -5, 2, -5]);
      g.fill();
    } else if (kind === 'ring') {
      g.lineWidth = 4;
      g.beginPath();
      for (let i = 0; i < 6; i++) g.lineTo(Math.cos((i * Math.PI) / 3) * 15, Math.sin((i * Math.PI) / 3) * 15);
      g.closePath();
      g.stroke();
    } else if (kind === 'shard') {
      path([0, -22, 9, 0, 0, 22, -9, 0]);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.8)';
      path([0, -22, -9, 0, 0, -2]);
      g.fill();
    } else if (kind === 'clover') {
      for (let i = 0; i < 4; i++) disc(Math.cos((i * Math.PI) / 2) * 8, Math.sin((i * Math.PI) / 2) * 8, 8);
    } else if (kind === 'star') {
      g.beginPath();
      g.moveTo(0, -24);
      for (let i = 1; i <= 4; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 2;
        g.quadraticCurveTo(0, 0, Math.cos(a) * 24, Math.sin(a) * 24);
      }
      g.fill();
    } else {
      disc(0, 0, 14);
      g.fillStyle = '#FFF6C0';
      disc(0, 0, 9);
      g.fillStyle = color;
      disc(0, 0, 4);
    }
  });

const wheelSprite = (color: string): HTMLCanvasElement =>
  cached(`wheel ${color}`, 512, (g, s) => {
    const r = s / 2;
    const grad = g.createRadialGradient(r, r, r * 0.1, r, r, r);
    grad.addColorStop(0, alphaOf(color, 0.75));
    grad.addColorStop(1, alphaOf(color, 0));
    g.fillStyle = grad;
    g.beginPath();
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const half = i % 2 ? 0.07 : 0.13;
      g.moveTo(r, r);
      g.arc(r, r, r, a - half, a + half);
      g.closePath();
    }
    g.fill();
  });

/** The hammer's own outline filled with one colour. */
function silhouette(visual: HammerVisual, color: string): HTMLCanvasElement | null {
  const img = sprite(`hammer/${visual}`);
  if (!img) return null;
  return cached(`sil ${visual} ${color}`, img.naturalWidth, (g) => {
    g.drawImage(img, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = color;
    g.fillRect(0, 0, img.naturalWidth, img.naturalHeight);
  });
}

function blit(ctx: Ctx, img: HTMLCanvasElement, x: number, y: number, size: number, alpha: number, rot = 0): void {
  if (alpha <= 0.01 || size <= 0.5) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  ctx.drawImage(img, -size / 2, -size / 2, size, size);
  ctx.restore();
}

/** A repeatable pseudo-random number in 0..1. */
const noise = (n: number): number => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

/** A hammer's element drifting about it, for the showroom. `n` motes around (x, y) within `r`. */
export function paintElement(ctx: Ctx, visual: HammerVisual, x: number, y: number, r: number, time: number, n: number): void {
  const { colors, mote, flow } = THEMES[visual];
  for (let i = 0; i < n; i++) {
    const p = (time * (0.08 + noise(i + 3) * 0.1) + noise(i + 4)) % 1;
    let px: number;
    let py: number;
    let alpha = Math.sin(p * Math.PI);
    if (flow === 'orbit') {
      const a = time * (0.45 + (i % 3) * 0.16) + i * 2.4;
      px = x + Math.cos(a) * r * (0.75 + noise(i) * 0.5);
      py = y + Math.sin(a) * r * (0.3 + noise(i + 1) * 0.45);
      alpha = 0.85;
    } else {
      px = x + (noise(i + 5) - 0.5) * r * 2.6 + Math.sin(time + i) * 6;
      py = y + ((flow === 'rise' ? 1 - p : p) - 0.5) * r * 1.9;
    }
    blit(ctx, moteSprite(mote, colors[i % 3]!), px, py, r * (0.1 + noise(i + 6) * 0.14), alpha, time * 0.8 + i);
  }
}

// ---------- the smithy ----------
/** An iron anvil on a stone block, its face at (x, y). */
function anvil(ctx: Ctx, x: number, y: number, R: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#1A0B04';
  const poly = (pts: number[], fill: string): void => {
    ctx.beginPath();
    for (let i = 0; i < pts.length; i += 2) ctx.lineTo(pts[i]! * R, pts[i + 1]! * R);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.stroke();
    ctx.fill();
  };
  // the block it stands on
  poly([-0.62, 0.42, 0.62, 0.42, 0.72, 0.66, -0.72, 0.66], '#5A3A26');
  poly([-0.62, 0.36, 0.62, 0.36, 0.62, 0.43, -0.62, 0.43], '#8A5B38');
  // waist and foot
  poly([-0.34, 0.12, 0.3, 0.12, 0.18, 0.22, 0.46, 0.34, 0.46, 0.38, -0.46, 0.38, -0.46, 0.34, -0.18, 0.22], '#33454F');
  // the face, with its horn to the left
  poly([-1.12, 0.02, -0.66, -0.05, 0.72, -0.05, 0.72, 0.1, 0.4, 0.14, -0.4, 0.14, -0.7, 0.1], '#5C737E');
  ctx.fillStyle = '#C3D8DE';
  ctx.fillRect(-0.62 * R, -0.05 * R + 1, 1.3 * R, 3);
  ctx.restore();
}

/** A shower of sparks from a blow at (x, y), `age` seconds ago. */
function sparks(ctx: Ctx, x: number, y: number, R: number, age: number, seed: number, n: number): void {
  if (age < 0 || age > 0.6) return;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const a = -Math.PI * (0.02 + noise(seed + i) * 0.96);
    const v = R * (2 + noise(seed + i + 50) * 4.5);
    const at = (t: number): [number, number] => [x + Math.cos(a) * v * t, y + Math.sin(a) * v * t * 0.8 + R * 7 * t * t];
    const [x1, y1] = at(age);
    const [x0, y0] = at(Math.max(0, age - 0.045));
    ctx.strokeStyle = i % 4 === 0 ? '#FFFFFF' : i % 2 ? '#FFD45A' : '#FF8A1E';
    ctx.globalAlpha = clamp01((0.6 - age) / 0.35);
    ctx.lineWidth = i % 4 === 0 ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }
  ctx.restore();
}

/** The smith's own heavy hammer, swinging about its grip. */
function smithHammer(ctx: Ctx, gx: number, gy: number, dir: number, len: number): void {
  ctx.save();
  ctx.translate(gx, gy);
  ctx.rotate(dir);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#1A0B04';
  ctx.fillStyle = '#8A5426';
  ctx.beginPath();
  ctx.roundRect(-len * 0.12, -len * 0.055, len * 1.08, len * 0.11, len * 0.04);
  ctx.stroke();
  ctx.fill();
  ctx.fillStyle = '#D9A15C';
  ctx.fillRect(-len * 0.06, -len * 0.035, len * 0.92, len * 0.028);
  const head = ctx.createLinearGradient(0, -len * 0.36, 0, len * 0.36);
  head.addColorStop(0, '#D7E6EA');
  head.addColorStop(0.35, '#7B929C');
  head.addColorStop(1, '#2C3C46');
  ctx.fillStyle = head;
  ctx.beginPath();
  ctx.roundRect(len * 0.8, -len * 0.36, len * 0.44, len * 0.72, len * 0.1);
  ctx.stroke();
  ctx.fill();
  ctx.fillStyle = '#FFC54A';
  ctx.fillRect(len * 0.8, -len * 0.13, len * 0.44, len * 0.07);
  ctx.fillRect(len * 0.8, len * 0.07, len * 0.44, len * 0.07);
  ctx.restore();
}

/** Where the smith's hammer points at time t: raised behind, then down onto the metal. */
function smithSwing(t: number): number {
  const up = -1.15;
  const high = -0.8;
  const down = -3.55;
  for (const b of BLOWS) {
    if (t < b - 0.3) return up + Math.sin(t * 5) * 0.04;
    if (t < b - 0.13) return up + (high - up) * easeOut((t - b + 0.3) / 0.17);
    if (t < b) return high + (down - high) * ((t - b + 0.13) / 0.13) ** 2;
    // it lies on the metal for a beat, then lifts
    if (t < b + 0.1) return down;
    if (t < b + 0.28) return down + (up - down) * easeOut((t - b - 0.1) / 0.18);
  }
  return up;
}

// ---------- poses ----------
interface Pose {
  hx: number; // head centre
  hy: number;
  angle: number;
}

const mixPose = (a: Pose, b: Pose, k: number): Pose => ({
  hx: a.hx + (b.hx - a.hx) * k,
  hy: a.hy + (b.hy - a.hy) * k,
  angle: a.angle + (b.angle - a.angle) * k,
});

/** Head units above the grip (see hammerRenderer). */
const HEAD = 80;

export interface ForgeOptions {
  visual: HammerVisual;
  /** An evolving hammer: the form it leaves behind. */
  from?: HammerVisual;
  accent: string;
  calm: boolean;
  /** Where the hammer stands: centre and half width of the stage. */
  locate(): { x: number; y: number; r: number };
  /** `build`, `reveal` and `strike`, each once, at the moment it is seen. */
  cue(name: 'build' | 'reveal' | 'strike', skipped: boolean): void;
  /** The show is over (or was skipped). */
  revealed(): void;
}

export interface Forge {
  paint(ctx: Ctx, time: number, w: number, h: number, age: number): void;
  skip(): void;
  readonly done: boolean;
}

export function createForge(o: ForgeOptions): Forge {
  const theme = THEMES[o.visual];
  const [c1, c2, c3] = theme.colors;
  const face = hammerDesign(o.visual).face;
  let offset = o.calm ? DONE : 0;
  let skipped = o.calm;
  let done = false;
  const fired = new Set<string>();
  const fire = (name: 'build' | 'reveal' | 'strike'): void => {
    if (fired.has(name)) return;
    fired.add(name);
    o.cue(name, skipped);
  };
  let age = 0;
  let struck = 0;
  /** An evolved hammer with a turntable ends on the stand of the shop. Settled when the flash hides the change. */
  let stands: boolean | null = null;

  const paint = (ctx: Ctx, time: number, w: number, h: number, real: number): void => {
    age = real;
    const t = real + offset;
    const { x: cx, y: cy, r: R } = o.locate();
    if (!(R > 0)) return;
    if (!skipped) fire('build');
    if (!skipped) {
      while (struck < BLOWS.length && t >= BLOWS[struck]!) {
        struck++;
        o.cue('strike', false);
      }
    }
    if (t >= REVEAL) fire('reveal');
    if (t >= STRIKE && !skipped) fire('strike');
    if (t >= STRIKE + 0.3 && !done) {
      done = true;
      o.revealed();
    }

    const L = R * 1.3; // grip to head, plus: 100 design units
    const s = L / 100;
    const floor = cy + R * 0.92;
    const hitX = o.from && standReady(o.visual) ? cx : cx - R * 0.34;
    const build = clamp01((t - RISE) / (REVEAL - RISE));
    const out = t >= REVEAL;
    if (out && stands === null) stands = !!o.from && standReady(o.visual);
    const onStand = out && !!stands;
    const since = t - STRIKE;
    /** Seconds since the smith's latest blow, and how many have fallen. */
    let blows = 0;
    let blowAge = -1;
    for (const b of BLOWS) {
      if (t >= b) {
        blows++;
        blowAge = t - b;
      }
    }
    const metalY = floor - R * 0.13;

    // ---- the whole frame shudders: each blow, the rising tremor, then the strike
    const jolt = !o.calm && !out && blowAge >= 0 && blowAge < 0.25 ? (1 - blowAge / 0.25) * (5 + blows * 2.5) : 0;
    const quake = o.calm ? 0 : !out ? build ** 3 * 4 + jolt : since > 0 && since < 0.45 ? (1 - since / 0.45) * 13 : 0;
    // the camera leans in over the anvil and draws back as the shape leaves it
    const zoom = o.calm || out ? 1 : 1 + 0.2 * (1 - easeOut(clamp01((t - RISE) / (REVEAL - RISE - 0.1)))) + jolt * 0.004;
    ctx.save();
    ctx.translate(Math.sin(t * 97) * quake, Math.cos(t * 83) * quake);
    if (zoom !== 1) {
      ctx.translate(cx, floor);
      ctx.scale(zoom, zoom);
      ctx.translate(-cx, -floor);
    }

    // ---- the furnace behind, breathing
    if (!out) {
      const roar = 0.8 + Math.sin(t * 13) * 0.08 + Math.sin(t * 29) * 0.05 + (blowAge >= 0 ? Math.max(0, 0.3 - blowAge) : 0);
      ctx.globalCompositeOperation = 'lighter';
      blit(ctx, glowSprite('#FF6A10'), cx, floor - R * 0.2, R * 4.4 * roar, 0.75 * (1 - build * 0.6));
      blit(ctx, glowSprite('#FFB02E'), cx, floor, R * 2.2 * roar, 0.6 * (1 - build * 0.6));
      for (let i = 0; i < 22; i++) {
        const p = (t * (0.3 + noise(i + 120) * 0.4) + noise(i + 121)) % 1;
        blit(ctx, moteSprite('spark', i % 2 ? '#FFB02E' : '#FF5A10'), cx + (noise(i + 122) - 0.5) * R * 3.4 + Math.sin(t * 2 + i) * 8, floor + R * 0.5 - p * R * 2.9, R * 0.1, Math.sin(p * Math.PI) * (1 - build));
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalCompositeOperation = 'lighter';
    const reach = Math.max(w, h) * 1.5;
    blit(ctx, wheelSprite(out ? c1 : '#E8893A'), cx, cy, reach * easeOut(out ? (t - REVEAL) / 0.5 : t / 0.8), out ? 0.55 : 0.08 + build * 0.35, time * (out ? 0.16 : 0.6));
    if (out) blit(ctx, wheelSprite(c2), cx, cy, reach * 0.7 * easeOut((t - REVEAL) / 0.6), 0.4, -time * 0.27 + 0.3);
    // heartbeat, quickening
    const beat = out ? 0 : Math.max(0, Math.sin((build * build * 9 + build * 3) * Math.PI)) * build;
    blit(ctx, glowSprite(c1), cx, cy, R * (out ? 4 : 1.6 + build * 1.6 + beat * 0.7), out ? 0.75 : build * 0.85);
    // a column of light and a flare across the frame as it is born
    if (out) {
      const u = t - REVEAL;
      const k = Math.max(0, 1 - u / 1.4);
      blit(ctx, glowSprite('#FFF4C0'), cx, cy, R * 9 * easeOut(u / 0.2), k * 0.35);
      if (k > 0) {
        ctx.globalAlpha = k;
        ctx.drawImage(glowSprite('#FFFFFF'), cx - w, cy - R * 0.08, w * 2, R * 0.16);
        ctx.drawImage(glowSprite(c1), cx - R * 0.5 * (1 + k), -h * 0.2, R * (1 + k), h * 1.2);
        ctx.globalAlpha = 1;
      }
    }
    ctx.globalCompositeOperation = 'source-over';

    // ---- the anvil
    const grow = easeOutBack(clamp01(t / 0.45));
    const tall = (R * 1.94) / (0.92 + STAND_LOW);
    const notch = floor - tall * STAND_LOW + R * 0.08;
    if (onStand) drawStand(ctx, cx, notch, tall);
    else anvil(ctx, cx, floor + R * (1 - grow) * 0.8, R * (0.9 + 0.1 * grow));
    ctx.globalCompositeOperation = 'lighter';
    blit(ctx, glowSprite(out ? c1 : '#FF8A1E'), cx, floor + R * 0.05, R * 2.6, out ? 0.4 : 0.2 + blows * 0.1);
    ctx.globalCompositeOperation = 'source-over';

    // ---- the metal on the anvil: a bar, beaten a little more into the hammer at every blow
    if (t < RISE + 0.12) {
      const squash = blowAge >= 0 && blowAge < 0.18 ? (1 - blowAge / 0.18) * 0.35 : 0;
      const in_ = easeOutBack(clamp01((t - 0.2) / 0.35));
      const shape = silhouette(o.from ?? o.visual, blows >= 3 ? '#FFD66A' : '#FF9A24');
      const rim = silhouette(o.from ?? o.visual, '#8A2A00');
      const mix = blows >= 3 ? 1 : blows === 2 ? 0.75 : 0;
      const fade = 1 - clamp01((t - RISE) / 0.12);
      ctx.globalCompositeOperation = 'lighter';
      blit(ctx, glowSprite('#FF8A1E'), cx, metalY, R * (1.4 + squash * 1.4), 0.5 * fade * clamp01(in_));
      ctx.globalCompositeOperation = 'source-over';
      if (mix < 1) {
        const bw = R * (0.62 + blows * 0.22) * (1 + squash);
        const bh = R * (0.3 - blows * 0.07) * (1 - squash);
        ctx.save();
        ctx.translate(cx - (1 - in_) * R * 2, floor - R * 0.05);
        ctx.globalAlpha = fade * (1 - mix);
        ctx.fillStyle = '#FF7A14';
        ctx.strokeStyle = '#7A2400';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(-bw / 2, -bh, bw, bh, bh * 0.3);
        ctx.stroke();
        ctx.fill();
        ctx.fillStyle = '#FFE9A0';
        ctx.beginPath();
        ctx.roundRect(-bw * 0.38, -bh * 0.82, bw * 0.76, bh * 0.5, bh * 0.22);
        ctx.fill();
        ctx.restore();
      }
      if (mix > 0 && shape && rim) {
        const k = s * 0.74;
        ctx.save();
        ctx.translate(cx + R * 0.08, floor - R * 0.19);
        ctx.scale(1 + squash * 0.4, (0.62 - squash * 0.25));
        ctx.rotate(-1.2);
        ctx.globalAlpha = mix * fade;
        for (let i = 0; i < 8; i++) ctx.drawImage(rim, -80 * k + Math.cos((i * Math.PI) / 4) * 4, -80 * k + Math.sin((i * Math.PI) / 4) * 4, 160 * k, 160 * k);
        ctx.drawImage(shape, -80 * k, -80 * k, 160 * k, 160 * k);
        ctx.restore();
      }
    }

    // ---- the smith
    if (t < RISE + 0.2) {
      ctx.save();
      ctx.globalAlpha = clamp01((t - 0.15) / 0.25) * (1 - clamp01((t - RISE) / 0.2));
      smithHammer(ctx, cx + R * 1.02, floor - R * 0.62, smithSwing(t), R * 1.02);
      ctx.restore();
    }
    // sparks, a ring along the face and a wink of light at every blow
    for (let i = 0; i < BLOWS.length; i++) {
      const u = t - BLOWS[i]!;
      if (u < 0 || u > 0.6) continue;
      ctx.globalCompositeOperation = 'lighter';
      sparks(ctx, cx, metalY, R, u, i * 101 + 7, 28 + i * 12);
      blit(ctx, glowSprite('#FFF0B0'), cx, metalY, R * (0.9 + i * 0.3) * (1 + u), 0.8 * (1 - u / 0.18));
      ctx.globalCompositeOperation = 'source-over';
      if (u < 0.35) {
        ctx.save();
        ctx.globalAlpha = 1 - u / 0.35;
        ctx.strokeStyle = '#FFF4D0';
        ctx.lineWidth = 7 * (1 - u / 0.35) + 1;
        ctx.beginPath();
        ctx.ellipse(cx, metalY, R * (0.2 + easeOut(u / 0.35) * (1.1 + i * 0.35)), R * (0.07 + easeOut(u / 0.35) * 0.34), 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // ---- cracks of light struck into the stone
    if (since > 0) {
      const k = easeOut(since / 0.25);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + noise(i) * 0.5;
        const len = R * (0.6 + noise(i + 3) * 0.6) * k;
        ctx.beginPath();
        ctx.moveTo(hitX, floor);
        for (let j = 1; j <= 4; j++) {
          const d = (len * j) / 4;
          const bend = a + (noise(i * 7 + j) - 0.5) * 0.6;
          ctx.lineTo(hitX + Math.cos(bend) * d, floor + Math.sin(bend) * d * 0.24);
        }
        ctx.strokeStyle = c1;
        ctx.lineWidth = 5;
        ctx.globalAlpha = 0.6;
        ctx.stroke();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.6;
        ctx.globalAlpha = 1;
        ctx.stroke();
      }
      ctx.restore();
    }

    // ---- the element
    const size = Math.max(10, R * 0.14);
    if (!out && t >= RISE) {
      // drawn in from every side, faster and thicker as the moment nears
      for (let i = 0; i < 46; i++) {
        const start = noise(i) * 0.75;
        const p = ((build - start) * (1.6 + build)) % 1;
        if (build < start || p < 0) continue;
        const a = noise(i + 11) * Math.PI * 2 + p * 1.7;
        const d = (1 - p * p) * R * (1.5 + noise(i + 5) * 1.3);
        blit(ctx, moteSprite(theme.mote, theme.colors[i % 3]!), cx + Math.cos(a) * d, cy + Math.sin(a) * d, size * (0.6 + p), p * 1.4, a + p * 3);
      }
      // three rings closing on it
      ctx.save();
      ctx.strokeStyle = c3;
      for (let i = 0; i < 3; i++) {
        const p = (build * 2.6 + i / 3) % 1;
        ctx.globalAlpha = p * build * 0.8;
        ctx.lineWidth = 1 + p * 3;
        ctx.beginPath();
        ctx.arc(cx, cy, R * (1.9 - p * 1.25), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    } else if (out) {
      const u = t - REVEAL;
      // thrown out by the burst
      if (u < 1.1) {
        const k = easeOut(u / 1.1);
        for (let i = 0; i < 40; i++) {
          const a = noise(i + 40) * Math.PI * 2;
          const d = k * R * (0.8 + noise(i + 41) * 2);
          blit(ctx, moteSprite(theme.mote, theme.colors[i % 3]!), cx + Math.cos(a) * d, cy + Math.sin(a) * d + u * u * R * 0.5, size * (1.7 - k), 1 - u / 1.1, a + u * 5);
        }
      }
    }

    // ---- the hammer
    const hero: Pose = { hx: cx - R * 0.14, hy: cy - R * 0.22, angle: -0.42 };
    if (!out) {
      if (t >= RISE) {
        // the white-hot shape leaps from the anvil, turning, and darkens to a sealed form
        const rise = easeOut((t - RISE) / 0.45);
        const turn = o.from ? build ** 2 * Math.PI * 6 : (1 - rise) * -Math.PI * 1.4 + Math.sin(t * 2) * 0.05;
        const shiver = o.calm ? 0 : Math.sin(t * 61) * build * build * R * 0.035;
        const gx = cx + shiver;
        const gy = floor - R * 0.2 + (cy - R * 0.05 - (floor - R * 0.2)) * easeOutBack(clamp01((t - RISE) / 0.55));
        const k = s * (1 - build ** 4 * 0.18) * (0.96 + 0.04 * rise);
        const shown = o.from ?? o.visual;
        const body = o.from ? sprite(`hammer/${shown}`) : silhouette(shown, '#2A0E04');
        const rim = silhouette(shown, c1);
        const hot = silhouette(shown, '#FFFFFF');
        // the sprite's middle sits 54 units above the grip
        const at = (img: CanvasImageSource, dx: number, dy: number, alpha: number): void => {
          ctx.save();
          ctx.globalAlpha = clamp01(alpha);
          ctx.translate(gx + dx, gy + dy);
          ctx.rotate(hero.angle + turn);
          ctx.drawImage(img, -80 * k, -80 * k, 160 * k, 160 * k);
          ctx.restore();
        };
        if (rim) {
          const spread = 2 + build * 4 + beat * 4;
          for (let i = 0; i < 8; i++) at(rim, Math.cos((i * Math.PI) / 4) * spread, Math.sin((i * Math.PI) / 4) * spread, 0.3 + build * 0.6);
        }
        if (body) at(body, 0, 0, rise);
        if (hot) at(hot, 0, 0, Math.max(1 - (t - RISE) / 0.4, (build - 0.7) / 0.3));
      }
    } else if (onStand) {
      // it comes out of the flash turning, held over the stand, and drops onto it; then it turns a little in the light
      const u = t - REVEAL;
      const drop = clamp01((t - WIND) / (STRIKE - WIND));
      const lift = o.calm ? 0 : R * 0.2 * (1 - drop ** 3) * easeOut(u / 0.3);
      const ring = !o.calm && since > 0 && since < 0.4 ? Math.exp(-since * 12) * Math.sin(since * 55) : 0;
      const whirl = o.calm ? 0 : Math.cos(u * 7) * 33 * Math.exp(-u * 1.5);
      ctx.save();
      ctx.translate(cx, notch - lift);
      ctx.scale(1 + ring * 0.02, 1 - ring * 0.04);
      drawStanding(ctx, o.visual, 0, 0, tall, whirl + (o.calm ? 0 : Math.sin(time * 1.25) * 6 * clamp01(u - 1)));
      ctx.restore();
    } else {
      const back: Pose = { hx: cx + R * 0.28, hy: cy - R * 0.55, angle: 0.55 };
      // at contact the striking face sits exactly on the stone
      const a = -1.4;
      const hit: Pose = { hx: hitX + face * s * Math.cos(a), hy: floor + face * s * Math.sin(a), angle: a };
      let pose: Pose;
      let squash = 1;
      if (t < WIND) pose = hero;
      else if (t < STRIKE) {
        const k = (t - WIND) / (STRIKE - WIND);
        if (k < 0.6) pose = mixPose(hero, back, easeOut(k / 0.6));
        else {
          const d = ((k - 0.6) / 0.4) ** 2;
          pose = mixPose(back, hit, d);
          squash = 1 + d * 0.3;
        }
      } else if (t < LIFT) {
        pose = hit;
        squash = 0.62 + since * 2;
      } else pose = mixPose(hit, hero, easeOutBack(clamp01((t - LIFT) / (DONE - LIFT))));
      const idle = clamp01((t - DONE) / 0.5);
      const bob = Math.sin(time * 2.2) * R * 0.035 * idle;
      const angle = pose.angle + Math.sin(time * 1.5) * 0.05 * idle;
      // the burst swells it out, then it settles
      const u = t - REVEAL;
      const swell = 1 + 0.42 * Math.exp(-u * 8) * Math.cos(u * 16);
      const k = s * swell;
      drawHammer(ctx, o.visual, {
        x: pose.hx - Math.sin(angle) * HEAD * k,
        y: pose.hy + Math.cos(angle) * HEAD * k + bob,
        angle, length: 100 * k, squash, electric: 0,
        flash: since >= 0 && since < 0.3 ? 1 - since / 0.3 : clamp01(1 - u / 0.35),
      }, time);
    }

    // ---- shock waves: from the burst, then along the stone
    ctx.save();
    ctx.strokeStyle = '#FFFFFF';
    const u = t - REVEAL;
    for (let i = 0; i < 3; i++) {
      const p = (u - i * 0.11) / 0.6;
      if (p <= 0 || p >= 1) continue;
      ctx.globalAlpha = 1 - p;
      ctx.lineWidth = 16 * (1 - p) + 1;
      ctx.beginPath();
      ctx.arc(cx, cy, R * (0.3 + easeOut(p) * 2.6), 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let i = 0; i < 2; i++) {
      const p = (since - i * 0.1) / 0.55;
      if (p <= 0 || p >= 1) continue;
      ctx.globalAlpha = 1 - p;
      ctx.lineWidth = 9 * (1 - p) + 1;
      ctx.strokeStyle = i ? c1 : '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(hitX, floor, R * easeOut(p) * 2.2, R * easeOut(p) * 0.55, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // ---- eruption from the blow
    if (since > 0 && since < 1) {
      for (let i = 0; i < 26; i++) {
        const a = -Math.PI * (0.08 + noise(i + 70) * 0.84);
        const v = R * (1.4 + noise(i + 71) * 2.4);
        const x = hitX + Math.cos(a) * v * since;
        const y = floor + Math.sin(a) * v * since + R * 2.6 * since * since;
        blit(ctx, moteSprite(theme.mote, theme.colors[i % 3]!), x, y, size * 1.4 * (1 - since * 0.5), 1 - since, since * 8 + i);
      }
    }

    // ---- its element keeps the air alive
    if (out) {
      const fade = clamp01((t - REVEAL - 0.5) / 0.6);
      for (let i = 0; i < 18; i++) {
        const p = (time * (0.09 + noise(i + 90) * 0.1) + noise(i + 91)) % 1;
        let x: number;
        let y: number;
        if (theme.flow === 'orbit') {
          const a = time * (0.5 + (i % 3) * 0.18) + i * 2.4;
          x = cx + Math.cos(a) * R * (0.95 + noise(i) * 0.5);
          y = cy + Math.sin(a) * R * (0.4 + noise(i + 1) * 0.5);
        } else {
          x = cx + (noise(i + 92) - 0.5) * Math.min(w, R * 4) + Math.sin(time + i) * 9;
          const q = theme.flow === 'rise' ? 1 - p : p;
          y = cy - R * 1.6 + q * R * 3.2;
        }
        blit(ctx, moteSprite(theme.mote, theme.colors[i % 3]!), x, y, size * (0.7 + noise(i + 93)), fade * (theme.flow === 'orbit' ? 0.85 : Math.sin(p * Math.PI)), time + i);
      }
    }
    ctx.restore();

    // ---- the flash that hides the change
    const white = o.calm || skipped ? 0 : t < REVEAL ? clamp01((t - REVEAL + 0.14) / 0.14) * 0.85 : 0.85 * (1 - clamp01((t - REVEAL) / 0.3));
    const thump = since >= 0 && since < 0.18 ? 0.35 * (1 - since / 0.18) : 0;
    const clang = !o.calm && !out && blowAge >= 0 && blowAge < 0.12 ? (0.14 + blows * 0.05) * (1 - blowAge / 0.12) : 0;
    // cinema bars while the smith works; they part as the hammer is born
    const bars = o.calm || skipped ? 0 : easeOut(t / 0.35) * (1 - clamp01((t - REVEAL) / 0.3));
    if (bars > 0.01) {
      ctx.fillStyle = '#0A0401';
      ctx.fillRect(0, 0, w, h * 0.085 * bars);
      ctx.fillRect(0, h - h * 0.085 * bars, w, h * 0.085 * bars + 1);
    }
    if (white + thump + clang > 0.01) {
      ctx.globalAlpha = Math.max(white, thump, clang);
      ctx.fillStyle = '#FFF8EA';
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
    }
  };

  return {
    paint,
    skip() {
      if (done) return;
      skipped = true;
      offset = Math.max(offset, DONE - age);
    },
    get done() {
      return done;
    },
  };
}
