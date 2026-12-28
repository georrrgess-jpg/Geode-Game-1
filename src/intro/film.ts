/**
 * The film: one blow wakes a vein in the mountain, the great geode breaks loose, rolls down through the
 * firs and crashes onto the workshop bench. There the clock stops until the player has struck three times.
 *
 * Every scene is two baked pictures, one far and one near, and a few sprites on top. No picture is laid
 * under another that hides it, and nothing here makes a canvas: see WARM_LIGHTS in scene.ts.
 */
import { sprite } from '../render/sprites';
import type { Logo } from './logo';
import { atX, atY, cupX, drawBench, drawFar, HEART, HEART_CUP, heartSize, NEAR, shadowAt, type Room } from './room';
import {
  clamp, drawRays, easeIn, easeInOut, easeOut, easeOutBack, easeSine, glow, hash, lerp, put, RAYS_COOL, span, TAU, twinkle, type Ctx,
} from './scene';
import { drawSmith, drawTitle, type TitleFrame, type TitleLayout, type TitleWho } from './title';

/** Story time in seconds. It stands still at `hold` until the player's third blow. */
export const BEAT = {
  strike: 0.24, pull: 0.5, wide: 1.2, loose: 1.36, slope: 1.6, launch: 2.62, cut: 3, land: 3.24, peek: 3.62, arm: 3.8, hold: 4.2,
} as const;
/** Seconds after the last blow: the held breath, the logo, the change into the title, its menu. */
export const BREATH = 0.14;
export const OPEN = { shards: 0.9, logo: 1.15, title: 1.55, ui: 2, end: 3.6 } as const;
/** Seconds after the opening at which the first crystal has landed in its cup: from then on the shelf shows it. */
export const HEART_HOME = 1.95;
export const BLOWS = 3;
export const WIND = 0.09;
export const SLAM = 0.08;

export interface FilmFrame extends TitleFrame {
  /** Story time. */
  u: number;
  /** Seconds since the gate was tapped, or -1. */
  started: number;
  /** How far the logo over the first picture has come up, 0..1. */
  sign: number;
  /** Blows landed, and seconds since the last one. */
  blows: number;
  hit: number;
  /** Seconds into a blow, or -1. */
  swing: number;
  /** Seconds since the shell gave, or -1. */
  open: number;
}

// ---------- the mountain ----------

interface Shot {
  name: string;
  w: number;
  h: number;
}
const CRAG: Shot = { name: 'intro/gate', w: 1080, h: 1920 };
const PEAK: Shot = { name: 'intro/film_peak', w: 1080, h: 1920 };
/** Shares of their pictures: where the pick lands, the vein's root, the perch, and the workshop's roof. */
const STRUCK = { u: 0.472, v: 0.547 };
const ROOT = { u: 0.43, v: 0.71 };
const PERCH = { u: 0.574, v: 0.312 };
/** Where coloured crystals sit in the crag (art/intro.py, ROCK_CRYSTALS), and the light each gives. */
const ROCK_GEMS: ReadonlyArray<readonly [number, number, string]> = [
  [0.61, 0.345, '255,90,180'], [0.49, 0.42, '255,190,70'], [0.555, 0.56, '180,110,255'], [0.705, 0.585, '255,205,80'], [0.335, 0.685, '255,110,130'],
  [0.265, 0.725, '150,120,255'],
];
const CABIN = { u: 0.632, v: 0.775 };

interface Placed {
  x: number;
  y: number;
  w: number;
  h: number;
}
const placed: Placed = { x: 0, y: 0, w: 0, h: 0 };

/** The picture covering the screen, `zoom` times as large, with its point (u, v) as near to (sx, sy) as its edges allow. */
function cover(s: Shot, w: number, h: number, zoom: number, u: number, v: number, sx: number, sy: number): Placed {
  const k = Math.max(w / s.w, h / s.h) * zoom;
  placed.w = s.w * k;
  placed.h = s.h * k;
  placed.x = clamp(sx - u * placed.w, w - placed.w, 0);
  placed.y = clamp(sy - v * placed.h, h - placed.h, 0);
  return placed;
}

/** How much closer the crag is than the mountain it belongs to. */
const CLOSER = 6;
const CRAG_ZOOM = 1.6;

function drawMountain(ctx: Ctx, w: number, h: number, f: FilmFrame): void {
  const { u, time } = f;
  const gate = f.started < 0;
  const jolt = gate ? 0 : Math.exp(-Math.max(0, u - BEAT.strike) * 9) * (u >= BEAT.strike ? 9 : 0);
  const sx = Math.sin(u * 90) * jolt;
  const sy = Math.cos(u * 77) * jolt;
  const away = easeInOut(span(u, BEAT.pull, BEAT.wide));
  const ratio = Math.exp(-Math.log(CLOSER) * away); // 1 close, 1 / CLOSER when the whole mountain is seen
  const fall = easeIn(span(u, BEAT.loose + 0.04, BEAT.slope + 0.2));
  const run = easeSine(span(u, BEAT.slope, BEAT.launch));
  const home = easeInOut(span(u, BEAT.launch, BEAT.cut));
  const crag = clamp((ratio * CRAG_ZOOM - 1) / 0.45);

  ctx.save();
  ctx.translate(sx, sy);
  if (crag < 1 || !sprite(CRAG.name)) {
    const zoom = ratio * CLOSER * (1 + fall * 0.75 + home * 1.5);
    const p = cover(PEAK, w, h, zoom,
      lerp(lerp(ROOT.u, 0.5, away), CABIN.u, home), lerp(lerp(lerp(ROOT.v, 0.5, away), 0.66 + run * 0.05, fall), CABIN.v, home), w / 2, h * lerp(0.5, 0.56, home));
    const img = sprite(PEAK.name);
    if (img) ctx.drawImage(img, p.x - 10, p.y - 10, p.w + 20, p.h + 20);
    // the vein climbs from its root to the perch
    const lit = sprite('intro/film_run');
    const climb = easeSine(span(u, 0.78, 1.32));
    if (lit && climb > 0 && u < BEAT.slope + 0.07) {
      const low = 0.74;
      const top = lerp(low, 0.29, climb);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 1 - span(u, BEAT.slope - 0.1, BEAT.slope + 0.1);
      ctx.drawImage(lit, 0, top * lit.naturalHeight, lit.naturalWidth, (low - top) * lit.naturalHeight, p.x - 10, p.y - 10 + top * (p.h + 20), p.w + 20, (low - top) * (p.h + 20));
      const hx = p.x + p.w * lerp(0.43, PERCH.u, climb);
      if (climb < 1) glow(ctx, hx, p.y + top * p.h, 26 + ratio * 60, '110,240,215', 0.9);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    if (u > 0.72 && u < BEAT.slope + 0.12) drawPerched(ctx, p, w, h, f);
  }
  if (crag > 0) {
    ctx.globalAlpha = crag;
    const p = cover(CRAG, w, h, ratio * CRAG_ZOOM * (gate ? 1 : 1 + 0.03 * Math.exp(-Math.max(0, u - BEAT.strike) * 6)), STRUCK.u, STRUCK.v, w / 2, h / 2);
    const img = sprite(CRAG.name);
    if (img) ctx.drawImage(img, p.x - 10, p.y - 10, p.w + 20, p.h + 20);
    const cx = p.x + STRUCK.u * p.w;
    const cy = p.y + STRUCK.v * p.h;
    const lit = sprite('intro/film_vein');
    // before the first tap the seam breathes light; it holds its breath as the pick swings, and the blow wakes it for good
    const beat = f.calm ? 0.75 : 0.5 + 0.5 * Math.sin(time * 2);
    const breath = gate ? 1 : 1 - span(u, 0, BEAT.strike);
    if (breath > 0) {
      ctx.globalCompositeOperation = 'lighter';
      if (lit) {
        ctx.globalAlpha = breath * (0.62 + beat * 0.38);
        ctx.drawImage(lit, p.x - 10, p.y - 10, p.w + 20, p.h + 20);
        ctx.globalAlpha = crag;
      }
      glow(ctx, cx, cy, h * 0.13, '110,240,215', breath * (0.3 + beat * 0.3));
      twinkle(ctx, cx, cy, h * 0.045 * (0.6 + beat * 0.6), '#D8FFF4', breath * (0.6 + beat * 0.4));
      for (const [sparkU, sparkV, tint] of ROCK_GEMS) {
        const turn = f.calm ? 0.4 : Math.max(0, Math.sin(time * 1.3 + sparkU * 40));
        glow(ctx, p.x + sparkU * p.w, p.y + sparkV * p.h, h * 0.06, tint, breath * (0.22 + 0.3 * turn));
        if (turn > 0.5) twinkle(ctx, p.x + sparkU * p.w, p.y + (sparkV - 0.012) * p.h, h * 0.024 * turn, '#FFFFFF', breath * (turn - 0.5) * 2);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    const reach = easeOut(span(u, BEAT.strike, BEAT.strike + 0.55)) * p.h * 0.75;
    if (lit && reach > 1) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, reach, 0, TAU);
      ctx.clip();
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(lit, p.x - 10, p.y - 10, p.w + 20, p.h + 20);
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    if (!gate) {
      if (u >= BEAT.strike) drawSparks(ctx, cx, cy, h * 0.42, u - BEAT.strike, 22, 1);
      drawPick(ctx, cx, cy, h, u, crag);
    }
  }
  ctx.restore();
}

/** The pick comes in from the upper right and bites. Its left point meets the rock. */
function drawPick(ctx: Ctx, x: number, y: number, h: number, u: number, alpha: number): void {
  const img = sprite('intro/film_pick');
  if (!img) return;
  const size = h * 0.62;
  const back = easeOut(span(u, 0, 0.1));
  const down = easeIn(span(u, 0.1, BEAT.strike));
  const off = easeOut(span(u, BEAT.strike + 0.08, BEAT.strike + 0.4));
  const turn = lerp(lerp(0.5, 0.78, back), -0.42, down) + off * 0.5;
  const one = (a: number, k: number): void => {
    ctx.save();
    ctx.translate(x + off * h * 0.16, y - off * h * 0.1);
    ctx.globalAlpha *= k;
    // it turns about the hands, far to the lower right
    ctx.translate(size * 0.78, size * 0.52);
    ctx.rotate(a + 0.42);
    ctx.translate(-size * 0.78, -size * 0.52);
    ctx.rotate(-0.42);
    ctx.drawImage(img, -size * 0.09, -size * 0.31, size, size);
    ctx.restore();
  };
  const fade = alpha * (1 - span(u, BEAT.strike + 0.22, BEAT.strike + 0.42));
  if (fade <= 0) return;
  if (down > 0 && down < 1) for (let i = 2; i >= 1; i--) one(turn + i * 0.16, 0.2 * fade);
  one(turn, fade);
}

/** The great geode on its perch: the vein reaches it, it wakes, and tips. */
function drawPerched(ctx: Ctx, p: Placed, w: number, h: number, f: FilmFrame): void {
  const { u, time } = f;
  const R = (p.w / 7.2) * 0.62;
  const wake = span(u, 1.24, BEAT.loose);
  const go = span(u, BEAT.loose, BEAT.slope + 0.12);
  const x = lerp(p.x + PERCH.u * p.w, w * 0.46, easeIn(go));
  const y = p.y + PERCH.v * p.h - R * 0.75 - Math.sin(Math.min(1, go * 2.2) * Math.PI) * R * 0.5 + easeIn(go) * (h * 0.5);
  if (wake > 0 && !f.lean) drawRays(ctx, x, y, R * (2.4 + wake * 1.6), time * 3, wake * (1 - go * 1.7) * 0.7, RAYS_COOL, 12);
  drawGeode(ctx, x, y, R * (1 + easeIn(go) * 0.5), 0.25 + wake * 0.75, wake * (1 - go), go * -2.4);
  if (u > BEAT.loose) drawChips(ctx, x, p.y + PERCH.v * p.h, R * 0.9, u - BEAT.loose, 8);
}

// ---------- the slope ----------

/** The hillside picture: its size, how many units it is wide, and the row of the turf the stone rolls on. */
const SLOPE = { w: 2048, h: 649, units: 16.4, turf: 0.6 };
const TILT = 0.2;

function drawSlope(ctx: Ctx, w: number, h: number, f: FilmFrame): void {
  const { u } = f;
  const img = sprite('intro/film_slope');
  const U = Math.max(h * 0.18, w * 0.12);
  const W = SLOPE.units * U;
  const H = (W * SLOPE.h) / SLOPE.w;
  const come = easeOut(span(u, BEAT.slope - 0.06, BEAT.slope + 0.2));
  const go = easeIn(span(u, BEAT.launch, BEAT.cut - 0.04));
  const t = span(u, BEAT.slope, BEAT.cut);
  const cx = w * 0.46;
  const line = h * 0.68;
  const over = w * 0.1;
  const slide = lerp(over, W - w - over * 2.4, t);
  ctx.save();
  ctx.translate(cx, line);
  ctx.rotate(TILT);
  if (img && (come > 0 || go < 1)) {
    ctx.drawImage(img, -cx - slide, -H * SLOPE.turf + (1 - come) * H * 0.9 + go * h * 0.8, W, H);
  }
  ctx.restore();

  // three bounces, and then it is thrown clear of the hill
  const R = U * 0.55;
  const hops: ReadonlyArray<readonly [number, number, number]> = [[BEAT.slope + 0.14, 1.98, 0.75], [1.98, 2.34, 0.95], [2.34, BEAT.launch, 0.5]];
  let up = 0;
  let last = -1;
  for (const [a, b, high] of hops) {
    if (u >= a && u < b) up = Math.sin(((u - a) / (b - a)) * Math.PI) * high * U;
    if (u >= a) last = a;
  }
  const drop = 1 - span(u, BEAT.slope, BEAT.slope + 0.14);
  const away = span(u, BEAT.launch, BEAT.cut);
  const roll = -2 + (u - BEAT.slope) * 7.5;
  const x = lerp(cx, w * 0.5, away);
  const y = lerp(line - R * 0.72 - up - drop * h * 0.16, h * 0.54, easeIn(away)) - Math.sin(away * Math.PI) * h * 0.26;
  const size = R * lerp(1.12, 0.2, easeIn(away)) * (1 + Math.sin(away * Math.PI) * 0.5);
  if (away <= 0) shadowAt(ctx, x, line + R * 0.1, R * (1.1 - up / (U * 3)), 0.6 * come);
  if (last > 0 && u - last < 0.5) {
    const age = u - last;
    drawPuff(ctx, x - age * w * 0.9, line + R * 0.12 - age * h * 0.02, R * 1.2, age / 0.5);
    drawChips(ctx, x, line, R * 0.7, age, 7);
  }
  drawGeode(ctx, x, y, size, 0.7, 0, roll, false);
  if (u > BEAT.cut - 0.07) glow(ctx, w * 0.5, h * 0.54, h * 0.2 * span(u, BEAT.cut - 0.07, BEAT.cut), '255,226,170', 0.8);
}

// ---------- the great geode ----------

/** The boulder inside its picture: the share of the width it fills, and its middle's offset from the picture's. */
const ROCK = { fill: 0.715, dx: -0.003, dy: 0.1 };
const HALF = { fill: 0.58, dx: -0.05, dy: -0.016, box: [0.13, 0.165, 0.63, 0.625] as const };

/** Centred on (x, y) with radius r. `light` is the glow of its veins, `shake` 0..1 its tension. */
function drawGeode(ctx: Ctx, x: number, y: number, r: number, light: number, shake = 0, turn = 0, upright = true): void {
  const size = (r * 2) / ROCK.fill;
  ctx.save();
  ctx.translate(x + Math.sin(light * 61 + x) * r * 0.02 * shake, y);
  if (!upright || turn) ctx.rotate(turn);
  put(ctx, sprite('intro/film_geode'), -ROCK.dx * size, -ROCK.dy * size, size);
  ctx.globalCompositeOperation = 'lighter';
  put(ctx, sprite('intro/film_veins'), -ROCK.dx * size, -ROCK.dy * size, size, size, 0, false, light * 0.42);
  ctx.restore();
}

/** Jagged seams in radii from the middle of the stone: what each of the first two blows opens. */
type Seam = ReadonlyArray<readonly [number, number]>;
const SEAMS: ReadonlyArray<readonly Seam[]> = [
  [[[0.08, -0.8], [0.02, -0.56], [0.13, -0.36], [0.02, -0.12]], [[0.13, -0.36], [0.3, -0.26]]],
  [
    [[0.08, -0.86], [0.02, -0.56], [0.13, -0.36], [0.02, -0.12], [0.11, 0.12], [-0.03, 0.34], [0.07, 0.56], [0, 0.84]],
    [[0.13, -0.36], [0.34, -0.24], [0.44, -0.03], [0.66, 0.04], [0.92, 0.02]],
    [[0.02, -0.56], [-0.17, -0.47], [-0.32, -0.28], [-0.6, -0.26], [-0.88, -0.1]],
    [[0.02, -0.12], [-0.2, 0], [-0.32, 0.23], [-0.62, 0.36], [-0.8, 0.5]], [[0.11, 0.12], [0.34, 0.3], [0.44, 0.52], [0.62, 0.66]],
  ],
];

/** Seams drawn up to `k` of their length; the first is open for `first` of it already. */
function seams(ctx: Ctx, list: readonly Seam[], r: number, k: number, first = 0): void {
  ctx.beginPath();
  for (const pts of list) {
    const last = (pts.length - 1) * (pts === list[0] ? Math.max(k, first) : k);
    ctx.moveTo(pts[0]![0] * r, pts[0]![1] * r);
    for (let i = 1; i < pts.length; i++) {
      const part = clamp(last - i + 1);
      if (part <= 0) break;
      const [ax, ay] = pts[i - 1]!;
      const [bx, by] = pts[i]!;
      ctx.lineTo(lerp(ax, bx, part) * r, lerp(ay, by, part) * r);
    }
  }
  ctx.stroke();
}

/** The cracks the player has made: a hairline first, then seams to the edge with teal and gold behind them. */
function drawCracks(ctx: Ctx, x: number, y: number, r: number, f: FilmFrame): void {
  const { blows, hit, time } = f;
  if (blows < 1) return;
  const grow = blows === BLOWS ? 1 : easeOut(span(hit, 0.04, 0.22));
  const list = SEAMS[Math.min(blows, SEAMS.length) - 1]!;
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';
  if (blows === 1) {
    ctx.strokeStyle = 'rgba(42,19,12,0.9)';
    ctx.lineWidth = r * 0.05;
    seams(ctx, list, r, grow);
    ctx.strokeStyle = '#FFF3C4';
    ctx.lineWidth = r * 0.016;
    seams(ctx, list, r, grow);
    ctx.restore();
    return;
  }
  const beat = f.calm ? 0.8 : 0.8 + 0.2 * Math.sin(time * 6);
  ctx.strokeStyle = 'rgba(42,19,12,0.95)';
  ctx.lineWidth = r * 0.075;
  seams(ctx, list, r, grow, 0.42);
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < list.length; i++) {
    const one = list[i]!;
    const [ex, ey] = one[Math.min(one.length - 1, 3)]!;
    glow(ctx, ex * r, ey * r, r * 0.26, i % 2 ? '110,240,215' : '255,196,96', 0.75 * beat * grow);
  }
  ctx.strokeStyle = `rgba(44,232,204,${0.7 * beat})`;
  ctx.lineWidth = r * 0.05;
  seams(ctx, list, r, grow, 0.42);
  ctx.strokeStyle = 'rgba(255,196,96,0.85)';
  ctx.lineWidth = r * 0.018;
  seams(ctx, list, r, grow, 0.42);
  if (!f.lean) {
    for (let i = 0; i < 6; i++) {
      const t = (time * 0.8 + hash(i + 4)) % 1;
      const [px, py] = list[i % list.length]![2]!;
      twinkle(ctx, (px + (hash(i + 6) - 0.5) * 0.7 * t) * r, (py - t * 0.6) * r, r * 0.1 * Math.sin(t * Math.PI), i % 2 ? '#BFFFF0' : '#FFE09A', Math.sin(t * Math.PI));
    }
  }
  ctx.restore();
}

// ---------- the workshop ----------

export interface Stone {
  x: number;
  y: number;
  r: number;
}

/** The great geode on the pad of the bench. */
export function stoneOf(r: Room): Stone {
  const R = r.unit * (r.w > r.h * 1.1 ? 1.32 : 1.22);
  return { x: atX(r, r.shape.pad[0]), y: atY(r, r.shape.pad[1]) + r.unit * 0.2 - R * 0.84, r: R };
}

/** The hammer's picture: where it is gripped, and its striking face from the middle. */
const GRIP = 0.83;
const HEAD_UP = 0.53;
const FACE_OUT = 0.3;
const HIT_TURN = -1.2;

interface Pose {
  x: number;
  y: number;
  a: number;
}
const pose: Pose = { x: 0, y: 0, a: 0 };

function between(ax: number, ay: number, aa: number, bx: number, by: number, ba: number, k: number): void {
  pose.x = lerp(ax, bx, k);
  pose.y = lerp(ay, by, k);
  pose.a = lerp(aa, ba, k);
}

function drawFilmHammer(ctx: Ctx, s: Stone, w: number, f: FilmFrame): void {
  const img = sprite('hammer/brass') ?? sprite('hammer/wood');
  if (!img || f.open > 0.5) return;
  const R = s.r;
  const size = R * 1.9;
  const upX = Math.min(w - R * 0.3, s.x + R * 0.98);
  const upY = s.y - R * 0.3;
  const windX = upX + R * 0.1;
  const windY = upY - R * 0.28;
  // where the grip must be for the face to land on the crown
  const c = Math.cos(HIT_TURN);
  const n = Math.sin(HIT_TURN);
  const hitX = s.x + R * 0.1 - (-FACE_OUT * size * c + HEAD_UP * size * n);
  const hitY = s.y - R * 0.74 - (-FACE_OUT * size * n - HEAD_UP * size * c);
  let ghosts = 0;
  let alpha = 1;
  if (f.open >= 0 || (f.blows === BLOWS && f.swing < 0)) {
    // the last blow throws it clear
    const k = easeOut(clamp(f.open / 0.45));
    between(hitX, hitY, HIT_TURN, hitX + R * 1.6, hitY - R * 1.1, HIT_TURN + 2.4, k);
    alpha = 1 - easeIn(k);
  } else if (f.swing >= 0) {
    if (f.swing < WIND) between(upX, upY, 0.12, windX, windY, 0.52, easeOut(f.swing / WIND));
    else {
      ghosts = easeIn(clamp((f.swing - WIND) / SLAM));
      between(windX, windY, 0.52, hitX, hitY, HIT_TURN, ghosts);
    }
  } else {
    const back = f.blows > 0 ? easeInOut(clamp((f.hit - 0.05) / 0.3)) : 1;
    const come = easeOutBack(span(f.u, BEAT.arm, BEAT.hold), 1.3);
    const sway = f.calm ? 0 : Math.sin(f.time * 2.4) * 0.05;
    if (back < 1) between(hitX, hitY, HIT_TURN, upX, upY, 0.12, back);
    else between(w + size, upY + R * 0.5, 2.6, upX, upY, 0.12 + sway, come);
  }
  const one = (turn: number, k: number): void => {
    ctx.save();
    ctx.translate(pose.x, pose.y);
    ctx.rotate(turn);
    ctx.globalAlpha *= k;
    ctx.drawImage(img, -size / 2, -size * GRIP, size, size);
    ctx.restore();
  };
  if (ghosts > 0) for (let i = f.lean ? 1 : 3; i >= 1; i--) one(pose.a + i * 0.26 * ghosts, 0.16);
  if (alpha > 0) one(pose.a, alpha);
}

/** He keeps behind the stone, looks out from its left, and ducks at every blow. */
function drawPeeping(ctx: Ctx, s: Stone, l: TitleLayout, r: Room, f: FilmFrame): void {
  if (f.u < BEAT.peek && f.open < 0) return;
  const size = l.buddy.size * 1.3;
  const foot = atY(r, r.shape.pad[1]) - r.unit * 0.12;
  const outX = Math.max(size * 0.3, s.x - s.r * 1.12);
  if (f.open >= 0) {
    // over the bench to his own place, in one glad jump
    const k = span(f.open, 0.12, 0.75);
    const x = lerp(outX, l.buddy.x, easeInOut(k));
    const y = lerp(foot, l.buddy.y, k) - Math.sin(k * Math.PI) * r.unit * 2.1;
    if (k >= 1) shadowAt(ctx, x, l.buddy.y, size * 0.28, 0.6);
    drawSmith(ctx, 'cheer', x, y, size, Math.sin(k * Math.PI) * 0.25);
    return;
  }
  const duck = f.blows > 0 ? 1 - easeOutBack(span(f.hit, 0.3, 0.62), 1.4) : 0;
  const swing = f.swing >= 0 ? span(f.swing, 0, WIND) : 0;
  const hide = f.u < BEAT.hold ? 1 - easeOutBack(span(f.u, BEAT.peek, BEAT.peek + 0.34), 1.5) : Math.max(duck, swing);
  const x = lerp(outX, s.x - s.r * 0.3, clamp(hide, -0.15, 1));
  const blink = f.time % 2.3 < 0.13 && !f.calm;
  drawSmith(ctx, blink ? 'blink' : 'stand', x, foot, size, -0.16 * (1 - clamp(hide)));
}

function drawLamps(ctx: Ctx, r: Room, f: FilmFrame): void {
  const img = sprite('intro/film_lantern');
  if (!img) return;
  // up and out of the way before the logo comes
  const lift = f.open < 0 ? 0 : easeIn(span(f.open, 0.55, 0.95));
  if (lift >= 1) return;
  const w = r.unit * 0.7;
  const h = (w * 484) / 200;
  const since = Math.max(0, f.u - BEAT.land);
  const hit = f.blows > 0 ? Math.exp(-f.hit * 1.6) * 0.05 * f.blows : 0;
  const swing = f.calm ? 0 : (f.u >= BEAT.land ? 0.3 * Math.exp(-since * 1.5) * Math.cos(since * 6.4) : 0) + hit * Math.cos(f.hit * 8) + Math.sin(f.time * 1.1) * 0.012;
  const reach = r.w > r.h * 1.1 ? 2.6 : 1.75;
  for (const side of [-1, 1] as const) {
    ctx.save();
    ctx.translate(clamp(atX(r, r.shape.pad[0]) + side * r.unit * reach, w * 0.5, r.w - w * 0.5), -h * 0.12 - lift * h);
    ctx.rotate(swing * (side < 0 ? 1 : 0.82));
    ctx.drawImage(img, -w / 2, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, 0, h * 0.72, w * 1.3, '255,196,96', 0.42 * f.light);
    ctx.restore();
  }
}

/** The shell gone: its halves thrown aside, and the great crystal rising from between them. */
function drawOpened(ctx: Ctx, s: Stone, r: Room, f: FilmFrame): void {
  const age = f.open;
  const { r: R, x } = s;
  const wide = easeOutBack(span(age, 0, 0.42), 1.25);
  const leave = easeIn(span(age, 1.12, OPEN.title));
  const fresh = 1 - span(age, 0, 0.9);
  if (!f.lean) drawRays(ctx, x, s.y - R * 0.3, R * (1.2 + span(age, 0, 0.3) * 0.6), f.time * 3 + age, 0.35 + fresh * 0.4 - leave * 0.4, RAYS_COOL, 12);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  // light, not a white screen: never more than a third of the way to white
  glow(ctx, x, s.y - R * 0.2, R * 1.35, '255,244,214', 0.34 * fresh ** 2);
  ctx.restore();
  const half = sprite('intro/film_half');
  const size = (R * 1.86) / HALF.fill;
  if (leave < 1) {
    for (const side of [-1, 1] as const) {
      const hx = x + side * (R * (0.12 + 0.95 * wide) + leave * r.w * 0.8);
      shadowAt(ctx, hx, s.y + R * 0.84, R * 0.8, 0.7 * (1 - leave));
      if (!half) continue;
      ctx.save();
      ctx.translate(hx + side * HALF.dx * size, s.y - HALF.dy * size + leave * R * 0.3);
      ctx.rotate(side * (0.03 + 0.12 * wide + leave * 0.7));
      ctx.scale(-side, 1);
      // only the part of the picture the stone fills: its empty margins would cost half a screen of paint
      const { naturalWidth: iw, naturalHeight: ih } = half;
      const [l, t, w, h] = HALF.box;
      ctx.drawImage(half, l * iw, t * ih, w * iw, h * ih, (l - 0.5) * size, (t - 0.5) * size, w * size, h * size);
      ctx.restore();
    }
  }
}

/** Five slivers side by side in one picture, and how wide each is. */
const SLIVERS = 5;
const SLIVER = 112;

/** A gleam that runs over the crystal's face from the foot to the tip. */
function drawSweep(ctx: Ctx, x: number, y: number, size: number, k: number): void {
  if (k <= 0 || k >= 1) return;
  const a = Math.sin(k * Math.PI);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const at = y + size * (0.3 - 0.62 * k);
  glow(ctx, x + size * (0.1 - 0.16 * k), at, size * 0.24, '255,244,214', 0.75 * a, 0.45);
  twinkle(ctx, x - size * 0.05, at - size * 0.04, size * 0.22 * a, '#FFFFFF', a);
  ctx.restore();
}

/** The crystal of the great geode: it rises, sheds the slivers that become the logo, and goes to its place on the shelf. */
export function drawHeart(ctx: Ctx, s: Stone, r: Room, l: TitleLayout, f: FilmFrame): void {
  const img = sprite('intro/title_heart');
  const age = f.open;
  if (!img || age < 0.03) return;
  const { r: R, x } = s;
  const rise = easeOutBack(span(age, 0.03, 0.5), 1.3);
  const home = easeInOut(span(age, 1.4, HEART_HOME));
  if (home >= 1) return; // from here on it stands in its cup (HEART_HOME)
  const midY = s.y - R * (0.1 + 0.55 * rise);
  // it lands exactly as the title will show it: same size, foot on the shelf
  const there = heartSize(r, f.under);
  const cupY = atY(r, r.shape.cups[2]) - there * (HEART.foot - 0.5);
  const hx = lerp(x, cupX(r, HEART_CUP), home);
  const hy = lerp(midY, cupY, home) - Math.sin(home * Math.PI) * r.unit * 0.5;
  const size = lerp(R * 1.25 * rise, there, home);
  const pulse = 1 + 0.05 * Math.sin(age * 9) * (1 - home);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, hx, hy, size * 0.6, '110,240,215', 0.5 * (1 - home * 0.6));
  ctx.restore();
  put(ctx, img, hx, hy, size * pulse, size * pulse, Math.sin(age * 2) * 0.05 * (1 - home));
  drawSweep(ctx, hx, hy, size, span(age, 0.55, 1.1));
  // slivers fly up and gather where the letters will stand
  const slivers = sprite('intro/film_slivers');
  for (let i = 0; i < 16; i++) {
    const t = span(age, OPEN.shards - 0.25 + (i % 5) * 0.035, OPEN.logo + 0.12 + (i % 4) * 0.05);
    if (t <= 0 || t >= 1) continue;
    const e = easeInOut(t);
    const a = (i / 16) * TAU;
    const out = Math.sin(t * Math.PI) * R * 0.9;
    const tx = l.logo.x + ((i + 0.5) / 16 - 0.5) * l.logo.w * 0.8;
    const ty = l.logo.y + (i % 2 ? 0.11 : -0.13) * l.logo.w;
    const px = lerp(x, tx, e) + Math.cos(a) * out;
    const py = lerp(midY, ty, e) + Math.sin(a) * out * 0.5;
    if (!slivers) continue;
    const big = R * (0.26 + 0.2 * hash(i + 21)) * (0.7 + 0.5 * Math.sin(t * Math.PI));
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(a + t * (i % 2 ? 4 : -3.4));
    ctx.drawImage(slivers, (i % SLIVERS) * SLIVER, 0, SLIVER, SLIVER, -big / 2, -big / 2, big, big);
    ctx.restore();
  }
}

function drawWorkshop(ctx: Ctx, r: Room, l: TitleLayout, who: TitleWho, shelf: (string | null)[], f: FilmFrame): void {
  const { u } = f;
  const s = stoneOf(r);
  const R = s.r;
  // the camera: thrown back by the crash, closer for the last blow
  const enter = 1 - easeOut(span(u, BEAT.cut, BEAT.cut + 0.55));
  const last = f.blows === BLOWS ? (f.open < 0 ? easeOut(clamp(f.hit / BREATH)) : 1 - easeInOut(span(f.open, 0.5, 1.2))) : 0;
  const lean = f.blows * 0.012 * (f.open < 0 ? 1 : last);
  const zoom = 1 + enter * 0.24 + last * 0.08 + lean;
  const jolt = (u >= BEAT.land && f.blows === 0 ? 10 * Math.exp(-(u - BEAT.land) * 8) : 0)
    + (f.blows > 0 && f.blows < BLOWS && f.hit > 0.04 ? (2 + f.blows * 3) * Math.exp(-(f.hit - 0.04) * 11) : 0)
    + (f.open >= 0 ? 12 * Math.exp(-f.open * 9) : 0);
  const shake = f.calm ? 0 : jolt;
  ctx.save();
  ctx.translate(s.x + Math.sin(f.time * 83) * shake, s.y + Math.cos(f.time * 71) * shake);
  ctx.scale(zoom, zoom);
  ctx.translate(-s.x, -s.y);
  drawFar(ctx, r, f, shelf, () => 0);
  drawLamps(ctx, r, f);
  drawBench(ctx, r, f);
  ctx.translate(f.tilt.x * NEAR, f.tilt.y * NEAR * 0.6);

  if (f.open >= 0) {
    drawPeeping(ctx, s, l, r, f); // his jump is behind it all: the halves uncover him
    drawOpened(ctx, s, r, f);
    drawHeart(ctx, s, r, l, f);
    drawChips(ctx, s.x, s.y - R * 0.2, R, f.open, f.lean ? 8 : 16, 1.5);
    drawSparks(ctx, s.x, s.y - R * 0.2, R * 3.4, f.open, f.lean ? 14 : 30, 1.25);
    drawFilmHammer(ctx, s, r.w, f);
    ctx.restore();
    return;
  }

  drawPeeping(ctx, s, l, r, f);
  // it falls from the roof, and settles in two short hops
  const drop = u < BEAT.land ? (1 - easeIn(span(u, BEAT.cut, BEAT.land))) * (s.y + R * 2)
    : u < 3.5 ? Math.sin(((u - BEAT.land) / (3.5 - BEAT.land)) * Math.PI) * R * 0.34
      : u < 3.66 ? Math.sin(((u - 3.5) / 0.16) * Math.PI) * R * 0.08 : 0;
  // the second blow lifts it off the bench
  const jump = f.blows === 2 && f.hit > 0.04 && f.hit < 0.26 ? Math.sin(((f.hit - 0.04) / 0.22) * Math.PI) * 10 : 0;
  const give = f.blows > 0 && !f.calm ? Math.exp(-f.hit * 12) * 0.03 : 0;
  const turn = u < 3.66 ? (3.66 - u) * -0.5 : 0;
  shadowAt(ctx, s.x, s.y + R * 0.84, R * 1.35 * (1 - clamp(drop / (R * 5)) * 0.6), 0.8);
  const y = s.y - drop - jump;
  const heart = f.blows > 1 ? 1 : f.blows > 0 ? 0.5 : 0.3 + (f.calm ? 0 : 0.14 * Math.sin(f.time * 2.6));
  const tremble = f.blows === 2 && !f.calm ? Math.sin(f.time * 58) * R * 0.007 : 0;
  ctx.save();
  ctx.translate(s.x + tremble, y + R * 0.84);
  ctx.scale(1 + give, 1 - give);
  drawGeode(ctx, 0, -R * 0.84, R, heart, 0, turn);
  drawCracks(ctx, 0, -R * 0.84, R, f);
  ctx.restore();
  if (u >= BEAT.land && u < BEAT.land + 0.8) {
    drawPuff(ctx, s.x, s.y + R * 0.84, R * 1.5, (u - BEAT.land) / 0.8);
    drawChips(ctx, s.x, s.y + R * 0.6, R * 0.8, u - BEAT.land, 9);
  }
  if (f.blows > 0 && f.hit > 0.04) {
    const age = f.hit - 0.04;
    drawChips(ctx, s.x + R * 0.08, s.y - R * 0.74, R * 0.8, age, f.blows === 1 ? 2 : 6);
    drawSparks(ctx, s.x + R * 0.08, s.y - R * 0.74, R * 1.5, age, 6 + f.blows * 5, 0.7);
  }
  drawFilmHammer(ctx, s, r.w, f);
  ctx.restore();
}

// ---------- bits ----------

/** Streaks of light thrown from a blow. */
export function drawSparks(ctx: Ctx, x: number, y: number, reach: number, age: number, count: number, life: number): void {
  if (age < 0 || age > life) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const k = age / (life * (0.4 + hash(i + 6) * 0.6));
    if (k >= 1) continue;
    const a = hash(i) * TAU;
    const d = reach * (0.3 + hash(i + 2) * 0.7) * (1 - (1 - k) ** 2.4);
    const tail = Math.max(0, d - (1 - k) * reach * 0.16);
    const g = k * k * reach * 0.3;
    ctx.globalAlpha = 1 - k;
    ctx.strokeStyle = i % 3 === 0 ? '#82FFE1' : i % 3 === 1 ? '#FFC46A' : '#FFF0C4';
    ctx.lineWidth = (1.2 + hash(i + 8) * 2.4) * (1 - k * 0.6);
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * tail, y + Math.sin(a) * tail + g);
    ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d + g);
    ctx.stroke();
  }
  ctx.restore();
}

/** Splinters of shell, tumbling. */
function drawChips(ctx: Ctx, x: number, y: number, r: number, age: number, count: number, force = 1): void {
  if (age < 0 || age > 1.3) return;
  const chip = sprite('intro/film_chip');
  for (let i = 0; i < count; i++) {
    const a = -Math.PI * (0.08 + 0.84 * hash(i + 40));
    const v = r * (2.4 + hash(i + 51) * 3.4) * force;
    const px = x + Math.cos(a) * v * age;
    const py = y + Math.sin(a) * v * age + r * 6 * age * age;
    const size = r * (0.2 + hash(i + 60) * 0.26);
    put(ctx, chip, px, py, size, size, age * (hash(i + 70) - 0.5) * 16 + i, i % 2 === 0, 1 - span(age, 0.7, 1.2));
  }
}

/** Dust kicked to both sides along the ground. */
function drawPuff(ctx: Ctx, x: number, y: number, r: number, k: number): void {
  if (k <= 0 || k >= 1) return;
  const e = easeOut(k);
  for (let i = 0; i < 10; i++) {
    const side = i % 2 ? 1 : -1;
    glow(ctx, x + side * r * (0.45 + e * (0.4 + hash(i) * 0.8)), y - hash(i + 4) * r * 0.4 * e, r * (0.2 + e * 0.24), '238,200,150', (1 - k) * 0.55);
  }
}

/** One frame of the film. The caller has set the density and cleared the canvas. */
/** The name of the game over the rock, and its light on the stone. The tap sends it past the viewer. */
function drawSign(ctx: Ctx, l: TitleLayout, logo: Logo, f: FilmFrame): void {
  const gone = f.started < 0 ? 0 : span(f.u, 0, BEAT.strike - 0.04);
  if (gone >= 1) return;
  const { w, h } = l;
  const fits = Math.min(1, (h * 0.4) / (l.logo.w * 0.5));
  const y = h * (l.landscape ? 0.25 : 0.235);
  const seen = f.sign * (1 - gone);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, w / 2, y + l.logo.w * fits * 0.12, l.logo.w * fits * 0.78, '255,176,80', 0.62 * seen, 0.78);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = seen;
  ctx.translate(w / 2, y);
  const size = fits * (0.94 + 0.06 * easeOut(f.sign) + easeIn(gone) * 0.5);
  ctx.scale(size, size);
  const pass = (f.time % 5) / 1.1;
  logo.draw(ctx, 0, 0, f.calm || pass > 1 ? 0 : pass, f.time);
  ctx.restore();
}

export function drawFilm(ctx: Ctx, r: Room, l: TitleLayout, who: TitleWho, logo: Logo | null, shelf: (string | null)[], f: FilmFrame): void {
  const { w, h } = r;
  if (f.open >= OPEN.title) {
    drawTitle(ctx, r, l, who, null, shelf, f);
    drawHeart(ctx, stoneOf(r), r, l, f);
  } else if (f.u < BEAT.cut) {
    drawMountain(ctx, w, h, f);
    if (f.u > BEAT.slope - 0.06) drawSlope(ctx, w, h, f);
    if (logo && f.sign > 0) drawSign(ctx, l, logo, f);
  } else drawWorkshop(ctx, r, l, who, shelf, f);
  if (logo && f.open >= OPEN.logo) {
    const k = span(f.open, OPEN.logo, OPEN.logo + 0.5);
    if (k < 1) logo.drawRising(ctx, k, l.logo.x, l.logo.y, l.logo.x, l.logo.y + r.unit * 0.5);
    else logo.draw(ctx, l.logo.x, l.logo.y, span(f.open, OPEN.logo + 0.6, OPEN.logo + 1.5), f.time, f.time);
  }
}
