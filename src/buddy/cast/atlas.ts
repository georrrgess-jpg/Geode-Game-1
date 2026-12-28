/** Atlas, the little mountain. Enormous patience: a moon of his own, a hut with somebody at home, weather now and then. */
import * as B from './_boxesC2';
import { acting, clamp, easeInOut, easeOutBack, easeOutCubic, jolt, play, span, TAU, type Hatch } from './_hatch';
import { breath, habit, hold, smooth, type BuddyModule, type SetPart } from './_kit';
import { partsOf } from './_kitNew';

/** A part whose size changes while he lives: its row stands in every pose and live() writes into it. */
type Row = [dx: number, dy: number, turn: number, sx: number, sy: number];
const row = (sx = 1, sy = sx): Row => [0, 0, 0, sx, sy];
const size = (r: Row, k: number): void => {
  r[3] = r[4] = k;
};

const moonB = row();
const moonF = row(0);
const glow = row();
const rainA = row(0);
const rainB = row(0);
const starsA = row();
const starsB = row();
const flakesA = row(0);
const flakesB = row(0);
const puff = row(0);
/** His eyes: open, or smiling shut while it rains on him. */
const smile = row(1, 0);
const sky = { moonB, moonF, glow, rainA, rainB, starsA, starsB, flakesA, flakesB, puff };
const HUSH = [0, 0, 0, 1, 0] as const;
const HEAVY = [0, 0, 0, 1, 0.36] as const;

/** Where the snow of the morning comes down. */
const SNOW = [-58, 56, -22, 28, 2];
/** Between his eyes, in his own units. */
const EYES = [8.6, -57] as const;

/** The eight Titans' stones when their picture never came. */
const PLAIN = ['#4AB0A8', '#46506E', '#F0A050', '#6E50A8', '#9CD8F8', '#4A302A', '#F2AE2E', '#24387A'];

/** Where the moon is on its way round, for the trick to send it on from there. */
let moon = 0;
/** The moon goes round the peak: behind it on the way out, before it on the way home. */
function orbit(t: number, set: SetPart, big = 1): void {
  const a = (moon = (t / 14) * TAU);
  const back = Math.sin(a) < 0;
  size(moonB, back ? 0.86 * big : 0);
  size(moonF, back ? 0 : big);
  const x = -4 + 46 * Math.cos(a);
  const y = -2 + 9 * Math.sin(a);
  set('moonB', x, y, 0);
  set('moonF', x, y, 0);
}

function starlight(t: number): void {
  size(starsA, 0.88 + 0.12 * Math.sin(t * 1.9));
  size(starsB, 0.88 + 0.12 * Math.sin(t * 1.9 + 2.6));
}

const atlas: BuddyModule = {
  id: 'atlas',
  pack: 'buddy-atlas',
  size: 1.05,
  parts: partsOf(B, 'atlas', [
    ['aura', null, 'aura'], ['starsA', 'aura'], ['starsB', 'aura'], ['headland', 'aura'], ['moonB', 'aura'], ['cloudB', 'aura'],
    ['puff', 'aura', 'effect'], ['flakesA', 'aura', 'effect'], ['legL', null], ['legR', null], ['hut', 'aura'], ['glow', 'hut'], ['body', 'aura'], ['trees', 'body'], ['outfit', 'body', 'outfit'],
    ['lids', 'body'], ['grin', 'body'], ['rainA', 'aura'], ['rainB', 'aura'], ['cloudA', 'aura'],
    // the geode lies in his right hand, so it goes wherever that hand goes; the left one comes to meet it
    ['armL', 'aura'], ['handL', 'armL'], ['padL', 'aura'], ['armR', 'aura'], ['handR', 'armR'], ['pebble', 'handR'], ['gripR', 'handR'], ['padR', 'aura'],
    ['flakesB', 'aura', 'effect'], ['moonF', 'aura'],
  ]),
  poses: {
    idle: { ...sky, lids: smile, grin: HUSH },
    blink: { ...sky, grin: HUSH },
    // The right arm goes out to the side and round, the left one up along his flank: nothing crosses his eyes.
    windup: {
      ...sky, aura: [-6, 2, -0.11], lids: HEAVY, grin: HUSH, armR: [1, -8, -2.785], handR: [0, 0, -2.765], pebble: [0, 0, 5.4], padR: [1, -7, 0],
      armL: [-6, -8, 2.517], handL: [0, 0, -3.168], padL: [-5, -7, 0], headland: [3, 0, 0.03], trees: [0, 0, 0.06],
    },
    // and down it comes, the long way round, with the hand on top of it
    hit: {
      ...sky, aura: [7, 3, 0.13], lids: HEAVY, grin: HUSH, armR: [3, -1, -2.666], handR: [0, 0, 0.812], pebble: [0, 0, 2.1], padR: [3, -2, 0.1],
      armL: [-2, 0, 0.6], handL: [0, 0, 0.1], legL: [4, -2, 0.12], headland: [3, 0, 0.02], trees: [0, 0, 0.12],
    },
    cheer: {
      ...sky, aura: [0, -5, 0], armR: [1, -8, -2.549], handR: [0, 0, -3.005], pebble: [0, 0, 5.7], padR: [1, -7, 0],
      armL: [-6, -8, 2.774], handL: [0, 0, -3.434], padL: [-5, -7, 0], legL: [-1, -4, 0.1], legR: [1, -2, -0.08], headland: [0, 4, 0],
    },
  },
  tip: [74, -28],
  live(t, set) {
    const b = breath(t, 3.6);
    set('body', 0, 0.8 * b, 0);
    set('hut', 0, 0.5 * b, 0.01 * b);
    set('headland', 0, -0.5 * b, 0);
    set('armL', 0, 0.5 * b, 0.02 * b);
    set('armR', 0, 0.5 * b, -0.02 * b);
    set('padL', 0, 0.6 * b, 0);
    set('padR', 0, 0.6 * b, 0);
    set('pebble', 0, 0, 0.02 * breath(t, 5.1));
    set('trees', 0, 0, 0.025 * Math.sin(t * 1.3) + 0.012 * Math.sin(t * 3.7));
    orbit(t, set);
    starlight(t);
    // somebody walks past the lamp in the hut
    size(glow, 1 + 0.05 * Math.sin(t * 5.3) * Math.sin(t * 1.7) - 0.22 * hold(habit(t, 7.5, 0.9), 0.4));
    size(rainA, 0);
    size(rainB, 0);
    size(flakesA, 0);
    size(flakesB, 0);
    size(puff, 0);
    smile[4] = 0;
    const p = habit(t, 12, 5.4, 0.42);
    if (p < 0) {
      set('cloudA', 3 * Math.sin(t * 0.5), 1.2 * Math.sin(t * 0.9), 0);
      set('cloudB', -4 * Math.sin(t * 0.41), 1.4 * Math.sin(t * 0.77), 0);
      return;
    }
    // clouds gather on him, it rains a little, he smiles
    const over = smooth(p / 0.2) * (1 - smooth((p - 0.82) / 0.18));
    set('cloudA', 25 * over + 3 * Math.sin(t * 0.5) * (1 - over), -27 * over, 0);
    set('cloudB', -10 * over, -10 * over, 0);
    if (p > 0.22 && p < 0.8) {
      const one = (t * 2.1) % 1;
      const two = (t * 2.1 + 0.5) % 1;
      size(rainA, one < 0.86 ? 1 : 0);
      size(rainB, two < 0.86 ? 1 : 0);
      set('rainA', 27, -24 + 30 * one, 0);
      set('rainB', 26, -24 + 30 * two, 0);
    }
    smile[4] = hold(clamp((p - 0.38) / 0.4, 0, 1), 0.14);
  },
  trick(t, set) {
    // one stamp, and the mountain answers: powder off the summit, a ring of snow round him, the moon once about
    const p = clamp(t / 0.8, 0, 1);
    const lift = smooth(p / 0.14) * (1 - smooth((p - 0.16) / 0.07));
    const hit = clamp((p - 0.22) / 0.78, 0, 1);
    const shock = p > 0.22 ? jolt(hit, 0, 0.55, 5) : 0;
    set('legR', 4 * lift, -12 * lift, -0.2 * lift);
    set('aura', -3 * lift, -3.5 * lift + 2.6 * shock, -0.06 * lift + 0.012 * shock);
    const jump = Math.sin(clamp(hit / 0.45, 0, 1) * Math.PI);
    set('hut', 0, -5 * jump, 0.07 * jump);
    set('headland', 0, 5 * shock, 0);
    set('trees', 0, 0, 0.22 * shock);
    set('cloudA', -7 * jump, -5 * jump, 0);
    set('cloudB', 7 * jump, -7 * jump, 0);
    smile[4] = hold(clamp((p - 0.2) / 0.72, 0, 1), 0.14);
    size(glow, 1 + 1.5 * hold(hit, 0.25));
    size(puff, 0.86 * easeOutCubic(clamp(hit / 0.3, 0, 1)) * (1 - smooth((hit - 0.4) / 0.4)));
    set('puff', 0, -6 * hit, 0);
    const wide = easeOutCubic(clamp(hit / 0.5, 0, 1)) * (1 - smooth((hit - 0.78) / 0.13));
    size(flakesA, 1.6 * wide);
    size(flakesB, 1.85 * wide);
    set('flakesA', 0, 4 + 30 * hit * hit, -0.3 * hit);
    set('flakesB', 2, 22 + 52 * hit * hit, 0.24 * hit);
    // on from where the moon was, so it ends where it was
    const a = moon + TAU * easeInOut(p);
    const back = Math.sin(a) < 0;
    size(moonB, back ? 0.86 : 0);
    size(moonF, back ? 0 : 1);
    const dx = 46 * (Math.cos(a) - Math.cos(moon));
    const dy = 9 * (Math.sin(a) - Math.sin(moon));
    set('moonB', dx, dy, 0);
    set('moonF', dx, dy, 0);
  },
  hatch: {
    seconds: 6.4,
    assets: ['buddyhatch/atlas_stones', 'buddyhatch/atlas_eyes', 'buddyhatch/atlas_range'],
    build(s) {
      const { ctx, w, h: high } = s;
      // three nights' worth of stars, two depths, placed once
      const stars = new Float32Array(46 * 4);
      for (let i = 0; i < 46; i++) {
        stars[i * 4] = ((i * 0.75488) % 1) * 2 - 1;
        stars[i * 4 + 1] = (i * 0.56984) % 1;
        stars[i * 4 + 2] = i % 3 === 0 ? 1.7 + (i % 5) * 0.34 : 0.7 + (i % 4) * 0.2;
        stars[i * 4 + 3] = i * 1.7;
      }
      const k = Math.min(w / 184, (high * 0.94) / 178);
      const half = w / 2 / k;
      const top = -(high * 0.5 + 72 * k) / k;
      const low = (high * 0.5 - 72 * k) / k;
      const night = ctx.createLinearGradient(0, top, 0, low);
      night.addColorStop(0, '#060B26');
      night.addColorStop(0.55, '#122456');
      night.addColorStop(0.76, '#2A3C78');
      night.addColorStop(1, '#0C1026');
      const dawn = ctx.createRadialGradient(-half * 0.8, -26, 6, -half * 0.8, -26, half * 2.5);
      dawn.addColorStop(0, 'rgba(255,226,150,0.95)');
      dawn.addColorStop(0.22, 'rgba(255,164,96,0.72)');
      dawn.addColorStop(0.55, 'rgba(226,110,140,0.34)');
      dawn.addColorStop(1, 'rgba(120,90,200,0)');
      const ground = ctx.createLinearGradient(0, -14, 0, low);
      ground.addColorStop(0, 'rgba(20,16,44,0)');
      ground.addColorStop(0.13, 'rgba(24,18,48,0.88)');
      ground.addColorStop(1, 'rgba(14,10,30,0.95)');

      /** Where the eight stones come to rest, and when each lands: a mountain in three rows. */
      const OUT = 3.34;
      const heap = [[-40, -13, 0.62], [40, -13, 0.84], [-13.5, -12.5, 1.06], [13.5, -12.5, 1.26], [-27, -34, 1.5], [27, -34, 1.72], [0, -35, 1.94], [0, -58, 2.24]] as const;
      const cell = [0, 1, 2, 3, 5, 4, 6, 7] as const;

      const hut = row(0);
      const trees = row(0);
      const cloudA = row(0);
      const cloudB = row(0);
      const range = row(0);
      const lids = row(1, 1);
      const own = { ...sky, hut, trees, cloudA, cloudB, headland: range };
      const lift: Row = [0, 0, 5.7, 1, 1];
      const lift0: Row = [0, 0, 0, 1, 1];
      const still: Row = [0, 0, 0, 1, 1];
      const hand: Row = [0, 0, -3.005, 1, 1];
      let at = 0;
      const act = acting(atlas, (t, set) => {
        size(rainA, 0);
        size(rainB, 0);
        size(flakesA, 0);
        size(flakesB, 0);
        size(puff, 0);
        starlight(t);
        const up = easeOutBack(span(at, 4.5, 5.0), 1.6);
        orbit(3.4 + (at - 4.5) * 1.5, set, up);
        size(range, easeOutBack(span(at, 3.55, 4.0), 1.2));
        size(trees, easeOutBack(span(at, 3.75, 4.15), 2));
        size(hut, easeOutBack(span(at, 4.0, 4.4), 1.8));
        size(cloudA, easeOutBack(span(at, 4.2, 4.7), 1.2));
        size(cloudB, easeOutBack(span(at, 4.35, 4.8), 1.2));
        // the light in the hut comes on last: he is home
        size(glow, easeOutBack(span(at, 5.05, 5.3), 2.4) * (1 + 0.06 * Math.sin(t * 6)));
        set('body', 0, 0.8 * breath(t, 3.6), 0);
        set('trees', 0, 0, 0.05 * Math.sin(t * 5) * (1 - span(at, 4.1, 5)));
        const step = hold(span(at, 4.72, 5.08), 0.34);
        set('legR', 3 * step, -11 * step, -0.16 * step);
        set('aura', -3 * step, -1.5 * step, -0.05 * step);
        // the geode goes up towards us, not only round: a shorter reach keeps it on the narrowest screen
        const near = Math.sin(span(at, 5.62, 5.86) * Math.PI);
        hand[3] = hand[4] = 1 - 0.3 * near;
        still[3] = still[4] = hand[3];
        lift[3] = lift[4] = lift0[3] = lift0[4] = 1 / hand[3];
        set('aura', -13 * near, 0, -0.04 * near);
      }, {
        blink: { ...own, lids, grin: HUSH },
        idle: { ...own, lids, grin: HUSH, handR: still, pebble: lift0 },
        cheer: { ...atlas.poses.cheer, ...own, lids, handR: hand, pebble: lift },
      });

      function stone(i: number, x: number, y: number, turn: number, big: number): void {
        const img = s.sprite('buddyhatch/atlas_stones') as (CanvasImageSource & { width: number }) | null;
        const box = B.BOX['atlas_stones'];
        const col = cell[i]! % 4;
        const up = cell[i]! < 4 ? 0 : 1;
        ctx.save();
        ctx.translate(x, y);
        if (turn) ctx.rotate(turn);
        ctx.scale(big, big);
        if (img && box) {
          const f = img.width / box[2];
          const cx = -51 + 34 * col;
          const cy = -(17 + 34 * up) * 0.99;
          ctx.drawImage(img, (cx - 17 - box[0]) * f, (cy - 16.8 - box[1]) * f, 34 * f, 33.6 * f, -17, -16.8, 34, 33.6);
        } else {
          ctx.fillStyle = PLAIN[cell[i]!]!;
          ctx.beginPath();
          ctx.ellipse(0, 0, 14, 12.5, 0, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      }

      return play(s, {
        seconds: 6.4,
        moments: [2.9, 3.52, 6.4],
        glow: '#7FE6FF',
        colours: ['#BDF2FF', '#FFE2A0', '#E8F6FF', '#8A94B8'],
        cues: [
          [0.05, (h) => h.stage.sound('introDusk')],
          ...heap.map(([x, y, land], i) => [land, (h: Hatch) => {
            h.stage.sound('eggLand');
            h.stage.buzz(10 + i * 2);
            h.burst('dust', 3, x, y + 12, 40, 12, 7, 0.5, 0, 14);
            h.burst('chip', 2, x, y + 8, 60, 50, 2.4, 0.6, 3, 10);
          }] as const),
          [2.5, (h) => h.stage.sound('introRise')],
          [3.36, (h) => {
            h.stage.sound('buddyHatch');
            h.stage.buzz([30, 30, 50]);
            h.burst('dust', 14, 0, -26, 150, 40, 13, 0.8, 0, 70);
            h.burst('chip', 14, 0, -50, 150, 130, 3.4, 1, 3, 50);
            h.burst('ring', 1, 0, -52, 0, 0, 92, 0.7, 0);
          }],
          [3.75, (h) => h.stage.sound('step')],
          [4.0, (h) => h.stage.sound('placeSeal')],
          [4.5, (h) => (h.stage.sound('radiantChime'), h.burst('spark', 8, 20, -108, 60, 30, 4, 0.9, 0, 30))],
          [5.02, (h) => {
            h.stage.sound('introImpact');
            h.stage.buzz(40);
            h.burst('dust', 8, 18, 0, 90, 16, 10, 0.6, 0, 26);
          }],
          [5.12, (h) => (h.stage.sound('starLand'), h.burst('spark', 6, 38, -74, 40, 40, 4, 0.8, 1, 8))],
          [5.8, (h) => (h.stage.sound('buddyCall'), h.burst('spark', 18, 0, -112, 110, 60, 5, 1, 0, 70))],
        ],
        draw(h, t) {
          at = t;
          const was = ctx.globalAlpha;
          const dark = easeInOut(span(t, 0, 0.55));
          const day = easeInOut(span(t, 2.45, 3.9));
          // the window goes dark, and there is no room any more
          ctx.globalAlpha = was * dark;
          ctx.fillStyle = night;
          ctx.fillRect(-half, top, half * 2, low - top);
          for (let i = 0; i < 46; i++) {
            const o = i * 4;
            const near = i % 3 === 0;
            const y = top * 0.98 + stars[o + 1]! * (-top - 30) + (near ? 7 : 3) * day;
            const a = dark * (0.55 + 0.45 * Math.sin(t * 2.2 + stars[o + 3]!)) * (1 - day * (0.35 + 0.5 * stars[o + 1]!));
            h.shine(stars[o]! * half, y, stars[o + 2]! * (near ? 1.7 : 1.5), a, 0);
          }
          h.pic('buddy/atlas_starsA', 0, top * 0.36, 0, 1.4 + 0.05 * Math.sin(t * 3), undefined, dark * (1 - 0.6 * day), -2, -84);
          h.pic('buddy/atlas_starsB', 6, top * 0.2, 0, 1.2 + 0.05 * Math.sin(t * 3 + 2), undefined, dark * (1 - 0.6 * day), -2, -84);
          // dawn from the left, and a range that was there all night
          if (day > 0) {
            ctx.globalAlpha = was * day;
            ctx.fillStyle = dawn;
            ctx.fillRect(-half, top, half * 2, low - top);
          }
          ctx.globalAlpha = was;
          const sun = easeOutCubic(span(t, 2.6, 4.6));
          h.shine(-half * 0.8, 6 - 40 * sun, 40, day * 0.85, 1);
          const wide = Math.max(1, (half * 2) / 164);
          h.pic('buddyhatch/atlas_range', 0, 2 + 26 * (1 - dark), 0, wide, wide, dark * (0.42 + 0.58 * day));
          ctx.globalAlpha = was * dark;
          ctx.fillStyle = ground;
          ctx.fillRect(-half, -14, half * 2, low + 14);
          ctx.globalAlpha = was;

          // everything he does shakes the bench
          const quake = jolt(t, 5.02, 0.42, 6) * 2.2 + jolt(t, OUT, 0.4, 6) * 1.6 + jolt(t, 2.24, 0.25, 4) * 0.8;
          ctx.save();
          ctx.translate(quake * 0.5, quake);
          const pull = easeInOut(span(t, 3.12, OUT));
          const rise = easeOutBack(span(t, OUT, 3.86), 1.35);
          const big = 0.46 + 0.54 * rise;
          const cheer = span(t, 5.62, 5.86);
          const hop = Math.sin(span(t, 5.7, 6.06) * Math.PI) * 9;
          // the pile was him: he comes up in the middle of it, behind the stones, and they roll off him
          if (t >= OUT) {
            lids[4] = hold(span(t, 4.02, 4.18), 0.4) + hold(span(t, 5.2, 5.34), 0.4) + easeInOut(span(t, 5.7, 5.78));
            smile[4] = 0;
            h.shade(0, 0, 42);
            // snow comes loose round him and does not stop
            const falls = span(t, 3.7, 4.3);
            for (let i = 0; i < 5; i++) {
              const u = (t * (0.2 + 0.02 * (i % 3)) + i * 0.37) % 1;
              h.pic('buddy/atlas_flakesA', SNOW[i]! + 7 * Math.sin(t * 0.9 + i), -32 + 145 * u, i * 2.1 + 0.3 * Math.sin(t * 0.6 + i), 0.72 + 0.12 * (i % 3), undefined, falls * Math.min(1, u * 6, (1 - u) * 5) * 0.95, -6, -120);
            }
            h.shine(0, -44, 112, 0.95 * (1 - span(t, OUT, 3.8)), 0);
            const up = 12 * Math.sin(span(t, 5.92, 6.34) * Math.PI);
            lift[0] = -0.666 * up;
            lift[1] = -0.746 * up;
            if (cheer > 0) h.buddy(act, 0, -hop, 'cheer', 'idle', cheer, t, big);
            else h.buddy(act, 0, 0, 'blink', 'blink', 1, t, big);
          }
          const gone = span(t, 3.74, 4.08);
          if (gone < 1) {
            const tremble = span(t, 2.75, 3.2) * (1 - rise) * Math.sin(t * 70) * 0.7;
            if (t < OUT) h.shade(0, 0, 62 * span(t, 0.5, 1.4));
            const was2 = ctx.globalAlpha;
            for (let i = 0; i < 8; i++) {
              const [x, y, land] = heap[i]!;
              const from = (i % 2 ? 1 : -1) * (half + 22);
              const u = span(t, land - 0.62, land);
              if (u <= 0) continue;
              // along the bench, and the late ones hop up onto the others
              const hopUp = i > 3 ? easeInOut(span(u, 0.55, 1)) : 0;
              const jump = i > 3 ? Math.sin(span(u, 0.5, 1) * Math.PI) * 15 : 0;
              const rx = from + (x - from) * (1 - (1 - u) * (1 - u));
              const ry = -12.6 + (y + 12.6) * hopUp - jump + jolt(t, land, 0.22, 2) * -1.8;
              // thrown to its own side in an arc, the high ones farthest, and rolling as it lands
              const v = span(t, OUT + 0.02 * (i % 3), 4.08);
              const side = Math.abs(x) > 1 ? Math.sign(x) : i % 2 ? 1 : -1;
              const far = side * (26 + Math.abs(x) * 0.5 - y * 0.55) * easeOutCubic(v);
              const arc = v > 0 ? y + (-12.6 - y) * Math.min(1, v * v * 2.6) - Math.sin(Math.min(1, v * 1.6) * Math.PI) * (12 - y * 0.24) : ry * (1 - 0.1 * pull);
              const turn = ((rx - x) / 14) * 0.96 + far / 15;
              ctx.globalAlpha = was2 * (1 - gone);
              stone(i, rx * (1 - 0.32 * pull) + far + tremble * (i % 3 - 1), arc, turn, 1 + 0.1 * pull * (1 - v));
              if (u >= 1) h.shine(rx, ry, 20, 0.5 * (1 - span(t, land, land + 0.4)), 0);
            }
            ctx.globalAlpha = was2;
            // two eyes between the stones: shut, a crack, wide, left, right. They go up with him and become his own
            const open = easeOutBack(span(t, 2.62, 2.8), 1.4) * (1 - 0.9 * hold(span(t, 2.96, 3.08), 0.45));
            const own2 = easeInOut(span(t, OUT, OUT + 0.2));
            const wide2 = 0.95 * (1 - 0.2 * pull) * (1 - own2) + big * atlas.size * own2;
            const ex = 3 * Math.sin(span(t, 2.8, 3.2) * TAU) + EYES[0] * big * atlas.size * own2;
            const ey = -31 * (1 - own2) + EYES[1] * big * atlas.size * own2;
            if (open > 0.03) h.pic('buddyhatch/atlas_eyes', ex, ey + 14, 0, wide2, wide2 * open, 1 - span(t, OUT + 0.2, OUT + 0.34), 0, -14);
            h.shine(0, -36, 92, 0.85 * pull * (1 - span(t, OUT, OUT + 0.3)), 0);
          }
          if (t < OUT) {
            ctx.restore();
            return;
          }
          if (t > 5.05) h.shine(35.8 * big * atlas.size, -75.9 * big * atlas.size - hop, 30, 0.5 * easeOutCubic(span(t, 5.05, 5.4)), 1);
          ctx.restore();
        },
      });
    },
  },
};
export default atlas;
