/**
 * Every place has a life of its own behind the bench: its landmark moves (the mill wheel, the lighthouse beam),
 * and now and then somebody comes by at the edge. It answers the player too: a Perfect sends a gust through it,
 * a great find throws all of it up. Each thing is a small picture painted together with the scene; a frame only
 * moves them. Positions `[x, y]` are px of the backdrop (780 x 840), where art/places_*.py put the things.
 */
import { type Ctx, type Geo, circle, clamp, glow, ink, leaf, oval, poly, sparkle } from './bgPaint';
import { type Sprite, put, sprite } from './bgSprite';
import { sprite as picture } from './sprites';
import { splitHold } from './fxReveal';
import { addLayer } from './layers';

const frac = (v: number): number => v - Math.floor(v);
const TAU = Math.PI * 2;
/** Repeatable noise, 0..1, without allocating. */
const noise = (a: number, b: number): number => frac(Math.sin(a * 127.1 + b * 311.7) * 43758.5453);
const ease = (k: number): number => k * k * (3 - 2 * k);

/** How the far scenery lies on the stage: screen px to a picture px, and its top left corner. */
export interface FarFit { k: number; x: number; y: number }

/** How a gust carries what it picks up. Distances are in rock radii, sizes in px. */
interface Fly {
  reach: number;
  rise: number;
  fall: number;
  flutter: number;
  size: number;
  life: number;
  /** Turns a second. */
  spin?: number;
  /** Thin things that flash as they tumble. */
  flip?: boolean;
  /** All one way across the sky: sand on the wind, falling stars. */
  across?: boolean;
  light?: boolean;
}

interface Sign {
  /** Between the far scenery and the bench. `dx`, `dy` is how far that scenery has drifted. */
  draw(ctx: Ctx, t: number, A: number, dx: number, dy: number): void;
  /** Something larger that a blow sets off, `age` seconds after it. `big` for a great find. */
  event?(ctx: Ctx, age: number, A: number, big: boolean): void;
  a: Sprite;
  b: Sprite;
  fly: Fly;
}

type Maker = (g: Geo, f: FarFit, dpr: number) => Sign;

// ------------------------------------------------------------------ small pictures

const halo = (rgb: string, a = 1): Sprite => sprite(64, 64, 32, 32, 1, (c) => glow(c, 0, 0, 32, rgb, a));

/** A long soft bank: mist, or sand on the wind. */
const bank = (rgb: string, w: number, h: number, a: number): Sprite => sprite(w, h, w / 2, h / 2, 1, (c) => {
  c.scale(1, h / w);
  glow(c, 0, 0, w / 2, rgb, a);
  glow(c, -w * 0.18, 0, w * 0.3, rgb, a * 0.5);
  glow(c, w * 0.2, 0, w * 0.26, rgb, a * 0.5);
});

const seed = (rgb: string, core: number, dpr: number): Sprite => sprite(32, 32, 16, 16, dpr, (c) => {
  glow(c, 0, 0, 16, rgb, 0.85);
  circle(c, 0, 0, core);
  c.fillStyle = `rgba(${rgb},1)`;
  c.fill();
  circle(c, -core * 0.25, -core * 0.3, core * 0.5);
  c.fillStyle = 'rgba(255,255,255,0.85)';
  c.fill();
});

const at = (ctx: Ctx, sp: Sprite, x: number, y: number, size: number, alpha: number): void => {
  if (alpha <= 0.01) return;
  ctx.globalAlpha = Math.min(1, alpha);
  put(ctx, sp, x, y, size / sp.w);
};

/** The same, turned about its anchor and squeezed sideways. */
function turned(ctx: Ctx, sp: Sprite, x: number, y: number, k: number, angle: number, squeeze: number, alpha: number): void {
  if (alpha <= 0.01) return;
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(k * squeeze, k);
  ctx.drawImage(sp.c, -sp.ax, -sp.ay, sp.w, sp.h);
  ctx.restore();
}

const gull = (up: boolean, dpr: number): Sprite => sprite(44, 24, 22, 13, dpr, (c) => {
  const tip = up ? -9 : 5;
  c.beginPath();
  c.moveTo(-19, tip);
  c.quadraticCurveTo(-10, up ? -8 : -5, 0, -1);
  c.quadraticCurveTo(10, up ? -8 : -5, 19, tip);
  c.quadraticCurveTo(9, up ? -2 : 0, 3, 3);
  c.quadraticCurveTo(0, 5, -3, 3);
  c.quadraticCurveTo(-9, up ? -2 : 0, -19, tip);
  c.closePath();
  c.fillStyle = '#ffffff';
  c.fill();
  ink(c, 1.1, 'rgba(60,74,96,0.7)');
  for (const d of [-1, 1]) {
    c.beginPath();
    c.moveTo(19 * d, tip);
    c.lineTo(13 * d, tip * 0.55 - 1.4);
    ink(c, 2.4, '#5b6880');
  }
});

// ------------------------------------------------------------------ what they have in common

/** Somebody comes by this often, in seconds, the first time soon after the player arrives. */
const VISIT = 40;
/** How far along a visit of `len` seconds is, 0..1, or -1 while nobody is there. */
const visit = (t: number, len: number, every = VISIT): number => {
  const q = ((t + every - 8) % every) / len;
  return q < 1 ? q : -1;
};

/** The middle of the strip of sky between the canopy and the rock, where a bird may cross. Null when there is none. */
function skyLane(g: Geo, f: FarFit): number | null {
  const hem = Math.max(g.top, f.y + 110 * f.k);
  const crown = g.gy - g.r * 1.04;
  return crown - hem > 14 * g.s ? hem + (crown - hem) * 0.55 : null;
}

/** One bird crosses over the rock: a few beats, then a long glide. */
function flyBy(ctx: Ctx, g: Geo, f: FarFit, up: Sprite, down: Sprite, t: number, A: number, size: number): void {
  const q = visit(t, 11);
  const y = skyLane(g, f);
  if (q < 0 || y === null) return;
  const beat = frac(t * 0.3) < 0.4 && frac(t * 3.1) < 0.5;
  const x = q * (g.W + 60 * g.s) - 30 * g.s;
  at(ctx, beat ? up : down, x, y + Math.sin(q * 9) * 3 * g.s, size * g.s, A * 0.92);
}

/** A light that breathes: [x, y, size]. */
type Glow = readonly [x: number, y: number, size: number];
function breathe(
  ctx: Ctx, f: FarFit, dx: number, dy: number, sp: Sprite, list: readonly Glow[], t: number, A: number, pace: number, low: number, high: number,
): void {
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < list.length; i++) {
    const [x, y, size] = list[i]!;
    const p = 0.5 + 0.5 * Math.sin(t * pace - i * 1.3);
    at(ctx, sp, f.x + dx + x * f.k, f.y + dy + y * f.k, size * f.k * (0.95 + p * 0.15), A * (low + (high - low) * p));
  }
  ctx.globalCompositeOperation = 'source-over';
}

const tinted = (up: boolean, dpr: number, tone: string): Sprite => {
  const sp = gull(up, dpr);
  const c = sp.c.getContext('2d')!;
  c.globalCompositeOperation = 'multiply';
  c.fillStyle = tone;
  c.fillRect(-sp.ax, -sp.ay, sp.w, sp.h);
  c.globalCompositeOperation = 'destination-in';
  put(c, gull(up, dpr), 0, 0, 1);
  return sp;
};

// ------------------------------------------------------------------ the nine places

/** The mill by the river: its wheel turns, smoke from the chimney, a dragonfly looks in at the reeds. */
const river: Maker = (g, f, dpr) => {
  const s = g.s;
  const puff = halo('255,232,206', 0.8);
  const fly = (up: boolean): Sprite => sprite(52, 40, 26, 24, dpr, (c) => {
    for (const [x, back] of [[4, 0], [-1, 1]] as const) {
      const a = up ? -1.2 - back * 0.6 : -0.42 - back * 2.2;
      oval(c, x + Math.cos(a) * 9, -2 + Math.sin(a) * 9, 10, 3.4, a);
      c.fillStyle = 'rgba(226,250,255,0.78)';
      c.fill();
      ink(c, 0.9, 'rgba(38,120,140,0.7)');
    }
    for (let i = 6; i >= 0; i--) {
      circle(c, -2 - i * 3.1, i * 0.55, 2.1 - i * 0.14);
      c.fillStyle = i % 2 ? '#0fa3b8' : '#38e0d2';
      c.fill();
    }
    oval(c, 3, -0.6, 4.6, 3.4, 0.1);
    c.fillStyle = '#17b4c4';
    c.fill();
    ink(c, 1, 'rgba(8,60,80,0.8)');
    circle(c, 8.4, -0.6, 2.9);
    c.fillStyle = '#ff7a4a';
    c.fill();
    ink(c, 1, 'rgba(8,60,80,0.8)');
  });
  const up = fly(true);
  const down = fly(false);
  const drop = seed('255,240,206', 3.4, dpr);
  return {
    a: sprite(24, 24, 12, 12, dpr, (c) => leaf(c, -9, 0, 18, 0, '#ffb2cb', 1.1)),
    b: sprite(24, 24, 12, 12, dpr, (c) => leaf(c, -9, 0, 18, 0, '#a5e35c', 1.1)),
    fly: { reach: 2.1, rise: 1.7, fall: 0.7, flutter: 16, size: 19, life: 1.9, spin: 0.9 },
    draw(ctx, t, A, dx, dy) {
      const X = f.x + dx;
      const Y = f.y + dy;
      for (let i = 0; i < 2; i++) {
        const q = frac(t * 0.07 + i / 2);
        at(ctx, puff, X + (547 - q * 34 + Math.sin(q * 6 + i) * 4) * f.k, Y + (192 - q * 44) * f.k, (20 + q * 38) * f.k,
          A * Math.sin(q * Math.PI) * 0.42);
      }
      const wheel = picture('place/1-life');
      if (wheel) {
        ctx.globalAlpha = A;
        ctx.save();
        ctx.translate(X + 607 * f.k, Y + 332.5 * f.k);
        ctx.scale(1, 0.99);
        ctx.rotate(-t * 0.42);
        const w = 131.6 * f.k;
        ctx.drawImage(wheel, -w / 2, -w / 2, w, w);
        ctx.restore();
      }
      // drops that leave the wheel on its way up
      for (let i = 0; i < 3; i++) {
        const q = frac(t * 0.75 + i / 3);
        at(ctx, drop, X + (559 - q * 12 + i * 4) * f.k, Y + (344 + q * q * 40) * f.k, 9 * f.k, A * Math.sin(q * Math.PI) * 0.8);
      }
      const q = visit(t, 12);
      if (q < 0) return;
      // in from the left edge, three stops over the reeds, and out again the way it came
      const leg = q * 5;
      const n = Math.min(4, Math.floor(leg));
      const e = ease(Math.min(1, (leg - n) * 2.6));
      const [x0, y0] = STOPS[n]!;
      const [x1, y1] = STOPS[n + 1]!;
      const x = X + (x0 + (x1 - x0) * e) * f.k;
      const y = Y + (y0 + (y1 - y0) * e) * f.k + Math.sin(t * 3.7) * 2.5 * s;
      const face = n < 3 ? 1 : -1;
      turned(ctx, frac(t * 13) < 0.5 ? up : down, x, y, 0.8 * s, Math.sin(e * Math.PI) * 0.16 * face, face, A);
    },
  };
};
const STOPS = [[-60, 360], [70, 330], [128, 420], [150, 350], [60, 300], [-60, 250]] as const;

/** The basalt coast: every eight seconds the lighthouse swings its beam round, and a gull glides by. */
const coast: Maker = (g, f, dpr) => {
  const beam = sprite(230, 110, 0, 55, 1, (c) => {
    const grad = c.createLinearGradient(0, 0, 228, 0);
    grad.addColorStop(0, 'rgba(255,246,200,0.75)');
    grad.addColorStop(0.35, 'rgba(255,232,160,0.34)');
    grad.addColorStop(1, 'rgba(255,220,140,0)');
    c.fillStyle = grad;
    for (const w of [1, 0.7, 0.42]) {
      c.globalAlpha = 0.5;
      poly(c, [[0, -4 * w], [228, -52 * w], [228, 52 * w], [0, 4 * w]]);
      c.fill();
    }
  });
  const flash = halo('255,232,176');
  const up = gull(true, dpr);
  const down = gull(false, dpr);
  return {
    a: seed('255,250,240', 4.2, dpr),
    b: seed('214,236,246', 3.2, dpr),
    fly: { reach: 1.9, rise: 1.9, fall: 2.2, flutter: 3, size: 17, life: 1.35 },
    draw(ctx, t, A, dx, dy) {
      const lx = f.x + dx + 164 * f.k;
      const ly = f.y + dy + 236 * f.k;
      const q = frac(t / 8) * 2.6;
      ctx.globalCompositeOperation = 'lighter';
      let near = 0;
      if (q < 1) {
        const c = -Math.cos(q * Math.PI);
        near = Math.max(0, 1 - Math.abs(c) * 2.2);
        // it swings from the sea on the left past the player to the sky on the right
        turned(ctx, beam, lx, ly, f.k * 1.5, c > 0 ? -0.22 : 0.06, c, A * Math.sin(q * Math.PI) * 0.7);
      }
      at(ctx, flash, lx, ly, (70 + near * 150) * f.k, A * (0.5 + near * 0.5));
      ctx.globalCompositeOperation = 'source-over';
      flyBy(ctx, g, f, up, down, t, A, 30);
    },
  };
};

/** The canyon: two lanterns swing under the hanging bridge, dust turns in the light, a hawk glides over. */
const desert: Maker = (g, f, dpr) => {
  const s = g.s;
  const streak = bank('255,232,204', 72, 7, 1);
  const lampGlow = halo('255,206,120');
  const lamp = sprite(20, 40, 10, 0, dpr, (c) => {
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(0, 16);
    ink(c, 1.4, '#6b3c20');
    c.beginPath();
    c.roundRect(-6, 18, 12, 15, 3.5);
    c.fillStyle = '#ffd98a';
    c.fill();
    ink(c, 2, '#8a4a22');
    c.beginPath();
    c.roundRect(-5, 14.5, 10, 4, 1.5);
    c.fillStyle = '#c98144';
    c.fill();
  });
  const dust = seed('255,230,190', 2.6, dpr);
  const up = tinted(true, dpr, '#a86a44');
  const down = tinted(false, dpr, '#a86a44');
  const weed = sprite(40, 40, 20, 20, dpr, (c) => {
    for (let i = 0; i < 9; i++) {
      oval(c, Math.cos(i * 1.9) * 2, Math.sin(i * 2.3) * 2, 14 - (i % 3) * 2.4, 6 + (i % 4) * 2.4, i * 0.7);
      ink(c, 1.7, i % 2 ? '#8a5a26' : '#c08a42');
    }
  });
  return {
    a: streak,
    b: dust,
    fly: { reach: 1.2, rise: 0.1, fall: 0.12, flutter: 9, size: 56, life: 1.25, across: true },
    draw(ctx, t, A, dx, dy) {
      const X = f.x + dx;
      const Y = f.y + dy;
      for (let i = 0; i < 2; i++) {
        const x = X + (i ? 566 : 214) * f.k;
        const y = Y + (i ? 246 : 250) * f.k;
        const sway = Math.sin(t * 1.1 + i * 1.7) * (0.1 + play.wind * 0.35);
        ctx.globalCompositeOperation = 'lighter';
        at(ctx, lampGlow, x - Math.sin(sway) * 38 * f.k, y + 38 * f.k, 92 * f.k, A * (0.42 + 0.08 * Math.sin(t * 2.3 + i * 2)));
        ctx.globalCompositeOperation = 'source-over';
        turned(ctx, lamp, x, y, f.k * 1.5, sway, 1, A);
      }
      // dust climbs slowly through the light of the arch
      for (let i = 0; i < 4; i++) {
        const q = frac(t * 0.05 + i / 4);
        at(ctx, dust, X + (122 + noise(i, 3) * 56 + Math.sin(t * 0.5 + i) * 8) * f.k, Y + (400 - q * 110) * f.k, 11 * f.k, A * Math.sin(q * Math.PI) * 0.7);
      }
      flyBy(ctx, g, f, up, down, t, A, 32);
    },
    event(ctx, age, A, big) {
      const q = age / 1.7;
      if (q >= 1) return;
      const hop = Math.abs(Math.sin(q * 13)) * (1 - q * 0.4);
      turned(ctx, weed, (q * 1.24 - 0.12) * g.W, g.backY - (7 + hop * (big ? 46 : 26)) * s, 0.8 * s, q * 21, 1, A);
    },
  };
};

/** The grotto: light runs down the chain of lanterns into the deep, water drips, a moth comes to the lamps. */
const cave: Maker = (g, f, dpr) => {
  const s = g.s;
  const amber = halo('255,186,96');
  const violet = halo('176,112,255');
  const chain: readonly Glow[] = [[138, 248, 144], [190, 276, 116], [227, 297, 90], [253, 315, 66], [272, 329, 52], [286, 339, 42]];
  const drop = seed('178,250,226', 3, dpr);
  const wing = (up: boolean): Sprite => sprite(24, 20, 12, 10, dpr, (c) => {
    for (const d of [-1, 1]) {
      oval(c, d * (up ? 3 : 5), up ? -4 : -1, up ? 3 : 5.4, up ? 5.4 : 3.6, d * 0.5);
      c.fillStyle = '#ffe6b8';
      c.fill();
      ink(c, 0.9, 'rgba(90,54,22,0.7)');
    }
    oval(c, 0, 0, 1.6, 4.2);
    c.fillStyle = '#8a5a32';
    c.fill();
  });
  const up = wing(true);
  const down = wing(false);
  return {
    a: seed('160,255,206', 4, dpr),
    b: seed('255,206,130', 4, dpr),
    fly: { reach: 2, rise: 1.9, fall: -0.4, flutter: 15, size: 19, life: 2.2, light: true },
    draw(ctx, t, A, dx, dy) {
      const X = f.x + dx;
      const Y = f.y + dy;
      breathe(ctx, f, dx, dy, amber, chain, t, A, 1.1 + play.wind, 0.08, 0.5);
      breathe(ctx, f, dx, dy, violet, [[660, 214, 260]], t, A, 0.6, 0.05, 0.22);
      for (let i = 0; i < 2; i++) {
        const q = frac(t / (5.2 + i * 1.6) + i * 0.4) * 5;
        if (q >= 1) continue;
        at(ctx, drop, X + (i ? 740 : 128) * f.k, Y + ((i ? 214 : 266) + q * q * 190) * f.k, 12 * f.k, A * Math.min(1, (1 - q) * 4));
      }
      const q = visit(t, 13);
      if (q < 0) return;
      // round the first two lamps and off again
      const a = q * 21;
      const far = 1 - Math.sin(q * Math.PI);
      at(ctx, frac(t * 9) < 0.5 ? up : down, X + (160 + Math.cos(a) * 44 - far * 220) * f.k, Y + (256 + Math.sin(a * 1.3) * 30 - far * 40) * f.k, 17 * s, A);
    },
  };
};

/** The ice cavern: light slides down the frozen fall, the lantern breathes, a snowy owl passes. */
const ice: Maker = (g, f, dpr) => {
  const sheen = halo('214,255,248', 0.9);
  const lampGlow = halo('255,206,110');
  const flake = sprite(34, 34, 17, 17, dpr, (c) => {
    glow(c, 0, 0, 17, '190,232,255', 0.5);
    for (let i = 0; i < 6; i++) {
      c.save();
      c.rotate((i / 6) * TAU);
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(0, -13);
      c.moveTo(-3.6, -11);
      c.lineTo(0, -7.6);
      c.lineTo(3.6, -11);
      ink(c, 1.9, '#ffffff');
      c.restore();
    }
  });
  const twinkle = glint('206,250,255', dpr);
  const up = gull(true, dpr);
  const down = gull(false, dpr);
  return {
    a: flake,
    b: seed('226,246,255', 5, dpr),
    fly: { reach: 2.1, rise: 1.3, fall: 1.1, flutter: 18, size: 21, life: 2.1, spin: 0.35 },
    draw(ctx, t, A, dx, dy) {
      const X = f.x + dx;
      const Y = f.y + dy;
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 2; i++) {
        const q = frac(t * 0.11 + i / 2);
        at(ctx, sheen, X + (108 + i * 54) * f.k, Y + (214 + q * 210) * f.k, 104 * f.k, A * Math.sin(q * Math.PI) * 0.34);
      }
      ctx.globalCompositeOperation = 'source-over';
      breathe(ctx, f, dx, dy, lampGlow, [[646, 344, 150]], t, A, 1.7, 0.3, 0.5);
      for (let i = 0; i < 3; i++) {
        const p = Math.max(0, Math.sin(t * 0.8 + i * 2.1));
        at(ctx, twinkle, X + [124, 184, 146][i]! * f.k, Y + [286, 330, 408][i]! * f.k, 40 * f.k * p, A * p * p);
      }
      flyBy(ctx, g, f, up, down, t, A, 34);
    },
  };
};

/** The rift: the fire bowls on the gates flicker, sparks climb at the edges, a bat crosses. */
const volcano: Maker = (g, f, dpr) => {
  const s = g.s;
  const heat = halo('255,120,30');
  const hot = halo('255,206,110');
  const ember = seed('255,150,50', 4, dpr);
  const bowls = [[111, 152], [215, 152], [574, 160], [670, 160]] as const;
  const low: readonly Glow[] = [[60, 486, 220], [716, 470, 220]];
  const up = tinted(true, dpr, '#3a3440');
  const down = tinted(false, dpr, '#3a3440');
  return {
    a: ember,
    b: seed('255,214,110', 3.6, dpr),
    fly: { reach: 1.8, rise: 2.4, fall: -0.2, flutter: 13, size: 20, life: 1.6, light: true },
    draw(ctx, t, A, dx, dy) {
      const X = f.x + dx;
      const Y = f.y + dy;
      breathe(ctx, f, dx, dy, heat, low, t, A, 0.9, 0.16, 0.38 + play.wind * 0.2);
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 4; i++) {
        const [x, y] = bowls[i]!;
        const lick = 0.5 + 0.3 * Math.sin(t * 7.3 + i * 2) + 0.2 * Math.sin(t * 12.7 + i);
        at(ctx, hot, X + x * f.k, Y + (y - 6 - lick * 4) * f.k, (58 + lick * 22) * f.k, A * (0.45 + lick * 0.35));
      }
      ctx.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 5; i++) {
        const q = frac(t * (0.12 + noise(i, 1) * 0.06) + noise(i, 2));
        const x = i % 2 ? 640 + noise(i, 3) * 110 : 10 + noise(i, 3) * 130;
        at(ctx, ember, X + (x + Math.sin(t * 1.3 + i * 2) * 9) * f.k, Y + (490 - q * 230) * f.k, (13 - q * 5) * f.k * 1.4, A * Math.sin(q * Math.PI));
      }
      flyBy(ctx, g, f, up, down, t, A, 26);
    },
    // a great find makes the four bowls flare
    event(ctx, age, A, big) {
      if (!big) return;
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 4; i++) {
        const [x, y] = bowls[i]!;
        const k = clamp((age - i * 0.12) / 1.9, 0, 1);
        if (k <= 0 || k >= 1) continue;
        at(ctx, hot, f.x + x * f.k, f.y + (y - 14) * f.k, 150 * f.k * Math.sin(k * Math.PI), A);
        for (let j = 0; j < 3; j++) {
          at(ctx, ember, f.x + (x + (j - 1) * 46 * k) * f.k, f.y + (y - 20) * f.k - (70 + j * 14) * s * k * (1.6 - k), 15 * s * (1 - k * 0.6), A * (1 - k));
        }
      }
      ctx.globalCompositeOperation = 'source-over';
    },
  };
};

/** A bright point with four rays. */
const glint = (rgb: string, dpr: number): Sprite => sprite(32, 32, 16, 16, dpr, (c) => {
  glow(c, 0, 0, 12, rgb, 0.8);
  sparkle(c, 0, 0, 15, `rgba(${rgb},0.95)`);
  sparkle(c, 0, 0, 8, '#ffffff');
});

/** The royal vault: light stands in the crack of the round door, the hoard glints, a gold moth looks in. */
const vault: Maker = (g, f, dpr) => {
  const s = g.s;
  const light = halo('255,214,130');
  const flake = (pale: string, dark: string): Sprite => sprite(20, 18, 10, 9, dpr, (c) => {
    poly(c, [[-8, -2], [-3, -7], [4, -5.5], [8, 0], [4.5, 6], [-2, 5], [-6.5, 6.4]]);
    const grad = c.createLinearGradient(-8, -7, 8, 7);
    grad.addColorStop(0, '#fff8d2');
    grad.addColorStop(0.45, pale);
    grad.addColorStop(1, dark);
    c.fillStyle = grad;
    c.fill();
    ink(c, 0.9, 'rgba(120,64,0,0.65)');
  });
  const one = flake('#ffd24a', '#d88a10');
  const two = flake('#ffe384', '#f0a422');
  const twinkle = glint('255,232,150', dpr);
  const hoard = [[640, 470], [712, 372], [690, 440], [744, 466], [26, 462], [191, 247]] as const;
  return {
    a: one,
    b: two,
    fly: { reach: 2, rise: 1.8, fall: 1, flutter: 18, size: 19, life: 2.1, spin: 0.6, flip: true },
    draw(ctx, t, A, dx, dy) {
      const X = f.x + dx;
      const Y = f.y + dy;
      breathe(ctx, f, dx, dy, light, [[224, 280, 124], [700, 440, 230]], t, A, 0.7, 0.12, 0.34);
      for (let i = 0; i < hoard.length; i++) {
        const [x, y] = hoard[i]!;
        const p = Math.max(0, Math.sin(t * 0.9 + i * 1.9));
        at(ctx, twinkle, X + x * f.k, Y + y * f.k, 46 * f.k * p, A * p * p * p);
      }
      const q = visit(t, 12);
      if (q < 0) return;
      const far = 1 - Math.sin(q * Math.PI);
      turned(ctx, two, X + (706 + Math.sin(q * 17) * 38 + far * 130) * f.k, Y + (330 + Math.cos(q * 13) * 44 - far * 50) * f.k, 0.7 * s,
        Math.sin(q * 20) * 0.5, Math.cos(t * 17), A);
    },
  };
};

/** The crater by night: the fallen star breathes, a few stars twinkle, and once a minute one falls. */
const moon: Maker = (g, f, dpr) => {
  // painted at the angle it falls at, so nothing is turned while it crosses
  const fall = sprite(96, 60, 10, 50, dpr, (c) => {
    const tail = c.createLinearGradient(0, 0, 80, -42);
    tail.addColorStop(0, 'rgba(230,252,255,1)');
    tail.addColorStop(0.3, 'rgba(120,226,240,0.6)');
    tail.addColorStop(1, 'rgba(120,226,240,0)');
    poly(c, [[-1.6, -3], [80, -42], [1.6, 3]]);
    c.fillStyle = tail;
    c.fill();
    glow(c, 0, 0, 10, '190,244,255', 1);
    sparkle(c, 0, 0, 9, '#ffffff');
  });
  const heat = halo('255,150,60');
  const lampGlow = halo('255,196,100');
  const twinkle = glint('196,246,250', dpr);
  const stars = [[60, 190], [150, 178], [330, 190], [486, 210], [742, 220]] as const;
  return {
    a: fall,
    b: twinkle,
    fly: { reach: 1.1, rise: 0, fall: 0, flutter: 0, size: 84, life: 1.15, across: true, light: true },
    draw(ctx, t, A, dx, dy) {
      const X = f.x + dx;
      const Y = f.y + dy;
      breathe(ctx, f, dx, dy, heat, [[600, 290, 170], [650, 440, 170]], t, A, 1, 0.1, 0.3);
      breathe(ctx, f, dx, dy, lampGlow, [[58, 412, 150]], t, A, 1.9, 0.26, 0.42);
      for (let i = 0; i < stars.length; i++) {
        const [x, y] = stars[i]!;
        const p = Math.max(0, Math.sin(t * 0.7 + i * 1.7));
        at(ctx, twinkle, X + x * f.k, Y + y * f.k, 30 * f.k * p, A * p * p);
      }
      const q = visit(t, 1.5, 60);
      const y = skyLane(g, f);
      if (q < 0 || y === null) return;
      at(ctx, fall, g.W * (0.98 - q * 0.86) + dx, y + (q - 0.6) * 26 * g.s, 84 * g.s, A * Math.min(1, Math.sin(q * Math.PI) * 1.6));
    },
  };
};

/** The sunken lagoon: light sways down from the surface, bubbles leave the bell tower, fish pass behind the rock. */
const lagoon: Maker = (g, f, dpr) => {
  const shaft = sprite(90, 200, 45, 0, 0.5, (c) => {
    const grad = c.createLinearGradient(0, 0, 0, 196);
    grad.addColorStop(0, 'rgba(206,255,236,0.5)');
    grad.addColorStop(1, 'rgba(160,255,232,0)');
    c.fillStyle = grad;
    for (const w of [1, 0.66, 0.36]) {
      c.globalAlpha = 0.42;
      poly(c, [[-9 * w, 0], [9 * w, 0], [40 * w, 198], [-40 * w, 198]]);
      c.fill();
    }
  });
  const bubble = sprite(24, 24, 12, 12, dpr, (c) => {
    circle(c, 0, 0, 9);
    c.fillStyle = 'rgba(214,250,255,0.35)';
    c.fill();
    ink(c, 1.5, 'rgba(255,255,255,0.9)');
    circle(c, -3.2, -3.4, 2.2);
    c.fillStyle = '#ffffff';
    c.fill();
  });
  const fish = (bend: number): Sprite => sprite(56, 34, 28, 17, dpr, (c) => {
    poly(c, [[-14, bend * 0.4], [-26, -10 + bend], [-22, bend], [-26, 10 + bend]]);
    c.fillStyle = '#ff9a3c';
    c.fill();
    ink(c, 1.5, 'rgba(90,34,8,0.8)');
    c.beginPath();
    c.moveTo(24, 1);
    c.bezierCurveTo(16, -11, -2, -12, -16, bend * 0.4);
    c.bezierCurveTo(-2, 12, 16, 11, 24, 1);
    const grad = c.createLinearGradient(0, -10, 0, 10);
    grad.addColorStop(0, '#ff7a2a');
    grad.addColorStop(0.55, '#ffb04a');
    grad.addColorStop(1, '#fff0d0');
    c.fillStyle = grad;
    c.fill();
    ink(c, 1.6, 'rgba(90,34,8,0.85)');
    for (const x of [-4, 7]) {
      c.beginPath();
      c.moveTo(x, -8.4);
      c.quadraticCurveTo(x + 4, 0, x, 8.4);
      ink(c, 3, '#ffffff');
    }
    circle(c, 16, -2, 1.9);
    c.fillStyle = '#22150e';
    c.fill();
  });
  const one = fish(-3);
  const two = fish(3);
  return {
    a: bubble,
    b: seed('232,252,255', 4, dpr),
    fly: { reach: 1.9, rise: 2, fall: 0.5, flutter: 13, size: 18, life: 1.9 },
    draw(ctx, t, A, dx, dy) {
      const X = f.x + dx;
      const Y = f.y + dy;
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 2; i++) {
        const sway = Math.sin(t * 0.32 + i * 2.4);
        turned(ctx, shaft, X + (i ? 640 : 190) * f.k, Y + 120 * f.k, f.k * 1.7, (i ? -0.16 : 0.2) + sway * 0.07, 1, A * (0.4 + 0.25 * sway));
      }
      ctx.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 3; i++) {
        const q = frac(t * 0.13 + i * 0.37);
        at(ctx, bubble, X + (158 + Math.sin(q * 11 + i * 2) * 8 + i * 9) * f.k, Y + (290 - q * 150) * f.k, (9 + i * 3) * f.k * 1.5, A * Math.sin(q * Math.PI) * 0.8);
      }
      // the shoal swims into the shade behind the rock and out on the other side
      const q = visit(t, 15);
      if (q < 0) return;
      for (let i = 0; i < 3; i++) {
        const x = (q * 1.5 - 0.1 - i * 0.09) * g.W;
        const y = Y + (366 + (i % 2) * 34 + Math.sin(t * 0.8 + i) * 8) * f.k;
        turned(ctx, frac(t * 1.9 + i * 0.3) < 0.5 ? one : two, x, y, (0.62 - i * 0.08) * g.s, 0, 1, A);
      }
    },
  };
};

const SIGNS: readonly Maker[] = [river, coast, desert, cave, ice, volcano, vault, moon, lagoon];

// ------------------------------------------------------------------ what the player does to it

/** The mood of play, for the scenery to answer. Filled below, read while the room is drawn. */
export const play = {
  /** Where the needle is, -1..1, a little late. */
  needle: 0,
  /** How far a blow has pushed the far scenery, in px, springing back. */
  shove: 0,
  /** A gust, 1 dying to 0. */
  wind: 0,
  /** Seconds the wind has added to whatever it carries. */
  blown: 0,
};
let speed = 0;

const POOL = 24;
const POOL_LEAN = 10;
const GUST = 12;
const FIND = 18;
let count = 0;
/** Seconds since the pool was thrown up; negative while a great find still strains. */
let age = 99;
let round = 0;
let great = false;
let shown: PlaceSign | null = null;

/** The life of one place, painted for one stage size. */
export class PlaceSign {
  private readonly sign: Sign;

  constructor(private readonly g: Geo, f: FarFit, tier: number, dpr: number) {
    this.sign = SIGNS[clamp(tier, 1, SIGNS.length) - 1]!(g, f, Math.max(1, Math.min(2, dpr)));
  }

  draw(ctx: Ctx, t: number, A: number, dx: number, dy: number): void {
    shown = this;
    ctx.save();
    this.sign.draw(ctx, t, A, dx, dy);
    ctx.restore();
  }

  /** What the last blow threw up. */
  flight(ctx: Ctx, lean: boolean): void {
    const { g, sign } = this;
    const { fly } = sign;
    const n = Math.min(count, lean ? POOL_LEAN : POOL);
    if (age < 0) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, g.top - 4, g.W, g.backY - g.top + 8 * g.s);
    ctx.clip();
    if (sign.event && age < 2.4) sign.event(ctx, age, 1, great);
    if (fly.light) ctx.globalCompositeOperation = 'lighter';
    const span = g.backY - g.top;
    for (let i = 0; i < n; i++) {
      const u = noise(i, round);
      const v = noise(i + 31, round);
      const w = noise(i + 67, round);
      const k = (age - w * (fly.across ? 0.9 : 0.16)) / (fly.life * (0.75 + u * 0.4));
      if (k <= 0 || k >= 1) continue;
      const out = 1 - (1 - k) * (1 - k) * (1 - k);
      let x: number;
      let y: number;
      if (fly.across) {
        const run = k * (fly.reach + 0.5);
        // the picture is painted for one direction only: stars come from the right, sand from the left
        x = (sign.a.ax < 20 ? 1.25 - run + v * 0.5 - 0.25 : run - 0.35 + v * 0.3) * g.W;
        y = g.top + (sign.a.ax < 20 ? u * 0.4 + k * 0.62 : 0.3 + u * 0.7) * span + Math.sin(k * 7 + v * 6) * fly.flutter * g.s;
      } else {
        // away from the rock, to both sides and over it
        const a = Math.PI * (0.04 + 0.92 * ((i + u) / Math.max(1, n)));
        const far = 0.8 + out * (0.55 + v * 0.45);
        x = g.cx + Math.cos(a) * g.r * (0.75 + far * fly.reach * 0.75) * (0.8 + w * 0.3) + Math.sin(k * 6 + v * 6) * fly.flutter * g.s;
        y = g.gy - Math.sin(a) * g.r * (0.35 + out * fly.rise * (0.6 + v * 0.4)) + fly.fall * g.r * k * k + (1 - Math.sin(a)) * g.r * 0.2;
      }
      const alpha = Math.min(1, k * 9) * Math.min(1, (1 - k) * 2.6);
      const sp = i % 3 === 2 || (fly.across && i % 4 === 3) ? sign.b : sign.a;
      const size = (fly.across && sp === sign.b ? 20 : fly.size) * (0.72 + w * 0.6) * g.s * (great ? 1.18 : 1);
      if (fly.spin || fly.flip) {
        turned(ctx, sp, x, y, size / sp.w, (v * 6 + k * (fly.spin ?? 0) * 6) * (i % 2 ? 1 : -1), fly.flip ? Math.cos(k * 11 + u * 6) : 1, alpha);
      } else at(ctx, sp, x, y, size, alpha);
    }
    ctx.restore();
  }
}

const quiet = typeof window !== 'undefined' ? window.matchMedia?.('(prefers-reduced-motion: reduce)') : undefined;

function throwUp(n: number, wait: number, isGreat: boolean): void {
  count = n;
  age = -wait;
  great = isGreat;
  round = (round + 1) % 97;
}

addLayer({
  handle(e, view) {
    if (e.type === 'reset') {
      age = 99;
      play.wind = play.shove = speed = 0;
    }
    if (quiet?.matches) return;
    if (e.type === 'impact' && !e.isAuto && e.grade !== 'MISS') {
      const good = e.grade !== 'GOOD';
      // it gives way from where the hammer comes from, and springs back
      speed -= good ? 62 : 26;
      if (good) {
        play.wind = 1;
        throwUp(GUST, 0, false);
      }
    } else if (e.type === 'split' && !e.result.isAuto && e.result.grade !== 'MISS') {
      const r = e.result;
      if (r.rarity !== 'EPIC' && r.rarity !== 'MYTHIC') return;
      play.wind = 1;
      throwUp(r.rarity === 'MYTHIC' ? POOL : FIND, splitHold(r.rarity, view.geode.isGolden, false, r.fever, !!r.jumpedFrom, r.radiant), r.rarity === 'MYTHIC');
    }
  },

  update(dt, view) {
    age += dt;
    play.wind = Math.max(0, play.wind - dt / 2.1);
    play.blown += dt * play.wind * 2.4;
    const aim = view.phase === 'IDLE' && view.lockedNeedle === null ? view.needle * 2 - 1 : 0;
    play.needle += (aim - play.needle) * Math.min(1, dt * 3.5);
    speed += (-play.shove * 130 - speed * 13) * Math.min(dt, 0.03);
    play.shove += speed * Math.min(dt, 0.03);
  },

  drawBack(ctx, view, _stage, layout) {
    if (!shown || age > 3.4 || view.frenzy || view.recut) return;
    shown.flight(ctx, !!layout.lean);
  },
});
