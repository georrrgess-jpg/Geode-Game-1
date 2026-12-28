/** The crystal sprite: a small shy body between four wings of cut glass. Darts, and leaves two of itself behind. */
import { acting, clamp, CUSHION, easeInOut, easeOutBack, easeOutCubic, play, SEAT, span, TAU, type Hatch } from './_hatch';
import { breath, FOLDED, HALF, habit, hold, partsOf, type BuddyModule, type SetPart } from './_kit';

/** Beating: the upper pair wide, the lower pair a little after. */
function beat(t: number, set: SetPart, far: number, fast: number): void {
  const up = Math.sin(t * fast) * far;
  const low = Math.sin(t * fast - 0.9) * far * 0.8;
  set('wingA', 0, 0, up);
  set('wingB', 0, 0, -up);
  set('wingC', 0, 0, -low);
  set('wingD', 0, 0, low);
}

/** Wings laid over one another like a bud: the shape of the glass egg. */
const BUD = {
  aura: [0, 0, 0], wingA: [5, 2, 0.72, 0.62, 0.74], wingB: [-5, 2, -0.72, 0.62, 0.74], wingC: [5, -2, -0.6, 0.6, 0.7], wingD: [-5, -2, 0.6, 0.6, 0.7],
  head: [0, 6, 0, 0.8, 0.8], armL: [2, 0, -0.5], armR: [0, 0, 0.9], needle: [0, 0, 0, 0, 0], lids: [0, 0, 0], grin: FOLDED,
} as const;

const sprite: BuddyModule = {
  id: 'sprite',
  pack: 'buddy-sprite',
  size: 1,
  parts: partsOf('sprite', [
    ['aura', null, 'aura'], ['ghostA', null, 'effect'], ['ghostB', null, 'effect'],
    ['wingC', 'aura'], ['wingD', 'aura'], ['wingA', 'aura'], ['wingB', 'aura'], ['armL', 'aura'], ['body', 'aura'],
    ['head', 'aura'], ['lids', 'head'], ['grin', 'head'], ['outfit', 'head', 'outfit'], ['armR', 'aura'], ['needle', 'armR'], ['hand', 'armR'],
  ]),
  poses: {
    idle: { lids: FOLDED, grin: FOLDED },
    blink: { grin: FOLDED },
    windup: {
      aura: [-7, -4, -0.14], lids: HALF, grin: FOLDED, wingA: [0, 0, 0.3], wingB: [0, 0, -0.3], wingC: [0, 0, -0.25], wingD: [0, 0, 0.25],
      armR: [0, 0, -1], needle: [0, 0, -0.2], head: [0, 0, 0.08],
    },
    hit: {
      aura: [1, 2, 0.12], lids: FOLDED, wingA: [0, 0, -0.35], wingB: [0, 0, 0.2], wingC: [0, 0, 0.3], wingD: [0, 0, -0.2],
      armR: [0, 0, -0.9], needle: [0, 0, 2.14], armL: [0, 0, 0.5],
    },
    cheer: { aura: [0, -9, 0], wingA: [0, 0, 0.12], wingB: [0, 0, -0.12], armL: [0, 0, 2.2], armR: [0, 0, -0.75], needle: [0, 0, 0.3], head: [0, -1, -0.07] },
  },
  tip: [73, -28],
  live(t, set) {
    set('aura', 1.6 * breath(t, 5.3), 3 * breath(t, 2.3), 0.03 * breath(t, 5.3));
    beat(t, set, 0.07, 6.5);
    set('head', 0, 0, 0.03 * breath(t, 2.3));
    set('armL', 0, 0, 0.12 * breath(t, 2.3));
    set('ghostA', 0, 3, 0);
    set('ghostB', 0, 3, 0);
    const p = habit(t, 9, 2.4);
    if (p >= 0) {
      // one wing wiped clean on the other
      const over = hold(p, 0.18);
      const rub = Math.sin(p * 34) * over;
      set('wingC', 5 * over + 2 * rub, -4 * over, -0.62 * over + 0.1 * rub);
      set('wingD', -4 * over, -3 * over, 0.5 * over);
      set('head', 0, 1 * over, 0.12 * over);
      set('armL', 0, 0, -0.5 * over + 0.2 * rub);
    }
  },
  trick(t, set) {
    const p = t / 0.8;
    // there and back before her own pictures have caught up
    const at = (q: number): number => {
      const u = clamp(q, 0, 1);
      return -22 * Math.sin(Math.min(1, u / 0.5) * Math.PI) + 16 * Math.sin(clamp((u - 0.5) / 0.5, 0, 1) * Math.PI);
    };
    const me = at(p * 1.12);
    set('aura', me, -8 * Math.sin(Math.min(1, p) * Math.PI), me * 0.008);
    set('ghostA', at(p * 1.12 - 0.14), -7 * Math.sin(Math.min(1, p) * Math.PI), 0);
    set('ghostB', at(p * 1.12 - 0.28), -5 * Math.sin(Math.min(1, p) * Math.PI), 0);
    beat(t, set, 0.16, 40);
  },
  hatch: {
    seconds: 4.4,
    assets: [CUSHION, 'buddyhatch/sprite_shell', 'buddyhatch/sprite_glass', 'buddyhatch/sprite_cracks'],
    build(s) {
      let flap = 0;
      const act = acting(sprite, (t, set) => {
        beat(t, set, 0.05 + 0.1 * flap, 9 + 14 * flap);
        set('ghostA', 0, 3, 0);
        set('ghostB', 0, 3, 0);
      }, { blink: BUD });
      /** Five notes, five pieces of the crack: how far each has run. */
      const notes = [0.3, 0.55, 0.8, 1.02, 1.22] as const;
      const path = (t: number): number => 20 * easeInOut(span(t, 2.75, 2.93)) - 42 * easeInOut(span(t, 3.02, 3.24)) + 22 * easeInOut(span(t, 3.4, 3.62));

      return play(s, {
        seconds: 4.4,
        moments: [0.95, 2.45, 4.25],
        glow: '#8CE0FF',
        colours: ['#BDF2FF', '#3DB4F8', '#FFF0B4'],
        cues: [
          [0.02, (h) => h.stage.sound('eggLand')],
          ...notes.map((at, i) => [at, (h: Hatch) => {
            h.stage.sound('radiantChime');
            h.burst('ring', 1, -24 + i * 12, -SEAT - 46, 0, 0, 34 + i * 8, 0.6, 0);
            h.burst('spark', 4, -24 + i * 12, -SEAT - 48, 40, 50, 4, 0.7, 0, 10);
          }] as const),
          [1.5, (h) => h.stage.sound('eggCrack')],
          [2.12, (h) => (h.stage.sound('buddyHatch'), h.stage.buzz(16), h.burst('spark', 22, 0, -64, 130, 90, 5, 0.9, 1, 60), h.burst('ring', 1, 0, -64, 0, 0, 80, 0.6, 0))],
          [2.76, (h) => h.burst('spark', 6, 10, -60, 60, 30, 4, 0.6, 1, 20)],
          [3.04, (h) => h.burst('spark', 8, 0, -60, 90, 30, 4, 0.6, 1, 50)],
          [3.72, (h) => (h.stage.sound('buddyCall'), h.burst('spark', 14, 20, -80, 80, 70, 5, 0.9, 2, 50))],
        ],
        draw(h, t) {
          h.cushion(1 - span(t, 1.6, 2.1));
          const melt = easeInOut(span(t, 1.42, 1.85));
          const open = span(t, 2.1, 2.42);
          const rise = 20 * easeInOut(span(t, 1.6, 2.2));
          // each note rings the whole shell
          let ring = 0;
          for (const at of notes) ring += t > at && t < at + 0.3 ? Math.sin((t - at) * 42) * (1 - (t - at) / 0.3) : 0;
          const y = -SEAT - rise;
          if (t < 2.16) {
            h.shade(0, -SEAT, 32, rise * 2);
            const wide = 1 + 0.02 * ring;
            h.shine(0, y - 46, 70, 0.75 * melt + 0.12 * Math.abs(ring), 0);
            if (melt < 1 && !h.pic('buddyhatch/sprite_shell', 0, y, 0, wide, 2 - wide)) h.egg(0, y, 0, '#8ACBE8', '#1C5E92');
            h.pic('buddyhatch/sprite_glass', 0, y, 0, wide * (1 + 0.05 * span(t, 1.9, 2.1)), 2 - wide, melt);
            // the crack runs one stretch further with every note
            let run = 0;
            for (let i = 0; i < notes.length; i++) run += easeOutCubic(span(t, notes[i]!, notes[i]! + 0.16)) / notes.length;
            const { ctx } = h;
            ctx.save();
            ctx.beginPath();
            ctx.rect(-50, y - 110, 100 * run, 130);
            ctx.clip();
            h.pic('buddyhatch/sprite_cracks', 0, y, 0, wide, 2 - wide, 1 - 0.5 * melt);
            ctx.restore();
            h.shine(-50 + 100 * run, y - 52, 18, run > 0 && run < 1 ? 0.9 : 0, 0);
            return;
          }
          // the glass was four wings all the time
          const x = path(t);
          const back = path(t - 0.07);
          const far = path(t - 0.14);
          const fast = clamp(Math.abs(x - far) / 11, 0, 1);
          flap = Math.max(1 - open, fast);
          const up = -SEAT * (1 - span(t, 2.7, 2.95)) - rise * 0.4 - 6 * Math.sin(t * 2.7) - 14 * Math.sin(span(t, 2.75, 3.24) * Math.PI);
          h.shade(x, -SEAT * (1 - span(t, 2.7, 2.95)), 26, 24);
          h.shine(0, -64, 90, 0.8 * (1 - span(t, 2.16, 2.6)), 0);
          const { ctx } = h;
          if (fast > 0.05) {
            const was = ctx.globalAlpha;
            ctx.globalAlpha = was * fast;
            h.pic('buddy/sprite_ghostA', back, up);
            h.pic('buddy/sprite_ghostB', far, up);
            ctx.globalAlpha = was;
          }
          // shy: for a moment the wings close again, then one look between them
          const hide = hold(span(t, 3.26, 3.42), 0.4) * 0.6;
          const cheer = span(t, 3.74, 3.88);
          const size = 0.86 + 0.14 * easeOutBack(open);
          if (cheer > 0) h.buddy(act, x, up, 'cheer', 'idle', cheer, t, size);
          else h.buddy(act, x, up, 'idle', 'blink', easeOutBack(open, 1.2) * (1 - hide), t, size, clamp((x - back) * 0.012, -0.2, 0.2));
          // the glass goes as he grows in it, not from one picture to the next
          h.pic('buddyhatch/sprite_glass', 0, y, 0, 1.05 + 0.2 * open, 1 + 0.1 * open, 1 - span(t, 2.14, 2.3));
          const lit = span(t, 3.5, 3.7) * (1 - span(t, 3.9, 4.3));
          if (lit > 0) {
            ctx.save();
            ctx.translate(x + 52, up - 78);
            ctx.rotate((t * TAU) / 6);
            h.shine(0, 0, 26, lit * 0.8, 2);
            ctx.restore();
          }
        },
      });
    },
  },
};
export default sprite;
