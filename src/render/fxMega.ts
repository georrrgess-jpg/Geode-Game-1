/**
 * The Mega-Geode: every tenth rock is bigger, lands like it means it, and opens glowing weak spots
 * between its hits (src/game/megaSpots.ts). The rock itself is drawn by geodeRenderer.
 */
import { MEGA_SPOT_TIME } from '../game/megaSpots';
import { SPAWN_TIME } from '../game/balance';
import type { Stage } from '../shared/layout';
import type { ActiveGeode, Layout, Rarity } from '../shared/types';
import { bakeWords, calm, claimStage, drawWords, GoldSpray, IdleBaker, type Words } from './fxGold';
import { clamp, easeOutBack, easeOutCubic, TAU, type Ctx } from './fxMath';
import { splitHold } from './fxReveal';
import { coinSprite, glowSprite, puffSprite } from './fxSprites';
import { shardSprite } from './geodeSprites';
import { makeCanvas } from './geodeUtil';
import { addLayer } from './layers';

/** How high the art of each shell reaches, in radii: a crowned Mega grows less, so its crown stays in sight. */
const REACH: Record<Rarity, number> = { COMMON: 1, RARE: 1.12, EPIC: 1.27, MYTHIC: 1.5 };
export const MEGA_SCALE = 1.25;
/** A bigger rock is also lifted, so its foot stays clear of the pips. */
export const megaLift = (g: ActiveGeode): number => (g.isMega ? 0.36 * (megaScale(g) - 1) : 0);
export const megaScale = (g: ActiveGeode): number =>
  g.isMega ? clamp(1.44 / REACH[g.rarity], 1, MEGA_SCALE) : 1;

const DUST = '#E9D2A6';
const PIP = 11;
const BONUS = [15, 30, 45, 60, 75].map((n) => `+${n}%`);

const gold = new GoldSpray(56);
const slabs: Array<HTMLCanvasElement | null> = [];
const bonuses: Array<Words | null> = [];
let slabsOf = -1;
let plate: HTMLCanvasElement | null = null;
let pipOff: HTMLCanvasElement | null = null;
let pipOn: HTMLCanvasElement | null = null;
/** One for each spot that can be open at once, no two turned alike. */
const wounds: HTMLCanvasElement[] = [];

let up = false;
let landed = 9;
let hits = 0;
let hitAge = 9;
let bonus = 0;
let bonusAge = 9;
/** The last spots tapped, bursting: the engine clears its list as soon as they are all gone. */
const burst = Array.from({ length: 3 }, () => ({ u: 0, v: 0, age: 9 }));

function pip(lit: boolean): HTMLCanvasElement {
  const q = 4;
  const side = PIP * 2 + 4;
  const c = makeCanvas(side * q, side * q);
  const g = c.getContext('2d')!;
  g.scale(q, q);
  g.translate(side / 2, side / 2);
  const gem = (r: number, fill: string | CanvasGradient): void => {
    g.beginPath();
    g.moveTo(0, -r);
    g.lineTo(r * 0.92, 0);
    g.lineTo(0, r);
    g.lineTo(-r * 0.92, 0);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  };
  gem(PIP + 1, '#2B1A14');
  gem(PIP - 0.6, lit ? '#FFF3B4' : '#B8863A');
  const face = g.createLinearGradient(0, -PIP, 0, PIP);
  for (const [at, color] of lit ? [[0, '#FFF6B0'], [0.5, '#FFB81E'], [1, '#D96A00']] as const : [[0, '#4A2A16'], [1, '#1F0E06']] as const) {
    face.addColorStop(at, color);
  }
  gem(PIP - 3, face);
  if (lit) {
    g.beginPath();
    g.moveTo(0, -PIP + 4);
    g.lineTo(-PIP * 0.55, -0.5);
    g.lineTo(-1, -1.5);
    g.fillStyle = 'rgba(255,255,255,0.75)';
    g.fill();
  }
  return c;
}

const LIP = '#FFE2AE';
const PIT = '#2A130C';
/** A jagged hole broken in the shell, dark at its walls and hot at the bottom; the lamp catches its lower right lip. */
function bakeWound(turn: number): HTMLCanvasElement {
  const px = 200;
  const c = makeCanvas(px, px);
  const g = c.getContext('2d')!;
  g.translate(px / 2, px / 2);
  g.lineJoin = 'round';
  // no two sides alike: long flat breaks between short bites
  const rim = [72, 60, 76, 52, 66, 80, 58, 70, 50, 74];
  const n = rim.length;
  const hole = (k: number, dx: number, dy: number, fill: string | CanvasGradient): void => {
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const a = turn + ((i + [0, 0.3, -0.1, 0.2, -0.3, 0.1, 0.35, -0.05, -0.25, 0.15][i]!) / n) * TAU;
      const d = rim[(i + Math.round(turn * 2)) % n]!;
      g.lineTo(Math.cos(a) * d * k + dx, Math.sin(a) * d * k + dy);
    }
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  };
  // short splits run on into the shell
  g.lineCap = 'round';
  for (const [dx, style, w] of [[3, LIP, 6], [0, PIT, 7]] as const) {
    g.strokeStyle = style;
    g.lineWidth = w;
    for (let i = 0; i < 4; i++) {
      const a = turn + 0.5 + i * 1.62;
      g.beginPath();
      g.moveTo(Math.cos(a) * 50 + dx, Math.sin(a) * 50 + dx);
      g.lineTo(Math.cos(a + 0.12) * 78 + dx, Math.sin(a + 0.12) * 78 + dx);
      g.lineTo(Math.cos(a + 0.02) * 92 + dx, Math.sin(a + 0.02) * 92 + dx);
      g.stroke();
    }
  }
  hole(1, 8, 9, LIP);
  hole(1, 0, 0, PIT);
  // the near wall, upper left, keeps its shade
  const heat = g.createRadialGradient(4, 6, 0, 4, 6, 62);
  for (const [at, colour] of [[0, '#FFFFFF'], [0.22, '#FFF0A0'], [0.5, '#FFA51E'], [0.78, '#E04A00'], [1, '#7A1E00']] as const) heat.addColorStop(at, colour);
  hole(0.76, 5, 7, heat);
  return c;
}

const PLATE_W = 104;
const PLATE_H = 27;
function bakePlate(): HTMLCanvasElement {
  const q = 3;
  const c = makeCanvas(PLATE_W * q, PLATE_H * q);
  const g = c.getContext('2d')!;
  g.scale(q, q);
  for (const [inset, fill] of [[0, '#2B1A14'], [1.5, '#D9A441'], [3.5, '#2B1A14'], [4.5, '#4A1E0A']] as const) {
    g.beginPath();
    g.roundRect(inset, inset, PLATE_W - inset * 2, PLATE_H - inset * 2, PLATE_H / 2 - inset);
    g.fillStyle = fill;
    g.fill();
  }
  return c;
}

const baker = new IdleBaker([
  () => ((plate ??= bakePlate()), (pipOff ??= pip(false)), (pipOn ??= pip(true)), true),
  ...[0.2, 2.5, 4.4].map((turn, i) => () => ((wounds[i] ??= bakeWound(turn)), true)),
  () => (gold.bake(), glowSprite('#FFE58A'), glowSprite('#FF7A10'), puffSprite(DUST), true),
  ...BONUS.map((text, i) => () => ((bonuses[i] ??= bakeWords(text, 16, true)), true)),
]);

function bakeSlabs(g: ActiveGeode): void {
  if (slabsOf === g.id) return;
  for (let i = 0; i < 4; i++) slabs[i] = shardSprite(g.tier, g.rarity, false, i * 2);
  if (slabs[3]) slabsOf = g.id;
}

function throwSlabs(s: Stage, n: number, u: number, v: number, size: number): void {
  const { x, y, r } = s.geode;
  gold.rubble(calm() ? 1 : n, x + u * r, y + v * r, r * size, slabs, 520, 1.1);
}

function drawLanding(ctx: Ctx, s: Stage): void {
  const t = landed;
  if (t < 0 || t > 0.6) return;
  const { x, r } = s.geode;
  const k = t / 0.6;
  const puff = puffSprite(DUST);
  const n = calm() ? 4 : 10;
  for (let i = 0; i < n; i++) {
    // a ring of dust, flat on the bench, rolling out both ways
    const side = i % 2 ? 1 : -1;
    const far = (0.75 + (i >> 1) * 0.16 + easeOutCubic(k) * (0.55 + (i % 3) * 0.18)) * r;
    const size = r * (0.24 + 0.34 * k) * (0.8 + (i % 4) * 0.13);
    ctx.globalAlpha = 0.75 * (1 - k) ** 1.4;
    ctx.drawImage(puff, x + side * far - size, s.benchY - size * 0.85 - k * r * 0.12, size * 2, size * 1.6);
  }
  ctx.globalAlpha = 1;
}

function drawSpot(ctx: Ctx, s: Stage, u: number, v: number, left: number, clock: number, index: number): void {
  const { x, y, r } = s.geode;
  const age = MEGA_SPOT_TIME - left;
  const pop = calm() ? 1 : easeOutBack(clamp(age / 0.16, 0, 1));
  const px = x + u * r;
  const py = y + v * r;
  const R = Math.max(18, r * 0.24) * pop;
  const beat = calm() ? 1 : 1 + 0.16 * Math.sin(clock * 13);
  // the shell round it is in shade, so that the hole stands out on a pale rock as well
  ctx.fillStyle = 'rgba(30,10,4,0.2)';
  ctx.beginPath();
  ctx.arc(px, py, R * 1.2, 0, TAU);
  ctx.fill();
  const wound = wounds[index % wounds.length];
  if (wound) ctx.drawImage(wound, px - R * 1.3, py - R * 1.3, R * 2.6, R * 2.6);
  // the heat beats inside the hole and nowhere else
  const g = R * 0.8 * beat;
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.7;
  ctx.drawImage(glowSprite('#FF7A10'), px - g, py - g, g * 2, g * 2);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  // the brass ring is the clock: it runs out as the crack closes
  ctx.lineCap = 'round';
  ctx.strokeStyle = PIT;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(px, py, R * 1.2, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = left < 0.4 ? '#FF6A2A' : '#FFC53F';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(px, py, R * 1.2, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(left / MEGA_SPOT_TIME, 0, 1));
  ctx.stroke();
}

function drawPips(ctx: Ctx, s: Stage, g: ActiveGeode): void {
  if (!plate || !pipOff || !pipOn) return;
  const x = s.geode.x;
  const y = s.bar.y - PLATE_H / 2 - 13;
  ctx.drawImage(plate, x - PLATE_W / 2, y - PLATE_H / 2, PLATE_W, PLATE_H);
  const side = PIP * 2 + 4;
  for (let i = 0; i < g.hitsNeeded; i++) {
    const px = x + (i - (g.hitsNeeded - 1) / 2) * 29;
    const fresh = i === hits - 1 && !calm() ? 1 + 0.7 * Math.max(0, 1 - hitAge / 0.25) : 1;
    const w = side * fresh;
    ctx.drawImage(i < hits ? pipOn : pipOff, px - w / 2, y - w / 2, w, w);
  }
  if (bonus > 0) {
    const swell = calm() ? 1 : 1 + 0.45 * Math.max(0, 1 - bonusAge / 0.2);
    const w = bonuses[bonus - 1];
    // the last blow's own pay stands on the right: on a narrow stage there is no room for both there
    const edge = s.w < 360 ? -1 : 1;
    if (w) drawWords(ctx, w, x + edge * (PLATE_W / 2 + 6 + w.w / 2), y, swell);
  }
}

// ---------- the hill of coins ----------

const HILL = 44;
/** Seconds after the shell gives in which the coins pour out, and in which they slide off to the wallet. */
const POUR = 0.34;
const SLIDE = 0.5;
let hill = -1;
let opens = 0;
let leaves = 0;

/** A broad heap in front of the stand, low in the middle, so the crystal is never hidden. */
function drawHill(ctx: Ctx, s: Stage, layout: Layout): void {
  const u = hill - opens;
  const { x, y, r } = s.geode;
  const foot = Math.min(y + r * 0.88, s.bar.y - 24);
  const coin = coinSprite();
  const size = r * 0.28;
  const still = calm();
  for (let i = 0; i < HILL; i++) {
    // both flanks fill from the outside in, each new row resting on the last
    const side = i % 2 ? 1 : -1;
    const n = i >> 1;
    const row = n < 8 ? 0 : n < 14 ? 1 : n < 18 ? 2 : n < 21 ? 3 : 4;
    const inRow = n - [0, 8, 14, 18, 21][row]!;
    const hx = side * r * (0.16 + row * 0.2 + inRow * 0.185 + ((i * 7) % 5) * 0.012);
    const hy = -row * size * 0.46 - ((i * 3) % 4) * 0.012 * r;
    const come = still ? 1 : clamp((u - 0.04 - i * 0.011) / POUR, 0, 1);
    if (come <= 0) continue;
    const go = clamp((hill - leaves - (HILL - i) * 0.014) / SLIDE, 0, 1);
    if (go >= 1) continue;
    // out of the foot of each half, never across the crystal
    let px = x + (hx - side * r * 0.75) * easeOutCubic(come) + side * r * 0.75;
    let py = foot + hy - Math.sin(come * Math.PI) * r * (0.2 + ((i * 5) % 7) * 0.05) - (1 - come) * r * 0.45;
    let k = 1;
    ctx.globalAlpha = 1;
    if (go > 0) {
      const g = go * go;
      px += (layout.coinTarget.x - px) * g;
      py += (layout.coinTarget.y - py) * g - Math.sin(g * Math.PI) * r * 0.2;
      k = 1 - 0.35 * g;
      if (still) ctx.globalAlpha = 1 - go;
    }
    const lying = come >= 1 && go <= 0;
    const w = size * k * (lying ? 1 : 0.3 + 0.7 * Math.abs(Math.cos((u + i) * 13)));
    const h = size * k * (lying ? 0.62 : 1);
    ctx.drawImage(coin, px - w / 2, py - h / 2, w, h);
  }
  ctx.globalAlpha = 1;
}

/** The hill, if there is one now. No coin of it may pass before the find. */
export function drawMegaHill(ctx: Ctx, stage: Stage, layout: Layout): void {
  if (hill >= opens && hill >= 0) drawHill(ctx, stage, layout);
}

let clock = 0;
/** The engine drops its list with the last tap, and the burst still needs the place. */
const lastSpots: Array<{ u: number; v: number; index: number } | undefined> = [];

addLayer({
  handle(e, view, stage) {
    const { x, y, r } = stage.geode;
    if (e.type === 'spawn' && e.geode.isMega) {
      baker.finish();
      landed = -SPAWN_TIME * 0.55;
      hits = bonus = 0;
    } else if (e.type === 'impact' && e.isMega) {
      hits = e.hit;
      hitAge = 0;
      if (e.grade === 'MISS') return;
      // a real slab comes off each time, and a heavier one with each hit; at the last one everything stands still
      if (e.hit < e.hitsNeeded) throwSlabs(stage, 2 + e.hit, 0.35, -0.45, 0.2 + e.hit * 0.05);
    } else if (e.type === 'split' && e.result.isMega && e.result.grade !== 'MISS' && !e.result.fever && !e.result.isAuto) {
      hill = 0;
      opens = splitHold(e.result.rarity, view.geode.isGolden, false, false, !!e.result.jumpedFrom, e.result.radiant, true);
      leaves = Math.min(e.result.showTime - SLIDE - 0.5, opens + 0.72);
    } else if (e.type === 'mega-spot') {
      bonus = clamp(Math.round(e.bonus / 0.15), 1, BONUS.length);
      bonusAge = 0;
      const s = view.megaSpots?.find((q) => q.index === e.index) ?? lastSpots[e.index];
      if (!s) return;
      const b = burst[e.index % burst.length]!;
      b.u = s.u;
      b.v = s.v;
      b.age = 0;
      throwSlabs(stage, 3, s.u, s.v, 0.17);
      gold.coins(calm() ? 2 : 6, x + s.u * r, y + s.v * r, 20, 520, 1);
    } else if (e.type === 'reset') {
      hits = bonus = 0;
      hill = -1;
      gold.clear();
    }
  },

  update(dt, view) {
    clock += dt;
    landed += dt;
    hitAge += dt;
    bonusAge += dt;
    for (const b of burst) b.age += dt;
    gold.update(dt);
    // (a tap that brings the next rock sends what is left of it on its way)
    if (hill >= 0) hill = view.split ? view.split.t : Math.max(hill + dt, leaves);
    if (hill > leaves + SLIDE + HILL * 0.014) hill = -1;
    const g = view.geode;
    const here = g.isMega && !view.frenzy;
    if (here !== up) {
      up = here;
      claimStage('mega', up);
      if (up) hits = g.hitsDone;
      else bonus = 0;
    }
    if (here && !view.split) {
      bakeSlabs(g);
      // both start over with the next Mega, whatever the last one left behind
      if (g.hitsDone === 0) hits = bonus = 0;
    }
    if (view.megaSpots) for (const s of view.megaSpots) lastSpots[s.index] = s;
    baker.tick(view.phase === 'IDLE' && !view.split && view.time - g.spawnedAt > 0.9);
  },

  drawBack(ctx, view, stage) {
    if (up && !view.split) drawLanding(ctx, stage);
  },

  drawFront(ctx, view, stage, layout) {
    if (up) {
      const g = view.geode;
      const { x, y, r } = stage.geode;
      if (!view.split && hits > 0) {
        // the light inside gets out as the shell gives way
        const beat = calm() ? 1 : 0.9 + 0.1 * Math.sin(clock * 7);
        const R = r * (0.7 + 0.35 * hits);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = (0.1 + 0.09 * hits) * beat;
        ctx.drawImage(glowSprite('#FFB63A'), x - R, y - R, R * 2, R * 2);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
      }
      // (on a low stage a spot reaches down to the pips: it is the one to be seen)
      if (!view.split) drawPips(ctx, stage, g);
      if (view.megaSpots) for (const s of view.megaSpots) if (!s.hit && s.timeLeft > 0) drawSpot(ctx, stage, s.u, s.v, s.timeLeft, clock, s.index);
      for (const b of burst) {
        if (b.age >= 0.22) continue;
        const k = b.age / 0.22;
        const R = r * (0.3 + 0.3 * k);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 1 - k;
        ctx.drawImage(glowSprite('#FFE58A'), x + b.u * r - R, y + b.v * r - R, R * 2, R * 2);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
      }
    }
    gold.draw(ctx);
    // (while the find stands there the renderer draws it, behind the crystal)
    if (!view.split) drawMegaHill(ctx, stage, layout);
  },
});

