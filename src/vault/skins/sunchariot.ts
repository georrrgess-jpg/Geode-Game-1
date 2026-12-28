import { blowCount, flash, settle, shock, sinceBlow, wasFine } from './_beats';
import {
  additive, at, debris, drift, fleck, free, glints, hash, head, headPart, HY, ring, soft, sparks, TAU, TRAIL,
  type Paint, type SkinModule,
} from './_kit';
import meta from './sunchariot.meta';

const WY = -84;
const RIM = 31;

/** A horse and its burning mane, on the right as modelled or mirrored to the left. */
function horse(p: Paint, side: 1 | -1, lean: number, flow: number, wide: number): void {
  const c = p.ctx;
  c.save();
  c.scale(side, 1);
  c.translate(24, -101);
  c.rotate(lean);
  c.scale(wide, 1);
  c.translate(-24, 101);
  at(p, 'horse');
  c.translate(44, -125);
  c.rotate(flow * 0.07);
  c.scale(1 + flow * 0.06, 1);
  c.translate(-44, 125);
  at(p, 'mane');
  c.restore();
}

export default {
  def: { id: 'sunchariot', name: 'Sun Chariot', rarity: 'LEGENDARY', blurb: 'Late for the dawn, again.' },
  meta,
  voice: 'metal',
  motes: 'spark',
  half: 78,
  trail: TRAIL(['#c02a08', '#ff7a10', '#ffc62a', '#fff6c0'], 'flame', 32, 1.34, 0.26, 0.4),
  draw(p) {
    const c = p.ctx;
    const since = sinceBlow(p);
    const run = p.still ? 0 : p.t;
    // each blow rolls the wheel a quarter turn towards the rock; its spokes are alike every eighth
    const roll = (1 - settle(since, 0.9)) * (Math.PI / 2);
    const kick = since < 0.7 ? Math.sin((since / 0.7) * Math.PI) * (1 - since / 0.7) : 0;
    const beat = Math.sin(run * 2.6);
    if (!p.ghost) {
      soft(c, 0, WY, 92, '#5c1204', 0.5);
      additive(c, () => soft(c, 0, WY, 82, '#ff8a18', 0.3 + 0.05 * beat + 0.2 * kick));
      // the burning rim: two crowns of flame turning against each other
      if (p.menu) {
        // the outer one is faint and wide, so it burns only where nothing else is going on
        const base = c.globalAlpha;
        c.globalAlpha = base * 0.4;
        additive(c, () => free(p, 'corona', 0, WY, run * 0.22 + 0.3, 1.1 + 0.03 * beat + 0.1 * kick));
        c.globalAlpha = base;
      }
      free(p, 'corona', 0, WY, roll - run * 0.3, 0.98 - 0.02 * beat + 0.06 * kick);
    }
    at(p, 'haft');
    // the pair canter on the spot, lean back as the hammer rises and rear when it lands
    const wide = 0.86 + 0.14 * p.spread;
    const flow = Math.sin(run * 5.2) * 0.7 + p.down * 1.4;
    horse(p, 1, Math.sin(run * 2.6) * 0.045 - kick * 0.34 + p.down * 0.12, flow, wide);
    horse(p, -1, Math.sin(run * 2.6 + 0.9) * 0.045 - kick * 0.34 - p.down * 0.1, Math.sin(run * 5.2 + 1.1) * 0.7 + p.down * 1.4, wide);
    head(p, () => {
      headPart(p, 3);
      free(p, 'wheel', 0, WY, roll);
    });
    if (p.ghost) return;
    additive(c, () => {
      soft(c, 0, WY, 17 + 2 * beat, '#ffb020', 0.42 + 0.3 * kick);
      // sparks run round the rim, faster after a blow
      if (!p.still) {
        for (let i = 0; i < 9; i++) {
          const u = (run * (0.7 + 0.3 * hash(i)) + hash(i * 5.3)) % 1;
          const a = -(i / 9) * TAU - run * 0.8 + roll;
          const r = RIM + 3 + u * 15;
          fleck(c, 'flame', Math.cos(a) * r, WY + Math.sin(a) * r - u * 9, 2.4 * (1 - u * 0.6), '#ff6a10', 1 - u, i);
        }
      }
      // a Perfect: a ring of gold leaves the wheel
      if (since < 0.6 && wasFine(p)) {
        const k = 1 - since / 0.6;
        ring(c, 0, WY, RIM + 44 * settle(since, 0.6), 2.4 * k, '#ffb020', k * 0.7, 1);
      }
    });
    drift(p, since < 1.4 && wasFine(p) ? 12 : 6, 0, WY, 96, 56, 62, 0.4, '#ffa828', 1.4, 61 + (blowCount(p) % 5));
    glints(p, [[-48, HY - 8], [20, -106], [38, -76], [-20, -62]], 6, '#ffe08a');
  },
  impact(c, seed, age, u) {
    flash(c, age, u, '#ffb030');
    shock(c, age, u, 0.55, 30, 230, 8, '#ffc030');
    shock(c, age - 0.08, u, 0.5, 20, 170, 5, '#ff7a18');
    if (age < 0.6) {
      // tongues of the dawn open low over the bench, like a sunrise
      const k = 1 - age / 0.6;
      additive(c, () => {
        for (let i = 0; i < 11; i++) {
          const a = Math.PI + ((i + 0.5) / 11) * Math.PI;
          const d = u * (60 + 150 * settle(age, 0.6)) * (0.8 + 0.2 * hash(seed + i));
          fleck(c, 'flame', Math.cos(a) * d, Math.sin(a) * d * 0.8 + u * 10, u * 9 * k, i % 2 ? '#ff5a10' : '#ffb020', k, i);
        }
      });
    }
    debris(c, 'sunchariot', 'ember', age, u, 6, 360, 1.15, 1.05, seed + 71);
    sparks(c, age, u, 'petal', ['#ffc62a', '#ff7a10', '#d62a0c'], 7, 330, 6, 1.1, 260, seed + 72);
  },
} satisfies SkinModule;
