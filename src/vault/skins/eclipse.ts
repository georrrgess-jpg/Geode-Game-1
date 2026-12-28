import { additive, at, clamp, drift, free, head, heat, HY, mood, pic, ring, shine, soft, TAU, TRAIL, twinkle, type SkinModule } from './_kit';
import { constellation, sincePerfect } from './_celestial';
import meta from './eclipse.meta';

const STARS = [
  [0.5, 0.02], [0.36, 0.1], [0.24, 0.24], [0.17, 0.42], [0.18, 0.6], [0.27, 0.77], [0.42, 0.88],
  [0.58, 0.88], [0.73, 0.77], [0.82, 0.6], [0.83, 0.42], [0.76, 0.24], [0.64, 0.1], [0.5, 0.02],
] as const;

export default {
  def: { id: 'eclipse', name: 'The Quiet Eclipse', rarity: 'CELESTIAL', blurb: 'Hush. Look up.', order: 41 },
  meta,
  voice: 'star',
  motes: 'star',
  half: 66,
  constellation: STARS,
  trail: TRAIL(['#3a0d04', '#ff6a10', '#ffb83c', '#fff4cc'], 'star', 26, 1.4, 0.3, 0.4),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 0 : p.t;
    const since = sincePerfect(p);
    // the discs part at a Perfect and close again
    const part = since < 0.95 ? Math.sin(clamp(since / 0.95, 0, 1) * Math.PI) ** 0.8 : 0;
    const breath = Math.sin(run * 0.9);
    const turn = run * 0.1 + part * 0.25;
    if (!p.ghost) {
      soft(c, 0, HY, 86, '#2e0d04', 0.62);
      additive(c, () => soft(c, 0, HY, 74 + 4 * breath, '#ff7a18', 0.52 + 0.06 * breath + 0.2 * part));
      // the corona: eight petals of glass, and eight fainter ones a step behind them
      const base = c.globalAlpha;
      c.globalAlpha = base * 0.72;
      for (let i = 0; i < 8; i++) free(p, 'petal', 0, HY, -turn * 1.6 + ((i + 0.5) / 8) * TAU, 0.8 + 0.05 * part, 0.8 + 0.02 * breath + 0.1 * part);
      c.globalAlpha = base;
      for (let i = 0; i < 8; i++) {
        const own = 0.93 + 0.025 * Math.sin(run * 1.4 + i * 1.9) + 0.08 * part;
        free(p, 'petal', 0, HY, turn + (i / 8) * TAU, own, own);
      }
    }
    at(p, 'haft');
    head(p, () => {
      at(p, 'sun');
      if (!p.ghost) additive(c, () => {
        soft(c, 0, HY, 50, '#ff7a18', 0.6 + 0.12 * breath);
        soft(c, 0, HY, 34, '#fff0c4', 0.34 + 0.1 * breath + 0.3 * part);
      });
      free(p, 'arm', 0, HY, -run * 0.22);
      // nearly shut at rest: a thin bow of light on the left
      const away = 6.4 + 0.8 * breath;
      at(p, 'moon', away + 11 * part, -(away * 0.62) - 9 * part);
      at(p, 'head');
      if (!p.ghost) shine(p, 'head', 4.6);
      heat(p, 'head');
      if (p.ghost) return;
      // the diamond on the ring: small and sharp
      const gem = part > 0 ? clamp(part * 1.4, 0, 1) : 0.4 + 0.25 * breath;
      twinkle(c, -21, HY + 15, 7 + 11 * gem * (part > 0 ? 1 : 0.6), '#ffe9b0', gem, run * 0.2);
    });
    if (p.ghost) return;
    constellation(c, STARS, 0, HY + 4, 148, since);
    drift(p, 10, 0, HY, 130 * (0.7 + 0.3 * p.spread), 110, 14, 0.14, '#ffc874', 1.1, 91);
  },
  impact(c, seed, age, u) {
    const life = 0.5; // gone before the crystal stands there
    if (age >= life) return;
    const k = age / life;
    const out = 1 - (1 - k) ** 3;
    const base = c.globalAlpha;
    const fine = mood.fine;
    // totality: the dark disc has slid over the sun within 200 ms
    const slide = clamp(age / 0.2, 0, 1);
    const shut = 1 - (1 - slide) ** 2;
    const r = u * 25;
    const glow = clamp((1 - k) * 1.7, 0, 1); // the light outlasts the disc, so it never hangs there as a ball
    additive(c, () => {
      soft(c, 0, 0, u * (58 + 34 * out), '#e8480c', 0.5 * (1 - k));
      // the corona: long and short needles of light, longest when the sun is covered
      c.globalAlpha = base * glow;
      c.fillStyle = '#ff9a2a';
      c.beginPath();
      const n = fine ? 18 : 12;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + seed * 0.7 + k * 0.25;
        const far = r * (1.2 + shut * (i % 3 ? 1.2 : 2.7) + 0.9 * out);
        const near = r * (0.95 + 0.7 * k);
        const w = 0.075;
        c.moveTo(Math.cos(a - w) * near, Math.sin(a - w) * near);
        c.lineTo(Math.cos(a) * far, Math.sin(a) * far);
        c.lineTo(Math.cos(a + w) * near, Math.sin(a + w) * near);
      }
      c.fill();
      c.globalAlpha = base;
      soft(c, 0, 0, r * (1.5 + 0.7 * shut), '#ff7a18', glow * glow);
      soft(c, 0, 0, r * 1.5, '#fff0c4', clamp((0.56 - k) * 6, 0, 1));
    });
    c.globalAlpha = base * clamp((0.64 - k) * 7, 0, 0.94);
    c.fillStyle = '#140a06';
    c.beginPath();
    c.arc(r * 1.5 * (1 - shut), -r * 0.9 * (1 - shut), r * 0.94, 0, TAU);
    c.fill();
    c.globalAlpha = base;
    ring(c, 0, 0, r, u * 9 * (1 - 0.5 * k), '#ff7a18', glow * 0.4, 1);
    ring(c, 0, 0, r, u * 4 * (1 - 0.6 * k), '#ffe2a0', glow, 1);
    ring(c, 0, 0, u * (40 + 200 * out), u * 4 * (1 - k), '#ff8a2a', (1 - k) * 0.8, 0.6);
    // a few petals of the glass break loose, turn over and are gone
    const img = pic('eclipse', 'petal');
    const b = meta.parts.petal;
    if (img && b) {
      const loose = fine ? 6 : 5;
      for (let i = 0; i < loose; i++) {
        const a = (i / loose) * TAU + 0.5 + seed;
        const d = u * (44 + (i % 2 ? 128 : 96) * out);
        const s = u * (i % 2 ? 0.52 : 0.68);
        c.save();
        c.globalAlpha = base * clamp((1 - k) * 2.2, 0, 1);
        c.translate(Math.cos(a) * d, Math.sin(a) * d * 0.76 + u * 40 * k * k);
        c.rotate(a + Math.PI / 2 + k * (i % 2 ? 3.4 : -2.8));
        c.scale(Math.max(0.2, Math.abs(Math.cos(k * 6 + i))), 1);
        c.drawImage(img, (-b[2] / 2) * s, (-b[3] / 2) * s, b[2] * s, b[3] * s);
        c.restore();
      }
    }
    // the diamond on the ring
    const spark = fine ? clamp(1 - Math.abs(age - 0.22) / 0.13, 0, 1) : 0;
    if (spark > 0) twinkle(c, -r * 0.92, -r * 0.7, u * 34 * spark, '#ffe9b0', spark, 0.3);
  },
} satisfies SkinModule;
