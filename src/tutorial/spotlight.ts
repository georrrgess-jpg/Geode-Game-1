/**
 * The onboarding view: the workbench stays fully lit while the boards round it are dimmed, one
 * control glows, a hand taps it, and the smith's speech card sits on the clear wood of the dock. Only the
 * card's buttons take input, so the control being taught is never blocked.
 */
import { getCrystal } from '../data/catalog';
import { buddyModule } from '../buddy/cast';
import { buddyStands, drawBuddyModule, type BuddyShow } from '../buddy/draw';
import { OLD_FORMS, type BuddyId } from '../buddy/roster';
import { drawBuddyPreview } from '../render/buddyArt';
import { drawCrystal } from '../render/crystalArt';
import { dropSprites, sprite } from '../render/sprites';
import { stageBox } from '../ui/stageBox';
import { HAND } from './hand';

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
  /** Kept at full brightness, with soft edges, while the rest is dimmed. */
  lit: Box[];
  /** The one control that glows. */
  glow: Box | null;
  /** Fingertip position and where the hand comes from. */
  hand: { x: number; y: number; from: 'above' | 'below' | 'right' } | null;
  dim: boolean;
  /** Progress dot to light, or null for no dots. */
  step: number | null;
  steps: number;
  next: string | null;
  skip: boolean;
  tone: 'say' | 'praise';
  /** Clear wood for the card to sit on. */
  slot: Box | null;
  /** Areas the card should stay off if it can, when the slot is too small for it. */
  keep: Box[];
  /** A crystal to show in place of the coach's face. */
  crystal?: string;
  /** The form of the buddy it tells of, in place of the coach's face. */
  buddy?: BuddyId;
  /** A one-time tip: a small chip that sits exactly here, and a tap anywhere on it closes it. */
  band?: Box;
}

export interface Spotlight {
  show(scene: SpotScene, dt: number): void;
  /** `now`: even what is fading out. Nothing of it may lie over a page. */
  hide(now?: boolean): void;
  /** Fade out in `ms`, then hide. */
  leave(ms: number): void;
}


/** How far a glow stays inside the screen, so it is never cut by the edge. */
const EDGE = 6;
/** Width of the soft edge between light and shade. */
const FEATHER = 16;
/** The shade is all soft edges: half size is plenty and costs a quarter. */
const SHADE_SCALE = 0.5;
const FACE = 112;
const STANDING: BuddyShow = { still: true };

/** The smith's head in his picture, as parts of its side. */
const HEAD = { x: 0.265, y: 0.25, size: 0.47 };

/** The smith in a few strokes, for when his picture is late or missing. */
function drawnSmith(c: CanvasRenderingContext2D): void {
  const dot = (x: number, y: number, r: number, fill: string): void => {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = fill;
    c.fill();
  };
  dot(56, 62, 38, '#f6d3b0');
  c.beginPath();
  c.arc(56, 56, 40, Math.PI, 0);
  c.fillStyle = '#b5602f';
  c.fill();
  for (const x of [41, 71]) {
    dot(x, 40, 10, '#e8a21c');
    dot(x, 40, 6.5, '#7fe6ea');
    dot(x, 66, 11, '#ffffff');
    dot(x, 67, 7, '#17606a');
  }
  c.beginPath();
  c.arc(56, 80, 9, 0.2, Math.PI - 0.2);
  c.strokeStyle = '#2a130c';
  c.lineWidth = 3.5;
  c.lineCap = 'round';
  c.stroke();
}

const overlap = (a: Box, b: Box, pad = 0): number => {
  const w = Math.min(a.x + a.w, b.x + b.w + pad) - Math.max(a.x, b.x - pad);
  const h = Math.min(a.y + a.h, b.y + b.h + pad) - Math.max(a.y, b.y - pad);
  return w > 0 && h > 0 ? w * h : 0;
};

const roundBox = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void => {
  const k = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath();
  c.moveTo(x + k, y);
  c.arcTo(x + w, y, x + w, y + h, k);
  c.arcTo(x + w, y + h, x, y + h, k);
  c.arcTo(x, y + h, x, y, k);
  c.arcTo(x, y, x + w, y, k);
  c.closePath();
};

export function createSpotlight(root: HTMLElement, onNext: () => void, onSkip: () => void): Spotlight {
  const el = document.createElement('div');
  el.className = 'tut';
  el.dataset.testid = 'tutorial';

  const shade = document.createElement('canvas');
  shade.className = 'tut-shade';
  shade.setAttribute('aria-hidden', 'true');
  const glow = document.createElement('i');
  glow.className = 'tut-glow';
  glow.setAttribute('aria-hidden', 'true');

  const card = document.createElement('div');
  card.className = 'tut-card';
  card.setAttribute('role', 'status');
  card.setAttribute('aria-live', 'polite');
  card.innerHTML = `
    <div class="tut-say"><canvas width="${FACE}" height="${FACE}" aria-hidden="true"></canvas><div class="tut-words"><b></b><p></p></div></div>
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

  el.append(shade, glow, hand, card);

  let contentKey = '';
  let placeKey = '';
  let shadeKey = '';
  let glowKey = '';
  let faceKey = '';
  let time = 0;
  let leaving = 0;

  const stay = (): void => {
    if (!leaving) return;
    window.clearTimeout(leaving);
    leaving = 0;
    el.style.opacity = el.style.transition = '';
    card.style.pointerEvents = '';
  };
  const remove = (): void => {
    dropSprites('intro/title_smith-blink'); // half a megabyte for a blink: not between two tips
    stay();
    el.remove();
    root.removeAttribute('data-tip-up');
  };

  /** Paint the shade once per scene: solid, with the lit areas wiped out in soft steps. */
  const paintShade = (lit: Box[], W: number, H: number): void => {
    const key = `${W}x${H}|${lit.map((b) => `${Math.round(b.x)},${Math.round(b.y)},${Math.round(b.w)},${Math.round(b.h)}`).join(';')}`;
    if (key === shadeKey) return;
    shadeKey = key;
    shade.width = Math.max(1, Math.round(W * SHADE_SCALE));
    shade.height = Math.max(1, Math.round(H * SHADE_SCALE));
    const c = shade.getContext('2d')!;
    c.scale(SHADE_SCALE, SHADE_SCALE);
    c.fillStyle = '#081a1c';
    c.fillRect(0, 0, W, H);
    c.globalCompositeOperation = 'destination-out';
    const passes = 8;
    for (const b of lit) {
      for (let i = 0; i < passes; i++) {
        // every pass takes an equal share of what is left, so the edge is an even ramp
        const grow = FEATHER * (1 - i / (passes - 1));
        c.globalAlpha = 1 / (passes - i);
        roundBox(c, b.x - grow, b.y - grow, b.w + grow * 2, b.h + grow * 2, b.r + grow);
        c.fill();
      }
    }
  };

  const placeGlow = (b: Box | null, W: number, H: number): void => {
    const key = b ? [b.x, b.y, b.w, b.h, W, H].map(Math.round).join() : '';
    if (key === glowKey) return;
    glowKey = key;
    glow.hidden = !b;
    if (!b) return;
    const x = Math.max(EDGE, b.x);
    const y = Math.max(EDGE, b.y);
    glow.style.left = `${x}px`;
    glow.style.top = `${y}px`;
    glow.style.width = `${Math.min(W - EDGE, b.x + b.w) - x}px`;
    glow.style.height = `${Math.min(H - EDGE, b.y + b.h) - y}px`;
    glow.style.borderRadius = `${b.r}px`;
  };

  /** Sit the card on its clear wood; where there is too little of it, cover what matters least. */
  const place = (scene: SpotScene, W: number, H: number): void => {
    const { slot } = scene;
    card.classList.remove('is-tight');
    card.style.width = '';
    if (slot) {
      const width = Math.min(slot.w, 344);
      card.style.width = `${Math.round(width)}px`;
      if (card.offsetHeight > slot.h + 4 || width < 236) card.classList.add('is-tight');
      if (card.offsetHeight <= slot.h + 14) {
        card.style.left = `${Math.round(slot.x + (slot.w - width) / 2)}px`;
        card.style.top = `${Math.round(Math.min(slot.y + (slot.h - card.offsetHeight) / 2, H - card.offsetHeight - 5))}px`;
        return;
      }
      card.style.width = '';
    }
    const cw = card.offsetWidth;
    const ch = card.offsetHeight;
    const tip = scene.hand;
    const handBox: Box | null = !tip ? null
      : tip.from === 'right' ? { x: tip.x, y: tip.y - 34, w: 74, h: 60, r: 0 }
        : { x: tip.x - 34, y: tip.from === 'above' ? tip.y - 80 : tip.y, w: 74, h: 80, r: 0 };
    const focusY = slot ? slot.y + slot.h / 2 : H * 0.2;
    let best = { x: (W - cw) / 2, y: 8, score: Infinity };
    for (let y = 8; y <= Math.max(8, H - ch - 8); y += 6) {
      for (const x of [(W - cw) / 2, 8, W - cw - 8]) {
        const box = { x, y, w: cw, h: ch, r: 0 };
        let score = 0;
        if (scene.glow) score += overlap(box, scene.glow, 10) * 6;
        for (const h of scene.keep) score += overlap(box, h) * 2;
        if (handBox) score += overlap(box, handBox) * 3;
        score += Math.abs(y + ch / 2 - focusY) * 6 + Math.abs(x + cw / 2 - W / 2) * 9;
        if (score < best.score) best = { x, y, score };
      }
    }
    card.style.left = `${Math.round(best.x)}px`;
    card.style.top = `${Math.round(best.y)}px`;
  };

  /** The buddy on the bench, in his own parts; a drawn one until they are there, tried again every time. */
  const paintBuddy = (id: BuddyId): void => {
    const own = buddyModule(id);
    const ready = own !== undefined && buddyStands(own);
    const key = ready ? `buddy ${own.id}` : `buddy ${id} drawn`;
    if (key === faceKey) return;
    faceKey = key;
    face.clearRect(0, 0, FACE, FACE);
    face.save();
    face.scale(2, 2);
    try {
      face.save();
      face.translate(26, 53);
      face.scale(0.53, 0.53);
      const drawn = own !== undefined && drawBuddyModule(face, own, 'idle', 'idle', 1, 0, STANDING);
      face.restore();
      if (!drawn) drawBuddyPreview(face, Math.max(0, OLD_FORMS.findIndex((f) => f.id === id)), 27, 28, 62, 0);
    } catch {
      // The card works without its picture.
    }
    face.restore();
  };

  /** The smith of the title and the film, who blinks now and then, or the crystal or buddy being talked about. */
  const paintFace = (crystal: string | undefined, buddy: BuddyId | undefined): void => {
    if (buddy !== undefined) return paintBuddy(buddy);
    const blink = !crystal && time % 3.4 < 0.14;
    const key = crystal ?? (blink ? 'blink' : 'stand');
    if (key === faceKey) return;
    const smith = crystal ? null : sprite(`intro/title_smith-${key}`);
    // until his picture has decoded the old one stays; at the very first somebody is drawn in his place
    if (!crystal && !smith && faceKey) return;
    face.clearRect(0, 0, FACE, FACE);
    face.save();
    try {
      if (crystal) {
        face.scale(2, 2);
        drawCrystal(face, getCrystal(crystal), 28, 28, 46, 0.5, { glow: true });
      } else if (smith) {
        const { x, y, size } = HEAD;
        const px = smith.naturalWidth;
        face.drawImage(smith, x * px, y * px, size * px, size * px, 0, 0, FACE, FACE);
      } else {
        drawnSmith(face);
      }
      faceKey = crystal || smith ? key : '';
    } catch {
      // The card works without its mascot.
      faceKey = key;
    }
    face.restore();
  };

  return {
    show(scene, dt) {
      time += dt;
      stay();
      const fresh = !el.isConnected;
      if (fresh) {
        root.appendChild(el);
        contentKey = '';
        placeKey = '';
      }
      const at = stageBox(root);
      const W = at?.width ?? root.clientWidth;
      const H = at?.height ?? root.clientHeight;
      // while it fades out the old picture stays on it
      if (scene.dim) paintShade(scene.lit, W, H);
      el.classList.toggle('is-dim', scene.dim);
      placeGlow(scene.glow, W, H);
      const { band } = scene;
      card.classList.toggle('is-chip', !!band);
      // whatever else lives in the band steps aside while a tip is in it
      root.toggleAttribute('data-tip-up', !!band);
      const heading = scene.title ?? '';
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
        foot.hidden = scene.next === null && !scene.skip;
        if (popped) {
          card.classList.remove('pop');
          void card.offsetWidth;
          card.classList.add('pop');
        }
      }
      const near = (b: Box | null): string => (b ? `${Math.round(b.x / 4)},${Math.round(b.y / 4)},${Math.round(b.w / 4)},${Math.round(b.h / 4)}` : '');
      const where = `${contentKey}|${W}x${H}|${near(band ?? scene.slot)}`;
      if (where !== placeKey) {
        placeKey = where;
        if (band) {
          card.classList.remove('is-tight');
          card.style.width = `${Math.round(band.w)}px`;
          card.style.left = `${Math.round(band.x)}px`;
          card.style.top = `${Math.round(band.y)}px`;
        } else place(scene, W, H);
      }
      hand.hidden = !scene.hand;
      if (scene.hand) {
        hand.classList.toggle('from-above', scene.hand.from === 'above');
        hand.classList.toggle('from-right', scene.hand.from === 'right');
        hand.classList.toggle('lean-left', scene.hand.from !== 'right' && scene.hand.x > W - 64);
        hand.style.left = `${Math.round(scene.hand.x)}px`;
        hand.style.top = `${Math.round(scene.hand.y)}px`;
      }
      paintFace(scene.crystal, scene.buddy);
    },
    hide(now = false) {
      // (what is already on its way out finishes going)
      if (el.isConnected && (now || !leaving)) remove();
    },
    leave(ms) {
      if (!el.isConnected || leaving) return;
      el.style.transition = `opacity ${ms}ms ease-out`;
      el.style.opacity = '0';
      card.style.pointerEvents = 'none';
      leaving = window.setTimeout(remove, ms);
    },
  };
}
