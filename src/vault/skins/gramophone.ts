import { at, clamp, debris, free, head, headPart, heat, mood, ring, slam, soft, sparks, swung, TAU, TRAIL, tuck, type Ctx, type SkinModule } from './_kit';
import meta from './gramophone.meta';

/** The disc, the throat of the horn, its mouth and the winding shaft, where art/skins7b.py puts them. */
const DISC = [-3.8, -100.4] as const;
const THROAT = [21.6, -99.5] as const;
const MOUTH = [-3, -131] as const;
const SHAFT = [41.1, -78] as const;

/** Five lines of music rolling out over the bench. */
function staff(c: Ctx, age: number, u: number): void {
  if (age > 0.8) return;
  const k = 1 - age / 0.8;
  const run = 1 - k ** 3;
  const base = c.globalAlpha;
  c.globalAlpha = base * Math.min(1, k * 1.6) * 0.8;
  c.strokeStyle = '#ffd060';
  c.lineWidth = Math.max(0.7, u * 1.8);
  for (let i = 0; i < 5; i++) {
    c.beginPath();
    for (let j = 0; j <= 18; j++) {
      const v = (j / 18) * 2 - 1;
      const x = v * u * 185 * run;
      const y = u * (-34 + (i - 2) * 7.5 * (1 - 0.5 * Math.abs(v))) + Math.sin(v * 4.2 + age * 9) * u * 13;
      if (j) c.lineTo(x, y);
      else c.moveTo(x, y);
    }
    c.stroke();
  }
  c.globalAlpha = base;
}

export default {
  def: { id: 'gramophone', name: 'Parlour Horn', rarity: 'RARE', blurb: 'Requests are ignored.' },
  meta,
  voice: 'metal',
  motes: 'spark',
  trail: TRAIL(['#a8620c', '#ffc53f', '#fff0b4'], 'drop', 9),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 0 : p.t;
    tuck(p, 4);
    const loud = p.still || p.menu ? 0 : Math.exp(-mood.since * 2.6) * 2.2 + p.flash;
    // a waltz: one strong beat, two light ones
    const b = (run * 2.2) % 3;
    const beat = Math.exp(-(b % 1) * 5) * (b < 1 ? 1 : 0.45);
    if (!p.ghost) soft(c, 0, -96, 78, '#ffb030', 0.26 + 0.05 * beat);
    at(p, 'haft');
    head(p, () => {
      swung(p, 'crank', SHAFT[0], SHAFT[1], 0, 1, Math.cos(run * 1.6)); // seen from the front, a crank only goes up and down
      headPart(p, 4.4);
      c.save();
      c.translate(DISC[0], DISC[1]);
      c.transform(0.94, 0, 0.327, 0.292, 0, 0); // lying on the platter
      free(p, 'disc', 0, 0, run * 3.1 + loud * 0.4);
      c.restore();
      const quiver = Math.sin(run * 46) * (0.004 * beat + 0.02 * Math.min(1, loud));
      const swell = 1 + 0.014 * beat + 0.045 * Math.min(1, loud);
      swung(p, 'horn', THROAT[0], THROAT[1], quiver, swell, swell);
      heat(p, 'horn');
    });
    if (p.ghost || p.still) return;
    // one bar at a time, whether anybody listens or not
    const base = c.globalAlpha;
    for (let i = 0; i < 2; i++) {
      const v = (run * 0.3 + i * 0.5) % 1;
      c.globalAlpha = base * Math.sin(v * Math.PI) * 0.95;
      free(p, 'note', MOUTH[0] - 12 - v * 26, MOUTH[1] - v * 22 + Math.sin(v * TAU + i * 2) * 5, Math.sin(v * 7 + i) * 0.3, 0.26 + 0.12 * v);
    }
    c.globalAlpha = base;
  },
  impact(c, seed, age, u) {
    const fine = mood.fine;
    slam(c, age, u, '#ffd060', fine ? 106 : 88);
    for (let i = 0; i < 3; i++) {
      const t = age - i * 0.12;
      if (!(t > 0 && t < 0.6)) continue;
      const k = clamp(1 - t / 0.6, 0, 1);
      ring(c, 0, u * 6, u * (20 + 260 * t), u * 6 * k, i % 2 ? '#d88a20' : '#ffc53f', k * 0.8, 0.5);
    }
    if (fine) staff(c, age, u);
    debris(c, 'gramophone', 'note', age, u, fine ? 12 : 8, 350, 0.68, 1.1, seed + 161);
    sparks(c, age, u, 'drop', ['#ffc53f', '#fff0b4'], 6, 280, 2.2, 0.6, 420, seed + 162);
  },
} satisfies SkinModule;
