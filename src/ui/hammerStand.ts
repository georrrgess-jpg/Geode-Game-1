/**
 * A hammer standing on its stand in the rendered hammer room: the shop's stage, and the end of "Hammer evolved".
 * Hammers with a turntable are drawn from their sheet and turn; the others show their still on the same spot.
 * Until the pictures are here a plain drawn stand takes their place, so nothing ever hovers.
 */
import { FOOT, hammerSheet, ROOM, STAND, type HammerSheet } from '../render/hammerSheets';
import { GRID, SPRITE_BOUNDS } from '../render/spriteBounds';
import { hasSprite, keep, loadPack, preloadSprites, release, sprite } from '../render/sprites';
import type { HammerVisual } from '../shared/types';

type Ctx = CanvasRenderingContext2D;

/** The stand's picture is this much of the hammer's frame wide, so the two look made for each other. */
export const STAND_WIDE = 0.68;
/** What there is of it below the notch, as a share of the hammer's frame. */
export const STAND_LOW = STAND_WIDE * 0.5 * (1 - STAND.y);
/** Degrees between two frames of a sheet, and how far a finger may turn it. */
const STEP = 70 / 15;
/** Crown to foot, as a share of the frame. */
export const FRAME_TALL = 0.86;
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

/** The turntable of a hammer: as listed, or simply there because its picture is. */
function sheetOf(visual: HammerVisual): HammerSheet | null {
  const picture = `hammer/${visual}_turn`;
  return hammerSheet(visual) ?? (hasSprite(picture) ? { pack: `hammer-${visual}`, picture, cols: 4, rows: 4, w: 432, h: 576, rest: 8, forge: null } : null);
}

export const turns = (visual: HammerVisual): boolean => {
  const sheet = sheetOf(visual);
  return !!sheet && hasSprite(sheet.picture);
};

/** The parts its forge steps add: three cells side by side, each laid over the still at the same spot. */
const partsOf = (visual: HammerVisual): string => `hammer/${visual}_forge`;
export const hasParts = (visual: HammerVisual): boolean => hasSprite(partsOf(visual));

const SHOP = 'hammer/shop_';
/** What of a hammer weighs enough to be let go of: its turntable (12 MB) and its forged parts (2 MB). */
const heavy = (visual: HammerVisual): string[] => {
  const sheet = sheetOf(visual)?.picture;
  return [...(sheet && hasSprite(sheet) ? [sheet] : []), ...(hasParts(visual) ? [partsOf(visual)] : [])];
};

/** The page and a film over it show the same pictures: they go when the last of the two lets go. */
const users = new Map<string, number>();
function take(group: string): void {
  users.set(group, (users.get(group) ?? 0) + 1);
  void keep(group);
}
function drop(group: string, after?: number): void {
  const left = (users.get(group) ?? 1) - 1;
  if (left > 0) return void users.set(group, left);
  users.delete(group);
  release(group, after);
}

/** Have what this hammer needs decoded. Returns the way to let go of it. */
export function setUp(visual: HammerVisual): () => void {
  const groups = heavy(visual);
  let on = true;
  take(SHOP);
  groups.forEach(take);
  return () => {
    if (!on) return;
    on = false;
    drop(SHOP);
    for (const g of groups) drop(g, LINGER);
  };
}

/** Settles when a show with these hammers can be drawn whole. The room must be kept by setUp(). */
export const allHere = (visuals: HammerVisual[], still?: HammerVisual): Promise<void> =>
  preloadSprites(SHOP, ...(still ? [`hammer/${still}`] : []), ...visuals.flatMap((v) => [`hammer/${v}`, ...heavy(v)]));

/** Have the room alone decoded. Returns the way to let go of it. */
export function roomUp(): () => void {
  take(SHOP);
  return () => drop(SHOP);
}

/** A finger is on the way to the hammer room: its pictures are fetched now, and let go of again if nobody comes in. */
let warm = 0;
let cool: (() => void) | null = null;
export function warmRoom(visual: HammerVisual): void {
  window.clearTimeout(warm);
  cool?.();
  cool = setUp(visual);
  warm = window.setTimeout(() => {
    cool?.();
    cool = null;
  }, 4000);
}

/** Its picture is still on the way: a show leaves the spot empty for that moment instead of drawing a plain one. */
export const onItsWay = (visual: HammerVisual): boolean => hasSprite(`hammer/${visual}`) && !sprite(`hammer/${visual}`);
export const standOnItsWay = (): boolean => hasSprite(ROOM.stand) && !sprite(ROOM.stand);

/** The pictures of an open shop: the room, and never more than two hammers however fast it is leafed through. */
export function createStandArt(): { show(visual: HammerVisual): void; ahead(visuals: HammerVisual[]): void; letGo(): void } {
  let shown: Array<{ visual: HammerVisual; groups: string[] }> = [];
  let room = false;
  return {
    show(visual) {
      if (!room) take(SHOP);
      room = true;
      let one = shown.find((s) => s.visual === visual);
      if (one) shown = shown.filter((s) => s !== one);
      else {
        one = { visual, groups: heavy(visual) };
        one.groups.forEach(take);
      }
      // one that is only a still is listed too: what was shown before it still gets its turn to go
      shown.push(one);
      while (shown.length > 2) for (const g of shown.shift()!.groups) drop(g, 0);
    },
    /** Fetched only: decoding them would cost 12 MB each. */
    ahead(visuals) {
      for (const v of visuals) {
        const sheet = sheetOf(v);
        if (sheet && hasSprite(sheet.picture)) void loadPack(sheet.pack);
      }
    },
    letGo() {
      if (room) drop(SHOP);
      room = false;
      for (const { groups } of shown.splice(0)) for (const g of groups) drop(g, LINGER);
    },
  };
}

export const roomReady = (): boolean => (!hasSprite(ROOM.hall) || !!sprite(ROOM.hall)) && (!hasSprite(ROOM.front) || !!sprite(ROOM.front)) && !!sprite(ROOM.room) && !!sprite(ROOM.stand) && !!sprite(ROOM.lamp);

let band: string | null = null;
/** The colour of the place you are at once its chapter is done, or null: the plain walnut. */
export function setStandColour(colour: string | null): void {
  band = colour;
}

/** The stand with its notch at (x, y), for a hammer whose frame is `tall` high. */
export function drawStand(ctx: Ctx, x: number, y: number, tall: number): void {
  const wide = tall * STAND_WIDE;
  const img = sprite(ROOM.stand);
  if (img) {
    ctx.drawImage(img, x - wide * STAND.x, y - wide * 0.5 * STAND.y, wide, wide / 2);
    if (!band) return;
    // the studded band round its foot and the stone in its middle are lacquered in the place's colour
    ctx.save();
    ctx.globalCompositeOperation = 'color';
    ctx.strokeStyle = ctx.fillStyle = band;
    ctx.lineWidth = wide * 0.036;
    ctx.beginPath();
    ctx.ellipse(x, y + wide * 0.185, wide * 0.246, wide * 0.085, 0, 0.14, Math.PI - 0.14);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + wide * 0.002, y + wide * 0.103, wide * 0.018, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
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

/** Where the still of a hammer goes so that it stands in the same place as its frames. */
export function stillBox(visual: HammerVisual, tall: number): { size: number; foot: number } {
  // the version 7 stills fill their picture down to its lower edge
  const old = (SPRITE_BOUNDS[`hammer/${visual}`]?.[3] ?? 0) > GRID * 0.96;
  return old ? { size: tall * 0.94, foot: FOOT_STILL } : { size: tall, foot: FOOT };
}

/** How high this hammer reaches above its foot, as a share of its frame, with the parts of its forge steps. */
export function crownOf(visual: HammerVisual, step = 0): number {
  if (step > 0 && hasParts(visual)) return FOOT;
  const { size, foot } = stillBox(visual, 1);
  const top = foot * size - ((SPRITE_BOUNDS[`hammer/${visual}`]?.[1] ?? 0) / GRID) * size;
  return turns(visual) ? Math.max(FRAME_TALL, top) : top;
}

/** Beyond this many degrees from the front the forged parts are gone: they were rendered from the front only. */
const PARTS_OFF = 7;

/** The forged parts up to `step`, over a hammer drawn at the same place. */
export function drawParts(ctx: Ctx, visual: HammerVisual, x: number, y: number, tall: number, step: number, from = 0): void {
  if (step <= from || !hasParts(visual)) return;
  const img = sprite(partsOf(visual));
  if (!img) return;
  const cell = img.naturalWidth / 3;
  for (let i = from; i < step; i++) ctx.drawImage(img, i * cell, 0, cell, img.naturalHeight, x - tall / 2, y - tall * FOOT, tall, tall);
}

/** The still of a hammer on its foot at (x, y), at the scale of the frames. False while it is not here. */
export function drawStill(ctx: Ctx, visual: HammerVisual, x: number, y: number, tall: number): boolean {
  const still = sprite(`hammer/${visual}`);
  if (!still) return false;
  const { size, foot } = stillBox(visual, tall);
  ctx.drawImage(still, x - size / 2, y - size * foot, size, size);
  return true;
}

/**
 * The hammer upright with the foot of its haft at (x, y), its frame `tall` high, turned by `degrees`, with the parts of
 * its forge steps. False while its picture is not here.
 */
export function drawStanding(ctx: Ctx, visual: HammerVisual, x: number, y: number, tall: number, degrees = 0, step = 0): boolean {
  const sheet = sheetOf(visual);
  const img = sheet && sprite(sheet.picture);
  const alpha = ctx.globalAlpha;
  if (!sheet || !img) {
    if (!drawStill(ctx, visual, x, y, tall)) return false;
    drawParts(ctx, visual, x, y, tall, step);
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
  if (blend < 1) put(from);
  if (blend > 0) {
    ctx.globalAlpha = alpha * blend;
    put(from + 1);
  }
  const front = Math.max(0, 1 - Math.max(0, Math.abs(degrees) - 2) / (PARTS_OFF - 2));
  if (front > 0) {
    ctx.globalAlpha = alpha * front;
    drawParts(ctx, visual, x, y, tall, step);
  }
  ctx.globalAlpha = alpha;
  return true;
}
