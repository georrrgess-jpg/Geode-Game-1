import { at, clamp, free, glints, head, headPart, hexRing, HY, slam, soft, sparks, TAU, TRAIL, type SkinModule } from './_kit';
import meta from './honeycomb.meta';

export default {
  def: { id: 'honeycomb', name: 'Honey Hive', rarity: 'RARE', blurb: 'The bees hum along.', order: 17 },
  meta,
  voice: 'wood',
  motes: 'spark',
  half: 66,
  trail: TRAIL(['#f0a800', '#ffe23a', '#fffde0'], 'hex', 9),
  draw(p) {
    const c = p.ctx;
    if (!p.ghost) soft(c, 0, -84, 76, '#ffe23a', 0.3 + 0.05 * Math.sin(p.t * 1.7));
    // two bees on a tipped orbit: they pass behind the comb, turn, and come back in front
    const bee = (i: number, front: boolean): void => {
      const a = (p.still ? 0.9 : p.t * 1.35) + i * Math.PI + 0.25 * Math.sin(p.t * 0.9 + i);
      const depth = Math.sin(a);
      if (depth > 0 !== front) return;
      const k = 0.72 + 0.14 * depth;
      const x = Math.cos(a) * 62 * (0.8 + 0.2 * p.spread);
      const y = HY - 12 + depth * 35 + Math.cos(a) * 10 + Math.sin(p.t * 6 + i * 2) * 2;
      const face = clamp(depth * 5, -1, 1); // narrows as it turns round
      const way = (face < 0 ? -1 : 1) * Math.max(0.3, Math.abs(face)) * k;
      free(p, 'wing', x, y - 6 * k, 0.1, way, k * (p.still ? 1 : 0.45 + 0.55 * Math.abs(Math.sin(p.t * 34 + i))));
      free(p, 'bee', x, y, Math.sin(p.t * 5 + i) * 0.08, way, k);
    };
    if (!p.ghost) for (let i = 0; i < 2; i++) bee(i, false);
    at(p, 'haft');
    head(p, () => headPart(p, 3.4));
    if (p.ghost) return;
    if (!p.still) {
      // now and then the longest thread lets go of a drop
      const u = (p.t % 3.4) / 3.4;
      const y = -35 + (u < 0.4 ? 0 : 150 * (u - 0.4) ** 2);
      const r = 2.6 * clamp(u / 0.35, 0, 1) * clamp((0.95 - u) / 0.2, 0, 1);
      if (r > 0.3) {
        soft(c, -17.5, y, r * 2.2, '#ffb800', 0.5);
        c.fillStyle = '#ffcc14';
        c.beginPath();
        c.ellipse(-17.5, y, r * 0.86, r * 1.12, 0, 0, TAU);
        c.fill();
        soft(c, -18.2, y - r * 0.4, r * 0.5, '#ffffff', 1);
      }
    }
    for (let i = 0; i < 2; i++) bee(i, true);
    glints(p, [[-15, -106], [9, -84], [37, -62], [-30, -62]], 5.5, '#fff6a0');
  },
  impact(c, _seed, age, u) {
    slam(c, age, u, '#ffdc30', 92);
    if (age < 0.65) {
      const k = 1 - age / 0.65;
      const out = 1 - k ** 3;
      for (let i = 0; i < 6; i++) {
        // a ring of cells opens outward
        const a = (i * TAU) / 6 + 0.26;
        hexRing(c, Math.cos(a) * u * 128 * out, u * 8 + Math.sin(a) * u * 72 * out, u * (14 + 20 * out), u * (2 + 6 * k), '#ffc400', k * 1.3, i * 0.4 + age);
      }
      hexRing(c, 0, u * 8, u * (24 + 70 * out), u * (2 + 6 * k), '#ffd820', k * 1.3, age * 0.8);
    }
    sparks(c, age, u, 'hex', ['#ffc81a', '#ffe23a', '#ffd020'], 11, 300, 9, 0.95, 560, 55);
    sparks(c, age, u, 'drop', ['#ffb400', '#ffd21e'], 22, 330, 5, 0.85, 780, 56);
  },
} satisfies SkinModule;
