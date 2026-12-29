/** The places the scenes of this row happen in: flat shapes in three depths and light from above. Colours that run are made once, in build(). */
import { TAU } from '../../render/fxMath';
import { easeInOut, span, type Hatch } from '../cast/_hatch';
import type { HatchStage } from '../types';
import { chance } from './_kitB';
import { framed, type Near } from './_showA';

type Ctx = CanvasRenderingContext2D;
export interface Room { half: number; top: number; low: number }
/** The edges of the stage in units, a little past what is seen. */
export function roomOf(s: HatchStage): Room {
  const k = Math.min(s.w / 184, (s.h * 0.94) / 178);
  return { half: s.w / 2 / k + 2, top: -(s.h * 0.5) / k - 74, low: (s.h * 0.5) / k - 70 };
}
export type Paint = (ctx: Ctx, t: number) => void;

/** The place first, then the scene in it; at the end the scene comes near and the place stays behind. */
export function staged(s: HatchStage, near: Near & { wide: number }, place: Paint, draw: (h: Hatch, t: number) => void): (h: Hatch, t: number) => void {
  const { half } = roomOf(s);
  const scene = framed(s, { ...near, zoom: Math.min(near.zoom, half / near.wide) }, draw);
  return (h, t) => {
    const { ctx } = h;
    const was = ctx.globalAlpha;
    const e = easeInOut(span(t, near.from, near.to));
    ctx.save();
    ctx.translate(0, -60);
    ctx.scale(1.02 + 0.1 * e, 1.02 + 0.1 * e);
    ctx.translate(0, 60);
    ctx.globalAlpha = was * easeInOut(span(t, 0, 0.35));
    place(ctx, t);
    ctx.restore();
    ctx.globalAlpha = was;
    scene(h, t);
  };
}

function runs(s: HatchStage, y0: number, y1: number, ...stops: readonly string[]): CanvasGradient {
  const g = s.ctx.createLinearGradient(0, y0, 0, y1);
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  return g;
}

/** Light that falls in from above: narrow at the top, wide on the floor. */
function shaft(ctx: Ctx, x: number, top: number, floor: number, a: number, b: number, lean = 0): void {
  ctx.beginPath();
  ctx.moveTo(x - a + lean, top);
  ctx.lineTo(x + a + lean, top);
  ctx.lineTo(x + b, floor);
  ctx.lineTo(x - b, floor);
  ctx.fill();
}

/** Teeth of stone that hang from the roof, or stand on the floor when `long` is below zero. */
function teeth(ctx: Ctx, r: Room, edge: number, long: number, n: number, salt: number, middle: number): void {
  const out = Math.sign(long) * -400;
  ctx.beginPath();
  ctx.moveTo(-r.half - 30, edge + out);
  for (let i = 0; i <= n; i++) {
    const x = -r.half - 20 + ((2 * r.half + 40) * i) / n;
    // longer to the sides, so that the middle stays open like a vault
    const side = middle + (1 - middle) * Math.min(1, Math.abs(x) / r.half) ** 1.6;
    const wide = (r.half * 0.8) / n;
    const base = edge + long * 0.35 * side;
    const tip = edge + long * side * (0.7 + 0.6 * chance(i, salt));
    ctx.lineTo(x - wide, base);
    ctx.quadraticCurveTo(x - wide * 0.3, base + (tip - base) * 0.4, x + wide * 0.3 * (chance(i, salt + 1) - 0.5), tip);
    ctx.quadraticCurveTo(x + wide * 0.35, base + (tip - base) * 0.35, x + wide, base);
  }
  ctx.lineTo(r.half + 30, edge + out);
  ctx.fill();
}

/** A forge deep in the mountain: a hole in the roof, rivers of fire in the walls. */
export function cave(s: HatchStage): Paint {
  const r = roomOf(s);
  const back = runs(s, r.top, r.low, '#3A1712', '#7A2C14', '#A8431A', '#2A0C0A');
  const light = runs(s, r.top, 10, 'rgba(255,226,160,0.62)', 'rgba(255,170,90,0.24)', 'rgba(255,140,60,0)');
  const floor = runs(s, -14, r.low, '#7A3418', '#3A140E', '#160608');
  const falls = runs(s, r.top, 0, '#C8460E', '#FF7A1E', '#FFC848', '#FFF2B0');
  return (ctx, t) => {
    const was = ctx.globalAlpha;
    ctx.fillStyle = back;
    ctx.fillRect(-r.half - 30, r.top - 30, 2 * r.half + 60, r.low - r.top + 90);
    ctx.fillStyle = '#5E2013';
    teeth(ctx, r, r.top, 150, 9, 3, 0.32);
    // two falls of fire, far off
    for (let i = 0; i < 2; i++) {
      const x = i ? r.half * 0.62 : -r.half * 0.7;
      const wide = (i ? 3.4 : 4.6) * (1 + 0.12 * Math.sin(t * 5 + i));
      for (let j = 0; j < 3; j++) {
        ctx.globalAlpha = was * [0.16, 0.34, 1][j]!;
        ctx.fillStyle = falls;
        const q = wide * [4.4, 2.3, 1][j]!;
        ctx.beginPath();
        ctx.moveTo(x - q * 0.6, r.top - 20);
        ctx.quadraticCurveTo(x - q * 0.7 + 2 * Math.sin(t * 2 + i), -60, x - q, 2);
        ctx.lineTo(x + q, 2);
        ctx.quadraticCurveTo(x + q * 0.7 + 2 * Math.sin(t * 2 + i), -60, x + q * 0.6, r.top - 20);
        ctx.fill();
      }
    }
    ctx.globalAlpha = was;
    ctx.fillStyle = '#481610';
    teeth(ctx, r, -6, -74, 7, 11, 0.12);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = light;
    ctx.globalAlpha = was * (0.8 + 0.08 * Math.sin(t * 1.7));
    shaft(ctx, 0, r.top - 20, 12, 22, 78, 16);
    ctx.globalAlpha = was * 0.5;
    shaft(ctx, 4, r.top - 20, 12, 9, 40, 14);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = was;
    // the ledge he works on
    ctx.fillStyle = floor;
    ctx.beginPath();
    ctx.moveTo(-r.half - 30, r.low + 80);
    ctx.lineTo(-r.half - 30, -4);
    ctx.quadraticCurveTo(-r.half * 0.5, -13, 0, -11);
    ctx.quadraticCurveTo(r.half * 0.5, -13, r.half + 30, -2);
    ctx.lineTo(r.half + 30, r.low + 80);
    ctx.fill();
    ctx.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const x = -r.half + 2 * r.half * chance(i, 21);
      const y = 16 + (r.low - 20) * chance(i, 22);
      ctx.globalAlpha = was * (0.45 + 0.3 * Math.sin(t * 2 + i * 1.7));
      ctx.strokeStyle = '#FF8A2A';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x - 13, y);
      ctx.lineTo(x - 4, y + 3);
      ctx.lineTo(x + 3, y - 1);
      ctx.lineTo(x + 14, y + 4);
      ctx.stroke();
    }
    ctx.globalAlpha = was;
    ctx.fillStyle = '#1C0808';
    teeth(ctx, r, r.top, 118, 6, 7, 0.05);
    teeth(ctx, r, r.low + 26, -62, 6, 17, 0.02);
    for (let i = 0; i < 18; i++) {
      const p = (t * (0.12 + 0.12 * chance(i, 24)) + chance(i, 25)) % 1;
      ctx.globalAlpha = was * Math.sin(p * Math.PI) * 0.9;
      ctx.fillStyle = i % 3 ? '#FFB23A' : '#FFF0B0';
      ctx.beginPath();
      ctx.arc(-r.half + 2 * r.half * chance(i, 26) + 9 * Math.sin(p * 9 + i), 20 + (r.top - 20) * p, 0.8 + chance(i, 27), 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = was;
  };
}

/** A small theatre at night: curtains to both sides, a round window with the sky in it, boards. */
export function theatre(s: HatchStage): Paint {
  const r = roomOf(s);
  const wall = runs(s, r.top, 0, '#0A0E36', '#25307E', '#3A3E92');
  const sky = runs(s, -190, -40, '#1A2A86', '#4C5CCC', '#A89CF0');
  const light = runs(s, r.top, 10, 'rgba(232,238,255,0.6)', 'rgba(160,180,255,0.2)', 'rgba(140,160,255,0)');
  const boards = runs(s, -14, r.low, '#5A4CA0', '#2C2668', '#0E0E34');
  const velvet = s.ctx.createLinearGradient(-r.half, 0, -r.half + 44, 0);
  for (let i = 0; i <= 8; i++) velvet.addColorStop(i / 8, i % 2 ? '#8C2F6C' : '#4A1650');
  return (ctx, t) => {
    const was = ctx.globalAlpha;
    ctx.fillStyle = wall;
    ctx.fillRect(-r.half - 30, r.top - 30, 2 * r.half + 60, r.low - r.top + 90);
    // the window, and what is behind it
    ctx.fillStyle = '#141A54';
    ctx.beginPath();
    ctx.arc(0, -108, 69, 0, TAU);
    ctx.fill();
    ctx.fillStyle = sky;
    ctx.beginPath();
    ctx.arc(0, -108, 63, 0, TAU);
    ctx.fill();
    for (let i = 0; i < 16; i++) {
      const a = TAU * chance(i, 31);
      const q = 56 * Math.sqrt(chance(i, 32));
      ctx.globalAlpha = was * (0.5 + 0.45 * Math.sin(t * (1.4 + chance(i, 33)) + i));
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(q * Math.cos(a), -108 + q * Math.sin(a), 0.6 + 0.9 * chance(i, 34), 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = was;
    ctx.strokeStyle = '#141A54';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI + 0.4;
      ctx.moveTo(63 * Math.cos(a), -108 + 63 * Math.sin(a));
      ctx.lineTo(-63 * Math.cos(a), -108 - 63 * Math.sin(a));
    }
    ctx.stroke();
    ctx.fillStyle = boards;
    ctx.beginPath();
    ctx.moveTo(-r.half - 30, r.low + 80);
    ctx.lineTo(-r.half - 30, -8);
    ctx.quadraticCurveTo(0, -20, r.half + 30, -8);
    ctx.lineTo(r.half + 30, r.low + 80);
    ctx.fill();
    ctx.globalAlpha = was * 0.35;
    ctx.strokeStyle = '#120F3E';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = -6; i <= 6; i++) {
      ctx.moveTo(i * 17, -14);
      ctx.lineTo(i * 34, r.low + 40);
    }
    ctx.stroke();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = light;
    ctx.globalAlpha = was * 0.75;
    shaft(ctx, 0, r.top - 20, 14, 16, 70);
    ctx.globalAlpha = was * 0.14;
    ctx.fillStyle = '#C8D4FF';
    ctx.beginPath();
    ctx.ellipse(0, 8, 74, 15, 0, 0, TAU);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = was;
    // the curtain, drawn aside
    for (let side = -1; side <= 1; side += 2) {
      ctx.save();
      ctx.scale(-side, 1);
      ctx.fillStyle = velvet;
      const sway = 1.2 * Math.sin(t * 0.9 + side);
      ctx.beginPath();
      ctx.moveTo(-r.half - 30, r.top - 30);
      ctx.lineTo(-r.half + 44, r.top - 30);
      ctx.bezierCurveTo(-r.half + 42, -160, -r.half + 26, -100, -r.half + 9, -72);
      ctx.bezierCurveTo(-r.half + 24 + sway, -48, -r.half + 25 + sway, -10, -r.half + 21 + sway, 16);
      ctx.lineTo(-r.half - 30, 20);
      ctx.fill();
      ctx.strokeStyle = '#F2C878';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-r.half - 6, -80);
      ctx.quadraticCurveTo(-r.half + 4, -66, -r.half + 12, -74);
      ctx.stroke();
      ctx.restore();
    }
    // and its hem above, with gold tassels
    const n = 6;
    for (let i = 0; i < n; i++) {
      const x0 = -r.half - 4 + ((2 * r.half + 8) * i) / n;
      const x1 = x0 + (2 * r.half + 8) / n;
      ctx.fillStyle = i % 2 ? '#6E2260' : '#842C6A';
      ctx.beginPath();
      ctx.moveTo(x0, r.top - 30);
      ctx.lineTo(x0, r.top + 22);
      ctx.quadraticCurveTo((x0 + x1) / 2, r.top + 50, x1, r.top + 22);
      ctx.lineTo(x1, r.top - 30);
      ctx.fill();
      ctx.strokeStyle = '#F2C878';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x0, r.top + 22);
      ctx.quadraticCurveTo((x0 + x1) / 2, r.top + 50, x1, r.top + 22);
      ctx.stroke();
    }
  };
}

/** A library after closing time: shelves up into the dark, a tall window at the end, candles that float. */
export function library(s: HatchStage): Paint {
  const r = roomOf(s);
  const wall = runs(s, r.top, 0, '#070520', '#1C1258', '#33227E');
  const glass = runs(s, -210, -30, '#1E3AA8', '#5A6CE8', '#B8C8FF');
  const light = runs(s, r.top, 10, 'rgba(214,228,255,0.55)', 'rgba(140,150,255,0.2)', 'rgba(120,120,255,0)');
  const floor = runs(s, -12, r.low, '#4A3694', '#1C1450', '#080622');
  const BOOKS = ['#6A3CA8', '#2F5CB8', '#8A3C78', '#3A2C8C', '#B8803C', '#2A7A9C'] as const;
  return (ctx, t) => {
    const was = ctx.globalAlpha;
    ctx.fillStyle = wall;
    ctx.fillRect(-r.half - 30, r.top - 30, 2 * r.half + 60, r.low - r.top + 90);
    const pane = (q: number): void => {
      ctx.beginPath();
      ctx.moveTo(-30 - q, -8);
      ctx.lineTo(-30 - q, -150);
      ctx.quadraticCurveTo(-28 - q, -196 - q, 0, -214 - 1.4 * q);
      ctx.quadraticCurveTo(28 + q, -196 - q, 30 + q, -150);
      ctx.lineTo(30 + q, -8);
      ctx.fill();
    };
    ctx.fillStyle = '#0E0838';
    pane(6);
    ctx.fillStyle = glass;
    pane(0);
    ctx.strokeStyle = '#0E0838';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, -214);
    ctx.lineTo(0, -8);
    for (let y = -170; y < -20; y += 36) {
      ctx.moveTo(-31, y);
      ctx.lineTo(31, y);
    }
    ctx.stroke();
    // shelves to both sides, lower and smaller towards the window
    for (let side = -1; side <= 1; side += 2) {
      for (let row = 0; row < 7; row++) {
        const y = -16 - row * 34;
        const far = 44;
        const y2 = -14 - row * 28;
        ctx.fillStyle = '#120A3C';
        ctx.beginPath();
        ctx.moveTo(side * far, y2);
        ctx.lineTo(side * (r.half + 12), y);
        ctx.lineTo(side * (r.half + 12), y - 34);
        ctx.lineTo(side * far, y2 - 28);
        ctx.fill();
        for (let i = 0; i < 9; i++) {
          if (chance(i + row * 9, side + 40) < 0.1) continue;
          const u0 = (i + 0.1) / 9;
          const u1 = (i + 0.9) / 9;
          const wide = r.half + 12 - far;
          const tall = 0.56 + 0.3 * chance(i + row * 9, side + 42);
          const f0 = y2 + (y - y2) * u0;
          const f1 = y2 + (y - y2) * u1;
          const h0 = 28 + 6 * u0;
          const h1 = 28 + 6 * u1;
          ctx.globalAlpha = was * (0.42 + 0.4 * u0);
          ctx.fillStyle = BOOKS[Math.floor(chance(i + row * 9, side + 44) * 6)]!;
          ctx.beginPath();
          ctx.moveTo(side * (far + wide * u0), f0 - 3);
          ctx.lineTo(side * (far + wide * u1), f1 - 3);
          ctx.lineTo(side * (far + wide * u1), f1 - 3 - h1 * tall);
          ctx.lineTo(side * (far + wide * u0), f0 - 3 - h0 * tall);
          ctx.fill();
        }
        ctx.globalAlpha = was;
      }
    }
    ctx.fillStyle = floor;
    ctx.fillRect(-r.half - 30, -12, 2 * r.half + 60, r.low + 90);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = light;
    ctx.globalAlpha = was * 0.8;
    shaft(ctx, 0, r.top - 20, 16, 74, -18);
    // candles, each with its own slow rise and fall
    for (let i = 0; i < 8; i++) {
      const side = i % 2 ? 1 : -1;
      const x = side * (34 + 44 * chance(i, 51));
      const y = -96 - 132 * chance(i, 52) + 3 * Math.sin(t * 1.1 + i * 2);
      const q = 1 + 0.14 * Math.sin(t * 11 + i * 3);
      ctx.fillStyle = '#FFB24A';
      ctx.globalAlpha = was * 0.12;
      ctx.beginPath();
      ctx.arc(x, y - 4, 12 * q, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = was * 0.22;
      ctx.beginPath();
      ctx.arc(x, y - 4, 6 * q, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = was;
      ctx.fillStyle = '#FFE9A8';
      ctx.beginPath();
      ctx.ellipse(x, y - 4, 1.5, 3.4 * q, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#E8DCF4';
      ctx.fillRect(x - 1.8, y, 3.6, 9);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = was;
  };
}

/** One row of trees, `far` 0 to 1 how far behind. */
function trees(ctx: Ctx, r: Room, n: number, salt: number, wide: number, foot: number): void {
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? 1 : -1;
    const x = side * (r.half * (0.34 + 0.72 * chance(i, salt)));
    const w = wide * (0.7 + 0.6 * chance(i, salt + 1));
    const lean = 10 * (chance(i, salt + 2) - 0.5);
    ctx.beginPath();
    ctx.moveTo(x - w * 1.9, foot);
    ctx.quadraticCurveTo(x - w * 0.7, foot - 22, x - w * 0.6 + lean, r.top - 20);
    ctx.lineTo(x + w * 0.6 + lean, r.top - 20);
    ctx.quadraticCurveTo(x + w * 0.7, foot - 22, x + w * 1.9, foot);
    ctx.fill();
  }
}

/** The bottom of an old wood: trunks in the mist, leaves above, light through a gap in them. */
export function wood(s: HatchStage): Paint {
  const r = roomOf(s);
  const air = runs(s, r.top, r.low, '#0B3430', '#2A7A5C', '#7CC08A', '#1A4A30', '#081C14');
  const light = runs(s, r.top, 8, 'rgba(255,246,190,0.7)', 'rgba(220,255,180,0.26)', 'rgba(200,255,180,0)');
  const ground = runs(s, -20, r.low, '#3C7A3C', '#1C4A2A', '#071A10');
  return (ctx, t) => {
    const was = ctx.globalAlpha;
    ctx.fillStyle = air;
    ctx.fillRect(-r.half - 30, r.top - 30, 2 * r.half + 60, r.low - r.top + 90);
    ctx.fillStyle = '#3F8E68';
    trees(ctx, r, 7, 61, 5, -14);
    ctx.fillStyle = '#23694E';
    trees(ctx, r, 6, 66, 8, -10);
    ctx.fillStyle = ground;
    ctx.beginPath();
    ctx.moveTo(-r.half - 30, r.low + 80);
    ctx.lineTo(-r.half - 30, -26);
    ctx.quadraticCurveTo(-r.half * 0.4, -8, 0, -14);
    ctx.quadraticCurveTo(r.half * 0.4, -8, r.half + 30, -30);
    ctx.lineTo(r.half + 30, r.low + 80);
    ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = light;
    for (let i = 0; i < 4; i++) {
      ctx.globalAlpha = was * (0.38 + 0.1 * Math.sin(t * 1.2 + i * 2));
      shaft(ctx, -34 + 24 * i + 3 * Math.sin(t * 0.6 + i), r.top - 20, 12, 5 + 5 * chance(i, 71), 16 + 14 * chance(i, 72), 34);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = was;
    // the nearest trunks and the leaves that frame it
    ctx.fillStyle = '#0B2E26';
    for (let side = -1; side <= 1; side += 2) {
      ctx.beginPath();
      ctx.moveTo(side * (r.half + 30), r.top - 30);
      ctx.lineTo(side * (r.half - 11), r.top - 30);
      ctx.bezierCurveTo(side * (r.half - 5), -140, side * (r.half - 9), -60, side * (r.half - 27), 4);
      ctx.lineTo(side * (r.half + 30), 14);
      ctx.fill();
    }
    for (let i = 0; i < 26; i++) {
      const x = -r.half - 6 + (2 * r.half + 12) * (i / 25);
      const side = Math.min(1, Math.abs(x) / r.half);
      const y = r.top + 4 + 34 * side * side + 9 * chance(i, 74) + 1.2 * Math.sin(t * 0.9 + i);
      ctx.fillStyle = i % 3 === 0 ? '#1C5A3C' : i % 3 === 1 ? '#0F4030' : '#0B2E26';
      ctx.beginPath();
      ctx.ellipse(x, y, 15, 11 + 5 * chance(i, 75), 0.5 * (chance(i, 76) - 0.5), 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = '#0F4030';
    ctx.fillRect(-r.half - 30, r.top - 40, 2 * r.half + 60, 42);
  };
}

/** Banks of cloud and far islands, to stand between the sky and the sea. */
export function isles(ctx: Ctx, r: Room, t: number): void {
  const was = ctx.globalAlpha;
  for (let i = 0; i < 6; i++) {
    const x = ((chance(i, 81) * 2.4 + t * 0.008 * (1 + i % 3)) % 2.4) * r.half - 1.2 * r.half;
    const y = -44 - 118 * chance(i, 82);
    const q = 0.7 + 0.8 * chance(i, 83);
    ctx.fillStyle = i % 2 ? '#8C9CF0' : '#6A7CE0';
    ctx.globalAlpha = was * 0.3;
    ctx.beginPath();
    ctx.ellipse(x, y, 34 * q, 5 * q, 0, 0, TAU);
    ctx.ellipse(x + 8 * q, y - 5 * q, 17 * q, 6.5 * q, 0, 0, TAU);
    ctx.fill('nonzero');
  }
  ctx.globalAlpha = was;
  for (let layer = 0; layer < 2; layer++) {
    ctx.fillStyle = layer ? '#24338C' : '#4152B8';
    const y = -20 + 3 * layer;
    ctx.beginPath();
    ctx.moveTo(-r.half - 30, 10);
    for (let i = 0; i <= 14; i++) {
      const x = -r.half - 20 + ((2 * r.half + 40) * i) / 14;
      const side = Math.min(1, Math.abs(x) / r.half);
      ctx.lineTo(x, y - (layer ? 26 : 44) * side ** 1.5 * (0.35 + 0.9 * chance(i, 86 + layer)));
    }
    ctx.lineTo(r.half + 30, 10);
    ctx.fill();
  }
  ctx.globalAlpha = was;
}

/** A harbour in a storm that passes: `clear` 0 to 1 is how far the sky has opened. The sea is drawn by the scene. */
export function storm(s: HatchStage, clear: (t: number) => number): Paint {
  const r = roomOf(s);
  const dark = runs(s, r.top, 0, '#050B1C', '#10243E', '#24506A');
  const dawn = runs(s, r.top, 0, '#1C3C8C', '#7C6CC0', '#FF9E8C', '#FFE0A0');
  return (ctx, t) => {
    const was = ctx.globalAlpha;
    const c = clear(t);
    ctx.fillStyle = dark;
    ctx.fillRect(-r.half - 30, r.top - 30, 2 * r.half + 60, r.low - r.top + 90);
    if (c > 0) {
      ctx.globalAlpha = was * c;
      ctx.fillStyle = dawn;
      ctx.fillRect(-r.half - 30, r.top - 30, 2 * r.half + 60, r.low - r.top + 90);
    }
    // banks of cloud: they go apart as it clears
    for (let i = 0; i < 13; i++) {
      const side = i % 2 ? 1 : -1;
      const q = 0.8 + 0.9 * chance(i, 101);
      const x = side * (r.half * (0.95 * chance(i, 102)) + c * (30 + 40 * chance(i, 103))) + 5 * Math.sin(t * 0.5 + i);
      const y = r.top + 6 + (-70 - r.top) * chance(i, 104) * 0.9;
      ctx.globalAlpha = was * (0.75 - 0.3 * c);
      for (let j = 0; j < 2; j++) {
        ctx.fillStyle = j ? (c > 0.5 ? '#FFD0C0' : '#2C4A66') : c > 0.5 ? '#8C78C0' : '#0C1A30';
        const up = j ? 3.5 * q : 0;
        ctx.beginPath();
        ctx.ellipse(x, y - up, 34 * q, 8 * q, 0, 0, TAU);
        ctx.ellipse(x - 13 * q, y - 6 * q - up, 14 * q, 9 * q, 0, 0, TAU);
        ctx.ellipse(x + 9 * q, y - 8 * q - up, 17 * q, 11 * q, 0, 0, TAU);
        ctx.fill();
        ctx.globalAlpha *= 0.55;
      }
    }
    // the headland behind him, in two depths
    for (let layer = 0; layer < 2; layer++) {
      const side = layer ? -1 : 1;
      ctx.globalAlpha = was;
      ctx.fillStyle = layer ? '#12304A' : '#1E4660';
      ctx.beginPath();
      ctx.moveTo(side * (r.half + 30), 10);
      ctx.lineTo(side * (r.half + 30), -96 + 26 * layer);
      for (let i = 0; i < 6; i++) ctx.lineTo(side * (r.half * (1 - 0.13 * i) - 4 * (i % 2)), -92 + 22 * layer + 13 * i + 9 * chance(i, 106 + layer));
      ctx.lineTo(side * r.half * 0.12, 10);
      ctx.fill();
      ctx.globalAlpha = was * 0.6 * c;
      ctx.strokeStyle = '#FFC890';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const x = side * (r.half * (1 - 0.13 * i) - 4 * (i % 2));
        const y = -92 + 22 * layer + 13 * i + 9 * chance(i, 106 + layer);
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = was;
  };
}

/** A village at the foot of the mountains, on a winter evening: two rows of roofs, lamps in the windows, firs. */
export function village(s: HatchStage): Paint {
  const r = roomOf(s);
  const sky = runs(s, r.top, 0, '#101A54', '#3A3C98', '#A060B0', '#FFB08C');
  const snow = runs(s, -20, r.low, '#F4F0FF', '#B8C4F4', '#5C6CC4');
  const light = runs(s, r.top, 10, 'rgba(255,240,214,0.5)', 'rgba(255,214,190,0.16)', 'rgba(255,200,180,0)');
  return (ctx, t) => {
    const was = ctx.globalAlpha;
    ctx.fillStyle = sky;
    ctx.fillRect(-r.half - 30, r.top - 30, 2 * r.half + 60, r.low - r.top + 90);
    for (let i = 0; i < 30; i++) {
      ctx.globalAlpha = was * (0.45 + 0.4 * Math.sin(t * (1 + chance(i, 121)) + i));
      ctx.fillStyle = '#FFF6E0';
      ctx.beginPath();
      ctx.arc(-r.half + 2 * r.half * chance(i, 122), r.top + (-130 - r.top) * chance(i, 123), 0.6 + 0.8 * chance(i, 124), 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = was;
    for (let layer = 0; layer < 2; layer++) {
      const n = 5;
      for (let i = 0; i < n; i++) {
        const x = -r.half + (2 * r.half * (i + 0.5 * layer)) / (n - 1);
        const tall = (layer ? 62 : 92) * (0.75 + 0.45 * chance(i, 126 + layer));
        const wide = 34 + 10 * chance(i, 128);
        ctx.fillStyle = layer ? '#5A4CA8' : '#6E5CB8';
        ctx.beginPath();
        ctx.moveTo(x - wide, -8);
        ctx.lineTo(x, -14 - tall);
        ctx.lineTo(x + wide, -8);
        ctx.fill();
        ctx.fillStyle = layer ? '#C8C4F4' : '#D8CCF4';
        ctx.beginPath();
        ctx.moveTo(x, -14 - tall);
        ctx.lineTo(x + wide * 0.3, -14 - tall * 0.7);
        ctx.lineTo(x + wide * 0.1, -14 - tall * 0.76);
        ctx.lineTo(x - wide * 0.08, -14 - tall * 0.66);
        ctx.lineTo(x - wide * 0.3, -14 - tall * 0.7);
        ctx.fill();
      }
    }
    // houses to both sides, and the middle left free
    for (let i = 0; i < 6; i++) {
      const side = i % 2 ? 1 : -1;
      const x = side * r.half * (0.98 - 0.2 * Math.floor(i / 2));
      const q = 1.15 - 0.2 * Math.floor(i / 2);
      const y = -10 - 2 * Math.floor(i / 2);
      ctx.fillStyle = i % 3 ? '#4A2C6C' : '#5C2C5C';
      ctx.fillRect(x - 13 * q, y - 26 * q, 26 * q, 28 * q);
      ctx.beginPath();
      ctx.moveTo(x - 17 * q, y - 24 * q);
      ctx.lineTo(x, y - 47 * q);
      ctx.lineTo(x + 17 * q, y - 24 * q);
      ctx.fill();
      ctx.strokeStyle = '#F0ECFF';
      ctx.lineWidth = 4 * q;
      ctx.lineCap = ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(x - 17 * q, y - 24 * q);
      ctx.lineTo(x, y - 47 * q);
      ctx.lineTo(x + 17 * q, y - 24 * q);
      ctx.stroke();
      ctx.fillStyle = '#FFC85C';
      ctx.globalAlpha = was * (0.85 + 0.15 * Math.sin(t * 3 + i * 2));
      ctx.fillRect(x - 7 * q, y - 18 * q, 5 * q, 7 * q);
      ctx.fillRect(x + 2 * q, y - 18 * q, 5 * q, 7 * q);
      ctx.globalAlpha = was;
    }
    ctx.fillStyle = snow;
    ctx.beginPath();
    ctx.moveTo(-r.half - 30, r.low + 80);
    ctx.lineTo(-r.half - 30, -14);
    ctx.bezierCurveTo(-r.half * 0.5, -26, -r.half * 0.3, -6, 0, -12);
    ctx.bezierCurveTo(r.half * 0.4, -20, r.half * 0.6, -4, r.half + 30, -18);
    ctx.lineTo(r.half + 30, r.low + 80);
    ctx.fill();
    ctx.globalAlpha = was * 0.35;
    ctx.fillStyle = '#8C9CE4';
    ctx.beginPath();
    ctx.moveTo(-r.half - 30, r.low + 80);
    ctx.lineTo(-r.half - 30, 40);
    ctx.bezierCurveTo(-r.half * 0.3, 26, r.half * 0.2, 62, r.half + 30, 36);
    ctx.lineTo(r.half + 30, r.low + 80);
    ctx.fill();
    ctx.globalAlpha = was;
    // firs, nearest of all
    for (let i = 0; i < 4; i++) {
      const side = i % 2 ? 1 : -1;
      const x = side * r.half * (i < 2 ? 1.02 : 0.84);
      const y = i < 2 ? 34 : 10;
      const q = i < 2 ? 1.5 : 0.9;
      for (let j = 0; j < 3; j++) {
        const w = (22 - 5 * j) * q;
        const y0 = y - 15 * j * q;
        ctx.fillStyle = i < 2 ? '#1C3A5C' : '#2C5478';
        ctx.beginPath();
        ctx.moveTo(x - w, y0);
        ctx.quadraticCurveTo(x, y0 + 5 * q, x + w, y0);
        ctx.lineTo(x, y0 - 26 * q);
        ctx.fill();
        ctx.fillStyle = '#EEF0FF';
        ctx.beginPath();
        ctx.moveTo(x, y0 - 26 * q);
        ctx.lineTo(x + w * 0.5, y0 - 13 * q);
        ctx.quadraticCurveTo(x, y0 - 8 * q, x - w * 0.5, y0 - 13 * q);
        ctx.fill();
      }
    }
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = light;
    ctx.globalAlpha = was * 0.42;
    shaft(ctx, 0, r.top - 20, 12, 16, 74, 14);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = was;
  };
}
