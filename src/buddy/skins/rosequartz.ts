/** The Rose Queen (Sprite): grown, not born. Wings of cut rose quartz, a gown of petals, and petals that turn to light. */
import * as B from './_boxesA';
import { acting, clamp, easeInOut, easeOutBack, easeOutCubic, play, span, TAU, type Hatch } from '../cast/_hatch';
import { breath, FOLDED, HALF, habit, hold, smooth, type BuddyModule, type SetPart } from '../cast/_kit';
import { partsOf } from '../cast/_kitNew';
import { lerp, type Ctx } from '../../render/fxMath';
import { framed, row, set5, size, starPath, type Row } from './_showA';
import type { BuddySkin } from './types';

const petalA = row();
const petalB = row();
const petalC = row();
const glint = row(0);
const halo = row(0);
const eyes = row(1, 0);
const own = { petalA, petalB, petalC, glint, halo, lids: eyes };
const LEAVES = [petalA, petalB, petalC] as const;
const NAMES = ['petalA', 'petalB', 'petalC'] as const;
/** Where the three lie in their pictures. */
const REST = NAMES.map((n) => B.JOINT[`rosequartz_${n}`]!);

/** Slow and wide, like a butterfly that has nowhere to be: the lower pair follows. */
function beat(t: number, set: SetPart, far: number, fast: number): void {
  const up = Math.sin(t * fast) * far;
  const low = Math.sin(t * fast - 1.1) * far * 0.8;
  set('wingA', 0, 0, up);
  set('wingB', 0, 0, -up);
  set('wingC', 0, 0, -low);
  set('wingD', 0, 0, low);
}

/** Wings laid over one another like a bud. */
const WINGS = ['wingA', 'wingB', 'wingC', 'wingD'] as const;
const FOLD: readonly Row[] = [[6, 4, 0.8, 0.6, 0.78], [-6, 4, -0.8, 0.6, 0.78], [6, -2, -0.66, 0.58, 0.72], [-6, -2, 0.66, 0.58, 0.72]];

const queen: BuddyModule = {
  id: 'rosequartz',
  pack: 'buddy-rosequartz',
  size: 1,
  parts: partsOf(B, 'rosequartz', [
    ['aura', null, 'aura'], ['halo', 'aura', 'effect'],
    ['wingC', 'aura'], ['wingD', 'aura'], ['wingA', 'aura'], ['wingB', 'aura'], ['outfit', 'aura', 'outfit'], ['armL', 'aura'], ['body', 'aura'],
    ['head', 'aura'], ['lids', 'head'], ['grin', 'head'], ['armR', 'aura'], ['needle', 'armR'], ['hand', 'armR'],
    ['petalA', null], ['petalB', null], ['petalC', null], ['glint', null],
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
    set('aura', 1.8 * breath(t, 6.1), 3.2 * breath(t, 3.0), 0.025 * breath(t, 6.1));
    beat(t, set, 0.085, 3.1);
    set('head', 0, 0.5 * breath(t, 3.0), 0.03 * breath(t, 6.1));
    set('body', 0, 0, 0.03 * Math.sin(t * 2.1 - 0.9));
    set('armL', 0, 0, 0.12 * breath(t, 3.0));
    size(halo, 0);
    size(glint, 0);
    size(eyes, 1, 0);
    // petals sink round her, rocking; each ends as a point of light and begins again above
    for (let i = 0; i < 3; i++) {
      const u = (t / 5.4 + i / 3) % 1;
      const x = [-40, 42, -28][i]! + 9 * Math.sin(u * 9 + i * 2);
      const y = -96 + 84 * u;
      size(LEAVES[i]!, smooth(u / 0.12) * (1 - smooth((u - 0.86) / 0.1)));
      set(NAMES[i]!, x - REST[i]![0], y - REST[i]![1], Math.sin(u * 9 + i * 2 + 1.2) * 0.9 + u * 2);
      if (u > 0.88) {
        const k = (u - 0.88) / 0.12;
        size(glint, 1.1 * Math.sin(k * Math.PI));
        set('glint', x, y + 52, k * 0.8);
      }
    }
    // now and then she shuts her eyes and smells the rose of her sword
    const p = habit(t, 10.5, 3);
    if (p >= 0) {
      const near = hold(p, 0.2);
      set('armR', -4 * near, -3 * near, -0.52 * near);
      set('needle', 0, 0, 0.38 * near);
      set('head', 2.4 * near, 1.5 * near, 0.13 * near);
      set('aura', 0, -2.5 * Math.sin(clamp((p - 0.3) / 0.5, 0, 1) * Math.PI), 0);
      eyes[4] = hold(clamp((p - 0.16) / 0.66, 0, 1), 0.12);
    }
  },
  trick(t, set) {
    // she closes to a bud, and flowers: a window of light, and her petals thrown wide
    const p = clamp(t / 0.8, 0, 1);
    const shut = smooth(p / 0.2) * (1 - easeOutBack(clamp((p - 0.26) / 0.24, 0, 1), 2));
    WINGS.forEach((w, i) => set(w, 0, 0, FOLD[i]![2] * shut * 0.95));
    const open = clamp((p - 0.26) / 0.5, 0, 1);
    set('aura', 0, 5 * Math.max(0, shut) - 11 * Math.sin(open * Math.PI), 0);
    set('armL', 0, 0, -0.5 * Math.max(0, shut) + 1.5 * Math.sin(open * Math.PI));
    set('armR', 0, 0, -0.6 * Math.sin(open * Math.PI));
    eyes[4] = Math.max(0, Math.min(1, shut * 1.4));
    const wide = easeOutCubic(open);
    size(halo, p < 0.26 ? 0 : 0.35 + 0.75 * easeOutBack(clamp(open / 0.7, 0, 1), 1.4));
    set('halo', 0, 0, 0.7 * wide);
    for (let i = 0; i < 3; i++) {
      const a = [2.7, -0.35, -2.0][i]!;
      size(LEAVES[i]!, p < 0.26 ? 0 : 1.7 * (1 - 0.4 * open));
      set5(LEAVES[i]!, 0, 0, 0, LEAVES[i]![3]);
      set(NAMES[i]!, Math.cos(a) * (26 + 38 * wide) - REST[i]![0], -52 + Math.sin(a) * (24 + 30 * wide) - REST[i]![1], a + 4 * wide);
    }
  },
  hatch: {
    seconds: 6.8,
    assets: ['buddy/rosequartz_xpetal', 'buddy/rosequartz_xbud', 'buddy/rosequartz_xstem', 'buddy/rosequartz_halo', 'buddy/rosequartz_glint'],
    build(s) {
      const { ctx } = s;
      const k = Math.min(s.w / 184, (s.h * 0.94) / 178);
      // a little more than the screen: the scene may shake
      const half = s.w / 2 / k + 8;
      const top = -(s.h * 0.5 + 72 * k) / k - 8;
      const low = (s.h * 0.5 - 72 * k) / k + 8;
      const night = ctx.createLinearGradient(0, top, 0, low);
      night.addColorStop(0, '#12041E');
      night.addColorStop(0.5, '#3A0A3E');
      night.addColorStop(0.75, '#7A1A58');
      night.addColorStop(1, '#1C0620');
      const dawn = ctx.createRadialGradient(0, -58, 10, 0, -58, 170);
      dawn.addColorStop(0, 'rgba(255,214,228,0.95)');
      dawn.addColorStop(0.3, 'rgba(255,120,170,0.6)');
      dawn.addColorStop(0.7, 'rgba(190,40,130,0.25)');
      dawn.addColorStop(1, 'rgba(120,20,110,0)');
      const HEART = -60;
      /** The flower goes into the dark behind her, so that she stands out from it. */
      const wine = ctx.createRadialGradient(0, HEART, 8, 0, HEART, 124);
      wine.addColorStop(0, 'rgba(58,0,34,0.86)');
      wine.addColorStop(0.55, 'rgba(84,2,48,0.74)');
      wine.addColorStop(0.8, 'rgba(70,4,46,0.6)');
      wine.addColorStop(1, 'rgba(10,24,30,0)');
      const garden = ctx.createLinearGradient(0, top, 0, low);
      garden.addColorStop(0, '#0C3A44');
      garden.addColorStop(0.35, '#06262C');
      garden.addColorStop(0.7, '#041A1C');
      garden.addColorStop(1, '#020C10');
      const moon = ctx.createRadialGradient(0, top - 10, 4, 0, top - 10, Math.min(-top + 20, 230));
      moon.addColorStop(0, 'rgba(222,248,255,0.62)');
      moon.addColorStop(0.35, 'rgba(150,214,232,0.26)');
      moon.addColorStop(1, 'rgba(90,180,200,0)');
      const BLOOM = 2.35;
      const RISE = 3.05;
      const FLY = 5.35;
      /** Three rounds, the outer one first: how many, how long, when, and how far each is turned. */
      const rounds = [[9, 1.46, 0, 0], [8, 1.12, 0.22, 0.35], [6, 0.78, 0.42, 0.1]] as const;

      const wings = WINGS.map(() => row());
      const lids = row(1, 1);
      const grin = row(1, 0);
      const none = row(0);
      const held = { ...own, petalA: none, petalB: none, petalC: none, glint: none, lids, grin };
      const folded = { wingA: wings[0]!, wingB: wings[1]!, wingC: wings[2]!, wingD: wings[3]! };
      const cheerWings = Object.fromEntries(WINGS.map((w, i) => [w, wings[i]!]));
      let at = 0;
      const act = acting(queen, (t, set) => {
        size(halo, 0);
        beat(t, set, 0.05 + 0.13 * hold(span(at, FLY - 0.1, FLY + 1.1), 0.2), at > FLY - 0.1 && at < FLY + 0.8 ? 11 : 3.4);
        set('body', 0, 0, 0.05 * Math.sin(t * 2.4));
        set('head', 0, 0, 0.03 * Math.sin(t * 2.1));
        const shy = 1 - easeInOut(span(at, 3.9, 4.6));
        set('head', 0, 4 * shy, 0.12 * shy);
        set('armL', 3 * shy, 0, -0.7 * shy);
        set('armR', 0, 0, 0.75 * shy);
      }, {
        idle: { ...held, ...folded },
        blink: { ...held, ...folded, lids: [0, 0, 0] },
        cheer: { ...queen.poses.cheer, ...held, ...cheerWings },
      });

      function flower(h: Hatch, t: number, big: number, alpha: number): void {
        const breathe = 1 + 0.015 * Math.sin(t * 2.2);
        for (const [n, long, late, spin] of rounds) {
          for (let i = 0; i < n; i++) {
            const from = BLOOM + late + i * 0.028;
            const u = span(t, from, from + 0.62);
            if (u <= 0) continue;
            const o = easeOutBack(u, 1.5);
            const a = (i / n) * TAU + spin + (1 - o) * 0.9 + 0.05 * t * (long > 1.2 ? 1 : -1);
            // narrow and steep at first, then it lies down flat
            h.pic('buddy/rosequartz_xpetal', 0, HEART, a, big * long * breathe * (0.3 + 0.7 * o), big * long * breathe * (0.35 + 0.65 * o), alpha * Math.min(1, u * 5), 0, 0);
          }
        }
      }
      /** The storm: which petals fly behind her and which before. */
      function storm(h: Hatch, t: number, front: boolean): void {
        const on = span(t, 4.1, 4.5) * (1 - span(t, FLY, FLY + 0.12));
        if (on <= 0) return;
        for (let i = 0; i < 16; i++) {
          const a = t * (2.6 + 0.3 * (i % 3)) + i * 2.4;
          if (Math.sin(a) > 0 !== front) continue;
          const y = -8 - ((i * 0.618 + t * 0.26) % 1) * 112;
          const r = (54 + 16 * (i % 3)) * (1.35 - 0.35 * on);
          const n = NAMES[i % 3]!;
          const [jx, jy] = REST[i % 3]!;
          h.pic(`buddy/rosequartz_${n}`, Math.cos(a) * r - jx, y + 9 * Math.sin(a) - jy, a * 1.3, (0.75 + 0.35 * Math.sin(a)) * 1.15, undefined, on, jx, jy);
        }
      }

      return play(s, {
        seconds: 6.8,
        moments: [1.9, 3.0, 6.3],
        glow: '#FF7DB4',
        colours: ['#FF8CC0', '#FFFFFF', '#FFC98A', '#FF3C86'],
        cues: [
          [0.02, (h) => h.stage.sound('radiantHush')],
          [0.72, (h) => {
            h.stage.sound('radiantChime');
            h.stage.buzz(10);
            h.burst('ring', 1, 0, 2, 0, 0, 46, 0.7, 0);
            h.burst('spark', 10, 0, 0, 90, 60, 4, 0.8, 1, 8);
          }],
          [0.95, (h) => h.stage.sound('introRise')],
          [1.62, (h) => (h.stage.sound('eggLand'), h.stage.buzz(12), h.burst('spark', 6, 0, HEART - 14, 50, 40, 4, 0.7, 0, 16))],
          [2.0, (h) => h.burst('ring', 1, 0, HEART - 14, 0, 0, 34, 0.5, 0)],
          [2.2, (h) => h.burst('ring', 1, 0, HEART - 14, 0, 0, 44, 0.5, 1)],
          [BLOOM, (h) => {
            h.stage.sound('buddyHatch');
            h.stage.buzz([20, 30, 40]);
            h.stage.light(0.28);
            h.burst('spark', 22, 0, HEART, 150, 110, 5, 1, 1, 40);
          }],
          [2.75, (h) => h.stage.sound('pageTurn')],
          [RISE, (h) => (h.stage.sound('introSweep'), h.burst('ring', 1, 0, HEART, 0, 0, 90, 0.9, 1))],
          [3.72, (h) => (h.stage.sound('radiantChime'), h.stage.buzz(16), h.burst('spark', 14, 0, -70, 170, 60, 5, 0.9, 0, 110))],
          [4.02, (h) => h.burst('spark', 10, 0, -26, 150, 30, 5, 0.8, 2, 90)],
          [4.3, (h) => h.stage.sound('introSweep')],
          [FLY, (h) => {
            h.stage.sound('buddyCall');
            h.stage.buzz([30, 30, 60]);
            h.stage.light(0.3);
            h.burst('spark', 40, 0, -58, 200, 150, 6, 1.2, 1, 120);
            h.burst('ring', 1, 0, -58, 0, 0, 84, 0.9, 1);
            h.burst('ring', 1, 0, -58, 0, 0, 60, 0.7, 0);
          }],
        ],
        draw: framed(s, { from: 3.5, to: 4.9, zoom: 1.32, tall: 142 }, (h, t) => {
          at = t;
          const was = ctx.globalAlpha;
          const dark = easeInOut(span(t, 0, 0.45));
          ctx.globalAlpha = was * dark;
          ctx.fillStyle = night;
          ctx.fillRect(-half, top, half * 2, low - top);
          const day = easeOutCubic(span(t, BLOOM, 3.4));
          if (day > 0) {
            ctx.globalAlpha = was * day;
            ctx.fillStyle = dawn;
            ctx.fillRect(-half, top, half * 2, low - top);
          }
          ctx.globalAlpha = was;
          // when she comes, the garden turns to night and only the moon is left
          const eve = easeInOut(span(t, 3.4, 4.1));
          if (eve > 0) {
            ctx.globalAlpha = was * eve;
            ctx.fillStyle = garden;
            ctx.fillRect(-half, top, half * 2, low - top);
            ctx.globalAlpha = was;
          }
          // fireflies of the garden
          for (let i = 0; i < 18; i++) {
            const x = (((i * 0.618 + 0.02 * t * (1 + (i % 3))) % 1) * 2 - 1) * half;
            const y = low - (((i * 0.377 + 0.03 * t * (1 + (i % 2))) % 1) * (low - top));
            h.shine(x, y, 2.4 + (i % 4), dark * (0.35 + 0.45 * Math.sin(t * 2.3 + i * 1.9)), i % 3 === 0 ? 2 : 0);
          }
          h.shade(0, 2, 44 * span(t, 0.7, 1.3));
          // one drop of light falls, and something comes up where it fell
          const drop = span(t, 0.18, 0.72);
          if (drop > 0 && drop < 1) {
            const y = top + (2 - top) * drop * drop;
            h.shine(0, y, 14, 1, 1);
            h.shine(0, y - 16 * drop, 9, 0.6, 0);
            h.shine(0, y - 30 * drop, 6, 0.35, 0);
          }
          const sink = easeInOut(span(t, RISE + 0.2, RISE + 0.75));
          const grow = easeInOut(span(t, 0.78, 1.7));
          if (grow > 0 && sink < 1) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(-60, 4 - 72 * grow, 120, 72 * grow + 6);
            ctx.clip();
            const [bx, by] = [B.BOX['rosequartz_xstem']![1], B.BOX['rosequartz_xstem']![3]];
            h.pic('buddy/rosequartz_xstem', 0, -(bx + by) + 2, 0.02 * Math.sin(t * 2), 1, 1, 1 - sink);
            ctx.restore();
            if (grow < 1) h.shine(5 * Math.sin(grow * 7), 4 - 66 * grow, 13, 0.9, 1);
          }
          // the flower: first the bud, then petal by petal, then a great window behind her
          const back = easeInOut(span(t, RISE, 3.8));
          const lit = span(t, 1.62, 2.3);
          const swell = easeOutBack(span(t, 1.45, 1.8), 1.8);
          const throb = 0.07 * (hold(span(t, 1.98, 2.18), 0.5) + 1.6 * hold(span(t, 2.2, 2.42), 0.5));
          h.shine(0, HEART - 12, 62, 0.8 * lit * (1 - span(t, 2.6, 3.2)), 0);
          if (t > BLOOM) {
            h.shine(0, HEART, 110, day * (0.7 - 0.45 * back) * (1 - eve), 0);
            flower(h, t, 0.86 + 0.5 * back, 1 - 0.25 * back);
            if (eve > 0) {
              // the flower keeps a third of its light
              ctx.globalAlpha = was * eve;
              ctx.fillStyle = wine;
              ctx.fillRect(-half, HEART - 126, half * 2, 252);
              ctx.fillStyle = moon;
              ctx.fillRect(-half, top, half * 2, low - top);
              ctx.globalAlpha = was;
            }
          }
          const bud = 1 - span(t, BLOOM + 0.12, BLOOM + 0.4);
          if (swell > 0 && bud > 0) h.pic('buddy/rosequartz_xbud', 0, HEART + 3, 0.05 * Math.sin(t * 3), (swell + throb) * 0.95, undefined, bud);
          const glory = easeOutBack(span(t, FLY - 0.05, FLY + 0.45), 1.5);
          if (glory > 0) {
            h.pic('buddy/rosequartz_halo', 0, -6, t * 0.12, 1.62 * glory, undefined, Math.min(1, glory) * 0.6, 0, -52);
            h.pic('buddy/rosequartz_halo', 0, -6, -t * 0.16, 1.05 * glory, undefined, Math.min(1, glory) * 0.4, 0, -52);
          }
          if (t < RISE) return;
          storm(h, t, false);
          const up = easeOutCubic(span(t, RISE, 3.95));
          const big = 0.34 + 0.66 * up;
          // one wing after the other
          for (let i = 0; i < 4; i++) {
            const f = FOLD[i]!;
            const o = easeOutBack(span(t, (i < 2 ? 3.68 : 3.95) + (i % 2) * 0.09, (i < 2 ? 4.12 : 4.4) + (i % 2) * 0.09), 1.9);
            set5(wings[i]!, lerp(f[0], 0, o), lerp(f[1], 0, o), lerp(f[2], 0, o), lerp(f[3], 1, o), lerp(f[4], 1, o));
          }
          lids[4] = 1 - easeInOut(span(t, 4.72, 4.92)) + hold(span(t, 6.1, 6.26), 0.4);
          grin[4] = easeOutBack(span(t, FLY, FLY + 0.12));
          const cheer = span(t, FLY - 0.16, FLY + 0.04) * (1 - easeInOut(span(t, 6.3, 6.65)));
          const y = -8 - 14 * Math.sin(span(t, RISE, 4.6) * Math.PI) - 12 * Math.sin(span(t, FLY - 0.1, FLY + 0.7) * Math.PI) + 2.4 * Math.sin(t * 2.2);
          h.shine(0, HEART, 80, 0.5 * (1 - span(t, RISE, 3.8)), 1);
          const w2 = ctx.globalAlpha;
          ctx.globalAlpha = w2 * span(t, RISE, RISE + 0.22);
          // up out of the heart of the flower, once round
          ctx.save();
          ctx.translate(0, HEART * (1 - up) * 0.62 + y);
          h.buddy(act, 0, 0, cheer > 0 ? 'cheer' : 'idle', 'idle', cheer > 0 ? cheer : 1, t, big, 0.16 * Math.sin(span(t, 4.1, FLY) * TAU));
          ctx.restore();
          ctx.globalAlpha = w2;
          storm(h, t, true);
          // light runs along the glass of her wings
          for (let i = 0; i < 4; i++) {
            const u = span(t, 3.8 + i * 0.13, 4.35 + i * 0.13);
            if (u <= 0 || u >= 1) continue;
            const sx = i % 2 ? 1 : -1;
            h.shine(sx * (8 + 44 * u), y + (i < 2 ? -50 - 42 * u : -38 + 24 * u), 22, Math.sin(u * Math.PI), 1);
          }
          const tip = span(t, FLY + 0.05, FLY + 0.3) * (1 - span(t, 6.2, 6.7));
          if (tip > 0) {
            h.shine(46, -106 + y, 30, tip * 0.8, 0);
            h.pic('buddy/rosequartz_glint', 46, -54 + y, t * 0.8, 1.9 * tip, undefined, tip, 0, -52);
          }
        }),
      });
    },
  },
};

/** A rose opens where she strikes: three rounds of petals, the outer ones let go and end as points of light. */
function strike(ctx: Ctx, x: number, y: number, age: number, r: number): void {
  const p = clamp(age / 0.66, 0, 1);
  if (p >= 1) return;
  const open = easeOutBack(clamp(p / 0.4, 0, 1), 1.5);
  const go = clamp((p - 0.28) / 0.72, 0, 1);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.7 * (1 - p);
  ctx.strokeStyle = '#FF8CC0';
  ctx.lineWidth = r * 0.05 * (1 - p);
  ctx.beginPath();
  ctx.arc(x, y, r * (0.3 + 0.95 * easeOutCubic(p)), 0, TAU);
  ctx.stroke();
  ctx.globalCompositeOperation = 'source-over';
  for (let ring = 0; ring < 3; ring++) {
    const n = 8 - ring * 2;
    const free = ring === 0 ? easeOutCubic(go) : 0;
    const long = r * (0.56 - 0.15 * ring) * open * (1 - 0.45 * free);
    ctx.globalAlpha = ring === 0 ? 1 - smooth((go - 0.35) / 0.4) : 1 - smooth((p - 0.5 + ring * 0.05) / 0.3);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + ring * 0.4 + p * 0.7;
      const px = x + Math.cos(a) * r * 0.72 * free;
      const py = y + Math.sin(a) * r * 0.72 * free + r * 0.18 * free * free;
      const b = a + free * 1.7;
      const c = Math.cos(b);
      const s = Math.sin(b);
      const w = long * 0.42;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.bezierCurveTo(px + c * long * 0.3 - s * w, py + s * long * 0.3 + c * w, px + c * long * 1.02 - s * w * 0.9, py + s * long * 1.02 + c * w * 0.9, px + c * long * 0.95, py + s * long * 0.95);
      ctx.bezierCurveTo(px + c * long * 1.02 + s * w * 0.9, py + s * long * 1.02 - c * w * 0.9, px + c * long * 0.3 + s * w, py + s * long * 0.3 - c * w, px, py);
      ctx.fillStyle = ring === 0 ? '#E22A74' : ring === 1 ? '#FF6BA4' : '#FFC2DA';
      ctx.fill();
      ctx.strokeStyle = ring === 0 ? '#FFB4D0' : '#FFE8F1';
      ctx.lineWidth = r * 0.016;
      ctx.stroke();
    }
  }
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = '#FFE6F0';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + p * 0.7;
    const k = Math.sin(clamp((go - 0.3) / 0.7, 0, 1) * Math.PI);
    if (k <= 0.02) continue;
    const far = r * (0.72 + 0.3 * go);
    ctx.globalAlpha = k;
    starPath(ctx, x + Math.cos(a) * far, y + Math.sin(a) * far + r * 0.18 * go * go, r * 0.17 * k, r * 0.025, 4, a);
    ctx.fill();
  }
  ctx.globalAlpha = 1 - p;
  starPath(ctx, x, y, r * 0.42 * (1 - p) * open, r * 0.05, 8, p);
  ctx.fill();
  ctx.restore();
}

const rosequartz: BuddySkin = {
  id: 'rosequartz',
  buddy: 'sprite',
  name: 'The Rose Queen',
  blurb: 'Where she strikes, a rose opens and turns to light.',
  rarity: 'CELESTIAL',
  module: queen,
  strike,
  debut: queen.hatch,
};
export default rosequartz;
