/**
 * The perk of the special hammer in hand, on the stage. Eight cut gems stand in an arc over its head
 * and light up with every Perfect; once all of them burn, the next Perfect that opens a rock sends them into
 * the blow and the hammer's own show runs over the break. Everything is painted while the bench
 * is idle, and a show moves at most thirty small copies.
 */
import { PERK_PIPS, PERKS } from '../game/hammerPerks';
import type { Stage } from '../shared/layout';
import { formatNum } from '../shared/theme';
import type { GameEvent, HammerId, Layout, RenderView } from '../shared/types';
import { wornSkin } from '../vault/skinArt';
import { bakeGlyphs, bakeWords, calm, drawFigures, drawWords, figuresWidth, IdleBaker, type Words } from './fxGold';
import { clamp, easeInCubic, easeOutBack, easeOutCubic, hash, lerp, sparkle, TAU, withAlpha, type Ctx } from './fxMath';
import { drawBurstRays, glowSprite } from './fxSprites';
import { makeCanvas } from './geodeUtil';
import { headPoint, STREAK_FOOT, swingKeys } from './hammerSwing';
import { CAP_PIPS, capLit, capPip } from './meterArt';
import { drawTiles, filledTiles } from './lightSheet';
import { addLayer } from './layers';
import { sprite } from './sprites';

type Picture = HTMLCanvasElement | HTMLImageElement;
type Tint = readonly [main: string, second: string, light: string];

const TINTS: Record<HammerId, Tint> = {
  magnet: ['#3FA9FF', '#FF5468', '#CFEBFF'],
  guard: ['#2BE08C', '#FFE680', '#D6FFE9'],
  fever: ['#FF8A1E', '#FF3A10', '#FFE9A0'],
  prism: ['#FF6FC0', '#6FD3FF', '#FFE8F6'],
  lucky: ['#4BE38A', '#A878FF', '#E4FFD2'],
  cosmic: ['#22DCFF', '#9D6BFF', '#D9FBFF'],
  drill: ['#FFA62E', '#C4CEE0', '#FFF0C4'],
  ember: ['#FF5A1E', '#FFB02E', '#FFE2A8'],
  starfall: ['#9CB8FF', '#FFE58A', '#EEF3FF'],
};
/** The picture that stands for what the perk brings. */
const HERO: Record<HammerId, string> = {
  magnet: 'icon/coin', guard: 'icon/shield', fever: 'icon/fever', prism: 'icon/gem', lucky: 'icon/gem',
  cosmic: 'icon/coin', drill: 'icon/chest', ember: 'icon/coin', starfall: 'icon/gem',
};
const FLAMES = 'icon/fever';
const CLOVER = 'icon/fortune';
const STAR = 'icon/star';

// ---------------------------------------------------------------- pictures

const PIP = 60; // pixels of a baked pip, glow and all
interface Kit {
  id: HammerId;
  glow: HTMLCanvasElement;
  on: HTMLCanvasElement;
  off: HTMLCanvasElement;
  ring: HTMLCanvasElement;
  /** Where the ring is: its middle is empty. */
  ringAt: number[];
  rays: HTMLCanvasElement;
  mote: HTMLCanvasElement;
  mote2: HTMLCanvasElement;
  comet: HTMLCanvasElement;
  name: Words | null;
  gives: Words | null;
  ready: Words | null;
}
let kit: Kit | null = null;
let making: Partial<Kit> = {};
let wanted: HammerId | null = null;

function gemPath(c: Ctx, k: number): void {
  c.beginPath();
  c.moveTo(0, -k);
  c.lineTo(k * 0.8, 0);
  c.lineTo(0, k);
  c.lineTo(-k * 0.8, 0);
  c.closePath();
}

/** A cut gem in a brass claw: dark glass while empty, burning once lit. */
function paintPip(tint: Tint, lit: boolean): HTMLCanvasElement {
  const img = makeCanvas(PIP, PIP);
  const c = img.getContext('2d')!;
  if (lit) c.drawImage(glowSprite(tint[0]), 0, 0, PIP, PIP);
  c.translate(PIP / 2, PIP / 2);
  c.lineJoin = 'round';
  gemPath(c, 17);
  c.strokeStyle = '#1B0C04';
  c.lineWidth = 9;
  c.stroke();
  c.strokeStyle = lit ? '#FFF0B8' : '#C08A3A';
  c.lineWidth = 4.5;
  c.stroke();
  const g = c.createLinearGradient(-8, -16, 8, 16);
  if (lit) {
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.35, tint[2]);
    g.addColorStop(0.62, tint[0]);
    g.addColorStop(1, tint[0]);
  } else {
    g.addColorStop(0, '#2C4A52');
    g.addColorStop(1, '#0A1A20');
  }
  c.fillStyle = g;
  c.fill();
  c.fillStyle = lit ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.2)';
  c.beginPath();
  c.moveTo(0, -14);
  c.lineTo(-10.5, 0);
  c.lineTo(0, -2);
  c.closePath();
  c.fill();
  return img;
}

function paintRing(tint: Tint): HTMLCanvasElement {
  const img = makeCanvas(192, 192);
  const c = img.getContext('2d')!;
  const g = c.createRadialGradient(96, 96, 52, 96, 96, 94);
  g.addColorStop(0, withAlpha(tint[0], 0));
  g.addColorStop(0.5, withAlpha(tint[0], 0.12));
  g.addColorStop(0.78, withAlpha(tint[0], 0.75));
  g.addColorStop(0.86, withAlpha(tint[2], 1));
  g.addColorStop(1, withAlpha(tint[0], 0));
  c.fillStyle = g;
  c.fillRect(0, 0, 192, 192);
  return img;
}

function paintRays(id: HammerId, tint: Tint): HTMLCanvasElement {
  const img = makeCanvas(288, 288);
  const c = img.getContext('2d')!;
  c.translate(144, 144);
  c.scale(142, 142);
  drawBurstRays(c, id === 'prism' ? null : tint[0]);
  return img;
}

function paintMote(id: HammerId, color: string, light: string): HTMLCanvasElement {
  const img = makeCanvas(56, 56);
  const c = img.getContext('2d')!;
  c.drawImage(glowSprite(color), 0, 0, 56, 56);
  c.translate(28, 28);
  if (id === 'drill') {
    // a chip of rock
    c.beginPath();
    for (const [x, y] of [[-13, -6], [1, -14], [14, -3], [7, 12], [-9, 10]] as const) c.lineTo(x, y);
    c.closePath();
    c.fillStyle = color;
    c.strokeStyle = '#2A1408';
    c.lineWidth = 3.5;
    c.lineJoin = 'round';
    c.stroke();
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.6)';
    c.beginPath();
    c.moveTo(-13, -6);
    c.lineTo(1, -14);
    c.lineTo(1, 0);
    c.closePath();
    c.fill();
  } else if (id === 'magnet') {
    // a spark of its field
    c.beginPath();
    for (const [x, y] of [[4, -20], [-10, 3], [-1, 3], [-5, 20], [11, -5], [2, -5]] as const) c.lineTo(x, y);
    c.closePath();
    c.fillStyle = light;
    c.strokeStyle = color;
    c.lineWidth = 3;
    c.stroke();
    c.fill();
  } else if (id === 'prism') {
    gemPath(c, 18);
    c.fillStyle = color;
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.8)';
    c.beginPath();
    c.moveTo(0, -18);
    c.lineTo(-14, 0);
    c.lineTo(0, -2);
    c.closePath();
    c.fill();
  } else sparkle(c, 0, 0, 21, light);
  return img;
}

/** The comet flies to the right: its head is at (214, 40). */
function paintComet(tint: Tint): HTMLCanvasElement {
  const img = makeCanvas(256, 80);
  const c = img.getContext('2d')!;
  for (const [half, color, a] of [[30, tint[1], 0.55], [20, tint[0], 0.85], [9, '#FFFFFF', 0.95]] as const) {
    const g = c.createLinearGradient(0, 0, 214, 0);
    g.addColorStop(0, withAlpha(color, 0));
    g.addColorStop(1, withAlpha(color, a));
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(6, 40);
    c.quadraticCurveTo(150, 40 - half * 0.5, 214, 40 - half);
    c.arc(214, 40, half, -Math.PI / 2, Math.PI / 2);
    c.quadraticCurveTo(150, 40 + half * 0.5, 6, 40);
    c.fill();
  }
  c.drawImage(glowSprite('#FFFFFF'), 214 - 34, 6, 68, 68);
  return img;
}

const baker = new IdleBaker([
  () => (bakeGlyphs(), sprite(FLAMES), sprite(CLOVER), sprite(STAR), sprite(HERO[wanted!]), (making.glow = glowSprite(TINTS[wanted!][0])), true),
  () => ((making.on = paintPip(TINTS[wanted!], true)), (making.off = paintPip(TINTS[wanted!], false)), true),
  () => ((making.ring = paintRing(TINTS[wanted!])), (making.ringAt = filledTiles(making.ring)), true),
  () => ((making.rays = paintRays(wanted!, TINTS[wanted!])), true),
  () => ((making.mote = paintMote(wanted!, TINTS[wanted!][0], TINTS[wanted!][2])), (making.mote2 = paintMote(wanted!, TINTS[wanted!][1], '#FFFFFF')), true),
  () => ((making.comet = paintComet(TINTS[wanted!])), true),
  () => ((making.name = bakeWords(PERKS[wanted!].name, 15, true)), true),
  () => ((making.gives = bakeWords(PERKS[wanted!].gives, 18)), (making.ready = bakeWords('Ready!', 12, true)), true),
  () => {
    making.id = wanted!;
    kit = making as Kit;
    return true;
  },
]);

// ---------------------------------------------------------------- places

/** Centre and radii of the arc over the resting head. */
const arc = { x: 0, y: 0, rx: 0, ry: 0, size: 12, limit: 0 };
let measured: Stage | null = null;
let skin: string | null | undefined;

function measure(stage: Stage, layout: Layout): void {
  if (measured === stage && skin === wornSkin()) return;
  measured = stage;
  skin = wornSkin();
  const keys = swingKeys(stage, 0.48, layout.width);
  const R = keys.restLength;
  const head = headPoint(keys.rest, R);
  arc.size = clamp(R * 0.3, 17, 26);
  arc.x = head.x;
  arc.y = head.y;
  arc.rx = Math.max(20, Math.min(R * 0.6, layout.width - 8 - head.x));
  // the streak badge hangs over the hammer: the arc bows under it
  arc.limit = stage.y + STREAK_FOOT + 6;
  arc.ry = clamp(head.y - arc.limit, R * 0.3, R * 0.62);
}


// ---------------------------------------------------------------- the show

const FULL = 30;
const enum Path { Toss, Ring, Fall }
const bit = {
  n: 0,
  pic: new Uint8Array(FULL), path: new Uint8Array(FULL),
  x: new Float32Array(FULL), y: new Float32Array(FULL), vx: new Float32Array(FULL), vy: new Float32Array(FULL),
  g: new Float32Array(FULL), size: new Float32Array(FULL), born: new Float32Array(FULL), life: new Float32Array(FULL),
  spin: new Float32Array(FULL), turn: new Float32Array(FULL),
};
/** What a bit may show: the two motes, then pictures of the game. */
const PICS = 5;
const pics: Array<Picture | null> = Array<Picture | null>(PICS).fill(null);

const GATHER = 0.2; // the pips dive into the blow
const LIFE = 1.55;
let id: HammerId = 'magnet';
let age = 9;
let coins = 0;
let gain = '';
let gainW = 0;
let stepAge = 9; // the prize of the streak ladder uses the same corner
let shown = 0; // the arc fades in and out
let sparkAge = 9;
let sparkTo = 0;
let fullAge = 9;
let time = 0;

function add(pic: number, path: Path, x: number, y: number, vx: number, vy: number, g: number, size: number, born: number, life: number, spin = 0): void {
  if (bit.n >= FULL) return;
  const i = bit.n++;
  bit.pic[i] = pic;
  bit.path[i] = path;
  bit.x[i] = x;
  bit.y[i] = y;
  bit.vx[i] = vx;
  bit.vy[i] = vy;
  bit.g[i] = g;
  bit.size[i] = size;
  bit.born[i] = born;
  bit.life[i] = life;
  bit.spin[i] = spin;
  bit.turn[i] = hash(i * 7.3) * TAU;
}

/** Bits thrown out of a point all round. */
function spray(n: number, x: number, y: number, r: number, born: number, size: number, from = 0): void {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + hash(i + from) * 0.5;
    const v = r * (1.7 + hash(i * 3 + from) * 1.6);
    add(i % 2, Path.Toss, x, y, Math.cos(a) * v, Math.sin(a) * v - r * 0.5, r * 2.2, size * (0.7 + hash(i * 5 + from) * 0.6), born, 0.55 + hash(i * 11) * 0.3, 4);
  }
}

function launch(stage: Stage): void {
  const { x, y, r } = stage.geode;
  const hit = stage.hammer.impact;
  bit.n = 0;
  if (calm()) return;
  switch (id) {
    case 'fever':
      for (let i = 0; i < 20; i++) {
        const u = hash(i * 2.7) * 2 - 1;
        add(2, Path.Toss, x + u * r * 1.15, y + r * 0.75, u * r * 0.5, -r * (1.7 + hash(i * 5) * 1.6), -r * 0.4, r * (0.28 + hash(i * 9) * 0.34), GATHER * 0.6 + hash(i) * 0.3, 0.62, 0.9 * u);
      }
      spray(8, hit.x, hit.y, r, GATHER, r * 0.22);
      break;
    case 'ember':
      for (let i = 0; i < 18; i++) add(2, Path.Ring, x, y, (i / 18) * TAU, r * 1.28, 0, r * (0.36 + (i % 3) * 0.06), GATHER * 0.7, 0.95, 0);
      spray(10, x, y, r, GATHER, r * 0.2);
      break;
    case 'lucky':
      for (let i = 0; i < 22; i++) {
        add(2, Path.Fall, x + (hash(i * 3.1) * 2 - 1) * Math.max(r * 1.5, stage.w * 0.46), stage.y - 10 - hash(i) * r * 0.5, 0, stage.h * (0.75 + hash(i * 7) * 0.5), 0, r * (0.2 + hash(i * 13) * 0.17), hash(i * 5) * 0.42, 0.95, hash(i * 17) * 5 - 2.5);
      }
      break;
    case 'drill':
      for (let i = 0; i < 18; i++) add(i % 2, Path.Ring, x, y, (i / 18) * TAU * 2, r * (0.5 + (i / 18) * 1.2), 1, r * (0.2 + hash(i) * 0.12), GATHER * 0.5 + i * 0.012, 0.75, 6);
      break;
    case 'starfall':
      for (let i = 0; i < 12; i++) add(i % 2, Path.Toss, lerp(x + r * 1.2, x, i / 12), lerp(stage.y, y - r * 0.8, i / 12), 0, r * 0.4, 0, r * 0.24, 0.02 + (i / 12) * 0.26, 0.5, 3);
      spray(14, x, y - r * 0.7, r, 0.3, r * 0.24, 40);
      break;
    case 'magnet':
      for (let i = 0; i < 14; i++) add(i % 2, Path.Ring, x, y, (i / 14) * TAU, r * 1.5, -1, r * 0.3, GATHER * 0.5 + (i % 4) * 0.05, 0.6, 2);
      break;
    default:
      spray(id === 'prism' ? 22 : 18, hit.x, hit.y, r * 1.15, id === 'cosmic' ? 0.26 : GATHER, r * 0.26);
  }
}

function picture(i: number): Picture | null {
  return pics[i] ?? null;
}

function gather(): void {
  pics[0] = kit!.mote;
  pics[1] = kit!.mote2;
  pics[2] = sprite(id === 'lucky' ? CLOVER : FLAMES);
  pics[3] = sprite(HERO[id]);
  pics[4] = sprite(STAR);
}

function stamp(ctx: Ctx, img: Picture | null, x: number, y: number, size: number, turn = 0): void {
  if (!img || size < 0.5) return;
  const iw = img instanceof HTMLImageElement ? img.naturalWidth : img.width;
  const ih = img instanceof HTMLImageElement ? img.naturalHeight : img.height;
  const k = size / Math.max(iw, ih, 1);
  if (!turn) {
    ctx.drawImage(img, x - (iw * k) / 2, y - (ih * k) / 2, iw * k, ih * k);
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.drawImage(img, (-iw * k) / 2, (-ih * k) / 2, iw * k, ih * k);
  ctx.restore();
}

function drawBits(ctx: Ctx, r: number): void {
  for (let i = 0; i < bit.n; i++) {
    const s = age - bit.born[i]!;
    const t = s / bit.life[i]!;
    if (t <= 0 || t >= 1) continue;
    const img = picture(bit.pic[i]!);
    let x = bit.x[i]!;
    let y = bit.y[i]!;
    let size = bit.size[i]!;
    ctx.globalAlpha = clamp(t * 8, 0, 1) * clamp((1 - t) * 2.6, 0, 1);
    if (bit.path[i] === Path.Ring) {
      // round the rock: outward, or drawn in when the pull is negative
      const pull = bit.g[i]!;
      const reach = bit.vy[i]! * (pull < 0 ? 1.15 - t * 0.85 : 0.55 + 0.45 * easeOutCubic(t));
      const a = bit.vx[i]! + t * (pull > 0 ? 5 : 1.6);
      x += Math.cos(a) * reach;
      y += Math.sin(a) * reach * 0.88;
      size *= 0.7 + 0.5 * Math.sin(t * Math.PI);
    } else if (bit.path[i] === Path.Fall) {
      x += Math.sin(s * 4 + bit.turn[i]!) * r * 0.16;
      y += bit.vy[i]! * s;
    } else {
      x += bit.vx[i]! * s;
      y += bit.vy[i]! * s + bit.g[i]! * s * s * 0.5;
      size *= 1.1 - t * 0.5;
    }
    stamp(ctx, img, x, y, size, bit.spin[i] ? bit.spin[i]! * s + (bit.path[i] === Path.Fall ? bit.turn[i]! : 0) : 0);
  }
  ctx.globalAlpha = 1;
}

/** The three coins of the magnet, or the one picture of what was won: out of the rock, up, and home. */
function drawHero(ctx: Ctx, stage: Stage, layout: Layout): void {
  const { x, y, r } = stage.geode;
  const img = picture(3);
  const n = id === 'magnet' ? 3 : 1;
  const start = id === 'cosmic' || id === 'starfall' ? 0.3 : 0.16;
  const hero = HERO[id];
  const tx = id === 'guard' ? arc.x - arc.rx : id === 'fever' ? x + stage.w * 0.3 : id === 'drill' ? 36 : hero === 'icon/gem' ? layout.gemTarget.x : layout.coinTarget.x;
  const ty = id === 'guard' ? arc.y + 4 : id === 'fever' ? stage.y + stage.h + 40 : id === 'drill' ? stage.y + 34 : hero === 'icon/gem' ? layout.gemTarget.y : layout.coinTarget.y;
  for (let i = 0; i < n; i++) {
    const at = age - start - i * 0.06;
    if (at <= 0) continue;
    const out = calm() ? 1 : easeOutBack(clamp(at / 0.3, 0, 1));
    const home = easeInCubic(clamp((at - 0.62) / 0.42, 0, 1));
    if (home >= 1) continue;
    const u = n === 1 ? 0 : i - 1;
    const hx = x + u * r * 0.62;
    const hy = y - r * (u === 0 ? 1.02 : 0.84);
    const px = lerp(lerp(x + u * r * 0.2, hx, out), tx, home);
    const py = lerp(lerp(y - r * 0.1, hy, out), ty, home) - Math.sin(home * Math.PI) * r * 0.3;
    const size = r * (n === 3 ? 0.46 : 0.58) * (0.3 + 0.7 * out) * (1 - 0.55 * home);
    ctx.globalAlpha = 0.9 * (1 - home);
    ctx.drawImage(kit!.glow, px - size, py - size, size * 2, size * 2);
    ctx.globalAlpha = 1;
    stamp(ctx, img, px, py, size, calm() ? 0 : Math.sin(at * 9 + i) * 0.16 * (1 - home));
  }
}

function drawShow(ctx: Ctx, stage: Stage, layout: Layout): void {
  const k = kit!;
  const { x, y, r } = stage.geode;
  const hit = stage.hammer.impact;
  const strike = id === 'cosmic' ? 0.24 : GATHER;
  if (!calm() && id === 'cosmic' && age < strike) {
    // the comet comes down from the far corner
    const t = easeInCubic(age / strike);
    const sx = hit.x - r * 2.6;
    const sy = stage.y - r * 0.5;
    const a = Math.atan2(hit.y - sy, hit.x - sx);
    const long = r * 1.9;
    ctx.save();
    ctx.translate(lerp(sx, hit.x, t), lerp(sy, hit.y, t));
    ctx.rotate(a);
    ctx.drawImage(k.comet, (-214 / 256) * long, -long * 0.156, long, long * 0.3125);
    ctx.restore();
  }
  if (!calm() && id === 'starfall' && age < 0.75) {
    const t = clamp(age / 0.3, 0, 1);
    const bounce = age > 0.3 ? Math.sin(clamp((age - 0.3) / 0.32, 0, 1) * Math.PI) * r * 0.28 : 0;
    ctx.globalAlpha = clamp((0.75 - age) * 6, 0, 1);
    stamp(ctx, picture(4), lerp(x + r * 1.3, x, t), lerp(stage.y - 20, y - r * 0.84, t * t) - bounce, r * 0.62, age * 5);
    ctx.globalAlpha = 1;
  }
  const since = age - strike;
  if (since >= 0) {
    // the flash of the second blow (its ring runs behind the rock: over it, it would hide the find)
    const f = clamp(since / 0.34, 0, 1);
    if (f < 1) {
      const g = r * (0.7 + f * 0.5);
      ctx.globalAlpha = (1 - f) * (calm() ? 0.4 : 0.8);
      ctx.drawImage(k.glow, hit.x - g, hit.y - g, g * 2, g * 2);
    }
    ctx.globalAlpha = 1;
  }
  drawBits(ctx, r);
  drawHero(ctx, stage, layout);
  drawCallout(ctx, stage, layout);
}

/** What went off and what it brought, said where the hammer rests. */
function drawCallout(ctx: Ctx, stage: Stage, layout: Layout): void {
  const k = kit!;
  const t = age - 0.24;
  if (t <= 0 || !k.name) return;
  const pop = calm() ? 1 : easeOutBack(clamp(t / 0.22, 0, 1));
  ctx.globalAlpha = clamp((LIFE - age) * 5, 0, 1) * clamp(t * 10, 0, 1);
  const half = Math.max(k.name.w, k.gives?.w ?? 0, gainW + 24) / 2;
  const x = Math.min(layout.width - half - 14, arc.x + arc.rx + half + 8);
  const { x: gx, y: gy, r } = stage.geode;
  if (gy + r * 0.62 - arc.limit < 62 && x - half < gx + 112) {
    // a small phone: the pay of the crack needs the room, so only the gain is said, under the streak badge
    const px = 14;
    const w = gain ? (gainW * px) / 21 + 19 : (k.gives?.w ?? 0) * 0.8;
    const cx = layout.width - w / 2 - 7;
    const cy = arc.limit + 5 + (stepAge < 1.2 ? 20 : 0);
    if (gain) {
      stamp(ctx, picture(3), cx - w / 2 + 7, cy, 16);
      drawFigures(ctx, gain, cx + 9, cy, px);
    } else drawWords(ctx, k.gives, cx, cy, 0.8 * pop);
    ctx.globalAlpha = 1;
    return;
  }
  const low = stepAge < 1.2 ? 36 : 0;
  const y = clamp(arc.y - 14 + low, arc.limit + 14, stage.bar.y - 52);
  drawWords(ctx, k.name, x, y, pop);
  if (gain) {
    const px = 21;
    const left = x - (gainW + 25) / 2;
    stamp(ctx, picture(3), left + 11, y + 28, 24);
    drawFigures(ctx, gain, left + 25 + gainW / 2, y + 28, px);
  } else drawWords(ctx, k.gives, x, y + 27, pop);
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- the pips

/** The eight charges of the perk are told by five steps round the meter's right cap. */
const capOf = (pip: number): number => Math.min(CAP_PIPS - 1, capLit(pip + 1, PERK_PIPS) - 1);

function drawPips(ctx: Ctx, view: RenderView, stage: Stage): void {
  const k = kit!;
  const perk = view.perk!;
  const still = calm();
  const firing = age < GATHER && !still;
  if (perk.ready && shown > 0.5 && k.ready && fullAge > 0.25) {
    const top = arc.limit + 6;
    if (arc.y - top > arc.size) {
      ctx.globalAlpha = shown;
      drawWords(ctx, k.ready, Math.min(arc.x, measured!.w - k.ready.w / 2 - 3), top, still ? 1 : 1 + Math.sin(time * 6) * 0.04);
    }
  }
  const lights = capLit(perk.pips, PERK_PIPS);
  for (let i = 0; i < CAP_PIPS; i++) {
    let { x, y, size } = capPip(stage.bar, CAP_PIPS - 1 - i);
    // the one in flight is still dark
    const lit = firing || (i < lights && !(sparkAge < 0.3 && i === capOf(sparkTo) && !still));
    if (firing) {
      const t = easeInCubic(clamp(age / GATHER - i * 0.02, 0, 1));
      x = lerp(x, stage.hammer.impact.x, t);
      y = lerp(y, stage.hammer.impact.y, t);
      size *= 1 + t * 0.4;
    } else if (!still) {
      if (perk.ready) size *= 1 + Math.max(0, Math.sin(time * 7 - i * 0.8)) * 0.24;
      if (i === capOf(sparkTo) && sparkAge > 0.3 && sparkAge < 0.62) size *= 1 + Math.sin(((sparkAge - 0.3) / 0.32) * Math.PI) * 0.8;
      if (fullAge < 0.6) size *= 1 + Math.sin(clamp((fullAge - i * 0.03) / 0.36, 0, 1) * Math.PI) * 0.5;
    }
    ctx.globalAlpha = firing ? 1 : shown;
    ctx.drawImage(lit ? k.on : k.off, x - size / 2, y - size / 2, size, size);
  }
  if (perk.shield) {
    ctx.globalAlpha = shown;
    stamp(ctx, sprite('icon/shield'), stage.bar.x + stage.bar.w - 6, stage.bar.y - 13, 20);
  }
  if (sparkAge < 0.32 && !still) {
    // the light of a Perfect goes from the blow to its pip
    const { x: tx, y: ty } = capPip(stage.bar, CAP_PIPS - 1 - capOf(sparkTo));
    const from = stage.hammer.impact;
    for (let g = 0; g < 4; g++) {
      const t = clamp((sparkAge - g * 0.025) / 0.3, 0, 1);
      if (t <= 0) continue;
      const e = t * t * (3 - 2 * t);
      const s = arc.size * (1.5 - g * 0.28);
      ctx.globalAlpha = 1 - g * 0.24;
      ctx.drawImage(k.mote, lerp(from.x, tx, e) - s / 2, lerp(from.y, ty, e) - Math.sin(e * Math.PI) * 34 - s / 2, s, s);
    }
  }
  ctx.globalAlpha = 1;
}

const quiet = (view: RenderView): boolean => !!view.frenzy || !!view.recut || !!view.recutOffer;

function onEvent(e: GameEvent, view: RenderView, stage: Stage): void {
  if (e.type === 'reset') age = sparkAge = 9;
  else if (e.type === 'streak-step') stepAge = 0;
  else if (e.type === 'perk-charge') {
    sparkTo = e.pips - 1;
    sparkAge = 0;
    if (e.full) fullAge = -0.3; // once the last light has landed
  } else if (e.type === 'perk-fire' && kit?.id === e.id && view.perk) {
    id = e.id;
    age = 0;
    coins = e.coins;
    gain = coins > 0 ? `+${formatNum(coins)}` : e.gems > 0 ? `+${e.gems}` : '';
    gainW = gain ? figuresWidth(gain, 21) : 0;
    gather();
    launch(stage);
  }
}

addLayer({
  handle: onEvent,

  update(dt, view) {
    time += dt;
    age += dt;
    stepAge += dt;
    sparkAge += dt;
    fullAge += dt;
    const perk = view.perk;
    if (perk && perk.id !== wanted) {
      wanted = perk.id;
      making = {};
      baker.reset();
    }
    // its pictures are made while a rock waits, never in the middle of a blow
    if (wanted) baker.tick(view.phase === 'IDLE' && !view.split && view.time - view.geode.spawnedAt > 0.5);
    const late = view.split !== null && view.split.t > 1.3;
    const talking = age > GATHER && age < LIFE; // its words stand where the arc does
    const want = perk && kit?.id === perk.id && !quiet(view) && !late && !talking ? 1 : 0;
    shown = clamp(shown + (want ? dt : -dt) * 5, 0, 1);
  },

  drawBack(ctx, view, stage, layout) {
    if (!kit || !view.perk || kit.id !== view.perk.id || quiet(view)) return;
    measure(stage, layout);
    if (view.perk.ready && shown > 0.05) {
      // a full hammer stands in its own light
      const beat = calm() ? 0.8 : 0.72 + Math.sin(time * 5) * 0.2;
      const q = arc.size * 3.6;
      ctx.globalAlpha = shown * beat;
      ctx.drawImage(kit.glow, arc.x - q, arc.y - q, q * 2, q * 2);
      ctx.save();
      ctx.translate(arc.x, arc.y);
      if (!calm()) ctx.rotate(time * 0.7);
      ctx.drawImage(kit.rays, -q * 0.95, -q * 0.95, q * 1.9, q * 1.9);
      ctx.restore();
      ctx.globalAlpha = 1;
    }
    if (age > 0.1 && age < LIFE && kit.id === id) {
      const { x, y, r } = stage.geode;
      const t = clamp((age - 0.1) / 0.3, 0, 1);
      const q = r * (1.2 + 0.55 * easeOutCubic(t));
      const w = (age - (id === 'cosmic' ? 0.24 : GATHER)) / 0.45;
      if (w > 0 && w < 1) {
        // the magnet pulls its ring in, the others throw theirs out
        const s = r * (0.9 + 0.85 * (id === 'magnet' ? 1 - easeInCubic(w) : easeOutCubic(w)));
        ctx.globalAlpha = id === 'magnet' ? Math.sin(w * Math.PI) : 1 - w * w;
        drawTiles(ctx, kit.ring, kit.ringAt, x - s, y - s, (s * 2) / kit.ring.width);
      }
      ctx.save();
      ctx.globalAlpha = 0.7 * clamp((LIFE - age) * 2, 0, 1);
      ctx.translate(x, y);
      if (!calm()) ctx.rotate(age * 0.9);
      ctx.drawImage(kit.rays, -q, -q, q * 2, q * 2);
      ctx.restore();
    }
  },

  drawFront(ctx, view, stage, layout) {
    if (!kit || !view.perk || kit.id !== view.perk.id || view.frenzy || view.recut) return;
    measure(stage, layout);
    if (shown > 0.01 || age < GATHER) drawPips(ctx, view, stage);
    if (age < LIFE && kit.id === id) drawShow(ctx, stage, layout);
  },
});
