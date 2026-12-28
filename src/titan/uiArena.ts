/**
 * What each Titan's own place looks like, baked as pictures before a duel starts: the room, the floor it
 * stands on, its weather, and the crystals it bursts into. Also its portrait, for cards and the Journey.
 */
import { getTier } from '../data/catalog';
import { loadPack, sprite, spriteArrived, spriteUrl } from '../render/sprites';
import { INK } from '../shared/theme';
import { bodyFor } from './bodies';
import type { TitanBody } from './bodyTypes';
import { createRig, PX, type Rig } from './rig';

type Ctx = CanvasRenderingContext2D;
type Point = readonly [x: number, y: number];
const TAU = Math.PI * 2;

export interface TitanLook {
  /** Rings and glow: bright, and never the colour of the body they are drawn on. */
  hue: string;
  /** Light behind the Titan. */
  light: string;
  /** What he breathes in a Hold, and the light of his heart. */
  breath: string;
  chips: readonly [string, string, string, string];
  /** The crystal heart in the broken picture. */
  heart: readonly [x: number, y: number];
}

const LOOKS: Record<number, TitanLook> = {
  1: { hue: '#5df4ff', light: '#8fe08a', breath: '#38c8e8', chips: ['#b9b4a8', '#7fb84a', '#5df4ff', '#fff4dc'], heart: [0.538, 0.185] },
  2: { hue: '#ffcf33', light: '#ffb23e', breath: '#ff9a2e', chips: ['#5d7ba6', '#34486b', '#ffcf33', '#a8c2e6'], heart: [0.5, 0.57] },
  3: { hue: '#4dffb8', light: '#ffc46a', breath: '#ffb84a', chips: ['#e08a4a', '#f4d6a0', '#4dffb8', '#b04a2a'], heart: [0.5, 0.645] },
  4: { hue: '#ffa2ff', light: '#5fe0d0', breath: '#ff7ad8', chips: ['#2f7f80', '#c65bff', '#ffa2ff', '#9fe8dc'], heart: [0.5, 0.315] },
  5: { hue: '#8ff8ff', light: '#7cc8ff', breath: '#2f94f5', chips: ['#4f9dff', '#e8f8ff', '#8ff8ff', '#ffc94a'], heart: [0.5, 0.785] },
  6: { hue: '#ffe14d', light: '#ff7a2a', breath: '#ff7a1f', chips: ['#4a3430', '#ff7a1f', '#ffe14d', '#8a6a5a'], heart: [0.5, 0.625] },
  7: { hue: '#5cffe6', light: '#ffd45e', breath: '#ffc53f', chips: ['#ffd23f', '#fff4dc', '#2aa58c', '#ffe99a'], heart: [0.5, 0.752] },
  8: { hue: '#ffe25a', light: '#54e6f2', breath: '#4fd8f0', chips: ['#6b7480', '#46dfe8', '#ffe25a', '#c9d3dd'], heart: [0.485, 0.29] },
};
export const lookOf = (tier: number): TitanLook => LOOKS[tier] ?? LOOKS[2]!;

export interface TitanPlace {
  weather: 'leaf' | 'dot' | 'streak' | 'glint';
  /** The colour of what is in the air. */
  air: string;
  /** Its way over the screen, in screen heights a second. */
  vx: number;
  vy: number;
  sway: number;
  size: number;
  spin: number;
  /** Shines (added to the picture) or is simply there. */
  shines: boolean;
  /** Top, side and seams of the floor. */
  floor: readonly [string, string, string];
  eyes: readonly Point[];
}

const PLACES: Record<number, TitanPlace> = {
  1: { weather: 'leaf', air: '#8fd05a', vx: 0.03, vy: 0.1, sway: 0.05, size: 19, spin: 1.5, shines: false, floor: ['#86a56a', '#33503c', '#5df4ff'], eyes: [[0.35, 0.465], [0.61, 0.457]] },
  2: { weather: 'dot', air: '#ffcf33', vx: 0.01, vy: -0.13, sway: 0.02, size: 13, spin: 0, shines: true, floor: ['#6079a6', '#22304c', '#ffcf33'], eyes: [[0.447, 0.25], [0.553, 0.25]] },
  3: { weather: 'streak', air: '#ffe2ae', vx: 0.55, vy: 0.03, sway: 0.01, size: 84, spin: 0, shines: false, floor: ['#edb878', '#8f4c26', '#fff0c0'], eyes: [[0.407, 0.3], [0.593, 0.3]] },
  4: { weather: 'dot', air: '#ffa2ff', vx: 0, vy: -0.05, sway: 0.05, size: 19, spin: 0, shines: true, floor: ['#45909a', '#17323f', '#ffa2ff'], eyes: [[0.37, 0.535], [0.63, 0.535]] },
  5: { weather: 'dot', air: '#ffffff', vx: -0.05, vy: 0.15, sway: 0.03, size: 13, spin: 0, shines: false, floor: ['#d3f0ff', '#3f7fc4', '#ffffff'], eyes: [[0.407, 0.493], [0.587, 0.493]] },
  6: { weather: 'dot', air: '#ff9a2e', vx: 0.03, vy: -0.26, sway: 0.03, size: 14, spin: 0, shines: true, floor: ['#54382f', '#1b0f10', '#ff7a1f'], eyes: [[0.36, 0.303], [0.633, 0.293]] },
  7: { weather: 'glint', air: '#ffe99a', vx: 0, vy: 0.07, sway: 0.03, size: 17, spin: 1.8, shines: true, floor: ['#f3e3b4', '#8f6018', '#2aa58c'], eyes: [[0.413, 0.357], [0.587, 0.357]] },
  8: { weather: 'streak', air: '#9ff4ff', vx: -0.6, vy: 0.42, sway: 0, size: 96, spin: 0, shines: true, floor: ['#66758a', '#1d2430', '#54e6f2'], eyes: [[0.483, 0.653]] },
};
export const placeOf = (tier: number): TitanPlace => PLACES[tier] ?? PLACES[2]!;

/** Its own dice, so the same Titan always cracks the same way. */
function dice(seed: number): () => number {
  let a = seed * 7919 + 13;
  return () => {
    a = (a * 16807) % 2147483647;
    return a / 2147483647;
  };
}

function sheet(w: number, h = w): [HTMLCanvasElement, Ctx | null] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

// ------------------------------------------------------------ the air
export function bakeWeather(place: TitanPlace): HTMLCanvasElement {
  const { weather, air } = place;
  const [c, g] = sheet(weather === 'streak' ? 128 : 48, weather === 'streak' ? 12 : 48);
  if (!g) return c;
  if (weather === 'streak') {
    const fade = g.createLinearGradient(0, 0, 128, 0);
    fade.addColorStop(0, `${air}00`);
    fade.addColorStop(0.75, `${air}aa`);
    fade.addColorStop(0.95, '#ffffff');
    fade.addColorStop(1, '#ffffff00');
    g.fillStyle = fade;
    g.beginPath();
    g.moveTo(0, 6);
    g.quadraticCurveTo(100, 1, 126, 6);
    g.quadraticCurveTo(100, 11, 0, 6);
    g.fill();
    return c;
  }
  g.translate(24, 24);
  if (weather === 'leaf') {
    g.beginPath();
    g.moveTo(-19, 0);
    g.quadraticCurveTo(-4, -15, 19, -2);
    g.quadraticCurveTo(-2, 14, -19, 0);
    g.fillStyle = air;
    g.fill();
    g.strokeStyle = '#2f5a22';
    g.lineWidth = 2.5;
    g.stroke();
    g.beginPath();
    g.moveTo(-15, 0);
    g.lineTo(13, -1);
    g.stroke();
    return c;
  }
  if (weather === 'glint') {
    g.fillStyle = air;
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      const r = i % 2 ? 4 : 21;
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.fill();
    return c;
  }
  const dot = g.createRadialGradient(0, 0, 0, 0, 0, 23);
  dot.addColorStop(0, '#ffffff');
  dot.addColorStop(0.28, `${air}ee`);
  dot.addColorStop(0.6, `${air}44`);
  dot.addColorStop(1, `${air}00`);
  g.fillStyle = dot;
  g.fillRect(-24, -24, 48, 48);
  return c;
}

// ------------------------------------------------------------ the floor
function spike(g: Ctx, x: number, y: number, tall: number, lean: number, color: string): void {
  const half = tall * 0.17;
  const tipX = x + lean * tall;
  const path = (points: readonly Point[], fill: string): void => {
    g.beginPath();
    for (const [px, py] of points) g.lineTo(px, py);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  };
  const neck = y - tall * 0.74;
  const l: Point = [x - half + lean * tall * 0.74, neck];
  const r: Point = [x + half + lean * tall * 0.74, neck];
  const m: Point = [x + half * 0.2 + lean * tall * 0.7, neck + tall * 0.05];
  const tip: Point = [tipX, y - tall];
  const outline: Point[] = [[x - half, y], l, tip, r, [x + half, y]];
  path(outline, color);
  path([[x - half, y], l, m, [x + half * 0.2, y]], 'rgba(255, 255, 255, 0.3)');
  path([l, tip, m], 'rgba(255, 255, 255, 0.55)');
  path([m, r, [x + half, y], [x + half * 0.2, y]], 'rgba(20, 6, 40, 0.34)');
  g.beginPath();
  for (const [px, py] of outline) g.lineTo(px, py);
  g.strokeStyle = INK;
  g.lineWidth = 3;
  g.stroke();
}

/** A slab of the place under the Titan's feet, with its crystals on both sides. */
export function drawFloor(g: Ctx, cx: number, cy: number, side: number, w: number, h: number, look: TitanLook, tier: number): void {
  const [top, wall, seam] = placeOf(tier).floor;
  const rnd = dice(tier + 40);
  const rx = side * 0.6;
  const ry = side * 0.125;
  const deep = side * 0.075;
  g.lineJoin = 'round';
  const ground = g.createLinearGradient(0, cy - ry * 2.2, 0, h);
  ground.addColorStop(0, `${wall}00`);
  ground.addColorStop(0.3, `${wall}f0`);
  ground.addColorStop(1, '#0b0610');
  g.fillStyle = ground;
  g.fillRect(0, cy - ry * 2.2, w, h);
  const reach = Math.min(rx * 0.92, w * 0.47);
  for (const dir of [-1, 1]) {
    for (let i = 3; i >= 0; i--) {
      const tall = side * (0.36 - i * 0.055) * (0.85 + rnd() * 0.3);
      spike(g, cx + dir * (reach - side * 0.075 * (i - 1.4)), cy - ry * (0.62 - i * 0.12), tall, dir * (0.32 - i * 0.12), i % 2 ? look.chips[0] : look.hue);
    }
  }
  // the edge of the slab, then its top
  g.beginPath();
  g.moveTo(cx - rx, cy);
  g.lineTo(cx - rx, cy + deep);
  g.ellipse(cx, cy + deep, rx, ry, 0, Math.PI, 0, true);
  g.lineTo(cx + rx, cy);
  g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI);
  g.closePath();
  const edge = g.createLinearGradient(cx - rx, 0, cx + rx, 0);
  edge.addColorStop(0, '#0d0710');
  edge.addColorStop(0.5, wall);
  edge.addColorStop(1, '#0d0710');
  g.fillStyle = edge;
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 4;
  g.stroke();
  g.save();
  g.translate(cx, cy);
  g.scale(1, ry / rx);
  g.beginPath();
  g.arc(0, 0, rx, 0, TAU);
  const lit = g.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
  lit.addColorStop(0, look.light);
  lit.addColorStop(0.45, top);
  lit.addColorStop(1, wall);
  g.fillStyle = lit;
  g.fill();
  g.strokeStyle = seam;
  g.lineWidth = 5;
  g.stroke();
  g.globalAlpha = 0.5;
  g.lineWidth = 4;
  for (const k of [0.84, 0.6]) {
    g.beginPath();
    g.arc(0, 0, rx * k, 0, TAU);
    g.stroke();
  }
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU + rnd() * 0.2;
    g.beginPath();
    g.moveTo(Math.cos(a) * rx * 0.6, Math.sin(a) * rx * 0.6);
    g.lineTo(Math.cos(a + 0.06) * rx * 0.74, Math.sin(a + 0.06) * rx * 0.74);
    g.lineTo(Math.cos(a) * rx * (0.84 + rnd() * 0.14), Math.sin(a) * rx * 0.94);
    g.stroke();
  }
  g.restore();
}

// ------------------------------------------------------------ light, crystals, dust
/** A crystal of the place, with its light and dark faces. */
export function bakeCrystal(color: string, px = 64): HTMLCanvasElement {
  const [c, g] = sheet(px);
  if (!g) return c;
  g.scale(px / 64, px / 64);
  const face = (ink: string, ...points: Point[]): void => {
    g.beginPath();
    for (const [x, y] of points) g.lineTo(x, y);
    g.closePath();
    g.fillStyle = ink;
    g.fill();
  };
  const rim: Point[] = [[32, 3], [49, 20], [45, 48], [32, 61], [19, 48], [15, 20]];
  face(color, ...rim);
  face('rgba(255, 255, 255, 0.62)', [32, 3], [15, 20], [30, 24]);
  face('rgba(255, 255, 255, 0.28)', [15, 20], [30, 24], [30, 52], [19, 48]);
  face('rgba(30, 0, 50, 0.34)', [30, 24], [49, 20], [45, 48], [30, 52]);
  face('rgba(30, 0, 50, 0.5)', [30, 52], [45, 48], [32, 61], [19, 48]);
  g.beginPath();
  for (const [x, y] of rim) g.lineTo(x, y);
  g.closePath();
  g.lineJoin = 'round';
  g.strokeStyle = INK;
  g.lineWidth = 4;
  g.stroke();
  return c;
}

/** The flash of a Perfect hit: a four-pointed star. */
export function bakeFlare(color: string): HTMLCanvasElement {
  const [c, g] = sheet(256);
  if (!g) return c;
  g.translate(128, 128);
  const core = g.createRadialGradient(0, 0, 0, 0, 0, 126);
  core.addColorStop(0, '#ffffff');
  core.addColorStop(0.2, `${color}cc`);
  core.addColorStop(0.55, `${color}22`);
  core.addColorStop(1, `${color}00`);
  g.fillStyle = core;
  g.fillRect(-128, -128, 256, 256);
  g.fillStyle = '#ffffff';
  g.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    const r = i % 2 ? 11 : i % 4 ? 52 : 124;
    g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.fill();
  return c;
}

/** One ray, widening from its left end: light coming out of a crack. */
export function bakeRay(color: string): HTMLCanvasElement {
  const [c, g] = sheet(256, 64);
  if (!g) return c;
  const fade = g.createLinearGradient(0, 0, 256, 0);
  fade.addColorStop(0, '#ffffff');
  fade.addColorStop(0.25, `${color}cc`);
  fade.addColorStop(1, `${color}00`);
  g.fillStyle = fade;
  g.beginPath();
  g.moveTo(0, 28);
  g.lineTo(256, 2);
  g.lineTo(256, 62);
  g.lineTo(0, 36);
  g.fill();
  return c;
}

/** A soft ball of dust, thrown up by a foot coming down. */
export function bakeDust(color: string): HTMLCanvasElement {
  const [c, g] = sheet(96);
  if (!g) return c;
  const puff = g.createRadialGradient(48, 48, 4, 48, 48, 47);
  puff.addColorStop(0, `${color}cc`);
  puff.addColorStop(0.55, `${color}66`);
  puff.addColorStop(1, `${color}00`);
  g.fillStyle = puff;
  g.fillRect(0, 0, 96, 96);
  return c;
}

// ------------------------------------------------------------ the room
/** Where the floor line lies in an arena picture. */
const FLOOR = 0.82;
/** The room is painted larger than the screen, so that the camera may step back. */
export const OVER_W = 1.26;
export const OVER_H = 1.12;

export interface Room {
  back: HTMLCanvasElement;
  /** Floor, props and the front of the room; lies over `back`. */
  ground: HTMLCanvasElement;
}

/**
 * Paints the room for a screen of w x h with the feet at (cx, feet). Both canvases are there before the
 * duel; a picture that comes late is painted into them, nothing is made. True once the real art was used.
 */
export function paintRoom(room: Room, tier: number, w: number, h: number, cx: number, feet: number, figure: number): boolean {
  const bw = w * OVER_W;
  const bh = h * OVER_H;
  const ox = (bw - w) / 2;
  const oy = (bh - h) / 2;
  const body = bodyFor(tier);
  const start = (c: HTMLCanvasElement, k: number): Ctx | null => {
    c.width = Math.ceil(bw * k);
    c.height = Math.ceil(bh * k);
    const g = c.getContext('2d');
    g?.scale(k, k);
    if (g) g.imageSmoothingQuality = 'high';
    return g;
  };
  const layers = body ? [body.arena.back, body.arena.mid ?? '', body.arena.front].map((n) => (n ? sprite(n) : null)) : [];
  const g = start(room.back, layers[0] ? 1.5 : 1);
  const f = start(room.ground, 2);
  if (!g || !f) return false;
  if (body && layers[0]) {
    const img = layers[0];
    const k = Math.max(bw / img.naturalWidth, (feet + oy) / (FLOOR * img.naturalHeight));
    const at = [cx + ox - (img.naturalWidth * k) / 2, feet + oy - FLOOR * img.naturalHeight * k, img.naturalWidth * k, img.naturalHeight * k] as const;
    g.fillStyle = body.look.room[2];
    g.fillRect(0, 0, bw, bh);
    g.drawImage(img, ...at);
    // the picture ends a little below the screen: dark from there on
    f.fillStyle = '#120a08';
    f.fillRect(0, at[1] + at[3] - 2, bw, bh);
    for (const l of [layers[1], layers[2]]) if (l) f.drawImage(l, ...at);
    return !!layers[1] && !!layers[2];
  }
  const look = lookOf(tier);
  const img = sprite(`place/${tier}-back`);
  if (img) {
    // blurred by shrinking it: the filter does not exist in every browser
    const cover = Math.max(bw / img.naturalWidth, bh / img.naturalHeight);
    const small = document.createElement('canvas');
    small.width = 90;
    small.height = Math.ceil((90 * bh) / bw);
    const s = small.getContext('2d');
    const k = 90 / bw;
    if (s) {
      s.imageSmoothingQuality = 'high';
      s.drawImage(img, ((bw - img.naturalWidth * cover) / 2) * k, (bh - img.naturalHeight * cover) * 0.35 * k, img.naturalWidth * cover * k, img.naturalHeight * cover * k);
      g.drawImage(small, 0, 0, bw, bh);
    }
    g.fillStyle = 'rgba(30, 14, 8, 0.24)';
    g.fillRect(0, 0, bw, bh);
  } else {
    const grad = g.createLinearGradient(0, 0, 0, bh);
    grad.addColorStop(0, getTier(tier).shell);
    grad.addColorStop(1, '#1c0f0a');
    g.fillStyle = grad;
    g.fillRect(0, 0, bw, bh);
  }
  const middle = feet + oy - figure * 0.5;
  const pour = g.createRadialGradient(cx + ox, middle, figure * 0.1, cx + ox, middle, figure * 0.85);
  pour.addColorStop(0, `${look.light}cc`);
  pour.addColorStop(0.5, `${look.light}44`);
  pour.addColorStop(1, `${look.light}00`);
  g.fillStyle = pour;
  g.fillRect(0, 0, bw, bh);
  drawFloor(f, cx + ox, feet + oy, figure, bw, bh, look, tier);
  // his shadow
  f.save();
  f.translate(cx + ox, feet + oy);
  f.scale(1, 0.2);
  const shade = f.createRadialGradient(0, 0, 0, 0, 0, figure * 0.42);
  shade.addColorStop(0, 'rgba(20, 8, 4, 0.7)');
  shade.addColorStop(1, 'rgba(20, 8, 4, 0)');
  f.fillStyle = shade;
  f.fillRect(-figure, -figure, figure * 2, figure * 2);
  f.restore();
  return !!img;
}

// ------------------------------------------------------------ the portrait
/** Everything a Titan is drawn from, on its way. */
export async function fetchTitan(tier: number): Promise<void> {
  const body = bodyFor(tier);
  const names = body ? [body.sheet, body.arena.back, body.arena.mid, body.arena.front, body.arena.glow] : [`place/${tier}-back`];
  await Promise.all(names.map((n) => (n ? spriteArrived(n) : undefined)));
  await ready(names);
}
/** Only what his portrait needs. */
export async function fetchSheet(tier: number): Promise<void> {
  const sheet = bodyFor(tier)?.sheet;
  if (!sheet) return;
  await loadPack(sheet.split('_')[0]!.replace('/', '-'));
  await ready([sheet]);
}
/** Pictures are decoded away from the frame: a few looks until all of them can be drawn. */
async function ready(names: ReadonlyArray<string | undefined>): Promise<void> {
  for (let i = 0; i < 40 && names.some((n) => n && spriteUrl(n) && !sprite(n)); i++) await new Promise((ok) => setTimeout(ok, 50));
}

const headBox = (body: TitanBody): number => {
  const crown = body.parts.find((p) => p.name === 'crown') ?? body.parts.find((p) => p.name === 'head');
  return Math.max(46, (crown?.box[2] ?? 500) / PX);
};
/** Heads whose picture is much wider than the face, for the crystals or the cloth beside it: these are seen from closer. */
const CLOSER: Partial<Record<number, number>> = { 3: 1.08, 4: 1.36 };
/** Head and shoulders of a rig in a square of `px`. */
export function drawHead(g: Ctx, rig: Rig, px: number, t: number): void {
  const { body } = rig;
  const root = body.poses.idleA;
  const [hx, hy] = root.head ?? [0, -40];
  const [bx, by] = root.body ?? [0, -16];
  const k = (px / (headBox(body) * 1.42)) * (CLOSER[body.tier] ?? 1);
  rig.draw(g, px / 2 - (hx + bx) * k, px * 0.66 - (hy + by) * k, 100 * k, t);
}

/** The Titan's face as a picture of `px` CSS pixels: for cards, the Journey, the hall. Fills itself when the art is here. */
export function titanPortrait(tier: number, px: number): HTMLElement {
  const body = bodyFor(tier);
  const node = document.createElement('span');
  node.className = 'tt-portrait';
  node.style.width = node.style.height = `${px}px`;
  if (!body) {
    const name = `titan/trophy-${tier}`;
    const show = (url: string | undefined): void => {
      if (url) node.style.backgroundImage = `url('${url}')`;
    };
    const url = spriteUrl(name);
    if (url) show(url);
    else void spriteArrived(name).then(show);
    return node;
  }
  const c = document.createElement('canvas');
  const k = Math.min(3, window.devicePixelRatio || 1);
  c.width = c.height = Math.round(px * k);
  node.append(c);
  const draw = (): void => {
    const g = c.getContext('2d');
    if (!g) return;
    g.setTransform(k, 0, 0, k, 0, 0);
    g.clearRect(0, 0, px, px);
    drawHead(g, createRig(body, { tier, calm: () => true }), px, 0);
  };
  if (sprite(body.sheet)) {
    draw();
    return node;
  }
  // until his picture is here: a dark disc with lit eyes, never the drawn boulder, which is someone else
  node.classList.add('is-waiting');
  node.insertAdjacentHTML('beforeend', '<i></i><i></i>');
  void fetchSheet(tier).then(() => {
    if (!sprite(body.sheet)) return;
    draw();
    node.classList.remove('is-waiting');
  });
  return node;
}
