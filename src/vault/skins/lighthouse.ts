import { flash, settle, shock, sinceBlow, wasFine } from './_beats';
import {
  additive, at, clamp, drift, free, glints, hash, head, headPart, puffs, rays, soft, sparks, TAU, TRAIL, tuck, twinkle, type Ctx, type SkinModule,
} from './_kit';
import meta from './lighthouse.meta';

/** The lamp. */
const LX = 6;
const LY = -140;

/** One arm of the light: `reach` long, to the side of `dir`; it widens and dies away. */
function beam(c: Ctx, x: number, y: number, reach: number, wide: number, tilt: number, alpha: number): void {
  if (Math.abs(reach) < 4 || alpha < 0.02) return;
  const base = c.globalAlpha;
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  for (const [w, a, color] of [[1, 0.34, '#ffcf5c'], [0.5, 0.42, '#fff4c4']] as const) {
    const g = c.createLinearGradient(0, 0, reach, 0);
    g.addColorStop(0, color);
    g.addColorStop(0.45, `${color}88`);
    g.addColorStop(1, `${color}00`);
    c.globalAlpha = base * alpha * a;
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(0, -3 * w);
    c.lineTo(reach, -wide * w);
    c.lineTo(reach, wide * w);
    c.lineTo(0, 3 * w);
    c.fill();
  }
  c.restore();
  c.globalAlpha = base;
}

export default {
  def: { id: 'lighthouse', name: 'Lantern Keep', rarity: 'EPIC', blurb: 'It has never lost a ship.' },
  meta,
  voice: 'stone',
  motes: 'bubble',
  trail: TRAIL(['#0c3c9c', '#20b8e0', '#ffe48a', '#fffbe8'], 'drop', 20, 1.3, 0.22, 0.44),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 1.366 : p.t; // at rest the lamp looks at the viewer
    const since = sinceBlow(p);
    tuck(p, 5);
    // the lamp turns; after a Perfect it races once or twice round before it finds its pace again
    const turn = run * 1.15 + (wasFine(p) ? settle(since, 1.5) * TAU * 2 : 0);
    const arms = (front: boolean): void => {
      additive(c, () => {
        for (const side of [0, Math.PI]) {
          const a = turn + side;
          if (Math.sin(a) > 0 !== front) continue;
          const cos = Math.cos(a);
          beam(c, LX, LY, cos * 96 * (cos > 0 ? 0.6 + 0.4 * p.spread : 1), 15 + 9 * Math.abs(Math.sin(a)), Math.sin(a) * 0.1 * Math.sign(cos), 0.95);
        }
      });
    };
    if (!p.ghost) {
      // dusk behind it, so that the light has something to shine in
      soft(c, 0, -104, 96, '#0a2464', 0.55);
      if (!p.still) {
        // two gulls ride the wind round the tower
        for (let i = 0; i < 2; i++) {
          const a = run * (0.5 + 0.13 * i) + i * 2.6;
          if (Math.sin(a) > 0) continue;
          free(p, 'gull', LX + Math.cos(a) * 46 * (0.8 + 0.2 * p.spread), LY + 8 + i * 13 + Math.sin(a * 2) * 5, 0.1 * Math.sin(a * 3), (Math.sin(a) < 0 ? -1 : 1) * 0.46, 0.46 * (0.8 + 0.2 * Math.sin(run * 6 + i)));
        }
      }
      arms(false);
    }
    at(p, 'haft');
    head(p, () => headPart(p, 3.6));
    if (p.ghost) return;
    arms(true);
    additive(c, () => {
      const facing = Math.max(0, Math.sin(turn) ** 2 - 0.82) / 0.18;
      soft(c, LX, LY, 20 + 16 * facing, '#ffd050', 0.75);
      soft(c, LX, LY, 9 + 5 * facing, '#ffffff', 0.7);
      // the sea catches the light and heaves
      for (let i = 0; i < 5; i++) {
        soft(c, -27 + i * 13.5 + Math.sin(run * 0.9 + i) * 4, -68 + Math.sin(run * 1.7 + i * 1.9) * 3, 8, '#8cf4ff', 0.24 + 0.16 * Math.sin(run * 2.3 + i * 2));
      }
    });
    if (!p.still) {
      twinkle(c, LX, LY, 15 * Math.max(0, Math.sin(turn) ** 2 - 0.86) / 0.14, '#ffe9a0', 0.9);
      for (let i = 0; i < 2; i++) {
        const a = run * (0.5 + 0.13 * i) + i * 2.6;
        if (Math.sin(a) <= 0) continue;
        free(p, 'gull', LX + Math.cos(a) * 46 * (0.8 + 0.2 * p.spread), LY + 8 + i * 13 + Math.sin(a * 2) * 5, 0.1 * Math.sin(a * 3), 0.58, 0.58 * (0.8 + 0.2 * Math.sin(run * 6 + i)));
      }
    }
    drift(p, 8, 0, -66, 78, 10, 24, 0.5, '#d8fbff', 1.2, 74);
    glints(p, [[-44, -90], [34, -92], [6, -164], [-20, -64]], 6.5, '#fff0b8');
  },
  impact(c, seed, age, u) {
    flash(c, age, u, '#ffe28a');
    shock(c, age, u, 0.65, 24, 240, 8, '#20b8e0');
    shock(c, age - 0.1, u, 0.6, 20, 190, 5, '#ffffff');
    // the storm sea breaks over the bench: two rollers run outward and throw foam
    if (age < 0.85) {
      const k = 1 - age / 0.85;
      const out = 1 - k ** 2.4;
      for (const side of [-1, 1]) {
        for (let i = 0; i < 9; i++) {
          const x = side * u * (18 + (170 * out * (i + 2)) / 10);
          const h = u * (66 - i * 2.5) * Math.sin(Math.min(1, age / 0.8) * Math.PI) * (0.55 + 0.45 * Math.sin(i * 0.9 + 1));
          soft(c, x, u * 14 - h * 0.35, u * 24, '#0c58b8', k * 0.75);
          soft(c, x, u * 8 - h * 0.7, u * 17, '#2cc4e4', k * 0.85);
          soft(c, x + side * u * 6, -h, u * (7 + 5 * hash(seed + i)), '#ffffff', k);
        }
      }
      additive(c, () => {
        // and the lamp sweeps once over the rock
        const a = -0.5 + age * 5.4;
        const glow = clamp((0.7 - age) / 0.35, 0, 1);
        beam(c, 0, -u * 20, Math.cos(a) * u * 250, u * 44, -0.35 * Math.cos(a), glow);
        beam(c, 0, -u * 20, -Math.cos(a) * u * 250, u * 44, 0.35 * Math.cos(a), glow);
        rays(c, 0, -u * 20, u * 14, u * 120, 8, '#ffd868', glow * 0.6, age);
      });
    }
    puffs(c, age, 0.7, u, 6, '#d8f8ff', 104, seed + 21);
    sparks(c, age, u, 'drop', ['#20b8e0', '#a8f4ff', '#ffffff'], 18, 380, 6, 1, 600, seed + 22);
  },
} satisfies SkinModule;
