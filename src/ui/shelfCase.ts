/**
 * The museum's pictures: a crystal that turns under the finger, its frosted double for one not found
 * yet, and the golden outline of a Radiant still missing. Every picture is painted once; from then on
 * only transforms and opacity move, so the case costs nothing while it stands there.
 */
import { CRYSTAL_TIPS } from '../render/crystalMeta';
import { spriteUrl } from '../render/sprites';
import type { CrystalDef } from '../shared/types';
import { el, reducedMotion } from './dom';

const pictures = new Map<string, HTMLImageElement>();

const urlOf = (c: CrystalDef, large: boolean): string =>
  (large ? spriteUrl(`crystal/hero/${c.id}`) : undefined) ?? spriteUrl(`crystal/${c.id}`) ?? '';

/** Runs `then` with the decoded picture: at once when it is here already. */
function withPicture(url: string, then: (img: HTMLImageElement) => void): void {
  if (!url) return;
  let img = pictures.get(url);
  if (!img) {
    img = new Image();
    img.src = url;
    pictures.set(url, img);
  }
  const ready = img;
  if (ready.complete && ready.naturalWidth > 0) then(ready);
  else ready.addEventListener('load', () => then(ready), { once: true });
}

/** A square canvas painted once its picture has arrived. */
function baked(cls: string, url: string, px: number, paint: (g: CanvasRenderingContext2D, img: HTMLImageElement) => void): HTMLCanvasElement {
  const node = el('canvas', cls);
  node.width = node.height = px;
  withPicture(url, (img) => {
    const g = node.getContext('2d');
    if (!g) return;
    g.imageSmoothingQuality = 'high';
    paint(g, img);
  });
  return node;
}

let blur: HTMLCanvasElement | null = null;

/** Seen through frosted glass: the colours run together and only the outline stays sharp. */
function paintFrost(g: CanvasRenderingContext2D, img: HTMLImageElement, px: number): void {
  blur ??= document.createElement('canvas');
  blur.width = blur.height = 18;
  const s = blur.getContext('2d')!;
  s.drawImage(img, 0, 0, 18, 18);
  for (let i = 0; i < 4; i++) g.drawImage(blur, 0, 0, px, px);
  const veil = g.createLinearGradient(0, 0, px * 0.65, px);
  veil.addColorStop(0, 'rgba(240,255,255,0.72)');
  veil.addColorStop(0.42, 'rgba(176,226,228,0.4)');
  veil.addColorStop(0.7, 'rgba(24,70,78,0.42)');
  veil.addColorStop(1, 'rgba(4,28,34,0.72)');
  g.fillStyle = veil;
  g.fillRect(0, 0, px, px);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(img, 0, 0, px, px);
  // a breath of rime along the upper edge
  g.globalCompositeOperation = 'source-atop';
  g.globalAlpha = 0.16;
  g.drawImage(img, 0, 0, px, px);
}

/** Thumbnails wait their turn, a few a frame, so opening the sheet never stalls on them. */
const waiting: Array<() => void> = [];
let running = false;
function whenQuiet(job: () => void): void {
  waiting.push(job);
  if (running) return;
  running = true;
  const next = (): void => {
    waiting.shift()?.();
    waiting.shift()?.();
    if (waiting.length) requestAnimationFrame(next);
    else running = false;
  };
  window.setTimeout(next, 420);
}

/** A crystal on a shelf: its picture, or its frosted double. `soon` for the ones in plain view. */
export function specimenPic(c: CrystalDef, mine: boolean, cls: string, soon = true): HTMLElement {
  const url = urlOf(c, false);
  if (mine) {
    const img = el('img', cls);
    img.src = url;
    img.alt = '';
    img.draggable = false;
    img.decoding = 'async';
    if (!soon) img.loading = 'lazy';
    return img;
  }
  const node = el('canvas', `${cls} is-frosted`);
  node.width = node.height = soon ? 144 : 88;
  const go = (): void => withPicture(url, (img) => {
    const g = node.getContext('2d');
    if (g) paintFrost(g, img, node.width);
  });
  if (soon) go();
  else whenQuiet(go);
  return node;
}

/** The gold edge of a Radiant nobody has seen yet: the shape stamped wide, its middle taken out. */
export function goldOutline(c: CrystalDef, cls: string): HTMLCanvasElement {
  const px = 220;
  return baked(cls, urlOf(c, false), px, (g, img) => {
    const pad = 9;
    const size = px - pad * 2;
    const ring = (far: number, alpha: number): void => {
      g.globalAlpha = alpha;
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2;
        g.drawImage(img, pad + Math.cos(a) * far, pad + Math.sin(a) * far, size, size);
      }
    };
    ring(8, 0.1);
    ring(3, 1);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-in';
    const gold = g.createLinearGradient(0, 0, px * 0.5, px);
    gold.addColorStop(0, '#FFF6C8');
    gold.addColorStop(0.45, '#FFC93C');
    gold.addColorStop(1, '#C9790E');
    g.fillStyle = gold;
    g.fillRect(0, 0, px, px);
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 3; i++) g.drawImage(img, pad, pad, size, size);
    // a hint of a body inside, so that it reads as a thing and not as a wire
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 0.16;
    g.drawImage(img, pad, pad, size, size);
  });
}

/** Mixes the gem's own colour towards black for the sides that only show when it is turned. */
function sideOf(c: CrystalDef): string {
  const n = parseInt(c.color.slice(1), 16);
  const part = (v: number, to: number): number => Math.round(v * 0.42 + to * 0.58);
  return `rgb(${part((n >> 16) & 255, 26)},${part((n >> 8) & 255, 16)},${part(n & 255, 40)})`;
}

export interface TurningCrystal {
  /** Everything that stands in the case. */
  node: HTMLElement;
  body: HTMLElement;
  mirror: HTMLElement;
}

/** The great crystal: a few layers deep, so that it has sides, with a light that slides across it. */
export function turningCrystal(c: CrystalDef, mine: boolean): TurningCrystal {
  const url = urlOf(c, true);
  const node = el('div', 'mu-stand');
  const mirror = el('div', 'mu-mirror');
  const body = el('div', 'mu-body');
  const sway = el('div', 'mu-sway');
  const turned = el('div', 'mu-sway');
  if (mine) {
    for (let i = 3; i >= 1; i--) {
      const side = baked('mu-side', url, 150, (g, img) => {
        g.drawImage(img, 0, 0, 150, 150);
        g.globalCompositeOperation = 'source-atop';
        g.fillStyle = sideOf(c);
        g.globalAlpha = 0.82;
        g.fillRect(0, 0, 150, 150);
      });
      side.style.transform = `translateZ(${-i * 5}px)`;
      sway.appendChild(side);
    }
    const gem = el('img', 'mu-gem');
    gem.src = url;
    gem.alt = '';
    gem.draggable = false;
    sway.appendChild(gem);
    // a bright copy, seen through a slanted slit that slides over it
    const slit = el('div', 'mu-slit');
    const lit = el('div', 'mu-lit');
    lit.appendChild(baked('', url, 300, (g, img) => {
      g.drawImage(img, 0, 0, 300, 300);
      g.globalCompositeOperation = 'lighter';
      g.drawImage(img, 0, 0, 300, 300);
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = 'rgba(255,255,244,0.5)';
      g.fillRect(0, 0, 300, 300);
      g.globalCompositeOperation = 'destination-in';
      g.drawImage(img, 0, 0, 300, 300);
    }));
    slit.appendChild(lit);
    sway.appendChild(slit);
    for (const [i, tip] of (CRYSTAL_TIPS[c.id] ?? []).slice(0, 5).entries()) {
      const star = el('i', 'mu-twinkle');
      star.style.left = `${50 + tip[0] * 50}%`;
      star.style.top = `${50 + tip[1] * 50}%`;
      star.style.animationDelay = `${-i * 0.77}s`;
      sway.appendChild(star);
    }
    const back = el('img');
    back.src = url;
    back.alt = '';
    back.draggable = false;
    turned.appendChild(back);
  } else {
    sway.appendChild(baked('mu-gem is-frosted', url, 300, (g, img) => paintFrost(g, img, 300)));
    sway.appendChild(el('b', 'mu-ask', '?'));
    turned.appendChild(baked('is-frosted', url, 120, (g, img) => paintFrost(g, img, 120)));
  }
  mirror.appendChild(turned);
  body.appendChild(sway);
  node.append(mirror, body);
  return { node, body, mirror };
}

const limit = (v: number, most: number): number => Math.max(-most, Math.min(most, v));

/** Hold and move to turn the crystal; a quick flick goes on to the next one. */
export function holdToTurn(stage: HTMLElement, piece: TurningCrystal, twin: HTMLElement | null, glass: HTMLElement, flick: (step: 1 | -1) => void): void {
  let id = -1;
  let fromX = 0;
  let fromY = 0;
  let since = 0;
  let dx = 0;
  let dy = 0;
  let lastX = 0;
  let lastAt = 0;
  let speed = 0;
  const slit = piece.body.querySelector<HTMLElement>('.mu-slit');
  const lit = piece.body.querySelector<HTMLElement>('.mu-lit');

  const pose = (): void => {
    const turn = limit(dx * 0.32, 36);
    const nod = limit(-dy * 0.14, 9);
    const slide = limit(dx * 0.12, 22);
    piece.body.style.transform = `translate3d(${slide}px,0,0) rotateX(${nod}deg) rotateY(${turn}deg)`;
    piece.mirror.style.transform = `translate3d(${slide}px,0,0) scaleY(-1) rotateY(${turn}deg)`;
    if (twin) twin.style.transform = `translate3d(${slide * 0.4}px,0,0) rotateY(${turn * 0.6}deg)`;
    glass.style.transform = `translate3d(${-slide * 1.7}px,0,0)`;
    // the light runs against the turn, as it does on a real facet
    if (slit && lit) {
      slit.style.transform = `translate3d(${-turn * 2}%,0,0)`;
      lit.style.transform = `translate3d(${turn * 2}%,0,0)`;
    }
  };

  stage.addEventListener('pointerdown', (ev) => {
    if (id !== -1 || (ev.target as Element).closest('button')) return;
    id = ev.pointerId;
    fromX = lastX = ev.clientX;
    fromY = ev.clientY;
    since = lastAt = ev.timeStamp;
    dx = dy = speed = 0;
    stage.setPointerCapture?.(ev.pointerId);
    stage.classList.add('is-held');
  });
  stage.addEventListener('pointermove', (ev) => {
    if (ev.pointerId !== id) return;
    dx = ev.clientX - fromX;
    dy = ev.clientY - fromY;
    const dt = ev.timeStamp - lastAt;
    if (dt > 0) speed = speed * 0.4 + ((ev.clientX - lastX) / dt) * 0.6;
    lastX = ev.clientX;
    lastAt = ev.timeStamp;
    if (!reducedMotion()) pose();
  });
  const end = (ev: PointerEvent): void => {
    if (ev.pointerId !== id) return;
    id = -1;
    const brisk = ev.timeStamp - since < 480 || (Math.abs(speed) > 0.32 && ev.timeStamp - lastAt < 120);
    const next = ev.type === 'pointerup' && brisk && Math.abs(dx) > 32 && Math.abs(dx) > Math.abs(dy) * 1.2;
    const way = dx < 0 ? 1 : -1;
    dx = dy = 0;
    stage.classList.remove('is-held');
    for (const n of [piece.body, piece.mirror, twin, glass, slit, lit]) if (n) n.style.transform = '';
    if (next) flick(way);
  };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', end);
}
