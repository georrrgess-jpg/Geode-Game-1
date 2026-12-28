/**
 * Plays a layered Titan: parts moved by poses, breath, springs and its own habits. One rig is made for a
 * fight and keeps every number in arrays; a frame makes nothing. How a body's numbers are meant:
 * 10 px of the sheet are one unit and the figure is 100 units high; `joint` is the point of a picture that
 * sits on the part's place; a pose gives [dx, dy, turn] of that place from the parent's joint, in the
 * parent's turned frame, y down, degrees clockwise; a part a pose leaves out stands as in idleA.
 */
import { sprite } from '../render/sprites';
import type { Box, DuelPose, TitanBody } from './bodyTypes';
import type { Point } from './decks';
import { boulder, drawBoulderPart, drawProp } from './boulder';

export type Mouth = 'shut' | 'talk' | 'roar' | 'o' | 'ball';
export type Eyes = 'open' | 'half' | 'angry' | 'hurt' | 'dizzy' | 'shut' | 'sly';
export type Ease = 'in' | 'out' | 'inOut' | 'linear';
/** Sheet pixels in a unit. */
export const PX = 10;

export interface Rig {
  readonly body: TitanBody;
  /** Moves into a pose. The pose it is in or on its way to is left alone, so it may be called every frame. */
  pose(p: DuelPose, ms: number, ease?: Ease): void;
  /** Where the pupils look: -1..1 from his middle. */
  look(x: number, y: number): void;
  mouth(m: Mouth): void;
  eyes(e: Eyes): void;
  /** Armour still on, 0 to 6: 4.5 is four whole plates and a cracked one. What goes missing falls and bounces. */
  plates(left: number): void;
  /** Any other slot: a cell by its name, or null for the one it rests on. */
  cell(slot: string, name: string | null): void;
  /** The hand comes at the player: 130 ms out, a moment there, 120 ms back. */
  blow(limb: 'L' | 'R' | 'both'): void;
  /** Knocked away from a blow: `side` -1 to 1 is where it came from, `force` in units; that arm flies back. */
  shove(side: number, force: number): void;
  /** A piece leaves him for good, in units a second; it bounces and stays on the floor. `stays`: the part itself is kept. */
  fling(part: string, vx: number, vy: number, spin: number, stays?: boolean): void;
  /** The same for a cell or a drawn stone that starts at (x, y), units from the feet. */
  toss(cell: string, x: number, y: number, vx: number, vy: number, spin: number): void;
  /** How far he has sat down, 0 to 1. */
  sit(k: number): void;
  /** How hard he strains, 0 to 1: he trembles. */
  strain(k: number): void;
  /** Units from his middle to the edge of the screen: neither he nor what falls off him goes past it. */
  edge(units: number): void;
  /** For this frame only, in units from the feet; above the figure. */
  prop(name: string, x: number, y: number, turn: number, scale: number, alpha: number): void;
  /** For this frame, a part that hangs on nothing goes to (x, y), units from the feet, behind him or before him; it eases in and out. */
  carry(part: string, x: number, y: number, scale: number, behind: boolean): void;
  /** Feet at (x, y), `h` high, at `t` seconds. A `t` that stands still is a hit stop. */
  draw(ctx: CanvasRenderingContext2D, x: number, y: number, h: number, t: number): void;
  /** Where a part's joint, or core number `n`, was in the last frame: units from the feet. False if there is none. */
  where(part: string | number, out: { x: number; y: number }): boolean;
}

const RAD = Math.PI / 180;
const BREATH = 2.4;
const HABIT = 6;
const BLOW_OUT = 0.13;
/** Long enough for the hammer to meet it: a tap that is just in time lands 90 ms later. */
const BLOW_STAY = 0.13;
const BLOW_BACK = 0.12;
/** Units his body goes down to the floor. */
const SEAT = 11;
/** The fade of a blow that was stopped. */
const BLOW_CUT = 0.06;
const FALL = 1.7;
/** Seconds a carried part takes to its way, and home again. */
const CARRY = 0.24;
const PROPS = 16;
const PIECES = 22;
const PIECE_LIFE = 3.4;
const LOOSE = /^loose\d/;
/** What live() may only move while he rests, or his habit would spoil a wind-up. */
const LIMB = /^(body|head|arm|hand)/;
/** Names the slots read their cells from. */
const EYES: Record<Eyes, string> = {
  open: 'eyesOpen', half: 'eyesHalf', angry: 'eyesAngry', hurt: 'eyesHurt', dizzy: 'eyesDizzy', shut: 'eyesShut', sly: 'eyesSly',
};
const MOUTHS: Record<Mouth, string> = { shut: 'mouthShut', talk: 'mouthTalk', roar: 'mouthRoar', o: 'mouthO', ball: 'mouthBall' };
const PLATES = [1, 2, 3, 4, 5, 6].map((n) => ({ part: `plate${n}`, crack: `crack${n}` }));

const eased = (u: number, ease: Ease): number =>
  ease === 'in' ? u * u : ease === 'out' ? 1 - (1 - u) * (1 - u) : ease === 'inOut' ? u * u * (3 - 2 * u) : u;

/** Always in the same few numbers: a, b, c, d, e, f. */
function solve(
  m: Float64Array, i: number, up: number, x: number, y: number, turn: number, sx: number, sy: number,
): void {
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const o = i * 8;
  if (up < 0) {
    m[o] = cos; m[o + 1] = sin; m[o + 2] = x; m[o + 3] = y;
  } else {
    const p = up * 8;
    const pc = m[p]!;
    const ps = m[p + 1]!;
    m[o] = pc * cos - ps * sin;
    m[o + 1] = ps * cos + pc * sin;
    m[o + 2] = m[p + 2]! + pc * x - ps * y;
    m[o + 3] = m[p + 3]! + ps * x + pc * y;
  }
  m[o + 4] = sx;
  m[o + 5] = sy;
}

/** Where the cores stand while he rests, in body widths from the feet: for `createDuel({ spots })`. */
export function coreSpots(body: TitanBody): Point[] {
  const at = new Map(body.parts.map((p, i) => [p.name, i]));
  const m = new Float64Array(body.parts.length * 8);
  body.parts.forEach((p, i) => {
    const r = body.poses.idleA[p.name] ?? [0, 0, 0];
    solve(m, i, p.parent === null ? -1 : at.get(p.parent) ?? -1, r[0], r[1], r[2] * RAD, 1, 1);
  });
  return body.cores.map(({ part, at: [x, y] }): Point => {
    const o = (at.get(part) ?? 0) * 8;
    return [
      (m[o + 2]! + m[o]! * x - m[o + 1]! * y) / body.size[0],
      (m[o + 3]! + m[o + 1]! * x + m[o]! * y) / body.size[0],
    ];
  });
}

interface Prop { name: string; x: number; y: number; turn: number; scale: number; alpha: number }

function skeleton(body: TitanBody, drawn: boolean, calm: () => boolean): Rig {
  const { parts, cells } = body;
  const n = parts.length;
  const at = new Map(parts.map((p, i) => [p.name, i]));
  const find = (name: string): number => at.get(name) ?? -1;
  const parent = Int16Array.from(parts, (p) => (p.parent === null ? -1 : find(p.parent)));
  const layer = parts.map((_, i) => i).sort((a, b) => parts[a]!.z - parts[b]!.z || a - b);
  /** dx, dy, turn, sx, sy of every part in every pose, gaps filled from idleA. */
  const table = {} as Record<DuelPose, Float64Array>;
  for (const [name, pose] of Object.entries(body.poses) as Array<[DuelPose, TitanBody['poses'][DuelPose]]>) {
    const row = new Float64Array(n * 5);
    parts.forEach((p, i) => {
      const v = pose[p.name] ?? body.poses.idleA[p.name] ?? [0, 0, 0];
      row.set([v[0], v[1], v[2], v[3] ?? 1, v[4] ?? 1], i * 5);
    });
    table[name] = row;
  }
  const now = Float64Array.from(table.idleA);
  const from = Float64Array.from(table.idleA);
  const live = new Float64Array(n * 3);
  const m = new Float64Array(n * 8);
  /** World turn of every part, and the spring of the loose ones: where it is, how fast. */
  const world = new Float64Array(n);
  const spring = new Float64Array(n);
  const speed = new Float64Array(n);
  const wasX = new Float64Array(n);
  const loose = parts.map((p) => LOOSE.test(p.name));
  /** 12.5 to 7 a second: they trail by 80 to 140 ms. */
  const pull = parts.map((_, i) => 12.5 - (i % 4) * 1.8);
  const slot: (string | null)[] = parts.map(() => null);
  /** Cells live() asks for: they last one frame. */
  const brief: (string | null)[] = parts.map(() => null);
  const limb = parts.map((p) => LIMB.test(p.name));
  const hidden = new Uint8Array(n);
  const shoulders = [find('armUpL'), find('armUpR')];
  const hands = [find('handL'), find('handR')];
  const iBlow = find('blow');
  const iShadow = find('shadow');
  const iHead = find('head');
  const iBody = find('body');
  const iEyes = find('eyes');
  const iPupils = find('pupils');
  const iMouth = find('mouth');
  const iFrog = find('frog'); // his cheeks are a sign, so his habits wait like the face
  const iBeat = find('beat');
  const iLegs = find('legs');
  const plate = PLATES.map(({ part }) => find(part));
  /** Since when a plate falls (-1: it does not), and where from: x, y, turn, speed sideways. */
  const fallAt = new Float64Array(6).fill(-1);
  const fall = new Float64Array(6 * 4);
  const props: Prop[] = Array.from({ length: PROPS }, () => ({ name: '', x: 0, y: 0, turn: 0, scale: 1, alpha: 1 }));
  let propCount = 0;
  const pieces = Array.from({ length: PIECES }, () => ({ part: -1, cell: '', at: -1, life: PIECE_LIFE, x: 0, y: 0, turn: 0, vx: 0, vy: 0, spin: 0, sx: 1, sy: 1 }));
  let nextPiece = 0;
  const gone = new Uint8Array(n); // flung away
  /** Carried parts: x, y, scale, how far on the way there; and 1 asked for this frame, 2 behind him. */
  const way = new Float64Array(n * 4);
  const asked = new Uint8Array(n);
  const behind = new Uint8Array(n);
  let seated = 0;
  let strained = 0;
  let wall = 999;

  const landing = [table.hitL.subarray(iBlow * 5, iBlow * 5 + 5), table.hitR.subarray(iBlow * 5, iBlow * 5 + 5)];

  let pose: DuelPose = 'idleA';
  let ms = 0;
  let ease: Ease = 'out';
  let started = 0;
  let clock = -1;
  let moved = false; // a pose was called since the last frame
  let idleSince = 0;
  let habit = false;
  let rest = 1; // 1 while he stands at ease, 0 in any other pose: how far live() may move his limbs
  let eyes: Eyes = 'open';
  let blinkAt = 2;
  let blinks = 0;
  let lookX = 0;
  let lookY = 0;
  let gazeX = 0;
  let gazeY = 0;
  let left = 6;
  const restX = iBody >= 0 ? table.idleA[iBody * 5]! : 0;
  let blowLimb: 'L' | 'R' | 'both' | null = null;
  let blowAt = -1;
  /** From here on the big hand fades and the striking hand is itself again; how long the fade takes. */
  let blowEnd = 0;
  let blowFade = BLOW_BACK;
  let shoveSide = 0;
  let shoveForce = 0;
  let shoveAt = -1;

  const put = (i: number, name: string | null): void => {
    if (i >= 0) slot[i] = name !== null && cells[name] ? name : null;
  };
  const addProp = (name: string, x: number, y: number, turn: number, scale: number, alpha: number): void => {
    if (propCount >= PROPS || alpha <= 0) return;
    const p = props[propCount++]!;
    p.name = name; p.x = x; p.y = y; p.turn = turn; p.scale = scale; p.alpha = alpha;
  };
  const call = {
    move(part: string, dx: number, dy: number, turn: number): void {
      const p = find(part);
      if (p < 0) return;
      const i = p * 3;
      const w = limb[p] ? rest : 1;
      live[i] = live[i]! + dx * w;
      live[i + 1] = live[i + 1]! + dy * w;
      live[i + 2] = live[i + 2]! + turn * w;
    },
    cell(name: string, cell: string): void {
      const i = find(name);
      if (i >= 0 && cells[cell] && (rest > 0.9 || (i !== iMouth && i !== iEyes && i !== iFrog))) brief[i] = cell;
    },
    // while both the hand and its great twin are drawn, the air makes do with one spark: a frame has its budget
    prop(name: string, x: number, y: number, turn: number, scale: number, alpha: number): void {
      if (body.id === 'frost' && propCount >= 2) return; // his snow makes room for icicles
      if (!blowLimb || propCount === 0) addProp(name, x, y, turn, scale, alpha);
    },
  };
  /** Something stopped the blow: the big hand goes at once, or he would stand there without either. */
  function endBlow(): void {
    if (!blowLimb || clock >= blowEnd) return;
    blowEnd = clock;
    blowFade = BLOW_CUT;
  }
  function setPose(p: DuelPose, time: number, how: Ease): void {
    if (p === 'stagger' || p === 'dizzy') endBlow();
    from.set(now);
    pose = p;
    ms = time;
    ease = how;
    moved = true;
  }

  function paint(ctx: CanvasRenderingContext2D, sheet: HTMLImageElement | null, i: number, cell: string | null): void {
    const part = parts[i]!;
    const c = cell ? cells[cell]! : part;
    if (drawn) {
      drawBoulderPart(ctx, body.tier, part.name, cell);
      return;
    }
    if (!sheet) return;
    const [bx, by, bw, bh]: Box = c.box;
    ctx.drawImage(sheet, bx, by, bw, bh, (bx - c.joint[0]) / PX, (by - c.joint[1]) / PX, bw / PX, bh / PX);
  }
  /** Soft dark behind an icicle, so it stands out from his crown of the same ice. A fill, not a picture: a frame has its budget. */
  let dusk: CanvasGradient | null = null;
  function shade(ctx: CanvasRenderingContext2D): void {
    if (!dusk) {
      dusk = ctx.createRadialGradient(0, 0, 3, 0, 0, 13);
      dusk.addColorStop(0, 'rgba(6,16,34,0.85)');
      dusk.addColorStop(0.5, 'rgba(6,16,34,0.6)');
      dusk.addColorStop(1, 'rgba(6,16,34,0)');
    }
    ctx.save();
    ctx.translate(0, 13);
    ctx.scale(1, 1.75);
    ctx.fillStyle = dusk;
    ctx.fillRect(-13, -13, 26, 26);
    ctx.restore();
  }
  /** Draws one part where the last solve put it. */
  function part(ctx: CanvasRenderingContext2D, sheet: HTMLImageElement | null, i: number, dx: number, dy: number, k: number): void {
    const o = i * 8;
    const cos = m[o]!;
    const sin = m[o + 1]!;
    const sx = m[o + 4]! * k;
    const sy = m[o + 5]! * k;
    ctx.save();
    ctx.transform(cos * sx, sin * sx, -sin * sy, cos * sy, m[o + 2]! + dx, m[o + 3]! + dy);
    paint(ctx, sheet, i, brief[i] ?? slot[i]!);
    ctx.restore();
  }

  /** The big hand: from where the striking hand was to right before the player. */
  function drawBlow(ctx: CanvasRenderingContext2D, sheet: HTMLImageElement | null, t: number): void {
    const out = Math.min(1, (Math.min(t, blowEnd) - blowAt) / BLOW_OUT);
    const back = Math.min(1, Math.max(0, (t - blowEnd) / blowFade));
    const size = 0.5 + 0.75 * eased(out, 'in') - 0.6 * back;
    for (let h = 0; h < 2; h++) {
      if (blowLimb === (h ? 'L' : 'R')) continue;
      const o = hands[h]! * 8;
      const side = h ? 1 : -1;
      const x0 = o >= 0 ? m[o + 2]! : side * 30;
      const y0 = o >= 0 ? m[o + 3]! : -60;
      // where it lands is written in the pose of the hit
      const to = landing[h]!;
      const x = x0 + (to[0]! + (blowLimb === 'both' ? side * 11 : 0) - x0) * eased(out, 'in');
      const y = y0 + (to[1]! - y0) * eased(out, 'in');
      // one smeared frame between the raised hand and the big one
      if (!calm() && out > 0.3 && out < 0.8) hand(ctx, sheet, to, x0 + (x - x0) * 0.55, y0 + (y - y0) * 0.55, size * 0.86, 0.35, 1.35);
      hand(ctx, sheet, to, x, y, size, 1 - back, 1);
    }
  }
  function hand(
    ctx: CanvasRenderingContext2D, sheet: HTMLImageElement | null, to: Float64Array, x: number, y: number, k: number, alpha: number,
    stretch: number,
  ): void {
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.translate(x, y);
    ctx.rotate(to[2]! * RAD);
    ctx.scale(to[3]! * k, to[4]! * k * stretch);
    paint(ctx, sheet, iBlow, slot[iBlow]!);
    ctx.restore();
  }

  /** Nothing falls round the star: what breaks off rises and circles him before it fades. */
  function rising(ctx: CanvasRenderingContext2D, sheet: HTMLImageElement | null, k: number, u: number): void {
    const o = k * 4;
    const w = eased(Math.min(1, u / 0.8), 'inOut');
    const a = Math.atan2(fall[o + 1]! + 46, fall[o]!) + u * 2.6 * Math.sign(fall[o + 3]!);
    ctx.save();
    ctx.globalAlpha *= Math.min(1, (FALL - u) / 0.45);
    ctx.translate(fall[o]! + (Math.cos(a) * 40 - fall[o]!) * w, fall[o + 1]! + (-58 + Math.sin(a) * 34 - fall[o + 1]!) * w);
    ctx.rotate(fall[o + 2]! + u * 1.8 * Math.sign(fall[o + 3]!));
    ctx.scale(1 - 0.25 * w, 1 - 0.25 * w);
    paint(ctx, sheet, plate[k]!, cells[PLATES[k]!.crack] ? PLATES[k]!.crack : null);
    ctx.restore();
  }
  function drawFalling(ctx: CanvasRenderingContext2D, sheet: HTMLImageElement | null, t: number): void {
    for (let k = 0; k < 6; k++) {
      if (fallAt[k]! < 0) continue;
      const u = t - fallAt[k]!;
      if (u > FALL) { fallAt[k] = -1; continue; }
      const o = k * 4;
      const high = Math.max(4, -fall[o + 1]! - 5); // until its lower edge is on the floor
      const fell = Math.sqrt((2 * high) / 320);
      if (body.id === 'meteor' && !calm()) { rising(ctx, sheet, k, u); continue; }
      let y = 160 * u * u;
      let roll = 1;
      if (calm()) { y = 0; roll = 0; } else if (u > fell) {
        // two bounces, each a third as high
        const v = u - fell;
        const hop = fell * 0.95;
        y = v < hop ? high - high * 0.24 * 4 * (v / hop) * (1 - v / hop)
          : v < hop * 1.45 ? high - high * 0.05 * 4 * ((v - hop) / (hop * 0.45)) * (1 - (v - hop) / (hop * 0.45)) : high;
        roll = 1 - Math.max(0, v - hop) * 0.4;
      }
      ctx.save();
      ctx.globalAlpha *= Math.min(1, (FALL - u) / 0.35);
      // it comes to lie inside the screen, half its width before the edge
      const lim = Math.max(Math.abs(fall[o]!), wall - parts[plate[k]!]!.box[2] / (2 * PX));
      ctx.translate(Math.max(-lim, Math.min(lim, fall[o]! + fall[o + 3]! * Math.min(u, 0.9) * roll)), fall[o + 1]! + y);
      ctx.rotate(fall[o + 2]! + fall[o + 3]! * 0.05 * Math.min(u, 0.9) * roll);
      paint(ctx, sheet, plate[k]!, cells[PLATES[k]!.crack] ? PLATES[k]!.crack : null);
      ctx.restore();
    }
  }

  function drawPieces(ctx: CanvasRenderingContext2D, sheet: HTMLImageElement | null, t: number, dt: number): void {
    for (const p of pieces) {
      if (p.at < 0) continue;
      const u = t - p.at;
      if (u > p.life) { p.at = -1; continue; }
      p.vy += 300 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.turn += p.spin * dt;
      if (Math.abs(p.x) > wall - 7 && p.x * p.vx > 0) p.vx *= -0.3;
      if (p.y > -3 && p.vy > 0) {
        p.y = -3;
        p.vy = p.vy > 25 ? p.vy * -0.36 : 0;
        p.vx *= 0.55;
        p.spin *= 0.45;
      }
      ctx.save();
      ctx.globalAlpha *= Math.min(1, (p.life - u) / 0.4);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.turn);
      ctx.scale(p.sx, p.sy);
      if (p.part >= 0) paint(ctx, sheet, p.part, p.cell || null);
      else drawCell(ctx, sheet, p.cell);
      ctx.restore();
    }
  }
  /** A cell by its name round its own joint, or a drawn stone. */
  function drawCell(ctx: CanvasRenderingContext2D, sheet: HTMLImageElement | null, name: string): void {
    const c = cells[name];
    if (c && sheet) {
      const [bx, by, bw, bh] = c.box;
      ctx.drawImage(sheet, bx, by, bw, bh, (bx - c.joint[0]) / PX, (by - c.joint[1]) / PX, bw / PX, bh / PX);
    } else drawProp(ctx, body.tier, name);
  }
  function piece(vx: number, vy: number, spin: number): (typeof pieces)[number] {
    const p = pieces[nextPiece++ % PIECES]!;
    p.at = Math.max(0, clock); p.vx = vx; p.vy = vy; p.spin = spin * RAD; p.sx = p.sy = 1; p.turn = 0; p.part = -1; p.life = PIECE_LIFE;
    return p;
  }

  return {
    body,
    pose(p, time, how = 'out') {
      if (p === pose && !habit) return;
      habit = false;
      setPose(p, time, how);
    },
    look(x, y) { lookX = Math.max(-1, Math.min(1, x)); lookY = Math.max(-1, Math.min(1, y)); },
    mouth(k) { put(iMouth, MOUTHS[k]); },
    eyes(e) { eyes = e; },
    cell(name, cell) { put(find(name), cell); },
    plates(value) {
      if (value === left) return;
      const was = left;
      left = value;
      for (let k = 0; k < 6; k++) {
        const i = plate[k]!;
        if (i < 0) continue;
        const gone = value <= k;
        if (gone && was > k && clock >= 0) {
          fallAt[k] = clock;
          const o = i * 8;
          const side = m[o + 2]! < -3 ? -1 : m[o + 2]! > 3 ? 1 : k % 2 ? 1 : -1;
          fall.set([m[o + 2]!, m[o + 3]!, world[i]!, side * (12 + k * 3)], k * 4);
        }
        if (!gone) fallAt[k] = -1;
        hidden[i] = gone ? 1 : 0;
        put(i, !gone && value < k + 1 ? PLATES[k]!.crack : null);
      }
    },
    blow(limb) { blowLimb = limb; blowAt = clock; blowEnd = clock + BLOW_OUT + BLOW_STAY; blowFade = BLOW_BACK; },
    // where he fills the screen from side to side he is thrown less far
    shove(side, force) { endBlow(); shoveSide = side; shoveForce = Math.min(force, Math.max(1.6, wall - body.size[0] / 2)); shoveAt = clock; },
    fling(name, vx, vy, spin, stays = false) {
      const i = find(name);
      if (i < 0 || gone[i]) return;
      if (!stays) gone[i] = 1;
      if (calm()) return;
      const p = piece(vx, vy, spin);
      const o = i * 8;
      if (stays) p.life = 1.15; // a robe would lie over all that comes after it
      p.part = i; p.cell = slot[i] ?? ''; p.x = m[o + 2]!; p.y = m[o + 3]!; p.turn = world[i]!; p.sx = m[o + 4]!; p.sy = m[o + 5]!;
    },
    toss(cell, x, y, vx, vy, spin) {
      if (calm()) return;
      const p = piece(vx, vy, spin);
      p.cell = cell; p.x = x; p.y = y;
    },
    sit(k) { seated = k; },
    strain(k) { strained = k; },
    edge(units) { wall = units; },
    prop: addProp,
    carry(name, x, y, scale, back) {
      const i = find(name);
      if (i < 0 || parent[i]! >= 0) return;
      const lim = wall - (parts[i]!.box[2] / (2 * PX)) * scale; // all of it on the screen
      way[i * 4] = Math.max(-lim, Math.min(lim, x)); way[i * 4 + 1] = y; way[i * 4 + 2] = scale;
      asked[i] = 1;
      behind[i] = back ? 1 : 0;
    },
    where(name, out) {
      const core = typeof name === 'number' ? body.cores[name] : undefined;
      const i = typeof name === 'number' ? (core ? find(core.part) : -1) : find(name);
      if (i < 0) return false;
      const o = i * 8;
      const x = core ? core.at[0] : 0;
      const y = core ? core.at[1] : 0;
      out.x = m[o + 2]! + m[o]! * x - m[o + 1]! * y;
      out.y = m[o + 3]! + m[o + 1]! * x + m[o]! * y;
      return true;
    },
    draw(ctx, x, y, h, t) {
      const still = calm();
      const dt = clock < 0 ? 0 : Math.min(0.05, Math.max(0, t - clock));
      if (clock < 0 || t < clock) { started = t; idleSince = t; blinkAt = t + 2; }
      clock = t;
      if (moved) { started = t; moved = false; if (!habit) idleSince = t; }

      // a body without habits of its own: a while in idleB, whenever nothing has happened for six seconds
      if (!still && !body.live && pose === 'idleA' && !habit && t - idleSince > HABIT) {
        habit = true;
        setPose('idleB', 450, 'inOut');
        moved = false;
        started = t;
      } else if (habit && t - started > 1.7) {
        habit = false;
        setPose('idleA', 450, 'inOut');
        moved = false;
        started = t;
        idleSince = t;
      }

      const u = ms > 0 ? Math.min(1, ((t - started) * 1000) / ms) : 1;
      const k = eased(u, ease);
      const to = table[pose];
      for (let i = 0; i < now.length; i++) now[i] = from[i]! + (to[i]! - from[i]!) * k;

      live.fill(0);
      brief.fill(null);
      rest = pose === 'idleA' && t - idleSince > 0.5 ? Math.min(1, rest + dt * 3) : Math.max(0, rest - dt * 8);
      if (body.live && !still) body.live(t, call);
      if (iBeat >= 0 && slot[iBeat] !== null) brief[iBeat] = null; // a called beat goes before his own
      if (blowAt >= 0 && t - blowEnd > blowFade) { blowLimb = null; blowAt = -1; }
      const breath = still ? 0 : Math.sin((t / BREATH) * Math.PI * 2);
      const late = still ? 0 : Math.sin((t / BREATH - 0.25) * Math.PI * 2);
      const pushed = shoveAt < 0 || still ? 0 : Math.max(0, 1 - (t - shoveAt) / 0.26);
      const kick = pushed * pushed * (3 - 2 * pushed);
      gazeX += (lookX - gazeX) * Math.min(1, dt * 14);
      gazeY += (lookY - gazeY) * Math.min(1, dt * 14);

      for (let i = 0; i < n; i++) {
        const o = i * 5;
        const l = i * 3;
        const up = parent[i]!;
        let dx = now[o]! + live[l]!;
        let dy = now[o + 1]! + live[l + 1]!;
        let turn = (now[o + 2]! + live[l + 2]!) * RAD;
        let sx = now[o + 3]!;
        let sy = now[o + 4]!;
        if (i === iBody) { sx *= 1 - breath * 0.005; sy *= 1 + breath * 0.015; }
        if (i === shoulders[0] || i === shoulders[1]) {
          dy -= breath * 0.65;
          // the arm nearest the blow is thrown back 25 degrees
          const mine = i === shoulders[0] ? -1 : 1;
          if (kick > 0 && mine * shoveSide >= 0) turn -= mine * kick * 25 * RAD;
        }
        if (i === iHead) dy -= late * 0.33;
        if (!still && pose === 'laugh') {
          if (i === iBody) dy -= Math.abs(Math.sin(t * 10)) * 1.4;
          if (i === iHead) turn += Math.sin(t * 20) * 0.03;
        } else if (!still && pose === 'dizzy') {
          // it grows from nothing, or his crown would jump on the first frame
          const sway = Math.min(1, Math.max(0, t - started) / 0.6);
          if (i === iBody) turn += Math.sin(t * 2.6) * 0.045 * sway;
          if (i === iHead) turn += Math.sin(t * 2.6 - 0.9) * 0.12 * sway;
        }
        if (seated > 0) {
          if (i === iBody) dy += SEAT * seated;
          if (i === iLegs) { sy *= 1 - 0.3 * seated; sx *= 1 + 0.12 * seated; }
        }
        if (strained > 0 && !still) {
          // every part a little out of step with the next
          const w = Math.sin(t * 71 + i * 1.7) * strained;
          if (i === iBody) { dx += w * 0.75; sx *= 1 + strained * 0.02; sy *= 1 + strained * 0.012 * Math.sin(t * 23); }
          else if (i === iHead) { turn += w * 0.022; dy -= strained * 0.8; } else if (limb[i]) turn += w * 0.035;
        }
        if (i === iPupils) { dx += gazeX * 0.78; dy += gazeY * 0.6; }
        const c = i * 4;
        if (asked[i] || way[c + 3]! > 0) {
          way[c + 3] = Math.max(0, Math.min(1, way[c + 3]! + (asked[i] ? dt : -dt) / CARRY));
          if (!asked[i]) behind[i] = 0;
          asked[i] = 0;
          const w = eased(way[c + 3]!, 'inOut');
          dx += (way[c]! - dx) * w;
          dy += (way[c + 1]! - dy) * w;
          turn *= 1 - w;
          sx += (way[c + 2]! - sx) * w;
          sy += (way[c + 2]! - sy) * w;
        }
        if (up < 0 && i !== iBlow) dx -= shoveSide * shoveForce * kick;
        if (loose[i] && !still) {
          // it hangs from a spring and comes after whatever it is fastened to
          const p = up < 0 ? 0 : up;
          const w = pull[i]!;
          const px = m[p * 8 + 2]!;
          const vx = dt > 0 ? (px - wasX[i]!) / dt : 0;
          wasX[i] = px;
          const aim = world[p]! - Math.max(-0.5, Math.min(0.5, vx * 0.006)) * (dt > 0 ? 1 : 0);
          for (let s = 0; s < 2; s++) {
            speed[i] = speed[i]! + (w * w * (aim - spring[i]!) - 0.7 * w * speed[i]!) * (dt / 2);
            spring[i] = spring[i]! + speed[i]! * (dt / 2);
          }
          turn += Math.max(-0.5, Math.min(0.5, spring[i]! - world[p]!));
        }
        world[i] = (up < 0 ? 0 : world[up]!) + turn;
        solve(m, i, up, dx, dy, turn, sx, sy);
      }

      // eyes: a blink every two to five seconds, never while hurt, dizzy or shut
      const awake = eyes === 'open' || eyes === 'half' || eyes === 'angry' || eyes === 'sly';
      if (t > blinkAt + 0.11) blinkAt = t + 2 + ((++blinks * 7919) % 31) / 10;
      const blink = awake && t >= blinkAt;
      put(iEyes, EYES[blink ? 'shut' : cells[EYES[eyes]] ? eyes : 'open']);
      if (iPupils >= 0) hidden[iPupils] = awake && !blink ? 0 : 1;

      const sheet = drawn ? null : sprite(body.sheet);
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(h / 100, h / 100);
      ctx.imageSmoothingQuality = 'high';
      // the weight on the floor goes along with the body, half as far
      if (iShadow >= 0 && iBody >= 0) m[iShadow * 8 + 2] = m[iShadow * 8 + 2]! + (m[iBody * 8 + 2]! - restX) * 0.5;
      for (let i = 0; i < n; i++) if (behind[i] && !hidden[i] && !gone[i]) part(ctx, sheet, i, 0, 0, 1);
      for (let j = 0; j < n; j++) {
        const i = layer[j]!;
        if (behind[i] || hidden[i] || gone[i] || i === iBlow) continue;
        if (blowLimb && iBlow >= 0 && t < blowEnd && ((i === hands[0] && blowLimb !== 'R') || (i === hands[1] && blowLimb !== 'L'))) continue;
        part(ctx, sheet, i, 0, 0, 1);
      }
      drawFalling(ctx, sheet, t);
      drawPieces(ctx, sheet, t, dt);
      for (let i = 0; i < propCount; i++) {
        const p = props[i]!;
        ctx.save();
        ctx.globalAlpha *= Math.min(1, p.alpha);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.turn * RAD);
        ctx.scale(p.scale, p.scale);
        if (p.name === 'icicle' && !drawn && sheet) shade(ctx);
        drawCell(ctx, sheet, p.name);
        ctx.restore();
      }
      propCount = 0;
      if (blowLimb && iBlow >= 0) drawBlow(ctx, sheet, t);
      ctx.restore();
    },
  };
}

export interface RigOptions {
  /** Whose colours the drawn boulder wears while there is no body. */
  tier?: number;
  /** Reduced motion: no breath, no habit, no springs, nothing falls. */
  calm?: () => boolean;
}

/** The rig of a body. Without one, or until its sheet has arrived, a drawn boulder plays the same poses. */
export function createRig(body: TitanBody | null, { tier = body?.tier ?? 1, calm = () => false }: RigOptions = {}): Rig {
  const stand = skeleton(boulder(tier), true, calm);
  if (!body) return stand;
  const real = skeleton(body, false, calm);
  let here: Rig = stand; // who was drawn last
  return {
    body,
    pose(p, ms, ease) { real.pose(p, ms, ease); stand.pose(p, ms, ease); },
    look(x, y) { real.look(x, y); stand.look(x, y); },
    mouth(k) { real.mouth(k); stand.mouth(k); },
    eyes(e) { real.eyes(e); stand.eyes(e); },
    plates(k) { real.plates(k); stand.plates(k); },
    cell(slot, name) { real.cell(slot, name); },
    blow(limb) { real.blow(limb); stand.blow(limb); },
    shove(side, force) { real.shove(side, force); stand.shove(side, force); },
    fling(part, vx, vy, spin, stays) { here.fling(part, vx, vy, spin, stays); },
    toss(cell, x, y, vx, vy, spin) { here.toss(cell, x, y, vx, vy, spin); },
    sit(k) { real.sit(k); stand.sit(k); },
    strain(k) { real.strain(k); stand.strain(k); },
    edge(units) { real.edge(units); stand.edge(units); },
    carry(name, x, y, scale, back) { real.carry(name, x, y, scale, back); },
    prop(name, x, y, turn, scale, alpha) { here.prop(name, x, y, turn, scale, alpha); },
    where: (part, out) => here.where(part, out),
    draw(ctx, x, y, h, t) {
      const next = sprite(body.sheet) ? real : stand;
      here = next;
      next.draw(ctx, x, y, h, t);
    },
  };
}
