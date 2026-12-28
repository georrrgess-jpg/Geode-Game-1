/**
 * What every skin is built from: its shape as data, its parts as pictures, and the light, motion and
 * bursts the skins share. A skin imports from here and from its own meta file, and from nothing else.
 */
import { hash, type Ctx } from '../../render/fxMath';
import { hasSprite, sprite } from '../../render/sprites';
import { additive, fleck, mote, ring, scatter, soft, twinkle, type TrailStyle } from '../skinFx';
import type { SkinDef } from '../types';

export { clamp, hash, lerp, sparkle, TAU, withAlpha, type Ctx } from '../../render/fxMath';
export { sprite } from '../../render/sprites';
export * from '../skinFx';

// ---------------------------------------------------------------- one skin as data
export type Box = readonly [x: number, y: number, w: number, h: number];

/** Written by the art exporter into <id>.meta.ts, in hammer design units: grip at (0,0), y down, head at (0,-80). */
export interface SkinMeta {
  /** How far the striking face reaches left of the head centre. */
  face: number;
  /** Centre and side of the square that holds the whole skin at rest. */
  view: readonly [cx: number, cy: number, side: number];
  /** Parts placed by the game are boxed about their own centre, the rest about the grip. */
  parts: Readonly<Record<string, Box>>;
}

export type Trail = TrailStyle;
/** What drifts in the skin's opening scene. */
export type Mote = 'petal' | 'bubble' | 'spark' | 'gear' | 'snow' | 'leaf' | 'star';
/** The layer its strike adds to the sound. */
export type Voice = 'wood' | 'glass' | 'metal' | 'stone' | 'beast' | 'star';

/** One file per skin, src/vault/skins/<id>.ts, with this as its default export. Files starting with _ are not skins. */
export interface SkinModule {
  /** `order`: its place within its rarity; without one it stands after those that have one, by id. */
  def: SkinDef & { order?: number };
  meta: SkinMeta;
  draw(p: Paint): void;
  /** The burst where it lands, drawn about (0,0). `seed` differs from blow to blow, `unit` = target radius / 100. */
  impact(ctx: Ctx, seed: number, age: number, unit: number): void;
  trail?: Trail;
  /** How far it reaches to the right of the head at rest, in design units, if wider than the head itself. */
  half?: number;
  motes?: Mote;
  voice?: Voice;
  /** Celestial: 12 to 18 points, 0 to 1, in drawing order. */
  constellation?: readonly (readonly [number, number])[];
  /** Primordial: eight colours, one a strike. */
  hues?: readonly string[];
}

// ---------------------------------------------------------------- what a skin may know
export interface Mood {
  /** Good strikes in a row. */
  streak: number;
  /** The last blow was a Perfect or better, `since` seconds ago. */
  fine: boolean;
  since: number;
  /** Blows since the skin was put on, and Perfects in a row. */
  blows: number;
  perfects: number;
  /** Colour of the last crystal found, '#rrggbb'. */
  tint: string;
  /** Titans beaten at stage 3. */
  titans: number;
}
const told: Mood = { streak: 0, fine: false, since: 99, blows: 0, perfects: 0, tint: '#fff1dc', titans: 0 };
/** How the player is doing. Read it in `draw` and in `impact`. */
export const mood: Readonly<Mood> = told;
/** For skinArt.ts, which hears it from the stage. */
export const tellMood = (): Mood => told;

// ---------------------------------------------------------------- the parts
/** Design space: grip at (0,0), y down, 100 units = one hammer length, head centred at (0,-80). */
export const HY = -80;

type Pic = HTMLImageElement;

/** Every skin's boxes, by id: bursts throw copies of a part without holding a Paint. */
const METAS = Object.fromEntries(
  Object.entries(import.meta.glob<SkinMeta>('./*.meta.ts', { eager: true, import: 'default' }))
    .map(([file, meta]) => [file.slice(2, -'.meta.ts'.length), meta]),
);
const NAMES: Record<string, Record<string, string>> = {};
for (const [id, meta] of Object.entries(METAS)) {
  const names: Record<string, string> = (NAMES[id] = {});
  // the first one-piece skins are a single picture, skins/<id>
  for (const part in meta.parts) names[part] = hasSprite(`skins/${id}_${part}`) ? `skins/${id}_${part}` : `skins/${id}`;
}

export function pic(id: string, part: string): Pic | null {
  const name = NAMES[id]?.[part];
  return name ? sprite(name) : null;
}

/** Every part decoded? Asking also starts the decoding. */
export function ready(id: string, meta: SkinMeta): boolean {
  let all = true;
  for (const part in meta.parts) if (!pic(id, part)) all = false;
  return all;
}

/** The bench ends close to the resting hammer: the widest heads lean a little further in. */
export const tuck = (p: Paint, by: number): void => p.ctx.translate(-by * (1 - p.spread), 0);

/** A part where it was modelled. */
export function at(p: Paint, part: string, dx = 0, dy = 0): void {
  const img = pic(p.id, part);
  const b = p.meta.parts[part];
  if (img && b) p.ctx.drawImage(img, b[0] + dx, b[1] + dy, b[2], b[3]);
}

/** A part turned and scaled about a point of the design. */
export function swung(p: Paint, part: string, px: number, py: number, angle: number, sx = 1, sy = 1, dx = 0, dy = 0): void {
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
export function free(p: Paint, part: string, x: number, y: number, angle = 0, sx = 1, sy = sx): void {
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
export function shine(p: Paint, part: string, period: number): void {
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
export function heat(p: Paint, part: string): void {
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
export interface Paint {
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
export function head(p: Paint, fn: () => void, pulse = 1): void {
  const c = p.ctx;
  c.save();
  c.translate(0, HY);
  c.scale(p.squash * pulse, pulse / Math.sqrt(p.squash));
  c.translate(0, -HY);
  fn();
  c.restore();
}

/** A single-piece skin. */
export function body(p: Paint, gleam = 0): void {
  head(p, () => {
    at(p, 'body');
    if (gleam && !p.ghost) shine(p, 'body', gleam);
    heat(p, 'body');
  });
}

/** Haft, then squashed head: the common base of the multi-part skins. */
export function headPart(p: Paint, gleam = 3.4): void {
  at(p, 'head');
  if (!p.ghost) shine(p, 'head', gleam);
  heat(p, 'head');
}

/** Specks that drift up (rise > 0) or fall from a box and fade, forever. */
export function drift(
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
export function glints(p: Paint, spots: ReadonlyArray<readonly [number, number]>, size: number, color: string): void {
  if (p.ghost) return;
  spots.forEach(([x, y], i) => {
    const k = Math.max(0, Math.sin(p.t * 1.7 + i * 2.4) - 0.6) / 0.4;
    twinkle(p.ctx, x, y, size * k, color, k, i);
  });
}

/** Something riding a tipped ring; `depth` > 0 is the near side. */
export function orbit(t: number, angle: number, rx: number, lean: number, speed: number, phase: number): { x: number; y: number; depth: number } {
  const a = t * speed + phase;
  const lx = Math.cos(a) * rx;
  const ly = Math.sin(a) * rx * lean;
  return {
    x: lx * Math.cos(angle) - ly * Math.sin(angle),
    y: HY + lx * Math.sin(angle) + ly * Math.cos(angle),
    depth: Math.sin(a),
  };
}

// ---------------------------------------------------------------- bursts
export const TRAIL = (
  bands: readonly string[], kind: TrailStyle['kind'], flecks: number, outer = 1.12, life = 0.17, inner = 0.55,
): TrailStyle => ({ bands, kind, flecks, outer, inner, life });

/** The shared opening of every burst: a flash and a ring on the bench. */
export function slam(c: Ctx, age: number, u: number, color: string, size: number): void {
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
export function puffs(c: Ctx, age: number, life: number, u: number, n: number, color: string, size: number, seed: number): void {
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
export function sparks(
  c: Ctx, age: number, u: number, kind: TrailStyle['kind'], colors: readonly string[], n: number, speed: number,
  size: number, life: number, gravity: number, seed: number,
): void {
  scatter(0, 0, age, life, n, speed * u, gravity * u, seed, (x, y, k, i) => {
    fleck(c, kind, x, y, u * size * (0.6 + 0.8 * hash(seed + i * 4.1)) * (0.4 + 0.6 * k), colors[i % colors.length]!, k, i);
  });
}

/** Throw little copies of one of the skin's own parts. */
export function debris(
  c: Ctx, id: string, part: string, age: number, u: number, n: number, speed: number, size: number, life: number, seed: number,
): void {
  const img = pic(id, part);
  const b = METAS[id]?.parts[part];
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
