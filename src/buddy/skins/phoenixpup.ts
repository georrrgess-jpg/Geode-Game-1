/** The Phoenix Pup: Emberpup, the morning after. His ears became wings, and he is still sorry about the rug. */
import * as B from './_boxesD';
import { sprite } from '../../render/sprites';
import { acting, clamp, CUSHION, easeInOut, easeOutBack, easeOutCubic, jolt, play, SEAT, span, TAU, type Hatch } from '../cast/_hatch';
import { breath, FOLDED, habit, hold, smooth, type BuddyModule, type SetPart } from '../cast/_kit';
import { partsOf } from '../cast/_kitNew';
import type { BuddySkin } from './types';

type Row = [dx: number, dy: number, turn: number, sx: number, sy: number];
const row = (sx = 1, sy = sx): Row => [0, 0, 0, sx, sy];
const size = (r: Row, x: number, y = x): void => {
  r[3] = x;
  r[4] = y;
};

const plume = row(0);
const sparksA = row(0);
const sparksB = row(0);
const ring = row(0);
const heart = row();
const light = { plume, starsA: sparksA, starsB: sparksB, glowring: ring, heart };

/** The wings he hears with: 0 folded back, 1 spread, more on the upstroke. */
function wings(set: SetPart, k: number): void {
  set('earA', 0, 1.5 * (1 - k), -0.62 * (1 - k));
  set('earB', 0, 1.5 * (1 - k), 0.62 * (1 - k));
}
/** Three plumes, one after the other. */
function train(set: SetPart, k: number, t: number, swing = 0.05): void {
  set('tailA', 0, 0, -0.10 * k + swing * Math.sin(t * 1.5));
  set('tailB', 0, 0, swing * Math.sin(t * 1.5 - 0.7));
  set('tailC', 0, 0, 0.12 * k + swing * Math.sin(t * 1.5 - 1.4));
}
/** Sparks go up beside him and go out, two swarms in turn. */
function swarm(set: SetPart, t: number): void {
  for (const [name, r, off, x] of [['starsA', sparksA, 0, -36], ['starsB', sparksB, 0.5, 33]] as const) {
    const u = (t / 3.4 + off) % 1;
    size(r, 0.95 * hold(u, 0.35));
    set(name, x + 5 * Math.sin(u * 5 + off * 9), 6 - 62 * u, 0.25 * Math.sin(u * 4));
  }
}

const phoenixpup: BuddyModule = {
  id: 'phoenixpup',
  pack: 'buddy-phoenixpup',
  size: 0.94,
  parts: partsOf(B, 'phoenixpup', [
    // the halo goes where his head goes: it is the neck of the figure
    ['aura', null, 'aura'], ['halo', 'aura'], ['tailC', 'aura'], ['tailB', 'aura'], ['tailA', 'aura'], ['starsB', null], ['legC', 'aura'], ['legD', 'aura'],
    ['glowring', null, 'effect'], ['body', 'aura'], ['legA', 'aura'], ['legB', 'aura'], ['outfit', 'body', 'outfit'], ['heart', 'body'], ['earA', 'halo'], ['earB', 'halo'],
    ['head', 'halo'], ['lids', 'head'], ['muzzle', 'head'], ['tongue', 'head'], ['grin', 'head'], ['starsA', null], ['plume', null],
  ]),
  poses: {
    idle: { ...light, lids: FOLDED, grin: FOLDED },
    blink: { ...light, grin: FOLDED },
    windup: {
      // chest down, wings high, the whole train up
      ...light, aura: [-10, 0, -0.03], halo: [-3, 9, -0.07], body: [-1, 3, 0.05], legA: [3, 0, -0.32], legB: [4, 0, -0.32], legC: [-2, 0, 0.05], legD: [-2, 0, 0.05],
      tailA: [0, -3, 0.28], tailB: [0, -3, 0.3], tailC: [0, -3, 0.3], earA: [0, -2, 0.42], earB: [0, -2, -0.34], lids: [0, 0, 0, 1, 0.42], grin: FOLDED, tongue: [0, 0, 0, 1, 0],
    },
    hit: {
      ...light, aura: [24, -5, 0.16], halo: [11, 7, 0.1], body: [4, 0, 0], legA: [2, 1, -0.75], legB: [6, 2, -0.7], legC: [-3, 3, 0.5], legD: [-2, 3, 0.45],
      tailA: [2, 0, -0.16], tailB: [2, 0, -0.24], tailC: [2, 0, -0.34], earA: [0, 2, -0.72], earB: [0, 2, -0.62], lids: [0, 0, 0, 1, 0.45],
    },
    cheer: {
      ...light, aura: [0, -11, 0], halo: [0, -3, -0.05], legA: [0, 0, 0.5], legB: [0, 0, -0.55], legC: [0, 5, 0.12], legD: [0, 5, -0.12],
      tailA: [0, 0, -0.16], tailB: [0, 0, 0.04], tailC: [0, 0, 0.2], earA: [0, -2, 0.2], earB: [0, -2, -0.2],
    },
  },
  tip: [54, -40],
  live(t, set) {
    const b = breath(t, 2.4);
    set('body', 0, 0.6 * b, 0);
    set('halo', 0, 1.1 * b, 0.025 * breath(t, 4.8));
    train(set, 0.4 * breath(t, 4.8), t);
    swarm(set, t);
    // the sun on his collar beats: twice, and a rest
    const beat = (t / 1.2) % 1;
    size(heart, 1 + 0.10 * hold(clamp(beat / 0.22, 0, 1), 0.4) + 0.07 * hold(clamp((beat - 0.26) / 0.22, 0, 1), 0.4));
    size(plume, 0);
    const p = habit(t, 11, 4.8);
    // every feather a little for itself: wings are never quite still
    let open = 0.94 + 0.05 * Math.sin(t * 1.9) + 0.012 * Math.sin(t * 9);
    if (p >= 0) {
      // he stretches his wings with two soft beats, and a feather comes loose
      open += 0.42 * Math.sin(clamp(p / 0.26, 0, 1) * TAU * 2) * hold(clamp(p / 0.26, 0, 1), 0.2);
      set('aura', 0, -5 * Math.max(0, Math.sin(clamp((p - 0.03) / 0.26, 0, 1) * TAU * 2)), 0);
      const fall = clamp((p - 0.22) / 0.48, 0, 1);
      if (fall > 0 && p < 0.84) {
        const x = 48 - 14 * fall + 10 * Math.sin(fall * 10);
        const y = -62 + 70 * fall - 7 * Math.abs(Math.cos(fall * 10));
        set('plume', x, y + 24, 0.7 * Math.cos(fall * 10));
        const eye = smooth(fall * 5) * (1 - smooth((p - 0.8) / 0.1));
        set('halo', 5 * eye, (1.5 + 6 * fall) * eye, (0.02 + 0.12 * fall) * eye);
        // under his paw it goes out in one bright puff
        const pat = smooth((p - 0.66) / 0.06) * (1 - smooth((p - 0.8) / 0.05));
        const got = smooth((p - 0.72) / 0.03);
        set('legB', 5 * pat, -9 * pat * (1 - got), -0.42 * pat * (1 - 0.6 * got));
        size(plume, 0.9 * smooth(fall * 6) * (1 - got));
        if (got > 0) {
          size(sparksB, 1.25 * hold(clamp((p - 0.72) / 0.12, 0, 1), 0.3));
          sparksB[0] = 4;
          sparksB[1] = 30 - 40 * (p - 0.72);
        }
      } else sparksB[0] = sparksB[1] = 0;
      const proud = hold(clamp((p - 0.82) / 0.18, 0, 1), 0.3);
      set('halo', 0, -3 * proud, -0.07 * proud);
      open += 0.14 * proud;
    } else sparksB[0] = sparksB[1] = 0;
    wings(set, open);
  },
  trick(t, set) {
    // up on his ears: two great beats, a ring of fire on the floor, and down again like a feather
    const p = clamp(t / 0.8, 0, 1);
    const up = Math.sin(p * Math.PI);
    const beat = Math.sin(p * TAU * 2.5 + 0.6);
    wings(set, 1 + 0.75 * beat * hold(p, 0.15));
    set('aura', 0, -24 * up ** 0.8, 0.07 * Math.sin(p * TAU));
    for (const [leg, turn] of [['legA', 0.4], ['legB', -0.35], ['legC', 0.3], ['legD', -0.3]] as const) set(leg, 0, 3 * up, turn * up);
    train(set, 2.6 * up, t * 3, 0.1 * up);
    set('halo', 0, 0, -0.06 * up);
    size(ring, 0.25 + 1.05 * easeOutCubic(p));
  },
  hatch: {
    seconds: 6.8,
    assets: [CUSHION, 'buddyhatch/phoenixpup_ash', 'buddyhatch/phoenixpup_ember', 'buddyhatch/phoenixpup_wing', 'buddyhatch/phoenixpup_fire', 'buddy/phoenixpup_plume', 'buddy/phoenixpup_halo'],
    build(s) {
      const { ctx, w, h: high } = s;
      const k = Math.min(w / 184, (high * 0.94) / 178);
      const half = w / 2 / k;
      const top = -(high * 0.5 + 72 * k) / k;
      const low = (high * 0.5 - 72 * k) / k;
      const far = Math.hypot(half, top) + 20;
      const down = (from: number, to: number, stops: readonly (readonly [number, string])[]): CanvasGradient => {
        const g = ctx.createLinearGradient(0, from, 0, to);
        for (const [q, c] of stops) g.addColorStop(q, c);
        return g;
      };
      const night = down(top, 0, [[0, '#120A2C'], [0.55, '#3A1A4C'], [0.85, '#7A2C4C'], [1, '#A8443C']]);
      const morning = down(top, 0, [[0, '#3C58C8'], [0.3, '#A078D8'], [0.55, '#FF8C8C'], [0.8, '#FFBE64'], [1, '#FFF0B0']]);
      const disc = down(-190, -60, [[0, '#FFFBE0'], [0.6, '#FFE27A'], [1, '#FFA63C']]);
      const beam = ctx.createRadialGradient(0, 0, 10, 0, 0, far);
      for (const [q, c] of [[0, 'rgba(255,244,190,0.6)'], [0.4, 'rgba(255,226,140,0.26)'], [1, 'rgba(255,200,120,0)']] as const) beam.addColorStop(q, c);
      /** Three rows of hills, far to near: their heights from left to right, dark and in the morning. */
      const hills = [
        { y: [-74, -96, -70, -52, -78, -104, -72], dark: down(-104, -20, [[0, '#4A2450'], [1, '#6E3050']]), lit: down(-104, -20, [[0, '#C86C9C'], [1, '#FFB48C']]) },
        { y: [-60, -44, -56, -34, -38, -58, -66], dark: down(-66, -10, [[0, '#34183C'], [1, '#54243C']]), lit: down(-66, -10, [[0, '#A04878'], [1, '#F08464']]) },
        { y: [-22, -30, -20, -15, -18, -29, -24], dark: down(-30, low, [[0, '#2A1428'], [1, '#140812']]), lit: down(-30, low, [[0, '#D8683C'], [0.16, '#94383C'], [1, '#3C1430']]) },
      ];
      const ridge = (y: readonly number[]): void => {
        ctx.beginPath();
        ctx.moveTo(-half - 2, low);
        ctx.lineTo(-half - 2, y[0]!);
        for (let i = 1; i < y.length; i++) {
          const x = -half + ((half * 2) / (y.length - 1)) * i;
          const mid = x - half / (y.length - 1);
          ctx.quadraticCurveTo(mid - 3, (y[i - 1]! + y[i]!) / 2 - 5, x + (i === y.length - 1 ? 2 : 0), y[i]!);
        }
        ctx.lineTo(half + 2, low);
        ctx.fill();
      };
      let at = 0;
      const shut = [0, 0, 0, 1, 1] as Row;
      const RISE = 2.5;
      const FOLD = 3.72;
      const OUT = 4.12;
      const act = acting(phoenixpup, (t, set) => {
        const spread = easeOutBack(span(at, OUT + 0.42, OUT + 0.86), 1.6);
        const shake = jolt(at, OUT + 0.95, 0.5, 6);
        wings(set, -0.5 + 1.45 * spread + 0.05 * Math.sin(t * 2) + 0.3 * shake + 0.5 * Math.sin(span(at, 5.5, 6.3) * TAU * 3) * hold(span(at, 5.5, 6.3), 0.2));
        train(set, 0.3 - 2.4 * (1 - easeOutBack(span(at, OUT + 0.2, OUT + 0.7), 1.3)), t);
        set('halo', 0, 1.1 * breath(t, 1.7) + 9 * (1 - spread), 0.13 * (1 - spread) + 0.10 * shake);
        set('body', 0, 0.6 * breath(t, 1.7), 0);
        size(heart, 1 + 0.12 * Math.abs(Math.sin(t * 4)));
        size(plume, 0);
        swarm(set, t);
        shut[4] = 1 - easeOutBack(span(at, OUT + 0.62, OUT + 0.76), 1.1);
      }, {
        idle: { ...light, lids: shut, grin: FOLDED },
        cheer: { ...phoenixpup.poses.cheer, aura: [0, 0, 0], lids: FOLDED },
      });
      /** How far the fire is in the heap: three breaths of it. */
      const BEATS = [1.36, 1.78, 2.14] as const;
      const heat = (t: number): number => {
        let v = 0;
        for (const b of BEATS) v += 0.3 * easeOutCubic(span(t, b, b + 0.2)) - 0.12 * span(t, b + 0.2, b + 0.4);
        return clamp(v + 0.5 * span(t, 2.3, RISE), 0, 1);
      };
      const feathers = Array.from({ length: 18 }, (_, i) => ({
        a: -Math.PI * (0.06 + 0.88 * ((i * 0.618) % 1)), far: 62 + 52 * ((i * 0.37) % 1), spin: (i % 2 ? 1 : -1) * (1.5 + ((i * 0.71) % 1) * 3), big: 0.7 + 0.6 * ((i * 0.53) % 1), sway: i * 1.7,
      }));

      return play(s, {
        seconds: 6.8,
        moments: [1.0, 3.35, 6.7],
        glow: '#FF9A3C',
        colours: ['#FFD25A', '#FF6A12', '#C9BEBA', '#FFF3C4'],
        cues: [
          [0.05, (h) => h.stage.sound('introDusk')],
          [1.24, (h) => (h.stage.sound('starLand'), h.burst('spark', 6, 0, -SEAT - 28, 50, 60, 4, 0.8, 0, 16))],
          ...BEATS.map((b, i) => [b, (h: Hatch) => {
            h.stage.sound('step');
            h.stage.buzz(12 + 8 * i);
            h.burst('spark', 6 + 5 * i, 0, -SEAT - 12, 90, 90 + 30 * i, 4, 0.9, i % 2, 60);
            h.burst('ring', 1, 0, -SEAT - 14, 0, 0, 34 + 16 * i, 0.5, 1);
          }] as const),
          [RISE, (h) => {
            h.stage.sound('introRise');
            h.stage.buzz([30, 30, 50]);
            h.burst('dust', 16, 0, -SEAT - 8, 190, 60, 10, 1, 0, 60);
            h.burst('chip', 12, 0, -SEAT - 14, 200, 170, 3.4, 1.1, 2, 50);
            h.burst('spark', 22, 0, -SEAT - 20, 130, 260, 5, 1.2, 0, 50);
          }],
          [RISE + 0.45, (h) => (h.stage.sound('introSweep'), h.stage.sound('skinCelestial'))],
          [FOLD, (h) => h.stage.sound('introSweep')],
          [OUT, (h) => {
            h.stage.sound('introImpact');
            h.stage.sound('buddyHatch');
            h.stage.buzz([24, 40, 60]);
            h.burst('spark', 30, 0, -70, 260, 180, 6, 1.3, 0, 60);
            h.burst('ring', 1, 0, -66, 0, 0, 120, 0.7, 3);
          }],
          [OUT + 0.95, (h) => (h.stage.sound('dustPour'), h.burst('dust', 7, 0, -80, 130, 40, 6, 0.8, 0, 60))],
          [5.5, (h) => (h.stage.sound('buddyCall'), h.burst('spark', 22, 0, -100, 170, 110, 5, 1.1, 0, 90))],
        ],
        draw(h, t) {
          at = t;
          const was = ctx.globalAlpha;
          const hot = heat(t);
          const risen = easeInOut(span(t, RISE, RISE + 0.5));
          const gone = span(t, OUT, OUT + 0.3);
          // his nest lies high in the hills: night at first, and the sun comes up with him
          const come0 = easeInOut(span(t, 0, 0.4));
          const day = easeInOut(span(t, RISE + 0.2, OUT + 0.7));
          const layer = (dark: CanvasGradient, lit: CanvasGradient, paint: () => void): void => {
            ctx.globalAlpha = was * come0;
            ctx.fillStyle = day < 1 ? dark : lit;
            paint();
            if (day <= 0 || day >= 1) return;
            ctx.globalAlpha = was * day;
            ctx.fillStyle = lit;
            paint();
          };
          layer(night, morning, () => ctx.fillRect(-half, top, half * 2, low - top));
          ctx.globalAlpha = was;
          if (day > 0) {
            const sun = -126 + 120 * (1 - day);
            ctx.save();
            ctx.translate(0, sun);
            ctx.rotate(t * 0.05);
            ctx.globalAlpha = was * day;
            ctx.fillStyle = beam;
            ctx.beginPath();
            for (let i = 0; i < 12; i++) {
              ctx.moveTo(0, 0);
              ctx.arc(0, 0, far * 1.3, (i / 12) * TAU, (i / 12) * TAU + 0.2 + 0.08 * (i % 2));
            }
            ctx.fill();
            ctx.restore();
            h.shine(0, sun, 110, 0.7 * day, 3);
            ctx.globalAlpha = was * day;
            ctx.fillStyle = disc;
            ctx.beginPath();
            ctx.arc(0, sun, 60, 0, TAU);
            ctx.fill();
          }
          for (const q of hills) layer(q.dark, q.lit, () => ridge(q.y));
          ctx.globalAlpha = was;
          // the light turns behind him and stays
          const dawn = risen * (1 - span(t, OUT, OUT + 0.7));
          if (dawn > 0) {
            h.shine(0, -74, 150, 0.55 * dawn, 1);
            h.pic('buddy/phoenixpup_halo', 0, -14, t * 0.22, 1.25 + 0.3 * risen, undefined, dawn, 0, -62);
            h.pic('buddy/phoenixpup_halo', 0, -14, -t * 0.15, 0.95 + 0.2 * risen, undefined, 0.8 * dawn, 0, -62);
          }
          h.cushion(jolt(t, RISE, 0.4, 3));

          // the great wings, behind the fire: up out of the heap, wide open, one beat, and round himself
          const open = easeOutBack(span(t, RISE + 0.35, RISE + 0.95), 1.2);
          const fold = easeInOut(span(t, FOLD - 0.1, OUT));
          const wing = (front: boolean): void => {
            if (t < RISE + 0.35 || gone >= 1) return;
            const beat = 0.13 * Math.sin(span(t, RISE + 0.95, FOLD) * TAU);
            const grow = (0.35 + 0.74 * open) * (1 + 0.55 * gone);
            const x = 6 + 6 * open - 20 * fold;
            const y = -SEAT - 46 * open * (1 - fold) - 8 * fold;
            for (const side of front ? [1, -1] : [-1, 1]) {
              ctx.save();
              ctx.translate(side * x, y);
              ctx.scale(side, 1);
              h.pic('buddyhatch/phoenixpup_wing', 0, 0, -1.25 * (1 - open) + 0.12 * open - beat - 0.78 * fold, grow * (1 - 0.3 * fold), grow * (1 - 0.12 * fold), 1 - gone);
              ctx.restore();
            }
          };
          if (fold < 0.5) wing(false);

          // the heap, and the fire in it
          const heap = 1 - 0.35 * risen;
          const swell = 1 + 0.03 * jolt(t, BEATS[0], 0.3, 2) + 0.05 * jolt(t, BEATS[1], 0.3, 2) + 0.07 * jolt(t, BEATS[2], 0.3, 2);
          h.shine(0, -SEAT - 14, 60 + 36 * hot, 0.8 * hot * (1 - 0.5 * gone), 1);
          h.pic('buddyhatch/phoenixpup_ash', 0, -SEAT + 7, 0, swell, heap * swell);
          h.pic('buddyhatch/phoenixpup_ember', 0, -SEAT + 7, 0, swell, heap * swell, hot * (1 - 0.35 * span(t, OUT, OUT + 1.6)) * (0.9 + 0.1 * Math.sin(t * 11)));

          // one feather, the last of the old bird
          if (t < 1.5) {
            const u = span(t, 0.1, 1.24);
            const x = 34 * Math.sin(u * 8.2) * (1 - u) ** 0.6;
            const y = -178 + (178 - SEAT - 27) * u - 10 * Math.abs(Math.cos(u * 8.2)) * (1 - u);
            const k = 1.25 * (1 - span(t, 1.26, 1.44));
            h.shine(x, y, 34, 0.7 * span(t, 0.05, 0.3) * (k / 1.25), 0);
            h.pic('buddy/phoenixpup_plume', x, y + 60, 0.75 * Math.cos(u * 8.2) * (1 - u), k, undefined, span(t, 0.05, 0.25), 0, -60);
          }

          // the fire stands up: three tongues that lick past each other
          const blaze = easeOutBack(span(t, RISE, RISE + 0.4), 1.4) * (1 - easeInOut(span(t, FOLD, OUT)));
          if (blaze > 0.02) {
            for (let i = 0; i < 3; i++) {
              const lick = Math.sin(t * (9 + i * 2.3) + i * 2);
              const side = i === 1 ? -1 : 1;
              const w = (i === 2 ? 0.72 : 1.0) * (0.75 + 0.25 * blaze) * (1 + 0.05 * lick);
              h.pic('buddyhatch/phoenixpup_fire', (i - 1) * 9 * (i === 2 ? 0 : 1), -SEAT + 4, 0.035 * lick, w * side, blaze * (i === 2 ? 0.8 : 1.12 - 0.16 * i) * (1 + 0.07 * Math.sin(t * 13 + i)), i === 2 ? 1 : 0.8);
            }
            h.shine(0, -SEAT - 40, 80, 0.7 * blaze, 0);
          }
          if (fold >= 0.5) wing(true);
          s.light(0.32 * hold(span(t, OUT - 0.08, OUT + 0.4), 0.25));

          // the wings fly apart into feathers, and they snow down until the end
          if (t > OUT) {
            for (const f of feathers) {
              const u = t - OUT;
              const go = 1 - Math.exp(-3.2 * u);
              const x = Math.cos(f.a) * f.far * go + 7 * Math.sin(u * 2.2 + f.sway) * go;
              const y = -72 + Math.sin(f.a) * f.far * 0.8 * go + 15 * u * u ** 0.4;
              h.pic('buddy/phoenixpup_plume', x, y + 60, f.sway + f.spin * go + 0.6 * Math.sin(u * 2.2 + f.sway), f.big * (1 - 0.3 * go), undefined, clamp((-y - 4) / 26, 0, 1) * clamp(2.7 - u, 0, 1), 0, -60);
            }
          }
          const come = span(t, OUT, OUT + 0.16);
          if (come <= 0) return;
          const cheer = span(t, 5.5, 5.64);
          const fly = Math.sin(easeInOut(span(t, 5.5, 6.5)) * Math.PI) * 26;
          const y = -SEAT + 5;
          h.shade(4, y, 45, fly);
          h.shine(0, y - 60 - fly, 96, 0.5 * (1 - span(t, OUT + 0.1, OUT + 0.9)) + 0.14, 0);
          ctx.globalAlpha = was * come;
          h.buddy(act, 6, y - fly, cheer > 0 ? 'cheer' : 'idle', 'idle', cheer > 0 ? cheer * (1 - span(t, 6.4, 6.6) * 0.6) : 1, t, 0.94 + 0.2 * easeOutBack(span(t, OUT, OUT + 0.4), 2));
          ctx.globalAlpha = was;
        },
      });
    },
  },
};

/** A wing of fire opens to either side of the blow, and feathers fly out of it. */
function strike(ctx: CanvasRenderingContext2D, x: number, y: number, age: number, r: number): void {
  const u = age / 0.62;
  if (u >= 1) return;
  const halo = sprite('buddy/phoenixpup_halo');
  const wing = sprite('buddy/phoenixpup_earB');
  const feather = sprite('buddy/phoenixpup_plume');
  const was = ctx.globalAlpha;
  const out = easeOutCubic(u);
  ctx.save();
  ctx.translate(x, y);
  if (halo) {
    const k = r * (0.9 + 1.1 * out);
    ctx.globalAlpha = was * (1 - u) ** 1.4;
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(halo, -k, -k, k * 2, k * 2);
    ctx.globalCompositeOperation = 'source-over';
  }
  if (wing) {
    const open = easeOutBack(clamp(u / 0.4, 0, 1), 1.6);
    const h = r * 1.4;
    const w = (h * wing.width) / wing.height;
    ctx.globalAlpha = was * clamp((1 - u) * 2.2, 0, 1);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side * (0.4 + 0.6 * open), 0.4 + 0.6 * open);
      ctx.rotate(-0.9 + 0.95 * open);
      ctx.drawImage(wing, 0, 0, wing.width, wing.height * 0.82, -w * 0.18, -h * 0.92, w, h * 0.82);
      ctx.restore();
    }
  }
  if (halo) {
    // the light sits where the two wings meet
    const k = r * 0.62 * (1 - 0.4 * u);
    ctx.globalAlpha = was * clamp((1 - u) * 2.2, 0, 1);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 2; i++) ctx.drawImage(halo, -k, -k * 1.1, k * 2, k * 2);
    ctx.globalCompositeOperation = 'source-over';
  }
  if (feather) {
    const w = r * 0.46;
    const h = (w * feather.height) / feather.width;
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI * (0.02 + (0.96 * i) / 6);
      const far = r * (0.25 + (1.1 + 0.25 * (i % 2)) * out);
      ctx.save();
      ctx.globalAlpha = was * clamp((1 - u) * 1.8, 0, 1);
      ctx.translate(Math.cos(a) * far, Math.sin(a) * far + r * 0.55 * u * u);
      ctx.rotate(a + 0.45 + (i % 2 ? 1.4 : -1.1) * u);
      ctx.drawImage(feather, -w / 2, -h / 2, w, h);
      ctx.restore();
    }
  }
  ctx.restore();
}

const skin: BuddySkin = {
  id: 'phoenixpup', buddy: 'emberpup', name: 'Phoenix Pup', blurb: 'He hears with his wings, and every morning he is new.',
  rarity: 'CELESTIAL', module: phoenixpup, strike, debut: phoenixpup.hatch,
};
export default skin;
