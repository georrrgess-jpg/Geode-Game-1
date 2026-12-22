/**
 * The forging of a hammer, played when one is bought, found or evolves:
 * a sealed shape gathers its element, bursts into the light, strikes the anvil and is raised.
 * One canvas; every glow and particle is painted once into a small sprite and then only blitted.
 */
import { drawHammer, hammerDesign } from '../render/hammerRenderer';
import { sprite } from '../render/sprites';
import type { HammerVisual } from '../shared/types';
import { clamp01, easeOut, easeOutBack } from './art';

type Ctx = CanvasRenderingContext2D;

const REVEAL = 1.9;
const WIND = 2.3;
const STRIKE = 2.68;
const LIFT = 2.82;
const DONE = 3.35;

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

  const paint = (ctx: Ctx, time: number, w: number, h: number, real: number): void => {
    age = real;
    const t = real + offset;
    const { x: cx, y: cy, r: R } = o.locate();
    if (!(R > 0)) return;
    if (!skipped) fire('build');
    if (t >= REVEAL) fire('reveal');
    if (t >= STRIKE && !skipped) fire('strike');
    if (t >= STRIKE + 0.3 && !done) {
      done = true;
      o.revealed();
    }

    const L = R * 1.3; // grip to head, plus: 100 design units
    const s = L / 100;
    const floor = cy + R * 0.92;
    const hitX = cx - R * 0.34;
    const build = clamp01((t - 0.25) / (REVEAL - 0.25));
    const out = t >= REVEAL;
    const since = t - STRIKE;

    // ---- the whole frame shudders: a rising tremor, then the blow
    const quake = o.calm ? 0 : !out ? build ** 3 * 4 : since > 0 && since < 0.45 ? (1 - since / 0.45) * 13 : 0;
    ctx.save();
    ctx.translate(Math.sin(t * 97) * quake, Math.cos(t * 83) * quake);

    ctx.globalCompositeOperation = 'lighter';
    const reach = Math.max(w, h) * 1.5;
    blit(ctx, wheelSprite(out ? c1 : '#6A5AC8'), cx, cy, reach * easeOut(out ? (t - REVEAL) / 0.5 : t / 0.8), out ? 0.55 : 0.12 + build * 0.3, time * (out ? 0.16 : 0.6));
    if (out) blit(ctx, wheelSprite(c2), cx, cy, reach * 0.7 * easeOut((t - REVEAL) / 0.6), 0.4, -time * 0.27 + 0.3);
    // heartbeat, quickening
    const beat = out ? 0 : Math.max(0, Math.sin((build * build * 9 + build * 3) * Math.PI)) * build;
    blit(ctx, glowSprite(c1), cx, cy, R * (out ? 4 : 1.6 + build * 1.6 + beat * 0.7), out ? 0.75 : 0.25 + build * 0.6);
    ctx.globalCompositeOperation = 'source-over';

    // ---- the anvil stone
    const grow = easeOutBack(clamp01(t / 0.45));
    ctx.save();
    ctx.translate(cx, floor);
    ctx.scale(grow, grow);
    for (const [dy, rx, fill] of [[R * 0.17, 1.14, '#08031c'], [R * 0.09, 1.1, '#6a3c0a'], [0, 1.1, '#2a1660'], [0, 0.82, '#3b2384']] as const) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.ellipse(0, dy, R * rx, R * rx * 0.23, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = c1;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    blit(ctx, glowSprite(c1), cx, floor, R * 2.4, 0.25 + 0.3 * build);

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
    if (!out) {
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
    } else {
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
      const rise = easeOut((t - 0.1) / 0.8);
      const turn = o.from ? build ** 3 * Math.PI * 6 : Math.sin(t * 2) * 0.05;
      const shiver = o.calm ? 0 : Math.sin(t * 61) * build * build * R * 0.035;
      const gx = cx + shiver;
      const gy = cy - R * 0.05 + (1 - rise) * R * 0.7;
      const k = s * (1 - build ** 4 * 0.18);
      const shown = o.from ?? o.visual;
      const body = o.from ? sprite(`hammer/${shown}`) : silhouette(shown, '#0B0424');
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
        const spread = 2 + build * 3 + beat * 4;
        for (let i = 0; i < 8; i++) at(rim, Math.cos((i * Math.PI) / 4) * spread, Math.sin((i * Math.PI) / 4) * spread, rise * (0.25 + build * 0.6));
      }
      if (body) at(body, 0, 0, rise);
      if (hot) at(hot, 0, 0, clamp01((build - 0.72) / 0.28));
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
    if (white + thump > 0.01) {
      ctx.globalAlpha = Math.max(white, thump);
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
