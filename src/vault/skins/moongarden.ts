import {
  additive, at, clamp, debris, free, glints, hash, head, headPart, HY, mood, ring, shine, slam, soft, sparks, TRAIL, twinkle,
  type Ctx, type Paint, type SkinModule,
} from './_kit';
import meta from './moongarden.meta';

/** The crescent, tip to tip and back along the inside. */
const STARS = [
  [0.64, 0.06], [0.42, 0.08], [0.22, 0.22], [0.1, 0.46], [0.16, 0.72], [0.36, 0.9], [0.62, 0.94], [0.86, 0.82], [0.64, 0.78],
  [0.44, 0.66], [0.34, 0.46], [0.42, 0.24], [0.64, 0.06],
] as const;
/** Lamps in the order they are lit: the terraces from the left, the upper wall, the pavilion, its spire. */
const LAMPS = [[-3, -60], [7.6, -58.7], [18.3, -59], [27.5, -61.4], [-2.4, -68.6], [20.5, -68.4], [8.8, -84], [10.8, -113]] as const;
/** The two trees: where the crowns sit and how big they are. */
const TREES = [[-10.5, -74.5, 0.66], [34, -81, 0.88]] as const;
const HORN = [18.4, -118.6] as const;

const sinceFine = (p: Paint): number => (p.still ? 99 : p.menu ? (p.t + 3.2) % 6 : mood.fine ? mood.since : 99);

function constellation(c: Ctx, age: number): void {
  const drawn = clamp(age / 0.4, 0, 1) * (STARS.length - 1);
  const alpha = clamp(age / 0.08, 0, 1) * clamp((1.2 - age) / 0.5, 0, 1) * 0.8;
  const x = (i: number): number => -66 + STARS[i]![0] * 128;
  const y = (i: number): number => -140 + STARS[i]![1] * 116;
  const base = c.globalAlpha;
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(x(0), y(0));
  for (let i = 1; i <= Math.floor(drawn); i++) c.lineTo(x(i), y(i));
  for (const [color, w, a] of [['#58c8ff', 3.4, 0.24], ['#f2fcff', 0.9, 0.9]] as const) {
    c.strokeStyle = color;
    c.lineWidth = w;
    c.globalAlpha = base * alpha * a;
    c.stroke();
  }
  c.globalAlpha = base;
  for (let i = 0; i <= drawn; i++) {
    soft(c, x(i), y(i), 6, '#58c8ff', alpha * 0.8);
    soft(c, x(i), y(i), 2.6, '#ffffff', alpha);
  }
}

export default {
  def: { id: 'moongarden', name: 'Moon Garden', rarity: 'CELESTIAL', blurb: 'Water it at midnight.' },
  meta,
  voice: 'star',
  motes: 'petal',
  half: 58,
  constellation: STARS.slice(0, 12),
  trail: TRAIL(['#0b2a5c', '#3c84f0', '#a8e4ff', '#ffffff'], 'petal', 32, 1.4, 0.3, 0.38),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 0 : p.t;
    const age = sinceFine(p);
    const breath = Math.sin(run * 1.2);
    if (!p.ghost) {
      soft(c, 2, HY, 104, '#0b2a5c', 0.88);
      additive(c, () => {
        // moonlight round the moon, and veils of aurora behind it
        soft(c, 4, -84, 66, '#3c84f0', 0.3 + 0.05 * breath);
        for (let i = 0; i < 5; i++) {
          const s = Math.sin(run * 0.6 + i * 1.5);
          c.save();
          c.translate(-40 + i * 22 + s * 6, -118 - 6 * s);
          c.scale(0.36, 1.2);
          soft(c, 0, 0, 38, i % 2 ? '#30e0c8' : '#5c9cff', 0.2 + 0.08 * s);
          c.restore();
        }
      });
      // far stars, and a nearer few that drift past them
      for (let i = 0; i < 9; i++) {
        const near = i % 3 === 0;
        const v = near ? (run * 0.05 + hash(i * 3.3)) % 1 : hash(i * 3.3);
        twinkle(c, -64 + v * 128, -142 + hash(i * 7.1) * 88, (near ? 4.6 : 2.8) * (0.7 + 0.3 * Math.sin(run * 2 + i * 2)), '#a8e4ff', near ? Math.sin(v * Math.PI) : 0.7, i);
      }
    }
    // the hoop of moon phases turns once in a while; a Perfect hurries it on
    if (!p.ghost) free(p, 'phases', 3, -81, run * 0.14 + 0.5 * Math.sin(clamp(age / 1.2, 0, 1) * Math.PI * 0.5) * (age < 1.2 ? 1 : 0), 0.9 + 0.1 * p.spread);
    at(p, 'haft');
    head(p, () => {
      headPart(p, 4);
      at(p, 'garden');
      if (p.ghost) {
        for (const [x, y, k] of TREES) free(p, 'bloom', x, y, 0, k);
        return;
      }
      // one tree breaks into flower at each Perfect, turn about
      const turn = p.menu ? Math.floor((p.t + 3.2) / 6) % 2 : mood.perfects % 2;
      TREES.forEach(([x, y, k], i) => {
        const v = i === turn && age < 1.5 ? Math.sin(clamp(age / 0.3, 0, 1) * Math.PI * 0.5) * clamp((1.5 - age) / 0.6, 0, 1) : 0;
        if (v > 0) additive(c, () => soft(c, x, y, 34 * v, '#7fe6ff', 0.6 * v));
        free(p, 'bloom', x, y, 0.035 * Math.sin(run * 1.4 + i * 2), k * (1 + 0.02 * Math.sin(run * 1.9 + i) + 0.3 * v));
      });
      free(p, 'lantern', HORN[0], HORN[1], 0.13 * Math.sin(run * 1.7) + 0.5 * p.down);
      additive(c, () => {
        soft(c, HORN[0], HORN[1] + 17, 13, '#ffb040', 0.42 + 0.06 * Math.sin(run * 7));
        // dusk to dawn: the lamps come on one by one, burn a while and go out together
        const u = p.still ? 9 : run % 13;
        const out = clamp((12.6 - u) / 0.8, 0, 1);
        LAMPS.forEach(([x, y], i) => {
          const on = clamp((u - 0.5 - i * 0.55) / 0.25, 0, 1);
          const strike = 1 + 1.4 * clamp(1 - (u - 0.5 - i * 0.55) / 0.5, 0, 1);
          soft(c, x, y, (i > 5 ? 11 : 6) * strike, '#ffa030', on * out * 0.42);
        });
        // the stream runs
        for (let i = 0; i < 4; i++) {
          const v = (run * 0.8 + i / 4) % 1;
          soft(c, 17.5 + v * 3, -70 + v * 26, 2.8, '#e8fbff', Math.sin(v * Math.PI) * 0.8);
        }
      });
    });
    if (p.ghost) return;
    if (!p.still) {
      for (let i = 0; i < 7; i++) {
        const v = (run * (0.13 + 0.05 * hash(i + 2)) + hash(i * 3.9)) % 1;
        const [tx, ty] = TREES[i % 2]!;
        const base = c.globalAlpha;
        c.globalAlpha = base * Math.sin(v * Math.PI);
        free(p, 'petal', tx + (hash(i * 5.7) - 0.5) * 24 - v * 16 + Math.sin(v * 9 + i) * 6, ty + v * 76, v * 5 + i, 0.4 + 0.14 * hash(i));
        c.globalAlpha = base;
      }
      if (age < 1.2) additive(c, () => constellation(c, age));
    }
    shine(p, 'garden', 5.3);
    glints(p, [[-36, -108], [-8, -124], [-48, -86], [34, -60], [0, 12]], 6.5, '#a8ecff');
  },
  impact(c, seed, age, u) {
    slam(c, age, u, '#7fc8ff', 76);
    const fine = mood.fine;
    if (age < 1) {
      const k = 1 - age / 1;
      const out = 1 - k ** 3;
      // a moonflower opens flat on the rock
      const base = c.globalAlpha;
      const n = fine ? 8 : 6;
      for (let i = 0; i < n; i++) {
        c.save();
        c.scale(1, 0.55);
        c.rotate((i * Math.PI * 2) / n + 0.3 + age * 0.3);
        c.globalAlpha = base * k * 0.75;
        c.fillStyle = i % 2 ? '#7fd8ff' : '#d8f4ff';
        const r = u * (44 + 112 * out);
        c.beginPath();
        c.moveTo(u * 14 * out, 0);
        c.quadraticCurveTo(r * 0.55, -r * 0.26, r, 0);
        c.quadraticCurveTo(r * 0.55, r * 0.26, u * 14 * out, 0);
        c.fill();
        c.restore();
      }
      c.globalAlpha = base;
      ring(c, 0, u * 4, u * (30 + 250 * out), u * 8 * k, '#7fe6ff', k * 0.9, 0.5);
      if (fine) ring(c, 0, u * 4, u * (20 + 180 * out), u * 6 * k, '#d8f4ff', k * 0.9, 0.5);
    }
    debris(c, 'moongarden', 'petal', age, u, fine ? 12 : 7, 360, 1.8, 1.12, 100 + (seed % 9));
    sparks(c, age, u, 'drop', ['#7fe6ff', '#ffffff', '#ffc870'], fine ? 10 : 7, 420, 5, 1.0, 190, 101);
  },
} satisfies SkinModule;
