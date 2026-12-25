import type { PassSave, QuestState } from './types';

export const defaultPass = (): PassSave => ({
  season: -1, xp: 0, claimed: [], day: '', daily: [], week: 0, weekly: [], retired: [],
});

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const NAME = /^[\w-]{1,40}$/;

const whole = (v: unknown, max: number, min = 0): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.floor(v))) : min;

const quests = (v: unknown): QuestState[] =>
  (Array.isArray(v) ? (v as unknown[]) : []).slice(0, 6).flatMap((q) => {
    const x = q as Partial<QuestState> | null;
    if (typeof x !== 'object' || x === null || typeof x.id !== 'string' || !NAME.test(x.id)) return [];
    return [{ id: x.id, progress: whole(x.progress, 1e9), claimed: x.claimed === true }];
  });

export function sanitizePass(raw: unknown): PassSave {
  if (typeof raw !== 'object' || raw === null) return defaultPass();
  const r = raw as Record<string, unknown>;
  const claimed = Array.isArray(r.claimed) ? (r.claimed as unknown[]) : [];
  const retired = Array.isArray(r.retired) ? (r.retired as unknown[]) : [];
  return {
    season: whole(r.season, 10_000, -1),
    xp: whole(r.xp, 1e9),
    claimed: [...new Set(claimed)].filter((l): l is number => Number.isInteger(l) && (l as number) >= 1 && (l as number) <= 200),
    day: typeof r.day === 'string' && DATE.test(r.day) ? r.day : '',
    daily: quests(r.daily),
    week: whole(r.week, 3),
    weekly: quests(r.weekly),
    retired: [...new Set(retired)].filter((s): s is string => typeof s === 'string' && NAME.test(s)).slice(0, 200),
  };
}
