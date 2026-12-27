/// <reference types="vite/client" />
/**
 * Pre-rendered 3D sprites (src/assets/<group>/<name>.webp). The first screen's are inlined into the
 * page; the rest come from art/ beside it, as single files or in packs (see vite.art.ts). Every caller
 * must cope with a sprite that is missing or not decoded yet.
 */
import { beside, inlined, packs } from 'virtual:art';
import { fetchPack } from '../shared/pack';

const urls = new Map<string, string>(Object.entries(inlined));
for (const name of beside) urls.set(name, `art/${name}.webp`);
const packOf = new Map<string, string>();
for (const [pack, list] of Object.entries(packs)) for (const name of list) packOf.set(name, pack);
const images = new Map<string, HTMLImageElement>();
const names = new WeakMap<object, string>();
const opened = new Map<string, Promise<void>>();

/**
 * A URL for DOM use, e.g. spriteUrl('icon/coin'). A packed picture (<owner>_<part>, rocks, workshop
 * pieces) has none until its pack has arrived: those are for the canvas, or wait for loadPack().
 */
export const spriteUrl = (name: string): string | undefined => urls.get(name);

/** Does the art exist at all, arrived or not? */
export const hasSprite = (name: string): boolean => urls.has(name) || packOf.has(name);

/** The name a picture from sprite() was asked for by. */
export const spriteName = (img: object): string | undefined => names.get(img);

/** Fetch a pack, e.g. loadPack('skins-phoenix'). Settles once its pictures have URLs, or cannot have them. */
export function loadPack(pack: string): Promise<void> {
  let job = opened.get(pack);
  if (!job) {
    job = fetchPack(`art/pack/${pack}.json`, 'image/webp').then((list) => {
      for (const [name, url] of Object.entries(list)) {
        urls.set(name, url);
        const img = images.get(name);
        if (img) img.src = url;
      }
    }, () => {
      opened.delete(pack); // the next one who wants it asks again
    });
    opened.set(pack, job);
  }
  return job;
}

const RETRY_MS = [1_500, 6_000, 20_000];

/** Starts fetching a picture. One that fails to arrive is asked for a few more times. */
function load(name: string): HTMLImageElement | null {
  let img = images.get(name);
  if (img) return img;
  const url = urls.get(name);
  const pack = packOf.get(name);
  if ((!url && !pack) || typeof Image === 'undefined') return null;
  img = new Image();
  img.decoding = 'async';
  images.set(name, img);
  names.set(img, name);
  if (url) {
    let tries = 0;
    img.onerror = () => {
      const wait = RETRY_MS[tries++];
      if (wait !== undefined && !/^(data|blob):/.test(url)) setTimeout(() => (img!.src = `${url}?again=${tries}`), wait);
    };
    img.src = url;
  } else void loadPack(pack!);
  return img;
}

/** Settles when the picture can be drawn without a pause, or cannot be had. */
async function decoded(name: string): Promise<void> {
  const img = load(name);
  if (!img) return;
  if (!img.src) await loadPack(packOf.get(name)!);
  await img.decode().catch(() => undefined);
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
  if (hasSprite(heroOf(name))) {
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
  const wanted = [...new Set([...urls.keys(), ...packOf.keys()])].filter((n) => !n.includes('/hero/') && prefixes.some((p) => n.startsWith(p)));
  return Promise.all(wanted.map(decoded)).then(() => undefined);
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
  const single = beside.filter((n) => !images.has(n) && !n.includes('/hero/')).map((n) => ({ at: rank(n), pack: '', name: n }));
  const packed = Object.entries(packs).filter(([p]) => !opened.has(p)).map(([pack, list]) => ({ at: rank(list[0]!), pack, name: '' }));
  const queue = [...single, ...packed].sort((a, b) => a.at - b.at);
  const next = (): void => {
    const one = queue.shift();
    if (!one) return;
    if (one.pack) return void loadPack(one.pack).then(next);
    const img = load(one.name);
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
