/**
 * What each Titan plays: five strings of blows for each phase of each stage, written as a drummer would.
 *
 *   L R B    a fist from the left, the right, both: Parry          l r   the same as a feint
 *   L~ R~    it stops for 0.3 s, then lands                        s     a skipping stone: Parry
 *   < >      the left or right half of the floor is hit: Dodge     [ ]   the same with the way out blocked: swipe up
 *   X        the whole floor shakes: Dodge any way                 H H+ H++   a beam of 1.2, 1.5, 1.8 s: Hold
 *   C3       a chunk that comes back three times: Parry            c     a coal: Parry          K   a catch: Hold
 *   i ii     an icicle that freezes in the air, then shoots; two hang there and come one after the other: Parry
 *   o021     eyes 0, 2, 1 blink: tap that order; `!` after an eye marks the lie
 *   ?<><     shown first, then done without a sign                 &LR   shown first, then done with its signs
 *   -        a rest of one beat
 */
import type { DuelPose } from './bodyTypes';
import type { TitanRank } from './types';
import { type Limb, type Move, type Side, SLOWER, STALL, type Verb, WINDUP_MIN, windupOf } from './verbs';

export type Point = readonly [x: number, y: number];
/** cores: taps where they light up. dial: one tap each time the notch is up. orbit: taps as they pass in front. beard: three taps each. */
export type OpeningKind = 'cores' | 'dial' | 'orbit' | 'beard';
/** Dark and sand hide the figure; the signs that stay are the screen's. */
export type Veil = 'dark' | 'sand';

export interface PhaseDeck {
  strings: readonly string[];
  opening: OpeningKind;
  /** Seconds the opening lasts before Perfect parries make it longer. */
  open: number;
  veil: Veil | null;
  /** Seconds of a beat every blow lands on; 0 = he keeps no time. */
  beat: number;
}
export interface TitanDeck {
  tier: number;
  /** One sentence for the card before the fight. */
  trick: string;
  /** Seconds between an answer and the next wind-up, by stage. */
  gap: readonly [number, number, number];
  /** By stage, then by phase. */
  stages: readonly (readonly PhaseDeck[])[];
}

const deal = (line: string): string[] => line.split('|').map((s) => s.trim());

interface Extra { opening?: OpeningKind; open?: number; veil?: Veil; beat?: number }
type Nine = readonly [string, string, string, string, string, string, string, string, string];
/** Nine lines, stage 1 first, three phases each; `extra` by "stage phase", or by phase for all stages. */
function deck(
  tier: number, trick: string, beat: number, gap: readonly [number, number, number], lines: Nine, extra: Record<string, Extra> = {},
): TitanDeck {
  const stages = [1, 2, 3].map((stage) => [1, 2, 3].map((phase): PhaseDeck => ({
    strings: deal(lines[(stage - 1) * 3 + phase - 1]!), opening: 'cores', open: 3, veil: null, beat,
    ...extra[`p${phase}`], ...extra[`${stage}${phase}`],
  })));
  return { tier, trick, gap, stages };
}

export const DECKS: readonly TitanDeck[] = [
  deck(1, 'Slow slaps, left and right. The frog croaks the beat before each one.', 0.5, [0.2, 0.2, 0.16], [
    'L - R - L | R - L R | L L - R | R - R L | L R - R L',
    's s s | L s s s | s s s R | R s s s | s s s L',
    'B L R | L R B | s s s B | R L B | B s s s',
    'L R l R L | R L R r L | L L r R R | l R L R L | R R L l R',
    's s s l R | L s s s r | R l s s s | s s s - L r L | l L s s s R',
    'B l R L R | L R B r L | s s s l B | B r L s s s | R L l B R',
    'L R L R r H | R R L l H | H L R L r L | L l R L H | R L r H B L',
    's s s L R H | H s s s r R | L s s s l H | s s s B H | R l H s s s',
    'H+ s s s | H s s s B | H++ s s s | B H s s s | H+ - s s s L',
  ]),
  deck(2, 'Pillars fall on one half of the floor. Swipe to the other.', 0.6, [0.2, 0.2, 0.16], [
    '< > < | > < > | < < > | > > < | < > > <',
    '< ] < | > [ > | [ > < | ] < > | < > [',
    '< > B < | > < B > | B < > | < < ] B | > > [ B',
    '< > l > < | > < r < > | < < l > > | > > r < < | < l > > <',
    '< ] r > [ | > [ l < ] | [ l > < > | ] r < > < | < > l [ >',
    'B < r > < | < > l ] B | > [ r B < | B > < l > | < < l > [',
    '< > < l H | > < r L > | H < r > < | < l R > < | > r > < L',
    '< ] r > L | > [ H l < | ] < l R [ | [ > r < H | L < ] l >',
    '?<>>< < > > < | ?><<> > < < > | ?<<>> < < > > | ?><>< > < > < | ?<><> < > < >',
  ]),
  deck(3, 'Her three eyes blink an order. Tap the seals in that order.', 0, [0.35, 0.25, 0.2], [
    'o02 L | o10 R | o21 L | o01 R | o20 L',
    'o12 R | o020 | o201 | o10 L | o121',
    'o021 | o102 | o210 L | o201 R | o120',
    'o021 l R | o102 r L | R o210 l | L r o120 | o201 L r',
    'o0212 l | o1021 r | o210 r L | o1202 l | o2010 r',
    'o0121 l L | o2102 r | R l o1201 | o2021 r R | o1210 l',
    'o0212 < l | o102 r > L | < o210 l R | o1202 r > | o201 l < R',
    'o0121 r > | > o2102 l | o1201 < r | o2021 l < | < o1020 r',
    'o02!101 L | o1!2021 R | o201!20 L | o0121!2 R | o210!12 L',
  ], { p2: { veil: 'sand' } }),
  deck(4, 'She sings, and every blow lands on the beat. Hold her long notes.', 2 / 3, [0.16, 0.16, 0.16], [
    'L R H | R L H | L H R | R H L | L - R H',
    'R L H | H L R | L R H | R H L | H R L',
    'B L H | L R B H | H B R | R L B H | B H L',
    'L R l L H | R L r R H | H l R L R | L r R H L | R H l L R',
    'R l L R H | H L r R L | L R H l R | r L R H L | H R l L R',
    'B L r R H | H l B L R | L R B r H | R H l B L | B r H L R',
    'L R < l H | H R r L > | > L H l L | R l H < L | L < R r H',
    'R L > r H | H < L l R | L H > r R | l R H L < | > H R r L',
    '&LRL-H L R L - H | &RRLH R R L H | &LLR-B L L R - B | &HRL H R L B | &BLRH B L R H',
  ], { p2: { veil: 'dark' }, '33': { beat: 0.5 } }),
  deck(5, 'His frosty breath: hold, and let go as his cheeks fall.', 0, [0.3, 0.25, 0.2], [
    'H L H | H H+ L | R H H+ | H+ R H | L H H',
    'H H+ R | H+ H L | R H+ H | L H H+ | H L H+',
    'H+ L H | H R H+ | R H+ H | B H H+ | H H+ B',
    'H i r H+ R | L H+ i l H | H r i H H+ | R H l i H+ | H+ i r L H',
    'H+ r H i R | L H i l H+ | H l L i H+ | H i r L H+ | i H+ l H H',
    'H l H+ i L | B H++ r H i | H r i H+ L | H+ i l R H | i H l R H+',
    'H < l ii H+ | i H+ > r H | < H ii H+ | H i r > H+ | > H++ l H',
    'H++ > r H | H < ii H+ | i H+ l < H | > H i H+ L | < H l H++',
    'H ii H+ | H+ > H | H++ < H | H > H++ | H+ < H+',
  ], { p2: { opening: 'beard' } }),
  deck(6, 'His fist stops, then hits. Watch the vent on his brow.', 0, [0.42, 0.22, 0.16], [
    'L~ R X | R~ L~ X | L X R~ | X L~ R | R L~ X',
    'c L~ X | c c X | X c R~ | R~ c X | L~ X c',
    'L~ c X | X R~ L~ | c R~ X L | R~ X c | L~ L~ X',
    'L~ R l X R~ | R~ L r L~ X | X L~ r R L | L r R~ X L~ | R L~ l X R',
    'c c l X L~ | c R~ r X c | X c c l R~ | L~ c r X c | R~ X c l c',
    'L~ L~ r X c | X R~ l c L~ | c c R~ r X | R~ l L~ X c | c X L~ r R~',
    'L~ R H l X R | H R~ L r L~ X | X L~ r R~ H | L R~ l H X L | R~ L~ r X H',
    'c c H l X R~ | H c R~ r X c | X c r c H L~ | L~ H c l X c | c R~ l X c H',
    'L R L R B | R L R L B | L L R R B | R R L L B | L R R L B',
  ], { '33': { open: 5 } }),
  deck(7, 'He bluffs. Only a blow with a lit crown gem is real.', 0, [0.42, 0.25, 0.18], [
    'l R L | R l L | L r R | r L l R | R l r L',
    'r L R | l R L | R r L | L l r R | l L r R',
    'l r R L | B l R | r B L | L r B | l R r B',
    'l R L r L | r r L R L | R l L l R | L r R L l R | l l R r L R',
    'r L l R L | R L r l R | l R r R L | L l l R L | r R L l L R',
    'l B r L R | r l B R L | B l R r L | R r L l B | l r R l B L',
    'l R H r L R | r L > l R L | H l r R L | R l L < r R | l r L R H L',
    'r L < l R L | l H R r L R | R r > l L R | L l r R H | r R l L < R',
    'l r R | r l L | l r B | r r L | l l R',
  ], { p2: { opening: 'dial', open: 3.4 }, '33': { opening: 'dial', open: 3.4 } }),
  deck(8, 'He throws pieces of himself. Knock them back until he drops one.', 0, [0.4, 0.22, 0.16], [
    'C2 < | C3 > | > C2 | < C3 | C2 > L',
    'C3 < | < C2 R | C2 X | X C3 | > C2 L',
    'C3 X | X C3 | C3 K | K C2 | < C3',
    'C3 l > R | C4 r < | < l C3 L | > C4 r | X C2 l C2',
    'C4 l X | X C3 r L | C2 l < C2 | > C3 r R | C3 X l R',
    'C3 l K L | K C3 r < | C4 r K | X C2 l K R | > l C3 K',
    'C4 l > H | H C3 r < | < C4 l R | C3 r H > | X C4 r L',
    'C4 X l H | < C3 r H | H C4 l > | C3 l < R L | > C4 r X',
    'C6 < K | C6 > K | C5 X K | C6 X K | C5 < K',
  ], { p2: { opening: 'orbit' } }),
];

export const deckFor = (tier: number): TitanDeck => DECKS.find((d) => d.tier === tier) ?? DECKS[0]!;

// ---------- The Sphinx: an order to tap back ----------
export const BLINK = 0.42;
/** Seconds to answer once the last eye has blinked. */
export const answerTime = (taps: number, stage: TitanRank): number => 0.7 + taps * [0.6, 0.52, 0.45][stage - 1]!;
/** What has to be tapped: every blink that was not a lie. */
export const tapsOf = (order: readonly number[], lie?: number): number[] => order.filter((_, i) => i !== lie);
/** Which blink shows `t` seconds after the first began; -1 between two and after the last. */
export function blinkAt(order: readonly number[], t: number): number {
  const i = Math.floor(t / BLINK);
  return t >= 0 && i < order.length && t - i * BLINK < BLINK * 0.72 ? i : -1;
}

// ---------- The Crowned Vault: a dial ----------
export const DIAL_TURN = 0.5;
export const DIAL_BAND = 0.18;
/** Degrees the notch stands from the top, 0 to 360, `t` seconds into the opening; it is up at every half second. */
export const dialAt = (t: number): number => (((t / DIAL_TURN) % 1) + 1) % 1 * 360;

// ---------- The Fallen Star: a rally, and paws that orbit ----------
export const RALLY_FASTER = 0.92;
/** Wind-ups of a rally: every throw 8 % quicker than the last, and never too quick to read. */
export const rallyWindups = (turns: number, first: number): number[] =>
  Array.from({ length: turns }, (_, i) => Math.max(WINDUP_MIN, first * RALLY_FASTER ** i));

export const ORBIT_TURN = 1.4;
/** Where a paw is: `x`, `y` in body widths from the feet, and whether it is on our side. Two paws, half a turn apart. */
export function orbitAt(paw: number, t: number, out: { x: number; y: number; front: boolean }): void {
  const a = (t / ORBIT_TURN + paw / 2) * Math.PI * 2;
  out.x = -Math.cos(a) * 0.46;
  out.y = -0.42 + Math.sin(a) * 0.1;
  out.front = Math.sin(a) > 0;
}

// ---------- Reading a line ----------
export interface DuelString {
  text: string;
  /** Sides or fists shown before the blows, one every `tellEvery` seconds. */
  tell: readonly string[];
  tellEvery: number;
  moves: readonly Move[];
  /** Seconds from its start until the last answer is judged. */
  length: number;
}

const LEAD = 0.35;
const LIMB: Record<string, Limb> = { L: 'L', R: 'R', B: 'both', l: 'L', r: 'R' };
const WIND: Record<string, DuelPose> = { L: 'windL', R: 'windR', both: 'both', mouth: 'breath', body: 'both', prop: 'breath' };
const HALF: Record<string, Side> = { '<': 'left', '[': 'left', '>': 'right', ']': 'right' };

/** The blows of one line, each with its moment. The same line always gives the same string. */
export function layString(text: string, stage: TitanRank, gap: number, beat = 0, slower = false): DuelString {
  const moves: Move[] = [];
  let tell: string[] = [];
  let hidden = false;
  let free = LEAD; // when the next wind-up may begin
  let stones = 0;
  let throws = 0;
  const tellEvery = beat || 0.42;
  const land = (verb: Verb, limb: Limb, more: Partial<Move> = {}, windup = windupOf(verb, stage, slower)): void => {
    let at = free + windup;
    if (beat > 0) at = Math.ceil(at / beat - 1e-6) * beat;
    moves.push({ verb, limb, at, windup, pose: WIND[limb]!, ...more });
    free = at + (more.beam ?? 0) + gap;
  };
  for (const word of text.split(' ')) {
    const head = word[0]!;
    if (head === '-') free += beat || 0.3;
    else if (head === '?' || head === '&') {
      tell = [...word.slice(1)];
      hidden = head === '?';
      free += tell.length * tellEvery + 0.3;
    } else if (head === 'C') {
      // the paw that throws takes turns, and so does the chunk
      const turns = Number(word.slice(1));
      rallyWindups(turns, windupOf('parry', stage, slower)).forEach((windup, i) => {
        const limb = throws++ % 2 ? 'R' : 'L';
        land('parry', limb, { prop: 'chunk', rally: [i, turns] }, windup);
      });
    } else if (head === 'i') {
      for (let i = 0; i < word.length; i++) land('parry', 'prop', { prop: 'icicle', pose: 'windR', ...(word.length > 1 ? { rally: [i, word.length] as const } : {}) });
    } else if (head === 'o') {
      const order = [...word.slice(1)].filter((c) => c !== '!').map(Number);
      const lie = word.indexOf('!');
      const taps = order.length - (lie > 0 ? 1 : 0);
      const windup = (order.length * BLINK + answerTime(taps, stage)) * (slower ? SLOWER : 1);
      land('strike', 'body', { order, pose: 'idleB', ...(lie > 0 ? { lie: lie - 2 } : {}) }, windup);
    } else if (head === 'H') land('hold', 'mouth', { beam: 1.2 + 0.3 * (word.length - 1) });
    else if (head === 'K') land('hold', 'mouth', { beam: 1.2, prop: 'chunk' });
    else if (head === 'X') land('dodge', 'both');
    else if (HALF[head]) {
      const side = HALF[head]!;
      const blocked = head === '[' || head === ']';
      land('dodge', side === 'left' ? 'L' : 'R', {
        side, prop: 'pillar', ...(blocked ? { blocked } : {}), ...(hidden ? { hidden } : {}),
      });
    } else if (head === 's') land('parry', 'prop', { prop: `stone${(stones++ % 4) + 1}`, pose: stones % 2 ? 'windL' : 'windR' });
    else if (head === 'c') land('parry', 'prop', { prop: 'coal', pose: 'breath' });
    else {
      const limb = LIMB[head]!;
      if (head === 'l' || head === 'r') land('parry', limb, { sign: 'feint' });
      else if (word[1] === '~') land('parry', limb, { sign: 'delay' }, windupOf('parry', stage, slower) + STALL);
      else land('parry', limb);
    }
  }
  const last = moves[moves.length - 1]!;
  return { text, tell, tellEvery, moves, length: last.at + (last.beam ?? 0) };
}

/** The line as a drummer would read it: one column for every tenth of a second. */
export function drumLine(s: DuelString): string {
  const row: string[] = Array.from({ length: Math.ceil(s.length * 10) + 1 }, () => '.');
  const words = s.text.split(' ').filter((w) => w !== '-' && !/^[?&]/.test(w));
  let w = 0;
  for (const m of s.moves) {
    const word = words[w]![0]!;
    if (!m.rally || m.rally[0] === m.rally[1] - 1) w++;
    const from = Math.round(m.at * 10);
    row[from] = word;
    for (let i = 1; i <= Math.round((m.beam ?? 0) * 10); i++) row[from + i] = '=';
    if (m.sign === 'delay') row[from - Math.round((STALL + 0.24) * 10)] = '~';
  }
  return row.join('');
}

// ---------- Where the gold cores light up ----------
/**
 * Hands, shoulders and belly of a figure nobody has built yet: body widths from its feet, up is negative.
 * A built body gives its own through coreSpots() in rig.ts.
 */
export const CORE_SPOTS: readonly Point[] = [
  [-0.44, -0.3], [0.44, -0.3], [-0.3, -0.66], [0.3, -0.66], [0, -0.42], [-0.2, -0.09], [0.2, -0.09],
];
export const CORE_GAP = 0.3;

/** `count` places for cores: never the same twice running, each at least CORE_GAP from the three before it. */
export function coreOrder(spots: readonly Point[], count: number, rand: () => number): number[] {
  const out: number[] = [];
  const far = (a: number, b: number): number => Math.hypot(spots[a]![0] - spots[b]![0], spots[a]![1] - spots[b]![1]);
  for (let i = 0; i < count; i++) {
    const near = out.slice(-3);
    const room = (a: number): number => near.reduce((least, b) => Math.min(least, far(a, b)), 9);
    const all = spots.map((_, a) => a);
    const good = all.filter((a) => room(a) >= CORE_GAP);
    out.push(good.length ? good[Math.floor(rand() * good.length)]! : all.sort((a, b) => room(b) - room(a))[0]!);
  }
  return out;
}
