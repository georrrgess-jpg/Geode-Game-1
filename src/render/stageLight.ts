/**
 * What holds the rock and what lights it: a jeweller's cradle whose front rim overlaps the foot of the
 * stone, a pool of lamp light on the bench that answers a rare find, dust in the beam, and the warm and
 * cool sides painted onto the stone itself. Every picture is painted once while nothing is breaking.
 */
import { SPAWN_TIME } from '../game/balance';
import type { Stage } from '../shared/layout';
import type { Rarity, RenderView } from '../shared/types';
import { IdleBaker } from './fxGold';
import { glowSprite, puffSprite } from './fxSprites';
import { fire } from './lightSheet';
import { SpriteCache, clamp, dprOf, reducedMotion, type Ctx } from './geodeUtil';
import { addLayer, stageTaken } from './layers';

/** Dark, base, light. */
type Three = readonly [string, string, string];

interface Setting {
  velvet: Three;
  metal: Three;
  gem: string;
  /** The cool light of the place on the shaded side of the stone, "r,g,b". */
  cool: string;
}

const BRASS: Three = ['#5a2e06', '#d1911f', '#ffe08a'];
const BRONZE: Three = ['#3a1a08', '#b0682a', '#ffc98a'];
const SILVER: Three = ['#33475a', '#93acc2', '#f2fbff'];

/** One setting for each place, picked to stand off its ground. Index: tier - 1. */
const SETTINGS: readonly Setting[] = [
  { velvet: ['#4a0a16', '#b4213a', '#ff7f86'], metal: BRASS, gem: '#37dccb', cool: '150,226,255' },
  { velvet: ['#0b1f4c', '#2352ae', '#7fb2ff'], metal: BRASS, gem: '#ff9d2e', cool: '128,200,255' },
  { velvet: ['#033638', '#0c8178', '#62e6d2'], metal: BRONZE, gem: '#ff6b45', cool: '140,236,226' },
  { velvet: ['#4a0a16', '#ae2440', '#ff8794'], metal: BRASS, gem: '#ffd046', cool: '110,240,226' },
  { velvet: ['#4e0c14', '#c02d3c', '#ff8f8a'], metal: SILVER, gem: '#62d4ff', cool: '190,236,255' },
  { velvet: ['#04302c', '#0c7a62', '#5ee6b2'], metal: BRONZE, gem: '#ff7a24', cool: '255,150,86' },
  { velvet: ['#0b1f4c', '#2447a8', '#86abff'], metal: BRASS, gem: '#ff4d5e', cool: '255,214,128' },
  { velvet: ['#460b1c', '#a92248', '#ff86a0'], metal: SILVER, gem: '#6fe0ff', cool: '130,222,255' },
  { velvet: ['#6a1c0c', '#de5c38', '#ffb795'], metal: BRASS, gem: '#2fe0d0', cool: '128,240,240' },
];

const settingOf = (tier: number): Setting => SETTINGS[clamp(Math.round(tier) || 1, 1, SETTINGS.length) - 1]!;

// ------------------------------------------------------------------ the cradle

/** The part of the stage the cradle pictures cover, in radii round the middle of the rock. */
const X0 = -1.3;
const Y0 = 0.4;
const WIDE = 2.6;
const TALL = 0.86;
/** The rim: an ellipse just under the widest part of the stone's foot. */
const RIM = { y: 0.698, x: 0.85, h: 0.13 };
const FOOT = { y: 0.965, x: 0.52, h: 0.052 };

const rgbOf = (hex: string): string => {
  const n = parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
};

/** Polished metal seen from the front: lit from the left, a cooler reflection on the far right. */
function sheen(c: Ctx, m: Three, x0: number, x1: number): CanvasGradient {
  const g = c.createLinearGradient(x0, 0, x1, 0);
  for (const [at, col] of [
    [0, m[0]], [0.1, m[1]], [0.2, m[2]], [0.27, '#fffbe8'], [0.35, m[2]], [0.52, m[1]], [0.78, m[0]], [0.92, m[1]], [1, m[0]],
  ] as const) g.addColorStop(at, col);
  return g;
}

/** The same metal on something round and upright. */
function rod(c: Ctx, m: Three, x: number, half: number): CanvasGradient {
  const g = c.createLinearGradient(x - half, 0, x + half, 0);
  for (const [at, col] of [[0, m[0]], [0.13, m[1]], [0.3, m[2]], [0.42, '#fffbe8'], [0.56, m[2]], [0.8, m[1]], [1, m[0]]] as const) {
    g.addColorStop(at, col);
  }
  return g;
}

/** A soft dark or bright oval. */
function oval(c: Ctx, x: number, y: number, rx: number, ry: number, rgb: string, a: number): void {
  c.save();
  c.translate(x, y);
  c.scale(1, ry / rx);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, `rgba(${rgb},${a})`);
  g.addColorStop(0.5, `rgba(${rgb},${a * 0.55})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g;
  c.fillRect(-rx, -rx, rx * 2, rx * 2);
  c.restore();
}

/** Tufted velvet along the inside of the rim, from angle a to b: a row of plump puffs, small at the sides. */
function cushion(c: Ctx, v: Three, a: number, b: number): void {
  const n = 9;
  const y0 = RIM.y - 0.03;
  c.lineCap = 'butt';
  c.beginPath();
  c.ellipse(0, y0 + 0.01, 0.78, 0.118, 0, a, b);
  c.lineWidth = 0.15;
  c.strokeStyle = v[0];
  c.stroke();
  // from both ends to the middle, so the nearest puff lies on top
  for (let j = 0; j < n; j++) {
    const i = j % 2 ? n - 1 - (j >> 1) : j >> 1;
    const t = a + ((b - a) * (i + 0.5)) / n;
    const x = Math.cos(t) * 0.775;
    const y = y0 + Math.sin(t) * 0.112;
    const face = Math.abs(Math.sin(t));
    const rx = 0.06 + 0.095 * face;
    const ry = 0.066 + 0.01 * face;
    const g = c.createRadialGradient(x - rx * 0.3, y - ry * 0.62, 0, x, y, rx * 1.12);
    g.addColorStop(0, v[2]);
    g.addColorStop(0.42, v[1]);
    g.addColorStop(1, v[0]);
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    c.fillStyle = g;
    c.fill();
    c.lineWidth = 0.008;
    c.strokeStyle = `rgba(${rgbOf(v[0])},0.8)`;
    c.stroke();
    // the sheen velvet has along its crest
    c.beginPath();
    c.ellipse(x - rx * 0.1, y - ry * 0.2, rx * 0.62, ry * 0.62, 0, Math.PI * 1.15, Math.PI * 1.75);
    c.lineWidth = 0.014;
    c.lineCap = 'round';
    c.strokeStyle = 'rgba(255,255,255,0.5)';
    c.stroke();
  }
}

/** The rolled brass rim along part of its ellipse. */
function rim(c: Ctx, m: Three, a: number, b: number): void {
  const at = (dy: number, w: number, style: string | CanvasGradient, p = a, q = b): void => {
    c.beginPath();
    c.ellipse(0, RIM.y + dy, RIM.x, RIM.h, 0, p, q);
    c.lineWidth = w;
    c.strokeStyle = style;
    c.stroke();
  };
  c.lineCap = 'round';
  at(0.006, 0.112, '#2a1204');
  at(0.004, 0.09, m[0]);
  at(-0.006, 0.07, sheen(c, m, -RIM.x, RIM.x));
  c.globalAlpha = 0.45;
  at(0.02, 0.014, m[0]);
  c.globalAlpha = 0.85;
  at(-0.026, 0.014, m[2]);
  c.globalAlpha = 1;
}

/** One claw of the setting: grown from the rim at (x, y), its rounded tip folded over the stone. */
function claw(c: Ctx, m: Three, x: number, y: number, tx: number, ty: number, w: number): void {
  const lean = Math.sign(x) || 1;
  const path = (dx: number, dy: number, k: number): void => {
    const h = w * k;
    c.beginPath();
    c.moveTo(x - h + dx, y + dy);
    c.quadraticCurveTo(x - h * 0.7 + lean * 0.045 + dx, (y + ty) / 2 + dy, tx - h * 0.62 + dx, ty + dy);
    c.arc(tx + dx, ty + dy, h * 0.66, Math.PI, 0);
    c.quadraticCurveTo(x + h * 0.7 + lean * 0.045 + dx, (y + ty) / 2 + dy, x + h + dx, y + dy);
    c.closePath();
  };
  // its shadow on the stone
  path(0.022, 0.016, 1.12);
  c.fillStyle = 'rgba(24,8,4,0.42)';
  c.fill();
  path(0, 0, 1);
  c.fillStyle = rod(c, m, (x + tx) / 2, w * 0.95);
  c.fill();
  c.lineWidth = 0.014;
  c.strokeStyle = '#2a1204';
  c.stroke();
  // the bead at the tip
  const g = c.createRadialGradient(tx - w * 0.25, ty - w * 0.3, 0, tx, ty, w * 0.8);
  g.addColorStop(0, '#fffdf0');
  g.addColorStop(0.35, m[2]);
  g.addColorStop(1, m[1]);
  c.beginPath();
  c.arc(tx, ty, w * 0.72, 0, Math.PI * 2);
  c.fillStyle = g;
  c.fill();
  c.stroke();
}

function jewel(c: Ctx, m: Three, color: string, x: number, y: number, r: number): void {
  c.beginPath();
  c.ellipse(x, y, r * 1.42, r * 1.24, 0, 0, Math.PI * 2);
  c.fillStyle = sheen(c, m, x - r * 1.4, x + r * 1.4);
  c.fill();
  c.lineWidth = 0.012;
  c.strokeStyle = '#2a1204';
  c.stroke();
  const g = c.createRadialGradient(x - r * 0.3, y - r * 0.4, 0, x, y, r);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.3, color);
  g.addColorStop(1, `rgba(${rgbOf(color)},0.55)`);
  c.beginPath();
  c.ellipse(x, y, r, r * 0.84, 0, 0, Math.PI * 2);
  c.fillStyle = '#1c0a06';
  c.fill();
  c.fillStyle = g;
  c.fill();
}

/** Shadows on the bench, the hollow of the cushion and the far side of the rim. */
function paintBack(c: Ctx, s: Setting): void {
  oval(c, 0.05, 1.03, 1.24, 0.2, '18,8,4', 0.62);
  oval(c, 0.02, 1.045, 0.68, 0.085, '8,3,2', 0.9);
  rim(c, s.metal, Math.PI, Math.PI * 2);
  c.beginPath();
  c.ellipse(0, RIM.y, RIM.x - 0.02, RIM.h - 0.006, 0, 0, Math.PI * 2);
  const g = c.createRadialGradient(0, RIM.y + 0.03, 0.1, 0, RIM.y, RIM.x);
  g.addColorStop(0, '#140407');
  g.addColorStop(0.7, s.velvet[0]);
  g.addColorStop(1, s.velvet[1]);
  c.fillStyle = g;
  c.fill();
  cushion(c, s.velvet, Math.PI, Math.PI * 2);
}

/** The near side: cushion, rim, fluted bowl, claws and jewels. */
function paintFront(c: Ctx, s: Setting): void {
  const m = s.metal;
  // the stone presses its shade into the cushion
  oval(c, 0.02, 0.73, 0.74, 0.11, '20,6,6', 0.7);
  cushion(c, s.velvet, 0, Math.PI);
  const bowl = (): void => {
    c.beginPath();
    c.ellipse(0, RIM.y, RIM.x, RIM.h, 0, 0, Math.PI);
    c.bezierCurveTo(-0.8, 0.87, -0.62, 0.945, -FOOT.x, FOOT.y);
    c.ellipse(0, FOOT.y, FOOT.x, FOOT.h, 0, Math.PI, 0, true);
    c.bezierCurveTo(0.62, 0.945, 0.8, 0.87, RIM.x, RIM.y);
    c.closePath();
  };
  bowl();
  c.fillStyle = sheen(c, m, -RIM.x, RIM.x);
  c.fill();
  c.save();
  c.clip();
  // flutes that gather toward the foot
  for (let i = -8; i <= 8; i++) {
    const a = (i / 9) * Math.PI * 0.5;
    const x = Math.sin(a);
    const y = Math.cos(a);
    for (const [d, w, col] of [[0, 0.022, `rgba(${rgbOf(m[0])},0.85)`], [0.018, 0.012, `rgba(${rgbOf(m[2])},0.8)`]] as const) {
      c.beginPath();
      c.moveTo(x * RIM.x + d, RIM.y + y * RIM.h);
      c.quadraticCurveTo(x * 0.74 + d, 0.92 + y * 0.05, x * FOOT.x + d, FOOT.y + y * FOOT.h);
      c.lineWidth = w;
      c.strokeStyle = col;
      c.stroke();
    }
  }
  const low = c.createLinearGradient(0, 0.83, 0, 1.03);
  low.addColorStop(0, 'rgba(30,10,2,0.5)');
  low.addColorStop(0.35, 'rgba(30,10,2,0)');
  low.addColorStop(0.7, 'rgba(30,10,2,0.1)');
  low.addColorStop(1, 'rgba(30,10,2,0.7)');
  c.fillStyle = low;
  c.fillRect(-1, 0.7, 2, 0.4);
  c.restore();
  bowl();
  c.lineWidth = 0.02;
  c.strokeStyle = '#2a1204';
  c.stroke();
  rim(c, m, 0, Math.PI);
  // the lamp caught on the near left of the rim
  c.lineCap = 'round';
  c.beginPath();
  c.ellipse(0, RIM.y - 0.014, RIM.x, RIM.h, 0, Math.PI * 0.62, Math.PI * 0.84);
  c.lineWidth = 0.022;
  c.strokeStyle = 'rgba(255,255,244,0.95)';
  c.stroke();
  for (const k of [-1, 1]) {
    claw(c, m, k * 0.8, 0.765, k * 0.755, 0.51, 0.066);
    claw(c, m, k * 0.45, 0.835, k * 0.425, 0.625, 0.07);
    jewel(c, m, s.gem, k * 0.235, RIM.y + RIM.h * 0.962, 0.034);
    jewel(c, m, s.gem, k * 0.64, RIM.y + RIM.h * 0.66, 0.03);
  }
  jewel(c, m, s.gem, 0, RIM.y + RIM.h + 0.004, 0.056);
}

const seats = new SpriteCache(4, 1_600_000);

function seatPart(tier: number, r: number, dpr: number, front: boolean): HTMLCanvasElement {
  const k = r * dpr;
  const w = Math.ceil(WIDE * k);
  const h = Math.ceil(TALL * k);
  return seats.get(`${tier}|${w}|${front ? 1 : 0}`, w, h, (c) => {
    c.setTransform(k, 0, 0, k, -X0 * k, -Y0 * k);
    (front ? paintFront : paintBack)(c, settingOf(tier));
  });
}

// ------------------------------------------------------------------ the light

const WARM = '#FFC678';
const POOL: Record<Rarity, string> = { COMMON: WARM, RARE: '#3FA8FF', EPIC: '#C060FF', MYTHIC: '#FF5A3C' };
const GOLD_POOL = '#FFC21E';
const PUFF = '#F6E2C0';

/** The place whose cradle is on show: it changes with the rock, never under a waiting one. */
let tier = 0;
let rockId = NaN;
let landed = 9;
let poolColor = WARM;
let clock = 0;
const glints: Array<HTMLCanvasElement | undefined> = [];

/** The light that runs over the stone: a soft band with a crisp one beside it, 0 white and 1 gold. */
export function glintSprite(gold: boolean): HTMLCanvasElement {
  let img = glints[gold ? 1 : 0];
  if (img) return img;
  glints[gold ? 1 : 0] = img = document.createElement('canvas');
  img.width = 128;
  img.height = 4;
  const c = img.getContext('2d');
  if (!c) return img;
  const rgb = gold ? '255,232,146' : '255,250,232';
  const g = c.createLinearGradient(0, 0, 128, 0);
  for (const [at, a] of [[0, 0], [0.16, 0.12], [0.36, 0.72], [0.46, 0.8], [0.6, 0.12], [0.68, 0.06], [0.74, 0.6], [0.8, 0.06], [1, 0]] as const) {
    g.addColorStop(at, `rgba(${rgb},${a})`);
  }
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 4);
  return img;
}

/** Everything a landing shows, painted while the first rocks wait. */
const baker = new IdleBaker([
  () => (glowSprite(WARM), puffSprite(PUFF), glintSprite(false), true),
  () => (glowSprite(POOL.RARE), glowSprite(POOL.EPIC), true),
  () => (glowSprite(POOL.MYTHIC), glowSprite(GOLD_POOL), glintSprite(true), true),
]);

/** How far the cradle gives under a landing or a blow, in radii. */
const give = (view: RenderView): number => {
  if (reducedMotion()) return 0;
  const hit = view.hitAge ?? 9;
  const a = landed > 0 && landed < 0.5 ? Math.exp(-landed * 11) * Math.cos(landed * 26) : 0;
  const b = hit < 0.4 ? Math.exp(-hit * 13) * Math.cos(hit * 30) * 0.8 : 0;
  return (a + b) * 0.022;
};

// ------------------------------------------------------------------ the room's brightness

const room = { from: 1, to: 1, at: 0, ms: 0 };

/** How bright the room is now: 1 is normal. */
export const roomLevel = (): number => {
  const k = room.ms <= 0 ? 1 : clamp(room.at / room.ms, 0, 1);
  return room.from + (room.to - room.from) * k * k * (3 - 2 * k);
};

/**
 * Takes the lights in the room down or up while the rock, its cradle and the crystal keep theirs: 1 is
 * normal, 0.45 what an Epic asks for. The next rock always brings the light back.
 */
export function dim(level: number, ms: number): void {
  room.from = roomLevel();
  room.to = clamp(level, 0, 1);
  room.at = 0;
  // a fade of under a fifth of a second is a flicker
  room.ms = Math.max(200, ms);
}

// the two pictures on show, kept at hand so that a frame looks nothing up
const shown = { tier: 0, r: 0, dpr: 0, back: null as HTMLCanvasElement | null, front: null as HTMLCanvasElement | null };

function seat(ctx: Ctx, view: RenderView, stage: Stage, front: boolean): void {
  const { x, y, r } = stage.geode;
  const dpr = dprOf(ctx);
  if (shown.tier !== tier || shown.r !== r || shown.dpr !== dpr) {
    shown.tier = tier;
    shown.r = r;
    shown.dpr = dpr;
    shown.back = seatPart(tier, r, dpr, false);
    shown.front = seatPart(tier, r, dpr, true);
  }
  const img = (front ? shown.front : shown.back)!;
  ctx.drawImage(img, x + X0 * r, y + (Y0 + (front ? give(view) : 0)) * r, WIDE * r, TALL * r);
}

/** The near side of the cradle, over the foot of the waiting stone. Once it breaks the halves lie on top. */
export function drawSeatFront(ctx: Ctx, view: RenderView, stage: Stage): void {
  if (!tier || view.split || view.recut) return;
  seat(ctx, view, stage, true);
  // the puff the stone presses out of the cushion
  if (landed > 0 && landed < 0.42 && !reducedMotion()) {
    const { x, y, r } = stage.geode;
    const k = landed / 0.42;
    const out = 1 - (1 - k) * (1 - k);
    const img = puffSprite(PUFF);
    const size = r * (0.2 + 0.34 * out);
    const before = ctx.globalAlpha;
    ctx.globalAlpha = before * 0.6 * (1 - k);
    for (let i = -1; i <= 1; i += 2) {
      ctx.drawImage(img, x + i * r * (0.62 + 0.42 * out) - size / 2, y + r * (0.84 - 0.1 * out) - size / 2, size, size);
    }
    ctx.globalAlpha = before;
  }
}

addLayer({
  update(dt, view) {
    clock += dt;
    landed += dt;
    room.at += dt * 1000;
    const g = view.geode;
    if (g.id !== rockId) {
      if (room.to !== 1) dim(1, 260);
      rockId = g.id;
      tier = g.tier;
      landed = -SPAWN_TIME * 0.5;
      poolColor = g.isGolden ? GOLD_POOL : POOL[g.rarity];
    }
    baker.tick(view.phase === 'IDLE' && !view.split && landed > 0.3);
  },

  drawBack(ctx, view, stage) {
    if (!tier || stageTaken(view)) return;
    const { x, y, r } = stage.geode;
    const level = roomLevel();
    if (level < 0.995) {
      const before = ctx.globalAlpha;
      ctx.globalAlpha = before * (1 - level);
      ctx.fillStyle = '#120704';
      ctx.fillRect(-24, stage.y - 24, stage.w + 48, stage.h + 48);
      ctx.globalAlpha = before;
    }
    const waiting = !view.split && !view.recut;
    if (waiting) {
      const calm = reducedMotion();
      // a rare find colours the pool of lamp light as it lands, then the lamp's own warmth returns
      const fresh = clamp(1 - (landed - 0.1) / 0.6, 0, 1) * (landed > 0 ? 1 : 0);
      const color = fresh > 0 ? poolColor : WARM;
      const breath = calm ? 0.5 : 0.5 + 0.5 * Math.sin(clock * 1.5);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = color === WARM ? 0.34 + breath * 0.16 : 0.4 + fresh * 0.6;
      // (under a hot streak the fire's own light on the bench takes its place: see fxAura.ts)
      if (color === WARM) ctx.globalAlpha *= 1 - fire.light;
      const wide = r * (2 + fresh * 0.4);
      if (ctx.globalAlpha > 0.01) ctx.drawImage(glowSprite(color), x - r * 0.12 - wide, y + r * 0.3, wide * 2, r * 1.1);
      ctx.restore();
    }
    seat(ctx, view, stage, false);
    if (!waiting) seat(ctx, view, stage, true);
  },
});

// ------------------------------------------------------------------ the lit stone

type Picture = HTMLImageElement | HTMLCanvasElement;

/**
 * How much of the stage's light goes over the stone. The renders bring their own key light, rim and shade; at full
 * strength the lamp's warm wash on top of that turns ice and iron grey.
 */
const STAGE_LIGHT = 0.34;

const lit = new SpriteCache(8, 1_000_000);
const litSince = new Map<string, number>();
let edge: HTMLCanvasElement | null = null;

/**
 * The outline of the stone along one side: its shape with the same shape, moved, cut out of it. Made at
 * half size, which costs a quarter and leaves the light with a soft edge.
 */
function sideLight(c: Ctx, img: Picture, w: number, h: number, dx: number, dy: number, rgb: string, a: number): void {
  edge ??= document.createElement('canvas');
  const ew = (edge.width = Math.ceil(w / 2));
  const eh = (edge.height = Math.ceil(h / 2));
  const e = edge.getContext('2d');
  if (!e) return;
  e.drawImage(img, 0, 0, ew, eh);
  e.globalCompositeOperation = 'destination-out';
  e.drawImage(img, dx / 2, dy / 2, ew, eh);
  e.globalCompositeOperation = 'source-in';
  e.fillStyle = `rgb(${rgb})`;
  e.fillRect(0, 0, ew, eh);
  c.globalCompositeOperation = 'screen';
  c.globalAlpha = a;
  c.drawImage(edge, 0, 0, w, h);
  c.globalAlpha = 1;
}

function paintLit(c: Ctx, img: Picture, w: number, h: number, mirror: boolean, s: Setting): void {
  c.drawImage(img, 0, 0, w, h);
  const k = w / 2.6;
  const way = mirror ? -1 : 1;
  const light = (mode: GlobalCompositeOperation, x: number, y: number, r: number, rgb: string, a: number): void => {
    const cx = w / 2 + way * x * k;
    const cy = (1.55 + y) * k;
    const g = c.createRadialGradient(cx, cy, 0, cx, cy, r * k);
    g.addColorStop(0, `rgba(${rgb},${a})`);
    g.addColorStop(0.5, `rgba(${rgb},${a * 0.5})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    c.globalCompositeOperation = mode;
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  };
  // the lamp on the upper left, shade gathering low on the right, the cushion's colour from below
  light('soft-light', -0.42, -0.5, 1.25, '255,222,146', 0.8);
  light('screen', -0.5, -0.5, 0.7, '255,196,110', 0.24);
  light('multiply', 0.5, 0.72, 1.15, '70,44,84', 0.62);
  light('multiply', 0, 1.12, 0.72, '56,22,30', 0.8);
  light('screen', 0, 0.98, 0.5, rgbOf(s.velvet[1]), 0.42);
  for (const [d, a] of [[0.066, 0.36], [0.03, 0.42]] as const) {
    sideLight(c, img, w, h, -way * k * d, k * d * 0.35, s.cool, a);
    sideLight(c, img, w, h, way * k * d * 0.7, k * d * 0.9, '255,190,96', a * 0.62);
  }
  c.globalCompositeOperation = 'destination-in';
  c.drawImage(img, 0, 0, w, h);
  // laid over the plain stone for good: a frame then paints one picture instead of two
  c.fillStyle = `rgba(0,0,0,${STAGE_LIGHT})`;
  c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = 'destination-over';
  c.drawImage(img, 0, 0, w, h);
  c.globalCompositeOperation = 'source-over';
}

/**
 * The stone's picture (`still`, known by `name`) with the light of the stage on it, or null until that has been painted. It is only
 * painted while a rock waits; `mix` then brings it up over the plain picture, as if the lamp had found it.
 */
export function litShell(name: string, still: () => Picture, place: number, mirror: boolean, waiting: boolean, time: number): { img: HTMLCanvasElement; mix: number } | null {
  const key = `${name}|${place}|${mirror ? 1 : 0}`;
  const ready = lit.has(key);
  if (!ready && !waiting) return null;
  const img = ready ? null : still();
  const w = img ? (img as HTMLImageElement).naturalWidth || img.width : 0;
  const h = img ? (img as HTMLImageElement).naturalHeight || img.height : 0;
  if (img) litSince.set(key, time);
  found.img = lit.get(key, w, h, (c) => paintLit(c, img!, w, h, mirror, settingOf(place)));
  const age = time - (litSince.get(key) ?? 0);
  found.mix = age < 0 || age > 0.35 ? 1 : age / 0.35;
  return found;
}

const found = { img: null as unknown as HTMLCanvasElement, mix: 1 };
