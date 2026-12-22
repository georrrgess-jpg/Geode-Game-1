import type { Layout, Point } from './types';

/**
 * Stage geometry. Canvas art and DOM overlays both position from this,
 * so nothing overlaps at any screen size. All values are shell CSS pixels.
 */
export interface Stage {
  /** Visible play area between the HUD top bar and the bottom dock. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Geode centre and radius. The geode art fits within radius r (split halves may spread to 1.6r). */
  geode: { x: number; y: number; r: number };
  /** Bench surface line the geode rests on. */
  benchY: number;
  /** Sweep meter rectangle. */
  bar: { x: number; y: number; w: number; h: number };
  /** Centre of the DOM re-cut pill (covers the meter while an offer is up). */
  pill: Point;
  /** Re-cut radial dial. */
  dial: { x: number; y: number; r: number };
  /** Hammer: grip pivot, strike point on the geode, and overall length. */
  hammer: { pivot: Point; impact: Point; length: number };
  /** Main buddy: centre of its feet and its height. Same as buddies[0]. */
  chisel: { x: number; y: number; size: number };
  /** Bench spots for the main buddy and two helpers. */
  buddies: Array<{ x: number; y: number; size: number }>;
  /** Anchor for rising grade and coin text. */
  floatText: Point;
  /** Hidden-secret hotspots (circles). */
  lamp: { x: number; y: number; r: number };
  window: { x: number; y: number; r: number };
  cat: { x: number; y: number; r: number };
}

/** DOM overlay reservations inside the stage, in px from the stage top. */
export const BANNER_TOP = 6;
export const BANNER_HEIGHT = 44; // location banner (centre), chest button (left), streak (right)
export const GOAL_TOP = 54;
export const GOAL_HEIGHT = 30; // goal pill and toasts, centred, max width min(260, w - 100)
export const SIDE_WIDTH = 68; // chest button and streak badge each stay within this from an edge
/** How far above its centre the tallest geode reaches, in radii. */
const CROWN = 1.27;
/** Room below the geode for the sweep meter. */
const METER_ROOM = 54;

/** A short landscape shell (styles.css uses the same limits to move the goal pill aside). */
export const isShortWide = (width: number, height: number): boolean => width >= 500 && height <= 540;

export function computeStage(l: Layout): Stage {
  const x = 0;
  const y = l.safeTop;
  const w = l.width;
  const h = Math.max(200, l.height - l.safeTop - l.safeBottom);
  // Short landscape shells are wide: the goal pill moves to the left, so only the banner is overhead.
  const wide = isShortWide(l.width, l.height);
  const clearTop = wide ? BANNER_TOP + BANNER_HEIGHT + 2 : GOAL_TOP + GOAL_HEIGHT - 2;
  // Tall shells (crystal tips reach CROWN x r) must fit between the overlays and the sweep meter.
  const fit = (h - METER_ROOM - clearTop) / (CROWN + 1.08);
  const r = Math.max(wide ? 38 : 44, Math.min(w * 0.25, h * 0.215, 140, fit));
  const gx = w / 2;
  const gy = y + Math.min(Math.max(h * 0.53, clearTop + r * CROWN), h - METER_ROOM - r);
  const barW = Math.min(w * 0.78, 340);
  const barH = 24;
  const barY = Math.min(y + h - 48, gy + r + Math.max(18, h * 0.085));
  const bar = { x: gx - barW / 2, y: barY, w: barW, h: barH };
  const main = { x: Math.max(32, gx - r - r * 0.38), y: gy + r * 0.82, size: r * 0.7 };
  return {
    x, y, w, h,
    geode: { x: gx, y: gy, r },
    benchY: gy + r * 0.82,
    bar,
    pill: { x: gx, y: barY + barH / 2 },
    dial: { x: gx, y: gy, r: r * 1.3 },
    hammer: {
      pivot: { x: Math.min(w - 22, gx + r * 1.55), y: gy - r * 0.45 },
      impact: { x: gx + r * 0.08, y: gy - r * 0.86 },
      length: r * 1.5,
    },
    chisel: main,
    buddies: [
      main,
      { x: Math.min(w - 30, gx + r + r * 0.36), y: gy + r * 0.92, size: r * 0.56 },
      { x: Math.max(26, gx - r * 0.98), y: gy + r * 1.08, size: r * 0.46 },
    ],
    floatText: { x: gx, y: gy - r * 1.18 },
    lamp: { x: w - 44, y: y + h * 0.28, r: 30 },
    window: { x: w * 0.27, y: y + h * 0.3, r: 34 },
    cat: { x: w - 34, y: y + h - 22, r: 30 },
  };
}
