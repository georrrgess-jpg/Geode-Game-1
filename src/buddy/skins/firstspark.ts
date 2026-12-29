/** The First Spark: what was there before the first wheel turned. White gold round a living red light, six wheels that never touch him, and the sky is his drawing board. */
import * as B from './_boxesA';
import { acting, clamp, easeInOut, easeOutBack, easeOutCubic, jolt, play, span, TAU, type Hatch } from '../cast/_hatch';
import { breath, FOLDED, habit, hold, smooth, type BuddyModule } from '../cast/_kit';
import { partsOf } from '../cast/_kitNew';
import type { Ctx } from '../../render/fxMath';
import { framed, gearPath, HUSH, row, set5, size, starPath, type Row } from './_showA';
import type { BuddySkin } from './types';

/** The handle slides through his glove: he chokes up for the blow. */
const SLIDE = 20;
const DOWN = 1.62;

type Set = (part: string, dx: number, dy: number, turn: number) => void;
const halo = row(0);
const ring = row();
const sign = row(0);
const flameA = row();
const flameB = row();
const tailL = row();
const tailR = row();
const spark = row();
const eyes = row(1, 0);
const FIRES = [flameA, flameB, tailL, tailR] as const;
const COGS = ['cogA', 'cogB', 'cogC', 'cogD', 'cogE', 'cogF'] as const;
const own = { halo, haloring: ring, halosign: sign, flameA, flameB, tailL, tailR, spark, lids: eyes };

/** The six wheels go round one middle, and each round itself. */
const AT = COGS.map((c) => B.JOINT[`firstspark_${c}`]!);
const CX = AT.reduce((a, j) => a + j[0], 0) / 6;
const CY = AT.reduce((a, j) => a + j[1], 0) / 6;
const OWN = [0.7, -1.3, 0.9, -1.1, 0.6, -1.5] as const;
function orbit(set: Set, turn: number, wide: number, t: number, bob = 0): void {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  for (let i = 0; i < 6; i++) {
    const [x, y] = AT[i]!;
    const u = (x - CX) * wide;
    const v = (y - CY) * wide;
    set(COGS[i]!, CX + u * c - v * s - x, CY + u * s + v * c - y + bob * Math.sin(t * 1.9 + i * 1.7), OWN[i]! * t);
  }
}

/** Fire is never the same twice: two slow waves and one quick. */
function burn(t: number, set: Set, wild = 0): void {
  const q = 1 + wild;
  size(flameB, 1 + 0.02 * Math.sin(t * 5.1), 1 + (0.05 * Math.sin(t * 4.3) + 0.035 * Math.sin(t * 9.7 + 1)) * q + 0.16 * wild);
  size(flameA, 1 + 0.025 * Math.sin(t * 5.9 + 2), 1 + (0.06 * Math.sin(t * 5.2 + 2) + 0.045 * Math.sin(t * 11.3)) * q + 0.2 * wild);
  set('flameB', 0, 0, 0.045 * Math.sin(t * 2.3) * q);
  set('flameA', 0, 0, 0.055 * Math.sin(t * 2.9 + 1.4) * q);
  size(tailL, 1 + 0.04 * Math.sin(t * 3.1), 1 + 0.05 * Math.sin(t * 2.7 + 1) + 0.12 * wild);
  size(tailR, 1 + 0.04 * Math.sin(t * 3.3 + 2), 1 + 0.05 * Math.sin(t * 2.5) + 0.12 * wild);
  set('tailL', 0, 0, 0.07 * Math.sin(t * 1.7) + 0.16 * wild);
  set('tailR', 0, 0, 0.07 * Math.sin(t * 1.7 + 0.9) - 0.16 * wild);
}

const first: BuddyModule = {
  id: 'firstspark',
  pack: 'buddy-firstspark',
  size: 1.02,
  parts: partsOf(B, 'firstspark', [
    ['aura', null, 'aura'], ['halo', 'aura', 'effect'], ['haloring', 'aura'], ...COGS.map((c) => [c, 'aura'] as [string, string]),
    ['tailL', 'aura'], ['tailR', 'aura'], ['flameB', 'aura'], ['flameA', 'aura'],
    ['legL', null], ['legR', null], ['body', 'aura'], ['outfit', 'body', 'outfit'], ['spark', 'body'], ['lids', 'body'], ['grin', 'body'],
    ['armL', 'body'], ['armR', 'body'], ['hammer', 'armR'], ['hand', 'armR'], ['halosign', 'aura'],
  ]),
  poses: {
    idle: { ...own, grin: FOLDED },
    blink: { ...own, lids: [0, 0, 0], grin: FOLDED },
    windup: { ...own, aura: [-7, 0, -0.17], lids: FOLDED, grin: FOLDED, armR: [0, 0, -1.05], hammer: [0, 0, 0.62], armL: [0, 0, -0.5] },
    hit: {
      ...own, aura: [2, 1, 0.16], lids: FOLDED, armR: [0, 0, -0.3], hammer: [-SLIDE * Math.sin(DOWN), SLIDE * Math.cos(DOWN), DOWN],
      armL: [0, 0, 0.8], legL: [0, 0, 0.12],
    },
    cheer: { ...own, aura: [0, -7, -0.04], armL: [0, 0, 2.1], armR: [0, 0, -0.8], hammer: [0, 0, 0.35], legL: [-1, -5, 0.35], legR: [1, -5, -0.3] },
  },
  tip: [70, -28],
  live(t, set) {
    // the ground does not hold him: he hangs a hand's breadth over it
    const b = breath(t, 3.8);
    const up = -4.2 + 1.8 * b;
    set('aura', 0, up, 0.016 * breath(t, 7.6));
    set('legL', -0.4, -4.2 + 1.8 * breath(t - 0.22, 3.8), 0.07 + 0.05 * breath(t - 0.4, 3.8));
    set('legR', 0.4, -4.2 + 1.8 * breath(t - 0.34, 3.8), -0.07 - 0.05 * breath(t - 0.5, 3.8));
    set('armL', 0, 0, 0.12 + 0.08 * breath(t - 0.4, 3.8));
    set('armR', 0, 0, 0.03 * breath(t - 0.3, 3.8));
    burn(t, set);
    orbit(set, t * 0.21, 1, t, 1.3);
    set('haloring', 0, 0, -t * 0.12);
    size(ring, 1 + 0.012 * b);
    const beat = 0.5 + 0.5 * Math.sin(t * 3.3);
    size(spark, 0.96 + 0.1 * beat ** 3);
    set('spark', 0, 0, 0.06 * Math.sin(t * 1.4));
    size(eyes, 1, 0);
    size(halo, 0);
    const p = habit(t, 11, 3.6, 0.45);
    if (p < 0) {
      size(sign, 0);
      return;
    }
    // he puts a few stars up beside him, looks at them, finds them good, and blows them out
    const up1 = smooth(p / 0.16) * (1 - smooth((p - 0.8) / 0.16));
    set('armL', 0, 0, (1.75 + 0.3 * Math.sin(p * 40) * (1 - smooth((p - 0.34) / 0.08))) * up1);
    const on = easeOutBack(clamp((p - 0.2) / 0.2, 0, 1), 1.6);
    const off = smooth((p - 0.76) / 0.14);
    size(sign, on * (1 + 0.05 * Math.sin(t * 7) + 0.5 * off) * (off < 1 ? 1 : 0), on * (1 + 0.05 * Math.sin(t * 7) + 0.5 * off) * (off < 1 ? 1 - off * off : 0));
    set('halosign', 0, up - 5 * off, 0.08 * Math.sin(t * 2.2));
    eyes[4] = hold(clamp((p - 0.48) / 0.2, 0, 1), 0.3);
  },
  trick(t, set) {
    // the wheels are flung out, the sky opens with all its figures, and everything comes home
    const p = clamp(t / 0.8, 0, 1);
    const draw = hold(clamp(p / 0.2, 0, 1), 0.5);
    const go = clamp((p - 0.14) / 0.86, 0, 1);
    const out = Math.sin(easeOutCubic(go) * Math.PI);
    orbit(set, 0.21 * t + TAU / 3 * easeInOut(go), 1 - 0.42 * draw + 0.42 * out, t + 5 * go);
    size(halo, go > 0 ? 0.3 + 0.75 * easeOutBack(clamp(go / 0.4, 0, 1), 1.3) : 0);
    set('halo', 0, 0, 0.9 * easeOutCubic(go));
    size(ring, 1 - 0.3 * draw + 0.1 * out);
    burn(t * 1.6, set, 0.9 * out - 0.3 * draw);
    set('aura', 0, -4 + 5 * draw - 11 * out, 0);
    set('legL', 0, -4 + 2 * draw - 9 * out, 0.35 * out);
    set('legR', 0, -4 + 2 * draw - 9 * out, -0.35 * out);
    set('armL', 0, 0, 0.12 + 1.9 * out);
    set('armR', 0, 0, -0.3 * out);
    size(spark, 1 + 0.55 * out - 0.25 * draw);
    set('spark', 0, 0, TAU / 4 * easeInOut(go));
  },
  hatch: {
    seconds: 7,
    assets: ['buddy/firstspark_xgalaxy', 'buddy/firstspark_halo', 'buddy/firstspark_haloring', 'buddy/firstspark_spark', ...COGS.map((c) => `buddy/firstspark_${c}`)],
    build(s) {
      const { ctx } = s;
      const k = Math.min(s.w / 184, (s.h * 0.94) / 178);
      // a little more than the screen: the scene may shake
      const half = s.w / 2 / k + 8;
      const top = -(s.h * 0.5 + 72 * k) / k - 8;
      const low = (s.h * 0.5 - 72 * k) / k + 8;
      const far = Math.hypot(half, Math.max(-top, low));
      const MX = 0;
      const MY = -56;
      const FIRST = 0.42;
      const PEN = 0.95;
      const DRAWN = 2.3;
      const FALL = 2.5;
      const BANG = 2.95;
      const PLATE = 3.62;
      const LEGS = [3.84, 3.94] as const;
      const ARMS = [4.06, 4.16] as const;
      const CATCH = 4.5;
      const LIGHT = 4.78;
      const WAKE = 5.02;
      const CALL = 5.36;

      const deep = ctx.createRadialGradient(MX, MY, 6, MX, MY, far);
      deep.addColorStop(0, '#7A1238');
      deep.addColorStop(0.28, '#3E0C46');
      deep.addColorStop(0.62, '#160A3A');
      deep.addColorStop(1, '#050314');
      const blaze = ctx.createRadialGradient(MX, MY, 2, MX, MY, far);
      blaze.addColorStop(0, 'rgba(255,255,240,1)');
      blaze.addColorStop(0.16, 'rgba(255,214,120,0.95)');
      blaze.addColorStop(0.4, 'rgba(255,82,40,0.7)');
      blaze.addColorStop(1, 'rgba(150,10,70,0)');
      const ray = ctx.createLinearGradient(0, -24, 0, -far);
      ray.addColorStop(0, 'rgba(255,226,150,0.5)');
      ray.addColorStop(0.5, 'rgba(255,96,60,0.2)');
      ray.addColorStop(1, 'rgba(255,60,60,0)');
      const pillar = ctx.createLinearGradient(-16, 0, 16, 0);
      pillar.addColorStop(0, 'rgba(255,90,40,0)');
      pillar.addColorStop(0.3, 'rgba(255,170,70,0.55)');
      pillar.addColorStop(0.5, 'rgba(255,255,236,1)');
      pillar.addColorStop(0.7, 'rgba(255,170,70,0.55)');
      pillar.addColorStop(1, 'rgba(255,90,40,0)');

      // the drawing: himself, in one line, before he is there. A wheel with a face, and a hammer in its hand
      const line: [number, number][] = [];
      for (let i = 0; i <= 16; i++) {
        const a = Math.PI * 0.5 + (i / 16) * TAU;
        const r = i % 2 ? 41 : 31;
        line.push([MX + r * Math.cos(a) - 6, MY + 8 + r * Math.sin(a)]);
      }
      const from = line.length;
      line.push([14, -34], [40, -38], [52, -46], [52, -86], [40, -92], [40, -100], [66, -100], [66, -92], [52, -86]);
      const n = line.length;
      const along = new Float32Array(n);
      for (let i = 1; i < n; i++) along[i] = along[i - 1]! + Math.hypot(line[i]![0] - line[i - 1]![0], line[i]![1] - line[i - 1]![1]);
      const whole = along[n - 1]!;
      const eyeAt = [[-17, -56], [4, -56]] as const;
      const dust = new Float32Array(70 * 3);
      for (let i = 0; i < 70; i++) {
        dust[i * 3] = i * 2.39996;
        dust[i * 3 + 1] = 0.16 + 0.84 * ((i * 0.75488) % 1);
        dust[i * 3 + 2] = i * 1.7;
      }

      const r = { body: row(0), legL: row(0), legR: row(0), armL: row(0), armR: row(0), hammer: row(0), hand: row(0), spark: row(0), haloring: row(0), lids: row(1, 1), grin: row(1, 0) };
      const wheels: readonly Row[] = COGS.map(() => row(0));
      const held = { ...own, ...r, halo: HUSH, halosign: HUSH, ...Object.fromEntries(COGS.map((c, i) => [c, wheels[i]!])) };
      const cheerHeld = { ...held, armL: [0, 0, 2.1], armR: [0, 0, -0.8], hammer: [0, 0, 0.35], legL: [-1, -5, 0.35], legR: [1, -5, -0.3] } as const;
      let whirl = 0;
      let wide = 0;
      let wild = 0;
      let fire = 0;
      const act = acting(first, (t, set) => {
        const b = breath(t, 3.8);
        set('aura', 0, -4.2 + 1.8 * b, 0);
        set('legL', 0, -4.2 + 1.8 * breath(t - 0.22, 3.8), 0.07);
        set('legR', 0, -4.2 + 1.8 * breath(t - 0.34, 3.8), -0.07);
        burn(t * 1.2, set, wild);
        // his fire breaks out from one moment to the next
        for (const f of FIRES) size(f, f[3] * fire, f[4] * fire);
        orbit(set, whirl, wide, t * 1.4, 1);
        set('haloring', 0, 0, -t * 0.3);
        set('spark', 0, 0, t < CATCH ? t * 2.4 : 0.1 * Math.sin(t * 2));
      }, { idle: held, cheer: { ...first.poses.cheer, ...cheerHeld } });

      /** A plate comes flying and sits: size from nothing, a place it comes from, and a small knock at the end. */
      function fly(q: Row, t: number, when: number, dx: number, dy: number, turn: number): void {
        const u = span(t, when - 0.34, when);
        const e = 1 - u * u * u;
        set5(q, dx * e, dy * e, turn * e, u > 0 ? (0.5 + 0.5 * u) * (1 + 0.1 * jolt(t, when, 0.24, 2)) : 0);
      }

      function rays(t: number, power: number): void {
        const was = ctx.globalAlpha;
        ctx.save();
        ctx.translate(MX, MY);
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = ray;
        for (let i = 0; i < 14; i++) {
          ctx.save();
          ctx.rotate((i / 14) * TAU + t * (i % 2 ? 0.13 : -0.09));
          ctx.globalAlpha = was * power * (0.45 + 0.4 * Math.sin(t * 2.1 + i * 2.3));
          const w = i % 3 ? 0.055 : 0.1;
          ctx.beginPath();
          ctx.moveTo(0, -20);
          ctx.lineTo(far * w, -far);
          ctx.lineTo(-far * w, -far);
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }

      return play(s, {
        seconds: 7,
        moments: [2.35, 5.24, 5.9],
        glow: '#FF5A2A',
        colours: ['#FFF2C0', '#FF8A3A', '#FF3448', '#FFFFFF'],
        cues: [
          [FIRST, (h) => (h.stage.sound('tick'), h.stage.buzz(12), h.burst('ring', 1, MX, MY, 0, 0, 22, 0.6, 2))],
          [0.72, (h) => h.stage.buzz(8)],
          ...[0, 4, 8, 12, 16, 20, 24].map((i, j) => [PEN + (DRAWN - PEN) * Math.min(1, along[Math.min(i, n - 1)]! / whole), (h: Hatch) => (h.stage.sound(j % 2 ? 'tick' : 'radiantChime'), h.stage.buzz(6))] as const),
          [FALL, (h) => h.stage.sound('introRise')],
          [BANG, (h) => {
            h.stage.sound('introImpact');
            h.stage.sound('buddyHatch');
            h.stage.buzz([80, 30, 60, 30, 40]);
            h.stage.light(0.8);
            h.burst('ring', 1, MX, MY, 0, 0, 150, 0.9, 0);
            h.burst('ring', 1, MX, MY, 0, 0, 96, 0.7, 2);
            h.burst('spark', 30, MX, MY, 270, 250, 6, 1.4, 0, 0);
            h.burst('spark', 16, MX, MY + 30, 200, 60, 5, 1.5, 2, 0);
          }],
          [PLATE, (h) => (h.stage.sound('placeSeal'), h.stage.buzz(26), h.burst('ring', 1, 0, -45, 0, 0, 52, 0.45, 0), h.burst('spark', 10, 0, -45, 130, 110, 4, 0.5, 1, 0))],
          ...LEGS.map((when, i) => [when, (h: Hatch) => (h.stage.sound('eggLand'), h.stage.buzz(12), h.burst('spark', 5, i ? 14 : -14, -10, 60, 40, 3.5, 0.4, 1, 10))] as const),
          ...ARMS.map((when, i) => [when, (h: Hatch) => (h.stage.sound('eggLand'), h.stage.buzz(12), h.burst('spark', 5, i ? 36 : -36, -34, 60, 50, 3.5, 0.4, 1, 0))] as const),
          [CATCH, (h) => (h.stage.sound('placeSeal'), h.stage.buzz([30, 20, 40]), h.stage.light(0.2), h.burst('ring', 1, 50, -42, 0, 0, 44, 0.45, 0), h.burst('spark', 14, 50, -42, 120, 120, 5, 0.6, 0, 0))],
          [LIGHT, (h) => (h.stage.sound('chestOpen'), h.stage.buzz(30), h.burst('spark', 20, 0, -84, 90, 130, 6, 0.9, 1, 60))],
          [WAKE, (h) => h.stage.sound('radiantChime')],
          [CALL, (h) => {
            h.stage.sound('buddyCall');
            h.stage.sound('introImpact');
            h.stage.light(0.5);
            h.stage.buzz([60, 30, 90]);
            h.burst('ring', 1, MX, MY, 0, 0, 130, 0.8, 0);
            h.burst('ring', 1, MX, MY, 0, 0, 84, 0.6, 1);
            h.burst('spark', 30, 0, -90, 260, 170, 6, 1.4, 0, 90);
          }],
        ],
        draw: framed(s, { from: 3.7, to: 5.1, zoom: 1.28, tall: 134, dx: -4 }, (h, t) => {
          const was = ctx.globalAlpha;
          const here = easeInOut(span(t, 0, 0.3));
          ctx.globalAlpha = was * here;
          ctx.fillStyle = '#030109';
          ctx.fillRect(-half, top, half * 2, low - top);
          ctx.globalAlpha = was;

          const open = easeOutCubic(span(t, BANG, BANG + 1.3));
          const call = easeOutBack(span(t, CALL - 0.04, CALL + 0.55), 1.2);
          if (t >= BANG) {
            ctx.globalAlpha = was * Math.min(1, open * 1.6);
            ctx.fillStyle = deep;
            ctx.fillRect(-half, top, half * 2, low - top);
            ctx.globalAlpha = was;
            // stars run outward and slow down
            for (let i = 0; i < 70; i++) {
              const a = dust[i * 3]! + 0.05 * t;
              const q = dust[i * 3 + 1]! * far * (0.1 + 0.9 * open) * (1 + 0.02 * (t - BANG));
              h.shine(MX + Math.cos(a) * q, MY + Math.sin(a) * q, i % 6 ? 1.7 : 3.6, 0.55 + 0.4 * Math.sin(t * 3 + dust[i * 3 + 2]!), i % 4 === 0 ? 1 : 3);
            }
            rays(t, open * (0.55 + 0.45 * Math.min(1, call)));
            // the galaxy lies on its side and turns
            ctx.save();
            ctx.translate(MX, MY + 4);
            ctx.rotate(-0.24);
            const g = (0.12 + 1.02 * open + 0.1 * Math.min(1, call)) * clamp(half / 100, 1, 1.45);
            ctx.scale(g * 1.12, g * 0.62);
            h.pic('buddy/firstspark_xgalaxy', 0, 0, -t * 0.42 - 4 * open, 1, 1, Math.min(1, open * 2) * 0.95);
            ctx.restore();
          }

          // before that: one point of light, and what it draws
          if (t < BANG && t > FIRST - 0.05) {
            const u = span(t, PEN, DRAWN);
            const e = u * u * (3 - 2 * u) * 0.35 + u * 0.65;
            const reach = e * whole;
            const fall = span(t, FALL, BANG);
            const g = 1 - fall * fall * fall;
            const flash = hold(span(t, DRAWN, FALL + 0.1), 0.3);
            ctx.save();
            ctx.translate(MX, MY);
            ctx.rotate(2.6 * fall * fall * fall);
            ctx.scale(g, g);
            ctx.translate(-MX, -MY);
            let x = MX;
            let y = MY;
            if (u > 0) {
              ctx.lineJoin = 'round';
              ctx.lineCap = 'round';
              ctx.beginPath();
              x = line[0]![0];
              y = line[0]![1];
              ctx.moveTo(x, y);
              for (let i = 1; i < n && along[i - 1]! < reach; i++) {
                const v = clamp((reach - along[i - 1]!) / Math.max(0.01, along[i]! - along[i - 1]!), 0, 1);
                x = line[i - 1]![0] + (line[i]![0] - line[i - 1]![0]) * v;
                y = line[i - 1]![1] + (line[i]![1] - line[i - 1]![1]) * v;
                if (i === from) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
              }
              ctx.globalCompositeOperation = 'lighter';
              ctx.globalAlpha = was * (0.28 + 0.4 * flash);
              ctx.strokeStyle = '#FF3A1E';
              ctx.lineWidth = 6;
              ctx.stroke();
              ctx.globalAlpha = was * (0.8 + 0.2 * flash);
              ctx.strokeStyle = '#FFC070';
              ctx.lineWidth = 1.3 + flash;
              ctx.stroke();
              ctx.globalCompositeOperation = 'source-over';
              ctx.globalAlpha = was;
              for (let i = 0; i < n; i++) {
                const born = clamp((reach - along[i]!) / 14, 0, 1);
                if (born > 0) h.shine(line[i]![0], line[i]![1], (i % 2 ? 7 : 5) * easeOutBack(born, 2.4) * (1 + 0.6 * flash), 0.95, i % 3 ? 0 : 3);
              }
              const looks = easeOutBack(span(t, DRAWN - 0.12, DRAWN + 0.08), 2.4);
              if (looks > 0) for (const [ex, ey] of eyeAt) h.shine(ex, ey, 13 * looks, 1, 3);
            } else if (t > 0.72) {
              const go = easeInOut(span(t, 0.74, PEN));
              x = MX + (line[0]![0] - MX) * go;
              y = MY + (line[0]![1] - MY) * go;
            }
            // the spark itself, with a heartbeat
            const beat = Math.exp(-(((t - FIRST) / 0.09) ** 2)) + Math.exp(-(((t - 0.72) / 0.09) ** 2));
            const lit = easeOutBack(span(t, FIRST - 0.05, FIRST + 0.1), 2);
            if (u < 1 || fall > 0) {
              h.shine(x, y, (20 + 26 * beat) * lit, 0.8, 2);
              h.shine(x, y, (9 + 7 * beat) * lit, 1, 3);
            }
            ctx.restore();
            // what was drawn falls into one point
            if (fall > 0) {
              const f3 = fall * fall;
              for (let i = 0; i < 30; i++) {
                const v = (fall * 1.7 + ((i * 0.75488) % 1)) % 1;
                const a = dust[i * 3]! + 2.4 * v * v;
                const q = 120 * (1 - v * v);
                h.shine(MX + Math.cos(a) * q, MY + Math.sin(a) * q, 3.4 * (1 - 0.5 * v), f3 * Math.sin(v * Math.PI), i % 3);
              }
              h.shine(MX, MY, 14 + 34 * f3, f3, 3);
            }
          }

          if (t < BANG) return;
          // the bang: everything at once
          const blast = 1 - span(t, BANG, BANG + 0.75);
          if (blast > 0) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = was * blast * blast;
            ctx.translate(MX, MY);
            const q = 0.2 + 1.1 * easeOutCubic(1 - blast);
            ctx.scale(q, q);
            ctx.translate(-MX, -MY);
            ctx.fillStyle = blaze;
            ctx.fillRect(MX - far, MY - far, far * 2, far * 2);
            ctx.restore();
          }

          if (call > 0) {
            // the whole sky is his: two rings of figures, one behind the other
            h.shine(MX, MY, 120 * Math.min(1.1, call), 0.6 * Math.min(1, call), 2);
            h.pic('buddy/firstspark_halo', 0, 0, t * 0.22 + 1 - call, 0.3 + 0.92 * call, undefined, Math.min(1, call), 0, MY);
          }
          // a pillar of light where the hammer points
          const beam = hold(span(t, CALL - 0.02, CALL + 0.9), 0.14);
          if (beam > 0) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = was * beam * 0.9;
            ctx.translate(30, 0);
            ctx.scale(0.4 + 1.1 * beam, 1);
            ctx.fillStyle = pillar;
            ctx.fillRect(-16, top, 32, -top - 112);
            ctx.restore();
          }

          // he is put together by his own light
          const heart = easeOutBack(span(t, BANG + 0.02, BANG + 0.4), 1.8);
          const seat = span(t, PLATE - 0.3, PLATE);
          set5(r.body, 0, 0, 0, seat > 0 ? (1.7 - 0.7 * easeOutCubic(seat)) * (1 + 0.08 * jolt(t, PLATE, 0.25, 2)) : 0);
          fly(r.legL, t, LEGS[0], -50, 46, -2.4);
          fly(r.legR, t, LEGS[1], 50, 46, 2.4);
          fly(r.armL, t, ARMS[0], -80, -30, 3);
          fly(r.armR, t, ARMS[1], 60, 30, -2.6);
          fly(r.hand, t, ARMS[1], 40, 10, 0);
          fly(r.hammer, t, CATCH, 46, -110, 9);
          size(r.spark, t > PLATE - 0.1 ? 1 + 0.5 * jolt(t, PLATE, 0.3, 1) + 0.4 * hold(span(t, CALL, CALL + 0.6), 0.2) : 0);
          fire = easeOutBack(span(t, LIGHT - 0.04, LIGHT + 0.26), 2.6);
          wild = 0.7 * hold(span(t, CALL - 0.1, CALL + 1), 0.15);
          whirl = 0.4 * t + 6 * (1 - easeOutCubic(span(t, BANG, BANG + 1.7)));
          wide = 0.05 + 1.02 * easeOutBack(span(t, BANG + 0.05, BANG + 1.0), 1.5) + 0.14 * hold(span(t, CALL, CALL + 1.2), 0.2);
          for (let i = 0; i < 6; i++) size(wheels[i]!, clamp((t - BANG - 0.06) * 5, 0, 1));
          size(r.haloring, easeOutBack(span(t, WAKE - 0.1, WAKE + 0.3), 1.4));
          r.lids[4] = 1 - easeOutBack(span(t, WAKE, WAKE + 0.14), 1) + hold(span(t, 6.5, 6.66), 0.4);
          r.grin[4] = easeOutBack(span(t, CALL - 0.1, CALL + 0.04));
          const cheer = span(t, CALL - 0.12, CALL + 0.06) * (1 - easeInOut(span(t, 6.28, 6.5)));
          const crouch = 5 * hold(span(t, CALL - 0.3, CALL - 0.02), 0.5);
          const y = crouch - 10 * Math.sin(span(t, CALL - 0.04, CALL + 0.5) * Math.PI);
          const quake = 3 * jolt(t, BANG, 0.6, 5) + 1.6 * jolt(t, PLATE, 0.25, 3) + 2 * jolt(t, CATCH, 0.3, 3) + 2 * jolt(t, CALL, 0.4, 4);

          if (seat < 1) {
            // only the light he is made of
            h.shine(MX, -45, 74 * heart * (1 + 0.05 * Math.sin(t * 20)), 0.95 * (1 - seat * 0.6), 2);
            h.shine(MX, -45, 40 * heart, 1 - seat * 0.5, 0);
            const [sx, sy] = B.JOINT['firstspark_spark']!;
            h.pic('buddy/firstspark_spark', MX - sx, (-45 - sy) * (1 - seat), t * 5, 2.6 * heart * (1 - 0.6 * seat), undefined, 1, sx, sy);
          }
          h.shine(0, 4, 62, 0.4 * seat, 2);
          h.shade(0, 4, 44, 8 - y);
          ctx.save();
          ctx.translate(quake * 0.6, quake);
          h.buddy(act, 0, y, cheer > 0 ? 'cheer' : 'idle', 'idle', cheer > 0 ? cheer : 1, t, 0.94);
          ctx.restore();
          if (fire > 0 && t < LIGHT + 0.6) h.shine(0, -92, 60 * (1 - span(t, LIGHT, LIGHT + 0.6)), 0.8, 0);
        }),
      });
    },
  },
};

/** The oldest blow there is: a star of light, a wheel of white gold round it, and the sparks leave a figure in the sky. */
function strike(ctx: Ctx, x: number, y: number, age: number, r: number): void {
  const p = clamp(age / 0.68, 0, 1);
  if (p >= 1) return;
  const out = easeOutCubic(p);
  const open = easeOutBack(clamp(p / 0.28, 0, 1), 1.7);
  const fade = 1 - smooth((p - 0.55) / 0.45);
  ctx.save();
  ctx.lineJoin = 'round';
  // the wheel
  ctx.globalAlpha = fade;
  gearPath(ctx, x, y, r * (0.3 + 0.5 * out), 14, 1.5 * out);
  ctx.moveTo(x + r * (0.2 + 0.36 * out), y);
  ctx.arc(x, y, r * (0.2 + 0.36 * out), 0, TAU, true);
  ctx.strokeStyle = '#6A1010';
  ctx.lineWidth = r * 0.04;
  ctx.stroke();
  ctx.fillStyle = '#FFEFD6';
  ctx.fill('evenodd');
  // the star, red and then white
  const s = open * (1 - 0.75 * p * p);
  starPath(ctx, x, y, r * 1.1 * s, r * 0.24 * s, 8, 0.2 * p);
  ctx.strokeStyle = '#6A0818';
  ctx.stroke();
  ctx.fillStyle = '#FF3A24';
  ctx.fill();
  starPath(ctx, x, y, r * 0.8 * s, r * 0.17 * s, 8, 0.2 * p);
  ctx.fillStyle = '#FFC24A';
  ctx.fill();
  starPath(ctx, x, y, r * 0.5 * s, r * 0.13 * s, 4, 0);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  // seven sparks fly out, and a line finds them one by one
  ctx.globalCompositeOperation = 'lighter';
  const drawn = clamp((p - 0.16) / 0.42, 0, 1) * 7;
  ctx.beginPath();
  for (let i = 0; i <= 7; i++) {
    const j = i % 7;
    const a = -Math.PI / 2 + (j / 7) * TAU;
    const q = r * (j % 2 ? 0.92 : 1.24) * (0.3 + 0.7 * out);
    const px = x + Math.cos(a) * q;
    const py = y + Math.sin(a) * q;
    if (!i) ctx.moveTo(px, py);
    else if (i <= drawn) ctx.lineTo(px, py);
  }
  ctx.strokeStyle = '#FF9A5A';
  ctx.lineWidth = r * 0.028;
  ctx.stroke();
  ctx.fillStyle = '#FFF2C8';
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI / 2 + (i / 7) * TAU;
    const q = r * (i % 2 ? 0.92 : 1.24) * (0.3 + 0.7 * out);
    const big = r * 0.12 * (1 + 0.5 * Math.sin(p * 18 + i * 2)) * fade;
    starPath(ctx, x + Math.cos(a) * q, y + Math.sin(a) * q, big, big * 0.22, 4, 0);
    ctx.fill();
  }
  ctx.globalAlpha = (1 - p) ** 2.6;
  ctx.fillStyle = '#FFE2A0';
  ctx.beginPath();
  ctx.arc(x, y, r * (0.3 + 0.5 * out), 0, TAU);
  ctx.fill();
  ctx.restore();
}

const firstspark: BuddySkin = {
  id: 'firstspark',
  buddy: 'pip',
  name: 'First Spark',
  blurb: 'Before the first wheel turned, there was him.',
  rarity: 'PRIMORDIAL',
  feat: 'stars24',
  module: first,
  strike,
  debut: first.hatch,
};
export default firstspark;
