/**
 * The one frame for everything that hands something over: rewards, finds, evolutions, chests, gifts.
 *
 *   kicker, title      top, as high as they need
 *   the picture        whatever is left
 *   lines, chips, buttons   bottom, always whole
 *
 * Only the picture gives way. When it would get less than 120 px, words go in a fixed order, the kicker first, and
 * the buttons never. So no reward can push its own button off the screen, whatever it says and however small the phone.
 */
import './kit';
import { el } from './dom';

export interface RewardChip {
  icon: string;
  /** Two or three words. */
  word: string;
}

export interface RewardOptions {
  /** What kind of moment this is: "New hammer". */
  kicker?: string;
  title: string;
  /** What stands on the stage. It gets the whole picture row. */
  picture?: Node;
  lines?: ReadonlyArray<string | Node>;
  /** At most three. A fourth is left out. */
  chips?: ReadonlyArray<RewardChip>;
  /** The first is the main one; a second should be `quiet`. */
  buttons?: ReadonlyArray<HTMLButtonElement>;
  cls?: string;
  testid?: string;
}

export interface RewardFrame {
  el: HTMLElement;
  picture: HTMLElement;
  head: HTMLElement;
  foot: HTMLElement;
  actions: HTMLElement;
  /** Look again whether everything fits: after putting something in or taking it out. */
  fit(): void;
  /** Fades it out and takes it away. */
  close(): Promise<void>;
}

/** The least the picture gets before words make room for it. */
const LEAST_PICTURE = 120;
/** What goes, in this order (kit.css). */
const GIVE_UP = ['no-kicker', 'is-small', 'is-tight', 'no-lines'] as const;
/** Longer titles start at the smaller size. */
const LONG_TITLE = 14;
const LEAVE_MS = 190;

export function rewardFrame(o: RewardOptions): RewardFrame {
  const node = el('div', `rf${o.cls ? ` ${o.cls}` : ''}`, '', o.testid);
  node.setAttribute('role', 'dialog');
  node.setAttribute('aria-modal', 'true');
  node.setAttribute('aria-label', o.kicker ? `${o.kicker}: ${o.title}` : o.title);
  node.tabIndex = -1;
  node.addEventListener('pointerdown', (ev) => ev.stopPropagation());

  const head = el('header', 'rf-head');
  if (o.kicker) {
    const kicker = el('p', 'rf-kicker');
    kicker.textContent = o.kicker;
    head.append(kicker);
  }
  const title = el('h2', `rf-title${o.title.length > LONG_TITLE ? ' is-long' : ''}`);
  title.textContent = o.title;
  head.append(title);

  const picture = el('div', 'rf-picture');
  if (o.picture) picture.append(o.picture);

  const foot = el('footer', 'rf-foot');
  for (const line of o.lines ?? []) {
    if (typeof line === 'string') {
      const p = el('p', 'rf-line');
      p.textContent = line;
      foot.append(p);
    } else foot.append(line);
  }
  if (o.chips?.length) {
    const row = el('div', 'rf-chips');
    for (const c of o.chips.slice(0, 3)) {
      const chip = el('span', 'rf-chip', `<i>${c.icon}</i><b></b>`);
      chip.querySelector('b')!.textContent = c.word;
      row.append(chip);
    }
    foot.append(row);
  }
  const actions = el('div', 'rf-actions');
  actions.append(...(o.buttons ?? []));
  foot.append(actions);
  node.append(head, picture, foot);

  const fits = (): boolean => {
    const high = node.clientHeight;
    if (!high) return true;
    // beside each other (a phone on its side) the words have the whole height, above each other they share it
    const beside = picture.offsetLeft + picture.offsetWidth <= foot.offsetLeft + 1;
    return head.offsetHeight + foot.offsetHeight + (beside ? 0 : LEAST_PICTURE) <= high;
  };
  const fit = (): void => {
    node.classList.remove(...GIVE_UP);
    for (const cls of GIVE_UP) {
      if (fits()) return;
      node.classList.add(cls);
    }
  };
  // told before the first paint, and again when the phone is turned
  const watch = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null;
  watch?.observe(node);

  let leaving: Promise<void> | null = null;
  return {
    el: node,
    picture,
    head,
    foot,
    actions,
    fit,
    close() {
      leaving ??= new Promise((done) => {
        node.removeAttribute('data-testid');
        node.querySelectorAll('[data-testid]').forEach((n) => n.removeAttribute('data-testid'));
        node.classList.add('leaving');
        window.setTimeout(() => {
          watch?.disconnect();
          node.remove();
          done();
        }, LEAVE_MS);
      });
      return leaving;
    },
  };
}
