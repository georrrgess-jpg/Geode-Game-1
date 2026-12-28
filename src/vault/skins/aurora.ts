import {
  additive, at, debris, drift, free, glints, hash, head, headPart, heat, rays, ring, shine, slam, soft, sparks, sprite,
  TAU, TRAIL, twinkle, type Paint, type SkinModule,
} from './_kit';
import meta from './aurora.meta';

/** A curtain of northern light, rippled slice by slice. */
function veil(p: Paint, x: number, y: number, w: number, h: number, phase: number, alpha: number, add = true): void {
  const img = sprite('skins/aurora_veil');
  if (!img) return;
  const c = p.ctx;
  const n = 16;
  const base = c.globalAlpha;
  const op = c.globalCompositeOperation;
  const quality = c.imageSmoothingQuality;
  c.imageSmoothingQuality = 'low';
  c.globalCompositeOperation = add ? 'lighter' : 'source-over';
  const sw = img.naturalWidth / n;
  const dw = w / n;
  for (let i = 0; i < n; i++) {
    const a = i / n;
    const wave = Math.sin(a * 7 + p.t * 1.3 + phase) * 6 + Math.sin(a * 13 - p.t * 0.9 + phase) * 3;
    const tall = 1 + 0.22 * Math.sin(a * 11 + p.t * 2.1 + phase * 2);
    c.globalAlpha = base * alpha * (0.82 + 0.18 * Math.sin(a * 17 - p.t * 2.6));
    c.drawImage(img, i * sw, 0, sw, img.naturalHeight, x - w / 2 + i * dw, y - h / 2 + wave - h * (tall - 1), dw + 0.7, h * tall);
  }
  c.globalAlpha = base;
  c.globalCompositeOperation = op;
  c.imageSmoothingQuality = quality;
}

export default {
  def: { id: 'aurora', name: 'Aurora Crown', rarity: 'CELESTIAL', blurb: 'The northern lights, crowned in ice and gold.', order: 13 },
  meta,
  voice: 'star',
  motes: 'snow',
  constellation: [
    [0.12, 0.72], [0.1, 0.5], [0.08, 0.3], [0.22, 0.46], [0.32, 0.16], [0.42, 0.42], [0.5, 0.08],
    [0.58, 0.42], [0.68, 0.16], [0.78, 0.46], [0.92, 0.3], [0.9, 0.5], [0.88, 0.72], [0.5, 0.8],
  ],
  trail: TRAIL(['#ff4cc0', '#7a5cff', '#20c8ff', '#30ffa8', '#f4ffff'], 'star', 36, 1.5, 0.34, 0.34),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 0 : p.t;
    const wide = 0.7 + 0.3 * p.spread;
    if (!p.ghost) {
      // a deep pool of night first, so the curtains keep their colour on a warm, pale room
      soft(c, 0, -94, 104 * wide, '#120c5c', 0.78);
      veil(p, -6, -122, 196 * wide, 118, 0, 1, false);
      veil(p, 12, -96, 154 * wide, 84, 2.6, 0.95);
    }
    const shard = (i: number, front: boolean): void => {
      const a = run * 0.8 + (i * TAU) / 5 + 0.5;
      if (Math.sin(a) > 0 !== front) return;
      free(p, 'shard', Math.cos(a) * 70 * wide, -86 + Math.sin(a) * 30 + Math.sin(run * 2.2 + i * 2) * 3, Math.sin(run + i) * 0.3, 0.86 + 0.28 * Math.sin(a));
    };
    if (!p.ghost) for (let i = 0; i < 5; i++) shard(i, false);
    at(p, 'haft');
    head(p, () => {
      headPart(p, 2.6);
      free(p, 'flake', 5, -77, run * 0.55 + p.flash * 1.6, 0.98 * (1 + 0.04 * Math.sin(run * 3)));
    });
    // the crown floats clear of the head
    const bob = -2 + Math.sin(run * 1.8) * 3.2 - p.flash * 9;
    at(p, 'crown', 0, bob);
    if (p.ghost) return;
    heat(p, 'crown');
    shine(p, 'crown', 2.9);
    additive(c, () => {
      soft(c, 5, -77, 20 + 3 * Math.sin(run * 3), '#80ffe8', 0.5);
      soft(c, 2, -112 + bob, 28, '#ffe890', 0.3 + 0.12 * Math.sin(run * 2.4));
      // a star set above the crown
      twinkle(c, 2, -164 + bob, 10 + 2.5 * Math.sin(run * 4), '#80ffd8', 1, run * 0.4);
    });
    for (let i = 0; i < 5; i++) shard(i, true);
    drift(p, 14, 0, -84, 150 * wide, 80, -30, 0.2, '#c8fff0', 1.4, 39);
    glints(p, [[-44, -116], [36, -128], [-56, -80], [54, -84], [-14, -134], [24, -96]], 8, '#90e8ff');
  },
  impact(c, _seed, age, u) {
    slam(c, age, u, '#80ffe8', 145);
    const cols = ['#30ffa8', '#20c8ff', '#8a6cff', '#ff5cc8'];
    if (age < 0.8) {
      const k = 1 - age / 0.8;
      additive(c, () => {
        // pillars of the northern lights stand up out of the blow
        for (let i = 0; i < 9; i++) {
          const h = u * (150 + 90 * hash(i * 3)) * Math.min(1, age * 5) * (0.55 + 0.45 * Math.cos((i - 4) * 0.34));
          if (!(h > 0)) continue;
          c.save();
          c.translate(u * (i - 4) * 30 * (0.5 + Math.min(1, age * 3)) + Math.sin(age * 9 + i) * u * 9, -h * 0.72);
          c.rotate((i - 4) * 0.035);
          c.scale(u * 24, h);
          soft(c, 0, 0, 1, cols[i % cols.length]!, k);
          c.restore();
        }
        rays(c, 0, 0, u * 14, u * (70 + 240 * age), 6, '#c8f8ff', k, Math.PI / 6);
      });
      for (let i = 0; i < 3; i++) {
        const t = age - i * 0.1;
        if (t > 0 && t < 0.6) ring(c, 0, u * 12, u * (20 + 320 * t), u * 6 * (1 - t / 0.6), cols[i]!, 1 - t / 0.6, 0.4);
      }
    }
    debris(c, 'aurora', 'shard', age, u, 10, 390, 1.15, 1.0, 40);
    debris(c, 'aurora', 'flake', age, u, 4, 260, 0.62, 1.05, 41);
    sparks(c, age, u, 'star', cols, 30, 360, 4.6, 1.05, 160, 42);
  },
} satisfies SkinModule;
