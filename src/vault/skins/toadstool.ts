import { additive, body, clamp, drift, head, mood, puffs, slam, soft, sparks, swung, TRAIL, type SkinModule } from './_kit';
import meta from './toadstool.meta';

// where the snail's neck leaves its shell, and the pearls that catch the light
const NECK = [21, -112] as const;
const PEARLS = [[1.5, -110], [-13.5, -95], [21.5, -96]] as const;

/** How far the snail is out of its shell: a blow sends it in, and it takes its time to come back. 0..1 */
function out(since: number): number {
  if (since < 1.1) return clamp(1 - since * 14, 0, 1);
  const u = clamp((since - 1.1) / 0.9, 0, 1);
  return u * u * (3 - 2 * u);
}

/** It looks round: a while to the left, a while up, slowly from one to the other. */
const gaze = (t: number): number => clamp(Math.sin(t * 0.75) * 1.7, -1, 1);

export default {
  def: { id: 'toadstool', name: 'Toadstool Thumper', rarity: 'RARE', blurb: 'Springy, spotted and very proud.', order: 5 },
  meta,
  voice: 'wood',
  motes: 'leaf',
  trail: TRAIL(['#d8201c', '#ff9a3a', '#fff6c0'], 'spore', 10),
  draw(p) {
    if (!p.ghost) soft(p.ctx, 0, -98, 72, '#ffe27a', 0.22 + 0.06 * Math.sin(p.t * 1.8));
    if (!p.ghost) {
      // the head lies behind the body, so shell and cap hide the end of its neck
      const o = p.still || p.menu ? 1 : out(mood.since);
      const g = gaze(p.t);
      head(p, () => swung(p, 'snail', NECK[0], NECK[1], -0.1 + g * 0.22 + (1 - o) * 0.5, 0.55 + 0.45 * o, 0.45 + 0.55 * o, (1 - o) * 7, (1 - o) * 9));
    }
    body(p, 4);
    if (p.ghost) return;
    additive(p.ctx, () => {
      PEARLS.forEach(([x, y], i) => soft(p.ctx, x, y, 10, '#ffe8c8', 0.3 * Math.max(0, Math.sin(p.t * 1.3 + i * 2.1))));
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
