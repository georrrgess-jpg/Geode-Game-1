import {
  at, clamp, debris, drift, free, glints, head, headPart, pic, ring, slam, soft, sparks, TRAIL, type SkinModule,
} from './_kit';
import meta from './cactusbloom.meta';

/** Flowers on the cactus: x, y, size, phase of its opening. */
const FLOWERS: ReadonlyArray<readonly [number, number, number, number]> = [
  [-26.5, -115.4, 0.4, 2.2], [38, -124.3, 0.5, 4.1], [8.1, -130.3, 0.8, 0],
];

export default {
  def: { id: 'cactusbloom', name: 'Cactus Bloom', rarity: 'EPIC', blurb: 'Prickly, proud and in flower.', order: 19 },
  meta,
  voice: 'wood',
  motes: 'petal',
  trail: TRAIL(['#17a066', '#f2809e', '#ffe6ea'], 'petal', 17, 1.2, 0.2, 0.5),
  draw(p) {
    const c = p.ctx;
    if (!p.ghost) {
      soft(c, 0, -82, 90, '#0a6a4a', 0.34);
      soft(c, 4, -114, 60, '#f2809e', 0.3 + 0.06 * Math.sin(p.t * 1.4));
    }
    at(p, 'haft');
    head(p, () => {
      headPart(p, 4);
      FLOWERS.forEach(([x, y, k, phase]) => {
        // the outer petals fold in farther than the heart does, so the flower closes rather than shrinks
        const open = p.still ? 1 : clamp(0.62 + 0.62 * Math.sin(p.t * 0.75 + phase), 0, 1) + p.flash * 0.3;
        const turn = (1 - open) * 0.32;
        free(p, 'outer', x, y, turn, k * (0.66 + 0.34 * open), k * (0.62 + 0.38 * open));
        free(p, 'inner', x, y, -turn, k * (0.8 + 0.2 * open));
      });
    });
    if (p.ghost) return;
    if (!p.still) {
      // one petal at a time lets go and rocks its way down
      const u = (p.t % 4.6) / 3.2;
      if (u < 1) {
        const base = c.globalAlpha;
        c.globalAlpha = base * clamp(u * 8, 0, 1) * clamp((1 - u) * 4, 0, 1);
        free(p, 'petal', -14 - u * 34 + Math.sin(u * 11) * 9, -122 + u * 98, 1.2 + Math.sin(u * 11 + 0.9) * 0.9, 0.62);
        c.globalAlpha = base;
      }
    }
    drift(p, 7, 0, -110, 96, 40, 34, 0.26, '#ffd84a', 1.3, 60);
    glints(p, [[8, -132], [38, -126], [-49, -72], [7, -66]], 6, '#ffd8c8');
  },
  impact(c, _seed, age, u) {
    slam(c, age, u, '#ff94ac', 104);
    if (age < 0.6) {
      const k = 1 - age / 0.6;
      ring(c, 0, u * 12, u * (28 + 270 * age), u * 8 * k, '#1cb878', k, 0.42);
      ring(c, 0, u * 12, u * (14 + 190 * age), u * 4 * k, '#ffd36a', k, 0.42);
    }
    if (age < 0.42) {
      // a flower opens out of the blow
      const k = 1 - age / 0.42;
      const s = u * 2.7 * (1 - k ** 4);
      const base = c.globalAlpha;
      for (const part of ['outer', 'inner'] as const) {
        const img = pic('cactusbloom', part);
        const b = meta.parts[part];
        if (!img || !b) continue;
        c.save();
        c.globalAlpha = base * Math.min(1, k * 2.6);
        c.rotate(part === 'outer' ? age * 1.4 : -age * 1.4);
        c.drawImage(img, b[0] * s, b[1] * s, b[2] * s, b[3] * s);
        c.restore();
      }
    }
    debris(c, 'cactusbloom', 'petal', age, u, 16, 330, 1.5, 1.1, 61);
    sparks(c, age, u, 'shard', ['#17a066', '#8ef0b8', '#ffd05a'], 14, 330, 4.6, 0.7, 520, 62);
    sparks(c, age, u, 'spore', ['#ffd84a', '#fff0a0'], 12, 230, 3.2, 0.95, 80, 63);
  },
} satisfies SkinModule;
