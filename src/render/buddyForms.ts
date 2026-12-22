/** The five buddy forms: Pip the Cogling, Sprocket, Brass Golem, Crystal Sprite, Star Automaton. */
import {
  disc, gearPath, glow, inkStroke, poly, roundRect, sparkle, starPath, TAU, type Ctx, type Trace,
} from './fxMath';
import {
  band, BRASS, cached, COPPER, gem, GOLD, gloss, inkLine, IRON, metal, metalRect, rivet, SILVER, STEEL, type Box,
} from './hammerParts';
import { cheeks, eye, ledEye, mouth, toolArm, type FormDef, type Rig } from './buddyParts';

const BOX: Box = [-64, -122, 128, 134];
const part = (ctx: Ctx, r: Rig, key: string, paint: (c: Ctx) => void): void =>
  cached(ctx, `buddy:${key}:${r.slot}:${r.lw.toFixed(1)}`, BOX, paint);

/** Accent per slot: the main buddy and its two companions. */
const pick = (r: Rig, a: string, b: string, c: string): string => (r.slot === 1 ? b : r.slot === 2 ? c : a);

const boot = (ctx: Ctx, x: number, w: number, h: number, lw: number, tones = COPPER): void => {
  metal(ctx, (c) => {
    c.moveTo(x - w * 0.5, 0);
    c.quadraticCurveTo(x - w * 0.55, -h, x - w * 0.1, -h);
    c.quadraticCurveTo(x + w * 0.62, -h * 0.9, x + w * 0.62, 0);
    c.closePath();
  }, [x - w * 0.55, -h, w * 1.17, h], tones, lw, 0.6);
};

// ================= 0: Pip the Cogling =================
const pip: FormDef = {
  crest: [-12, -68],
  hover: () => 0,
  shadow: 30,
  draw(ctx, r) {
    const { lw, t } = r;
    const scarf = pick(r, '#E0435A', '#2F8CE8', '#36B85A');
    const y = r.breathe * 1.2;
    part(ctx, r, 'pip-feet', (c) => {
      boot(c, -14, 20, 13, lw);
      boot(c, 12, 22, 13, lw);
    });
    ctx.translate(0, y);
    // back cog
    ctx.save();
    ctx.translate(0, -41);
    ctx.rotate(t * 0.35 + r.wind * r.charge * 5);
    part(ctx, r, 'pip-cog', (c) => {
      metal(c, (k) => gearPath(k, 0, 0, 38, 11, 0), [-38, -38, 76, 76], { base: '#B9822B', dark: '#6E4610', light: '#F0C466' }, lw, 0.7);
    });
    ctx.restore();
    // little left hand
    const wave = r.cheer;
    disc(ctx, -32 - wave * 2, -28 - wave * 34, 7, '#C98A2C');
    ctx.beginPath();
    ctx.arc(-32 - wave * 2, -28 - wave * 34, 7, 0, TAU);
    inkStroke(ctx, lw);
    part(ctx, r, 'pip-body', (c) => {
      metal(c, (k) => {
        k.moveTo(30, -41);
        k.arc(0, -41, 30, 0, TAU);
      }, [-30, -71, 60, 60], { base: '#EDB23C', dark: '#A8660F', light: '#FFE9A0' }, lw, 1.4);
      // cream face plate
      c.beginPath();
      c.ellipse(4, -43, 23, 20, 0, 0, TAU);
      c.fillStyle = '#FFF0CC';
      c.fill();
      inkStroke(c, lw * 0.8);
      for (const [x, yy] of [[-22, -55], [-25, -36], [-4, -66]] as const) rivet(c, x, yy, 2.2, '#FFF0BE', lw);
      gloss(c, -18, -59, -9, -65, 3.4, 0.85);
      // scarf band
      c.beginPath();
      c.moveTo(-27, -28);
      c.quadraticCurveTo(0, -13, 28, -28);
      c.quadraticCurveTo(22, -16, 14, -14);
      c.quadraticCurveTo(0, -9, -14, -14);
      c.quadraticCurveTo(-23, -18, -27, -28);
      c.closePath();
      c.fillStyle = scarf;
      c.fill();
      inkStroke(c, lw);
      inkLine(c, [-18, -20, -4, -15, 14, -17], 1.4, 'rgba(255,255,255,0.55)');
    });
    // scarf tail
    const flap = Math.sin(t * 4) * 2.5 - r.hit * 8;
    ctx.beginPath();
    poly(ctx, [-21, -20, -41, -17 + flap, -36, -11 + flap, -43, -5 + flap, -18, -12]);
    ctx.fillStyle = scarf;
    ctx.fill();
    inkStroke(ctx, lw);
    // eyes
    eye(ctx, r, -5, -47, 8.4, 10, '#1F9E8A', '#FFF0CC', -1);
    eye(ctx, r, 14.5, -47, 8.4, 10, '#1F9E8A', '#FFF0CC', 1);
    cheeks(ctx, -14, 23, -35);
    mouth(ctx, r, 5, -33, 4.6);
    // cog sprout: spins faster as it charges
    const sway = Math.sin(t * 3) * 2.6 - r.hit * 5 + r.wind * -3;
    inkLine(ctx, [0, -70, sway * 0.5, -80, sway, -85], lw * 2.4);
    inkLine(ctx, [0, -70, sway * 0.5, -80, sway, -85], lw * 0.9, '#D9A23C');
    if (r.charge > 0.8) glow(ctx, sway, -91, 18, '#7CFFB0', 0.9);
    ctx.save();
    ctx.translate(sway, -91);
    ctx.rotate(t * (1.5 + r.charge * r.charge * 9));
    part(ctx, r, 'pip-sprout', (c) => {
      c.beginPath();
      gearPath(c, 0, 0, 11, 7, 0);
      c.fillStyle = '#FFCC4A';
      c.fill();
      inkStroke(c, lw * 0.9);
    });
    ctx.restore();
    disc(ctx, sway, -91, 4.4, r.charge > 0.8 ? '#8CFFC0' : '#FF8A5C');
    ctx.beginPath();
    ctx.arc(sway, -91, 4.4, 0, TAU);
    inkStroke(ctx, lw * 0.7);
    disc(ctx, sway - 1.4, -92.4, 1.4, '#FFFFFF');

    toolArm(ctx, r, {
      sx: 22, sy: -29, width: 9, color: '#C98A2C', hand: '#E9A93C', handR: 7.5, toolKey: 'pip', tip: 36, glow: '#FFE27A',
      tool(c) {
        metalRect(c, -11, -5, 22, 10, 4, { base: '#B5703C', dark: '#6E3E17', light: '#E8AE72' }, lw, 0.6);
        metalRect(c, 9, -6.5, 6, 13, 2, BRASS, lw, 0.5);
        metal(c, (k) => poly(k, [15, -4, 27, -4, 38, 0, 27, 5, 15, 4]), [15, -5, 23, 10], SILVER, lw, 0.6);
      },
    });
  },
};

// ================= 1: Sprocket, the workshop mechanic =================
const sprocket: FormDef = {
  crest: [16, -88],
  hover: () => 0,
  shadow: 30,
  draw(ctx, r) {
    const { lw, t } = r;
    const suit = pick(r, '#3B72D8', '#B45AD8', '#2FA66A');
    const suitTones = { base: suit, dark: pick(r, '#1E3E86', '#6B2A8E', '#14603A'), light: pick(r, '#9EC4FF', '#EDB6FF', '#A6F0C4') };
    const y = r.breathe;
    part(ctx, r, 'spr-legs', (c) => {
      for (const x of [-10, 9]) {
        inkLine(c, [x * 0.8, -26, x, -8], 8 + lw * 2);
        inkLine(c, [x * 0.8, -26, x, -8], 8, '#6D7692');
      }
      boot(c, -13, 23, 14, lw, { base: '#7B4A34', dark: '#43251A', light: '#C08A68' });
      boot(c, 12, 25, 14, lw, { base: '#7B4A34', dark: '#43251A', light: '#C08A68' });
    });
    ctx.translate(0, y);
    // back arm
    const up = r.cheer;
    inkLine(ctx, [-14, -40, -28 - up * 2, -30 - up * 28], 7 + lw * 2);
    inkLine(ctx, [-14, -40, -28 - up * 2, -30 - up * 28], 7, '#C9774C');
    disc(ctx, -29 - up * 2, -29 - up * 30, 6.5, '#8B5A3C');
    ctx.beginPath();
    ctx.arc(-29 - up * 2, -29 - up * 30, 6.5, 0, TAU);
    inkStroke(ctx, lw);
    part(ctx, r, 'spr-body', (c) => {
      metal(c, (k) => {
        k.moveTo(-17, -48);
        k.quadraticCurveTo(0, -54, 17, -48);
        k.quadraticCurveTo(24, -32, 19, -20);
        k.quadraticCurveTo(0, -15, -19, -20);
        k.quadraticCurveTo(-24, -32, -17, -48);
        k.closePath();
      }, [-22, -52, 44, 35], suitTones, lw);
      metalRect(c, -10, -43, 20, 14, 4, suitTones, lw * 0.7, 0.6);
      for (const x of [-12, 12]) rivet(c, x, -44, 3, '#FFD452', lw);
      metalRect(c, -20, -26, 40, 7, 2.5, { base: '#7B4A34', dark: '#43251A', light: '#C08A68' }, lw * 0.8, 0.5);
      gem(c, 0, -22.5, 4.2, 3.6, '#FFC93C', lw * 0.8);
      // wrench in the pocket
      inkLine(c, [-3, -35, -6, -47], 2.6 + lw);
      inkLine(c, [-3, -35, -6, -47], 2.6, '#D5DEF2');
    });
    // gear ears
    for (const [x, dir] of [[-29, 1], [29, -1]] as const) {
      ctx.save();
      ctx.translate(x, -68);
      ctx.rotate(t * 0.8 * dir + r.wind * r.charge * 6 * dir);
      part(ctx, r, 'spr-ear', (c) => {
        c.beginPath();
        gearPath(c, 0, 0, 12, 8, 0);
        c.fillStyle = '#B9C4DA';
        c.fill();
        inkStroke(c, lw * 0.9);
        disc(c, 0, 0, 4.4, '#5E6988');
      });
      ctx.restore();
    }
    part(ctx, r, 'spr-head', (c) => {
      metalRect(c, -27, -89, 56, 41, 17, { base: '#E2895A', dark: '#96421F', light: '#FFCBA8' }, lw, 1.3);
      c.beginPath();
      roundRect(c, -18, -80, 42, 29, 13);
      c.fillStyle = '#FFE8CF';
      c.fill();
      inkStroke(c, lw * 0.8);
      // goggles pushed up
      inkLine(c, [-27, -83, 29, -83], 5 + lw);
      inkLine(c, [-27, -83, 29, -83], 5, '#5A3A2C');
      for (const x of [-9, 13]) {
        c.beginPath();
        c.arc(x, -85, 9.5, 0, TAU);
        c.fillStyle = '#D9A23C';
        c.fill();
        inkStroke(c, lw);
        disc(c, x, -85, 6, '#43D6E0');
        inkLine(c, [x - 3.5, -86, x - 0.5, -89], 2, '#FFFFFF');
      }
      rivet(c, -23, -58, 2, '#FFE0B8', lw);
      rivet(c, 25, -58, 2, '#FFE0B8', lw);
    });
    eye(ctx, r, -5, -68, 7.6, 9.4, '#C9661C', '#FFE8CF', -1);
    eye(ctx, r, 13, -68, 7.6, 9.4, '#C9661C', '#FFE8CF', 1);
    cheeks(ctx, -12, 20, -58);
    mouth(ctx, r, 5, -57, 5.5);
    // spring antenna
    const sway = Math.sin(t * 4.2) * 3 - r.hit * 6;
    ctx.beginPath();
    ctx.moveTo(2, -92);
    for (let i = 1; i <= 5; i++) ctx.lineTo(2 + (i % 2 ? 4 : -4) + (sway * i) / 6, -92 - i * 2.6);
    ctx.lineTo(2 + sway, -108);
    inkStroke(ctx, lw * 1.3);
    if (r.charge > 0.8) glow(ctx, 2 + sway, -110, 15, '#FFE27A', 0.95);
    disc(ctx, 2 + sway, -110, 5, r.charge > 0.8 ? '#FFF2A0' : '#FF6B6B');
    ctx.beginPath();
    ctx.arc(2 + sway, -110, 5, 0, TAU);
    inkStroke(ctx, lw * 0.8);

    toolArm(ctx, r, {
      sx: 17, sy: -38, width: 8.5, color: '#C9774C', hand: '#8B5A3C', handR: 7.2, toolKey: 'sprocket', tip: 39, glow: '#FFB45A',
      tool(c) {
        // pneumatic chisel
        c.beginPath();
        c.moveTo(-10, -2);
        c.quadraticCurveTo(-18, 6, -13, 14);
        inkStroke(c, 3 + lw * 1.6);
        inkStroke(c, 3, '#D4384C');
        metalRect(c, -11, -7.5, 27, 15, 5, BRASS, lw, 0.7);
        band(c, -4, -8.5, 7, 17, COPPER, 'dot', lw * 0.6);
        metalRect(c, 15, -5, 8, 10, 2, IRON, lw, 0.5);
        metal(c, (k) => poly(k, [23, -3.2, 33, -3.2, 41, 0, 33, 4, 23, 3.2]), [23, -4, 18, 8], SILVER, lw, 0.5);
      },
    });
  },
};

// ================= 2: Brass Golem =================
const GOLEM = { base: '#D99A34', dark: '#80501A', light: '#FFDA85' };

const golem: FormDef = {
  crest: [-13, -90],
  hover: () => 0,
  shadow: 44,
  draw(ctx, r) {
    const { lw, t } = r;
    const core = pick(r, '#FF8A1F', '#3FD0FF', '#57E57A');
    const trim = pick(r, '#B4233F', '#2457B8', '#1E7A46');
    const trimTones = { base: trim, dark: pick(r, '#6A0E24', '#102A66', '#0B4224'), light: pick(r, '#FF8FA0', '#8FB8FF', '#8FE8AE') };
    const y = r.breathe * 1.4;
    part(ctx, r, 'gol-legs', (c) => {
      for (const x of [-21, 17]) {
        metalRect(c, x - 9, -22, 19, 16, 5, IRON, lw, 0.7);
        boot(c, x, 27, 12, lw, GOLEM);
      }
    });
    ctx.translate(0, y);
    // steam from the shoulder stacks
    for (let i = 0; i < 3; i++) {
      const p = (t * (0.6 + r.charge * 0.8) + i / 3) % 1;
      ctx.globalAlpha = (1 - p) * (0.45 + r.charge * 0.45);
      disc(ctx, -30 - p * 7, -86 - p * 22, 3 + p * 5.5, '#F2F0FA');
      ctx.globalAlpha = 1;
    }
    // ground fist, raised when cheering
    const up = r.cheer;
    const fx = -42 - up * 2;
    const fy = -18 - up * 50;
    inkLine(ctx, [-30, -54, -46, -40 - up * 18, fx, fy], 11 + lw * 2);
    inkLine(ctx, [-30, -54, -46, -40 - up * 18, fx, fy], 11, '#8C92AC');
    ctx.save();
    ctx.translate(fx, fy);
    part(ctx, r, 'gol-fist', (c) => {
      metalRect(c, -12, -11, 24, 22, 8, GOLEM, lw);
      for (const x of [-5, 1, 7]) inkLine(c, [x, 2, x, 10], lw * 0.8);
      metalRect(c, -10, -14, 20, 7, 2.5, trimTones, lw * 0.7, 0.5);
    });
    ctx.restore();

    part(ctx, r, 'gol-torso', (c) => {
      metalRect(c, -34, -87, 10, 22, 3, IRON, lw, 0.7);
      metalRect(c, -36, -92, 14, 7, 2.5, COPPER, lw * 0.8, 0.5);
      const torso: Trace = (k) => {
        k.moveTo(-34, -66);
        k.quadraticCurveTo(0, -78, 34, -66);
        k.quadraticCurveTo(36, -36, 22, -17);
        k.quadraticCurveTo(0, -11, -22, -17);
        k.quadraticCurveTo(-36, -36, -34, -66);
        k.closePath();
      };
      metal(c, torso, [-36, -75, 72, 62], GOLEM, lw, 1.6);
      band(c, -23, -23, 46, 8, trimTones, 'diamond', lw * 0.8);
      for (const [x, yy] of [[-27, -44], [27, -44], [-20, -29], [20, -29]] as const) rivet(c, x, yy, 2.6, '#FFF0BE', lw);
      // furnace window
      c.beginPath();
      c.arc(1, -40, 15, 0, TAU);
      c.fillStyle = '#7A4A10';
      c.fill();
      inkStroke(c, lw);
      disc(c, 1, -40, 11, '#2A1430');
      // pauldrons
      for (const s of [-1, 1]) {
        metal(c, (k) => {
          k.moveTo(s * 20, -60);
          k.bezierCurveTo(s * 18, -84, s * 48, -82, s * 47, -56);
          k.quadraticCurveTo(s * 34, -48, s * 20, -60);
          k.closePath();
        }, [s < 0 ? -48 : 18, -80, 30, 30], GOLEM, lw, 1.2);
        gem(c, s * 34, -64, 5.6, 6.4, trim, lw, SILVER);
      }
    });
    // living core
    const pulse = 0.65 + 0.35 * Math.sin(t * (3 + r.charge * 8));
    glow(ctx, 1, -40, 17 + r.charge * 9, core, 0.45 + r.charge * 0.5);
    disc(ctx, 1, -40, 5 + r.charge * 3.5 * pulse + 1.5, core);
    disc(ctx, 1, -40, 2.4 + r.charge * 2, '#FFF6C8');
    for (const x of [-3, 5]) inkLine(ctx, [x, -50, x, -30], lw * 1.1, '#7A4A10');

    // small head with a glowing visor
    ctx.save();
    ctx.translate(3, r.wind * 2.5 - r.cheer * 3);
    part(ctx, r, 'gol-head', (c) => {
      metal(c, (k) => {
        k.moveTo(-19, -67);
        k.bezierCurveTo(-21, -103, 23, -103, 21, -67);
        k.quadraticCurveTo(1, -62, -19, -67);
        k.closePath();
      }, [-21, -95, 42, 30], GOLEM, lw, 1.2);
      c.beginPath();
      roundRect(c, -13, -86, 33, 15, 7);
      c.fillStyle = '#1E1430';
      c.fill();
      inkStroke(c, lw);
      metalRect(c, -4, -99, 9, 11, 3, trimTones, lw * 0.8, 0.6);
      metalRect(c, -17, -72, 36, 7, 3, IRON, lw * 0.8, 0.5);
      for (const x of [-9, -1, 7]) inkLine(c, [x, -71, x, -66], lw * 0.7);
    });
    const eyes = r.slot === 1 ? '#7CF6FF' : r.slot === 2 ? '#8CFF9E' : '#FFD23F';
    ledEye(ctx, r, -3, -78.5, 4.8, eyes, -1);
    ledEye(ctx, r, 11, -78.5, 4.8, eyes, 1);
    ctx.restore();

    toolArm(ctx, r, {
      sx: 29, sy: -52, width: 12, color: '#8C92AC', hand: '#E0A23A', handR: 11, toolKey: `golem`, tip: 39, glow: '#FFB03A',
      tool(c) {
        metalRect(c, -15, -6, 30, 12, 4, { base: '#6E4A30', dark: '#3A2214', light: '#B08660' }, lw, 0.6);
        metalRect(c, -17, -8, 7, 16, 2.5, GOLD, lw, 0.5);
        metalRect(c, 11, -11, 9, 22, 3, IRON, lw, 0.6);
        metal(c, (k) => poly(k, [20, -9, 31, -9, 41, 0, 31, 9, 20, 9]), [20, -9, 21, 18], STEEL, lw, 0.8);
        inkLine(c, [23, 0, 37, 0], 1.6, '#FFFFFF');
      },
    });
  },
};

// ================= 3: Crystal Sprite =================
function crystalShard(ctx: Ctx, len: number, w: number, fill: string, lw: number): void {
  ctx.beginPath();
  poly(ctx, [0, 0, len * 0.35, -w, len * 0.82, -w * 0.62, len, 0, len * 0.7, w * 0.8, len * 0.25, w * 0.55]);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  poly(ctx, [0, 0, len * 0.35, -w, len * 0.82, -w * 0.62, len, 0]);
  ctx.fill();
  ctx.beginPath();
  poly(ctx, [0, 0, len * 0.35, -w, len * 0.82, -w * 0.62, len, 0, len * 0.7, w * 0.8, len * 0.25, w * 0.55]);
  inkStroke(ctx, lw * 0.85);
}

const sprite: FormDef = {
  crest: [-18, -84],
  hover: (t) => 9 + Math.sin(t * 2.3) * 4,
  shadow: 24,
  draw(ctx, r) {
    const { lw, t } = r;
    const body = pick(r, '#3FD8D0', '#FF8FC8', '#9BE15D');
    const deep = pick(r, '#1B8FA8', '#C23F8A', '#3F9A3A');
    const wingA = pick(r, '#B48CFF', '#FFC1E4', '#D8FFA0');
    const wingB = pick(r, '#7CF0FF', '#C9A6FF', '#7CF0C8');
    glow(ctx, 0, -48, 50, body, 0.3 + r.charge * 0.3);
    // crystal wings
    const flap = Math.sin(t * (7 + r.charge * 9)) * 0.14 + r.cheer * 0.25;
    for (const s of [-1, 1]) {
      ([[-0.72, 36, 8, wingA], [-0.2, 30, 7, wingB], [0.34, 21, 5.5, wingA]] as const).forEach(([a, len, w, col], i) => {
        ctx.save();
        ctx.translate(s * 13, -42);
        ctx.scale(s, 1);
        ctx.rotate(a - flap * (1 - i * 0.25));
        crystalShard(ctx, len + r.charge * 3, w, col, lw);
        ctx.restore();
      });
    }
    part(ctx, r, 'spt-body', (c) => {
      // gown of faceted crystal
      const gown: Trace = (k) => poly(k, [-13, -46, 13, -46, 22, -20, 10, -23, 0, -1, -10, -23, -22, -20]);
      c.beginPath();
      gown(c);
      c.fillStyle = body;
      c.fill();
      c.fillStyle = 'rgba(255,255,255,0.45)';
      c.beginPath();
      poly(c, [-13, -46, -22, -20, -10, -23, -3, -46]);
      c.fill();
      c.fillStyle = deep;
      c.beginPath();
      poly(c, [13, -46, 22, -20, 10, -23, 0, -1, 4, -30]);
      c.fill();
      inkLine(c, [-3, -46, -10, -23], 1.2, '#FFFFFF');
      inkLine(c, [4, -30, 0, -1], 1.2, 'rgba(255,255,255,0.7)');
      c.beginPath();
      gown(c);
      inkStroke(c, lw);
      gem(c, 0, -38, 5.2, 6.4, '#FF6FD0', lw, GOLD);
    });
    // head bobs a beat behind the body
    ctx.save();
    ctx.translate(0, Math.sin(t * 2.3 - 0.8) * 1.6 + r.wind * 2);
    part(ctx, r, 'spt-head', (c) => {
      for (const [x, yy, a, len, w, col] of [
        [-16, -78, -2.3, 23, 7, wingA], [-5, -86, -1.75, 27, 8, wingB], [11, -84, -1.1, 24, 7.5, wingA], [19, -74, -0.45, 17, 6, wingB],
      ] as const) {
        c.save();
        c.translate(x, yy);
        c.rotate(a);
        crystalShard(c, len, w, col, lw);
        c.restore();
      }
      metal(c, (k) => {
        k.moveTo(27, -65);
        k.arc(1, -65, 26, 0, TAU);
      }, [-25, -91, 52, 52], { base: body, dark: deep, light: '#F2FFFF' }, lw, 1.3);
      c.beginPath();
      c.ellipse(4, -61, 20, 17, 0, 0, TAU);
      c.fillStyle = '#F4FBFF';
      c.fill();
      // fringe
      c.beginPath();
      poly(c, [-18, -70, -10, -86, 16, -87, 25, -70, 15, -76, 11, -68, 5, -77, -3, -69, -7, -76]);
      c.fillStyle = body;
      c.fill();
      inkStroke(c, lw * 0.8);
      gloss(c, -16, -80, -8, -87, 3.2, 0.9);
      gem(c, 3, -81, 4, 5, '#FF6FD0', lw * 0.9);
    });
    eye(ctx, r, -5, -62, 8, 10.6, '#8B45E8', '#F4FBFF', -1);
    eye(ctx, r, 14, -62, 8, 10.6, '#8B45E8', '#F4FBFF', 1);
    cheeks(ctx, -13, 22, -51);
    mouth(ctx, r, 5, -49, 3.8);
    ctx.restore();
    // orbiting shards
    for (let i = 0; i < 3; i++) {
      const a = t * (1.3 + r.charge * 1.6) + (i * TAU) / 3;
      const x = Math.cos(a) * 42;
      const yy = -36 + Math.sin(a) * 13;
      gem(ctx, x, yy, 3.6, 5.6, i === 0 ? wingA : i === 1 ? wingB : '#FFD76A', lw * 0.8);
    }
    for (let i = 0; i < 3; i++) {
      const p = (t * 0.6 + i / 3) % 1;
      sparkle(ctx, -18 + i * 17, -6 + p * 14, 4.4 * (1 - p), '#FFFFFF');
    }

    toolArm(ctx, r, {
      sx: 14, sy: -37, width: 6.5, color: body, hand: '#F4FBFF', handR: 6, toolKey: `sprite-${r.slot}`, tip: 38, glow: '#B9F6FF',
      tool(c) {
        metalRect(c, -10, -3.5, 24, 7, 3, GOLD, lw, 0.5);
        gem(c, -11, 0, 4.6, 4.6, '#FF6FD0', lw * 0.8);
        c.save();
        c.translate(13, 0);
        crystalShard(c, 26, 7.5, wingB, lw);
        c.restore();
      },
    });
  },
};

// ================= 4: Star Automaton =================
const PEARL = { base: '#EEF1FF', dark: '#9AA0CC', light: '#FFFFFF' };

const star: FormDef = {
  crest: [-22, -92],
  hover: (t) => 6 + Math.sin(t * 2) * 2.5,
  shadow: 30,
  draw(ctx, r) {
    const { lw, t } = r;
    const cape = pick(r, '#5B35C8', '#C22E66', '#127C86');
    const capeDeep = pick(r, '#321A7E', '#7A1240', '#06474E');
    const led = pick(r, '#5CF4FF', '#FFC1F0', '#B6FF7A');
    // star halo
    ctx.save();
    ctx.translate(0, -72);
    ctx.rotate(t * 0.45 + r.wind * r.charge * 3);
    glow(ctx, 0, 0, 52, '#FFD452', 0.28 + r.charge * 0.35);
    part(ctx, r, 'star-halo', (c) => {
      c.beginPath();
      starPath(c, 0, 0, 45, 29, 8, -Math.PI / 2);
      c.fillStyle = '#FFCF45';
      c.fill();
      inkStroke(c, lw * 0.9);
      c.beginPath();
      starPath(c, 0, 0, 37, 28, 8, -Math.PI / 2);
      c.fillStyle = '#FFF0A8';
      c.fill();
    });
    ctx.restore();
    // cape
    const w1 = Math.sin(t * 3.4) * 4;
    const w2 = Math.sin(t * 3.4 + 1.7) * 4;
    const pull = r.hit * 12 + r.cheer * 6;
    ctx.beginPath();
    ctx.moveTo(-14, -48);
    ctx.quadraticCurveTo(-34 - pull, -40, -46 - pull + w1, -8 - r.cheer * 10);
    ctx.quadraticCurveTo(-32 - pull * 0.5, -14 + w2, -24, -6 + w1 * 0.5);
    ctx.quadraticCurveTo(-13, -16 + w2, -2, -10);
    ctx.lineTo(10, -46);
    ctx.closePath();
    ctx.fillStyle = cape;
    ctx.fill();
    inkStroke(ctx, lw);
    ctx.beginPath();
    ctx.moveTo(-12, -44);
    ctx.quadraticCurveTo(-24 - pull * 0.6, -30, -24, -9 + w1 * 0.5);
    ctx.quadraticCurveTo(-10, -22, -2, -13);
    ctx.fillStyle = capeDeep;
    ctx.fill();
    // hover jets
    for (const x of [-11, 11]) {
      const f = 8 + Math.sin(t * 22 + x) * 2.5 + r.charge * 4;
      glow(ctx, x, -3, 11, led, 0.8);
      ctx.beginPath();
      ctx.moveTo(x - 4.5, -5);
      ctx.quadraticCurveTo(x, -5 + f * 1.7, x + 4.5, -5);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
    }
    // free hand
    const up = r.cheer;
    inkLine(ctx, [-15, -38, -29 - up * 2, -28 - up * 26], 6 + lw * 2);
    inkLine(ctx, [-15, -38, -29 - up * 2, -28 - up * 26], 6, '#C9CDEE');
    disc(ctx, -30 - up * 2, -27 - up * 28, 6.5, '#FFD452');
    ctx.beginPath();
    ctx.arc(-30 - up * 2, -27 - up * 28, 6.5, 0, TAU);
    inkStroke(ctx, lw);

    ctx.translate(0, r.breathe * 0.8);
    part(ctx, r, 'star-body', (c) => {
      for (const x of [-11, 11]) metalRect(c, x - 8, -17, 16, 13, 6, GOLD, lw, 0.6);
      metal(c, (k) => {
        k.moveTo(-18, -48);
        k.quadraticCurveTo(0, -55, 18, -48);
        k.bezierCurveTo(25, -28, 16, -14, 0, -13);
        k.bezierCurveTo(-16, -14, -25, -28, -18, -48);
        k.closePath();
      }, [-22, -53, 44, 40], PEARL, lw, 1.2);
      band(c, -19, -25, 38, 7, GOLD, 'diamond', lw * 0.7);
      c.beginPath();
      c.arc(1, -37, 9.5, 0, TAU);
      c.fillStyle = '#FFC93C';
      c.fill();
      inkStroke(c, lw);
      disc(c, 1, -37, 6.8, '#241B52');
    });
    const beat = 0.5 + 0.5 * Math.sin(t * 4);
    glow(ctx, 1, -37, 12 + r.charge * 6, led, 0.35 + 0.4 * beat);
    ctx.beginPath();
    starPath(ctx, 1, -37, 6 + beat * 0.8, 2.6, 5, -Math.PI / 2 + r.charge * TAU);
    ctx.fillStyle = led;
    ctx.fill();

    ctx.save();
    ctx.translate(0, r.wind * 2);
    part(ctx, r, 'star-head', (c) => {
      for (const x of [-27, 29]) {
        metalRect(c, x - 7, -81, 14, 19, 6, GOLD, lw, 0.7);
        disc(c, x, -71.5, 2.8, '#FFF6C0');
      }
      metal(c, (k) => {
        k.moveTo(28, -73);
        k.ellipse(1, -73, 27, 25, 0, 0, TAU);
      }, [-26, -98, 54, 50], PEARL, lw, 1.5);
      c.beginPath();
      c.ellipse(4, -71, 21.5, 17, 0, 0, TAU);
      c.fillStyle = '#FFC93C';
      c.fill();
      inkStroke(c, lw);
      c.beginPath();
      c.ellipse(4, -71, 18.5, 14.2, 0, 0, TAU);
      c.fillStyle = '#1B1446';
      c.fill();
      for (const [x, yy] of [[-8, -79], [16, -64], [19, -76]] as const) disc(c, x, yy, 0.9, '#FFFFFF');
      inkLine(c, [-11, -74, -7, -80, -1, -83], 2.2, 'rgba(255,255,255,0.55)');
      gloss(c, -19, -85, -9, -93, 3.2, 0.9);
    });
    ledEye(ctx, r, -3, -72, 5.2, led, -1);
    ledEye(ctx, r, 12.5, -72, 5.2, led, 1);
    ctx.beginPath();
    if (r.mood === 'happy') ctx.arc(5, -65, 4, 0.15, Math.PI - 0.15);
    else {
      ctx.moveTo(2, -62.5);
      ctx.lineTo(8, -62.5);
    }
    inkStroke(ctx, 1.8, led);
    // star antenna
    const sway = Math.sin(t * 2.8) * 2.5 - r.hit * 5;
    inkLine(ctx, [1, -98, 1 + sway, -107], lw * 2.2);
    inkLine(ctx, [1, -98, 1 + sway, -107], lw * 0.9, '#FFD452');
    if (r.charge > 0.8) glow(ctx, 1 + sway, -113, 19, '#FFE27A', 0.95);
    ctx.beginPath();
    starPath(ctx, 1 + sway, -113, 9, 4.2, 5, -Math.PI / 2 + Math.sin(t * 2) * 0.25);
    ctx.fillStyle = r.charge > 0.8 ? '#FFF6B0' : '#FFCF45';
    ctx.fill();
    inkStroke(ctx, lw);
    ctx.restore();

    toolArm(ctx, r, {
      sx: 18, sy: -40, width: 7.5, color: '#C9CDEE', hand: '#FFD452', handR: 7, toolKey: 'star', tip: 40, glow: '#FFF2A0',
      tool(c) {
        metalRect(c, -11, -4, 24, 8, 3.5, { base: '#4B3A9E', dark: '#231762', light: '#9C8AF0' }, lw, 0.5);
        metal(c, (k) => poly(k, [15, -6.5, 28, -5, 42, 0, 28, 5, 15, 6.5]), [15, -7, 27, 14],
          { base: '#BDEBFF', dark: '#4C93D8', light: '#FFFFFF' }, lw, 0.6);
        c.beginPath();
        starPath(c, 13, 0, 11.5, 5.2, 5, 0);
        c.fillStyle = '#FFC93C';
        c.fill();
        inkStroke(c, lw * 0.9);
        disc(c, 13, 0, 3, '#FFF6C0');
      },
    });
    for (let i = 0; i < 4; i++) {
      const p = (t * 0.45 + i / 4) % 1;
      sparkle(ctx, -40 + i * 26, -20 - p * 70, 4.6 * Math.sin(p * Math.PI), i % 2 ? '#FFF2A0' : '#FFFFFF');
    }
  },
};

export const FORMS: readonly FormDef[] = [pip, sprocket, golem, sprite, star];
