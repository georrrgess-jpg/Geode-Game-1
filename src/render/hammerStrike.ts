/**
 * What a blow leaves in the air: the sweep of light behind the falling head, and the moment of contact with the
 * sparks, the dust and the sign of the hammer that struck. The sweep and the flash are painted while the bench is
 * idle, in the colours of the hammer or of the worn skin; in motion they are only copied, the rest is a few lines
 * and shapes that follow from the time since the blow.
 */
import type { Stage } from '../shared/layout';
import { hammerVisual } from '../game/balance';
import type { HammerId, HammerVisual, HitGrade, RenderView } from '../shared/types';
import { skinById } from '../vault/catalog';
import { wornSkin } from '../vault/skinArt';
import { SKIN_META } from '../vault/skinMeta';
import { bareTrail } from '../vault/skinFx';
import { skinModule } from '../vault/skins';
import {
  clamp, disc, easeInCubic, easeOutBack, easeOutCubic, gearPath, hash, heartPath, lerp, poly, sparkle, TAU, withAlpha, type Ctx,
} from './fxMath';
import { glowSprite, puffSprite } from './fxSprites';
import { makeCanvas } from './geodeUtil';
import type { HammerPose } from './hammerRenderer';
import type { Posed, SwingKeys } from './hammerSwing';
import { addLayer } from './layers';
import { sprite } from './sprites';

// ---------------------------------------------------------------- the character of each hammer

type Spray = 'splinter' | 'steel' | 'bead' | 'glitter' | 'arc' | 'ember' | 'gem' | 'chip' | 'star';

interface Look {
  /** Deep, main and light: from the rim of the sweep to its heart. */
  deep: string;
  main: string;
  light: string;
  spray: Spray;
}

const LOOKS: Record<HammerVisual, Look> = {
  wood: { deep: '#A8541A', main: '#FFB45A', light: '#FFF1CC', spray: 'splinter' },
  iron: { deep: '#3C78B8', main: '#A9D8FF', light: '#FFFFFF', spray: 'steel' },
  brass: { deep: '#C86A10', main: '#FFC148', light: '#FFF6CC', spray: 'bead' },
  gold: { deep: '#F08A00', main: '#FFD52E', light: '#FFFCE0', spray: 'glitter' },
  plasma: { deep: '#8A3CFF', main: '#45DCFF', light: '#F0FFFF', spray: 'arc' },
  magnet: { deep: '#1E50E0', main: '#4FB8FF', light: '#EAF8FF', spray: 'steel' },
  guard: { deep: '#009A6E', main: '#46F0A8', light: '#EDFFF6', spray: 'gem' },
  fever: { deep: '#D02800', main: '#FF8414', light: '#FFF0A0', spray: 'ember' },
  prism: { deep: '#E0288C', main: '#A98CFF', light: '#FFF0FA', spray: 'gem' },
  lucky: { deep: '#1C9A52', main: '#6CF59A', light: '#F6FFD8', spray: 'glitter' },
  cosmic: { deep: '#6A34F0', main: '#38D4FF', light: '#FFFBE0', spray: 'star' },
  drill: { deep: '#B45000', main: '#FFA52A', light: '#FFF2C4', spray: 'chip' },
  ember: { deep: '#A00A14', main: '#FF5A14', light: '#FFD868', spray: 'ember' },
  starfall: { deep: '#4C50D0', main: '#A4C4FF', light: '#FFF9DC', spray: 'star' },
};
/** A streak heats every plain hammer to gold. */
const HOT = { deep: '#FF7A00', main: '#FFCB28', light: '#FFFBE0' };
const DULL: Look = { deep: '#5A5468', main: '#A9A2B4', light: '#E2DCE6', spray: 'steel' };

const hex = (c: string): boolean => /^#[0-9a-f]{6}$/i.test(c);

/** What strikes: the hammer, in its skin's colours if it wears one. */
function lookOf(visual: HammerVisual, skin: string | null, hot: boolean): Look {
  const own = LOOKS[visual] ?? LOOKS.wood;
  const bands = skin ? skinModule(skin)?.trail?.bands.filter(hex) : undefined;
  if (bands && bands.length > 1) {
    return { deep: bands[0]!, main: bands[Math.floor(bands.length / 2)]!, light: bands[bands.length - 1]!, spray: own.spray };
  }
  return hot && !isSpecial(visual) ? { ...own, ...HOT } : own;
}

const isSpecial = (v: HammerVisual): v is HammerId => !(v in { wood: 1, iron: 1, brass: 1, gold: 1, plasma: 1 });

// ---------------------------------------------------------------- pictures

/** The sweep's picture, in hammer lengths about the middle of the head: how far it reaches to each side. */
const REACH = 1.06;
/** The part of that square the crescent fills. Only this is kept and drawn: the rest would be paint for nothing. */
const CROP = { x: -REACH, y: -1.01, w: REACH + 0.52, h: 1.14 };
const FLASH_PX = 288;

let sweep: HTMLCanvasElement | null = null;
let flash: HTMLCanvasElement | null = null;
/** What the pictures show now, and what they should. */
let shown = '';
let look: Look = LOOKS.wood;
/** Wide heads carry the sweep further out. */
let girth = 1;

const LEAD = Math.PI + 0.02;
const TAIL = Math.PI * 2.16;

/** One crescent: a point at the tail, fullest behind the face, a point again at its lead. `at` moves it in or out. */
function crescent(g: Ctx, from: number, to: number, at: number, wide: number): void {
  const n = 48;
  const put = (i: number, side: number): void => {
    const u = i / n; // 0 tail, 1 lead
    const a = lerp(to, from, u);
    const w = wide * Math.sin(Math.min(1, u * 1.02) ** 1.9 * Math.PI) ** 0.75;
    const r = at + side * w - 0.05 * u;
    g.lineTo(Math.cos(a) * r * 1.02, Math.sin(a) * r * 0.86);
  };
  g.beginPath();
  for (let i = 0; i <= n; i++) put(i, 1);
  for (let i = n; i >= 0; i--) put(i, -0.55);
  g.closePath();
}

function paintSweep(px: number): void {
  const wide = Math.ceil(px * CROP.w);
  const high = Math.ceil(px * CROP.h);
  sweep ??= makeCanvas(wide, high);
  sweep.width = wide;
  sweep.height = high;
  const g = sweep.getContext('2d');
  if (!g) return;
  g.setTransform(px, 0, 0, px, -CROP.x * px, -CROP.y * px);
  const { deep, main, light } = look;
  // light around it, built of faint wider crescents
  g.fillStyle = deep;
  for (let i = 0; i < 6; i++) {
    g.globalAlpha = 0.09;
    crescent(g, LEAD - 0.05, TAIL, 0.76, 0.16 + i * 0.022);
    g.fill();
  }
  for (const [from, to, at, wide, color, a] of [
    [LEAD, TAIL, 0.76, 0.16, deep, 0.95], [LEAD + 0.02, TAIL - 0.2, 0.755, 0.122, main, 1],
    [LEAD + 0.05, TAIL - 0.6, 0.75, 0.075, light, 1], [LEAD + 0.08, TAIL - 1.1, 0.745, 0.038, '#FFFFFF', 1],
  ] as const) {
    g.globalAlpha = a;
    g.fillStyle = color;
    crescent(g, from, to, at, wide);
    g.fill();
  }
  // the air is torn into strands towards the tail
  g.globalCompositeOperation = 'destination-out';
  g.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const r = 0.65 + i * 0.04;
    const a0 = LEAD + 0.55 + hash(i * 3.1) * 0.6;
    g.globalAlpha = 0.3 + 0.3 * hash(i * 7.7);
    g.lineWidth = 0.005 + hash(i * 5.3) * 0.009;
    g.beginPath();
    g.ellipse(0, 0, r * 1.02, r * 0.86, 0, a0, a0 + 0.9 + hash(i * 1.9) * 1.6);
    g.stroke();
  }
  g.globalAlpha = 1;
  const fade = g.createLinearGradient(0.5, 0, -0.55, 0);
  fade.addColorStop(0, 'rgba(0,0,0,1)');
  fade.addColorStop(0.55, 'rgba(0,0,0,0.35)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = fade;
  g.fillRect(-REACH, -REACH, REACH * 2, REACH * 2);
  g.globalCompositeOperation = 'source-over';
  // two hairlines run on outside it, and sparks ride on them
  g.strokeStyle = light;
  for (const [r, a0, a1, w] of [[0.96, LEAD + 0.25, LEAD + 1.75, 0.011], [1, LEAD + 0.7, LEAD + 1.5, 0.007]] as const) {
    g.globalAlpha = 0.8;
    g.lineWidth = w;
    g.beginPath();
    g.ellipse(0, 0, r * 1.02, r * 0.88, 0, a0, a1);
    g.stroke();
  }
  g.globalAlpha = 1;
  for (let i = 0; i < 6; i++) {
    const a = LEAD + 0.3 + i * 0.3 + hash(i) * 0.12;
    const r = 0.91 + hash(i * 4.7) * 0.08;
    sparkle(g, Math.cos(a) * r, Math.sin(a) * r * 0.88, 0.032 + hash(i * 9.1) * 0.03, i % 2 ? '#FFFFFF' : light, i);
  }
}

/** The heart of the blow: a white core, long needles in the metal's colour, soft light about it. */
function paintFlash(): void {
  flash ??= makeCanvas(FLASH_PX, FLASH_PX);
  const g = flash.getContext('2d');
  if (!g) return;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, FLASH_PX, FLASH_PX);
  g.globalAlpha = 0.6;
  g.drawImage(glowSprite(look.main), 0, 0, FLASH_PX, FLASH_PX);
  g.globalAlpha = 1;
  g.translate(FLASH_PX / 2, FLASH_PX / 2);
  const needles = (n: number, long: number, thin: number, color: string, turn: number): void => {
    g.fillStyle = color;
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const a = turn + (i * TAU) / n;
      const far = long * (i % 2 ? 0.62 : 1) * (0.86 + 0.14 * hash(i * 2.3 + n));
      poly(g, [Math.cos(a) * far, Math.sin(a) * far, Math.cos(a + 1.57) * thin, Math.sin(a + 1.57) * thin, Math.cos(a - 1.57) * thin, Math.sin(a - 1.57) * thin]);
    }
    g.fill();
  };
  needles(12, 142, 9, look.deep, 0.2);
  needles(12, 128, 8, look.main, 0.2);
  needles(12, 104, 7, look.light, 0.2);
  needles(4, 134, 10, '#FFFFFF', 0.2);
  g.drawImage(glowSprite('#FFFFFF'), -40, -40, 80, 80);
  disc(g, 0, 0, 15, '#FFFFFF');
}

// ---------------------------------------------------------------- at rest

/** Where the stones of the hammer sit, in hammer lengths from the grip: found in its picture. */
let stones: Array<readonly [number, number]> = [[-0.22, -0.92], [0.2, -0.84], [0, -0.74]];
let eye: HTMLCanvasElement | null = null;
const EYE = 40;

/** The most colourful bright spots of the head, well apart from one another. */
function findStones(name: string): void {
  const img = sprite(name);
  if (!img) return;
  eye ??= makeCanvas(EYE, EYE);
  const g = eye.getContext('2d', { willReadFrequently: true });
  if (!g) return;
  g.clearRect(0, 0, EYE, EYE);
  g.drawImage(img, 0, 0, EYE, EYE);
  let px: Uint8ClampedArray;
  try {
    px = g.getImageData(0, 0, EYE, EYE).data;
  } catch {
    return;
  }
  const spots: Array<{ x: number; y: number; s: number }> = [];
  // (the picture covers 160 units, its grip is at (80, 134), the head is its upper two thirds)
  for (let y = 3; y < EYE * 0.55; y++) {
    for (let x = 3; x < EYE - 3; x++) {
      const i = (y * EYE + x) * 4;
      if (px[i + 3]! < 250) continue;
      const hi = Math.max(px[i]!, px[i + 1]!, px[i + 2]!);
      const lo = Math.min(px[i]!, px[i + 1]!, px[i + 2]!);
      // red, green, blue and violet are stones; yellow is only metal
      const metal = px[i]! > px[i + 2]! && px[i + 1]! > px[i]! * 0.55;
      spots.push({ x, y, s: (hi - lo) * (metal ? 0.25 : 1) + hi * 0.3 });
    }
  }
  spots.sort((a, b) => b.s - a.s);
  const found: typeof spots = [];
  for (const p of spots) {
    if (found.every((q) => Math.hypot(p.x - q.x, p.y - q.y) > 6)) found.push(p);
    if (found.length === 4) break;
  }
  if (found.length) stones = found.map((p) => [(((p.x + 0.5) / EYE) * 160 - 80) / 100, (((p.y + 0.5) / EYE) * 160 - 134) / 100] as const);
}

const GLINT_EVERY = 1.9;
/** The waiting hammer: now one stone catches the light, now another. */
export function drawGlint(ctx: Ctx, pose: HammerPose, time: number): void {
  if (!shown) return;
  const n = Math.floor(time / GLINT_EVERY);
  const k = (time - n * GLINT_EVERY) / 0.6;
  if (k >= 1 || hash(n * 3.1) < 0.2) return;
  const [u, v] = stones[Math.floor(hash(n * 7.7) * stones.length)]!;
  const L = pose.length;
  const cos = Math.cos(pose.angle);
  const sin = Math.sin(pose.angle);
  const x = pose.x + (u * cos - v * sin) * L;
  const y = pose.y + (u * sin + v * cos) * L;
  const up = Math.sin(k * Math.PI);
  const base = ctx.globalAlpha;
  const s = L * 0.2 * up;
  ctx.globalAlpha = base * up;
  ctx.drawImage(glowSprite(look.main), x - s, y - s, s * 2, s * 2);
  sparkle(ctx, x, y, L * 0.17 * up, '#FFFFFF', 0.2 + k * 0.7);
  ctx.globalAlpha = base;
}

const FLASH = 0.11;
const SMOKE = '#C9B8A4';
const ASH = '#8E8794';

/** One small job a frame, and only while nobody strikes. */
function ready(view: RenderView, stage: Stage, dpr: number): void {
  const visual = hammerVisual(view.hammerLevel, view.equippedHammer);
  const skin = wornSkin();
  const want = `${visual}|${skin}|${view.streak >= 5}|${Math.round(stage.hammer.length * dpr)}`;
  if (want === shown) return;
  shown = want;
  look = lookOf(visual, skin, view.streak >= 5);
  const meta = skin ? SKIN_META[skin] : undefined;
  const box = meta && (meta.parts.head ?? meta.parts.body);
  girth = box ? clamp((box[2] / 96) * (skinById(skin!)?.rarity === 'PRIMORDIAL' ? 1.2 : 1), 0.95, 1.4) : 1;
  if (!skin) findStones(`hammer/${visual}`);
  paintSweep(stage.hammer.length * dpr);
  paintFlash();
  for (const c of [look.main, look.deep, look.light, '#FFFFFF', '#FF7A1E', ASH]) glowSprite(c);
  puffSprite(SMOKE);
  puffSprite(ASH);
}

// ---------------------------------------------------------------- the sweep

/**
 * Drawn behind the hammer, in its pose. `fall` is 0..1 on the way down; `since` counts the seconds after the
 * contact, in which the light runs on past the head and thins out.
 */
export function drawSweep(ctx: Ctx, keys: SwingKeys, pose: Posed, length: number, fall: number, since: number, grade: HitGrade | null): void {
  if (!sweep || !shown) return;
  bareTrail(true);
  const landed = since >= 0;
  const p = landed ? since / 0.2 : 0;
  if (p >= 1) return;
  const fine = grade === 'PERFECT' || grade === 'JACKPOT';
  const at = landed ? keys.hit : pose;
  const L = landed ? keys.length : length;
  const alpha = (landed ? (1 - p) ** 1.4 : clamp(fall * 4.5, 0, 1)) * (grade === 'MISS' ? 0.3 : fine ? 1 : 0.7);
  if (alpha <= 0.02) return;
  const base = ctx.globalAlpha;
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.rotate(at.angle);
  ctx.translate(0, -L * 0.8);
  // it lags behind the head while that is slow, and runs ahead of it once it has stopped
  ctx.rotate(landed ? -p * 0.55 : (1 - fall) * 0.5);
  const s = L * girth * (fine ? 1.06 : 1) * (landed ? 1 + p * 0.16 : 0.92 + 0.08 * fall);
  ctx.globalAlpha = base * alpha;
  ctx.imageSmoothingQuality = 'low';
  ctx.drawImage(sweep, CROP.x * s, CROP.y * s, CROP.w * s, CROP.h * s);
  ctx.restore();
}

// ---------------------------------------------------------------- the contact

/** Seconds since the contact on the wall's clock: the light lives on while the hammer is held in the stone. */
let blow = 9;
export const tellBlow = (since: number): void => {
  blow = since;
};
let grade: HitGrade = 'GOOD';
let struck: HammerVisual = 'wood';
let skinned = false;
let seed = 1;
let frozen: Look = look;

const calmQuery = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
const calm = (): boolean => !!calmQuery?.matches;

/** A shock that is thicker on the side it came from: one filled shape, no blur. */
function shock(ctx: Ctx, x: number, y: number, r: number, thick: number, flat: number, color: string, alpha: number): void {
  if (alpha <= 0.02 || r <= 1) return;
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * flat, 0, 0, TAU);
  const inner = Math.max(0.5, r - thick);
  ctx.ellipse(x - thick * 0.35, y + thick * 0.4, inner, Math.max(0.5, inner * flat), 0, 0, TAU);
  ctx.fill('evenodd');
}

/** One streak of hot metal along its own way. */
function streak(ctx: Ctx, x: number, y: number, vx: number, vy: number, long: number, wide: number, color: string): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = wide;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - vx * long, y - vy * long);
  ctx.stroke();
}

function sprays(ctx: Ctx, x: number, y: number, r: number, t: number, n: number, force: number, spray: Spray, c: Look): void {
  const long = spray === 'glitter' || spray === 'ember' || spray === 'star' ? 0.62 : 0.44;
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const h = hash(seed + i * 3.7);
    const life = long * (0.55 + 0.45 * hash(seed + i * 8.3));
    if (t >= life) continue;
    const k = 1 - t / life;
    // up and out in a fan; the middle, where the rock opens, is left free
    const a = -Math.PI / 2 + ((i + h) / n - 0.5) * Math.PI * 1.55 + 0.12;
    const v = r * force * (3 + 3.4 * hash(seed + i * 5.9)) * (spray === 'steel' ? 1.25 : 1);
    const drag = spray === 'ember' ? 5.5 : 3.4;
    const go = (1 - Math.exp(-t * drag)) / drag;
    const g = r * (spray === 'ember' ? -1.4 : spray === 'glitter' || spray === 'star' ? 4 : 9);
    const vx = Math.cos(a) * v;
    const vy = Math.sin(a) * v;
    const px = x + Math.cos(a) * r * 0.16 + vx * go;
    const py = y + Math.sin(a) * r * 0.16 + vy * go + g * t * t * 0.5;
    const slow = Math.exp(-t * drag);
    const color = i % 3 === 0 ? c.light : c.main;
    const size = r * (0.05 + 0.05 * h) * (0.4 + 0.6 * k);
    ctx.globalAlpha = Math.min(1, k * 2.2);
    if (spray === 'steel') {
      streak(ctx, px, py, vx * slow, vy * slow + g * t, 0.05, size * 0.55, i % 2 ? '#FF9A2E' : c.main);
      streak(ctx, px, py, vx * slow, vy * slow + g * t, 0.03, size * 0.26, '#FFFFFF');
    } else if (spray === 'splinter' || spray === 'chip') {
      const turn = seed + i * 2 + t * (i % 2 ? 14 : -11);
      const s = Math.sin(turn) * size;
      const o = Math.cos(turn) * size;
      const slim = spray === 'splinter' ? 0.32 : 0.8;
      const far = spray === 'splinter' ? 2.5 : 1.2;
      ctx.beginPath();
      poly(ctx, [px + o * far, py + s * far, px - s * slim, py + o * slim, px - o * far * 0.8, py - s * far * 0.8, px + s * slim, py - o * slim]);
      ctx.fillStyle = i % 2 ? (spray === 'splinter' ? '#E8A35C' : '#C4A080') : spray === 'splinter' ? '#FFE2AE' : c.main;
      ctx.strokeStyle = '#3A1A0A';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fill();
    } else if (spray === 'bead') {
      const d = size * 5;
      ctx.drawImage(glowSprite(c.main), px - d / 2, py - d / 2, d, d);
      disc(ctx, px, py, size * 0.62, '#FFFBE0');
    } else if (spray === 'gem') {
      const turn = t * 9 + i;
      ctx.beginPath();
      poly(ctx, [px + Math.cos(turn) * size * 1.7, py + Math.sin(turn) * size * 1.7, px - Math.sin(turn) * size * 0.8, py + Math.cos(turn) * size * 0.8,
        px - Math.cos(turn) * size * 1.7, py - Math.sin(turn) * size * 1.7, px + Math.sin(turn) * size * 0.8, py - Math.cos(turn) * size * 0.8]);
      ctx.fillStyle = color;
      ctx.fill();
      disc(ctx, px - size * 0.2, py - size * 0.2, size * 0.34, '#FFFFFF');
    } else if (spray === 'arc') {
      if (i > 5) continue;
      // a thread of plasma that jumps to a new shape every other frame
      const jump = Math.floor(t * 40) + i * 5;
      const far = r * force * (0.5 + 0.5 * h) * easeOutCubic(clamp(t * 9, 0, 1));
      for (const [col, wide] of [[c.deep, 5], [c.main, 2.6], ['#FFFFFF', 1.1]] as const) {
        ctx.strokeStyle = col;
        ctx.lineWidth = wide * k;
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let j = 1; j <= 4; j++) {
          const off = (hash(jump + j * 2.9) - 0.5) * r * 0.2;
          ctx.lineTo(x + Math.cos(a) * far * (j / 4) - Math.sin(a) * off, y + Math.sin(a) * far * (j / 4) + Math.cos(a) * off);
        }
        ctx.stroke();
      }
    } else if (spray === 'ember') {
      const sway = Math.sin(t * 9 + i * 2) * size * 1.4;
      const d = size * (1.5 + 4.5 * clamp(t * 7, 0, 1)) * k + 2; // small at first, or they are one blot
      ctx.drawImage(glowSprite(i % 2 ? c.main : '#FF7A1E'), px + sway - d / 2, py - d / 2, d, d);
      disc(ctx, px + sway, py, size * 0.55 * k + 0.4, c.light);
    } else {
      // glitter and stars turn as they fall, and blink
      const blink = 0.55 + 0.45 * Math.sin(t * 34 + i * 2.4);
      sparkle(ctx, px, py, size * (spray === 'star' ? 3 : 2.5) * blink, color, i + t * 3);
      sparkle(ctx, px, py, size * 1.1, '#FFFFFF', i + t * 3);
    }
  }
}

/** Dust that rolls away to both sides, low over the stone. */
function dust(ctx: Ctx, x: number, y: number, r: number, t: number, n: number, color: string, one = 0): void {
  const life = 0.34; // gone before the rock opens
  if (t >= life) return;
  const img = puffSprite(color);
  for (let i = 0; i < n; i++) {
    const k = clamp(t / (life * (0.7 + 0.3 * hash(i + seed))), 0, 1);
    if (k >= 1) continue;
    const side = one || (i % 2 ? 1 : -1);
    const out = easeOutCubic(k) * r * (0.3 + 0.32 * hash(i * 3.3 + seed));
    const s = r * (0.13 + 0.2 * k) * (0.8 + 0.4 * hash(i * 7.1));
    ctx.globalAlpha = 0.62 * (1 - k) ** 1.3;
    ctx.drawImage(img, x + side * out - s, y - r * 0.02 - k * r * 0.14 * hash(i * 2.2) - s, s * 2, s * 2);
  }
}

// ---------------------------------------------------------------- the sign of each special hammer

/** One leaf of a clover or one flame, pointing up from (0, 0). */
function flame(ctx: Ctx, w: number, h: number, lean: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-w, 0);
  ctx.bezierCurveTo(-w * 1.5, -h * 0.45, -w * 0.1 + lean * 0.4, -h * 0.5, lean, -h);
  ctx.bezierCurveTo(lean * 0.6 + w * 0.5, -h * 0.6, w * 1.6, -h * 0.4, w, 0);
  ctx.quadraticCurveTo(0, w * 0.7, -w, 0);
  ctx.fill();
}

const FAN = ['#FF4E63', '#FFA62E', '#FFE75A', '#5CF08A', '#4CC4FF', '#B982FF'];
/** Gone before the find stands up. */
const SIGN = 0.34;

/** About the point of contact (0, 0); `t` seconds since, `R` its radius. */
function sign(ctx: Ctx, id: HammerId, t: number, R: number): void {
  const p = t / SIGN;
  const pop = easeOutBack(clamp(t / 0.1, 0, 1), 1.6);
  const gone = clamp((1 - p) * 2.4, 0, 1);
  const base = ctx.globalAlpha;
  const c = LOOKS[id];
  ctx.lineCap = ctx.lineJoin = 'round';
  // it is made of light: it shines on what lies behind it
  const halo = R * 1.45 * pop;
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = base * gone * 0.6;
  ctx.drawImage(glowSprite(c.deep), -halo, -halo, halo * 2, halo * 2);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = base * gone;
  switch (id) {
    case 'magnet': {
      // lines of force close on the blow, and the crumbs it threw out come flying back in
      for (let i = 0; i < 3; i++) {
        const q = clamp((p * 1.5 - i * 0.14), 0, 1);
        const s = R * (1.35 - 1.05 * easeInCubic(q));
        ctx.globalAlpha = base * gone * Math.sin(q * Math.PI);
        for (const [side, col] of [[-1, '#FF5468'], [1, '#4FB8FF']] as const) {
          ctx.strokeStyle = col;
          ctx.lineWidth = R * 0.075;
          ctx.beginPath();
          ctx.ellipse(0, -R * 0.08, s, s * 0.72, 0, side < 0 ? Math.PI * 0.72 : -Math.PI * 0.28, side < 0 ? Math.PI * 1.28 : Math.PI * 0.28);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = base * gone;
      for (let i = 0; i < 12; i++) {
        const a = -Math.PI * (0.04 + (0.92 * i) / 11);
        const u = clamp(p * 1.25 - hash(i * 2.1) * 0.12, 0, 1);
        const far = R * (1.5 + 0.5 * hash(i * 4.3)) * Math.sin(u ** 0.62 * Math.PI);
        const s = R * (0.07 + 0.05 * hash(i * 6.1));
        const x = Math.cos(a + u * 0.6) * far;
        const y = Math.sin(a + u * 0.6) * far;
        ctx.beginPath();
        poly(ctx, [x - s, y - s * 0.4, x + s * 0.2, y - s, x + s, y + s * 0.2, x - s * 0.1, y + s]);
        ctx.strokeStyle = '#1A1430';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = i % 3 ? '#8FA2C0' : '#8FE0FF';
        ctx.fill();
      }
      break;
    }
    case 'guard': {
      // a shield of light stands up over the blow
      const s = R * (0.62 + 0.38 * pop) * (1 + p * 0.12);
      ctx.translate(0, -R * 0.1);
      const shape = (k: number): void => {
        ctx.beginPath();
        ctx.moveTo(0, -s * k);
        ctx.quadraticCurveTo(s * 0.5 * k, -s * 0.66 * k, s * 0.86 * k, -s * 0.66 * k);
        ctx.quadraticCurveTo(s * 0.95 * k, s * 0.35 * k, 0, s * k);
        ctx.quadraticCurveTo(-s * 0.95 * k, s * 0.35 * k, -s * 0.86 * k, -s * 0.66 * k);
        ctx.quadraticCurveTo(-s * 0.5 * k, -s * 0.66 * k, 0, -s * k);
      };
      shape(1);
      ctx.globalAlpha = base * gone * 0.34;
      ctx.fillStyle = c.main;
      ctx.fill();
      ctx.globalAlpha = base * gone;
      for (const [col, w] of [[c.deep, 0.15], [c.main, 0.09], ['#FFFFFF', 0.035]] as const) {
        ctx.strokeStyle = col;
        ctx.lineWidth = R * w;
        ctx.stroke();
      }
      shape(0.62);
      ctx.strokeStyle = c.light;
      ctx.lineWidth = R * 0.03;
      ctx.stroke();
      // a gleam runs down it
      const at = lerp(-s, s, clamp(p * 1.5, 0, 1));
      sparkle(ctx, at * 0.5, at * 0.7, R * 0.24 * gone, '#FFFFFF', p * 2);
      break;
    }
    case 'fever':
      // tongues of fire leap up in a crown
      for (let i = 0; i < 5; i++) {
        const u = i / 2 - 1;
        const up = Math.sin(clamp(p * 1.15 - Math.abs(u) * 0.12, 0, 1) ** 0.6 * Math.PI);
        if (up <= 0) continue;
        ctx.save();
        ctx.translate(u * R * 0.62, R * 0.16);
        ctx.rotate(u * 0.42);
        const h = R * (1.75 - Math.abs(u) * 0.6) * up;
        const lean = Math.sin(t * 26 + i * 2) * R * 0.12;
        flame(ctx, R * 0.24, h, lean, '#E83204');
        flame(ctx, R * 0.17, h * 0.76, lean * 0.7, '#FF9A1A');
        flame(ctx, R * 0.09, h * 0.46, lean * 0.4, '#FFF3A8');
        ctx.restore();
      }
      break;
    case 'prism': {
      // white light goes in and six colours come out
      const far = R * 2 * easeOutCubic(clamp(t / 0.16, 0, 1));
      ctx.rotate(-Math.PI * 0.78);
      FAN.forEach((col, i) => {
        const a = (i - 2.5) * 0.17;
        const near = far * clamp(p * 1.6 - 0.6, 0, 1);
        ctx.fillStyle = col;
        ctx.beginPath();
        poly(ctx, [Math.cos(a - 0.03) * near, Math.sin(a - 0.03) * near, Math.cos(a - 0.082) * far, Math.sin(a - 0.082) * far,
          Math.cos(a + 0.082) * far, Math.sin(a + 0.082) * far, Math.cos(a + 0.03) * near, Math.sin(a + 0.03) * near]);
        ctx.fill();
      });
      ctx.rotate(Math.PI * 0.78);
      const s = R * 0.42 * pop;
      ctx.beginPath();
      poly(ctx, [0, -s, s * 0.95, s * 0.7, -s * 0.95, s * 0.7]);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fill();
      ctx.strokeStyle = c.deep;
      ctx.lineWidth = R * 0.05;
      ctx.stroke();
      break;
    }
    case 'lucky': {
      // four leaves of light open and turn once
      ctx.translate(0, -R * 0.18);
      ctx.rotate(0.79 + p * 0.7);
      const s = R * 0.62 * pop;
      for (const [col, k] of [[c.deep, 1.16], [c.main, 1], ['#E8FFC8', 0.52]] as const) {
        ctx.fillStyle = col;
        for (let i = 0; i < 4; i++) {
          ctx.rotate(Math.PI / 2);
          ctx.beginPath();
          heartPath(ctx, 0, -s * 0.78, s * 0.62 * k);
          ctx.fill();
        }
      }
      sparkle(ctx, 0, 0, R * 0.3 * pop, '#FFFBD0', p);
      break;
    }
    case 'cosmic': {
      // a small world, and moons that run round it once
      const s = R * 0.3 * pop;
      ctx.rotate(-0.32);
      const ring = (from: number, to: number): void => {
        for (const [col, w] of [[c.main, 0.07], ['#FFFFFF', 0.024]] as const) {
          ctx.strokeStyle = col;
          ctx.lineWidth = R * w;
          ctx.beginPath();
          ctx.ellipse(0, 0, R * 1.15 * pop, R * 0.38 * pop, 0, from, to);
          ctx.stroke();
        }
      };
      ring(Math.PI, TAU);
      disc(ctx, 0, 0, s * 1.14, '#2A1470');
      disc(ctx, 0, 0, s, '#7A54FF');
      disc(ctx, -s * 0.22, -s * 0.26, s * 0.62, '#A98CFF');
      disc(ctx, -s * 0.36, -s * 0.42, s * 0.24, '#FFFFFF');
      ring(0, Math.PI);
      for (let i = 0; i < 3; i++) {
        for (let g = 3; g >= 0; g--) {
          const a = 0.4 + (i * TAU) / 3 + easeOutCubic(p) * TAU * 0.9 - g * 0.13;
          ctx.globalAlpha = base * gone * (1 - g * 0.27);
          sparkle(ctx, Math.cos(a) * R * 1.15 * pop, Math.sin(a) * R * 0.38 * pop, R * (0.21 - g * 0.035), g ? '#FFD452' : '#FFFBE0', a);
        }
      }
      break;
    }
    case 'drill': {
      // the bit goes in: a screw of light, and a cog of dust thrown off it
      ctx.rotate(t * 15);
      for (const [col, w] of [[c.deep, 0.16], [c.main, 0.1], ['#FFFFFF', 0.035]] as const) {
        ctx.strokeStyle = col;
        ctx.lineWidth = R * w * (1 - p * 0.5);
        for (let arm = 0; arm < 2; arm++) {
          ctx.beginPath();
          for (let i = 0; i <= 18; i++) {
            const u = i / 18;
            const a = arm * Math.PI + u * 4.4;
            const far = R * (0.12 + 0.98 * u) * pop;
            ctx.lineTo(Math.cos(a) * far, Math.sin(a) * far * 0.9);
          }
          ctx.stroke();
        }
      }
      ctx.rotate(-t * 22);
      ctx.beginPath();
      gearPath(ctx, 0, 0, R * 0.34 * pop, 7, 0);
      ctx.fillStyle = '#FFE9B0';
      ctx.fill();
      ctx.strokeStyle = '#7A3600';
      ctx.lineWidth = R * 0.045;
      ctx.stroke();
      break;
    }
    case 'ember': {
      // the stone glows through where it was hit, and coals hop out
      const s = R * 1.15 * easeOutCubic(clamp(t / 0.16, 0, 1));
      const cool = 1 - p;
      for (const [col, w] of [['#7A0A10', 0.11], ['#FF5A0A', 0.065], ['#FFF0A8', 0.024]] as const) {
        ctx.strokeStyle = col;
        ctx.lineWidth = R * w * (0.35 + 0.65 * cool);
        ctx.beginPath();
        for (let i = 0; i < 7; i++) {
          const a = i * 0.898 + 0.3;
          const bend = a + (hash(i * 3.9) - 0.5) * 0.7;
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * s * 0.3, Math.sin(a) * s * 0.26);
          ctx.lineTo(Math.cos(a + (i % 2 ? 0.34 : -0.34)) * s * 0.55, Math.sin(a + (i % 2 ? 0.34 : -0.34)) * s * 0.5);
          ctx.lineTo(Math.cos(bend) * s * (0.8 + 0.2 * hash(i)), Math.sin(bend) * s * 0.85);
        }
        ctx.stroke();
      }
      for (let i = 0; i < 6; i++) {
        const u = i / 2.5 - 1;
        const x = u * R * 1.7 * p;
        const y = -Math.sin(clamp(p * 1.2, 0, 1) * Math.PI) * R * (0.9 + 0.5 * hash(i * 5.7));
        const q = R * (0.11 + 0.05 * hash(i * 2.9));
        const d = q * 5;
        ctx.drawImage(glowSprite('#FF7A1E'), x - d / 2, y - d / 2, d, d);
        ctx.beginPath();
        poly(ctx, [x - q, y - q * 0.2, x - q * 0.2, y - q, x + q, y - q * 0.4, x + q * 0.6, y + q * 0.8, x - q * 0.6, y + q * 0.8]);
        ctx.fillStyle = '#4A0A12';
        ctx.fill();
        disc(ctx, x, y, q * 0.5, '#FFC24A');
      }
      break;
    }
    case 'starfall':
      // three stars come down on the blow, one behind the other
      for (let i = 0; i < 3; i++) {
        const u = clamp((t - i * 0.055) / 0.17, 0, 1);
        const out = clamp((t - i * 0.055 - 0.17) / 0.2, 0, 1);
        if (u <= 0 || out >= 1) continue;
        const from = R * (2.3 - i * 0.25) * (1 - u * u);
        const a = -Math.PI * (0.16 + i * 0.17);
        const tx = (i - 1) * R * 0.34;
        const x = tx + Math.cos(a) * from;
        const y = Math.sin(a) * from;
        ctx.globalAlpha = base * (1 - out);
        if (u < 1) {
          const tail = R * 0.95;
          ctx.fillStyle = withAlpha('#A4C4FF', 0.8);
          ctx.beginPath();
          poly(ctx, [x + Math.cos(a) * tail, y + Math.sin(a) * tail, x - Math.sin(a) * R * 0.13, y + Math.cos(a) * R * 0.13, x + Math.sin(a) * R * 0.13, y - Math.cos(a) * R * 0.13]);
          ctx.fill();
        }
        const s = R * (0.34 + 0.5 * out);
        for (const [col, k] of [['#FFC83A', 1], ['#FFFDE8', 0.55]] as const) {
          ctx.fillStyle = col;
          ctx.beginPath();
          for (let j = 0; j < 10; j++) {
            const b = -Math.PI / 2 + (j * Math.PI) / 5 + u * 3 + i;
            const q = s * k * (j % 2 ? 0.48 : 1);
            ctx.lineTo(x + Math.cos(b) * q, y + Math.sin(b) * q);
          }
          ctx.closePath();
          ctx.fill();
        }
      }
      break;
  }
  ctx.globalAlpha = base;
}

/** A blow that slid off: sparks along the skid, grey dust, a scratch that fades. No ring and no flash. */
function drawGlance(ctx: Ctx, x: number, y: number, r: number, t: number): void {
  const still = calm();
  if (!still && t < 0.12) {
    const k = 1 - t / 0.12;
    const s = r * 0.26 * (0.7 + 0.3 * k);
    ctx.globalAlpha = k;
    ctx.drawImage(glowSprite(ASH), x - s, y - s, s * 2, s * 2);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(0.45);
    ctx.scale(1, 0.4);
    sparkle(ctx, 0, 0, r * 0.3 * k, '#F2E6D4', 0);
    ctx.restore();
  }
  ctx.lineCap = 'round';
  for (let i = 0; !still && i < 13; i++) {
    const life = 0.34 * (0.5 + 0.5 * hash(seed + i * 4.1));
    if (t >= life) continue;
    const a = -0.5 + (hash(seed + i * 2.7) - 0.5) * 0.8; // all of them the way the face went
    const v = r * (2.2 + 2.6 * hash(seed + i * 6.7));
    const go = (1 - Math.exp(-t * 4)) / 4;
    const slow = Math.exp(-t * 4);
    const fall = r * 9 * t;
    ctx.globalAlpha = 0.9 * (1 - t / life);
    streak(ctx, x + Math.cos(a) * v * go, y + Math.sin(a) * v * go + fall * t * 0.5, Math.cos(a) * v * slow, Math.sin(a) * v * slow + fall, 0.04, 2, i % 3 ? '#C98A5A' : '#E8D8C4');
  }
  if (!still) dust(ctx, x, y, r, t, 5, ASH, 1);
  if (t < 0.4) {
    ctx.globalAlpha = 0.8 * (1 - t / 0.4);
    ctx.strokeStyle = '#EDE4DC';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      ctx.moveTo(x - r * 0.02, y + r * (0.05 + i * 0.055));
      ctx.lineTo(x + r * (0.3 - i * 0.05) * (still ? 1 : easeOutCubic(clamp(t / 0.09, 0, 1))), y + r * (0.13 + i * 0.055));
    }
    ctx.stroke();
  }
}

function drawContact(ctx: Ctx, x: number, y: number, r: number, t: number): void {
  if (grade === 'MISS') {
    drawGlance(ctx, x, y, r, t);
    return;
  }
  const jackpot = grade === 'JACKPOT';
  const fine = jackpot || grade === 'PERFECT';
  const force = jackpot ? 1.3 : fine ? 1.12 : 0.74;
  const c = frozen;
  if (calm()) {
    const k = 1 - t / 0.3;
    if (k > 0 && flash) {
      const s = r * 0.42;
      ctx.globalAlpha = k;
      ctx.drawImage(flash, x - s, y - s, s * 2, s * 2);
    }
    return;
  }
  dust(ctx, x, y + r * 0.04, r * force, t, fine ? 5 : 4, SMOKE);
  // the ring runs out over the shoulder of the rock, tilted with it
  const out = easeOutCubic(clamp(t / 0.26, 0, 1));
  if (t < 0.26) {
    const left = 1 - t / 0.26;
    shock(ctx, x, y, r * (0.16 + 0.62 * force * out), r * 0.1 * left, 0.62, c.main, left);
    shock(ctx, x, y, r * (0.17 + 0.64 * force * out), r * 0.035 * left + 0.5, 0.62, '#FFFFFF', left);
  }
  if (fine && t > 0.05 && t < 0.4) {
    const u = (t - 0.05) / 0.35;
    shock(ctx, x, y, r * (0.2 + 1.2 * easeOutCubic(u)), r * 0.04 * (1 - u), 0.62, c.light, (1 - u) * 0.6);
  }
  if (isSpecial(struck) && t < SIGN) {
    ctx.save();
    ctx.globalAlpha = skinned ? 0.6 : 1;
    ctx.translate(x, y);
    sign(ctx, struck, t, r * (fine ? 0.5 : 0.36) * (skinned ? 0.85 : 1));
    ctx.restore();
  }
  if (t < FLASH && flash) {
    // sharp and at full size at once; it narrows to a needle as it goes
    const k = 1 - t / FLASH;
    const s = r * (fine ? 0.72 : 0.42) * (jackpot ? 1.12 : 1) * (0.45 + 0.55 * k);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((1 - k) * 0.3 + (seed % 7) * 0.13);
    ctx.globalAlpha = Math.min(1, k * 1.5);
    ctx.drawImage(flash, -s, -s, s * 2, s * 2);
    ctx.restore();
  }
  if (fine && t < 0.16) {
    // the cross of a fine blow, along the haft and across it
    const k = 1 - t / 0.16;
    const far = r * (jackpot ? 1.25 : 1.02) * (0.55 + 0.45 * easeOutCubic(clamp(t / 0.07, 0, 1)));
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(0.47);
    for (const [col, w, l] of [[c.main, 0.075, 1], ['#FFFFFF', 0.034, 0.86]] as const) {
      ctx.globalAlpha = k;
      ctx.fillStyle = col;
      ctx.beginPath();
      const q = r * w * k;
      poly(ctx, [far * l, 0, 0, q, -far * l, 0, 0, -q]);
      poly(ctx, [0, far * l * 0.62, q, 0, 0, -far * l * 0.62, -q, 0]);
      ctx.fill();
    }
    ctx.restore();
  }
  // (a skin brings pieces of its own)
  sprays(ctx, x, y, r, t, Math.round((jackpot ? 20 : fine ? 15 : 8) * (skinned ? 0.5 : 1)), force, c.spray, c);
}

addLayer({
  handle(e, view) {
    if (e.type !== 'impact' || e.isAuto) return;
    grade = e.grade;
    seed = (seed * 7 + 13) % 997;
    struck = hammerVisual(view.hammerLevel, view.equippedHammer);
    skinned = !!wornSkin();
    frozen = grade === 'MISS' ? DULL : look;
  },
  drawBack(_ctx, view, stage, layout) {
    bareTrail(false);
    if (view.phase === 'IDLE' && !view.swing && !view.split && view.time - view.geode.spawnedAt > 0.35) ready(view, stage, Math.min(2, layout.dpr));
  },
  drawFront(ctx, view, stage) {
    bareTrail(false);
    if (blow > 0.7 || view.frenzy || view.recut) return;
    const { x, y } = stage.hammer.impact;
    ctx.save();
    drawContact(ctx, x, y, stage.geode.r, blow);
    ctx.restore();
  },
});
