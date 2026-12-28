/** Gearwing: a longcase clock that became an owl. Reads the hour from his own eyes, and is always late. */
import * as B from './_boxesC1';
import { acting, clamp, CUSHION, easeInOut, easeOutBack, easeOutCubic, jolt, play, SEAT, span, TAU, type Hatch } from './_hatch';
import { breath, FOLDED, habit, hold, smooth, type BuddyModule, type SetPart } from './_kit';
import { partsOf, spinAbout } from './_kitNew';

const LEFT = ['wingA1', 'wingA2', 'wingA3', 'wingA4'] as const;
const RIGHT = ['wingB1', 'wingB2', 'wingB3', 'wingB4'] as const;
/** What each slat turns from rest: shut against his sides, and spread over the whole width. */
const SHUT = [0.98, 0.7, 0.42, 0.14] as const;
const WIDE = [-1.12, -1.0, -0.86, -0.7] as const;

/** `v` from -1 (shut) by way of 0 (at rest) to 1 (spread), slat after slat like a drawn blind. */
function fan(set: SetPart, side: readonly string[], v: number): void {
  const s = side === LEFT ? -1 : 1;
  for (let i = 0; i < 4; i++) {
    const u = v <= 0 ? -v : easeOutBack(clamp(v * 1.75 - i * 0.25, 0, 1), 1.4);
    set(side[i]!, 0, 0, s * u * (v <= 0 ? SHUT[i]! : WIDE[i]!));
  }
}
/** A hand that jumps from mark to mark. */
const ticks = (t: number, every: number): number => Math.floor(t / every) + easeOutBack(clamp((t % every) / 0.13, 0, 1), 2.4);
const spread = (k: number): BuddyModule['poses']['idle'] => ({
  wingA1: [0, 0, -k * WIDE[0]], wingA2: [0, 0, -k * WIDE[1]], wingA3: [0, 0, -k * WIDE[2]], wingA4: [0, 0, -k * WIDE[3]],
  wingB1: [0, 0, k * WIDE[0]], wingB2: [0, 0, k * WIDE[1]], wingB3: [0, 0, k * WIDE[2]], wingB4: [0, 0, k * WIDE[3]],
});

const gearwing: BuddyModule = {
  id: 'gearwing',
  pack: 'buddy-gearwing',
  size: 0.96,
  parts: partsOf(B, 'gearwing', [
    ['aura', null, 'aura'], ['wingA1', 'aura'], ['wingA2', 'aura'], ['wingA3', 'aura'], ['wingA4', 'aura'],
    ['wingB1', 'aura'], ['wingB2', 'aura'], ['wingB3', 'aura'], ['wingB4', 'aura'], ['legL', null], ['body', 'aura'], ['pendulum', 'body'],
    ['head', 'aura'], ['timeA', 'head'], ['timeB', 'head'], ['lids', 'head'], ['grin', 'head'], ['outfit', 'head', 'outfit'],
    ['legR', 'aura'], ['chisel', 'legR'], ['claw', 'legR'],
  ]),
  poses: {
    idle: { lids: FOLDED, grin: FOLDED },
    blink: { grin: FOLDED },
    windup: {
      ...spread(0.8), aura: [-5, -2, -0.13], head: [0, 1, 0.12], lids: [0, 0, 0, 1, 0.45], grin: FOLDED, legR: [0, -3, -0.62], chisel: [0, 0, 0.35],
    },
    hit: {
      ...spread(-0.55), aura: [3, 1, -0.1], head: [2, 2, 0.14], lids: FOLDED, grin: FOLDED, legR: [3, -2, -0.12], chisel: [0, 0, 1.02],
    },
    cheer: { ...spread(1), aura: [0, -7, 0], legL: [0, -5, 0], head: [0, -1, -0.09], legR: [0, 0, -0.5], chisel: [0, 0, 0.25], timeA: [0, 0, 1], timeB: [0, 0, 1] },
  },
  tip: [83, -26],
  live(t, set) {
    const b = breath(t, 2.8);
    set('body', 0, 0.5 * b, 0);
    set('head', 0, 0.9 * b, 0.025 * breath(t, 5.6));
    set('pendulum', 0, 0, 0.17 * Math.sin(t * Math.PI));
    set('legR', 0, 0, 0.03 * breath(t - 0.5, 2.8));
    const s = ticks(t, 1);
    set('timeA', 0, 0, (s * TAU) / 12);
    set('timeB', 0, 0, (s * TAU) / 12);
    const p = habit(t, 10, 3.4);
    if (p < 0) {
      fan(set, LEFT, 0.05 * b);
      fan(set, RIGHT, 0.05 * b);
      return;
    }
    // what is the time? both hands run on and on, and it is an hour later than he thought
    const look = hold(p / 0.46, 0.25) * (p < 0.46 ? 1 : 0);
    set('head', -1 * look, 1 * look, -0.24 * look);
    const run = easeInOut(clamp((p - 0.06) / 0.36, 0, 1)) * TAU;
    set('timeA', 0, 0, run * 2);
    set('timeB', 0, 0, run * 3);
    const fright = hold(clamp((p - 0.46) / 0.54, 0, 1), 0.16) * (p > 0.46 ? 1 : 0);
    fan(set, LEFT, fright);
    fan(set, RIGHT, fright);
    const hop = p > 0.46 && p < 0.86 ? Math.abs(Math.sin(((p - 0.46) / 0.4) * Math.PI * 3)) : 0;
    set('aura', 0, -7 * hop, 0.05 * Math.sin(p * 40) * fright);
    set('legL', 0, -7 * hop, 0);
    set('legR', 0, 0, -0.4 * hop);
  },
  trick(t, set) {
    const p = clamp(t / 0.8, 0, 1);
    // once round, in twelve clicks
    const step = Math.floor(p * 12) + easeOutBack(clamp((p * 12 - Math.floor(p * 12)) / 0.6, 0, 1), 1.6);
    spinAbout(B, set, 'gearwing', 'head', 2.4, -73.5, (Math.min(12, step) * TAU) / 12);
    const up = hold(p, 0.22);
    fan(set, LEFT, up);
    fan(set, RIGHT, up);
    set('pendulum', 0, 0, 0.12 * Math.sin(p * TAU * 4));
  },
  hatch: {
    seconds: 4.8,
    assets: [CUSHION, 'buddyhatch/gearwing_case', 'buddyhatch/gearwing_door', 'buddyhatch/gearwing_hand', 'buddyhatch/gearwing_moon'],
    build(s) {
      let wingL = -1;
      let wingR = -1;
      let fix = 0;
      let turn = 0;
      const act = acting(gearwing, (t, set) => {
        fan(set, LEFT, wingL);
        fan(set, RIGHT, wingR);
        set('pendulum', 0, 0, 0.17 * Math.sin(t * Math.PI));
        // the chisel makes a fine screwdriver: his right eye was seven minutes slow
        set('legR', 0, 0, -0.55 * fix);
        set('chisel', 0, 0, -0.76 * fix + 0.05 * fix * Math.sin(t * 24));
        set('timeB', 0, 0, turn);
        set('head', 0, 0, 0.06 * fix);
      });
      const night = s.ctx.createLinearGradient(0, -200, 0, 30);
      night.addColorStop(0, 'rgba(12,20,66,0.72)');
      night.addColorStop(0.62, 'rgba(16,24,70,0.42)');
      night.addColorStop(1, 'rgba(16,20,50,0)');
      const STARS = [[-78, -196, 5], [-22, -210, 4], [14, -186, 6], [48, -214, 5], [76, -178, 4], [82, -132, 5], [-84, -120, 4], [36, -160, 3.4]] as const;
      const STRIKES = [1.0, 1.42, 1.84] as const;
      const DIAL = -SEAT - 69.6;
      const SILL = -SEAT - 4.2;

      /** The dark cupboard as a path: what is inside is seen only through it. */
      const cupboard = (h: Hatch): void => {
        const { ctx } = h;
        ctx.beginPath();
        ctx.moveTo(-21, SILL);
        ctx.lineTo(-21, SILL - 25);
        ctx.ellipse(0, SILL - 25, 21, 21, 0, Math.PI, TAU);
        ctx.lineTo(21, SILL);
        ctx.closePath();
      };

      return play(s, {
        seconds: 4.8,
        moments: [0.6, 2.42, 4.7],
        glow: '#8FB0F0',
        colours: ['#FFE9A6', '#9CB8FF', '#FFC53F', '#4CE89A'],
        cues: [
          [0.02, (h) => h.stage.sound('eggLand')],
          ...[0.3, 0.44, 0.58, 0.72, 0.86].map((at) => [at, (h: Hatch) => h.stage.sound('tick')] as const),
          ...STRIKES.map((at, i) => [at, (h: Hatch) => {
            h.stage.sound(i < 2 ? 'radiantChime' : 'starLand');
            h.stage.buzz(10 + i * 5);
            h.burst('ring', 1, 0, DIAL, 0, 0, 46 + i * 16, 0.7, 0);
            h.burst('spark', 5 + i * 3, 0, DIAL, 90, 60, 4, 0.7, 2, 26);
          }] as const),
          [1.98, (h) => (h.stage.sound('chestOpen'), h.burst('dust', 6, 0, -SEAT - 4, 60, 14, 7, 0.6, 0, 40))],
          [2.62, (h) => h.stage.sound('buddyHatch')],
          [2.98, (h) => (h.stage.sound('cardFlip'), h.stage.buzz(16), h.burst('spark', 18, 0, -66, 170, 70, 5, 0.9, 0, 90))],
          [4.02, (h) => h.stage.sound('tick')],
          [4.18, (h) => (h.stage.sound('tick'), h.burst('spark', 4, 22, -72, 30, 30, 4, 0.5, 2, 6))],
          [4.38, (h) => (h.stage.sound('buddyCall'), h.burst('spark', 14, 0, -90, 130, 80, 5, 0.9, 2, 70))],
        ],
        draw(h, t) {
          const { ctx } = h;
          const was = ctx.globalAlpha;
          // a workshop at midnight
          const w = s.w / h.k;
          ctx.fillStyle = night;
          ctx.fillRect(-w / 2 - 4, -400, w + 8, 460);
          // on a phone held sideways the sky is low, and wide
          const top = -s.h / 2 / h.k - 72;
          const mx = w > 230 ? -112 : -54;
          const my = Math.max(-164, top + 34);
          h.shine(mx, my, 62, 0.55, 1);
          h.pic('buddyhatch/gearwing_moon', mx, my + 1.2 * Math.sin(t * 0.9), -0.32, 0.9);
          for (let i = 0; i < STARS.length; i++) {
            const st = STARS[i]!;
            h.shine(st[0], Math.max(st[1], top + 8 + ((i * 17) % 44)), st[2] * (1.5 + 0.5 * Math.sin(t * 2.4 + i * 1.9)), 0.9, 0);
          }
          h.cushion(1 - span(t, 2.55, 2.9));
          let ring = 0;
          for (const at of STRIKES) ring += jolt(t, at, 0.36, 7);
          const land = jolt(t, 0.05, 0.25, 2);
          const go = easeInOut(span(t, 2.62, 3.0));
          const gone = span(t, 2.72, 3.12);
          const open = easeOutBack(span(t, 1.94, 2.24), 1.15);
          if (gone < 1) {
            // the case, and it steps back once he is out
            ctx.globalAlpha = was * (1 - gone);
            const cs = 1 - 0.12 * gone;
            h.shade(0, -SEAT, 34);
            h.shine(0, DIAL, 40, 0.3 + 0.4 * Math.abs(ring), 0);
            const y = -SEAT + land * 1.4;
            ctx.save();
            ctx.translate(0, y);
            ctx.scale(cs * (1 + 0.012 * ring), cs * (1 - 0.012 * ring));
            ctx.rotate(0.02 * ring);
            ctx.translate(0, SEAT);
            if (!h.pic('buddyhatch/gearwing_case', 0, -SEAT)) h.egg(0, -SEAT, 0, '#8E4C22', '#32150A');
            const hour = easeInOut(span(t, 0.28, 0.96));
            h.pic('buddyhatch/gearwing_hand', 0, DIAL, -1.05 + (TAU + 1.05) * hour, 0.62, 0.5);
            h.pic('buddyhatch/gearwing_hand', 0, DIAL, 1.05 - 1.05 * hour + TAU * 4 * hour, 0.56, 0.78);
            if (open > 0) {
              // two eyes in the dark, and they shut once before the light reaches them
              const lit = easeInOut(span(t, 2.4, 2.62));
              if (go <= 0) {
                ctx.save();
                cupboard(h);
                ctx.clip();
                h.buddy(act, 0, SILL - 0.5, 'idle', 'blink', 1, t, 0.41);
                ctx.globalAlpha = was * 0.93 * (1 - lit);
                ctx.fillStyle = '#170A08';
                ctx.fillRect(-24, SILL - 50, 48, 52);
                ctx.restore();
                const lid = Math.max(0.04, 1 - hold(span(t, 2.3, 2.42), 0.45)) * easeOutCubic(span(t, 2.1, 2.2));
                ctx.globalAlpha = was * (1 - lit);
                for (let i = -1; i < 2; i += 2) {
                  h.shine(0.8 + i * 5, SILL - 29, 10, 0.8 * lid, 3);
                  ctx.fillStyle = '#4CE89A';
                  ctx.beginPath();
                  ctx.ellipse(0.8 + i * 5, SILL - 29, 3.7, 3.7 * lid, 0, 0, TAU);
                  ctx.fill();
                  ctx.fillStyle = '#22100E';
                  ctx.beginPath();
                  ctx.ellipse(0.8 + i * 5, SILL - 29, 1.8, 1.8 * lid, 0, 0, TAU);
                  ctx.fill();
                }
                ctx.globalAlpha = was * (1 - gone);
              }
            }
            const leaf = Math.cos(open * 2.05);
            for (let i = 0; i < 2; i++) {
              ctx.save();
              if (i) ctx.scale(-1, 1);
              h.pic('buddyhatch/gearwing_door', 0, SILL, 0, Math.abs(leaf) < 0.04 ? 0.04 : leaf, 1, 1, -22, 0);
              ctx.restore();
            }
            ctx.restore();
            ctx.globalAlpha = was;
          }
          if (go <= 0) return;
          // out, down, and then the whole width
          const size = 0.41 + 0.59 * go;
          const y = SILL * (1 - go) + 1 - 16 * Math.sin(go * Math.PI);
          const wide = span(t, 2.98, 3.3) - easeInOut(span(t, 3.62, 3.88));
          wingL = -1 + 2 * wide + 0.6 * easeInOut(span(t, 3.86, 4.0)) + 0.4 * span(t, 4.3, 4.36);
          wingR = wingL;
          fix = smooth(span(t, 3.86, 4.0)) * (1 - smooth(span(t, 4.26, 4.36)));
          turn = -1.6 + 0.8 * easeOutBack(span(t, 4.0, 4.1), 2) + 0.8 * easeOutBack(span(t, 4.16, 4.26), 2);
          const cheer = span(t, 4.36, 4.5);
          if (go < 1) h.shine(0, y - 60 * size, 70, 0.4 * Math.sin(go * Math.PI), 0);
          h.shine(0, -66, 96, 0.4 * hold(span(t, 2.98, 3.7), 0.3), 0);
          h.shade(0, y, 30 * size, 20 * Math.sin(go * Math.PI));
          h.buddy(act, 0, y - 5 * Math.sin(cheer * Math.PI), cheer > 0 ? 'cheer' : 'idle', cheer > 0 ? 'idle' : 'blink', cheer > 0 ? cheer : 1, t, size * 0.94, 0.03 * jolt(t, 3.0, 0.4, 3));
        },
      });
    },
  },
};
export default gearwing;
