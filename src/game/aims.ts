/**
 * The long aim: once every place is open, the one thing that is nearest among all the game still holds. It is read
 * from the save, costs nothing and pays nothing of its own: whatever it points at has its own prize. No pictures here.
 */
import { MASTERY_AT, masteryStep } from '../buddy/mastery';
import { BUDDIES, getBuddy } from '../buddy/roster';
import { getCrystal, getTier, TIERS } from '../data/catalog';
import type { Rarity, SaveState } from '../shared/types';
import { RANKS as STAGES, TITANS, wakeAt } from '../titan/data';
import { toWake } from '../titan/save';
import { MARKS_ALL, marksWon } from '../titan/records';
import { ARTISAN_MAX, MASTERY_THRESHOLDS, xpForLevel } from './balance';
import { chapterOf } from './chapters';
import { hasRadiant, radiantOpen } from './radiant';
import { PAST_CHEST_EVERY, ROAD_STOPS } from './roadExtra';

export type AimKind = 'titan' | 'place' | 'crystals' | 'radiant' | 'buddy' | 'level' | 'record';
export interface Aim {
  /** The same for as long as it is the same aim. */
  id: string;
  kind: AimKind;
  text: string;
  have: number;
  need: number;
  /** About how many rocks are left. */
  rocks: number;
  /** Where it is reached, if that is one place, and what waits there for somebody who is elsewhere. */
  place?: number;
  there?: string;
  buddy?: string;
}

/** Rocks to a Titan's fight that has been lost before, or was never tried. */
const FIGHT_ROCKS = 15;
const LOSS_ROCKS = 15;
/** What an ordinary rock brings an average player: experience, and the wait for one more find of a rarity. */
const ROCK_XP = 8;
const FIND_ROCKS: Readonly<Record<Rarity, number>> = { COMMON: 10, RARE: 25, EPIC: 70, MYTHIC: 260 };
/** For one more Radiant of a row: sure after 200 dry rocks, and repeats start that count again. */
const RADIANT_ROCKS = 230;
/** Gold watches are for the long run: anything nearer goes first. */
const RECORD_ROCKS = 700;
/** Another place asks for a journey, and another buddy for a change at the bench. */
const JOURNEY_ROCKS = 60;
/** An aim of luck that has taken this many times its rocks rests until something else has been reached. */
const PATIENCE = 1.3;
/** The same kind of aim twice in a row is less of a change. */
const SAME_KIND = 1.8;
const STEP_WORDS = ['first perk', 'trick', 'outfit', 'full perk', 'aura'] as const;

const short = (name: string): string => name.replace(/^The /, '');
const firstName = (name: string): string => name.split(/,? the /)[0]!;

/** Everything still open. Nothing in it is ever paid twice, so the list gets shorter for good. */
export function aims(s: SaveState): Aim[] {
  const out: Aim[] = [];
  const add = (a: Aim): void => { if (a.have < a.need) out.push(a); };

  for (const { tier: place, place: name, crystalIds } of TIERS) {
    if (place > s.unlockedTier) continue;
    const cracks = s.tierCracks[place - 1] ?? 0;
    const titan = TITANS.find((t) => t.tier === place);
    const medal = s.titan.medals[place - 1] ?? 0;
    const stage = STAGES[medal];
    if (titan && stage) {
      const wake = wakeAt(place)[medal]!;
      if (toWake(s.titan, place, stage, cracks) > 0) {
        add({ id: `wake-${place}-${stage}`, kind: 'titan', place, text: `Wake ${short(titan.name)}, stage ${stage}`, there: 'wake its Titan', have: cracks, need: wake, rocks: wake - cracks });
      } else {
        const lost = s.titan.losses[(place - 1) * 3 + medal] ?? 0;
        add({ id: `beat-${place}-${stage}`, kind: 'titan', place, text: `Beat ${short(titan.name)}, stage ${stage}`, have: 0, need: 1, rocks: FIGHT_ROCKS + LOSS_ROCKS * lost });
      }
    }
    // the place's own work: the ticks of a place without a Titan, then its last star
    const last = MASTERY_THRESHOLDS[MASTERY_THRESHOLDS.length - 1]!;
    const work = chapterOf(s, place).ticks.find((t) => t.id.startsWith('cracks') && !t.done);
    const need = work?.need ?? last;
    if (!(titan && stage)) add({ id: `rocks-${place}-${need}`, kind: 'place', place, text: need === last ? `${name}, last star` : `${name} rocks`, there: need === last ? 'last star' : `${need} rocks`, have: cracks, need, rocks: need - cracks });

    const missing = crystalIds.filter((id) => !(s.discovered[id]! > 0));
    if (missing.length) {
      const rocks = Math.max(...missing.map((id) => FIND_ROCKS[getCrystal(id).rarity]));
      add({ id: `row-${place}`, kind: 'crystals', place, text: `${name} crystals`, there: `${missing.length} new ${missing.length === 1 ? 'crystal' : 'crystals'}`, have: 6 - missing.length, need: 6, rocks });
    } else if (radiantOpen(s)) {
      const have = crystalIds.filter((id) => hasRadiant(s, id)).length;
      add({ id: `radiant-${place}`, kind: 'radiant', place, text: `${name} Radiants`, there: 'Radiants', have, need: 6, rocks: (6 - have) * RADIANT_ROCKS });
    }
  }

  for (const b of BUDDIES) {
    const mine = s.buddies.owned[b.id];
    if (!mine) continue;
    const step = masteryStep(mine.rocks);
    if (step === 5) continue;
    const need = MASTERY_AT[step];
    const lead = s.buddies.lead === b.id;
    const name = firstName(getBuddy(b.id).name);
    add({
      id: `buddy-${b.id}-${step}`, kind: 'buddy', buddy: b.id, text: `${name}${lead ? "'s " : ' as lead, '}${STEP_WORDS[step]}`,
      have: mine.rocks, need, rocks: need - mine.rocks + (lead ? 0 : JOURNEY_ROCKS),
    });
  }

  const at = s.artisanLevel;
  const stop = ROAD_STOPS.find((r) => r.level > at);
  if (at < ARTISAN_MAX && stop) {
    let xp = -s.artisanXp;
    for (let l = at; l < stop.level; l++) xp += xpForLevel(l);
    add({ id: `level-${stop.level}`, kind: 'level', text: `Level ${stop.level}, ${stop.name.replace(/^Your own /, '').replace(/^(An?|Your) /, '')}`, have: at, need: stop.level, rocks: Math.ceil(xp / ROCK_XP) });
  } else if (at >= ARTISAN_MAX) {
    const need = (Math.floor(s.masteryStars / PAST_CHEST_EVERY) + 1) * PAST_CHEST_EVERY;
    const rocks = Math.ceil(((need - s.masteryStars) * xpForLevel(ARTISAN_MAX) - s.artisanXp) / ROCK_XP);
    add({ id: `stars-${need}`, kind: 'level', text: `Master level ${ARTISAN_MAX + need}, chest`, have: ARTISAN_MAX + s.masteryStars, need: ARTISAN_MAX + need, rocks });
  }

  if (s.titan.medals.some((m) => m >= 3)) {
    add({ id: 'gold', kind: 'record', text: 'Gold times', have: marksWon(s.titan.times, 3), need: MARKS_ALL, rocks: RECORD_ROCKS });
  }
  return out;
}

/** Rocks count only where they lie: from anywhere else the line says where to go first. */
export const awayText = (a: Aim, here: number): string | null =>
  (a.place && a.there && a.place !== here ? `Go to ${getTier(a.place).place}: ${a.there}` : null);

export const aimShare = (a: Aim): number => Math.min(1, Math.max(0, a.have / a.need));

/** The nearest one; what is done elsewhere counts as a little further off, and so does more of the same. `rests` is left out while there is another. */
export function nextAim(all: readonly Aim[], here: number, last: AimKind | null = null, rests = ''): Aim | null {
  const cost = (a: Aim): number =>
    (a.rocks + (a.place && a.place !== here ? JOURNEY_ROCKS : 0)) * (a.kind === last ? SAME_KIND : 1);
  let best: Aim | null = null;
  for (const a of all) if ((a.id !== rests || all.length === 1) && (!best || cost(a) < cost(best))) best = a;
  return best;
}

export interface AimKeeper {
  /** The aim to show. It stays until it is reached; `reached` is told once, with the look that finds it done. */
  look(s: SaveState): { aim: Aim | null; reached: Aim | null };
  reset(): void;
}

export function createAimKeeper(): AimKeeper {
  let now: Aim | null = null;
  let here = 0;
  let tiredAt = Infinity; // rocks ever opened, by which it should have been reached
  let rests = '';
  return {
    look(s) {
      const all = aims(s);
      const still = now && all.find((a) => a.id === now!.id);
      const reached = now && !still ? now : null;
      // whoever moves on has chosen something else to do: an aim of the place they left lets go
      const left = !!still?.place && here === still.place && s.selectedTier !== here;
      here = s.selectedTier;
      const tired = !!still && s.totalCracks > tiredAt;
      if (reached) rests = '';
      if (tired) rests = still.id;
      if (still && !left && !tired) now = still;
      else {
        now = nextAim(all, here, reached?.kind, rests);
        tiredAt = now ? s.totalCracks + 30 + now.rocks * PATIENCE : Infinity;
      }
      return { aim: now, reached };
    },
    reset() {
      now = null;
      here = 0;
      tiredAt = Infinity;
      rests = '';
    },
  };
}

/** Every so many rocks the bench has a word to say. It pays nothing. */
export const ROUND_ROCKS = 500;
const ROUND_LINES = [
  'The hammer remembers each', 'A row across the valley', 'The broom wants a raise', 'Some mountain feels lighter',
  'A fair little hill of shells', 'Your buddies counted twice', 'Enough for a garden path', 'The bench never creaked',
] as const;
/** The word for a round number passed since `before`; null for none. */
export function roundRocks(before: number, now: number): { title: string; text: string } | null {
  const n = Math.floor(now / ROUND_ROCKS);
  if (now <= before || n < 2 || n === Math.floor(before / ROUND_ROCKS)) return null;
  return { title: `${(n * ROUND_ROCKS).toLocaleString('en-US')} rocks!`, text: ROUND_LINES[(n - 2) % ROUND_LINES.length]! };
}
