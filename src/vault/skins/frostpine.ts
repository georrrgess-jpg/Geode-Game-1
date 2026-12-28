import { additive, body, clamp, drift, glints, slam, soft, sparks, TRAIL, type SkinModule } from './_kit';
import meta from './frostpine.meta';

/** The glass balls on the tree, from the foot to the top, and the colour each one burns in. */
const BAUBLES = [
  [-12.9, -104.9, '#38a8ff'], [-2.2, -97.9, '#ff3a48'], [12.5, -99.2, '#ffa820'], [24, -100.5, '#38a8ff'],
  [15.2, -111.3, '#ff3a48'], [1.2, -109.2, '#ffa820'], [5.6, -120.1, '#38a8ff'], [11.4, -127.6, '#ff3a48'],
] as const;

export default {
  def: { id: 'frostpine', name: 'Frosted Pine', rarity: 'RARE', blurb: 'Icicles that chime on impact.', order: 7 },
  meta,
  voice: 'wood',
  motes: 'snow',
  trail: TRAIL(['#1860c0', '#70d8ff', '#ffffff'], 'snow', 10),
  draw(p) {
    if (!p.ghost) soft(p.ctx, 0, -84, 74, '#70d0ff', 0.26 + 0.05 * Math.sin(p.t * 1.6));
    body(p, 3);
    if (p.ghost) return;
    additive(p.ctx, () => {
      // one lights after the other up the tree, and then the star; never more than three burn at once
      const n = BAUBLES.length;
      const u = (p.t * 1.5) % (n + 3);
      const lit = (i: number): number => clamp(1.25 - Math.abs(u - i - 1) * 0.95, 0, 1);
      BAUBLES.forEach(([x, y, color], i) => {
        const k = lit(i);
        soft(p.ctx, x, y, 11, color, k * 0.9);
        soft(p.ctx, x, y, 4.2, '#fff4dc', k * 0.6);
      });
      soft(p.ctx, 7, -142, 13, '#ffe2a0', 0.25 + 0.6 * lit(n));
    });
    drift(p, 7, 0, -118, 104, 30, -62, 0.24, '#e8f8ff', 1.5, 21);
    glints(p, [[-33, -44], [29, -42], [-47, -88], [-30, -100]], 6, '#9fe4ff');
  },
  impact(c, _seed, age, u) {
    slam(c, age, u, '#8fe4ff', 94);
    sparks(c, age, u, 'shard', ['#b0ecff', '#58c8f8', '#ffffff'], 18, 320, 6.5, 0.7, 640, 22);
    sparks(c, age, u, 'snow', ['#e8f8ff', '#8fe4ff'], 12, 210, 5.5, 0.95, 120, 23);
  },
} satisfies SkinModule;
