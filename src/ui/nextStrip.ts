/** The way to the next place, under the goal bar: a hammer walks towards its picture as you save. */
import { getTier } from '../data/catalog';
import type { RenderView } from '../shared/types';
import { button, setClass, setText, type UiContext } from './dom';
import { hammerIcon, mapIcon } from './icons';
import { spriteImg } from './art';
import './bench.css';

export interface NextStrip {
  node: HTMLElement;
  update(view: RenderView): void;
}

export function createNextStrip({ engine }: UiContext, open: (fromKeyboard: boolean) => void): NextStrip {
  const node = button(
    'next-strip',
    `<span class="ns-track"><i class="ns-fill"></i><b></b></span><span class="ns-lane"><i class="ns-walker">${hammerIcon()}</i></span><span class="ns-pic"></span>`,
    'next-place',
    (ev) => open(ev.detail === 0),
  );
  const fill = node.querySelector<HTMLElement>('.ns-fill')!;
  const words = node.querySelector('b')!;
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
      const percent = Math.floor(share * 100);
      const key = `${name}|${percent}`;
      if (key === said) return;
      said = key;
      setClass(node, 'is-full', full);
      setText(words, full ? `Travel to ${name}` : `${name} ${percent}%`);
      // the words keep to the longer side of the hammer (bench.css), so it never walks over them
      setClass(node, 'is-past', share >= 0.49);
      words.style.setProperty('--at', share.toFixed(3));
      fill.style.transform = `scaleX(${share.toFixed(3)})`;
      lane.style.transform = `translateX(${(share * 100).toFixed(1)}%)`;
      node.setAttribute('aria-label', full ? `${name} can be opened. Travel.` : `Next place: ${name}, ${percent}% saved. Open the Journey.`);
    },
  };
}
