/** The Night Writer: Quill as a ghost of ink in a cloak of night, with a pen that writes light into the air. */
import {
  acting, at, B, breath, chance, clamp, easeInOut, easeOutBack, easeOutCubic, FOLDED, habit, hold, jolt, partsOf, play, put, row, size, smooth, span, starPath,
  TAU, type Hatch, type Row,
} from './_kitB';
import type { BuddyModule, Pose, SetPart } from '../types';
import type { BuddySkin } from './types';

const ID = 'phantomquill';

/** What changes its size while he lives. */
interface Ink { lines: Row[]; stars: Row[]; pen: Row; cloak: Row; cloakF: Row; wispA: Row; wispB: Row }
const inks = (): Ink => ({ lines: [row(0), row(0), row(0)], stars: [row(0), row(0)], pen: row(), cloak: row(), cloakF: row(), wispA: row(), wispB: row() });
const LINES = ['scriptA', 'scriptB', 'scriptC'] as const;
const LONG = [36, 31, 27] as const;
const rowsOf = (k: Ink) => ({
  scriptA: k.lines[0]!, scriptB: k.lines[1]!, scriptC: k.lines[2]!, starA: k.stars[0]!, starB: k.stars[1]!, pen: k.pen,
  cloak: k.cloak, cloakF: k.cloakF, wispA: k.wispA, wispB: k.wispB,
});
const own = inks();
/** Where the nib is while the pen only hangs beside him. */
const NIB_X = 50;
const NIB_Y = -13;

/** He floats: cloak, ink and tail each follow a little later than the last. */
function alive(t: number, set: SetPart, k: Ink): void {
  const b = breath(t, 3.4);
  set('aura', 0.6 * breath(t, 6.8), -1.6 - 1.5 * b, 0.014 * breath(t - 0.4, 6.8));
  set('body', 0, -0.5 * breath(t - 0.2, 3.4), 0);
  set('head', 0, -0.9 * breath(t - 0.35, 3.4), 0.02 * breath(t - 0.8, 6.8));
  set('jaw', 0, -0.9 * breath(t - 0.35, 3.4), 0.02 * breath(t - 0.8, 6.8));
  set('collar', 0, -0.6 * breath(t - 0.5, 3.4), 0);
  set('tails', 0, 0, 0.05 * breath(t - 0.3, 4.4));
  set('tailsB', 0, 0, 0.07 * breath(t - 0.7, 4.4));
  set('tailsC', 0, 0, 0.09 * breath(t - 1.1, 4.4));
  set('wingL', 0, 0, 0.06 * breath(t - 0.6, 3.4));
  set('wingR', 0, 0, 0.05 * breath(t - 0.9, 3.4));
  const wide = 0.02 * breath(t - 0.7, 3.4);
  size(k.cloak, 1 + wide, 1 - 0.6 * wide);
  size(k.cloakF, 1 + 1.4 * wide, 1 - 0.6 * wide);
  set('cloak', 0, 0, 0.016 * breath(t - 1, 5.1));
  set('cloakF', 0, 0, 0.012 * breath(t - 1.3, 5.1));
  // the ink curls up and runs out again
  size(k.wispA, 1 + 0.035 * breath(t, 2.9), 1 + 0.05 * breath(t - 0.5, 2.9));
  size(k.wispB, 1 + 0.05 * breath(t - 1, 3.7), 1 + 0.1 * breath(t - 0.4, 3.7));
  set('wispA', 0, 0, 0.03 * breath(t - 0.3, 3.7));
  set('wispB', 0, 0, 0.045 * breath(t, 4.9));
}

/** The pen at a point: where its nib is, and how far it leans. */
function penAt(set: SetPart, x: number, y: number, lean = 0): void {
  // it turns about its middle, so the nib swings out and has to be brought back
  const c = Math.cos(lean);
  const s = Math.sin(lean);
  set('pen', x - NIB_X - (0.8 * c - 28.8 * s - 0.8), y - NIB_Y - (0.8 * s + 28.8 * c - 28.8), lean);
}

/** One line of the night: written in front of him, it lifts off, floats up past him and ends as a star. */
const LINE = 5.4;
function write(t: number, set: SetPart, k: Ink): void {
  const n = Math.floor(t / LINE);
  const p = (t / LINE - n) * LINE;
  const i = ((n % 3) + 3) % 3;
  for (let j = 0; j < 3; j++) size(k.lines[j]!, 0);
  const X = 41;
  const Y = -22;
  const go = clamp((p - 0.5) / 1.35, 0, 1);
  const near = smooth(p / 0.45) * (1 - smooth((p - 2.0) / 0.6));
  const wx = X + LONG[i]! * go + 1.2 * Math.sin(p * 21) * (go < 1 ? 1 : 0);
  const wy = Y + (go > 0 && go < 1 ? 3.2 * Math.sin(p * 27) : -4 * (go >= 1 ? 1 : 0));
  const rest = 1.6 * breath(t, 2.7);
  penAt(set, NIB_X + (wx - NIB_X) * near, NIB_Y + rest * (1 - near) + (wy - NIB_Y) * near, 0.1 * near + 0.03 * breath(t - 0.5, 4.1) * (1 - near));
  set('wingR', 0, 0, (0.12 * Math.sin(p * 9) - 0.2) * near);
  set('head', 0, 0.6 * near, 0.075 * near);
  set('jaw', 0, 0.6 * near, 0.075 * near);
  const line = k.lines[i]!;
  if (go > 0) {
    const up = smooth((p - 1.9) / 2.9);
    const end = smooth((p - 4.1) / 0.7);
    at(line, X + 11 * up + 3 * Math.sin(up * 5), Y + 60 - 66 * up, 0.12 * Math.sin(up * 6));
    size(line, 0.82 * go * (1 - 0.2 * up) * (1 - end), 0.85 * (1 - 0.15 * up) * (1 - end) * Math.min(1, go * 5));
  }
  for (let j = 0; j < 2; j++) {
    const q = clamp((p - 4.3 - 0.2 * j) / 0.8, 0, 1);
    at(k.stars[j]!, X + 24 + 17 * j + 3 * q, -32 - 8 * j - 10 * q, q);
    size(k.stars[j]!, Math.sin(q * Math.PI) * (1.3 - 0.4 * j));
  }
}

/** The flourish: the pen goes once round him and every line he ever wrote goes with it. k runs 0 to 1. */
function flourish(q: number, set: SetPart, k: Ink): void {
  const open = hold(q, 0.24);
  set('aura', 0, 2 * Math.sin(clamp(q / 0.2, 0, 1) * Math.PI) - 6 * open, -0.04 * open);
  set('wingL', 0, 0, 1.15 * open);
  set('wingR', 0, 0, -0.75 * open);
  set('head', 0, -1.5 * open, -0.13 * open);
  set('jaw', 0, -1.5 * open, -0.13 * open);
  set('tails', 0, 0, -0.1 * open);
  set('tailsB', 0, 0, 0.12 * open);
  set('tailsC', 0, 0, -0.3 * open);
  size(k.cloak, 1 + 0.16 * open, 1 - 0.05 * open);
  size(k.cloakF, 1 + 0.2 * open, 1 - 0.05 * open);
  size(k.wispA, 1 + 0.12 * open, 1 + 0.1 * open);
  size(k.wispB, 1 + 0.14 * open, 1 + 0.25 * open);
  const go = easeInOut(clamp((q - 0.06) / 0.8, 0, 1));
  const a = go * TAU;
  const out = Math.sin(clamp(q / 0.95, 0, 1) * Math.PI) ** 0.6;
  penAt(set, NIB_X * Math.cos(a) * (1 + 0.16 * out), NIB_Y - 30 * out - 34 * Math.sin(a), 0.5 * Math.sin(a) + 0.35 * out - 1.3 * Math.max(0, -Math.sin(a)) ** 0.7);
  for (let j = 0; j < 3; j++) {
    const on = Math.sin(clamp((q - 0.12 - 0.12 * j) / 0.62, 0, 1) * Math.PI);
    const w = a - 0.75 - 0.95 * j;
    at(k.lines[j]!, 54 * Math.cos(w) - 0.5 * LONG[j]! * on, 60 - 43 - 40 * Math.sin(w), -0.35 * Math.cos(w));
    size(k.lines[j]!, on);
  }
  for (let j = 0; j < 2; j++) {
    const p = clamp((q - 0.45 - 0.16 * j) / 0.38, 0, 1);
    at(k.stars[j]!, j ? -40 : 34, 60 - 96 + 10 * j - 8 * p, p);
    size(k.stars[j]!, 1.7 * Math.sin(p * Math.PI));
  }
}

const kit = { ...rowsOf(own), lids: FOLDED } as const;
const module: BuddyModule = {
  id: ID,
  pack: `buddy-${ID}`,
  size: 1.04,
  parts: partsOf(B, ID, [
    ['aura', null, 'aura'], ['tailsC', 'aura'], ['tailsB', 'aura'], ['tails', 'aura'], ['cloak', 'aura'], ['collar', 'aura'], ['wispB', 'aura'], ['wispA', 'aura'],
    ['body', 'aura'], ['cloakF', 'aura'], ['wingL', 'aura'], ['jaw', 'body'], ['head', 'body'], ['lids', 'head'], ['pen', 'aura'], ['wingR', 'body'],
    ['scriptA', null], ['scriptB', null], ['scriptC', null], ['starA', null], ['starB', null],
  ]),
  poses: {
    idle: kit,
    blink: { ...kit, lids: [0, 0, 0] },
    windup: {
      ...kit, aura: [-7, 0, -0.16], pen: [-16, -10, 0.5], wingR: [0, 0, 0.5], wingL: [0, 0, 0.75], head: [-1, 0, -0.06], jaw: [-1, 0, -0.06], lids: [0, 0, 0, 1, 0.3],
      cloak: [0, 0, 0.08, 1.04, 1], cloakF: [0, 0, 0.08, 1.04, 1], tails: [0, 0, -0.2], tailsB: [0, 0, -0.1], tailsC: [0, 0, -0.3], wispA: [2, 0, 0.1, 1.05, 1],
    },
    hit: {
      // the pen is mightier: he throws all of himself behind the nib
      ...kit, aura: [2, -2, 0.16], pen: [-13, 4, -1.42], wingR: [2, -1, -0.45], wingL: [0, 0, 1.05], head: [2, 1, 0.04], jaw: [2, 1, 0.1],
      cloak: [-2, 0, 0.12, 1.14, 0.98], cloakF: [-1, 0, 0.1, 1.12, 0.98], tails: [0, 0, -0.25], tailsB: [0, 0, -0.05], tailsC: [0, 0, -0.4], wispA: [-3, 0, 0.12, 1.12, 0.92],
      wispB: [-3, 0, 0.1, 1.15, 1],
    },
    cheer: {
      ...kit, aura: [0, -9, -0.03], pen: [4, -24, 0.42], wingR: [0, -1, -0.95], wingL: [0, 0, 1.45], head: [0, -2, -0.14], jaw: [0, -1, 0.06],
      cloak: [0, 0, 0, 1.2, 0.97], cloakF: [0, 0, 0, 1.2, 0.97], tails: [0, 0, 0.05], tailsB: [0, 0, 0.26], tailsC: [0, 0, -0.24], wispB: [0, 0, 0, 1.12, 1.25],
    },
  },
  tip: [64, -22],
  live(t, set) {
    alive(t, set, own);
    write(t, set, own);
    // now and then he looks up from the page, straight at you
    const p = habit(t, 9.7, 1.7, 0.7);
    if (p >= 0) {
      const k = hold(p, 0.2);
      set('head', -1 * k, -1 * k, -0.15 * k);
      set('jaw', -1 * k, -1 * k, -0.15 * k);
      set('tailsC', 0, 0, -0.12 * k);
    }
  },
  trick(t, set) {
    flourish(clamp(t / 0.8, 0, 1), set, own);
  },
  hatch: undefined as never,
};

/** One stroke of the pen, an ink-black curl with light in it; its drops turn to stars in the air. */
function strike(ctx: CanvasRenderingContext2D, x: number, y: number, age: number, r: number): void {
  if (age < 0 || age > 0.68) return;
  const was = ctx.globalAlpha;
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = 'round';
  const head = easeOutCubic(clamp(age / 0.26, 0, 1));
  const tail = smooth((age - 0.24) / 0.4);
  const STEPS = 30;
  for (let pass = 0; pass < 3; pass++) {
    ctx.strokeStyle = pass === 0 ? '#1B1266' : pass === 1 ? '#6A7CFF' : '#E6FBFF';
    ctx.globalAlpha = was * (pass === 0 ? 0.85 : 1) * (1 - 0.6 * tail);
    for (let i = 0; i < STEPS; i++) {
      const a = i / STEPS;
      if (a > head || a < tail) continue;
      const b = (i + 1) / STEPS;
      const thick = Math.sin(a * Math.PI) ** 0.7 * (0.55 + 0.45 * Math.sin(a * 9 + 1));
      ctx.lineWidth = r * [0.34, 0.2, 0.08][pass]! * Math.max(0.12, thick);
      ctx.beginPath();
      for (let e = 0; e < 2; e++) {
        const u = e ? b : a;
        const w = -2.5 + u * 8.2;
        const q = r * (0.98 - 0.8 * u);
        if (e) ctx.lineTo(Math.cos(w) * q * 1.12, Math.sin(w) * q * 0.86);
        else ctx.moveTo(Math.cos(w) * q * 1.12, Math.sin(w) * q * 0.86);
      }
      ctx.stroke();
    }
  }
  for (let i = 0; i < 11; i++) {
    const p = clamp((age - 0.04 - 0.012 * i) / 0.48, 0, 1);
    if (p <= 0 || p >= 1) continue;
    const a = -2.9 + 2.9 * chance(i, 14);
    const far = r * (0.5 + 1.0 * chance(i, 16)) * easeOutCubic(p);
    const px = Math.cos(a) * far;
    const py = Math.sin(a) * far + r * 0.55 * p * p;
    const lit = smooth((p - 0.25) / 0.2);
    if (lit < 1) {
      ctx.globalAlpha = was * (1 - lit);
      ctx.fillStyle = '#241A7C';
      ctx.beginPath();
      ctx.arc(px, py, r * (0.05 + 0.06 * chance(i, 3)), 0, TAU);
      ctx.fill();
    }
    if (lit > 0) {
      ctx.globalAlpha = was * lit * (1 - smooth((p - 0.7) / 0.3));
      ctx.fillStyle = i % 3 === 0 ? '#FFE9A8' : i % 3 === 1 ? '#FFFFFF' : '#9CE6FF';
      starPath(ctx, px, py, r * (0.13 + 0.12 * chance(i, 9)), 0.24, 4, p * 1.5 + i);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** His own outline, x and y by turns, from the top of the crest round to where it began. */
const SELF = [
  -14, -106, -11, -105, -5, -98, -3, -103, 1, -103, 4, -95, 11, -95, 11, -89, 13, -87, 16, -90, 20, -91, 20, -94, 22, -98, 24, -92, 29, -97, 28, -91, 29, -89, 28, -88, 31, -87,
  27, -81, 34, -80, 35, -78, 26, -69, 23, -64, 26, -56, 33, -59, 39, -58, 37, -53, 42, -49, 38, -43, 40, -39, 36, -36, 33, -36, 33, -34, 30, -32, 26, -32, 23, -35, 31, -15,
  34, -14, 39, -18, 38, -24, 42, -19, 41, -14, 35, -8, 31, -2, 25, 1, 16, 3, 6, 2, -4, -3, -11, 1, -20, 3, -25, 1, -28, -3, -40, -3, -46, -6, -50, -11, -52, -15, -52, -19,
  -49, -25, -45, -27, -41, -26, -38, -22, -43, -24, -45, -17, -39, -13, -35, -13, -32, -20, -36, -21, -36, -26, -35, -29, -39, -33, -37, -38, -32, -42, -43, -49, -54, -61,
  -57, -68, -56, -79, -54, -80, -58, -91, -57, -102, -55, -103, -44, -94, -38, -85, -37, -92, -32, -100, -30, -100, -24, -93, -22, -95, -19, -96, -9, -88, -17, -101, -17, -105,
  -15, -106,
] as const;
const DOTS = SELF.length / 2;
/** How far along the outline each corner is, 0 to 1. */
const FAR = (() => {
  const f = [0];
  for (let i = 1; i < DOTS; i++) f.push(f[i - 1]! + Math.hypot(SELF[2 * i]! - SELF[2 * i - 2]!, SELF[2 * i + 1]! - SELF[2 * i - 1]!));
  return f.map((q) => q / f[DOTS - 1]!);
})();
const spot = { x: 0, y: 0 };
/** Lays the outline from its start to `much` as a path, round at the corners as a pen would, and leaves its end in `spot`. */
function outline(ctx: CanvasRenderingContext2D, much: number): void {
  ctx.beginPath();
  ctx.moveTo(SELF[0], SELF[1]);
  spot.x = SELF[0];
  spot.y = SELF[1];
  for (let i = 1; i < DOTS; i++) {
    const a = FAR[i - 1]!;
    if (a >= much) break;
    const k = Math.min(1, (much - a) / (FAR[i]! - a));
    const px = SELF[2 * i - 2]!;
    const py = SELF[2 * i - 1]!;
    spot.x = px + (SELF[2 * i]! - px) * k;
    spot.y = py + (SELF[2 * i + 1]! - py) * k;
    if (i === 1 || k < 1) ctx.quadraticCurveTo(px, py, spot.x, spot.y);
    else ctx.quadraticCurveTo(px, py, (px + spot.x) / 2, (py + spot.y) / 2);
  }
}

const OPEN = 0.4;
const DRAW = 1.3;
const DONE = 3.05;
const FULL = 4.0;
const WAKE = 4.12;
const TAKE = 4.95;
const CALL = 6.05;
const debut: BuddyModule['hatch'] = {
  seconds: 6.9,
  assets: ['book', 'page', 'pen', ...LINES].map((n) => `buddy/${ID}_${n}`),
  build(s) {
    const { ctx, w, h: high } = s;
    const k = Math.min(w / 184, (high * 0.94) / 178);
    const half = w / 2 / k + 2;
    const top = -(high * 0.5 + 72 * k) / k - 2;
    const low = (high * 0.5 - 72 * k) / k + 2;
    const night = ctx.createLinearGradient(0, top, 0, low);
    night.addColorStop(0, '#05041C');
    night.addColorStop(0.55, '#1C1258');
    night.addColorStop(1, '#0A0628');
    const beam = ctx.createLinearGradient(0, -20, 0, top);
    beam.addColorStop(0, 'rgba(190,240,255,0.7)');
    beam.addColorStop(0.45, 'rgba(120,130,255,0.26)');
    beam.addColorStop(1, 'rgba(120,90,255,0)');
    const own2 = inks();
    let now = 0;
    const act: BuddyModule = acting(module, (t, set) => {
      alive(t, set, own2);
      for (let j = 0; j < 3; j++) size(own2.lines[j]!, 0);
      size(own2.stars[0]!, 0);
      size(own2.stars[1]!, 0);
      size(own2.pen, now >= TAKE ? 1 : 0);
      const land = jolt(now, TAKE, 0.4, 2);
      set('pen', 0, 2 * land, 0.1 * land);
      set('wingR', 0, 0, 0.35 * land);
      // he looks along one wing, then along the other: so this is he
      const a = hold(span(now, WAKE + 0.42, TAKE - 0.02), 0.3);
      set('head', -1 * a, a, 0.17 * a);
      set('jaw', -1 * a, a, 0.17 * a);
      set('wingL', 0, 0, 0.5 * a);
      const q = span(now, TAKE + 0.2, CALL - 0.02);
      if (q > 0 && q < 1) flourish(q, set, own2);
    }, Object.fromEntries((Object.keys(module.poses) as Pose[]).map((p) => {
      const parts = { ...module.poses[p], ...rowsOf(own2) };
      return [p, p === 'cheer' ? { ...parts, cloak: module.poses.cheer.cloak!, cloakF: module.poses.cheer.cloakF! } : parts];
    })));
    delete act.trick;
    /** Where the written bird stands: above the open book. */
    const X = 6;
    const Y = -24;
    const Z = 0.94;

    return play(s, {
      seconds: 6.9,
      moments: [1.2, 3.1, 6.7],
      glow: '#7A6CF8',
      colours: ['#E8FBFF', '#8CE4FF', '#C4A6FF', '#FFE6A0'],
      cues: [
        [0.05, (h) => h.stage.sound('radiantHush')],
        [OPEN, (h) => (h.stage.sound('pageTurn'), h.stage.buzz(8))],
        [DRAW - 0.06, (h) => (h.stage.sound('radiantChime'), h.stage.buzz(10), h.burst('ring', 1, X - 14, Y - 100, 0, 0, 26, 0.4, 1))],
        ...[1.75, 2.2, 2.65].map((q, i) => [q, (h: Hatch) => (h.stage.sound(i % 2 ? 'radiantChime' : 'pageTurn'), h.burst('spark', 7, 0, -36, 70, 90, 4, 1.1, i + 1, 70))] as const),
        [DONE, (h) => h.stage.sound('introRise')],
        [WAKE, (h) => {
          h.stage.sound('skinCelestial');
          h.stage.buzz([20, 30, 40]);
          h.burst('ring', 1, X, Y - 52, 0, 0, 96, 0.6, 1);
          for (let c = 0; c < 4; c++) h.burst('spark', 11, X, Y - 54, 190, 130, 6, 1.3, c, 50);
        }],
        [TAKE, (h) => (h.stage.sound('buddyHatch'), h.stage.buzz(14), h.burst('spark', 9, X + 48, Y - 40, 60, 50, 4.5, 0.7, 0, 20))],
        [TAKE + 0.35, (h) => h.stage.sound('radiantChime')],
        [CALL, (h) => (h.stage.sound('buddyCall'), h.stage.buzz(16), h.burst('spark', 26, X, Y - 96, 150, 80, 5.5, 1.3, 1, 120), h.burst('spark', 12, X, Y - 70, 150, 60, 5, 1.2, 3, 100))],
      ],
      draw(h, t) {
        now = t;
        const was = ctx.globalAlpha;
        ctx.globalAlpha = was * 0.95 * easeInOut(span(t, 0, 0.35));
        ctx.fillStyle = night;
        ctx.fillRect(-half, top, half * 2, low - top);
        for (let i = 0; i < 54; i++) {
          const on = clamp(span(t, 0.1, 1.2) * 1.6 - chance(i, 21) * 0.6, 0, 1);
          if (on <= 0) continue;
          ctx.globalAlpha = was * on * (0.5 + 0.4 * Math.sin(t * (1.4 + 2 * chance(i, 22)) + i));
          ctx.fillStyle = i % 4 ? '#D4DCFF' : i % 8 ? '#9CE6FF' : '#FFE6B0';
          // the whole sky turns, very slowly
          const a = TAU * chance(i, 24) + t * 0.035;
          const far = (30 + 150 * chance(i, 25)) * 1.05;
          starPath(ctx, far * Math.cos(a), -70 + far * Math.sin(a), (i % 6 === 0 ? 2.8 : 1.2) * (0.7 + 0.5 * chance(i, 23)), 0.28, 4);
          ctx.fill();
        }
        ctx.globalAlpha = was;

        const wake = span(t, WAKE, WAKE + 0.6);
        const born = t >= WAKE;
        // what was his outline goes out into the sky and stays there, a constellation
        if (born) {
          const g = 1 + 0.42 * easeOutCubic(wake);
          ctx.save();
          ctx.translate(X * 0.4, Y - 48);
          ctx.scale(Z * g, Z * g);
          ctx.translate(0, 50);
          ctx.globalAlpha = was * (0.95 - 0.35 * wake) * (0.85 + 0.15 * Math.sin(t * 2));
          ctx.strokeStyle = '#8FA8FF';
          ctx.lineWidth = 1.2;
          outline(ctx, 1);
          ctx.stroke();
          for (let i = 0; i < DOTS - 1; i += 4) {
            ctx.globalAlpha = was * (0.6 + 0.4 * Math.sin(t * 3.1 + i));
            ctx.fillStyle = i % 3 ? '#FFFFFF' : '#FFE6A0';
            starPath(ctx, SELF[2 * i]!, SELF[2 * i + 1]!, i % 8 ? 2.4 : 4, 0.26, 4, 0.2 * Math.sin(t + i));
            ctx.fill();
          }
          ctx.restore();
        }

        // the book
        const come = easeOutCubic(span(t, 0.1, OPEN + 0.1));
        const open = easeOutBack(span(t, OPEN, OPEN + 0.5), 1.1);
        const kick = jolt(t, WAKE, 0.5, 2);
        const by = 14 + 34 * (1 - come) + 2.4 * kick;
        h.shade(0, 18, 62, 0);
        h.pic(`buddy/${ID}_book`, 0, by, 0, 0.1 + 0.9 * open, 1 - 0.05 * kick, come);
        const lit = open * (0.55 + 0.1 * Math.sin(t * 5)) * (1 - 0.45 * span(t, WAKE + 0.4, TAKE));
        if (lit > 0) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = was * lit;
          ctx.fillStyle = beam;
          ctx.beginPath();
          ctx.moveTo(-10, by - 14);
          ctx.lineTo(-76, top);
          ctx.lineTo(76, top);
          ctx.lineTo(10, by - 14);
          ctx.fill();
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = was;
        }
        h.shine(0, by - 26, 60, 0.3 * open, 1);

        // the lines leave the page and go up to where they are needed
        for (let i = 0; i < 11; i++) {
          const p = (t - 1.15 - i * 0.24) / 1.7;
          if (p <= 0 || p >= 1) continue;
          const a = i * 2.4 + p * 5.2;
          const wide = 62 * Math.sin(p * Math.PI) ** 0.7 * (1 - 0.35 * p);
          const depth = Math.sin(a);
          put(h, `buddy/${ID}_${LINES[i % 3]}`, X + wide * Math.cos(a), by - 22 - 96 * easeInOut(p), 20, -61, -0.25 * Math.cos(a), (0.72 + 0.2 * depth) * (0.4 + 0.6 * Math.abs(Math.sin(a * 0.5 + 1))), 0.72 + 0.2 * depth,
            Math.sin(p * Math.PI) ** 0.5 * (0.7 + 0.3 * depth));
        }

        const much = span(t, DRAW, DONE) ** 0.92;
        const fill = easeInOut(span(t, DONE - 0.05, FULL));
        if (!born && much > 0) {
          ctx.save();
          ctx.translate(X, Y);
          ctx.scale(Z, Z);
          // light first, and a sharper light inside it
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          ctx.globalCompositeOperation = 'lighter';
          const pulse = 1 + 0.5 * fill + 0.2 * Math.sin(t * 16) * fill;
          for (let j = 0; j < 3; j++) {
            outline(ctx, much);
            ctx.globalAlpha = was * [0.16, 0.4, 1][j]! * Math.min(1.4, pulse);
            ctx.strokeStyle = j === 0 ? '#5A5CFF' : j === 1 ? '#7CD8FF' : '#F4FEFF';
            ctx.lineWidth = [9, 4.2, 1.6][j]!;
            ctx.stroke();
          }
          ctx.globalCompositeOperation = 'source-over';
          for (let i = 0; i < DOTS; i += 4) {
            const since = much - FAR[i]!;
            if (since <= 0) continue;
            ctx.globalAlpha = was;
            ctx.fillStyle = i % 3 ? '#FFFFFF' : '#FFE6A0';
            starPath(ctx, SELF[2 * i]!, SELF[2 * i + 1]!, 3.2 + 5 * Math.max(0, 1 - since * 14), 0.26, 4, since * 3);
            ctx.fill();
          }
          ctx.restore();
        }
        const penX = X + Z * spot.x;
        const penY = Y + Z * spot.y;
        if (fill > 0 && !born) {
          // ink rises in the empty bird until there is a bird
          const y = Y + 6 - 122 * fill * Z;
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(-half, low);
          for (let i = 0; i <= 12; i++) ctx.lineTo(X - 72 + 12 * i, y + 2.6 * Math.sin(i * 1.3 + t * 13) * (1 - fill * 0.4));
          ctx.lineTo(half, low);
          ctx.clip();
          h.buddy(act, X, Y, 'blink', 'blink', 1, t, Z);
          ctx.restore();
          h.shine(X, y + 4, 40, 0.75 * Math.sin(fill * Math.PI), 1);
        }
        // leaves out of the book, all at once
        if (t > WAKE - 0.05) for (let i = 0; i < 10; i++) {
          const p = (t - WAKE + 0.05 - 0.035 * i) / (1.5 + 0.7 * chance(i, 31));
          if (p <= 0 || p >= 1) continue;
          const side = i % 2 ? 1 : -1;
          const q = easeOutCubic(p);
          const x = side * (30 + 72 * chance(i, 32)) * q + 7 * Math.sin(t * 3 + i);
          const y = by - 26 - (90 + 66 * chance(i, 33)) * q + 62 * p * p;
          put(h, `buddy/${ID}_page`, x, y, 1, -48, side * (0.4 + 2.2 * p) + i, (0.55 + 0.25 * chance(i, 34)) * Math.cos(t * 5 + i * 1.7), 0.62 + 0.2 * chance(i, 34), 1 - smooth((p - 0.7) / 0.3));
        }
        if (born) {
          const up = easeOutBack(span(t, WAKE, WAKE + 0.35), 1.4);
          const cheer = span(t, CALL, CALL + 0.16);
          const hop = 13 * Math.sin(span(t, CALL, CALL + 0.4) * Math.PI) + 12 * Math.sin(span(t, WAKE, WAKE + 0.55) * Math.PI);
          h.shine(X, Y - 54, 92, 0.6 * (1 - 0.4 * wake) + 0.12 * Math.sin(t * 2.2), 2);
          const first = t < WAKE + 0.5;
          const pose: Pose = first || cheer > 0 ? 'cheer' : 'idle';
          const from: Pose = first ? 'blink' : cheer > 0 ? 'idle' : 'cheer';
          const mix = first ? span(t, WAKE, WAKE + 0.14) : cheer > 0 ? easeOutBack(cheer, 1.3) : easeInOut(span(t, WAKE + 0.5, WAKE + 0.8));
          h.buddy(act, X, Y - hop, pose, from, mix, t, Z + 0.1 * up);
        }
        // the pen: down out of the dark, along every edge of him, then a turn in the air and to his side
        if (t > 0.62 && t < TAKE) {
          const down = easeInOut(span(t, 0.62, DRAW));
          const back = easeInOut(span(t, DONE + 0.05, WAKE + 0.1));
          const wob = Math.sin(t * 34) * 0.05 * (t > DRAW && t < DONE ? 1 : 0);
          const sx = much > 0 ? penX : X - 14 * Z;
          const sy = much > 0 ? penY : Y - 106 * Z;
          const gx = X + 1.04 * NIB_X;
          const gy = Y + 1.04 * NIB_Y - 2;
          const x = sx + 60 * (1 - down) + (gx - sx) * back + 46 * Math.sin(back * Math.PI);
          const y = sy - 90 * (1 - down) + (gy - sy) * back - 34 * Math.sin(back * Math.PI);
          put(h, `buddy/${ID}_pen`, x, y, NIB_X, NIB_Y, 0.5 * (1 - back) + 0.5 * (1 - down) + wob + TAU * back * (back < 1 ? 1 : 0), 0.96 + 0.08 * back, undefined, Math.min(1, down * 3));
          if (back <= 0) h.shine(x, y, 13 + 2 * Math.sin(t * 40), 0.95 * down, 0);
        }
        s.light(0.34 * (1 - span(t, WAKE, WAKE + 0.25)) * (born ? 1 : 0));
      },
    });
  },
};
module.hatch = debut;

const skin: BuddySkin = {
  id: ID,
  buddy: 'quill',
  name: 'The Night Writer',
  blurb: 'He writes at midnight, and by morning it is true.',
  rarity: 'CELESTIAL',
  module,
  strike,
  debut,
};
export default skin;
