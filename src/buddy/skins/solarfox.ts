/** The solar fox: a night mask over a face full of day, tails of corona fire, and a small sun of her own to play with. */
import { sprite } from '../../render/sprites';
import { acting, clamp, easeInOut, easeOutBack, easeOutCubic, jolt, play, SEAT, span, TAU } from '../cast/_hatch';
import { breath, FOLDED, habit, hold, smooth } from '../cast/_kit';
import { partsOf } from '../cast/_kitNew';
import type { BuddyModule, SetPart } from '../types';
import * as B from './_boxesC';
import type { BuddySkin } from './types';

type Row = [dx: number, dy: number, turn: number, sx: number, sy: number];
const row = (sx = 1, sy = sx): Row => [0, 0, 0, sx, sy];
const size = (r: Row, k: number): void => {
  r[3] = r[4] = k;
};
const lids = row(1, 0);
const orb = row();
const halo = row();

const ROOT_L = B.JOINT.solarfox_tailsL!;
const ROOT_R = B.JOINT.solarfox_tailsR!;
/** Where the little sun floats: over the tip of her right tail. Its picture lies there. */
const HOME = [54, -86] as const;
const FAR = [-46, -118] as const;
const ORB = { orb } as const;

function tail(set: SetPart, side: 'L' | 'R', turn: number): void {
  set(`tails${side}`, 0, 0, turn);
  set(`glow${side}`, 0, 0, turn);
}
/** The sun at a place, carried by the tails' own swing: k = 0 over the right one, 1 over the left. */
function sun(set: SetPart, k: number, high: number, turnL: number, turnR: number, spin: number): void {
  const x = HOME[0] + (FAR[0] - HOME[0]) * k;
  const y = HOME[1] + (FAR[1] - HOME[1]) * k - high;
  const root = k < 0.5 ? ROOT_R : ROOT_L;
  const turn = k < 0.5 ? turnR * (1 - 2 * k) : turnL * (2 * k - 1);
  set('orb', x - turn * (y - root[1]) - HOME[0], y + turn * (x - root[0]) - HOME[1], spin);
}

const HIT: readonly [number, number, number, number, number] = [73 - HOME[0], -28 - HOME[1], 2.4, 1.25, 1.25];

const module: BuddyModule = {
  id: 'solarfox',
  pack: 'buddy-solarfox',
  size: 1,
  parts: partsOf(B, 'solarfox', [
    ['aura', null, 'aura'], ['glowL', 'aura', 'aura'], ['glowR', 'aura', 'aura'], ['halo', null], ['sun', null], ['tailsL', 'aura'], ['tailsR', 'aura'], ['body', 'aura'], ['legL', 'aura'], ['legR', 'aura'],
    ['neckruff', 'aura'], ['headearL', 'neckruff'], ['headearR', 'neckruff'], ['head', 'neckruff'], ['lids', 'head'], ['grin', 'head'], ['outfit', 'neckruff', 'outfit'], ['orb', null],
  ]),
  poses: {
    idle: { ...ORB, halo, lids, grin: FOLDED },
    blink: { ...ORB, halo, grin: FOLDED },
    // the tails draw back and the little sun climbs and swells: it is about to rise over the rock
    windup: {
      halo, aura: [-5, 1, -0.07], lids: [0, 0, 0, 1, 0.35], grin: FOLDED, tailsR: [-3, 0, -0.4], glowR: [-3, 0, -0.4], tailsL: [0, 0, 0.16], glowL: [0, 0, 0.16], neckruff: [-2, 2, -0.08],
      headearL: [0, 0, -0.22], headearR: [0, 0, 0.22], orb: [-38, -44, -1.6, 1.5, 1.5], sun: [0, -4, -0.5],
    },
    hit: {
      halo, aura: [3, 0, 0.06], lids: [0, 0, 0, 1, 0.2], grin: FOLDED, tailsR: [0, 0, 0.44], glowR: [0, 0, 0.44], tailsL: [0, 0, -0.14], glowL: [0, 0, -0.14], neckruff: [4, 2, 0.12],
      headearL: [0, 0, 0.14], headearR: [0, 0, 0.14], orb: HIT, sun: [0, 0, 0.4],
    },
    cheer: { halo, aura: [0, -6, 0], tailsL: [0, 0, -0.1], glowL: [0, 0, -0.1], tailsR: [0, 0, 0.12], glowR: [0, 0, 0.12], neckruff: [0, -3, -0.06], legR: [3, -7, -0.85], legL: [-1, -2, 0.18], headearL: [0, 0, 0.1], headearR: [0, 0, -0.1], orb: [-52, -52, 0, 1.4, 1.4], sun: [0, -5, 0.6] },
  },
  tip: [73, -28],
  live(t, set) {
    const b = breath(t, 3.2);
    set('body', 0, 0.35 * b, 0);
    set('neckruff', 0, 0.9 * b, 0.016 * breath(t, 6.4));
    // fire never hangs still: a slow swing with a quick flicker in it, each tail in its own time
    const l = 0.05 * Math.sin(t * 1.25) + 0.012 * Math.sin(t * 5.3);
    const r = 0.055 * Math.sin(t * 1.25 - 1.8) + 0.012 * Math.sin(t * 4.7 + 1);
    set('sun', 0, 0.8 * b, t * 0.16);
    size(halo, 1 + 0.05 * Math.sin(t * 1.9) + 0.02 * Math.sin(t * 7.1));
    set('headearR', 0, 0, 0.15 * hold(habit(t, 5.3, 0.36, 0.2), 0.4) * Math.sin(t * 30));
    lids[4] = 0;
    size(orb, 1 + 0.04 * Math.sin(t * 3.1));
    const bob = 2.2 * Math.sin(t * 2.1);
    const p = habit(t, 9.5, 4.8, 0.45);
    if (p < 0) {
      tail(set, 'L', l);
      tail(set, 'R', r);
      sun(set, 0, bob, l, r, t * 0.7);
      return;
    }
    // a day in five seconds: the little sun rises off one tail, stands over her brow, and sets on the other
    const over = smooth((p - 0.06) / 0.34);
    const home = smooth((p - 0.62) / 0.28);
    const k = over * (1 - home);
    const high = 34 * Math.sin(k * Math.PI) + bob;
    const flick = Math.sin(clamp((p - 0.02) / 0.1, 0, 1) * Math.PI);
    const back = Math.sin(clamp((p - 0.57) / 0.1, 0, 1) * Math.PI);
    tail(set, 'L', l + 0.14 * back);
    tail(set, 'R', r - 0.18 * flick);
    sun(set, k, high, l, r, t * 0.7 - 5 * k);
    size(orb, 1 + 0.25 * Math.sin(k * Math.PI));
    // she follows it with her whole head; at noon she shuts her eyes in the warmth
    const eye = hold(p, 0.12);
    const look = 1 - 2 * k;
    set('neckruff', 3.4 * eye * look, -1.4 * eye, 0.10 * eye * look);
    set('headearL', 0, 0, 0.1 * eye * look);
    set('headearR', 0, 0, 0.1 * eye * look);
    lids[4] = hold(clamp((p - 0.42) / 0.18, 0, 1), 0.25);
  },
  trick(t, set) {
    // the little sun twice round her like a comet, the great one spins up behind her
    const p = clamp(t / 0.8, 0, 1);
    const out = hold(p, 0.16);
    const a = -0.9 + easeInOut(p) * TAU * 2;
    size(orb, 1 + 0.35 * out);
    set('orb', (58 * Math.cos(a) - HOME[0]) * out, (-58 + 46 * Math.sin(a) - HOME[1]) * out, p * 20);
    set('sun', 0, -5 * out, easeInOut(p) * TAU * 0.5);
    size(halo, 1 + 0.5 * out);
    tail(set, 'L', 0.16 * Math.sin(a) * out);
    tail(set, 'R', 0.16 * Math.sin(a - 0.8) * out);
    set('aura', 0, -9 * Math.sin(p * Math.PI), 0);
    set('neckruff', 3 * Math.cos(a) * out, -1.5 * out, 0.10 * Math.cos(a) * out);
  },
  hatch: {
    seconds: 6.8,
    assets: ['buddy/solarfox_disc', 'buddy/solarfox_corona', 'buddy/solarfox_moon', 'buddy/solarfox_eyes', 'buddy/solarfox_halo', 'buddy/solarfox_dawn'],
    build(s) {
      const { ctx, w, h: high } = s;
      const k = Math.min(w / 184, (high * 0.94) / 178);
      const half = w / 2 / k + 2;
      const top = -(high * 0.5 + 72 * k) / k - 2;
      const low = (high * 0.5 - 72 * k) / k + 2;
      const far = Math.hypot(half, top) + 20;
      const MID = -72;
      const night = ctx.createLinearGradient(0, top, 0, low);
      night.addColorStop(0, '#060616');
      night.addColorStop(0.55, '#141238');
      night.addColorStop(1, '#3A1B3C');
      const day = ctx.createLinearGradient(0, top, 0, low);
      day.addColorStop(0, '#22348C');
      day.addColorStop(0.3, '#6A4CB0');
      day.addColorStop(0.52, '#E0698E');
      day.addColorStop(0.7, '#FFA65A');
      day.addColorStop(1, '#FFD98C');
      const beam = ctx.createRadialGradient(0, 0, 24, 0, 0, far);
      beam.addColorStop(0, 'rgba(255,250,214,0.9)');
      beam.addColorStop(0.5, 'rgba(255,226,130,0.38)');
      beam.addColorStop(1, 'rgba(255,200,90,0)');
      // the land the morning finds: peaks far off, a sea of cloud, and three dunes, each with the light on its back
      const tone = (y0: number, y1: number, a: string, b: string): CanvasGradient => {
        const g = ctx.createLinearGradient(0, y0, 0, y1);
        g.addColorStop(0, a);
        g.addColorStop(1, b);
        return g;
      };
      const peaks = tone(-92, -34, '#6E4CA8', '#E88AA6');
      const cloud = tone(-52, -22, '#FFF0DC', '#F39AA0');
      const dunes = [tone(-36, 0, '#E8787C', '#A8487C'), tone(-24, 20, '#B8507C', '#5C2C70'), tone(-8, low, '#7A3A78', '#25154A')] as const;
      const country = (t: number, bright: number): void => {
        const was = ctx.globalAlpha;
        const up = 26 * (1 - bright);
        ctx.save();
        ctx.translate(0, up);
        ctx.globalAlpha = was * bright;
        ctx.fillStyle = peaks;
        ctx.beginPath();
        ctx.moveTo(-half, -20);
        for (let i = 0; i <= 12; i++) {
          const n = Math.abs(Math.sin(i * 12.9898 + 4.1) * 43.7) % 1;
          ctx.lineTo(-half + (half * 2 * i) / 12, i % 2 ? -52 - 34 * n : -44 - 8 * n);
        }
        ctx.lineTo(half, -20);
        ctx.fill();
        ctx.fillStyle = cloud;
        ctx.globalAlpha = was * bright * 0.92;
        ctx.beginPath();
        for (let i = 0; i < 15; i++) {
          const x = -half - 12 + ((half * 2 + 24) * i) / 14 + 4 * Math.sin(t * 0.4 + i * 2);
          const q = 11 + 6 * Math.abs(Math.sin(i * 2.3));
          ctx.moveTo(x + q, -30);
          ctx.ellipse(x, -30, q, q * 0.72, 0, 0, TAU);
        }
        ctx.fill();
        ctx.globalAlpha = was * bright;
        for (let j = 0; j < 3; j++) {
          ctx.beginPath();
          ctx.moveTo(-half, low + 30);
          for (let i = 0; i <= 30; i++) {
            const x = -half + (half * 2 * i) / 30;
            ctx.lineTo(x, [-25, -14, -3][j]! + [6, 6, 3][j]! * Math.sin(x * 0.024 + j * 2.4 + 0.6) + 1.6 * Math.sin(x * 0.07 + j));
          }
          ctx.lineTo(half, low + 30);
          ctx.closePath();
          ctx.fillStyle = dunes[j]!;
          ctx.fill();
          ctx.strokeStyle = j === 2 ? '#FFC47A' : '#FFD9A8';
          ctx.lineWidth = 1.1;
          ctx.stroke();
        }
        // ripples in the sand before her
        ctx.strokeStyle = '#FFB070';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        for (let j = 0; j < 5; j++) {
          const y = 14 + j * j * 2.4 + j * 6;
          for (let i = 0; i <= 24; i++) {
            const x = -half + (half * 2 * i) / 24;
            const v = y + 2.4 * Math.sin(x * 0.05 + j * 1.9) + Math.sin(x * 0.13 + j);
            if (i) ctx.lineTo(x, v);
            else ctx.moveTo(x, v);
          }
        }
        ctx.globalAlpha = was * bright * 0.28;
        ctx.stroke();
        ctx.restore();
        ctx.globalAlpha = was;
      };
      const stars = Array.from({ length: 46 }, (_, i) => {
        const a = Math.sin(i * 127.1 + 3.7) * 43758.5453;
        const b = Math.sin(i * 311.7 + 1.3) * 24634.6345;
        return [(a - Math.floor(a)) * 2 * half - half, top + (b - Math.floor(b)) * (low - top), 0.35 + 0.8 * Math.abs(Math.sin(i * 7.7))] as const;
      });
      /** When the moon covers the sun, when two eyes look out of it, when it bursts. */
      const FULL = 2.05;
      const LOOK = 2.75;
      const BURST = 3.95;

      const eyes = row();
      const tl = row(0);
      const tr = row(0);
      const crown = row(0);
      const ball = row(0);
      const glow = row(0);
      const own = { orb: ball, halo: glow, sun: crown, tailsL: tl, tailsR: tr };
      let at = 0;
      const act = acting(module, (t, set) => {
        const b = breath(t, 2.8);
        const up = easeOutBack(span(at, BURST + 0.15, BURST + 0.7), 1.2);
        const toss = jolt(at, BURST + 0.75, 0.5, 3);
        set('neckruff', 0, 0.8 * b + 18 * (1 - up), 0.09 * toss);
        set('headearL', 0, 0, 0.5 * (1 - up) + 0.2 * toss);
        set('headearR', 0, 0, -0.5 * (1 - up) - 0.2 * toss);
        size(tl, easeOutBack(span(at, BURST + 0.05, BURST + 0.6), 1.6));
        size(tr, easeOutBack(span(at, BURST + 0.2, BURST + 0.75), 1.6));
        size(crown, easeOutBack(span(at, BURST + 0.55, BURST + 1.05), 1.5));
        size(glow, 1.25 * easeOutCubic(span(at, BURST + 0.5, BURST + 1.2)) * (1 + 0.05 * Math.sin(t * 5)));
        set('sun', 0, 0, 0.16 * t - 5 * (1 - easeOutCubic(span(at, BURST + 0.55, BURST + 2))));
        const whip = Math.sin(easeInOut(span(at, 5.05, 5.5)) * Math.PI);
        const l = 0.06 * Math.sin(t * 1.7) + 0.7 * (1 - up) - 0.12 * whip;
        const r = 0.06 * Math.sin(t * 1.7 + 2) - 0.7 * (1 - up) + 0.16 * whip;
        tail(set, 'L', l);
        tail(set, 'R', r);
        // her own small sun comes down out of the sky and she catches it on the tip of her tail
        const fall = easeInOut(span(at, 5.1, 5.75));
        size(ball, easeOutBack(span(at, 5.05, 5.4), 1.4) * (1 + 0.5 * Math.sin(fall * Math.PI)));
        sun(set, 1 - fall, 40 * Math.sin(fall * Math.PI) + 40 * (1 - fall), l, r, t);
      }, {
        idle: { ...own, lids: eyes, grin: FOLDED },
        cheer: { ...module.poses.cheer, ...own, aura: [0, 0, 0], lids: FOLDED },
      });

      return play(s, {
        seconds: 6.8,
        moments: [1.35, 3.3, 6.7],
        glow: '#FFB347',
        colours: ['#FFE9A0', '#FFB02E', '#FF6A1C', '#FFFFFF', '#2A2744'],
        cues: [
          [0.05, (h) => h.stage.sound('radiantHush')],
          [0.7, (h) => h.stage.sound('introSweep')],
          [FULL, (h) => {
            h.stage.sound('radiantChime');
            h.stage.buzz([12, 60, 24]);
            h.burst('spark', 10, 27, MID - 27, 60, 50, 5, 0.8, 3, 10);
            h.burst('ring', 1, 0, MID, 0, 0, 78, 1.0, 0);
          }],
          [LOOK, (h) => (h.stage.sound('starLand'), h.stage.buzz(14))],
          [3.3, (h) => h.stage.sound('introRise')],
          [BURST, (h) => {
            h.stage.sound('introImpact');
            h.stage.sound('buddyHatch');
            h.stage.buzz([30, 40, 50]);
            h.burst('chip', 22, 0, MID, 250, 190, 5.4, 1.3, 4, 60);
            for (let c = 0; c < 3; c++) h.burst('spark', 12, 0, MID, 230, 170, 6, 1.2, c, 60);
            h.burst('ring', 1, 0, MID, 0, 0, 130, 0.8, 0);
          }],
          [BURST + 0.6, (h) => (h.stage.sound('cardFlip'), h.burst('ring', 1, 2, MID - 14, 0, 0, 60, 0.6, 1), h.burst('spark', 10, 0, MID - 14, 120, 90, 4, 0.9, 1, 60))],
          [5.75, (h) => (h.stage.sound('starLand'), h.stage.buzz(16), h.burst('spark', 12, 54, -92, 80, 80, 4.4, 0.9, 0, 12))],
          [5.95, (h) => (h.stage.sound('buddyCall'), h.burst('spark', 18, 0, -100, 160, 110, 5, 1, 1, 90))],
        ],
        draw(h, t) {
          at = t;
          const was = ctx.globalAlpha;
          const bright = easeOutCubic(span(t, BURST, BURST + 0.55));
          const come = easeInOut(span(t, 0, 0.5));
          // the sky: night while the moon stands before the sun, then all at once morning
          ctx.globalAlpha = was * come * 0.97;
          ctx.fillStyle = night;
          ctx.fillRect(-half, top, half * 2, low - top);
          const cover = easeInOut(span(t, 0.55, FULL));
          if (bright < 1) {
            ctx.fillStyle = '#FFF6DC';
            for (let i = 0; i < stars.length; i++) {
              const [x, y, r] = stars[i]!;
              const twinkle = 0.65 + 0.35 * Math.sin(t * 3 + i * 1.7);
              ctx.globalAlpha = was * come * (0.25 + 0.75 * cover) * twinkle * (1 - bright);
              ctx.fillRect(x - r / 2, y - r / 2, r, r);
            }
          }
          if (bright > 0) {
            ctx.globalAlpha = was * bright * (1 - 0.12 * span(t, 5.4, 6.4));
            ctx.fillStyle = day;
            ctx.fillRect(-half, top, half * 2, low - top);
            // broad beams turn slowly out of the place where the sun stood
            ctx.save();
            ctx.translate(0, MID - 14);
            ctx.rotate(t * 0.12);
            ctx.fillStyle = beam;
            ctx.globalAlpha = was * bright * 0.6;
            ctx.beginPath();
            for (let i = 0; i < 14; i++) {
              const a = (i / 14) * TAU;
              const open = (i % 2 ? 0.055 : 0.11) * bright;
              ctx.moveTo(0, 0);
              ctx.lineTo(Math.cos(a - open) * far, Math.sin(a - open) * far);
              ctx.lineTo(Math.cos(a + open) * far, Math.sin(a + open) * far);
            }
            ctx.fill();
            ctx.restore();
            ctx.globalAlpha = was;
            country(t, bright);
          }
          ctx.globalAlpha = was;

          if (t < BURST + 0.2) {
            const gone = span(t, BURST, BURST + 0.2);
            const rise = easeOutCubic(span(t, 0.1, 0.8));
            const y = MID + 60 * (1 - rise);
            const total = span(t, FULL - 0.12, FULL + 0.3);
            const strain = span(t, 3.3, BURST);
            const shake = strain * strain * 1.6 * Math.sin(t * 71) * (1 - gone);
            ctx.globalAlpha = was * rise * (1 - gone);
            h.shine(0, y, 92 + 4 * Math.sin(t * 3), 0.85 * (1 - 0.65 * cover) * rise, 1);
            if (total > 0) {
              // the corona, seen only now that the day is gone; it grows again when somebody pushes from inside
              const open = easeOutCubic(total);
              ctx.globalCompositeOperation = 'lighter';
              const big = 0.86 + 0.14 * open + 0.02 * Math.sin(t * 2.2) + 0.22 * strain * strain;
              h.pic('buddy/solarfox_corona', shake, y, t * 0.10, big, undefined, 0.95 * open * (1 - gone));
              h.pic('buddy/solarfox_corona', shake, y, -t * 0.07 + 2, big * 0.93, undefined, 0.5 * open * (1 - gone));
              ctx.globalCompositeOperation = 'source-over';
            }
            if (total < 1) h.pic('buddy/solarfox_disc', 0, y, t * 0.05, 0.95, undefined, 1 - total);
            const mx = 118 * (1 - cover);
            const my = -96 * (1 - cover);
            const swell = 1 + 0.03 * jolt(t, LOOK, 0.4, 3) + 0.05 * strain * strain + 0.3 * gone;
            if (!h.pic('buddy/solarfox_moon', mx + shake, y + my, -0.4 * (1 - cover), swell)) {
              ctx.fillStyle = '#14142A';
              ctx.beginPath();
              ctx.arc(mx, y + my, 39, 0, TAU);
              ctx.fill();
            }
            ctx.globalAlpha = was;
            // the last bead of light before it is dark
            const bead = hold(span(t, FULL - 0.3, FULL + 0.4), 0.4);
            h.shine(-26, y + 28, 34, bead, 3);
            h.shine(-26, y + 28, 16, bead, 3);
            // somebody lives in the shadow: two eyes open, look left, look right, and laugh
            const wake = easeOutBack(span(t, LOOK, LOOK + 0.22), 1.6) * (1 - hold(span(t, 3.02, 3.16), 0.45)) * (1 - gone);
            if (wake > 0) {
              const dart = -4 * smooth(span(t, 3.12, 3.24)) + 8 * smooth(span(t, 3.42, 3.56)) - 4 * smooth(span(t, 3.7, 3.8));
              h.shine(dart, y - 2, 40, 0.35 * wake, 1);
              h.pic('buddy/solarfox_eyes', dart + shake, y + 2, 0, 1.15, 1.15 * wake, 1, 0, -4);
            }
            // light breaks through the stone
            if (strain > 0) {
              ctx.globalCompositeOperation = 'lighter';
              ctx.strokeStyle = '#FFE08A';
              ctx.lineCap = 'round';
              for (let i = 0; i < 5; i++) {
                const on = span(t, 3.34 + i * 0.1, 3.5 + i * 0.1);
                if (on <= 0) continue;
                const a = i * 1.257 + 0.5;
                ctx.globalAlpha = was * on * (1 - gone);
                ctx.lineWidth = 1.1 + 1.6 * strain;
                ctx.beginPath();
                ctx.moveTo(shake + Math.cos(a) * 38, y + Math.sin(a) * 38);
                ctx.lineTo(shake + Math.cos(a + 0.22) * (38 - 9 * on), y + Math.sin(a + 0.22) * (38 - 9 * on));
                ctx.lineTo(shake + Math.cos(a - 0.1) * (38 - 18 * on), y + Math.sin(a - 0.1) * (38 - 18 * on));
                ctx.lineTo(shake + Math.cos(a + 0.12) * (38 - 25 * on), y + Math.sin(a + 0.12) * (38 - 25 * on));
                ctx.stroke();
              }
              ctx.globalCompositeOperation = 'source-over';
            }
            ctx.globalAlpha = was;
          }
          s.light(0.33 * hold(span(t, BURST - 0.06, BURST + 0.4), 0.25));

          const born = span(t, BURST + 0.04, BURST + 0.3);
          if (born <= 0) return;
          eyes[4] = 1 - easeOutBack(span(t, 4.75, 4.92), 1.1) + hold(span(t, 5.0, 5.12), 0.4);
          const cheer = span(t, 5.95, 6.08);
          const hop = Math.sin(span(t, 5.95, 6.35) * Math.PI) * 9;
          const land = easeOutCubic(span(t, BURST + 0.1, BURST + 0.7));
          const y = -SEAT + 12 - 14 * (1 - land);
          h.shade(0, y, 36, hop);
          h.shine(0, y - 60, 110, 0.6 * (1 - span(t, BURST + 0.2, BURST + 1.1)), 0);
          ctx.globalAlpha = was * born;
          h.buddy(act, 0, y - hop, cheer > 0 ? 'cheer' : 'idle', 'idle', cheer > 0 ? cheer : 1, t, 1.14 * (0.7 + 0.3 * easeOutBack(born, 1.4)));
          ctx.globalAlpha = was;
        },
      });
    },
  },
};

const solarfox: BuddySkin = {
  id: 'solarfox',
  buddy: 'prismfox',
  name: 'Solar Fox',
  blurb: 'She wears the night on her face and the morning on her tail.',
  rarity: 'CELESTIAL',
  module,
  strike(ctx, x, y, age, r) {
    // a sunrise on the rock: the light first, then half a sun, then it is day
    const p = clamp(age / 0.66, 0, 1);
    if (p >= 1) return;
    const img = sprite('buddy/solarfox_dawn');
    const up = easeOutBack(clamp(p / 0.4, 0, 1), 1.4);
    const fade = 1 - smooth((p - 0.55) / 0.45);
    const was = ctx.globalAlpha;
    ctx.save();
    ctx.translate(x, y);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#FFC24A';
    ctx.globalAlpha = was * fade * 0.9;
    ctx.lineWidth = Math.max(1, r * 0.05 * (1 - p));
    ctx.beginPath();
    ctx.arc(0, 0, r * (0.25 + 0.95 * easeOutCubic(p)), 0, TAU);
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
    if (img) {
      const warm = sprite('buddy/solarfox_halo');
      if (warm) {
        const q = r * (0.9 + 0.7 * up);
        ctx.globalAlpha = was * fade;
        ctx.drawImage(warm, -q, -q, q * 2, q * 2);
      }
      const w = r * 1.9 * (0.55 + 0.45 * up);
      const h = (w * 46) / 84;
      ctx.globalAlpha = was * fade;
      ctx.drawImage(img, -w / 2, -h * (0.35 + 0.6 * up), w, h);
    }
    ctx.fillStyle = '#FFE48A';
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI * (0.06 + (0.88 * i) / 8);
      const d = r * (0.35 + (0.75 + 0.25 * (i % 3)) * easeOutCubic(p));
      const q = r * 0.075 * (1 - p) * (i % 2 ? 1 : 1.5);
      const px = Math.cos(a) * d;
      const py = Math.sin(a) * d + r * 0.25 * p * p;
      ctx.globalAlpha = was * Math.min(1, fade * 1.4);
      ctx.beginPath();
      ctx.moveTo(px, py - q * 1.7);
      ctx.quadraticCurveTo(px + q, py, px, py + q);
      ctx.quadraticCurveTo(px - q, py, px, py - q * 1.7);
      ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = was;
  },
  debut: module.hatch,
};
export default solarfox;
