/** Mossy: an old gardener who carries a geode for a house. Slides, never hurries, and swings the whole house to hit. */
import * as B from './_boxesB1';
import { acting, CUSHION, easeInOut, easeOutBack, easeOutCubic, jolt, play, SEAT, span, type Hatch } from './_hatch';
import { breath, FOLDED, habit, hold, smooth, type BuddyModule } from './_kit';
import { partsOf } from './_kitNew';

/** The house door stands a little open in the picture; so far it turns to be shut. */
const SHUT = 0.29;
/** Off the page: brought in only for a habit or a trick, so that it never shows in the still picture. */
const AWAY = [9999, 0, 0] as const;
const HIDDEN = { drops: AWAY, sparkle: AWAY } as const;
/** How far he draws head and eyes into the house. */
const IN = { head: [-36, -2, 0], neckL: [-34, 22, -0.2], neckR: [-46, 24, -0.4] } as const;

const mossy: BuddyModule = {
  id: 'mossy',
  pack: 'buddy-mossy',
  size: 1,
  parts: partsOf(B, 'mossy', [
    ['aura', null, 'aura'], ['tail', null], ['body', null], ['neckL', 'body'], ['neckR', 'body'], ['lidL', 'neckL'], ['lidR', 'neckR'],
    ['head', 'body'], ['grin', 'head'], ['outfit', 'head', 'outfit'], ['bodyShell', 'body'], ['bodyLid', 'bodyShell'],
    ['fern', 'bodyShell'], ['can', 'tail'], ['drops', 'body'], ['sparkle', 'body', 'effect'],
  ]),
  poses: {
    idle: { ...HIDDEN, lidL: FOLDED, lidR: FOLDED, grin: FOLDED },
    blink: { ...HIDDEN, grin: FOLDED },
    windup: {
      ...HIDDEN,
      aura: [-8, 0, 0], body: [-8, 0, 0], bodyShell: [-6, -3, -0.3], bodyLid: [0, 0, 0.12], lidL: [0, 0, 0, 1, 0.3], lidR: [0, 0, 0, 1, 0.3], grin: FOLDED,
      head: [-3, 3, 0], neckL: [-3, 4, -0.3], neckR: [-3, 4, -0.3], tail: [-9, 0, -0.12],
    },
    hit: {
      // head in, eyes in, and the house comes down where he looked
      ...HIDDEN, aura: [22, 0, 0, 0.62, 0.5], body: [4, 0, 0], bodyShell: [9, -8, 0.92], bodyLid: [0, 0, SHUT], head: [-12, 8, 0.16], neckL: [-16, 30, 0.1], neckR: [-20, 30, 0.2],
      grin: FOLDED, tail: [8, 0, 0.18],
    },
    cheer: {
      ...HIDDEN, bodyShell: [0, -3, -0.06], bodyLid: [0, 0, -0.42], neckL: [0, -5, -0.06], neckR: [1, -6, 0.1], head: [0, -3, -0.06],
      tail: [0, -8, -0.1],
    },
  },
  tip: [73, -52],
  live(t, set) {
    // the whole of him goes like a slow tide: foot, then house, then eyes
    const b = breath(t, 3.2);
    for (const part of ['aura', 'tail', 'body'] as const) set(part, 1.1 * breath(t - 0.4, 6.4), 0, 0);
    set('bodyShell', 0, -0.8 * b, 0.012 * breath(t - 0.3, 3.2));
    set('bodyLid', 0, 0, -0.035 * breath(t - 0.6, 3.2));
    set('head', 0, 0.9 * breath(t - 0.7, 3.2), 0);
    set('neckL', 0, 0.9 * breath(t - 0.7, 3.2), 0.05 * breath(t - 0.9, 3.2));
    set('neckR', 0, 0.9 * breath(t - 0.7, 3.2), 0.05 * breath(t - 1.5, 3.2));
    set('tail', 0, 0, 0.03 * breath(t - 1.2, 3.2));
    set('fern', 0, 0, 0.04 * breath(t - 1, 2.4));
    const p = habit(t, 11, 4.4, 0.5);
    if (p < 0) return;
    // the can goes up on his tail, tips, and the fern drinks
    const up = smooth(p / 0.26) * (1 - smooth((p - 0.8) / 0.2));
    const pour = smooth((p - 0.24) / 0.12) * (1 - smooth((p - 0.68) / 0.1));
    set('tail', 6 * up, -60 * up, 0.08 * up);
    set('can', 0, 0, 0.6 * pour);
    if (pour > 0.55) set('drops', -9999 - 5, 1 + 5 * ((p * 26) % 1), 0);
    set('fern', 0, -1.4 * pour, 0.08 * Math.sin(p * 60) * pour);
    // both eyes go up and back to see to it
    set('neckL', 1 * up, -3 * up, -0.14 * up);
    set('neckR', -3 * up, -2 * up, -0.2 * up);
    set('head', -1.5 * up, -1 * up, -0.05 * up);
  },
  trick(t, set) {
    // in goes everything, the door shuts, and the house rings with light
    const p = t / 0.8;
    const away = smooth(p / 0.2) * (1 - smooth((p - 0.7) / 0.3));
    for (const part of ['head', 'neckL', 'neckR'] as const) set(part, IN[part][0] * away, IN[part][1] * away, IN[part][2] * away);
    const open = hold(Math.max(0, (p - 0.28) / 0.5), 0.3);
    set('bodyLid', 0, 0, SHUT * away * (1 - open) - 0.55 * open);
    set('bodyShell', 0, 2 * away, 0.05 * Math.sin(p * 40) * away * (1 - open));
    if (p > 0.28 && p < 0.86) {
      const q = (p - 0.28) / 0.58;
      set('sparkle', -9999, 6 - 40 * easeOutCubic(q), 0.25 * q);
    }
  },
  hatch: {
    seconds: 4.4,
    assets: [CUSHION, 'buddyhatch/mossy_egg', 'buddyhatch/mossy_nestB', 'buddyhatch/mossy_nestF'],
    build(s) {
      /** 1: still inside; the house is not his picture yet but the egg's. */
      let inside = 1;
      let bare = true;
      let shrug = 0;
      let creep = 0;
      /** From here on he is over the near rim of the nest. */
      const OVER = 1.12;
      const act = acting(mossy, (t, set) => {
        if (bare) set('bodyShell', 0, 9999, 0);
        const b = breath(t, 3);
        for (const part of ['head', 'neckL', 'neckR'] as const) set(part, IN[part][0] * inside, IN[part][1] * inside, IN[part][2] * inside);
        set('head', 0, 0.8 * b, 0);
        set('neckL', 0, -8 * shrug, -0.1 * shrug + 0.04 * breath(t, 2.6));
        set('neckR', 1 * shrug, -8 * shrug, 0.18 * shrug + 0.04 * breath(t - 0.6, 2.6));
        set('head', 0, 2.4 * shrug, 0);
        set('tail', 16 * inside, 0, 0.05 * Math.sin(t * 5) * creep);
        set('bodyShell', 0, -4 * shrug, 0.02 * Math.sin(t * 5) * creep);
        set('bodyLid', 0, 0, SHUT * (1 - span(t, 2.1, 2.4)));
      });

      return play(s, {
        seconds: 4.4,
        moments: [0.4, 2.98, 4.3],
        glow: '#A8D070',
        colours: ['#FFF0B4', '#C48CFF', '#8CC83C'],
        cues: [
          [0.02, (h) => h.stage.sound('eggLand')],
          [0.62, (h) => (h.stage.sound('chestShake'), h.burst('chip', 3, 10, -90, 40, 50, 2.6, 0.7, 2, 20))],
          [1.62, (h) => h.stage.sound('step')],
          [2.02, (h) => (h.stage.sound('buddyHatch'), h.stage.buzz(16), h.burst('spark', 10, 4, -62, 70, 50, 4, 0.7, 1, 46))],
          [3.72, (h) => (h.stage.sound('buddyCall'), h.burst('spark', 16, 6, -84, 90, 80, 5, 0.9, 1, 40))],
        ],
        draw(h: Hatch, t) {
          // he does not hatch. He leaves; and we go with him, so the nest falls behind
          const go = easeInOut(span(t, 0.95, 2.1));
          const w = 1 - 0.4 * go;
          const { ctx } = h;
          ctx.save();
          ctx.translate(-42 * go, -46 * go);
          ctx.scale(w, w);
          h.cushion(1 - 0.8 * span(t, 0.9, 1.3));
          h.pic('buddyhatch/mossy_nestB', 0, -SEAT + 5);
          if (t >= OVER) h.pic('buddyhatch/mossy_nestF', 0, -SEAT + 5);
          ctx.restore();
          const lift = easeInOut(span(t, 0.62, 1.0));
          const grow = easeInOut(span(t, 1.1, 2.0));
          const size = 0.46 + 0.54 * grow;
          const x = -2 * lift + 5 * go;
          const y = -SEAT * (1 - go) - 15 * lift * (1 - go) + 4 * go;
          creep = lift * (1 - span(t, 2.0, 2.2));
          inside = 1 - easeOutBack(span(t, 1.55, 2.1), 1.1);
          bare = t < 1.98;
          shrug = hold(span(t, 2.78, 3.24), 0.28);
          h.shade(x, y, 40 + 22 * grow, 0);
          if (lift > 0) {
            // about, to look at the empty nest, and back to us
            const about = 1 - 2 * easeInOut(span(t, 2.4, 2.64)) + 2 * easeInOut(span(t, 3.3, 3.52));
            const cheer = span(t, 3.68, 3.86);
            ctx.save();
            ctx.translate(x, y);
            ctx.scale(Math.abs(about) < 0.06 ? 0.06 : about, 1);
            h.buddy(act, 0, 0, cheer > 0 ? 'cheer' : 'idle', cheer > 0 ? 'idle' : 'blink', cheer > 0 ? cheer : span(t, 2.12, 2.26), t, size);
            ctx.restore();
          }
          const gone = span(t, 1.98, 2.1);
          if (gone < 1) {
            // the egg is his house, seen from the side it stood on
            const k = 1 - 0.31 * grow;
            const nod = jolt(t, 0.62, 0.5, 5) * 0.05 + 0.03 * Math.sin(t * 5) * creep;
            const breathe = 0.008 * Math.sin(t * 5);
            if (!h.pic('buddyhatch/mossy_egg', x - 9 * size * lift, y - 15 * size * lift, nod, k * (1 + 0.05 * grow - breathe), k * (1 + breathe), 1 - gone)) {
              h.egg(x, y, nod, '#94896E', '#4C4436', 1 - gone);
            }
          }
          if (t < OVER) h.pic('buddyhatch/mossy_nestF', -42 * go, -46 * go + (-SEAT + 5) * w, 0, w);
        },
      });
    },
  },
};
export default mossy;
