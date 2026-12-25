/**
 * A tick in the hand. Android browsers have navigator.vibrate. iPhones do not, but recent iOS
 * versions give a light tick when a switch control changes, so a hidden one is flicked instead.
 * Where neither exists nothing happens.
 */
let label: HTMLLabelElement | null = null;

const canVibrate = (): boolean => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

/** Safari alone knows <input type="checkbox" switch>. */
const canSwitch = (): boolean => typeof HTMLInputElement !== 'undefined' && 'switch' in HTMLInputElement.prototype;

export const hapticsSupported = (): boolean => canVibrate() || canSwitch();

/** The click a tick makes on its own switch, which is nobody's tap. */
export const isTick = (e: Event): boolean => label !== null && e.target instanceof Node && label.contains(e.target);

function tick(): void {
  try {
    if (!label) {
      label = document.createElement('label');
      label.setAttribute('aria-hidden', 'true');
      label.style.display = 'none';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.tabIndex = -1;
      input.setAttribute('switch', '');
      label.appendChild(input);
      // In the head it takes no part in layout, focus or the game's own listeners.
      document.head.appendChild(label);
    }
    label.click();
  } catch {
    // Feel is optional.
  }
}

/** A switch has one strength: a pattern becomes one tick per pulse, at most three, well apart. */
export function vibrate(pattern: number | number[]): void {
  if (canVibrate()) {
    navigator.vibrate(pattern);
    return;
  }
  if (!canSwitch()) return;
  tick();
  if (typeof pattern === 'number') return;
  let at = 0;
  let last = 0;
  let count = 1;
  for (let i = 0; i + 2 < pattern.length && count < 3; i += 2) {
    at += pattern[i]! + pattern[i + 1]!;
    if (at - last < 70) continue;
    last = at;
    count++;
    setTimeout(tick, at);
  }
}

export function stopVibration(): void {
  if (canVibrate()) navigator.vibrate(0);
}
