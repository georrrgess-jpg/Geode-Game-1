/**
 * Titan 1, the River Warden: a huge sleepy grandfather of stone who is sorry that he has to do this. His frog
 * is braver than he is. Pictures and measures come from art/titan_pebble.py; the poses are written here.
 */
import type { DuelPose, TitanBody } from '../bodyTypes';
import { CELLS, PARTS, REST } from './pebble.meta';

type Part = keyof typeof REST;
type Move = readonly [dx: number, dy: number, turn: number, sx?: number, sy?: number];

/** Moves are written from the resting place, so an artist reads "arm up 150 degrees"; the fight gets places. */
const pose = (moves: Partial<Record<Part, Move>>, all = false): Record<string, Move> => {
  const out: Record<string, Move> = {};
  for (const key of Object.keys(all ? REST : moves) as Part[]) {
    const [x, y] = REST[key];
    const [dx, dy, turn, sx = 1, sy = 1] = moves[key] ?? [0, 0, 0];
    out[key] = [x + dx, y + dy, turn, sx, sy];
  }
  return out;
};

/**
 * Clockwise is positive: the left arm goes out and up with plus, the right one with minus. A raised forearm is written
 * the long way round (-314, not 46): so it folds before his chest on its way up and never sweeps out of the screen.
 */
const POSES: Record<DuelPose, Record<string, Move>> = {
  // half asleep, chin on his chest, the long hands on the floor
  idleA: pose({ body: [0, 1, 1.5], head: [0, 3, 3], armUpL: [0, 0, 5], armLowL: [0, 0, -7], armUpR: [0, 0, -4], armLowR: [0, 0, 5] }, true),
  // he scratches the moss and has no idea what he will find
  idleB: pose({ body: [-1, 0, -2.5], head: [0.5, 0, 9], armUpR: [-1, -1, -152], armLowR: [0, 0, 298], handR: [0, 0, -18], armUpL: [0, 0, 9], armLowL: [0, 0, -16] }),
  windL: pose({
    body: [2, 0, 6], head: [2, -1, -5], armUpL: [2, 0, 132], armLowL: [0, 0, -314], handL: [0, 0, -12], armUpR: [-2, 1, 4], armLowR: [0, 0, 26],
    frog: [7, 3, -10], loose2: [0, 0, -8],
  }),
  windR: pose({
    body: [-2, 0, -6], head: [-2, -1, 5], armUpR: [-2, 0, -132], armLowR: [0, 0, 314], handR: [0, 0, 12], armUpL: [2, 1, -4], armLowL: [0, 0, -26],
    frog: [0, 0, 6], loose2: [0, 0, 8],
  }),
  hitL: pose({
    body: [2, 4, 8, 1.04, 1.02], head: [3, 6, 5, 1.04, 1.04], armUpL: [6, 2, -24, 1.05, 0.8], armLowL: [0, 0, -30, 1.15, 0.9],
    armUpR: [-7, -4, -26], armLowR: [0, 0, 38], blow: [-9, 6, 5], frog: [2, 2, 12], loose2: [0, 0, -16],
  }),
  hitR: pose({
    body: [-2, 4, -8, 1.04, 1.02], head: [-3, 6, -5, 1.04, 1.04], armUpR: [-6, 2, 24, 1.05, 0.8], armLowR: [0, 0, 30, 1.15, 0.9],
    armUpL: [7, -4, 26], armLowL: [0, 0, -38], blow: [9, 6, -5, -1], frog: [9, -2, -14], loose2: [0, 0, 16],
  }),
  both: pose({
    body: [0, 1, 0, 0.98, 1.02], head: [0, 2, 0], armUpL: [4, -1, 140], armLowL: [0, 0, -320], armUpR: [-4, -1, -140], armLowR: [0, 0, 320],
    frog: [12, 5, 0],
  }),
  // he takes the whole river into his cheeks
  breath: pose({
    body: [0, 0, 0, 1.03, 1.02], head: [0, -4, 0, 1.05, 1.03], armUpL: [2, 1, 38], armLowL: [0, 0, -98], armUpR: [-2, 1, -38], armLowR: [0, 0, 98],
    stache: [0, -2.4, 0, 1.12, 0.8], loose1: [0, 0, 0, 1.12, 0.9], frog: [2, -1, -8],
  }),
  // he sits down for a moment
  stagger: pose({
    legs: [0, 1, 0, 1.16, 0.86], body: [-1, 11, 7, 1.05, 0.95], head: [-1, 3, -10], armUpL: [7, 1, 34], armLowL: [0, 0, -56], handL: [0, 0, 40],
    armUpR: [-7, -3, -36], armLowR: [0, 0, 46], handR: [0, 0, -34], frog: [2, -7, -18], loose1: [0, 0, 12], loose2: [0, -1, -24],
  }),
  // the frog has jumped onto his hat to see what is the matter
  dizzy: pose({
    body: [2, 3, -7, 1.02, 0.97], head: [-3, 4, -14], armUpL: [3, -1, 16], armLowL: [0, 0, -30], armUpR: [-1, 1, -8], armLowR: [0, 0, 30],
    frog: [16, -26, -14], loose2: [0, 0, 12],
  }),
  // all belly and no sound
  laugh: pose({
    body: [0, 0, 3, 1.04, 0.98], head: [1, -3, 12], armUpL: [2, 1, 22], armLowL: [0, 0, -82], armUpR: [-2, 1, -28], armLowR: [0, 0, 88],
    frog: [3, -3, 10], loose1: [0, 0, -8],
  }),
};

const body: TitanBody = {
  id: 'pebble',
  tier: 1,
  sheet: 'titan/pebble_rig',
  size: [100, 116],
  parts: PARTS,
  cells: CELLS,
  cores: [
    { part: 'handL', at: [0, 7] }, { part: 'handR', at: [0, 7] },
    { part: 'plate3', at: [-1, -1.5] }, { part: 'plate4', at: [1, -1.5] },
    { part: 'plate5', at: [0, 0] }, { part: 'plate6', at: [0, 0] },
    { part: 'door', at: [0, 0] },
  ],
  poses: POSES,
  arena: { back: 'titan/pebble_back', mid: 'titan/pebble_mid', front: 'titan/pebble_front', glow: 'titan/pebble_glow' },
  look: { gold: '#FFD23F', danger: '#FF4A3D', room: ['#22302F', '#1B3238', '#141F33'] },
  live(t, call) {
    // the river has soaked him: a drop gathers under the hat, falls, and the next one gathers
    const k = (t * 0.45) % 1;
    call.move('loose3', 0, k < 0.6 ? 0 : ((k - 0.6) / 0.4) ** 2 * 62, 0);
    // the frog looks about and settles again
    call.move('frog', 0, -(Math.max(0, Math.sin(t * 1.35)) ** 8) * 1.6, Math.sin(t * 0.9) * 2.5);
    call.move('vent', 0, Math.sin(t * 5) * 0.12, 0);
    call.move('stache', 0, Math.sin(t * 2.6) * 0.3, 0);
    // every six seconds he yawns, and the frog cannot look
    const h = t % 6;
    if (h > 4) {
      const y = Math.sin(((h - 4) / 2) * Math.PI) ** 0.7;
      call.move('head', 0, -4.5 * y, -7 * y);
      call.move('body', 0, -0.8 * y, 0);
      call.move('armUpL', 0, -1.5 * y, 10 * y);
      call.move('armUpR', 0, -1.5 * y, -10 * y);
      call.move('stache', 0, -1.6 * y, 0);
      if (y > 0.45) {
        call.cell('mouth', 'mouthRoar');
        call.cell('eyes', 'eyesShut');
        call.cell('frog', 'frogHide');
      }
    }
  },
};

export default body;
