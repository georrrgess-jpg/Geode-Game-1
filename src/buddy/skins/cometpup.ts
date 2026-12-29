/** The Comet Pup: he chased his tail once round the sun, and it caught fire, the cold kind. */
import * as B from './_boxesD';
import { sprite } from '../../render/sprites';
import { acting, clamp, CUSHION, easeInOut, easeOutBack, easeOutCubic, jolt, play, SEAT, span, TAU, type Hatch } from '../cast/_hatch';
import { breath, FOLDED, habit, hold, smooth, type BuddyModule, type SetPart } from '../cast/_kit';
import { partsOf } from '../cast/_kitNew';
import { turning } from './_sky';
import type { BuddySkin } from './types';

type Row = [dx: number, dy: number, turn: number, sx: number, sy: number];
const row = (sx = 1, sy = sx): Row => [0, 0, 0, sx, sy];
const size = (r: Row, x: number, y = x): void => {
  r[3] = x;
  r[4] = y;
};

const star = row(0);
const starsA = row(0);
const starsB = row(0);
const heart = row();
const tails = [row(), row(), row()] as const;
const ears = [row(), row()] as const;
const own = { star, starsA, starsB, heart, tailA: tails[0], tailB: tails[1], tailC: tails[2], earA: ears[0], earB: ears[1] };

/** Cold fire: it licks and stretches; `long` is how far it streams. */
function burn(set: SetPart, t: number, long = 1, sway = 0.05): void {
  (['tailA', 'tailB', 'tailC'] as const).forEach((n, i) => {
    const lick = Math.sin(t * 5.3 + i * 2.1) * 0.6 + Math.sin(t * 8.7 + i) * 0.4;
    size(tails[i]!, long * (1 + 0.035 * lick), long * (1 + 0.06 * lick));
    set(n, 0, 0, sway * Math.sin(t * 1.6 - i * 0.8) + 0.02 * lick);
  });
  const lick = Math.sin(t * 6.1);
  size(ears[0], 1 + 0.03 * lick, 1);
  size(ears[1], 1 - 0.03 * lick, 1);
}
/** Two swarms of ice sparks rise beside him in turn. */
function swarm(set: SetPart, t: number): void {
  for (const [name, r, off, x] of [['starsA', starsA, 0, -40], ['starsB', starsB, 0.5, 34]] as const) {
    const u = (t / 3.8 + off) % 1;
    size(r, 0.95 * hold(u, 0.35));
    set(name, x + 6 * Math.sin(u * 5 + off * 9), 6 - 62 * u, 0.25 * Math.sin(u * 4));
  }
}
/** The little shooting star: its head at x, y, on its way in the direction `way`. */
const fly = (set: SetPart, x: number, y: number, way: number): void => set('star', x, y + 60, way);

const cometpup: BuddyModule = {
  id: 'cometpup',
  pack: 'buddy-cometpup',
  size: 0.98,
  parts: partsOf(B, 'cometpup', [
    ['aura', null, 'aura'], ['halo', 'aura'], ['tailC', 'aura'], ['tailB', 'aura'], ['tailA', 'aura'], ['starsB', null], ['legC', 'aura'], ['legD', 'aura'],
    ['body', 'aura'], ['legA', 'aura'], ['legB', 'aura'], ['outfit', 'body', 'outfit'], ['heart', 'body'], ['earA', 'halo'], ['earB', 'halo'],
    ['head', 'halo'], ['lids', 'head'], ['muzzle', 'head'], ['tongue', 'head'], ['grin', 'head'], ['starsA', null], ['star', null],
  ]),
  poses: {
    idle: { ...own, lids: FOLDED, grin: FOLDED },
    blink: { ...own, grin: FOLDED },
    windup: {
      // chest on the floor, tail in the air
      ...own, aura: [-11, 1, -0.04], halo: [-4, 11, -0.09], body: [-1, 4, 0.06], legA: [4, 0, -0.36], legB: [5, 0, -0.34], legC: [-2, 0, 0.05], legD: [-2, 0, 0.05],
      earA: [0, 1, -0.3], earB: [0, 1, 0.12], tailA: [0, -3, 0.32, 1.1, 1.14], tailB: [0, -3, 0.24, 1.1, 1.14], tailC: [0, -3, 0.16, 1.1, 1.14], lids: [0, 0, 0, 1, 0.3],
    },
    hit: {
      ...own, aura: [25, -6, 0.17], halo: [11, 7, 0.1], body: [4, 0, 0], legA: [2, 1, -0.8], legB: [6, 2, -0.72], legC: [-3, 3, 0.5], legD: [-2, 3, 0.45],
      tailA: [2, 0, -0.2, 1.3, 1.05], tailB: [2, 0, -0.4, 1.25, 1.1], tailC: [2, 0, -0.58, 1.2, 1.1], earA: [0, 2, -0.45], earB: [0, 2, -0.62], lids: [0, 0, 0, 1, 0.45],
    },
    cheer: {
      ...own, aura: [0, -11, 0], halo: [0, -3, -0.05], legA: [0, 0, 0.5], legB: [0, 0, -0.55], legC: [0, 5, 0.12], legD: [0, 5, -0.12],
      tailA: [0, 0, 0.16, 1.12, 1.12], tailB: [0, 0, 0.1, 1.12, 1.12], tailC: [0, 0, 0.06, 1.12, 1.12], earA: [0, -2, 0.18], earB: [0, -2, -0.18],
    },
  },
  tip: [54, -40],
  live(t, set) {
    const b = breath(t, 2.3);
    set('body', 0, 0.6 * b, 0);
    burn(set, t, 1, 0.07);
    swarm(set, t);
    set('earA', 0, 0, 0.035 * Math.sin(t * 1.7));
    set('earB', 0, 0, -0.035 * Math.sin(t * 1.7 + 0.6));
    // the meteor on his collar swings, and glows as it does
    set('heart', 0, 0, 0.09 * Math.sin(t * 1.9));
    size(heart, 1 + 0.03 * Math.sin(t * 3.8));
    size(star, 0);
    const p = habit(t, 11, 4.4);
    if (p < 0) {
      set('halo', 0, 1.1 * b, 0.03 * breath(t, 4.8));
      return;
    }
    // a shooting star comes by, goes round his head, and sits on his nose; one sneeze, and it is many
    const go = clamp(p / 0.56, 0, 1);
    const near = 1 - smooth((go - 0.72) / 0.28);
    const a = Math.PI * 0.95 + go * TAU * 1.42;
    const at = (q: number): readonly [number, number] => {
      const w = Math.PI * 0.95 + q * TAU * 1.42;
      const n = 1 - smooth((q - 0.72) / 0.28);
      return [1 + (62 * n + 0.5) * Math.cos(w), -63 - 48 * n * Math.sin(w - 0.3)];
    };
    const [x, y] = at(go);
    const [x2, y2] = at(go + 0.01);
    const sit = clamp((p - 0.56) / 0.16, 0, 1);
    const sneeze = clamp((p - 0.74) / 0.26, 0, 1);
    if (sneeze <= 0) {
      size(star, 0.62 * smooth(go * 8) * (1 - 0.25 * (1 - near)));
      fly(set, x, y - 1.2 * Math.abs(Math.sin(sit * 9)), go < 1 ? Math.atan2(y2 - y, x2 - x) : 0.5 * Math.sin(sit * 6));
    }
    const look = hold(go, 0.12);
    const back = smooth((p - 0.64) / 0.1) * (1 - smooth(sneeze * 9));
    const out = jolt(sneeze, 0, 0.8, 2);
    set('halo', 5 * Math.cos(a) * look * near, 1.1 * b - 3 * Math.sin(a) * look * near - 5 * back + 7 * Math.max(0, out), 0.10 * Math.cos(a) * look * near - 0.12 * back + 0.12 * out);
    if (sneeze > 0) {
      set('earA', 0, 0, -0.35 * out);
      set('earB', 0, 0, 0.35 * out);
      size(starsA, 1.5 * hold(sneeze, 0.2));
      set('starsA', 40 * easeOutCubic(sneeze) + 40 - starsAt(t), -34 * sneeze - 24, sneeze);
      for (const r of tails) r[4] *= 1 + 0.18 * Math.max(0, out);
    }
  },
  trick(t, set) {
    // once up and over the bench like the real thing, his tail behind him
    const p = clamp(t / 0.8, 0, 1);
    const up = Math.sin(p * Math.PI);
    burn(set, t * 2, 1 + 0.2 * up, 0.04);
    set('aura', -16 * Math.sin(p * TAU), -30 * up ** 0.8, -0.30 * Math.cos(p * Math.PI) * hold(p, 0.2));
    for (const [leg, turn] of [['legA', 0.5], ['legB', -0.55], ['legC', 0.35], ['legD', -0.35]] as const) set(leg, 0, 3 * up, turn * up);
    for (const [n, k] of [['tailA', 0.30], ['tailB', -0.05], ['tailC', -0.4]] as const) set(n, 0, 0, k * up * Math.sin(p * TAU + 0.6));
    set('earA', 0, 0, -0.3 * up);
    set('earB', 0, 0, -0.3 * up);
    set('halo', 0, 0, -0.08 * up);
    size(star, 0.9 * hold(p, 0.2));
    const a = -Math.PI * 0.9 + p * TAU;
    fly(set, 60 * Math.cos(a), -58 + 52 * Math.sin(a), a + Math.PI / 2);
    size(starsA, 1.3 * hold(p, 0.3));
    size(starsB, 1.3 * hold(p, 0.3));
  },
  hatch: {
    seconds: 5.6,
    assets: [CUSHION, 'buddyhatch/cometpup_rock', 'buddy/cometpup_star', 'buddy/cometpup_halo', 'buddy/cometpup_starsA'],
    build(s) {
      const { ctx, w, h: high } = s;
      const k = Math.min(w / 184, (high * 0.94) / 178);
      const half = w / 2 / k;
      const top = -(high * 0.5 + 72 * k) / k;
      const low = (high * 0.5 - 72 * k) / k;
      const down = (from: number, to: number, stops: readonly (readonly [number, string])[]): CanvasGradient => {
        const g = ctx.createLinearGradient(0, from, 0, to);
        for (const [q, c] of stops) g.addColorStop(q, c);
        return g;
      };
      const stars = Array.from({ length: 30 }, (_, i) => ({
        x: (((i * 0.7549) % 1) * 2 - 1) * half, y: top + ((i * 0.5698 + 0.2) % 1) * -top * 0.8, r: 0.1 + 0.24 * ((i * 0.71) % 1) ** 2, p: i * 1.3,
      }));
      const sky = turning(ctx, top, 0, [[0, '#050926'], [0.5, '#122064'], [0.85, '#3A3CA8'], [1, '#6C5CD0']], [[0, '#1C1668'], [0.38, '#4C34C0'], [0.66, '#9C5CE8'], [0.86, '#F49CDC'], [1, '#FFDCE8']]);
      const hills = [
        { y: [-60, -84, -58, -40, -62, -92, -64], dark: down(-92, 0, [[0, '#2C3488'], [1, '#4048A4']]), lit: down(-92, 0, [[0, '#A884F0'], [1, '#F0C4F4']]) },
        { y: [-18, -28, -20, -13, -17, -27, -20], dark: down(-28, low, [[0, '#7C94E4'], [0.2, '#4C5CB4'], [1, '#1A2260']]), lit: down(-28, low, [[0, '#FFFFFF'], [0.2, '#C4E2FF'], [1, '#5C84E0']]) },
      ];
      const ridge = (y: readonly number[]): void => {
        ctx.beginPath();
        ctx.moveTo(-half - 2, low);
        ctx.lineTo(-half - 2, y[0]!);
        for (let i = 1; i < y.length; i++) {
          const x = -half + ((half * 2) / (y.length - 1)) * i;
          ctx.quadraticCurveTo(x - half / (y.length - 1) - 3, (y[i - 1]! + y[i]!) / 2 - 5, x + (i === y.length - 1 ? 2 : 0), y[i]!);
        }
        ctx.lineTo(half + 2, low);
        ctx.fill();
      };
      const veils = (['rgba(120,255,226,', 'rgba(170,150,255,', 'rgba(255,170,240,'] as const).map((c) => down(-250, -70, [[0, `${c}0)`], [0.6, `${c}0.20)`], [1, `${c}0)`]]));
      const PASS = 0.35;
      const FALL = 1.0;
      const BANG = 1.75;
      const KNOCK = [2.25, 2.62, 2.92] as const;
      const OPEN = 3.2;
      const CHEER = 4.35;
      const R = 33;

      let at = 0;
      const shut = row();
      const act = acting(cometpup, (t, set) => {
        const flare = easeOutBack(span(at, OPEN + 0.1, OPEN + 0.6), 1.8);
        burn(set, t, 0.3 + 0.7 * flare + 0.25 * hold(span(at, CHEER, CHEER + 0.8), 0.3), 0.07);
        swarm(set, t);
        const shake = jolt(at, OPEN + 0.5, 0.45, 6);
        set('body', 0, 0.6 * breath(t, 1.8), 0);
        set('halo', 0, 1 * breath(t, 1.8) + 7 * (1 - flare), 0.12 * shake);
        set('earA', 0, 0, -0.7 * (1 - flare) + 0.4 * shake);
        set('earB', 0, 0, 0.7 * (1 - flare) + 0.4 * shake);
        set('heart', 0, 0, 0.16 * Math.sin(t * 3));
        size(heart, 1);
        size(star, 0);
        shut[4] = 1 - easeOutBack(span(at, OPEN + 0.36, OPEN + 0.5), 1.1);
      }, {
        idle: { ...own, lids: shut, grin: FOLDED },
        cheer: { ...cometpup.poses.cheer, aura: [0, 0, 0], lids: FOLDED },
      });
      return play(s, {
        seconds: 5.6,
        moments: [0.8, 2.7, 5.5],
        glow: '#5CB8FF',
        sky: true,
        colours: ['#FFFFFF', '#7CE4FF', '#3C8CFF', '#FFE27A', '#A88CFF'],
        cues: [
          [0.05, (h) => h.stage.sound('introDusk')],
          [PASS, (h) => h.stage.sound('introSweep')],
          [FALL, (h) => h.stage.sound('introRise')],
          [BANG, (h) => {
            h.stage.sound('introImpact');
            h.stage.buzz([60, 30, 40]);
            h.burst('chip', 16, 0, -SEAT - 10, 230, 170, 4.5, 1.1, 1, 50);
            h.burst('dust', 14, 0, -SEAT - 4, 210, 50, 9, 1, 0, 70);
            h.burst('spark', 20, 0, -SEAT - 24, 200, 180, 5.5, 1.1, 0, 40);
            h.burst('ring', 1, 0, -SEAT - 20, 0, 0, 100, 0.6, 1);
          }],
          ...KNOCK.map((on, i) => [on, (h: Hatch) => {
            h.stage.sound('mineHit');
            h.stage.buzz(14 + 8 * i);
            h.burst('spark', 6 + 3 * i, 0, -SEAT - 34, 110, 90, 4.4, 0.8, i % 3, 30);
          }] as const),
          [OPEN, (h) => {
            h.stage.sound('skinLegendary');
            h.stage.sound('buddyHatch');
            h.stage.buzz([30, 30, 70]);
            for (const i of [1, 2, 4]) h.burst('chip', 9, 0, -SEAT - 34, 240, 190, 5, 1.2, i, 50);
            h.burst('spark', 28, 0, -SEAT - 40, 240, 180, 6, 1.3, 3, 60);
            h.burst('ring', 1, 0, -SEAT - 40, 0, 0, 125, 0.7, 1);
          }],
          [CHEER, (h) => {
            h.stage.sound('buddyCall');
            h.stage.sound('radiantChime');
            for (let i = 0; i < 5; i++) h.burst('spark', 5, -44 + 22 * i, -96, 120, 120, 5.5, 1, i, 24);
          }],
        ],
        draw(h, t) {
          at = t;
          const was = ctx.globalAlpha;
          const come = easeInOut(span(t, 0, 0.35));
          const day = easeInOut(span(t, OPEN, OPEN + 0.7));
          const layer = (dark: CanvasGradient, lit: CanvasGradient, paint: () => void): void => {
            ctx.globalAlpha = was * come;
            ctx.fillStyle = day < 1 ? dark : lit;
            paint();
            if (day > 0 && day < 1) {
              ctx.globalAlpha = was * day;
              ctx.fillStyle = lit;
              paint();
            }
            ctx.globalAlpha = was;
          };
          ctx.globalAlpha = was * come;
          ctx.fillStyle = sky(day);
          ctx.fillRect(-half, top, half * 2, -8 - top); // (the snow covers the rest)
          ctx.globalAlpha = was;
          if (day > 0) {
            // northern lights, three veils that sway
            ctx.globalCompositeOperation = 'lighter';
            veils.forEach((g, i) => {
              ctx.globalAlpha = was * day * (0.7 + 0.2 * Math.sin(t * 1.3 + i * 2));
              ctx.fillStyle = g;
              const mid = (i - 1) * half * 0.62;
              const sway = 9 * Math.sin(t * 0.8 + i * 1.7);
              for (const w of [1, 0.72, 0.46, 0.22]) {
                const l = mid - 30 * w;
                const r = mid + 30 * w;
                ctx.beginPath();
                ctx.moveTo(l + sway, -250);
                ctx.bezierCurveTo(l + 22 - sway, -190, l - 24 + sway, -140, l, -70);
                ctx.lineTo(r, -70);
                ctx.bezierCurveTo(r - 24 + sway, -140, r + 22 - sway, -190, r + sway, -250);
                ctx.fill();
              }
            });
            ctx.globalCompositeOperation = 'source-over';
            ctx.globalAlpha = was;
          }
          for (const q of stars) h.pic('buddy/cometpup_starsA', q.x, q.y + 30, 0, q.r, undefined, come * (0.55 + 0.45 * Math.sin(t * 1.9 + q.p * 2)) * (1 - 0.4 * day), 0, -30);
          const one = (x: number, y: number, way: number, big: number, alpha = 1): void => void h.pic('buddy/cometpup_star', x, y + 60, way, big, undefined, alpha, 0, -60);
          // far away first, from left to right behind the hills
          const far = span(t, PASS, PASS + 0.85);
          if (far > 0 && far < 1) one(-half - 20 + (half * 2 + 60) * far, -168 + 78 * far * far, 0.2 + 0.5 * far, 0.55, hold(far, 0.1));
          for (const q of hills) layer(q.dark, q.lit, () => ridge(q.y));
          if (day > 0) {
            const burst = 1 - span(t, OPEN + 0.4, OPEN + 0.8);
            if (burst > 0) h.pic('buddy/cometpup_halo', 0, -8, t * 0.12, 0.9, undefined, burst, 0, -62);
          }
          h.cushion(jolt(t, BANG, 0.45, 3));

          // and now it comes here
          const fall = span(t, FALL, BANG);
          const Y = -SEAT - R + 5;
          if (fall > 0 && fall < 1) {
            const u = fall ** 1.35;
            const x = (half + 30) * (1 - u);
            const y = top + 10 + (Y - top - 10) * u;
            const way = Math.atan2(Y - top - 10, -(half + 30));
            h.shine(x, y, 30 + 50 * u, 0.9, 1);
            one(x, y, way, 1.2 + 2.6 * u);
          }
          const gone = span(t, OPEN, OPEN + 0.6);
          if (t >= BANG && t > OPEN - 0.02) {
            const y = -SEAT + 5;
            const cheer = span(t, CHEER, CHEER + 0.14);
            const hop = Math.sin(span(t, CHEER, CHEER + 0.45) * Math.PI) * 15;
            h.shade(3, y, 45, hop);
            h.buddy(act, 5, y - hop, cheer > 0 ? 'cheer' : 'idle', 'idle', cheer > 0 ? cheer : 1, t, 1.12 * (0.72 + 0.28 * easeOutBack(span(t, OPEN, OPEN + 0.35), 1.8)));
          }
          if (t >= BANG && gone < 1) {
            // the stone: hot blue from inside, three knocks, and it is in pieces
            const knock = KNOCK.reduce((a, on) => a + jolt(t, on, 0.28, 3), 0);
            const hot = clamp(KNOCK.reduce((a, on) => a + 0.33 * easeOutCubic(span(t, on, on + 0.15)), 0), 0, 1);
            h.shine(0, Y, 56 + 24 * hot, (0.35 + 0.6 * hot) * (1 - gone), 1);
            const flat = jolt(t, BANG, 0.35, 2);
            for (const side of gone > 0 ? [-1, 1] : [0]) {
              ctx.save();
              ctx.translate(3 * knock + side * 105 * easeOutCubic(gone), Y - 3 * Math.abs(knock) + 190 * gone * gone - 50 * gone);
              ctx.rotate(0.05 * knock + side * 1.6 * gone);
              if (side) {
                ctx.beginPath();
                ctx.moveTo(side * 70, -60);
                for (const [x, y] of [[3, -60], [-5, -28], [6, -12], [-6, 4], [4, 20], [0, 60]] as const) ctx.lineTo(x, y);
                ctx.lineTo(side * 70, 60);
                ctx.clip();
              }
              h.pic('buddyhatch/cometpup_rock', 0, 0, 0, 1 + 0.10 * flat, 1 - 0.12 * flat, 1 - smooth((gone - 0.6) / 0.4), 0, 0);
              ctx.restore();
            }
          }
          s.light(0.4 * hold(span(t, BANG - 0.03, BANG + 0.35), 0.15) + 0.35 * hold(span(t, OPEN - 0.05, OPEN + 0.4), 0.2));
          // small ones fall from the sky when he calls
          if (t > CHEER) {
            for (let i = 0; i < 8; i++) {
              const u = span(t, CHEER + 0.07 * i, CHEER + 0.07 * i + 0.75);
              if (u <= 0 || u >= 1) continue;
              const x = (((i * 0.618 + 0.1) % 1) * 2 - 0.7) * half;
              one(x - 60 * u, top + 24 + (i % 3) * 22 + 120 * u, Math.PI - 1.1, 0.42 + 0.14 * (i % 3), hold(u, 0.25));
            }
          }
        },
      });
    },
  },
};
/** Where the swarm of live() left the sparks, so that the sneeze can lead them elsewhere. */
function starsAt(t: number): number {
  const u = (t / 3.8) % 1;
  return 6 * Math.sin(u * 5);
}

/** A comet comes down on the rock, slantwise: its tail stays in the air, stars and ice fly from it. */
function strike(ctx: CanvasRenderingContext2D, x: number, y: number, age: number, r: number): void {
  const u = age / 0.64;
  if (u >= 1) return;
  const halo = sprite('buddy/cometpup_halo');
  const comet = sprite('buddy/cometpup_star');
  const glint = sprite('buddy/cometpup_starsA');
  const was = ctx.globalAlpha;
  const out = easeOutCubic(u);
  ctx.save();
  ctx.translate(x, y);
  if (halo) {
    const k = r * (0.8 + 1.3 * out);
    ctx.globalAlpha = was * (1 - u) ** 1.2;
    ctx.save();
    ctx.rotate(u * 0.8);
    ctx.drawImage(halo, -k, -k, k * 2, k * 2);
    ctx.restore();
  }
  // the tail: long blades of cold fire back the way it came
  ctx.globalAlpha = was * clamp((1 - u) * 1.7, 0, 1);
  for (const [turn, long, wide, colour] of [[-0.52, 1.5, 0.27, '#3A4CF0'], [-1.09, 1.4, 0.25, '#3A4CF0'], [-0.80, 2.0, 0.31, '#2C9CFF'], [-0.66, 1.45, 0.16, '#A8F0FF'], [-0.94, 1.35, 0.15, '#A8F0FF'], [-0.80, 1.65, 0.12, '#FFFFFF']] as const) {
    const l = r * long * (0.55 + 0.45 * easeOutCubic(clamp(u / 0.2, 0, 1))) * (1 - 0.35 * u);
    const w = r * wide * (1 - 0.55 * u);
    ctx.save();
    ctx.rotate(turn);
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(-w * 0.8, 0);
    ctx.quadraticCurveTo(0, -w * 1.5, l * 0.5, -w * 0.5);
    ctx.quadraticCurveTo(l * 0.8, -w * 0.1, l, w * 0.3 * Math.sin(u * 9 + turn * 5));
    ctx.quadraticCurveTo(l * 0.7, w * 0.5, l * 0.45, w * 0.7);
    ctx.quadraticCurveTo(0, w * 1.4, -w * 0.8, 0);
    ctx.fill();
    ctx.restore();
  }
  if (comet) {
    const w = r * 0.95;
    const h = (w * comet.height) / comet.width;
    for (let i = 0; i < 8; i++) {
      const a = 0.79 + (i / 7) * 3.3;
      const far = r * (0.2 + (1.15 + 0.35 * (i % 2)) * out);
      ctx.save();
      ctx.globalAlpha = was * clamp((1 - u) * 1.9, 0, 1);
      ctx.translate(Math.cos(a) * far, Math.sin(a) * far + r * 0.3 * u * u);
      ctx.rotate(a);
      const k = 0.55 + 0.25 * (i % 2);
      ctx.drawImage(comet, -w * 0.78 * k, (-h / 2) * k, w * k, h * k);
      ctx.restore();
    }
  }
  if (glint) {
    const k = r * (0.55 + 0.9 * out);
    ctx.globalAlpha = was * hold(u, 0.2);
    ctx.drawImage(glint, -k * 0.75, -k, k * 1.5, k * 2);
  }
  ctx.restore();
}

const skin: BuddySkin = {
  id: 'cometpup', buddy: 'emberpup', name: 'Comet Pup', blurb: 'He chased his tail round the sun, and it caught cold fire.',
  rarity: 'LEGENDARY', module: cometpup, strike, debut: cometpup.hatch,
};
export default skin;
