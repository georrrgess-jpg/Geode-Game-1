/**
 * One duel with a Titan: he strikes, you answer, he is open, you strike. No engine and no DOM; the
 * same attempt with the same answers at the same moments always gives the same duel.
 */
import type { Phase } from './data';
import { MAX_STEP, MAX_TAP_LATE } from './data';
import {
  answerTime, BLINK, blinkAt, CORE_SPOTS, coreOrder, deckFor, DIAL_BAND, DIAL_TURN, dialAt, type DuelString, layString,
  ORBIT_TURN, orbitAt, type OpeningKind, type PhaseDeck, type Point, tapsOf, type Veil,
} from './decks';
import type { TitanRank } from './types';
import {
  ARC, ARMOUR, CARRY_OVER, DODGE_LATE, DODGE_PERFECT, dodges, FLAMES, GOOD, HURT, judge, judgeNeedle, LAST_BIT,
  LET_GO_GOOD, LET_GO_PERFECT, type Limb, type Move, PASS_TIME, PASSES, ROW, SECOND_CHANCE, SLOWER, type SwipeDir, type Verb,
  windupAt,
} from './verbs';

// ---------- Times between the blows ----------
export const ENTRANCE = 2.5;
export const REST = 2;
/** From his last blow to the first core. */
export const STAGGER = 0.7;
/** He laughs at a hit, and that is his mistake: the opening comes all the same. */
export const LAUGH = 1.8;
/** From the last core to the next string. */
export const RECOVER = 0.6;
export const TIRED_AT = 90;
export const CORE_EVERY = 0.35;
const CORE_FIRST = 0.25;
const CORE_LIFE = 1.25;
const CORES = [6, 8] as const;
/** A Perfect answer keeps him open this much longer, up to a second. */
const OPEN_PER_PERFECT = 0.25;
const OPEN_MORE = 1;
const FINISH_QUIET = 1.2;
/** An answer may reach us a little after the moment it is stamped with. */
const JUDGE_WAIT = 0.04;

export interface DuelOptions {
  tier: number;
  stage: TitanRank;
  attempt: number;
  from?: Phase;
  slower?: boolean;
  /** Where cores can light up, body widths from the feet: `coreSpots(body)` of rig.ts. */
  spots?: readonly Point[];
}

export type DuelAct = 'enter' | 'string' | 'laugh' | 'stagger' | 'opening' | 'recover' | 'rest' | 'finish' | 'won' | 'lost';
/**
 * What just happened, for words, sounds and poses. `read` is a feint left alone, `step` one right tap of an
 * order, `clank` a stroke at the wrong moment of the dial, `pass` a finisher let go outside the green.
 */
export type DuelWord =
  | 'good' | 'perfect' | 'soon' | 'hurt' | 'read' | 'step' | 'strike' | 'last' | 'clank' | 'flame' | 'armour' | 'tired' | 'pass'
  | 'clean' | 'broken';
/** Why a flame went out, for the one tip after a loss. */
export type HurtBy = 'missed' | 'early' | 'fooled' | 'wrong verb' | 'wrong side' | 'wrong order' | 'let go';

export interface DuelEvent {
  word: DuelWord;
  at: number;
  phase: Phase;
  /** Set for answers and hits. */
  verb: Verb | null;
  limb: Limb | null;
  /** Armour taken off. */
  amount: number;
  /** Which core was struck; -1 for all else. */
  core: number;
  by: HurtBy | null;
}

export interface MoveView {
  /** Counts up through the whole duel. */
  id: number;
  move: Move;
  /** Seconds until it lands (or, for an order, until the time to answer is over); negative while a beam lasts. */
  left: number;
  /** The wind-up, 0 to 1; it stands still while a delayed fist stops. */
  p: number;
  /** The honest sign: no feint, and past any stop. The vent, the crown gem and the second rising beat follow it. */
  real: boolean;
  /** Answered already, one way or the other: its sign can go. */
  answered: boolean;
  /** Hold: the thumb is on it, and how much of the beam has passed, 0 to 1. */
  held: boolean;
  beam: number;
  /** Order: which blink shows now (index into move.order, -1 for none), how many taps are right, and whether to answer. */
  blink: number;
  tapped: number;
  answer: boolean;
}

export interface CoreView {
  id: number;
  /** Index into the spots; 0 or 1 for the paws of an orbit; the strand of a beard. */
  spot: number;
  /** Body widths from the feet, up negative. */
  x: number;
  y: number;
  /** Seconds since it lit up. */
  age: number;
  /** Seconds until it goes out. */
  left: number;
  /** Taps still needed. */
  need: number;
  /** The last of its opening: worth twice as much. */
  big: boolean;
}

export interface DuelResult {
  won: boolean;
  stage: TitanRank;
  /** The phase the duel ended in. */
  reached: Phase;
  /** It began at phase 1: only then it counts for a medal and stars. */
  counts: boolean;
  flames: number;
  /** The last blow was Perfect. */
  clean: boolean;
  time: number;
  score: number;
  perfect: number;
  good: number;
  strikes: number;
  hurt: number;
  fooled: number;
  /** Hits taken by verb: the largest is the tip. */
  missed: Record<Verb, number>;
}

/** One object for the whole duel; lists and entries are used again, so copy what must be kept. `log` entries stay. */
export interface DuelView {
  tier: number;
  stage: TitanRank;
  slower: boolean;
  act: DuelAct;
  /** Seconds since the duel began, since this act began, and until it ends (0 when that is up to the player). */
  time: number;
  since: number;
  left: number;
  phase: Phase;
  round: number;
  flames: number;
  flamesMax: number;
  armour: number[];
  /** Good answers in a row; `lit` once five have lit the hammer, until a hit. */
  row: number;
  lit: boolean;
  tired: boolean;
  opening: OpeningKind;
  veil: Veil | null;
  /** Seconds of a beat, 0 for none, and how far through this one we are, 0 to 1. */
  beat: number;
  beatAt: number;
  /** What he shows before a string ('<', 'L'...), or null. */
  tell: string | null;
  move: MoveView | null;
  cores: CoreView[];
  /** Dial: degrees of the notch from the top. */
  dial: number;
  /** Finisher, degrees from the start of the arc. Null outside it and in the quiet before it. */
  needle: number | null;
  green: number;
  passes: number;
  held: boolean;
  log: readonly DuelEvent[];
  done: DuelResult | null;
}

/**
 * `at` is the second of the duel in which the player acted, as they saw it: `view().time` less the delay of the
 * display. It is taken back no further than MAX_TAP_LATE. Each returns what came of it, null for nothing.
 */
export interface Duel {
  update(dt: number): void;
  /** `target`: the core or seal under the finger, -1 for none. Leave it out on a keyboard: the oldest core is meant. */
  press(at: number, target?: number): DuelWord | null;
  release(at: number): DuelWord | null;
  /** While the finger is down, or from an arrow key. Left, up, right also tap the seals 0, 1, 2. */
  swipe(dir: SwipeDir, at: number): DuelWord | null;
  view(): DuelView;
}

function mix(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 0x1_0000_0000;
  };
}

interface Core extends CoreView { born: number; dies: number; live: boolean }
const LIVE_CORES = 16;

export function createDuel(o: DuelOptions): Duel {
  const { tier, stage, from = 0, slower = false } = o;
  const spots = o.spots && o.spots.length >= 4 ? o.spots : CORE_SPOTS;
  const deck = deckFor(tier);
  const gap = deck.gap[stage - 1]!;
  const rand = mix(tier * 7919 + stage * 104729 + o.attempt * 15485863);

  const log: DuelEvent[] = [];
  const cores: CoreView[] = [];
  const pool: Core[] = Array.from({ length: LIVE_CORES }, () => ({
    id: 0, spot: 0, x: 0, y: 0, age: 0, left: 0, need: 1, big: false, born: 0, dies: 0, live: false,
  }));
  const shown: MoveView = {
    id: 0, move: null as unknown as Move, left: 0, p: 0, real: false, answered: false, held: false, beam: 0, blink: -1, tapped: 0,
    answer: false,
  };
  const max = FLAMES[stage - 1]!;
  const view: DuelView = {
    tier, stage, slower, act: 'enter', time: 0, since: 0, left: ENTRANCE, phase: from, round: 0, flames: max, flamesMax: max,
    armour: [0, 1, 2].map((p) => (p < from ? 0 : ARMOUR)), row: 0, lit: false, tired: false, opening: 'cores', veil: null, beat: 0,
    beatAt: 0, tell: null, move: null, cores, dial: 0, needle: null, green: 0, passes: 0, held: false, log, done: null,
  };
  const missed: Record<Verb, number> = { parry: 0, dodge: 0, hold: 0, strike: 0 };
  const count = { perfect: 0, good: 0, strikes: 0, hurt: 0, fooled: 0 };

  let began = 0; // the act
  let ends = ENTRANCE; // the act; Infinity when a string or the finisher decides
  let plan: PhaseDeck = deck.stages[stage - 1]![from]!;
  let beatFrom = ENTRANCE; // every beat of this phase is counted from here
  let last = -1; // the string played before
  let string: DuelString | null = null;
  let turn = 0; // the blow in play
  let warned = false; // told "Too soon" once for this blow
  let spoiled: HurtBy | null = null; // this blow will hit, whatever comes now
  let touch = false; // a finger is down
  let touched = 0; // when it went down
  let more = 0; // seconds Perfect answers have added to the next opening
  let first = 0; // the opening: how many cores it has, how many have lit up
  let due = 0;
  let order: number[] = [];
  let struckTurn = -1; // the dial's turn already used
  let passFrom = 0;
  let passHeld = false;
  let passOver = false;
  const paw = { x: 0, y: 0, front: false };

  const say = (word: DuelWord, at: number, more: Partial<DuelEvent> = {}): DuelWord => {
    log.push({ word, at, phase: view.phase, verb: null, limb: null, amount: 0, core: -1, by: null, ...more });
    return word;
  };
  function go(act: DuelAct, at: number, seconds: number): void {
    view.act = act;
    began = at;
    ends = at + seconds;
    if (act !== 'string') view.move = null;
    if (act !== 'opening') for (const c of pool) c.live = false;
  }

  // ---------- Strings ----------
  function play(at: number): void {
    const { strings, beat } = plan;
    let pick = Math.floor(rand() * strings.length);
    if (pick === last) pick = (pick + 1 + Math.floor(rand() * (strings.length - 1))) % strings.length;
    last = pick;
    string = layString(strings[pick]!, stage, gap, beat, slower);
    // Blows land on the beat, so the string starts on one.
    const start = beat > 0 ? beatFrom + Math.ceil((at - beatFrom) / beat - 1e-6) * beat : at;
    go('string', start, Infinity);
    turn = 0;
    bringOn();
  }
  function bringOn(): void {
    warned = false;
    spoiled = null;
    shown.id++;
    shown.move = string!.moves[turn]!;
    shown.answered = shown.held = shown.answer = false;
    shown.tapped = 0;
    shown.blink = -1;
    shown.beam = 0;
  }
  const landsAt = (): number => began + shown.move.at;
  /** When the answer to it is settled for good. */
  function settledAt(): number {
    const { verb, beam, order: eyes } = shown.move;
    const wait = GOOD + JUDGE_WAIT;
    if (eyes) return landsAt();
    if (shown.answered || spoiled) return landsAt();
    if (verb === 'hold' && shown.held) return landsAt() + beam! + LET_GO_GOOD + JUDGE_WAIT;
    return landsAt() + (verb === 'dodge' ? DODGE_LATE + JUDGE_WAIT : wait);
  }
  /** A right answer: armour, row, flame, a longer opening. */
  function right(perfect: boolean, at: number): DuelWord {
    const { verb, limb } = shown.move;
    shown.answered = true;
    shown.held = false;
    count[perfect ? 'perfect' : 'good']++;
    if (perfect) more = Math.min(OPEN_MORE, more + OPEN_PER_PERFECT);
    const amount = wound(perfect ? HURT.perfect : HURT.good, LAST_BIT);
    const word = say(perfect ? 'perfect' : 'good', at, { verb, limb, amount });
    if (++view.row % ROW === 0) {
      view.lit = true;
      if (view.flames < view.flamesMax) {
        view.flames++;
        say('flame', at);
      }
    }
    if (view.armour[view.phase] === 0) plateOff(at);
    return word;
  }
  function wrong(by: HurtBy, at: number): DuelWord {
    const { verb, limb } = shown.move;
    shown.answered = true;
    shown.held = false;
    touch = false;
    view.row = 0;
    view.lit = false;
    view.flames--;
    count.hurt++;
    missed[verb]++;
    if (by === 'fooled') count.fooled++;
    const word = say('hurt', at, { verb, limb, by });
    if (view.flames <= 0) end(false, false, at);
    else go('laugh', at, LAUGH);
    return word;
  }
  /** Too early: said once and forgiven if there is time, else the blow lands. */
  function early(at: number, left: number): DuelWord {
    if (warned || left < SECOND_CHANCE) spoiled = shown.move.sign === 'feint' ? 'fooled' : 'early';
    warned = true;
    return say('soon', at, { verb: shown.move.verb, limb: shown.move.limb });
  }
  /** Moves past a blow that is settled. */
  function settle(at: number): void {
    if (shown.move.sign === 'feint' && !spoiled) say('read', at, { verb: shown.move.verb, limb: shown.move.limb });
    else if (!shown.answered) {
      const by = spoiled ?? (shown.move.order && shown.tapped ? 'wrong order' : shown.held ? 'let go' : 'missed');
      wrong(by, at);
      return;
    }
    if (++turn < string!.moves.length) bringOn();
    else go('stagger', at, STAGGER);
  }

  // ---------- Openings ----------
  function wound(amount: number, floor: number): number {
    const now = view.armour[view.phase]!;
    const least = view.tired ? 0 : floor;
    const next = Math.max(Math.min(now, least), now - amount);
    view.armour[view.phase] = next;
    return now - next;
  }
  function openUp(at: number): void {
    const { opening, open } = plan;
    let seconds = open + more;
    if (view.tired) seconds *= 2;
    go('opening', at, seconds);
    more = 0;
    due = 0;
    struckTurn = -1;
    first = opening === 'beard' ? 3 : opening === 'dial' ? Math.floor((seconds - DIAL_BAND) / DIAL_TURN)
      : view.tired || open > 3 ? Math.floor((seconds - CORE_FIRST - 0.6) / CORE_EVERY) + 1
        : Math.min(CORES[1], CORES[0] + Math.round((seconds - open) / 0.5));
    order = opening === 'cores' ? coreOrder(spots, first, rand) : [];
  }
  function lightCores(at: number): void {
    const { opening } = plan;
    if (opening === 'dial') return;
    const every = opening === 'beard' ? 0.9 : opening === 'orbit' ? ORBIT_TURN / 2 : CORE_EVERY;
    const total = opening === 'orbit' ? Math.floor((ends - began) / every) : first;
    while (due < total && at >= began + CORE_FIRST + due * every) {
      const c = pool.find((p) => !p.live)!;
      const born = began + CORE_FIRST + due * every;
      if (!c) return;
      c.live = true;
      c.id = ++due;
      c.born = born;
      c.need = opening === 'beard' ? 3 : opening === 'orbit' ? 2 : 1;
      c.big = due === total;
      c.dies = Math.min(ends, born + (opening === 'beard' ? 1.6 : opening === 'orbit' ? ORBIT_TURN / 2 : CORE_LIFE));
      if (opening === 'orbit') c.spot = (due - 1) % 2;
      else {
        c.spot = opening === 'beard' ? due - 1 : order[due - 1]!;
        // Three strands of a beard hang side by side.
        c.x = opening === 'beard' ? (c.spot - 1) * 0.32 : spots[c.spot]![0];
        c.y = opening === 'beard' ? -0.42 : spots[c.spot]![1];
      }
    }
  }
  function strike(at: number, target?: number): DuelWord | null {
    if (plan.opening === 'dial') {
      const t = at - began;
      const n = Math.round(t / DIAL_TURN);
      if (n < 1 || n > first || n === struckTurn) return null;
      if (Math.abs(t - n * DIAL_TURN) > DIAL_BAND) {
        struckTurn = n;
        return say('clank', at);
      }
      struckTurn = n;
      return land(at, n === first, 0);
    }
    let core: Core | null = null;
    for (const c of pool) {
      if (!c.live || c.born > at + 0.001) continue;
      if (target === undefined ? !core || c.born < core.born : c.id === target) core = c;
    }
    if (!core) return null;
    const done = --core.need <= 0;
    if (done) core.live = false;
    return land(at, done && core.big, core.id);
  }
  function land(at: number, big: boolean, core: number): DuelWord {
    count.strikes++;
    const amount = wound((big ? HURT.last : HURT.strike) + (view.lit ? HURT.lit : 0), view.round === 0 ? LAST_BIT : 0);
    const word = say(big ? 'last' : 'strike', at, { amount, core });
    if (view.armour[view.phase] === 0) plateOff(at);
    return word;
  }
  function plateOff(at: number): void {
    say('armour', at);
    if (view.phase < 2) return go('rest', at, REST);
    go('finish', at, Infinity);
    passFrom = at + FINISH_QUIET;
    newGreen();
  }

  // ---------- The last blow ----------
  function newGreen(): void {
    view.green = 85 + Math.floor(rand() * 40);
    passOver = false;
    passHeld = touch;
  }
  const passTime = PASS_TIME[stage - 1]! * (slower ? SLOWER : 1);
  function letGo(at: number): DuelWord | null {
    if (!passHeld || passOver || at < passFrom) return null;
    const grade = judgeNeedle(((at - passFrom) / passTime) * ARC, view.green);
    if (grade === 'perfect' || grade === 'good') {
      const clean = grade === 'perfect';
      say(clean ? 'clean' : 'broken', at);
      end(true, clean, at);
      return clean ? 'clean' : 'broken';
    }
    passOver = true;
    return say('pass', at);
  }

  function end(won: boolean, clean: boolean, at: number): void {
    go(won ? 'won' : 'lost', at, Infinity);
    view.needle = null;
    const { perfect, good, strikes } = count;
    view.done = {
      won, stage, reached: view.phase, counts: from === 0, flames: Math.max(0, view.flames), clean, time: at,
      score: perfect * 3 + good * 2 + strikes + (won ? view.flames * 5 + (clean ? 10 : 0) : 0),
      ...count, missed,
    };
  }

  /** Everything that happens by itself up to `now`, in order. */
  function run(now: number): void {
    for (let guard = 0; guard < 40 && !view.done; guard++) {
      if (!view.tired && now >= TIRED_AT) {
        view.tired = true;
        say('tired', now);
      }
      if (view.act === 'string') {
        const at = settledAt();
        if (now < at) return;
        settle(at);
      } else if (view.act === 'finish') {
        const over = passFrom + passTime;
        if (now < over) return;
        if (++view.passes >= PASSES) {
          say('broken', over);
          end(true, false, over);
        } else {
          passFrom = over + 0.25;
          newGreen();
        }
      } else {
        if (view.act === 'opening') {
          lightCores(now);
          for (const c of pool) if (c.live && now >= c.dies) c.live = false;
        }
        if (now < ends) return;
        next(ends);
      }
    }
  }
  function next(at: number): void {
    switch (view.act) {
      case 'enter': return play(at);
      case 'stagger':
      case 'laugh': return openUp(at);
      case 'opening': return go('recover', at, RECOVER);
      case 'recover':
        view.round++;
        return play(at);
      case 'rest':
        view.phase = (view.phase + 1) as Phase;
        view.round = 0;
        plan = deck.stages[stage - 1]![view.phase]!;
        last = -1;
        beatFrom = at;
        return play(at);
      default:
    }
  }

  function refresh(): void {
    const { time } = view;
    view.since = Math.max(0, time - began);
    view.left = ends === Infinity ? 0 : Math.max(0, ends - time);
    view.opening = plan.opening;
    view.veil = view.act === 'rest' || view.act === 'finish' || view.done ? null : plan.veil;
    view.beat = plan.beat;
    view.beatAt = plan.beat ? ((((time - beatFrom) / plan.beat) % 1) + 1) % 1 : 0;
    view.held = touch;
    view.tell = null;
    view.move = null;
    if (view.act === 'string' && string) {
      const t = time - began;
      const n = Math.floor((t - 0.1) / string.tellEvery);
      if (t >= 0.1 && n < string.tell.length) view.tell = string.tell[n]!;
      const { move } = shown;
      const left = move.at - t;
      if (left <= move.windup) {
        view.move = shown;
        shown.left = left;
        shown.p = windupAt(move, left);
        shown.real = move.sign !== 'feint' && (move.sign !== 'delay' || left <= 0.26);
        shown.beam = move.beam ? Math.min(1, Math.max(0, -left / move.beam)) : 0;
        if (move.order) {
          const at = (move.windup - left) / (slower ? SLOWER : 1);
          shown.blink = blinkAt(move.order, at);
          shown.answer = at >= move.order.length * BLINK;
        }
      }
    }
    cores.length = 0;
    for (const c of pool) {
      if (!c.live) continue;
      if (plan.opening === 'orbit') {
        // Lit exactly while it passes in front.
        orbitAt(0, time - c.born, paw);
        c.x = paw.x;
        c.y = paw.y;
      }
      c.age = time - c.born;
      c.left = c.dies - time;
      cores.push(c);
    }
    view.dial = view.act === 'opening' && plan.opening === 'dial' ? dialAt(time - began) : 0;
    view.needle = view.act === 'finish' && time >= passFrom ? Math.min(ARC, ((time - passFrom) / passTime) * ARC) : null;
  }

  /** The moment the player acted, no earlier than a slow display explains. */
  const moment = (at: number): number => Math.min(view.time, Math.max(view.time - MAX_TAP_LATE, at));
  /** The blow in play, if its sign was out at that moment and it still waits for an answer. */
  function facing(at: number): Move | null {
    if (view.act !== 'string' || shown.answered || spoiled) return null;
    const { move } = shown;
    return at >= landsAt() - move.windup ? move : null;
  }

  function tapSeal(eye: number, move: Move, at: number): DuelWord | null {
    const begin = landsAt() - move.windup;
    const pace = slower ? SLOWER : 1;
    const answerFrom = begin + move.order!.length * BLINK * pace;
    if (at < answerFrom - 0.05) return say('soon', at, { verb: 'strike', limb: 'body' });
    const taps = tapsOf(move.order!, move.lie);
    if (eye !== taps[shown.tapped]) return wrong('wrong order', at);
    if (++shown.tapped < taps.length) return say('step', at, { verb: 'strike', limb: 'body' });
    return right(at - answerFrom <= answerTime(taps.length, stage) * pace * 0.5, at);
  }

  const act = (go: (at: number) => DuelWord | null) => (at: number): DuelWord | null => {
    if (view.done) return null;
    const word = go(moment(at));
    refresh();
    return word;
  };

  return {
    view: () => view,
    update(dt) {
      if (view.done || !(dt > 0)) return;
      view.time += Math.min(MAX_STEP, dt);
      run(view.time);
      refresh();
    },
    press: (when, target) => act((at) => {
      touch = true;
      touched = at;
      if (view.act === 'opening') return strike(at, target);
      if (view.act === 'finish') {
        if (!passOver) passHeld = true;
        return null;
      }
      const move = facing(at);
      if (!move) return null;
      const off = at - landsAt();
      if (move.order) return target === undefined || target < 0 ? null : tapSeal(target, move, at);
      if (move.verb === 'hold') {
        if (off <= GOOD) shown.held = true;
        return null;
      }
      if (move.verb === 'dodge') return null; // a swipe begins with a touch: judged as it lifts or moves
      const grade = judge(off);
      if (move.sign === 'feint') return grade === 'early' ? early(at, -off) : wrong('fooled', at);
      if (grade === 'early') return early(at, -off);
      return grade === 'late' ? null : right(grade === 'perfect', at);
    })(when),
    release: (when) => act((at) => {
      const was = touch;
      touch = false;
      if (view.act === 'finish') {
        const word = letGo(at);
        passHeld = false;
        return word;
      }
      const move = facing(at);
      if (!move || !was) return null;
      if (move.verb === 'dodge') {
        // Only a tap made for this blow: the thumb may still be lifting from the one before.
        return touched >= landsAt() - move.windup + CARRY_OVER ? wrong('wrong verb', at) : null;
      }
      if (move.verb !== 'hold' || !shown.held) return null;
      shown.held = false;
      const off = at - (landsAt() + move.beam!);
      const grade = judge(off, LET_GO_GOOD, LET_GO_PERFECT);
      if (grade === 'perfect' || grade === 'good') return right(grade === 'perfect', at);
      if (at < landsAt() - SECOND_CHANCE) return early(at, landsAt() - at);
      return wrong('let go', at);
    })(when),
    swipe: (dir, when) => act((at) => {
      const finger = touch;
      const move = facing(at);
      if (!move) return null;
      if (move.order) return tapSeal(dir === 'left' ? 0 : dir === 'up' ? 1 : 2, move, at);
      if (move.verb === 'dodge') {
        if (at < landsAt() - move.windup + (finger && touched < landsAt() - move.windup ? CARRY_OVER : 0)) return null;
        touch = false; // the lift that follows is part of the swipe
        return dodges(move, dir) ? right(at >= landsAt() - DODGE_PERFECT, at) : wrong('wrong side', at);
      }
      // A finger already down has been judged; a thumb that wobbles on a beam is no mistake.
      if (finger || at < landsAt() - move.windup + CARRY_OVER) return null;
      return wrong('wrong verb', at);
    })(when),
  };
}
