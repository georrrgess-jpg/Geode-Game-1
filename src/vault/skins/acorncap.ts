import { at, debris, head, headPart, puffs, slam, sparks, swung, type SkinModule } from './_kit';
import meta from './acorncap.meta';

export default {
  def: { id: 'acorncap', name: 'Acorn Knocker', rarity: 'COMMON', blurb: 'A fat oak nut on a twig.', order: 15 },
  meta,
  voice: 'wood',
  motes: 'leaf',
  draw(p) {
    at(p, 'haft');
    // the leaf hangs from the side shoot: a slow sway with a quick shiver on top
    const sway = Math.sin(p.t * 1.9) * 0.1 + Math.max(0, Math.sin(p.t * 0.8)) * Math.sin(p.t * 9) * 0.05;
    swung(p, 'leaf', 13.5, -26.5, sway - p.flash * 0.5, 1, 1 + 0.06 * Math.sin(p.t * 3.1));
    head(p, () => headPart(p, 6));
  },
  impact(c, _seed, age, u) {
    slam(c, age, u, '#d8f59a', 70);
    puffs(c, age, 0.5, u, 7, '#dfe6c4', 60, 48);
    debris(c, 'acorncap', 'leaf', age, u, 6, 250, 0.9, 1.0, 49);
    sparks(c, age, u, 'shard', ['#b4baa0', '#6c7660', '#e8ecd6'], 11, 280, 7, 0.65, 640, 50);
  },
} satisfies SkinModule;
