/** The Moon Miner: he dug so deep that he came out at the top, and went on from there. */
import * as B from './_boxesD';
import { sprite } from '../../render/sprites';
import { acting, clamp, CUSHION, easeInOut, easeOutBack, easeOutCubic, jolt, play, SEAT, span, TAU, type Hatch } from '../cast/_hatch';
import { breath, FOLDED, habit, hold, smooth, type BuddyModule, type SetPart } from '../cast/_kit';
import { partsOf } from '../cast/_kitNew';
import type { BuddySkin } from './types';

type Row = [dx: number, dy: number, turn: number, sx: number, sy: number];
const row = (sx = 1, sy = sx): Row => [0, 0, 0, sx, sy];
const size = (r: Row, x: number, y = x): void => {
  r[3] = x;
  r[4] = y;
};

/** The drill sits in his glove: it goes where the arm takes it, and tilts by `more` in the grip. */
const held = (dx: number, dy: number, turn: number, more = 0): readonly [number, number, number] => {
  const a = B.JOINT['moonminer_armR'] ?? [0, 0];
  const d = B.JOINT['moonminer_drill'] ?? [0, 0];
  const x = d[0] - a[0];
  const y = d[1] - a[1];
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  return [dx + c * x - s * y - x, dy + s * x + c * y - y, turn + more];
};
/** The cart and what lies in it: the rocks are drawn first, so they cannot hang on it. */
function roll(set: SetPart, dx: number, dy: number, turn: number): void {
  set('cart', dx, dy, turn);
  set('cartgems', dx + 15 * turn, dy, turn);
}

const lids = row(1, 0);
const glint = row(0);
const rock = row(0);
const ring = row(0);
const own = { starsglint: glint, rock, glowring: ring };
/** Where light catches: the glass, the lamp, the aerial, his screen, the rocks, the drill. */
const LIT = [[-22, -88], [1, -108], [-35, -103], [-6, -38], [-60, -46], [74, -48], [26, -92]] as const;

/** Up as one goes on the moon: slowly, `up` 0..1, arms and legs find it out one after the other. */
function floats(set: SetPart, up: number, high: number, tilt: number): void {
  set('aura', 0, -high * up, tilt);
  set('legL', 0, 2.5 * up, 0.22 * up);
  set('legR', 0, 2.5 * up, -0.18 * up);
  set('tails', 0, 0, 0.35 * up);
  set('pack', 0, 1.5 * up, 0);
  set('shell', 0, -2 * up, 0);
}

const moonminer: BuddyModule = {
  id: 'moonminer',
  pack: 'buddy-moonminer',
  size: 1.02,
  parts: partsOf(B, 'moonminer', [
    ['aura', null, 'aura'], ['halo', 'aura'], ['glowring', null, 'effect'], ['pack', 'aura'], ['tails', 'aura'], ['legL', 'aura'], ['legR', 'aura'], ['shell', 'aura'], ['body', 'aura'], ['outfit', 'body', 'outfit'],
    ['head', 'shell'], ['lids', 'head'], ['grin', 'head'], ['shineglass', 'shell'], ['cap', 'shell'], ['cartgems', null], ['cart', null], ['wheelA', 'cart'], ['wheelB', 'cart'], ['armL', 'aura'], ['drill', 'aura'], ['armR', 'aura'], ['rock', null], ['starsglint', null],
  ]),
  poses: {
    idle: { ...own, lids, grin: FOLDED },
    blink: { ...own, grin: FOLDED },
    windup: {
      ...own, aura: [-7, 1, -0.12], lids: [0, 0, 0, 1, 0.34], grin: FOLDED, armR: [-7, -3, -0.42], drill: held(-7, -3, -0.42, 0.1),
      armL: [0, -2, 0.5], shell: [-1, 0, 0.05], head: [-1, 0, 0], pack: [-2, 0, 0.04], tails: [0, 0, 0.3],
    },
    hit: {
      ...own, aura: [2, 2, 0.1], lids: [0, 0, 0, 1, 0.3], grin: FOLDED, armR: [-7, -2, -0.02], drill: held(-7, -2, -0.02, 0.3), armL: [1, 0, -0.3],
      shell: [2, 0, 0.04], head: [2, 1, 0.03], pack: [-3, 0, -0.05], tails: [0, 0, -0.35], legL: [-1, 0, 0.08], cartgems: [0, -4, 0.04],
    },
    cheer: {
      ...own, aura: [0, -10, 0], armL: [0, -3, 0.62], armR: [0, -5, -0.62], drill: held(0, -5, -0.62, -0.1), legL: [-1, 1, 0.16], legR: [1, 1, -0.16], tails: [0, 0, 0.4], shell: [0, -2, 0], head: [0, -1, 0.03], cartgems: [0, -7, 0],
    },
  },
  tip: [73, -30],
  live(t, set) {
    const b = breath(t, 3.4);
    set('body', 0, 0.5 * b, 0);
    set('shell', 0, 0.8 * b, 0.010 * breath(t, 5.3));
    set('head', 0.8 * Math.sin(t * 0.9), 0.4 * b, 0.02 * Math.sin(t * 0.9));
    set('armL', 0, 0.5 * b, 0.07 * breath(t, 3.4));
    set('armR', 0, 0.5 * b, -0.015 * b);
    set('drill', 0, 0.5 * b, -0.015 * b);
    set('tails', 0, 0, 0.10 * Math.sin(t * 2));
    set('halo', 0, 0, 0.07 * t);
    lids[4] = 0;
    size(ring, 0);
    // one rock never lies down: it hangs over the cart and turns
    size(rock, 0.94);
    const hang = -26 + 2.6 * Math.sin(t * 1.4);
    const p = habit(t, 11, 4.6, 0.5);
    if (p < 0) {
      set('rock', -7, hang, t * 0.5);
      const step = (t / 0.7) % 10;
      const i = Math.floor(step);
      size(glint, 0);
      if (i < 7) {
        size(glint, 0.95 * hold(step - i, 0.45));
        set('starsglint', LIT[i]![0], LIT[i]![1] + 50, t);
      }
      return;
    }
    // a push with the toes, and he is off the floor for a while; the rock comes along, and he looks how it does that
    const up = hold(clamp(p / 0.86, 0, 1), 0.42);
    const sway = Math.sin(p * TAU);
    floats(set, up, 24, 0.07 * sway);
    set('armL', -1 * up, -2 * up, 0.5 * up + 0.12 * Math.sin(p * 14) * up);
    set('armR', 0, -2 * up, -0.2 * up);
    set('drill', 0, -4 * up, -0.2 * up);
    set('head', -2 * up, -1.5 * up, -0.06 * up);
    set('rock', -7 - 2 * up, hang - 34 * up, t * 0.5 + 5 * smooth(p));
    set('cartgems', 0, -3.5 * up, 0.02 * sway);
    size(glint, 1.3 * up);
    set('starsglint', -61, hang - 36 * up + 7, t);
    const land = clamp((p - 0.86) / 0.14, 0, 1);
    if (land > 0) {
      const j = jolt(land, 0, 0.9, 2);
      set('aura', 0, 2.4 * j, 0);
      set('shell', 0, 2 * j, 0);
      lids[4] = 0.98 * hold(land, 0.3);
      size(glint, 0);
    }
  },
  trick(t, set) {
    // a real moon jump: dust goes out in a ring, and everything in the cart takes off with him
    const p = clamp(t / 0.8, 0, 1);
    const up = Math.sin(easeOutCubic(p) ** 1.1 * Math.PI);
    floats(set, up, 34, 0.12 * Math.sin(p * TAU));
    set('armL', 0, -3 * up, 0.8 * up);
    set('armR', 0, -4 * up, -0.45 * up);
    const [dx, dy, turn] = held(0, -4 * up, -0.45 * up);
    set('drill', dx, dy, turn);
    size(ring, 0.3 + 1.05 * easeOutCubic(p));
    roll(set, 0, -7 * up, -0.05 * up);
    set('cartgems', 0, -16 * up, 0.08 * up);
    set('wheelA', 0, 0, 3 * p);
    set('wheelB', 0, 0, 3 * p);
    size(rock, 1.05);
    set('rock', -7 - 4 * up, -26 - 40 * up, 9 * p);
    size(glint, 1.6 * hold(p, 0.3));
    set('starsglint', -22, -40 - 34 * up, t * 3);
  },
  hatch: {
    seconds: 5.8,
    assets: [CUSHION, 'buddyhatch/moonminer_lander', 'buddyhatch/moonminer_world', 'buddy/moonminer_halo', 'buddy/moonminer_glowring', 'buddy/moonminer_starsglint', 'buddy/moonminer_rock'],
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
      const space = down(top, 0, [[0, '#070820'], [0.45, '#141A56'], [0.8, '#33348C'], [1, '#5A54B8']]);
      const ground = down(-34, low, [[0, '#F4F6FF'], [0.14, '#BCC4E8'], [0.5, '#7C84B8'], [1, '#30346C']]);
      const far = down(-66, -20, [[0, '#A8B0E0'], [1, '#6C74B4']]);
      const flame = down(0, 46, [[0, '#FFFFFF'], [0.3, '#FFE27A'], [0.7, '#FF8A2A'], [1, 'rgba(255,90,20,0)']]);
      const holes = [[-0.72, 2, 15], [0.66, 6, 19], [-0.2, 30, 21], [0.86, 44, 13], [-0.8, 52, 17], [0.34, 66, 15]] as const;
      const DOWN = 1.75;
      const OUT = 2.4;
      const FEET = 3.35;
      const CART = 3.5;
      const CHEER = 4.55;

      let at = 0;
      const act = acting(moonminer, (t, set) => {
        const air = hold(span(at, OUT, FEET), 0.3);
        const thud = jolt(at, FEET, 0.5, 2);
        set('body', 0, 0.5 * breath(t, 2.6), 0);
        floats(set, air, 0, 0);
        set('shell', 0, 2.4 * thud, 0);
        set('head', 0, 1.6 * thud, 0.02 * Math.sin(t * 2));
        set('halo', 0, 0, 0.12 * t);
        const near = easeOutCubic(span(at, CART, CART + 0.8));
        roll(set, -130 * (1 - near), 0, 0.04 * jolt(at, CART + 0.72, 0.4, 3));
        set('wheelA', 0, 0, 20 * near);
        set('wheelB', 0, 0, 20 * near);
        set('cartgems', 0, -7 * Math.abs(jolt(at, CART + 0.65, 0.5, 3)), 0);
        set('armL', 0, -2 * air, 0.7 * air + 0.5 * near * (0.6 + 0.4 * Math.sin(t * 9)) * (1 - span(at, CART + 0.9, CART + 1.1)));
        set('armR', 0, 0, -0.25 * air);
        const [dx, dy, turn] = held(0, 0, -0.25 * air);
        set('drill', dx, dy, turn);
        size(rock, 0.94 * easeOutBack(span(at, CART + 0.75, CART + 1.0), 1.6));
        set('rock', -7, -26 + 2.6 * Math.sin(t * 2), t);
        size(glint, 2 * hold(span(at, FEET + 0.02, FEET + 0.55), 0.3));
        set('starsglint', -22, -38, t * 2);
        lids[4] = hold(span(at, FEET, FEET + 0.2), 0.4);
      }, {
        idle: { ...own, halo: FOLDED, glowring: FOLDED, lids, grin: FOLDED },
        cheer: { ...moonminer.poses.cheer, halo: FOLDED, glowring: FOLDED, aura: [0, 0, 0], lids: FOLDED },
      });
      return play(s, {
        seconds: 5.8,
        moments: [1.4, 2.9, 5.7],
        glow: '#7CE8E0',
        sky: true,
        colours: ['#FFFFFF', '#7CF0E4', '#FF9A3C', '#FFE27A', '#A8B4F0'],
        cues: [
          [0.05, (h) => h.stage.sound('vaultHush')],
          [0.3, (h) => h.stage.sound('introRise')],
          ...[1.15, 1.4, 1.62].map((on) => [on, (h: Hatch) => h.burst('dust', 7, 0, -SEAT, 190, 26, 8, 0.9, 4, 60)] as const),
          [DOWN, (h) => {
            h.stage.sound('dustPour');
            h.stage.sound('step');
            h.stage.buzz([40, 20, 20]);
            h.burst('dust', 14, 0, -SEAT, 230, 30, 9, 1.2, 0, 80);
          }],
          [OUT - 0.3, (h) => h.stage.sound('starLand')],
          [OUT, (h) => {
            h.stage.sound('buddyHatch');
            h.stage.buzz(30);
            h.burst('spark', 16, 0, -78, 170, 130, 5, 1.1, 1, 30);
            h.burst('ring', 1, 0, -74, 0, 0, 70, 0.6, 1);
          }],
          [FEET, (h) => {
            h.stage.sound('introImpact');
            h.stage.sound('skinEpic');
            h.stage.buzz([30, 20, 50]);
            h.burst('dust', 16, 0, -SEAT, 230, 40, 9, 1.3, 0, 80);
            h.burst('spark', 20, 0, -70, 220, 150, 5.5, 1.2, 1, 60);
          }],
          [CART + 0.7, (h) => (h.stage.sound('step'), h.burst('spark', 10, -58, -56, 70, 100, 5, 0.9, 1, 30))],
          [CHEER, (h) => {
            h.stage.sound('buddyCall');
            h.stage.sound('radiantChime');
            for (let i = 0; i < 5; i++) h.burst('spark', 5, -48 + 24 * i, -90, 110, 130, 5, 1.1, i, 24);
          }],
        ],
        draw(h, t) {
          at = t;
          const was = ctx.globalAlpha;
          const come = easeInOut(span(t, 0, 0.35));
          ctx.globalAlpha = was * come;
          ctx.fillStyle = space;
          ctx.fillRect(-half, top, half * 2, -14 - top); // (the ground covers the rest)
          for (const q of stars) h.pic('buddy/moonminer_starsglint', q.x, q.y + 50, 0, q.r * 1.9, undefined, come * (0.55 + 0.45 * Math.sin(t * 1.7 + q.p * 2)), 0, -50);
          // the blue world comes up over the edge of the moon
          const rise = easeInOut(span(t, 0.2, FEET + 0.3));
          const wx = -half * 0.42;
          const wy = -60 - 98 * rise;
          h.shine(wx, wy, 58, 0.8 * come, 4);
          h.pic('buddyhatch/moonminer_world', wx, wy, -0.35 + 0.05 * t, 1.25, undefined, come, 0, 0);
          ctx.globalAlpha = was * come;
          ctx.fillStyle = far;
          ctx.beginPath();
          ctx.moveTo(-half - 2, 0);
          ctx.lineTo(-half - 2, -34);
          ctx.quadraticCurveTo(-half * 0.8, -62, -half * 0.5, -40);
          ctx.quadraticCurveTo(-half * 0.2, -26, half * 0.1, -34);
          ctx.quadraticCurveTo(half * 0.5, -70, half * 0.76, -46);
          ctx.quadraticCurveTo(half * 0.9, -40, half + 2, -52);
          ctx.lineTo(half + 2, 0);
          ctx.fill();
          ctx.fillStyle = ground;
          ctx.beginPath();
          ctx.moveTo(-half - 2, low);
          ctx.lineTo(-half - 2, -20);
          ctx.quadraticCurveTo(0, -38, half + 2, -18);
          ctx.lineTo(half + 2, low);
          ctx.fill();
          for (const [x, y, r] of holes) {
            // craters: dark inside, light on the far lip
            if (y + r * 0.4 > low) continue;
            ctx.fillStyle = 'rgba(255,255,255,0.6)';
            ctx.beginPath();
            ctx.ellipse(x * half, y + 2.4, r, r * 0.3, 0, 0, TAU);
            ctx.fill();
            ctx.fillStyle = 'rgba(66,70,140,0.6)';
            ctx.beginPath();
            ctx.ellipse(x * half, y, r * 0.94, r * 0.26, 0, 0, TAU);
            ctx.fill();
          }
          ctx.globalAlpha = was;
          const thud = jolt(t, DOWN, 0.4, 2) + jolt(t, FEET, 0.4, 2);
          h.cushion(0.8 * thud);

          // his ship: down on its flame, a breath, and later it stands behind him
          const sink = easeOutCubic(span(t, 0.15, DOWN));
          const aside = easeInOut(span(t, OUT - 0.05, OUT + 0.8));
          const lx = half * 0.44 * aside + 2 * Math.sin(t * 5) * (1 - sink);
          const ly = -SEAT - 45 - 215 * (1 - sink) - 30 * aside + 3 * jolt(t, DOWN, 0.4, 2);
          const big = 1.16 - 0.10 * aside;
          const burnt = 1 - span(t, DOWN - 0.1, DOWN);
          if (burnt > 0) {
            ctx.save();
            ctx.translate(lx, ly + 28 * big);
            const long = burnt * (0.85 + 0.15 * Math.sin(t * 50));
            ctx.scale(1, long);
            ctx.globalAlpha = was * come;
            ctx.fillStyle = flame;
            ctx.beginPath();
            ctx.moveTo(-12, 0);
            ctx.quadraticCurveTo(-15, 22, 0, 46);
            ctx.quadraticCurveTo(15, 22, 12, 0);
            ctx.fill();
            ctx.restore();
            h.shine(lx, ly + 40, 46, 0.8 * burnt, 3);
          }
          h.pic('buddyhatch/moonminer_lander', lx, ly, 0.03 * Math.sin(t * 3) * (1 - sink), big, big * (1 - 0.06 * jolt(t, DOWN, 0.35, 2)), come, 0, 0);
          const ready = hold(span(t, DOWN + 0.2, OUT + 0.25), 0.3);
          if (ready > 0) h.shine(lx, ly - 8, 40, ready, 1);

          if (t > OUT) {
            // out of the window, and down as slowly as one falls up there
            const u = span(t, OUT, FEET);
            const y0 = -SEAT + 5;
            const cheer = span(t, CHEER, CHEER + 0.14);
            const hop = Math.sin(span(t, CHEER, CHEER + 0.8) * Math.PI) * 20 + (u < 1 ? 30 * (1 - u) + 150 * u * (1 - u) : 0);
            const grow = 0.3 + 0.7 * easeOutCubic(span(t, OUT, OUT + 0.6));
            const lit = span(t, FEET, FEET + 0.4);
            if (lit > 0) {
              h.shine(0, -66, 78, 0.6 * lit, 1);
              const out = span(t, FEET, FEET + 0.7);
              if (out < 1) h.pic('buddy/moonminer_glowring', 0, y0 + 6, 0, 0.5 + 1.1 * easeOutCubic(out), undefined, 1 - out, 0, -6);
            }
            h.shade(0, y0, 46, hop);
            h.buddy(act, 0, y0 - hop, cheer > 0 ? 'cheer' : 'idle', 'idle', cheer > 0 ? cheer : 1, t, 1.02 * grow);
          }
          // rocks go up when he does, and take their time
          if (t > CHEER) {
            for (let i = 0; i < 9; i++) {
              const u = span(t, CHEER + 0.05 * i, CHEER + 0.05 * i + 1.15);
              if (u <= 0 || u >= 1) continue;
              const x = -4 + (((i * 0.618) % 1) * 150 - 80) * u;
              h.pic('buddy/moonminer_rock', x, -52 - 86 * Math.sin(u * Math.PI * 0.62) - 6 * i + 40, i + 3 * u, 0.5 + 0.12 * (i % 3), undefined, hold(u, 0.2), -52, -40);
            }
          }
          s.light(0.28 * hold(span(t, FEET - 0.03, FEET + 0.35), 0.2));
        },
      });
    },
  },
};

/** What a stone from the sky does: a crater ring, a dome of cold light, and glowing rocks that fall slowly. */
function strike(ctx: CanvasRenderingContext2D, x: number, y: number, age: number, r: number): void {
  const u = age / 0.72;
  if (u >= 1) return;
  const halo = sprite('buddy/moonminer_halo');
  const wave = sprite('buddy/moonminer_glowring');
  const stone = sprite('buddy/moonminer_rock');
  const shine = sprite('buddy/moonminer_starsglint');
  const was = ctx.globalAlpha;
  const out = easeOutCubic(u);
  ctx.save();
  ctx.translate(x, y);
  if (halo) {
    const k = r * (0.9 + 1.2 * out);
    ctx.globalAlpha = was * (1 - u);
    ctx.drawImage(halo, -k, -k, k * 2, k * 2);
  }
  // spikes of dust, thrown out flat, light on dark
  const grow = easeOutBack(clamp(u / 0.24, 0, 1), 1.8);
  for (const [n, long, wide, colour, turn] of [[11, 1.45, 0.17, '#5C6CC8', 0.1], [11, 1.15, 0.14, '#B8C4F4', 0.38], [9, 0.8, 0.13, '#F4FFFF', 0.2]] as const) {
    ctx.fillStyle = colour;
    ctx.globalAlpha = was * clamp((1 - u) * 1.8, 0, 1);
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + turn;
      const l = r * long * grow * (0.78 + 0.22 * Math.sin(i * 2.4)) * (1 - 0.25 * u);
      const w = wide * (1 - 0.6 * u);
      const from = r * 0.2 + r * 0.7 * out * u;
      ctx.moveTo(Math.cos(a - w) * from, Math.sin(a - w) * from);
      ctx.lineTo(Math.cos(a) * l, Math.sin(a) * l);
      ctx.lineTo(Math.cos(a + w) * from, Math.sin(a + w) * from);
    }
    ctx.fill();
  }
  if (wave) {
    for (const late of [0, 0.16]) {
      const v = clamp((u - late) / (1 - late), 0, 1);
      if (v <= 0) continue;
      const w = r * (0.7 + 2.6 * easeOutCubic(v));
      const h = w * 0.42;
      ctx.globalAlpha = was * (1 - v) ** 1.2;
      ctx.drawImage(wave, -w / 2, -h / 2 + r * 0.22, w, h);
    }
  }
  if (stone) {
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI * (0.02 + (0.96 * i) / 8);
      const far = r * (0.2 + (1.2 + 0.35 * (i % 2)) * out);
      const k = r * (0.15 + 0.05 * (i % 3));
      ctx.save();
      ctx.globalAlpha = was * clamp((1 - u) * 2.2, 0, 1);
      ctx.translate(Math.cos(a) * far, Math.sin(a) * far * 0.95 + r * 0.35 * u * u);
      ctx.rotate(i + u * 5 * (i % 2 ? 1 : -1));
      ctx.drawImage(stone, -k, -k, k * 2, k * 2);
      ctx.restore();
    }
  }
  if (shine) {
    const k = r * 0.85 * hold(u, 0.18);
    ctx.globalAlpha = was;
    ctx.rotate(u);
    ctx.drawImage(shine, -k, -k, k * 2, k * 2);
  }
  ctx.restore();
}

const skin: BuddySkin = {
  id: 'moonminer', buddy: 'delver', name: 'Moon Miner', blurb: 'He dug so deep that he came out on the moon.',
  rarity: 'EPIC', module: moonminer, strike, debut: moonminer.hatch,
};
export default skin;
