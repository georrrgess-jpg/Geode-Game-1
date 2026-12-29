/** The Sun Temple Golem: a small temple with a face in its gate. He slept under a dune until the sun came to fetch him. */
import * as B from './_boxesA';
import { acting, clamp, easeInOut, easeOutBack, easeOutCubic, jolt, play, span, TAU, type Hatch } from '../cast/_hatch';
import { breath, FOLDED, habit, hold, smooth, type BuddyModule } from '../cast/_kit';
import { partsOf } from '../cast/_kitNew';
import type { Ctx } from '../../render/fxMath';
import { framed, row, size, type Row } from './_showA';
import type { BuddySkin } from './types';

const disc = row();
const halo = row(0);
const scarab = row(0);
const eyes = row(1, 0);
/** The five signs in the order their turn comes. The one on his right arm is called `hand`, so that nobody takes it for a tool he could throw. */
const SIGNS = ['glyphA', 'glyphB', 'glyphC', 'glyphD', 'hand'] as const;
const lamps: readonly Row[] = SIGNS.map(() => row(0));
const signs = Object.fromEntries(SIGNS.map((s, i) => [s, lamps[i]!]));
const own = { disc, halo, scarab, lids: eyes, ...signs };
const SQUINT = [0, 0, 0, 1, 0.34] as const;

/** One after the other, then a rest. */
function read(t: number): void {
  const u = (t / 6.4) % 1;
  for (let i = 0; i < 5; i++) {
    const k = hold(clamp((u * 6.4 - i * 0.62) / 1.5, 0, 1), 0.18);
    size(lamps[i]!, k > 0.02 ? 0.7 + 0.34 * k : 0);
  }
}

const golem: BuddyModule = {
  id: 'sungolem',
  pack: 'buddy-sungolem',
  size: 1.06,
  parts: partsOf(B, 'sungolem', [
    ['aura', null, 'aura'], ['halo', 'aura', 'effect'], ['disc', 'aura'], ['legL', null], ['legR', null], ['body', 'aura'],
    ['glyphB', 'body'], ['glyphC', 'body'], ['glyphD', 'body'], ['lids', 'body'], ['grin', 'body'], ['outfit', 'body', 'outfit'],
    ['armL', 'aura'], ['glyphA', 'armL'], ['armR', 'aura'], ['hand', 'armR'], ['scarab', 'body'],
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
    const b = breath(t, 3.4);
    set('body', 0, 0.9 * b, 0);
    set('armL', -0.6 * b, 0.6 * b, 0.022 * b);
    set('armR', 0.6 * b, 0.6 * b, -0.022 * b);
    // the sun goes its way behind him, and breathes a little later than he does
    set('disc', 0, 0.8 * breath(t - 0.5, 3.4), t * 0.16);
    size(disc, 1 + 0.018 * breath(t - 0.5, 3.4));
    size(halo, 0);
    size(eyes, 1, 0);
    read(t);
    const p = habit(t, 12, 5, 0.42);
    if (p < 0) {
      size(scarab, 0);
      return;
    }
    // a scarab comes round the disc, sits down on his brow, and he does not dare to move
    const come = smooth(p / 0.3);
    const go = smooth((p - 0.76) / 0.24);
    const sits = p > 0.3 && p < 0.76;
    const off = 1 - come + go;
    size(scarab, Math.min(1, p * 12, (1 - p) * 12) * 1.05, Math.min(1, p * 12, (1 - p) * 12) * (sits ? 1 : 0.86 + 0.14 * Math.sin(t * 60)));
    set('scarab', (go > 0 ? 62 : -58) * off + 13 * Math.sin(off * 6), 30 - 40 * off + 10 * Math.sin(off * 9) - (sits ? 0.8 * Math.abs(Math.sin(p * 60)) : 0), 0.3 * Math.sin(off * 7));
    eyes[4] = sits ? 0.3 * hold(clamp((p - 0.32) / 0.4, 0, 1), 0.2) + 0.7 * hold(clamp((p - 0.5) / 0.05, 0, 1), 0.4) : 0;
  },
  trick(t, set) {
    // fists together, and the sun answers: every sign alight, the disc once round, rays over the whole sky
    const p = clamp(t / 0.8, 0, 1);
    const apart = p < 0.26 ? smooth(p / 0.26) : 1 - smooth((p - 0.26) / 0.1);
    const shut = p > 0.33 ? 1 - smooth((p - 0.6) / 0.4) : 0;
    const go = clamp((p - 0.34) / 0.66, 0, 1);
    set('armL', 6 * shut, 0, 0.6 * apart - 0.36 * shut);
    set('armR', -6 * shut, 0, -0.6 * apart + 0.36 * shut);
    set('aura', 0, -4 * apart + 3 * jolt(go, 0, 0.5, 3), 0);
    set('disc', 0, -5 * Math.sin(go * Math.PI), TAU / 2 * easeOutCubic(go));
    size(disc, 1 + 0.12 * Math.sin(go * Math.PI));
    size(halo, go > 0 ? 0.55 + 0.62 * easeOutBack(clamp(go / 0.55, 0, 1), 1.3) : 0);
    set('halo', 0, 0, 0.5 * go);
    for (let i = 0; i < 5; i++) size(lamps[i]!, go > 0 ? 1.08 * hold(go, 0.2) : 0);
    eyes[4] = 0.4 * apart;
  },
  hatch: {
    seconds: 6.2,
    assets: ['buddy/sungolem_xdune', 'buddy/sungolem_disc', 'buddy/sungolem_halo'],
    build(s) {
      const { ctx } = s;
      const k = Math.min(s.w / 184, (s.h * 0.94) / 178);
      // a little more than the screen: the scene may shake
      const half = s.w / 2 / k + 8;
      const top = -(s.h * 0.5 + 72 * k) / k - 8;
      const low = (s.h * 0.5 - 72 * k) / k + 8;
      const night = ctx.createLinearGradient(0, top, 0, 6);
      night.addColorStop(0, '#0A0830');
      night.addColorStop(0.6, '#2C1A60');
      night.addColorStop(1, '#7A3464');
      const day = ctx.createLinearGradient(0, top, 0, 6);
      day.addColorStop(0, '#1C2F86');
      day.addColorStop(0.42, '#8A3A86');
      day.addColorStop(0.76, '#E2553E');
      day.addColorStop(1, '#FFA63E');
      // the ridge runs out into the plain
      const veil = ctx.createLinearGradient(0, 4, 0, 26);
      veil.addColorStop(0, 'rgba(224,158,76,0)');
      veil.addColorStop(1, 'rgba(224,158,76,1)');
      const plain = ctx.createLinearGradient(0, 26, 0, Math.max(low, 80));
      plain.addColorStop(0, '#E09E4C');
      plain.addColorStop(1, '#5A2A14');
      const cool = ctx.createLinearGradient(0, -20, 0, low);
      cool.addColorStop(0, 'rgba(52,26,92,0)');
      cool.addColorStop(0.16, 'rgba(52,26,92,0.62)');
      cool.addColorStop(1, 'rgba(20,8,44,0.86)');
      const stars = new Float32Array(34 * 3);
      for (let i = 0; i < 34; i++) {
        stars[i * 3] = ((i * 0.75488) % 1) * 2 - 1;
        stars[i * 3 + 1] = (i * 0.56984) % 1;
        stars[i * 3 + 2] = i * 1.7;
      }
      const [JX, JY] = B.JOINT['sungolem_disc']!;
      /** Three heaves out of the sand, then each fist. */
      const HEAVE = [1.72, 2.14, 2.56] as const;
      const LEFT = 3.02;
      const RIGHT = 3.28;
      const LIT = [3.62, 3.78, 3.94, 4.1, 4.26] as const;
      const LOCK = 4.72;
      const CALL = 5.16;

      const wide = (half * 2 + 8) / B.BOX['sungolem_xdune']![2];
      const lids = row(1, 1);
      const grin = row(1, 0);
      const sun = row(0);
      const guest = row(0);
      const armL = row(0);
      const armR = row(0);
      const lights: readonly Row[] = SIGNS.map(() => row(0));
      const held = { ...own, lids, grin, disc: sun, scarab: guest, ...Object.fromEntries(SIGNS.map((n, i) => [n, lights[i]!])) };
      let at = 0;
      const act = acting(golem, (t, set) => {
        size(halo, 0);
        set('disc', 0, 0, at * 0.35);
        set('body', 0, 0.8 * breath(t, 3.4), 0);
        const l = span(at, LEFT - 0.24, LEFT);
        const r = span(at, RIGHT - 0.24, RIGHT);
        set('armL', 0, 0, 2.3 * (1 - l * l * l));
        set('armR', 0, 0, -2.3 * (1 - r * r * r));
        const u = span(at, LOCK + 0.1, 6);
        const off = 1 - easeOutCubic(u);
        set('scarab', -80 * off, 30 - 44 * off + 12 * Math.sin(off * 8), 0.4 * Math.sin(off * 7));
      }, {
        idle: { ...held, armL, armR },
        cheer: { ...golem.poses.cheer, ...held },
      });

      function dune(h: Hatch, alpha: number, dy: number): void {
        h.pic('buddy/sungolem_xdune', -4 * wide, 8 + dy, 0, wide, 1.3, alpha);
      }

      return play(s, {
        seconds: 6.2,
        moments: [1.4, 3.5, 5.7],
        glow: '#FFB648',
        colours: ['#FFD35C', '#E8A24E', '#2AD6C4', '#FFF4D0'],
        cues: [
          [0.02, (h) => h.stage.sound('introDusk')],
          [0.55, (h) => h.stage.sound('introRise')],
          ...HEAVE.map((when, i) => [when, (h: Hatch) => {
            h.stage.sound(i === 2 ? 'introImpact' : 'chestShake');
            h.stage.buzz(18 + i * 10);
            h.burst('dust', 9, 0, -4, 150, 34, 13, 0.8, 0, 80);
            h.burst('chip', 7, 0, -8, 110, 90 + 20 * i, 3, 0.8, 1, 60);
          }] as const),
          [LEFT, (h) => (h.stage.sound('eggLand'), h.stage.buzz(26), h.burst('dust', 8, -52, 2, 80, 26, 12, 0.6, 0, 20), h.burst('ring', 1, -52, 0, 0, 0, 30, 0.4, 1))],
          [RIGHT, (h) => (h.stage.sound('eggLand'), h.stage.buzz(26), h.burst('dust', 8, 56, 2, 80, 26, 12, 0.6, 0, 20), h.burst('ring', 1, 56, 0, 0, 0, 30, 0.4, 1))],
          ...LIT.map((when, i) => [when, (h: Hatch) => {
            const [x, y] = B.JOINT[`sungolem_${SIGNS[i]!}`]!;
            h.stage.sound('radiantChime');
            h.stage.buzz(8);
            h.burst('spark', 4, x * 1.06, y * 1.06, 50, 50, 4, 0.6, 0, 6);
            h.burst('ring', 1, x * 1.06, y * 1.06, 0, 0, 16, 0.45, 0);
          }] as const),
          [LOCK, (h) => {
            h.stage.sound('placeSeal');
            h.stage.buzz([40, 20, 60]);
            h.stage.light(0.26);
            h.burst('ring', 1, JX, JY * 1.06, 0, 0, 64, 0.6, 3);
            h.burst('spark', 14, 0, -76, 150, 70, 5, 0.8, 3, 70);
          }],
          [CALL, (h) => {
            h.stage.sound('buddyCall');
            h.burst('spark', 24, 0, -80, 180, 120, 6, 1.1, 0, 110);
            h.burst('dust', 8, 0, 2, 140, 20, 10, 0.6, 0, 60);
          }],
        ],
        draw: framed(s, { from: 4.2, to: 5.2, zoom: 1.16, tall: 128 }, (h, t) => {
          at = t;
          const was = ctx.globalAlpha;
          const dark = easeInOut(span(t, 0, 0.35));
          const dawn = easeInOut(span(t, 0.6, 2.4));
          ctx.globalAlpha = was * dark;
          ctx.fillStyle = night;
          ctx.fillRect(-half, top, half * 2, low - top);
          for (let i = 0; i < 34; i++) h.shine(stars[i * 3]! * half, top + stars[i * 3 + 1]! * (-top - 30), i % 4 ? 1.7 : 3.2, dark * (1 - dawn) * (0.5 + 0.4 * Math.sin(t * 2.3 + stars[i * 3 + 2]!)), 3);
          ctx.globalAlpha = was * dawn;
          ctx.fillStyle = day;
          ctx.fillRect(-half, top, half * 2, low - top);
          ctx.globalAlpha = was;

          // the sun comes up, waits over him, and then sinks into its place
          const rise = easeOutCubic(span(t, 0.55, 2.3));
          const down = span(t, LOCK - 0.3, LOCK);
          const fall = down * down * down;
          const sy = JY * 0.06 + 118 * (1 - rise) - 34 * rise * (1 - fall);
          const cy = JY + sy;
          const pulse = 1 + 0.03 * Math.sin(t * 3);
          h.shine(0, cy, 104 * pulse, dark * (0.42 + 0.2 * dawn), 0);
          h.shine(0, cy, 56, dark * (0.75 - 0.35 * fall), 3);
          h.pic('buddy/sungolem_halo', JX * 0.06, sy, t * 0.22, 1.25 * pulse, undefined, dark * dawn * (1 - 0.4 * fall), JX, JY);
          const glory = easeOutBack(span(t, CALL - 0.06, CALL + 0.4), 1.5);
          if (glory > 0) h.pic('buddy/sungolem_halo', JX * 0.06, sy, -t * 0.3, 1.7 * glory, undefined, Math.min(1, glory) * 0.9, JX, JY);
          if (t < LOCK) h.pic('buddy/sungolem_disc', JX * 0.06, sy, t * 0.35 + 2 * (1 - rise), 1.06, undefined, dark, JX, JY);

          // far dunes, the sand, the ridge he lies under
          ctx.globalAlpha = was * dark;
          ctx.fillStyle = '#8E3A2E';
          ctx.beginPath();
          ctx.moveTo(-half, 4);
          ctx.quadraticCurveTo(-half * 0.55, -24, 0, 0);
          ctx.quadraticCurveTo(half * 0.6, -20, half, 0);
          ctx.lineTo(half, 24);
          ctx.lineTo(-half, 24);
          ctx.fill();
          const out = (easeOutBack(span(t, HEAVE[0], HEAVE[0] + 0.3), 1.6) + easeOutBack(span(t, HEAVE[1], HEAVE[1] + 0.3), 1.6) + easeOutBack(span(t, HEAVE[2], HEAVE[2] + 0.34), 1.8)) / 3;
          ctx.globalAlpha = was;
          dune(h, dark, 0);
          ctx.globalAlpha = was * dark;
          ctx.fillStyle = veil;
          ctx.fillRect(-half, 4, half * 2, 22.2);
          ctx.fillStyle = plain;
          ctx.fillRect(-half, 26, half * 2, low);
          ctx.globalAlpha = was;
          const chill = (1 - dawn) * dark;
          if (chill > 0) {
            ctx.globalAlpha = was * chill;
            ctx.fillStyle = cool;
            ctx.fillRect(-half, -20, half * 2, low + 20);
            ctx.globalAlpha = was;
          }
          const quake = jolt(t, LEFT, 0.3, 4) * 2 + jolt(t, RIGHT, 0.3, 4) * 2 + jolt(t, LOCK, 0.4, 5) * 2.4 + (t > HEAVE[0] && t < 2.95 ? Math.sin(t * 70) * 0.6 : 0);
          ctx.save();
          ctx.translate(quake * 0.4, quake);
          if (t > HEAVE[0] - 0.05) {
            const l = span(t, LEFT - 0.3, LEFT - 0.12);
            const r = span(t, RIGHT - 0.3, RIGHT - 0.12);
            size(armL, easeOutCubic(l));
            size(armR, easeOutCubic(r));
            size(sun, t >= LOCK ? 1 : 0);
            for (let i = 0; i < 5; i++) {
              const u = span(t, LIT[i]!, LIT[i]! + 0.22);
              size(lights[i]!, u > 0 ? 0.6 + 0.5 * easeOutBack(u, 2.4) + 0.05 * Math.sin(t * 4 + i) : 0);
            }
            lids[4] = 1 - easeOutBack(span(t, LOCK + 0.06, LOCK + 0.2), 1) + hold(span(t, 5.86, 6.02), 0.4);
            grin[4] = easeOutBack(span(t, CALL, CALL + 0.12));
            size(guest, span(t, LOCK + 0.1, LOCK + 0.24), span(t, LOCK + 0.1, LOCK + 0.24) * (t < 5.96 ? 0.88 + 0.12 * Math.sin(t * 60) : 1));
            const cheer = span(t, CALL - 0.14, CALL + 0.06) * (1 - easeInOut(span(t, 5.74, 5.98)));
            const hop = 9 * Math.sin(span(t, CALL - 0.08, CALL + 0.3) * Math.PI);
            const y = 108 * (1 - out) - hop;
            // (with both arms up he is wide: a little smaller, or his fists would leave a phone's screen)
            const big = 0.96 - 0.09 * cheer;
            if (out > 0.9) h.shade(0, 1, 62, hop);
            ctx.save();
            if (out < 1) {
              ctx.beginPath();
              ctx.rect(-half, top, half * 2, 8 - top);
              ctx.clip();
            }
            h.buddy(act, 0, y, cheer > 0 ? 'cheer' : 'idle', 'idle', cheer > 0 ? cheer : 1, t, big);
            ctx.restore();
          }
          ctx.restore();
          // the sand he came through lies before his feet, and runs off
          const run = easeInOut(span(t, 2.9, 3.7));
          dune(h, dark * (1 - run), 9 + 12 * run);
          if (chill > 0) {
            ctx.globalAlpha = was * chill * 0.8;
            ctx.fillStyle = cool;
            ctx.fillRect(-half, -20, half * 2, low + 20);
            ctx.globalAlpha = was;
          }
          // where the first ray meets the ridge it glitters
          const glitter = span(t, 1.1, 1.5) * (1 - span(t, 1.72, 2));
          if (glitter > 0) for (let i = 0; i < 7; i++) h.shine(-36 + 12 * i, -4 + 3 * Math.sin(i * 2), 7 + 3 * Math.sin(t * 14 + i * 2), glitter * (0.5 + 0.5 * Math.sin(t * 11 + i * 1.7)), 3);
        }),
      });
    },
  },
};

/** A small sunrise at the rock: rays long and short, a ring of turquoise steps, and a wave over the ground. */
function strike(ctx: Ctx, x: number, y: number, age: number, r: number): void {
  const p = clamp(age / 0.66, 0, 1);
  if (p >= 1) return;
  const out = easeOutCubic(p);
  const open = easeOutBack(clamp(p / 0.32, 0, 1), 1.6);
  ctx.save();
  ctx.globalAlpha = 1 - smooth((p - 0.45) / 0.5);
  ctx.lineJoin = 'round';
  for (let pass = 0; pass < 2; pass++) {
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      if ((i % 2 === 0) !== (pass === 1)) continue;
      const a = (i / 16) * TAU + 0.35 * p;
      const near = r * (0.36 + 0.34 * out);
      const far = near + r * (pass ? 0.5 : 0.28) * open * (1 - 0.7 * p);
      const w = 0.085;
      ctx.moveTo(x + Math.cos(a - w) * near, y + Math.sin(a - w) * near);
      ctx.lineTo(x + Math.cos(a) * far, y + Math.sin(a) * far);
      ctx.lineTo(x + Math.cos(a + w) * near, y + Math.sin(a + w) * near);
      ctx.closePath();
    }
    ctx.strokeStyle = '#6A2C08';
    ctx.lineWidth = r * 0.03;
    ctx.stroke();
    ctx.fillStyle = pass ? '#FFD24A' : '#F2602E';
    ctx.fill();
  }
  // the ring, with its steps of turquoise
  const R = r * (0.26 + 0.34 * out);
  ctx.strokeStyle = '#6A2C08';
  ctx.lineWidth = r * 0.15 * (1 - 0.5 * p);
  ctx.beginPath();
  ctx.arc(x, y, R, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = '#FFC23A';
  ctx.lineWidth = r * 0.115 * (1 - 0.5 * p);
  ctx.stroke();
  ctx.fillStyle = '#1FC4B4';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU - 0.5 * p;
    ctx.save();
    ctx.translate(x + Math.cos(a) * R, y + Math.sin(a) * R);
    ctx.rotate(a);
    const q = r * 0.032 * (1 - 0.4 * p);
    ctx.fillRect(-q, -q * 1.7, q * 2, q * 3.4);
    ctx.restore();
  }
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = (1 - p) ** 2;
  ctx.fillStyle = '#FFF0B0';
  ctx.beginPath();
  ctx.arc(x, y, R * 0.86, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 0.6 * (1 - p);
  ctx.strokeStyle = '#FFCF70';
  ctx.lineWidth = r * 0.07 * (1 - p);
  ctx.beginPath();
  ctx.ellipse(x, y + r * 0.5, r * (0.4 + 1.05 * out), r * (0.1 + 0.24 * out), 0, 0, TAU);
  ctx.stroke();
  ctx.restore();
}

const sungolem: BuddySkin = {
  id: 'sungolem',
  buddy: 'golem',
  name: 'Sun Temple Golem',
  blurb: 'A temple that got up to follow the sun.',
  rarity: 'LEGENDARY',
  module: golem,
  strike,
  debut: golem.hatch,
};
export default sungolem;
