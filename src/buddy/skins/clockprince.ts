/** The Clockwork Prince (Pip): the palace clock is his cradle. He lives by the second, and his heart is a ruby that ticks. */
import * as B from './_boxesA';
import { acting, clamp, easeInOut, easeOutBack, easeOutCubic, jolt, play, span, TAU, type Hatch } from '../cast/_hatch';
import { breath, FOLDED, HALF, habit, hold, smooth, type BuddyModule } from '../cast/_kit';
import { partsOf } from '../cast/_kitNew';
import type { Ctx } from '../../render/fxMath';
import { framed, gearPath, heartPath, row, set5, size } from './_showA';
import type { BuddySkin } from './types';

/** The handle slides through his glove: he chokes up for the blow. */
const SLIDE = 20;
const DOWN = 1.62;
/** The escape wheel has 15 teeth; one goes by with every tick. */
const TOOTH = TAU / 15;
const BEAT = 0.8;

const heart = row();
const cape = row();
const halo = row(0);
const halohand = row(0);
const eyes = row(1, 0);
const own = { heart, cape, halo, halohand, lids: eyes };

/** Two beats close together, then rest: 1 at rest. */
const pulse = (u: number): number => 1 + 0.2 * Math.exp(-(((u - 0.06) / 0.05) ** 2)) + 0.12 * Math.exp(-(((u - 0.24) / 0.05) ** 2));
/** Whole steps, each a little past its mark and back. */
const ticking = (t: number): number => {
  const n = Math.floor(t / BEAT);
  return n + easeOutBack(Math.min(1, ((t / BEAT) % 1) * 4.5), 2.6);
};

const prince: BuddyModule = {
  id: 'clockprince',
  pack: 'buddy-clockprince',
  size: 1,
  parts: partsOf(B, 'clockprince', [
    ['aura', null, 'aura'], ['halo', 'aura', 'effect'], ['halohand', 'aura', 'effect'], ['key', 'aura'], ['wheel', 'aura'], ['cape', 'aura'],
    ['legL', null], ['legR', null], ['body', 'aura'], ['heart', 'body'], ['lids', 'body'], ['grin', 'body'], ['crown', 'body'],
    ['outfit', 'body', 'outfit'], ['armL', 'body'], ['armR', 'body'], ['hammer', 'armR'], ['hand', 'armR'],
  ]),
  poses: {
    idle: { ...own, grin: FOLDED },
    blink: { ...own, lids: [0, 0, 0], grin: FOLDED },
    windup: {
      ...own, aura: [-7, 0, -0.17], lids: HALF, grin: FOLDED, armR: [0, 0, -1.05], hammer: [0, 0, 0.62], armL: [0, 0, -0.5], crown: [-1, 0, -0.1], wheel: [0, 0, -0.5],
    },
    hit: {
      ...own, aura: [2, 1, 0.16], lids: FOLDED, armR: [0, 0, -0.3], hammer: [-SLIDE * Math.sin(DOWN), SLIDE * Math.cos(DOWN), DOWN],
      armL: [0, 0, 0.8], crown: [2, -4, 0.12], legL: [0, 0, 0.12], wheel: [0, 0, 0.9],
    },
    cheer: { ...own, aura: [0, -7, -0.04], armL: [0, 0, 2.1], armR: [0, 0, -0.8], hammer: [0, 0, 0.35], legL: [-1, -5, 0.35], legR: [1, -5, -0.3], crown: [0, -6, 0.08] },
  },
  tip: [70, -28],
  live(t, set) {
    // a pendulum: over with every tick, and still until the next
    const n = Math.floor(t / BEAT);
    const u = (t / BEAT) % 1;
    const over = easeInOut(Math.min(1, u * 2.4)) * 2 - 1;
    const side = n % 2 ? over : -over;
    const step = ticking(t);
    set('aura', 0.9 * side, -1.3 * Math.sin(Math.min(1, u * 2.4) * Math.PI), 0.022 * side);
    set('wheel', 0, 0, (step % 15) * TOOTH);
    set('key', 0, 0, 0.1 * breath(t, 3.2));
    set('crown', 0, 0, -0.03 * side);
    set('armL', 0, 0, 0.06 * breath(t, 3.2));
    size(heart, pulse(u));
    size(cape, 1 + 0.022 * breath(t, 3.2) - 0.012 * side, 1 + 0.008 * breath(t, 1.6));
    set('cape', 0, 0, -0.026 * side);
    size(eyes, 1, 0);
    size(halo, 0);
    size(halohand, 0);
    // the crown is a size too big: it slips, he puts it back and looks as if nothing had been
    const p = habit(t, 11, 2.8, 0.5);
    if (p >= 0) {
      const slip = easeOutBack(clamp(p / 0.14, 0, 1), 1.2) * (1 - easeOutBack(clamp((p - 0.5) / 0.12, 0, 1), 1.6));
      const reach = smooth((p - 0.26) / 0.2) * (1 - smooth((p - 0.68) / 0.2));
      set('crown', -5 * slip, 5.5 * slip, -0.26 * slip);
      set('armL', 9 * reach, -13 * reach, 2.35 * reach);
      set('aura', 0, 0, 0.05 * hold(clamp((p - 0.6) / 0.4, 0, 1), 0.3));
      eyes[4] = 0.4 * hold(clamp((p - 0.1) / 0.42, 0, 1), 0.2) + hold(clamp((p - 0.62) / 0.26, 0, 1), 0.35);
    }
  },
  trick(t, set) {
    // the hour strikes: a dial of light opens behind him, its hand goes once round, the crown leaps
    const p = clamp(t / 0.8, 0, 1);
    const open = easeOutBack(clamp(p / 0.35, 0, 1), 1.5);
    const go = easeInOut(clamp((p - 0.1) / 0.75, 0, 1));
    size(halo, 0.45 + 0.6 * open);
    size(halohand, 0.45 + 0.6 * open);
    set('halo', 0, 0, -0.5 * (1 - open));
    set('halohand', 0, 0, TAU * go);
    const up = Math.sin(clamp(p / 0.7, 0, 1) * Math.PI);
    const low = hold(clamp(p / 0.18, 0, 1), 0.5) * 0.6 + jolt(p, 0.7, 0.28, 2);
    set('crown', 0, -17 * up, 0.5 * Math.sin(p * TAU));
    set('aura', 0, -5 * up + 3 * low, 0);
    for (const leg of ['legL', 'legR'] as const) set(leg, 0, -3.5 * up, leg === 'legL' ? 0.16 * up : -0.16 * up);
    set('armL', 0, 0, 1.9 * up);
    set('wheel', 0, 0, TAU * go);
    size(cape, 1 + 0.24 * up, 1 + 0.03 * up);
    size(heart, 1 + 0.4 * hold(p, 0.3));
  },
  hatch: {
    seconds: 6,
    assets: ['buddy/clockprince_xdial', 'buddy/clockprince_xhand', 'buddy/clockprince_halo', 'buddy/clockprince_halohand'],
    build(s) {
      const { ctx } = s;
      const k = Math.min(s.w / 184, (s.h * 0.94) / 178);
      // a little more than the screen: the scene may shake
      const half = s.w / 2 / k + 8;
      const top = -(s.h * 0.5 + 72 * k) / k - 8;
      const low = (s.h * 0.5 - 72 * k) / k + 8;
      const night = ctx.createLinearGradient(0, top, 0, low);
      night.addColorStop(0, '#03061C');
      night.addColorStop(0.5, '#0C1A52');
      night.addColorStop(0.78, '#1E2E78');
      night.addColorStop(1, '#070A24');
      const floor = ctx.createRadialGradient(0, 4, 4, 0, 4, 90);
      floor.addColorStop(0, 'rgba(255,214,120,0.75)');
      floor.addColorStop(0.45, 'rgba(230,140,60,0.3)');
      floor.addColorStop(1, 'rgba(60,40,120,0)');
      const ray = ctx.createLinearGradient(0, -78, 0, -210);
      ray.addColorStop(0, 'rgba(255,226,140,0.42)');
      ray.addColorStop(1, 'rgba(255,190,80,0)');
      const stars = new Float32Array(40 * 3);
      for (let i = 0; i < 40; i++) {
        stars[i * 3] = ((i * 0.75488) % 1) * 2 - 1;
        stars[i * 3 + 1] = (i * 0.56984) % 1;
        stars[i * 3 + 2] = i * 1.7;
      }
      /** The middle of the great clock and of the light in it. */
      const CY = -62;
      const TWELVE = 1.7;
      const OPEN = 2.0;
      const CROWN = 4.02;
      const lids = row(1, 1);
      const grin = row(1, 0);
      const cloak = row();
      const ruby = row();
      const hat = row();
      const held = { ...own, lids, grin, cape: cloak, heart: ruby, crown: hat };
      let at = 0;
      const act = acting(prince, (t, set) => {
        size(halo, 0);
        size(halohand, 0);
        set('wheel', 0, 0, t * 2.2 * (1 - span(at, 3.0, 3.5)) + ticking(t) * TOOTH);
        const flare = easeOutBack(span(at, 3.25, 3.65), 2.4);
        size(cloak, 0.6 + 0.4 * flare + 0.02 * Math.sin(t * 2.4), 0.94 + 0.06 * flare);
        set('cape', 0, 0, 0.12 * Math.sin(at * 9) * (1 - span(at, 3.3, 4)));
        // he bows for the crown, and rises under it
        const bow = hold(span(at, 3.55, 4.3), 0.4);
        set('aura', 3 * bow, 3 * bow, 0.17 * bow);
        set('armL', 5 * bow, -4 * bow, 1.0 * bow);
        size(ruby, at > 4.3 ? pulse(((at - 4.3) / 0.62) % 1) * 1.06 : 1);
      }, {
        blink: { ...held },
        idle: { ...held },
        cheer: { ...prince.poses.cheer, ...held },
      });

      function clock(h: Hatch, t: number, opened: number): void {
        const strike = jolt(t, TWELVE, 0.5, 7) * 1.6;
        const big = 1 + 0.05 * easeInOut(span(t, 0.2, TWELVE)) + 0.5 * easeInOut(span(t, OPEN, 3.1));
        if (opened >= 1) return;
        for (let side = -1; side <= 1; side += 2) {
          // two leaves of one door: each turns on its outer edge, towards us
          const edge = side * 66 * big;
          const turn = 1 - opened;
          ctx.save();
          ctx.translate(edge + strike * side + side * 9 * opened, CY + strike);
          ctx.transform(Math.max(0.02, turn), side * -0.16 * opened, 0, 1, 0, 0);
          ctx.translate(-edge, 0);
          ctx.beginPath();
          ctx.rect(side < 0 ? -70 * big : 0, -70 * big, 70 * big, 140 * big);
          ctx.clip();
          h.pic('buddy/clockprince_xdial', 0, 0, 0, big);
          if (t < OPEN + 0.02) {
            // from three minutes to twelve, five ticks
            const n = Math.min(5, t / 0.3);
            const move = Math.floor(n) + easeOutBack(Math.min(1, (n % 1) * 3.2), 2.8);
            const left = 1 - Math.min(1, move / 5);
            h.pic('buddy/clockprince_xhand', 0, 0, -0.16 * left, 0.72 * big, 0.62 * big);
            h.pic('buddy/clockprince_xhand', 0, 0, -1.9 * left, 0.8 * big, 0.98 * big);
          }
          ctx.restore();
        }
      }

      return play(s, {
        seconds: 6,
        moments: [1.2, 3.1, 5.6],
        glow: '#FFC860',
        colours: ['#FFD35C', '#FF4A62', '#7FB0FF', '#FFF0C0'],
        cues: [
          [0.02, (h) => h.stage.sound('introDusk')],
          ...[0.3, 0.6, 0.9, 1.2, 1.5].map((when) => [when, (h: Hatch) => (h.stage.sound('tick'), h.stage.buzz(6))] as const),
          [TWELVE, (h) => {
            h.stage.sound('radiantChime');
            h.stage.buzz([24, 40, 24]);
            h.burst('ring', 1, 0, CY, 0, 0, 78, 0.7, 0);
            h.burst('spark', 18, 0, CY, 120, 70, 5, 0.8, 0, 100);
          }],
          [OPEN, (h) => h.stage.sound('vaultDoor')],
          [2.35, (h) => (h.stage.sound('introRise'), h.stage.light(0.22), h.burst('spark', 16, 0, -50, 130, 90, 5, 0.9, 3, 60))],
          [3.25, (h) => (h.stage.sound('buddyHatch'), h.stage.buzz(18), h.burst('dust', 10, 0, 0, 120, 14, 10, 0.6, 0, 50))],
          [CROWN, (h) => {
            h.stage.sound('placeSeal');
            h.stage.buzz([30, 20, 50]);
            h.burst('ring', 1, -2, -78, 0, 0, 40, 0.6, 0);
            h.burst('spark', 16, -2, -80, 120, 80, 5, 0.8, 0, 30);
          }],
          [4.32, (h) => (h.stage.sound('perkFull'), h.burst('ring', 1, 8, -25, 0, 0, 30, 0.6, 1))],
          [4.94, (h) => (h.stage.sound('buddyCall'), h.burst('spark', 18, 0, -60, 150, 110, 6, 1, 0, 90), h.burst('ring', 1, 0, -50, 0, 0, 86, 0.8, 3))],
        ],
        draw: framed(s, { from: 3.0, to: 4.7, zoom: 1.28, tall: 126 }, (h, t) => {
          at = t;
          const was = ctx.globalAlpha;
          const dark = easeInOut(span(t, 0, 0.35));
          ctx.globalAlpha = was * dark;
          ctx.fillStyle = night;
          ctx.fillRect(-half, top, half * 2, low - top);
          for (let i = 0; i < 40; i++) {
            const a = dark * (0.45 + 0.4 * Math.sin(t * 2.4 + stars[i * 3 + 2]!));
            h.shine(stars[i * 3]! * half, top + stars[i * 3 + 1]! * (-top - 20), i % 4 ? 1.6 : 3.2, a, i % 3 ? 2 : 3);
          }
          ctx.globalAlpha = was;
          const opened = easeInOut(span(t, OPEN, 2.85));
          const gone = span(t, 2.36, 2.62);
          const lit = easeOutCubic(span(t, OPEN, 2.7));
          // behind the door: the works of the palace, turning, in gold light
          if (lit > 0) {
            ctx.globalAlpha = was * lit;
            ctx.save();
            ctx.translate(0, 2);
            ctx.scale(1, 0.24);
            ctx.translate(0, -4);
            ctx.fillStyle = floor;
            ctx.beginPath();
            ctx.arc(0, 4, 90, 0, TAU);
            ctx.fill();
            ctx.restore();
            ctx.globalAlpha = was;
            h.shine(0, CY, 104, lit * (0.95 - 0.35 * span(t, 3, 4)), 0);
            const works = lit * (1 - 0.5 * span(t, 2.9, 3.6));
            h.pic('buddy/clockprince_wheel', -52, -56 + 10 * (1 - lit), t * 0.7, 0.8, 0.8, works * 0.85, 0, -47);
            h.pic('buddy/clockprince_wheel', 56, -64 + 10 * (1 - lit), -t * 0.9 + 0.2, 0.62, 0.62, works * 0.85, 0, -47);
            h.pic('buddy/clockprince_wheel', 34, 12, t * 1.1, 0.46, 0.46, works * 0.85, 0, -47);
          }
          // the hour in light, behind him for good
          const hour = easeOutBack(span(t, 4.86, 5.3), 1.4);
          if (hour > 0) {
            h.pic('buddy/clockprince_halo', 0, -12, 0.25 * (1 - hour) + t * 0.05, 1.34 * hour, undefined, Math.min(1, hour), 0, -50);
            h.pic('buddy/clockprince_halohand', 0, -12, TAU * easeInOut(span(t, 4.9, 5.8)), 1.5 * hour, undefined, Math.min(1, hour) * 0.9, 0, -50);
          }
          if (t > 2.2) {
            const come = easeOutCubic(span(t, 2.2, 3.3));
            const big = 0.5 + 0.5 * come;
            // the figure of a chime: round and round on its plate, slower and slower
            const turns = TAU * 2 * (1 - easeOutCubic(span(t, 2.2, 3.35)));
            const wide = Math.cos(turns);
            lids[4] = t < 3.4 ? 1 : 1 - easeInOut(span(t, 4.24, 4.36)) + hold(span(t, 5.5, 5.66), 0.4);
            grin[4] = easeOutBack(span(t, 4.94, 5.08));
            const cheer = span(t, 4.86, 5.04) * (1 - easeInOut(span(t, 5.62, 5.9)));
            const hop = Math.sin(span(t, 4.88, 5.24) * Math.PI) * 12;
            // the crown comes down a ray of light by itself
            const fall = span(t, 3.3, CROWN);
            const high = 92 * (1 - fall * fall);
            const down = fall >= 1 ? jolt(t, CROWN, 0.3, 3) * -3 : 0;
            set5(hat, 0, -high + down, 0.25 * Math.sin(t * 5) * (1 - fall), fall > 0 ? 1 : 0);
            if (fall > 0 && t < 4.6) {
              ctx.globalAlpha = was * Math.min(1, fall * 4) * (1 - span(t, 4.2, 4.6));
              ctx.fillStyle = ray;
              ctx.beginPath();
              ctx.moveTo(-15, -72);
              ctx.lineTo(-40, -210);
              ctx.lineTo(36, -210);
              ctx.lineTo(13, -72);
              ctx.fill();
              ctx.globalAlpha = was;
            }
            h.shade(0, 0, 40 * big, hop);
            const sink = jolt(t, CROWN, 0.3, 2) * 0.05;
            ctx.save();
            ctx.globalAlpha = was * span(t, 2.2, 2.5);
            ctx.translate(0, -8 * (1 - come));
            ctx.scale(wide * (1 + sink), 1 - sink);
            h.buddy(act, 0, -hop, cheer > 0 ? 'cheer' : 'idle', 'idle', cheer > 0 ? cheer : 1, t, big);
            ctx.restore();
            if (t > 4.3) h.shine(10, -25 - hop, 24 * pulse(((t - 4.3) / 0.62) % 1), 0.55 * span(t, 4.3, 4.45), 1);
          }
          if (gone < 1) {
            ctx.globalAlpha = was * Math.min(1, dark * 1.4) * (1 - gone);
            clock(h, t, opened);
            // light through the crack before the leaves move
            const crack = span(t, TWELVE + 0.05, OPEN + 0.1) * (1 - span(t, OPEN + 0.1, OPEN + 0.5));
            if (crack > 0) {
              ctx.globalAlpha = was * crack;
              ctx.fillStyle = '#FFF2C0';
              ctx.fillRect(-0.5 - crack, CY - 60, 1 + 2 * crack, 120);
              h.shine(0, CY, 70, crack * 0.9, 0);
            }
            ctx.globalAlpha = was;
          }
        }),
      });
    },
  },
};

/** One minute goes by at the rock: a dial of light, its hand once round, small gears thrown off, and a heartbeat. */
function strike(ctx: Ctx, x: number, y: number, age: number, r: number): void {
  const p = clamp(age / 0.62, 0, 1);
  if (p >= 1) return;
  const out = easeOutCubic(p);
  const fade = 1 - p * p * p;
  const R = r * (0.3 + 0.62 * out);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = fade * 0.95;
  ctx.strokeStyle = '#FFB52E';
  ctx.lineWidth = r * 0.055 * (1 - 0.7 * p);
  ctx.beginPath();
  ctx.arc(x, y, R, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = '#FFF2C4';
  ctx.lineWidth = r * 0.03;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const q = i % 3 ? 0.88 : 0.76;
    ctx.moveTo(x + Math.cos(a) * R * q, y + Math.sin(a) * R * q);
    ctx.lineTo(x + Math.cos(a) * R * 0.95, y + Math.sin(a) * R * 0.95);
  }
  ctx.stroke();
  // the hand, and the light it leaves behind
  const turn = -Math.PI / 2 + TAU * easeInOut(clamp(p / 0.7, 0, 1));
  ctx.fillStyle = 'rgba(255,190,70,0.13)';
  for (let i = 1; i <= 4; i++) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, R * 0.8, turn - 0.24 * i, turn);
    ctx.fill();
  }
  ctx.lineWidth = r * 0.045;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(turn) * R * 0.8, y + Math.sin(turn) * R * 0.8);
  ctx.stroke();
  ctx.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 6; i++) {
    const a = -0.35 - (i / 5) * 2.45;
    const far = r * (0.35 + (0.75 + 0.16 * (i % 3)) * out);
    const gx = x + Math.cos(a) * far;
    const gy = y + Math.sin(a) * far + r * 0.75 * p * p;
    const q = r * (0.12 + 0.045 * (i % 3)) * (1 - 0.5 * p);
    ctx.globalAlpha = Math.min(1, (1 - p) * 2.6);
    gearPath(ctx, gx, gy, q, 8, (i % 2 ? 7 : -7) * p + i);
    ctx.fillStyle = i % 3 === 1 ? '#D6E2F6' : '#FFC23A';
    ctx.strokeStyle = '#4A2206';
    ctx.lineWidth = r * 0.022;
    ctx.stroke();
    ctx.fill('evenodd');
  }
  const beat = hold(clamp(p / 0.55, 0, 1), 0.4);
  if (beat > 0) {
    ctx.globalAlpha = beat;
    heartPath(ctx, x, y, r * 0.2 * beat * (1 + 0.25 * Math.sin(p * 18)));
    ctx.fillStyle = '#FF2E4C';
    ctx.strokeStyle = '#FFE0C0';
    ctx.lineWidth = r * 0.03;
    ctx.stroke();
    ctx.fill();
  }
  ctx.restore();
}

const clockprince: BuddySkin = {
  id: 'clockprince',
  buddy: 'pip',
  name: 'The Clockwork Prince',
  blurb: 'Always on time. His ruby heart keeps the beat.',
  rarity: 'LEGENDARY',
  module: prince,
  strike,
  debut: prince.hatch,
};
export default clockprince;
