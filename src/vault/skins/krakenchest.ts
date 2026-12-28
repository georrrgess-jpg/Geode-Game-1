import {
  additive, at, clamp, debris, fleck, glints, hash, head, headPart, mood, puffs, ring, scatter, shine, slam, soft, sparks, swung,
  TRAIL, type Paint, type SkinModule,
} from './_kit';
import meta from './krakenchest.meta';

const HINGE = [37, -86] as const;
const SLAM = [-26, -58] as const;
const FREE = [29, -69] as const;

const sinceFine = (p: Paint): number => (p.still ? 99 : p.menu ? (p.t + 3.2) % 6.4 : mood.fine ? mood.since : 99);
const smooth = (k: number): number => k * k * (3 - 2 * k);
/** Up in `rise` seconds, held, down again. */
const hump = (t: number, rise: number, hold: number, fall: number): number =>
  t < 0 || t > rise + hold + fall ? 0 : smooth(Math.min(1, t / rise, (rise + hold + fall - t) / fall));

export default {
  def: { id: 'krakenchest', name: 'Kraken\'s Chest', rarity: 'LEGENDARY', blurb: 'Eight arms, one chest, no key.' },
  meta,
  voice: 'beast',
  motes: 'bubble',
  half: 73,
  trail: TRAIL(['#0a5a54', '#2cb49c', '#e8a050', '#fff0c0'], 'bubble', 26, 1.28, 0.24, 0.44),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 0 : p.t;
    const fine = hump(sinceFine(p), 0.16, 0.75, 0.5);
    // every now and then something inside looks out
    const peep = p.still ? 0 : hump((run + 1) % 7, 0.5, 1.5, 0.35);
    const gape = Math.max(fine, peep * 0.5);
    const rattle = peep > 0 && peep < 1 ? Math.sin(run * 38) * 0.008 : 0;
    const sway = Math.sin(run * 1.3);
    if (!p.ghost) {
      soft(c, 0, -84, 104, '#063a3c', 0.55);
      additive(c, () => soft(c, 0, -92, 66, '#ffa828', 0.2 + 0.24 * gape));
    }
    swung(p, 'armr', FREE[0], FREE[1], 0.07 * sway - 0.24 * (1 - p.spread) - 0.16 * fine + 0.12 * p.down, 1 + 0.012 * Math.sin(run * 2.3), 1 - 0.02 * sway);
    at(p, 'haft');
    head(p, () => {
      if (gape > 0.02 && !p.ghost) {
        const rise = (1 - Math.min(1, gape * 2)) * 14 - 5 - gape * 4;
        at(p, 'eyes', Math.sin(run * 1.7) * 1.4 * peep, rise);
      }
      headPart(p, 3.5);
      if (!p.ghost) {
        additive(c, () => {
          // light off the gold, up under the lid
          soft(c, -2, -90, 30 + 6 * gape, '#ffb030', 0.2 + 0.12 * gape + 0.04 * Math.sin(run * 5));
          soft(c, 6, -74, 9, '#30f0c8', 0.4 + 0.2 * Math.sin(run * 2.2));
        });
      }
      const lid = 0.085 + 0.02 * Math.sin(run * 1.9) + 0.4 * gape + rattle - 0.05 * p.down * (1 - gape);
      swung(p, 'lid', HINGE[0], HINGE[1], lid);
    });
    // the arm that slams: it draws back, then follows the blow through
    const reach = p.flash;
    swung(p, 'arml', SLAM[0], SLAM[1], 0.045 * Math.sin(run * 1.7 + 1) + 0.14 * p.down - 0.32 * reach, 1 + 0.1 * reach, 1 - 0.05 * reach);
    if (p.ghost) return;
    shine(p, 'arml', 4.6);
    if (!p.still) {
      for (let i = 0; i < 8; i++) {
        const v = (run * (0.24 + 0.12 * hash(i + 20)) + hash(i * 2.9)) % 1;
        fleck(c, 'bubble', (hash(i * 8.1) - 0.5) * 108 + Math.sin(v * 8 + i) * 4, -44 - v * 92, 1.3 + 2 * hash(i * 4.4), '#9ff0dc', Math.sin(v * Math.PI) * 0.8, i);
      }
      if (fine > 0) {
        // the hoard jumps when the lid flies open
        const t = sinceFine(p);
        scatter(-4, -98, t, 1.2, 8, 120, 260, 5, (x, y, k, i) => {
          soft(c, x, y, 5, '#ffb020', k * 0.6);
          fleck(c, 'brass', x, y, 2.6, '#ffd860', k, i);
        });
      }
    }
    glints(p, [[-20, -95], [2, -96], [22, -94], [-48, -84], [46, -120]], 6, '#fff0b0');
  },
  impact(c, seed, age, u) {
    const fine = mood.fine;
    if (age < 0.95) {
      // ink first, low and dark, so the rock stays in view
      const k = 1 - age / 0.95;
      const out = 1 - k ** 3;
      for (let i = 0; i < 6; i++) {
        const a = -Math.PI * (i / 5);
        soft(
          c, Math.cos(a) * u * (56 + 120 * out), u * 26 + Math.sin(a) * u * (8 + 56 * out), u * (26 + 36 * out * (0.6 + 0.6 * hash(seed + i))),
          i % 2 ? '#0a3c44' : '#0e6a64', k * 0.62,
        );
      }
    }
    slam(c, age, u, '#2cc4b0', 74);
    if (fine && age < 0.6) ring(c, 0, u * 12, u * (30 + 230 * (1 - (1 - age / 0.6) ** 2)), u * 7 * (1 - age / 0.6), '#ffc53f', 1 - age / 0.6, 0.44);
    debris(c, 'krakenchest', 'coin', age, u, fine ? 12 : 7, 440, 1.9, 1.1, 90 + (seed % 7));
    sparks(c, age, u, 'bubble', ['#9ff0dc', '#e8fff8'], 5, 260, 10, 1.0, -120, 91);
    if (fine) {
      additive(c, () => scatter(0, 0, age, 1.05, 6, u * 300, -u * 90, 92 + seed, (x, y, k) => soft(c, x, y, u * 10 * k, '#ffa020', clamp(k * 1.4, 0, 1))));
    } else puffs(c, age, 0.4, u, 4, '#bff4e4', 74, 93);
  },
} satisfies SkinModule;
