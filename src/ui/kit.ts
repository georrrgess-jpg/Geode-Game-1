/**
 * The UI kit shared by every screen. Styles: kit.css (and the generic classes in styles.css).
 * Art: art/kit.py. Import what you need from here; importing also loads the CSS and the art.
 *
 * The sheet shell (drawers.ts) already gives each sheet the frame, crest, icon medallion, title
 * plaque, wallet and close button. A sheet only fills `root` (the deep teal velvet body, cream page).
 * Text colour inside a sheet is dark ink unless a surface sets it: anything written straight on
 * the velvet must be cream (every helper here already is).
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
 *   action(html, tone, testid, onClick, cls?)  a material button (dom.button, so it presses)
 *
 * CLASSES for hand-built markup
 *   .btn + .btn-gold|green|violet|red|blue|slate|plate, .btn-big, .btn-sm, .can-buy (shine sweep)
 *   .kit-list (column, gap 12)  .kit-grid (--cols)  .kit-row > .kit-row-body > .kit-title, .kit-sub
 *   .kit-stagger  children are dealt in one by one when the sheet opens
 *   .ribbon  .meter  .dot  .section-title   (existing generics, restyled to match)
 *   Sheets that fill their height: add the .sheet-<kind> to the height list in kit.css, and use
 *   root.classList.add('is-split') with a .scroller[data-scroll] as before.
 *   Cards draw their gold rim outside their box: give lists 4px side room (.kit-card has it).
 *   Materials for your own boxes, all in kit.css: --kit-enamel (a surface), --kit-trim (brass edge),
 *   --kit-img-wood (planks). A bar placed right after an is-split sheet's .scroller gets the 24px
 *   fade above it by itself; end the list with 30px of padding so its last row clears the fade.
 */
import './kit.css';
import { spriteUrl } from '../render/sprites';
import { button, el } from './dom';
import { lockIcon } from './icons';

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
    const b = button(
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
  return button(join('btn', `btn-${tone}`, cls), html, testid, onClick);
}
