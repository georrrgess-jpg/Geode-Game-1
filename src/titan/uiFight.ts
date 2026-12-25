/**
 * What moves over the Titan's picture: spots and their rings, hammer hits, chips, words and light, on
 * one canvas over the whole screen. Every effect lives in a fixed pool and every soft light is a
 * picture made ahead of time, so a frame allocates nothing.
 */
import { displayFont, INK } from '../shared/theme';
import { GOOD_BAND, PERFECT_BAND, RING_START, SPOT_RADIUS } from './data';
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
  PERFECT: ['Perfect!', '#7dff9c'], GOOD: ['Good', '#ffd23f'], GLANCE: ['Glance', '#dfe5ea'],
  MISS: ['Missed', '#ffb09a'], TRAP: ['Trap!', '#ff6a5e'],
  d1: ['-1', '#fff4dc'], d2: ['-2', '#ffd23f'], d3: ['-3', '#8dffa8'],
} as const;
type WordKey = keyof typeof WORDS;
const WORD_LIFE = 0.75;
const DMG_LIFE = 0.42;
const SHOCK_LIFE = 0.4;
const HAMMER_LIFE = 0.26;
const CHIPS = 84;
const MOTES = 18;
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
  /** Where the picture is this frame, in screen pixels. */
  place(x: number, y: number, side: number): void;
  /** Where damage numbers fly to. */
  aim(x: number, y: number): void;
  hit(x: number, y: number, grade: SpotGrade, kind: SpotKind, damage: number, hammer: HTMLImageElement | null): void;
  missed(x: number, y: number): void;
  ripple(x: number, y: number): void;
  /** A shower of chips and rings from a point of the picture. */
  blast(u: number, v: number, count: number, power: number): void;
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
  const words = {} as Record<WordKey, HTMLCanvasElement>;
  let wordsFor = 0;

  const said = Array.from({ length: 6 }, () => ({ key: 'GOOD' as WordKey, x: 0, y: 0, t: 9 }));
  const dmg = Array.from({ length: 5 }, () => ({ key: 'd1' as WordKey, x: 0, y: 0, t: 9 }));
  const shocks = Array.from({ length: 8 }, () => ({ x: 0, y: 0, t: 9, r: 0, color: '#fff' }));
  const chips = Array.from({ length: CHIPS }, () => ({ x: 0, y: 0, vx: 0, vy: 0, a: 0, va: 0, s: 0, t: 9, life: 1, color: '#fff' }));
  const motes = Array.from({ length: MOTES }, (_, i) => ({ x: ((i * 61) % 97) / 97, y: ((i * 37) % 89) / 89, v: 0.02 + (i % 5) * 0.012, s: 3 + (i % 4) * 2 }));
  const strike = { x: 0, y: 0, t: 9, left: false, img: null as HTMLImageElement | null };
  let nextSaid = 0;
  let nextDmg = 0;
  let nextShock = 0;
  let nextChip = 0;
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
      g.fillStyle = color;
      g.fillText(text, edge, el.height * 0.48);
      words[k] = el;
    }
  }

  function say(key: WordKey, x: number, y: number): void {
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
      p.color = look.chips[i % 4]!;
    }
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
      glow = soft(look.hue);
      rays = sunburst(look.hue);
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
    hit(x, y, grade, kind, damage, hammer) {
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
      spray(sx, sy, best ? 22 : grade === 'GOOD' ? 13 : 6, side * (best ? 1.05 : 0.75));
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
    blast(u, v, count, power) {
      const x = px + u * side;
      const y = py + v * side;
      spray(x, y, count, side * power);
      shock(x, y, side * 0.42, '#ffffff');
      shock(x, y, side * 0.62, look.hue);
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
      for (const list of [said, dmg, shocks, chips]) for (const e of list) e.t = 9;
      strike.t = 9;
      heart = false;
    },
    draw(dt, view, landed) {
      time += dt;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, w, h);
      const still = calm();

      // embers and dust in the air, thicker as the fight goes on
      c.globalCompositeOperation = 'lighter';
      const many = view ? 8 + view.phase * 5 : 10;
      for (let i = 0; i < many && !still; i++) {
        const m = motes[i]!;
        m.y -= m.v * dt * (tier === 6 ? 2.4 : 1);
        if (m.y < -0.05) m.y = 1.05;
        c.globalAlpha = 0.5 + 0.4 * Math.sin(time * 2 + i);
        c.drawImage(glow, (m.x + Math.sin(time * 0.6 + i) * 0.02) * w, m.y * h, m.s * 2.4, m.s * 2.4);
      }
      c.globalCompositeOperation = 'source-over';
      c.globalAlpha = 1;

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
      for (const p of chips) {
        if (p.t >= p.life) continue;
        p.t += dt;
        p.vy += side * 3 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.a += p.va * dt;
        const s = p.s;
        const cos = Math.cos(p.a) * s;
        const sin = Math.sin(p.a) * s;
        c.globalAlpha = Math.max(0, Math.min(1, (p.life - p.t) * 4));
        c.beginPath();
        c.moveTo(p.x + cos * 1.3, p.y + sin * 1.3);
        c.lineTo(p.x - sin, p.y + cos);
        c.lineTo(p.x - cos, p.y - sin);
        c.lineTo(p.x + sin * 0.8, p.y - cos * 0.8);
        c.closePath();
        c.strokeStyle = INK;
        c.lineWidth = 2.5;
        c.stroke();
        c.fillStyle = p.color;
        c.fill();
      }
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
