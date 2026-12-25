import { MAX_TIER } from '../data/catalog';
import type { TitanRank, TitanSave } from './types';

/** How a rank of a Titan is written in `woken`. */
export const titanCode = (tier: number, rank: TitanRank): number => tier * 10 + rank;

const isCode = (v: unknown): v is number => {
  if (!Number.isInteger(v)) return false;
  const tier = Math.floor((v as number) / 10);
  const rank = (v as number) % 10;
  return tier >= 1 && tier <= MAX_TIER && rank >= 1 && rank <= 3;
};

const zeros = (): number[] => Array.from({ length: MAX_TIER }, () => 0);

export const defaultTitan = (): TitanSave => ({ medals: zeros(), best: zeros(), attempts: zeros(), woken: [] });

const whole = (v: unknown, max: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0;

/** Anything at all becomes a valid section; places added since the save was written start at nothing. */
export function sanitizeTitan(raw: unknown): TitanSave {
  const base = defaultTitan();
  if (typeof raw !== 'object' || raw === null) return base;
  const r = raw as Record<string, unknown>;
  const fill = (v: unknown, max: number): number[] => {
    const list = Array.isArray(v) ? (v as unknown[]) : [];
    return base.medals.map((_, i) => whole(list[i], max));
  };
  const woken = Array.isArray(r.woken) ? (r.woken as unknown[]) : [];
  return {
    medals: fill(r.medals, 3),
    best: fill(r.best, 1e9),
    attempts: fill(r.attempts, 1e9),
    woken: [...new Set(woken)].filter(isCode),
  };
}
