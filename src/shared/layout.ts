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
  /** The reserved band for passing words and ribbons: never over the rock, hammer or meter. */
  news: { x: number; y: number; w: number; h: number };
  /** Hidden-secret hotspots (circles). */
  lamp: { x: number; y: number; r: number };
  window: { x: number; y: number; r: number };
  cat: { x: number; y: number; r: number };
}

/** DOM overlay reservations inside the stage, in px from the stage top. */
export const BANNER_TOP = 6; // chest button (left), vault button and streak (right)
export const BANNER_HEIGHT = 44; // the round part of those buttons
/** The place plate: a slim ribbon hung in the middle. The HUD sizes the real one from these. */
export const PLATE_TOP = 6;
export const PLATE_HEIGHT = 26;
/** The rim drawn round the plate, outside its height. */
export const PLATE_RIM = 3;
/** The plate, rim and all, ends here: the crown of the rock starts below it. */
export const PLATE_FOOT = PLATE_TOP + PLATE_HEIGHT + PLATE_RIM;
// The slot under the banner is for passing news only: goals live in the header, so it reserves no space.
export const GOAL_TOP = 54;
export const GOAL_HEIGHT = 30; // toasts, centred, max width min(260, w - 100)
export const SIDE_WIDTH = 68; // chest button and streak badge each stay within this from an edge
/** How far above its centre a crowned rock reaches, in radii (the Epic art ends at 1.26). */
export const CROWN = 1.27;
/** The tallest Mythic crowns. The plate steps aside for those, so they only have to clear the header. */
export const PEAK = 1.5;
/** The jewel in the middle of the header hangs this far into the stage. */
const JEWEL = 9;
/** How far below its centre the rock, its stand and a strip of table reach, in radii. */
const ROOTED = 1.1;
/** The same when every pixel counts: just the foot of the rock and its shadow, and a slimmer band. */
const TIGHT_ROOTED = 0.92;
const TIGHT_NEWS = 42;
/** The news band along the top of the stage: every passing word and ribbon lives here. */
export const NEWS_TOP = 2;
export const NEWS_HEIGHT = 46;

/** A short landscape shell (styles.css uses the same limits). */
export const isShortWide = (width: number, height: number): boolean => width >= 500 && height <= 540;

export function computeStage(l: Layout): Stage {
  const x = 0;
  const y = l.safeTop;
  const w = l.width;
  const wide = isShortWide(l.width, l.height);
  // A sideways phone can leave less than 200px: lay out what is there, or the meter hides under the dock.
  const h = Math.max(wide ? 140 : 200, l.height - l.safeTop - l.safeBottom);
  const barH = h < 240 ? 22 : h < 300 ? 26 : 30;
  // the meter sits at the foot of the stage, so the table and the rock get everything above it
  let barTop = h - barH - (wide ? 12 : h < 240 ? 12 : 17);
  // Overhead there is the place plate, which a crown always clears. Short and wide hangs the
  // plate beside the rock, so there the tallest crown only has to clear the header.
  const clearTop = wide ? 4 : PLATE_FOOT + 1;
  const crown = wide ? PEAK : CROWN;
  let rooted = ROOTED;
  let newsH = NEWS_HEIGHT;
  // When height is what limits the rock (small phones, sideways ones), give up the empty air
  // below it and slim the news band. The crown is never given up: a great rock is seen whole.
  if ((barTop - 4 - clearTop) / (CROWN + ROOTED) < w * (wide ? 0.2 : 0.27)) {
    rooted = TIGHT_ROOTED;
    newsH = TIGHT_NEWS;
    barTop = h - barH - (wide ? 12 : 10);
  }
  const room = barTop - 4 - clearTop;
  // The rock is the star: as big as the width, or the height between the plate and the meter, allows.
  const r = Math.max(wide ? 38 : 44, Math.min(
    w * 0.315, 170, room / (crown + rooted), wide ? Infinity : (barTop - 4 - JEWEL) / (PEAK + rooted),
  ));
  const gx = w / 2;
  const slack = Math.max(0, room - (crown + rooted) * r);
  const gy = y + clearTop + crown * r + slack * 0.62;
  const barW = Math.min(w * 0.8, 350);
  const bar = { x: gx - barW / 2, y: y + barTop, w: barW, h: barH };
  const size = r * 0.56;
  const main = { x: Math.max(size * 0.5, gx - r * 1.32), y: gy + r * 0.86, size };
  return {
    x, y, w, h,
    geode: { x: gx, y: gy, r },
    benchY: gy + r * 0.82,
    bar,
    dial: { x: gx, y: gy, r: r * 1.16 },
    hammer: {
      pivot: { x: Math.min(w - 22, gx + r * 1.5), y: gy - r * 0.25 },
      // the near shoulder of the rock: in plain sight, clear of the plate and of every button
      impact: { x: gx + r * 0.42, y: gy - r * 0.52 },
      length: r * 1.34,
    },
    chisel: main,
    buddies: [
      main,
      { x: Math.min(w - r * 0.24, gx + r * 1.3), y: gy + r * 0.95, size: r * 0.46 },
      { x: Math.max(24, gx - r * 0.86), y: Math.min(gy + r * 1.04, bar.y - 2), size: r * 0.38 },
    ],
    floatText: { x: gx, y: Math.max(gy - r * 1.18, y + clearTop + 10) },
    news: wide
      ? { x: 6, y: y + h * 0.56, w: Math.min(w * 0.3, gx - r - 16), h: 58 }
      : { x: SIDE_WIDTH, y: y + NEWS_TOP, w: w - SIDE_WIDTH * 2, h: newsH },
    // the hidden spots flank the crown of the rock, clear of it and of the side buttons
    lamp: wide ? { x: w - 108, y: y + h * 0.28, r: 28 } : { x: w - 88, y: y + Math.min(h * 0.26, 84), r: 26 },
    window: wide ? { x: w * 0.27, y: y + h * 0.3, r: 34 } : { x: Math.max(78, w * 0.21), y: y + Math.min(h * 0.27, 92), r: 24 },
    // Where the meter reaches the corner, the cat peeks over its top instead of hiding behind it.
    cat: bar.x + bar.w > w - 70 ? { x: w - 30, y: bar.y - 30, r: 28 } : { x: w - 34, y: y + h - 22, r: 30 },
  };
}
