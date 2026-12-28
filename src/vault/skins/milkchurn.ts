import { at, clamp, hash, head, headPart, mood, ring, scatter, swung, TAU, type Ctx, type Paint, type SkinModule } from './_kit';
import meta from './milkchurn.meta';

/** A drop of milk: white is a colour here, not a light. */
function drop(c: Ctx, x: number, y: number, r: number, long = 1): void {
  if (!(r > 0.3)) return;
  c.fillStyle = '#b7a58f';
  c.beginPath();
  c.ellipse(x, y, r * 1.12, r * 1.12 * long, 0, 0, TAU);
  c.fill();
  c.fillStyle = '#fbf4e4';
  c.beginPath();
  c.ellipse(x - r * 0.08, y - r * 0.1, r * 0.9, r * 0.9 * long, 0, 0, TAU);
  c.fill();
}

/** Seconds since it was last struck; in a menu it pretends now and then. */
const struck = (p: Paint): number => (p.still ? 99 : p.menu ? (p.t + 2) % 5 : mood.since);

export default {
  def: { id: 'milkchurn', name: 'Milk Churn', rarity: 'COMMON', blurb: 'Fresh this morning.' },
  meta,
  voice: 'metal',
  motes: 'bubble',
  draw(p) {
    const c = p.ctx;
    const age = struck(p);
    at(p, 'haft');
    head(p, () => {
      headPart(p, 6);
      // the lid hops twice, the second time lower, and lands askew before it settles
      const hop = age < 0.36 ? 15 * Math.sin((age / 0.36) * Math.PI) : age < 0.58 ? 4.5 * Math.sin(((age - 0.36) / 0.22) * Math.PI) : 0;
      const tip = age < 0.58 ? 0.2 * Math.sin((age / 0.58) * TAU) : 0;
      if (hop > 6 && !p.ghost) for (let i = 0; i < 3; i++) drop(c, -6 + i * 8, -124 - hop * (0.5 + 0.35 * hash(i)), 1.6 + i * 0.4);
      swung(p, 'lid', 4, -126, tip, 1, 1, 0, -hop);
    });
    // one last drop falls from the longest run
    const u = (age - 0.55) / 0.9;
    if (!p.ghost && u > 0 && u < 1) {
      const swell = clamp(u / 0.4, 0, 1);
      const fall = u < 0.45 ? 0 : ((u - 0.45) / 0.55) ** 2 * 74;
      c.save();
      c.globalAlpha *= clamp((1 - u) / 0.12, 0, 1);
      drop(c, DRIP[0], DRIP[1] + fall, 2.7 * swell, 1.2);
      c.restore();
    }
  },
  impact(c, seed, age, u) {
    if (age < 0.4) {
      const k = 1 - age / 0.4;
      ring(c, 0, u * 10, u * (18 + 70 * (1 - k ** 3)), u * 4 * k, '#e9dcc6', k, 0.36);
    }
    if (age < 0.5) {
      // the crown a splash makes: it stands up, opens, lets go of its beads and sinks back
      const h = Math.sin(Math.min(1, age / 0.5) * Math.PI);
      const r = u * (26 + 46 * (age / 0.5));
      const px = (i: number): number => Math.cos(Math.PI + (i / 14) * Math.PI) * r * (i % 2 ? 1.16 : 0.96);
      const py = (i: number): number => u * 12 - u * h * (i % 2 ? 40 + 22 * hash(seed + i * 3.7) : 11) + Math.sin(Math.PI + (i / 14) * Math.PI) * r * 0.12;
      const base = c.globalAlpha;
      c.globalAlpha = base * clamp((0.5 - age) / 0.14, 0, 1);
      c.beginPath();
      c.moveTo(px(0), py(0));
      // through the middles of the steps, so every tongue is round
      for (let i = 1; i < 14; i++) c.quadraticCurveTo(px(i), py(i), (px(i) + px(i + 1)) / 2, (py(i) + py(i + 1)) / 2);
      c.lineTo(px(14), py(14));
      c.quadraticCurveTo(0, u * 34, px(0), py(0));
      c.closePath();
      c.fillStyle = '#f6ecd8';
      c.fill();
      c.strokeStyle = '#9c8468';
      c.lineWidth = u * 2.2;
      c.lineJoin = 'round';
      c.stroke();
      for (let i = 1; i < 14; i += 2) drop(c, px(i) * 1.04, py(i) + u * h * 9, u * 5.4 * h);
      c.globalAlpha = base;
    }
    scatter(0, 0, age, 0.95, 12, u * 330, u * 760, seed + 105, (x, y, k, i) => drop(c, x, y, u * (3 + 4 * hash(i * 2.7)) * (0.35 + 0.65 * k), 1.15));
  },
} satisfies SkinModule;

/** The lower end of the longest run of milk. */
const DRIP = [18, -85] as const;
