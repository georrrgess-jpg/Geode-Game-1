/** Lighthouse Keeper: Barnaby with the lamp itself on his head, a bell in his hand, and two gulls who think they live there. */
import {
  acting, at, B, breath, chance, clamp, easeInOut, easeOutBack, easeOutCubic, FOLDED, habit, hold, jolt, partsOf, play, put, row, size, smooth, span, starPath,
  TAU, type Hatch, type Row,
} from './_kitB';
import { roomOf, staged, storm } from './_roomsB';
import type { BuddyModule, Pose, SetPart } from '../types';
import type { BuddySkin } from './types';

const ID = 'lighthouse';

/** Where the light stands in his own drawing. */
const LAMP = [42.4, -101.4] as const;

/** What changes its size while he lives: both halves of the beam, and the wings of the gull that flies (up, down). */
interface Lamp { right: Row; left: Row; up: Row; down: Row; gull: Row }
const lamp = (): Lamp => ({ right: row(0), left: row(0), up: row(0), down: row(0), gull: row() });
const rowsOf = (l: Lamp) => ({ beamR: l.right, beamL: l.left, flyA: l.up, flyB: l.down, gull: l.gull });
const own = lamp();

/** The beam at angle `a`, 0 = straight to the right. It is long when it lies across, and short when it points at you. */
function shineRound(l: Lamp, a: number, long: number): void {
  const c = Math.cos(a);
  const wide = 0.55 + 0.45 * Math.abs(Math.sin(a));
  const far = 0.12 + 0.88 * Math.abs(c);
  // the two arms of one lamp: where one comes near, the other goes away
  size(l.right, long * far * (c > 0 ? 1 : 0.8), long * wide * (c > 0 ? 1.1 : 0.85));
  size(l.left, long * far * (c > 0 ? 0.8 : 1), long * wide * (c > 0 ? 0.85 : 1.1));
}

/** The gull in the air at x, y: her wings go by themselves, and she glides now and then. */
function fly(l: Lamp, x: number, y: number, t: number, busy = 0, big = 1): void {
  const glide = busy ? 0 : smooth(Math.sin(t * 0.9) * 2.4);
  const flap = Math.sin(t * (busy ? 26 : 11));
  const up = glide > 0.5 || flap > 0;
  const tall = glide > 0.5 ? 0.62 + 0.05 * Math.sin(t * 5) : 0.66 + 0.34 * Math.abs(flap);
  const lean = 0.1 * Math.sin(t * 1.3);
  at(l.up, x, y + 60 + (up ? 0 : 1), lean);
  at(l.down, x, y + 60, lean);
  size(l.up, up ? big : 0, up ? big * tall : 0);
  size(l.down, up ? 0 : big, up ? 0 : big * tall);
}

function alive(t: number, set: SetPart, l: Lamp): void {
  const b = breath(t, 3.3);
  const late = breath(t - 0.45, 3.3);
  set('body', 0, 0.9 * b, 0.007 * breath(t, 6.6));
  set('neck', 0, 0.4 * b, 0);
  set('head', 0.5 * late, 0.8 * b, 0.024 * breath(t - 0.3, 6.6));
  set('hat', 0, -0.4 * late, 0.01 * late);
  set('armR', 0, 0, 0.02 * b);
  set('bell', 0, 0, 0.07 * breath(t - 0.3, 2.2));
  size(l.gull, 1, 1 + 0.02 * breath(t, 1.7));
}

/** The lamp goes twice round at full power, he rings, and both gulls are up. k runs 0 to 1. */
function sweep(k: number, set: SetPart, l: Lamp, t: number): void {
  const on = hold(k, 0.16);
  const u = easeInOut(clamp(k / 0.94, 0, 1));
  shineRound(l, u * TAU * 2 + Math.PI / 2, 0.5 + 0.75 * on);
  set('body', 0, -2.2 * on, -0.02 * on);
  set('head', 0, -2.4 * on, -0.07 * on);
  set('hat', 0, -2.5 * on, 0.05 * Math.sin(k * TAU * 2));
  set('armR', 0, 0, -0.2 * on);
  set('bell', 0, 0, 0.75 * Math.sin(k * TAU * 3) * on);
  set('gull', -6 * on, -26 * Math.sin(k * Math.PI), -0.2 * on);
  size(l.gull, 1 + 0.06 * on * Math.sin(k * 60), 1 + 0.16 * on * Math.sin(k * 60));
  const a = k * TAU;
  fly(l, -34 + 34 * Math.sin(a) * on, -112 - 12 * on * (1 - Math.cos(a)) * 0.5, t, 1);
}

const kit = { ...rowsOf(own), lids: FOLDED, grin: FOLDED } as const;
const module: BuddyModule = {
  id: ID,
  pack: `buddy-${ID}`,
  size: 0.98,
  parts: partsOf(B, ID, [
    ['aura', null, 'aura'], ['gull', 'aura'], ['legB', null], ['legA', null], ['legC', null], ['body', 'aura'], ['neck', 'body'], ['head', 'neck'],
    ['lids', 'head'], ['grin', 'head'], ['hat', 'head'], ['beamL', 'hat'], ['beamR', 'hat'], ['armR', 'body'], ['bell', 'armR'], ['hand', 'armR'],
    ['flyA', null], ['flyB', null],
  ]),
  poses: {
    idle: kit,
    blink: { ...kit, lids: [0, 0, 0] },
    windup: {
      ...kit, aura: [-6, 0, 0], body: [-1, -2, -0.08], head: [-3, 1, 0.09], lids: [0, 0, 0, 1, 0.3], hat: [-1, -1, -0.05], armR: [-4, 0, 0.35], bell: [0, 0, 0.85], legC: [0, 0, 0.05],
    },
    hit: { ...kit, aura: [6, 0, 0], body: [2, 1, 0.05], neck: [0, -1, 0], head: [-1, -3, -0.1], hat: [1, -4, 0.08], armR: [3, 0, -0.12], bell: [0, 0, -1.05] },
    cheer: { ...kit, aura: [0, -2, 0], body: [0, -2, -0.05], neck: [0, -2, -0.08], head: [0, -3, -0.06], grin: [0, 0, 0], hat: [0, -1.5, 0.03], armR: [0, 0, -0.42], bell: [0, 0, -0.35] },
  },
  tip: [74, -23],
  live(t, set) {
    alive(t, set, own);
    // slowly round, all night long
    shineRound(own, t * 1.15, 0.62 + 0.03 * Math.sin(t * 7));
    fly(own, -36 + 15 * Math.sin(t * 0.55), -116 + 5 * Math.sin(t * 1.05), t);
    // the one on the shell looks about, and now and then she hops to a better place
    const g = habit(t, 5.7, 1.3, 0.3);
    if (g >= 0) {
      const hop = Math.abs(Math.sin(g * TAU));
      set('gull', 5 * Math.sin(g * Math.PI), -5 * hop, -0.12 * hop);
    }
    // two strokes of the bell on the hour, and he listens
    const r = habit(t, 9.4, 1.9, 0.5);
    if (r >= 0) {
      const k = hold(r, 0.2);
      set('armR', 0, 0, -0.16 * k);
      set('bell', 0, 0, 0.42 * Math.sin(r * TAU * 3) * k);
      set('head', 0, -0.6 * k, -0.06 * k);
    }
  },
  trick(t, set) {
    sweep(clamp(t / 0.8, 0, 1), set, own, t);
  },
  hatch: undefined as never,
};

/** One arm of light from the origin along `a`, as a path. */
function ray(ctx: CanvasRenderingContext2D, a: number, wide: number, near: number, far: number): void {
  ctx.beginPath();
  ctx.moveTo(Math.cos(a - wide * 1.6) * near, Math.sin(a - wide * 1.6) * near);
  ctx.lineTo(Math.cos(a - wide) * far, Math.sin(a - wide) * far);
  ctx.quadraticCurveTo(Math.cos(a) * far * 1.08, Math.sin(a) * far * 1.08, Math.cos(a + wide) * far, Math.sin(a + wide) * far);
  ctx.lineTo(Math.cos(a + wide * 1.6) * near, Math.sin(a + wide * 1.6) * near);
  ctx.fill();
}

/** The bell lands: its sound goes out in rings of spray, and the light turns once over all of it. */
function strike(ctx: CanvasRenderingContext2D, x: number, y: number, age: number, r: number): void {
  if (age < 0 || age > 0.68) return;
  const was = ctx.globalAlpha;
  ctx.save();
  ctx.translate(x, y);
  const open = easeOutCubic(clamp(age / 0.2, 0, 1));
  const gone = smooth((age - 0.3) / 0.36);
  const turn = -0.5 + 2.5 * easeOutCubic(clamp(age / 0.66, 0, 1));
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 2; i++) {
    for (let j = 0; j < 3; j++) {
      ctx.globalAlpha = was * (1 - gone) * [0.22, 0.34, 0.8][j]!;
      ctx.fillStyle = ['#FFB42E', '#FFD86A', '#FFF8DC'][j]!;
      ray(ctx, turn + i * Math.PI, [0.3, 0.19, 0.075][j]!, r * 0.1, r * [1.3, 1.24, 1.1][j]! * open);
    }
  }
  ctx.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 3; i++) {
    const p = clamp((age - 0.075 * i) / 0.42, 0, 1);
    if (p <= 0 || p >= 1) continue;
    const q = r * (0.2 + 0.95 * easeOutCubic(p));
    ctx.globalAlpha = was * (1 - p);
    ctx.strokeStyle = i % 2 ? '#FFFFFF' : '#5CE4F4';
    ctx.lineWidth = r * 0.11 * (1 - p) + 0.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, q, q * 0.94, 0, 0, TAU);
    ctx.stroke();
  }
  // drops of the sea ride on the first ring
  for (let i = 0; i < 14; i++) {
    const p = clamp((age - 0.03 * chance(i, 141)) / 0.6, 0, 1);
    if (p <= 0 || p >= 1) continue;
    const a = (i / 14) * TAU + 0.5 * chance(i, 142);
    const far = r * (0.4 + (0.7 + 0.4 * chance(i, 143)) * easeOutCubic(p));
    ctx.save();
    ctx.translate(Math.cos(a) * far, Math.sin(a) * far + r * 0.45 * p * p);
    ctx.rotate(a + Math.PI / 2);
    ctx.globalAlpha = was * (1 - p) ** 0.6;
    ctx.fillStyle = i % 3 ? '#8CF0FF' : '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.045 * (1.2 - p), r * 0.1 * (1.3 - p), 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = was * (1 - gone);
  ctx.fillStyle = '#FFFBE6';
  starPath(ctx, 0, 0, r * 0.5 * open * (1 - 0.5 * gone), 0.22, 4, turn * 0.3);
  ctx.fill();
  ctx.restore();
}

const PASS = [0.55, 1.25, 1.95] as const;
const LIT = 2.6;
const CLEAR = 3.3;
const GULLS = 3.95;
const CALL = 4.7;
const debut: BuddyModule['hatch'] = {
  seconds: 5.8,
  assets: ['flyA', 'flyB', 'beamR', 'beamL'].map((n) => `buddy/${ID}_${n}`),
  build(s) {
    const { ctx } = s;
    const room = roomOf(s);
    const { half, top, low } = room;
    const water = (a: string, b: string, c: string): CanvasGradient => {
      const g = ctx.createLinearGradient(0, -30, 0, low);
      g.addColorStop(0, a);
      g.addColorStop(0.45, b);
      g.addColorStop(1, c);
      return g;
    };
    const night = [water('#2C6880', '#143A54', '#06101E'), water('#3C8CA0', '#184A64', '#06101E'), water('#5CBCC8', '#1E5C78', '#081828')];
    const day = [water('#FFC09C', '#5C7CC8', '#1C3C8C'), water('#8CD8E4', '#3C8CC8', '#1C4490'), water('#B8F4F0', '#40A4CC', '#1C509C')];
    const own2 = lamp();
    let now = 0;
    /** Before it is lit for good: each pass of the light, 0 to 1, or -1 between them. */
    const pass = (): number => {
      for (const q of PASS) if (now >= q && now < q + 0.6) return (now - q) / 0.6;
      return -1;
    };
    const clear = (t: number): number => easeInOut(span(t, CLEAR, CLEAR + 0.9));
    const act: BuddyModule = acting(module, (t, set) => {
      alive(t, set, own2);
      const on = span(now, LIT, LIT + 0.16);
      if (on > 0) shineRound(own2, (now - LIT) * (4.6 - 2.2 * span(now, CLEAR, 5)), (0.6 + 0.65 * (1 - span(now, 5.1, 5.7))) * easeOutBack(on, 2));
      else size(own2.right, 0), size(own2.left, 0);
      const p = easeInOut(span(now, GULLS, GULLS + 0.62));
      if (p > 0) {
        fly(own2, half + 20 + (-36 - half - 20) * p, -150 + 34 * p - 12 * Math.sin(p * Math.PI), t, p < 1 ? 1 : 0);
        // the other one falls out of the sky rather than lands
        const q = span(now, GULLS + 0.16, GULLS + 0.6);
        const land = now > GULLS + 0.6 ? jolt(now, GULLS + 0.6, 0.35, 2) : 0;
        set('gull', -70 * (1 - q), -90 * (1 - q * q), 0.7 * (1 - q));
        size(own2.gull, (q > 0 ? 1 : 0) * (1 + 0.16 * land), (q > 0 ? 1 : 0) * (1 - 0.24 * land));
      } else {
        size(own2.up, 0);
        size(own2.down, 0);
        size(own2.gull, 0);
      }
      const ring = now > CALL ? jolt(now, CALL, 0.8, 4) : now > LIT ? 0.6 * jolt(now, LIT, 0.7, 3) : 0;
      set('bell', 0, 0, 0.8 * ring);
      set('hat', 0, -3 * jolt(now, LIT, 0.3, 1) * (now > LIT ? 1 : 0), 0);
    }, Object.fromEntries((Object.keys(module.poses) as Pose[]).map((p) => [p, { ...module.poses[p], ...rowsOf(own2) }])));
    delete act.trick;
    const swell = (x: number, n: number, t: number, wild: number): number =>
      [-22, -7, 11][n]! + (1.6 + n + 4.4 * wild) * Math.sin(x * (0.05 - 0.007 * n) + t * (1.4 + 0.4 * n + wild) + 2 * n) + (0.8 + 2.4 * wild) * Math.sin(x * 0.12 - t * 2.4 + n);

    return play(s, {
      seconds: 5.8,
      moments: [1.5, 2.95, 5.6],
      glow: '#3C8CA8',
      colours: ['#FFE28A', '#8CF0FF', '#FFFFFF', '#5CC8E0'],
      cues: [
        [0.04, (h) => h.stage.sound('radiantHush')],
        ...PASS.map((q) => [q + 0.1, (h: Hatch) => h.stage.sound('radiantChime')] as const),
        [2.2, (h) => (h.stage.sound('introRise'), h.stage.buzz([8, 30, 12]))],
        [LIT, (h) => {
          h.stage.sound('skinLegendary');
          h.stage.buzz([24, 30, 30]);
          h.burst('ring', 1, 52, -98, 0, 0, 90, 0.55, 0);
          h.burst('spark', 26, 52, -98, 190, 90, 6, 1.1, 0, 14);
        }],
        [LIT + 0.12, (h) => (h.stage.sound('introImpact'), h.burst('spark', 16, 0, -14, 130, 130, 5, 1, 1, 120))],
        [CLEAR, (h) => h.burst('spark', 12, 0, -120, 160, 20, 4.5, 1.2, 2, 160)],
        [GULLS + 0.6, (h) => (h.stage.sound('buddyHatch'), h.stage.buzz(12), h.burst('dust', 6, -28, -76, 60, 20, 6, 0.5, 2, 16))],
        [CALL, (h) => (h.stage.sound('buddyCall'), h.stage.buzz([14, 40, 14]), h.burst('ring', 1, 56, -24, 0, 0, 60, 0.5, 0), h.burst('spark', 20, 0, -100, 140, 70, 5, 1.2, 0, 120))],
      ],
      draw: staged(s, { from: CLEAR - 0.1, to: CLEAR + 0.8, zoom: 1.28, tall: 142, wide: 76, dx: -4 }, storm(s, clear), (h, t) => {
        now = t;
        const was = ctx.globalAlpha;
        const c = clear(t);
        const wild = 1 - c;
        const wave = (n: number): void => {
          for (let k = 0; k < (c > 0 ? 2 : 1); k++) {
            ctx.globalAlpha = was * span(t, 0, 0.3) * (k ? c : 1);
            ctx.fillStyle = (k ? day : night)[n]!;
            ctx.beginPath();
            ctx.moveTo(-half - 20, low + 80);
            for (let i = 0; i <= 20; i++) {
              const x = -half - 20 + ((2 * half + 40) * i) / 20;
              ctx.lineTo(x, swell(x, n, t, wild));
            }
            ctx.lineTo(half + 20, low + 80);
            ctx.fill();
          }
          ctx.strokeStyle = '#E8FCFF';
          ctx.lineWidth = 1.4 + 0.4 * n;
          ctx.globalAlpha = was * (0.35 + 0.3 * wild);
          ctx.beginPath();
          for (let i = 0; i <= 20; i++) {
            const x = -half - 20 + ((2 * half + 40) * i) / 20;
            if (i) ctx.lineTo(x, swell(x, n, t, wild));
            else ctx.moveTo(x, swell(x, n, t, wild));
          }
          ctx.stroke();
          ctx.fillStyle = c > 0.5 ? '#FFF2C8' : '#A8E8F4';
          for (let i = 0; i < 8; i++) {
            const x = -half + 2 * half * ((chance(i, 151 + n) + t * 0.02) % 1);
            ctx.globalAlpha = was * 0.8 * Math.max(0, Math.sin(t * 2.1 + i * 1.7 + n)) ** 2;
            ctx.beginPath();
            ctx.ellipse(x, swell(x, n, t, wild) + 7 + 20 * chance(i, 154) * (n === 2 ? 2 : 0.4), 7 + 3 * n, 0.9, 0, 0, TAU);
            ctx.fill();
          }
          ctx.globalAlpha = was;
        };
        wave(0);
        // the rock he stands on
        const rock = (y: number, wide: number, tall: number, colour: string): void => {
          ctx.fillStyle = colour;
          ctx.beginPath();
          ctx.moveTo(-wide, y + 34);
          for (let i = 0; i <= 8; i++) ctx.lineTo(-wide + (2 * wide * i) / 8, y + (i % 8 ? -tall * (0.72 + 0.28 * chance(i, 161)) : tall));
          ctx.lineTo(wide, y + 34);
          ctx.fill();
        };
        const lit = Math.max(span(t, LIT, LIT + 0.2), 0);
        rock(-5, 84, 14, '#1A3448');
        ctx.globalAlpha = was * lit;
        rock(-5, 84, 14, '#4C6C84');
        ctx.globalAlpha = was;
        // out in the dark something turns a light on you: one pass, another, and each time a little more of him is there
        const q = pass();
        const cheer = span(t, CALL, CALL + 0.16);
        const hop = 6 * Math.sin(span(t, CALL, CALL + 0.36) * Math.PI);
        const calm = span(t, 5.4, 5.66);
        const x = -2;
        const y = -17;
        const wink = t > LIT - 0.02 && t < LIT + 0.2;
        const him = (): void => h.buddy(act, x, y - hop, calm > 0 ? 'idle' : cheer > 0 ? 'cheer' : wink ? 'blink' : 'idle', calm > 0 ? 'cheer' : 'idle', calm > 0 ? easeInOut(calm) : cheer > 0 ? easeOutBack(cheer, 1.3) : 1, t, 1);
        if (lit > 0) h.shine(0, -56, 96, 0.55 * lit * (1 - 0.6 * c), 3);
        const seen = q >= 0 ? Math.sin(q * Math.PI) ** 1.4 : 0;
        const a0 = Math.max(lit, seen * 0.55);
        if (a0 > 0.01) {
          ctx.globalAlpha = was * a0;
          him();
          ctx.globalAlpha = was;
        }
        if (lit < 1) {
          // where the lamp is: a spark that waits, and the arm of light as it comes round
          const sx = x + 0.98 * LAMP[0];
          const sy = y + 0.98 * LAMP[1];
          const wait = 0.5 + 0.2 * Math.sin(t * 9) + 0.6 * easeInOut(span(t, 2.1, LIT));
          h.shine(sx, sy, 16 + 30 * easeInOut(span(t, 2.05, LIT)), wait * span(t, 0.1, 0.4) * (1 - lit), 0);
          h.shine(sx, sy, 7, span(t, 0.1, 0.4) * (1 - lit), 2);
          if (q >= 0) {
            const a = Math.PI * (0.08 + 0.84 * q);
            const c0 = Math.cos(a);
            const big = 1.35 + 0.6 * Math.sin(a);
            put(h, `buddy/${ID}_beam${c0 > 0 ? 'R' : 'L'}`, sx, sy, LAMP[0], LAMP[1], 0.22 * Math.sin(a) * (c0 > 0 ? 1 : -1), big * (0.25 + Math.abs(c0)), big * (1 + Math.sin(a)), Math.min(1, 1.6 * Math.sin(q * Math.PI)));
            h.shine(sx, sy, 90 * Math.sin(a) ** 4, 0.8 * Math.sin(a) ** 4, 0);
          }
        }
        wave(1);
        // the sea breaks on his rock while it storms
        for (let i = 0; i < 12; i++) {
          const p = (t * 0.75 + chance(i, 162)) % 1;
          ctx.globalAlpha = was * Math.sin(p * Math.PI) * wild * 0.85;
          ctx.fillStyle = i % 2 ? '#D8F8FF' : '#8CD8E8';
          ctx.beginPath();
          ctx.arc((i % 2 ? 1 : -1) * (54 + 34 * chance(i, 163) + 14 * p), -4 - 44 * p * (1 - 0.6 * p) * (0.6 + chance(i, 164)), 1.4 + 2 * chance(i, 165), 0, TAU);
          ctx.fill();
        }
        // and the rain
        ctx.strokeStyle = '#A8D4E8';
        ctx.lineWidth = 0.9;
        ctx.globalAlpha = was * 0.42 * wild * span(t, 0.05, 0.4);
        ctx.beginPath();
        for (let i = 0; i < 46; i++) {
          const p = (t * (1.7 + 0.7 * chance(i, 166)) + chance(i, 167)) % 1;
          const rx = -half + 2 * half * chance(i, 168) - 26 * p + 20;
          const ry = top + (low - top) * p;
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - 2.4, ry + 11);
        }
        ctx.stroke();
        ctx.globalAlpha = was;
        wave(2);
        s.light(0.34 * (t >= LIT ? 1 - span(t, LIT, LIT + 0.28) : 0));
      }),
    });
  },
};
module.hatch = debut;

const skin: BuddySkin = {
  id: ID,
  buddy: 'barnaby',
  name: 'Lighthouse Keeper',
  blurb: 'No ship was ever lost while he was wearing his hat.',
  rarity: 'LEGENDARY',
  module,
  strike,
  debut,
};
export default skin;
