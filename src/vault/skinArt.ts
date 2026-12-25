/**
 * How a worn skin looks. The art is rendered in parts (art/skins.py); this file puts them
 * together and brings them to life: idle motion, the swing trail and the impact burst.
 * Callers on the stage (renderer, Deep Dig) use drawStageHammer and drawSkinImpact;
 * menus use drawSkinPortrait and skinImageUrl.
 */
import { clamp, hash, sparkle, TAU, type Ctx } from '../render/fxMath';
import { drawElementBack, drawElementFront, drawForceBands } from '../render/hammerElement';
import { drawHammer, drawHammerFire, hammerDesign, type HammerPose } from '../render/hammerRenderer';
import { setTrailVisual } from '../render/hammerSwing';
import { sprite, spriteUrl } from '../render/sprites';
import type { HammerVisual, HitGrade } from '../shared/types';
import {
  additive, bolt, bounce, drawTrail, fleck, hexRing, mote, rays, ring, scatter, soft, starBurst, starHalo, starReach,
  starShimmer, starTrail, twinkle, type TrailStyle,
} from './skinFx';
import { SKIN_META as FIRST, type SkinMeta } from './skinMeta';
import { SKIN_META_2 } from './skinMeta2';
import { SKIN_META_3 } from './skinMeta3';
import { SKIN_META_4 } from './skinMeta4';
import type { SkinRarity } from './types';

const SKIN_META: Record<string, SkinMeta> = { ...FIRST, ...SKIN_META_2, ...SKIN_META_3, ...SKIN_META_4 };

let worn: string | null = null;

/** The vault calls this on load and whenever the worn skin changes. */
export function setWornSkin(id: string | null): void {
  worn = id;
}

export const wornSkin = (): string | null => worn;

/**
 * True when the worn skin draws its own swing trail (Rare and better), so the stage can leave
 * out the hammer's smear and after-images underneath it.
 */
export const skinOwnsTrail = (): boolean => {
  const meta = worn && (LOOKS[worn]?.trail ?? (LOOKS[worn] && starTrail())) ? SKIN_META[worn] : undefined;
  return !!meta && ready(worn!, meta); // until the art has loaded the plain hammer keeps its smear
};

/** How the player is doing, for the skins that show it. The stage sets it every frame. */
const mood = { streak: 0, fine: false, since: 99 };
export function setSkinMood(streak: number, grade: HitGrade | null, sinceHit: number): void {
  mood.streak = streak;
  mood.fine = grade === 'PERFECT' || grade === 'JACKPOT';
  mood.since = sinceHit;
}

// Design space: grip at (0,0), y down, 100 units = one hammer length, head centred at (0,-80).
const HY = -80;
const UNIT = 100;

const calmQuery =
  typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
const calm = (): boolean => !!calmQuery?.matches;

// ---------------------------------------------------------------- images
type Pic = HTMLImageElement;

/** A one-piece skin is its own still; the rest keep `<id>.webp` for the still and name each part. */
function pic(id: string, part: string): Pic | null {
  const parts = SKIN_META[id]?.parts;
  return sprite(parts && part === 'body' && Object.keys(parts).length === 1 ? `skins/${id}` : `skins/${id}_${part}`);
}

/** The bench ends close to the resting hammer: the widest heads lean a little further in. */
const tuck = (p: Paint, by: number): void => p.ctx.translate(-by * (1 - p.spread), 0);

/** Every part decoded? Asking also starts the decoding. */
function ready(id: string, meta: SkinMeta): boolean {
  let all = true;
  for (const part in meta.parts) if (!pic(id, part)) all = false;
  return all;
}

/** A part where it was modelled. */
function at(p: Paint, part: string, dx = 0, dy = 0): void {
  const img = pic(p.id, part);
  const b = p.meta.parts[part];
  if (img && b) p.ctx.drawImage(img, b[0] + dx, b[1] + dy, b[2], b[3]);
}

/** A part turned and scaled about a point of the design. */
function swung(p: Paint, part: string, px: number, py: number, angle: number, sx = 1, sy = 1, dx = 0, dy = 0): void {
  const c = p.ctx;
  c.save();
  c.translate(px + dx, py + dy);
  c.rotate(angle);
  c.scale(sx, sy);
  c.translate(-px, -py);
  at(p, part);
  c.restore();
}

/** A loose part (modelled about its own centre) placed at (x, y). */
function free(p: Paint, part: string, x: number, y: number, angle = 0, sx = 1, sy = sx): void {
  const img = pic(p.id, part);
  const b = p.meta.parts[part];
  if (!img || !b) return;
  const c = p.ctx;
  c.save();
  c.translate(x, y);
  if (angle) c.rotate(angle);
  c.scale(sx, sy);
  c.drawImage(img, b[0], b[1], b[2], b[3]);
  c.restore();
}

// ---------- white heat and shine, both masked by the art ----------
const whites = new Map<string, HTMLCanvasElement | null>();

function whiteOf(key: string, img: Pic): HTMLCanvasElement | null {
  let c = whites.get(key);
  if (c === undefined) {
    c = null;
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const g = canvas.getContext('2d');
    if (g) {
      g.drawImage(img, 0, 0);
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, canvas.width, canvas.height);
      c = canvas;
    }
    whites.set(key, c);
  }
  return c;
}

let shineCanvas: HTMLCanvasElement | null = null;

/** A diagonal gleam that crosses a part every few seconds. */
function shine(p: Paint, part: string, period: number): void {
  if (p.still) return;
  const u = (((p.t % period) + period) % period) / period;
  if (u > 0.26) return;
  const img = pic(p.id, part);
  const b = p.meta.parts[part];
  if (!img || !b) return;
  shineCanvas ??= document.createElement('canvas');
  const w = Math.min(256, img.naturalWidth);
  const h = Math.ceil((w * b[3]) / b[2]);
  if (shineCanvas.width !== w) shineCanvas.width = w;
  if (shineCanvas.height !== h) shineCanvas.height = h;
  const g = shineCanvas.getContext('2d');
  if (!g) return;
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, w, h);
  g.drawImage(img, 0, 0, w, h);
  g.globalCompositeOperation = 'source-in';
  const x = -0.4 * w + (u / 0.26) * 1.8 * w;
  const grad = g.createLinearGradient(x - w * 0.13, 0, x + w * 0.13, w * 0.1);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.6)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  p.ctx.drawImage(shineCanvas, b[0], b[1], b[2], b[3]);
}

/** A struck head flashes white. */
function heat(p: Paint, part: string): void {
  if (p.flash <= 0.02) return;
  const img = pic(p.id, part);
  const b = p.meta.parts[part];
  if (!img || !b) return;
  const white = whiteOf(`${p.id}_${part}`, img);
  if (!white) return;
  const base = p.ctx.globalAlpha;
  p.ctx.globalAlpha = base * Math.min(1, p.flash) * 0.8;
  p.ctx.drawImage(white, b[0], b[1], b[2], b[3]);
  p.ctx.globalAlpha = base;
}

// ---------------------------------------------------------------- the painter
interface Paint {
  ctx: Ctx;
  id: string;
  meta: SkinMeta;
  /** Clock in seconds. Frozen under reduced motion. */
  t: number;
  /** Head squash, gentled: these heads are too ornate to flatten like a mallet. */
  squash: number;
  flash: number;
  /** An after-image: only the solid metal. */
  ghost: boolean;
  /** Reduced motion: no particles, no travelling gleam. */
  still: boolean;
  /** 0..1 room to spread wide ornaments before they would leave the screen. */
  spread: number;
  /** 0..1 how far down the swing it is. */
  down: number;
  /** On show in a menu: nobody is playing, so it runs through what it can do. */
  menu: boolean;
}

/** Run `fn` with the head's squash about its centre. */
function head(p: Paint, fn: () => void, pulse = 1): void {
  const c = p.ctx;
  c.save();
  c.translate(0, HY);
  c.scale(p.squash * pulse, pulse / Math.sqrt(p.squash));
  c.translate(0, -HY);
  fn();
  c.restore();
}

/** A single-piece skin. */
function body(p: Paint, gleam = 0): void {
  head(p, () => {
    at(p, 'body');
    if (gleam && !p.ghost) shine(p, 'body', gleam);
    heat(p, 'body');
  });
}

/** Haft, then squashed head: the common base of the multi-part skins. */
function headPart(p: Paint, gleam = 3.4): void {
  at(p, 'head');
  if (!p.ghost) shine(p, 'head', gleam);
  heat(p, 'head');
}

/** Specks that drift up (rise > 0) or fall from a box and fade, forever. */
function drift(
  p: Paint, n: number, x: number, y: number, w: number, h: number, rise: number, speed: number,
  color: string, r: number, seed: number,
): void {
  if (p.still || p.ghost) return;
  for (let i = 0; i < n; i++) {
    const u = (p.t * speed * (0.75 + 0.5 * hash(seed + i)) + hash(seed + i * 3.3)) % 1;
    const a = Math.sin(u * Math.PI);
    mote(
      p.ctx,
      x + (hash(seed + i * 7.7) - 0.5) * w + Math.sin(u * 5 + i) * 4,
      y + (hash(seed + i * 5.1) - 0.5) * h - u * rise,
      r * (0.6 + 0.6 * hash(seed + i * 2.2)), color, a,
    );
  }
}

/** Glints that wink at fixed spots. */
function glints(p: Paint, spots: ReadonlyArray<readonly [number, number]>, size: number, color: string): void {
  if (p.ghost) return;
  spots.forEach(([x, y], i) => {
    const k = Math.max(0, Math.sin(p.t * 1.7 + i * 2.4) - 0.6) / 0.4;
    twinkle(p.ctx, x, y, size * k, color, k, i);
  });
}

// ---------------------------------------------------------------- Celestial scenery
/** A curtain of northern light, rippled slice by slice. */
function veil(p: Paint, x: number, y: number, w: number, h: number, phase: number, alpha: number, add = true): void {
  const img = sprite('skins/aurora_veil');
  if (!img) return;
  const c = p.ctx;
  const n = 16;
  const base = c.globalAlpha;
  const op = c.globalCompositeOperation;
  const quality = c.imageSmoothingQuality;
  c.imageSmoothingQuality = 'low';
  c.globalCompositeOperation = add ? 'lighter' : 'source-over';
  const sw = img.naturalWidth / n;
  const dw = w / n;
  for (let i = 0; i < n; i++) {
    const a = i / n;
    const wave = Math.sin(a * 7 + p.t * 1.3 + phase) * 6 + Math.sin(a * 13 - p.t * 0.9 + phase) * 3;
    const tall = 1 + 0.22 * Math.sin(a * 11 + p.t * 2.1 + phase * 2);
    c.globalAlpha = base * alpha * (0.82 + 0.18 * Math.sin(a * 17 - p.t * 2.6));
    c.drawImage(img, i * sw, 0, sw, img.naturalHeight, x - w / 2 + i * dw, y - h / 2 + wave - h * (tall - 1), dw + 0.7, h * tall);
  }
  c.globalAlpha = base;
  c.globalCompositeOperation = op;
  c.imageSmoothingQuality = quality;
}

let cloud: HTMLCanvasElement | null = null;

/** Violet, rose and gold gas around the newborn star, mixed once. */
function nebula(c: Ctx, alpha: number): void {
  if (!cloud) {
    cloud = document.createElement('canvas');
    cloud.width = cloud.height = 128;
    const g = cloud.getContext('2d');
    if (!g) return;
    g.scale(128 / 200, 128 / 200);
    g.translate(100, 180);
    additive(g, () => {
      soft(g, -22, -96, 76, '#6a20e0', 0.42);
      soft(g, 24, -66, 72, '#ff2c88', 0.3);
      soft(g, 0, -80, 100, '#ffa828', 0.24);
    });
  }
  const base = c.globalAlpha;
  const quality = c.imageSmoothingQuality;
  c.globalAlpha = base * alpha;
  c.imageSmoothingQuality = 'low';
  c.drawImage(cloud, -100, -180, 200, 200);
  c.globalAlpha = base;
  c.imageSmoothingQuality = quality;
}

/** Half of a tipped ring: the far side is drawn before the star, the near side after. */
function hoop(p: Paint, part: string, angle: number, lean: number, front: boolean): void {
  const img = pic(p.id, part);
  const b = p.meta.parts[part];
  if (!img || !b) return;
  const c = p.ctx;
  c.save();
  c.translate(0, HY);
  c.rotate(angle);
  c.scale(p.spread < 1 ? 0.8 + 0.2 * p.spread : 1, lean);
  const half = img.naturalHeight / 2;
  c.drawImage(img, 0, front ? half : 0, img.naturalWidth, half, b[0], front ? 0 : b[1], b[2], b[3] / 2);
  c.restore();
}

/** Something riding a tipped ring; `depth` > 0 is the near side. */
function orbit(t: number, angle: number, rx: number, lean: number, speed: number, phase: number): { x: number; y: number; depth: number } {
  const a = t * speed + phase;
  const lx = Math.cos(a) * rx;
  const ly = Math.sin(a) * rx * lean;
  return {
    x: lx * Math.cos(angle) - ly * Math.sin(angle),
    y: HY + lx * Math.sin(angle) + ly * Math.cos(angle),
    depth: Math.sin(a),
  };
}

/** A koi swimming: the sprite bent along its length by a travelling wave. */
function koi(p: Paint, part: string, x: number, y: number, angle: number, k: number, phase: number): void {
  const img = pic(p.id, part);
  const b = p.meta.parts[part];
  if (!img || !b) return;
  const c = p.ctx;
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(k, k);
  const n = 10;
  const sw = img.naturalWidth / n;
  const dw = b[2] / n;
  for (let i = 0; i < n; i++) {
    const tail = 1 - i / (n - 1); // the head is at the right
    const bend = p.still ? 0 : Math.sin(p.t * 9 + phase + i * 0.75) * 4.4 * tail * tail;
    c.drawImage(img, i * sw, 0, sw, img.naturalHeight, b[0] + i * dw, b[1] + bend, dw + 0.35, b[3]);
  }
  c.restore();
}

// ---------------------------------------------------------------- the skins
interface Look {
  rarity: SkinRarity;
  draw(p: Paint): void;
  trail?: TrailStyle;
  /** How far it reaches to the right of the head at rest, if wider than the head itself. */
  half?: number;
  /** The burst where it lands. `u` = target radius / 100. */
  impact(c: Ctx, id: string, age: number, u: number): void;
}

const TRAIL = (
  bands: readonly string[], kind: TrailStyle['kind'], flecks: number, outer = 1.12, life = 0.17, inner = 0.55,
): TrailStyle => ({ bands, kind, flecks, outer, inner, life });

/** The shared opening of every burst: a flash and a ring on the bench. */
function slam(c: Ctx, age: number, u: number, color: string, size: number): void {
  if (age < 0.16) {
    const k = 1 - age / 0.16;
    additive(c, () => soft(c, 0, 0, u * size * (0.5 + 0.6 * (1 - k)), color, k));
  }
  if (age < 0.42) {
    const k = age / 0.42;
    ring(c, 0, u * 8, u * size * (0.25 + 1.05 * (1 - (1 - k) ** 3)), u * 7 * (1 - k), color, 1 - k);
  }
}

/** A puff of rounded dust or steam. */
function puffs(c: Ctx, age: number, life: number, u: number, n: number, color: string, size: number, seed: number): void {
  if (age >= life) return;
  const k = age / life;
  const out = 1 - (1 - k) ** 3;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI * (i / (n - 1)) + (hash(seed + i) - 0.5) * 0.4;
    const d = u * size * (0.3 + 0.9 * out) * (0.6 + 0.5 * hash(seed + i * 3));
    soft(c, Math.cos(a) * d * 1.3, Math.sin(a) * d * 0.7, u * size * (0.22 + 0.3 * out), color, (1 - k) * 0.85);
  }
}

/** Throw flecks of the trail's kind. */
function sparks(
  c: Ctx, age: number, u: number, kind: TrailStyle['kind'], colors: readonly string[], n: number, speed: number,
  size: number, life: number, gravity: number, seed: number,
): void {
  scatter(0, 0, age, life, n, speed * u, gravity * u, seed, (x, y, k, i) => {
    fleck(c, kind, x, y, u * size * (0.6 + 0.8 * hash(seed + i * 4.1)) * (0.4 + 0.6 * k), colors[i % colors.length]!, k, i);
  });
}

/** Throw little copies of one of the skin's own parts. */
function debris(
  c: Ctx, id: string, part: string, age: number, u: number, n: number, speed: number, size: number, life: number, seed: number,
): void {
  const img = pic(id, part);
  const b = SKIN_META[id]?.parts[part];
  if (!img || !b) return;
  scatter(0, 0, age, life, n, speed * u, 520 * u, seed, (x, y, k, i) => {
    const s = u * size * (0.7 + 0.6 * hash(seed + i)) * (0.4 + 0.6 * k);
    c.save();
    c.translate(x, y);
    c.rotate(i * 1.7 + age * (i % 2 ? 7 : -7));
    c.drawImage(img, (-b[2] / 2) * s, (-b[3] / 2) * s, b[2] * s, b[3] * s);
    c.restore();
  });
}

const KETTLE_SPOUT = [57, -104] as const;
const DRUMS: ReadonlyArray<readonly [number, number]> = [
  [-45.7, -95], [-27.7, -119.3], [0.9, -128.6], [29.2, -119.3], [46.3, -95],
];

/** Seconds on the stage clock of the last blow the gumball machine took, so its sweets can settle. */
let jolted = -9;
const DOME = [0.7, -94.9] as const;
const GUMS = ['gum1', 'gum2', 'gum3'] as const;
/** Flowers on the cactus: x, y, size, phase of its opening. */
const FLOWERS: ReadonlyArray<readonly [number, number, number, number]> = [
  [21, -103, 0.5, 2.2], [43, -112, 0.62, 4.1], [-4, -124, 1, 0],
];
const HEARTH = [-4.8, -61] as const;
const SNOUT = [-45, -119] as const;

/** Where the boombox's cones sit, and the ends of its display (art/skins3.py prints them). */
const CONES: ReadonlyArray<readonly [number, number]> = [[-14.59, -73.42], [28.91, -73.42]];
const EQ_COLORS = ['#2cf5d8', '#2cf5d8', '#ffe22e', '#ff4aa4'] as const;

/** The World Tree's year: its crown, its leaf, and the light it gives. Each step of the streak ladder brings the next season. */
const SEASONS = [
  { crown: 'head', leaf: 'leaf0', glow: '#7dff5a', spark: ['#c8ff7a', '#ff9acc', '#ffffff'], trail: TRAIL(['#2f9a1c', '#8ee63a', '#ffb0da', '#fbffe0'], 'petal', 34, 1.5, 0.34, 0.34) },
  { crown: 'summer', leaf: 'leaf1', glow: '#1ef08a', spark: ['#5cf5a0', '#ffd23c', '#ffffff'], trail: TRAIL(['#04804a', '#1fd070', '#ffd23c', '#f4ffe0'], 'petal', 34, 1.5, 0.34, 0.34) },
  { crown: 'autumn', leaf: 'leaf2', glow: '#ffc02a', spark: ['#ffd23c', '#ff5a1e', '#fff6c0'], trail: TRAIL(['#d8300c', '#ff9414', '#ffd83c', '#fffbe0'], 'petal', 34, 1.5, 0.34, 0.34) },
  { crown: 'winter', leaf: 'leaf3', glow: '#7cd4ff', spark: ['#bfeaff', '#7cc4ff', '#ffffff'], trail: TRAIL(['#2a78e8', '#7cc8ff', '#d8f2ff', '#ffffff'], 'snow', 30, 1.5, 0.34, 0.34) },
] as const;
const seasonOf = (streak: number): number => (streak >= 15 ? 3 : streak >= 10 ? 2 : streak >= 5 ? 1 : 0);
let season = 0;
let seasonClock = 0;
let seasonsWarm = false;

/** The year on the stage: eases towards the streak's season, a second or so for each. */
function yearNow(p: Paint): number {
  if (p.menu) return p.still ? 0 : (p.t * 0.32) % 4;
  const goal = seasonOf(mood.streak);
  const dt = clamp(p.t - seasonClock, 0, 0.05);
  seasonClock = p.t;
  season = p.still ? goal : season < goal ? Math.min(goal, season + dt * 1.6) : Math.max(goal, season - dt * 2.4);
  return season;
}

/** How far the scarab's wings stand open, 0..1: snaps open on a fine blow, settles shut. */
function scarabOpen(p: Paint): number {
  if (p.still) return 0;
  const age = p.menu ? p.t % 4.4 - 1 : mood.fine ? mood.since : 99;
  if (age < 0 || age > 1.7) return 0;
  if (age < 0.16) return 1 - (1 - age / 0.16) ** 3;
  if (age < 1.15) return 1 + 0.07 * Math.sin((age - 0.16) * 22) * Math.exp(-(age - 0.16) * 4);
  const k = 1 - (age - 1.15) / 0.55;
  return k * k * (3 - 2 * k);
}

/** The rocket's bells (x, y, half-width), the gantry's countdown lamps, and how far the glove shoots out (art/skins4.py). */
const NOZZLES: ReadonlyArray<readonly [number, number, number]> = [[51, -80, 9.4], [46.5, -66.9, 5.4]];
const LAMPS: ReadonlyArray<readonly [number, string]> = [[-33.2, '#ff3a1e'], [-22, '#ffb01e'], [-10.8, '#6cff2a']];
const PUNCH = 9;
const JET = ['#ff5a10', '#ffb41e', '#fff8d0'] as const;

/** A rocket's flame running off to the right: three nested tongues, hottest inside. */
function jet(c: Ctx, x: number, y: number, len: number, w: number, t: number): void {
  const lick = 1 + 0.12 * Math.sin(t * 47) + 0.08 * Math.sin(t * 71 + 1);
  for (let i = 0; i < 3; i++) {
    const far = len * (1 - i * 0.28) * lick;
    const h = w * (1 - i * 0.25);
    c.fillStyle = JET[i]!;
    c.beginPath();
    c.moveTo(x, y - h);
    c.quadraticCurveTo(x + far * 0.45, y - h * 1.35, x + far, y + Math.sin(t * 33 + i) * w * 0.2);
    c.quadraticCurveTo(x + far * 0.45, y + h * 1.35, x, y + h);
    c.fill();
  }
}

/** One stone for each Titan, by place, where art/skins4.py says each one lies. */
const TITAN_STONES: ReadonlyArray<readonly [number, number, string]> = [
    [-52.5, -98, '#1ee8a0'], [-53.1, -84.8, '#2e74ff'], [-53.7, -71.5, '#ff9a1e'], [-54.3, -59.1, '#b040ff'],
  [25.1, -95.4, '#5ce4ff'], [26.7, -79.6, '#ff3418'], [25, -64, '#ff4cb0'], [-11.8, -83.9, '#a4ff2e'],
];
const TITAN_LIGHTS = TITAN_STONES.map((s) => s[2]);
/** Loose chips about the great fist: x, y, size, how fast each bobs. */
const CHIPS: ReadonlyArray<readonly [number, number, number, number]> = [[-46, -123, 0.62, 1.3], [-6, -128, 0.8, 1], [40, -120, 0.52, 1.6]];
const FISSURE = [['#24124a', 26], ['#ff9a14', 17], ['#fff2b0', 8]] as const;

/** Jagged cracks running out over the bench, each narrowing to a point. `grow` 0..1 is how far they have run. */
function fissure(c: Ctx, n: number, reach: number, grow: number, width: number, color: string): void {
  c.fillStyle = color;
  c.beginPath();
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.55 * hash(i * 2.9 + 1)) * TAU) / n;
    const far = reach * (0.55 + 0.55 * hash(i * 3.7)) * grow;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    // out along one lip, back along the other
    for (let j = 0; j <= 14; j++) {
      const s = j <= 7 ? j : 14 - j;
      const bend = s ? (hash(i * 7.3 + s * 1.9) - 0.5) * reach * 0.15 * Math.min(1, grow * 1.4) : 0;
      const off = bend + (j <= 7 ? 0.5 : -0.5) * width * (1 - s / 7);
      const d = (s / 7) * far;
      const x = ca * d - sa * off;
      const y = (sa * d + ca * off) * 0.48;
      if (j) c.lineTo(x, y);
      else c.moveTo(x, y);
    }
  }
  c.fill();
}

const LOOKS: Record<string, Look> = {
  // ------------------------------------------------------------ Common
  driftwood: {
    rarity: 'COMMON',
    draw: (p) => body(p),
    impact(c, _id, age, u) {
      slam(c, age, u, '#f0d8a8', 70);
      puffs(c, age, 0.5, u, 7, '#d8c4a0', 60, 1);
      sparks(c, age, u, 'shard', ['#c8ab84', '#8a6a4a', '#e4cba6'], 12, 260, 6, 0.6, 620, 2);
    },
  },
  copperkettle: {
    rarity: 'COMMON',
    draw(p) {
      body(p);
      if (p.still || p.ghost) return;
      // still warm: a thread of steam from the spout
      for (let i = 0; i < 4; i++) {
        const u = (p.t * 0.55 + i / 4) % 1;
        soft(
          p.ctx, KETTLE_SPOUT[0] + Math.sin(u * 6 + i) * 4 + u * 9, KETTLE_SPOUT[1] - 3 - u * 30,
          3 + u * 9, '#fff6ec', Math.sin(u * Math.PI) * 0.55,
        );
      }
    },
    impact(c, _id, age, u) {
      slam(c, age, u, '#ffb070', 70);
      puffs(c, age, 0.75, u, 8, '#fff4ec', 70, 3);
      sparks(c, age, u, 'star', ['#ff9a50', '#ffd08a'], 9, 250, 3.4, 0.5, 480, 4);
    },
  },
  riverslate: {
    rarity: 'COMMON',
    draw: (p) => body(p),
    impact(c, _id, age, u) {
      slam(c, age, u, '#bcd4e8', 74);
      puffs(c, age, 0.5, u, 8, '#b8c4cc', 62, 5);
      sparks(c, age, u, 'shard', ['#8496a6', '#4a5868', '#cdd8e0'], 13, 270, 6, 0.6, 700, 6);
    },
  },
  rollingpin: {
    rarity: 'COMMON',
    draw(p) {
      body(p);
      drift(p, 3, -34, -66, 24, 14, -26, 0.45, '#fff4dc', 1.5, 8);
    },
    impact(c, _id, age, u) {
      slam(c, age, u, '#fff0cc', 68);
      puffs(c, age, 0.85, u, 11, '#fffaf0', 82, 7);
      sparks(c, age, u, 'drop', ['#fff4dc', '#ffe8b8'], 16, 220, 2.6, 0.75, 240, 8);
      sparks(c, age, u, 'petal', ['#f2b83c'], 6, 240, 4.4, 0.7, 520, 9);
    },
  },
  acorncap: {
    rarity: 'COMMON',
    draw(p) {
      at(p, 'haft');
      // the leaf hangs from the side shoot: a slow sway with a quick shiver on top
      const sway = Math.sin(p.t * 1.9) * 0.1 + Math.max(0, Math.sin(p.t * 0.8)) * Math.sin(p.t * 9) * 0.05;
      swung(p, 'leaf', 13.5, -26.5, sway - p.flash * 0.5, 1, 1 + 0.06 * Math.sin(p.t * 3.1));
      head(p, () => headPart(p, 6));
    },
    impact(c, id, age, u) {
      slam(c, age, u, '#d8f59a', 70);
      puffs(c, age, 0.5, u, 7, '#dfe6c4', 60, 48);
      debris(c, id, 'leaf', age, u, 6, 250, 0.9, 1.0, 49);
      sparks(c, age, u, 'shard', ['#b4baa0', '#6c7660', '#e8ecd6'], 11, 280, 7, 0.65, 640, 50);
    },
  },
  sandbucket: {
    rarity: 'COMMON',
    draw(p) {
      body(p);
      drift(p, 3, 30, -92, 16, 6, -30, 0.5, '#ffeab0', 1.2, 51);
    },
    impact(c, id, age, u) {
      slam(c, age, u, '#ffeebc', 72);
      puffs(c, age, 0.65, u, 11, '#fff2cc', 84, 52);
      sparks(c, age, u, 'shard', ['#ffe9ac', '#f0d290', '#fff6d8'], 22, 290, 4.6, 0.75, 660, 53);
      debris(c, id, 'shell', age, u, 1, 420, 1.5, 1.1, 54);
    },
  },
  rubberduck: {
    rarity: 'COMMON',
    draw(p) {
      const c = p.ctx;
      if (p.flash > 0.5 && !p.ghost) jolted = p.t;
      let age = p.t - jolted;
      let power = 1;
      if (!(age >= 0 && age < 1.6)) {
        age = p.t % 4.2; // on the bench it only gives a small wobble now and then
        power = 0.3;
      }
      // soft rubber: squeezed flat by the blow, then it rings like a jelly
      const k = p.still ? 0 : power * 0.17 * Math.exp(-age * 3.6) * Math.cos(age * 21);
      c.save();
      c.translate(0, -24);
      c.rotate(k * 0.35);
      c.scale(1 + k, 1 - k * 0.8);
      c.translate(0, 24);
      body(p);
      c.restore();
      // a soap bubble lets go of the suds
      if (p.still || p.ghost) return;
      for (let i = 0; i < 3; i++) {
        const u = (p.t * 0.3 + i / 3) % 1;
        fleck(c, 'bubble', 16 + i * 5 + Math.sin(u * 7 + i * 2) * 5, -36 - u * 44, 1.6 + i * 0.7, '#a8e8ff', Math.sin(u * Math.PI), i);
      }
    },
    impact(c, _id, age, u) {
      slam(c, age, u, '#fff07a', 72);
      // the squeak: quick thin rings, one after another
      for (let i = 0; i < 3; i++) {
        const t = age - i * 0.09;
        if (t > 0 && t < 0.4) ring(c, 0, 0, u * (34 + 210 * t), u * 5 * (1 - t / 0.4), i % 2 ? '#5cc8ff' : '#ffe20a', 1 - t / 0.4, 0.62);
      }
      puffs(c, age, 0.55, u, 7, '#ffffff', 62, 64);
      scatter(0, 0, age, 1.12, 17, 330 * u, -30 * u, 65, (x, y, k, i) => {
        fleck(c, 'bubble', x + Math.sin(age * 6 + i) * 4 * u, y, u * (4 + 8 * hash(i + 65)), i % 3 ? '#a8e8ff' : '#ffc0ea', k, i);
      });
    },
  },

  // ------------------------------------------------------------ Rare
  boombox: {
    rarity: 'RARE',
    trail: TRAIL(['#ff1f8c', '#1fe0cc', '#fff6b8'], 'star', 9),
    draw(p) {
      const c = p.ctx;
      if (p.flash > 0.5 && !p.ghost) jolted = p.t;
      const age = p.t - jolted;
      tuck(p, 9);
      const loud = p.still ? 0 : 0.4 + 0.6 * p.down + (age >= 0 && age < 1.5 ? 1.2 * Math.exp(-age * 2.4) : 0);
      // two beats a second, the second one softer
      const b = (p.t * 2) % 2;
      const kick = Math.exp(-(b % 1) * 6) * (b < 1 ? 1 : 0.6);
      if (!p.ghost) soft(c, 0, -82, 76 + 6 * kick, '#ff3c9c', 0.3 + 0.14 * kick * loud);
      at(p, 'haft');
      head(p, () => {
        headPart(p, 3.8);
        for (const [x, y] of CONES) free(p, 'cone', x, y, 0, 1 + 0.12 * kick * loud);
        if (p.ghost) return;
        for (let i = 0; i < 9; i++) {
          const wave = 0.5 + 0.3 * Math.sin(p.t * 7.3 + i * 1.9) + 0.25 * Math.sin(p.t * 11.7 - i * 2.7);
          const lit = Math.round(clamp(wave * (0.55 + 0.6 * loud), 0.12, 1) * 4);
          for (let j = 0; j < lit; j++) {
            c.fillStyle = EQ_COLORS[j]!;
            c.fillRect(-7.9 + i * 3.7, -92 - j * 1.75, 2.8, 1.25);
          }
        }
      }, 1 + 0.012 * kick * loud);
      if (p.ghost || p.still) return;
      // it hums to itself while it waits: a note floats off the top
      const u = (p.t * 0.34) % 1;
      const base = c.globalAlpha;
      c.globalAlpha = base * Math.sin(u * Math.PI);
      free(p, 'note', -34 + Math.sin(u * 8) * 5, -112 - u * 30, Math.sin(u * 8) * 0.25, 0.42);
      c.globalAlpha = base;
      glints(p, [[52, -152], [-44, -98], [-40, -58]], 6, '#c8fff6');
    },
    impact(c, id, age, u) {
      slam(c, age, u, '#ff5cb4', 92);
      // four beats of sound roll over the bench
      const cols = ['#ff2a92', '#20e0cc', '#ffe22e', '#ff2a92'];
      for (let i = 0; i < 4; i++) {
        const t = age - i * 0.11;
        if (!(t > 0 && t < 0.55)) continue;
        const k = 1 - t / 0.55;
        ring(c, 0, u * 6, u * (22 + 290 * t), u * 9 * k, cols[i]!, k, 0.5);
      }
      debris(c, id, 'note', age, u, 9, 380, 1.05, 1.1, 66);
      sparks(c, age, u, 'star', ['#ff8ac6', '#8ffff0', '#fff08a'], 12, 300, 3.4, 0.6, 260, 67);
    },
  },
  sapphiretide: {
    rarity: 'RARE',
    trail: TRAIL(['#0a4cff', '#35c8ff', '#eafaff'], 'drop', 9),
    draw(p) {
      if (!p.ghost) soft(p.ctx, -4, -86, 62, '#1c8cff', 0.34 + 0.08 * Math.sin(p.t * 2.2));
      body(p, 3.2);
      if (p.ghost) return;
      additive(p.ctx, () => soft(p.ctx, 14, -66.5, 13 + 2 * Math.sin(p.t * 3), '#40d0ff', 0.55 + 0.25 * Math.sin(p.t * 3)));
      drift(p, 7, -30, -100, 46, 22, -34, 0.55, '#8fdcff', 1.9, 11);
      glints(p, [[14, -70], [-36, -108], [8, -124]], 6, '#9fdcff');
    },
    impact(c, _id, age, u) {
      slam(c, age, u, '#35b8ff', 92);
      if (age < 0.6) ring(c, 0, u * 14, u * (30 + 190 * age), u * 5 * (1 - age / 0.6), '#8fdcff', 1 - age / 0.6, 0.34);
      sparks(c, age, u, 'drop', ['#35c8ff', '#0a78f0', '#d8f6ff'], 24, 330, 4, 0.75, 760, 12);
      puffs(c, age, 0.45, u, 7, '#e8fbff', 60, 13);
    },
  },
  toadstool: {
    rarity: 'RARE',
    trail: TRAIL(['#d8201c', '#ff9a3a', '#fff6c0'], 'spore', 10),
    draw(p) {
      if (!p.ghost) soft(p.ctx, 0, -98, 72, '#ffe27a', 0.22 + 0.06 * Math.sin(p.t * 1.8));
      body(p, 4);
      if (p.ghost) return;
      additive(p.ctx, () => {
        const spots = [[-4, -117], [-30, -101], [20, -105], [-40, -92], [38, -96]] as const;
        spots.forEach(([x, y], i) => soft(p.ctx, x, y, 11, '#ffe890', 0.16 + 0.22 * Math.max(0, Math.sin(p.t * 2.1 + i * 1.3))));
      });
      drift(p, 9, 0, -88, 96, 30, 40, 0.28, '#d8ff7a', 1.7, 14);
    },
    impact(c, _id, age, u) {
      slam(c, age, u, '#ffd45a', 90);
      puffs(c, age, 0.8, u, 9, '#e8ffb0', 76, 15);
      sparks(c, age, u, 'spore', ['#d8ff7a', '#ffe27a', '#fff6e0'], 22, 260, 3.4, 0.9, 130, 16);
      sparks(c, age, u, 'petal', ['#f02a22', '#ffffff'], 7, 250, 6, 0.7, 640, 17);
    },
  },
  clockwork: {
    rarity: 'RARE',
    trail: TRAIL(['#a0500c', '#ffbc3c', '#fff2c0'], 'brass', 8),
    draw(p) {
      const run = p.still ? 0 : p.t;
      // the wheels wind on: a steady tick with a kick on the flash of each blow
      const tick = run * 0.9 + Math.floor(run * 2) * 0.16 + p.flash * 2.2;
      if (!p.ghost) soft(p.ctx, 0, -88, 66, '#ffb830', 0.26);
      if (!p.ghost) {
        free(p, 'gear', 27, -103, tick);
        free(p, 'cog', -29, -101, -tick * 1.5 + 0.2);
      }
      const turn = Math.cos(run * 2.4);
      free(p, 'key', 0, -117, 0, Math.sign(turn || 1) * Math.max(0.22, Math.abs(turn)), 1);
      head(p, () => {
        at(p, 'body');
        if (!p.ghost) shine(p, 'body', 3.6);
        heat(p, 'body');
        free(p, 'hands', -1, -82, run * 0.7 + p.flash * 3);
      });
      if (p.ghost) return;
      additive(p.ctx, () => {
        const a = 0.35 + 0.3 * Math.abs(Math.sin(run * Math.PI * 2));
        soft(p.ctx, 34.8, -79.5, 11, '#30d8ff', a);
        soft(p.ctx, -20.4, -79.5, 11, '#30d8ff', a);
      });
      glints(p, [[-12, -96], [42, -70], [-42, -88]], 5.5, '#ffd870');
    },
    impact(c, id, age, u) {
      slam(c, age, u, '#ffc24a', 92);
      debris(c, id, 'cog', age, u, 4, 290, 0.62, 0.8, 18);
      debris(c, id, 'gear', age, u, 2, 220, 0.42, 0.75, 19);
      sparks(c, age, u, 'star', ['#ffc24a', '#fff0b0'], 16, 330, 3.6, 0.55, 420, 20);
    },
  },
  frostpine: {
    rarity: 'RARE',
    trail: TRAIL(['#1860c0', '#70d8ff', '#ffffff'], 'snow', 10),
    draw(p) {
      if (!p.ghost) soft(p.ctx, 0, -84, 74, '#70d0ff', 0.26 + 0.05 * Math.sin(p.t * 1.6));
      body(p, 3);
      if (p.ghost) return;
      additive(p.ctx, () => {
        for (const x of [-42, 41]) soft(p.ctx, x, -76, 18, '#50c8ff', 0.3 + 0.18 * Math.sin(p.t * 2 + x));
        soft(p.ctx, 8.3, -141, 11, '#c8f4ff', 0.6 + 0.3 * Math.sin(p.t * 3.1));
      });
      drift(p, 10, 0, -118, 104, 30, -62, 0.24, '#e8f8ff', 1.5, 21);
      glints(p, [[-30, -42], [27, -40], [8, -142], [-46, -88], [-16, -46]], 6, '#9fe4ff');
    },
    impact(c, _id, age, u) {
      slam(c, age, u, '#8fe4ff', 94);
      sparks(c, age, u, 'shard', ['#b0ecff', '#58c8f8', '#ffffff'], 18, 320, 6.5, 0.7, 640, 22);
      sparks(c, age, u, 'snow', ['#e8f8ff', '#8fe4ff'], 12, 210, 5.5, 0.95, 120, 23);
    },
  },
  honeycomb: {
    rarity: 'RARE',
    half: 66,
    trail: TRAIL(['#f0a800', '#ffe23a', '#fffde0'], 'hex', 9),
    draw(p) {
      const c = p.ctx;
      if (!p.ghost) soft(c, 0, -84, 76, '#ffe23a', 0.3 + 0.05 * Math.sin(p.t * 1.7));
      // two bees on a tipped orbit: they pass behind the comb, turn, and come back in front
      const bee = (i: number, front: boolean): void => {
        const a = (p.still ? 0.9 : p.t * 1.35) + i * Math.PI + 0.25 * Math.sin(p.t * 0.9 + i);
        const depth = Math.sin(a);
        if (depth > 0 !== front) return;
        const k = 0.72 + 0.14 * depth;
        const x = Math.cos(a) * 62 * (0.8 + 0.2 * p.spread);
        const y = HY - 12 + depth * 35 + Math.cos(a) * 10 + Math.sin(p.t * 6 + i * 2) * 2;
        const face = clamp(depth * 5, -1, 1); // narrows as it turns round
        const way = (face < 0 ? -1 : 1) * Math.max(0.3, Math.abs(face)) * k;
        free(p, 'wing', x, y - 6 * k, 0.1, way, k * (p.still ? 1 : 0.45 + 0.55 * Math.abs(Math.sin(p.t * 34 + i))));
        free(p, 'bee', x, y, Math.sin(p.t * 5 + i) * 0.08, way, k);
      };
      if (!p.ghost) for (let i = 0; i < 2; i++) bee(i, false);
      at(p, 'haft');
      head(p, () => headPart(p, 3.4));
      if (p.ghost) return;
      if (!p.still) {
        // now and then the longest thread lets go of a drop
        const u = (p.t % 3.4) / 3.4;
        const y = -35 + (u < 0.4 ? 0 : 150 * (u - 0.4) ** 2);
        const r = 2.6 * clamp(u / 0.35, 0, 1) * clamp((0.95 - u) / 0.2, 0, 1);
        if (r > 0.3) {
          soft(c, -17.5, y, r * 2.2, '#ffb800', 0.5);
          c.fillStyle = '#ffcc14';
          c.beginPath();
          c.ellipse(-17.5, y, r * 0.86, r * 1.12, 0, 0, TAU);
          c.fill();
          soft(c, -18.2, y - r * 0.4, r * 0.5, '#ffffff', 1);
        }
      }
      for (let i = 0; i < 2; i++) bee(i, true);
      glints(p, [[-15, -106], [9, -84], [37, -62], [-30, -62]], 5.5, '#fff6a0');
    },
    impact(c, _id, age, u) {
      slam(c, age, u, '#ffdc30', 92);
      if (age < 0.65) {
        const k = 1 - age / 0.65;
        const out = 1 - k ** 3;
        for (let i = 0; i < 6; i++) {
          // a ring of cells opens outward
          const a = (i * TAU) / 6 + 0.26;
          hexRing(c, Math.cos(a) * u * 128 * out, u * 8 + Math.sin(a) * u * 72 * out, u * (14 + 20 * out), u * (2 + 6 * k), '#ffc400', k * 1.3, i * 0.4 + age);
        }
        hexRing(c, 0, u * 8, u * (24 + 70 * out), u * (2 + 6 * k), '#ffd820', k * 1.3, age * 0.8);
      }
      sparks(c, age, u, 'hex', ['#ffc81a', '#ffe23a', '#ffd020'], 11, 300, 9, 0.95, 560, 55);
      sparks(c, age, u, 'drop', ['#ffb400', '#ffd21e'], 22, 330, 5, 0.85, 780, 56);
    },
  },
  bubblegum: {
    rarity: 'RARE',
    trail: TRAIL(['#ff1f86', '#35c8ff', '#fff2fa'], 'bubble', 10),
    draw(p) {
      const c = p.ctx;
      if (p.flash > 0.5 && !p.ghost) jolted = p.t;
      let age = p.t - jolted;
      let power = 1;
      if (!(age >= 0 && age < 2.4)) {
        // at rest one sweet still shifts every few seconds
        age = p.t % 5.5;
        power = 0.28;
      }
      const amp = p.still ? 0 : power * Math.exp(-age * 2.6);
      if (!p.ghost) soft(c, 0, -90, 74, '#ff4aa6', 0.28 + 0.05 * Math.sin(p.t * 2));
      at(p, 'haft');
      head(p, () => {
        headPart(p, 3.6);
        const [dx, dy] = DOME;
        // loose ones leap out from behind the heap and drop back
        if (amp > 0.02) {
          GUMS.forEach((part, i) => {
            const hop = Math.abs(Math.sin(age * (6.4 + i * 1.1) + i)) * 27 * amp;
            free(p, part, dx - 13 + i * 13, dy + 3 - hop, age * 5 + i, 0.7);
          });
        }
        swung(p, 'balls', dx, dy, Math.sin(age * 15) * 0.24 * amp, 1, 1, 0, -Math.abs(Math.sin(age * 12)) * 4 * amp);
        at(p, 'glass');
      });
      if (p.ghost) return;
      glints(p, [[-14, -112], [24, -122], [27, -48], [-46, -92]], 6, '#ffd0ea');
    },
    impact(c, id, age, u) {
      slam(c, age, u, '#ff5cb4', 96);
      if (age < 0.6) {
        const k = 1 - age / 0.6;
        ring(c, 0, u * 12, u * (26 + 230 * age), u * 7 * k, '#ff3c9c', k, 0.42);
        ring(c, 0, u * 12, u * (12 + 160 * age), u * 4 * k, '#8fe0ff', k, 0.42);
      }
      bounce(0, 0, age, 1.12, 15, 330 * u, 1150 * u, u * 34, 58, (x, y, k, i) => {
        const part = GUMS[i % 3]!;
        const img = pic(id, part);
        const b = SKIN_META[id]?.parts[part];
        if (!img || !b) return;
        const s = u * (0.72 + 0.3 * hash(i + 58)) * Math.min(1, k * 5);
        c.drawImage(img, x - (b[2] / 2) * s, y - (b[3] / 2) * s, b[2] * s, b[3] * s);
      });
      sparks(c, age, u, 'star', ['#ff8ac6', '#ffffff'], 10, 300, 3.4, 0.5, 300, 59);
    },
  },

  // ------------------------------------------------------------ Epic
  dragonfly: {
    rarity: 'EPIC',
    trail: TRAIL(['#04885a', '#2cf0a4', '#9fe8ff', '#f4fff8'], 'petal', 18, 1.24, 0.2, 0.46),
    draw(p) {
      const c = p.ctx;
      const run = p.still ? 0 : p.t;
      tuck(p, 4);
      const excited = Math.max(p.down, p.flash);
      if (!p.ghost) {
        soft(c, 0, -84, 96, '#04543c', 0.42);
        soft(c, -8, -84, 66, '#3cffb8', 0.2 + 0.06 * Math.sin(run * 1.6));
      }
      const slow = Math.sin(run * 1.5) ** 3; // a long pause at each end of the beat
      const wings = (tall: number, lean: number): void => {
        for (const side of [1, -1]) {
          c.save();
          c.translate(0, HY);
          c.scale(1, side * tall);
          c.translate(0, -HY);
          swung(p, 'hind', -4, -88, lean * 0.8);
          swung(p, 'fore', -20, -88, -lean);
          c.restore();
        }
      };
      at(p, 'haft');
      head(p, () => {
        if (excited > 0.12 && !p.still) {
          // too fast to see: a few half-seen places at once
          const base = c.globalAlpha;
          for (let i = 0; i < 3; i++) {
            c.globalAlpha = base * (i ? 0.42 : 0.7);
            wings(0.98 - i * 0.2 + 0.05 * Math.sin(run * 70 + i * 2), -0.1 + i * 0.12);
          }
          c.globalAlpha = base;
        } else wings(0.93 + 0.07 * slow, 0.055 * slow);
        headPart(p, 3.4);
      });
      if (p.ghost) return;
      additive(c, () => {
        // light slides along the glass
        const g = (run * 0.42) % 1;
        const a = Math.sin(g * Math.PI) * 0.5;
        for (const side of [1, -1]) {
          soft(c, -24 - g * 20, HY - side * (14 + g * 58), 10, '#a8ffe4', a);
          soft(c, -4 + g * 32, HY - side * (14 + g * 46), 10, '#a8e4ff', a);
        }
        soft(c, -14, -80, 15, '#ff6aa8', 0.22 + 0.16 * Math.sin(run * 2.6));
      });
      if (!p.still) {
        const u = (run % 5) / 3.6;
        if (u < 1) {
          const base = c.globalAlpha;
          c.globalAlpha = base * clamp(u * 8, 0, 1) * clamp((1 - u) * 4, 0, 1);
          free(p, 'leaf', -26 - u * 20 + Math.sin(u * 10) * 10, -52 + u * 74, 1.3 + Math.sin(u * 10 + 0.9) * 0.9, 0.5);
          c.globalAlpha = base;
        }
      }
      drift(p, 7, 0, -84, 110, 60, 26, 0.26, '#a8ffd8', 1.4, 68);
      glints(p, [[-41, -150], [28, -140], [-14, -84], [-44, -92], [36, -80]], 6.5, '#b8ffe8');
    },
    impact(c, id, age, u) {
      slam(c, age, u, '#5cffbe', 106);
      if (age < 0.6) {
        const k = 1 - age / 0.6;
        const open = 1 - k ** 5;
        ring(c, 0, u * 12, u * (26 + 280 * age), u * 7 * k, '#20e094', k, 0.42);
        // a fan of glass wings unfolds out of the blow
        const base = c.globalAlpha;
        const s = u * (0.9 + 1.3 * open);
        additive(c, () => {
          for (let i = 0; i < 6; i++) {
            const part = i % 2 ? 'hind' : 'fore';
            const img = pic(id, part);
            const b = SKIN_META[id]?.parts[part];
            if (!img || !b) continue;
            c.save();
            c.globalAlpha = base * Math.min(1, k * 1.8) * 0.85;
            c.rotate((i - 2.5) * 0.52 * open + (part === 'fore' ? 0.34 : -0.46));
            c.scale(s, s);
            c.drawImage(img, part === 'fore' ? b[0] + 19 : b[0] + 4, b[1] - HY, b[2], b[3]);
            c.restore();
          }
        });
        c.globalAlpha = base;
      }
      debris(c, id, 'leaf', age, u, 14, 340, 1.05, 1.12, 69);
      sparks(c, age, u, 'star', ['#5cffbe', '#9fe8ff', '#ffffff'], 16, 320, 3.8, 0.8, 160, 70);
    },
  },
  amethyst: {
    rarity: 'EPIC',
    trail: TRAIL(['#4a08b0', '#b040ff', '#f4d8ff'], 'shard', 16, 1.2, 0.2, 0.5),
    draw(p) {
      // a heartbeat: two quick swells, then rest
      const b = p.still ? 0 : (p.t % 1.5) / 1.5;
      const beat = Math.max(0, Math.sin(b * Math.PI * 9)) * (b < 0.111 ? 1 : 0) + Math.max(0, Math.sin((b - 0.17) * Math.PI * 9)) * (b > 0.17 && b < 0.281 ? 0.7 : 0);
      const c = p.ctx;
      if (!p.ghost) soft(c, 0, -84, 82 + beat * 8, '#9a30ff', 0.34 + beat * 0.3);
      const shard = (i: number, front: boolean): void => {
        const a = (p.still ? 0.4 : p.t * 0.9) + (i * TAU) / 4;
        if (Math.sin(a) > 0 !== front) return;
        free(p, 'shard', Math.cos(a) * 62 * (0.85 + 0.15 * p.spread), HY - 2 + Math.sin(a) * 19 + Math.sin(p.t * 2 + i) * 3, Math.sin(p.t * 1.4 + i) * 0.35, 0.82 + 0.22 * Math.sin(a));
      };
      if (!p.ghost) for (let i = 0; i < 4; i++) shard(i, false);
      at(p, 'haft');
      head(p, () => headPart(p, 3.6), 1 + beat * 0.035);
      if (p.ghost) return;
      additive(c, () => {
        soft(c, 1.8, -79, 34, '#d868ff', 0.2 + beat * 0.5);
        soft(c, 1.8, -79, 13, '#ffd8ff', 0.3 + beat * 0.6);
      });
      for (let i = 0; i < 4; i++) shard(i, true);
      drift(p, 7, 0, -84, 84, 44, 30, 0.35, '#d890ff', 1.6, 24);
      glints(p, [[-20, -92], [14, -96], [27, -122], [-2, -66], [38, -100]], 6.5, '#d890ff');
    },
    impact(c, id, age, u) {
      slam(c, age, u, '#c060ff', 104);
      if (age < 0.35) additive(c, () => rays(c, 0, 0, u * 14, u * (60 + 220 * age), 12, '#b850ff', 1 - age / 0.35, age * 2));
      debris(c, id, 'shard', age, u, 9, 340, 1.0, 0.85, 25);
      sparks(c, age, u, 'star', ['#e0a0ff', '#ffffff'], 14, 280, 3.6, 0.7, 200, 26);
    },
  },
  koilantern: {
    rarity: 'EPIC',
    half: 74,
    trail: TRAIL(['#d02808', '#ff9418', '#fff3c0'], 'petal', 18, 1.2, 0.2, 0.5),
    draw(p) {
      const c = p.ctx;
      const flicker = 0.9 + 0.06 * Math.sin(p.t * 9) + 0.04 * Math.sin(p.t * 23);
      if (!p.ghost) {
        soft(c, 0, -80, 94, '#4a0c5c', 0.42); // dusk water, so the fish and the paper stand out
        soft(c, 0, -80, 66, '#ffa028', 0.4 * flicker);
      }
      const run = p.still ? 0.9 : p.t * 1.25;
      const swim = (i: number, front: boolean): void => {
        const a = run + i * Math.PI;
        if (Math.sin(a) > 0 !== front) return;
        const rx = 62 * (0.82 + 0.18 * p.spread);
        const ry = 28;
        const tip = -0.24;
        const lx = Math.cos(a) * rx;
        const ly = Math.sin(a) * ry;
        const dx = -Math.sin(a) * rx;
        const dy = Math.cos(a) * ry;
        koi(
          p, i ? 'koi2' : 'koi', lx * Math.cos(tip) - ly * Math.sin(tip), HY + 2 + lx * Math.sin(tip) + ly * Math.cos(tip),
          Math.atan2(dy, dx) + tip, 1.12 + 0.18 * Math.sin(a), i * 2,
        );
      };
      if (!p.ghost) {
        swim(0, false);
        swim(1, false);
      }
      at(p, 'haft');
      head(p, () => headPart(p, 4.2));
      if (p.ghost) return;
      additive(c, () => soft(c, 2, -78, 26, '#ff8020', 0.14 * flicker));
      swim(0, true);
      swim(1, true);
      drift(p, 8, 0, -66, 100, 40, 46, 0.22, '#ffcc50', 1.5, 27);
      glints(p, [[2, -146], [-31, -106], [34, -103]], 5.5, '#ffe08a');
    },
    impact(c, id, age, u) {
      slam(c, age, u, '#ffac30', 104);
      if (age < 0.7) {
        ring(c, 0, u * 14, u * (24 + 160 * age), u * 4 * (1 - age / 0.7), '#ffd060', 1 - age / 0.7, 0.34);
        ring(c, 0, u * 14, u * (10 + 120 * age), u * 3 * (1 - age / 0.7), '#ffd060', 1 - age / 0.7, 0.34);
      }
      debris(c, id, 'koi', age, u, 3, 300, 0.78, 0.9, 28);
      debris(c, id, 'koi2', age, u, 2, 250, 0.7, 0.9, 47);
      sparks(c, age, u, 'petal', ['#ff5a14', '#ffc030', '#ffffff'], 18, 280, 4.4, 0.95, 260, 29);
    },
  },
  thunderdrum: {
    rarity: 'EPIC',
    trail: TRAIL(['#1830d0', '#30c8ff', '#fff27a'], 'bolt', 9, 1.22, 0.19, 0.5),
    draw(p) {
      const c = p.ctx;
      const run = p.still ? 0 : p.t;
      const b = (run % 1.25) / 1.25;
      const beat = b < 0.18 ? Math.sin((b / 0.18) * Math.PI) : 0;
      if (!p.ghost) {
        soft(c, 0, -86, 84, '#3858ff', 0.3 + beat * 0.2);
        // the drum's voice rolls outward
        if (!p.still && b < 0.5) ring(c, 3, -78, 34 + b * 66, 3 * (1 - b * 2), '#8fe0ff', (1 - b * 2) * 0.7, 1);
      }
      at(p, 'haft');
      head(p, () => {
        headPart(p, 3.8);
        free(p, 'emblem', 2.8, -77.4, Math.sin(run * 1.6) * 0.08 + p.flash * 0.5, 0.99 * (1 + beat * 0.16 + p.flash * 0.2));
      }, 1 + beat * 0.035);
      if (p.ghost) return;
      additive(c, () => {
        const step = Math.floor(run * 12);
        for (let i = 0; i < DRUMS.length; i++) {
          const [x, y] = DRUMS[i]!;
          const live = hash(step * 3.7 + i * 11) > 0.62;
          soft(c, x, y, 13, '#40d8ff', 0.22 + (live ? 0.45 : 0));
          const next = DRUMS[i + 1];
          if (next && hash(step + i * 5.3) > 0.55) bolt(c, x, y, next[0], next[1], step + i * 9, 1.1, '#48c0ff', 0.95);
        }
        if (hash(Math.floor(run * 7) + 0.5) > 0.66) {
          const side = hash(Math.floor(run * 7)) > 0.5 ? 1 : -1;
          bolt(c, side * 36, -52, side * 58, -30, Math.floor(run * 14), 1.2, '#ffd830', 0.95);
        }
      });
      drift(p, 6, 0, -58, 96, 14, 26, 0.5, '#8fe0ff', 1.3, 30);
    },
    impact(c, _id, age, u) {
      slam(c, age, u, '#60b8ff', 112);
      if (age < 0.5) {
        const k = 1 - age / 0.5;
        additive(c, () => {
          // the sky answers
          if (age < 0.22 || (age > 0.28 && age < 0.36)) {
            bolt(c, u * -24, u * -230, 0, 0, Math.floor(age * 30), u * 4.4, '#ffe040', 1);
            bolt(c, u * 80, u * -170, u * 14, u * -6, Math.floor(age * 30) + 7, u * 2.4, '#48c0ff', 1);
          }
          for (let i = 0; i < 6; i++) {
            const a = -Math.PI * (i / 5);
            const d = u * (36 + 200 * age);
            bolt(c, Math.cos(a) * d * 0.4, Math.sin(a) * d * 0.3, Math.cos(a) * d, Math.sin(a) * d * 0.7, Math.floor(age * 22) + i * 4, u * 1.8, '#48c0ff', k);
          }
        });
        ring(c, 0, 0, u * (20 + 260 * age), u * 5 * k, '#8fe0ff', k, 1);
      }
      sparks(c, age, u, 'star', ['#fff27a', '#8fe0ff'], 16, 330, 3.8, 0.7, 340, 31);
    },
  },
  cactusbloom: {
    rarity: 'EPIC',
    trail: TRAIL(['#0a8a44', '#ff4aa4', '#ffe6f2'], 'petal', 17, 1.2, 0.2, 0.5),
    draw(p) {
      const c = p.ctx;
      if (!p.ghost) {
        soft(c, 0, -82, 90, '#0a6a3c', 0.36);
        soft(c, 0, -112, 60, '#ff5cb0', 0.34 + 0.06 * Math.sin(p.t * 1.4));
      }
      at(p, 'haft');
      head(p, () => {
        headPart(p, 4);
        FLOWERS.forEach(([x, y, k, phase]) => {
          // the outer petals fold in farther than the heart does, so the flower closes rather than shrinks
          const open = p.still ? 1 : clamp(0.62 + 0.62 * Math.sin(p.t * 0.75 + phase), 0, 1) + p.flash * 0.3;
          const turn = (1 - open) * 0.32;
          free(p, 'outer', x, y, turn, k * (0.66 + 0.34 * open), k * (0.62 + 0.38 * open));
          free(p, 'inner', x, y, -turn, k * (0.8 + 0.2 * open));
        });
      });
      if (p.ghost) return;
      if (!p.still) {
        // one petal at a time lets go and rocks its way down
        const u = (p.t % 4.6) / 3.2;
        if (u < 1) {
          const base = c.globalAlpha;
          c.globalAlpha = base * clamp(u * 8, 0, 1) * clamp((1 - u) * 4, 0, 1);
          free(p, 'petal', -24 - u * 26 + Math.sin(u * 11) * 9, -116 + u * 92, 1.2 + Math.sin(u * 11 + 0.9) * 0.9, 0.62);
          c.globalAlpha = base;
        }
      }
      drift(p, 7, 0, -110, 96, 40, 34, 0.26, '#ffd84a', 1.3, 60);
      glints(p, [[-4, -126], [43, -114], [-27, -52], [24, -52]], 6, '#ffc0e0');
    },
    impact(c, id, age, u) {
      slam(c, age, u, '#ff7cc0', 104);
      if (age < 0.6) {
        const k = 1 - age / 0.6;
        ring(c, 0, u * 12, u * (28 + 270 * age), u * 8 * k, '#20c860', k, 0.42);
        ring(c, 0, u * 12, u * (14 + 190 * age), u * 4 * k, '#a8f07a', k, 0.42);
      }
      if (age < 0.42) {
        // a flower opens out of the blow
        const k = 1 - age / 0.42;
        const s = u * 2.7 * (1 - k ** 4);
        const base = c.globalAlpha;
        for (const part of ['outer', 'inner'] as const) {
          const img = pic(id, part);
          const b = SKIN_META[id]?.parts[part];
          if (!img || !b) continue;
          c.save();
          c.globalAlpha = base * Math.min(1, k * 2.6);
          c.rotate(part === 'outer' ? age * 1.4 : -age * 1.4);
          c.drawImage(img, b[0] * s, b[1] * s, b[2] * s, b[3] * s);
          c.restore();
        }
      }
      debris(c, id, 'petal', age, u, 16, 330, 1.5, 1.1, 61);
      sparks(c, age, u, 'shard', ['#20c860', '#8ce85a', '#fff6d8'], 14, 330, 4.6, 0.7, 520, 62);
      sparks(c, age, u, 'spore', ['#ffd84a', '#fff0a0'], 12, 230, 3.2, 0.95, 80, 63);
    },
  },

  // ------------------------------------------------------------ Legendary
  sunscarab: {
    rarity: 'LEGENDARY',
    trail: TRAIL(['#067c8c', '#14d8c8', '#ffc22e', '#fff8d0'], 'star', 32, 1.32, 0.26, 0.42),
    draw(p) {
      const c = p.ctx;
      const run = p.still ? 0 : p.t;
      const open = scarabOpen(p);
      const breath = Math.sin(run * 1.8);
      const reach = 0.72 + 0.28 * p.spread;
      const bob = open * -5 + breath * 0.8;
      if (!p.ghost) {
        soft(c, 0, -84, 108, '#043c50', 0.5);
        additive(c, () => {
          soft(c, 0, -132, 62 + 26 * open, '#ffa818', 0.42 + 0.08 * breath + 0.4 * open);
          rays(c, 0, -132 + bob, 14, 58 + 46 * open + 4 * breath, 12, '#ffc83c', 0.42 + 0.5 * open, run * 0.25);
        });
      }
      at(p, 'haft');
      head(p, () => {
        if (open > 0.02) {
          for (const side of [-1, 1]) {
            c.save();
            c.scale(side, 1);
            swung(p, 'wing', 6, -86, (1 - open) * 0.95 + Math.sin(run * 16) * 0.03 * open, reach * (0.3 + 0.7 * open), 0.35 + 0.65 * open);
            c.restore();
          }
        }
        // the sun stands between the arms and slowly turns
        free(p, 'disc', 0, -132 + bob, Math.sin(run * 0.5) * 0.4, 1 + 0.08 * open + 0.015 * breath);
        headPart(p, 3.2);
        for (const side of [-1, 1]) {
          c.save();
          c.scale(side, 1);
          swung(p, 'case', 9, -92, -open * 0.62, 1, 1, open * 5 * reach, open * -2);
          c.restore();
        }
      });
      if (p.ghost) return;
      additive(c, () => {
        soft(c, 0, -132 + bob, 17, '#fff0a0', 0.4 + 0.12 * breath + 0.3 * open);
        soft(c, 0, -76, 34, '#ffc83c', 0.02 + open * 0.43); // never quite out: its glow is painted before the first fine blow
      });
      drift(p, 12, 0, -84, 104, 70, 34, 0.3, '#ffd86a', 1.5, 71);
      glints(p, [[0, -148], [-33, -118], [33, -118], [-24, -92], [26, -70], [0, -52]], 7, '#ffe48a');
    },
    impact(c, id, age, u) {
      slam(c, age, u, '#ffc030', 130);
      if (age < 0.8) {
        const k = 1 - age / 0.8;
        const out = 1 - k ** 4;
        additive(c, () => {
          rays(c, 0, 0, u * 16, u * (80 + 250 * out), 14, '#ffc030', k, age * 0.9);
          rays(c, 0, 0, u * 16, u * (50 + 170 * out), 10, '#fff0a0', k, -age * 1.3 + 0.2);
          soft(c, 0, -u * 90 * out, u * (40 + 70 * k), '#ffb018', k);
        });
        // the sun leaves the blow on its own wings
        const base = c.globalAlpha;
        const s = u * (0.5 + 0.75 * out);
        c.save();
        c.translate(0, -u * 96 * out);
        c.globalAlpha = base * Math.min(1, k * 2.4);
        for (const part of ['wing', 'disc'] as const) {
          const img = pic(id, part);
          const b = SKIN_META[id]?.parts[part];
          if (!img || !b) continue;
          for (const side of part === 'wing' ? [-1, 1] : [1]) {
            c.save();
            c.scale(side * s, s);
            if (part === 'wing') c.rotate(-0.12 * out);
            c.drawImage(img, b[0], part === 'wing' ? b[1] + 92 : b[1], b[2], b[3]);
            c.restore();
          }
        }
        c.restore();
        c.globalAlpha = base;
        ring(c, 0, u * 12, u * (30 + 300 * out), u * 8 * k, '#ffd050', k, 0.42);
        ring(c, 0, u * 12, u * (16 + 220 * out), u * 5 * k, '#20e0d0', k, 0.42);
      }
      puffs(c, age, 0.8, u, 11, '#ffe6a0', 92, 72);
      sparks(c, age, u, 'shard', ['#ffe48a', '#ffc22e', '#fff6d0', '#e8d6a8'], 34, 400, 4.4, 1.0, 620, 73);
      sparks(c, age, u, 'star', ['#ffd050', '#5cf5dc', '#ffffff'], 18, 340, 4.2, 0.95, 120, 74);
    },
  },
  phoenix: {
    rarity: 'LEGENDARY',
    half: 80,
    trail: TRAIL(['#a00838', '#ff4a08', '#ffa818', '#fff6b0'], 'flame', 34, 1.34, 0.26, 0.42),
    draw(p) {
      const c = p.ctx;
      const run = p.still ? 0 : p.t;
      // a slow beat of the wings: up quickly, down softly
      const beat = Math.sin(run * 2.5) + 0.25 * Math.sin(run * 5);
      const open = (0.7 + 0.3 * p.spread) * (1 + 0.025 * beat);
      if (!p.ghost) {
        soft(c, 0, -96, 104 * open, '#5c0418', 0.6);
        additive(c, () => {
          soft(c, 0, -96, 108, '#ff4a10', 0.3 + 0.07 * beat);
          soft(c, 0, -112, 56, '#ffb020', 0.3);
        });
        // tongues of fire rising off the wings
        if (!p.still) {
          additive(c, () => {
            for (let i = 0; i < 26; i++) {
              const u = (run * (0.55 + 0.35 * hash(i + 40)) + hash(i * 3.1)) % 1;
              const side = i % 2 ? 1 : -1;
              const along = 0.2 + 0.8 * hash(i * 7.7);
              const x = side * (20 + along * 76) * open + Math.sin(u * 7 + i) * 4;
              const y = -96 - along * 32 + Math.sin(along * Math.PI) * -8 - u * 34;
              fleck(c, 'flame', x, y, (1.2 + 2.2 * hash(i)) * (1 - u * 0.5), '#ff6a10', 1 - u, i);
            }
          });
        }
      }
      for (const side of [-1, 1]) {
        c.save();
        c.translate(side * 15, -86);
        c.scale(side * open, 1 + 0.035 * beat);
        c.rotate(-0.09 * beat + 0.02);
        c.translate(-15, 86);
        at(p, 'wing');
        c.restore();
      }
      swung(p, 'tail', 0, -64, Math.sin(run * 1.9) * 0.055, 1, 1 + 0.025 * Math.sin(run * 2.5));
      at(p, 'haft');
      head(p, () => headPart(p, 3));
      if (p.ghost) return;
      additive(c, () => {
        soft(c, 5.1, -76.4, 24 + 3 * beat, '#ff3020', 0.3 + 0.2 * Math.abs(beat));
        soft(c, -3.8, -126.4, 8, '#ffe070', 0.55);
        soft(c, -52, -80, 15, '#ff8a18', 0.45 + 0.2 * Math.sin(run * 8));
      });
      drift(p, 12, 0, -70, 90, 60, 70, 0.4, '#ffa020', 1.5, 33);
      glints(p, [[5, -80], [-4, -127], [-36, -100], [30, -68]], 7, '#ffd040');
    },
    impact(c, _id, age, u) {
      slam(c, age, u, '#ff7a10', 132);
      if (age < 0.55) {
        const k = 1 - age / 0.55;
        additive(c, () => {
          rays(c, 0, 0, u * 18, u * (80 + 260 * age), 16, '#ff5a08', k * 0.9, age);
          soft(c, 0, u * -30 - u * 160 * age, u * 70 * k + u * 20, '#ffb020', k);
          // two great wings of fire open from the blow
          for (const side of [-1, 1]) {
            for (let i = 0; i < 9; i++) {
              const a = -0.15 - i * 0.14;
              const d = u * (30 + 250 * (1 - k ** 2)) * (0.55 + 0.45 * Math.sin(((i + 2) / 11) * Math.PI));
              fleck(c, 'flame', side * Math.cos(a) * d, Math.sin(a) * d, u * (11 - i * 0.6) * k, '#ff4a08', k, i);
            }
          }
        });
        ring(c, 0, u * 12, u * (30 + 290 * age), u * 7 * k, '#ffc040', k, 0.42);
      }
      additive(c, () => sparks(c, age, u, 'flame', ['#ff4a08', '#ffa818', '#ff2810'], 34, 370, 6, 0.95, 90, 34));
      sparks(c, age, u, 'petal', ['#ff6a10', '#ffc020', '#e81018'], 12, 300, 6.5, 1.0, 330, 35);
    },
  },
  leviathan: {
    rarity: 'LEGENDARY',
    trail: TRAIL(['#04386a', '#0a9ca8', '#30e8d0', '#f0fffa'], 'bubble', 30, 1.3, 0.26, 0.42),
    draw(p) {
      const c = p.ctx;
      const run = p.still ? 0 : p.t;
      const breath = Math.sin(run * 1.7);
      if (!p.ghost) {
        soft(c, 0, -84, 112, '#10c8c0', 0.34 + 0.05 * breath);
        // the sea moves around it: slow rings of water
        if (!p.still) {
          for (let i = 0; i < 2; i++) {
            const u = (run * 0.4 + i / 2) % 1;
            ring(c, 0, -50, 28 + u * 58, 2.6 * (1 - u), '#60f0e0', Math.sin(u * Math.PI) * 0.6, 0.28);
          }
        }
      }
      at(p, 'haft');
      head(p, () => {
        headPart(p, 3.4);
        at(p, 'pearl');
        heat(p, 'pearl');
        if (!p.ghost) {
          additive(c, () => soft(c, 0, -80, 40 + 3 * breath, '#40e8d8', 0.1 + 0.08 * breath));
          // colour swimming inside the pearl
          const a = run * 1.1;
          soft(c, Math.cos(a) * 11, -80 + Math.sin(a * 1.4) * 10, 15, '#ff60c0', 0.5);
          soft(c, Math.cos(a + 3) * 12, -80 + Math.sin(a * 1.4 + 2) * 10, 15, '#30d8e8', 0.5);
          soft(c, Math.cos(a + 1.6) * 8, -80 + Math.sin(a * 1.1 + 4) * 12, 12, '#8a70ff', 0.4);
          shine(p, 'pearl', 2.8);
        }
        swung(p, 'neck', 2.3, -120, Math.sin(run * 1.7) * 0.045, 1, 1, 0, breath * 1.2);
      });
      if (p.ghost) return;
      additive(c, () => soft(c, -26.8, -107 + breath * 2, 10, '#ffe040', 0.4 + 0.25 * Math.sin(run * 3.3)));
      if (!p.still) {
        for (let i = 0; i < 13; i++) {
          const u = (run * (0.3 + 0.18 * hash(i + 60)) + hash(i * 2.9)) % 1;
          fleck(
            c, 'bubble', (hash(i * 8.1) - 0.5) * 112 + Math.sin(u * 9 + i) * 4, -30 - u * 116,
            1.3 + 2.6 * hash(i * 4.4), '#9ffff0', Math.sin(u * Math.PI) * 0.9, i,
          );
        }
      }
      glints(p, [[-9, -92], [-44, -86], [34, -118], [44, -82], [-2, -14]], 7, '#80fff0');
    },
    impact(c, _id, age, u) {
      slam(c, age, u, '#20e0d0', 132);
      for (let i = 0; i < 3; i++) {
        const t = age - i * 0.11;
        if (t > 0 && t < 0.55) ring(c, 0, u * 14, u * (20 + 300 * t), u * 6 * (1 - t / 0.55), '#40f0e0', 1 - t / 0.55, 0.36);
      }
      if (age < 0.55) {
        const k = 1 - age / 0.55;
        // a crown of water leaps up
        additive(c, () => {
          for (let i = 0; i < 11; i++) {
            const a = -Math.PI * ((i + 0.5) / 11);
            const d = u * (34 + 90 * (1 - k ** 3));
            const rise = u * 120 * Math.sin((1 - k) * Math.PI) * (0.5 + 0.5 * hash(i));
            soft(c, Math.cos(a) * d, Math.sin(a) * d * 0.4 - rise, u * 15 * k, '#30e8d8', 1);
            soft(c, Math.cos(a) * d, Math.sin(a) * d * 0.4 - rise * 0.6, u * 20 * k, '#0a9ca8', 0.8);
          }
        });
      }
      sparks(c, age, u, 'drop', ['#30e8d0', '#f0fffa', '#0a9ca8'], 26, 370, 4.6, 0.9, 720, 36);
      sparks(c, age, u, 'bubble', ['#b0fff0'], 14, 200, 7, 1.05, -120, 37);
      sparks(c, age, u, 'spore', ['#ff9ad8', '#fff0f8'], 9, 260, 5, 0.85, 200, 38);
    },
  },
  dragonkiln: {
    rarity: 'LEGENDARY',
    half: 66,
    trail: TRAIL(['#04505e', '#10bca6', '#ffb42a', '#fff6c8'], 'flame', 30, 1.32, 0.26, 0.42),
    draw(p) {
      const c = p.ctx;
      const run = p.still ? 0.6 : p.t;
      const breath = Math.sin(run * 1.5);
      const flicker = 0.8 + 0.12 * Math.sin(run * 11) + 0.08 * Math.sin(run * 23 + 1);
      // every few seconds he huffs a little flame down his nose
      const huff = p.still ? 0 : clamp(((run % 5.2) - 3.6) / 1.1, 0, 1);
      const puffing = huff > 0 && huff < 1 ? Math.sin(huff * Math.PI) : 0;
      if (!p.ghost) {
        soft(c, 4, -86, 112, '#06505c', 0.5);
        additive(c, () => soft(c, -2, -70, 88, '#ff8a20', 0.22 + 0.08 * flicker));
        // he smokes a little at the nose, like any banked fire
        if (!p.still) {
          for (let i = 0; i < 4; i++) {
            const u = (run * 0.34 + i / 4) % 1;
            soft(c, SNOUT[0] + 2 - u * 9 + Math.sin(u * 6 + i) * 3, SNOUT[1] - 3 - u * 30, 2.5 + u * 8, '#eef6f6', Math.sin(u * Math.PI) * 0.5);
          }
        }
      }
      at(p, 'haft');
      head(p, () => {
        headPart(p, 3.2);
        if (!p.ghost) {
          additive(c, () => {
            soft(c, HEARTH[0], HEARTH[1], 21 * flicker, '#ff7a14', 0.55 + p.flash * 0.4);
            soft(c, HEARTH[0], HEARTH[1] + 3, 10, '#ffe88a', 0.5 * flicker);
            if (p.still) return;
            for (let i = 0; i < 7; i++) {
              const u = (run * (0.7 + 0.4 * hash(i + 70)) + hash(i * 3.3)) % 1;
              fleck(c, 'flame', HEARTH[0] + (hash(i * 6.1) - 0.5) * 13 + Math.sin(u * 8 + i) * 2, HEARTH[1] + 7 - u * 27, 1.5 + hash(i), '#ff8a14', 1 - u, i);
            }
          });
        }
        // the head rises and sinks with his breath, and tips back for the huff
        c.save();
        c.translate(-10, -119 + breath * 1.1);
        c.rotate(breath * 0.022 + puffing * 0.1 - p.flash * 0.1);
        c.translate(10, 119);
        at(p, 'face');
        heat(p, 'face');
        // a long, slow blink; the lids come down from the brow. A blow makes him squeeze them shut
        const b = run % 3.7;
        const shut = p.still ? 0 : Math.max(clamp(p.flash * 1.6, 0, 1), b < 0.34 ? Math.sin((b / 0.34) * Math.PI) : 0);
        if (shut > 0.06 && !p.ghost) {
          const top = p.meta.parts.lids?.[1] ?? -126;
          swung(p, 'lids', 0, top, 0, 1, Math.min(1, shut * 1.25));
        }
        c.restore();
      });
      if (p.ghost) return;
      if (puffing > 0) {
        additive(c, () => {
          for (let i = 0; i < 9; i++) {
            const u = clamp(huff * 1.7 - i * 0.075, 0, 1);
            if (u <= 0 || u >= 1) continue;
            fleck(
              c, 'flame', SNOUT[0] - u * 40, SNOUT[1] - u * 7 + Math.sin(i * 2.4) * u * 6,
              (2 + 5 * u) * (1 - u * 0.35), i % 3 ? '#ff8a14' : '#ff5208', 1 - u * 0.8, i,
            );
          }
          soft(c, SNOUT[0], SNOUT[1], 12, '#ffd060', puffing * 0.6);
        });
      }
      additive(c, () => soft(c, 14.5, -11, 14, '#ffc030', 0.3 + 0.16 * Math.sin(run * 7)));
      drift(p, 8, 0, -90, 100, 60, 44, 0.3, '#ffb030', 1.4, 64);
      glints(p, [[-46, -88], [12, -104], [40, -64], [-33, -150], [50, -148]], 7, '#a8fff0');
    },
    impact(c, _id, age, u) {
      slam(c, age, u, '#ff9a20', 132);
      if (age < 0.75) {
        const k = 1 - age / 0.75;
        additive(c, () => {
          // his breath runs on past the blow, the way the head was travelling: a red coat, a
          // yellow heart, kept thin enough that the stone breaking under it still shows
          for (let i = 0; i < 18; i++) {
            const t = age * 2.1 - i * 0.034;
            if (t <= 0 || t >= 1) continue;
            const far = 1 - (1 - t) ** 2;
            const w = (hash(i * 4.7) - 0.5) * 2;
            const x = u * (50 - 235 * far);
            const y = u * (-50 + 66 * Math.min(1, far * 1.8) + w * 40 * far - 34 * t * t);
            const r = u * (9 + 22 * Math.sin(t * Math.PI) * (0.7 + 0.5 * hash(i)));
            soft(c, x, y, r * 1.5, i % 3 ? '#ff4a08' : '#d81c04', 0.5 * (1 - t));
            soft(c, x + r * 0.2, y, r * 0.8, '#ffb42a', 0.85 * (1 - t) ** 1.4);
          }
          rays(c, 0, 0, u * 16, u * (70 + 230 * age), 12, '#ff9a20', k * 0.8, age * 1.2);
        });
        ring(c, 0, u * 12, u * (30 + 290 * age), u * 7 * k, '#ffc040', k, 0.42);
        ring(c, 0, u * 12, u * (16 + 200 * age), u * 5 * k, '#20d8c0', k, 0.42);
      }
      sparks(c, age, u, 'brick', ['#fdfcf6', '#e4ecec', '#fbf4e0', '#19a8a0'], 17, 350, 7.4, 1.1, 700, 65);
      additive(c, () => sparks(c, age, u, 'flame', ['#ff7a10', '#ffc030'], 20, 330, 3.4, 0.85, 220, 66));
    },
  },

  rocketfist: {
    rarity: 'LEGENDARY',
    half: 56,
    trail: TRAIL(['#3f9a08', '#9cf52a', '#ffb02a', '#fffbe0'], 'flame', 32, 1.32, 0.26, 0.42),
    draw(p) {
      const c = p.ctx;
      const run = p.still ? 0 : p.t;
      // three lamps count down; on show the launch follows, in play the swing is the launch
      const beat = (run * 1.15) % 6.4;
      const show = p.menu && !p.still ? clamp((beat - 3.3) / 0.2, 0, 1) * clamp((5.5 - beat) / 0.5, 0, 1) : 0;
      const burn = Math.max(show, p.still ? 0 : clamp(p.down * 1.7, 0, 1));
      const punch = Math.max(show, clamp((p.down - 0.35) / 0.45, 0, 1));
      const hum = burn > 0 ? Math.sin(run * 63) * 0.7 * burn : 0;
      if (!p.ghost) {
        soft(c, 0, -84, 108, '#0c2c66', 0.46);
        additive(c, () => soft(c, 44, -78, 50 + 34 * burn, '#ff8a1e', 0.24 + 0.5 * burn));
        for (let i = 0; i < NOZZLES.length; i++) {
          const [x, y, w] = NOZZLES[i]!;
          if (burn > 0.02) jet(c, x - 3, y + hum, (i ? 34 : 60) * burn * (p.menu ? 0.55 : 1), w * (0.7 + 0.3 * burn), run + i); // a portrait has less room
          if (p.still) continue;
          // between launches it smokes a little
          for (let j = 0; j < 3; j++) {
            const u = (run * 0.4 + j / 3 + i * 0.17) % 1;
            soft(c, x + 1 + u * 12 * p.spread, y - u * 27, 2.6 + u * 8, '#f4f8ff', Math.sin(u * Math.PI) * 0.6 * (1 - burn));
          }
        }
      }
      at(p, 'haft');
      if (!p.ghost) {
        LAMPS.forEach(([y, color], i) => {
          const lit = burn > 0.3 || p.still ? 1 : clamp((beat - i - 0.3) * 6, 0, 1) * clamp((6 - beat) * 4, 0, 1);
          additive(c, () => soft(c, 0, y, 7.5, color, 0.12 + 0.88 * lit));
          soft(c, 0, y, 2, '#ffffff', 0.85 * lit);
        });
      }
      head(p, () => {
        c.save();
        c.translate(0, hum + Math.sin(run * 2.2) * 0.7);
        headPart(p, 3.2);
        // the glove shoots out on its bellows
        c.translate(-PUNCH * punch + Math.sin(run * 2.2 + 1) * 0.5, 0);
        at(p, 'fist');
        if (!p.ghost) shine(p, 'fist', 3.2);
        heat(p, 'fist');
        c.restore();
      });
      if (p.ghost) return;
      glints(p, [[-4, -94], [-50, -96], [38, -118], [-24, -88], [34, -46], [0, 16]], 7, '#eaffc0');
    },
    impact(c, _id, age, u) {
      slam(c, age, u, '#ffb42a', 132);
      if (age < 0.8) {
        const k = 1 - age / 0.8;
        const out = 1 - k ** 4;
        additive(c, () => {
          rays(c, 0, 0, u * 16, u * (80 + 230 * out), 12, '#a4ff2e', k * 0.9, age * 0.8);
          rays(c, 0, 0, u * 16, u * (50 + 170 * out), 10, '#ffb42a', k, -age * 1.2 + 0.2);
          soft(c, 0, 0, u * (50 + 80 * out), '#ff8a1e', k * 0.7);
        });
        // a shock cone: hoops of air driven on ahead of the glove, each wider than the last
        for (let i = 0; i < 3; i++) {
          const v = clamp((age - i * 0.05) / 0.42, 0, 1);
          if (v <= 0 || v >= 1) continue;
          const far = 1 - (1 - v) ** 2;
          ring(c, -u * (12 + (70 + 46 * i) * far), -u * (6 + 12 * far), u * (7 + 15 * far), u * 6 * (1 - v), i % 2 ? '#a4ff2e' : '#ffffff', 1 - v, 2.7);
        }
        // the smoke ring rolls out over the bench
        const n = 16;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + 0.2 * hash(i);
          const d = u * (36 + 170 * out) * (0.92 + 0.16 * hash(i * 2.3));
          soft(c, Math.cos(a) * d, u * 12 + Math.sin(a) * d * 0.4, u * (20 + 24 * out) * (0.8 + 0.4 * hash(i * 5.1)), '#f4f8ff', k * 0.8);
        }
      }
      sparks(c, age, u, 'shard', ['#9cf52a', '#ffffff', '#ff8a1e', '#ffd84a'], 28, 400, 4.6, 1.0, 620, 81);
      additive(c, () => sparks(c, age, u, 'flame', ['#ff7a14', '#ffc83c'], 18, 340, 3.6, 0.85, 200, 82));
      sparks(c, age, u, 'star', ['#c8ff5a', '#ffffff', '#ffd84a'], 14, 330, 4.4, 0.95, 140, 83);
    },
  },
  titanfist: {
    rarity: 'LEGENDARY',
    half: 56,
    trail: TRAIL(['#4c3a94', '#a894ff', '#ffb41e', '#fff6d0'], 'star', 30, 1.32, 0.26, 0.42),
    draw(p) {
      const c = p.ctx;
      const run = p.still ? 0 : p.t;
      const pulse = 0.5 + 0.5 * Math.sin(run * 1.9);
      const power = Math.max(p.down, p.flash);
      if (!p.ghost) {
        soft(c, 0, -84, 110, '#20164e', 0.56);
        additive(c, () => {
          soft(c, -6, -80, 82, '#ffa41e', 0.2 + 0.1 * pulse + 0.4 * power);
          rays(c, -4, -80, 22, 78 + 5 * pulse + 26 * power, 10, '#ffc040', 0.22 + 0.4 * power, run * 0.16);
        });
        // chips of the old stone still hang about it, held by its light
        CHIPS.forEach(([x, y, s, w], i) => {
          const near = 1 - 0.3 * p.down;
          free(p, 'chip', x * near * (x > 0 ? 0.8 + 0.2 * p.spread : 1), HY + (y - HY) * near + Math.sin(run * w + i * 2) * 2.6, i * 1.9 + run * 0.22 * (i % 2 ? 1 : -1), s);
        });
      }
      at(p, 'haft');
      head(p, () => {
        headPart(p, 3.4);
        if (p.ghost) return;
        additive(c, () => {
          soft(c, 4, -72, 36, '#ffb01e', 0.06 + 0.12 * pulse + 0.42 * power);
          // the Titans' stones light one after another, and all together for a blow
          const turn = (run * 2.6) % (TITAN_STONES.length + 3);
          TITAN_STONES.forEach(([x, y, color], i) => {
            const lit = p.still ? 0.6 : Math.max(power, clamp(1 - Math.abs(turn - i - 0.6) / 1.1, 0, 1));
            soft(c, x, y, 6 + 7 * lit, color, 0.14 + 0.8 * lit);
            twinkle(c, x - 1, y - 1, 7.5 * lit, color, lit, i);
          });
        });
      });
      if (p.ghost) return;
      drift(p, 9, -38, -54, 34, 6, -36, 0.42, '#e6e0f4', 1.3, 91); // dust from the knuckles
      drift(p, 9, 0, -84, 96, 60, 38, 0.3, '#ffcf5a', 1.4, 92);
      glints(p, [[24, -108], [22, -52], [48, -86], [0, 12]], 7, '#ffe9a0');
    },
    impact(c, id, age, u) {
      slam(c, age, u, '#ffb42a', 138);
      const life = 1.05;
      if (age < life) {
        const k = 1 - age / life;
        const run = 1 - (1 - Math.min(1, age / 0.16)) ** 2;
        additive(c, () => {
          soft(c, 0, u * 4, u * (70 + 90 * run), '#ffa41e', k * 0.75);
          rays(c, 0, 0, u * 16, u * (70 + 210 * run), 10, '#ffc040', k * k, 0.2 + age * 0.3);
        });
        // the ground splits, and the light comes up through it
        const base = c.globalAlpha;
        c.save();
        c.translate(0, u * 10);
        c.globalAlpha = base * Math.min(1, k * 2);
        for (const [color, w] of FISSURE) fissure(c, 11, u * 190, run, u * w * (0.3 + 0.7 * k), color);
        c.restore();
        c.globalAlpha = base;
        ring(c, 0, u * 12, u * (30 + 290 * (1 - k ** 3)), u * 9 * k, '#ffc040', k * k, 0.42);
      }
      puffs(c, age, 0.85, u, 11, '#d8cff0', 100, 93);
      debris(c, id, 'chip', age, u, 11, 400, 0.62, 1.08, 94);
      sparks(c, age, u, 'brick', ['#b4acd8', '#7a74a8', '#e8e2f6', '#ffc040'], 16, 360, 6.2, 1.05, 700, 95);
      sparks(c, age, u, 'star', TITAN_LIGHTS, 16, 380, 5.2, 1.05, 160, 96);
    },
  },

  // ------------------------------------------------------------ Celestial
  aurora: {
    rarity: 'CELESTIAL',
    trail: TRAIL(['#ff4cc0', '#7a5cff', '#20c8ff', '#30ffa8', '#f4ffff'], 'star', 36, 1.5, 0.34, 0.34),
    draw(p) {
      const c = p.ctx;
      const run = p.still ? 0 : p.t;
      const wide = 0.7 + 0.3 * p.spread;
      if (!p.ghost) {
        // a deep pool of night first, so the curtains keep their colour on a warm, pale room
        soft(c, 0, -94, 104 * wide, '#120c5c', 0.78);
        veil(p, -6, -122, 196 * wide, 118, 0, 1, false);
        veil(p, 12, -96, 154 * wide, 84, 2.6, 0.95);
      }
      const shard = (i: number, front: boolean): void => {
        const a = run * 0.8 + (i * TAU) / 5 + 0.5;
        if (Math.sin(a) > 0 !== front) return;
        free(p, 'shard', Math.cos(a) * 70 * wide, -86 + Math.sin(a) * 30 + Math.sin(run * 2.2 + i * 2) * 3, Math.sin(run + i) * 0.3, 0.86 + 0.28 * Math.sin(a));
      };
      if (!p.ghost) for (let i = 0; i < 5; i++) shard(i, false);
      at(p, 'haft');
      head(p, () => {
        headPart(p, 2.6);
        free(p, 'flake', 5, -77, run * 0.55 + p.flash * 1.6, 0.98 * (1 + 0.04 * Math.sin(run * 3)));
      });
      // the crown floats clear of the head
      const bob = -2 + Math.sin(run * 1.8) * 3.2 - p.flash * 9;
      at(p, 'crown', 0, bob);
      if (p.ghost) return;
      heat(p, 'crown');
      shine(p, 'crown', 2.9);
      additive(c, () => {
        soft(c, 5, -77, 20 + 3 * Math.sin(run * 3), '#80ffe8', 0.5);
        soft(c, 2, -112 + bob, 28, '#ffe890', 0.3 + 0.12 * Math.sin(run * 2.4));
        // a star set above the crown
        twinkle(c, 2, -164 + bob, 10 + 2.5 * Math.sin(run * 4), '#80ffd8', 1, run * 0.4);
      });
      for (let i = 0; i < 5; i++) shard(i, true);
      drift(p, 14, 0, -84, 150 * wide, 80, -30, 0.2, '#c8fff0', 1.4, 39);
      glints(p, [[-44, -116], [36, -128], [-56, -80], [54, -84], [-14, -134], [24, -96]], 8, '#90e8ff');
    },
    impact(c, id, age, u) {
      slam(c, age, u, '#80ffe8', 145);
      const cols = ['#30ffa8', '#20c8ff', '#8a6cff', '#ff5cc8'];
      if (age < 0.8) {
        const k = 1 - age / 0.8;
        additive(c, () => {
          // pillars of the northern lights stand up out of the blow
          for (let i = 0; i < 9; i++) {
            const h = u * (150 + 90 * hash(i * 3)) * Math.min(1, age * 5) * (0.55 + 0.45 * Math.cos((i - 4) * 0.34));
            if (!(h > 0)) continue;
            c.save();
            c.translate(u * (i - 4) * 30 * (0.5 + Math.min(1, age * 3)) + Math.sin(age * 9 + i) * u * 9, -h * 0.72);
            c.rotate((i - 4) * 0.035);
            c.scale(u * 24, h);
            soft(c, 0, 0, 1, cols[i % cols.length]!, k);
            c.restore();
          }
          rays(c, 0, 0, u * 14, u * (70 + 240 * age), 6, '#c8f8ff', k, Math.PI / 6);
        });
        for (let i = 0; i < 3; i++) {
          const t = age - i * 0.1;
          if (t > 0 && t < 0.6) ring(c, 0, u * 12, u * (20 + 320 * t), u * 6 * (1 - t / 0.6), cols[i]!, 1 - t / 0.6, 0.4);
        }
      }
      debris(c, id, 'shard', age, u, 10, 390, 1.15, 1.0, 40);
      debris(c, id, 'flake', age, u, 4, 260, 0.62, 1.05, 41);
      sparks(c, age, u, 'star', cols, 30, 360, 4.6, 1.05, 160, 42);
    },
  },
  starheart: {
    rarity: 'CELESTIAL',
    trail: TRAIL(['#5a20e0', '#ff3c98', '#ffac20', '#fff8d0'], 'star', 40, 1.5, 0.34, 0.34),
    draw(p) {
      const c = p.ctx;
      const run = p.still ? 1.6 : p.t;
      const throb = Math.sin(run * 2.6);
      // a broad jewelled band and a fine far orbit; neither ever tips past edge-on
      const a1 = 0.3 + Math.sin(run * 0.5) * 0.17;
      const l1 = 0.32 + Math.sin(run * 0.9) * 0.09;
      const a2 = -0.42 + Math.sin(run * 0.37 + 1) * 0.22;
      const l2 = 0.29 + Math.sin(run * 0.7 + 4) * 0.1;
      const p1 = orbit(run, a2, 57, l2, 1.25, 0);
      const p2 = orbit(run, a1, 49, l1, -1.7, 2.4);
      const planets = (front: boolean): void => {
        if (p1.depth > 0 === front) free(p, 'planet1', p1.x, p1.y, -0.2, 0.9 + 0.2 * p1.depth);
        if (p2.depth > 0 === front) free(p, 'planet2', p2.x, p2.y, run, 0.9 + 0.2 * p2.depth);
      };
      if (!p.ghost) {
        // deep space first, so the star burns against the dark even on the pale bench
        soft(c, 0, -84, 82 + 4 * throb, '#220660', 0.9);
        additive(c, () => {
          nebula(c, 0.6 + 0.1 * throb);
          rays(c, 0, -80, 18, 100 + 8 * throb, 8, '#ffc040', 0.4, run * 0.22);
          rays(c, 0, -80, 16, 78, 8, '#ff40b0', 0.34, -run * 0.34 + 0.4);
        });
        hoop(p, 'ring2', a2, l2, false);
        hoop(p, 'ring1', a1, l1, false);
        planets(false);
        head(p, () => free(p, 'corona', 0, -80, run * 0.3, 1 + 0.05 * throb));
      }
      at(p, 'haft');
      head(p, () => {
        headPart(p, 3);
        free(p, 'core', 0, -80, Math.sin(run * 0.6) * 0.5, 1 + 0.035 * throb);
        if (p.ghost) return;
        additive(c, () => {
          soft(c, 0, -80, 38 + 4 * throb, '#ffb020', 0.26 + 0.12 * throb);
          // flares crawling across the face of the star
          for (let i = 0; i < 3; i++) {
            const a = run * (0.7 + i * 0.23) + i * 2.1;
            soft(c, Math.cos(a) * 12, -80 + Math.sin(a * 1.3) * 12, 10, i ? '#fff0a0' : '#ff3088', 0.45);
          }
          twinkle(c, -7, -89, 11 + 3 * throb, '#ffffff', 0.9, run * 0.3);
        });
      });
      if (p.ghost) return;
      hoop(p, 'ring1', a1, l1, true);
      hoop(p, 'ring2', a2, l2, true);
      planets(true);
      drift(p, 16, 0, -80, 132 * (0.75 + 0.25 * p.spread), 90, 16, 0.22, '#ffe8b0', 1.3, 43);
      glints(p, [[-33, -105], [35, -103], [-50, -52], [48, -50], [0, -128], [-14, -34]], 9.5, '#ffd870');
    },
    impact(c, id, age, u) {
      slam(c, age, u, '#ffa020', 118);
      if (age < 0.85) {
        const k = 1 - age / 0.85;
        const out = 1 - (1 - Math.min(1, age / 0.85)) ** 3;
        additive(c, () => {
          soft(c, 0, 0, u * (40 + 100 * out), '#ffd860', Math.max(0, 0.85 - age * 3));
          soft(c, 0, 0, u * (80 + 190 * out), '#c030ff', k * 0.7);
          rays(c, 0, 0, u * 16, u * (90 + 230 * out), 10, '#ffd050', k, age * 1.4);
          rays(c, 0, 0, u * 16, u * (60 + 180 * out), 10, '#ff40a0', k, -age * 1.8 + 0.3);
          if (age < 0.24) {
            const base = c.globalAlpha;
            c.globalAlpha = base * (1 - age / 0.24) * 0.7;
            sparkle(c, 0, 0, u * 130, '#ffe8a8', age * 2);
            c.globalAlpha = base;
          }
        });
        // supernova shells, tipped like the rings of the hammer
        c.save();
        c.rotate(0.42);
        ring(c, 0, 0, u * (30 + 260 * out), u * 8 * k, '#ffc040', k, 0.36);
        c.rotate(-0.95);
        ring(c, 0, 0, u * (20 + 230 * out), u * 6 * k, '#ff4ca8', k, 0.3);
        c.rotate(1.9);
        ring(c, 0, 0, u * (10 + 190 * out), u * 5 * k, '#60d8ff', k, 0.42);
        c.restore();
      }
      debris(c, id, 'planet1', age, u, 2, 330, 0.8, 1.05, 44);
      debris(c, id, 'planet2', age, u, 3, 290, 0.8, 1.0, 45);
      sparks(c, age, u, 'star', ['#ffd050', '#ff5cb0', '#80e0ff', '#ffffff'], 40, 420, 5, 1.1, 130, 46);
    },
  },
  worldtree: {
    rarity: 'CELESTIAL',
    get trail() {
      return SEASONS[seasonOf(mood.streak)]!.trail;
    },
    draw(p) {
      const c = p.ctx;
      const run = p.still ? 0 : p.t;
      if (!seasonsWarm) {
        // the seasons change in mid-swing: have every colour's glow painted before that
        seasonsWarm = true;
        for (const s of SEASONS) for (const col of [s.glow, ...s.spark, ...s.trail.bands]) soft(c, 0, HY, 0.5, col, 0.02);
      }
      tuck(p, 9);
      const year = yearNow(p);
      const now = Math.floor(year) % 4;
      const k = year - Math.floor(year);
      const turn = clamp(p.menu ? (k - 0.7) / 0.3 : k, 0, 1);
      const here = SEASONS[now]!;
      const next = SEASONS[(now + 1) % 4]!;
      const lit = turn > 0.5 ? next : here;
      const breath = Math.sin(run * 1.5);
      if (!p.ghost) {
        soft(c, 0, -100, 112, '#0a3a4c', 0.62); // a pool of night, so the light in the tree shows
        additive(c, () => {
          soft(c, 0, -100, 100 + 5 * breath, lit.glow, 0.34 + 0.06 * breath);
          rays(c, 0, -100, 30, 104 + 6 * breath, 10, lit.glow, 0.3, run * 0.16);
        });
      }
      // fireflies on two tipped paths, behind the crown and then before it
      const flies = (front: boolean): void => {
        if (p.ghost) return;
        for (let i = 0; i < 9; i++) {
          const o = orbit(run, i % 2 ? 0.34 : -0.3, (66 + (i % 3) * 6) * (0.8 + 0.2 * p.spread), 0.34, (i % 2 ? 0.8 : -0.62) + i * 0.02, i * 2.1);
          if (o.depth > 0 !== front) continue;
          const wink = 0.62 + 0.38 * Math.sin(run * 3.2 + i * 1.7);
          mote(c, o.x, o.y - 18 + Math.sin(run * 2 + i) * 4, 2.1 + 0.7 * o.depth, i % 3 ? '#ffe86a' : lit.glow, wink);
        }
      };
      flies(false);
      at(p, 'haft');
      if (!p.ghost) additive(c, () => soft(c, 0, 11, 19 + 2 * breath, '#3cffb0', 0.24 + 0.1 * breath)); // the seed in the roots
      head(p, () => {
        // the crown leans with the wind and shakes when it lands
        const sway = Math.sin(run * 1.1) * 0.014 + p.flash * 0.05 * Math.sin(run * 60);
        c.save();
        c.translate(0, -62);
        c.rotate(sway);
        c.scale(1 + 0.008 * breath, 1 + 0.012 * breath);
        c.translate(0, 62);
        at(p, here.crown);
        if (turn > 0.01) {
          const base = c.globalAlpha;
          c.globalAlpha = base * turn;
          at(p, next.crown);
          c.globalAlpha = base;
        }
        if (!p.ghost) shine(p, 'head', 3.2);
        heat(p, 'head'); // every crown has the same outline
        c.restore();
      });
      if (p.ghost) return;
      flies(true);
      if (!p.still) {
        // leaves of the season let go, two at a time
        const base = c.globalAlpha;
        for (let i = 0; i < 3; i++) {
          const u = (run * 0.24 + i / 3) % 1;
          c.globalAlpha = base * clamp(u * 7, 0, 1) * clamp((1 - u) * 4, 0, 1);
          free(p, lit.leaf, (i - 1) * 36 + Math.sin(u * 9 + i * 2) * 10, -78 + u * 78, Math.sin(u * 9 + i) * 1.1 + i, 0.42);
        }
        c.globalAlpha = base;
      }
      drift(p, 12, 0, -104, 118, 64, 20, 0.2, lit.glow, 1.5, 75);
      glints(p, [[-40, -112], [28, -138], [46, -98], [-12, -144], [-4, -92], [0, 8]], 8, '#fffbd0');
    },
    impact(c, id, age, u) {
      const s = SEASONS[seasonOf(mood.streak)]!;
      slam(c, age, u, s.glow, 140);
      const img = pic(id, s.leaf);
      const b = SKIN_META[id]?.parts[s.leaf];
      if (age < 0.9) {
        const k = 1 - age / 0.9;
        const out = 1 - k ** 3;
        additive(c, () => {
          soft(c, 0, -u * 20, u * (80 + 130 * out), s.glow, k * 0.75);
          rays(c, 0, 0, u * 16, u * (80 + 230 * out), 10, s.glow, k * 0.9, age * 0.7);
        });
        for (let i = 0; i < 2; i++) {
          const t = age - i * 0.12;
          if (t > 0 && t < 0.62) ring(c, 0, u * 10, u * (24 + 300 * t), u * 7 * (1 - t / 0.62), i ? s.spark[0] : s.glow, 1 - t / 0.62, 0.42);
        }
        // two wreaths of leaves open and turn against each other
        if (img && b) {
          const base = c.globalAlpha;
          c.globalAlpha = base * Math.min(1, k * 2.2);
          for (let i = 0; i < 26; i++) {
            const inner = i >= 16;
            const n = inner ? 10 : 16;
            const a = ((i % 16) / n) * TAU + age * (inner ? -2.2 : 1.5);
            const d = u * (inner ? 16 + 92 * out : 24 + 150 * out);
            const size = u * (inner ? 0.95 : 1.25) * (0.5 + 0.5 * Math.min(1, age * 9));
            c.save();
            c.translate(Math.cos(a) * d, Math.sin(a) * d * 0.62 - u * 14 * out);
            c.rotate(a + (inner ? -0.5 : Math.PI + 0.5));
            c.drawImage(img, b[0] * size, b[1] * size, b[2] * size, b[3] * size);
            c.restore();
          }
          c.globalAlpha = base;
        }
      }
      debris(c, id, s.leaf, age, u, 12, 400, 0.95, 1.14, 76);
      sparks(c, age, u, 'star', s.spark, 32, 390, 4.6, 1.1, 90, 77);
    },
  },
};

// ---------------------------------------------------------------- stage
/** Size on the bench by rarity: a Legendary or Celestial is visibly the bigger tool. */
const STAGE_SIZE: Record<SkinRarity, number> = { COMMON: 1, RARE: 1, EPIC: 1.02, LEGENDARY: 1.07, CELESTIAL: 1.12 };
const GROW_FROM = 18;

/** A streak charge on a skin: a gold halo and crackling arcs round the head. */
function charge(c: Ctx, k: number, time: number): void {
  additive(c, () => {
    soft(c, 0, HY, 78, '#ffb020', k * (0.42 + 0.08 * Math.sin(time * 9)));
    const step = Math.floor(time * 11);
    for (let i = 0; i < 3; i++) {
      const a = (i * TAU) / 3 + hash(step + i) * 1.6;
      const b = a + 0.9;
      bolt(c, Math.cos(a) * 52, HY + Math.sin(a) * 36, Math.cos(b) * 52, HY + Math.sin(b) * 36, step * 5 + i, 1.1, '#59d6ff', k);
    }
  });
}

/**
 * The hammer waits close to the right edge and these heads are wider than a mallet. Measure
 * the gap beside the head: wide ornaments fold to fit it (spread 0..1), and `shift` (CSS px)
 * is how far the whole skin must still move inward.
 */
function fit(c: Ctx, pose: HammerPose, half: number): { spread: number; shift: number } {
  const m = c.getTransform();
  const scale = Math.hypot(m.a, m.b);
  const reach = pose.length * 0.8;
  const x = pose.x + Math.sin(pose.angle) * reach;
  const y = pose.y - Math.cos(pose.angle) * reach;
  const unit = pose.length / UNIT;
  if (!(scale > 0) || !(unit > 0)) return { spread: 1, shift: 0 };
  const room = (c.canvas.width - (m.a * x + m.c * y + m.e)) / scale; // CSS px to the right of the head
  return {
    spread: clamp((room / unit - 55) / 45, 0, 1),
    shift: clamp(half * unit - room, 0, pose.length * 0.2),
  };
}

/** The hammer as it appears in play: the worn skin if any, else `visual`. Grip at pose.x/y. */
export function drawStageHammer(
  ctx: CanvasRenderingContext2D, visual: HammerVisual, pose: HammerPose, time: number,
): void {
  const id = worn;
  const look = id ? LOOKS[id] : undefined;
  const meta = id ? SKIN_META[id] : undefined;
  if (!id || !look || !meta || !ready(id, meta)) {
    drawHammer(ctx, visual, pose, time);
    return;
  }
  setTrailVisual(visual);
  const s = pose.length / UNIT;
  if (!(s > 0)) return;
  const still = calm();
  const ghost = !!pose.ghost;
  const b = meta.parts.head ?? meta.parts.body!;
  const big = STAGE_SIZE[look.rarity];
  const { spread, shift } = fit(ctx, pose, (look.half ?? b[0] + b[2]) * big);
  ctx.save();
  ctx.globalAlpha *= pose.alpha ?? 1;
  ctx.imageSmoothingQuality = 'medium'; // the parts are drawn near their own size
  const trail = look.trail ?? starTrail(); // the first star gives a plain skin its own ribbon
  if (trail && !ghost && !still) drawTrail(ctx, trail, pose.x - shift, pose.y, pose.angle, pose.length, time);
  ctx.translate(pose.x - shift, pose.y);
  ctx.rotate(pose.angle);
  const long = pose.stretch ?? 1;
  ctx.scale(s / Math.sqrt(long), s * long);
  // Heads differ in reach. Slide along the face so it meets the rock where the hammer would
  // (only as the swing comes down: at rest the grip stays where the hand is).
  ctx.translate(clamp(-pose.angle / 1.1, 0, 1) * (meta.face * big - hammerDesign(visual).face), 0);
  // the finer skins are bigger in the hand, growing upward so the pommel stays where it was
  ctx.translate(0, GROW_FROM);
  ctx.scale(big, big);
  ctx.translate(0, -GROW_FROM);
  drawElementBack(ctx, visual, pose, time, true); // the special hammer shows on every skin
  if (pose.electric > 0.01 && !ghost) charge(ctx, pose.electric, time);
  if (!ghost) starHalo(ctx, 0, HY, 34, still ? 0 : time);
  look.draw({
    ctx, id, meta,
    t: still ? 0 : time,
    squash: 1 + (pose.squash - 1) * 0.45,
    flash: ghost ? 0 : pose.flash ?? 0,
    ghost, still, spread, down: still ? 0 : clamp(-pose.angle / 1.1, 0, 1), menu: false,
  });
  if (!ghost && !still) starShimmer(ctx, 0, HY, 34, time);
  const under = meta.parts.head ? b[1] + b[3] + 5 : undefined;
  drawForceBands(ctx, pose, time, under);
  drawElementFront(ctx, visual, pose, time, true, under);
  ctx.restore();
  // the tree wears its streak as seasons; flames would set its crown alight
  if (id !== 'worldtree') drawHammerFire(ctx, pose, time);
}

/** Seconds a skin's impact burst lasts; calls with a larger age draw nothing. */
export const SKIN_IMPACT_SECONDS = 1.15;

/** The worn skin's own burst at the point of impact. `age` in seconds, `r` the target radius. */
export function drawSkinImpact(ctx: CanvasRenderingContext2D, x: number, y: number, age: number, r: number): void {
  const look = worn ? LOOKS[worn] : undefined;
  if (!look || !worn || !(age >= 0) || age >= SKIN_IMPACT_SECONDS || !(r > 0)) return;
  ctx.save();
  ctx.translate(x, y);
  if (calm()) ring(ctx, 0, 0, r * 0.7, r * 0.05, '#ffffff', 1 - age / 0.4, 0.5);
  else {
    look.impact(ctx, worn, age, (r / 100) * starReach());
    starBurst(ctx, age, r / 100);
  }
  ctx.restore();
}

// ---------------------------------------------------------------- menus
/** Light behind a portrait, so the rarity reads before the model does. */
function backdrop(c: Ctx, rarity: SkinRarity, size: number, t: number): void {
  const r = size / 2;
  if (rarity === 'COMMON') {
    soft(c, 0, 0, r * 0.9, '#ffe2b8', 0.18);
    return;
  }
  if (rarity === 'RARE') {
    soft(c, 0, 0, r, '#2fa8ff', 0.5);
    return;
  }
  if (rarity === 'EPIC') {
    soft(c, 0, 0, r, '#b03cff', 0.62);
    for (let i = 0; i < 8; i++) {
      const a = t * 0.35 + (i * Math.PI) / 4;
      twinkle(c, Math.cos(a) * r * 0.84, Math.sin(a) * r * 0.84, size * (i % 2 ? 0.018 : 0.03), '#e0a0ff', 0.8, a);
    }
    return;
  }
  const star = rarity === 'CELESTIAL';
  soft(c, 0, 0, r, star ? '#6a40ff' : '#ff9010', 0.66);
  additive(c, () => {
    if (star) {
      const cols = ['#30ffa8', '#30c8ff', '#9a6cff', '#ff5cc8'];
      cols.forEach((col, i) => rays(c, 0, 0, r * 0.12, r * 0.98, 4, col, 0.2, t * 0.22 + (i * Math.PI) / 8));
    } else {
      rays(c, 0, 0, r * 0.12, r * 0.98, 12, '#ffc850', 0.24, t * 0.2);
    }
  });
  soft(c, 0, 0, r * 0.62, star ? '#ff6ab8' : '#ffd060', 0.4);
}

/** Animated portrait centred at (x, y) inside a size x size box. */
export function drawSkinPortrait(
  ctx: CanvasRenderingContext2D, id: string, x: number, y: number, size: number, time: number,
): void {
  const look = LOOKS[id];
  const meta = SKIN_META[id];
  if (!look || !meta || !(size > 0) || !ready(id, meta)) return;
  const still = calm();
  const t = still ? 0 : time;
  const [cx, cy, side] = meta.view;
  const s = (size * 0.9) / side;
  ctx.save();
  ctx.translate(x, y);
  ctx.imageSmoothingQuality = 'high';
  backdrop(ctx, look.rarity, size, t);
  ctx.rotate(-0.16 + Math.sin(t * 1.3) * 0.04);
  ctx.translate(0, Math.sin(t * 2) * size * 0.012);
  ctx.scale(s, s);
  ctx.translate(-cx, -cy);
  look.draw({ ctx, id, meta, t, squash: 1, flash: 0, ghost: false, still, spread: 1, down: 0, menu: true });
  ctx.restore();
}

/** A still image of the skin for DOM use; '' until the art exists. */
export function skinImageUrl(id: string): string {
  return spriteUrl(`skins/${id}`) ?? '';
}
