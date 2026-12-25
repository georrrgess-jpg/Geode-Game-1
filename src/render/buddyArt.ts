/**
 * The buddies: five rendered characters (art/buddies.py), each with idle, blink and strike
 * poses, brought to life here with bob, hop, lunge and small glows. The main buddy and the
 * helper on the left face right; slot 1 stands right of the geode and is mirrored.
 */
import type { BuddyDrawOptions } from '../shared/types';
import { INK } from '../shared/theme';
import { boundsOf } from './blit';
import { drawProp } from './buddyProps';
import { clamp, disc, easeInOut, easeOutBack, heartPath, inkStroke, lerp, sparkle, TAU, type Ctx } from './fxMath';
import { glowSprite } from './fxSprites';
import { dprOf, makeCanvas, SpriteCache } from './geodeUtil';
import { sprite } from './sprites';

const POKE_TIME = 1.1;
const CHEER_TIME = 1.4;
const STRIKE_TIME = 0.42;
/** How long the strike pose is held. */
const POSE_TIME = 0.3;
/** The pick's second tap, after the first. */
export const SECOND_TAP = 0.17;

/** The sprite's box in design space: feet centre at (0,0), about 100 units tall. */
const BOX = { x: -65, y: -124, size: 140 };
const TIP_RAISED = { x: 58, y: -50 };
const TIP_STRUCK = { x: 66, y: -28 };

/** What he feels, set by buddyStage.ts. Ages are seconds since it began; NEVER when it has not. */
export interface BuddyMood {
  /** His raised hand, 0 down to 1 up, and how far it has waved to one side (radians). */
  hand: number;
  wave: number;
  /** 0 awake to 1 asleep. */
  doze: number;
  yawn: number;
  woke: number;
  wince: number;
  gasp: number;
  /** Since his hand was met. */
  joy: number;
  /** Where the needle is, -1 to 1: his eyes and weight follow it a little. */
  look: number;
}
export const NEVER = 99;
export const YAWN_TIME = 1.5;
const WINCE_TIME = 0.95;
const GASP_TIME = 1.2;
const WAKE_TIME = 0.6;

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
  /** The hand that holds the tool. */
  grip: readonly [number, number];
}

const FORMS: readonly Form[] = [
  { crest: [-20, -66], hover: () => 0, shadow: 30, spark: '#FFE27A', core: [3, -93, 9], grip: [42, -29] },
  { crest: [16, -86], hover: () => 0, shadow: 27, spark: '#FFB45A', core: [-9, -106, 9], grip: [36, -29] },
  { crest: [-27, -70], hover: () => 0, shadow: 45, spark: '#FFB03A', core: [7, -43, 17], grip: [47, -39] },
  { crest: [-18, -82], hover: (t) => 9 + Math.sin(t * 2.3) * 4, shadow: 22, spark: '#B9F6FF', core: [6, -37, 12], grip: [33, -29] },
  { crest: [-19, -84], hover: (t) => 2 + Math.sin(t * 1.8) * 2, shadow: 30, spark: '#8CF6FF', core: [8, -39, 14], grip: [39, -35] },
];

const motion = typeof window !== 'undefined' && window.matchMedia
  ? window.matchMedia('(prefers-reduced-motion: reduce)')
  : null;

const GRIP_STRUCK = [40, -33] as const;

/** A copied glow: a gradient built for three buddies in every frame is not free. */
function light(ctx: Ctx, x: number, y: number, r: number, color: string, alpha: number): void {
  if (r <= 0 || alpha <= 0.01) return;
  const was = ctx.globalAlpha;
  ctx.globalAlpha = was * Math.min(1, alpha);
  ctx.drawImage(glowSprite(color), x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = was;
}

// ---------------------------------------------------------------- the lit pose

/** Wide enough for the outline round a pose, in the units of BOX. */
const RIM = 5;
const lit = new SpriteCache(40, 2_800_000);
let cutout: HTMLCanvasElement | null = null;

/** The picture's shape in one colour, less the same shape moved by (dx, dy): a sliver along the other side. */
function sliver(img: HTMLImageElement, x: number, y: number, px: number, color: string, dx: number, dy: number): HTMLCanvasElement {
  const c = cutout!.getContext('2d')!;
  c.globalCompositeOperation = 'source-over';
  c.clearRect(0, 0, cutout!.width, cutout!.height);
  c.drawImage(img, x, y, px, px);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = color;
  c.fillRect(0, 0, cutout!.width, cutout!.height);
  if (dx || dy) {
    c.globalCompositeOperation = 'destination-out';
    c.drawImage(img, x + dx, y + dy, px, px);
  }
  return cutout!;
}

/**
 * A pose with a dark outline, more depth and a bright edge on the lamp's side, so he stands out from a pale
 * bench as clearly as the hammer does. Painted once for each size.
 */
function litPose(ctx: Ctx, img: HTMLImageElement, name: string, device: number): void {
  const px = Math.round(device);
  const u = px / BOX.size;
  const pad = Math.ceil(RIM * u);
  const b = boundsOf(img);
  const w = Math.ceil((b.x1 - b.x0) * px) + pad * 2;
  const h = Math.ceil((b.y1 - b.y0) * px) + pad * 2;
  if (!cutout) cutout = makeCanvas(1, 1);
  const art = lit.get(`${name}|${px}`, w, h, (c) => {
    if (cutout!.width < w) cutout!.width = w;
    if (cutout!.height < h) cutout!.height = h;
    const x = pad - b.x0 * px;
    const y = pad - b.y0 * px;
    c.imageSmoothingQuality = 'high';
    const dark = sliver(img, x, y, px, INK, 0, 0);
    const line = Math.max(1.4, 2.6 * u);
    for (let i = 0; i < 16; i++) c.drawImage(dark, Math.cos((i / 16) * TAU) * line, Math.sin((i / 16) * TAU) * line);
    c.drawImage(img, x, y, px, px);
    // more depth: the render was lit from the front, which flattens it
    c.globalCompositeOperation = 'multiply';
    c.globalAlpha = 0.42;
    c.drawImage(img, x, y, px, px);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-atop';
    const low = c.createLinearGradient(0, h * 0.5, 0, h);
    low.addColorStop(0, 'rgba(58,18,40,0)');
    low.addColorStop(1, 'rgba(58,18,40,0.34)');
    c.fillStyle = low;
    c.fillRect(0, 0, w, h);
    c.globalAlpha = 0.32;
    c.drawImage(sliver(img, x, y, px, '#BFEBFF', 1.9 * u, 0.6 * u), 0, 0);
    c.globalAlpha = 0.85;
    c.drawImage(sliver(img, x, y, px, '#FFEFB8', -2 * u, 1.7 * u), 0, 0);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
  });
  ctx.drawImage(art, BOX.x + b.x0 * BOX.size - pad / u, BOX.y + b.y0 * BOX.size - pad / u, w / u, h / u);
}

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

/** The pick's angle: down at the first tap and the second, a short bounce between them. */
function pickTurn(t: number): number {
  const down = 1.32;
  if (t < 0.045) return down;
  if (t < 0.115) return lerp(down, 0.42, easeInOut((t - 0.045) / 0.07));
  if (t < SECOND_TAP) return lerp(0.42, down, ((t - 0.115) / (SECOND_TAP - 0.115)) ** 2);
  return t < 0.24 ? down : lerp(down, 0.3, easeInOut(clamp((t - 0.24) / 0.18, 0, 1)));
}

/** One buddy standing on the bench. */
export function drawBuddy(ctx: CanvasRenderingContext2D, o: BuddyDrawOptions, mood: BuddyMood | null = null): void {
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
  // what he feels
  const hand = mood ? mood.hand : 0;
  const doze = mood ? mood.doze : 0;
  const yawn = mood && mood.yawn >= 0 && mood.yawn < YAWN_TIME ? Math.sin((mood.yawn / YAWN_TIME) * Math.PI) : 0;
  const wince = mood && mood.wince >= 0 && mood.wince < WINCE_TIME ? mood.wince / WINCE_TIME : null;
  const gasp = mood && mood.gasp >= 0 && mood.gasp < GASP_TIME ? mood.gasp / GASP_TIME : null;
  const woke = mood && mood.woke >= 0 && mood.woke < WAKE_TIME ? mood.woke / WAKE_TIME : null;
  const joy = mood && mood.joy >= 0 && mood.joy < 1 ? mood.joy : null;
  let back = 0;
  if (hand > 0.01) {
    // two jumps with the hand held high
    hop = Math.max(hop, Math.abs(Math.sin(o.time * 6.2)) * 20 * hand);
    squash += Math.sin(o.time * 12.4) * 0.05 * hand * calm;
  }
  if (joy !== null) {
    hop = Math.max(hop, Math.abs(Math.sin(joy * Math.PI * 3)) * 26 * (1 - joy));
    squash += Math.sin(joy * Math.PI * 6) * 0.1 * (1 - joy);
    tilt += Math.sin(joy * Math.PI * 4) * 0.13 * (1 - joy) * calm;
  }
  if (wince !== null) {
    const k = Math.sin(Math.min(1, wince * 2.4) * Math.PI * 0.5) * (1 - easeInOut(clamp(wince * 1.6 - 0.6, 0, 1)));
    squash *= 1 - 0.17 * k;
    tilt -= 0.15 * k;
    back = -7 * k + Math.sin(wince * 60) * 1.6 * k * calm;
  }
  if (gasp !== null) {
    const k = gasp < 0.12 ? gasp / 0.12 : 1 - easeInOut(clamp((gasp - 0.6) / 0.4, 0, 1));
    squash *= 1 + 0.13 * k;
    tilt -= 0.1 * k;
    back = -10 * k;
    hop += Math.sin(clamp(gasp / 0.3, 0, 1) * Math.PI) * 20;
  }
  if (woke !== null) {
    hop += Math.sin(clamp(woke * 1.5, 0, 1) * Math.PI) * 20;
    squash += Math.sin(woke * Math.PI * 4) * 0.09 * (1 - woke);
  }
  if (yawn > 0) {
    squash *= 1 + 0.12 * yawn;
    tilt -= 0.13 * yawn;
  }
  if (doze > 0) {
    squash *= lerp(1, 0.93 + Math.sin(o.time * 1.7) * 0.035, doze);
    tilt += doze * (0.13 + Math.sin(o.time * 0.85) * 0.035 * calm);
  }
  if (mood && doze < 0.05) tilt += mood.look * 0.035 * calm;
  // anticipation crouch, then the lunge
  squash *= 1 - wind * 0.07 + contact * 0.08;
  const lean = -wind * 0.13 + hit * 0.14 + tilt;
  const lunge = -wind * 5 + hit * 9 + back;

  const blink = t % 3.7 < 0.12 || (t + 1.9) % 8.3 < 0.11;
  const happy = poke !== null || (cheerK !== null && cheerK < 0.85) || hand > 0.05 || joy !== null || doze > 0.3 || yawn > 0.25;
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
  if (hand > 0.01) {
    // behind him, so the arm grows out of his shoulder
    ctx.save();
    ctx.translate(27, -52 + (1 - hand) * 46);
    ctx.rotate(0.24 + mood!.wave);
    drawProp(ctx, 'hand', 0, 0, 0.72 * (0.5 + 0.5 * hand));
    ctx.restore();
  }
  if (img) {
    litPose(ctx, img, `${index}${poses[pose] ? pose : 'idle'}`, device);
  } else {
    disc(ctx, 0, -38, 32, form.spark);
    ctx.beginPath();
    ctx.arc(0, -38, 32, 0, TAU);
    inkStroke(ctx, 3);
  }

  const [cx, cy, cr] = form.core;
  light(ctx, cx, cy, cr * (1 + charge * 0.5), form.spark, (0.12 + 0.12 * Math.sin(t * 3) + charge * charge * 0.4) * (1 - doze));
  if (wind > 0.15) light(ctx, TIP_RAISED.x - 6, TIP_RAISED.y - 16, 14 + wind * 12 + Math.sin(t * 18) * 2, form.spark, wind * 0.8);
  // the pick comes up over his shoulder, bites, bounces and bites again
  if (strike !== null || wind > 0.2) {
    const turn = strike === null ? lerp(0.35, -0.62, easeInOut(clamp((wind - 0.2) / 0.8, 0, 1))) : pickTurn(strike);
    const size = strike === null ? easeOutBack(clamp((wind - 0.2) / 0.35, 0, 1)) : 1 - easeInOut(clamp((strike - 0.31) / 0.11, 0, 1));
    const [gx, gy] = strike === null ? form.grip : GRIP_STRUCK;
    if (size > 0.02) {
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(turn);
      drawProp(ctx, 'pick', 0, 0, 0.92 * size);
      ctx.restore();
    }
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
  if (gasp !== null || (woke !== null && poke === null)) {
    const k = gasp ?? woke!;
    const pop = easeOutBack(clamp(k / 0.16, 0, 1)) * (1 - easeInOut(clamp((k - 0.78) / 0.22, 0, 1)));
    if (pop > 0.02) drawProp(ctx, 'alert', o.x + 4 * s * mirror, o.y - (108 + hop * 0.6) * s, 0.82 * s * pop);
  }
  if (wince !== null) {
    const fall = clamp(wince * 1.5, 0, 1);
    ctx.save();
    ctx.globalAlpha *= clamp((1 - wince) * 4, 0, 1);
    drawProp(ctx, 'drop', o.x - (27 + fall * 9) * s * mirror, o.y - (88 - fall * fall * 30) * s, 0.72 * s * Math.min(1, wince * 8));
    ctx.restore();
  }
  if (doze > 0.4) {
    for (let i = 0; i < 3; i++) {
      const p = (o.time * 0.32 + i / 3) % 1;
      ctx.save();
      ctx.globalAlpha *= Math.min(1, p * 5, (1 - p) * 3) * clamp((doze - 0.4) * 2.5, 0, 1);
      drawProp(ctx, 'snore', o.x + (14 + p * 24 + Math.sin(p * 9 + i) * 3) * s * mirror, o.y - (84 + p * 44) * s, (0.4 + p * 0.55) * s);
      ctx.restore();
    }
  }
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
