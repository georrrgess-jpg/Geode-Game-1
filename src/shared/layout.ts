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
  /** The spot of the one buddy who stands at the rock. */
  buddies: Array<{ x: number; y: number; size: number }>;
  /** The two who came along: small, each on a little perch between the rock and the dishes. Whoever has no room is not here. */
  helpers: Array<{ x: number; y: number; size: number }>;
  /** The little wall shelf with what was won here: middle and upper edge of its board, and how large. Sideways there is none: it stands on the table. */
  trophy: { x: number; y: number; k: number } | null;
  /** Everything that hangs beside the rock (stage buttons, streak): shell px like the rest. */
  side: { chest: Box; dig: Box; nest: Box; streak: Box; vault: Box; /** Room for the nest only while a dish above it is away. */ tight: boolean };
  /** The small sign of what is special about the rock, over its right shoulder. */
  sign: { x: number; y: number; r: number };
  /** Anchor for rising grade and coin text. */
  floatText: Point;
  /** The reserved band for passing words and ribbons: never over the rock, hammer or meter. */
  news: { x: number; y: number; w: number; h: number };
  /** Hidden-secret hotspots (circles). */
  lamp: { x: number; y: number; r: number };
  window: { x: number; y: number; r: number };
  cat: { x: number; y: number; r: number };
}

export interface Box { x: number; y: number; w: number; h: number }

/** DOM overlay reservations inside the stage, in px from the stage top. */
export const BANNER_TOP = 6; // chest dish (left) and streak pill (right)
export const BANNER_HEIGHT = 48; // a dish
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
export const SIDE_WIDTH = 64; // dishes and streak pill each stay within this from an edge
/** How far above its centre a crowned rock reaches, in radii (the Epic art ends at 1.26). */
export const CROWN = 1.27;
/** The tallest Mythic crowns. The plate steps aside for those, so they only have to clear the header. */
export const PEAK = 1.5;
/** The jewel in the middle of the header hangs this far into the stage. */
const JEWEL = 4;
/** How far below its centre the rock, its stand and a strip of table reach, in radii. */
const ROOTED = 1.03;
/** The same when every pixel counts: just the foot of the rock and its shadow, and a slimmer band. */
const TIGHT_ROOTED = 0.92;
const TIGHT_NEWS = 42;
/** A dish and the air under it on a phone, and where there is no height to spare. */
const DISH = 48;
const DISH_TIGHT = 44;
const NEST = 50;
const PILL = { w: 52, h: 30 };
/** The brass base the lead stands on, down to the meter's frame. */
export const BASE = 9;
/** The little plate under a helper's feet. */
export const PERCH = 6;
/** The vault's key count hangs this far below its dish. */
export const KEY_TAIL = 17;
/** The news band along the top of the stage: every passing word and ribbon lives here. */
export const NEWS_TOP = 8;
export const NEWS_HEIGHT = 46;

/** A short landscape shell (styles.css uses the same limits). */
export const isShortWide = (width: number, height: number): boolean => width >= 500 && height <= 540;

/** What a notch takes of either side of the shell. The HUD measures it, as only the style sheet can ask for it. */
export const notch = { left: 0, right: 0 };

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
  // Overhead hangs the ribbon. It steps aside for every rock with a crown (hud.ts), so the plain stone
  // clears the ribbon, and the tallest crown the header.
  const clearTop = wide ? 4 : JEWEL + 4;
  let rooted = ROOTED;
  let newsH = NEWS_HEIGHT;
  // When height is what limits the rock (small phones, sideways ones), give up the empty air
  // below it and slim the news band. The crown is never given up: a great rock is seen whole.
  if ((barTop - 4 - clearTop) / (PEAK + rooted) < w * (wide ? 0.2 : 0.24)) {
    rooted = TIGHT_ROOTED;
    newsH = TIGHT_NEWS;
    barTop = h - barH - (wide ? 12 : 10);
  }
  const room = barTop - 4 - clearTop;
  // The rock is the star, with a clear strip on either side for the dishes and the hammer.
  const r = Math.max(wide ? 38 : 44, Math.min(w * (h > 360 ? 0.256 : 0.2465), 170, room / (PEAK + rooted)));
  const gx = w / 2;
  const slack = Math.max(0, room - (PEAK + rooted) * r);
  const gy = y + clearTop + PEAK * r + slack * 0.62;
  const barW = Math.min(w * 0.8, 350);
  const bar = { x: gx - barW / 2, y: y + barTop, w: barW, h: barH };
  // ---- beside the rock: what there is to do on the left, what you hold on the right
  const tight = h < 270;
  const dish = tight ? DISH_TIGHT : DISH;
  const step = dish + 7;
  const nest = tight ? DISH_TIGHT : NEST;
  const top = y + (tight ? 5 : 7);
  const at = (left: number, down: number, bw: number, bh = bw): Box => ({ x: left, y: down, w: bw, h: bh });
  const left = 6 + notch.left;
  const right = w - 6 - notch.right;
  const side = {
    chest: at(left, top, dish),
    dig: at(left, top + step, dish),
    // on a low stage it borrows the place of a dish that has nothing to say
    nest: at(left, top + step * (tight ? 1 : 2), nest),
    streak: at(right - PILL.w, y + BANNER_TOP + 3, PILL.w, PILL.h),
    vault: at(right - dish, y + BANNER_TOP + PILL.h + (tight ? 11 : 27), dish),
    tight,
  };
  // the lead stands at the left end of the bench, under the dishes and over the meter
  const under = side.nest.y + nest + 2;
  const foot = Math.min(gy + r * 1.06, bar.y - barH * 0.25 - BASE);
  const free = wide ? r * 0.75 : Math.min(foot - under, gx - r * 0.86 - 4);
  const size = clamp(free, 34, wide ? 72 : r * 0.75);
  const main = { x: wide ? gx - r * 1.45 : Math.max(8 + size * 0.5, gx - r * 1.57), y: foot, size };
  // The two who came along perch in the gaps beside the rock: over the lead on the left, and between the
  // vault and the hammer on the right. The widest rock reaches 1.1 radii to the left and 0.97 to the right, where its sign needs a little more.
  const helpers: Stage['helpers'] = [];
  const small = Math.min(r * 0.38, 44);
  if (wide) {
    // on the floor past the hammer: passing words use the other side
    helpers.push({ x: gx + r * 2.65, y: foot, size: small }, { x: gx + r * 2.65 + small * 1.5, y: foot, size: small });
  } else if (!tight) {
    const gaps = [
      { from: side.nest.x + nest, to: gx - r * 1.1, y: foot - size * 1.2 - PERCH },
      { from: gx + r * 1.09, to: side.vault.x, y: side.vault.y + dish + KEY_TAIL - PERCH },
    ];
    for (const g of gaps) if (g.to - g.from >= small * 0.7) helpers.push({ x: (g.from + g.to) / 2, y: g.y, size: small });
  }
  // The shelf hangs over the rock's left shoulder: under the words, beside the dishes, above the helper and the lead.
  let trophy: Stage['trophy'] = null;
  if (!wide) {
    const from = side.chest.x + dish + 3;
    const roof = y + NEWS_TOP + newsH + 2;
    // the rock slopes away here: the room is as wide as at the board's height
    const room = (board: number): number => {
      const up = Math.min(1, Math.max(0, (gy - board) / (r * PEAK)));
      return gx - r * 1.08 * Math.sqrt(1 - up * up) - from;
    };
    const lowest = Math.min(foot - size * 1.2, ...helpers.filter((f) => f.x < gx).map((f) => f.y - f.size * 1.15)) - 5;
    const k = Math.max(0.62, Math.min(1.1, room(Math.min(lowest, roof + 40)) / 44, (lowest - roof) / 42));
    const board = Math.max(roof + 42 * k, Math.min(lowest, gy - r * 0.72));
    trophy = { x: from + Math.max(22 * k, Math.min(room(board) / 2, 34)), y: board, k };
  }
  return {
    x, y, w, h,
    trophy,
    geode: { x: gx, y: gy, r },
    benchY: gy + r * 0.82,
    bar,
    dial: { x: gx, y: gy, r: r * 1.16 },
    hammer: {
      pivot: { x: Math.min(w - 22, gx + r * 1.42), y: gy - r * 0.25 },
      // the near shoulder of the rock: in plain sight, clear of the plate and of every button
      impact: { x: gx + r * 0.42, y: gy - r * 0.52 },
      length: r * 1.34,
    },
    chisel: main,
    buddies: [main],
    helpers,
    side,
    sign: { x: gx + r * 0.94, y: Math.max(gy - r * 0.86, wide ? 0 : y + NEWS_TOP + newsH + 17), r: 14 },
    floatText: { x: gx, y: Math.max(gy - r * 1.18, y + clearTop + 10) },
    news: wide
      ? { x: 12 + notch.left, y: y + h * 0.56, w: Math.min(w * 0.3, gx - r - 16 - notch.left) - 6, h: 58 } // (its frame is 4 wide)
      : { x: SIDE_WIDTH, y: y + NEWS_TOP, w: w - SIDE_WIDTH * 2, h: newsH },
    // the hidden spots flank the crown of the rock, clear of it and of the side buttons
    lamp: wide ? { x: w - 108, y: y + h * 0.28, r: 28 } : { x: w - 84, y: y + 40, r: 22 },
    window: wide ? { x: w * 0.27, y: y + h * 0.3, r: 34 } : { x: Math.max(80, w * 0.21), y: y + Math.max(Math.min(h * 0.24, 80), h * 0.22), r: 24 },
    // Where the meter reaches the corner, the cat peeks over its top instead of hiding behind it.
    cat: bar.x + bar.w > w - 70 ? { x: w - 30, y: bar.y - 30, r: 28 } : { x: w - 34, y: y + h - 22, r: 30 },
  };
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** Every resting thing on the bench by name: nothing here may lie on the rock, nor on another. */
export function stageRects(s: Stage): Record<string, Box> {
  const { geode, bar, side, chisel } = s;
  const wide = isShortWide(s.w, s.y + s.h);
  const ribbon = Math.min(180, s.w - SIDE_WIDTH * 2 - 8);
  // the hammer at rest: hammerSwing.ts keeps it in the strip right of the rock, below the vault
  const top = side.vault.y + side.vault.h + KEY_TAIL;
  const left = geode.x + geode.r * 0.94;
  return {
    rock: { x: geode.x - geode.r, y: geode.y - geode.r * 0.9, w: geode.r * 2, h: geode.r * 1.8 },
    meter: { ...bar },
    chest: { ...side.chest },
    dig: { ...side.dig },
    ...(side.tight ? {} : { nest: { ...side.nest } }),
    streak: { ...side.streak },
    vault: { x: side.vault.x, y: side.vault.y, w: side.vault.w, h: side.vault.h + KEY_TAIL },
    ribbon: { x: wide ? 76 : (s.w - ribbon) / 2, y: s.y + PLATE_TOP, w: ribbon, h: PLATE_HEIGHT },
    buddy: { x: chisel.x - chisel.size / 2, y: chisel.y - chisel.size, w: chisel.size, h: chisel.size },
    hammer: { x: left, y: top + 1, w: s.w - 4 - left, h: bar.y - 4 - top },
  };
}
