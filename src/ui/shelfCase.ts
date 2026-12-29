/**
 * Pictures of the crystal cabinet: a crystal on its shelf, the dark shape of one not found yet, the great one on
 * its card that turns with the finger, the Radiant lamp, and the art of the cabinet itself. Everything is painted
 * once; from then on only transforms and opacity move.
 */
import { drawCrystal } from '../render/crystalArt';
import { CRYSTAL_TIPS } from '../render/crystalMeta';
import { spriteArrived, spriteUrl } from '../render/sprites';
import { getTier } from '../data/catalog';
import { rgb } from '../render/geodeUtil';
import type { CrystalDef } from '../shared/types';
import { el, reducedMotion } from './dom';

/** The rendered case, niches, rings and tongs come in a pack; shelf.css draws a plain cabinet until they are here. */
if (typeof document !== 'undefined') {
  for (const name of ['case', 'lit', 'stand', 'ring1', 'ring2', 'ring3', 'tongs', 'caustic']) {
    void spriteArrived(`crystal/cabinet_${name}`).then((url) => {
      if (!url) return;
      document.documentElement.style.setProperty(`--cb-${name}`, `url("${url}")`);
      document.documentElement.classList.add('has-cabinet');
    });
  }
}

const pictures = new Map<string, HTMLImageElement>();

/** Runs `then` with the picture, decoded. */
function withPicture(url: string, then: (img: HTMLImageElement) => void, missing: () => void): void {
  if (!url) return missing();
  let img = pictures.get(url);
  if (!img) {
    img = new Image();
    img.src = url;
    pictures.set(url, img);
  }
  const ready = img;
  // decoded off the main thread: a whole shelf decoded while it is painted holds the page up
  void ready.decode().then(() => then(ready), () => (ready.naturalWidth > 0 ? then(ready) : missing()));
}

/** Without its picture a crystal is drawn, once. */
function drawn(c: CrystalDef, node: HTMLCanvasElement, locked: boolean): void {
  const g = node.getContext('2d');
  if (g) drawCrystal(g, c, node.width / 2, node.height / 2, node.width * 0.92, 0, { locked });
}

function picture(c: CrystalDef, url: string, cls: string, px: number, lazy: boolean): HTMLElement {
  const img = el('img', cls);
  if (lazy) img.loading = 'lazy';
  img.decoding = 'async';
  img.alt = '';
  img.draggable = false;
  img.onerror = () => {
    const node = el('canvas', cls);
    node.width = node.height = px;
    drawn(c, node, false);
    img.replaceWith(node);
  };
  img.src = url;
  return img;
}

const smallUrl = (c: CrystalDef): string => spriteUrl(`crystal/${c.id}`) ?? '';
const largeUrl = (c: CrystalDef): string => spriteUrl(`crystal/hero/${c.id}`) ?? smallUrl(c);

/** `hex` on its way to black (k below 0) or white (above 0). */
const shadeOf = (hex: string, k: number): string => `rgb(${rgb(hex).map((v) => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)).join(',')})`;

/** The shape alone, cut out of the light behind it: a bright edge where the lamp catches it, in the colours of its place. */
function shape(c: CrystalDef, url: string, cls: string, px: number): HTMLCanvasElement {
  const node = el('canvas', cls);
  node.width = node.height = px;
  withPicture(url, (img) => {
    const g = node.getContext('2d');
    if (!g) return;
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, px, px);
    const place = getTier(c.tier).accent;
    // multiplied by itself, its soft glow falls away and only the hard outline is left
    g.globalCompositeOperation = 'destination-in';
    for (let i = 0; i < 5; i++) g.drawImage(img, 0, 0, px, px);
    g.globalCompositeOperation = 'source-atop';
    const dark = g.createLinearGradient(0, 0, 0, px);
    dark.addColorStop(0, shadeOf(place, -0.68));
    dark.addColorStop(1, shadeOf(place, -0.9));
    g.globalAlpha = 0.93;
    g.fillStyle = dark;
    g.fillRect(0, 0, px, px);
    g.globalAlpha = 0.13;
    g.fillStyle = c.color;
    g.fillRect(0, 0, px, px);
    // the light behind it: the same shape in the light of its place, a hair larger, under the dark one
    const rim = document.createElement('canvas');
    rim.width = rim.height = px;
    const r = rim.getContext('2d');
    if (!r) return;
    r.drawImage(node, 0, 0);
    r.globalCompositeOperation = 'source-in';
    const pale = r.createLinearGradient(0, 0, 0, px);
    pale.addColorStop(0, shadeOf(place, 0.72));
    pale.addColorStop(1, shadeOf(place, 0.1));
    r.fillStyle = pale;
    r.fillRect(0, 0, px, px);
    g.globalCompositeOperation = 'destination-over';
    g.globalAlpha = 0.85;
    const d = px / 110;
    for (const [x, y] of [[-d, -d], [d, -d], [0, -d * 1.5]] as const) g.drawImage(rim, x, y);
  }, () => drawn(c, node, true));
  return node;
}

/** A crystal in its niche: up to 100 px, so 300 real ones. The pictures of rows far below are fetched when they come near. */
export function specimenPic(c: CrystalDef, mine: boolean): HTMLElement {
  if (!mine) return shape(c, smallUrl(c), 'cb-pic is-dark', 256);
  return picture(c, smallUrl(c), 'cb-pic', 256, true);
}

export interface TurningCrystal {
  node: HTMLElement;
  /** The layer the plain picture hangs in: the card swaps it for the Radiant one. */
  face: HTMLElement;
}

/**
 * The light that turns over the great crystal: a band that wanders through the stone, cut to the picture's own shape by
 * a mask that never moves, and sparks that jump from one of its points to the next. Only transforms and opacity run.
 */
export function playLight(c: CrystalDef, holder: HTMLElement): void {
  if (reducedMotion()) return;
  const url = largeUrl(c);
  if (url) {
    const cut = el('div', 'cb-sweep', '<i></i>');
    cut.style.webkitMaskImage = cut.style.maskImage = `url("${url}")`;
    holder.appendChild(cut);
  }
  const tips = CRYSTAL_TIPS[c.id] ?? [];
  tips.slice(0, 4).forEach(([x, y], i, all) => {
    const spark = el('i', 'cb-spark');
    spark.style.left = `${50 + x * 47}%`;
    spark.style.top = `${50 + y * 47}%`;
    spark.style.animationDelay = `${0.5 + (i * 5.2) / all.length}s`;
    holder.appendChild(spark);
  });
}

/** The great crystal on its card. Two layers, gem and shadow, lean against each other under the finger. */
export function turningCrystal(c: CrystalDef, mine: boolean): TurningCrystal {
  const node = el('div', `cb-turn${mine ? ' is-mine' : ''}`);
  const shade = el('i', 'cb-shade');
  const pool = mine ? el('div', 'cb-pool', '<i></i><i></i>') : null;
  const face = el('div', 'cb-face');
  if (mine) {
    // in a box of its own: the card takes it off and on again
    const holder = el('div', 'cb-holder');
    // the same stone once more, a little further back: as it turns, its edge shows and it has a body
    if (largeUrl(c) && !reducedMotion()) holder.appendChild(picture(c, largeUrl(c), 'cb-big cb-back', 480, false));
    holder.appendChild(picture(c, largeUrl(c), 'cb-big', 480, false));
    playLight(c, holder);
    face.appendChild(holder);
  } else face.appendChild(shape(c, largeUrl(c), 'cb-big is-dark', 480));
  if (pool) {
    pool.style.setProperty('--gem', c.color);
    node.appendChild(pool);
  }
  node.append(shade, face);

  const lean = (x: number, y: number): void => {
    face.style.transform = `rotateY(${(x * 26).toFixed(1)}deg) rotateX(${(-y * 14).toFixed(1)}deg) translate3d(${(x * 7).toFixed(1)}px,${(y * 3).toFixed(1)}px,0)`;
    shade.style.transform = `translate3d(${(-x * 12).toFixed(1)}px,0,0)`;
  };
  let id = -1;
  let fromX = 0;
  let fromY = 0;
  const clamp = (v: number): number => Math.max(-1, Math.min(1, v));
  node.addEventListener('pointerdown', (ev) => {
    if (id !== -1 || reducedMotion()) return;
    id = ev.pointerId;
    fromX = ev.clientX;
    fromY = ev.clientY;
    node.setPointerCapture?.(ev.pointerId);
    node.classList.add('is-held');
  });
  node.addEventListener('pointermove', (ev) => {
    if (ev.pointerId === id) lean(clamp((ev.clientX - fromX) / 90), clamp((ev.clientY - fromY) / 90));
  });
  const end = (ev: PointerEvent): void => {
    if (ev.pointerId !== id) return;
    id = -1;
    node.classList.remove('is-held');
    face.style.transform = shade.style.transform = '';
  };
  node.addEventListener('pointerup', end);
  node.addEventListener('pointercancel', end);
  return { node, face };
}

const HUES = ['#FF6B6B', '#FFB13D', '#FFE45C', '#4FE08C', '#43C7FF', '#C58BFF'];

/** The Radiant lamp at the end of a row: a cut prism of six pieces, each lit by one Radiant of the place. */
export function prism(lit: readonly boolean[]): string {
  const at = (i: number, r: number): string => {
    const a = ((i * 60 - 90) * Math.PI) / 180;
    return `${(20 + Math.cos(a) * r).toFixed(1)} ${(20 + Math.sin(a) * r).toFixed(1)}`;
  };
  const full = lit.every(Boolean);
  const pieces = lit.map((on, i) =>
    `<path d="M${at(i, 6)}L${at(i, 17)}L${at(i + 1, 17)}L${at(i + 1, 6)}Z" fill="${on ? HUES[i] : '#0C3B3E'}" stroke="${on ? '#FFF8E0' : '#2C6A68'}" stroke-width="0.9" stroke-linejoin="round"/>` +
    (on ? `<path d="M${at(i, 11)}L${at(i, 17)}L${at(i + 1, 17)}Z" fill="#fff" opacity="0.4"/>` : '')).join('');
  return `<svg class="cb-prism" viewBox="0 0 40 40" aria-hidden="true">${pieces}<path d="M${[0, 1, 2, 3, 4, 5].map((i) => at(i, 6)).join('L')}Z" fill="${full ? '#FFFDF0' : '#174F50'}" stroke="${full ? '#fff' : '#3B7F7A'}" stroke-width="0.9"/></svg>`;
}

const SEEN_KEY = 'geode_shelf_seen';
let memory: string | null = null;

/**
 * Finds that have never stood on the shelf before; asking puts them there. Kept beside the save, not in it: if it is
 * lost, a crystal is merely set down again. A collection older than this list counts as seen.
 */
export function freshFinds(found: readonly string[]): Set<string> {
  let known = memory;
  try {
    known = window.localStorage.getItem(SEEN_KEY) ?? memory;
  } catch {
    // no storage: this visit remembers
  }
  memory = found.join();
  try {
    window.localStorage.setItem(SEEN_KEY, memory);
  } catch {
    // as above
  }
  if (known === null) return new Set(found.length <= 2 ? found : []);
  const old = new Set(known.split(','));
  return new Set(found.filter((id) => !old.has(id)));
}
