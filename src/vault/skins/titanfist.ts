import {
  additive, at, clamp, debris, drift, free, glints, hash, head, headPart, HY, puffs, rays, ring, slam, soft, sparks, TAU,
  TRAIL, twinkle, type Ctx, type SkinModule,
} from './_kit';
import meta from './titanfist.meta';

/** One stone for each Titan, by place, where art/skins4.py says each one lies. */
const TITAN_STONES: ReadonlyArray<readonly [number, number, string]> = [
  [-38.5, -97.3, '#1ee8a0'], [-42.2, -83.2, '#2e74ff'], [-41.7, -69.2, '#ff9a1e'], [-38, -55.8, '#b040ff'],
  [27, -96.4, '#5ce4ff'], [28.8, -78.7, '#ff3418'], [26.5, -61.7, '#ff4cb0'], [10.4, -91.4, '#a4ff2e'],
];

const TITAN_LIGHTS = TITAN_STONES.map((s) => s[2]);

/** Loose chips about the great fist: x, y, size, how fast each bobs. */
const CHIPS: ReadonlyArray<readonly [number, number, number, number]> = [[-46, -123, 0.62, 1.3], [-6, -128, 0.8, 1], [40, -120, 0.52, 1.6]];

const FISSURE = [['#2a120a', 26], ['#ff9a14', 17], ['#fff2b0', 8]] as const;

/** Jagged cracks running out over the bench, each narrowing to a point. `grow` 0..1 is how far they have run. */
function fissure(c: Ctx, n: number, reach: number, grow: number, width: number, color: string): void {
  c.fillStyle = color;
  c.beginPath();
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.55 * hash(i * 2.9 + 1)) * TAU) / n;
    const far = reach * (0.55 + 0.55 * hash(i * 3.7)) * grow;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    // out along one lip, back along the other
    for (let j = 0; j <= 14; j++) {
      const s = j <= 7 ? j : 14 - j;
      const bend = s ? (hash(i * 7.3 + s * 1.9) - 0.5) * reach * 0.15 * Math.min(1, grow * 1.4) : 0;
      const off = bend + (j <= 7 ? 0.5 : -0.5) * width * (1 - s / 7);
      const d = (s / 7) * far;
      const x = ca * d - sa * off;
      const y = (sa * d + ca * off) * 0.48;
      if (j) c.lineTo(x, y);
      else c.moveTo(x, y);
    }
  }
  c.fill();
}

export default {
  def: { id: 'titanfist', name: 'Titan Knuckle', rarity: 'LEGENDARY', blurb: 'One stone for each Titan you beat.', source: 'titan', order: 27 },
  meta,
  voice: 'stone',
  motes: 'gear',
  half: 56,
  trail: TRAIL(['#6a2408', '#ff7a12', '#ffc03a', '#fff6d0'], 'star', 30, 1.32, 0.26, 0.42),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 0 : p.t;
    const pulse = 0.5 + 0.5 * Math.sin(run * 1.9);
    const power = Math.max(p.down, p.flash);
    if (!p.ghost) {
      soft(c, 0, -84, 110, '#2c1206', 0.56);
      additive(c, () => {
        soft(c, -6, -80, 82, '#ffa41e', 0.2 + 0.1 * pulse + 0.4 * power);
        rays(c, -4, -80, 22, 78 + 5 * pulse + 26 * power, 10, '#ffc040', 0.22 + 0.4 * power, run * 0.16);
      });
      // chips of the old stone still hang about it, held by its light
      CHIPS.forEach(([x, y, s, w], i) => {
        const near = 1 - 0.3 * p.down;
        free(p, 'chip', x * near * (x > 0 ? 0.8 + 0.2 * p.spread : 1), HY + (y - HY) * near + Math.sin(run * w + i * 2) * 2.6, i * 1.9 + run * 0.22 * (i % 2 ? 1 : -1), s);
      });
    }
    at(p, 'haft');
    head(p, () => {
      headPart(p, 3.4);
      if (p.ghost) return;
      additive(c, () => {
        // the molten gold in the cracks breathes, and blazes with a blow
        const base = c.globalAlpha;
        c.globalAlpha = base * Math.min(1, 0.08 + 0.6 * pulse * pulse + power);
        at(p, 'vein');
        c.globalAlpha = base;
        // the Titans' stones light one after another, and all together for a blow
        const turn = (run * 2.6) % (TITAN_STONES.length + 3);
        TITAN_STONES.forEach(([x, y, color], i) => {
          const lit = p.still ? 0.6 : Math.max(power, clamp(1 - Math.abs(turn - i - 0.6) / 1.1, 0, 1));
          soft(c, x, y, 6 + 7 * lit, color, 0.14 + 0.8 * lit);
          twinkle(c, x - 1, y - 1, 7.5 * lit, color, lit, i);
        });
      });
    });
    if (p.ghost) return;
    drift(p, 9, -38, -54, 34, 6, -36, 0.42, '#e8dccc', 1.3, 91); // dust from the knuckles
    drift(p, 9, 0, -84, 96, 60, 38, 0.3, '#ffcf5a', 1.4, 92);
    glints(p, [[18, -106], [36, -58], [54, -84], [0, 17]], 7, '#ffe9a0');
  },
  impact(c, _seed, age, u) {
    slam(c, age, u, '#ffb42a', 138);
    const life = 1.05;
    if (age < life) {
      const k = 1 - age / life;
      const run = 1 - (1 - Math.min(1, age / 0.16)) ** 2;
      additive(c, () => {
        soft(c, 0, u * 4, u * (70 + 90 * run), '#ffa41e', k * 0.75);
        rays(c, 0, 0, u * 16, u * (70 + 210 * run), 10, '#ffc040', k * k, 0.2 + age * 0.3);
      });
      // the ground splits, and the light comes up through it
      const base = c.globalAlpha;
      c.save();
      c.translate(0, u * 10);
      c.globalAlpha = base * Math.min(1, k * 2);
      for (const [color, w] of FISSURE) fissure(c, 11, u * 190, run, u * w * (0.3 + 0.7 * k), color);
      c.restore();
      c.globalAlpha = base;
      ring(c, 0, u * 12, u * (30 + 290 * (1 - k ** 3)), u * 9 * k, '#ffc040', k * k, 0.42);
    }
    puffs(c, age, 0.85, u, 11, '#cdc2ba', 100, 93);
    debris(c, 'titanfist', 'chip', age, u, 11, 400, 0.62, 1.08, 94);
    sparks(c, age, u, 'brick', ['#6e5646', '#2e241e', '#c4966a', '#ffc040'], 16, 360, 6.2, 1.05, 700, 95);
    sparks(c, age, u, 'star', TITAN_LIGHTS, 16, 380, 5.2, 1.05, 160, 96);
  },
} satisfies SkinModule;
