/**
 * One menu at a time: a full page, or for upgrades a sheet from the bottom. The page itself (header, tabs, foot)
 * comes from the kit; this file opens it fast and keeps it right.
 *
 * Opening: the first picture of a page already has its first screenful, and the slide carries it in; bare planks are
 * never shown. The Journey, Goals and Skills are built ahead in idle time, so their tap only has to lay them out. What a sheet
 * hands to `ctx.later` follows in slices of 6 ms.
 */
import type { UpgradeKind } from '../shared/types';
import { burst, centreIn, el, shake, type Painter, type UiContext } from './dom';
import { CURRENCY_ICON, page, slideIn, type Currency, type Page, type PageTab } from './kit';
import { createParts, type Parts } from './parts';
import { formatNum } from '../shared/theme';
import { visit } from './ask';
import type { RewardModals } from './rewardModals';
import { buddiesSheet } from './sheetBuddies';
import { goalsSheet } from './sheetGoals';
import { journeySheet } from './journey';
import { prestigeSheet } from './sheetMap';
import { settingsSheet } from './sheetSettings';
import { shelfSheet } from './sheetShelf';
import { shopSheet } from './sheetShop';
import { skillsSheet } from './sheetSkills';
import { upgradeSheet } from './sheetUpgrade';

export type DrawerKind = 'map' | 'shop' | 'shelf' | 'goals' | 'road' | 'upgrade' | 'settings' | 'prestige' | 'skills' | 'buddies';

export interface OpenOptions {
  tier?: number;
  upgrade?: UpgradeKind;
  /** Which part of the hammer room. */
  part?: 'hammers' | 'skins';
  fromKeyboard?: boolean;
}

export interface SheetContext extends UiContext {
  fx: HTMLElement;
  /** The page this sheet stands on: its tabs and its foot. */
  readonly page: Page;
  rewards: RewardModals;
  opts: OpenOptions;
  /** An animated canvas that stops when the sheet re-renders or closes. */
  canvas(cls: string, painter: Painter, maxDpr?: number): HTMLCanvasElement;
  /**
   * Something below the first screenful, built in a later slice. Returns the box that stands for it now;
   * `height` is the room it will take, so the list keeps its length and nothing jumps.
   */
  later(height: number, build: (box: HTMLElement) => void): HTMLElement;
  /** Re-render if the signature changed (or always, with force). */
  refresh(force?: boolean): void;
  /** Called when what render() built is taken down. */
  onDrop(fn: () => void): void;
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
  /** A visit begins: before anything is brought up to date, whether the page is new, built ahead or kept. */
  opening?(): void;
  /** The content stands on the screen for the first time. A page built ahead has no sizes to measure before that. */
  shown?(root: HTMLElement): void;
  /**
   * Bring what is on screen up to date when the signature changed. A sheet that has this is never built again while
   * it is open, and closing keeps it for the next visit. Return false to be rendered anew all the same.
   */
  patch?(root: HTMLElement): boolean | void;
  /** Closed, but kept for the next visit: let go of what weighs. patch() is called when it opens again. */
  away?(): void;
  /** The one currency this page uses. */
  currency?: Currency;
  /** HTML for the pill in the header, where the count is no currency. */
  wallet?(): string;
  tabs?: ReadonlyArray<PageTab | string>;
  onTab?(i: number): void;
  /** Opened, laid out and about to be painted, every time: under which name, and with what in mind. */
  arrive?(kind: DrawerKind, opts: OpenOptions): void;
}

export type SheetFactory = (ctx: SheetContext) => Sheet;

const FACTORIES: Record<DrawerKind, SheetFactory> = {
  map: journeySheet,
  shop: shopSheet,
  shelf: shelfSheet,
  goals: goalsSheet,
  road: journeySheet,
  upgrade: upgradeSheet,
  settings: settingsSheet,
  prestige: prestigeSheet,
  skills: skillsSheet,
  buddies: buddiesSheet,
};

/** The way out, as drawn in kit.css. */
const SHEET_OUT_MS = 190;
/** Work done between two frames while the rest of a page is laid out. */
const SLICE_MS = 6;
/** Pages kept after closing, if they can be patched. */
const KEPT = 2;
/** Pages built before anybody asks, one at a time, in a quiet moment. */
const AHEAD: readonly DrawerKind[] = ['map', 'goals', 'skills'];
/** From the first look at the bench (or from closing such a page) to building the next one. */
const AHEAD_MS = 2500;

interface Opened {
  kind: DrawerKind;
  key: string;
  sheet: Sheet;
  page: Page;
  wrap: HTMLElement;
  signature: string | null;
  stops: Array<() => void>;
  /** What is still to be built. */
  parts: Parts;
  /** Where each scroller stood when the page was closed. */
  scroll: number[];
  leaving: number;
}

export interface Drawers {
  open(kind: DrawerKind, opts?: OpenOptions): void;
  close(): void;
  readonly kind: DrawerKind | null;
  update(): void;
}

export function createDrawers(layer: HTMLElement, fxLayer: HTMLElement, ui: UiContext, rewards: RewardModals): Drawers {
  const { sound } = ui;
  let now: Opened | null = null;
  const kept: Opened[] = [];
  let opener: HTMLElement | null = null;

  const drop = (o: Opened): void => {
    o.parts.clear();
    o.stops.forEach((f) => f());
    o.stops = [];
  };

  const cross = (o: Opened): HTMLElement | null => o.page.el.querySelector<HTMLElement>('.close-btn');
  const scrollers = (o: Opened): HTMLElement[] => [o.page.body, ...o.page.body.querySelectorAll<HTMLElement>('[data-scroll]')];

  const render = (o: Opened): void => {
    const { body } = o.page;
    const first = o.signature === null;
    const scroll = scrollers(o).map((n) => n.scrollTop);
    const focused = (document.activeElement as HTMLElement | null)?.dataset?.testid;
    drop(o);
    body.textContent = '';
    body.className = 'sheet-body';
    o.sheet.render(body);
    if (first) {
      if (body.isConnected) present(o);
    } else {
      // the list must be as long as it was before it can stand where it stood
      o.parts.finish();
      scrollers(o).forEach((n, i) => (n.scrollTop = scroll[i] ?? 0));
    }
    o.parts.carryOn();
    if (focused) body.querySelector<HTMLElement>(`[data-testid="${focused}"]`)?.focus({ preventScroll: true });
  };

  /** Bring the [data-focus] node (where you are) to the middle of its scroller. */
  const scrollToFocus = (body: HTMLElement): void => {
    const target = body.querySelector<HTMLElement>('[data-focus]');
    if (!target) return;
    const scroller = target.closest<HTMLElement>('[data-scroll]') ?? body;
    const t = target.getBoundingClientRect();
    const s = scroller.getBoundingClientRect();
    scroller.scrollTop += t.top - s.top - Math.max(0, (s.height - t.height) / 2);
  };

  const present = (o: Opened): void => {
    scrollToFocus(o.page.body);
    o.sheet.shown?.(o.page.body);
  };

  const amount = (c: Currency): string => {
    const s = ui.engine.state();
    if (c === 'keys') return formatNum(s.vault.keys);
    if (c === 'points') return String(ui.engine.skills().points);
    return formatNum(c === 'gems' ? s.gems : s.coins);
  };

  /** Pages whose content is laid out. Until then there is nothing to bring up to date. */
  const filled = new WeakSet<Opened>();

  const showPurse = ({ sheet, page: p }: Opened): void =>
    p.pill(sheet.wallet?.() ?? (sheet.currency ? `${CURRENCY_ICON[sheet.currency]()}<span>${amount(sheet.currency)}</span>` : ''));

  let looked = false;
  const update = (): void => {
    if (!looked) {
      looked = true;
      soon();
    }
    const o = now;
    if (!o || !filled.has(o)) return;
    const { sheet } = o;
    showPurse(o);
    const sig = sheet.signature();
    if (sig === o.signature) return;
    if (o.signature === null || sheet.patch?.(o.page.body) === false || (!sheet.patch && !o.page.refresh())) render(o);
    else o.parts.carryOn();
    o.signature = sig;
  };

  const close = (): void => {
    const o = now;
    if (!o) return;
    now = null;
    o.scroll = scrollers(o).map((n) => n.scrollTop);
    o.wrap.classList.add('closing');
    // its buttons take no more taps either: they are the bench's
    o.wrap.inert = true;
    // on its way out it is no longer the page that anybody means
    o.page.el.removeAttribute('data-testid');
    o.page.el.removeAttribute('data-drawer');
    cross(o)?.removeAttribute('data-testid');
    const keep = !!o.sheet.patch && filled.has(o);
    if (keep) {
      kept.unshift(o);
      for (const old of kept.splice(KEPT)) drop(old);
    } else o.wrap.querySelectorAll('[data-testid]').forEach((n) => n.removeAttribute('data-testid'));
    o.leaving = window.setTimeout(() => {
      o.wrap.remove();
      if (keep) o.sheet.away?.();
      else drop(o);
    }, SHEET_OUT_MS);
    sound.ui('close');
    ui.lock('drawer', false);
    soon();
    opener?.focus({ preventScroll: true });
    opener = null;
  };

  /** The content, before the page is painted for the first time. */
  const fill = (o: Opened, kept: boolean): void => {
    if (now !== o) return;
    if (kept) {
      scrollers(o).forEach((n, i) => (n.scrollTop = o.scroll[i] ?? 0));
      if (o.sheet.patch?.(o.page.body) === false) o.signature = null;
      else o.signature = o.sheet.signature();
      o.parts.carryOn();
    }
    filled.add(o);
    update();
  };

  // ---------------------------------------------------------------- pages built ahead
  const ahead = new Map<DrawerKind, Opened>();
  let aheadTimer = 0;

  // a Titan, a dig, an opening or a prize fills the screen: the bench is idle under it, and every frame is theirs
  const scenes = ['tt-screen', 'dg-screen', 'vault-screen', 'reveal'].map((c) => ui.root.getElementsByClassName(c));

  const buildAhead = (): void => {
    aheadTimer = 0;
    const kind = AHEAD.find((k) => !ahead.has(k) && !kept.some((o) => o.kind === k) && now?.kind !== k);
    if (!kind) return;
    const go = (): void => {
      // not under a page that is open, and not while a rock is breaking: every frame counts then
      if (!now && !ahead.has(kind) && ui.engine.view().phase === 'IDLE' && !scenes.some((c) => c.length)) {
        const o = build(kind, `${kind}||`, {});
        render(o);
        o.signature = o.sheet.signature();
        ahead.set(kind, o);
      }
      soon();
    };
    if (typeof requestIdleCallback === 'function') requestIdleCallback(go, { timeout: 4000 });
    else go();
  };
  function soon(): void {
    if (!aheadTimer) aheadTimer = window.setTimeout(buildAhead, AHEAD_MS);
  }

  const build = (kind: DrawerKind, key: string, opts: OpenOptions): Opened => {
    const o: Opened = { kind, key, stops: [], scroll: [], signature: null, leaving: 0 } as unknown as Opened;
    o.parts = createParts(() => now === o, SLICE_MS);
    const ctx: SheetContext = {
      ...ui,
      fx: fxLayer,
      get page() {
        return o.page;
      },
      rewards,
      opts,
      canvas(cls, painter, maxDpr) {
        const c = el('canvas', cls);
        o.stops.push(ui.art.add(c, painter, maxDpr));
        return c;
      },
      later(height, fillBox) {
        const box = el('div', 'page-part');
        box.style.setProperty('--h', `${height}px`);
        o.parts.add(() => fillBox(box));
        if (now === o && filled.has(o)) o.parts.carryOn();
        return box;
      },
      refresh(force) {
        if (now !== o || !filled.has(o)) return;
        if (force) {
          render(o);
          o.signature = o.sheet.signature();
        }
        update();
      },
      onDrop: (fn) => void o.stops.push(fn),
      open: (k, o2) => open(k, o2),
      close,
      denied(node) {
        shake(node);
        sound.ui('denied');
      },
      sparkle(node, colors) {
        const c = centreIn(ui.root, node);
        burst(fxLayer, c.x, c.y, colors, 16, 58);
      },
      find: (testid) => o.page.body.querySelector<HTMLElement>(`[data-testid="${testid}"]`),
    };
    o.sheet = FACTORIES[kind](ctx);
    o.page = page({
      title: o.sheet.title,
      cls: `sheet-${kind}`,
      sheet: kind === 'upgrade',
      tabs: o.sheet.tabs,
      onTab: (i) => o.sheet.onTab?.(i),
      onClose: close,
    });
    o.wrap = el('div', 'drawer-layer');
    const scrim = el('div', 'scrim');
    scrim.addEventListener('pointerdown', (ev) => {
      ev.stopPropagation();
      ev.preventDefault();
    });
    scrim.addEventListener('click', close);
    o.page.el.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    o.wrap.append(scrim, o.page.el);
    enableDrag(o.page.el.querySelector<HTMLElement>('.sheet-head')!, o.page.el);
    return o;
  };

  const open = (kind: DrawerKind, opts: OpenOptions = {}): void => {
    visit(kind, ui.engine);
    if (now) close();
    // the level road is a tab of the Journey: one page under two names
    const home = kind === 'road' ? 'map' : kind;
    const key = home === 'map' ? 'map||' : `${kind}|${opts.tier ?? ''}|${opts.upgrade ?? ''}`;
    const was = kept.findIndex((k) => k.key === key);
    const early = was < 0 && key === `${home}||` ? ahead.get(home) : undefined;
    if (early) ahead.delete(home);
    const o = was >= 0 ? kept.splice(was, 1)[0]! : early ?? build(home, key, opts);
    window.clearTimeout(o.leaving);
    o.wrap.classList.remove('closing');
    o.wrap.inert = false;
    const section = o.page.el;
    section.style.transform = '';
    section.style.removeProperty('--dy');
    section.dataset.testid = 'drawer';
    section.dataset.drawer = kind;
    cross(o)!.dataset.testid = 'drawer-close';
    now = o;
    o.sheet.opening?.();
    opener = opts.fromKeyboard ? (document.activeElement as HTMLElement | null) : null;
    layer.appendChild(o.wrap);
    ui.lock('drawer', true);
    slideIn(section);
    section.focus({ preventScroll: true });
    // out of the tap, but still ahead of the first picture. (Focus and scrolling need it laid out, once.)
    requestAnimationFrame(() => {
      if (now !== o) return;
      if (early) {
        showPurse(o);
        present(o);
      } else fill(o, was >= 0);
      o.sheet.arrive?.(kind, opts);
      // what has changed since it was built ahead is put right once the page is on its way in
      window.setTimeout(() => {
        sound.ui('open');
        if (!early || now !== o) return;
        const same = o.signature === o.sheet.signature();
        fill(o, false);
        if (!same) present(o);
      }, 0);
    });
  };

  // a workshop that starts over has nothing left to patch
  ui.engine.on((e) => {
    if (e.type !== 'prestige' && e.type !== 'reset') return;
    kept.splice(0).forEach(drop);
    ahead.forEach(drop);
    ahead.clear();
  });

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
      return now?.kind ?? null;
    },
  };
}
