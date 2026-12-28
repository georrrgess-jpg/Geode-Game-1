import {
  additive, at, clamp, glints, hash, head, headPart, heat, rays, ring, shine, slam, soft, sparks, TAU, TRAIL, type Ctx,
  type SkinModule,
} from './_kit';
import meta from './rocketfist.meta';

/** The rocket's bells (x, y, half-width), the gantry's countdown lamps, and how far the glove shoots out (art/skins4.py). */
const NOZZLES: ReadonlyArray<readonly [number, number, number]> = [[51, -80, 9.4], [46.5, -66.9, 5.4]];

const LAMPS: ReadonlyArray<readonly [number, string]> = [[-33.2, '#ff3a1e'], [-22, '#ffb01e'], [-10.8, '#6cff2a']];

const PUNCH = 9;

const JET = ['#ff5a10', '#ffb41e', '#fff8d0'] as const;

/** A rocket's flame running off to the right: three nested tongues, hottest inside. */
function jet(c: Ctx, x: number, y: number, len: number, w: number, t: number): void {
  const lick = 1 + 0.12 * Math.sin(t * 47) + 0.08 * Math.sin(t * 71 + 1);
  for (let i = 0; i < 3; i++) {
    const far = len * (1 - i * 0.28) * lick;
    const h = w * (1 - i * 0.25);
    c.fillStyle = JET[i]!;
    c.beginPath();
    c.moveTo(x, y - h);
    c.quadraticCurveTo(x + far * 0.45, y - h * 1.35, x + far, y + Math.sin(t * 33 + i) * w * 0.2);
    c.quadraticCurveTo(x + far * 0.45, y + h * 1.35, x, y + h);
    c.fill();
  }
}

export default {
  def: { id: 'rocketfist', name: 'Rocket Fist', rarity: 'LEGENDARY', blurb: 'Three, two, one.', order: 26 },
  meta,
  voice: 'metal',
  motes: 'star',
  half: 56,
  trail: TRAIL(['#3f9a08', '#9cf52a', '#ffb02a', '#fffbe0'], 'flame', 32, 1.32, 0.26, 0.42),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 0 : p.t;
    // three lamps count down; on show the launch follows, in play the swing is the launch
    const beat = (run * 1.15) % 6.4;
    const show = p.menu && !p.still ? clamp((beat - 3.3) / 0.2, 0, 1) * clamp((5.5 - beat) / 0.5, 0, 1) : 0;
    const burn = Math.max(show, p.still ? 0 : clamp(p.down * 1.7, 0, 1));
    const punch = Math.max(show, clamp((p.down - 0.35) / 0.45, 0, 1));
    const hum = burn > 0 ? Math.sin(run * 63) * 0.7 * burn : 0;
    if (!p.ghost) {
      soft(c, 0, -84, 108, '#0c2c66', 0.46);
      additive(c, () => soft(c, 44, -78, 50 + 34 * burn, '#ff8a1e', 0.24 + 0.5 * burn));
      for (let i = 0; i < NOZZLES.length; i++) {
        const [x, y, w] = NOZZLES[i]!;
        if (burn > 0.02) jet(c, x - 3, y + hum, (i ? 34 : 60) * burn * (p.menu ? 0.55 : 1), w * (0.7 + 0.3 * burn), run + i); // a portrait has less room
        if (p.still) continue;
        // between launches it smokes a little
        for (let j = 0; j < 3; j++) {
          const u = (run * 0.4 + j / 3 + i * 0.17) % 1;
          soft(c, x + 1 + u * 12 * p.spread, y - u * 27, 2.6 + u * 8, '#f4f8ff', Math.sin(u * Math.PI) * 0.6 * (1 - burn));
        }
      }
    }
    at(p, 'haft');
    if (!p.ghost) {
      LAMPS.forEach(([y, color], i) => {
        const lit = burn > 0.3 || p.still ? 1 : clamp((beat - i - 0.3) * 6, 0, 1) * clamp((6 - beat) * 4, 0, 1);
        additive(c, () => soft(c, 0, y, 7.5, color, 0.12 + 0.88 * lit));
        soft(c, 0, y, 2, '#ffffff', 0.85 * lit);
      });
    }
    head(p, () => {
      c.save();
      c.translate(0, hum + Math.sin(run * 2.2) * 0.7);
      headPart(p, 3.2);
      // the glove shoots out on its bellows
      c.translate(-PUNCH * punch + Math.sin(run * 2.2 + 1) * 0.5, 0);
      at(p, 'fist');
      if (!p.ghost) shine(p, 'fist', 3.2);
      heat(p, 'fist');
      c.restore();
    });
    if (p.ghost) return;
    glints(p, [[-4, -94], [-50, -96], [38, -118], [-24, -88], [34, -46], [0, 16]], 7, '#eaffc0');
  },
  impact(c, _seed, age, u) {
    slam(c, age, u, '#ffb42a', 132);
    if (age < 0.8) {
      const k = 1 - age / 0.8;
      const out = 1 - k ** 4;
      additive(c, () => {
        rays(c, 0, 0, u * 16, u * (80 + 230 * out), 12, '#a4ff2e', k * 0.9, age * 0.8);
        rays(c, 0, 0, u * 16, u * (50 + 170 * out), 10, '#ffb42a', k, -age * 1.2 + 0.2);
        soft(c, 0, 0, u * (50 + 80 * out), '#ff8a1e', k * 0.7);
      });
      // a shock cone: hoops of air driven on ahead of the glove, each wider than the last
      for (let i = 0; i < 3; i++) {
        const v = clamp((age - i * 0.05) / 0.42, 0, 1);
        if (v <= 0 || v >= 1) continue;
        const far = 1 - (1 - v) ** 2;
        ring(c, -u * (12 + (70 + 46 * i) * far), -u * (6 + 12 * far), u * (7 + 15 * far), u * 6 * (1 - v), i % 2 ? '#a4ff2e' : '#ffffff', 1 - v, 2.7);
      }
      // the smoke ring rolls out over the bench
      const n = 16;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + 0.2 * hash(i);
        const d = u * (36 + 170 * out) * (0.92 + 0.16 * hash(i * 2.3));
        soft(c, Math.cos(a) * d, u * 12 + Math.sin(a) * d * 0.4, u * (20 + 24 * out) * (0.8 + 0.4 * hash(i * 5.1)), '#f4f8ff', k * 0.8);
      }
    }
    sparks(c, age, u, 'shard', ['#9cf52a', '#ffffff', '#ff8a1e', '#ffd84a'], 28, 400, 4.6, 1.0, 620, 81);
    additive(c, () => sparks(c, age, u, 'flame', ['#ff7a14', '#ffc83c'], 18, 340, 3.6, 0.85, 200, 82));
    sparks(c, age, u, 'star', ['#c8ff5a', '#ffffff', '#ffd84a'], 14, 330, 4.4, 0.95, 140, 83);
  },
} satisfies SkinModule;
