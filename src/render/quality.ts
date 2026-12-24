/**
 * Watches the frame pace and, on a device that cannot keep up, trades a little sharpness for a
 * steady picture. It only ever steps down: flipping back and forth would hitch more than it helps.
 */
export interface Quality {
  /** The highest canvas pixel ratio worth drawing at. */
  readonly maxDpr: number;
  readonly lean: boolean;
  /** One frame's interval in ms. */
  sample(ms: number): void;
  /** Apply a pending step down; call at a quiet moment. */
  settle(): void;
}

const STEPS = [1.75, 1.5, 1.25] as const;
/** About a second of play: one laboured break is enough to show that a device is struggling. */
const WINDOW = 60;
/** Start-up work (decoding pictures, baking the room) is not judged. */
const WARM_UP = 90;
/** A frame this long has visibly missed its turn. */
const LATE = 24;
const SHARE_LATE = 0.25;

export function createQuality(): Quality {
  let step = 0;
  let due = 0;
  let seen = -WARM_UP;
  let late = 0;
  /** Frames near 33 ms: a phone saving power holds 30 a second steadily, which is not a struggle. */
  let halved = 0;

  return {
    get maxDpr() {
      return STEPS[step]!;
    },
    get lean() {
      return step > 0;
    },
    sample(ms) {
      // a long gap is a pause or a hidden tab, not a slow frame
      if (ms > 250 || due > step) return;
      if (++seen <= 0) return;
      if (ms > LATE) late++;
      if (ms > 30 && ms < 36) halved++;
      if (seen < WINDOW) return;
      if (late > WINDOW * SHARE_LATE && halved < WINDOW * 0.8 && step < STEPS.length - 1) due = step + 1;
      seen = 0;
      late = 0;
      halved = 0;
    },
    settle() {
      if (due <= step) return;
      step = due;
      seen = -WARM_UP;
    },
  };
}
