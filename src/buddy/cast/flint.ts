/** Flint: a ball of arrowheads on four feet. Grumpy, quick to be offended, and quite easily pleased. */
import * as B from './_boxesB1';
import { acting, CUSHION, easeInOut, easeOutBack, easeOutCubic, jolt, play, SEAT, span, TAU, type Hatch } from './_hatch';
import { breath, FOLDED, habit, hold, smooth, type BuddyModule } from './_kit';
import { partsOf, spinAbout } from './_kitNew';

const GONE = [0, 0, 0, 0, 0] as const;
/** Off the page: brought in only for a habit or a trick, so that it never shows in the still picture. */
const AWAY = [9999, 0, 0] as const;
const HIDDEN = { chips: AWAY, spark: AWAY } as const;
/** Rolled up he is one picture, and everything else is away inside it. */
const TUCKED = {
  aura: GONE, bodyBack: GONE, body: GONE, legBL: GONE, legBR: GONE, legFL: GONE, legFR: GONE, head: GONE, stone: GONE,
} as const;

const flint: BuddyModule = {
  id: 'flint',
  pack: 'buddy-flint',
  size: 0.96,
  parts: partsOf(B, 'flint', [
    ['aura', null, 'aura'], ['bodyBack', 'aura'], ['legBL', null], ['legBR', null], ['body', 'aura'],
    ['legFL', null], ['stone', null], ['legFR', null], ['head', 'aura'], ['lids', 'head'], ['grin', 'head'],
    ['brows', 'head'], ['outfit', 'aura', 'outfit'], ['chips', null], ['ball', null], ['spark', null, 'effect'],
  ]),
  poses: {
    idle: { ...HIDDEN, lids: FOLDED, grin: FOLDED, ball: GONE },
    blink: { ...HIDDEN, grin: FOLDED, ball: GONE },
    windup: {
      ...HIDDEN, aura: [-9, 3, -0.2], head: [-2, 5, 0.1], brows: [0, 3, 0], lids: [0, 0, 0, 1, 0.35], grin: FOLDED, ball: GONE, legFL: [-6, -6, 0.5], legFR: [-6, -8, -0.5],
      legBL: [-2, 0, 0], legBR: [-2, 0, 0],
    },
    hit: { ...HIDDEN, ...TUCKED, outfit: GONE, ball: [30, -6, 2.5] },
    cheer: { ...HIDDEN, aura: [0, -7, 0.03], lids: FOLDED, brows: [0, -5, 0], ball: GONE, legFL: [-1, -8, 0.4], legFR: [1, -8, -0.4], legBL: [0, -4, 0], legBR: [0, -4, 0] },
  },
  tip: [68, -40],
  live(t, set) {
    // short cross breaths, and a foot that taps
    const b = breath(t, 2.1);
    set('body', 0, -0.7 * b, 0);
    set('bodyBack', 0, -0.9 * breath(t - 0.12, 2.1), 0.014 * b);
    set('head', 0, 0.6 * breath(t - 0.3, 2.1), 0);
    set('brows', 0, 0.7 * breath(t - 0.4, 2.1), 0);
    const tap = habit(t, 5, 1.1, 0.3);
    if (tap >= 0) set('legFL', 0, -2.6 * Math.abs(Math.sin(tap * Math.PI * 4)), 0);
    const p = habit(t, 11, 3.6, 0.5);
    if (p < 0) return;
    // stone in paw, three strokes along the longest spike on this side, one look to see if anybody dares
    const up = smooth(p / 0.16) * (1 - smooth((p - 0.82) / 0.18));
    const rub = p > 0.2 && p < 0.68 ? (p - 0.2) / 0.16 : 0;
    const stroke = rub > 0 ? Math.sin((rub % 1) * TAU) : 0;
    const x = 7 * up + 6 * stroke;
    const y = -34 * up - 3.4 * stroke;
    set('stone', x, y, -0.35 * up);
    set('legFR', x * 0.9 + 1 * up, y + 1 * up, -0.5 * up);
    set('head', 1.5 * up, 0, 0.07 * up);
    set('brows', 0, 1.4 * up, 0);
    if (stroke > 0.35) set('chips', -9999 + 14, -2 - 4 * stroke, rub * 2);
  },
  trick(t, set) {
    // feet in, once over like a wheel, and where he lands it sparks
    const p = t / 0.8;
    const away = smooth(p / 0.14) * (1 - smooth((p - 0.6) / 0.16));
    for (const leg of ['legFL', 'legFR', 'legBL', 'legBR'] as const) set(leg, 0, -24 * away, 0);
    set('stone', -18 * away, -20 * away, 0);
    const turn = TAU * easeInOut(Math.min(1, p / 0.62));
    const hop = Math.sin(Math.min(1, p / 0.62) * Math.PI) * 9;
    spinAbout(B, set, 'flint', 'aura', 0, -42, turn);
    set('aura', 0, -hop + 7 * away, 0);
    if (p > 0.58) {
      const q = (p - 0.58) / 0.42;
      set('spark', -9999 + 46, 14 - 12 * Math.sin(q * Math.PI), q * 1.2);
    }
  },
  hatch: {
    seconds: 4.4,
    assets: [CUSHION, 'buddyhatch/flint_egg', 'buddyhatch/flint_spike', 'buddyhatch/flint_husk'],
    build(s) {
      let sulk = 0;
      let tickle = 0;
      let sneeze = 0;
      let wonder = 0;
      let spin = 0;
      const act = acting(flint, (t, set) => {
        // he sits: the back low, front feet out before him
        set('aura', -2 * tickle, 6 * sulk, -0.1 * sulk - 0.17 * tickle + 0.24 * sneeze);
        set('legBL', 0, 5 * sulk, 0);
        set('legBR', 0, 5 * sulk, 0);
        set('legFL', 2 * sulk, 1 * sulk, -0.35 * sulk);
        set('legFR', 3 * sulk, 1 * sulk, -0.45 * sulk);
        set('head', 0, 1.5 * sulk + 3 * sneeze, 0.03 * Math.sin(t * 40) * tickle);
        set('brows', 0, 2 * sulk - 5 * tickle - 7 * wonder, 0);
        set('stone', 0, 9999, 0);
        set('ball', 0, 0, spin);
        set('bodyBack', 0, 0, 0.02 * Math.sin(t * 46) * tickle);
      });
      const MID = -SEAT - 45;
      /** Nine spikes: which way each looks, and when it grows. The first is a surprise. */
      const WAY = [0.62, -0.75, 1.5, -1.6, 0.05, 2.25, -2.3, -0.35, 1.05] as const;
      const WHEN = [0.52, 1.02, 1.1, 1.18, 1.26, 1.34, 1.42, 1.5, 1.58] as const;
      const POP = 2.08;
      const DOWN = 2.62;

      return play(s, {
        seconds: 4.4,
        moments: [0.85, 1.9, 4.3],
        glow: '#FFC46B',
        colours: ['#FFD06A', '#8E9EA6', '#F4E8CE'],
        cues: [
          [0.02, (h) => h.stage.sound('eggLand')],
          [0.52, (h) => (h.stage.sound('eggCrack'), h.stage.buzz(8), h.burst('chip', 4, 24, MID - 30, 50, 60, 2.6, 0.7, 2, 8))],
          ...WHEN.slice(1).map((q, i) => [q, (h: Hatch) => {
            h.stage.sound('tick');
            h.burst('chip', 2, 34 * Math.sin(WAY[i + 1]!), MID - 44 * Math.cos(WAY[i + 1]!), 60, 50, 2.4, 0.6, 2, 8);
          }] as const),
          [1.72, (h) => h.stage.sound('chestShake')],
          [POP, (h) => {
            h.stage.sound('buddyHatch');
            h.stage.buzz(24);
            h.burst('chip', 18, 0, MID, 170, 160, 3.6, 1, 2, 50);
            h.burst('spark', 10, 0, MID, 130, 80, 5, 0.6, 0, 40);
            h.burst('ring', 1, 0, MID, 0, 0, 62, 0.4, 0, 0);
          }],
          [DOWN, (h) => (h.stage.buzz(14), h.burst('dust', 10, 0, -4, 80, 20, 9, 0.6, 0, 40))],
          [3.62, (h) => {
            h.stage.sound('eggCrack');
            h.burst('spark', 18, 34, -34, 120, 30, 6, 0.7, 0, 8);
            h.burst('ring', 1, 40, -34, 0, 0, 26, 0.4, 0, 0);
          }],
          [4.06, (h) => (h.stage.sound('buddyCall'), h.burst('spark', 6, 0, -86, 60, 40, 4, 0.7, 0, 30))],
        ],
        draw(h, t) {
          h.cushion(1 - 0.5 * span(t, POP, POP + 0.1));
          const strain = span(t, 1.66, POP);
          if (t < POP) {
            const shake = Math.sin(t * 74) * 0.045 * strain * strain + jolt(t, 0.24, 0.24, 3) * 0.05 - jolt(t, 0.52, 0.34, 3) * 0.08;
            const wide = 1 + 0.05 * strain + 0.02 * jolt(t, 1.02, 0.7, 9);
            h.shade(0, -SEAT + 1, 40, 0);
            for (let i = 0; i < 9; i++) {
              const k = easeOutBack(span(t, WHEN[i]!, WHEN[i]! + 0.14), 2);
              if (k <= 0) continue;
              const a = WAY[i]! + shake;
              // their roots stay inside the shell, so they are drawn before it
              const r = 0.62 + 0.38 * k;
              h.pic('buddyhatch/flint_spike', 30 * Math.sin(a) * r * wide, MID - 39 * Math.cos(a) * r, a * 0.96, (i % 3 === 0 ? 0.98 : 0.84) * (0.4 + 0.6 * k));
            }
            if (!h.pic('buddyhatch/flint_egg', 0, -SEAT, shake, wide, 1 + 0.02 * strain)) h.egg(0, -SEAT, shake, '#D2C0A0', '#54626E');
            return;
          }
          // it goes off like a chestnut in the fire
          const fly = easeOutCubic(span(t, POP, 2.6));
          const lie = span(t, 2.4, 2.66);
          const drop = 46 * Math.sin(fly * Math.PI) - 12 * (1 - fly);
          h.shade(-46, 0, 24, drop);
          h.shade(48, 0, 24, drop);
          const wob = jolt(t, 2.6, 0.5, 4) * 0.12 * lie;
          h.pic('buddyhatch/flint_husk', -16 - 36 * fly, -4 - drop - 26 * (1 - fly), -0.62 - 5.4 * (1 - fly) + wob, 0.74, 0.74, 1, 0, -30);
          h.pic('buddyhatch/flint_husk', 16 + 38 * fly, -4 - drop - 26 * (1 - fly), 0.7 + 5.4 * (1 - fly) - wob, -0.74, 0.74, 1, 0, -30);
          const off = span(t, POP, 2.75);
          if (off < 1) {
            for (let i = 0; i < 9; i++) {
              const a = WAY[i]!;
              const r = 40 + 74 * easeOutCubic(off);
              h.pic('buddyhatch/flint_spike', r * 0.62 * Math.sin(a), MID - r * Math.cos(a) + 70 * off * off, a + off * (i % 2 ? 7 : -7), 0.8, 0.8, 1 - span(off, 0.6, 1), 0, -14);
            }
          }
          // he comes down rolled up, unrolls, and is offended
          const air = span(t, POP, DOWN);
          spin = 9 * (air - 1);
          const unroll = span(t, DOWN + 0.04, DOWN + 0.2);
          const y = MID + 40 + (3 - MID - 40) * air * air - 46 * Math.sin(air * Math.PI);
          sulk = easeOutCubic(span(t, 2.72, 2.95)) * (1 - span(t, 3.98, 4.08));
          tickle = smooth(span(t, 3.3, 3.56)) * (1 - span(t, 3.58, 3.64));
          sneeze = easeOutCubic(span(t, 3.6, 3.66)) * (1 - smooth(span(t, 3.76, 3.92)));
          wonder = hold(span(t, 3.72, 4.1), 0.3);
          // away from us with his nose, and back when it begins to itch
          const about = 1 - 2 * easeInOut(span(t, 2.92, 3.08)) + 2 * easeInOut(span(t, 3.28, 3.42));
          const cheer = span(t, 4.04, 4.18);
          h.shade(0, 2, 42, Math.max(0, -y));
          const { ctx } = h;
          ctx.save();
          ctx.translate(0, y + jolt(t, DOWN, 0.22, 2) * 3);
          ctx.scale(Math.abs(about) < 0.06 ? 0.06 : about, 1);
          if (unroll <= 0) h.buddy(act, -29 * (0.8 + 0.2 * air), 0, 'hit', 'hit', 1, t, 0.8 + 0.2 * air);
          else {
            const nap = t > 3.44 && t < 3.72;
            const pose = cheer > 0 ? 'cheer' : nap ? 'blink' : 'idle';
            const from = cheer > 0 ? 'idle' : nap ? 'idle' : t < 3.3 ? 'hit' : 'blink';
            h.buddy(act, t < 3 ? -29 * (1 - unroll) : 0, 0, pose, from, cheer > 0 ? cheer : nap ? span(t, 3.44, 3.52) : t < 3.3 ? unroll : span(t, 3.72, 3.8), t, 1);
          }
          ctx.restore();
          if (sneeze > 0) h.shine(40, -36, 34, 0.9 * sneeze, 0);
        },
      });
    },
  },
};
export default flint;
