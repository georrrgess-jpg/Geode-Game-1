import {
  additive, at, debris, drift, free, glints, head, headPart, HY, rays, slam, soft, sparks, TAU, TRAIL, type SkinModule,
} from './_kit';
import meta from './amethyst.meta';

export default {
  def: { id: 'amethyst', name: 'Amethyst Heart', rarity: 'EPIC', blurb: 'A living geode on a silver haft.', order: 8 },
  meta,
  voice: 'glass',
  motes: 'spark',
  trail: TRAIL(['#4a08b0', '#b040ff', '#f4d8ff'], 'shard', 16, 1.2, 0.2, 0.5),
  draw(p) {
    // a heartbeat: two quick swells, then rest
    const b = p.still ? 0 : (p.t % 1.5) / 1.5;
    const beat = Math.max(0, Math.sin(b * Math.PI * 9)) * (b < 0.111 ? 1 : 0) + Math.max(0, Math.sin((b - 0.17) * Math.PI * 9)) * (b > 0.17 && b < 0.281 ? 0.7 : 0);
    const c = p.ctx;
    if (!p.ghost) soft(c, 0, -84, 82 + beat * 8, '#9a30ff', 0.34 + beat * 0.3);
    const shard = (i: number, front: boolean): void => {
      const a = (p.still ? 0.4 : p.t * 0.9) + (i * TAU) / 4;
      if (Math.sin(a) > 0 !== front) return;
      free(p, 'shard', Math.cos(a) * 62 * (0.85 + 0.15 * p.spread), HY - 2 + Math.sin(a) * 19 + Math.sin(p.t * 2 + i) * 3, Math.sin(p.t * 1.4 + i) * 0.35, 0.82 + 0.22 * Math.sin(a));
    };
    if (!p.ghost) for (let i = 0; i < 4; i++) shard(i, false);
    at(p, 'haft');
    head(p, () => headPart(p, 3.6), 1 + beat * 0.035);
    if (p.ghost) return;
    additive(c, () => {
      soft(c, 1.8, -79, 34, '#d868ff', 0.2 + beat * 0.5);
      soft(c, 1.8, -79, 13, '#ffd8ff', 0.3 + beat * 0.6);
    });
    for (let i = 0; i < 4; i++) shard(i, true);
    drift(p, 7, 0, -84, 84, 44, 30, 0.35, '#d890ff', 1.6, 24);
    glints(p, [[-20, -92], [14, -96], [27, -122], [-2, -66], [38, -100]], 6.5, '#d890ff');
  },
  impact(c, _seed, age, u) {
    slam(c, age, u, '#c060ff', 104);
    if (age < 0.35) additive(c, () => rays(c, 0, 0, u * 14, u * (60 + 220 * age), 12, '#b850ff', 1 - age / 0.35, age * 2));
    debris(c, 'amethyst', 'shard', age, u, 9, 340, 1.0, 0.85, 25);
    sparks(c, age, u, 'star', ['#e0a0ff', '#ffffff'], 14, 280, 3.6, 0.7, 200, 26);
  },
} satisfies SkinModule;
