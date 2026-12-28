import { additive, at, body, clamp, debris, head, mood, puffs, slam, soft, type SkinModule } from './_kit';
import meta from './logcabin.meta';

const CHIMNEY = [22.3, -153] as const;
const WINDOW = [21.1, -74.5] as const;

/** Somebody is at home: the lamp goes out now and then, and at every blow. 0..1 */
function lamp(t: number, since: number): number {
  const u = t % 11;
  const dark = u > 8.6 && u < 10.2 ? clamp(Math.min((u - 8.6) * 12, (10.2 - u) * 6), 0, 1) : 0;
  // knocked out by the blow, it flickers twice before it burns again
  const struck = since < 0.75 ? (since > 0.4 && since < 0.48) || since > 0.62 ? 0.35 : 1 : 0;
  return 1 - Math.max(dark, struck);
}

export default {
  def: { id: 'logcabin', name: 'Little Cabin', rarity: 'COMMON', blurb: 'Smoke means supper.' },
  meta,
  voice: 'wood',
  motes: 'leaf',
  draw(p) {
    const c = p.ctx;
    body(p);
    if (p.ghost) return;
    const lit = p.still ? 1 : lamp(p.t, p.menu ? 99 : mood.since);
    if (lit > 0.02) {
      const base = c.globalAlpha;
      c.globalAlpha = base * lit;
      head(p, () => at(p, 'lit'));
      c.globalAlpha = base;
      additive(c, () => soft(c, WINDOW[0], WINDOW[1], 25, '#ff9a28', lit * (0.34 + 0.05 * Math.sin(p.t * 7))));
    }
    if (p.still) return;
    // supper is on: smoke curls out of the chimney, thicker when the lamp is lit
    for (let i = 0; i < 5; i++) {
      const u = (p.t * 0.34 + i / 5) % 1;
      soft(
        c, CHIMNEY[0] + Math.sin(u * 5.5 + p.t * 0.6) * 5 * u + u * 7, CHIMNEY[1] - u * 26, 3.4 + u * 8, '#fff2e0',
        Math.sin(Math.min(1, u * 1.15) * Math.PI) * 0.5,
      );
    }
  },
  impact(c, seed, age, u) {
    slam(c, age, u, '#ffcf8a', 70);
    puffs(c, age, 0.6, u, mood.fine ? 5 : 7, '#f0d4a8', 58, seed);
    debris(c, 'logcabin', 'shingle', age, u, mood.fine ? 10 : 7, 310, 1.7, 0.95, seed + 5);
    if (age < 1.1) {
      // one curl of smoke unrolls above the blow
      for (let i = 0; i < 9; i++) {
        const t = age * 1.5 - i * 0.07;
        if (t <= 0) continue;
        const w = 4.4 * Math.min(1, t);
        const r = u * (6 + 22 * t);
        soft(c, Math.sin(w + 0.4) * r, -u * (18 + 74 * Math.min(1.1, t)) + Math.cos(w) * r * 0.5, u * (9 + 9 * t), '#fff4e4', clamp((1.1 - age) * 1.4, 0, 1) * 0.85);
      }
    }
  },
} satisfies SkinModule;
