/**
 * A hammer standing on its stand in the rendered hammer room: the shop's stage, and the end of "Hammer evolved".
 * Hammers with a turntable are drawn from their sheet and turn; the others show their still on the same spot.
 * Until the pictures are here a plain drawn stand takes their place, so nothing ever hovers.
 */
import { FOOT, hammerSheet, ROOM, STAND, type HammerSheet } from '../render/hammerSheets';
import { GRID, SPRITE_BOUNDS } from '../render/spriteBounds';
import { hasSprite, hold, keep, loadPack, release, sprite } from '../render/sprites';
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
  return hammerSheet(visual) ?? (hasSprite(picture) ? { pack: `hammer-${visual}`, picture, cols: 4, rows: 4, w: 384, h: 512, rest: 8 } : null);
}

export const turns = (visual: HammerVisual): boolean => {
  const sheet = sheetOf(visual);
  return !!sheet && hasSprite(sheet.picture);
};

/** The parts its forge steps add: three cells side by side, each laid over the still at the same spot. */
const partsOf = (visual: HammerVisual): string => `hammer/${visual}_forge`;
export const hasParts = (visual: HammerVisual): boolean => hasSprite(partsOf(visual));

/** Have what this hammer needs decoded. Returns the way to let go of it. */
export function setUp(visual: HammerVisual): () => void {
  void keep('hammer/shop_');
  const sheet = sheetOf(visual)?.picture;
  if (sheet) void keep(sheet);
  if (hasParts(visual)) void keep(partsOf(visual));
  return () => {
    release('hammer/shop_');
    if (sheet) release(sheet, LINGER);
    if (hasParts(visual)) release(partsOf(visual), LINGER);
  };
}

/** The pictures of an open shop: the room, and never more than two turntables however fast it is leafed through. */
export function createStandArt(): { show(visual: HammerVisual): void; ahead(visuals: HammerVisual[]): void; letGo(): void } {
  let sheets: string[] = [];
  let room = false;
  return {
    show(visual) {
      if (!room) void keep('hammer/shop_');
      room = true;
      const sheet = sheetOf(visual)?.picture;
      const parts = hasParts(visual) ? partsOf(visual) : null;
      if (parts) void keep(parts);
      if (!sheet) return;
      sheets = sheets.filter((n) => n !== sheet);
      sheets.push(sheet);
      hold(sheet);
      void keep(sheet);
      while (sheets.length > 2) release(sheets.shift()!, 0);
    },
    /** Fetched only: decoding them would cost 12 MB each. */
    ahead(visuals) {
      for (const v of visuals) {
        const sheet = sheetOf(v);
        if (sheet && hasSprite(sheet.picture)) void loadPack(sheet.pack);
      }
    },
    letGo() {
      if (room) release('hammer/shop_');
      room = false;
      for (const n of sheets.splice(0)) release(n, LINGER);
    },
  };
}

/** Its turntable and the stand are decoded. */
export const standReady = (visual: HammerVisual): boolean => {
  const sheet = sheetOf(visual);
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

/** Where the still of a hammer goes so that it stands in the same place as its frames. */
export function stillBox(visual: HammerVisual, tall: number): { size: number; foot: number } {
  // the version 7 stills fill their picture down to its lower edge
  const old = (SPRITE_BOUNDS[`hammer/${visual}`]?.[3] ?? 0) > GRID * 0.96;
  return old ? { size: tall * 0.94, foot: FOOT_STILL } : { size: tall, foot: FOOT };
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

/**
 * The hammer upright with the foot of its haft at (x, y), its frame `tall` high, turned by `degrees`, with the parts of
 * its forge steps. False while its picture is not here.
 */
export function drawStanding(ctx: Ctx, visual: HammerVisual, x: number, y: number, tall: number, degrees = 0, step = 0): boolean {
  const sheet = sheetOf(visual);
  const img = sheet && sprite(sheet.picture);
  const alpha = ctx.globalAlpha;
  if (!sheet || !img) {
    const still = sprite(`hammer/${visual}`);
    if (!still) return false;
    const { size, foot } = stillBox(visual, tall);
    ctx.drawImage(still, x - size / 2, y - size * foot, size, size);
    drawParts(ctx, visual, x, y, tall, step);
    return true;
  }
  const last = sheet.cols * sheet.rows - 1;
  const at = Math.max(0, Math.min(last, sheet.rest + degrees / STEP));
  const from = Math.floor(at);
  // eased between two frames, so it mostly shows one of them whole
  const part = at - from;
  const blend = part * part * (3 - 2 * part);
  const fw = img.naturalWidth / sheet.cols;
  const fh = img.naturalHeight / sheet.rows;
  const wide = (tall * sheet.w) / sheet.h;
  const put = (k: number): void => {
    ctx.drawImage(img, (k % sheet.cols) * fw, Math.floor(k / sheet.cols) * fh, fw, fh, x - wide / 2, y - tall * FOOT, wide, tall);
  };
  put(from);
  if (blend > 0.02 && from < last) {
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
