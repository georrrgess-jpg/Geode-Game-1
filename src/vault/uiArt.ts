/** Pictures shared by the vault screens: the skins' stills, the rarity cards and the Blender sprites. */
import { drawSprite, spriteUrl } from '../render/sprites';
import { el } from '../ui/dom';
import { drawSkinPortrait, skinImageUrl } from './skinArt';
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

/** Card backing colours, centre then edge. */
export const BACKING: Record<SkinRarity, [string, string]> = {
  COMMON: ['#8d9aa8', '#3c4350'],
  RARE: ['#3f9dff', '#0c2f72'],
  EPIC: ['#b05cf5', '#3b1066'],
  LEGENDARY: ['#ffb62e', '#8a3a06'],
  CELESTIAL: ['#ff8ccb', '#2a1a6a'],
  PRIMORDIAL: ['#ff4a3d', '#120a08'],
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
  face.append(el('i', 'vc-bg'), img(skinPic(skin.id), 'vc-pic'));
  const frame = art(`frame-${skin.rarity.toLowerCase()}`);
  // while a rarity has no rendered frame the style sheet draws one
  face.append(frame ? img(frame, 'vc-frame') : el('i', 'vc-frame vc-rim'));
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

/** Obsidian between two lines of white gold, a stone in every corner: .vc-rim in vault.css for the canvas cards. */
function drawRim(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const line = (inset: number, width: number, color: string): void => {
    ctx.strokeStyle = color;
    ctx.lineWidth = w * width;
    ctx.beginPath();
    ctx.roundRect(w * inset, w * inset, w * (1 - 2 * inset), h - w * 2 * inset, w * Math.max(0.05, 0.13 - inset));
    ctx.stroke();
  };
  line(0.06, 0.1, '#120a08');
  line(0.022, 0.018, '#fff3d0');
  line(0.112, 0.018, '#ffb42e');
  const at = w * 0.086;
  for (const [x, y, color] of [[at, at, '#ff4a3d'], [w - at, at, '#ffe14a'], [w - at, h - at, '#4a9bff'], [at, h - at, '#4dea7a']] as const) {
    const r = w * 0.072;
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r, y);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r, y);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = '#fff3d0';
    ctx.lineWidth = w * 0.02;
    ctx.stroke();
  }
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
  const url = art(`frame-${skin.rarity.toLowerCase()}`);
  const frame = url ? load(url) : null;
  if (!frame) drawRim(ctx, w, h);
  else if (frame.complete && frame.naturalWidth) ctx.drawImage(frame, 0, 0, w, h);
  return c;
}

/** The face-down card on the reel: teal and brass like the doors, its rim lit in what the find truly is. */
export function backBitmap(rarity: SkinRarity, w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const plate = (inset: number, fill: string | CanvasGradient): void => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(w * inset, w * inset, w * (1 - inset * 2), h - w * inset * 2, w * Math.max(0.03, 0.12 - inset));
    ctx.fill();
  };
  let rim: string | CanvasGradient = SKIN_RARITY[rarity].color;
  if (rarity === 'CELESTIAL') {
    rim = ctx.createLinearGradient(0, 0, w, h);
    ['#ff7ec0', '#ffd27a', '#8dffc4', '#6fd8ff', '#b59bff'].forEach((color, i) => (rim as CanvasGradient).addColorStop(i / 4, color));
  }
  plate(0, '#2b1a14');
  plate(0.025, rim);
  plate(0.075, '#2b1a14');
  plate(0.09, '#e0a83a');
  const g = ctx.createRadialGradient(w / 2, h * 0.45, w * 0.05, w / 2, h / 2, h * 0.6);
  g.addColorStop(0, '#36d6c2');
  g.addColorStop(1, '#0a4f52');
  plate(0.125, g);
  const key = load(art('key'));
  if (key.complete && key.naturalWidth) {
    const s = Math.min((w * 0.62) / key.naturalWidth, (h * 0.56) / key.naturalHeight);
    ctx.drawImage(key, (w - key.naturalWidth * s) / 2, (h - key.naturalHeight * s) / 2, key.naturalWidth * s, key.naturalHeight * s);
  }
  return c;
}
