/** Gingerbread Cottage: Mossy, baked. The roof is iced, the lamp is lit, and it always snows a little round him. */
import {
  acting, at, B, breath, chance, clamp, easeInOut, easeOutBack, easeOutCubic, FOLDED, habit, hold, jolt, partsOf, play, put, row, size, smooth, span, starPath,
  TAU, type Hatch, type Row,
} from './_kitB';
import { roomOf, staged, village } from './_roomsB';
import type { BuddyModule, Pose, SetPart } from '../types';
import type { BuddySkin } from './types';

const ID = 'gingermoss';
const FLAKES = ['flakeA', 'flakeB'] as const;
const HEARTS = ['heartA', 'heartB'] as const;

/** What changes its size while he lives. */
interface Baked { flakes: Row[]; hearts: Row[]; roof: Row; house: Row; chimney: Row; drift: Row; cane: Row; rest: Row; tail: Row; scarf: Row }
const baked = (): Baked => ({ flakes: FLAKES.map(() => row(0)), hearts: HEARTS.map(() => row(0)), roof: row(), house: row(), chimney: row(), drift: row(), cane: row(), rest: row(), tail: row(), scarf: row() });
const rowsOf = (s: Baked) => ({
  flakeA: s.flakes[0]!, flakeB: s.flakes[1]!, heartA: s.hearts[0]!, heartB: s.hearts[1]!, bodyLid: s.roof, bodyShell: s.house, chimney: s.chimney, drift: s.drift, cane: s.cane, body: s.rest, tail: s.tail, scarf: s.scarf,
});
const own = baked();
/** How far he draws head and eyes into the house. */
const IN = { head: [-34, 6, 0], neckL: [-34, 30, -0.2], neckR: [-46, 32, -0.4] } as const;
const FACE = ['head', 'neckL', 'neckR'] as const;
/** The mouth of the chimney. */
const SMOKE = [-33, -92] as const;

function alive(t: number, set: SetPart, s: Baked): void {
  const b = breath(t, 3.2);
  set('aura', 1.1 * breath(t - 0.4, 6.4), 0, 0);
  size(s.house, 1 - 0.005 * b, 1 + 0.01 * b);
  size(s.roof, 1, 1 + 0.008 * breath(t - 0.5, 3.2));
  set('bodyLid', 0, -0.5 * b, 0.007 * breath(t - 0.5, 3.2));
  set('head', 0, 0.9 * breath(t - 0.7, 3.2), 0.014 * breath(t - 1, 6.4));
  set('neckL', 0, 0.9 * breath(t - 0.7, 3.2), 0.05 * breath(t - 0.9, 3.2));
  set('neckR', 0, 0.9 * breath(t - 0.7, 3.2), 0.05 * breath(t - 1.5, 3.2));
  set('scarf', 0, 0, 0.02 * breath(t - 1.1, 3.2));
  size(s.scarf, 1, 1 + 0.018 * breath(t - 1.3, 3.2));
  set('tail', 0, 0, 0.02 * breath(t - 1.2, 3.2));
  set('cane', 0, 0, 0.03 * breath(t - 1.5, 3.2));
  // two flakes at a time, never the same way down
  for (let i = 0; i < 2; i++) {
    const long = 3.7 + 0.8 * i;
    const u = t / long + 0.5 * i;
    const n = Math.floor(u);
    const p = u - n;
    const x = -66 + 118 * chance(n, 3 + i);
    at(s.flakes[i]!, x + 7 * Math.sin(p * 7 + n), 60 - 122 + 104 * p, 2.4 * p * (n % 2 ? 1 : -1));
    size(s.flakes[i]!, (0.65 + 0.35 * chance(n, 7 + i)) * Math.sin(p * Math.PI) ** 0.5);
  }
  // what comes out of the chimney is not smoke
  const v = (t / 4.6) % 1;
  const e = clamp(v / 0.5, 0, 1);
  at(s.hearts[0]!, SMOKE[0] + 5 * Math.sin(e * 7), 60 + SMOKE[1] - 24 * e, 0.3 * Math.sin(e * 8));
  size(s.hearts[0]!, 0.78 * Math.sin(e * Math.PI) ** 0.6);
  size(s.hearts[1]!, 0);
}

/** The roof lifts like the lid of a pot, hearts and flakes come out, and it shuts again. k runs 0 to 1. */
function lid(k: number, set: SetPart, s: Baked): void {
  const down = Math.sin(clamp(k / 0.2, 0, 1) * Math.PI);
  const p = clamp((k - 0.16) / 0.6, 0, 1);
  const up = Math.sin(p * Math.PI) ** 0.8;
  const land = k > 0.76 ? jolt(k, 0.76, 0.24, 2) : 0;
  size(s.house, 1 + 0.06 * down - 0.02 * up + 0.05 * land, 1 - 0.1 * down + 0.05 * up - 0.07 * land);
  set('bodyLid', -4 * up, -21 * up + 3 * land, -0.3 * up);
  set('chimney', -2 * up, -7 * up, -0.14 * up);
  const away = up;
  set('neckL', 0, -4 * away, -0.24 * away);
  set('neckR', 0, -5 * away, 0.2 * away);
  set('head', 0, -2 * away, -0.06 * away);
  set('cane', 0, -7 * up, TAU * easeInOut(clamp((k - 0.12) / 0.74, 0, 1)));
  set('tail', 0, -2 * up, 0);
  size(s.drift, 1 + 0.05 * land, 1 + 0.3 * Math.max(0, land));
  for (let i = 0; i < 4; i++) {
    const r = i < 2 ? s.hearts[i]! : s.flakes[i - 2]!;
    const e = clamp((k - 0.22 - 0.03 * i) / 0.72, 0, 1);
    const a = -Math.PI * [0.36, 0.66, 0.22, 0.82][i]!;
    const far = 74 * easeOutCubic(e);
    at(r, -14 + Math.cos(a) * far, 60 - 58 + Math.sin(a) * far + 24 * e * e, (i % 2 ? -1 : 1) * 2.4 * e);
    size(r, 1.45 * Math.sin(e * Math.PI) ** 0.55);
  }
}

const kit = { ...rowsOf(own), lidL: FOLDED, lidR: FOLDED, grin: FOLDED } as const;
const module: BuddyModule = {
  id: ID,
  pack: `buddy-${ID}`,
  size: 0.96,
  parts: partsOf(B, ID, [
    ['aura', null, 'aura'], ['tail', 'aura'], ['body', 'aura'], ['neckL', 'body'], ['neckR', 'body'], ['lidL', 'neckL'], ['lidR', 'neckR'], ['head', 'body'], ['grin', 'head'], ['scarf', 'body'],
    ['heartA', null], ['heartB', null], ['bodyShell', 'aura'], ['bodyLid', 'bodyShell'], ['chimney', 'bodyLid'], ['cane', 'tail'], ['drift', 'aura'], ...FLAKES.map((n) => [n, null] as const),
  ]),
  poses: {
    idle: kit,
    blink: { ...kit, lidL: [0, 0, 0], lidR: [0, 0, 0] },
    windup: {
      ...kit, aura: [-8, 0, 0], bodyShell: [-5, -2, -0.26], bodyLid: [-1, -1, -0.05], lidL: [0, 0, 0, 1, 0.3], lidR: [0, 0, 0, 1, 0.3], head: [-3, 3, 0],
      neckL: [-3, 4, -0.3], neckR: [-3, 4, -0.3], tail: [-2, 0, -0.12], cane: [0, 0, -0.14],
    },
    hit: {
      ...kit, aura: [6, 0, 0], bodyShell: [7, -8, 0.8], bodyLid: [1, 1, 0.04, 1.03, 0.95], head: [-14, 10, 0.16], neckL: [-18, 34, 0.1], neckR: [-24, 36, 0.2], scarf: [-6, 4, 0.1],
      tail: [2, 0, 0.12], cane: [0, 0, 0.16], drift: [2, 0, 0.03, 1.06, 0.92],
    },
    cheer: {
      ...kit, bodyShell: [0, -2, -0.05], bodyLid: [-1, -7, -0.1], chimney: [0, -2, -0.05], neckL: [0, -5, -0.08], neckR: [1, -6, 0.12], head: [0, -3, -0.06], grin: [0, 0, 0], scarf: [0, -1, -0.04],
      tail: [0, -6, 0.06], cane: [0, -10, 0.16], drift: [0, 0, 0, 1.03, 1.06],
    },
  },
  tip: [76, -56],
  live(t, set) {
    alive(t, set, own);
    // somebody is baking: the roof is lifted a little, twice, to let the smell out
    const p = habit(t, 8.6, 1.8, 0.5);
    if (p >= 0) {
      const q = Math.abs(Math.sin(p * TAU)) * hold(p, 0.1);
      set('bodyLid', -0.8 * q, -4.6 * q, -0.06 * q);
      set('chimney', 0, -1.4 * Math.abs(Math.sin(p * TAU - 0.5)), 0);
      const k = hold(p, 0.2);
      set('neckL', 0, -1 * k, -0.22 * k);
      set('neckR', 0, -1 * k, -0.26 * k);
      return;
    }
    const e = habit(t, 5.3, 1.5, 0.2);
    if (e >= 0) set(Math.floor(t / 5.3) % 2 ? 'neckL' : 'neckR', 0, 1.5 * hold(e, 0.25), 0.2 * hold(e, 0.25) * (Math.floor(t / 5.3) % 2 ? -1 : 1));
    // he plants the cane anew
    const c = habit(t, 6.7, 0.9, 0.65);
    if (c >= 0) set('cane', 0, -7 * Math.sin(c * Math.PI) ** 2, 0.09 * Math.sin(c * TAU));
  },
  trick(t, set) {
    lid(clamp(t / 0.8, 0, 1), set, own);
  },
  hatch: undefined as never,
};

const SWEET = ['#F0283C', '#3CD868', '#FFC83C', '#54B4FF', '#F47CEC'] as const;

/** The house comes down: a round mint bursts, and it rains sweets and sugar. */
function strike(ctx: CanvasRenderingContext2D, x: number, y: number, age: number, r: number): void {
  if (age < 0 || age > 0.68) return;
  const was = ctx.globalAlpha;
  ctx.save();
  ctx.translate(x, y);
  const open = easeOutBack(clamp(age / 0.17, 0, 1), 1.6);
  const gone = smooth((age - 0.2) / 0.3);
  // the mint in eight pieces that come apart
  if (gone < 1) for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.9 * age;
    const out = r * 0.7 * gone;
    ctx.save();
    ctx.translate(Math.cos(a + 0.39) * out, Math.sin(a + 0.39) * out);
    ctx.rotate(a + gone * (i % 2 ? 0.8 : -0.8));
    ctx.globalAlpha = was * (1 - gone);
    const q = r * 0.62 * open * (1 - 0.3 * gone);
    ctx.fillStyle = i % 2 ? '#FFFDFA' : '#F0283C';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(q * 0.62, -q * 0.16, q, 0);
    ctx.arc(0, 0, q, 0, TAU / 8);
    ctx.quadraticCurveTo(q * 0.55, q * 0.28, 0, 0);
    ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = was * (1 - clamp(age / 0.4, 0, 1));
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = r * 0.16 * (1 - clamp(age / 0.4, 0, 1)) + 0.5;
  ctx.beginPath();
  ctx.arc(0, 0, r * (0.4 + 0.75 * easeOutCubic(clamp(age / 0.4, 0, 1))), 0, TAU);
  ctx.stroke();
  // gumdrops
  for (let i = 0; i < 11; i++) {
    const p = clamp((age - 0.06 * chance(i, 171)) / 0.6, 0, 1);
    if (p <= 0 || p >= 1) continue;
    const a = (i / 11) * TAU + 0.3;
    const far = r * (0.35 + (0.7 + 0.35 * chance(i, 172)) * easeOutCubic(p));
    const q = r * (0.1 + 0.05 * chance(i, 173)) * Math.min(1, p * 9) * (1 - smooth((p - 0.7) / 0.3));
    ctx.save();
    ctx.translate(Math.cos(a) * far, Math.sin(a) * far - r * 0.5 * p + r * 1.1 * p * p);
    ctx.rotate((i % 2 ? 5 : -5) * p + i);
    ctx.globalAlpha = was;
    ctx.fillStyle = SWEET[i % 5]!;
    ctx.beginPath();
    ctx.moveTo(-q, q * 0.7);
    ctx.bezierCurveTo(-q * 0.9, -q * 1.5, q * 0.9, -q * 1.5, q, q * 0.7);
    ctx.quadraticCurveTo(0, q * 1.05, -q, q * 0.7);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.globalAlpha = was * 0.75;
    ctx.beginPath();
    ctx.ellipse(-q * 0.3, -q * 0.3, q * 0.18, q * 0.34, 0.4, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  for (let i = 0; i < 12; i++) {
    const p = clamp((age - 0.08 - 0.008 * i) / 0.5, 0, 1);
    if (p <= 0 || p >= 1) continue;
    const a = TAU * chance(i, 174);
    const far = r * (0.5 + 0.8 * chance(i, 175)) * easeOutCubic(p);
    ctx.globalAlpha = was * Math.sin(p * Math.PI);
    ctx.fillStyle = '#FFFFFF';
    starPath(ctx, Math.cos(a) * far, Math.sin(a) * far, r * (0.07 + 0.06 * chance(i, 176)), 0.3, 6, p * 2);
    ctx.fill();
  }
  ctx.restore();
}

const DRIFT = 0.45;
const HOUSE = 1.05;
const ROOF = 1.75;
const FLUE = 2.2;
const LAMP = 2.55;
const OUT = 3.05;
const CANE = 3.85;
const CALL = 4.35;
const debut: BuddyModule['hatch'] = {
  seconds: 5.5,
  assets: [...FLAKES, ...HEARTS].map((n) => `buddy/${ID}_${n}`),
  build(s) {
    const { ctx } = s;
    const { half, top, low } = roomOf(s);
    const own2 = baked();
    let now = 0;
    const act: BuddyModule = acting(module, (t, set) => {
      alive(t, set, own2);
      if (now < OUT) size(own2.hearts[0]!, 0);
      for (const q of own2.flakes) size(q, 0); // the scene has its own snow
      // it is put together as one puts such a house together: sugar, walls, roof, chimney
      const pop = (r: Row, from: number, sx = 0.5): number => {
        const u = span(now, from, from + 0.3);
        const e = easeOutBack(u, 2);
        size(r, u > 0 ? r[3] * (sx + (1 - sx) * e) : 0, u > 0 ? r[4] * Math.max(0.02, e) : 0);
        return u;
      };
      own2.drift[3] = own2.drift[4] = own2.chimney[3] = own2.chimney[4] = 1;
      pop(own2.drift, DRIFT, 0.4);
      pop(own2.house, HOUSE, 0.7);
      const fall = span(now, ROOF - 0.34, ROOF);
      const land = now >= ROOF ? jolt(now, ROOF, 0.4, 2) : 0;
      size(own2.roof, fall > 0 ? 1 + 0.05 * land : 0, fall > 0 ? 1 - 0.13 * land : 0);
      set('bodyLid', 0, -130 * (1 - fall * fall), -0.35 * (1 - fall));
      size(own2.house, own2.house[3] * (1 + 0.05 * land), own2.house[4] * (1 - 0.07 * land));
      const fl = span(now, FLUE - 0.22, FLUE);
      size(own2.chimney, fl > 0 ? 1 : 0);
      set('chimney', 0, -90 * (1 - fl * fl), 1.2 * (1 - fl));
      const thud = now >= FLUE ? jolt(now, FLUE, 0.24, 2) : 0;
      set('bodyLid', 0, 1.6 * thud, 0);
      // then the lamp goes on, and the house turns out to have a face
      const out = span(now, OUT, OUT + 0.5);
      const come = easeOutBack(out, 1.3);
      const there = out > 0 ? 1 : 0;
      size(own2.rest, there * (0.55 + 0.45 * come), there * (0.8 + 0.2 * come));
      size(own2.tail, there * (0.3 + 0.7 * come));
      size(own2.scarf, there * (0.4 + 0.6 * come));
      set('scarf', -26 * (1 - come), 6 * (1 - come), 0);
      for (const n of FACE) set(n, IN[n][0] * (1 - come), IN[n][1] * (1 - come), IN[n][2] * (1 - come));
      const peep = hold(span(now, OUT - 0.14, OUT + 0.44), 0.3);
      set('bodyLid', 0, -9 * peep, -0.09 * peep);
      const shake = span(now, LAMP + 0.1, OUT) * (now < OUT ? 1 : 0);
      set('bodyShell', 0, 0, 0.03 * Math.sin(now * 46) * shake);
      const staff = span(now, CANE - 0.2, CANE);
      size(own2.cane, staff > 0 ? 1 : 0, Math.max(0.01, easeOutBack(staff, 1.8)) * (staff > 0 ? 1 : 0));
      set('cane', 0, 0, (1 - staff) * -2.4);
      const look = hold(span(now, OUT + 0.45, CALL - 0.1), 0.25);
      set('neckL', 0, -2 * look, -0.2 * look);
      set('neckR', 0, -2 * look, -0.24 * look);
    }, Object.fromEntries((Object.keys(module.poses) as Pose[]).map((p) => [p, { ...module.poses[p], ...rowsOf(own2) }])));
    delete act.trick;
    const FLOOR = -2;
    const snow = (from: number, to: number, t: number): void => {
      for (let i = from; i < to; i++) {
        const p = (t * (0.16 + 0.12 * chance(i, 181)) + chance(i, 182)) % 1;
        const x = -half + 2 * half * chance(i, 183) + 9 * Math.sin(t * 0.9 + i);
        const y = top + (low - top) * p;
        if (i % 9 === 0) put(h_!, `buddy/${ID}_flakeA`, x, y, 0, -60, t * 0.8 + i, 0.5 + 0.3 * chance(i, 184), undefined, 0.9);
        else {
          ctx.beginPath();
          ctx.arc(x, y, 0.8 + 1.5 * chance(i, 184), 0, TAU);
          ctx.fill();
        }
      }
    };
    let h_: Hatch | null = null;

    return play(s, {
      seconds: 5.5,
      moments: [1.5, 2.9, 5.3],
      glow: '#FFB06C',
      colours: ['#FFE27A', '#FFFFFF', '#C8763A', '#FF7C8C'],
      cues: [
        [0.05, (h) => h.stage.sound('radiantHush')],
        [DRIFT, (h) => (h.stage.sound('tick'), h.burst('dust', 6, 0, FLOOR - 4, 80, 20, 7, 0.6, 1, 70))],
        [HOUSE, (h) => (h.stage.sound('introRise'), h.stage.buzz(10), h.burst('chip', 8, -12, FLOOR - 6, 80, 60, 3.4, 0.7, 2, 40))],
        [ROOF, (h) => (h.stage.sound('introImpact'), h.stage.buzz([22, 20, 12]), h.burst('spark', 18, -12, -58, 150, 60, 5, 0.9, 1, 60), h.burst('dust', 8, -12, -48, 120, 20, 8, 0.6, 1, 60))],
        [FLUE, (h) => (h.stage.sound('mineHit'), h.stage.buzz(12), h.burst('spark', 8, -34, -72, 60, 50, 4, 0.7, 1, 12))],
        [LAMP, (h) => (h.stage.sound('radiantChime'), h.burst('spark', 14, -10, -34, 90, 60, 4.5, 1, 0, 40))],
        [LAMP + 0.14, (h) => (h.stage.sound('chestShake'), h.stage.buzz([8, 30, 8, 30, 8]))],
        [OUT, (h) => (h.stage.sound('buddyHatch'), h.stage.buzz(16), h.burst('spark', 18, 30, -50, 130, 70, 5, 0.9, 0, 40))],
        [CANE, (h) => (h.stage.sound('skinEpic'), h.stage.buzz(16), h.burst('ring', 1, -60, -50, 0, 0, 50, 0.45, 3), h.burst('spark', 12, -62, -54, 90, 70, 5, 0.9, 3, 20))],
        [CALL, (h) => (h.stage.sound('buddyCall'), h.burst('spark', 24, 0, -80, 140, 90, 5, 1.2, 0, 120))],
      ],
      draw: staged(s, { from: OUT + 0.3, to: OUT + 1.1, zoom: 1.32, tall: 122, wide: 88 }, village(s), (h, t) => {
        now = t;
        h_ = h;
        const was = ctx.globalAlpha;
        ctx.fillStyle = '#FFFFFF';
        ctx.globalAlpha = was * 0.75 * span(t, 0, 0.4);
        snow(0, 30, t);
        ctx.globalAlpha = was;
        const lampOn = span(t, LAMP, LAMP + 0.12) * (0.92 + 0.08 * Math.sin(t * 13));
        h.shade(-4, FLOOR + 2, 58 * easeOutCubic(span(t, DRIFT, HOUSE + 0.3)), 0);
        h.shine(-8, -46, 88, 0.55 * lampOn, 0);
        // the light of the window lies on the snow
        ctx.globalAlpha = was * 0.3 * lampOn;
        ctx.fillStyle = '#FFC45C';
        ctx.beginPath();
        ctx.ellipse(-4, 12, 78, 12, 0, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = was;
        const cheer = span(t, CALL, CALL + 0.16);
        const hop = 7 * Math.sin(span(t, CALL, CALL + 0.36) * Math.PI) + 5 * Math.sin(span(t, CALL + 0.4, CALL + 0.7) * Math.PI);
        const calm = span(t, 5.1, 5.35);
        const x = 14 * (1 - easeInOut(span(t, OUT, OUT + 0.5)));
        h.buddy(act, x, FLOOR - hop, calm > 0 ? 'idle' : cheer > 0 ? 'cheer' : 'idle', calm > 0 ? 'cheer' : 'idle', calm > 0 ? easeInOut(calm) : cheer > 0 ? easeOutBack(cheer, 1.3) : 1, t, 1);
        // what the house gives away when he is happy
        if (t > CALL) for (let i = 0; i < 12; i++) {
          const p = (t - CALL - 0.03 * i) / (0.5 + 0.28 * chance(i, 191));
          if (p <= 0 || p >= 1) continue;
          const a = -Math.PI * (0.12 + 0.76 * chance(i, 192));
          const far = 96 * easeOutCubic(p);
          put(h, `buddy/${ID}_heartA`, -12 + Math.cos(a) * far, -60 + Math.sin(a) * far + 46 * p * p, 0, -60, (i % 2 ? 3 : -3) * p, 0.7 + 0.4 * chance(i, 193), undefined, Math.sin(p * Math.PI) ** 0.5);
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.globalAlpha = was * 0.95 * span(t, 0, 0.4);
        snow(30, 48, t);
        ctx.globalAlpha = was;
        s.light(0.2 * (t >= ROOF ? 1 - span(t, ROOF, ROOF + 0.2) : 0));
      }),
    });
  },
};
module.hatch = debut;

const skin: BuddySkin = {
  id: ID,
  buddy: 'mossy',
  name: 'Gingerbread Cottage',
  blurb: 'Please do not nibble the house. Somebody lives in it.',
  rarity: 'EPIC',
  module,
  strike,
  debut,
};
export default skin;
