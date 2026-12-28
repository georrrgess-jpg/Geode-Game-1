/**
 * The expedition pass over a save. The engine hands it every game event; it only ever hands prizes out
 * through `pay`, on a tap or when a season ends. No DOM and no timers.
 */
import type { GameEvent, Reward } from '../shared/types';
import {
  daysLeftOn, isBig, PASS_LEVELS, PASS_MAX_LEVEL, PASS_OPEN_LEVEL, PASS_XP_MAX, passRewards, QUEST_XP, questById, questsFor,
  seasonOf, XP, XP_PER_LEVEL,
} from './data';
import type { PassController, PassSave, PassSystem, QuestState } from './types';

/** A day dated further ahead than this was written by a wrong device clock. */
const CLOCK_SLACK_MS = 2 * 86_400_000;

export interface PassDeps {
  data(): PassSave;
  open(): boolean;
  /** Local YYYY-MM-DD, or '' when the clock is unreadable. */
  today(): string;
  has(system: PassSystem): boolean;
  emit(e: GameEvent): void;
  /** Give the prizes and announce them; `level` 0 is a finished season. Returns what was really paid. */
  pay(level: number, rewards: Reward[]): Reward[];
  save(): void;
  /** What a level pays, where that is not simply `passRewards`. */
  prizes?(season: number, level: number): readonly Reward[];
}

export interface PassModel extends PassController {
  /** Every game event passes through here once. */
  hear(e: GameEvent): void;
  /** A Deep Dig boss is down. */
  boss(): void;
  /** Turn the page when the day or the season has changed. */
  sync(): void;
}

/** Several prizes as one hand: one entry a kind. */
export function mergePrizes(list: readonly Reward[]): Reward[] {
  const by = new Map<string, Reward>();
  for (const r of list) {
    const seen = by.get(r.kind);
    if (seen) seen.amount += r.amount;
    else by.set(r.kind, { ...r });
  }
  return [...by.values()];
}

export function createPass(deps: PassDeps): PassModel {
  let paid: readonly Reward[] = [];
  const prizes = (level: number): readonly Reward[] => deps.prizes?.(deps.data().season, level) ?? passRewards(level);

  const levelNow = (): number => Math.min(PASS_MAX_LEVEL, Math.floor(deps.data().xp / XP_PER_LEVEL));

  function waitingLevels(): number[] {
    const { claimed } = deps.data();
    const out: number[] = [];
    for (let l = 1; l <= levelNow(); l++) if (!claimed.includes(l)) out.push(l);
    return out;
  }

  /** Claims are never made for a level that has not been reached, so counting is enough. */
  const waiting = (): number => (deps.open() ? Math.max(0, levelNow() - deps.data().claimed.length) : 0);

  function gain(xp: number): void {
    const s = deps.data();
    if (!deps.open() || s.xp >= PASS_XP_MAX) return;
    s.xp = Math.min(PASS_XP_MAX, s.xp + xp);
    deps.emit({ type: 'pass-xp', xp: s.xp, level: levelNow() });
    deps.save();
  }

  function push(i: number, n: number, best: boolean): void {
    const q = deps.data().daily[i]!;
    const def = questById(q.id);
    if (!def || q.claimed || !(n > 0)) return;
    q.progress = Math.min(def.target, best ? Math.max(q.progress, n) : q.progress + n);
    // the last step is worth keeping at once: its stamps wait to be collected
    if (q.progress >= def.target) deps.save();
  }

  const ready = (q: QuestState): boolean => !q.claimed && q.progress >= (questById(q.id)?.target ?? Infinity);

  function collect(id: string): number {
    const { daily } = deps.data();
    const i = daily.findIndex((q) => q.id === id);
    if (!deps.open() || i < 0 || !ready(daily[i]!)) return 0;
    daily[i]!.claimed = true;
    const stamps = QUEST_XP[i] ?? 0;
    gain(stamps);
    return stamps;
  }

  /** Nobody loses a finished task because the day ended first. */
  const collectAll = (): void => deps.data().daily.forEach((q) => void collect(q.id));

  function drawToday(day: string): void {
    const s = deps.data();
    const old = s.day !== '' && day <= s.day && Date.parse(s.day) - Date.parse(day) <= CLOCK_SLACK_MS;
    if (old && s.daily.length === QUEST_XP.length) return;
    collectAll();
    s.day = day;
    s.daily = questsFor(day, deps.has).map((q) => ({ id: q.id, progress: 0, claimed: false }));
  }

  function sync(): void {
    const day = deps.today();
    if (!day) return;
    const s = deps.data();
    const season = seasonOf(day);
    if (s.season >= 0 && season > s.season) {
      collectAll();
      const owed = mergePrizes(waitingLevels().flatMap(prizes));
      [s.season, s.xp, s.claimed] = [season, 0, []];
      if (owed.length) paid = deps.pay(0, owed);
      deps.save();
    }
    // a clock set back moves the calendar, never the player's progress
    s.season = season;
    if (deps.open()) drawToday(day);
  }

  function hear(e: GameEvent): void {
    if (e.type === 'reset') paid = [];
    if (e.type === 'reset' || e.type === 'level-up') sync();
    if (!deps.open()) return;
    const { daily } = deps.data();
    for (let i = 0; i < daily.length; i++) {
      const def = daily[i]!.claimed ? undefined : questById(daily[i]!.id);
      if (def) push(i, def.count(e), def.best === true);
    }
    if (e.type === 'goal-claimed') gain(XP.goal);
    else if (e.type === 'unlock-tier') gain(XP.place);
    else if (e.type === 'titan-result' && e.won && e.newMedal) gain(XP.titan);
  }

  return {
    hear,
    sync,
    waiting,
    collect,
    boss() {
      if (!deps.open()) return;
      deps.data().daily.forEach((q, i) => q.id === 'boss' && push(i, 1, false));
      gain(XP.boss);
    },
    claim(level) {
      const s = deps.data();
      if (!deps.open() || !Number.isInteger(level) || level < 1 || level > levelNow() || s.claimed.includes(level)) return null;
      s.claimed = [...s.claimed, level].sort((a, b) => a - b);
      return deps.pay(level, mergePrizes(prizes(level)));
    },
    claimAll() {
      const levels = deps.open() ? waitingLevels() : [];
      if (!levels.length) return null;
      const s = deps.data();
      s.claimed = [...s.claimed, ...levels].sort((a, b) => a - b);
      return deps.pay(levels[levels.length - 1]!, mergePrizes(levels.flatMap(prizes)));
    },
    seenPaid() {
      paid = [];
    },
    view() {
      const s = deps.data();
      const level = levelNow();
      const got = new Set(s.claimed);
      const day = deps.today();
      let extra = 0;
      for (let l = PASS_LEVELS + 1; l <= level; l++) if (!got.has(l)) extra++;
      return {
        open: deps.open(),
        openAt: PASS_OPEN_LEVEL,
        season: Math.max(0, s.season),
        daysLeft: day ? daysLeftOn(day) : 0,
        xp: s.xp,
        level,
        into: level >= PASS_MAX_LEVEL ? XP_PER_LEVEL : s.xp - level * XP_PER_LEVEL,
        per: XP_PER_LEVEL,
        levels: Array.from({ length: PASS_LEVELS }, (_, i) => {
          const l = i + 1;
          return {
            level: l, rewards: passRewards(l), big: isBig(l),
            state: got.has(l) ? 'claimed' as const : l <= level ? 'ready' as const : 'ahead' as const,
          };
        }),
        extra,
        quests: s.daily.flatMap((q, i) => {
          const def = questById(q.id);
          return def ? [{ id: q.id, title: def.title, progress: Math.min(q.progress, def.target), target: def.target, xp: QUEST_XP[i] ?? 0, ready: ready(q), done: q.claimed }] : [];
        }),
        paid,
      };
    },
  };
}
