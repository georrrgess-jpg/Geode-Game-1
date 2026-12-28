/** Emberpup: a small stove that is a loyal dog. Too hot for every rug, sorry about every one of them. */
import * as B from './_boxesC1';
import { acting, clamp, CUSHION, easeInOut, easeOutBack, easeOutCubic, jolt, play, SEAT, span, TAU, type Hatch } from './_hatch';
import { breath, FOLDED, habit, hold, smooth, type BuddyModule, type SetPart } from './_kit';
import { partsOf } from './_kitNew';

/** Fire is never still: ears, the fire in his chest, the light he throws. */
function burn(t: number, set: SetPart, more = 0): void {
  const f = Math.sin(t * 8.3) + 0.6 * Math.sin(t * 13.7 + 1);
  const g = Math.sin(t * 7.6 + 2) + 0.6 * Math.sin(t * 14.9);
  set('earA', 0, 0.3 * f, (0.035 + 0.05 * more) * f);
  set('earB', 0, 0.3 * g, (0.035 + 0.05 * more) * g);
  set('fire', 0.5 * g, -0.9 * Math.abs(f), 0.05 * g);
}
/** 0 his usual smile, 1 sorry: tongue in, corners down, brows up in the middle, lids heavy. */
function ashamed(k: number, look: number, set: SetPart): void {
  set('tongue', 2 * k, -9 * k, 0);
  set('smileA', 0, -1 * k, -0.5 * k);
  set('smileB', -2.5 * k, -1 * k, 0.3 * k);
  set('browA', 0.5 * k, 8.4 * k * look, -0.3 * k);
  set('browB', -0.5 * k, 8.4 * k * look, 0.3 * k);
}
const wag = (t: number): number => Math.sin(t * 13);

const emberpup: BuddyModule = {
  id: 'emberpup',
  pack: 'buddy-emberpup',
  size: 0.96,
  parts: partsOf(B, 'emberpup', [
    // his light goes where his head goes: it is the neck of the figure
    ['aura', null, 'aura'], ['shine', 'aura'], ['spark', 'aura'], ['tail', 'aura'], ['legC', 'aura'], ['legD', 'aura'], ['smoke', 'aura'],
    ['body', 'aura'], ['fire', 'body'], ['grate', 'body'], ['legA', 'aura'], ['legB', 'aura'], ['outfit', 'aura', 'outfit'],
    ['earA', 'shine'], ['earB', 'shine'], ['head', 'shine'], ['lids', 'head'], ['tongue', 'head'], ['muzzle', 'head'],
    ['smileA', 'head'], ['smileB', 'head'], ['grin', 'head'], ['browA', 'head'], ['browB', 'head'],
  ]),
  poses: {
    idle: { lids: FOLDED, grin: FOLDED },
    blink: { grin: FOLDED },
    windup: {
      // tail up, chest down: every dog knows what comes now
      aura: [-10, 0, -0.03], shine: [-3, 9, -0.06], body: [-1, 4, 0.06], legA: [3, 0, -0.32], legB: [4, 0, -0.32], legC: [-2, 0, 0.05], legD: [-2, 0, 0.05],
      tail: [0, -4, 0.45], earA: [0, 0, -0.25], earB: [0, 0, -0.2], lids: [0, 0, 0, 1, 0.42], grin: FOLDED, browA: [1, 4, 0.22], browB: [-1, 4, -0.22],
    },
    hit: {
      aura: [24, -5, 0.16], shine: [11, 7, 0.1], body: [4, 0, 0], legA: [2, 1, -0.75], legB: [6, 2, -0.7], legC: [-3, 3, 0.5], legD: [-2, 3, 0.45],
      tail: [2, 0, -0.3], earA: [0, 0, -0.5], earB: [0, 0, -0.62], lids: [0, 0, 0, 1, 0.45], browA: [1, 4, 0.26], browB: [-1, 4, -0.26],
    },
    cheer: {
      aura: [0, -9, 0], shine: [0, -3, -0.07], legA: [0, 0, 0.5], legB: [0, 0, -0.55], legC: [0, 5, 0.12], legD: [0, 5, -0.12], tail: [0, 0, 0.25],
      earA: [0, 0, 0.12], earB: [0, 0, -0.12], browA: [0, -1.5, 0], browB: [0, -1.5, 0],
    },
  },
  tip: [54, -40],
  live(t, set) {
    burn(t, set);
    const b = breath(t, 2.2);
    set('body', 0, 0.6 * b, 0);
    set('shine', 0, 1.1 * b, 0.03 * breath(t, 4.4));
    // the tail wags in fits and starts
    set('tail', 0, 0, 0.13 * wag(t) * clamp(0.35 + breath(t, 4.4), 0, 1));
    const p = habit(t, 11, 4.4);
    if (p < 0) return;
    // a spark gets away from him
    const fly = clamp(p / 0.44, 0, 1);
    if (fly < 1) {
      const a = Math.PI * (1.12 - 1.2 * fly);
      const out = hold(fly, 0.2);
      set('spark', 9 + (4 + 56 * Math.cos(a)) * out, -100 * Math.sin(a) * out, t * 9);
      const eye = Math.cos(a) * out;
      set('shine', 5 * eye, -2 * out, 0.16 * eye);
      set('earA', 0, 0, 0.1 * eye);
      set('earB', 0, 0, 0.1 * eye);
    }
    // pounce: missed
    const leap = clamp((p - 0.4) / 0.12, 0, 1);
    if (leap > 0 && leap < 1) {
      const up = Math.sin(leap * Math.PI);
      set('aura', 5 * up, -15 * up, 0.07 * up);
      set('legA', 0, 0, -0.5 * up);
      set('legB', 0, 0, -0.5 * up);
    }
    if (p > 0.5) {
      // something smells burnt, and everybody is looking at him
      const q = (p - 0.5) / 0.5;
      const rise = clamp(q / 0.75, 0, 1);
      set('smoke', -40 * Math.sin(rise * Math.PI) - 4 * Math.sin(q * 9) * hold(rise), 34 - 52 * Math.sin(rise * Math.PI), 0.4 * q);
      const sorry = hold(q, 0.16);
      // he cannot look at you: head down and away, brows up in the middle, lids heavy, and one quick glance
      const glance = hold(clamp((q - 0.5) / 0.22, 0, 1), 0.3);
      const low = sorry * (1 - 0.35 * glance);
      set('shine', -7 * low, 8 * sorry, -0.2 * low);
      ashamed(sorry, 1 - 0.35 * glance, set);
      set('earA', -3 * sorry, 5 * sorry, -0.62 * sorry);
      set('earB', 3 * sorry, 5 * sorry, 0.62 * sorry);
      set('tail', 0, 0, -0.5 * sorry);
      set('legB', 0, 0, 0.12 * sorry * Math.sin(q * 26));
    } else set('smoke', 0, 34, 0);
  },
  trick(t, set) {
    const p = clamp(t / 0.8, 0, 1);
    // his own spark, twice round him, and he after it
    const a = p * TAU * 2 - 2.6;
    const out = hold(p, 0.18);
    set('spark', (10 + 62 * Math.cos(a)) * out, (-26 + 54 * Math.sin(a)) * out, p * 30);
    set('aura', 7 * Math.cos(a - 0.5) * out, -5 * Math.abs(Math.sin(p * TAU * 2)) * out, 0.09 * Math.cos(a - 0.5) * out);
    set('shine', 6 * Math.cos(a - 0.3) * out, 4 * Math.sin(a - 0.3) * out, 0.2 * Math.cos(a - 0.3) * out);
    set('tail', 0, 0, 0.4 * Math.sin(p * 40) * out);
    burn(t * 2, set, out);
  },
  hatch: {
    seconds: 6,
    assets: [CUSHION, 'buddyhatch/emberpup_coal', 'buddyhatch/emberpup_embers', 'buddyhatch/emberpup_forge', 'buddyhatch/emberpup_burn', 'buddy/emberpup_legA', 'buddy/emberpup_legB', 'buddy/emberpup_tail'],
    build(s) {
      let look = 0;
      let nod = 0;
      let paw = 0;
      const act = acting(emberpup, (t, set) => {
        burn(t, set, 0.4);
        set('body', 0, 0.6 * breath(t, 1.4), 0);
        set('shine', 7 * look - 3 * nod, 1.2 * breath(t, 1.4) + 6 * nod, 0.16 * look - 0.1 * nod);
        ashamed(nod, 0.85, set);
        set('tail', 0, 0, 0.2 * wag(t * 1.2) * (1 - nod));
        set('earA', -3 * nod, 4 * nod, -0.5 * nod);
        set('earB', 3 * nod, 4 * nod, 0.5 * nod);
        set('legB', 0, -4 * paw, -0.5 * paw);
        set('smoke', 0, 34, 0);
      });
      const BREATHS = [0.62, 1.22, 1.86] as const;
      const SNEEZE = 3.5;
      /** How alight the coal is: a third with every breath, and it sinks a little in between. */
      const heat = (t: number): number => {
        let v = 0;
        for (let i = 0; i < 3; i++) v += easeOutCubic(span(t, BREATHS[i]!, BREATHS[i]! + 0.42)) * (0.36 - 0.05 * i) - 0.08 * span(t, BREATHS[i]! + 0.42, BREATHS[i]! + 0.62) * (i < 2 ? 1 : 0);
        return clamp(v + 0.2 * span(t, 2.3, 3.4), 0, 1);
      };

      return play(s, {
        seconds: 6,
        moments: [0.4, 2.05, 5.85],
        glow: '#FF9A3C',
        colours: ['#FFC24A', '#FF6A12', '#3A2E2B'],
        cues: [
          [0.16, (h) => (h.stage.sound('step'), h.stage.buzz(20), h.burst('dust', 9, 0, -SEAT, 90, 20, 9, 0.6, 0, 50), h.burst('chip', 6, 0, -SEAT - 6, 80, 60, 2.6, 0.8, 2, 40))],
          ...BREATHS.map((at, i) => [at + 0.14, (h: Hatch) => {
            h.stage.sound('introSweep');
            h.burst('spark', 6 + i * 5, 6, -SEAT - 34, 80 + i * 30, 90, 4, 0.9, i > 1 ? 0 : 1, 44);
          }] as const),
          [2.36, (h) => (h.stage.sound('eggCrack'), h.burst('chip', 5, 0, -SEAT - 6, 60, 50, 2.6, 0.7, 2, 50))],
          [SNEEZE, (h) => {
            h.stage.sound('introImpact');
            h.stage.buzz([24, 40, 14]);
            h.burst('chip', 22, 0, -54, 230, 190, 5, 1.2, 2, 50);
            h.burst('spark', 26, 0, -54, 240, 170, 6, 1.1, 0, 60);
            h.burst('ring', 1, 0, -50, 0, 0, 110, 0.6, 0);
          }],
          [3.66, (h) => (h.stage.sound('forge'), h.stage.sound('buddyHatch'))],
          [4.36, (h) => h.burst('spark', 8, 0, -120, 120, 60, 4, 1, 1, 80)],
          [5.3, (h) => (h.stage.sound('buddyCall'), h.burst('spark', 18, 0, -90, 150, 110, 5, 1, 0, 70))],
        ],
        draw(h, t) {
          const { ctx } = h;
          const was = ctx.globalAlpha;
          const hot = heat(t);
          // for a moment the room is the forge he came from
          const room = easeInOut(span(t, SNEEZE + 0.08, SNEEZE + 0.5)) * (1 - 0.35 * easeInOut(span(t, 5.0, 5.7)));
          if (room > 0) {
            h.shine(0, -78, 150, 0.4 * room, 1);
            h.pic('buddyhatch/emberpup_forge', 0, -SEAT + 8 + 6 * (1 - room), 0, 1.62, 1.62, room);
            h.shine(4, -60 + 2 * Math.sin(t * 9), 92 + 5 * Math.sin(t * 13), 0.5 * room, 0);
          }
          h.cushion(1 - 0.5 * span(t, SNEEZE, SNEEZE + 0.1));
          const burnt = span(t, 2.2, 3.2);
          h.pic('buddyhatch/emberpup_burn', 0, -SEAT - 3, 0, 1.06, 0.9, burnt);

          if (t < SNEEZE) {
            const fall = span(t, 0, 0.16);
            const down = -70 * (1 - fall * fall);
            const hit = jolt(t, 0.16, 0.3, 2);
            // the paws come first, then a tail, and it walks off with itself
            const feet = easeOutBack(span(t, 2.34, 2.6), 1.8);
            const walk = span(t, 2.62, 3.14);
            const step = walk > 0 && walk < 1 ? Math.sin(walk * Math.PI * 6) : 0;
            const x = 22 * Math.sin(walk * TAU) * (1 - walk * 0.3);
            // ... ah ... ah ...
            const ah = 0.5 * hold(span(t, 3.12, 3.28), 0.35) + smooth(span(t, 3.26, 3.46));
            const y = -SEAT + 1 + down - 9 * feet - 1.5 * Math.abs(step);
            h.shade(0, -SEAT + 1, 36, -down);
            h.shine(x, y - 34, 60 + 40 * hot, 0.75 * hot, 1);
            h.shine(x, y - 34, 44 + 20 * hot, 0.4 * hot * hot, 0);
            if (feet > 0) {
              const tail = easeOutBack(span(t, 2.48, 2.72), 1.8);
              if (tail > 0) h.pic('buddy/emberpup_tail', x + 6, y + 12, 0.22 * wag(t * 1.3), tail, undefined, 1, -14, -28);
              for (let i = 0; i < 2; i++) {
                const lift = Math.max(0, i ? step : -step) * 5;
                h.pic(i ? 'buddy/emberpup_legB' : 'buddy/emberpup_legA', x + (i ? 2 : -2), -SEAT + 7 - lift, (i ? 1 : -1) * 0.08 * step, 0.9, 0.9 * feet, 1, i ? 19 : -19, -4);
              }
            }
            const sx = 1 + 0.10 * hit + 0.12 * ah;
            const sy = 1 - 0.10 * hit + 0.09 * ah;
            const lean = 0.11 * step - 0.16 * ah + jolt(t, 2.2, 0.3, 5) * 0.05;
            if (!h.pic('buddyhatch/emberpup_coal', x, y, lean, sx, sy)) h.egg(x, y, lean, '#2E2422', '#120A08');
            h.pic('buddyhatch/emberpup_embers', x, y, lean, sx, sy, hot * (0.9 + 0.1 * Math.sin(t * 11)));
            // once more as light: a coal that only changed its colour would look painted
            ctx.globalCompositeOperation = 'lighter';
            h.pic('buddyhatch/emberpup_embers', x, y, lean, sx, sy, hot * (0.4 + 0.12 * Math.sin(t * 7)));
            ctx.globalCompositeOperation = 'source-over';
            // the breaths themselves, from the left
            for (let i = 0; i < 3; i++) {
              const u = span(t, BREATHS[i]! - 0.12, BREATHS[i]! + 0.5);
              if (u <= 0 || u >= 1) continue;
              ctx.strokeStyle = '#FFF0D8';
              ctx.lineCap = 'round';
              for (let k = 0; k < 4; k++) {
                const v = clamp(u * 1.35 - k * 0.09, 0, 1);
                const tail = clamp(v - 0.3, 0, 1);
                const y0 = -SEAT - 14 - k * 17;
                ctx.globalAlpha = was * 0.55 * Math.sin(v * Math.PI);
                ctx.lineWidth = 2.6 - k * 0.3;
                ctx.beginPath();
                for (let q = 0; q <= 10; q++) {
                  const w = tail + ((v - tail) * q) / 10;
                  const px = -104 + 178 * w;
                  const py = y0 - 20 * Math.sin(w * Math.PI) * (k > 1 ? 1 : -0.35) + 3 * Math.sin(w * 11 + k);
                  if (q) ctx.lineTo(px, py);
                  else ctx.moveTo(px, py);
                }
                ctx.stroke();
              }
              ctx.globalAlpha = was;
            }
            return;
          }
          h.stage.light(0.3 * (1 - span(t, SNEEZE, SNEEZE + 0.3)));
          // tschi. And there is a dog
          const pop = easeOutBack(span(t, SNEEZE, SNEEZE + 0.24), 1.7);
          look = -1.1 * hold(span(t, 3.86, 4.28), 0.25) + 0.9 * hold(span(t, 4.22, 4.5), 0.3);
          // the felt! he did not mean to
          nod = hold(span(t, 4.5, 4.98), 0.25);
          const jump = easeInOut(span(t, 4.98, 5.28));
          paw = hold(span(t, 5.26, 5.3), 0.3);
          const cheer = span(t, 5.3, 5.42);
          const y = (-SEAT + 1) * (1 - jump) + 2 * jump - 30 * Math.sin(jump * Math.PI);
          const size = (0.6 + 0.3 * pop) * (1 + 0.13 * jump);
          h.shine(0, y - 58, 100, 0.45 * (1 - span(t, SNEEZE + 0.1, SNEEZE + 0.7)) + 0.16, 0);
          h.shade(0, y, 42 * size, 30 * Math.sin(jump * Math.PI));
          const hop = Math.abs(Math.sin(span(t, 5.42, 6) * Math.PI * 2)) * 5;
          h.buddy(act, 0, y - hop, cheer > 0 ? 'cheer' : 'idle', cheer > 0 ? 'idle' : 'blink', cheer > 0 ? cheer : span(t, 3.7, 3.8), t, size, 0.05 * jolt(t, SNEEZE + 0.1, 0.4, 4));
        },
      });
    },
  },
};
export default emberpup;
