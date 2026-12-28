/** Sprocket: a lamp on a long neck, on one wheel. She glides, measures twice, and is never in a hurry. */
import { acting, CUSHION, easeInOut, easeOutCubic, jolt, play, SEAT, span, type Hatch } from './_hatch';
import { breath, FOLDED, habit, hold, partsOf, smooth, type BuddyModule } from './_kit';

/** What closes the caliper into one chisel. */
const SHUT = 0.227;

const sprocket: BuddyModule = {
  id: 'sprocket',
  pack: 'buddy-sprocket',
  size: 1.04,
  parts: partsOf('sprocket', [
    ['aura', null, 'aura'], ['beam', 'aura', 'effect'], ['armL', 'aura'], ['wheel', null], ['neck', 'aura'], ['body', 'aura'],
    ['head', 'neck'], ['lids', 'head'], ['grin', 'head'], ['outfit', 'aura', 'outfit'],
    ['armR', 'body'], ['jawB', 'armR'], ['jawA', 'armR'], ['hand', 'armR'],
  ]),
  poses: {
    idle: { lids: FOLDED, grin: FOLDED },
    blink: { grin: FOLDED },
    windup: {
      aura: [-4, 0, -0.1], neck: [0, 0, -0.1], head: [0, 0, 0.12], lids: FOLDED, grin: FOLDED,
      armR: [0, 0, -0.95], jawA: [0, 0, 0.7], jawB: [0, 0, 0.45], armL: [0, 0, 0.35],
    },
    hit: {
      aura: [2, 0, 0.08], neck: [0, 0, 0.14], head: [0, 1, 0.08], lids: FOLDED, grin: FOLDED,
      armR: [0, 0, -0.55], jawA: [0, 0, 2.16 - SHUT], jawB: [0, 0, 2.16 + SHUT], armL: [0, 0, 0.6],
    },
    cheer: {
      aura: [0, -4, 0], neck: [0, 0, -0.08], head: [0, -2, -0.1], armR: [0, 0, -0.6], jawA: [0, 0, 0.25], jawB: [0, 0, -0.3], armL: [0, 0, 2.2],
    },
  },
  tip: [77, -28],
  live(t, set) {
    const b = breath(t, 2.9);
    set('aura', 0, 0.7 * b, 0.012 * breath(t, 5.8));
    set('neck', 0, 0, 0.03 * breath(t, 2.9));
    set('head', 0, 0, -0.035 * breath(t - 0.35, 2.9));
    // on one wheel nobody stands quite still
    set('wheel', 0, 0, 0.35 * breath(t, 5.8));
    set('armL', 0, 0, 0.06 * b);
    const p = habit(t, 11, 3.2);
    if (p >= 0) {
      const up = hold(p, 0.14);
      set('armR', 0, 0, -0.32 * up);
      // twice open, twice shut
      const open = Math.max(0, Math.sin(Math.min(1, p / 0.62) * Math.PI * 4 - 0.6));
      set('jawA', 0, 0, 0.62 * up + 0.2 * open * up);
      set('jawB', 0, 0, 0.62 * up - 0.12 * open * up + 0.2 * up);
      set('neck', 0, 0, 0.16 * up);
      // no, once more
      if (p > 0.62) {
        const n = (p - 0.62) / 0.38;
        set('head', 3 * Math.sin(n * 19) * (1 - n), 0, 0.09 * Math.sin(n * 19) * (1 - n));
      }
    }
  },
  trick(t, set) {
    const p = t / 0.8;
    // two small nods: that will do nicely
    const nod = Math.max(0, Math.sin(p * Math.PI * 4 - 0.4)) * (1 - p * 0.5) * hold(p, 0.1);
    set('neck', 3 * nod, 1.5 * nod, 0.13 * nod);
    set('head', 1.5 * nod, 3 * nod, 0.24 * nod);
  },
  hatch: {
    seconds: 4.5,
    assets: [CUSHION, 'buddyhatch/sprocket_base', 'buddyhatch/sprocket_lid', 'buddyhatch/sprocket_screw', 'buddyhatch/sprocket_duster'],
    build(s) {
      let wheel = 0;
      let dust = 0;
      let look = 0;
      const act = acting(sprocket, (t, set) => {
        set('wheel', 0, 0, wheel);
        set('neck', 0, 0, 0.03 * breath(t, 2.4) + 0.1 * look);
        set('head', 0, 0, 0.1 * look);
        set('armR', 0, 0, dust * (-0.15 + 0.16 * Math.sin(t * 17)));
      }, {
        // while she dusts, the caliper is put away
        windup: { lids: FOLDED, grin: FOLDED, jawA: [0, 0, 0, 0, 0], jawB: [0, 0, 0, 0, 0] },
      });
      const RIM = -SEAT - 60;
      /** The four screws: where they sit and where she laid each of them down. */
      const at = [-27, -10, 10, 27] as const;
      const row = [-74, -61, -48, -35] as const;

      return play(s, {
        seconds: 4.5,
        moments: [0.3, 2.35, 4.4],
        glow: '#FFD28A',
        colours: ['#FFE9A6', '#F0665A', '#FFFFFF'],
        cues: [
          [0.02, (h) => h.stage.sound('eggLand')],
          ...[0.32, 0.66, 1.0, 1.34].map((when, i) => [when, (h: Hatch) => (h.stage.sound('tick'), h.burst('spark', 3, at[i]!, RIM, 30, 30, 3, 0.35, 0, 4))] as const),
          [1.78, (h) => (h.stage.sound('eggCrack'), h.burst('ring', 1, 0, RIM, 0, 0, 44, 0.45, 0))],
          [2.5, (h) => (h.stage.sound('tick'), h.burst('dust', 5, 60, 0, 26, 12, 6, 0.4, 0, 26))],
          [2.62, (h) => (h.stage.sound('buddyHatch'), h.stage.buzz(14), h.burst('spark', 12, 0, RIM - 6, 70, 80, 4.5, 0.7, 0, 40))],
          [3.42, (h) => h.burst('dust', 6, 58, -26, 30, 30, 6, 0.5, 0, 26)],
          [3.66, (h) => h.burst('dust', 6, 58, -26, 30, 30, 6, 0.5, 0, 26)],
          [4.0, (h) => (h.stage.sound('buddyCall'), h.burst('spark', 12, -14, -70, 80, 70, 5, 0.8, 0, 50))],
        ],
        draw(h, t) {
          h.cushion(1);
          const knock = jolt(t, 0.08, 0.2, 2) * 1.5;
          // the lid goes up, across and down, and then a hair to the left
          const lift = easeInOut(span(t, 1.72, 2.06));
          const across = easeInOut(span(t, 1.95, 2.36));
          const down = easeInOut(span(t, 2.24, 2.5));
          const nudge = easeInOut(span(t, 2.86, 2.98));
          const lx = 57 * across - 2.5 * nudge;
          const ly = -SEAT - 34 * lift + (34 + SEAT + 60) * down;

          h.shade(0, -SEAT, 34);
          const out = easeOutCubic(span(t, 2.5, 2.86));
          const glide = easeInOut(span(t, 2.86, 3.2));
          const front = glide > 0.05;
          const shell = (): void => {
            if (!h.pic('buddyhatch/sprocket_base', 0, -SEAT + knock)) h.egg(0, -SEAT, 0, '#C22A2E', '#6E0F16');
          };
          const lid = (): void => {
            if (down > 0) h.shade(lx, 0, 30, -ly - 60 > 0 ? 20 * (1 - down) : 0);
            h.pic('buddyhatch/sprocket_lid', lx, ly + knock);
          };
          const her = (): void => {
            if (t < 2.5) return;
            const { ctx } = h;
            const x = -16 * glide;
            const y = -SEAT - 8 - 44 * out * (1 - glide) + (SEAT + 8) * glide * glide - Math.sin(glide * Math.PI) * 12;
            wheel = glide * 5 + 0.3 * Math.sin(t * 3);
            dust = smooth(span(t, 3.26, 3.4)) * (1 - smooth(span(t, 3.84, 3.96)));
            look = 0.6 * dust;
            ctx.save();
            if (!front) {
              // inside the shell: only what is above its rim can be seen
              ctx.beginPath();
              ctx.rect(-70, RIM - 160, 140, 160 + 3);
              ctx.clip();
            } else h.shade(x, 0, 24, -y);
            const cheer = span(t, 4.0, 4.12);
            const size = 0.82 + 0.18 * Math.max(out * 0.6, glide);
            h.buddy(act, x, y, cheer > 0 ? 'cheer' : dust > 0 ? 'windup' : 'idle', cheer > 0 || dust > 0 ? 'idle' : 'blink', cheer > 0 ? cheer : dust > 0 ? dust * 3 : span(t, 2.98, 3.08), t, size);
            ctx.restore();
            if (dust > 0) h.pic('buddyhatch/sprocket_duster', x + 45, y - 45 - 6 * Math.sin(t * 17), 1.15 + 0.3 * Math.sin(t * 17), dust);
          };
          if (front) {
            shell();
            lid();
            her();
          } else {
            her();
            shell();
            lid();
          }
          // the screws: out, over and down in a tidy row
          for (let i = 0; i < 4; i++) {
            const from = 0.32 + i * 0.34;
            const u = span(t, from, from + 0.24);
            const v = easeInOut(span(t, from + 0.2, from + 0.56));
            const x = at[i]! + (row[i]! - at[i]!) * v;
            const y = RIM - 3 - 24 * easeOutCubic(u) + knock + (-RIM + 24) * v * v - Math.sin(v * Math.PI) * 16;
            const { ctx } = h;
            ctx.save();
            if (v <= 0) {
              // its thread is still in the rim
              ctx.beginPath();
              ctx.rect(x - 10, RIM - 60, 20, 60 + knock);
              ctx.clip();
            }
            // seen from the side a turning screw only narrows and widens; it is stood on its head in the row
            h.pic('buddyhatch/sprocket_screw', x, y, Math.PI * v, u > 0 && v < 1 ? 0.55 + 0.45 * Math.cos(t * 30) : 1, 1);
            ctx.restore();
          }
        },
      });
    },
  },
};
export default sprocket;
