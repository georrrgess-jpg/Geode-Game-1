import {
  additive, at, clamp, debris, fleck, free, glints, hash, head, headPart, HY, mood, orbit, ring, slam, soft, sparks, swung, TAU,
  TRAIL, type Ctx, type Paint, type SkinModule,
} from './_kit';
import meta from './cometstag.meta';

/** The stag himself: muzzle, brow, antlers, back, haunch, hoof, belly and forelegs. */
const STARS = [
  [0.05, 0.49], [0.24, 0.39], [0.14, 0.15], [0.31, 0.21], [0.44, 0.03], [0.35, 0.46], [0.45, 0.6], [0.78, 0.67],
  [0.96, 0.96], [0.81, 0.83], [0.49, 0.76], [0.09, 0.74], [0.22, 0.88],
] as const;
/** The brow the antlers and the tail turn about. */
const BROW = [-15, -116] as const;
const LEAP = 0.95;

const sinceFine = (p: Paint): number => (p.still ? 99 : p.menu ? (p.t + 3.4) % 6 : mood.fine ? mood.since : 99);

/** Lines between his stars, drawn one after the other, then gone. */
function constellation(c: Ctx, age: number): void {
  const drawn = clamp(age / 0.4, 0, 1) * (STARS.length - 1);
  const alpha = clamp(age / 0.08, 0, 1) * clamp((1.2 - age) / 0.5, 0, 1) * 0.8;
  const x = (i: number): number => -52 + STARS[i]![0] * 118;
  const y = (i: number): number => -172 + STARS[i]![1] * 146;
  const base = c.globalAlpha;
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(x(0), y(0));
  for (let i = 1; i <= Math.floor(drawn); i++) c.lineTo(x(i), y(i));
  for (const [color, w, a] of [['#ffb84a', 3.4, 0.24], ['#fff8e4', 0.9, 0.9]] as const) {
    c.strokeStyle = color;
    c.lineWidth = w;
    c.globalAlpha = base * alpha * a;
    c.stroke();
  }
  c.globalAlpha = base;
  for (let i = 0; i <= drawn; i++) {
    soft(c, x(i), y(i), 6, '#ffb84a', alpha * 0.8);
    soft(c, x(i), y(i), 2.6, '#ffffff', alpha);
  }
}

export default {
  def: { id: 'cometstag', name: 'Comet Stag', rarity: 'CELESTIAL', blurb: 'It has never touched the ground.' },
  meta,
  voice: 'star',
  motes: 'star',
  half: 62,
  constellation: STARS,
  trail: TRAIL(['#3a1a3c', '#e08a1c', '#ffd878', '#fffaea'], 'star', 40, 1.5, 0.34, 0.36),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 0 : p.t;
    const age = sinceFine(p);
    const slow = Math.sin(run * 1.3);
    // small worlds in two depths: some pass behind the ring, some before it
    const stars = (front: boolean): void => {
      for (let i = 0; i < 4; i++) {
        const o = orbit(run, -0.32, 60 * (0.8 + 0.2 * p.spread), 0.3, 0.52, (i * TAU) / 4);
        if (o.depth > 0 === front) free(p, 'star', o.x, o.y, run * 0.8 + i, (0.5 + 0.12 * (i % 2)) * (0.85 + 0.3 * o.depth));
      }
    };
    if (!p.ghost) {
      soft(c, 0, -88, 112, '#1e0e28', 0.86);
      additive(c, () => {
        soft(c, 0, HY, 74, '#e8902c', 0.24 + 0.05 * slow);
        // slow veils of gold and rose light stand behind the ring
        for (let i = 0; i < 5; i++) {
          const s = Math.sin(run * 0.7 + i * 1.3);
          c.save();
          c.translate(-44 + i * 23 + s * 5, -128 - 6 * s);
          c.scale(0.34, 1.25);
          soft(c, 0, 0, 40, i % 2 ? '#ffc860' : '#c0508c', 0.2 + 0.09 * s);
          c.restore();
        }
      });
      stars(false);
    }
    at(p, 'haft');
    head(p, () => {
      headPart(p, 3.6);
      if (p.ghost) return;
      // stars drift through the sky inside the ring, away from him
      if (!p.still) {
        for (let i = 0; i < 9; i++) {
          const v = (run * (0.16 + 0.14 * hash(i + 9)) + hash(i * 4.1)) % 1;
          const y = (hash(i * 6.7) - 0.5) * 40;
          soft(c, -26 + v * 52 + 2, HY + y, 1.5 + 1.6 * hash(i), '#fff4d8', Math.sin(v * Math.PI));
        }
      }
    });
    // at a Perfect he dives into the ring, and out of it again
    let k = 1;
    let show = 1;
    if (age < LEAP) {
      if (age < 0.28) {
        k = 1 - 0.85 * (age / 0.28) ** 2;
        show = clamp((0.28 - age) / 0.08, 0, 1);
      } else {
        const v = clamp((age - 0.36) / 0.4, 0, 1);
        k = 0.15 + 0.85 * (1 + 2.6 * (v - 1) ** 3 + 1.6 * (v - 1) ** 2);
        show = clamp((age - 0.36) / 0.08, 0, 1);
      }
      if (!p.ghost) {
        const b = Math.sin(clamp((age - 0.12) / 0.5, 0, 1) * Math.PI);
        additive(c, () => {
          soft(c, 0, HY, 44 * b, '#ffb84a', 0.7 * b);
          soft(c, 0, HY, 18 * b, '#ffffff', 0.6 * b);
        });
        ring(c, 0, HY, 12 + 46 * clamp(age / LEAP, 0, 1), 3 * b, '#ffe4a0', b, 1);
      }
    }
    if (show > 0) {
      const base = c.globalAlpha;
      c.save();
      c.globalAlpha = base * show;
      c.translate(0, HY + 1.3 * slow);
      c.scale(k, k);
      c.rotate(0.018 * slow - 0.1 * p.down);
      c.translate(0, -HY);
      if (!p.ghost) {
        const flow = Math.sin(run * 1.1) * 0.05 - 0.14 * (1 - p.spread) - 0.25 * p.down;
        additive(c, () => swung(p, 'tail', BROW[0], BROW[1], flow * 1.7 - 0.05, 0.96, 1.04));
        swung(p, 'tail', BROW[0], BROW[1], flow, 1 + 0.02 * slow, 1);
      }
      at(p, 'stag');
      swung(p, 'antlers', BROW[0], BROW[1], 0.012 * Math.sin(run * 2.1));
      c.restore();
    }
    if (p.ghost) return;
    stars(true);
    if (!p.still) {
      // star dust runs off the antlers, down the tail
      for (let i = 0; i < 14; i++) {
        const v = (run * (0.24 + 0.1 * hash(i + 5)) + hash(i * 2.3)) % 1;
        fleck(
          c, 'drop', -2 + v * 78 * (0.7 + 0.3 * p.spread), -142 - Math.sin(v * 2.3) * 12 + v * v * 62 + (hash(i * 7.3) - 0.5) * 24,
          (0.8 + 1.1 * hash(i)) * (1 - 0.5 * v), i % 3 ? '#ffd878' : '#fffaea', Math.sin(v * Math.PI) * 0.8, i,
        );
      }
      if (age < 1.2) additive(c, () => constellation(c, age));
    }
    glints(p, [[-34, -104], [32, -110], [-46, -84], [40, -80], [0, 14]], 7, '#ffe8b0');
  },
  impact(c, seed, age, u) {
    slam(c, age, u, '#ffc04c', 78);
    const fine = mood.fine;
    if (age < 0.8) {
      const k = 1 - age / 0.8;
      const out = 1 - k ** 3;
      // hoops of light, tipped like the ring he leaps through
      for (let i = 0; i < (fine ? 3 : 2); i++) {
        c.save();
        c.rotate([-0.3, 0.42, 0][i]!);
        ring(c, 0, 0, u * (30 + (260 - i * 44) * out), u * (9 - i) * k, i === 1 ? '#ffe4a0' : '#f0a030', k * 0.9, 0.36 + i * 0.07);
        c.restore();
      }
      // comets fly out in long arcs
      const n = fine ? 7 : 4;
      const base = c.globalAlpha;
      c.lineCap = 'round';
      for (let i = 0; i < n; i++) {
        const a = -Math.PI * ((i + 0.3 + 0.4 * hash(seed + i)) / n);
        const far = u * (70 + 230 * out) * (0.75 + 0.4 * hash(i * 3.1 + seed));
        const near = far * (0.35 + 0.5 * out);
        const drop = u * 70 * age * age;
        c.globalAlpha = base * k * 0.8;
        c.strokeStyle = i % 2 ? '#ffd878' : '#f0a030';
        c.lineWidth = u * 8 * k;
        c.beginPath();
        c.moveTo(Math.cos(a) * near, Math.sin(a) * near + drop * 0.6);
        c.lineTo(Math.cos(a) * far, Math.sin(a) * far + drop);
        c.stroke();
        c.globalAlpha = base;
        soft(c, Math.cos(a) * far, Math.sin(a) * far + drop, u * 20 * k + u * 3, '#fff0c4', k);
      }
    }
    debris(c, 'cometstag', 'star', age, u, fine ? 7 : 4, 410, 1.5, 1.1, 80 + (seed % 9));
    sparks(c, age, u, 'drop', ['#ffd878', '#fffaea', '#c868a0'], fine ? 14 : 9, 440, 5, 1.0, 150, 81);
  },
} satisfies SkinModule;
