/**
 * One Titan fight: rings close on weak spots, in an order that belongs to the Titan. No engine, no DOM
 * and no chance: the same taps at the same moments always give the same fight.
 */
import {
  closeTime, DAMAGE, DECOY_PAIRS, DECOY_RANK, DRIFT_PHASE, DRIFT_RANK, DRIFT_SPEED, EARLY_WIN_SCORE, GLOW_TIME,
  GOOD_BAND, MAX_STEP, MAX_TAP_LATE, PAIR_DELAY, PAIR_GAP, PERFECT_BAND, PHASE_GROUP, PHASE_PACE, PHASE_REST,
  PHASE_SPOTS, RING_START, SPOT_COUNT, SPOT_RADIUS, TITAN_HP, type Phase,
} from './data';
import type { FightView, SpotGrade, SpotKind, SpotView, TitanDef, TitanFight, TitanRank } from './types';

export { GOOD_BAND, PERFECT_BAND, RING_START, SPOT_RADIUS } from './data';

const PHASES = [0, 1, 2] as const;
const COUNT = { PERFECT: 'perfect', GOOD: 'good', GLANCE: 'glance', MISS: 'miss' } as const;

export const gradeFor = (ring: number): Exclude<SpotGrade, 'MISS'> => {
  const off = Math.abs(ring - 1);
  return off <= PERFECT_BAND ? 'PERFECT' : off <= GOOD_BAND ? 'GOOD' : 'GLANCE';
};

/** A small fast generator (mulberry32) over a 32-bit state. */
function mix(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 0x1_0000_0000;
  };
}

type Point = readonly [x: number, y: number];
const apart = ([ax, ay]: Point, [bx, by]: Point): number => Math.hypot(ax - bx, ay - by);

/**
 * Which anchor each spot opens at: shuffled hands of all seven, dealt so that no anchor comes twice in
 * a row and the two spots of a pair are well apart. A card that does not fit waits for the next turn.
 */
export function spotOrder(def: TitanDef, tier: number): number[] {
  const rand = mix(tier);
  const { anchors } = def;
  const order: number[] = [];
  const hand: number[] = [];
  const deal = (): void => {
    const cards = anchors.map((_, i) => i);
    for (let i = cards.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [cards[i], cards[j]] = [cards[j]!, cards[i]!];
    }
    hand.push(...cards);
  };
  for (const phase of PHASES) {
    for (let i = 0; i < PHASE_SPOTS[phase]; i++) {
      const last = order[order.length - 1] ?? -1;
      const second = i % PHASE_GROUP[phase] > 0;
      const fits = (a: number): boolean =>
        a !== last && (!second || apart(anchors[a]!, anchors[last]!) >= PAIR_GAP);
      let at = hand.findIndex(fits);
      if (at < 0) {
        deal();
        at = hand.findIndex(fits);
      }
      order.push(hand.splice(at, 1)[0]!);
    }
  }
  return order;
}

interface Spot {
  opensAt: number;
  closesAt: number;
  /** Tapped or closed. */
  over: boolean;
  /** Where it opens; `open` is where it is now. */
  x: number;
  y: number;
  open: SpotView & { ring: number };
  next: SpotView & { opensIn: number };
}

/** The spots in play together: one, or a pair with perhaps a decoy beside it. */
interface Group {
  phase: Phase;
  weak: Spot[];
  /** The decoy, if any, then the weak spots. */
  spots: Spot[];
}

/** Picture sizes a second from an anchor toward the Titan's next one. */
function driftFrom(def: TitanDef, anchor: number): Point {
  const from = def.anchors[anchor]!;
  const to = def.anchors[(anchor + 1) % def.anchors.length]!;
  const speed = DRIFT_SPEED / apart(from, to);
  return [(to[0] - from[0]) * speed, (to[1] - from[1]) * speed];
}

/**
 * An anchor for the decoy beside a pair: clear of both spots, wherever they may drift, so that no tap
 * meant for them can reach it. The same one at every rank, so a rank teaches the next.
 */
function decoyAnchor(def: TitanDef, tier: number, phase: Phase, pair: readonly number[], rand: () => number): number {
  const taken: Point[] = pair.flatMap((anchor): Point[] => {
    const from = def.anchors[anchor]!;
    if (phase < DRIFT_PHASE) return [from];
    const [dx, dy] = driftFrom(def, anchor);
    const seconds = closeTime(tier, phase, DRIFT_RANK);
    return [from, [from[0] + dx * seconds, from[1] + dy * seconds]];
  });
  const room = (anchor: number): number => Math.min(...taken.map((p) => apart(p, def.anchors[anchor]!)));
  const free = def.anchors.map((_, i) => i).filter((i) => !pair.includes(i)).sort((a, b) => room(b) - room(a));
  const clear = free.filter((i) => room(i) >= PAIR_GAP);
  return clear.length > 0 ? clear[Math.floor(rand() * clear.length)]! : free[0]!;
}

/** Every spot of a fight at the place and in the company it will open in. */
function layOut(def: TitanDef, tier: number, rank: TitanRank): Group[] {
  const order = spotOrder(def, tier);
  const rand = mix(tier * 1009); // its own numbers, so the decoys do not move the weak spots
  let id = 0;
  const place = (kind: SpotKind, anchor: number, drifts: boolean, spotId: number): Spot => {
    const [x, y] = def.anchors[anchor]!;
    const [dx, dy] = drifts ? driftFrom(def, anchor) : [0, 0];
    const same = { id: spotId, kind, x, y, dx, dy };
    return {
      opensAt: Infinity, closesAt: Infinity, over: false, x, y,
      open: { ...same, ring: RING_START }, next: { ...same, opensIn: 0 },
    };
  };
  let decoyId = SPOT_COUNT;
  return PHASES.flatMap((phase) => {
    const size = PHASE_GROUP[phase];
    return Array.from({ length: PHASE_SPOTS[phase] / size }, (_, n): Group => {
      const anchors = order.slice(id, id + size);
      const drifts = rank >= DRIFT_RANK && phase >= DRIFT_PHASE;
      const weak = anchors.map((anchor) => place('weak', anchor, drifts, id++));
      if (rank < DECOY_RANK || !DECOY_PAIRS[phase]!.includes(n)) return { phase, weak, spots: weak };
      const decoy = place('decoy', decoyAnchor(def, tier, phase, anchors, rand), false, decoyId++);
      return { phase, weak, spots: [decoy, ...weak] };
    });
  });
}

export function createFight(def: TitanDef, tier: number, rank: TitanRank = 1): TitanFight {
  const groups = layOut(def, tier, rank);
  const open: Spot['open'][] = [];
  const next: Spot['next'][] = [];
  const spent: Array<FightView['spent'][number]> = [];
  const view = {
    rank, phase: 0 as Phase, time: 0, hp: TITAN_HP, hpMax: TITAN_HP, rest: 0, spots: open, next, spent,
    perfect: 0, good: 0, glance: 0, miss: 0, fooled: 0, winnable: true, done: null as FightView['done'],
  };

  let turn = 0; // the group in play
  let left = SPOT_COUNT; // weak spots not spent yet
  let restEnds = 0;
  let damage = 0;

  /** The group whose turn it is starts to glow at `at`. */
  function bringOn(at: number): void {
    const { phase, weak, spots } = groups[turn]!;
    view.phase = phase;
    const opensAt = at + GLOW_TIME[phase] * PHASE_PACE[phase];
    for (const spot of spots) {
      spot.opensAt = opensAt + Math.max(0, weak.indexOf(spot)) * PAIR_DELAY * PHASE_PACE[phase];
      spot.closesAt = spot.opensAt + closeTime(tier, phase, rank);
    }
  }

  function finish(won: boolean): void {
    let unopened = 0;
    for (const { weak } of groups) for (const spot of weak) if (spot.opensAt > view.time) unopened++;
    const { perfect, good, glance, miss, fooled } = view;
    view.done = {
      won, rank, medal: won ? rank : 0, score: damage + (won ? unopened * EARLY_WIN_SCORE : 0),
      perfect, good, glance, miss, fooled,
    };
  }

  function spend(spot: Spot, grade: SpotGrade): void {
    const { id, kind, x, y } = spot.open;
    spot.over = true;
    spent.push({ id, kind, x, y, grade, at: view.time });
    view[COUNT[grade]]++;
    if (kind === 'decoy') {
      view.fooled++;
      return;
    }
    left--;
    damage += DAMAGE[grade];
    view.hp = Math.max(0, TITAN_HP - damage);
    view.winnable = left * DAMAGE.PERFECT >= view.hp;
    if (view.hp <= 0) return finish(true);
    if (left === 0) return finish(false);
    const { phase, weak } = groups[turn]!;
    if (!weak.every((s) => s.over)) return;
    // A decoy still open goes with the spots it stood beside.
    turn++;
    const turned = groups[turn]!.phase !== phase;
    if (turned) restEnds = view.time + PHASE_REST;
    bringOn(turned ? restEnds : view.time);
  }

  const ringOf = (spot: Spot, time: number): number =>
    RING_START * Math.min(1, 1 - (time - spot.opensAt) / (spot.closesAt - spot.opensAt));

  /** Ring and position as they are at this moment of the fight. */
  function move({ open: at, x, y, opensAt }: Spot, ring: number): void {
    at.ring = ring;
    at.x = x + at.dx * (view.time - opensAt);
    at.y = y + at.dy * (view.time - opensAt);
  }

  function refresh(): void {
    open.length = 0;
    next.length = 0;
    view.rest = view.done ? 0 : Math.max(0, restEnds - view.time);
    if (view.done || view.rest > 0) return;
    for (const spot of groups[turn]!.spots) {
      if (spot.over) continue;
      if (spot.opensAt > view.time) {
        spot.next.opensIn = spot.opensAt - view.time;
        next.push(spot.next);
      } else {
        move(spot, ringOf(spot, view.time));
        open.push(spot.open);
      }
    }
  }

  /** The first ring to close untouched by this time. */
  function closing(by: number): Spot | null {
    let first: Spot | null = null;
    for (const spot of groups[turn]!.spots) {
      if (!spot.over && spot.closesAt <= by && (!first || spot.closesAt < first.closesAt)) first = spot;
    }
    return first;
  }

  bringOn(0);
  refresh();

  return {
    view: () => view,
    update(dt) {
      if (view.done || !(dt > 0)) return;
      const by = view.time + Math.min(dt, MAX_STEP);
      // Rings close at their own moment, not at the end of the frame: the frame rate changes nothing.
      for (let spot = closing(by); spot; spot = view.done ? null : closing(by)) {
        view.time = spot.closesAt;
        move(spot, 0);
        if (spot.open.kind === 'decoy') spot.over = true;
        else spend(spot, 'MISS');
      }
      if (!view.done) view.time = by;
      refresh();
    },
    tap(x, y, late = 0) {
      if (view.done) return null;
      let hit: Spot | null = null;
      for (const spot of groups[turn]!.spots) {
        if (spot.over || spot.opensAt > view.time) continue;
        if (!(Math.hypot(x - spot.open.x, y - spot.open.y) <= SPOT_RADIUS)) continue; // also when a side of the picture was 0
        if (!hit || spot.open.ring < hit.open.ring) hit = spot;
      }
      if (!hit) return null;
      const { id, kind } = hit.open;
      const seen = view.time - Math.min(MAX_TAP_LATE, Math.max(0, late || 0));
      const grade = kind === 'decoy' ? 'MISS' : gradeFor(ringOf(hit, seen));
      spend(hit, grade);
      refresh();
      return { id, kind, grade };
    },
  };
}
