/** Draws a buddy from its module: parts moved by its pose, its breath and its trick. */
import { sprite } from '../render/sprites';
import type { BuddyModule, PartPose, Pose, SetPart } from './types';

/** What this buddy wears and does beyond its pose. Keep one and change it: nothing is made per frame. */
export interface BuddyShow {
  outfit?: boolean;
  effect?: boolean;
  aura?: boolean;
  /** Seconds into its trick, 0 to 0.8. Leave out when it does none. */
  trick?: number;
  /** Reduced motion: no breath, no habit, no squash. */
  still?: boolean;
}
const PLAIN: BuddyShow = {};

const TRICK = 0.8;
const FADE = 0.12;
/** How much of the trick's effect parts is seen `t` seconds into it. */
export const effectAt = (t: number | undefined): number =>
  t === undefined || t <= 0 || t >= TRICK ? 0 : Math.min(1, t / FADE, (TRICK - t) / FADE);

/** What is worked out once for a module: names, parents by index, and room for one frame's numbers. */
interface Rig {
  names: string[];
  parent: Int16Array;
  /** dx, dy, turn added by live() and trick(). */
  live: Float64Array;
  /** a, b, c, d, e, f of every part. */
  matrix: Float64Array;
  set: SetPart;
}
const rigs = new WeakMap<BuddyModule, Rig>();

function rigOf(m: BuddyModule): Rig {
  let rig = rigs.get(m);
  if (!rig) {
    const at = new Map(m.parts.map((p, i) => [p.name, i]));
    const live = new Float64Array(m.parts.length * 3);
    rig = {
      names: m.parts.map((p) => `buddy/${m.id}_${p.name}`),
      parent: Int16Array.from(m.parts, (p, i) => {
        const up = p.parent === null ? -1 : at.get(p.parent) ?? -1;
        return up < i ? up : -1;
      }),
      live,
      matrix: new Float64Array(m.parts.length * 6),
      set(part, dx, dy, turn) {
        const i = at.get(part);
        if (i === undefined) return;
        live[i * 3] = live[i * 3]! + dx;
        live[i * 3 + 1] = live[i * 3 + 1]! + dy;
        live[i * 3 + 2] = live[i * 3 + 2]! + turn;
      },
    };
    rigs.set(m, rig);
  }
  return rig;
}

const REST: PartPose = [0, 0, 0];
const SQUASH = 0.08;

/** Is every picture it is drawn with decoded? Asking also fetches its pack. */
export function buddyReady(m: BuddyModule, show: BuddyShow = PLAIN): boolean {
  const { names } = rigOf(m);
  let all = true;
  for (let i = 0; i < names.length; i++) {
    const when = m.parts[i]!.when;
    if ((!when || show[when]) && !sprite(names[i]!)) all = false;
  }
  return all;
}

/** Where every part is, `u` of the way from one pose to another, with what live() and trick() have added. */
function solve(m: BuddyModule, { parent, live, matrix }: Rig, pose: Pose, from: Pose, u: number): void {
  const was = m.poses[from];
  const will = m.poses[pose];
  for (let i = 0; i < parent.length; i++) {
    const part = m.parts[i]!;
    const a = was[part.name] ?? REST;
    const b = will[part.name] ?? REST;
    const x = a[0] + (b[0] - a[0]) * u + live[i * 3]!;
    const y = a[1] + (b[1] - a[1]) * u + live[i * 3 + 1]!;
    const turn = a[2] + (b[2] - a[2]) * u + live[i * 3 + 2]!;
    const sx = (a[3] ?? 1) + ((b[3] ?? 1) - (a[3] ?? 1)) * u;
    const sy = (a[4] ?? 1) + ((b[4] ?? 1) - (a[4] ?? 1)) * u;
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
    const at = i * 6;
    matrix[at] = ma;
    matrix[at + 1] = mb;
    matrix[at + 2] = mc;
    matrix[at + 3] = md;
    matrix[at + 4] = me;
    matrix[at + 5] = mf;
  }
}

export interface Extent {
  left: number;
  right: number;
  /** Above the feet it is negative. */
  top: number;
}
const REACH_SAMPLES = 24;
const OUT_OF_SIGHT = 1000;

/**
 * The room it takes in `pose`, or `u` of the way there from another one: breath and habit included, in drawn
 * units from its feet. Work it out once and keep it.
 */
export function buddyExtent(m: BuddyModule, pose: Pose, from: Pose = pose, u = 1, show: BuddyShow = PLAIN): Extent {
  const rig = rigOf(m);
  const out: Extent = { left: 0, right: 0, top: 0 };
  for (let s = 0; s < REACH_SAMPLES; s++) {
    rig.live.fill(0);
    if (!show.still) m.live(s * 0.55, rig.set);
    solve(m, rig, pose, from, u);
    for (let i = 0; i < m.parts.length; i++) {
      const { box, when } = m.parts[i]!;
      if (when && !show[when]) continue;
      const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0] = rig.matrix.subarray(i * 6, i * 6 + 6);
      // folded flat, or put out of sight until its moment
      if (Math.abs(a * d - b * c) < 0.01 || Math.hypot(e, f) > OUT_OF_SIGHT) continue;
      for (const x of [box[0], box[0] + box[2]]) {
        for (const y of [box[1], box[1] + box[3]]) {
          out.left = Math.min(out.left, a * x + c * y + e);
          out.right = Math.max(out.right, a * x + c * y + e);
          out.top = Math.min(out.top, b * x + d * y + f);
        }
      }
    }
  }
  return out;
}

/**
 * Draw a buddy in drawn units: the caller has moved the canvas to its feet and scaled it. `k` 0..1 is how
 * far it has gone from the pose `from` to `pose`. False when a picture is missing, so the caller can fall back.
 */
export function drawBuddyModule(
  ctx: CanvasRenderingContext2D, m: BuddyModule, pose: Pose, from: Pose, k: number, t: number, show: BuddyShow = PLAIN,
): boolean {
  if (!buddyReady(m, show)) return false;
  const rig = rigOf(m);
  const { names, live, matrix, set } = rig;
  live.fill(0);
  if (!show.still) m.live(t, set);
  if (show.trick !== undefined && m.trick && show.trick >= 0) m.trick(show.trick, set);
  const u = k > 0 ? (k < 1 ? k : 1) : 0;
  ctx.save();
  if (u > 0 && u < 1 && pose !== from && pose !== 'blink' && from !== 'blink' && !show.still) {
    // it gathers itself between two poses, feet on the ground
    const give = SQUASH * Math.sin(u * Math.PI);
    ctx.scale(1 + give, 1 / (1 + give));
  }
  solve(m, rig, pose, from, u);
  for (let i = 0; i < names.length; i++) {
    const part = m.parts[i]!;
    if (part.when && !show[part.when]) continue;
    // an effect belongs to the trick: it comes and goes with it, softly
    const seen = part.when === 'effect' ? effectAt(show.trick) : 1;
    if (seen <= 0) continue;
    const box = part.box;
    ctx.save();
    if (seen < 1) ctx.globalAlpha *= seen;
    const at = i * 6;
    ctx.transform(matrix[at]!, matrix[at + 1]!, matrix[at + 2]!, matrix[at + 3]!, matrix[at + 4]!, matrix[at + 5]!);
    ctx.drawImage(sprite(names[i]!)!, box[0], box[1], box[2], box[3]);
    ctx.restore();
  }
  ctx.restore();
  return true;
}
