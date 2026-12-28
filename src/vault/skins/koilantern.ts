import {
  additive, at, debris, drift, glints, head, headPart, HY, pic, ring, slam, soft, sparks, TRAIL, type Paint,
  type SkinModule,
} from './_kit';
import meta from './koilantern.meta';

/** A koi swimming: the sprite bent along its length by a travelling wave. */
function koi(p: Paint, part: string, x: number, y: number, angle: number, k: number, phase: number): void {
  const img = pic(p.id, part);
  const b = p.meta.parts[part];
  if (!img || !b) return;
  const c = p.ctx;
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(k, k);
  const n = 10;
  const sw = img.naturalWidth / n;
  const dw = b[2] / n;
  for (let i = 0; i < n; i++) {
    const tail = 1 - i / (n - 1); // the head is at the right
    const bend = p.still ? 0 : Math.sin(p.t * 9 + phase + i * 0.75) * 4.4 * tail * tail;
    c.drawImage(img, i * sw, 0, sw, img.naturalHeight, b[0] + i * dw, b[1] + bend, dw + 0.35, b[3]);
  }
  c.restore();
}

export default {
  def: { id: 'koilantern', name: 'Koi Lantern', rarity: 'EPIC', blurb: 'Two golden koi circle the light.', order: 9 },
  meta,
  voice: 'wood',
  motes: 'bubble',
  half: 74,
  trail: TRAIL(['#d02808', '#ff9418', '#fff3c0'], 'petal', 18, 1.2, 0.2, 0.5),
  draw(p) {
    const c = p.ctx;
    const flicker = 0.9 + 0.06 * Math.sin(p.t * 9) + 0.04 * Math.sin(p.t * 23);
    if (!p.ghost) {
      soft(c, 0, -80, 94, '#4a0c5c', 0.42); // dusk water, so the fish and the paper stand out
      soft(c, 0, -80, 66, '#ffa028', 0.4 * flicker);
    }
    const run = p.still ? 0.9 : p.t * 1.25;
    const swim = (i: number, front: boolean): void => {
      const a = run + i * Math.PI;
      if (Math.sin(a) > 0 !== front) return;
      const rx = 62 * (0.82 + 0.18 * p.spread);
      const ry = 28;
      const tip = -0.24;
      const lx = Math.cos(a) * rx;
      const ly = Math.sin(a) * ry;
      const dx = -Math.sin(a) * rx;
      const dy = Math.cos(a) * ry;
      koi(
        p, i ? 'koi2' : 'koi', lx * Math.cos(tip) - ly * Math.sin(tip), HY + 2 + lx * Math.sin(tip) + ly * Math.cos(tip),
        Math.atan2(dy, dx) + tip, 1.12 + 0.18 * Math.sin(a), i * 2,
      );
    };
    if (!p.ghost) {
      swim(0, false);
      swim(1, false);
    }
    at(p, 'haft');
    head(p, () => headPart(p, 4.2));
    if (p.ghost) return;
    additive(c, () => soft(c, 2, -78, 26, '#ff8020', 0.14 * flicker));
    swim(0, true);
    swim(1, true);
    drift(p, 8, 0, -66, 100, 40, 46, 0.22, '#ffcc50', 1.5, 27);
    glints(p, [[2, -146], [-31, -106], [34, -103]], 5.5, '#ffe08a');
  },
  impact(c, _seed, age, u) {
    slam(c, age, u, '#ffac30', 104);
    if (age < 0.7) {
      ring(c, 0, u * 14, u * (24 + 160 * age), u * 4 * (1 - age / 0.7), '#ffd060', 1 - age / 0.7, 0.34);
      ring(c, 0, u * 14, u * (10 + 120 * age), u * 3 * (1 - age / 0.7), '#ffd060', 1 - age / 0.7, 0.34);
    }
    debris(c, 'koilantern', 'koi', age, u, 3, 300, 0.78, 0.9, 28);
    debris(c, 'koilantern', 'koi2', age, u, 2, 250, 0.7, 0.9, 47);
    sparks(c, age, u, 'petal', ['#ff5a14', '#ffc030', '#ffffff'], 18, 280, 4.4, 0.95, 260, 29);
  },
} satisfies SkinModule;
