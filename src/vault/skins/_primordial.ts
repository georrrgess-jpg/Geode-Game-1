/**
 * What only a Primordial has: gold that lives in the stone, a colour of its own for every strike, and
 * light that runs into the rock before the rock gives way. Every canvas is made while the skin warms up,
 * one a frame, so nothing is made during play.
 */
import { additive, clamp, hash, lerp, mood, pic, soft, type Ctx, type Paint } from './_kit';

/** One a strike. The eighth Perfect in a row shows them all. */
export const HUES = ['#ff4a3d', '#ff9a1f', '#ffe14a', '#4dea7a', '#2ee6e0', '#4a9bff', '#a56bff', '#ff62b8'] as const;
const GOLD = '#ffb42e';
const PALE = '#fff3d0';

// ---------------------------------------------------------------- the colour of the moment
export interface Pulse {
  /** 0 to 1: how hard the last strike still glows. */
  k: number;
  /** 0 to 1: all eight at once. */
  all: number;
  hue: string;
  /** Strikes so far, for things that take turns. */
  turn: number;
  since: number;
}
const now: Pulse = { k: 0, all: 0, hue: HUES[0], turn: 0, since: 99 };
const ALL_SECONDS = 0.9;
/** On show in a menu it strikes by itself this often. */
const SHOW = 4.2;

/** The hue of strike number `turn`, black on gold in between. */
export const hueOf = (turn: number): string => HUES[((turn % 8) + 8) % 8]!;

/** What the vein should do now. The object is used again: read it, do not keep it. */
export function pulse(p: Paint): Pulse {
  if (p.menu && !p.still) {
    const round = p.t / SHOW;
    now.turn = Math.floor(round);
    now.since = (round - now.turn) * SHOW;
    now.k = clamp(1 - now.since / 1.1, 0, 1);
    now.all = now.turn % 4 === 3 ? clamp((ALL_SECONDS - now.since) / 0.35, 0, 1) : 0;
  } else {
    now.turn = mood.blows;
    now.since = mood.since;
    now.k = clamp(1 - mood.since / (mood.fine ? 1 : 0.55), 0, 1) * (mood.fine ? 1 : 0.6);
    now.all = eighth() ? clamp((ALL_SECONDS - mood.since) / 0.35, 0, 1) : 0;
  }
  if (p.still) now.k = now.all = 0;
  now.hue = hueOf(now.turn);
  return now;
}

/** Was the last blow the eighth Perfect in a row (or the sixteenth, and so on)? */
export const eighth = (): boolean => mood.fine && mood.perfects > 0 && mood.perfects % 8 === 0;

/** 0 to 1 and back, `long` seconds in every `every`: the skin's own small habits, each on its own clock. */
export function habit(p: Paint, every: number, long: number, offset = 0): number {
  if (p.still) return 0;
  const t = (((p.t + offset) % every) + every) % every;
  return t < long ? Math.sin((t / long) * Math.PI) ** 2 : 0;
}

// ---------------------------------------------------------------- the living vein
const STEPS = 8;
const VEIN_PX = 256;
const RAMP = HUES.flatMap((h, i) => (i % 2 ? [h, PALE] : [GOLD, h]));
interface Vein { flow: HTMLCanvasElement[]; plain: HTMLCanvasElement[] }
const veins = new Map<string, Vein>();
let bakedAt = -1;

/** Which frame is asking. The clock stands still under reduced motion: then every call may bake. */
const frameOf = (p: Paint): number => (p.still ? NaN : Math.round(p.t * 1000) + (p.menu ? 0.5 : 0));

/** The white picture of a vein with a ramp of colour laid through it. */
function dye(img: HTMLImageElement, fill: (g: CanvasRenderingContext2D, w: number, h: number) => void): HTMLCanvasElement {
  const k = Math.min(1, VEIN_PX / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * k));
  c.height = Math.max(1, Math.round(img.naturalHeight * k));
  const g = c.getContext('2d');
  if (g) {
    g.drawImage(img, 0, 0, c.width, c.height);
    g.globalCompositeOperation = 'source-in';
    fill(g, c.width, c.height);
  }
  return c;
}

function bake(key: string, img: HTMLImageElement, frame: number): Vein {
  let v = veins.get(key);
  if (!v) veins.set(key, (v = { flow: [], plain: [] }));
  if (frame === bakedAt) return v; // one a frame, whoever asks first
  if (v.flow.length < STEPS) {
    bakedAt = frame;
    const step = v.flow.length;
    v.flow.push(dye(img, (g, w, h) => {
      // gold, with two hues after two others travelling up through it
      const grad = g.createLinearGradient(0, h * 1.02, w * 0.3, -h * 0.02);
      for (let i = 0; i <= 16; i++) grad.addColorStop(i / 16, RAMP[(i - 2 * step + 16) % 16]!);
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);
    }));
  } else if (v.plain.length < HUES.length) {
    bakedAt = frame;
    const hue = HUES[v.plain.length]!;
    v.plain.push(dye(img, (g, w, h) => {
      g.fillStyle = hue;
      g.fillRect(0, 0, w, h);
    }));
  }
  return v;
}

/** Colour flowing through a part's vein picture; a strike floods it with the hue of the turn. */
export function vein(p: Paint, part: string, m: Pulse, speed = 0.55): void {
  const img = pic(p.id, part);
  const b = p.meta.parts[part];
  if (p.ghost || !img || !b || typeof document === 'undefined') return;
  const v = bake(`${p.id}_${part}`, img, frameOf(p));
  const c = p.ctx;
  const base = c.globalAlpha;
  const n = v.flow.length;
  if (n) {
    const at = (((p.t * speed) % 1) + 1) * STEPS;
    const i = Math.floor(at);
    c.globalAlpha = base * (0.86 + 0.14 * Math.sin(p.t * 2.2));
    c.drawImage(v.flow[i % n]!, b[0], b[1], b[2], b[3]);
    c.globalAlpha = base * (at - i);
    c.drawImage(v.flow[(i + 1) % n]!, b[0], b[1], b[2], b[3]);
  }
  const flood = v.plain[HUES.indexOf(m.hue as (typeof HUES)[number])];
  if (flood && m.k > 0.02 && m.all < 0.5) {
    c.globalAlpha = base * m.k;
    additive(c, () => c.drawImage(flood, b[0], b[1], b[2], b[3]));
  }
  c.globalAlpha = base;
}

/** A part's vein in one of the eight hues, for bursts; null until it is ready. */
export const veinPic = (id: string, part: string, hue: number): HTMLCanvasElement | null =>
  veins.get(`${id}_${part}`)?.plain[((hue % 8) + 8) % 8] ?? null;

let crownCanvas: HTMLCanvasElement | null | undefined;
/** All eight hues melted into one soft wheel of light, open in the middle. Mixed once. */
function crown(): HTMLCanvasElement | null {
  if (crownCanvas !== undefined) return crownCanvas;
  crownCanvas = null;
  if (typeof document === 'undefined') return null;
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  if (!g) return null;
  const mid = size / 2;
  if (typeof g.createConicGradient === 'function') {
    const wheel = g.createConicGradient(0, mid, mid);
    for (let i = 0; i <= 8; i++) wheel.addColorStop(i / 8, HUES[i % 8]!);
    g.fillStyle = wheel;
  } else g.fillStyle = GOLD;
  g.fillRect(0, 0, size, size);
  // it fades to nothing at both edges, and breaks into broad soft rays
  g.globalCompositeOperation = 'destination-in';
  const fade = g.createRadialGradient(mid, mid, 0, mid, mid, mid);
  fade.addColorStop(0, 'rgba(0,0,0,0.35)');
  fade.addColorStop(0.5, 'rgba(0,0,0,0.8)');
  fade.addColorStop(0.68, 'rgba(0,0,0,0.72)');
  fade.addColorStop(0.84, 'rgba(0,0,0,0.24)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, size, size);
  return (crownCanvas = c);
}

/** The light a Primordial stands in, whatever it is doing: every hue at once, turning slowly behind the black. */
export function aura(p: Paint, m: Pulse, x: number, y: number, r: number): void {
  const img = p.ghost ? null : crown();
  if (!img) return;
  const c = p.ctx;
  const base = c.globalAlpha;
  c.save();
  c.translate(x, y);
  c.rotate(p.t * 0.12);
  c.globalAlpha = base * clamp(0.5 + 0.07 * Math.sin(p.t * 1.1) + 0.2 * m.k, 0, 1);
  c.drawImage(img, -r, -r, r * 2, r * 2);
  c.rotate(-p.t * 0.31 + 1.3);
  c.globalAlpha = base * 0.26;
  additive(c, () => c.drawImage(img, -r * 0.9, -r * 0.9, r * 1.8, r * 1.8));
  c.restore();
}

/** The eighth Perfect in a row: the whole wheel of colour opens round (x, y). */
export function allHues(c: Ctx, x: number, y: number, r: number, k: number, spin: number): void {
  const img = k > 0.01 ? crown() : null;
  if (!img) return;
  const base = c.globalAlpha;
  c.save();
  c.translate(x, y);
  c.rotate(spin);
  c.globalAlpha = base * k;
  c.drawImage(img, -r, -r, r * 2, r * 2);
  c.rotate(-spin * 2.2);
  c.globalAlpha = base * k * 0.3;
  additive(c, () => c.drawImage(img, -r * 0.8, -r * 0.8, r * 1.6, r * 1.6));
  c.restore();
}

/**
 * Black-fire opal: three lights of different hues wander inside a dark body and never leave it.
 * (x, y) and (rx, ry) are the body; draw it over the body, before its rims.
 */
export function opal(p: Paint, m: Pulse, x: number, y: number, rx: number, ry: number, k = 1): void {
  if (p.ghost) return;
  const c = p.ctx;
  additive(c, () => {
    for (let i = 0; i < 4; i++) {
      const a = p.t * (0.42 + i * 0.09) * (i % 2 ? -1 : 1) + i * 1.7;
      const hue = m.k > 0.05 && m.all < 0.5 ? m.hue : HUES[(i * 2 + Math.floor(p.t * 0.16)) % 8]!;
      c.save();
      c.translate(x + Math.cos(a) * rx * 0.55, y + Math.sin(a * 1.31) * ry * 0.5);
      c.scale(1, 0.8);
      soft(c, 0, 0, Math.min(rx, ry) * 0.72, hue, (0.52 + 0.4 * m.k) * k * (0.75 + 0.25 * Math.sin(p.t * 1.7 + i * 2)));
      c.restore();
    }
  });
}

// ---------------------------------------------------------------- on the rock
const RUN = 0.12;
/** The hammer comes from the right: the light runs to the left and down, into the rock. */
const FAN = [[2.55, 150], [3.05, 175], [3.6, 140], [2.0, 150], [1.35, 105], [4.2, 100]] as const;

/** Light that runs from the blow into the rock's cracks, from the contact point outwards, before it opens. */
export function fissures(c: Ctx, seed: number, age: number, u: number, hue: string, rainbow = false, life = 0.62): void {
  if (age >= life) return;
  const run = clamp(age / RUN, 0, 1);
  const fade = clamp((life - age) / (life - RUN), 0, 1);
  const base = c.globalAlpha;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (const [width, a, core] of [[11, 0.34, false], [5, 0.9, false], [1.9, 1, true]] as const) {
    c.globalAlpha = base * a * fade;
    c.lineWidth = u * width * (0.5 + 0.5 * fade);
    FAN.forEach(([angle, far], i) => {
      c.strokeStyle = core ? PALE : rainbow ? HUES[(i + seed) % 8]! : i % 3 === 2 ? GOLD : hue;
      crackLine(c, angle + (hash(seed * 7 + i) - 0.5) * 0.4, far * u, run, seed * 13 + i * 5);
    });
  }
  c.globalAlpha = base;
}

function crackLine(c: Ctx, angle: number, far: number, run: number, seed: number): void {
  const n = 6;
  const upto = run * n;
  let x = 0;
  let y = 0;
  c.beginPath();
  c.moveTo(0, 0);
  for (let i = 1; i <= n && i <= upto + 1; i++) {
    const part = Math.min(1, upto - i + 1);
    if (part <= 0) break;
    const a = angle + (hash(seed + i * 3.1) - 0.5) * 1.25;
    const nx = x + Math.cos(a) * (far / n);
    const ny = y + Math.sin(a) * (far / n);
    c.lineTo(lerp(x, nx, part), lerp(y, ny, part));
    if (i === 3 && part === 1) {
      // one twig, so it reads as a crack and not as a ray
      c.lineTo(nx + Math.cos(a + 0.9) * far * 0.14, ny + Math.sin(a + 0.9) * far * 0.14);
      c.moveTo(nx, ny);
    }
    x = nx;
    y = ny;
  }
  c.stroke();
}

/** The light of a blow, never wider than half the rock and never white over it. */
export function blaze(c: Ctx, age: number, u: number, hue: string): void {
  const k = clamp(1 - age / 0.5, 0, 1);
  if (k <= 0) return;
  additive(c, () => {
    soft(c, 0, 0, u * (44 + 38 * (1 - k)), hue, 0.34 * k);
    soft(c, 0, 0, u * 24 * k, PALE, 0.34 * k);
  });
}

/** The vein of a part the game places itself: the same flow, `shift` steps ahead, so a row of parts runs like a river. */
export function veinFree(p: Paint, part: string, m: Pulse, x: number, y: number, angle: number, sx: number, sy: number, shift: number): void {
  const img = pic(p.id, part);
  const b = p.meta.parts[part];
  if (p.ghost || !img || !b || typeof document === 'undefined') return;
  const v = bake(`${p.id}_${part}`, img, frameOf(p));
  // one clear hue a part, walking from part to part; the mixed ramp stands in until those are ready
  const run = v.plain.length === HUES.length ? v.plain : v.flow;
  const n = run.length;
  if (!n) return;
  const c = p.ctx;
  const base = c.globalAlpha;
  const at = p.t * 0.8 + shift + 800;
  const i = Math.floor(at);
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(sx, sy);
  c.drawImage(run[i % n]!, b[0], b[1], b[2], b[3]);
  c.globalAlpha = base * (at - i);
  c.drawImage(run[(i + 1) % n]!, b[0], b[1], b[2], b[3]);
  // a strike lights every part in one hue, the great one gives each its own
  const flood = v.plain[m.all > 0 ? ((shift % 8) + 8) % 8 : HUES.indexOf(m.hue as (typeof HUES)[number])];
  const k = Math.max(m.k, m.all);
  if (flood && k > 0.02) {
    c.globalAlpha = base * k;
    c.globalCompositeOperation = 'lighter';
    c.drawImage(flood, b[0], b[1], b[2], b[3]);
  }
  c.restore();
  c.globalAlpha = base;
}
