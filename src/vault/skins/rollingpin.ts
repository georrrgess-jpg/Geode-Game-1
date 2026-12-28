import { body, drift, puffs, slam, sparks, type SkinModule } from './_kit';
import meta from './rollingpin.meta';

export default {
  def: { id: 'rollingpin', name: "Baker's Pin", rarity: 'COMMON', blurb: 'Flour dust with every strike.', order: 3 },
  meta,
  voice: 'wood',
  motes: 'snow',
  draw(p) {
    body(p);
    drift(p, 3, -34, -66, 24, 14, -26, 0.45, '#fff4dc', 1.5, 8);
  },
  impact(c, _seed, age, u) {
    slam(c, age, u, '#fff0cc', 68);
    puffs(c, age, 0.85, u, 11, '#fffaf0', 82, 7);
    sparks(c, age, u, 'drop', ['#fff4dc', '#ffe8b8'], 16, 220, 2.6, 0.75, 240, 8);
    sparks(c, age, u, 'petal', ['#f2b83c'], 6, 240, 4.4, 0.7, 520, 9);
  },
} satisfies SkinModule;
