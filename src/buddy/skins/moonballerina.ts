/** The Moonlight Dancer: Button as the silver figure of a music box, on her turntable under a moon of her own. */
import {
  acting, at, B, breath, chance, clamp, easeInOut, easeOutBack, easeOutCubic, FOLDED, habit, hold, jolt, partsOf, play, put, row, size, smooth, span, starPath,
  TAU, type Hatch, type Row,
} from './_kitB';
import type { BuddyModule, Pose, SetPart } from '../types';
import type { BuddySkin } from './types';

const ID = 'moonballerina';
const N = 8;

/** What changes its size while she lives. `figure` is all of her but the moon and the turntable. */
interface Stage { figure: Row; moon: Row; key: Row; tutu: Row; swirl: Row; twinkA: Row; twinkB: Row; spin: Row[] }
const stage = (): Stage => ({
  figure: row(), moon: row(), key: row(), tutu: row(), swirl: row(0), twinkA: row(0), twinkB: row(0), spin: Array.from({ length: N }, () => row(0)),
});
const rowsOf = (s: Stage) => ({
  moon: s.moon, key: s.key, tutu: s.tutu, swirl: s.swirl, twinkA: s.twinkA, twinkB: s.twinkB, ...Object.fromEntries(s.spin.map((r, i) => [`spin${i}`, r])),
});
const own = stage();

/** Shows her from the side she has turned to: one of eight pictures, or none (below zero) and her parts instead. */
function turned(s: Stage, turns: number): void {
  const i = turns < 0 ? -1 : Math.floor(turns * N) % N;
  for (let k = 0; k < N; k++) size(s.spin[k]!, k === i ? 1 : 0);
  size(s.figure, i < 0 ? 1 : 0);
}

function nod(set: SetPart, turn: number, dx = 0, dy = 0): void {
  set('head', dx, dy, turn);
}

/** Up on her toes the whole time: a breath, a slow arm, a skirt that follows, the key that runs down. */
function alive(t: number, set: SetPart, s: Stage): void {
  turned(s, -1);
  size(s.swirl, 0);
  const b = breath(t, 3.2);
  set('aura', 0.5 * breath(t, 6.4), 0, 0.012 * breath(t, 6.4));
  set('body', 0, -0.7 * b, 0);
  set('tutu', 0, -0.7 * breath(t - 0.25, 3.2), 0.014 * breath(t - 0.5, 6.4));
  size(s.tutu, 1 + 0.012 * breath(t - 0.4, 3.2), 1 - 0.045 * breath(t - 0.4, 3.2));
  nod(set, 0.022 * breath(t - 0.6, 6.4), 0, -1.0 * breath(t - 0.2, 3.2));
  set('armL', 0, -0.6 * b, 0.13 * breath(t - 0.7, 3.2));
  set('armR', 0, -0.6 * b, -0.05 * breath(t - 0.9, 3.2));
  set('tail', 0, 0, 0.07 * breath(t, 4.1) + 0.03 * breath(t, 1.9));
  // the key goes round: narrow, wide, narrow
  size(s.key, 0.24 + 0.76 * Math.abs(Math.cos(t * 1.5)), 1);
  // the moon hangs behind her on nothing at all
  set('moon', 0.8 * breath(t, 7), 1.6 * breath(t - 1, 4.6), 0.03 * breath(t, 7));
  const flick = habit(t, 4.3, 0.36);
  if (flick >= 0) set(Math.floor(t / 4.3) % 2 ? 'headEarL' : 'headEarR', 0, 0, -0.14 * Math.sin(flick * TAU));
  for (let i = 0; i < 2; i++) {
    const long = 1.9 + 0.7 * i;
    const n = Math.floor(t / long + 0.45 * i);
    const p = (t / long + 0.45 * i) % 1;
    const a = 0.9 + 4.4 * chance(n, i + 2);
    at(i ? s.twinkB : s.twinkA, 2 + 47 * Math.cos(a), -4 - 47 * Math.sin(a), 0.6 * p);
    size(i ? s.twinkB : s.twinkA, Math.sin(Math.min(1, p * 1.6) * Math.PI) * (0.55 + 0.45 * chance(n, 8)));
  }
}

/** Knees, two turns, arms open again. k runs 0 to 1. */
function pirouette(k: number, set: SetPart, s: Stage, turns = 2): void {
  const dip = Math.sin(clamp(k / 0.16, 0, 1) * Math.PI);
  set('aura', 0, 2.2 * dip, 0);
  set('armL', 0, 0, 0.5 * smooth(k / 0.16));
  set('armR', 0, 0, -0.4 * smooth(k / 0.16));
  const go = (k - 0.14) / 0.68;
  if (go > 0 && go < 1) {
    // quick at first, then it runs out like a top
    turned(s, turns * (1 - (1 - go) ** 1.5) * 0.9999);
    size(s.swirl, Math.sin(go * Math.PI) ** 0.5 * (Math.floor(go * 9) % 2 ? -1 : 1) * (0.9 + 0.2 * go), 0.8 + 0.4 * go);
    at(s.swirl, 0, 12 - 26 * go);
    if (s.swirl[3] < 0) at(s.swirl, 0, 10 - 26 * go), (s.swirl[3] = -s.swirl[3] * 0.92);
    size(s.moon, 1 + 0.03 * Math.sin(go * Math.PI));
  } else {
    size(s.moon, 1);
    const land = clamp((k - 0.82) / 0.18, 0, 1);
    if (land > 0) {
      set('armL', 0, 0, 0.6 * (1 - land));
      set('armR', 0, 0, -0.5 * (1 - land));
      size(s.tutu, 1 + 0.08 * Math.sin(land * TAU) * (1 - land), 1 - 0.2 * Math.sin(land * TAU) * (1 - land));
    }
  }
}

/** Her moon, her turntable and the pictures of a turn stand by themselves; all the rest goes with her toes. */
const kit = { ...rowsOf(own), lids: FOLDED, grin: FOLDED } as const;
const module: BuddyModule = {
  id: ID,
  pack: `buddy-${ID}`,
  size: 0.98,
  parts: partsOf(B, ID, [
    ['moon', null], ['twinkA', null], ['twinkB', null], ['aura', null, 'aura'], ['base', null], ['tail', 'aura'], ['key', 'aura'], ['legL', 'aura'], ['legR', 'aura'],
    ['headEarL', 'aura'], ['headEarR', 'aura'], ['body', 'aura'], ['tutu', 'body'], ['armL', 'body'], ['armR', 'body'], ['head', 'aura'], ['lids', 'head'], ['grin', 'head'],
    ['needle', 'armR'], ['hand', 'armR'], ...Array.from({ length: N }, (_, i) => [`spin${i}`, null] as const), ['swirl', null, 'effect'],
  ]),
  poses: {
    idle: { ...kit, aura: own.figure },
    blink: { ...kit, aura: own.figure, lids: [0, 0, 0] },
    windup: {
      ...kit, aura: [-9, 2, -0.15], lids: [0, 0, 0, 1, 0.3], armR: [-2, -2, -0.35], needle: [-10, 0, 0.75], armL: [0, 0, 0.55], legL: [3, 0, 0.1], legR: [2, 0, -0.14],
      tail: [0, 0, 0.25], head: [0, 1, 0.06],
    },
    hit: {
      // an arabesque with a point to it
      ...kit, aura: [4, 1, 0.2], armR: [0, -4, -0.22], needle: [-22, 2, 1.16], armL: [0, 0, 0.85], legL: [-3, -2, 1.15], legR: [2, 0, -0.2], tail: [0, 0, -0.35], head: [2, 0, -0.08],
    },
    cheer: {
      ...kit, aura: [0, -9, -0.02], grin: [0, 0, 0], armL: [1, -2, 1.05], armR: [0, -3, -0.85], needle: [0, 0, 0.45], legL: [-1, 0, 0.5], legR: [1, 0, -0.28], tail: [0, 0, 0.3],
      headEarL: [0, 0, -0.09], headEarR: [0, 0, 0.09], head: [0, -1, -0.04],
    },
  },
  tip: [77, -33],
  live(t, set) {
    alive(t, set, own);
    // now and then the music takes her once round
    const p = habit(t, 11, 1.25, 0.6);
    if (p >= 0) pirouette(p, set, own, 2);
    else {
      const l = habit(t, 6.5, 2, 0.15);
      if (l >= 0) {
        // she follows her own hand with her eyes
        const k = hold(l, 0.3);
        nod(set, -0.09 * k, -1.6 * k, 0);
        set('armL', 0, -1 * k, 0.3 * k);
      }
    }
  },
  trick(t, set) {
    pirouette(t / 0.8, set, own, 2);
  },
  hatch: undefined as never,
};

/** A crescent of moonlight cut into the air, and the stars that fall out of it. */
function strike(ctx: CanvasRenderingContext2D, x: number, y: number, age: number, r: number): void {
  if (age < 0 || age > 0.68) return;
  const was = ctx.globalAlpha;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalCompositeOperation = 'lighter';
  const open = easeOutCubic(clamp(age / 0.2, 0, 1));
  const fade = 1 - smooth((age - 0.24) / 0.4);
  ctx.save();
  ctx.rotate(-0.9 + 0.8 * open);
  for (let j = 0; j < 3; j++) {
    const q = r * (0.98 - 0.05 * j) * (0.6 + 0.5 * open);
    ctx.globalAlpha = was * fade * (j ? 0.95 : 0.5);
    ctx.fillStyle = j === 0 ? '#3E62E0' : j === 1 ? '#A9C6FF' : '#FFFDF0';
    const a = (0.5 + 1.05 * open) * (1 - 0.06 * j);
    const thin = [1.05, 1.38, 1.66][j]! + 0.3 * (1 - fade);
    ctx.beginPath();
    ctx.arc(0, 0, q, Math.PI - a, Math.PI + a);
    ctx.quadraticCurveTo(-q * thin, 0, q * Math.cos(Math.PI - a), q * Math.sin(Math.PI - a));
    ctx.fill();
  }
  ctx.restore();
  for (let i = 0; i < 9; i++) {
    const p = clamp((age - 0.05 - 0.02 * i) / 0.44, 0, 1);
    if (p <= 0 || p >= 1) continue;
    const a = -2.7 + 2.6 * chance(i, 4);
    const far = r * (0.45 + 0.95 * chance(i, 6)) * easeOutCubic(p);
    ctx.globalAlpha = was * Math.sin(p * Math.PI);
    ctx.fillStyle = i % 3 === 0 ? '#FFE6A6' : i % 3 === 1 ? '#FFFFFF' : '#B9CCFF';
    starPath(ctx, Math.cos(a) * far, Math.sin(a) * far + r * 0.7 * p * p, r * (0.1 + 0.1 * chance(i, 9)) * (1 - 0.4 * p), 0.26, 4, p * 1.4 + i);
    ctx.fill();
  }
  ctx.restore();
}

const MIDDLE = -37;
const OPEN = 1.35;
const LEAP = 4.0;
const LAND = 4.5;
const debut: BuddyModule['hatch'] = {
  seconds: 6.4,
  assets: ['box', 'lid', 'mirror', 'note', 'key', 'moon', 'swirl', ...Array.from({ length: N }, (_, i) => `spin${i}`)].map((n) => `buddy/${ID}_${n}`),
  build(s) {
    const { ctx, w, h: high } = s;
    const k = Math.min(w / 184, (high * 0.94) / 178);
    const half = w / 2 / k + 2;
    const top = -(high * 0.5 + 72 * k) / k - 2;
    const low = (high * 0.5 - 72 * k) / k + 2;
    const night = ctx.createLinearGradient(0, top, 0, low);
    night.addColorStop(0, '#070A2C');
    night.addColorStop(0.6, '#1B2468');
    night.addColorStop(1, '#0B0E36');
    const beam = ctx.createLinearGradient(0, MIDDLE, 0, top);
    beam.addColorStop(0, 'rgba(236,242,255,0.75)');
    beam.addColorStop(0.5, 'rgba(160,190,255,0.28)');
    beam.addColorStop(1, 'rgba(120,150,255,0)');
    const own2 = stage();
    const base = row(0);
    let now = 0;
    let bow = 0;
    const act: BuddyModule = acting(module, (t, set) => {
      alive(t, set, own2);
      size(own2.moon, easeOutBack(span(now, LAND + 0.02, LAND + 0.5), 1.25));
      size(base, easeOutBack(span(now, LAND - 0.04, LAND + 0.2), 1.3));
      if (now < LAND + 0.4) size(own2.twinkA, 0), size(own2.twinkB, 0);
      // a curtsy: down on one knee, the arm out, the head low
      set('aura', -2 * bow, 3.4 * bow, 0.05 * bow);
      set('legL', 0, 0, 0.5 * bow);
      set('armL', 0, 2 * bow, -0.5 * bow);
      set('armR', 0, 2 * bow, 0.3 * bow);
      nod(set, 0.16 * bow, 2 * bow, 3 * bow);
      const land = jolt(now, LAND, 0.4, 2);
      size(own2.tutu, own2.tutu[3] * (1 + 0.1 * land), own2.tutu[4] * (1 - 0.3 * land));
    }, Object.fromEntries((Object.keys(module.poses) as Pose[]).map((p) => {
      const parts = { ...module.poses[p], ...rowsOf(own2), base };
      return [p, p === 'idle' || p === 'blink' ? { ...parts, aura: own2.figure } : parts];
    })));
    delete act.trick;

    return play(s, {
      seconds: 6.4,
      moments: [1.0, 3.2, 6.3],
      glow: '#7C94F4',
      colours: ['#DCE8FF', '#FFE2A2', '#FFB4CC', '#8FB4F4'],
      cues: [
        [0.05, (h) => h.stage.sound('radiantHush')],
        ...[0.42, 0.68, 0.94].map((q) => [q, (h: Hatch) => (h.stage.sound('tick'), h.stage.buzz(6))] as const),
        [OPEN, (h) => {
          h.stage.sound('chestOpen');
          h.stage.buzz(16);
          h.burst('spark', 18, 0, MIDDLE - 4, 60, 120, 5, 1.1, 0, 60);
        }],
        ...[1.9, 2.25, 2.6, 2.95].map((q, i) => [q, (h: Hatch) => (h.stage.sound('radiantChime'), h.burst('spark', 6, 0, -70 - 8 * i, 80, 40, 4, 0.9, i % 4, 50))] as const),
        [3.2, (h) => h.stage.sound('introRise')],
        [LEAP, (h) => {
          h.stage.sound('skinLegendary');
          h.stage.buzz([16, 30, 30]);
          h.burst('ring', 1, 0, -84, 0, 0, 70, 0.5, 0);
          for (let c = 0; c < 3; c++) h.burst('spark', 9, 0, -84, 150, 110, 5.5, 1.1, c, 40);
        }],
        [LAND, (h) => (h.stage.sound('buddyHatch'), h.stage.buzz(20), h.burst('spark', 14, 0, -4, 130, 30, 5, 0.8, 0, 50), h.burst('ring', 1, 0, -2, 0, 0, 50, 0.4, 1))],
        [5.72, (h) => (h.stage.sound('buddyCall'), h.burst('spark', 20, 0, -100, 120, 60, 5, 1.2, 1, 110))],
      ],
      draw(h, t) {
        now = t;
        const was = ctx.globalAlpha;
        ctx.globalAlpha = was * 0.93 * easeInOut(span(t, 0, 0.4));
        ctx.fillStyle = night;
        ctx.fillRect(-half, top, half * 2, low - top);
        // a sky, star by star
        const sky = span(t, 0.1, 1.3);
        for (let i = 0; i < 46; i++) {
          const on = clamp(sky * 1.6 - chance(i, 1) * 0.6, 0, 1);
          if (on <= 0) continue;
          const tw = 0.55 + 0.45 * Math.sin(t * (1.5 + 2 * chance(i, 2)) + i);
          ctx.globalAlpha = was * on * tw;
          ctx.fillStyle = i % 5 ? '#E4ECFF' : '#FFE6B0';
          const r = (i % 7 === 0 ? 2.6 : 1.1) * (0.7 + 0.5 * chance(i, 3));
          starPath(ctx, -half + 2 * half * chance(i, 4), top + (low - top) * 0.78 * chance(i, 5), r, 0.3, 4);
          ctx.fill();
        }
        ctx.globalAlpha = was;

        const open = span(t, OPEN - 0.1, OPEN + 0.35);
        const away = easeInOut(span(t, LEAP + 0.05, LEAP + 0.5));
        const ringing = Math.sin(t * 30) * 0.004 * span(t, 0.4, 1.2) * (1 - open);
        const y = 4 + 20 * away;
        const seen = span(t, 0.05, 0.4) * (1 - away);
        h.shine(0, -64, 90, 0.5 * open * (1 - 0.3 * away), 3);
        // the moon comes up behind the lid and stays there until she takes it with her
        const rise = easeInOut(span(t, 2.0, 3.6));
        if (rise > 0 && t < LAND + 0.2) {
          const gone = 1 - span(t, LEAP + 0.2, LAND + 0.2);
          h.shine(0, -30 - 66 * rise, 66 + 3 * Math.sin(t * 3), 0.7 * rise * gone, 1);
          put(h, `buddy/${ID}_moon`, -3, -26 - 66 * rise, 0, -62, 0.5 * (1 - rise) + 0.06 * Math.sin(t * 2), 0.94, 0.94, Math.min(1, rise * 2) * gone);
        }
        if (seen > 0) {
          h.shade(0, y, 52, 0);
          // the lid goes up and over: first its top grows flat, then the mirror inside it stands up
          const c = Math.cos(easeInOut(open) * Math.PI * 0.94);
          if (c <= 0) h.pic(`buddy/${ID}_mirror`, 0, y, ringing, 1, -c, seen, 0, -40);
          if (open > 0.4) {
            const lit = (0.55 + 0.1 * Math.sin(t * 7)) * span(open, 0.4, 1) * seen;
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = was * lit;
            ctx.fillStyle = beam;
            ctx.beginPath();
            ctx.moveTo(-32, MIDDLE + 2);
            ctx.lineTo(-62, top);
            ctx.lineTo(62, top);
            ctx.lineTo(32, MIDDLE + 2);
            ctx.fill();
            ctx.globalCompositeOperation = 'source-over';
            ctx.globalAlpha = was;
          }
          const up = easeInOut(span(t, OPEN + 0.25, 2.5));
          if (up > 0 && t < LEAP) {
            // she turns as she comes up, slowly at first, and at last so fast that she is only light
            const u = Math.max(0, t - OPEN - 0.25);
            const turns = 0.55 * u + 0.34 * u * u * u * 0.42;
            const i = Math.floor(turns * N) % N;
            const blur = span(t, 3.3, LEAP);
            const size2 = 0.72;
            const fy = MIDDLE + 3 + 60 * (1 - up) - 5 * blur;
            h.shine(0, fy - 48, 44 + 12 * blur, 0.45 + 0.45 * blur, 0);
            ctx.save();
            // nothing of her shows below the edge of the box
            ctx.beginPath();
            ctx.rect(-half, top, half * 2, MIDDLE + 5 - top);
            ctx.clip();
            put(h, `buddy/${ID}_spin${i}`, 0, fy, 0, 0, 0, size2 * (1 - 0.06 * blur), size2 * (1 + 0.05 * blur));
            ctx.restore();
            if (blur > 0) for (let j = 0; j < 2; j++) {
              const q = (t * 2.2 + j * 0.5) % 1;
              put(h, `buddy/${ID}_swirl`, 0, fy - 4 - 70 * q, 0, -30, 0, (j ? -1 : 1) * size2 * (1.1 - 0.4 * q), size2, Math.sin(q * Math.PI) * blur);
            }
          }
          h.pic(`buddy/${ID}_box`, 0, y, ringing, 1, 1, seen);
          if (c > 0) h.pic(`buddy/${ID}_lid`, 0, y, ringing, 1, 0.12 + 0.88 * c, seen, 0, -39);
          // the key in its side, a click at a time
          const click = [0.42, 0.68, 0.94].reduce((n, q) => n + easeOutBack(span(t, q, q + 0.16), 1.6), 0) + 0.5 * Math.max(0, t - OPEN);
          put(h, `buddy/${ID}_key`, 48, y - 24, -21, -48, 1.35, 0.95 * (0.2 + 0.8 * Math.abs(Math.cos(click * 1.3))), 0.95, seen);
        }
        // the tune, as one sees it
        for (let i = 0; i < 7; i++) {
          const p = (t - OPEN - 0.3 - i * 0.36) / 1.9;
          if (p <= 0 || p >= 1) continue;
          const side = i % 2 ? 1 : -1;
          put(h, `buddy/${ID}_note`, side * (16 + 44 * easeOutCubic(p)) + 7 * Math.sin(p * 7 + i), MIDDLE - 6 - 88 * p, 0, -46, 0.3 * Math.sin(p * 8 + i), side * 0.8, 0.8, Math.sin(p * Math.PI) ** 0.6);
        }
        if (t >= LEAP) {
          // out of the box in one great leap
          const j = span(t, LEAP, LAND);
          bow = hold(span(t, LAND + 0.28, 5.6), 0.28);
          const cheer = span(t, 5.62, 5.78);
          const hop = Math.sin(span(t, 5.62, 5.98) * Math.PI) * 8;
          const fy = (MIDDLE - 2) * (1 - j) * (1 - j) + 3 * (1 - (1 - j) * (1 - j)) - 40 * Math.sin(j * Math.PI) + jolt(t, LAND, 0.25, 1) * 2.4;
          h.shade(0, 4, 36, Math.max(0, -fy));
          h.shine(0, -64, 84, 0.5 * span(t, LAND, LAND + 0.4) + 0.2 * Math.sin(t * 2.4) * span(t, 5, 5.4), 3);
          const pose: Pose = j < 0.86 ? 'cheer' : cheer > 0 ? 'cheer' : bow > 0.55 ? 'blink' : 'idle';
          const from: Pose = j < 0.86 ? 'cheer' : cheer > 0 ? 'idle' : t < LAND + 0.2 ? 'cheer' : 'idle';
          const much = j < 0.86 ? 1 : cheer > 0 ? easeOutBack(cheer, 1.3) : t < LAND + 0.2 ? span(t, LAND - 0.07, LAND + 0.12) : span(bow, 0.55, 0.75);
          h.buddy(act, 0, fy - hop, pose, from, much, t, 0.74 + 0.28 * easeOutCubic(j), j < 1 ? -0.16 * Math.sin(j * TAU) : 0);
        }
        s.light(0.32 * (1 - span(t, LEAP, LEAP + 0.2)) * (t >= LEAP ? 1 : 0));
      },
    });
  },
};
module.hatch = debut;

const skin: BuddySkin = {
  id: ID,
  buddy: 'button',
  name: 'Moonlight Dancer',
  blurb: 'Wind her up once and the moon comes out to watch.',
  rarity: 'LEGENDARY',
  module,
  strike,
  debut,
};
export default skin;
