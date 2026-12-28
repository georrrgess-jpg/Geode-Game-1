/** Button: a tailor mouse. She darts, stops, darts; her tail draws curves, and her needle goes in without a sound. */
import * as B from './_boxesB1';
import { acting, CUSHION, easeInOut, easeOutBack, easeOutCubic, jolt, play, SEAT, span, TAU, type Hatch } from './_hatch';
import { breath, FOLDED, habit, hold, smooth, type BuddyModule, type SetPart } from './_kit';
import { partsOf, spinAbout } from './_kitNew';

/** She takes the needle level for the thrust, and draws it back through her paw first. */
const LEVEL = 1.2;
/** Off the page: brought in only for a habit or a trick, so that it never shows in the still picture. */
const AWAY = [9999, 0, 0] as const;
const HIDDEN = { patch: AWAY, loop: AWAY } as const;
const along = (d: number): readonly [number, number] => [d * Math.sin(LEVEL + 0.42), -d * Math.cos(LEVEL + 0.42)];
const BACK = along(-24);
const OUT = along(-30);

/** Her head with both ears: three pictures that turn about one neck. */
function nod(set: SetPart, turn: number, dx = 0, dy = 0): void {
  const [x, y] = B.JOINT.button_head!;
  for (const part of ['headEarL', 'head', 'headEarR'] as const) {
    spinAbout(B, set, 'button', part, x, y, turn);
    set(part, dx, dy, 0);
  }
}

const button: BuddyModule = {
  id: 'button',
  pack: 'buddy-button',
  size: 1,
  parts: partsOf(B, 'button', [
    ['aura', null, 'aura'], ['tail', 'aura'], ['legL', null], ['legR', null],
    ['headEarL', 'aura'], ['headEarR', 'aura'], ['body', 'aura'], ['head', 'aura'], ['lids', 'head'], ['grin', 'head'],
    ['outfit', 'aura', 'outfit'], ['armL', 'body'], ['patch', null], ['needle', 'body'], ['thread', 'needle'],
    ['armR', 'body'], ['hand', 'armR'], ['loop', 'aura', 'effect'],
  ]),
  poses: {
    idle: { ...HIDDEN, lids: FOLDED, grin: FOLDED },
    blink: { ...HIDDEN, grin: FOLDED },
    windup: {
      ...HIDDEN, thread: [0, 0, -LEVEL], aura: [-12, 1, -0.16], lids: [0, 0, 0, 1, 0.35], grin: FOLDED, armR: [-6, 0, -0.35], needle: [BACK[0] - 11, BACK[1] - 6, LEVEL], armL: [0, 0, 0.7],
      legL: [-7, 0, 0.12], legR: [2, 0, -0.1], tail: [0, 0, 0.3],
    },
    hit: {
      ...HIDDEN, thread: [0, 0, -LEVEL + 0.2], aura: [5, 2, 0.2], lids: FOLDED, armR: [2, 0, -0.34], needle: [OUT[0] + 2, OUT[1] - 5, LEVEL - 0.24], armL: [0, 0, 1.3], legL: [-6, 0, 0.3],
      legR: [8, 0, -0.1], tail: [0, 0, -0.35],
    },
    cheer: {
      ...HIDDEN, aura: [0, -8, -0.03], armL: [0, 0, 2.3], armR: [0, -2, -0.55], needle: [-5, -13, -0.3], legL: [-1, -6, 0.3], legR: [1, -6, -0.3], tail: [0, 0, 0.25],
      headEarL: [0, 0, -0.1], headEarR: [0, 0, 0.1],
    },
  },
  tip: [77, -33],
  live(t, set) {
    set('tail', 0, 0, 0.09 * Math.sin(t * 1.9) + 0.04 * Math.sin(t * 4.3));
    set('body', 0, -0.5 * breath(t, 2), 0);
    // darts and stops: a look to one side, held, a look back
    const beat = (t * 0.55) % 1;
    const side = Math.floor(t * 0.55) % 2 ? 1 : -1;
    const look = smooth(beat / 0.07) * (1 - smooth((beat - 0.42) / 0.07));
    // the ears are never quite still: the quick double flick of one of them
    const flick = habit(t, 3.7, 0.34);
    if (flick >= 0) set(side > 0 ? 'headEarL' : 'headEarR', 0, 0, side * -0.16 * Math.sin(flick * TAU));
    const p = habit(t, 10, 4, 0.5);
    if (p < 0) {
      nod(set, 0.045 * look * side, 0, -0.6 * breath(t, 2));
      return;
    }
    // a patch for the bench felt: down, four quick stitches, a bow to look at it
    const there = smooth(p / 0.12) * (1 - smooth((p - 0.9) / 0.1));
    set('patch', -9999 + 8 + 30 * there, 1 + 5 * (1 - there), 0);
    const work = smooth((p - 0.1) / 0.1) * (1 - smooth((p - 0.72) / 0.08));
    const stitch = p > 0.18 && p < 0.7 ? (p - 0.18) / 0.13 : 0;
    const dip = Math.abs(Math.sin((stitch % 1) * Math.PI));
    set('aura', (2 + Math.floor(stitch) * 2.6) * work, 0, 0.1 * work);
    // the paw goes up and down, and the needle passes through it
    const bend = (0.22 + 0.3 * dip) * work;
    set('armR', 0, -16 * (smooth(work * 1.6) - smooth(work * 2 - 1)), bend);
    const [ax, ay] = B.JOINT.button_armR!;
    const hx = 32 - ax;
    const hy = -34 - ay;
    const c = Math.cos(bend);
    const s = Math.sin(bend);
    // first she turns it over, then she takes it short: its blunt end stays out of her face
    const over = smooth(work * 1.6);
    const short = smooth(work * 2 - 1);
    const slide = 27 * short;
    const lift = -16 * (over - short);
    set('needle', c * hx - s * hy - hx + slide * 0.23, s * hx + c * hy - hy - slide * 0.97 + lift, 2.95 * over);
    nod(set, 0.13 * work - 0.09 * hold(Math.max(0, (p - 0.74) / 0.2), 0.3), 2 * work, 1 * work);
  },
  trick(t, set) {
    // nose in the air, looking anywhere but there, and the thread finds the eye by itself
    const p = t / 0.8;
    const proud = hold(p, 0.18);
    nod(set, -0.17 * proud, -2 * proud, -1 * proud);
    set('armR', 0, -3 * proud, -0.3 * proud);
    set('needle', -5 * proud, -8 * proud, -0.42 * proud);
    const q = Math.min(1, p / 0.72);
    if (q < 1) set('loop', -9999 + 14 + 18 * q + 30 * Math.sin(q * Math.PI), 12 - 62 * Math.sin(q * Math.PI) + 4 * q, 2 * TAU * easeInOut(q));
    set('tail', 0, 0, 0.35 * Math.sin(p * TAU));
    set('armL', 0, 0, 0.5 * proud);
  },
  hatch: {
    seconds: 4.4,
    assets: [CUSHION, 'buddyhatch/button_left', 'buddyhatch/button_right', 'buddyhatch/button_flap', 'buddyhatch/button_lining', 'buddy/button_needle'],
    build(s) {
      /** 1: the needle is still busy elsewhere, so she stands without it. */
      let empty = 1;
      let bow = 0;
      let dart = 0;
      const act = acting(button, (t, set) => {
        if (empty > 0) set('needle', 0, 9999, 0);
        set('tail', 0, 0, 0.16 * Math.sin(t * 4));
        set('armR', 0, 0, -0.9 * empty);
        set('armL', 0, 0, 0.9 * empty);
        nod(set, 0.16 * bow + 0.05 * Math.sin(t * 9) * dart, 0, 2 * bow);
        set('aura', 0, 0, 0.08 * dart);
      });
      const MID = -SEAT - 46;
      /** The needle's walk round the shell: one turn and a bit, sinking as it goes. */
      const FROM = 1.02;
      const TO = 2.12;
      const spot = (k: number, out: { x: number; y: number; near: number }): void => {
        const a = 0.1 + k * (TAU + 0.5);
        out.x = 42 * Math.cos(a);
        out.near = Math.sin(a);
        out.y = MID - 14 + 24 * k + 9 * out.near;
      };
      const at = { x: 0, y: 0, near: 0 };
      const was = { x: 0, y: 0, near: 0 };

      /** The thread it leaves; only the half on this side is drawn after the shell. */
      const thread = (h: Hatch, k: number, near: boolean, slack: number, alpha: number): void => {
        const { ctx } = h;
        const keep = ctx.globalAlpha;
        ctx.globalAlpha = keep * alpha;
        ctx.lineCap = 'round';
        for (let pass = 0; pass < 2; pass++) {
          ctx.strokeStyle = pass ? '#FFF4DC' : '#2A130C';
          ctx.lineWidth = pass ? 1.7 : 3.4;
          ctx.beginPath();
          const n = 44;
          for (let i = 0; i < n; i++) {
            // every third piece lies under the leather
            if (i % 3 === 2 || i / n > k) continue;
            spot(i / n, was);
            spot((i + 1) / n, at);
            if (was.near + at.near > 0 !== near) continue;
            ctx.moveTo(was.x * (1 - slack), was.y);
            ctx.lineTo(at.x * (1 - slack), at.y);
          }
          ctx.stroke();
        }
        ctx.globalAlpha = keep;
      };
      /** The tail of thread between the shell and the needle. */
      const line = (h: Hatch, x0: number, y0: number, x1: number, y1: number, sag: number, alpha: number): void => {
        if (alpha <= 0) return;
        const { ctx } = h;
        const keep = ctx.globalAlpha;
        ctx.globalAlpha = keep * alpha;
        for (let pass = 0; pass < 2; pass++) {
          ctx.strokeStyle = pass ? '#FFF4DC' : '#2A130C';
          ctx.lineWidth = pass ? 1.7 : 3.4;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + sag, x1, y1);
          ctx.stroke();
        }
        ctx.globalAlpha = keep;
      };
      // the picture of the needle: its middle, and the way it points at rest
      const [jx, jy] = B.JOINT.button_needle!;
      const needle = (h: Hatch, x: number, y: number, point: number, size = 0.8): void => {
        h.pic('buddy/button_needle', x - jx, y - jy, point - 0.42, size, size, 1, jx, jy);
      };

      return play(s, {
        seconds: 4.4,
        moments: [0.4, 2.62, 4.3],
        glow: '#FF9A7C',
        colours: ['#FFF4DC', '#E5324A', '#FFD66E'],
        cues: [
          [0.02, (h) => h.stage.sound('eggLand')],
          [0.34, (h) => h.stage.sound('tick')],
          [0.6, (h) => h.stage.sound('tick')],
          [0.88, (h) => (h.stage.sound('eggCrack'), h.burst('spark', 6, 38, MID - 18, 60, 40, 4, 0.5, 2, 6))],
          ...[1.2, 1.38, 1.56, 1.74, 1.92].map((q) => [q, (h: Hatch) => h.stage.sound('tick')] as const),
          [2.42, (h) => {
            h.stage.sound('buddyHatch');
            h.stage.buzz(20);
            h.burst('chip', 12, 0, MID, 110, 110, 2.6, 0.9, 0, 30);
            h.burst('spark', 10, 0, MID, 100, 70, 5, 0.7, 2, 40);
          }],
          [3.26, (h) => (h.stage.sound('step'), h.burst('dust', 6, 6, 0, 60, 16, 7, 0.4, 0, 20))],
          [3.86, (h) => (h.stage.sound('buddyCall'), h.burst('spark', 14, 10, -70, 90, 70, 5, 0.8, 2, 40))],
        ],
        draw(h, t) {
          h.cushion(1);
          const poke = jolt(t, 0.32, 0.18, 1) - jolt(t, 0.58, 0.18, 1) + 1.4 * jolt(t, 0.86, 0.22, 1);
          const pull = easeInOut(span(t, 2.16, 2.4));
          const open = span(t, 2.42, 2.86);
          const k = span(t, FROM, TO);
          const lean = poke * 0.045 + jolt(t, 2.42, 0.5, 4) * 0.03;
          h.shade(0, -SEAT + 1, 38, 0);
          const y = -SEAT;
          if (t > 0.86 && t < FROM) {
            // it comes out on the right, point first, from behind the edge of the shell
            const out = easeOutBack(span(t, 0.86, FROM), 1.3);
            needle(h, 14 + 26 * out, MID - 18, 1.45);
          }
          if (k > 0 && k < 1) {
            spot(k, at);
            if (at.near < 0) needle(h, at.x, at.y, -1.45);
          }
          if (k > 0 && open <= 0) thread(h, k, false, 0.12 * pull, 1);
          if (open > 0) h.pic('buddyhatch/button_lining', 0, y, lean);
          const step = easeInOut(span(t, 2.98, 3.26));
          if (open > 0.3 && step <= 0) {
            // there she stands, as one stands in a coat
            const peek = easeOutBack(span(t, 2.5, 2.8), 1.2);
            h.buddy(act, 0, y - 3 + 6 * (1 - peek), t < 2.72 ? 'blink' : 'idle', 'blink', span(t, 2.72, 2.84), t, 0.74 + 0.04 * peek);
          }
          const wide = 1 - 0.1 * pull + poke * 0.02;
          const flaps = (c: number, alpha: number): void => {
            h.pic('buddyhatch/button_flap', -33, y, 0.03, c, 1, alpha);
            h.pic('buddyhatch/button_flap', 33, y, -0.03, -c, 1, alpha);
          };
          if (open <= 0) {
            const fine = h.pic('buddyhatch/button_left', 0, y, lean, wide, 1 + 0.03 * pull) && h.pic('buddyhatch/button_right', 0, y, lean, wide, 1 + 0.03 * pull);
            if (!fine) h.egg(0, y, lean, '#C22A2E', '#5E0C14');
          } else {
            // the two fronts swing out on their side seams and show the lining
            const swing = easeOutBack(open, 1.3);
            const c = Math.cos(swing * 2.45);
            if (c > 0) {
              h.pic('buddyhatch/button_left', 0, y, 0, Math.max(0.02, c), 1, 1, -34, 0);
              h.pic('buddyhatch/button_right', 0, y, 0, Math.max(0.02, c), 1, 1, 34, 0);
            } else {
              flaps(c, 1);
            }
          }
          if (k > 0 && open <= 0) thread(h, k, true, 0.12 * pull, 1);
          if (k > 0 && k < 1) {
            spot(k, at);
            if (at.near >= 0) needle(h, at.x, at.y, 1.5);
          } else if (k >= 1 && t < 3.44) {
            // up it goes; the thread runs after it; later it drops into her paw
            const off = easeOutCubic(span(t, TO, 2.42));
            const home = easeInOut(span(t, 3.1, 3.44));
            spot(1, at);
            const x = at.x + (58 - at.x) * off + (46 - 58) * home - 27 * Math.sin(home * Math.PI);
            const up = at.y + (-104 - at.y) * off + (-36 + 104) * home;
            line(h, at.x * (1 - 0.12 * pull), at.y, x - 6, up + 16, 16 * (1 - pull), 1 - span(t, 2.44, 2.6));
            needle(h, x, up, 1.4 - 0.95 * off + TAU * home, 0.8 + 0.2 * home);
          }
          if (step > 0) {
            // one dart to the front, a stop, a small bow
            const x = 12 * step;
            const size = 0.78 + 0.22 * step;
            const hop = Math.sin(step * Math.PI) * 16;
            empty = t < 3.44 ? 1 : 0;
            dart = step < 1 ? 1 : 0;
            bow = hold(span(t, 3.46, 3.84), 0.35);
            const cheer = span(t, 3.84, 3.96);
            const py = (y - 3) * (1 - step) + 3 * step - hop;
            h.shade(x, 2, 34, hop);
            h.buddy(act, x, py + jolt(t, 3.26, 0.2, 1) * 2, cheer > 0 ? 'cheer' : 'idle', 'idle', cheer > 0 ? cheer : 1, t, size);
            // out from between the fronts, not through them
            flaps(Math.cos(2.45), 1 - span(t, 2.98, 3.12));
          } else {
            empty = 1;
            dart = 0;
            bow = 0;
          }
        },
      });
    },
  },
};
export default button;
