/**
 * Where the hammer is at every moment of a try-out, and how large it may be so that all of it stays on the stage:
 * the whole outline of the skin is followed through the whole swing, so no crown, wing or orbit is ever cut.
 * No canvas and no DOM in here: tests/try-fit.test.ts walks every skin through it.
 */
import { clamp, easeInCubic, easeInOut, easeOutBack, lerp } from '../render/fxMath';
import { SKIN_BOUNDS } from './skinBounds';

/** Seconds at which the blows land; the last is the Perfect one. */
export const BLOWS: readonly number[] = [0.44, 1.12, 1.86];
export const LONG = 2.75;
/** Putting a skin to use is one quick blow. */
export const QUICK: readonly number[] = [0.35];
export const SHORT = 0.95;
/** The first impact is seen a moment before the hammer springs back. */
export const BITE = 0.05;
export const HIT = -1.1;
export const BACK = 0.62;
export const REST = 0.16;

/** Free on every side. Light and sparks that fly further fade out within it (tryOut.ts). */
export const EDGE = 9;
/** Radius of the pebble, in hammer lengths. */
export const STONE = 0.34;
/** The impact from the middle of the pebble, and what the opened pebble fills round it, in its radii. */
const FACE: readonly [number, number] = [0.42, -0.62];
const PEBBLE: readonly [number, number, number, number] = [-1.65, -1.75, 1.65, 1.2];

export interface Moment { angle: number; squash: number; stretch: number; flash: number; /** 0 on the stone, 1 leant back. */ lift: number; /** Blows landed so far. */ n: number }

export function swingAt(at: number, blows: readonly number[], calm: boolean, out: Moment): Moment {
  let n = 0;
  while (n < blows.length && at >= blows[n]!) n++;
  const since = n ? blows[n - 1]! : 0;
  const age = n ? at - since : 99;
  const next = blows[n];
  let angle = REST;
  let [squash, stretch, flash] = [1, 1, 0];
  if (calm) angle = n ? HIT : REST;
  else if (n && age < BITE) {
    angle = HIT;
    squash = 0.8;
    flash = 1 - age / BITE;
  } else if (next !== undefined) {
    const p = clamp((at - (n ? since + BITE : 0)) / (next - (n ? since + BITE : 0)), 0, 1);
    // up and back, a breath at the top, then faster and faster
    if (p < 0.72) angle = lerp(n ? HIT : REST, BACK, easeOutBack(clamp(p / 0.56, 0, 1), 1.2));
    else {
      const k = easeInCubic((p - 0.72) / 0.28);
      angle = lerp(BACK, HIT, k);
      squash = lerp(0.9, 1.3, k);
      stretch = 1 + 0.08 * Math.sin(k * Math.PI);
    }
  } else angle = lerp(HIT, REST, easeInOut(clamp((age - BITE) / 0.5, 0, 1)));
  out.angle = angle;
  out.squash = squash;
  out.stretch = stretch;
  out.flash = flash;
  out.lift = clamp((HIT - angle) / (HIT - BACK), 0, 1);
  out.n = n;
  return out;
}

/** The hand sinks as the hammer leans back, which leaves the room above to the finest heads. */
const DROP = 0.25;
/** The grip as seen from the point of impact, in hammer lengths. `face`: how far the hammer's face reaches, likewise. */
export const gripX = (face: number, lift: number): number => Math.cos(HIT) * face - Math.sin(HIT) * 0.8 + lift * 0.06;
export const gripY = (face: number, lift: number): number => Math.sin(HIT) * face + Math.cos(HIT) * 0.8 + lift * DROP;

/** Corners x, y, x, y... round the grip, 100 = one hammer length: the plain hammer, and the element that circles a special one. */
const PLAIN: readonly number[] = [-62, -128, 62, -128, 62, 24, -62, 24];
const ORBIT: readonly number[] = Array.from({ length: 24 }, (_, i) => {
  const a = (Math.floor(i / 2) * Math.PI) / 6;
  return i % 2 ? -84 + Math.sin(a) * 50 : Math.cos(a) * 88;
});

const outline = (id: string | null): readonly number[] => (id !== null && SKIN_BOUNDS[id]?.[2]) || PLAIN;

export interface Fit { /** Length of the hammer in CSS px. */ length: number; /** The point of impact on the stage. */ x: number; y: number }

const now: Moment = { angle: 0, squash: 1, stretch: 1, flash: 0, lift: 0, n: 0 };

/** The box the hammer and its pebble fill in the whole try-out, round the point of impact, in hammer lengths. */
export function swingBox(id: string | null, face: number, element: boolean, quick: boolean): [number, number, number, number] {
  const box: [number, number, number, number] = [
    (PEBBLE[0] - FACE[0]) * STONE, (PEBBLE[1] - FACE[1]) * STONE, (PEBBLE[2] - FACE[0]) * STONE, (PEBBLE[3] - FACE[1]) * STONE,
  ];
  const shapes = element && id !== null ? [outline(id), ORBIT] : [outline(id)];
  const [blows, end] = quick ? [QUICK, SHORT] : [BLOWS, LONG];
  for (let at = 0; at <= end; at += 1 / 90) {
    const m = swingAt(at, blows, false, now);
    const [gx, gy] = [gripX(face, m.lift), gripY(face, m.lift)];
    const [sin, cos] = [Math.sin(m.angle), Math.cos(m.angle)];
    for (const shape of shapes) {
      for (let i = 0; i < shape.length; i += 2) {
        const px = (shape[i]! / 100) / Math.sqrt(m.stretch);
        const py = (shape[i + 1]! / 100) * m.stretch;
        const x = gx + px * cos - py * sin;
        const y = gy + px * sin + py * cos;
        if (x < box[0]) box[0] = x;
        if (x > box[2]) box[2] = x;
        if (y < box[1]) box[1] = y;
        if (y > box[3]) box[3] = y;
      }
    }
  }
  return box;
}

/** As large as the stage allows, in the middle of it, standing on its floor. */
export function fitSwing(id: string | null, face: number, element: boolean, quick: boolean, w: number, h: number): Fit {
  const [x0, y0, x1, y1] = swingBox(id, face, element, quick);
  const length = Math.max(1, Math.min((w - 2 * EDGE) / (x1 - x0), (h - 2 * EDGE) / (y1 - y0)));
  return { length, x: w / 2 - ((x0 + x1) / 2) * length, y: h - EDGE - y1 * length };
}

/** The middle of the pebble from the point of impact, in hammer lengths. */
export const STONE_X = -FACE[0] * STONE;
export const STONE_Y = -FACE[1] * STONE;
