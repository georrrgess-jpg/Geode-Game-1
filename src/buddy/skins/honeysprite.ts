/** The Honey Queen (Sprite): wings of amber glass set in gold, a gown of comb that never stops dripping, and a bee that goes round her. */
import * as B from './_boxesE';
import { acting, clamp, easeInOut, easeOutBack, easeOutCubic, play, span, TAU, type Hatch } from '../cast/_hatch';
import { breath, FOLDED, HALF, habit, hold, smooth, type BuddyModule, type SetPart } from '../cast/_kit';
import { partsOf } from '../cast/_kitNew';
import { lerp, type Ctx } from '../../render/fxMath';
import { framed, row, set5, size, type Row } from './_showA';
import type { BuddySkin } from './types';

const beeA = row();
const beeB = row(0);
const halo = row(0);
const eyes = row(1, 0);
const own = { beeA, beeB, halo, lids: eyes };
const [AX, AY] = B.JOINT['honeysprite_beeA']!;
const [BX, BY] = B.JOINT['honeysprite_beeB']!;

/** Round her: to the right before her gown, back to the left behind her wings. */
function round(a: number, wide: number, high: number, t: number, set: SetPart): void {
  const front = Math.sin(a) >= 0;
  const turn = Math.min(1, 0.25 + 1.6 * Math.abs(Math.sin(a)));
  const near = 0.94 + 0.16 * Math.sin(a);
  const x = -Math.cos(a) * wide;
  const y = -58 + Math.sin(a) * high + 3 * Math.sin(t * 5.1);
  size(beeA, front ? near * turn : 0, front ? near * (1 + 0.05 * Math.sin(t * 58)) : 0);
  size(beeB, front ? 0 : near * turn, front ? 0 : near * (1 + 0.05 * Math.sin(t * 58)));
  if (front) set('beeA', x - AX, y - AY, 0.16 * Math.sin(t * 5.1 + 1));
  else set('beeB', x - BX, y - BY, -0.16 * Math.sin(t * 5.1 + 1));
}

/** Two slow beats and a shiver, as bees have it: the lower pair follows. */
function beat(t: number, set: SetPart, far: number, fast: number): void {
  const up = Math.sin(t * fast) * far;
  const low = Math.sin(t * fast - 1.1) * far * 0.8;
  set('wingA', 0, 0, up);
  set('wingB', 0, 0, -up);
  set('wingC', 0, 0, -low);
  set('wingD', 0, 0, low);
}

const WINGS = ['wingA', 'wingB', 'wingC', 'wingD'] as const;
const FOLD: readonly Row[] = [[6, 4, 0.8, 0.6, 0.78], [-6, 4, -0.8, 0.6, 0.78], [6, -2, -0.66, 0.58, 0.72], [-6, -2, 0.66, 0.58, 0.72]];

const queen: BuddyModule = {
  id: 'honeysprite',
  pack: 'buddy-honeysprite',
  size: 1,
  parts: partsOf(B, 'honeysprite', [
    ['aura', null, 'aura'], ['halo', 'aura', 'effect'], ['beeB', null],
    ['wingC', 'aura'], ['wingD', 'aura'], ['wingA', 'aura'], ['wingB', 'aura'], ['outfit', 'aura', 'outfit'], ['armL', 'aura'], ['body', 'aura'],
    ['head', 'aura'], ['lids', 'head'], ['grin', 'head'], ['armR', 'aura'], ['needle', 'armR'], ['hand', 'armR'], ['beeA', null],
  ]),
  poses: {
    idle: { ...own, grin: FOLDED },
    blink: { ...own, lids: [0, 0, 0], grin: FOLDED },
    windup: {
      ...own, aura: [-7, -4, -0.14], lids: HALF, grin: FOLDED, wingA: [0, 0, 0.3], wingB: [0, 0, -0.3], wingC: [0, 0, -0.25], wingD: [0, 0, 0.25],
      armR: [0, 0, -1], needle: [0, 0, -0.2], head: [0, 0, 0.08],
    },
    hit: {
      ...own, aura: [1, 2, 0.12], lids: FOLDED, wingA: [0, 0, -0.35], wingB: [0, 0, 0.2], wingC: [0, 0, 0.3], wingD: [0, 0, -0.2],
      armR: [0, 0, -0.9], needle: [0, 0, 2.14], armL: [0, 0, 0.5],
    },
    cheer: { ...own, aura: [0, -9, 0], wingA: [0, 0, 0.12], wingB: [0, 0, -0.12], armL: [0, 0, 2.2], armR: [0, 0, -0.75], needle: [0, 0, 0.3], head: [0, -1, -0.07] },
  },
  tip: [73, -28],
  live(t, set) {
    set('aura', 1.6 * breath(t, 5.6), 3 * breath(t, 2.8), 0.022 * breath(t, 5.6));
    // every few beats her wings hum
    const hum = hold(clamp(((t % 4.6) - 3.5) / 0.9, 0, 1), 0.3);
    beat(t, set, 0.08, 3.3);
    if (hum > 0) {
      const z = 0.045 * hum * Math.sin(t * 52);
      set('wingA', 0, 0, z);
      set('wingB', 0, 0, -z);
      set('wingC', 0, 0, -z);
      set('wingD', 0, 0, z);
    }
    set('head', 0, 0.5 * breath(t, 2.8), 0.03 * breath(t, 5.6));
    set('body', 0, 0, 0.035 * Math.sin(t * 2.2 - 0.9));
    set('armL', 0, 0, 0.12 * breath(t, 2.8));
    size(halo, 0);
    size(eyes, 1, 0);
    round(t * 1.45, 56, 27, t, set);
    // now and then she tastes what is on her dipper, and it is good
    const p = habit(t, 11, 3.5);
    if (p < 0) return;
    const near = hold(p, 0.2);
    set('armR', -5 * near, -3 * near, -0.56 * near);
    set('needle', 0, 0, -0.36 * near + 0.05 * near * Math.sin(p * 30));
    set('head', 2.4 * near, 1.5 * near, 0.13 * near + 0.04 * near * Math.sin(p * 22));
    eyes[4] = hold(clamp((p - 0.2) / 0.62, 0, 1), 0.12);
  },
  trick(t, set) {
    // a turn of the dipper, the comb lights up behind her, and the bee flies three rounds in one
    const p = clamp(t / 0.8, 0, 1);
    const wind = smooth(p / 0.22) * (1 - smooth((p - 0.22) / 0.14));
    const go = clamp((p - 0.24) / 0.76, 0, 1);
    const arc = Math.sin(go * Math.PI);
    set('aura', 0, 5 * wind - 12 * arc, 0.1 * wind - 0.1 * arc);
    WINGS.forEach((w, i) => set(w, 0, 0, FOLD[i]![2] * 0.5 * wind + (i % 2 ? -1 : 1) * 0.08 * arc * Math.sin(t * 70)));
    set('armR', 0, -2 * arc, 0.4 * wind - 0.8 * arc);
    set('needle', 0, 0, 0.3 * wind - TAU * easeInOut(go));
    set('armL', 0, 0, -0.4 * wind + 1.7 * arc);
    set('head', 0, 0, 0.1 * wind - 0.08 * arc);
    size(halo, go > 0 ? (0.4 + 0.72 * easeOutBack(clamp(go / 0.5, 0, 1), 1.5)) * (1 - smooth((go - 0.86) / 0.14)) : 0);
    set('halo', 0, 0, 0.35 * go);
    round(t * 1.45 + TAU * 3 * easeInOut(p), 58 + 8 * arc, 30, t, set);
    eyes[4] = 0.5 * wind;
  },
  hatch: {
    seconds: 6.2,
    assets: ['buddy/honeysprite_xcell', 'buddy/honeysprite_xlid', 'buddy/honeysprite_halo', 'buddy/honeysprite_beeA', 'buddy/honeysprite_beeB'],
    build(s) {
      const { ctx } = s;
      const k = Math.min(s.w / 184, (s.h * 0.94) / 178);
      // a little more than the screen: the scene may shake
      const half = s.w / 2 / k + 8;
      const top = -(s.h * 0.5 + 72 * k) / k - 8;
      const low = (s.h * 0.5 - 72 * k) / k + 8;
      const HEART = -58;
      // night in the hive: plum and wine, so that gold is the brightest thing there is
      const hive = ctx.createLinearGradient(0, top, 0, low);
      hive.addColorStop(0, '#1A0A34');
      hive.addColorStop(0.5, '#4A143E');
      hive.addColorStop(1, '#1C0620');
      const warm = ctx.createRadialGradient(0, HEART, 8, 0, HEART, 190);
      warm.addColorStop(0, 'rgba(255,176,60,0.75)');
      warm.addColorStop(0.35, 'rgba(226,96,40,0.42)');
      warm.addColorStop(1, 'rgba(120,20,60,0)');
      // the comb on the wall, in rounds from the middle: each round is one path
      const R = 17;
      const ROUNDS = 12;
      const comb = Array.from({ length: ROUNDS }, () => new Path2D());
      const reach = Math.ceil((Math.max(half, -top, low) + 90) / R / 1.5);
      for (let q = -reach; q <= reach; q++) {
        for (let c = -reach; c <= reach; c++) {
          const x = (c + (Math.abs(q) % 2) / 2) * R * Math.sqrt(3);
          const y = HEART + q * R * 1.5;
          if (Math.abs(x) > half + R || y < top - R || y > low + R) continue;
          const path = comb[Math.min(ROUNDS - 1, Math.floor(Math.hypot(x, y - HEART) / 26))]!;
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * TAU + TAU / 12;
            if (i) path.lineTo(x + Math.cos(a) * R * 0.9, y + Math.sin(a) * R * 0.9);
            else path.moveTo(x + Math.cos(a) * R * 0.9, y + Math.sin(a) * R * 0.9);
          }
          path.closePath();
        }
      }
      const FALL = 0.86;
      const KNOCK = [1.5, 1.86, 2.2] as const;
      const OPEN = 2.62;
      const WIDE = 3.66;
      const CALL = 4.62;
      const centre = ([x, y, w, d]: readonly number[]): [number, number] => [x! + w! / 2, y! + d! / 2];
      const [CX, CY] = centre(B.BOX['honeysprite_xcell']!);
      const [LX, LY] = centre(B.BOX['honeysprite_xlid']!);

      const wings = WINGS.map(() => row());
      const lids = row(1, 1);
      const grin = row(1, 0);
      const none = row(0);
      const held = { ...own, beeA: none, beeB: none, lids, grin };
      const folded = Object.fromEntries(WINGS.map((w, i) => [w, wings[i]!]));
      let at = 0;
      const act = acting(queen, (t, set) => {
        size(halo, 0);
        const hum = span(at, WIDE + 0.1, WIDE + 0.3) * (1 - span(at, WIDE + 0.7, WIDE + 1));
        beat(t, set, 0.06 + 0.12 * hold(span(at, CALL - 0.1, CALL + 1), 0.2) + 0.03 * hum, hum > 0 ? 40 : 3.4);
        set('body', 0, 0, 0.05 * Math.sin(t * 2.4));
        const shy = 1 - easeInOut(span(at, 3.5, 4.2));
        set('head', 0, 4 * shy, 0.12 * shy + 0.03 * Math.sin(t * 2.1));
        set('armL', 3 * shy, 0, -0.7 * shy);
        set('armR', 0, 0, 0.75 * shy);
        const spin = span(at, CALL - 0.3, CALL + 0.24);
        set('needle', 0, 0, spin < 1 ? -TAU * easeInOut(spin) : 0);
      }, {
        idle: { ...held, ...folded },
        blink: { ...held, ...folded, lids: [0, 0, 0] },
        cheer: { ...queen.poses.cheer, ...held, ...folded },
      });

      /** Her court: they come in from all sides, knock, and end as a crown that turns about her. */
      function court(h: Hatch, t: number, front: boolean, cy: number): void {
        const come = easeOutCubic(span(t, 0.95, 1.7));
        if (come <= 0) return;
        for (let i = 0; i < 6; i++) {
          const a = t * 1.25 + (i / 6) * TAU;
          const deep = Math.sin(a);
          if (deep > 0 !== front) continue;
          const out = easeInOut(span(t, OPEN, WIDE));
          const wide = lerp(52, 74, out) + (1 - come) * half * 1.6;
          const x = -Math.cos(a) * wide;
          const y = cy + deep * lerp(16, 24, out) + 4 * Math.sin(t * 4 + i * 2) + (i % 2 ? -7 : 7) - (1 - come) * 40;
          const big = (0.62 + 0.12 * deep) * Math.min(1, come * 3);
          const flat = Math.min(1, 0.3 + 1.6 * Math.abs(deep));
          const wing = 1 + 0.06 * Math.sin(t * 58 + i);
          if (front) h.pic('buddy/honeysprite_beeA', x - AX, y - AY, 0.14 * Math.sin(t * 4 + i), big * flat, big * wing, 1, AX, AY);
          else h.pic('buddy/honeysprite_beeB', x - BX, y - BY, -0.14 * Math.sin(t * 4 + i), big * flat, big * wing, 1, BX, BY);
        }
      }

      return play(s, {
        seconds: 6.2,
        moments: [1.4, 2.5, 5.6],
        glow: '#FFB63A',
        colours: ['#FFD060', '#FFF4C8', '#FF9A1E', '#FF6A2A'],
        cues: [
          [0.02, (h) => h.stage.sound('radiantHush')],
          [FALL, (h) => {
            h.stage.sound('eggLand');
            h.stage.buzz(16);
            h.burst('spark', 12, 0, HEART, 110, 60, 5, 0.8, 0, 10);
            h.burst('ring', 1, 0, HEART, 0, 0, 50, 0.6, 0);
          }],
          [1.0, (h) => h.stage.sound('introRise')],
          ...KNOCK.map((when, i) => [when, (h: Hatch) => {
            h.stage.sound('chestShake');
            h.stage.buzz(10 + i * 8);
            h.burst('chip', 5 + i * 2, 0, HEART, 90, 60, 3, 0.7, 1, 30);
            h.burst('ring', 1, 0, HEART, 0, 0, 40 + i * 8, 0.4, 0);
          }] as const),
          [OPEN, (h) => {
            h.stage.sound('buddyHatch');
            h.stage.buzz([20, 30, 40]);
            h.stage.light(0.28);
            h.burst('spark', 26, 0, HEART, 170, 90, 5, 1, 0, 40);
          }],
          [WIDE, (h) => (h.stage.sound('introSweep'), h.stage.buzz(14), h.burst('spark', 14, 0, -72, 170, 60, 5, 0.9, 0, 110))],
          [CALL, (h) => {
            h.stage.sound('buddyCall');
            h.stage.sound('radiantChime');
            h.stage.buzz([30, 30, 60]);
            h.stage.light(0.26);
            h.burst('spark', 38, 0, -58, 200, 140, 6, 1.2, 0, 120);
            h.burst('ring', 1, 0, -58, 0, 0, 84, 0.9, 0);
          }],
        ],
        draw: framed(s, { from: 3.3, to: 4.5, zoom: 1.28, tall: 140 }, (h, t) => {
          at = t;
          const was = ctx.globalAlpha;
          const dark = easeInOut(span(t, 0, 0.4));
          ctx.globalAlpha = was * dark;
          ctx.fillStyle = hive;
          ctx.fillRect(-half, top, half * 2, low - top);
          const lit = 0.3 * span(t, FALL, 1.3) + 0.5 * span(t, OPEN - 0.1, OPEN + 0.3) - 0.8 * easeInOut(span(t, 3, WIDE + 0.5));
          if (lit > 0) {
            ctx.globalAlpha = was * lit;
            ctx.fillStyle = warm;
            ctx.fillRect(-half, top, half * 2, low - top);
          }
          // a wave of light runs through the comb at each great moment
          ctx.lineWidth = 1.5;
          for (let i = 0; i < ROUNDS; i++) {
            const wave = hold(span(t, FALL + i * 0.07, FALL + 0.42 + i * 0.07), 0.3) + hold(span(t, OPEN + i * 0.05, OPEN + 0.42 + i * 0.05), 0.3) + 0.6 * hold(span(t, CALL + i * 0.055, CALL + 0.4 + i * 0.055), 0.3);
            if (wave > 0) {
              ctx.globalAlpha = was * dark * 0.45 * wave;
              ctx.fillStyle = i % 2 ? '#E8782A' : '#FFA83A';
              ctx.fill(comb[i]!);
            }
            ctx.globalAlpha = was * dark * Math.min(1, 0.26 + 0.035 * i + 0.5 * wave);
            ctx.strokeStyle = wave > 0.2 ? '#FFD88A' : '#C46A3A';
            ctx.stroke(comb[i]!);
          }
          ctx.globalAlpha = was;

          // a thread of honey, and the drop at its end
          const fall = span(t, 0.2, FALL);
          if (fall > 0 && t < FALL + 0.4) {
            const y = lerp(top, HEART, fall * fall);
            const thin = 1 - span(t, FALL, FALL + 0.4);
            ctx.strokeStyle = '#FFB428';
            ctx.lineWidth = 2.6 * thin;
            ctx.beginPath();
            ctx.moveTo(0, top);
            ctx.lineTo(0, y);
            ctx.stroke();
            if (fall < 1) {
              h.shine(0, y, 26, 0.8, 0);
              ctx.fillStyle = '#FFC23E';
              ctx.beginPath();
              ctx.moveTo(0, y - 20);
              ctx.bezierCurveTo(3, y - 8, 8.5, y - 4, 8.5, y + 3);
              ctx.arc(0, y + 3, 8.5, 0, Math.PI);
              ctx.bezierCurveTo(-8.5, y - 4, -3, y - 8, 0, y - 20);
              ctx.fill();
              ctx.fillStyle = '#FFF6D0';
              ctx.beginPath();
              ctx.ellipse(-3, y + 1, 1.6, 3, 0.3, 0, TAU);
              ctx.fill();
            }
          }

          const mid = lerp(HEART, HEART - 4, easeInOut(span(t, OPEN, WIDE)));
          court(h, t, false, mid);
          const glory = easeOutBack(span(t, CALL - 0.05, CALL + 0.42), 1.5);
          if (glory > 0) {
            h.shine(0, HEART, 92, 0.4 * Math.min(1, glory), 0);
            h.pic('buddy/honeysprite_halo', 0, -6, t * 0.1, 1.5 * glory, undefined, Math.min(1, glory) * 0.85, 0, -52);
          }
          // the royal cell
          const cell = easeOutBack(span(t, FALL, FALL + 0.36), 1.9);
          const gone = easeInOut(span(t, OPEN + 0.5, WIDE + 0.1));
          const knock = KNOCK.reduce((n, w) => n + hold(span(t, w, w + 0.26), 0.2), 0);
          const shake = Math.sin(t * 64) * 0.045 * knock;
          if (cell > 0 && gone < 1) {
            const big = cell * (1.12 + 0.05 * knock + 1.3 * gone);
            h.shine(0, HEART, 74 * cell, (0.35 + 0.4 * knock) * (1 - gone), 0);
            h.pic('buddy/honeysprite_xcell', -CX, HEART - CY, shake + 0.3 * gone, big, undefined, 1 - gone, CX, CY);
          }
          if (t > OPEN) {
            const up = easeOutCubic(span(t, OPEN, 3.5));
            for (let i = 0; i < 4; i++) {
              const f = FOLD[i]!;
              const o = easeOutBack(span(t, WIDE - 0.1 + (i >> 1) * 0.12, WIDE + 0.3 + (i >> 1) * 0.12), 2);
              set5(wings[i]!, lerp(f[0], 0, o), lerp(f[1], 0, o), lerp(f[2], 0, o), lerp(f[3], 1, o), lerp(f[4], 1, o));
            }
            lids[4] = 1 - easeInOut(span(t, 4.04, 4.22)) + hold(span(t, 5.62, 5.78), 0.4);
            grin[4] = easeOutBack(span(t, CALL, CALL + 0.12));
            const cheer = span(t, CALL - 0.14, CALL + 0.06) * (1 - easeInOut(span(t, 5.5, 5.85)));
            const y = -6 - 10 * Math.sin(span(t, OPEN, 4) * Math.PI) - 11 * Math.sin(span(t, CALL - 0.1, CALL + 0.7) * Math.PI) + 2.2 * Math.sin(t * 2.2);
            const big = 0.4 + 0.6 * up;
            ctx.globalAlpha = was * span(t, OPEN, OPEN + 0.14);
            h.buddy(act, 0, HEART * (1 - big) * 0.9 + y, cheer > 0 ? 'cheer' : 'idle', 'idle', cheer > 0 ? cheer : 1, t, big);
            ctx.globalAlpha = was;
            // light runs along the glass of her wings
            for (let i = 0; i < 4; i++) {
              const u = span(t, WIDE + 0.2 + i * 0.12, WIDE + 0.75 + i * 0.12);
              if (u > 0 && u < 1) h.shine((i % 2 ? 1 : -1) * (8 + 44 * u), y + (i < 2 ? -50 - 42 * u : -38 + 24 * u), 20, Math.sin(u * Math.PI), 1);
            }
          }
          // the lid holds until the third knock, then it is off
          const off = span(t, OPEN, OPEN + 0.7);
          if (cell > 0 && off < 1) {
            h.pic('buddy/honeysprite_xlid', -LX - 70 * off, HEART - LY - 90 * off + 210 * off * off, shake - 4 * off, cell * (1.12 + 0.05 * knock + 0.5 * off), undefined, 1 - span(off, 0.7, 1), LX, LY);
            // light through the seam
            if (off <= 0) for (let i = 0; i < 6; i++) h.shine(Math.sin((i / 6) * TAU) * 33, HEART - Math.cos((i / 6) * TAU) * 33, 15, 0.8 * knock + 0.3 * span(t, 2.1, OPEN), 1);
          }
          court(h, t, true, mid);
          // motes of pollen
          for (let i = 0; i < 16; i++) {
            const x = (((i * 0.618 + 0.02 * t * (1 + (i % 3))) % 1) * 2 - 1) * half;
            const y = low - ((i * 0.377 + 0.035 * t * (1 + (i % 2))) % 1) * (low - top);
            h.shine(x, y, 2.4 + (i % 4), dark * (0.35 + 0.4 * Math.sin(t * 2.3 + i * 1.9)), i % 3 ? 0 : 1);
          }
        }),
      });
    },
  },
};

function hex(ctx: Ctx, x: number, y: number, r: number, turn: number): void {
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + turn;
    if (i) ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    else ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath();
}

/** A comb grows out of the blow, cell by cell, breaks apart, and honey flies from it in drops. */
function strike(ctx: Ctx, x: number, y: number, age: number, r: number): void {
  const p = clamp(age / 0.66, 0, 1);
  if (p >= 1) return;
  const out = easeOutCubic(p);
  const apart = smooth((p - 0.36) / 0.64);
  ctx.save();
  ctx.lineJoin = 'round';
  const R = r * 0.27;
  ctx.globalAlpha = 1 - smooth((p - 0.5) / 0.5);
  for (let i = 0; i < 13; i++) {
    const ring = i === 0 ? 0 : i < 7 ? 1 : 2;
    const a = ring === 2 ? ((i - 7) / 6) * TAU : ((i - 1) / 6) * TAU + TAU / 12;
    const far = ring === 0 ? 0 : ring === 1 ? R * 1.74 : R * 3.02;
    const grow = easeOutBack(clamp((p - ring * 0.07 - (i % 3) * 0.015) / 0.24, 0, 1), 2);
    if (grow <= 0) continue;
    const q = far * (1 + 0.42 * apart);
    const [hx, hy] = [x + Math.cos(a) * q, y + Math.sin(a) * q + r * 0.16 * apart * apart * ring];
    const big = R * 0.94 * grow * (1 - 0.6 * apart);
    ctx.beginPath();
    hex(ctx, hx, hy, big, TAU / 12 + apart * (i % 2 ? 1.4 : -1.4));
    ctx.fillStyle = ring === 0 ? '#FFF0B0' : ring === 1 ? '#FFC23A' : '#F08A14';
    ctx.fill();
    ctx.strokeStyle = '#7A3204';
    ctx.lineWidth = r * 0.05;
    ctx.stroke();
    ctx.strokeStyle = '#FFE08A';
    ctx.lineWidth = r * 0.022;
    ctx.stroke();
  }
  // drops
  ctx.globalAlpha = 1 - smooth((p - 0.66) / 0.34);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + 0.3;
    const far = r * (0.35 + (0.75 + 0.12 * (i % 3)) * out);
    const [dx, dy] = [x + Math.cos(a) * far, y + Math.sin(a) * far * 0.9 + r * 0.55 * p * p];
    const big = r * (0.05 + 0.018 * (i % 3)) * (1 - 0.4 * p);
    ctx.fillStyle = '#8A3C04';
    ctx.beginPath();
    ctx.arc(dx, dy, big * 1.3, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#FFB728';
    ctx.beginPath();
    ctx.arc(dx, dy, big, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#FFF6D0';
    ctx.beginPath();
    ctx.arc(dx - big * 0.3, dy - big * 0.35, big * 0.3, 0, TAU);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.8 * (1 - p) ** 2;
  ctx.strokeStyle = '#FFD070';
  ctx.lineWidth = r * 0.08 * (1 - p);
  ctx.beginPath();
  hex(ctx, x, y, r * (0.4 + 0.9 * out), TAU / 12);
  ctx.stroke();
  ctx.restore();
}

const honeysprite: BuddySkin = {
  id: 'honeysprite',
  buddy: 'sprite',
  name: 'The Honey Queen',
  blurb: 'Her gown is never dry, and her bee is never far.',
  rarity: 'LEGENDARY',
  module: queen,
  strike,
  debut: queen.hatch,
};
export default honeysprite;
