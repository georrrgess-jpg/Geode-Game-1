import { body, debris, drift, puffs, slam, sparks, type SkinModule } from './_kit';
import meta from './sandbucket.meta';

export default {
  def: { id: 'sandbucket', name: 'Beach Bucket', rarity: 'COMMON', blurb: 'Packed with wet sand.', order: 16 },
  meta,
  voice: 'stone',
  motes: 'bubble',
  draw(p) {
    body(p);
    drift(p, 3, 30, -92, 16, 6, -30, 0.5, '#ffeab0', 1.2, 51);
  },
  impact(c, _seed, age, u) {
    slam(c, age, u, '#ffeebc', 72);
    puffs(c, age, 0.65, u, 11, '#fff2cc', 84, 52);
    sparks(c, age, u, 'shard', ['#ffe9ac', '#f0d290', '#fff6d8'], 22, 290, 4.6, 0.75, 660, 53);
    debris(c, 'sandbucket', 'shell', age, u, 1, 420, 1.5, 1.1, 54);
  },
} satisfies SkinModule;
