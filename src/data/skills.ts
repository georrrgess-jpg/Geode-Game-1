/** Skill names and plain-language effects (docs/DESIGN_V4.md). The numbers live in src/game/balance.ts. */
import * as B from '../game/balance';
import type { SkillBranch, SkillId } from '../shared/types';

export interface SkillDef {
  id: SkillId;
  name: string;
  branch: SkillBranch;
  row: number; // 0..2
  max: number;
  /** What the skill does at this rank; rank 0 reads as the unimproved game. */
  effect: (rank: number) => string;
}

export const SKILL_BRANCHES: Array<{ id: SkillBranch; name: string; blurb: string }> = [
  { id: 'strike', name: 'Strike', blurb: 'Aim better and hit harder' },
  { id: 'fortune', name: 'Fortune', blurb: 'Better finds and more treasure' },
  { id: 'workshop', name: 'Workshop', blurb: 'Learn faster, burn longer' },
];

const pct = (x: number): number => Math.round(x * 100);
const one = (x: number): string => String(Math.round(x * 10) / 10);

const def = (id: SkillId, name: string, branch: SkillBranch, row: number, effect: SkillDef['effect']): SkillDef => ({
  id, name, branch, row, max: B.SKILL_MAX[id], effect,
});

export const SKILLS: SkillDef[] = [
  def('steady', 'Steady Hand', 'strike', 0, (r) =>
    r ? `Perfect zone ${pct(B.STEADY_STEP * r)}% wider` : 'Perfect zone at its normal width'),
  def('heavy', 'Heavy Blow', 'strike', 1, (r) =>
    r ? `Perfect and Jackpot pay ${pct(B.HEAVY_STEP * r)}% more` : 'Perfect and Jackpot pay as normal'),
  def('combo', 'Combo Master', 'strike', 2, (r) =>
    r ? `+x${B.COMBO_STEP * r} coins from ${8 + 2 * r} in a row` : 'No extra coins for a streak'),
  def('keen', 'Keen Eye', 'fortune', 0, (r) =>
    r ? `Golden geodes ${pct(B.KEEN_STEP * r)}% more often` : 'Golden geodes at the normal rate'),
  def('appraiser', 'Appraiser', 'fortune', 1, (r) =>
    r ? `Crystals you already have pay ${pct(B.APPRAISER_STEP * r)}% more` : 'Repeat crystals pay as normal'),
  def('hunter', 'Treasure Hunter', 'fortune', 2, (r) => `A chest every ${B.chestNeed(r)} cracks`),
  def('scholar', 'Scholar', 'workshop', 0, (r) =>
    r ? `Levels fill ${pct(B.SCHOLAR_STEP * r)}% faster` : 'Levels fill at the normal pace'),
  def('fever', 'Fever Heart', 'workshop', 1, (r) => `Gold Fever lasts ${one(B.feverDuration(r))} seconds`),
  def('trainer', 'Buddy Trainer', 'workshop', 2, (r) =>
    r ? `Buddies chip ${pct(B.TRAINER_STEP * r)}% faster` : 'Buddies chip at their normal pace'),
];

export const getSkill = (id: SkillId): SkillDef => SKILLS.find((s) => s.id === id)!;
