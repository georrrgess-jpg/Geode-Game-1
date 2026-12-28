import { body, puffs, slam, soft, sparks, type SkinModule } from './_kit';
import meta from './copperkettle.meta';

const KETTLE_SPOUT = [57, -104] as const;

export default {
  def: { id: 'copperkettle', name: 'Copper Kettle', rarity: 'COMMON', blurb: 'Still warm, still whistling.', order: 1 },
  meta,
  voice: 'metal',
  motes: 'bubble',
  draw(p) {
    body(p);
    if (p.still || p.ghost) return;
    // still warm: a thread of steam from the spout
    for (let i = 0; i < 4; i++) {
      const u = (p.t * 0.55 + i / 4) % 1;
      soft(
        p.ctx, KETTLE_SPOUT[0] + Math.sin(u * 6 + i) * 4 + u * 9, KETTLE_SPOUT[1] - 3 - u * 30,
        3 + u * 9, '#fff6ec', Math.sin(u * Math.PI) * 0.55,
      );
    }
  },
  impact(c, _seed, age, u) {
    slam(c, age, u, '#ffb070', 70);
    puffs(c, age, 0.75, u, 8, '#fff4ec', 70, 3);
    sparks(c, age, u, 'star', ['#ff9a50', '#ffd08a'], 9, 250, 3.4, 0.5, 480, 4);
  },
} satisfies SkinModule;
