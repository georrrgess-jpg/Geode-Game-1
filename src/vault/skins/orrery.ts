import { flash, settle, shock, sinceBlow, wasFine } from './_beats';
import {
  additive, at, clamp, debris, drift, free, glints, head, headPart, HY, orbit, rays, ring, soft, sparks, TAU, TRAIL, twinkle, type Paint, type SkinModule,
} from './_kit';
import { constellation, sincePerfect } from './_celestial';
import meta from './orrery.meta';

const SX = 1;
/** Part, distance from the sun, pace, where it starts, size. All go round in one plane, the near ones faster. */
const PLANETS = [
  ['red', 34, 1.35, 0.6, 0.72],
  ['blue', 51, 0.82, 2.7, 0.86],
  ['ringed', 66, 0.5, 5.2, 0.92],
] as const;
const LEAN = 0.33;
const TIP = -0.12;
const STARS = [
  [0.5, 0.06], [0.66, 0.16], [0.9, 0.22], [0.8, 0.42], [0.94, 0.62], [0.72, 0.7], [0.62, 0.92],
  [0.5, 0.78], [0.38, 0.92], [0.28, 0.7], [0.06, 0.62], [0.2, 0.42], [0.1, 0.22], [0.34, 0.16],
] as const;

/** One half of a brass hoop, tipped by `angle` and seen `flat` or steep. */
const hoop = (p: Paint, front: boolean, angle: number, size: number, flat: number): void =>
  free(p, front ? 'ringf' : 'ringb', SX, HY, angle, size * (0.84 + 0.16 * p.spread), size * flat);

export default {
  def: { id: 'orrery', name: 'Orrery', rarity: 'CELESTIAL', blurb: 'Every world, on time.' },
  meta,
  voice: 'star',
  motes: 'star',
  half: 72,
  constellation: STARS,
  trail: TRAIL(['#141c70', '#3c78ff', '#ffc84a', '#fff8d8'], 'star', 36, 1.5, 0.34, 0.34),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 0.4 : p.t;
    const since = sinceBlow(p);
    const fine = wasFine(p) && !p.still;
    // a Perfect winds the works: all worlds race round, meet on one line, and part again
    const wound = fine && since < 2.2 ? Math.sin(clamp(since / 2.2, 0, 1) * Math.PI) ** 2 : 0;
    const beat = 1 + 0.03 * Math.sin(run * 2.4) + 0.12 * p.flash;
    const wide = 0.8 + 0.2 * p.spread;
    const worlds = PLANETS.map(([part, far, pace, phase, size]) => {
      const free_ = run * pace + phase + (fine ? settle(since, 1.6) * TAU : 0);
      // the shorter way to the common line, down and to the left
      const off = Math.atan2(Math.sin(2.6 - free_), Math.cos(2.6 - free_));
      const o = orbit(0, TIP, far * wide, LEAN, 0, free_ + off * wound);
      return { part, size, x: o.x + SX, y: o.y, depth: o.depth };
    });
    const show = (front: boolean): void => {
      for (const w of worlds) {
        if (w.depth > 0 !== front) continue;
        // the side towards the sun is lit
        free(p, w.part, w.x, w.y, w.part === 'ringed' ? 0.12 : run * 0.2, w.size * (0.9 + 0.2 * w.depth));
      }
    };
    if (!p.ghost) {
      soft(c, 0, -86, 104, '#0a0c40', 0.85);
      additive(c, () => {
        soft(c, 0, -84, 88, '#3448ff', 0.3);
        soft(c, SX, HY, 66, '#ff9a20', 0.42 + 0.05 * Math.sin(run * 1.9));
        rays(c, SX, HY, 20, 92 + 24 * wound, 12, '#ffd060', 0.3 + 0.4 * wound, run * 0.16);
        // a sky that stands still behind the works
        for (let i = 0; i < STARS.length; i++) {
          const k = 0.4 + 0.5 * Math.sin(run * 1.5 + i * 2.2);
          if (k > 0) soft(c, (STARS[i]![0] - 0.5) * 164 * wide, -88 + (STARS[i]![1] - 0.5) * 142, i % 3 ? 2.2 : 3.4, '#d8e8ff', k);
        }
        // the paths of the worlds, drawn in light
        c.save();
        c.translate(SX, HY);
        c.rotate(TIP);
        for (const [, far] of PLANETS) ring(c, 0, 0, far * wide, 0.8, '#8cb4ff', 0.34 + 0.4 * wound, LEAN);
        c.restore();
      });
      const s = sincePerfect(p);
      if (s < 1.1) constellation(c, STARS, 0, -88, 176 * wide, s);
      hoop(p, false, 1.12 + Math.sin(run * 0.4) * 0.16 + wound * 0.5, 1.0, 1.25 + 0.3 * Math.sin(run * 0.62));
      hoop(p, false, TIP + Math.sin(run * 0.5) * 0.05, 1.05, 1 + 0.1 * Math.sin(run * 0.8));
      show(false);
    }
    at(p, 'haft');
    head(p, () => {
      headPart(p, 3.2);
      free(p, 'sun', SX, HY - 2, run * 0.34 + (fine ? settle(since, 1.6) * 2 : 0), 0.86 * beat);
      if (p.ghost) return;
      additive(c, () => {
        soft(c, SX, HY - 2, 30, '#ffa820', 0.34 + 0.4 * wound);
        for (let i = 0; i < 3; i++) {
          const a = run * (0.6 + i * 0.21) + i * 2.1;
          soft(c, SX + Math.cos(a) * 8, HY - 2 + Math.sin(a * 1.3) * 8, 7, '#fff6c0', 0.5);
        }
      });
    });
    if (p.ghost) return;
    hoop(p, true, 1.12 + Math.sin(run * 0.4) * 0.16 + wound * 0.5, 1.0, 1.25 + 0.3 * Math.sin(run * 0.62));
    hoop(p, true, TIP + Math.sin(run * 0.5) * 0.05, 1.05, 1 + 0.1 * Math.sin(run * 0.8));
    show(true);
    if (wound > 0.5) {
      // they stand in line: a string of light through all of them
      additive(c, () => {
        const k = (wound - 0.5) * 2;
        for (let i = 0; i < 9; i++) {
          const u = i / 8;
          const far = worlds[2]!;
          soft(c, SX + (far.x - SX) * u, HY + (far.y - HY) * u, 5, '#ffd87a', k * 0.4);
        }
        for (const w of worlds) twinkle(c, w.x + 3, w.y - 5, 6 * k, '#ffe9a0', k * 0.8, run);
      });
    }
    drift(p, 12, 0, -86, 130 * wide, 96, 14, 0.2, '#c8dcff', 1.2, 79);
    glints(p, [[-42, -98], [36, -96], [-38, -64], [0, -10]], 8.5, '#ffe08a');
  },
  impact(c, seed, age, u) {
    flash(c, age, u, '#ffe07a');
    shock(c, age, u, 0.65, 24, 260, 7, '#ffb830');
    if (age < 1) {
      // the works fly open: hoops of brass light tumble outward, a world on each
      const k = 1 - age;
      const out = 1 - k ** 3;
      additive(c, () => {
        rays(c, 0, 0, u * 16, u * (70 + 200 * out), 12, '#ffc83c', k * 0.8, age * 1.3);
        soft(c, 0, 0, u * (60 + 130 * out), '#3c58ff', k * 0.6);
        soft(c, 0, 0, u * 40 * k, '#fff0b0', k);
      });
      for (let i = 0; i < 3; i++) {
        const r = u * (30 + (110 + i * 56) * out);
        const tip = (i - 1) * 0.62 + age * (i % 2 ? -0.7 : 0.7);
        const lean = 0.3 + 0.1 * i;
        c.save();
        c.rotate(tip);
        ring(c, 0, 0, r, u * 7 * k, i === 1 ? '#8cb4ff' : '#ffc84a', k, lean);
        const a = seed + i * 2.1 + age * (5 - i);
        const [x, y] = [Math.cos(a) * r, Math.sin(a) * r * lean];
        soft(c, x, y, u * 26, i === 0 ? '#ff6a3c' : i === 1 ? '#3c9cff' : '#f0a4ff', k);
        soft(c, x, y, u * 9, '#ffffff', k);
        c.restore();
      }
    }
    debris(c, 'orrery', 'red', age, u, 3, 330, 0.9, 1.1, seed + 41);
    debris(c, 'orrery', 'blue', age, u, 2, 300, 0.9, 1.1, seed + 42);
    debris(c, 'orrery', 'ringed', age, u, 2, 270, 0.9, 1.15, seed + 43);
    sparks(c, age, u, 'star', ['#ffc84a', '#8cb4ff', '#ffffff'], 20, 420, 5, 1.1, 140, seed + 44);
  },
} satisfies SkinModule;
