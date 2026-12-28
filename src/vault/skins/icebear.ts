import {
  additive, at, clamp, debris, drift, glints, hash, head, headPart, mood, pic, puffs, ring, soft, sparks, swung, TRAIL, type Ctx, type Paint,
  type SkinModule,
} from './_kit';
import meta from './icebear.meta';

const ease = (x: number): number => { const k = clamp(x, 0, 1); return k * k * (3 - 2 * k); };

/** The roar at a Perfect, 0..1: jaws open at once and stay open until the hammer swings back from under the grade word. In the menu he shows it now and then. */
function roaring(p: Paint): number {
  if (p.still) return 0;
  const age = p.menu ? p.t % 6 - 3.6 : mood.fine ? mood.since : 99;
  return age < 0 ? 0 : ease(age / 0.1) * (1 - ease((age - 1) / 0.2));
}

/** He shakes the snow off after a blow, and every so often for no reason. */
function shaking(p: Paint): number {
  if (p.still) return 0;
  const age = !p.menu && mood.since < 2.2 ? mood.since - (mood.fine ? 1.3 : 0.45) : (p.t + 3) % 7.5 - 6.6;
  return age > 0 && age < 0.75 ? Math.sin((age / 0.75) * Math.PI) : 0;
}

/** Six points of ice stand up round a Perfect and burst after 0.4 s. */
function icicles(c: Ctx, age: number, u: number): void {
  const img = pic('icebear', 'shard');
  const b = meta.parts.shard;
  if (!img || age > 0.42) return;
  for (let i = 0; i < 6; i++) {
    // they rise one after the other, from the blow outwards
    const side = i % 2 ? 1 : -1;
    const step = i >> 1;
    const grown = 1 - (1 - clamp((age - step * 0.035) / 0.12, 0, 1)) ** 3;
    const s = u * (1.5 - 0.3 * step) * grown;
    if (s <= 0) continue;
    c.save();
    c.translate(side * u * (22 + step * 25), u * 12);
    c.rotate(side * (0.16 + step * 0.2));
    c.drawImage(img, b[0] * s, b[1] * 2 * s, b[2] * s, b[3] * s);
    c.restore();
  }
}

export default {
  def: { id: 'icebear', name: 'Bear of the North', rarity: 'EPIC', blurb: 'Hugs hurt a little.' },
  meta,
  voice: 'beast',
  motes: 'snow',
  trail: TRAIL(['#1a6fc4', '#7fd4ff', '#f4fcff'], 'snow', 18, 1.2, 0.2, 0.5),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 0 : p.t;
    const roar = roaring(p);
    const shake = shaking(p);
    const age = p.menu || p.still ? 99 : mood.since;
    if (!p.ghost) soft(c, 0, -90, 78, '#2f9ce8', 0.26 + 0.04 * Math.sin(run * 1.4));
    at(p, 'haft');
    head(p, () => headPart(p, 4));
    // the bear stands on the drum and hops when it is struck
    const hop = age < 0.32 ? -5 * Math.sin((age / 0.32) * Math.PI) : 0;
    const lean = -0.07 * ease((p.down - 0.1) / 0.6);
    c.save();
    c.translate(6, -100 + hop);
    c.rotate(lean + Math.sin(run * 44) * 0.045 * shake);
    c.scale(1, 1 + 0.012 * Math.sin(run * 1.9));
    c.translate(-6, 100);
    at(p, 'bear');
    // the paw is raised as the hammer comes down and slaps with it; at rest it taps twice
    const tap = (run + 1.4) % 5.2;
    const idle = tap < 1.1 ? Math.max(0, Math.sin((tap / 1.1) * Math.PI * 4)) * 0.28 : 0;
    const raise = p.still ? 0 : Math.max(idle, 0.95 * ease(p.down / 0.4) * (age < 0.12 ? 0 : 1), 0.5 * roar);
    swung(p, 'paw', -4.5, -116, raise);
    swung(p, 'scarf', -1, -113, Math.sin(run * 1.8) * 0.07 - 0.5 * ease(p.down / 0.7) + Math.sin(run * 38) * 0.2 * shake, 1, 1 + 0.03 * Math.sin(run * 2.6));
    const nod = Math.sin(run * 1.25) * 0.045 + Math.sin(run * 44 + 0.9) * 0.12 * shake;
    if (roar > 0.25) swung(p, 'roar', -8, -124, 0.05 + 0.03 * Math.sin(run * 50) * roar, 0.96 + 0.1 * roar);
    else swung(p, 'face', -8, -124, nod);
    c.restore();
    if (p.ghost || p.still) return;
    if (roar > 0) {
      // his breath, and no sound at all
      for (let i = 0; i < 6; i++) {
        const u = (run * 2.4 + i / 6) % 1;
        soft(c, -36 - u * 46, -124 + u * 12 + (hash(i * 3.1) - 0.5) * 26 * u, 4 + 13 * u, '#dff4ff', roar * (1 - u) * 0.55);
      }
    }
    if (shake > 0) {
      for (let i = 0; i < 12; i++) {
        const u = (run * 2.1 + hash(i * 5.7)) % 1;
        const side = i % 2 ? 1 : -1;
        soft(c, 2 + side * (18 + 34 * u), -124 + (hash(i * 2.9) - 0.5) * 34 + 30 * u * u, 2.6 * (1 - u * 0.5), '#f4fbff', shake * (1 - u));
      }
    }
    drift(p, 7, 0, -92, 100, 60, -26, 0.24, '#e6f7ff', 1.4, 96);
    glints(p, [[-50, -92], [-33, -103], [4, -92], [33, -100], [22, -74]], 5.5, '#c8f0ff');
  },
  impact(c, seed, age, u) {
    const fine = mood.fine;
    if (age < 0.18) additive(c, () => soft(c, 0, 0, u * 48, '#7fd0ff', 0.35 * (1 - age / 0.18)));
    if (age < 0.6) {
      const k = 1 - age / 0.6;
      const out = 1 - k ** 3;
      ring(c, 0, u * 10, u * (24 + 130 * out), u * 6 * k, '#58b8f2', k, 0.36);
      // a wall of snow runs outwards along the bench
      const r = u * (22 + 116 * out);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + 0.2;
        soft(c, Math.cos(a) * r, u * 10 + Math.sin(a) * r * 0.36 - u * 12 * Math.sin(out * Math.PI), u * (9 + 9 * out), '#eef8ff', k * 0.85);
      }
    }
    if (fine) {
      icicles(c, age, u);
      if (age >= 0.4) sparks(c, age - 0.4, u, 'shard', ['#8adcff', '#2f9ce8', '#eefaff'], 12, 310, 4.6, 0.7, 540, seed + 97);
    } else puffs(c, age, 0.5, u, 5, '#e6f5ff', 58, seed + 95);
    debris(c, 'icebear', 'shard', age, u, fine ? 3 : 5, 310, 0.6, 0.95, seed + 98);
    sparks(c, age, u, 'snow', ['#bfe9ff', '#7fd0ff'], 8, 250, 4.6, 1.05, 190, seed + 99);
  },
} satisfies SkinModule;
