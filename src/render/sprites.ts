/// <reference types="vite/client" />
/**
 * Pre-rendered 3D sprites (src/assets/<group>/<name>.webp). The first screen's are inlined into the
 * page; the rest come from art/ beside it, as single files or in packs (see vite.art.ts). Every caller
 * must cope with a sprite that is missing or not decoded yet.
 */
import { beside, inlined, packs } from 'virtual:art';
import { blobUrl, fetchRaw } from '../shared/pack';

const urls = new Map<string, string>(Object.entries(inlined));
for (const name of beside) urls.set(name, `art/${name}.webp`);
const packOf = new Map<string, string>();
for (const [pack, list] of Object.entries(packs)) for (const name of list) packOf.set(name, pack);
/** Packed pictures that have arrived as text. Each becomes an address when somebody first asks for it. */
const texts = new Map<string, string>();
const images = new Map<string, HTMLImageElement>();
/** Pictures being decoded off the frame: not handed out until they can be drawn without a pause. */
const decoding = new WeakMap<HTMLImageElement, Promise<void>>();
/** Those that were drawn or decoded, and so may hold a full-size copy in memory. */
const unpacked = new Set<string>();
const names = new WeakMap<object, string>();
const opened = new Map<string, Promise<void>>();
/** Packs that did not come after every try: whoever waits for one gets a drawing at once while it is asked for again. */
const lost = new Set<string>();

/**
 * A URL for DOM use, e.g. spriteUrl('icon/coin'). A packed picture (<owner>_<part>, rocks, workshop
 * pieces) has none until its pack has arrived: those are for the canvas, or wait for loadPack().
 */
export function spriteUrl(name: string): string | undefined {
  const url = urls.get(name);
  if (url !== undefined) return url;
  const text = texts.get(name);
  if (text === undefined) return undefined;
  const made = blobUrl(text, 'image/webp');
  texts.delete(name);
  urls.set(name, made);
  return made;
}

/** Does the art exist at all, arrived or not? */
export const hasSprite = (name: string): boolean => urls.has(name) || packOf.has(name);

/** The name a picture from sprite() was asked for by. */
export const spriteName = (img: object): string | undefined => names.get(img);

/** Fetch a pack, e.g. loadPack('skins-phoenix'). Settles once spriteUrl() knows its pictures, or cannot have them. */
export function loadPack(pack: string): Promise<void> {
  let job = opened.get(pack);
  if (!job) {
    job = fetchRaw(`art/pack/${pack}.json`).then((list) => {
      for (const [name, text] of Object.entries(list)) {
        texts.set(name, text);
        const img = images.get(name);
        if (img) show(img, spriteUrl(name)!);
      }
    }, () => {
      opened.delete(pack); // the next one who wants it asks again
      lost.add(pack);
    });
    opened.set(pack, job);
  }
  return job;
}

/** The address of a picture once it can be had: at once, or when its pack has arrived. Undefined if there is none. */
export async function spriteArrived(name: string): Promise<string | undefined> {
  const pack = packOf.get(name);
  if (!urls.has(name) && pack) {
    const job = loadPack(pack);
    if (!lost.has(pack) || !standIn(name)) await job;
  }
  return spriteUrl(name) ?? standIn(name);
}

/** Draws a picture whose pack cannot be had (standin.ts). */
let standIn: (name: string) => string | undefined = () => undefined;
export const drawWith = (fn: typeof standIn): void => void (standIn = fn);

const RETRY_MS = [1_500, 6_000, 20_000];

/** Give a wanted picture its address and decode it away from the frame. */
function show(img: HTMLImageElement, url: string): void {
  img.src = url;
  if (typeof img.decode !== 'function') return;
  decoding.set(img, img.decode().catch(() => undefined).then(() => void decoding.delete(img)));
}

/**
 * Starts fetching a picture. One that fails to arrive is asked for a few more times. With `ahead` only
 * the bytes are fetched: nobody is waiting to draw it.
 */
function load(name: string, ahead = false): HTMLImageElement | null {
  let img = images.get(name);
  if (img) return img;
  const url = spriteUrl(name);
  const pack = packOf.get(name);
  if ((!url && !pack) || typeof Image === 'undefined') return null;
  img = new Image();
  img.decoding = 'async';
  images.set(name, img);
  names.set(img, name);
  if (url) {
    let tries = 0;
    img.onerror = () => {
      // (a trophy is worn as a css background, which cannot say that its file never came)
      if (name.startsWith('titan/trophy')) urls.set(name, standIn(name) ?? url);
      const wait = RETRY_MS[tries++];
      if (wait !== undefined && !/^(data|blob):/.test(url)) setTimeout(() => (img!.src = `${url}?again=${tries}`), wait);
    };
    img.onload = () => {
      if (tries > 0 && !img!.src.startsWith('data:image/svg')) urls.set(name, img!.src);
    };
    if (ahead) img.src = url;
    else show(img, url);
  } else void loadPack(pack!);
  if (name.includes('/hero/')) heroes.add(name);
  return img;
}

/** Settles when the picture can be drawn without a pause, or cannot be had. */
async function decoded(name: string): Promise<void> {
  const img = load(name);
  if (!img) return;
  if (!img.src) await loadPack(packOf.get(name)!);
  await (decoding.get(img) ?? img.decode().catch(() => undefined));
  if (images.get(name) === img) unpacked.add(name);
}

/** The decoded image, or null while it is missing or still loading. */
export function sprite(name: string): HTMLImageElement | null {
  const img = load(name);
  if (!img || !img.complete || img.naturalWidth === 0 || decoding.has(img)) return null;
  unpacked.add(name);
  return img;
}

/** The small renders are 256px: past this many device pixels they start to look soft. */
const SHARP_FROM = 300;
/** <group>/<name> may have a larger double at <group>/hero/<name>. */
const doubles = new Map<string, string>();
const heroOf = (name: string): string => {
  let hero = doubles.get(name);
  if (!hero) doubles.set(name, (hero = name.replace('/', '/hero/')));
  return hero;
};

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
  // (the hammers' turntables weigh 12 MB each unpacked, and every buddy is fifteen parts: only who names them gets them)
  const heavy = (n: string, p: string): boolean => /^(hammer|buddy)\//.test(n) && n.includes('_') && !p.includes('_');
  const wanted = [...new Set([...urls.keys(), ...packOf.keys()])]
    .filter((n) => !n.includes('/hero/') && prefixes.some((p) => n.startsWith(p) && !heavy(n, p)));
  return inSlices(wanted, decoded);
}

/** Making the address of a packed picture takes up to a millisecond: a large group is begun over several tasks. */
const SLICE_MS = 5;
async function inSlices(list: string[], work: (name: string) => Promise<void>): Promise<void> {
  const jobs: Array<Promise<void>> = [];
  let began = performance.now();
  for (const name of list) {
    if (performance.now() - began > SLICE_MS) {
      await pause();
      began = performance.now();
    }
    jobs.push(work(name));
  }
  await Promise.all(jobs);
}
/** Lets a frame through. */
const pause = (): Promise<void> => new Promise((go) => setTimeout(go, 4));

/**
 * The bench keeps its pictures. Every other group (a name or the start of one, such as 'dig/') is kept
 * while its screen is open and let go a while after, so a short look elsewhere costs nothing.
 */
const held = new Map<string, ReturnType<typeof setTimeout> | null>();

/** Whatever of the group has been decoded stays until release(). */
export function hold(group: string): void {
  const leaving = held.get(group);
  if (leaving) clearTimeout(leaving);
  held.set(group, null);
}

/** Decode a group and keep it until release(). Settles when it can be drawn. */
export function keep(group: string): Promise<void> {
  hold(group);
  return preloadSprites(group);
}

/** The screen that needed the group has closed. What is `inUse` when the time is up stays, such as the skin worn on the bench. */
export function release(group: string, afterSeconds = 30, inUse: (name: string) => boolean = () => false): void {
  const leaving = held.get(group);
  if (leaving) clearTimeout(leaving);
  held.set(group, setTimeout(() => {
    held.delete(group);
    // what somebody else keeps under a narrower name stays: 'hammer/' goes, the turntable on the stand does not
    const others = [...held].filter(([, timer]) => timer === null).map(([name]) => name);
    dropSprites(group, (name) => inUse(name) || others.some((g) => name.startsWith(g)));
  }, afterSeconds * 1000));
}

/** Large doubles kept at once: they weigh about ten times as much as the small ones. */
const HEROES = 6;

/** Kept in the order they were asked for. */
const heroes = {
  names: [] as string[],
  add(name: string): void {
    const at = this.names.indexOf(name);
    if (at >= 0) this.names.splice(at, 1);
    this.names.push(name);
    while (this.names.length > HEROES) dropSprites(this.names.shift()!);
  },
};

const canvases = new Set<WeakRef<HTMLCanvasElement>>();

/** Count a canvas that is kept for a while in weight(). */
export function tally(canvas: HTMLCanvasElement): HTMLCanvasElement {
  if (typeof WeakRef === 'function') canvases.add(new WeakRef(canvas));
  return canvas;
}

/** Megabytes held as decoded pictures, and as the canvases that were tallied. */
export function weight(): { pictures: number; canvases: number } {
  let pictures = 0;
  for (const name of unpacked) {
    const img = images.get(name);
    if (img) pictures += img.naturalWidth * img.naturalHeight * 4;
  }
  let drawn = 0;
  for (const ref of canvases) {
    const c = ref.deref();
    if (c) drawn += c.width * c.height * 4;
    else canvases.delete(ref);
  }
  return { pictures: pictures / 1e6, canvases: drawn / 1e6 };
}

/** Name and megabytes of every decoded picture, heaviest first: for tests and for looking things up. */
export const heaviest = (): Array<[string, number]> =>
  [...unpacked].map((n): [string, number] => [n, ((images.get(n)?.naturalWidth ?? 0) * (images.get(n)?.naturalHeight ?? 0) * 4) / 1e6])
    .sort((a, b) => b[1] - a[1]);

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
    if (one.pack) return void loadPack(one.pack).then(() => (unpackQuietly(packs[one.pack]!), next()));
    const img = load(one.name, true);
    if (!img || img.complete) return next();
    img.addEventListener('load', next, { once: true });
    img.addEventListener('error', next, { once: true });
  };
  for (let i = 0; i < AT_ONCE; i++) next();
}

/**
 * Gives packed pictures their address, a few in each quiet moment. A page that shows sixty of them then opens
 * without doing it all in the frame of the tap.
 */
const quiet: string[] = [];
function unpackQuietly(names: readonly string[]): void {
  const asleep = quiet.length === 0;
  quiet.push(...names);
  if (asleep) later();
}
function unpackSome(left?: IdleDeadline): void {
  const until = performance.now() + Math.min(4, left?.timeRemaining() ?? 2);
  do {
    const name = quiet.shift();
    if (name === undefined) return;
    spriteUrl(name);
  } while (performance.now() < until);
  if (quiet.length > 0) later();
}
const later = (): void => void (typeof requestIdleCallback === 'function' ? requestIdleCallback(unpackSome) : setTimeout(unpackSome, 50));

/** Let go of pictures that will not be drawn again soon, so their decoded copies can be freed. */
export function dropSprites(prefix: string, inUse: (name: string) => boolean = () => false): void {
  for (const name of [...images.keys()]) {
    if (!name.startsWith(prefix) || inUse(name) || !images.delete(name)) continue;
    unpacked.delete(name);
  }
}
