/** The Dragon Smith: Flint in the horned mask of his guild, an apron of scales, and a hammer that never cools. */
import {
  acting, at, B, breath, chance, clamp, easeInOut, easeOutBack, easeOutCubic, FOLDED, habit, hold, jolt, partsOf, play, put, row, size, smooth, span,
  TAU, type Hatch, type Row,
} from './_kitB';
import type { BuddyModule, Pose, SetPart } from '../types';
import type { BuddySkin } from './types';

const ID = 'dragonsmith';

interface Fire { a: Row; b: Row; c: Row; breath: Row; moteA: Row; moteB: Row; sparks: Row }
const fires = (k = 1): Fire => ({ a: row(k), b: row(k), c: row(k), breath: row(0), moteA: row(0), moteB: row(0), sparks: row(0) });
const rowsOf = (f: Fire) => ({ fireA: f.a, fireB: f.b, fireC: f.c, breath: f.breath, moteA: f.moteA, moteB: f.moteB, sparks: f.sparks }) as const;
const own = fires();

/** Fire is never still: each tongue has a rhythm of its own. `much` 1 is his usual fire, 0 none. */
function burn(t: number, set: SetPart, f: Fire, much = 1): void {
  const u = Math.sin(t * 7.1) + 0.6 * Math.sin(t * 12.3 + 1);
  const v = Math.sin(t * 6.3 + 2) + 0.6 * Math.sin(t * 13.9);
  const w = Math.sin(t * 8.2 + 4) + 0.6 * Math.sin(t * 11.1 + 2);
  size(f.a, much * (1 - 0.035 * u), much * (1 + 0.075 * u));
  size(f.b, much * (1 - 0.04 * v), much * (1 + 0.1 * v));
  size(f.c, much * (1 - 0.04 * w), much * (1 + 0.1 * w));
  set('fireA', 0, 0, 0.05 * v);
  set('fireB', 0, 0, 0.07 * w);
  set('fireC', 0, 0, 0.07 * u);
  // two embers go up from it, by turns
  for (let i = 0; i < 2; i++) {
    const long = 2.3 + 0.5 * i;
    const n = Math.floor(t / long + i * 0.5);
    const p = (t / long + i * 0.5) % 1;
    const x = -8 + 22 * chance(n, i);
    at(i ? f.moteB : f.moteA, x + 9 * Math.sin(p * 5 + n) * p, -4 - 42 * p, Math.sin(t * 4 + i));
    size(i ? f.moteB : f.moteA, much * Math.sin(p * Math.PI) * (1.25 - 0.5 * p));
  }
}

/** The head nods about the neck, and what stands on it goes along. */
function nod(set: SetPart, turn: number, dx = 0, dy = 0): void {
  set('head', dx, dy, turn);
}

/** Breath, tail, fire: what never stops. */
function alive(t: number, set: SetPart, f: Fire): void {
  const b = breath(t, 2.5);
  set('body', 0, -0.6 * b, 0);
  set('bodyBack', 0, -0.8 * breath(t - 0.15, 2.5), 0.016 * breath(t - 0.3, 2.5));
  nod(set, 0.012 * breath(t - 0.4, 5), 0, -0.9 * breath(t - 0.25, 2.5));
  set('mask', 0, -0.5 * breath(t - 0.45, 2.5), 0);
  set('tail', 0, 0, 0.07 * Math.sin(t * 1.7) + 0.03 * Math.sin(t * 3.9));
  set('armL', 0, 0, 0.05 * breath(t - 0.5, 2.5));
  set('armR', 0, 0, -0.03 * breath(t - 0.4, 2.5));
  burn(t, set, f);
}

/** The roar: chest back, then forward and a tongue of fire out of the mask. k runs 0 to 1. */
function roar(k: number, set: SetPart, f: Fire, t: number): void {
  const back = hold(clamp(k / 0.42, 0, 1), 0.45);
  const out = smooth((k - 0.3) / 0.14) * (1 - smooth((k - 0.8) / 0.2));
  set('aura', -3 * back + 4 * out, 0, -0.07 * back + 0.05 * out);
  nod(set, -0.16 * back + 0.05 * out, 0, -2 * back);
  set('mask', 0, -3 * out, -0.1 * out);
  set('tail', 0, 0, 0.3 * back - 0.35 * out);
  set('armL', 0, 0, 0.7 * out);
  set('bodyBack', 0, -2 * out, 0.02 * Math.sin(t * 50) * out);
  set('brows', 0, 2.5 * back, 0);
  size(f.breath, out * (1 + 0.05 * Math.sin(t * 43)), out * (1 + 0.11 * Math.sin(t * 57)));
  at(f.breath, 0.8 * Math.sin(t * 61), 0, 0.035 * Math.sin(t * 38));
}

const module: BuddyModule = {
  id: ID,
  pack: `buddy-${ID}`,
  size: 0.93,
  parts: partsOf(B, ID, [
    ['aura', null, 'aura'], ['tail', 'aura'], ['bodyBack', 'aura'], ['legL', null], ['legR', null], ['body', 'aura'],
    ['armL', 'aura'], ['armR', 'aura'], ['head', 'aura'], ['fireB', 'head'], ['fireC', 'head'], ['fireA', 'head'], ['moteA', 'head'], ['moteB', 'head'],
    ['lids', 'head'], ['grin', 'head'], ['brows', 'head'], ['mask', 'head'], ['hammer', 'armR'], ['hand', 'armR'], ['breath', 'head', 'effect'], ['sparks', null],
  ]),
  poses: {
    idle: { ...rowsOf(own), lids: FOLDED, grin: FOLDED },
    blink: { ...rowsOf(own), grin: FOLDED },
    windup: {
      ...rowsOf(own), lids: [0, 0, 0, 1, 0.3], grin: FOLDED, aura: [-9, 2, -0.17], head: [1, 2, 0.1], brows: [0, 2.5, 0], armR: [-2, -12, -1.3], hammer: [0, 0, 0.1],
      armL: [0, 0, -0.5], tail: [0, 0, 0.32], legL: [-5, 0, 0.1], legR: [3, 0, -0.06], bodyBack: [0, -1, -0.04],
    },
    hit: {
      ...rowsOf(own), lids: FOLDED, grin: FOLDED, aura: [2, 2, 0.13], head: [2, 1, 0.02], brows: [0, 3, 0], armR: [-5, 3, -0.35], hammer: [-6, 1, 1.24],
      armL: [0, 0, 0.75], tail: [0, 0, -0.4], legL: [-7, 0, 0.26], legR: [7, 0, -0.08], bodyBack: [0, 0, 0.05],
    },
    cheer: {
      ...rowsOf(own), lids: FOLDED, aura: [0, -7, -0.04], brows: [0, -4.5, 0], head: [0, -1, -0.05], armR: [2, -5, -0.95], hammer: [0, 0, 0.75], armL: [0, -3, 1.9],
      tail: [0, 0, 0.3], legL: [-2, -5, 0.24], legR: [2, -5, -0.24], bodyBack: [0, -2, 0],
    },
  },
  tip: [68, -40],
  live(t, set) {
    alive(t, set, own);
    size(own.breath, 0);
    size(own.sparks, 0);
    // the hammer goes once round in his fist as if it weighed nothing, and lands with a spark
    const p = habit(t, 9, 2.2, 0.45);
    if (p >= 0) {
      const up = smooth(p / 0.16) * (1 - smooth((p - 0.62) / 0.1));
      const round = easeInOut(clamp((p - 0.12) / 0.46, 0, 1));
      const land = p > 0.7 ? (p - 0.7) / 0.3 : -1;
      const thud = land >= 0 ? Math.sin(Math.min(1, land * 2.2) * Math.PI) : 0;
      set('armR', 0, -6 * up + 4 * thud, -0.55 * up + 0.1 * thud);
      set('hammer', 0, 0, 0.35 * up - TAU * round + 0.08 * thud);
      set('armL', 0, 0, 0.35 * up);
      nod(set, -0.07 * up + 0.05 * thud, -1.5 * up, 1.4 * thud);
      set('brows', 0, -2 * up, 0);
      set('tail', 0, 0, -0.16 * up + 0.2 * thud);
      if (land >= 0 && land < 0.7) {
        const k = land / 0.7;
        at(own.sparks, 57, -32 + 6 * k, 0.4 * k);
        size(own.sparks, 0.4 + 0.7 * easeOutCubic(k), (0.4 + 0.7 * easeOutCubic(k)) * (1 - k * k));
      }
      return;
    }
    // and now and then he looks round to see who dares
    const l = habit(t, 5.5, 1.6, 0.2);
    if (l >= 0) {
      const k = hold(l, 0.16);
      nod(set, -0.05 * k, -2.4 * k, 0);
      set('brows', -1.5 * k, 1.5 * k, 0);
    }
  },
  trick(t, set) {
    roar(t / 0.8, set, own, t);
  },
  hatch: undefined as never,
};

/** Three burning claw marks across the place he struck, and what flies off them. */
function strike(ctx: CanvasRenderingContext2D, x: number, y: number, age: number, r: number): void {
  if (age < 0 || age > 0.66) return;
  const was = ctx.globalAlpha;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalCompositeOperation = 'lighter';
  const fade = 1 - smooth((age - 0.26) / 0.4);
  const ring = easeOutCubic(clamp(age / 0.4, 0, 1));
  ctx.strokeStyle = '#FF7A1A';
  ctx.globalAlpha = was * 0.7 * (1 - ring);
  ctx.lineWidth = r * 0.14 * (1 - ring) + 0.4;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.25 * ring, r * 1.05 * ring, 0, 0, TAU);
  ctx.stroke();
  ctx.rotate(-0.62);
  for (let i = 0; i < 3; i++) {
    const k = easeOutCubic(clamp((age - i * 0.035) / 0.13, 0, 1));
    if (k <= 0) continue;
    const long = r * (i === 1 ? 1.12 : 0.86);
    const px = (i - 1) * r * 0.42;
    const tail = clamp((age - 0.2) / 0.4, 0, 1);
    const top = -long + 2 * long * tail * tail;
    const end = -long + 2 * long * k;
    for (let j = 0; j < 3; j++) {
      const w = r * (0.17 - 0.052 * j) * fade;
      ctx.globalAlpha = was * fade * (j ? 1 : 0.6);
      ctx.fillStyle = j === 0 ? '#D8280A' : j === 1 ? '#FF8E1E' : '#FFF3C0';
      ctx.beginPath();
      ctx.moveTo(px, top);
      ctx.quadraticCurveTo(px + r * 0.26 + w, (top + end) / 2, px, end);
      ctx.quadraticCurveTo(px + r * 0.26 - w, (top + end) / 2, px, top);
      ctx.fill();
    }
  }
  ctx.rotate(0.62);
  ctx.lineCap = 'round';
  for (let i = 0; i < 12; i++) {
    const a = -Math.PI * (0.04 + 0.92 * chance(i, 3));
    const go = easeOutCubic(clamp(age / (0.4 + 0.26 * chance(i, 5)), 0, 1));
    const far = r * (0.5 + 1.3 * chance(i, 7)) * go;
    const fall = r * 1.3 * age * age;
    const len = r * 0.2 * (1 - go);
    ctx.globalAlpha = was * (1 - go * go);
    ctx.strokeStyle = i % 3 ? '#FFB03A' : '#FFF0B8';
    ctx.lineWidth = r * 0.06;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * far, Math.sin(a) * far + fall);
    ctx.lineTo(Math.cos(a) * (far + len), Math.sin(a) * (far + len) + fall);
    ctx.stroke();
  }
  ctx.restore();
}

/** Where the fire that comes out of the forge is, u of its way: twice round him, up, and into the mask. */
const way = { x: 0, y: 0, near: 0 };
function wind(u: number): void {
  const round = clamp(u / 0.84, 0, 1);
  const a = 0.35 + round * TAU * 1.86;
  const wide = 40 + 24 * Math.sin(round * Math.PI);
  let x = wide * Math.cos(a);
  let near = Math.sin(a);
  let y = -14 - 96 * round + 9 * near;
  const from = 1 - smooth(u / 0.14);
  x += (36 - x) * from;
  y += (-40 - y) * from;
  const dive = smooth((u - 0.8) / 0.2);
  x += (6 - x) * dive;
  y += (-84 - y) * dive - 26 * Math.sin(dive * Math.PI);
  if (dive > 0.3) near = 1;
  way.x = x;
  way.y = y;
  way.near = near;
}

const STRIKES = [1.02, 1.58, 2.14] as const;
const FREE = 2.3;
const HOME = 4.35;
const debut: BuddyModule['hatch'] = {
  seconds: 6.4,
  assets: ['wyrm', 'wyrmseg', 'anvil', 'fireA', 'sparks', 'breath'].map((n) => `buddy/${ID}_${n}`),
  build(s) {
    const { ctx, w, h: high } = s;
    const k = Math.min(w / 184, (high * 0.94) / 178);
    const half = w / 2 / k + 2;
    const top = -(high * 0.5 + 72 * k) / k - 2;
    const low = (high * 0.5 - 72 * k) / k + 2;
    const f = fires(0);
    let now = 0;
    const act: BuddyModule = acting(module, (t, set) => {
      alive(t, set, f);
      const lit = span(now, HOME, HOME + 0.12);
      const much = lit * (1 + 0.55 * jolt(now, HOME, 0.8, 2) + 0.35 * span(now, 4.8, 5.1) * (1 - span(now, 5.3, 5.6)));
      for (const r of [f.a, f.b, f.c, f.moteA, f.moteB]) size(r, r[3] * much, r[4] * much);
      set('mask', 0, 3 * jolt(now, HOME, 0.4, 2), 0.05 * jolt(now, HOME, 0.5, 3));
      set('aura', 0, 3 * jolt(now, HOME, 0.4, 2), 0);
      const q = (now - 4.72) / 0.86;
      if (q > 0 && q < 1) roar(q, set, f, t);
      else size(f.breath, 0);
    }, Object.fromEntries(Object.entries(module.poses).map(([pose, parts]) => [pose, { ...parts, ...rowsOf(f) }])));
    delete act.trick; // (his fire belongs to the trick, but here the scene says when he roars)
    const roaring = { trick: 0.4 };

    /** The wyrm: its tail first, so that the head lies on top. `near`: the half that passes before him. */
    const wyrm = (h: Hatch, t: number, near: boolean): void => {
      const u = span(t, FREE, HOME);
      if (u <= 0) return;
      const head = 1.0 * easeInOut(u) * 0.5 + 0.5 * u;
      const end = span(t, HOME - 0.12, HOME + 0.4);
      for (let i = 23; i >= 0; i--) {
        const v = head - (i ? 0.014 + i * 0.0135 : 0) + end * 0.34;
        if (v <= 0.002 || v >= 1) continue;
        wind(v + 0.006);
        const x1 = way.x;
        const y1 = way.y;
        wind(v);
        if (way.near > 0 !== near) continue;
        const a = Math.atan2(y1 - way.y, x1 - way.x);
        const side = Math.cos(a) < 0 ? -1 : 1;
        const far = 0.86 + 0.16 * way.near;
        const into = 1 - 0.72 * smooth((v - 0.86) / 0.14);
        if (i) {
          const thick = far * into * (1.22 - 0.038 * i) * (1 + 0.05 * Math.sin(t * 16 - i));
          put(h, `buddy/${ID}_wyrmseg`, way.x, way.y, 0, 0, a, 0.78 * thick, 0.78 * side * thick);
        } else {
          h.shine(way.x, way.y, 40 * into, 0.55, 0);
          put(h, `buddy/${ID}_wyrm`, way.x, way.y, -2, -38, a + side * 0.05 * Math.sin(t * 18), 0.9 * far * into, 0.9 * side * far * into);
        }
      }
    };

    return play(s, {
      seconds: 6.4,
      moments: [1.62, 3.5, 6.3],
      glow: '#FF7A2A',
      colours: ['#FFB03A', '#FF5A14', '#FFF3C0', '#7A2A14'],
      cues: [
        [0.02, (h) => h.stage.sound('radiantHush')],
        ...STRIKES.map((q, i) => [q, (h: Hatch) => {
          h.stage.sound(i < 2 ? 'mineHit' : 'forge');
          h.stage.buzz(14 + 10 * i);
          h.burst('spark', 10 + 6 * i, 32, -42, 120 + 40 * i, 110 + 30 * i, 4.5, 0.8, i % 2 ? 2 : 0, 10);
          h.burst('ring', 1, 32, -40, 0, 0, 34 + 14 * i, 0.4, 0);
        }] as const),
        [FREE, (h) => (h.stage.sound('skinLegendary'), h.stage.buzz([20, 30, 40]), h.burst('spark', 18, 34, -46, 90, 190, 6, 1, 1, 14))],
        [3.0, (h) => h.burst('spark', 10, -40, -30, 60, 60, 4, 0.9, 0, 20)],
        [3.7, (h) => h.burst('spark', 10, 40, -80, 60, 60, 4, 0.9, 0, 20)],
        [HOME, (h) => {
          h.stage.sound('introImpact');
          h.stage.buzz(40);
          h.burst('spark', 24, 4, -86, 170, 120, 6, 1, 0, 30);
          h.burst('ring', 1, 4, -84, 0, 0, 80, 0.5, 2);
        }],
        [5.06, (h) => (h.stage.sound('buddyHatch'), h.burst('spark', 16, 60, -62, 120, 40, 5, 0.9, 1, 30))],
        [5.74, (h) => {
          h.stage.sound('buddyCall');
          h.stage.buzz(20);
          h.burst('spark', 18, 0, -110, 130, 80, 5, 1.1, 0, 90);
          h.burst('dust', 8, 0, -2, 90, 16, 8, 0.6, 0, 40);
        }],
      ],
      draw(h, t) {
        now = t;
        const was = ctx.globalAlpha;
        const free = span(t, FREE, FREE + 0.35);
        // the room goes dark; what lights it from now on is his work
        ctx.globalAlpha = was * 0.72 * easeInOut(span(t, 0, 0.4)) * (1 - 0.25 * span(t, HOME, 5));
        ctx.fillStyle = '#170608';
        ctx.fillRect(-half, top, half * 2, low - top);
        ctx.globalAlpha = was;
        let flash = 0;
        for (const q of STRIKES) flash = Math.max(flash, t >= q ? 1 - span(t, q, q + 0.42) : 0);
        // a hearth behind him from the moment the fire is free
        h.shine(0, -50, 100 + 6 * Math.sin(t * 9), 0.75 * free + 0.35 * flash, 1);
        h.shine(0, -56, 66 + 4 * Math.sin(t * 12), 0.5 * free, 0);

        const go = easeInOut(span(t, 3.1, 3.7));
        const x = -36 * (1 - go);
        const y = 3;
        let pose: Pose = 'idle';
        let from: Pose = 'idle';
        let much = 1;
        for (const q of STRIKES) {
          if (t > q - 0.34 && t <= q - 0.08) [pose, from, much] = ['windup', 'idle', easeInOut(span(t, q - 0.34, q - 0.14))];
          else if (t > q - 0.08 && t <= q + 0.1) [pose, from, much] = ['hit', 'windup', span(t, q - 0.08, q) ** 2];
          else if (t > q + 0.1 && t <= q + 0.22) [pose, from, much] = ['idle', 'hit', easeInOut(span(t, q + 0.1, q + 0.22))];
        }
        if (t > 5.62) [pose, from, much] = ['cheer', 'idle', easeOutBack(span(t, 5.62, 5.8), 1.4)];
        const hop = Math.sin(span(t, 5.62, 5.95) * Math.PI) * 9;
        const come = span(t, 0, 0.3);
        ctx.globalAlpha = was * come;
        h.shade(x, y, 44, hop);
        wyrm(h, t, false);
        const drop = span(t, 3.0, 3.35);
        h.buddy(act, x, y - hop, pose, from, much, t, 1.06, 0, false, t > 4.72 && t < 5.58 ? roaring : undefined);
        if (drop < 1) {
          h.shade(34, 4, 34, 0);
          h.pic(`buddy/${ID}_anvil`, 34 + 20 * drop, 6 + 3 * flash * 0.4 + 26 * drop * drop, 0, 0.84, 0.84 - 0.02 * flash, 1 - drop);
        }
        ctx.globalAlpha = was;
        // before that he is only a shape in the dark, seen for a moment at every blow
        const night = come * (1 - free);
        if (night > 0) {
          ctx.globalAlpha = was * night * (0.95 - 0.82 * flash);
          ctx.fillStyle = '#12050A';
          ctx.fillRect(-half, top, half * 2, low - top);
          ctx.globalAlpha = was;
        }
        if (t < FREE + 0.3) {
          // the piece on the anvil: an ember with a will of its own
          let heat = 0.35 + 0.1 * Math.sin(t * 5);
          for (const q of STRIKES) heat += 0.3 * span(t, q, q + 0.05);
          const off = 1 - span(t, FREE, FREE + 0.3);
          h.shine(34, -44, (22 + 26 * heat) * (1 + 0.12 * Math.sin(t * 11)), 0.95 * heat * off * span(t, 0, 0.3), 1);
          h.shine(34, -44, 12 + 12 * heat, off * span(t, 0, 0.3), 2);
          put(h, `buddy/${ID}_fireA`, 34, -41, 2, -78, 0.08 * Math.sin(t * 9), 0.36 * (0.5 + heat) * off, 0.36 * (0.4 + heat) * (1 + 0.12 * Math.sin(t * 15)) * off, span(t, 0, 0.3));
          // two eyes open behind it
          const eye = easeOutBack(span(t, 0.42, 0.56), 1.2) * (1 - 0.95 * hold(span(t, 0.7, 0.82), 0.4)) * night * (1 - flash);
          if (eye > 0.02 && pose === 'idle') {
            for (const ex of [-14.5, 11.5]) {
              h.shine(x + ex, -78, 12, 0.8 * eye, 1);
              ctx.fillStyle = '#FFC23A';
              ctx.globalAlpha = was * Math.min(1, eye);
              ctx.beginPath();
              ctx.ellipse(x + ex, -78, 4.4, 2.8 * eye, ex < 0 ? 0.3 : -0.3, 0, TAU);
              ctx.fill();
              ctx.fillStyle = '#1A0406';
              ctx.beginPath();
              ctx.ellipse(x + ex, -78, 1, 2.7 * eye, 0, 0, TAU);
              ctx.fill();
              ctx.globalAlpha = was;
            }
          }
        }
        wyrm(h, t, true);
        s.light(0.3 * (1 - span(t, HOME, HOME + 0.2)) * (t >= HOME ? 1 : 0) + 0.16 * (1 - span(t, FREE, FREE + 0.2)) * (t >= FREE ? 1 : 0));
        // the last picture lives: the fire throws its light on him
        h.shine(4, -104, 46 + 5 * Math.sin(t * 8), 0.4 * span(t, HOME, HOME + 0.3), 1);
      },
    });
  },
};
module.hatch = debut;

const skin: BuddySkin = {
  id: ID,
  buddy: 'flint',
  name: 'Dragon Smith',
  blurb: 'He tamed the forge fire. It lives in his mask now.',
  rarity: 'LEGENDARY',
  module,
  strike,
  debut,
};
export default skin;
