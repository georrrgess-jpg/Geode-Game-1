/**
 * Watches the frame pace and, on a device that cannot keep up, trades a little splendour and then a
 * little sharpness for a steady picture. Two bad spells are needed before anything is given up, and
 * one step can be won back: a stumble is not a slow phone.
 */
export interface Quality {
  /** The highest canvas pixel ratio worth drawing at. */
  readonly maxDpr: number;
  readonly lean: boolean;
  /** One frame's interval in ms. */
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
/** About two seconds of play make one verdict: a single stumble of a second can never spoil two of them. */
const WINDOW = 120;
/** Play that is never judged after the start (ms): pictures decode and the room is painted. */
const START_UP = 10_000;
/** Nor is the repaint after a step. */
const AFTER_STEP = 1_500;
/** A frame this long has visibly missed its turn. */
const LATE = 24;
const SHARE_LATE = 0.25;
/** Play this smooth for this long (ms) earns one step back. */
const CLIMB_AFTER = 20_000;
const SHARE_SMOOTH = 0.05;

export function createQuality(screenDpr = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1): Quality {
  const last = screenDpr >= DENSE ? 2 : STEPS.length - 1;
  let step = 0;
  let due = 0;
  let climbed = false;
  /** Time still to pass unjudged. */
  let grace = START_UP;
  let seen = 0;
  let late = 0;
  /** Frames near 33 ms: a phone saving power holds 30 a second steadily, which is not a struggle. */
  let halved = 0;
  /** The last verdicts, newest first. */
  let bad: boolean[] = [];
  let calmFor = 0;
  let calmFrames = 0;
  let calmLate = 0;

  const forget = (): void => {
    seen = late = halved = calmFor = calmFrames = calmLate = 0;
    bad = [];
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
      seen++;
      if (ms > LATE) late++;
      if (ms > 30 && ms < 36) halved++;
      if (step > 0 && !climbed) {
        calmFor += ms;
        calmFrames++;
        if (ms > LATE) calmLate++;
      }
      if (seen < WINDOW) return;
      bad = [late > WINDOW * SHARE_LATE && halved < WINDOW * 0.8, ...bad].slice(0, 3);
      seen = late = halved = 0;
      if (bad[0]) calmFor = calmFrames = calmLate = 0;
      if (bad.filter(Boolean).length >= 2 && step < last) due = step + 1;
      else if (calmFor >= CLIMB_AFTER) {
        if (calmLate < calmFrames * SHARE_SMOOTH) due = step - 1;
        else calmFor = calmFrames = calmLate = 0;
      }
    },
    settle() {
      if (due === step) return;
      if (due < step) climbed = true;
      step = due;
      grace = AFTER_STEP;
      forget();
    },
  };
}
