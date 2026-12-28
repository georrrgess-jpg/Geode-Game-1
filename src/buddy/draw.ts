/** Draws a buddy from its module: parts moved by its pose, its breath and its trick. */
import { sprite, tally } from '../render/sprites';
import { POSES, type BuddyModule, type BuddyPart, type PartPose, type Pose, type SetPart } from './types';

/** What this buddy wears and does beyond its pose. Keep one and change it: nothing is made per frame. */
export interface BuddyShow {
  outfit?: boolean;
  aura?: boolean;
  /** Not read any more: what belongs to the trick is seen while the trick runs. */
  effect?: boolean;
  /** Seconds into its trick, 0 to 0.8. Leave out, or below zero, when it does none. */
  trick?: number;
  /** Reduced motion: no breath, no habit, no squash. */
  still?: boolean;
  /** How strong the gold light behind it is, 0 to 1. */
  glow?: number;
  /** Its tool thrown up and caught again, 0 to 1 through the throw. */
  toss?: number;
  /** Its tool let go: 0 in the hand, 1 on the floor. */
  drop?: number;
}
const PLAIN: BuddyShow = {};
const TAU = Math.PI * 2;

/** What is worked out once for a module: names, parents by index, and room for one frame's numbers. */
interface Rig {
  names: string[];
  images: (HTMLImageElement | null)[];
  parent: Int16Array;
  /** dx, dy, turn, sx, sy of every part in every pose, in the order of POSES. */
  poses: Float64Array;
  /** 1 for a part the blow or the cheer moves: its breath waits meanwhile. */
  busy: Uint8Array;
  /** 1 for what it holds in its hand, and the way that points in the picture. */
  tool: Uint8Array;
  along: Float64Array;
  /** 1 for an arm the cheer swings up past the shoulder. */
  swung: Uint8Array;
  /** dx, dy, turn added by live() and trick(). */
  live: Float64Array;
  /** a, b, c, d, e, f of every part. */
  matrix: Float64Array;
  /** 1 for a part that is only light. */
  light: Uint8Array;
  /** 1 for what is seen in this frame. */
  seen: Uint8Array;
  /** The gold edge of a master: every part's shape, a little larger. Made by gild(). */
  gold: (HTMLCanvasElement | null)[];
  /** The arm without the tool, or -1. */
  free: number;
  /** Half its width at the floor, 0 for one that floats. */
  foot: number;
  set: SetPart;
}
/** Parts that are only light: they fade to nothing by themselves, so their boxes say nothing about where the figure ends. */
const LIGHT = /^(aura|shine|halo|glow)/;
const rigs = new WeakMap<BuddyModule, Rig>();

const REST: PartPose = [0, 0, 0];
const N = POSES.length;
const CHEER = POSES.indexOf('cheer');

function rigOf(m: BuddyModule): Rig {
  let rig = rigs.get(m);
  if (!rig) {
    const at = new Map(m.parts.map((p, i) => [p.name, i]));
    const n = m.parts.length;
    const live = new Float64Array(n * 3);
    const poses = new Float64Array(N * n * 5);
    POSES.forEach((pose, k) => m.parts.forEach((p, i) => {
      const [dx, dy, turn, sx = 1, sy = 1] = m.poses[pose][p.name] ?? REST;
      poses.set([dx, dy, turn, sx, sy], (k * n + i) * 5);
    }));
    const low = m.parts.filter((p) => !p.when && !LIGHT.test(p.name) && p.box[1] + p.box[3] > -8);
    rig = {
      names: m.parts.map((p) => `buddy/${m.id}_${p.name}`),
      images: m.parts.map(() => null),
      parent: Int16Array.from(m.parts, (p, i) => {
        const up = p.parent === null ? -1 : at.get(p.parent) ?? -1;
        return up < i ? up : -1;
      }),
      poses,
      busy: Uint8Array.from(m.parts, (p) => (['windup', 'hit', 'cheer'] as const).some((pose) => {
        const to = m.poses[pose][p.name];
        return to && (to[0] || to[1] || to[2]);
      }) ? 1 : 0),
      tool: Uint8Array.from(m.parts, (p) => (p.parent === 'armR' && p.name !== 'hand' && !p.when ? 1 : 0)),
      along: Float64Array.from(m.parts, ({ box, joint }) => Math.atan2(box[1] + box[3] / 2 - joint[1], box[0] + box[2] / 2 - joint[0])),
      swung: Uint8Array.from(m.parts, (p) => (Math.abs((m.poses.cheer[p.name] ?? REST)[2]) > SWUNG ? 1 : 0)),
      live,
      matrix: new Float64Array(n * 6),
      light: Uint8Array.from(m.parts, (p) => (LIGHT.test(p.name) ? 1 : 0)),
      seen: new Uint8Array(n),
      gold: m.parts.map(() => null),
      free: at.get('armL') ?? -1,
      foot: low.length ? Math.max(...low.map((p) => p.box[0] + p.box[2])) - Math.min(...low.map((p) => p.box[0])) : 0,
      set(part, dx, dy, turn) {
        const i = at.get(part);
        if (i === undefined) return;
        live[i * 3] = live[i * 3]! + dx;
        live[i * 3 + 1] = live[i * 3 + 1]! + dy;
        live[i * 3 + 2] = live[i * 3 + 2]! + turn;
      },
    };
    rig.foot /= 2;
    rigs.set(m, rig);
  }
  return rig;
}

const SQUASH = 0.08;
/** More of a turn than this, and an arm passes the horizontal on its way up. */
const SWUNG = 1.6;
/** It comes up through the front, so half way it is seen this much shorter. */
const FORESHORTEN = 0.3;

/** The trick is this long, and what belongs to it fades in and out at its ends. */
const TRICK = 0.8;
const FADE = 0.12;
/** Some modules hide a part by moving it thousands of units off. Beyond this it is not there. */
const AWAY = 1000;
const tricking = (show: BuddyShow): boolean => show.trick !== undefined && show.trick >= 0;
const wanted = (when: BuddyPart['when'], show: BuddyShow): boolean =>
  !when || (when === 'effect' ? tricking(show) : show[when] === true);

/** Looks up its pictures. False when one of the body is missing, or with `strict` one of what it wears. */
function dressed(m: BuddyModule, show: BuddyShow, strict: boolean): boolean {
  const { names, images } = rigOf(m);
  let all = true;
  for (let i = 0; i < names.length; i++) {
    const when = m.parts[i]!.when;
    if (!wanted(when, show)) continue;
    if (!(images[i] = sprite(names[i]!)) && (strict || !when)) all = false;
  }
  return all;
}

/** Is every picture it is drawn with decoded? Asking also fetches its pack. */
export const buddyReady = (m: BuddyModule, show: BuddyShow = PLAIN): boolean => dressed(m, show, true);
/** Can it be drawn at all? A hat or a halo may still be on its way. */
export const buddyStands = (m: BuddyModule): boolean => dressed(m, PLAIN, false);

/** How wide the gold edge is, in drawn units. */
const EDGE = 1.9;

/**
 * Makes the gold edge of a master, one part a call; true when there is nothing left to make. Call it while
 * nothing much goes on: it paints. Without it he has only his soft light.
 */
export function gild(m: BuddyModule): boolean {
  const { gold, images, light } = rigOf(m);
  const i = m.parts.findIndex((p, at) => !gold[at] && !light[at] && images[at] && (!p.when || p.when === 'outfit'));
  if (i < 0) return true;
  const img = images[i]!;
  const [, , w, h] = m.parts[i]!.box;
  const kx = img.naturalWidth / w;
  const ky = img.naturalHeight / h;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil((w + EDGE * 2) * kx);
  canvas.height = Math.ceil((h + EDGE * 2) * ky);
  const c = canvas.getContext('2d');
  gold[i] = canvas;
  if (!c) return false;
  for (let a = 0; a < 16; a++) {
    const turn = (a / 16) * TAU;
    c.drawImage(img, (1 + Math.cos(turn)) * EDGE * kx, (1 + Math.sin(turn)) * EDGE * ky);
  }
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = '#FFCB3D';
  c.fillRect(0, 0, canvas.width, canvas.height);
  tally(canvas);
  return false;
}

/** Lets go of its pictures and its gold edge, which would otherwise stay as long as the game is open. */
export function letGo(m: BuddyModule): void {
  const rig = rigs.get(m);
  rig?.images.fill(null);
  rig?.gold.fill(null);
}

/** Half its width where it stands, in drawn units; 0 for one that floats. */
export const footOf = (m: BuddyModule): number => rigOf(m).foot;
/** Has it something in its hand that can be thrown or dropped? */
export const hasTool = (m: BuddyModule): boolean => rigOf(m).tool.includes(1);

/** Where the hand without the tool was when it was last drawn, in drawn units. False for one without such an arm. */
export function freeHand(m: BuddyModule, out: { x: number; y: number }): boolean {
  const { free, matrix } = rigOf(m);
  if (free < 0) return false;
  const { box, joint } = m.parts[free]!;
  // the hand is at the far end of the picture from the shoulder
  const x = joint[0] + (box[0] + box[2] / 2 - joint[0]) * 1.8;
  const y = joint[1] + (box[1] + box[3] / 2 - joint[1]) * 1.8;
  const o = free * 6;
  out.x = matrix[o]! * x + matrix[o + 2]! * y + matrix[o + 4]!;
  out.y = matrix[o + 1]! * x + matrix[o + 3]! * y + matrix[o + 5]!;
  return true;
}

/** One frame's weights for drawBuddyModule. */
const pair = new Float64Array(N);

/**
 * Draw a buddy in drawn units: the caller has moved the canvas to its feet and scaled it. `k` 0..1 is how
 * far it has gone from the pose `from` to `pose`. False when a picture is missing, so the caller can fall back.
 */
export function drawBuddyModule(
  ctx: CanvasRenderingContext2D, m: BuddyModule, pose: Pose, from: Pose, k: number, t: number, show: BuddyShow = PLAIN,
): boolean {
  const u = k > 0 ? (k < 1 ? k : 1) : 0;
  pair.fill(0);
  pair[POSES.indexOf(from)] = 1 - u;
  pair[POSES.indexOf(pose)] = pair[POSES.indexOf(pose)]! + u;
  // it gathers itself between two poses, feet on the ground
  const give = u > 0 && u < 1 && pose !== from && pose !== 'blink' && from !== 'blink' ? SQUASH * Math.sin(u * Math.PI) : 0;
  return drawBuddyPoses(ctx, m, pair, give, t, show);
}

/**
 * The same with a share of every pose, in the order of POSES (together they make 1), so one movement can
 * turn into another half way. `give` is how much wider and lower it is just now.
 */
export function drawBuddyPoses(
  ctx: CanvasRenderingContext2D, m: BuddyModule, share: Float64Array, give: number, t: number, show: BuddyShow = PLAIN,
): boolean {
  if (!dressed(m, show, false)) return false;
  place(m, share, t, show);
  const { images, matrix, seen, gold } = rigOf(m);
  const n = images.length;
  ctx.save();
  if (give && !show.still) ctx.scale(1 + give, 1 / (1 + give));
  let lined = false;
  for (let i = 0; i < n; i++) {
    const img = images[i];
    if (!seen[i] || !img) continue;
    const part = m.parts[i]!;
    if (!lined && show.aura && part.when !== 'aura' && part.when !== 'effect') {
      // the gold edge lies behind all of him, over his soft light
      lined = true;
      for (let j = 0; j < n; j++) {
        const edge = seen[j] && images[j] ? gold[j] : null;
        if (!edge) continue;
        const box = m.parts[j]!.box;
        ctx.save();
        ctx.transform(matrix[j * 6]!, matrix[j * 6 + 1]!, matrix[j * 6 + 2]!, matrix[j * 6 + 3]!, matrix[j * 6 + 4]!, matrix[j * 6 + 5]!);
        ctx.drawImage(edge, box[0] - EDGE, box[1] - EDGE, box[2] + EDGE * 2, box[3] + EDGE * 2);
        ctx.restore();
      }
    }
    const box = part.box;
    ctx.save();
    if (part.when === 'aura' && show.glow !== undefined) ctx.globalAlpha *= show.glow;
    else if (part.when === 'effect') ctx.globalAlpha *= Math.max(0, Math.min(1, show.trick! / FADE, (TRICK - show.trick!) / FADE));
    ctx.transform(matrix[i * 6]!, matrix[i * 6 + 1]!, matrix[i * 6 + 2]!, matrix[i * 6 + 3]!, matrix[i * 6 + 4]!, matrix[i * 6 + 5]!);
    ctx.drawImage(img, box[0], box[1], box[2], box[3]);
    ctx.restore();
  }
  ctx.restore();
  return true;
}

/** Works out where every part is: the poses by their shares, breath, trick, parents, a tool that has left the hand. */
function place(m: BuddyModule, share: Float64Array, t: number, show: BuddyShow): void {
  const { parent, poses, busy, tool, along, swung, live, matrix, seen, set } = rigOf(m);
  const n = parent.length;
  const raise = share[CHEER]!;
  const short = raise > 0 && raise < 1 ? 1 - FORESHORTEN * Math.sin(raise * Math.PI) : 1;
  live.fill(0);
  if (!show.still) {
    m.live(t, set);
    // whoever strikes in the middle of a bow stops bowing with the parts he strikes with
    const calm = Math.max(0, 1 - share[2]! - share[3]! - share[4]!);
    if (calm < 1) {
      for (let i = 0; i < n; i++) {
        // (a part put away stays away: half of the way back would show it)
        if (!busy[i] || Math.abs(live[i * 3]!) + Math.abs(live[i * 3 + 1]!) > AWAY) continue;
        live[i * 3] = live[i * 3]! * calm;
        live[i * 3 + 1] = live[i * 3 + 1]! * calm;
        live[i * 3 + 2] = live[i * 3 + 2]! * calm;
      }
    }
  }
  if (m.trick && tricking(show)) m.trick(show.trick!, set);
  for (let i = 0; i < n; i++) {
    const part = m.parts[i]!;
    let x = live[i * 3]!;
    let y = live[i * 3 + 1]!;
    let turn = live[i * 3 + 2]!;
    let sx = 0;
    let sy = 0;
    for (let p = 0; p < N; p++) {
      const w = share[p]!;
      if (w === 0) continue;
      const o = (p * n + i) * 5;
      x += poses[o]! * w;
      y += poses[o + 1]! * w;
      turn += poses[o + 2]! * w;
      sx += poses[o + 3]! * w;
      sy += poses[o + 4]! * w;
    }
    // a pose may be overshot, but nothing turns inside out by it
    if (sx < 0) sx = 0;
    if (sy < 0) sy = 0;
    if (short < 1 && swung[i]) {
      if (Math.abs(Math.sin(along[i]!)) > 0.7) sy *= short;
      else sx *= short;
    }
    // about its joint, then inside its parent
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    const jx = part.joint[0];
    const jy = part.joint[1];
    let ma = cos * sx;
    let mb = sin * sx;
    let mc = -sin * sy;
    let md = cos * sy;
    let me = jx + x - (ma * jx + mc * jy);
    let mf = jy + y - (mb * jx + md * jy);
    const up = parent[i]! * 6;
    if (up >= 0) {
      const pa = matrix[up]!;
      const pb = matrix[up + 1]!;
      const pc = matrix[up + 2]!;
      const pd = matrix[up + 3]!;
      const a2 = pa * ma + pc * mb;
      const b2 = pb * ma + pd * mb;
      const c2 = pa * mc + pc * md;
      const d2 = pb * mc + pd * md;
      const e2 = pa * me + pc * mf + matrix[up + 4]!;
      mf = pb * me + pd * mf + matrix[up + 5]!;
      me = e2;
      ma = a2;
      mb = b2;
      mc = c2;
      md = d2;
    }
    if (tool[i] && (show.toss || show.drop)) {
      // out of the hand: it turns about the place it was held by
      const hx = ma * jx + mc * jy + me;
      const hy = mb * jx + md * jy + mf;
      let toX = hx;
      let toY = hy;
      let spin = 0;
      if (show.toss) {
        toY -= 58 * 4 * show.toss * (1 - show.toss);
        spin = -TAU * 2 * show.toss;
      }
      if (show.drop) {
        const fall = show.drop;
        const now = Math.atan2(mb * Math.cos(along[i]!) + md * Math.sin(along[i]!), ma * Math.cos(along[i]!) + mc * Math.sin(along[i]!));
        toX -= 14 * fall;
        toY += (-5 - hy) * fall;
        spin -= now * fall;
      }
      const c = Math.cos(spin);
      const s = Math.sin(spin);
      const a2 = c * ma - s * mb;
      const b2 = s * ma + c * mb;
      const c2 = c * mc - s * md;
      const d2 = s * mc + c * md;
      ma = a2;
      mb = b2;
      mc = c2;
      md = d2;
      me = toX - (ma * jx + mc * jy);
      mf = toY - (mb * jx + md * jy);
    }
    const at = i * 6;
    matrix[at] = ma;
    matrix[at + 1] = mb;
    matrix[at + 2] = mc;
    matrix[at + 3] = md;
    matrix[at + 4] = me;
    matrix[at + 5] = mf;
    const away = Math.abs(me) + Math.abs(mf) > AWAY;
    seen[i] = away || sx === 0 || sy === 0 || !wanted(part.when, show) ? 0 : 1;
  }
}

/** How far it ever reaches from its feet, in drawn units: standing, striking, cheering, in its trick, and on the way up into the cheer. (The gold light fades out by itself.) */
export interface Extent { left: number; right: number; top: number }
const extents = new WeakMap<BuddyModule, Extent>();

/** To fit it into a box so that nothing of it is ever cut. Worked out once. */
export function extentOf(m: BuddyModule): Extent {
  let e = extents.get(m);
  if (e) return e;
  e = { left: 0, right: 0, top: 0 };
  const share = new Float64Array(N);
  /** `up`: how far it has gone from that pose into the cheer. */
  const look = (pose: number, show: BuddyShow, up = 0): void => {
    share.fill(0);
    share[pose] = 1 - up;
    share[CHEER] = share[CHEER]! + up;
    place(m, share, 0.4, show);
    const { matrix, seen, light } = rigOf(m);
    m.parts.forEach(({ box: [x, y, w, h] }, i) => {
      if (!seen[i] || light[i]) return;
      const at = i * 6;
      // parked away because it is not shown now
      if (Math.abs(matrix[at + 4]!) > 1500 || Math.abs(matrix[at + 5]!) > 1500) return;
      for (const px of [x, x + w]) {
        for (const py of [y, y + h]) {
          e!.left = Math.min(e!.left, matrix[at]! * px + matrix[at + 2]! * py + matrix[at + 4]!);
          e!.right = Math.max(e!.right, matrix[at]! * px + matrix[at + 2]! * py + matrix[at + 4]!);
          e!.top = Math.min(e!.top, matrix[at + 1]! * px + matrix[at + 3]! * py + matrix[at + 5]!);
        }
      }
    });
  };
  const worn = { outfit: true };
  for (let pose = 0; pose < N; pose++) {
    look(pose, worn);
    // arms on their way up are wider apart than at either end
    if (pose !== CHEER) for (const up of [0.25, 0.4, 0.55, 0.75]) look(pose, worn, up);
  }
  for (let k = 0; k <= 8; k++) look(0, { outfit: true, trick: (k / 8) * TRICK });
  extents.set(m, e);
  return e;
}

/** How far left of its feet it is in this very frame, leaning and squashed as it is about to be drawn: below zero, in drawn units. */
export function leftNow(m: BuddyModule, share: Float64Array, give: number, t: number, show: BuddyShow, lean: number, squash: number): number {
  place(m, share, t, show);
  const { matrix, seen, light } = rigOf(m);
  const wide = show.still ? 1 : 1 + give;
  const kx = (Math.cos(lean) * wide) / Math.sqrt(squash);
  const ky = (-Math.sin(lean) * squash) / wide;
  let left = 0;
  for (let i = 0; i < seen.length; i++) {
    const part = m.parts[i]!;
    if (!seen[i] || light[i]) continue;
    const at = i * 6;
    const [x, y, w, h] = part.box;
    const a = matrix[at]! * kx + matrix[at + 1]! * ky;
    const c = matrix[at + 2]! * kx + matrix[at + 3]! * ky;
    const edge = a * (a < 0 ? x + w : x) + c * (c < 0 ? y + h : y) + matrix[at + 4]! * kx + matrix[at + 5]! * ky;
    if (edge < left) left = edge;
  }
  return left;
}
