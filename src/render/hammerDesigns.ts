/**
 * Per-hammer data for the eleven rendered hammers (art/hammers.py) and the small animated
 * flourishes laid over each sprite. Effects are drawn in head-local space: (0,0) is the head
 * centre, the striking face points to -x.
 */
import type { HammerVisual } from '../shared/types';
import { disc, glow, poly, sparkle, TAU, type Ctx } from './fxMath';

export interface HammerDesign {
  /** Distance from the head centre to the striking face. */
  face: number;
  accent: string;
  /** Soft aura behind the head, or null for mundane hammers. */
  aura: string | null;
  /** 0 humble, 1 fine, 2 legendary: how grand the portrait backdrop is. */
  grade: 0 | 1 | 2;
  /** Animated art behind the head. */
  under?(ctx: Ctx, t: number): void;
  /** Animated art over the head. */
  live?(ctx: Ctx, t: number): void;
  /** The blow landing, `k` running from 1 at contact down to 0. */
  strike?(ctx: Ctx, k: number): void;
}

/** Additive soft dot. */
function ember(ctx: Ctx, x: number, y: number, r: number, color: string, alpha: number): void {
  if (r <= 0.1 || alpha <= 0.01) return;
  const base = ctx.globalAlpha;
  ctx.globalAlpha = base * alpha * 0.35;
  disc(ctx, x, y, r * 2.2, color);
  ctx.globalAlpha = base * alpha;
  disc(ctx, x, y, r, color);
  disc(ctx, x, y, r * 0.42, '#FFFFFF');
  ctx.globalAlpha = base;
}

/** Specks rising past the head. */
function rising(ctx: Ctx, t: number, n: number, colors: readonly string[], speed: number, r = 1.6): void {
  for (let i = 0; i < n; i++) {
    const p = (t * speed + i / n) % 1;
    const x = -44 + ((i * 37) % 88) + Math.sin(t * 2 + i) * 4;
    ember(ctx, x, 26 - p * 66, r, colors[i % colors.length]!, Math.sin(p * Math.PI));
  }
}

/** Sparkles that take turns at fixed spots. */
function twinkles(ctx: Ctx, t: number, spots: ReadonlyArray<readonly [number, number]>, size: number, color = '#FFFFFF'): void {
  for (let i = 0; i < spots.length; i++) {
    const p = Math.max(0, Math.sin(t * 2.4 + i * 1.9) - 0.6) / 0.4;
    if (p > 0) sparkle(ctx, spots[i]![0], spots[i]![1], size * p, color);
  }
}

/** A jagged electric arc between two points. */
function bolt(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, seed: number, color: string): void {
  const n = Math.hypot(x2 - x1, y2 - y1) || 1;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  for (let i = 1; i < 6; i++) {
    const s = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453;
    const j = (s - Math.floor(s) - 0.5) * 12;
    ctx.lineTo(x1 + (x2 - x1) * (i / 6) - ((y2 - y1) / n) * j, y1 + (y2 - y1) * (i / 6) + ((x2 - x1) / n) * j);
  }
  ctx.lineTo(x2, y2);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 0.8;
  ctx.stroke();
}

/** A slowly turning starburst behind a head. */
function sunburst(ctx: Ctx, t: number, n: number, radius: number, color: string): void {
  ctx.save();
  ctx.rotate(t * 0.35);
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = (i * TAU) / n;
    const r = i % 2 ? radius - 7 : radius;
    poly(ctx, [0, 0, Math.cos(a - 0.11) * r, Math.sin(a - 0.11) * r, Math.cos(a + 0.11) * r, Math.sin(a + 0.11) * r]);
  }
  ctx.fill();
  ctx.restore();
}

/** Spokes flying out from the striking face. */
function burstOut(ctx: Ctx, face: number, k: number, n: number, reach: number, paint: (x: number, y: number, i: number) => void): void {
  for (let i = 0; i < n; i++) {
    const a = Math.PI + (i / (n - 1) - 0.5) * 2.6;
    const d = (1 - k) * reach * (0.7 + 0.3 * ((i * 7) % 3) / 2) + 6;
    paint(-face + Math.cos(a) * d, Math.sin(a) * d, i);
  }
}

/** Objects circling the head, split into the half behind it and the half in front. */
function orbit(
  ctx: Ctx, t: number, n: number, front: boolean, paint: (x: number, y: number, i: number) => void,
): void {
  for (let i = 0; i < n; i++) {
    const a = t * 1.5 + (i * TAU) / n;
    if (Math.sin(a) >= 0 !== front) continue;
    paint(Math.cos(a) * 54, Math.sin(a) * 25 - 3, i);
  }
}

function shard(ctx: Ctx, x: number, y: number, s: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  poly(ctx, [x, y - s * 1.3, x + s * 0.6, y, x, y + s * 1.3, x - s * 0.6, y]);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  poly(ctx, [x, y - s * 1.3, x - s * 0.6, y, x, y - s * 0.1]);
  ctx.fill();
}

const beat = (t: number, speed: number): number => 0.5 + 0.5 * Math.sin(t * speed);

// ---------------------------------------------------------------- what early Power adds to the mallet
/** Power levels at which the mallet is dressed up, before it becomes the Iron Pick. */
export const BANDS_AT = 4;
export const RUNE_AT = 7;
let early = 0;
/** The Power of the hammer about to be drawn. The mallet shows it. */
export function setEarlyPower(level: number): void {
  early = level;
}

/** A hoop round the barrel, bowed as the barrel is: `x` its middle, `h` half its height, `w` its width. */
function hoop(ctx: Ctx, x: number, top: number, foot: number, w: number): void {
  const bow = -7;
  const path = (inset: number): void => {
    ctx.beginPath();
    ctx.moveTo(x - w / 2 + inset, top + inset * 0.4);
    ctx.quadraticCurveTo(x - w / 2 + inset + bow, (top + foot) / 2, x - w / 2 + inset, foot - inset * 0.4);
    ctx.lineTo(x + w / 2 - inset, foot - 1 - inset * 0.4);
    ctx.quadraticCurveTo(x + w / 2 - inset + bow, (top + foot) / 2, x + w / 2 - inset, top - 1 + inset * 0.4);
    ctx.closePath();
  };
  ctx.fillStyle = '#2A130C';
  path(-1.4);
  ctx.fill();
  ctx.fillStyle = COPPER ??= copper(ctx);
  path(0);
  ctx.fill();
  // a worn edge that catches the lamp, and three rivets
  ctx.strokeStyle = 'rgba(255,226,196,0.85)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(x - w / 2 + 1, top + 1);
  ctx.quadraticCurveTo(x - w / 2 + 1 + bow, (top + foot) / 2, x - w / 2 + 1, foot - 2);
  ctx.stroke();
  for (let i = 0; i < 3; i++) {
    const u = 0.2 + i * 0.3;
    const y = top + (foot - top) * u;
    const rx = x + bow * 2 * u * (1 - u);
    disc(ctx, rx, y + 0.5, 1.9, '#5A230C');
    disc(ctx, rx, y, 1.6, '#FFD2A8');
  }
}
let COPPER: CanvasGradient | null = null;
/** Lit from above, dark below, with one bright line: made once, it is the same for every hoop. */
function copper(ctx: Ctx): CanvasGradient {
  const g = ctx.createLinearGradient(0, -31, 0, 27);
  for (const [at, col] of [[0, '#8A3E18'], [0.1, '#E88A50'], [0.24, '#FFD9B4'], [0.36, '#E07C40'], [0.66, '#B4501F'], [0.88, '#6E2A0E'], [1, '#A85426']] as const) g.addColorStop(at, col);
  return g;
}

/** A sign cut into the wood and filled with light. */
function rune(ctx: Ctx, t: number): void {
  const shine = 0.72 + 0.28 * beat(t, 2.6);
  glow(ctx, 3, -1, 21, '#FF8A1E', 0.55 * shine);
  const cut = (): void => {
    ctx.beginPath();
    ctx.moveTo(3, -14);
    ctx.lineTo(3, 12);
    ctx.moveTo(-6, -5);
    ctx.lineTo(3, -14);
    ctx.lineTo(12, -5);
    ctx.moveTo(-5, 7);
    ctx.lineTo(3, 0);
    ctx.lineTo(11, 7);
  };
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const [wide, color] of [[6.4, '#3A1608'], [3.6, '#FF9A22'], [1.5, '#FFF6C8']] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = wide;
    cut();
    ctx.stroke();
  }
}

/** Over the mallet, about the middle of its head. */
export function dressMallet(ctx: Ctx, t: number, level = early): void {
  if (level >= RUNE_AT) rune(ctx, t);
  if (level < BANDS_AT) return;
  hoop(ctx, -24, -27, 25, 9);
  hoop(ctx, 28, -32, 22, 8);
}

export const HAMMER_DESIGNS: Record<HammerVisual, HammerDesign> = {
  wood: {
    face: 43, accent: '#E3A45C', aura: null, grade: 0,
    live(ctx, t) {
      dressMallet(ctx, t);
      rising(ctx, t, 3, ['#FFD98A', '#B8F27A'], 0.22, 1.2);
    },
  },
  iron: {
    face: 51, accent: '#8FC3F0', aura: null, grade: 0,
    live(ctx, t) {
      glow(ctx, 9, 4, 15, '#7CD0FF', 0.2 + 0.35 * beat(t, 2.4));
      twinkles(ctx, t, [[46, 22], [5, -52], [-47, -12]], 9);
    },
  },
  brass: {
    face: 55, accent: '#FFD166', aura: '#E8A23A', grade: 1,
    live(ctx, t) {
      twinkles(ctx, t, [[-40, -16], [24, -32]], 8, '#FFF4C0');
    },
  },
  gold: {
    face: 55, accent: '#FFD83D', aura: '#FFC93C', grade: 2,
    under(ctx, t) {
      sunburst(ctx, t, 12, 62, 'rgba(255,214,80,0.36)');
    },
    live(ctx, t) {
      glow(ctx, 9, 4, 18, '#FF5A7A', 0.18 + 0.3 * beat(t, 3));
      rising(ctx, t, 6, ['#FFD23F'], 0.42);
      twinkles(ctx, t, [[-42, -24], [10, -50], [44, 16], [-6, -18], [30, -32]], 10, '#FFFBE0');
    },
  },
  plasma: {
    face: 48, accent: '#7CF6FF', aura: '#8E6BFF', grade: 2,
    under(ctx, t) {
      sunburst(ctx, -t, 10, 60, 'rgba(150,110,255,0.3)');
      orbit(ctx, t, 5, false, (x, y, i) => shard(ctx, x, y, 4, ['#7CF6FF', '#E59BFF'][i % 2]!));
    },
    live(ctx, t) {
      glow(ctx, 8, 3, 18 + beat(t, 7) * 5, '#8FF8FF', 0.6);
      const frame = Math.floor(t * 12);
      const tips = [[-50, 2], [-4, -48], [50, -2], [-32, -28], [38, -28], [-28, 18]] as const;
      for (let i = 0; i < 2; i++) {
        const tip = tips[(frame + i * 3) % tips.length]!;
        bolt(ctx, 8, 3, tip[0], tip[1], frame * 3 + i, i ? '#D98BFF' : '#4FE0FF');
        sparkle(ctx, tip[0], tip[1], 6, '#FFFFFF');
      }
      rising(ctx, t, 5, ['#7CF6FF', '#FF8BE8'], 0.5, 1.4);
      orbit(ctx, t, 5, true, (x, y, i) => shard(ctx, x, y, 5.2, ['#7CF6FF', '#E59BFF'][i % 2]!));
    },
  },
  magnet: {
    face: 45, accent: '#3B82F6', aura: '#3B82F6', grade: 2,
    live(ctx, t) {
      const frame = Math.floor(t * 11);
      bolt(ctx, -19, -17, 24, -17, frame, '#5CCBFF');
      if (frame % 3) bolt(ctx, -10, -26, 16, -26, frame + 40, '#8FE4FF');
      glow(ctx, 8, 2, 16, '#6FD6FF', 0.25 + 0.35 * beat(t, 6));
      // filings drawn in towards the striking face
      for (let i = 0; i < 6; i++) {
        const p = (t * 0.9 + i / 6) % 1;
        const a = Math.PI + (i - 2.5) * 0.34;
        ember(ctx, -44 + Math.cos(a) * 30 * (1 - p), Math.sin(a) * 34 * (1 - p), 1.3, '#9FE4FF', p);
      }
    },
  },
  guard: {
    face: 50, accent: '#10B981', aura: '#10B981', grade: 2,
    under(ctx, t) {
      ctx.save();
      ctx.lineWidth = 2;
      for (let i = 0; i < 2; i++) {
        const p = (t * 0.5 + i * 0.5) % 1;
        ctx.strokeStyle = `rgba(140,255,200,${0.6 * (1 - p)})`;
        ctx.beginPath();
        ctx.ellipse(3, -4, 40 + p * 24, 32 + p * 20, 0, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
    },
    live(ctx, t) {
      glow(ctx, 9, 3, 16, '#4CFFB0', 0.2 + 0.3 * beat(t, 2.6));
      rising(ctx, t, 4, ['#B8FFD8', '#FFF0A0'], 0.3, 1.3);
      twinkles(ctx, t, [[-44, -36], [46, -36], [-46, 6]], 10, '#F4FFE8');
    },
  },
  fever: {
    face: 46, accent: '#F59E0B', aura: '#FF5A14', grade: 2,
    under(ctx, t) {
      for (let i = 0; i < 7; i++) {
        const p = (t * 1.1 + i * 0.37) % 1;
        const x = -36 + i * 12 + Math.sin(t * 5 + i) * 3;
        ember(ctx, x, -14 - p * 36, 5.5 * (1 - p), i % 2 ? '#FF7A18' : '#FF3A10', 0.85 * (1 - p));
      }
    },
    live(ctx, t) {
      const flick = beat(t, 13) * 0.3 + beat(t, 5) * 0.3;
      for (const x of [-4, 18]) glow(ctx, x, -3, 9, '#FFE070', 0.3 + flick);
      glow(ctx, 8, 9, 16, '#FF9A20', 0.2 + flick * 0.6);
      rising(ctx, t, 8, ['#FFB02E', '#FF6A1A', '#FFE27A'], 0.8, 1.4);
    },
  },
  prism: {
    face: 48, accent: '#EC4899', aura: '#EC4899', grade: 2,
    under(ctx, t) {
      ['255,90,110', '255,184,60', '110,240,130', '80,200,255', '185,130,255'].forEach((rgb, i) => {
        const a = t * 0.6 + (i * TAU) / 5;
        ctx.fillStyle = `rgba(${rgb},0.34)`;
        ctx.beginPath();
        poly(ctx, [0, -2, Math.cos(a - 0.14) * 62, Math.sin(a - 0.14) * 62, Math.cos(a + 0.14) * 62, Math.sin(a + 0.14) * 62]);
        ctx.fill();
      });
    },
    live(ctx, t) {
      glow(ctx, 6, 0, 18, '#FFFFFF', 0.12 + 0.3 * beat(t, 2.2));
      twinkles(ctx, t, [[-14, -16], [26, -6], [2, 16], [6, -52], [-46, -2], [30, 20]], 11);
    },
  },
  lucky: {
    face: 48, accent: '#8B5CF6', aura: '#8B5CF6', grade: 2,
    under(ctx, t) {
      sunburst(ctx, t, 8, 58, 'rgba(120,255,170,0.24)');
    },
    live(ctx, t) {
      glow(ctx, 7, 0, 20, '#4CFF9A', 0.14 + 0.26 * beat(t, 2.8));
      for (let i = 0; i < 5; i++) {
        const p = (t * 0.32 + i / 5) % 1;
        const x = -40 + ((i * 41) % 82);
        const y = 24 - p * 64;
        ctx.globalAlpha = Math.sin(p * Math.PI);
        for (let k = 0; k < 4; k++) {
          const a = t * 1.5 + i + (k * TAU) / 4;
          disc(ctx, x + Math.cos(a) * 1.9, y + Math.sin(a) * 1.9, 1.9, i % 2 ? '#5CF09A' : '#FFE066');
        }
        ctx.globalAlpha = 1;
      }
      twinkles(ctx, t, [[-42, -16], [44, -18], [9, -46]], 9, '#FFF6C0');
    },
  },
  cosmic: {
    face: 48, accent: '#00E5FF', aura: '#3D6BFF', grade: 2,
    under(ctx, t) {
      sunburst(ctx, t * 0.6, 14, 64, 'rgba(90,160,255,0.26)');
      orbit(ctx, t, 6, false, (x, y, i) => sparkle(ctx, x, y, 4, i % 2 ? '#C9F6FF' : '#FFD8F8', t * 2 + i));
    },
    live(ctx, t) {
      glow(ctx, 7, 2, 24, '#A878FF', 0.14 + 0.24 * beat(t, 1.8));
      twinkles(ctx, t, [[-4, -10], [18, 8], [-8, 14], [22, -12], [-28, -44], [30, -42]], 9);
      orbit(ctx, t, 6, true, (x, y, i) => sparkle(ctx, x, y, 6, i % 2 ? '#C9F6FF' : '#FFD8F8', t * 2 + i));
      rising(ctx, t, 4, ['#7CF6FF', '#C9A6FF'], 0.36, 1.2);
    },
  },
  drill: {
    face: 56, accent: '#FF9A1A', aura: '#FF9A1A', grade: 2,
    under(ctx, t) {
      // a great cog turning behind the head
      ctx.save();
      ctx.rotate(t * 0.8);
      ctx.fillStyle = 'rgba(255,170,60,0.28)';
      ctx.beginPath();
      for (let i = 0; i < 40; i++) {
        const r = i % 4 < 2 ? 56 : 47;
        const a = (i / 40) * TAU;
        if (i) ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.moveTo(r, 0);
      }
      ctx.arc(0, 0, 36, 0, TAU, true);
      ctx.fill();
      ctx.restore();
    },
    live(ctx, t) {
      // light racing down the flutes of the bit
      for (let i = 0; i < 3; i++) {
        const p = (t * 1.6 + i / 3) % 1;
        const x = -18 - p * 34;
        const half = 17 * (1 - p) + 2;
        ctx.globalAlpha = Math.sin(p * Math.PI) * 0.8;
        ctx.strokeStyle = '#FFF4C8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + 4, 3 - half);
        ctx.lineTo(x - 4, 3 + half);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      glow(ctx, -6, -23, 12, '#FFF2A0', 0.4 + 0.4 * beat(t, 3));
      for (let i = 0; i < 3; i++) {
        const p = (t * 0.9 + i / 3) % 1;
        ctx.globalAlpha = (1 - p) * 0.6;
        disc(ctx, 19 + p * 12, -37 - p * 20, 2.5 + p * 4, '#E8E4F4');
      }
      ctx.globalAlpha = 1;
    },
    strike(ctx, k) {
      burstOut(ctx, 56, k, 11, 46, (x, y, i) => shard(ctx, x, y, 6 * k, i % 2 ? '#FFC24A' : '#FF7A10'));
    },
  },
  ember: {
    face: 50, accent: '#FF5A2A', aura: '#FF3A08', grade: 2,
    under(ctx, t) {
      sunburst(ctx, t * 0.5, 10, 62, 'rgba(255,90,30,0.3)');
      orbit(ctx, t, 6, false, (x, y, i) => shard(ctx, x, y, 4, i % 2 ? '#FFB02E' : '#FF4A10'));
    },
    live(ctx, t) {
      glow(ctx, 7, 0, 22, '#FFB020', 0.25 + 0.4 * beat(t, 4));
      rising(ctx, t, 10, ['#FFB02E', '#FF4A10', '#FFE27A'], 0.7, 1.5);
      orbit(ctx, t, 6, true, (x, y, i) => shard(ctx, x, y, 5, i % 2 ? '#FFB02E' : '#FF4A10'));
    },
    strike(ctx, k) {
      glow(ctx, -50, 0, 34 * (1.4 - k), '#FF7A10', k);
      burstOut(ctx, 50, k, 13, 52, (x, y, i) => ember(ctx, x, y - (1 - k) * 8, 4.5 * k, i % 2 ? '#FFD040' : '#FF4A10', k));
    },
  },
  starfall: {
    face: 51, accent: '#9CB8FF', aura: '#7C8CFF', grade: 2,
    under(ctx, t) {
      sunburst(ctx, t * 0.4, 10, 66, 'rgba(190,200,255,0.28)');
      // shooting stars crossing behind
      for (let i = 0; i < 3; i++) {
        const p = (t * 0.55 + i / 3) % 1;
        const x = 52 - p * 100 + i * 8;
        const y = -56 + p * 74;
        ctx.globalAlpha = Math.sin(p * Math.PI);
        ctx.strokeStyle = '#CFE0FF';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + 14, y - 10);
        ctx.lineTo(x, y);
        ctx.stroke();
        sparkle(ctx, x, y, 6, '#FFF3B0');
      }
      ctx.globalAlpha = 1;
    },
    live(ctx, t) {
      glow(ctx, 7, 0, 22, '#FFD0F4', 0.16 + 0.3 * beat(t, 2.2));
      twinkles(ctx, t, [[-44, -22], [42, -26], [8, -48], [-20, 14], [34, 18], [-50, 8]], 11, '#FFF8D0');
      orbit(ctx, t, 5, true, (x, y, i) => sparkle(ctx, x, y, 5, i % 2 ? '#FFF3B0' : '#BFD8FF', t + i));
    },
    strike(ctx, k) {
      burstOut(ctx, 51, k, 9, 56, (x, y, i) => sparkle(ctx, x, y, 12 * k, i % 2 ? '#FFFFFF' : '#FFF3B0', (1 - k) * 3 + i));
    },
  },
};
