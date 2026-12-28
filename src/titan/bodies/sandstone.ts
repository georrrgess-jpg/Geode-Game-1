/**
 * Titan 3, the Canyon Sphinx Stone: she knows the answer, she knows that you do not, and she enjoys it. Pictures and
 * measures come from art/titan_sandstone.py; the poses are written here.
 */
import type { DuelPose, TitanBody } from '../bodyTypes';
import { CELLS, PARTS, REST } from './sandstone.meta';

type Part = keyof typeof REST;
type Move = readonly [dx: number, dy: number, turn: number, sx?: number, sy?: number];
type Moves = Partial<Record<Part, Move>>;

/** Her right side is the left one's picture turned over. */
const FLIPPED: ReadonlySet<string> = new Set(['armUpR', 'armLowR', 'handR', 'loose3']);
/** The middle of the riddle lock, from the joint of the body. */
const LOCK = [0, -13.4] as const;

/** Moves are written from the resting place; the fight gets places. */
const pose = (moves: Moves, all = false): Record<string, Move> => {
  const out: Record<string, Move> = {};
  for (const key of Object.keys(all ? REST : moves) as Part[]) {
    const [x, y] = REST[key];
    const [dx, dy, turn, sx = 1, sy = 1] = moves[key] ?? [0, 0, 0];
    out[key] = [x + dx, y + dy, turn, FLIPPED.has(key) ? -sx : sx, sy];
  }
  return out;
};

/** No sand: in most poses it would hang in the air beside her. */
const DRY = [0, -4, 0, 0.01, 0.01] as const;

/** Clockwise is positive: the left arm goes out and up with plus, the right one with minus. A raised forearm turns the
 *  other way round (-312, not 48), so it comes up before her chest and never leaves a narrow screen. */
const POSES: Record<DuelPose, Record<string, Move>> = {
  // chin up, paws folded before her, the riddle unsolved
  idleA: pose({
    head: [0, -0.6, 2.5], armUpL: [0, 0, -4], armLowL: [0, 0, 2], armUpR: [0, 0, 4], armLowR: [0, 0, -2],
    // sand trickles from the edge of the headdress; in other poses the same part is her breath, or runs from an ear
    sand: [-31.2, -5.4, 0, 0.62, 0.95],
  }, true),
  // looks at her claws and finds them perfect
  idleB: pose({ body: [1, 0, 1], head: [1, 0.5, -8], armUpL: [2, 0, 8], armLowL: [0, 0, -194], handL: [0, 0, 6],
    sand: DRY,
  }),
  windL: pose({
    body: [2.5, 0, 7], head: [2, 1, -3], plate3: [3, 7, -16], armUpL: [2.5, -3, 106], armLowL: [0, 0, -290], handL: [0, 0, -14, 1.06, 1.14],
    armUpR: [0, 0, 2], armLowR: [0, 0, 8], sand: DRY,
  }),
  windR: pose({
    body: [-2.5, 0, -7], head: [-2, 1, 3], plate4: [-3, 7, 16], armUpR: [-2.5, -3, -106], armLowR: [0, 0, 290], handR: [0, 0, 14, 1.06, 1.14],
    armUpL: [0, 0, -2], armLowL: [0, 0, -8], sand: DRY,
  }),
  // a cat's swat: across the body, a flick at the end
  hitL: pose({
    body: [2, 3, 8, 1.05, 1.03], head: [4, 5, 6, 1.06, 1.06], armUpL: [5, 2, -30, 1.05, 0.85], armLowL: [0, 0, -52, 1.1, 0.95],
    armUpR: [-3, -1, -30], armLowR: [0, 0, 100], blow: [-9, 6, 10], sand: DRY,
  }),
  hitR: pose({
    body: [-2, 3, -8, 1.05, 1.03], head: [-4, 5, -6, 1.06, 1.06], armUpR: [-5, 2, 30, 1.05, 0.85], armLowR: [0, 0, 52, 1.1, 0.95],
    armUpL: [3, -1, 30], armLowL: [0, 0, -100], blow: [9, 6, -10, -1], sand: DRY,
  }),
  // pushes herself up and hangs over you, both paws ready to pounce
  both: pose({
    body: [0, -6, 0, 0.98, 1.06], head: [0, 4, 0, 1.05, 1.05], plate3: [3, 7, -16], armUpL: [4.8, -3, 113], armLowL: [0, 0, -297], handL: [0, 0, 26, 1.06, 1.14],
    plate4: [-3, 7, 16], armUpR: [-4.8, -3, -113], armLowR: [0, 0, 297], handR: [0, 0, -26, 1.06, 1.14], sand: DRY,
  }),
  // blows sand from her palm
  breath: pose({
    body: [0, 1, -2, 1.04, 0.99], head: [1, -3, 4, 1.05, 1.02], armUpL: [2, 1, 6], armLowL: [0, 0, -106], handL: [0, 0, 22],
    armUpR: [0, 0, -8], armLowR: [0, 0, 4], sand: [-3, 0, 78, 1.7, 1.35],
  }),
  // the headdress slips over one eye
  stagger: pose({
    body: [-1, 1, 13], head: [2, 1, 10], crown: [3, 4, 13], armUpL: [3, -1, 92], armLowL: [0, 0, -228], handL: [0, 0, 14],
    armUpR: [-2, 1, 10], armLowR: [0, 0, 16], sand: DRY,
  }),
  dizzy: pose({
    body: [4, 3, -9, 1.02, 0.96], head: [-1, 6, -18], crown: [0, 1, -5], armUpL: [4, -2, 2], armLowL: [0, 0, -24], armUpR: [-3, 3, 14], armLowR: [0, 0, 14],
    sand: [-19, -31, 30, 0.8, 1.25],
  }),
  // behind a paw, as if you had said something charming
  laugh: pose({
    body: [0, 0, 4, 1.02, 0.99], head: [1, -2, 11], armUpR: [-3, 0, 26], armLowR: [0, 0, 104], handR: [0, 0, 4],
    armUpL: [0, 0, 34], armLowL: [0, 0, -62], sand: DRY,
  }),
};

/** What a script may ask for by number: gem1Lit, gem1Wink, seal1Lit. The dark ones and the winks share a picture. */
const cells: TitanBody['cells'] = {
  ...CELLS,
  gem1Wink: CELLS.gemWink!, gem2Wink: CELLS.gemWink!, gem3Wink: CELLS.gemWink!,
  fistR: PARTS.find((p) => p.name === 'handR')!,
  handL: CELLS.palmL!, handR: CELLS.palmL!,
};

const body: TitanBody = {
  id: 'sandstone',
  tier: 3,
  sheet: 'titan/sandstone_rig',
  size: [97, 113],
  parts: PARTS,
  cells,
  cores: [
    { part: 'handL', at: [0, 9] }, { part: 'handR', at: [0, 9] },
    { part: 'plate3', at: [-2, -1] }, { part: 'plate4', at: [2, -1] },
    { part: 'plate5', at: [0, 0] }, { part: 'plate6', at: [0, 0] },
    { part: 'body', at: LOCK },
  ],
  poses: POSES,
  arena: { back: 'titan/sandstone_back', mid: 'titan/sandstone_mid', front: 'titan/sandstone_front', glow: 'titan/sandstone_glow' },
  look: { gold: '#FFD23F', danger: '#FF4A3D', room: ['#2A2A33', '#4A3220', '#141C30'] },
  // Only what no thumb is after moves here: her paws carry seals, and she may be waiting for an answer. The look at her
  // claws is the pose idleB, which the deck calls between two riddles.
  live(t, call) {
    // the tip of the tail writes a question mark, over and over: down the hook, a pause, the dot
    const w = (t * 0.36) % 1;
    const write = w < 0.7 ? Math.sin((w / 0.7) * Math.PI * 2) : 0;
    const dot = w > 0.78 && w < 0.92 ? Math.sin(((w - 0.78) / 0.14) * Math.PI) : 0;
    call.move('loose1', 0, dot * 1.6, write * 5 - 2 - dot * 4);
    call.move('tail', 0, 0, Math.sin(t * 0.9) * 0.9);
    call.move('sand', Math.sin(t * 5.3) * 0.2, 0, Math.sin(t * 2.1) * 2.2);
    // she tilts her head now and then: well, do you know it?
    const h = t % 7;
    if (h > 4.8) call.move('head', 0, 0, -3 * Math.sin(((h - 4.8) / 2.2) * Math.PI) ** 2);
  },
};

export default body;
