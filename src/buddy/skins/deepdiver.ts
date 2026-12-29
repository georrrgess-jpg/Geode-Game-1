/** The Deep Diver: a brass helmet with a lit porthole, a ship's helm to roll on, a lobster's claw for a chisel, and a very small friend with a very large shadow. */
import * as B from './_boxesA';
import { acting, clamp, easeInOut, easeOutBack, easeOutCubic, jolt, play, span, TAU } from '../cast/_hatch';
import { breath, FOLDED, habit, hold, smooth, type BuddyModule } from '../cast/_kit';
import { partsOf } from '../cast/_kitNew';
import type { Ctx } from '../../render/fxMath';
import { framed, row, size, type Row } from './_showA';
import type { BuddySkin } from './types';

/** What closes the claw into one point. */
const SHUT = 0.227;

const halo = row(0);
const beam = row(0);
const octo = row();
const arm = row();
const eyes = row(1, 0);
const bubbles: readonly Row[] = [row(0), row(0), row(0)];
const BUB = ['bubA', 'bubB', 'bubC'] as const;
const own = { halo, halobeam: beam, octo, octoarm: arm, lids: eyes, bubA: bubbles[0]!, bubB: bubbles[1]!, bubC: bubbles[2]! };

/** The friend breathes like a cushion, and his free arm never rests. */
function friend(t: number, set: (part: string, dx: number, dy: number, turn: number) => void, joy = 0): void {
  const b = Math.sin(t * (2.2 + 5 * joy));
  size(octo, 1 + 0.035 * b, 1 - 0.045 * b + 0.05 * joy);
  set('octo', 0, 0, 0.05 * Math.sin(t * 1.3) + 0.1 * joy * Math.sin(t * 9));
  set('octoarm', 0, 0, 0.16 * Math.sin(t * 2.2 + 0.8) + joy * 0.4 * Math.sin(t * 13));
}

const diver: BuddyModule = {
  id: 'deepdiver',
  pack: 'buddy-deepdiver',
  size: 1.04,
  parts: partsOf(B, 'deepdiver', [
    ['aura', null, 'aura'], ['halo', 'aura', 'effect'], ['armL', 'aura'], ['wheel', null], ['neck', 'aura'], ['body', 'aura'],
    ['head', 'neck'], ['lids', 'head'], ['grin', 'head'], ['octo', 'head'], ['octoarm', 'octo'], ['outfit', 'aura', 'outfit'],
    ['armR', 'body'], ['jawB', 'armR'], ['jawA', 'armR'], ['hand', 'armR'], ['halobeam', 'head', 'effect'],
    ['bubA', 'aura'], ['bubB', 'aura'], ['bubC', 'aura'],
  ]),
  poses: {
    idle: { ...own, grin: FOLDED },
    blink: { ...own, lids: [0, 0, 0], grin: FOLDED },
    windup: {
      ...own, aura: [-4, 0, -0.1], neck: [0, 0, -0.08], head: [0, 0, 0.1], lids: FOLDED, grin: FOLDED,
      armR: [0, 0, -0.95], jawA: [0, 0, 0.7], jawB: [0, 0, 0.45], armL: [0, 0, 0.35],
    },
    hit: {
      ...own, aura: [2, 0, 0.08], neck: [0, 0, 0.12], head: [0, 1, 0.07], lids: [0, 0, 0], grin: FOLDED,
      armR: [0, 0, -0.55], jawA: [0, 0, 2.16 - SHUT], jawB: [0, 0, 2.16 + SHUT], armL: [0, 0, 0.6],
    },
    cheer: {
      ...own, aura: [0, -4, 0], neck: [0, 0, -0.06], head: [0, -2, -0.08], armR: [2, 0, -0.5], jawA: [0, 0, 0.42], jawB: [0, 0, 0.26], armL: [0, 0, 2.2],
    },
  },
  tip: [77, -28],
  live(t, set) {
    // everything he does, he does under water: slowly, and a little late
    const b = breath(t, 3.6);
    set('aura', 0, 0.9 * b, 0.014 * breath(t, 7.2));
    set('neck', 0, 0, 0.022 * breath(t - 0.3, 3.6));
    set('head', 0, 0.5 * breath(t - 0.5, 3.6), -0.026 * breath(t - 0.6, 3.6));
    set('wheel', 0, 0, 0.32 * breath(t, 7.2));
    set('armL', 0, 0, 0.09 * breath(t - 0.4, 3.6));
    set('armR', 0, 0, 0.03 * breath(t - 0.2, 3.6));
    set('jawA', 0, 0, 0.05 * breath(t, 1.8));
    size(halo, 0);
    size(beam, 0);
    size(eyes, 1, 0);
    friend(t, set);
    // his breath goes up: three bubbles, then a rest
    for (let i = 0; i < 3; i++) {
      const u = (((t - i * 0.42) % 4.2) + 4.2) % 4.2 / 2.2;
      if (u >= 1) {
        size(bubbles[i]!, 0);
        continue;
      }
      const s = (0.5 + 0.22 * i) * easeOutBack(clamp(u / 0.2, 0, 1), 1.6) * (u > 0.92 ? 1 + (u - 0.92) * 5 : 1);
      size(bubbles[i]!, u > 0.985 ? 0 : s * (1 + 0.06 * Math.sin(t * 9 + i)), u > 0.985 ? 0 : s * (1 - 0.06 * Math.sin(t * 9 + i)));
      set(BUB[i]!, 6 * u + 3 * Math.sin(u * 9 + i * 2), -30 * u ** 1.2, 0);
    }
    const p = habit(t, 11, 3.6, 0.4);
    if (p < 0) return;
    // the friend leans over the edge and looks in at the window; he looks up, and both are pleased
    const lean = hold(p, 0.2);
    set('octo', 8 * lean, 5 * lean, 0.42 * lean + 0.05 * Math.sin(t * 6) * lean);
    set('head', -1.5 * lean, 0, -0.09 * lean);
    set('octoarm', 0, 0, 0.55 * Math.sin(p * 34) * lean);
    set('armL', 0, 0, 0.5 * lean);
    eyes[4] = Math.max(hold(clamp((p - 0.36) / 0.06, 0, 1), 0.4), hold(clamp((p - 0.62) / 0.06, 0, 1), 0.4));
  },
  trick(t, set) {
    // the lamp goes on, and out of the dark comes a whole shoal
    const p = clamp(t / 0.8, 0, 1);
    const click = jolt(p, 0.06, 0.2, 2);
    const go = clamp((p - 0.12) / 0.88, 0, 1);
    size(beam, go > 0 ? easeOutBack(clamp(go / 0.24, 0, 1), 1.2) * 0.95 : 0, go > 0 ? 0.95 * (1 - smooth((go - 0.7) / 0.3)) : 0);
    set('halobeam', 0, 0, -0.5 + 0.75 * easeInOut(go));
    size(halo, go > 0 ? 0.35 + 0.72 * easeOutBack(clamp(go / 0.6, 0, 1), 1.3) : 0);
    set('halo', 0, 0, 1.9 * easeOutCubic(go));
    set('neck', 0, 0, -0.08 * hold(p, 0.2));
    set('head', 0, 1.5 * click, 0.05 * click + 0.1 * Math.sin(p * Math.PI * 2) * hold(p, 0.2));
    friend(t * 1.6, set, hold(p, 0.2));
    set('octo', 0, -7 * Math.abs(Math.sin(go * Math.PI * 2)) * (1 - go), 0);
  },
  hatch: {
    seconds: 6.1,
    assets: ['buddy/deepdiver_xreef', 'buddy/deepdiver_xshade', 'buddy/deepdiver_halo', 'buddy/deepdiver_halobeam', 'buddy/deepdiver_octo', 'buddy/deepdiver_octoarm', 'buddy/deepdiver_bubA'],
    build(s) {
      const { ctx } = s;
      const k = Math.min(s.w / 184, (s.h * 0.94) / 178);
      // a little more than the screen: the scene may shake
      const half = s.w / 2 / k + 8;
      const top = -(s.h * 0.5 + 72 * k) / k - 8;
      const low = (s.h * 0.5 - 72 * k) / k + 8;
      const sea = ctx.createLinearGradient(0, top, 0, 10);
      sea.addColorStop(0, '#0B4A78');
      sea.addColorStop(0.45, '#062A52');
      sea.addColorStop(1, '#03122C');
      const lit = ctx.createLinearGradient(0, top, 0, 10);
      lit.addColorStop(0, '#7CF0E6');
      lit.addColorStop(0.3, '#1FA8BE');
      lit.addColorStop(1, '#0B4C86');
      const floor = ctx.createLinearGradient(0, 2, 0, low);
      floor.addColorStop(0, 'rgba(38,104,112,0)');
      floor.addColorStop(11 / low, '#266870');
      floor.addColorStop(1, '#031626');
      const gloom = ctx.createRadialGradient(6, -70, 24, 6, -56, Math.max(half * 1.5, 130));
      gloom.addColorStop(0, 'rgba(2,12,32,0)');
      gloom.addColorStop(0.4, 'rgba(2,12,32,0.5)');
      gloom.addColorStop(1, 'rgba(1,6,20,0.9)');
      const shaft = ctx.createLinearGradient(0, top, 0, 6);
      shaft.addColorStop(0, 'rgba(190,255,246,0.5)');
      shaft.addColorStop(1, 'rgba(120,230,255,0)');
      const snow = new Float32Array(26 * 3);
      for (let i = 0; i < 26; i++) {
        snow[i * 3] = ((i * 0.75488) % 1) * 2 - 1;
        snow[i * 3 + 1] = (i * 0.56984) % 1;
        snow[i * 3 + 2] = i * 1.9;
      }
      const wide = Math.max(1, (half * 2) / 156);
      const LAND = 1.62;
      const CLICK = 2.02;
      const LOOM = 2.62;
      const TURN = 3.42;
      const HOP = 3.98;
      const SAT = 4.5;
      const CALL = 4.86;
      const LAMP = [20, -107] as const;

      const lids = row(1, 0);
      const grin = row(1, 0);
      const pal = row(0);
      const held = { ...own, lids, grin, octo: pal };
      let shake = 0;
      let joy = 0;
      let nod = 0;
      const act = acting(diver, (t, set) => {
        size(halo, 0);
        size(beam, 0);
        for (const b of bubbles) size(b, 0);
        const b = breath(t, 3.6);
        const afloat = 1 - span(t, 1.3, LAND);
        set('aura', shake, 0.9 * b, 0.05 * afloat * Math.sin(t * 3));
        set('wheel', 0, 0, afloat * t * 1.6 + 0.2 * breath(t, 5));
        set('armL', 0, 0, 0.8 * afloat + 0.3 * afloat * Math.sin(t * 5) + 0.05 * b);
        set('armR', 0, 0, -0.5 * afloat - 0.2 * afloat * Math.sin(t * 5 + 1));
        set('head', shake * 0.6, 0, nod);
        set('octo', 0, 0, 0.06 * Math.sin(t * 3) + 0.12 * joy * Math.sin(t * 11));
        set('octoarm', 0, 0, 0.2 * Math.sin(t * 3) + joy * 0.5 * Math.sin(t * 15));
      }, {
        idle: { ...held },
        cheer: { ...diver.poses.cheer, ...held },
      });

      return play(s, {
        seconds: 6.1,
        moments: [1.2, 3.2, 5.5],
        glow: '#3CE0E0',
        colours: ['#8CF6F0', '#FFD98A', '#FF7E86', '#FFFFFF'],
        cues: [
          [0.02, (h) => h.stage.sound('introDusk')],
          [LAND, (h) => (h.stage.sound('eggLand'), h.stage.buzz(22), h.burst('dust', 12, 0, 0, 110, 24, 11, 1.0, 0, 40))],
          [CLICK, (h) => (h.stage.sound('tick'), h.stage.buzz(10), h.burst('ring', 1, LAMP[0], LAMP[1], 0, 0, 26, 0.4, 1))],
          [LOOM, (h) => (h.stage.sound('introRise'), h.stage.buzz([30, 60, 40]))],
          [LOOM + 0.36, (h) => h.stage.sound('chestShake')],
          [TURN, (h) => (h.stage.sound('introImpact'), h.stage.light(0.3), h.stage.buzz(30))],
          [TURN + 0.26, (h) => (h.stage.sound('tick'), h.burst('spark', 7, -58, -12, 50, 50, 4, 0.5, 2, 12))],
          [HOP, (h) => (h.stage.sound('introRise'), h.burst('dust', 5, -58, 0, 40, 20, 7, 0.6, 0, 14))],
          [SAT, (h) => (h.stage.sound('placeSeal'), h.stage.buzz(18), h.burst('spark', 10, -8, -112, 70, 60, 5, 0.7, 2, 24))],
          [CALL, (h) => {
            h.stage.sound('buddyCall');
            h.stage.sound('radiantChime');
            h.stage.light(0.24);
            h.stage.buzz([30, 20, 50]);
            h.burst('ring', 1, 6, -72, 0, 0, 84, 0.7, 0);
            h.burst('spark', 22, 0, -76, 170, 110, 6, 1.1, 3, 90);
          }],
        ],
        draw: framed(s, { from: 3.9, to: 5.0, zoom: 1.28, tall: 132, dx: -20 }, (h, t) => {
          const was = ctx.globalAlpha;
          const here = easeInOut(span(t, 0, 0.35));
          const day = easeInOut(span(t, CALL - 0.1, CALL + 0.7));
          ctx.globalAlpha = was * here;
          ctx.fillStyle = sea;
          ctx.fillRect(-half, top, half * 2, low - top);
          if (day > 0) {
            ctx.globalAlpha = was * day;
            ctx.fillStyle = lit;
            ctx.fillRect(-half, top, half * 2, low - top);
          }
          // light from above, in shafts that wander
          ctx.fillStyle = shaft;
          for (let i = 0; i < 5; i++) {
            const x = ((i + 0.5) / 5 * 2 - 1) * half + 9 * Math.sin(t * 0.7 + i * 2);
            const w = (7 + (i % 3) * 5) * (half / 90);
            ctx.globalAlpha = was * here * (0.2 + 0.7 * day) * (0.6 + 0.4 * Math.sin(t * 1.1 + i * 1.7));
            ctx.beginPath();
            ctx.moveTo(x - w * 0.5, top);
            ctx.lineTo(x + w * 0.5, top);
            ctx.lineTo(x + w * 1.6 - 26, 4);
            ctx.lineTo(x - w * 1.2 - 26, 4);
            ctx.fill();
          }
          ctx.globalAlpha = was;
          for (let i = 0; i < 26; i++) {
            const y = top + ((snow[i * 3 + 1]! + t * 0.018 * (1 + (i % 3))) % 1) * -top;
            h.shine(snow[i * 3]! * half + 4 * Math.sin(t * 0.8 + snow[i * 3 + 2]!), y, i % 5 ? 1.3 : 2.4, here * (0.3 + 0.2 * Math.sin(t * 2 + i)), 0);
          }

          // something very large stands up behind him, until the lamp finds it
          const loom = easeOutBack(span(t, LOOM, LOOM + 0.62), 1.1);
          const caught = easeInOut(span(t, TURN + 0.02, TURN + 0.28));
          if (loom > 0 && caught < 1) {
            const g = (0.5 + 0.72 * loom) * (1 - caught) + 0.07 * caught;
            const x = -10 * (1 - caught) - 58 * caught;
            const y = (30 - 146 * loom) * (1 - caught) - 14 * caught + 2 * Math.sin(t * 2.4);
            const cold = Math.min(1, loom) * (1 - caught);
            h.shine(x, y - 10 * g, 96 * g, 0.5 * cold, 0);
            h.shine(x + 14 * g, y - 15 * g, 15 * g, cold, 3);
            h.shine(x - 14 * g, y - 15 * g, 15 * g, cold, 3);
            h.pic('buddy/deepdiver_xshade', x, y, 0.03 * Math.sin(t * 2), g * (1 + 0.02 * Math.sin(t * 5)), g, Math.min(1, loom * 1.4));
          }

          // the shoal comes round when the light is good
          const ring = easeOutBack(span(t, CALL - 0.02, CALL + 0.6), 1.2);
          if (ring > 0) {
            h.shine(6, -72, 110 * ring, 0.55 * ring, 0);
            h.pic('buddy/deepdiver_halo', 2, -4, t * 0.75, (0.5 + 0.92 * ring) * (1 + 0.02 * Math.sin(t * 3)), undefined, Math.min(1, ring), 3, -72);
            h.pic('buddy/deepdiver_halo', 2, -4, -t * 0.5 + 1, 0.3 + 0.72 * ring, undefined, Math.min(1, ring) * 0.85, 3, -72);
          }

          h.pic('buddy/deepdiver_xreef', 0, 4, 0, wide, Math.min(1.25, wide), here);
          ctx.globalAlpha = was * here;
          ctx.fillStyle = floor;
          ctx.fillRect(-half, 2, half * 2, low);
          ctx.globalAlpha = was;

          // he sinks on his line, in no hurry; small eyes in a lit window
          const sink = span(t, 0.3, LAND);
          const fell = 1 - (1 - sink) * (1 - sink * 0.35);
          const y0 = (top - 20) * (1 - fell) + 3 * jolt(t, LAND, 0.4, 2);
          const x0 = 7 * Math.sin(t * 2.4) * (1 - fell);
          const fear = hold(span(t, LOOM + 0.2, TURN + 0.2), 0.12);
          shake = fear * 1.1 * Math.sin(t * 62);
          nod = -0.07 * span(t, LOOM + 0.1, LOOM + 0.4) * (1 - span(t, TURN, TURN + 0.2)) - 0.12 * hold(span(t, TURN + 0.1, SAT), 0.2) + 0.06 * jolt(t, SAT, 0.3, 2);
          joy = span(t, SAT, SAT + 0.1);
          lids[4] = Math.max(hold(span(t, 1.76, 1.92), 0.4), hold(span(t, TURN + 0.36, TURN + 0.5), 0.4), hold(span(t, SAT + 0.02, SAT + 0.24), 0.3), hold(span(t, 5.84, 5.98), 0.4), 0.0);
          grin[4] = easeOutBack(span(t, SAT, SAT + 0.14));
          const line = 1 - span(t, LAND + 0.05, LAND + 0.5);
          if (line > 0 && t > 0.3) {
            ctx.globalAlpha = was * here;
            ctx.strokeStyle = '#04182A';
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            const up = top - 10 - (top + 40) * 0 - 160 * (1 - line);
            ctx.moveTo(x0 * 0.3, up);
            ctx.quadraticCurveTo(x0, (up + y0 - 104) / 2, x0 + 2, y0 - 104 - 160 * (1 - line));
            ctx.stroke();
            ctx.strokeStyle = '#E2A34A';
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.globalAlpha = was;
          }

          // his lamp: a beam that swings from right to left
          const on = span(t, CLICK, CLICK + 0.05) * (1 - 0.35 * hold(span(t, CLICK + 0.1, CLICK + 0.2), 0.3));
          const swing = easeInOut(span(t, CLICK + 0.16, LOOM)) * 0.42 - easeInOut(span(t, LOOM + 0.1, LOOM + 0.5)) * 0.42;
          const flip = easeInOut(span(t, TURN - 0.16, TURN + 0.06));
          const glare = on * (1 - day);
          if (on > 0 && glare > 0) {
            const way = 1 - 2 * flip;
            h.shine(LAMP[0] + shake, LAMP[1], 26, glare, 1);
            ctx.save();
            ctx.translate(LAMP[0] + shake, LAMP[1] + y0);
            ctx.scale(way, 1);
            ctx.rotate(-0.12 + swing + 0.9 * flip);
            ctx.translate(-LAMP[0], -LAMP[1]);
            h.pic('buddy/deepdiver_halobeam', 0, 0, 0, 1.25, 1.1, glare, LAMP[0], LAMP[1]);
            ctx.restore();
          }

          // his breath
          for (let i = 0; i < 16; i++) {
            const born = 0.45 + i * 0.34;
            const u = span(t, born, born + 1.5);
            if (u <= 0 || u >= 1) continue;
            const sy = ((top - 20) * (1 - span(born, 0.3, LAND) * (1 + 0.35 * (1 - span(born, 0.3, LAND))))) - 96;
            const g = (0.6 + 0.5 * ((i * 0.618) % 1)) * easeOutBack(clamp(u * 6, 0, 1));
            h.pic('buddy/deepdiver_bubA', 24 + 7 * Math.sin(u * 8 + i), Math.min(-70, sy) - 80 * u, 0, g, undefined, here * (1 - u * u), 20, -92);
          }

          if (t > 0.3) {
            const cheer = span(t, CALL - 0.14, CALL + 0.08) * (1 - easeInOut(span(t, 5.66, 5.9)));
            const hop = 11 * Math.sin(span(t, CALL - 0.06, CALL + 0.36) * Math.PI);
            size(pal, t >= SAT ? 1 + 0.16 * jolt(t, SAT, 0.35, 2) : 0, t >= SAT ? 1 - 0.22 * jolt(t, SAT, 0.35, 2) : 0);
            if (t > LAND - 0.3) h.shade(0, 0, 26, -y0 + hop);
            h.buddy(act, x0, y0 - hop, cheer > 0 ? 'cheer' : 'idle', 'idle', cheer > 0 ? cheer : 1, t, 1);
          }

          // and this is who it was
          if (t > TURN + 0.2 && t < SAT) {
            const [ox, oy] = B.JOINT['deepdiver_octo']!;
            const [ax, ay] = B.JOINT['deepdiver_octoarm']!;
            const pop = easeOutBack(span(t, TURN + 0.2, TURN + 0.36), 2.2);
            const u = span(t, HOP, SAT);
            const duck = hold(span(t, HOP - 0.16, HOP + 0.02), 0.45);
            const x = -58 + (ox * 1.04 + 58) * easeInOut(u);
            const y = -8 + (oy * 1.04 + 8) * easeOutCubic(u) - 34 * Math.sin(u * Math.PI);
            const g = pop * 1.04;
            const spin = u > 0 ? TAU * easeInOut(u) : 0.08 * Math.sin(t * 9);
            h.shade(-58, 0, 14 * pop * (1 - u), 0);
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(spin);
            ctx.scale(g * (1 + 0.2 * duck), g * (1 - 0.28 * duck));
            ctx.translate(-ox, -oy);
            h.pic('buddy/deepdiver_octo', 0, 0, 0);
            h.pic('buddy/deepdiver_octoarm', 0, 0, 0.5 * Math.sin(t * 14), 1, 1, 1, ax, ay);
            ctx.restore();
          }

          // the dark, which leaves when the friends are found
          const dim = here * (1 - day) * (1 - 0.3 * on);
          if (dim > 0) {
            ctx.globalAlpha = was * dim * 0.8;
            ctx.fillStyle = gloom;
            ctx.fillRect(-half, top, half * 2, low - top);
            ctx.globalAlpha = was;
          }
        }),
      });
    },
  },
};

/** Water, struck: a crown of drops thrown up, a ring that runs over the surface, bubbles on their way home. */
function strike(ctx: Ctx, x: number, y: number, age: number, r: number): void {
  const p = clamp(age / 0.66, 0, 1);
  if (p >= 1) return;
  const out = easeOutCubic(p);
  const up = Math.sin(Math.min(1, p * 1.25) * Math.PI);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.globalAlpha = 1 - smooth((p - 0.5) / 0.5);
  // the crown: nine tongues round a ring seen from above, one body
  for (let pass = 0; pass < 2; pass++) {
    const q = pass ? 0.72 : 1;
    ctx.beginPath();
    for (let i = 0; i <= 108; i++) {
      const a = (i / 108) * TAU;
      const tongue = (0.5 + 0.5 * Math.cos(a * 9)) ** 2.2 * (0.8 + 0.3 * Math.sin(a * 2 + 1));
      const R = r * (0.34 + 0.5 * out) * q + r * tongue * 0.34 * up * q;
      const px = x + Math.cos(a) * R;
      const py = y + Math.sin(a) * R;
      if (i) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    }
    ctx.closePath();
    const R = r * (0.12 + 0.56 * out) * (pass ? 0.86 : 1);
    ctx.moveTo(x + R, y);
    ctx.arc(x, y, R, 0, TAU, true);
    if (!pass) {
      ctx.strokeStyle = '#06405E';
      ctx.lineWidth = r * 0.045;
      ctx.stroke();
      ctx.fillStyle = '#19B4CC';
    } else ctx.fillStyle = '#A6FBF2';
    if (!pass || p < 0.4) ctx.fill('evenodd');
  }
  // drops off the tips
  ctx.strokeStyle = '#06405E';
  ctx.lineWidth = r * 0.03;
  ctx.fillStyle = '#8CF2F2';
  ctx.beginPath();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    const R = r * (0.6 + 0.72 * out);
    const q = r * (0.075 - 0.02 * (i % 3)) * (1 - 0.6 * p);
    const px = x + Math.cos(a) * R;
    const py = y + Math.sin(a) * R + r * 0.3 * p * p;
    ctx.moveTo(px + q, py);
    ctx.arc(px, py, q, 0, TAU);
  }
  ctx.stroke();
  ctx.fill();
  // bubbles go up and out of it
  ctx.lineWidth = r * 0.026;
  ctx.strokeStyle = '#E8FFFF';
  ctx.beginPath();
  for (let i = 0; i < 7; i++) {
    const px = x + r * (((i * 0.618) % 1) - 0.5) * 1.2 + r * 0.06 * Math.sin(p * 12 + i * 2);
    const py = y + r * 0.2 - r * (0.5 + 0.16 * (i % 4)) * 1.7 * p;
    const q = r * (0.05 + 0.025 * (i % 3)) * Math.min(1, p * 6);
    ctx.moveTo(px + q, py);
    ctx.arc(px, py, q, 0, TAU);
  }
  ctx.stroke();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = (1 - p) ** 2.4;
  ctx.fillStyle = '#D8FFFA';
  ctx.beginPath();
  ctx.arc(x, y, r * (0.2 + 0.3 * out), 0, TAU);
  ctx.fill();
  ctx.restore();
}

const deepdiver: BuddySkin = {
  id: 'deepdiver',
  buddy: 'sprocket',
  name: 'Deep Diver',
  blurb: 'Goes down with a lamp, comes up with a friend.',
  rarity: 'EPIC',
  module: diver,
  strike,
  debut: diver.hatch,
};
export default deepdiver;
