/** Forging: what gems are for once the shop is empty. Three steps for each special hammer. */
import { ALL_HAMMERS } from '../data/catalog';
import type { EquippedHammer, HammerId } from '../shared/types';

export type ForgeStep = 0 | 1 | 2 | 3;
export type ForgeSave = Partial<Record<HammerId, ForgeStep>>;
/** The part of the save these rules read and change. */
export interface ForgeState {
  gems: number;
  ownedHammers: readonly HammerId[];
  forge: ForgeSave;
}

/** Gems for steps I, II and III. */
export const FORGE_COST = [1_000, 2_500, 5_000] as const;
/** Added to all coins by each step, while that hammer is held. */
export const FORGE_BONUS = 0.01;
/** The level road pays this next to a forge step, and this when there is no step left. */
export const ROAD_STEP_GEMS = 100;
export const ROAD_DONE_GEMS = 500;

export const forgeStep = (state: Pick<ForgeState, 'forge'>, id: EquippedHammer): ForgeStep =>
  id === 'standard' ? 0 : (state.forge[id] ?? 0);

export const forgeBonus = (state: Pick<ForgeState, 'forge'>, held: EquippedHammer): number => FORGE_BONUS * forgeStep(state, held);

/** The next step of a hammer and its price; null at step III. */
export function nextForge(state: Pick<ForgeState, 'forge'>, id: HammerId): { step: 1 | 2 | 3; cost: number } | null {
  const step = forgeStep(state, id);
  return step === 3 ? null : { step: (step + 1) as 1 | 2 | 3, cost: FORGE_COST[step] };
}

/** Pays for the next step of an owned hammer. False, with nothing changed, when that is not possible. */
export function forgeHammer(state: ForgeState, id: HammerId): boolean {
  const next = nextForge(state, id);
  if (!next || !state.ownedHammers.includes(id) || state.gems < next.cost) return false;
  state.gems -= next.cost;
  state.forge[id] = next.step;
  return true;
}

/** Every special hammer owned and at its third step: gems have nothing left to buy here. */
export const allForged = (state: Pick<ForgeState, 'forge'>): boolean => ALL_HAMMERS.every(({ id }) => forgeStep(state, id) === 3);

/** What they buy from then on: double coins for a few rocks, a few times a day. */
export const GEM_BOOST = { cost: 250, rocks: 20, perDay: 3 } as const;
/** How many were bought, and on which local day. */
export interface GemBoostSave { day: string; n: number }
export const gemBoostsLeft = (save: GemBoostSave | undefined, day: string): number =>
  save && save.day === day ? Math.max(0, GEM_BOOST.perDay - save.n) : GEM_BOOST.perDay;
/** Undefined for a save that never bought one, so an older save stays as it is. */
export function sanitiseGemBoosts(raw: unknown): GemBoostSave | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const { day, n } = raw as Record<string, unknown>;
  if (typeof day !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(day) || typeof n !== 'number' || !(n >= 1)) return undefined;
  return { day, n: Math.min(GEM_BOOST.perDay, Math.floor(n)) };
}

/** What a hammer on the level road gives: the hammer, else its next forge step and gems, else gems. */
export function roadHammer(owned: boolean, step: ForgeStep): { hammer: boolean; step: ForgeStep; gems: number } {
  if (!owned) return { hammer: true, step, gems: 0 };
  if (step === 3) return { hammer: false, step, gems: ROAD_DONE_GEMS };
  return { hammer: false, step: (step + 1) as ForgeStep, gems: ROAD_STEP_GEMS };
}

/** Anything at all becomes a valid section; a save from before forging has none. */
export function sanitiseForge(raw: unknown): ForgeSave {
  const save: ForgeSave = {};
  if (typeof raw !== 'object' || raw === null) return save;
  for (const { id } of ALL_HAMMERS) {
    const v = (raw as Record<string, unknown>)[id];
    if (typeof v !== 'number' || !Number.isFinite(v)) continue;
    const step = Math.min(3, Math.floor(v));
    if (step >= 1) save[id] = step as ForgeStep;
  }
  return save;
}

export function mergeForge(a: ForgeSave, b: ForgeSave): ForgeSave {
  const save: ForgeSave = {};
  for (const { id } of ALL_HAMMERS) {
    const step = Math.max(a[id] ?? 0, b[id] ?? 0);
    if (step > 0) save[id] = step as ForgeStep;
  }
  return save;
}
