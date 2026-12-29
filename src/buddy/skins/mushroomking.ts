/** Mushroom King: Mossy, whose house is a toadstool with a crown on it, in a cloak of moss that is still growing. */
import {
  acting, at, B, breath, chance, clamp, easeInOut, easeOutBack, easeOutCubic, FOLDED, habit, hold, jolt, partsOf, play, put, row, size, smooth, span, starPath,
  TAU, type Hatch, type Row,
} from './_kitB';
import type { BuddyModule, Pose, SetPart } from '../types';
import type { BuddySkin } from './types';

const ID = 'mushroomking';
const SPORES = ['sporeA', 'sporeB', 'sporeC', 'sporeD', 'sporeE'] as const;

/** What changes its size while he lives: the cap is soft, and spores come and go. */
interface Soft { spores: Row[]; cap: Row; shell: Row; cloak: Row; sceptre: Row; crown: Row; rest: Row; tail: Row }
const soft = (): Soft => ({ spores: SPORES.map(() => row(0)), cap: row(), shell: row(), cloak: row(), sceptre: row(), crown: row(), rest: row(), tail: row() });
const rowsOf = (s: Soft) => ({
  ...Object.fromEntries(SPORES.map((n, i) => [n, s.spores[i]!])), bodyLid: s.cap, bodyShell: s.shell, cloak: s.cloak, cloakB: s.cloak, sceptre: s.sceptre, crown: s.crown, body: s.rest, tail: s.tail,
});
const own = soft();
/** How far he draws head and eyes into the house. */
const IN = { head: [-34, 6, 0], neckL: [-34, 30, -0.2], neckR: [-46, 32, -0.4] } as const;
const FACE = ['head', 'neckL', 'neckR'] as const;

/** The cap gives like jelly: wider when it is lower, and never by itself at rest for long. */
function squash(s: Soft, k: number): void {
  size(s.cap, 1 + 0.6 * k, 1 - k);
}

function alive(t: number, set: SetPart, s: Soft): void {
  const b = breath(t, 3.2);
  set('aura', 1.1 * breath(t - 0.4, 6.4), 0, 0);
  size(s.shell, 1 - 0.006 * b, 1 + 0.012 * b);
  set('bodyLid', 0, -0.4 * b, 0.014 * breath(t - 0.5, 3.2));
  squash(s, 0.022 * breath(t - 0.7, 3.2));
  set('crown', 0, 0, 0.04 * breath(t - 1.2, 3.2));
  size(s.cloak, 1 + 0.012 * breath(t - 0.6, 3.2), 1 + 0.02 * breath(t - 0.2, 3.2));
  set('collar', 0, -0.5 * breath(t - 0.4, 3.2), 0);
  set('head', 0, 0.9 * breath(t - 0.7, 3.2), 0.012 * breath(t - 1, 6.4));
  set('neckL', 0, 0.9 * breath(t - 0.7, 3.2), 0.05 * breath(t - 0.9, 3.2));
  set('neckR', 0, 0.9 * breath(t - 0.7, 3.2), 0.05 * breath(t - 1.5, 3.2));
  set('tail', 0, 0, 0.02 * breath(t - 1.2, 3.2));
  set('sceptre', 0, 0, 0.03 * breath(t - 1.5, 3.2));
  // out from under the cap, out and up, each a little firefly
  for (let i = 0; i < 5; i++) {
    const long = 3.1 + 0.45 * i;
    const n = Math.floor(t / long + 0.23 * i);
    const p = t / long + 0.23 * i - n;
    const side = (i + n) % 2 ? 1 : -1;
    const x = -17 + side * (40 + 8 * chance(n, i)) * (0.86 + 0.3 * easeOutCubic(p));
    at(s.spores[i]!, x + 4 * Math.sin(p * 8 + i), 60 - 50 - 52 * p * p - 14 * p, 0.3 * Math.sin(p * 9 + i));
    size(s.spores[i]!, Math.sin(p * Math.PI) ** 0.7 * (0.75 + 0.4 * chance(n, i + 5)));
  }
}

/** The cap goes up like a cork, the crown higher still, and both come home. k runs 0 to 1. */
function cork(k: number, set: SetPart, s: Soft): void {
  const down = Math.sin(clamp(k / 0.2, 0, 1) * Math.PI);
  const p = clamp((k - 0.17) / 0.55, 0, 1);
  const up = 4 * p * (1 - p);
  const away = smooth(k / 0.16) * (1 - smooth((k - 0.7) / 0.3));
  for (const n of FACE) set(n, IN[n][0] * away * 0.55, IN[n][1] * away * 0.55, IN[n][2] * away * 0.55);
  set('bodyLid', 0, -23 * up, -0.2 * Math.sin(p * TAU));
  const land = k > 0.7 ? jolt(k, 0.7, 0.3, 2) : 0;
  squash(s, 0.16 * down + 0.2 * land - 0.1 * up);
  size(s.shell, 1 + 0.05 * down - 0.02 * up, 1 - 0.1 * down + 0.05 * up);
  const q = clamp((k - 0.2) / 0.62, 0, 1);
  const high = 4 * q * (1 - q);
  set('crown', 4 * high, -30 * high, TAU * q * (q < 1 ? 1 : 0));
  set('tail', 0, -3 * up, -0.1 * up);
  set('sceptre', 0, -2 * up, -0.12 * up);
  size(s.cloak, 1 + 0.05 * up, 1 + 0.06 * up);
  for (let i = 0; i < 5; i++) {
    const e = clamp((k - 0.2 - 0.02 * i) / 0.72, 0, 1);
    const a = -Math.PI * (0.06 + 0.22 * i);
    const far = 74 * easeOutCubic(e);
    at(s.spores[i]!, -17 + Math.cos(a) * far * 0.95, 60 - 62 + Math.sin(a) * far * 0.7 + 14 * e * e, 0.6 * Math.cos(a) * e);
    size(s.spores[i]!, 1.7 * Math.sin(e * Math.PI) ** 0.6);
  }
}

const kit = { ...rowsOf(own), lidL: FOLDED, lidR: FOLDED, grin: FOLDED } as const;
const module: BuddyModule = {
  id: ID,
  pack: `buddy-${ID}`,
  size: 0.96,
  parts: partsOf(B, ID, [
    ['aura', null, 'aura'], ...SPORES.map((n) => [n, null] as const), ['tail', 'aura'], ['sceptre', 'tail'], ['cloakB', 'aura'], ['body', 'aura'], ['collar', 'body'], ['neckL', 'body'], ['neckR', 'body'], ['lidL', 'neckL'],
    ['lidR', 'neckR'], ['head', 'body'], ['grin', 'head'], ['bodyShell', 'aura'], ['bodyLid', 'bodyShell'], ['crown', 'bodyLid'], ['cloak', 'aura'],
  ]),
  poses: {
    idle: kit,
    blink: { ...kit, lidL: [0, 0, 0], lidR: [0, 0, 0] },
    windup: {
      ...kit, aura: [-8, 0, 0], bodyShell: [-5, -2, -0.26], bodyLid: [-1, 0, -0.08, 0.97, 1.05], crown: [0, 0, -0.08], lidL: [0, 0, 0, 1, 0.3], lidR: [0, 0, 0, 1, 0.3], head: [-3, 3, 0],
      neckL: [-3, 4, -0.3], neckR: [-3, 4, -0.3], tail: [-2, 0, -0.12], sceptre: [0, 0, -0.14],
    },
    hit: {
      // everything in, and the whole house comes down cap first
      ...kit, aura: [6, 0, 0], bodyShell: [7, -8, 0.86], bodyLid: [2, 3, 0.1, 1.12, 0.84], crown: [0, 0, 0.16], head: [-14, 10, 0.16], neckL: [-18, 34, 0.1], neckR: [-24, 36, 0.2],
      tail: [2, 0, 0.12], sceptre: [0, 0, 0.16], cloak: [2, 0, 0.04, 1.05, 0.94], cloakB: [2, 0, 0.04, 1.05, 0.94],
    },
    cheer: {
      ...kit, bodyShell: [0, -2, -0.05], bodyLid: [0, -8, -0.1, 0.98, 1.06], crown: [-1, -7, -0.12], neckL: [0, -5, -0.08], neckR: [1, -6, 0.12], head: [0, -3, -0.06], grin: [0, 0, 0],
      tail: [0, -6, 0.06], sceptre: [0, -10, 0.12], cloak: [0, 0, 0, 1.04, 1.04], cloakB: [0, 0, 0, 1.04, 1.04],
    },
  },
  tip: [76, -56],
  live(t, set) {
    alive(t, set, own);
    const p = habit(t, 9, 2.2, 0.5);
    if (p >= 0) {
      // the sceptre goes up, and down: so be it. The crown jumps each time
      let hop = 0;
      for (let i = 0; i < 2; i++) {
        const q = clamp((p - 0.1 - 0.34 * i) / 0.34, 0, 1);
        const lift = q < 0.7 ? Math.sin((q / 0.7) * Math.PI * 0.5) : 1 - smooth((q - 0.7) / 0.3);
        set('sceptre', 0, -8 * lift, 0);
        set('tail', 0, -2 * lift, 0.03 * lift);
        hop += jolt(p, 0.44 + 0.34 * i, 0.12, 1);
      }
      set('crown', 0, -5 * Math.max(0, hop), 0.12 * hop);
      squash(own, 0.022 * breath(t - 0.7, 3.2) + 0.05 * hop);
      const k = hold(p, 0.15);
      set('neckL', 0, -2 * k, -0.12 * k);
      set('neckR', 1 * k, -2 * k, 0.1 * k);
      return;
    }
    // one eye goes to look at something; the other one stays with you
    const e = habit(t, 5.3, 1.5, 0.2);
    if (e >= 0) set(Math.floor(t / 5.3) % 2 ? 'neckL' : 'neckR', 0, 1.5 * hold(e, 0.25), 0.2 * hold(e, 0.25) * (Math.floor(t / 5.3) % 2 ? -1 : 1));
  },
  trick(t, set) {
    cork(clamp(t / 0.8, 0, 1), set, own);
  },
  hatch: undefined as never,
};

/** A toadstool, r wide, standing on the origin. */
function sprout(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.fillStyle = '#FFF0D2';
  ctx.beginPath();
  ctx.moveTo(-r * 0.3, 0);
  ctx.quadraticCurveTo(-r * 0.2, -r * 0.5, -r * 0.24, -r);
  ctx.lineTo(r * 0.24, -r);
  ctx.quadraticCurveTo(r * 0.2, -r * 0.5, r * 0.3, 0);
  ctx.fill();
  ctx.fillStyle = '#FFC27A';
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.92, r * 1.04, r * 0.24, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#EE2E2C';
  ctx.beginPath();
  ctx.moveTo(-r * 1.04, -r * 0.94);
  ctx.bezierCurveTo(-r * 0.98, -r * 2.05, r * 0.98, -r * 2.05, r * 1.04, -r * 0.94);
  ctx.quadraticCurveTo(0, -r * 0.7, -r * 1.04, -r * 0.94);
  ctx.fill();
  ctx.fillStyle = '#FFF8EA';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse(r * [-0.1, 0.56, -0.66][i]!, -r * [1.36, 1.2, 1.12][i]!, r * (i ? 0.16 : 0.25), r * (i ? 0.15 : 0.2), 0, 0, TAU);
    ctx.fill();
  }
}

/** Where the cap strikes, a fairy ring comes up all at once and bursts into spores. */
function strike(ctx: CanvasRenderingContext2D, x: number, y: number, age: number, r: number): void {
  if (age < 0 || age > 0.68) return;
  const was = ctx.globalAlpha;
  ctx.save();
  ctx.translate(x, y);
  const wave = easeOutCubic(clamp(age / 0.34, 0, 1));
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = was * (1 - wave);
  ctx.strokeStyle = '#FFD25A';
  ctx.lineWidth = r * 0.2 * (1 - wave) + 0.5;
  ctx.beginPath();
  ctx.arc(0, 0, r * (0.3 + 0.75 * wave), 0, TAU);
  ctx.stroke();
  ctx.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 7; i++) {
    const p = clamp((age - 0.012 * ((i * 3) % 7)) / 0.5, 0, 1);
    if (p <= 0 || p >= 1) continue;
    const a = (i / 7) * TAU - 0.4;
    const pop = p < 0.36 ? easeOutBack(p / 0.36, 2.2) : 1 - smooth((p - 0.62) / 0.38);
    const far = r * (0.42 + 0.24 * easeOutCubic(p));
    ctx.save();
    ctx.translate(Math.cos(a) * far, Math.sin(a) * far);
    ctx.rotate(a + Math.PI / 2);
    ctx.globalAlpha = was;
    ctx.scale(Math.max(0.01, pop), Math.max(0.01, pop * (1 + 0.25 * Math.sin(p * 14) * (1 - p))));
    sprout(ctx, r * (0.2 + 0.07 * chance(i, 2)));
    ctx.restore();
  }
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 16; i++) {
    const p = clamp((age - 0.1 - 0.008 * i) / 0.46, 0, 1);
    if (p <= 0 || p >= 1) continue;
    const a = TAU * chance(i, 4);
    const far = r * (0.35 + 0.95 * chance(i, 6)) * easeOutCubic(p);
    ctx.globalAlpha = was * Math.sin(p * Math.PI);
    ctx.fillStyle = i % 3 === 0 ? '#FFE27A' : i % 3 === 1 ? '#7CFFD4' : '#EFFFD8';
    ctx.beginPath();
    ctx.arc(Math.cos(a) * far, Math.sin(a) * far - r * 0.3 * p * p, r * (0.04 + 0.05 * chance(i, 9)) * (1.2 - 0.6 * p), 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/** The four times he grows: when, and how big he is after it. */
const GROW = [[0.5, 0.2], [0.92, 0.4], [1.34, 0.64], [1.8, 0.92]] as const;
/** The fairy ring: x, y, and which of the two. */
const RING = [[-74, 6, 0], [74, 4, 1], [-60, 17, 1], [62, 16, 0], [-84, 16, 1], [86, 15, 0], [-46, 23, 0], [46, 24, 1]] as const;
const OUT = 2.5;
const CROWN = 3.62;
const TAP = 4.2;
const CALL = 4.46;
const debut: BuddyModule['hatch'] = {
  seconds: 5.4,
  assets: ['mound', 'smallA', 'smallB', 'crown', 'sporeA', 'sporeB'].map((n) => `buddy/${ID}_${n}`),
  build(s) {
    const { ctx, w, h: high } = s;
    const k = Math.min(w / 184, (high * 0.94) / 178);
    const half = w / 2 / k + 2;
    const top = -(high * 0.5 + 72 * k) / k - 2;
    const low = (high * 0.5 - 72 * k) / k + 2;
    const wood = ctx.createLinearGradient(0, top, 0, low);
    wood.addColorStop(0, '#04161A');
    wood.addColorStop(0.55, '#0F4038');
    wood.addColorStop(1, '#0A1E12');
    const ray = ctx.createLinearGradient(0, top, 0, 6);
    ray.addColorStop(0, 'rgba(255,240,180,0.5)');
    ray.addColorStop(1, 'rgba(180,255,190,0)');
    const own2 = soft();
    let now = 0;
    const act: BuddyModule = acting(module, (t, set) => {
      alive(t, set, own2);
      if (now < OUT + 0.6) for (const q of own2.spores) size(q, 0);
      // first there is only a toadstool. Then somebody looks out of it
      const out = span(now, OUT, OUT + 0.55);
      const come = easeOutBack(out, 1.25);
      const there = out > 0 ? 1 : 0;
      size(own2.rest, there * (0.55 + 0.45 * come), there * (0.8 + 0.2 * come));
      size(own2.tail, there * (0.3 + 0.7 * come));
      size(own2.cloak, there * (0.62 + 0.38 * come) * own2.cloak[3], there * (0.3 + 0.7 * come) * own2.cloak[4]);
      for (const n of FACE) set(n, IN[n][0] * (1 - come), IN[n][1] * (1 - come), IN[n][2] * (1 - come));
      set('head', 0, 0, 0);
      size(own2.crown, now >= CROWN ? 1 : 0);
      const staff = span(now, TAP - 0.42, TAP - 0.12);
      size(own2.sceptre, 1, Math.max(0.001, easeOutBack(staff, 1.4)) * (staff > 0 ? 1 : 0));
      const lift = hold(span(now, TAP - 0.2, TAP + 0.02), 0.5);
      set('sceptre', 0, -9 * lift, 0);
      // it shakes before he comes, gives way under the crown, and jumps at the tap
      const shake = span(now, 2.18, OUT) * (now < OUT ? 1 : 0);
      set('bodyShell', 0, 0, 0.035 * Math.sin(now * 46) * shake);
      const peep = hold(span(now, OUT - 0.12, OUT + 0.5), 0.3);
      set('bodyLid', 0, -11 * peep, -0.1 * peep);
      const hitc = now >= CROWN ? jolt(now, CROWN, 0.42, 2) : 0;
      squash(own2, 0.17 * hitc + 0.04 * Math.sin(now * 40) * shake);
      set('crown', 0, 0, 0.1 * hitc);
      const look = hold(span(now, OUT + 0.55, CROWN - 0.05), 0.25);
      set('neckL', 0, -2 * look, -0.2 * look);
      set('neckR', 0, -2 * look, -0.24 * look);
    }, Object.fromEntries((Object.keys(module.poses) as Pose[]).map((p) => [p, p === 'cheer' ? { ...module.poses[p], ...Object.fromEntries(SPORES.map((n, i) => [n, own2.spores[i]!])) } : { ...module.poses[p], ...rowsOf(own2) }])));
    delete act.trick;
    const FLOOR = -4;

    return play(s, {
      seconds: 5.4,
      moments: [0.6, 2.55, 5.2],
      glow: '#FF8A5C',
      colours: ['#FFE27A', '#7CFFD4', '#A06A3C', '#FFF6E0'],
      cues: [
        [0.05, (h) => h.stage.sound('radiantHush')],
        ...GROW.map(([q, z], i) => [q, (h: Hatch) => {
          h.stage.sound(i ? 'introRise' : 'eggCrack');
          h.stage.buzz(6 + 3 * i);
          h.burst('chip', 4 + 2 * i, 0, FLOOR - 2, 46 + 30 * z, 50, 3, 0.7, 2, 24 * z);
          h.burst('spark', 4, 0, FLOOR - 60 * z, 60, 40, 3.6, 0.8, 1, 40 * z);
        }] as const),
        ...[1.0, 1.25, 1.5, 1.75].map((q) => [q, (h: Hatch) => h.stage.sound('tick')] as const),
        [2.2, (h) => (h.stage.sound('chestShake'), h.stage.buzz([8, 30, 8, 30, 8]))],
        [OUT, (h) => (h.stage.sound('buddyHatch'), h.stage.buzz(16), h.burst('spark', 18, -14, -62, 130, 60, 5, 0.9, 0, 60))],
        [CROWN, (h) => {
          h.stage.sound('skinEpic');
          h.stage.buzz([20, 24, 24]);
          h.burst('ring', 1, -18, -92, 0, 0, 60, 0.45, 0);
          h.burst('spark', 22, -18, -92, 150, 80, 5.5, 1, 0, 30);
        }],
        [TAP, (h) => (h.stage.sound('introImpact'), h.stage.buzz(18), h.burst('ring', 1, -60, FLOOR, 0, 0, 80, 0.5, 1), h.burst('spark', 16, 0, FLOOR, 90, 130, 5, 1.2, 1, 150))],
        [CALL, (h) => (h.stage.sound('buddyCall'), h.burst('spark', 24, 0, -80, 130, 90, 5, 1.2, 0, 120))],
      ],
      draw(h, t) {
        now = t;
        const was = ctx.globalAlpha;
        ctx.globalAlpha = was * 0.95 * easeInOut(span(t, 0, 0.35));
        ctx.fillStyle = wood;
        ctx.fillRect(-half, top, half * 2, low - top);
        // light falls through leaves that nobody sees
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = ray;
        for (let i = 0; i < 4; i++) {
          const x = -70 + 44 * i + 5 * Math.sin(t * 0.7 + i);
          const wide = 9 + 9 * chance(i, 41);
          ctx.globalAlpha = was * span(t, 0.2, 1) * (0.32 + 0.12 * Math.sin(t * 1.3 + 2 * i)) * (1 + 0.6 * span(t, CROWN, CROWN + 0.3));
          ctx.beginPath();
          ctx.moveTo(x + 24, top);
          ctx.lineTo(x + 24 + wide, top);
          ctx.lineTo(x - 8 + 2.2 * wide, 6);
          ctx.lineTo(x - 26, 6);
          ctx.fill();
        }
        // fireflies
        for (let i = 0; i < 20; i++) {
          const p = (t * (0.1 + 0.08 * chance(i, 42)) + chance(i, 43)) % 1;
          ctx.globalAlpha = was * span(t, 0.2, 0.9) * Math.sin(p * Math.PI) * (0.55 + 0.45 * Math.sin(t * 5 + i * 2));
          ctx.fillStyle = i % 3 ? '#D8FF9A' : '#7CFFD4';
          ctx.beginPath();
          ctx.arc(-half + 2 * half * chance(i, 44) + 8 * Math.sin(t + i), 10 - 150 * p, 0.9 + 1.2 * chance(i, 45), 0, TAU);
          ctx.fill();
        }
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = was;

        const rise = easeOutBack(span(t, 0.08, 0.46), 1.2);
        h.shade(0, 18, 74, 0);
        const bump = 1.6 * jolt(t, TAP, 0.3, 2);
        put(h, `buddy/${ID}_mound`, 0, 9 + 26 * (1 - rise) + bump, 0, 0, 0, 1.36, 1.1 * Math.max(0.05, rise), span(t, 0.05, 0.25));
        const ring = (from: number, to: number): void => {
          for (let i = from; i < to; i++) {
            const [x, y, kind] = RING[i]!;
            const p = span(t, 0.95 + 0.13 * i, 1.2 + 0.13 * i);
            if (p <= 0) continue;
            const hop = Math.max(0, jolt(t, TAP + 0.03 + 0.03 * i, 0.4, 1.5));
            const big = (0.82 + 0.3 * chance(i, 46)) * easeOutBack(p, 2.4);
            if (t > TAP) h.shine(x, y - 18 * big, 20, 0.7 * (1 - span(t, TAP + 0.2, 5.4) * 0.5), 1);
            put(h, `buddy/${ID}_small${kind ? 'B' : 'A'}`, x, y - 6 * hop, 0, 0, 0.05 * Math.sin(t * 2.4 + i) + 0.14 * hop, (i % 2 ? -1 : 1) * big * (1 - 0.12 * hop), big * (1 + 0.2 * hop));
          }
        };
        ring(0, 2);
        // up it comes, one push at a time
        let z = 0;
        for (const [q, to] of GROW) z += (to - z) * easeOutBack(span(t, q, q + 0.3), 2.1);
        z += 0.08 * easeInOut(span(t, OUT, OUT + 0.4));
        if (z > 0.01) {
          h.shine(-6, FLOOR - 50 * z, 40 + 52 * z, 0.4 + 0.3 * span(t, 2.1, OUT) * (1 - span(t, OUT + 0.3, OUT + 0.8)), t < OUT ? 0 : 3);
          h.shade(0, FLOOR + 4, 52 * z, 0);
          const cheer = span(t, CALL, CALL + 0.16);
          const hop = 7 * Math.sin(span(t, CALL, CALL + 0.36) * Math.PI) + 5 * Math.sin(span(t, CALL + 0.4, CALL + 0.7) * Math.PI);
          const calm = span(t, 5.1, 5.35);
          const blink = t > CROWN - 0.02 && t < CROWN + 0.16;
          // alone, the toadstool stands in the middle of its ring
          const x = 14 * z * (1 - easeInOut(span(t, OUT, OUT + 0.5)));
          h.buddy(act, x, FLOOR - hop, calm > 0 ? 'idle' : cheer > 0 ? 'cheer' : blink ? 'blink' : 'idle', calm > 0 ? 'cheer' : 'idle', calm > 0 ? easeInOut(calm) : cheer > 0 ? easeOutBack(cheer, 1.3) : 1, t, z);
        }
        ring(2, RING.length);
        // the crown knows where it belongs
        if (t > CROWN - 0.62 && t < CROWN) {
          const p = span(t, CROWN - 0.62, CROWN);
          const y = FLOOR - 89 + (top + 60) * (1 - p * p);
          h.shine(-19, y, 26, 0.8, 0);
          put(h, `buddy/${ID}_crown`, -19, y, -20, -89, (1 - p) * -5.2, 0.96);
        }
        if (t >= CROWN) for (let i = 0; i < 4; i++) {
          const p = span(t, CROWN + 0.03 * i, CROWN + 0.5 + 0.03 * i);
          if (p >= 1) continue;
          ctx.globalAlpha = was * Math.sin(p * Math.PI);
          ctx.fillStyle = '#FFF6D0';
          starPath(ctx, -18 + 30 * Math.cos(i * 1.7 + 0.4) * (0.6 + p), -98 + 18 * Math.sin(i * 1.7 + 0.4) * (0.6 + p), 9 * (1 - 0.4 * p), 0.2, 4, p);
          ctx.fill();
          ctx.globalAlpha = was;
        }
        // and at the tap the whole wood breathes out
        if (t > TAP) for (let i = 0; i < 16; i++) {
          const p = (t - TAP - 0.035 * i) / (0.9 + 0.5 * chance(i, 47));
          if (p <= 0 || p >= 1) continue;
          put(h, `buddy/${ID}_spore${i % 2 ? 'A' : 'B'}`, -88 + 176 * chance(i, 48) + 8 * Math.sin(p * 7 + i), 12 - (70 + 80 * chance(i, 50)) * easeOutCubic(p), 0, -60, 0.35 * Math.sin(p * 7 + i), 0.6 + 0.6 * chance(i, 49), undefined, Math.sin(p * Math.PI) ** 0.6);
        }
        s.light(0.26 * (1 - span(t, CROWN, CROWN + 0.22)) * (t >= CROWN ? 1 : 0));
      },
    });
  },
};
module.hatch = debut;

const skin: BuddySkin = {
  id: ID,
  buddy: 'mossy',
  name: 'Mushroom King',
  blurb: 'His crown sits on the roof, so the whole house bows.',
  rarity: 'EPIC',
  module,
  strike,
  debut,
};
export default skin;
