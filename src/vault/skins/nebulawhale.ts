import { additive, at, clamp, free, head, heat, HY, mood, mote, pic, ring, scatter, shine, soft, swung, TRAIL, tuck, type SkinModule } from './_kit';
import { constellation, sincePerfect } from './_celestial';
import meta from './nebulawhale.meta';

const STARS = [
  [0.06, 0.5], [0.12, 0.32], [0.28, 0.24], [0.46, 0.26], [0.62, 0.36], [0.76, 0.4], [0.86, 0.26],
  [0.78, 0.1], [0.89, 0.2], [0.99, 0.12], [0.88, 0.32], [0.7, 0.56], [0.46, 0.66], [0.22, 0.66], [0.06, 0.5],
] as const;

export default {
  def: { id: 'nebulawhale', name: 'Star Whale', rarity: 'CELESTIAL', blurb: 'It sings one note a year.', order: 42 },
  meta,
  voice: 'star',
  motes: 'star',
  half: 82,
  constellation: STARS,
  trail: TRAIL(['#3c0f4a', '#d8408e', '#4ce0cc', '#fff2f6'], 'drop', 30, 1.4, 0.36, 0.34),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 0 : p.t;
    const since = sincePerfect(p);
    const leap = since < 0.9 ? Math.sin(clamp(since / 0.9, 0, 1) * Math.PI) : 0;
    const wave = Math.sin(run * 1.25);
    const late = Math.sin(run * 1.25 - 1.1); // the tail follows the body, as a tail does
    // at the edge of the bench it swims a little further in and lifts its tail
    const near = 1 - p.spread;
    tuck(p, 13);
    if (!p.ghost) {
      soft(c, 4, HY, 88, '#2a0a34', 0.6);
      additive(c, () => {
        soft(c, 0, HY, 78, '#d8408e', 0.32 + 0.05 * wave + 0.16 * leap);
        // the current it swims in: bands of rose and teal light, slow, behind it
        for (let i = 0; i < 3; i++) {
          c.save();
          c.translate(10 + 18 * Math.sin(run * 0.3 + i * 2), HY - 22 + i * 24 + 4 * Math.sin(run * 0.5 + i));
          c.rotate(-0.12 + 0.05 * Math.sin(run * 0.4 + i));
          c.scale(1, 0.13);
          soft(c, 0, 0, 74, i % 2 ? '#3ce0cc' : '#e8509c', 0.42);
          c.restore();
        }
      });
    }
    at(p, 'ringback');
    at(p, 'haft');
    head(p, () => {
      c.save();
      c.translate(4, HY + 2.2 * wave - 3 * leap);
      c.rotate(0.03 * late + 0.07 * leap);
      c.translate(-4, -HY);
      swung(p, 'tail', 48, HY - 9, 0.11 * late + 0.2 * leap - 0.42 * near, 1, 1 - 0.07 * late);
      at(p, 'head');
      if (!p.ghost) {
        shine(p, 'head', 4.2);
        // stars travel through the glass
        for (let i = 0; i < 7; i++) {
          const u = (run * 0.07 + i / 7) % 1;
          const x = 34 - 74 * u;
          mote(c, x, HY - 12 + 9 * Math.sin(i * 2.1 + u * 5) + 2 * i, 0.9 + 0.5 * (i % 2), '#ffe0ee', Math.sin(u * Math.PI) * (0.65 + 0.35 * Math.sin(run * 3 + i)));
        }
      }
      heat(p, 'head');
      c.restore();
    });
    at(p, 'ringfront');
    head(p, () => {
      c.save();
      c.translate(0, 2.2 * wave - 3 * leap);
      swung(p, 'fin', -8, HY + 14, 0.13 * Math.sin(run * 1.25 - 0.5) - 0.3 * leap);
      c.restore();
    });
    if (p.ghost) return;
    constellation(c, STARS, 6, HY, 158, since);
    if (p.still) return;
    // a spout of stars: a breath every few seconds, and a great one at a Perfect
    const breath = Math.min(((run + 2) % 5.8) / 1.7, since / 1.1);
    if (breath < 1) {
      const n = since < 1.1 ? 9 : 5;
      for (let i = 0; i < n; i++) {
        const u = clamp(breath * 1.5 - Math.floor((i + 1) / 2) * 0.075, 0, 1);
        if (u <= 0 || u >= 1) continue;
        const side = (i % 2 ? 1 : -1) * Math.ceil(i / 2) / ((n - 1) / 2);
        free(p, 'star', -22 + side * 30 * u, HY - 26 - 34 * Math.sin(u * Math.PI * 0.72) + 8 * u * u, u * 4 * side, 0.86 * (1 - 0.35 * u) * clamp((1 - u) * 4, 0, 1));
      }
    }
  },
  impact(c, seed, age, u) {
    const life = 0.85;
    if (age >= life) return;
    const k = age / life;
    additive(c, () => soft(c, 0, 0, u * (46 + 34 * k), '#d8408e', 0.34 * (1 - k)));
    // one note: three rings, each a little later and lower
    for (let i = 0; i < 3; i++) {
      const t = (age - i * 0.13) / 0.72;
      if (t <= 0 || t >= 1) continue;
      ring(c, 0, u * 10, u * (24 + (230 - i * 46) * (1 - (1 - t) ** 3)), u * (8 - i * 1.6) * (1 - t), i % 2 ? '#5ce8d4' : '#ff6cae', 1 - t, 0.42);
    }
    // the splash: a crown of teal water with stars in it
    if (age < 0.7) {
      const t = age / 0.7;
      const base = c.globalAlpha;
      c.globalAlpha = base * (1 - t);
      c.strokeStyle = '#7cf0dc';
      c.lineCap = 'round';
      const n = mood.fine ? 11 : 7;
      for (let i = 0; i < n; i++) {
        const a = -Math.PI * ((i + 0.5) / n);
        const far = u * (30 + 118 * (1 - (1 - t) ** 2)) * (i % 2 ? 0.74 : 1);
        c.lineWidth = u * 9 * (1 - t) * (i % 2 ? 0.7 : 1);
        c.beginPath();
        c.moveTo(Math.cos(a) * far * 0.45, Math.sin(a) * far * 0.4);
        c.quadraticCurveTo(Math.cos(a) * far * 0.8, Math.sin(a) * far * 0.95, Math.cos(a) * far * 1.08, Math.sin(a) * far * 0.86);
        c.stroke();
      }
      c.globalAlpha = base;
    }
    const img = pic('nebulawhale', 'star');
    const b = meta.parts.star;
    if (!img || !b) return;
    scatter(0, 0, age, life, mood.fine ? 14 : 8, 470 * u, 560 * u, seed, (x, y, left, i) => {
      const s = u * (1.15 + 0.6 * ((i * 7) % 5) / 5) * (0.4 + 0.6 * left);
      const base = c.globalAlpha;
      c.globalAlpha = base * Math.min(1, left * 3);
      c.save();
      c.translate(x, y);
      c.rotate(i + age * (i % 2 ? 5 : -5));
      c.drawImage(img, b[0] * s, b[1] * s, b[2] * s, b[3] * s);
      c.restore();
      c.globalAlpha = base;
    });
  },
} satisfies SkinModule;
