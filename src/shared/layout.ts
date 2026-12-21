import type { Layout, Point } from './types';

/**
 * FROZEN stage geometry. Canvas art and DOM overlays both position from this,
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
  /** Timing bar rectangle. */
  bar: { x: number; y: number; w: number; h: number };
  /** Centre of the DOM re-cut pill (covers the timing bar while an offer is up). */
  pill: Point;
  /** Re-cut radial dial. */
  dial: { x: number; y: number; r: number };
  /** Hammer: grip pivot, strike point on the geode, and overall length. */
  hammer: { pivot: Point; impact: Point; length: number };
  /** Perched auto-chisel: centre of its feet and its height. */
  chisel: { x: number; y: number; size: number };
  /** Anchor for rising grade and coin text. */
  floatText: Point;
  /** Hidden-secret hotspots (circles). */
  lamp: { x: number; y: number; r: number };
  window: { x: number; y: number; r: number };
  cat: { x: number; y: number; r: number };
}

/** DOM overlay reservations inside the stage, in px. */
export const RAIL_WIDTH = 64; // left column: Shelf / Shop / Prestige buttons
export const STAGE_CHIP_HEIGHT = 44; // top centre: tier chip; top right: streak badge

export function computeStage(l: Layout): Stage {
  const x = 0;
  const y = l.safeTop;
  const w = l.width;
  const h = Math.max(200, l.height - l.safeTop - l.safeBottom);
  const r = Math.max(48, Math.min(w * 0.25, h * 0.215, 140));
  const gx = w / 2;
  const gy = y + h * 0.5;
  const barW = Math.min(w * 0.76, 340);
  const barH = 22;
  const barY = Math.min(y + h - 56, gy + r + Math.max(20, h * 0.09));
  const bar = { x: gx - barW / 2, y: barY, w: barW, h: barH };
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
    chisel: { x: Math.max(30, gx - r - r * 0.36), y: gy + r * 0.82, size: r * 0.62 },
    floatText: { x: gx, y: gy - r * 1.18 },
    lamp: { x: w - 44, y: y + h * 0.2, r: 30 },
    window: { x: w * 0.3, y: y + h * 0.17, r: 34 },
    cat: { x: w - 36, y: y + h - 22, r: 30 },
  };
}
