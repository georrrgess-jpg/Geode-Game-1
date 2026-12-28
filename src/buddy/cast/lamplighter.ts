/** Lamplighter: a firefly in a watchman's coat. He hovers and sways, and keeps the light on. For everybody else, of course. */
import * as B from './_boxesB2';
import { acting, clamp, CUSHION, easeInOut, easeOutBack, easeOutCubic, jolt, play, SEAT, span, TAU, type Hatch } from './_hatch';
import { breath, FOLDED, HALF, habit, hold, smooth, type BuddyModule, type SetPart } from './_kit';
import { partsOf } from './_kitNew';

/** Where a part waits that is not wanted now: far outside every picture. */
const AWAY = -4000;

/** He floats: slow up and down, wings in a blur, everything that hangs comes a little later. */
function hover(t: number, set: SetPart, lift = 0): void {
  const b = breath(t, 2.8);
  set('aura', 0, -2 + 1.9 * b - lift, 0.022 * breath(t, 5.6));
  const beat = Math.sin(t * 24);
  set('wingL', 0, 0, 0.15 * beat);
  set('wingR', 0, 0, -0.15 * beat);
  set('tails', 0, 0, 0.05 * breath(t - 0.5, 2.8));
  set('bodylight', 0, 0.8 * breath(t - 0.4, 2.8), 0);
  set('head', 0, 0, 0.03 * breath(t - 0.3, 5.6));
  set('feelers', 0, 0, 0.05 * breath(t - 0.6, 2.8));
  set('armL', 0, 0, 0.07 * b);
  swing(set, 0.075 * breath(t - 0.7, 2.8));
}
/** The lantern, its dimmed twin and the light round it hang on one hook. */
function swing(set: SetPart, turn: number, dx = 0, dy = 0): void {
  set('lantern', dx, dy, turn);
  set('dim', dx, dy, turn);
  set('haloA', dx, dy, turn);
  set('haloB', dx, dy, turn);
}

const lamplighter: BuddyModule = {
  id: 'lamplighter',
  pack: 'buddy-lamplighter',
  size: 1.05,
  parts: partsOf(B, 'lamplighter', [
    ['aura', null, 'aura'], ['wingL', 'aura'], ['wingR', 'aura'], ['tails', 'aura'], ['bodylight', 'aura'], ['body', 'aura'],
    ['armL', 'body'], ['head', 'body'], ['feelers', 'head'], ['lids', 'head'], ['grin', 'head'], ['outfit', 'head', 'outfit'],
    ['armR', 'body'], ['pole', 'armR'], ['haloA', 'pole'], ['haloB', 'pole'], ['sparks', 'pole', 'effect'], ['lantern', 'pole'], ['dim', 'pole'], ['hand', 'armR'],
  ]),
  poses: {
    idle: { lids: FOLDED, grin: FOLDED },
    blink: { grin: FOLDED },
    windup: {
      aura: [-7, -3, -0.1], head: [0, 0, 0.1], lids: HALF, grin: FOLDED, armR: [0, 0, -0.3], pole: [0, 0, 0.3], armL: [0, 0, -0.35], tails: [0, 0, 0.12],
      lantern: [0, 0, 0.2], haloA: [0, 0, 0.2], haloB: [0, 0, 0.2], dim: [0, 0, 0.2],
    },
    hit: {
      aura: [-10, 3, 0.1], head: [0, 0, 0.06], lids: FOLDED, grin: FOLDED, armR: [0, 0, 0.12], pole: [0, 0, 0.3], armL: [0, 0, 0.5], tails: [0, 0, 0.2],
      lantern: [0, 0, -0.78], haloA: [0, 0, -0.78], haloB: [0, 0, -0.78], dim: [0, 0, -0.78], feelers: [0, 0, 0.12],
    },
    cheer: {
      aura: [0, -7, 0], head: [0, 0, -0.08], feelers: [0, -1.5, 0], armR: [0, 0, -0.42], pole: [0, 0, 0.3], armL: [0, 0, 2.1],
      lantern: [0, 0, 0.12], haloA: [0, 0, 0.12], haloB: [0, 0, 0.12], tails: [0, 0, -0.06],
    },
  },
  tip: [84, -34],
  live(t, set) {
    hover(t, set);
    set('sparks', AWAY, 0, 0);
    const p = habit(t, 11, 4.4);
    // it is quiet: he turns his light down, step by step. It lasts as long as his courage
    const low = p > 0.2 && p < 0.76;
    set('dim', low ? 0 : AWAY, 0, 0);
    if (low) set('lantern', AWAY, 0, 0);
    if (p > 0.1 && p < 0.8) set('haloA', AWAY, 0, 0);
    if (low) set('haloB', AWAY, 0, 0);
    if (p >= 0) {
      const calm = hold(clamp(p / 0.76, 0, 1), 0.2);
      set('head', 0, 0.8 * calm, 0.12 * calm);
      set('feelers', 0, 1.5 * calm, 0.1 * calm);
      set('armR', 0, 0, 0.06 * calm);
      // was that a noise? Light, all of it, now
      const fright = p > 0.76 ? 1 - (p - 0.76) / 0.24 : 0;
      const shiver = p > 0.52 && p < 0.76 ? Math.sin(t * 46) * 0.7 : 0;
      set('aura', shiver, -7 * fright * fright, 0);
      set('head', 0, 0, -0.14 * fright);
      set('feelers', 0, -2.4 * fright, 0);
      set('armR', 0, 0, -0.16 * fright);
      swing(set, 0.4 * Math.sin(p * 60) * fright);
    }
  },
  trick(t, set) {
    // the lantern goes up off its hook, over, and down onto it again
    const p = clamp(t / 0.8, 0, 1);
    const up = Math.sin(clamp((p - 0.1) / 0.72, 0, 1) * Math.PI);
    const turn = TAU * easeInOut(clamp((p - 0.1) / 0.72, 0, 1));
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    // about its middle, 24 under the hook
    swing(set, turn, 24 * s - 8 * up, 24 - 24 * c - 30 * up);
    set('sparks', -AWAY - 8 * up, -30 * up, turn * 0.4);
    set('armR', 0, 0, -0.2 * hold(p, 0.2));
    set('head', 0, 0, -0.14 * up);
    set('feelers', 0, -2 * up, 0);
    set('aura', 0, 3 * jolt(p, 0.82, 0.18, 1), 0);
  },
  hatch: {
    seconds: 4.4,
    assets: [CUSHION, 'buddyhatch/lamplighter_house', 'buddyhatch/lamplighter_door', 'buddyhatch/lamplighter_pane'],
    build(s) {
      let raise = 0;
      let look = 0;
      const act = acting(lamplighter, (t, set) => {
        hover(t, set);
        set('sparks', AWAY, 0, 0);
        set('dim', AWAY, 0, 0);
        set('armR', 0, 0, -0.26 * raise);
        set('pole', 0, 0, 0.2 * raise);
        set('head', 0, 0, -0.05 * raise + 0.12 * look);
      });
      const night = s.ctx.createRadialGradient(0, -60, 30, 0, -60, 260);
      night.addColorStop(0, 'rgba(12,8,26,0.5)');
      night.addColorStop(1, 'rgba(8,5,18,0.86)');
      // the light that falls out of the open door
      const spill = s.ctx.createLinearGradient(0, -SEAT - 8, 0, 6);
      spill.addColorStop(0, 'rgba(255,206,110,0.8)');
      spill.addColorStop(1, 'rgba(255,186,80,0)');
      const hall = s.ctx.createRadialGradient(0, -14, 2, 0, -14, 20);
      hall.addColorStop(0, '#FFF3C4');
      hall.addColorStop(0.5, '#FFCB62');
      hall.addColorStop(1, '#C9701C');
      /** The three windows, left to right: x, y up from the middle one's place, how narrow it looks. */
      const windows = [[-24.6, -1.3, 0.72], [0, 0, 1], [24.6, -1.3, 0.72]] as const;
      const when = [0.92, 1.28, 1.64] as const;
      const shadow = (h: Hatch, x: number, y: number, a: number): void => {
        const { ctx } = h;
        ctx.save();
        ctx.globalAlpha *= a;
        ctx.fillStyle = '#5A2208';
        ctx.strokeStyle = '#5A2208';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.ellipse(x, y, 4.4, 4, 0, 0, TAU);
        ctx.ellipse(x, y + 8, 4.2, 5, 0, 0, TAU);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(x - 1.4, y - 3);
        ctx.quadraticCurveTo(x - 2.4, y - 7.4, x - 5, y - 6.4);
        ctx.moveTo(x + 1.4, y - 3);
        ctx.quadraticCurveTo(x + 2.4, y - 7.4, x + 5, y - 6.4);
        ctx.stroke();
        ctx.restore();
      };

      return play(s, {
        seconds: 4.4,
        moments: [1.45, 2.62, 4.3],
        glow: '#FFC46A',
        colours: ['#FFD98A', '#FFB03A', '#8CB8FF'],
        cues: [
          [0.02, (h) => h.stage.sound('eggLand')],
          [0.36, (h) => h.stage.sound('pageTurn')],
          ...when.map((at) => [at, (h: Hatch) => h.stage.sound('tick')] as const),
          [2.12, (h) => (h.stage.sound('eggCrack'), h.stage.buzz(10))],
          [2.5, (h) => (h.stage.sound('buddyHatch'), h.stage.buzz(14))],
          [3.42, (h) => {
            h.stage.sound('starLand');
            h.burst('ring', 1, 66, -74, 0, 0, 40, 0.55, 0);
            h.burst('spark', 18, 60, -74, 70, 50, 4, 1.0, 0, 30);
          }],
          [3.7, (h) => (h.stage.sound('buddyCall'), h.burst('spark', 22, 0, -60, 90, 70, 4, 1.1, 1, 110))],
        ],
        draw(h, t) {
          const { ctx } = h;
          const out = easeInOut(span(t, 2.42, 3.0));
          ctx.save();
          ctx.translate(-13 * out, 0);
          h.cushion(1);
          const dark = easeInOut(span(t, 0.36, 0.86)) * (1 - easeInOut(span(t, 3.36, 3.7)));
          const nod = 0.02 * Math.sin(t * 2.6) * (1 - out) + 0.03 * jolt(t, 2.1, 0.4);
          const hx = -24 * out;
          h.shade(hx, -SEAT, 32);
          if (!h.pic('buddyhatch/lamplighter_house', hx, -SEAT, nod)) h.egg(hx, -SEAT, nod, '#24508F', '#0B1C42');
          if (dark > 0) {
            const was = ctx.globalAlpha;
            ctx.globalAlpha = was * dark;
            ctx.fillStyle = night;
            ctx.fillRect(-420, -420, 840, 840);
            ctx.globalAlpha = was;
          }
          ctx.save();
          ctx.translate(hx, -SEAT);
          ctx.rotate(nod);
          // a small light walks round inside, from window to window
          const all = easeInOut(span(t, 2.9, 3.2));
          for (let i = 0; i < 3; i++) {
            const at = when[i]!;
            const lit = Math.max(easeInOut(span(t, at, at + 0.14)) * (1 - 0.86 * easeInOut(span(t, at + 0.36, at + 0.6))), all);
            if (lit <= 0) continue;
            const [wx, wy, wide] = windows[i]!;
            h.pic('buddyhatch/lamplighter_pane', wx, wy, 0, wide, 1, lit, 0, -56);
            const walk = span(t, at, at + 0.44);
            if (walk > 0 && walk < 1) shadow(h, wx + (walk - 0.5) * 11 * wide, -56 + wy, Math.sin(walk * Math.PI) * 0.85);
            h.shine(wx, -56 + wy, 26 + 10 * lit, 0.55 * lit * (1 - 0.6 * all), 0);
          }
          // then down the stairs, and the door
          const open = easeOutCubic(span(t, 2.12, 2.42));
          const crack = span(t, 2.0, 2.12);
          if (open > 0) {
            const was = ctx.globalAlpha;
            ctx.globalAlpha = was * open;
            ctx.fillStyle = hall;
            ctx.beginPath();
            ctx.moveTo(-10.6, -2.2);
            ctx.lineTo(-10.6, -20.6);
            ctx.arc(0, -20.6, 10.6, Math.PI, 0);
            ctx.lineTo(10.6, -2.2);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = spill;
            ctx.beginPath();
            ctx.moveTo(-13, 5);
            ctx.lineTo(13, 5);
            ctx.lineTo(36, 24);
            ctx.lineTo(-24, 24);
            ctx.closePath();
            ctx.fill();
            ctx.globalAlpha = was;
            h.shine(0, -16, 40, 0.8 * open, 0);
          }
          h.pic('buddyhatch/lamplighter_door', jolt(t, 2.0, 0.14, 2) * 0.6, 0, 0, 1 - 0.84 * open, 1, 1, -11.4, -16);
          if (crack > 0 && open < 1) h.shine(9, -14, 18, crack * (1 - open), 0);
          ctx.restore();
          if (t < 2.4) {
            ctx.restore();
            return;
          }
          raise = easeOutBack(span(t, 3.2, 3.42), 1.6);
          look = hold(span(t, 2.98, 3.3), 0.3);
          const cheer = span(t, 3.7, 3.84);
          const size = 0.3 + 0.64 * out;
          const x = hx + (24 + 21) * out;
          const y = -SEAT - 2 + (SEAT + 2) * out - 12 * Math.sin(out * Math.PI);
          h.shade(x, 1, 24 * size, 4);
          h.shine(x + 48 * size, y - 60 * size, 62 * size, (0.55 + 0.3 * raise) * easeInOut(span(t, 2.4, 2.6)), 0);
          h.buddy(act, x, y, cheer > 0 ? 'cheer' : 'idle', cheer > 0 ? 'idle' : 'blink', cheer > 0 ? cheer : smooth(span(t, 2.98, 3.08)), t, size);
          ctx.restore();
        },
      });
    },
  },
};
export default lamplighter;
