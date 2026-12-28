import {
  additive, at, clamp, free, head, heat, HY, mood, orbit, pic, ring, soft, swung, TAU, TRAIL, type Paint, type SkinModule,
} from './_kit';
import { allHues, aura, blaze, eighth, fissures, habit, hueOf, HUES, opal, pulse, vein, type Pulse } from './_primordial';
import meta from './firstgem.meta';

/** One sixth of a turn in eight steps; the gem has six sides, so the ninth step is the first again. */
const STEPS = 8;
/** It rests, then turns one side on, like the dial of a safe. */
const EVERY = 6.4;
const TURN = 1.5;
/** Where the heart of the stone lies: the point end is far off, so it is left of the middle. */
const SUN = -4;

function gem(p: Paint, step: number): void {
  const i = Math.floor(step);
  const part = (n: number): string => (n % STEPS ? `gem${n % STEPS}` : 'head');
  at(p, part(i));
  const k = step - i;
  if (k < 0.03) return;
  const base = p.ctx.globalAlpha;
  p.ctx.globalAlpha = base * k;
  at(p, part(i + 1));
  p.ctx.globalAlpha = base;
}

/** The sun it was made round: one small hot core with a gold ring, and six thin blades of light. */
function sun(p: Paint, m: Pulse, open: number, breath: number): void {
  if (p.ghost) return;
  const c = p.ctx;
  const lit = m.k > 0.02 ? m.hue : '#ff9a1f';
  const r = 7.4 + 0.7 * breath + 1.6 * open + 4.5 * m.k;
  additive(c, () => {
    soft(c, SUN, HY, r * 3.1, lit, 0.7 + 0.3 * m.k);
    c.save();
    c.translate(SUN, HY);
    c.rotate(p.t * 0.16);
    for (let i = 0; i < 3; i++) {
      c.rotate(Math.PI / 3);
      c.save();
      c.scale(1, 0.06);
      soft(c, 0, 0, r * (3.8 + 0.8 * open + 1.6 * m.k), '#ffe9a6', 0.8);
      c.restore();
    }
    c.restore();
    soft(c, SUN, HY, r * 1.5, '#ffd76a', 1);
    soft(c, SUN, HY, r * 0.86, '#fff3d0', 1);
  });
  ring(c, SUN, HY, r, 1.7, m.k > 0.3 ? lit : '#ffb42e', 0.95, 1);
}

export default {
  def: { id: 'firstgem', name: 'The First Gem', rarity: 'PRIMORDIAL', blurb: 'Older than the mountain that hid it.', order: 1 },
  meta,
  voice: 'stone',
  motes: 'spark',
  half: 72,
  hues: HUES,
  trail: TRAIL(['#120a08', '#ff4a3d', '#ffb42e', '#fff3d0'], 'shard', 30, 1.42, 0.34, 0.42),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 0 : p.t;
    const m = pulse(p);
    const breath = Math.sin(run * 1.35);
    const open = habit(p, 7.6, 2.2, 1.4); // the seams widen and light falls out
    const float = Math.sin(run * 1.1) * 1.8;
    // turning: at rest now and then, and fast right after a blow
    const u = ((run % EVERY) + EVERY) % EVERY;
    const ease = clamp((u - (EVERY - TURN)) / TURN, 0, 1);
    const struck = m.since < 0.7 && !p.still ? 1 - (1 - m.since / 0.7) ** 3 : 0;
    const step = ((ease * ease * (3 - 2 * ease) + struck * 2) * STEPS) % STEPS;
    const flex = habit(p, 8.8, 1.8, 5) * 0.05 + m.k * 0.07;

    if (!p.ghost) {
      const burst = 1 + 0.2 * Math.sin(clamp(m.since / 0.8, 0, 1) * Math.PI) * (m.k > 0 ? 1 : 0) * (p.menu ? 0.25 : 1);
      aura(p, m, 0, HY, 86);
      additive(c, () => soft(c, 0, HY, 78, m.k > 0.02 ? m.hue : '#ff7a1f', 0.36 + 0.08 * breath + 0.22 * m.k));
      allHues(c, 0, HY, 86, m.all, run * 1.8);
      // the splinters stand behind it, and are thrown out and called back by every blow
      const wide = (0.8 + 0.13 * p.spread) * burst;
      free(p, 'halo', 0, HY, run * 0.12 + struck * 0.5, wide * (1 + 0.012 * breath));
    }
    at(p, 'haft');
    vein(p, 'haftvein', m);
    swung(p, 'clawl', -8, -36, flex);
    head(p, () => {
      c.save();
      c.translate(0, float);
      if (!p.ghost) {
        // the small sun inside, seen through the seams
        c.fillStyle = m.k > 0.12 ? m.hue : '#ffa02a';
        c.beginPath();
        c.ellipse(-4, HY, 38, 31, 0.02, 0, TAU);
        c.fill();
        soft(c, 0, HY, 46, '#ffe14a', 1 - 0.4 * m.k);
        soft(c, 0, HY, 34 + 4 * open, '#fff3d0', 1);
      }
      const part = 1 + 0.025 * open + 0.05 * m.k;
      c.translate(0, HY);
      c.scale(part, part);
      c.translate(0, -HY);
      gem(p, step);
      opal(p, m, 0, HY, 44, 33, 0.62 * (1 - 0.6 * m.k));
      sun(p, m, open, breath);
      heat(p, 'head');
      c.restore();
      if (p.ghost) return;
      additive(c, () => {
        soft(c, 0, HY + float, 52, m.k > 0.02 ? m.hue : '#ff9a2e', 0.08 + 0.22 * open + 0.24 * m.k);
      });
    });
    c.save();
    c.translate(6, -36);
    c.rotate(-flex);
    c.translate(-6, 36);
    at(p, 'clawr');
    vein(p, 'clawrvein', m);
    c.restore();
    if (p.ghost || p.still) return;
    // three cut stones on their way round, before and behind
    for (let i = 0; i < 3; i++) {
      const o = orbit(run, -0.22, 60 * (0.82 + 0.18 * p.spread), 0.3, 0.62, (i * TAU) / 3);
      const k = 0.72 + 0.28 * o.depth;
      soft(c, o.x, o.y + 6, 13 * k, HUES[(i * 3 + m.turn) % 8]!, 0.8);
      free(p, 'mote', o.x, o.y + 6, run * 0.7 + i, 0.72 * k);
    }
  },
  impact(c, seed, age, u) {
    const all = eighth();
    const hue = hueOf(seed);
    fissures(c, seed, age, u, hue, all, mood.fine ? 0.7 : 0.5);
    blaze(c, age, u, hue);
    // its own burst waits until the light has run into the rock
    const t = age - 0.12;
    if (t < 0) return;
    if (t < 0.5) ring(c, 0, u * 6, u * (30 + 250 * (1 - (1 - t / 0.5) ** 3)), u * 8 * (1 - t / 0.5), hue, 1 - t / 0.5, 0.5);
    allHues(c, 0, 0, u * (60 + 190 * Math.min(1, t * 1.6)), all ? clamp((0.9 - t) / 0.4, 0, 1) : 0, t * 2);
    // splinters of the stone fly out, flash as they face the light, and are called back
    const life = 0.48; // gone before the crystal stands there
    const img = pic('firstgem', 'shard');
    const b = meta.parts.shard;
    if (t >= life || !img || !b) return;
    const k = t / life;
    const out = Math.sin(Math.min(1, k * 1.15) * Math.PI * 0.72);
    const n = mood.fine ? 9 : 7;
    const base = c.globalAlpha;
    const fade = clamp((1 - k) * 3, 0, 1);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + 0.35 + seed * 0.9 + k * 0.5;
      const d = u * (34 + (i % 2 ? 150 : 112) * out);
      const x = Math.cos(a) * d;
      const y = Math.sin(a) * d * 0.74;
      const face = Math.cos(k * 9 + i * 1.9);
      const s = u * (i % 2 ? 1.1 : 1.45);
      const lit = all ? HUES[i % 8]! : hue;
      c.save();
      c.translate(x, y);
      c.rotate(a + Math.PI / 2);
      c.globalAlpha = base * fade;
      c.save();
      c.scale(0.3, 1);
      additive(c, () => soft(c, 0, 24 * s, 34 * s, lit, 0.75 * (1 - k)));
      c.restore();
      c.scale(Math.max(0.36, Math.abs(face)), 1);
      c.drawImage(img, b[0] * s, b[1] * s, b[2] * s, b[3] * s);
      const flash = (face * face) ** 6;
      if (flash > 0.05) additive(c, () => soft(c, 0, -2 * s, 13 * s, lit, flash));
      c.restore();
    }
    c.globalAlpha = base;
  },
} satisfies SkinModule;
