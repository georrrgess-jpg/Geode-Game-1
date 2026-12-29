/**
 * A collector card: a rendered background and frame of its own for each rarity, the skin larger than its frame, and a plate with
 * its name. A missing one stands there as a dark shape with a lit edge, and says how to get it. Styles: armory.css.
 */
import { CRAFT_COST, SKIN_RARITY, type SkinDef, type SkinRarity } from '../vault/types';
import { inVault } from '../vault/model';
import { SKIN_BOUNDS } from '../vault/skinBounds';
import { skinImageUrl, whenStills } from '../vault/skinArt';
import { art, dustImg, img, rarityClass, skinPic } from '../vault/uiArt';
import { button, el } from './dom';
import { checkIcon, pinIcon } from './icons';

export const HEART = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21C5 15.500 2.500 12 2.500 8.300 2.500 5.300 4.800 3.200 7.500 3.200c1.900 0 3.500 1 4.500 2.700 1-1.700 2.600-2.700 4.500-2.700 2.700 0 5 2.100 5 5.100C21.500 12 19 15.500 12 21z"/></svg>';

/** What to do for a skin that no key opens. */
export const FEAT: Record<'titan' | 'pass', string> = {
  titan: 'Beat all eight Titans to win it.',
  pass: 'The Level Road brings it, at level 44.',
};
const FEAT_SHORT: Record<'titan' | 'pass', string> = { titan: 'Beat all Titans', pass: 'Road level 44' };

/** The face of a card in its own units: 100 wide. */
const TALL = 130;
/** How wide the head stands: the rarer, the larger. It reaches over the frame from Rare up. */
const HEAD: Record<SkinRarity, number> = { COMMON: 78, RARE: 86, EPIC: 90, LEGENDARY: 96, CELESTIAL: 98, PRIMORDIAL: 108 };
/** The middle of the head, and where the plate begins behind which the haft goes. */
const HEAD_AT = 50;
const PLATE = 100;

function fitPic(pic: HTMLImageElement, id: string, rarity: SkinRarity): void {
  const [w, h, , , , , hx, hy, hw, hh] = SKIN_BOUNDS[id]?.[0] ?? [320, 320, 30, 20, 260, 280, 60, 20, 200, 170];
  const wide = HEAD[rarity];
  const k = Math.min(wide / hw, (wide * 0.88) / hh);
  const top = Math.max(-2, HEAD_AT - (hh * k) / 2) - hy * k;
  const s = pic.style;
  s.width = `${w * k}%`;
  s.height = `${((h * k) / TALL) * 100}%`;
  s.left = `${50 - (hx + hw / 2) * k}%`;
  s.top = `${(top / TALL) * 100}%`;
  s.clipPath = `inset(0 0 ${Math.max(0, 100 - ((PLATE - top) / (h * k)) * 100)}% 0)`;
}

export interface CardState { times: number; stars: number; most: number; worn: boolean; loved: boolean; pinned: boolean; fresh: boolean; chosen: boolean }

export interface Card {
  node: HTMLButtonElement;
  /** Patches what has changed since the last time and leaves the rest alone. */
  set(state: CardState): void;
}

const way = (skin: SkinDef): string =>
  inVault(skin) ? `${dustImg()}<span>${CRAFT_COST[skin.rarity].toLocaleString('en-US')} or a key</span>` : `<span>${FEAT_SHORT[skin.source as 'titan' | 'pass'] ?? ''}</span>`;

/** `skin` null: the plain hammer, with its own picture. */
export function skinCard(skin: SkinDef | null, plainPic: string, tap: () => void): Card {
  const rarity = skin?.rarity ?? 'COMMON';
  const low = rarity.toLowerCase();
  const node = button(`ar-card ${rarityClass(rarity)}${skin ? '' : ' is-plain'}`, '', `vault-card-${skin?.id ?? 'plain'}`, tap);
  const face = el('span', 'ar-face');
  const pic = img(skin ? skinPic(skin.id) : plainPic, 'ar-pic');
  if (skin) {
    // the stills travel together and may still be on their way: until then the plain mallet stands in
    const place = (): void => {
      if (!skinImageUrl(skin.id)) return;
      pic.src = skinImageUrl(skin.id);
      fitPic(pic, skin.id, rarity);
    };
    if (skinImageUrl(skin.id)) place();
    else void whenStills().then(place);
  }
  const back = el('span', 'ar-back', '<i class="ar-live"></i>');
  if (art(`frame-${low}-bg`)) back.prepend(img(art(`frame-${low}-bg`), 'ar-bg'));
  const plate = el('span', 'ar-plate', '<b></b><small></small>');
  plate.firstElementChild!.textContent = skin?.name ?? 'Plain hammer';
  const sub = plate.querySelector('small')!;
  if (!skin) sub.textContent = 'No skin';
  face.append(back, img(art(`frame-${low}`), 'ar-frame'), pic, el('i', 'ar-sheen'), plate);
  node.append(face, el('span', 'ar-loved', HEART), el('span', 'ar-in', checkIcon()), el('i', 'ar-new'));
  if (!skin) node.setAttribute('aria-label', 'Plain hammer, no skin');

  let said = '';
  return {
    node,
    set(s) {
      const key = Object.values(s).join();
      if (said === key) return;
      said = key;
      const list = node.classList;
      list.toggle('is-worn', s.worn);
      list.toggle('is-selected', s.chosen);
      if (!skin) return;
      const has = s.times > 0;
      list.toggle('is-locked', !has);
      list.toggle('is-loved', s.loved || s.pinned);
      list.toggle('is-new', s.fresh);
      list.toggle('is-gilded', has && s.stars >= s.most);
      node.querySelector('.ar-loved')!.innerHTML = has ? HEART : pinIcon();
      sub.className = has ? 'is-stars' : '';
      sub.innerHTML = has ? Array.from({ length: s.most }, (_, i) => `<i class="${i < s.stars ? 'is-on' : ''}"></i>`).join('') : way(skin);
      node.setAttribute('aria-label', `${skin.name}, ${SKIN_RARITY[rarity].label}, ${has ? `owned, ${s.stars} ${s.stars === 1 ? 'star' : 'stars'}` : 'not found yet'}${s.worn ? ', in use' : ''}`);
    },
  };
}
