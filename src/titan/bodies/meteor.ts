/**
 * Titan 8, the Fallen Star: an excited puppy the size of a crater. It has waited a million years for somebody to
 * play ball with. Pictures and measures come from art/titan_meteor.py; the poses are written here. His four paws
 * hang on nothing: they are measured from the feet, not from the body.
 */
import type { DuelPose, TitanBody } from '../bodyTypes';
import { CELLS, PARTS, REST } from './meteor.meta';

type Part = keyof typeof REST;
type Move = readonly [dx: number, dy: number, turn: number, sx?: number, sy?: number];

/** Moves are written from the resting place; the fight gets places. */
const pose = (moves: Partial<Record<Part, Move>>, all = false): Record<string, Move> => {
  const out: Record<string, Move> = {};
  for (const key of Object.keys(all ? REST : moves) as Part[]) {
    const [x, y] = REST[key];
    const [dx, dy, turn, sx = 1, sy = 1] = moves[key] ?? [0, 0, 0];
    out[key] = [x + dx, y + dy, turn, sx, sy];
  }
  return out;
};

/** What hangs on the body and on the head, drawn smaller and moved closer in to match: a scale does not reach the children. */
const small = (parts: readonly Part[], k: number): Partial<Record<Part, Move>> =>
  Object.fromEntries(parts.map((part) => [part, [REST[part][0] * (k - 1), REST[part][1] * (k - 1), 0, k, k]]));
const ON_BODY = ['door', 'plate1', 'plate2', 'plate3', 'plate4'] as const;
const ON_HEAD = ['plate5', 'plate6', 'pupils', 'eyes', 'mouth', 'loose6'] as const;

const POSES: Record<DuelPose, Record<string, Move>> = {
  // the play bow: hind part up and away, chin low, front paws flat on the floor
  idleA: pose({
    body: [1.1, -13, 5, 0.94, 0.94], head: [-5, 13, -9, 1.04, 1.04], handL: [-3, 18, 0, 1.06, 1.06], handR: [1, 18, 0, 1.06, 1.06],
    footL: [4, -7, 0, 0.86, 0.86], footR: [-1, -7, 0, 0.86, 0.86],
    loose3: [-3, -2, -38], loose4: [0, 0, -18], loose5: [0, 0, -15], loose1: [0, 0, 8], loose2: [0, 0, 6],
  }, true),
  // sitting up, head on one side: what have you got there?
  idleB: pose({
    body: [-2.7, 0, -3], head: [1, -1, 15], handL: [6, 6, 0], handR: [-6, 2, 0], footL: [0, 0, 0], footR: [0, 0, 0],
    loose3: [0.6, 0, -8], loose4: [0, 0, -9], loose5: [0, 0, -6], loose1: [0, 0, 9], loose2: [0, 0, 9],
  }),
  // wriggling back, one paw high with a piece of himself in it
  windL: pose({
    body: [-8.7, 0, 18, 1.05, 0.93], head: [1, 4, -10], handL: [-3, -56, -24, 1.12, 1.12], handR: [-6, -2, 14], footL: [-3, 0, 0], footR: [5, -4, -10],
    loose1: [0, 0, 3], loose2: [0, 0, -8], loose3: [-0.4, 0, -31], loose4: [0, 0, -17], loose5: [0, 0, -12],
  }),
  windR: pose({
    body: [4.9, 0, -18, 1.05, 0.93], head: [-1, 4, 10], handR: [3, -56, 24, 1.12, 1.12], handL: [6, -2, -14], footR: [3, 0, 0], footL: [-5, -4, 10],
    loose1: [0, 0, 8], loose2: [0, 0, -4], loose3: [-0.3, 0, -30], loose4: [0, 0, -20], loose5: [0, 0, -19],
  }),
  // he throws with everything he has, hind paws off the floor
  hitL: pose({
    body: [3.1, 1, -17, 1.06, 0.95], head: [2, 7, -4, 1.07, 1.07], handL: [18, -8, 24], handR: [2, -16, 30], footL: [-4, 1, 0], footR: [8, -9, -24],
    loose1: [0, 0, 32], loose2: [0, 0, 19], loose3: [-0.3, -3, -21], loose4: [0, 0, -14], loose5: [0, 0, -12], blow: [-10, 8, -8],
  }),
  hitR: pose({
    body: [-6.6, 1, 17, 1.06, 0.95], head: [-2, 7, 4, 1.07, 1.07], handR: [-18, -8, -24], handL: [-2, -16, -30], footR: [4, 1, 0], footL: [-8, -9, 24],
    loose1: [0, 0, -14], loose2: [0, 0, -35], loose3: [-0.4, 0, -33], loose4: [0, 0, -16], loose5: [0, 0, -12], blow: [10, 8, 8, -1],
  }),
  // up on his hind legs, both front paws in the air
  both: pose({
    body: [-0.3, -6, 0, 0.94, 1.08], head: [0, 1, 0], handL: [-3, -64, -18, 1.1, 1.1], handR: [3, -64, 18, 1.1, 1.1], footL: [2, 0, 6], footR: [-2, 0, -6],
    loose1: [0, 0, 19], loose2: [0, 0, -9], loose3: [-0.7, 0, -12], loose4: [0, 0, -12], loose5: [0, 0, -9],
  }),
  // panting: ears out, the locket swings open and stars come out
  breath: pose({
    body: [0, 0, 0, 1.08, 0.97], head: [0, -6, 0, 1.03, 1], door: [-0.6, 0, 0, 0.16, 1.03], handL: [-3, 13, -10], handR: [3, 13, 10],
    footL: [1, 0, 0], footR: [-1, 0, 0], loose1: [0, 3, -23], loose2: [0, 3, 30], loose3: [-0.4, 0, -48], loose4: [0, 0, -36], loose5: [0, 0, -22],
  }),
  // over he goes onto his side, curled up small so that no part of him swings out of the picture: chin on his chest,
  // one ear folded, all four paws in the air
  stagger: pose({
    ...small(ON_BODY, 0.86), ...small(ON_HEAD, 0.9),
    body: [33, -16, -90, 0.86, 0.86], head: [3.8, 24, 44, 0.9, 0.9], handL: [6, -40, -30], handR: [-19, -62, 4], footL: [52, -66, 28], footR: [17, -20, 34],
    loose1: [1.6, 2.9, 33, 0.9, 0.9], loose2: [-1.6, 2.9, -3, 0.9, 0.9],
    loose3: [-2.1, 2.9, 1, 0.86, 0.86], loose4: [-2.5, 1.1, -7, 0.86, 0.86], loose5: [-1.3, 2.5, -4, 0.86, 0.86],
  }),
  // sat down hard, the tail come round behind his head, one paw on it, the other held out to keep his balance:
  // here the player taps the cores, so everything that carries one is well apart
  dizzy: pose({
    body: [5.9, 2, -8, 1.06, 0.92], head: [-1, 3, -11], handL: [-3.5, -5, 26], handR: [-16, -58, -20], footL: [-4, 0, -14], footR: [7, 0, 14],
    loose1: [0, 0, 36], loose2: [0, 0, 16], loose3: [-3.6, -8, -60], loose4: [0, 0, -40], loose5: [0, 0, -32],
  }),
  // barking without a sound, one paw slapping the floor
  laugh: pose({
    body: [-2.8, -4, 3, 0.98, 1.04], head: [2, -4, -14], handL: [8, 0, 26], handR: [2, -34, 24], footL: [0, 0, 0], footR: [0, -3, -8],
    loose1: [0, 0, 23], loose2: [0, 0, -11], loose3: [0.2, 0, -23], loose4: [0, 0, -9], loose5: [0, 0, -4],
  }),
};

const TAU = Math.PI * 2;
const TAIL = ['loose3', 'loose4', 'loose5'] as const;
const PAWS = ['handL', 'footL', 'footR', 'handR'] as const;

const body: TitanBody = {
  id: 'meteor',
  tier: 8,
  sheet: 'titan/meteor_rig',
  size: [100, 112],
  parts: PARTS,
  cells: { ...CELLS, fistR: CELLS.fistL!, handL: CELLS.palmL!, handR: CELLS.palmL! }, // four paws, one picture for each side of them
  cores: [
    { part: 'handL', at: [0, 0] }, { part: 'handR', at: [0, 0] },
    { part: 'plate1', at: [0, 4] }, { part: 'plate2', at: [0, 4] },
    { part: 'footL', at: [0, 0] }, { part: 'footR', at: [0, 0] },
    { part: 'body', at: [0, -9] },
  ],
  poses: POSES,
  arena: { back: 'titan/meteor_back', mid: 'titan/meteor_mid', front: 'titan/meteor_front', glow: 'titan/meteor_glow' },
  look: { gold: '#FFD23F', danger: '#FF4A3D', room: ['#0E2C36', '#0B2440', '#1A2A38'] },
  live(t, call) {
    // the tail wags whatever happens, each piece a little later than the one before
    for (let i = 0; i < 3; i++) call.move(TAIL[i]!, 0, 0, Math.sin(t * 7.5 - i * 0.7) * (3.5 + i * 1.2));
    call.move('body', Math.sin(t * 7.5 + 0.6) * 0.8, 0, Math.sin(t * 7.5 + 0.6) * 1.2);
    call.move('loose6', 0, 0, Math.sin(t * 3.1) * 7);
    // the paws bob: nothing holds them
    for (let i = 0; i < 4; i++) call.move(PAWS[i]!, 0, -0.8 - Math.sin(t * 2.2 + i * 1.6) * 0.8, 0);
    // now and then an ear listens
    const e = t % 3.4;
    if (e < 0.4) call.move(t % 6.8 < 3.4 ? 'loose1' : 'loose2', 0, 0, Math.sin((e / 0.4) * TAU) * 9);
    // small stars pass on either side of him, never over his face
    for (let i = 0; i < 4; i++) {
      const a = t * 0.5 + (i * TAU) / 4;
      const side = Math.cos(a);
      call.prop('spark', side * 47, -52 + Math.sin(a) * 26 - i * 5, t * 40 + i * 25, 0.6 + 0.35 * Math.sin(t * 3 + i), Math.max(0, Math.abs(side) - 0.72) * 3.4);
    }
    // every eight seconds he brings the piece back, lays it before you and looks up
    const h = t % 8;
    if (h > 4.2) {
      const u = h - 4.2;
      const down = u < 1.3 ? 0 : Math.min(1, (u - 1.3) / 0.35);
      const back = Math.max(0, Math.min(1, (u - 3.3) / 0.4));
      if (u < 1.35 || back > 0.9) {
        call.cell('mouth', 'mouthBall');
        call.move('loose6', -2, 6, 0); // the tongue hangs out below it
      } else call.cell('mouth', 'mouthTalk');
      if (u > 1.1) {
        const drop = down * down * (1 - back);
        call.move('handBall', 0, 53 * drop - (down === 1 && u < 2 ? Math.abs(Math.sin((u - 1.65) * 9)) * 4 * Math.max(0, 1 - (u - 1.65) * 3) : 0), 90 * drop);
      }
      // nose down with it, then a hopeful look
      const dip = Math.sin(Math.min(1, u / 2) * Math.PI);
      call.move('head', 0, 5 * dip, 4 * dip - (u > 2 && u < 3.3 ? 7 * Math.sin(((u - 2) / 1.3) * Math.PI) : 0));
    }
  },
};

export default body;
