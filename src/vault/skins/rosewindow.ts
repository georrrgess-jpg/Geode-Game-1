import {
  additive, at, clamp, debris, drift, head, headPart, HY, mood, pic, ring, slam, soft, sparks, TRAIL, type Ctx, type SkinModule,
} from './_kit';
import { crystals } from './_grown7b';
import meta from './rosewindow.meta';

/** The eight petals of the rose where art/skins7b.py says they lie, each with its glass. */
const PETALS: ReadonlyArray<readonly [number, number, string]> = [
  [22.5, -89.7, '#ff2a3c'], [13.9, -99.6, '#ff7a12'], [0.7, -99.6, '#ffc814'], [-9.3, -89.7, '#58d82a'],
  [-10.3, -75.8, '#10c8a0'], [-1.7, -65.9, '#1ea8ff'], [11.4, -65.9, '#2a55f0'], [21.5, -75.8, '#b03cf0'],
];
const HEART = [6.1, -82.8] as const;

const GLASS: ReadonlyArray<readonly [string, string, string]> = [
  ['#a80f26', '#ff4a5c', '#ffd0d0'], ['#b06a00', '#ffc62a', '#fff2c0'], ['#0a7a5c', '#22d8a4', '#d0fff0'],
  ['#1450b8', '#3aa6ff', '#d8f0ff'], ['#6a1cae', '#b858ff', '#f0d8ff'], ['#b0400a', '#ff8a2c', '#ffe4c0'],
];

/** The window's picture in light, lying on the bench. `r` = its half width. */
function pattern(c: Ctx, x: number, y: number, r: number, flat: number, turn: number, alpha: number): void {
  const img = pic('rosewindow', 'light');
  if (!img || alpha <= 0.01) return;
  const base = c.globalAlpha;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = base * alpha;
  c.translate(x, y);
  c.scale(1, flat);
  c.rotate(turn);
  c.drawImage(img, -r, -r, r * 2, r * 2);
  c.restore();
}

export default {
  def: { id: 'rosewindow', name: 'Rose Window', rarity: 'EPIC', blurb: 'Morning in nine colours.' },
  meta,
  voice: 'glass',
  motes: 'petal',
  trail: TRAIL(['#2a55f0', '#10c8a0', '#ffc814', '#ff6a8a', '#fff4e0'], 'petal', 20, 1.2, 0.22, 0.46),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 0 : p.t;
    // a Perfect sets the whole window ablaze, and it cools slowly
    const blaze = mood.fine && !p.menu ? clamp(1 - mood.since / 1.1, 0, 1) : 0;
    const power = Math.max(p.flash, blaze, p.down * 0.5);
    if (!p.ghost) {
      soft(c, HEART[0], HY, 92, '#5a2aa8', 0.4);
      additive(c, () => soft(c, HEART[0], HEART[1], 62, '#ffb45a', 0.14 + 0.2 * power));
    }
    at(p, 'haft');
    head(p, () => {
      headPart(p, 4.2);
      if (p.ghost) return;
      additive(c, () => {
        const base = c.globalAlpha;
        c.globalAlpha = base * (0.1 + 0.05 * Math.sin(run * 1.3) + 0.6 * power);
        at(p, 'lit');
        c.globalAlpha = base;
        // the sun walks round the window: pane after pane lights up
        const sun = (run * 1.25) % 8;
        PETALS.forEach(([x, y, hue], i) => {
          const gap = Math.min(Math.abs(sun - i), 8 - Math.abs(sun - i));
          const lit = p.still ? 0.25 : Math.max(0.7 * power, clamp(1 - gap / 1.5, 0, 1));
          soft(c, x, y, 9 + 6 * lit, hue, 0.75 * lit);
          soft(c, x, y, 4.2 * lit, '#fff2dc', 0.5 * lit);
        });
        soft(c, HEART[0], HEART[1], 13, '#ff5a9e', 0.2 + 0.1 * Math.sin(run * 1.9) + 0.45 * power);
      });
    });
    if (p.ghost) return;
    // dust turning in the light that falls through
    drift(p, 7, 2, -52, 70, 34, -26, 0.16, '#ffe2a8', 1, 131);
  },
  impact(c, seed, age, u) {
    const fine = mood.fine;
    slam(c, age, u, '#ffd890', fine ? 112 : 84);
    // the window falls on the bench as light; a Perfect makes it bloom and turn
    const life = fine ? 1.12 : 0.7;
    if (age < life) {
      const k = 1 - age / life;
      const out = 1 - (1 - Math.min(1, age / (fine ? 0.42 : 0.24))) ** 3;
      const turn = seed * 0.785 + age * (fine ? 0.5 : 0.15);
      pattern(c, 0, u * 16, u * (fine ? 50 + 135 * out : 40 + 66 * out), 0.46, turn, Math.min(1, k * 1.9) * (fine ? 0.8 : 0.55));
      if (fine) ring(c, 0, u * 16, u * (40 + 175 * out), u * 4 * k, '#ffe2a0', k * 0.8, 0.46);
    }
    debris(c, 'rosewindow', 'pane', age, u, fine ? 5 : 6, 330, 0.62, 0.9, seed + 132);
    sparks(c, age, u, 'shard', ['#ff4a5c', '#ffc62a', '#22d8a4', '#3aa6ff', '#b858ff'], fine ? 7 : 9, 300, 4.6, 0.8, 560, seed + 133);
    if (fine) crystals(c, age, u, GLASS, seed);
  },
} satisfies SkinModule;
