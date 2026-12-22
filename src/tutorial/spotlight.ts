/**
 * The onboarding view: a dimmed stage with lit holes over real controls, a tapping hand
 * and a speech card from Pip. Only the card's buttons take input, so the control being
 * taught is never blocked.
 */
import { drawBuddyPreview } from '../render/buddyArt';
import { drawSprite } from '../render/sprites';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Corner radius; half the size makes a circle. */
  r: number;
}

export interface SpotScene {
  /** Changes whenever the card should pop in again. */
  key: string;
  /** Short heading above the words. */
  title?: string;
  text: string;
  holes: Box[];
  /** Fingertip position and where the hand comes from. */
  hand: { x: number; y: number; from: 'above' | 'below' } | null;
  dim: boolean;
  /** Progress dot to light, or null for no dots. */
  step: number | null;
  steps: number;
  next: string | null;
  skip: boolean;
  tone: 'say' | 'praise';
  /** Areas the card should stay off if it can (never dimmed or lit). */
  keep: Box[];
  /** Preferred height for the card's centre when nothing is lit. */
  at?: number;
  /** A one-time tip: a small chip that sits exactly here, and a tap anywhere on it closes it. */
  band?: Box;
}

export interface Spotlight {
  show(scene: SpotScene, dt: number): void;
  hide(): void;
}

const NS = 'http://www.w3.org/2000/svg';

const HAND = `<svg viewBox="0 0 64 80" aria-hidden="true">
  <path d="M25 4c4 0 6.500 3 6.500 7v22c1.500-2.500 8-2.800 9.500 1.500 2.500-2 8-1.500 9 2.800 3-1.500 8 .2 8 5.200v11c0 13-8 23-21 23-10 0-15-4-20-12L8 49c-2.500-4.500 3.500-9 7.500-5l3 3.500V11c0-4 2.500-7 6.500-7z"
    fill="#FFF4DC" stroke="#1E1B2E" stroke-width="3.500" stroke-linejoin="round"/>
  <path d="M31.500 33v11M41 35v10M50 39v8" stroke="#1E1B2E" stroke-width="3" stroke-linecap="round" fill="none"/>
  <path d="M23 10v26" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none"/>
  <path d="M18 66c5 7 22 9 31 2" stroke="#E4C794" stroke-width="4" stroke-linecap="round" fill="none"/>
</svg>`;

const overlap = (a: Box, b: Box, pad = 0): number => {
  const w = Math.min(a.x + a.w, b.x + b.w + pad) - Math.max(a.x, b.x - pad);
  const h = Math.min(a.y + a.h, b.y + b.h + pad) - Math.max(a.y, b.y - pad);
  return w > 0 && h > 0 ? w * h : 0;
};

let uid = 0;

export function createSpotlight(root: HTMLElement, onNext: () => void, onSkip: () => void): Spotlight {
  const id = `tut-mask-${uid++}`;
  const el = document.createElement('div');
  el.className = 'tut';
  el.dataset.testid = 'tutorial';

  const svg = document.createElementNS(NS, 'svg');
  svg.classList.add('tut-dim');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = `<defs><mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
    <rect width="100%" height="100%" fill="#fff"/><g class="cut"></g></mask></defs>
    <rect class="shade" width="100%" height="100%" mask="url(#${id})"/><g class="rings"></g>`;
  const cut = svg.querySelector<SVGGElement>('.cut')!;
  const rings = svg.querySelector<SVGGElement>('.rings')!;

  const card = document.createElement('div');
  card.className = 'tut-card';
  card.setAttribute('role', 'status');
  card.setAttribute('aria-live', 'polite');
  card.innerHTML = `
    <div class="tut-say"><canvas width="112" height="112" aria-hidden="true"></canvas><div class="tut-words"><b></b><p></p></div></div>
    <div class="tut-foot">
      <button type="button" class="tut-skip" data-testid="tutorial-skip">Skip</button>
      <span class="tut-dots" aria-hidden="true"></span>
      <button type="button" class="tut-next" data-testid="tutorial-next">Next</button>
    </div>`;
  const face = card.querySelector('canvas')!.getContext('2d')!;
  const words = card.querySelector('p')!;
  const title = card.querySelector<HTMLElement>('.tut-words b')!;
  const foot = card.querySelector<HTMLElement>('.tut-foot')!;
  const dots = card.querySelector<HTMLElement>('.tut-dots')!;
  const nextBtn = card.querySelector<HTMLButtonElement>('.tut-next')!;
  const skipBtn = card.querySelector<HTMLButtonElement>('.tut-skip')!;
  for (const [b, fn] of [[nextBtn, onNext], [skipBtn, onSkip]] as const) {
    b.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    // Keep focus off, or Space would press this again instead of swinging.
    b.addEventListener('mousedown', (ev) => ev.preventDefault());
    b.addEventListener('click', (ev) => {
      ev.stopPropagation();
      fn();
    });
  }

  const hand = document.createElement('div');
  hand.className = 'tut-hand';
  hand.setAttribute('aria-hidden', 'true');
  hand.innerHTML = `<i></i><div>${HAND}</div>`;

  el.append(svg, hand, card);

  let shown: Box[] = [];
  let contentKey = '';
  let placeKey = '';
  let time = 0;

  const rect = (cls: string): SVGRectElement => {
    const r = document.createElementNS(NS, 'rect');
    r.setAttribute('class', cls);
    return r;
  };

  const syncHoles = (targets: Box[], dt: number): void => {
    while (cut.childElementCount < targets.length) {
      const hole = rect('hole');
      hole.setAttribute('fill', '#000');
      cut.appendChild(hole);
      rings.append(rect('ring'));
    }
    while (cut.childElementCount > targets.length) {
      cut.lastElementChild!.remove();
      rings.lastElementChild!.remove();
    }
    const k = 1 - Math.exp(-dt * 13);
    shown = targets.map((t, i) => {
      // New holes close in from slightly outside, drawing the eye.
      const s = shown[i] ?? { x: t.x - 26, y: t.y - 26, w: t.w + 52, h: t.h + 52, r: t.r + 26 };
      const mix = (a: number, b: number): number => (Math.abs(b - a) < 0.4 ? b : a + (b - a) * k);
      return { x: mix(s.x, t.x), y: mix(s.y, t.y), w: mix(s.w, t.w), h: mix(s.h, t.h), r: mix(s.r, t.r) };
    });
    const pulse = 3 + Math.sin(time * 4.2) * 2.200;
    shown.forEach((b, i) => {
      const set = (node: Element, grow: number): void => {
        node.setAttribute('x', String(b.x - grow));
        node.setAttribute('y', String(b.y - grow));
        node.setAttribute('width', String(Math.max(0, b.w + grow * 2)));
        node.setAttribute('height', String(Math.max(0, b.h + grow * 2)));
        node.setAttribute('rx', String(b.r + grow));
      };
      set(cut.children[i]!, 0);
      set(rings.children[i]!, pulse);
    });
  };

  /** Pick the spot for the card that covers the least and sits closest to the subject. */
  const place = (scene: SpotScene, W: number, H: number): void => {
    const cw = card.offsetWidth;
    const ch = card.offsetHeight;
    const handBox: Box | null = scene.hand
      ? { x: scene.hand.x - 34, y: scene.hand.from === 'above' ? scene.hand.y - 80 : scene.hand.y, w: 74, h: 80, r: 0 }
      : null;
    // With nothing lit, the card waits near the top, out of the way of the action.
    const focus = scene.holes[0];
    const focusY = focus ? focus.y + focus.h / 2 : (scene.at ?? H * 0.17);
    let best = { x: (W - cw) / 2, y: 8, score: Infinity };
    for (let y = 8; y <= Math.max(8, H - ch - 8); y += 6) {
      for (const x of [(W - cw) / 2, 8, W - cw - 8]) {
        const box = { x, y, w: cw, h: ch, r: 0 };
        let score = 0;
        for (const h of scene.holes) score += overlap(box, h, 10) * 6;
        for (const h of scene.keep) score += overlap(box, h) * 2;
        if (handBox) score += overlap(box, handBox) * 3;
        const dy = Math.abs(y + ch / 2 - focusY);
        score += dy * 6 + Math.abs(x + cw / 2 - W / 2) * 9;
        if (score < best.score) best = { x, y, score };
      }
    }
    card.style.left = `${Math.round(best.x)}px`;
    card.style.top = `${Math.round(best.y)}px`;
  };

  return {
    show(scene, dt) {
      time += dt;
      const fresh = !el.isConnected;
      if (fresh) {
        root.appendChild(el);
        shown = [];
        contentKey = '';
        placeKey = '';
      }
      el.classList.toggle('is-dim', scene.dim);
      const { band } = scene;
      card.classList.toggle('is-chip', !!band);
      // whatever else lives in the band steps aside while a tip is in it
      root.toggleAttribute('data-tip-up', !!band);
      const heading = scene.tone === 'praise' ? '' : scene.title ?? '';
      const next = `${scene.key}|${heading}|${scene.text}|${scene.next}|${scene.skip}|${scene.step}|${scene.tone}`;
      if (next !== contentKey) {
        const popped = contentKey.split('|')[0] !== scene.key;
        contentKey = next;
        words.textContent = scene.text;
        title.textContent = heading;
        title.hidden = !heading;
        card.classList.toggle('is-praise', scene.tone === 'praise');
        // one button and no progress: short phones set it beside the words
        card.classList.toggle('is-brief', scene.step === null && !scene.skip && scene.next !== null);
        nextBtn.hidden = scene.next === null;
        nextBtn.textContent = scene.next ?? '';
        skipBtn.hidden = !scene.skip;
        dots.innerHTML = scene.step === null ? '' : Array.from(
          { length: scene.steps }, (_, i) => `<i class="${i < scene.step! ? 'done' : i === scene.step ? 'on' : ''}"></i>`,
        ).join('');
        foot.hidden = scene.next === null && !scene.skip && scene.step === null;
        if (popped) {
          card.classList.remove('pop');
          void card.offsetWidth;
          card.classList.add('pop');
        }
      }
      syncHoles(scene.holes, dt);
      const W = root.clientWidth;
      const H = root.clientHeight;
      if (band) {
        card.style.width = `${Math.round(band.w)}px`;
        card.style.left = `${Math.round(band.x)}px`;
        card.style.top = `${Math.round(band.y)}px`;
      } else card.style.width = '';
      const where = `${!!band}|${contentKey}|${W}x${H}|${[...scene.holes, ...scene.keep].map((b) => `${Math.round(b.x / 6)},${Math.round(b.y / 6)},${Math.round(b.w / 6)}`).join(';')}|${scene.hand ? Math.round(scene.hand.y / 6) : ''}`;
      if (where !== placeKey) {
        placeKey = where;
        if (!band) place(scene, W, H);
      }
      if (scene.hand) {
        hand.hidden = false;
        hand.classList.toggle('from-above', scene.hand.from === 'above');
        hand.classList.toggle('lean-left', scene.hand.x > W - 64);
        hand.style.left = `${scene.hand.x}px`;
        hand.style.top = `${scene.hand.y}px`;
      } else hand.hidden = true;
      face.clearRect(0, 0, 112, 112);
      face.save();
      face.scale(2, 2);
      try {
        const blink = time % 3.4 < 0.14 && drawSprite(face, 'buddy/0-blink', 28, 29, 60);
        if (!blink && !drawSprite(face, 'buddy/0-idle', 28, 29, 60)) drawBuddyPreview(face, 0, 27, 28, 62, time);
      } catch {
        // The card works without its mascot.
      }
      face.restore();
    },
    hide() {
      el.remove();
      root.removeAttribute('data-tip-up');
    },
  };
}
