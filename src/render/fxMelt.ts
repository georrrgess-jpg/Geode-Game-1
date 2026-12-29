/**
 * The break of a Golden rock: it does not burst, it melts. The shell grows wet, runs off the crystal in
 * sheets, lies in a pool on the bench, and coins ring out of the pool one after another. (A file of its
 * own: fxGold.ts is imported by what fxReveal.ts is built on.)
 */
import { INK } from '../shared/theme';
import type { GeodeDrawOptions } from '../shared/types';
import { clamp, easeOutBack, easeOutCubic, hash, sparkle, TAU, type Ctx } from './fxMath';
import { onRock, shellOf, stampShell } from './fxRarity';
import { registerFind, type FindMoment } from './fxReveal';
import { coinSprite, glowSprite } from './fxSprites';
import { flipped } from './geodeRenderer';
import { FLOOR } from './geodeShell';
import { BOX_TOP, BOX_W, BOX_X } from './geodeSprites';
import { makeCanvas, remember } from './geodeUtil';

/** Strands of gold from the stone's left edge to its right one. */
const STRANDS = 18;
/**
 * The outline of the nine golden stones, measured from `geode/<place>-golden` without the coins beside
 * them, in hundredths of a radius: left and right edge, then the top and the foot of every strand.
 * Numbers and not pixels, because nothing may be read back from a canvas in play. Measure again if that art changes.
 */
const STONES: ReadonlyArray<readonly number[]> = [
  [-89, 89, -14, -35, -46, -54, -57, -61, -64, -67, -69, -69, -67, -65, -59, -54, -45, -38, -32, -24, -1, 25, 43, 50, 55, 60, 68, 76, 78, 80, 81, 80, 79, 77, 76, 69, 60, 51, 42, 21],
  [-90, 87, 2, -26, -49, -60, -67, -72, -75, -78, -82, -82, -80, -79, -74, -72, -70, -65, -62, -46, -20, 31, 46, 56, 67, 73, 74, 76, 76, 78, 79, 80, 79, 78, 75, 74, 69, 54, 39, -3],
  [-92, 92, -11, -31, -49, -53, -56, -58, -61, -65, -70, -72, -72, -70, -64, -61, -57, -55, -47, -38, -3, 22, 46, 60, 64, 71, 74, 75, 77, 78, 80, 81, 80, 78, 76, 72, 68, 60, 52, 20],
  [-77, 73, 3, -39, -53, -57, -63, -69, -73, -75, -75, -76, -75, -71, -67, -63, -59, -53, -48, -40, 10, 22, 50, 64, 74, 79, 80, 81, 81, 81, 80, 80, 80, 80, 80, 80, 78, 71, 64, 42],
  [-89, 87, -32, -48, -57, -62, -61, -63, -65, -67, -69, -70, -72, -72, -70, -68, -62, -54, -46, -38, -26, -22, 33, 48, 58, 65, 70, 76, 79, 79, 80, 80, 81, 80, 74, 68, 60, 52, 41, -18],
  [-87, 90, -2, -24, -41, -51, -57, -59, -62, -65, -68, -71, -75, -78, -76, -71, -67, -60, -54, -43, -10, 12, 34, 62, 69, 74, 76, 78, 79, 79, 80, 80, 80, 78, 74, 66, 55, 44, 33, 23],
  [-91, 92, -9, -35, -54, -68, -74, -78, -83, -86, -86, -86, -85, -84, -82, -80, -75, -67, -56, -42, -16, 23, 45, 58, 70, 74, 76, 76, 77, 80, 80, 81, 79, 78, 76, 75, 69, 57, 42, 14],
  [-89, 93, 4, -45, -50, -59, -65, -70, -72, -73, -75, -76, -77, -76, -74, -66, -60, -52, -36, -20, 1, 28, 46, 54, 61, 71, 74, 77, 78, 79, 80, 80, 79, 77, 76, 66, 57, 48, 37, 19],
  [-103, 99, -6, -32, -46, -53, -65, -73, -81, -82, -82, -80, -82, -81, -79, -76, -73, -68, -52, -41, 1, -3, 34, 50, 64, 67, 75, 75, 75, 77, 79, 81, 80, 78, 71, 66, 59, 49, 24, 15],
];
/** The plain round stone that stands in until its picture is there. */
const ROUND: readonly number[] = [-95, 95, ...[-1, 1].flatMap((up) => Array.from({ length: STRANDS + 1 }, (_, i) =>
  Math.round(up * 82 * Math.sqrt(1 - ((i - STRANDS / 2) / (STRANDS / 2)) ** 2))))];
const stoneOf = (o: GeodeDrawOptions): readonly number[] => (shellOf(o).img && STONES[o.tier - 1]) || ROUND;

/** The gold's outline at this moment, in radii from the rock's middle: across, top and foot of every strand. */
const across = new Float32Array(STRANDS + 1);
const crest = new Float32Array(STRANDS + 1);
const hem = new Float32Array(STRANDS + 1);

/** `k` 0 is the stone as it stood, 1 a flat puddle: the shoulders slip first and the foot spreads, so it sinks as a mound. */
function slump(stone: readonly number[], k: number, lean: number): void {
  const left = stone[0]! / 100;
  const wide = (stone[1]! - stone[0]!) / 100;
  const spread = k * k * (3 - 2 * k);
  // first of all its foot fills out and sits down on the bench
  const sit = easeOutCubic(clamp(k / 0.24, 0, 1));
  for (let i = 0; i <= STRANDS; i++) {
    const s = (i / STRANDS) * 2 - 1;
    const thin = Math.sqrt(1 - s * s);
    // some strands are quicker than others: soft lobes, gone again at both ends
    const lobe = 0.16 * Math.sin(s * 5.2 + lean) + 0.08 * Math.sin(s * 10.4 + lean * 2);
    // the very edge lets go at once: gold has no upright walls
    const rim = s ** 8;
    const slip = clamp(k * (1 + (0.5 * s * s + 4 * rim + lobe) * (1 - k)), 0, 1);
    const from = stone[2 + i]! / 100;
    const foot = stone[3 + STRANDS + i]! / 100;
    const fall = slip * slip * (2.2 - 1.2 * slip);
    // (the edge runs outwards only as it comes down to the bench)
    across[i] = (left + (wide * i) / STRANDS) * (1 - spread) + s * 1.2 * spread + s * 0.16 * rim * fall * Math.sin(Math.min(1, k * 1.5) * Math.PI);
    crest[i] = from + (FLOOR - 0.04 - 0.05 * thin - from) * fall;
    hem[i] = Math.max(crest[i]!, foot + (FLOOR + 0.1 * thin - foot) * (sit + (fall - sit) * rim));
  }
}

/** One smooth line along the strands; `on` carries on from where the path is. */
function follow(c: Ctx, line: Float32Array, back: boolean, on: boolean): void {
  const at = (i: number): number => (back ? STRANDS - i : i);
  if (on) c.lineTo(across[at(0)]!, line[at(0)]!);
  else c.moveTo(across[at(0)]!, line[at(0)]!);
  for (let i = 1; i < STRANDS; i++) {
    const a = at(i);
    const b = at(i + 1);
    c.quadraticCurveTo(across[a]!, line[a]!, (across[a]! + across[b]!) / 2, (line[a]! + line[b]!) / 2);
  }
  c.lineTo(across[at(STRANDS)]!, line[at(STRANDS)]!);
}
function outline(c: Ctx): void {
  c.beginPath();
  follow(c, crest, false, false);
  follow(c, hem, true, true);
  c.closePath();
}

/** A long wet light that runs out to nothing at both ends. */
function gleam(c: Ctx, x: number, y: number, long: number, w: number, bend: number): void {
  c.beginPath();
  c.moveTo(x, y);
  c.quadraticCurveTo(x + bend + w, y + long * 0.45, x + bend * 0.4, y + long);
  c.quadraticCurveTo(x + bend - w, y + long * 0.45, x, y);
  c.fill();
}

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
  c.save();
  // the stone alone: the coins that lie beside it do not melt
  c.setTransform(u, 0, 0, u, BOX_X * u, BOX_TOP * u);
  slump(stoneOf(o), 0, 0);
  outline(c);
  c.clip();
  c.setTransform(1, 0, 0, 1, 0, 0);
  stampShell(c, img, MELT_PX);
  c.globalCompositeOperation = 'source-atop';
  const g = c.createLinearGradient(0, u * 0.7, 0, u * 2.4);
  g.addColorStop(0, '#FFF0A0');
  g.addColorStop(0.3, '#FFCB34');
  g.addColorStop(0.7, '#F9A416');
  g.addColorStop(1, '#D06A06');
  c.globalAlpha = 0.5;
  c.fillStyle = g;
  c.fillRect(0, 0, MELT_PX, MELT_PX);
  c.globalAlpha = 1;
  c.setTransform(u, 0, 0, u, BOX_X * u, BOX_TOP * u);
  c.fillStyle = 'rgba(178,84,4,0.34)';
  for (const [x, y, h] of [[-0.5, -0.2, 0.8], [0.08, -0.3, 0.7], [0.56, -0.2, 0.75]] as const) gleam(c, x, y, h, 0.075, 0.05);
  c.fillStyle = 'rgba(255,253,230,0.92)';
  for (const [x, y, h] of [[-0.62, -0.28, 0.62], [-0.2, -0.56, 0.74], [0.34, -0.5, 0.5], [0.7, -0.12, 0.42]] as const) gleam(c, x, y, h, 0.055, -0.05);
  c.restore();
  return remember(melts, key, out, 3);
}

let gold: HTMLCanvasElement | null = null;
/** The stuff the sinking mound is made of: light on top, deep at the foot, with soft folds. Cut to shape as it is drawn. */
function goldPicture(): HTMLCanvasElement {
  if (gold) return gold;
  const img = makeCanvas(256, 160);
  const c = img.getContext('2d')!;
  const g = c.createLinearGradient(0, 0, 0, 160);
  g.addColorStop(0, '#FFE676');
  g.addColorStop(0.32, '#FFC62C');
  g.addColorStop(0.7, '#F79C12');
  g.addColorStop(1, '#C96404');
  c.fillStyle = g;
  c.fillRect(0, 0, 256, 160);
  // it turns away at both sides
  const side = c.createLinearGradient(0, 0, 256, 0);
  side.addColorStop(0, 'rgba(150,64,0,0.7)');
  side.addColorStop(0.24, 'rgba(190,92,0,0)');
  side.addColorStop(0.72, 'rgba(190,92,0,0)');
  side.addColorStop(1, 'rgba(140,56,0,0.8)');
  c.fillStyle = side;
  c.fillRect(0, 0, 256, 160);
  return (gold = img);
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
const COINS = 9;

/** Tongues that run down the front ahead of the rest: strand, width at the foot (radii), and how early they set off. */
const TONGUES = [[4, 0.12, 0.02], [7, 0.085, 0.16], [11, 0.135, 0], [14, 0.095, 0.12]] as const;
/** The lamp on the crest, the broad light first: from strand, to strand, how far down, how thick, its colour. */
const LIP = [
  [0, 18, 0, 0.3, 'rgba(255,214,84,0.55)'], [1, 13, 0.02, 0.15, 'rgba(255,238,150,0.75)'],
  [2, 9, 0.045, 0.06, '#FFFDE8'], [11, 13, 0.05, 0.045, '#FFFDE8'],
] as const;

/** Light lying along the crest: thick in its middle and gone at both ends, as on anything round and wet. */
function crestLight(c: Ctx, from: number, to: number, dy: number, thick: number): void {
  c.beginPath();
  for (let i = from; i <= to; i++) c.lineTo(across[i]!, crest[i]! + dy);
  for (let i = to; i >= from; i--) c.lineTo(across[i]!, crest[i]! + dy + thick * Math.sin(((i - from) / (to - from)) * Math.PI));
  c.closePath();
  c.fill();
}

function tongue(ctx: Ctx, x: number, top: number, foot: number, w: number): void {
  const neck = w * 0.42;
  ctx.beginPath();
  ctx.moveTo(x - neck, top);
  ctx.quadraticCurveTo(x - neck, (top + foot) / 2, x - w, foot - w);
  ctx.arc(x, foot - w, w, Math.PI, 0, true);
  ctx.quadraticCurveTo(x + neck, (top + foot) / 2, x + neck, top);
  ctx.closePath();
}

/** It runs off the crystal from the top down: the stone's own outline slumps into a mound, and the mound into the pool. */
function runOff(at: FindMoment, o: GeodeDrawOptions): void {
  const { ctx, since: u, reveal } = at;
  const k = clamp(u / MELT, 0, 1);
  if (k >= 1) return;
  ctx.globalAlpha *= clamp((1 - k) / 0.14, 0, 1);
  const base = ctx.globalAlpha;
  slump(stoneOf(o), k, hash(reveal.seed) * TAU);
  let top = 9;
  for (let i = 0; i <= STRANDS; i++) top = Math.min(top, crest[i]!);
  const foot = FLOOR + 0.1;
  ctx.save();
  // as the stone stood, but what runs finds its own level
  ctx.translate(o.x, o.y);
  const own = 1 - clamp(k / 0.4, 0, 1);
  const size = 1 + ((o.look?.scale ?? 1) - 1) * own;
  ctx.rotate((o.look?.tilt ?? 0) * own);
  ctx.scale((flipped(o) ? -size : size) * o.r, size * o.r);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // the ink round it, as round everything that stands on this bench
  ctx.strokeStyle = '#6B2E04';
  ctx.lineWidth = 0.05;
  ctx.beginPath();
  follow(ctx, crest, false, false);
  ctx.stroke();
  // (its foot has none once it runs into the pool: they are one)
  const apart = 1 - clamp(k / 0.35, 0, 1);
  if (apart > 0) {
    ctx.globalAlpha = base * apart;
    ctx.beginPath();
    follow(ctx, hem, false, false);
    ctx.stroke();
    ctx.globalAlpha = base;
  }
  // both ends are round: a drop has no corners
  const bead = 0.062 * clamp(k / 0.2, 0, 1);
  for (let i = 0; i <= STRANDS && bead > 0; i += STRANDS) {
    const bx = across[i]! + (i ? -0.045 : 0.045);
    const by = Math.min(FLOOR + 0.03, hem[i]! - 0.01);
    ctx.beginPath();
    ctx.arc(bx, by, bead + 0.025, 0, TAU);
    ctx.fillStyle = '#6B2E04';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(bx, by, bead, 0, TAU);
    ctx.fillStyle = '#F2A41E';
    ctx.fill();
  }
  ctx.save();
  outline(ctx);
  ctx.clip();
  const l = across[0]! - 0.02;
  ctx.drawImage(goldPicture(), l, top, across[STRANDS]! + 0.02 - l, foot - top);
  // at first it is still the stone everybody knows, only soft
  const known = 1 - clamp((k - 0.1) / 0.6, 0, 1);
  if (known > 0) {
    const stone = stoneOf(o);
    let was = 0;
    for (let i = 0; i <= STRANDS; i++) was = Math.min(was, stone[2 + i]! / 100);
    const tall = (foot - top) / (foot - was);
    const wide = (across[STRANDS]! - across[0]!) / ((stone[1]! - stone[0]!) / 100);
    ctx.globalAlpha = base * known;
    ctx.drawImage(moltenOf(o), -BOX_X * wide, foot - (foot + BOX_TOP) * tall, BOX_W * wide, BOX_W * tall);
    ctx.globalAlpha = base;
  }
  // the light follows the crest itself and is cut by the same outline, so it can never leave the gold
  const wet = clamp(k / 0.12, 0, 1);
  ctx.globalAlpha = base * wet;
  for (const [from, to, dy, thick, color] of LIP) {
    ctx.fillStyle = color;
    crestLight(ctx, from, to, dy, thick);
  }
  // the tongues go under as the mound does
  ctx.globalAlpha = base * clamp((0.92 - k) / 0.3, 0, 1);
  for (const [i, w, late] of TONGUES) {
    const run = clamp((k - 0.06 - late) / 0.42, 0, 1);
    if (run <= 0) continue;
    const from = crest[i]! + 0.05;
    const to = from + (hem[i]! - from + w * 0.6) * run * run;
    const long = to - from;
    if (long < w * 2.2) continue;
    const x = across[i]!;
    tongue(ctx, x + 0.022, from, to + 0.02, w);
    ctx.fillStyle = 'rgba(164,76,2,0.62)';
    ctx.fill();
    tongue(ctx, x, from, to, w);
    ctx.fillStyle = '#FFC93A';
    ctx.fill();
    ctx.fillStyle = 'rgba(255,253,226,0.95)';
    gleam(ctx, x - w * 0.3, from + 0.02, long - w * 1.1, w * 0.3, -w * 0.3);
  }
  ctx.restore();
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
    goldPicture(); // (painted before the frame that needs it)
    onRock(ctx, o);
    ctx.globalAlpha *= k;
    ctx.drawImage(moltenOf(o), -BOX_X * o.r, -BOX_TOP * o.r, BOX_W * o.r, BOX_W * o.r);
  },
  near(at) {
    const { since: u, reveal: r } = at;
    if (u < 0) return;
    // the pool comes out from under the gold that feeds it
    pool(at);
    if (r.rock && !r.mega && !at.calm) runOff(at, r.rock);
  },
});
