import { additive, at, bolt, clamp, drift, free, hash, head, headPart, ring, slam, soft, sparks, TRAIL, type SkinModule } from './_kit';
import meta from './thunderdrum.meta';

/** The ring of small drums, left to right. */
const DRUMS: ReadonlyArray<readonly [number, number]> = [
  [-36.9, -102.6], [-19.8, -120.9], [3.2, -127.7], [25.5, -120.9], [40.5, -102.6],
];
const BEAT = 1.6;

export default {
  def: { id: 'thunderdrum', name: 'Thunder Drum', rarity: 'EPIC', blurb: 'The sky answers each beat.', order: 10 },
  meta,
  voice: 'wood',
  motes: 'spark',
  trail: TRAIL(['#a01216', '#ff9408', '#ffe9a6'], 'bolt', 9, 1.22, 0.19, 0.5),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 0 : p.t;
    const b = (run % BEAT) / BEAT;
    const beat = b < 0.16 && !p.still ? Math.sin((b / 0.16) * Math.PI) : 0;
    if (!p.ghost) {
      soft(c, 0, -86, 84, '#4c78b0', 0.32 + beat * 0.2);
      // the drum's voice rolls outward
      if (!p.still && b < 0.5) ring(c, 6, -78, 34 + b * 66, 3 * (1 - b * 2), '#ffd88a', (1 - b * 2) * 0.7, 1);
    }
    at(p, 'haft');
    head(p, () => {
      headPart(p, 3.8);
      free(p, 'emblem', 7.3, -76.8, p.flash * 0.3, 1 + beat * 0.14 + p.flash * 0.2);
    }, 1 + beat * 0.035);
    if (p.ghost) return;
    additive(c, () => {
      const step = Math.floor(run * 12);
      for (let i = 0; i < DRUMS.length; i++) {
        const [x, y] = DRUMS[i]!;
        // the great drum speaks, then the small ones answer from left to right; a good blow wakes them all
        const near = p.still ? 0 : clamp(1 - Math.abs(b - 0.24 - i * 0.14) / 0.13, 0, 1);
        soft(c, x, y, 13 + near * 5, '#ffa424', Math.max(0.12 + near * 0.88, p.flash));
        const next = DRUMS[i + 1];
        if (next && near > 0.5) bolt(c, x, y, next[0], next[1], step + i * 9, 0.9, '#ffb84a', near);
      }
      if (hash(Math.floor(run * 7) + 0.5) > 0.66) {
        const side = hash(Math.floor(run * 7)) > 0.5 ? 1 : -1;
        bolt(c, side * 30, -48, side * 48, -26, Math.floor(run * 14), 1.1, '#ffc23c', 0.95);
      }
    });
    drift(p, 6, 0, -58, 90, 14, 26, 0.5, '#ffd88a', 1.3, 30);
  },
  impact(c, _seed, age, u) {
    slam(c, age, u, '#ffb84a', 112);
    if (age < 0.5) {
      const k = 1 - age / 0.5;
      additive(c, () => {
        // the sky answers
        if (age < 0.22 || (age > 0.28 && age < 0.36)) {
          bolt(c, u * -24, u * -230, 0, 0, Math.floor(age * 30), u * 4.4, '#ffe040', 1);
          bolt(c, u * 80, u * -170, u * 14, u * -6, Math.floor(age * 30) + 7, u * 2.4, '#ff9a2a', 1);
        }
        for (let i = 0; i < 6; i++) {
          const a = -Math.PI * (i / 5);
          const d = u * (36 + 200 * age);
          bolt(c, Math.cos(a) * d * 0.4, Math.sin(a) * d * 0.3, Math.cos(a) * d, Math.sin(a) * d * 0.7, Math.floor(age * 22) + i * 4, u * 1.8, '#ffb03a', k);
        }
      });
      ring(c, 0, 0, u * (20 + 260 * age), u * 5 * k, '#ffd88a', k, 1);
    }
    sparks(c, age, u, 'star', ['#ffe27a', '#ff9a2a'], 16, 330, 3.8, 0.7, 340, 31);
  },
} satisfies SkinModule;
