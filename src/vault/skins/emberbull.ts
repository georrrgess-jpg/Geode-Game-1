import {
  additive, at, clamp, debris, drift, fleck, glints, hash, head, headPart, heat, mood, puffs, soft, swung, TRAIL, type SkinModule,
} from './_kit';
import { blow, gild } from './_lane5';
import meta from './emberbull.meta';

const NOSTRILS = [[-37, -55], [-26, -53]] as const;
const CHIMNEYS = [[21.8, -127], [36.5, -122]] as const;
const RING = [-31, -57] as const;
/** Seconds between two snorts. */
const SNORT = 4.8;

export default {
  def: { id: 'emberbull', name: 'Ember Bull', rarity: 'LEGENDARY', blurb: 'Red is a rumour.', order: 32 },
  meta,
  voice: 'beast',
  motes: 'spark',
  half: 62,
  trail: TRAIL(['#5c0a04', '#f03c06', '#ffa020', '#fff0b0'], 'flame', 28, 1.3, 0.25, 0.42),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 0 : p.t;
    const angry = p.menu ? 0.35 : clamp(mood.streak / 14, 0, 1);
    const u = p.still ? 2 : (run % SNORT) / 1.15;
    const snort = u < 1 ? Math.sin(u * Math.PI) : 0;
    // he stamps his breath out: a quick toss of the head, then the steam
    const toss = u < 0.5 ? Math.sin(u * Math.PI * 4) * 0.035 : 0;
    const breath = Math.sin(run * 1.7);
    if (!p.ghost) {
      soft(c, 2, -90, 108, '#4c0c04', 0.5);
      additive(c, () => soft(c, 6, -104, 80, '#ff5a10', 0.22 + 0.06 * breath + 0.14 * angry));
    }
    at(p, 'haft');
    head(p, () => {
      c.save();
      c.translate(4, -72);
      c.rotate(toss);
      c.translate(-4, 72);
      // the fire on his neck: two licks of the same flame, out of step
      const tall = 1 + 0.16 * angry + 0.12 * p.flash;
      swung(p, 'mane', 12, -94, 0.03 * Math.sin(run * 5.3) - 0.16 * p.down, 1, tall * (1 + 0.045 * Math.sin(run * 7.1)));
      if (!p.ghost && !p.still) {
        const base = c.globalAlpha;
        additive(c, () => {
          c.globalAlpha = base * (0.08 + 0.05 * Math.sin(run * 9) + 0.06 * angry);
          swung(p, 'mane', 12, -94, 0.05 * Math.sin(run * 6.1 + 2) - 0.16 * p.down, 0.98, tall * (1.03 + 0.06 * Math.sin(run * 8.3 + 1)));
        });
        c.globalAlpha = base;
      }
      headPart(p, 3.8);
      const flick = Math.max(0, Math.sin(run * 1.1 + 0.6) - 0.86) / 0.14;
      swung(p, 'ear', 15, -93, 0.05 * breath + 0.22 * flick * Math.sin(run * 19) - 0.3 * p.flash);
      heat(p, 'ear');
      swung(p, 'ring', RING[0], RING[1], 0.11 * Math.sin(run * 2.3) + 0.3 * snort * Math.sin(run * 11) + 0.7 * p.down);
      if (!p.ghost) {
        additive(c, () => {
          soft(c, 1, -80, 8, '#ffb020', 0.4 + 0.1 * breath + 0.4 * angry);
          soft(c, -20, -93, 14, '#ff5a14', 0.3 + 0.12 * breath);
          for (const [x, y] of NOSTRILS) soft(c, x, y, 5 + 5 * snort, '#ff8a20', 0.3 + 0.6 * snort);
        });
      }
      c.restore();
    });
    if (p.ghost || p.still) return;
    // steam: two jets at the nose when he snorts, a little from the chimneys always
    if (u < 1.5) {
      for (let i = 0; i < 8; i++) {
        const v = clamp(u * 1.15 - (i >> 1) * 0.1, 0, 1);
        if (v <= 0 || v >= 1) continue;
        const [x, y] = NOSTRILS[i % 2]!;
        soft(c, x - v * (20 + 7 * (i % 2)), y + v * 13 - v * v * 9, 2.4 + v * 9, '#fff0e2', 0.5 * (1 - v));
      }
    }
    CHIMNEYS.forEach(([x, y], n) => {
      for (let i = 0; i < 3; i++) {
        const v = (run * (0.42 + 0.3 * angry) + i / 3 + n * 0.17) % 1;
        soft(c, x + Math.sin(v * 6 + i) * 2.4 + v * 4, y - v * 25, 2.4 + v * 7, '#f6e6da', 0.42 * Math.sin(v * Math.PI));
      }
    });
    // the haft ends in a hoof: it strikes sparks on the way down
    if (p.down > 0.15 && p.down < 0.95) {
      additive(c, () => {
        for (let i = 0; i < 6; i++) fleck(c, 'flame', (hash(i + Math.floor(run * 24)) - 0.5) * 26, 24 + 14 * hash(i * 3 + Math.floor(run * 24)), 2, '#ff8a14', 0.8, i);
      });
    }
    drift(p, 7, 14, -110, 90, 40, 52, 0.36, '#ff8a20', 1.4, 84);
    glints(p, [[-18, -98], [-33, -34], [43, -98], [-52, -128], [0, 0]], 6.5, '#ffc850');
  },
  impact(c, seed, age, u) {
    blow(c, age, u, '#ff7a18', '#ffa040', 150);
    // steam bursts out low, to both sides
    puffs(c, age, 0.8, u, 7, '#f4e2d4', 96, seed + 85);
    // two cloven hooves stamped into the bench
    if (age < 1.1) {
      const k = clamp((1.1 - age) * 1.6, 0, 1) * clamp(age * 20, 0, 1);
      additive(c, () => {
        const base = c.globalAlpha;
        for (const side of [-1, 1]) {
          const x = side * u * 72;
          const y = u * (side < 0 ? 34 : 52);
          soft(c, x, y, u * 36, '#ff5008', 0.45 * k);
          c.globalAlpha = base * k;
          for (const half of [-1, 1]) {
            c.beginPath();
            c.ellipse(x + half * u * 11, y, u * 8, u * 13, half * 0.2, 0, Math.PI * 2);
            c.fillStyle = '#ff6a14';
            c.fill();
            c.beginPath();
            c.ellipse(x + half * u * 11, y, u * 4, u * 7.6, half * 0.2, 0, Math.PI * 2);
            c.fillStyle = '#ffd868';
            c.fill();
          }
          c.globalAlpha = base;
        }
      });
    }
    debris(c, 'emberbull', 'coal', age, u, 9, 370, 1.7, 1.1, seed + 86);
    gild(c, age, u, seed);
  },
} satisfies SkinModule;
