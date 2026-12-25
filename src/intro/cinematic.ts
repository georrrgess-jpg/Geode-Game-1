/**
 * One continuous picture: the dusk behind "tap to begin", the film and the living title screen
 * are all functions of the same clock, so each flows straight into the next.
 *
 * The story, in connected shots:
 *   1. dusk on the mountain, the lit workshop below; something glints, and the camera flies to it
 *   2. (match cut on the glow) the little smith finds the geode and lifts it out of the earth
 *   3. the workshop opens around them, and the geode is set down on the bench
 *   4. the hammer, held high until the player lands the blows: each one lets more light out
 *   5. the geode parts, the logo climbs out of its light, and the room is the title screen
 */
import { sprite } from '../render/sprites';
import { displayFont } from '../shared/theme';
import type { Logo } from './logo';
import {
  blurred, canvasOf, clamp, drawDust, drawRays, easeIn, easeInOut, easeOut, easeOutBack, easeSine, glow, hash, lerp,
  plane, put, shaft, span, TAU, twinkle, type Cam, type Ctx, type TitleLayout,
} from './scene';

/** Story beats, in seconds of story time (the hit-stop freezes story time). */
export const BEAT = {
  glint: 0.75, push: 1.25, cut: 2.75,
  hop: 2.95, land: 3.45, lift: 3.85, held: 4.35,
  wipe: 4.75, wiped: 5.35,
  down: 5.45, thud: 5.8, arm: 5.95, raised: 6.4, hold: 6.55, slam: 7.2, impact: 7.5,
  logoIn: 8.15, lock: 9.15, open: 7.95, ui: 9.6, end: 10.5,
} as const;
export const HIT_STOP = 0.14;
export const RAW_END = BEAT.end + HIT_STOP;

/** Story time for a given real time. */
export const storyTime = (raw: number): number =>
  raw < BEAT.impact ? raw : raw < BEAT.impact + HIT_STOP ? BEAT.impact : raw - HIT_STOP;

export interface Picture {
  layout: TitleLayout;
  logo: Logo;
  dpr: number;
}

export interface Frame {
  /** Seconds since this overlay opened (never pauses; drives idle motion). */
  time: number;
  /** Story time, 0..BEAT.end; stays at the end while the menu is up. */
  u: number;
  /** The same for the camera and the cinema bars: they stay calm while the player hammers. */
  camU: number;
  /** Blows of the player's own that the geode has taken, and how long ago the last one landed. */
  blows: number;
  hit: number;
  /** Seconds the menu has been up (0 during the film). */
  menu: number;
  /** Seconds since the gate was tapped, or -1 while waiting for it. */
  started: number;
  /** Parallax offset, -1..1 each way. */
  tilt: { x: number; y: number };
  /** What on the title was last touched (0 the heart, 1 the smith), and how long ago. */
  flare: { index: number; age: number };
  calm: boolean;
}

// ---------- measurements of the renders (fractions of each picture) ----------

/** The boulder inside its render: share of the width it fills, and its middle's offset from the picture's. */
const ROCK = { fill: 0.715, dx: -0.003, dy: 0.1 };
const HALF = { fill: 0.58, dx: -0.05, dy: -0.016 };
/** Where the hammer sprite keeps its grip, and how far its face and head sit from it. */
const GRIP_Y = 134 / 160;
const HEAD_UP = 80 / 160;
const FACE_OUT = 46 / 160;
const HIT_ANGLE = -1.22;
/** The smith: raised hands and feet, down the sprite. */
const HANDS = 0.325;
const FEET = 0.915;
/** The raised hand nearer the stone, left of the sprite's middle. */
const HAND_DX = 0.228;
/** The window's clear opening inside its frame picture. */
const WIN = { left: 0.159, right: 0.841, top: 0.121, spring: 0.423, bottom: 0.887, sill: 0.93, aspect: 721 / 640 };
/** The clearing in the near slope, and where the cabin picture has its footing and chimney mouth. */
const CLEARING = { x: 0.346, y: 0.7 };
const CABIN = { units: 2.9 / 12, aspect: 379 / 440, footX: 0.483, footY: 0.84, chimneyX: 0.649, chimneyY: 0.112 };
/** The line things rest on, down the bench picture. */
const BENCH_REST = 0.35;
/** The hollow in the mound, down the ground picture. */
const MOUND = 0.43;

// ---------- painted once ----------

let skyArt: HTMLCanvasElement | null = null;
/** Dusk: deep teal overhead, rose and honey at the horizon. A one-pixel strip, stretched. */
function sky(): HTMLCanvasElement {
  if (skyArt) return skyArt;
  skyArt = canvasOf(4, 512);
  const c = skyArt.getContext('2d')!;
  const g = c.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#0b2038');
  g.addColorStop(0.2, '#154058');
  g.addColorStop(0.36, '#3d6472');
  g.addColorStop(0.47, '#a86a72');
  g.addColorStop(0.58, '#ee8a5e');
  g.addColorStop(0.68, '#ffbc6c');
  g.addColorStop(0.8, '#ffd692');
  g.addColorStop(1, '#f0a070');
  c.fillStyle = g;
  c.fillRect(0, 0, 4, 512);
  return skyArt;
}

let groveArt: HTMLCanvasElement | null = null;
/** The ridge picture sunk into evening shade: a nearer wood that closes the valley. */
function grove(): HTMLCanvasElement | null {
  if (groveArt) return groveArt;
  const img = sprite('intro/mtn-mid');
  if (!img) return null;
  const W = img.naturalWidth;
  const H = img.naturalHeight;
  // the wooded left of the ridge, then its mirror: no cleft, so only one thing shines
  const part = Math.floor(W * 0.42);
  groveArt = canvasOf(part * 2, H);
  const c = groveArt.getContext('2d')!;
  c.drawImage(img, 0, 0, part, H, 0, 0, part, H);
  c.translate(part * 2, 0);
  c.scale(-1, 1);
  c.drawImage(img, 0, 0, part, H, 0, 0, part, H);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'source-atop';
  c.fillStyle = 'rgba(12,26,30,0.56)';
  c.fillRect(0, 0, part * 2, H);
  return groveArt;
}

const fades = new Map<string, HTMLCanvasElement>();
/** A vertical wash from clear to `color`, painted once and stretched. */
function fade(color: string): HTMLCanvasElement {
  let c = fades.get(color);
  if (!c) {
    c = canvasOf(4, 128);
    const g2 = c.getContext('2d')!;
    const g = g2.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, `rgba(${color},0)`);
    g.addColorStop(1, `rgba(${color},1)`);
    g2.fillStyle = g;
    g2.fillRect(0, 0, 4, 128);
    fades.set(color, c);
  }
  return c;
}

function wash(ctx: Ctx, color: string, x: number, y: number, w: number, h: number, alpha = 1, upward = false): void {
  if (alpha <= 0.004 || h <= 0.5) return;
  ctx.save();
  ctx.globalAlpha *= clamp(alpha);
  if (upward) {
    ctx.translate(x, y + h);
    ctx.scale(1, -1);
    ctx.drawImage(fade(color), 0, 0, w, h);
  } else ctx.drawImage(fade(color), x, y, w, h);
  ctx.restore();
}

/** A layer of the landscape, `width` wide with its top at `top`, centred on cx. */
function layer(ctx: Ctx, img: CanvasImageSource | null, cx: number, top: number, width: number, height: number): void {
  if (img) ctx.drawImage(img, cx - width / 2, top, width, height);
}

// ---------- the landscape ----------

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Land {
  cx: number;
  far: { top: number; w: number; h: number };
  mid: { top: number; w: number; h: number };
  near: { x: number; top: number; w: number; h: number };
  glint: { x: number; y: number };
  cabin: Box;
  chimney: { x: number; y: number };
}

function landscapeOf(b: Box): Land {
  const tall = b.h >= b.w * 0.9;
  const cx = b.x + b.w / 2;
  const fw = clamp(b.h * 0.96, b.w * 1.1, b.w * 2.2);
  const farH = (fw * 392) / 960;
  const midH = (fw * 282) / 1024;
  const nw = fw * 1.05;
  const nearH = (nw * 273) / 1024;
  const far = { top: Math.max(b.y + b.h * 0.7 - farH, b.y + b.h * (tall ? 0.34 : 0.21) - farH * 0.12), w: fw, h: farH };
  const mid = { top: b.y + b.h * (tall ? 0.62 : 0.66) - midH * 0.46, w: fw, h: midH };
  // on a wide screen the near slope rides higher, so the cabin stays in the picture
  const nx = cx + (tall ? b.w * 0.08 : 0);
  const near = { x: nx, top: Math.max(b.y + b.h * (tall ? 0.94 : 1.06) - nearH, b.y + b.h * (tall ? 0.62 : 0.46)), w: nw, h: nearH };
  const cw = nw * CABIN.units * 1.08;
  const ch = cw * CABIN.aspect;
  const cabin = {
    x: Math.max(b.x + b.w * 0.045, nx + (CLEARING.x - 0.5) * nw - cw * CABIN.footX),
    y: Math.min(near.top + nearH * CLEARING.y - ch * CABIN.footY, b.y + b.h * 0.925 - ch * 0.96), // never under the letterbox
    w: cw,
    h: ch,
  };
  return {
    cx, far, mid, near, cabin,
    glint: { x: cx + (0.579 - 0.5) * fw, y: mid.top + midH * 0.46 },
    chimney: { x: cabin.x + cw * CABIN.chimneyX, y: cabin.y + ch * CABIN.chimneyY },
  };
}

/** Run a plane of the landscape: through the camera in the film, as it is in the window. */
type Wrap = (depth: number, draw: () => void) => void;
const still: Wrap = (_depth, draw) => draw();

/** The mountain at dusk, filling the box. `late` 0..1 sinks it towards night. */
function drawVista(ctx: Ctx, b: Box, time: number, late: number, wrap: Wrap, detail: boolean): void {
  const L = landscapeOf(b);
  const bleed = b.w * 0.5;
  wrap(0.06, () => {
    ctx.drawImage(sky(), b.x - bleed, b.y - b.h * 0.25, b.w + bleed * 2, b.h * 1.3);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const sunX = b.x + b.w * 0.8;
    const sunY = L.far.top + L.far.h * 0.4;
    glow(ctx, sunX, sunY, Math.max(b.w, b.h) * 0.6, '255,120,110', 0.4, 0.62);
    glow(ctx, sunX, sunY, Math.min(b.w, b.h) * 0.6, '255,176,84', 0.7);
    if (detail) drawRays(ctx, sunX, sunY, Math.max(b.w, b.h) * 0.62, time * 0.35, 0.34, '255,196,120', 15);
    glow(ctx, sunX, sunY, Math.min(b.w, b.h) * 0.14, '255,240,200', 0.95);
    // the first stars, high up
    for (let i = 0; i < (detail ? 36 : 14); i++) {
      const sx = b.x + hash(i + 71) * b.w;
      const sy = b.y + hash(i + 17) * b.h * 0.3;
      const a = (0.35 + 0.65 * Math.abs(Math.sin(time * (0.6 + hash(i)) + i * 2))) * (1 - (sy - b.y) / (b.h * 0.34)) * (0.7 + late * 0.3);
      if (i % 7 === 0) twinkle(ctx, sx, sy, 2.2 + hash(i + 3) * 3.4, '#fff4d8', a);
      else glow(ctx, sx, sy, 1.2 + hash(i + 5) * 1.3, '255,240,214', a);
    }
    ctx.restore();
  });
  const cloud = sprite('intro/cloud');
  wrap(0.14, () => {
    if (!cloud) return;
    const drift = (time * 3) % (b.w * 0.4);
    const cw = Math.max(b.w * 0.95, b.h * 0.5);
    put(ctx, cloud, b.x + b.w * 0.16 + drift, b.y + b.h * 0.235, cw, cw / 3, 0, false, 0.9);
    put(ctx, cloud, b.x + b.w * 0.9 - drift * 0.6, b.y + b.h * 0.345, cw * 0.82, cw * 0.24, 0, true, 0.85);
  });
  wrap(0.3, () => {
    layer(ctx, sprite('intro/mtn-far'), L.cx, L.far.top, L.far.w, L.far.h);
    const foot = L.far.top + L.far.h - 1;
    ctx.fillStyle = '#bc7d72';
    ctx.fillRect(b.x - bleed, foot, b.w + bleed * 2, Math.max(0, L.mid.top + L.mid.h - foot));
    if (detail) {
      // last sun along the foot of the peaks
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, b.x + b.w * 0.8, L.far.top + L.far.h * 0.82, b.w * 0.95, '255,150,86', 0.5, 0.4);
      ctx.restore();
    }
  });
  if (detail) {
    // a skein of birds going home
    wrap(0.4, () => {
      ctx.strokeStyle = 'rgba(46,24,40,0.75)';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        const bx = b.x + b.w * (0.68 - i * 0.055) - time * 9;
        const by = b.y + b.h * (0.29 + (i % 2) * 0.022 + i * 0.008);
        const flap = Math.sin(time * 7 + i * 1.7) * 3;
        ctx.beginPath();
        ctx.moveTo(bx - 6, by - flap);
        ctx.quadraticCurveTo(bx - 3, by - 1, bx, by + 1);
        ctx.quadraticCurveTo(bx + 3, by - 1, bx + 6, by - flap);
        ctx.stroke();
      }
    });
  }
  wrap(0.6, () => {
    layer(ctx, sprite('intro/mtn-mid'), L.cx, L.mid.top, L.mid.w, L.mid.h);
    const foot = L.mid.top + L.mid.h - 1;
    ctx.fillStyle = '#554c53';
    ctx.fillRect(b.x - bleed, foot, b.w + bleed * 2, Math.max(0, b.y + b.h * 1.25 - foot));
    // mist lying in the valley
    wash(ctx, '214,140,128', b.x - bleed, foot - L.mid.h * 0.55, b.w + bleed * 2, L.mid.h * 0.55, detail ? 0.44 : 0.26);
    wash(ctx, '214,140,128', b.x - bleed, foot, b.w + bleed * 2, L.mid.h * 0.4, detail ? 0.44 : 0.26, true);
  });
  wrap(0.8, () => {
    const top = L.mid.top + L.mid.h * 0.22;
    const gw = L.mid.w * 1.14;
    const gh = (gw * 282) / (1024 * 0.84);
    layer(ctx, grove(), L.cx, top, gw, gh);
    ctx.fillStyle = '#1d2a2e';
    ctx.fillRect(b.x - bleed, top + gh - 1, b.w + bleed * 2, Math.max(0, b.y + b.h * 1.25 - top - gh));
  });
  wrap(1, () => {
    layer(ctx, sprite('intro/mtn-near'), L.near.x, L.near.top, L.near.w, L.near.h);
    const foot = L.near.top + L.near.h * 0.855; // the picture is clear below this
    ctx.fillStyle = '#131a20';
    ctx.fillRect(b.x - bleed, foot, b.w + bleed * 2, Math.max(0, b.y + b.h * 1.25 - foot));
    ctx.save();
    glow(ctx, L.cabin.x + L.cabin.w * 0.5, L.cabin.y + L.cabin.h * 0.82, L.cabin.w * 0.72, '255,160,70', 0.34, 0.42);
    const house = sprite('intro/cabin');
    if (house) ctx.drawImage(house, L.cabin.x, L.cabin.y, L.cabin.w, L.cabin.h);
    // smoke from the chimney: someone is home
    for (let i = 0; i < 5; i++) {
      const k = (time * 0.22 + i / 5) % 1;
      glow(ctx, L.chimney.x + k * L.near.w * 0.035 + Math.sin(k * 7 + i) * 4, L.chimney.y - k * L.near.h * 0.42,
        L.near.w * (0.008 + k * 0.022), '226,206,214', 0.55 * (1 - k) * Math.min(1, k * 5));
    }
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, L.cabin.x + L.cabin.w * 0.4, L.cabin.y + L.cabin.h * 0.62, L.cabin.w * 0.62, '255,160,70', 0.26 + Math.sin(time * 5) * 0.03);
    ctx.restore();
  });
}

/** The thing on the mountain: a pulse of gold and teal light. */
function drawGlint(ctx: Ctx, x: number, y: number, size: number, time: number, k: number): void {
  if (k <= 0) return;
  const beat = 0.5 + 0.5 * Math.sin(time * 5.2);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, x, y, size * (1.5 + beat * 0.3), '255,196,90', k * 0.6);
  glow(ctx, x, y, size * 0.7, '150,255,230', k * (0.7 + beat * 0.3));
  drawRays(ctx, x, y, size * 2.6, time * 2.4, k * (0.35 + beat * 0.2), '255,232,170', 9);
  twinkle(ctx, x, y, size * (1.15 + beat * 0.55) * k, '#FFFDF0', k);
  glow(ctx, x, y, size * 2.6, '255,240,200', k * 0.3 * beat, 0.07);
  ctx.restore();
}

// ---------- the workshop ----------

interface Room {
  /** The line things rest on. */
  rest: number;
  bench: Box;
  window: Box;
}

function roomOf(l: TitleLayout, settle: number): Room {
  const { w, h, stage, hero, landscape } = l;
  const rest = lerp(stage.y + stage.r * 0.84, l.ledgeY, settle);
  const bw = landscape ? w * 1.08 : Math.max(w * 1.16, stage.r * 6.1);
  const bh = (bw * 672) / 1024;
  const bench = { x: w / 2 - bw / 2, y: rest - bh * BENCH_REST * (landscape ? 0.55 : 1), w: bw, h: bh };
  const filmW = Math.min(stage.r * 3.7, w * 0.98, h * 0.62);
  const titleW = landscape ? Math.min(w * 0.4, h * 0.84) : Math.min(w * 0.96, (bench.y - h * 0.04) / WIN.aspect);
  const ww = lerp(filmW, Math.max(titleW, filmW * 0.8), settle);
  const wx = lerp(stage.x, landscape ? hero.x : w / 2, settle);
  const wh = ww * WIN.aspect;
  return { rest, bench, window: { x: wx - ww / 2, y: bench.y - wh * WIN.sill + 4, w: ww, h: wh } };
}

function openingPath(ctx: Ctx, win: Box): void {
  const x0 = win.x + win.w * WIN.left;
  const x1 = win.x + win.w * WIN.right;
  const spring = win.y + win.h * WIN.spring;
  ctx.beginPath();
  ctx.moveTo(x0, win.y + win.h * WIN.bottom);
  ctx.lineTo(x0, spring);
  ctx.ellipse((x0 + x1) / 2, spring, (x1 - x0) / 2, spring - win.y - win.h * WIN.top, 0, Math.PI, TAU);
  ctx.lineTo(x1, win.y + win.h * WIN.bottom);
  ctx.closePath();
}

/** Wall, window onto the evening, shelves, lantern and bench. */
function drawRoom(ctx: Ctx, p: Picture, f: Frame, cam: Cam, fx: number, fy: number, settle: number): Room {
  const L = p.layout;
  const { w, h, stage, landscape } = L;
  const { time } = f;
  const R = stage.r;
  const room = roomOf(L, settle);
  const win = room.window;
  const flicker = 0.94 + Math.sin(time * 9.3) * 0.035 + Math.sin(time * 23) * 0.025;

  plane(ctx, cam, 0.5, fx, fy, () => {
    const wall = sprite('intro/wall');
    const side = Math.max(w * 1.3, h * 1.3);
    ctx.fillStyle = '#0c4a4c';
    ctx.fillRect(-w * 0.3, -h * 0.3, w * 1.6, h * 1.6);
    if (wall) ctx.drawImage(wall, w / 2 - side / 2, h / 2 - side / 2, side, side);
    // the roof beam's shadow above, warm lamplight around the window
    wash(ctx, '8,24,28', -w * 0.3, -h * 0.15, w * 1.6, h * 0.55, 0.85, true);
  });

  plane(ctx, cam, 0.62, fx, fy, () => {
    ctx.save();
    openingPath(ctx, win);
    ctx.clip();
    const inner = { x: win.x + win.w * WIN.left, y: win.y, w: win.w * (WIN.right - WIN.left), h: win.h * 0.92 };
    drawVista(ctx, inner, time, 1, still, false);
    ctx.fillStyle = 'rgba(14,26,56,0.2)';
    ctx.fillRect(win.x, win.y, win.w, win.h);
    ctx.restore();
    put(ctx, sprite('intro/window'), win.x + win.w / 2, win.y + win.h / 2, win.w, win.h);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, win.x + win.w / 2, win.y + win.h * 0.55, win.w * 0.8, '255,150,80', 0.16);
    ctx.restore();

    const sw = landscape ? Math.min(w * 0.19, h * 0.42) : R * 1.75;
    const sh = (sw * 296) / 420;
    const lx = landscape ? lerp(w * 0.14, sw * 0.42, settle) : lerp(sw * 0.3, sw * 0.18, settle);
    const rx = w - (landscape ? lerp(w * 0.14, sw * 0.3, settle) : lerp(sw * 0.3, sw * 0.16, settle));
    const ly = landscape ? h * lerp(0.36, 0.74, settle) : lerp(room.rest - R * 2.55, room.bench.y - sh * 0.3, settle);
    const ry = landscape ? h * lerp(0.46, 0.2, settle) : lerp(room.rest - R * 1.75, room.bench.y - sh * 1.15, settle);
    put(ctx, sprite('intro/shelf-a'), lx, ly, sw, sh);
    put(ctx, sprite('intro/shelf-b'), rx, ry, sw, sh);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, lx + sw * 0.3, ly - sh * 0.1, sw * 0.42, '255,176,80', 0.3 * flicker);
    glow(ctx, lx - sw * 0.2, ly, sw * 0.4, '90,240,220', 0.14);
    ctx.restore();
  });

  plane(ctx, cam, 0.85, fx, fy, () => {
    const lw = landscape ? h * 0.13 : R * 0.66;
    const lh = (lw * 484) / 200;
    // hangs beside the window for the film, and draws up out of the logo's way on the title
    const x = landscape ? w * lerp(0.84, 0.505, settle) : w - lw * 0.95;
    const top = lerp(Math.max(-lh * 0.28, win.y - lh * 0.45), landscape ? -lh * 0.22 : -lh * 0.74, settle);
    const sway = Math.sin(time * 1.1) * 0.035 * (f.calm ? 0 : 1);
    ctx.save();
    ctx.translate(x, top);
    ctx.rotate(sway);
    const img = sprite('intro/lantern');
    if (img) ctx.drawImage(img, -lw / 2, 0, lw, lh);
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, 0, lh * 0.76, lw * 3.4, '255,160,60', 0.3 * flicker);
    glow(ctx, 0, lh * 0.76, lw * 0.95, '255,220,140', 0.5 * flicker);
    ctx.restore();
  });

  plane(ctx, cam, 1, fx, fy, () => {
    const b = room.bench;
    const img = sprite('intro/bench');
    // its shadow on the wall behind
    wash(ctx, '6,18,20', b.x - w * 0.2, b.y - R * 0.5, b.w + w * 0.4, R * 0.52, 0.55);
    if (img) ctx.drawImage(img, b.x, b.y, b.w, b.h);
    ctx.fillStyle = '#2e160b';
    ctx.fillRect(-w * 0.3, b.y + b.h - 1, w * 1.6, Math.max(0, h * 1.3 - b.y - b.h));
    wash(ctx, '36,13,4', b.x - w * 0.2, room.rest + R * 0.15, b.w + w * 0.4, Math.max(R * 2.2, h - room.rest - R * 0.15), 0.86);
    ctx.fillStyle = `rgba(40,14,4,${0.16 + settle * 0.08})`;
    ctx.fillRect(b.x - w * 0.2, b.y, b.w + w * 0.4, b.h);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, lerp(stage.x, L.hero.x, settle), room.rest, R * 2.7, '255,176,80', 0.24 * flicker, 0.34);
    ctx.restore();
  });
  return room;
}

// ---------- the actors ----------

/** The smith, standing with feet at (x, y). `size` is the width of the sprite. */
export function drawSmith(ctx: Ctx, pose: 'stand' | 'blink' | 'up' | 'cheer', x: number, y: number, size: number, lean = 0, squash = 0): void {
  const img = sprite(`intro/smith-${pose}`);
  if (!img) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(lean);
  ctx.scale(1 + squash, 1 - squash);
  ctx.drawImage(img, -size / 2, -size * FEET, size, size);
  ctx.restore();
}

export function shadowAt(ctx: Ctx, x: number, y: number, r: number, alpha: number): void {
  glow(ctx, x, y, r, '14,4,2', alpha, 0.22);
}

/** The boulder, centred on (x, y) with radius r. */
export function drawRock(ctx: Ctx, x: number, y: number, r: number, time: number, veins: number, tense: number, squash: number): void {
  const size = ((r * 2) / ROCK.fill) * (1 + veins * 0.006 + tense * 0.02);
  const jx = Math.sin(time * 61) * r * 0.022 * tense;
  const jy = Math.cos(time * 55) * r * 0.014 * tense;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, x, y, r * (1.75 + tense * 0.5), '255,170,60', 0.1 + veins * 0.14);
  glow(ctx, x, y - r * 0.5, r * 1.1, '110,240,215', 0.07 + veins * 0.07);
  ctx.restore();
  ctx.save();
  ctx.translate(x + jx, y + jy + r * 0.84);
  ctx.scale(1 + squash, 1 - squash);
  ctx.translate(0, -r * 0.84);
  put(ctx, sprite('intro/geode'), -ROCK.dx * size, -ROCK.dy * size, size, size);
  ctx.globalCompositeOperation = 'lighter';
  put(ctx, sprite('intro/veins'), -ROCK.dx * size, -ROCK.dy * size, size, size, 0, false, veins * 0.42);
  ctx.restore();
}

/** How each blow opens the stone: jagged seams in radii from its middle, the first one the main fissure. */
export const FISSURE: ReadonlyArray<readonly [number, number]> = [
  [0.08, -0.86], [0.02, -0.58], [0.13, -0.36], [0.02, -0.12], [0.11, 0.12], [-0.03, 0.34], [0.07, 0.56], [0, 0.86],
];
const SEAMS: ReadonlyArray<ReadonlyArray<ReadonlyArray<readonly [number, number]>>> = [
  [FISSURE.slice(0, 5), [[0.13, -0.36], [0.34, -0.24], [0.44, -0.03], [0.6, 0.06]], [[0.02, -0.58], [-0.17, -0.47], [-0.3, -0.3]]],
  [
    FISSURE, [[0.02, -0.12], [-0.2, 0], [-0.32, 0.23], [-0.55, 0.32]], [[-0.3, -0.3], [-0.5, -0.27], [-0.68, -0.08]],
    [[0.6, 0.06], [0.58, 0.28], [0.74, 0.42]], [[-0.03, 0.34], [-0.2, 0.5], [-0.26, 0.7]], [[0.07, 0.56], [0.28, 0.6], [0.36, 0.74]],
  ],
];

/** A seam drawn up to `k` of its length. */
function seamPath(ctx: Ctx, pts: ReadonlyArray<readonly [number, number]>, r: number, k: number): void {
  const last = (pts.length - 1) * k;
  ctx.moveTo(pts[0]![0] * r, pts[0]![1] * r);
  for (let i = 1; i < pts.length; i++) {
    const part = clamp(last - i + 1);
    if (part <= 0) break;
    const [ax, ay] = pts[i - 1]!;
    const [bx, by] = pts[i]!;
    ctx.lineTo(lerp(ax, bx, part) * r, lerp(ay, by, part) * r);
  }
}

/** The stone after the player's blows: its halves edged apart, light standing in every seam. */
function drawStruckRock(ctx: Ctx, x: number, y: number, r: number, f: Frame, veins: number, tense: number): void {
  const { blows, hit, time } = f;
  if (blows < 1) return drawRock(ctx, x, y, r, time, veins, tense, 0);
  const fresh = Math.exp(-hit * 5);
  const snap = easeOut(clamp(hit / 0.12));
  const gap = r * (blows > 1 ? lerp(0.014, 0.05, snap) : 0.014 * snap) * (1 + fresh * 0.5);
  const pulse = 0.82 + 0.18 * Math.sin(time * 7);
  // light behind the parting halves
  ctx.save();
  ctx.translate(x, y);
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, 0, -r * 0.1, r * (1.5 + blows * 0.45), '255,190,90', 0.16 + blows * 0.13 + fresh * 0.3);
  const beams = blows > 1 ? 9 : 4;
  for (let i = 0; i < beams; i++) {
    const a = -Math.PI / 2 + (i / (beams - 1) - 0.5) * (blows > 1 ? 4.4 : 2.1) + Math.sin(time * 0.8 + i * 2) * 0.06;
    ctx.save();
    ctx.rotate(a - Math.PI / 2);
    shaft(ctx, 0, r * 0.2, r * (blows > 1 ? 3.6 : 2.7) * (0.8 + hash(i + 5) * 0.4), r * (0.5 + hash(i) * 0.4), (0.2 + blows * 0.16 + fresh * 0.4) * snap);
    ctx.restore();
  }
  ctx.restore();
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#fff3c4';
  ctx.lineWidth = gap * 2 + r * 0.02;
  ctx.beginPath();
  seamPath(ctx, FISSURE, r, blows > 1 ? 1 : 0.55 * snap);
  ctx.stroke();
  ctx.restore();
  for (const side of [-1, 1] as const) {
    ctx.save();
    ctx.translate(x + side * gap, y);
    ctx.rotate(side * (gap / r) * 0.35);
    ctx.beginPath();
    ctx.moveTo(FISSURE[0]![0] * r, -r * 3);
    for (const [px, py] of FISSURE) ctx.lineTo(px * r, py * r);
    ctx.lineTo(0, r * 3);
    ctx.lineTo(side * r * 4, r * 3);
    ctx.lineTo(side * r * 4, -r * 3);
    ctx.closePath();
    ctx.clip();
    drawRock(ctx, 0, 0, r, time, veins, tense, 0);
    ctx.restore();
  }
  // the seams over the top, white hot at the heart
  ctx.save();
  ctx.translate(x, y);
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [width, color, alpha] of [[0.17, '255,150,50', 0.3], [0.075, '255,214,120', 0.75], [0.03, '255,255,240', 1]] as const) {
    ctx.strokeStyle = `rgba(${color},${alpha * pulse})`;
    ctx.lineWidth = r * width * (1 + fresh * 0.8);
    ctx.beginPath();
    for (let b = 0; b < Math.min(blows, SEAMS.length); b++) {
      for (const seam of SEAMS[b]!) seamPath(ctx, seam, r, b === blows - 1 ? snap : 1);
    }
    ctx.stroke();
  }
  for (let i = 0; i < blows * 7; i++) {
    const t = (time * (0.7 + hash(i) * 0.6) + hash(i + 4)) % 1;
    const [px, py] = FISSURE[i % FISSURE.length]!;
    twinkle(ctx, (px + (hash(i + 6) - 0.5) * 1.1 * t) * r, (py - t * 0.7) * r, r * 0.09 * Math.sin(t * Math.PI), i % 3 ? '#FFE09A' : '#BFFFF0', Math.sin(t * Math.PI));
  }
  ctx.restore();
}

/** The slow double thump of something alive in the rock. */
export const heartbeat = (t: number): number => {
  const k = (t % 1.9) / 1.9;
  return Math.exp(-(((k - 0.1) / 0.05) ** 2)) + 0.6 * Math.exp(-(((k - 0.27) / 0.06) ** 2));
};

/** A ring of dust kicked along the ground. */
function puff(ctx: Ctx, x: number, y: number, r: number, age: number): void {
  if (age < 0 || age > 0.7) return;
  const k = easeOut(age / 0.7);
  for (let i = 0; i < 12; i++) {
    const side = i % 2 ? 1 : -1;
    const d = r * (0.5 + k * (0.5 + hash(i) * 1.1));
    glow(ctx, x + side * d, y - hash(i + 4) * r * 0.45 * k, r * (0.16 + k * 0.22), '238,200,150', (1 - age / 0.7) * 0.6);
  }
}

// ---------- shot 2: the find ----------

interface Stand {
  x: number;
  y: number;
  r: number;
}

/** Where the geode and the smith are, between being found and the bench. */
function carried(p: Picture, u: number, time: number): {
  geode: Stand;
  smith: { x: number; y: number; pose: 'stand' | 'blink' | 'up' | 'cheer'; lean: number; squash: number };
} {
  const { stage, w } = p.layout;
  const R = stage.r;
  const ground = stage.y + R * 1.17;
  let gy = stage.y;
  let sx = stage.x - R * 1.4;
  let sy = ground;
  let pose: 'stand' | 'blink' | 'up' | 'cheer' = 'stand';
  let lean = 0;
  let squash = 0;
  if (u < BEAT.land) {
    const k = span(u, BEAT.hop, BEAT.land);
    sx = lerp(Math.min(-R, stage.x - w * 0.75), stage.x - R * 1.4, easeOut(k));
    sy = ground - Math.abs(Math.sin(k * TAU)) * R * 0.5 * (1 - k * 0.4);
    lean = Math.sin(k * TAU * 2) * 0.07;
  } else if (u < BEAT.lift) {
    squash = Math.max(0, 1 - (u - BEAT.land) / 0.16) * 0.1;
    pose = u > 3.66 && u < 3.78 ? 'blink' : 'stand';
  } else if (u < BEAT.down) {
    const k = span(u, BEAT.lift, BEAT.held);
    const slide = easeOut(span(u, BEAT.lift, BEAT.lift + 0.2));
    sx = lerp(stage.x - R * 1.4, stage.x, slide);
    sy = ground - Math.sin(slide * Math.PI) * R * 0.3;
    pose = u > BEAT.held ? 'cheer' : 'up';
    const up = easeOutBack(k, 1.4);
    gy = stage.y - R * 1.04 * up;
    squash = Math.sin(clamp(k * 2.4) * Math.PI) * 0.07;
    // a jaunty step while the room forms around them
    const walk = span(u, BEAT.wipe, BEAT.down);
    const step = Math.abs(Math.sin(walk * Math.PI * 3)) * R * 0.08;
    sy -= step;
    gy -= step;
    lean = Math.sin(walk * Math.PI * 3) * 0.035;
    gy += Math.sin(time * 6) * R * 0.008 * span(u, BEAT.held, BEAT.held + 0.2);
  } else {
    // set it down, and hop aside
    const k = easeIn(span(u, BEAT.down, BEAT.thud));
    gy = stage.y - R * 1.04 * (1 - k);
    const out = span(u, BEAT.down, BEAT.down + 0.24);
    sx = lerp(stage.x, stage.x + R * 1.22, easeInOut(out));
    sy = ground - Math.sin(out * Math.PI) * R * 0.55;
    pose = out < 0.5 ? 'up' : 'stand';
  }
  return { geode: { x: stage.x, y: gy, r: R }, smith: { x: sx, y: sy, pose, lean, squash } };
}

/** `actors` false leaves the pair out, for when they are drawn over both places at once. */
function drawFind(ctx: Ctx, p: Picture, f: Frame, actors = true): void {
  const L = p.layout;
  const { w, h, stage, landscape } = L;
  const { u, time } = f;
  const R = stage.r;
  const k = span(u, BEAT.cut, BEAT.wipe);
  const cam: Cam = {
    zoom: lerp(1.2, 1, easeOut(k)),
    x: Math.sin(time * 0.7) * 3 - f.tilt.x * 10,
    y: lerp(R * 0.25, 0, easeOut(k)) - f.tilt.y * 6,
    roll: lerp(0.035, 0, easeOut(k)),
    shakeX: 0,
    shakeY: 0,
  };
  const fx = stage.x;
  const fy = stage.y;

  // the same evening behind, thrown far out of focus
  plane(ctx, cam, 0.15, fx, fy, () => {
    ctx.drawImage(sky(), -w * 0.3, -h * 0.18, w * 1.6, h * 1.22);
    const soft = blurred('intro/mtn-far', [2, 4, 5, 3, 2]);
    const fw = Math.max(w * 1.6, h * 0.9);
    layer(ctx, soft, w * 0.5, fy - R * 3, fw, (fw * 392) / 960);
    // the fill starts inside the soft edge of the picture, with a haze over the join
    const foot = fy - R * 3 + (fw * 392) / 960;
    ctx.fillStyle = '#b97a70';
    ctx.fillRect(-w * 0.3, foot - fw * 0.02, w * 1.6, h);
    wash(ctx, '185,122,112', -w * 0.3, foot - fw * 0.12, w * 1.6, fw * 0.1 + 1, 1);
  });
  plane(ctx, cam, 0.35, fx, fy, () => {
    const mw = Math.max(w * 1.9, h * 1.05);
    const top = fy - R * 0.9;
    layer(ctx, blurred('intro/mtn-mid', [2, 4, 6, 4, 2]), w * 0.62, top, mw, (mw * 282) / 1024);
    ctx.fillStyle = '#4c454b';
    ctx.fillRect(-w * 0.3, top + (mw * 282) / 1024 - mw * 0.02, w * 1.6, h);
    ctx.fillStyle = 'rgba(12,30,48,0.22)';
    ctx.fillRect(-w * 0.3, -h * 0.3, w * 1.6, h * 1.6);
  });
  // the sunset breaks out behind the stone, and its own light reaches up into the evening
  plane(ctx, cam, 0.42, fx, fy, () => {
    const swell = 0.9 + heartbeat(time) * 0.2;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, fx, fy - R * 0.5, Math.max(w * 0.95, R * 4.6), '255,110,84', 0.5, 0.72);
    glow(ctx, fx, fy - R * 0.3, R * 2.9 * swell, '255,186,92', 0.62);
    drawRays(ctx, fx, fy - R * 0.3, Math.max(w, R * 5.4), time * 0.5, 0.5 * swell, '255,200,128', 16);
    ctx.restore();
  });
  plane(ctx, cam, 0.5, fx, fy, () => drawDust(ctx, w, h, time, 1, 26, false));

  const gw = landscape ? Math.max(w * 1.05, R * 9) : Math.max(w * 1.6, R * 7.4);
  const gh = (gw * 468) / 960;
  const rest = fy + R * 0.8;
  const top = rest - gh * MOUND;
  const act = carried(p, u, time);
  const lifted = span(u, BEAT.lift, BEAT.held);

  plane(ctx, cam, 1, fx, fy, () => {
    layer(ctx, sprite('intro/ground'), w / 2, top, gw, gh);
    ctx.fillStyle = '#170d0e';
    ctx.fillRect(-w * 0.3, top + gh - 2, w * 1.6, Math.max(0, h * 1.3 - top - gh));
    wash(ctx, '20,10,12', -w * 0.3, top + gh * 0.55, w * 1.6, gh * 0.45, 1);
    ctx.fillStyle = '#140a0c'; // the same dark on, so that the picture's foot does not show
    ctx.fillRect(-w * 0.3, top + gh - 1, w * 1.6, Math.max(0, h * 1.3 - top - gh));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, fx, rest, R * 3.1, '255,176,76', 0.72 - lifted * 0.16, 0.4);
    // each side takes the colour of the crystals nearest to it
    glow(ctx, fx - R * 1.5, rest + R * 0.3, R * 1.5, '90,220,255', 0.34, 0.4);
    glow(ctx, fx + R * 1.5, rest + R * 0.3, R * 1.5, '255,90,190', 0.34, 0.4);
    drawRays(ctx, act.geode.x, act.geode.y - R * 0.2, R * (2.2 + lifted * 1.4), time * 1.6,
      0.3 + 0.34 * lifted, '255,214,130', 13);
    ctx.restore();

    if (!actors) layer(ctx, sprite('intro/lip'), w / 2, top, gw, gh);
    else if (u < BEAT.lift) {
      drawRock(ctx, fx, fy, R, time, 0.45 + heartbeat(time) * 0.4, 0, 0);
      layer(ctx, sprite('intro/lip'), w / 2, top, gw, gh);
    } else {
      layer(ctx, sprite('intro/lip'), w / 2, top, gw, gh);
      shadowAt(ctx, fx, rest, R * 1.1, 0.7 * (1 - lifted * 0.6));
      drawRock(ctx, act.geode.x, act.geode.y, R, time, 0.55 + lifted * 0.3, 0, 0);
    }
    if (actors && u >= BEAT.hop) {
      shadowAt(ctx, act.smith.x, fy + R * 1.17, R * 0.75, 0.65);
      drawSmith(ctx, act.smith.pose, act.smith.x, act.smith.y, R * 2.4, act.smith.lean, act.smith.squash);
    }
    // the earth gives it up
    const age = u - BEAT.lift;
    if (age > 0 && age < 1.1) {
      const chip = sprite('intro/chip');
      for (let i = 0; i < 16; i++) {
        const t = age - hash(i + 3) * 0.22;
        if (t <= 0) continue;
        const px = fx + (hash(i + 8) - 0.5) * R * 1.7 + (hash(i + 2) - 0.5) * R * 2.2 * t;
        const py = act.geode.y + R * 0.7 - R * (0.4 + hash(i + 5)) * 2.4 * t + R * 6 * t * t;
        const s = R * (0.07 + hash(i + 12) * 0.13);
        put(ctx, chip, px, py, s, s, t * 9 + i, i % 2 === 0, 1 - span(t, 0.6, 0.95));
      }
    }
    puff(ctx, fx, rest, R * 0.9, u - BEAT.lift);
    puff(ctx, stage.x - R * 1.4, fy + R * 1.15, R * 0.4, u - BEAT.land);
    // sparks off the stone
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 16; i++) {
      const t = (time * (0.35 + hash(i) * 0.4) + hash(i + 4)) % 1;
      const a = hash(i + 9) * TAU;
      twinkle(ctx, act.geode.x + Math.cos(a) * R * (0.9 + t * 0.9), act.geode.y + Math.sin(a) * R * (0.8 + t * 0.6) - t * R * 0.5,
        R * 0.075 * Math.sin(t * Math.PI), i % 3 ? '#FFE09A' : '#BFFFF0', Math.sin(t * Math.PI));
    }
    ctx.restore();
  });
  plane(ctx, cam, 1.7, fx, fy, () => drawDust(ctx, w, h, time, 0.7, 12, true));
}

// ---------- the hammer ----------
interface Pose {
  x: number;
  y: number;
  a: number;
}

/** Grip positions; the smith's raised hand follows the grip, so he swings it himself. */
function hammerPoses(p: Picture): { size: number; raised: Pose; wind: Pose; hit: Pose } {
  const { stage } = p.layout;
  const R = stage.r;
  const size = R * 1.82;
  const headUp = HEAD_UP * size;
  // where the striking face must be when it lands on the crown of the rock
  const fx = -FACE_OUT * size;
  const fy = -headUp;
  const c = Math.cos(HIT_ANGLE);
  const s = Math.sin(HIT_ANGLE);
  return {
    size,
    raised: { x: stage.x + R * 0.68, y: stage.y - R * 0.46, a: 0.02 },
    wind: { x: stage.x + R * 0.76, y: stage.y - R * 0.66, a: 0.46 },
    hit: { x: stage.x + R * 0.08 - (fx * c - fy * s), y: stage.y - R * 0.8 - (fx * s + fy * c), a: HIT_ANGLE },
  };
}

function drawStrike(ctx: Ctx, p: Picture, f: Frame): void {
  const { u, time } = f;
  const { stage } = p.layout;
  const R = stage.r;
  const S = R * 2.4;
  const P = hammerPoses(p);
  const img = sprite('intro/hammer');
  const mix = (a: Pose, b: Pose, k: number): Pose => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), a: lerp(a.a, b.a, k) });
  const along = (t: number): Pose => {
    const q = mix(P.wind, P.hit, t);
    q.y -= Math.sin(t * Math.PI) * R * 0.75;
    return q;
  };
  const hammer = (pose: Pose, alpha = 1, grow = 1, stretch = 1): void => {
    if (!img) return;
    ctx.save();
    ctx.translate(pose.x, pose.y);
    ctx.rotate(pose.a);
    ctx.globalAlpha *= alpha;
    ctx.scale(grow, grow * stretch);
    ctx.drawImage(img, -P.size / 2, -P.size * GRIP_Y, P.size, P.size);
    ctx.restore();
  };
  let grip: Pose;
  let ghosts = 0;
  let grow = 1;
  if (u < BEAT.raised) {
    const k = span(u, BEAT.arm, BEAT.raised);
    grip = mix({ x: P.raised.x, y: P.raised.y + R * 0.45, a: 1.4 }, P.raised, easeOutBack(k, 1.6));
    grow = easeOutBack(clamp(k * 1.6), 2);
  } else if (u < BEAT.slam) {
    const k = easeSine(span(u, BEAT.raised, BEAT.slam));
    grip = mix(P.raised, P.wind, k);
    grip.a += Math.sin(time * 42) * 0.016 * k;
  } else {
    const k = easeIn(span(u, BEAT.slam, BEAT.impact));
    grip = along(k);
    ghosts = k;
  }
  // stand him so that his hand stays on the grip however he leans
  const lean = clamp((grip.a - 0.2) * 0.14, -0.2, 0.12);
  const squash = u < BEAT.slam ? -0.04 * span(u, BEAT.raised, BEAT.slam) : 0.06 * ghosts;
  const hx0 = -HAND_DX * S * (1 + squash);
  const hy0 = -(FEET - HANDS) * S * (1 - squash);
  const feetX = grip.x - (hx0 * Math.cos(lean) - hy0 * Math.sin(lean));
  const feetY = grip.y - (hx0 * Math.sin(lean) + hy0 * Math.cos(lean));
  const floor = stage.y + R * 1.12;
  shadowAt(ctx, feetX, floor, R * 0.75, 0.6 * (1 - clamp((floor - feetY) / (R * 1.2))));
  if (ghosts > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 6; i >= 1; i--) hammer(along(clamp(ghosts - i * 0.085)), 0.34 * (1 - i / 7) * ghosts);
    ctx.restore();
  }
  // the hammer first, so that his fist closes over the grip
  hammer(grip, 1, grow, 1 + ghosts * 0.08);
  drawSmith(ctx, 'up', feetX, feetY, S, lean, squash);
  // the charge gathering in the head
  const hx = grip.x + P.size * HEAD_UP * Math.sin(grip.a);
  const hy = grip.y - P.size * HEAD_UP * Math.cos(grip.a);
  const charge = span(u, BEAT.arm, BEAT.slam);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, hx, hy, P.size * 0.46, '255,190,80', charge * 0.5);
  for (let i = 0; i < 7; i++) {
    const a = time * 3.4 + (i / 7) * TAU;
    twinkle(ctx, hx + Math.cos(a) * P.size * 0.36, hy + Math.sin(a) * P.size * 0.24, P.size * 0.045, '#FFF0C0', charge);
  }
  const birth = span(u, BEAT.arm, BEAT.arm + 0.35);
  if (birth < 1) twinkle(ctx, hx, hy, P.size * 0.5 * Math.sin(birth * Math.PI), '#FFFFFF', 1 - birth);
  ctx.restore();
}

/** The blow is struck: the hammer kicks back and away while the smith tumbles clear. */
function drawRecoil(ctx: Ctx, p: Picture, f: Frame, after: number, hero: Stand, settle: number): void {
  const L = p.layout;
  const { stage } = L;
  const R = stage.r;
  const S = R * 2.4;
  const P = hammerPoses(p);
  const img = sprite('intro/hammer');
  const k = span(after, 0, 0.5);
  if (img && k < 1) {
    ctx.save();
    ctx.translate(P.hit.x + easeOut(k) * R * 1.3, P.hit.y - easeOut(k) * R * 0.7);
    ctx.rotate(HIT_ANGLE + easeOut(k) * 2.2);
    ctx.globalAlpha *= 1 - easeIn(k);
    ctx.drawImage(img, -P.size / 2, -P.size * GRIP_Y, P.size, P.size);
    ctx.restore();
  }
  // from the swing to his place on the title
  const hop = span(after, 0, 0.55);
  const fromX = P.hit.x + HAND_DX * S;
  const fromY = P.hit.y + (FEET - HANDS) * S;
  const landX = stage.x + R * 1.62;
  const landY = stage.y + R * 1.02;
  const titleX = L.landscape ? Math.min(L.w - hero.r * 0.9, hero.x + hero.r * 2.25) : Math.min(L.w - hero.r * 0.6, hero.x + hero.r * 1.78);
  const titleY = L.ledgeY + hero.r * (L.landscape ? 0.2 : 0.3); // a step in front of the stones
  let x = lerp(lerp(fromX, landX, easeOut(hop)), titleX, settle);
  let y = lerp(lerp(fromY, landY, hop) - Math.sin(hop * Math.PI) * R * 0.8, titleY, settle);
  const size = lerp(S, hero.r * 1.75, settle);
  // every few seconds he can't help cheering
  const cycle = (f.time + 2.2) % 3.6;
  const touched = f.flare.index === 1 && f.flare.age < 0.7 ? f.flare.age / 0.7 : -1;
  const idle = !f.calm && f.u >= BEAT.end - 0.02;
  const jump = touched >= 0 ? touched : idle && cycle < 0.55 ? cycle / 0.55 : -1;
  let pose: 'stand' | 'blink' | 'cheer' = hop < 1 ? 'stand' : after < 1.9 || jump >= 0 ? 'cheer' : 'stand';
  if (pose === 'stand' && !f.calm && f.time % 2.7 < 0.14) pose = 'blink';
  if (jump >= 0) y -= Math.sin(jump * Math.PI) * size * 0.16;
  if (hop >= 1 && after < 1.9) y -= Math.abs(Math.sin((after - 0.55) * 7)) * size * 0.09 * (1 - span(after, 0.55, 1.9));
  x = Math.min(x, L.w - size * 0.22);
  shadowAt(ctx, x, lerp(landY, titleY, settle), size * 0.3, 0.55);
  drawSmith(ctx, pose, x, y, size, (1 - hop) * 0.3);
}

// ---------- After the blow ----------

/** Shock rings, sparks and tumbling rock. */
export function drawBurst(ctx: Ctx, p: Picture, age: number, power = 1): void {
  if (age < 0 || age > 2.2) return;
  const { stage, w, h } = p.layout;
  const x = stage.x;
  // a blow throws from where it lands, the last one from the heart of the stone
  const y = stage.y - stage.r * (power < 1 ? 0.75 : 0.35);
  const r = stage.r;
  const reach = Math.max(w, h) * power;
  const hues = ['255,232,170', '255,150,80', '130,255,225'];
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 3; i++) {
    const k = span(age - i * 0.09, 0, 0.7);
    if (k <= 0 || k >= 1) continue;
    ctx.strokeStyle = `rgba(${hues[i]},${(1 - k) * 0.55})`;
    ctx.lineWidth = r * (0.07 - i * 0.018) * (1 - k) + 1;
    ctx.beginPath();
    ctx.ellipse(x, y, easeOut(k) * reach * 0.62, easeOut(k) * reach * 0.48, 0, 0, TAU);
    ctx.stroke();
  }
  ctx.lineCap = 'round';
  for (let i = 0; i < 56; i++) {
    const k = age / (0.45 + hash(i + 6) * 0.9);
    if (k >= 1) continue;
    const a = hash(i) * TAU;
    const d = reach * (0.2 + hash(i + 2) * 0.5) * (1 - (1 - k) ** 2.4);
    const tail = d - (1 - k) * r * 0.5;
    const g = k * k * r * 1.2;
    ctx.strokeStyle = `rgba(${hues[i % 3]},${1 - k})`;
    ctx.lineWidth = (1 + hash(i + 8) * 2.6) * (1 - k * 0.6);
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * tail, y + Math.sin(a) * tail + g);
    ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d + g);
    ctx.stroke();
  }
  ctx.restore();
  // splinters of the shell, the nearest ones tumbling past the lens
  const chip = sprite('intro/chip');
  for (let i = 0; i < 22 * power; i++) {
    const a = hash(i + 40) * TAU;
    const near = i % 7 === 0;
    const v = r * (2.6 + hash(i + 51) * 6) * (near ? 1.5 : 1);
    const px = x + Math.cos(a) * (r * 0.4 + v * age);
    const py = y + Math.sin(a) * (r * 0.4 + v * age) - r * 2.2 * age + r * 7 * age * age;
    if (py > h + r * 2 || px < -r || px > w + r) continue;
    const size = r * (0.16 + hash(i + 60) * 0.24) * (near ? 1 + age * 2.4 : 1);
    put(ctx, chip, px, py, size, size, age * (hash(i + 70) - 0.5) * 15 + i, i % 2 === 0, 1 - span(age, 1.1, 1.9));
  }
}

/** Coins, gems and slivers of crystal erupting from the split geode. */
export function drawEruption(ctx: Ctx, p: Picture, age: number): void {
  if (age < 0 || age > 2.4) return;
  const { stage, w, h } = p.layout;
  const { x, y, r } = stage;
  const g = r * 9;
  const sliver = sprite('intro/heart');
  for (let i = 0; i < 26; i++) {
    const t = age - 0.04 - hash(i + 5) * 0.4;
    if (t <= 0) continue;
    const px = x + (hash(i + 2) - 0.5) * Math.min(w * 1.1, r * 7) * t;
    const py = y - r * (3.6 + hash(i + 9) * 3.2) * t + (g / 2) * t * t;
    if (py > h + 30 || px < -30 || px > w + 30) continue;
    const size = r * (0.16 + hash(i + 13) * 0.13) * clamp(t * 7);
    if (i % 5 === 0) put(ctx, sliver, px, py, size * 2.1, size * 2.1, t * 6 + i);
    else {
      const gem = i % 4 === 0;
      put(ctx, sprite(gem ? 'icon/gem' : 'icon/coin'), px, py, size * (gem ? 1 : 0.3 + 0.7 * Math.abs(Math.cos(t * 11 + i))), size);
    }
  }
}

/** The two halves swung apart, the great crystal floating between them with its slivers. */
function drawSplit(ctx: Ctx, f: Frame, hero: Stand, age: number): void {
  const { time } = f;
  const open = easeOutBack(span(age, 0, 0.75), 1.3);
  const R = hero.r;
  const rest = hero.y;
  const breathe = 0.5 + 0.5 * Math.sin(time * 1.8);
  const fresh = 1 - span(age, 0.1, 1.5);
  const touched = f.flare.index === 0 && f.flare.age < 0.9 ? Math.exp(-f.flare.age * 4) : 0;
  const cy = rest - R * (0.5 + 0.75 * easeOut(span(age, 0.1, 1.1))) + Math.sin(time * 1.3) * R * 0.07;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, hero.x, rest - R * 0.25, R * (2.3 + breathe * 0.2), '255,170,70', 0.2 + fresh * 0.14 + touched * 0.3);
  drawRays(ctx, hero.x, cy, R * 3, time * 1.1, 0.14 + 0.16 * fresh + touched * 0.3, '255,214,140', 12);
  ctx.restore();
  shadowAt(ctx, hero.x, rest + R * 0.84, R * 2.2, 0.6);

  const half = sprite('intro/half');
  const size = (R * 1.82) / HALF.fill;
  for (const side of [-1, 1] as const) {
    const x = hero.x + side * R * (0.14 + 0.9 * open);
    const y = rest + Math.sin(time * 1.1 + side) * R * 0.018;
    put(ctx, half, x + side * HALF.dx * size, y - HALF.dy * size, size, size, side * (0.03 + 0.08 * open), side > 0);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, x - side * R * 0.12, y, R * 0.5, '120,255,225', 0.04 + breathe * 0.08 + fresh * 0.14);
    for (let i = 0; i < 4; i++) {
      const g = (time * 0.6 + i * 0.25 + (side > 0 ? 0.13 : 0)) % 1;
      if (g > 0.35) continue;
      const a = Math.sin((g / 0.35) * Math.PI);
      const n = Math.floor(time * 0.6 + i * 0.25) * 5 + i + side * 40;
      twinkle(ctx, x - side * R * 0.1 + (hash(n) - 0.5) * R * 0.6, y + (hash(n + 1) - 0.5) * R * 0.95, R * 0.13 * a, '#FFFFFF', a);
    }
    ctx.restore();
  }

  const heart = sprite('intro/heart');
  // slivers of the heart, circling it
  const orbit = (front: boolean): void => {
    for (let i = 0; i < 4; i++) {
      const k = easeOutBack(span(age, 0.35 + i * 0.09, 1.1 + i * 0.09), 1.2);
      if (k <= 0) continue;
      const a = time * (0.42 + touched * 2) + (i / 4) * TAU;
      if (Math.sin(a) > 0 !== front) continue;
      const depth = 0.82 + 0.18 * Math.sin(a);
      const ox = hero.x + Math.cos(a) * R * 1.2 * k;
      const oy = cy + Math.sin(a) * R * 0.34 * k + Math.sin(time * 1.6 + i * 2) * R * 0.06;
      put(ctx, heart, ox, oy, R * 0.34 * depth * k, undefined, Math.sin(time * 0.9 + i) * 0.5 + i);
    }
  };
  orbit(false);
  const rise = easeOutBack(span(age, 0.1, 0.8), 1.5);
  if (rise > 0) {
    const s = R * 1.75 * rise * (1 + touched * 0.12);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, hero.x, cy, s * 0.7, '110,255,230', 0.24 + breathe * 0.12 + fresh * 0.1);
    ctx.restore();
    put(ctx, heart, hero.x, cy, s, s, Math.sin(time * 0.7) * 0.07);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) {
      const c = (time * 0.75 + i * 0.25) % 1;
      twinkle(ctx, hero.x + Math.cos(i * 2.3) * s * 0.3, cy + Math.sin(i * 3.1) * s * 0.34, s * 0.11 * Math.sin(c * Math.PI), '#FFFFFF');
    }
    ctx.restore();
  }
  orbit(true);
}

// ---------- lettering and frame ----------

/**
 * Film-title lettering over the sky: large, spreading slowly, on a soft pool of shadow with a
 * gold hairline beneath. Upright screens break it over two lines.
 */
function caption(ctx: Ctx, p: Picture, lines: readonly string[], k: number): void {
  if (k <= 0 || k >= 1) return;
  const { w, h, landscape, bar } = p.layout;
  const rows = landscape ? [lines.join(' ')] : lines;
  let size = Math.max(17, Math.min(36, landscape ? h * 0.062 : Math.min(w * 0.074, h * 0.04)));
  ctx.save();
  ctx.font = displayFont(size);
  const gap = (): number => size * (0.08 + k * 0.06);
  const measure = (text: string): number => [...text].reduce((a, ch) => a + ctx.measureText(ch).width + gap(), -gap());
  let wide = Math.max(...rows.map(measure));
  if (wide > w * 0.88) {
    size *= (w * 0.88) / wide;
    ctx.font = displayFont(size);
    wide = Math.max(...rows.map(measure));
  }
  const step = size * 1.28;
  const first = bar + size * (landscape ? 0.95 : h < 700 ? 1.1 : 1.45);
  const last = first + step * (rows.length - 1);
  ctx.globalAlpha = Math.min(1, k * 6, (1 - k) * 6);
  glow(ctx, w / 2, (first + last) / 2, wide * 0.85, '6,18,30', 0.7, (step * rows.length * 1.25) / (wide * 0.85));
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(46,22,11,0.9)';
  ctx.lineWidth = size * 0.17;
  ctx.fillStyle = '#FFF4DC';
  rows.forEach((text, i) => {
    let x = w / 2 - measure(text) / 2;
    for (const ch of text) {
      ctx.strokeText(ch, x, first + step * i + 1.5);
      ctx.fillText(ch, x, first + step * i);
      x += ctx.measureText(ch).width + gap();
    }
  });
  const line = wide * 0.8 * easeOut(clamp(k * 2.5));
  ctx.fillStyle = '#ffcb52';
  ctx.fillRect(w / 2 - line / 2, last + size * 0.82, line, 2);
  twinkle(ctx, w / 2 - line / 2, last + size * 0.82 + 1, size * 0.2, '#FFF4DC');
  twinkle(ctx, w / 2 + line / 2, last + size * 0.82 + 1, size * 0.2, '#FFF4DC');
  ctx.restore();
}

/** Cinema bars, gold-edged, that draw apart to hand the screen to the menu. */
function drawBars(ctx: Ctx, p: Picture, f: Frame): void {
  const u = f.camU;
  const { w, h, bar } = p.layout;
  const open = easeInOut(span(f.u, BEAT.open, BEAT.open + 0.55)); // clear of the logo before it arrives
  if (open >= 1) return;
  const squeeze = f.started < 0 ? 0.6 : lerp(0.6, 0.85, span(f.started, 0, 0.5)) + 0.2 * easeInOut(span(u, BEAT.raised, BEAT.impact))
    * (1 - span(u, BEAT.impact + 0.1, BEAT.impact + 0.9));
  const size = bar * squeeze;
  const off = size * open + 3 * open;
  ctx.fillStyle = '#0c0503';
  ctx.fillRect(0, -off, w, size);
  ctx.fillRect(0, h - size + off, w, size);
  ctx.fillStyle = `rgba(255,203,82,${0.55 * (1 - open)})`;
  ctx.fillRect(0, size - off - 1, w, 1.2);
  ctx.fillRect(0, h - size + off, w, 1.2);
}

// ---------- The logo ----------
/** The words climbing out of the light, landing with a thud, then idling under a passing shine. */
function drawLogo(ctx: Ctx, p: Picture, f: Frame, hero: Stand): void {
  const L = p.layout;
  const { u, time } = f;
  if (u < BEAT.logoIn) return;
  const k = span(u, BEAT.logoIn, BEAT.lock);
  const float = f.calm ? 0 : Math.sin(time * 1.15) * 3.5 * span(u, BEAT.lock, BEAT.end);
  const lx = L.logo.x + (f.calm ? 0 : f.tilt.x * 4);
  const ly = L.logo.y + float;
  const lw = p.logo.w;
  const mouthY = hero.y - hero.r * 1.1;
  shaft(ctx, hero.x, ly - lw * 0.1, mouthY, lw * 0.82, (1 - span(u, BEAT.lock, BEAT.end) * 0.8) * easeOut(k) * 0.55, true);
  // a dusk-dark pool behind the letters keeps them crisp against the bright window
  glow(ctx, lx, ly + lw * 0.02, lw * 0.64, '10,22,34', 0.62 * k, 0.56);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  drawRays(ctx, lx, ly, lw * 0.76, time * 0.6, 0.08 * k + 0.32 * k * (1 - span(u, BEAT.lock, BEAT.end)), '255,200,120', 16);
  ctx.restore();
  if (k < 1 && !f.calm) p.logo.drawRising(ctx, k, lx, ly, hero.x, mouthY);
  else {
    const thud = f.calm ? 0 : Math.sin(span(u, BEAT.lock, BEAT.lock + 0.3) * Math.PI) * 0.06;
    // one sweep as it lands, then every few seconds on the menu
    const shine = f.calm ? 0 : f.menu > 1.4 ? ((f.menu - 1.4) % 4.6) / 0.95 : span(u, BEAT.lock + 0.06, BEAT.lock + 0.9);
    ctx.save();
    ctx.translate(lx, ly);
    ctx.scale(1 + thud, 1 + thud);
    p.logo.draw(ctx, 0, 0, shine, time);
    ctx.restore();
    const landed = span(u, BEAT.lock, BEAT.lock + 0.65);
    if (landed < 1 && !f.calm) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, lx, ly, lw * 0.66, '255,236,190', 0.4 * (1 - landed), 0.6);
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * TAU;
        const d = lw * (0.3 + easeOut(landed) * (0.24 + hash(i) * 0.14));
        twinkle(ctx, lx + Math.cos(a) * d, ly + Math.sin(a) * d * 0.55, 8 * (1 - landed), '#FFF4DC', 1 - landed);
      }
      ctx.restore();
    }
  }
}

// ---------- shot 1: the mountain ----------

function drawMountain(ctx: Ctx, p: Picture, f: Frame): void {
  const { w, h, stage } = p.layout;
  const { u, time } = f;
  const full = { x: 0, y: 0, w, h };
  const land = landscapeOf(full);
  const gate = f.started < 0;
  // drift in, then fly to the glint so that it arrives where the geode will be
  const settle = gate ? 0 : easeSine(span(u, 0, BEAT.push + 0.5));
  const push = gate ? 0 : easeIn(span(u, BEAT.push, BEAT.cut));
  const aim = gate ? 0 : easeInOut(span(u, BEAT.push - 0.15, BEAT.cut));
  const cam: Cam = {
    zoom: lerp(1.07, 1, settle) + push * 2.6,
    x: ((land.glint.x - stage.x) / 0.6) * aim - f.tilt.x * 12 + Math.sin(time * 0.23) * 4,
    y: ((land.glint.y - stage.y) / 0.6) * aim - (1 - settle) * h * 0.03 - f.tilt.y * 8,
    roll: -0.03 * push,
    shakeX: 0,
    shakeY: 0,
  };
  const wrap: Wrap = (depth, draw) => plane(ctx, cam, depth, stage.x, stage.y, draw);
  drawVista(ctx, full, time, 0, wrap, true);
  const k = gate ? 0.3 + heartbeat(time) * 0.35 : span(u, BEAT.glint, BEAT.glint + 0.3);
  wrap(0.6, () => drawGlint(ctx, land.glint.x, land.glint.y, Math.min(w, h) * 0.055, time, k * (1 + push * 0.2)));
  wrap(1.6, () => drawDust(ctx, w, h, time, 0.55, 12, true));
}

// ---------- shots 3 to 5: the workshop, which becomes the title ----------

function shopCamera(p: Picture, f: Frame, after: number): Cam {
  const { camU: u, time } = f;
  const drift = f.calm ? 0 : 1;
  let x = (-f.tilt.x * 14 + Math.sin(time * 0.23) * 4) * drift;
  const y = (-f.tilt.y * 9 + Math.cos(time * 0.19) * 3) * drift;
  let zoom = 1;
  let roll = 0;
  let shakeX = 0;
  let shakeY = 0;
  if (u < BEAT.impact) {
    const push = easeInOut(span(u, BEAT.arm, BEAT.slam));
    zoom = 1 + push * 0.1 + easeIn(span(u, BEAT.slam, BEAT.impact)) * 0.05;
    x += push * p.layout.stage.r * 0.6;
    roll = -0.022 * push;
    const tense = span(u, BEAT.raised, BEAT.impact);
    shakeX = Math.sin(time * 47) * 1.4 * tense * drift;
    shakeY = Math.cos(time * 53) * 1.4 * tense * drift;
    // the little jolt of the geode meeting the bench
    const thud = u - BEAT.thud;
    if (thud > 0 && thud < 0.3 && drift) shakeY += Math.sin(thud * 60) * 5 * (1 - thud / 0.3);
    // each of the player's blows jolts the bench, the second harder than the first
    if (f.blows > 0 && f.hit < 0.6 && drift) {
      const amp = (5 + f.blows * 4) * Math.exp(-f.hit * 8);
      shakeX += Math.sin(f.hit * 91) * amp;
      shakeY += Math.cos(f.hit * 77) * amp;
      zoom += 0.05 * f.blows * Math.exp(-f.hit * 9);
    }
  } else {
    const punch = easeOut(span(after, 0, 0.08));
    const back = easeInOut(span(after, 0.14, 1.7));
    zoom = lerp(lerp(1.2, 1.24, punch), 1, back);
    if (after < 0.5) zoom = lerp(zoom, 1.1, easeOut(span(after, 0.06, 0.5)));
    x += p.layout.stage.r * 0.6 * (1 - back);
    roll = -0.022 * (1 - back);
    if (!f.calm && after < 0.9) {
      const amp = 20 * Math.exp(-after * 6);
      shakeX = Math.sin(after * 93) * amp;
      shakeY = Math.cos(after * 79) * amp;
    }
  }
  return { zoom, x, y, roll, shakeX, shakeY };
}

/** Where the geode stands on the screen while the hammer is held over it. */
export function rockOnScreen(l: TitleLayout, camU: number): { x: number; y: number; r: number } {
  const push = easeInOut(span(camU, BEAT.arm, BEAT.slam));
  const zoom = 1 + push * 0.1;
  return { x: l.stage.x - zoom * push * l.stage.r * 0.6, y: l.stage.y, r: l.stage.r * zoom };
}

function drawWorkshop(ctx: Ctx, p: Picture, f: Frame, actors: boolean): void {
  const L = p.layout;
  const { w, h, stage } = L;
  const { u, time } = f;
  const after = u - BEAT.impact;
  const lit = u > BEAT.impact;
  const settle = easeInOut(span(u, BEAT.impact + 0.75, BEAT.lock + 0.3));
  const cam = shopCamera(p, f, after);
  const hero: Stand = { x: lerp(stage.x, L.hero.x, settle), y: lerp(stage.y, L.hero.y, settle), r: lerp(stage.r, L.hero.r, settle) };
  const fx = hero.x;
  const fy = hero.y;
  drawRoom(ctx, p, f, cam, fx, fy, settle);
  plane(ctx, cam, 0.9, fx, fy, () => drawDust(ctx, w, h, time, 0.5, 20, false));

  if (actors) {
    plane(ctx, cam, 1, fx, fy, () => {
      if (!lit) {
        const R = stage.r;
        const tense = span(u, BEAT.raised, BEAT.impact);
        const act = carried(p, u, time);
        const down = span(u, BEAT.down, BEAT.thud);
        const veins = clamp(0.3 + heartbeat(time) * 0.3 + tense * tense * 0.45);
        const jolt = u - BEAT.thud;
        const squash = jolt > 0 && jolt < 0.3 ? Math.sin((jolt / 0.3) * Math.PI) * 0.07 * (1 - jolt / 0.3) : 0;
        shadowAt(ctx, stage.x, stage.y + R * 0.84, R * 1.25, u < BEAT.down ? 0.3 : 0.3 + down * 0.5);
        if (u < BEAT.arm) {
          shadowAt(ctx, act.smith.x, stage.y + R * 1.15, R * 0.75, 0.5);
          drawRock(ctx, act.geode.x, act.geode.y, R, time, veins, 0, squash);
          drawSmith(ctx, act.smith.pose, act.smith.x, act.smith.y, R * 2.4, act.smith.lean, act.smith.squash);
        } else {
          drawStruckRock(ctx, stage.x, stage.y, R, f, clamp(veins + f.blows * 0.16), tense);
          drawStrike(ctx, p, f);
          if (f.blows > 0 && f.hit < 1.4) {
            drawBurst(ctx, p, f.hit, 0.2 + f.blows * 0.2);
            const flash = 1 - clamp(f.hit / 0.22);
            if (flash > 0) {
              const hx = stage.x + R * 0.08;
              const hy = stage.y - R * 0.8;
              ctx.save();
              ctx.globalCompositeOperation = 'lighter';
              glow(ctx, hx, hy, R * (1.6 + f.blows * 0.7), '255,236,190', flash * 0.75);
              twinkle(ctx, hx, hy, R * (0.6 + f.blows * 0.3) * (0.6 + flash * 0.4), '#FFFFFF', flash);
              ctx.restore();
            }
          }
          if (tense > 0) {
            // energy drawn into the point where the blow will land
            const hx = stage.x + R * 0.05;
            const hy = stage.y - R * 0.82;
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            for (let i = 0; i < 30; i++) {
              const k = (time * (0.9 + hash(i) * 0.9) + hash(i + 7)) % 1;
              const a = hash(i + 3) * TAU;
              const d = R * (2.3 - 2.2 * easeIn(k));
              twinkle(ctx, hx + Math.cos(a) * d, hy + Math.sin(a) * d * 0.8, R * 0.08 * k, i % 3 ? '#FFD98A' : '#C0FFF0', tense * k);
            }
            glow(ctx, hx, hy, R * (0.2 + tense * 0.25), '255,220,150', tense * 0.3);
            ctx.restore();
          }
        }
        puff(ctx, stage.x, stage.y + R * 0.86, R, u - BEAT.thud);
      } else {
        drawSplit(ctx, f, hero, after);
        drawRecoil(ctx, p, f, after, hero, settle);
        drawEruption(ctx, p, after);
        drawBurst(ctx, p, after);
      }
    });
  }
  plane(ctx, cam, 1.8, fx, fy, () => drawDust(ctx, w, h, time, lit ? 0.75 : 0.45, 12, true));

  // The held frame of the blow and the flash that follows it.
  if (actors && !f.calm && lit && after < 0.45) {
    const hx = stage.x + stage.r * 0.08;
    const hy = stage.y - stage.r * 0.78;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (after < 0.11) {
      const a = 0.62 * (1 - clamp(after / 0.11));
      glow(ctx, hx, hy, Math.max(w, h) * 1.1, '255,230,180', a);
      ctx.fillStyle = `rgba(255,236,200,${a * 0.3})`;
      ctx.fillRect(0, 0, w, h);
    }
    const out = 1 - span(after, 0, 0.45);
    glow(ctx, hx, hy, Math.max(w, h) * 0.8, '200,255,240', out * 0.7, 0.018); // anamorphic streak
    glow(ctx, hx, hy, stage.r * 1.2, '255,226,160', out * out * out * 0.25);
    if (after < 0.1) twinkle(ctx, hx, hy, stage.r * (0.5 + after * 4), '#FFFFFF', 1 - after / 0.1);
    ctx.restore();
  }
  if (actors && !f.calm && u === BEAT.impact) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const hx = stage.x + stage.r * 0.08;
    const hy = stage.y - stage.r * 0.85;
    drawRays(ctx, hx, hy, stage.r * 2.6, 3, 0.5, '255,240,210', 18);
    glow(ctx, hx, hy, stage.r * 0.8, '255,250,226', 0.95);
    twinkle(ctx, hx, hy, stage.r * 0.8, '#FFFFFF');
    ctx.restore();
  }
  drawLogo(ctx, p, f, hero);
}

// ---------- The whole frame ----------
export function drawPicture(ctx: Ctx, p: Picture, f: Frame): void {
  const { w, h, stage } = p.layout;
  const { u, time } = f;
  const gate = f.started < 0;

  ctx.save();
  ctx.fillStyle = '#1a0d08';
  ctx.fillRect(0, 0, w, h);

  if (gate || u < BEAT.cut) drawMountain(ctx, p, f);
  else if (u < BEAT.wipe) drawFind(ctx, p, f);
  else if (u < BEAT.wiped) {
    // the workshop opens around the two of them: a ring of lamplight that grows from the geode
    drawFind(ctx, p, { ...f, u: BEAT.wipe }, false);
    const k = easeInOut(span(u, BEAT.wipe, BEAT.wiped));
    const act = carried(p, u, time);
    const cx = act.geode.x;
    const cy = act.geode.y;
    const r = k * Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy)) * 1.06;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.clip();
    drawWorkshop(ctx, p, f, false);
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const [width, alpha] of [[34, 0.12], [14, 0.3], [4, 0.85]] as const) {
      ctx.strokeStyle = `rgba(255,206,110,${alpha * (1 - span(k, 0.75, 1))})`;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.stroke();
    }
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU + time;
      const d = r + Math.sin(i * 7 + time * 9) * 12;
      twinkle(ctx, cx + Math.cos(a) * d, cy + Math.sin(a) * d, 9 * Math.sin(k * Math.PI), '#FFF0C0');
    }
    ctx.restore();
    // the pair carry straight through the change of place
    const R = stage.r;
    drawRock(ctx, cx, cy, R, time, 0.6, 0, 0);
    drawSmith(ctx, act.smith.pose, act.smith.x, act.smith.y, R * 2.4, act.smith.lean, act.smith.squash);
  } else drawWorkshop(ctx, p, f, true);

  // the match cut: the glint's light swells to fill the screen and clears to show the stone
  if (!gate && !f.calm && u > BEAT.cut - 0.4 && u < BEAT.cut + 0.45) {
    const a = u < BEAT.cut ? easeIn(span(u, BEAT.cut - 0.4, BEAT.cut)) : 1 - easeOut(span(u, BEAT.cut, BEAT.cut + 0.45));
    const reach = Math.hypot(w, h);
    const bloom = ctx.createRadialGradient(stage.x, stage.y, 0, stage.x, stage.y, reach * (0.12 + a * 0.9));
    bloom.addColorStop(0, `rgba(255,252,232,${a})`);
    bloom.addColorStop(0.5, `rgba(255,222,150,${a * 0.92})`);
    bloom.addColorStop(1, `rgba(255,178,92,${a * a * 0.85})`);
    ctx.save();
    ctx.fillStyle = bloom;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    drawRays(ctx, stage.x, stage.y, Math.max(w, h) * 0.8, time * 3, a * 0.45, '255,240,200', 14);
    ctx.restore();
  }
  // out of black
  if (!gate && !f.calm && f.started < 0.4) {
    ctx.fillStyle = `rgba(12,5,3,${0.45 * (1 - clamp(f.started / 0.4))})`;
    ctx.fillRect(0, 0, w, h);
  }

  drawBars(ctx, p, f);
  if (!gate && !f.calm) {
    caption(ctx, p, ['HIGH ON', 'THE MOUNTAIN'], span(u, 0.25, 2.45));
    caption(ctx, p, ['SOMETHING', 'IS SHINING'], span(u, 3.0, 4.75));
  }
  ctx.restore();
}
