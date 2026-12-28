import { additive, body, drift, puffs, slam, soft, sparks, TRAIL, type SkinModule } from './_kit';
import meta from './toadstool.meta';

export default {
  def: { id: 'toadstool', name: 'Toadstool Thumper', rarity: 'RARE', blurb: 'Springy, spotted and very proud.', order: 5 },
  meta,
  voice: 'wood',
  motes: 'leaf',
  trail: TRAIL(['#d8201c', '#ff9a3a', '#fff6c0'], 'spore', 10),
  draw(p) {
    if (!p.ghost) soft(p.ctx, 0, -98, 72, '#ffe27a', 0.22 + 0.06 * Math.sin(p.t * 1.8));
    body(p, 4);
    if (p.ghost) return;
    additive(p.ctx, () => {
      const spots = [[-4, -117], [-30, -101], [20, -105], [-40, -92], [38, -96]] as const;
      spots.forEach(([x, y], i) => soft(p.ctx, x, y, 11, '#ffe890', 0.16 + 0.22 * Math.max(0, Math.sin(p.t * 2.1 + i * 1.3))));
    });
    drift(p, 9, 0, -88, 96, 30, 40, 0.28, '#d8ff7a', 1.7, 14);
  },
  impact(c, _seed, age, u) {
    slam(c, age, u, '#ffd45a', 90);
    puffs(c, age, 0.8, u, 9, '#e8ffb0', 76, 15);
    sparks(c, age, u, 'spore', ['#d8ff7a', '#ffe27a', '#fff6e0'], 22, 260, 3.4, 0.9, 130, 16);
    sparks(c, age, u, 'petal', ['#f02a22', '#ffffff'], 7, 250, 6, 0.7, 640, 17);
  },
} satisfies SkinModule;
