/** The way to the next place, under the goal bar: a hammer walks towards its picture as the purse fills (placeWay in balance.ts). */
import { getTier } from '../data/catalog';
import { placeWay } from '../game/balance';
import { formatNum } from '../shared/theme';
import { button, setClass, setText, type UiContext } from './dom';
import { hammerIcon, mapIcon } from './icons';
import { spriteImg } from './art';
import './bench.css';

export interface NextStrip {
  node: HTMLElement;
  /** `purse`: the coins as the purse shows them, so both tell the same sum at the same moment. */
  update(purse: number): void;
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
    update(purse) {
      const s = engine.state();
      const cost = engine.costs().nextTier;
      if (node.hidden !== (cost === null)) node.hidden = cost === null;
      if (cost === null) return;
      const name = getTier(s.unlockedTier + 1).place;
      const share = Math.min(1, placeWay(purse, cost));
      const picture = `map/${s.unlockedTier + 1}`;
      if (picture !== art) {
        art = picture;
        pic.replaceChildren(spriteImg(picture, '', mapIcon()));
      }
      const full = share >= 1;
      // words, hammer and the Journey all count the purse
      const sum = `${formatNum(Math.min(cost, purse))} / ${formatNum(cost)}`;
      const words = `${name} ${sum}`;
      const key = `${words}|${Math.floor(share * 100)}`;
      if (key === said) return;
      said = key;
      setClass(node, 'is-full', full);
      setText(place, full ? `Travel to ${name}` : `${name} `);
      setText(left, full ? '' : sum);
      // the words keep to the longer side of the hammer (bench.css), so it never walks over them; where that is
      // too short for both, the numbers stay and the picture alone says where to
      setClass(node, 'is-past', share >= 0.49);
      line.style.setProperty('--at', share.toFixed(3));
      fill.style.transform = `scaleX(${share.toFixed(3)})`;
      lane.style.transform = `translateX(${(share * 100).toFixed(1)}%)`;
      node.setAttribute('aria-label', full ? `${name} can be opened. Travel.` : `Next place: ${name}, ${sum} coins. Open the Journey.`);
    },
  };
}
