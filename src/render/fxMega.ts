/**
 * The Mega-Geode: every tenth rock is bigger, lands like it means it, and opens glowing weak spots
 * between its hits (src/game/megaSpots.ts). The rock itself is drawn by geodeRenderer.
 */
import { MEGA_SPOT_TIME } from '../game/megaSpots';
import { SPAWN_TIME } from '../game/balance';
import type { Stage } from '../shared/layout';
import type { ActiveGeode, Rarity } from '../shared/types';
import { bakeWords, calm, claimStage, drawWords, GoldSpray, IdleBaker, type Words } from './fxGold';
import { clamp, easeOutBack, easeOutCubic, TAU, type Ctx } from './fxMath';
import { glowSprite, puffSprite } from './fxSprites';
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
let wound: HTMLCanvasElement | null = null;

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

/** A hole broken in the shell with the heat of the heart in it. */
function bakeWound(): HTMLCanvasElement {
  const px = 200;
  const c = makeCanvas(px, px);
  const g = c.getContext('2d')!;
  g.translate(px / 2, px / 2);
  g.lineJoin = 'miter';
  const star = (k: number, fill: string): void => {
    g.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU + ((i * 7) % 5) * 0.035;
      // long thin splits between short bites
      const d = (i % 2 ? 33 + ((i * 3) % 4) * 4 : 62 + ((i * 5) % 7) * 5) * (i % 2 ? k : 0.35 + 0.65 * k);
      g.lineTo(Math.cos(a) * d, Math.sin(a) * d);
    }
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  };
  star(1.12, '#2A0E04');
  star(0.95, '#8E2400');
  star(0.8, '#F25A00');
  star(0.62, '#FFA51E');
  star(0.42, '#FFE36A');
  star(0.22, '#FFFFFF');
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
  () => ((wound ??= bakeWound()), gold.bake(), glowSprite('#FFE58A'), puffSprite(DUST), true),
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

function drawSpot(ctx: Ctx, s: Stage, u: number, v: number, left: number, clock: number): void {
  const { x, y, r } = s.geode;
  const age = MEGA_SPOT_TIME - left;
  const pop = calm() ? 1 : easeOutBack(clamp(age / 0.16, 0, 1));
  const px = x + u * r;
  const py = y + v * r;
  const R = Math.max(18, r * 0.24) * pop;
  const beat = calm() ? 1 : 1 + 0.1 * Math.sin(clock * 13);
  const g = R * 1.9 * beat;
  ctx.globalAlpha = 0.8;
  ctx.drawImage(glowSprite('#FF7A10'), px - g, py - g, g * 2, g * 2);
  ctx.globalAlpha = 1;
  if (wound) ctx.drawImage(wound, px - R * 1.25 * beat, py - R * 1.25 * beat, R * 2.5 * beat, R * 2.5 * beat);
  // the ring is the clock: it runs out as the crack closes
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#2B1A14';
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.arc(px, py, R * 1.2, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = left < 0.4 ? '#FF6A2A' : '#FFE27A';
  ctx.lineWidth = 3;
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
      // a real slab comes off each time, and a heavier one with each hit
      throwSlabs(stage, 2 + e.hit, 0.35, -0.45, 0.2 + e.hit * 0.05);
      if (e.hit >= e.hitsNeeded) {
        gold.coins(calm() ? 10 : 30, x, y - r * 0.3, 25, 900, 0.65);
        throwSlabs(stage, 6, -0.2, -0.2, 0.3);
      }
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

  drawFront(ctx, view, stage) {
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
      if (view.megaSpots) for (const s of view.megaSpots) if (!s.hit && s.timeLeft > 0) drawSpot(ctx, stage, s.u, s.v, s.timeLeft, clock);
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
      if (!view.split) drawPips(ctx, stage, g);
    }
    gold.draw(ctx);
  },
});

