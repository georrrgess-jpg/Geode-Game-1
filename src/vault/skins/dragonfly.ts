import {
  additive, at, clamp, debris, drift, free, glints, head, headPart, HY, pic, ring, slam, soft, sparks, swung, TRAIL,
  tuck, type SkinModule,
} from './_kit';
import meta from './dragonfly.meta';

export default {
  def: { id: 'dragonfly', name: 'Jade Dragonfly', rarity: 'EPIC', blurb: 'Glass wings, bamboo calm.', order: 23 },
  meta,
  voice: 'glass',
  motes: 'leaf',
  trail: TRAIL(['#04885a', '#2cf0a4', '#9fe8ff', '#f4fff8'], 'petal', 18, 1.24, 0.2, 0.46),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 0 : p.t;
    tuck(p, 4);
    const excited = Math.max(p.down, p.flash);
    if (!p.ghost) {
      soft(c, 0, -84, 96, '#04543c', 0.42);
      soft(c, -8, -84, 66, '#3cffb8', 0.2 + 0.06 * Math.sin(run * 1.6));
    }
    const slow = Math.sin(run * 1.5) ** 3; // a long pause at each end of the beat
    // now and then a shiver runs through the wings, and light runs out along the glass with it
    const since = run % 3.2;
    const shiver = p.still || since > 0.8 ? 0 : 0.034 * Math.sin(run * 44) * Math.sin((since / 0.8) * Math.PI);
    const wings = (tall: number, lean: number): void => {
      for (const side of [1, -1]) {
        c.save();
        c.translate(0, HY);
        c.scale(1, side * tall);
        c.translate(0, -HY);
        swung(p, 'hind', -4, -88, lean * 0.8);
        swung(p, 'fore', -20, -88, -lean);
        c.restore();
      }
    };
    at(p, 'haft');
    head(p, () => {
      if (excited > 0.12 && !p.still) {
        // too fast to see: a few half-seen places at once
        const base = c.globalAlpha;
        for (let i = 0; i < 3; i++) {
          c.globalAlpha = base * (i ? 0.42 : 0.7);
          wings(0.98 - i * 0.2 + 0.05 * Math.sin(run * 70 + i * 2), -0.1 + i * 0.12);
        }
        c.globalAlpha = base;
      } else wings(0.93 + 0.07 * slow + shiver, 0.055 * slow + shiver);
      headPart(p, 3.4);
    });
    if (p.ghost) return;
    additive(c, () => {
      const g = p.still ? 0.5 : Math.min(1, since / 1.3);
      const a = Math.sin(g * Math.PI) * (p.still ? 0.4 : 0.85);
      for (const side of [1, -1]) {
        soft(c, -24 - g * 20, HY - side * (14 + g * 58), 10, '#a8ffe4', a);
        soft(c, -4 + g * 32, HY - side * (14 + g * 46), 10, '#a8e4ff', a);
      }
      soft(c, -10, -80, 15, '#ff4a8c', 0.22 + 0.16 * Math.sin(run * 2.6));
    });
    if (!p.still) {
      const u = (run % 5) / 3.6;
      if (u < 1) {
        const base = c.globalAlpha;
        c.globalAlpha = base * clamp(u * 8, 0, 1) * clamp((1 - u) * 4, 0, 1);
        free(p, 'leaf', -26 - u * 20 + Math.sin(u * 10) * 10, -52 + u * 74, 1.3 + Math.sin(u * 10 + 0.9) * 0.9, 0.5);
        c.globalAlpha = base;
      }
    }
    drift(p, 7, 0, -84, 110, 60, 26, 0.26, '#a8ffd8', 1.4, 68);
    glints(p, [[-45, -147], [22, -137], [-12, -84], [-37, -96], [-56, -84]], 6.5, '#b8ffe8');
  },
  impact(c, _seed, age, u) {
    slam(c, age, u, '#5cffbe', 106);
    if (age < 0.6) {
      const k = 1 - age / 0.6;
      const open = 1 - k ** 5;
      ring(c, 0, u * 12, u * (26 + 280 * age), u * 7 * k, '#20e094', k, 0.42);
      // a fan of glass wings unfolds out of the blow
      const base = c.globalAlpha;
      const s = u * (0.9 + 1.3 * open);
      additive(c, () => {
        for (let i = 0; i < 6; i++) {
          const part = i % 2 ? 'hind' : 'fore';
          const img = pic('dragonfly', part);
          const b = meta.parts[part];
          if (!img || !b) continue;
          c.save();
          c.globalAlpha = base * Math.min(1, k * 1.8) * 0.85;
          c.rotate((i - 2.5) * 0.52 * open + (part === 'fore' ? 0.34 : -0.46));
          c.scale(s, s);
          c.drawImage(img, part === 'fore' ? b[0] + 19 : b[0] + 4, b[1] - HY, b[2], b[3]);
          c.restore();
        }
      });
      c.globalAlpha = base;
    }
    debris(c, 'dragonfly', 'leaf', age, u, 14, 340, 1.05, 1.12, 69);
    sparks(c, age, u, 'star', ['#5cffbe', '#9fe8ff', '#ffffff'], 16, 320, 3.8, 0.8, 160, 70);
  },
} satisfies SkinModule;
