import { at, clamp, debris, head, headPart, mood, puffs, slam, swung, type SkinModule } from './_kit';
import meta from './cobbler.meta';

/** Where the loose sole still holds, and the two lips of the gap at the toe (art/skins7b.py). */
const HINGE = [-3.7, -61.5] as const;
const TOE = [-41, -63.5] as const;

export default {
  def: { id: 'cobbler', name: "Cobbler's Boot", rarity: 'COMMON', blurb: 'Walks like it talks.' },
  meta,
  voice: 'wood',
  motes: 'spark',
  draw(p) {
    const c = p.ctx;
    // now and then the sole has something to say; a blow makes it shout
    const u = p.t % 5.2;
    const chat = p.still || u > 1.5 ? 0 : Math.abs(Math.sin(u * 9.4)) * Math.sin((u / 1.5) * Math.PI);
    const shout = p.still || p.menu ? 0 : Math.exp(-mood.since * 3.2) * Math.abs(Math.sin(mood.since * 15 + 1));
    const gap = clamp(0.035 + 0.15 * chat + 0.32 * Math.max(shout, p.down * 0.6), 0, 0.36);
    at(p, 'haft');
    head(p, () => {
      // the dark between boot and sole
      const far = Math.hypot(TOE[0] - HINGE[0], TOE[1] - HINGE[1]);
      c.fillStyle = '#1e0c06';
      c.beginPath();
      c.moveTo(HINGE[0], HINGE[1] - 1);
      c.lineTo(TOE[0] + 3, TOE[1]);
      c.lineTo(HINGE[0] - Math.cos(gap) * far + 5, HINGE[1] + Math.sin(gap) * far + 1);
      c.fill();
      swung(p, 'sole', HINGE[0], HINGE[1], -gap);
      headPart(p, 6.5);
    });
  },
  impact(c, seed, age, u) {
    slam(c, age, u, '#ffdca8', 72);
    puffs(c, age, 0.5, u, 7, '#d8b890', 60, seed + 171);
    debris(c, 'cobbler', 'scrap', age, u, 7, 270, 0.6, 0.95, seed + 172);
    debris(c, 'cobbler', 'nail', age, u, 3, 330, 0.62, 1.05, seed + 173);
  },
} satisfies SkinModule;
