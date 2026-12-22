/**
 * One continuous picture: the gate ("tap to begin"), the cinematic and the living title
 * menu are all functions of the same clock, so each flows straight into the next.
 *
 * The story: eight places rush past, the Cosmic Breaker splits the greatest geode of all,
 * treasure erupts, and the whole hoard settles around the logo.
 */
import { getCrystal, getTier } from '../data/catalog';
import { drawBuddy } from '../render/buddyArt';
import { drawCrystal } from '../render/crystalArt';
import { coinSprite, gemSprite } from '../render/fxSprites';
import { drawGeodePreview } from '../render/geodeRenderer';
import { drawHammer, drawHammerPreview, hammerDesign } from '../render/hammerRenderer';
import { sprite } from '../render/sprites';
import { displayFont, INK } from '../shared/theme';
import type { Rarity } from '../shared/types';
import type { Logo } from './logo';
import {
  art, canvasOf, clamp, drawMotes, drawRays, easeIn, easeInOut, easeOut, easeOutBack, GEM_TONES, glow, hash, lerp, PAD,
  prism, span, TAU, twinkle, type Ctx, type Layers, type TitleLayout,
} from './scene';

/** Story beats, in seconds of story time (the hit-stop freezes story time). */
export const BEAT = {
  montage: 0.1, geodeIn: 1.05, geodeDown: 1.95, hammerIn: 1.55, hammerUp: 2.25, slam: 2.55, impact: 2.75,
  logoIn: 3.95, lock: 4.8, ui: 5.0, shineEnd: 5.5, end: 5.7,
};
export const HIT_STOP = 0.18;
export const RAW_END = BEAT.end + HIT_STOP;

/** Story time for a given real time. */
export const storyTime = (raw: number): number =>
  raw < BEAT.impact ? raw : raw < BEAT.impact + HIT_STOP ? BEAT.impact : raw - HIT_STOP;

export interface Picture {
  layout: TitleLayout;
  layers: Layers;
  logo: Logo;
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
  /** Seconds since the buddy was poked, or null. */
  poke: number | null;
  calm: boolean;
}

/** The centrepiece and the five great crystals around it: [id, angle in degrees, size in hero radii]. */
const HERO_CRYSTAL = 'galaxy-soul';
const RING: Array<[string, number, number]> = [
  ['sovereign-prism', -90, 0.62],
  ['arctic-nova', -6, 0.68],
  ['phoenix-ruby', 42, 0.56],
  ['oasis-heart', 138, 0.56],
  ['dusk-sovereign', 186, 0.68],
];

const FOUNTAIN = [
  'solar-crown', 'royal-amethyst', 'cryo-sapphire', 'lava-heart', 'emerald-spire', 'starlight-opal', 'violet-geode',
  'imperial-topaz', 'pulsar-crystal', 'infernal-core', 'dawn-star', 'jade-leaf', 'crown-sapphire', 'void-diamond',
];

const MONTAGE: Array<[tier: number, rarity: string, look: Rarity]> = [
  [1, 'rare', 'RARE'], [2, 'epic', 'EPIC'], [3, 'rare', 'RARE'], [4, 'epic', 'EPIC'],
  [5, 'rare', 'RARE'], [6, 'mythic', 'MYTHIC'], [7, 'golden', 'MYTHIC'],
];

function crystalArtAt(ctx: Ctx, id: string, x: number, y: number, size: number, time: number, rot = 0): void {
  art(ctx, `crystal/${id}`, x, y, size, rot, () => drawCrystal(ctx, getCrystal(id), 0, 0, size, time));
}

/** `size` is the sprite square; the vector fallback is scaled to sit in the same space. */
function geodeArt(
  ctx: Ctx, name: string, tier: number, x: number, y: number, size: number, time: number,
  opts: { open?: boolean; rarity?: Rarity; golden?: boolean }, rot = 0,
): void {
  // a rock of another place stands in for a render that is missing
  const kind = name.slice(name.indexOf('-') + 1);
  const stand = kind === 'common' ? [] : [`geode/5-${kind}`, `geode/1-${kind}`];
  art(ctx, ready(name, ...stand), x, y, size, rot, () => drawGeodePreview(ctx, tier, 0, 0, size * 0.36, 1, time, opts));
}

/** The first of these sprites that has loaded, else the first name. */
function ready(...names: string[]): string {
  return names.find((n) => sprite(n)) ?? names[0]!;
}

function coinAt(ctx: Ctx, x: number, y: number, size: number, spin: number, gem: boolean): void {
  if (size < 2) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(gem ? 1 : 0.3 + 0.7 * Math.abs(Math.cos(spin)), 1);
  const img = sprite(gem ? 'icon/gem' : 'icon/coin') ?? (gem ? gemSprite() : coinSprite());
  ctx.drawImage(img, -size / 2, -size / 2, size, size);
  ctx.restore();
}

/** A gold headline with a dark outline, shrunk to fit the screen. */
function caption(ctx: Ctx, p: Picture, text: string, k: number, y: number): void {
  if (k <= 0 || k >= 1) return;
  const { w, h } = p.layout;
  let size = Math.min(34, w * 0.082, h * 0.072);
  ctx.save();
  ctx.font = displayFont(size);
  const wide = ctx.measureText(text).width;
  if (wide > w * 0.9) {
    size *= (w * 0.9) / wide;
    ctx.font = displayFont(size);
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = Math.min(1, k * 5, (1 - k) * 5);
  ctx.translate(w / 2, y);
  const s = 0.7 + 0.3 * easeOutBack(clamp(k * 4));
  ctx.scale(s, s);
  ctx.strokeStyle = INK;
  ctx.lineWidth = size * 0.26;
  ctx.strokeText(text, 0, size * 0.1);
  ctx.strokeText(text, 0, 0);
  const g = ctx.createLinearGradient(0, -size * 0.45, 0, size * 0.45);
  g.addColorStop(0, '#fffbe0');
  g.addColorStop(0.5, '#ffd33d');
  g.addColorStop(1, '#ff8a1f');
  ctx.fillStyle = g;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

/** Night around a point of light: one small gradient sprite, stretched. */
function drawDarkness(ctx: Ctx, x: number, y: number, r: number, w: number, h: number, alpha: number): void {
  if (!shade) {
    shade = canvasOf(128, 128);
    const c = shade.getContext('2d')!;
    const g = c.createRadialGradient(64, 64, 8, 64, 64, 64);
    g.addColorStop(0, 'rgba(14,5,44,0.15)');
    g.addColorStop(1, 'rgba(14,5,44,1)');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  }
  const x0 = x - r;
  const x1 = x + r;
  const y0 = y - r;
  const y1 = y + r;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(shade, x0, y0, r * 2, r * 2);
  ctx.fillStyle = 'rgb(14,5,44)';
  ctx.fillRect(-20, -20, w + 40, Math.max(0, y0 + 20));
  ctx.fillRect(-20, y1, w + 40, Math.max(0, h + 20 - y1));
  ctx.fillRect(-20, y0, Math.max(0, x0 + 20), r * 2);
  ctx.fillRect(x1, y0, Math.max(0, w + 20 - x1), r * 2);
  ctx.restore();
}

let shade: HTMLCanvasElement | null = null;

// ---------- Gate ----------
function drawGate(ctx: Ctx, p: Picture, f: Frame): void {
  const { w, h, stage } = p.layout;
  const gone = f.started < 0 ? 0 : span(f.started, 0, 0.42);
  if (gone >= 1) return;
  const x = w / 2;
  const y = h * 0.43;
  const pulse = 0.5 + 0.5 * Math.sin(f.time * 2.6);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  drawRays(ctx, x, y, stage.r * 2.8, f.time, 0.35 * (1 - gone), '255,120,230', 12);
  glow(ctx, x, y, stage.r * (1.9 + pulse * 0.25 + gone * 2), '160,100,255', 0.65 * (1 - gone));
  if (gone === 0) {
    for (let i = 0; i < 3; i++) {
      const k = (f.time * 0.42 + i / 3) % 1;
      ctx.strokeStyle = `rgba(255,214,120,${(1 - k) * 0.65})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y, stage.r * (0.7 + k * 1.05), 0, TAU);
      ctx.stroke();
    }
  }
  ctx.restore();
  const size = stage.r * 1.7 * (1 - easeIn(gone)) * (1 + pulse * 0.05);
  if (size > 4) crystalArtAt(ctx, HERO_CRYSTAL, x, y + Math.sin(f.time * 1.7) * 4, size, f.time, Math.sin(f.time * 0.9) * 0.08);
  for (let i = 0; i < 6; i++) {
    const a = f.time * 0.7 + (i / 6) * TAU;
    twinkle(ctx, x + Math.cos(a) * stage.r, y + Math.sin(a) * stage.r * 0.8, 6 + 4 * Math.sin(f.time * 3 + i), '#FFF4DC', 1 - gone);
  }
  twinkle(ctx, x, y, stage.r * (0.3 + gone * 2.6), '#FFF4DC', Math.sin(gone * Math.PI));
}

// ---------- The eight places rushing past ----------
function drawMontage(ctx: Ctx, p: Picture, u: number, time: number): void {
  if (u < BEAT.montage || u > 2.1) return;
  const { stage, w, h } = p.layout;
  const reach = Math.max(w, h) * 0.6;
  MONTAGE.forEach(([tier, name, rarity], i) => {
    const k = span(u - BEAT.montage - i * 0.16, 0, 0.78);
    if (k <= 0 || k >= 1) return;
    const a = -Math.PI / 2 + i * 2.399;
    const d = easeIn(k) * reach + easeOut(k) * stage.r * 0.9;
    const x = stage.x + Math.cos(a) * (d + stage.r * 0.5);
    const y = stage.y - stage.r * 0.2 + Math.sin(a) * d * 1.1 + Math.sin(a) * stage.r * 0.5;
    const size = stage.r * (1.25 + k * k * 3.6);
    ctx.save();
    ctx.globalAlpha = Math.min(1, k * 6, (1 - k) * 4);
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, x, y, size * 0.62, i % 2 ? '255,120,220' : '90,210,255', 0.55);
    ctx.globalCompositeOperation = 'source-over';
    geodeArt(ctx, `geode/${tier}-${name}`, tier, x, y, size, time, { rarity, golden: name === 'golden' }, (i % 2 ? 1 : -1) * k * 0.5);
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    twinkle(ctx, x, y - size * 0.3, size * 0.14, getTier(tier).accent, 1 - k);
    ctx.restore();
  });
}

// ---------- Geode descent and hammer ----------
function geodePosition(p: Picture, u: number, time: number): { x: number; y: number; scale: number } {
  const { stage } = p.layout;
  const k = span(u, BEAT.geodeIn, BEAT.geodeDown);
  const e = easeOut(k);
  const from = -stage.r * 2;
  const bob = Math.sin(time * 3.1) * stage.r * 0.035 * k;
  return { x: stage.x + Math.sin(k * Math.PI * 1.5) * stage.r * 0.28 * (1 - k), y: lerp(from, stage.y, e) + bob, scale: 0.62 + 0.38 * e };
}

function drawTrail(ctx: Ctx, p: Picture, u: number, time: number): void {
  const { stage } = p.layout;
  const fade = span(u, BEAT.geodeIn, BEAT.geodeIn + 0.25) * (1 - span(u, BEAT.geodeDown - 0.2, BEAT.geodeDown + 0.45));
  if (fade <= 0) return;
  const pos = geodePosition(p, u, time);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const top = pos.y - stage.r * 5;
  const beam = ctx.createLinearGradient(0, top, 0, pos.y);
  beam.addColorStop(0, 'rgba(255,110,220,0)');
  beam.addColorStop(1, `rgba(255,214,130,${0.85 * fade})`);
  ctx.fillStyle = beam;
  for (const [width, lift] of [[0.95, 0], [0.4, 0.1]] as const) {
    ctx.beginPath();
    ctx.moveTo(pos.x - stage.r * width, pos.y - stage.r * lift);
    ctx.quadraticCurveTo(pos.x - stage.r * width * 0.2, top + stage.r, pos.x, top);
    ctx.quadraticCurveTo(pos.x + stage.r * width * 0.2, top + stage.r, pos.x + stage.r * width, pos.y - stage.r * lift);
    ctx.fill();
  }
  for (let i = 0; i < 26; i++) {
    const age = (time * 1.4 + hash(i)) % 1;
    const x = pos.x + (hash(i + 4) - 0.5) * stage.r * 1.9 * (0.4 + age);
    const y = pos.y - age * stage.r * 3.4;
    twinkle(ctx, x, y, (1 - age) * stage.r * 0.15, i % 3 === 0 ? '#FFDB8A' : i % 3 === 1 ? '#FF9BE8' : '#9BE8FF', fade * (1 - age));
  }
  ctx.restore();
}

const HIT_ANGLE = -1.29;

function drawGreatHammer(ctx: Ctx, p: Picture, u: number, time: number): void {
  if (u < BEAT.hammerIn) return;
  const { stage, h, w } = p.layout;
  const r = stage.r;
  const L = r * 2.9;
  const face = (hammerDesign('cosmic').face || 30) / 100;
  const strike = { x: stage.x + r * 0.08, y: stage.y - r * 0.75 };
  const fx = -face * L;
  const fy = -0.8 * L;
  const c = Math.cos(HIT_ANGLE);
  const s = Math.sin(HIT_ANGLE);
  const hit = { x: strike.x - (fx * c - fy * s), y: strike.y - (fx * s + fy * c) };
  const gripFor = (hx: number, hy: number, a: number): { x: number; y: number } =>
    ({ x: hx - 0.8 * L * Math.sin(a), y: hy + 0.8 * L * Math.cos(a) });
  const headX = stage.x + Math.min(r * 1.25, w / 2 - r * 0.55);
  const raisedA = 0.34;
  const raised = gripFor(headX, stage.y - r * 1.7, raisedA);
  const windA = 0.62;
  const wind = gripFor(headX + r * 0.12, stage.y - r * 2.02, windA);

  let x: number;
  let y: number;
  let angle: number;
  let squash = 1;
  let alpha = 1;
  if (u < BEAT.hammerUp) {
    const k = span(u, BEAT.hammerIn, BEAT.hammerUp);
    const e = easeOutBack(k, 1.1);
    x = lerp(raised.x + L * 0.25, raised.x, e);
    y = lerp(h + L, raised.y, e);
    angle = lerp(1.15, raisedA, e);
  } else if (u < BEAT.slam) {
    const k = easeInOut(span(u, BEAT.hammerUp, BEAT.slam));
    x = lerp(raised.x, wind.x, k);
    y = lerp(raised.y, wind.y, k);
    angle = lerp(raisedA, windA, k) + Math.sin(time * 40) * 0.012 * k;
  } else if (u < BEAT.impact) {
    const k = easeIn(span(u, BEAT.slam, BEAT.impact));
    x = lerp(wind.x, hit.x, k);
    y = lerp(wind.y, hit.y, k) - Math.sin(k * Math.PI) * L * 0.12;
    angle = lerp(windA, HIT_ANGLE, k);
    squash = 1 + 0.14 * k;
    // A wedge of light sweeping behind the head.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 9; i >= 1; i--) {
      const kk = clamp(k - i * 0.07);
      const a = lerp(windA, HIT_ANGLE, kk);
      const gx = lerp(wind.x, hit.x, kk);
      const gy = lerp(wind.y, hit.y, kk) - Math.sin(kk * Math.PI) * L * 0.12;
      glow(ctx, gx + 0.8 * L * Math.sin(a), gy - 0.8 * L * Math.cos(a), r * 0.6, i % 2 ? '255,205,100' : '190,120,255', 0.5 * (1 - i / 10) * k);
    }
    ctx.restore();
  } else {
    const k = span(u, BEAT.impact, BEAT.impact + 0.55);
    if (k >= 1) return;
    x = hit.x + easeOut(k) * L * 0.3;
    y = hit.y - Math.sin(k * Math.PI) * L * 0.12;
    angle = HIT_ANGLE + easeOut(k) * 1.15;
    squash = 1 - 0.22 * (1 - span(u, BEAT.impact, BEAT.impact + 0.16));
    alpha = 1 - easeIn(k);
  }
  const electric = span(u, BEAT.hammerUp, BEAT.slam) * (u < BEAT.impact ? 0.8 : 0);
  drawHammer(ctx, 'cosmic', { x, y, angle, length: L, squash, electric, alpha }, time);
}

function drawGlowCracks(ctx: Ctx, x: number, y: number, r: number, k: number): void {
  if (k <= 0) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalCompositeOperation = 'lighter';
  const top = y - r * 0.62;
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (0.1 + (i / 6) * 0.8);
    ctx.beginPath();
    ctx.moveTo(x, top);
    let px = x;
    let py = top;
    const steps = 5;
    for (let j = 1; j <= steps * k; j++) {
      px += Math.cos(a) * r * 0.24 + (hash(i * 11 + j) - 0.5) * r * 0.2;
      py += Math.sin(a) * r * 0.26 + (hash(i * 7 + j * 3) - 0.5) * r * 0.1;
      ctx.lineTo(px, py);
    }
    ctx.strokeStyle = i % 2 ? `rgba(255,90,220,${0.65 * k})` : `rgba(255,180,60,${0.65 * k})`;
    ctx.lineWidth = r * 0.1;
    ctx.stroke();
    ctx.strokeStyle = `rgba(255,250,220,${k})`;
    ctx.lineWidth = r * 0.028;
    ctx.stroke();
  }
  glow(ctx, x, top, r * 0.9 * k, '255,230,170', 0.9 * k);
  ctx.restore();
}

// ---------- Burst ----------
function drawBurst(ctx: Ctx, p: Picture, age: number): void {
  if (age < 0 || age > 2.2) return;
  const { stage, w, h } = p.layout;
  const { x, y, r } = stage;
  const reach = Math.max(w, h);
  const hues = ['255,232,170', '255,90,210', '90,220,255'];
  // Shock rings.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 3; i++) {
    const k = span(age - i * 0.09, 0, 0.66);
    if (k <= 0 || k >= 1) continue;
    ctx.strokeStyle = `rgba(${hues[i]},${1 - k})`;
    ctx.lineWidth = r * (0.24 - i * 0.06) * (1 - k) + 1;
    ctx.beginPath();
    ctx.ellipse(x, y, easeOut(k) * reach * 0.62, easeOut(k) * reach * 0.5, 0, 0, TAU);
    ctx.stroke();
  }
  // Streaking sparks.
  ctx.lineCap = 'round';
  for (let i = 0; i < 72; i++) {
    const life = 0.45 + hash(i + 6) * 0.75;
    const k = age / life;
    if (k >= 1) continue;
    const a = hash(i) * TAU;
    const v = reach * (0.22 + hash(i + 2) * 0.5);
    const d = v * (1 - (1 - k) ** 2.4);
    const tail = d - (1 - k) * r * 0.55;
    const g = k * k * r * 1.2;
    ctx.strokeStyle = `rgba(${hues[i % 3]},${1 - k})`;
    ctx.lineWidth = (1 + hash(i + 8) * 2.8) * (1 - k * 0.6);
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * tail, y + Math.sin(a) * tail + g);
    ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d + g);
    ctx.stroke();
  }
  ctx.restore();
  // Loose splinters of crystal.
  ctx.save();
  ctx.lineJoin = 'round';
  for (let i = 0; i < 22; i++) {
    const a = hash(i + 40) * TAU;
    const v = r * (3 + hash(i + 51) * 6);
    const px = x + Math.cos(a) * (r * 0.4 + v * age);
    const py = y + Math.sin(a) * (r * 0.4 + v * age) - r * 2.4 * age + r * 8 * age * age;
    if (py > h + r || px < -r || px > w + r) continue;
    const s = r * (0.07 + hash(i + 60) * 0.13);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(age * (hash(i + 70) - 0.5) * 16 + i);
    prism(ctx, 0, s, s * 0.8, s * 2.3, 0, GEM_TONES[i % GEM_TONES.length]!, 1.6);
    ctx.restore();
  }
  ctx.restore();
}

/** Crystals, coins and gems erupting from the split geode. */
function drawEruption(ctx: Ctx, p: Picture, age: number, time: number): void {
  if (age < 0 || age > 2.6) return;
  const { stage, w, h } = p.layout;
  const { x, y, r } = stage;
  const g = r * 11;
  for (let i = 0; i < 34; i++) {
    const gem = i % 4 === 0;
    const t = age - 0.04 - hash(i + 5) * 0.35;
    if (t <= 0) continue;
    const vx = (hash(i + 2) - 0.5) * Math.min(w, r * 9);
    const vy = r * (4.2 + hash(i + 9) * 3.6);
    const px = x + vx * t;
    const py = y - vy * t + (g / 2) * t * t;
    if (py > h + 30 || px < -30 || px > w + 30) continue;
    coinAt(ctx, px, py, r * (0.24 + hash(i + 13) * 0.18) * clamp(t * 7), t * 11 + i, gem);
  }
  FOUNTAIN.forEach((id, i) => {
    const t = age - 0.05 - i * 0.025;
    if (t <= 0) return;
    const side = i % 2 ? 1 : -1;
    const vx = side * Math.min(w * 0.55, r * 5.2) * (0.15 + hash(i + 31) * 0.75);
    const vy = r * (4.4 + hash(i + 44) * 2.8);
    const px = x + vx * t;
    const py = y - vy * t + (g / 2.3) * t * t;
    if (py > h + r || px < -r || px > w + r) return;
    crystalArtAt(ctx, id, px, py, r * (0.55 + hash(i + 50) * 0.3) * easeOutBack(clamp(t * 4)), time, side * t * 2.6);
  });
}

// ---------- The hoard: the split geode, its great crystals, chest, hammer and friend ----------
interface Spot {
  x: number;
  y: number;
  r: number;
}

function ringSpot(p: Picture, hero: Spot, deg: number, settle: number): { x: number; y: number; front: boolean } {
  const { stage, w } = p.layout;
  const a = (deg * Math.PI) / 180;
  const rx = lerp(Math.min(w * 0.41, stage.r * 3), Math.min(hero.r * 2.05, w / 2 - hero.r * 0.36), settle);
  const ry = lerp(stage.r * 1.9, hero.r * 1.08, settle);
  return { x: hero.x + Math.cos(a) * rx, y: hero.y + Math.sin(a) * ry, front: Math.sin(a) > 0 };
}

function drawHoard(ctx: Ctx, p: Picture, hero: Spot, age: number, settle: number, time: number): void {
  const pop = easeOutBack(span(age, 0, 0.45), 2.2);
  const breathe = 0.5 + 0.5 * Math.sin(time * 1.9);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, hero.x, hero.y, hero.r * (2.5 + breathe * 0.2), '255,184,60', 0.55);
  glow(ctx, hero.x, hero.y, hero.r * 1.7, '210,90,255', 0.5);
  drawRays(ctx, hero.x, hero.y, hero.r * 3.3, time * 1.4, 0.3, '255,120,225', 10);
  ctx.restore();

  const ring = (front: boolean): void => {
    RING.forEach(([id, deg, sz], i) => {
      const k = easeOutBack(span(age, 0.06 + i * 0.05, 0.8 + i * 0.07), 1.3);
      if (k <= 0) return;
      const home = ringSpot(p, hero, deg, settle);
      if (home.front !== front) return;
      const size = hero.r * sz;
      const x = lerp(hero.x, clamp(home.x, size * 0.5, p.layout.w - size * 0.5), k);
      const y = lerp(hero.y, home.y, k) + Math.sin(time * 1.3 + i * 1.7) * hero.r * 0.07;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, x, y, size * 0.7, getCrystal(id).rarity === 'MYTHIC' ? '255,200,90' : '210,130,255', 0.5);
      ctx.restore();
      crystalArtAt(ctx, id, x, y, size * clamp(k, 0, 1.15), time, Math.sin(time * 0.8 + i) * 0.14 + (1 - clamp(k)) * (i % 2 ? 4 : -4));
    });
  };

  ring(false);
  const bob = Math.sin(time * 1.25) * hero.r * 0.05;
  const half = ready('geode/8-half', 'geode/5-half', 'geode/1-half');
  if (sprite(half)) {
    const spread = hero.r * (0.15 + 0.68 * pop);
    for (const side of [-1, 1] as const) {
      art(ctx, half, hero.x + side * spread, hero.y + bob + hero.r * 0.3, hero.r * 2.05 * (0.6 + 0.4 * pop),
        side * (0.3 - 0.12 * (1 - pop)), undefined, side > 0);
    }
  } else {
    ctx.save();
    ctx.translate(hero.x, hero.y + bob);
    const s = 0.55 + 0.45 * pop;
    ctx.scale(s, s);
    drawGeodePreview(ctx, 8, 0, 0, hero.r * 1.05, 1, time, { open: true, rarity: 'MYTHIC' });
    ctx.restore();
  }
  // The centrepiece rises out of the split.
  const rise = easeOutBack(span(age, 0.12, 0.75), 1.6);
  if (rise > 0) {
    const size = hero.r * 1.55 * rise;
    const cy = hero.y + bob - hero.r * (0.15 + 0.2 * rise);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, hero.x, cy, size * 0.75, '255,240,255', 0.55);
    ctx.restore();
    crystalArtAt(ctx, HERO_CRYSTAL, hero.x, cy, size, time, Math.sin(time * 0.7) * 0.1);
    for (let i = 0; i < 5; i++) {
      const c = (time * 0.7 + i * 0.2) % 1;
      twinkle(ctx, hero.x + Math.cos(i * 2.3) * size * 0.4, cy + Math.sin(i * 3.1) * size * 0.42, 9 * Math.sin(c * Math.PI), '#FFFFFF');
    }
  }
  ring(true);
}

function drawChest(ctx: Ctx, p: Picture, hero: Spot, u: number, settle: number, time: number): void {
  const { stage, w, landscape, ledgeY } = p.layout;
  const k = easeOutBack(span(u, BEAT.impact + 0.35, BEAT.impact + 0.95), 1.4);
  if (k <= 0) return;
  const size = lerp(stage.r * (landscape ? 1.5 : 1.9), hero.r * 1.35, settle);
  const fromX = landscape ? stage.x - stage.r * 2.6 : stage.x;
  const fromY = landscape ? stage.y + stage.r * 0.7 : stage.y + stage.r * 2;
  const x = lerp(fromX, Math.max(size * 0.5, hero.x - hero.r * 1.7), settle);
  const y = lerp(fromY, ledgeY - size * 0.34, settle) + (1 - k) * (p.layout.h - fromY + size);
  if (x > w) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, x, y, size * 0.75, '255,200,60', 0.6);
  drawRays(ctx, x, y - size * 0.1, size * 0.9, -time * 2, 0.35, '255,230,140', 9);
  ctx.restore();
  art(ctx, 'chest/open', x, y, size, Math.sin(time * 1.4) * 0.02, () => {
    // Until the render arrives: a heap of treasure.
    for (let i = 0; i < 11; i++) {
      coinAt(ctx, (hash(i) - 0.5) * size * 0.6, size * 0.18 - hash(i + 3) * size * 0.28, size * 0.24, i + 0.4, i % 4 === 0);
    }
  });
  for (let i = 0; i < 4; i++) {
    const c = (time * 0.6 + i * 0.25) % 1;
    twinkle(ctx, x + (hash(i + 7) - 0.5) * size * 0.7, y - size * 0.1 - c * size * 0.3, 8 * Math.sin(c * Math.PI), '#FFF3A8');
  }
}

/** The golden geode and the Cosmic Breaker floating above the hoard. */
function drawTrophies(ctx: Ctx, p: Picture, hero: Spot, u: number, time: number): void {
  const k = easeOutBack(span(u, BEAT.lock - 0.35, BEAT.lock + 0.35), 1.4);
  if (k <= 0) return;
  const { w } = p.layout;
  const gs = hero.r * 1.15 * k;
  const gx = clamp(hero.x - hero.r * 1.62, gs * 0.5, w - gs * 0.5);
  const gy = hero.y - hero.r * 0.92 + Math.sin(time * 1.1) * hero.r * 0.07;
  const hs = hero.r * 1.4 * k;
  const hx = clamp(hero.x + hero.r * 1.62, hs * 0.45, w - hs * 0.45);
  const hy = hero.y - hero.r * 0.92 + Math.sin(time * 1.1 + 2) * hero.r * 0.07;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, gx, gy, gs * 0.7, '255,200,50', 0.55);
  glow(ctx, hx, hy, hs * 0.65, '170,110,255', 0.6);
  ctx.restore();
  geodeArt(ctx, 'geode/6-golden', 6, gx, gy, gs, time, { golden: true, rarity: 'MYTHIC' }, -0.12);
  art(ctx, 'hammer/cosmic', hx, hy, hs, Math.sin(time * 0.9) * 0.12, () => drawHammerPreview(ctx, 'cosmic', 0, 0, hs, time));
  twinkle(ctx, gx + gs * 0.2, gy - gs * 0.25, 10 * Math.max(0, Math.sin(time * 2.4)), '#FFFFFF');
  twinkle(ctx, hx - hs * 0.2, hy - hs * 0.25, 10 * Math.max(0, Math.sin(time * 2.4 + 2)), '#FFFFFF');
}

function drawFriend(ctx: Ctx, p: Picture, f: Frame, px: number, py: number): void {
  const { u, time } = f;
  const hopK = span(u, BEAT.lock - 0.15, BEAT.lock + 0.35);
  if (hopK <= 0) return;
  const b = p.layout.buddy;
  const hello = (time + 1.4) % 4.2;
  const hop = Math.sin(hopK * Math.PI) * b.size * 0.7
    + (hello < 0.5 ? Math.sin((hello / 0.5) * Math.PI) * b.size * 0.14 : 0)
    + (f.poke !== null && f.poke < 0.5 ? Math.sin((f.poke / 0.5) * Math.PI) * b.size * 0.3 : 0);
  const x = b.x + px;
  const y = b.y + py - (f.calm ? 0 : hop);
  const size = b.size * clamp(hopK * 3);
  ctx.save();
  ctx.globalAlpha = clamp(hopK * 4);
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, x, y - b.size * 0.5, b.size * 1.05, '90,220,255', 0.45);
  ctx.restore();
  const pose = f.poke !== null && f.poke < 0.6 ? 'strike' : (time % 3.4) < 0.14 ? 'blink' : 'idle';
  const name = sprite(`buddy/4-${pose}`) ? `buddy/4-${pose}` : 'buddy/4-idle';
  const box = size * 1.2;
  art(ctx, name, x, y - box * 0.45, box, 0, () => {
    ctx.translate(-x, -(y - box * 0.45));
    drawBuddy(ctx, {
      x, y, size, form: 4, slot: 0, time, charge: (time * 0.3) % 1, strikeAge: null, pokeAge: f.poke,
      cheerAge: hopK < 1 ? hopK : hello < 1.3 ? hello : null,
    });
  });
}

// ---------- The whole frame ----------
export function drawPicture(ctx: Ctx, p: Picture, f: Frame): void {
  const L = p.layout;
  const { w, h } = L;
  const { u, time } = f;
  const impactAge = u - BEAT.impact;
  const lit = u > BEAT.impact;
  const settle = easeInOut(span(u, BEAT.impact + 1.05, BEAT.lock + 0.15));
  const captionY = L.landscape ? h * 0.82 : h * 0.86;

  ctx.save();
  ctx.fillStyle = '#12073a';
  ctx.fillRect(0, 0, w, h);

  // Screen shake.
  if (!f.calm && impactAge > 0 && impactAge < 0.6) {
    const amp = 16 * Math.exp(-impactAge * 7);
    ctx.translate(Math.sin(impactAge * 91) * amp, Math.cos(impactAge * 77) * amp);
  }

  // Cavern, in parallax.
  const drift = f.calm ? 0 : 1;
  const px = (depth: number): number => (f.tilt.x * 12 + Math.sin(time * 0.21) * 5 * drift) * depth;
  const py = (depth: number): number => (f.tilt.y * 8 + Math.cos(time * 0.17) * 3 * drift) * depth;
  const layer = (img: HTMLCanvasElement, depth: number, dy = 0): void => {
    // Whole half-pixels copy straight across instead of being resampled.
    const snap = (v: number): number => Math.round(v * 2) / 2;
    ctx.drawImage(img, -PAD + snap(px(depth)), -PAD + snap(py(depth) + dy), w + PAD * 2, h + PAD * 2);
  };
  const wake = lit ? span(impactAge, 0, 0.5) : 0;
  layer(p.layers.back, 0.5);

  const hero: Spot = {
    x: lerp(L.stage.x, L.hero.x, settle) + px(0.6),
    y: lerp(L.stage.y, L.hero.y, settle) + py(0.6),
    r: lerp(L.stage.r * 1.2, L.hero.r, settle),
  };
  if (lit) drawRays(ctx, hero.x, hero.y, Math.max(w, h) * 0.66, time, 0.2 + 0.45 * (1 - span(impactAge, 0, 1.8)), '255,215,120', 16);
  for (const g of p.layers.glints) {
    const a = Math.max(0, Math.sin(time * 1.7 + g.phase * 2.3)) ** 6;
    twinkle(ctx, g.x + px(0.5), g.y + py(0.5), g.r * (0.5 + a), '#FFFFFF', a * (0.3 + wake * 0.7));
  }

  // Darkness, pushed back by the geode's own light until the blast.
  const dark = f.started < 0 ? 0.55 : (1 - wake) * lerp(0.72, 0.6, span(u, BEAT.hammerIn, BEAT.impact));
  if (dark > 0.005) {
    const gp = geodePosition(p, Math.max(u, 0), time);
    const atGate = f.started < 0 || u < BEAT.geodeIn + 0.3;
    drawDarkness(ctx, atGate ? w / 2 : gp.x, atGate ? h * 0.45 : gp.y, L.stage.r * 4.2, w, h, dark);
  }

  if (f.started >= 0 && !f.calm) drawMontage(ctx, p, u, time);

  // The stone ledge rises once the treasure has settled.
  if (lit) {
    const rise = (1 - easeOutBack(span(u, BEAT.impact + 1.1, BEAT.lock + 0.2), 0.8)) * (h - L.ledgeY + 40);
    layer(p.layers.ledge, 0.85, rise);
  }

  // The hero: whole and descending, then split open.
  if (!lit) {
    if (f.started >= 0 && u >= BEAT.geodeIn) {
      drawTrail(ctx, p, u, time);
      const gp = geodePosition(p, u, time);
      const tense = span(u, BEAT.hammerUp, BEAT.impact);
      const jx = Math.sin(time * 55) * L.stage.r * 0.025 * tense;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, gp.x, gp.y, L.stage.r * (2.2 + tense), '255,188,70', 0.5 + tense * 0.3);
      glow(ctx, gp.x, gp.y, L.stage.r * 1.5, '190,90,255', 0.55);
      ctx.restore();
      drawRays(ctx, gp.x, gp.y, L.stage.r * 3.4, time, 0.2 + tense * 0.25, '255,120,225', 12);
      geodeArt(ctx, 'geode/8-mythic', 8, gp.x + jx, gp.y, L.stage.r * 2.8 * gp.scale, time, { rarity: 'MYTHIC' });
      drawGlowCracks(ctx, gp.x + jx, gp.y, L.stage.r * gp.scale, span(u, BEAT.slam - 0.3, BEAT.impact));
    }
  } else {
    drawHoard(ctx, p, hero, impactAge, settle, time);
    drawTrophies(ctx, p, hero, u, time);
    drawChest(ctx, p, hero, u, settle, time);
    drawFriend(ctx, p, f, px(0.85), py(0.85));
    drawEruption(ctx, p, impactAge, time);
  }

  if (f.started >= 0) {
    drawGreatHammer(ctx, p, u, time);
    // The spark that leaves the gate crystal and becomes the geode.
    const lead = span(f.started, 0.12, 0.55);
    if (lead > 0 && lead < 1 && u < BEAT.geodeIn) {
      const y = lerp(h * 0.43, -40, easeIn(lead));
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, w / 2, y, L.stage.r * 0.8, '255,226,160', 0.9 * (1 - lead * 0.4));
      twinkle(ctx, w / 2, y, L.stage.r * 0.5, '#FFF4DC', 1);
      ctx.restore();
    }
  }
  drawBurst(ctx, p, lit ? impactAge : -1);

  // Logo.
  if (u >= BEAT.logoIn) {
    const k = span(u, BEAT.logoIn, BEAT.lock);
    const float = f.calm ? 0 : Math.sin(time * 1.15) * 3 * span(u, BEAT.lock, BEAT.end);
    const lx = L.logo.x + px(0.25);
    const ly = L.logo.y + py(0.25) + float;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, lx, ly, p.logo.w * 0.66, '255,70,200', 0.3 * k);
    ctx.restore();
    if (k < 1 && !f.calm) p.logo.drawAssembling(ctx, lx, ly, k, L.stage.x, L.stage.y);
    else {
      const thud = f.calm ? 0 : Math.sin(span(u, BEAT.lock, BEAT.lock + 0.26) * Math.PI) * 0.09;
      // One sweep as it lands, then every few seconds on the menu.
      const sweep = f.menu > 1.6 ? ((f.menu - 1.6) % 4) / 0.85 : span(u, BEAT.lock + 0.08, BEAT.shineEnd);
      ctx.save();
      ctx.translate(lx, ly);
      ctx.scale(1 + thud, 1 + thud);
      p.logo.draw(ctx, 0, 0, f.calm ? 0 : sweep);
      ctx.restore();
      const after = span(u, BEAT.lock, BEAT.lock + 0.55);
      if (after < 1 && !f.calm) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        glow(ctx, lx, ly, p.logo.w * 0.75, '255,240,200', 0.75 * (1 - after));
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * TAU;
          const d = p.logo.w * (0.3 + easeOut(after) * 0.32);
          twinkle(ctx, lx + Math.cos(a) * d, ly + Math.sin(a) * d * 0.55, 10 * (1 - after), '#FFF4DC', 1 - after);
        }
        ctx.restore();
      }
      // Stray glints on the letters.
      for (let i = 0; i < 4; i++) {
        const cycle = (time * 0.55 + i * 0.27) % 1;
        const a = Math.sin(clamp(cycle * 3) * Math.PI);
        const n = Math.floor(time * 0.55 + i * 0.27) * 7 + i;
        twinkle(ctx, lx + (hash(n) - 0.5) * p.logo.w * 0.78, ly + (hash(n + 3) - 0.5) * p.logo.h * 0.66, 9 * a, '#FFFFFF', a);
      }
    }
  }

  drawMotes(ctx, w, h, time, f.started < 0 ? 0.65 : lerp(0.45, 0.85, wake));

  if (f.started >= 0 && !f.calm) {
    caption(ctx, p, '8 PLACES TO DIG', span(u, 0.25, 1.45), captionY);
    caption(ctx, p, 'SWING EPIC HAMMERS', span(u, 1.6, BEAT.impact), captionY);
    caption(ctx, p, '48 CRYSTALS TO FIND', span(u, BEAT.impact + 0.25, BEAT.logoIn + 0.35), captionY);
  }

  drawGate(ctx, p, f);

  // The held frame of the blow: a star of light where the face meets the shell.
  if (!f.calm && u === BEAT.impact) {
    const sx = L.stage.x + L.stage.r * 0.08;
    const sy = L.stage.y - L.stage.r * 0.75;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, sx, sy, L.stage.r * 2.8, '255,224,150', 0.9);
    drawRays(ctx, sx, sy, L.stage.r * 2.6, 3, 0.95, '255,250,230', 18);
    twinkle(ctx, sx, sy, L.stage.r * 1.25, '#FFFFFF', 1);
    ctx.restore();
  }
  // Impact flash.
  if (!f.calm && lit && impactAge < 0.42) {
    const a = 0.92 * (1 - easeOut(clamp(impactAge / 0.42)));
    const g = ctx.createRadialGradient(L.stage.x, L.stage.y, 0, L.stage.x, L.stage.y, Math.max(w, h));
    g.addColorStop(0, `rgba(255,255,255,${a})`);
    g.addColorStop(0.5, `rgba(255,226,170,${a * 0.85})`);
    g.addColorStop(1, `rgba(255,120,220,${a * 0.5})`);
    ctx.fillStyle = g;
    ctx.fillRect(-20, -20, w + 40, h + 40);
  }
  ctx.restore();
}
