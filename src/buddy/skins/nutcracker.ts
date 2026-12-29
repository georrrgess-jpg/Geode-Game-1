/** The Grand Marshal: a nutcracker in parade lacquer. Everything he does is exact, except what he does to nuts. */
import { acting, clamp, easeInOut, easeOutBack, easeOutCubic, jolt, play, span, TAU, type Hatch } from '../cast/_hatch';
import { breath, FOLDED, HALF, habit, hold, smooth } from '../cast/_kit';
import { partsOf } from '../cast/_kitNew';
import type { BuddyModule, SetPart } from '../types';
import * as B from './_boxesC';
import type { BuddySkin } from './types';

type Row = [dx: number, dy: number, turn: number, sx: number, sy: number];
const row = (sx = 1, sy = sx): Row => [0, 0, 0, sx, sy];
const LEAVES = ['leafA', 'leafB', 'leafC', 'leafD', 'leafE', 'leafF'] as const;
const leaf = LEAVES.map(() => row(0));
const nut = row();
const lids = row(1, 0);
const LIVE = { ...Object.fromEntries(LEAVES.map((n, i) => [n, leaf[i]!])), nut };

const noise = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
/** The way from the head of his mace to his teeth. */
const MOUTH = [-65, 27] as const;
/** Seconds a nut is in the air, and when a new one sits on the mace. */
const FLIGHT = 0.5;
const AGAIN = 2.3;

/** Gold leaf that comes down: `s` seconds after it was set free at x, y. */
function flutter(set: SetPart, s: number, x: number, y: number, wide: number, up: number, rows: readonly Row[] = leaf): void {
  for (let i = 0; i < 6; i++) {
    const home = B.JOINT[`nutcracker_${LEAVES[i]!}`]!;
    const life = 1.5 + 0.5 * noise(i);
    const u = s / life;
    if (u <= 0 || u >= 1) {
      rows[i]![3] = rows[i]![4] = 0;
      continue;
    }
    const out = 1 - (1 - Math.min(1, u * 2.4)) ** 2;
    const lx = x + (i / 5 - 0.5) * 2 * wide * out + 5 * Math.sin(s * 5 + i * 2);
    const ly = y - up * (0.6 + 0.6 * noise(i + 4)) * out + (up + 46) * u * u;
    const k = Math.min(1, (1 - u) * 5) * 1.05;
    rows[i]![3] = k * (0.25 + 0.75 * Math.abs(Math.cos(s * 6 + i)));
    rows[i]![4] = k;
    set(LEAVES[i]!, lx - home[0], ly - home[1], s * (i % 2 ? 2.6 : -2.2) + i);
  }
}
/** Up goes the nut, open goes the jaw. `s` runs in seconds from the throw. */
function feast(s: number, set: SetPart, n: Row = nut, rows: readonly Row[] = leaf): void {
  if (s < 0) {
    // he takes aim
    const aim = smooth((s + 0.35) / 0.35);
    set('armR', 0, 0, 0.12 * aim);
    set('head', 0, 0, -0.05 * aim);
    return;
  }
  const u = s / FLIGHT;
  if (u < 1) {
    set('nut', MOUTH[0] * u, MOUTH[1] * u - 62 * 4 * u * (1 - u) * 0.62, -u * 9);
    n[3] = n[4] = 1 - 0.32 * smooth((u - 0.55) / 0.45);
  } else {
    n[3] = n[4] = s > AGAIN ? easeOutBack(clamp((s - AGAIN) / 0.25, 0, 1), 2.2) : 0;
  }
  const flick = Math.max(0, 1 - s / 0.3);
  set('armR', 0, 0, -0.35 * Math.sin(clamp(s / 0.4, 0, 1) * Math.PI) + 0.12 * flick);
  const gape = hold(clamp(s / (FLIGHT + 0.03), 0, 1), 0.3);
  const munch = s > FLIGHT ? Math.exp(-(s - FLIGHT) * 2.4) : 0;
  set('jaw', 0, 6.5 * gape + 4.6 * munch * Math.max(0, Math.sin((s - FLIGHT) * 30)), 0);
  // the head goes back for it, and nods hard on the bite
  set('head', -1 * gape, 1.8 * munch * Math.cos((s - FLIGHT) * 30), -0.16 * gape + 0.1 * munch);
  set('plume', 0, 0, 0.1 * gape - 0.22 * munch * Math.cos((s - FLIGHT) * 16));
  flutter(set, s - FLIGHT, -17, -64, 48, 34, rows);
}
/** Clockwork: a turn of the head is a step and a stop. */
function ticking(t: number, set: SetPart): void {
  const b = breath(t, 2.8);
  const beat = Math.floor(t / 1.4);
  const go = easeOutBack(clamp((t / 1.4 - beat) * 7, 0, 1), 2.4);
  const to = [0, 0.055, 0, -0.05];
  const now = to[beat % 4]! + (to[(beat + 1) % 4]! - to[beat % 4]!) * go;
  set('body', 0, 0.6 * b, 0);
  set('head', 0, 0.2 * b, now);
  set('plume', 0, 0, 0.05 * breath(t - 0.4, 2.8) - now * 0.9 + 0.12 * (1 - go) * Math.sin(go * 9));
  set('cape', 0, 0, 0.035 * breath(t - 0.5, 2.8));
  set('armL', 0, 0, 0.04 * b);
  set('armR', 0, 0, 0.025 * b);
  set('baton', 0, 0, 0.03 * breath(t - 0.3, 2.8));
  // his boot keeps the time
  const tap = Math.max(0, Math.sin((t / 0.7) * TAU)) ** 3;
  set('legL', 0, -1.6 * tap, 0.1 * tap);
}

const module: BuddyModule = {
  id: 'nutcracker',
  pack: 'buddy-nutcracker',
  size: 1.06,
  parts: partsOf(B, 'nutcracker', [
    ['aura', null, 'aura'], ['cape', 'aura'], ['legL', 'aura'], ['legR', null], ['body', 'aura'], ['armL', 'body'], ['outfit', 'body', 'outfit'],
    ['armR', 'body'], ['epaulets', 'body'], ['head', 'body'], ['plume', 'head'], ['lids', 'head'], ['jaw', 'head'],
    ['baton', 'armR'], ['nut', 'baton'], ['hand', 'armR'], ...LEAVES.map((n) => [n, null] as [string, null]),
  ]),
  poses: {
    idle: { ...LIVE, lids },
    blink: { ...LIVE },
    windup: {
      ...LIVE, aura: [-3, -2, -0.08], body: [0, 0, -0.06], head: [0, 0, 0.1], plume: [0, 0, 0.16], lids: HALF, armR: [0, 0, -1.05], baton: [0, 0, 0.1],
      armL: [0, 0, 0.3], legL: [0, -2, 0.3], cape: [0, 0, 0.15],
    },
    hit: {
      ...LIVE, aura: [2, 0, 0.05], body: [0, 0, 0.07], head: [0, 0, 0.08], plume: [0, 0, -0.26], jaw: [0, 5, 0], lids: FOLDED, armR: [0, 0, -0.25], baton: [0, 0, 1.9],
      armL: [0, 0, -0.25], legL: [0, 0, 0.35], cape: [0, 0, -0.2],
    },
    cheer: {
      ...LIVE, aura: [0, -5, 0], head: [0, 0, -0.1], plume: [0, 0, -0.1], jaw: [0, 5.5, 0], armR: [0, 0, -0.85], baton: [0, 0, 0.15], armL: [0, 0, 0.75], legL: [0, -2, 0.35], cape: [0, 0, 0.1],
    },
  },
  tip: [70, -28],
  live(t, set) {
    ticking(t, set);
    lids[4] = 0;
    const p = habit(t, 10, 4.6, 0.45);
    const s = p * 4.6 - 0.4;
    if (p < 0 || s < 0) {
      nut[3] = nut[4] = 1;
      for (const r of leaf) r[3] = r[4] = 0;
      if (p < 0) return;
    }
    feast(s, set);
    // very pleased with himself
    lids[4] = 0.45 * hold(clamp((s - FLIGHT - 0.1) / 1.3, 0, 1), 0.2);
  },
  trick(t, set) {
    // about turn: the mace twice round his fist, a high kick, and gold leaf where he stood
    const p = clamp(t / 0.8, 0, 1);
    const up = hold(p, 0.22);
    set('baton', 0, 0, TAU * 2 * easeInOut(p));
    set('armR', 0, 0, -0.45 * up);
    set('armL', 0, 0, 0.5 * up);
    const step = Math.sin(p * TAU * 2);
    set('legL', 0, -5 * Math.max(0, step), 0.55 * Math.max(0, step));
    set('legR', 0, -4 * Math.max(0, -step), -0.4 * Math.max(0, -step));
    set('aura', 0, -5 * Math.abs(step), 0);
    set('head', 0, 0, -0.08 * up);
    set('plume', 0, 0, 0.2 * Math.sin(p * TAU * 2 - 1));
    set('cape', 0, 0, 0.12 * step);
    set('jaw', 0, 5 * Math.max(0, Math.sin(p * TAU * 2)), 0);
    flutter(set, t * 1.9, -18, -96, 66, 26);
  },
  hatch: {
    seconds: 6.4,
    assets: ['buddy/nutcracker_shell', 'buddy/nutcracker_lamp'],
    build(s) {
      const { ctx, w, h: high } = s;
      const k = Math.min(w / 184, (high * 0.94) / 178);
      const half = w / 2 / k + 2;
      const top = -(high * 0.5 + 72 * k) / k - 2;
      const low = (high * 0.5 - 72 * k) / k + 2;
      const FAR = -26;
      const HOME = 0;
      const shades = (y0: number, y1: number, ...stops: [number, string][]): CanvasGradient => {
        const g = ctx.createLinearGradient(0, y0, 0, y1);
        for (const [a, c] of stops) g.addColorStop(a, c);
        return g;
      };
      const wall = shades(top, FAR, [0, '#0E1236'], [0.6, '#24286A'], [1, '#4A3A86']);
      const warm = shades(top, low, [0, 'rgba(96,40,16,0.72)'], [0.5, 'rgba(206,122,40,0.62)'], [0.74, 'rgba(240,170,80,0.5)'], [1, 'rgba(92,36,22,0.62)']);
      const pane = shades(-150, FAR - 12, [0, '#12407E'], [0.6, '#3C8CD0'], [1, '#BFE8FF']);
      const floor = shades(FAR, low, [0, '#3A2A66'], [1, '#120C2C']);
      const gilt = shades(-1, 1, [0, '#FFF0B0'], [0.4, '#F0B23C'], [1, '#8A4E10']);
      // one fold of velvet, a unit wide
      const fold = ctx.createLinearGradient(0, 0, 1, 0);
      for (const [a, c] of [[0, '#4A0414'], [0.3, '#B4142E'], [0.48, '#F0485A'], [0.62, '#B01028'], [1, '#4A0414']] as const) fold.addColorStop(a, c);
      const deep = shades(top, low, [0, 'rgba(20,0,16,0.55)'], [0.35, 'rgba(20,0,16,0)'], [0.8, 'rgba(20,0,16,0.1)'], [1, 'rgba(20,0,16,0.6)']);
      const spot = ctx.createLinearGradient(0, top, 0, 4);
      spot.addColorStop(0, 'rgba(255,236,190,0.05)');
      spot.addColorStop(1, 'rgba(255,232,170,0.42)');
      const FALL = 1.05;
      const LAND = 1.38;
      const KNOCKS = [1.74, 1.98, 2.18] as const;
      const OPEN = 2.5;
      const MARCH = 3.05;
      const BEAT = 0.29;
      const TOSS = 4.3;
      const BITE = TOSS + FLIGHT;

      const own = LEAVES.map(() => row(0));
      const mine = row();
      const eyes = row(1, 1);
      const rows = { ...Object.fromEntries(LEAVES.map((n, i) => [n, own[i]!])), nut: mine };
      let at = 0;
      const act = acting(module, (t, set) => {
        // he starts like the machine he is: arm, arm, eyes
        const stiff = 1 - easeOutBack(span(at, OPEN + 0.2, OPEN + 0.42), 2);
        set('armL', 0, 0, -0.5 * stiff);
        set('armR', 0, 0, 0.7 * stiff);
        set('baton', 0, 0, -0.9 * stiff);
        const walk = span(at, MARCH, MARCH + 0.1) * (1 - span(at, MARCH + BEAT * 4 - 0.05, MARCH + BEAT * 4 + 0.05));
        const step = Math.sin(((at - MARCH) / BEAT) * Math.PI);
        if (walk > 0) {
          set('legL', 0, -6 * Math.max(0, step), 0.6 * Math.max(0, step) * walk);
          set('legR', 0, -6 * Math.max(0, -step), -0.5 * Math.max(0, -step) * walk);
          set('armL', 0, 0, -0.35 * step * walk);
          set('baton', 0, 0, TAU * 2 * easeInOut(span(at, MARCH, MARCH + BEAT * 4)));
          set('head', 0, 0, 0.05 * step * walk);
          set('plume', 0, 0, -0.16 * Math.sin(((at - MARCH) / BEAT) * Math.PI - 0.8) * walk);
          set('cape', 0, 0, 0.09 * step * walk);
        } else if (at >= TOSS - 0.35) feast(at - TOSS, set, mine, own);
        else ticking(t, set);
      }, {
        idle: { ...module.poses.idle, ...rows, lids: eyes },
        cheer: { ...module.poses.cheer, ...rows, aura: [0, 0, 0], jaw: [0, 0, 0] },
      });

      return play(s, {
        seconds: 6.4,
        moments: [2.3, 4.0, 6.1],
        glow: '#FFCB5C',
        colours: ['#FFF3C4', '#FFC23A', '#FF5A5A', '#7FB0FF'],
        cues: [
          [0.05, (h) => h.stage.sound('radiantHush')],
          [0.5, (h) => h.stage.sound('introSweep')],
          [LAND, (h) => {
            h.stage.sound('eggLand');
            h.stage.buzz([30, 20, 20]);
            h.burst('ring', 1, 0, HOME, 0, 0, 70, 0.5, 0);
            h.burst('spark', 12, 0, HOME - 2, 140, 50, 4, 0.6, 0, 60);
          }],
          ...KNOCKS.map((a, i) => [a, (h: Hatch) => {
            h.stage.sound(i === 2 ? 'eggCrack' : 'step');
            h.stage.buzz(10 + 8 * i);
            h.burst('spark', 5 + 3 * i, 0, -58, 110, 70, 4, 0.6, 1, 16);
          }] as const),
          [OPEN, (h) => {
            h.stage.sound('introImpact');
            h.stage.sound('buddyHatch');
            h.stage.buzz([36, 24, 44]);
            h.burst('ring', 1, 0, -50, 0, 0, 130, 0.7, 0);
            h.burst('spark', 34, 0, -50, 250, 170, 5.4, 1.1, 1, 40);
          }],
          ...[0, 1, 2, 3].map((i) => [MARCH + BEAT * (i + 0.95), (h: Hatch) => {
            h.stage.sound(i % 2 ? 'step' : 'tick');
            h.stage.buzz(12);
            h.burst('spark', 4, i % 2 ? 10 : -10, HOME - 1, 60, 24, 3, 0.4, 0, 12);
          }] as const),
          [TOSS, (h) => h.stage.sound('cardFlip')],
          [BITE, (h) => {
            h.stage.sound('eggCrack');
            h.stage.sound('starLand');
            h.stage.buzz([50, 20, 30]);
            h.burst('ring', 1, 0, -66, 0, 0, 150, 0.8, 0);
            h.burst('spark', 34, 0, -66, 240, 150, 5.4, 1.2, 1, 10);
          }],
          [5.25, (h) => (h.stage.sound('buddyCall'), h.burst('spark', 16, 0, -120, 160, 60, 4.6, 1, 0, 130))],
        ],
        draw(h, t) {
          at = t;
          const was = ctx.globalAlpha;
          const come = easeInOut(span(t, 0, 0.3));
          const part = easeInOut(span(t, 0.48, 1.25));
          const all = easeOutCubic(span(t, BITE, BITE + 0.5));
          const boom = t < OPEN ? 0 : 1 - span(t, OPEN, OPEN + 0.5);

          // the winter hall
          ctx.globalAlpha = was * come;
          ctx.fillStyle = wall;
          ctx.fillRect(-half, top, half * 2, FAR - top + 1);
          ctx.fillStyle = floor;
          ctx.fillRect(-half, FAR, half * 2, low - FAR);
          // chequers that run to one point
          ctx.fillStyle = '#8C78C8';
          for (let r = 0; r < 6; r++) {
            const y0 = FAR + (low - FAR) * (r / 6) ** 1.7;
            const y1 = FAR + (low - FAR) * ((r + 1) / 6) ** 1.7;
            const z0 = 7 + (y0 - FAR) * 0.62;
            const z1 = 7 + (y1 - FAR) * 0.62;
            ctx.globalAlpha = was * come * (0.18 + 0.035 * r);
            ctx.beginPath();
            for (let c = -12; c < 12; c++) {
              if ((c + r) & 1) continue;
              ctx.moveTo(c * z0, y0);
              ctx.lineTo((c + 1) * z0, y0);
              ctx.lineTo((c + 1) * z1, y1);
              ctx.lineTo(c * z1, y1);
            }
            ctx.fill();
          }
          if (all > 0) {
            ctx.globalAlpha = was * all;
            ctx.fillStyle = warm;
            ctx.fillRect(-half, top, half * 2, low - top);
          }
          // three tall windows, and snow behind them
          for (let i = -1; i <= 1; i++) {
            const x = i * half * 0.62;
            const r = half * 0.2;
            const y = FAR - 98;
            ctx.globalAlpha = was * come;
            ctx.beginPath();
            ctx.moveTo(x - r, FAR - 12);
            ctx.lineTo(x - r, y);
            ctx.arc(x, y, r, Math.PI, 0);
            ctx.lineTo(x + r, FAR - 12);
            ctx.closePath();
            ctx.fillStyle = pane;
            ctx.fill();
            ctx.save();
            ctx.clip();
            ctx.fillStyle = '#FFFFFF';
            for (let j = 0; j < 14; j++) {
              const q = 0.5 + 0.9 * noise(j + i * 20);
              const sy = y - r + ((noise(j + 7 + i * 9) * 130 + t * (10 + 14 * noise(j))) % 130);
              ctx.globalAlpha = was * come * 0.85;
              ctx.beginPath();
              ctx.arc(x - r + noise(j + 40 + i) * r * 2 + 2 * Math.sin(t * 1.4 + j), sy, q, 0, TAU);
              ctx.fill();
            }
            ctx.restore();
            ctx.globalAlpha = was * come;
            ctx.strokeStyle = '#E8AC44';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(x - r, FAR - 12);
            ctx.lineTo(x - r, y);
            ctx.arc(x, y, r, Math.PI, 0);
            ctx.lineTo(x + r, FAR - 12);
            ctx.closePath();
            ctx.stroke();
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.moveTo(x, y - r);
            ctx.lineTo(x, FAR - 12);
            for (const v of [0, 0.36, 0.7]) {
              ctx.moveTo(x - r, y + (FAR - 12 - y) * v);
              ctx.lineTo(x + r, y + (FAR - 12 - y) * v);
            }
            ctx.stroke();
          }
          ctx.globalAlpha = was;
          // two chandeliers that catch fire with the first gold
          for (const side of [-1, 1]) {
            const x = side * half * 0.5;
            const y = top + 44 + 3 * Math.sin(t * 1.2 + side);
            const on = 0.25 * part + 0.75 * all;
            ctx.fillStyle = '#B87A24';
            ctx.globalAlpha = was * part;
            ctx.fillRect(x - 0.5, top, 1, y - top - 18);
            ctx.globalAlpha = was;
            h.shine(x, y - 6, 64, 0.75 * on, 0);
            h.pic('buddy/nutcracker_lamp', x, y, 0.03 * Math.sin(t * 1.5 + side) + 0.05 * jolt(t, BITE, 0.8, 3), 0.95, undefined, part);
          }

          // the light that waits for him
          const cone = hold(span(t, 0.1, BITE + 0.4), 0.05);
          ctx.globalAlpha = was * cone;
          ctx.fillStyle = spot;
          ctx.beginPath();
          ctx.moveTo(-12, top);
          ctx.lineTo(12, top);
          ctx.lineTo(56, HOME + 2);
          ctx.ellipse(0, HOME + 2, 56, 11, 0, 0, Math.PI);
          ctx.closePath();
          ctx.fill();
          ctx.globalAlpha = was;
          s.light(0.3 * boom * boom);

          // a golden nut, larger than a nut should be, and somebody knocks
          const fall = span(t, FALL, LAND);
          const he = t >= OPEN;
          const wide = easeOutCubic(span(t, OPEN, OPEN + 0.55));
          const shell = (sides: readonly number[]): void => {
            if (fall <= 0 || wide >= 1) return;
            const y = HOME + 1 + (top - 40) * (1 - fall * fall);
            const squash = 1 - 0.14 * jolt(t, LAND, 0.4, 2);
            let rock = 0.05 * jolt(t, LAND + 0.05, 0.4, 3);
            for (let i = 0; i < 3; i++) rock += (0.06 + 0.02 * i) * jolt(t, KNOCKS[i]!, 0.22, 3) * (i % 2 ? -1 : 1);
            h.shade(0, HOME, 40 * fall);
            for (const side of sides) {
              ctx.save();
              ctx.translate(side * 34 * wide, y);
              ctx.rotate(rock * (1 - wide) + side * 1.25 * wide * wide);
              ctx.scale(-side * (2 - squash), squash);
              h.pic('buddy/nutcracker_shell', 0, 0, 0, 1, 1, 1 - span(wide, 0.7, 1));
              ctx.restore();
            }
            let heart = 0;
            for (const a of KNOCKS) if (t > a) heart = Math.max(heart, 1 - (t - a) / 0.26);
            const seam = Math.max(heart, span(t, 2.3, OPEN)) * (1 - span(wide, 0, 0.3));
            if (seam > 0) {
              ctx.save();
              ctx.globalCompositeOperation = 'lighter';
              ctx.translate(0, y);
              ctx.rotate(rock);
              ctx.fillStyle = '#FFE9A0';
              for (let i = 0; i < 3; i++) {
                ctx.globalAlpha = was * seam * [0.3, 0.5, 1][i]!;
                ctx.beginPath();
                ctx.ellipse(0, -49, [9, 4, 1.4][i]! * (0.5 + seam * 0.5), 46, 0, 0, TAU);
                ctx.fill();
              }
              ctx.restore();
              h.shine(0, -50, 90, 0.6 * seam, 0);
            }
          };
          if (!he) shell([-1, 1]);
          else {
            h.shine(0, -56, 120, 0.35 + 0.65 * boom, 0);
            shell([-1, 1]);
            const pop = easeOutBack(span(t, OPEN, OPEN + 0.32), 1.8);
            const near = easeInOut(span(t, MARCH, MARCH + BEAT * 4));
            const stepping = t > MARCH && t < MARCH + BEAT * 4 ? Math.abs(Math.sin(((t - MARCH) / BEAT) * Math.PI)) : 0;
            const size = (0.62 + 0.18 * pop) + 0.15 * near;
            eyes[4] = 1 - easeOutBack(span(t, OPEN + 0.32, OPEN + 0.42), 1.2) + 0.5 * hold(span(t, BITE + 0.15, 5.2), 0.2);
            const cheer = span(t, 5.2, 5.34) * (1 - span(t, 5.95, 6.15));
            const x = -1 * near;
            const y = HOME + 3 * near - 5 * stepping - 7 * Math.sin(span(t, 5.2, 5.5) * Math.PI);
            h.shade(x - 14, HOME + 3 * near + 1, 26 * size);
            h.buddy(act, x, y, cheer > 0 ? 'cheer' : 'idle', 'idle', cheer > 0 ? cheer : 1, t, size);
            const flash = t < BITE ? 0 : 1 - span(t, BITE, BITE + 0.5);
            if (flash > 0) h.shine(x - 18, y - 66, 62, 0.8 * flash, 0);
          }

          // it snows gold in the whole house
          const snow = Math.max(0.4 * span(t, OPEN, OPEN + 0.4), all);
          if (snow > 0) {
            const tall = low - top + 20;
            for (let i = 0; i < 96; i++) {
              if (i > 9 && all <= 0) break;
              const v = 26 + 30 * noise(i + 2);
              const age = i > 9 ? t - BITE : t - OPEN;
              const y = top - 10 + ((noise(i + 60) * tall * (i > 9 ? 0.9 : 0.5) + age * v) % tall);
              const lie = -half + noise(i + 90) * half * 2 + 9 * Math.sin(t * 1.5 + i);
              const q = 1.7 + 2.3 * noise(i + 30);
              // a leaf that shows its bright side and its dark one as it turns
              const face = Math.cos(t * 3.4 + i * 1.7);
              ctx.save();
              ctx.globalAlpha = was * snow;
              ctx.translate(lie, y);
              ctx.rotate(t * (i % 2 ? 1.6 : -1.3) + i);
              ctx.scale(q * Math.max(0.12, Math.abs(face)), q);
              ctx.fillStyle = face > 0.72 ? '#FFF6C4' : face > 0 ? '#FFCB3C' : '#E39A1C';
              ctx.beginPath();
              ctx.moveTo(-1, -0.5);
              ctx.lineTo(0.2, -1);
              ctx.lineTo(1, 0);
              ctx.lineTo(0.3, 0.9);
              ctx.lineTo(-0.8, 0.6);
              ctx.fill();
              ctx.restore();
            }
          }

          // the curtain, fold by fold; it never quite leaves the picture
          const n = 7;
          const reach = half * (1.02 - 0.88 * part);
          for (const side of [-1, 1]) {
            for (let i = 0; i < n; i++) {
              const wideOne = reach / n;
              const x = side * (half - wideOne * (i + (side > 0 ? 1 : 0)));
              const wave = 1.6 * Math.sin(t * 3 + i) * Math.sin(part * Math.PI);
              ctx.save();
              ctx.globalAlpha = was * come;
              ctx.translate(x + wave, 0);
              ctx.scale(wideOne * 1.03, 1);
              ctx.fillStyle = fold;
              ctx.fillRect(0, top, 1, low - top);
              ctx.restore();
            }
            ctx.globalAlpha = was * come;
            ctx.fillStyle = deep;
            ctx.fillRect(side < 0 ? -half : half - reach, top, reach, low - top);
            ctx.fillStyle = '#F0B23C';
            ctx.fillRect(side * (half - reach) - 0.8, top, 1.6, low - top);
          }
          // and the swags above, with their tassels
          for (let i = 0; i < 4; i++) {
            const sw = (half * 2) / 4;
            const x = -half + sw * (i + 0.5);
            const sag = 20 + 1.2 * Math.sin(t * 1.3 + i) + 3 * jolt(t, LAND, 0.5, 3);
            for (let j = 0; j < 4; j++) {
              ctx.globalAlpha = was * come;
              ctx.fillStyle = ['#5A0618', '#8E0E26', '#C01C36', '#E03A4C'][j]!;
              ctx.beginPath();
              ctx.moveTo(x - sw / 2, top);
              ctx.lineTo(x + sw / 2, top);
              ctx.quadraticCurveTo(x, top + (sag + 16) * (1 - j * 0.22) + 8, x - sw / 2, top);
              ctx.fill();
            }
            ctx.strokeStyle = '#FFC84E';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(x - sw / 2, top);
            ctx.quadraticCurveTo(x, top + sag + 24, x + sw / 2, top);
            ctx.stroke();
            if (i) {
              ctx.save();
              ctx.translate(x - sw / 2, top + 8);
              ctx.scale(3, 6);
              ctx.fillStyle = gilt;
              ctx.beginPath();
              ctx.moveTo(-0.5, -1);
              ctx.lineTo(0.5, -1);
              ctx.lineTo(1, 1);
              ctx.lineTo(-1, 1);
              ctx.fill();
              ctx.restore();
            }
          }
          ctx.globalAlpha = was;
        },
      });
    },
  },
};

const nutcracker: BuddySkin = {
  id: 'nutcracker',
  buddy: 'automaton',
  name: 'The Grand Marshal',
  blurb: 'Salutes, marches, and cracks whatever you hand him.',
  rarity: 'EPIC',
  module,
  strike(ctx, x, y, age, r) {
    const p = clamp(age / 0.68, 0, 1);
    if (p >= 1) return;
    // a sunburst like the one on his shako, and the stone snows gold leaf
    const was = ctx.globalAlpha;
    const out = easeOutBack(clamp(age / 0.18, 0, 1), 1.8);
    const fade = 1 - p * p;
    ctx.save();
    ctx.translate(x, y);
    for (let pass = 0; pass < 2; pass++) {
      ctx.fillStyle = pass ? '#FFF2B8' : '#F2A81E';
      ctx.globalAlpha = was * fade * fade * (pass ? 0.95 : 0.85);
      ctx.beginPath();
      for (let i = 0; i < 32; i++) {
        const a = (i / 32) * TAU + 0.1 + age * 0.5;
        const far = r * (pass ? 0.36 : 0.56) * out;
        const d = i % 2 ? far * 0.42 : i % 4 ? far * 0.74 : far;
        if (i) ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d);
        else ctx.moveTo(Math.cos(a) * d, Math.sin(a) * d);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = '#E8283C';
    ctx.lineWidth = Math.max(0.8, r * 0.05 * (1 - p));
    ctx.globalAlpha = was * (1 - p);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.8 * easeOutCubic(p), 0, TAU);
    ctx.stroke();
    ctx.restore();
    for (let i = 0; i < 16; i++) {
      const a = noise(i) * TAU;
      const d = r * (0.3 + 0.75 * noise(i + 9)) * easeOutCubic(Math.min(1, p * 1.5));
      const q = r * (0.05 + 0.035 * noise(i + 20));
      ctx.save();
      ctx.translate(x + Math.cos(a) * d + r * 0.05 * Math.sin(age * 12 + i), y + Math.sin(a) * d * 0.8 + r * 0.55 * p * p);
      ctx.rotate(age * (i % 2 ? 7 : -6) + i);
      ctx.scale(Math.max(0.15, Math.abs(Math.cos(age * 13 + i))), 1);
      ctx.globalAlpha = was * Math.min(1, (1 - p) * 3);
      ctx.fillStyle = i % 3 ? '#FFC93C' : '#FFF0A8';
      ctx.beginPath();
      ctx.moveTo(-q, -q * 0.5);
      ctx.lineTo(q * 0.2, -q);
      ctx.lineTo(q, 0);
      ctx.lineTo(q * 0.3, q * 0.9);
      ctx.lineTo(-q * 0.8, q * 0.6);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = was;
  },
  debut: module.hatch,
};
export default nutcracker;
