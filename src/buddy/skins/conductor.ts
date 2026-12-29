/** The Brass Conductor: a clockwork maestro in red lacquer. What he hears comes out of the horn on his back. */
import { acting, clamp, easeInOut, easeOutBack, easeOutCubic, jolt, play, span, TAU, type Hatch } from '../cast/_hatch';
import { breath, FOLDED, HALF, habit, hold, smooth } from '../cast/_kit';
import { partsOf } from '../cast/_kitNew';
import type { BuddyModule, SetPart } from '../types';
import * as B from './_boxesC';
import type { BuddySkin } from './types';

type Row = [dx: number, dy: number, turn: number, sx: number, sy: number];
const row = (sx = 1, sy = sx): Row => [0, 0, 0, sx, sy];
const NOTES = ['noteA', 'noteB', 'noteC'] as const;
const notes = NOTES.map(() => row(0));
const lids = row(1, 0);
const horn = row();
const LIVE = { ...Object.fromEntries(NOTES.map((n, i) => [n, notes[i]!])), horn };
/** The mouth of the horn, and the tip of the baton when he stands. */
const BELL = [-40, -100] as const;
const WAND = [62, -86] as const;
/** One beat, in seconds. */
const BEAT = 0.62;

/** A gold note, `s` seconds after it came out at x, y: it swells, sways and is gone at the top. */
function rise(set: SetPart, i: number, s: number, x: number, y: number, rows: readonly Row[], life = 1.7, out = 0): void {
  const u = s / life;
  const r = rows[i]!;
  if (u <= 0 || u >= 1) {
    r[3] = r[4] = 0;
    return;
  }
  const home = B.JOINT[`conductor_${NOTES[i]!}`]!;
  r[3] = r[4] = easeOutBack(Math.min(1, u * 5), 2) * (1 - smooth((u - 0.72) / 0.28)) * 1.15;
  set(NOTES[i]!, x + out * easeOutCubic(u) + 7 * Math.sin(u * 7 + i * 2) * u - home[0], y - 28 * easeOutCubic(u) - home[1], 0.3 * Math.sin(u * 9 + i));
}

/** Four in a bar: down, in, out, up. `size` is how large he beats it. */
function measure(t: number, size: number, set: SetPart): void {
  const bar = t / BEAT;
  const down = Math.max(0, Math.cos(bar * TAU)) ** 5;
  const a = (bar / 4) * TAU;
  set('armR', 1.5 * size * Math.sin(a), -1.5 * size * down, size * (0.16 * Math.sin(a * 2) - 0.1 * down));
  set('baton', 0, 0, size * (0.3 * Math.sin(a) + 0.24 * down));
  set('armL', 0, 0, size * (0.12 * Math.sin(a + 1) + 0.05 * down));
  set('body', 0.8 * size * Math.sin(a), 0.7 * down * size, 0.02 * size * Math.sin(a));
  set('head', 0, 0.8 * down * size, 0.05 * size * Math.sin(a + 0.6));
  set('tails', 0, 0, 0.07 * size * Math.sin(a - 0.8) + 0.03 * breath(t, 2.6));
  // the horn pants with the music
  set('horn', 0, 0, 0.03 * size * Math.sin(a - 0.5));
  horn[3] = horn[4] = 1 + 0.055 * size * down;
}

const module: BuddyModule = {
  id: 'conductor',
  pack: 'buddy-conductor',
  size: 1.06,
  parts: partsOf(B, 'conductor', [
    ['aura', null, 'aura'], ['tails', 'aura'], ['legL', 'aura'], ['legR', null], ['body', 'aura'], ['horn', 'body'], ['armL', 'body'], ['outfit', 'body', 'outfit'],
    ['armR', 'body'], ['head', 'body'], ['lids', 'head'], ['grin', 'head'],
    ['baton', 'armR'], ['hand', 'armR'], ...NOTES.map((n) => [n, null] as [string, null]),
  ]),
  poses: {
    idle: { ...LIVE, lids, grin: FOLDED },
    blink: { ...LIVE, grin: FOLDED },
    windup: {
      ...LIVE, aura: [-3, -2, -0.08], body: [0, 0, -0.07], head: [0, 0, 0.1], lids: HALF, grin: FOLDED, armR: [0, 0, -1.05], baton: [0, 0, -0.2],
      armL: [0, 0, 0.45], legL: [0, -2, 0.25], tails: [0, 0, 0.2], horn: [0, 0, -0.08, 0.94, 0.94],
    },
    hit: {
      ...LIVE, aura: [2, 0, 0.05], body: [0, 0, 0.08], head: [0, 1, 0.08], lids: FOLDED, armR: [0, 0, -0.25], baton: [0, 0, 1.9],
      armL: [0, 0, -0.35], legL: [0, 0, 0.2], tails: [0, 0, -0.28], horn: [0, 0, 0.08, 1.14, 1.14],
    },
    cheer: {
      ...LIVE, aura: [0, -5, 0], head: [0, -1, -0.1], lids: FOLDED, armR: [0, 0, -0.85], baton: [0, 0, 0.1], armL: [0, 0, 0.8], legL: [0, -2, 0.2], tails: [0, 0, 0.14], horn: [0, 0, -0.05, 1.1, 1.1],
    },
  },
  tip: [70, -28],
  live(t, set) {
    lids[4] = 0;
    for (const r of notes) r[3] = r[4] = 0;
    const p = habit(t, 11, 5.4, 0.45);
    if (p < 0) {
      measure(t, 0.55, set);
      return;
    }
    // he hears something nobody else does: eyes shut, larger and larger, and three notes leave the horn
    const s = p * 5.4;
    const full = hold(p, 0.22);
    measure(t, 0.55 + 0.75 * full, set);
    lids[4] = 0.92 * hold(p, 0.12);
    for (let i = 0; i < 3; i++) rise(set, i, s - 1.1 - i * BEAT, BELL[0], BELL[1], notes, 2, -12 + 14 * i);
  },
  trick(t, set) {
    // the last chord: once round with the baton, up on his toes, and gold notes go up from its tip
    const p = clamp(t / 0.8, 0, 1);
    const up = hold(p, 0.26);
    const go = easeInOut(p);
    set('armR', 0, -2 * up, -0.55 * up + 0.35 * Math.sin(go * TAU));
    set('baton', 0, 0, TAU * go);
    set('armL', 0, -2 * up, 0.8 * up);
    set('aura', 0, -9 * Math.sin(p * Math.PI), 0.05 * Math.sin(p * TAU));
    set('legR', 0, -6 * Math.sin(p * Math.PI), -0.12 * up);
    set('head', 0, -1.5 * up, -0.1 * up);
    set('tails', 0, 0, 0.35 * Math.sin(p * TAU));
    horn[3] = horn[4] = 1 + 0.16 * up;
    for (let i = 0; i < 3; i++) rise(set, i, t * 1.25 - 0.08 - i * 0.12, WAND[0] - 40 * i, WAND[1] - 8 - 7 * (i % 2), notes, 0.86, 14 - 18 * i);
  },
  hatch: {
    seconds: 6.6,
    assets: ['buddy/conductor_noteA', 'buddy/conductor_noteB', 'buddy/conductor_noteC'],
    build(s) {
      const { ctx, w, h: high } = s;
      const k = Math.min(w / 184, (high * 0.94) / 178);
      const half = w / 2 / k + 2;
      const top = -(high * 0.5 + 72 * k) / k - 2;
      const low = (high * 0.5 - 72 * k) / k + 2;
      const FAR = -20;
      const shades = (y0: number, y1: number, ...stops: [number, string][]): CanvasGradient => {
        const g = ctx.createLinearGradient(0, y0, 0, y1);
        for (const [a, c] of stops) g.addColorStop(a, c);
        return g;
      };
      const across = (...stops: [number, string][]): CanvasGradient => {
        const g = ctx.createLinearGradient(0, 0, 1, 0);
        for (const [a, c] of stops) g.addColorStop(a, c);
        return g;
      };
      const hall = shades(top, FAR, [0, '#0E0A2C'], [0.5, '#2A1450'], [1, '#6A2458']);
      const warm = shades(top, FAR, [0, '#3A1030'], [0.45, '#A03A38'], [1, '#FFB860']);
      const boards = shades(FAR, low, [0, '#8A4A2C'], [0.4, '#5A2A1E'], [1, '#1E0C14']);
      // a unit wide each: a fold of velvet, a pipe at rest, a pipe that sounds
      const fold = across([0, '#3C0412'], [0.28, '#A81028'], [0.46, '#E83C50'], [0.62, '#A01026'], [1, '#3C0412']);
      const pipe = across([0, '#3A2230'], [0.25, '#8A6048'], [0.4, '#C89A6A'], [0.6, '#74483C'], [1, '#2C1828']);
      const sung = across([0, '#9A5210'], [0.22, '#FFC848'], [0.4, '#FFF8D0'], [0.62, '#F0A828'], [1, '#8A4208']);
      const shut = shades(top, low, [0, 'rgba(16,0,14,0.7)'], [0.35, 'rgba(16,0,14,0.05)'], [0.8, 'rgba(16,0,14,0.15)'], [1, 'rgba(16,0,14,0.7)']);
      const spot = shades(top, 4, [0, 'rgba(255,240,200,0.06)'], [1, 'rgba(255,232,170,0.44)']);
      const TAPS = [1.2, 1.5, 1.8] as const;
      const OPEN = 2.15;
      const DOWN = 3.15;
      const LAST = 4.75;
      const N = 15;
      /** Pipe i sounds at this second: from both sides to the middle. */
      const sounds = (i: number): number => DOWN + 0.17 * (7 - Math.abs(i - 7));

      const own = NOTES.map(() => row(0));
      const eyes = row(1, 1);
      const bell = row();
      const mine = { ...Object.fromEntries(NOTES.map((n, i) => [n, own[i]!])), horn: bell };
      let at = 0;
      const act = acting(module, (t, set) => {
        const ready = easeOutBack(span(at, OPEN + 0.25, OPEN + 0.7), 1.3);
        const play_ = span(at, DOWN - 0.1, DOWN + 0.2) * (1 - span(at, LAST - 0.35, LAST));
        measure(at - DOWN, 0.4 + 1.1 * play_, set);
        bell[3] = bell[4] = horn[3] + 0.1 * jolt(at, DOWN, 0.4, 2) + 0.2 * jolt(at, LAST, 0.6, 2.5);
        // arms go up, everybody holds his breath
        const lift = ready * (1 - span(at, DOWN - 0.1, DOWN + 0.05)) + hold(span(at, LAST - 0.35, LAST + 0.02), 0.6);
        set('armR', 0, 0, -0.5 * lift);
        set('armL', 0, 0, 0.55 * lift);
        set('head', 0, 0, -0.06 * lift);
      }, {
        idle: { ...module.poses.idle, ...mine, lids: eyes },
        cheer: { ...module.poses.cheer, ...mine, aura: [0, 0, 0] },
      });
      /** A gold note with its middle at x, y. */
      const note = (h: Hatch, i: number, x: number, y: number, turn: number, size: number, alpha: number): void => {
        const j = B.JOINT[`conductor_${NOTES[i % 3]!}`]!;
        h.pic(`buddy/conductor_${NOTES[i % 3]!}`, x - j[0], y - j[1], turn, size, size, alpha, j[0], j[1]);
      };

      return play(s, {
        seconds: 6.6,
        moments: [1.9, 3.9, 6.2],
        glow: '#FFC24A',
        colours: ['#FFF3C4', '#FFC23A', '#FF5A5A', '#5CE8D8'],
        cues: [
          [0.05, (h) => h.stage.sound('radiantHush')],
          ...TAPS.map((a, i) => [a, (h: Hatch) => {
            h.stage.sound('tick');
            h.stage.buzz(10 + 6 * i);
            h.burst('spark', 6, 0, -70, 100, 70, 4, 0.5, 1, 6);
            h.burst('ring', 1, 0, -70, 0, 0, 26 + 10 * i, 0.4, 0);
          }] as const),
          [OPEN, (h) => (h.stage.sound('introSweep'), h.stage.buzz(20))],
          [DOWN, (h) => {
            h.stage.sound('introRise');
            h.stage.buzz([30, 20, 30]);
            h.burst('ring', 1, 60, -80, 0, 0, 80, 0.6, 0);
          }],
          ...[1, 3, 5].map((i) => [DOWN + 0.17 * i, (h: Hatch) => (h.stage.sound('radiantChime'), h.stage.buzz(8))] as const),
          [LAST, (h) => {
            h.stage.sound('introImpact');
            h.stage.sound('buddyHatch');
            h.stage.buzz([44, 24, 60]);
            h.burst('ring', 1, 0, -66, 0, 0, 150, 0.8, 0);
            h.burst('spark', 40, 0, -80, 280, 170, 5.6, 1.2, 1, 40);
          }],
          [5.4, (h) => (h.stage.sound('buddyCall'), h.burst('spark', 16, 0, -124, 170, 60, 4.8, 1, 0, 130))],
        ],
        draw(h, t) {
          at = t;
          const was = ctx.globalAlpha;
          const come = easeInOut(span(t, 0, 0.35));
          const open = easeInOut(span(t, OPEN, OPEN + 0.85));
          const all = easeOutCubic(span(t, LAST, LAST + 0.45));
          const boom = t < LAST ? 0 : 1 - span(t, LAST, LAST + 0.5);
          if (t > OPEN) {
            ctx.globalAlpha = was;
            ctx.fillStyle = hall;
            ctx.fillRect(-half, top, half * 2, FAR - top + 1);
            const lit = 0.45 * span(t, DOWN, LAST) + 0.55 * all;
            ctx.globalAlpha = was * lit;
            ctx.fillStyle = warm;
            ctx.fillRect(-half, top, half * 2, FAR - top + 1);
            ctx.globalAlpha = was;
            // the great organ: fifteen pipes, tallest at the sides, and each one jumps when it sounds
            const wide = (half * 2) / N;
            for (let i = 0; i < N; i++) {
              const far = Math.abs(i - 7) / 7;
              const on = sounds(i);
              const ring = t < on ? 0 : 1 - 0.45 * span(t, on, on + 0.7);
              const jump = 7 * jolt(t, on, 0.45, 2) + 9 * jolt(t, LAST, 0.6, 2);
              const tall = 84 + 62 * far ** 1.5 + 8 * (i % 2) + jump;
              const x = -half + wide * i;
              const y = FAR - 8;
              ctx.save();
              ctx.translate(x + wide * 0.07, y);
              ctx.scale(wide * 0.86, 1);
              for (let pass = 0; pass < 2; pass++) {
                const a = pass ? Math.max(ring, all) : 1;
                if (a <= 0) continue;
                ctx.globalAlpha = was * a;
                ctx.fillStyle = pass ? sung : pipe;
                ctx.beginPath();
                ctx.moveTo(0.32, 0);
                ctx.lineTo(0, -20);
                ctx.lineTo(0, -tall);
                ctx.ellipse(0.5, -tall, 0.5, 2.4, 0, Math.PI, TAU);
                ctx.lineTo(1, -20);
                ctx.lineTo(0.68, 0);
                ctx.fill();
              }
              ctx.globalAlpha = was * 0.85;
              ctx.fillStyle = '#2A0C18';
              ctx.beginPath();
              ctx.ellipse(0.5, -tall, 0.4, 1.7, 0, 0, TAU);
              ctx.moveTo(0.78, -24);
              ctx.ellipse(0.5, -24, 0.28, 4.6, 0, 0, Math.PI, true);
              ctx.fill();
              ctx.restore();
              // what the pipe sang goes up as a note
              const up = span(t, on, on + 1.5);
              if (up > 0 && up < 1) {
                if (ring > 0.6) h.shine(x + wide / 2, y - tall, 30, ring - 0.55, 1);
                note(h, i, x + wide / 2 + 6 * Math.sin(up * 7 + i), y - tall - 8 - 54 * easeOutCubic(up), 0.3 * Math.sin(up * 9 + i), 0.85, 1 - up * up);
              }
            }
            // carved rail before the pipes
            ctx.globalAlpha = was;
            ctx.fillStyle = '#5A1C24';
            ctx.fillRect(-half, FAR - 13, half * 2, 14);
            ctx.fillStyle = '#F0B848';
            ctx.fillRect(-half, FAR - 14, half * 2, 1.5);
            ctx.fillRect(-half, FAR - 1, half * 2, 1.2);
            ctx.beginPath();
            for (let x = -Math.floor(half / 14) * 14; x < half; x += 14) {
              ctx.moveTo(x + 5, FAR - 7);
              ctx.arc(x, FAR - 7, 3.2, 0, TAU);
            }
            ctx.fill();
            ctx.fillStyle = boards;
            ctx.fillRect(-half, FAR, half * 2, low - FAR);
            ctx.strokeStyle = '#1E0A10';
            ctx.lineWidth = 0.7;
            ctx.globalAlpha = was * 0.5;
            ctx.beginPath();
            for (let i = -9; i <= 9; i++) {
              ctx.moveTo(i * 13, FAR);
              ctx.lineTo(i * 34, low);
            }
            ctx.stroke();
            ctx.globalAlpha = was;
          } else {
            ctx.fillStyle = '#12061C';
            ctx.globalAlpha = was * come;
            ctx.fillRect(-half, top, half * 2, low - top);
            ctx.globalAlpha = was;
          }

          // one light looks for him along the curtain and finds the gap
          const seek = 1 - easeInOut(span(t, 0.2, 1.05));
          const cx = half * 0.75 * seek * Math.sin(t * 5);
          if (t > OPEN) {
            ctx.globalAlpha = was * (0.9 - 0.4 * all);
            ctx.fillStyle = spot;
            ctx.beginPath();
            ctx.moveTo(-12, top);
            ctx.lineTo(12, top);
            ctx.lineTo(54, 2);
            ctx.ellipse(0, 2, 54, 11, 0, 0, Math.PI);
            ctx.closePath();
            ctx.fill();
            ctx.globalAlpha = was;
          }
          s.light(0.28 * boom * boom);

          if (t > OPEN + 0.1) {
            const near = easeOutCubic(span(t, OPEN + 0.1, OPEN + 0.9));
            eyes[4] = 1 - easeOutBack(span(t, OPEN + 0.45, OPEN + 0.62), 1.1) + 0.9 * hold(span(t, DOWN + 0.3, LAST - 0.1), 0.15);
            const cheer = span(t, LAST - 0.04, LAST + 0.12) * (1 - span(t, 5.75, 6.0));
            const hop = 8 * Math.sin(span(t, LAST, LAST + 0.4) * Math.PI);
            h.shine(0, -66, 118, 0.3 + 0.5 * boom, 0);
            h.shade(-4, 1, 34, hop);
            const size = 0.9 + 0.2 * near;
            if (cheer > 0) h.buddy(act, -5, 1 - hop, 'cheer', 'idle', cheer, t, size);
            else h.buddy(act, -5, 1, 'idle', 'idle', 1, t, size);
          }
          // the last chord hangs in the air: notes in a wreath round him
          if (all > 0) {
            for (let i = 0; i < 9; i++) {
              const a = Math.PI * (1.03 + (0.94 * i) / 8) + 0.05 * Math.sin(t * 1.6 + i);
              const r = 0.35 + 0.65 * easeOutBack(span(t, LAST + 0.02 * i, LAST + 0.5 + 0.02 * i), 1.3);
              note(h, i, Math.cos(a) * 80 * r, -66 + Math.sin(a) * 74 * r + 2 * Math.sin(t * 2.4 + i), 0.16 * Math.sin(t * 2 + i), 0.95 * r, all);
            }
          }

          // the curtain, in folds, draws to both sides and stays there as a frame
          for (const side of [-1, 1]) {
            const n = 9;
            const span_ = (half + 2) * (1 - 0.83 * open);
            const each = span_ / n;
            for (let i = 0; i < n; i++) {
              const x = side < 0 ? -half - 1 + each * i : half + 1 - each * (i + 1);
              const sway = 1.6 * Math.sin(t * 2 + i * 0.8) * (0.3 + open * (1 - open) * 6);
              ctx.save();
              ctx.globalAlpha = was * come;
              ctx.transform(each * 1.06, 0, sway * 0.03, 1, x, 0);
              ctx.fillStyle = fold;
              ctx.fillRect(0, top, 1, low - top);
              ctx.restore();
            }
          }
          if (open < 1) {
            ctx.globalAlpha = was * come * (1 - open);
            ctx.fillStyle = shut;
            ctx.fillRect(-half, top, half * 2, low - top);
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.fillStyle = '#FFD890';
            // five discs, each a little smaller: a soft rim and no gradient made in motion
            for (let i = 0; i < 5; i++) {
              ctx.globalAlpha = was * come * (1 - open) * 0.075;
              ctx.beginPath();
              ctx.arc(cx, -66, 54 - i * 1.6, 0, TAU);
              ctx.fill();
            }
            ctx.restore();
            // a line of light in the gap: somebody taps his baton on the stand
            let tap = 0;
            for (const a of TAPS) if (t > a) tap = Math.max(tap, 1 - (t - a) / 0.28);
            h.shine(0, -70, 70, 0.8 * tap, 1);
            if (tap > 0) note(h, TAPS.filter((a) => t > a).length, 26 * (1 - tap) - 13, -86 - 26 * (1 - tap), 0.3 * tap, 0.5 + 0.5 * tap, tap);
          }
          ctx.globalAlpha = was * come;
          ctx.fillStyle = '#8A0E22';
          ctx.beginPath();
          ctx.moveTo(-half, top);
          ctx.lineTo(half, top);
          for (let i = 6; i > 0; i--) {
            const a = -half + (half * 2 * i) / 6;
            const b = a - half / 3;
            ctx.quadraticCurveTo((a + b) / 2, top + 34, b, top + 13);
          }
          ctx.fill();
          ctx.strokeStyle = '#F0B848';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(half, top + 13);
          for (let i = 6; i > 0; i--) {
            const a = -half + (half * 2 * i) / 6;
            const b = a - half / 3;
            ctx.quadraticCurveTo((a + b) / 2, top + 34, b, top + 13);
          }
          ctx.stroke();
          ctx.globalAlpha = was;
        },
      });
    },
  },
};

const conductor: BuddySkin = {
  id: 'conductor',
  buddy: 'automaton',
  name: 'Brass Conductor',
  blurb: 'One tap of his baton, and even the rocks come in on time.',
  rarity: 'LEGENDARY',
  module,
  strike(ctx, x, y, age, r) {
    const p = clamp(age / 0.66, 0, 1);
    if (p >= 1) return;
    // five lines of music spring round the blow, and gold notes sit down on them
    const was = ctx.globalAlpha;
    const out = easeOutCubic(p);
    const fade = 1 - p * p;
    ctx.save();
    ctx.translate(x, y);
    ctx.lineCap = 'round';
    const base = r * (0.34 + 0.3 * out);
    const gap = r * 0.075;
    const wave = (a: number): number => 1 + 0.06 * Math.sin(a * 6 - age * 16);
    for (let pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = pass ? '#FFF6CC' : '#C8501C';
      ctx.lineWidth = Math.max(0.8, r * (pass ? 0.018 : 0.045));
      ctx.globalAlpha = was * fade * (pass ? 1 : 0.6);
      ctx.beginPath();
      for (let j = 0; j < 5; j++) {
        const reach = Math.PI * 0.94 * Math.min(1, p * 3.4);
        for (let i = 0; i <= 26; i++) {
          const a = Math.PI * 1.03 + (reach * i) / 26;
          const q = (base + gap * j) * wave(a);
          if (i) ctx.lineTo(Math.cos(a) * q, Math.sin(a) * q);
          else ctx.moveTo(Math.cos(a) * q, Math.sin(a) * q);
        }
      }
      ctx.stroke();
    }
    for (let i = 0; i < 6; i++) {
      const pop = easeOutBack(clamp((p - 0.06 - i * 0.05) / 0.2, 0, 1), 2.4);
      if (pop <= 0) continue;
      const a = Math.PI * (1.1 + 0.16 * i);
      const q = (base + gap * (i * 2 % 5)) * wave(a) + r * 0.2 * p * p;
      const n = r * 0.085 * pop;
      ctx.save();
      ctx.globalAlpha = was * fade;
      ctx.translate(Math.cos(a) * q, Math.sin(a) * q);
      ctx.rotate(0.25 * Math.sin(age * 12 + i));
      for (let pass = 0; pass < 2; pass++) {
        const grow = pass ? 0 : r * 0.018;
        ctx.fillStyle = pass ? '#FFC93C' : '#7A2C08';
        ctx.beginPath();
        ctx.ellipse(0, 0, n * 1.05 + grow, n * 0.76 + grow, -0.4, 0, TAU);
        ctx.rect(n * 0.68 - grow, -n * 3.4 - grow, n * 0.32 + grow * 2, n * 3.3 + grow);
        ctx.rect(n * 0.68 - grow, -n * 3.4 - grow, n * 1.3 + grow * 2, n * 0.62 + grow * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
    ctx.globalAlpha = was;
  },
  debut: module.hatch,
};
export default conductor;
