/**
 * Titan 4, the Grotto Heart: a drama queen the size of a cave. The whole room beats with her. Pictures and
 * measures come from art/titan_amethyst.py; the poses are written here.
 */
import type { DuelPose, TitanBody } from '../bodyTypes';
import { CELLS, PARTS, REST } from './amethyst.meta';

type Part = keyof typeof REST;
type Move = readonly [dx: number, dy: number, turn: number, sx?: number, sy?: number];
type Moves = Partial<Record<Part, Move>>;

/** Moves are written from the resting place. The great sleeves hang from the elbows whatever the arms do. */
const pose = (moves: Moves, all = false): Record<string, Move> => {
  const lean = moves.body?.[2] ?? 0;
  const hang = (arm: Part): Move => [0, 0, -((moves[arm]?.[2] ?? 0) + lean) * 0.97, 0.74, 0.88];
  const full: Moves = { loose1: hang('armUpL'), loose2: hang('armUpR'), ...moves };
  const out: Record<string, Move> = {};
  for (const key of Object.keys(all ? REST : full) as Part[]) {
    const [x, y] = REST[key];
    const [dx, dy, turn, sx = 1, sy = 1] = full[key] ?? [0, 0, 0];
    out[key] = [x + dx, y + dy, turn, sx, sy];
  }
  return out;
};
/** How far from straight down the two bones of an arm point outwards in the pictures. */
const slope = ([x, y]: readonly [number, number, number]): number => (Math.atan2(x, y) * 180) / Math.PI;
const UPPER = slope(REST.armLowR);
const FORE = slope(REST.handR);
/** Shoulders drawn in a little, or an arm that swings through the level touches the edge of a phone. */
const TUCK = 2.5;
/**
 * One arm, told by where its bones point as the player sees it: 0 down, 90 away from her, 180 up, 270 across her.
 * `lean` is the turn of the body. The elbow bends one way round only, so that between two poses the hand passes
 * across her body: the other way it would swing out of a phone's picture.
 */
const arm = (side: 'L' | 'R', lean: number, upper: number, fore: number, hand: number): Moves => {
  const s = side === 'L' ? 1 : -1;
  const round = (v: number, from: number): number => ((((v - from) % 360) + 360) % 360) + from;
  const bend = fore - upper + UPPER - FORE;
  return {
    [`armUp${side}`]: [s * TUCK, 0, s * (upper - UPPER) - lean],
    [`armLow${side}`]: [0, 0, s * round(bend, side === 'L' ? 0 : -340)],
    [`hand${side}`]: [0, 0, s * round(hand - fore + FORE, -180)],
  };
};
/** Folded away; it opens with the pose that needs it. */
const NO_FAN: Move = [0, 0, 180, 0.001, 0.001];

const POSES: Record<DuelPose, Record<string, Move>> = {
  // the back of the hand to her brow, the other on her hip: how she suffers
  idleA: pose({
    body: [0, 0, -3], head: [0, 0.5, 6], ...arm('L', -3, 132, 200, 220), ...arm('R', -3, 46, -36, -14), fan: NO_FAN,
  }, true),
  // a hand on her heart
  idleB: pose({
    body: [0, 0, 3], head: [0, -1, -7], ...arm('R', 3, 38, 252, 262), ...arm('L', 3, 44, 8, 30),
  }),
  // an arm swept out to the balconies
  windL: pose({
    body: [-1, 0, 8], head: [2, 1, -3], ...arm('L', 8, 132, 176, 170), ...arm('R', 8, 34, 254, 262),
  }),
  windR: pose({
    body: [1, 0, -8], head: [-2, 1, 3], ...arm('R', -8, 132, 176, 170), ...arm('L', -8, 34, 254, 262),
  }),
  hitL: pose({
    body: [-2, 3, 8, 1.04, 1.02], head: [1, 4, 5, 1.05, 1.05], ...arm('L', 8, 14, 20, 20), ...arm('R', 8, 50, 285, 290), blow: [-7, 3, 16],
  }),
  hitR: pose({
    body: [2, 3, -8, 1.04, 1.02], head: [-1, 4, -5, 1.05, 1.05], ...arm('R', -8, 14, 20, 20), ...arm('L', -8, 50, 285, 290), blow: [7, 3, -16, -1],
  }),
  // both arms wide and the head thrown back
  both: pose({
    body: [0, -1, 0, 0.98, 1.04], head: [0, 1, 0, 1, 0.97], ...arm('L', 0, 128, 180, 174), ...arm('R', 0, 128, 180, 174),
  }),
  // the long note: hands to her cheeks, the locket swings open and the heart shines out
  breath: pose({
    body: [0, 1, 0, 1.03, 1], head: [0, -3, 0, 1.02, 1.03], ...arm('L', 0, 64, 205, 200), ...arm('R', 0, 64, 205, 200),
    plate1: [-1.5, 0, 0, 0.32, 1.04], plate2: [1.5, 0, 0, 0.32, 1.04],
  }),
  // a faint, falling backward; one eye looks whether anybody saw it
  stagger: pose({
    body: [-6, 1, 13], head: [1, 1, 9], ...arm('R', 13, 116, 206, 218), ...arm('L', 13, 38, 6, 20), plate1: [0, 0, 5], plate2: [0, 0, -5],
  }),
  // fanning herself with a slice of agate
  dizzy: pose({
    body: [2, 3, -6, 1.02, 0.96], head: [0, 4, -8], ...arm('R', -6, 36, 200, 168), fan: [0, 0, 158], ...arm('L', -6, 46, -30, -8),
  }),
  // high and silent, a hand on the hip and one before her mouth
  laugh: pose({
    body: [0, 0, -4, 1.02, 1], head: [0, -3, -11], ...arm('L', -4, 62, 226, 232), ...arm('R', -4, 66, -46, -40),
  }),
};

/** Ninety beats a minute, the time of her strings. */
const BEAT = 60 / 90;

const body: TitanBody = {
  id: 'amethyst',
  tier: 4,
  sheet: 'titan/amethyst_rig',
  size: [108, 111],
  parts: PARTS,
  cells: CELLS,
  cores: [
    { part: 'handL', at: [0, 5] }, { part: 'handR', at: [0, 7] },
    { part: 'plate3', at: [0, 0] }, { part: 'plate4', at: [0, 0] },
    { part: 'plate5', at: [-3, 3] }, { part: 'plate6', at: [7, 6] },
    { part: 'body', at: [0, -13.6] },
  ],
  poses: POSES,
  arena: { back: 'titan/amethyst_back', mid: 'titan/amethyst_mid', front: 'titan/amethyst_front', glow: 'titan/amethyst_glow' },
  look: { gold: '#FFD23F', danger: '#FF4A3D', room: ['#12302F', '#050B0E', '#1B4540'] },
  live(t, call) {
    // the heart: a strong beat and its echo
    const b = (t / BEAT) % 1;
    call.cell('beat', b < 0.16 ? 'heartL' : b < 0.3 ? 'heartM' : b > 0.42 && b < 0.54 ? 'heartM' : 'heartS');
    // earrings and veil are never quite still
    call.move('loose3', 0, 0, Math.sin(t * 2.1) * 4);
    call.move('loose4', 0, 0, Math.sin(t * 2.1 + 0.7) * 4);
    call.move('loose5', 0, 0, Math.sin(t * 1.3) * 2.5);
    call.move('loose6', 0, 0, Math.sin(t * 1.3 + 1) * 2.5);
    // every seven seconds a sigh, so deep that a splinter breaks off her
    const h = t % 7;
    if (h > 4.4) {
      const k = Math.sin(Math.min(1, (h - 4.4) / 1.5) * Math.PI) ** 0.8;
      call.move('head', -0.6 * k, 2.2 * k, 5 * k);
      call.move('body', 0, 0.8 * k, 0);
      call.move('armUpR', 0, 1 * k, -7 * k);
      if (k > 0.4) { call.cell('mouth', 'mouthO'); call.cell('eyes', 'eyesHalf'); }
    }
    // the splinter comes off the rock on her brow. The crest itself stays whole: it counts her blows in
    const f = h - 5;
    if (f > 0 && f < 0.95) call.prop('chip', 13 + f * 34, -95 - f * 52 + f * f * 150, 12 + f * 300, 1.15, Math.min(1, (0.95 - f) * 6));
  },
};

export default body;
