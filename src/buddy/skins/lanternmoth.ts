/** Lantern Moth: paper, a flame and four wings. He loves nothing in the world as much as his own lantern, and flies into it. */
import { acting, clamp, easeInOut, easeOutBack, easeOutCubic, jolt, play, span, TAU, type Hatch } from '../cast/_hatch';
import { breath, FOLDED, HALF, habit, hold, smooth } from '../cast/_kit';
import { partsOf } from '../cast/_kitNew';
import type { BuddyModule, SetPart } from '../types';
import * as B from './_boxesC';
import type { BuddySkin } from './types';

type Row = [dx: number, dy: number, turn: number, sx: number, sy: number];
const row = (sx = 1, sy = sx): Row => [0, 0, 0, sx, sy];
const FLIES = ['flyA', 'flyB', 'flyC', 'flyD', 'flyE'] as const;
const WINGS = ['wingA', 'wingB', 'wingC', 'wingD'] as const;
const wing = WINGS.map(() => row());
const fly = FLIES.map(() => row());
const glow = row();
const halo = row();
const lids = row(1, 0);
const lights = { ...Object.fromEntries(FLIES.map((n, i) => [n, fly[i]!])), glow, haloA: halo };
const LIVE = { ...lights, ...Object.fromEntries(WINGS.map((n, i) => [n, wing[i]!])) };

const noise = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** `open` 0: shut behind his back, 1: wide. The lower pair is always a little late. */
function flap(set: SetPart, open: number, late: number, rows: readonly Row[] = wing): void {
  for (let i = 0; i < 4; i++) {
    const side = i % 2 ? 1 : -1;
    const v = i < 2 ? open : late;
    rows[i]![3] = 0.24 + 0.76 * v;
    rows[i]![4] = 1 + 0.05 * (1 - v);
    set(WINGS[i]!, 0, 0, side * (i < 2 ? -0.2 : 0.2) * (v - 0.9));
  }
}
/** The lantern and its light hang on one hook. */
function swing(set: SetPart, turn: number): void {
  set('lantern', 0, 0, turn);
  set('haloA', 0, 0, turn);
}
/** A firefly at a place: they belong to nobody, so they do not move with him. */
function put(set: SetPart, i: number, x: number, y: number, k: number, rows: readonly Row[] = fly): void {
  const home = B.JOINT[`lanternmoth_${FLIES[i]!}`]!;
  set(FLIES[i]!, x - home[0], y - home[1], 0);
  rows[i]![3] = rows[i]![4] = k;
}
/** Slow wings, slow flame, five fireflies on their rounds. `k` is how much of the wandering there is. */
function hover(t: number, set: SetPart, rows: readonly Row[] = wing): void {
  const b = breath(t, 2.8);
  set('aura', 0, -2 + 2.2 * b, 0.022 * breath(t, 5.6));
  // three quick beats and a long glide
  const u = t % 3.4;
  const quick = u < 1.05 ? Math.sin((u / 1.05) * TAU * 3) * Math.sin((u / 1.05) * Math.PI) : 0;
  const slow = 0.86 + 0.1 * Math.sin(t * 1.85);
  flap(set, slow - 0.3 * Math.abs(quick), slow + 0.02 - 0.24 * Math.abs(quick), rows);
  set('tassel', 0, 0, 0.12 * breath(t - 0.5, 2.8));
  set('head', 0, 0.5 * b, 0.03 * breath(t - 0.3, 5.6));
  set('feelers', 0, 0, 0.05 * breath(t - 0.6, 2.8) + 0.03 * Math.sin(t * 7) * Math.max(0, breath(t, 5)));
  set('armL', 0, 0, 0.07 * b);
  swing(set, 0.08 * breath(t - 0.7, 2.8));
  const flame = 0.05 * Math.sin(t * 7.3) + 0.03 * Math.sin(t * 17.1);
  glow[3] = glow[4] = 1 + 0.07 * b + flame;
  halo[3] = halo[4] = 1 - 0.07 * b + flame;
}
function spin(set: SetPart, i: number, a: number, x: number, y: number, rx: number, ry: number, k: number, rows: readonly Row[] = fly): void {
  const c = a + (i / 5) * TAU;
  put(set, i, x + Math.cos(c) * rx, y + Math.sin(c) * ry, k * (0.85 + 0.25 * Math.sin(c)), rows);
}

const still = (turn: number, open: number): BuddyModule['poses']['idle'] => ({
  wingA: [0, 0, turn, open, 1], wingB: [0, 0, -turn, open, 1], wingC: [0, 0, -turn * 0.7, open, 1], wingD: [0, 0, turn * 0.7, open, 1],
});

const module: BuddyModule = {
  id: 'lanternmoth',
  pack: 'buddy-lanternmoth',
  size: 1.05,
  parts: partsOf(B, 'lanternmoth', [
    ['aura', null, 'aura'], ['glow', 'aura'], ['flyA', null], ['flyB', null], ['flyC', null],
    ['wingC', 'aura'], ['wingD', 'aura'], ['wingA', 'aura'], ['wingB', 'aura'], ['tassel', 'aura'], ['body', 'aura'],
    ['armL', 'body'], ['outfit', 'body', 'outfit'], ['head', 'body'], ['feelers', 'head'], ['lids', 'head'], ['grin', 'head'],
    ['armR', 'body'], ['pole', 'armR'], ['haloA', 'pole'], ['lantern', 'pole'], ['hand', 'armR'], ['flyD', null], ['flyE', null],
  ]),
  poses: {
    idle: { ...LIVE, lids, grin: FOLDED },
    blink: { ...LIVE, grin: FOLDED },
    windup: {
      ...lights, ...still(0.3, 1.05), aura: [-7, -3, -0.1], head: [0, 0, 0.1], lids: HALF, grin: FOLDED, armR: [0, 0, -0.3], pole: [0, 0, 0.3], armL: [0, 0, -0.35],
      lantern: [0, 0, 0.2], tassel: [0, 0, 0.3],
    },
    hit: {
      ...lights, ...still(-0.34, 0.8), aura: [-10, 3, 0.1], head: [0, 0, 0.06], lids: FOLDED, grin: FOLDED, armR: [0, 0, 0.12], pole: [0, 0, 0.3], armL: [0, 0, 0.5],
      lantern: [0, 0, -0.78], feelers: [0, 0, 0.12], tassel: [0, 0, 0.5],
    },
    cheer: {
      ...lights, ...still(0.24, 1.08), aura: [0, -7, 0], head: [0, 0, -0.08], feelers: [0, -1.5, 0], armR: [0, 0, -0.42], pole: [0, 0, 0.3], armL: [0, 0, 2.1],
      lantern: [0, 0, 0.12], tassel: [0, 0, -0.2],
    },
  },
  tip: [84, -34],
  live(t, set) {
    hover(t, set);
    lids[4] = 0;
    const p = habit(t, 10.5, 5, 0.5);
    const BONK = 0.4;
    // dizzy: the five of them go round his head like stars
    const giddy = p > BONK ? hold(clamp((p - BONK) / 0.44, 0, 1), 0.16) : 0;
    for (let i = 0; i < 5; i++) {
      const home = B.JOINT[`lanternmoth_${FLIES[i]!}`]!;
      const a = t * (0.55 + 0.11 * i) + i * 2;
      const k = 0.72 + 0.4 * Math.max(-0.6, Math.sin(t * (1.7 + 0.3 * i) + i * 1.3));
      const x = home[0] + 9 * Math.sin(a) + 4 * Math.sin(a * 2.7);
      const y = home[1] + 8 * Math.cos(a * 1.3) + 3 * Math.sin(a * 3.1);
      const c = t * 5.2 + (i / 5) * TAU;
      put(set, i, x + (-14 + 32 * Math.cos(c) - x) * giddy, y + (-106 + 8 * Math.sin(c) - y) * giddy, k + (0.85 + 0.25 * Math.sin(c) - k) * giddy);
    }
    if (p < 0) return;
    // what a beautiful light! Nearer. Nearer still ... bonk
    const want = smooth(p / 0.14) * (p < BONK ? 1 : 0);
    const near = easeInOut(clamp((p - 0.14) / 0.24, 0, 1)) * (p < BONK ? 1 : 0);
    const dash = p < BONK ? easeInOut(clamp((p - 0.36) / 0.04, 0, 1)) : 0;
    const back = p >= BONK ? Math.max(0, 1 - (p - BONK) / 0.14) : 0;
    set('head', 2.5 * want + 3.5 * near + 4 * dash - 6 * back * back, 1.4 * near, 0.07 * want + 0.08 * near + 0.07 * dash - 0.3 * back * back);
    set('feelers', 0, 0, 0.12 * want + 0.05 * near * Math.sin(t * 22) - 0.24 * back * back);
    set('armL', 0, 0, -0.4 * near);
    swing(set, 0.24 * near + 0.14 * dash - (p >= BONK ? 1.0 * Math.sin((p - BONK) * 60) * Math.exp(-(p - BONK) * 11) : 0));
    halo[3] = halo[4] = halo[3] + 0.25 * near + 0.3 * back;
    set('aura', 2 * near - 5 * back * back, 0, 0);
    if (giddy > 0) {
      lids[4] = 0.42 * giddy;
      set('head', 1.6 * giddy * Math.cos(t * 5.2), 0.8 * giddy, 0.09 * giddy * Math.sin(t * 5.2));
    }
    // and he shakes the powder off his wings
    const shake = hold(clamp((p - 0.86) / 0.14, 0, 1), 0.3);
    if (shake > 0) {
      set('head', 0, 0, 0.12 * shake * Math.sin(t * 36));
      flap(set, 0.9 + 0.14 * shake * Math.sin(t * 36), 0.9 + 0.14 * shake * Math.sin(t * 36 - 1));
    }
  },
  trick(t, set) {
    // three great beats, and the fireflies wind a ribbon of light round him
    const p = clamp(t / 0.8, 0, 1);
    const up = hold(p, 0.25);
    const beat = Math.sin(p * TAU * 3);
    flap(set, 0.8 + 0.3 * beat * up, 0.8 + 0.3 * Math.sin(p * TAU * 3 - 0.9) * up);
    set('aura', 0, -14 * Math.sin(p * Math.PI) - 2.5 * beat * up, 0);
    set('head', 0, 0, -0.1 * up);
    set('armR', 0, 0, -0.3 * up);
    set('armL', 0, 0, 1.2 * up);
    set('tassel', 0, 0, 0.5 * Math.sin(p * TAU * 2) * up);
    swing(set, 0.5 * Math.sin(p * TAU * 1.5) * up);
    glow[3] = glow[4] = 1 + 0.45 * up;
    halo[3] = halo[4] = 1 + 0.5 * up;
    for (let i = 0; i < 5; i++) spin(set, i, p * TAU * 2.2 + 1, -18, -20 - 80 * p + 6 * i, 58, 15, 0.3 + 0.95 * up);
  },
  hatch: {
    seconds: 6,
    assets: ['buddy/lanternmoth_cocoon', 'buddy/lanternmoth_sky', 'buddy/lanternmoth_bough', 'buddy/lanternmoth_flyA'],
    build(s) {
      const { ctx, w, h: high } = s;
      const k = Math.min(w / 184, (high * 0.94) / 178);
      const half = w / 2 / k + 2;
      const top = -(high * 0.5 + 72 * k) / k - 2;
      const low = (high * 0.5 - 72 * k) / k + 2;
      const night = ctx.createLinearGradient(0, top, 0, low);
      night.addColorStop(0, '#0B0A2C');
      night.addColorStop(0.4, '#2A1A5C');
      night.addColorStop(0.68, '#6A2A6E');
      night.addColorStop(0.84, '#B4506A');
      night.addColorStop(1, '#4A1C44');
      const dusk = ctx.createLinearGradient(0, top, 0, low);
      dusk.addColorStop(0, 'rgba(120,40,120,0)');
      dusk.addColorStop(0.55, 'rgba(255,120,70,0.28)');
      dusk.addColorStop(1, 'rgba(255,190,90,0.55)');
      const field = ctx.createLinearGradient(0, -14, 0, low);
      field.addColorStop(0, '#2C1440');
      field.addColorStop(1, '#0E0722');
      const moon = ctx.createRadialGradient(-6, top + 74, 4, 0, top + 80, 44);
      moon.addColorStop(0, '#FFFBE8');
      moon.addColorStop(0.7, '#FFE7B8');
      moon.addColorStop(1, '#F7BE86');
      const LIT = 1.3;
      const OPEN = 3.02;
      const LAMP = 4.3;
      /** The hook on the bough, and how far under it the middle of the paper hangs. */
      const HOOK = -136;
      const HANG = 44;
      /** Sky lanterns: they stand in the dark until his light reaches them. */
      const crowd = Array.from({ length: 26 }, (_, i) => {
        const deep = noise(i + 3);
        return { x: (noise(i + 17) - 0.5) * half * 2.1, y: noise(i + 41), size: 0.34 + 0.8 * deep * deep, slow: 0.6 + 0.8 * noise(i + 5) };
      }).sort((a, b) => a.size - b.size);

      const wings = WINGS.map(() => row());
      const own = FLIES.map(() => row(0));
      const eyes = row(1, 0);
      const mine = { ...Object.fromEntries(WINGS.map((n, i) => [n, wings[i]!])), ...Object.fromEntries(FLIES.map((n, i) => [n, own[i]!])) };
      let at = 0;
      const act = acting(module, (t, set) => {
        hover(t, set, wings);
        const burst = easeOutBack(span(at, OPEN + 0.04, OPEN + 0.5), 2);
        const proud = hold(span(at, LAMP - 0.1, 5.6), 0.15);
        const beat = Math.sin(t * 9) * (0.12 * proud + 0.3 * hold(span(at, OPEN + 0.4, OPEN + 1.0), 0.2));
        flap(set, burst * 0.95 + beat, easeOutBack(span(at, OPEN + 0.12, OPEN + 0.62), 1.8) * 0.95 + 0.8 * beat, wings);
        const lift = easeOutBack(span(at, LAMP - 0.32, LAMP), 1.5);
        set('armR', 0, 0, -0.3 * lift);
        set('pole', 0, 0, 0.22 * lift);
        set('head', 0, 0, -0.07 * lift + 0.1 * jolt(at, OPEN + 0.62, 0.5, 3));
        halo[3] = halo[4] = 1 + 0.6 * proud;
        glow[3] = glow[4] = 1 + 0.35 * Math.max(proud, 1 - span(at, OPEN, OPEN + 0.8));
        for (let i = 0; i < 5; i++) spin(set, i, t * 2.4, -18, -58, 74, 16, 1.05 * span(at, OPEN + 0.7, OPEN + 1.1), own);
      }, {
        idle: { ...module.poses.idle, ...mine, lids: eyes },
        blink: { ...module.poses.blink, ...mine },
        cheer: { ...module.poses.cheer, ...mine, armR: [0, 0, 0], pole: [0, 0, 0], aura: [0, -3, 0] },
      });

      /** The shadow on the paper: a spark at first, then somebody small, then wings with no room left. */
      const shadow = (t: number): void => {
        const born = easeInOut(span(t, LIT + 0.12, LIT + 0.7));
        const grow = easeInOut(span(t, LIT + 0.3, OPEN - 0.05));
        if (born <= 0) return;
        const was = ctx.globalAlpha;
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(0, HANG, 32, 35, 0, 0, TAU);
        ctx.clip();
        ctx.globalAlpha = was * born * 0.72;
        ctx.fillStyle = ctx.strokeStyle = '#6E1408';
        ctx.lineCap = 'round';
        ctx.translate(2.5 * Math.sin(t * 2.4) * (1 - grow), HANG + 14 - 4 * grow);
        const big = 0.34 + 0.86 * grow;
        ctx.scale(big, big);
        const tremble = Math.sin(t * 40) * span(t, 2.3, OPEN) * 0.06;
        const fan = 0.12 + 0.88 * easeInOut(span(t, LIT + 0.75, OPEN - 0.1)) * (0.88 + 0.12 * Math.sin(t * 13));
        for (const side of [-1, 1]) {
          ctx.save();
          ctx.scale(side * fan, 1);
          ctx.rotate(tremble);
          ctx.beginPath();
          ctx.moveTo(2, 0);
          ctx.bezierCurveTo(8, -24, 30, -36, 36, -28);
          ctx.bezierCurveTo(38, -16, 28, -2, 14, 1);
          ctx.bezierCurveTo(28, 2, 28, 14, 18, 20);
          ctx.bezierCurveTo(12, 18, 6, 12, 2, 6);
          ctx.fill();
          ctx.restore();
        }
        ctx.beginPath();
        ctx.ellipse(0, 6, 7.5, 10, 0, 0, TAU);
        ctx.ellipse(0, -11, 10.5, 9.2, 0, 0, TAU);
        ctx.fill();
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        for (const side of [-1, 1]) {
          ctx.moveTo(side * 3.4, -18);
          ctx.quadraticCurveTo(side * 6, -28 - tremble * 30, side * 14, -26 + 1.5 * Math.sin(t * 6 + side));
        }
        ctx.stroke();
        ctx.restore();
        ctx.globalAlpha = was;
      };

      return play(s, {
        seconds: 6,
        moments: [2.4, 3.9, 5.7],
        glow: '#FFB44A',
        colours: ['#FFF3C4', '#FFB347', '#FF7E9C', '#C77CFF'],
        cues: [
          [0.05, (h) => h.stage.sound('radiantHush')],
          [LIT, (h) => {
            h.stage.sound('forge');
            h.stage.buzz(16);
            h.burst('ring', 1, 0, HOOK + HANG, 0, 0, 64, 0.6, 0);
            h.burst('spark', 12, 0, HOOK + HANG, 90, 60, 4.4, 0.8, 0, 40);
          }],
          ...[2.1, 2.45, 2.74].map((a, i) => [a, (h: Hatch) => {
            h.stage.sound('radiantChime');
            h.stage.buzz(8 + 6 * i);
            h.burst('spark', 5 + 3 * i, 0, HOOK + HANG, 120, 70, 4, 0.6, 1, 60);
          }] as const),
          [OPEN, (h) => {
            h.stage.sound('introImpact');
            h.stage.sound('buddyHatch');
            h.stage.buzz([30, 24, 50]);
            h.burst('ring', 1, 0, HOOK + HANG, 0, 0, 120, 0.7, 0);
            h.burst('spark', 34, 0, HOOK + HANG, 250, 150, 5.4, 1.1, 1, 50);
          }],
          [LAMP, (h) => {
            h.stage.sound('starLand');
            h.stage.sound('buddyCall');
            h.stage.buzz([20, 20, 30]);
            h.burst('ring', 1, 46, -84, 0, 0, 170, 1.0, 0);
            h.burst('spark', 24, 46, -84, 170, 120, 5, 1.1, 0, 20);
          }],
          [5.1, (h) => h.burst('spark', 14, 0, -110, 150, 60, 4.6, 1, 2, 130)],
        ],
        draw(h, t) {
          at = t;
          const was = ctx.globalAlpha;
          const come = easeInOut(span(t, 0, 0.45));
          const wave = span(t, LAMP, LAMP + 0.95);
          const all = easeInOut(wave);
          const boom = t < OPEN ? 0 : 1 - span(t, OPEN, OPEN + 0.5);
          ctx.globalAlpha = was * come;
          ctx.fillStyle = night;
          ctx.fillRect(-half, top, half * 2, low - top);
          if (all > 0) {
            ctx.globalAlpha = was * all;
            ctx.fillStyle = dusk;
            ctx.fillRect(-half, top, half * 2, low - top);
          }
          ctx.fillStyle = '#FFF0D8';
          for (let i = 0; i < 44; i++) {
            const q = 0.45 + 0.5 * noise(i + 70);
            ctx.globalAlpha = was * come * (0.3 + 0.6 * Math.abs(Math.sin(t * (0.7 + noise(i) * 1.4) + i)));
            ctx.fillRect(-half + noise(i + 3) * half * 2, top + noise(i + 40) * (-60 - top), q, q);
          }
          ctx.globalAlpha = was * come;
          h.shine(0, top + 80, 96, 0.55, 0);
          ctx.fillStyle = moon;
          ctx.beginPath();
          ctx.arc(0, top + 80, 42, 0, TAU);
          ctx.fill();
          // two rows of hills, and between them the lanterns of the whole valley
          for (let pass = 0; pass < 2; pass++) {
            ctx.globalAlpha = was * come;
            ctx.fillStyle = pass ? field : '#4A2260';
            ctx.beginPath();
            ctx.moveTo(-half, low);
            for (let i = 0; i <= 24; i++) {
              const x = -half + (half * 2 * i) / 24;
              ctx.lineTo(x, (pass ? -4 : -24) - 9 * Math.sin(x * 0.035 + pass * 2.2) - 5 * Math.sin(x * 0.08 + pass));
            }
            ctx.lineTo(half, low);
            ctx.fill();
            for (const c of crowd) {
              if (c.size > 0.62 === (pass === 0)) continue;
              const far = Math.hypot(c.x - 40, c.y * 170 - 85) / 170;
              const on = easeOutBack(clamp((wave * 1.7 - far) * 3, 0, 1), 1.4);
              if (on <= 0) continue;
              const x = c.x + 5 * Math.sin(t * c.slow + c.x);
              const y = 6 - c.y * (6 - top - 10) - 13 * c.slow * Math.max(0, t - LAMP) - 6;
              h.shine(x, y, 30 * c.size * on, 0.3 * on, 0);
              h.pic('buddy/lanternmoth_sky', x, y, 0.06 * Math.sin(t * 1.3 + c.x), c.size * on, undefined, Math.min(1, on));
            }
          }
          ctx.globalAlpha = was;
          s.light(0.3 * boom * boom);

          // a bough in flower, and on it an old lantern nobody has lit for a long time
          const sway = 0.035 * Math.sin(t * 1.7) + 0.07 * jolt(t, LIT, 0.8, 3) + 0.05 * jolt(t, 2.1, 0.3, 3) + 0.07 * jolt(t, 2.45, 0.28, 3) + 0.1 * jolt(t, 2.74, 0.3, 4);
          const leave = easeInOut(span(t, OPEN + 0.1, OPEN + 0.9));
          const lit = t < LIT ? 0 : clamp(0.55 + 0.45 * span(t, LIT, LIT + 0.5) + 0.12 * Math.sin(t * 23) * (1 - span(t, LIT, LIT + 0.4)), 0, 1);
          if (t < OPEN + 0.75) {
            const gone = easeOutCubic(span(t, OPEN, OPEN + 0.7));
            const full = 1 + 0.05 * lit + 0.1 * easeInOut(span(t, 2.0, OPEN)) + 0.03 * Math.abs(jolt(t, 2.45, 0.28, 3));
            h.shine(0, HOOK + HANG, 100, (0.25 + 0.55 * span(t, 1.9, OPEN)) * lit * (1 - gone), 0);
            for (const side of gone > 0 ? [-1, 1] : [0]) {
              ctx.save();
              ctx.translate(side * 62 * gone, HOOK + 50 * gone * gone - 10 * Math.sin(gone * Math.PI));
              ctx.rotate(sway * (1 - gone) + side * 0.9 * gone);
              ctx.globalAlpha = was * come * (1 - gone);
              if (side) {
                ctx.beginPath();
                ctx.rect(side < 0 ? -60 : 0, -10, 60, 120);
                ctx.clip();
              }
              ctx.scale(full, 0.5 + full * 0.5);
              h.pic('buddy/lanternmoth_cocoon', 0, 88);
              if (side <= 0) {
                ctx.fillStyle = '#C8283A';
                ctx.fillRect(-0.9, -12, 1.8, 16);
              }
              if (lit < 1) {
                ctx.globalAlpha *= 0.72 * (1 - lit);
                ctx.fillStyle = '#1C0C38';
                ctx.beginPath();
                ctx.ellipse(0, HANG, 35, 42, 0, 0, TAU);
                ctx.fill();
                ctx.globalAlpha = was * come;
              }
              if (!side) shadow(t);
              ctx.restore();
            }
          }
          h.pic('buddy/lanternmoth_bough', 88 - half, HOOK + 9 - 60 * leave, 0.02 * Math.sin(t * 1.1) + 0.03 * jolt(t, OPEN, 0.8, 3), Math.max(1.05, half / 80), undefined, come, -90, -26);

          // one firefly, tired, looks for a bed
          const seek = span(t, 0.2, LIT);
          if (seek > 0 && seek < 1) {
            for (let i = 0; i < 6; i++) {
              const u = clamp(seek - i * 0.022, 0, 1);
              const e = easeInOut(u);
              const x = (1 - e) * (half * 0.9 - 60 * Math.sin(u * 7)) + 5 * Math.sin(u * 16) * (1 - e);
              const y = -34 + (HOOK + HANG + 34) * e + 26 * Math.sin(u * 7.4) * (1 - e);
              h.pic('buddy/lanternmoth_flyA', x + 46, y + 96, 0, (i ? 0.8 - i * 0.1 : 1.6) * (1 + 0.2 * Math.sin(t * 9)), undefined, (i ? 0.4 - 0.06 * i : 1) * (1 - span(seek, 0.95, 1)), -46, -96);
            }
          }

          if (t >= OPEN) {
            const down = easeInOut(span(t, OPEN + 0.1, OPEN + 0.95));
            const size = 0.62 + 0.38 * easeOutBack(span(t, OPEN, OPEN + 0.6), 1.3);
            const y = -58 + 50 * down - 5 * Math.sin(down * Math.PI);
            eyes[4] = 1 - easeOutBack(span(t, OPEN + 0.42, OPEN + 0.6), 1.1) + hold(span(t, 3.98, 4.12), 0.4);
            const cheer = span(t, LAMP + 0.02, LAMP + 0.18) * (1 - span(t, 5.35, 5.65));
            h.shade(-6, 2, 30 * down, 8);
            h.shine(4, y - 54, 118, 0.4 + 0.5 * boom, 0);
            h.buddy(act, 9, y, cheer > 0 ? 'cheer' : 'idle', 'idle', cheer > 0 ? cheer : 1, t, size, 0.12 * Math.sin(down * TAU) * (1 - down));
            const flash = t < LAMP ? 0 : 1 - span(t, LAMP, LAMP + 0.8);
            if (flash > 0) h.shine(50, -72, 56, 0.7 * flash, 0);
          }
          // petals, more of them when the bough is shaken
          const fall = Math.max(0.5 * come, span(t, OPEN, OPEN + 0.3));
          ctx.fillStyle = '#FFB4CC';
          const tall = low - top;
          for (let i = 0; i < 26; i++) {
            if (i > 8 && t < OPEN) break;
            const u = t * (20 + 16 * noise(i)) + noise(i + 60) * tall;
            const y = top + (u % tall);
            const x = -half + ((noise(i + 90) * half * 2 + t * 9) % (half * 2)) + 8 * Math.sin(t * 1.6 + i);
            const q = 1.3 + 1.5 * noise(i + 30);
            ctx.globalAlpha = was * fall * 0.9;
            ctx.beginPath();
            ctx.ellipse(x, y, q, Math.max(0.3, q * 0.62 * Math.abs(Math.sin(t * 2.4 + i))), t + i, 0, TAU);
            ctx.fill();
          }
          ctx.globalAlpha = was;
        },
      });
    },
  },
};

const lanternmoth: BuddySkin = {
  id: 'lanternmoth',
  buddy: 'lamplighter',
  name: 'Lantern Moth',
  blurb: 'In love with a lantern, and bumps into it every evening.',
  rarity: 'EPIC',
  module,
  strike(ctx, x, y, age, r) {
    const p = clamp(age / 0.65, 0, 1);
    if (p >= 1) return;
    // four wings of light open over the blow, and the fireflies in it fly up
    const was = ctx.globalAlpha;
    const open = easeOutBack(clamp(age / 0.22, 0, 1), 1.7) * (1 - 0.25 * Math.sin(p * Math.PI * 3) * p);
    const fade = 1 - p * p;
    ctx.save();
    ctx.translate(x, y - r * 0.14 * p);
    ctx.globalCompositeOperation = 'lighter';
    for (let pass = 0; pass < 3; pass++) {
      const q = (r / 40) * [1, 0.72, 0.42][pass]!;
      ctx.fillStyle = ['#8A2C9C', '#F0502C', '#FFD468'][pass]!;
      ctx.globalAlpha = was * fade * [0.6, 0.62, 0.8][pass]!;
      ctx.beginPath();
      for (const side of [-1, 1]) {
        const o = side * q * open;
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(8 * o, -22 * q, 30 * o, -36 * q, 38 * o, -28 * q);
        ctx.bezierCurveTo(40 * o, -14 * q, 28 * o, -2 * q, 12 * o, 0);
        ctx.bezierCurveTo(28 * o, 2 * q, 28 * o, 15 * q, 18 * o, 24 * q);
        ctx.bezierCurveTo(12 * o, 18 * q, 5 * o, 10 * q, 0, 0);
      }
      ctx.fill();
    }
    ctx.lineWidth = Math.max(0.8, r * 0.022);
    ctx.strokeStyle = '#FFE9A8';
    ctx.globalAlpha = was * fade;
    ctx.stroke();
    for (let i = 0; i < 14; i++) {
      const a = noise(i) * TAU;
      const d = r * (0.12 + 0.75 * noise(i + 9)) * easeOutCubic(p);
      const px = Math.cos(a) * d + r * 0.05 * Math.sin(age * 14 + i);
      const py = Math.sin(a) * d * 0.7 - r * 0.6 * p * p;
      const q = r * 0.03 * (1 - 0.6 * p) * (1 + 0.4 * Math.sin(age * 30 + i));
      ctx.fillStyle = '#FF9A2E';
      ctx.globalAlpha = was * fade * 0.35;
      ctx.beginPath();
      ctx.arc(px, py, q * 2.4, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#FFF6D0';
      ctx.globalAlpha = was * fade;
      ctx.beginPath();
      ctx.arc(px, py, q, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = was;
  },
  debut: module.hatch,
};
export default lanternmoth;
