/** The star automaton: a dancer who is a stage magician. Exact, elegant, and always a bow at the end. */
import { acting, clamp, CUSHION, easeInOut, easeOutBack, easeOutCubic, jolt, play, SEAT, span, TAU } from './_hatch';
import { breath, FOLDED, HALF, habit, hold, partsOf, smooth, type BuddyModule } from './_kit';

const automaton: BuddyModule = {
  id: 'automaton',
  pack: 'buddy-automaton',
  size: 1.06,
  parts: partsOf('automaton', [
    ['aura', null, 'aura'], ['tails', 'aura'], ['legL', 'aura'], ['legR', null], ['body', 'aura'], ['armL', 'body'],
    ['head', 'body'], ['lids', 'head'], ['grin', 'head'], ['outfit', 'head', 'outfit'],
    ['armR', 'body'], ['baton', 'armR'], ['trail', 'baton', 'effect'], ['star', 'baton'], ['hand', 'armR'],
  ]),
  poses: {
    idle: { lids: FOLDED, grin: FOLDED },
    blink: { grin: FOLDED },
    windup: {
      aura: [-3, -2, -0.08], body: [0, 0, -0.06], head: [0, 0, 0.1], lids: HALF, grin: FOLDED, armR: [0, 0, -1.05], baton: [0, 0, 0.1],
      armL: [0, 0, 0.3], legL: [0, 0, 0.3], tails: [0, 0, 0.15],
    },
    hit: {
      aura: [2, 0, 0.05], body: [0, 0, 0.07], head: [0, 0, 0.08], lids: FOLDED, grin: FOLDED, armR: [0, 0, -0.25], baton: [0, 0, 1.9],
      armL: [0, 0, -0.25], legL: [0, 0, 0.55], tails: [0, 0, -0.2],
    },
    cheer: {
      aura: [0, -5, 0], head: [0, 0, -0.1], armR: [0, 0, -0.85], baton: [0, 0, 0.15], armL: [0, 0, 0.45], legL: [0, 0, 0.35], tails: [0, 0, 0.1],
    },
  },
  tip: [70, -28],
  live(t, set) {
    const b = breath(t, 2.8);
    set('body', 0, 0.8 * b, 0);
    set('head', 0, 0, 0.035 * breath(t, 5.6));
    set('armL', 0, 0, 0.06 * b);
    set('legL', 0, 0, 0.05 * breath(t, 5.6));
    set('tails', 0, 0, 0.04 * breath(t - 0.4, 2.8));
    set('star', 0, 0, t * 2.4);
    set('trail', 0, 0, t * 2.4 - 1.55);
    const p = habit(t, 10, 2.6);
    if (p >= 0) {
      // a bow to nobody
      const low = hold(p, 0.3);
      set('body', 5 * low, 1 * low, 0.52 * low);
      set('head', 0, 0, 0.2 * low);
      set('armL', 0, 0, -1.1 * low);
      set('armR', 0, 0, -1.0 * low);
      set('tails', -2 * low, 0, 0.5 * low);
      set('legL', 0, 0, 0.45 * low);
    }
  },
  trick(t, set) {
    const p = Math.min(1, t / 0.8);
    const turn = TAU * 2 * easeInOut(p);
    set('star', 0, 0, turn);
    set('trail', 0, 0, turn);
    set('armR', 0, 0, -0.35 * hold(p, 0.25));
    set('legL', 0, 0, 0.4 * hold(p, 0.25));
    set('head', 0, 0, 0.1 * Math.sin(p * TAU));
  },
  hatch: {
    seconds: 4.8,
    assets: [CUSHION, 'buddyhatch/automaton_lantern', 'buddyhatch/automaton_rib', 'buddyhatch/automaton_ribB', 'buddyhatch/automaton_stage', 'buddy/automaton_star'],
    build(s) {
      let bow = 0;
      let reach = 0;
      let caught = 0;
      const act = acting(automaton, (t, set) => {
        set('body', 5 * bow, 0, 0.55 * bow);
        set('head', 0, 0, 0.2 * bow);
        set('armL', 0, 0, -1.1 * bow);
        set('armR', 0, 0, -1.0 * bow - 0.5 * reach);
        set('tails', -2 * bow, 0, 0.5 * bow);
        set('legL', 0, 0, 0.45 * bow + 0.3 * reach);
        set('star', caught ? 0 : -4000, 0, t * 5.5);
      });
      // made once: a cone of light from above, in units
      const cone = s.ctx.createLinearGradient(0, -168, 0, 0);
      cone.addColorStop(0, 'rgba(255,240,190,0)');
      cone.addColorStop(0.22, 'rgba(255,240,190,0.36)');
      cone.addColorStop(1, 'rgba(255,226,140,0.05)');
      const FLOOR = -SEAT - 9;
      /** The gores of the lantern, back ones first, and how far each leans when it is open. */
      const order = [0, 7, 1, 6, 2, 5, 3, 4] as const;

      return play(s, {
        seconds: 4.8,
        moments: [0.5, 2.55, 4.65],
        glow: '#FFD98A',
        colours: ['#FFE9A6', '#5A92DA', '#FFF6DC'],
        cues: [
          [0.02, (h) => h.stage.sound('eggLand')],
          [0.35, (h) => h.stage.sound('tick')],
          [0.98, (h) => (h.stage.sound('cardFlip'), h.burst('spark', 10, 0, -70, 70, 60, 4, 0.8, 0, 50))],
          [1.75, (h) => h.stage.sound('step')],
          [2.12, (h) => (h.stage.sound('buddyHatch'), h.stage.buzz(14))],
          [3.62, (h) => {
            h.stage.sound('starLand');
            h.stage.buzz(18);
            h.burst('spark', 20, 58, -118, 120, 60, 5, 0.9, 0, 16);
            h.burst('ring', 1, 58, -118, 0, 0, 40, 0.5, 0);
          }],
          [4.1, (h) => (h.stage.sound('buddyCall'), h.burst('spark', 12, 0, -80, 100, 60, 4.5, 0.9, 0, 80))],
        ],
        draw(h, t) {
          const { ctx } = h;
          h.cushion(1);
          const open = span(t, 1.0, 1.75);
          if (open <= 0) {
            const sway = 0.035 * Math.sin(t * 5) + jolt(t, 0.3, 0.3) * 0.04;
            h.shade(0, -SEAT, 32);
            h.shine(0, -SEAT - 44, 74, 0.45 + 0.25 * Math.sin(t * 7), 0);
            if (!h.pic('buddyhatch/automaton_lantern', 0, -SEAT, sway)) h.egg(0, -SEAT, sway, '#FFE9BC', '#1B4A94');
            // somebody inside walks up and down with a star
            const was = ctx.globalAlpha;
            ctx.save();
            ctx.globalAlpha = was * 0.5;
            ctx.translate(16 * Math.sin(t * 5.4), -SEAT - 50);
            ctx.scale(Math.cos(t * 9) * 1.5, 1.5);
            ctx.fillStyle = '#5C2F17';
            ctx.beginPath();
            for (let i = 0; i < 10; i++) {
              const r = i % 2 ? 4 : 9;
              const a = -Math.PI / 2 + (i * Math.PI) / 5;
              if (i) ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
              else ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
            }
            ctx.fill();
            ctx.restore();
            return;
          }
          // eight ribs fold back one after another, like a flower
          for (let j = 0; j < 8; j++) {
            const i = order[j]!;
            const u = easeOutBack(span(open, j * 0.05, 0.62 + j * 0.05), 1.3);
            const lean = (i - 3.5) * 0.4 * u;
            const shut = Math.sin((i - 3.5) * 0.42) * (1 - u);
            h.pic(i % 2 ? 'buddyhatch/automaton_ribB' : 'buddyhatch/automaton_rib', shut * 22, -SEAT - 2, lean, 0.72 + 0.28 * u, 1 - 0.1 * u);
          }
          const lift = easeOutBack(span(t, 1.62, 2.02), 1.2);
          if (lift > 0.05) h.pic('buddyhatch/automaton_stage', 0, -SEAT + 3, 0, 0.7 + 0.3 * lift, lift);
          const lamp = easeInOut(span(t, 2.1, 2.3));
          if (lamp > 0) {
            const was = ctx.globalAlpha;
            ctx.globalAlpha = was * lamp * (0.9 - 0.4 * span(t, 4.0, 4.5));
            ctx.fillStyle = cone;
            // three thin cones in one another: a soft edge without a filter
            for (let i = 0; i < 3; i++) {
              const r = 44 - i * 5;
              ctx.beginPath();
              ctx.moveTo(-10 + i * 2, -168);
              ctx.lineTo(10 - i * 2, -168);
              ctx.lineTo(r, FLOOR);
              ctx.ellipse(0, FLOOR, r, r * 0.21, 0, 0, Math.PI);
              ctx.closePath();
              ctx.fill();
            }
            ctx.globalAlpha = was;
          }
          const come = easeOutCubic(span(t, 1.8, 2.12));
          if (come <= 0) return;
          bow = hold(span(t, 2.4, 3.05), 0.36);
          reach = smooth(span(t, 3.2, 3.5)) * (1 - smooth(span(t, 3.98, 4.1)));
          caught = t >= 3.62 ? 1 : 0;
          const cheer = span(t, 4.08, 4.22);
          const dip = jolt(t, 3.62, 0.3, 2) * 3;
          h.shade(0, FLOOR, 24);
          h.buddy(act, 0, FLOOR + dip, cheer > 0 ? 'cheer' : 'idle', cheer > 0 ? 'idle' : 'blink', cheer > 0 ? cheer : span(t, 2.16, 2.26), t, 0.9 * (0.5 + 0.5 * come));
          if (lamp < 1) h.shine(0, FLOOR - 50, 60, 0.5 * come * (1 - lamp), 0);
          // the star comes down from the lamp and lands where the baton already is
          const fall = span(t, 3.02, 3.62);
          if (fall > 0 && fall < 1) {
            const x = -34 + 92 * easeInOut(fall);
            const y = -150 + 32 * fall * fall - Math.sin(fall * Math.PI) * -26 * (1 - fall);
            h.shine(x, y, 26, 0.8, 0);
            h.pic('buddy/automaton_star', x - 63.6, y + 98, t * 7, 1.15, 1.15, clamp(fall * 6, 0, 1), 63.6, -98);
          }
        },
      });
    },
  },
};
export default automaton;
