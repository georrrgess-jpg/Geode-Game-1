import {
  additive, at, clamp, debris, drift, glints, head, headPart, mood, pic, ring, soft, sparks, swung, TAU, TRAIL, type Ctx, type Paint,
  type SkinModule,
} from './_kit';
import meta from './geodeturtle.meta';

const ease = (x: number): number => { const k = clamp(x, 0, 1); return k * k * (3 - 2 * k); };

/** How far his head is drawn into the brass door, 0..1. He hides from the blow and looks out again slowly. */
function hidden(p: Paint): number {
  if (p.still) return 0;
  if (p.menu) {
    const u = p.t % 6.4 - 4.2;
    return ease(u / 0.22) * (1 - ease((u - 0.95) / 0.8));
  }
  const after = mood.since < 1.5 ? 1 - ease((mood.since - 0.55) / 0.75) : 0;
  return Math.max(ease((p.down - 0.2) / 0.5), after);
}

/** The middle and half sizes of the door's opening: his neck goes in behind its near edge. */
const DOOR = [-48, -78, 7, 17.4] as const;
const LIT = ['lit0', 'lit1', 'lit2'] as const;

/** Six points of quartz stand up round a Perfect and burst after 0.4 s. */
function quartz(c: Ctx, age: number, u: number): void {
  const img = pic('geodeturtle', 'shard');
  const b = meta.parts.shard;
  if (!img || age > 0.42) return;
  const grown = 1 - (1 - clamp(age / 0.13, 0, 1)) ** 3;
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI * ((i + 0.5) / 6);
    const s = u * (1.05 + 0.4 * Math.sin(i * 2.3)) * grown;
    c.save();
    c.translate(Math.cos(a) * u * 58, Math.sin(a) * u * 26 + u * 10);
    c.rotate((a + Math.PI / 2) * 0.8);
    c.drawImage(img, b[0] * s, (b[1] * 2) * s, b[2] * s, b[3] * s);
    c.restore();
  }
}

export default {
  def: { id: 'geodeturtle', name: 'Geode Turtle', rarity: 'EPIC', blurb: 'Home is what you carry.' },
  meta,
  voice: 'stone',
  motes: 'leaf',
  trail: TRAIL(['#d42a72', '#f4609a', '#ffb4cc', '#fff0ea'], 'petal', 20, 1.24, 0.23, 0.4),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 0 : p.t;
    const tuck = hidden(p);
    const fine = !p.menu && !p.still && mood.fine && mood.since < 1 ? 1 - mood.since : 0;
    if (!p.ghost) soft(c, 8, -88, 74, '#e03a7c', 0.24 + 0.05 * Math.sin(run * 1.6) + 0.3 * fine);
    at(p, 'haft');
    head(p, () => {
      // the feet paddle at rest and are pulled up with the head
      const step = Math.sin(run * 1.7) * 0.1 * (1 - tuck);
      swung(p, 'hind', 32, -66, -step, 1, 1 - 0.3 * tuck, 0, -4 * tuck);
      swung(p, 'fore', -14, -66, step, 1, 1 - 0.3 * tuck, 0, -4 * tuck);
      headPart(p, 4.4);
      if (!p.ghost) {
        // the crystals light one after the other, all of them at a Perfect
        const pace = 1.5 + 0.12 * Math.min(10, mood.streak);
        additive(c, () => {
          LIT.forEach((part, i) => {
            const base = c.globalAlpha;
            c.globalAlpha = base * clamp(0.06 + 0.62 * Math.max(0, Math.sin(run * pace - (i * TAU) / 3)) ** 2 + 0.5 * fine, 0, 0.8);
            at(p, part);
            c.globalAlpha = base;
          });
        });
      }
      c.save();
      c.beginPath();
      c.rect(-140, -170, 140 + DOOR[0], 200);
      c.ellipse(DOOR[0], DOOR[1], DOOR[2], DOOR[3], 0, 0, TAU);
      c.clip();
      const nod = Math.sin(run * 1.15) * 0.05;
      const small = 1 - 0.14 * tuck;
      const dx = 27 * tuck + Math.sin(run * 0.8) * 0.9;
      const dy = 9 * tuck;
      swung(p, 'face', -46, -78, nod * (1 - tuck), small, small, dx, dy);
      // a slow blink; inside he keeps his eyes shut until the noise is over
      const u = (run + 1) % 4.6;
      const shut = tuck > 0.6 && !p.menu && mood.since < 0.5 ? 1 : u < 0.5 ? Math.sin((u / 0.5) * Math.PI) * 1.6 : 0;
      if (shut > 0.05 && !p.still) {
        const base = c.globalAlpha;
        c.globalAlpha = base * Math.min(1, shut);
        swung(p, 'lids', -46, -78, nod * (1 - tuck), small, small, dx, dy);
        c.globalAlpha = base;
      }
      c.restore();
    });
    if (p.ghost) return;
    drift(p, 6, 10, -100, 60, 30, 34, 0.24, '#ffb0c8', 1.3, 91);
    glints(p, [[12, -112], [-6, -88], [30, -84], [14, -78]], 5.5, '#ffd0dc');
  },
  impact(c, seed, age, u) {
    const fine = mood.fine;
    if (age < 0.18) additive(c, () => soft(c, 0, 0, u * 48, '#ff7aa6', 0.35 * (1 - age / 0.18)));
    if (age < 0.5) {
      const k = 1 - age / 0.5;
      ring(c, 0, u * 8, u * (26 + 118 * (1 - k ** 3)), u * 6 * k, '#f2608f', k, 0.42);
      ring(c, 0, u * 8, u * (14 + 84 * (1 - k ** 3)), u * 4 * k, '#a8d03c', k, 0.42);
    }
    if (fine) {
      quartz(c, age, u);
      if (age >= 0.4) sparks(c, age - 0.4, u, 'shard', ['#ff8cb0', '#e03c7e', '#ffe0dc'], 12, 300, 4.6, 0.7, 520, seed + 93);
    }
    debris(c, 'geodeturtle', 'shard', age, u, fine ? 3 : 5, 300, 0.62, 0.95, seed + 92);
    sparks(c, age, u, 'petal', ['#8cc83c', '#5a9a24', '#b8dc58'], fine ? 6 : 11, 260, 4.2, 0.95, 420, seed + 94);
  },
} satisfies SkinModule;
