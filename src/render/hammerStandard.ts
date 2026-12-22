/** The five level looks of the standard hammer, escalating from a humble mallet to a plasma relic. */
import { INK } from '../shared/theme';
import {
  cel, disc, gearPath, glow, inkStroke, poly, roundRect, sparkle, TAU, type Ctx, type Trace,
} from './fxMath';
import {
  arc, band, BRASS, COPPER, ember, engrave, gem, GOLD, gloss, inkLine, IRON, metal, metalRect, rivet,
  STEEL, sweep, type HammerDesign,
} from './hammerParts';

// ================= Wood Mallet: seasoned oak barrel bound in iron =================
const woodOutline: Trace = (c) => {
  c.moveTo(-32, -21);
  c.quadraticCurveTo(0, -29, 32, -21);
  c.quadraticCurveTo(37, 0, 32, 21);
  c.quadraticCurveTo(0, 29, -32, 21);
  c.quadraticCurveTo(-37, 0, -32, -21);
  c.closePath();
};

function leaf(ctx: Ctx, x: number, y: number, len: number, rot: number, lw: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.45, -len * 0.55, len, 0);
  ctx.quadraticCurveTo(len * 0.45, len * 0.55, 0, 0);
  ctx.fillStyle = '#5FC24A';
  ctx.fill();
  inkStroke(ctx, lw * 0.6);
  inkLine(ctx, [1, 0, len * 0.75, 0], 0.9, '#2C7A2C');
  ctx.restore();
}

const wood: HammerDesign = {
  face: 35,
  accent: '#E3A45C',
  aura: null,
  grade: 0,
  handle: {
    wood: { base: '#B57B40', dark: '#764A22', light: '#E6B676' },
    wrap: '#8B5A3C', wrapDark: '#55311E',
    cap: { base: '#8A8496', dark: '#534E62', light: '#CFCADD' },
    pommel: 'knob',
  },
  outline: woodOutline,
  trail: ['190,120,50', '240,190,110', '255,246,220'],
  head(ctx, lw) {
    cel(ctx, woodOutline, [-35, -25, 70, 50], { base: '#C4853F', dark: '#8A5326', light: '#EDBA6E' }, lw);
    ctx.save();
    ctx.beginPath();
    woodOutline(ctx);
    ctx.clip();
    // barrel staves and grain
    for (const y of [-16, -6, 7, 17]) {
      engrave(ctx, (c) => {
        c.moveTo(-36, y);
        c.bezierCurveTo(-14, y - 4, 12, y + 4, 36, y - 1);
      }, 'rgba(96,52,20,0.8)', 'rgba(255,210,140,0.5)', 1.2);
    }
    for (const [x, y] of [[-20, 11], [21, -12]] as const) {
      ctx.beginPath();
      ctx.ellipse(x, y, 3.6, 2, 0.2, 0, TAU);
      inkStroke(ctx, 1.1, 'rgba(96,52,20,0.8)');
    }
    ctx.restore();
    // end grain on the striking face
    ctx.beginPath();
    ctx.ellipse(-29, 0, 8, 20, 0, 0, TAU);
    ctx.fillStyle = '#EFC584';
    ctx.fill();
    inkStroke(ctx, lw * 0.85);
    for (const k of [0.7, 0.44, 0.18]) {
      ctx.beginPath();
      ctx.ellipse(-29 + (1 - k), 0.6, 8 * k, 20 * k, 0, 0, TAU);
      inkStroke(ctx, 1.2, '#A66E38');
    }
    inkLine(ctx, [-29, -18, -28, -8], 1.3, '#8A5326');
    // forged iron hoops
    for (const x of [-18, 17]) {
      band(ctx, x, -26.5, 9.5, 53, IRON, 'dot', lw * 0.85);
    }
    // carved sun emblem
    ctx.beginPath();
    ctx.arc(4, 0, 9.5, 0, TAU);
    ctx.fillStyle = '#A8682E';
    ctx.fill();
    inkStroke(ctx, lw * 0.7);
    engrave(ctx, (c) => {
      for (let i = 0; i < 8; i++) {
        const a = (i * TAU) / 8;
        c.moveTo(4 + Math.cos(a) * 4.6, Math.sin(a) * 4.6);
        c.lineTo(4 + Math.cos(a) * 7.6, Math.sin(a) * 7.6);
      }
      c.moveTo(6.8, 0);
      c.arc(4, 0, 2.8, 0, TAU);
    }, '#5A3214', '#F4CB8C', 1.4);
    gloss(ctx, -8, -18, 13, -18.5, 3.2, 0.5);
    // wedge peg where the handle comes through
    metalRect(ctx, -6, -31, 12, 7.5, 2, { base: '#8B5A2F', dark: '#5C3718', light: '#C08A52' }, lw * 0.8, 0.5);
  },
  live(ctx, lw, t) {
    // a sprig still growing from the peg, and a lazy drifting mote or two
    const sway = Math.sin(t * 2.1) * 0.16;
    inkLine(ctx, [3, -29, 7, -34], 2.2, '#3F8F33');
    leaf(ctx, 7, -34, 11, -0.55 + sway, lw);
    leaf(ctx, 6.5, -33, 8.5, -2.3 + sway * 1.4, lw);
    for (let i = 0; i < 2; i++) {
      const p = (t * 0.24 + i * 0.5) % 1;
      ember(ctx, -30 + i * 58 + Math.sin(t * 1.6 + i * 3) * 5, 22 - p * 50, 1.3, '#FFD98A', Math.sin(p * Math.PI) * 0.8);
    }
  },
};

// ================= Iron Pick: a forged war pick with a runed collar =================
const ironBeak: Trace = (c) => {
  c.moveTo(-10, -18);
  c.bezierCurveTo(-25, -22, -40, -6, -47, 21);
  c.bezierCurveTo(-35, 7, -24, 8, -10, 11);
  c.closePath();
};
const ironHammerEnd: Trace = (c) => poly(c, [10, -15, 22, -15, 27, -22, 40, -21, 42, -14, 42, 14, 40, 20, 27, 21, 22, 12, 10, 12]);
const ironCollar: Trace = (c) => poly(c, [-13, -22, -5, -26, 0, -38, 5, -26, 13, -22, 14, 18, 8, 23, -8, 23, -14, 18]);
const ironOutline: Trace = (c) => {
  ironBeak(c);
  ironHammerEnd(c);
  ironCollar(c);
};

const iron: HammerDesign = {
  face: 45,
  accent: '#8FC3F0',
  aura: null,
  grade: 0,
  handle: {
    wood: { base: '#8F5F35', dark: '#57371C', light: '#C08D58' },
    wrap: '#3F4C74', wrapDark: '#222B48',
    cap: STEEL,
    pommel: 'spike',
    tassel: '#D4384C',
  },
  outline: ironOutline,
  trail: ['70,120,190', '150,200,245', '245,252,255'],
  head(ctx, lw) {
    const blade = { base: '#8E9CB8', dark: '#47516E', light: '#F2F8FF' };
    metal(ctx, ironBeak, [-47, -20, 37, 41], blade, lw);
    // fuller and honed edge
    engrave(ctx, (c) => {
      c.moveTo(-13, -8);
      c.bezierCurveTo(-25, -10, -35, -1, -41, 11);
    }, '#3A425C', '#E6EEFF', 1.8);
    inkLine(ctx, [-43, 15, -31, 5, -14, 8], 1.4, '#E8F4FF');
    metal(ctx, ironHammerEnd, [10, -22, 32, 43], blade, lw);
    band(ctx, 28, -20, 6.5, 40, IRON, 'diamond', lw * 0.6);
    // hammered facets
    for (const [x, y] of [[18, -8], [20, 5], [38, -6], [38, 9]] as const) {
      engrave(ctx, (c) => {
        c.moveTo(x - 3, y);
        c.quadraticCurveTo(x, y - 3, x + 3, y - 0.5);
      }, 'rgba(40,46,66,0.7)', 'rgba(255,255,255,0.7)', 1.1);
    }
    metal(ctx, ironCollar, [-14, -38, 28, 61], IRON, lw);
    band(ctx, -14.5, -18, 29, 8, STEEL, 'dot', lw * 0.7);
    band(ctx, -15, 9, 30, 8, STEEL, 'dot', lw * 0.7);
    gem(ctx, 0, -0.5, 6, 7, '#3E9BEF', lw, STEEL);
    rivet(ctx, 0, 20, 2.4, '#D8E2F6', lw);
  },
  live(ctx, _lw, t) {
    const beat = 0.5 + 0.5 * Math.sin(t * 2.4);
    glow(ctx, 0, -0.5, 13, '#7CD0FF', 0.3 + 0.4 * beat);
    sweep(ctx, ironOutline, t, 3.4, 0.5);
    const tw = Math.max(0, Math.sin(t * 2.1) - 0.7) / 0.3;
    sparkle(ctx, -46, 19, 10 * tw, '#FFFFFF');
    sparkle(ctx, 0, -38, 7 * Math.max(0, Math.sin(t * 2.1 + 2.4) - 0.7) / 0.3, '#DDF1FF');
  },
};

// ================= Brass Artisan: clockwork steam hammer =================
const brassBody: Trace = (c) => roundRect(c, -23, -23, 46, 46, 8);
const brassFace: Trace = (c) => poly(c, [-43, -20, -37, -27, -29, -26, -27, -18, -27, 18, -29, 26, -37, 27, -43, 20]);
const brassPeen: Trace = (c) => {
  c.moveTo(27, -18);
  c.bezierCurveTo(52, -22, 52, 22, 27, 18);
  c.closePath();
};
const brassOutline: Trace = (c) => {
  brassBody(c);
  brassFace(c);
  brassPeen(c);
};

const brass: HammerDesign = {
  face: 41,
  accent: '#FFD166',
  aura: '#E8A23A',
  grade: 1,
  handle: {
    wood: { base: '#7B4630', dark: '#43211A', light: '#B8765A' },
    wrap: '#2F7B70', wrapDark: '#17443E',
    cap: BRASS,
    pommel: 'gem',
    gemColor: '#1FC9B0',
  },
  outline: brassOutline,
  trail: ['190,110,20', '255,196,80', '255,246,205'],
  under(ctx, lw, t) {
    // twin cogs turning behind the head
    for (const [x, y, r, n, spin, fill] of [[14, -24, 16, 10, t * 0.9, '#C98A2C'], [-17, -26, 10, 8, -t * 1.45, '#D9774A']] as const) {
      ctx.beginPath();
      gearPath(ctx, x, y, r, n, spin);
      ctx.fillStyle = fill;
      ctx.fill();
      inkStroke(ctx, lw * 0.85);
      disc(ctx, x, y, r * 0.42, '#6E4612');
      disc(ctx, x, y, r * 0.2, '#FFE29A');
    }
    // steam from the exhaust
    for (let i = 0; i < 4; i++) {
      const p = (t * 0.75 + i / 4) % 1;
      ctx.globalAlpha = (1 - p) * 0.85;
      const x = 34 + p * 11 + Math.sin(t * 3 + i * 2) * 2;
      const y = -33 - p * 17;
      disc(ctx, x, y, 2.6 + p * 4.4, '#F4F1FA');
      ctx.globalAlpha = 1;
    }
  },
  head(ctx, lw) {
    // copper exhaust stack
    metalRect(ctx, 26, -31, 10, 17, 2.5, COPPER, lw * 0.85);
    metalRect(ctx, 24.5, -35, 13, 6, 2, BRASS, lw * 0.8, 0.5);
    metalRect(ctx, -30, -13, 10, 26, 3, COPPER, lw * 0.8);
    metalRect(ctx, 20, -13, 10, 26, 3, COPPER, lw * 0.8);
    metal(ctx, brassPeen, [27, -20, 20, 40], BRASS, lw);
    gloss(ctx, 33, -12, 40, -6, 3, 0.9);
    metal(ctx, brassFace, [-43, -27, 16, 54], { base: '#EDB742', dark: '#9C681A', light: '#FFF0B0' }, lw);
    rivet(ctx, -35, -19, 2.4, '#FFF0BE', lw);
    rivet(ctx, -35, 19, 2.4, '#FFF0BE', lw);
    engrave(ctx, (c) => {
      c.moveTo(-38, -10);
      c.lineTo(-33, 0);
      c.lineTo(-38, 10);
    }, '#8A5612', '#FFE8A6', 1.6);
    metal(ctx, brassBody, [-23, -23, 46, 46], BRASS, lw);
    band(ctx, -23.5, -23, 47, 7.5, COPPER, 'dot', lw * 0.7);
    band(ctx, -23.5, 15.5, 47, 7.5, COPPER, 'dot', lw * 0.7);
    // pressure gauge
    ctx.beginPath();
    gearPath(ctx, 0, 0, 16, 14, 0.1);
    ctx.fillStyle = '#B37A20';
    ctx.fill();
    inkStroke(ctx, lw * 0.7);
    disc(ctx, 0, 0, 11.5, '#FFF4D6');
    ctx.beginPath();
    ctx.arc(0, 0, 11.5, 0, TAU);
    inkStroke(ctx, lw * 0.8);
    for (let i = 0; i <= 6; i++) {
      const a = Math.PI * 0.8 + (i * Math.PI * 1.4) / 6;
      inkLine(ctx, [Math.cos(a) * 7.6, Math.sin(a) * 7.6, Math.cos(a) * 9.8, Math.sin(a) * 9.8], 1.1,
        i > 4 ? '#E0435A' : '#5E4520');
    }
  },
  live(ctx, _lw, t) {
    const a = -0.5 + Math.sin(t * 2.2) * 0.45 + Math.sin(t * 13) * 0.06;
    inkLine(ctx, [-Math.cos(a) * 2.5, -Math.sin(a) * 2.5, Math.cos(a) * 9, Math.sin(a) * 9], 2.2, '#D4384C');
    disc(ctx, 0, 0, 2.4, INK);
    disc(ctx, -3.4, -5, 2, 'rgba(255,255,255,0.85)');
    sweep(ctx, brassOutline, t + 1, 3.2, 0.55);
  },
};

// ================= Golden Sledge: a crowned royal maul =================
const goldBody: Trace = (c) => poly(c, [-27, -23, -18, -27, 18, -27, 27, -23, 27, 23, 18, 27, -18, 27, -27, 23]);
const goldCap = (s: number): Trace => (c) =>
  poly(c, [s * 24, -26, s * 34, -31, s * 43, -23, s * 45, 0, s * 43, 23, s * 34, 31, s * 24, 26]);
const goldCrown: Trace = (c) => poly(c, [-15, -25, -19, -41, -9, -34, 0, -46, 9, -34, 19, -41, 15, -25]);
const goldOutline: Trace = (c) => {
  goldBody(c);
  goldCap(-1)(c);
  goldCap(1)(c);
  goldCrown(c);
};

const gold: HammerDesign = {
  face: 44,
  accent: '#FFD83D',
  aura: '#FFC93C',
  grade: 2,
  handle: {
    wood: { base: '#FFC93C', dark: '#A8660A', light: '#FFF3B0' },
    wrap: '#B4233F', wrapDark: '#6A0E24',
    cap: GOLD,
    pommel: 'gem',
    gemColor: '#E8234F',
    tassel: '#C9243F',
  },
  outline: goldOutline,
  trail: ['230,130,0', '255,205,40', '255,252,210'],
  under(ctx, _lw, t) {
    ctx.save();
    ctx.rotate(t * 0.35);
    ctx.fillStyle = 'rgba(255,214,80,0.34)';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i * TAU) / 10;
      const r = i % 2 ? 46 : 52;
      poly(ctx, [0, 0, Math.cos(a - 0.11) * r, Math.sin(a - 0.11) * r, Math.cos(a + 0.11) * r, Math.sin(a + 0.11) * r]);
    }
    ctx.fill();
    ctx.restore();
  },
  head(ctx, lw) {
    metal(ctx, goldCrown, [-19, -46, 38, 21], GOLD, lw);
    for (const [x, y] of [[-19, -41], [0, -46], [19, -41]] as const) gem(ctx, x, y, 3, 3, '#FF4D6D', lw * 0.8);
    metal(ctx, goldBody, [-27, -27, 54, 54], GOLD, lw);
    // engraved scrollwork
    for (const s of [-1, 1]) {
      for (const u of [-1, 1]) {
        engrave(ctx, (c) => {
          c.moveTo(s * 25, u * 6);
          c.bezierCurveTo(s * 13, u * 8, s * 11, u * 22, s * 20, u * 21);
          c.bezierCurveTo(s * 25, u * 20, s * 22, u * 12, s * 17.5, u * 15);
        }, '#9A5C08', '#FFF6C0', 1.6);
      }
    }
    for (const s of [-1, 1]) {
      metal(ctx, goldCap(s), [s < 0 ? -45 : 24, -31, 21, 62], { base: '#FFCF3E', dark: '#98590A', light: '#FFF8C8' }, lw);
      band(ctx, s < 0 ? -36 : 28.5, -29, 7.5, 58, GOLD, 'diamond', lw * 0.7);
    }
    gem(ctx, 0, 0, 11, 14, '#E8234F', lw, GOLD);
    gem(ctx, 0, -22, 3.6, 3.6, '#2F8CFF', lw * 0.9, GOLD);
    gem(ctx, 0, 22, 3.6, 3.6, '#2F8CFF', lw * 0.9, GOLD);
    gloss(ctx, -23, -22, -9, -23.5, 2.8, 0.85);
    gloss(ctx, -42, -18, -43, -3, 2.4, 0.8);
  },
  live(ctx, _lw, t) {
    const beat = 0.5 + 0.5 * Math.sin(t * 3);
    glow(ctx, 0, 0, 17 + beat * 3, '#FF5A7A', 0.25 + 0.3 * beat);
    sweep(ctx, goldOutline, t, 2.4, 0.75);
    for (let i = 0; i < 6; i++) {
      const p = (t * 0.42 + i / 6) % 1;
      const x = -42 + ((i * 37) % 84) + Math.sin(t * 2 + i) * 4;
      ember(ctx, x, 26 - p * 62, 1.6, '#FFD23F', Math.sin(p * Math.PI));
    }
    const spots = [[-38, -29], [23, -34], [43, 15], [-6, -15]] as const;
    for (let i = 0; i < spots.length; i++) {
      const p = Math.max(0, Math.sin(t * 2.4 + i * 1.7) - 0.6) / 0.4;
      sparkle(ctx, spots[i]![0], spots[i]![1], 9 * p, '#FFFBE0');
    }
  },
};

// ================= Prism Plasma: a living crystal held in a titan frame =================
const plasmaCrystal: Trace = (c) =>
  poly(c, [-48, 0, -33, -20, -18, -17, -13, -25, 15, -25, 20, -17, 33, -22, 45, -8, 45, 8, 33, 22, 20, 17, 15, 25, -13, 25, -18, 17, -33, 20]);
const spire = (x: number, y: number, w: number, h: number, lean: number): Trace => (c) =>
  poly(c, [x - w, y, x - w * 0.55 + lean * 0.7, y - h * 0.72, x + lean, y - h, x + w * 0.7 + lean * 0.7, y - h * 0.7, x + w, y]);
const plasmaOutline: Trace = (c) => {
  plasmaCrystal(c);
  spire(-8, -26, 5, 17, -5)(c);
  spire(8, -26, 5.5, 21, 5)(c);
};

const hue = (h: number, l: number, a = 1): string => `hsla(${Math.round(h) % 360},95%,${l}%,${a})`;

function shard(ctx: Ctx, x: number, y: number, s: number, h: number, lw: number, rot: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  poly(ctx, [0, -s * 1.15, s * 0.55, 0, 0, s * 1.15, -s * 0.55, 0]);
  ctx.fillStyle = hue(h, 68);
  ctx.fill();
  inkStroke(ctx, lw * 0.7);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.beginPath();
  poly(ctx, [0, -s * 1.15, -s * 0.55, 0, 0, -s * 0.1]);
  ctx.fill();
  ctx.restore();
}

const TITAN = { base: '#4C4478', dark: '#211C40', light: '#A79BE0' };

function orbit(ctx: Ctx, lw: number, t: number, front: boolean): void {
  for (let i = 0; i < 4; i++) {
    const a = t * 1.5 + (i * TAU) / 4;
    if (Math.sin(a) >= 0 !== front) continue;
    shard(ctx, Math.cos(a) * 46, Math.sin(a) * 27 - 3, front ? 6 : 4.8, 180 + i * 50 + t * 40, lw, a);
  }
}

const plasma: HammerDesign = {
  face: 46,
  accent: '#7CF6FF',
  aura: '#8E6BFF',
  grade: 2,
  handle: {
    wood: { base: '#4A4272', dark: '#221E3E', light: '#8F82C8' },
    wrap: '#2C2850', wrapDark: '#151230',
    cap: { base: '#8E6BFF', dark: '#4A2CA8', light: '#D6C6FF' },
    pommel: 'gem',
    gemColor: '#3DF0FF',
    inlay: '#7CF6FF',
  },
  outline: plasmaOutline,
  trail: ['150,70,255', '60,220,255', '240,255,255'],
  under(ctx, lw, t) {
    orbit(ctx, lw, t, false);
  },
  head(ctx, lw) {
    const spires: Array<[Trace, string]> = [[spire(-8, -26, 5, 17, -5), '#8FEFFF'], [spire(8, -26, 5.5, 21, 5), '#E59BFF']];
    for (const [tr, col] of spires) {
      ctx.beginPath();
      tr(ctx);
      ctx.fillStyle = col;
      ctx.fill();
      inkStroke(ctx, lw * 0.9);
    }
    gloss(ctx, -13, -30, -11, -39, 1.8, 0.95);
    gloss(ctx, 8, -30, 11, -43, 1.8, 0.95);
    const g = ctx.createLinearGradient(-48, -20, 45, 22);
    g.addColorStop(0, '#C9FBFF');
    g.addColorStop(0.28, '#37D9FF');
    g.addColorStop(0.6, '#6E5BFF');
    g.addColorStop(1, '#F25BD8');
    ctx.beginPath();
    plasmaCrystal(ctx);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    poly(ctx, [-48, 0, -33, -20, -18, -17, -20, -6]);
    poly(ctx, [-13, -25, 15, -25, 8, -13, -9, -13]);
    poly(ctx, [20, -17, 33, -22, 45, -8, 28, -7]);
    ctx.fill();
    ctx.fillStyle = 'rgba(40,14,110,0.38)';
    ctx.beginPath();
    poly(ctx, [-48, 0, -20, 6, -18, 17, -33, 20]);
    poly(ctx, [-13, 25, -9, 13, 8, 13, 15, 25]);
    poly(ctx, [28, 7, 45, 8, 33, 22, 20, 17]);
    ctx.fill();
    ctx.restore();
    inkLine(ctx, [-48, 0, -20, -6, -18, -17], 1.2, 'rgba(255,255,255,0.9)');
    inkLine(ctx, [-20, -6, -20, 6, -33, 20], 1.2, 'rgba(255,255,255,0.65)');
    inkLine(ctx, [45, -8, 28, -7, 28, 7, 45, 8], 1.2, 'rgba(255,255,255,0.65)');
    inkLine(ctx, [20, -17, 28, -7], 1.2, 'rgba(255,255,255,0.65)');
    ctx.beginPath();
    plasmaCrystal(ctx);
    inkStroke(ctx, lw);
    // titan frame: two claws gripping the crystal
    for (const u of [-1, 1]) {
      metal(ctx, (c) => poly(c, [-20, u * 29, 20, u * 29, 18, u * 19, 9, u * 16, 5, u * 9, -5, u * 9, -9, u * 16, -18, u * 19]),
        [-20, u < 0 ? -29 : 9, 40, 20], TITAN, lw);
      band(ctx, -18, u < 0 ? -28 : 21.5, 36, 6.5, { base: '#8E6BFF', dark: '#3D2391', light: '#E0D2FF' }, 'diamond', lw * 0.6);
    }
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, TAU);
    ctx.fillStyle = '#1C1740';
    ctx.fill();
    inkStroke(ctx, lw);
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, TAU);
    inkStroke(ctx, 2.6, '#8E7BE0');
  },
  live(ctx, lw, t) {
    const pulse = 0.85 + 0.15 * Math.sin(t * 7);
    const h = 190 + 100 * (0.5 + 0.5 * Math.sin(t * 0.9));
    glow(ctx, 0, 0, 25 * pulse, '#8FF8FF', 0.9);
    disc(ctx, 0, 0, 8.6 * pulse, hue(h, 74));
    disc(ctx, 0, 0, 5.4 * pulse, '#F4FFFF');
    ctx.save();
    ctx.rotate(t * 2.2);
    ctx.beginPath();
    ctx.arc(0, 0, 10.6, 0.2, 1.9);
    inkStroke(ctx, 1.6, '#FFFFFF');
    ctx.beginPath();
    ctx.arc(0, 0, 10.6, 3.3, 5);
    inkStroke(ctx, 1.6, hue(h + 90, 76));
    ctx.restore();
    const frame = Math.floor(t * 13);
    const tips: Array<[number, number]> = [[-46, 0], [43, -8], [-8 - 5, -42], [13, -46], [43, 9], [-32, 19]];
    for (let i = 0; i < 2; i++) {
      const tip = tips[(frame + i * 3) % tips.length]!;
      arc(ctx, 0, 0, tip[0], tip[1], frame * 3 + i, i ? '#D98BFF' : '#6FEBFF', 1.3, 7);
      sparkle(ctx, tip[0], tip[1], 5.5, '#FFFFFF');
    }
    sweep(ctx, plasmaOutline, t, 2.6, 0.45);
    orbit(ctx, lw, t, true);
    for (let i = 0; i < 5; i++) {
      const p = (t * 0.5 + i / 5) % 1;
      ember(ctx, -36 + ((i * 29) % 74), 24 - p * 64, 1.4, i % 2 ? '#7CF6FF' : '#FF8BE8', Math.sin(p * Math.PI));
    }
  },
};

export const STANDARD_DESIGNS = { wood, iron, brass, gold, plasma };
