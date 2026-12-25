/**
 * How a worn skin looks. The art is rendered in parts (art/skins.py); this file puts them
 * together and brings them to life: idle motion, the swing trail and the impact burst.
 * Callers on the stage (renderer, Deep Dig) use drawStageHammer and drawSkinImpact;
 * menus use drawSkinPortrait and skinImageUrl.
 */
import { clamp, hash, sparkle, TAU, type Ctx } from '../render/fxMath';
import { drawHammer, hammerDesign, type HammerPose } from '../render/hammerRenderer';
import { setTrailVisual } from '../render/hammerSwing';
import { sprite, spriteUrl } from '../render/sprites';
import type { HammerVisual } from '../shared/types';
import { additive, bolt, drawTrail, fleck, mote, rays, ring, scatter, soft, twinkle, type TrailStyle } from './skinFx';
import { SKIN_META as FIRST, type SkinMeta } from './skinMeta';
import { SKIN_META_2 } from './skinMeta2';
import type { SkinRarity } from './types';

const SKIN_META: Record<string, SkinMeta> = { ...FIRST, ...SKIN_META_2 };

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
  const meta = worn && LOOKS[worn]?.trail ? SKIN_META[worn] : undefined;
  return !!meta && ready(worn!, meta); // until the art has loaded the plain hammer keeps its smear
};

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

// ---------------------------------------------------------------- the fifteen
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

  // ------------------------------------------------------------ Rare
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

  // ------------------------------------------------------------ Epic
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

  // ------------------------------------------------------------ Legendary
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
  if (look.trail && !ghost && !still) drawTrail(ctx, look.trail, pose.x - shift, pose.y, pose.angle, pose.length, time);
  ctx.translate(pose.x - shift, pose.y);
  ctx.rotate(pose.angle);
  const long = pose.stretch ?? 1;
  ctx.scale(s / Math.sqrt(long), s * long);
  // Heads differ in reach. Slide along the face so it meets the rock where the hammer would
  // (only as the swing comes down: at rest the grip stays where the hand is).
  ctx.translate(clamp(-pose.angle / 1.29, 0, 1) * (meta.face * big - hammerDesign(visual).face), 0);
  // the finer skins are bigger in the hand, growing upward so the pommel stays where it was
  ctx.translate(0, GROW_FROM);
  ctx.scale(big, big);
  ctx.translate(0, -GROW_FROM);
  if (pose.electric > 0.01 && !ghost) charge(ctx, pose.electric, time);
  look.draw({
    ctx, id, meta,
    t: still ? 0 : time,
    squash: 1 + (pose.squash - 1) * 0.45,
    flash: ghost ? 0 : pose.flash ?? 0,
    ghost, still, spread,
  });
  ctx.restore();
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
  else look.impact(ctx, worn, age, r / 100);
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
  look.draw({ ctx, id, meta, t, squash: 1, flash: 0, ghost: false, still, spread: 1 });
  ctx.restore();
}

/** A still image of the skin for DOM use; '' until the art exists. */
export function skinImageUrl(id: string): string {
  return spriteUrl(`skins/${id}`) ?? '';
}
