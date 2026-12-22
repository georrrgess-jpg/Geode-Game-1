/** The six gem-bought relic hammers: six silhouettes, materials and idle powers. */
import {
  disc, glow, heartPath, inkStroke, poly, roundRect, sparkle, starPath, TAU, type Ctx, type Trace,
} from './fxMath';
import {
  arc, band, COPPER, ember, engrave, gem, GOLD, gloss, inkLine, IRON, metal, metalRect, rivet, SILVER, STEEL,
  sweep, type HammerDesign,
} from './hammerParts';

// ================= Magnet Mallet: a supercharged horseshoe dynamo =================
const magnetOutline: Trace = (c) => {
  c.moveTo(-38, -33);
  c.lineTo(5, -33);
  c.arc(5, 0, 33, -Math.PI / 2, Math.PI / 2);
  c.lineTo(-38, 33);
  c.lineTo(-38, 11);
  c.lineTo(5, 11);
  c.arc(5, 0, 11, Math.PI / 2, -Math.PI / 2, true);
  c.lineTo(-38, -11);
  c.closePath();
};

function hexNut(ctx: Ctx, x: number, y: number, r: number, rot: number, lw: number): void {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = rot + (i * TAU) / 6;
    if (i) ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    else ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fillStyle = '#D5DEF2';
  ctx.fill();
  inkStroke(ctx, lw * 0.7);
  disc(ctx, x, y, r * 0.4, '#5E6988');
}

const magnet: HammerDesign = {
  face: 39,
  accent: '#3B82F6',
  aura: '#3B82F6',
  grade: 2,
  handle: {
    wood: { base: '#B9C4DA', dark: '#5F6A8C', light: '#F4F8FF' },
    wrap: '#1F4FB8', wrapDark: '#0E2A6E',
    cap: { base: '#E0435A', dark: '#8E142C', light: '#FF9DAB' },
    pommel: 'gem',
    gemColor: '#3B82F6',
    inlay: '#6FD6FF',
  },
  outline: magnetOutline,
  trail: ['30,80,220', '70,180,255', '235,250,255'],
  head(ctx, lw) {
    metal(ctx, magnetOutline, [-38, -33, 76, 66], { base: '#D9324C', dark: '#7C0F28', light: '#FF9AA6' }, lw);
    // blue inner lacquer channel
    ctx.beginPath();
    ctx.moveTo(-18, -22);
    ctx.lineTo(5, -22);
    ctx.arc(5, 0, 22, -Math.PI / 2, Math.PI / 2);
    ctx.lineTo(-18, 22);
    inkStroke(ctx, 9.5);
    inkStroke(ctx, 6.5, '#2F6FE0');
    inkStroke(ctx, 1.6, '#A9D2FF');
    // copper coil windings on both arms
    for (const u of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        metalRect(ctx, -20 + i * 6.4, u < 0 ? -36 : 8, 5.6, 28, 2.6, COPPER, lw * 0.6, 0.45);
      }
    }
    // silver pole shoes
    for (const y of [-35, 9]) {
      metalRect(ctx, -41, y, 18, 26, 3, SILVER, lw);
      band(ctx, -28.5, y, 6, 26, STEEL, 'dot', lw * 0.6);
      engrave(ctx, (c) => {
        c.moveTo(-37, y + 5);
        c.lineTo(-37, y + 21);
      }, '#6E7A9C', '#FFFFFF', 2);
    }
    gloss(ctx, 8, -29.5, 26, -21, 3, 0.75);
    gem(ctx, 27, 0, 7.5, 9.5, '#2FB4FF', lw, GOLD);
  },
  live(ctx, lw, t) {
    const frame = Math.floor(t * 13);
    const beat = 0.5 + 0.5 * Math.sin(t * 5);
    glow(ctx, -40, 0, 19 + beat * 4, '#57C8FF', 0.7);
    for (let i = 0; i < 2; i++) {
      arc(ctx, -40, -15 - i * 5, -40, 15 + i * 5, frame * 2 + i * 17, i ? '#9D7BFF' : '#48D0FF', 1.5 - i * 0.4, 6 + i * 3);
    }
    glow(ctx, 27, 0, 14, '#7CE4FF', 0.3 + 0.4 * beat);
    // field lines pulled into the poles
    for (let i = 0; i < 2; i++) {
      const p = (t * 0.9 + i * 0.5) % 1;
      ctx.beginPath();
      ctx.arc(-38, 0, 14 - p * 8, Math.PI * 0.62, Math.PI * 1.38);
      ctx.globalAlpha = Math.sin(p * Math.PI);
      inkStroke(ctx, 1.8, '#8ED6FF');
      ctx.globalAlpha = 1;
    }
    // loose nuts spiralling in
    for (let i = 0; i < 3; i++) {
      const p = (t * 0.55 + i / 3) % 1;
      const a = Math.PI * 0.72 + i * 0.32 * Math.PI + p * 1.7;
      const r = 17 * (1 - p) + 4;
      ctx.globalAlpha = Math.min(1, (1 - p) * 3, p * 5);
      hexNut(ctx, -38 + Math.cos(a) * r * 0.85, Math.sin(a) * r * 1.6, 3.4, t * 4 + i, lw);
      ctx.globalAlpha = 1;
    }
    sweep(ctx, magnetOutline, t + 0.5, 3, 0.45);
  },
};

// ================= Streak-Guard: a winged emerald aegis =================
const shield: Trace = (c) => {
  c.moveTo(0, -33);
  c.quadraticCurveTo(12, -26, 26, -28);
  c.quadraticCurveTo(29, 12, 0, 35);
  c.quadraticCurveTo(-29, 12, -26, -28);
  c.quadraticCurveTo(-12, -26, 0, -33);
  c.closePath();
};

const guardBar: Trace = (c) => roundRect(c, -41, -17, 82, 34, 7);
const guardOutline: Trace = (c) => {
  guardBar(c);
  shield(c);
};

function wing(ctx: Ctx, side: number, lift: number, lw: number): void {
  ctx.save();
  ctx.scale(side, 1);
  ctx.translate(19, -13);
  ctx.rotate(-lift);
  const feathers: Array<[number, number, number, string]> = [
    [-1.12, 33, 7, '#FFFFFF'], [-0.78, 31, 6.5, '#DDF8EE'], [-0.44, 27, 6, '#BDF0DC'],
  ];
  for (const [a, len, w, col] of feathers) {
    ctx.save();
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(0, -w * 0.5);
    ctx.quadraticCurveTo(len * 0.62, -w, len, -w * 0.15);
    ctx.quadraticCurveTo(len * 0.66, w * 0.85, 0, w * 0.6);
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
    inkStroke(ctx, lw * 0.8);
    inkLine(ctx, [3, 0, len * 0.72, -w * 0.15], 1.1, '#5FBF9C');
    ctx.restore();
  }
  ctx.restore();
}

const guard: HammerDesign = {
  face: 41,
  accent: '#10B981',
  aura: '#10B981',
  grade: 2,
  handle: {
    wood: { base: '#E4D5AE', dark: '#9C8A60', light: '#FFF8DC' },
    wrap: '#0E7C5A', wrapDark: '#054430',
    cap: GOLD,
    pommel: 'gem',
    gemColor: '#22D88F',
    tassel: '#12A873',
  },
  outline: guardOutline,
  trail: ['0,150,110', '70,240,170', '235,255,245'],
  under(ctx, lw, t) {
    const p = (t * 0.55) % 1;
    ctx.beginPath();
    starPath(ctx, 0, 0, 34 + p * 17, 34 + p * 17, 3, -Math.PI / 2);
    ctx.globalAlpha = (1 - p) * 0.85;
    inkStroke(ctx, 2.6, '#6CFFC0');
    ctx.globalAlpha = 1;
    const lift = 0.04 + Math.sin(t * 2.4) * 0.07;
    wing(ctx, -1, lift, lw);
    wing(ctx, 1, lift, lw);
  },
  head(ctx, lw) {
    metalRect(ctx, -34, -15, 68, 30, 5, SILVER, lw);
    for (const x of [-43, 29]) {
      metalRect(ctx, x, -20, 14, 40, 4, STEEL, lw);
      band(ctx, x + 3.5, -20, 7, 40, GOLD, 'diamond', lw * 0.6);
    }
    metal(ctx, shield, [-28, -33, 56, 68], GOLD, lw);
    ctx.save();
    ctx.scale(0.8, 0.8);
    metal(ctx, shield, [-28, -33, 56, 68], { base: '#12B981', dark: '#05553B', light: '#7DFFD0' }, lw * 1.1, 1.3);
    ctx.restore();
    ctx.save();
    ctx.scale(0.58, 0.58);
    ctx.beginPath();
    shield(ctx);
    inkStroke(ctx, 2.4, 'rgba(190,255,226,0.75)');
    ctx.restore();
    // streak-check emblem
    inkLine(ctx, [-10, -1, -3, 8, 11, -10], 10);
    inkLine(ctx, [-10, -1, -3, 8, 11, -10], 6, '#FFF3C0');
    inkLine(ctx, [-10, -2, -3, 6.5, 10, -10.5], 1.8, '#FFFFFF');
    for (const [x, y] of [[-21, -23], [21, -23], [0, 29]] as const) rivet(ctx, x, y, 2.3, '#FFF0A0', lw);
    gem(ctx, 0, -31, 5, 6, '#2DE59A', lw, GOLD);
  },
  live(ctx, _lw, t) {
    const beat = 0.5 + 0.5 * Math.sin(t * 3);
    glow(ctx, 0, -31, 13, '#6CFFC0', 0.4 + 0.4 * beat);
    sweep(ctx, guardOutline, t, 3, 0.55);
    for (let i = 0; i < 5; i++) {
      const a = t * 1.1 + (i * TAU) / 5;
      ember(ctx, Math.cos(a) * 46, Math.sin(a) * 30, 1.7, '#4DFFB0', 0.55 + 0.45 * Math.sin(a));
    }
    sparkle(ctx, -40, -22, 8 * Math.max(0, Math.sin(t * 2.3) - 0.5) * 2, '#FFFFFF');
    sparkle(ctx, 22, -28, 8 * Math.max(0, Math.sin(t * 2.3 + 3) - 0.5) * 2, '#FFFFFF');
  },
};

// ================= Fever Crusher: a horned furnace beast =================
const feverBlock: Trace = (c) => poly(c, [-28, -23, -14, -26, 14, -26, 31, -21, 38, -11, 38, 16, 29, 25, -28, 25]);
const feverJaw: Trace = (c) => poly(c, [-26, -24, -36, -21, -45, -13, -33, -9, -46, -1, -33, 4, -46, 11, -33, 15, -43, 23, -26, 25]);
const horn = (s: number): Trace => (c) => {
  c.moveTo(s * 9, -23);
  c.bezierCurveTo(s * 26, -26, s * 35, -33, s * 33, -47);
  c.bezierCurveTo(s * 47, -34, s * 42, -17, s * 24, -16);
  c.closePath();
};
const feverOutline: Trace = (c) => {
  feverBlock(c);
  feverJaw(c);
  horn(-1)(c);
  horn(1)(c);
};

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

const FORGE = { base: '#5A2630', dark: '#2A0D16', light: '#B35A52' };
const HORN = { base: '#F1DDB8', dark: '#9A6A48', light: '#FFF9E6' };
const FISSURES: ReadonlyArray<readonly number[]> = [
  [-28, -12, -21, -6, -23, 2, -17, 8, -21, 19],
  [-21, -6, -15, -12, -16, -24],
  [23, -23, 20, -13, 27, -5, 24, 6, 32, 11],
  [24, 6, 18, 14, 21, 24],
];

const fever: HammerDesign = {
  face: 45,
  accent: '#F59E0B',
  aura: '#FF5A14',
  grade: 2,
  handle: {
    wood: { base: '#5C3238', dark: '#2A1216', light: '#A0625A' },
    wrap: '#E8641A', wrapDark: '#8A2A06',
    cap: { base: '#F59E0B', dark: '#9A4A05', light: '#FFE08A' },
    pommel: 'spike',
    inlay: '#FF9A2E',
  },
  outline: feverOutline,
  trail: ['190,20,0', '255,110,10', '255,236,140'],
  under(ctx, lw, t) {
    const xs = [-22, -9, 3, 16, 27];
    for (let i = 0; i < xs.length; i++) {
      const h = 17 + 8 * Math.sin(t * 9 + i * 1.9) + (i === 2 ? 11 : 0);
      const sway = 2 + Math.sin(t * 7 + i * 3) * 3.5;
      flame(ctx, xs[i]!, -20, 8.5, h, sway, '#E8320E');
      inkStroke(ctx, lw * 0.55, 'rgba(110,14,0,0.85)');
      flame(ctx, xs[i]!, -20, 5.8, h * 0.72, sway * 0.7, '#FF8A14');
      flame(ctx, xs[i]!, -20, 3, h * 0.45, sway * 0.4, '#FFE066');
    }
  },
  head(ctx, lw) {
    for (const s of [-1, 1]) {
      metal(ctx, horn(s), [s < 0 ? -44 : 9, -47, 35, 31], HORN, lw);
      for (const [x, y] of [[20, -23], [28, -27], [33, -33]] as const) {
        engrave(ctx, (c) => {
          c.moveTo(s * (x - 1), y - 3);
          c.lineTo(s * (x + 5), y + 3);
        }, '#8A5A38', '#FFF6DE', 1.3);
      }
    }
    metal(ctx, feverJaw, [-46, -24, 20, 49], { base: '#C9CFE0', dark: '#565D78', light: '#FFFFFF' }, lw);
    metal(ctx, feverBlock, [-28, -26, 66, 51], FORGE, lw);
    band(ctx, -28, -24, 8, 48, IRON, 'dot', lw * 0.7);
    band(ctx, 29, -20, 8, 43, IRON, 'dot', lw * 0.7);
    // furnace mouth
    ctx.beginPath();
    roundRect(ctx, -14, -13, 32, 29, 10);
    ctx.fillStyle = '#FFB318';
    ctx.fill();
    inkStroke(ctx, lw);
    ctx.beginPath();
    roundRect(ctx, -14, -13, 32, 29, 10);
    inkStroke(ctx, 3.4, '#D9481A');
    band(ctx, -17, -18.5, 38, 6.5, GOLD, 'diamond', lw * 0.6);
    band(ctx, -17, 16, 38, 6.5, GOLD, 'diamond', lw * 0.6);
  },
  live(ctx, lw, t) {
    const heat = 0.5 + 0.5 * Math.sin(t * 3.4);
    // roaring fire behind the grate
    ctx.save();
    ctx.beginPath();
    roundRect(ctx, -12.5, -11.5, 29, 26, 9);
    ctx.clip();
    ctx.fillStyle = '#8E1404';
    ctx.fillRect(-14, -13, 32, 29);
    for (let i = 0; i < 3; i++) {
      const x = -6 + i * 8;
      flame(ctx, x, 17, 8, 22 + 6 * Math.sin(t * 8 + i * 2.2), Math.sin(t * 6 + i) * 3, '#FF6A10');
      flame(ctx, x, 17, 5, 14 + 5 * Math.sin(t * 11 + i), Math.sin(t * 9 + i) * 2, '#FFD23F');
    }
    ctx.restore();
    for (const x of [-5.5, 2, 9.5]) {
      inkLine(ctx, [x, -12, x, 15], 2.8 + lw * 0.6);
      inkLine(ctx, [x, -12, x, 15], 2.2, '#4A4254');
    }
    for (const pts of FISSURES) {
      inkLine(ctx, pts, 3 + heat, '#FF6A10');
      inkLine(ctx, pts, 1 + heat * 0.6, '#FFE680');
    }
    glow(ctx, 2, 2, 27 + heat * 5, '#FF8A1F', 0.32 + 0.2 * heat);
    for (let i = 0; i < 7; i++) {
      const p = (t * 0.7 + i / 7) % 1;
      const x = -32 + ((i * 23) % 66) + Math.sin(t * 3 + i) * 4;
      ember(ctx, x, -20 - p * 33, 2.1 * (1 - p), p < 0.45 ? '#FFD23F' : '#FF5A14', 1 - p * 0.5);
    }
    sparkle(ctx, -46, 11, 7 * Math.max(0, Math.sin(t * 2.7) - 0.6) * 2.5, '#FFF3D0');
  },
};

// ================= Prism Cutter: a giant brilliant in rose-gold claws =================
const prismGem: Trace = (c) => poly(c, [-48, 0, -22, -27, -6, -35, 18, -30, 32, -14, 32, 14, 18, 30, -6, 35, -22, 27]);
const ROSE = { base: '#F2A98F', dark: '#99493A', light: '#FFE6DA' };

const PRISM_FACETS: ReadonlyArray<readonly [readonly number[], string]> = [
  [[-48, 0, -22, -27, -20, -11], '#FFC6E4'],
  [[-48, 0, -20, -11, -20, 11], '#FF8AC6'],
  [[-48, 0, -20, 11, -22, 27], '#D5307F'],
  [[-22, -27, -6, -35, 2, -16, -20, -11], '#FFA6D4'],
  [[-6, -35, 18, -30, 2, -16], '#FFE0F2'],
  [[18, -30, 32, -14, 16, -10, 2, -16], '#FF9CCD'],
  [[32, -14, 32, 14, 16, 10, 16, -10], '#E03C92'],
  [[32, 14, 18, 30, 2, 16, 16, 10], '#B81F70'],
  [[18, 30, -6, 35, 2, 16], '#E653A0'],
  [[-6, 35, -22, 27, -20, 11, 2, 16], '#9C1760'],
  [[-20, -11, 2, -16, 16, -10, 16, 10, 2, 16, -20, 11], '#F056A6'],
];

const RAINBOW = ['255,90,110', '255,184,60', '110,240,130', '80,200,255', '185,130,255'];

const prism: HammerDesign = {
  face: 47,
  accent: '#EC4899',
  aura: '#EC4899',
  grade: 2,
  handle: {
    wood: { base: '#F3C6BA', dark: '#A8685E', light: '#FFF0EA' },
    wrap: '#7A2457', wrapDark: '#43092C',
    cap: ROSE,
    pommel: 'gem',
    gemColor: '#EC4899',
    inlay: '#FF8FD0',
  },
  outline: prismGem,
  trail: ['230,40,140', '150,130,255', '255,235,250'],
  under(ctx, _lw, t) {
    // a slow fan of split light behind the stone
    const spin = Math.sin(t * 0.8) * 0.3;
    for (let i = 0; i < RAINBOW.length; i++) {
      const a = -Math.PI / 2 + (i - 2) * 0.34 + spin;
      const len = 50 + 3 * Math.sin(t * 3 + i);
      const g = ctx.createLinearGradient(0, 0, Math.cos(a) * len, Math.sin(a) * len);
      g.addColorStop(0.4, `rgba(${RAINBOW[i]},0.95)`);
      g.addColorStop(1, `rgba(${RAINBOW[i]},0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      poly(ctx, [0, 0, Math.cos(a - 0.12) * len, Math.sin(a - 0.12) * len, Math.cos(a + 0.12) * len, Math.sin(a + 0.12) * len]);
      ctx.fill();
    }
  },
  head(ctx, lw) {
    ctx.beginPath();
    prismGem(ctx);
    ctx.fillStyle = '#F056A6';
    ctx.fill();
    for (const [pts, fill] of PRISM_FACETS) {
      ctx.beginPath();
      poly(ctx, pts);
      ctx.fillStyle = fill;
      ctx.fill();
      inkStroke(ctx, 1, 'rgba(255,232,246,0.85)');
    }
    ctx.beginPath();
    prismGem(ctx);
    inkStroke(ctx, lw);
    // rose-gold claws
    for (const u of [-1, 1]) {
      metal(ctx, (c) => poly(c, [-2, u * 40, 14, u * 38, 19, u * 27, 11, u * 29, 7, u * 22, 3, u * 29, -7, u * 31]),
        [-7, u < 0 ? -40 : 22, 26, 18], ROSE, lw * 0.9);
    }
    band(ctx, -1, -33, 11, 66, ROSE, 'wave', lw * 0.85);
    gem(ctx, 4.5, 0, 7.5, 10, '#8F7BFF', lw, GOLD);
    gem(ctx, 4.5, -23, 3.4, 3.4, '#4FD8FF', lw * 0.8);
    gem(ctx, 4.5, 23, 3.4, 3.4, '#FFD23F', lw * 0.8);
  },
  live(ctx, lw, t) {
    const lit = PRISM_FACETS[Math.floor(t * 5) % (PRISM_FACETS.length - 1)]![0];
    ctx.beginPath();
    poly(ctx, lit);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fill();
    sweep(ctx, prismGem, t, 2.3, 0.6);
    const beat = 0.5 + 0.5 * Math.sin(t * 4);
    sparkle(ctx, -46, 0, 8 + beat * 5, '#FFFFFF', t * 0.5);
    // three little satellite brilliants
    for (let i = 0; i < 3; i++) {
      const a = t * 1.2 + (i * TAU) / 3;
      const x = Math.cos(a) * 45;
      const y = Math.sin(a) * 34;
      gem(ctx, x, y, 3.6, 4.6, ['#4FD8FF', '#FFD23F', '#B98CFF'][i]!, lw * 0.8);
    }
    const spots = [[-28, -24], [24, -29], [28, 24], [-10, 30]] as const;
    for (let i = 0; i < spots.length; i++) {
      const p = Math.max(0, Math.sin(t * 2.8 + i * 1.9) - 0.55) / 0.45;
      sparkle(ctx, spots[i]![0], spots[i]![1], 8 * p, '#FFFFFF');
    }
  },
};

// ================= Lucky Gavel: a purple lacquer drum gavel with a turning clover =================
const luckyDrum = (x: number): Trace => (c) => {
  c.moveTo(x, -25);
  c.quadraticCurveTo(x + 10, -32, x + 20, -25);
  c.quadraticCurveTo(x + 23, 0, x + 20, 25);
  c.quadraticCurveTo(x + 10, 32, x, 25);
  c.quadraticCurveTo(x - 3, 0, x, -25);
  c.closePath();
};
const luckyWaist: Trace = (c) => roundRect(c, -25, -19, 50, 38, 4);
const luckyOutline: Trace = (c) => {
  luckyDrum(-44)(c);
  luckyWaist(c);
  luckyDrum(24)(c);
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
    inkLine(ctx, [0, -s * 0.2, 0, -s * 0.62], lw * 0.8, 'rgba(230,255,240,0.7)');
  }
  disc(ctx, 0, 0, s * 0.19, '#FFF0A0');
  ctx.restore();
}

function coin(ctx: Ctx, x: number, y: number, r: number, spin: number, lw: number): void {
  const w = Math.max(0.6, Math.abs(Math.cos(spin)) * r);
  ctx.beginPath();
  ctx.ellipse(x, y, w, r, 0, 0, TAU);
  ctx.fillStyle = '#FFC93C';
  ctx.fill();
  inkStroke(ctx, lw * 0.6);
  ctx.beginPath();
  ctx.ellipse(x, y, w * 0.55, r * 0.6, 0, 0, TAU);
  inkStroke(ctx, 0.9, '#FFF4B8');
}

const LACQUER = { base: '#7C45E8', dark: '#351478', light: '#CDB0FF' };

const lucky: HammerDesign = {
  face: 44,
  accent: '#8B5CF6',
  aura: '#8B5CF6',
  grade: 2,
  handle: {
    wood: { base: '#6B45BC', dark: '#2E1766', light: '#AC8AF0' },
    wrap: '#1F9D63', wrapDark: '#08522F',
    cap: GOLD,
    pommel: 'gem',
    gemColor: '#2FD07A',
    tassel: '#F2B21E',
  },
  outline: luckyOutline,
  trail: ['110,40,220', '80,230,140', '255,245,190'],
  head(ctx, lw) {
    // golden horseshoe crest
    ctx.beginPath();
    ctx.arc(0, -29, 13, Math.PI * 0.8, Math.PI * 2.2);
    inkStroke(ctx, 8.5 + lw * 1.6);
    inkStroke(ctx, 8.5, '#FFC22A');
    inkStroke(ctx, 2.4, '#FFF1A0');
    for (let i = 0; i < 5; i++) {
      const a = Math.PI * (1 + i * 0.25);
      disc(ctx, Math.cos(a) * 13, -29 + Math.sin(a) * 13, 1.5, '#8A5200');
    }
    metal(ctx, luckyWaist, [-25, -19, 50, 38], LACQUER, lw);
    band(ctx, -25.5, -19, 51, 7, GOLD, 'wave', lw * 0.65);
    band(ctx, -25.5, 12, 51, 7, GOLD, 'wave', lw * 0.65);
    for (const x of [-44, 24]) {
      metal(ctx, luckyDrum(x), [x - 2, -29, 24, 58], LACQUER, lw);
      band(ctx, x - 1.6, -24, 23.4, 7, GOLD, 'dot', lw * 0.65);
      band(ctx, x - 1.6, 17, 23.4, 7, GOLD, 'dot', lw * 0.65);
      gem(ctx, x + 10.4, 0, 5.4, 7.6, '#2FD07A', lw, GOLD);
    }
    gloss(ctx, -40, -14, -40.5, 9, 2.8, 0.7);
    gloss(ctx, 28, -14, 27.5, 4, 2.8, 0.55);
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, TAU);
    ctx.fillStyle = '#FFC93C';
    ctx.fill();
    inkStroke(ctx, lw);
    for (let i = 0; i < 12; i++) {
      const a = (i * TAU) / 12;
      disc(ctx, Math.cos(a) * 15.6, Math.sin(a) * 15.6, 1.2, '#8A5200');
    }
    disc(ctx, 0, 0, 13, '#FFF5C8');
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, TAU);
    inkStroke(ctx, lw * 0.6);
  },
  live(ctx, lw, t) {
    glow(ctx, 0, 0, 24, '#6CFFA8', 0.22 + 0.18 * Math.sin(t * 3));
    clover(ctx, 0, 0, 10.5, Math.sin(t * 1.3) * 0.5, '#1FB45E', lw * 0.5);
    sweep(ctx, luckyOutline, t, 3.4, 0.5);
    for (let i = 0; i < 3; i++) {
      const p = (t * 0.38 + i / 3) % 1;
      const x = -38 + i * 36 + Math.sin(t * 2 + i * 2) * 6;
      ctx.globalAlpha = Math.sin(p * Math.PI);
      if (i === 1) coin(ctx, x + 12, -23 - p * 24, 5.4, t * 5, lw);
      else clover(ctx, x, -26 - p * 18, 5.2, p * 2.4 + i, '#46E08C', lw * 0.4);
      sparkle(ctx, x + 11, -22 - p * 22, 4.4, '#FFF3A0');
      ctx.globalAlpha = 1;
    }
    sparkle(ctx, -44, 27, 7 * Math.max(0, Math.sin(t * 2.2) - 0.6) * 2.5, '#FFFFFF');
  },
};

// ================= Cosmic Breaker: a captured galaxy inside a star-forged meteor =================
const meteor: Trace = (c) =>
  poly(c, [-45, -6, -37, -23, -21, -28, -10, -34, 7, -29, 24, -32, 36, -17, 43, 1, 34, 21, 17, 26, 6, 34, -14, 29, -35, 24, -44, 10]);
const crystalHorn = (x: number, y: number, a: number, len: number, w: number): Trace => (c) => {
  const cs = Math.cos(a);
  const sn = Math.sin(a);
  poly(c, [
    x - sn * w, y + cs * w, x + cs * len * 0.7 - sn * w * 0.6, y + sn * len * 0.7 + cs * w * 0.6,
    x + cs * len, y + sn * len, x + cs * len * 0.68 + sn * w * 0.6, y + sn * len * 0.68 - cs * w * 0.6,
    x + sn * w, y - cs * w,
  ]);
};

function ring(ctx: Ctx, front: boolean, lw: number): void {
  ctx.save();
  ctx.rotate(-0.3);
  ctx.beginPath();
  ctx.ellipse(0, 2, 49, 14, 0, front ? 0 : Math.PI, front ? Math.PI : TAU);
  inkStroke(ctx, 4.8 + lw);
  inkStroke(ctx, 4.8, '#FFC93C');
  inkStroke(ctx, 1.4, '#FFF7C8');
  ctx.restore();
}

function moonlet(ctx: Ctx, t: number, speed: number, phase: number, r: number, col: string, front: boolean, lw: number): void {
  const a = t * speed + phase;
  if (Math.sin(a) >= 0 !== front) return;
  const x0 = Math.cos(a) * 49;
  const y0 = Math.sin(a) * 14 + 2;
  const x = x0 * Math.cos(-0.3) - y0 * Math.sin(-0.3);
  const y = x0 * Math.sin(-0.3) + y0 * Math.cos(-0.3);
  glow(ctx, x, y, r * 2.4, col, 0.85);
  disc(ctx, x, y, r, col);
  disc(ctx, x - r * 0.25, y - r * 0.25, r * 0.5, '#FFFFFF');
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  inkStroke(ctx, lw * 0.6);
}

const cosmic: HammerDesign = {
  face: 43,
  accent: '#00E5FF',
  aura: '#3D6BFF',
  grade: 2,
  handle: {
    wood: { base: '#332E74', dark: '#100D33', light: '#7068C8' },
    wrap: '#171342', wrapDark: '#3A2F7E',
    cap: GOLD,
    pommel: 'gem',
    gemColor: '#00E5FF',
    inlay: '#3DF5FF',
    tassel: '#7C3AED',
  },
  outline: meteor,
  trail: ['120,50,255', '40,210,255', '255,250,215'],
  under(ctx, lw, t) {
    // nebula wisps
    for (let i = 0; i < 3; i++) {
      const a = t * 0.5 + (i * TAU) / 3;
      glow(ctx, Math.cos(a) * 24, Math.sin(a) * 18, 30, ['#B63BFF', '#00C8FF', '#FF4FB8'][i]!, 0.5);
    }
    ring(ctx, false, lw);
    moonlet(ctx, t, 1.8, 0, 5, '#7CF3FF', false, lw);
    moonlet(ctx, t, 1.8, 3.4, 3.4, '#FF8FE0', false, lw);
  },
  head(ctx, lw) {
    for (const [x, y, a, len, w, col] of [
      [-18, -24, -2.05, 20, 6, '#6FF0FF'], [2, -27, -1.45, 22, 6.5, '#C58CFF'], [22, -26, -0.95, 18, 5.5, '#FF8FE0'],
    ] as const) {
      ctx.beginPath();
      crystalHorn(x, y, a, len, w)(ctx);
      ctx.fillStyle = col;
      ctx.fill();
      inkStroke(ctx, lw * 0.9);
      inkLine(ctx, [x, y - 2, x + Math.cos(a) * len * 0.8, y + Math.sin(a) * len * 0.8], 1.3, '#FFFFFF');
    }
    metal(ctx, meteor, [-45, -34, 88, 68], { base: '#302874', dark: '#100C34', light: '#8578E0' }, lw, 1.4);
    ctx.save();
    ctx.beginPath();
    meteor(ctx);
    ctx.clip();
    for (const [x, y, r] of [[-32, -10, 5], [30, -15, 4.5], [30, 12, 6], [-28, 17, 4], [14, 26, 3.4]] as const) {
      disc(ctx, x, y, r, '#120E3C');
      ctx.beginPath();
      ctx.arc(x, y, r - 0.6, 0.1, 2.7);
      inkStroke(ctx, 1.6, '#8F84E8');
    }
    ctx.restore();
    // star-forged armour on the striking face
    metal(ctx, (c) => poly(c, [-45, -6, -37, -22, -30, -20, -27, 0, -30, 20, -36, 23, -44, 10]),
      [-45, -22, 18, 45], GOLD, lw * 0.9);
    gem(ctx, -36, 0, 4, 7, '#2FE6FF', lw * 0.9);
    // the window into the galaxy
    ctx.beginPath();
    ctx.arc(2, 0, 21, 0, TAU);
    ctx.fillStyle = '#FFC93C';
    ctx.fill();
    inkStroke(ctx, lw);
    for (let i = 0; i < 8; i++) {
      const a = (i * TAU) / 8;
      disc(ctx, 2 + Math.cos(a) * 18.4, Math.sin(a) * 18.4, 1.6, '#8A5200');
    }
    disc(ctx, 2, 0, 16, '#0B0626');
    ctx.beginPath();
    ctx.arc(2, 0, 16, 0, TAU);
    inkStroke(ctx, lw * 0.8);
  },
  live(ctx, lw, t) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(2, 0, 15.4, 0, TAU);
    ctx.clip();
    glow(ctx, 2, 0, 17, '#9B3BFF', 0.95);
    // spiral arms
    ctx.translate(2, 0);
    ctx.rotate(t * 1.3);
    for (let arm = 0; arm < 3; arm++) {
      ctx.rotate(TAU / 3);
      ctx.beginPath();
      ctx.moveTo(1, 0);
      ctx.quadraticCurveTo(8, -1, 9, 7);
      ctx.quadraticCurveTo(9, 13, 2, 15);
      inkStroke(ctx, 3.6, 'rgba(70,220,255,0.75)');
      inkStroke(ctx, 1.2, '#E8FFFF');
      disc(ctx, 11, -5, 1.1, '#FFFFFF');
    }
    ctx.restore();
    const beat = 0.5 + 0.5 * Math.sin(t * 3.2);
    glow(ctx, 2, 0, 9 + beat * 4, '#FFF2B0', 0.95);
    sparkle(ctx, 2, 0, 7 + beat * 4, '#FFFFFF', t * 0.8);
    ctx.beginPath();
    ctx.arc(2, 0, 13, 3.6, 4.7);
    inkStroke(ctx, 1.8, 'rgba(255,255,255,0.75)');
    for (const pts of [[-27, -14, -19, -10, -22, -22], [23, -10, 31, -4, 40, 0], [-12, 19, -17, 25, -12, 30], [20, 14, 25, 20]]) {
      inkLine(ctx, pts, 3 + beat, 'rgba(0,229,255,0.65)');
      inkLine(ctx, pts, 1.1, '#EAFFFF');
    }
    ring(ctx, true, lw);
    moonlet(ctx, t, 1.8, 0, 5, '#7CF3FF', true, lw);
    moonlet(ctx, t, 1.8, 3.4, 3.4, '#FF8FE0', true, lw);
    for (let i = 0; i < 6; i++) {
      const p = 0.5 + 0.5 * Math.sin(t * 2.6 + i * 1.7);
      sparkle(ctx, [-46, 40, -30, 44, -5, 24][i]!, [-24, -26, 30, 20, -46, 36][i]!, 1 + p * 3.8, '#FFFFFF');
    }
  },
};

export const SPECIAL_DESIGNS = { magnet, guard, fever, prism, lucky, cosmic };