/**
 * The UI kit shared by every screen. Styles: kit.css (and the generic classes in styles.css).
 * Import what you need from here; importing also loads the CSS and the art.
 *
 * VERSION 8, use these on every new or rebuilt screen
 *   page({title, currency?, body, foot?, tabs?})  a full page: 56 px header, content, pinned foot
 *   button({kind, label, price?, note?})  kind: go (green, one per screen), claim (gold), later (slate), quiet (text)
 *   stateLine('In your hand')  a state. It never looks like a button
 *   meter(3, 10, 'keys')       8 px bar with "3 of 10 keys" under it. Nothing is ever filled inside a button
 *   rewardFrame(...)  in frame.ts: every pop-up that hands something over
 *   voice.say(...)    in voice.ts: every line said over the bench
 * Sheets of drawers.ts get their page for free: they fill `root`, and find it as ctx.page.
 * Text colour inside a page is dark ink unless a surface sets it: anything written straight on
 * the walnut must be cream (every helper here already is).
 *
 * HELPERS (all return elements; strings are HTML, so icons from icons.ts drop in)
 *   hero({icon, title, kicker?, text?, aside?, hue?})  banner at the top of a sheet
 *   panel(cls?, html?)      dark glass box.  cls: 'kit-framed' gold moulding, 'is-ivory', 'is-gold'
 *   card(cls?, html?)       raised ivory card. cls: 'is-dark' 'is-gold' 'is-ready' (pulses)
 *                           'is-selected' 'is-locked' 'is-rarity' (then set --rar)
 *   row(media, body, action?, cls?)  a card laid out icon | text | action
 *   medal(icon, 'sm'|'md'|'lg', cls?)  gold medallion. cls: 'is-lit' 'is-off'
 *   divider(text)           section title between gold rules and stones
 *   plaque(text)            small enamel title plate
 *   badge(html, tone?, cls?)  pill. tone: gold green violet red blue slate. cls: 'kit-flag' hangs
 *                           it on a card's top edge ('kit-flag is-right')
 *   bar(ratio, {tone?, label?, large?, notches?})  {node, set(ratio, label?)}. tone: gold xp violet
 *   tabs(items, active, pick)  segmented tab strip; items: {key, label, icon?, testid?, dot?}
 *   stat(icon, label, value, cls?)   put several in el('div', 'kit-stats')
 *   locked(title, hint, icon?) / empty(icon, title, text)
 *   action(html, tone, testid, onClick, cls?)  a material button (for old bodies)
 *
 * CLASSES for hand-built markup
 *   .btn + .btn-gold|green|violet|red|blue|slate|plate, .btn-big, .btn-sm, .can-buy (shine sweep)
 *   .kit-list (column, gap 12)  .kit-grid (--cols)  .kit-row > .kit-row-body > .kit-title, .kit-sub
 *   .ribbon  .meter  .dot  .section-title   (existing generics, restyled to match)
 *   Sheets that fill their height: add the .sheet-<kind> to the height list in kit.css, and use
 *   root.classList.add('is-split') with a .scroller[data-scroll] as before.
 *   .scroller is the one scrolling box. Cards draw their gold rim outside their box: give lists 4px side room (.kit-card has it).
 *   Materials for your own boxes, all in kit.css: --kit-enamel (a surface), --kit-trim (brass edge),
 *   --kit-img-wood (planks). A bar placed right after an is-split sheet's .scroller gets the 24px
 *   fade above it by itself; end the list with 30px of padding so its last row clears the fade.
 */
import './kit.css';
import { spriteUrl } from '../render/sprites';
import { formatNum } from '../shared/theme';
import { animate, button as press, el, setText } from './dom';
import { checkIcon, coinIcon, crossIcon, gemIcon, keyIcon, lockIcon, skillsIcon } from './icons';

const ART = ['frame', 'panel', 'medal', 'plaque', 'crest', 'gem', 'close', 'wood'];
if (typeof document !== 'undefined') {
  for (const name of ART) {
    const url = spriteUrl(`kit/${name}`);
    if (url) document.documentElement.style.setProperty(`--kit-img-${name}`, `url("${url}")`);
  }
}

export type Tone = 'gold' | 'green' | 'violet' | 'red' | 'blue' | 'slate';

const join = (...parts: Array<string | false | undefined>): string => parts.filter(Boolean).join(' ');

export function panel(cls = '', html = '', testid?: string): HTMLDivElement {
  return el('div', join('kit-panel', cls), html, testid);
}

export function card(cls = '', html = '', testid?: string): HTMLDivElement {
  return el('div', join('kit-card', cls), html, testid);
}

export function row(media: Node | string, body: Node | string, act?: Node | string, cls = ''): HTMLDivElement {
  const node = card(join('kit-row', cls));
  const mid = el('div', 'kit-row-body');
  mid.append(typeof body === 'string' ? el('div', '', body) : body);
  node.append(typeof media === 'string' ? el('span', '', media) : media, mid);
  if (act !== undefined) node.append(typeof act === 'string' ? el('span', '', act) : act);
  return node;
}

export function medal(icon: string, size: 'sm' | 'md' | 'lg' = 'md', cls = ''): HTMLSpanElement {
  return el('span', join('kit-medal', size !== 'md' && `is-${size}`, cls), icon);
}

export function hero(o: {
  icon: string;
  title: string;
  kicker?: string;
  text?: string;
  aside?: Node | string;
  hue?: string;
}): HTMLDivElement {
  const node = el('div', 'kit-hero');
  if (o.hue) node.style.setProperty('--hue', o.hue);
  const words = el(
    'div', 'kit-hero-text',
    `${o.kicker ? `<small>${o.kicker}</small>` : ''}<h3>${o.title}</h3>${o.text ? `<p>${o.text}</p>` : ''}`,
  );
  node.append(medal(o.icon), words);
  if (o.aside !== undefined) {
    const aside = el('div', 'kit-hero-aside');
    aside.append(o.aside);
    if (typeof o.aside === 'string') aside.innerHTML = o.aside;
    node.append(aside);
  }
  return node;
}

export function divider(text: string, cls = ''): HTMLHeadingElement {
  return el('h4', join('kit-divider', cls), `<i></i><span>${text}</span><i></i>`);
}

export function plaque(text: string, cls = ''): HTMLHeadingElement {
  return el('h4', join('kit-plaque', cls), text);
}

export function badge(html: string, tone: Tone = 'gold', cls = ''): HTMLSpanElement {
  return el('span', join('kit-badge', tone !== 'gold' && `is-${tone}`, cls), html);
}

export interface Bar {
  node: HTMLElement;
  set(ratio: number, label?: string): void;
}

export function bar(
  ratio: number,
  o: { tone?: 'gold' | 'xp' | 'violet'; label?: string; large?: boolean; notches?: number } = {},
): Bar {
  const node = el(
    'span',
    join('kit-bar', o.tone && `is-${o.tone}`, (o.large || o.label !== undefined) && 'is-lg', !!o.notches && 'is-notched'),
    '<i></i>',
  );
  node.setAttribute('role', 'progressbar');
  if (o.notches) node.style.setProperty('--n', String(o.notches));
  let text: HTMLElement | null = null;
  const set = (r: number, label?: string): void => {
    const p = Math.max(0, Math.min(1, r || 0));
    node.style.setProperty('--p', p.toFixed(4));
    node.classList.toggle('is-empty', p <= 0);
    node.setAttribute('aria-valuenow', String(Math.round(p * 100)));
    if (label !== undefined) {
      text ??= node.appendChild(el('em'));
      text.textContent = label;
    }
  };
  set(ratio, o.label);
  return { node, set };
}

export function tabs<K extends string>(
  items: ReadonlyArray<{ key: K; label: string; icon?: string; testid?: string; dot?: boolean }>,
  active: K,
  pick: (key: K) => void,
): HTMLDivElement {
  const node = el('div', 'kit-tabs');
  node.setAttribute('role', 'tablist');
  for (const it of items) {
    const on = it.key === active;
    const b = press(
      join('kit-tab', on && 'is-active'),
      `${it.icon ?? ''}<span>${it.label}</span>${it.dot ? '<i class="dot"></i>' : ''}`,
      it.testid,
      () => pick(it.key),
    );
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(on));
    node.append(b);
  }
  return node;
}

export function stat(icon: string, label: string, value: string, cls = ''): HTMLDivElement {
  return card(join('kit-stat', cls), `${icon}<span><small>${label}</small><b>${value}</b></span>`);
}

export function locked(title: string, hint: string, icon: string = lockIcon()): HTMLDivElement {
  const node = el('div', 'kit-locked', `<b>${title}</b><small>${hint}</small>`);
  node.prepend(medal(icon));
  return node;
}

export function empty(icon: string, title: string, text: string): HTMLDivElement {
  const node = el('div', 'kit-empty', `<b>${title}</b><small>${text}</small>`);
  node.prepend(medal(icon, 'lg'));
  return node;
}

export function action(
  html: string, tone: Tone | 'plate', testid: string | undefined, onClick: (ev: MouseEvent) => void, cls = '',
): HTMLButtonElement {
  return press(join('btn', `btn-${tone}`, cls), html, testid, onClick);
}

// ====================================================================== version 8: buttons, states, meters
export interface ButtonOptions {
  /** go: do it now, one per screen. claim: take what is already earned. later: not yet, says how far. quiet: text. */
  kind: 'go' | 'claim' | 'later' | 'quiet';
  /** Verb and object: "Buy Ember Maul". */
  label: string;
  /** The price after the label: an icon and a figure, as HTML. */
  price?: string;
  /** A second, small line: "300K short", or what the price buys. */
  note?: string;
  testid?: string;
  onClick?: (ev: MouseEvent) => void;
}

export function button(o: ButtonOptions): HTMLButtonElement {
  const b = press(
    `kb kb-${o.kind}`,
    `<span class="kb-line"><b></b>${o.price ? `<span class="kb-price">${o.price}</span>` : ''}</span>${o.note ? '<small></small>' : ''}`,
    o.testid,
    (ev) => o.onClick?.(ev),
  );
  b.querySelector('b')!.textContent = o.label;
  if (o.note) b.querySelector('small')!.textContent = o.note;
  return b;
}

/** A state in plain text with a tick: "In your hand". */
export function stateLine(text: string): HTMLElement {
  const node = el('p', 'kit-state', `${checkIcon()}<span></span>`);
  node.querySelector('span')!.textContent = text;
  return node;
}

export interface Meter {
  el: HTMLElement;
  set(have: number, need: number): void;
}

/** How far it is: an 8 px bar and, under it, "3 of 10 keys". `words` names what is counted. */
export function meter(have: number, need: number, words = ''): Meter {
  const node = el('div', 'kit-meter', '<span><i></i></span><small></small>');
  const track = node.firstElementChild as HTMLElement;
  const fill = track.firstElementChild as HTMLElement;
  const line = node.querySelector('small')!;
  track.setAttribute('role', 'progressbar');
  const set = (h: number, n: number): void => {
    const p = Math.max(0, Math.min(1, n > 0 ? h / n : 1));
    // slid in from the left inside its track, so its round end stays round
    fill.style.transform = `translateX(${(p * 100 - 100).toFixed(2)}%)`;
    track.setAttribute('aria-valuenow', String(Math.round(p * 100)));
    setText(line, `${formatNum(h)} of ${formatNum(n)}${words ? ` ${words}` : ''}`);
  };
  set(have, need);
  return { el: node, set };
}

// ====================================================================== version 8: the page
export type Currency = 'gems' | 'coins' | 'keys' | 'points';

export const CURRENCY_ICON: Record<Currency, () => string> = { gems: gemIcon, coins: coinIcon, keys: keyIcon, points: skillsIcon };

export interface PageTab {
  label: string;
  /** Something waits there. At most one tab at a time. */
  dot?: boolean;
  testid?: string;
}

export interface PageOptions {
  title: string;
  currency?: Currency;
  /** What the pill reads; asked again on every refresh. */
  amount?: () => string;
  /** The content, or the function that fills it. */
  body?: HTMLElement | ((root: HTMLElement) => void);
  /** Stays under the content: the one button of the page. */
  foot?: HTMLElement;
  tabs?: ReadonlyArray<PageTab | string>;
  /** The tab that is open first. */
  at?: number;
  onTab?: (i: number) => void;
  /** Upgrades only: a sheet from the bottom, at most 78 % high, with the same header. */
  sheet?: boolean;
  testid?: string;
  cls?: string;
  /** What the cross does. */
  onClose?: () => void;
}

export interface Page {
  el: HTMLElement;
  body: HTMLElement;
  foot: HTMLElement;
  /** Open tab i (and tell onTab); without a number, the one that is open. */
  tab(i?: number): number;
  /** Put the gold dot on tab i, or on none. */
  dot(i: number | null): void;
  /** From now on a refresh calls this in place of building the content again. */
  patch(fn: ((body: HTMLElement) => void) | null): void;
  /** Bring the pill, and the content if it can be patched, up to date. True when it was patched. */
  refresh(): boolean;
  /** HTML for the pill, for the few pages whose count is no currency. */
  pill(html: string): void;
  close(): void;
}

export function page(o: PageOptions): Page {
  const node = el('section', join('sheet', o.sheet ? 'is-bottom' : 'is-page', o.cls), '', o.testid);
  node.setAttribute('role', 'dialog');
  node.setAttribute('aria-modal', 'true');
  node.setAttribute('aria-label', o.title);
  node.tabIndex = -1;
  const head = el('header', 'sheet-head');
  const title = el('h2');
  title.textContent = o.title;
  const wallet = el('span', 'wallet');
  wallet.hidden = true;
  const x = press('close-btn', `<span>${crossIcon()}</span>`, 'drawer-close', () => api.close());
  x.setAttribute('aria-label', 'Close');
  head.append(title, wallet, x);
  node.append(head);

  let open = o.at ?? 0;
  let mark: HTMLElement | null = null;
  const tabs: HTMLButtonElement[] = [];
  if (o.tabs?.length) {
    const strip = el('div', 'page-tabs');
    strip.setAttribute('role', 'tablist');
    strip.style.setProperty('--n', String(o.tabs.length));
    mark = el('i', 'page-tabs-mark');
    o.tabs.forEach((t, i) => {
      const it = typeof t === 'string' ? { label: t } : t;
      const b = press('page-tab', '<span></span>', it.testid, () => api.tab(i));
      b.querySelector('span')!.textContent = it.label;
      b.setAttribute('role', 'tab');
      b.classList.toggle('has-gold', !!it.dot);
      tabs.push(b);
    });
    strip.append(...tabs, mark);
    node.append(strip);
  }

  const given = typeof o.body === 'object' ? o.body : null;
  const body = given ?? el('div', 'sheet-body');
  const foot = el('footer', 'page-foot');
  if (o.foot) foot.append(o.foot);
  node.append(body, foot);

  let patcher: ((body: HTMLElement) => void) | null = null;
  let pillHtml = '';
  const showTab = (): void => {
    tabs.forEach((b, k) => {
      b.classList.toggle('is-active', k === open);
      b.setAttribute('aria-selected', String(k === open));
    });
    if (mark) mark.style.transform = `translateX(${open * 100}%)`;
  };
  const api: Page = {
    el: node,
    body,
    foot,
    tab(i) {
      if (i === undefined || !tabs[i] || i === open) return open;
      open = i;
      showTab();
      o.onTab?.(i);
      return open;
    },
    dot(i) {
      tabs.forEach((b, k) => b.classList.toggle('has-gold', k === i));
    },
    patch(fn) {
      patcher = fn;
    },
    refresh() {
      if (o.amount) api.pill(`${o.currency ? CURRENCY_ICON[o.currency]() : ''}<span>${o.amount()}</span>`);
      patcher?.(body);
      return !!patcher;
    },
    pill(html) {
      if (html === pillHtml) return;
      pillHtml = html;
      wallet.innerHTML = html;
      wallet.hidden = !html;
    },
    close() {
      if (o.onClose) o.onClose();
      else node.remove();
    },
  };
  showTab();
  if (typeof o.body === 'function') o.body(body);
  api.refresh();
  return api;
}

/** The one motion every page and sheet has; the way out is drawn in kit.css. */
export function slideIn(node: HTMLElement): void {
  // solid from its first frame: what was asked for is there at once
  animate(node, [{ transform: 'translateY(28px)' }, { transform: 'translateY(0)' }],
    { duration: 220, easing: 'cubic-bezier(.2,.9,.3,1.1)' });
}
