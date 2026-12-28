/** Barnaby: a tortoise with a whole workbench on his back. Heavy steps, and everything on him swings. */
import * as B from './_boxesB2';
import { acting, clamp, CUSHION, easeInOut, easeOutBack, easeOutCubic, jolt, play, SEAT, span, TAU } from './_hatch';
import { breath, FOLDED, HALF, habit, hold, smooth, type BuddyModule, type SetPart } from './_kit';
import { partsOf } from './_kitNew';

const AWAY = -4000;

/** One slow breath under a heavy load: what hangs swings after it, a little late. */
function carry(t: number, set: SetPart): void {
  const b = breath(t, 3);
  const late = breath(t - 0.45, 3);
  set('body', 0, 1.0 * b, 0.008 * breath(t, 6));
  set('neck', 0, 0.4 * b, 0);
  set('head', 0.5 * late, 0.7 * b, 0.028 * breath(t - 0.3, 6));
  set('sign', 0, 0, 0.09 * late);
  set('saw', 0, 0, 0.06 * late);
  set('lamp', 0, 0, 0.02 * late);
  set('armR', 0, 0, 0.02 * b);
}

const barnaby: BuddyModule = {
  id: 'barnaby',
  pack: 'buddy-barnaby',
  size: 1.0,
  parts: partsOf(B, 'barnaby', [
    ['aura', null, 'aura'], ['chips', 'aura', 'effect'], ['legB', null], ['legA', null], ['legC', null], ['body', 'aura'], ['bodybench', 'body'],
    ['saw', 'bodybench'], ['sign', 'bodybench'], ['lamp', 'bodybench'], ['curl', 'bodybench'], ['plane', 'bodybench'],
    ['neck', 'body'], ['head', 'neck'], ['lids', 'head'], ['grin', 'head'], ['outfit', 'head', 'outfit'],
    ['armR', 'body'], ['mallet', 'armR'], ['hand', 'armR'],
  ]),
  poses: {
    idle: { lids: FOLDED, grin: FOLDED },
    blink: { grin: FOLDED },
    // the mallet swings like a pendulum: back under the shell, then all his weight goes with it
    windup: {
      aura: [-6, 0, 0], body: [-1, -2, -0.08], head: [-3, 1, 0.1], lids: HALF, grin: FOLDED, armR: [-4, 0, 0.35], mallet: [0, 0, 0.75],
      sign: [0, 0, 0.35], saw: [0, 0, 0.25], lamp: [0, 0, -0.1], legC: [0, 0, 0.05],
    },
    hit: {
      aura: [6, 0, 0], body: [2, 1, 0.05], neck: [0, -1, 0], head: [-1, -3, -0.1], lids: FOLDED, grin: FOLDED, armR: [3, 0, -0.12], mallet: [0, 0, -1.12],
      sign: [0, 0, -0.45], saw: [0, 0, -0.3], lamp: [0, 0, 0.12],
    },
    cheer: {
      aura: [0, -2, 0], body: [0, -2, -0.05], neck: [0, -2, -0.1], head: [0, -3, -0.06], armR: [0, 0, -0.3], mallet: [0, 0, -0.5],
      sign: [0, 0, 0.3], saw: [0, 0, 0.2], lamp: [0, 0, -0.14],
    },
  },
  tip: [74, -23],
  live(t, set) {
    carry(t, set);
    set('chips', 0, 58, 0);
    const p = habit(t, 11, 4.2);
    if (p < 0) {
      set('curl', AWAY, 0, 0);
      return;
    }
    // he only has to lean: the plane runs down the plank by itself, twice
    const go = clamp(p / 0.62, 0, 1);
    const lean = Math.sin(go * TAU * 2) * hold(go, 0.12);
    set('body', 0, 0, 0.055 * lean);
    set('sign', 0, 0, -0.16 * lean);
    set('saw', 0, 0, -0.1 * lean);
    const run = 0.5 - 0.5 * Math.cos(go * TAU * 2);
    set('plane', 21 * run, 0, 0);
    // what comes off it is blown from the end of the bench
    if (p < 0.12) set('curl', AWAY, 0, 0);
    else if (p < 0.72) set('curl', 21 * run - 6, -2 * run, 1.6 * run);
    else {
      const q = (p - 0.72) / 0.28;
      if (q > 0.72) set('curl', AWAY, 0, 0);
      else set('curl', -6 - 120 * q * q, -34 * Math.sin(q * 3), -9 * q);
      const blow = hold(q, 0.25);
      set('head', -2 * blow, -3 * blow, -0.24 * blow);
    }
  },
  trick(t, set) {
    // one stamp, and the whole workshop jumps and lands in its place
    const p = clamp(t / 0.8, 0, 1);
    const hop = (from: number, high: number): number => {
      const q = clamp((p - from) / 0.5, 0, 1);
      return -high * 4 * q * (1 - q);
    };
    const land = jolt(p, 0.06, 0.4, 3);
    set('body', 0, 2.4 * land, 0);
    set('plane', 0, hop(0.08, 19), -0.5 * Math.sin(clamp((p - 0.08) / 0.5, 0, 1) * Math.PI));
    set('lamp', 0, hop(0.16, 8), 0.24 * jolt(p, 0.2, 0.7, 4));
    set('sign', 0, 0, 0.8 * jolt(p, 0.06, 0.9, 5));
    set('saw', 0, hop(0.12, 5), 0.5 * jolt(p, 0.06, 0.9, 4));
    // his head goes in for the bang and comes out to see
    const duck = hold(clamp(p / 0.5, 0, 1), 0.3);
    set('head', -7 * duck, 2 * duck, 0.12 * duck);
    set('chips', 0, -58 - 24 * Math.sin(p * Math.PI) - 10, 0.1 * p);
  },
  hatch: {
    seconds: 4.5,
    assets: [CUSHION, 'buddyhatch/barnaby_egg', 'buddyhatch/barnaby_half'],
    build(s) {
      /** How far each thing is out: 0 folded away in the shell, 1 in its place. */
      let legs = 0;
      let sign = 0;
      let lamp = 0;
      let arm = 0;
      let knock = 0;
      let open = 0;
      let hop = 0;
      let door = 0;
      const act = acting(barnaby, (t, set) => {
        carry(t, set);
        set('chips', AWAY, 0, 0);
        set('curl', AWAY, 0, 0);
        const shut = 1 - open;
        for (const [leg, i] of [['legA', 1], ['legB', 0], ['legC', 2]] as const) set(leg, (i - 1) * -9 * shut, -26 * (1 - clamp(legs * 3 - i, 0, 1)), 0);
        // the sign comes out sideways, the lamp through the roof, an arm with a mallet through the wall
        set('sign', 30 * (1 - sign) - 21 * sign * shut, 10 * (1 - sign), 0.9 * jolt(t, 1.5, 0.9, 5) + 0.5 * knock);
        set('lamp', -6 * shut * lamp, 46 * (1 - lamp) - 66 * lamp * shut * shut, 0.5 * jolt(t, 1.72, 0.7, 4) + 0.24 * knock);
        set('saw', 20 * shut, 0, 0.5 * jolt(t, 2.5, 0.8, 4) + 0.3 * knock);
        set('armR', -34 * (1 - arm) + 32 * arm * shut, -22 * arm * shut, (-0.5 - 0.5 * knock) * arm * shut);
        set('mallet', 0, 0, (-2.3 - 0.8 * knock) * arm * shut);
        if (arm <= 0) set('armR', AWAY, 0, 0);
        // the arm keeps clear of the door until the head has come out of it
        else if (open >= 1) set('armR', 5 * door, 5 * door, 0.2 * door);
        set('plane', 0, -11 * hop, -0.3 * hop);
        set('lamp', 0, -5 * hop, 0);
        set('sign', 0, 0, 0.4 * hop);
        if (open <= 0 || door >= 1) set('neck', AWAY, 0, 0);
      }, {
        // still inside: no head to be seen, only the dark door it lives behind
        windup: { lids: FOLDED, grin: FOLDED, neck: [-8, -2, 0, 0.3, 0.3], head: [-14, 6, 0, 0.05, 0.05] },
      });

      return play(s, {
        seconds: 4.5,
        moments: [0.4, 2.02, 4.45],
        glow: '#FFD28A',
        colours: ['#FFE9A6', '#D8924A', '#F2D6A0'],
        cues: [
          [0.02, (h) => h.stage.sound('eggLand')],
          [0.34, (h) => (h.stage.sound('step'), h.burst('dust', 4, 0, -SEAT - 6, 26, 8, 5, 0.4, 0, 40))],
          [0.54, (h) => h.stage.sound('step')],
          ...[0.86, 1.02, 1.18].map((at) => [at, (h: Parameters<Parameters<typeof play>[1]['draw']>[0]) => (h.stage.sound('step'), h.burst('dust', 4, 0, -SEAT, 40, 8, 5, 0.4, 0, 50))] as const),
          [1.48, (h) => (h.stage.sound('tick'), h.burst('chip', 4, -34, -80, 40, 70, 1.8, 0.8, 1, 8))],
          [1.74, (h) => (h.stage.sound('tick'), h.burst('spark', 6, 0, -132, 40, 30, 3.5, 0.5, 0, 14))],
          [2.0, (h) => h.burst('chip', 4, 36, -60, 40, 70, 1.8, 0.8, 1, 8)],
          [2.3, (h) => {
            h.stage.sound('eggCrack');
            h.stage.buzz(18);
            h.burst('chip', 14, 0, -70, 90, 130, 2.4, 1.0, 1, 40);
            h.burst('chip', 8, 0, -70, 90, 130, 2.0, 1.0, 2, 40);
          }],
          [2.62, (h) => (h.stage.sound('parcel'), h.burst('dust', 10, 0, -SEAT + 4, 70, 14, 8, 0.6, 0, 100))],
          [3.18, (h) => (h.stage.sound('buddyHatch'), h.stage.buzz(12))],
          [3.86, (h) => (h.stage.sound('step'), h.stage.buzz(16), h.burst('dust', 6, 46, -8, 40, 20, 6, 0.5, 0, 16), h.burst('chip', 8, 0, -96, 60, 90, 2, 0.9, 2, 60))],
          [4.12, (h) => (h.stage.sound('buddyCall'), h.burst('spark', 12, 0, -80, 90, 60, 4.5, 0.9, 0, 80))],
        ],
        draw(h, t) {
          const { ctx } = h;
          h.cushion(1);
          legs = span(t, 0.84, 1.26);
          sign = easeOutBack(span(t, 1.44, 1.66), 1.7);
          lamp = easeOutBack(span(t, 1.68, 1.92), 1.5);
          arm = easeOutCubic(span(t, 1.96, 2.1));
          knock = Math.sin(span(t, 2.12, 2.32) * Math.PI) * 1.4 + jolt(t, 2.32, 0.5, 4) * 0.4;
          open = easeInOut(span(t, 2.3, 2.62));
          door = 1 - easeInOut(span(t, 3.18, 3.4));
          hop = Math.sin(span(t, 3.88, 4.1) * Math.PI);
          const up = 17 * easeOutBack(span(t, 0.84, 1.1), 1.6) * (1 - easeInOut(span(t, 2.3, 2.5)));
          const tok = (jolt(t, 0.32, 0.16, 2) + jolt(t, 0.52, 0.2, 2)) * 0.035;
          const wobble = tok + 0.05 * jolt(t, 0.9, 0.7, 5) - 0.06 * jolt(t, 2.2, 0.3, 2);
          const size = 0.74 + 0.26 * open;
          const y = -SEAT + (SEAT + 1) * open - 9 * Math.sin(open * Math.PI);
          h.shade(0, -SEAT, 34 - 6 * span(t, 0.84, 1.1));

          // the two halves of the shell fold down like the lid of a tool box
          const half = (side: 1 | -1): void => {
            const fall = easeInOut(span(t, 2.3, 2.62));
            ctx.save();
            ctx.translate(side * 30 * fall, -SEAT - up * (1 - fall) + 6 * fall);
            ctx.scale(side, 1);
            h.pic('buddyhatch/barnaby_half', 0, 0, -1.18 * fall + 0.05 * jolt(t, 2.62, 0.3, 2), 1 - 0.1 * fall, 1 - 0.1 * fall, 1, -20 * fall, 0);
            ctx.restore();
          };
          if (open > 0) {
            half(1);
            half(-1);
          }
          const out = span(t, 3.18, 3.36);
          const cheer = span(t, 4.12, 4.26);
          const strike = span(t, 3.62, 3.74);
          if (t > 0.8) {
            if (open > 0) h.shade(0, 1, 46 * open);
            const pose = cheer > 0 ? 'cheer' : strike > 0 && t < 3.86 ? 'cheer' : 'idle';
            const from = cheer > 0 ? 'idle' : strike > 0 && t < 3.86 ? 'idle' : t < 3.4 ? 'windup' : t >= 3.86 ? 'cheer' : 'idle';
            const k = cheer > 0 ? cheer : strike > 0 && t < 3.86 ? strike : t < 3.4 ? easeOutBack(out, 1.4) : t >= 3.86 ? span(t, 3.86, 3.92) : 1;
            h.buddy(act, -5 * open, y, pose, from, k, t, size);
            // first only somebody looking out of the dark
            const eyes = hold(span(t, 2.7, 3.2), 0.12);
            const blink = Math.abs(t - 2.97) < 0.05 ? 0.12 : 1;
            if (eyes > 0 && out < 0.5) {
              const was = ctx.globalAlpha;
              ctx.globalAlpha = was * eyes;
              ctx.fillStyle = '#FFE9B0';
              const ex = 26.4 + 0.9 * Math.sin((t - 2.7) * 9);
              ctx.beginPath();
              ctx.ellipse(ex - 2.4, -33, 1.7, 2.9 * blink, 0, 0, TAU);
              ctx.ellipse(ex + 2.4, -33, 1.6, 2.7 * blink, 0, 0, TAU);
              ctx.fill();
              ctx.globalAlpha = was;
            }
          }
          // (it fades over the two halves it was made of)
          const whole = 1 - span(t, 2.3, 2.44);
          if (whole > 0) {
            if (!h.pic('buddyhatch/barnaby_egg', 0, -SEAT - up, wobble, 1, 1, whole) && open <= 0) h.egg(0, -SEAT - up, wobble, '#8E4E26', '#45200F');
          }
          const glow = smooth(span(t, 1.9, 2.02));
          if (glow > 0) h.shine(15 * open, y - (154 - 66 * open) * size, 30, 0.5 * glow, 0);
        },
      });
    },
  },
};
export default barnaby;
