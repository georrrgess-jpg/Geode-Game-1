/** The Floating Isle: a turtle as old as the sea who carries a whole small world, with a sun and a moon of its own. */
import * as B from './_boxesD';
import { sprite } from '../../render/sprites';
import { acting, clamp, CUSHION, easeInOut, easeOutBack, easeOutCubic, jolt, play, SEAT, span, TAU, type Hatch } from '../cast/_hatch';
import { breath, FOLDED, habit, hold, smooth, type BuddyModule, type SetPart } from '../cast/_kit';
import { partsOf } from '../cast/_kitNew';
import type { BuddySkin } from './types';

type Row = [dx: number, dy: number, turn: number, sx: number, sy: number];
const row = (sx = 1, sy = sx): Row => [0, 0, 0, sx, sy];
const size = (r: Row, k: number): void => {
  r[3] = r[4] = k;
};
const HUES = ['#FF2A4A', '#FF7A1A', '#FFC81E', '#1ED878', '#1AD6DC', '#2A78FF', '#8E46FF', '#FF46C0', '#FFF2C8'] as const;

const sunB = row();
const sunF = row(0);
const moonB = row(0);
const moonF = row();
const glint = row(0);
const fallA = row(0);
const fallB = row(0);
const fall = row();
const spray = row();
const bow = row(0);
const wave = row(0);
const petalsA = row(0);
const petalsB = row(0);
const lids = row(1, 0);
const none = [0, 0, 0, 0, 0] as const;
/** The foam goes up with the water when he rears. */
const high: Row = [0, -7, 0, 1.05, 1.15];
const sky = {
  sunB, sunF, sunS: none, moonB, moonF, starsglint: glint, fall, fallA, fallB, spray, glowbow: bow, glowwave: wave, glowpetalsA: petalsA, glowpetalsB: petalsB,
};

/** The nine places on his ring and on his brow (art/buddyskin_d.py notes them). */
const PLACES = [[-64, -45], [-56, -43], [-44, -42], [-28, -41], [12, -56], [40, -43], [52, -45], [59, -46], [61, -49]] as const;

/** Where the sun is on its way, so that the trick sends it on from there. */
let day = 0;
function lamp(set: SetPart, a: number, back: Row, front: Row, b: string, f: string, big: number): void {
  const behind = Math.sin(a) < 0;
  size(back, behind ? 0.84 * big : 0);
  size(front, behind ? 0 : (1 + 0.12 * Math.sin(a)) * big);
  const x = 2 + 49 * Math.cos(a);
  const y = -9 + 11 * Math.sin(a);
  set(b, x, y, 0);
  set(f, x, y, 0);
}
/** Sun and moon chase each other round the temple. */
function heavens(set: SetPart, a: number, t: number, big = 1): void {
  lamp(set, a, sunB, sunF, 'sunB', 'sunF', big);
  lamp(set, a + Math.PI, moonB, moonF, 'moonB', 'moonF', big);
  set('sunB', 0, 0, t * 0.5);
  set('sunF', 0, 0, t * 0.5);
}
/** The water runs: two threads go down one after the other, and it foams below. */
function water(set: SetPart, t: number, k = 1): void {
  for (let i = 0; i < 2; i++) {
    const u = (t * 1.15 + i * 0.5) % 1;
    const r = i ? fallB : fallA;
    r[3] = k * hold(u, 0.2);
    r[4] = k * (0.5 + 1.1 * hold(u, 0.3));
    const y = -22 + 68 * u ** 1.3;
    set(i ? 'fallB' : 'fallA', -7 + 9 * Math.min(1, u * 1.7), y, 0);
  }
  fall[3] = 1 + 0.02 * Math.sin(t * 9);
  spray[3] = 1 + 0.05 * Math.sin(t * 5.2);
  spray[4] = 1 + 0.10 * Math.sin(t * 7.1 + 1);
}
function lightOn(set: SetPart, i: number, k: number, t: number): void {
  size(glint, k);
  set('starsglint', PLACES[i]![0], PLACES[i]![1] + 50, t * 0.8);
}
/** Petals go with the wind: from the tree across the sky, `u` 0..1. */
function wind(set: SetPart, u: number, k = 1): void {
  size(petalsA, 1.2 * k * hold(u, 0.25));
  size(petalsB, 1.1 * k * hold(clamp(u * 1.25 - 0.25, 0, 1), 0.25));
  set('glowpetalsA', -14 + 70 * u, 6 + 26 * u + 5 * Math.sin(u * 9), 0.9 * u);
  set('glowpetalsB', -22 + 66 * u, -4 + 40 * u + 5 * Math.sin(u * 8 + 2), -0.7 * u);
}
/** What the small isles do by themselves. */
function drift(set: SetPart, t: number): void {
  set('isleA', 1.2 * Math.sin(t * 0.7), 2.6 * Math.sin(t * 1.1), 0.03 * Math.sin(t * 0.8));
  set('isleB', 1.2 * Math.sin(t * 0.6 + 2), 2.6 * Math.sin(t * 1.0 + 2), 0.03 * Math.sin(t * 0.9 + 1));
  set('cloudB', 2 * Math.sin(t * 0.5), 0, 0);
  set('halo', 0, 0, 0.05 * t);
}

const worldturtle: BuddyModule = {
  id: 'worldturtle',
  pack: 'buddy-worldturtle',
  size: 1.05,
  parts: partsOf(B, 'worldturtle', [
    ['aura', null, 'aura'], ['halo', 'aura'], ['glowbow', 'aura'], ['glowwave', null, 'effect'], ['sunB', 'aura'], ['moonB', 'aura'], ['isleA', 'aura'], ['isleB', 'aura'],
    ['legL', null], ['legR', null], ['body', 'aura'], ['isle', 'body'], ['temple', 'isle'], ['tree', 'isle'], ['cloudB', null],
    ['armL', 'aura'], ['fall', 'body'], ['fallA', 'fall'], ['fallB', 'fall'], ['spray', null], ['armR', 'aura'], ['outfit', 'body', 'outfit'],
    ['head', 'aura'], ['lids', 'head'], ['grin', 'head'], ['moonF', 'aura'], ['sunF', 'aura'], ['sunS', 'aura'], ['glowpetalsA', 'aura'], ['glowpetalsB', 'aura'], ['starsglint', 'aura'],
  ]),
  poses: {
    idle: { ...sky, lids, grin: FOLDED },
    blink: { ...sky, grin: FOLDED },
    windup: {
      // he rears up, and the sun comes to his foot
      ...sky, sunB: none, sunF: none, sunS: [62, 12, -0.6, 1.5, 1.5], aura: [-6, -3, -0.10], spray: [-3, -8, 0, 1.05, 1.2], lids: [0, 0, 0, 1, 0.34], grin: FOLDED, armR: [4, -10, -2.05], armL: [-1, 0, 0.12], head: [-3, -2, -0.06],
      isleA: [-2, -4, -0.1], isleB: [0, -6, -0.1], tree: [0, 0, -0.08],
    },
    hit: {
      // and down it goes, with the weight of a world behind it
      ...sky, sunB: none, sunF: none, sunS: [70, 66, 1.4, 1.7, 1.7], aura: [6, 3, 0.09], lids: [0, 0, 0, 1, 0.3], grin: FOLDED, armR: [5, -4, -0.9], armL: [0, 0, -0.06], head: [5, 2, 0.08],
      isleA: [2, 5, 0.12], isleB: [2, 7, 0.12], tree: [0, 0, 0.12],
    },
    cheer: {
      ...sky, aura: [0, -7, 0], spray: high, armR: [3, -9, -2.2], armL: [-3, -9, 2.2], head: [0, -3, 0.04], isleA: [-2, -5, -0.08], isleB: [2, -5, 0.08],
    },
  },
  tip: [73, -28],
  live(t, set) {
    const b = breath(t, 4);
    set('body', 0, 0.7 * b, 0);
    set('isle', 0, 0.3 * b, 0);
    set('tree', 0, 0, 0.03 * Math.sin(t * 1.3) + 0.012 * Math.sin(t * 3.7));
    set('armL', 0, 0.3 * b, 0);
    set('armR', 0, 0.3 * b, 0);
    set('head', 0.6 * breath(t, 8), 1.1 * breath(t - 0.5, 4), 0.016 * breath(t, 8));
    heavens(set, (day = (t / 9) * TAU), t);
    water(set, t);
    drift(set, t);
    size(bow, 0);
    size(wave, 0);
    lids[4] = 0;
    const p = habit(t, 12, 4.8, 0.5);
    if (p < 0) {
      size(petalsA, 0);
      size(petalsB, 0);
      // a light goes round the nine places
      const step = (t / 0.6) % 14;
      const i = Math.floor(step);
      size(glint, 0);
      if (i < 9) lightOn(set, i, 0.8 * hold(step - i, 0.45), t);
      return;
    }
    // he draws his head in and naps; then out it comes, the wind takes the petals, and a rainbow stands over the isle
    const inn = smooth(p / 0.16) * (1 - smooth((p - 0.40) / 0.05));
    const out = jolt(p, 0.45, 0.34, 3);
    set('head', -1 * inn, 9 * inn - 5 * out, 0.05 * out);
    set('body', 0, 2.4 * inn - 1.6 * out, 0);
    lids[4] = smooth((p - 0.03) / 0.12) * (1 - smooth((p - 0.40) / 0.05));
    set('tree', 0, 0, 0.09 * hold(clamp((p - 0.42) / 0.5, 0, 1), 0.2));
    wind(set, clamp((p - 0.42) / 0.56, 0, 1));
    const arch = smooth((p - 0.46) / 0.2) * (1 - smooth((p - 0.86) / 0.13));
    bow[3] = 0.96 * arch;
    bow[4] = arch;
    const run = clamp((p - 0.50) / 0.42, 0, 0.999) * 9;
    const i = Math.floor(run);
    lightOn(set, i, p > 0.5 ? 1.2 * hold(run - i, 0.4) : 0, t);
  },
  trick(t, set) {
    // the whole world hops: a wave runs out from under it, the sun goes round once, and there is the rainbow
    const p = clamp(t / 0.8, 0, 1);
    const up = Math.sin(clamp(p / 0.42, 0, 1) * Math.PI);
    const land = clamp((p - 0.42) / 0.58, 0, 1);
    const shock = p > 0.42 ? jolt(land, 0, 0.8, 3) : 0;
    set('aura', 0, -13 * up + 3 * shock, 0);
    for (const n of ['legL', 'legR', 'cloudB', 'spray'] as const) set(n, 0, -10 * up, 0);
    set('head', 0, -3 * up + 4 * shock, 0.04 * Math.sin(p * TAU));
    set('armL', 0, 0, 0.5 * up);
    set('armR', 0, 0, -0.5 * up);
    set('isle', 0, -5 * Math.sin(land * Math.PI), 0);
    set('isleA', 0, -8 * Math.sin(land * Math.PI), -0.14 * shock);
    set('isleB', 0, -8 * Math.sin(land * Math.PI), 0.14 * shock);
    set('tree', 0, 0, 0.16 * shock);
    const ring = easeOutCubic(land);
    wave[3] = p > 0.42 ? 1.75 * ring * (1 - smooth((land - 0.7) / 0.3)) : 0;
    wave[4] = wave[3] * 0.3;
    set('glowwave', 0, 16, 0);
    const arch = easeOutBack(clamp(p / 0.4, 0, 1), 1.5) * (1 - smooth((p - 0.85) / 0.15));
    bow[3] = 0.98 * arch;
    bow[4] = arch;
    wind(set, p, 1.1);
    const a = day + TAU * easeInOut(p);
    const behind = Math.sin(a) < 0;
    size(sunB, behind ? 0.95 : 0);
    size(sunF, behind ? 0 : 1.25);
    const dx = 49 * (Math.cos(a) - Math.cos(day));
    const dy = 11 * (Math.sin(a) - Math.sin(day));
    set('sunB', dx, dy, 0);
    set('sunF', dx, dy, 0);
  },
  hatch: {
    seconds: 7,
    assets: [CUSHION, 'buddyhatch/worldturtle_sea', 'buddyhatch/worldturtle_eyes', 'buddy/worldturtle_isleA', 'buddy/worldturtle_isleB', 'buddy/worldturtle_halo', 'buddy/worldturtle_glowwave',
      'buddy/worldturtle_starsglint', 'buddy/worldturtle_moonF', 'buddy/worldturtle_sunF', 'buddy/worldturtle_glowbow', 'buddy/worldturtle_glowpetalsA', 'buddy/worldturtle_glowpetalsB'],
    build(s) {
      const { ctx, w, h: high } = s;
      const k = Math.min(w / 184, (high * 0.94) / 178);
      const half = w / 2 / k;
      const top = -(high * 0.5 + 72 * k) / k;
      const low = (high * 0.5 - 72 * k) / k;
      const far = Math.hypot(half, top) + 20;
      const night = ctx.createLinearGradient(0, top, 0, low);
      for (const [q, c] of [[0, '#040822'], [0.45, '#0E1C54'], [0.72, '#2C3C8A'], [1, '#101A4A']] as const) night.addColorStop(q, c);
      const dawn = ctx.createLinearGradient(0, top, 0, low);
      for (const [q, c] of [[0, '#1C4CC0'], [0.3, '#5C7CEC'], [0.52, '#E88CC8'], [0.7, '#FFB47A'], [0.8, '#FFE49A'], [1, '#E07AA0']] as const) dawn.addColorStop(q, c);
      const beam = ctx.createRadialGradient(0, 0, 6, 0, 0, far);
      beam.addColorStop(0, 'rgba(255,250,214,0.95)');
      beam.addColorStop(0.35, 'rgba(255,226,140,0.42)');
      beam.addColorStop(1, 'rgba(255,200,120,0)');
      const rosy = ctx.createLinearGradient(0, -4, 0, low);
      rosy.addColorStop(0, 'rgba(255,206,160,0)');
      rosy.addColorStop(0.3, 'rgba(255,196,160,0.5)');
      rosy.addColorStop(1, 'rgba(255,120,170,0.35)');
      const jets = HUES.map((c) => {
        const n = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)).join(',');
        const g = ctx.createLinearGradient(0, -150, 0, 0);
        g.addColorStop(0, 'rgba(255,255,255,1)');
        g.addColorStop(0.12, `rgba(${n},1)`);
        g.addColorStop(1, `rgba(${n},0)`);
        return g;
      });
      const stars = Array.from({ length: 40 }, (_, i) => ({
        x: (((i * 0.7549) % 1) * 2 - 1) * half, y: top + ((i * 0.5698 + 0.2) % 1) * -top * 0.86, r: 0.08 + 0.2 * ((i * 0.71) % 1) ** 2, p: i * 1.3,
      }));
      const LOOK = 1.0;
      const JETS = 2.15;
      const RISE = 3.05;
      const UP = 4.55;
      const SUN = 4.75;
      const SEA = -16;

      let at = 0;
      const eyes = row(1, 1);
      const act = acting(worldturtle, (t, set) => {
        const b = breath(t, 3);
        set('head', 0, 1.1 * b + 9 * (1 - easeOutBack(span(at, SUN + 0.25, SUN + 0.6), 1.8)), 0);
        set('body', 0, 0.7 * b, 0);
        const jump = jolt(at, SUN, 0.7, 3);
        set('temple', 0, -4 * jump, 0);
        set('tree', 0, 0, 0.12 * jump + 0.04 * Math.sin(t * 2));
        const open = easeOutBack(span(at, SUN, SUN + 0.5), 2);
        // it shoots out of the dome and takes up its way round
        const go = easeInOut(span(at, SUN + 0.5, SUN + 1.1));
        const a = 0.62 * TAU + 2.0 * Math.max(0, at - SUN - 0.5);
        heavens(set, a, t, at < SUN ? 0 : (0.4 + 0.6 * open) * (2.3 - 1.3 * go));
        const x = 2 + 49 * Math.cos(a);
        const y = -9 + 11 * Math.sin(a);
        for (const n of ['sunB', 'sunF'] as const) set(n, -x * (1 - go), (-y - 30) * (1 - go), 0);
        if (at < SUN + 0.9) moonB[3] = moonB[4] = moonF[3] = moonF[4] = 0;
        water(set, t);
        drift(set, t);
        set('isleA', 0, 60 * (1 - easeOutBack(span(at, RISE + 0.8, UP + 0.1), 1.3)), 0);
        set('isleB', 0, 60 * (1 - easeOutBack(span(at, RISE + 1.0, UP + 0.2), 1.3)), 0);
        const arch = easeOutBack(span(at, SUN + 0.2, SUN + 0.8), 1.2);
        bow[3] = 0.98 * arch;
        bow[4] = arch;
        wind(set, span(at, SUN + 0.3, 6.9), 1.2);
        const run = span(at, SUN + 0.75, SUN + 1.5) * 8.99;
        const i = Math.floor(run);
        lightOn(set, i, at > SUN + 0.75 && at < SUN + 1.5 ? 1.5 * hold(run - i, 0.4) : 0, t);
      }, {
        idle: { ...sky, halo: none, lids: eyes, grin: FOLDED },
        cheer: { ...worldturtle.poses.cheer, halo: none, aura: [0, 0, 0], spray, lids: FOLDED },
      });
      /** One row of the sea of clouds. */
      const bank = (t: number, y: number, k2: number, v: number, alpha = 1): void => {
        const wide = 104 * k2;
        const n = Math.ceil(half / wide) + 1;
        const off = (((t * v) % wide) + wide) % wide;
        for (let i = -n; i <= n; i++) h_.pic('buddyhatch/worldturtle_sea', i * wide + off, y + 1.4 * Math.sin(t * 1.2 + i * 2 + y), 0, k2 * (i % 2 ? -1 : 1), k2, alpha, 0, 0);
      };
      let h_: Hatch;

      return play(s, {
        seconds: 7,
        moments: [1.6, 3.7, 6.9],
        glow: '#FFC860',
        colours: [...HUES.slice(0, 8), '#FFFFFF'],
        cues: [
          [0.02, (h) => h.stage.sound('introDusk')],
          [LOOK, (h) => (h.stage.sound('radiantHush'), h.stage.buzz(16))],
          [JETS - 0.1, (h) => (h.stage.sound('introRise'), h.stage.buzz([20, 40, 30, 30, 50]))],
          ...Array.from({ length: 9 }, (_, i) => [JETS + 0.09 * i, (h: Hatch) => {
            if (i % 2 === 0) h.stage.sound('radiantChime');
            h.burst('spark', 6, (i - 4) * 19, SEA, 40, 190, 5, 1, i, 5);
          }] as const),
          [RISE, (h) => (h.stage.sound('buddyHatch'), h.stage.buzz([60, 20, 60, 20, 80]), h.burst('ring', 1, 0, SEA, 0, 0, 90, 0.9, 8))],
          ...[0.25, 0.6, 0.95, 1.3].map((q) => [RISE + q, (h: Hatch) => {
            h.stage.sound('dustPour');
            for (const x of [-1, 1]) h.burst('spark', 7, x * 52, SEA, 90, 130, 6, 0.9, 4, 14);
          }] as const),
          [SUN, (h) => {
            h.stage.sound('skinPrimordial');
            h.stage.sound('introImpact');
            h.stage.buzz([40, 30, 80]);
            for (let i = 0; i < 9; i++) h.burst('spark', 5, 0, -140, 230, 150, 6, 1.5, i, 24);
            h.burst('ring', 1, 0, -128, 0, 0, 130, 0.8, 2);
          }],
          [SUN + 0.75, (h) => h.stage.sound('radiantChime')],
          [6.1, (h) => {
            h.stage.sound('buddyCall');
            for (let i = 0; i < 9; i++) h.burst('spark', 3, (i - 4) * 17, -70 - 40 * Math.cos((i - 4) * 0.35), 80, 80, 4.6, 1, i, 16);
          }],
        ],
        draw(h, t) {
          at = t;
          h_ = h;
          const was = ctx.globalAlpha;
          const sea = easeInOut(span(t, 0, 0.7));
          const lit = easeOutCubic(span(t, SUN, SUN + 0.8));
          // night over the clouds, and then the morning
          ctx.globalAlpha = was * sea * 0.97;
          ctx.fillStyle = night;
          ctx.fillRect(-half, top, half * 2, low - top);
          ctx.globalAlpha = was * lit * 0.96;
          ctx.fillStyle = dawn;
          if (lit > 0) ctx.fillRect(-half, top, half * 2, low - top);
          ctx.globalAlpha = was;
          for (const q of stars) h.pic('buddy/worldturtle_starsglint', q.x, q.y + 50, 0, q.r * (0.75 + 0.25 * Math.sin(t * 2.6 + q.p)), undefined, sea * (1 - lit) * (0.6 + 0.4 * Math.sin(t * 1.9 + q.p * 2)), 0, -50);
          const set_ = 1 - easeInOut(span(t, RISE, SUN));
          if (set_ > 0) {
            h.shine(-half * 0.55, -128, 40, 0.5 * sea * set_, 8);
            h.pic('buddy/worldturtle_moonF', -half * 0.55, -128 + 103 + 40 * (1 - set_), 0, 2.1, undefined, sea * set_, 0, -103);
          }
          const rise = easeInOut(span(t, RISE, UP)) ** 0.85;
          const y0 = -SEAT + 5 + 172 * (1 - rise);
          if (lit > 0) {
            ctx.globalCompositeOperation = 'lighter';
            ctx.save();
            ctx.translate(0, -126);
            ctx.fillStyle = beam;
            for (let i = 0; i < 14; i++) {
              const a = (i / 14) * TAU + 0.12 * t;
              const open = (i % 2 ? 0.07 : 0.13) * lit;
              ctx.globalAlpha = was * (0.72 - 0.3 * span(t, SUN + 0.8, SUN + 1.8));
              ctx.beginPath();
              ctx.moveTo(0, 0);
              ctx.arc(0, 0, far * 1.4, a - open, a + open);
              ctx.fill();
            }
            ctx.restore();
            ctx.globalCompositeOperation = 'source-over';
            ctx.globalAlpha = was;
            h.pic('buddy/worldturtle_halo', 0, -52, -0.1 * t, 0.4 + 0.9 * lit, undefined, lit, 0, -74);
          }
          // the far clouds
          bank(t, SEA - 12, 0.72, 2.2, sea * 0.75);
          // two small isles nobody thinks anything of
          const quake = t > JETS - 0.2 && t < UP ? 1.3 * Math.sin(t * 47) : 0;
          const gone = 1 - span(t, RISE + 0.1, RISE + 0.6);
          if (gone > 0) {
            h.pic('buddy/worldturtle_isleA', -52 + 63, -70 + 94 + 3 * Math.sin(t * 1.1) + quake, 0, 1.15, undefined, sea * gone, -63, -94);
            h.pic('buddy/worldturtle_isleB', 56 - 64, -88 + 106 + 3 * Math.sin(t + 2) - quake, 0, 1.15, undefined, sea * gone, 64, -106);
          }
          // nine fountains, one for every place
          for (let i = 0; i < 9; i++) {
            const u = span(t, JETS + 0.09 * i, JETS + 0.09 * i + 0.4);
            if (u <= 0 || t > UP) continue;
            const tall = easeOutCubic(u) * (0.72 + 0.28 * Math.cos((i - 4) * 0.36)) * (1 - easeInOut(span(t, RISE + 0.3, UP - 0.3)));
            const wob = 1 + 0.12 * Math.sin(t * 21 + i * 2);
            ctx.save();
            ctx.translate((i - 4) * 19, SEA + 4);
            ctx.scale(wob, Math.max(0.001, tall));
            ctx.globalAlpha = was * 0.92;
            ctx.fillStyle = jets[i]!;
            ctx.beginPath();
            ctx.moveTo(-6, 0);
            ctx.quadraticCurveTo(-1.6, -60, -3.4, -132);
            ctx.arc(0, -134, 3.6, Math.PI, 0);
            ctx.quadraticCurveTo(1.6, -60, 6, 0);
            ctx.fill();
            ctx.restore();
            if (tall > 0.05) h.shine((i - 4) * 19, SEA - 130 * tall, 15, 0.9, i);
          }
          ctx.globalAlpha = was;

          if (t > RISE) {
            // the world comes up
            const cheer = span(t, 6.1, 6.24);
            const hop = Math.sin(span(t, 6.1, 6.5) * Math.PI) * 8;
            eyes[4] = 1 - easeOutBack(span(t, SUN + 0.5, SUN + 0.66), 1.1) + hold(span(t, SUN + 0.95, SUN + 1.1), 0.4);
            ctx.save();
            ctx.translate(quake * 0.5, y0 + SEAT - 5);
            h.cushion(0);
            ctx.restore();
            if (rise > 0.98) h.shade(0, y0, 52, hop);
            h.buddy(act, quake * 0.5, y0 - hop, cheer > 0 ? 'cheer' : 'idle', 'idle', cheer > 0 ? cheer : 1, t, 0.92);
          }
          const flash = span(t, SUN, SUN + 0.8);
          if (flash > 0 && flash < 1) h.shine(0, -128, 130, 1 - flash, 2);

          // something stirs below: a light, and two eyes as large as lakes
          const look = easeOutBack(span(t, LOOK, LOOK + 0.3), 1.2) * (1 - 0.96 * hold(span(t, LOOK + 0.62, LOOK + 0.8), 0.4)) * (1 - easeInOut(span(t, JETS - 0.25, JETS)));
          const bulge = 9 * easeInOut(span(t, 0.6, 1.3)) * (1 - span(t, UP, UP + 0.6));
          const part = 34 * hold(span(t, RISE - 0.1, UP + 0.5), 0.3);
          bank(t + 9, SEA + 4 - bulge * 0.6, 0.95, -3, sea);
          if (look > 0) {
            h.shine(0, SEA + 1, 76, 0.75 * Math.min(1, look), 4);
            h.pic('buddyhatch/worldturtle_eyes', 3 * Math.sin(span(t, LOOK + 0.3, LOOK + 1.1) * TAU), SEA + 2 - bulge, 0, 1.15, 1.15 * look, 1, 0, 0);
          }
          // the near clouds lie over him, and give way when he comes
          for (let i = 0; i < 8; i++) {
            const y = SEA + 27 + i * 27 - bulge * (1 - i * 0.3 > 0 ? 1 - i * 0.3 : 0) + 0.3 * part + 8 * lit;
            if (y < low + 24) bank(t + i * 7, y, 1.2 + 0.08 * i, i % 2 ? -4 : 4, sea);
          }
          if (lit > 0) {
            ctx.globalAlpha = was * lit;
            ctx.fillStyle = rosy;
            ctx.fillRect(-half, -4, half * 2, low + 4);
            ctx.globalAlpha = was;
          }
          for (let i = 0; i < 2; i++) {
            const u = span(t, RISE + 0.1 + 0.55 * i, RISE + 1.1 + 0.55 * i);
            if (u > 0 && u < 1) h.pic('buddy/worldturtle_glowwave', 0, SEA + 26, 0, 0.5 + 2.1 * easeOutCubic(u), (0.5 + 2.1 * easeOutCubic(u)) * 0.26, 1 - u ** 2, 0, -20);
          }
          s.light(0.35 * hold(span(t, SUN - 0.06, SUN + 0.42), 0.25));
        },
      });
    },
  },
};

/** A small sun comes down on the rock: rays, a wave of sea water on both sides, petals. */
function strike(ctx: CanvasRenderingContext2D, x: number, y: number, age: number, r: number): void {
  const u = age / 0.68;
  if (u >= 1) return;
  const out = easeOutCubic(u);
  const fade = clamp((1 - u) * 2.2, 0, 1);
  const was = ctx.globalAlpha;
  const halo = sprite('buddy/worldturtle_halo');
  const sun = sprite('buddy/worldturtle_sunF');
  const ring = sprite('buddy/worldturtle_glowwave');
  const petals = sprite('buddy/worldturtle_glowpetalsA');
  ctx.save();
  ctx.translate(x, y);
  if (halo) {
    const k = r * (0.9 + 1.3 * out);
    ctx.globalAlpha = was * (1 - u) ** 1.2;
    ctx.save();
    ctx.rotate(0.6 * u);
    ctx.drawImage(halo, -k, -k, k * 2, k * 2);
    ctx.restore();
  }
  // nine rays, long and short
  const reach = r * (0.5 + 1.05 * easeOutBack(clamp(u / 0.35, 0, 1), 2));
  ctx.globalAlpha = was * fade;
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU + 0.25 * u;
    const l = reach * (i % 2 ? 0.62 : 1);
    const from = reach * 0.92 * u * u;
    const wide = reach * 0.075 * (1 - 0.7 * u);
    ctx.fillStyle = i % 2 ? '#FF9A2A' : '#FFE27A';
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * from, Math.sin(a) * from);
    ctx.lineTo(Math.cos(a) * (from + l * 0.3) - Math.sin(a) * wide, Math.sin(a) * (from + l * 0.3) + Math.cos(a) * wide);
    ctx.lineTo(Math.cos(a) * (from * 0.4 + l), Math.sin(a) * (from * 0.4 + l));
    ctx.lineTo(Math.cos(a) * (from + l * 0.3) + Math.sin(a) * wide, Math.sin(a) * (from + l * 0.3) - Math.cos(a) * wide);
    ctx.fill();
  }
  // the sea answers: a crown of water, blue with a white heart, its tongues lean outwards
  const tall = r * 1.5 * Math.sin(clamp(u * 1.1 + 0.08, 0, 1) * Math.PI);
  for (let j = 0; j < 2; j++) {
    ctx.fillStyle = j ? '#E4FCFF' : '#2AA4F0';
    for (let i = 0; i < 9; i++) {
      const d = (i - 4) / 4;
      const foot = d * r * (0.45 + 0.75 * out);
      const x1 = d * r * (0.55 + 1.35 * out);
      const base = r * (0.78 - 0.16 * d * d);
      const up = tall * (i % 2 ? 0.62 : 1) * (0.62 + 0.38 * Math.abs(d)) * (j ? 0.8 : 1);
      const wide = r * (j ? 0.05 : 0.13);
      ctx.beginPath();
      ctx.moveTo(foot - wide, base);
      ctx.quadraticCurveTo(foot - wide * 0.7, base - up * 0.6, x1, base - up);
      ctx.quadraticCurveTo(foot + wide * 1.5, base - up * 0.5, foot + wide, base);
      ctx.fill();
      if (j) continue;
      ctx.beginPath();
      ctx.arc(x1 * 1.08, base - up * 1.16, r * 0.065 * (1 - 0.5 * u), 0, TAU);
      ctx.fill();
    }
  }
  if (ring) {
    const k = r * (0.5 + 1.5 * out);
    ctx.drawImage(ring, -k, r * 0.6 - k * 0.27, k * 2, k * 0.54);
  }
  if (sun) {
    const k = r * 0.78 * (1 - smooth((u - 0.25) / 0.45)) * (1 + 0.25 * jolt(u, 0, 0.3, 2));
    ctx.globalAlpha = was;
    ctx.save();
    ctx.rotate(u * 2.4);
    if (k > 0.5) ctx.drawImage(sun, -k, -k * 0.88, k * 2, k * 1.76);
    ctx.restore();
  }
  if (petals) {
    ctx.globalAlpha = was * fade;
    const k = r * (0.7 + 1.0 * out);
    ctx.translate(0, -r * 0.7 * out + r * 0.5 * u * u);
    ctx.rotate(-0.4 * u);
    ctx.drawImage(petals, -k * 1.2, -k * 0.8, k * 2.4, k * 1.6);
  }
  ctx.restore();
}

const skin: BuddySkin = {
  id: 'worldturtle', buddy: 'atlas', name: 'Floating Isle', blurb: 'A whole small world, with a sun that never leaves it.',
  rarity: 'PRIMORDIAL', feat: 'places9', module: worldturtle, strike, debut: worldturtle.hatch,
};
export default skin;
