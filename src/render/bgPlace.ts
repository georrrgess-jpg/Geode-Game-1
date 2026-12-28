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
  /** Tint of the light pooled on the bench and of the Gold Fever wash, as "r,g,b". */
  light: string;
}

/** Index: tier - 1. */
export const PLACE_LOOKS: readonly PlaceLook[] = [
  { tier: 1, ambient: 'motes', fallback: ['#8fb7c4', '#e9bd8c', '#6f8a4a'], light: '255,222,150' },
  { tier: 2, ambient: 'spray', fallback: ['#3b6a80', '#d69a5c', '#34404c'], light: '255,184,92' },
  { tier: 3, ambient: 'dust', fallback: ['#7fb0b0', '#e09a5a', '#9a4c28'], light: '255,204,130' },
  { tier: 4, ambient: 'glints', fallback: ['#0d3a42', '#17616a', '#0c3038'], light: '150,236,222' },
  { tier: 5, ambient: 'snow', fallback: ['#a8d8ee', '#5c9cc0', '#2c5c7c'], light: '190,232,255' },
  { tier: 6, ambient: 'embers', fallback: ['#4a1c18', '#8c3a1c', '#1e1618'], light: '255,142,60' },
  { tier: 7, ambient: 'gold', fallback: ['#4c1420', '#8a3a28', '#38200f'], light: '255,212,112' },
  { tier: 8, ambient: 'stars', fallback: ['#10183a', '#1f4468', '#141c2c'], light: '130,222,255' },
  { tier: 9, ambient: 'spray', fallback: ['#2f9ad4', '#5fc4c8', '#efd29a'], light: '255,244,206' },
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
/** The landmark in the back picture. */
const MARK = { x: 172, y: 300, r: 95 };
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
  /** The landmark on screen. */
  mark: { x: number; y: number; r: number };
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
    mark: { x: x + MARK.x * k, y: y + MARK.y * k, r: MARK.r * k },
    rail: y + drop + RAIL_ROW * k,
    hem,
  };
}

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

/**
 * What makes the rock the clearest shape in front of each place, until the backdrops are painted for it: one
 * soft pool behind it, bright behind dark stone and deep behind pale stone, and the middle tone the rest of the
 * room is pulled towards. Index: tier - 1. `pool` is "r,g,b", `a` its strength at the heart.
 */
const CALM: ReadonlyArray<{ pool: string; a: number; mid: string; /** Radii it reaches, where the room must keep its own colour. */ reach?: number; /** A dark seam round the stone: its lit shoulder is as bright as the pool. */ seam?: number }> = [
  { pool: '30,42,36', a: 0.86, mid: '#7d8a70' },
  { pool: '30,34,44', a: 0.7, mid: '#6f6a66' },
  { pool: '38,32,36', a: 0.72, mid: '#85705a' },
  { pool: '122,92,176', a: 0.82, mid: '#2f5458', reach: 1.56, seam: 0.6 },
  { pool: '16,44,70', a: 0.84, mid: '#6d97ae' },
  { pool: '255,226,186', a: 0.94, mid: '#5e352a' },
  { pool: '34,14,18', a: 0.74, mid: '#6a3a30' },
  { pool: '58,104,170', a: 0.86, mid: '#2b3c5e', reach: 1.56, seam: 0.6 },
  { pool: '18,46,72', a: 0.8, mid: '#6fa9b4' },
];
/** The pool reaches this far, in rock radii: 190 px on a phone. */
const POOL_REACH = 1.98;
const FADE = 0.3;
const FLATTEN = 0.25;
const SHADE = 0.12;

/** Everything in the middle finer than about 6 px goes soft: a tenth of the picture, stretched back over it. */
function soften(ctx: Ctx, g: Geo, img: HTMLImageElement, f: PlaceFit): void {
  const [small, sc] = makeCanvas(Math.ceil((PIC_W * f.k) / 7), Math.ceil((PIC_H * f.k) / 7), 1);
  sc.imageSmoothingQuality = 'high';
  sc.drawImage(img, 0, 0, small.width, small.height);
  const reach = Math.max(g.r * 1.62, g.W * 0.5 - 60);
  const [soft, c] = makeCanvas(reach * 2, g.H, 0.5);
  c.imageSmoothingQuality = 'high';
  c.drawImage(small, f.x - g.cx + reach, f.y, PIC_W * f.k, PIC_H * f.k);
  c.globalCompositeOperation = 'destination-in';
  const mask = c.createLinearGradient(0, 0, reach * 2, 0);
  mask.addColorStop(0, 'rgba(0,0,0,0)');
  mask.addColorStop(0.17, 'rgba(0,0,0,1)');
  mask.addColorStop(0.83, 'rgba(0,0,0,1)');
  mask.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = mask;
  c.fillRect(0, 0, reach * 2, g.H);
  ctx.drawImage(soft, g.cx - reach, 0, reach * 2, g.H);
}

/** Less colour and less contrast all over, a little darker, then the pool behind the rock. */
function quieten(ctx: Ctx, g: Geo, tier: number): void {
  const look = CALM[clamp(Math.round(tier) || 1, 1, CALM.length) - 1]!;
  ctx.save();
  const all = (mode: GlobalCompositeOperation, alpha: number, fill: string): void => {
    ctx.globalCompositeOperation = mode;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = fill;
    ctx.fillRect(-40, -40, g.W + 80, g.H + 80);
  };
  all('saturation', FADE, '#808080');
  all('source-over', FLATTEN, look.mid);
  all('source-over', SHADE, '#1a0c08');
  ctx.globalAlpha = 1;
  const R = g.r * (look.reach ?? POOL_REACH);
  const p = ctx.createRadialGradient(g.cx, g.gy, g.r * 0.5, g.cx, g.gy, R);
  p.addColorStop(0, `rgba(${look.pool},${look.a})`);
  p.addColorStop(0.46, `rgba(${look.pool},${look.a * 0.9})`);
  p.addColorStop(0.74, `rgba(${look.pool},${look.a * 0.36})`);
  p.addColorStop(1, `rgba(${look.pool},0)`);
  ctx.fillStyle = p;
  ctx.fillRect(g.cx - R, g.gy - R, R * 2, R * 2);
  if (look.seam) {
    const end = g.r * 1.12;
    const q = ctx.createRadialGradient(g.cx, g.gy, g.r * 0.9, g.cx, g.gy, end);
    q.addColorStop(0, `rgba(10,6,24,${look.seam})`);
    q.addColorStop(0.55, `rgba(10,6,24,${look.seam * 0.7})`);
    q.addColorStop(1, 'rgba(10,6,24,0)');
    ctx.fillStyle = q;
    ctx.beginPath();
    ctx.arc(g.cx, g.gy, end, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Until the picture arrives: the colours of the place, from sky to ground. */
export function paintPlaceFallback(ctx: Ctx, g: Geo, tier: number): void {
  const [top, mid, ground] = placeLook(tier).fallback;
  ctx.fillStyle = vGrad(ctx, g.top, g.backY, [[0, top], [0.62, mid], [1, ground]]);
  ctx.fillRect(0, 0, g.W, g.H);
  quieten(ctx, g, tier);
}

/** Paint the backdrop into a baked room canvas. False when the picture is missing: caller paints the room. */
export function paintPlaceBack(ctx: Ctx, g: Geo, tier: number): boolean {
  const img = sprite(backName(tier));
  if (!img) return false;
  const f = placeFit(g);
  ctx.save();
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, f.x, f.y, PIC_W * f.k, PIC_H * f.k);
  soften(ctx, g, img, f);
  ctx.restore();
  quieten(ctx, g, tier);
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
