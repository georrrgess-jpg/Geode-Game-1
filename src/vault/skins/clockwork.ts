import { additive, at, debris, free, glints, head, heat, shine, slam, soft, sparks, TRAIL, type SkinModule } from './_kit';
import meta from './clockwork.meta';

export default {
  def: { id: 'clockwork', name: 'Clockwork Gavel', rarity: 'RARE', blurb: 'Every swing winds the gears.', order: 6 },
  meta,
  voice: 'metal',
  motes: 'gear',
  trail: TRAIL(['#a0500c', '#ffbc3c', '#fff2c0'], 'brass', 8),
  draw(p) {
    const run = p.still ? 0 : p.t;
    // the wheels wind on: a steady tick with a kick on the flash of each blow
    const tick = run * 0.9 + Math.floor(run * 2) * 0.16 + p.flash * 2.2;
    if (!p.ghost) soft(p.ctx, 0, -88, 66, '#ffb830', 0.26);
    if (!p.ghost) {
      free(p, 'gear', 27, -103, tick);
      free(p, 'cog', -29, -101, -tick * 1.5 + 0.2);
    }
    const turn = Math.cos(run * 2.4);
    free(p, 'key', 0, -117, 0, Math.sign(turn || 1) * Math.max(0.22, Math.abs(turn)), 1);
    head(p, () => {
      at(p, 'body');
      if (!p.ghost) shine(p, 'body', 3.6);
      heat(p, 'body');
      free(p, 'hands', -1, -82, run * 0.7 + p.flash * 3);
    });
    if (p.ghost) return;
    additive(p.ctx, () => {
      const a = 0.35 + 0.3 * Math.abs(Math.sin(run * Math.PI * 2));
      soft(p.ctx, 34.8, -79.5, 11, '#30d8ff', a);
      soft(p.ctx, -20.4, -79.5, 11, '#30d8ff', a);
    });
    glints(p, [[-12, -96], [42, -70], [-42, -88]], 5.5, '#ffd870');
  },
  impact(c, _seed, age, u) {
    slam(c, age, u, '#ffc24a', 92);
    debris(c, 'clockwork', 'cog', age, u, 4, 290, 0.62, 0.8, 18);
    debris(c, 'clockwork', 'gear', age, u, 2, 220, 0.42, 0.75, 19);
    sparks(c, age, u, 'star', ['#ffc24a', '#fff0b0'], 16, 330, 3.6, 0.55, 420, 20);
  },
} satisfies SkinModule;
