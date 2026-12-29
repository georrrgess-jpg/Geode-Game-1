/** The Snow Globe: a small town lives in her, it is always the evening before the holidays, and it snows when she laughs. */
import * as B from './_boxesD';
import { sprite } from '../../render/sprites';
import { acting, clamp, CUSHION, easeInOut, easeOutBack, easeOutCubic, jolt, play, SEAT, span, TAU, type Hatch } from '../cast/_hatch';
import { breath, FOLDED, habit, hold, smooth, type BuddyModule, type SetPart } from '../cast/_kit';
import { partsOf } from '../cast/_kitNew';
import type { BuddySkin } from './types';

type Row = [dx: number, dy: number, turn: number, sx: number, sy: number];
const row = (sx = 1, sy = sx): Row => [0, 0, 0, sx, sy];
const size = (r: Row, k: number): void => {
  r[3] = r[4] = k;
};

/** What closes the two icicles into one chisel. */
const SHUT = 0.227;

const glint = row(0);
const flakeA = row(0);
const flakeB = row(0);
const town = row();
const own = { starsglint: glint, starsflake: flakeA, starsflakeB: flakeB, glowtown: town };

/** How far the snow in the glass has gone round; a shake winds it up. */
function snowing(set: SetPart, t: number, wild = 0): void {
  const down = (t * 0.24) % 1;
  set('starsflakesA', 1.2 * Math.sin(t * 0.8), -2.5 + 5 * down, 0.16 * Math.sin(t * 0.5) + wild);
  set('starsflakesB', -1.2 * Math.sin(t * 0.7 + 1), -2.5 + 5 * ((down + 0.5) % 1), -0.16 * Math.sin(t * 0.43 + 2) - wild * 0.8);
}
/** Two large flakes come down past her, turning. */
function falling(set: SetPart, t: number, k = 1): void {
  for (let i = 0; i < 2; i++) {
    const u = (t / 5.2 + i * 0.5) % 1;
    const n = Math.floor(t / 5.2 + i * 0.5);
    size(i ? flakeB : flakeA, k * (i ? 0.62 : 0.85) * hold(u, 0.16));
    const x = (i ? 46 : -50) + 9 * (((n * 0.618) % 1) - 0.5) + 6 * Math.sin(t * 1.3 + i * 2);
    set(i ? 'starsflakeB' : 'starsflake', x, -72 + 118 * u, t * (i ? -0.7 : 0.55));
  }
}

const snowglobesprocket: BuddyModule = {
  id: 'snowglobesprocket',
  pack: 'buddy-snowglobesprocket',
  size: 0.95,
  parts: partsOf(B, 'snowglobesprocket', [
    ['aura', null, 'aura'], ['halo', 'aura'], ['starsflakeB', null], ['wheel', null], ['body', 'aura'], ['glowtown', 'body'], ['starsflakesA', 'body'], ['starsflakesB', 'body'], ['shineglass', 'body'],
    ['armL', 'aura'], ['scarfend', 'aura'], ['scarf', 'aura'], ['outfit', 'aura', 'outfit'], ['head', 'aura'], ['lids', 'head'], ['grin', 'head'], ['hat', 'head'], ['pom', 'hat'],
    ['armR', 'body'], ['jawB', 'armR'], ['jawA', 'armR'], ['hand', 'armR'], ['starsflake', null], ['starsglint', null],
  ]),
  poses: {
    idle: { ...own, lids: FOLDED, grin: FOLDED },
    blink: { ...own, grin: FOLDED },
    windup: {
      ...own, aura: [-5, 0, -0.1], head: [-2, 0, 0.05], hat: [0, 0, -0.05], pom: [-1, 0, -0.1], lids: FOLDED, grin: FOLDED, armR: [6, -2, -0.42], jawA: [0, 0, 0.42], jawB: [0, 0, 0.16],
      armL: [0, 0, 0.35], scarfend: [0, 0, 0.3],
    },
    hit: {
      ...own, aura: [5, 0, 0.08], head: [4, 1, 0.12], hat: [0, 0, 0.05], pom: [3, 1, 0.2], lids: FOLDED, grin: FOLDED, armR: [3, -4, -0.5], jawA: [0, 0, 2.11 - SHUT], jawB: [0, 0, 2.11 + SHUT],
      armL: [0, 0, 0.55], scarfend: [0, 0, 0.55],
    },
    cheer: {
      ...own, aura: [0, -5, 0], head: [0, -3, -0.09], hat: [0, -3, 0.05], pom: [0, -2, -0.15], armR: [5, -1, -0.3], jawA: [0, 0, 0.36], jawB: [0, 0, 0.12], armL: [0, 0, 0.95], scarfend: [0, 0, 0.45],
    },
  },
  tip: [80, -29],
  live(t, set) {
    const b = breath(t, 2.9);
    const roll = 1.6 * Math.sin(t * 1.08);
    set('aura', roll, 0.6 * b, 0.014 * Math.sin(t * 1.08 + 0.6));
    set('wheel', roll, 0, roll / 12);
    set('head', 0, 0.8 * b, -0.03 * breath(t - 0.35, 2.9));
    set('pom', 0, 0, 0.09 * breath(t - 0.7, 2.9));
    set('scarfend', 0, 0, 0.10 * Math.sin(t * 2.2) + 0.04 * Math.sin(t * 5.1));
    set('armL', 0, 0, 0.06 * b);
    set('halo', 0, 0, 0.08 * t);
    falling(set, t);
    size(glint, 0);
    town[3] = 1 + 0.05 * Math.sin(t * 2.6);
    town[4] = town[3];
    const p = habit(t, 11, 3.6, 0.4);
    if (p < 0) {
      snowing(set, t);
      const q = habit(t, 3.4, 0.7);
      if (q >= 0) {
        size(glint, 0.9 * hold(q, 0.4));
        set('starsglint', -20, -22, t);
      }
      return;
    }
    // she shakes herself, looks down, and it snows on the whole town; every window lights up
    const shake = hold(clamp(p / 0.28, 0, 1), 0.2);
    const j = Math.sin(p * 88) * shake;
    const wild = 7.5 * easeOutCubic(clamp((p - 0.04) / 0.9, 0, 1));
    snowing(set, t, wild);
    set('aura', 2.2 * j, -1.5 * shake, 0.03 * j);
    set('wheel', 1.4 * j, 0, 0.1 * j);
    set('armL', 0, 0, 0.3 * shake + 0.1 * j);
    set('armR', 0, 0, -0.16 * shake - 0.05 * j);
    set('pom', -1.6 * j, 0, -0.16 * j);
    set('scarfend', 0, 0, 0.3 * shake + 0.12 * j);
    const look = smooth((p - 0.3) / 0.1) * (1 - smooth((p - 0.86) / 0.1));
    set('head', 0, 3.2 * look, 0.12 * look);
    set('hat', 0, -0.8 * look, -0.04 * look);
    size(town, 1 + 0.7 * look + 0.08 * Math.sin(t * 7) * look);
    size(glint, 1.5 * hold(clamp((p - 0.34) / 0.3, 0, 1), 0.3));
    set('starsglint', 0, -15, t * 1.5);
  },
  trick(t, set) {
    // a hop and a turn on one wheel: the snow goes round like a merry-go-round, and flakes of ice fly out
    const p = clamp(t / 0.8, 0, 1);
    const up = Math.sin(clamp(p / 0.62, 0, 1) * Math.PI);
    const land = jolt(p, 0.62, 0.36, 3);
    const sway = Math.sin(p * TAU);
    set('aura', 5 * sway, -13 * up + 2.4 * land, 0.13 * sway);
    set('wheel', 5 * sway, -13 * up, 7 * easeInOut(p));
    set('head', 0, -2 * up + 3 * land, -0.10 * sway);
    set('hat', 0, -5 * up, 0.05 * sway);
    set('pom', -2 * sway, -3 * up + 2 * land, -0.4 * sway);
    set('armL', 0, 0, 0.7 * up);
    set('armR', 0, 0, -0.4 * up);
    set('scarfend', 0, 0, 0.7 * up + 0.2 * land);
    const w = 11 * easeOutCubic(p);
    set('starsflakesA', 0, 0, w);
    set('starsflakesB', 0, 0, -w * 0.8);
    size(town, 1 + 0.6 * hold(p, 0.3));
    const out = easeOutCubic(p);
    size(flakeA, 1.5 * hold(p, 0.24));
    size(flakeB, 1.2 * hold(p, 0.24));
    set('starsflake', -28 - 44 * out, -20 - 30 * up, -4 * p);
    set('starsflakeB', 22 + 40 * out, -28 - 34 * up, 4 * p);
    size(glint, 1.6 * hold(p, 0.3));
    set('starsglint', 0, -15, t * 4);
  },
  hatch: {
    seconds: 5,
    assets: [CUSHION, 'buddyhatch/snowglobesprocket_ball', 'buddyhatch/snowglobesprocket_town', 'buddy/snowglobesprocket_shineglass', 'buddy/snowglobesprocket_starsflake', 'buddy/snowglobesprocket_glowtown', 'buddy/snowglobesprocket_halo'],
    build(s) {
      const { ctx, w, h: high } = s;
      const k = Math.min(w / 184, (high * 0.94) / 178);
      const half = w / 2 / k;
      const top = -(high * 0.5 + 72 * k) / k;
      const low = (high * 0.5 - 72 * k) / k;
      const MID = -74;
      const dusk = ctx.createLinearGradient(0, top, 0, 0);
      for (const [q, c] of [[0, '#070C3A'], [0.4, '#1C2C96'], [0.7, '#5C6CE8'], [0.88, '#C48CF0'], [1, '#FFB8D0']] as const) dusk.addColorStop(q, c);
      const ground = ctx.createLinearGradient(0, -18, 0, low);
      for (const [q, c] of [[0, '#F4FAFF'], [0.2, '#C4DCFF'], [1, '#4C6CC8']] as const) ground.addColorStop(q, c);
      /** The snow of the whole sky: near flakes are large and fast. */
      const snow = Array.from({ length: 70 }, (_, i) => {
        const near = ((i * 0.7548) % 1) ** 2;
        return { x: (((i * 0.5698) % 1) * 2 - 1) * half, y: (i * 0.6180) % 1, r: 0.6 + 1.9 * near, v: 0.10 + 0.16 * near, p: i * 1.7 };
      });
      const STOP = 1.3;
      const BANG = 2.2;
      const SHAKE = 3.0;
      const CHEER = 4.1;
      const R = 31;

      let at = 0;
      const eyes = row(1, 0);
      const act = acting(snowglobesprocket, (t, set) => {
        const j = Math.sin(at * 34) * hold(span(at, SHAKE, SHAKE + 0.5), 0.2);
        const glance = Math.sin(span(at, BANG + 0.25, BANG + 0.75) * TAU);
        const down = easeInOut(span(at, SHAKE + 0.45, SHAKE + 0.6)) * (1 - easeInOut(span(at, CHEER - 0.15, CHEER)));
        set('aura', 2.2 * j, 0, 0.035 * j);
        set('wheel', 1.5 * j + 3 * glance, 0, 0.12 * j + 0.3 * glance);
        set('head', 2 * glance, 3 * down + 0.8 * breath(t, 2.4), 0.09 * glance + 0.12 * down);
        set('pom', -1.6 * j, 0, -0.18 * j - 0.2 * glance + 0.3 * jolt(at, BANG + 0.1, 0.6, 3));
        set('scarfend', 0, 0, 0.12 * Math.sin(t * 3) + 0.25 * Math.abs(j));
        set('armL', 0, 0, 0.1 * j);
        set('armR', 0, 0, -0.05 * j);
        snowing(set, t, 9 * easeOutCubic(span(at, SHAKE, 4.9)) + 5 * easeOutCubic(span(at, BANG, SHAKE)));
        size(town, 1 + 0.7 * span(at, SHAKE + 0.45, SHAKE + 0.8));
        size(glint, 1.8 * hold(span(at, SHAKE + 0.5, SHAKE + 0.95), 0.3));
        set('starsglint', 0, -15, t * 2);
      }, {
        idle: { ...own, halo: FOLDED, starsflake: FOLDED, starsflakeB: FOLDED, lids: eyes, grin: FOLDED },
        cheer: { ...snowglobesprocket.poses.cheer, halo: FOLDED, starsflake: FOLDED, starsflakeB: FOLDED, aura: [0, 0, 0], lids: FOLDED },
      });

      return play(s, {
        seconds: 5,
        moments: [1.2, 2.9, 4.9],
        glow: '#9CD0FF',
        sky: true,
        colours: ['#FFFFFF', '#BCE4FF', '#FF5A6A', '#FFD27A'],
        cues: [
          [0.02, (h) => h.stage.sound('radiantHush')],
          [0.12, (h) => h.stage.sound('dustPour')],
          ...[0.35, 0.65, 0.95].map((on) => [on, (h: Hatch) => h.burst('dust', 5, -half * (1 - on / STOP), -4, 40, 30, 7, 0.6, 0, 16)] as const),
          [STOP, (h) => (h.stage.sound('eggLand'), h.stage.buzz(18), h.burst('dust', 10, 0, -SEAT, 100, 30, 9, 0.7, 0, 46))],
          [1.62, (h) => (h.stage.sound('introRise'), h.stage.buzz([12, 30, 12, 30, 20]))],
          [BANG, (h) => {
            h.stage.sound('skinEpic');
            h.stage.sound('buddyHatch');
            h.stage.buzz([30, 20, 50]);
            h.burst('dust', 14, 0, MID + 20, 190, 130, 11, 0.9, 0, 50);
            h.burst('spark', 24, 0, MID, 190, 150, 5.5, 1.2, 1, 60);
            h.burst('ring', 1, 0, MID, 0, 0, 110, 0.7, 0);
          }],
          ...[0, 1, 2, 3].map((i) => [BANG + 0.32 + 0.1 * i, (h: Hatch) => h.burst('spark', 4, -66 + 44 * i, -46, 30, 60, 4.4, 0.7, 3, 14)] as const),
          [SHAKE, (h) => (h.stage.sound('radiantChime'), h.stage.buzz(14))],
          [SHAKE + 0.5, (h) => (h.stage.sound('radiantChime'), h.burst('spark', 10, 0, -76, 80, 60, 4.6, 0.9, 3, 40))],
          [CHEER, (h) => {
            h.stage.sound('buddyCall');
            h.stage.sound('starLand');
            for (let i = 0; i < 4; i++) h.burst('spark', 8, 0, -110, 170, 90, 5.2, 1.1, i, 60);
          }],
        ],
        draw(h, t) {
          at = t;
          const was = ctx.globalAlpha;
          const come = easeInOut(span(t, 0, 0.4));
          ctx.globalAlpha = was * come * 0.96;
          ctx.fillStyle = dusk;
          ctx.fillRect(-half, top, half * 2, -1 - top); // (the snow covers the rest)
          // the town comes up out of the snow, once the storm is over
          const born = span(t, BANG, BANG + 0.3);
          if (born > 0) {
            ctx.globalAlpha = was;
            const up = easeOutBack(span(t, BANG + 0.05, BANG + 0.6), 1.3);
            h.pic('buddy/snowglobesprocket_halo', 0, MID - 6 + 64, 0.12 * t, 1.15 * up, undefined, 0.9, 0, -64);
            const lamps = 0.55 + 0.45 * span(t, SHAKE + 0.45, SHAKE + 0.7);
            for (const x of [-1, 1]) {
              h.pic('buddyhatch/snowglobesprocket_town', x * 62, -34 + 80 * (1 - up), 0, x * 1.2, 1.2, 1, 0, 0);
              h.shine(x * 62, -46 + 80 * (1 - up), 46, 0.3 * lamps, 3);
            }
          }
          // the snow on the ground, in two soft hills
          ctx.globalAlpha = was * come;
          ctx.fillStyle = ground;
          ctx.beginPath();
          ctx.moveTo(-half, -12);
          ctx.quadraticCurveTo(-half * 0.5, -26, 0, -13);
          ctx.quadraticCurveTo(half * 0.5, -2, half, -15);
          ctx.lineTo(half, low);
          ctx.lineTo(-half, low);
          ctx.fill();
          ctx.globalAlpha = was;
          h.cushion(1 + 0.16 * jolt(t, STOP - 0.02, 0.35, 2));

          const storm = easeInOut(span(t, 1.6, BANG)) * (1 - easeInOut(span(t, BANG, BANG + 0.55)));
          if (t < BANG + 0.1) {
            // a snowball rolls in, and grows with every turn
            const u = easeInOut(span(t, 0.1, STOP));
            const r = (9 + 30 * u) * (1 + 0.05 * jolt(t, STOP, 0.4, 2));
            const x = -(half + 24) * (1 - u) + 3.5 * jolt(t, STOP, 0.5, 2) + 2.6 * Math.sin(t * 46) * storm;
            const y = -r - SEAT * easeOutCubic(span(t, 0.55, 1.05)) - 10 * hold(span(t, 0.55, 1.15), 0.5);
            h.shade(x, -SEAT * span(t, 0.6, 1.05), r * 0.8);
            h.pic('buddyhatch/snowglobesprocket_ball', x, y, 7.4 * u + 0.12 * Math.sin(t * 40) * storm, (r / R) * (1 + 0.12 * storm), undefined, 1, 0, 0);
          }
          if (born > 0) {
            const y = -SEAT + 3;
            const cheer = span(t, CHEER, CHEER + 0.14);
            const hop = Math.sin(span(t, CHEER, CHEER + 0.42) * Math.PI) * 11;
            eyes[4] = hold(span(t, BANG + 0.62, BANG + 0.76), 0.4);
            h.shade(0, y, 28, hop);
            h.buddy(act, 0, y - hop, cheer > 0 ? 'cheer' : 'idle', 'idle', cheer > 0 ? cheer : 1, t, 0.94 * (0.6 + 0.4 * easeOutBack(span(t, BANG, BANG + 0.42), 1.8)));
          }
          // it snows; in the storm everything goes round
          ctx.fillStyle = '#FFFFFF';
          const whirl = 5 * easeInOut(span(t, 1.6, BANG + 0.7));
          for (const q of snow) {
            const y = top + ((q.y + t * q.v) % 1) * (low - top);
            const x = q.x + 5 * Math.sin(t * 1.1 + q.p);
            const c = Math.cos(whirl);
            const n = Math.sin(whirl);
            const dy = y - MID;
            ctx.globalAlpha = was * come * (0.65 + 0.35 * storm);
            ctx.beginPath();
            ctx.arc(c * x - n * dy, MID + n * x + c * dy, q.r * (1 + 1.6 * storm), 0, TAU);
            ctx.fill();
          }
          // flakes of ice fly out of it
          for (let i = 0; i < 8; i++) {
            const u = clamp((t - BANG - 0.03 * (i % 3)) / 1.5, 0, 1);
            if (u <= 0 || u >= 1) continue;
            const a = (i / 8) * TAU + 0.3;
            const go = 28 + 92 * easeOutCubic(u);
            h.pic('buddy/snowglobesprocket_starsflake', go * Math.cos(a), MID + go * Math.sin(a) * 0.9 + 26 * u * u + 60, 3 * u * (i % 2 ? 1 : -1), 1.0 + 0.4 * (i % 3), undefined, clamp((1 - u) * 2.4, 0, 1), 0, -60);
          }
          ctx.globalAlpha = was * 0.82 * storm ** 1.6;
          ctx.fillStyle = '#F0F8FF';
          if (storm > 0.01) ctx.fillRect(-half, top, half * 2, low - top);
          ctx.globalAlpha = was;
          // and then one sees it: the whole evening stands under glass
          const glass = easeOutBack(span(t, SHAKE + 0.35, SHAKE + 0.85), 1.2);
          if (glass > 0) h.pic('buddy/snowglobesprocket_shineglass', 0, MID + 52.5, 0, 2.8 * (0.8 + 0.2 * glass), undefined, span(t, SHAKE + 0.35, SHAKE + 0.6), 0, -52.5);
          s.light(0.26 * hold(span(t, BANG - 0.05, BANG + 0.36), 0.25));
        },
      });
    },
  },
};

/** The blow freezes the air: a star of ice stands on the rock for a moment, and snowballs burst out of it. */
function strike(ctx: CanvasRenderingContext2D, x: number, y: number, age: number, r: number): void {
  const u = age / 0.66;
  if (u >= 1) return;
  const was = ctx.globalAlpha;
  const out = easeOutCubic(u);
  const halo = sprite('buddy/snowglobesprocket_halo');
  const flake = sprite('buddy/snowglobesprocket_starsflake');
  const shine = sprite('buddy/snowglobesprocket_starsglint');
  ctx.save();
  ctx.translate(x, y);
  if (halo) {
    const k = r * (0.9 + 1.2 * out);
    ctx.globalAlpha = was * (1 - u);
    ctx.drawImage(halo, -k, -k, k * 2, k * 2);
  }
  // six arms of frost with their twigs, drawn as they grow
  const grow = easeOutCubic(clamp(u / 0.34, 0, 1));
  const fade = clamp((1 - u) * 2.4, 0, 1);
  ctx.lineCap = 'round';
  for (let j = 0; j < 2; j++) {
    ctx.strokeStyle = j ? '#FFFFFF' : '#4CB4FF';
    ctx.lineWidth = r * (j ? 0.05 : 0.13) * (1 - 0.4 * u);
    ctx.globalAlpha = was * fade * (j ? 1 : 0.75);
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.26 + 0.18 * u;
      const c = Math.cos(a);
      const n = Math.sin(a);
      const l = r * 1.45 * grow;
      const from = r * 0.9 * u * u * u;
      ctx.moveTo(c * from, n * from);
      ctx.lineTo(c * l, n * l);
      for (const [q, len] of [[0.42, 0.36], [0.68, 0.26]] as const) {
        if (grow < q) continue;
        const g = r * len * Math.min(1, (grow - q) * 3.4);
        for (const e of [-1, 1]) {
          ctx.moveTo(c * l * q, n * l * q);
          ctx.lineTo(c * l * q + Math.cos(a + e) * g, n * l * q + Math.sin(a + e) * g);
        }
      }
    }
    ctx.stroke();
  }
  // puffs of snow, and small flakes that sail away
  for (let i = 0; i < 12; i++) {
    const a = -Math.PI * (0.02 + (0.96 * i) / 11);
    const go = r * (0.3 + (1.15 + 0.4 * ((i * 0.618) % 1)) * out);
    const px = Math.cos(a) * go;
    const py = Math.sin(a) * go + r * 0.9 * u * u;
    if (i % 3 === 1 && flake) {
      const k = r * 0.26 * (1 - 0.3 * u);
      ctx.globalAlpha = was * fade;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(u * 4 * (i % 2 ? 1 : -1));
      ctx.drawImage(flake, -k, -k * 1.11, k * 2, k * 2.22);
      ctx.restore();
      continue;
    }
    const k = r * (0.10 + 0.07 * ((i * 0.37) % 1)) * (1 - 0.5 * u);
    ctx.globalAlpha = was * fade * 0.95;
    ctx.fillStyle = '#9CCCFF';
    ctx.beginPath();
    ctx.arc(px + k * 0.2, py + k * 0.25, k * 1.08, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(px, py, k, 0, TAU);
    ctx.fill();
  }
  if (shine) {
    const k = r * 1.05 * Math.sin(clamp(u * 1.9 + 0.25, 0, 1) * Math.PI);
    ctx.globalAlpha = was;
    if (k > 0) ctx.drawImage(shine, -k, -k, k * 2, k * 2);
  }
  ctx.restore();
}

const skin: BuddySkin = {
  id: 'snowglobesprocket', buddy: 'sprocket', name: 'Snow Globe', blurb: 'A town lives in her glass, and it always snows there.',
  rarity: 'EPIC', module: snowglobesprocket, strike, debut: snowglobesprocket.hatch,
};
export default skin;
