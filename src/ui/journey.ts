/**
 * The Journey: one page, two tabs, the same mountain. Places says where to dig, Levels what playing on brings.
 * Opened by the dock and the way to the next place (Places) and by the level badge (Levels).
 */
import { el } from './dom';
import type { DrawerKind, SheetFactory } from './drawers';
import { coinIcon, mapIcon } from './icons';
import { createPlaces } from './sheetMap';
import { createLevels } from './sheetRoad';
import { formatNum } from '../shared/theme';
import './journey.css';

/** One tab. */
export interface JourneyView {
  node: HTMLElement;
  /** Changes whenever something on it must be redrawn. */
  sign(): string;
  patch(): void;
  /** It is on the screen now: stand where the player is, or at the place somebody was sent to. */
  arrive(tier?: number): void;
  /** Something can be collected here. */
  waits?(): boolean;
}

const KINDS: readonly DrawerKind[] = ['map', 'road'];

export const journeySheet: SheetFactory = (ctx) => {
  const views: JourneyView[] = [createPlaces(ctx), createLevels(ctx)];
  let at = 0;
  let signs: string[] = [];
  /** The place the page was opened for, until it is shown. */
  let sentTo: number | undefined;

  const mark = (): void => {
    const waits = !!views[1]!.waits?.();
    ctx.page.dot(at === 0 && waits ? 1 : null);
  };
  const show = (i: number): void => {
    at = i;
    views.forEach((v, k) => (v.node.hidden = k !== i));
    if (ctx.page.el.dataset.drawer) ctx.page.el.dataset.drawer = KINDS[i];
    views[i]!.patch();
    views[i]!.arrive(sentTo);
    sentTo = undefined;
    mark();
  };

  return {
    title: 'Journey',
    icon: mapIcon(),
    tabs: [{ label: 'Places', testid: 'journey-places' }, { label: 'Levels', testid: 'journey-levels' }],
    wallet: () => (at === 0 ? `${coinIcon()}<span>${formatNum(ctx.engine.state().coins)}</span>` : ''),
    signature: () => views.map((v) => v.sign()).join('~'),
    render(root) {
      root.classList.add('is-split', 'jn-body');
      const box = el('div', 'jn');
      views.forEach((v, k) => {
        v.node.hidden = k !== at;
        box.append(v.node);
      });
      // a picture that cannot be fetched leaves its place empty, never a broken frame
      box.addEventListener('error', (ev) => {
        if (ev.target instanceof HTMLImageElement) ev.target.style.visibility = 'hidden';
      }, true);
      root.append(box);
      views.forEach((v) => v.patch());
      signs = views.map((v) => v.sign());
    },
    patch() {
      views.forEach((v, k) => {
        const sign = v.sign();
        if (sign === signs[k]) return;
        signs[k] = sign;
        v.patch();
      });
      mark();
    },
    onTab(i) {
      ctx.sound.ui('tabTick');
      show(i);
    },
    arrive(kind, opts) {
      sentTo = opts.tier;
      const to = Math.max(0, KINDS.indexOf(kind));
      if (ctx.page.tab() === to) return show(to);
      ctx.page.tab(to);
    },
  };
};
