/** Aurora Kit: an otter of clear ice on a slab of frozen lights, with the northern lights themselves for a tail. */
import { acting, clamp, easeInOut, easeOutBack, easeOutCubic, jolt, play, span, TAU, type Hatch } from '../cast/_hatch';
import { breath, FOLDED, habit, hold, smooth } from '../cast/_kit';
import { partsOf } from '../cast/_kitNew';
import type { BuddyModule, SetPart } from '../types';
import * as B from './_boxesC';
import type { BuddySkin } from './types';

type Row = [dx: number, dy: number, turn: number, sx: number, sy: number];
const row = (sx = 1, sy = sx): Row => [0, 0, 0, sx, sy];
const UP = -0.3;

/** The three curtains of the tail breathe by their rows; the snow star is there or not. */
const ribs = [row(), row(), row()] as const;
const star = row(0);
const LIVE = { ribA: ribs[0], ribB: ribs[1], ribC: ribs[2], star };

/** The lights are never still: each curtain leans and stretches in a time of its own. `wild` 0 to 1. */
function sway(t: number, wild: number, set: SetPart, rows: readonly Row[] = ribs): void {
  const names = ['ribA', 'ribB', 'ribC'] as const;
  for (let i = 0; i < 3; i++) {
    const q = t * (1.1 + 0.23 * i) + i * 1.9;
    set(names[i]!, 0, 0, (0.07 + 0.1 * wild) * Math.sin(q) + 0.035 * Math.sin(q * 2.3 + 1) + 0.05 * wild * Math.sin(t * 9 + i));
    rows[i]![3] = 1 + (0.07 + 0.05 * wild) * Math.sin(q * 1.4 + 2) + 0.1 * wild;
    rows[i]![4] = 1 + 0.06 * Math.sin(q * 1.7) + 0.2 * wild;
  }
}

const noise = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

const module: BuddyModule = {
  id: 'aurorakit',
  pack: 'buddy-aurorakit',
  size: 0.9,
  parts: partsOf(B, 'aurorakit', [
    ['aura', null, 'aura'], ['arch', null, 'effect'], ['floe', null], ['ribC', 'aura'], ['ribA', 'aura'], ['ribB', 'aura'], ['footL', 'aura'], ['footR', 'aura'],
    ['body', 'aura'], ['armL', 'aura'], ['outfit', 'aura', 'outfit'], ['head', 'aura'], ['lids', 'head'], ['grin', 'head'],
    ['armR', 'aura'], ['icicle', 'armR'], ['hand', 'armR'], ['star', null],
  ]),
  poses: {
    idle: { ...LIVE, lids: FOLDED, grin: FOLDED, icicle: [0, 0, UP] },
    blink: { ...LIVE, grin: FOLDED, icicle: [0, 0, UP] },
    windup: {
      ...LIVE, aura: [-12, 0, -0.12], ribA: [0, 0, -0.35, 1.1, 1.15], ribB: [0, 0, -0.5, 1.1, 1.1], ribC: [0, 0, -0.2, 1.1, 1.1], footL: [0, 0, -0.25], footR: [0, 0, -0.25],
      head: [-2, 0, 0.1], lids: FOLDED, grin: FOLDED, armR: [0, -2, -0.75], icicle: [0, 0, 0.1], armL: [0, 0, 0.15], floe: [-12, 0, 0],
    },
    hit: {
      ...LIVE, aura: [6, 1, 0.1], ribA: [0, 0, 0.42, 1.2, 1.1], ribB: [0, 0, 0.5, 1.2, 1.1], ribC: [0, 0, 0.3, 1.1, 1], footL: [0, 0, 0.3], footR: [0, 0, 0.35],
      head: [2, 1, 0.08], lids: FOLDED, armR: [-3, -3, 0.1], icicle: [0, 0, 0.8], armL: [0, 0, -0.2], floe: [6, 0, 0],
    },
    cheer: {
      ...LIVE, aura: [0, -4, -0.05], ribA: [0, 0, 0.1, 1.2, 1.25], ribB: [0, 0, 0.24, 1.25, 1.25], ribC: [0, 0, -0.12, 1.2, 1.2], footL: [0, -3, 0.3], footR: [0, -3, -0.2],
      head: [0, -2, -0.09], armR: [0, -2, -0.5], icicle: [0, 0, UP + 0.2], armL: [2, -3, 0.75],
    },
  },
  tip: [105, -28],
  live(t, set) {
    const b = breath(t, 2.4);
    const drift = 2.2 * breath(t, 6.4);
    set('floe', drift, 0, 0);
    set('aura', drift, 0, 0.014 * breath(t - 0.5, 6.4));
    set('body', 0, -0.35 * b, 0);
    set('head', 0, 0.7 * b, 0.04 * breath(t - 0.3, 4.8));
    set('footL', 0, 0, 0.1 * breath(t, 1.6));
    set('footR', 0, 0, -0.1 * breath(t - 0.3, 1.6));
    set('armR', 0, 0, 0.03 * b);
    set('armL', 0, -0.4 * b, 0);
    set('icicle', 0, 0, 0.05 * breath(t - 0.4, 2.4));
    star[3] = star[4] = 0;
    const p = habit(t, 10, 5, 0.45);
    if (p < 0) {
      sway(t, 0, set);
      return;
    }
    // one star of snow comes down. He watches it, holds his nose under it, has it, and sneezes: that lights the whole tail
    const fall = easeInOut(clamp(p / 0.46, 0, 1));
    const sat = p > 0.46 && p < 0.72;
    const sneeze = 0.72;
    const swing = Math.sin(fall * 11) * (1 - fall);
    if (p < sneeze) {
      const s = 0.72 * smooth(p / 0.06);
      star[3] = star[4] = s;
      set('star', NOSE[0] - STAR[0] + 15 * swing + drift, (NOSE[1] - STAR[1]) * fall - 34 * (1 - fall) + (sat ? 0.8 * Math.sin(t * 5) : 0), fall * 5);
    } else if (p < 0.86) {
      // off it goes, up and round
      const u = (p - sneeze) / 0.14;
      star[3] = star[4] = 0.72 * (1 - u * u);
      set('star', NOSE[0] - STAR[0] + 34 * u, NOSE[1] - STAR[1] - 58 * u + 20 * u * u, 5 + u * 14);
    }
    const look = smooth(p / 0.1) * (1 - smooth((p - 0.66) / 0.06));
    const gasp = smooth((p - 0.6) / 0.11) * (1 - smooth((p - sneeze) / 0.02));
    const blast = p > sneeze ? Math.max(0, 1 - (p - sneeze) / 0.2) : 0;
    set('head', 2.6 * swing * look - 2 * gasp + 4 * blast * blast, -1.5 * look * (1 - fall) - 2 * gasp + 3 * blast * blast, 0.09 * swing * look - 0.1 * look * (1 - fall) - 0.15 * gasp + 0.22 * blast * blast);
    set('armL', 0, 0, 0.42 * look * (0.5 + 0.5 * fall));
    set('footL', 0, 0, 0.35 * blast * Math.sin(t * 26));
    set('footR', 0, 0, -0.35 * blast * Math.sin(t * 26));
    set('aura', -3 * blast * blast, 0, 0);
    set('floe', -3 * blast * blast, 0, 0);
    sway(t, Math.max(0.3 * look, blast), set);
  },
  trick(t, set) {
    // he strikes the slab like a bell: a bow of the lights stands up behind him, and he rides it round once
    const p = clamp(t / 0.8, 0, 1);
    const up = hold(p, 0.28);
    set('arch', 0, 6 * (1 - up), 0);
    set('aura', 0, -17 * Math.sin(p * Math.PI), -0.16 * Math.sin(p * TAU));
    set('floe', 0, -15 * Math.sin(p * Math.PI), -0.13 * Math.sin(p * TAU));
    set('head', 0, -1.5 * up, -0.12 * up);
    set('armR', 0, 0, -0.55 * up);
    set('icicle', 0, 0, 0.5 * up * Math.sin(p * TAU * 2));
    set('armL', 0, 0, 0.6 * up);
    set('footL', 0, 0, 0.25 * Math.sin(p * TAU * 3));
    set('footR', 0, 0, 0.25 * Math.sin(p * TAU * 3 + 1));
    sway(t * 2, up, set);
  },
  hatch: {
    seconds: 6.4,
    assets: ['buddy/aurorakit_berg', 'buddy/aurorakit_shard', 'buddy/aurorakit_star'],
    build(s) {
      const { ctx, w, h: high } = s;
      const k = Math.min(w / 184, (high * 0.94) / 178);
      const half = w / 2 / k + 2;
      const top = -(high * 0.5 + 72 * k) / k - 2;
      const low = (high * 0.5 - 72 * k) / k + 2;
      /** Where sky and ice meet, and where he lies. */
      const FAR = -31;
      const HOME = -2;
      const down = (y0: number, y1: number, ...stops: [number, string][]): CanvasGradient => {
        const g = ctx.createLinearGradient(0, y0, 0, y1);
        for (const [at, c] of stops) g.addColorStop(at, c);
        return g;
      };
      const sky = down(top, FAR, [0, '#040720'], [0.55, '#0B1A4C'], [0.85, '#17407C'], [1, '#2C7CA4']);
      const ice = down(FAR, low, [0, '#2F86A8'], [0.12, '#174C80'], [0.5, '#0B2456'], [1, '#050C2C']);
      const hills = down(FAR - 26, FAR, [0, '#16356C'], [1, '#0A1C44']);
      // one ray of light, a unit tall: foot at 0, head at -1
      const RAY = [
        down(0, -1, [0, 'rgba(120,255,190,0)'], [0.03, 'rgba(190,255,220,0.95)'], [0.16, 'rgba(30,250,140,0.86)'], [0.46, 'rgba(20,215,150,0.4)'], [0.72, 'rgba(120,80,240,0.2)'], [1, 'rgba(230,70,190,0)']),
        down(0, -1, [0, 'rgba(110,220,255,0)'], [0.03, 'rgba(190,240,255,0.85)'], [0.16, 'rgba(40,200,240,0.6)'], [0.45, 'rgba(110,90,250,0.36)'], [0.75, 'rgba(220,70,210,0.24)'], [1, 'rgba(255,90,170,0)']),
        down(0, -1, [0, 'rgba(255,150,220,0)'], [0.04, 'rgba(255,200,240,0.75)'], [0.2, 'rgba(240,90,200,0.48)'], [0.5, 'rgba(120,80,240,0.3)'], [1, 'rgba(60,120,255,0)']),
      ] as const;
      const slide = down(top, HOME, [0, '#FF62C4'], [0.3, '#8A62FF'], [0.6, '#27C8F8'], [0.85, '#2CF0A0'], [1, '#C8FFE4']);
      const HIT = 1.62;
      const BURST = 2.78;
      const RIDE = 3.42;
      const LAND = 4.3;
      const WAND = 5.02;

      /** A curtain of the lights: rays side by side on a hem that wanders. `gather` 0 to 1 draws it together over the middle. */
      const curtain = (t: number, which: 0 | 1 | 2, base: number, tall: number, alpha: number, gather: number, seed: number): void => {
        if (alpha <= 0.01) return;
        const n = 60;
        const was = ctx.globalAlpha;
        const wide = (half * 2.3) / n;
        ctx.fillStyle = RAY[which];
        for (let i = 0; i < n; i++) {
          const u = i / (n - 1);
          const x0 = (u - 0.5) * half * 2.3 + 9 * Math.sin(u * 9 + t * 0.7 + seed);
          const x = x0 * (1 - 0.9 * gather);
          const y = base + 13 * Math.sin(u * 5.2 + t * 0.55 + seed) + 6 * Math.sin(u * 12.4 - t * 0.9 + seed * 2);
          // each ray's foot leans with the hem, so the hem is one line
          const lean = (67.6 * Math.cos(u * 5.2 + t * 0.55 + seed) + 74.4 * Math.cos(u * 12.4 - t * 0.9 + seed * 2)) / (n - 1);
          const ray = 0.62 + 0.24 * Math.sin(u * 41 + t * 1.7 + seed) + 0.2 * Math.sin(u * 67 - t * 2.3 + seed * 3);
          const h = tall * (0.72 + 0.3 * Math.sin(u * 17 + t * 1.1 + seed) + 0.12 * ray);
          ctx.save();
          ctx.globalAlpha = was * clamp(alpha * ray, 0, 1) * 0.62;
          ctx.transform(wide * 2 * (1 - 0.55 * gather), lean * 2, 0, h, x, y);
          ctx.fillRect(-0.5, -1, 1, 1);
          ctx.restore();
        }
        ctx.globalAlpha = was;
      };

      /** The slide the lights let down for him: from the top right, once across, to his place. */
      const px = (u: number): number => (1 - u) * (58 * Math.cos(u * 5.4) + 6);
      const py = (u: number): number => top - 30 + (HOME - top + 30) * (u * 0.72 + 0.28 * u * u);

      const own = [row(), row(), row()] as const;
      const eyes = row(1, 0);
      const mine = { ribA: own[0], ribB: own[1], ribC: own[2], star: row(0) };
      let at = 0;
      const act = acting(module, (t, set) => {
        const b = breath(t, 2.4);
        const wind = hold(span(at, RIDE, LAND + 0.1), 0.1);
        const show = span(at, WAND, WAND + 0.25);
        sway(t, Math.max(wind, 0.8 * show), set, own);
        const stop = jolt(at, LAND, 0.6, 2.5);
        set('head', 2 * stop, 0.7 * b, -0.08 * wind + 0.12 * stop);
        set('footL', 0, 0, 0.1 * b + 0.3 * wind + 0.2 * stop);
        set('footR', 0, 0, -0.1 * b + 0.3 * wind - 0.2 * stop);
        set('armL', 0, 0, 0.5 * wind);
        const lift = easeOutBack(span(at, WAND - 0.3, WAND), 1.4);
        set('armR', 0, -2 * lift, -0.35 * lift - 0.3 * wind);
        set('icicle', 0, 0, -0.14 * lift);
      }, {
        idle: { ...module.poses.idle, ...mine, lids: eyes },
        windup: { ...module.poses.cheer, ...mine, aura: [0, 0, 0], lids: FOLDED },
        cheer: { ...module.poses.cheer, ...mine, aura: [0, 0, 0], armR: [0, 0, 0], icicle: [0, 0, UP] },
      });

      /** A snow star with its middle at x, y. */
      const flake = (h: Hatch, x: number, y: number, turn: number, size: number, alpha: number): void => {
        h.pic('buddy/aurorakit_star', x - STAR[0], y - STAR[1], turn, size, size, alpha, STAR[0], STAR[1]);
      };

      return play(s, {
        seconds: 6.4,
        moments: [2.45, 3.85, 6.1],
        glow: '#3CF0B4',
        colours: ['#EFFFF4', '#3CF0B4', '#58C8FF', '#FF8CD8'],
        cues: [
          [0.05, (h) => h.stage.sound('radiantHush')],
          [1.2, (h) => h.stage.sound('introRise')],
          [HIT, (h) => {
            h.stage.sound('introImpact');
            h.stage.buzz([24, 30, 30]);
            h.burst('ring', 1, 0, HOME - 4, 0, 0, 100, 0.7, 0);
            h.burst('spark', 22, 0, HOME - 6, 190, 130, 5, 1, 1, 24);
          }],
          ...[2.02, 2.28, 2.52].map((a, i) => [a, (h: Hatch) => {
            h.stage.sound('radiantChime');
            h.stage.buzz(8 + i * 6);
          }] as const),
          [BURST, (h) => {
            h.stage.sound('eggCrack');
            h.stage.sound('introImpact');
            h.stage.buzz([36, 24, 50]);
            h.burst('ring', 1, 0, -44, 0, 0, 130, 0.6, 0);
            h.burst('spark', 34, 0, -46, 280, 160, 5.6, 1.1, 0, 40);
          }],
          [RIDE - 0.1, (h) => h.stage.sound('introSweep')],
          [LAND, (h) => {
            h.stage.sound('buddyHatch');
            h.stage.buzz([20, 20, 40]);
            h.burst('spark', 24, -20, HOME - 4, 200, 90, 5, 0.8, 0, 70);
            h.burst('ring', 1, 0, HOME, 0, 0, 90, 0.6, 1);
          }],
          [WAND, (h) => {
            h.stage.sound('starLand');
            h.stage.sound('buddyCall');
            h.stage.buzz([30, 30, 30]);
            h.burst('spark', 26, 66, -70, 180, 140, 5.4, 1.1, 0, 16);
            h.burst('ring', 1, 66, -70, 0, 0, 70, 0.6, 0);
          }],
          [5.5, (h) => h.burst('spark', 16, 0, -118, 170, 60, 4.8, 1, 3, 130)],
        ],
        draw(h, t) {
          at = t;
          const was = ctx.globalAlpha;
          const come = easeInOut(span(t, 0, 0.45));
          const all = easeOutCubic(span(t, WAND, WAND + 0.55));
          const pour = easeInOut(span(t, 1.0, 1.5)) * (1 - easeInOut(span(t, 1.8, 2.4)));
          const hit = t < HIT ? 0 : 1 - span(t, HIT, HIT + 0.5);
          const boom = t < BURST ? 0 : 1 - span(t, BURST, BURST + 0.5);

          ctx.globalAlpha = was * come;
          ctx.fillStyle = sky;
          ctx.fillRect(-half, top, half * 2, FAR - top + 1);
          ctx.fillStyle = ice;
          ctx.fillRect(-half, FAR, half * 2, low - FAR);
          // stars, each with its own beat
          ctx.fillStyle = '#E8F6FF';
          for (let i = 0; i < 54; i++) {
            const q = 0.5 + 0.55 * noise(i + 70);
            ctx.globalAlpha = was * come * (0.35 + 0.6 * Math.abs(Math.sin(t * (0.8 + noise(i) * 1.6) + i)));
            ctx.fillRect(-half + noise(i + 3) * half * 2, top + noise(i + 40) * (FAR - 30 - top), q, q);
          }
          ctx.globalAlpha = was;

          // the lights: three curtains that gather, strike the ice, and at the end take the whole sky. The ice holds them all once more
          const glow = come * (0.3 + 0.45 * span(t, 0.3, 1.2) + 0.1 * span(t, LAND, LAND + 0.4) + 0.5 * all);
          for (let pass = 0; pass < 2; pass++) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            if (pass) {
              ctx.beginPath();
              ctx.rect(-half, FAR, half * 2, low - FAR);
              ctx.clip();
              ctx.translate(0, FAR + FAR * 0.42);
              ctx.scale(1, -0.42);
            }
            const dim = pass ? 0.5 : 1;
            curtain(t, 1, -92 - 12 * all, 96 + 40 * all, glow * 0.5 * dim, pour * 0.8, 4);
            if (all > 0) curtain(t, 2, -128, 110 * all, all * 0.9 * dim, 0, 2.2);
            curtain(t, 0, -66 - 8 * all, 84 + 46 * all, glow * 1.1 * dim, pour * 0.9, 1);
            ctx.restore();
          }
          // mountains
          ctx.globalAlpha = was * come;
          ctx.fillStyle = hills;
          ctx.beginPath();
          ctx.moveTo(-half, FAR);
          for (let i = 0; i <= 14; i++) ctx.lineTo(-half + (half * 2 * i) / 14, FAR - (i % 2 ? 6 : 13) - 15 * noise(i + 5));
          ctx.lineTo(half, FAR);
          ctx.fill();
          ctx.globalAlpha = was * come * 0.5;
          ctx.fillStyle = '#A8FFE4';
          ctx.fillRect(-half, FAR - 0.4, half * 2, 0.8);
          // long cracks in the ice, seen flat
          ctx.strokeStyle = '#9CE4FF';
          ctx.lineWidth = 0.5;
          ctx.globalAlpha = was * come * 0.3;
          ctx.beginPath();
          for (let i = 0; i < 9; i++) {
            const x = (noise(i + 11) - 0.5) * half * 2.4;
            const y = FAR + 8 + noise(i + 21) * (low - FAR - 8);
            ctx.moveTo(x, y);
            ctx.lineTo(x + 20 * (noise(i) - 0.3), y + 5);
            ctx.lineTo(x + 46 * (noise(i + 2) - 0.2), y + 7);
          }
          ctx.stroke();
          ctx.globalAlpha = was;

          // the beam that comes down
          const reach = easeInOut(span(t, 1.3, HIT));
          const beam = reach * (1 - easeInOut(span(t, 1.95, 2.35)));
          if (beam > 0) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.fillStyle = slide;
            for (let i = 0; i < 4; i++) {
              const r = (26 - i * 7) * (0.35 + 0.65 * beam) * (1 + 0.08 * Math.sin(t * 30 + i));
              ctx.globalAlpha = was * beam * (0.16 + i * 0.16);
              ctx.beginPath();
              ctx.moveTo(-r * 0.5, top);
              ctx.quadraticCurveTo(-r * 0.4, -60, -r, top + (HOME - top) * reach);
              ctx.lineTo(r, top + (HOME - top) * reach);
              ctx.quadraticCurveTo(r * 0.4, -60, r * 0.5, top);
              ctx.fill();
            }
            ctx.restore();
            h.shine(0, HOME - 4, 74, beam * reach * 0.9, 0);
          }
          s.light(0.32 * Math.max(hit * hit, boom * boom));

          // where it struck, ice grows, and something in it has a heart
          const grow = easeOutBack(span(t, HIT, HIT + 0.45), 1.5);
          if (grow > 0 && t < BURST) {
            let beat = 0;
            for (const a of [2.02, 2.28, 2.52]) if (t > a) beat = Math.max(beat, 1 - (t - a) / 0.32);
            const rock = 0.02 * beat * Math.sin(t * 50) + 0.03 * span(t, 2.6, BURST) * Math.sin(t * 60);
            h.shade(0, HOME, 50 * grow);
            h.shine(0, -40, 92, 0.25 + 0.4 * beat, 0);
            if (t > 1.9) h.buddy(act, -4, HOME - 12, 'blink', 'idle', 1, 1, 0.58, 0);
            h.pic('buddy/aurorakit_berg', 0, HOME, rock, 1 + 0.03 * beat, grow * (1 + 0.02 * beat), t > 1.9 ? 0.8 - 0.4 * beat : 1);
            h.shine(-2, -34, 40, beat * 0.4, 0);
          }
          if (t >= BURST && t < BURST + 1.3) {
            const u = t - BURST;
            for (let i = 0; i < 14; i++) {
              const a = -Math.PI * (0.04 + (0.92 * i) / 13);
              const v = 120 + 90 * noise(i + 8);
              const y = -40 + Math.sin(a) * v * u + 190 * u * u;
              h.pic('buddy/aurorakit_shard', Math.cos(a) * v * u, Math.min(y, HOME + 20), a + 1.57 + u * (i % 2 ? 7 : -7), 0.7 + 0.8 * noise(i), undefined, 1 - span(u, 0.7, 1.25));
            }
            h.shine(0, -46, 150, boom, 0);
            // and up he goes, faster than one can look
            const up = span(t, BURST, BURST + 0.34);
            if (up < 1) h.buddy(act, 0, HOME - 12 - 330 * up * up, 'windup', 'idle', 1, t, 0.55, -0.9 * up);
          }

          // the lights let down a slide
          const roll = easeOutCubic(span(t, RIDE - 0.42, RIDE + 0.1));
          const melt = easeInOut(span(t, LAND - 0.05, LAND + 0.7));
          const ride = clamp((t - RIDE) / (LAND - RIDE), 0, 1);
          const u = ride * (0.55 + 0.45 * ride);
          if (roll > 0 && melt < 1) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.strokeStyle = slide;
            ctx.lineCap = roll < 1 ? 'round' : 'butt';
            ctx.lineJoin = 'round';
            for (let i = 0; i < 4; i++) {
              ctx.globalAlpha = was * (1 - melt) * (0.2 + 0.16 * i);
              ctx.lineWidth = [30, 18, 9, 2.4][i]!;
              if (i === 3) ctx.strokeStyle = '#EFFFF4';
              ctx.beginPath();
              for (let j = 0; j <= 36; j++) {
                const q = (j / 36) * roll;
                const wave = 1.6 * Math.sin(q * 20 - t * 9);
                if (j) ctx.lineTo(px(q) + wave, py(q) + 5 - i * 1.2);
                else ctx.moveTo(px(q) + wave, py(q) + 5 - i * 1.2);
              }
              ctx.stroke();
            }
            ctx.restore();
          }
          if (t >= RIDE) {
            const big = 0.34 + 0.6 * smooth(u);
            const glide = 10 * jolt(t, LAND, 0.7, 1.5);
            const x = px(u) + glide;
            const y = py(u) + 2 * jolt(t, LAND, 0.4, 2);
            const lean = ride < 1 ? clamp((px(u + 0.02) - px(u)) * 0.09, -0.4, 0.4) : 0.05 * jolt(t, LAND, 0.7, 2.5);
            const open = span(t, LAND + 0.12, LAND + 0.3);
            const cheer = span(t, WAND - 0.02, WAND + 0.16) * (1 - span(t, 5.75, 6.0));
            eyes[4] = hold(span(t, 4.72, 4.86), 0.4);
            h.shade(x, HOME + 1, 60 * big * smooth(u * 1.2));
            h.shine(x, y - 40 * big, 110 * big, 0.3 + 0.35 * all, 0);
            if (cheer > 0) h.buddy(act, x, y - 4 * Math.sin(cheer * Math.PI), 'cheer', 'idle', cheer, t, big, lean);
            else h.buddy(act, x, y, 'idle', 'windup', open, t, big, lean);
            // powder that his slab throws up
            const spray = hold(span(t, RIDE, LAND + 0.25), 0.15);
            if (spray > 0) {
              for (let i = 0; i < 9; i++) {
                const q = (t * 3.1 + i / 9) % 1;
                flake(h, x + (px(Math.max(0, u - 0.1)) - px(u)) * q * 2 + (noise(i) - 0.5) * 44 * big, y - 4 - 24 * q * big - 8 * noise(i + 4), t * 6 + i, 0.32 * (1 - q) * big + 0.05, spray * (1 - q));
              }
            }
            const call = t < WAND ? 0 : 1 - span(t, WAND, WAND + 0.7);
            if (call > 0) h.shine(66, -70, 60, call, 0);
          }
          // snow stars come down through the light
          const snow = Math.max(0.5 * come * (1 - span(t, 1, 1.5)), all);
          if (snow > 0) {
            const tall = low - top;
            for (let i = 0; i < 16; i++) {
              const y = top + ((noise(i + 60) * tall + t * (16 + 14 * noise(i))) % tall);
              flake(h, -half + noise(i + 90) * half * 2 + 6 * Math.sin(t + i), y, t * (i % 2 ? 0.7 : -0.7) + i, 0.16 + 0.26 * noise(i + 30), snow * 0.85);
            }
          }
        },
      });
    },
  },
};

/** Where the star hangs in its picture, and his nose, as the drawing has them. */
const STAR = B.JOINT.aurorakit_star!;
const NOSE = [35, -50.5] as [number, number];

const aurorakit: BuddySkin = {
  id: 'aurorakit',
  buddy: 'frostkit',
  name: 'Aurora Kit',
  blurb: 'Clear as glass, and the northern lights follow him about',
  rarity: 'LEGENDARY',
  module,
  strike(ctx, x, y, age, r) {
    const p = clamp(age / 0.65, 0, 1);
    if (p >= 1) return;
    // a crown of the lights stands up round the blow, ray by ray, and a snow star opens in its middle
    const was = ctx.globalAlpha;
    const out = easeOutCubic(p);
    const fade = 1 - p * p;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const ring = r * (0.3 + 0.52 * out);
    const stand = Math.sin(Math.min(1, p * 2.6) * Math.PI * 0.5);
    ctx.lineWidth = r * 0.062;
    for (let j = 0; j < 4; j++) {
      ctx.globalAlpha = was * fade * [0.8, 0.55, 0.42, 0.26][j]!;
      ctx.strokeStyle = ['#48FFB0', '#1FD0A8', '#3C74FF', '#D046E0'][j]!;
      ctx.beginPath();
      for (let i = 0; i < 48; i++) {
        const u = i / 47;
        const a = Math.PI * (1.02 + u * 0.96);
        const r0 = ring * (1 + 0.05 * Math.sin(u * 19 + age * 14));
        const tall = (r * stand * (0.5 + 0.13 * Math.sin(u * 23 + age * 9) + 0.12 * noise(i)) * (0.35 + 0.65 * Math.sin(u * Math.PI))) / 4;
        const c = Math.cos(a);
        const q = Math.sin(a) * 0.82;
        ctx.moveTo(x + c * (r0 + tall * j), y + q * (r0 + tall * j));
        ctx.lineTo(x + c * (r0 + tall * (j + 1)), y + q * (r0 + tall * (j + 1)));
      }
      ctx.stroke();
    }
    ctx.globalAlpha = was * fade * 0.9;
    ctx.strokeStyle = '#E4FFF2';
    ctx.lineWidth = Math.max(0.8, r * 0.025);
    ctx.beginPath();
    for (let i = 0; i < 48; i++) {
      const u = i / 47;
      const a = Math.PI * (1.02 + u * 0.96);
      const r0 = ring * (1 + 0.05 * Math.sin(u * 19 + age * 14));
      ctx.lineTo(x + Math.cos(a) * r0, y + Math.sin(a) * 0.82 * r0);
    }
    ctx.stroke();
    ctx.lineCap = 'round';
    // the star of frost on the stone
    const grow = easeOutBack(clamp(age / 0.2, 0, 1), 1.6) * r * 0.42;
    for (let pass = 0; pass < 2; pass++) {
      ctx.globalAlpha = was * fade * (pass ? 1 : 0.35);
      ctx.strokeStyle = pass ? '#F4FFFF' : '#58D8FF';
      ctx.lineWidth = Math.max(0.8, r * (pass ? 0.028 : 0.085));
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + 0.26 + p * 0.3;
        const c = Math.cos(a) * grow;
        const q = Math.sin(a) * grow;
        ctx.moveTo(x, y);
        ctx.lineTo(x + c, y + q);
        for (const at of [0.5, 0.76]) {
          for (const side of [-0.9, 0.9]) {
            ctx.moveTo(x + c * at, y + q * at);
            ctx.lineTo(x + c * at + Math.cos(a + side) * grow * 0.28, y + q * at + Math.sin(a + side) * grow * 0.28);
          }
        }
      }
      ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha = was;
  },
  debut: module.hatch,
};
export default aurorakit;
