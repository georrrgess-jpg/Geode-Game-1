/**
 * Every place has a life of its own behind the bench (a lighthouse, an aurora, fish under the water), and it
 * answers the player: a Perfect sends a gust through it, a great find throws all of it up.
 * Each thing is a small picture painted together with the scene; a frame only moves them.
 */
import { type Ctx, type Geo, circle, clamp, glow, ink, leaf, oval, poly, rng, sparkle } from './bgPaint';
import { type Sprite, put, sprite } from './bgSprite';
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
  /** What hangs from the canopy, in front of everything else. `hem` is the canopy's lowest point. */
  front?(ctx: Ctx, t: number, A: number, dx: number, hem: number): void;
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

/** Two gulls that cross the sky one after the other. */
function gulls(ctx: Ctx, g: Geo, up: Sprite, down: Sprite, t: number, A: number, y0: number): void {
  for (let i = 0; i < 2; i++) {
    const q = frac(t / (23 + i * 6) + i * 0.46 + 0.2);
    const x = (i ? 1 - q : q) * (g.W + 80 * g.s) - 40 * g.s;
    const y = y0 + (i * 17 + Math.sin(t * 0.6 + i * 2) * 9) * g.s;
    // a few beats, then a long glide
    const beat = frac(t * 0.23 + i * 0.5) < 0.42 && frac(t * 3.1 + i * 0.3) < 0.5;
    at(ctx, beat ? up : down, x, y, (36 - i * 9) * g.s, A * 0.95);
  }
}

// ------------------------------------------------------------------ the nine places

/** The mill by the river: chimney smoke, mist along the water, dragonflies that dart and hover. */
const river: Maker = (g, f, dpr) => {
  const s = g.s;
  const mist = bank('238,250,255', 190, 48, 0.85);
  const puff = halo('255,250,244', 0.95);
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
    circle(c, 7.6, -1.6, 0.9);
    c.fillStyle = '#ffffff';
    c.fill();
  });
  const up = fly(true);
  const down = fly(false);
  const drop = seed('220,246,255', 3.6, dpr);
  const spotX = (i: number, n: number): number =>
    ((i + n) % 2 ? 0.63 + noise(i, n) * 0.2 : 0.2 + noise(i, n) * 0.19) * g.W;
  const spotY = (i: number, n: number): number => g.top + (0.24 + noise(i + 9, n) * 0.4) * (g.backY - g.top);
  return {
    a: sprite(24, 24, 12, 12, dpr, (c) => leaf(c, -9, 0, 18, 0, '#ffb2cb', 1.1)),
    b: sprite(24, 24, 12, 12, dpr, (c) => leaf(c, -9, 0, 18, 0, '#a5e35c', 1.1)),
    fly: { reach: 2.1, rise: 1.7, fall: 0.7, flutter: 16, size: 19, life: 1.9, spin: 0.9 },
    draw(ctx, t, A, dx, dy) {
      const X = f.x + dx;
      const Y = f.y + dy;
      for (let i = 0; i < 4; i++) {
        const q = frac(t * 0.1 + i / 4);
        at(ctx, puff, X + (112 + q * 52 + Math.sin(q * 6 + i) * 5) * f.k, Y + (200 - q * 84) * f.k,
          (26 + q * 52) * f.k, A * Math.sin(q * Math.PI) * 0.7);
      }
      // the stream under the wheel runs
      for (let i = 0; i < 3; i++) {
        const q = frac(t * 0.62 + i / 3);
        at(ctx, drop, X + (206 - q * 58 + Math.sin(i * 4) * 6) * f.k, Y + (404 + q * 132) * f.k, 15 * f.k * (1.4 - q * 0.5),
          A * Math.sin(q * Math.PI) * 0.8);
      }
      for (let i = 0; i < 3; i++) {
        const q = frac(t * (0.014 + i * 0.004) + i * 0.37);
        at(ctx, mist, (q * 1.5 - 0.25) * g.W + dx * i, Y + (486 + i * 30) * f.k, (190 + i * 44) * s, A * 0.62 * Math.sin(q * Math.PI));
      }
      for (let i = 0; i < 3; i++) {
        const leg = t / (3.1 + i * 0.7) + i * 0.41;
        const n = Math.floor(leg);
        const e = ease(Math.min(1, (leg - n) * 3.4));
        const from = spotX(i, n);
        const to = spotX(i, n + 1);
        const x = from + (to - from) * e + Math.sin(t * 2.3 + i) * 4 * s;
        const y = spotY(i, n) + (spotY(i, n + 1) - spotY(i, n)) * e - Math.sin(e * Math.PI) * 20 * s + Math.sin(t * 3.7 + i * 2) * 3 * s;
        const face = (leg - n < 0.5 ? to > from : spotX(i, n + 2) > to) ? 1 : -1;
        turned(ctx, frac(t * 13 + i * 0.4) < 0.5 ? up : down, x + dx * 1.6, y, (1.12 - i * 0.14) * s, Math.sin(e * Math.PI) * 0.16 * face, face, A);
      }
    },
  };
};

/** The basalt coast: the lighthouse sweeps its beam, hexagon stones hang in the steam, gulls glide. */
const coast: Maker = (g, f, dpr) => {
  const s = g.s;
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
  const flash = halo('255,244,196');
  const steam = halo('255,240,226', 0.8);
  const stone = (warm: boolean): Sprite => sprite(40, 40, 20, 20, dpr, (c) => {
    const top: Array<[number, number]> = [[-15, -6], [-7, -12], [8, -12], [16, -5], [8, 2], [-8, 2]];
    const side = c.createLinearGradient(-15, 0, 16, 0);
    side.addColorStop(0, warm ? '#66738a' : '#55667a');
    side.addColorStop(0.5, '#3c495c');
    side.addColorStop(1, '#232c3a');
    poly(c, [[-15, -6], [-8, 2], [8, 2], [16, -5], [15, 6], [7, 15], [-6, 16], [-13, 7]]);
    c.fillStyle = side;
    c.fill();
    ink(c, 1.5, 'rgba(20,22,34,0.75)');
    poly(c, top);
    c.fillStyle = warm ? '#a6b3c4' : '#8ea0b2';
    c.fill();
    ink(c, 1.2, 'rgba(20,22,34,0.6)');
    poly(c, [[-12, -7], [-6, -10.4], [6, -10.4]], false);
    ink(c, 1.4, 'rgba(255,238,210,0.9)');
    poly(c, [[-8, 2], [-6, 16]], false);
    ink(c, 1, 'rgba(255,226,190,0.35)');
  });
  const one = stone(true);
  const two = stone(false);
  const up = gull(true, dpr);
  const down = gull(false, dpr);
  return {
    a: seed('255,250,240', 4.2, dpr),
    b: two,
    fly: { reach: 1.9, rise: 1.9, fall: 2.2, flutter: 3, size: 17, life: 1.35, spin: 0.7 },
    draw(ctx, t, A, dx, dy) {
      const lx = f.x + dx + 170 * f.k;
      const ly = f.y + dy + 208 * f.k;
      const a = t * 0.62;
      const c = Math.cos(a);
      // two beams, back to back; the lamp flares as one swings past the player
      ctx.globalCompositeOperation = 'lighter';
      turned(ctx, beam, lx, ly, 1.25 * s, -0.05, c, A * (0.35 + 0.5 * Math.abs(c)));
      turned(ctx, beam, lx, ly, 1.25 * s, 0.05, -c, A * (0.3 + 0.4 * Math.abs(c)));
      const near = Math.max(0, 1 - Math.abs(c) * 2.4);
      at(ctx, flash, lx, ly, (44 + near * 74) * s, A * (0.6 + near * 0.4));
      ctx.globalCompositeOperation = 'source-over';
      gulls(ctx, g, up, down, t, A, g.top + (g.backY - g.top) * 0.3);
      for (let i = 0; i < 4; i++) {
        const x = (i % 2 ? 0.66 + i * 0.045 : 0.25 + i * 0.045) * g.W + dx * (1.4 + i * 0.3);
        const y = g.top + (0.36 + noise(i, 6) * 0.24) * (g.backY - g.top) + dy + Math.sin(t * 0.9 + i * 1.9) * 6 * s;
        for (let j = 0; j < 2; j++) {
          const q = frac(t * 0.24 + j / 2 + i * 0.29);
          at(ctx, steam, x + Math.sin(q * 5 + i) * 7 * s, y + (8 - q * 40) * s, (20 + q * 30) * s, A * Math.sin(q * Math.PI) * 0.5);
        }
        turned(ctx, i % 2 ? one : two, x, y, (0.86 - i * 0.12) * s, Math.sin(t * 0.5 + i * 2.3) * 0.2, 1, A);
      }
    },
  };
};

/** The red canyon: sand runs over the ground, a hawk circles and its shadow crosses the rocks. */
const desert: Maker = (g, f, dpr) => {
  const s = g.s;
  const sand = bank('255,226,168', 200, 22, 0.95);
  const streak = bank('255,236,190', 72, 7, 1);
  const wings = (c: Ctx): void => {
    c.beginPath();
    c.moveTo(0, -9);
    c.quadraticCurveTo(5, -9, 7, -5);
    c.quadraticCurveTo(19, -11, 33, -5);
    c.lineTo(35, -1);
    c.lineTo(31, 0);
    c.lineTo(32, 3);
    c.lineTo(27, 3);
    c.quadraticCurveTo(15, 3, 6, 5);
    c.lineTo(8, 14);
    c.lineTo(-8, 14);
    c.lineTo(-6, 5);
    c.quadraticCurveTo(-15, 3, -27, 3);
    c.lineTo(-32, 3);
    c.lineTo(-31, 0);
    c.lineTo(-35, -1);
    c.lineTo(-33, -5);
    c.quadraticCurveTo(-19, -11, -7, -5);
    c.quadraticCurveTo(-5, -9, 0, -9);
    c.closePath();
  };
  const hawk = sprite(76, 34, 38, 15, dpr, (c) => {
    wings(c);
    c.fillStyle = '#7a4120';
    c.fill();
    ink(c, 1.4, 'rgba(50,22,8,0.8)');
    c.beginPath();
    c.moveTo(-26, -4);
    c.quadraticCurveTo(-14, -7, -5, -3);
    c.moveTo(26, -4);
    c.quadraticCurveTo(14, -7, 5, -3);
    ink(c, 2, '#c98144');
    circle(c, 0, -8, 3);
    c.fillStyle = '#fff1d8';
    c.fill();
  });
  // at a quarter of the size and stretched back: soft edges for nothing
  const shade = sprite(80, 40, 40, 18, 0.5, (c) => {
    wings(c);
    c.fillStyle = 'rgba(52,18,8,0.55)';
    c.fill();
  });
  const lampGlow = halo('255,214,120');
  const weed = sprite(40, 40, 20, 20, dpr, (c) => {
    for (let i = 0; i < 9; i++) {
      oval(c, Math.cos(i * 1.9) * 2, Math.sin(i * 2.3) * 2, 14 - (i % 3) * 2.4, 6 + (i % 4) * 2.4, i * 0.7);
      ink(c, 1.7, i % 2 ? '#8a5a26' : '#c08a42');
    }
  });
  return {
    a: streak,
    b: seed('255,220,150', 3.4, dpr),
    fly: { reach: 1.2, rise: 0.1, fall: 0.12, flutter: 9, size: 56, life: 1.25, across: true },
    draw(ctx, t, A, dx, dy) {
      const X = f.x + dx;
      const Y = f.y + dy;
      for (let i = 0; i < 4; i++) {
        at(ctx, lampGlow, X + (277 + i * 74) * f.k, Y + (i === 0 ? 124 : i === 3 ? 128 : 150) * f.k,
          (66 + 12 * Math.sin(t * 1.9 + i * 1.7)) * f.k, A * (0.5 + 0.28 * Math.sin(t * 2.3 + i * 2.1)));
      }
      // it circles high up; the shadow slides along the canyon wall below, the other way in depth
      const a = t * 0.34;
      const hx = g.W * (0.5 + 0.44 * Math.cos(a));
      turned(ctx, shade, g.W * (0.5 + 0.5 * Math.cos(a - 0.35)) + dx, Y + (418 + 44 * Math.sin(a)) * f.k, 1.5 * s, -0.2 * Math.sin(a), 1, A * 0.85);
      turned(ctx, hawk, hx, Y + (196 + 36 * Math.sin(a)) * f.k, (0.66 + 0.14 * Math.sin(a)) * s, 0.24 * Math.sin(a), 1 - 0.12 * Math.abs(Math.sin(t * 0.8)), A);
      for (let i = 0; i < 4; i++) {
        const q = frac(t * (0.085 + i * 0.022) + i * 0.31);
        at(ctx, sand, (q * 1.7 - 0.35) * g.W + dx * i, Y + (500 + i * 24 + Math.sin(t * 0.7 + i) * 5) * f.k, (170 + i * 30) * s, A * 0.7 * Math.sin(q * Math.PI));
      }
      // now and then a ball of dry twigs hops by
      const q = frac(t / 13 + 0.62) * 2.4;
      if (q < 1) {
        const hop = Math.abs(Math.sin(q * 15));
        turned(ctx, weed, (q * 1.2 - 0.1) * g.W, g.backY - (6 + hop * 16) * s, 0.62 * s, q * 17, 1, A);
      }
    },
    event(ctx, age, A, big) {
      const q = age / 1.7;
      if (q >= 1) return;
      const hop = Math.abs(Math.sin(q * 13)) * (1 - q * 0.4);
      turned(ctx, weed, (q * 1.24 - 0.12) * g.W, g.backY - (7 + hop * (big ? 46 : 26)) * s, 0.8 * s, q * 21, 1, A);
    },
  };
};

/** The crystal cave: chimes hang from the roof and light up in turn, the great crystals breathe, spores rise. */
const cave: Maker = (g, f, dpr) => {
  const s = g.s;
  const hang = [[0.2, 20, 0], [0.265, 42, 1], [0.335, 26, 0], [0.655, 24, 1], [0.72, 44, 0]] as const;
  const lights = [halo('226,130,255'), halo('110,255,232')];
  const chime = hang.map(([, len, blue]) => sprite(26, len + 40, 13, 0, dpr, (c) => {
    c.beginPath();
    c.moveTo(0, -2);
    c.lineTo(0, len);
    ink(c, 1.4, 'rgba(255,226,160,0.75)');
    const [light, mid, dark] = blue ? ['#d8fff8', '#3fe0d8', '#0d7f96'] : ['#ffe0ff', '#d266f2', '#6a1fa8'];
    poly(c, [[0, len], [7, len + 8], [5.5, len + 25], [0, len + 34], [-5.5, len + 25], [-7, len + 8]]);
    const grad = c.createLinearGradient(-7, 0, 7, 0);
    grad.addColorStop(0, light!);
    grad.addColorStop(0.45, mid!);
    grad.addColorStop(1, dark!);
    c.fillStyle = grad;
    c.fill();
    ink(c, 1.2, 'rgba(30,8,60,0.75)');
    poly(c, [[0, len + 1], [-2, len + 9], [-1.4, len + 24], [0, len + 32]], false);
    ink(c, 1.1, 'rgba(255,255,255,0.8)');
    oval(c, 0, len, 3.4, 2.2);
    c.fillStyle = '#ffd36b';
    c.fill();
  }));
  const spore = seed('150,255,214', 4, dpr);
  const glows = [[175, 268, 200, 0], [719, 383, 120, 0], [229, 170, 76, 1], [470, 184, 80, 1], [643, 450, 78, 1]] as const;
  return {
    a: spore,
    b: seed('240,170,255', 4, dpr),
    fly: { reach: 2, rise: 1.9, fall: -0.4, flutter: 15, size: 21, life: 2.2, light: true },
    draw(ctx, t, A, dx, dy) {
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < glows.length; i++) {
        const [x, y, size, blue] = glows[i]!;
        const p = 0.5 + 0.5 * Math.sin(t * 1.15 - i * 1.25);
        at(ctx, lights[blue]!, f.x + dx + x * f.k, f.y + dy + y * f.k, size * f.k * (1.1 + p * 0.5), A * (0.12 + 0.5 * p * p));
      }
      ctx.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 6; i++) {
        const q = frac(t * (0.035 + noise(i, 1) * 0.03) + noise(i, 2));
        const side = i % 2 ? 0.72 + noise(i, 3) * 0.25 : 0.03 + noise(i, 3) * 0.25;
        at(ctx, spore, side * g.W + Math.sin(t * 0.6 + i * 2) * 14 * s + dx * 1.8, g.backY - q * (g.backY - g.top) * 0.95,
          (13 + noise(i, 4) * 12) * s, A * Math.sin(q * Math.PI) * (0.6 + 0.4 * Math.sin(t * 2 + i)));
      }
    },
    // the chimes ring one after the other, faster while the wind blows
    front(ctx, t, A, dx, hem) {
      for (let i = 0; i < hang.length; i++) {
        const [u, len, blue] = hang[i]!;
        const x = u * g.W + dx * 2;
        const sway = Math.sin(t * 1.3 + i * 1.1) * (0.05 + play.wind * 0.34);
        const ring = Math.max(0, Math.sin((t * 0.32 - i * 0.11) * TAU));
        const lit = Math.min(1, ring * ring * ring * ring + play.wind * (0.5 + 0.5 * Math.sin(t * 9 - i * 1.4)));
        const y = hem - 5 * s;
        const tip = (len + 17) * s;
        ctx.globalCompositeOperation = 'lighter';
        at(ctx, lights[blue]!, x - Math.sin(sway) * tip, y + Math.cos(sway) * tip, (46 + lit * 50) * s, A * (0.34 + 0.66 * lit));
        ctx.globalCompositeOperation = 'source-over';
        turned(ctx, chime[i]!, x, y, s, sway, 1, A);
      }
    },
  };
};

/** The ice cave: an aurora waves under the roof, large flakes sink past, the lantern in the arch breathes. */
const ice: Maker = (g, f, dpr) => {
  const s = g.s;
  const ribbon = (one: string, two: string, n: number): Sprite => sprite(256, 96, 0, 0, 1, (c) => {
    const rand = rng(n);
    for (let x = 0; x < 256; x += 3) {
      const a = 0.5 + 0.32 * Math.sin((x / 256) * TAU * 3) + rand() * 0.22;
      const y = 14 + 12 * Math.sin((x / 256) * TAU * 2 + n);
      const grad = c.createLinearGradient(0, y - 14, 0, 94);
      grad.addColorStop(0, `rgba(${two},0)`);
      grad.addColorStop(0.24, `rgba(${one},${a})`);
      grad.addColorStop(0.55, `rgba(${two},${a * 0.45})`);
      grad.addColorStop(1, `rgba(${two},0)`);
      c.fillStyle = grad;
      c.fillRect(x, 0, 3.4, 96);
    }
  });
  const green = ribbon('120,255,196', '70,190,255', 3);
  const violet = ribbon('120,226,255', '190,130,255', 8);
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
      c.moveTo(-2.6, -6);
      c.lineTo(0, -3.8);
      c.lineTo(2.6, -6);
      ink(c, 1.9, '#ffffff');
      c.restore();
    }
  });
  const lampGlow = halo('255,206,110');
  const SLICES = 14;
  const wave = (ctx: Ctx, sp: Sprite, t: number, y0: number, h: number, alpha: number, ph: number): void => {
    ctx.globalAlpha = alpha;
    const w = g.W / SLICES;
    const run = frac(t * 0.016 + ph) * 128;
    for (let i = 0; i < SLICES; i++) {
      const u = i / SLICES;
      const y = y0 + (Math.sin(u * 5.2 + t * 0.55 + ph * 6) * 9 + Math.sin(u * 11 - t * 0.38) * 4) * s;
      ctx.drawImage(sp.c, run + u * 128, 0, 128 / SLICES, 96, i * w, y, w + 0.7, h * (0.86 + 0.2 * Math.sin(u * 7 + t * 0.7 + ph)));
    }
  };
  return {
    a: flake,
    b: seed('226,246,255', 5, dpr),
    fly: { reach: 2.1, rise: 1.3, fall: 1.1, flutter: 18, size: 21, life: 2.1, spin: 0.35 },
    draw(ctx, t, A, dx, dy) {
      const span = g.backY - g.top;
      const y = f.y + dy + 96 * f.k;
      ctx.globalCompositeOperation = 'lighter';
      const lift = 1 + play.wind * 0.5;
      ctx.globalCompositeOperation = 'source-over';
      wave(ctx, violet, t, y + 22 * s, span * 0.5, A * Math.min(1, 0.66 * lift), 0.35);
      wave(ctx, green, t * 1.15, y + 2 * s, span * 0.6, A * Math.min(1, 0.8 * lift), 0);
      ctx.globalCompositeOperation = 'lighter';
      at(ctx, lampGlow, f.x + dx + 170 * f.k, f.y + dy + 277 * f.k, (120 + 16 * Math.sin(t * 2.1)) * f.k, A * (0.6 + 0.12 * Math.sin(t * 5.3)));
      ctx.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 7; i++) {
        const q = frac(t * (0.04 + noise(i, 1) * 0.03) + noise(i, 2));
        const side = i % 2 ? 0.7 + noise(i, 3) * 0.28 : 0.02 + noise(i, 3) * 0.28;
        turned(ctx, flake, side * g.W + Math.sin(t * 0.5 + i * 1.7) * 18 * s + dx * 2, g.top + q * span, (0.62 + noise(i, 4) * 0.5) * s,
          t * (i % 2 ? 0.4 : -0.3) + i, 1, A * Math.min(1, Math.min(q * 8, (1 - q) * 6)) * 0.95);
      }
    },
  };
};

/** The volcano: lava glows and breathes, sparks spit from it, the crater smokes and answers a great find. */
const volcano: Maker = (g, f, dpr) => {
  const s = g.s;
  const heat = halo('255,120,30');
  const hot = halo('255,214,110');
  const smoke = halo('70,38,34', 0.95);
  const ember = seed('255,150,50', 4, dpr);
  const pools = [[170, 250, 210], [150, 470, 170], [92, 560, 230], [704, 400, 120], [712, 560, 200], [449, 158, 130]] as const;
  const jet = (ctx: Ctx, x: number, y: number, n: number, k: number, wide: number, high: number, size: number, A: number): void => {
    for (let i = 0; i < n; i++) {
      const q = clamp(k * 1.25 - noise(i, 5) * 0.25, 0, 1);
      if (q <= 0 || q >= 1) continue;
      const dir = (noise(i, 1) - 0.5) * 2;
      at(ctx, ember, x + dir * wide * q, y - high * (0.55 + noise(i, 2) * 0.45) * (4 * q * (1 - q)) + q * q * high * 0.25,
        size * (1.15 - q * 0.6), A * Math.min(1, (1 - q) * 2.4));
    }
  };
  return {
    a: ember,
    b: seed('255,214,110', 3.6, dpr),
    fly: { reach: 1.8, rise: 2.4, fall: -0.2, flutter: 13, size: 20, life: 1.6, light: true },
    draw(ctx, t, A, dx, dy) {
      const X = f.x + dx;
      const Y = f.y + dy;
      for (let i = 0; i < 4; i++) {
        const q = frac(t * 0.07 + i / 4);
        at(ctx, smoke, X + (449 + q * 70 + Math.sin(q * 5 + i) * 12) * f.k, Y + (146 - q * 92) * f.k, (60 + q * 120) * f.k, A * Math.sin(q * Math.PI) * 0.75);
      }
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < pools.length; i++) {
        const [x, y, size] = pools[i]!;
        const p = 0.5 + 0.5 * Math.sin(t * (1.1 + i * 0.13) + i * 1.7);
        at(ctx, heat, X + x * f.k, Y + y * f.k, size * f.k * (1.15 + p * 0.35), A * (0.26 + 0.34 * p + play.wind * 0.3));
      }
      // light runs down the two falls
      for (let i = 0; i < 4; i++) {
        const q = frac(t * 0.3 + i * 0.25);
        const left = i % 2 === 0;
        at(ctx, hot, X + (left ? 170 - q * 6 : 704 + q * 4) * f.k, Y + (left ? 240 + q * 270 : 362 + q * 170) * f.k,
          (left ? 54 : 34) * f.k, A * Math.sin(q * Math.PI) * 0.6);
      }
      ctx.globalCompositeOperation = 'source-over';
      const q = frac(t / 2.6);
      const left = Math.floor(t / 2.6) % 2 === 0;
      jet(ctx, X + (left ? 150 : 708) * f.k, Y + (left ? 540 : 545) * f.k, 5, q * 1.9, 34 * s, 58 * s, 15 * s, A);
    },
    event(ctx, age, A, big) {
      if (!big) return;
      const x = f.x + 449 * f.k;
      const y = f.y + 154 * f.k;
      ctx.globalCompositeOperation = 'lighter';
      at(ctx, hot, x, y, 190 * f.k * (1 + age * 0.3), A * clamp(1.5 - age, 0, 1));
      ctx.globalCompositeOperation = 'source-over';
      jet(ctx, x, y, 12, age / 1.9, 120 * s, 74 * s, 21 * s, A);
    },
  };
};

/** The royal vault: two lanterns swing from the canopy, gold leaf turns in the air, the hoard glitters. */
const vault: Maker = (g, f, dpr) => {
  const s = g.s;
  const lights = halo('255,196,90');
  const flake = (light: string, dark: string): Sprite => sprite(20, 18, 10, 9, dpr, (c) => {
    poly(c, [[-8, -2], [-3, -7], [4, -5.5], [8, 0], [4.5, 6], [-2, 5], [-6.5, 6.4]]);
    const grad = c.createLinearGradient(-8, -7, 8, 7);
    grad.addColorStop(0, '#fff8d2');
    grad.addColorStop(0.45, light);
    grad.addColorStop(1, dark);
    c.fillStyle = grad;
    c.fill();
    ink(c, 0.9, 'rgba(120,64,0,0.65)');
  });
  const one = flake('#ffd24a', '#d88a10');
  const two = flake('#ffe384', '#f0a422');
  const lantern = sprite(40, 96, 20, 0, dpr, (c) => {
    c.beginPath();
    c.moveTo(0, -2);
    c.lineTo(0, 44);
    ink(c, 1.8, '#c98a2a');
    poly(c, [[-9, 50], [9, 50], [12, 56], [9, 78], [-9, 78], [-12, 56]]);
    const grad = c.createRadialGradient(0, 66, 1, 0, 66, 18);
    grad.addColorStop(0, '#fffbe0');
    grad.addColorStop(0.45, '#ffd45e');
    grad.addColorStop(1, '#f08a1c');
    c.fillStyle = grad;
    c.fill();
    ink(c, 1.6, '#7c4410');
    for (const x of [-4, 4]) {
      c.beginPath();
      c.moveTo(x, 50);
      c.lineTo(x * 1.2, 78);
      ink(c, 1.3, '#a8641a');
    }
    for (const [y, w, h] of [[44, 7, 6], [78, 10, 5], [83, 4, 5]] as const) {
      c.beginPath();
      c.roundRect(-w, y, w * 2, h, 2);
      c.fillStyle = '#f0b43c';
      c.fill();
      ink(c, 1.2, '#7c4410');
    }
  });
  const twinkle = sprite(32, 32, 16, 16, dpr, (c) => {
    glow(c, 0, 0, 13, '255,226,130', 0.8);
    sparkle(c, 0, 0, 15, '#fff3b8');
    sparkle(c, 0, 0, 8, '#ffffff');
  });
  const hoard = [[636, 430], [600, 486], [688, 474], [660, 392], [724, 520], [158, 250]] as const;
  return {
    a: one,
    b: two,
    fly: { reach: 2, rise: 1.8, fall: 1, flutter: 18, size: 19, life: 2.1, spin: 0.6, flip: true },
    draw(ctx, t, A, dx, dy) {
      const X = f.x + dx;
      const Y = f.y + dy;
      for (let i = 0; i < hoard.length; i++) {
        const [x, y] = hoard[i]!;
        const p = Math.max(0, Math.sin(t * 1.4 + i * 1.9));
        at(ctx, twinkle, X + x * f.k, Y + y * f.k, 30 * s * p, A * p * p);
      }
      for (let i = 0; i < 8; i++) {
        const q = frac(t * (0.045 + noise(i, 1) * 0.03) + noise(i, 2));
        const side = i % 2 ? 0.7 + noise(i, 3) * 0.28 : 0.02 + noise(i, 3) * 0.28;
        turned(ctx, i % 3 ? one : two, side * g.W + Math.sin(t * 0.9 + i * 1.7) * 20 * s + dx * 2, g.top + q * (g.backY - g.top),
          (0.66 + noise(i, 4) * 0.45) * s, Math.sin(t * 0.8 + i) * 0.9, Math.cos(t * 2.2 + i * 1.3), A * Math.min(1, Math.min(q * 8, (1 - q) * 6)));
      }
    },
    front(ctx, t, A, dx, hem) {
      for (let i = 0; i < 2; i++) {
        const x = (i ? 0.665 : 0.245) * g.W + dx * 2;
        const y = hem - 16 * s;
        const sway = Math.sin(t * 1.25 + i * 1.8) * (0.09 + play.wind * 0.3);
        const reach = 64 * 0.86 * s;
        ctx.globalCompositeOperation = 'lighter';
        at(ctx, lights, x - Math.sin(sway) * reach, y + Math.cos(sway) * reach, (128 + 10 * Math.sin(t * 3 + i)) * s, A * 0.7);
        ctx.globalCompositeOperation = 'source-over';
        turned(ctx, lantern, x, y, 0.86 * s, sway, 1, A);
      }
    },
  };
};

/** The night moon: stars fall, crystals breathe, small moon rocks hang over the craters. */
const moon: Maker = (g, f, dpr) => {
  const s = g.s;
  // painted at the angle it falls at, so nothing is turned while it crosses
  const fall = sprite(96, 60, 10, 50, dpr, (c) => {
    const tail = c.createLinearGradient(0, 0, 80, -42);
    tail.addColorStop(0, 'rgba(230,252,255,1)');
    tail.addColorStop(0.3, 'rgba(120,226,255,0.6)');
    tail.addColorStop(1, 'rgba(120,226,255,0)');
    poly(c, [[-1.6, -3], [80, -42], [1.6, 3]]);
    c.fillStyle = tail;
    c.fill();
    glow(c, 0, 0, 10, '190,244,255', 1);
    sparkle(c, 0, 0, 9, '#ffffff');
  });
  const pulse = halo('110,226,255');
  const rock = sprite(44, 36, 22, 18, dpr, (c) => {
    poly(c, [[-17, -2], [-10, -12], [3, -14], [15, -7], [18, 3], [9, 12], [-6, 13], [-15, 7]]);
    const grad = c.createLinearGradient(-14, -14, 14, 14);
    grad.addColorStop(0, '#a9bfe6');
    grad.addColorStop(0.5, '#5c76ae');
    grad.addColorStop(1, '#27376a');
    c.fillStyle = grad;
    c.fill();
    ink(c, 1.5, 'rgba(12,18,48,0.8)');
    for (const [x, y, r] of [[-5, -4, 3.6], [7, 1, 2.6], [-3, 6, 2]] as const) {
      oval(c, x, y, r, r * 0.75);
      c.fillStyle = 'rgba(28,42,92,0.65)';
      c.fill();
    }
    poly(c, [[-12, -8], [-8, -11], [2, -12.4]], false);
    ink(c, 1.4, 'rgba(236,246,255,0.85)');
  });
  const twinkle = sprite(32, 32, 16, 16, dpr, (c) => {
    glow(c, 0, 0, 12, '160,232,255', 0.8);
    sparkle(c, 0, 0, 15, 'rgba(214,246,255,0.95)');
    sparkle(c, 0, 0, 8, '#ffffff');
  });
  const lights = [[709, 400, 170], [97, 452, 84], [52, 536, 100], [742, 572, 90], [184, 268, 190]] as const;
  return {
    a: fall,
    b: twinkle,
    fly: { reach: 1.1, rise: 0, fall: 0, flutter: 0, size: 84, life: 1.15, across: true, light: true },
    draw(ctx, t, A, dx, dy) {
      const X = f.x + dx;
      const Y = f.y + dy;
      const span = g.backY - g.top;
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < lights.length; i++) {
        const [x, y, size] = lights[i]!;
        const p = 0.5 + 0.5 * Math.sin(t * 1.2 + i * 1.6);
        at(ctx, pulse, X + x * f.k, Y + y * f.k, size * f.k * (1.05 + p * 0.45), A * (0.16 + 0.46 * p));
      }
      ctx.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 3; i++) {
        const q = frac(t / (4.1 + i * 1.7) + i * 0.37) * (4.1 + i * 1.7) * 0.95;
        if (q >= 1) continue;
        at(ctx, fall, g.W * (1.1 - q * (0.95 + i * 0.12)) + dx, g.top + (0.02 + i * 0.09 + q * 0.52) * span, (96 - i * 16) * s, A * Math.min(1, Math.sin(q * Math.PI) * 1.7));
      }
      for (let i = 0; i < 4; i++) {
        const x = (i % 2 ? 0.66 + i * 0.05 : 0.24 + i * 0.06) * g.W + dx * (1.6 + i * 0.3);
        const y = g.top + (0.34 + noise(i, 8) * 0.26) * span + Math.sin(t * 0.7 + i * 2) * 8 * s;
        turned(ctx, rock, x, y, (0.7 - i * 0.12) * s, t * (i % 2 ? 0.12 : -0.16) + i, 1, A);
      }
    },
  };
};

/** The lagoon: rings of light open on the water, fish slide under it, and one leaps when the player hits well. */
const lagoon: Maker = (g, f, dpr) => {
  const s = g.s;
  const ring = sprite(96, 30, 48, 15, 1, (c) => {
    for (const [k, w, a] of [[1, 3.6, 0.35], [0.98, 1.6, 0.95], [0.6, 1.3, 0.5]] as const) {
      oval(c, 0, 0, 44 * k, 11.5 * k);
      ink(c, w, `rgba(236,255,252,${a})`);
    }
  });
  const shadowFish = (bend: number): Sprite => sprite(64, 30, 32, 15, 1, (c) => {
    c.fillStyle = 'rgba(6,58,84,0.62)';
    c.beginPath();
    c.moveTo(26, 0);
    c.bezierCurveTo(16, -9, 0, -8, -14, bend * 0.4);
    c.lineTo(-28, -8 + bend);
    c.lineTo(-24, bend);
    c.lineTo(-28, 8 + bend);
    c.lineTo(-14, bend * 0.4);
    c.bezierCurveTo(0, 8, 16, 9, 26, 0);
    c.fill();
  });
  const left = shadowFish(-3);
  const right = shadowFish(3);
  const glint = halo('240,255,250');
  const drop = seed('232,252,255', 4, dpr);
  const bubble = sprite(24, 24, 12, 12, dpr, (c) => {
    circle(c, 0, 0, 9);
    c.fillStyle = 'rgba(214,250,255,0.35)';
    c.fill();
    ink(c, 1.5, 'rgba(255,255,255,0.9)');
    circle(c, -3.2, -3.4, 2.2);
    c.fillStyle = '#ffffff';
    c.fill();
  });
  const fish = sprite(56, 34, 28, 17, dpr, (c) => {
    poly(c, [[-14, 0], [-26, -10], [-22, 0], [-26, 10]]);
    c.fillStyle = '#ff9a3c';
    c.fill();
    ink(c, 1.5, 'rgba(90,34,8,0.8)');
    poly(c, [[-4, -8], [4, -15], [9, -7]]);
    c.fillStyle = '#ffb84e';
    c.fill();
    ink(c, 1.4, 'rgba(90,34,8,0.8)');
    c.beginPath();
    c.moveTo(24, 1);
    c.bezierCurveTo(16, -11, -2, -12, -16, 0);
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
    circle(c, 16, -2, 2.6);
    c.fillStyle = '#ffffff';
    c.fill();
    circle(c, 16.6, -2, 1.5);
    c.fillStyle = '#22150e';
    c.fill();
  });
  const up = gull(true, dpr);
  const down = gull(false, dpr);
  const leap = (ctx: Ctx, x: number, y: number, dir: number, q: number, high: number, k: number, A: number): void => {
    if (q <= 0 || q >= 1.3) return;
    if (q < 1) {
      const climb = 4 * q * (1 - q);
      turned(ctx, fish, x + dir * (q - 0.5) * 84 * s, y - climb * high, k * s, (q - 0.5) * 2.1 * dir, dir, A);
    }
    // a ring and a few drops where it leaves the water, and again where it goes back in
    for (let i = 0; i < 2; i++) {
      const e = (q - i) / (i ? 0.3 : 0.45);
      if (e <= 0 || e >= 1) continue;
      const sx = x + dir * (i ? 42 : -42) * s;
      at(ctx, ring, sx, y, (24 + e * 62) * s, A * (1 - e));
      for (let j = 0; j < 4; j++) {
        at(ctx, drop, sx + (j - 1.5) * e * 13 * s, y - Math.sin(e * Math.PI) * (12 + (j % 2) * 12) * s, 11 * s, A * (1 - e));
      }
    }
  };
  return {
    a: bubble,
    b: drop,
    fly: { reach: 1.9, rise: 2, fall: 0.5, flutter: 13, size: 18, life: 1.9 },
    draw(ctx, t, A, dx, dy) {
      const Y = f.y + dy;
      gulls(ctx, g, up, down, t, A, Y + 176 * f.k);
      for (let i = 0; i < 3; i++) {
        const a = t * (0.26 + i * 0.05) * (i === 1 ? -1 : 1) + i * 2.1;
        const x = g.W * (i === 1 ? 0.84 : 0.2 + i * 0.09) + Math.cos(a) * g.W * 0.17 + dx;
        const y = Y + (512 + i * 20 + Math.sin(a) * 15) * f.k;
        const dir = Math.sin(a) * (i === 1 ? -1 : 1) > 0 ? -1 : 1;
        turned(ctx, frac(t * 1.7 + i * 0.3) < 0.5 ? left : right, x, y, (0.72 - i * 0.12) * s, Math.cos(a) * 0.12, dir * (0.35 + 0.65 * Math.abs(Math.sin(a))), A * 0.85);
      }
      for (let i = 0; i < 6; i++) {
        const run = t * (0.26 + noise(i, 4) * 0.12) + noise(i, 2);
        const q = frac(run);
        const n = Math.floor(run);
        const x = (i % 2 ? 0.68 + noise(i, n) * 0.3 : 0.02 + noise(i, n) * 0.34) * g.W + dx;
        at(ctx, ring, x, Y + (488 + noise(i + 7, n) * 76) * f.k, (20 + q * 66) * s, A * Math.sin(q * Math.PI) * 0.75);
      }
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 5; i++) {
        const p = Math.max(0, Math.sin(t * 1.3 + i * 2.2));
        const y = Y + (482 + i * 19) * f.k;
        ctx.globalAlpha = A * p * p * 0.55;
        ctx.drawImage(glint.c, (i % 2 ? 0.7 + i * 0.04 : 0.06 + i * 0.07) * g.W + dx - 26 * s, y - 3 * s, 52 * s, 6 * s);
      }
      ctx.globalCompositeOperation = 'source-over';
      const q = frac(t / 9 + 0.7) * 9;
      leap(ctx, g.W * (Math.floor(t / 9 + 0.7) % 2 ? 0.83 : 0.2), Y + 520 * f.k, Math.floor(t / 9 + 0.7) % 2 ? -1 : 1, q, 52 * s, 0.7, A);
    },
    event(ctx, age, A, big) {
      const y = f.y + 520 * f.k;
      leap(ctx, g.W * 0.2, y, 1, age / 0.95, 74 * s, 0.9, A);
      if (!big) return;
      leap(ctx, g.W * 0.82, y, -1, (age - 0.22) / 0.95, 92 * s, 1, A);
      leap(ctx, g.W * 0.27, y + 8 * s, 1, (age - 0.55) / 0.95, 62 * s, 0.75, A);
      leap(ctx, g.W * 0.76, y + 8 * s, -1, (age - 0.8) / 0.95, 70 * s, 0.75, A);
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

  /** After the bench and the canopy are drawn. */
  front(ctx: Ctx, t: number, A: number, dx: number, hem: number): void {
    if (!this.sign.front) return;
    ctx.save();
    this.sign.front(ctx, t, A, dx, hem);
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
