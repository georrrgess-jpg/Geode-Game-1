/** "What now?": after a quiet spell the best next move is ringed and named. Takes no input. */
import type { Box } from './spotlight';

export interface Nudge {
  /**
   * `under` hangs the word from the target's foot, for targets with something vital above them.
   * A word that would then cover `clear` stands above the target instead.
   */
  show(target: Box, label: string, under?: boolean, clear?: Box | null): void;
  hide(): void;
}

export function createNudge(root: HTMLElement): Nudge {
  const el = document.createElement('div');
  el.className = 'tut-nudge';
  el.dataset.testid = 'nudge';
  const ring = document.createElement('i');
  const word = document.createElement('b');
  el.append(ring, word);
  let shown = '';
  // the shell's size is read when it changes, not every frame: reading it can force a relayout
  let W = root.clientWidth;
  let H = root.clientHeight;
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(() => {
      W = root.clientWidth;
      H = root.clientHeight;
    }).observe(root);
  }
  const hide = (): void => {
    el.remove();
    root.removeAttribute('data-nudge-under');
  };

  return {
    show(target, label, under = false, clear = null) {
      const news = root.hasAttribute('data-trait-up') || root.hasAttribute('data-toast');
      // a word hung from the goal bar takes the news band: a rock's name plate comes first
      if (under && news) return hide();
      root.toggleAttribute('data-nudge-under', under);
      if (!W || !H) {
        W = root.clientWidth;
        H = root.clientHeight;
      }
      const key = `${label}|${Math.round(target.x)},${Math.round(target.y)},${Math.round(target.w)}|${W}x${H}|${news}`;
      if (!el.isConnected) {
        root.appendChild(el);
        shown = '';
      }
      if (key === shown) return;
      shown = key;
      ring.style.left = `${target.x - 4}px`;
      ring.style.top = `${target.y - 4}px`;
      ring.style.width = `${target.w + 8}px`;
      ring.style.height = `${target.h + 8}px`;
      ring.style.borderRadius = `${target.r + 4}px`;
      word.textContent = label;
      // a badge up in the header has the wallet beside it, a dish on the stage the news band above it: the ring says it without a word
      word.hidden = !under && (target.y < 20 || (news && target.y < H / 2));
      if (word.hidden) return;
      const half = word.offsetWidth / 2;
      // where the header ends: a phone on its side has a low one
      const onStage = target.y >= (root.querySelector<HTMLElement>('.stage-layer')?.offsetTop || 90);
      // a dish on the stage is what the word speaks of: it stands beside it, at its middle
      const beside = !under && onStage && target.y < H / 2 && target.x < W / 4 && target.w < W / 4;
      const x = beside ? target.x + target.w + 10 + half : Math.min(W - half - 6, Math.max(half + 6, target.x + target.w / 2));
      // worn like a badge on the control's edge: low enough to stay off the meter above the dock
      let y = beside ? target.y + (target.h - word.offsetHeight) / 2 : !under && onStage ? target.y - 12 : target.y + target.h - 2;
      const covers = (): boolean => !!clear && x - half < clear.x + clear.w && x + half > clear.x &&
        y < clear.y + clear.h && y + word.offsetHeight > clear.y;
      // fully clear of both: the bob only ever lifts it further away
      if (covers()) y = target.y - word.offsetHeight - 6;
      // no room for it anywhere: the ring and the badge say it
      if (covers()) {
        word.hidden = true;
        return;
      }
      word.style.left = `${x}px`;
      word.style.top = `${Math.min(H - 34, y)}px`;
    },
    hide,
  };
}
