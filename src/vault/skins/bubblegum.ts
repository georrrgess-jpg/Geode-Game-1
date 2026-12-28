import {
  at, bounce, free, glints, hash, head, headPart, pic, ring, slam, soft, sparks, swung, TRAIL, type SkinModule,
} from './_kit';
import meta from './bubblegum.meta';

/** Seconds on the stage clock of the last blow it took, so it can settle. */
let jolted = -9;

const DOME = [0.7, -94.9] as const;

const GUMS = ['gum1', 'gum2', 'gum3'] as const;

export default {
  def: { id: 'bubblegum', name: 'Bubblegum Machine', rarity: 'RARE', blurb: 'A penny a ball. Mind the glass.', order: 18 },
  meta,
  voice: 'glass',
  motes: 'bubble',
  trail: TRAIL(['#ff1f86', '#35c8ff', '#fff2fa'], 'bubble', 10),
  draw(p) {
    const c = p.ctx;
    if (p.flash > 0.5 && !p.ghost) jolted = p.t;
    let age = p.t - jolted;
    let power = 1;
    if (!(age >= 0 && age < 2.4)) {
      // at rest one sweet still shifts every few seconds
      age = p.t % 5.5;
      power = 0.28;
    }
    const amp = p.still ? 0 : power * Math.exp(-age * 2.6);
    if (!p.ghost) soft(c, 0, -90, 74, '#ff4aa6', 0.28 + 0.05 * Math.sin(p.t * 2));
    at(p, 'haft');
    head(p, () => {
      headPart(p, 3.6);
      const [dx, dy] = DOME;
      // loose ones leap out from behind the heap and drop back
      if (amp > 0.02) {
        GUMS.forEach((part, i) => {
          const hop = Math.abs(Math.sin(age * (6.4 + i * 1.1) + i)) * 27 * amp;
          free(p, part, dx - 13 + i * 13, dy + 3 - hop, age * 5 + i, 0.7);
        });
      }
      swung(p, 'balls', dx, dy, Math.sin(age * 15) * 0.24 * amp, 1, 1, 0, -Math.abs(Math.sin(age * 12)) * 4 * amp);
      at(p, 'glass');
    });
    if (p.ghost) return;
    glints(p, [[-14, -112], [24, -122], [27, -48], [-46, -92]], 6, '#ffd0ea');
  },
  impact(c, _seed, age, u) {
    slam(c, age, u, '#ff5cb4', 96);
    if (age < 0.6) {
      const k = 1 - age / 0.6;
      ring(c, 0, u * 12, u * (26 + 230 * age), u * 7 * k, '#ff3c9c', k, 0.42);
      ring(c, 0, u * 12, u * (12 + 160 * age), u * 4 * k, '#8fe0ff', k, 0.42);
    }
    bounce(0, 0, age, 1.12, 15, 330 * u, 1150 * u, u * 34, 58, (x, y, k, i) => {
      const part = GUMS[i % 3]!;
      const img = pic('bubblegum', part);
      const b = meta.parts[part];
      if (!img || !b) return;
      const s = u * (0.72 + 0.3 * hash(i + 58)) * Math.min(1, k * 5);
      c.drawImage(img, x - (b[2] / 2) * s, y - (b[3] / 2) * s, b[2] * s, b[3] * s);
    });
    sparks(c, age, u, 'star', ['#ff8ac6', '#ffffff'], 10, 300, 3.4, 0.5, 300, 59);
  },
} satisfies SkinModule;
