/** Skill names and plain-language effects (docs/DESIGN_V4.md). The numbers live in src/game/balance.ts. */
import * as B from '../game/balance';
import type { SkillBranch, SkillId } from '../shared/types';

export interface SkillDef {
  id: SkillId;
  name: string;
  branch: SkillBranch;
  row: number; // 0..2
  max: number;
  /** What the skill does at this rank, in one line. */
  effect: (rank: number) => string;
  /** The same for the Skills card: one line on what it does (at the rank being bought), and the number that grows. */
  verb: (rank: number) => string;
  amount: (rank: number) => number;
  show: (amount: number) => string;
}

export const SKILL_BRANCHES: Array<{ id: SkillBranch; name: string; blurb: string }> = [
  { id: 'strike', name: 'Strike', blurb: 'Aim better and hit harder' },
  { id: 'fortune', name: 'Fortune', blurb: 'Better finds and more treasure' },
  { id: 'workshop', name: 'Workshop', blurb: 'Learn faster, burn longer' },
];

const pct = (x: number): number => Math.round(x * 100);
const one = (x: number): string => String(Math.round(x * 10) / 10);
const plus = (x: number): string => `+${pct(x)}%`;

type Lines = Pick<SkillDef, 'effect' | 'amount' | 'show'> & { verb: string | SkillDef['verb'] };
const def = (id: SkillId, name: string, branch: SkillBranch, row: number, { verb, ...rest }: Lines): SkillDef => ({
  id, name, branch, row, max: B.SKILL_MAX[id], ...rest, verb: typeof verb === 'string' ? () => verb : verb,
});
/** A skill whose number is a share: so much more of something with every rank. */
const share = (step: number, verb: string, effect: (more: number) => string): Lines => ({
  verb, effect: (r) => effect(pct(step * r)), amount: (r) => step * r, show: plus,
});
/** The streak from which this rank of Combo Master pays (streakMult in balance.ts). */
const comboFrom = (r: number): number => 8 + 2 * r;
/** What a streak of 10 to 14 pays with it, in the same x1.7 the game shouts at the tenth hit. */
const comboPay = (r: number): number => B.streakMult(comboFrom(1)) + B.COMBO_STEP * r;
const times = (x: number): string => `x${Math.round(x * 100) / 100}`;

export const SKILLS: SkillDef[] = [
  def('steady', 'Steady Hand', 'strike', 0, share(B.STEADY_STEP, 'Makes the Perfect zone wider', (n) => `Perfect zone ${n}% wider`)),
  def('heavy', 'Heavy Blow', 'strike', 1, share(B.HEAVY_STEP, 'Perfect and Jackpot pay more', (n) => `Perfect and Jackpot pay ${n}% more`)),
  def('combo', 'Combo Master', 'strike', 2, {
    verb: (r) => `Streak pay from ${comboFrom(r)} in a row`,
    effect: (r) => `Streaks pay ${times(comboPay(r))} from ${comboFrom(Math.max(1, r))} in a row`,
    amount: comboPay,
    show: times,
  }),
  def('keen', 'Keen Eye', 'fortune', 0, share(B.KEEN_STEP, 'Finds golden geodes more often', (n) => `Golden geodes ${n}% more often`)),
  def('appraiser', 'Appraiser', 'fortune', 1,
    share(B.APPRAISER_STEP, 'Crystals you already have pay more', (n) => `Crystals you already have pay ${n}% more`)),
  def('hunter', 'Treasure Hunter', 'fortune', 2, {
    verb: 'Fills a chest with fewer rocks',
    effect: (r) => `A chest every ${B.chestNeed(r)} cracks`,
    amount: (r) => B.chestNeed(r),
    show: (n) => `${Math.round(n)} rocks`,
  }),
  def('scholar', 'Scholar', 'workshop', 0, share(B.SCHOLAR_STEP, 'Every crack gives more XP', (n) => `${n}% more XP from every crack`)),
  def('fever', 'Fever Heart', 'workshop', 1, {
    verb: 'Keeps Gold Fever burning longer',
    effect: (r) => `Gold Fever lasts ${one(B.feverDuration(r))} seconds`,
    amount: (r) => B.feverDuration(r),
    show: (n) => `${one(n)} s`,
  }),
  def('trainer', 'Buddy Trainer', 'workshop', 2, share(B.TRAINER_STEP, 'Buddies chip faster', (n) => `Buddies chip ${n}% faster`)),
];

export const getSkill = (id: SkillId): SkillDef => SKILLS.find((s) => s.id === id)!;
