/** A new place, seen once the journey there is over: its picture is hung in the hall, and its Titan passes by outside. */
import { getTier } from '../../data/catalog';
import { sprite } from '../../render/sprites';
import { titanFor } from '../../titan/data';
import { easeOutBack } from '../art';
import type { UiContext } from '../dom';
import { placeFacts } from '../placeFacts';
import { placeSky } from '../travel';
import { baked } from '../prizeStage';
import { clamp01, easeOut, RUG, spotIn, underneath, type BigScene, type Ctx } from './hall';

/** The picture is up. */
const HUNG = 0.42;
/** The one outside: seconds until it comes, to walk in, to stand and look, and to walk on. */
const WALK = { wait: 0.3, come: 0.8, look: 1.3, go: 0.8 };
/** How far below the top of the frame it looks out, as a share of the width. */
const EYE = 0.31;
/** Where the eyes are in `titan/head-<n>`, as shares of the picture. */
const EYES: ReadonlyArray<readonly [left: number, right: number, y: number]> = [
  [0.42, 0.61, 0.5], [0.38, 0.61, 0.39], [0.41, 0.625, 0.48], [0.39, 0.59, 0.49], [0.38, 0.61, 0.38], [0.35, 0.61, 0.37], [0.38, 0.6, 0.41], [0.36, 0.625, 0.465],
];

const mix = (a: string, b: string, k: number): string => {
  const at = (c: string, i: number): number => parseInt(c.slice(i, i + 2), 16);
  return `rgb(${[1, 3, 5].map((i) => Math.round(at(a, i) + (at(b, i) - at(a, i)) * k)).join(',')})`;
};

/** The Titan as one far shape in the haze of its sky, with a rim of light. The picture is cut at three edges: there it fades. */
const outline = (img: HTMLImageElement, place: number): HTMLCanvasElement => baked(`titan-haze-${place}`, 384, 384, (c) => {
  const flat = document.createElement('canvas');
  flat.width = flat.height = 384;
  const f = flat.getContext('2d')!;
  f.drawImage(img, 0, 0, 384, 384);
  f.globalCompositeOperation = 'source-in';
  const haze = f.createLinearGradient(0, 40, 0, 330);
  haze.addColorStop(0, mix(placeSky(place), '#2A1238', 0.62));
  haze.addColorStop(1, mix(placeSky(place), '#5A3A5C', 0.3));
  f.fillStyle = haze;
  f.fillRect(0, 0, 384, 384);
  // brow, jaw and crest show through the haze
  f.globalCompositeOperation = 'source-atop';
  f.globalAlpha = 0.35;
  f.drawImage(img, 0, 0, 384, 384);
  f.globalCompositeOperation = 'multiply';
  f.drawImage(img, 0, 0, 384, 384);
  // (multiply also paints beside the head: its own shape cuts that off again)
  f.globalAlpha = 1;
  f.globalCompositeOperation = 'destination-in';
  f.drawImage(img, 0, 0, 384, 384);
  c.shadowColor = '#FFF0C8';
  c.shadowBlur = 9;
  c.drawImage(flat, 0, 0);
  c.shadowColor = 'transparent';
  c.drawImage(flat, 0, 0);
  c.globalCompositeOperation = 'destination-in';
  for (const [x, y, stops] of [[384, 0, [0, 0.28, 0.72, 1]], [0, 384, [-1, 0, 0.7, 1]]] as const) {
    const g = c.createLinearGradient(0, 0, x, y);
    stops.forEach((at, i) => { if (at >= 0) g.addColorStop(at, i % 3 ? '#000' : 'transparent'); });
    c.fillStyle = g;
    c.fillRect(0, 0, 384, 384);
  }
});

/** Where the land begins in the picture, as a share of its height. */
const HORIZON = 0.47;

/** The sky of a place by day: its own colour, light at the horizon, and the sun behind the island. */
const heaven = (tier: number): HTMLCanvasElement => baked(`place-sky-${tier}`, 300, 354, (c) => {
  const sky = placeSky(tier);
  const g = c.createLinearGradient(0, 0, 0, 354 * (HORIZON + 0.06));
  g.addColorStop(0, mix(sky, '#1C3A74', 0.3));
  g.addColorStop(0.5, mix(sky, '#FFFFFF', 0.18));
  g.addColorStop(1, mix(sky, '#FFF6DC', 0.74));
  c.fillStyle = g;
  c.fillRect(0, 0, 300, 354);
  const sun = c.createRadialGradient(150, 150, 0, 150, 150, 170);
  sun.addColorStop(0, 'rgba(255,250,226,0.85)');
  sun.addColorStop(1, 'rgba(255,250,226,0)');
  c.fillStyle = sun;
  c.fillRect(0, 0, 300, 354);
});

/** The land of a place, its far edge a low hill. */
const land = (img: HTMLImageElement, tier: number): HTMLCanvasElement => baked(`place-land-${tier}`, 600, 400, (c) => {
  c.beginPath();
  c.ellipse(300, 420, 560, 408, 0, 0, Math.PI * 2);
  c.clip();
  // from above, as the islands are seen, and a little flatter: it goes away from the eye
  const s = 600 / img.naturalWidth;
  c.drawImage(img, 0, img.naturalHeight * 0.3, img.naturalWidth, 400 / (s * 0.72), 0, 0, 600, 400);
  const far = c.createLinearGradient(0, 0, 0, 170);
  far.addColorStop(0, 'rgba(255,244,214,0.6)');
  far.addColorStop(1, 'rgba(255,244,214,0)');
  c.fillStyle = far;
  c.fillRect(0, 0, 600, 170);
});

/** The frame, once for all places. */
const gilded = (): HTMLCanvasElement => baked('place-frame', 600, 708, (c) => {
  c.scale(2, 2);
  c.lineJoin = 'round';
  const ring = (inset: number, rad: number, wide: number, ink: string | CanvasGradient): void => {
    c.beginPath();
    c.roundRect(inset, inset, 300 - inset * 2, 354 - inset * 2, rad);
    c.lineWidth = wide;
    c.strokeStyle = ink;
    c.stroke();
  };
  const metal = (from: string, mid: string, to: string): CanvasGradient => {
    const g = c.createLinearGradient(0, 0, 300, 354);
    g.addColorStop(0, from);
    g.addColorStop(0.3, mid);
    g.addColorStop(0.52, from);
    g.addColorStop(1, to);
    return g;
  };
  ring(12, 24, 23, '#2A130C');
  ring(11, 25, 14, metal('#D8924A', '#9C5A2A', '#5C2F17'));
  ring(5.5, 29, 3, metal('#FFF0B4', '#FFC53F', '#A8620C'));
  ring(18.5, 18, 5, metal('#FFF0B4', '#FFC53F', '#A8620C'));
  ring(22, 15, 1.5, 'rgba(42,19,12,0.8)');
  // a stone set in every corner
  for (const [x, y, dark, main] of [[17, 17, '#0A4F52', '#2CC4B0'], [283, 17, '#7A0F20', '#E5324A'], [17, 337, '#7A0F20', '#E5324A'], [283, 337, '#0A4F52', '#2CC4B0']] as const) {
    const g = c.createRadialGradient(x - 3, y - 4, 1, x, y, 10);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.3, main);
    g.addColorStop(1, dark);
    c.beginPath();
    c.arc(x, y, 12, 0, Math.PI * 2);
    c.fillStyle = '#FFC53F';
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = '#2A130C';
    c.stroke();
    c.beginPath();
    c.arc(x, y, 8, 0, Math.PI * 2);
    c.fillStyle = g;
    c.fill();
  }
});

/** A framed view into a place, `w` wide, its foot at (0, 0). `k`: seconds since it was hung. */
function view(ctx: Ctx, tier: number, w: number, k: number, calm: boolean): void {
  const h = w * 1.18;
  const ground = sprite(`land/${tier}_ground`);
  const bank = sprite('land/cloud_bank');
  const map = sprite(`map/fly_${tier}`) ?? sprite(`map/${tier}`);
  ctx.save();
  ctx.translate(-w / 2, -h);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(w * 0.06, w * 0.06, w * 0.88, h - w * 0.12, w * 0.05);
  ctx.clip();
  // the view draws nearer, the front of it faster than the back
  const near = calm ? 0 : 1 - easeOut(k / 2.6);
  ctx.drawImage(heaven(tier), 0, 0, w, h);
  // the one who sleeps here goes by once, behind the island
  const titan = titanFor(tier) ? sprite(`titan/head-${tier}`) : null;
  const t = k - WALK.wait;
  const gone = t - WALK.come - WALK.look;
  if (titan && (calm || (t > 0 && gone < WALK.go))) {
    const come = calm ? 1 : easeOut(clamp01(t / WALK.come));
    const go = calm ? 0 : clamp01(gone / WALK.go) ** 2;
    const steps = Math.abs(Math.sin((come + go) * Math.PI * 3)) * w * 0.03;
    // it stands behind the island, and its eyes look over it
    const size = w * 0.54;
    const [left, right, high] = EYES[tier - 1]!;
    const x = w * (0.5 + (1 - come) * 1.2 - go * 1.2) - size / 2;
    const eyes = EYE * w - steps;
    const y = eyes - high * size;
    ctx.globalAlpha = 0.92;
    ctx.drawImage(outline(titan, tier), x, y, size, size);
    const lit = calm ? 1 : clamp01(t / 0.25) * (1 - clamp01(gone / 0.18));
    if (lit > 0) {
      for (const at of [left, right]) {
        ctx.globalAlpha = lit * 0.45;
        ctx.fillStyle = '#FFB52E';
        ctx.beginPath();
        ctx.arc(x + at * size, eyes, w * 0.037, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = lit;
        ctx.fillStyle = '#FFF0A0';
        ctx.beginPath();
        ctx.ellipse(x + at * size, eyes, w * 0.022, w * 0.016 * lit, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
  const drift = calm ? 0 : k * w * 0.006;
  const top = h * (HORIZON - near * 0.03);
  if (ground) {
    // cloud lies behind the hill
    if (bank) ctx.drawImage(bank, -w * 0.2 - drift, top - w * 0.17, w * 1.5, w * 1.5 * (bank.naturalHeight / bank.naturalWidth));
    const s = 1.12 - near * 0.1;
    ctx.drawImage(land(ground, tier), (w - w * s) / 2, top, w * s, w * s * (400 / 600));
  } else {
    ctx.fillStyle = mix(placeSky(tier), '#3A2412', 0.35);
    ctx.fillRect(0, top, w, h - top);
  }
  if (map) {
    const m = w * (0.86 - near * 0.16);
    const x = w / 2;
    const y = h * 0.6;
    // it stands on the land: one soft shadow, a little to the right, away from the light
    underneath(ctx, x + m * 0.05, y + m * 0.24, m * 0.56);
    ctx.drawImage(map, x - m / 2, y - m / 2, m, m);
  }
  ctx.restore();
  ctx.drawImage(gilded(), 0, 0, w, h);
  ctx.restore();
}

export function placeScene(ui: UiContext, tier: number, calm: boolean): BigScene {
  const t = getTier(tier);
  return {
    kicker: 'New place',
    title: t.place,
    lines: [],
    chips: placeFacts(ui.engine, tier),
    hue: t.accent,
    strikeAt: HUNG,
    art: ['hammer/shop_', ...(titanFor(tier) ? [`titan/head-${tier}`] : [])],
    warm: [`map/fly_${tier}`, `land/${tier}_ground`, 'land/cloud_bank'],
    prepare() {
      const titan = titanFor(tier) ? sprite(`titan/head-${tier}`) : null;
      const ground = sprite(`land/${tier}_ground`);
      heaven(tier);
      gilded();
      if (titan) outline(titan, tier);
      if (ground) land(ground, tier);
    },
    sounds: [[HUNG - 0.04, 'placeSeal']],
    paint(ctx, _time, w, h, seconds) {
      const s = spotIn(w, h);
      const age = calm ? 9 : seconds;
      const k = age - HUNG;
      const foot = Math.min(s.y + s.r * (RUG + 0.24), h - s.r * 0.16);
      // nail, cord and frame are all seen, however low the row is
      const cord = Math.min(s.r * 0.5, foot * 0.16);
      const wide = Math.min(s.r * 1.56, (foot - cord - 14) / 1.18);
      // it comes down on its cord and swings to rest
      const down = easeOutBack(clamp01(age / HUNG));
      const sway = k > 0 && !calm ? Math.exp(-3.2 * k) * Math.sin(k * 9) * 0.035 : 0;
      underneath(ctx, s.x, foot + s.r * 0.05, wide * 0.5, down);
      ctx.save();
      // from as high as the row has room for, never over its upper edge
      ctx.globalAlpha = clamp01(age / 0.14);
      ctx.translate(s.x, foot - wide * 1.18 - Math.max(0, Math.min(s.r * 1.4, foot - wide * 1.18 - cord - 12)) * (1 - down));
      ctx.rotate(sway);
      for (const ink of ['#2A130C', '#FFC53F'] as const) {
        ctx.strokeStyle = ink;
        ctx.lineWidth = ink === '#2A130C' ? 5 : 2;
        ctx.beginPath();
        ctx.moveTo(-wide * 0.3, 6);
        ctx.lineTo(0, -cord);
        ctx.lineTo(wide * 0.3, 6);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, -cord, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#FFC53F';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#2A130C';
      ctx.stroke();
      ctx.translate(0, wide * 1.18);
      view(ctx, tier, wide, Math.max(0, k), calm);
      ctx.restore();
    },
  };
}
