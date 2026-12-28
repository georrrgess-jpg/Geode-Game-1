/** The golem: an arch of mossy stone with brass fists. Slow, slow, and then one huge blow. */
import { acting, CUSHION, easeInOut, easeOutBack, easeOutCubic, jolt, play, SEAT, span } from './_hatch';
import { breath, FOLDED, habit, hold, partsOf, smooth, type BuddyModule } from './_kit';

const golem: BuddyModule = {
  id: 'golem',
  pack: 'buddy-golem',
  size: 1.06,
  parts: partsOf('golem', [
    ['aura', null, 'aura'], ['dust', null, 'effect'], ['bird', 'aura'], ['legL', null], ['legR', null], ['body', 'aura'],
    ['lids', 'body'], ['grin', 'body'], ['outfit', 'body', 'outfit'], ['armL', 'aura'], ['armR', 'aura'],
  ]),
  poses: {
    idle: { lids: FOLDED, grin: FOLDED },
    blink: { grin: FOLDED },
    windup: { aura: [-7, 2, -0.13], lids: [0, 0, 0, 1, 0.3], grin: FOLDED, armR: [-3, -3, -1.75], armL: [2, 0, 0.18] },
    hit: { aura: [4, 2, 0.12], lids: [0, 0, 0, 1, 0.3], grin: FOLDED, armR: [-8, 4, -0.5], armL: [0, 0, 0.35] },
    cheer: { aura: [0, -5, 0], armL: [4, 0, 2.55], armR: [-4, 0, -2.55], legL: [0, -3, 0.1], legR: [0, -3, -0.1] },
  },
  tip: [76, -28],
  live(t, set) {
    const p = habit(t, 12, 5, 0.5);
    // with a bird on his head he does not so much as breathe
    const calm = p >= 0 ? 1 - hold(p, 0.12) : 1;
    const b = breath(t, 3) * calm;
    set('body', 0, 0.9 * b, 0);
    set('armL', -0.5 * b, 0.5 * b, 0.02 * b);
    set('armR', 0.5 * b, 0.5 * b, -0.02 * b);
    if (p >= 0) {
      const up = smooth(p / 0.14) * (1 - smooth((p - 0.86) / 0.14));
      const hop = p > 0.3 && p < 0.72 ? Math.abs(Math.sin((p - 0.3) * 30)) * (Math.sin(p * 47) > 0.2 ? 1 : 0) : 0;
      const over = 12 * smooth((p - 0.38) / 0.1) - 12 * smooth((p - 0.62) / 0.1);
      set('bird', -18 * (1 - up) + over, 26 * (1 - up) - 15 * up - 3 * hop, 0.14 * Math.sin(p * 40) * up * (hop ? 1 : 0.3));
      set('lids', 0, 0, 0);
    } else {
      // behind his back until then
      set('bird', -6, 34, 0);
    }
  },
  trick(t, set) {
    const p = t / 0.8;
    // one clap over the ground, and the dust jumps
    const apart = p < 0.3 ? smooth(p / 0.3) : 1 - smooth((p - 0.3) / 0.12);
    const shut = p > 0.38 ? 1 - smooth((p - 0.62) / 0.38) : 0;
    set('armL', 6 * shut, 0, 0.5 * apart - 0.36 * shut);
    set('armR', -6 * shut, 0, -0.5 * apart + 0.36 * shut);
    set('aura', 0, -3 * apart + 2 * shut, 0);
    const up = p > 0.4 ? Math.sin(((p - 0.4) / 0.6) * Math.PI) : 0;
    set('dust', 0, p > 0.4 ? 40 - 14 * up : 0, 0);
  },
  hatch: {
    seconds: 4.7,
    assets: [CUSHION, 'buddyhatch/golem_egg', 'buddyhatch/golem_chip', 'buddy/golem_legL', 'buddy/golem_legR', 'buddy/golem_armL', 'buddy/golem_armR'],
    build(s) {
      let foot = 0;
      let shrug = 0;
      let tap = 0;
      const act = acting(golem, (t, set) => {
        set('bird', -6, 34, 0);
        set('legR', 3 * foot, -13 * foot, -0.25 * foot);
        set('aura', -3 * foot, -1 * foot, -0.07 * foot);
        set('armL', -1 * shrug, -8 * shrug, 0.3 * shrug);
        set('armR', 1 * shrug, -8 * shrug, -0.3 * shrug - 2.75 * tap + 0.12 * tap * Math.sin(t * 20));
      });
      /** Where his arms come out of the egg, and how far they stand off it. */
      const arm = (u: number): number => easeOutBack(u, 1.4);

      return play(s, {
        seconds: 4.7,
        moments: [0.5, 1.9, 4.55],
        glow: '#C8D88A',
        colours: ['#FFE9A6', '#A8987A', '#8CC83C'],
        cues: [
          [0.02, (h) => h.stage.sound('eggLand')],
          [0.5, (h) => (h.stage.sound('chestShake'), h.burst('chip', 4, 0, -30, 60, 40, 3, 0.7, 1, 40))],
          [1.0, (h) => (h.stage.sound('eggCrack'), h.burst('chip', 8, 0, -20, 80, 60, 3.6, 0.9, 1, 50), h.burst('dust', 8, 0, -12, 70, 14, 9, 0.6, 0, 50))],
          [1.55, (h) => (h.stage.buzz(18), h.burst('dust', 7, -50, 0, 50, 18, 9, 0.5, 0, 20), h.burst('chip', 5, -36, -60, 60, 60, 3, 0.7, 1, 10))],
          [1.85, (h) => (h.stage.buzz(18), h.burst('dust', 7, 52, 0, 50, 18, 9, 0.5, 0, 20), h.burst('chip', 5, 36, -60, 60, 60, 3, 0.7, 1, 10))],
          [2.4, (h) => {
            h.stage.sound('buddyHatch');
            h.stage.buzz(26);
            h.burst('chip', 16, 0, -60, 150, 150, 4, 1, 1, 60);
            h.burst('chip', 5, 0, -90, 100, 150, 3, 1, 2, 40);
            h.burst('dust', 12, 0, -10, 110, 30, 12, 0.7, 0, 80);
          }],
          [4.12, (h) => (h.stage.sound('buddyCall'), h.burst('spark', 8, 14, -100, 50, 40, 4, 0.7, 0, 20))],
        ],
        draw(h, t) {
          const up = easeInOut(span(t, 1.0, 1.36));
          h.cushion(1 - up * 0.4 + jolt(t, 1.0, 0.3) * 0.5);
          const swap = span(t, 2.3, 2.46);
          if (swap < 0.5) {
            // a boulder that rocks, grows feet, then arms
            const rock = (jolt(t, 0.45, 0.45, 5) * 0.1 + jolt(t, 0.1, 0.25, 3) * 0.04) * (1 - up);
            const strain = jolt(t, 1.36, 0.2, 1);
            const crouch = easeInOut(span(t, 2.08, 2.3)) - swap;
            const lift = 9 * up;
            const y = -SEAT - lift + 9 * crouch;
            h.shade(0, -SEAT + 2, 40, 0);
            if (up > 0) {
              h.pic('buddy/golem_legL', -2, -SEAT + 3, 0, 1, up, 1, -11, 0);
              h.pic('buddy/golem_legR', 2, -SEAT + 3, 0, 1, up, 1, 12, 0);
            }
            const l = span(t, 1.4, 1.62);
            const r = span(t, 1.7, 1.92);
            if (l > 0) h.pic('buddy/golem_armL', 14 - 9 * arm(l), y + 22, 1.5 * (1 - easeOutCubic(l)), 0.4 + 0.6 * easeOutCubic(l), undefined, 1, -35, -57);
            if (r > 0) h.pic('buddy/golem_armR', -14 + 9 * arm(r), y + 22, -1.5 * (1 - easeOutCubic(r)), 0.4 + 0.6 * easeOutCubic(r), undefined, 1, 37, -60);
            const wide = 1 + 0.05 * strain + 0.14 * crouch + 0.3 * swap;
            if (!h.pic('buddyhatch/golem_egg', 0, y, rock, wide, 1 - 0.03 * strain - 0.16 * crouch - 0.4 * swap)) h.egg(0, y, rock, '#8E8272', '#4E4238');
            return;
          }
          // it was him all along
          const pop = easeOutBack(span(t, 2.38, 2.62), 1.5);
          const down = easeInOut(span(t, 2.62, 2.86));
          const y = -SEAT * (1 - down) + 3;
          foot = hold(span(t, 3.12, 3.5), 0.3);
          shrug = hold(span(t, 3.52, 3.9), 0.3);
          tap = smooth(span(t, 3.92, 4.06)) * (1 - span(t, 4.28, 4.36));
          h.shade(0, y - 1, 62, 0);
          // where is his egg? left, right, under his foot
          const side = 8 * hold(span(t, 2.72, 2.98), 0.3) - 8 * hold(span(t, 2.94, 3.16), 0.3);
          const cheer = span(t, 4.3, 4.44);
          // (he leans away and ducks as an arm swings out, or his fist would leave a phone's screen)
          const swing = Math.sin(tap * Math.PI);
          h.buddy(act, -side - 9 * swing, y - Math.sin(cheer * Math.PI) * 8, cheer > 0 ? 'cheer' : 'idle', cheer > 0 ? 'idle' : 'blink', cheer > 0 ? cheer : span(t, 2.6, 2.72), t, (0.8 + 0.2 * pop) * (1 - 0.17 * Math.max(swing, Math.sin(cheer * Math.PI))), 0.07 * (side / 8), side > 3);
          // one last bit of shell slides off his head
          const slip = span(t, 4.12, 4.6);
          if (slip < 1) h.pic('buddyhatch/golem_chip', -18 + 74 * slip, y - 92 + 96 * slip * slip - 26 * Math.sin(slip * Math.PI), -0.2 + slip * 5);
        },
      });
    },
  },
};
export default golem;
