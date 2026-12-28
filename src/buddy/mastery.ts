/**
 * Mastery: a buddy grows with every rock opened while it is the lead. The perk of the lead is the only one
 * that counts. Budget: no perk is worth more than about 4 % of income, or place 8 opens too early.
 */
import { getBuddy, isBuddyId, PERK_UNIT, type BuddyId, type PerkKind } from './roster';
import type { BuddiesSave } from './save';

export type MasteryStep = 0 | 1 | 2 | 3 | 4 | 5;

/** Rocks opened with the buddy as lead. */
export const MASTERY_AT = [100, 400, 1_000, 2_200, 4_500] as const;
/** What each step gives, in order. */
export const MASTERY_GIFTS = ['perk', 'trick', 'outfit', 'fullPerk', 'aura'] as const;
/** A buddy with its perk at full strength can lend it to atlas. */
export const LEND_STEP = 4;

export function masteryStep(rocks: number): MasteryStep {
  let step = 0;
  while (step < MASTERY_AT.length && rocks >= MASTERY_AT[step]!) step++;
  return step as MasteryStep;
}

export const perkShare = (step: number): number => (step >= 4 ? 1 : step >= 1 ? 0.6 : 0);

/** For the bar: rocks so far and the total the next step asks for, null when mastered. */
export function masteryProgress(rocks: number): { step: MasteryStep; have: number; next: number | null; ratio: number } {
  const step = masteryStep(rocks);
  if (step === 5) return { step, have: rocks, next: null, ratio: 1 };
  const from = step === 0 ? 0 : MASTERY_AT[step - 1]!;
  const next = MASTERY_AT[step]!;
  return { step, have: rocks, next, ratio: (rocks - from) / (next - from) };
}

export const stepOf = (save: BuddiesSave, id: BuddyId): MasteryStep => masteryStep(save.owned[id]?.rocks ?? 0);

/** Adds mastery to an owned buddy. Returns the step it reached by it, or null when none was new. */
export function addMastery(save: BuddiesSave, id: BuddyId, rocks: number): MasteryStep | null {
  const mine = save.owned[id];
  if (!mine) return null;
  const before = masteryStep(mine.rocks);
  mine.rocks += rocks;
  const after = masteryStep(mine.rocks);
  return after > before ? after : null;
}

/** The player opened a rock. Returns the step the lead reached with it, or null. */
export const leadRock = (save: BuddiesSave): MasteryStep | null => (save.lead ? addMastery(save, save.lead, 1) : null);

/** A perk at some strength, in the unit of its kind (PERK_UNIT); 0 = not there yet. */
export function perkAmount(kind: PerkKind, full: number, share: number): number {
  if (share <= 0) return 0;
  return PERK_UNIT[kind] === 'every' ? Math.round(full / share) : full * share;
}

/**
 * For 'whole' perks: whether turn number `count` (0, 1, 2 ...) gets the thing. At 0.6 it is three turns in
 * five, evenly spread; at 1 it is every turn. No dice, so a reload changes nothing.
 */
export const wholePerk = (amount: number, count: number): number =>
  Math.floor((count + 1) * amount + 1e-9) - Math.floor(count * amount + 1e-9);

export interface ActivePerk { kind: PerkKind; amount: number; from: BuddyId }

/** Whose perk atlas wears: the chosen buddy, else the one with the most rocks among those who can lend. */
export function lender(save: BuddiesSave): BuddyId | null {
  const can = (id: BuddyId): boolean => PERK_UNIT[getBuddy(id).perk.kind] !== 'borrow' && stepOf(save, id) >= LEND_STEP;
  if (save.wears && can(save.wears)) return save.wears;
  let best: BuddyId | null = null;
  for (const id in save.owned) {
    if (isBuddyId(id) && can(id) && (!best || save.owned[id]!.rocks > save.owned[best]!.rocks)) best = id;
  }
  return best;
}

/** The one perk at work, or null. Ask again when the lead, its step or `wears` changes, not every frame. */
export function activePerk(save: BuddiesSave): ActivePerk | null {
  if (!save.lead) return null;
  const share = perkShare(stepOf(save, save.lead));
  const from = getBuddy(save.lead).perk.kind === 'borrow' ? lender(save) : save.lead;
  if (!from || share === 0) return null;
  const { kind, full } = getBuddy(from).perk;
  return { kind, amount: perkAmount(kind, full, share), from };
}

/** The number that goes with a perk's line, "+0.6%" or "every 20 rocks"; empty before step 1. */
export function perkText(kind: PerkKind, amount: number): string {
  if (amount <= 0) return '';
  switch (PERK_UNIT[kind]) {
    case 'share': return kind === 'recut' ? `${Math.round(amount * 100)}% of the time` : `+${+(amount * 100).toFixed(1)}%`;
    case 'seconds': return `+${+amount.toFixed(2)}s`;
    case 'every': return `every ${amount} rocks`;
    case 'whole': return amount >= 1 ? 'every time' : `${Math.round(amount * 5)} times in 5`;
    case 'borrow': return '';
  }
}
