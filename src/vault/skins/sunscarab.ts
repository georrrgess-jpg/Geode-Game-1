import {
  additive, at, drift, free, glints, head, headPart, mood, pic, puffs, rays, ring, slam, soft, sparks, swung, TRAIL,
  type Paint, type SkinModule,
} from './_kit';
import meta from './sunscarab.meta';

/** How far the scarab's wings stand open, 0..1: snaps open on a fine blow, settles shut. */
function scarabOpen(p: Paint): number {
  if (p.still) return 0;
  const age = p.menu ? p.t % 4.4 - 1 : mood.fine ? mood.since : 99;
  if (age < 0 || age > 1.7) return 0;
  if (age < 0.16) return 1 - (1 - age / 0.16) ** 3;
  if (age < 1.15) return 1 + 0.07 * Math.sin((age - 0.16) * 22) * Math.exp(-(age - 0.16) * 4);
  const k = 1 - (age - 1.15) / 0.55;
  return k * k * (3 - 2 * k);
}

export default {
  def: { id: 'sunscarab', name: 'Sun Scarab', rarity: 'LEGENDARY', blurb: 'It opens its wings for a perfect hit.', order: 24 },
  meta,
  voice: 'beast',
  motes: 'spark',
  trail: TRAIL(['#067c8c', '#14d8c8', '#ffc22e', '#fff8d0'], 'star', 32, 1.32, 0.26, 0.42),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 0 : p.t;
    const open = scarabOpen(p);
    const breath = Math.sin(run * 1.8);
    const reach = 0.72 + 0.28 * p.spread;
    const bob = open * -5 + breath * 0.8;
    if (!p.ghost) {
      soft(c, 0, -84, 108, '#043c50', 0.5);
      additive(c, () => {
        soft(c, 0, -132, 62 + 26 * open, '#ffa818', 0.42 + 0.08 * breath + 0.4 * open);
        rays(c, 0, -132 + bob, 14, 58 + 46 * open + 4 * breath, 12, '#ffc83c', 0.42 + 0.5 * open, run * 0.25);
      });
    }
    at(p, 'haft');
    head(p, () => {
      if (open > 0.02) {
        for (const side of [-1, 1]) {
          c.save();
          c.scale(side, 1);
          swung(p, 'wing', 6, -86, (1 - open) * 0.95 + Math.sin(run * 16) * 0.03 * open, reach * (0.3 + 0.7 * open), 0.35 + 0.65 * open);
          c.restore();
        }
      }
      // the sun stands between the arms and slowly turns
      free(p, 'disc', 0, -132 + bob, Math.sin(run * 0.5) * 0.4, 1 + 0.08 * open + 0.015 * breath);
      headPart(p, 3.2);
      for (const side of [-1, 1]) {
        c.save();
        c.scale(side, 1);
        swung(p, 'case', 9, -92, -open * 0.62, 1, 1, open * 5 * reach, open * -2);
        c.restore();
      }
    });
    if (p.ghost) return;
    additive(c, () => {
      soft(c, 0, -132 + bob, 17, '#fff0a0', 0.4 + 0.12 * breath + 0.3 * open);
      soft(c, 0, -76, 34, '#ffc83c', 0.02 + open * 0.43); // never quite out: its glow is painted before the first fine blow
    });
    drift(p, 12, 0, -84, 104, 70, 34, 0.3, '#ffd86a', 1.5, 71);
    glints(p, [[0, -148], [-33, -118], [33, -118], [-24, -92], [26, -70], [0, -52]], 7, '#ffe48a');
  },
  impact(c, _seed, age, u) {
    slam(c, age, u, '#ffc030', 130);
    if (age < 0.8) {
      const k = 1 - age / 0.8;
      const out = 1 - k ** 4;
      additive(c, () => {
        rays(c, 0, 0, u * 16, u * (80 + 250 * out), 14, '#ffc030', k, age * 0.9);
        rays(c, 0, 0, u * 16, u * (50 + 170 * out), 10, '#fff0a0', k, -age * 1.3 + 0.2);
        soft(c, 0, -u * 90 * out, u * (40 + 70 * k), '#ffb018', k);
      });
      // the sun leaves the blow on its own wings
      const base = c.globalAlpha;
      const s = u * (0.5 + 0.75 * out);
      c.save();
      c.translate(0, -u * 96 * out);
      c.globalAlpha = base * Math.min(1, k * 2.4);
      for (const part of ['wing', 'disc'] as const) {
        const img = pic('sunscarab', part);
        const b = meta.parts[part];
        if (!img || !b) continue;
        for (const side of part === 'wing' ? [-1, 1] : [1]) {
          c.save();
          c.scale(side * s, s);
          if (part === 'wing') c.rotate(-0.12 * out);
          c.drawImage(img, b[0], part === 'wing' ? b[1] + 92 : b[1], b[2], b[3]);
          c.restore();
        }
      }
      c.restore();
      c.globalAlpha = base;
      ring(c, 0, u * 12, u * (30 + 300 * out), u * 8 * k, '#ffd050', k, 0.42);
      ring(c, 0, u * 12, u * (16 + 220 * out), u * 5 * k, '#20e0d0', k, 0.42);
    }
    puffs(c, age, 0.8, u, 11, '#ffe6a0', 92, 72);
    sparks(c, age, u, 'shard', ['#ffe48a', '#ffc22e', '#fff6d0', '#e8d6a8'], 34, 400, 4.4, 1.0, 620, 73);
    sparks(c, age, u, 'star', ['#ffd050', '#5cf5dc', '#ffffff'], 18, 340, 4.2, 0.95, 120, 74);
  },
} satisfies SkinModule;
