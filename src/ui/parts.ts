/**
 * The slow parts of a page, built a few at a time between frames. There is only ever one chain of slices: a page that
 * is closed half done keeps what is left, and carryOn() takes it up again, wherever the parts came from.
 */
export interface Parts {
  add(build: () => void): void;
  /** Go on in the next frame, if there is anything left and the chain does not run already. */
  carryOn(): void;
  /** Build everything that is left at once. */
  finish(): void;
  clear(): void;
}

export function createParts(
  /** The page is on screen. */
  live: () => boolean,
  /** Work between two frames, in ms. */
  budget: number,
  nextFrame: (fn: () => void) => void = (fn) => void requestAnimationFrame(fn),
): Parts {
  let left: Array<() => void> = [];
  let running = false;
  const slice = (): void => {
    running = false;
    if (!live() || !left.length) return;
    const until = performance.now() + budget;
    do left.shift()!();
    while (left.length && performance.now() < until);
    carryOn();
  };
  const carryOn = (): void => {
    if (running || !left.length) return;
    running = true;
    nextFrame(slice);
  };
  return {
    add: (build) => void left.push(build),
    carryOn,
    finish() {
      while (left.length) left.shift()!();
    },
    clear() {
      left = [];
    },
  };
}
