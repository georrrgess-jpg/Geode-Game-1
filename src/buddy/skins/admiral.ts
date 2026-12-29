/** Star Admiral: Barnaby with the night sky for a shell, a coat with epaulettes, and a ship that never leaves his side. */
import {
  acting, at, B, breath, chance, clamp, easeInOut, easeOutBack, easeOutCubic, FOLDED, habit, hold, jolt, partsOf, play, put, row, size, smooth, span, starPath,
  TAU, type Hatch, type Row,
} from './_kitB';
import { isles, roomOf, staged } from './_roomsB';
import type { BuddyModule, Pose, SetPart } from '../types';
import type { BuddySkin } from './types';

const ID = 'admiral';
const STARS = ['starA', 'starB', 'starC'] as const;

/** What changes its size while he lives. The ship is there twice: one sails before him, one behind. */
interface Fleet { near: Row; far: Row; stars: Row[]; flag: Row; fringe: Row }
const fleet = (): Fleet => ({ near: row(0), far: row(0), stars: STARS.map(() => row(0)), flag: row(), fringe: row() });
const rowsOf = (f: Fleet) => ({
  shipA: f.near, shipB: f.far, flag: f.flag, epaulette: f.fringe, ...Object.fromEntries(STARS.map((n, i) => [n, f.stars[i]!])),
});
const own = fleet();

/** The middle of her course: over the globe, a little to the back. */
const MID = -17;
const HIGH = -80;

/** The ship on its way round the globe: `a` is how far round, 0 right before it. She turns as a ship does, bow first. */
function sail(f: Fleet, a: number, t: number, wide = 1, up = 0): void {
  const near = Math.cos(a);
  const side = Math.sin(a);
  const x = MID + 46 * wide * side;
  const y = HIGH + 14 * near - up + 1.8 * Math.sin(t * 2.1);
  const big = 0.84 + 0.16 * near;
  const turn = Math.max(0.2, Math.abs(near) ** 0.55);
  const lean = (0.06 * Math.sin(t * 2.1 + 1) - 0.1 * side) * (near < 0 ? -1 : 1);
  size(f.near, 0);
  size(f.far, 0);
  const r = near >= 0 ? f.near : f.far;
  at(r, x, y + 60, lean);
  size(r, big * turn, big);
}
const ROUND = 7.6;

function alive(t: number, set: SetPart, f: Fleet): void {
  const b = breath(t, 3.1);
  const late = breath(t - 0.45, 3.1);
  set('body', 0, 0.9 * b, 0.007 * breath(t, 6.2));
  set('neck', 0, 0.4 * b, 0);
  set('head', 0.5 * late, 0.8 * b, 0.026 * breath(t - 0.3, 6.2));
  set('hat', 0, -0.4 * late, 0.012 * late);
  set('armR', 0, 0, 0.02 * b);
  set('anchor', 0, 0, 0.03 * late);
  set('flag', 0, 0, 0.03 * breath(t - 0.4, 2.3));
  // the cloth of the flag: longer and shorter as the wind has it
  size(f.flag, 1 + 0.06 * Math.sin(t * 3.7) + 0.03 * Math.sin(t * 6.1), 1 + 0.012 * Math.sin(t * 3.7 + 1));
  size(f.fringe, 1, 1 + 0.03 * late);
  // she leaves a star behind her now and then
  for (let i = 0; i < 3; i++) {
    const long = 1.9;
    const u = t / long + i / 3;
    const p = u % 1;
    const born = (Math.floor(u) - i / 3) * long;
    const a = (born / ROUND) * TAU;
    at(f.stars[i]!, MID + 46 * Math.sin(a), HIGH + 14 * Math.cos(a) + 60 + 6 + 14 * p * p, 1.6 * p);
    size(f.stars[i]!, 0.8 * Math.sin(Math.min(1, p * 1.5) * Math.PI) * (0.8 + 0.3 * Math.cos(a)));
  }
}

/** The salute: a stamp, hat off, and she goes round him at full sail with stars for cannon smoke. k runs 0 to 1. */
function salute(k: number, set: SetPart, f: Fleet, from: number, t: number): void {
  const stamp = jolt(k, 0.08, 0.4, 3);
  const up = hold(clamp((k - 0.08) / 0.84, 0, 1), 0.25);
  set('body', 0, 2.4 * stamp - 1.5 * up, -0.03 * up);
  set('head', 0, -2 * up, -0.1 * up);
  set('hat', -3 * up, -17 * up, -0.34 * up + 0.12 * Math.sin(k * 30) * up);
  set('armR', 0, 0, -0.16 * up);
  set('anchor', 0, -1 * up, -0.5 * up + 0.12 * stamp);
  size(f.fringe, 1 + 0.1 * stamp, 1 + 0.3 * stamp);
  size(f.flag, 1 + 0.16 * up, 1 + 0.05 * Math.sin(k * 22));
  set('flag', 0, 0, 0.1 * Math.sin(k * 26) * up);
  sail(f, from + TAU * easeInOut(clamp((k - 0.05) / 0.9, 0, 1)), t, 1 + 0.3 * up, 9 * up);
  for (let i = 0; i < 3; i++) {
    const p = clamp((k - 0.2 - 0.15 * i) / 0.5, 0, 1);
    at(f.stars[i]!, [-62, -8, 34][i]! + (i - 1) * 8 * p, 60 - [84, 118, 112][i]! - 7 * p, 1.4 * p);
    size(f.stars[i]!, 1.9 * Math.sin(p * Math.PI) ** 0.7);
  }
}

const kit = { ...rowsOf(own), lids: FOLDED, grin: FOLDED } as const;
const module: BuddyModule = {
  id: ID,
  pack: `buddy-${ID}`,
  size: 0.98,
  parts: partsOf(B, ID, [
    ['aura', null, 'aura'], ['shipB', null], ['flag', 'aura'], ['legB', null], ['legA', null], ['legC', null], ['body', 'aura'], ['shipA', null], ['neck', 'body'], ['head', 'neck'],
    ['lids', 'head'], ['grin', 'head'], ['hat', 'head'], ['armR', 'body'], ['anchor', 'armR'], ['hand', 'armR'], ['epaulette', 'body'],
    ...STARS.map((n) => [n, null] as const),
  ]),
  poses: {
    idle: kit,
    blink: { ...kit, lids: [0, 0, 0] },
    windup: {
      ...kit, aura: [-6, 0, 0], body: [-1, -2, -0.08], head: [-3, 1, 0.09], lids: [0, 0, 0, 1, 0.3], hat: [-1, -1, -0.06], armR: [-4, 0, 0.35], anchor: [0, 0, 0.8], legC: [0, 0, 0.05],
      flag: [0, 0, 0.1],
    },
    hit: {
      ...kit, aura: [6, 0, 0], body: [2, 1, 0.05], neck: [0, -1, 0], head: [-1, -3, -0.1], hat: [1, -4, 0.1], armR: [3, 0, -0.12], anchor: [0, 0, -1.12], flag: [-1, 0, -0.14],
      epaulette: [0, 0, 0.08, 1.04, 1.18],
    },
    cheer: {
      ...kit, aura: [0, -2, 0], body: [0, -2, -0.05], neck: [0, -2, -0.08], head: [0, -3, -0.06], grin: [0, 0, 0], hat: [-3, -15, -0.32], armR: [0, 0, -0.3], anchor: [0, 0, -0.6],
      flag: [0, 0, 0.06, 1.1, 1],
    },
  },
  tip: [74, -23],
  live(t, set) {
    alive(t, set, own);
    const a = (t / ROUND) * TAU;
    sail(own, a, t);
    // he follows her with his eyes when she passes before him, and every other time he lifts his hat to her
    const near = Math.max(0, Math.cos(a - 0.5)) ** 3;
    set('head', -1.2 * near, 0.5 * near, -0.075 * near);
    const h = habit(t + ROUND * 0.1, ROUND * 2, ROUND * 0.26);
    if (h >= 0) {
      const up = hold(h, 0.28);
      set('hat', -2 * up, -11 * up, -0.24 * up);
      set('armR', 0, 0, -0.08 * up);
      set('anchor', 0, 0, -0.18 * up);
    }
    // the globe is heavy: now and then he shifts his feet
    const s = habit(t, 9.1, 1.1, 0.6);
    if (s >= 0) {
      set('legC', 0, -2.4 * Math.max(0, Math.sin(s * TAU)), 0);
      set('legA', 0, -2.4 * Math.max(0, -Math.sin(s * TAU)), 0);
      set('body', 0, 0, 0.016 * Math.sin(s * TAU));
    }
  },
  trick(t, set) {
    // he starts from wherever she is
    salute(clamp(t / 0.8, 0, 1), set, own, 0.4, t);
  },
  hatch: undefined as never,
};

/** The anchor goes down: a crown of star water, and the rose of the winds over it. */
function strike(ctx: CanvasRenderingContext2D, x: number, y: number, age: number, r: number): void {
  if (age < 0 || age > 0.68) return;
  const was = ctx.globalAlpha;
  ctx.save();
  ctx.translate(x, y);
  const open = easeOutCubic(clamp(age / 0.22, 0, 1));
  const gone = smooth((age - 0.26) / 0.38);
  // the water: eleven tongues thrown up and out, falling back
  for (let pass = 0; pass < 2; pass++) {
    ctx.fillStyle = pass ? '#BDF4FF' : '#2A6CF0';
    for (let i = 0; i < 11; i++) {
      const a = -Math.PI * (0.02 + 0.096 * i);
      const long = r * (0.75 + 0.45 * chance(i, 61)) * open * (pass ? 0.72 : 1);
      const fall = r * 0.5 * gone * gone;
      const wide = r * 0.11 * (1 - gone) * (pass ? 0.5 : 1);
      const ex = Math.cos(a) * long;
      const ey = Math.sin(a) * long + fall;
      const nx = -Math.sin(a) * wide;
      const ny = Math.cos(a) * wide;
      ctx.globalAlpha = was * (1 - gone) * (pass ? 1 : 0.9);
      ctx.beginPath();
      ctx.moveTo(-nx, -ny + fall * 0.4);
      ctx.quadraticCurveTo(ex * 0.6 - nx, ey * 0.7 - ny, ex, ey);
      ctx.quadraticCurveTo(ex * 0.6 + nx, ey * 0.7 + ny, nx, ny + fall * 0.4);
      ctx.fill();
      if (pass) {
        ctx.beginPath();
        ctx.arc(ex * 1.12, ey * 1.12, r * 0.045 * (1 - gone), 0, TAU);
        ctx.fill();
      }
    }
  }
  // the rose: four long points, four short, and its ring
  const turn = -0.7 * (1 - open);
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = was * (1 - gone);
  ctx.strokeStyle = '#FFD25A';
  ctx.lineWidth = r * 0.035;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.56 * open, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = '#FFB42E';
  starPath(ctx, 0, 0, r * 0.6 * open, 0.26, 4, turn + Math.PI / 4);
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#FFC63E';
  starPath(ctx, 0, 0, r * 0.98 * open * (1 - 0.3 * gone), 0.17, 4, turn);
  ctx.fill();
  ctx.fillStyle = '#FFFBE6';
  starPath(ctx, 0, 0, r * 0.7 * open * (1 - 0.3 * gone), 0.15, 4, turn);
  ctx.fill();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 9; i++) {
    const p = clamp((age - 0.08 - 0.012 * i) / 0.46, 0, 1);
    if (p <= 0 || p >= 1) continue;
    const a = -Math.PI * chance(i, 62);
    const far = r * (0.6 + 0.8 * chance(i, 63)) * easeOutCubic(p);
    ctx.globalAlpha = was * Math.sin(p * Math.PI);
    ctx.fillStyle = i % 2 ? '#FFE9A0' : '#BDF4FF';
    starPath(ctx, Math.cos(a) * far, Math.sin(a) * far + r * 0.6 * p * p, r * (0.08 + 0.08 * chance(i, 64)), 0.26, 4, p * 2 + i);
    ctx.fill();
  }
  ctx.restore();
}

const RISE = 1.75;
const HEAD = 2.75;
const HAT = 3.5;
const GUNS = [4.12, 4.34, 4.56] as const;
const CALL = 4.75;
/** Where the shots go off: x, y, size, and colour. */
const SHOTS = [[-56, -132, 26, 0], [48, -142, 30, 1], [-4, -158, 34, 2]] as const;
const FIRE = ['#FFE28A', '#8CE8FF', '#FFFFFF'] as const;
const debut: BuddyModule['hatch'] = {
  seconds: 5.7,
  assets: ['shipA', 'hat', 'starA'].map((n) => `buddy/${ID}_${n}`),
  build(s) {
    const { ctx, w, h: high } = s;
    const k = Math.min(w / 184, (high * 0.94) / 178);
    const half = w / 2 / k + 2;
    const top = -(high * 0.5 + 72 * k) / k - 2;
    const low = (high * 0.5 - 72 * k) / k + 2;
    const sky = ctx.createLinearGradient(0, top, 0, low);
    sky.addColorStop(0, '#060A2A');
    sky.addColorStop(0.55, '#1C2F86');
    sky.addColorStop(0.8, '#5A68D0');
    sky.addColorStop(1, '#1A2470');
    const water = (a: string, b: string): CanvasGradient => {
      const g = ctx.createLinearGradient(0, -30, 0, low);
      g.addColorStop(0, a);
      g.addColorStop(0.5, b);
      g.addColorStop(1, '#070B34');
      return g;
    };
    const seas = [water('#4C78F0', '#22389C'), water('#58A8FF', '#2446B4'), water('#7CDCFF', '#2C5CD0')];
    const own2 = fleet();
    const room = roomOf(s);
    let now = 0;
    let round = 0;
    const hatRow = row(0);
    const neckRow = row(0);
    const act: BuddyModule = acting(module, (t, set) => {
      alive(t, set, own2);
      const home = now >= HEAD - 0.1;
      if (home) sail(own2, round, t);
      else size(own2.near, 0), size(own2.far, 0);
      if (now < HAT + 0.5) for (const q of own2.stars) size(q, 0);
      // the shell first, as an island; then the one who lives in it
      const out = easeOutBack(span(now, HEAD, HEAD + 0.4), 1.5);
      size(neckRow, now >= HEAD ? 0.45 + 0.55 * out : 0);
      set('neck', -7 * (1 - out), 0, 0.3 * (1 - out));
      const look = hold(span(now, HEAD + 0.36, HAT - 0.06), 0.25);
      set('head', -1 * look, 0, -0.13 * look);
      const down = now >= HAT ? jolt(now, HAT, 0.36, 2) : 0;
      set('head', 0, 4 * down, 0);
      size(hatRow, now >= HAT ? 1 + 0.1 * down : 0, now >= HAT ? 1 - 0.22 * down : 0);
      size(own2.fringe, 1, own2.fringe[4] + 0.3 * down);
      for (const g of GUNS) if (now >= g) set('anchor', 0, 0, 0.14 * jolt(now, g, 0.3, 2));
    }, Object.fromEntries((Object.keys(module.poses) as Pose[]).map((p) => {
      const parts = { ...module.poses[p], ...rowsOf(own2) };
      return [p, p === 'cheer' ? parts : { ...parts, hat: hatRow, neck: neckRow }];
    })));
    delete act.trick;
    /** The sea at x: `n` is which swell, 0 the farthest. */
    const swell = (x: number, n: number, t: number): number => [-26, -10, 9][n]! + (2.4 + 1.2 * n) * Math.sin(x * (0.05 - 0.007 * n) + t * (1.5 + 0.35 * n) + 2 * n) + 1.4 * Math.sin(x * 0.11 - t * 2.1 + n);

    return play(s, {
      seconds: 5.7,
      moments: [0.9, 2.8, 5.5],
      glow: '#5C8CFF',
      colours: ['#FFE28A', '#8CE8FF', '#5C9CFF', '#FFFFFF'],
      cues: [
        [0.05, (h) => h.stage.sound('radiantHush')],
        [0.7, (h) => h.stage.sound('radiantChime')],
        [RISE - 0.1, (h) => (h.stage.sound('introRise'), h.stage.buzz([10, 40, 14, 40, 18]))],
        [RISE + 0.25, (h) => (h.burst('spark', 14, -6, -16, 120, 110, 5, 0.9, 1, 90), h.burst('dust', 6, -6, -8, 90, 20, 8, 0.6, 3, 90))],
        [HEAD, (h) => (h.stage.sound('buddyHatch'), h.stage.buzz(16), h.burst('spark', 12, 40, -40, 100, 70, 4.5, 0.7, 1, 24))],
        [HAT, (h) => (h.stage.sound('skinEpic'), h.stage.buzz(20), h.burst('spark', 14, 50, -84, 110, 50, 5, 0.8, 0, 30))],
        ...GUNS.map((q, i) => [q, (h: Hatch) => {
          h.stage.sound(i === 2 ? 'introImpact' : 'mineHit');
          h.stage.buzz(18);
          const [x, y, r] = SHOTS[i]!;
          h.burst('ring', 1, x, y, 0, 0, r * 1.5, 0.5, i);
          h.burst('spark', 12, x, y, 120, 50, 5, 1.1, i, 10);
        }] as const),
        [CALL, (h) => (h.stage.sound('buddyCall'), h.burst('spark', 20, 0, -96, 140, 70, 5, 1.2, 0, 120))],
      ],
      draw: staged(s, { from: HAT + 0.1, to: HAT + 0.8, zoom: 1.32, tall: 124, wide: 74, dx: -5 }, () => {}, (h, t) => {
        now = t;
        const was = ctx.globalAlpha;
        const night = easeInOut(span(t, 0, 0.35));
        ctx.globalAlpha = was * 0.96 * night;
        ctx.fillStyle = sky;
        ctx.fillRect(-half, top, half * 2, low - top + 70);
        for (let i = 0; i < 44; i++) {
          const on = clamp(span(t, 0.1, 0.9) * 1.6 - chance(i, 71) * 0.6, 0, 1);
          ctx.globalAlpha = was * on * (0.55 + 0.4 * Math.sin(t * (1.4 + 2 * chance(i, 72)) + i));
          ctx.fillStyle = i % 4 ? '#E0EAFF' : '#FFE6B0';
          starPath(ctx, -half + 2 * half * chance(i, 74), top + (-30 - top) * chance(i, 75), (i % 7 === 0 ? 3 : 1.2) * (0.7 + 0.5 * chance(i, 73)), 0.28, 4);
          ctx.fill();
        }
        ctx.globalAlpha = was;
        const sea = easeOutCubic(span(t, 0.05, 0.6));
        // a full moon, low over the water
        const moon = easeOutCubic(span(t, 0.1, 1.1));
        const my = -92 - 14 * moon;
        h.shine(44, my, 62, 0.75 * moon, 0);
        ctx.globalAlpha = was * moon;
        ctx.fillStyle = '#FFF6D8';
        ctx.beginPath();
        ctx.arc(44, my, 15, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#F2DCA4';
        for (let i = 0; i < 5; i++) {
          ctx.beginPath();
          ctx.arc(44 + 17 * (chance(i, 91) - 0.5), my + 17 * (chance(i, 92) - 0.5), 1.4 + 2.2 * chance(i, 93), 0, TAU);
          ctx.fill();
        }
        ctx.globalAlpha = was;
        isles(ctx, room, t);
        const wave = (n: number): void => {
          ctx.globalAlpha = was * night;
          ctx.fillStyle = seas[n]!;
          const drop = 50 * (1 - sea);
          ctx.beginPath();
          ctx.moveTo(-half, low + 70);
          for (let i = 0; i <= 16; i++) {
            const x = -half + (2 * half * i) / 16;
            ctx.lineTo(x, swell(x, n, t) + drop);
          }
          ctx.lineTo(half, low + 70);
          ctx.fill();
          // light runs along the crests
          for (let i = 0; i < 7; i++) {
            const x = -half + 2 * half * ((chance(i, 76 + n) + t * 0.02 * (n + 1)) % 1);
            ctx.globalAlpha = was * night * Math.max(0, Math.sin(t * 2.3 + i * 1.9 + n)) ** 2;
            ctx.fillStyle = '#F2FCFF';
            starPath(ctx, x, swell(x, n, t) + drop + 3 + 5 * chance(i, 79), 2.6 + n, 0.2, 4);
            ctx.fill();
          }
          // and the moon lies in the water in pieces
          ctx.fillStyle = '#FFF2C4';
          for (let i = 0; i < 4; i++) {
            const y = 6 + 4.6 * i;
            ctx.globalAlpha = was * moon * (0.5 - 0.08 * i) * (0.7 + 0.3 * Math.sin(t * 3 + i * 2 + n));
            ctx.beginPath();
            ctx.ellipse(44 + 3 * Math.sin(t * 2 + i + n), swell(44, n, t) + drop + y, (15 - 2.6 * i) * (0.8 + 0.2 * Math.sin(t * 2.7 + i)), 0.9, 0, 0, TAU);
            ctx.fill();
          }
          ctx.globalAlpha = was;
        };
        // the smoke of the salute hangs in the sky as stars
        for (let i = 0; i < 3; i++) {
          const p = (t - GUNS[i]!) / 1.1;
          if (p <= 0 || p >= 1) continue;
          const [x, y, r] = SHOTS[i]!;
          h.shine(x, y, r * 1.3, 0.8 * (1 - p), i === 1 ? 1 : 0);
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = FIRE[i]!;
          for (let j = 0; j < 14; j++) {
            const a = (j / 14) * TAU + i;
            const far = r * (j % 2 ? 1 : 0.62) * easeOutCubic(p);
            ctx.globalAlpha = was * (1 - p) ** 0.8;
            starPath(ctx, x + Math.cos(a) * far, y + Math.sin(a) * far + 12 * p * p, (j % 2 ? 4.4 : 3.2) * (1 - 0.6 * p), 0.24, 4, a);
            ctx.fill();
          }
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = was;
        }
        wave(0);
        // the ship by herself: in from the left, along the swell, once round, and home to where she sails for good
        const alone = t < HEAD - 0.1;
        const come = span(t, 0.12, HEAD - 0.1);
        round = -1.15 + Math.max(0, t - HEAD + 0.1) * 1.05;
        if (alone && come > 0) {
          const q = 1 - (1 - come) ** 1.35;
          const x = -half - 24 + (half + 24 + MID + 46 * Math.sin(round)) * q + 40 * Math.sin(q * Math.PI);
          const ride = swell(x, 1, t);
          const lift = easeInOut(span(t, RISE - 0.1, HEAD - 0.1));
          const y = (ride - 4) * (1 - lift) + (HIGH + 14 * Math.cos(round) + 1.8 * Math.sin(t * 2.1)) * lift;
          const big = 1.2 - 0.3 * lift;
          h.shine(x, y - 12, 44, 0.45, 0);
          put(h, `buddy/${ID}_shipA`, x, y, 0, -60, 0.09 * Math.cos(x * 0.05 + t * 1.9) * (1 - 0.5 * lift) - 0.12 * lift * (1 - lift) * 4, big);
          for (let i = 0; i < 5; i++) {
            const p = (t * 0.9 + i / 5) % 1;
            put(h, `buddy/${ID}_starA`, x - 26 - 34 * p, y + 4 + 6 * Math.sin(p * 6 + i), 0, -60, p * 2, 0.6 * (1 - p), undefined, Math.sin(p * Math.PI) * come);
          }
        }
        const up = easeOutCubic(span(t, RISE, HEAD));
        if (up > 0) {
          const cheer = span(t, CALL, CALL + 0.16);
          const hop = 7 * Math.sin(span(t, CALL, CALL + 0.36) * Math.PI);
          const calm = span(t, 5.36, 5.62);
          const shake = 1.2 * Math.sin(t * 44) * (1 - up) * span(t, RISE, RISE + 0.1);
          const y = 100 * (1 - up) - 4 + 1.6 * Math.sin(t * 1.7) * up;
          h.shine(0, y - 50, 88, 0.5 * up, 2);
          const wink = t > HAT - 0.03 && t < HAT + 0.2;
          h.buddy(act, 4 + shake, y - hop, calm > 0 ? 'idle' : cheer > 0 ? 'cheer' : wink ? 'blink' : 'idle', calm > 0 ? 'cheer' : 'idle', calm > 0 ? easeInOut(calm) : cheer > 0 ? easeOutBack(cheer, 1.3) : 1, t, 0.98);
          // the sea runs off the globe
          for (let i = 0; i < 9; i++) {
            const p = (t * 1.5 + chance(i, 81)) % 1;
            const wet = up * (1 - span(t, HEAD, HEAD + 0.5));
            if (wet <= 0) break;
            ctx.globalAlpha = was * wet * Math.sin(p * Math.PI);
            ctx.fillStyle = '#C8F4FF';
            ctx.beginPath();
            const a = -Math.PI * (0.08 + 0.84 * chance(i, 82));
            ctx.ellipse(-4 + 44 * Math.cos(a), y - 34 + 34 * Math.sin(a) + 34 * p, 1.5, 4.5, 0, 0, TAU);
            ctx.fill();
          }
          ctx.globalAlpha = was;
          // his hat, thrown by nobody
          if (t > HAT - 0.55 && t < HAT) {
            const p = span(t, HAT - 0.55, HAT);
            put(h, `buddy/${ID}_hat`, 52, y - 78 + (top + 70) * (1 - p * p), 48, -78, -4.6 * (1 - p), 0.96);
          }
        }
        wave(1);
        // he stands on something, just under the water
        ctx.save();
        ctx.translate(0, 12 * span(t, RISE, HEAD));
        wave(2);
        ctx.restore();
        s.light(0.22 * GUNS.reduce((n, g) => n + (t >= g ? 1 - span(t, g, g + 0.16) : 0), 0));
      }),
    });
  },
};
module.hatch = debut;

const skin: BuddySkin = {
  id: ID,
  buddy: 'barnaby',
  name: 'Star Admiral',
  blurb: 'One ship, one hat, and every star on his back by name.',
  rarity: 'EPIC',
  module,
  strike,
  debut,
};
export default skin;
