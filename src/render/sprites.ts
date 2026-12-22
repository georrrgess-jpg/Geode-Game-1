/// <reference types="vite/client" />
/**
 * Pre-rendered 3D sprites (src/assets/<group>/<name>.webp), inlined into the single-file
 * build. Every caller must cope with a sprite that is missing or not decoded yet.
 */
const files = import.meta.glob('../assets/**/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<
  string,
  string
>;

const urls = new Map<string, string>(
  Object.entries(files).map(([path, url]) => [path.replace('../assets/', '').replace('.webp', ''), url]),
);
const images = new Map<string, HTMLImageElement>();

/** Data URL for DOM use, e.g. spriteUrl('icon/coin'). */
export const spriteUrl = (name: string): string | undefined => urls.get(name);

/** The decoded image, or null while it is missing or still loading. */
export function sprite(name: string): HTMLImageElement | null {
  let img = images.get(name);
  if (!img) {
    const url = urls.get(name);
    if (!url || typeof Image === 'undefined') return null;
    img = new Image();
    img.decoding = 'async';
    img.src = url;
    images.set(name, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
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
 * Start decoding sprites (all, or those whose name starts with one of the prefixes). The large
 * doubles are left out: they cost memory, so they decode when something first draws that big.
 */
export function preloadSprites(...prefixes: string[]): Promise<void> {
  const wanted = [...urls.keys()].filter(
    (n) => !n.includes('/hero/') && (!prefixes.length || prefixes.some((p) => n.startsWith(p))),
  );
  return Promise.all(
    wanted.map((name) => {
      sprite(name);
      return images.get(name)?.decode().catch(() => undefined);
    }),
  ).then(() => undefined);
}
