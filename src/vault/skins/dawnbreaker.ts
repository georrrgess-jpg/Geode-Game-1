import { additive, at, clamp, free, head, heat, HY, mood, mote, pic, soft, swung, TAU, TRAIL, twinkle, type SkinModule } from './_kit';
import { allHues, aura, blaze, eighth, fissures, habit, hueOf, HUES, pulse, vein, veinFree, veinPic } from './_primordial';
import meta from './dawnbreaker.meta';

/** Nine blades a side: turned from upright, and how long. The outermost are drawn first. */
const WING = [[97, 0.6], [86, 0.7], [75, 0.79], [64, 0.87], [53, 0.94], [42, 0.99], [31, 1.02], [20, 1.02], [9, 1]] as const;
const ROOT = 30;

export default {
  def: { id: 'dawnbreaker', name: 'First Dawn', rarity: 'PRIMORDIAL', blurb: 'The night never got over it.', order: 3 },
  meta,
  voice: 'star',
  motes: 'spark',
  half: 68,
  hues: HUES,
  trail: TRAIL(['#1a1038', '#ff4a3d', '#ffb42e', '#fff3d0'], 'petal', 28, 1.42, 0.34, 0.4),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 0 : p.t;
    const m = pulse(p);
    const flung = m.since < 0.9 && !p.still ? Math.sin(clamp(m.since / 0.9, 0, 1) ** 0.6 * Math.PI) * m.k ** 0.3 : 0;
    // asleep, but now and then it looks: a finger wide. A blow throws it open.
    const look = 0.3 * habit(p, 7.2, 2.6, 3.4);
    const open = clamp(p.still ? 0.3 : Math.max(look, m.since < 1 ? Math.min(1, m.since * 9 + 0.4) * clamp((1 - m.since) * 3, 0, 1) : 0), 0, 1);
    if (!p.ghost) {
      aura(p, m, 0, -84, 88);
      additive(c, () => soft(c, 0, -92, 82, m.k > 0.02 ? m.hue : '#ff7a2a', 0.26 + 0.05 * Math.sin(run * 1.3) + 0.3 * open));
      allHues(c, 0, HY, 86, m.all, run * 1.8);
    }
    // the wings: a slow ripple at rest, folded up and away from the face on the way down, spread by the blow
    const fold = 1 - 0.3 * p.down * (1 - flung) + 0.06 * flung - 0.06 * (1 - p.spread);
    const lift = 1 + 0.09 * flung;
    for (const [n, [deg, size]] of WING.entries()) {
      for (const side of [1, -1] as const) {
        const ripple = Math.sin(run * 1.5 - n * 0.55 + (side > 0 ? 0 : 0.5)) * 0.028;
        const a = side * ((deg * Math.PI) / 180) * fold + ripple;
        const r = ROOT + 5 * flung;
        const x = Math.sin(a) * r;
        const y = HY - Math.cos(a) * r;
        free(p, 'feather', x, y, a, side * size * lift, size * lift);
        veinFree(p, 'feathervein', m, x, y, a, side * size * lift, size * lift, side > 0 ? 9 - n : n - 9);
      }
    }
    at(p, 'haft');
    vein(p, 'haftvein', m);
    head(p, () => {
      at(p, 'dawn');
      if (!p.ghost && open > 0.02) {
        additive(c, () => {
          soft(c, 0, HY + 3, 30, '#ffb42e', 0.5 * open);
          soft(c, 0, HY + 4, 13, '#fff3d0', 0.8 * open);
        });
      }
      swung(p, 'lidlow', 0, HY + 28, 0, 1, 1 - 0.62 * open);
      swung(p, 'lidup', 0, HY - 28, 0, 1, 1 - 0.68 * open);
      at(p, 'head');
      heat(p, 'head');
      vein(p, 'headvein', m, 0.5);
      if (!p.ghost && open > 0.05) additive(c, () => soft(c, 0, HY, 44, m.k > 0.02 ? m.hue : '#ffb42e', 0.34 * open));
    });
    if (p.ghost || p.still) return;
    // stars rise out of the night in its shaft and go out
    for (let i = 0; i < 6; i++) {
      const u = (run * 0.16 + i / 6) % 1;
      const k = Math.sin(u * Math.PI);
      mote(c, Math.sin(i * 2.4 + u * 4) * (9 + 9 * u), 14 - u * 58, 1 + 0.5 * (i % 2), i % 3 ? '#fff3d0' : '#9fc8ff', k);
    }
    twinkle(c, -58, HY, 12 * habit(p, 6.6, 0.9, 1), '#ffe9a6', habit(p, 6.6, 0.9, 1));
  },
  impact(c, seed, age, u) {
    const all = eighth();
    const hue = hueOf(seed);
    fissures(c, seed + 5, age, u, hue, all, mood.fine ? 0.7 : 0.5);
    blaze(c, age, u, hue);
    const t = age - 0.12;
    if (t < 0) return;
    const base = c.globalAlpha;
    // the first ray: long, low and thin, it sweeps over the bench from right to left
    if (t < 0.62) {
      const k = t / 0.62;
      const a = Math.sin(k * Math.PI);
      c.save();
      c.translate(u * (110 - 230 * k), u * 34);
      c.rotate(-0.05);
      c.scale(1, 0.085);
      additive(c, () => {
        soft(c, 0, 0, u * 190, hue, 0.9 * a);
        soft(c, 0, 0, u * 120, '#fff3d0', 0.9 * a);
      });
      c.restore();
    }
    // a sun of blades opens over the place, half of it, like every sunrise
    const img = pic('dawnbreaker', 'feather');
    const b = meta.parts.feather;
    if (img && b && t < 0.62) {
      const k = t / 0.62; // gone before the crystal stands there
      const out = 1 - (1 - Math.min(1, k * 1.5)) ** 3;
      const n = mood.fine ? 11 : 7;
      c.globalAlpha = base * clamp((1 - k) * 3, 0, 1);
      for (let i = 0; i < n; i++) {
        const a = ((i + 0.5) / n - 0.5) * Math.PI * 1.06;
        const d = u * (18 + 88 * out);
        const s = u * 1.15 * (0.35 + 0.65 * out) * (i % 2 ? 0.82 : 1);
        c.save();
        c.translate(Math.sin(a) * d, u * 30 - Math.cos(a) * d);
        c.rotate(a);
        c.drawImage(img, b[0] * s, b[1] * s, b[2] * s, b[3] * s);
        const lit = veinPic('dawnbreaker', 'feathervein', all ? i : seed);
        const v = meta.parts.feathervein;
        if (lit) c.drawImage(lit, v[0] * s, v[1] * s, v[2] * s, v[3] * s);
        c.restore();
      }
      c.globalAlpha = base * (1 - k);
      c.strokeStyle = hue;
      c.lineWidth = u * 7 * (1 - k);
      c.beginPath();
      c.arc(0, u * 30, u * (20 + 74 * out), Math.PI, TAU);
      c.stroke();
      c.globalAlpha = base;
    }
    allHues(c, 0, 0, u * (60 + 190 * Math.min(1, t * 1.6)), all ? clamp((0.9 - t) / 0.4, 0, 1) : 0, t * 2);
  },
} satisfies SkinModule;
