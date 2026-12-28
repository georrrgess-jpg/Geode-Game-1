import { body, fleck, hash, puffs, ring, scatter, slam, type SkinModule } from './_kit';
import meta from './rubberduck.meta';

/** Seconds on the stage clock of the last blow it took, so it can settle. */
let jolted = -9;

export default {
  def: { id: 'rubberduck', name: 'Rubber Duck', rarity: 'COMMON', blurb: 'Squeaks on every hit.', order: 21 },
  meta,
  voice: 'beast',
  motes: 'bubble',
  draw(p) {
    const c = p.ctx;
    if (p.flash > 0.5 && !p.ghost) jolted = p.t;
    let age = p.t - jolted;
    let power = 1;
    if (!(age >= 0 && age < 1.6)) {
      age = p.t % 4.2; // on the bench it only gives a small wobble now and then
      power = 0.3;
    }
    // soft rubber: squeezed flat by the blow, then it rings like a jelly
    const k = p.still ? 0 : power * 0.17 * Math.exp(-age * 3.6) * Math.cos(age * 21);
    c.save();
    c.translate(0, -24);
    c.rotate(k * 0.35);
    c.scale(1 + k, 1 - k * 0.8);
    c.translate(0, 24);
    body(p);
    c.restore();
    // a soap bubble lets go of the suds
    if (p.still || p.ghost) return;
    for (let i = 0; i < 3; i++) {
      const u = (p.t * 0.3 + i / 3) % 1;
      fleck(c, 'bubble', 16 + i * 5 + Math.sin(u * 7 + i * 2) * 5, -36 - u * 44, 1.6 + i * 0.7, '#a8e8ff', Math.sin(u * Math.PI), i);
    }
  },
  impact(c, _seed, age, u) {
    slam(c, age, u, '#fff07a', 72);
    // the squeak: quick thin rings, one after another
    for (let i = 0; i < 3; i++) {
      const t = age - i * 0.09;
      if (t > 0 && t < 0.4) ring(c, 0, 0, u * (34 + 210 * t), u * 5 * (1 - t / 0.4), i % 2 ? '#5cc8ff' : '#ffe20a', 1 - t / 0.4, 0.62);
    }
    puffs(c, age, 0.55, u, 7, '#ffffff', 62, 64);
    scatter(0, 0, age, 1.12, 17, 330 * u, -30 * u, 65, (x, y, k, i) => {
      fleck(c, 'bubble', x + Math.sin(age * 6 + i) * 4 * u, y, u * (4 + 8 * hash(i + 65)), i % 3 ? '#a8e8ff' : '#ffc0ea', k, i);
    });
  },
} satisfies SkinModule;
