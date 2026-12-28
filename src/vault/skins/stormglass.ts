import {
  additive, at, bolt, free, hash, head, headPart, mood, pic, ring, slam, soft, sparks, TAU, TRAIL, type SkinModule,
} from './_kit';
import { crystals, whirl } from './_ringing';
import meta from './stormglass.meta';

// the window in the glass
const X = 5;
const Y = -85;
/** Clouds: height, size, share of a turn. They circle inside the bottle, far ones drawn first. */
const CLOUDS = [[-13, 0.66, 0], [-9, 0.76, 0.42], [2, 0.7, 0.2], [6, 0.9, 0.62], [9, 0.84, 0.84]] as const;
const HUB_Y = -130;

export default {
  def: { id: 'stormglass', name: 'Storm in a Bottle', rarity: 'EPIC', blurb: 'Forecast: loud.' },
  meta,
  voice: 'glass',
  motes: 'spark',
  trail: TRAIL(['#28506e', '#ffc044', '#fff8dc'], 'bolt', 14, 1.2, 0.2, 0.5),
  draw(p) {
    const c = p.ctx;
    const t = p.t;
    const hit = p.still ? 99 : mood.since;
    // a stroke of lightning every 1.5 s, up at once and gone softly, and a long one with each blow
    const beat = (t * 0.66) % 1;
    const lit = p.still ? 0.8 : hit < 0.45 ? 1 - hit : beat < 0.03 ? beat / 0.03 : beat < 0.2 ? 1 - ((beat - 0.03) / 0.17) ** 2 : 0;
    // between strokes the storm keeps a warm light of its own
    const ember = p.still ? 0.8 : 0.8 + 0.12 * Math.sin(t * 1.3);
    if (!p.ghost) {
      soft(c, X, Y, 78, '#16384e', 0.4);
      soft(c, X, Y, 66, '#ffc860', 0.2 + 0.24 * lit);
    }
    at(p, 'haft');
    // the wind meter on the mast, three arms
    if (!p.ghost) {
      const w = t * 2.1 + whirl(2, 1.6);
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < 3; i++) {
          const a = w + (i * TAU) / 3;
          const near = Math.sin(a);
          if (near > 0 !== (pass === 1)) continue;
          const x = 6 + Math.cos(a) * 21;
          const y = HUB_Y + near * 3.4;
          c.lineCap = 'round';
          for (const [color, wide] of [['#2a130c', 4], ['#ffd878', 2.3]] as const) {
            c.strokeStyle = color;
            c.lineWidth = wide;
            c.beginPath();
            c.moveTo(6, HUB_Y);
            c.lineTo(x, y);
            c.stroke();
          }
          const k = 0.92 + near * 0.1;
          free(p, 'cup', x, y, 0, (Math.cos(a) < 0 ? -1 : 1) * k, k);
        }
      }
    }
    head(p, () => {
      headPart(p, 4.4);
      if (p.ghost) return;
      c.save();
      c.beginPath();
      c.ellipse(X, Y, 24.5, 25.5, 0, 0, TAU);
      c.clip();
      const turn = t * 0.75 + whirl(1, 1.3);
      const cloud = (front: boolean): void => {
        for (let i = 0; i < CLOUDS.length; i++) {
          const [dy, size, share] = CLOUDS[i]!;
          const a = turn + share * TAU;
          const depth = Math.sin(a);
          if (depth > 0 !== front) continue;
          const k = size * (0.88 + 0.16 * depth);
          c.globalAlpha *= front ? 1 : 0.72;
          free(p, 'puff', X + Math.cos(a) * 17, Y + dy + depth * 2, 0, i % 2 ? -k : k, k);
          c.globalAlpha /= front ? 1 : 0.72;
        }
      };
      soft(c, X, Y + 5, 34, '#ffc45c', ember);
      cloud(false);
      additive(c, () => soft(c, X, Y + 3, 27, '#ffb648', 0.6 * ember));
      if (!p.still) {
        c.strokeStyle = '#bfe8f4';
        c.lineWidth = 0.8;
        c.beginPath();
        for (let i = 0; i < 12; i++) {
          const u = (t * 1.5 + hash(i * 3.7)) % 1;
          const x = X - 24 + i * 4.4 - u * 5;
          c.moveTo(x, Y - 4 + u * 28);
          c.lineTo(x - 1, Y + 1 + u * 28);
        }
        c.stroke();
      }
      if (lit > 0) {
        additive(c, () => soft(c, X, Y - 4, 27, '#ffd070', 0.55 * lit));
        const step = p.still ? 3 : Math.floor(t * 0.66) * 3 + (beat > 0.09 ? 1 : 0) + (hit < 0.45 ? Math.floor(t * 9) : 0);
        bolt(c, X + 5 - hash(step) * 9, Y - 17, X - 6 + hash(step + 4) * 12, Y + 23, step, 2.1, '#ffbe3c', lit);
      }
      cloud(true);
      if (lit > 0) additive(c, () => soft(c, X, Y + 2, 24, '#ffca68', 0.3 * lit));
      c.restore();
      at(p, 'glass');
    });
    crystals(p, ['#8a5208', '#ffc53f', '#fff6cc'], X - 8, -80, 48, 42);
  },
  impact(c, seed, age, u) {
    slam(c, age, u, '#ffd98a', 100);
    const img = pic('stormglass', 'puff');
    const box = meta.parts.puff;
    // the weather gets out: four clouds roll away
    if (img && age < 0.95) {
      const k = age / 0.95;
      const out = 1 - (1 - k) ** 3;
      const base = c.globalAlpha;
      c.globalAlpha = base * Math.min(1, (1 - k) * 1.7);
      for (let i = 0; i < 4; i++) {
        const side = i % 2 ? 1 : -1;
        const s = u * (1.3 + 0.9 * out) * (i < 2 ? 1 : 0.7);
        const x = side * u * (34 + (i < 2 ? 105 : 62) * out);
        const y = u * ((i < 2 ? 4 : -34) - 34 * out);
        c.drawImage(img, x - (box[2] * s) / 2, y - (box[3] * s) / 2, box[2] * s, box[3] * s);
      }
      c.globalAlpha = base;
    }
    // short pale gold bolts
    if (age < 0.34) {
      const k = 1 - age / 0.34;
      additive(c, () => {
        const step = seed * 9 + Math.floor(age * 26);
        for (let i = 0; i < 5; i++) {
          const a = -Math.PI * (0.08 + 0.21 * i) + (hash(step + i) - 0.5) * 0.3;
          bolt(c, Math.cos(a) * u * 26, Math.sin(a) * u * 20, Math.cos(a) * u * 128, Math.sin(a) * u * 104, step + i * 5, u * 2.6, '#ffc44a', k);
        }
        if (mood.fine) bolt(c, u * 40, u * -260, 0, 0, step + 40, u * 5, '#ffc44a', k);
      });
    }
    // a ring of rain comes down round the rock
    if (age > 0.12) {
      const k = Math.min(1, (age - 0.12) / 0.9);
      const base = c.globalAlpha;
      c.strokeStyle = '#d4f2fc';
      c.lineWidth = u * 2.6;
      c.lineCap = 'round';
      c.globalAlpha = base * (1 - k) * 0.9;
      c.beginPath();
      for (let i = 0; i < 14; i++) {
        const a = (i * TAU) / 14 + seed;
        const fall = Math.min(1, (age - 0.12) * 3.4 - hash(i + seed) * 0.9);
        if (fall <= 0 || fall >= 1) continue;
        const x = Math.cos(a) * u * 122;
        const y = Math.sin(a) * u * 44 + u * 30 - (1 - fall) * u * 170;
        c.moveTo(x, y);
        c.lineTo(x + u * 3, y - u * 17);
      }
      c.stroke();
      c.globalAlpha = base;
      ring(c, 0, u * 30, u * (70 + 70 * k), u * 3.4 * (1 - k), '#9fdcee', 1 - k, 0.36);
    }
    sparks(c, age, u, 'bolt', ['#ffd060', '#fff0b4'], 8, 300, 6, 0.6, 320, seed);
  },
} satisfies SkinModule;
