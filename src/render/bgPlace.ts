/**
 * The place behind the bench: its rendered backdrop and front dressing (src/assets/place, made by
 * art/places_*.py), how they fit the stage, and what stands in for them until they arrive.
 */
import { type Ctx, type Geo, ao, clamp, makeCanvas, vGrad } from './bgPaint';
import { preloadSprites, sprite, spriteUrl } from './sprites';

export type AmbientKind = 'motes' | 'spray' | 'dust' | 'glints' | 'snow' | 'embers' | 'gold' | 'stars';

export interface PlaceLook {
  tier: number;
  ambient: AmbientKind;
  /** Sky-to-ground gradient used until the picture arrives, and when it never does. */
  fallback: [top: string, mid: string, ground: string];
  /** The clearing behind the rock, "r,g,b": art/places_lib.py LOOKS gives the pictures the same. */
  deep: string;
  /** Tint of the light pooled on the bench and of the Gold Fever wash, as "r,g,b". */
  light: string;
}

/** Index: tier - 1. */
export const PLACE_LOOKS: readonly PlaceLook[] = [
  { tier: 1, ambient: 'motes', fallback: ['#8a9560', '#4f7050', '#2c5a2a'], deep: '30,54,40', light: '255,214,140' },
  { tier: 2, ambient: 'spray', fallback: ['#5a7484', '#7c919c', '#3a4854'], deep: '36,49,62', light: '255,200,130' },
  { tier: 3, ambient: 'dust', fallback: ['#cfae94', '#9c5a50', '#8a4c38'], deep: '68,40,38', light: '255,214,160' },
  { tier: 4, ambient: 'glints', fallback: ['#12403e', '#1f5a54', '#1a463e'], deep: '24,48,43', light: '255,208,136' },
  { tier: 5, ambient: 'snow', fallback: ['#1c5560', '#2f7480', '#7a9ea2'], deep: '24,49,54', light: '196,240,236' },
  { tier: 6, ambient: 'embers', fallback: ['#2c343e', '#3c4650', '#2a2f36'], deep: '36,40,46', light: '255,158,84' },
  { tier: 7, ambient: 'gold', fallback: ['#1a4a38', '#28624a', '#1e4a3a'], deep: '24,45,36', light: '255,212,122' },
  { tier: 8, ambient: 'stars', fallback: ['#0c2a36', '#1c4c5a', '#234e5a'], deep: '22,43,49', light: '255,206,130' },
  { tier: 9, ambient: 'spray', fallback: ['#3a9c9c', '#1f6c78', '#356e64'], deep: '24,54,58', light: '196,255,232' },
];

/** The look of a place. One beyond the table borrows the last entry. */
export const placeLook = (tier: number): PlaceLook =>
  PLACE_LOOKS[clamp(Math.round(tier) || 1, 1, PLACE_LOOKS.length) - 1]!;

// ------------------------------------------------------------------ pictures

const backName = (tier: number): string => `place/${tier}-back`;
const frontName = (tier: number): string => `place/${tier}-front`;

interface Fetch {
  back: string;
  front: string;
  /** Whether the game ships this picture at all. */
  known: boolean;
  /** The first try is over for both pictures, whichever way it went. */
  settled: boolean;
  /** When that was, or when the fetch began, in ms. */
  since: number;
  /** It has been on screen: missing later means it was let go. */
  seen: boolean;
}

const fetches = new Map<number, Fetch>();
/** After a failed first try the quick retry gets this long before the workshop room steps in. */
const GRACE_MS = 2_600;
/** A picture that neither arrives nor fails holds the room back no longer than this. */
const PATIENCE_MS = 25_000;

const now = (): number => (typeof performance === 'undefined' ? 0 : performance.now());

function start(tier: number): Fetch {
  let f = fetches.get(tier);
  if (!f) {
    const back = backName(tier);
    f = { back, front: frontName(tier), known: !!spriteUrl(back), settled: false, since: now(), seen: false };
    fetches.set(tier, f);
    fetchArt(tier, f);
  } else if (f.known && f.settled) {
    if (sprite(f.back)) f.seen = true;
    else if (f.seen) {
      // it was here and has been let go to save memory: ask again, and wait for it as for a new one
      f.seen = false;
      f.settled = false;
      f.since = now();
      fetchArt(tier, f);
    }
  }
  return f;
}

function fetchArt(tier: number, f: Fetch): void {
  void preloadSprites(`place/${tier}-`).then(() => {
    f.settled = true;
    f.since = now();
  });
}

/** Starts the lazy load of a place and of the ones next to it. Cheap to call every frame. */
export function requestPlaceArt(tier: number): void {
  const own = start(tier);
  start(tier + 1);
  // the way back can wait until the place itself is here
  if (tier > 1 && own.settled) start(tier - 1);
}

/** Whether the back picture can be painted without a decode in the middle of a frame. */
export const placeArtReady = (tier: number): boolean => {
  const f = fetches.get(tier);
  return !!f && f.settled && sprite(f.back) !== null;
};

export const placeFrontReady = (tier: number): boolean => {
  const f = fetches.get(tier);
  return !!f && f.settled && sprite(f.front) !== null;
};

/** The picture does not exist or could not be fetched: the caller shows the workshop room instead. */
export function placeArtMissing(tier: number): boolean {
  const f = start(tier);
  if (!f.known) return true;
  if (sprite(f.back)) return false;
  return now() - f.since > (f.settled ? GRACE_MS : PATIENCE_MS);
}

// ----------------------------------------------------------------------- fit

const PIC_W = 780;
const PIC_H = 840;
const FRONT_H = 260;
/** The spot in every back picture that lies at the tap spot: it decides how the picture is placed. */
const MARK = { x: 172, y: 300, r: 95 };
/**
 * Where the landmark of each place stands in its back picture (art/places_*.py), and how far the light round it
 * reaches: in the gap between the round buttons and the rock, on the right in places 1 and 8. Index: tier - 1.
 */
export const SPOTS: readonly { x: number; y: number; r: number }[] = [
  { x: 607, y: 332, r: 68 }, // the mill wheel
  { x: 164, y: 240, r: 66 }, // the lighthouse lamp
  { x: 150, y: 330, r: 74 }, // the stone arch
  { x: 160, y: 262, r: 68 }, // the first lanterns
  { x: 140, y: 300, r: 78 }, // the frozen fall
  { x: 163, y: 226, r: 72 }, // the near gate of the bridge
  { x: 176, y: 280, r: 76 }, // the round door
  { x: 600, y: 248, r: 64 }, // the fallen star
  { x: 172, y: 276, r: 72 }, // the bell
];
/** The bench hides everything below this row. */
const BENCH_ROW = 585;
/** The awning: rail, foot of the seams between its scallops, and how much further they hang. */
const RAIL_ROW = 72;
const SEAM_ROW = 89.5;
const SCALLOP = 21;
const PANEL = PIC_W / 12;
/** Rows of the awning left in view under the HUD: its scallops at least, the rail too where that costs little. */
const AWNING_MOST = 60;
const AWNING_LEAST = 36;
const AWNING_PX = 30;

export interface PlaceFit {
  /** Screen px to the picture px, and where its top left corner goes. */
  k: number;
  x: number;
  y: number;
  /** How far the awning is lowered to hang from the HUD edge. */
  drop: number;
  /** The height on screen the far scenery is steadied at while it grows or drifts. */
  pin: number;
  /** Height of the awning's rail and of its lowest point. */
  rail: number;
  hem: number;
}

/**
 * Cover: the picture spans the shell (and nearly the stage's height), the ground runs under the
 * bench. Phones give the scenery only the strip between the header and the bench, so the picture
 * is raised or lowered until its landmark is at the tap spot, then gives way a third of the distance
 * to the bench line so that the horizon stays in sight.
 */
export function placeFit(g: Geo): PlaceFit {
  const wide = g.W > (g.bottom - g.top) * 1.6;
  // On the narrowest phones buttons and rock leave little of the landmark: a step closer lets it
  // stand further in. Any more would push the ground out of sight behind the bench.
  const near = 1 + 0.06 * clamp((360 - g.W) / 40, 0, 1);
  const k = (Math.max(g.W, 0.93 * (g.bottom - g.top)) / PIC_W) * 1.03 * near;
  // a little right of the tap spot, out from under the side buttons
  const aim = g.win.x + g.win.w / 2 + (wide ? 0 : g.r * 0.07);
  const x = clamp(aim - MARK.x * k, g.W - PIC_W * k, 0);
  const rows = clamp(AWNING_PX / k, AWNING_LEAST, AWNING_MOST);
  const hem = g.top + rows * k;
  const onMark = g.win.y + g.win.h / 2 - MARK.y * k;
  const onBench = g.backY - BENCH_ROW * k;
  const y = clamp(
    // never so high that the awning cuts the head off the landmark
    Math.max(onMark + (onBench - onMark) * 0.34, hem - (MARK.y - MARK.r * 0.86) * k),
    g.backY + 10 - PIC_H * k,
    hem - (SEAM_ROW + SCALLOP) * k,
  );
  const drop = hem - (y + (SEAM_ROW + SCALLOP) * k);
  return {
    k, x, y, drop,
    pin: y + MARK.y * k,
    rail: y + drop + RAIL_ROW * k,
    hem,
  };
}

/** The landmark of a place on screen. */
export function placeMark(f: Pick<PlaceFit, 'k' | 'x' | 'y'>, tier: number): { x: number; y: number; r: number } {
  const spot = SPOTS[clamp(Math.round(tier) || 1, 1, SPOTS.length) - 1]!;
  return { x: f.x + spot.x * f.k, y: f.y + spot.y * f.k, r: spot.r * f.k };
}

/** It stands on the right of the rock: what hangs on that side makes room. */
export const landmarkRight = (tier: number): boolean => (SPOTS[tier - 1]?.x ?? 0) > PIC_W / 2;

/** Outline of the hanging canvas, to lift it off the sky it was rendered against. */
function awningPath(ctx: Ctx, f: PlaceFit): void {
  const top = f.y + f.drop;
  const seam = top + SEAM_ROW * f.k;
  ctx.beginPath();
  ctx.moveTo(f.x, top);
  ctx.lineTo(f.x, seam);
  for (let i = 0; i < 12; i++) {
    ctx.ellipse(f.x + (i + 0.5) * PANEL * f.k, seam, (PANEL * f.k) / 2, SCALLOP * f.k, 0, Math.PI, 0, true);
  }
  ctx.lineTo(f.x + PIC_W * f.k, top);
  ctx.closePath();
}

// --------------------------------------------------------------------- paint

/** Until the picture arrives: the colours of the place, from sky to ground. */
export function paintPlaceFallback(ctx: Ctx, g: Geo, tier: number): void {
  const { deep, fallback: [top, mid, ground] } = placeLook(tier);
  ctx.fillStyle = vGrad(ctx, g.top, g.backY, [[0, top], [0.62, mid], [1, ground]]);
  ctx.fillRect(0, 0, g.W, g.H);
  // the deep clearing behind the rock, which the pictures bring along
  const R = g.r * 1.98;
  const p = ctx.createRadialGradient(g.cx, g.gy, g.r, g.cx, g.gy, R);
  p.addColorStop(0, `rgba(${deep},1)`);
  p.addColorStop(1, `rgba(${deep},0)`);
  ctx.fillStyle = p;
  ctx.fillRect(g.cx - R, g.gy - R, R * 2, R * 2);
}

/** Paint the backdrop into a baked room canvas. False when the picture is missing: caller paints the room. */
export function paintPlaceBack(ctx: Ctx, g: Geo, tier: number): boolean {
  const img = sprite(backName(tier));
  if (!img) return false;
  const f = placeFit(g);
  ctx.save();
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, f.x, f.y, PIC_W * f.k, PIC_H * f.k);
  ctx.restore();
  return true;
}

/** The shade the awning throws on what is behind it. `pad` px further out on each side. */
export function awningShade(ctx: Ctx, g: Geo, pad = 0): void {
  const f = placeFit(g);
  ao(ctx, -pad, f.hem - SCALLOP * f.k, g.W + pad * 2, 26 * g.s, 'top', 0.5);
}

/** The awning, lowered to the HUD edge, over whatever hangs behind it. */
export function paintPlaceAwning(ctx: Ctx, g: Geo, tier: number): void {
  const img = sprite(backName(tier));
  if (!img) return;
  const f = placeFit(g);
  awningShade(ctx, g);
  ctx.save();
  ctx.imageSmoothingQuality = 'high';
  awningPath(ctx, f);
  ctx.clip();
  const rows = Math.ceil(SEAM_ROW + SCALLOP + 2);
  ctx.drawImage(img, 0, 0, PIC_W, rows, f.x, f.y + f.drop, PIC_W * f.k, rows * f.k);
  ctx.restore();
}

const feet = new Map<string, number>();

/** The lowest row of a front picture with something on it: the pictures do not all stand on the same one. */
function footOf(name: string, img: HTMLImageElement): number {
  let foot = feet.get(name);
  if (foot !== undefined) return foot;
  foot = FRONT_H * 0.56;
  const [w, h] = [39, 130];
  const [c, ctx] = makeCanvas(w, h, 1);
  ctx.drawImage(img, 0, 0, w, h);
  try {
    const { data } = ctx.getImageData(0, 0, c.width, c.height);
    for (let y = h - 1; y >= 0; y--) {
      let solid = 0;
      for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3]! > 150) solid++;
      if (solid < 2) continue;
      foot = ((y + 1) / h) * FRONT_H;
      break;
    }
  } catch {
    // a browser that will not let the picture be read gets the usual row
  }
  feet.set(name, foot);
  return foot;
}

/** Plants and stones of the place, standing on the ends of the bench. */
export function paintPlaceFront(ctx: Ctx, g: Geo, tier: number): void {
  const img = sprite(frontName(tier));
  if (!img) return;
  const f = placeFit(g);
  // Each end by itself: on a wide shell they keep to a sensible size instead of growing with the view.
  const k = Math.min(f.k, 0.72 * g.s);
  const y = g.frontY + 2 * g.s - footOf(frontName(tier), img) * k;
  const half = PIC_W / 2;
  ctx.save();
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, half, FRONT_H, Math.max(f.x, -30 * k), y, half * k, FRONT_H * k);
  const right = Math.min(f.x + PIC_W * f.k, g.W + 30 * k);
  ctx.drawImage(img, half, 0, half, FRONT_H, right - half * k, y, half * k, FRONT_H * k);
  ctx.restore();
}
