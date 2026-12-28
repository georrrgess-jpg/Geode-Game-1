import { at, clamp, debris, head, headPart, mood, puffs, slam, sparks, swung, type SkinModule } from './_kit';
import meta from './acorncap.meta';

export default {
  def: { id: 'acorncap', name: 'Acorn Knocker', rarity: 'COMMON', blurb: 'A fat oak nut on a twig.', order: 15 },
  meta,
  voice: 'wood',
  motes: 'leaf',
  draw(p) {
    at(p, 'haft');
    // the leaf hangs from the side shoot: a slow sway, now and then a gust that makes it flutter and turn,
    // and a good blow shakes it too
    const shaken = p.still || !mood.fine ? 0 : clamp(1 - mood.since / 1.4, 0, 1);
    const gust = Math.max(shaken, Math.max(0, Math.sin(p.t * 1.15) - 0.35) * 1.3);
    const sway = Math.sin(p.t * 1.9) * 0.09 + gust * Math.sin(p.t * 13) * 0.09;
    swung(p, 'leaf', 13.5, -26.5, sway - p.flash * 0.5, 1 - 0.05 * gust, 1 - gust * (0.17 + 0.17 * Math.sin(p.t * 17)));
    head(p, () => headPart(p, 6));
  },
  impact(c, _seed, age, u) {
    slam(c, age, u, '#ffd990', 70);
    puffs(c, age, 0.5, u, 7, '#ecdcbc', 60, 48);
    debris(c, 'acorncap', 'leaf', age, u, 6, 250, 0.9, 1.0, 49);
    sparks(c, age, u, 'shard', ['#c08a4e', '#7a4a24', '#f0d6a2'], 11, 280, 7, 0.65, 640, 50);
  },
} satisfies SkinModule;
