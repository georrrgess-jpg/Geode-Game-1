import { additive, body, clamp, glints, hash, mood, mote, puffs, ring, slam, soft, sparks, TRAIL, type Paint, type SkinModule } from './_kit';
import meta from './sapphiretide.meta';

/** The cut crest from the stern to the hooked tip, x, y in design units: the way the light runs. */
const CREST = [44, -90, 45, -103, 38, -118, 24, -127, 7, -130, -10, -127, -23, -118, -31, -105, -29, -92] as const;
const LAST = CREST.length / 2 - 1;

/** Light that runs along the wave, a head and a tail, brighter after a fine blow. */
function run(p: Paint, joy: number): void {
  const u = p.still ? 0.55 : (p.t * 0.36) % 1.35;
  if (u > 1.1) return;
  for (let i = 0; i < 3; i++) {
    const k = clamp(u - i * 0.075, 0, 1) * LAST;
    const j = Math.min(LAST - 1, Math.floor(k)) * 2;
    const f = k - j / 2;
    const x = CREST[j]! + (CREST[j + 2]! - CREST[j]!) * f;
    const y = CREST[j + 1]! + (CREST[j + 3]! - CREST[j + 1]!) * f;
    const a = Math.sin(clamp(u / 1.1, 0, 1) * Math.PI) ** 0.5;
    soft(p.ctx, x, y, 18 - i * 3 + joy * 5, i ? '#40d0ff' : '#eafaff', a * (0.8 - i * 0.16 + joy * 0.3));
  }
}

/** Foam drops leap off the lip, over the strike and down again. */
function leap(p: Paint, joy: number): void {
  if (p.still) return;
  for (let i = 0; i < 5; i++) {
    const beat = p.t * (0.5 + 0.12 * hash(i * 3.7)) + i * 0.41;
    const u = beat % 1;
    const near = hash(i * 5.3 + Math.floor(beat) * 1.7);
    const up = (19 + 9 * near) * (1 + 0.55 * joy);
    mote(p.ctx, -4 - i * 8 - u * (11 + 9 * near), -137 + i * i * 2.6 - up * 4 * u * (1 - u) + u * u * 15,
      1.9 + 1.1 * near, '#8fdcff', Math.min(1, u * 7) * Math.min(1, (1 - u) * 3));
  }
}

export default {
  def: { id: 'sapphiretide', name: 'Sapphire Tide', rarity: 'RARE', blurb: 'A cresting wave caught in blue glass.', order: 4 },
  meta,
  voice: 'glass',
  motes: 'bubble',
  trail: TRAIL(['#0a4cff', '#35c8ff', '#eafaff'], 'drop', 9),
  draw(p) {
    if (!p.ghost) soft(p.ctx, 2, -104, 58, '#1c8cff', 0.3 + 0.07 * Math.sin(p.t * 2.2));
    body(p);
    if (p.ghost) return;
    const joy = mood.fine ? clamp(1 - mood.since / 1.6, 0, 1) : 0;
    additive(p.ctx, () => run(p, joy));
    leap(p, joy);
    glints(p, [[-52, -76], [26, -121], [0, 19]], 6, '#9fdcff');
  },
  impact(c, _seed, age, u) {
    slam(c, age, u, '#35b8ff', 92);
    if (age < 0.6) ring(c, 0, u * 14, u * (30 + 190 * age), u * 5 * (1 - age / 0.6), '#8fdcff', 1 - age / 0.6, 0.34);
    sparks(c, age, u, 'drop', ['#35c8ff', '#0a78f0', '#d8f6ff'], 24, 330, 4, 0.75, 760, 12);
    puffs(c, age, 0.45, u, 7, '#e8fbff', 60, 13);
  },
} satisfies SkinModule;
