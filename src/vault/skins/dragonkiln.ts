import {
  additive, at, clamp, drift, fleck, glints, hash, head, headPart, heat, rays, ring, slam, soft, sparks, swung, TRAIL,
  type SkinModule,
} from './_kit';
import meta from './dragonkiln.meta';

const HEARTH = [-4.8, -61] as const;

const SNOUT = [-45, -119] as const;

export default {
  def: { id: 'dragonkiln', name: 'Dragon Kiln', rarity: 'LEGENDARY', blurb: 'A sleepy clay dragon keeps the fire.', order: 20 },
  meta,
  voice: 'beast',
  motes: 'spark',
  half: 66,
  trail: TRAIL(['#04505e', '#10bca6', '#ffb42a', '#fff6c8'], 'flame', 30, 1.32, 0.26, 0.42),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 0.6 : p.t;
    const breath = Math.sin(run * 1.5);
    const flicker = 0.8 + 0.12 * Math.sin(run * 11) + 0.08 * Math.sin(run * 23 + 1);
    // every few seconds he huffs a little flame down his nose
    const huff = p.still ? 0 : clamp(((run % 5.2) - 3.6) / 1.1, 0, 1);
    const puffing = huff > 0 && huff < 1 ? Math.sin(huff * Math.PI) : 0;
    if (!p.ghost) {
      soft(c, 4, -86, 112, '#06505c', 0.5);
      additive(c, () => soft(c, -2, -70, 88, '#ff8a20', 0.22 + 0.08 * flicker));
      // he smokes a little at the nose, like any banked fire
      if (!p.still) {
        for (let i = 0; i < 4; i++) {
          const u = (run * 0.34 + i / 4) % 1;
          soft(c, SNOUT[0] + 2 - u * 9 + Math.sin(u * 6 + i) * 3, SNOUT[1] - 3 - u * 30, 2.5 + u * 8, '#eef6f6', Math.sin(u * Math.PI) * 0.5);
        }
      }
    }
    at(p, 'haft');
    head(p, () => {
      headPart(p, 3.2);
      if (!p.ghost) {
        additive(c, () => {
          soft(c, HEARTH[0], HEARTH[1], 21 * flicker, '#ff7a14', 0.55 + p.flash * 0.4);
          soft(c, HEARTH[0], HEARTH[1] + 3, 10, '#ffe88a', 0.5 * flicker);
          if (p.still) return;
          for (let i = 0; i < 7; i++) {
            const u = (run * (0.7 + 0.4 * hash(i + 70)) + hash(i * 3.3)) % 1;
            fleck(c, 'flame', HEARTH[0] + (hash(i * 6.1) - 0.5) * 13 + Math.sin(u * 8 + i) * 2, HEARTH[1] + 7 - u * 27, 1.5 + hash(i), '#ff8a14', 1 - u, i);
          }
        });
      }
      // the head rises and sinks with his breath, and tips back for the huff
      c.save();
      c.translate(-10, -119 + breath * 1.1);
      c.rotate(breath * 0.022 + puffing * 0.1 - p.flash * 0.1);
      c.translate(10, 119);
      at(p, 'face');
      heat(p, 'face');
      // a long, slow blink; the lids come down from the brow. A blow makes him squeeze them shut
      const b = run % 3.7;
      const shut = p.still ? 0 : Math.max(clamp(p.flash * 1.6, 0, 1), b < 0.34 ? Math.sin((b / 0.34) * Math.PI) : 0);
      if (shut > 0.06 && !p.ghost) {
        const top = p.meta.parts.lids?.[1] ?? -126;
        swung(p, 'lids', 0, top, 0, 1, Math.min(1, shut * 1.25));
      }
      c.restore();
    });
    if (p.ghost) return;
    if (puffing > 0) {
      additive(c, () => {
        for (let i = 0; i < 9; i++) {
          const u = clamp(huff * 1.7 - i * 0.075, 0, 1);
          if (u <= 0 || u >= 1) continue;
          fleck(
            c, 'flame', SNOUT[0] - u * 40, SNOUT[1] - u * 7 + Math.sin(i * 2.4) * u * 6,
            (2 + 5 * u) * (1 - u * 0.35), i % 3 ? '#ff8a14' : '#ff5208', 1 - u * 0.8, i,
          );
        }
        soft(c, SNOUT[0], SNOUT[1], 12, '#ffd060', puffing * 0.6);
      });
    }
    additive(c, () => soft(c, 14.5, -11, 14, '#ffc030', 0.3 + 0.16 * Math.sin(run * 7)));
    drift(p, 8, 0, -90, 100, 60, 44, 0.3, '#ffb030', 1.4, 64);
    glints(p, [[-46, -88], [12, -104], [40, -64], [-33, -150], [50, -148]], 7, '#a8fff0');
  },
  impact(c, _seed, age, u) {
    slam(c, age, u, '#ff9a20', 132);
    if (age < 0.75) {
      const k = 1 - age / 0.75;
      additive(c, () => {
        // his breath runs on past the blow, the way the head was travelling: a red coat, a
        // yellow heart, kept thin enough that the stone breaking under it still shows
        for (let i = 0; i < 18; i++) {
          const t = age * 2.1 - i * 0.034;
          if (t <= 0 || t >= 1) continue;
          const far = 1 - (1 - t) ** 2;
          const w = (hash(i * 4.7) - 0.5) * 2;
          const x = u * (50 - 235 * far);
          const y = u * (-50 + 66 * Math.min(1, far * 1.8) + w * 40 * far - 34 * t * t);
          const r = u * (9 + 22 * Math.sin(t * Math.PI) * (0.7 + 0.5 * hash(i)));
          soft(c, x, y, r * 1.5, i % 3 ? '#ff4a08' : '#d81c04', 0.5 * (1 - t));
          soft(c, x + r * 0.2, y, r * 0.8, '#ffb42a', 0.85 * (1 - t) ** 1.4);
        }
        rays(c, 0, 0, u * 16, u * (70 + 230 * age), 12, '#ff9a20', k * 0.8, age * 1.2);
      });
      ring(c, 0, u * 12, u * (30 + 290 * age), u * 7 * k, '#ffc040', k, 0.42);
      ring(c, 0, u * 12, u * (16 + 200 * age), u * 5 * k, '#20d8c0', k, 0.42);
    }
    sparks(c, age, u, 'brick', ['#fdfcf6', '#e4ecec', '#fbf4e0', '#19a8a0'], 17, 350, 7.4, 1.1, 700, 65);
    additive(c, () => sparks(c, age, u, 'flame', ['#ff7a10', '#ffc030'], 20, 330, 3.4, 0.85, 220, 66));
  },
} satisfies SkinModule;
