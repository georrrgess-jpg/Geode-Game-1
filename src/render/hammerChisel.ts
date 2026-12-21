/**
 * The clockwork auto-chisel: a little brass helper perched left of the geode.
 * Design space: feet centre at (0,0), 100 units tall, the geode is to the right.
 */
import { INK } from '../shared/theme';
import {
  cel, clamp, disc, easeInCubic, gearPath, glow, inkStroke, lerp, poly, roundRect, sparkle, TAU, type Ctx,
} from './fxMath';

export interface ChiselPose {
  x: number; // feet centre, CSS px
  y: number;
  size: number; // height
  time: number;
  /** 0..1 toward the next automatic strike. */
  progress: number;
  /** 0..1 windup of an automatic strike in flight, else null. */
  strike: number | null;
  /** Seconds since its last strike landed, else null. */
  recoil: number | null;
  /** Seconds since it was poked or upgraded, else null. */
  jig: number | null;
  level: number;
}

export const CHISEL_JIG_TIME = 1.1;

const BRASS = { base: '#E3AC45', dark: '#AE7521', light: '#FFE08C' };
const COPPER = { base: '#D9774A', dark: '#A04E2C', light: '#FFB08A' };
const STEEL = { base: '#BCC6DA', dark: '#7D88A4', light: '#F4F8FF' };

export function drawChisel(ctx: Ctx, p: ChiselPose): void {
  const s = p.size / 100;
  if (!(s > 0)) return;
  const lw = clamp(2.6 / s, 2.2, 5);
  const t = p.time;

  const jig = p.jig !== null && p.jig < CHISEL_JIG_TIME ? p.jig / CHISEL_JIG_TIME : null;
  const fade = jig === null ? 0 : 1 - jig;
  const hop = jig === null ? 0 : Math.abs(Math.sin(jig * Math.PI * 3)) * 26 * fade;
  const rock = jig === null ? 0 : Math.sin(jig * Math.PI * 6) * 0.2 * fade;
  const breathe = Math.sin(t * 2.3) * 1.2;

  // reach of the chisel along its own axis
  let reach = Math.sin(t * 2.3) * 0.8;
  let lean = 0;
  if (p.strike !== null) {
    if (p.strike < 0.6) {
      reach = lerp(0, -11, p.strike / 0.6);
      lean = -0.09 * (p.strike / 0.6);
    } else {
      const k = easeInCubic((p.strike - 0.6) / 0.4);
      reach = lerp(-11, 15, k);
      lean = lerp(-0.09, 0.13, k);
    }
  } else if (p.recoil !== null && p.recoil < 0.3) {
    const k = 1 - p.recoil / 0.3;
    reach = 15 * k * k;
    lean = 0.13 * k;
  }

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(s, s);
  ctx.lineJoin = 'round';

  // contact shadow
  ctx.fillStyle = 'rgba(30,27,46,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 1, 34 - hop * 0.3, 6.5, 0, 0, TAU);
  ctx.fill();

  ctx.translate(0, -hop);
  ctx.rotate(rock);

  // boots
  for (const x of [-17, 13]) {
    cel(ctx, (c) => {
      c.moveTo(x - 10, 0);
      c.quadraticCurveTo(x - 11, -13, x - 1, -13);
      c.quadraticCurveTo(x + 12, -12, x + 12, 0);
      c.closePath();
    }, [x - 11, -13, 23, 13], COPPER, lw);
  }

  ctx.rotate(lean);
  ctx.translate(0, breathe * 0.4);

  // back gear
  const spin = t * 1.4 + (jig === null ? 0 : (1 - (1 - jig) ** 3) * 16);
  cel(ctx, (c) => gearPath(c, -28, -46, 21, 9, spin), [-49, -67, 42, 42], BRASS, lw);
  ctx.beginPath();
  ctx.arc(-28, -46, 8, 0, TAU);
  ctx.fillStyle = '#7D5418';
  ctx.fill();
  inkStroke(ctx, lw * 0.7);

  // antenna with a charge lamp
  const charge = clamp(p.progress, 0, 1);
  const sway = Math.sin(t * 3.1) * 2.5 + rock * 30;
  ctx.beginPath();
  ctx.moveTo(-4, -72);
  ctx.quadraticCurveTo(-8, -86, -6 + sway, -92);
  inkStroke(ctx, lw * 1.5);
  const hot = charge > 0.82 || p.strike !== null;
  if (hot) glow(ctx, -6 + sway, -95, 17, '#7CFFB0', 0.85);
  ctx.beginPath();
  ctx.arc(-6 + sway, -95, 7, 0, TAU);
  ctx.fillStyle = hot ? '#8CFFC0' : '#FF8A5C';
  ctx.fill();
  inkStroke(ctx, lw);
  disc(ctx, -8.4 + sway, -97.4, 2, '#FFFFFF');

  // dome body
  const body = (c: Ctx): void => {
    c.moveTo(-28, -17);
    c.bezierCurveTo(-38, -58, -24, -76, 0, -76);
    c.bezierCurveTo(26, -76, 37, -58, 28, -17);
    c.quadraticCurveTo(24, -8, 0, -8);
    c.quadraticCurveTo(-24, -8, -28, -17);
    c.closePath();
  };
  cel(ctx, body, [-33, -76, 66, 68], BRASS, lw);
  for (const [x, y] of [[-24, -20], [23, -20], [-22, -61], [-3, -71]] as const) disc(ctx, x, y, 2.3, '#FFF0C0');

  // belly charge dial
  ctx.beginPath();
  ctx.arc(1, -26, 14, 0, TAU);
  ctx.fillStyle = '#3A2F4C';
  ctx.fill();
  inkStroke(ctx, lw * 0.9);
  if (charge > 0.01) {
    ctx.beginPath();
    ctx.moveTo(1, -26);
    ctx.arc(1, -26, 11, -Math.PI / 2, -Math.PI / 2 + charge * TAU);
    ctx.closePath();
    ctx.fillStyle = charge > 0.82 ? '#8CFFB8' : '#35C98A';
    ctx.fill();
  }
  const na = -Math.PI / 2 + charge * TAU;
  ctx.beginPath();
  ctx.moveTo(1, -26);
  ctx.lineTo(1 + Math.cos(na) * 10, -26 + Math.sin(na) * 10);
  inkStroke(ctx, lw * 0.6, '#FFF4DC');
  disc(ctx, 1, -26, 3, '#FFE08C');

  // goggle eyes
  const happy = jig !== null;
  const blink = !happy && (t % 3.4 < 0.13 || (t + 1.9) % 7.7 < 0.1);
  for (const x of [-11, 14]) {
    ctx.beginPath();
    ctx.arc(x, -53, 12.5, 0, TAU);
    ctx.fillStyle = '#8A5A18';
    ctx.fill();
    inkStroke(ctx, lw);
    ctx.beginPath();
    ctx.arc(x, -53, 9, 0, TAU);
    ctx.fillStyle = blink || happy ? '#FFD98A' : '#FFF9EC';
    ctx.fill();
    inkStroke(ctx, lw * 0.6);
    if (happy) {
      ctx.beginPath();
      ctx.moveTo(x - 6, -50);
      ctx.quadraticCurveTo(x, -61, x + 6, -50);
      inkStroke(ctx, lw * 1.1);
    } else if (blink) {
      ctx.beginPath();
      ctx.moveTo(x - 6.5, -53);
      ctx.quadraticCurveTo(x, -49.5, x + 6.5, -53);
      inkStroke(ctx, lw);
    } else {
      disc(ctx, x + 2.6, -52.5, 5.6, INK);
      disc(ctx, x + 0.8, -55, 2.2, '#FFFFFF');
      disc(ctx, x + 4.2, -50.5, 1, '#FFFFFF');
    }
  }
  // cheeks and mouth
  ctx.fillStyle = 'rgba(235,85,85,0.45)';
  for (const x of [-23, 26]) {
    ctx.beginPath();
    ctx.ellipse(x, -41, 4.6, 2.8, 0, 0, TAU);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(2, -44, happy ? 5 : 3.6, 0.15, Math.PI - 0.15);
  inkStroke(ctx, lw * 0.8);

  // chisel arm, aimed slightly upward at the geode
  ctx.save();
  ctx.translate(28, -28);
  ctx.rotate(-0.2);
  // jointed brass forearm, so the hand stays attached at full reach
  ctx.beginPath();
  ctx.moveTo(-6, 3);
  ctx.quadraticCurveTo(reach * 0.5 - 2, 11, reach + 5, 1);
  inkStroke(ctx, 7 + lw * 2);
  inkStroke(ctx, 7, '#C8892C');
  ctx.translate(reach, 0);
  cel(ctx, (c) => poly(c, [16, -5, 42, -5, 56, 0, 42, 5, 16, 5]), [16, -5, 40, 10], STEEL, lw);
  cel(ctx, (c) => roundRect(c, 4, -6.5, 15, 13, 3), [4, -6.5, 15, 13],
    { base: '#B5703C', dark: '#80481F', light: '#E2A06A' }, lw);
  ctx.beginPath();
  ctx.arc(5, 1, 7.5, 0, TAU);
  ctx.fillStyle = '#F2C35A';
  ctx.fill();
  inkStroke(ctx, lw);
  if (p.recoil !== null && p.recoil < 0.16) {
    const k = 1 - p.recoil / 0.16;
    sparkle(ctx, 58, 0, 17 * k, '#FFF6B0');
    sparkle(ctx, 58, 0, 9 * k, '#FFFFFF', 0.7);
  }
  ctx.restore();

  // level plate
  if (p.level > 1) {
    ctx.beginPath();
    roundRect(ctx, -44, -20, 22, 15, 4);
    ctx.fillStyle = '#3A2F4C';
    ctx.fill();
    inkStroke(ctx, lw * 0.8);
    const pips = Math.min(3, Math.ceil(p.level / 5));
    for (let i = 0; i < pips; i++) sparkle(ctx, -33 + (i - (pips - 1) / 2) * 6.4, -12.5, 4.4, '#FFD452');
  }
  ctx.restore();
}
