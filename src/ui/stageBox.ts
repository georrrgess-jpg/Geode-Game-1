/**
 * The size of the screen, its header and its dock, measured once and kept until one of them changes. Asking the page
 * for them inside a frame that has already written to it makes the browser lay everything out again on the spot.
 */
export interface StageBox {
  width: number;
  height: number;
  /** Height of the header. */
  top: number;
  /** Height of the dock. */
  bottom: number;
}

interface Kept {
  box: StageBox | null;
}

const kept = new WeakMap<HTMLElement, Kept>();

const same = (a: StageBox | null, b: StageBox | null): boolean =>
  !!a && !!b && a.width === b.width && a.height === b.height && a.top === b.top && a.bottom === b.bottom;

/** Null while the header or the dock is not there, or has no size yet. `fresh`: something has just changed, measure again. */
export function stageBox(root: HTMLElement, fresh = false): StageBox | null {
  let at = kept.get(root);
  if (at?.box && !fresh) return at.box;
  const header = root.querySelector<HTMLElement>('.topbar');
  const dock = root.querySelector<HTMLElement>('.dock');
  if (!header || !dock) return null;
  const read = (): StageBox | null => {
    const box = { width: root.clientWidth, height: root.clientHeight, top: header.offsetHeight, bottom: dock.offsetHeight };
    return box.width && box.height && box.top && box.bottom ? box : null;
  };
  // without the observer nothing would tell that it has changed
  if (typeof ResizeObserver !== 'function') return read();
  if (!at) {
    const mine: Kept = (at = { box: null });
    kept.set(root, mine);
    // the observer speaks when the page has just been laid out: reading costs nothing then
    const watch = new ResizeObserver(() => keep(mine, read()));
    for (const n of [root, header, dock]) watch.observe(n);
    window.addEventListener('resize', () => (mine.box = null), true);
  }
  return keep(at, read());
}

/** The same sizes stay the same object, so that whoever has worked something out from them can tell. */
function keep(at: Kept, now: StageBox | null): StageBox | null {
  if (!same(at.box, now)) at.box = now;
  return at.box;
}
