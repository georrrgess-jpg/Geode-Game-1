import { body, puffs, slam, sparks, type SkinModule } from './_kit';
import meta from './driftwood.meta';

export default {
  def: { id: 'driftwood', name: 'Driftwood Mallet', rarity: 'COMMON', blurb: 'Sea-worn oak bound in old rope.', order: 0 },
  meta,
  voice: 'wood',
  motes: 'spark',
  draw: (p) => body(p),
  impact(c, _seed, age, u) {
    slam(c, age, u, '#f0d8a8', 70);
    puffs(c, age, 0.5, u, 7, '#d8c4a0', 60, 1);
    sparks(c, age, u, 'shard', ['#c8ab84', '#8a6a4a', '#e4cba6'], 12, 260, 6, 0.6, 620, 2);
  },
} satisfies SkinModule;
