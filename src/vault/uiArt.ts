/** Pictures shared by the vault screens: the skins' stills, the rarity cards and the Blender sprites. */
import { drawSprite, spriteUrl } from '../render/sprites';
import { el } from '../ui/dom';
import { drawSkinPortrait, skinImageUrl, whenStills } from './skinArt';
import { SKIN_BOUNDS } from './skinBounds';
import { starHalo, starShimmer } from './skinFx';
import { MAX_STARS } from './stars';
import { SKIN_RARITY, type SkinDef, type SkinRarity } from './types';

export const art = (name: string): string => spriteUrl(`vault/${name}`) ?? '';

export const img = (src: string, cls: string): HTMLImageElement => {
  const node = el('img', cls);
  node.src = src;
  node.alt = '';
  node.draggable = false;
  node.decoding = 'async';
  // without its picture a card keeps its colours and shape, not the browser's torn page
  node.onerror = () => void (node.style.visibility = 'hidden');
  node.onload = () => void (node.style.visibility = '');
  return node;
};

export const keyImg = (cls = 'ico'): string => `<img class="${cls}" alt="" src="${art('key')}">`;

/** Gilding dust: a heap of bright motes. */
export const dustImg = (cls = 'ico'): string =>
  `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 21c2-4 5-8 10-8s8 4 10 8z" fill="#f5a623" stroke="#2b1a14" stroke-width="1.6" stroke-linejoin="round"/><path d="M6 20c1.500-2.500 3.500-4.500 6-4.500" stroke="#fff0b0" stroke-width="1.6" fill="none" stroke-linecap="round"/><path d="M12 2l1.400 3.600L17 7l-3.600 1.400L12 12l-1.400-3.600L7 7l3.600-1.400zM19.500 8l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8zM4.500 9l.7 1.700 1.700.7-1.700.7-.7 1.700-.7-1.700-1.700-.7 1.700-.7z" fill="#ffe27a" stroke="#2b1a14" stroke-width="1" stroke-linejoin="round"/></svg>`;

/** One star of a skin's four, lit or waiting. */
export const starPip = (on: boolean): string =>
  `<svg class="st${on ? ' is-on' : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.800l3.100 6.500 7.100.9-5.200 4.900 1.300 7.100L12 17.700l-6.300 3.500L7 14.100 1.800 9.200l7.100-.9z"/></svg>`;

export const starRow = (n: number, of = MAX_STARS): string => Array.from({ length: of }, (_, i) => starPip(i < n)).join('');

/** The still of a skin, or the plain wooden mallet while there is none. */
export const skinPic = (id: string): string => skinImageUrl(id) || spriteUrl('hammer/wood') || '';

/** The living portrait, centred on (x, y), with the light its stars have earned. */
export function paintSkin(ctx: CanvasRenderingContext2D, id: string, x: number, y: number, size: number, time: number, stars = 0): void {
  if (skinImageUrl(id)) {
    starHalo(ctx, x, y - size * 0.08, size * 0.32, time, stars);
    drawSkinPortrait(ctx, id, x, y, size, time);
    starShimmer(ctx, x, y - size * 0.1, size * 0.27, time, stars);
  }
  else drawSprite(ctx, 'hammer/wood', x, y + Math.sin(time * 2) * size * 0.015, size * 0.86);
}

export const rarityClass = (r: SkinRarity): string => `r-${r.toLowerCase()}`;

/** The card face, and the part of it a skin may fill, in the same units. */
const FACE = [100, 130] as const;
const ROOM = [73, 98] as const;
/** The share of its outline a well-filled skin covers: thin ones may stand a little over the room, full ones stay under it. */
const FULL = 0.45;

/** Lays a still over the card by what is drawn in it, so skins look equally large whatever their picture's margins. */
function fitPic(pic: HTMLImageElement, id: string): void {
  const [w, h, x, y, bw, bh, full] = SKIN_BOUNDS[id]?.[0] ?? [320, 320, 30, 20, 260, 280, FULL];
  const even = Math.max(0.94, Math.min(1.09, Math.sqrt(FULL / full)));
  const k = Math.min(ROOM[0] / bw, ROOM[1] / bh) * even;
  const s = pic.style;
  s.width = `${((w * k) / FACE[0]) * 100}%`;
  s.height = `${((h * k) / FACE[1]) * 100}%`;
  s.left = `${50 - (((x + bw / 2) * k) / FACE[0]) * 100}%`;
  s.top = `${50 - (((y + bh / 2) * k) / FACE[1]) * 100}%`;
}

/**
 * A rarity card: backing, the skin, the rendered frame and its name. `locked` shows a silhouette,
 * `small` leaves the name off.
 */
export function cardNode<T extends HTMLElement>(node: T, skin: SkinDef, locked = false, small = false): T {
  node.classList.add('vc', rarityClass(skin.rarity));
  node.classList.toggle('is-locked', locked);
  const face = el('span', 'vc-face');
  const pic = img(skinPic(skin.id), 'vc-pic');
  // the stills travel together and may still be on their way: until then the plain mallet stands in
  const place = (): void => {
    if (!skinImageUrl(skin.id)) return;
    pic.src = skinImageUrl(skin.id);
    fitPic(pic, skin.id);
  };
  if (skinImageUrl(skin.id)) place();
  else void whenStills().then(place);
  face.append(el('i', 'vc-bg'), pic, img(art(`frame-${skin.rarity.toLowerCase()}`), 'vc-frame'));
  node.append(face);
  if (!small) node.append(el('span', 'vc-name', `<b></b><small>${SKIN_RARITY[skin.rarity].label}</small>`));
  const name = node.querySelector('.vc-name b');
  if (name) name.textContent = skin.name;
  return node;
}

const images = new Map<string, HTMLImageElement>();

export function load(url: string): HTMLImageElement {
  let node = images.get(url);
  if (!node) {
    node = new Image();
    node.src = url;
    images.set(url, node);
  }
  return node;
}

/** A cut stone in the colours of a rarity (CSS: --lite, --mid, --edge). Every rarity has a cut of its own, so grey is enough to tell them apart. */
const CUTS: Record<SkinRarity, string> = {
  COMMON: '5,5 19,5 19,19 5,19',
  RARE: '12,3 21,12 12,21 3,12',
  EPIC: '12,2 20.500,7 20.500,17 12,22 3.500,17 3.500,7',
  LEGENDARY: '7,3 17,3 22,9.500 12,22 2,9.500',
  CELESTIAL: '12,1 14.600,8.600 22.500,8.700 16.200,13.500 18.500,21.200 12,16.700 5.500,21.200 7.800,13.500 1.500,8.700 9.400,8.600',
  PRIMORDIAL: '13,1 18,6 23,9 19,14 20,22 12,19 6,23 5,15 1,11 7,8',
};
export const gemSvg = (r: SkinRarity, cls = ''): string => {
  const cut = CUTS[r];
  return `<svg class="vg ${rarityClass(r)} ${cls}" viewBox="0 0 24 24" aria-hidden="true"><polygon class="vg-a" points="${cut}"/>`
    + `<g transform="translate(12 12) scale(.56) translate(-12 -12)"><polygon class="vg-b" points="${cut}"/></g><path class="vg-c" d="M7.500 9.500l3-3.500 2.500.5-4 4z"/></svg>`;
};
