import {
  additive, at, bolt, clamp, drift, free, hash, head, headPart, heat, mood, pic, puffs, rays, ring, shine, slam, soft,
  sparks, swung, TAU, TRAIL, tuck, type SkinModule,
} from './_kit';
import meta from './thunderram.meta';

/** Points along the near horn, from its root to its tip, where art/skins7.py put them. */
const HORN: ReadonlyArray<readonly [number, number]> = [
  [-12.4, -93.7], [-3.5, -108.2], [13.1, -116.8], [31, -112.2], [41.3, -94.3], [38.2, -73.6], [23.1, -60.8], [7.1, -64.1], [1.7, -78.1],
];
/** Clouds round the haft: x, y, size, speed of the drift, near side or far side. */
const CLOUDS: ReadonlyArray<readonly [number, number, number, number, boolean]> = [
  [44, -40, 0.74, 0.55, false], [-42, -30, 0.56, 0.7, false], [24, -20, 0.44, 0.9, true], [-24, -44, 0.4, 0.8, false],
];
const GOLD = '#ffc53f';
const PALE = '#ffe9a0';

export default {
  def: { id: 'thunderram', name: 'Thunder Ram', rarity: 'LEGENDARY', blurb: 'Knock first. Then thunder.' },
  meta,
  voice: 'beast',
  motes: 'spark',
  half: 52,
  trail: TRAIL(['#4a2410', '#c8741e', '#ffc53f', '#fff6d0'], 'bolt', 20, 1.32, 0.25, 0.42),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 0 : p.t;
    tuck(p, 6);
    const fresh = !p.menu && !p.still && mood.fine ? clamp(1 - mood.since / 0.9, 0, 1) : 0;
    const power = Math.max(p.flash, p.down * 0.7, fresh);
    // every so often he snorts, and his ear flicks twice after it
    const breath = (run % 4.2) / 4.2;
    const snort = p.still ? 0 : clamp(1 - Math.abs(breath - 0.06) / 0.06, 0, 1);
    const clouds = (near: boolean): void => {
      if (p.ghost) return;
      CLOUDS.forEach(([x, y, k, w, front], i) => {
        if (front !== near) return;
        const drawn = 1 - 0.35 * power; // the weather gathers for a blow
        free(p, 'cloud', x * drawn * (x > 0 ? 0.72 + 0.28 * p.spread : 1) + Math.sin(run * w + i * 2) * 4, y + Math.sin(run * w * 0.7 + i) * 2.2, 0, k * (1 + 0.12 * power));
      });
    };
    if (!p.ghost) {
      soft(c, 2, -80, 104, '#231a44', 0.5);
      additive(c, () => {
        soft(c, 6, -84, 86, '#ff9e1e', 0.2 + 0.04 * Math.sin(run * 1.7) + 0.32 * power);
        rays(c, 8, -84, 26, 76 + 26 * power, 9, GOLD, 0.16 + 0.34 * power, run * 0.12);
      });
      clouds(false);
    }
    at(p, 'haft');
    // he throws his head into it: brow down for the blow, a nod with each snort
    const nod = snort * 0.05 - p.down * 0.1 + p.flash * 0.08;
    c.save();
    c.translate(6, -58);
    c.rotate(nod);
    c.translate(-6, 58);
    head(p, () => {
      headPart(p, 4.2);
      const flick = breath > 0.12 && breath < 0.24 ? Math.sin(((breath - 0.12) / 0.12) * TAU * 2) * 0.24 : Math.sin(run * 1.3) * 0.03;
      swung(p, 'ear', 11, -79, flick + p.flash * 0.5);
      swung(p, 'horn', -8, -98, p.flash * 0.05 * Math.sin(run * 70));
      if (!p.ghost) shine(p, 'horn', 3.6);
      heat(p, 'horn');
      if (p.ghost) return;
      additive(c, () => {
        // the eye, and the gold laid in the horn
        soft(c, -23, -81, 10 + 5 * power, '#ffb01e', 0.35 + 0.15 * Math.sin(run * 2.3) + 0.4 * power);
        soft(c, -46, -82, 12 + 6 * power, GOLD, 0.18 + 0.5 * power);
        if (p.still) return;
        // a bolt runs root to tip every two seconds, and all over after a Perfect
        const u = (run % 2.1) / 0.55;
        const step = Math.floor(run * 22);
        for (let i = 0; i + 1 < HORN.length; i++) {
          const here = i / (HORN.length - 1);
          const lit = Math.max(u < 1.3 ? clamp(1 - Math.abs(u - here) * 3.6, 0, 1) : 0, power > 0.3 && hash(step + i * 3.1) > 0.42 ? power : 0);
          if (lit < 0.05) continue;
          const [ax, ay] = HORN[i]!;
          const [bx, by] = HORN[i + 1]!;
          bolt(c, ax, ay, bx, by, step * 3 + i, 1.25, GOLD, lit);
          soft(c, bx, by, 13, '#ffb01e', lit * 0.5);
        }
      });
      if (snort > 0 || (breath > 0.06 && breath < 0.24)) {
        // two jets of steam from the nostrils
        const k = clamp(breath / 0.24, 0, 1);
        for (let i = 0; i < 4; i++) {
          const far = k * (12 + i * 7);
          soft(c, -43 - far, -49 + far * 0.45 + (i % 2) * 3, 4 + 10 * k, '#fff4e2', (1 - k) * 0.6);
        }
      }
    });
    c.restore();
    // the bell keeps swinging a while after the head has stopped
    const after = p.menu || p.still ? 0 : clamp(1 - mood.since / 1.4, 0, 1);
    swung(p, 'bell', 4.8, -58, Math.sin(run * 1.9) * 0.07 + Math.sin(mood.since * 15) * 0.5 * after * after);
    if (p.ghost) return;
    clouds(true);
    if (fresh > 0) {
      const k = 1 - fresh;
      ring(c, 6, -84, 40 + 62 * k, 5 * fresh, GOLD, fresh, 1);
    }
    drift(p, 9 + Math.round(fresh * 6), 4, -60, 100, 60, 52, 0.34, '#ffb63a', 1.5, 101); // embers
  },
  impact(c, seed, age, u) {
    const great = mood.fine;
    slam(c, age, u, GOLD, great ? 140 : 116);
    if (age < 0.62) {
      const k = 1 - age / 0.62;
      const out = 1 - k ** 3;
      additive(c, () => {
        soft(c, 0, 0, u * (50 + 80 * out), '#ff9e1e', k * 0.6);
        rays(c, 0, 0, u * 18, u * (60 + 180 * out), 9, GOLD, k * 0.7, 0.2 + age * 0.5);
        const step = Math.floor(age * 26) + seed * 17;
        // thunder comes down on the spot, twice for a Perfect
        if (age < 0.13 || (great && age > 0.24 && age < 0.36)) {
          bolt(c, u * (hash(step) - 0.5) * 60, u * -250, 0, 0, step, u * 3.8, GOLD, 1);
        }
        // and runs off along the bench
        const n = great ? 9 : 6;
        for (let i = 0; i < n; i++) {
          if (hash(step * 1.7 + i) < 0.22) continue;
          const a = (i / n) * TAU + hash(seed + i) * 0.5;
          const near = u * (18 + 120 * out);
          const far = near + u * (40 + 34 * hash(seed + i * 3));
          bolt(c, Math.cos(a) * near, Math.sin(a) * near * 0.48, Math.cos(a) * far, Math.sin(a) * far * 0.48, step + i * 5, u * 2 * (0.4 + 0.6 * k), PALE, Math.min(1, k * 1.8));
        }
      });
      if (great) ring(c, 0, u * 8, u * (26 + 270 * out), u * 10 * k, GOLD, k, 0.44);
    }
    // thunderheads roll outward and thin away
    const img = pic('thunderram', 'cloud');
    const b = meta.parts.cloud;
    if (img && b && age < 1.05) {
      const k = age / 1.05;
      const out = 1 - (1 - k) ** 3;
      const base = c.globalAlpha;
      c.globalAlpha = base * clamp(age * 14, 0, 1) * clamp((1 - k) * 1.5, 0, 1);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + 0.3;
        const d = u * (34 + 118 * out);
        const s = u * (0.5 + 0.55 * out) * (0.8 + 0.4 * hash(seed + i));
        c.save();
        c.translate(Math.cos(a) * d, Math.sin(a) * d * 0.44 - u * 16 * out);
        c.scale(i % 2 ? s : -s, s);
        c.drawImage(img, b[0], b[1], b[2], b[3]);
        c.restore();
      }
      c.globalAlpha = base;
    }
    puffs(c, age, 0.5, u, 7, '#efe2cc', 70, seed + 102);
    sparks(c, age, u, 'shard', ['#fff4da', '#e2c896', GOLD], 8, 380, 7.4, 1.05, 620, seed + 103); // chips of horn
    sparks(c, age, u, 'flame', ['#ffb01e', '#ff7a10'], great ? 8 : 5, 330, 3.6, 1, 60, seed + 104);
  },
} satisfies SkinModule;
