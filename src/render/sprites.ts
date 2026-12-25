/// <reference types="vite/client" />
/**
 * Pre-rendered 3D sprites (src/assets/<group>/<name>.webp). The first screen's are inlined into the
 * page; the rest are files beside it, in art/ (see vite.art.ts). Every caller must cope with a
 * sprite that is missing or not decoded yet.
 */
import { beside, inlined } from 'virtual:art';

const urls = new Map<string, string>(Object.entries(inlined));
for (const name of beside) urls.set(name, `art/${name}.webp`);
const images = new Map<string, HTMLImageElement>();

/** A URL for DOM use, e.g. spriteUrl('icon/coin'). */
export const spriteUrl = (name: string): string | undefined => urls.get(name);

const RETRY_MS = [1_500, 6_000, 20_000];

/** Starts fetching a picture. One that fails to arrive is asked for a few more times. */
function load(name: string): HTMLImageElement | null {
  let img = images.get(name);
  if (img) return img;
  const url = urls.get(name);
  if (!url || typeof Image === 'undefined') return null;
  img = new Image();
  img.decoding = 'async';
  let tries = 0;
  img.onerror = () => {
    const wait = RETRY_MS[tries++];
    if (wait !== undefined && !url.startsWith('data:')) setTimeout(() => (img!.src = `${url}?again=${tries}`), wait);
  };
  img.src = url;
  images.set(name, img);
  return img;
}

/** The decoded image, or null while it is missing or still loading. */
export function sprite(name: string): HTMLImageElement | null {
  const img = load(name);
  return img && img.complete && img.naturalWidth > 0 ? img : null;
}

/** The small renders are 256px: past this many device pixels they start to look soft. */
const SHARP_FROM = 300;
/** <group>/<name> may have a larger double at <group>/hero/<name>. */
const heroOf = (name: string): string => name.replace('/', '/hero/');

/** The best render of `name` for a `px` device pixel square: the small one until the large has decoded. */
export function sharpSprite(name: string, px: number): HTMLImageElement | null {
  return (px > SHARP_FROM ? sprite(heroOf(name)) : null) ?? sprite(name);
}

/** Draw centred on (x, y). False when not ready, so the caller can draw a fallback. */
export function drawSprite(
  ctx: CanvasRenderingContext2D, name: string, x: number, y: number, w: number, h: number = w,
): boolean {
  let img: HTMLImageElement | null;
  if (urls.has(heroOf(name))) {
    const m = ctx.getTransform();
    img = sharpSprite(name, Math.max(Math.abs(w) * Math.hypot(m.a, m.b), Math.abs(h) * Math.hypot(m.c, m.d)));
  } else img = sprite(name);
  if (!img) return false;
  ctx.drawImage(img, x - w / 2, y - h / 2, w, h);
  return true;
}

/**
 * Start decoding sprites (those whose name starts with one of the prefixes). The large doubles are
 * left out: they cost memory, so they decode when something first draws that big.
 */
export function preloadSprites(...prefixes: string[]): Promise<void> {
  const wanted = [...urls.keys()].filter((n) => !n.includes('/hero/') && prefixes.some((p) => n.startsWith(p)));
  return Promise.all(wanted.map((name) => load(name)?.decode().catch(() => undefined))).then(() => undefined);
}

const AT_ONCE = 3;

/**
 * Fetch every other picture in the background, a few at a time and `first` before the rest, so a
 * screen opened later finds its art already here. Only the bytes are fetched: nothing is decoded.
 */
export function warmSprites(first: string[] = []): void {
  const rank = (n: string): number => {
    const i = first.findIndex((p) => n.startsWith(p));
    return i < 0 ? first.length : i;
  };
  const queue = beside.filter((n) => !images.has(n) && !n.includes('/hero/')).sort((a, b) => rank(a) - rank(b));
  const next = (): void => {
    const name = queue.shift();
    const img = name && load(name);
    if (!name) return;
    if (!img || img.complete) return next();
    img.addEventListener('load', next, { once: true });
    img.addEventListener('error', next, { once: true });
  };
  for (let i = 0; i < AT_ONCE; i++) next();
}

/** Let go of pictures that will not be drawn again soon, so their decoded copies can be freed. */
export function dropSprites(prefix: string): void {
  for (const name of [...images.keys()]) if (name.startsWith(prefix)) images.delete(name);
}
