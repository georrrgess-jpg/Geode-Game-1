/**
 * The break of a Golden rock: it does not burst, it melts. The shell grows wet, runs off the crystal in
 * sheets, lies in a pool on the bench, and coins ring out of the pool one after another. (A file of its
 * own: fxGold.ts is imported by what fxReveal.ts is built on.)
 */
import { INK } from '../shared/theme';
import type { GeodeDrawOptions } from '../shared/types';
import { clamp, easeOutBack, hash, sparkle, TAU } from './fxMath';
import { onRock, shellOf, stampShell } from './fxRarity';
import { registerFind, type FindMoment } from './fxReveal';
import { coinSprite, glowSprite } from './fxSprites';
import { FLOOR } from './geodeShell';
import { BOX_TOP, BOX_W, BOX_X } from './geodeSprites';
import { makeCanvas, remember } from './geodeUtil';


const MELT_PX = 384;
const melts = new Map<string, HTMLCanvasElement>();
/** The golden shell gone liquid: its own shape and swells, but smooth, bright and wet. */
function moltenOf(o: GeodeDrawOptions): HTMLCanvasElement {
  const { img, key: name } = shellOf(o);
  const key = `${name}|${img ? 1 : 0}`;
  const hit = melts.get(key);
  if (hit) return hit;
  const out = makeCanvas(MELT_PX, MELT_PX);
  const c = out.getContext('2d')!;
  const u = MELT_PX / BOX_W;
  stampShell(c, img, MELT_PX);
  c.globalCompositeOperation = 'source-atop';
  const g = c.createLinearGradient(0, u * 0.5, 0, u * 2.4);
  g.addColorStop(0, '#FFF3A6');
  g.addColorStop(0.3, '#FFCB34');
  g.addColorStop(0.7, '#F79A10');
  g.addColorStop(1, '#C55C04');
  c.globalAlpha = 0.86;
  c.fillStyle = g;
  c.fillRect(0, 0, MELT_PX, MELT_PX);
  c.globalAlpha = 1;
  // long wet lights running down it
  c.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const x = u * (0.5 + i * 0.2 + hash(i * 3.1) * 0.08);
    const y = u * (0.85 + Math.abs(i - 4) * 0.12);
    c.strokeStyle = i % 3 === 1 ? 'rgba(150,62,2,0.5)' : 'rgba(255,253,226,0.85)';
    c.lineWidth = u * (i % 3 === 1 ? 0.07 : 0.045);
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + u * 0.05, y + u * 0.3, x - u * 0.02, y + u * (0.5 + hash(i * 7.7) * 0.4));
    c.stroke();
  }
  return remember(melts, key, out, 3);
}

const POOL_W = 360;
const POOL_H = 108;
/** Where the pool's surface lies on its picture: below it hang the drips that run over the stand. */
const POOL_Y = 38;
let poolArt: HTMLCanvasElement | null = null;
function poolPicture(): HTMLCanvasElement {
  if (poolArt) return poolArt;
  const img = makeCanvas(POOL_W, POOL_H);
  const c = img.getContext('2d')!;
  const cx = POOL_W / 2;
  /** An uneven puddle with thick, rounded arms. */
  const puddle = (grow: number, dy: number): void => {
    c.beginPath();
    for (let i = 0; i <= 72; i++) {
      const a = (i / 72) * TAU;
      const wob = 1 + 0.055 * Math.sin(a * 5 + 0.7) + 0.035 * Math.sin(a * 9 + 2);
      c.lineTo(cx + Math.cos(a) * (160 * wob + grow), POOL_Y + dy + Math.sin(a) * (28 * wob + grow));
    }
    c.closePath();
    c.fill();
    for (const [x, w, h] of [[-104, 9, 24], [-58, 12, 48], [18, 9, 30], [64, 13, 56], [112, 8, 22]] as const) {
      const top = POOL_Y + dy + 28 * Math.sqrt(1 - (x / 164) ** 2) - 12;
      c.beginPath();
      c.roundRect(cx + x - w - grow, top, (w + grow) * 2, h + grow, w + grow);
      c.fill();
    }
  };
  c.fillStyle = INK;
  puddle(3.5, 3);
  c.fillStyle = '#A04C02';
  puddle(0.5, 3);
  const g = c.createLinearGradient(0, 8, 0, 96);
  g.addColorStop(0, '#D97808');
  g.addColorStop(0.3, '#FFC42C');
  g.addColorStop(0.56, '#FFDE62');
  g.addColorStop(0.7, '#F7A014');
  g.addColorStop(1, '#D87A08');
  c.fillStyle = g;
  puddle(-3, -1);
  // the crystal's shade in it, the lamp, and a bright lip in front
  const deep = c.createRadialGradient(cx, POOL_Y / 0.2, 4, cx, POOL_Y / 0.2, 92);
  deep.addColorStop(0, 'rgba(140,58,0,0.6)');
  deep.addColorStop(1, 'rgba(140,58,0,0)');
  c.save();
  c.scale(1, 0.2);
  c.fillStyle = deep;
  c.fillRect(0, 0, POOL_W, POOL_H * 5);
  c.restore();
  c.lineCap = 'round';
  c.strokeStyle = 'rgba(255,255,240,0.95)';
  c.lineWidth = 5;
  c.beginPath();
  c.ellipse(cx, POOL_Y, 138, 18, 0, 3.45, 4.2);
  c.stroke();
  c.lineWidth = 3;
  c.beginPath();
  c.ellipse(cx, POOL_Y, 146, 23, 0, 0.35, 1.2);
  c.stroke();
  c.beginPath();
  c.ellipse(cx, POOL_Y, 146, 23, 0, 1.45, 2.3);
  c.stroke();
  for (const [x, y] of [[-62, 66], [60, 70]] as const) {
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(cx + x, y);
    c.lineTo(cx + x, y + 14);
    c.stroke();
  }
  return (poolArt = img);
}

/** How long the gold takes to run off the crystal (s). */
const MELT = 0.42;
const STRANDS = 18;
const COINS = 9;

/** Where the gold still reaches, from left to right, in radii from the rock's middle. */
const surface = new Float32Array(STRANDS + 1);

/** It runs off the crystal from the top down: a wet edge that sinks in long lobes, faster here than there. */
function runOff(at: FindMoment, o: GeodeDrawOptions): void {
  const { ctx, since: u, reveal } = at;
  const r = o.r;
  const lean = hash(reveal.seed) * TAU;
  const k = clamp(u / MELT, 0, 1);
  for (let i = 0; i <= STRANDS; i++) {
    const x = -1.25 + (2.5 * i) / STRANDS;
    // lower at the sides, as a mound sinks, with soft lobes that come and go
    const lobe = 0.1 * Math.sin(x * 4.6 + lean) + 0.05 * Math.sin(x * 9.5 + lean * 2) + 0.3 * x * x;
    surface[i] = Math.min(FLOOR + 0.06, -1.32 + (FLOOR + 1.6) * k * k * (3 - 2 * k) + lobe * Math.sin(Math.min(1, k * 1.25) * Math.PI));
  }
  const spot = (i: number): number => (-1.25 + (2.5 * i) / STRANDS) * r;
  /** The edge itself, smooth from middle to middle. */
  const edge = (dy: number): void => {
    ctx.moveTo(spot(0), (surface[0]! + dy) * r);
    for (let i = 1; i < STRANDS; i++) {
      ctx.quadraticCurveTo(spot(i), (surface[i]! + dy) * r, (spot(i) + spot(i + 1)) / 2, ((surface[i]! + surface[i + 1]!) / 2 + dy) * r);
    }
    ctx.lineTo(spot(STRANDS), (surface[STRANDS]! + dy) * r);
  };
  const sag = k;
  ctx.save();
  ctx.translate(o.x, o.y);
  // nothing runs through the table
  ctx.beginPath();
  edge(0);
  ctx.lineTo(spot(STRANDS), (FLOOR + 0.05) * r);
  ctx.lineTo(spot(0), (FLOOR + 0.05) * r);
  ctx.closePath();
  ctx.clip();
  ctx.translate(-o.x, -o.y);
  ctx.save();
  onRock(ctx, o);
  // it spreads as it sinks
  const wide = 1 + 0.12 * sag;
  const down = 0.5 * sag * sag * r;
  const img = moltenOf(o);
  ctx.drawImage(img, -BOX_X * r * wide, -BOX_TOP * r + down, BOX_W * r * wide, BOX_W * r);
  // a thick, shining lip along the edge, only where there is gold under it
  ctx.restore();
  ctx.restore();
  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.beginPath();
  // the lip follows the stone's own width
  ctx.ellipse(0, down * 0.6, r * 0.76, r * 0.93, 0, 0, TAU);
  ctx.clip();
  // (a low stone has its top further down: no lip in the air above it)
  ctx.globalAlpha *= clamp((u - 0.07) / 0.06, 0, 1);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [dy, w, color] of [[0.06, 0.2, 'rgba(168,82,4,0.75)'], [0.05, 0.15, '#FFB41E'], [0.03, 0.05, '#FFFBDC']] as const) {
    ctx.beginPath();
    edge(dy);
    ctx.strokeStyle = color;
    ctx.lineWidth = w * r;
    ctx.stroke();
  }
  ctx.restore();
}

/** The gold lies in a pool, and coins ring out of it one by one. */
function pool(at: FindMoment): void {
  const { ctx, stage, since: u, calm: still, reveal } = at;
  const { x, y, r: R } = stage.geode;
  const k = still ? 1 : easeOutBack(clamp((u - 0.12) / 0.5, 0, 1), 1.1);
  if (k <= 0) return;
  const base = ctx.globalAlpha;
  const w = R * 1.3 * (0.25 + 0.75 * k);
  const wave = still ? 0 : Math.sin(u * 15) * Math.exp(-u * 3.4) * 0.05;
  const h = w * 2 * (POOL_H / POOL_W) * (1 - wave) * (0.55 + 0.45 * k);
  const py = y + R * 0.8;
  const line = py; // the surface, where coins break through
  ctx.drawImage(poolPicture(), x - w * (1 + wave), py - h * (POOL_Y / POOL_H), w * 2 * (1 + wave), h);
  if (still) return;
  const coin = coinSprite();
  for (let i = 0; i < COINS; i++) {
    const t = u - 0.42 - i * 0.095;
    if (t <= 0) continue;
    const side = i % 2 ? 1 : -1;
    const from = side * (0.25 + hash(i * 3.7 + reveal.seed) * 0.5);
    // the ring it leaves on the gold
    const ripple = t / 0.4;
    if (ripple < 1) {
      ctx.globalAlpha = base * (1 - ripple);
      ctx.strokeStyle = '#FFFBE0';
      ctx.lineWidth = 2.4 * (1 - ripple) + 0.6;
      ctx.beginPath();
      ctx.ellipse(x + from * R, line, R * (0.08 + 0.26 * ripple), R * (0.025 + 0.075 * ripple), 0, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = base;
    }
    const fly = 0.62;
    const p = clamp(t / fly, 0, 1);
    const to = from + side * (0.42 + hash(i * 5.9) * 0.42);
    const high = 0.85 + hash(i * 8.3) * 0.45;
    const size = R * 0.23;
    const land = p < 1 ? 0 : clamp((t - fly) / 0.24, 0, 1);
    const cx = x + (from + (to - from) * p) * R;
    const cy = line - Math.sin(p * Math.PI) * high * R - Math.sin(land * Math.PI) * 0.07 * R + (to * to > 1 ? 0.02 * R : 0);
    if (p < 1) {
      // turning about its own axis in the air
      const face = 0.2 + 0.8 * Math.abs(Math.cos(t * 17 + i));
      ctx.drawImage(coin, cx - (size * face) / 2, cy - size * 0.5, size * face, size);
      if (t < 0.12) sparkle(ctx, cx, cy, R * 0.13 * (1 - t / 0.12), '#FFFFFF');
    } else ctx.drawImage(coin, cx - size * 0.5, cy - size * 0.24, size, size * 0.5); // it lies there
  }
}

registerFind('GOLDEN', {
  back(at) {
    const { ctx, stage, since: u, calm: still, reveal: r } = at;
    if (r.twin || u >= 0 || !r.rock || r.mega || (r.from && at.ms < 400)) return;
    // it takes the heat: the glow behind it turns from gold to white, and the shell grows wet
    const k = clamp(1 + u / 0.34, 0, 1);
    if (k <= 0) return;
    const { x, y, r: R } = stage.geode;
    const s = R * (1.1 + 0.45 * k);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha *= 0.6 * k * (still ? 0.7 : 1);
    ctx.drawImage(glowSprite('#FF9A1E'), x - s, y - s, s * 2, s * 2);
  },
  // just before it runs, the shell is already wet
  skin({ ctx, since: u, reveal: { rock: o, mega } }) {
    const k = clamp(1 + u / 0.24, 0, 1);
    if (!o || mega || k <= 0) return;
    onRock(ctx, o);
    ctx.globalAlpha *= k;
    ctx.drawImage(moltenOf(o), -BOX_X * o.r, -BOX_TOP * o.r, BOX_W * o.r, BOX_W * o.r);
  },
  near(at) {
    const { since: u, reveal: r } = at;
    if (u < 0) return;
    if (r.rock && !r.mega && !at.calm && u < MELT + 0.2) runOff(at, r.rock);
    pool(at);
  },
});
