/**
 * Titan 2, the Basalt Colossus: a silent drill sergeant made of a cliff. He never leans and never hurries; he points,
 * and a pillar comes down there. Pictures and measures come from art/titan_basalt.py; the poses are written here.
 */
import type { DuelPose, TitanBody } from '../bodyTypes';
import { CELLS, PARTS, REST } from './basalt.meta';

type Part = keyof typeof REST;
type Move = readonly [dx: number, dy: number, turn: number, sx?: number, sy?: number];
type Moves = Partial<Record<Part, Move>>;

/** As good as gone: a part that belongs to a few poses only waits at this size, and grows when one calls it. */
const AWAY: Move = [0, 0, 0, 0.01, 0.01];
/** The gull sits in most poses and is up in the air for the rest. */
const SITS: Moves = { gullFly: AWAY };
const flies = (dx: number, dy: number, turn = 0): Moves => ({ gull: [dx, dy, turn, 0.01, 0.01], gullFly: [dx, dy, turn] });
const STILL: Moves = { steamL: AWAY, steamR: AWAY, beam: [0, 0, 0, 4, 4], ...SITS };

/** The right side wears the left side's pictures, turned over. */
const TURNED: ReadonlySet<string> = new Set(['armUpR', 'armLowR', 'handR', 'plate6', 'steamR', 'armRestR']);
/** Layers never change, so each forearm is there twice: this one goes along unseen behind the front one, and is what
 *  is left when a pose puts the front one away. Then the arm passes behind his body. */
const BEHIND: Partial<Record<Part, Part>> = { armRestL: 'armLowL', armRestR: 'armLowR' };

/** Moves are written from the resting place, so an artist reads "arm up 165 degrees"; the fight gets places. */
const pose = (moves: Moves, all = false): Record<string, Move> => {
  const out: Record<string, Move> = {};
  const want: Moves = all ? { ...STILL, ...moves } : moves;
  for (const key of Object.keys(REST) as Part[]) {
    if (!all && !want[key] && !want[BEHIND[key] ?? key]) continue; // stands as in idleA
    const [x, y] = REST[key];
    const [dx, dy, turn, sx = 1, sy = 1] = want[key] ?? want[BEHIND[key] ?? key] ?? [0, 0, 0];
    out[key] = [x + dx, y + dy, turn, TURNED.has(key) ? -sx : sx, sy];
  }
  return out;
};

/** Clockwise is positive: the left arm goes out and up with plus, the right one with minus. */
const POSES: Record<DuelPose, Record<string, Move>> = {
  // at attention: everything in line, chest out
  idleA: pose({ body: [0, 0, 0, 1.01, 1], head: [0, -1.5, 0], armUpL: [0, 0, 3], armLowL: [0, 0, -3], armUpR: [0, 0, -3], armLowR: [0, 0, 3] }, true),
  // at ease: elbows out, both forearms behind his back
  idleB: pose({
    head: [0, 0.5, 5], armUpL: [-1, 6, 24], armUpR: [1, 6, -24],
    // the hands slip into the sleeves; the front forearms only lose their width, so band and bolt stay in line with the arm behind
    armLowL: [0, 0, -72, 0, 1], armLowR: [0, 0, 72, 0, 1], handL: [0, -13, 0, 0, 0.3], handR: [0, -13, 0, 0, 0.3],
    armRestL: [0, 0, -72], armRestR: [0, 0, 72],
  }),
  // one arm straight up, like a signal; nothing else stirs. The forearm turns against the arm, so the fist goes up
  // close to him and never leaves a narrow screen
  windL: pose({ head: [0.5, 0, 0], armUpL: [4.6, -2, 168], armLowL: [0, -6.5, -352], handL: [0, -2, 0], plate3: [0, -2, 6], armUpR: [0, 0, -8], armLowR: [0, 0, 8] }),
  windR: pose({ head: [-0.5, 0, 0], armUpR: [-4.6, -2, -168], armLowR: [0, -6.5, 352], handR: [0, -2, 0], plate4: [0, -2, -6], armUpL: [0, 0, 8], armLowL: [0, 0, -8] }),
  // a short straight punch; the body stays where it is
  hitL: pose({
    body: [0, 1, 0, 1.03, 0.99], head: [0, 2, 0, 1.03, 1.03], armUpL: [8, 0, 26, 1.05, 0.62], armLowL: [0, 0, -40, 1.2, 0.8], plate3: [4, 1, 8, 1.06, 1.04],
    armUpR: [-2, 0, -46], armLowR: [0, 0, 112], blow: [-9, 6, 0], ...flies(-1, -15, -10),
  }),
  hitR: pose({
    body: [0, 1, 0, 1.03, 0.99], head: [0, 2, 0, 1.03, 1.03], armUpR: [-8, 0, -26, 1.05, 0.62], armLowR: [0, 0, 40, 1.2, 0.8], plate4: [-4, 1, -8, 1.06, 1.04],
    armUpL: [2, 0, 46], armLowL: [0, 0, -112], blow: [9, 6, 0, -1], ...flies(-3, -13, 6),
  }),
  // both hammers on the floor
  both: pose({
    body: [0, 7, 0, 1.05, 0.9], head: [0, 7, 0, 1.04, 1.02], armUpL: [1, 3, 18], armLowL: [0, 0, -26], armUpR: [-1, 3, -18], armLowR: [0, 0, 26],
    plate3: [-1, 1, -8], plate4: [1, 1, 8], crook: [1, -4, 4], ...flies(1.5, -21, -14),
  }),
  // steam out of the slit, fists on his hips
  breath: pose({
    body: [0, 0, 0, 1.06, 1], head: [0, -4, 0], crown: [0, -3, 0], crook: [0, -4, 0], steamL: [0, 0, 0, 1.25, 1.25], steamR: [0, 0, 0, 1.25, 1.25],
    armUpL: [0, -1, 40], armLowL: [0, 0, -104], armUpR: [0, -1, -40], armLowR: [0, 0, 104], ...flies(0.5, -19, -6),
  }),
  // the columns slip against each other
  stagger: pose({
    body: [-2, 1, 7], head: [6, 0, 9], crown: [5, 0, 3], crook: [4.5, -1, 11], plate1: [-5, 2, -6], plate2: [5, -2, 5], plate5: [4, 2, 4], plate6: [-3, 3, -7],
    plate3: [-1, -3, -14], plate4: [0.5, 3, 8], armUpL: [6.5, -1, 30], armLowL: [0, 0, -212], armUpR: [-2, 0, -26], armLowR: [0, 0, 74], loose1: [0, 0, 16],
    ...flies(8, -15, -22),
  }),
  // nothing in line any more; one column slides out
  dizzy: pose({
    body: [2, 3, -5, 1, 0.97], head: [-5, 3, -13], crown: [-3, 0, -5], crook: [3.6, -3, 24], plate1: [-3, 4, 13], plate2: [3, 1, -12], plate5: [-3, 0, -13],
    plate6: [4, 3, 9], plate3: [1.5, 5, -16], plate4: [-0.5, 2, 15], armUpL: [2, 5, 7], armLowL: [0, 0, -20], armUpR: [0, 2, -16], armLowR: [0, 0, 34],
  }),
  // one single "hm": the shoulders go up, a fist before the jaw
  laugh: pose({
    head: [0, 2.5, -4], plate3: [0, -4, 5], plate4: [0, -4, -5], armUpL: [0, -3, 40], armLowL: [0, 0, -104], armUpR: [-3, -3, -24], armLowR: [0, 0, 150],
  }),
};

const body: TitanBody = {
  id: 'basalt',
  tier: 2,
  sheet: 'titan/basalt_rig',
  size: [99, 117], // 99 wide: with his arms on the way up he needs that much of a narrow screen
  parts: PARTS,
  cells: CELLS,
  cores: [
    { part: 'handL', at: [0, 11] }, { part: 'handR', at: [0, 11] },
    { part: 'plate3', at: [-2, 2] }, { part: 'plate4', at: [2, 2] },
    { part: 'plate1', at: [0, 0] }, { part: 'plate2', at: [0, 0] },
    { part: 'body', at: [0, -14] },
  ],
  poses: POSES,
  arena: { back: 'titan/basalt_back', mid: 'titan/basalt_mid', front: 'titan/basalt_front', glow: 'titan/basalt_glow' },
  look: { gold: '#FFD23F', danger: '#FF4A3D', room: ['#33424B', '#3A352F', '#161B21'] },
  live(t, call) {
    // the far light turns once in eight seconds: it comes up out of the haze, sweeps over him and is gone
    const b = (t % 8) / 2.6;
    if (b < 1) {
      call.move('beam', 0, 0, -205 + 230 * b);
      const s = Math.sin(b * Math.PI);
      call.cell('beam', s > 0.75 ? 'beam3' : s > 0.45 ? 'beam2' : s > 0.15 ? 'beam1' : 'beam0');
    }
    // the gull shifts from foot to foot
    const g = t % 3.7;
    if (g < 0.5) call.move('gull', 0, -Math.abs(Math.sin(g * Math.PI * 4)) * 1.2, 0);
    // one column creeps out of line; every nine seconds he pushes it back, exactly
    const h = t % 9;
    const out = h < 5 ? h / 5 : h < 7.1 ? 1 : 0;
    const click = h >= 7.1 && h < 7.25 ? 0.6 : 0;
    call.move('crook', 2.2 * out, -4.2 * out + click, 7 * out);
    if (h > 5.6 && h < 8.2) {
      const k = Math.min(1, (h - 5.6) / 0.6, (8.2 - h) / 0.6);
      const e = k * k * (3 - 2 * k);
      const push = h > 6.8 && h < 7.5 ? 1 : 0;
      // the elbow goes up, not out: a narrow screen ends a hand's breadth beside his shoulder
      call.move('armUpR', 1.4 * e - 20 * e * (1 - e), 0, -141 * e + 4 * push);
      call.move('armLowR', 0, -4 * e, 314 * e - 7 * push);
      call.move('armRestR', 0, -4 * e, 314 * e - 7 * push);
    }
  },
};

export default body;
