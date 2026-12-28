import {
  additive, at, clamp, fleck, free, glints, hash, head, headPart, heat, HY, mood, pic, scatter, soft, TAU, TRAIL,
  type Paint, type SkinModule,
} from './_kit';
import { blow, gild } from './_lane5';
import meta from './goldcarousel.meta';

/** The head is tipped 13 degrees towards us (CTILT in art/skins9.py): circles become flat ellipses. */
const LEAN = 0.225;
const UP = 0.974;
const ORBIT = 29.5;
const STEP = TAU / 6;
const RIDERS = ['horse', 'swan', 'hare', 'horse', 'swan', 'hare'] as const;
const ROOFS = ['roof0', 'roof1', 'roof2', 'roof3'] as const;
const CLOTH = ['#12a8a0', '#ffe8c0', '#e8284c', '#ffc53f'] as const;

/** Seconds after the blow at which the animals gallop off. */
const LET_GO = 0.2;

/** How far round it is, on the stage: every blow gives it a push, a streak keeps it going. */
let turned = 0.38;
let clock = 0;
function turnNow(p: Paint): number {
  if (p.still) return 0.38;
  if (p.menu) return 0.38 + p.t * 0.55;
  const dt = clamp(p.t - clock, 0, 0.05);
  clock = p.t;
  const push = mood.blows > 0 ? 5.2 * Math.exp(-mood.since * 1.9) : 0;
  turned += dt * (0.16 + 0.075 * Math.min(16, mood.streak) + push);
  return turned;
}

/** One animal and its pole. `near` is 1 in front of the middle and -1 behind it. */
function rider(p: Paint, i: number, turn: number): void {
  const a = i * STEP - turn;
  const near = Math.cos(a);
  const x = Math.sin(a) * ORBIT;
  const y = HY - 33.6 * UP + ORBIT * near * LEAN;
  const kind = RIDERS[i]!;
  const k = 0.5 * (0.93 + 0.07 * near);
  const wide = Math.max(0.34, Math.abs(near) ** 0.6); // long from the side, narrow from the front
  const bob = 2.4 * Math.sin(turn * 3 + i * 2.1);
  free(p, 'pole', x, y);
  if (near > 0) free(p, kind, x, y + 5 + bob, 0, k * wide, k);
  else free(p, `${kind}2`, x, y + 5 + bob, 0, -k * wide, k);
}

export default {
  def: { id: 'goldcarousel', name: 'Gilded Carousel', rarity: 'LEGENDARY', blurb: 'One more round.', order: 31 },
  meta,
  voice: 'metal',
  motes: 'spark',
  half: 58,
  trail: TRAIL(['#0a7c84', '#18bcae', '#ffc53f', '#fff4d0'], 'brass', 24, 1.3, 0.26, 0.42),
  draw(p) {
    const c = p.ctx;
    const turn = turnNow(p);
    const run = p.still ? 0 : p.t;
    if (!p.ghost) {
      soft(c, 0, -98, 104, '#5c2408', 0.4);
      additive(c, () => soft(c, 0, -108, 70, '#ffb030', 0.24 + 0.05 * Math.sin(run * 2)));
    }
    at(p, 'haft');
    head(p, () => {
      headPart(p, 3.4);
      for (let i = 0; i < 6; i++) if (Math.cos(i * STEP - turn) <= 0) rider(p, i, turn);
      at(p, 'drum');
      // the two in the middle last: they stand furthest forward
      for (const front of [false, true]) {
        for (let i = 0; i < 6; i++) {
          const near = Math.cos(i * STEP - turn);
          if (near > 0 && near > 0.7 === front) rider(p, i, turn);
        }
      }
      // the striped roof comes round in four pictures to a stripe
      const f = ((((-turn / STEP) * 4) % 4) + 4) % 4;
      const now = Math.floor(f);
      const k = f - now;
      const over = k * k * (3 - 2 * k);
      at(p, ROOFS[now]!);
      if (over > 0.02 && !p.ghost) {
        const base = c.globalAlpha;
        c.globalAlpha = base * over;
        at(p, ROOFS[(now + 1) % 4]!);
        c.globalAlpha = base;
      }
      heat(p, 'roof0'); // the four share one outline: one white copy will do
      if (p.ghost) return;
      // the lights chase round the rim
      additive(c, () => {
        for (let i = 0; i < 13; i++) {
          const a = Math.PI - 0.0001 + (i * TAU) / 24;
          const lit = p.still ? 0.4 : 0.5 + 0.5 * Math.sin(i * (TAU / 3) + turn * 9 + run * 3);
          soft(c, Math.cos(a) * 47.1, HY - 52.2 * UP - Math.sin(a) * 47.1 * LEAN, 3 + 3.6 * lit, '#ffc850', 0.2 + 0.7 * lit);
        }
      });
    });
    if (p.ghost) return;
    additive(c, () => soft(c, -50, -76, 14, '#ff4a70', 0.26 + 0.12 * Math.sin(run * 2.4)));
    glints(p, [[-46, -92], [2, -79], [0, -156], [44, -60], [0, 14]], 6.5, '#ffd860');
  },
  impact(c, seed, age, u) {
    blow(c, age, u, '#ffb830', '#ffd870', 150);
    // the ride lets go: animals gallop once round the foot of the rock, the lights ahead of them.
    // They wait until the ring and the first splinters have passed, or nobody sees them.
    if (age > LET_GO && age < 1.14) {
      const k = (age - LET_GO) / (1.14 - LET_GO);
      const show = clamp(k * 9, 0, 1) * clamp((1 - k) * 4, 0, 1);
      const reach = u * (84 + 50 * (1 - (1 - k) ** 3));
      const base = c.globalAlpha;
      for (let i = 0; i < 6; i++) {
        const a = i * STEP - age * 3.4 + hash(seed) * TAU;
        const near = Math.cos(a);
        const kind = RIDERS[i]!;
        const part = near > 0 ? kind : (`${kind}2` as const);
        const img = pic('goldcarousel', part);
        const b = meta.parts[part];
        if (!img || !b || near < -0.25) continue; // behind the rock
        const s = u * 1.45 * (0.8 + 0.2 * near);
        const seen = show * clamp((near + 0.25) * 3, 0, 1);
        const x = Math.sin(a) * reach;
        const y = u * (34 + 34 * near) - Math.abs(Math.sin(age * 13 + i * 2)) * u * 14;
        soft(c, x, y, u * 36, '#fff0b8', 0.85 * seen); // its own lamplight parts it from the splinters
        c.save();
        c.globalAlpha = base * seen;
        c.translate(x, y);
        c.scale((near > 0 ? s : -s) * Math.max(0.34, Math.abs(near) ** 0.6), s);
        c.drawImage(img, b[0], b[1], b[2], b[3]);
        c.restore();
      }
      c.globalAlpha = base;
      additive(c, () => {
        for (let i = 0; i < 4; i++) {
          const a = (i * TAU) / 4 - age * 5.2;
          soft(c, Math.sin(a) * reach * 1.12, u * (30 + 40 * Math.cos(a)), u * 7, i % 2 ? '#ffd050' : '#ff9a20', 0.7 * show);
        }
      });
    }
    // streamers in the colours of the roof
    scatter(0, 0, age, 1.05, 6, u * 330, u * 460, seed + 83, (x, y, life, i) => {
      fleck(c, 'petal', x, y, u * (6 + 4 * hash(seed + i * 3)), CLOTH[i % 4]!, life, i);
    });
    gild(c, age, u, seed);
  },
} satisfies SkinModule;
