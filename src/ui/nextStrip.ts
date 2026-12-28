/** The way to the next place, under the goal bar: a hammer walks towards its picture as you earn (placeWay in balance.ts). */
import { getTier } from '../data/catalog';
import type { RenderView } from '../shared/types';
import { formatNum } from '../shared/theme';
import { button, setClass, setText, type UiContext } from './dom';
import { hammerIcon, mapIcon } from './icons';
import { spriteImg } from './art';
import './bench.css';

export interface NextStrip {
  node: HTMLElement;
  update(view: RenderView): void;
}

export function createNextStrip({ engine }: UiContext, open: (tier: number, fromKeyboard: boolean) => void): NextStrip {
  const node = button(
    'next-strip',
    `<span class="ns-track"><i class="ns-fill"></i><b><span></span><span></span></b></span><span class="ns-lane"><i class="ns-walker">${hammerIcon()}</i></span><span class="ns-pic"></span>`,
    'next-place',
    (ev) => open(engine.state().unlockedTier + 1, ev.detail === 0),
  );
  const fill = node.querySelector<HTMLElement>('.ns-fill')!;
  const line = node.querySelector('b')!;
  const [place, left] = [...line.children] as [HTMLElement, HTMLElement];
  const lane = node.querySelector<HTMLElement>('.ns-lane')!;
  const pic = node.querySelector<HTMLElement>('.ns-pic')!;
  let art = '';
  let said = '';

  return {
    node,
    update(view) {
      const s = engine.state();
      const cost = engine.costs().nextTier;
      if (node.hidden !== (cost === null)) node.hidden = cost === null;
      if (cost === null) return;
      const name = getTier(s.unlockedTier + 1).place;
      const share = Math.min(1, view.nextPlace?.share ?? s.coins / cost);
      const picture = `map/${s.unlockedTier + 1}`;
      if (picture !== art) {
        art = picture;
        pic.replaceChildren(spriteImg(picture, '', mapIcon()));
      }
      const full = share >= 1;
      // the words count the purse, as the Journey does; the hammer walks with all that was ever earned
      const rest = `${formatNum(Math.max(0, cost - s.coins))} to go`;
      const words = `${name}: ${rest}`;
      const key = `${words}|${Math.floor(share * 100)}`;
      if (key === said) return;
      said = key;
      setClass(node, 'is-full', full);
      setText(place, full ? `Travel to ${name}` : `${name}: `);
      setText(left, full ? '' : rest);
      // the words keep to the longer side of the hammer (bench.css), so it never walks over them; where that is
      // too short for both, the amount stays and the picture alone says where to
      setClass(node, 'is-past', share >= 0.49);
      line.style.setProperty('--at', share.toFixed(3));
      fill.style.transform = `scaleX(${share.toFixed(3)})`;
      lane.style.transform = `translateX(${(share * 100).toFixed(1)}%)`;
      node.setAttribute('aria-label', full ? `${name} can be opened. Travel.` : `Next place: ${name}, ${words}. Open the Journey.`);
    },
  };
}
