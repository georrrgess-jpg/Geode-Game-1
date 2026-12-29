/** Blossom Kit: an otter in cherry blossom on an old bough, with a paper lantern at the tip of the tail. */
import { acting, clamp, easeInOut, easeOutBack, easeOutCubic, jolt, play, span, TAU, type Hatch } from '../cast/_hatch';
import { breath, FOLDED, habit, hold } from '../cast/_kit';
import { partsOf } from '../cast/_kitNew';
import type { BuddyModule, SetPart } from '../types';
import * as B from './_boxesC';
import type { BuddySkin } from './types';

type Row = [dx: number, dy: number, turn: number, sx: number, sy: number];
const row = (sx = 1, sy = sx): Row => [0, 0, 0, sx, sy];
const PETALS = ['petalA', 'petalB', 'petalC'] as const;
const petals = PETALS.map(() => row(0));
const LIVE = Object.fromEntries(PETALS.map((n, i) => [n, petals[i]!]));
const UP = -0.3;

const noise = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
/** A petal with its middle at x, y; it turns over as it goes, so its width comes and goes. */
function lay(set: SetPart, i: number, x: number, y: number, turn: number, size: number, rows: readonly Row[] = petals): void {
  const home = B.JOINT[`blossomkit_${PETALS[i]!}`]!;
  rows[i]![3] = size * (0.35 + 0.65 * Math.abs(Math.cos(turn * 1.3 + i)));
  rows[i]![4] = size;
  set(PETALS[i]!, x - home[0], y - home[1], turn);
}
/** Three petals are always on their way down, each in its own time. */
function snowing(t: number, set: SetPart): void {
  for (let i = 0; i < 3; i++) {
    const life = 5.2 + i * 1.3;
    const u = (t / life + i * 0.37) % 1;
    const lap = Math.floor(t / life + i * 0.37);
    const x = -52 + 104 * noise(lap * 3 + i) + 11 * Math.sin(u * 13 + i);
    lay(set, i, x, -112 + 106 * u, u * 9 + i, 0.95 * hold(u, 0.1));
  }
}
/** The brush swings, and the lantern on it hangs a little behind. `wild` 0 to 1. */
function sway(t: number, wild: number, set: SetPart): void {
  const a = (0.045 + 0.09 * wild) * breath(t, 3.4 - 1.6 * wild);
  set('tail', 0, 0, a);
  set('lantern', 0, 0, -a + (0.1 + 0.3 * wild) * breath(t - 0.7, 3.4 - 1.6 * wild));
}

const module: BuddyModule = {
  id: 'blossomkit',
  pack: 'buddy-blossomkit',
  size: 0.9,
  parts: partsOf(B, 'blossomkit', [
    ['aura', null, 'aura'], ['floe', null], ['tail', 'aura'], ['footL', 'aura'], ['footR', 'aura'],
    ['body', 'aura'], ['lantern', 'tail'], ['armL', 'aura'], ['outfit', 'aura', 'outfit'], ['head', 'aura'], ['lids', 'head'], ['grin', 'head'],
    ['armR', 'aura'], ['icicle', 'armR'], ['hand', 'armR'], ...PETALS.map((n) => [n, null] as [string, null]),
  ]),
  poses: {
    idle: { ...LIVE, lids: FOLDED, grin: FOLDED, icicle: [0, 0, UP] },
    blink: { ...LIVE, grin: FOLDED, icicle: [0, 0, UP] },
    windup: {
      ...LIVE, aura: [-10, 0, -0.1], tail: [0, 0, -0.24], lantern: [0, 0, 0.5], footL: [0, 0, -0.25], footR: [0, 0, -0.25],
      head: [-2, 0, 0.1], lids: FOLDED, grin: FOLDED, armR: [0, -2, -0.75], icicle: [0, 0, 0.1], armL: [0, 0, 0.15],
    },
    hit: {
      ...LIVE, aura: [6, 1, 0.09], tail: [0, 0, 0.22], lantern: [0, 0, -0.75], footL: [0, 0, 0.3], footR: [0, 0, 0.35],
      head: [2, 1, 0.08], lids: FOLDED, armR: [-3, -3, 0.1], icicle: [0, 0, 0.8], armL: [0, 0, -0.2],
    },
    cheer: {
      ...LIVE, aura: [0, -4, -0.05], tail: [0, -1, 0.1], lantern: [0, 0, -0.35], footL: [0, -3, 0.3], footR: [0, -3, -0.2],
      head: [0, -2, -0.09], lids: FOLDED, armR: [0, -2, -0.5], icicle: [0, 0, UP + 0.2], armL: [2, -3, 0.75],
    },
  },
  tip: [105, -28],
  live(t, set) {
    const b = breath(t, 2.6);
    set('body', 0, -0.35 * b, 0);
    set('head', 0, 0.7 * b, 0.04 * breath(t - 0.3, 5.2));
    set('footL', 0, 0, 0.1 * breath(t, 1.8));
    set('footR', 0, 0, -0.1 * breath(t - 0.3, 1.8));
    set('armR', 0, 0, 0.03 * b);
    set('armL', 0, -0.4 * b, 0);
    set('icicle', 0, 0, 0.05 * breath(t - 0.4, 2.6));
    snowing(t, set);
    const p = habit(t, 10, 4.8, 0.45);
    if (p < 0) {
      sway(t, 0, set);
      return;
    }
    // the lantern is too good to leave alone: a look, a careful paw, and off it swings; the head goes with it
    const s = p * 4.8;
    const look = hold(p, 0.12);
    const poke = hold(clamp((s - 0.9) / 0.5, 0, 1), 0.45);
    const since = s - 1.15;
    const swing = since > 0 ? Math.exp(-since * 0.75) * Math.sin(since * 6.4) : 0;
    set('armL', -1 * look, -3 * look, 0.35 * look + 0.65 * poke);
    set('lantern', 0, 0, -0.85 * swing);
    set('tail', 0, 0, 0.05 * swing);
    set('head', -3 * look - 2 * swing, -1 * look, -0.13 * look - 0.1 * swing);
    set('footL', 0, 0, 0.25 * swing);
    set('footR', 0, 0, -0.2 * swing);
  },
  trick(t, set) {
    // up in the air with a flick of the brush: the lantern goes once right round, and blossom flies
    const p = clamp(t / 0.8, 0, 1);
    const up = hold(p, 0.28);
    const go = easeInOut(p);
    set('aura', 0, -17 * Math.sin(p * Math.PI), -0.16 * Math.sin(p * TAU));
    set('floe', 0, 2 * jolt(t, 0.66, 0.14, 1), 0.03 * Math.sin(p * TAU));
    set('tail', 0, 0, 0.2 * Math.sin(p * TAU));
    set('lantern', 0, 0, -TAU * go);
    set('head', 0, -1.5 * up, -0.12 * up);
    set('armR', 0, 0, -0.55 * up);
    set('icicle', 0, 0, 0.5 * up * Math.sin(p * TAU * 2));
    set('armL', 0, 0, 0.7 * up);
    set('footL', 0, 0, 0.3 * Math.sin(p * TAU * 3));
    set('footR', 0, 0, 0.3 * Math.sin(p * TAU * 3 + 1));
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI * (0.08 + 0.34 * i) - p * 0.4;
      const r = 30 + 48 * easeOutCubic(p);
      lay(set, i, -4 + Math.cos(a) * r, -52 + Math.sin(a) * r * 0.9 + 14 * p * p, p * 8 + i, 1.7 * hold(p, 0.2));
    }
  },
  hatch: {
    seconds: 5.8,
    assets: ['buddy/blossomkit_bloom', 'buddy/blossomkit_floe', ...PETALS.map((n) => `buddy/blossomkit_${n}`)],
    build(s) {
      const { ctx, w, h: high } = s;
      const k = Math.min(w / 184, (high * 0.94) / 178);
      const half = w / 2 / k + 2;
      const top = -(high * 0.5 + 72 * k) / k - 2;
      const low = (high * 0.5 - 72 * k) / k + 2;
      const FAR = -30;
      const down = (y0: number, y1: number, ...stops: [number, string][]): CanvasGradient => {
        const g = ctx.createLinearGradient(0, y0, 0, y1);
        for (const [at, c] of stops) g.addColorStop(at, c);
        return g;
      };
      const dusk = down(top, FAR, [0, '#171A4E'], [0.45, '#54348C'], [0.8, '#C45C9C'], [1, '#FFB0A4']);
      const pond = down(FAR, low, [0, '#F0909C'], [0.14, '#96509A'], [0.5, '#3C2A74'], [1, '#14123C']);
      const hillA = down(FAR - 38, FAR, [0, '#6A4AA0'], [1, '#B0609C']);
      const hillB = down(FAR - 20, FAR, [0, '#46307E'], [1, '#74418A']);
      const moon = ctx.createRadialGradient(-8, -8, 4, 0, 0, 30);
      moon.addColorStop(0, '#FFFDF0');
      moon.addColorStop(0.8, '#FFEBC4');
      moon.addColorStop(1, '#FFD0B8');
      const paper = down(-7, 7, [0, '#FF9C8C'], [0.55, '#FFF2C0'], [1, '#FFA878']);
      const BEATS = [1.0, 1.4, 1.75] as const;
      const OPEN = 2.15;
      const LAND = 2.95;
      const LIT = 3.35;
      const CALL = 4.45;
      const HOME = -4;
      const X = -13;
      const bloomAt = B.JOINT.blossomkit_bloom!;

      const own = PETALS.map(() => row(0));
      const eyes = row(1, 1);
      const mine = { ...Object.fromEntries(PETALS.map((n, i) => [n, own[i]!])), lids: eyes, floe: row() };
      let at = 0;
      const act = acting(module, (t, set) => {
        const b = breath(t, 2.4);
        const stop = jolt(at, LAND, 0.7, 2.5);
        const light = hold(span(at, LIT - 0.25, LIT + 0.6), 0.35);
        sway(t, 0.25, set);
        set('lantern', 0, 0, 0.5 * stop - 0.5 * jolt(at, LIT, 1.1, 2.5));
        set('tail', 0, 0, 0.16 * stop);
        set('body', 0, -0.35 * b, 0);
        set('head', -3 * light, 0.7 * b - light, 0.12 * stop - 0.14 * light);
        set('armL', 0, 0, 0.75 * light);
        set('footL', 0, 0, 0.12 * b + 0.35 * stop);
        set('footR', 0, 0, -0.12 * b - 0.3 * stop);
        const lift = easeOutBack(span(at, CALL - 0.3, CALL), 1.4);
        set('armR', 0, -2 * lift, -0.35 * lift);
      }, {
        idle: { ...module.poses.idle, ...mine },
        windup: { ...module.poses.cheer, ...mine, aura: [0, 0, 0], floe: FOLDED },
        cheer: { ...module.poses.cheer, ...mine, aura: [0, 0, 0], lids: FOLDED, armR: [0, 0, 0], icicle: [0, 0, UP] },
      });
      const petal = (h: Hatch, i: number, x: number, y: number, turn: number, size: number, alpha: number): void => {
        const n = PETALS[i % 3]!;
        const j = B.JOINT[`blossomkit_${n}`]!;
        h.pic(`buddy/blossomkit_${n}`, x - j[0], y - j[1], turn, size * (0.3 + 0.7 * Math.abs(Math.cos(turn * 1.3 + i))), size, alpha, j[0], j[1]);
      };
      const bloom = (h: Hatch, x: number, y: number, turn: number, sx: number, sy: number, alpha: number): void => {
        h.pic('buddy/blossomkit_bloom', x - bloomAt[0], y - bloomAt[1], turn, sx, sy, alpha, bloomAt[0], bloomAt[1]);
      };
      // cherry trees on both banks: clouds of blossom, worked out once
      const puffs = Array.from({ length: 44 }, (_, i) => {
        const side = i % 2 ? 1 : -1;
        const deep = i < 16 ? 0 : i < 32 ? 1 : 2;
        const out = noise(i) ** 0.8;
        return {
          x: side * (half * (1.02 - (0.62 - 0.1 * deep) * out)), y: top * (0.98 - 0.3 * noise(i + 50)) + 18 * out * -1 + deep * 6 * noise(i + 9),
          r: (13 + 9 * noise(i + 20)) * (1 - 0.45 * out), c: ['#8C3C88', '#D8609C', '#FFA4C4'][deep]!, side,
        };
      });
      /** The string of lanterns over the pond. */
      const string = (u: number): [number, number] => [-half + half * 2 * u, top * 0.8 + 26 * Math.sin(u * Math.PI) + 3];

      return play(s, {
        seconds: 5.8,
        moments: [1.85, 3.4, 5.5],
        glow: '#FFA0C4',
        colours: ['#FFF0F6', '#FF9CBC', '#FFD26A', '#FF6E9C'],
        cues: [
          [0.05, (h) => h.stage.sound('radiantHush')],
          ...BEATS.map((a, i) => [a, (h: Hatch) => {
            h.stage.sound('radiantChime');
            h.stage.buzz(8 + 6 * i);
            h.burst('ring', 1, 0, -44, 0, 0, 34 + 12 * i, 0.5, 1);
          }] as const),
          [OPEN, (h) => {
            h.stage.sound('introImpact');
            h.stage.sound('buddyHatch');
            h.stage.buzz([30, 24, 44]);
            h.burst('ring', 1, 0, -46, 0, 0, 130, 0.7, 0);
            h.burst('spark', 24, 0, -46, 240, 160, 5, 1, 1, 30);
          }],
          [LAND, (h) => {
            h.stage.sound('eggLand');
            h.stage.buzz([24, 20, 20]);
            h.burst('ring', 1, 0, HOME + 4, 0, 0, 96, 0.8, 0);
          }],
          ...[0, 1, 2, 3, 4].map((i) => [LIT + 0.13 * i, (h: Hatch) => (h.stage.sound(i % 2 ? 'tick' : 'cardFlip'), h.burst('spark', 4, ...string(0.12 + 0.19 * i), 50, 40, 3.6, 0.6, 2, 4))] as const),
          [CALL, (h) => {
            h.stage.sound('starLand');
            h.stage.sound('buddyCall');
            h.stage.buzz([30, 30, 30]);
            h.burst('ring', 1, 66, -72, 0, 0, 70, 0.6, 1);
            h.burst('spark', 22, 66, -72, 170, 130, 5, 1.1, 1, 16);
          }],
        ],
        draw(h, t) {
          at = t;
          const was = ctx.globalAlpha;
          const come = easeInOut(span(t, 0, 0.4));
          const boom = t < OPEN ? 0 : 1 - span(t, OPEN, OPEN + 0.5);
          const lit = easeOutCubic(span(t, LIT, LIT + 0.7));
          ctx.globalAlpha = was * come;
          ctx.fillStyle = dusk;
          ctx.fillRect(-half, top, half * 2, FAR - top + 1);
          ctx.fillStyle = pond;
          ctx.fillRect(-half, FAR, half * 2, low - FAR);
          ctx.fillStyle = '#FFF4E8';
          for (let i = 0; i < 26; i++) {
            const q = 0.6 + 0.5 * noise(i + 70);
            ctx.globalAlpha = was * come * (0.25 + 0.6 * Math.abs(Math.sin(t * (0.8 + noise(i)) + i)));
            ctx.fillRect(-half + noise(i + 3) * half * 2, top + noise(i + 40) * (FAR - 60 - top), q, q);
          }
          // the moon behind him, and its road on the water
          ctx.globalAlpha = was;
          const mx = 24;
          const my = -112;
          h.shine(mx, my, 62, 0.3 * come, 0);
          ctx.globalAlpha = was * come;
          ctx.save();
          ctx.translate(mx, my);
          ctx.fillStyle = moon;
          ctx.beginPath();
          ctx.arc(0, 0, 30, 0, TAU);
          ctx.fill();
          ctx.restore();
          for (let j = 0; j < 2; j++) {
            ctx.fillStyle = j ? hillB : hillA;
            ctx.beginPath();
            ctx.moveTo(-half, FAR);
            for (let i = 0; i <= 24; i++) {
              const x = -half + (half * 2 * i) / 24;
              ctx.lineTo(x, FAR - (j ? 9 : 22) - (j ? 6 : 13) * Math.sin(x * (j ? 0.052 : 0.033) + j * 2 + 1.2));
            }
            ctx.lineTo(half, FAR);
            ctx.fill();
          }
          ctx.fillStyle = '#FFF0D0';
          for (let i = 0; i < 11; i++) {
            const y = FAR + 3 + i * i * 0.55 + i * 2;
            const wide = (7 + i * 2.4) * (0.7 + 0.3 * Math.sin(t * 2.2 + i * 1.7));
            ctx.globalAlpha = was * come * (0.5 - 0.035 * i);
            ctx.fillRect(mx - wide + 2 * Math.sin(t * 1.6 + i), y, wide * 2, 0.8 + 0.07 * i);
          }
          // the trees
          ctx.globalAlpha = was * come;
          for (const side of [-1, 1]) {
            ctx.strokeStyle = '#3A1C48';
            ctx.lineCap = 'round';
            ctx.lineWidth = 7;
            ctx.beginPath();
            ctx.moveTo(side * (half + 2), FAR + 8);
            ctx.quadraticCurveTo(side * (half - 8), -80, side * (half * 0.84), top * 0.72);
            ctx.stroke();
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(side * (half - 4), -86);
            ctx.quadraticCurveTo(side * half * 0.8, -110, side * half * 0.52, top * 0.8);
            ctx.stroke();
          }
          for (let i = 0; i < puffs.length; i++) {
            const q = puffs[i]!;
            ctx.fillStyle = q.c;
            ctx.beginPath();
            ctx.arc(q.x + 1.4 * Math.sin(t * 0.9 + i * 0.4), q.y, q.r * (1 + 0.05 * jolt(t, OPEN, 0.6, 2)), 0, TAU);
            ctx.fill();
          }
          // whole flowers on the clouds, so they are cherry trees and not clouds
          for (let i = 0; i < 26; i++) {
            const q = puffs[18 + i]!;
            const a = i * 2.4;
            const r = q.r * (0.25 + 0.6 * noise(i + 33));
            bloom(h, q.x + Math.cos(a) * r + 1.4 * Math.sin(t * 0.9 + (18 + i) * 0.4), q.y + Math.sin(a) * r, a, 0.13 + 0.12 * noise(i + 8), 0.13 + 0.12 * noise(i + 8), come);
          }
          // lanterns on a string, and one after the other they are lit
          ctx.strokeStyle = '#3A1C48';
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          for (let i = 0; i <= 20; i++) ctx.lineTo(...string(i / 20));
          ctx.stroke();
          for (let i = 0; i < 5; i++) {
            const [x, y] = string(0.12 + 0.19 * i);
            const on = easeOutCubic(span(t, LIT + 0.13 * i, LIT + 0.13 * i + 0.3));
            ctx.save();
            ctx.globalAlpha = was * come;
            ctx.translate(x, y);
            ctx.rotate(0.08 * Math.sin(t * 1.7 + i) + 0.14 * jolt(t, OPEN, 1.2, 3));
            ctx.translate(0, 10);
            ctx.fillStyle = '#6A3470';
            ctx.beginPath();
            ctx.ellipse(0, 0, 7, 7.6, 0, 0, TAU);
            ctx.fill();
            ctx.globalAlpha = was * come * on;
            ctx.fillStyle = paper;
            ctx.fill();
            ctx.globalAlpha = was * come;
            ctx.fillStyle = '#4A2030';
            ctx.fillRect(-3.4, -8.6, 6.8, 1.8);
            ctx.fillRect(-3.4, 6.8, 6.8, 1.8);
            ctx.restore();
            h.shine(x, y + 10, 25, 0.34 * on, 2);
          }
          ctx.globalAlpha = was;

          // rings on the water where the bough lies
          ctx.strokeStyle = '#FFDCE8';
          ctx.lineWidth = 0.7;
          for (let i = 0; i < 3; i++) {
            const u = (t * 0.4 + i / 3) % 1;
            ctx.globalAlpha = was * come * 0.5 * (1 - u);
            ctx.beginPath();
            ctx.ellipse(0, HOME + 3, 58 + 34 * u, 7 + 7 * u, 0, 0, TAU);
            ctx.stroke();
          }
          ctx.globalAlpha = was;
          s.light(0.26 * boom * boom);
          const bob = 0.8 * Math.sin(t * 1.5) + 4 * jolt(t, LAND, 0.8, 2);
          h.pic('buddy/blossomkit_floe', X, HOME + bob, 0, 1, 1, come);

          // one bud on the bough, with somebody asleep in it
          if (t < OPEN + 0.5) {
            let beat = 0;
            for (const a of BEATS) if (t > a) beat = Math.max(beat, 1 - (t - a) / 0.34);
            const grown = BEATS.reduce((n, a) => n + 0.17 * easeOutBack(span(t, a, a + 0.3), 2), 0.36) * easeOutBack(span(t, 0.25, 0.7), 1.4);
            const burst = easeOutCubic(span(t, OPEN - 0.06, OPEN + 0.3));
            const size = grown + 0.05 * beat + 1.4 * burst;
            const gone = 1 - span(t, OPEN + 0.08, OPEN + 0.42);
            const y = -14 - 34 * Math.min(1, grown);
            h.shine(0, y, 60 + 30 * beat, (0.35 + 0.5 * beat) * gone, 0);
            // two flowers one behind the other make it full
            bloom(h, 0, y, 0.63 + 0.08 * t + burst, size * 1.12, size * 1.12, 0.85 * gone);
            bloom(h, 0, y, -0.05 * t - 0.8 * burst + 0.03 * beat * Math.sin(t * 46), size, size, gone);
          }
          if (t > OPEN) {
            const u = clamp((t - OPEN) / (LAND - OPEN), 0, 1);
            const size = 0.35 + 0.67 * easeOutCubic(u);
            const y = HOME + bob - 46 * (1 - u) - 150 * u * (1 - u);
            const spin = u < 1 ? -TAU * (1 - easeOutCubic(u)) : 0;
            const open = easeOutBack(span(t, LAND + 0.12, LAND + 0.28), 1.1);
            eyes[4] = 1 - open;
            const cheer = span(t, CALL - 0.02, CALL + 0.16) * (1 - span(t, 5.15, 5.4));
            h.shine(0, y - 42, 104, 0.16 + 0.5 * boom + 0.05 * lit, 0);
            if (u < 1) {
              // he tumbles once head over heels, about his middle
              const c = Math.cos(spin);
              const q = Math.sin(spin);
              h.buddy(act, X * u - q * 36 * size, y - 36 * size + c * 36 * size, 'windup', 'idle', 1, t, size, spin);
            } else if (cheer > 0) h.buddy(act, X, y - 3 * Math.sin(cheer * Math.PI), 'cheer', 'idle', cheer, t, size);
            else h.buddy(act, X, y, 'idle', 'windup', span(t, LAND, LAND + 0.2), t, size);
          }
          // the storm of blossom, and after it the quiet fall that never ends
          if (t > OPEN && t < OPEN + 1.7) {
            const u = (t - OPEN) / 1.7;
            for (let i = 0; i < 30; i++) {
              const a = (i / 30) * TAU + u * 2.6;
              const r = (24 + 120 * easeOutCubic(u)) * (0.55 + 0.6 * noise(i + 5));
              petal(h, i, Math.cos(a) * r, -50 + Math.sin(a) * r * 0.85 + 34 * u * u, u * 12 + i, 0.7 + 0.8 * noise(i), 1 - span(u, 0.65, 1));
            }
          }
          const fall = Math.max(0.4 * come, span(t, LAND, LAND + 0.8));
          const tall = low - top;
          for (let i = 0; i < 18; i++) {
            const y = top + ((noise(i + 60) * tall + t * (13 + 12 * noise(i))) % tall);
            petal(h, i, -half + noise(i + 90) * half * 2 + 9 * Math.sin(t * 1.1 + i), y, t * (0.8 + noise(i)) + i, 0.45 + 0.5 * noise(i + 30), fall * 0.9);
          }
        },
      });
    },
  },
};

const blossomkit: BuddySkin = {
  id: 'blossomkit',
  buddy: 'frostkit',
  name: 'Blossom Kit',
  blurb: 'Where this tail has swept, it is spring for a while.',
  rarity: 'EPIC',
  module,
  strike(ctx, x, y, age, r) {
    const p = clamp(age / 0.66, 0, 1);
    if (p >= 1) return;
    // a cherry blossom opens on the stone, and its petals let go and whirl off
    const was = ctx.globalAlpha;
    const fade = 1 - p ** 3;
    const grow = easeOutBack(clamp(p / 0.32, 0, 1), 1.8);
    const off = easeOutCubic(clamp((p - 0.3) / 0.7, 0, 1));
    ctx.save();
    ctx.translate(x, y);
    for (let ring = 1; ring >= 0; ring--) {
      const size = r * (ring ? 0.36 : 0.27) * grow;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU + ring * 0.63 - 1.57 + off * (ring ? 1.1 : -0.7);
        ctx.save();
        ctx.globalAlpha = was * fade;
        ctx.rotate(a);
        ctx.translate(size * 0.12 + r * (ring ? 0.5 : 0.36) * off, 0);
        ctx.rotate(off * 2.4);
        ctx.scale(1, 1 - 0.5 * Math.abs(Math.sin(off * 5 + i)));
        for (let pass = 0; pass < 2; pass++) {
          const e = pass ? 0 : r * 0.022;
          ctx.fillStyle = pass ? (ring ? '#FF86B0' : '#FFD0E0') : '#A82A64';
          ctx.beginPath();
          ctx.moveTo(-e, 0);
          ctx.bezierCurveTo(size * 0.2, -size * 0.62 - e, size * 0.9, -size * 0.56 - e, size + e, -size * 0.14);
          ctx.lineTo(size * 0.86 + e, 0);
          ctx.lineTo(size + e, size * 0.14);
          ctx.bezierCurveTo(size * 0.9, size * 0.56 + e, size * 0.2, size * 0.62 + e, -e, 0);
          ctx.fill();
        }
        ctx.restore();
      }
    }
    // the gold in its middle flies as pollen
    ctx.globalAlpha = was * fade;
    ctx.fillStyle = '#FFD84A';
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4;
      const q = r * (0.05 + (0.18 + 0.5 * noise(i)) * off) * grow;
      const dot = r * 0.03 * (1 - 0.5 * off);
      ctx.moveTo(Math.cos(a) * q + dot, Math.sin(a) * q);
      ctx.arc(Math.cos(a) * q, Math.sin(a) * q, dot, 0, TAU);
    }
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = was;
  },
  debut: module.hatch,
};
export default blossomkit;
