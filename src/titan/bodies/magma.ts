/**
 * Titan 6, the Rift Furnace: a hothead the size of a house who overheats and has to let off steam. The model the
 * other seven follow. Pictures and measures come from art/titan_magma.py; the poses are written here.
 */
import type { DuelPose, TitanBody } from '../bodyTypes';
import { CELLS, PARTS, REST } from './magma.meta';

type Part = keyof typeof REST;
type Move = readonly [dx: number, dy: number, turn: number, sx?: number, sy?: number];

/** Moves are written from the resting place, so an artist reads "arm up 115 degrees"; the fight gets places. */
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
 * Clockwise is positive: the left arm goes out and up with plus, the right one with minus. A raised arm moves out of its
 * shoulder plate, and the plate gives way, so that the upper arm is seen between them: without it the fist floats.
 * Forearm turns beyond 180 are meant: the fist rises before his chest. The short way round is a wide swing off the screen.
 */
const POSES: Record<DuelPose, Record<string, Move>> = {
  // leaning back, sure of himself, the great fists hanging
  idleA: pose({ shadow: [0, 0, 0, 2, 2], body: [0, 0, -2], head: [0, 0.5, 3], armUpL: [0.5, 0, 9], armLowL: [0, 0, -14], armUpR: [-0.5, 0, -5], armLowR: [0, 0, 10] }, true),
  // fists on his hips, chin up
  idleB: pose({ body: [0, 0, 1], head: [0, -1.5, -4], armUpL: [0, -1, 42], armLowL: [0, 0, -98], armUpR: [0, -1, -42], armLowR: [0, 0, 98] }),
  windL: pose({
    body: [3.5, 0, 6], head: [2, 1, -2], armUpL: [-5, 0, 116], armLowL: [0.5, 1.5, -278], plate3: [4.5, 3.5, -6], armUpR: [-1, 1, 14], armLowR: [0, 0, 44],
    chimneyL: [0, -1, 0], loose3: [0, 0, -8],
  }),
  windR: pose({
    body: [-3.5, 0, -6], head: [-2, 1, 2], armUpR: [5, 0, -116], armLowR: [-0.5, 1.5, 278], plate4: [-4.5, 3.5, 6], armUpL: [1, 1, -14], armLowL: [0, 0, -44],
    chimneyR: [0, -1, 0], loose3: [0, 0, 8],
  }),
  hitL: pose({
    body: [2, 3, 7, 1.05, 1.03], head: [3, 5, 4, 1.06, 1.06], armUpL: [6, 2, -24, 1.05, 0.8], armLowL: [0, 0, -30, 1.15, 0.9],
    armUpR: [-2, 0, -22], armLowR: [0, 0, 118], blow: [-9, 6, 5], loose3: [0, 0, -16],
  }),
  hitR: pose({
    body: [-2, 3, -7, 1.05, 1.03], head: [-3, 5, -4, 1.06, 1.06], armUpR: [-6, 2, 24, 1.05, 0.8], armLowR: [0, 0, 30, 1.15, 0.9],
    armUpL: [2, 0, 22], armLowL: [0, 0, -118], blow: [9, 6, -5, -1], loose3: [0, 0, 16],
  }),
  both: pose({
    body: [0, -2, 0, 0.98, 1.04], head: [0, 3, 0], armUpL: [-3, -4.5, 141], armLowL: [0.5, 1.5, -302], armUpR: [3, -4.5, -141], armLowR: [-0.5, 1.5, 302],
    plate3: [4, 3.5, -6], plate4: [-4, 3.5, 6],
  }),
  // the belly door swings open, cheeks full
  breath: pose({
    body: [0, 1, 0, 1.05, 0.99], head: [0, -3, 0, 1.06, 1], door: [-0.6, 0, 0, 0.2, 1.03],
    armUpL: [2, 1, 18], armLowL: [0, 0, -195], armUpR: [-2, 1, -18], armLowR: [0, 0, 195],
  }),
  stagger: pose({
    body: [-2, 1, 14], head: [2, 1, 8], crown: [0, 0, 4], armUpL: [-3.5, -3, 109], armLowL: [0.5, 1.5, -302], plate3: [4.5, 3, -6], armUpR: [-3, 0, -18], armLowR: [0, 0, 62],
    door: [0, 0, 5], loose3: [0, 0, -26],
  }),
  dizzy: pose({
    body: [2, 3, -9, 1.02, 0.96], head: [-2, 5, -17], armUpL: [4, 3, 20], armLowL: [0, 0, -18], armUpR: [-3, 4, 2], armLowR: [0, 0, 26],
    door: [0, 0, -6], loose3: [0, 0, 9],
  }),
  // hands on the belly, head thrown back
  laugh: pose({
    body: [0, 0, -3, 1.03, 0.99], head: [-1, -3, -11], armUpL: [1, 1, 34], armLowL: [0, 0, -90], armUpR: [-2, -1, -112], armLowR: [0, 0, -86],
    chimneyL: [0, -2, -3], chimneyR: [0, -2, 3],
  }),
};

const body: TitanBody = {
  id: 'magma',
  tier: 6,
  sheet: 'titan/magma_rig',
  size: [98, 118],
  parts: PARTS,
  cells: CELLS,
  cores: [
    { part: 'handL', at: [0, 9] }, { part: 'handR', at: [0, 9] },
    { part: 'plate3', at: [-1.5, -2] }, { part: 'plate4', at: [1.5, -2] },
    { part: 'plate1', at: [0, 0] }, { part: 'plate2', at: [0, 0] },
    { part: 'body', at: [0, -15.5] },
  ],
  poses: POSES,
  arena: { back: 'titan/magma_back', mid: 'titan/magma_mid', front: 'titan/magma_front', glow: 'titan/magma_glow' },
  look: { gold: '#FFD23F', danger: '#FF4A3D', room: ['#1E262C', '#3A1E14', '#120C0B'] },
  live(t, call) {
    // the chimneys breathe out of step with each other; the shovel swings on its chain
    for (let i = 0; i < 2; i++) {
      const k = (t * 0.42 + i * 0.5) % 1;
      call.move(i ? 'loose2' : 'loose1', (i ? 1 : -1) * k * 2.5, -k * 5, (i ? 1 : -1) * k * 14);
    }
    call.move('loose3', 0, 0, Math.sin(t * 1.7) * 5);
    // sparks climb beside him, never over his face
    for (let i = 0; i < 2; i++) {
      const k = (t * 0.31 + i / 2) % 1;
      call.prop('spark', (i % 2 ? 40 : -40) + Math.sin(t * 2 + i * 2) * 4, -8 - k * 84, 0, 0.8 - k * 0.4, Math.sin(k * Math.PI));
    }
    // every six seconds he blows on his knuckles
    const h = t % 6;
    if (h > 4.6) {
      const k = Math.sin(((h - 4.6) / 1.4) * Math.PI) ** 0.7;
      call.move('armUpL', 0, 0, 14 * k);
      call.move('armLowL', 0, 0, -108 * k);
      call.move('head', -1 * k, 1.5 * k, -7 * k);
      if (k > 0.75) call.cell('mouth', 'mouthO');
    }
  },
};

export default body;
