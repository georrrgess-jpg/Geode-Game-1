import { blowCount, flash, settle, shock, sinceBlow } from './_beats';
import {
  additive, at, clamp, debris, drift, free, glints, hash, head, headPart, puffs, ring, soft, sparks, TAU, TRAIL,
  type SkinModule,
} from './_kit';
import meta from './clocktower.meta';

/** The dial, the bell's hook and the ringers' feet, in design units. */
const DX = 5;
const DY = -81;
const HOOK = [1, -124] as const;
const LEFT = [-21, -103] as const;
const RIGHT = [23, -103] as const;
const BEAT = 2.4;

export default {
  def: { id: 'clocktower', name: 'Midnight Tower', rarity: 'LEGENDARY', blurb: 'It only strikes twelve.' },
  meta,
  voice: 'metal',
  motes: 'gear',
  half: 78,
  trail: TRAIL(['#1c2c78', '#4a6ae0', '#ffc24a', '#fff4c8'], 'brass', 24, 1.32, 0.26, 0.42),
  draw(p) {
    const c = p.ctx;
    const since = sinceBlow(p, BEAT);
    const run = p.still ? 0 : p.t;
    const blows = blowCount(p, BEAT);
    // every twelfth blow is midnight, and the whole tower wakes
    const midnight = blows > 0 && blows % 12 === 0;
    const wake = midnight ? clamp((9 - since) / 1.5, 0, 1) * clamp(since / 0.25, 0, 1) : 0;
    if (!p.ghost) {
      soft(c, 0, -88, 96, '#0c1440', 0.5);
      additive(c, () => soft(c, 4, -84, 78, '#ffb648', 0.2 + 0.24 * wake));
    }
    at(p, 'haft');
    // the left ringer strikes with the blow, his brother a moment later
    const hit = (delay: number): number => {
      const t = since - delay;
      return t < 0 || t > 0.62 ? 0 : t < 0.09 ? t / 0.09 : 1 - (t - 0.09) / 0.53;
    };
    const one = hit(0.02);
    const two = hit(0.2);
    const swing = since < 2 ? Math.sin(since * 13) * Math.exp(-since * 1.9) * 0.34 : Math.sin(run * 1.1) * 0.02;
    at(p, 'arch');
    free(p, 'chime', HOOK[0], HOOK[1], swing);
    const ready = p.down * -0.22; // they draw back while the hammer comes down
    head(p, () => {
      headPart(p, 3.4);
      if (p.ghost) return;
      if (wake > 0) {
        const base = c.globalAlpha;
        c.globalAlpha = base * wake;
        at(p, 'lit');
        c.globalAlpha = base;
      }
      // the hour hand counts blows; the minute hand goes once round for each
      const turn = blows - 1 + settle(since, 0.8);
      const hour = (Math.max(0, turn) / 12) * TAU;
      free(p, 'hand', DX, DY, hour, 1.1, 0.86);
      free(p, 'hand', DX, DY, Math.max(0, turn) * TAU + (since > 1 ? Math.sin(run * TAU) * 0.012 : 0), 0.72, 1.14);
    });
    free(p, 'ringer', LEFT[0], LEFT[1], ready + one * 0.42 + Math.sin(run * 1.6) * 0.02);
    free(p, 'ringer', RIGHT[0], RIGHT[1], -ready - two * 0.42 - Math.sin(run * 1.6 + 1) * 0.02, -1, 1);
    if (p.ghost) return;
    additive(c, () => {
      const f = 0.85 + 0.1 * Math.sin(run * 7) + 0.05 * Math.sin(run * 17);
      for (const [x, y] of [[-14, -87], [29, -72]] as const) soft(c, x, y, 11, '#ffa838', 0.4 * f);
      if (wake > 0) for (const [x, y] of [[-14, -70], [29, -89]] as const) soft(c, x, y, 13, '#ffa838', 0.55 * f * wake);
      // the note leaves the bell as thin rings
      for (const [k, d] of [[one, 0.1], [two, 0.28]] as const) {
        const t = since - d;
        if (k > 0 && t > 0 && t < 0.5) ring(c, HOOK[0], HOOK[1] + 14, 8 + t * 74, 0.9 * (1 - t / 0.5), '#ffd98a', (1 - t / 0.5) * 0.8, 1);
      }
      if (midnight && since < 1.2) soft(c, DX, DY, 34, '#fff0c0', (1 - since / 1.2) * 0.5);
    });
    if (midnight && since < 6) drift(p, 10, 4, -90, 120, 60, 54, 0.3, '#ffd98a', 1.5, 91);
    glints(p, [[-47, -98], [78, -81], [1, -145], [0, 24]], 6, '#ffe7a4');
  },
  impact(c, seed, age, u) {
    const midnight = seed > 0 && seed % 12 === 0;
    flash(c, age, u, midnight ? '#ffe08a' : '#ffc860');
    shock(c, age, u, 0.55, 40, 220, 7, '#ffc24a', 0.5);
    if (age < 0.8) {
      // twelve strokes of a dial open on the bench, the hour just struck the brightest
      const k = 1 - age / 0.8;
      const r = u * (50 + 120 * settle(age, 0.8));
      const base = c.globalAlpha;
      c.lineCap = 'round';
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU - Math.PI / 2;
        const now = midnight || i === seed % 12;
        const far = r + u * (now ? 34 : 18);
        c.globalAlpha = base * k * (now ? 1 : 0.65);
        c.strokeStyle = now ? '#fff0b4' : '#ffb93a';
        c.lineWidth = u * (now ? 9 : 5) * (0.4 + 0.6 * k);
        c.beginPath();
        c.moveTo(Math.cos(a) * r, Math.sin(a) * r * 0.55 + u * 10);
        c.lineTo(Math.cos(a) * far, Math.sin(a) * far * 0.55 + u * 10);
        c.stroke();
      }
      c.globalAlpha = base;
    }
    puffs(c, age, 0.5, u, 4, '#8a94b4', 80, seed + 90);
    debris(c, 'clocktower', 'numeral', age, u, midnight ? 12 : 6, midnight ? 400 : 330, 1.25, 1.1, seed + 92);
    sparks(c, age, u, 'brass', ['#ffc24a', '#e89a30', '#fff0b4'], 6, 280 + 40 * hash(seed), 6, 1, 320, seed + 93);
  },
} satisfies SkinModule;
