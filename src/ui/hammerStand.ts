/**
 * A hammer standing on its stand in the rendered hammer room: the shop's stage, and the end of "Hammer evolved".
 * Hammers with a turntable are drawn from their sheet and turn; the others show their still on the same spot.
 * Until the pictures are here a plain drawn stand takes their place, so nothing ever hovers.
 */
import { FOOT, hammerSheet, ROOM, STAND } from '../render/hammerSheets';
import { hasSprite, keep, release, sprite } from '../render/sprites';
import type { HammerVisual } from '../shared/types';

type Ctx = CanvasRenderingContext2D;

/** The stand's picture is this much of the hammer's frame wide, so the two look made for each other. */
export const STAND_WIDE = 0.62;
/** What there is of it below the notch, as a share of the hammer's frame. */
export const STAND_LOW = STAND_WIDE * 0.5 * (1 - STAND.y);
/** Degrees between two frames of a sheet, and how far a finger may turn it. */
const STEP = 70 / 15;
/** How much of a step two frames share, and how much narrower the head looks from one frame to the next. */
const CROSS = 0.06;
const NARROWS = 0.018;
/** The older stills carry their haft further down in the picture. */
const FOOT_STILL = 0.975;
/** Seconds a sheet stays decoded after its hammer has left the stand. It weighs 12 MB. */
const LINGER = 3;

/** Turned fully to one side and to the other, in degrees from the front. */
export const TURN_LEAST = -8 * STEP;
export const TURN_MOST = 7 * STEP;

export const turns = (visual: HammerVisual): boolean => {
  const sheet = hammerSheet(visual);
  return !!sheet && hasSprite(sheet.picture);
};

/** Have what this hammer needs decoded. Returns the way to let go of it. */
export function setUp(visual: HammerVisual): () => void {
  void keep('hammer/shop_');
  const sheet = hammerSheet(visual)?.picture;
  if (sheet) void keep(sheet);
  return () => {
    release('hammer/shop_');
    if (sheet) release(sheet, LINGER);
  };
}

/** Its turntable and the stand are decoded. */
export const standReady = (visual: HammerVisual): boolean => {
  const sheet = hammerSheet(visual);
  return !!sheet && !!sprite(sheet.picture) && !!sprite(ROOM.stand);
};

export const roomReady = (): boolean => !!sprite(ROOM.room) && !!sprite(ROOM.stand) && !!sprite(ROOM.lamp);

/** The stand with its notch at (x, y), for a hammer whose frame is `tall` high. */
export function drawStand(ctx: Ctx, x: number, y: number, tall: number): void {
  const wide = tall * STAND_WIDE;
  const img = sprite(ROOM.stand);
  if (img) {
    ctx.drawImage(img, x - wide * STAND.x, y - wide * 0.5 * STAND.y, wide, wide / 2);
    return;
  }
  ctx.save();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#1C0E07';
  const slab = (half: number, top: number, high: number, face: string, side: string): void => {
    ctx.fillStyle = side;
    ctx.beginPath();
    ctx.ellipse(x, y + top + high, half, half * 0.2, 0, 0, Math.PI);
    ctx.lineTo(x - half, y + top);
    ctx.lineTo(x + half, y + top);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = face;
    ctx.beginPath();
    ctx.ellipse(x, y + top, half, half * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  };
  slab(wide * 0.27, wide * 0.18, wide * 0.08, '#A9683A', '#6B3A1C');
  slab(wide * 0.16, 0, wide * 0.15, '#C9D3D8', '#5C6B74');
  ctx.restore();
}

/**
 * The hammer upright with the foot of its haft at (x, y), its frame `tall` high, turned by `degrees`. False while its
 * picture is not here.
 */
export function drawStanding(ctx: Ctx, visual: HammerVisual, x: number, y: number, tall: number, degrees = 0): boolean {
  const sheet = hammerSheet(visual);
  const img = sheet && sprite(sheet.picture);
  if (!sheet || !img) {
    const still = sprite(`hammer/${visual}`);
    if (!still) return false;
    const foot = sheet ? FOOT : FOOT_STILL;
    const size = sheet ? tall : tall * 0.94; // the older ones fill their picture to the top
    ctx.drawImage(still, x - size / 2, y - size * foot, size, size);
    return true;
  }
  const last = sheet.cols * sheet.rows - 1;
  const at = Math.max(0, Math.min(last, sheet.rest + degrees / STEP));
  const from = Math.floor(at);
  // whole frames, or a moon that moves within the hammer shows twice: they cross only in a sliver around the
  // change, about 40 ms of the slow sway
  const part = at - from;
  const blend = Math.max(0, Math.min(1, (part - 0.5) / CROSS + 0.5));
  const fw = img.naturalWidth / sheet.cols;
  const fh = img.naturalHeight / sheet.rows;
  const base = (tall * sheet.w) / sheet.h;
  const put = (k: number): void => {
    // the turn goes on between the frames: a frame is drawn a hair narrower or wider the further it is from its angle
    const wide = base * (1 - (at - k) * NARROWS);
    ctx.drawImage(img, (k % sheet.cols) * fw, Math.floor(k / sheet.cols) * fh, fw, fh, x - wide / 2, y - tall * FOOT, wide, tall);
  };
  const alpha = ctx.globalAlpha;
  if (blend < 1) put(from);
  if (blend > 0) {
    ctx.globalAlpha = alpha * blend;
    put(from + 1);
    ctx.globalAlpha = alpha;
  }
  return true;
}
