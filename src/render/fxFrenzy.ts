/**
 * The Gold Fever frenzy on the stage: gold rocks rain onto the bench, coins fly, the total runs at the
 * top. The rules are in src/game/frenzy.ts; this only draws what they say.
 */
import type { FrenzyShow } from '../game/frenzy';
import { BACK_V, COUNT_TIME, FRONT_V, dropTime } from '../game/frenzy';
import type { Stage } from '../shared/layout';
import { formatNum } from '../shared/theme';
import type { FrenzyRock, RenderView } from '../shared/types';
import {
  bakeGlyphs, bakeWords, calm, claimStage, crackPicture, drawFigures, drawWords, figuresWidth, GoldSpray, IdleBaker, type Words,
} from './fxGold';
import { clamp, easeOutBack, easeOutCubic, TAU, type Ctx } from './fxMath';
import { coinSprite, glowSprite, puffSprite } from './fxSprites';
import { beamSprite, blit, BOX_W, chunkSprite, shellName } from './geodeSprites';
import { FLOOR } from './geodeShell';
import { makeCanvas } from './geodeUtil';
import { addLayer } from './layers';
import { drawSprite, sprite } from './sprites';

const ROCK_PX = 330;
const GIANT_PX = 512;
const HALF_PX = 256;
const PLAQUE_W = 196;
const PLAQUE_H = 58;
const PANEL_W = 268;
const PANEL_H = 168;
/** How long a hit shows on a rock, and how long a broken one takes to be gone. */
const HIT_TIME = 0.13;
const POP_TIME = 0.27;

let tier = 0;
let small: HTMLCanvasElement | null = null;
let big: HTMLCanvasElement | null = null;
/** The two halves of an opened nugget, left and right: they part along the same tear. */
const halves: Array<HTMLCanvasElement | null> = [null, null];
let plaque: HTMLCanvasElement | null = null;
let panel: HTMLCanvasElement | null = null;
let beams: HTMLCanvasElement | null = null;
const chunks: Array<HTMLCanvasElement | null> = [];
let wTitle: Words | null = null;
let wTap: Words | null = null;
let wTotal: Words | null = null;
let wBest: Words | null = null;
let wNew: Words | null = null;
let wChain: Words | null = null;

const gold = new GoldSpray(72);

/** Hits still showing: by rock id, so nothing hangs on the rocks themselves. */
const marks = Array.from({ length: 10 }, () => ({ id: -1, age: 9, x: 0, y: 0, r: 0, broke: false }));
let mark = 0;

let live = false;
let age = 0;
let shown = 0;
let bump = 9;
let shake = 0;
let textOf = -1;
let text = '0';
let bestText = '';
let phase: FrenzyShow['phase'] = 'rush';
let beaten = false;
let waiting: { img: HTMLImageElement; tilt: number } | null = null;

/** The rock's picture, resampled once: its loose coins at the foot are cut off with the empty border. */
function bakeRock(px: number): HTMLCanvasElement | null {
  const img = sprite(shellName(tier, 'COMMON', true));
  if (!img) return null;
  const c = makeCanvas(px, px);
  const g = c.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, px, px);
  return c;
}

/** Where the nugget tears, top to bottom: across and down, as parts of its picture. */
const TEAR: ReadonlyArray<readonly [number, number]> = [
  [0.52, -0.02], [0.47, 0.2], [0.55, 0.3], [0.48, 0.42], [0.56, 0.53], [0.46, 0.64], [0.53, 0.76], [0.47, 0.88], [0.51, 1.02],
];

function bakeHalf(side: 0 | 1): HTMLCanvasElement | null {
  if (!small) return null;
  const px = HALF_PX;
  const c = makeCanvas(px, px);
  const g = c.getContext('2d')!;
  g.lineJoin = 'miter';
  g.save();
  g.beginPath();
  for (const [x, y] of TEAR) g.lineTo(x * px, y * px);
  g.lineTo(side ? px * 1.1 : -px * 0.1, px * 1.1);
  g.lineTo(side ? px * 1.1 : -px * 0.1, -px * 0.1);
  g.closePath();
  g.clip();
  g.imageSmoothingQuality = 'high';
  g.drawImage(small, 0, 0, px, px);
  g.restore();
  // the broken side is clean, bright metal: facets between the tear and a rounded lip under the crust
  g.globalCompositeOperation = 'source-atop';
  const way = side ? 1 : -1;
  const inner = TEAR.map(([x, y], i) => [
    0.51 + way * (0.05 + 0.13 * Math.sin(Math.PI * Math.min(1, Math.max(0, y))) + ((i * 7) % 3) * 0.012), y + ((i * 5) % 3 - 1) * 0.02,
  ] as const);
  const poly = (tone: string, ...pts: ReadonlyArray<readonly [number, number]>): void => {
    g.beginPath();
    for (const [x, y] of pts) g.lineTo(x * px, y * px);
    g.closePath();
    g.fillStyle = tone;
    g.fill();
  };
  poly('#6E3204', ...TEAR, ...inner.map(([x, y]) => [x + way * 0.022, y] as const).reverse());
  const tones = ['#FFE27A', '#F2A91C', '#FFF7CF', '#FFC936', '#FFD95A', '#E08E10', '#FFEFA0'];
  for (let i = 1; i < TEAR.length; i++) {
    // the left half is turned to the lamp, the right one a little away from it
    poly(tones[(i * 3 + side) % tones.length]!, TEAR[i - 1]!, TEAR[i]!, inner[i]!);
    poly(tones[(i * 5 + 1 + side * 2) % tones.length]!, TEAR[i - 1]!, inner[i]!, inner[i - 1]!);
  }
  g.globalAlpha = 0.8;
  g.lineWidth = px * 0.008;
  g.strokeStyle = '#FFFDE8';
  g.beginPath();
  for (const [x, y] of TEAR) g.lineTo((x + way * 0.004) * px, y * px);
  g.stroke();
  return c;
}

function bakePlaque(): HTMLCanvasElement {
  const q = 3;
  const c = makeCanvas(PLAQUE_W * q, PLAQUE_H * q);
  const g = c.getContext('2d')!;
  g.scale(q, q);
  const box = (inset: number, fill: string | CanvasGradient): void => {
    g.beginPath();
    g.roundRect(inset, inset, PLAQUE_W - inset * 2, PLAQUE_H - inset * 2, 19 - inset * 0.7);
    g.fillStyle = fill;
    g.fill();
  };
  const brass = g.createLinearGradient(0, 0, 0, PLAQUE_H);
  brass.addColorStop(0, '#FFF1A8');
  brass.addColorStop(0.5, '#E9A21E');
  brass.addColorStop(1, '#9A5406');
  const dark = g.createLinearGradient(0, 0, 0, PLAQUE_H);
  dark.addColorStop(0, '#5A1E08');
  dark.addColorStop(1, '#230A02');
  box(0, '#2B1A14');
  box(1.6, brass);
  box(4.6, '#2B1A14');
  box(5.8, dark);
  g.fillStyle = 'rgba(255,220,150,0.13)';
  g.beginPath();
  g.roundRect(9, 8, PLAQUE_W - 18, 15, 9);
  g.fill();
  // the groove the clock runs in
  g.fillStyle = '#120500';
  g.beginPath();
  g.roundRect(16, PLAQUE_H - 15, PLAQUE_W - 32, 6, 3);
  g.fill();
  return c;
}

function bakePanel(): HTMLCanvasElement {
  const q = 3;
  const c = makeCanvas(PANEL_W * q, PANEL_H * q);
  const g = c.getContext('2d')!;
  g.scale(q, q);
  const box = (inset: number, fill: string | CanvasGradient): void => {
    g.beginPath();
    g.roundRect(inset, inset, PANEL_W - inset * 2, PANEL_H - inset * 2, 26 - inset * 0.7);
    g.fillStyle = fill;
    g.fill();
  };
  const brass = g.createLinearGradient(0, 0, 0, PANEL_H);
  brass.addColorStop(0, '#FFF6BE');
  brass.addColorStop(0.35, '#F5B52C');
  brass.addColorStop(1, '#8E4A04');
  const dark = g.createRadialGradient(PANEL_W / 2, PANEL_H * 0.5, 10, PANEL_W / 2, PANEL_H * 0.5, PANEL_W * 0.6);
  dark.addColorStop(0, '#8A3A0C');
  dark.addColorStop(1, '#2A0D03');
  box(0, '#2B1A14');
  box(2, brass);
  box(7, '#2B1A14');
  box(8.5, dark);
  for (const [x, y] of [[15, 15], [PANEL_W - 15, 15], [15, PANEL_H - 15], [PANEL_W - 15, PANEL_H - 15]] as const) {
    g.beginPath();
    g.arc(x, y, 3, 0, TAU);
    g.fillStyle = '#FFE58A';
    g.fill();
  }
  return c;
}

const baker = new IdleBaker([
  () => (bakeGlyphs(), true),
  () => ((small = bakeRock(ROCK_PX)), small !== null),
  () => ((big = bakeRock(GIANT_PX)), true),
  () => ((halves[0] = bakeHalf(0)), (halves[1] = bakeHalf(1)), true),
  () => ((plaque ??= bakePlaque()), true),
  () => ((panel ??= bakePanel()), true),
  () => ((beams ??= beamSprite(14, ['#FFE27A', '#FFB52E'])), true),
  () => (crackPicture(0), crackPicture(1), gold.bake(), true),
  () => ((wTitle ??= bakeWords('GOLD FEVER!', 25)), (wTap ??= bakeWords('Tap the gold!', 17, true)), true),
  () => ((wTotal ??= bakeWords('Fever total', 19)), (wBest ??= bakeWords('Best', 15)), true),
  () => ((wNew ??= bakeWords('NEW BEST!', 23, true)), (wChain ??= bakeWords('chain', 13)), true),
  () => (glowSprite('#FFE58A'), puffSprite('#F3D9A4'), true),
  () => {
    for (let i = 0; i < 6; i++) chunks[i] = chunkSprite(tier, true, i);
    return true;
  },
]);

const showOf = (view: RenderView): FrenzyShow | null => view.frenzy as FrenzyShow | null;

function begin(view: RenderView, f: FrenzyShow): void {
  live = true;
  age = shown = shake = 0;
  bump = 9;
  textOf = -1;
  phase = 'rush';
  beaten = false;
  bestText = f.best > 0 ? formatNum(f.best) : '';
  for (const m of marks) m.age = 9;
  gold.clear();
  baker.finish();
  const g = view.geode;
  const img = sprite(shellName(g.tier, g.rarity, g.isGolden));
  waiting = img && { img, tilt: g.seed % 2 ? 1 : -1 };
  claimStage('frenzy', true);
}

function end(): void {
  live = false;
  waiting = null;
  claimStage('frenzy', false);
}

const rockX = (s: Stage, r: FrenzyRock): number => s.geode.x + r.u * s.geode.r;
const rockY = (s: Stage, r: FrenzyRock): number => s.geode.y + r.v * s.geode.r;

function drawRock(ctx: Ctx, s: Stage, r: FrenzyRock): void {
  const img = r.giant ? big ?? small : small;
  const R = s.geode.r * r.r;
  const x = rockX(s, r);
  const y = rockY(s, r);
  // a shadow on the bench that tightens as the rock comes down
  const floor = r.giant ? s.benchY : s.geode.y + s.geode.r * ((r.r < 0.6 ? BACK_V : FRONT_V) + FLOOR * r.r);
  const near = clamp(1 - (floor - (y + R * FLOOR)) / (s.geode.r * 2), 0, 1);
  ctx.globalAlpha = 0.42 * near;
  ctx.fillStyle = '#2A1002';
  ctx.beginPath();
  ctx.ellipse(x, floor + 1, R * (0.55 + 0.4 * near), R * 0.15, 0, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;
  if (!img) return;
  let hit = 9;
  for (const m of marks) if (m.id === r.id && !m.broke) hit = Math.min(hit, m.age);
  const q = hit < HIT_TIME ? Math.sin((hit / HIT_TIME) * Math.PI) * (r.giant ? 0.07 : 0.16) : 0;
  const landed = r.giant ? r.age - 0.22 : r.age - dropTime(0);
  const land = landed > 0 && landed < 0.12 ? Math.sin((landed / 0.12) * Math.PI) * 0.1 : 0;
  const breathe = r.giant && !calm() ? Math.sin(age * 16) * 0.012 : 0;
  ctx.save();
  ctx.translate(x, y + R * FLOOR);
  // every other one is turned round, so five of a kind never look stamped
  ctx.scale((r.id % 2 ? 1 : -1) * (1 + q + land + breathe), 1 - q - land + breathe);
  ctx.translate(0, -R * FLOOR);
  blit(ctx, img, R);
  const step = r.giant ? (r.hits > 7 ? 1 : r.hits > 2 ? 0 : -1) : r.hits >= 2 ? 1 : r.hits === 1 ? 0 : -1;
  if (step >= 0) ctx.drawImage(crackPicture(step), -R * 0.92, -R * 0.86, R * 1.84, R * 1.84);
  if (hit < HIT_TIME) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.6 * (1 - hit / HIT_TIME);
    ctx.drawImage(glowSprite('#FFE58A'), -R * 1.2, -R * 1.2, R * 2.4, R * 2.4);
  }
  ctx.restore();
}

/** Bigger while it jumps, always whole: the words shrink before they touch the rim. */
function drawTotal(ctx: Ctx, s: Stage, f: FrenzyShow): void {
  if (!plaque) return;
  const fit = Math.min(1, (s.h * 0.27) / PLAQUE_H);
  const x = s.geode.x;
  const y = s.y + 6 + (PLAQUE_H * fit) / 2;
  const drop = calm() ? 0 : (1 - easeOutCubic(clamp(age / 0.25, 0, 1))) * -70;
  ctx.save();
  ctx.translate(x, y + drop);
  ctx.scale(fit, fit);
  ctx.drawImage(plaque, -PLAQUE_W / 2, -PLAQUE_H / 2, PLAQUE_W, PLAQUE_H);
  const left = clamp(f.timeLeft / f.duration, 0, 1);
  const hurry = f.timeLeft < 3 && Math.floor(age * 6) % 2 === 0;
  ctx.fillStyle = hurry ? '#FF5A2A' : '#FFC62E';
  if (left > 0.01) {
    ctx.beginPath();
    ctx.roundRect(-PLAQUE_W / 2 + 17, PLAQUE_H / 2 - 14, (PLAQUE_W - 34) * left, 4, 2);
    ctx.fill();
  }
  if (f.total <= 0 && age < 1.6) drawWords(ctx, wTitle, 0, -5);
  else {
    const swell = calm() ? 1 : 1 + 0.16 * Math.max(0, 1 - bump / 0.14);
    const px = Math.min(32, (32 * (PLAQUE_W - 74)) / Math.max(1, figuresWidth(text, 32)));
    const w = figuresWidth(text, px);
    ctx.scale(swell, swell);
    ctx.drawImage(coinSprite(), -w / 2 - 19, -20, 30, 30);
    drawFigures(ctx, text, 15, -5, px);
  }
  ctx.restore();
}

function drawPanel(ctx: Ctx, s: Stage, f: FrenzyShow): void {
  if (!panel) return;
  const t = f.phaseAge;
  const fit = Math.min(1.12, (s.w - 24) / PANEL_W, (s.h - 14) / PANEL_H);
  const pop = calm() ? 1 : easeOutBack(clamp(t / 0.28, 0, 1));
  ctx.save();
  ctx.translate(s.geode.x, s.y + s.h / 2);
  ctx.scale(fit * pop, fit * pop);
  if (beams && !calm()) {
    ctx.save();
    ctx.rotate(age * 0.4);
    ctx.globalAlpha = 0.55 * clamp(t * 4, 0, 1);
    ctx.drawImage(beams, -230, -230, 460, 460);
    ctx.restore();
  }
  ctx.drawImage(panel, -PANEL_W / 2, -PANEL_H / 2, PANEL_W, PANEL_H);
  drawWords(ctx, wTotal, 0, -PANEL_H / 2 + 27);
  const px = Math.min(50, (50 * (PANEL_W - 84)) / Math.max(1, figuresWidth(text, 50)));
  const w = figuresWidth(text, px);
  ctx.drawImage(coinSprite(), -w / 2 - 27, -36, 46, 46);
  drawFigures(ctx, text, 23, -11, px);
  if (f.gems > 0) {
    const g = `+${f.gems}`;
    const gw = figuresWidth(g, 20);
    drawSprite(ctx, 'icon/gem', -gw / 2 - 4, 26, 25, 25);
    drawFigures(ctx, g, 13, 27, 20);
  }
  const stamp = beaten ? clamp((t - COUNT_TIME) / 0.16, 0, 1) : 0;
  if (stamp > 0) {
    ctx.save();
    ctx.translate(0, PANEL_H / 2 - 27);
    ctx.rotate(-0.045);
    ctx.globalAlpha = stamp;
    drawWords(ctx, wNew, 0, 0, calm() ? 1 : 1 + (1 - stamp) * 1.1);
    ctx.restore();
  } else if (bestText) {
    const bw = figuresWidth(bestText, 19);
    const lw = wBest?.w ?? 0;
    drawWords(ctx, wBest, -bw / 2 - 2, PANEL_H / 2 - 28);
    drawFigures(ctx, bestText, lw / 2 + 2, PANEL_H / 2 - 28, 19);
  }
  ctx.restore();
}

/** The rock that was waiting rolls aside, out of the rain. */
function drawAside(ctx: Ctx, s: Stage): void {
  if (!waiting || age > 0.32) return;
  const k = age / 0.32;
  const { x, y, r } = s.geode;
  ctx.save();
  ctx.globalAlpha = 1 - k;
  ctx.translate(x + waiting.tilt * k * k * r * 2.4, y - Math.sin(k * Math.PI) * r * 0.2);
  if (!calm()) ctx.rotate(waiting.tilt * k * 0.9);
  blit(ctx, waiting.img, r * (1 - 0.2 * k));
  ctx.restore();
}

addLayer({
  handle(e, view, stage) {
    if (e.type === 'reset') return end();
    if (e.type !== 'frenzy-hit') return;
    const f = showOf(view);
    if (!f) return;
    bump = 0;
    const R = stage.geode.r;
    // a broken rock has already left the list: its place is known from the frame before
    const m = marks[mark]!;
    mark = (mark + 1) % marks.length;
    const rock = f.rocks.find((r) => r.id === e.id);
    const seen = rock ?? was.find((w) => w.id === e.id);
    if (!seen) return;
    m.id = e.id;
    m.age = 0;
    m.x = stage.geode.x + seen.u * R;
    m.y = stage.geode.y + seen.v * R;
    m.r = seen.r * R;
    m.broke = e.broke;
    const few = calm() ? 0.5 : 1;
    if (e.giant) {
      gold.coins(Math.round(5 * few), m.x, m.y - R * 0.5, 24, 640, 0.9);
      gold.rubble(2, m.x, m.y - R * 0.3, 20, chunks);
      shake = 5;
    } else if (e.broke) {
      gold.coins(Math.round(5 * few), m.x, m.y - m.r * 0.2, 21);
      gold.rubble(Math.round(4 * few), m.x, m.y, 20, chunks);
      shake = Math.max(shake, 3.2);
    } else gold.rubble(2, m.x, m.y - m.r * 0.4, 13, chunks);
  },

  update(dt, view, stage) {
    const f = showOf(view);
    if (!f) {
      if (live) end();
      gold.update(dt);
      if (tier !== view.geode.tier) {
        tier = view.geode.tier;
        small = big = halves[0] = halves[1] = null;
        baker.reset();
      }
      baker.tick(view.phase === 'IDLE' && !view.split && view.time - view.geode.spawnedAt > 0.9);
      return;
    }
    if (!live) begin(view, f);
    age += dt;
    bump += dt;
    shake = Math.max(0, shake - dt * 26);
    for (const m of marks) m.age += dt;
    // while the giant is on the bench the world runs slow, so its coins hang in the air
    gold.update(f.phase === 'giant' && !calm() ? dt * 0.55 : dt);
    if (f.phase !== phase) {
      phase = f.phase;
      const { x, y, r } = stage.geode;
      if (phase === 'giant') shake = 9;
      if (phase === 'total') {
        beaten = f.total > f.best;
        shake = 10;
        gold.coins(calm() ? 14 : 34, x, y - r * 0.2, 27, 860, 1.3);
        gold.rubble(calm() ? 6 : 14, x, y, 34, chunks, 620, 1.8);
      }
    }
    const goal = f.phase === 'total' ? Math.floor(f.total * easeOutCubic(clamp(f.phaseAge / (COUNT_TIME * 0.9), 0, 1))) : f.total;
    shown = goal;
    if (shown !== textOf) {
      textOf = shown;
      text = formatNum(shown);
    }
    remember(f.rocks);
  },

  drawBack(ctx, view, stage) {
    if (!view.frenzy) return;
    // the room steps back into warm shade, so the gold on the bench is the brightest thing in it
    ctx.globalAlpha = 0.46 * clamp(age * 5, 0, 1);
    ctx.fillStyle = '#4A1602';
    ctx.fillRect(-10, stage.y - 10, stage.w + 20, stage.h + 20);
    ctx.globalAlpha = 1;
  },

  drawFront(ctx, view, stage) {
    const f = showOf(view);
    if (!f) {
      gold.draw(ctx);
      return;
    }
    const s = stage;
    ctx.save();
    if (shake > 0.2 && !calm()) ctx.translate(Math.sin(age * 90) * shake * 0.6, Math.cos(age * 71) * shake * 0.6);
    drawAside(ctx, s);
    if (f.phase === 'giant' && beams) {
      ctx.save();
      ctx.translate(s.geode.x, s.geode.y);
      if (!calm()) ctx.rotate(age * 0.5);
      ctx.globalAlpha = 0.7;
      const B = s.geode.r * 2.3;
      ctx.drawImage(beams, -B, -B, B * 2, B * 2);
      ctx.restore();
    }
    // the back row first
    for (const r of f.rocks) if (r.r < 0.45) drawRock(ctx, s, r);
    for (const r of f.rocks) if (r.r >= 0.45) drawRock(ctx, s, r);
    for (const m of marks) if (m.broke && m.age < POP_TIME) drawPop(ctx, m.x, m.y, m.r, m.age / POP_TIME, s.benchY + s.geode.r * 0.2, m.id % 2 ? 1 : -1);
    gold.draw(ctx);
    if (f.phase === 'rush' && f.count === 0 && age > 0.5) drawWords(ctx, wTap, s.geode.x, s.bar.y + s.bar.h / 2);
    if (f.phase === 'rush' && f.chain >= 3 && wChain) {
      const cy = s.bar.y + s.bar.h / 2;
      const n = String(f.chain);
      const nw = figuresWidth(n, 26);
      drawFigures(ctx, n, s.geode.x - wChain.w / 2, cy, 26);
      drawWords(ctx, wChain, s.geode.x + nw / 2 + 2, cy + 3);
    }
    ctx.restore();
    if (f.phase === 'total') drawPanel(ctx, s, f);
    else drawTotal(ctx, s, f);
  },

  takesStage: (view) => view.frenzy !== null,
});

/** Where each rock lay at the last frame. */
const was = Array.from({ length: 6 }, () => ({ id: -1, u: 0, v: 0, r: 0 }));
function remember(rocks: readonly FrenzyRock[]): void {
  for (let i = 0; i < was.length; i++) {
    const w = was[i]!;
    const r = rocks[i];
    if (!r) continue;
    w.id = r.id;
    w.u = r.u;
    w.v = r.v;
    w.r = r.r;
  }
}

/** The nugget opens: two halves turn away from each other, drop under the edge of the bench and are gone. */
function drawPop(ctx: Ctx, x: number, y: number, r: number, k: number, floor: number, flip: number): void {
  const still = calm();
  const w = r * BOX_W;
  // the picture hangs higher over the rock's middle than under it
  const up = (w * 1.55) / 2.6 - w / 2;
  const fall = Math.max(r * 1.1, floor - y + r * 0.7);
  ctx.globalAlpha = clamp((1 - k) * (POP_TIME / 0.08), 0, 1);
  for (let i = 0; i < 2; i++) {
    const img = halves[i];
    if (!img) continue;
    const dir = (i ? 1 : -1) * flip;
    ctx.save();
    ctx.translate(x + dir * r * (0.12 + 0.62 * easeOutCubic(k)), y - up + (still ? 0 : fall * k * k - Math.sin(Math.min(1, k * 2) * Math.PI) * r * 0.2));
    ctx.scale(flip, 1);
    ctx.rotate(dir * flip * (still ? 0.12 : 0.1 + 0.38 * k));
    ctx.drawImage(img, -w / 2, -w / 2, w, w);
    ctx.restore();
  }
  const g = r * (0.9 + k * 0.5);
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.7 * clamp(1 - k * 2.2, 0, 1);
  ctx.drawImage(glowSprite('#FFE58A'), x - g, y - g, g * 2, g * 2);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
}
