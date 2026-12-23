/**
 * The buddies: five rendered characters (art/buddies.py), each with idle, blink and strike
 * poses, brought to life here with bob, hop, lunge and small glows. The main buddy and the
 * helper on the left face right; slot 1 stands right of the geode and is mirrored.
 */
import type { BuddyDrawOptions } from '../shared/types';
import { INK } from '../shared/theme';
import { clamp, disc, easeInOut, glow, heartPath, inkStroke, sparkle, TAU, type Ctx } from './fxMath';
import { drawTrimmed, scaledCopy } from './blit';
import { dprOf } from './geodeUtil';
import { sprite } from './sprites';

const POKE_TIME = 1.1;
const CHEER_TIME = 1.4;
const STRIKE_TIME = 0.42;
/** How long the strike pose is held. */
const POSE_TIME = 0.24;

/** The sprite's box in design space: feet centre at (0,0), about 100 units tall. */
const BOX = { x: -65, y: -124, size: 140 };
const TIP_RAISED = { x: 58, y: -50 };
const TIP_STRUCK = { x: 66, y: -28 };

interface Form {
  /** Where helper accessories sit. */
  crest: readonly [number, number];
  /** Height the form floats above the bench. */
  hover(t: number): number;
  /** Half width of the contact shadow. */
  shadow: number;
  /** The colour of its glows and strike sparks. */
  spark: string;
  /** A soft light on its core: position, radius. */
  core: readonly [number, number, number];
}

const FORMS: readonly Form[] = [
  { crest: [-20, -66], hover: () => 0, shadow: 30, spark: '#FFE27A', core: [3, -93, 9] },
  { crest: [16, -86], hover: () => 0, shadow: 27, spark: '#FFB45A', core: [-9, -106, 9] },
  { crest: [-27, -70], hover: () => 0, shadow: 45, spark: '#FFB03A', core: [7, -43, 17] },
  { crest: [-18, -82], hover: (t) => 9 + Math.sin(t * 2.3) * 4, shadow: 22, spark: '#B9F6FF', core: [6, -37, 12] },
  { crest: [-19, -84], hover: (t) => 2 + Math.sin(t * 1.8) * 2, shadow: 30, spark: '#8CF6FF', core: [8, -39, 14] },
];

const motion = typeof window !== 'undefined' && window.matchMedia
  ? window.matchMedia('(prefers-reduced-motion: reduce)')
  : null;

/** A tiny extra so a helper reads as a different individual: a bow or a sprig. */
function accessory(ctx: Ctx, slot: number, x: number, y: number, lw: number, t: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.35 + Math.sin(t * 2.7) * 0.08);
  if (slot === 1) {
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(s * 7, -12, s * 15, -7);
      ctx.quadraticCurveTo(s * 17, 6, s * 6, 6);
      ctx.closePath();
      ctx.fillStyle = '#FF4C96';
      ctx.fill();
      inkStroke(ctx, lw);
      disc(ctx, s * 9, -5, 2.2, '#FFC1D9');
    }
    disc(ctx, 0, 0, 4.4, '#FFC1D9');
    ctx.beginPath();
    ctx.arc(0, 0, 4.4, 0, TAU);
    inkStroke(ctx, lw * 0.8);
  } else {
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.lineTo(0, -7);
    inkStroke(ctx, lw * 2);
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.quadraticCurveTo(s * 6, -19, s * 16, -13);
      ctx.quadraticCurveTo(s * 8, -3, 0, -7);
      ctx.fillStyle = '#5FE04A';
      ctx.fill();
      inkStroke(ctx, lw * 0.9);
    }
  }
  ctx.restore();
}

/** Sparks and chips flying off the tool as it lands. */
function impact(ctx: Ctx, k: number, color: string): void {
  const { x, y } = TIP_STRUCK;
  sparkle(ctx, x, y, 24 * k, color, 0.2);
  sparkle(ctx, x, y, 13 * k, '#FFFFFF', 0.9);
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const g = -1.7 + i * 0.68;
    const d = 8 + (1 - k) * 22;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(g) * d, y + Math.sin(g) * d);
    ctx.lineTo(x + Math.cos(g) * (d + 7 * k), y + Math.sin(g) * (d + 7 * k));
    inkStroke(ctx, 2.6 * k + 0.5, i % 2 ? color : '#FFFFFF');
  }
}

/** One buddy standing on the bench. */
export function drawBuddy(ctx: CanvasRenderingContext2D, o: BuddyDrawOptions): void {
  const s = o.size / 100;
  if (!(s > 0)) return;
  const index = clamp(Math.floor(o.form), 0, FORMS.length - 1);
  const form = FORMS[index]!;
  const calm = motion?.matches ? 0.3 : 1;
  const t = o.time + o.slot * 1.73;
  const charge = clamp(o.charge, 0, 1);

  const poke = o.pokeAge !== null && o.pokeAge >= 0 && o.pokeAge < POKE_TIME ? o.pokeAge / POKE_TIME : null;
  const cheerK = o.cheerAge !== null && o.cheerAge >= 0 && o.cheerAge < CHEER_TIME ? o.cheerAge / CHEER_TIME : null;
  const strike = o.strikeAge !== null && o.strikeAge >= 0 && o.strikeAge < STRIKE_TIME ? o.strikeAge : null;

  // strike: full extension at contact, a short hold, then a springy return
  const hit = strike === null ? 0 : strike < 0.09 ? 1 : 1 - easeInOut((strike - 0.09) / (STRIKE_TIME - 0.09));
  const contact = strike !== null && strike < 0.18 ? 1 - strike / 0.18 : 0;
  const wind = strike === null ? easeInOut(clamp((charge - 0.6) / 0.36, 0, 1)) : 0;

  let hop = 0;
  let squash = 1 + Math.sin(t * 2.6) * 0.018 * calm;
  let tilt = 0;
  if (poke !== null) {
    const fade = 1 - poke;
    hop = Math.abs(Math.sin(poke * Math.PI * 3)) * 22 * fade;
    squash += Math.sin(poke * Math.PI * 6) * 0.14 * fade;
    tilt = Math.sin(poke * Math.PI * 5) * 0.14 * fade;
  } else if (cheerK !== null) {
    hop = Math.abs(Math.sin(cheerK * Math.PI * 3)) * 20 * (1 - cheerK * 0.5);
    squash += Math.sin(cheerK * Math.PI * 6) * 0.08;
  }
  // anticipation crouch, then the lunge
  squash *= 1 - wind * 0.07 + contact * 0.08;
  const lean = -wind * 0.13 + hit * 0.14 + tilt;
  const lunge = -wind * 5 + hit * 9;

  const blink = t % 3.7 < 0.12 || (t + 1.9) % 8.3 < 0.11;
  const happy = poke !== null || (cheerK !== null && cheerK < 0.85);
  const pose = strike !== null && strike < POSE_TIME ? 'strike' : happy || blink ? 'blink' : 'idle';
  // asking for all three keeps every pose decoded before it is first needed
  const idle = sprite(`buddy/${index}-idle`);
  const poses = { idle, blink: sprite(`buddy/${index}-blink`), strike: sprite(`buddy/${index}-strike`) };
  const img = poses[pose] ?? idle;

  const hover = form.hover(t * calm);
  const mirror = o.slot === 1 ? -1 : 1;

  ctx.save();
  // the render is brought down to its on-screen size once, not resampled from full size each frame
  const device = BOX.size * s * dprOf(ctx);
  ctx.translate(o.x, o.y);
  ctx.scale(s * mirror, s);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // contact shadow stays on the bench
  const air = hover + hop * calm;
  ctx.fillStyle = 'rgba(30,27,46,0.34)';
  ctx.beginPath();
  ctx.ellipse(lunge * 0.5, 1, Math.max(8, form.shadow - air * 0.35), 6.5, 0, 0, TAU);
  ctx.fill();

  ctx.translate(lunge, -air);
  ctx.rotate(lean);
  ctx.scale(1 / Math.sqrt(squash), squash);
  if (img) {
    const art = device < img.naturalWidth ? scaledCopy(img, device, device) : img;
    drawTrimmed(ctx, art, BOX.x, BOX.y, BOX.size, BOX.size, img);
  } else {
    disc(ctx, 0, -38, 32, form.spark);
    ctx.beginPath();
    ctx.arc(0, -38, 32, 0, TAU);
    inkStroke(ctx, 3);
  }

  const [cx, cy, cr] = form.core;
  glow(ctx, cx, cy, cr * (1 + charge * 0.5), form.spark, 0.12 + 0.12 * Math.sin(t * 3) + charge * charge * 0.4);
  if (wind > 0.15) {
    glow(ctx, TIP_RAISED.x, TIP_RAISED.y, 9 + wind * 12 + Math.sin(t * 18) * 2, form.spark, wind * 0.95);
    if (wind > 0.55) sparkle(ctx, TIP_RAISED.x, TIP_RAISED.y, 4 + wind * 6, '#FFFFFF', t * 4);
  }
  if (contact > 0) impact(ctx, contact, form.spark);
  // the sprite and the star robot trail motes of light
  if (index >= 3) {
    for (let i = 0; i < 4; i++) {
      const p = (t * 0.45 + i / 4) % 1;
      sparkle(ctx, -40 + ((i * 29) % 80), -8 - p * 84, 6 * Math.sin(p * Math.PI) * calm, i % 2 ? form.spark : '#FFF4A8');
    }
  }
  if (o.slot > 0) accessory(ctx, o.slot, form.crest[0], form.crest[1], clamp(2 / s, 2, 4), t);
  ctx.restore();

  // reactions float upright above the head
  if (poke !== null) {
    for (let i = 0; i < 3; i++) {
      const p = clamp(poke * 1.4 - i * 0.16, 0, 1);
      if (p <= 0 || p >= 1) continue;
      ctx.save();
      ctx.globalAlpha *= Math.min(1, (1 - p) * 2.5);
      ctx.beginPath();
      heartPath(ctx, o.x + (i - 1) * 24 * s + Math.sin(p * 7 + i) * 4 * s, o.y - (112 + p * 34) * s, (8 + i % 2 * 2) * s);
      ctx.fillStyle = '#FF5C7A';
      ctx.fill();
      inkStroke(ctx, Math.max(1, 2.2 * s), INK);
      ctx.restore();
    }
  } else if (cheerK !== null) {
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI * (0.08 + i * 0.168);
      const d = (40 + cheerK * 42) * s;
      sparkle(
        ctx, o.x + Math.cos(a) * d, o.y - 62 * s + Math.sin(a) * d,
        11 * s * Math.sin(cheerK * Math.PI), i % 2 ? '#FFD23F' : '#FFFFFF', cheerK * 5 + i,
      );
    }
  }
}

/** Seconds per demonstration swing in portraits. */
const DEMO = 3.2;

/** Portrait of a buddy form (0..4) centred at (x, y) inside a size x size box. */
export function drawBuddyPreview(
  ctx: CanvasRenderingContext2D, form: number, x: number, y: number, size: number, time: number,
): void {
  // shows off its charge-up and strike every few seconds
  const p = (((time % DEMO) + DEMO) % DEMO) / DEMO;
  drawBuddy(ctx, {
    x: x - size * 0.06,
    y: y + size * 0.4,
    size: size * 0.7,
    form, slot: 0, time,
    charge: p < 0.82 ? Math.max(0, (p - 0.3) / 0.52) : 0,
    strikeAge: p >= 0.82 ? (p - 0.82) * DEMO : null,
    pokeAge: null,
    cheerAge: null,
  });
}
