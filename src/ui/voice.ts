/**
 * The stage has one voice. Everything that says a line over the bench (the verdict of a strike, the name of a find, the
 * sell or re-cut offer, tips, toasts, news) says it through here, so two lines can never stand on top of each other.
 *
 * A more important line sends a lesser one away. Tips, toasts and news wait until the rock has lain still for a while.
 */
export type VoiceKind = 'verdict' | 'find' | 'offer' | 'tip' | 'toast' | 'news';

export interface VoiceLine {
  kind: VoiceKind;
  /** How long it stands. Infinity: until it is taken back. */
  seconds: number;
  show: () => void;
  /** Take it off the screen. `ms` is how fast: 120 when something more important needs the room. */
  hide: (ms: number) => void;
}

/** Most important first. */
const ORDER: readonly VoiceKind[] = ['verdict', 'find', 'offer', 'tip', 'toast', 'news'];
const rank = (k: VoiceKind): number => ORDER.indexOf(k);
/** From here on a line is only said over a quiet rock. */
const PATIENT = rank('tip');
/** Out of the way, in ms: hurried by a more important line, or because its time is up. */
const HURRIED = 120;
const LEAVE = 200;
/** The rock has to lie still this long before anything patient is said. */
const IDLE_MS = 600;
/** A patient line that was cut off with more than this left to stand comes back for the rest of its time. */
const UNREAD_MS = 800;

export interface Voice {
  /** Say a line now or as soon as it may be said. Returns the way to take it back. */
  say(v: VoiceLine): () => void;
  /** Is anything being said? */
  busy(): boolean;
  /** The rock is being struck, breaking or handing over its find: patient lines step aside and wait. */
  rockOpen(on: boolean): void;
  /** Something covers the bench, or an older part of the game is talking there: patient lines step aside. */
  hold(on: boolean): void;
  /** Forget everything (a new game). */
  clear(): void;
}

export function createVoice(): Voice {
  const queue: VoiceLine[] = [];
  let now: { line: VoiceLine; until: number } | null = null;
  let open = false;
  let held = false;
  let stillSince = -Infinity;
  /** The band is free again from then on. */
  let freeAt = -Infinity;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const clock = (): number => performance.now();
  const patient = (l: VoiceLine): boolean => rank(l.kind) >= PATIENT;

  const wake = (ms: number): void => {
    clearTimeout(timer);
    timer = Number.isFinite(ms) ? setTimeout(turn, Math.max(0, ms)) : undefined;
  };

  /** Take the present line off; a patient one that nobody could have read goes back to the front. */
  const leave = (ms: number, again: boolean): void => {
    if (!now) return;
    const { line, until } = now;
    now = null;
    const t = clock();
    if (again && patient(line) && until - t > UNREAD_MS) {
      // (the same object, so whoever said it can still take it back)
      line.seconds = (until - t) / 1000;
      queue.unshift(line);
    }
    freeAt = t + ms;
    line.hide(ms);
  };

  function turn(): void {
    const t = clock();
    if (now && t >= now.until) leave(LEAVE, false);
    if (now && patient(now.line) && (held || open)) leave(HURRIED, true);

    let best = -1;
    for (let i = 0; i < queue.length; i++) if (best < 0 || rank(queue[i]!.kind) < rank(queue[best]!.kind)) best = i;
    const next = queue[best];
    if (!next) return wake(now ? now.until - t : Infinity);
    if (now) {
      // the same kind waits its turn, a more important one does not
      if (rank(next.kind) >= rank(now.line.kind)) return wake(now.until - t);
      leave(HURRIED, true);
    }
    if (patient(next)) {
      // (letting go of the hold, or closing the rock, wakes the queue)
      if (held || open) return wake(Infinity);
      if (t - stillSince < IDLE_MS) return wake(stillSince + IDLE_MS - t);
    }
    if (t < freeAt) return wake(freeAt - t);
    queue.splice(queue.indexOf(next), 1);
    now = { line: next, until: t + next.seconds * 1000 };
    next.show();
    wake(now ? now.until - t : 0);
  }

  return {
    say(line) {
      queue.push(line);
      turn();
      return () => {
        const i = queue.indexOf(line);
        if (i >= 0) queue.splice(i, 1);
        if (now?.line === line) {
          leave(LEAVE, false);
          turn();
        }
      };
    },
    busy: () => now !== null,
    rockOpen(on) {
      if (on === open) return;
      open = on;
      if (!on) stillSince = clock();
      turn();
    },
    hold(on) {
      if (on === held) return;
      held = on;
      turn();
    },
    clear() {
      queue.length = 0;
      leave(0, false);
      wake(Infinity);
    },
  };
}

/** The bench's own. */
export const voice: Voice = createVoice();
