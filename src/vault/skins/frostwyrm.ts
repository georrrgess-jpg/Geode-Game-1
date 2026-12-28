import {
  additive, at, clamp, debris, drift, fleck, glints, hash, head, headPart, heat, mood, pic, soft, swung, TAU, TRAIL,
  type SkinModule,
} from './_kit';
import { blow, gild } from './_lane5';
import meta from './frostwyrm.meta';

const MOUTH = [-41, -117] as const;
const EYE = [-20, -128.6] as const;
/** Seconds between two breaths, and how long one lasts. */
const BREATH = 5.4;
const BLOWS = 1.5;

export default {
  def: { id: 'frostwyrm', name: 'Frost Wyrm', rarity: 'LEGENDARY', blurb: 'Cold hands, older heart.', order: 30 },
  meta,
  voice: 'beast',
  motes: 'snow',
  half: 78,
  trail: TRAIL(['#0a3cc0', '#2c9cf8', '#a8ecff', '#ffffff'], 'snow', 28, 1.32, 0.27, 0.42),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 0 : p.t;
    const slow = Math.sin(run * 1.25);
    // the wings fold for the swing and are thrown open by a Perfect
    const proud = p.menu || p.still || !mood.fine ? 0 : clamp(1.3 - mood.since, 0, 1) * clamp(mood.since * 7, 0, 1);
    const fold = clamp(p.down * 1.5, 0, 1) * (1 - proud);
    const open = (0.74 + 0.26 * p.spread) * (1 - 0.34 * fold + 0.05 * proud);
    const lift = 0.035 * slow + 0.3 * fold - 0.07 * proud;
    if (!p.ghost) {
      soft(c, 4, -88, 104, '#072a80', 0.45);
      additive(c, () => soft(c, 14, -104, 76, '#2c9cff', 0.2 + 0.05 * slow));
    }
    swung(p, 'wing2', 6, -101, -0.42 + lift * 1.3, 0.86 * open, 0.86);
    swung(p, 'wing', 6, -101, lift, open, 1 + 0.02 * slow);
    swung(p, 'tail', 9, -3, 0.1 * Math.sin(run * 1.5) + 0.05 * Math.sin(run * 3.1) - 0.35 * fold);
    at(p, 'haft');
    const u = p.still ? 2 : (run % BREATH) / BLOWS;
    const breathing = u < 1 ? Math.sin(u * Math.PI) : 0;
    head(p, () => {
      headPart(p, 3.6);
      // he sways on his neck, and leans into every breath
      const nod = 0.03 * Math.sin(run * 1.25 + 0.7) - 0.07 * breathing + 0.12 * p.flash;
      swung(p, 'face', -12, -118, nod, 1, 1, -1.6 * breathing, 0.9 * slow);
      if (p.flash > 0.02) heat(p, 'face');
    });
    if (p.ghost) return;
    additive(c, () => {
      soft(c, EYE[0], EYE[1] + slow * 0.9, 9, '#ffb01c', 0.34 + 0.1 * Math.sin(run * 2.2) + 0.4 * proud);
      soft(c, -46, -80, 15, '#58c8ff', 0.3 + 0.12 * Math.sin(run * 1.9));
      if (breathing > 0) {
        for (let i = 0; i < 9; i++) {
          const v = clamp(u * 1.6 - i * 0.07, 0, 1);
          if (v <= 0 || v >= 1) continue;
          const x = MOUTH[0] - v * 30;
          const y = MOUTH[1] + v * 13 + Math.sin(i * 2.3) * v * 6;
          soft(c, x, y, 3 + v * 9, '#9ce4ff', 0.4 * (1 - v));
          if (i % 3 === 0) fleck(c, 'snow', x, y, 1.5 + v * 1.6, '#c8f2ff', 1 - v, i);
        }
      }
    });
    drift(p, 9, 14, -96, 120, 90, -46, 0.2, '#bfeeff', 1.2, 81);
    glints(p, [[-47, -88], [47, -152], [68, -140], [-32, -160], [24, -2]], 6.5, '#a8e8ff');
  },
  impact(c, seed, age, u) {
    blow(c, age, u, '#3cb4ff', '#a8ecff', 150);
    // his breath runs along the seam of the rock, both ways at once
    if (age < 0.95) {
      additive(c, () => {
        for (let i = 0; i < 6; i++) {
          const side = i % 2 ? 1 : -1;
          const v = clamp(age * 2.3 - (i >> 1) * 0.09, 0, 1);
          if (v <= 0) continue;
          const fade = clamp((0.95 - age) * 2.2, 0, 1);
          const x = side * u * (14 + 92 * (1 - (1 - v) ** 2)) * (0.55 + 0.2 * (i >> 1));
          soft(c, x, u * 6 * Math.sin(i * 1.9), u * (12 + 12 * v), '#5cc4ff', 0.3 * fade);
          if (i % 2 === 0 || i === 1) fleck(c, 'snow', x, u * 6 * Math.sin(i * 1.9), u * 8 * v, '#c8f2ff', fade, i);
        }
      });
    }
    // a ring of ice stands up round the blow, then gives way
    const img = pic('frostwyrm', 'shard');
    const b = meta.parts.shard;
    if (img && age < 0.62) {
      const base = c.globalAlpha;
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU + hash(seed) * 0.5;
        const grow = clamp((age - 0.02 - 0.012 * i) * 9, 0, 1);
        if (grow <= 0) continue;
        const s = u * (3.3 + 1.9 * hash(seed + i * 3)) * grow;
        c.save();
        c.globalAlpha = base * clamp((0.62 - age) * 8, 0, 1);
        c.translate(Math.cos(a) * u * 104, u * 12 + Math.sin(a) * u * 62);
        c.rotate(Math.cos(a) * 1.05);
        c.drawImage(img, b[0] * s, (b[1] - 7) * s, b[2] * s, b[3] * s);
        c.restore();
      }
      c.globalAlpha = base;
    }
    if (age > 0.5) debris(c, 'frostwyrm', 'shard', age - 0.5, u, 10, 360, 2.3, 0.64, seed + 82);
    gild(c, age, u, seed);
  },
} satisfies SkinModule;
