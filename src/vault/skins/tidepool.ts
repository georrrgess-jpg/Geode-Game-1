import { flash, settle, shock, sinceBlow, wasFine } from './_beats';
import {
  additive, at, clamp, debris, drift, free, glints, head, headPart, mote, puffs, soft, sparks, TAU, TRAIL, tuck, type SkinModule,
} from './_kit';
import meta from './tidepool.meta';

/** The anemones along the ridge: place, size, lean. */
const TUFTS = [[-31, -107, 0.92, -0.2], [-21, -109, 0.66, 0.02], [32, -105, 0.72, 0.22]] as const;
/** How long the crab stays under the ridge after a blow. */
const HIDE = 0.9;

export default {
  def: { id: 'tidepool', name: 'Tide Pool', rarity: 'RARE', blurb: 'Somebody lives in there.' },
  meta,
  voice: 'stone',
  motes: 'bubble',
  trail: TRAIL(['#0a6aa0', '#18c8d8', '#a8fff0', '#ffffff'], 'drop', 18, 1.2, 0.2, 0.46),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 0 : p.t;
    const since = sinceBlow(p);
    tuck(p, 4);
    if (!p.ghost) soft(c, 0, -82, 84, '#38e0e0', 0.2 + 0.05 * Math.sin(run * 1.4));
    at(p, 'haft');
    head(p, () => {
      if (!p.ghost) {
        // the crab walks the ridge sideways, ducks at a blow and comes up slowly, eyes first
        const down = p.still ? 0 : Math.max(clamp(p.down * 2, 0, 1), since < HIDE ? 1 : 1 - settle(since - HIDE, 0.7));
        const walk = Math.sin(run * 0.55);
        const step = Math.abs(Math.sin(run * 5)) * Math.abs(Math.cos(run * 0.55));
        const cheer = wasFine(p) && since > HIDE && since < HIDE + 1.2 ? Math.abs(Math.sin((since - HIDE) * 10)) * 4 : 0;
        free(p, 'crab', 9 + walk * 9, -108 + down * 25 - step * 1.4 - cheer, Math.sin(run * 5) * 0.04 * Math.cos(run * 0.55), 0.86);
        TUFTS.forEach(([x, y, size, lean], i) => {
          // arms close at a blow, then open into the current again
          const shut = since < 1.4 ? 1 - settle(since, 1.4) : 0;
          const sway = Math.sin(run * 1.5 + i * 1.3) * 0.13;
          free(p, 'anemone', x, y + shut * 3, lean + sway, size * (1 - 0.42 * shut), size * (1 + 0.05 * Math.sin(run * 1.5 + i)));
        });
      }
      headPart(p, 3.6);
      if (p.ghost) return;
      additive(c, () => {
        // light nets wander over the water
        for (let i = 0; i < 4; i++) {
          const a = run * 0.8 + (i * TAU) / 4;
          soft(c, -3 + Math.cos(a) * 13, -80 + Math.sin(a * 1.7) * 6, 8, '#c8fff4', 0.2 + 0.14 * Math.sin(run * 2.1 + i * 2));
        }
        if (since < 0.6) soft(c, -3, -80, 26, '#a8fff0', (1 - since / 0.6) * 0.7);
      });
      free(p, 'starfish', 25, -84, 0.12 + 0.1 * Math.sin(run * 0.7), 0.74 * (1 + 0.03 * Math.sin(run * 1.9)));
    });
    if (p.ghost) return;
    if (!p.still) {
      // bubbles rise out of the pool, wobble and are gone
      for (let i = 0; i < 6; i++) {
        const u = (run * 0.24 + i / 6) % 1;
        const a = Math.sin(u * Math.PI);
        mote(c, -12 + i * 5 + Math.sin(u * 9 + i) * 3, -84 - u * 58, 1 + (i % 3) * 0.5, '#8cf4ff', a * 0.9);
      }
    }
    drift(p, 5, 0, -50, 90, 20, -26, 0.4, '#8ce8ff', 1.1, 71);
    glints(p, [[-46, -96], [-18, -86], [16, -76], [38, -92]], 6, '#d8fffa');
  },
  impact(c, seed, age, u) {
    flash(c, age, u, '#8cfff0');
    shock(c, age, u, 0.6, 20, 215, 8, '#18c8d8');
    shock(c, age - 0.1, u, 0.6, 16, 170, 5, '#e8ffff');
    puffs(c, age, 0.6, u, 6, '#c8fbff', 96, seed + 11);
    // a crown of water stands up and falls apart
    if (age < 0.7) {
      const k = 1 - age / 0.7;
      const up = Math.sin(Math.min(1, age / 0.62) * Math.PI);
      for (let i = 0; i < 11; i++) {
        const a = -Math.PI * ((i + 0.5) / 11);
        const d = u * (40 + 96 * (1 - k * k));
        for (let n = 0; n < 4; n++) {
          const h = n / 4;
          soft(c, Math.cos(a) * d * (1 + h * 0.3), Math.sin(a) * d * 0.32 - up * u * 100 * h * (0.6 + 0.4 * Math.sin(a) ** 2), u * (15 - n * 2.6), n > 2 ? '#ffffff' : '#3cd8ea', k * 0.85);
        }
      }
    }
    sparks(c, age, u, 'drop', ['#18b8d8', '#8cf4ff', '#ffffff'], 20, 360, 6, 0.95, 620, seed + 12);
    debris(c, 'tidepool', 'starfish', age, u, 4, 300, 0.7, 1.05, seed + 13);
  },
} satisfies SkinModule;
