/**
 * Small things the buddies use and show: the pick, the raised hand, the marks over their heads, the bites
 * they leave, the friendship heart. All are painted once, while the bench is idle, and only copied after.
 */
import { displayFont, INK } from '../shared/theme';
import { hash, heartPath, starPath, TAU, type Ctx } from './fxMath';
import { makeCanvas } from './geodeUtil';

export interface Prop {
  img: HTMLCanvasElement;
  /** Its size and the point it is held by, in the units it is drawn in. */
  w: number;
  h: number;
  ax: number;
  ay: number;
}

export type PropId = 'pick' | 'hand' | 'burst' | 'rays' | 'alert' | 'drop' | 'snore' | 'heart' | 'heartOff' | 'plate' | 'flag' | 'bite0' | 'bite1' | 'bite2';

interface Recipe {
  w: number;
  h: number;
  ax: number;
  ay: number;
  /** Pixels to a unit. */
  q: number;
  paint(c: Ctx): void;
}

const ink = (c: Ctx, w: number, color = INK): void => {
  c.strokeStyle = color;
  c.lineWidth = w;
  c.stroke();
};

function fade(c: Ctx, x0: number, y0: number, x1: number, y1: number, ...stops: string[]): CanvasGradient {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  return g;
}

function paintPick(c: Ctx): void {
  // the handle: ash wood with a lit edge
  const shaft = (w: number, color: string | CanvasGradient, dx = 0): void => {
    c.beginPath();
    c.moveTo(26 + dx, 52);
    c.lineTo(26 + dx, 14);
    c.strokeStyle = color;
    c.lineWidth = w;
    c.stroke();
  };
  shaft(11, INK);
  shaft(7, fade(c, 22, 0, 30, 0, '#FFD08A', '#C9762F', '#7A3E16'));
  shaft(1.6, 'rgba(255,244,214,0.9)', -2);
  const head = (): void => {
    c.beginPath();
    c.moveTo(1.5, 24);
    c.quadraticCurveTo(8, 6, 26, 5);
    c.quadraticCurveTo(44, 6, 50.5, 24);
    c.quadraticCurveTo(40, 15, 26, 16.5);
    c.quadraticCurveTo(12, 15, 1.5, 24);
    c.closePath();
  };
  head();
  c.fillStyle = fade(c, 0, 4, 0, 24, '#FFFFFF', '#BFE4F5', '#5E8FB8');
  c.fill();
  head();
  ink(c, 2.6);
  c.beginPath();
  c.moveTo(9, 14.5);
  c.quadraticCurveTo(17, 8.4, 26, 8.2);
  ink(c, 1.8, '#FFFFFF');
  // the brass collar
  c.beginPath();
  c.roundRect(20, 3, 12, 15.5, 3.4);
  c.fillStyle = fade(c, 20, 0, 32, 0, '#FFF0A8', '#FFC637', '#B9720F');
  c.fill();
  c.beginPath();
  c.roundRect(20, 3, 12, 15.5, 3.4);
  ink(c, 2.3);
}

function paintHand(c: Ctx): void {
  const fingers: ReadonlyArray<readonly [number, number, number, number, number]> = [
    [27, 44, 20.5, 16, 12.5], [36, 40, 35, 9.5, 13], [45, 42, 49.5, 14, 12.5], [52, 48, 61.5, 26.5, 11.5], [25, 58, 8, 42, 12.5],
  ];
  const shape = (grow: number, color: string | CanvasGradient): void => {
    c.strokeStyle = c.fillStyle = color;
    for (const [x0, y0, x1, y1, w] of fingers) {
      c.beginPath();
      c.moveTo(x0, y0);
      c.lineTo(x1, y1);
      c.lineWidth = w + grow * 2;
      c.stroke();
    }
    c.beginPath();
    c.ellipse(39, 57, 18.5 + grow, 18 + grow, 0, 0, TAU);
    c.fill();
  };
  // his arm, up to the cuff
  c.beginPath();
  c.moveTo(40, 82);
  c.lineTo(35, 112);
  c.lineCap = 'round';
  ink(c, 17);
  c.beginPath();
  c.moveTo(40, 82);
  c.lineTo(35, 112);
  ink(c, 12, fade(c, 32, 0, 46, 0, '#FFE28A', '#F0A42B', '#A65A12') as unknown as string);
  shape(3, INK);
  shape(0, fade(c, 12, 10, 60, 78, '#FFFFFF', '#FFF7EC', '#E3CFF0'));
  // the creases between the fingers and across the palm
  c.lineCap = 'round';
  for (const [x0, y0, x1, y1] of [[31.5, 41, 28.8, 30], [40.6, 39.6, 41.6, 27], [49.2, 44.4, 53.6, 33.5]] as const) {
    c.beginPath();
    c.moveTo(x0, y0);
    c.lineTo(x1, y1);
    ink(c, 1.7, 'rgba(94,58,110,0.75)');
  }
  c.beginPath();
  c.moveTo(29, 55);
  c.quadraticCurveTo(39, 47, 51, 55);
  ink(c, 1.8, 'rgba(120,84,140,0.5)');
  c.beginPath();
  c.moveTo(30, 65);
  c.quadraticCurveTo(38, 57.5, 47, 64);
  ink(c, 1.8, 'rgba(120,84,140,0.38)');
  // light along the near edge of each finger
  for (const [x0, y0, x1, y1] of [[17.6, 27, 17.6, 17], [31.8, 24, 32, 11], [46, 25, 46.8, 15.4], [7, 46, 5.6, 42]] as const) {
    c.beginPath();
    c.moveTo(x0, y0);
    c.lineTo(x1, y1);
    ink(c, 2.2, 'rgba(255,255,255,0.95)');
  }
  // the cuff
  c.beginPath();
  c.roundRect(23, 73, 33, 12.5, 5.5);
  c.fillStyle = fade(c, 23, 0, 56, 0, '#FFF2B0', '#FFC637', '#C47A12');
  c.fill();
  c.beginPath();
  c.roundRect(23, 73, 33, 12.5, 5.5);
  ink(c, 2.6);
  c.beginPath();
  c.moveTo(29, 77);
  c.lineTo(41, 77);
  ink(c, 1.8, 'rgba(255,255,255,0.85)');
}

/** A comic star: the clap itself. */
function paintBurst(c: Ctx): void {
  c.translate(60, 60);
  c.lineJoin = 'round';
  for (const [r, inner, color] of [[58, 36, INK], [53, 33, '#FF8A1F'], [46, 28, '#FFD23F'], [33, 20, '#FFFBE6']] as const) {
    c.beginPath();
    starPath(c, 0, 0, r, inner, 11, 0.2);
    c.fillStyle = color;
    c.fill();
  }
}

/** Short gold strokes all round: "here!" */
function paintRays(c: Ctx): void {
  c.translate(70, 70);
  c.lineCap = 'round';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const from = i % 2 ? 50 : 47;
    const to = i % 2 ? 58 : 65;
    for (const [w, color] of [[8, INK], [4.4, i % 2 ? '#FFF6CE' : '#FFD23F']] as const) {
      c.beginPath();
      c.moveTo(Math.cos(a) * from, Math.sin(a) * from);
      c.lineTo(Math.cos(a) * to, Math.sin(a) * to);
      ink(c, w, color);
    }
  }
}

function paintAlert(c: Ctx): void {
  const bar = (): void => {
    c.beginPath();
    c.moveTo(8, 7);
    c.quadraticCurveTo(15, 2.5, 22, 7);
    c.lineTo(18.4, 27);
    c.quadraticCurveTo(15, 30, 11.6, 27);
    c.closePath();
  };
  for (const [w, color] of [[7, INK], [0, '']] as const) {
    if (w) {
      bar();
      ink(c, w, color);
      c.beginPath();
      c.arc(15, 38, 4.4, 0, TAU);
      ink(c, w, color);
    }
  }
  c.fillStyle = fade(c, 0, 4, 0, 42, '#FFF7C2', '#FFC72E', '#FF8A1F');
  bar();
  c.fill();
  c.beginPath();
  c.arc(15, 38, 4.4, 0, TAU);
  c.fill();
}

function paintDrop(c: Ctx): void {
  const drop = (): void => {
    c.beginPath();
    c.moveTo(12, 3);
    c.bezierCurveTo(15, 11, 21, 15, 21, 21);
    c.bezierCurveTo(21, 27, 17, 30, 12, 30);
    c.bezierCurveTo(7, 30, 3, 27, 3, 21);
    c.bezierCurveTo(3, 15, 9, 11, 12, 3);
    c.closePath();
  };
  drop();
  ink(c, 4.6);
  drop();
  c.fillStyle = fade(c, 4, 4, 20, 30, '#F2FCFF', '#7FD8FF', '#2F9BE8');
  c.fill();
  c.beginPath();
  c.ellipse(8.4, 20.5, 2, 4, 0.2, 0, TAU);
  c.fillStyle = 'rgba(255,255,255,0.95)';
  c.fill();
}

function paintSnore(c: Ctx): void {
  c.font = displayFont(27);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.strokeStyle = INK;
  c.lineWidth = 6;
  c.strokeText('z', 16, 17);
  c.fillStyle = '#CFEFFF';
  c.fillText('z', 16, 17);
}

const paintHeart = (on: boolean) => (c: Ctx): void => {
  c.beginPath();
  heartPath(c, 20, 20.5, 17.4);
  ink(c, 5);
  c.fillStyle = on ? fade(c, 0, 4, 0, 36, '#FF9DB8', '#FF4F7B', '#D81F55') : '#5A2C38';
  c.fill();
  if (!on) return;
  c.beginPath();
  c.ellipse(12.4, 12.6, 4.4, 2.9, -0.7, 0, TAU);
  c.fillStyle = 'rgba(255,255,255,0.92)';
  c.fill();
};

/** The plate behind the friendship heart and its count. */
function paintPlate(c: Ctx): void {
  c.beginPath();
  c.roundRect(2, 2, 84, 32, 14);
  c.fillStyle = 'rgba(30,14,6,0.92)';
  c.fill();
  c.beginPath();
  c.roundRect(2, 2, 84, 32, 14);
  ink(c, 2.4, '#E9B44C');
  c.beginPath();
  c.moveTo(14, 5.2);
  c.lineTo(74, 5.2);
  ink(c, 1.4, 'rgba(255,240,196,0.5)');
}

/** The Spotter's flag: its foot stands on the meter. */
function paintFlag(c: Ctx): void {
  c.lineCap = 'round';
  for (const [w, color] of [[6.4, INK], [2.8, '#FFE9B0']] as const) {
    c.beginPath();
    c.moveTo(7, 41);
    c.lineTo(7, 5);
    ink(c, w, color);
  }
  const cloth = (): void => {
    c.beginPath();
    c.moveTo(8.5, 5);
    c.quadraticCurveTo(16, 2, 22, 6);
    c.quadraticCurveTo(27, 9, 32, 7);
    c.lineTo(28.5, 14);
    c.lineTo(32, 21);
    c.quadraticCurveTo(26, 23, 21, 20);
    c.quadraticCurveTo(15, 17, 8.5, 20);
    c.closePath();
  };
  cloth();
  ink(c, 4.6);
  cloth();
  c.fillStyle = fade(c, 8, 4, 32, 22, '#FF8FB1', '#FF3D73', '#C9184F');
  c.fill();
  c.beginPath();
  starPath(c, 18.4, 12, 4.4, 2, 5, -Math.PI / 2);
  c.fillStyle = '#FFF3C4';
  c.fill();
}

/** One bite out of the shell: a lit lip, a dark hollow and a warm light at the bottom of it. */
const paintBite = (seed: number) => (c: Ctx): void => {
  c.translate(32, 32);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const k = 11.5;
  for (let i = 0; i < 4; i++) {
    const a = seed + (i / 4) * TAU + hash(seed + i * 5) * 0.7;
    const len = k * (1.75 + hash(seed + i * 11) * 0.85);
    const bend = (hash(seed + i * 17) - 0.5) * 1.1;
    const trace = (d: number): void => {
      c.beginPath();
      c.moveTo(Math.cos(a) * k * 0.7 + d, Math.sin(a) * k * 0.7 + d);
      c.lineTo(Math.cos(a + bend * 0.4) * len * 0.66 + d, Math.sin(a + bend * 0.4) * len * 0.66 + d);
      c.lineTo(Math.cos(a - bend * 0.3) * len + d, Math.sin(a - bend * 0.3) * len + d);
    };
    trace(0.9);
    ink(c, 1.3, 'rgba(255,246,220,0.6)');
    trace(0);
    ink(c, 1.9, 'rgba(52,20,6,0.9)');
    trace(0);
    ink(c, 0.7, '#FFB54A');
  }
  const bite = (scale: number, dx: number, dy: number): void => {
    c.beginPath();
    for (let v = 0; v < 9; v++) {
      const a = (v / 9) * TAU + seed;
      const rr = k * scale * (v % 2 ? 0.74 + hash(seed + v * 13) * 0.18 : 0.96 + hash(seed + v * 7) * 0.24);
      if (v) c.lineTo(Math.cos(a) * rr + dx, Math.sin(a) * rr * 0.86 + dy);
      else c.moveTo(Math.cos(a) * rr + dx, Math.sin(a) * rr * 0.86 + dy);
    }
    c.closePath();
  };
  bite(1.16, 0.9, 1.5);
  c.fillStyle = 'rgba(255,248,226,0.9)';
  c.fill();
  bite(1.06, 0, 0);
  c.fillStyle = '#3B1407';
  c.fill();
  const hot = c.createRadialGradient(0.8, 1.6, 0, 0.8, 1.6, k);
  hot.addColorStop(0, '#FFFDEB');
  hot.addColorStop(0.28, '#FFE27A');
  hot.addColorStop(0.62, '#FF8F1F');
  hot.addColorStop(1, 'rgba(150,40,8,0.15)');
  bite(0.86, 0.5, 1.1);
  c.fillStyle = hot;
  c.fill();
  // a crystal edge catching that light
  c.beginPath();
  c.moveTo(-3.6, 3.4);
  c.lineTo(-0.6, -3.6);
  c.lineTo(2.4, 2.8);
  c.closePath();
  c.fillStyle = 'rgba(255,255,255,0.92)';
  c.fill();
  c.beginPath();
  c.moveTo(2.4, 2.8);
  c.lineTo(-0.6, -3.6);
  c.lineTo(5.4, 0.2);
  c.closePath();
  c.fillStyle = 'rgba(255,214,120,0.95)';
  c.fill();
};

const RECIPES: Readonly<Record<PropId, Recipe>> = {
  pick: { w: 52, h: 58, ax: 26, ay: 50, q: 2.5, paint: paintPick },
  hand: { w: 72, h: 118, ax: 36, ay: 110, q: 2.2, paint: paintHand },
  burst: { w: 120, h: 120, ax: 60, ay: 60, q: 1.8, paint: paintBurst },
  rays: { w: 140, h: 140, ax: 70, ay: 70, q: 1.6, paint: paintRays },
  alert: { w: 30, h: 48, ax: 15, ay: 45, q: 2.4, paint: paintAlert },
  drop: { w: 24, h: 34, ax: 12, ay: 17, q: 2.4, paint: paintDrop },
  snore: { w: 32, h: 32, ax: 16, ay: 16, q: 2.2, paint: paintSnore },
  heart: { w: 40, h: 40, ax: 20, ay: 20, q: 2, paint: paintHeart(true) },
  heartOff: { w: 40, h: 40, ax: 20, ay: 20, q: 2, paint: paintHeart(false) },
  plate: { w: 88, h: 36, ax: 44, ay: 18, q: 2.5, paint: paintPlate },
  flag: { w: 36, h: 44, ax: 7, ay: 42, q: 2.6, paint: paintFlag },
  bite0: { w: 64, h: 64, ax: 32, ay: 32, q: 1.6, paint: paintBite(1.3) },
  bite1: { w: 64, h: 64, ax: 32, ay: 32, q: 1.6, paint: paintBite(3.1) },
  bite2: { w: 64, h: 64, ax: 32, ay: 32, q: 1.6, paint: paintBite(5.2) },
};

const made = new Map<PropId, Prop>();

export function prop(id: PropId): Prop | null {
  const have = made.get(id);
  if (have) return have;
  if (typeof document === 'undefined') return null;
  const r = RECIPES[id];
  const img = makeCanvas(Math.ceil(r.w * r.q), Math.ceil(r.h * r.q));
  const c = img.getContext('2d');
  if (!c) return null;
  c.scale(r.q, r.q);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  r.paint(c);
  const p = { img, w: r.w, h: r.h, ax: r.ax, ay: r.ay };
  made.set(id, p);
  return p;
}

export const PROPS = Object.keys(RECIPES) as PropId[];

/** Copy one with its held point on (0, 0) of `ctx`, `k` times its size. */
export function drawProp(ctx: Ctx, id: PropId, x: number, y: number, k = 1): void {
  const p = prop(id);
  if (p) ctx.drawImage(p.img, x - p.ax * k, y - p.ay * k, p.w * k, p.h * k);
}
