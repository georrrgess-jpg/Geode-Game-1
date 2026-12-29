/** Stormwing: a thunderbird of blue glass and copper. The weather lives behind a port hole in his chest, and does as it likes. */
import { acting, clamp, easeInOut, easeOutBack, easeOutCubic, jolt, play, span, TAU, type Hatch } from '../cast/_hatch';
import { breath, FOLDED, habit, hold, smooth } from '../cast/_kit';
import { partsOf } from '../cast/_kitNew';
import type { BuddyModule, SetPart } from '../types';
import * as B from './_boxesC';
import type { BuddySkin } from './types';

type Row = [dx: number, dy: number, turn: number, sx: number, sy: number];
const row = (sx = 1, sy = sx): Row => [0, 0, 0, sx, sy];
const size = (r: Row, k: number): void => {
  r[3] = r[4] = k;
};
const LEFT = ['wingA1', 'wingA2', 'wingA3', 'wingA4'] as const;
const RIGHT = ['wingB1', 'wingB2', 'wingB3', 'wingB4'] as const;
/** What each feather turns from rest: shut against his sides, and spread over the whole width. */
const SHUT = [0.98, 0.7, 0.42, 0.14] as const;
const WIDE = [-1.12, -1.0, -0.86, -0.7] as const;

/** `v` from -1 (shut) by way of 0 (at rest) to 1 (spread), one feather after the other. */
function fan(set: SetPart, side: readonly string[], v: number): void {
  const s = side === LEFT ? -1 : 1;
  for (let i = 0; i < 4; i++) {
    const u = v <= 0 ? -v : easeOutBack(clamp(v * 1.75 - i * 0.25, 0, 1), 1.4);
    set(side[i]!, 0, 0, s * u * (v <= 0 ? SHUT[i]! : WIDE[i]!));
  }
}
const spread = (k: number): BuddyModule['poses']['idle'] => ({
  wingA1: [0, 0, -k * WIDE[0]], wingA2: [0, 0, -k * WIDE[1]], wingA3: [0, 0, -k * WIDE[2]], wingA4: [0, 0, -k * WIDE[3]],
  wingB1: [0, 0, k * WIDE[0]], wingB2: [0, 0, k * WIDE[1]], wingB3: [0, 0, k * WIDE[2]], wingB4: [0, 0, k * WIDE[3]],
});

/** The strokes in the glass, the one in his chest, the arc over his horns, his own little cloud. They are there or not: a row of size 0 is not drawn. */
const ZAPS = ['zapA1', 'zapB2', 'zapA3', 'zapB1', 'zapA2', 'zapB3'] as const;
const zap = ZAPS.map(() => row(0));
const zapC = row(0);
const arc = row(0);
const puff = row(0);
const rain = row(0);
const lids = row(1, 0);
const LIVE = { ...Object.fromEntries(ZAPS.map((n, i) => [n, zap[i]!])), zapC, arc, puff, rain };

const noise = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
/** Lightning jumps from pane to pane: `busy` 0 is a stroke now and then, 1 is all of them trembling. */
function crackle(t: number, busy: number, rows: readonly Row[] = zap): void {
  const beat = Math.floor(t * 14);
  for (let i = 0; i < 6; i++) {
    // two flickers and a rest, each pane in its own time
    const slow = Math.floor(t * 1.1 + i * 0.37);
    const u = t * 1.1 + i * 0.37 - slow;
    const own = noise(slow * 7 + i) > 0.45 && (u < 0.07 || (u > 0.12 && u < 0.24));
    size(rows[i]!, own || noise(beat * 3 + i * 11) < busy * 0.85 ? 1 : 0);
  }
}

/** One stroke from a to b, drawn as a path: jagged by `seed`, no arrays. */
function stroke(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, seed: number, wide: number): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  ctx.moveTo(x0, y0);
  for (let i = 1; i < 9; i++) {
    const u = i / 9;
    const off = (noise(seed + i * 3.1) - 0.5) * 2 * wide * Math.sin(u * Math.PI);
    ctx.lineTo(x0 + dx * u - (dy * off) / Math.hypot(dx, dy), y0 + dy * u + (dx * off) / Math.hypot(dx, dy));
  }
  ctx.lineTo(x1, y1);
}
/** The same three times over: wide and blue, narrow and white. */
function lightning(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, seed: number, wide: number, thick: number, alpha: number): void {
  if (alpha <= 0.01) return;
  const was = ctx.globalAlpha;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (let pass = 0; pass < 3; pass++) {
    ctx.globalAlpha = was * alpha * (pass === 0 ? 0.22 : pass === 1 ? 0.55 : 1);
    ctx.strokeStyle = pass === 0 ? '#2E7BFF' : pass === 1 ? '#5CD4FF' : '#FFFFFF';
    ctx.lineWidth = thick * (pass === 0 ? 5.5 : pass === 1 ? 2.4 : 1);
    ctx.beginPath();
    stroke(ctx, x0, y0, x1, y1, seed, wide);
    if (pass) {
      const mx = x0 + (x1 - x0) * 0.45;
      const my = y0 + (y1 - y0) * 0.45;
      const side = noise(seed) > 0.5 ? 1 : -1;
      stroke(ctx, mx, my, mx + side * wide * 3.2, my + (y1 - y0) * 0.3, seed + 40, wide * 0.6);
    }
    ctx.stroke();
  }
  ctx.restore();
  ctx.globalAlpha = was;
}

const module: BuddyModule = {
  id: 'stormwing',
  pack: 'buddy-stormwing',
  size: 0.96,
  parts: partsOf(B, 'stormwing', [
    ['aura', null, 'aura'],
    ...LEFT.flatMap((n, i) => (i < 3 ? [[n, 'aura'], [`zapA${i + 1}`, n]] : [[n, 'aura']]) as [string, string][]),
    ...RIGHT.flatMap((n, i) => (i < 3 ? [[n, 'aura'], [`zapB${i + 1}`, n]] : [[n, 'aura']]) as [string, string][]),
    ['legL', null], ['body', 'aura'], ['swirl', 'body'], ['zapC', 'body'], ['cloud', 'body'], ['outfit', 'body', 'outfit'],
    ['head', 'aura'], ['lids', 'head'], ['grin', 'head'], ['arc', 'head'], ['legR', 'aura'], ['chisel', 'legR'], ['claw', 'legR'], ['rain', null], ['puff', null],
  ]),
  poses: {
    idle: { ...LIVE, lids, grin: FOLDED },
    blink: { ...LIVE, grin: FOLDED },
    windup: {
      ...LIVE, ...spread(0.92), aura: [-6, -3, -0.14], head: [0, 1, 0.12], lids: [0, 0, 0, 1, 0.38], grin: FOLDED, legR: [0, -3, -0.66], chisel: [0, 0, 0.3], arc: row(1), zapC: row(1.15),
    },
    hit: {
      ...LIVE, ...spread(-0.6), aura: [3, 1, -0.1], head: [2, 2, 0.14], lids: FOLDED, grin: FOLDED, legR: [3, -2, -0.12], chisel: [0, 0, 1.02], zapC: row(1),
    },
    cheer: { ...LIVE, ...spread(1), aura: [0, -7, 0], legL: [0, -5, 0], head: [0, -1, -0.09], legR: [0, 0, -0.5], chisel: [0, 0, 0.25], arc: row(1) },
  },
  tip: [83, -26],
  live(t, set) {
    const b = breath(t, 2.8);
    set('body', 0, 0.5 * b, 0);
    set('cloud', 0.6 * Math.sin(t * 0.9), 0.5 * b, 0.012 * Math.sin(t * 0.9));
    set('head', 0, 0.9 * b, 0.025 * breath(t, 5.6));
    set('legR', 0, 0, 0.03 * breath(t - 0.5, 2.8));
    lids[4] = 0;
    size(arc, 0);
    size(puff, 0);
    size(rain, 0);
    const chest = t % 2.6;
    size(zapC, chest < 0.08 || (chest > 0.14 && chest < 0.3) ? 1 : 0);
    if (chest > 0.14) set('zapC', 0, 0, 2.1);
    const p = habit(t, 11, 4.6, 0.45);
    if (p < 0) {
      set('swirl', 0, 0, t * 0.9);
      crackle(t, 0);
      fan(set, LEFT, 0.05 * b);
      fan(set, RIGHT, 0.05 * b);
      return;
    }
    // a cloud of his own drifts in over him and rains on his head. He looks up at it. That is enough.
    const come = easeOutBack(clamp(p / 0.12, 0, 1), 1.4);
    const wet = hold(clamp((p - 0.14) / 0.5, 0, 1), 0.12);
    const cross = hold(clamp((p - 0.24) / 0.44, 0, 1), 0.2);
    const boom = clamp((p - 0.64) / 0.1, 0, 1);
    size(puff, come * (1 - smooth(boom)) * (1 + 0.35 * Math.sin(boom * Math.PI)));
    set('puff', -40 * (1 - smooth(p / 0.14)) + 1.6 * Math.sin(t * 2.2), 1.2 * Math.sin(t * 3.1), 0);
    if (wet > 0 && boom < 0.3) {
      size(rain, 1);
      rain[4] = wet;
      set('rain', 0, 7 * ((t * 4.2) % 1), 0);
    }
    lids[4] = 0.5 * cross * (1 - boom);
    // drops on his forehead: a small wince at each
    const plop = wet * Math.max(0, Math.sin(t * 17)) * (1 - boom);
    set('head', -1.5 * cross, 1.4 * cross + 1.2 * plop, -0.13 * cross);
    set('swirl', 0, 0, t * 0.9 + 16 * smooth((p - 0.5) / 0.4));
    const hot = hold(clamp((p - 0.5) / 0.3, 0, 1), 0.25);
    crackle(t, hot);
    const lit = boom > 0 && boom < 1 && Math.floor(t * 22) % 2 === 0;
    size(arc, lit ? 1 : 0);
    if (hot > 0.5) size(zapC, 1);
    const flare = hold(clamp((p - 0.6) / 0.2, 0, 1), 0.2);
    // and then he shakes the water out of his glass
    const shake = hold(clamp((p - 0.78) / 0.2, 0, 1), 0.25);
    fan(set, LEFT, 0.05 * b + 0.8 * flare + 0.22 * shake * Math.sin(t * 34));
    fan(set, RIGHT, 0.05 * b + 0.8 * flare - 0.22 * shake * Math.sin(t * 34));
    set('head', 0, 0, 0.12 * shake * Math.sin(t * 34));
    set('aura', 1.4 * shake * Math.sin(t * 34 + 1), -3 * flare, 0);
  },
  trick(t, set) {
    // two beats of the wings, off the ground, and everything he has crackles
    const p = clamp(t / 0.8, 0, 1);
    const up = hold(p, 0.3);
    const beat = Math.sin(p * TAU * 2.5);
    fan(set, LEFT, up * (0.55 + 0.45 * beat));
    fan(set, RIGHT, up * (0.55 + 0.45 * beat));
    set('aura', 0, -20 * up - 3 * beat * up, 0);
    set('legL', 0, -20 * up - 3 * beat * up, 0.2 * up);
    set('swirl', 0, 0, easeInOut(p) * TAU * 3);
    set('head', 0, -1.5 * up, 0);
    crackle(t * 1.4 + 3, up);
    size(arc, up > 0.3 && Math.floor(t * 20) % 3 !== 0 ? 1 : 0);
    size(zapC, 1);
  },
  hatch: {
    seconds: 6,
    assets: ['buddy/stormwing_bank', 'buddy/stormwing_shade', 'buddy/stormwing_puff'],
    build(s) {
      const { ctx, w, h: high } = s;
      const k = Math.min(w / 184, (high * 0.94) / 178);
      const half = w / 2 / k + 2;
      const top = -(high * 0.5 + 72 * k) / k - 2;
      const low = (high * 0.5 - 72 * k) / k + 2;
      const sky = ctx.createLinearGradient(0, top, 0, low);
      sky.addColorStop(0, '#050817');
      sky.addColorStop(0.5, '#122050');
      sky.addColorStop(1, '#2A3F7C');
      const clear = ctx.createLinearGradient(0, top, 0, low);
      clear.addColorStop(0, '#081238');
      clear.addColorStop(0.45, '#1C4A9C');
      clear.addColorStop(0.8, '#58B4E8');
      clear.addColorStop(1, '#C8F2FF');
      const rays = ctx.createRadialGradient(0, -62, 10, 0, -62, 190);
      rays.addColorStop(0, 'rgba(190,244,255,0.75)');
      rays.addColorStop(0.5, 'rgba(110,200,255,0.25)');
      rays.addColorStop(1, 'rgba(80,160,255,0)');
      /** Three flashes, each nearer: when, where, how large, which way he flies. */
      const FLASH = [[0.75, -46, -112, 0.4, 1], [1.4, 44, -98, 0.66, -1], [2.05, 0, -86, 1.12, 1]] as const;
      const DIVE = 2.72;
      const LAND = 2.95;
      const HAUL = 4.72;
      const FLOOR = -6;

      const eyes = row();
      const zaps = ZAPS.map(() => row(0));
      const bow = row(0);
      const heart = row(0);
      const own = { ...Object.fromEntries(ZAPS.map((n, i) => [n, zaps[i]!])), zapC: heart, arc: bow, puff: row(0), rain: row(0) };
      let at = 0;
      let wings = -1;
      const act = acting(module, (t, set) => {
        const b = breath(t, 2.6);
        fan(set, LEFT, wings);
        fan(set, RIGHT, wings);
        const wake = easeOutCubic(span(at, 3.45, 4.1));
        set('swirl', 0, 0, 14 * wake + t * 1.2);
        set('body', 0, 0.5 * b, 0);
        const bend = 1 - easeOutBack(span(at, 3.35, 3.7), 1.5);
        set('head', 0, 0.8 * b + 7 * bend, 0.16 * bend + 0.1 * jolt(at, 3.72, 0.4, 4));
        const lift = easeOutBack(span(at, HAUL - 0.35, HAUL), 1.3);
        set('legR', 0, -3 * lift, -0.62 * lift);
        set('chisel', 0, 0, -0.42 * lift);
        const wild = Math.max(hold(span(at, 3.8, 4.5), 0.2), hold(span(at, HAUL, HAUL + 0.6), 0.15));
        crackle(t, wild, zaps);
        size(heart, at > 3.5 && (wild > 0.4 || t % 1.4 < 0.2) ? 1 : 0);
        size(bow, wild > 0.3 && Math.floor(t * 18) % 3 !== 0 ? 1 : 0);
      }, { idle: { ...own, lids: eyes, grin: FOLDED }, cheer: { ...module.poses.cheer, ...own, aura: [0, 0, 0], legL: [0, 0, 0], legR: [0, 0, 0], chisel: [0, 0, 0], lids: FOLDED } });

      /** How bright a flash still is: on, off, on again, and slowly out. */
      const flare = (t: number, on: number): number => {
        const u = t - on;
        return u < 0 || u > 0.55 ? 0 : u < 0.06 ? 1 : u < 0.11 ? 0.25 : u < 0.17 ? 1 : 1 - (u - 0.17) / 0.38;
      };

      return play(s, {
        seconds: 6,
        moments: [2.12, 3.1, 5.9],
        glow: '#5CC8FF',
        colours: ['#BFF2FF', '#4FB4FF', '#FFB07A', '#FFFFFF'],
        cues: [
          [0.05, (h) => h.stage.sound('introSweep')],
          ...FLASH.map(([on], i) => [on, (h: Hatch) => {
            h.stage.sound(i < 2 ? 'eggCrack' : 'introImpact');
            h.stage.buzz([12 + i * 8, 40, 10 + i * 6]);
          }] as const),
          [DIVE, (h) => h.stage.sound('introRise')],
          [LAND, (h) => {
            h.stage.sound('introImpact');
            h.stage.buzz([40, 30, 60]);
            h.burst('spark', 24, 0, FLOOR - 6, 240, 150, 5.4, 1, 1, 50);
            h.burst('ring', 1, 0, FLOOR - 4, 0, 0, 120, 0.7, 0);
          }],
          [3.5, (h) => (h.stage.sound('forge'), h.burst('ring', 1, 4, -36, 0, 0, 34, 0.5, 0))],
          [3.82, (h) => (h.stage.sound('buddyHatch'), h.stage.buzz(24), h.burst('spark', 20, 0, -66, 210, 90, 5, 0.9, 1, 110))],
          [HAUL, (h) => {
            h.stage.sound('starLand');
            h.stage.sound('buddyCall');
            h.stage.buzz([30, 30, 30]);
            h.burst('spark', 26, 60, -72, 180, 150, 5.4, 1, 0, 20);
            h.burst('ring', 1, 60, -72, 0, 0, 60, 0.6, 0);
          }],
          [5.3, (h) => h.burst('spark', 14, 0, -100, 160, 80, 4.6, 1, 2, 100)],
        ],
        draw(h, t) {
          at = t;
          const was = ctx.globalAlpha;
          const come = easeInOut(span(t, 0, 0.45));
          const part = easeInOut(span(t, 3.75, 4.6));
          const boom = flare(t, LAND);
          let lit = 0;
          for (const [on] of FLASH) lit = Math.max(lit, flare(t, on));
          const rod = flare(t, HAUL);
          // the sky, which every stroke turns to steel
          ctx.globalAlpha = was * come;
          ctx.fillStyle = sky;
          ctx.fillRect(-half, top, half * 2, low - top);
          if (part > 0) {
            ctx.globalAlpha = was * part;
            ctx.fillStyle = clear;
            ctx.fillRect(-half, top, half * 2, low - top);
            ctx.save();
            ctx.translate(0, -62);
            ctx.rotate(t * 0.07);
            ctx.translate(0, 62);
            ctx.fillStyle = rays;
            ctx.globalAlpha = was * part * 0.8;
            ctx.beginPath();
            for (let i = 0; i < 12; i++) {
              const a = (i / 12) * TAU;
              ctx.moveTo(0, -62);
              ctx.lineTo(Math.cos(a - 0.09) * 260, -62 + Math.sin(a - 0.09) * 260);
              ctx.lineTo(Math.cos(a + 0.09) * 260, -62 + Math.sin(a + 0.09) * 260);
            }
            ctx.fill();
            ctx.restore();
          }
          const steel = Math.max(lit * 0.42, boom * 0.5, rod * 0.3);
          if (steel > 0) {
            ctx.globalAlpha = was * steel;
            ctx.fillStyle = '#A8CCFF';
            ctx.fillRect(-half, top, half * 2, low - top);
          }
          ctx.globalAlpha = was;
          // clouds far up; when he has landed they draw apart like a curtain
          const wide = (half * 2) / 150;
          for (let i = 0; i < 3; i++) {
            const side = i % 2 ? 1 : -1;
            const x = side * (18 + 8 * i) + 5 * Math.sin(t * 0.5 + i * 2) + side * 150 * part;
            const y = Math.max(top + 26, -196) + i * 32;
            h.pic('buddy/stormwing_bank', x, y, 0, (i === 1 ? -1 : 1) * wide * (1.05 + 0.1 * i), wide * (1.3 - 0.1 * i), come * (0.95 - 0.12 * i) * (1 - 0.7 * part));
          }
          // he is up there: each flash shows him, and each time he is nearer
          for (const [on, x, y, big, way] of FLASH) {
            const a = flare(t, on);
            if (a <= 0) continue;
            h.shine(x, y - 40 * big, 120 * big + 20, 0.85 * a, 0);
            h.pic('buddy/stormwing_shade', x + way * 10 * (t - on), y, 0.06 * way, big * way, big, Math.min(1, a * 1.4));
            lightning(ctx, x - way * 52, top, x - way * (30 + 14 * big), -8, on * 91 + Math.floor((t - on) * 18), 11, 1.7 * (0.7 + big * 0.5), a);
            if (big > 1) {
              // the last time his eyes are lit as well
              h.shine(-10, y - 74 * big, 11, a, 0);
              h.shine(17, y - 75 * big, 11, a, 0);
            }
          }
          // rain, slanting, until the sky opens
          const wet = come * (1 - span(t, 3.6, 4.2));
          if (wet > 0) {
            ctx.strokeStyle = '#A8CCF4';
            ctx.lineWidth = 0.55;
            ctx.globalAlpha = was * wet * 0.5;
            ctx.beginPath();
            const tall = low - top;
            for (let i = 0; i < 46; i++) {
              const fast = 190 + 90 * noise(i);
              const y = top + ((noise(i + 9) * tall + t * fast) % tall);
              const x = -half + ((noise(i + 31) * half * 2 + 1000 - (t * fast) * 0.16) % (half * 2));
              ctx.moveTo(x, y);
              ctx.lineTo(x - 1.6, y + 10);
            }
            ctx.stroke();
          }
          ctx.globalAlpha = was;
          // the floor is cloud, and it gives when he comes down on it
          const give = 7 * jolt(t, LAND, 0.7, 2.5);
          h.pic('buddy/stormwing_bank', 6, FLOOR + 8 + give, 0, -wide * 1.12, wide * 1.1, come);

          if (t > DIVE && t < LAND) {
            const u = span(t, DIVE, LAND);
            lightning(ctx, -14 + 14 * u, top, 0, top + (FLOOR - top) * easeInOut(u), 7 + Math.floor(t * 30), 8, 3.4, 0.9);
          }
          if (boom > 0) {
            for (let i = 0; i < 3; i++) lightning(ctx, (i - 1) * 40, top, (i - 1) * 9, FLOOR, i * 13 + Math.floor(t * 20), 12, i === 1 ? 3.6 : 1.8, boom);
            h.shine(0, FLOOR - 30, 130, boom * 0.9, 0);
          }
          s.light(0.34 * Math.max(boom, rod * 0.7) * (t < LAND + 0.25 || t > HAUL ? 1 : 0));

          if (t >= LAND) {
            // he lands folded up and smoking, and opens like a hand
            wings = -1 + 0.12 * jolt(t, 3.5, 0.3, 4) + 2 * easeOutBack(span(t, 3.8, 4.25), 1.1) - 0.95 * easeInOut(span(t, 5.35, 5.9)) + 0.1 * Math.sin(t * 2) * span(t, 4.3, 4.6);
            eyes[4] = 1 - easeOutBack(span(t, 3.5, 3.64), 1.1) + hold(span(t, 3.7, 3.8), 0.4);
            const squat = 1 - 0.16 * jolt(t, LAND, 0.5, 1.6);
            const y = FLOOR + give;
            h.shade(0, y, 34);
            h.shine(0, -60, 112, 0.5 * hold(span(t, 3.8, 5.9), 0.2), 0);
            ctx.save();
            ctx.translate(0, y);
            ctx.scale(2 - squat, squat);
            const cheer = span(t, HAUL + 0.02, HAUL + 0.2) * (1 - span(t, 5.35, 5.7));
            h.buddy(act, 0, 0, cheer > 0 ? 'cheer' : 'idle', 'idle', cheer > 0 ? cheer : 1, t, 1.1);
            ctx.restore();
            // he calls it down on his own rod
            if (rod > 0) {
              lightning(ctx, 30, top, 61, -73, 5 + Math.floor((t - HAUL) * 20), 11, 3, rod);
              h.shine(61, -73, 46, rod, 0);
            }
            for (let i = 0; i < 3; i++) {
              const u = span(t, LAND + i * 0.12, LAND + 0.95 + i * 0.12);
              if (u > 0 && u < 1) h.pic('buddy/stormwing_puff', (i - 1) * 34 * (0.6 + u), 128 - 30 * u, 0, 0.9 + u, undefined, 0.75 * (1 - u), 0, -138);
            }
          }
          h.pic('buddy/stormwing_bank', 10, FLOOR + 52, 0, -wide * 1.25, wide * 1.4, come);
          h.pic('buddy/stormwing_bank', -8, FLOOR + 27 + give * 0.6, 0, wide * 1.2, wide * 1.25, come);
        },
      });
    },
  },
};

const stormwing: BuddySkin = {
  id: 'stormwing',
  buddy: 'gearwing',
  name: 'Stormwing',
  blurb: 'Keeps a thunderstorm in his chest and lets it out to work.',
  rarity: 'LEGENDARY',
  module,
  strike(ctx, x, y, age, r) {
    const p = clamp(age / 0.6, 0, 1);
    if (p >= 1) return;
    // a stroke out of the sky that flickers twice, forks over the stone, and leaves a ring
    const beat = Math.floor(age * 22);
    const on = age < 0.07 ? 1 : age < 0.11 ? 0.3 : age < 0.2 ? 1 : Math.max(0, 1 - (age - 0.2) / 0.16);
    lightning(ctx, x + r * 0.35, y - r * 2.3, x, y, 3 + beat, r * 0.17, Math.max(1.2, r * 0.045), on);
    const was = ctx.globalAlpha;
    for (let i = 0; i < 5; i++) {
      const a = -2.75 + i * 1.1 + noise(beat + i) * 0.4;
      const d = r * (0.4 + 0.45 * noise(i * 5 + beat)) * easeOutCubic(clamp(age / 0.12, 0, 1));
      lightning(ctx, x, y, x + Math.cos(a) * d, y + Math.sin(a) * d, i * 17 + beat, r * 0.08, Math.max(0.7, r * 0.018), on * 0.9);
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = was * (1 - p) * 0.9;
    ctx.strokeStyle = '#7FDCFF';
    ctx.lineWidth = Math.max(0.8, r * 0.06 * (1 - p));
    ctx.beginPath();
    ctx.ellipse(x, y, r * 0.95 * easeOutCubic(p), r * 0.6 * easeOutCubic(p), 0, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = '#DFFAFF';
    for (let i = 0; i < 10; i++) {
      const a = i * 0.628 + 0.3;
      const d = r * (0.2 + (0.6 + 0.5 * noise(i)) * easeOutCubic(p));
      const q = r * 0.035 * (1 - p);
      ctx.fillRect(x + Math.cos(a) * d - q, y + Math.sin(a) * d + r * 0.35 * p * p - q, q * 2, q * 2);
    }
    ctx.restore();
    ctx.globalAlpha = was;
  },
  debut: module.hatch,
};
export default stormwing;
