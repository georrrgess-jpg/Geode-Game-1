/** Pictures shared by the vault screens: the skins' stills, the rarity cards and the Blender sprites. */
import { drawSprite, spriteUrl } from '../render/sprites';
import { el } from '../ui/dom';
import { drawSkinPortrait, skinImageUrl } from './skinArt';
import { SKIN_RARITY, type SkinDef, type SkinRarity } from './types';

export const art = (name: string): string => spriteUrl(`vault/${name}`) ?? '';

export const img = (src: string, cls: string): HTMLImageElement => {
  const node = el('img', cls);
  node.src = src;
  node.alt = '';
  node.draggable = false;
  node.decoding = 'async';
  return node;
};

export const keyImg = (cls = 'ico'): string => `<img class="${cls}" alt="" src="${art('key')}">`;

/** Gilding dust: a heap of bright motes. */
export const dustImg = (cls = 'ico'): string =>
  `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 21c2-4 5-8 10-8s8 4 10 8z" fill="#f5a623" stroke="#2b1a14" stroke-width="1.6" stroke-linejoin="round"/><path d="M6 20c1.500-2.500 3.500-4.500 6-4.500" stroke="#fff0b0" stroke-width="1.6" fill="none" stroke-linecap="round"/><path d="M12 2l1.400 3.600L17 7l-3.600 1.400L12 12l-1.400-3.600L7 7l3.600-1.400zM19.500 8l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8zM4.500 9l.7 1.700 1.700.7-1.700.7-.7 1.700-.7-1.700-1.700-.7 1.700-.7z" fill="#ffe27a" stroke="#2b1a14" stroke-width="1" stroke-linejoin="round"/></svg>`;

/** The still of a skin, or the plain wooden mallet while there is none. */
export const skinPic = (id: string): string => skinImageUrl(id) || spriteUrl('hammer/wood') || '';

/** The living portrait, centred on (x, y). */
export function paintSkin(ctx: CanvasRenderingContext2D, id: string, x: number, y: number, size: number, time: number): void {
  if (skinImageUrl(id)) drawSkinPortrait(ctx, id, x, y, size, time);
  else drawSprite(ctx, 'hammer/wood', x, y + Math.sin(time * 2) * size * 0.015, size * 0.86);
}

/** Card backing colours, centre then edge. */
export const BACKING: Record<SkinRarity, [string, string]> = {
  COMMON: ['#8d9aa8', '#3c4350'],
  RARE: ['#3f9dff', '#0c2f72'],
  EPIC: ['#b05cf5', '#3b1066'],
  LEGENDARY: ['#ffb62e', '#8a3a06'],
  CELESTIAL: ['#ff8ccb', '#2a1a6a'],
};

export const rarityClass = (r: SkinRarity): string => `r-${r.toLowerCase()}`;

/**
 * A rarity card: backing, the skin, the rendered frame and its name. `locked` shows a silhouette,
 * `small` leaves the name off.
 */
export function cardNode<T extends HTMLElement>(node: T, skin: SkinDef, locked = false, small = false): T {
  node.classList.add('vc', rarityClass(skin.rarity));
  node.classList.toggle('is-locked', locked);
  const face = el('span', 'vc-face');
  face.append(el('i', 'vc-bg'), img(skinPic(skin.id), 'vc-pic'), img(art(`frame-${skin.rarity.toLowerCase()}`), 'vc-frame'));
  node.append(face);
  if (!small) node.append(el('span', 'vc-name', `<b></b><small>${SKIN_RARITY[skin.rarity].label}</small>`));
  const name = node.querySelector('.vc-name b');
  if (name) name.textContent = skin.name;
  return node;
}

// ---------------------------------------------------------------- canvas cards (the reel)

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

/** Everything the reel draws, decoded before it starts so no frame waits on a picture. */
export function decodeAll(urls: string[]): Promise<unknown> {
  return Promise.all(urls.map((u) => load(u).decode().catch(() => undefined)));
}

/** One rarity card as a bitmap of w x h device pixels, so a frame of the reel is a handful of copies. */
export function cardBitmap(skin: SkinDef, w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const [mid, edge] = BACKING[skin.rarity];
  const g = ctx.createRadialGradient(w / 2, h * 0.42, w * 0.06, w / 2, h / 2, h * 0.62);
  g.addColorStop(0, mid);
  g.addColorStop(1, edge);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(w * 0.09, h * 0.09, w * 0.82, h * 0.82, w * 0.08);
  ctx.fill();
  const pic = load(skinPic(skin.id));
  if (pic.complete && pic.naturalWidth) {
    const s = w * 0.78;
    ctx.drawImage(pic, (w - s) / 2, h * 0.46 - s / 2, s, s);
  }
  const frame = load(art(`frame-${skin.rarity.toLowerCase()}`));
  if (frame.complete && frame.naturalWidth) ctx.drawImage(frame, 0, 0, w, h);
  return c;
}
