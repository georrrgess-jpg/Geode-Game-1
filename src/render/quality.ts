/**
 * Watches the frame pace and, on a device that cannot keep up, trades a little splendour and then a
 * little sharpness for a steady picture. Verdicts come from the middle one of thirty frames, so a
 * stumble is never taken for a slow phone, and two bad verdicts are enough: help arrives in about
 * three seconds. The step is remembered on the device, one step can be won back in a sitting.
 */
export interface Quality {
  /** The highest canvas pixel ratio worth drawing at. */
  readonly maxDpr: number;
  readonly lean: boolean;
  /** One frame's interval in ms. Leave out frames in which a menu was built or sound was set up. */
  sample(ms: number): void;
  /** Apply a pending step; call at a quiet moment. */
  settle(): void;
}

/** Fewer effects first: it frees more than a softer picture does, and is seen far less. */
const STEPS = [
  { dpr: 1.75, lean: false },
  { dpr: 1.75, lean: true },
  { dpr: 1.5, lean: true },
  { dpr: 1.25, lean: true },
] as const;
/** On a screen this dense anything under 1.5 looks out of focus beside the menus. */
const DENSE = 3;
/** Frames in one verdict. */
const WINDOW = 30;
/** Play that is never judged after the start (ms). */
const START_UP = 2_000;
/** Nor is the repaint after a step. */
const AFTER_STEP = 1_000;
/** A frame this long has visibly missed its turn. */
const LATE = 24;
/** Every second turn missed, evenly: a phone saving power, or one whose frames only just do not fit. */
const HALF_PACE = [30, 36] as const;
/** What fewer effects must win back there to be worth it (ms). */
const WORTH = 4;
/** Play this smooth for this long (ms) earns one step back. */
const CLIMB_AFTER = 20_000;
const SHARE_SMOOTH = 0.05;
/** Kept apart from the save: it belongs to the device, not to the player. */
const KEY = 'geode-crack-quality';

interface Memory {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function deviceMemory(): Memory | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null; // storage may be refused altogether
  }
}

export function createQuality(
  screenDpr = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1, memory: Memory | null = deviceMemory(),
): Quality {
  const last = screenDpr >= DENSE ? 2 : STEPS.length - 1;
  let step = 0;
  /** Fewer effects were tried at a steady half pace and did not help. */
  let halfTried = false;
  try {
    const kept = JSON.parse(memory?.getItem(KEY) ?? 'null') as { step?: unknown; half?: unknown } | null;
    if (kept && typeof kept.step === 'number' && kept.step >= 0) step = Math.min(last, Math.floor(kept.step));
    halfTried = kept?.half === true;
  } catch {
    // start at the best step
  }
  let due = step;
  /** The one step has been won back, or fewer effects have proved their worth and stay. */
  let climbed = halfTried && step === 1;
  /** Time still to pass unjudged. */
  let grace = START_UP;
  const frames = new Float64Array(WINDOW);
  let seen = 0;
  /** The last three verdicts were bad. */
  let bad = [false, false, false];
  let halves = 0;
  /** The pace before fewer effects were tried on a phone at half pace; 0 while nothing is on trial. */
  let trial = 0;
  let calmFor = 0;
  let calmFrames = 0;
  let calmLate = 0;

  const remember = (): void => {
    try {
      memory?.setItem(KEY, JSON.stringify({ step, half: halfTried }));
    } catch {
      // it is worked out again next time
    }
  };
  const forget = (): void => {
    seen = halves = calmFor = calmFrames = calmLate = 0;
    bad = [false, false, false];
  };

  const judge = (): void => {
    let steady = 0;
    for (const ms of frames) if (ms >= HALF_PACE[0] && ms <= HALF_PACE[1]) steady++;
    frames.sort();
    const median = (frames[WINDOW / 2 - 1]! + frames[WINDOW / 2]!) / 2;
    if (trial > 0) {
      climbed = median <= trial - WORTH;
      if (!climbed) due = step - 1;
      trial = 0;
      halfTried = true;
      remember();
      return;
    }
    const half = steady >= WINDOW * 0.8;
    halves = half ? halves + 1 : 0;
    const slow = !half && median > LATE;
    bad = [slow, bad[0]!, bad[1]!];
    if (slow) calmFor = calmFrames = calmLate = 0;
    if (bad.filter(Boolean).length >= 2 && step < last) due = step + 1;
    else if (halves >= 2 && step === 0 && !halfTried) {
      trial = median;
      due = 1;
    } else if (calmFor >= CLIMB_AFTER) {
      if (calmLate < calmFrames * SHARE_SMOOTH) {
        due = step - 1;
        climbed = true;
      } else calmFor = calmFrames = calmLate = 0;
    }
  };

  return {
    get maxDpr() {
      return STEPS[step]!.dpr;
    },
    get lean() {
      return STEPS[step]!.lean;
    },
    sample(ms) {
      // a long gap is a pause or a hidden tab, not a slow frame
      if (ms > 250 || due !== step) return;
      if (grace > 0) {
        grace -= ms;
        return;
      }
      if (step > 0 && !climbed && trial === 0) {
        calmFor += ms;
        calmFrames++;
        if (ms > LATE) calmLate++;
      }
      frames[seen++] = ms;
      if (seen < WINDOW) return;
      seen = 0;
      judge();
    },
    settle() {
      if (due === step) return;
      step = due;
      grace = AFTER_STEP;
      forget();
      remember();
    },
  };
}
