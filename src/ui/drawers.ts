/**
 * The bottom-sheet shell: one sheet at a time, internal scroll only, always a close button.
 * Its look and motion (frame, crest, medallion, title plaque) come from the kit: see kit.ts.
 */
import './kit';
import type { UpgradeKind } from '../shared/types';
import { animate, burst, button, centreIn, el, shake, type Painter, type UiContext } from './dom';
import { closeIcon } from './icons';
import type { RewardModals } from './rewardModals';
import { goalsSheet } from './sheetGoals';
import { mapSheet, prestigeSheet } from './sheetMap';
import { roadSheet } from './sheetRoad';
import { settingsSheet } from './sheetSettings';
import { shelfSheet } from './sheetShelf';
import { shopSheet } from './sheetShop';
import { skillsSheet } from './sheetSkills';
import { upgradeSheet } from './sheetUpgrade';

export type DrawerKind = 'map' | 'shop' | 'shelf' | 'goals' | 'road' | 'upgrade' | 'settings' | 'prestige' | 'skills';

export interface OpenOptions {
  tier?: number;
  upgrade?: UpgradeKind;
  fromKeyboard?: boolean;
}

export interface SheetContext extends UiContext {
  fx: HTMLElement;
  rewards: RewardModals;
  opts: OpenOptions;
  /** An animated canvas that stops when the sheet re-renders or closes. */
  canvas(cls: string, painter: Painter, maxDpr?: number): HTMLCanvasElement;
  /** Re-render if the signature changed (or always, with force). */
  refresh(force?: boolean): void;
  open(kind: DrawerKind, opts?: OpenOptions): void;
  close(): void;
  denied(node: Element): void;
  sparkle(node: Element, colors: string[]): void;
  /** The current sheet body, to find nodes after a refresh. */
  find(testid: string): HTMLElement | null;
}

export interface Sheet {
  title: string;
  icon: string;
  /** Changes whenever something on the sheet must be redrawn. */
  signature(): string;
  render(root: HTMLElement): void;
  /** HTML for the little wallet in the header. */
  wallet?(): string;
}

export type SheetFactory = (ctx: SheetContext) => Sheet;

const FACTORIES: Record<DrawerKind, SheetFactory> = {
  map: mapSheet,
  shop: shopSheet,
  shelf: shelfSheet,
  goals: goalsSheet,
  road: roadSheet,
  upgrade: upgradeSheet,
  settings: settingsSheet,
  prestige: prestigeSheet,
  skills: skillsSheet,
};

/** The one motion every sheet has; the way out is drawn in kit.css. */
const SHEET_IN_MS = 220;
const SHEET_OUT_MS = 160;

export interface Drawers {
  open(kind: DrawerKind, opts?: OpenOptions): void;
  close(): void;
  readonly kind: DrawerKind | null;
  update(): void;
}

export function createDrawers(layer: HTMLElement, fxLayer: HTMLElement, ui: UiContext, rewards: RewardModals): Drawers {
  const { sound } = ui;
  let current: DrawerKind | null = null;
  let sheet: Sheet | null = null;
  let wrap: HTMLElement | null = null;
  let body: HTMLElement | null = null;
  let wallet: HTMLElement | null = null;
  let signature: string | null = null;
  let stops: Array<() => void> = [];
  let opener: HTMLElement | null = null;

  const stopArt = (): void => {
    stops.forEach((f) => f());
    stops = [];
  };

  const render = (): void => {
    if (!sheet || !body) return;
    const first = signature === null;
    const scrollers = (): HTMLElement[] => [body!, ...body!.querySelectorAll<HTMLElement>('[data-scroll]')];
    const scroll = scrollers().map((n) => n.scrollTop);
    const focused = (document.activeElement as HTMLElement | null)?.dataset?.testid;
    stopArt();
    body.textContent = '';
    body.className = 'sheet-body';
    body.classList.toggle('is-entering', first);
    sheet.render(body);
    if (first) scrollToFocus();
    else scrollers().forEach((n, i) => (n.scrollTop = scroll[i] ?? 0));
    if (focused) body.querySelector<HTMLElement>(`[data-testid="${focused}"]`)?.focus({ preventScroll: true });
  };

  /** Bring the [data-focus] node (where you are) to the middle of its scroller. */
  const scrollToFocus = (): void => {
    const target = body?.querySelector<HTMLElement>('[data-focus]');
    if (!target || !body) return;
    const scroller = target.closest<HTMLElement>('[data-scroll]') ?? body;
    const t = target.getBoundingClientRect();
    const s = scroller.getBoundingClientRect();
    scroller.scrollTop += t.top - s.top - Math.max(0, (s.height - t.height) / 2);
  };

  const update = (): void => {
    if (!current || !sheet || !wallet) return;
    const html = sheet.wallet?.() ?? '';
    if (wallet.dataset.v !== html) {
      wallet.dataset.v = html;
      wallet.innerHTML = html;
      wallet.hidden = !html;
    }
    const sig = sheet.signature();
    if (sig === signature) return;
    render();
    signature = sig;
  };

  const close = (): void => {
    if (!current || !wrap) return;
    const node = wrap;
    const oldStops = stops;
    stops = [];
    current = null;
    sheet = null;
    wrap = body = wallet = null;
    node.classList.add('closing');
    node.querySelectorAll('[data-testid]').forEach((n) => n.removeAttribute('data-testid'));
    window.setTimeout(() => {
      oldStops.forEach((f) => f());
      node.remove();
    }, SHEET_OUT_MS);
    sound.ui('close');
    ui.lock('drawer', false);
    opener?.focus({ preventScroll: true });
    opener = null;
  };

  const open = (kind: DrawerKind, opts: OpenOptions = {}): void => {
    const reopen = current !== null;
    if (reopen) close();
    current = kind;
    signature = null;
    const ctx: SheetContext = {
      ...ui,
      fx: fxLayer,
      rewards,
      opts,
      canvas(cls, painter, maxDpr) {
        const c = el('canvas', cls);
        stops.push(ui.art.add(c, painter, maxDpr));
        return c;
      },
      refresh(force) {
        if (current !== kind) return;
        if (force) {
          render();
          signature = sheet?.signature() ?? null;
        }
        update();
      },
      open: (k, o) => open(k, o),
      close,
      denied(node) {
        shake(node);
        sound.ui('denied');
      },
      sparkle(node, colors) {
        const c = centreIn(ui.root, node);
        burst(fxLayer, c.x, c.y, colors, 16, 58);
      },
      find: (testid) => body?.querySelector<HTMLElement>(`[data-testid="${testid}"]`) ?? null,
    };
    sheet = FACTORIES[kind](ctx);
    opener = opts.fromKeyboard ? (document.activeElement as HTMLElement | null) : null;

    wrap = el('div', 'drawer-layer');
    const scrim = el('div', 'scrim');
    scrim.addEventListener('pointerdown', (ev) => {
      ev.stopPropagation();
      ev.preventDefault();
    });
    scrim.addEventListener('click', close);
    const section = el('section', `sheet sheet-${kind}`, '', 'drawer');
    section.dataset.drawer = kind;
    section.setAttribute('role', 'dialog');
    section.setAttribute('aria-modal', 'true');
    section.setAttribute('aria-label', sheet.title);
    section.tabIndex = -1;
    section.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    const head = el('header', 'sheet-head');
    head.appendChild(el('i', 'grip'));
    head.appendChild(el('span', 'sheet-icon', sheet.icon));
    head.appendChild(el('h2', '', sheet.title));
    wallet = el('span', 'wallet');
    wallet.hidden = true;
    head.appendChild(wallet);
    const x = button('icon-btn close-btn', closeIcon(), 'drawer-close', close);
    x.setAttribute('aria-label', 'Close');
    head.appendChild(x);
    body = el('div', 'sheet-body');
    section.append(head, body);
    wrap.append(scrim, section);
    layer.appendChild(wrap);
    enableDrag(head, section);
    ui.lock('drawer', true);
    sound.ui('open');
    update();
    section.focus({ preventScroll: true });
    // up 24 px, a hair past, settled; the header's ornaments and the rows follow (kit.css)
    animate(
      section,
      [
        { transform: 'translateY(24px)', opacity: 0 },
        { transform: 'translateY(-3px)', opacity: 1, offset: 0.66 },
        { transform: 'translateY(0)', opacity: 1 },
      ],
      { duration: SHEET_IN_MS, easing: 'cubic-bezier(.2,.7,.3,1)' },
    );
  };

  /** Swipe the header down to dismiss. */
  const enableDrag = (head: HTMLElement, section: HTMLElement): void => {
    let from: number | null = null;
    let dy = 0;
    head.addEventListener('pointerdown', (ev) => {
      if ((ev.target as Element).closest('button')) return;
      from = ev.clientY;
      dy = 0;
      head.setPointerCapture?.(ev.pointerId);
    });
    head.addEventListener('pointermove', (ev) => {
      if (from === null) return;
      dy = Math.max(0, ev.clientY - from);
      section.style.transform = `translateY(${dy}px)`;
      // a sheet let go here leaves from here
      section.style.setProperty('--dy', `${dy}px`);
    });
    const end = (): void => {
      if (from === null) return;
      from = null;
      if (dy > 80) close();
      else {
        section.style.transform = '';
        section.style.removeProperty('--dy');
      }
    };
    head.addEventListener('pointerup', end);
    head.addEventListener('pointercancel', end);
  };

  return {
    open,
    close,
    update,
    get kind() {
      return current;
    },
  };
}
