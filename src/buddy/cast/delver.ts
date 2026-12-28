/** Delver: the mole of the deep dig. A bench is only a lid to him, and no nap is too short. */
import * as B from './_boxesC2';
import { acting, clamp, easeInOut, easeOutBack, easeOutCubic, jolt, play, span, TAU, type Hatch } from './_hatch';
import { breath, FOLDED, habit, hold, smooth, type BuddyModule } from './_kit';
import { partsOf } from './_kitNew';

/** A part whose size changes while he lives: its row stands in the poses and live() writes into it. */
type Row = [dx: number, dy: number, turn: number, sx: number, sy: number];
const row = (sx = 1, sy = sx): Row => [0, 0, 0, sx, sy];
const size = (r: Row, k: number): void => {
  r[3] = r[4] = k;
};

/** The drill sits in his paw: it goes where the arm takes it, and tilts by `more` in the grip. */
const held = (dx: number, dy: number, turn: number, more = 0): readonly [number, number, number] => {
  const a = B.JOINT['delver_armR'] ?? [0, 0];
  const d = B.JOINT['delver_drill'] ?? [0, 0];
  const x = d[0] - a[0];
  const y = d[1] - a[1];
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  return [dx + c * x - s * y - x, dy + s * x + c * y - y, turn + more];
};

const lids = row(1, 0);
const lamp = row();
const halo = row();
const mound = row(1, 0);
/** All of him, in rest and in triumph: the trick sinks both into the ground. */
const rest = row();
const proud: Row = [0, -6, 0, 1, 1];
const lit = { lamp, halo, mound };

/** What came from the nest. The board holds it this long, and all that follows the shoves comes this much sooner than it is written. */
const EGG = 'nest/egg_legendary';
const DROP = 0.27;
const EARLY = 0.55;

const delver: BuddyModule = {
  id: 'delver',
  pack: 'buddy-delver',
  size: 1,
  parts: partsOf(B, 'delver', [
    ['aura', null, 'aura'], ['tails', 'aura'], ['legL', 'aura'], ['legR', 'aura'], ['body', 'aura'], ['armL', 'aura'], ['outfit', 'aura', 'outfit'], ['head', 'aura'],
    ['lids', 'head'], ['grin', 'head'], ['headcap', 'head'], ['halo', 'headcap'], ['lamp', 'headcap'], ['drill', 'aura'], ['armR', 'aura'],
    ['mound', null, 'effect'],
  ]),
  poses: {
    idle: { ...lit, aura: rest, lids, grin: FOLDED },
    blink: { ...lit, aura: rest, grin: FOLDED },
    windup: {
      ...lit, aura: [-7, 1, -0.12], lids: [0, 0, 0, 1, 0.34], grin: FOLDED, armR: [-9, -3, -0.5], drill: held(-9, -3, -0.5, 0.1),
      armL: [0, -2, 0.55], head: [0, 0, 0.05], tails: [0, 0, 0.3],
    },
    hit: {
      ...lit, aura: [2, 2, 0.1], lids: [0, 0, 0, 1, 0.3], grin: FOLDED, armR: [-7, -2, -0.02], drill: held(-7, -2, -0.02, 0.3), armL: [1, 0, -0.3],
      head: [2, 0, 0.04], tails: [0, 0, -0.35], legL: [-1, 0, 0.08],
    },
    cheer: { ...lit, aura: proud, armL: [0, -3, 0.62], armR: [0, -5, -0.62], drill: held(0, -5, -0.62, -0.1), legL: [-1, 0, 0.12], legR: [1, 0, -0.12], tails: [0, 0, 0.4] },
  },
  tip: [73, -30],
  live(t, set) {
    const b = breath(t, 2.9);
    set('body', 0, 0.6 * b, 0);
    set('head', 0, 0.9 * b, 0.012 * breath(t, 5.1));
    set('armL', 0, 0.5 * b, 0.05 * breath(t, 2.9));
    set('armR', 0, 0.5 * b, -0.015 * b);
    set('drill', 0, 0.5 * b, -0.015 * b);
    set('tails', 0, 0, 0.12 * Math.sin(t * 2.1));
    lids[4] = 0;
    mound[4] = 0;
    mound[0] = 0;
    rest[3] = rest[4] = proud[3] = proud[4] = 1;
    rest[0] = proud[0] = 0;
    size(lamp, 1);
    size(halo, 1 + 0.05 * Math.sin(t * 6.1) * Math.sin(t * 2.3));
    const p = habit(t, 11.5, 5.2, 0.5);
    if (p < 0) return;
    // asleep where he stands: the head sinks in three nods, the lamp goes down with it, and then he was never asleep
    const wake = smooth((p - 0.86) / 0.03);
    const nod = (smooth(p / 0.14) * 0.4 + smooth((p - 0.2) / 0.12) * 0.35 + smooth((p - 0.38) / 0.12) * 0.25) * (1 - wake);
    const snore = p > 0.5 && p < 0.86 ? Math.sin((p - 0.5) * 38) : 0;
    set('head', 2.6 * nod, 7 * nod + 1.1 * snore, 0.13 * nod);
    set('aura', 0, 0, 0.025 * nod);
    set('armL', 2 * nod, 5 * nod, -0.5 * nod);
    set('drill', 0, 0, 0.3 * nod);
    lids[4] = Math.min(1, nod * 1.25);
    size(lamp, 1 - 0.72 * nod);
    size(halo, (1 - 0.74 * nod) * (1 + 0.06 * snore));
    const start = p > 0.86 ? 1 - smooth((p - 0.88) / 0.12) : 0;
    if (start > 0) {
      set('aura', 0, -7 * Math.sin(start * Math.PI), 0);
      set('armL', 0, 0, 0.6 * start);
      size(halo, 1 + 0.35 * start);
    }
  },
  trick(t, set) {
    // down here, up over there, and back before anybody has turned round
    const p = clamp(t / 0.8, 0, 1);
    const down = p < 0.5 ? smooth(p / 0.2) - smooth((p - 0.3) / 0.16) : smooth((p - 0.54) / 0.16) - smooth((p - 0.78) / 0.2);
    const there = p > 0.24 && p < 0.74 ? 1 : 0;
    const x = -18 * there;
    rest[4] = proud[4] = 1 - 0.94 * down;
    rest[3] = proud[3] = 1 - 0.6 * down;
    rest[0] = proud[0] = x;
    mound[4] = hold(p, 0.16);
    mound[0] = x * 0.9;
    size(halo, 1 + 0.3 * (1 - down));
    set('armL', 0, 0, 0.3 * Math.sin(p * 40) * there);
  },
  hatch: {
    seconds: 5.85,
    ownEgg: true,
    assets: [EGG, 'buddyhatch/delver_bench', 'buddyhatch/delver_hill', 'buddyhatch/delver_plank', 'buddyhatch/delver_lantern', 'buddy/delver_headcap'],
    build(s) {
      const { ctx, w, h: high } = s;
      const k = Math.min(w / 184, (high * 0.94) / 178);
      const half = w / 2 / k;
      const top = -(high * 0.5 + 72 * k) / k;
      const low = (high * 0.5 - 72 * k) / k;
      const ray = ctx.createRadialGradient(0, 0, 3, 0, 0, 170);
      ray.addColorStop(0, 'rgba(255,238,178,0.85)');
      ray.addColorStop(0.3, 'rgba(255,204,104,0.42)');
      ray.addColorStop(1, 'rgba(255,170,60,0)');
      const ground = ctx.createLinearGradient(0, 14, 0, low);
      ground.addColorStop(0, '#3A2012');
      ground.addColorStop(1, '#170B06');

      const eyes = row();
      const lens = row(0);
      const shine = row(0);
      const own = { lamp: lens, halo: shine, mound };
      let shake = 0;
      let reach = 0;
      let peer = 0;
      const act = acting(delver, (t, set) => {
        const b = breath(t, 2.4);
        set('body', 0, 0.6 * b, 0);
        set('head', 1.5 * peer, 0.8 * b, 0.09 * shake + 0.05 * peer);
        set('armL', 0, 0, 0.7 * reach + 0.3 * shake);
        set('armR', 0, 0, -0.25 * shake);
        set('drill', 0, 0, -0.25 * shake);
        set('tails', 0, 0, 0.2 * Math.sin(t * 7));
        set('aura', 1.6 * shake, 0, 0.04 * shake);
      }, {
        idle: { ...own, lids: eyes, grin: FOLDED },
        cheer: { ...delver.poses.cheer, ...own, aura: [0, 0, 0], lids: FOLDED },
      });
      /** Three shoves from below, each higher. */
      const shoves = [1.15, 1.6, 2.0] as const;
      /** Boards that fly: where from, how far, how high, how they turn. */
      const boards = [[-26, -46, 74, -9, 1], [20, 40, 92, 11, 0.86], [-4, 62, 60, -14, 0.7]] as const;

      return play(s, {
        seconds: 5.85,
        moments: [0.18, 2.75, 5.75],
        glow: '#C8782E',
        colours: ['#FFE2A0', '#8E5C38', '#643A20', '#FFC05A'],
        cues: [
          // the board gives way under the egg
          [0.06, (h) => (h.stage.sound('eggCrack'), h.stage.buzz(10), h.burst('chip', 4, 0, -4, 70, 40, 2.6, 0.5, 1, 44))],
          [DROP, (h) => {
            h.stage.sound('mineBreak');
            h.stage.buzz(24);
            h.burst('chip', 12, 0, -6, 110, 120, 3.6, 0.8, 1, 60);
            h.burst('dust', 8, 0, -4, 90, 24, 9, 0.6, 0, 50);
          }],
          ...shoves.map((at, i) => [at - EARLY, (h: Hatch) => {
            h.stage.sound(i ? 'mineHit' : 'mineBreak');
            h.stage.buzz(18 + i * 8);
            h.burst('chip', 9, 0, -8 - i * 10, 120, 130, 4, 1, 1 + (i % 2), 40);
            h.burst('dust', 8, 0, -8 - i * 8, 90, 26, 11, 0.7, 0, 50);
          }] as const),
          [2.5 - EARLY, (h) => (h.stage.sound('mineFind'), h.burst('chip', 6, 8, -46, 60, 60, 3, 0.8, 1, 18))],
          [2.82 - EARLY, (h) => h.stage.sound('step')],
          [3.72 - EARLY, (h) => (h.stage.sound('buddyHatch'), h.stage.buzz(26), h.burst('chip', 16, 0, -40, 160, 150, 4, 1, 1, 50), h.burst('dust', 8, 0, -30, 110, 40, 12, 0.7, 0, 50))],
          [4.12 - EARLY, (h) => (h.stage.buzz(30), h.burst('dust', 8, 0, 6, 100, 12, 10, 0.6, 0, 40))],
          [4.32 - EARLY, (h) => h.burst('chip', 14, 0, -70, 150, 60, 2.8, 0.8, 2, 40)],
          [5.12 - EARLY, (h) => {
            h.stage.sound('starLand');
            h.stage.buzz(18);
            h.burst('spark', 12, -56, -24, 90, 60, 5, 0.9, 3, 10);
            h.burst('ring', 1, -56, -18, 0, 0, 54, 0.6, 0);
          }],
          [5.5 - EARLY, (h) => (h.stage.sound('buddyCall'), h.burst('spark', 12, 0, -90, 110, 60, 4.5, 0.9, 0, 80))],
        ],
        draw(h, now) {
          // the egg has its moment first; from there on everything is timed by the shoves
          const t = now < DROP ? now : now + EARLY;
          const was = ctx.globalAlpha;
          const gift = easeOutCubic(span(t, 5.1, 5.7));
          const dark = easeInOut(span(now, 0, 0.5)) * (0.62 - 0.44 * gift);
          ctx.globalAlpha = was * dark;
          ctx.fillStyle = '#0B0402';
          ctx.fillRect(-half, top, half * 2, low - top);
          ctx.globalAlpha = was * 0.9 * Math.min(1, dark * 3);
          ctx.fillStyle = ground;
          ctx.fillRect(-half, 14, half * 2, low - 14);
          ctx.globalAlpha = was;

          // the whole bench trembles, more each time, and jumps at every shove
          const near = span(now, 0, 0.5) * (1 - span(t, 2.1, 2.5));
          let quake = near * 1.1 * Math.sin(t * 63) * (0.4 + 0.6 * Math.abs(Math.sin(t * 6.1)));
          let up = 0;
          for (let i = 0; i < 3; i++) {
            quake += jolt(t, shoves[i]!, 0.3, 4) * 2.4;
            up += easeOutBack(span(t, shoves[i]!, shoves[i]! + 0.24), 2.2) * (i === 0 ? 0.36 : 0.32);
          }
          quake += jolt(t, 4.12, 0.3, 4) * 1.8;
          ctx.save();
          ctx.translate(quake * 0.6, quake);
          const wide = Math.max(1, (half * 2) / 176);
          if (!h.pic('buddyhatch/delver_bench', 0, 0, 0, wide, 1)) {
            ctx.fillStyle = '#9C5A2A';
            ctx.fillRect(-80, -3, 160, 22);
          }
          // the egg from the nest: it settles, the boards crack, and it is gone through them; the hole keeps its light
          const fall = span(now, DROP, DROP + 0.22);
          const hole = easeOutCubic(span(now, DROP - 0.03, DROP + 0.09)) * (1 - span(up, 0.3, 0.8));
          if (hole > 0) {
            ctx.fillStyle = '#1C0D07';
            ctx.beginPath();
            for (let i = 0; i < 14; i++) {
              const a = (i / 14) * TAU;
              const far = (i % 2 ? 43 : 50) * hole;
              if (i) ctx.lineTo(Math.cos(a) * far, 1.5 + Math.sin(a) * far * 0.13);
              else ctx.moveTo(far, 1.5);
            }
            ctx.fill();
          }
          if (fall < 1) {
            const tip = 0.07 * Math.sin(now * 38) * span(now, 0.04, DROP);
            ctx.save();
            ctx.beginPath();
            ctx.rect(-half, top, half * 2, 3 - top);
            ctx.clip();
            if (fall <= 0) h.shade(0, -1, 36);
            ctx.translate(0, -13 + 11 * span(now, 0, DROP) + 112 * fall * fall);
            ctx.rotate(tip);
            const egg = s.sprite(EGG);
            if (egg) ctx.drawImage(egg, -53, -98, 106, 106);
            else h.egg(0, 0, 0, '#F2B632', '#7A4A10');
            ctx.restore();
          }
          h.shine(0, -6, 64, 0.85 * hole * (0.8 + 0.2 * Math.sin(now * 21)), 3);
          h.shine(0, -30, 46, 0.4 * hole, 0);
          for (const [x, far, tall, spin, big] of boards) {
            const u = span(t, 1.15, 2.05);
            if (u > 0 && u < 1) h.pic('buddyhatch/delver_plank', x + far * u, -6 - tall * 4 * u * (1 - u) + 30 * u * u, spin * u, big, undefined, Math.min(1, (1 - u) * 6));
          }

          // first only a lamp over the hill; then goggles; then all of him in one jump
          const peek = easeOutBack(span(t, 2.45, 2.68), 1.6);
          const look = easeOutBack(span(t, 3.0, 3.2), 1.5);
          const leap = span(t, 3.72, 4.12);
          const deep = 100 - 42 * peek - 24 * look - 34 * easeInOut(span(leap, 0, 0.5));
          const on = t > 2.8 ? (t < 2.9 ? 0.55 : t < 2.96 ? 0.1 : 1) : 0;
          size(lens, on);
          size(shine, on * 1.25);
          eyes[4] = 1 - easeOutBack(span(t, 3.24, 3.36), 1.2) + hold(span(t, 3.5, 3.62), 0.4);
          const turn = Math.sin(span(t, 2.95, 3.7) * TAU) * (1 - span(t, 3.6, 3.72));
          peer = turn;
          shake = jolt(t, 4.3, 0.5, 9);
          reach = hold(span(t, 4.72, 5.3), 0.36);
          const out = leap >= 0.5;
          const heap = (): void => {
            if (up > 0) h.pic('buddyhatch/delver_hill', 0, 6, 0, 0.7 + 0.3 * Math.min(1, up), up);
          };
          const beam = (y: number): void => {
            if (on < 1) return;
            // the light goes over the room before he does, one side, the other, and then full on you
            const strong = 1 - 0.7 * span(t, 5.0, 5.4);
            const aside = Math.min(1, Math.abs(turn) * 1.4);
            const me = span(t, 3.5, 3.68) * (1 - span(t, 3.9, 4.3));
            h.shine(8 + 3 * turn, y - 92, 46 + 74 * me, (0.75 + 0.25 * me) * strong, 0);
            if (aside < 0.05) return;
            ctx.globalCompositeOperation = 'lighter';
            ctx.fillStyle = ray;
            for (let i = 0; i < 3; i++) {
              ctx.globalAlpha = was * 0.42 * aside;
              ctx.save();
              ctx.translate(8 + 3 * turn, y - 92);
              ctx.rotate((turn > 0 ? 1 : -1) * (1.62 - 0.3 * aside));
              ctx.beginPath();
              ctx.moveTo(0, 0);
              const open = 0.4 - i * 0.1;
              ctx.arc(0, 0, 168, -Math.PI / 2 - open, -Math.PI / 2 + open);
              ctx.fill();
              ctx.restore();
            }
            ctx.globalCompositeOperation = 'source-over';
            ctx.globalAlpha = was;
          };
          if (!out) {
            if (peek > 0) {
              beam(deep);
              ctx.save();
              ctx.beginPath();
              ctx.rect(-half, top, half * 2, -top - 12);
              ctx.clip();
              h.buddy(act, 0, deep, 'idle', 'idle', 1, t, 0.98);
              ctx.restore();
            }
            heap();
          } else {
            heap();
            const fly = span(leap, 0.5, 1);
            const y = 11 - 26 * (1 - fly) - 20 * Math.sin(fly * Math.PI) + 2.4 * jolt(t, 4.12, 0.3, 2);
            const cheer = span(t, 5.5, 5.64);
            const hop = Math.sin(span(t, 5.5, 5.84) * Math.PI) * 9;
            h.shine(-56, -10, 104, 0.6 * gift + 0.04 * Math.sin(t * 7) * gift, 3);
            h.shine(10, -60, 120, 0.4 * gift, 3);
            h.shade(2, 11, 38, (11 - y) + hop);
            beam(y);
            h.buddy(act, 3, y - hop, cheer > 0 ? 'cheer' : 'idle', 'idle', cheer > 0 ? cheer : 1, t, 0.98);
          }
          // nobody visits a new friend with empty hands
          const bring = easeInOut(span(t, 4.74, 5.12));
          if (bring > 0) {
            const x = -30 - 28 * bring;
            const y = -34 + 46 * bring - 34 * Math.sin(bring * Math.PI);
            h.shine(x, y - 18, 32 + 6 * gift, 0.55, 3);
            h.pic('buddyhatch/delver_lantern', x, y, 0.3 * Math.sin(bring * Math.PI) + 0.1 * jolt(t, 5.12, 0.4, 3), 0.5 + 0.42 * bring);
            h.shine(x, y - 18, 20, 0.45, 0);
          }
          ctx.restore();
        },
      });
    },
  },
};
export default delver;
