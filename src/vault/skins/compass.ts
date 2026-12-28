import { at, clamp, free, glints, head, headPart, mood, ring, slam, soft, sparks, TAU, TRAIL, type SkinModule } from './_kit';
import { stamp } from './_stamp';
import meta from './compass.meta';

/** The middle of the dial, and where the rock lies from there on the screen. */
const DIAL = [7.8, -77.8] as const;
const TO_ROCK = -0.32;

/** Four turns at the blow, then the needle swings past its mark a few times and settles. */
const spin = (since: number): number =>
  since > 6 ? 0 : 4 * TAU * Math.exp(-since * 2.6) + 0.5 * Math.sin(since * 7) * Math.exp(-since * 1.1) * clamp(since * 2, 0, 1);

export default {
  def: { id: 'compass', name: "Captain's Compass", rarity: 'RARE', blurb: 'It points at the next rock.' },
  meta,
  voice: 'metal',
  motes: 'bubble',
  trail: TRAIL(['#0c3c86', '#3fa8f0', '#e8fbff'], 'drop', 9),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 0 : p.t;
    if (!p.ghost) soft(c, 4, -80, 68, '#3f9dff', 0.26);
    at(p, 'haft');
    head(p, () => {
      headPart(p, 3.6);
      if (p.ghost) return;
      // the needle keeps to the rock however the hammer is turned
      const m = c.getTransform();
      const lean = Math.atan2(m.b, m.a);
      const since = p.menu ? run % 5.5 : mood.since;
      const angle = TO_ROCK - lean + (p.still ? 0 : spin(since) + 0.05 * Math.sin(run * 2.3) + 0.03 * Math.sin(run * 5.1));
      free(p, 'needle', DIAL[0], DIAL[1], angle, 1.16);
      // cover glass: one long highlight, and a second that travels when it is moved
      const base = c.globalAlpha;
      c.lineCap = 'round';
      c.strokeStyle = '#ffffff';
      c.globalAlpha = base * 0.42;
      c.lineWidth = 2.6;
      c.beginPath();
      c.arc(DIAL[0], DIAL[1], 22, 3.5 - lean * 0.5, 4.5 - lean * 0.5);
      c.stroke();
      c.globalAlpha = base * 0.24;
      c.lineWidth = 1.6;
      c.beginPath();
      c.arc(DIAL[0], DIAL[1], 22.2, 0.5 - lean * 0.5, 1.1 - lean * 0.5);
      c.stroke();
      c.globalAlpha = base;
    });
    glints(p, [[7.8, -111], [-40, -98], [-33, -58]], 5.5, '#ffe4a0');
  },
  impact(c, seed, age, u) {
    slam(c, age, u, '#8fd8ff', 88);
    if (age < 0.7) {
      // the wind rose opens flat on the bench, and is gone before the crystal rises
      const open = 1 - (1 - clamp(age / 0.36, 0, 1)) ** 3;
      const fade = clamp((0.6 - age) / 0.32, 0, 1);
      const s = u * (0.5 + (mood.fine ? 1.45 : 1.2) * open);
      c.save();
      c.translate(0, u * 14);
      c.scale(1, 0.46);
      stamp(c, 'compass', meta, 'rose', 0, 0, (seed % 2 ? 1 : -1) * (1 - open) * 1.8, s, s, fade * 0.95);
      c.restore();
      const k = 1 - age / 0.7;
      ring(c, 0, u * 14, u * (40 + 190 * (1 - k * k)), u * 9 * k, '#e4f8ff', k * 0.75, 0.42);
      if (mood.fine) ring(c, 0, u * 14, u * (30 + 130 * (1 - k * k)), u * 4 * k, '#ffd070', k, 0.42);
    }
    sparks(c, age, u, 'drop', ['#58b8f4', '#bfeaff', '#ffffff'], mood.fine ? 20 : 14, 390, 6.4, 0.85, 620, seed + 41);
  },
} satisfies SkinModule;
