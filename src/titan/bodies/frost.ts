/**
 * Titan 5, the Glacier King: a pompous old monarch who hates to be touched, with cheeks that hold a whole winter.
 * Pictures and measures come from art/titan_frost.py; the poses are written here.
 */
import type { DuelPose, TitanBody } from '../bodyTypes';
import { CELLS, PARTS, REST } from './frost.meta';

type Part = keyof typeof REST;
type Move = readonly [dx: number, dy: number, turn: number, sx?: number, sy?: number];

/** His right side shows the pictures of the left one, turned over. */
const TURNED: readonly string[] = ['plate2', 'plate4', 'plate6', 'armUpR', 'armLowR', 'handR', 'loose3'];

/** Moves are written from the resting place; the fight gets places. The waking owl is folded away until he is
 * dizzy, the cheeks are painted full and let in until he breathes, the handkerchief is up his sleeve. */
const pose = (moves: Partial<Record<Part, Move>>, all = false): Record<string, Move> => {
  const out: Record<string, Move> = {};
  const own: Partial<Record<Part, Move>> = all ? { owlUp: [0, 2, 0, 0.001, 0.001], cheeks: [0, 0, 0, 0.76, 0.74], handCloth: [0, -13, 0], ...moves } : moves;
  for (const key of Object.keys(all ? REST : own) as Part[]) {
    const [x, y] = REST[key];
    const [dx, dy, turn, sx = 1, sy = 1] = own[key] ?? [0, 0, 0];
    out[key] = [x + dx, y + dy, turn, TURNED.includes(key) ? -sx : sx, sy];
  }
  return out;
};

/**
 * The sceptre in his right hand: `arm` is how far that hand is turned in the pose (body and arm together), `lean` how the
 * sceptre stands in the room, `slide` how far it is pushed down through the fist, so it stays inside the picture when raised.
 */
const held = (arm: number, lean: number, slide = 0): Move => {
  const a = ((lean - arm) * Math.PI) / 180;
  return [-Math.sin(a) * slide, Math.cos(a) * slide, lean - arm];
};

/**
 * Clockwise is positive: the left arm goes out and up with plus, the right one with minus. Forearm turns beyond 180 are
 * meant: the hand rises before his chest. The short way round is a wide swing off the screen.
 */
const POSES: Record<DuelPose, Record<string, Move>> = {
  // nose in the air, the sceptre planted beside him
  idleA: pose({
    body: [0, 0, -1.5], head: [0, -1, 5], browL: [0, 0.4, 7], browR: [0, 0.4, -7], armUpL: [0, 0, 4], armLowL: [0, 0, -10], armUpR: [0, 0, -17], armLowR: [0, 0, 10], sceptre: held(-8, 2),
  }, true),
  // strokes his beard and thinks of himself
  idleB: pose({
    body: [0, 0, 1.5], head: [1, 0, -6], browL: [0, 1.2, -4], browR: [0, -1, -12], armUpL: [2, 1, -4], armLowL: [0, 0, -102], handL: [0, 0, 24],
    armUpR: [0, 0, -17], armLowR: [0, 0, 8], loose1: [0, 0, 3], loose2: [0, 0, 4], sceptre: held(-8, 3),
  }),
  // the sleeve goes up as if something smelled
  windL: pose({
    body: [2, 0, 7], head: [2, 1, 9], browL: [0, 1, 16], browR: [0, -0.8, 4], armUpL: [1, -2, 92], armLowL: [0, 0, -286], handL: [0, 0, 8],
    armUpR: [0, 0, -12], armLowR: [0, 0, 12], sceptre: held(7, 4, -5),
  }),
  // the sceptre goes up
  windR: pose({
    body: [-2, 0, -7], head: [-2, 1, -9], browL: [0, -0.8, -4], browR: [0, 1, -16], armUpR: [-1, -2, -88], armLowR: [0, 0, 298],
    armUpL: [0, 0, -6], armLowL: [0, 0, -14], sceptre: held(203, 6, 17),
  }),
  hitL: pose({
    body: [2, 2, 8, 1.04, 1.02], head: [3, 5, 5, 1.06, 1.06], browL: [0, 1.4, 14], browR: [0, 1.4, -14], armUpL: [6, 2, -22, 1.05, 0.85], armLowL: [0, 0, -34, 1.12, 0.9],
    armUpR: [-1, 0, -16], armLowR: [0, 0, 28], blow: [-9, 4, 5], crown: [-1, -1, -5], loose1: [0, 0, -9], loose2: [0, 0, -8], loose3: [0, 0, -7], sceptre: held(20, 10, -6),
  }),
  hitR: pose({
    body: [-2, 2, -8, 1.04, 1.02], head: [-3, 5, -5, 1.06, 1.06], browL: [0, 1.4, 14], browR: [0, 1.4, -14], armUpR: [-6, 2, 22, 1.05, 0.85], armLowR: [0, 0, 34, 1.12, 0.9],
    armUpL: [1, 0, 22], armLowL: [0, 0, -36], blow: [9, 4, -5, -1], crown: [1, -1, 5], loose1: [0, 0, 7], loose2: [0, 0, 8], loose3: [0, 0, 9], sceptre: [0, 0, 0, 0.001, 0.001],
  }),
  // both sleeves up: the sceptre comes down on the floor
  both: pose({
    body: [0, -2, 0, 0.97, 1.05], head: [0, 2, 0], browL: [0, 1.2, 18], browR: [0, 1.2, -18], armUpL: [1, -3, 112], armLowL: [0, 0, -314], armUpR: [-1, -3, -108],
    armLowR: [0, 0, 314], sceptre: held(206, -2, 17),
  }),
  // leaning back 12 degrees, a whole winter in his cheeks: away from the sceptre, so nothing hides them
  breath: pose({
    body: [-2, 1, -11, 1.06, 0.98], head: [-1, -1, -3, 1.04, 1.02], cheeks: [0, 0, 0, 1.36, 1.3], browL: [-1, -0.6, 12], browR: [1, -0.6, -12], whiskers: [0, -1.4, 0, 1.12, 0.96],
    armUpL: [1, 0, 4], armLowL: [0, 0, -4], armUpR: [0, 0, -24], armLowR: [0, 0, 14], crown: [0, -1.5, 0], sceptre: held(-21, 7, 6),
  }),
  // the crown slips over one eye
  stagger: pose({
    body: [-3, 1, 14], head: [2, 2, 9], crown: [5.5, 9, 21], browL: [0, -1, -16], browR: [0, 0, 12], armUpL: [0, -1, 92], armLowL: [0, 0, -320],
    armUpR: [-1, 0, -26], armLowR: [0, 0, 20], loose1: [0, 0, 12], loose2: [0, 0, 14], loose3: [0, 0, 16], sceptre: held(8, 3, -4),
  }),
  // the crown spins on, the owl looks out
  dizzy: pose({
    body: [2, 2, -10, 1.02, 0.96], head: [-2, 4, -14], crown: [-3, 0, -13], owl: [0, 1, 0, 0.001, 0.001], owlUp: [0, -1.5, 14, 1.3, 1.3], browL: [0, -2.6, -18], browR: [0, -1, 18],
    armUpL: [1, 2, 18], armLowL: [0, 0, -22], armUpR: [-1, 3, -4], armLowR: [0, 0, 14], loose1: [0, 0, -9], loose2: [0, 0, -11], loose3: [0, 0, -9], sceptre: held(0, -8),
  }),
  // "ho", a hand on the beard
  laugh: pose({
    body: [0, 0, -4, 1.04, 0.99], head: [-1, -3, -13], browL: [0, -0.8, 10], browR: [0, -0.8, -10], armUpL: [3, 1, 4], armLowL: [0, 0, -94], handL: [0, 0, 10],
    armUpR: [0, -1, -30], armLowR: [0, 0, 22], whiskers: [0, -0.8, 0, 1.06, 1], sceptre: held(-12, -8, 2),
  }),
};

const picture = (name: Part) => PARTS.find((p) => p.name === name)!;

const body: TitanBody = {
  id: 'frost',
  tier: 5,
  sheet: 'titan/frost_rig',
  size: [96, 115],
  parts: PARTS,
  // the robe is what falls off him in the end: the same two pictures again, as things of their own
  cells: { ...CELLS, cheekFull: picture('cheeks'), crack2: CELLS.crack1!, crack4: CELLS.crack3!, crack6: CELLS.crack5!, stump3: CELLS.stump1!,
    // cells of a turned slot are turned with it
    handL: CELLS.openL!, fistR: CELLS.fistL!, handR: CELLS.openL!, robe: picture('body'), robeHem: picture('legs') },
  // the strands come first: in his beard phase core 0, 1 and 2 are the strands from left to right
  cores: [
    { part: 'loose1', at: [-1.5, 21] }, { part: 'loose2', at: [0, 25] }, { part: 'loose3', at: [1.5, 21] },
    { part: 'handL', at: [0, 9] }, { part: 'handR', at: [0, 9] },
    { part: 'plate3', at: [-1.5, 0] }, { part: 'plate4', at: [1.5, 0] },
  ],
  poses: POSES,
  arena: { back: 'titan/frost_back', mid: 'titan/frost_mid', front: 'titan/frost_front', glow: 'titan/frost_glow' },
  look: { gold: '#FFD23F', danger: '#FF4A3D', room: ['#16303C', '#1D3442', '#0B1626'] },
  live(t, call) {
    // the brows have a mind of their own; the beard is never quite still
    call.move('browL', 0, Math.sin(t * 1.3) * 0.5, Math.sin(t * 0.9) * 3);
    call.move('browR', 0, Math.sin(t * 1.3 + 2.1) * 0.6, Math.sin(t * 0.7 + 1) * 4);
    for (let i = 0; i < 3; i++) call.move(i === 0 ? 'loose1' : i === 1 ? 'loose2' : 'loose3', 0, 0, Math.sin(t * 1.5 - i * 0.7) * 1.8);
    // the owl breathes in her sleep
    call.move('owl', 0, Math.sin(t * 2.1) * 0.25, Math.sin(t * 1.05) * 2);
    // snow sifts out of the crown and falls past his shoulders, not over his face
    for (let i = 0; i < 2; i++) {
      const k = (t * 0.17 + i * 0.5) % 1;
      const side = i % 2 ? 1 : -1;
      call.prop('flake', side * (22 + k * 16 + i) + Math.sin(t * 1.4 + i * 2) * 2.5, -92 + k * 88, t * 50 * side, 0.7 + (i % 3) * 0.2, Math.sin(k * Math.PI) ** 0.6);
    }
    // every six seconds he wipes the shoulder where somebody might have touched him
    const h = t % 6;
    if (h > 4.2) {
      const k = Math.min(1, Math.sin(((h - 4.2) / 1.8) * Math.PI) * 1.9);
      const rub = Math.sin(t * 15) * k;
      call.move('handCloth', 0, 22 * k, rub * 7);
      call.move('armUpL', 1.5 * k, 0, -27 * k);
      call.move('armLowL', 0, 0, -64 * k + rub * 9);
      call.move('head', 0, 1 * k, 8 * k);
      call.move('browR', 0, -2 * k, -8 * k);
      if (k > 0.7) call.cell('eyes', 'eyesHalf');
    }
  },
};

export default body;
