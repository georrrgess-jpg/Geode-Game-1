/**
 * One continuous picture: the sleeping cavern behind "tap to begin", the cinematic and the
 * living title menu are all functions of the same clock, so each flows straight into the next.
 *
 * The shots: darkness; crystals wake one by one and the camera finds a giant geode (focus
 * pulls from the near crystal to the rock); a push-in while the Cosmic Breaker rises; the
 * blow; the geode parts and the logo climbs out of its light; the cinema bars open.
 */
import { sprite } from '../render/sprites';
import { displayFont } from '../shared/theme';
import type { Logo } from './logo';
import {
  blurred, clamp, drawDust, drawRays, easeIn, easeInOut, easeOut, easeOutBack, easeSine, glow, hash, lerp, plane, put,
  shaded, shaft, span, TAU, twinkle, type Cam, type Ctx, type TitleLayout,
} from './scene';

/** Story beats, in seconds of story time (the hit-stop freezes story time). */
export const BEAT = {
  lights: [0.45, 0.95, 1.4, 1.8, 2.15, 2.5],
  riser: 1.35, hammerIn: 2.75, hammerUp: 3.55, slam: 4.25, impact: 4.55,
  logoIn: 5.45, lock: 6.5, open: 6.45, ui: 7.1, end: 8.0,
} as const;
export const HIT_STOP = 0.16;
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
  /** Seconds the menu has been up (0 during the cinematic). */
  menu: number;
  /** Seconds since the gate was tapped, or -1 while waiting for it. */
  started: number;
  /** Parallax offset, -1..1 each way. */
  tilt: { x: number; y: number };
  /** Which crystal cluster was last touched, and how long ago. */
  flare: { index: number; age: number };
  calm: boolean;
}

/**
 * Where the rock sits inside its render: the share of the picture's width it fills, and how far
 * its middle is from the picture's middle (both as fractions of the picture).
 */
const ROCK = { fill: 0.72, dx: 0.011, dy: 0.105 };
const HALF = { fill: 0.56, dx: 0, dy: 0.125 };
/** How far down the floor picture the resting line is. */
const FLOOR_LINE = 0.36;
/** Where the hammer sprite keeps its grip, and how far its face and head sit from it. */
const GRIP_Y = 134 / 160;
const HEAD_UP = 80 / 160;
const FACE_OUT = 46 / 160;
const HIT_ANGLE = -1.22;

const RGB = { cyan: '70,210,255', violet: '176,96,255', rose: '255,80,170', amber: '255,176,48' } as const;

interface Cluster {
  key: keyof typeof RGB;
  x: number;
  y: number;
  size: number;
  rot: number;
  depth: number;
  flip: boolean;
}

/** The crystals that light one by one, in that order. They glide to new homes for the menu. */
export function clusters(l: TitleLayout, settle: number): Cluster[] {
  const { w, stage, hero, landscape } = l;
  const R = stage.r;
  const floorA = stage.y + R * 0.84;
  const floorB = l.ledgeY;
  const inset = landscape ? w * 0.075 : w * 0.11;
  const make = (
    key: Cluster['key'], depth: number, a: [number, number, number], b: [number, number, number], rot: number, flip = false,
  ): Cluster => ({
    key, depth, rot, flip,
    x: lerp(a[0], b[0], settle),
    y: lerp(a[1], b[1], settle),
    size: lerp(a[2], b[2], settle),
  });
  const hr = hero.r;
  return [
    // the near one that opens the film, and leads the eye to the geode
    make('cyan', 1.45, [w * 0.17, floorA + R * 0.62, R * 1.25], [Math.max(hr * 0.4, hero.x - hr * 2.35), floorB + hr * 0.12, hr * 1.05], 0.05),
    make('violet', 0.6, [inset * 0.75, stage.y - R * 1.15, R * 0.95], [inset * 0.5, floorB - hr * 2.7, hr * 0.85], 1.0),
    make('amber', 0.6, [w - inset * 0.7, stage.y - R * 0.55, R * 0.82], [w - inset * 0.45, floorB - hr * 1.75, hr * 0.72], -1.05, true),
    make('rose', 1.0, [Math.min(w - R * 0.32, stage.x + R * 1.32), floorA - R * 0.06, R * 0.86], [Math.min(w - hr * 0.3, hero.x + hr * 2.3), floorB - hr * 0.22, hr * 0.9], 0),
    make('violet', 0.85, [stage.x - R * 1.14, floorA - R * 0.34, R * 0.58], [hero.x - hr * 1.62, floorB - hr * 0.34, hr * 0.66], -0.12, true),
    make('cyan', 0.45, [w - inset * 0.95, stage.y - R * 1.85, R * 0.58], [w - inset * 0.8, floorB - hr * 3.4, hr * 0.5], -0.7, true),
  ];
}

function cameraFor(p: Picture, f: Frame, after: number): Cam {
  const { w, h } = p.layout;
  const { u, time } = f;
  const drift = f.calm ? 0 : 1;
  let x = (-f.tilt.x * 16 + Math.sin(time * 0.23) * 6) * drift;
  let y = (-f.tilt.y * 11 + Math.cos(time * 0.19) * 4) * drift;
  let zoom = 1;
  let roll = 0;
  let shakeX = 0;
  let shakeY = 0;
  // at the gate the camera only breathes
  const rolling = f.started < 0 ? 0 : easeInOut(span(f.started, 0, 0.7));
  const rest = 1.04 + Math.sin(time * 0.35) * 0.014 * drift;
  if (f.started < 0) zoom = rest;
  else if (u < BEAT.impact) {
    const crane = easeSine(span(u, 0, 2.9));
    x += -w * 0.055 * (1 - crane) * rolling;
    y += -h * 0.075 * (1 - crane) * rolling;
    const push = easeInOut(span(u, BEAT.hammerIn - 0.2, BEAT.slam));
    zoom = lerp(rest, lerp(1.0, 1.09, crane) + push * 0.13 + easeIn(span(u, BEAT.slam, BEAT.impact)) * 0.05, rolling);
    roll = -0.042 * push;
    const tense = span(u, BEAT.hammerUp, BEAT.impact);
    shakeX = Math.sin(time * 47) * 1.6 * tense * drift;
    shakeY = Math.cos(time * 53) * 1.6 * tense * drift;
  } else {
    const punch = easeOut(span(after, 0, 0.08));
    const back = easeInOut(span(after, 0.14, 1.9));
    zoom = lerp(lerp(1.24, 1.27, punch), 1 + Math.sin(time * 0.4) * 0.008 * drift, back);
    if (after < 0.5) zoom = lerp(zoom, 1.12, easeOut(span(after, 0.06, 0.5)));
    roll = -0.042 * (1 - back);
    if (!f.calm && after < 0.9) {
      const amp = 20 * Math.exp(-after * 6);
      shakeX = Math.sin(after * 93) * amp;
      shakeY = Math.cos(after * 79) * amp;
    }
  }
  return { zoom, x, y, roll, shakeX, shakeY };
}

/** The slow double thump of something alive in the rock. */
const heartbeat = (t: number): number => {
  const k = (t % 1.9) / 1.9;
  return Math.exp(-(((k - 0.1) / 0.05) ** 2)) + 0.6 * Math.exp(-(((k - 0.27) / 0.06) ** 2));
};

// ---------- Planes ----------
function drawFar(ctx: Ctx, p: Picture, dim: number): void {
  const { w, h } = p.layout;
  const img = sprite('intro/far');
  if (img) {
    const s = Math.max((w * 1.18) / img.naturalWidth, (h * 1.14) / img.naturalHeight);
    ctx.drawImage(img, w / 2 - (img.naturalWidth * s) / 2, h / 2 - (img.naturalHeight * s) / 2, img.naturalWidth * s, img.naturalHeight * s);
  }
  if (dim > 0.004) {
    ctx.fillStyle = `rgba(8,3,30,${dim})`;
    ctx.fillRect(-w * 0.3, -h * 0.3, w * 1.6, h * 1.6);
  }
  // graded for depth: the roof and the corners fall away, the light stays behind the rock
  const roof = ctx.createLinearGradient(0, 0, 0, h * 0.5);
  roof.addColorStop(0, 'rgba(6,2,22,0.78)');
  roof.addColorStop(1, 'rgba(6,2,22,0)');
  ctx.fillStyle = roof;
  ctx.fillRect(-w * 0.3, -h * 0.3, w * 1.6, h * 0.8);
  const edge = ctx.createRadialGradient(w / 2, h * 0.52, Math.min(w, h) * 0.3, w / 2, h * 0.52, Math.max(w, h) * 0.66);
  edge.addColorStop(0, 'rgba(6,2,22,0)');
  edge.addColorStop(1, 'rgba(6,2,22,0.72)');
  ctx.fillStyle = edge;
  ctx.fillRect(-w * 0.3, -h * 0.3, w * 1.6, h * 1.6);
}

function drawWalls(ctx: Ctx, p: Picture, dim: number): void {
  const { w, h, landscape } = p.layout;
  const img = sprite('intro/wall');
  if (!img) return;
  const dark = shaded('intro/wall');
  for (const side of [-1, 1] as const) {
    const wh = h * (side < 0 ? 1.16 : 1.26);
    const ww = wh / 3;
    const seen = landscape ? ww * 0.96 : Math.min(ww * 0.78, w * (side < 0 ? 0.235 : 0.21));
    const x = side < 0 ? seen - ww / 2 : w - seen + ww / 2;
    const y = h * (side < 0 ? 0.5 : 0.56);
    put(ctx, img, x, y, ww, wh, 0, side > 0);
    put(ctx, dark, x, y, ww, wh, 0, side > 0, dim);
  }
}

function drawFloor(ctx: Ctx, p: Picture, line: number, dim: number): void {
  const { w, h, stage, landscape } = p.layout;
  const img = sprite('intro/floor');
  if (!img) return;
  const fw = landscape ? w * 1.14 : Math.max(w * 1.55, stage.r * 4.6);
  const fh = fw * (img.naturalHeight / img.naturalWidth);
  const top = line - fh * FLOOR_LINE;
  ctx.drawImage(img, w / 2 - fw / 2, top, fw, fh);
  put(ctx, shaded('intro/floor'), w / 2, top + fh / 2, fw, fh, 0, false, dim);
  // the rock sinks into darkness rather than ending in an edge
  const foot = top + fh - 1;
  const fade = ctx.createLinearGradient(0, top + fh * 0.55, 0, foot);
  fade.addColorStop(0, 'rgba(14,6,38,0)');
  fade.addColorStop(1, 'rgba(14,6,38,1)');
  ctx.fillStyle = fade;
  ctx.fillRect(-w * 0.3, top + fh * 0.55, w * 1.6, fh * 0.45);
  if (foot < h * 1.3) {
    ctx.fillStyle = '#0e0626';
    ctx.fillRect(-w * 0.3, foot, w * 1.6, h * 1.3 - foot);
  }
}

function drawCluster(ctx: Ctx, c: Cluster, i: number, lit: number, since: number, time: number): void {
  const name = `intro/xtal-${c.key}`;
  const img = sprite(name);
  if (!img) return;
  const rgb = RGB[c.key];
  const breathe = 0.5 + 0.5 * Math.sin(time * 1.7 + i * 1.9);
  // the burst of light as it wakes, fading to a steady breathing glow
  const flash = since >= 0 && since < 0.9 ? Math.exp(-since * 4.5) : 0;
  const cy = c.y - c.size * 0.12;
  if (lit > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, c.x, cy, c.size * (0.85 + flash * 0.8), rgb, lit * (0.2 + breathe * 0.12) + flash * 0.5);
    glow(ctx, c.x, c.y + c.size * 0.3, c.size * 1.3, rgb, lit * 0.22 + flash * 0.3, 0.32);
    ctx.restore();
  }
  const swell = 1 + flash * 0.09;
  put(ctx, shaded(name), c.x, c.y, c.size * swell, c.size * swell, c.rot, c.flip, 1 - lit);
  put(ctx, img, c.x, c.y, c.size * swell, c.size * swell, c.rot, c.flip, lit);
  if (lit <= 0) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  if (flash > 0.02) {
    twinkle(ctx, c.x, cy - c.size * 0.14, c.size * (0.18 + since * 0.24), '#FFFFFF', flash);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU + i;
      const d = c.size * (0.2 + easeOut(clamp(since / 0.7)) * 0.65);
      twinkle(ctx, c.x + Math.cos(a) * d, cy + Math.sin(a) * d * 0.8, c.size * 0.07, `rgb(${rgb})`, flash * 1.4);
    }
  }
  const g = (time * 0.42 + i * 0.29) % 1;
  if (g < 0.3) {
    const a = Math.sin((g / 0.3) * Math.PI) * lit;
    twinkle(ctx, c.x + (hash(i + 2) - 0.5) * c.size * 0.3, c.y - c.size * (0.1 + hash(i + 5) * 0.2), c.size * 0.14 * a, '#FFFFFF', a);
  }
  ctx.restore();
}

// ---------- The sleeping geode ----------
function drawGeode(ctx: Ctx, p: Picture, f: Frame, dim: number, veins: number): void {
  const { stage } = p.layout;
  const { u, time } = f;
  const R = stage.r;
  const tense = f.started < 0 ? 0 : span(u, BEAT.hammerUp - 0.2, BEAT.impact);
  const x = stage.x + Math.sin(time * 61) * R * 0.022 * tense;
  const y = stage.y + Math.cos(time * 55) * R * 0.014 * tense;
  const size = (R * 2) / ROCK.fill * (1 + veins * 0.006 + tense * 0.02);
  const px = x - ROCK.dx * size;
  const py = y - ROCK.dy * size;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, x, y, R * (1.8 + tense * 0.5), '150,70,255', 0.14 + veins * 0.2);
  glow(ctx, x, stage.y + R * 0.86, R * 1.6, '255,150,70', 0.12 + veins * 0.3, 0.28);
  ctx.restore();
  // contact shadow
  ctx.save();
  ctx.translate(stage.x, stage.y + R * 0.86);
  ctx.scale(1, 0.2);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 1.1);
  g.addColorStop(0, 'rgba(6,2,20,0.7)');
  g.addColorStop(1, 'rgba(6,2,20,0)');
  ctx.fillStyle = g;
  ctx.fillRect(-R * 1.1, -R * 1.1, R * 2.2, R * 2.2);
  ctx.restore();

  // the rock is the subject from the first frame, so it is never thrown out of focus
  put(ctx, sprite('intro/geode'), px, py, size, size, 0, false, 1);
  put(ctx, shaded('intro/geode'), px, py, size, size, 0, false, dim);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  put(ctx, sprite('intro/veins'), px, py, size, size, 0, false, veins);
  if (tense > 0) {
    // energy drawn into the point where the blow will land
    const hx = x + R * 0.05;
    const hy = y - R * 0.82;
    for (let i = 0; i < 34; i++) {
      const k = (time * (0.9 + hash(i) * 0.9) + hash(i + 7)) % 1;
      const a = hash(i + 3) * TAU;
      const d = R * (2.3 - 2.2 * easeIn(k));
      twinkle(ctx, hx + Math.cos(a) * d, hy + Math.sin(a) * d * 0.8, R * 0.075 * k, i % 3 ? '#FFD98A' : '#B7ECFF', tense * k);
    }
    glow(ctx, hx, hy, R * (0.2 + tense * 0.25), '255,220,150', tense * 0.3);
  }
  ctx.restore();
}

// ---------- The hammer ----------
interface Pose {
  x: number;
  y: number;
  a: number;
}

function hammerPoses(p: Picture): { size: number; off: Pose; raised: Pose; wind: Pose; hit: Pose } {
  const { stage, w, h, landscape } = p.layout;
  const R = stage.r;
  const size = R * (landscape ? 2.05 : 2.2);
  const headUp = HEAD_UP * size;
  const gripFor = (hx: number, hy: number, a: number): Pose => ({ x: hx - headUp * Math.sin(a), y: hy + headUp * Math.cos(a), a });
  const headX = stage.x + Math.min(R * (landscape ? 1.15 : 0.62), w * 0.22);
  const raised = gripFor(headX, stage.y - R * 1.24, 0.3);
  const wind = gripFor(headX + R * 0.08, stage.y - R * 1.46, 0.78);
  // where the striking face must be when it lands on the crown of the rock
  const fx = -FACE_OUT * size;
  const fy = -headUp;
  const c = Math.cos(HIT_ANGLE);
  const s = Math.sin(HIT_ANGLE);
  const hit = { x: stage.x + R * 0.08 - (fx * c - fy * s), y: stage.y - R * 0.8 - (fx * s + fy * c), a: HIT_ANGLE };
  return { size, raised, wind, hit, off: { x: w + size * 0.3, y: h + size * 0.2, a: 1.5 } };
}

function drawHammer(ctx: Ctx, p: Picture, f: Frame): void {
  const { u, time } = f;
  if (u < BEAT.hammerIn || u > BEAT.impact + 0.5) return;
  const img = sprite('intro/hammer');
  if (!img) return;
  const P = hammerPoses(p);
  const mix = (a: Pose, b: Pose, k: number): Pose => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), a: lerp(a.a, b.a, k) });
  const at = (pose: Pose, alpha = 1, stretch = 1): void => {
    ctx.save();
    ctx.translate(pose.x, pose.y);
    ctx.rotate(pose.a);
    ctx.globalAlpha *= alpha;
    ctx.scale(1, stretch);
    ctx.drawImage(img, -P.size / 2, -P.size * GRIP_Y, P.size, P.size);
    ctx.restore();
  };
  const halo = (pose: Pose, alpha: number): void => {
    const hx = pose.x + P.size * HEAD_UP * Math.sin(pose.a);
    const hy = pose.y - P.size * HEAD_UP * Math.cos(pose.a);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, hx, hy, P.size * 0.5, '150,110,255', alpha);
    for (let i = 0; i < 6; i++) {
      const a = time * 3.2 + (i / 6) * TAU;
      twinkle(ctx, hx + Math.cos(a) * P.size * 0.34, hy + Math.sin(a) * P.size * 0.22, P.size * 0.035, '#C9F4FF', alpha);
    }
    ctx.restore();
  };

  if (u < BEAT.hammerUp) {
    const k = span(u, BEAT.hammerIn, BEAT.hammerUp);
    const pose = mix(P.off, P.raised, easeOutBack(k, 0.9));
    halo(pose, k * 0.6);
    at(pose);
  } else if (u < BEAT.slam) {
    // the long anticipation: drawn back a little further, trembling with stored force
    const k = easeSine(span(u, BEAT.hammerUp, BEAT.slam));
    const pose = mix(P.raised, P.wind, k);
    pose.a += Math.sin(time * 42) * 0.014 * k;
    halo(pose, 0.6 + k * 0.4);
    at(pose);
  } else if (u < BEAT.impact) {
    const k = easeIn(span(u, BEAT.slam, BEAT.impact));
    const along = (t: number): Pose => {
      const q = mix(P.wind, P.hit, t);
      q.y -= Math.sin(t * Math.PI) * P.size * 0.12;
      return q;
    };
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 7; i >= 1; i--) at(along(clamp(k - i * 0.075)), 0.34 * (1 - i / 8) * k);
    ctx.restore();
    halo(along(k), 0.8);
    at(along(k), 1, 1 + 0.1 * k);
  } else {
    const k = span(u, BEAT.impact, BEAT.impact + 0.5);
    const pose = { x: P.hit.x + easeOut(k) * P.size * 0.5, y: P.hit.y - easeOut(k) * P.size * 0.2, a: HIT_ANGLE + easeOut(k) * 1.4 };
    at(pose, 1 - easeIn(k), k < 0.12 ? 0.86 : 1);
  }
}

// ---------- After the blow ----------
interface Spot {
  x: number;
  y: number;
  r: number;
}

/** Shock rings, sparks and tumbling rock. */
function drawBurst(ctx: Ctx, p: Picture, age: number): void {
  if (age < 0 || age > 2.2) return;
  const { stage, w, h } = p.layout;
  const x = stage.x;
  const y = stage.y - stage.r * 0.35;
  const r = stage.r;
  const reach = Math.max(w, h);
  const hues = ['255,232,170', '255,90,210', '90,220,255'];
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
  for (let i = 0; i < 22; i++) {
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
function drawEruption(ctx: Ctx, p: Picture, age: number): void {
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
function drawSplit(ctx: Ctx, p: Picture, hero: Spot, age: number, time: number): void {
  const open = easeOutBack(span(age, 0, 0.75), 1.3);
  const R = hero.r;
  const rest = hero.y;
  const breathe = 0.5 + 0.5 * Math.sin(time * 1.8);
  const fresh = 1 - span(age, 0.1, 1.5);
  const cy = rest - R * (0.5 + 0.75 * easeOut(span(age, 0.1, 1.1))) + Math.sin(time * 1.3) * R * 0.07;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, hero.x, rest - R * 0.25, R * (2.3 + breathe * 0.2), '150,60,255', 0.18 + fresh * 0.1);
  glow(ctx, hero.x, rest + R * 0.8, R * 2.2, '255,150,60', 0.22 + fresh * 0.08, 0.3);
  drawRays(ctx, hero.x, cy, R * 3, time * 1.1, 0.12 + 0.14 * fresh, '255,170,235', 12);
  ctx.restore();

  const half = sprite('intro/half');
  const size = (R * 1.72) / HALF.fill;
  for (const side of [-1, 1] as const) {
    const x = hero.x + side * R * (0.16 + 0.96 * open);
    const y = rest + Math.sin(time * 1.1 + side) * R * 0.018;
    put(ctx, half, x + side * HALF.dx * size, y - HALF.dy * size, size, size, side * (0.03 + 0.08 * open), side > 0);
    // light breathing out of the cavity, soft enough that the crystals inside stay crisp
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, x - side * R * 0.18, y, R * 0.6, '150,70,255', 0.04 + breathe * 0.08 + fresh * 0.14);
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
      const a = time * 0.42 + (i / 4) * TAU;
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
    const s = R * 1.75 * rise;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, hero.x, cy, s * 0.7, '110,220,255', 0.26 + breathe * 0.12 + fresh * 0.1);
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

// ---------- Lens and frame ----------
function drawFore(ctx: Ctx, p: Picture, settle: number): void {
  const { w, h, landscape } = p.layout;
  const img = sprite('intro/fore');
  if (!img) return;
  const s = landscape ? h * 0.6 : w * 0.62;
  put(ctx, img, s * 0.3, h - s * lerp(0.3, 0.12, settle), s);
  put(ctx, img, w - s * 0.24, h - s * lerp(0.16, 0.02, settle), s * 0.86, s * 0.86, 0, true);
  if (!landscape) put(ctx, img, w - s * 0.2, lerp(s * 0.18, -s * 0.2, settle), s * 0.8, s * 0.8, Math.PI, false, 0.9);
}

/**
 * Film-title lettering in the foot of the picture: large, spreading slowly, on a soft pool of
 * shadow with a gold hairline beneath. Upright screens break it over two lines.
 */
function caption(ctx: Ctx, p: Picture, lines: readonly string[], k: number): void {
  if (k <= 0 || k >= 1) return;
  const { w, h, landscape, bar } = p.layout;
  const rows = landscape ? [lines.join(' ')] : lines;
  let size = Math.max(17, Math.min(34, landscape ? h * 0.058 : Math.min(w * 0.072, h * 0.038)));
  ctx.save();
  ctx.font = displayFont(size);
  const gap = (): number => size * (0.1 + k * 0.06);
  const measure = (text: string): number => [...text].reduce((a, ch) => a + ctx.measureText(ch).width + gap(), -gap());
  let wide = Math.max(...rows.map(measure));
  if (wide > w * 0.86) {
    size *= (w * 0.86) / wide;
    ctx.font = displayFont(size);
    wide = Math.max(...rows.map(measure));
  }
  const step = size * 1.3;
  const last = h - bar - size * 1.15;
  const first = last - step * (rows.length - 1);
  ctx.globalAlpha = Math.min(1, k * 6, (1 - k) * 6);
  const mid = (first + last) / 2 + size * 0.15;
  glow(ctx, w / 2, mid, wide * 0.85, '8,3,28', 0.92, (step * rows.length * 1.15) / (wide * 0.85));
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(6,2,24,1)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = '#FFFAEC';
  rows.forEach((text, i) => {
    let x = w / 2 - measure(text) / 2;
    for (const ch of text) {
      ctx.fillText(ch, x, first + step * i);
      x += ctx.measureText(ch).width + gap();
    }
  });
  ctx.shadowColor = 'transparent';
  const line = wide * 0.8 * easeOut(clamp(k * 2.5));
  const g = ctx.createLinearGradient(w / 2 - line / 2, 0, w / 2 + line / 2, 0);
  g.addColorStop(0, 'rgba(255,205,90,0)');
  g.addColorStop(0.5, 'rgba(255,220,130,1)');
  g.addColorStop(1, 'rgba(255,205,90,0)');
  ctx.fillStyle = g;
  ctx.fillRect(w / 2 - line / 2, last + size * 0.8, line, 2);
  ctx.restore();
}

/** Cinema bars, gold-edged, that draw apart to hand the screen to the menu. */
function drawBars(ctx: Ctx, p: Picture, f: Frame): void {
  const { w, h, bar } = p.layout;
  const open = easeInOut(span(f.u, BEAT.open, BEAT.open + 0.75));
  if (open >= 1) return;
  const squeeze = f.started < 0 ? 0.8 : lerp(0.8, 1, span(f.started, 0, 0.5)) + 0.16 * easeInOut(span(f.u, BEAT.hammerUp, BEAT.impact))
    * (1 - span(f.u, BEAT.impact + 0.1, BEAT.impact + 0.9));
  const size = bar * squeeze;
  const off = size * open + 3 * open;
  ctx.fillStyle = '#05020f';
  ctx.fillRect(0, -off, w, size);
  ctx.fillRect(0, h - size + off, w, size);
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, 'rgba(255,190,80,0)');
  g.addColorStop(0.5, `rgba(255,206,110,${0.75 * (1 - open)})`);
  g.addColorStop(1, 'rgba(255,190,80,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, size - off - 1, w, 1.2);
  ctx.fillRect(0, h - size + off, w, 1.2);
}

// ---------- The logo ----------
/** The words climbing out of the light, landing with a thud, then idling under a passing shine. */
function drawLogo(ctx: Ctx, p: Picture, f: Frame, hero: Spot): void {
  const L = p.layout;
  const { u, time } = f;
  if (u < BEAT.logoIn) return;
  const k = span(u, BEAT.logoIn, BEAT.lock);
  const float = f.calm ? 0 : Math.sin(time * 1.15) * 3.5 * span(u, BEAT.lock, BEAT.end);
  const lx = L.logo.x + (f.calm ? 0 : f.tilt.x * 4);
  const ly = L.logo.y + float;
  const lw = p.logo.w;
  const mouthY = hero.y - hero.r * 1.1;
  shaft(ctx, hero.x, ly - lw * 0.1, mouthY, lw * 0.82, (1 - span(u, BEAT.lock, BEAT.end) * 0.8) * easeOut(k) * 0.6, true);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  drawRays(ctx, lx, ly, lw * 0.78, time * 0.6, 0.15 * k + 0.3 * k * (1 - span(u, BEAT.lock, BEAT.end)), '255,200,120', 16);
  glow(ctx, lx, ly, lw * 0.6, '255,100,200', 0.14 * k, 0.55);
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
        twinkle(ctx, lx + Math.cos(a) * d, ly + Math.sin(a) * d * 0.55, 11 * (1 - landed), '#FFF4DC', 1 - landed);
      }
      ctx.restore();
    }
  }
}

// ---------- The whole frame ----------
export function drawPicture(ctx: Ctx, p: Picture, f: Frame): void {
  const L = p.layout;
  const { w, h, stage } = L;
  const { u, time } = f;
  const after = u - BEAT.impact;
  const lit = u > BEAT.impact;
  const settle = easeInOut(span(u, BEAT.impact + 0.8, BEAT.lock + 0.3));
  const wake = lit ? easeOut(span(after, 0, 0.35)) : 0;
  const cam = cameraFor(p, f, after);
  const hero: Spot = { x: lerp(stage.x, L.hero.x, settle), y: lerp(stage.y, L.hero.y, settle), r: lerp(stage.r, L.hero.r, settle) };
  const line = lerp(stage.y + stage.r * 0.84, L.ledgeY, settle);
  const fx = hero.x;
  const fy = hero.y;

  // How deep each plane sits in shadow. The gate is dim; the tap puts the lights out.
  const gate = f.started < 0;
  const out = gate ? 0 : span(f.started, 0, 0.4);
  const shadow = (atGate: number, dark: number, lifted: number, rest: number, from: number, to: number): number =>
    lit ? lerp(lifted * (1 - wake), rest, easeInOut(span(after, 0.25, 1.6)))
      : gate ? atGate : lerp(atGate, lerp(dark, lifted, easeInOut(span(u, from, to))), out);
  const farDim = shadow(0.36, 0.5, 0.22, 0.48, 0.2, 2.4);
  const wallDim = shadow(0.5, 0.62, 0.14, 0.34, 0.2, 2.4);
  const floorDim = shadow(0.45, 0.52, 0.16, 0.4, 0.2, 2.2);
  const geoDim = shadow(0.3, 0.3, 0.02, 0, 0.4, 2.0);
  const beat = heartbeat(time);
  const tense = gate ? 0 : span(u, BEAT.hammerUp - 0.2, BEAT.impact);
  const veins = clamp(gate ? 0.1 + beat * 0.45 : 0.08 + beat * 0.34 * span(u, 1.2, 2) + tense * tense * 0.4);

  ctx.save();
  ctx.fillStyle = '#0d0530';
  ctx.fillRect(0, 0, w, h);

  plane(ctx, cam, 0.22, fx, fy, () => drawFar(ctx, p, farDim));
  plane(ctx, cam, 0.35, fx, fy, () => drawDust(ctx, w, h, time, 0.55, 26, false));

  // the shaft of light that picks out the rock
  const shaftA = gate ? 0.15 + beat * 0.08 : lit ? 0.09 * (1 - settle * 0.4) : 0.24 - 0.07 * span(u, 1.5, 2.4) + tense * 0.14;
  plane(ctx, cam, 0.7, fx, fy, () => {
    shaft(ctx, fx + stage.r * 0.15, -h * 0.1, line, stage.r * 2.7, shaftA * (0.9 + Math.sin(time * 2.3) * 0.1));
    shaft(ctx, w * 0.2, -h * 0.1, h * 0.7, w * 0.36, 0.03 * wake + 0.03);
    shaft(ctx, w * 0.82, -h * 0.1, h * 0.6, w * 0.3, 0.03 * wake + 0.02);
  });

  plane(ctx, cam, 0.6, fx, fy, () => drawWalls(ctx, p, wallDim));
  plane(ctx, cam, 1, fx, fy, () => drawFloor(ctx, p, line, floorDim));

  const spots = clusters(L, settle);
  const drawSpot = (i: number): void => {
    const c = spots[i]!;
    const touched = f.flare.index === i ? f.flare.age : -1;
    const since = touched >= 0 && touched < 0.9 ? touched : gate || lit ? -1 : u - BEAT.lights[i]!;
    const on = lit ? 1 : gate ? 0 : easeOut(span(u, BEAT.lights[i]!, BEAT.lights[i]! + 0.22));
    plane(ctx, cam, c.depth, fx, fy, () => drawCluster(ctx, c, i, on, since, time));
  };
  [5, 1, 2, 4].forEach(drawSpot);

  // the focal light of the opening: a halo behind the rock and a warm pool under it
  if (!gate && !lit) {
    const early = 1 - 0.6 * span(u, 1.6, 2.8);
    plane(ctx, cam, 1, fx, fy, () => {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, stage.x, stage.y - stage.r * 0.3, stage.r * 2.3, '150,90,255', (0.42 + beat * 0.08) * early);
      glow(ctx, stage.x, stage.y + stage.r * 0.82, stage.r * 1.9, '255,170,90', 0.4 * early, 0.28);
      ctx.restore();
    });
  }

  plane(ctx, cam, 1, fx, fy, () => {
    if (!lit) drawGeode(ctx, p, f, geoDim, veins);
    else {
      drawSplit(ctx, p, hero, after, time);
      drawEruption(ctx, p, after);
    }
  });
  drawSpot(3);

  // the near crystal: sharp when it opens the film, soft once focus moves to the rock
  const near = spots[0]!;
  const soften = gate || lit ? 0 : easeInOut(span(u, 1.7, 2.5)) * (1 - span(u, BEAT.impact - 0.1, BEAT.impact));
  drawSpot(0);
  if (soften > 0) {
    plane(ctx, cam, near.depth, fx, fy, () =>
      put(ctx, blurred(`intro/xtal-${near.key}`), near.x, near.y, near.size * 1.06, near.size * 1.06, near.rot, false, soften));
  }

  plane(ctx, cam, 1, fx, fy, () => {
    drawHammer(ctx, p, f);
    if (lit) drawBurst(ctx, p, after);
  });

  plane(ctx, cam, 1.8, fx, fy, () => drawFore(ctx, p, settle));
  drawDust(ctx, w, h, time, gate ? 0.6 : lerp(0.45, 0.8, wake), 14, true);
  drawDust(ctx, w, h, time, gate ? 0.5 : lerp(0.3, 0.65, wake), 24, false);

  // The held frame of the blow and the flash that follows it.
  if (!f.calm && lit && after < 0.45) {
    const hx = stage.x + stage.r * 0.08;
    const hy = stage.y - stage.r * 0.78;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (after < 0.11) {
      const a = 0.38 * (1 - clamp(after / 0.11));
      const g = ctx.createRadialGradient(hx, hy, 0, hx, hy, Math.max(w, h));
      g.addColorStop(0, `rgba(255,255,255,${a})`);
      g.addColorStop(0.45, `rgba(255,220,160,${a * 0.8})`);
      g.addColorStop(1, `rgba(255,110,220,${a * 0.45})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    const fade = 1 - span(after, 0, 0.45);
    glow(ctx, hx, hy, Math.max(w, h) * 0.8, '190,225,255', fade * 0.7, 0.018); // anamorphic streak
    glow(ctx, hx, hy, stage.r * 1.2, '255,226,160', fade * fade * fade * 0.25);
    if (after < 0.1) twinkle(ctx, hx, hy, stage.r * (0.5 + after * 4), '#FFFFFF', 1 - after / 0.1);
    ctx.restore();
  }
  if (!f.calm && !gate && u === BEAT.impact) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    drawRays(ctx, stage.x + stage.r * 0.08, stage.y - stage.r * 0.9, stage.r * 2.6, 3, 0.55, '255,240,210', 18);
    ctx.restore();
  }

  drawBars(ctx, p, f);
  if (!gate && !f.calm) {
    caption(ctx, p, ['DEEP BENEATH', 'THE MOUNTAIN'], span(u, 0.3, 2.55));
    caption(ctx, p, ['SOMETHING', 'IS SHINING'], span(u, 2.75, 4.35));
  }

  // the logo rises over the parting bars
  drawLogo(ctx, p, f, hero);
  ctx.restore();
}
