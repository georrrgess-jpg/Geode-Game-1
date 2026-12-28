import { additive, body, drift, glints, puffs, ring, slam, soft, sparks, TRAIL, type SkinModule } from './_kit';
import meta from './sapphiretide.meta';

export default {
  def: { id: 'sapphiretide', name: 'Sapphire Tide', rarity: 'RARE', blurb: 'A cresting wave caught in blue glass.', order: 4 },
  meta,
  voice: 'glass',
  motes: 'bubble',
  trail: TRAIL(['#0a4cff', '#35c8ff', '#eafaff'], 'drop', 9),
  draw(p) {
    if (!p.ghost) soft(p.ctx, -4, -86, 62, '#1c8cff', 0.34 + 0.08 * Math.sin(p.t * 2.2));
    body(p, 3.2);
    if (p.ghost) return;
    additive(p.ctx, () => soft(p.ctx, 14, -66.5, 13 + 2 * Math.sin(p.t * 3), '#40d0ff', 0.55 + 0.25 * Math.sin(p.t * 3)));
    drift(p, 7, -30, -100, 46, 22, -34, 0.55, '#8fdcff', 1.9, 11);
    glints(p, [[14, -70], [-36, -108], [8, -124]], 6, '#9fdcff');
  },
  impact(c, _seed, age, u) {
    slam(c, age, u, '#35b8ff', 92);
    if (age < 0.6) ring(c, 0, u * 14, u * (30 + 190 * age), u * 5 * (1 - age / 0.6), '#8fdcff', 1 - age / 0.6, 0.34);
    sparks(c, age, u, 'drop', ['#35c8ff', '#0a78f0', '#d8f6ff'], 24, 330, 4, 0.75, 760, 12);
    puffs(c, age, 0.45, u, 7, '#e8fbff', 60, 13);
  },
} satisfies SkinModule;
