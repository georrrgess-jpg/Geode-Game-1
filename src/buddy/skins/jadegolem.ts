/** The Jade Temple Guardian (Golem): polished green stone and gold wire under a temple roof. The lotus on it opens when he is glad. */
import * as B from './_boxesE';
import { acting, clamp, easeInOut, easeOutBack, easeOutCubic, jolt, play, span, TAU } from '../cast/_hatch';
import { breath, FOLDED, habit, hold, smooth, type BuddyModule } from '../cast/_kit';
import { partsOf } from '../cast/_kitNew';
import { lerp, type Ctx } from '../../render/fxMath';
import { framed, row, size } from './_showA';
import type { BuddySkin } from './types';

const disc = row();
const halo = row(0);
const bud = row();
const bloom = row(0);
const eyes = row(1, 0);
const own = { disc, halo, bud, bloom, lids: eyes };
const SQUINT = [0, 0, 0, 1, 0.34] as const;

/** The flower on his roof, from shut (0) to wide open (1); it may swing a little beyond. */
function flower(open: number, shut = bud, wide = bloom): void {
  const o = Math.max(0, open);
  const turn = clamp((o - 0.12) / 0.2, 0, 1);
  size(shut, turn < 1 ? (1 + 0.5 * o) : 0, turn < 1 ? 1 - 0.3 * o : 0);
  size(wide, turn > 0 ? 0.4 + 0.6 * o : 0, turn > 0 ? 0.55 + 0.45 * o : 0);
}

const guardian: BuddyModule = {
  id: 'jadegolem',
  pack: 'buddy-jadegolem',
  size: 1.02,
  parts: partsOf(B, 'jadegolem', [
    ['aura', null, 'aura'], ['halo', 'aura', 'effect'], ['disc', 'aura'], ['legL', null], ['legR', null], ['body', 'aura'],
    ['lids', 'body'], ['grin', 'body'], ['outfit', 'body', 'outfit'], ['bud', 'body'], ['bloom', 'body'], ['armL', 'aura'], ['armR', 'aura'],
  ]),
  poses: {
    idle: { ...own, grin: FOLDED },
    blink: { ...own, lids: [0, 0, 0], grin: FOLDED },
    windup: { ...own, aura: [-7, 2, -0.13], lids: SQUINT, grin: FOLDED, armR: [-3, -3, -1.75], armL: [2, 0, 0.18] },
    hit: { ...own, aura: [4, 2, 0.12], lids: SQUINT, grin: FOLDED, armR: [-8, 4, -0.5], armL: [0, 0, 0.35] },
    cheer: { ...own, aura: [0, -5, 0], armL: [-3, 0, 2.4], armR: [3, 0, -2.4], legL: [0, -3, 0.1], legR: [0, -3, -0.1] },
  },
  tip: [76, -28],
  live(t, set) {
    const b = breath(t, 3.8);
    set('body', 0, 0.9 * b, 0);
    set('armL', -0.6 * b, 0.6 * b, 0.022 * b);
    set('armR', 0.6 * b, 0.6 * b, -0.022 * b);
    set('disc', 0, 0.8 * breath(t - 0.5, 3.8), t * 0.1);
    size(halo, 0);
    size(eyes, 1, 0);
    flower(0.05 + 0.05 * breath(t - 0.8, 3.8));
    set('bud', 0, 0, 0.05 * Math.sin(t * 1.3));
    // he sinks into thought, and rises: a hand's breadth over the ground, the flower half open
    const p = habit(t, 13, 5, 0.42);
    if (p < 0) return;
    const up = hold(p, 0.24);
    const y = -9 * up + 1.6 * up * Math.sin(p * 17);
    set('aura', 0, y, 0);
    set('legL', 2.5 * up, y - 4 * up, -0.16 * up);
    set('legR', -2.5 * up, y - 4 * up, 0.16 * up);
    set('armL', 4 * up, 0, -0.26 * up);
    set('armR', -4 * up, 0, 0.26 * up);
    eyes[4] = hold(clamp((p - 0.1) / 0.8, 0, 1), 0.1);
    flower(0.05 + 0.52 * hold(clamp((p - 0.2) / 0.7, 0, 1), 0.3));
  },
  trick(t, set) {
    // fists together, a bow, and the lotus flies open over a flower of light
    const p = clamp(t / 0.8, 0, 1);
    const shut = smooth(p / 0.26) * (1 - smooth((p - 0.62) / 0.34));
    const go = clamp((p - 0.3) / 0.7, 0, 1);
    const open = easeOutBack(clamp(go / 0.42, 0, 1), 2.2) * (1 - smooth((go - 0.76) / 0.24));
    set('armL', 7 * shut, -2 * shut, -0.42 * shut);
    set('armR', -7 * shut, -2 * shut, 0.42 * shut);
    const hop = -9 * Math.sin(clamp(go / 0.7, 0, 1) * Math.PI);
    set('aura', 0, 4 * smooth(p / 0.26) * (1 - go) + hop + 2.5 * jolt(go, 0.7, 0.3, 2), 0);
    set('legL', 0, hop * 0.9, 0);
    set('legR', 0, hop * 0.9, 0);
    set('disc', 0, 0, (TAU / 4) * easeOutCubic(go));
    size(disc, 1 + 0.1 * Math.sin(go * Math.PI));
    size(halo, go > 0 ? (0.4 + 0.75 * easeOutBack(clamp(go / 0.55, 0, 1), 1.4)) * (1 - smooth((go - 0.86) / 0.14)) : 0);
    set('halo', 0, 0, 0.5 * go);
    flower(go > 0 ? open : 0);
    eyes[4] = shut * (1 - clamp(go * 3, 0, 1));
  },
  hatch: {
    seconds: 6,
    assets: ['buddy/jadegolem_xlotus', 'buddy/jadegolem_halo', 'buddy/jadegolem_bud'],
    build(s) {
      const { ctx } = s;
      const k = Math.min(s.w / 184, (s.h * 0.94) / 178);
      // a little more than the screen: the scene may shake
      const half = s.w / 2 / k + 8;
      const top = -(s.h * 0.5 + 72 * k) / k - 8;
      const low = (s.h * 0.5 - 72 * k) / k + 8;
      const SHORE = -10;
      const night = ctx.createLinearGradient(0, top, 0, SHORE);
      night.addColorStop(0, '#0A1240');
      night.addColorStop(0.55, '#1D3A78');
      night.addColorStop(1, '#5B86A8');
      const pond = ctx.createLinearGradient(0, SHORE, 0, Math.max(low, 60));
      pond.addColorStop(0, '#3E7C9A');
      pond.addColorStop(0.3, '#154A6A');
      pond.addColorStop(1, '#071230');
      // above the edge all is lit, below it still sleeps
      const sleep = ctx.createLinearGradient(0, -16, 0, 16);
      sleep.addColorStop(0, 'rgba(4,10,36,0)');
      sleep.addColorStop(1, 'rgba(4,10,36,0.66)');
      /** Bamboo: side, how far from the edge, how thick, how it leans. */
      const canes = [[-1, 0.06, 5.4, 3], [-1, 0.2, 3.6, -2], [-1, 0.33, 2.6, 4], [1, 0.05, 4.6, -3], [1, 0.17, 5.6, 2], [1, 0.31, 2.8, -4]] as const;
      /** Lotuses of the pond: where, how large, when. */
      const pads = [[-0.72, 22, 0.62, 0.1], [0.7, 17, 0.54, 0.2], [-0.42, 44, 0.8, 0.28], [0.5, 47, 0.86, 0.36], [-0.86, 62, 0.9, 0.44], [0.06, 72, 0.95, 0.5]] as const;

      const LAND = 1.5;
      const EYES = 2.72;
      const LEFT = 3.18;
      const RIGHT = 3.5;
      const OPEN = 4.2;
      const [HX, HY] = B.JOINT['jadegolem_halo']!;
      const [FX, FY] = B.JOINT['jadegolem_bud']!;

      const lids = row(1, 1);
      const grin = row(1, 0);
      const shut = row(0);
      const wide = row(0);
      const held = { ...own, lids, grin, bud: shut, bloom: wide };
      let at = 0;
      const act = acting(guardian, (t, set) => {
        size(halo, 0);
        size(disc, 1);
        const alive = span(at, EYES, 3.1);
        set('disc', 0, 0, 0.5 * easeInOut(span(at, OPEN, 6)) + 0.1 * alive * (at - EYES));
        set('body', 0, 0.8 * alive * breath(t, 3.4), 0);
        const l = hold(span(at, LEFT - 0.36, LEFT), 0.62);
        const r = hold(span(at, RIGHT - 0.36, RIGHT), 0.62);
        const meet = smooth(span(at, 3.74, 4.0)) * (1 - span(at, OPEN - 0.1, OPEN));
        set('armL', 7 * meet, -2 * meet, 1.5 * l - 0.42 * meet);
        set('armR', -7 * meet, -2 * meet, -1.5 * r + 0.42 * meet);
        set('aura', 0, 3 * meet, 0);
      }, {
        idle: held,
        cheer: { ...guardian.poses.cheer, ...held },
      });

      function bamboo(t: number): void {
        ctx.lineCap = 'round';
        for (const [side, off, w, lean] of canes) {
          const x = side * half * (1 - off);
          const sway = lean + 1.5 * Math.sin(t * 0.9 + off * 20);
          ctx.strokeStyle = w > 4 ? '#1E6A4A' : '#17514A';
          ctx.lineWidth = w;
          ctx.beginPath();
          for (let y = SHORE + 6, i = 0; y > top; y -= 27, i++) {
            const a = (y - SHORE) / top;
            const b = (y - 24 - SHORE) / top;
            ctx.moveTo(x + sway * a * a * 3, y);
            ctx.lineTo(x + sway * b * b * 3, y - 24);
          }
          ctx.stroke();
          if (w < 3) continue;
          // leaves
          ctx.fillStyle = w > 4 ? '#2E8A5C' : '#1F6A54';
          ctx.beginPath();
          for (let y = SHORE - 48, i = 0; y > top; y -= 27, i++) {
            const a = (y - SHORE) / top;
            const lx = x + sway * a * a * 3;
            for (let j = 0; j < 2; j++) {
              const q = (j ? 0.5 : 2.5) + 0.12 * Math.sin(t * 1.3 + i + j) + (i % 3) * 0.12;
              const [c, d] = [Math.cos(q), Math.sin(q)];
              ctx.moveTo(lx, y);
              ctx.quadraticCurveTo(lx + c * 9 - d * 3.4, y + d * 9 + c * 3.4, lx + c * 20, y + d * 20);
              ctx.quadraticCurveTo(lx + c * 9 + d * 3.4, y + d * 9 - c * 3.4, lx, y);
            }
          }
          ctx.fill();
        }
      }
      /** A ring on the water, from his feet outwards. */
      function ripple(t: number, from: number, alpha: number): void {
        const u = span(t, from, from + 1.3);
        if (u <= 0 || u >= 1) return;
        const o = easeOutCubic(u);
        ctx.globalAlpha = alpha * (1 - u);
        ctx.strokeStyle = '#C8FFF0';
        ctx.lineWidth = 2.2 * (1 - u) + 0.4;
        ctx.beginPath();
        ctx.ellipse(0, 9, 70 + 110 * o, 15 + 30 * o, 0, 0, TAU);
        ctx.stroke();
      }

      return play(s, {
        seconds: 6,
        moments: [1.3, 2.3, 5.2],
        glow: '#4BE6AC',
        colours: ['#8CF0C4', '#FFD774', '#FFB4D0', '#FFFFFF'],
        cues: [
          [0.02, (h) => h.stage.sound('radiantHush')],
          [0.5, (h) => h.stage.sound('introDusk')],
          [LAND, (h) => {
            h.stage.sound('radiantChime');
            h.stage.buzz(14);
            h.burst('ring', 1, FX, FY, 0, 0, 46, 0.7, 1);
            h.burst('spark', 14, FX, FY - 6, 110, 50, 5, 0.9, 1, 14);
          }],
          [LAND + 0.2, (h) => h.stage.sound('introRise')],
          [EYES, (h) => (h.stage.sound('eggLand'), h.stage.buzz(16), h.burst('spark', 6, -10, -52, 60, 30, 4, 0.6, 1, 10), h.burst('spark', 6, 12, -52, 60, 30, 4, 0.6, 1, 10))],
          [LEFT, (h) => (h.stage.sound('chestShake'), h.stage.buzz(26), h.burst('spark', 9, -50, 2, 90, 60, 4, 0.7, 3, 20), h.burst('ring', 1, -50, 0, 0, 0, 30, 0.4, 0))],
          [RIGHT, (h) => (h.stage.sound('introImpact'), h.stage.buzz(30), h.burst('spark', 9, 54, 2, 90, 60, 4, 0.7, 3, 20), h.burst('ring', 1, 54, 0, 0, 0, 30, 0.4, 0))],
          [OPEN, (h) => {
            h.stage.sound('buddyCall');
            h.stage.sound('placeSeal');
            h.stage.buzz([30, 30, 60]);
            h.stage.light(0.28);
            h.burst('ring', 1, 0, FY, 0, 0, 80, 0.8, 1);
            h.burst('spark', 34, 0, FY, 190, 110, 6, 1.2, 1, 90);
          }],
        ],
        draw: framed(s, { from: 3.7, to: 4.7, zoom: 1.14, tall: 142 }, (h, t) => {
          at = t;
          const was = ctx.globalAlpha;
          const dark = easeInOut(span(t, 0, 0.4));
          const day = easeInOut(span(t, OPEN - 0.05, OPEN + 0.7));
          ctx.globalAlpha = was * dark;
          ctx.fillStyle = night;
          ctx.fillRect(-half, top, half * 2, SHORE - top + 0.5);
          ctx.fillStyle = pond;
          ctx.fillRect(-half, SHORE, half * 2, low - SHORE);
          // the moon stands behind his gate
          h.shine(0, -78, 118, dark * (0.34 + 0.12 * day), 3);
          ctx.fillStyle = '#F4F3D8';
          ctx.beginPath();
          ctx.arc(0, -78, 62, 0, TAU);
          ctx.fill();
          ctx.globalAlpha = was * dark * 0.35;
          ctx.fillStyle = '#C9D3BE';
          ctx.beginPath();
          ctx.arc(-30, -104, 9, 0, TAU);
          ctx.arc(33, -92, 13, 0, TAU);
          ctx.arc(22, -122, 6, 0, TAU);
          ctx.fill();
          // and lies in the water
          ctx.fillStyle = '#F4F3D8';
          for (let i = 0; i < 7; i++) {
            const w = 52 - 5 * i + 6 * Math.sin(t * 1.7 + i * 2);
            ctx.globalAlpha = was * dark * (0.42 - 0.05 * i);
            ctx.fillRect(-w + 3 * Math.sin(t + i), 22 + i * 8, w * 2, 2.4);
          }
          ctx.globalAlpha = was * dark;
          bamboo(t);
          ripple(t, LAND + 0.1, was * 0.5);
          ripple(t, LEFT, was * 0.8);
          ripple(t, RIGHT, was * 0.8);
          ripple(t, OPEN, was);
          ripple(t, OPEN + 0.22, was * 0.8);
          ctx.globalAlpha = was;

          const glory = easeOutBack(span(t, OPEN - 0.04, OPEN + 0.42), 1.5);
          if (glory > 0) {
            h.pic('buddy/jadegolem_halo', 0, -8, t * 0.12, 1.42 * glory, undefined, Math.min(1, glory) * 0.95, HX, HY);
            h.pic('buddy/jadegolem_halo', 0, -8, -t * 0.16, 0.98 * glory, undefined, Math.min(1, glory) * 0.6, HX, HY);
          }
          // the round stone he has stood on for a thousand years
          ctx.globalAlpha = was * dark;
          ctx.fillStyle = '#0B3A34';
          ctx.beginPath();
          ctx.ellipse(0, 12, 80, 16, 0, 0, TAU);
          ctx.fill();
          ctx.fillStyle = '#2C7C66';
          ctx.beginPath();
          ctx.ellipse(0, 5, 80, 16, 0, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = '#E8B84A';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.ellipse(0, 5, 73, 13.4, 0, 0, TAU);
          ctx.stroke();
          ctx.globalAlpha = was;

          const quake = 1.8 * jolt(t, LEFT, 0.3, 4) + 1.8 * jolt(t, RIGHT, 0.3, 4);
          ctx.save();
          ctx.translate(quake * 0.4, quake);
          lids[4] = 1 - easeOutBack(span(t, EYES, EYES + 0.16), 1) + hold(span(t, 2.98, 3.1), 0.4) + hold(span(t, 5.62, 5.78), 0.4);
          grin[4] = easeOutBack(span(t, OPEN, OPEN + 0.12));
          if (t < LAND) size(shut, 0);
          else flower(t < OPEN ? 0.06 + 0.1 * jolt(t, LAND, 0.3, 3) : easeOutBack(span(t, OPEN, OPEN + 0.46), 2.4), shut, wide);
          const cheer = span(t, OPEN - 0.12, OPEN + 0.06) * (1 - easeInOut(span(t, 5.3, 5.6)));
          const hop = 10 * Math.sin(span(t, OPEN - 0.06, OPEN + 0.34) * Math.PI);
          h.shade(0, 4, 60, hop);
          ctx.globalAlpha = was * dark;
          // (with both arms up he is wide: a little smaller, or his fists would leave a phone's screen)
          h.buddy(act, 0, 2 - hop, cheer > 0 ? 'cheer' : 'idle', 'idle', cheer > 0 ? cheer : 1, t, 0.96 - 0.07 * cheer);
          ctx.globalAlpha = was;
          ctx.restore();

          // light runs down him from the flower, and what it has passed is awake
          const edge = lerp(top - 20, -118, easeInOut(span(t, LAND - 0.35, LAND + 0.2))) + (low + 140) * easeInOut(span(t, LAND + 0.2, EYES + 0.1));
          if (t < EYES + 0.1) {
            ctx.globalAlpha = was * dark;
            ctx.save();
            ctx.translate(0, edge);
            ctx.fillStyle = sleep;
            ctx.fillRect(-half, -16, half * 2, low - edge + 16);
            ctx.restore();
            ctx.globalAlpha = was;
            if (t > LAND + 0.2 && edge < 10) for (let i = -3; i <= 3; i++) h.shine(i * 13 + 3 * Math.sin(t * 9 + i), edge + 2 * Math.sin(t * 13 + i * 2), 11 - Math.abs(i), 0.75, i % 2 ? 1 : 3);
          }
          // the bud that comes down to him
          if (t > 0.35 && t < LAND) {
            const u = span(t, 0.35, LAND);
            const x = 26 * Math.sin(u * 7) * (1 - u);
            const y = (top - FY - 20) * (1 - easeInOut(u));
            h.shine(FX + x, FY + y - 10, 34, 0.8, 2);
            h.pic('buddy/jadegolem_bud', x, y, 0.35 * Math.cos(u * 7) * (1 - u), 1, undefined, 1, FX, FY);
          }
          // flowers all over the pond answer
          for (const [px, py, big, late] of pads) {
            if (py > low + 10) continue;
            const o = easeOutBack(span(t, OPEN + late, OPEN + late + 0.4), 1.8);
            if (o <= 0) continue;
            const y = py + 0.9 * Math.sin(t * 1.8 + px * 9);
            h.shine(px * half, y - 8, 30 * big * o, 0.45, 2);
            h.pic('buddy/jadegolem_xlotus', px * half, y, 0.04 * Math.sin(t * 1.4 + px * 5), big * o, undefined, 1, 0, 0);
          }
          // fireflies
          for (let i = 0; i < 14; i++) {
            const x = (((i * 0.618 + 0.018 * t * (1 + (i % 3))) % 1) * 2 - 1) * half;
            const y = 20 - ((i * 0.377 + 0.03 * t * (1 + (i % 2))) % 1) * (20 - top);
            h.shine(x, y, 2.6 + (i % 3), dark * (0.35 + 0.45 * Math.sin(t * 2.3 + i * 1.9)), i % 3 === 0 ? 3 : 1);
          }
        }),
      });
    },
  },
};

/** A lotus of green light opens on the rock in two rounds, and rings run out over water that is not there. */
function strike(ctx: Ctx, x: number, y: number, age: number, r: number): void {
  const p = clamp(age / 0.66, 0, 1);
  if (p >= 1) return;
  const out = easeOutCubic(p);
  const away = 1 - smooth((p - 0.5) / 0.5);
  ctx.save();
  ctx.lineJoin = 'round';
  for (let i = 0; i < 2; i++) {
    const u = clamp(p * 1.25 - i * 0.22, 0, 1);
    if (u <= 0) continue;
    ctx.globalAlpha = 0.85 * (1 - u);
    ctx.strokeStyle = i ? '#FFD774' : '#A8FFE0';
    ctx.lineWidth = r * 0.07 * (1 - u) + 1;
    ctx.beginPath();
    ctx.ellipse(x, y + r * 0.42, r * (0.3 + 1.05 * easeOutCubic(u)), r * (0.09 + 0.3 * easeOutCubic(u)), 0, 0, TAU);
    ctx.stroke();
  }
  for (let ring = 0; ring < 2; ring++) {
    const open = easeOutBack(clamp((p - ring * 0.08) / 0.36, 0, 1), 1.8);
    if (open <= 0) continue;
    const n = 8;
    const long = r * (ring ? 0.56 : 0.92) * open;
    const w = long * 0.24;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = ((i + ring * 0.5) / n) * TAU - 0.25 + 0.35 * out;
      const [c, d] = [Math.cos(a), Math.sin(a)];
      const from = r * 0.14 * out;
      const [px, py] = [x + c * from, y + d * from];
      ctx.moveTo(px, py);
      ctx.quadraticCurveTo(px + c * long * 0.5 - d * w * 1.7, py + d * long * 0.5 + c * w * 1.7, px + c * long, py + d * long);
      ctx.quadraticCurveTo(px + c * long * 0.5 + d * w * 1.7, py + d * long * 0.5 - c * w * 1.7, px, py);
    }
    ctx.globalAlpha = away;
    ctx.fillStyle = ring ? '#FF9CC4' : '#22B47C';
    ctx.fill();
    ctx.strokeStyle = ring ? '#FFF0F6' : '#FFD774';
    ctx.lineWidth = r * 0.028;
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = (1 - p) ** 2;
  ctx.fillStyle = '#FFF2B8';
  ctx.beginPath();
  ctx.arc(x, y, r * (0.2 + 0.26 * out), 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#C8FFE8';
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4 + 0.4;
    const far = r * (0.5 + (0.5 + 0.1 * (i % 3)) * out);
    ctx.globalAlpha = 1 - p;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * far, y + Math.sin(a) * far - r * 0.3 * p, r * 0.045 * (1 - p) + 0.6, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

const jadegolem: BuddySkin = {
  id: 'jadegolem',
  buddy: 'golem',
  name: 'Jade Temple Guardian',
  blurb: 'When he is glad, the lotus on his roof opens.',
  rarity: 'EPIC',
  module: guardian,
  strike,
  debut: guardian.hatch,
};
export default jadegolem;
