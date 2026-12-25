/**
 * What moves over the Titan's picture: spots and their rings, hammer hits, chips, words and light, on
 * one canvas over the whole screen. Every effect lives in a fixed pool and every soft light is a
 * picture made ahead of time, so a frame allocates nothing.
 */
import { displayFont, INK } from '../shared/theme';
import { GOOD_BAND, PERFECT_BAND, RING_START, SPOT_RADIUS } from './data';
import {
  bakeCrystal, bakeDust, bakeFlare, bakeRay, bakeWeather, bakeWound, cutLoose, LOOSE_SIZE, placeOf, type Loose, type TitanPlace,
} from './uiArena';
import type { FightView, SpotGrade, SpotKind, TitanDef } from './types';

type Ctx = CanvasRenderingContext2D;
type Point = readonly [x: number, y: number];
const TAU = Math.PI * 2;

export interface TitanLook {
  /** Rings and glow: bright, and never the colour of the body they are drawn on. */
  hue: string;
  /** Light behind the Titan. */
  light: string;
  chips: readonly [string, string, string, string];
  /** Centre and half sizes of the face, which stays awake while cracks spread over the rest. */
  face: readonly [x: number, y: number, rx: number, ry: number];
  /** The crystal heart in the broken picture. */
  heart: readonly [x: number, y: number];
}

const LOOKS: Record<number, TitanLook> = {
  1: { hue: '#5df4ff', light: '#8fe08a', chips: ['#b9b4a8', '#7fb84a', '#5df4ff', '#fff4dc'], face: [0.5, 0.5, 0.27, 0.19], heart: [0.538, 0.185] },
  2: { hue: '#ffcf33', light: '#ffb23e', chips: ['#5d7ba6', '#34486b', '#ffcf33', '#a8c2e6'], face: [0.5, 0.27, 0.15, 0.17], heart: [0.5, 0.57] },
  3: { hue: '#4dffb8', light: '#ffc46a', chips: ['#e08a4a', '#f4d6a0', '#4dffb8', '#b04a2a'], face: [0.5, 0.35, 0.24, 0.14], heart: [0.5, 0.645] },
  4: { hue: '#ffa2ff', light: '#5fe0d0', chips: ['#2f7f80', '#c65bff', '#ffa2ff', '#9fe8dc'], face: [0.5, 0.53, 0.28, 0.14], heart: [0.5, 0.315] },
  5: { hue: '#8ff8ff', light: '#7cc8ff', chips: ['#4f9dff', '#e8f8ff', '#8ff8ff', '#ffc94a'], face: [0.5, 0.5, 0.2, 0.15], heart: [0.5, 0.785] },
  6: { hue: '#ffe14d', light: '#ff7a2a', chips: ['#4a3430', '#ff7a1f', '#ffe14d', '#8a6a5a'], face: [0.5, 0.34, 0.24, 0.15], heart: [0.5, 0.625] },
  7: { hue: '#5cffe6', light: '#ffd45e', chips: ['#ffd23f', '#fff4dc', '#2aa58c', '#ffe99a'], face: [0.5, 0.37, 0.17, 0.09], heart: [0.5, 0.752] },
  8: { hue: '#ffe25a', light: '#54e6f2', chips: ['#6b7480', '#46dfe8', '#ffe25a', '#c9d3dd'], face: [0.5, 0.68, 0.2, 0.22], heart: [0.485, 0.29] },
};
export const lookOf = (tier: number): TitanLook => LOOKS[tier] ?? LOOKS[2]!;

const WORDS = {
  PERFECT: ['Perfect!', '#6dff93'], GOOD: ['Good', '#ffd23f'], GLANCE: ['Glance', '#dfe5ea'],
  MISS: ['Missed', '#ffb09a'], TRAP: ['Trap!', '#ff6a5e'],
  d1: ['-1', '#fff4dc'], d2: ['-2', '#ffd23f'], d3: ['-3', '#8dffa8'],
} as const;
type WordKey = keyof typeof WORDS;
const WORD_LIFE = 0.75;
const DMG_LIFE = 0.42;
const SHOCK_LIFE = 0.4;
const HAMMER_LIFE = 0.26;
const FLARE_LIFE = 0.34;
const DUST_LIFE = 0.9;
const PIECE_LIFE = 1.5;
const CHIPS = 84;
const MOTES = 30;
const GEMS = 46;
/** Where the picture's feet are: it leans and turns about them. */
export const FEET = 0.92;
const DASH: number[] = [0, 0];
const SOLID: number[] = [];

function soft(color: string, size = 128): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  if (!g) return c;
  const r = size / 2;
  const grad = g.createRadialGradient(r, r, 0, r, r, r);
  grad.addColorStop(0, color);
  grad.addColorStop(0.35, `${color}aa`);
  grad.addColorStop(0.7, `${color}2b`);
  grad.addColorStop(1, `${color}00`);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

/** Rays that fade toward their ends, turned slowly behind the heart. */
function sunburst(color: string, size = 512): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  if (!g) return c;
  const r = size / 2;
  g.translate(r, r);
  const grad = g.createRadialGradient(0, 0, 0, 0, 0, r);
  // open in the middle: the heart itself must be seen
  grad.addColorStop(0.12, `${color}00`);
  grad.addColorStop(0.3, `${color}dd`);
  grad.addColorStop(1, `${color}00`);
  g.fillStyle = grad;
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU;
    const half = i % 2 ? 0.07 : 0.13;
    g.beginPath();
    g.moveTo(0, 0);
    g.arc(0, 0, r, a - half, a + half);
    g.fill();
  }
  return c;
}

/** A splinter of stone, flying off with a hit. */
function shard(color: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 40;
  const g = c.getContext('2d');
  if (!g) return c;
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(36, 17);
  g.lineTo(19, 35);
  g.lineTo(5, 21);
  g.lineTo(21, 7);
  g.closePath();
  g.fillStyle = color;
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 4;
  g.stroke();
  g.fillStyle = 'rgba(255, 255, 255, 0.4)';
  g.beginPath();
  g.moveTo(30, 17);
  g.lineTo(21, 10);
  g.lineTo(10, 21);
  g.fill();
  return c;
}

/** One weak spot or trap. Also draws the lesson on the card before the fight. */
export function drawSpot(
  c: Ctx, x: number, y: number, r: number, ring: number, kind: SpotKind, hue: string,
  glow: HTMLCanvasElement, white: HTMLCanvasElement, time: number,
): void {
  const trap = kind === 'decoy';
  const off = Math.abs(ring - 1);
  const perfect = !trap && off <= PERFECT_BAND;
  const line = Math.max(3, r * 0.1);
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = trap ? 0.6 : 0.62;
  c.drawImage(glow, x - r * 1.5, y - r * 1.5, r * 3, r * 3);
  if (perfect) {
    c.globalAlpha = 0.95;
    c.drawImage(white, x - r * 1.7, y - r * 1.7, r * 3.4, r * 3.4);
  }
  c.globalCompositeOperation = 'source-over';
  c.globalAlpha = 1;
  c.lineCap = 'round';

  if (trap) {
    // a cross, not only a colour: a trap must read without seeing red
    const k = r * 0.5;
    for (let pass = 0; pass < 2; pass++) {
      c.strokeStyle = pass ? '#ff4433' : '#2a0508';
      c.lineWidth = pass ? r * 0.2 : r * 0.36;
      c.beginPath();
      c.moveTo(x - k, y - k);
      c.lineTo(x + k, y + k);
      c.moveTo(x + k, y - k);
      c.lineTo(x - k, y + k);
      c.stroke();
    }
  } else {
    // the band that counts as Perfect, with the edge to meet in its middle
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.strokeStyle = 'rgba(12, 8, 20, 0.62)';
    c.lineWidth = r * PERFECT_BAND * 2 + 5;
    c.stroke();
    c.strokeStyle = perfect ? '#ffffff' : hue;
    c.globalAlpha = perfect ? 0.9 : 0.36;
    c.lineWidth = r * PERFECT_BAND * 2;
    c.stroke();
    c.globalAlpha = 1;
    c.strokeStyle = '#ffffff';
    c.lineWidth = 2;
    c.stroke();
  }

  if (ring <= 0.06) return;
  c.globalAlpha = Math.min(1, (RING_START - ring) * 5 + 0.15) * (ring < 1 - GOOD_BAND ? 0.55 : 1);
  if (trap) {
    DASH[0] = r * ring * 0.42;
    DASH[1] = r * ring * 0.366;
    c.setLineDash(DASH);
    c.lineDashOffset = -time * 40;
    c.lineCap = 'butt';
  }
  c.beginPath();
  c.arc(x, y, r * ring, 0, TAU);
  c.strokeStyle = 'rgba(12, 8, 20, 0.75)';
  c.lineWidth = line + (perfect || trap ? 8 : 5);
  c.stroke();
  c.strokeStyle = trap ? '#ff6a55' : perfect ? '#ffffff' : hue;
  c.lineWidth = line + (perfect ? 3 : trap ? 2 : 0);
  c.stroke();
  if (trap) c.setLineDash(SOLID);
  c.globalAlpha = 1;
}

export interface FightPainter {
  readonly canvas: HTMLCanvasElement;
  setTitan(tier: number): void;
  resize(w: number, h: number): void;
  /** The pieces that can break off, cut from its picture once that has arrived. */
  setBody(img: HTMLImageElement): void;
  /** Where the picture is this frame, in screen pixels. */
  place(x: number, y: number, side: number): void;
  /** How far the body is knocked from there: pixels, and a turn about its feet. The spots stay put. */
  lean(x: number, y: number, turn: number): void;
  /** Where damage numbers fly to. */
  aim(x: number, y: number): void;
  hit(x: number, y: number, grade: SpotGrade, kind: SpotKind, damage: number, hammer: HTMLImageElement | null, heat: number): void;
  missed(x: number, y: number): void;
  ripple(x: number, y: number): void;
  /** A foot comes down: dust and a ring along the floor. */
  stomp(power: number): void;
  /** The pieces of a phase break off; the holes stay. */
  shed(phase: number): void;
  /** It bursts into the crystals of its place. */
  burst(u: number, v: number): void;
  /** Light in the eyes, and light through every crack: 0 to 1. */
  setGlow(eyes: number, beams: number): void;
  setHeart(on: boolean): void;
  /** A looping lesson about a ring, for the card before the fight. */
  lesson(c: Ctx, w: number, h: number, rank: number, time: number): void;
  clear(): void;
  draw(dt: number, view: FightView | null, bigDamage: () => void): void;
}

export function createPainter(calm: () => boolean): FightPainter {
  const canvas = document.createElement('canvas');
  canvas.className = 'tt-fx';
  const c = canvas.getContext('2d')!;
  let dpr = 1;
  let w = 1;
  let h = 1;
  let px = 0;
  let py = 0;
  let side = 300;
  let barX = 0;
  let barY = 0;
  let time = 0;
  let look = lookOf(2);
  let tier = 0;
  let glow = soft('#ffffff');
  const white = soft('#ffffff');
  const red = soft('#ff3b28');
  let rays: HTMLCanvasElement | null = null;
  let place: TitanPlace = placeOf(2);
  let air: HTMLCanvasElement | null = null;
  let wound: HTMLCanvasElement[] = [];
  let flare: HTMLCanvasElement | null = null;
  let ray: HTMLCanvasElement | null = null;
  let dust: HTMLCanvasElement | null = null;
  let shards: HTMLCanvasElement[] = [];
  let crystals: HTMLCanvasElement[] = [];
  let loose: Loose[] = [];
  /** Pieces gone so far. */
  let gone = 0;
  let leanX = 0;
  let leanY = 0;
  let turn = 0;
  let eyes = 0;
  let beams = 0;
  const words = {} as Record<WordKey, HTMLCanvasElement>;
  let wordsFor = 0;

  const said = Array.from({ length: 6 }, () => ({ key: 'GOOD' as WordKey, x: 0, y: 0, t: 9 }));
  const dmg = Array.from({ length: 5 }, () => ({ key: 'd1' as WordKey, x: 0, y: 0, t: 9 }));
  const shocks = Array.from({ length: 8 }, () => ({ x: 0, y: 0, t: 9, r: 0, color: '#fff' }));
  const chips = Array.from({ length: CHIPS }, () => ({ x: 0, y: 0, vx: 0, vy: 0, a: 0, va: 0, s: 0, t: 9, life: 1, pic: 0 }));
  const motes = Array.from({ length: MOTES }, (_, i) => ({ x: ((i * 61) % 97) / 97, y: ((i * 37) % 89) / 89, k: 0.65 + ((i * 29) % 17) / 21 }));
  const wounds = Array.from({ length: 10 }, () => ({ u: 0, v: 0, t: 99, on: false, pic: 0 }));
  const flares = Array.from({ length: 4 }, () => ({ x: 0, y: 0, t: 9, r: 0 }));
  const puffs = Array.from({ length: 14 }, () => ({ x: 0, y: 0, vx: 0, t: 9, s: 0 }));
  const pieces = Array.from({ length: 6 }, () => ({ of: 0, x: 0, y: 0, vx: 0, vy: 0, a: 0, va: 0, t: 9 }));
  const gems = Array.from({ length: GEMS }, () => ({ x: 0, y: 0, vx: 0, vy: 0, a: 0, va: 0, s: 0, t: 9, life: 1, pic: 0 }));
  const strike = { x: 0, y: 0, t: 9, left: false, img: null as HTMLImageElement | null };
  let nextSaid = 0;
  let nextDmg = 0;
  let nextShock = 0;
  let nextChip = 0;
  let nextWound = 0;
  let nextFlare = 0;
  let nextPuff = 0;
  let nextGem = 0;
  let heart = false;
  let heartAge = 0;

  /** The words are drawn once, as pictures: stroked text every frame is slow. */
  function makeWords(): void {
    const size = Math.max(21, Math.min(34, side * 0.078));
    const key = Math.round(size * dpr);
    if (key === wordsFor) return;
    wordsFor = key;
    for (const k of Object.keys(WORDS) as WordKey[]) {
      const [text, color] = WORDS[k];
      const el = document.createElement('canvas');
      const g = el.getContext('2d');
      if (!g) continue;
      const font = displayFont(size * (k === 'PERFECT' ? 1.16 : 1) * dpr);
      g.font = font;
      const edge = size * 0.3 * dpr;
      el.width = Math.ceil(g.measureText(text).width + edge * 2);
      el.height = Math.ceil(size * 1.6 * dpr);
      g.font = font;
      g.textBaseline = 'middle';
      g.lineJoin = 'round';
      g.lineWidth = edge;
      g.strokeStyle = INK;
      g.strokeText(text, edge, el.height * 0.54);
      g.strokeText(text, edge, el.height * 0.48);
      const shine = g.createLinearGradient(0, el.height * 0.2, 0, el.height * 0.72);
      shine.addColorStop(0.1, '#ffffff');
      shine.addColorStop(0.55, color);
      g.fillStyle = shine;
      g.fillText(text, edge, el.height * 0.48);
      words[k] = el;
    }
  }

  function say(key: WordKey, x: number, y: number): void {
    // the last word makes room for this one
    for (const o of said) o.t = Math.max(o.t, WORD_LIFE * 0.72);
    const s = said[nextSaid++ % said.length]!;
    s.key = key;
    const half = words[key].width / dpr / 2 + 6;
    s.x = Math.max(half, Math.min(w - half, x));
    s.y = y;
    s.t = 0;
  }
  function shock(x: number, y: number, r: number, color: string): void {
    const s = shocks[nextShock++ % shocks.length]!;
    s.x = x;
    s.y = y;
    s.r = r;
    s.color = color;
    s.t = 0;
  }
  function spray(x: number, y: number, count: number, power: number): void {
    if (calm()) return;
    for (let i = 0; i < count; i++) {
      const p = chips[nextChip++ % CHIPS]!;
      const a = Math.random() * TAU;
      const v = power * (0.35 + Math.random() * 0.8);
      p.x = x;
      p.y = y;
      p.vx = Math.cos(a) * v;
      p.vy = Math.sin(a) * v - power * 0.35;
      p.a = a;
      p.va = (Math.random() - 0.5) * 16;
      p.s = side * (0.009 + Math.random() * 0.017);
      p.t = 0;
      p.life = 0.5 + Math.random() * 0.5;
      p.pic = i % 4;
    }
  }

  /** A picture by its middle, turned; the caller puts the transform back. */
  function turned(img: HTMLCanvasElement, x: number, y: number, ww: number, hh: number, a: number): void {
    const cos = Math.cos(a) * dpr;
    const sin = Math.sin(a) * dpr;
    c.setTransform(cos, sin, -sin, cos, x * dpr, y * dpr);
    c.drawImage(img, -ww / 2, -hh / 2, ww, hh);
  }
  const straight = (): void => c.setTransform(dpr, 0, 0, dpr, 0, 0);

  /** What is in the air here, thicker as the fight goes on. */
  function drawAir(dt: number, view: FightView | null): void {
    if (!air) return;
    const many = view ? 12 + view.phase * 8 : 16;
    const tilt = place.weather === 'streak' ? Math.atan2(place.vy, place.vx) : 0;
    const ratio = air.height / air.width;
    const fight = view ? 0.62 : 0.9;
    c.globalCompositeOperation = place.shines ? 'lighter' : 'source-over';
    for (let i = 0; i < many; i++) {
      const m = motes[i]!;
      m.x += ((place.vx * h) / w) * m.k * dt;
      m.y += place.vy * m.k * dt;
      if (m.x > 1.2) m.x -= 1.4;
      else if (m.x < -0.2) m.x += 1.4;
      if (m.y > 1.1) m.y -= 1.2;
      else if (m.y < -0.1) m.y += 1.2;
      const s = place.size * m.k;
      c.globalAlpha = fight * (place.shines ? 0.6 + 0.4 * Math.sin(time * 2.6 + i) : 0.92);
      turned(air, (m.x + Math.sin(time * 0.9 + i) * place.sway) * w, m.y * h, s, s * ratio, place.spin ? time * place.spin * (i % 2 ? 1 : -1) + i : tilt);
    }
    straight();
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
  }

  /** What the fight has done to its body: holes, cracks and the light in them. Moves with the body. */
  function drawBody(dt: number, still: boolean): void {
    const cos = Math.cos(turn) * dpr;
    const sin = Math.sin(turn) * dpr;
    c.setTransform(cos, sin, -sin, cos, (px + side * 0.5 + leanX) * dpr, (py + side * FEET + leanY) * dpr);
    const beat = still ? 0.5 : 0.5 + 0.5 * Math.sin(time * 5);
    for (let i = 0; i < gone && i < loose.length; i++) {
      const l = loose[i]!;
      const s = LOOSE_SIZE * side;
      const x = (l.u - 0.5) * side;
      const y = (l.v - FEET) * side;
      c.drawImage(l.hole, x - s / 2, y - s / 2, s, s);
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = 0.24 + beat * 0.26;
      c.drawImage(glow, x - s / 2, y - s / 2, s, s);
      c.globalCompositeOperation = 'source-over';
      c.globalAlpha = 1;
    }
    for (const n of wounds) {
      if (!n.on) continue;
      n.t += dt;
      const s = side * 0.4;
      const x = (n.u - 0.5) * side;
      const y = (n.v - FEET) * side;
      const hot = Math.max(0, 1 - n.t * 1.6);
      c.globalAlpha = 0.92;
      c.drawImage(wound[n.pic]!, x - s / 2, y - s / 2, s, s);
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = 0.14 + beat * 0.12 + hot * 0.7;
      c.drawImage(glow, x - s * 0.45, y - s * 0.45, s * 0.9, s * 0.9);
      c.globalCompositeOperation = 'source-over';
    }
    if (eyes > 0.01) {
      c.globalCompositeOperation = 'lighter';
      for (const [u, v] of place.eyes) {
        const x = (u - 0.5) * side;
        const y = (v - FEET) * side;
        const s = side * (0.11 + 0.05 * eyes);
        c.globalAlpha = Math.min(1, eyes);
        c.drawImage(glow, x - s * 0.8, y - s * 0.55, s * 1.6, s * 1.1);
        c.drawImage(white, x - s * 0.3, y - s * 0.22, s * 0.6, s * 0.44);
      }
      c.globalCompositeOperation = 'source-over';
    }
    c.globalAlpha = 1;
    straight();
    if (beams <= 0 || !ray) return;
    // light through every crack, just before it bursts
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = Math.min(1, beams * 1.2);
    for (let i = 0; i < wounds.length; i++) {
      const n = wounds[i]!;
      if (!n.on) continue;
      const x = px + leanX + n.u * side;
      const y = py + leanY + n.v * side;
      for (let k = 0; k < 2; k++) {
        const a = Math.atan2(n.v - 0.52, n.u - 0.5) + (k - 0.5) * 0.9 + Math.sin(time * 3 + i) * 0.16;
        const long = side * (0.12 + beams * (0.62 + 0.1 * (i % 3)));
        turned(ray, x + Math.cos(a) * long * 0.5, y + Math.sin(a) * long * 0.5, long, side * 0.13 * (0.6 + beams), a);
      }
    }
    straight();
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
  }

  function drawWord(key: WordKey, x: number, y: number, scale: number): void {
    const img = words[key];
    const ww = (img.width / dpr) * scale;
    const hh = (img.height / dpr) * scale;
    c.drawImage(img, x - ww / 2, y - hh / 2, ww, hh);
  }

  /** Arrowheads ahead of a spot that will drift. */
  function arrows(x: number, y: number, dx: number, dy: number, r: number): void {
    const a = Math.atan2(dy, dx);
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (let i = 0; i < 2; i++) {
      const at = r * (1.3 + i * 0.3 + ((time * 0.8) % 0.3));
      c.beginPath();
      c.moveTo(at - r * 0.12, -r * 0.2);
      c.lineTo(at + r * 0.06, 0);
      c.lineTo(at - r * 0.12, r * 0.2);
      c.strokeStyle = 'rgba(12, 8, 20, 0.8)';
      c.lineWidth = 7;
      c.stroke();
      c.strokeStyle = '#ffffff';
      c.lineWidth = 3;
      c.stroke();
    }
    c.restore();
  }

  function drawFight(view: FightView): void {
    const r = SPOT_RADIUS * side;
    for (const s of view.next) {
      const x = px + s.x * side;
      const y = py + s.y * side;
      const near = Math.max(0.25, 1 - s.opensIn / 1.5);
      const trap = s.kind === 'decoy';
      const beat = calm() ? 1 : 0.85 + 0.15 * Math.sin(time * 9);
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = near * beat;
      c.drawImage(trap ? red : glow, x - r * 1.6, y - r * 1.6, r * 3.2, r * 3.2);
      c.globalCompositeOperation = 'source-over';
      if (trap) {
        c.globalAlpha = 1;
        drawSpot(c, x, y, r, 0, 'decoy', look.hue, red, white, time);
        continue;
      }
      c.globalAlpha = near;
      c.beginPath();
      c.arc(x, y, r * (1.3 - 0.3 * near), 0, TAU);
      c.strokeStyle = 'rgba(12, 8, 20, 0.7)';
      c.lineWidth = 7;
      c.stroke();
      c.strokeStyle = look.hue;
      c.lineWidth = 3;
      c.stroke();
      c.globalAlpha = 1;
      if (s.dx || s.dy) arrows(x, y, s.dx, s.dy, r);
    }
    // the most urgent ring on top
    for (let i = view.spots.length - 1; i >= 0; i--) {
      const s = view.spots[i]!;
      const x = px + s.x * side;
      const y = py + s.y * side;
      if (s.dx || s.dy) arrows(x, y, s.dx, s.dy, r);
      drawSpot(c, x, y, r, s.ring, s.kind, look.hue, s.kind === 'decoy' ? red : glow, white, time);
    }
  }

  return {
    canvas,
    setTitan(t) {
      if (t === tier) return;
      tier = t;
      look = lookOf(t);
      place = placeOf(t);
      glow = soft(look.hue);
      rays = sunburst(look.hue);
      air = bakeWeather(place);
      wound = [bakeWound(look.hue, t), bakeWound(look.hue, t + 20), bakeWound(look.hue, t + 40)];
      flare = bakeFlare(look.hue);
      ray = bakeRay(look.hue);
      dust = bakeDust(place.floor[0]);
      shards = look.chips.map(shard);
      crystals = [look.hue, look.chips[0], look.hue, look.chips[1], look.light].map(bakeCrystal);
      loose = [];
    },
    setBody(img) {
      if (!loose.length) loose = cutLoose(tier, look, img);
    },
    lean(x, y, a) {
      leanX = x;
      leanY = y;
      turn = a;
    },
    setGlow(e, b) {
      eyes = e;
      beams = b;
    },
    stomp(power) {
      if (calm()) return;
      const y = py + side * 0.96;
      for (let i = 0; i < 6; i++) {
        const p = puffs[nextPuff++ % puffs.length]!;
        const dir = i % 2 ? 1 : -1;
        p.x = px + side * (0.5 + dir * (0.1 + i * 0.045));
        p.y = y + (i % 3) * side * 0.012;
        p.vx = dir * side * (0.28 + i * 0.07) * power;
        p.s = side * (0.13 + (i % 3) * 0.05) * (0.7 + power * 0.5);
        p.t = 0;
      }
    },
    shed(phase) {
      const from = gone;
      gone = Math.min(6, phase * 3);
      if (calm()) return;
      for (let i = from; i < gone && i < loose.length; i++) {
        const l = loose[i]!;
        const p = pieces[i]!;
        p.of = i;
        p.x = px + l.u * side;
        p.y = py + l.v * side;
        const out = Math.atan2(l.v - 0.6, l.u - 0.5);
        p.vx = Math.cos(out) * side * (0.75 + (i % 3) * 0.12);
        p.vy = Math.sin(out) * side * 0.5 - side * (0.75 + (i % 2) * 0.2);
        p.a = 0;
        p.va = (i % 2 ? 1 : -1) * (3 + i);
        p.t = 0;
        spray(p.x, p.y, 7, side * 0.7);
        shock(p.x, p.y, side * 0.17, look.hue);
      }
    },
    burst(u, v) {
      const x = px + u * side;
      const y = py + v * side;
      spray(x, y, 60, side * 1.5);
      shock(x, y, side * 0.42, '#ffffff');
      shock(x, y, side * 0.66, look.hue);
      shock(x, y, side * 0.95, look.light);
      if (calm()) return;
      for (let i = 0; i < GEMS; i++) {
        const p = gems[nextGem++ % GEMS]!;
        const a = (i / GEMS) * TAU + Math.random() * 0.3;
        const far = side * (0.45 + Math.random() * 1.25);
        p.x = x + Math.cos(a) * side * 0.12;
        p.y = y + Math.sin(a) * side * 0.12;
        p.vx = Math.cos(a) * far;
        p.vy = Math.sin(a) * far - side * 0.75;
        p.a = a;
        p.va = (Math.random() - 0.5) * 11;
        p.s = side * (0.05 + Math.random() * 0.085);
        p.t = 0;
        p.life = 1.5 + Math.random() * 0.8;
        p.pic = i % 5;
      }
    },
    resize(width, height) {
      w = width;
      h = height;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      const bw = Math.round(w * dpr);
      const bh = Math.round(h * dpr);
      if (canvas.width !== bw || canvas.height !== bh) {
        canvas.width = bw;
        canvas.height = bh;
      }
    },
    place(x, y, s) {
      px = x;
      py = y;
      if (s !== side) side = s;
    },
    aim(x, y) {
      barX = x;
      barY = y;
      makeWords();
    },
    hit(x, y, grade, kind, damage, hammer, heat) {
      const sx = px + x * side;
      const sy = py + y * side;
      const r = SPOT_RADIUS * side;
      const trap = kind === 'decoy';
      const best = grade === 'PERFECT';
      say(trap ? 'TRAP' : grade, sx, sy - r * 1.25);
      strike.x = sx;
      strike.y = sy;
      strike.t = 0;
      strike.left = x < 0.5;
      strike.img = hammer;
      shock(sx, sy, r * (best ? 2.5 : 1.7), trap ? '#ff4433' : best ? '#ffffff' : look.hue);
      if (best) shock(sx, sy, r * 1.7, look.hue);
      if (trap) return;
      const solid = grade !== 'GLANCE';
      spray(sx, sy, best ? 20 + heat * 3 : solid ? 12 + heat : 4, side * (best ? 1.05 + heat * 0.06 : solid ? 0.75 : 0.45));
      if (solid) {
        const f = flares[nextFlare++ % flares.length]!;
        f.x = sx;
        f.y = sy;
        f.r = side * (best ? 0.7 + heat * 0.06 : 0.36);
        f.t = 0;
        // the same place again only makes its cracks glow afresh
        let n = wounds.find((o) => o.on && Math.hypot(o.u - x, o.v - y) < 0.07);
        if (!n) {
          n = wounds[nextWound++ % wounds.length]!;
          n.u = x;
          n.v = y;
          n.pic = nextWound % 3;
          n.on = true;
        }
        n.t = 0;
      }
      const d = dmg[nextDmg++ % dmg.length]!;
      d.key = `d${Math.min(3, Math.max(1, damage))}` as WordKey;
      d.x = sx;
      d.y = sy;
      d.t = 0;
    },
    missed(x, y) {
      say('MISS', px + x * side, py + y * side);
    },
    ripple(x, y) {
      shock(x, y, 24, 'rgba(255,255,255,0.7)');
    },
    setHeart(on) {
      heart = on;
      heartAge = 0;
    },
    lesson(g, lw, lh, rank, t) {
      const r = lh * 0.235;
      const cycle = 1.7;
      const k = (t % cycle) / cycle;
      // closes to just inside the edge, is tapped there, and starts over
      const ring = Math.max(0.98, 2.1 - k * 1.7);
      const tapped = k > 0.66;
      g.clearRect(0, 0, lw, lh);
      const move = rank === 3 ? (k - 0.35) * lw * 0.3 : 0;
      const x = (rank === 2 ? lw * 0.3 : lw / 2) + move;
      const y = lh / 2;
      const size = rank === 2 ? r * 0.72 : r;
      drawSpot(g, x, y, size, ring, 'weak', look.hue, glow, white, t);
      if (rank === 2) drawSpot(g, lw * 0.73, y, size, Math.max(0.6, 2.1 - k * 1.5), 'decoy', look.hue, red, white, t);
      if (!tapped) return;
      const p = Math.min(1, (k - 0.66) / 0.26);
      g.globalAlpha = 1 - p;
      g.beginPath();
      g.arc(x, y, size * (1 + p * 1.1), 0, TAU);
      g.strokeStyle = '#7dff9c';
      g.lineWidth = 4;
      g.stroke();
      g.globalAlpha = 1;
    },
    clear() {
      for (const list of [said, dmg, shocks, chips, flares, puffs, pieces, gems]) for (const e of list) e.t = 9;
      for (const n of wounds) n.on = false;
      strike.t = 9;
      heart = false;
      gone = 0;
      eyes = beams = 0;
    },
    draw(dt, view, landed) {
      time += dt;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, w, h);
      const still = calm();

      if (!still) drawAir(dt, view);
      if (!heart) drawBody(dt, still);

      if (heart && rays) {
        heartAge += dt;
        const x = px + look.heart[0] * side;
        const y = py + look.heart[1] * side;
        const grow = Math.min(1, heartAge * 2.4);
        const s = side * 1.15 * grow * (still ? 1 : 1 + 0.04 * Math.sin(time * 5));
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = 0.62;
        c.translate(x, y);
        c.rotate(still ? 0 : time * 0.35);
        c.drawImage(rays, -s / 2, -s / 2, s, s);
        c.restore();
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = 0.22;
        c.drawImage(glow, x - s * 0.3, y - s * 0.3, s * 0.6, s * 0.6);
        c.globalCompositeOperation = 'source-over';
        c.globalAlpha = 1;
      }

      if (dust) {
        for (const p of puffs) {
          if (p.t >= DUST_LIFE) continue;
          p.t += dt;
          const k = Math.min(1, p.t / DUST_LIFE);
          p.x += p.vx * dt * (1 - k);
          const s = p.s * (0.6 + 1.5 * k);
          c.globalAlpha = (1 - k) * 0.85;
          c.drawImage(dust, p.x - s / 2, p.y - s * 0.62, s, s * 0.8);
        }
        c.globalAlpha = 1;
      }

      if (view && !view.done) drawFight(view);

      for (const s of shocks) {
        if (s.t >= SHOCK_LIFE) continue;
        s.t += dt;
        const p = Math.min(1, s.t / SHOCK_LIFE);
        const out = 1 - (1 - p) * (1 - p);
        c.globalAlpha = 1 - p;
        c.beginPath();
        c.arc(s.x, s.y, s.r * (0.35 + 0.65 * out), 0, TAU);
        c.strokeStyle = s.color;
        c.lineWidth = Math.max(1, s.r * 0.13 * (1 - p));
        c.stroke();
      }
      if (flare) {
        c.globalCompositeOperation = 'lighter';
        for (const f of flares) {
          if (f.t >= FLARE_LIFE) continue;
          f.t += dt;
          const p = Math.min(1, f.t / FLARE_LIFE);
          const s = f.r * (0.55 + 0.45 * Math.min(1, p * 4)) * (1 - p * 0.35);
          c.globalAlpha = still ? (1 - p) * 0.6 : 1 - p * p;
          turned(flare, f.x, f.y, s, s, p * 0.4);
        }
        straight();
        c.globalCompositeOperation = 'source-over';
      }
      for (const p of chips) {
        if (p.t >= p.life) continue;
        p.t += dt;
        p.vy += side * 3 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.a += p.va * dt;
        c.globalAlpha = Math.max(0, Math.min(1, (p.life - p.t) * 4));
        const s = p.s * 3;
        turned(shards[p.pic]!, p.x, p.y, s, s, p.a);
      }
      for (const p of pieces) {
        if (p.t >= PIECE_LIFE) continue;
        p.t += dt;
        p.vy += side * 2.4 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.a += p.va * dt;
        c.globalAlpha = Math.max(0, Math.min(1, (PIECE_LIFE - p.t) * 3));
        const s = LOOSE_SIZE * side * 1.12;
        const l = loose[p.of];
        if (l) turned(l.piece, p.x, p.y, s, s, p.a);
      }
      const ground = py + side * 0.97;
      for (const p of gems) {
        if (p.t >= p.life) continue;
        p.t += dt;
        p.vy += side * 2.5 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.a += p.va * dt;
        if (p.y > ground && p.vy > 0) {
          p.y = ground;
          p.vy *= -0.4;
          p.vx *= 0.62;
          p.va *= 0.5;
        }
        c.globalAlpha = Math.max(0, Math.min(1, (p.life - p.t) * 2.6));
        turned(crystals[p.pic]!, p.x, p.y, p.s, p.s, p.a);
      }
      straight();
      c.globalAlpha = 1;

      if (strike.t < HAMMER_LIFE) {
        const p = strike.t / HAMMER_LIFE;
        strike.t += dt;
        const img = strike.img;
        if (img) {
          // it lands with the tap and springs back: the hand is the one on the glass
          const len = side * 0.42;
          const dir = strike.left ? -1 : 1;
          const back = still ? 0 : p * p * 0.7;
          c.save();
          c.globalAlpha = p < 0.55 ? 1 : (1 - p) / 0.45;
          c.translate(strike.x, strike.y);
          c.scale(dir, 1);
          c.rotate(-0.5 + back);
          // the striking face of every hammer picture is a fifth in from its left edge
          const tall = (len * img.naturalHeight) / img.naturalWidth;
          c.drawImage(img, -len * 0.2 + back * len * 0.2, -tall * 0.36, len, tall);
          c.restore();
        }
      }
      for (const d of dmg) {
        if (d.t >= DMG_LIFE) continue;
        d.t += dt;
        const p = Math.min(1, d.t / DMG_LIFE);
        const e = p * p;
        if (p >= 1) landed();
        drawWord(d.key, d.x + (barX - d.x) * e, d.y + (barY - d.y) * e - Math.sin(p * Math.PI) * 26, 1.15 - 0.35 * p);
      }
      for (const s of said) {
        if (s.t >= WORD_LIFE) continue;
        s.t += dt;
        const p = s.t / WORD_LIFE;
        const pop = still ? 1 : p < 0.16 ? 0.6 + p * 3.6 : 1.176 - Math.min(0.176, (p - 0.16) * 1.4);
        c.globalAlpha = Math.max(0, Math.min(1, (1 - p) * 4));
        drawWord(s.key, s.x, s.y - p * 20, pop);
      }
      c.globalAlpha = 1;
    },
  };
}

/** Stands in for a Titan whose picture is missing or late: a boulder of its place, with eyes. */
export function drawBoulder(c: Ctx, size: number, def: TitanDef, state: 'idle' | 'hurt' | 'broken'): void {
  const look = lookOf(def.tier);
  const s = size;
  c.clearRect(0, 0, s, s);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.beginPath();
  const rim = (i: number): Point => {
    const a = (i / 11) * TAU;
    const r = s * (0.44 + 0.03 * Math.sin((i % 11) * 2.7 + def.tier * 1.9));
    return [s * 0.5 + Math.cos(a) * r, s * 0.52 + Math.sin(a) * r * 0.95];
  };
  // through the middles of its corners, so every corner is worn round
  for (let i = 0; i < 11; i++) {
    const [ax, ay] = rim(i);
    const [bx, by] = rim(i + 1);
    const [dx, dy] = rim(i + 2);
    if (i === 0) c.moveTo((ax + bx) / 2, (ay + by) / 2);
    c.quadraticCurveTo(bx, by, (bx + dx) / 2, (by + dy) / 2);
  }
  c.closePath();
  const g = c.createRadialGradient(s * 0.36, s * 0.26, s * 0.04, s * 0.5, s * 0.5, s * 0.56);
  g.addColorStop(0, look.chips[3]);
  g.addColorStop(0.45, look.chips[0]);
  g.addColorStop(1, '#241a26');
  c.fillStyle = g;
  c.strokeStyle = INK;
  c.lineWidth = s * 0.02;
  c.fill();
  c.stroke();
  // flat faces catching the light
  c.save();
  c.clip();
  for (let i = 0; i < 11; i++) {
    const [ax, ay] = rim(i);
    const [bx, by] = rim(i + 1);
    c.beginPath();
    c.moveTo(ax, ay);
    c.lineTo(bx, by);
    c.lineTo(s * 0.5 + (bx - s * 0.5) * 0.6, s * 0.5 + (by - s * 0.5) * 0.6);
    c.lineTo(s * 0.5 + (ax - s * 0.5) * 0.66, s * 0.5 + (ay - s * 0.5) * 0.66);
    c.closePath();
    c.fillStyle = by < s * 0.45 ? `rgba(255, 255, 255, ${i % 2 ? 0.2 : 0.09})` : `rgba(10, 4, 16, ${i % 2 ? 0.28 : 0.12})`;
    c.fill();
  }
  c.restore();
  if (state !== 'idle') {
    c.strokeStyle = look.hue;
    c.lineWidth = s * 0.008;
    for (const [x, y] of def.anchors) {
      c.beginPath();
      c.moveTo(x * s, y * s);
      c.lineTo((x + 0.09) * s, (y + 0.05) * s);
      c.lineTo((x + 0.1) * s, (y + 0.12) * s);
      c.stroke();
    }
  }
  // the eyes go where they are clear of every spot
  const fx = 0.5;
  let fy = 0.5;
  let room = 0;
  for (let y = 0.3; y < 0.74; y += 0.02) {
    const free = Math.min(...def.anchors.map(([ax, ay]) => Math.min(Math.hypot(ax - fx - 0.1, ay - y), Math.hypot(ax - fx + 0.1, ay - y))));
    if (free > room) [room, fy] = [free, y];
  }
  for (const dir of [-1, 1]) {
    const x = s * (fx + dir * 0.1);
    const y = s * fy;
    c.strokeStyle = INK;
    c.lineWidth = s * 0.014;
    if (state === 'idle') {
      c.beginPath();
      c.arc(x, y, s * 0.05, 0, TAU);
      c.fillStyle = '#fffdf2';
      c.fill();
      c.stroke();
      c.beginPath();
      c.arc(x - dir * s * 0.008, y, s * 0.022, 0, TAU);
      c.fillStyle = INK;
      c.fill();
    } else {
      c.beginPath();
      c.moveTo(x + dir * s * 0.04, y - s * 0.035);
      c.lineTo(x - dir * s * 0.035, y);
      c.lineTo(x + dir * s * 0.04, y + s * 0.035);
      c.stroke();
    }
  }
  for (const [x, y] of def.anchors) {
    c.beginPath();
    c.arc(x * s, y * s, s * 0.05, 0, TAU);
    c.fillStyle = state === 'broken' ? '#2a2430' : look.hue;
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = s * 0.024;
    c.stroke();
    c.strokeStyle = '#d99a2b';
    c.lineWidth = s * 0.012;
    c.stroke();
    if (state === 'broken') continue;
    c.beginPath();
    c.moveTo(x * s - s * 0.03, y * s);
    c.lineTo(x * s, y * s - s * 0.034);
    c.lineTo(x * s + s * 0.03, y * s);
    c.closePath();
    c.fillStyle = 'rgba(255, 255, 255, 0.65)';
    c.fill();
  }
  if (state !== 'broken') return;
  const x = look.heart[0] * s;
  const y = look.heart[1] * s;
  const k = s * 0.09;
  c.beginPath();
  c.moveTo(x, y + k);
  c.bezierCurveTo(x - k * 1.7, y - k * 0.1, x - k * 0.9, y - k * 1.4, x, y - k * 0.45);
  c.bezierCurveTo(x + k * 0.9, y - k * 1.4, x + k * 1.7, y - k * 0.1, x, y + k);
  c.fillStyle = look.hue;
  c.strokeStyle = '#ffffff';
  c.lineWidth = s * 0.012;
  c.fill();
  c.stroke();
}
