/**
 * What makes each rank's break its own event: the colour the whole room turns, the crystal
 * spikes that erupt round the stone, lightning, and for Mythic a beam from above. Big things are
 * cut once into small sprites and the rest are thin strokes, so a great find costs no more to
 * draw than a plain one.
 */
import type { Stage } from '../shared/layout';
import { INK, RARITY_COLOR } from '../shared/theme';
import { clamp, easeOutBack, easeOutCubic, hash, sparkle, TAU, type Ctx } from './fxMath';
import type { Reveal } from './fxReveal';
import { makeCanvas } from './geodeUtil';

export type Grade = 'COMMON' | 'RARE' | 'EPIC' | 'MYTHIC' | 'GOLDEN';

export const gradeOf = (r: Reveal): Grade => (r.golden || r.radiant ? 'GOLDEN' : r.rarity);

const sprites = new Map<string, HTMLCanvasElement>();

function sprite(key: string, w: number, h: number, paint: (c: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  let s = sprites.get(key);
  if (!s) {
    s = makeCanvas(w, h);
    paint(s.getContext('2d')!);
    sprites.set(key, s);
  }
  return s;
}

interface Room {
  stops: ReadonlyArray<readonly [number, string]>;
  rays: number;
  ray: readonly string[];
  strength: number;
}

const ROOMS: Record<Exclude<Grade, 'COMMON'>, Room> = {
  RARE: {
    stops: [[0, 'rgba(90,200,255,0.05)'], [0.2, 'rgba(30,120,215,0.42)'], [0.5, 'rgba(8,42,112,0.92)'], [1, 'rgba(3,14,52,1)']],
    rays: 8, ray: ['110,205,255'], strength: 0.2,
  },
  EPIC: {
    // deep navy: the rays are the crystal's own colour (see roomSprite)
    stops: [[0, 'rgba(120,160,230,0.1)'], [0.2, 'rgba(26,52,112,0.66)'], [0.5, 'rgba(8,20,56,0.95)'], [1, 'rgba(3,8,28,1)']],
    rays: 12, ray: [], strength: 0.5,
  },
  MYTHIC: {
    stops: [[0, 'rgba(255,230,140,0.28)'], [0.13, 'rgba(190,60,8,0.74)'], [0.27, 'rgba(84,4,30,0.96)'], [0.55, 'rgba(26,0,14,1)'], [1, 'rgba(14,0,8,1)']],
    rays: 16, ray: ['255,214,70', '255,160,20', '255,214,70', '255,80,180'], strength: 0.6,
  },
  GOLDEN: {
    stops: [[0, 'rgba(255,240,170,0.2)'], [0.2, 'rgba(214,142,10,0.6)'], [0.5, 'rgba(92,52,4,0.92)'], [1, 'rgba(40,20,2,1)']],
    rays: 14, ray: ['255,226,110'], strength: 0.55,
  },
};

/** How strongly the room takes the find's colour: a clear step for every rank. */
export const ROOM_ALPHA: Record<Grade, number> = { COMMON: 0.3, RARE: 0.74, EPIC: 0.84, MYTHIC: 0.93, GOLDEN: 0.82 };

/** The room for a rank: coloured night with its own fan of rays baked in (one blit for both). */
export function roomSprite(grade: Exclude<Grade, 'COMMON'>, own: string): HTMLCanvasElement {
  const n = parseInt(own.slice(1), 16);
  const light = `${n >> 16},${(n >> 8) & 255},${n & 255}`;
  return sprite(grade === 'EPIC' ? `room-${grade}-${own}` : `room-${grade}`, 256, 256, (c) => {
    const room = ROOMS[grade];
    const g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
    for (const [at, col] of room.stops) g.addColorStop(at, col);
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 256);
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < room.rays; i++) {
      const col = room.ray[i % room.ray.length] ?? light;
      const fan = c.createRadialGradient(128, 128, 10, 128, 128, 120);
      fan.addColorStop(0, `rgba(${col},${room.strength})`);
      fan.addColorStop(0.55, `rgba(${col},${room.strength * 0.55})`);
      fan.addColorStop(1, `rgba(${col},0)`);
      c.fillStyle = fan;
      const a = (i / room.rays) * TAU;
      const half = (Math.PI / room.rays) * (i % 2 ? 0.34 : 0.56);
      c.beginPath();
      c.moveTo(128, 128);
      c.arc(128, 128, 126, a - half, a + half);
      c.closePath();
      c.fill();
    }
  });
}

const shade = (hex: string, to: number, k: number): string => {
  const n = parseInt(hex.slice(1), 16);
  const mix = (v: number): number => Math.round(v + (to - v) * k);
  return `rgb(${mix(n >> 16)},${mix((n >> 8) & 255)},${mix(n & 255)})`;
};

const SPIKE_W = 64;
const SPIKE_H = 160;

/** A cut crystal point standing on its base. */
function spikeSprite(color: string): HTMLCanvasElement {
  return sprite(`spike-${color}`, SPIKE_W, SPIKE_H, (c) => {
    const face = (pts: number[], fill: string): void => {
      c.beginPath();
      c.moveTo(pts[0]!, pts[1]!);
      for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i]!, pts[i + 1]!);
      c.closePath();
      c.fillStyle = fill;
      c.fill();
    };
    c.lineJoin = 'round';
    face([32, 4, 58, 46, 50, 156, 14, 156, 6, 46], color);
    face([32, 4, 6, 46, 14, 156, 24, 156, 22, 54], shade(color, 255, 0.5));
    face([32, 4, 58, 46, 50, 156, 40, 156, 42, 54], shade(color, 0, 0.34));
    face([32, 4, 22, 54, 42, 54], shade(color, 255, 0.72));
    c.strokeStyle = '#FFFFFF';
    c.lineWidth = 2.5;
    c.beginPath();
    c.moveTo(22, 56);
    c.lineTo(25, 148);
    c.stroke();
    c.strokeStyle = INK;
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(32, 4);
    for (const [x, y] of [[58, 46], [50, 156], [14, 156], [6, 46]] as const) c.lineTo(x, y);
    c.closePath();
    c.stroke();
    sparkle(c, 20, 40, 11, '#FFFFFF');
  });
}

// angles (degrees, -90 is straight up) and reach of the spikes for each rank
const FANS: Record<Grade, ReadonlyArray<readonly [number, number]>> = {
  COMMON: [],
  RARE: [[-142, 0.95], [-38, 0.95]],
  EPIC: [[-168, 1.15], [-139, 1.4], [-112, 1.2], [-68, 1.2], [-41, 1.4], [-12, 1.15]],
  MYTHIC: [[-180, 1.3], [-158, 1.65], [-136, 1.4], [-116, 1.8], [-90, 1.45], [-64, 1.8], [-44, 1.4], [-22, 1.65], [0, 1.3]],
  GOLDEN: [[-168, 1.15], [-139, 1.4], [-112, 1.2], [-68, 1.2], [-41, 1.4], [-12, 1.15]],
};

const GOLD = '#FFC52E';

/** Crystal erupting from round the stone as it gives: none for Common, a crown of them for Mythic. */
export function drawSpikes(ctx: Ctx, stage: Stage, r: Reveal, u: number, calm: boolean): void {
  const grade = gradeOf(r);
  const fan = FANS[grade];
  if (!fan.length || u <= 0) return;
  const { x, y } = stage.geode;
  const R = stage.geode.r;
  // pale cores on the coloured night: these have to read as solid crystal, not as more light
  const own = grade === 'MYTHIC' || grade === 'GOLDEN' ? GOLD : grade === 'EPIC' ? r.crystal.color : '#48BFFF';
  const second = grade === 'MYTHIC' ? '#FF4FB4' : grade === 'EPIC' ? r.crystal.color2 : '#A8ECFF';
  const looks = [spikeSprite(own), spikeSprite(second)];
  const fade = 1 - clamp((u - 0.95) / 0.3, 0, 1);
  if (fade <= 0) return;
  const base = ctx.globalAlpha;
  ctx.globalAlpha = base * fade;
  fan.forEach(([deg, reach], i) => {
    const grow = calm ? 1 : easeOutBack(clamp((u - 0.02 - Math.abs(i - (fan.length - 1) / 2) * 0.022) / 0.22, 0, 1), 2.2);
    if (grow <= 0) return;
    const a = (deg * Math.PI) / 180;
    const long = R * reach * grow;
    const wide = long * 0.36;
    ctx.save();
    ctx.translate(x + Math.cos(a) * R * 1.02, y + Math.sin(a) * R * 0.82);
    ctx.rotate(a + Math.PI / 2);
    ctx.drawImage(looks[i % 2]!, -wide / 2, -long, wide, long);
    ctx.restore();
  });
  ctx.globalAlpha = base;
}

const BOLT: Partial<Record<Grade, string>> = { EPIC: '#9FC4FF', MYTHIC: '#FFC52E', GOLDEN: '#FFD84A' };

/** Arcs of lightning crawling round the straining shell, and snapping once as it gives. */
export function drawBolts(ctx: Ctx, stage: Stage, r: Reveal, t: number, calm: boolean): void {
  const color = BOLT[gradeOf(r)];
  if (!color || calm || (r.from && t < r.hold * 0.5)) return;
  const u = t - r.hold;
  const power = u < 0 ? clamp(t / r.hold, 0, 1) : 1 - clamp(u / 0.4, 0, 1);
  if (power <= 0.05) return;
  const { x, y } = stage.geode;
  const R = stage.geode.r;
  const n = r.rarity === 'MYTHIC' ? 7 : 4;
  const tick = Math.floor(t * 16);
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const h = (j: number): number => hash(r.seed + tick * 7.3 + i * 13.1 + j * 2.7);
    let a = (i / n) * TAU + h(0) * 0.7;
    let d = R * 1.02;
    ctx.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.86);
    for (let j = 1; j <= 4; j++) {
      a += (h(j) - 0.5) * 0.46;
      d += R * (0.1 + h(j + 4) * 0.14) * power;
      ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.86);
    }
  }
  const base = ctx.globalAlpha;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.globalAlpha = base * power * 0.75;
  ctx.strokeStyle = color;
  ctx.lineWidth = R * 0.075;
  ctx.stroke();
  ctx.globalAlpha = base * power;
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = Math.max(1, R * 0.022);
  ctx.stroke();
  ctx.globalAlpha = base;
}

const beamSprite = (): HTMLCanvasElement => sprite('sky', 64, 8, (c) => {
  const g = c.createLinearGradient(0, 0, 64, 0);
  g.addColorStop(0, 'rgba(255,170,30,0)');
  g.addColorStop(0.3, 'rgba(255,190,50,0.55)');
  g.addColorStop(0.5, 'rgba(255,252,225,1)');
  g.addColorStop(0.7, 'rgba(255,190,50,0.55)');
  g.addColorStop(1, 'rgba(255,170,30,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 8);
});

/** Mythic only: a beam finds the rock from above while rings close in on it like a heartbeat. */
export function drawCalling(ctx: Ctx, stage: Stage, r: Reveal, t: number, calm: boolean): void {
  if (gradeOf(r) !== 'MYTHIC' || (r.from && t < r.hold * 0.5)) return;
  const { x, y } = stage.geode;
  const R = stage.geode.r;
  const u = t - r.hold;
  const k = clamp(t / r.hold, 0, 1);
  const after = clamp(u / 0.45, 0, 1);
  if (after < 1) {
    const w = R * (u < 0 ? 0.24 + 0.8 * k * k : 1.04 + 1.2 * easeOutCubic(after));
    const base = ctx.globalAlpha;
    ctx.globalAlpha = base * (u < 0 ? 0.35 + 0.6 * k : 0.95 * (1 - after));
    ctx.drawImage(beamSprite(), x - w / 2, stage.y, w, y + R * 0.6 - stage.y);
    ctx.globalAlpha = base;
  }
  if (u < 0 && !calm) {
    const base = ctx.globalAlpha;
    for (let i = 0; i < 3; i++) {
      const p = k * 3.4 - i;
      if (p <= 0 || p >= 1) continue;
      ctx.beginPath();
      ctx.arc(x, y, R * (2.3 - 1.35 * p), 0, TAU);
      ctx.globalAlpha = base * Math.sin(p * Math.PI);
      ctx.strokeStyle = i === 1 ? '#FF5FD0' : '#FFD454';
      ctx.lineWidth = 2 + R * 0.07 * p;
      ctx.stroke();
    }
    ctx.globalAlpha = base;
  }
}

const RAINBOW = ['#FF5D73', '#FFB020', '#FFE45C', '#4BE38A', '#4FB6FF', '#B36BFF'];
const frames = new Map<string, CanvasGradient>();

/** The frame the whole stage lights up with: a thin violet rim for Epic, a turning rainbow for Mythic. */
export function drawRankFrame(ctx: Ctx, stage: Stage, width: number, r: Reveal, u: number, calm: boolean): void {
  const grade = gradeOf(r);
  if (grade === 'COMMON' || grade === 'RARE' || u <= 0) return;
  const life = grade === 'MYTHIC' ? 1.1 : 0.6;
  const k = clamp(u / life, 0, 1);
  if (k >= 1) return;
  const base = ctx.globalAlpha;
  ctx.globalAlpha = base * (1 - k * k) * (calm ? 0.7 : 0.75 + 0.25 * Math.cos(u * 22));
  if (grade === 'MYTHIC') {
    const key = `${width}|${stage.y}|${stage.h}`;
    let g = frames.get(key);
    if (!g) {
      g = ctx.createLinearGradient(0, stage.y, width, stage.y + stage.h);
      RAINBOW.forEach((c, i) => g!.addColorStop(i / (RAINBOW.length - 1), c));
      frames.clear();
      frames.set(key, g);
    }
    ctx.strokeStyle = g;
  } else ctx.strokeStyle = grade === 'GOLDEN' ? GOLD : RARITY_COLOR.EPIC;
  const line = grade === 'MYTHIC' ? 9 : grade === 'EPIC' ? 3 : 6;
  ctx.lineWidth = line;
  ctx.strokeRect(line / 2, stage.y + line / 2, width - line, stage.h - line);
  ctx.globalAlpha = base;
}

/** Mythic only: gold leaf and stars raining from the top of the stage. */
export function drawGoldRain(ctx: Ctx, stage: Stage, width: number, r: Reveal, u: number, calm: boolean): void {
  if (gradeOf(r) !== 'MYTHIC' || calm || u <= 0.05) return;
  const R = stage.geode.r;
  const base = ctx.globalAlpha;
  for (let i = 0; i < 24; i++) {
    const t = u - 0.05 - hash(i * 3.3) * 0.25;
    if (t <= 0) continue;
    const px = hash(i * 7.7 + r.seed) * width + Math.sin(t * 5 + i) * R * 0.1;
    const py = stage.y + t * stage.h * (0.55 + hash(i * 1.9) * 0.45);
    if (py > stage.y + stage.h) continue;
    ctx.globalAlpha = base * clamp((1.2 - u) * 3, 0, 1);
    sparkle(ctx, px, py, R * (0.05 + hash(i * 5.1) * 0.07) * (0.6 + 0.4 * Math.abs(Math.sin(t * 9 + i))),
      i % 4 ? '#FFD454' : '#FFF6D0');
  }
  ctx.globalAlpha = base;
}
