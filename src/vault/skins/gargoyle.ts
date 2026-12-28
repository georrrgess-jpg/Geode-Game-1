import {
  additive, at, clamp, debris, head, headPart, heat, mood, puffs, slam, soft, sparks, swung, TAU, TRAIL, type Ctx, type Paint, type SkinModule,
} from './_kit';
import { crystals } from './_grown7b';
import meta from './gargoyle.meta';

/** Where art/skins7b.py puts him. */
const EYES: ReadonlyArray<readonly [number, number]> = [[-2.3, -119.4], [10.6, -118.9]];
const NOSE = [3.4, -112] as const;
const NECK = [3.5, -113] as const;
const WING_L = [-4.7, -114] as const;
const WING_R = [12.5, -114] as const;
/** The top of his ledge, where the rain from his nose lands. */
const LEDGE = -92;

const STONES: ReadonlyArray<readonly [string, string, string]> = [['#4c1a86', '#a050ea', '#ecd2ff'], ['#3a4260', '#8a98b8', '#e4ecfa']];

/** A bat of pale dust with a dark edge, so it reads against rock, shards and dark ground alike. */
function bat(c: Ctx, x: number, y: number, r: number, flap: number, alpha: number): void {
  const base = c.globalAlpha;
  c.globalAlpha = base * alpha;
  const tip = -flap * r * 0.75;
  c.beginPath();
  c.moveTo(x - r * 0.24, y - r * 0.62);
  c.lineTo(x - r * 0.1, y - r * 0.34);
  c.lineTo(x + r * 0.1, y - r * 0.34);
  c.lineTo(x + r * 0.24, y - r * 0.62);
  c.lineTo(x + r * 0.26, y - r * 0.16);
  // out along the leading edge, back by way of three scallops; the left wing is the right one read backwards
  c.quadraticCurveTo(x + r * 0.62, y - r * 0.5 + tip, x + r * 1.35, y - r * 0.08 + tip);
  c.quadraticCurveTo(x + r * 0.98, y + r * 0.04 + tip * 0.6, x + r * 0.9, y + r * 0.4 + tip * 0.5);
  c.quadraticCurveTo(x + r * 0.64, y + r * 0.08, x + r * 0.44, y + r * 0.44);
  c.quadraticCurveTo(x + r * 0.24, y + r * 0.16, x, y + r * 0.6);
  c.quadraticCurveTo(x - r * 0.24, y + r * 0.16, x - r * 0.44, y + r * 0.44);
  c.quadraticCurveTo(x - r * 0.64, y + r * 0.08, x - r * 0.9, y + r * 0.4 + tip * 0.5);
  c.quadraticCurveTo(x - r * 0.98, y + r * 0.04 + tip * 0.6, x - r * 1.35, y - r * 0.08 + tip);
  c.quadraticCurveTo(x - r * 0.62, y - r * 0.5 + tip, x - r * 0.26, y - r * 0.16);
  c.closePath();
  c.lineJoin = 'round';
  c.strokeStyle = '#1c2038';
  c.lineWidth = r * 0.2;
  c.stroke();
  c.fillStyle = '#c9cfe6';
  c.fill();
  c.fillStyle = '#ff9a10';
  c.beginPath();
  c.arc(x - r * 0.11, y - r * 0.14, r * 0.085, 0, TAU);
  c.arc(x + r * 0.11, y - r * 0.14, r * 0.085, 0, TAU);
  c.fill();
  c.globalAlpha = base;
}

/**
 * How far his wings are open, 0 to a little over 1. They snap out as he is hauled back, beat once on the
 * way down, are flung wide by the blow and fold again while he goes back to rest.
 */
function unfurled(p: Paint): number {
  if (p.still || p.menu) return 0;
  // the head is squeezed at the top of the swing and stretched on the way down; at rest it is neither
  const swing = clamp((Math.abs(1 - p.squash) - 0.008) / 0.035, 0, 1);
  const age = mood.since;
  if (age > 1.1) return Math.max(swing, p.down);
  const fold = clamp((age - 0.42) / 0.55, 0, 1);
  return Math.max(p.down, 1 + 0.22 * Math.exp(-age * 7) * Math.cos(age * 19) - fold * fold * (3 - 2 * fold));
}

export default {
  def: { id: 'gargoyle', name: 'Rooftop Gargoyle', rarity: 'EPIC', blurb: 'He has seen worse.' },
  meta,
  voice: 'stone',
  motes: 'leaf',
  half: 58,
  trail: TRAIL(['#2c3450', '#6a78a0', '#b05cf5', '#f0e4ff'], 'shard', 18, 1.3, 0.22, 0.44),
  draw(p) {
    const c = p.ctx;
    const run = p.still ? 0 : p.t;
    const breath = Math.sin(run * 1.4);
    const pleased = mood.fine && !p.menu ? clamp(1 - mood.since / 1.2, 0, 1) : 0;
    const power = Math.max(p.flash, pleased, p.down * 0.7);
    // he yawns when nothing happens for a while
    const y = p.still || power > 0.05 ? 0 : clamp(((run % 8.4) - 6) / 1.7, 0, 1);
    const yawn = Math.sin(y * Math.PI) ** 0.7;
    // folded close at rest; the yawn stretches them a little, a blow throws them open
    const show = p.menu ? 0.5 + 0.5 * Math.sin(run * 0.9 - 1.6) : 0;
    const open = Math.max(unfurled(p), yawn * 0.4, show * show * 0.9) * (0.35 + 0.65 * p.spread) + 0.02 * breath;
    const wide = 0.5 + 0.5 * open; // the wing is modelled wide open and folds by turning edge on
    const turn = 0.2 - 0.36 * open;
    if (!p.ghost) {
      soft(c, 2, -96, 92, '#2c2a5c', 0.5);
      additive(c, () => soft(c, 4, -112, 50, '#b05cf5', 0.1 + 0.16 * power));
    }
    at(p, 'haft');
    head(p, () => {
      swung(p, 'wingl', WING_L[0], WING_L[1], turn, wide, 0.9 + 0.1 * open);
      swung(p, 'wingr', WING_R[0], WING_R[1], -turn, wide, 0.9 + 0.1 * open);
      headPart(p, 4.8);
      c.save();
      c.translate(NECK[0], NECK[1] + breath * 0.5 + p.flash * 2);
      c.rotate(breath * 0.012 + yawn * 0.09 - p.flash * 0.06);
      c.translate(-NECK[0], -NECK[1]);
      at(p, 'jaw', 0, yawn * 6.4 + p.flash * 3);
      at(p, 'face');
      heat(p, 'face');
      if (!p.ghost) {
        // the eyes smoulder; they narrow to nothing at the height of a yawn
        const lit = (0.36 + 0.12 * Math.sin(run * 2.3) + 0.6 * power) * (1 - yawn * 0.8);
        additive(c, () => {
          for (const [x, ey] of EYES) {
            soft(c, x, ey, 8 + 6 * power, '#ff8a10', lit * 0.8);
            soft(c, x, ey, 3, '#fff0b0', lit * power);
          }
        });
      }
      c.restore();
      if (p.ghost || p.still) return;
      // last night's rain still drips from his nose
      const d = (run % 2.6) / 2.6;
      if (yawn < 0.05) {
        if (d < 0.6) soft(c, NOSE[0], NOSE[1] + d * 2, 1.2 + d * 1.6, '#bfe4ff', 0.95);
        else if (d < 0.76) {
          const f = (d - 0.6) / 0.16;
          soft(c, NOSE[0], NOSE[1] + 1.4 + (LEDGE - NOSE[1]) * f * f, 2.2, '#bfe4ff', 0.95);
        } else {
          const f = (d - 0.76) / 0.24;
          for (let i = -1; i < 2; i++) soft(c, NOSE[0] + i * 7 * f, LEDGE - Math.sin(f * Math.PI) * (6 - 2 * Math.abs(i)), 1.5 * (1 - f), '#d8f0ff', 0.9);
        }
      }
    });
  },
  impact(c, seed, age, u) {
    const fine = mood.fine;
    slam(c, age, u, '#c8b0ff', fine ? 112 : 84);
    puffs(c, age, 0.7, u, 7, '#a8b0c8', 74, seed + 141);
    debris(c, 'gargoyle', 'chip', age, u, fine ? 7 : 8, 340, 0.6, 0.95, seed + 142);
    sparks(c, age, u, 'shard', ['#9ca8c2', '#5a6684', '#e2eaf8'], 5, 300, 5, 0.75, 640, seed + 143);
    if (fine) crystals(c, age, u, STONES, seed);
    // once the shards are down the dust gathers itself into a bat, which leaves over the rock's shoulder
    if (age > 0.28) {
      const t = (age - 0.28) / 0.87;
      // always to the right: the name of the find comes up over the middle
      bat(
        c, u * (12 + 62 * t) + Math.sin(t * 9 + seed) * u * 5, u * (-50 - 62 * t), u * (26 + 14 * Math.min(1, t * 1.6)),
        Math.sin(age * 19), Math.min(1, t * 8) * Math.min(1, (1 - t) * 3),
      );
    }
  },
} satisfies SkinModule;
