import { at, debris, free, head, headPart, heat, mood, puffs, slam, soft, sparks, swung, TRAIL, type SkinModule } from './_kit';
import meta from './windmill.meta';

/** The sail hub and the foot of the vane, where art/skins7b.py puts them. */
const HUB = [13.3, -81.2] as const;
const VANE = [5.4, -131] as const;
/** Turns a blow adds before the sails run down again: whole quarters, so the next blow starts without a jump. */
const GUST = Math.PI * 3;

export default {
  def: { id: 'windmill', name: 'Old Windmill', rarity: 'RARE', blurb: 'Fair wind, flat stones.' },
  meta,
  voice: 'wood',
  motes: 'leaf',
  half: 60,
  trail: TRAIL(['#3f78b0', '#c8e4f8', '#fffaf0'], 'spore', 9),
  draw(p) {
    const c = p.ctx;
    const blown = p.menu || p.still ? 0 : GUST * (mood.blows + 1 - Math.exp(-Math.min(mood.since, 9) * 1.7));
    if (!p.ghost) soft(c, 0, -84, 76, '#7cc0f0', 0.3);
    at(p, 'haft');
    head(p, () => {
      // the vane wanders with the wind and turns into the swing
      const wander = p.still ? 0 : (0.95 * Math.sin(p.t * 0.7) + 0.25 * Math.sin(p.t * 1.9)) * (1 - p.down);
      swung(p, 'vane', VANE[0], VANE[1], 0.03 * Math.sin(p.t * 2.3) + p.flash * 0.1, Math.cos(wander), 1);
      headPart(p, 5);
      c.save();
      c.translate(HUB[0], HUB[1]);
      c.transform(0.914, 0, -0.064, 0.988, 0, 0); // the plane the sails turn in
      free(p, 'sails', 0, 0, 0.35 + p.t * 0.55 + blown);
      c.restore();
      heat(p, 'vane');
    });
  },
  impact(c, seed, age, u) {
    slam(c, age, u, '#e8f4ff', mood.fine ? 104 : 86);
    // flour first, then the grain that made it
    puffs(c, age, 0.62, u, 9, '#fff6e2', 78, seed + 151);
    debris(c, 'windmill', 'grain', age, u, mood.fine ? 12 : 8, 330, 0.62, 1, seed + 152);
    sparks(c, age, u, 'spore', ['#fff0d0', '#ffffff'], 3, 260, 2.4, 0.7, 200, seed + 153);
  },
} satisfies SkinModule;
