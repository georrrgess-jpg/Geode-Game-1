/** Frostkit: an otter who does everything on his back, on his own slab of ice. Plays all day, works by accident. */
import * as B from './_boxesC1';
import { acting, clamp, CUSHION, easeInOut, easeOutBack, easeOutCubic, jolt, play, SEAT, span, TAU, type Hatch } from './_hatch';
import { breath, FOLDED, habit, hold, smooth, type BuddyModule, type SetPart } from './_kit';
import { partsOf } from './_kitNew';

const PEBBLES = ['pebA', 'pebB', 'pebC'] as const;
/** At rest the icicle stands a little steeper than it was modelled. */
const UP = -0.3;
/** Where a pebble lies when his raised paw has it, and when the soles of his feet have it. */
const PAW = [-5, -46] as const;
const SOLE = [-27.5, -47.5] as const;
/** Rounds a second of one pebble: three of them make three throws of it. */
const ROUND = 1.05;

const frostkit: BuddyModule = {
  id: 'frostkit',
  pack: 'buddy-frostkit',
  size: 0.9,
  parts: partsOf(B, 'frostkit', [
    ['aura', null, 'aura'], ['floe', null], ['tails', 'aura'], ['footL', 'aura'], ['footR', 'aura'],
    ['pebA', 'aura'], ['pebB', 'aura'], ['pebC', 'aura'], ['body', 'aura'], ['armL', 'aura'],
    ['head', 'aura'], ['lids', 'head'], ['grin', 'head'], ['outfit', 'head', 'outfit'], ['snowball', 'aura', 'effect'],
    ['armR', 'aura'], ['icicle', 'armR'], ['hand', 'armR'],
  ]),
  poses: {
    idle: { lids: FOLDED, grin: FOLDED, icicle: [0, 0, UP] },
    blink: { grin: FOLDED, icicle: [0, 0, UP] },
    windup: {
      aura: [-12, 0, -0.12], tails: [0, 0, -0.2], footL: [0, 0, -0.25], footR: [0, 0, -0.25], head: [-2, 0, 0.1], lids: FOLDED, grin: FOLDED,
      armR: [0, -2, -0.75], icicle: [0, 0, 0.1], armL: [0, 0, 0.15], floe: [-12, 0, 0],
    },
    hit: {
      aura: [6, 1, 0.1], tails: [0, 0, 0.28], footL: [0, 0, 0.3], footR: [0, 0, 0.35], head: [2, 1, 0.08], lids: FOLDED,
      armR: [-3, -3, 0.1], icicle: [0, 0, 0.8], armL: [0, 0, -0.2], floe: [6, 0, 0],
    },
    cheer: {
      aura: [0, -4, -0.05], tails: [0, 0, 0.12], footL: [0, -3, 0.3], footR: [0, -3, -0.2], head: [0, -2, -0.09], armR: [0, -2, -0.5], icicle: [0, 0, UP + 0.2],
      armL: [2, -3, 0.75],
    },
  },
  tip: [105, -28],
  live(t, set) {
    const b = breath(t, 2.4);
    // the slab is never quite still
    const drift = 2.2 * breath(t, 6.4);
    set('floe', drift, 0, 0);
    set('aura', drift, 0, 0.014 * breath(t - 0.5, 6.4));
    set('body', 0, -0.35 * b, 0);
    set('head', 0, 0.7 * b, 0.04 * breath(t - 0.3, 4.8));
    set('tails', 0, 0, 0.05 * breath(t, 3.2));
    set('footL', 0, 0, 0.1 * breath(t, 1.6));
    set('footR', 0, 0, -0.1 * breath(t - 0.3, 1.6));
    set('armR', 0, 0, 0.03 * b);
    set('icicle', 0, 0, 0.05 * breath(t - 0.4, 2.4));
    set('snowball', 0, 0.3 * b, 0);
    const p = habit(t, 9, 3.6);
    const air = p >= 0 ? hold(p, 0.14) : 0;
    set('armL', 0, -0.4 * b, 0);
    if (air <= 0) return;
    // paw to feet in a high arc, feet back to the paw in a low one: three pebbles from behind his back
    for (let i = 0; i < 3; i++) {
      const q = (t * ROUND + i / 3) % 1;
      const out = q < 0.5;
      const u = out ? q * 2 : q * 2 - 1;
      const up = 4 * u * (1 - u) * (out ? 42 : 17);
      const go = out ? u : 1 - u;
      const x = PAW[0] + (SOLE[0] - PAW[0]) * go;
      const y = PAW[1] + (SOLE[1] - PAW[1]) * go - up;
      set(PEBBLES[i]!, (x + 14.4 - i * 9.9) * air, (y + 22.2) * air, t * 5 * air);
    }
    // a pebble meets the paw whenever `beat` comes round, and the feet half a beat later
    const beat = t * ROUND * 3 * TAU;
    const kick = Math.max(0, -Math.cos(beat - 0.5)) ** 3;
    set('armL', 0, 0, (0.52 + 0.13 * (1 - Math.cos(beat - 0.35))) * air);
    set('footR', 0, -2.5 * kick * air, 0.2 * kick * air);
    set('footL', 0, -1.5 * kick * air, 0.12 * kick * air);
    set('tails', 0, 0, -0.3 * air);
    // his nose goes up and down with the highest one
    set('head', 4.5 * air, (0.8 - 1.2 * Math.sin(beat - 0.9)) * air, (-0.1 - 0.035 * Math.sin(beat - 0.9)) * air);
  },
  trick(t, set) {
    const p = clamp(t / 0.8, 0, 1);
    // from the paw to the tip of his nose, three bounces, and back into the paw
    const over = smooth(p / 0.22) * (1 - smooth((p - 0.8) / 0.2));
    const into = clamp((p - 0.22) / 0.58, 0, 1) * 3;
    const u = into % 1;
    const bounce = p < 0.22 ? Math.sin((p / 0.22) * Math.PI) * 38 : p > 0.8 ? Math.sin(((p - 0.8) / 0.2) * Math.PI) * 34 : 4 * u * (1 - u) * 44;
    // he gives a little under every landing
    const give = p > 0.16 && p < 0.86 ? Math.max(0, 1 - (into > 0 && into < 3 ? Math.min(u, 1 - u) * 5 : Math.abs(p < 0.5 ? p - 0.22 : p - 0.8) * 16)) : 0;
    set('snowball', 30.2 * over, -22.8 * over - bounce + 3 * give, p * TAU * 2);
    // tipped back so far that the nose is on top
    set('head', 0, 3 * give, -0.3 * over);
    set('body', 0, 0.8 * give, 0);
    set('armL', 0, 0, 0.45 * (Math.sin(clamp(p / 0.2, 0, 1) * Math.PI) + Math.sin(clamp((p - 0.84) / 0.16, 0, 1) * Math.PI)) + 0.12 * give);
    set('tails', 0, 0, 0.12 * Math.sin(p * TAU * 2));
    set('footL', 0, 0, 0.18 * Math.sin(p * TAU * 3));
    set('footR', 0, 0, 0.18 * Math.sin(p * TAU * 3 + 1));
  },
  hatch: {
    seconds: 4.8,
    assets: [CUSHION, 'buddyhatch/frostkit_egg', 'buddyhatch/frostkit_flower', 'buddyhatch/frostkit_tongue', 'buddy/frostkit_floe'],
    build(s) {
      let shake = 0;
      let fast = 0;
      const wild = (t: number, set: SetPart): void => {
        const q = Math.sin(t * 46);
        set('aura', 0, 0, 0.07 * shake * q);
        set('head', 0, 0, 0.16 * shake * Math.sin(t * 46 + 0.8));
        set('tails', 0, 0, 0.24 * shake * Math.sin(t * 46 - 1.2) - 0.22 * fast);
        set('footL', 0, 0, 0.3 * shake * q + 0.25 * fast);
        set('footR', 0, 0, -0.3 * shake * q + 0.25 * fast);
        set('armL', 0, 0, 0.2 * shake * q);
        set('armR', 0, 0, -0.2 * shake * q - 0.2 * fast);
      };
      // sliding with his eyes wide open: the cheer without its shut lids
      const act = acting(frostkit, wild, { windup: { ...frostkit.poses.cheer, lids: FOLDED } });
      const SHAKE = 3.62;
      const CHEER = 4.42;
      /** Where the flowers grow: x and y on the egg, size, lean, when. */
      const FLOWERS = [
        [-13, -30, 0.72, 0.2, 0.16], [15, -50, 0.92, -0.4, 0.3], [-17, -61, 0.62, 0.6, 0.43], [21, -23, 0.5, 0.1, 0.54], [3, -76, 0.56, 0.9, 0.64], [-30, -43, 0.42, 0, 0.72],
      ] as const;
      /** Once round the nest: 0 behind the egg's place, 1 in front of it. */
      const path = (u: number): number => Math.PI * (0.42 - 2 * u);

      const cold = s.ctx.createLinearGradient(0, -220, 0, 70);
      cold.addColorStop(0, 'rgba(14,46,96,0.62)');
      cold.addColorStop(0.6, 'rgba(24,84,150,0.34)');
      cold.addColorStop(1, 'rgba(24,84,150,0)');

      return play(s, {
        seconds: 4.8,
        moments: [1.0, 3.4, 4.7],
        glow: '#4FB0EE',
        colours: ['#D6F4FF', '#5CB8F0', '#FFFFFF'],
        cues: [
          [0.02, (h) => h.stage.sound('eggLand')],
          ...FLOWERS.map((f) => [f[4], (h: Hatch) => {
            h.stage.sound('radiantChime');
            h.burst('spark', 4, f[0], -SEAT + f[1], 40, 36, 3.6, 0.7, 0, 12);
          }] as const),
          [1.17, (h) => h.stage.sound('eggCrack')],
          [1.3, (h) => h.burst('chip', 8, 0, -SEAT - 8, 60, 40, 2.4, 0.6, 1, 40)],
          [1.6, (h) => h.burst('chip', 8, 0, -SEAT - 6, 70, 50, 2.6, 0.6, 1, 50)],
          [1.9, (h) => (h.stage.sound('buddyHatch'), h.stage.buzz(16), h.burst('spark', 10, 50, -8, 110, 40, 5, 0.6, 2, 24), h.burst('chip', 12, 40, -10, 150, 60, 3, 0.6, 0, 24))],
          [2.3, (h) => h.burst('spark', 9, 50, -8, 90, 50, 4.4, 0.6, 2, 16)],
          [2.62, (h) => h.burst('spark', 9, -48, -20, 90, 50, 4.4, 0.5, 2, 16)],
          // nothing in the air while he looks at you
          [SHAKE, (h) => (h.stage.sound('chestShake'), h.stage.buzz([8, 30, 8]), h.burst('spark', 18, 0, -46, 300, 150, 5, 0.6, 2, 60), h.burst('chip', 10, 0, -44, 260, 130, 2.4, 0.6, 2, 60))],
          [SHAKE + 0.16, (h) => h.burst('spark', 14, 0, -50, 300, 160, 5, 0.5, 0, 80)],
          [CHEER, (h) => (h.stage.sound('buddyCall'), h.burst('spark', 7, 58, -84, 60, 60, 4.6, 0.7, 0, 20), h.burst('spark', 7, -58, -84, 60, 60, 4.6, 0.7, 0, 20))],
        ],
        draw(h, t) {
          const { ctx } = h;
          const was = ctx.globalAlpha;
          // the room goes cold and blue, and warms again a little when he laughs
          const w = s.w / h.k;
          ctx.globalAlpha = was * easeInOut(span(t, 0, 0.7)) * (1 - 0.35 * span(t, CHEER, 4.75));
          ctx.fillStyle = cold;
          ctx.fillRect(-w / 2 - 4, -420, w + 8, 490);
          ctx.globalAlpha = was;
          const melt = easeInOut(span(t, 1.2, 1.98));
          const slide = easeInOut(span(t, 1.88, 2.2));
          const lap = easeInOut(span(t, 2.14, 3.08));
          const a = path(lap);
          const far = lap > 0 && lap < 1 && Math.sin(a) < -0.04;

          const him = (): void => {
            if (slide <= 0) return;
            shake = hold(span(t, SHAKE, SHAKE + 0.46), 0.22);
            fast = hold(span(t, 1.92, 3.1), 0.12);
            let x: number;
            let y: number;
            let size: number;
            let turn = 0.05 * fast * Math.sin(t * 9);
            let flip = false;
            if (lap <= 0) {
              // down the tongue, belly to the wind
              x = -6 + 16.4 * slide;
              y = -SEAT - 3 + (SEAT + 7.5) * slide * slide;
              size = 0.42 + 0.287 * slide;
              turn += 0.3 * Math.sin(slide * Math.PI);
            } else {
              const home = easeInOut(span(lap, 0.84, 1));
              x = 42 * Math.cos(a) * (1 - home) - 6 * home;
              y = -12 + 17 * Math.sin(a) + (7 - 17 * Math.sin(a) + 3) * home;
              size = 0.62 + 0.09 * Math.sin(a) + home * (0.32 - 0.09 * Math.sin(a));
              flip = far;
              turn += 0.07 * Math.cos(a) * fast * (flip ? -1 : 1);
            }
            h.shade(x, y, 58 * size, 0);
            const cheer = span(t, CHEER, CHEER + 0.14);
            const up = y - 6 * Math.sin(cheer * Math.PI);
            // down the ice with wide eyes, laughing with shut ones behind the nest, and then a long look at you
            if (cheer > 0) h.buddy(act, x, up, 'cheer', 'idle', cheer, t, size, turn);
            else if (lap < 1) h.buddy(act, x, y, far ? 'cheer' : 'windup', 'idle', 1 - 0.7 * span(lap, 0.9, 1), t, size, turn, flip);
            else if (shake > 0) h.buddy(act, x, y, 'blink', 'idle', clamp(shake * 3, 0, 1), t, size, turn);
            else h.buddy(act, x, y, 'idle', 'windup', clamp(0.3 + span(t, 3.08, 3.2), 0, 1), t, size, turn);
          };

          if (far) him();
          h.cushion(1 - melt);
          // what the egg turns into: a frozen pond, and it is the slab he comes away on
          if (melt > 0) h.pic('buddy/frostkit_floe', 2, -SEAT + 7, 0, 0.95 * easeOutCubic(melt), 0.9, 1 - span(t, 1.88, 2.0), 0, -4);
          if (melt < 1) {
            const roll = 0.05 * jolt(t, 0.8, 0.4, 5) + 0.02 * Math.sin(t * 34) * span(t, 1.15, 1.3);
            const flat = 1 - 0.80 * melt;
            const wide = 1 + 0.16 * Math.sin(melt * Math.PI);
            h.shade(0, -SEAT, 32);
            ctx.save();
            ctx.translate(0, -SEAT + 1);
            ctx.rotate(roll);
            ctx.scale(wide, flat);
            ctx.globalAlpha = was * (1 - span(melt, 0.9, 1));
            if (!h.pic('buddyhatch/frostkit_egg', 0, 0)) h.egg(0, 0, 0, '#5CB8F0', '#1C5E92');
            // somebody in there is already sliding round and round
            const go = span(t, 0.62, 0.86) * (1 - span(t, 1.6, 1.9));
            if (go > 0) {
              const c = t * 8.5;
              ctx.globalAlpha = was * go * (0.24 + 0.14 * Math.sin(c));
              ctx.fillStyle = '#0E3C78';
              ctx.beginPath();
              ctx.ellipse(17 * Math.cos(c), -40 + 9 * Math.sin(c * 0.5), 15, 9, 0.3 * Math.sin(c), 0, TAU);
              ctx.ellipse(17 * Math.cos(c) + 11 * Math.sign(Math.sin(c) || 1), -46 + 9 * Math.sin(c * 0.5), 8, 8, 0, 0, TAU);
              ctx.fill();
              ctx.globalAlpha = was;
            }
            for (const f of FLOWERS) {
              const u = easeOutBack(span(t, f[4], f[4] + 0.42), 1.5);
              h.pic('buddyhatch/frostkit_flower', f[0], f[1], f[3] + 0.9 * (1 - u), f[2] * u);
            }
            ctx.restore();
            h.shine(0, -SEAT - 46 * flat, 70, 0.25 * hold(span(t, 0.1, 1.2), 0.3) + 0.35 * Math.sin(melt * Math.PI), 0);
          }
          const tongue = easeOutBack(span(t, 1.66, 1.94), 1.1);
          if (tongue > 0) h.pic('buddyhatch/frostkit_tongue', 8, -SEAT + 21, 0, tongue, 0.6 + 0.4 * tongue, 1 - easeInOut(span(t, 2.3, 2.56)), -4, -14);
          if (!far) him();
          // snow that he shook off keeps falling
          const snow = span(t, SHAKE + 0.2, SHAKE + 0.6);
          if (snow > 0 && !h.reduced) {
            for (let i = 0; i < 9; i++) {
              const x = -78 + ((i * 47) % 160) + 5 * Math.sin(t * 2 + i);
              const y = -150 + ((t * 42 + i * 53) % 150);
              h.pic('buddyhatch/frostkit_flower', x, y, t * (i % 2 ? 1 : -1) + i, 0.2 + (i % 3) * 0.08, undefined, snow * clamp(-y / 30, 0, 1) * 0.9);
            }
          }
        },
      });
    },
  },
};
export default frostkit;
