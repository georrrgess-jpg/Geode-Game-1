/** The six gem-bought special hammers, each with its own silhouette, material and idle flourish. */
import { INK } from '../shared/theme';
import {
  cel, disc, glow, heartPath, inkStroke, poly, roundRect, sparkle, starPath, TAU, type Ctx, type Trace,
} from './fxMath';
import { gloss, inkLine, plate, rivet, sweep, type HammerDesign } from './hammerParts';

// ---------- Magnet Mallet: a horseshoe magnet ----------
const magnetOutline: Trace = (c) => {
  c.moveTo(-32, -28);
  c.lineTo(4, -28);
  c.arc(4, 0, 28, -Math.PI / 2, Math.PI / 2);
  c.lineTo(-32, 28);
  c.lineTo(-32, 9);
  c.lineTo(4, 9);
  c.arc(4, 0, 9, Math.PI / 2, -Math.PI / 2, true);
  c.lineTo(-32, -9);
  c.closePath();
};

function zig(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, bend: number, seed: number): void {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  for (let i = 1; i < 5; i++) {
    const k = i / 5;
    const j = Math.sin(seed * 9.1 + i * 4.7) * 3.2;
    ctx.lineTo(x1 + (x2 - x1) * k + Math.sin(k * Math.PI) * bend + j, y1 + (y2 - y1) * k + j * 0.5);
  }
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

const magnet: HammerDesign = {
  face: 33,
  accent: '#3B82F6',
  aura: '#3B82F6',
  handle: {
    wood: { base: '#B9C4DA', dark: '#7F8AA8', light: '#EEF3FF' },
    wrap: '#1F4FB8', wrapDark: '#12337E',
    cap: { base: '#E0435A', dark: '#A31F38', light: '#FF8D9D' },
  },
  outline: magnetOutline,
  head(ctx, lw) {
    cel(ctx, magnetOutline, [-32, -28, 64, 56], { base: '#3B82F6', dark: '#1F55C0', light: '#8CC0FF' }, lw);
    // silver pole tips
    for (const y of [-28, 9]) {
      plate(ctx, -32, y, 15, 19, 1.5, { base: '#DCE3F2', dark: '#9AA5C0', light: '#FFFFFF' }, lw);
      inkLine(ctx, [-27, y + 3, -27, y + 16], 1.2, '#8F9AB8');
    }
    // red accent stripe
    ctx.strokeStyle = '#FF5470';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-14, -18.5);
    ctx.lineTo(4, -18.5);
    ctx.arc(4, 0, 18.5, -Math.PI / 2, Math.PI / 2);
    ctx.lineTo(-14, 18.5);
    ctx.stroke();
    gloss(ctx, -12, -23.5, 6, -23.5, 2.8, 0.8);
    rivet(ctx, 22.5, 0, 3, '#FFE08A', lw);
  },
  front(ctx, _lw, t) {
    const frame = Math.floor(t * 12);
    const pulse = 0.55 + 0.45 * Math.sin(t * 5);
    ctx.lineCap = 'round';
    ctx.strokeStyle = `rgba(150,220,255,${0.45 + 0.5 * pulse})`;
    ctx.lineWidth = 2.2;
    zig(ctx, -33, -18, -33, 18, -12, frame);
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 1;
    zig(ctx, -33, -18, -33, 18, -12, frame);
    // field lines drawn toward the poles
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 2; i++) {
      const p = (t * 0.9 + i * 0.5) % 1;
      ctx.strokeStyle = `rgba(120,190,255,${(1 - Math.abs(p - 0.5) * 2) * 0.85})`;
      const rr = 30 - p * 14;
      ctx.beginPath();
      ctx.arc(-32, 0, rr, Math.PI * 0.68, Math.PI * 1.32);
      ctx.stroke();
    }
    const a = (t * 1.3) % 1;
    sparkle(ctx, -54 + a * 22, Math.sin(a * 9) * 8, 5 * (1 - a), '#FFE680');
  },
};

// ---------- Streak-Guard: hammer block carrying an emerald shield ----------
const shield: Trace = (c) => {
  c.moveTo(0, -29);
  c.quadraticCurveTo(12, -23, 23, -24);
  c.quadraticCurveTo(24, 10, 0, 30);
  c.quadraticCurveTo(-24, 10, -23, -24);
  c.quadraticCurveTo(-12, -23, 0, -29);
  c.closePath();
};

const guardOutline: Trace = (c) => {
  roundRect(c, -33, -15, 66, 30, 6);
  shield(c);
};

const guard: HammerDesign = {
  face: 33,
  accent: '#10B981',
  aura: '#10B981',
  handle: {
    wood: { base: '#D9C9A3', dark: '#A8966E', light: '#FFF2CF' },
    wrap: '#0E7C5A', wrapDark: '#075239',
    cap: { base: '#FFC93C', dark: '#C9820C', light: '#FFF0A0' },
  },
  outline: guardOutline,
  behind(ctx, _lw, t) {
    const p = (t * 0.55) % 1;
    ctx.strokeStyle = `rgba(94,255,190,${(1 - p) * 0.75})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    starPath(ctx, 0, 0, 30 + p * 18, 30 + p * 18, 3, -Math.PI / 2);
    ctx.stroke();
  },
  head(ctx, lw, t) {
    plate(ctx, -33, -14, 66, 28, 6, { base: '#B8C3D6', dark: '#7D89A2', light: '#F0F5FF' }, lw);
    for (const x of [-33, 23]) {
      plate(ctx, x, -17, 10, 34, 3, { base: '#8E9BB5', dark: '#5E6A84', light: '#CBD5EA' }, lw);
    }
    cel(ctx, shield, [-24, -29, 48, 59], { base: '#FFC93C', dark: '#C9820C', light: '#FFF0A0' }, lw);
    ctx.save();
    ctx.scale(0.76, 0.76);
    cel(ctx, shield, [-24, -29, 48, 59], { base: '#12B981', dark: '#077A55', light: '#66F0BC' }, lw * 1.1);
    ctx.restore();
    // streak flame-check emblem
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-8, -1);
    ctx.lineTo(-2.5, 6);
    ctx.lineTo(9, -9);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 4.2;
    ctx.stroke();
    sweep(ctx, shield, t, 3, 0.55);
    rivet(ctx, -28, 0, 2.2, '#FFE9A0', lw);
    rivet(ctx, 28, 0, 2.2, '#FFE9A0', lw);
  },
};

// ---------- Fever Crusher: toothed furnace block with living flames ----------
const feverOutline: Trace = (c) =>
  poly(c, [
    -28, -21, -16, -21, -11, -28, -3, -21, 22, -23, 32, -14, 32, 15, 22, 23, -28, 21,
    -28, 17, -41, 12, -29, 7, -41, 0, -29, -7, -41, -12, -28, -17,
  ]);

function flame(ctx: Ctx, x: number, y: number, w: number, h: number, sway: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - w, y);
  ctx.quadraticCurveTo(x - w * 0.9, y - h * 0.55, x + sway, y - h);
  ctx.quadraticCurveTo(x + w * 0.25, y - h * 0.5, x + w * 0.55 + sway * 0.4, y - h * 0.68);
  ctx.quadraticCurveTo(x + w * 1.2, y - h * 0.3, x + w, y);
  ctx.closePath();
  ctx.fill();
}

const fever: HammerDesign = {
  face: 40,
  accent: '#F59E0B',
  aura: '#FF6A1A',
  handle: {
    wood: { base: '#5C3A35', dark: '#38201E', light: '#8C5B50' },
    wrap: '#E8641A', wrapDark: '#98360A',
    cap: { base: '#F59E0B', dark: '#B45309', light: '#FFD36B' },
  },
  outline: feverOutline,
  behind(ctx, lw, t) {
    const xs = [-17, -2, 14, 25];
    for (let i = 0; i < xs.length; i++) {
      const h = 17 + 9 * Math.sin(t * 9 + i * 1.9) + (i === 1 ? 8 : 0);
      const sway = 3 + Math.sin(t * 7 + i * 3) * 3;
      flame(ctx, xs[i]!, -18, 9, h, sway, '#FF5A14');
      inkStroke(ctx, lw * 0.6, 'rgba(120,30,0,0.8)');
      flame(ctx, xs[i]!, -18, 5.5, h * 0.68, sway * 0.7, '#FFC22E');
      flame(ctx, xs[i]!, -18, 2.6, h * 0.4, sway * 0.4, '#FFF4B0');
    }
  },
  head(ctx, lw, t) {
    cel(ctx, feverOutline, [-41, -28, 73, 51], { base: '#6B2A2A', dark: '#431418', light: '#A14A3C' }, lw);
    // molten fissures
    const heat = 0.5 + 0.5 * Math.sin(t * 3.4);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const cracks = [
      [-28, -5, -18, -1, -13, -10, -3, -6, 3, -16],
      [-18, -1, -15, 9, -5, 12, -2, 20],
      [-3, -6, 8, 3, 7, 11, 18, 16],
      [8, 3, 19, -4, 30, -3],
    ];
    for (const pass of [0, 1]) {
      ctx.strokeStyle = pass === 0 ? '#FF6A10' : '#FFE066';
      ctx.lineWidth = pass === 0 ? 4.2 + heat : 1.6 + heat * 0.6;
      for (const pts of cracks) {
        ctx.beginPath();
        ctx.moveTo(pts[0]!, pts[1]!);
        for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i]!, pts[i + 1]!);
        ctx.stroke();
      }
    }
    // steel teeth
    for (const y of [-12, 0, 12]) {
      cel(ctx, (c) => poly(c, [-28, y - 6, -42, y, -28, y + 6]), [-42, y - 6, 14, 12],
        { base: '#FFB43C', dark: '#C05A0A', light: '#FFE9A0' }, lw * 0.85);
    }
    plate(ctx, 20, -25, 9, 50, 3, { base: '#4A4250', dark: '#2C2632', light: '#7A6F84' }, lw);
    rivet(ctx, 24.5, -16, 2.2, '#FFC93C', lw);
    rivet(ctx, 24.5, 16, 2.2, '#FFC93C', lw);
    gloss(ctx, -22, -17, -12, -17.5, 2.6, 0.45);
  },
  front(ctx, _lw, t) {
    for (let i = 0; i < 4; i++) {
      const p = (t * 0.8 + i * 0.25) % 1;
      const x = -20 + i * 14 + Math.sin(t * 3 + i) * 4;
      disc(ctx, x, -24 - p * 32, 2.4 * (1 - p), p < 0.5 ? '#FFE066' : '#FF7A1F');
    }
  },
};

// ---------- Prism Cutter: a brilliant-cut pink gem ----------
const prismOutline: Trace = (c) => poly(c, [-43, 0, -8, -27, 17, -23, 30, -10, 30, 10, 17, 23, -8, 27]);

const prism: HammerDesign = {
  face: 41,
  accent: '#EC4899',
  aura: '#EC4899',
  handle: {
    wood: { base: '#F3C6BA', dark: '#C08A82', light: '#FFE9E2' },
    wrap: '#7A2457', wrapDark: '#4E1338',
    cap: { base: '#EC4899', dark: '#A61E66', light: '#FF9CCB' },
  },
  outline: prismOutline,
  behind(ctx, _lw, t) {
    const colors = ['255,90,90', '255,190,60', '120,240,130', '90,200,255', '190,130,255'];
    const open = 0.5 + 0.5 * Math.sin(t * 1.4);
    for (let i = 0; i < colors.length; i++) {
      const a = Math.PI + (i - 2) * (0.13 + open * 0.08);
      const len = 26 + 7 * Math.sin(t * 3 + i);
      const g = ctx.createLinearGradient(-40, 0, -40 + Math.cos(a) * len, Math.sin(a) * len);
      g.addColorStop(0, `rgba(${colors[i]},0.95)`);
      g.addColorStop(1, `rgba(${colors[i]},0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-40, 0);
      ctx.lineTo(-40 + Math.cos(a - 0.07) * len, Math.sin(a - 0.07) * len);
      ctx.lineTo(-40 + Math.cos(a + 0.07) * len, Math.sin(a + 0.07) * len);
      ctx.closePath();
      ctx.fill();
    }
  },
  head(ctx, lw, t) {
    ctx.beginPath();
    prismOutline(ctx);
    ctx.fillStyle = '#F45BA8';
    ctx.fill();
    const facets: Array<[number[], string]> = [
      [[-43, 0, -8, -27, -10, -9], '#FFC1E0'],
      [[-43, 0, -10, -9, -10, 9], '#FF85C2'],
      [[-43, 0, -10, 9, -8, 27], '#C22A78'],
      [[-8, -27, 17, -23, 9, -11, -10, -9], '#FF9ACD'],
      [[17, -23, 30, -10, 9, -11], '#FFD6EC'],
      [[-10, -9, 9, -11, 9, 11, -10, 9], '#EC4899'],
      [[30, -10, 30, 10, 9, 11, 9, -11], '#D43586'],
      [[-10, 9, 9, 11, 17, 23, -8, 27], '#A81F68'],
      [[9, 11, 30, 10, 17, 23], '#8E1656'],
    ];
    const lit = Math.floor(t * 3) % facets.length;
    for (let i = 0; i < facets.length; i++) {
      ctx.beginPath();
      poly(ctx, facets[i]![0]);
      ctx.fillStyle = facets[i]![1];
      ctx.fill();
      if (i === lit) {
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fill();
      }
      inkStroke(ctx, 0.9, 'rgba(255,230,245,0.8)');
    }
    ctx.beginPath();
    prismOutline(ctx);
    inkStroke(ctx, lw);
    // rose-gold setting
    plate(ctx, -7.5, -30, 13, 60, 4, { base: '#F2A98F', dark: '#BD6A55', light: '#FFDCCB' }, lw);
    disc(ctx, -1, -20, 2.6, '#FFFFFF');
    disc(ctx, -1, 20, 2.6, '#FFE4F2');
    sparkle(ctx, -1, 0, 6.5 + Math.sin(t * 4) * 1.2, '#FFFFFF', t * 0.6);
  },
  front(ctx, _lw, t) {
    const spots = [[-28, -20], [22, -26], [34, 16]] as const;
    for (let i = 0; i < spots.length; i++) {
      const p = Math.max(0, Math.sin(t * 2.6 + i * 2.4) - 0.55) / 0.45;
      sparkle(ctx, spots[i]![0], spots[i]![1], 7.5 * p, '#FFFFFF');
    }
  },
};

// ---------- Lucky Gavel: purple lacquer, gold bands, clover medallion ----------
const luckyOutline: Trace = (c) => {
  roundRect(c, -35, -23, 15, 46, 6);
  roundRect(c, -22, -16, 44, 32, 3);
  roundRect(c, 20, -23, 15, 46, 6);
};

function clover(ctx: Ctx, x: number, y: number, s: number, rot: number, fill: string, lw: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    heartPath(ctx, 0, -s * 0.72, s * 0.62);
    ctx.fillStyle = fill;
    ctx.fill();
    inkStroke(ctx, lw);
  }
  disc(ctx, 0, 0, s * 0.2, '#D6FFE6');
  ctx.restore();
}

const LACQUER = { base: '#8B5CF6', dark: '#5B33C0', light: '#C4A6FF' };
const LGOLD = { base: '#FFC93C', dark: '#C9820C', light: '#FFF0A0' };

const lucky: HammerDesign = {
  face: 35,
  accent: '#8B5CF6',
  aura: '#8B5CF6',
  handle: {
    wood: { base: '#5B3BA8', dark: '#39236F', light: '#8A67DD' },
    wrap: '#1F9D63', wrapDark: '#0F653E',
    cap: LGOLD,
  },
  outline: luckyOutline,
  head(ctx, lw, t) {
    plate(ctx, -23, -16, 46, 32, 3, LACQUER, lw);
    for (const x of [-35, 20]) {
      plate(ctx, x, -23, 15, 46, 6, LACQUER, lw);
      plate(ctx, x + 4.5, -23.5, 6, 47, 2, LGOLD, lw * 0.75);
    }
    gloss(ctx, -32, -16, -32, 4, 2.6, 0.6);
    gloss(ctx, 23.5, -16, 23.5, -2, 2.6, 0.6);
    ctx.beginPath();
    ctx.arc(0, 0, 13.5, 0, TAU);
    ctx.fillStyle = '#FFD452';
    ctx.fill();
    inkStroke(ctx, lw * 0.85);
    disc(ctx, 0, 0, 10, '#FFF3C4');
    clover(ctx, 0, 0, 8, Math.sin(t * 1.3) * 0.25, '#22B866', lw * 0.45);
    sweep(ctx, luckyOutline, t, 3.4, 0.5);
  },
  front(ctx, lw, t) {
    for (let i = 0; i < 3; i++) {
      const p = (t * 0.38 + i / 3) % 1;
      const x = -34 + i * 32 + Math.sin(t * 2 + i * 2) * 6;
      ctx.globalAlpha = Math.sin(p * Math.PI);
      clover(ctx, x, -20 - p * 17, 4.6, p * 2.4 + i, '#46E08C', lw * 0.4);
      sparkle(ctx, x + 11, -16 - p * 20, 4, '#FFF3A0');
    }
    ctx.globalAlpha = 1;
  },
};

// ---------- Cosmic Breaker: a veined meteor with a ring and a moonlet ----------
const rock: Trace = (c) =>
  poly(c, [-37, -4, -29, -20, -12, -27, 6, -24, 22, -27, 32, -12, 34, 6, 24, 22, 6, 28, -14, 23, -30, 18]);

function ring(ctx: Ctx, front: boolean, lw: number): void {
  ctx.save();
  ctx.rotate(-0.32);
  ctx.beginPath();
  ctx.ellipse(0, 1, 45, 13, 0, front ? 0 : Math.PI, front ? Math.PI : TAU);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.6 + lw;
  ctx.stroke();
  ctx.strokeStyle = '#FFD24A';
  ctx.lineWidth = 4.6;
  ctx.stroke();
  ctx.strokeStyle = '#FFF4B8';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();
}

function moonlet(ctx: Ctx, t: number, front: boolean, lw: number): void {
  const a = t * 1.9;
  if (Math.sin(a) >= 0 !== front) return;
  const x0 = Math.cos(a) * 45;
  const y0 = Math.sin(a) * 13 + 1;
  const x = x0 * Math.cos(-0.32) - y0 * Math.sin(-0.32);
  const y = x0 * Math.sin(-0.32) + y0 * Math.cos(-0.32);
  glow(ctx, x, y, 12, '#00E5FF', 0.8);
  ctx.beginPath();
  ctx.arc(x, y, 5, 0, TAU);
  ctx.fillStyle = '#BDF9FF';
  ctx.fill();
  inkStroke(ctx, lw * 0.6);
}

const cosmic: HammerDesign = {
  face: 37,
  accent: '#00E5FF',
  aura: '#00B8FF',
  handle: {
    wood: { base: '#2E2A68', dark: '#1B1844', light: '#56509E' },
    wrap: '#141237', wrapDark: '#211E52', rings: '#00E5FF',
    cap: { base: '#FFD24A', dark: '#C08A10', light: '#FFF2A8' },
  },
  outline: rock,
  behind(ctx, lw, t) {
    moonlet(ctx, t, false, lw);
    ring(ctx, false, lw);
  },
  head(ctx, lw, t) {
    cel(ctx, rock, [-37, -27, 71, 55], { base: '#322C78', dark: '#1C184C', light: '#5E55B4' }, lw);
    ctx.save();
    ctx.beginPath();
    rock(ctx);
    ctx.clip();
    glow(ctx, -8, -6, 26, '#C455FF', 0.55);
    for (const [x, y, r] of [[-22, -8, 6], [14, -15, 5], [18, 10, 7], [-9, 15, 4]] as const) {
      disc(ctx, x, y, r, '#17133F');
      ctx.strokeStyle = '#6F66C8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(x, y, r - 0.6, 0.15, 2.6);
      ctx.stroke();
    }
    const beat = 0.5 + 0.5 * Math.sin(t * 3);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const pass of [0, 1]) {
      ctx.strokeStyle = pass === 0 ? `rgba(0,229,255,${0.55 + beat * 0.35})` : '#EAFFFF';
      ctx.lineWidth = pass === 0 ? 4 + beat : 1.4;
      ctx.beginPath();
      ctx.moveTo(-36, -2);
      ctx.lineTo(-19, 2);
      ctx.lineTo(-8, -10);
      ctx.lineTo(4, -5);
      ctx.lineTo(9, -24);
      ctx.moveTo(-8, -10);
      ctx.lineTo(-14, -26);
      ctx.moveTo(4, -5);
      ctx.lineTo(8, 12);
      ctx.lineTo(1, 28);
      ctx.moveTo(8, 12);
      ctx.lineTo(33, 4);
      ctx.stroke();
    }
    ctx.restore();
    for (let i = 0; i < 4; i++) {
      const p = 0.5 + 0.5 * Math.sin(t * 2.4 + i * 1.7);
      sparkle(ctx, [-20, 20, -2, 24][i]!, [12, -4, 6, 16][i]!, 2 + p * 2.6, '#FFFFFF');
    }
  },
  front(ctx, lw, t) {
    ring(ctx, true, lw);
    moonlet(ctx, t, true, lw);
    sparkle(ctx, -33, -28, 6 * Math.max(0, Math.sin(t * 2.3)), '#BDF9FF');
  },
};

export const SPECIAL_DESIGNS = { magnet, guard, fever, prism, lucky, cosmic };
