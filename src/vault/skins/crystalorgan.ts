import {
  additive, at, clamp, free, glints, hash, head, headPart, mood, ring, slam, soft, TRAIL, type SkinModule,
} from './_kit';
import { sprout, stamp } from './_stamp';
import meta from './crystalorgan.meta';

/** x, y and size of each pipe, low to high: written down by art/skins8b.py. */
const PIPES = [
  [-32.3, -109.1, 0.708], [-22.1, -113.1, 0.845], [-11.4, -117.7, 1.003], [0.7, -122.3, 1.16], [12.5, -117.7, 1.003], [22.9, -113.1, 0.845],
  [32.9, -109.1, 0.708],
] as const;
const HUES = ['#ff8a5c', '#ffc53f', '#8ce870', '#4fe0d8', '#5cb0ff', '#a08cff', '#ff8cc0'];
/** The five notes of a run; every other blow plays it back down. */
const RUN = [0, 2, 3, 4, 6];
const STEP = 0.085;
/** The blow throws the head out of the picture, so it plays the run again, slower, once it is back on the bench. */
const ENCORE = 0.6;

/** How brightly pipe `i` speaks, `since` seconds after the run began. */
function speaks(i: number, since: number, down: boolean, all: boolean, step = STEP): number {
  let best = 0;
  for (let n = 0; n < RUN.length; n++) {
    if (RUN[down ? RUN.length - 1 - n : n] !== i) continue;
    const t = since - n * step;
    if (t > 0) best = clamp(t / 0.03, 0, 1) * Math.exp(-t * 3.4);
  }
  // a Perfect ends on the full chord
  const t = since - RUN.length * step;
  return all && t > 0 ? Math.max(best, clamp(t / 0.05, 0, 1) * Math.exp(-t * 2.2)) : best;
}

export default {
  def: { id: 'crystalorgan', name: 'Crystal Organ', rarity: 'EPIC', blurb: 'Plays in the key of quartz.' },
  meta,
  voice: 'glass',
  motes: 'spark',
  trail: TRAIL(['#6a3414', '#5cb0ff', '#ffe08a', '#ffffff'], 'shard', 18, 1.24, 0.2, 0.48),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 0 : p.t;
    const since = p.menu ? run % 3.6 : mood.since;
    const down = p.menu ? Math.floor(run / 3.6) % 2 === 1 : mood.blows % 2 === 0;
    const all = p.menu ? Math.floor(run / 3.6) % 3 === 2 : mood.fine;
    if (!p.ghost) {
      soft(c, 0, -98, 82, '#3a1c5c', 0.34);
      soft(c, 0, -112, 58, '#8cccff', 0.24 + 0.05 * Math.sin(run * 1.4));
    }
    at(p, 'haft');
    head(p, () => {
      PIPES.forEach(([x, y, k], i) => {
        // between blows it hums to itself: one soft breath wanders over the pipes
        const hum = 0.16 * Math.max(0, Math.sin(run * 1.1 - i * 0.7)) ** 3;
        const loud = p.still || p.ghost ? 0 : Math.max(hum, speaks(i, since, down, all), p.menu ? 0 : speaks(i, since - ENCORE, down, all, 0.12));
        const hop = -5 * loud;
        free(p, 'pipe', x, y + hop, 0, k);
        if (loud < 0.02) return;
        const half = 29.5 * k;
        // colour first, then light: light alone turns the pale quartz white
        soft(c, x, y - half * 0.35 + hop, 19 * k + 4, HUES[i]!, loud);
        additive(c, () => {
          soft(c, x, y - half * 0.2 + hop, 13 * k + 3, HUES[i]!, loud * 0.45);
          soft(c, x, y - half * 0.72 + hop, 11 * k + 2, HUES[i]!, loud * 0.7);
          soft(c, x, y - half * 0.95 + hop, 5, '#ffffff', loud);
        });
        // a puff of lit dust leaves the top
        if (loud > 0.05) soft(c, x + Math.sin(run * 3 + i) * 2, y - half - 6 - 16 * (1 - loud), 5 + 7 * (1 - loud), HUES[i]!, loud * 0.5);
      });
      headPart(p, 3.6);
    });
    glints(p, [[0.7, -155], [-22, -136], [33, -128], [-44, -78]], 5.5, '#d8f0ff');
  },
  impact(c, seed, age, u) {
    slam(c, age, u, '#9cd4ff', 92);
    // each note of the run sends out its own ring of sound
    for (let n = 0; n < RUN.length; n++) {
      const t = age - n * STEP;
      if (t < 0 || t > 0.5) continue;
      const k = 1 - t / 0.5;
      ring(c, 0, u * 12, u * (24 + 170 * (1 - k * k)), u * 4 * k, HUES[RUN[n]!]!, k * 0.8, 0.42);
    }
    if (mood.fine) sprout(c, 'crystalorgan', meta, 'pipe', age, u, 0.86, ['#7cbcf4', '#e4f6ff', '#ffd870'], seed);
    const n = mood.fine ? 6 : 5; // each has a glow, and the crystals' shards fly beside them
    for (let i = 0; i < n; i++) {
      const t = age - (i % 5) * STEP * 0.7;
      if (t <= 0) continue;
      const h = hash(seed * 1.3 + i * 4.7);
      const a = -Math.PI * (0.1 + (0.8 * (i + 0.5)) / n);
      const far = u * (60 + 90 * (1 - Math.exp(-t * 3.4)) + 24 * h);
      const x = Math.cos(a) * far * 1.2 + Math.sin(t * 6 + i) * u * 6;
      const y = Math.sin(a) * far * 0.9 - u * 34 * t;
      const fade = clamp(t / 0.08, 0, 1) * clamp((0.95 - t) / 0.35, 0, 1);
      soft(c, x, y, u * 26, HUES[(i * 2 + seed) % 7]!, fade * 0.6);
      stamp(c, 'crystalorgan', meta, 'note', x, y, 0.3 * Math.sin(t * 6 + i), u * (0.75 + 0.35 * h), undefined, fade);
    }
  },
} satisfies SkinModule;
