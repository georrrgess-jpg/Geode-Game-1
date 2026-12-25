/**
 * The cart mole crossing the front lip of the bench with his prize in plain sight. While he is on
 * stage the band he walks in takes no swings: a tap on him catches him, a tap beside him does nothing.
 * At most four pictures a frame; everything is found before he comes.
 */
import type { RewardKind } from '../shared/types';
import { BANNER_HEIGHT, BANNER_TOP, type Stage } from '../shared/layout';
import { addLayer } from './layers';
import { clamp, easeInCubic, easeOutBack, easeOutCubic, lerp, sparkle, TAU, type Ctx } from './fxMath';
import { glowSprite } from './fxSprites';
import { makeCanvas, reducedMotion } from './geodeUtil';
import { sprite } from './sprites';

const FRAMES = ['critter/mole-0', 'critter/mole-1', 'critter/mole-0', 'critter/mole-2'] as const;
const PICTURES = ['critter/mole-0', 'critter/mole-1', 'critter/mole-2', 'critter/cart', 'icon/coin', 'icon/boost', 'vault/key', 'icon/chest'];
/** Sizes of the pictures, and where his hands and feet, the handle and the wheels are in them. */
const MOLE_W = 192;
const MOLE_H = 160;
const CART_W = 160;
const CART_H = 128;
const CART_AT = 158;
const TRAIN_W = CART_AT + CART_W;
const BAND = 72;
/** Steps a second, seconds of the catch, and when his prize is home. */
const PACE = 7;
const CATCH_TIME = 1.25;
const FLIGHT: readonly [number, number] = [0.22, 0.8];

const ICON: Partial<Record<RewardKind, string>> = { coins: 'icon/coin', boost: 'icon/boost', keys: 'vault/key', chest: 'icon/chest' };

let goldCart: HTMLCanvasElement | null = null;
/** Where he stands now: his left edge, his feet, and pixels per picture pixel. */
let x = 0;
let feet = 0;
let k = 0.3;
let seen = false;
let fade = 0;
/** The name of a find stands taller than the meter: he walks along its top meanwhile. */
let lift = 0;
let time = 0;
let kind: RewardKind = 'coins';
let golden = false;
let caught = 9;
let homeX = 0;
let homeY = 0;
let published = false;

/** He walks on the rim of the meter, below the foot of the rock. */
function measure(stage: Stage): void {
  feet = stage.bar.y - 3 - lift;
  k = clamp(stage.geode.r * 0.56, 46, 66) / MOLE_H;
}

/** Pictures that are asked for early, and what is painted here, on a quiet frame. */
function prepare(): void {
  if (goldCart) return;
  for (const name of PICTURES) sprite(name);
  glowSprite('#FFC82E');
  const cart = sprite('critter/cart');
  if (!cart) return;
  goldCart = makeCanvas(CART_W, CART_H);
  const c = goldCart.getContext('2d')!;
  c.drawImage(cart, 0, 0, CART_W, CART_H);
  // its own light and shade under the colour of gold
  c.globalCompositeOperation = 'color';
  c.fillStyle = '#FFB000';
  c.fillRect(0, 0, CART_W, CART_H);
  c.globalCompositeOperation = 'overlay';
  c.fillStyle = 'rgba(255,214,90,0.55)';
  c.fillRect(0, 0, CART_W, CART_H);
  c.globalCompositeOperation = 'destination-in';
  c.drawImage(cart, 0, 0, CART_W, CART_H);
}

const probe = { x: 0, y: 0, w: 0, h: 0, bandTop: 0, bandFoot: 0 };
function publish(): void {
  published = true;
  const debug = window.__GEODE_DEBUG__;
  if (debug) Object.defineProperty(debug, 'mole', {
    enumerable: true, configurable: true,
    get: () => {
      if (!seen) return null;
      probe.x = x;
      probe.w = TRAIN_W * k;
      probe.h = MOLE_H * k;
      probe.y = feet - probe.h;
      probe.bandTop = feet + 6 - BAND;
      probe.bandFoot = feet + 6;
      return probe;
    },
  });
}

/** A brown oval with a nose, for when his pictures are missing. */
function drawnMole(ctx: Ctx, step: number): void {
  ctx.fillStyle = '#7A4A2A';
  ctx.beginPath();
  ctx.ellipse(90, 96 + step, 54, 56, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#17A866';
  ctx.beginPath();
  ctx.ellipse(100, 48 + step, 40, 16, 0.1, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#FF7F96';
  ctx.beginPath();
  ctx.arc(148, 84 + step, 12, 0, TAU);
  ctx.fill();
}

function drawnCart(ctx: Ctx): void {
  ctx.fillStyle = golden ? '#FFC02E' : '#9A5A28';
  ctx.fillRect(10, 52, 140, 52);
  ctx.fillStyle = '#3A2A30';
  ctx.beginPath();
  ctx.arc(46, 110, 15, 0, TAU);
  ctx.arc(114, 110, 15, 0, TAU);
  ctx.fill();
}

/** The prize, `size` picture pixels wide, centred at (0, 0). */
function drawPrize(ctx: Ctx, size: number): void {
  const img = sprite(ICON[kind] ?? 'icon/coin');
  if (img) ctx.drawImage(img, -size / 2, -size / 2, size, size);
  else {
    ctx.fillStyle = '#FFD23F';
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.36, 0, TAU);
    ctx.fill();
  }
}

/** Where a caught prize goes: coins to the wallet (the payout throws those), a boost to CRACK, a key to the Vault, a chest to its button. */
function setHome(stage: Stage, walletX: number, walletY: number): void {
  const button = stage.y + BANNER_TOP + BANNER_HEIGHT / 2;
  homeX = kind === 'keys' ? stage.w - 34 : kind === 'chest' ? 34 : kind === 'boost' ? stage.w / 2 : walletX;
  homeY = kind === 'boost' ? stage.y + stage.h + 24 : kind === 'coins' ? walletY : button;
}

/** Where his coins are thrown from. */
export const cartAt = (): { x: number; y: number } => ({ x: x + (CART_AT + CART_W / 2) * k, y: feet - CART_H * 0.8 * k });

function draw(ctx: Ctx, stage: Stage): void {
  const calm = reducedMotion();
  const got = caught < CATCH_TIME;
  const step = calm || got ? 0 : Math.floor(time * PACE) % 4;
  const hop = got && !calm ? Math.sin(clamp(caught / 0.42, 0, 1) * Math.PI) * 34 : 0;
  // the picture stands still on the bench while he bobs over it
  const bob = calm || got ? 0 : Math.abs(Math.sin(time * PACE * (Math.PI / 2))) * 4;
  const tip = got ? easeOutBack(clamp((caught - 0.06) / 0.3, 0, 1), 1.4) : 0;
  const alpha = fade * (got ? 1 - clamp((caught - CATCH_TIME + 0.3) / 0.3, 0, 1) : 1);
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, feet);
  ctx.scale(k, k);
  ctx.fillStyle = 'rgba(30,10,4,0.38)';
  ctx.beginPath();
  ctx.ellipse(TRAIN_W * 0.5, 0, TRAIN_W * 0.47, 9, 0, 0, TAU);
  ctx.fill();

  // the prize sits deep in the cart, so the cart is drawn over its foot
  ctx.save();
  ctx.translate(CART_AT + CART_W * 0.5, 0);
  if (golden) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha *= 0.6;
    ctx.drawImage(glowSprite('#FFC82E'), -130, -190, 260, 230);
    ctx.restore();
  }
  // caught: it tips over on its front wheel and spills him
  ctx.translate(44, 0);
  ctx.rotate(tip * 0.62);
  ctx.translate(-44, 0);
  if (!got) {
    ctx.save();
    ctx.translate(0, -CART_H * 0.86 - bob * 0.6);
    ctx.rotate(calm ? 0 : Math.sin(time * PACE * 1.6) * 0.05);
    drawPrize(ctx, 118);
    ctx.restore();
  }
  ctx.translate(-CART_W / 2, -CART_H + 1);
  const cart = golden ? goldCart ?? sprite('critter/cart') : sprite('critter/cart');
  if (cart) ctx.drawImage(cart, 0, 0, CART_W, CART_H);
  else drawnCart(ctx);
  ctx.restore();

  ctx.save();
  if (got) {
    // a bow with his cap: he leans in after the hop
    const bow = Math.sin(clamp((caught - 0.36) / 0.55, 0, 1) * Math.PI);
    ctx.translate(MOLE_W * 0.45, 0);
    ctx.rotate(calm ? 0 : bow * 0.24 - (hop / 34) * 0.12);
    ctx.scale(1 + bow * 0.03, 1 - bow * 0.06);
    ctx.translate(-MOLE_W * 0.45, 0);
  }
  ctx.translate(0, -MOLE_H + 3 - hop - bob);
  const body = sprite(FRAMES[step]!) ?? sprite(FRAMES[0]);
  if (body) ctx.drawImage(body, 0, 0, MOLE_W, MOLE_H);
  else drawnMole(ctx, bob);
  ctx.restore();
  if (golden && !calm) sparkle(ctx, CART_AT + 40 + ((time * 60) % 90), -96, 13, '#FFFBE0', 0.5 + 0.5 * Math.sin(time * 9));
  ctx.restore();

  if (got) drawFlight(ctx, stage, calm);
}

function drawFlight(ctx: Ctx, stage: Stage, calm: boolean): void {
  const from = x + (CART_AT + CART_W / 2) * k;
  const top = feet - CART_H * 0.78 * k;
  const out = easeOutCubic(clamp(caught / FLIGHT[0], 0, 1));
  const p = clamp((caught - FLIGHT[0]) / (FLIGHT[1] - FLIGHT[0]), 0, 1);
  if (p >= 1) return;
  // up out of the cart and held for a blink, then home
  const go = easeInCubic(p);
  const px = lerp(from, homeX, go);
  const py = lerp(top - out * stage.geode.r * 0.42, homeY, go) - Math.sin(p * Math.PI) * 26;
  const size = MOLE_H * k * lerp(0.72 + 0.5 * out, 0.55, go);
  ctx.save();
  if (!calm) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.75 * (1 - go);
    ctx.drawImage(glowSprite('#FFC82E'), px - size, py - size, size * 2, size * 2);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 5; i++) {
      const a = i * 1.256 + 0.5;
      const d = size * (0.4 + out * 0.75);
      sparkle(ctx, px + Math.cos(a) * d, py + Math.sin(a) * d, size * 0.16, '#FFF6D2', (1 - p) * out);
    }
  }
  ctx.translate(px, py);
  drawPrize(ctx, size);
  ctx.restore();
}

addLayer({
  handle(e, _view, stage) {
    if (e.type === 'critter') {
      caught = 0;
      kind = e.prize.kind;
      setHome(stage, stage.w * 0.3, stage.y);
    } else if (e.type === 'reset') caught = 9;
  },
  update(dt, view, stage) {
    if (!published) publish();
    time += dt;
    caught += dt;
    const c = view.critter;
    seen = c !== null;
    // behind a frenzy and the Re-cut wheel he waits out of sight: every tap there means something else
    const away = view.frenzy !== null || view.recut !== null;
    fade = away ? Math.max(0, fade - dt * 6) : Math.min(1, fade + dt * 6);
    if (!c) {
      if (!view.split && view.phase === 'IDLE') prepare();
      return;
    }
    lift += clamp((view.split ? 11 : 0) - lift, -80 * dt, 80 * dt);
    measure(stage);
    kind = c.prize.kind;
    golden = c.golden;
    x = lerp(-TRAIN_W * k - 6, stage.w + 6, c.t);
  },
  drawFront(ctx, _view, stage) {
    if (seen || caught < CATCH_TIME) draw(ctx, stage);
  },
  pointer(px, py, view) {
    if (view.frenzy || view.megaSpots) return null;
    if (!seen && caught > 0.4) return null;
    if (py < feet + 6 - BAND || py > feet + 6) return null;
    // a second tap of the same thumb must not become a swing
    if (!seen) return 'block';
    return px > x - 12 && px < x + TRAIN_W * k + 12 ? 'critter' : 'block';
  },
});
