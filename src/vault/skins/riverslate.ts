import { body, puffs, slam, sparks, type SkinModule } from './_kit';
import meta from './riverslate.meta';

export default {
  def: { id: 'riverslate', name: 'River Slate', rarity: 'COMMON', blurb: 'A smooth stone lashed to ash wood.', order: 2 },
  meta,
  voice: 'stone',
  motes: 'bubble',
  draw: (p) => body(p),
  impact(c, _seed, age, u) {
    slam(c, age, u, '#bcd4e8', 74);
    puffs(c, age, 0.5, u, 8, '#b8c4cc', 62, 5);
    sparks(c, age, u, 'shard', ['#8496a6', '#4a5868', '#cdd8e0'], 13, 270, 6, 0.6, 700, 6);
  },
} satisfies SkinModule;
