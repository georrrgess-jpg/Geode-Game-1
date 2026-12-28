import {
  additive, at, clamp, drift, free, hash, head, headPart, heat, HY, mood, pic, puffs, ring, scatter, shine, slam, soft,
  sparks, swung, TAU, TRAIL, tuck, type Ctx, type SkinModule,
} from './_kit';
import meta from './coralcrown.meta';

const TEAL = '#2cd8c4';
const CORAL = '#ff6a5e';
/** Tips of the red coral that light up, left to right. */
const TIPS: ReadonlyArray<readonly [number, number]> = [
  [-42, -106], [-35, -119], [-22, -118], [-14, -128], [-2, -131], [11, -132], [20, -123], [29, -120], [40, -114], [47, -106],
];
/** Anemones: x, y, lean, size. */
const ANEMONES: ReadonlyArray<readonly [number, number, number, number]> = [[-20.2, -94.6, -0.24, 0.8], [27.1, -93.4, 0.24, 0.68]];

/** A small crystal of coral pink that grows out of the bench and bursts. */
function spike(c: Ctx, x: number, y: number, h: number, w: number, lean: number): void {
  if (!(h > 0.5)) return;
  const tx = x + lean * h;
  const ty = y - h;
  const sx = x + lean * h * 0.62;
  const sy = y - h * 0.62;
  const face = (color: string, a: number, b: number): void => {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(x + a * w * 0.7, y);
    c.lineTo(sx + a * w, sy);
    c.lineTo(tx, ty);
    c.lineTo(sx + b * w, sy);
    c.lineTo(x + b * w * 0.7, y);
    c.closePath();
    c.fill();
  };
  face('#c02a58', -1.12, 1.12);
  face('#ff8a86', -0.92, -0.1);
  face('#ffd2c4', -0.1, 0.34);
  face('#f0506a', 0.34, 0.92);
}

export default {
  def: { id: 'coralcrown', name: 'Reef Crown', rarity: 'EPIC', blurb: 'The tide brought it back.' },
  meta,
  voice: 'stone',
  motes: 'bubble',
  half: 56,
  trail: TRAIL(['#065a78', '#12a8a8', '#8cf4e0', '#f4fffa'], 'bubble', 22, 1.26, 0.22, 0.46),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 0 : p.t;
    tuck(p, 6);
    const since = p.menu || p.still ? 99 : mood.since;
    const shut = Math.max(p.flash, p.down * 0.6, clamp(1 - since / 0.9, 0, 1)); // the reef pulls in at a blow
    const fresh = mood.fine ? clamp(1 - since / 0.9, 0, 1) : 0;
    const swell = Math.sin(run * 1.3);
    if (!p.ghost) {
      soft(c, 2, -92, 96, '#04384a', 0.5);
      additive(c, () => soft(c, 2, -104, 78, TEAL, 0.24 + 0.05 * swell + 0.2 * fresh));
    }
    // the fish goes round the coral; startled, he keeps behind it
    const a = run * 0.75 + 0.6;
    const wide = 58 * (0.8 + 0.2 * p.spread) * (1 - 0.72 * shut);
    const fx = 2 + Math.cos(a) * wide;
    const fy = -120 + Math.sin(a) * 9 + Math.sin(run * 2.3) * 2.4 + shut * 9;
    const near = Math.sin(a) > 0 && shut < 0.25;
    const fish = (): void => {
      if (p.ghost) return;
      // he turns by growing thin, as a fish seen edge on does
      const way = Math.sin(a);
      free(p, 'fish', fx, fy, Math.sin(run * 5) * 0.05, clamp(way * 4, -1, 1) * (0.86 + 0.14 * way), 0.86 + 0.14 * way);
    };
    if (!near) fish();
    at(p, 'haft');
    head(p, () => {
      swung(p, 'crown', 0.4, -90, 0.014 * swell + p.flash * 0.05 * Math.sin(run * 55), 1 + 0.008 * swell, 1 + 0.014 * swell - 0.04 * p.flash);
      heat(p, 'crown');
      headPart(p, 3.8);
      ANEMONES.forEach(([x, y, lean, k], i) => {
        const wave = Math.sin(run * 1.9 + i * 2.2);
        const open = 1 - 0.62 * shut;
        free(p, 'anemone', x, y + (1 - open) * 5 * k, lean + wave * 0.1, k * open * (1 + 0.05 * wave), k * (1 - 0.22 * shut) * (1 - 0.04 * wave));
      });
      free(p, 'pearl', 4.7, -79.3, 0, 1 + 0.02 * swell + 0.1 * fresh);
      if (p.ghost) return;
      shine(p, 'pearl', 3.1);
      additive(c, () => {
        soft(c, 4.7, -79.3, 17 + 10 * fresh, '#ff7ab0', 0.12 + 0.06 * swell + 0.4 * fresh);
        // light walks along the tips, and all of them answer a Perfect
        TIPS.forEach(([x, y], i) => {
          const lit = Math.max(fresh, clamp(Math.sin(run * 1.8 - i * 0.62) * 1.6 - 0.5, 0, 1));
          soft(c, x, y, 7 + 5 * lit, i % 2 ? '#ff9a6a' : '#ff6a8c', 0.1 + 0.62 * lit);
        });
      });
    });
    if (near) fish();
    if (p.ghost || p.still) return;
    // bubbles rise from the reef in small strings
    c.strokeStyle = '#d8fff8';
    const base = c.globalAlpha;
    for (let i = 0; i < 8; i++) {
      const u = (run * (0.26 + 0.1 * hash(i * 3.3)) + hash(i * 1.7)) % 1;
      const x = -46 + 96 * hash(i * 5.9) + Math.sin(u * 9 + i) * 3;
      const y = -96 - u * 52;
      const r = (1.4 + 2 * hash(i * 2.1)) * (0.6 + 0.4 * u);
      c.globalAlpha = base * Math.sin(u * Math.PI) * 0.85;
      c.lineWidth = 0.7;
      c.beginPath();
      c.arc(x, y, r, 0, TAU);
      c.stroke();
      soft(c, x - r * 0.35, y - r * 0.35, r * 0.7, '#ffffff', 0.9);
    }
    c.globalAlpha = base;
    drift(p, 5, 0, HY, 90, 40, 26, 0.24, '#8cf4e0', 1.2, 131);
  },
  impact(c, seed, age, u) {
    const great = mood.fine;
    slam(c, age, u, '#5cf0dc', great ? 118 : 104);
    if (age < 0.75) {
      const k = 1 - age / 0.75;
      const out = 1 - k ** 3;
      additive(c, () => soft(c, 0, 0, u * (50 + 90 * out), '#12a8a8', k * 0.6));
      // a wave runs out over the bench: water, then foam on its lip
      const r = u * (30 + 150 * out);
      ring(c, 0, u * 9, r * 0.9, u * 16 * k, '#12a0b4', k * 0.7, 0.44);
      ring(c, 0, u * 9, r, u * 6 * k, '#8cf4e0', k, 0.44);
      const base = c.globalAlpha;
      c.globalAlpha = base * Math.min(1, k * 1.7);
      c.fillStyle = '#f2fffb';
      c.beginPath();
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * TAU + hash(i) * 0.2;
        const d = r * (1 + 0.05 * hash(seed + i));
        const w = u * (2.4 + 3.6 * hash(seed + i * 3)) * (0.4 + 0.6 * k);
        const x = Math.cos(a) * d;
        const y = u * 9 + Math.sin(a) * d * 0.44 - w * 0.6;
        c.moveTo(x + w, y);
        c.arc(x, y, w, 0, TAU);
      }
      c.fill();
      c.globalAlpha = base;
    }
    puffs(c, age, 0.45, u, 7, '#d8fff6', 66, seed + 132);
    // six crystals of coral grow at a Perfect, and shatter
    if (great) {
      if (age < 0.4) {
        const grow = 1 - (1 - clamp(age / 0.2, 0, 1)) ** 3;
        for (let i = 0; i < 6; i++) {
          // on an arc round the front of the rock
          const a = Math.PI * (0.05 + i * 0.18);
          const tall = u * (46 + 18 * hash(i * 3.7));
          spike(c, Math.cos(a) * u * 106, u * 14 + Math.sin(a) * u * 34, tall * grow, u * 10 * (0.5 + 0.5 * grow), Math.cos(a) * 0.36);
        }
      } else {
        for (const side of [-1, 1]) {
          c.save();
          c.translate(side * u * 84, u * 2);
          sparks(c, age - 0.4, u, 'shard', ['#ff8a86', '#ffd2c4', '#f0506a'], 6, 250, 6, 0.7, 520, seed + side);
          c.restore();
        }
      }
    }
    // the lodgers leap out of the wave
    const img = pic('coralcrown', 'fish');
    const b = meta.parts.fish;
    if (img && b && age < 0.95) {
      const base = c.globalAlpha;
      c.globalAlpha = base * clamp((0.95 - age) * 6, 0, 1);
      const n = great ? 3 : 1;
      for (let i = 0; i < n; i++) {
        const dir = (seed + i) % 2 ? 1 : -1;
        const vx = u * (90 + 50 * i) * dir;
        const vy = -u * (330 - 50 * i);
        const t = age;
        const s = u * (1.35 - 0.22 * i);
        c.save();
        c.translate(vx * t + dir * u * 20 * i, vy * t + 360 * u * t * t);
        c.rotate(Math.atan2(vy + 720 * u * t, Math.abs(vx)) * dir);
        c.scale(-dir * s, s); // the picture swims to the left
        c.drawImage(img, b[0], b[1], b[2], b[3]);
        c.restore();
      }
      c.globalAlpha = base;
    }
    // bubbles wobble upwards while everything else falls
    if (age < 1.12) {
      const k = 1 - age / 1.12;
      for (let i = 0; i < 8; i++) {
        const x = u * (hash(seed + i) - 0.5) * 210 * (0.5 + age) + Math.sin(age * 9 + i) * u * 5;
        const y = u * 6 - u * (50 + 130 * hash(seed + i * 3.1)) * age;
        const r = u * (4 + 7 * hash(seed + i * 1.7));
        const base = c.globalAlpha;
        c.globalAlpha = base * Math.min(1, k * 2);
        c.strokeStyle = '#c8fff4';
        c.lineWidth = u * 1.6;
        c.beginPath();
        c.arc(x, y, r, 0, TAU);
        c.stroke();
        soft(c, x - r * 0.35, y - r * 0.35, r * 0.6, '#ffffff', 0.95);
        c.globalAlpha = base;
      }
    }
    scatter(0, 0, age, 0.8, 9, 360 * u, 760 * u, seed + 133, (x, y, k) => soft(c, x, y, u * 8 * (0.4 + 0.6 * k), '#8cf4e0', k)); // spray
    if (!great) sparks(c, age, u, 'shard', [CORAL, '#ffb09a'], 6, 320, 5.4, 0.9, 620, seed + 134);
  },
} satisfies SkinModule;
