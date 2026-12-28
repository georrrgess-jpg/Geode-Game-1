/** Quill: a magpie, gentleman and finder of things. Hops, tilts her head, snaps. */
import * as B from './_boxesB2';
import { acting, clamp, CUSHION, easeInOut, easeOutBack, easeOutCubic, jolt, play, SEAT, span, TAU } from './_hatch';
import { breath, FOLDED, habit, hold, smooth, type BuddyModule, type SetPart } from './_kit';
import { partsOf } from './_kitNew';

const AWAY = -4000;

/** A bird never turns her head slowly: a tilt, a stop, a tilt. */
function perch(t: number, set: SetPart): void {
  const b = breath(t, 2.3);
  set('body', 0, 0.8 * b, 0);
  const beat = (t / 1.7) % 4;
  const at = Math.floor(beat);
  const tilt = (n: number): number => [0, 0.13, -0.06, 0.05][n & 3]!;
  set('head', 0, 0.5 * b, tilt(at) + (tilt(at + 1) - tilt(at)) * smooth((beat - at - 0.9) / 0.1));
  const flick = Math.max(0, Math.sin(t * 1.35)) ** 12;
  set('tails', 0, 0, 0.03 * b + 0.12 * flick);
  set('tailsB', 0, 0, 0.045 * b + 0.05 * flick);
  set('tailsC', 0, 0, 0.02 * b + 0.2 * flick);
  set('wingL', 0, 0, 0.04 * b);
  // held low, so the beak stands clear of it
  set('wingR', -1, 3, 0.24 - 0.04 * b);
  set('bag', 0, 0, 0.05 * breath(t - 0.4, 2.3));
}

const quill: BuddyModule = {
  id: 'quill',
  pack: 'buddy-quill',
  size: 1.08,
  parts: partsOf(B, 'quill', [
    ['aura', null, 'aura'], ['tailsC', 'aura'], ['tailsB', 'aura'], ['tails', 'aura'], ['legL', null], ['legR', null], ['wingL', 'aura'], ['body', 'aura'],
    ['bag', 'body'], ['outfit', 'body', 'outfit'], ['jaw', 'body'], ['head', 'body'], ['lids', 'head'], ['wingR', 'body'], ['gem', 'wingR'], ['glint', 'body', 'effect'],
  ]),
  poses: {
    idle: { lids: FOLDED },
    blink: {},
    windup: {
      aura: [2, -1, -0.24], head: [-2, -2, -0.12], jaw: [-2, -2, 0.02], lids: FOLDED, wingR: [0, 0, 0.35], wingL: [0, 0, 0.7],
      tails: [0, 0, -0.3], tailsB: [0, 0, -0.2], tailsC: [0, 0, -0.4],
    },
    // over the hips, tail up: the beak comes down like a pick
    hit: {
      aura: [-6, -4, 0.66], head: [4, 3, -0.14], jaw: [4, 3, -0.14], lids: FOLDED, wingR: [-4, 0, 1.75], wingL: [0, 0, 1.0], legL: [0, 0, 0.2], legR: [0, 0, 0.2],
      tails: [0, 0, -0.1], tailsB: [0, 0, 0.1], tailsC: [0, 0, -0.3], bag: [0, 0, -0.55],
    },
    cheer: {
      aura: [0, -6, -0.06], head: [0, -2, -0.2], jaw: [-1, -1, 0.14], lids: FOLDED, wingR: [0, 0, -0.32], wingL: [0, 0, 1.7],
      tails: [0, 0, 0.1], tailsB: [0, 0, 0.3], tailsC: [0, 0, -0.15],
    },
  },
  tip: [54, -26],
  live(t, set) {
    perch(t, set);
    set('glint', AWAY, 0, 0);
    const p = habit(t, 11, 4.6);
    if (p < 0) return;
    // into the bag with it, where nobody will ever look
    const put = smooth(clamp(p / 0.14, 0, 1));
    const back = smooth(clamp((p - 0.86) / 0.14, 0, 1));
    const gone = p > 0.17 && p < 0.86;
    const way = put * (1 - back);
    set('gem', gone ? AWAY : -34 * way, 26 * way - 6 * Math.sin(way * Math.PI), -1.2 * way);
    set('wingR', 0, 0, 0.9 * hold(clamp(p / 0.24, 0, 1), 0.4) + 0.9 * hold(clamp((p - 0.78) / 0.22, 0, 1), 0.4));
    set('head', 0, 0, 0.26 * hold(clamp(p / 0.24, 0, 1), 0.35));
    // where was it? Not there. Not there either
    if (p > 0.28 && p < 0.8) {
      const q = (p - 0.28) / 0.52;
      const at = q < 0.3 ? -0.3 : q < 0.55 ? 0.34 : q < 0.72 ? -0.2 : 0.3;
      set('head', at < 0 ? -2 : 1.5, at < 0 ? 0 : 1, at);
      set('jaw', at < 0 ? -2 : 1.5, 0, at * 0.6);
      set('wingR', 0, 0, q > 0.3 && q < 0.72 ? -0.3 : 0);
    }
    set('bag', 0, 1.6 * jolt(p, 0.15, 0.1, 2), 0.3 * jolt(p, 0.15, 0.16, 3) + 0.2 * jolt(p, 0.8, 0.12, 3));
  },
  trick(t, set) {
    // the gem goes up, turns over twice, she winks through the glass and has it again
    const p = clamp(t / 0.8, 0, 1);
    const q = clamp((p - 0.1) / 0.68, 0, 1);
    const up = 4 * q * (1 - q);
    set('gem', 6 * up, -52 * up, TAU * 2 * q);
    set('glint', q > 0.3 && q < 0.72 ? 7 - AWAY : 0, 5, 2.4 * q);
    set('wingR', 0, 0, -0.42 * jolt(p, 0.02, 0.3, 1) + 0.3 * jolt(p, 0.74, 0.26, 1));
    set('head', 0, 0, -0.24 * hold(q, 0.3));
    set('jaw', -1, 0, -0.1 * hold(q, 0.3));
    set('aura', 0, 2 * jolt(p, 0.76, 0.24, 1), 0);
    set('tails', 0, 0, 0.12 * up);
    set('tailsC', 0, 0, -0.12 * up);
  },
  hatch: {
    seconds: 4.5,
    assets: [CUSHION, 'buddyhatch/quill_egg', 'buddyhatch/quill_heap', 'buddyhatch/quill_ring', 'buddyhatch/quill_coin'],
    build(s) {
      let snap = 0;
      let lean = 0;
      let calm = 0;
      /** While she only looks out of the hole there is no more of her than a head. */
      let peek = false;
      const act = acting(quill, (t, set) => {
        const b = breath(t, 2.3);
        set('glint', AWAY, 0, 0);
        set('body', 0, 0.8 * b, 0);
        set('tails', 0, 0, 0.05 * b);
        set('tailsC', 0, 0, 0.09 * b);
        set('head', 0, 0, lean * 0.2);
        set('jaw', 0, 0, lean * 0.2 + 0.42 * snap);
        // her own gem stays in the bag: today she came for coins
        set('gem', AWAY, 0, 0);
        set('wingR', 0, 0, 0.5 * (1 - calm));
        if (peek) {
          for (const part of ['tails', 'tailsB', 'tailsC', 'wingL', 'legL', 'legR', 'body']) set(part, AWAY, 0, 0);
          set('head', -AWAY, 0, 0);
          set('jaw', -AWAY, 0, 0);
        }
      });
      /** The edge she broke, in the egg's own units. */
      const teeth = [-44, -30, -18, -5, 8, 20, 32, 46] as const;
      const EDGE = -50;
      const piece = (upper: boolean): void => {
        const { ctx } = s;
        ctx.beginPath();
        ctx.moveTo(-60, upper ? -140 : 12);
        teeth.forEach((x, i) => ctx.lineTo(x, EDGE + (i % 2 ? -7 : 6)));
        ctx.lineTo(60, upper ? -140 : 12);
        ctx.closePath();
        ctx.clip();
      };

      return play(s, {
        seconds: 4.5,
        moments: [0.4, 1.36, 4.42],
        glow: '#FFD98A',
        colours: ['#FFE9A6', '#FFC53F', '#3F74D0'],
        cues: [
          [0.02, (h) => h.stage.sound('eggLand')],
          [0.42, (h) => (h.stage.sound('tick'), h.burst('spark', 4, 20, -30, 40, 30, 3, 0.4, 0, 20))],
          [1.08, (h) => {
            h.stage.sound('eggCrack');
            h.burst('chip', 9, 34, -SEAT - 52, 80, 80, 2.4, 0.9, 2, 8);
          }],
          [1.34, (h) => (h.stage.sound('moleCatch'), h.stage.buzz(8))],
          [1.78, (h) => (h.stage.sound('tick'), h.burst('spark', 6, 0, -36, 70, 40, 3, 0.5, 0, 60))],
          [2.2, (h) => {
            h.stage.sound('eggCrack');
            h.stage.sound('buddyHatch');
            h.stage.buzz(18);
            h.burst('chip', 18, 0, -74, 120, 170, 2.8, 1.1, 2, 40);
            h.burst('chip', 12, 0, -40, 130, 150, 2.4, 1.1, 1, 60);
            h.burst('spark', 10, 0, -80, 90, 80, 4, 0.8, 0, 40);
          }],
          [2.86, (h) => (h.stage.sound('starLand'), h.burst('ring', 1, 0, -128, 0, 0, 30, 0.45, 0))],
          [3.56, (h) => (h.stage.sound('moleCatch'), h.stage.buzz(12), h.burst('spark', 8, 50, -84, 60, 40, 3.6, 0.5, 0, 8))],
          [3.92, (h) => (h.stage.sound('buddyCall'), h.burst('spark', 14, 0, -90, 110, 60, 4.5, 0.9, 0, 80))],
        ],
        draw(h, t) {
          const { ctx } = h;
          h.cushion(1);
          h.shade(0, -SEAT + 4, 50);
          const rattle = jolt(t, 0.34, 0.4, 5) * 0.03 + jolt(t, 1.66, 0.55, 9) * 0.05;
          const burst = span(t, 2.2, 2.9);
          // a coin gets away. It does not get far
          const roll = span(t, 0.5, 1.02);
          const cx = 34 + 24 * easeOutCubic(roll);
          const cy = -SEAT - 20 + (SEAT + 14) * roll * roll;
          const grab = easeOutCubic(span(t, 1.1, 1.32)) * (1 - easeInOut(span(t, 1.4, 1.62)));
          if (grab > 0 && burst <= 0) {
            snap = 1 - span(t, 1.28, 1.34);
            lean = 0;
            calm = 0;
            // out of a hole in the side comes a beak, and a very interested eye
            peek = true;
            h.buddy(act, -26 + 43 * grab, -SEAT + 13, 'idle', 'idle', 1, t, 0.8, 0.42 * grab);
            peek = false;
          }
          if (t > 0.5 && t < 1.62) {
            const held = t > 1.34;
            const k = easeInOut(span(t, 1.4, 1.62));
            h.pic('buddyhatch/quill_coin', held ? cx - 52 * k : cx, held ? cy - 24 * k : cy, held ? 8.2 : roll * 8.2);
          }

          if (burst <= 0) {
            if (!h.pic('buddyhatch/quill_egg', 0, -SEAT, rattle)) h.egg(0, -SEAT, rattle, '#22397E', '#0A1230');
            // the best piece sits on top
            h.pic('buddyhatch/quill_ring', 2 + rattle * 86, -SEAT - 89, 0.16 + rattle * 2.4);
          } else {
            // up she comes; the top of the shell has gone before her
            const rise = easeOutBack(span(t, 2.22, 2.56), 1.3);
            const dip = 5 * Math.sin(span(t, 2.84, 3.0) * Math.PI);
            const y = 44 - 66 * rise + dip;
            const take = jolt(t, 3.54, 0.3, 2) * 3;
            calm = span(t, 2.6, 2.8);
            snap = hold(span(t, 3.3, 3.58), 0.2);
            lean = easeInOut(span(t, 3.02, 3.2)) * (1 - span(t, 3.6, 3.8));
            const cheer = span(t, 3.92, 4.06);
            h.buddy(act, -6, y + take, cheer > 0 ? 'cheer' : 'idle', cheer > 0 ? 'idle' : 'blink', cheer > 0 ? cheer : span(t, 2.7, 2.78), t);
            ctx.save();
            ctx.translate(0, -SEAT);
            piece(false);
            h.pic('buddyhatch/quill_egg', 0, 0);
            ctx.restore();
            // the ring of kings goes up with the lid and comes down where it belongs
            const fly = span(t, 2.2, 2.86);
            const high = 4 * fly * (1 - fly);
            const nod = cheer > 0 ? -0.2 * cheer : 0.2 * lean;
            const rx = -5 + 38 * nod;
            const ry = y + take - 102 - (cheer > 0 ? 13 * cheer : 0) - (fly < 1 ? high * 34 : 0);
            h.pic('buddyhatch/quill_ring', rx, fly < 1 ? ry + (1 - fly) * -4 : ry, fly < 1 ? TAU * fly : 0.06 + nod, 0.94);
            if (burst < 1) {
              ctx.save();
              ctx.translate(-34 * burst, -SEAT - 128 * burst + 90 * burst * burst);
              ctx.translate(0, EDGE);
              ctx.rotate(-2.2 * burst);
              ctx.translate(0, -EDGE);
              ctx.globalAlpha *= 1 - span(burst, 0.75, 1);
              piece(true);
              h.pic('buddyhatch/quill_egg', 0, 0);
              ctx.restore();
            }
            // and yours, too
            const toss = span(t, 3.12, 3.56);
            if (toss > 0 && t < 3.9) {
              const k = span(t, 3.68, 3.88);
              const tx = 84 - 42 * toss - 46 * k;
              const ty = 30 - 118 * Math.sin(toss * 1.72) + 2 + 40 * k * k + take;
              h.pic('buddyhatch/quill_coin', tx, ty, toss < 1 ? toss * 9 : 9, toss < 1 ? 0.55 + 0.45 * Math.abs(Math.cos(t * 16)) : 1, 1, 1 - span(k, 0.8, 1));
            }
          }
          const heave = Math.max(0, jolt(t, 2.2, 0.5, 2)) * 5;
          h.pic('buddyhatch/quill_heap', rattle * 40, -SEAT + 7 - heave, rattle * 0.4, 1, 1 + rattle * 0.8);
        },
      });
    },
  },
};
export default quill;
