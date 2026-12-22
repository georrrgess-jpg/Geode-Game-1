/**
 * The auto-chisel buddies: posing (bob, blink, charge-up, strike, poke, cheer) around the
 * five forms. The main buddy and the helper on the left face right; slot 1 stands right of
 * the geode and is mirrored.
 */
import type { BuddyDrawOptions } from '../shared/types';
import { INK } from '../shared/theme';
import { clamp, disc, easeInOut, heartPath, inkStroke, sparkle, TAU, type Ctx } from './fxMath';
import { FORMS } from './buddyForms';
import type { Mood, Rig } from './buddyParts';

const POKE_TIME = 1.1;
const CHEER_TIME = 1.4;
const STRIKE_TIME = 0.42;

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
      ctx.fillStyle = '#FF5C9A';
      ctx.fill();
      inkStroke(ctx, lw);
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
      ctx.fillStyle = '#6FD64A';
      ctx.fill();
      inkStroke(ctx, lw * 0.9);
    }
  }
  ctx.restore();
}

/** One auto-chisel buddy standing on the bench. */
export function drawBuddy(ctx: CanvasRenderingContext2D, o: BuddyDrawOptions): void {
  const s = o.size / 100;
  if (!(s > 0)) return;
  const form = FORMS[clamp(Math.floor(o.form), 0, FORMS.length - 1)]!;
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
  const cheer = cheerK === null ? 0 : Math.min(1, cheerK * 7, (1 - cheerK) * 5);

  let hop = 0;
  let squash = 1;
  let tilt = 0;
  if (poke !== null) {
    const fade = 1 - poke;
    hop = Math.abs(Math.sin(poke * Math.PI * 3)) * 22 * fade;
    squash = 1 + Math.sin(poke * Math.PI * 6) * 0.14 * fade;
    tilt = Math.sin(poke * Math.PI * 5) * 0.14 * fade;
  } else if (cheerK !== null) {
    hop = Math.abs(Math.sin(cheerK * Math.PI * 3)) * 20 * (1 - cheerK * 0.5);
    squash = 1 + Math.sin(cheerK * Math.PI * 6) * 0.08;
  }
  // anticipation crouch, then the lunge
  squash *= 1 - wind * 0.07 + contact * 0.08;
  const lean = -wind * 0.1 + hit * 0.14 + tilt;
  const lunge = -wind * 4 + hit * 9;

  const blink = t % 3.7 < 0.12 || (t + 1.9) % 8.3 < 0.11;
  const mood: Mood = poke !== null || cheer > 0.2 ? 'happy' : wind > 0.35 || hit > 0.5 ? 'focus' : blink ? 'blink' : 'open';

  const rig: Rig = {
    t, slot: o.slot, mood,
    lw: clamp(Math.round((2 / s) * 2) / 2, 2, 4),
    look: Math.sin(t * 0.7) > 0.6 ? -1 : 0.6,
    wind: wind * (1 - cheer), hit: hit * (1 - cheer), cheer, charge,
    breathe: Math.sin(t * 2.6) * calm,
    contact,
  };

  const hover = form.hover(t * calm);
  const mirror = o.slot === 1 ? -1 : 1;

  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.scale(s * mirror, s);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // contact shadow stays on the bench
  const air = hover + hop * calm;
  ctx.fillStyle = 'rgba(30,27,46,0.3)';
  ctx.beginPath();
  ctx.ellipse(lunge * 0.5, 1, Math.max(8, form.shadow - air * 0.35), 6.5, 0, 0, TAU);
  ctx.fill();

  ctx.translate(lunge, -air);
  ctx.rotate(lean);
  ctx.scale(1 / Math.sqrt(squash), squash);
  ctx.save();
  form.draw(ctx, rig);
  ctx.restore();
  if (o.slot > 0) accessory(ctx, o.slot, form.crest[0], form.crest[1], rig.lw, t);
  ctx.restore();

  // reactions float upright above the head
  if (poke !== null) {
    for (let i = 0; i < 3; i++) {
      const p = clamp(poke * 1.4 - i * 0.16, 0, 1);
      if (p <= 0 || p >= 1) continue;
      ctx.save();
      ctx.globalAlpha = Math.min(1, (1 - p) * 2.5);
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
    y: y + size * 0.42,
    size: size * 0.68,
    form, slot: 0, time,
    charge: p < 0.82 ? Math.max(0, (p - 0.3) / 0.52) : 0,
    strikeAge: p >= 0.82 ? (p - 0.82) * DEMO : null,
    pokeAge: null,
    cheerAge: null,
  });
}
