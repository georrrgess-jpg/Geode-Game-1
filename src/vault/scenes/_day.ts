/** The day a Primordial was found, the Vault's button on the bench carries a vein of fire. */
const KEY = 'geode-first-light';

const midnight = (): number => new Date().setHours(24, 0, 0, 0);

/** When the vein goes out, in ms. Kept on this device only: it is a decoration, not a thing owned. */
let until = 0;
try {
  const kept = Number(localStorage.getItem(KEY));
  // a clock that was set back must not leave it burning for weeks
  if (kept <= midnight()) until = kept;
} catch {
  // no storage: the vein lasts until the page closes
}

export function setPrimordialDay(): void {
  until = midnight();
  try {
    localStorage.setItem(KEY, String(until));
  } catch {
    // as above
  }
}

export const primordialDay = (): boolean => Date.now() < until;

/** The vein for a round button: laid over its face, it takes no taps. */
export function dayVein(): HTMLElement {
  const node = document.createElement('i');
  node.setAttribute('aria-hidden', 'true');
  node.style.cssText = 'position:absolute;inset:0;pointer-events:none;border-radius:inherit;overflow:hidden';
  const crack = 'M6 58 L15 47 L13 38 L24 31 L27 20 L38 15 L43 5 M24 31 L34 35 L45 30 L58 34 M15 47 L27 49 L34 58 M38 15 L49 18 L59 13';
  node.innerHTML = `<svg viewBox="0 0 64 64" width="100%" height="100%" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${crack}" stroke="#ff4a1c" stroke-opacity=".55" stroke-width="5"/><path d="${crack}" stroke="#2a0c04" stroke-width="3"/><path d="${crack}" stroke="#ffd36a" stroke-width="1.700"/></svg>`;
  return node;
}
