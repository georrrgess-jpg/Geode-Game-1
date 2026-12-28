import { additive, body, drift, glints, slam, soft, sparks, TRAIL, type SkinModule } from './_kit';
import meta from './frostpine.meta';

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
      for (const x of [-42, 41]) soft(p.ctx, x, -76, 18, '#50c8ff', 0.3 + 0.18 * Math.sin(p.t * 2 + x));
      soft(p.ctx, 8.3, -141, 11, '#c8f4ff', 0.6 + 0.3 * Math.sin(p.t * 3.1));
    });
    drift(p, 10, 0, -118, 104, 30, -62, 0.24, '#e8f8ff', 1.5, 21);
    glints(p, [[-30, -42], [27, -40], [8, -142], [-46, -88], [-16, -46]], 6, '#9fe4ff');
  },
  impact(c, _seed, age, u) {
    slam(c, age, u, '#8fe4ff', 94);
    sparks(c, age, u, 'shard', ['#b0ecff', '#58c8f8', '#ffffff'], 18, 320, 6.5, 0.7, 640, 22);
    sparks(c, age, u, 'snow', ['#e8f8ff', '#8fe4ff'], 12, 210, 5.5, 0.95, 120, 23);
  },
} satisfies SkinModule;
