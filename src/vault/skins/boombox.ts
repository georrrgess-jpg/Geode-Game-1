import { at, clamp, debris, free, glints, head, headPart, ring, slam, soft, sparks, TRAIL, tuck, type SkinModule } from './_kit';
import meta from './boombox.meta';

/** Seconds on the stage clock of the last blow it took, so it can settle. */
let jolted = -9;

/** Where the boombox's cones sit, and the ends of its display (art/skins3.py prints them). */
const CONES: ReadonlyArray<readonly [number, number]> = [[-14.59, -73.42], [28.91, -73.42]];

const EQ_COLORS = ['#2cc4b0', '#2cc4b0', '#ffc53f', '#f5761f'] as const;

export default {
  def: { id: 'boombox', name: 'Boombox', rarity: 'RARE', blurb: 'Turn it up.', order: 22 },
  meta,
  voice: 'metal',
  motes: 'star',
  trail: TRAIL(['#f5761f', '#2cc4b0', '#fff0b4'], 'star', 9),
  draw(p) {
    const c = p.ctx;
    if (p.flash > 0.5 && !p.ghost) jolted = p.t;
    const age = p.t - jolted;
    tuck(p, 9);
    const loud = p.still ? 0 : 0.4 + 0.6 * p.down + (age >= 0 && age < 1.5 ? 1.2 * Math.exp(-age * 2.4) : 0);
    // two beats a second, the second one softer
    const b = (p.t * 2) % 2;
    const kick = Math.exp(-(b % 1) * 6) * (b < 1 ? 1 : 0.6);
    if (!p.ghost) soft(c, 0, -82, 76 + 6 * kick, '#ffa63c', 0.26 + 0.14 * kick * loud);
    at(p, 'haft');
    head(p, () => {
      headPart(p, 3.8);
      for (const [x, y] of CONES) free(p, 'cone', x, y, 0, 1 + 0.12 * kick * loud);
      if (p.ghost) return;
      for (let i = 0; i < 9; i++) {
        const wave = 0.5 + 0.3 * Math.sin(p.t * 7.3 + i * 1.9) + 0.25 * Math.sin(p.t * 11.7 - i * 2.7);
        const lit = Math.round(clamp(wave * (0.55 + 0.6 * loud), 0.12, 1) * 4);
        for (let j = 0; j < lit; j++) {
          c.fillStyle = EQ_COLORS[j]!;
          c.fillRect(-7.9 + i * 3.7, -92 - j * 1.75, 2.8, 1.25);
        }
      }
    }, 1 + 0.012 * kick * loud);
    if (p.ghost || p.still) return;
    // it hums to itself while it waits: a note floats off the top
    const u = (p.t * 0.34) % 1;
    const base = c.globalAlpha;
    c.globalAlpha = base * Math.sin(u * Math.PI);
    free(p, 'note', -34 + Math.sin(u * 8) * 5, -112 - u * 30, Math.sin(u * 8) * 0.25, 0.42);
    c.globalAlpha = base;
    glints(p, [[52, -152], [-44, -98], [-40, -58]], 6, '#ffeec4');
  },
  impact(c, _seed, age, u) {
    slam(c, age, u, '#ffb24a', 92);
    // four beats of sound roll over the bench
    const cols = ['#f5761f', '#2cc4b0', '#ffc53f', '#f5761f'];
    for (let i = 0; i < 4; i++) {
      const t = age - i * 0.11;
      if (!(t > 0 && t < 0.55)) continue;
      const k = 1 - t / 0.55;
      ring(c, 0, u * 6, u * (22 + 290 * t), u * 9 * k, cols[i]!, k, 0.5);
    }
    debris(c, 'boombox', 'note', age, u, 9, 380, 1.05, 1.1, 66);
    sparks(c, age, u, 'star', ['#ffb46b', '#7fe6d6', '#fff0b4'], 12, 300, 3.4, 0.6, 260, 67);
  },
} satisfies SkinModule;
