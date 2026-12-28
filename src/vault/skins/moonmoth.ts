import {
  additive, at, clamp, drift, free, glints, hash, head, headPart, HY, lerp, mood, puffs, ring, slam, soft, swung, TRAIL, tuck, type SkinModule,
} from './_kit';
import { sprout, stamp } from './_stamp';
import meta from './moonmoth.meta';

/** After a Perfect she throws her wings wide and takes her time to fold them again: 0..1. */
const flare = (since: number): number => clamp(since / 0.12, 0, 1) * clamp((1.9 - since) / 0.9, 0, 1);

/** Moonlight on the open wings at a Perfect: a third of a second, as the head comes back into the picture. */
const moonlit = (since: number): number => clamp((since - 0.16) / 0.08, 0, 1) * clamp((0.48 - since) / 0.2, 0, 1);

export default {
  def: { id: 'moonmoth', name: 'Moon Moth', rarity: 'EPIC', blurb: 'She follows the lamp.' },
  meta,
  voice: 'glass',
  motes: 'snow',
  half: 56,
  trail: TRAIL(['#0c6a58', '#58d8a0', '#d8ffd8', '#fff6d0'], 'petal', 18, 1.24, 0.2, 0.46),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 0 : p.t;
    tuck(p, 5);
    const wide = p.still ? 0 : p.menu ? flare(run % 6) : mood.fine ? flare(mood.since) : 0;
    // a slow breath with a rest at each end; the swing presses the wings back
    const breath = 0.5 + 0.5 * Math.sin(run * 1.15) * (1.4 - 0.4 * Math.sin(run * 1.15) ** 2);
    const open = lerp(lerp(0.8, 0.94, breath) - 0.24 * p.down, 1.05, wide) * (0.84 + 0.16 * p.spread);
    const lift = (breath - 0.5) * 0.07 - 0.12 * wide + 0.16 * p.down;
    const moon = p.ghost || p.still ? 0 : p.menu ? moonlit(run % 6) : mood.fine ? moonlit(mood.since) : 0;
    const lamp = clamp(0.5 + 0.35 * (1 - breath) + wide * 0.6 + 0.04 * Math.sin(run * 11), 0, 1.3);
    if (!p.ghost) {
      soft(c, 0, -98, 92, '#06302e', 0.42);
      // dusk behind each pair of wings: pale mint would melt into a pale wall
      for (const side of [1, -1]) soft(c, side * 34 * open, -114, 66, '#04282a', 0.6);
      soft(c, 0, -104, 70, '#8cffcc', 0.08 + 0.26 * wide);
    }
    for (const side of [1, -1]) {
      c.save();
      c.scale(side, 1);
      swung(p, 'hind', -4, -102, -lift * 0.7 + 0.03 * Math.sin(run * 1.15 - 0.9), open, 1);
      swung(p, 'fore', -4, -108, lift, open, 1);
      if (moon > 0.02) {
        // the wings once more, as light: it keeps to their shape and needs no picture of its own
        const base = c.globalAlpha;
        c.globalAlpha = base * 0.6 * moon; // the veins still show
        additive(c, () => {
          swung(p, 'hind', -4, -102, -lift * 0.7 + 0.03 * Math.sin(run * 1.15 - 0.9), open, 1);
          swung(p, 'fore', -4, -108, lift, open, 1);
          soft(c, 30 * open, -118, 40, '#d8fff0', 0.6);
        });
        c.globalAlpha = base;
      }
      c.restore();
    }
    at(p, 'haft');
    head(p, () => {
      headPart(p, 3.6);
      if (!p.ghost) {
        additive(c, () => {
          soft(c, 0, HY, 25, '#ff9a20', 0.34 * lamp);
          soft(c, 0, HY, 12, '#fff0b0', 0.3 * lamp);
        });
      }
      at(p, 'moth', 0, -0.8 * breath);
    });
    if (p.ghost) return;
    additive(c, () => {
      // moonlight slides out along the silk
      const g = (run * 0.36) % 1;
      const a = Math.sin(g * Math.PI) * 0.42;
      for (const side of [1, -1]) soft(c, side * (12 + g * 42) * open, -108 - g * 30, 11, '#d8ffe8', a);
      soft(c, 0, 12, 9, '#9cffd8', 0.25 + 0.15 * Math.sin(run * 2));
    });
    if (!p.still) {
      // scales come off the wings like snow
      const base = c.globalAlpha;
      for (let i = 0; i < 4; i++) {
        const u = (run * 0.2 + i / 4) % 1;
        c.globalAlpha = base * Math.sin(u * Math.PI) * 0.95;
        free(p, 'scale', (i % 2 ? 1 : -1) * (24 + 22 * hash(i * 3.1)) + Math.sin(u * 7 + i) * 7, -112 + u * 104, Math.sin(u * 7 + i) * 0.8, 0.42 * Math.cos(u * 9 + i), 0.42);
      }
      c.globalAlpha = base;
    }
    drift(p, 6, 0, -96, 104, 60, -30, 0.2, '#d0ffe0', 1.3, 81);
    glints(p, [[-34 * open, -130], [34 * open, -130], [-46, -86]], 5, '#c8ffe8');
  },
  impact(c, seed, age, u) {
    slam(c, age, u, '#a8ffd0', 92);
    if (age < 0.8) {
      const k = 1 - age / 0.8;
      ring(c, 0, u * 10, u * (30 + 190 * (1 - k * k)), u * 6 * k, '#7cf0b4', k * 0.9, 0.4);
      ring(c, 0, u * 10, u * (12 + 120 * (1 - k * k)), u * 3.4 * k, '#fff0b0', k * 0.8, 0.4);
    }
    // at a Perfect the crystals stand where the dust would be
    if (!mood.fine) puffs(c, age, 0.6, u, 6, '#d8ffe4', 58, seed);
    else sprout(c, 'moonmoth', meta, 'shard', age, u, 1.15, ['#58e0a4', '#c8ffdc', '#ffffff'], seed);
    // her scales are thrown high and come down slowly, turning over
    const n = mood.fine ? 10 : 9;
    const s = u * (mood.fine ? 1.15 : 0.95);
    const rise = 1 - Math.exp(-age * 5);
    for (let i = 0; i < n; i++) {
      const h = hash(seed * 1.7 + i * 2.3);
      const a = -Math.PI * ((i + 0.5) / n);
      const far = u * (70 + 80 * h) * rise;
      const turn = age * (5 + 4 * h) + i;
      stamp(
        c, 'moonmoth', meta, 'scale', Math.cos(a) * far * 1.15 + Math.sin(turn) * u * 7, Math.sin(a) * far + u * 70 * age * age,
        turn * 0.4, s * Math.cos(turn), s, clamp((1.1 - age) / 0.45, 0, 1),
      );
    }
  },
} satisfies SkinModule;
