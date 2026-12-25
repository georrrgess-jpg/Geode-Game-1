import { MAX_TIER } from '../data/catalog';
import type { TitanSave } from './types';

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
    woken: [...new Set(woken)].filter((t): t is number => Number.isInteger(t) && (t as number) >= 1 && (t as number) <= MAX_TIER),
  };
}
