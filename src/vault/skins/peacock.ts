import { flash, settle, shock, sinceBlow, wasFine } from './_beats';
import {
  additive, at, clamp, debris, drift, free, glints, head, headPart, pic, rays, shine, soft, sparks, swung, TRAIL, twinkle, type SkinModule,
} from './_kit';
import meta from './peacock.meta';

/** Where the fan opens from, its feathers, and how far each side reaches (rad). */
const FX = 7;
const FY = -84;
const FEATHERS = 13;
const OPEN = 1.42;
/** The eye of a feather, from its foot. */
const EYE = 63;

export default {
  def: { id: 'peacock', name: 'Jewel Peacock', rarity: 'LEGENDARY', blurb: 'It knows you are looking.' },
  meta,
  voice: 'beast',
  motes: 'petal',
  half: 78,
  trail: TRAIL(['#0a2c9c', '#10b8a0', '#a8f060', '#fff4b0'], 'petal', 28, 1.4, 0.26, 0.4),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 0 : p.t;
    const since = sinceBlow(p);
    const fine = wasFine(p);
    // folded back in the swing, thrown open by the blow, wide and shivering after a Perfect
    const thrown = since < 1.6 ? Math.sin(clamp(since / 0.5, 0, 1) * Math.PI * 0.5) : 1;
    const shiver = fine && since < 1.8 ? Math.sin(run * 46) * 0.022 * (1 - since / 1.8) : 0;
    const open = OPEN * (0.92 + 0.045 * Math.sin(run * 1.3)) * (1 - 0.62 * clamp(p.down, 0, 1)) * (0.45 + 0.55 * thrown);
    const size = (0.94 + (fine && since < 1.8 ? 0.08 * Math.sin((since / 1.8) * Math.PI) : 0)) * (0.86 + 0.14 * p.spread);
    // near the edge of the screen the fan leans in from that side
    const angle = (i: number): number => {
      const k = (i / (FEATHERS - 1)) * 2 - 1;
      return k * open * (k > 0 ? 0.62 + 0.38 * p.spread : 1) + shiver * (i % 2 ? 1 : -1) + Math.sin(run * 1.7 + i * 0.6) * 0.012;
    };
    if (!p.ghost) {
      soft(c, FX, -112, 96, '#062a5c', 0.5);
      additive(c, () => soft(c, FX, -104, 82, '#18e0b0', 0.22 + 0.05 * Math.sin(run * 1.6)));
      if (fine && since < 1.1) additive(c, () => rays(c, FX, FY, 20, 60 + 60 * settle(since, 0.7), 12, '#ffd868', (1 - since / 1.1) * 0.7, run * 0.5));
      // a short row far behind, then the great fan, from the sides to the middle
      const base = c.globalAlpha;
      for (let i = 0; i < FEATHERS - 1; i++) free(p, 'feather', FX, FY, (angle(i) + angle(i + 1)) / 2, size * 0.78, size * 1.07);
      c.globalAlpha = base;
      const mid = (FEATHERS - 1) / 2;
      for (let n = mid; n >= 0; n--) {
        free(p, 'feather', FX, FY, angle(mid - n), size);
        if (n) free(p, 'feather', FX, FY, angle(mid + n), size);
      }
      // light runs round the fan from eye to eye
      additive(c, () => {
        for (let i = 0; i < FEATHERS; i++) {
          const k = Math.max(0, Math.sin(run * 1.8 - i * 0.48)) ** 6 + (fine && since < 1 ? 1 - since : 0);
          if (k < 0.04) continue;
          const a = angle(i);
          soft(c, FX + Math.sin(a) * EYE * size, FY - Math.cos(a) * EYE * size, 11, i % 2 ? '#5cffd8' : '#5ca8ff', clamp(k, 0, 1) * 0.9);
        }
      });
    }
    at(p, 'haft');
    head(p, () => headPart(p, 3.4));
    // the bird nods, and stretches when it is pleased
    const nod = Math.sin(run * 1.1) * 0.022 - p.down * 0.09 - (fine && since < 1.4 ? 0.07 * Math.sin((since / 1.4) * Math.PI) : 0);
    c.save();
    swung(p, 'bird', 12, -72, nod, 1, 1 + 0.01 * Math.sin(run * 1.1));
    c.restore();
    if (p.ghost) return;
    shine(p, 'bird', 4.6);
    if (!p.still) {
      const u = (run % 4.4) / 3.4;
      if (u < 1) {
        const base = c.globalAlpha;
        c.globalAlpha = base * clamp(u * 8, 0, 1) * clamp((1 - u) * 4, 0, 1);
        free(p, 'feather', 34 + Math.sin(u * 9) * 12, -96 + u * 104, 2.4 + Math.sin(u * 9 + 0.8) * 0.8, 0.26);
        c.globalAlpha = base;
      }
    }
    twinkle(c, -41, -86, 9 * Math.max(0, Math.sin(run * 1.3)), '#a8c8ff', 0.9, run * 0.3);
    drift(p, 9, FX, -112, 120 * (0.75 + 0.25 * p.spread), 80, 22, 0.24, '#b8ffd8', 1.3, 77);
    glints(p, [[-30, -103], [36, -96], [9, -81], [0, -10]], 7.5, '#fff0b0');
  },
  impact(c, seed, age, u) {
    flash(c, age, u, '#a8ffdc');
    shock(c, age, u, 0.65, 24, 250, 7, '#10c8a8');
    shock(c, age - 0.1, u, 0.6, 20, 200, 5, '#ffd868');
    // a wheel of feathers opens out of the blow
    const img = pic('peacock', 'feather');
    const b = meta.parts.feather;
    if (img && age < 0.8) {
      const k = 1 - age / 0.8;
      const open = 1 - k ** 4;
      const s = u * (0.5 + 1.15 * open);
      const base = c.globalAlpha;
      c.globalAlpha = base * Math.min(1, k * 1.9) * 0.94;
      for (let i = 0; i < 11; i++) {
        c.save();
        c.translate(0, u * 10);
        c.rotate((i - 5) * 0.3 * open);
        c.scale(s, s);
        c.drawImage(img, b[0], b[1] - 22 * open, b[2], b[3]);
        c.restore();
      }
      c.globalAlpha = base;
      additive(c, () => {
        for (let i = 0; i < 11; i++) {
          const a = (i - 5) * 0.3 * open;
          const d = s * (EYE + 22 * open);
          soft(c, Math.sin(a) * d, u * 10 - Math.cos(a) * d, u * 22 * k, i % 2 ? '#5cffd8' : '#5ca8ff', k);
        }
      });
    }
    debris(c, 'peacock', 'feather', age, u, 7, 330, 0.4, 1.2, seed + 31);
    sparks(c, age, u, 'star', ['#ffd868', '#5cffd8', '#5ca8ff', '#ffffff'], 18, 380, 4.6, 1, 170, seed + 32);
  },
} satisfies SkinModule;
