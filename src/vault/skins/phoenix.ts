import {
  additive, at, drift, fleck, glints, hash, head, headPart, rays, ring, slam, soft, sparks, swung, TRAIL,
  type SkinModule,
} from './_kit';
import meta from './phoenix.meta';

export default {
  def: { id: 'phoenix', name: 'Phoenix Forge', rarity: 'LEGENDARY', blurb: 'Wings of flame that never burn out.', order: 11 },
  meta,
  voice: 'beast',
  motes: 'spark',
  half: 80,
  trail: TRAIL(['#a00838', '#ff4a08', '#ffa818', '#fff6b0'], 'flame', 34, 1.34, 0.26, 0.42),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 0 : p.t;
    // a slow beat of the wings: up quickly, down softly
    const beat = Math.sin(run * 2.5) + 0.25 * Math.sin(run * 5);
    const open = (0.7 + 0.3 * p.spread) * (1 + 0.025 * beat);
    if (!p.ghost) {
      soft(c, 0, -96, 104 * open, '#5c0418', 0.6);
      additive(c, () => {
        soft(c, 0, -96, 108, '#ff4a10', 0.3 + 0.07 * beat);
        soft(c, 0, -112, 56, '#ffb020', 0.3);
      });
      // tongues of fire rising off the wings
      if (!p.still) {
        additive(c, () => {
          for (let i = 0; i < 26; i++) {
            const u = (run * (0.55 + 0.35 * hash(i + 40)) + hash(i * 3.1)) % 1;
            const side = i % 2 ? 1 : -1;
            const along = 0.2 + 0.8 * hash(i * 7.7);
            const x = side * (20 + along * 76) * open + Math.sin(u * 7 + i) * 4;
            const y = -96 - along * 32 + Math.sin(along * Math.PI) * -8 - u * 34;
            fleck(c, 'flame', x, y, (1.2 + 2.2 * hash(i)) * (1 - u * 0.5), '#ff6a10', 1 - u, i);
          }
        });
      }
    }
    for (const side of [-1, 1]) {
      c.save();
      c.translate(side * 15, -86);
      c.scale(side * open, 1 + 0.035 * beat);
      c.rotate(-0.09 * beat + 0.02);
      c.translate(-15, 86);
      at(p, 'wing');
      c.restore();
    }
    swung(p, 'tail', 0, -64, Math.sin(run * 1.9) * 0.055, 1, 1 + 0.025 * Math.sin(run * 2.5));
    at(p, 'haft');
    head(p, () => headPart(p, 3));
    if (p.ghost) return;
    additive(c, () => {
      soft(c, 5.1, -76.4, 24 + 3 * beat, '#ff3020', 0.3 + 0.2 * Math.abs(beat));
      soft(c, -3.8, -126.4, 8, '#ffe070', 0.55);
      soft(c, -52, -80, 15, '#ff8a18', 0.45 + 0.2 * Math.sin(run * 8));
    });
    drift(p, 12, 0, -70, 90, 60, 70, 0.4, '#ffa020', 1.5, 33);
    glints(p, [[5, -80], [-4, -127], [-36, -100], [30, -68]], 7, '#ffd040');
  },
  impact(c, _seed, age, u) {
    slam(c, age, u, '#ff7a10', 132);
    if (age < 0.55) {
      const k = 1 - age / 0.55;
      additive(c, () => {
        rays(c, 0, 0, u * 18, u * (80 + 260 * age), 16, '#ff5a08', k * 0.9, age);
        soft(c, 0, u * -30 - u * 160 * age, u * 70 * k + u * 20, '#ffb020', k);
        // two great wings of fire open from the blow
        for (const side of [-1, 1]) {
          for (let i = 0; i < 9; i++) {
            const a = -0.15 - i * 0.14;
            const d = u * (30 + 250 * (1 - k ** 2)) * (0.55 + 0.45 * Math.sin(((i + 2) / 11) * Math.PI));
            fleck(c, 'flame', side * Math.cos(a) * d, Math.sin(a) * d, u * (11 - i * 0.6) * k, '#ff4a08', k, i);
          }
        }
      });
      ring(c, 0, u * 12, u * (30 + 290 * age), u * 7 * k, '#ffc040', k, 0.42);
    }
    additive(c, () => sparks(c, age, u, 'flame', ['#ff4a08', '#ffa818', '#ff2810'], 34, 370, 6, 0.95, 90, 34));
    sparks(c, age, u, 'petal', ['#ff6a10', '#ffc020', '#e81018'], 12, 300, 6.5, 1.0, 330, 35);
  },
} satisfies SkinModule;
