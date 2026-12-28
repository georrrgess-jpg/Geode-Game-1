import { additive, at, clamp, debris, free, head, heat, HY, mood, mote, ring, soft, swung, TRAIL, twinkle, type Ctx, type SkinModule } from './_kit';
import { allHues, aura, blaze, eighth, fissures, habit, hueOf, HUES, pulse, vein } from './_primordial';
import meta from './worldheart.meta';

/** 54 beats a minute: calm, and slower than anybody's. */
const BEAT = 60 / 54;
const bump = (t: number, from: number, long: number): number => (t < from || t > from + long ? 0 : Math.sin(((t - from) / long) * Math.PI));
/** The two knocks of a heart. */
const lubdub = (t: number): number => bump(t, 0, 0.2) + 0.55 * bump(t, 0.24, 0.22);

/** Peaks of the mountain, for the bridge of light, and windows that wake and sleep. */
const MAIN = [12, -154] as const;
const EAST = [43, -130] as const;
const WINDOWS = [[-2, -118], [22, -122], [-24, -110], [40, -112], [-34, -104], [52, -100], [10, -134], [-14, -106]] as const;

/** The shape of the wave a blow sends out: a heart, for one breath. */
function heartPath(c: Ctx, r: number): void {
  c.beginPath();
  c.moveTo(0, r * 0.92);
  c.bezierCurveTo(-r * 1.5, r * 0.05, -r * 0.95, -r * 1.05, 0, -r * 0.42);
  c.bezierCurveTo(r * 0.95, -r * 1.05, r * 1.5, r * 0.05, 0, r * 0.92);
  c.closePath();
}

export default {
  def: { id: 'worldheart', name: 'Heart of the Mountain', rarity: 'PRIMORDIAL', blurb: 'Put your ear to it.', order: 2 },
  meta,
  voice: 'stone',
  motes: 'spark',
  half: 64,
  hues: HUES,
  trail: TRAIL(['#2a0a06', '#ff4a3d', '#ff9a1f', '#ffe9a6'], 'brick', 26, 1.4, 0.34, 0.42),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 0.1 : p.t;
    const m = pulse(p);
    // a blow answers with one deep beat, and the calm ones wait for it
    const struck = m.since < 0.75 && !p.still;
    const beat = struck ? 1.9 * bump(m.since, 0, 0.42) : lubdub(((run % BEAT) + BEAT) % BEAT);
    const hue = m.k > 0.02 ? m.hue : '#ff8a1c';
    if (!p.ghost) {
      aura(p, m, 4, -88, 86);
      additive(c, () => soft(c, 4, -90, 80, hue, 0.3 + 0.1 * beat + 0.12 * m.k));
      allHues(c, 4, HY, 84, m.all, run * 1.8);
    }
    at(p, 'haft');
    vein(p, 'haftvein', m, 0.7);
    head(p, () => {
      at(p, 'head');
      heat(p, 'head');
      vein(p, 'headvein', m, 0.42);
      if (!p.ghost) additive(c, () => soft(c, 9, -74, 34 + 6 * beat, '#ff6a14', 0.5 + 0.3 * beat));
      const s = 1.16 + 0.095 * beat;
      free(p, 'heart', 2.5, HY + 7, 0, s, s * (1 - 0.02 * beat));
      if (!p.ghost) {
        additive(c, () => {
          soft(c, 11, -76, 17 + 7 * beat, m.k > 0.02 ? m.hue : '#ffd35a', 0.22 + 0.34 * beat);
        });
      }
      // the ribs give a little with every beat
      const give = 0.035 * beat;
      swung(p, 'ribl', -26, -74, -give, 1, 1, -1.2 * beat);
      swung(p, 'ribr', 40, -74, give, 1, 1, 1.2 * beat);
      if (p.ghost) return;
      WINDOWS.forEach(([x, y], i) => {
        const k = Math.max(0, Math.sin(run * 0.9 + i * 2.3));
        soft(c, x, y, 5, '#ffe2a0', 0.75 * k);
      });
    });
    if (p.ghost || p.still) return;
    // a bridge of light is built from peak to peak, held, and let go
    const t = ((run + 3) % 8.4) / 3.2;
    if (t < 1) {
      const built = clamp(t * 2.6, 0, 1);
      const base = c.globalAlpha;
      c.globalAlpha = base * clamp((1 - t) * 4, 0, 1);
      for (let i = 0; i <= 12 * built; i++) {
        const k = i / 12;
        const x = MAIN[0] + (EAST[0] - MAIN[0]) * k;
        const y = MAIN[1] + (EAST[1] - MAIN[1]) * k + 7 * Math.sin(k * Math.PI);
        mote(c, x, y, 1.15, m.k > 0.02 ? m.hue : '#ffcf5a', 0.95);
      }
      c.globalAlpha = base;
    }
    // now and then a stone lets go and hops down the slope
    const roll = ((run + 6.5) % 7.3) / 1.5;
    if (roll < 1) {
      const hop = Math.abs(Math.sin(roll * Math.PI * 3)) * 6 * (1 - roll);
      free(p, 'stone', 48 + 24 * roll, -112 + 62 * roll * roll - hop, roll * 9, 0.62 * clamp((1 - roll) * 6, 0, 1));
    }
    twinkle(c, MAIN[0], MAIN[1] + 1, 5 + 9 * habit(p, 6.2, 1.2, 2), '#ffe9a6', 0.3 + 0.7 * habit(p, 6.2, 1.2, 2), 0);
  },
  impact(c, seed, age, u) {
    const all = eighth();
    const hue = hueOf(seed);
    fissures(c, seed + 3, age, u * 1.08, hue, all, mood.fine ? 0.85 : 0.6);
    blaze(c, age, u, hue);
    const t = age - 0.12;
    if (t < 0) return;
    // one deep beat: two waves in the shape of what sent them
    const base = c.globalAlpha;
    c.lineJoin = 'round';
    for (let i = 0; i < 2; i++) {
      const w = (t - i * 0.17) / 0.62;
      if (w <= 0 || w >= 1) continue;
      const r = u * (26 + (i ? 96 : 150) * (1 - (1 - w) ** 3));
      heartPath(c, r);
      c.globalAlpha = base * (1 - w) * 0.45;
      c.lineWidth = u * 18 * (1 - w);
      c.strokeStyle = i ? '#ffb42e' : hue;
      c.stroke();
      c.globalAlpha = base * (1 - w);
      c.lineWidth = u * 5.5 * (1 - w * 0.6);
      c.strokeStyle = i ? hue : '#fff3d0';
      c.stroke();
    }
    c.globalAlpha = base;
    // the light runs on along the edge of the bench
    if (t < 0.6) {
      const k = t / 0.6;
      ring(c, 0, u * 46, u * (40 + 250 * (1 - (1 - k) ** 2)), u * 6 * (1 - k), hue, 1 - k, 0.14);
    }
    allHues(c, 0, 0, u * (60 + 190 * Math.min(1, t * 1.6)), all ? clamp((0.9 - t) / 0.4, 0, 1) : 0, t * 2);
    debris(c, 'worldheart', 'stone', t, u, mood.fine ? 12 : 8, 420, 1.5, 0.8, seed);
  },
} satisfies SkinModule;
