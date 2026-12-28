import {
  additive, at, debris, drift, free, glints, head, headPart, HY, orbit, pic, rays, ring, slam, soft, sparkle, sparks,
  TRAIL, twinkle, type Ctx, type Paint, type SkinModule,
} from './_kit';
import meta from './starheart.meta';

let cloud: HTMLCanvasElement | null = null;

/** Violet, rose and gold gas around the newborn star, mixed once. */
function nebula(c: Ctx, alpha: number): void {
  if (!cloud) {
    cloud = document.createElement('canvas');
    cloud.width = cloud.height = 128;
    const g = cloud.getContext('2d');
    if (!g) return;
    g.scale(128 / 200, 128 / 200);
    g.translate(100, 180);
    additive(g, () => {
      soft(g, -22, -96, 76, '#6a20e0', 0.42);
      soft(g, 24, -66, 72, '#ff2c88', 0.3);
      soft(g, 0, -80, 100, '#ffa828', 0.24);
    });
  }
  const base = c.globalAlpha;
  const quality = c.imageSmoothingQuality;
  c.globalAlpha = base * alpha;
  c.imageSmoothingQuality = 'low';
  c.drawImage(cloud, -100, -180, 200, 200);
  c.globalAlpha = base;
  c.imageSmoothingQuality = quality;
}

/** Half of a tipped ring: the far side is drawn before the star, the near side after. */
function hoop(p: Paint, part: string, angle: number, lean: number, front: boolean): void {
  const img = pic(p.id, part);
  const b = p.meta.parts[part];
  if (!img || !b) return;
  const c = p.ctx;
  c.save();
  c.translate(0, HY);
  c.rotate(angle);
  c.scale(p.spread < 1 ? 0.8 + 0.2 * p.spread : 1, lean);
  const half = img.naturalHeight / 2;
  c.drawImage(img, 0, front ? half : 0, img.naturalWidth, half, b[0], front ? 0 : b[1], b[2], b[3] / 2);
  c.restore();
}

export default {
  def: { id: 'starheart', name: 'Starheart', rarity: 'CELESTIAL', blurb: 'A newborn star held in orbiting rings.', order: 14 },
  meta,
  voice: 'star',
  motes: 'star',
  constellation: [
    [0.5, 0.3], [0.38, 0.16], [0.2, 0.16], [0.1, 0.32], [0.14, 0.52], [0.3, 0.72], [0.5, 0.9],
    [0.7, 0.72], [0.86, 0.52], [0.9, 0.32], [0.8, 0.16], [0.62, 0.16],
  ],
  trail: TRAIL(['#5a20e0', '#ff3c98', '#ffac20', '#fff8d0'], 'star', 40, 1.5, 0.34, 0.34),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 1.6 : p.t;
    const throb = Math.sin(run * 2.6);
    // a broad jewelled band and a fine far orbit; neither ever tips past edge-on
    const a1 = 0.3 + Math.sin(run * 0.5) * 0.17;
    const l1 = 0.32 + Math.sin(run * 0.9) * 0.09;
    const a2 = -0.42 + Math.sin(run * 0.37 + 1) * 0.22;
    const l2 = 0.29 + Math.sin(run * 0.7 + 4) * 0.1;
    const p1 = orbit(run, a2, 57, l2, 1.25, 0);
    const p2 = orbit(run, a1, 49, l1, -1.7, 2.4);
    const planets = (front: boolean): void => {
      if (p1.depth > 0 === front) free(p, 'planet1', p1.x, p1.y, -0.2, 0.9 + 0.2 * p1.depth);
      if (p2.depth > 0 === front) free(p, 'planet2', p2.x, p2.y, run, 0.9 + 0.2 * p2.depth);
    };
    if (!p.ghost) {
      // deep space first, so the star burns against the dark even on the pale bench
      soft(c, 0, -84, 82 + 4 * throb, '#220660', 0.9);
      additive(c, () => {
        nebula(c, 0.6 + 0.1 * throb);
        rays(c, 0, -80, 18, 100 + 8 * throb, 8, '#ffc040', 0.4, run * 0.22);
        rays(c, 0, -80, 16, 78, 8, '#ff40b0', 0.34, -run * 0.34 + 0.4);
      });
      hoop(p, 'ring2', a2, l2, false);
      hoop(p, 'ring1', a1, l1, false);
      planets(false);
      head(p, () => free(p, 'corona', 0, -80, run * 0.3, 1 + 0.05 * throb));
    }
    at(p, 'haft');
    head(p, () => {
      headPart(p, 3);
      free(p, 'core', 0, -80, Math.sin(run * 0.6) * 0.5, 1 + 0.035 * throb);
      if (p.ghost) return;
      additive(c, () => {
        soft(c, 0, -80, 38 + 4 * throb, '#ffb020', 0.26 + 0.12 * throb);
        // flares crawling across the face of the star
        for (let i = 0; i < 3; i++) {
          const a = run * (0.7 + i * 0.23) + i * 2.1;
          soft(c, Math.cos(a) * 12, -80 + Math.sin(a * 1.3) * 12, 10, i ? '#fff0a0' : '#ff3088', 0.45);
        }
        twinkle(c, -7, -89, 11 + 3 * throb, '#ffffff', 0.9, run * 0.3);
      });
    });
    if (p.ghost) return;
    hoop(p, 'ring1', a1, l1, true);
    hoop(p, 'ring2', a2, l2, true);
    planets(true);
    drift(p, 16, 0, -80, 132 * (0.75 + 0.25 * p.spread), 90, 16, 0.22, '#ffe8b0', 1.3, 43);
    glints(p, [[-33, -105], [35, -103], [-50, -52], [48, -50], [0, -128], [-14, -34]], 9.5, '#ffd870');
  },
  impact(c, _seed, age, u) {
    slam(c, age, u, '#ffa020', 118);
    if (age < 0.85) {
      const k = 1 - age / 0.85;
      const out = 1 - (1 - Math.min(1, age / 0.85)) ** 3;
      additive(c, () => {
        soft(c, 0, 0, u * (40 + 100 * out), '#ffd860', Math.max(0, 0.85 - age * 3));
        soft(c, 0, 0, u * (80 + 190 * out), '#c030ff', k * 0.7);
        rays(c, 0, 0, u * 16, u * (90 + 230 * out), 10, '#ffd050', k, age * 1.4);
        rays(c, 0, 0, u * 16, u * (60 + 180 * out), 10, '#ff40a0', k, -age * 1.8 + 0.3);
        if (age < 0.24) {
          const base = c.globalAlpha;
          c.globalAlpha = base * (1 - age / 0.24) * 0.7;
          sparkle(c, 0, 0, u * 130, '#ffe8a8', age * 2);
          c.globalAlpha = base;
        }
      });
      // supernova shells, tipped like the rings of the hammer
      c.save();
      c.rotate(0.42);
      ring(c, 0, 0, u * (30 + 260 * out), u * 8 * k, '#ffc040', k, 0.36);
      c.rotate(-0.95);
      ring(c, 0, 0, u * (20 + 230 * out), u * 6 * k, '#ff4ca8', k, 0.3);
      c.rotate(1.9);
      ring(c, 0, 0, u * (10 + 190 * out), u * 5 * k, '#60d8ff', k, 0.42);
      c.restore();
    }
    debris(c, 'starheart', 'planet1', age, u, 2, 330, 0.8, 1.05, 44);
    debris(c, 'starheart', 'planet2', age, u, 3, 290, 0.8, 1.0, 45);
    sparks(c, age, u, 'star', ['#ffd050', '#ff5cb0', '#80e0ff', '#ffffff'], 40, 420, 5, 1.1, 130, 46);
  },
} satisfies SkinModule;
