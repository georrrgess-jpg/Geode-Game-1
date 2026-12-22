/**
 * One continuous picture: the gate ("tap to begin"), the cinematic and the living title
 * menu are all functions of the same clock, so each flows straight into the next.
 */
import { getCrystal } from '../data/catalog';
import { drawBuddy } from '../render/buddyArt';
import { drawCrystal } from '../render/crystalArt';
import { drawGeodePreview } from '../render/geodeRenderer';
import { drawHammer, hammerDesign } from '../render/hammerRenderer';
import type { HammerVisual, Rarity } from '../shared/types';
import { INK } from '../shared/theme';
import type { Logo } from './logo';
import {
  canvasOf, clamp, drawMotes, drawRays, easeIn, easeInOut, easeOut, easeOutBack, GEM_TONES, glow, hash, lerp, PAD, prism,
  span, TAU, twinkle, type Ctx, type Layers, type TitleLayout,
} from './scene';

/** Story beats, in seconds of story time (the hit-stop freezes story time). */
export const BEAT = {
  geodeIn: 0.22, geodeDown: 1.75, hammerIn: 1.3, hammerUp: 2.05, slam: 2.4, impact: 2.6,
  logoIn: 2.95, lock: 3.85, shineEnd: 4.55, ui: 4.0, end: 4.7,
};
export const HIT_STOP = 0.13;
export const RAW_END = BEAT.end + HIT_STOP;

/** Story time for a given real time. */
export const storyTime = (raw: number): number =>
  raw < BEAT.impact ? raw : raw < BEAT.impact + HIT_STOP ? BEAT.impact : raw - HIT_STOP;

export interface Picture {
  layout: TitleLayout;
  layers: Layers;
  logo: Logo;
  heroTier: number;
  buddyForm: number;
  hammer: HammerVisual;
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

// ---------- The floating collection around the hero geode ----------
/** [crystal id, dx, dy (in hero radii), size (in hero radii)] */
const ORBIT: Array<[string, number, number, number]> = [
  ['royal-amethyst', -1.52, -0.66, 0.72],
  ['solar-crown', 1.46, -0.82, 0.66],
  ['cryo-sapphire', -1.95, 0.22, 0.56],
  ['phoenix-ruby', 1.98, -0.04, 0.54],
  ['oasis-heart', -0.86, -1.14, 0.44],
  ['arctic-nova', 0.84, -1.22, 0.46],
  ['emerald-spire', -1.36, 0.88, 0.7],
];

const SATELLITES: Array<{ fx: number; fy: number; tier: number; rarity: Rarity; golden?: boolean; s: number }> = [
  { fx: 0.11, fy: 0.12, tier: 2, rarity: 'RARE', s: 0.3 },
  { fx: 0.89, fy: 0.1, tier: 5, rarity: 'EPIC', s: 0.34 },
];

function geode(
  ctx: Ctx, tier: number, x: number, y: number, r: number, scale: number, time: number,
  opts: { open?: boolean; rarity?: Rarity; golden?: boolean },
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  drawGeodePreview(ctx, tier, 0, 0, r, 1, time, opts);
  ctx.restore();
}

/** Night around a point of light: one small gradient sprite, stretched. */
function drawDarkness(ctx: Ctx, x: number, y: number, r: number, w: number, h: number, alpha: number): void {
  if (!shade) {
    shade = canvasOf(128, 128);
    const c = shade.getContext('2d')!;
    const g = c.createRadialGradient(64, 64, 8, 64, 64, 64);
    g.addColorStop(0, 'rgba(6,3,14,0.2)');
    g.addColorStop(1, 'rgba(6,3,14,1)');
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
  ctx.fillStyle = 'rgb(6,3,14)';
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
  glow(ctx, x, y, stage.r * (1.7 + pulse * 0.25 + gone * 2), '160,110,255', 0.5 * (1 - gone));
  if (gone === 0) {
    for (let i = 0; i < 3; i++) {
      const k = (f.time * 0.42 + i / 3) % 1;
      ctx.strokeStyle = `rgba(255,214,150,${(1 - k) * 0.5})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, stage.r * (0.55 + k * 1.05), 0, TAU);
      ctx.stroke();
    }
  }
  ctx.restore();
  const size = stage.r * 1.25 * (1 - easeIn(gone)) * (1 + pulse * 0.04);
  if (size > 4) drawCrystal(ctx, getCrystal('violet-geode'), x, y + Math.sin(f.time * 1.7) * 4, size, f.time, { glow: true });
  twinkle(ctx, x, y, stage.r * (0.3 + gone * 2.6), '#FFF4DC', Math.sin(gone * Math.PI));
}

// ---------- Geode descent and hammer ----------
function geodePosition(p: Picture, u: number, time: number): { x: number; y: number; scale: number } {
  const { stage } = p.layout;
  const k = span(u, BEAT.geodeIn, BEAT.geodeDown);
  const e = easeOut(k);
  const from = -stage.r * 1.8;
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
  beam.addColorStop(0, 'rgba(255,190,90,0)');
  beam.addColorStop(1, `rgba(255,214,130,${0.75 * fade})`);
  ctx.fillStyle = beam;
  for (const [width, lift] of [[0.85, 0], [0.34, 0.1]] as const) {
    ctx.beginPath();
    ctx.moveTo(pos.x - stage.r * width, pos.y - stage.r * lift);
    ctx.quadraticCurveTo(pos.x - stage.r * width * 0.2, top + stage.r, pos.x, top);
    ctx.quadraticCurveTo(pos.x + stage.r * width * 0.2, top + stage.r, pos.x + stage.r * width, pos.y - stage.r * lift);
    ctx.fill();
  }
  for (let i = 0; i < 22; i++) {
    const age = (time * 1.4 + hash(i)) % 1;
    const x = pos.x + (hash(i + 4) - 0.5) * stage.r * 1.7 * (0.4 + age);
    const y = pos.y - age * stage.r * 3.4;
    twinkle(ctx, x, y, (1 - age) * stage.r * 0.13, i % 3 ? '#FFDB8A' : '#D9B8FF', fade * (1 - age));
  }
  ctx.restore();
}

const HIT_ANGLE = -1.29;

function drawGreatHammer(ctx: Ctx, p: Picture, u: number, time: number): void {
  if (u < BEAT.hammerIn) return;
  const { stage, h, w } = p.layout;
  const r = stage.r;
  const L = r * 2.75;
  const face = (hammerDesign(p.hammer).face || 30) / 100;
  const strike = { x: stage.x + r * 0.08, y: stage.y - r * 0.7 };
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
      glow(ctx, gx + 0.8 * L * Math.sin(a), gy - 0.8 * L * Math.cos(a), r * 0.52, '255,205,100', 0.42 * (1 - i / 10) * k);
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
  const electric = span(u, BEAT.hammerUp, BEAT.slam) * (u < BEAT.impact ? 0.55 : 0);
  drawHammer(ctx, p.hammer, { x, y, angle, length: L, squash, electric, alpha }, time);
}

function drawGlowCracks(ctx: Ctx, x: number, y: number, r: number, k: number): void {
  if (k <= 0) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalCompositeOperation = 'lighter';
  const top = y - r * 0.62;
  for (let i = 0; i < 6; i++) {
    const a = Math.PI * (0.12 + (i / 5) * 0.76);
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
    ctx.strokeStyle = `rgba(255,180,60,${0.55 * k})`;
    ctx.lineWidth = r * 0.09;
    ctx.stroke();
    ctx.strokeStyle = `rgba(255,250,220,${k})`;
    ctx.lineWidth = r * 0.025;
    ctx.stroke();
  }
  glow(ctx, x, top, r * 0.8 * k, '255,230,170', 0.8 * k);
  ctx.restore();
}

// ---------- Burst ----------
function drawBurst(ctx: Ctx, p: Picture, age: number): void {
  if (age < 0 || age > 2.2) return;
  const { stage, w, h } = p.layout;
  const { x, y, r } = stage;
  const reach = Math.max(w, h);
  // Shock rings.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 2; i++) {
    const k = span(age - i * 0.09, 0, 0.62);
    if (k <= 0 || k >= 1) continue;
    ctx.strokeStyle = i ? `rgba(190,130,255,${(1 - k) * 0.8})` : `rgba(255,232,170,${1 - k})`;
    ctx.lineWidth = r * (0.22 - i * 0.08) * (1 - k) + 1;
    ctx.beginPath();
    ctx.ellipse(x, y, easeOut(k) * reach * 0.62, easeOut(k) * reach * 0.5, 0, 0, TAU);
    ctx.stroke();
  }
  // Streaking sparks.
  ctx.lineCap = 'round';
  for (let i = 0; i < 64; i++) {
    const life = 0.45 + hash(i + 6) * 0.75;
    const k = age / life;
    if (k >= 1) continue;
    const a = hash(i) * TAU;
    const v = reach * (0.22 + hash(i + 2) * 0.5);
    const d = v * (1 - (1 - k) ** 2.4);
    const tail = d - (1 - k) * r * 0.55;
    const g = k * k * r * 1.2;
    ctx.strokeStyle = i % 3 === 0 ? `rgba(200,150,255,${1 - k})` : `rgba(255,${200 + (i % 5) * 11},130,${1 - k})`;
    ctx.lineWidth = (1 + hash(i + 8) * 2.8) * (1 - k * 0.6);
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * tail, y + Math.sin(a) * tail + g);
    ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d + g);
    ctx.stroke();
  }
  ctx.restore();
  // Tumbling shell chunks and loose shards.
  ctx.save();
  ctx.lineJoin = 'round';
  for (let i = 0; i < 30; i++) {
    const a = hash(i + 40) * TAU;
    const v = r * (3 + hash(i + 51) * 6);
    const px = x + Math.cos(a) * (r * 0.4 + v * age);
    const py = y + Math.sin(a) * (r * 0.4 + v * age) - r * 2.4 * age + r * 8 * age * age;
    if (py > h + r || px < -r || px > w + r) continue;
    const s = r * (0.08 + hash(i + 60) * 0.16);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(age * (hash(i + 70) - 0.5) * 16 + i);
    if (i % 3 === 0) {
      // A crystal splinter.
      prism(ctx, 0, s, s * 0.8, s * 2.3, 0, GEM_TONES[i % GEM_TONES.length]!, 1.6);
    } else {
      // A lumpy piece of rind with one lit break face, sometimes still gilded.
      const rim: Array<[number, number]> = [];
      for (let j = 0; j < 7; j++) {
        const t = (j / 7) * TAU;
        const d = s * (0.7 + hash(i * 9 + j) * 0.55);
        rim.push([Math.cos(t) * d, Math.sin(t) * d * 0.82]);
      }
      const shape = (pts: Array<[number, number]>, fill: string): void => {
        ctx.beginPath();
        pts.forEach(([qx, qy], j) => (j ? ctx.lineTo(qx, qy) : ctx.moveTo(qx, qy)));
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
      };
      shape(rim, '#3d2c5c');
      shape([rim[3]!, rim[4]!, rim[5]!, rim[6]!, [0, 0]], '#8a63c4');
      shape([rim[0]!, rim[1]!, [0, 0]], i % 5 === 1 ? '#ffc22a' : '#56407e');
      ctx.beginPath();
      rim.forEach(([qx, qy], j) => (j ? ctx.lineTo(qx, qy) : ctx.moveTo(qx, qy)));
      ctx.closePath();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

// ---------- The whole frame ----------
export function drawPicture(ctx: Ctx, p: Picture, f: Frame): void {
  const L = p.layout;
  const { w, h } = L;
  const { u, time } = f;
  const impactAge = u - BEAT.impact;
  const blown = u >= BEAT.impact && !(u === BEAT.impact);
  const lit = blown ? 1 : 0;
  const settle = easeInOut(span(u, BEAT.impact + 0.45, BEAT.lock + 0.45));

  ctx.save();
  ctx.fillStyle = '#0b0616';
  ctx.fillRect(0, 0, w, h);

  // Screen shake.
  if (!f.calm && impactAge > 0 && impactAge < 0.6) {
    const amp = 15 * Math.exp(-impactAge * 7);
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
  const wake = blown ? span(impactAge, 0, 0.5) : 0;
  layer(p.layers.back, 0.5);

  const hero = {
    x: lerp(L.stage.x, L.hero.x, settle) + px(0.6),
    y: lerp(L.stage.y, L.hero.y, settle) + py(0.6) + (lit ? Math.sin(time * 1.25) * L.hero.r * 0.05 : 0),
    r: lerp(L.stage.r * 1.25, L.hero.r, settle),
  };
  if (lit) drawRays(ctx, hero.x, hero.y, Math.max(w, h) * 0.62, time, 0.2 + 0.42 * (1 - span(impactAge, 0, 1.6)));
  for (const g of p.layers.glints) {
    const a = Math.max(0, Math.sin(time * 1.7 + g.phase * 2.3)) ** 6;
    twinkle(ctx, g.x + px(0.5), g.y + py(0.5), g.r * (0.5 + a), '#FFFFFF', a * (0.3 + wake * 0.7));
  }

  // Darkness, pushed back by the geode's own light until the blast.
  const dark = f.started < 0 ? 0.9 : (1 - wake) * lerp(0.93, 0.78, span(u, BEAT.hammerIn, BEAT.impact));
  if (dark > 0.005) {
    const gp = geodePosition(p, Math.max(u, 0), time);
    const cx = f.started < 0 ? w / 2 : gp.x;
    const cy = f.started < 0 ? h * 0.43 : gp.y;
    drawDarkness(ctx, cx, cy, L.stage.r * 4.2, w, h, dark);
  }

  // Ledge and buddy rise into place after the blast.
  if (lit) {
    const rise = (1 - easeOutBack(span(u, BEAT.impact + 0.5, BEAT.lock + 0.3), 0.8)) * (h - L.ledgeY + 40);
    layer(p.layers.ledge, 0.85, rise);
    const hopK = span(u, BEAT.lock - 0.15, BEAT.lock + 0.35);
    if (hopK > 0) {
      const b = L.buddy;
      const hello = (time + 1.4) % 4.2;
      const hop = Math.sin(hopK * Math.PI) * b.size * 0.7 + (hello < 0.5 ? Math.sin((hello / 0.5) * Math.PI) * b.size * 0.14 : 0);
      const bx = b.x + px(0.85);
      const by = b.y + py(0.85) - hop * drift;
      ctx.save();
      ctx.globalAlpha = clamp(hopK * 4);
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, bx, by - b.size * 0.5, b.size * 1.1, '255,190,110', 0.34);
      ctx.restore();
      drawBuddy(ctx, {
        x: bx, y: by, size: b.size * clamp(hopK * 3), form: p.buddyForm, slot: 0, time,
        charge: (time * 0.3) % 1, strikeAge: null, pokeAge: f.poke,
        cheerAge: hopK < 1 ? hopK : hello < 1.3 ? hello : null,
      });
    }
  }

  // Small geodes drifting at the edges.
  if (lit) {
    const appear = span(u, BEAT.lock - 0.3, BEAT.lock + 0.5);
    if (appear > 0) {
      const top = L.landscape ? h * 0.06 : L.logo.y + L.logo.h / 2;
      const room = L.ledgeY - top;
      SATELLITES.forEach((s, i) => {
        const r = L.hero.r * s.s;
        const sx = L.landscape ? lerp(w * 0.55, w * 0.93, i) : s.fx * w;
        const sy = top + room * s.fy;
        ctx.save();
        ctx.globalAlpha = appear;
        geode(ctx, s.tier, sx + px(1.2), sy + py(1.2) + Math.sin(time * 0.9 + i * 2.4) * r * 0.25, r,
          easeOutBack(appear), time, { rarity: s.rarity, golden: s.golden });
        ctx.restore();
      });
    }
  }

  // The hero: whole and descending, then split open.
  if (!lit) {
    if (f.started >= 0 && u >= BEAT.geodeIn) {
      drawTrail(ctx, p, u, time);
      const gp = geodePosition(p, u, time);
      const tense = span(u, BEAT.hammerUp, BEAT.impact);
      const jx = Math.sin(time * 55) * L.stage.r * 0.02 * tense;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, gp.x, gp.y, L.stage.r * (2 + tense), '255,188,90', 0.42 + tense * 0.3);
      glow(ctx, gp.x, gp.y, L.stage.r * 1.35, '170,110,255', 0.45);
      ctx.restore();
      drawRays(ctx, gp.x, gp.y, L.stage.r * 3.2, time, 0.14 + tense * 0.2);
      geode(ctx, p.heroTier, gp.x + jx, gp.y, L.stage.r / 0.9, gp.scale, time, { rarity: 'MYTHIC' });
      drawGlowCracks(ctx, gp.x + jx, gp.y, L.stage.r * gp.scale, span(u, BEAT.slam - 0.15, BEAT.impact));
    }
  } else {
    const pop = easeOutBack(span(impactAge, 0, 0.42), 2.2);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const breathe = 0.5 + 0.5 * Math.sin(time * 1.9);
    glow(ctx, hero.x, hero.y, hero.r * (2.3 + breathe * 0.2), '255,184,90', 0.46);
    glow(ctx, hero.x, hero.y, hero.r * 1.5, '190,120,255', 0.4);
    ctx.restore();
    // Drawn at one fixed size and scaled, so the art cache is built once.
    geode(ctx, p.heroTier, hero.x, hero.y, L.hero.r * 1.4, (hero.r / L.hero.r) * (0.55 + 0.45 * pop), time, { open: true, rarity: 'MYTHIC' });

    ORBIT.forEach(([id, dx, dy, sz], i) => {
      const k = easeOutBack(span(impactAge, 0.02 + i * 0.015, 0.95 + i * 0.05), 1.15);
      const size = L.hero.r * sz;
      const bob = Math.sin(time * 1.3 + i * 1.7) * L.hero.r * 0.08;
      const homeX = clamp(L.hero.x + dx * L.hero.r, size * 0.52, w - size * 0.52);
      const homeY = L.hero.y + dy * L.hero.r;
      const cx = lerp(L.stage.x, homeX, k) + px(1 + (i % 3) * 0.25);
      const cy = lerp(L.stage.y, homeY + bob, k) + py(1) - Math.sin(clamp(k) * Math.PI) * L.stage.r * 0.5;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.sin(time * 0.8 + i) * 0.14 + (1 - clamp(k)) * (i % 2 ? 4 : -4));
      drawCrystal(ctx, getCrystal(id), 0, 0, size, time);
      ctx.restore();
    });
  }

  if (f.started >= 0) {
    drawGreatHammer(ctx, p, u, time);
    // The spark that leaves the gate crystal and becomes the geode.
    const lead = span(f.started, 0.12, 0.55);
    if (lead > 0 && lead < 1 && u < BEAT.hammerIn) {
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
    glow(ctx, lx, ly, p.logo.w * 0.66, '130,80,220', 0.34 * k);
    ctx.restore();
    if (k < 1 && !f.calm) p.logo.drawAssembling(ctx, lx, ly, k, L.stage.x, L.stage.y);
    else {
      const thud = f.calm ? 0 : Math.sin(span(u, BEAT.lock, BEAT.lock + 0.26) * Math.PI) * 0.07;
      // One sweep as it lands, then every few seconds on the menu.
      const sweep = f.menu > 1.6 ? ((f.menu - 1.6) % 4.5) / 0.85 : span(u, BEAT.lock + 0.08, BEAT.shineEnd);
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

  drawMotes(ctx, w, h, time, f.started < 0 ? 0.55 : lerp(0.35, 0.8, wake));

  drawGate(ctx, p, f);

  // The held frame of the blow: a star of light where the face meets the shell.
  if (!f.calm && u === BEAT.impact) {
    const sx = L.stage.x + L.stage.r * 0.08;
    const sy = L.stage.y - L.stage.r * 0.7;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, sx, sy, L.stage.r * 2.6, '255,224,150', 0.85);
    drawRays(ctx, sx, sy, L.stage.r * 2.4, 3, 0.9, '255,250,230', 18);
    twinkle(ctx, sx, sy, L.stage.r * 1.15, '#FFFFFF', 1);
    ctx.restore();
  }
  // Impact flash.
  if (!f.calm && u > BEAT.impact && impactAge < 0.42) {
    const a = 0.92 * (1 - easeOut(clamp(impactAge / 0.42)));
    const g = ctx.createRadialGradient(L.stage.x, L.stage.y, 0, L.stage.x, L.stage.y, Math.max(w, h));
    g.addColorStop(0, `rgba(255,255,255,${a})`);
    g.addColorStop(0.5, `rgba(255,226,170,${a * 0.85})`);
    g.addColorStop(1, `rgba(255,170,90,${a * 0.5})`);
    ctx.fillStyle = g;
    ctx.fillRect(-20, -20, w + 40, h + 40);
  }
  ctx.restore();
}
