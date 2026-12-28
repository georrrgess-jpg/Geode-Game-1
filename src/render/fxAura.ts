/**
 * The streak, burning around the rock. Every step of the ladder looks like a step: embers at its feet,
 * flames up its sides, a whole crown, then blue, white and gold fire with sparks in orbit. It stands
 * back while a rock is open: the crystal is the light in the room then.
 */
import type { RenderView } from '../shared/types';
import type { Stage } from '../shared/layout';
import { calm, IdleBaker } from './fxGold';
import { clamp, hash, TAU, type Ctx } from './fxMath';
import { megaLift, megaScale } from './fxMega';
import { bakeTails } from './fxImpact';
import { glowSprite } from './fxSprites';
import { makeCanvas } from './geodeUtil';
import { addLayer, stageTaken } from './layers';
import { shellName } from './geodeSprites';
import { drawTiles, fire, lightTiles, rockHides, STRUCK, type Round } from './lightSheet';

interface Fire {
  /** Outer flame, inner flame, core. */
  tint: readonly [string, string, string];
  /** Flames on each side, how far up the rock they reach (1 = they meet at the top), and how tall. */
  each: number;
  reach: number;
  tall: number;
  embers: number;
  sparks: number;
}

/** Streaks of 5, 10, 15, 20, 30 and 50, in the colours the hammer burns in. */
const FIRES: readonly Fire[] = [
  { tint: ['#FF7A1A', '#FFB03A', '#FFF0B0'], each: 3, reach: 0.44, tall: 0.44, embers: 7, sparks: 0 },
  { tint: ['#FF7410', '#FFAA24', '#FFF0A0'], each: 4, reach: 0.7, tall: 0.52, embers: 8, sparks: 0 },
  { tint: ['#FF6A0C', '#FFB02A', '#FFF6B4'], each: 6, reach: 1, tall: 0.6, embers: 9, sparks: 0 },
  { tint: ['#1560FF', '#45B8FF', '#E6FBFF'], each: 6, reach: 1, tall: 0.7, embers: 10, sparks: 3 },
  { tint: ['#7FA8FF', '#D6E8FF', '#FFFFFF'], each: 7, reach: 1, tall: 0.8, embers: 11, sparks: 4 },
  { tint: ['#FFA31F', '#FFE07A', '#FFFFFF'], each: 7, reach: 1, tall: 0.9, embers: 12, sparks: 5 },
];

const W = 72;
const H = 128;
const tongues: Array<HTMLCanvasElement | null> = FIRES.map(() => null);

/** One tongue of flame, its foot at the bottom middle, bending a little to the right. */
function tongue(step: number): HTMLCanvasElement {
  const hit = tongues[step];
  if (hit) return hit;
  const img = makeCanvas(W, H);
  const c = img.getContext('2d')!;
  const [outer, mid, core] = FIRES[step]!.tint;
  c.translate(W / 2, H - 8);
  const lick = (w: number, h: number, color: string, alpha: number): void => {
    const fade = c.createLinearGradient(0, 6, 0, -h);
    fade.addColorStop(0, `${color}00`);
    fade.addColorStop(0.16, color);
    fade.addColorStop(0.6, color);
    fade.addColorStop(1, `${color}28`);
    c.globalAlpha = alpha;
    c.fillStyle = fade;
    c.beginPath();
    c.moveTo(-w * 0.55, 4);
    c.bezierCurveTo(-w * 1.2, -h * 0.4, -w * 0.1, -h * 0.5, w * 0.42, -h);
    c.bezierCurveTo(w * 0.6, -h * 0.6, w * 1.2, -h * 0.34, w * 0.55, 4);
    c.closePath();
    c.fill();
  };
  lick(29, 116, outer, 0.3);
  lick(24, 102, outer, 0.85);
  lick(16, 72, mid, 0.95);
  lick(8.5, 42, core, 1);
  return (tongues[step] = img);
}

const baker = new IdleBaker([
  bakeTails,
  ...FIRES.map((f, i) => () => (tongue(i), glowSprite(f.tint[0]), glowSprite(f.tint[1]), true)),
  () => (glowSprite('#FFFFFF'), true),
]);

/** The step on show: it outlives the streak for a moment, so the fire dies down instead of vanishing. */
let shown = 0;
/** How much of it burns (0..1), and the flare as a step is reached. */
let up = 0;
let flare = 0;
let time = 0;
let cx = 0;
let cy = 0;
let cr = 1;

function sparkAt(ctx: Ctx, f: Fire, front: boolean): void {
  const hot = glowSprite(f.tint[1]);
  const white = glowSprite('#FFFFFF');
  for (let i = 0; i < f.sparks; i++) {
    for (let j = 2; j >= 0; j--) {
      const a = time * 2.3 + (i / f.sparks) * TAU - j * 0.13;
      const s = Math.sin(a);
      if (s > 0 !== front) continue;
      const x = cx + Math.cos(a) * cr * 1.26;
      const y = cy + cr * 0.22 + s * cr * 0.34;
      const d = cr * (0.15 - j * 0.035) * (1 + s * 0.25);
      ctx.globalAlpha = up * (0.95 - j * 0.3);
      ctx.drawImage(hot, x - d, y - d, d * 2, d * 2);
      if (!j) ctx.drawImage(white, x - d * 0.45, y - d * 0.45, d * 0.9, d * 0.9);
    }
  }
}

/** The light of the fire on the wall and the bench and the warmth of the room, once, at half size: all of it is soft. */
let sheet: HTMLCanvasElement | null = null;
let flareSheet: HTMLCanvasElement | null = null;
let sheetKey = '';
let tileKey = '';
let rounds: Round[] = [];
let lightAt: number[] = [];
let flareTiles: number[] = [];
/** Reach of the flare as a step is reached, in radii. */
const FLARE = 1.6;
const REACH = 2.15;
const UP = 1.45;
const DOWN = 1.45;
const WARM = '#FF8A1A';
/** The pool of lamp light on the bench (stageLight.ts), which the fire takes over. */
const LAMP = '#FFC678';

/** The rock that stands before the fire: its picture and size, or no name while it lands, shakes or lies open. */
interface Behind { shell: string; size: number; open: boolean }

function drawLight(ctx: Ctx, step: number, bench: number, dpr: number, behind: Behind): void {
  const k = dpr / 2;
  const u = cr * k;
  const foot = (bench - cy) / cr + 0.05;
  const key = `${step}|${u.toFixed(1)}|${foot.toFixed(2)}`;
  const [x, y, half] = [u * REACH, u * UP, Math.ceil(u * FLARE)];
  sheet ??= makeCanvas(1, 1);
  if (key !== sheetKey) {
    sheetKey = key;
    sheet.width = Math.ceil(u * REACH * 2);
    sheet.height = Math.ceil(u * (UP + DOWN));
    const c = sheet.getContext('2d')!;
    const [outer, mid] = FIRES[step]!.tint;
    // the same at every step, for the flames tell them apart
    const lights: Array<[string, number, Round]> = [
      [WARM, 0.14, { x, y, rx: u * 1.3, ry: u * 1.15 }],
      [WARM, 0.25, { x, y: y + u * foot, rx: u * 2.1, ry: u * 0.6 }],
      [LAMP, 0.34, { x: x - u * 0.12, y: y + u * 0.85, rx: u * 2, ry: u * 0.55 }],
      [outer, 0.24, { x, y, rx: u * 1.36, ry: u * 1.3 }],
      [mid, 0.36, { x, y: y + u * foot, rx: u * 1.6, ry: u * 0.25 }],
    ];
    for (const [color, a, at] of lights) {
      c.globalAlpha = a;
      c.drawImage(glowSprite(color), at.x - at.rx, at.y - at.ry, at.rx * 2, at.ry * 2);
    }
    rounds = lights.map((l) => l[2]);
    flareSheet ??= makeCanvas(1, 1);
    flareSheet.width = flareSheet.height = half * 2;
    flareSheet.getContext('2d')!.drawImage(glowSprite(outer), 0, 0, half * 2, half * 2);
  }
  const cut = `${key}|${behind.shell}|${behind.size}`;
  if (cut !== tileKey) {
    tileKey = cut;
    const { shell, size } = behind;
    lightAt = lightTiles(sheet.width, sheet.height, rounds, shell ? rockHides(shell, x, y, u, size) : null);
    flareTiles = lightTiles(half * 2, half * 2, [{ x: half, y: half, rx: half, ry: half }], shell ? rockHides(shell, half, half, u, size) : null);
  }
  const lit = ctx.globalAlpha;
  drawTiles(ctx, sheet, lightAt, cx - cr * REACH, cy - cr * UP, 1 / k);
  // (an open rock lights the wall itself)
  if (flare > 0.02 && !behind.open) {
    ctx.globalAlpha = Math.max(up, lit) * flare * 0.4;
    drawTiles(ctx, flareSheet!, flareTiles, cx - flareSheet!.width / 2 / k, cy - flareSheet!.height / 2 / k, 1 / k);
    ctx.globalAlpha = lit;
  }
}

/** The light is out before the flames are: while a rock lies open they are low, and its own light fills the room. */
const glowing = (): number => clamp((up - 0.45) / 0.5, 0, 1);

function drawFire(ctx: Ctx, bench: number, dpr: number, behind: Behind): void {
  const step = shown - 1;
  const f = FIRES[step]!;
  const still = calm();
  const t = still ? 0 : time;
  const mid = f.tint[1];

  // the light it throws on the wall and the bench, breathing
  const lit = glowing();
  if (lit > 0.01) {
    ctx.globalAlpha = lit * (0.92 + Math.sin(t * 3.1) * 0.08);
    drawLight(ctx, step, bench, dpr, behind);
  }

  // flames up both sides, the lowest in front
  const img = tongue(step);
  for (let j = f.each - 1; j >= 0; j--) {
    for (let side = -1; side <= 1; side += 2) {
      const i = j * 2 + (side > 0 ? 1 : 0);
      const u = ((j + 0.35 + hash(i * 3.1) * 0.35) / f.each) * f.reach;
      const a = -0.42 + u * (Math.PI / 2 + 0.36);
      const x = cx + side * Math.cos(a) * cr * 0.88;
      const y = cy - Math.sin(a) * cr * 0.74 + cr * 0.1;
      const flick = 1 + Math.sin(t * 9.1 + i * 1.7) * 0.11 + Math.sin(t * 15.7 + i * 2.9) * 0.08;
      const h = cr * f.tall * (0.74 + hash(i * 5.7) * 0.5) * flick * (0.45 + 0.55 * up) * (1 + flare * 0.55);
      const w = h * 0.6 * (1.1 - (flick - 1));
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(side * (0.5 * Math.cos(a) + 0.05 * Math.sin(t * 7 + i)));
      ctx.scale(i % 3 ? side : -side, 1);
      ctx.globalAlpha = up * 0.92;
      ctx.drawImage(img, -w / 2, -h, w, h * 1.06);
      ctx.restore();
    }
  }

  // embers on the draught
  if (!still) {
    const dot = glowSprite(mid);
    for (let i = 0; i < f.embers; i++) {
      const p = (time * (0.42 + hash(i * 1.9) * 0.4) + hash(i * 7.7)) % 1;
      const x = cx + (hash(i * 3.3) * 2 - 1) * cr * 1.3 + Math.sin(time * 2.6 + i * 2) * cr * 0.07;
      const y = bench - p * cr * (1.7 + step * 0.16);
      const d = cr * (0.045 + hash(i * 4.1) * 0.05) * (1.2 - p * 0.5);
      ctx.globalAlpha = up * Math.sin(Math.PI * p);
      ctx.drawImage(dot, x - d, y - d, d * 2, d * 2);
    }
    if (f.sparks) sparkAt(ctx, f, false);
  }
  ctx.globalAlpha = 1;
}

const burning = (view: RenderView): boolean => !view.feverActive && !view.frenzy && !view.recut && !stageTaken(view);

addLayer({
  handle(e) {
    if (e.type === 'reset') shown = up = flare = 0;
    if (e.type === 'streak-step') flare = 1;
  },

  update(dt, view, stage: Stage) {
    time += dt;
    flare = Math.max(0, flare - dt * 1.9);
    const step = Math.min(view.streakStep, FIRES.length);
    if (step > 0) shown = step;
    const on = step > 0 && burning(view);
    // back while a rock is open, and lit again once the next one has landed
    const landed = clamp((view.time - view.geode.spawnedAt - 0.25) / 0.2, 0, 1);
    const target = !on ? 0 : view.split ? 0.2 + flare * 0.5 : 0.35 + 0.65 * landed;
    up += clamp(target - up, -dt * 5, dt * 4);
    if (up < 0.01 && step === 0) shown = 0;
    fire.light = shown > 0 && burning(view) ? glowing() : 0;
    if (!view.split) {
      cr = stage.geode.r * megaScale(view.geode);
      cx = stage.geode.x;
      cy = stage.geode.y - stage.geode.r * megaLift(view.geode);
    }
    baker.tick(view.phase === 'IDLE' && !view.split && view.time - view.geode.spawnedAt > 0.9);
  },

  drawBack(ctx, view, stage, layout) {
    // the stone hides what is behind it once it stands
    const g = view.geode;
    const stands = !view.split && view.time - g.spawnedAt > 0.8;
    const size = (g.look && !g.isMega ? Math.min(1, g.look.scale) : 1) * (view.hitAge !== null && view.hitAge < 0.4 ? STRUCK : 1);
    if (shown > 0 && up > 0.02 && burning(view)) {
      drawFire(ctx, stage.benchY, layout.dpr, { shell: stands ? shellName(g.tier, g.rarity, g.isGolden) : '', size, open: !!view.split });
    }
  },

  drawFront(ctx, view) {
    if (shown > 0 && up > 0.3 && !view.split && !calm() && burning(view)) {
      const f = FIRES[shown - 1]!;
      if (f.sparks) sparkAt(ctx, f, true);
      ctx.globalAlpha = 1;
    }
  },
});
