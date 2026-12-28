/** The prism fox: clear glass, and every colour in her tails. Proud, quiet, and helpless against a spot of sun. */
import * as B from './_boxesC2';
import { acting, clamp, CUSHION, easeInOut, easeOutBack, easeOutCubic, jolt, play, SEAT, span, type Hatch } from './_hatch';
import { breath, FOLDED, habit, hold, smooth, type BuddyModule, type SetPart } from './_kit';
import { partsOf } from './_kitNew';

/** A part whose size changes while she lives: its row stands in the poses and live() writes into it. */
type Row = [dx: number, dy: number, turn: number, sx: number, sy: number];
const row = (sx = 1, sy = sx): Row => [0, 0, 0, sx, sy];
const size = (r: Row, k: number): void => {
  r[3] = r[4] = k;
};

const sunspot = row(0);
const rainbow = row(0);
const lids = row(1, 0);
const light = { sunspot, rainbow };

/** The strike: the tail stretched out from high on her back, clear of the ground, and its brush on the rock. */
const SWING = [-1.5, -30, 1.470, 0.78, 0.95] as const;

/** Each tail and the gold light behind it. */
function tail(set: SetPart, side: 'L' | 'R', dx: number, dy: number, turn: number): void {
  set(`tails${side}`, dx, dy, turn);
  set(`glow${side}`, dx, dy, turn);
}

const prismfox: BuddyModule = {
  id: 'prismfox',
  pack: 'buddy-prismfox',
  size: 1,
  parts: partsOf(B, 'prismfox', [
    ['aura', null, 'aura'], ['glowL', 'aura', 'aura'], ['glowR', 'aura', 'aura'], ['rainbow', null, 'effect'], ['tailsL', 'aura'], ['tailsR', 'aura'], ['body', 'aura'], ['legL', 'aura'], ['legR', 'aura'],
    ['neckruff', 'aura'], ['headearL', 'neckruff'], ['headearR', 'neckruff'], ['head', 'neckruff'], ['lids', 'head'], ['grin', 'head'],
    ['outfit', 'neckruff', 'outfit'], ['sunspot', null],
  ]),
  poses: {
    idle: { ...light, lids, grin: FOLDED },
    blink: { ...light, grin: FOLDED },
    // she does not lift a paw for it: her tail does the work
    windup: {
      ...light, aura: [-5, 0, -0.06], lids: [0, 0, 0, 1, 0.42], grin: FOLDED, tailsR: [-2, 0, -0.42], glowR: [-2, 0, -0.42], tailsL: [0, 0, 0.2], glowL: [0, 0, 0.2], neckruff: [-1, 2, -0.05],
      headearL: [0, 0, -0.2], headearR: [0, 0, 0.2],
    },
    hit: {
      ...light, aura: [-1, 0, 0.04], lids: [0, 0, 0, 1, 0.3], grin: FOLDED, tailsR: SWING, glowR: SWING, tailsL: [0, 0, -0.28], glowL: [0, 0, -0.28], neckruff: [2, 1, 0.07],
      headearL: [0, 0, 0.12], headearR: [0, 0, 0.12],
    },
    cheer: { ...light, aura: [0, -5, 0], tailsL: [0, 0, -0.14], glowL: [0, 0, -0.14], tailsR: [0, 0, 0.16], glowR: [0, 0, 0.16], neckruff: [0, -3, -0.06], legR: [2, -5, -0.75], headearL: [0, 0, 0.1], headearR: [0, 0, -0.1] },
  },
  tip: [73, -28],
  live(t, set) {
    const b = breath(t, 3.1);
    set('body', 0, 0.35 * b, 0);
    set('neckruff', 0, 0.9 * b, 0.014 * breath(t, 6.2));
    // the two tails never do the same thing at the same time
    tail(set, 'L', 0, 0, 0.055 * Math.sin(t * 1.15));
    tail(set, 'R', 0, 0, 0.06 * Math.sin(t * 1.15 - 1.7) + 0.02 * Math.sin(t * 2.9));
    const twitch = hold(habit(t, 5.3, 0.36, 0.2), 0.4);
    set('headearR', 0, 0, 0.16 * twitch * Math.sin(t * 30));
    lids[4] = 0;
    size(sunspot, 0);
    size(rainbow, 0);
    const p = habit(t, 10.5, 4.6, 0.5);
    if (p < 0) return;
    // a spot of sun walks by: she looks past it, looks at it, has it under her paw, and it was never there
    const x = p < 0.55 ? 44 - 60 * smooth(p / 0.5) : -16;
    const got = smooth((p - 0.5) / 0.07);
    const away = smooth((p - 0.84) / 0.1);
    const eye = smooth((p - 0.12) / 0.16) * (1 - away);
    size(sunspot, smooth(p / 0.08) * (1 - away) * (0.9 + 0.1 * Math.sin(t * 7)) * (1 + 0.5 * got * (1 - away)));
    set('sunspot', x, 2 + 1.4 * Math.sin(t * 9) * (1 - got), 0);
    set('neckruff', 3.4 * eye * clamp(x / 40 + 0.55, 0, 1), 4.4 * eye, 0.10 * eye);
    set('headearL', 0, 0, 0.12 * eye);
    set('headearR', 0, 0, 0.12 * eye);
    const lift = smooth((p - 0.36) / 0.1) - got;
    set('legR', 3 * lift + 2 * got * (1 - away), -9 * lift, -0.5 * lift);
    tail(set, 'R', 0, 0, 0.12 * Math.sin(t * 9) * eye * (1 - got));
    lids[4] = 0.62 * hold(clamp((p - 0.6) / 0.24, 0, 1), 0.2);
  },
  trick(t, set) {
    // one stroke of the tail, and there is a rainbow
    const p = clamp(t / 0.8, 0, 1);
    const stroke = easeInOut(clamp(p / 0.45, 0, 1));
    size(rainbow, easeOutBack(clamp((p - 0.12) / 0.34, 0, 1), 1.3) * (1 - smooth((p - 0.82) / 0.18)));
    tail(set, 'L', 0, 0, -0.5 * Math.sin(stroke * Math.PI));
    tail(set, 'R', 0, 0, 0.36 * Math.sin(stroke * Math.PI));
    set('neckruff', 0, -2 * stroke * (1 - p), -0.05 * Math.sin(p * Math.PI));
  },
  hatch: {
    seconds: 6.4,
    assets: [CUSHION, 'buddyhatch/prismfox_shell', 'buddyhatch/prismfox_glass', 'buddyhatch/prismfox_sleep', 'buddy/prismfox_rainbow'],
    build(s) {
      const { ctx, w, h: high } = s;
      const k = Math.min(w / 184, (high * 0.94) / 178);
      const half = w / 2 / k;
      const top = -(high * 0.5 + 72 * k) / k;
      const low = (high * 0.5 - 72 * k) / k;
      const far = Math.hypot(half, top) + 20;
      const beam = ctx.createLinearGradient(0, -far, 0, 0);
      beam.addColorStop(0, 'rgba(214,248,255,0.35)');
      beam.addColorStop(0.8, 'rgba(236,252,255,0.8)');
      beam.addColorStop(1, 'rgba(255,255,255,0.95)');
      const HUES = ['255,84,124', '255,140,60', '255,222,84', '92,226,130', '60,206,230', '80,140,255', '160,104,255'];
      const fans = HUES.map((c) => {
        const g = ctx.createRadialGradient(0, 0, 8, 0, 0, far);
        g.addColorStop(0, `rgba(${c},0.75)`);
        g.addColorStop(0.45, `rgba(${c},0.42)`);
        g.addColorStop(1, `rgba(${c},0.05)`);
        return g;
      });
      /** Three lights, one a crystal: from where, and when. */
      const rays = [[-0.78, 0.35], [0.78, 0.75], [0, 1.15]] as const;
      const MID = -SEAT - 48;

      const eyes = row();
      const tailL = row(0);
      const tailR = row(0);
      const arc = row(0);
      const own = { sunspot: row(0), rainbow: arc, tailsL: tailL, tailsR: tailR };
      let at = 0;
      const act = acting(prismfox, (t, set) => {
        const b = breath(t, 2.6);
        const up = easeOutBack(span(at, 3.55, 4.05), 1.3);
        set('neckruff', -2 * (1 - up), 0.8 * b + 24 * (1 - up), 0.22 * (1 - up));
        const toss = jolt(at, 4.12, 0.45, 3);
        set('neckruff', 0, 0, 0.08 * toss);
        set('headearL', 0, 0, 0.5 * (1 - up) + 0.16 * toss);
        set('headearR', 0, 0, -0.5 * (1 - up) - 0.16 * toss);
        size(tailL, easeOutBack(span(at, 3.72, 4.15), 1.5));
        size(tailR, easeOutBack(span(at, 3.92, 4.35), 1.5));
        const stroke = Math.sin(easeInOut(span(at, 4.78, 5.3)) * Math.PI);
        tail(set, 'L', 0, 0, 0.05 * Math.sin(t * 1.6) + 0.9 * (1 - span(at, 3.72, 4.1)) - 0.45 * stroke);
        tail(set, 'R', 0, 0, 0.05 * Math.sin(t * 1.6 + 2) - 0.9 * (1 - span(at, 3.92, 4.3)) + 0.34 * stroke);
      }, {
        idle: { ...own, lids: eyes, grin: FOLDED },
        cheer: { ...prismfox.poses.cheer, ...own, aura: [0, 0, 0], lids: FOLDED },
      });

      return play(s, {
        seconds: 6.4,
        moments: [1.6, 2.8, 6.3],
        glow: '#8CC8E8',
        colours: ['#DDF8FF', '#FF9EC4', '#FFE27A', '#8CF0C0', '#A0A8FF'],
        cues: [
          [0.02, (h) => h.stage.sound('radiantHush')],
          ...rays.map(([, on], i) => [on + 0.12, (h: Hatch) => {
            h.stage.sound('radiantChime');
            h.stage.buzz(10 + 5 * i);
            h.burst('ring', 1, 0, MID, 0, 0, 40 + 12 * i, 0.6, 0);
            h.burst('spark', 6, 0, MID, 80, 60, 4, 0.7, 0, 16);
          }] as const),
          [1.8, (h) => h.stage.sound('introRise')],
          [3.14, (h) => {
            h.stage.sound('buddyHatch');
            h.stage.buzz([20, 30, 30]);
            for (let c = 0; c < 5; c++) h.burst('spark', 7, 0, MID, 170, 110, 5, 1.1, c, 40);
            h.burst('ring', 1, 0, MID, 0, 0, 90, 0.7, 0);
          }],
          [3.74, (h) => (h.stage.sound('cardFlip'), h.burst('spark', 7, -44, -70, 60, 50, 4, 0.8, 1, 24))],
          [3.94, (h) => (h.stage.sound('cardFlip'), h.burst('spark', 7, 48, -50, 60, 50, 4, 0.8, 4, 24))],
          [4.86, (h) => (h.stage.sound('starLand'), h.burst('spark', 14, 0, -110, 130, 30, 4.4, 1, 2, 90))],
          [5.5, (h) => (h.stage.sound('buddyCall'), h.burst('spark', 14, 0, -100, 110, 70, 5, 0.9, 3, 80))],
        ],
        draw(h, t) {
          at = t;
          const was = ctx.globalAlpha;
          const dark = easeInOut(span(t, 0, 0.45)) * (0.66 - 0.2 * span(t, 3.1, 3.8));
          ctx.globalAlpha = was * dark;
          ctx.fillStyle = '#0A0820';
          ctx.fillRect(-half, top, half * 2, low - top);
          ctx.globalAlpha = was;

          // what went in white comes out in seven colours, over the whole room
          const part = easeOutCubic(span(t, 3.1, 3.9));
          if (part > 0) {
            ctx.globalCompositeOperation = 'lighter';
            ctx.save();
            ctx.translate(0, MID);
            for (let i = 0; i < 7; i++) {
              const a = (i - 3) * 0.36 * part + 0.03 * Math.sin(t * 0.8 + i);
              ctx.fillStyle = fans[i]!;
              // a wide pale one under a narrow bright one: the colours run into each other
              for (let j = 0; j < 3; j++) {
                const open = 0.03 + (0.1 + 0.075 * j) * part;
                ctx.globalAlpha = was * (0.3 - 0.09 * span(t, 4.2, 5));
                ctx.beginPath();
                ctx.moveTo(0, 0);
                ctx.arc(0, 0, far, -Math.PI / 2 + a - open, -Math.PI / 2 + a + open);
                ctx.fill();
              }
            }
            ctx.restore();
            ctx.globalCompositeOperation = 'source-over';
            ctx.globalAlpha = was;
          }
          h.cushion(1 - span(t, 3.1, 3.4) * 0.5);

          const clear = easeInOut(span(t, 1.75, 2.35));
          const gone = span(t, 3.1, 3.42);
          const hum = 1 + 0.012 * Math.sin(t * 24) * span(t, 1.2, 1.7) * (1 - clear);
          let lit = 0;
          for (const [, on] of rays) lit += span(t, on + 0.1, on + 0.3) / 3;
          if (gone < 1) {
            h.shade(0, -SEAT, 32);
            h.shine(0, MID, 78, 0.6 * lit * (1 - gone) * (1 - 0.4 * clear), 0);
            // she sleeps, and the glass goes up and down with her
            const nap = 1 + 0.022 * Math.sin(t * 3.4);
            h.pic('buddyhatch/prismfox_sleep', 0, -SEAT - 11 - 6 * gone, 0.5 * jolt(t, 2.86, 0.24, 2) * 0.05, 0.86 * (1 + 0.1 * gone), 0.86 * nap, clear * (1 - gone));
            if (clear > 0) h.pic('buddyhatch/prismfox_glass', 0, -SEAT - 6 * gone, 0, 1 + 0.34 * gone, undefined, (0.95 - 0.7 * span(t, 2.0, 2.5)) * clear * (1 - gone));
            if (clear < 1 && !h.pic('buddyhatch/prismfox_shell', 0, -SEAT, 0, hum, 2 - hum, 1 - clear)) h.egg(0, -SEAT, 0, '#C2CCE0', '#5C7890', 1 - clear);
          }
          // three beams, one from each side and one from above
          const away = 1 - span(t, 3.05, 3.25);
          if (away > 0) {
            ctx.globalCompositeOperation = 'lighter';
            ctx.fillStyle = beam;
            for (const [a, on] of rays) {
              const u = easeOutCubic(span(t, on, on + 0.2));
              if (u <= 0) continue;
              ctx.save();
              ctx.translate(0, MID);
              ctx.rotate(a);
              // once the shell is clear they stop at the glass, not in her eyes
              const end = Math.min(-far * (1 - u), -(a ? 37 : 45) * clear);
              const thick = 0.7 + 0.3 * Math.sin(t * 5 + a * 4) * 0.3 + 0.5 * span(t, 2.7, 3.1);
              for (let i = 0; i < 2; i++) {
                ctx.globalAlpha = was * away * (i ? 0.75 : 0.26);
                const b = (i ? 2.2 : 7) * thick;
                ctx.beginPath();
                ctx.moveTo(-b * 1.5, -far);
                ctx.lineTo(b * 1.5, -far);
                ctx.lineTo(b, end);
                ctx.lineTo(-b, end);
                ctx.fill();
              }
              ctx.restore();
            }
            ctx.globalCompositeOperation = 'source-over';
            ctx.globalAlpha = was;
            h.shine(0, MID, 24 + 20 * span(t, 2.7, 3.1), lit * away * 0.9 * (1 - clear) + 0.8 * span(t, 2.85, 3.1) * away, 0);
          }
          s.light(0.28 * hold(span(t, 3.02, 3.5), 0.3));

          const come = span(t, 3.2, 3.5);
          if (come <= 0) return;
          // she gets up out of the colours: the head, then one tail, then the other, and last the eyes
          eyes[4] = 1 - easeOutBack(span(t, 4.4, 4.56), 1.1) + hold(span(t, 4.62, 4.76), 0.4);
          size(arc, easeOutBack(span(t, 4.82, 5.22), 1.2));
          const cheer = span(t, 5.5, 5.64);
          const hop = Math.sin(span(t, 5.5, 5.86) * Math.PI) * 8;
          const y = -SEAT + 5;
          if (arc[3] > 0) h.pic('buddy/prismfox_rainbow', 0, y - 4, 0, arc[3] * 1.06, undefined, 0.95, 0, -26);
          h.shade(0, y, 34, hop);
          ctx.globalAlpha = was * come;
          h.buddy(act, 0, y - hop, cheer > 0 ? 'cheer' : 'idle', 'idle', cheer > 0 ? cheer : 1, t, 0.94 * (0.86 + 0.14 * easeOutBack(come)));
          ctx.globalAlpha = was;
          h.shine(0, MID, 80, 0.7 * (1 - span(t, 3.2, 3.9)), 0);
        },
      });
    },
  },
};
export default prismfox;
