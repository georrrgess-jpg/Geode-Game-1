import { additive, at, clamp, debris, free, hash, head, headPart, mood, puffs, ring, slam, soft, sparks, TAU, TRAIL, type SkinModule } from './_kit';
import { ringing, whirl } from './_ringing';
import meta from './snowglobe.meta';

// the ball of glass
const X = 0;
const Y = -112.5;
const R = 26;
const FLAKES = 30;

export default {
  def: { id: 'snowglobe', name: 'Winter Globe', rarity: 'RARE', blurb: 'Shake well.' },
  meta,
  voice: 'wood',
  motes: 'snow',
  trail: TRAIL(['#2f6fc0', '#bfe0ff', '#ffffff'], 'snow', 10, 1.14, 0.15, 0.55),
  draw(p) {
    const c = p.ctx;
    const t = p.t;
    if (!p.ghost) soft(c, X, Y, 52, '#4f9cf0', 0.3);
    // sleigh bells hang from the mallet and are late to every move
    for (let i = 0; i < 2; i++) {
      const swing = Math.sin(t * 1.7 + i * 1.3) * 0.09 + p.down * 0.9 + (p.still ? 0 : ringing(15, 2.6, i * 0.7) * 0.7);
      free(p, 'bell', i ? 25 : -26, i ? -59 : -61, swing + (i ? -0.1 : 0.1), 0.95);
    }
    at(p, 'haft');
    head(p, () => {
      headPart(p, 5);
      if (p.ghost) return;
      const shaken = p.still ? 0 : Math.exp(-mood.since * 0.9);
      // lamp light, a little brighter when somebody knocks
      additive(c, () => soft(c, -3, -103, 13 + 4 * shaken, '#ff9a30', 0.42 + 0.06 * Math.sin(t * 7) + 0.3 * shaken));
      c.save();
      c.beginPath();
      c.arc(X, Y, R, 0, TAU);
      c.clip();
      c.fillStyle = '#ffffff';
      c.beginPath();
      for (let i = 0; i < FLAKES; i++) {
        const far = hash(i * 7.7);
        const u = (t * (0.05 + 0.05 * far) + hash(i * 3.3)) % 1;
        let x = (hash(i * 5.1) - 0.5) * 2 * R + Math.sin(t * 0.8 + i) * 2.5;
        let y = -R + u * R * 1.72;
        if (!p.still && mood.since < 6) {
          // each flake runs whole circles, so the storm starts and ends where the snow was
          const a = whirl(i % 3 ? 2 : 3, 0.8 + 0.4 * far);
          const cs = Math.cos(a);
          const sn = Math.sin(a);
          const k = 1 - 0.25 * shaken;
          [x, y] = [(x * cs - y * sn) * k, (x * sn + y * cs) * k];
        }
        const r = 0.7 + far * 1.05;
        c.moveTo(X + x + r, Y + y);
        c.arc(X + x, Y + y, r, 0, TAU);
      }
      c.globalAlpha *= 0.92;
      c.fill();
      c.restore();
      at(p, 'glass');
    });
  },
  impact(c, seed, age, u) {
    slam(c, age, u, '#bfe0ff', 86);
    // 24 sprites at most at a Perfect: slam 2, ring 1, puffs 6, bells 4, snow 11
    puffs(c, age, 0.6, u, 6, '#eaf4ff', 66, seed);
    if (age < 0.8) {
      const k = clamp(age / 0.8, 0, 1);
      ring(c, 0, u * 12, u * (30 + 130 * (1 - (1 - k) ** 2)), u * 4 * (1 - k), '#d8ecff', 1 - k, 0.42);
    }
    debris(c, 'snowglobe', 'bell', age, u, mood.fine ? 4 : 3, 310, 1.15, 0.95, seed + 3);
    sparks(c, age, u, 'snow', ['#8cc4ff', '#ffffff'], mood.fine ? 11 : 9, 300, 7.5, 1.1, 150, seed + 9);
  },
} satisfies SkinModule;
