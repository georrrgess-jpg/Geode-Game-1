/**
 * Titan 7, the Crowned Vault: a safe with a marble head who cheats with his sceptre. Only a blow with a lit gem in
 * the crown is real. Pictures and measures come from art/titan_royal.py; the poses are written here.
 */
import type { DuelPose, TitanBody } from '../bodyTypes';
import { CELLS, PARTS, REST } from './royal.meta';

type Part = keyof typeof REST;
type Move = readonly [dx: number, dy: number, turn: number, sx?: number, sy?: number];
type Moves = Partial<Record<Part, Move>>;

const DEG = 180 / Math.PI;

const LEAN = 17; // the pauldron's fringe points this far inward as it was modelled
const near = (v: number): number => ((((v + 180) % 360) + 360) % 360) - 180;
const angle = (part: 'armLowL' | 'handL'): number => Math.atan2(-REST[part][0], REST[part][1]) * DEG;

/**
 * An arm by the directions of its two bones, before the body leans: 0 hangs straight down, 90 points outward,
 * minus goes inward over the chest. A raised forearm is about -180, not 180: it swings up past
 * the chest, never out over the edge of the screen. The hand points 0 down, 90 to the player's left, 180 up. For
 * the right arm `staff` is the staff's own lean, 0 upright and clockwise. The pauldron tilts after the upper arm, so
 * that the arm always comes out from under its fringe and a piece of marble shows before the elbow.
 */
function arm(side: 'L' | 'R', up: number, low: number, points: number, staff = 0): Moves {
  const s = side === 'L' ? 1 : -1; // outward is clockwise on the left
  const turnUp = s * (up - angle('armLowL'));
  const turnLow = s * (low - angle('handL')) - turnUp;
  const hand = near(points - turnUp - turnLow);
  const lift = Math.max(0, up - 35) / 65;
  const out: Moves = {
    [`armUp${side}`]: [0, 0, turnUp], [`armLow${side}`]: [0, 0, turnLow], [`hand${side}`]: [0, 0, hand],
    [side === 'L' ? 'plate3' : 'plate4']: [s * (1 + lift), -lift, s * 0.7 * (up + LEAN), 0.86, 0.86],
  };
  if (side === 'R') out.staff = [0, 0, staff - turnUp - turnLow - hand]; // whatever the arm does, it only leans a little
  return out;
}

/** The left one's picture serves for these. */
const MIRRORED: ReadonlySet<Part> = new Set<Part>(['armUpR', 'armLowR', 'handR', 'loose2']);
/** Units his head stands higher than it was modelled: the breast shows under the chin. */
const NECK = 3;

/** Moves are written from the resting place; the fight gets places. */
const pose = (moves: Moves, all = false): Record<string, Move> => {
  const out: Record<string, Move> = {};
  for (const key of Object.keys(all ? REST : moves) as Part[]) {
    const [x, y] = REST[key];
    const [dx, dy, turn, sx = 1, sy = 1] = moves[key] ?? [0, 0, 0];
    out[key] = [x + dx, y + dy - (key === 'head' ? NECK : 0), turn, MIRRORED.has(key) ? -sx : sx, sy];
  }
  return out;
};

const REST_L = arm('L', 52, -48, -40);
const REST_R = arm('R', 62, -8, 2, 3);
/** The sleeping cell of the sign rides along, so that the one lit gem stands on the side of the blow. */
const GEM: { L: Move; R: Move } = { L: [-18.7, 5.9, 0], R: [18.7, 5.9, 0] };

const POSES: Record<DuelPose, Record<string, Move>> = {
  // one hand on his hip, the sceptre planted like a cane, nose in the air
  idleA: pose({ body: [0, 0, -1], head: [0, -0.5, 3], ...REST_L, ...REST_R }, true),
  // he counts what is his: a coin danced over his knuckles
  idleB: pose({
    body: [0, 0, 1], head: [-2, 1.5, -9], ...arm('L', 84, -86, -98), ...arm('R', 62, -8, 0, 3), handCoin: [1.5, 13.5, 0],
  }),
  windL: pose({
    body: [1, 0, 7], head: [1, 1, -4], ...arm('L', 102, -172, 180), ...arm('R', 40, -14, 0, -8), vent: GEM.L,
    loose1: [0, 0, 11], loose2: [0, 0, -3],
  }),
  windR: pose({
    body: [-1, 0, -7], head: [-1, 1, 4], ...arm('R', 102, -180, 180, 5), ...arm('L', 37, -38, -34), vent: GEM.R,
    loose1: [0, 0, 3], loose2: [0, 0, -11],
  }),
  // a fencer's lunge, the other arm held close behind: further out, the screen's edge would cut his elbow
  hitL: pose({
    body: [1, 3, 9, 1.04, 1.02], head: [3, 4, 3, 1.05, 1.05], ...arm('L', 66, -95, -60), ...arm('R', 46, -18, -6, 0), blow: [-8, 6, 5, 0.94, 0.94], vent: GEM.L,
    loose1: [0, 0, 12], loose2: [0, 0, -9],
  }),
  hitR: pose({
    body: [-1, 3, -9, 1.04, 1.02], head: [-3, 4, -3, 1.05, 1.05], ...arm('R', 66, -95, 60, -78), ...arm('L', 42, -36, -28), blow: [8, 6, -5, -0.94, 0.94], vent: GEM.R,
    loose1: [0, 0, 9], loose2: [0, 0, -12],
  }),
  both: pose({
    body: [0, -2, 0, 0.98, 1.04], head: [0, 2, 0], ...arm('L', 95, -160, 188), ...arm('R', 95, -168, 180, -2),
    loose1: [0, -2, 17], loose2: [0, -2, -17],
  }),
  // he breathes on his monocle and polishes it, and you may wait
  breath: pose({
    body: [0, 1, 0, 1.04, 0.99], head: [-1, 0, -10], ...arm('L', 70, -116, -112), ...arm('R', 74, -16, 0, 4), monocle: [-21.5, 13, -20],
  }),
  // the bolts jump out and in, the monocle with them
  stagger: pose({
    body: [-3, 1, 12], head: [1, 1, 6], crown: [0, -2.5, 4], ...arm('L', 106, -178, 168), ...arm('R', 36, -8, 4, 2), bolts: [0, 0, 0, 1.3, 1.3],
    dial: [0, 0, 35], monocle: [13, -5, 40], loose1: [0, 0, 16], loose2: [0, 0, -4],
  }),
  // the dial runs away, his glass hangs by its cord
  dizzy: pose({
    body: [4, 3, -6, 1.02, 0.96], head: [-3, 4.5, -14], crown: [-2, 1, -8], ...arm('L', 27, -20, -8), ...arm('R', 22, -24, 10, 4), bolts: [0, 0, 0, 1.1, 1.1],
    dial: [0, 0, 360], monocle: [8, 14, 20], handCoin: [33, 13, 40], moustache: [0, 0.6, 5, 1, 0.7],
  }),
  // behind his glove, as if one did not see it
  laugh: pose({
    body: [0, 0, 4, 1.02, 0.99], head: [2, -2, 10], ...arm('L', 72, -130, -118), ...arm('R', 60, -16, -8, -12), moustache: [0, -0.8, 0, 1, 1.1],
    loose1: [0, 0, 8], loose2: [0, 0, -8],
  }),
};

/** From his resting left arm to somewhere else, for his habits. */
const LIMBS = ['armUpL', 'armLowL', 'handL', 'plate3'] as const;
const away = (up: number, low: number, points: number): readonly number[] => {
  const to = arm('L', up, low, points);
  return LIMBS.map((k) => to[k]![2] - REST_L[k]![2]);
};
const TO_LIP = away(72, -124, -128);
const TO_SLOT = away(40, -58, -55);
/** 0 to 1 and back between a and b seconds. */
const swell = (t: number, a: number, b: number): number => (t <= a || t >= b ? 0 : Math.min(1, ((t - a) / (b - a)) * 4, ((b - t) / (b - a)) * 4));

const body: TitanBody = {
  id: 'royal',
  tier: 7,
  sheet: 'titan/royal_rig',
  // 2 wider than his widest pose, so that a parried blow may push him 5 units and his elbow still stays on the screen
  size: [100, 117],
  // the glint rides on the crown, whichever way he leans; it rests on an empty cell
  parts: [...PARTS, { name: 'glint', ...CELLS.ventOff!, parent: 'crown', z: 51 }],
  // `dial` as a prop: the screen turns it in an opening. `none` empties a slot (the dial, when the door is open).
  cells: { ...CELLS, dial: PARTS.find((p) => p.name === 'dial')!, coin: PARTS.find((p) => p.name === 'handCoin')!, none: CELLS.ventOff, gemOn: CELLS.ventOn },
  cores: [
    { part: 'handL', at: [0, 8.6] }, { part: 'handR', at: [0, 8.6] },
    { part: 'plate3', at: [-1.6, -3] }, { part: 'plate4', at: [1.6, -3] },
    { part: 'plate1', at: [-1, 0] }, { part: 'plate2', at: [1, 0] },
    { part: 'dial', at: [0, 0] },
  ],
  poses: POSES,
  arena: { back: 'titan/royal_back', mid: 'titan/royal_mid', front: 'titan/royal_front', glow: 'titan/royal_glow' },
  look: { gold: '#FFD23F', danger: '#FF4A3D', room: ['#18332C', '#33290F', '#0A1512'] },
  live(t, call) {
    const h = t % 14;
    // first he twirls his moustache
    const lip = swell(h, 3.6, 6.4);
    // later he looks behind him, both ways, and puts a coin into his own slot
    const look = swell(h, 9.2, 10.8);
    const slot = swell(h, 10.8, 13.4);
    for (let i = 0; i < 4; i++) call.move(LIMBS[i]!, 0, 0, TO_LIP[i]! * lip + TO_SLOT[i]! * slot);
    call.move('head', -0.6 * lip + Math.sin((h - 9.2) * 3.9) * 4 * look, 1.4 * slot, -5 * lip + Math.sin((h - 9.2) * 3.9) * 10 * look - 5 * slot);
    call.move('pupils', Math.sin((h - 9.2) * 3.9) * 1.9 * look, 0, 0);
    if (lip > 0.95) call.move('moustache', 0, 0, Math.sin(h * 11) * 2.6);
    if (lip > 0.5) call.cell('eyes', 'eyesHalf');
    if (look > 0.3) call.cell('eyes', 'eyesSly');
    // the coin comes out of his fingers over the slot, then it is gone
    const drop = slot >= 1 && h < 12.2 ? Math.min(1, (h - 11.45) / 0.5) : 0;
    if (drop > 0) call.move('handCoin', 0, 18.6 * drop, 0);
    // the dial ticks to itself
    const c = t % 5;
    call.move('dial', 0, 0, c < 0.2 ? c * 150 : c < 1 ? 30 : c < 1.2 ? 30 - (c - 1) * 225 : c < 1.9 ? -15 : c < 2 ? -15 + (c - 1.9) * 150 : 0);
    call.move('loose3', 0, 0, Math.sin(t * 1.9) * 5);
    call.move('loose1', 0, 0, Math.sin(t * 0.9) * 1.6);
    call.move('loose2', 0, 0, Math.sin(t * 0.9 + 1) * 1.6);
    // a glint runs along the crown's rim, never over his face: small, grown, small
    const g = t % 3.4;
    if (g < 0.5) {
      const x = g * 24 - 15 + (((t / 3.4) | 0) % 3) * 9;
      const size = Math.sin(g * 6.28);
      call.move('glint', x, -5.3 - x * x * 0.004, g * 90);
      call.cell('glint', size > 0.8 ? 'glint' : size > 0.4 ? 'glint2' : 'glint1');
    }
  },
};

export default body;
