/**
 * The Gold Fever frenzy on the stage: gold rocks rain onto the bench, coins fly, the total runs at the
 * top. When the giant comes the last rocks burst from left to right to make room; when it breaks, the
 * total is counted on a gold plate, and one wave of coins carries it to the wallet while the bench comes
 * back. The rules are in src/game/frenzy.ts; this only draws what they say.
 */
import type { FrenzyShow } from '../game/frenzy';
import { BACK_V, COUNT_TIME, FRONT_V, dropTime } from '../game/frenzy';
import type { Stage } from '../shared/layout';
import { formatNum, INK } from '../shared/theme';
import type { FrenzyRock, Layout, RenderView } from '../shared/types';
import {
  bakeGlyphs, bakeWords, calm, claimStage, crackPicture, drawFigures, drawWords, figuresWidth, GoldSpray, IdleBaker, type Words,
} from './fxGold';
import { clamp, easeInCubic, easeInOut, easeOutBack, easeOutCubic, hash, TAU, type Ctx } from './fxMath';
import { coinSprite, glowSprite, puffSprite } from './fxSprites';
import { beamSprite, blit, BOX_W, chunkSprite, shellName } from './geodeSprites';
import { FLOOR } from './geodeShell';
import { makeCanvas } from './geodeUtil';
import { addLayer } from './layers';
import { drawSprite, sprite } from './sprites';

const ROCK_PX = 330;
const GIANT_PX = 512;
/** The rock's middle lies this far below the top of its box, in radii (blit). */
const BOX_TOP = 1.55;
const HALF_PX = 256;
const PLAQUE_W = 196;
const PLAQUE_H = 58;
const PANEL_W = 268;
const PANEL_H = 172;
/** How far the crest stands over the plate's top edge. */
const CREST = 30;
/** How long a hit shows on a rock, and how long a broken one takes to be gone. */
const HIT_TIME = 0.13;
const POP_TIME = 0.27;
/** The last rocks go off one after another, this far apart. */
const ROW_GAP = 0.06;
/** A rock still in the air at that moment comes down first, this many radii a second. */
const ROW_FALL = 14;
/** The counting plate waits until the giant has flown apart. */
const PANEL_AT = 0.2;
/** What the plate takes to leave, and how the coins of the last wave follow each other. */
const PANEL_OUT = 0.17;
const WAVE = 26;
const WAVE_GAP = 0.014;
const WAVE_FLY = 0.5;

let tier = 0;
/** Three nuggets out of one picture; turned round they make six, so no two on the bench are alike. */
const nuggets: Array<HTMLCanvasElement | null> = [null, null, null];
/** The two halves of each opened nugget, left and right: they part along the same tear. */
const halves: Array<HTMLCanvasElement | null> = [null, null, null, null, null, null];
let dent: HTMLCanvasElement | null = null;
let room: HTMLCanvasElement | null = null;
let drawn = false;
let big: HTMLCanvasElement | null = null;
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
let gemText = '';
let gemsWon = 0;
let phase: FrenzyShow['phase'] = 'rush';
let beaten = false;
/** Seconds since the plate began to leave, and where the coins of the wave go. */
let leaveT = 9;
let coinsOut = 0;
/** The row that bursts as the giant comes, left to right. */
const blank = (): FrenzyRock => ({ id: -1, u: 0, v: 0, r: 0, hits: 0, hitsNeeded: 1, age: 0, giant: false });
const row = Array.from({ length: 5 }, () => ({ rock: blank(), at: 9, done: true }));
let rowT = 9;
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

/**
 * The other two nuggets are the same rendered rock, pushed into another shape: `wide` by height above
 * the floor (0 to 1), `lean` likewise, `tall` by place from left to right (-1 to 1). Every line and gem of
 * the picture stays sharp, and `tint` makes one of them redder gold and the other paler.
 */
const MOULDS: ReadonlyArray<{ wide(up: number): number; lean(up: number): number; tall(at: number): number; tint: string }> = [
  {
    wide: (up) => 0.98 - 0.26 * up + 0.05 * Math.sin(up * 7),
    lean: (up) => 0.16 * up * up,
    // (no more: the tallest rock, place 4, would leave its picture at 1.18)
    tall: (at) => 1.06 + 0.08 * Math.sin(at * 3 + 0.6),
    tint: '#D9480A',
  },
  {
    wide: (up) => 1 + 0.06 * Math.min(1, up * 4) + 0.03 * Math.sin(up * 5),
    lean: (up) => -0.08 * up,
    tall: (at) => 0.79 + 0.15 * Math.sin(at * 2.6) - 0.05 * Math.cos(at * 6),
    tint: '#FFE873',
  },
];

function bakeNugget(i: number, px: number): HTMLCanvasElement | null {
  const plain = nuggets[0] ?? bakeRock(px);
  if (i === 0 || !plain) return plain;
  const m = MOULDS[i - 1]!;
  const k = px / BOX_W;
  const mid = px / 2;
  const floor = (BOX_TOP + FLOOR) * k;
  const crown = floor - 1.8 * k;
  const up = (y: number): number => clamp((floor - y) / (floor - crown), 0, 1);
  // row by row: how wide it is and how far it leans; what lies below the floor stays as it was
  const rows = makeCanvas(px, px);
  const a = rows.getContext('2d')!;
  for (let y = 0; y < px; y++) {
    const w = px * m.wide(up(y));
    a.drawImage(plain, 0, y, px, 1, mid - w / 2 + m.lean(up(y)) * k, y, w, 1);
  }
  // then column by column: how high it stands
  const c = makeCanvas(px, px);
  const g = c.getContext('2d')!;
  for (let x = 0; x < px; x++) {
    const h = floor * m.tall((x - mid) / k);
    g.drawImage(rows, x, 0, 1, floor, x, floor - h, 1, h);
  }
  g.drawImage(rows, 0, floor, px, px - floor, 0, floor, px, px - floor);
  g.globalCompositeOperation = 'source-atop';
  g.globalAlpha = 0.2;
  g.fillStyle = m.tint;
  g.fillRect(0, 0, px, px);
  return c;
}

/** Where the nugget tears, top to bottom: across and down, as parts of its picture. */
const TEAR: ReadonlyArray<readonly [number, number]> = [
  [0.52, -0.02], [0.47, 0.2], [0.55, 0.3], [0.48, 0.42], [0.56, 0.53], [0.46, 0.64], [0.53, 0.76], [0.47, 0.88], [0.51, 1.02],
];

function bakeHalf(i: number): HTMLCanvasElement | null {
  const small = nuggets[i >> 1];
  const side = i % 2;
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

/** Walnut dark that thins out in the middle, where the rocks lie. */
function bakeRoom(): HTMLCanvasElement {
  const c = makeCanvas(128, 96);
  const g = c.getContext('2d')!;
  g.scale(128, 96);
  const dark = g.createRadialGradient(0.5, 0.56, 0.04, 0.5, 0.56, 0.6);
  dark.addColorStop(0, 'rgba(96,40,14,0.5)');
  dark.addColorStop(0.45, 'rgba(76,32,14,0.68)');
  dark.addColorStop(0.85, 'rgba(58,28,12,0.9)');
  dark.addColorStop(1, 'rgba(58,28,12,0.93)');
  g.fillStyle = dark;
  g.fillRect(0, 0, 1, 1);
  return c;
}

/** Where a blow landed: a soft hollow with a bright lower lip. */
function bakeDent(): HTMLCanvasElement {
  const c = makeCanvas(96, 72);
  const g = c.getContext('2d')!;
  g.scale(96, 72);
  const hollow = g.createRadialGradient(0.5, 0.44, 0.02, 0.5, 0.5, 0.46);
  hollow.addColorStop(0, 'rgba(96,36,0,0.75)');
  hollow.addColorStop(0.6, 'rgba(120,52,0,0.42)');
  hollow.addColorStop(1, 'rgba(120,52,0,0)');
  g.fillStyle = hollow;
  g.fillRect(0, 0, 1, 1);
  g.strokeStyle = 'rgba(255,246,190,0.8)';
  g.lineWidth = 0.05;
  g.lineCap = 'round';
  g.beginPath();
  g.ellipse(0.5, 0.5, 0.34, 0.33, 0, 0.35, Math.PI - 0.35);
  g.stroke();
  return c;
}

const shapeOf = (id: number): number => id % 3;
const facing = (id: number): number => ((id >> 1) % 2 ? 1 : -1);

/** The rock's picture never came: a plain cut nugget stands in, in the same box. */
function drawnRock(px: number): HTMLCanvasElement {
  const c = makeCanvas(px, px);
  const g = c.getContext('2d')!;
  const k = px / BOX_W;
  g.setTransform(k, 0, 0, k, px / 2, BOX_TOP * k);
  g.lineJoin = 'round';
  const n = 9;
  const rim = (i: number, r: number): [number, number] => {
    const a = (i / n) * TAU + 0.2;
    return [Math.cos(a) * r * (0.9 + hash(i % n) * 0.12), Math.min(FLOOR, Math.sin(a) * r * 0.94 - 0.04)];
  };
  g.beginPath();
  for (let i = 0; i < n; i++) g.lineTo(...rim(i, 1));
  g.closePath();
  g.strokeStyle = INK;
  g.lineWidth = 0.08;
  g.stroke();
  g.fillStyle = '#E8960F';
  g.fill();
  for (let i = 0; i < n; i++) {
    const light = Math.cos((i / n) * TAU + 0.55 + 2.3);
    g.beginPath();
    for (const p of [rim(i, 1), rim(i + 1, 1), rim(i + 1, 0.52), rim(i, 0.52)]) g.lineTo(p[0], p[1]);
    g.closePath();
    g.fillStyle = light > 0 ? `rgba(255,240,150,${0.2 + light * 0.6})` : `rgba(120,44,0,${-light * 0.55})`;
    g.fill();
  }
  g.beginPath();
  for (let i = 0; i < n; i++) g.lineTo(...rim(i, 0.52));
  g.closePath();
  g.fillStyle = '#FFC93A';
  g.fill();
  return c;
}

/** No picture in time: this fever is played with drawn gold, and the next one asks for the picture again. */
function standIn(): void {
  if (nuggets[0]) return;
  drawn = true;
  nuggets[0] = drawnRock(ROCK_PX);
  for (const i of [1, 2]) nuggets[i] = bakeNugget(i, ROCK_PX);
  for (let i = 0; i < halves.length; i++) halves[i] = bakeHalf(i);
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
  ...[0, 1, 2].map((i) => () => ((nuggets[i] = bakeNugget(i, ROCK_PX)), nuggets[i] !== null)),
  ...[0, 1, 2, 3, 4, 5].map((i) => () => ((halves[i] = bakeHalf(i)), true)),
  () => ((dent ??= bakeDent()), (room ??= bakeRoom()), true),
  () => ((big = bakeRock(GIANT_PX)), true),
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
  rowT = leaveT = 9;
  gold.clear();
  baker.finish();
  standIn();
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

/** The rules move on between update() and the drawing: without this, one frame would show the old phase, or an empty bench. */
function catchUp(view: RenderView, f: FrenzyShow, stage: Stage): void {
  if (!live) begin(view, f);
  if (f.phase === phase) return;
  phase = f.phase;
  if (phase === 'giant') {
    // the rocks still lying there make room, one after another
    was.sort((a, b) => a.u - b.u);
    rowT = 0;
    for (let i = 0; i < row.length; i++) {
      const b = row[i]!;
      Object.assign(b.rock, was[i]!);
      b.done = false;
      b.at = Math.max(i * ROW_GAP, (restOf(b.rock) - b.rock.v) / ROW_FALL);
    }
  } else if (phase === 'total') {
    const { x, y, r } = stage.geode;
    beaten = f.total > f.best;
    gemsWon = f.gems;
    gemText = `+${f.gems}`;
    shake = 10;
    gold.coins(calm() ? 14 : 34, x, y - r * 0.2, 27, 860, 1.3);
    gold.rubble(calm() ? 6 : 14, x, y, 34, chunks, 620, 1.8);
  }
}

/** Where a rock of the rush comes to lie: the small ones are the back row. */
const restOf = (r: FrenzyRock): number => (r.r < 0.6 ? BACK_V : FRONT_V);
const rockX = (s: Stage, r: FrenzyRock): number => s.geode.x + r.u * s.geode.r;
const rockY = (s: Stage, r: FrenzyRock): number => s.geode.y + r.v * s.geode.r;

function drawRock(ctx: Ctx, s: Stage, r: FrenzyRock): void {
  const shape = shapeOf(r.id);
  const img = r.giant ? big ?? nuggets[0] : nuggets[shape] ?? nuggets[0];
  const R = s.geode.r * r.r;
  const x = rockX(s, r);
  const y = rockY(s, r);
  // a shadow on the bench that tightens as the rock comes down
  const floor = r.giant ? s.benchY : s.geode.y + s.geode.r * (restOf(r) + FLOOR * r.r);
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
  const q = hit < HIT_TIME ? Math.sin((hit / HIT_TIME) * Math.PI) * (r.giant ? 0.07 : 0.12) : 0;
  const landed = r.giant ? r.age - 0.22 : r.age - dropTime(0);
  const land = landed > 0 && landed < 0.12 ? Math.sin((landed / 0.12) * Math.PI) * 0.1 : 0;
  const breathe = r.giant && !calm() ? Math.sin(age * 16) * 0.012 : 0;
  ctx.save();
  ctx.translate(x, y + R * FLOOR);
  // a nugget that has been hit stays a little flatter
  const flat = r.giant ? Math.min(0.08, r.hits * 0.008) : r.hits * 0.045;
  ctx.scale((r.giant ? 1 : facing(r.id)) * (1 + q + flat * 0.6 + land + breathe), 1 - q - flat - land + breathe);
  ctx.translate(0, -R * FLOOR);
  blit(ctx, img, R);
  if (dent && !r.giant) {
    for (let i = 0; i < Math.min(2, r.hits); i++) {
      const w = R * (0.72 - i * 0.12);
      ctx.drawImage(dent, (i ? 0.22 : -0.24) * R - w / 2, (i ? -0.02 : -0.42) * R - w * 0.375, w, w * 0.75);
    }
  }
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

function drawPanel(ctx: Ctx, s: Stage, t: number, gems: number, out: number): void {
  if (!panel) return;
  const fit = Math.min(1.12, (s.w - 24) / PANEL_W, (s.h - 12) / (PANEL_H + CREST));
  const pop = calm() ? 1 : easeOutBack(clamp(t / 0.28, 0, 1), 1.2);
  ctx.save();
  // it leaves upwards, after its coins
  const k = clamp(out / PANEL_OUT, 0, 1);
  ctx.globalAlpha = (calm() ? clamp(t / 0.2, 0, 1) : clamp(t / 0.06, 0, 1)) * (1 - k);
  const full = ctx.globalAlpha;
  ctx.translate(s.geode.x, s.y + s.h / 2 + (CREST / 2) * fit - (calm() ? 0 : easeInCubic(k) * 46));
  ctx.scale(fit * pop * (calm() ? 1 : 1 - 0.3 * k), fit * pop * (calm() ? 1 : 1 - 0.3 * k));
  if (beams && !calm()) {
    ctx.save();
    ctx.rotate(age * 0.4);
    ctx.globalAlpha = full * 0.55 * clamp(t * 4, 0, 1);
    ctx.drawImage(beams, -230, -230, 460, 460);
    ctx.restore();
  }
  ctx.drawImage(panel, -PANEL_W / 2, -PANEL_H / 2, PANEL_W, PANEL_H);
  // the crest: a nugget between two coins, over the top edge
  const top = -PANEL_H / 2 - 4;
  ctx.drawImage(coinSprite(), -62, top - 17, 34, 34);
  ctx.drawImage(coinSprite(), 28, top - 17, 34, 34);
  if (nuggets[0]) {
    ctx.save();
    ctx.translate(0, top - 3);
    blit(ctx, nuggets[0], 31);
    ctx.restore();
  }
  drawWords(ctx, wTotal, 0, -PANEL_H / 2 + 37);
  if (gems <= 0 && !beaten && !bestText) ctx.translate(0, 14); // nothing else to say: the sum takes the middle
  const px = Math.min(50, (50 * (PANEL_W - 84)) / Math.max(1, figuresWidth(text, 50)));
  const w = figuresWidth(text, px);
  ctx.drawImage(coinSprite(), -w / 2 - 27, -27, 46, 46);
  drawFigures(ctx, text, 23, -2, px);
  if (gems > 0) {
    const g = gemText;
    const gw = figuresWidth(g, 20);
    drawSprite(ctx, 'icon/gem', -gw / 2 - 4, 32, 25, 25);
    drawFigures(ctx, g, 13, 33, 20);
  }
  const stamp = beaten ? clamp((t - (COUNT_TIME - PANEL_AT)) / 0.16, 0, 1) : 0;
  if (stamp > 0) {
    ctx.save();
    ctx.translate(0, PANEL_H / 2 - 24);
    ctx.rotate(-0.045);
    ctx.globalAlpha = full * stamp;
    drawWords(ctx, wNew, 0, 0, calm() ? 1 : 1 + (1 - stamp) * 1.1);
    ctx.restore();
  } else if (bestText) {
    const bw = figuresWidth(bestText, 19);
    const lw = wBest?.w ?? 0;
    drawWords(ctx, wBest, -bw / 2 - 2, PANEL_H / 2 - 25);
    drawFigures(ctx, bestText, lw / 2 + 2, PANEL_H / 2 - 25, 19);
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
    if (e.type === 'reset') {
      leaveT = 9;
      return end();
    }
    if (e.type === 'frenzy-end') {
      // cut short, there was no plate to take away
      if (phase !== 'total') return;
      leaveT = 0;
      coinsOut = e.total > 0 ? (calm() ? 8 : WAVE) : 0;
      return;
    }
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
      leaveT += dt;
      gold.update(dt);
      if (tier !== view.geode.tier || (drawn && leaveT > 1)) {
        drawn = false;
        tier = view.geode.tier;
        nuggets.fill(null);
        halves.fill(null);
        big = null;
        baker.reset();
      }
      baker.tick(view.phase === 'IDLE' && !view.split && view.time - view.geode.spawnedAt > 0.9);
      return;
    }
    catchUp(view, f, stage);
    age += dt;
    bump += dt;
    shake = Math.max(0, shake - dt * 26);
    for (const m of marks) m.age += dt;
    // while the giant is on the bench the world runs slow, so its coins hang in the air
    gold.update(f.phase === 'giant' && !calm() ? dt * 0.55 : dt);
    rowT += dt;
    for (const b of row) {
      if (b.done) continue;
      b.rock.v = Math.min(restOf(b.rock), b.rock.v + ROW_FALL * dt);
      b.rock.age += dt;
      if (rowT < b.at) continue;
      b.done = true;
      const x = rockX(stage, b.rock);
      const y = rockY(stage, b.rock);
      gold.coins(calm() ? 3 : 6, x, y - stage.geode.r * b.rock.r * 0.2, 22, 620);
      gold.rubble(calm() ? 2 : 4, x, y, 20, chunks);
      shake = Math.max(shake, 4);
    }
    if (f.phase === 'total') shown = Math.floor(f.total * easeOutCubic(clamp((f.phaseAge - PANEL_AT) / 0.8, 0, 1)));
    else if (shown < f.total) shown = Math.min(f.total, shown + Math.max(1, Math.ceil((f.total - shown) * Math.min(1, dt * 14)))); // it rolls
    if (shown !== textOf) {
      textOf = shown;
      text = formatNum(shown);
    }
    remember(f.rocks);
  },

  drawBack(ctx, view, stage) {
    const f = showOf(view);
    if (!f) return;
    catchUp(view, f, stage);
    // the room steps back into walnut shade, and only behind the rocks a lamp stays lit: gold never stands on yellow
    ctx.globalAlpha = clamp(age * 5, 0, 1);
    const reach = Math.max(stage.geode.x, stage.w - stage.geode.x) + 10;
    room ??= bakeRoom();
    ctx.drawImage(room, stage.geode.x - reach, stage.y - 10, reach * 2, stage.h + 20);
    ctx.globalAlpha = 1;
  },

  drawFront(ctx, view, stage, layout) {
    const f = showOf(view);
    if (!f) {
      gold.draw(ctx);
      if (leaveT < PANEL_OUT) drawPanel(ctx, stage, 9, gemsWon, leaveT);
      drawWave(ctx, stage, layout);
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
    drawRow(ctx, s);
    // the back row first
    for (const r of f.rocks) if (r.r < 0.45) drawRock(ctx, s, r);
    for (const r of f.rocks) if (r.r >= 0.45) drawRock(ctx, s, r);
    for (const m of marks) if (m.broke && m.age < POP_TIME) drawPop(ctx, m.x, m.y, m.r, m.age / POP_TIME, s.benchY + s.geode.r * 0.2, m.id);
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
    if (f.phase === 'total') {
      if (f.phaseAge < POP_TIME) drawPop(ctx, s.geode.x, s.geode.y, s.geode.r, f.phaseAge / POP_TIME, s.benchY + s.geode.r * 0.2, 0);
      if (f.phaseAge >= PANEL_AT) drawPanel(ctx, s, f.phaseAge - PANEL_AT, f.gems, 0);
    } else drawTotal(ctx, s, f);
  },

  takesStage: (view) => view.frenzy !== null,
});

/** The last rocks of the rush: each stands until its turn, then flies apart. */
function drawRow(ctx: Ctx, s: Stage): void {
  if (rowT > ROW_GAP * 5 + POP_TIME) return;
  for (const { rock, at, done } of row) {
    if (!done) drawRock(ctx, s, rock);
    else if (rowT < at + POP_TIME) drawPop(ctx, rockX(s, rock), rockY(s, rock), s.geode.r * rock.r, (rowT - at) / POP_TIME, s.benchY + s.geode.r * 0.2, rock.id);
  }
}

/** The total goes home: one wave of coins out of the plate, over the bench as it comes back. */
function drawWave(ctx: Ctx, s: Stage, layout: Layout): void {
  if (coinsOut <= 0) return;
  if (leaveT > WAVE_GAP * coinsOut + WAVE_FLY) {
    coinsOut = 0;
    return;
  }
  const to = layout.coinTarget;
  const img = coinSprite();
  const wide = Math.min(150, s.w * 0.36);
  for (let i = 0; i < coinsOut; i++) {
    const k = (leaveT - i * WAVE_GAP) / WAVE_FLY;
    if (k >= 1) continue;
    const a = hash(i * 5.3) - 0.5;
    const fromX = s.geode.x + ((i / (coinsOut - 1)) * 2 - 1) * -wide;
    const fromY = s.y + s.h * 0.5 + a * 60;
    const m = easeInOut(clamp(k, 0, 1));
    // up over a crest first, so that the wave has a back to it
    const bend = Math.sin(m * Math.PI);
    const x = fromX + (to.x - fromX) * m + bend * (44 + a * 40);
    const y = fromY + (to.y - fromY) * m - bend * (18 + a * 30);
    const px = 31 * (1 - 0.35 * m) * clamp((k + 0.1) / 0.1, 0, 1);
    const thin = calm() ? 1 : 0.35 + 0.65 * Math.abs(Math.cos(leaveT * 11 + i));
    if (px > 0) ctx.drawImage(img, x - (px * thin) / 2, y - px / 2, px * thin, px);
  }
}

/**
 * Where each rock lay at the last frame. As many places as the bench holds in the rush: every one is written
 * anew each frame, so nothing of an earlier fever can stay behind and burst again.
 */
const was = row.map(blank);
function remember(rocks: readonly FrenzyRock[]): void {
  for (let i = 0; i < rocks.length; i++) Object.assign(was[i]!, rocks[i]!);
}

/** The nugget opens: two halves turn away from each other, drop under the edge of the bench and are gone. */
function drawPop(ctx: Ctx, x: number, y: number, r: number, k: number, floor: number, id: number): void {
  const still = calm();
  const flip = facing(id);
  const shape = shapeOf(id);
  const w = r * BOX_W;
  // the picture hangs higher over the rock's middle than under it
  const up = (w * 1.55) / 2.6 - w / 2;
  const fall = Math.max(r * 1.1, floor - y + r * 0.7);
  ctx.globalAlpha = clamp((1 - k) * (POP_TIME / 0.08), 0, 1);
  for (let i = 0; i < 2; i++) {
    const img = halves[shape * 2 + i] ?? halves[i];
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
