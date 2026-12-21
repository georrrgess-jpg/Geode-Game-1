/** The five level looks of the standard hammer. */
import { INK } from '../shared/theme';
import { cel, disc, gearPath, glow, inkStroke, poly, roundRect, sparkle, TAU, type Ctx, type Trace } from './fxMath';
import { gloss, inkLine, plate, rivet, sweep, type HammerDesign } from './hammerParts';

// ---------- Wood Mallet ----------
const woodOutline: Trace = (c) => {
  c.moveTo(-26, -17);
  c.quadraticCurveTo(0, -22, 26, -17);
  c.quadraticCurveTo(31, 0, 26, 17);
  c.quadraticCurveTo(0, 22, -26, 17);
  c.quadraticCurveTo(-32, 0, -26, -17);
  c.closePath();
};

const wood: HammerDesign = {
  face: 29,
  accent: '#E3A45C',
  aura: null,
  handle: {
    wood: { base: '#C08A4E', dark: '#94612F', light: '#E2B577' },
    wrap: '#8B5A3C', wrapDark: '#5F3A24',
    cap: { base: '#A86F3A', dark: '#7A4B22', light: '#D29B60' },
  },
  outline: woodOutline,
  head(ctx, lw) {
    cel(ctx, woodOutline, [-30, -21, 60, 42], { base: '#C98D4B', dark: '#9A6330', light: '#E9B872' }, lw);
    ctx.save();
    ctx.beginPath();
    woodOutline(ctx);
    ctx.clip();
    ctx.strokeStyle = 'rgba(92,54,24,0.55)';
    ctx.lineWidth = 1.3;
    const grain = [-12, -7, -1, 6, 12];
    for (let i = 0; i < grain.length; i++) {
      const y = grain[i]!;
      ctx.beginPath();
      ctx.moveTo(-22, y);
      ctx.bezierCurveTo(-8, y - 3, 6, y + 3, 26, y - 1 + (i % 2) * 2);
      ctx.stroke();
    }
    ctx.restore();
    // end grain on the striking face
    ctx.beginPath();
    ctx.ellipse(-23.5, 0, 7.5, 16.5, 0, 0, TAU);
    ctx.fillStyle = '#E8BC7E';
    ctx.fill();
    inkStroke(ctx, lw * 0.85);
    ctx.strokeStyle = '#A8723D';
    ctx.lineWidth = 1.2;
    for (const k of [0.68, 0.4, 0.14]) {
      ctx.beginPath();
      ctx.ellipse(-23.5 + (1 - k), 0.5, 7.5 * k, 16.5 * k, 0, 0, TAU);
      ctx.stroke();
    }
    // iron bands
    for (const x of [-11, 14]) {
      plate(ctx, x, -20.5, 7, 41, 2.5, { base: '#6D6A7C', dark: '#4A475A', light: '#A7A4B8' }, lw * 0.85);
      rivet(ctx, x + 3.5, -13, 1.7, '#D8D5E4', lw);
      rivet(ctx, x + 3.5, 13, 1.7, '#D8D5E4', lw);
    }
    gloss(ctx, -5, -14, 8, -15, 3, 0.55);
    // wedge peg where the handle comes through
    ctx.beginPath();
    roundRect(ctx, -5, -24.5, 10, 6, 2);
    ctx.fillStyle = '#8B5A2F';
    ctx.fill();
    inkStroke(ctx, lw * 0.8);
  },
};

// ---------- Iron Pick ----------
const ironOutline: Trace = (c) => {
  c.moveTo(-42, 15);
  c.quadraticCurveTo(-27, -15, -6, -16);
  c.lineTo(14, -14);
  c.lineTo(18, -18);
  c.lineTo(31, -17);
  c.lineTo(31, 14);
  c.lineTo(18, 15);
  c.lineTo(14, 9);
  c.lineTo(-4, 8);
  c.quadraticCurveTo(-22, 5, -42, 15);
  c.closePath();
};

const iron: HammerDesign = {
  face: 36,
  accent: '#A9C3DB',
  aura: null,
  handle: {
    wood: { base: '#A8743F', dark: '#7C5029', light: '#CE9A62' },
    wrap: '#4C3B52', wrapDark: '#2E2236',
    cap: { base: '#7D8798', dark: '#566072', light: '#B9C3D4' },
  },
  outline: ironOutline,
  head(ctx, lw, t) {
    cel(ctx, ironOutline, [-42, -18, 73, 33], { base: '#8B97AC', dark: '#5B6579', light: '#C3CEE0' }, lw);
    gloss(ctx, -31, 0, -10, -11, 2.6, 0.9);
    gloss(ctx, 20, -12, 27, -12, 2.6, 0.8);
    inkLine(ctx, [18, -15, 18, 13], lw * 0.7);
    plate(ctx, -9, -19, 18, 34, 3.5, { base: '#575F73', dark: '#3A4053', light: '#8892AA' }, lw);
    rivet(ctx, 0, -11, 2.8, '#C9D2E4', lw);
    rivet(ctx, 0, 6, 2.8, '#C9D2E4', lw);
    sweep(ctx, ironOutline, t, 3.6, 0.55);
    const tw = Math.max(0, Math.sin(t * 1.7) - 0.86) / 0.14;
    sparkle(ctx, -37, 10, 9 * tw, '#FFFFFF');
  },
};

// ---------- Brass Artisan ----------
const brassOutline: Trace = (c) => {
  poly(c, [-33, -17, -23, -17, -20, -10, -12, -10, -12, -17, 12, -17, 12, -12, 17, -13]);
  c.moveTo(12, -13);
  c.bezierCurveTo(36, -18, 36, 18, 12, 13);
  c.lineTo(12, 17);
  c.lineTo(-12, 17);
  c.lineTo(-12, 10);
  c.lineTo(-20, 10);
  c.lineTo(-23, 17);
  c.lineTo(-33, 17);
  c.closePath();
};

const BRASS = { base: '#E0A93E', dark: '#AC7420', light: '#FBDD85' };

const brass: HammerDesign = {
  face: 33,
  accent: '#FFD166',
  aura: null,
  handle: {
    wood: { base: '#7B4630', dark: '#532C1F', light: '#A96A49' },
    wrap: '#2F6B62', wrapDark: '#1C463F',
    cap: BRASS,
  },
  outline: brassOutline,
  head(ctx, lw, t) {
    // neck, peen dome, striking plate, centre block
    plate(ctx, -24, -10.5, 14, 21, 3, BRASS, lw);
    cel(ctx, (c) => {
      c.moveTo(11, -13);
      c.bezierCurveTo(37, -19, 37, 19, 11, 13);
      c.closePath();
    }, [11, -16, 20, 32], BRASS, lw);
    gloss(ctx, 18, -9, 25, -5, 2.8, 0.9);
    cel(ctx, (c) => poly(c, [-33, -14, -29, -18, -22, -17, -22, 17, -29, 18, -33, 14]),
      [-33, -18, 11, 36], { base: '#EDBB52', dark: '#B67F27', light: '#FFE9A6' }, lw);
    plate(ctx, -13, -18, 26, 36, 6, BRASS, lw);
    inkLine(ctx, [-9, -13, 9, -13], 1.1, '#8A5A12');
    inkLine(ctx, [-9, 13, 9, 13], 1.1, '#8A5A12');
    // turning gear emblem
    ctx.beginPath();
    gearPath(ctx, 0, 0, 10.5, 8, t * 0.9);
    ctx.fillStyle = '#FFE7A0';
    ctx.fill();
    inkStroke(ctx, lw * 0.7);
    ctx.beginPath();
    ctx.arc(0, 0, 4.2, 0, TAU);
    ctx.fillStyle = '#2FB8A6';
    ctx.fill();
    inkStroke(ctx, lw * 0.6);
    disc(ctx, -1.3, -1.4, 1.3, '#FFFFFF');
    for (const x of [-27.5]) {
      rivet(ctx, x, -11, 1.6, '#FFF0BE', lw);
      rivet(ctx, x, 11, 1.6, '#FFF0BE', lw);
    }
    sweep(ctx, brassOutline, t + 1, 3.2, 0.6);
  },
};

// ---------- Golden Sledge ----------
const goldOutline: Trace = (c) =>
  poly(c, [-34, -16, -27, -24, -12, -22, 12, -22, 27, -24, 34, -16, 34, 16, 27, 24, 12, 22, -12, 22, -27, 24, -34, 16]);

const gold: HammerDesign = {
  face: 34,
  accent: '#FFD83D',
  aura: '#FFC93C',
  handle: {
    wood: { base: '#FFC93C', dark: '#C9820C', light: '#FFF0A0' },
    wrap: '#B4233F', wrapDark: '#76122A',
    cap: { base: '#FFC93C', dark: '#C9820C', light: '#FFF0A0' },
  },
  outline: goldOutline,
  head(ctx, lw, t) {
    cel(ctx, goldOutline, [-34, -24, 68, 48], { base: '#FFC728', dark: '#D08A0C', light: '#FFEE8E' }, lw);
    // bevelled end caps
    for (const s of [-1, 1]) {
      cel(ctx, (c) => poly(c, [s * 34, -16, s * 27, -24, s * 19, -22.5, s * 19, 22.5, s * 27, 24, s * 34, 16]),
        [s < 0 ? -34 : 19, -24, 15, 48], { base: '#FFD54A', dark: '#B87408', light: '#FFF6B8' }, lw * 0.85);
      rivet(ctx, s * 26, -13, 2.2, '#FFF4C0', lw);
      rivet(ctx, s * 26, 13, 2.2, '#FFF4C0', lw);
    }
    // inner engraved panel
    ctx.beginPath();
    roundRect(ctx, -14, -16, 28, 32, 6);
    ctx.fillStyle = '#E79E12';
    ctx.fill();
    inkStroke(ctx, lw * 0.7);
    // ruby
    const ruby: Trace = (c) => poly(c, [0, -13, 10, 0, 0, 13, -10, 0]);
    ctx.beginPath();
    ruby(ctx);
    ctx.fillStyle = '#E8234F';
    ctx.fill();
    ctx.fillStyle = '#FF7A95';
    ctx.beginPath();
    poly(ctx, [0, -13, -10, 0, 0, -2]);
    ctx.fill();
    ctx.fillStyle = '#9E0B33';
    ctx.beginPath();
    poly(ctx, [0, 13, 10, 0, 0, 2]);
    ctx.fill();
    ctx.beginPath();
    ruby(ctx);
    inkStroke(ctx, lw * 0.8);
    disc(ctx, -3, -4, 1.9, '#FFFFFF');
    gloss(ctx, -15, -19, 14, -19, 2.6, 0.75);
    sweep(ctx, goldOutline, t, 2.4, 0.75);
  },
  front(ctx, _lw, t) {
    const spots = [[-30, -24], [24, -30], [36, 12]] as const;
    for (let i = 0; i < spots.length; i++) {
      const p = Math.max(0, Math.sin(t * 2.2 + i * 2.1) - 0.6) / 0.4;
      sparkle(ctx, spots[i]![0], spots[i]![1], 8 * p, '#FFF9D6');
    }
  },
};

// ---------- Prism Plasma ----------
const plasmaOutline: Trace = (c) => poly(c, [-42, 0, -28, -20, 20, -22, 36, -8, 36, 8, 20, 22, -28, 20]);

const hue = (h: number, l: number, a = 1): string => `hsla(${Math.round(h) % 360},95%,${l}%,${a})`;

function orbitShard(ctx: Ctx, x: number, y: number, s: number, h: number, lw: number, rot: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  poly(ctx, [0, -s, s * 0.55, 0, 0, s, -s * 0.55, 0]);
  ctx.fillStyle = hue(h, 68);
  ctx.fill();
  inkStroke(ctx, lw * 0.7);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  poly(ctx, [0, -s, -s * 0.55, 0, 0, -s * 0.1]);
  ctx.fill();
  ctx.restore();
}

const plasma: HammerDesign = {
  face: 40,
  accent: '#7CF6FF',
  aura: '#8E6BFF',
  handle: {
    wood: { base: '#4A4468', dark: '#2C2844', light: '#7B73A8' },
    wrap: '#2C2844', wrapDark: '#3A3459', rings: '#7CF6FF',
    cap: { base: '#8E6BFF', dark: '#5B3BC4', light: '#C9B6FF' },
  },
  outline: plasmaOutline,
  behind(ctx, lw, t) {
    for (let i = 0; i < 3; i++) {
      const a = t * 1.6 + (i * TAU) / 3;
      if (Math.sin(a) < 0) orbitShard(ctx, Math.cos(a) * 42, Math.sin(a) * 24 - 2, 6.5, t * 50 + i * 120, lw, a);
    }
  },
  head(ctx, lw, t) {
    const h = 190 + 100 * (0.5 + 0.5 * Math.sin(t * 0.9));
    const g = ctx.createLinearGradient(-40, -18, 36, 18);
    g.addColorStop(0, hue(h - 20, 74));
    g.addColorStop(0.5, hue(h + 50, 66));
    g.addColorStop(1, hue(h + 110, 60));
    ctx.beginPath();
    plasmaOutline(ctx);
    ctx.fillStyle = g;
    ctx.fill();
    // facets
    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.42)';
    ctx.beginPath();
    poly(ctx, [-42, 0, -28, -20, 20, -22, 6, -7, -24, -6]);
    ctx.fill();
    ctx.fillStyle = 'rgba(40,20,110,0.34)';
    ctx.beginPath();
    poly(ctx, [-42, 0, -24, 7, 6, 8, 36, 8, 20, 22, -28, 20]);
    ctx.fill();
    ctx.restore();
    inkLine(ctx, [-42, 0, -24, -6, 6, -7, 20, -22], 1.1, 'rgba(255,255,255,0.85)');
    inkLine(ctx, [-24, -6, -24, 7, -28, 20], 1.1, 'rgba(255,255,255,0.6)');
    inkLine(ctx, [6, -7, 6, 8, 20, 22], 1.1, 'rgba(255,255,255,0.6)');
    ctx.beginPath();
    plasmaOutline(ctx);
    inkStroke(ctx, lw);
    // plasma core inside a dark clamp
    plate(ctx, -11, -25, 22, 50, 5, { base: '#413A64', dark: '#272244', light: '#746AA8' }, lw);
    const pulse = 0.85 + 0.15 * Math.sin(t * 7);
    glow(ctx, 0, 0, 20 * pulse, '#8FF8FF', 0.95);
    ctx.beginPath();
    ctx.arc(0, 0, 7.5 * pulse, 0, TAU);
    ctx.fillStyle = '#E8FFFF';
    ctx.fill();
    inkStroke(ctx, lw * 0.7, INK);
    ctx.strokeStyle = hue(h, 72);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-7, -18);
    ctx.lineTo(7, -18);
    ctx.moveTo(-7, 18);
    ctx.lineTo(7, 18);
    ctx.stroke();
  },
  front(ctx, lw, t) {
    for (let i = 0; i < 3; i++) {
      const a = t * 1.6 + (i * TAU) / 3;
      if (Math.sin(a) >= 0) orbitShard(ctx, Math.cos(a) * 42, Math.sin(a) * 24 - 2, 7.5, t * 50 + i * 120, lw, a);
    }
  },
};

export const STANDARD_DESIGNS = { wood, iron, brass, gold, plasma };
