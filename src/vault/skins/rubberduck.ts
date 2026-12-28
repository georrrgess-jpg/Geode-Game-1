import { body, fleck, hash, puffs, ring, scatter, slam, type SkinModule } from './_kit';
import meta from './rubberduck.meta';

/** Seconds on the stage clock of the last blow it took, so it can settle. */
let jolted = -9;

export default {
  def: { id: 'rubberduck', name: 'Lacquer Duck', rarity: 'COMMON', blurb: 'Squeaks on every hit.', order: 21 },
  meta,
  voice: 'beast',
  motes: 'spark',
  draw(p) {
    const c = p.ctx;
    if (p.flash > 0.5 && !p.ghost) jolted = p.t;
    let age = p.t - jolted;
    let power = 1;
    if (!(age >= 0 && age < 1.6)) {
      age = p.t % 4.2; // on the bench it only gives a small wobble now and then
      power = 0.3;
    }
    // carved wood hardly gives: it rocks on its perch after the blow, like a decoy on water
    const k = p.still ? 0 : power * 0.17 * Math.exp(-age * 3.6) * Math.cos(age * 21);
    c.save();
    c.translate(0, -24);
    c.rotate(k * 0.55);
    c.scale(1 + k * 0.3, 1 - k * 0.24);
    c.translate(0, 24);
    body(p);
    c.restore();
  },
  impact(c, _seed, age, u) {
    slam(c, age, u, '#f6cf72', 72);
    // the squeak: quick thin rings, one after another
    for (let i = 0; i < 3; i++) {
      const t = age - i * 0.09;
      if (t > 0 && t < 0.4) ring(c, 0, 0, u * (34 + 210 * t), u * 5 * (1 - t / 0.4), i % 2 ? '#f5a04a' : '#f6c650', 1 - t / 0.4, 0.62);
    }
    puffs(c, age, 0.55, u, 7, '#f6e6c4', 62, 64);
    // curls of lacquered wood, as from a carver's knife
    scatter(0, 0, age, 1.12, 17, 330 * u, -30 * u, 65, (x, y, k, i) => {
      fleck(c, 'petal', x + Math.sin(age * 6 + i) * 4 * u, y, u * (2.5 + 4 * hash(i + 65)), i % 3 ? '#ebac2e' : '#e4660a', k, i);
    });
  },
} satisfies SkinModule;
