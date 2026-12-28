import {
  additive, at, clamp, debris, fleck, free, glints, hash, head, headPart, mood, ring, scatter, soft, swung, TRAIL,
  type Paint, type SkinModule,
} from './_kit';
import { blow } from './_lane5';
import meta from './terrarium.meta';

/** Where the frog likes to sit, in design units, all of them behind the glass. */
const SEATS = [[-6, -74.5], [21, -74.5], [8, -73]] as const;
const STAY = 3.8;
const HOP = 0.42;

let seat = 0;
let from = 0;
let hopped = -9;

/** Seat he left, seat he goes to, and how far through the jump he is. */
function frogAt(p: Paint): { x: number; y: number; high: number } {
  let a = 0;
  let b = 0;
  let u = 1;
  if (p.menu) {
    const n = Math.floor(p.t / STAY);
    b = n % 3;
    a = (n + 2) % 3;
    u = clamp((p.t % STAY) / HOP, 0, 1);
  } else if (!p.still) {
    const age = p.t - hopped;
    // a blow startles him; left alone he moves on after a while
    if (age < 0 || age > STAY || (mood.blows > 0 && mood.since < 0.12 && age > 0.6)) {
      from = seat;
      seat = (seat + 1) % 3;
      hopped = p.t;
    }
    a = from;
    b = seat;
    u = clamp((p.t - hopped) / HOP, 0, 1);
  }
  const s = SEATS[a]!;
  const e = SEATS[b]!;
  return { x: s[0] + (e[0] - s[0]) * u, y: s[1] + (e[1] - s[1]) * u, high: u < 1 ? Math.sin(u * Math.PI) : 0 };
}

export default {
  def: { id: 'terrarium', name: 'Pocket Jungle', rarity: 'RARE', blurb: 'Do not feed the fern.', source: 'pass', order: 33 },
  meta,
  voice: 'glass',
  motes: 'leaf',
  trail: TRAIL(['#0e6a34', '#3cc83c', '#c8f07a', '#f8ffe0'], 'petal', 12, 1.18, 0.17, 0.52),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 0 : p.t;
    if (!p.ghost) soft(c, 0, -82, 78, '#0a4a2c', 0.36);
    at(p, 'haft');
    head(p, () => {
      headPart(p, 4.2);
      // the big fern nods, and is thrown over by a blow
      const shaken = p.menu || p.still || mood.blows === 0 ? 0 : 0.16 * Math.exp(-mood.since * 3) * Math.cos(mood.since * 15);
      swung(p, 'fern', 2.5, -70, 0.018 * Math.sin(run * 1.3) + shaken, 1, 1 - 0.1 * Math.abs(shaken) - 0.05 * p.down);
      const f = frogAt(p);
      const breath = 1 + 0.016 * Math.sin(run * 5);
      const k = 0.62;
      const shut = f.high > 0 || (run % 3.3) > 3.17;
      free(p, shut ? 'blink' : 'frog', f.x, f.y - 9 * f.high, 0, k * (1 - 0.12 * f.high) / breath, k * (1 + 0.16 * f.high) * breath);
      at(p, 'glass');
      if (p.ghost || p.still) return;
      // now and then a drop runs down the inside
      for (let i = 0; i < 3; i++) {
        const u = (run * 0.16 + i / 3) % 1;
        const x = -14 + 36 * hash(i * 5 + Math.floor(run * 0.16 + i / 3));
        soft(c, x, -104 + 34 * u * u, 1.7, '#dcfff0', 0.8 * Math.sin(u * Math.PI));
      }
    });
    if (p.ghost) return;
    additive(c, () => soft(c, 22, -88, 13, '#4cffa8', 0.2 + 0.12 * Math.sin(run * 1.8)));
    glints(p, [[-32, -104], [40, -100], [0, 10]], 5.5, '#ffe080');
  },
  impact(c, seed, age, u) {
    blow(c, age, u, '#6ce07a', '#a8f0b4', 104);
    // rain shaken off the glass, in small rings where it lands
    for (let i = 0; i < 4; i++) {
      const t = age - 0.16 - i * 0.09;
      if (t <= 0 || t >= 0.42) continue;
      const k = t / 0.42;
      ring(c, u * (-96 + 64 * i + 10 * hash(seed + i)), u * (58 + 14 * (i % 2)), u * (5 + 24 * k), u * 2.6 * (1 - k), '#9ff0dc', 1 - k, 0.4);
    }
    scatter(0, 0, age, 0.85, 9, u * 300, u * 640, seed + 87, (x, y, life, i) => {
      fleck(c, 'drop', x, y, u * (3.4 + 2.6 * hash(seed + i)), '#7ce8d0', life, i);
    });
    debris(c, 'terrarium', 'leaf', age, u, 9, 320, 1.7, 1.1, seed + 88);
  },
} satisfies SkinModule;
