/** Pip: an apprentice made of a cog. Everything half a beat too early, and always at a bounce. */
import { acting, CUSHION, easeInOut, easeOutBack, easeOutCubic, jolt, play, SEAT, span, TAU, type Hatch } from './_hatch';
import { breath, FOLDED, HALF, habit, hold, partsOf, smooth, spinAbout, type BuddyModule, type SetPart } from './_kit';

/** The handle slides through his glove: he chokes up for the blow. */
const SLIDE = 20;
const DOWN = 1.62;

const pip: BuddyModule = {
  id: 'pip',
  pack: 'buddy-pip',
  size: 1,
  parts: partsOf('pip', [
    ['aura', null, 'aura'], ['dizzy', 'aura', 'effect'], ['key', 'aura'], ['cog', 'aura'], ['sprout', 'aura'],
    ['legL', null], ['legR', null], ['body', 'aura'], ['lids', 'body'], ['grin', 'body'], ['outfit', 'aura', 'outfit'],
    ['armL', 'body'], ['armR', 'body'], ['hammer', 'armR'], ['hand', 'armR'],
  ]),
  poses: {
    idle: { lids: FOLDED, grin: FOLDED },
    blink: { grin: FOLDED },
    windup: {
      aura: [-7, 0, -0.17], lids: HALF, grin: FOLDED, armR: [0, 0, -1.05], hammer: [0, 0, 0.62], armL: [0, 0, -0.5], sprout: [0, 0, 0.22],
    },
    hit: {
      aura: [2, 1, 0.16], lids: FOLDED, armR: [0, 0, -0.3], hammer: [-SLIDE * Math.sin(DOWN), SLIDE * Math.cos(DOWN), DOWN],
      armL: [0, 0, 0.8], sprout: [0, 0, -0.35], legL: [0, 0, 0.12],
    },
    cheer: { aura: [0, -7, -0.04], armL: [0, 0, 2.1], armR: [0, 0, -0.8], hammer: [0, 0, 0.35], legL: [-1, -5, 0.35], legR: [1, -5, -0.3] },
  },
  tip: [70, -28],
  live(t, set) {
    // he bounces rather than breathes
    const up = Math.abs(Math.sin(t * 2.5));
    set('aura', 0, -1.7 * up, 0.012 * breath(t));
    set('sprout', 0, 0, 0.09 * Math.sin(t * 5 - 0.7));
    set('armL', 0, 0, 0.07 * breath(t, 1.26));
    set('cog', 0, 0, 0.05 * breath(t, 2.5));
    const p = habit(t, 10, 2.6);
    if (p >= 0) {
      // four turns of his own key, and then his head goes on turning
      const wind = Math.min(1, p / 0.6);
      const steps = Math.floor(wind * 4) + smooth((wind * 4) % 1);
      set('key', 0, 0, wind < 1 ? steps * Math.PI : 0);
      set('cog', 0, 0, (wind < 1 ? steps : 4 * (1 - smooth((p - 0.6) / 0.4))) * 0.17);
      if (p > 0.6) {
        const d = (p - 0.6) / 0.4;
        set('aura', 3 * Math.sin(d * 13) * (1 - d), 0, 0.13 * Math.sin(d * 13) * (1 - d));
        set('sprout', 0, 0, 0.5 * Math.sin(d * 17) * (1 - d));
      }
    }
  },
  trick(t, set) {
    const p = t / 0.8;
    const turn = TAU * easeInOut(Math.min(1, p / 0.62));
    if (p < 0.62) for (const part of ['aura', 'legL', 'legR'] as const) spinAbout(set, 'pip', part, 0, -45, turn);
    else {
      const d = (p - 0.62) / 0.38;
      set('aura', 0, 0, 0.16 * Math.sin(d * 9) * (1 - d));
      set('dizzy', 4 * Math.sin(d * 9), -44 * hold(d, 0.25), 0.1 * Math.sin(d * 14));
    }
  },
  hatch: {
    seconds: 4.4,
    assets: [CUSHION, 'buddyhatch/pip_open', 'buddyhatch/pip_door', 'buddyhatch/pip_ring'],
    build(s) {
      /** What he does with his limbs, on top of any pose: read by his stand-in. */
      let kick = 0;
      let salute = 0;
      let daze = 0;
      const act = acting(pip, (t, set: SetPart) => {
        if (kick > 0) {
          set('legL', 0, 0, 0.6 * Math.sin(t * 24) * kick);
          set('legR', 0, 0, -0.6 * Math.sin(t * 24 + 0.8) * kick);
          set('armL', 0, 0, (1.2 + 0.4 * Math.sin(t * 20)) * kick);
        }
        set('sprout', 0, 0, 0.35 * daze * Math.sin(t * 16) + 0.06 * Math.sin(t * 5));
        set('cog', 0, 0, t * 5 * kick);
        // the wrong hand: the one that holds the hammer stays, the empty one goes to his brow
        set('armL', 4 * salute, 0, 2.55 * salute);
        set('aura', 0, 0, -0.06 * salute + 0.1 * daze * Math.sin(t * 12));
      });
      const BALL = -SEAT - 41;
      const roll = (t: number): number => 34 * easeInOut(span(t, 1.35, 1.85)) - 66 * easeInOut(span(t, 1.85, 2.45));

      const ball = (h: Hatch, t: number): void => {
        // it ticks: six small steps, each with a hop too early
        const tick = Math.min(6, t / 0.19);
        const step = Math.floor(tick) + easeOutBack(Math.min(1, (tick % 1) * 2.4));
        const x = roll(t);
        const turn = (t < 1.35 ? Math.sin(step * 1.9) * 0.09 : 0) + x / 41;
        const hop = t < 1.2 ? 4 * Math.sin(Math.min(1, (tick % 1) * 2) * Math.PI) : 0;
        const teeth = 0.8 + 0.06 * easeOutBack(span(t, 0.62, 0.78)) + 0.2 * easeOutBack(span(t, 1.08, 1.3));
        const drop = 9 * span(t, 2.1, 2.3) + jolt(t, 2.45, 0.35) * 2;
        const y = BALL - hop + drop;
        h.shade(x, -SEAT + drop * 0.6, 36, hop);
        if (t > 0.6) h.pic('buddyhatch/pip_ring', x, y, turn * 1.6, teeth);
        if (!h.pic('buddyhatch/pip_open', x, y, turn)) h.egg(x, y + 46, turn, '#D9713A', '#7A2E12');
        const off = span(t, 2.45, 3.0);
        if (off <= 0) h.pic('buddyhatch/pip_door', x + 3 * Math.sin(turn), y - 3 * Math.cos(turn), turn + (t > 1.2 ? 0 : step * 0.5));
        else {
          // the lid jumps off like a coin and lies down on the floor
          const up = Math.sin(off * Math.PI) * 46;
          h.pic('buddyhatch/pip_door', x + 86 * easeOutCubic(off), y - up + 46 * off, 7 * off * (1 - off), 1, off < 1 ? 0.3 + 0.7 * Math.abs(Math.cos(off * 10.6)) : 0.3);
        }
      };

      return play(s, {
        seconds: 4.4,
        moments: [0.7, 2.95, 4.2],
        glow: '#FFB46B',
        colours: ['#FFD35C', '#2CC4B0', '#D9713A'],
        cues: [
          [0.02, (h) => h.stage.sound('eggLand')],
          ...[0.19, 0.38, 0.57, 0.76, 0.95].map((at) => [at, (h: Hatch) => h.stage.sound('tick')] as const),
          [1.08, (h) => (h.stage.sound('eggCrack'), h.burst('spark', 9, 0, BALL, 90, 40, 4, 0.5, 0, 70))],
          [1.4, (h) => h.burst('dust', 7, 0, -SEAT, 40, 24, 8, 0.6, 0, 50)],
          [2.45, (h) => {
            h.stage.sound('buddyHatch');
            h.stage.buzz(20);
            h.burst('chip', 10, -30, BALL, 90, 130, 3.4, 0.9, 0, 26);
            h.burst('spark', 12, -30, BALL, 110, 60, 5, 0.6, 0, 30);
          }],
          [2.86, (h) => (h.burst('dust', 12, 4, 0, 70, 26, 9, 0.6, 0, 40), h.stage.buzz(12))],
          [3.98, (h) => (h.stage.sound('buddyCall'), h.burst('spark', 14, 8, -60, 90, 80, 5, 0.8, 0, 60))],
        ],
        draw(h, t) {
          h.cushion(1 - span(t, 2.1, 2.5));
          ball(h, t);
          if (t < 2.45) return;
          // out on his back, legs in the air
          const fall = span(t, 2.45, 2.86);
          const rise = span(t, 3.18, 3.48);
          const x = -32 + 40 * easeOutCubic(fall) + 6 * rise;
          kick = fall >= 1 ? 1 - rise : 0.5;
          daze = span(t, 3.4, 3.55) * (1 - span(t, 3.55, 3.8));
          salute = smooth(span(t, 3.55, 3.72)) * (1 - smooth(span(t, 3.92, 4.02)));
          const turn = -1.45 * (1 - easeOutBack(rise, 1.2)) - (1 - fall) * 2.4;
          const cheer = span(t, 3.96, 4.08);
          const size = 0.55 + 0.45 * easeOutCubic(fall);
          // turned about his middle: he lies on his back on the floor, then stands
          const mid = 45 * size;
          const air = (1 - fall) * 34 + Math.sin(fall * Math.PI) * 26 + Math.sin(rise * Math.PI) * 24;
          const cy = -30 * size - 15 * size * rise - air + (fall < 1 ? 0 : jolt(t, 2.86, 0.24, 2) * 3);
          h.shade(x, 0, 32, air);
          h.buddy(act, x - mid * Math.sin(turn), cy + mid * Math.cos(turn), cheer > 0 ? 'cheer' : t < 3.1 ? 'blink' : 'idle', cheer > 0 ? 'idle' : 'blink', cheer > 0 ? cheer : span(t, 3.05, 3.15), t, size, turn);
        },
      });
    },
  },
};
export default pip;
