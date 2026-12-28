import {
  additive, at, fleck, glints, hash, head, headPart, heat, ring, shine, slam, soft, sparks, swung, TRAIL,
  type SkinModule,
} from './_kit';
import meta from './leviathan.meta';

export default {
  def: { id: 'leviathan', name: 'Leviathan Pearl', rarity: 'LEGENDARY', blurb: 'A sea serpent guards the pearl.', order: 12 },
  meta,
  voice: 'beast',
  motes: 'bubble',
  trail: TRAIL(['#04386a', '#0a9ca8', '#30e8d0', '#f0fffa'], 'bubble', 30, 1.3, 0.26, 0.42),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 0 : p.t;
    const breath = Math.sin(run * 1.7);
    if (!p.ghost) {
      soft(c, 0, -84, 112, '#10c8c0', 0.34 + 0.05 * breath);
      // the sea moves around it: slow rings of water
      if (!p.still) {
        for (let i = 0; i < 2; i++) {
          const u = (run * 0.4 + i / 2) % 1;
          ring(c, 0, -50, 28 + u * 58, 2.6 * (1 - u), '#60f0e0', Math.sin(u * Math.PI) * 0.6, 0.28);
        }
      }
    }
    at(p, 'haft');
    head(p, () => {
      headPart(p, 3.4);
      at(p, 'pearl');
      heat(p, 'pearl');
      if (!p.ghost) {
        additive(c, () => soft(c, 0, -80, 40 + 3 * breath, '#40e8d8', 0.1 + 0.08 * breath));
        // colour swimming inside the pearl
        const a = run * 1.1;
        soft(c, Math.cos(a) * 11, -80 + Math.sin(a * 1.4) * 10, 15, '#ff60c0', 0.5);
        soft(c, Math.cos(a + 3) * 12, -80 + Math.sin(a * 1.4 + 2) * 10, 15, '#30d8e8', 0.5);
        soft(c, Math.cos(a + 1.6) * 8, -80 + Math.sin(a * 1.1 + 4) * 12, 12, '#8a70ff', 0.4);
        shine(p, 'pearl', 2.8);
      }
      swung(p, 'neck', 2.3, -120, Math.sin(run * 1.7) * 0.045, 1, 1, 0, breath * 1.2);
    });
    if (p.ghost) return;
    additive(c, () => soft(c, -26.8, -107 + breath * 2, 10, '#ffe040', 0.4 + 0.25 * Math.sin(run * 3.3)));
    if (!p.still) {
      for (let i = 0; i < 13; i++) {
        const u = (run * (0.3 + 0.18 * hash(i + 60)) + hash(i * 2.9)) % 1;
        fleck(
          c, 'bubble', (hash(i * 8.1) - 0.5) * 112 + Math.sin(u * 9 + i) * 4, -30 - u * 116,
          1.3 + 2.6 * hash(i * 4.4), '#9ffff0', Math.sin(u * Math.PI) * 0.9, i,
        );
      }
    }
    glints(p, [[-9, -92], [-44, -86], [34, -118], [44, -82], [-2, -14]], 7, '#80fff0');
  },
  impact(c, _seed, age, u) {
    slam(c, age, u, '#20e0d0', 132);
    for (let i = 0; i < 3; i++) {
      const t = age - i * 0.11;
      if (t > 0 && t < 0.55) ring(c, 0, u * 14, u * (20 + 300 * t), u * 6 * (1 - t / 0.55), '#40f0e0', 1 - t / 0.55, 0.36);
    }
    if (age < 0.55) {
      const k = 1 - age / 0.55;
      // a crown of water leaps up
      additive(c, () => {
        for (let i = 0; i < 11; i++) {
          const a = -Math.PI * ((i + 0.5) / 11);
          const d = u * (34 + 90 * (1 - k ** 3));
          const rise = u * 120 * Math.sin((1 - k) * Math.PI) * (0.5 + 0.5 * hash(i));
          soft(c, Math.cos(a) * d, Math.sin(a) * d * 0.4 - rise, u * 15 * k, '#30e8d8', 1);
          soft(c, Math.cos(a) * d, Math.sin(a) * d * 0.4 - rise * 0.6, u * 20 * k, '#0a9ca8', 0.8);
        }
      });
    }
    sparks(c, age, u, 'drop', ['#30e8d0', '#f0fffa', '#0a9ca8'], 26, 370, 4.6, 0.9, 720, 36);
    sparks(c, age, u, 'bubble', ['#b0fff0'], 14, 200, 7, 1.05, -120, 37);
    sparks(c, age, u, 'spore', ['#ff9ad8', '#fff0f8'], 9, 260, 5, 0.85, 200, 38);
  },
} satisfies SkinModule;
