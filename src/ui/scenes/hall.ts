/**
 * The room every big moment is played in: the smith's own hall with its rug, the lamp over it and dust in the light.
 * The scenes (level.ts, place.ts, chapter.ts, prestige.ts) paint what stands on the rug; celebrate.ts shows them.
 */
import { ROOM } from '../../render/hammerSheets';
import { hasSprite, sprite } from '../../render/sprites';
import type { UiSound } from '../../shared/types';
import { clamp01, easeOut } from '../art';
import type { Painter } from '../dom';
import type { RewardChip } from '../frame';
import { baked, drift, halo, shade } from '../prizeStage';

export type Ctx = CanvasRenderingContext2D;

export interface BigScene {
  kicker: string;
  title: string;
  lines: string[];
  /** Markup of its own between the lines and the chips. */
  extra?: string;
  chips: RewardChip[];
  hue: string;
  /** Seconds until the thing that matters is there. */
  strikeAt: number;
  /** Paints into the whole picture row; the hall's rug lies `RUG` radii under the middle. */
  paint: Painter;
  /** Painted over the hall and behind the words, in the shell's pixels. */
  over?: (ctx: Ctx, w: number, h: number, at: Spot, age: number) => void;
  /** Heavy groups, decoded for as long as it is up. */
  art: string[];
  /** Pictures others use too: only fetched early. */
  warm: string[];
  /** Everything it draws once and keeps: called when the pictures are here, before anything moves. */
  prepare?(): void;
  sounds: ReadonlyArray<readonly [seconds: number, sound: UiSound]>;
}

export interface Spot { x: number; y: number; r: number }

/** How far below the middle of the stage the rug lies, in radii. */
export const RUG = 0.72;
/** Middle of the rug in the picture of the room. */
const RUG_X = 0.5;
const RUG_Y = 0.715;

/** The middle and radius of the stage, seen from the art's own canvas (celebrate.css, .is-hall). */
export const spotIn = (w: number, h: number): Spot => ({ x: w / 2, y: h / 2, r: Math.min(w * 0.86, h * 0.92, 380) / 2 });

/** Something heavy that fell: 1 as it lands, then a short dying shiver. */
export const settle = (t: number): number => (t <= 0 ? 0 : Math.exp(-9 * t) * Math.sin(t * 26));

/** `end`: where the board with the words begins. Nothing is painted under it, for it hides everything. */
export function paintHall(
  ctx: Ctx, w: number, h: number, s: Spot & { hue: string; time: number; age: number; strikeAt: number; calm: boolean; end?: number },
): void {
  const { x, y, r, calm } = s;
  const floor = y + r * RUG;
  const since = calm ? 9 : s.age - s.strikeAt;
  const lit = since >= 0 ? 0.62 + 0.38 * easeOut(since / 0.4) : 0.45;
  const end = Math.min(h, s.end ?? h);
  const room = sprite(ROOM.room);
  if (room) {
    const wide = Math.max(2 * Math.max(x, w - x), (floor / RUG_Y) * 0.75, (Math.min(h - floor, r * 1.25) / (1 - RUG_Y)) * 0.75);
    const high = wide / 0.75;
    const top = floor - high * RUG_Y;
    // only the part in sight, and plain dark only where the picture ends
    const from = Math.max(0, -top);
    const to = Math.min(high, end - top);
    const k = room.naturalHeight / high;
    ctx.drawImage(room, 0, from * k, room.naturalWidth, (to - from) * k, x - wide * RUG_X, top + from, wide, to - from);
    ctx.fillStyle = '#1C0E07';
    if (top > 0) ctx.fillRect(0, 0, w, top + 1);
    if (top + high < end) ctx.fillRect(0, top + high - 1, w, end - top - high + 1);
  } else if (!hasSprite(ROOM.room)) {
    ctx.drawImage(baked('hall-plain', 64, 128, (c) => {
      const g = c.createLinearGradient(0, 0, 0, 128);
      g.addColorStop(0, '#2A1710');
      g.addColorStop(0.6, '#6B3A1C');
      g.addColorStop(0.62, '#3A1D0E');
      g.addColorStop(1, '#22100A');
      c.fillStyle = g;
      c.fillRect(0, 0, 64, 128);
    }), 0, 0, w, h);
  }
  // the hall waits in the half dark; the light comes with the blow
  ctx.fillStyle = `rgba(22,9,3,${(0.62 - 0.52 * lit).toFixed(3)})`;
  ctx.fillRect(0, 0, w, end);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const lamp = sprite(ROOM.lamp);
  if (lamp) {
    ctx.globalAlpha = 0.72 * lit;
    const size = r * 3.3;
    ctx.drawImage(lamp, x - size / 2, y - size * 0.56, size, size);
  }
  ctx.restore();
  halo(ctx, '#FFB45A', x, y, r * 1.5, r * 1.35, 0.34 * lit);
  if (!calm) {
    if (since > 0 && since < 0.6) {
      // one ring along the floor, as from a heavy blow
      ctx.save();
      ctx.strokeStyle = '#FFE9B4';
      ctx.globalAlpha = 0.7 * (1 - since / 0.6);
      ctx.lineWidth = 7 * (1 - since / 0.6) + 1;
      ctx.beginPath();
      ctx.ellipse(x, floor, r * (0.6 + 1.5 * easeOut(since / 0.6)), r * (0.14 + 0.34 * easeOut(since / 0.6)), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    drift(ctx, w, floor, x, r, s.hue, s.time, 12);
  }
  shade(ctx, w, h, end);
}

/** The soft dark under a thing that stands on the rug. */
export function underneath(ctx: Ctx, x: number, y: number, half: number, k = 1): void {
  ctx.save();
  ctx.globalAlpha *= 0.55 * k;
  ctx.drawImage(baked('hall-shadow', 128, 64, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 62);
    g.addColorStop(0, 'rgba(20,7,2,1)');
    g.addColorStop(0.55, 'rgba(20,7,2,0.7)');
    g.addColorStop(1, 'rgba(20,7,2,0)');
    c.scale(1, 0.5);
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  }), x - half, y - half * 0.25, half * 2, half * 0.5);
  ctx.restore();
}

/** The smith's anvil on its walnut foot (the stand of the hammer shop), `wide` across, its top at (x, y). */
const ANVIL_TOP = 0.18;
export function anvil(ctx: Ctx, x: number, top: number, wide: number): void {
  const high = wide / 2;
  const img = sprite(ROOM.stand);
  if (img) ctx.drawImage(img, x - wide / 2, top - high * ANVIL_TOP, wide, high);
}

export { clamp01, easeOut };
