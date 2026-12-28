/** Small DOM, motion and canvas helpers shared by the HUD modules. */
import type { Engine, SoundSystem } from '../shared/types';

export interface UiContext {
  engine: Engine;
  sound: SoundSystem;
  root: HTMLElement;
  art: ArtLoop;
  /** Pause the engine while any named overlay is open. */
  lock(name: string, on: boolean): void;
}

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K, cls = '', html = '', testid?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (html) node.innerHTML = html;
  if (testid) node.dataset.testid = testid;
  return node;
}

export const reducedMotion = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** WAAPI wrapper that is safe where element.animate is missing. */
export function animate(
  node: Element, frames: Keyframe[], options: KeyframeAnimationOptions,
): Animation | null {
  // Calm mode: no scripted motion at all; callers clean up straight away when this returns null.
  if (reducedMotion() || typeof node.animate !== 'function') return null;
  return node.animate(frames, options);
}

export function pop(node: Element, scale = 1.18, ms = 320): void {
  animate(
    node,
    [
      { transform: 'scale(1)' },
      { transform: `scale(${scale})`, offset: 0.3 },
      { transform: 'scale(0.95)', offset: 0.65 },
      { transform: 'scale(1)' },
    ],
    { duration: ms, easing: 'ease-out', composite: 'replace' },
  );
}

export function shake(node: Element): void {
  animate(
    node,
    [
      { transform: 'translateX(0)' },
      { transform: 'translateX(-7px) rotate(-2deg)' },
      { transform: 'translateX(6px) rotate(2deg)' },
      { transform: 'translateX(-4px)' },
      { transform: 'translateX(3px)' },
      { transform: 'translateX(0)' },
    ],
    { duration: 340, easing: 'ease-out' },
  );
}

/** How large a word may be when it slams in: never wider than the room it has. */
export const slamScale = (room: number, width: number): number => Math.max(1, Math.min(1.6, width > 0 ? room / width : 1));

/**
 * A word that slams into its place. The force comes from the overshoot and a ring, not from its size:
 * at 2.8 times "Skill learned!" was wider than the phone. Reads the layout once.
 */
export function slam(node: HTMLElement, o: { delay?: number; ring?: string } = {}): Animation | null {
  const within = node.closest('#hud')?.getBoundingClientRect();
  const box = node.getBoundingClientRect();
  // it grows from its own middle, so the nearer edge is the one that counts
  const middle = (box.left + box.right) / 2;
  const room = within ? 2 * Math.min(middle - within.left, within.right - middle) - 12 : box.width * 1.6;
  const from = slamScale(room, box.width);
  const delay = o.delay ?? 0;
  if (o.ring && !reducedMotion()) {
    const ring = el('i', 'slam-ring');
    ring.style.borderColor = o.ring;
    node.appendChild(ring);
    const wave = animate(ring, [{ transform: 'translate(-50%,-50%) scale(0.5)', opacity: 0.9 }, { transform: 'translate(-50%,-50%) scale(1.5)', opacity: 0 }],
      { duration: 340, delay: delay + 130, easing: 'cubic-bezier(.1,.7,.3,1)', fill: 'backwards' });
    if (wave) wave.onfinish = () => ring.remove();
    else ring.remove();
  }
  return animate(node, [
    { transform: `scale(${from})`, opacity: 0, easing: 'cubic-bezier(.6,0,.9,.5)' },
    { transform: 'scale(0.95)', opacity: 1, offset: 0.62, easing: 'ease-out' },
    { transform: `scale(${Math.min(from, 1.03)})`, offset: 0.82 },
    { transform: 'scale(1)', opacity: 1 },
  ], { duration: 260, delay, fill: 'backwards' });
}

/**
 * Chunky press-down bevel with a springy release. Also keeps pointer events from
 * reaching the workbench underneath.
 */
export function pressable(node: HTMLElement): void {
  node.classList.add('pressable');
  const release = (): void => {
    if (!node.classList.contains('is-down')) return;
    node.classList.remove('is-down');
    animate(
      node,
      [{ scale: '0.95' }, { scale: '1.03', offset: 0.6 }, { scale: '1' }],
      { duration: 160, easing: 'ease-out' },
    );
  };
  node.addEventListener('pointerdown', (ev) => {
    ev.stopPropagation();
    node.classList.add('is-down');
  });
  // A mouse click must not leave focus behind, or Space would press this again instead of swinging.
  node.addEventListener('mousedown', (ev) => ev.preventDefault());
  node.addEventListener('pointerup', release);
  node.addEventListener('pointercancel', release);
  node.addEventListener('pointerleave', release);
  node.addEventListener('keydown', (ev) => ev.stopPropagation());
}

export function button(
  cls: string, html: string, testid: string | undefined, onClick: (ev: MouseEvent) => void,
): HTMLButtonElement {
  const b = el('button', cls, html, testid);
  b.type = 'button';
  pressable(b);
  b.addEventListener('click', (ev) => {
    ev.stopPropagation();
    onClick(ev);
  });
  return b;
}

/** Write text only when it changed. */
export function setText(node: Element, text: string): boolean {
  if (node.textContent === text) return false;
  node.textContent = text;
  return true;
}

export function setClass(node: Element, cls: string, on: boolean): void {
  if (node.classList.contains(cls) !== on) node.classList.toggle(cls, on);
}

/** Centre of a node in the root's coordinate space (includes transforms). */
export function centreIn(root: Element, node: Element): { x: number; y: number } {
  const a = root.getBoundingClientRect();
  const b = node.getBoundingClientRect();
  return { x: b.left + b.width / 2 - a.left, y: b.top + b.height / 2 - a.top };
}

/** Sparks a layer keeps for good, and the most it ever holds when several big moments overlap. */
const SPARKS = 24;
const MOST_SPARKS = 48;
/** Size a spark is painted at; it is only ever scaled from there. */
const SPARK = 12;

interface SparkPool {
  bits: HTMLElement[];
  /** Until when each one is in the air. */
  busy: number[];
  next: number;
  rings: HTMLElement[];
  ring: number;
}
const pools = new WeakMap<HTMLElement, SparkPool>();

/**
 * Lay out a layer's sparks before they are needed. They stay in the page, unseen, and only ever
 * move: making and removing a dozen nodes on every tap cost more than the sparks themselves.
 */
export function warmSparks(layer: HTMLElement): SparkPool {
  let pool = pools.get(layer);
  if (pool?.bits[0]?.parentNode === layer) return pool;
  pool = { bits: [], busy: [], next: 0, rings: [el('i', 'spark-ring'), el('i', 'spark-ring')], ring: 0 };
  pools.set(layer, pool);
  for (let i = 0; i < SPARKS; i++) addSpark(pool);
  layer.prepend(...pool.rings, ...pool.bits);
  return pool;
}

function addSpark(pool: SparkPool): HTMLElement {
  const i = pool.bits.length;
  const bit = el('i', i % 3 === 0 ? 'spark is-star' : 'spark');
  pool.bits.push(bit);
  pool.busy.push(0);
  return bit;
}

/** DOM particle burst: ring, shards and twinkles flung from a point. */
export function burst(
  layer: HTMLElement, x: number, y: number, colors: string[], count = 18, radius = 66,
): void {
  if (reducedMotion()) return;
  const pool = warmSparks(layer);
  const ring = pool.rings[pool.ring++ % pool.rings.length]!;
  ring.style.borderColor = colors[0] ?? '#fff';
  const at = `translate(${x}px, ${y}px) translate(-50%,-50%)`;
  animate(
    ring,
    [{ transform: `${at} scale(0.2)`, opacity: 1 }, { transform: `${at} scale(${radius / 34})`, opacity: 0 }],
    { duration: 420, easing: 'cubic-bezier(.1,.7,.3,1)' },
  );

  const now = performance.now();
  // the few there are fly bigger where many were asked for
  const flown = Math.min(count, SPARKS);
  const grown = Math.min(1.35, Math.sqrt(count / flown));
  for (let i = 0; i < flown; i++) {
    let k = pool.next;
    if (pool.busy[k]! > now && pool.bits.length < MOST_SPARKS) {
      k = pool.bits.length;
      layer.prepend(addSpark(pool));
    }
    pool.next = (k + 1) % pool.bits.length;
    const p = pool.bits[k]!;
    const a = (i / flown) * Math.PI * 2 + Math.random() * 0.5;
    const d = radius * (0.55 + Math.random() * 0.65);
    const size = ((6 + Math.random() * 8) / SPARK) * grown;
    const dx = x + Math.cos(a) * d;
    const dy = y + Math.sin(a) * d - radius * 0.25;
    const mx = x + (dx - x) * 0.75;
    const my = y + (dy - y) * 0.75;
    const duration = 520 + Math.random() * 280;
    pool.busy[k] = now + duration;
    if (k % 3) p.style.backgroundColor = colors[i % colors.length] ?? '#fff';
    animate(
      p,
      [
        { transform: `translate(${x}px, ${y}px) translate(-50%,-50%) scale(${size * 0.4}) rotate(0deg)`, opacity: 1 },
        { transform: `translate(${mx}px, ${my}px) translate(-50%,-50%) scale(${size * 1.1}) rotate(160deg)`, opacity: 1, offset: 0.45 },
        { transform: `translate(${dx}px, ${dy + 34}px) translate(-50%,-50%) scale(${size * 0.1}) rotate(320deg)`, opacity: 0 },
      ],
      { duration, easing: 'cubic-bezier(.15,.6,.4,1)' },
    );
  }
}

/** A few icons arcing from one point to another (spending coins or gems). */
export function flyIcons(
  layer: HTMLElement, from: { x: number; y: number }, to: { x: number; y: number }, html: string, count = 6,
): void {
  if (reducedMotion()) return;
  for (let i = 0; i < count; i++) {
    const node = el('div', 'fx-fly', html);
    node.style.left = `${from.x}px`;
    node.style.top = `${from.y}px`;
    layer.appendChild(node);
    const dx = to.x - from.x + (Math.random() - 0.5) * 26;
    const dy = to.y - from.y + (Math.random() - 0.5) * 18;
    const side = (Math.random() - 0.5) * 90;
    const an = animate(
      node,
      [
        { transform: 'translate(-50%,-50%) scale(0.5)', opacity: 0 },
        { transform: `translate(calc(-50% + ${dx * 0.35 + side}px), calc(-50% + ${dy * 0.3}px)) scale(1.2)`, opacity: 1, offset: 0.35 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.6)`, opacity: 0.9 },
      ],
      { duration: 380 + i * 34, easing: 'cubic-bezier(.5,0,.8,.6)', fill: 'backwards', delay: i * 18 },
    );
    if (an) an.onfinish = () => node.remove();
    else node.remove();
  }
}

/**
 * A short label that rises from a point and fades (what an upgrade just gave you).
 * With `tag`, a newer label of the same tag replaces the old one, and it stays inside the layer.
 */
export function floatLabel(layer: HTMLElement, x: number, y: number, text: string, tag = ''): void {
  if (tag) layer.querySelectorAll(`.fx-label[data-tag="${tag}"]`).forEach((n) => n.remove());
  const node = el('div', `fx-label${tag ? ' is-big' : ''}`);
  if (tag) node.dataset.tag = tag;
  node.textContent = text;
  node.style.left = `${x}px`;
  node.style.top = `${y}px`;
  layer.appendChild(node);
  const half = node.offsetWidth / 2 + 8;
  if (half * 2 < layer.clientWidth) node.style.left = `${Math.max(half, Math.min(layer.clientWidth - half, x))}px`;
  const a = animate(
    node,
    [
      { transform: 'translate(-50%,-30%) scale(0.5)', opacity: 0 },
      { transform: 'translate(-50%,-110%) scale(1.14)', opacity: 1, offset: 0.18 },
      { transform: 'translate(-50%,-130%) scale(1)', opacity: 1, offset: 0.78 },
      { transform: 'translate(-50%,-180%) scale(0.95)', opacity: 0 },
    ],
    { duration: tag ? 1300 : 1100, easing: 'ease-out' },
  );
  if (a) a.onfinish = () => node.remove();
  else window.setTimeout(() => node.remove(), 900);
}

export type SurgeKind = 'power' | 'luck' | 'buddy';

/** A flare over something on the stage (the hammer, the geode, a buddy): it just got better. */
export function surge(layer: HTMLElement, x: number, y: number, r: number, hue: string, kind: SurgeKind): void {
  layer.querySelectorAll(`.fx-surge.is-${kind}`).forEach((n) => n.remove());
  const node = el('div', `fx-surge is-${kind}`, `<i class="surge-halo"></i><i class="surge-ring"></i>${'<i class="surge-rise"></i>'.repeat(7)}`);
  node.style.left = `${x}px`;
  node.style.top = `${y}px`;
  node.style.setProperty('--r', `${r}px`);
  node.style.setProperty('--hue', hue);
  node.querySelectorAll<HTMLElement>('.surge-rise').forEach((bit, i) => {
    bit.style.setProperty('--x', `${((i - 3) / 3) * r * 0.95}px`);
    bit.style.setProperty('--y', `${(i % 3) * r * 0.24}px`);
    bit.style.animationDelay = `${(i % 4) * 55}ms`;
  });
  layer.appendChild(node);
  window.setTimeout(() => node.remove(), reducedMotion() ? 200 : 950);
}

/** A glowing orb that carries a purchase from its card to what it improves. */
export function orb(
  layer: HTMLElement, from: { x: number; y: number }, to: { x: number; y: number }, hue: string, arrive: () => void,
): void {
  if (reducedMotion()) return arrive();
  const node = el('i', 'fx-orb');
  node.style.left = `${from.x}px`;
  node.style.top = `${from.y}px`;
  node.style.setProperty('--hue', hue);
  layer.appendChild(node);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const side = from.x < to.x ? -50 : 50;
  const a = animate(
    node,
    [
      { transform: 'translate(-50%,-50%) scale(0.5)' },
      { transform: `translate(calc(-50% + ${dx * 0.4 + side}px), calc(-50% + ${dy * 0.55}px)) scale(1.5)`, offset: 0.5 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.8)` },
    ],
    { duration: 340, easing: 'cubic-bezier(.45,.05,.55,1)' },
  );
  const done = (): void => {
    node.remove();
    arrive();
  };
  if (a) a.onfinish = done;
  else done();
}

/** The big moment across the stage: a milestone. Never blocks play. */
export function stamp(layer: HTMLElement, y: number, title: string, sub: string, icon: string, hue: string): void {
  layer.querySelectorAll('.fx-stamp').forEach((n) => n.remove());
  const node = el('div', 'fx-stamp', `<i class="stamp-rays"></i><span class="stamp-card"><span class="stamp-ico">${icon}</span><span><b></b><small></small></span></span>`);
  node.style.top = `${y}px`;
  node.style.setProperty('--hue', hue);
  node.querySelector('b')!.textContent = title;
  node.querySelector('small')!.textContent = sub;
  node.setAttribute('role', 'status');
  layer.appendChild(node);
  window.setTimeout(() => node.remove(), 1900);
}

/**
 * Tap to act once, hold to repeat. `act` returns false to stop repeating.
 * The click that follows a hold is swallowed, so a hold never buys one extra.
 */
export function holdRepeat(node: HTMLElement, act: () => boolean): void {
  let timer = 0;
  let repeated = false;
  const stop = (): void => {
    window.clearTimeout(timer);
    timer = 0;
  };
  node.addEventListener('pointerdown', (ev) => {
    if (ev.button > 0) return;
    repeated = false;
    let wait = 190;
    const run = (): void => {
      repeated = true;
      if (!node.isConnected || !act()) return stop();
      wait = Math.max(85, wait * 0.86);
      timer = window.setTimeout(run, wait);
    };
    timer = window.setTimeout(run, 380);
  });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave', 'blur']) node.addEventListener(type, stop);
  node.addEventListener('click', (ev) => {
    ev.stopPropagation();
    stop();
    // detail 0 is a keyboard activation, which never follows a hold.
    if (repeated && ev.detail !== 0) repeated = false;
    else act();
  });
}

export type Painter = (ctx: CanvasRenderingContext2D, time: number, w: number, h: number, age: number) => void;

interface ArtItem {
  canvas: HTMLCanvasElement;
  paint: Painter;
  born: number;
  visible: boolean;
  maxDpr: number;
}

export interface ArtLoop {
  /** Register an animated canvas. Soft pictures pass a lower `maxDpr`. Returns a disposer. */
  add(canvas: HTMLCanvasElement, paint: Painter, maxDpr?: number): () => void;
  tick(dt: number): void;
}

/** Drives menu and card canvases; skips any that are detached, hidden or scrolled out of view. */
export function createArtLoop(): ArtLoop {
  const items = new Set<ArtItem>();
  const byCanvas = new WeakMap<Element, ArtItem>();
  const io =
    typeof IntersectionObserver === 'function'
      ? new IntersectionObserver((entries) => {
          for (const e of entries) {
            const it = byCanvas.get(e.target);
            if (it) it.visible = e.isIntersecting;
          }
        })
      : null;
  let time = 0;

  const drawItem = (it: ArtItem): void => {
    const c = it.canvas;
    const w = c.clientWidth;
    const h = c.clientHeight;
    if (w < 2 || h < 2) return;
    const dpr = Math.min(it.maxDpr, window.devicePixelRatio || 1);
    const bw = Math.round(w * dpr);
    const bh = Math.round(h * dpr);
    if (c.width !== bw || c.height !== bh) {
      c.width = bw;
      c.height = bh;
    }
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    try {
      it.paint(ctx, time, w, h, time - it.born);
    } catch (err) {
      console.warn('art preview failed', err);
      items.delete(it);
    }
    ctx.restore();
  };

  return {
    add(canvas, paint, maxDpr = 2) {
      const it: ArtItem = { canvas, paint, born: time, visible: true, maxDpr };
      items.add(it);
      byCanvas.set(canvas, it);
      io?.observe(canvas);
      // First frame as soon as layout exists.
      requestAnimationFrame(() => {
        if (items.has(it) && canvas.isConnected) drawItem(it);
      });
      return () => {
        items.delete(it);
        io?.unobserve(canvas);
      };
    },
    tick(dt) {
      time += dt;
      for (const it of items) if (it.visible && it.canvas.isConnected) drawItem(it);
    },
  };
}
