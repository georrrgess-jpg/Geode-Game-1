/**
 * The rendered geode pictures and the few things composed from them: the opened half tinted to
 * its find, the erupting cluster, the locked silhouette, broken chunks and soft light beams.
 */
import type { CrystalDef, Rarity } from '../shared/types';
import { TAU, type Ctx, type Pt, SpriteCache, css, makeCanvas, mixRgb, rgb, rng, tracePoly, traceSmooth } from './geodeUtil';
import { META } from './geodeMeta';
import { pairs } from './geodeShell';
import { PRISM, TONES } from './geodeRarity';
import { sprite } from './sprites';

/** The square every geode sprite covers, in radii around the geode centre. */
export const BOX_X = 1.3;
export const BOX_TOP = 1.55;
export const BOX_W = 2.6;
/** Source pixels per side. */
const SRC = 512;

export const shellName = (tier: number, rarity: Rarity, golden: boolean): string =>
  `geode/${tier}-${golden ? 'golden' : rarity.toLowerCase()}`;

const halves = new SpriteCache(10, 2_700_000);
const bursts = new SpriteCache(5, 1_400_000);
const misc = new SpriteCache(64, 1_800_000);
const tints = new SpriteCache(4, 1_100_000);
const shards = new SpriteCache(60, 560_000);

/** Draw a box-sized picture at radius r around the current origin. */
export function blit(ctx: Ctx, img: CanvasImageSource, r: number): void {
  ctx.drawImage(img, -BOX_X * r, -BOX_TOP * r, BOX_W * r, BOX_W * r);
}

/** Canvas side for a picture drawn at `px` device pixels per radius, never above the source. */
const side = (px: number): number => Math.min(SRC, Math.max(32, Math.ceil(BOX_W * px)));

/** Unit space (radii, origin at the geode centre) on a box canvas of `size` pixels. */
const unit = (c: Ctx, size: number): void => {
  const k = size / BOX_W;
  c.setTransform(k, 0, 0, k, BOX_X * k, BOX_TOP * k);
};

/** Paint over the whole canvas with a blend mode, then cut back to the picture's own shape. */
function cutBack(c: Ctx, img: HTMLImageElement, size: number): void {
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'destination-in';
  c.drawImage(img, 0, 0, size, size);
  c.globalCompositeOperation = 'source-over';
}

export interface HalfLook {
  tier: number;
  rarity: Rarity;
  golden: boolean;
  stars: number;
  crystal: CrystalDef;
  miss: boolean;
}

export const halfKey = (l: HalfLook, px: number): string =>
  `${l.tier}|${l.crystal.id}|${l.rarity}|${l.golden ? 1 : 0}|${l.stars >= 4 ? 1 : 0}|${l.miss ? 1 : 0}|${side(px)}`;

export const hasHalf = (l: HalfLook, px: number): boolean => halves.has(halfKey(l, px));

/** The left half, cut face turned to the right, its crystals coloured to match the find. */
export function halfSprite(l: HalfLook, px: number): HTMLCanvasElement | null {
  const img = sprite(`geode/${l.tier}-half`);
  const meta = META.half[String(l.tier)];
  if (!img || !meta) return null;
  const size = side(px);
  return halves.get(halfKey(l, px), size, size, (c) => {
    const face = pairs(meta.face);
    const cave = pairs(meta.cave);
    const [mx, my] = meta.mid as Pt;
    const path = (pts: Pt[]): void => {
      c.beginPath();
      traceSmooth(c, pts);
    };
    c.imageSmoothingQuality = 'high';
    c.drawImage(img, 0, 0, size, size);
    if (l.golden) {
      // Gild everything but the hollow.
      unit(c, size);
      for (const [mode, fill] of [['color', '#FFB300'], ['soft-light', '#FFE066']] as const) {
        c.globalCompositeOperation = mode;
        c.beginPath();
        c.rect(-BOX_X, -BOX_TOP, BOX_W, BOX_W);
        traceSmooth(c, cave);
        c.fillStyle = fill;
        c.fill('evenodd');
      }
      cutBack(c, img, size);
    }
    unit(c, size);
    const body = rgb(l.crystal.color);
    const pale = rgb(l.crystal.color2);
    // Pale finds keep some shadow between their points.
    const bright = (body[0] * 0.3 + body[1] * 0.55 + body[2] * 0.15) / 255;
    c.globalCompositeOperation = 'multiply';
    c.globalAlpha = Math.max(0, bright - 0.45) * 0.9;
    path(cave);
    c.fillStyle = '#9C90C0';
    c.fill();
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'color';
    path(cave);
    c.fillStyle = l.crystal.color;
    c.fill();
    c.globalCompositeOperation = 'overlay';
    c.globalAlpha = 0.6;
    path(cave);
    c.fill();
    // Inner agate takes a wash of the same colour.
    c.globalCompositeOperation = 'soft-light';
    c.globalAlpha = 0.75;
    path(face);
    c.fill();
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'lighter';
    const g = c.createRadialGradient(mx, my + 0.08, 0, mx, my, 0.55);
    const room = 1 - 0.85 * bright;
    g.addColorStop(0, css(pale, (l.miss ? 0.14 : 0.6) * room));
    g.addColorStop(0.55, css(body, (l.miss ? 0.06 : 0.22) * room));
    g.addColorStop(1, css(body, 0));
    path(cave);
    c.fillStyle = g;
    c.fill();
    c.globalCompositeOperation = 'source-over';
    // The stone wears its rarity on the rim of the cut.
    const ring = l.rarity !== 'COMMON' ? TONES[l.rarity].body : l.golden || l.stars >= 4 ? '#FFC52E' : null;
    if (ring) {
      path(face);
      for (const [w, col] of [[0.075, css(rgb(ring), 0.3)], [0.032, ring], [0.009, '#FFFFFF']] as const) {
        c.strokeStyle = col;
        c.lineWidth = w;
        c.stroke();
      }
    }
    if (l.miss) {
      c.globalCompositeOperation = 'source-atop';
      c.fillStyle = 'rgba(34,22,46,0.38)';
      c.fillRect(-BOX_X, -BOX_TOP, BOX_W, BOX_W);
      c.globalCompositeOperation = 'source-over';
    }
  });
}

/** Where the root of the rendered cluster sits, in radii below the box centre line. */
export const BURST_ROOT = 0.6;

const burstKey = (crystal: CrystalDef, px: number): string => `${crystal.id}|${side(px)}`;

/** The crystal fan that erupts from the break, coloured to the find (a prism when Mythic). */
export function burstSprite(crystal: CrystalDef, px: number): HTMLCanvasElement | null {
  const img = sprite('geode/burst');
  if (!img) return null;
  const size = side(px);
  return bursts.get(burstKey(crystal, px), size, size, (c) => {
    c.imageSmoothingQuality = 'high';
    c.drawImage(img, 0, 0, size, size);
    const mythic = crystal.rarity === 'MYTHIC';
    const g = c.createLinearGradient(mythic ? 0 : size * 0.5, mythic ? size * 0.5 : size * 0.8, mythic ? size : size * 0.5, mythic ? size * 0.5 : size * 0.15);
    if (mythic) PRISM.forEach(([col], i) => g.addColorStop(i / (PRISM.length - 1), col));
    else {
      g.addColorStop(0, crystal.color);
      g.addColorStop(0.65, crystal.color);
      g.addColorStop(1, css(mixRgb(rgb(crystal.color), rgb(crystal.color2), 0.7)));
    }
    for (const [mode, a] of [['color', 1], ['overlay', 0.55]] as const) {
      c.globalCompositeOperation = mode;
      c.globalAlpha = a;
      c.fillStyle = g;
      c.fillRect(0, 0, size, size);
    }
    c.globalAlpha = 1;
    cutBack(c, img, size);
  });
}

/** A not-yet-reached place: the stone as a dark violet shape with a lit edge. */
export function lockedSprite(tier: number, px: number): HTMLCanvasElement | null {
  const img = sprite(`geode/${tier}-common`);
  if (!img) return null;
  const size = side(px);
  return misc.get(`lock|${tier}|${size}`, size, size, (c) => {
    c.imageSmoothingQuality = 'high';
    c.drawImage(img, 0, 0, size, size);
    c.globalCompositeOperation = 'source-atop';
    const g = c.createLinearGradient(size * 0.2, size * 0.2, size * 0.8, size * 0.9);
    g.addColorStop(0, 'rgba(96,72,160,0.88)');
    g.addColorStop(0.5, 'rgba(46,32,88,0.93)');
    g.addColorStop(1, 'rgba(20,12,40,0.96)');
    c.fillStyle = g;
    c.fillRect(0, 0, size, size);
    c.globalCompositeOperation = 'source-over';
  });
}

/** A broken piece of this very stone, cut from its picture. Null until that has loaded. */
export function chunkSprite(tier: number, golden: boolean, index: number): HTMLCanvasElement | null {
  const name = shellName(tier, 'COMMON', golden);
  const img = sprite(name);
  if (!img) return null;
  const i = index % 6;
  return misc.get(`chunk|${name}|${i}`, 56, 56, (c) => {
    const r = rng(tier * 97 + i * 13 + 5);
    const pts: Pt[] = Array.from({ length: 7 }, (_, j) => {
      const a = (j / 7) * TAU;
      const d = 17 + r() * 10;
      return [28 + Math.cos(a) * d, 28 + Math.sin(a) * d * 0.85] as Pt;
    });
    c.save();
    c.beginPath();
    tracePoly(c, pts);
    c.clip();
    // A patch from the heart of the stone.
    const sx = SRC * (0.34 + (i % 3) * 0.12);
    const sy = SRC * (0.5 + ((i / 3) | 0) * 0.12);
    const cut = SRC * 0.18;
    c.drawImage(img, sx - cut / 2, sy - cut / 2, cut, cut, 0, 0, 56, 56);
    const g = c.createLinearGradient(8, 8, 48, 50);
    g.addColorStop(0, 'rgba(255,255,255,0.35)');
    g.addColorStop(0.45, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(20,8,36,0.55)');
    c.fillStyle = g;
    c.fillRect(0, 0, 56, 56);
    c.restore();
    c.beginPath();
    tracePoly(c, pts);
    c.strokeStyle = 'rgba(30,16,46,0.8)';
    c.lineWidth = 2;
    c.stroke();
  });
}

/** The stone's own picture washed for a special rock: scorched for volatile, two-coloured for twin. */
export function tintSprite(tier: number, rarity: Rarity, golden: boolean, kind: 'volatile' | 'twin', px: number): HTMLCanvasElement | null {
  const name = shellName(tier, rarity, golden);
  const img = sprite(name);
  if (!img) return null;
  const size = side(px);
  return tints.get(`${kind}|${name}|${size}`, size, size, (c) => {
    c.imageSmoothingQuality = 'high';
    c.drawImage(img, 0, 0, size, size);
    const g = c.createLinearGradient(size * 0.24, 0, size * 0.76, 0);
    if (kind === 'volatile') {
      g.addColorStop(0, '#7A1420');
      g.addColorStop(1, '#8A1A14');
    } else {
      g.addColorStop(0, '#00C8F0');
      g.addColorStop(0.42, '#1896F0');
      g.addColorStop(0.58, '#E01C9C');
      g.addColorStop(1, '#FF2E86');
    }
    c.fillStyle = g;
    for (const [mode, a] of kind === 'volatile' ? [['color', 0.7], ['multiply', 0.45]] as const : [['color', 0.85], ['soft-light', 0.8]] as const) {
      c.globalCompositeOperation = mode;
      c.globalAlpha = a;
      c.fillRect(0, 0, size, size);
    }
    c.globalAlpha = 1;
    cutBack(c, img, size);
  });
}

/** A soft fan of light rays, painted once per colour and spun by the caller. */
export function beamSprite(count: number, colors: readonly string[]): HTMLCanvasElement {
  return misc.get(`beam|${count}|${colors.join()}`, 256, 256, (c) => {
    const half = (Math.PI / count) * 0.4;
    c.translate(128, 128);
    for (let i = 0; i < count; i++) {
      const a = (i * TAU) / count;
      const len = 128 * (i % 2 ? 0.8 : 1);
      const col = rgb(colors[i % colors.length]!);
      const g = c.createRadialGradient(0, 0, 10, 0, 0, len);
      g.addColorStop(0, css(col, 0.95));
      g.addColorStop(0.55, css(col, 0.55));
      g.addColorStop(1, css(col, 0));
      c.fillStyle = g;
      for (const k of [1, 0.45]) {
        c.beginPath();
        c.moveTo(0, 0);
        c.arc(0, 0, len, a - half * k, a + half * k);
        c.fill();
      }
    }
  });
}

/** Different pieces the shell breaks into. */
export const SHARDS = 10;
const SHARD_PX = 96;

const shardKey = (tier: number, rarity: Rarity, golden: boolean, i: number): string => `${shellName(tier, rarity, golden)}|${i}`;

/** A chunk of this very shell: solid, faceted, with a thick broken side. Null until the stone has loaded. */
export function shardSprite(tier: number, rarity: Rarity, golden: boolean, i: number): HTMLCanvasElement | null {
  const img = sprite(shellName(tier, rarity, golden));
  if (!img) return null;
  return shards.get(shardKey(tier, rarity, golden, i), SHARD_PX, SHARD_PX, (c) => {
    const r = rng(tier * 131 + i * 29 + 3);
    const n = 7 + (i % 3);
    // jagged and uneven, some long and some squat, so it reads as broken rock and never as a token
    const squash = 0.62 + r() * 0.38;
    const turn = r() * TAU;
    const pts: Pt[] = Array.from({ length: n }, (_, j) => {
      const a = ((j + r() * 0.8) / n) * TAU;
      const d = j % 2 ? 20 + r() * 12 : 31 + r() * 12;
      const lx = Math.cos(a) * d;
      const ly = Math.sin(a) * d * squash;
      return [45 + lx * Math.cos(turn) - ly * Math.sin(turn), 43 + lx * Math.sin(turn) + ly * Math.cos(turn)] as Pt;
    });
    const trace = (list: Pt[]): void => {
      c.beginPath();
      tracePoly(c, list);
    };
    // the depth of the chunk, seen along its lower side
    for (let d = 10; d > 0; d -= 2) {
      trace(pts.map(([x, y]) => [x + d * 0.6, y + d] as Pt));
      c.fillStyle = d === 10 ? '#1c0d26' : d > 4 ? '#4a3242' : '#6b4c56';
      c.fill();
    }
    c.save();
    trace(pts);
    c.clip();
    // a patch from well inside the stone's silhouette
    const a = (i / SHARDS) * TAU;
    const sx = SRC * (0.5 + Math.cos(a) * 0.15);
    const sy = SRC * (0.6 + Math.sin(a) * 0.1);
    const cut = SRC * 0.22;
    c.drawImage(img, sx - cut / 2, sy - cut / 2, cut, cut, 0, 0, SHARD_PX, SHARD_PX);
    // broken faces round a peak: lit from the upper left
    const peak: Pt = [40 + r() * 10, 37 + r() * 10];
    for (let j = 0; j < n; j++) {
      const p = pts[j]!;
      const q = pts[(j + 1) % n]!;
      const mx = (p[0] + q[0]) / 2 - peak[0];
      const my = (p[1] + q[1]) / 2 - peak[1];
      const lit = -(mx + my) / (Math.hypot(mx, my) * 1.42 || 1);
      trace([peak, p, q]);
      c.fillStyle = lit > 0 ? `rgba(255,244,222,${(lit * 0.34).toFixed(2)})` : `rgba(24,8,34,${(-lit * 0.55).toFixed(2)})`;
      c.fill();
    }
    c.restore();
    trace(pts);
    c.strokeStyle = 'rgba(40,20,14,0.55)';
    c.lineWidth = 2;
    c.stroke();
    // the fresh break catches the light along its upper lip
    c.beginPath();
    for (let j = 0; j < n; j++) {
      const p = pts[j]!;
      const q = pts[(j + 1) % n]!;
      if ((p[0] + q[0]) / 2 + (p[1] + q[1]) / 2 > 84) continue;
      c.moveTo(p[0], p[1]);
      c.lineTo(q[0], q[1]);
    }
    c.strokeStyle = 'rgba(255,246,226,0.8)';
    c.lineWidth = 2;
    c.stroke();
  });
}

const warmths = new WeakMap<object, Array<HTMLCanvasElement | undefined>>();

/** The same stone in slightly cooler or warmer light: painted once for each picture of it. */
export function warmthOf(img: HTMLCanvasElement | HTMLImageElement, warmth: -1 | 1): HTMLCanvasElement {
  let pair = warmths.get(img);
  if (!pair) warmths.set(img, (pair = []));
  const at = warmth < 0 ? 0 : 1;
  const hit = pair[at];
  if (hit) return hit;
  const w = (img as HTMLImageElement).naturalWidth || img.width;
  const h = (img as HTMLImageElement).naturalHeight || img.height;
  const canvas = makeCanvas(w, h);
  const c = canvas.getContext('2d')!;
  c.drawImage(img, 0, 0, w, h);
  c.globalCompositeOperation = 'soft-light';
  c.globalAlpha = 0.34;
  c.fillStyle = warmth < 0 ? '#2F8CFF' : '#FF8A1E';
  c.fillRect(0, 0, w, h);
  c.globalAlpha = 1;
  // the wash stays inside the stone
  c.globalCompositeOperation = 'destination-in';
  c.drawImage(img, 0, 0, w, h);
  return (pair[at] = canvas);
}
