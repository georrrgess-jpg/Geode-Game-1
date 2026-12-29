/**
 * The buddy capsule opens: in the dressing room its lid flies off, three lights land on a turning table, and out of
 * them step three looks, alive, two of them behind glass. The player turns the table with a tap or a swipe and keeps one;
 * its unlock scene (buddy/hatch.ts) follows. Nothing is decided here: the three are fixed by the save (capsule.ts), and
 * the choice is saved the moment it is made. Leaving without a choice keeps the capsule full.
 */
import { partsReady, createFigure, fitFigure, HUE, RARITY_WORD, wearHue, type Figure } from '../buddy/portrait';
import { getBuddy } from '../buddy/roster';
import type { BuddySkin } from '../buddy/skins';
import { borrow } from '../buddy/stage';
import { clamp, easeInOut, easeOutBack, easeOutCubic, TAU } from '../render/fxMath';
import { flareSprite, glowSprite } from '../render/fxSprites';
import { loadPack, preloadSprites, sprite, spriteUrl } from '../render/sprites';
import { animate, button as press, el, reducedMotion, setClass, type UiContext } from '../ui/dom';
import { rewardFrame } from '../ui/frame';
import { button } from '../ui/kit';
import { CAPSULE_GEMS } from './capsule';
import './capsule.css';

export interface CapsuleShow {
  node: HTMLElement;
  /** Hurries the show along; once there is something to choose, leaves it for later. */
  dismiss(): void;
  end(): void;
}

type Ctx = CanvasRenderingContext2D;
const SET = ['base', 'lid', 'pedestal', 'bell', 'room'] as const;
const pic = (name: (typeof SET)[number]): CanvasImageSource | null => sprite(`wardrobe/set_${name}`);
export const CAPSULE_PICTURES = SET.map((n) => `wardrobe/set_${n}`);
/** Everything the capsule needs, on its way: call it when a full one comes on screen. */
export const warmCapsule = (skins: readonly BuddySkin[] = []): Promise<void> =>
  Promise.all([loadPack('wardrobe-set').then(() => preloadSprites(...CAPSULE_PICTURES)), ...skins.map((s) => partsReady(s.buddy, s.id))]).then(() => undefined);

/** How long the pictures may take. */
const PATIENCE = 3;
/** The capsule alone, its lid off, the lights landed: seconds of the show. */
const SHUT = 0.95;
const LAND = 1.75;
const READY = 2.3;
/** From the choice to its unlock scene. */
const FAREWELL = 0.85;
/** Where the brass disc of the room is, from its top, and the room's shape (art/wardrobe9.py). */
const DISC = 0.905;
const ROOM = 640 / 1140;

/** The first name, for a line with little room. */
export const shortName = (name: string): string => name.replace(/,? (the|of) .*|,.*/, '');

/** The pedestal, its plate at (x, y), `u` px a unit: 103 units are its picture's width. */
export function drawPedestal(ctx: Ctx, x: number, y: number, u: number): void {
  const p = pic('pedestal');
  const w = 103 * u;
  if (p) return void ctx.drawImage(p, x - w / 2, y - w * 0.082, w, w * 0.7);
  ctx.fillStyle = '#14504e';
  ctx.fillRect(x - w * 0.3, y, w * 0.6, w * 0.5);
  ctx.fillStyle = '#e8ae3c';
  ctx.beginPath();
  ctx.ellipse(x, y, w * 0.43, w * 0.09, 0, 0, TAU);
  ctx.fill();
}
function drawBell(ctx: Ctx, x: number, y: number, u: number): void {
  const p = pic('bell');
  const w = 96 * u;
  if (p) ctx.drawImage(p, x - w / 2, y - w * 0.89, w, w);
}
/** The capsule, its foot at (x, y); `open` 0 shut to 1: the lid has flown away. */
export function drawCapsule(ctx: Ctx, x: number, y: number, size: number, open = 0): void {
  const base = pic('base');
  const lid = pic('lid');
  if (!base) {
    ctx.drawImage(glowSprite('#FFC53F'), x - size / 2, y - size, size, size);
    return;
  }
  ctx.drawImage(base, x - size / 2, y - size * 0.98, size, size);
  if (!lid || open >= 1) return;
  ctx.save();
  ctx.globalAlpha *= 1 - open * open;
  ctx.translate(x + size * 0.5 * open, y - size * 0.62 - size * 0.8 * easeOutCubic(open));
  ctx.rotate(open * 0.9);
  ctx.drawImage(lid, -size / 2, -size * 0.36, size, size);
  ctx.restore();
}

export function openCapsule(host: HTMLElement, ui: UiContext, closed: (skin: BuddySkin | null) => void): CapsuleShow | null {
  const { wardrobe } = ui.engine;
  const view = wardrobe.capsule();
  if (!view.ready) return null;
  const offer = wardrobe.offer();
  const calm = reducedMotion();
  const n = offer.length;
  const frame = rewardFrame({ kicker: 'Buddy capsule', title: n ? 'Opening' : 'Every look is yours', cls: 'k-capsule is-opening', testid: 'capsule' });
  const { el: node } = frame;
  const kicker = frame.head.querySelector('.rf-kicker');
  const title = frame.head.querySelector('.rf-title')!;

  const room = el('div', 'cs-room');
  const url = spriteUrl('wardrobe/set_room');
  const wall = el('img');
  wall.alt = '';
  if (url) wall.src = url;
  room.append(wall, el('i', 'cs-fall'), el('i', 'cs-dim'), el('i', 'cs-light'));
  const canvas = el('canvas', 'cs-canvas');
  const flash = el('div', 'cs-flash');
  node.prepend(room, canvas, flash);

  // ---------- the words under the table ----------
  const card = el('div', 'cs-card', '<p class="cs-top"><span class="bd-plate"></span><b></b></p><p class="cs-blurb"></p>');
  const plate = card.querySelector('.bd-plate')!;
  const whose = card.querySelector('b')!;
  const blurb = card.querySelector('.cs-blurb')!;
  const keep = button({ kind: 'go', label: 'Keep this look', testid: 'capsule-keep', onClick: () => choose() });
  const later = button({ kind: 'quiet', label: 'Later', testid: 'capsule-later', onClick: () => leave(null) });
  const calmLine = el('p', 'cs-note', n > 1 ? 'The others come again in later capsules' : 'It is yours for good');
  frame.foot.insertBefore(card, frame.actions);
  frame.foot.insertBefore(calmLine, frame.actions);
  frame.actions.append(keep, later);
  const turnBy = (by: number): void => {
    if (stage !== 'choose' || n < 2) return;
    at += by;
    ui.sound.ui('pageTurn');
    tell();
  };
  const arrows = ([-1, 1] as const).map((by) => {
    const b = press(`cs-arrow is-${by < 0 ? 'left' : 'right'}`, '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4l8 8-8 8"/></svg>', by < 0 ? 'capsule-prev' : 'capsule-next', () => turnBy(by));
    b.setAttribute('aria-label', by < 0 ? 'The look before' : 'The next look');
    b.hidden = n < 2;
    return b;
  });
  node.append(...arrows);

  // ---------- who is on the table ----------
  const figures: Figure[] = offer.map((s) => createFigure(s.buddy, ui.engine.state().buddies.owned[s.buddy]?.rocks ?? 0, calm, s.id));
  const back = [...offer.map((s) => borrow(`buddy/${s.id}_`, 20)), borrow('wardrobe/', 60)];
  // everything soft is made now, before anything moves
  const lights = offer.map((s) => ({ glow: glowSprite(HUE[s.rarity][1]), core: glowSprite(HUE[s.rarity][2]), flare: flareSprite(HUE[s.rarity][2]) }));
  const warm = glowSprite('#FFE2A0');
  const motes = Array.from({ length: calm ? 0 : 22 }, (_, i) => ({ x: Math.random(), y: Math.random(), s: 2 + Math.random() * 4, v: 0.02 + Math.random() * 0.05, p: i * 1.7 }));

  let stage: 'wait' | 'open' | 'choose' | 'taken' | 'gems' = 'wait';
  let ready = false;
  void warmCapsule(offer).then(() => {
    ready = true;
    const late = spriteUrl('wardrobe/set_room');
    if (late && !wall.src) wall.src = late;
  });
  let last = 0;
  let waited = 0;
  let age = 0;
  let taken = 0;
  /** Which one is in front: goes on counting, so that the table always turns the short way. */
  let at = 0;
  let turned = 0;
  let over = false;
  let paid = 0;
  const cue = { shake: 0, lid: false, landed: 0 };
  const front = (): number => (n ? ((at % n) + n) % n : 0);

  const box = { x: 0, floor: 0, u: 1, w: 0, h: 0, top: 0 };
  const sizes: number[] = [];
  const measure = (): void => {
    const [w, h] = [node.clientWidth, node.clientHeight];
    const p = frame.picture;
    box.w = w;
    box.h = h;
    box.x = p.offsetLeft + p.offsetWidth / 2;
    box.top = p.offsetTop;
    const high = p.offsetHeight;
    // the front pedestal shows its upper part, the rest stands behind the words
    box.u = Math.min(p.offsetWidth / 146, high / 118);
    box.floor = p.offsetTop + high - 26 * box.u;
    offer.forEach((s, i) => (sizes[i] = fitFigure(s.buddy, 118, 112, 96, false, s.id)));
    const wide = Math.max(Math.min(w, 560), ((box.floor + 6 * box.u) / DISC) * ROOM);
    const tall = wide / ROOM;
    wall.style.width = `${wide}px`;
    wall.style.height = `${tall}px`;
    wall.style.transform = `translate(${box.x - wide / 2}px, ${box.floor + 14 * box.u - tall * DISC}px)`;
    node.style.setProperty('--cx', `${box.x}px`);
    node.style.setProperty('--cy', `${box.floor}px`);
    node.style.setProperty('--edge', `${box.floor + 14 * box.u + tall * (1 - DISC)}px`);
    arrows.forEach((a, i) => {
      a.style.top = `${box.floor + 13 * box.u}px`;
      a.style.left = `${i ? p.offsetLeft + p.offsetWidth - 58 : p.offsetLeft + 10}px`;
    });
  };

  /** Name, rarity and owner of the one in front. */
  function tell(): void {
    const s = offer[front()];
    if (!s) return;
    const friend = getBuddy(s.buddy);
    const his = !!ui.engine.state().buddies.owned[s.buddy];
    title.textContent = s.name;
    setClass(title, 'is-long', s.name.length > 14);
    plate.textContent = RARITY_WORD[s.rarity];
    whose.textContent = his ? `For ${friend.name}` : `For ${shortName(friend.name)}, still to hatch`;
    blurb.textContent = s.blurb;
    wearHue(node, s.rarity);
    figures[front()]!.greet();
    animate(card, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 200, easing: 'ease-out' });
    animate(title, [{ transform: 'scale(0.92)', opacity: 0.3 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: 'cubic-bezier(.3,1.4,.5,1)' });
  }

  function begin(): void {
    if (stage === 'choose' || stage === 'gems') return;
    node.classList.remove('is-opening');
    if (!n) {
      stage = 'gems';
      paid = wardrobe.takeGems();
      card.remove();
      calmLine.textContent = `The capsule holds ${paid || CAPSULE_GEMS} gems`;
      keep.remove();
      later.classList.replace('kb-quiet', 'kb-go');
      later.querySelector('b')!.textContent = 'Collect';
      ui.sound.ui('reward');
    } else {
      stage = 'choose';
      if (kicker) kicker.textContent = n > 1 ? 'Choose one look' : 'A new look';
      tell();
    }
    frame.fit();
    measure();
  }

  function choose(): void {
    if (stage !== 'choose') return;
    const s = offer[front()]!;
    if (!wardrobe.take(s.id)) return leave(null);
    stage = 'taken';
    taken = 0;
    node.classList.add('is-taken');
    figures[front()]!.greet();
    ui.sound.ui('starLand');
    ui.sound.ui('buddyCall');
  }

  function leave(kept: BuddySkin | null): void {
    if (over) return;
    over = true;
    if (!kept) ui.sound.ui('close');
    stop();
    window.removeEventListener('resize', measure);
    void frame.close();
    for (const b of back) b();
    closed(kept);
  }

  /** One pedestal of the table with whoever stands on it. `rise` 0..1: how far it has come up, and he out of his light. */
  function drawPlace(ctx: Ctx, i: number, t: number, dt: number, rise: number): void {
    const s = offer[i]!;
    let d = i - turned;
    d -= Math.round(d / n) * n;
    const turn = n > 1 ? (d / Math.max(3, n)) * TAU : 0;
    const depth = (Math.cos(turn) + 0.5) / 1.5; // 1 in front, 0 at the sides
    const k = depth <= 0 ? 0 : depth;
    const near = k * k * (3 - 2 * k);
    const u = box.u * (0.56 + 0.44 * near);
    const x = box.x + Math.sin(turn) * 56 * box.u;
    const gone = stage === 'taken' && i !== front() ? easeInOut(clamp(taken / 0.4, 0, 1)) : 0;
    const y = box.floor - (1 - near) * 36 * box.u + (i === front() && stage === 'open' ? 0 : (1 - easeOutCubic(rise)) * 60 * u) + gone * 30 * u;
    const { glow, core, flare } = lights[i]!;
    const swell = stage === 'taken' && i === front() ? 1 + 0.7 * easeInOut(clamp(taken / FAREWELL, 0, 1)) : 1;
    ctx.save();
    ctx.globalAlpha = (1 - gone) * (i === front() && stage === 'open' ? 1 : Math.min(1, rise * 3)) * (0.72 + 0.28 * near);
    const a = ctx.globalAlpha;
    // the light of its rarity: a wide soft one, a hot heart, and for the rare ones a glint that comes and goes
    ctx.globalCompositeOperation = 'lighter';
    const r = u * 78 * swell * (1 + 0.03 * Math.sin(t * 1.7 + i));
    ctx.globalAlpha = a * 0.55;
    ctx.drawImage(glow, x - r, y - 48 * u - r * 1.15, r * 2, r * 2.3);
    ctx.globalAlpha = a * 0.34;
    ctx.drawImage(core, x - r * 0.55, y - 46 * u - r * 0.7, r * 1.1, r * 1.4);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = a;
    drawPedestal(ctx, x, y, u);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = a * 0.8;
    ctx.drawImage(glow, x - 40 * u, y - 8 * u, 80 * u, 16 * u);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = a;
    const step = clamp((rise - 0.35) / 0.65, 0, 1);
    if (step > 0) {
      const size = (sizes[i] ?? 90) * u * (0.3 + 0.7 * easeOutBack(step, 1.3));
      const f = figures[i]!;
      f.room = near > 0.9 ? 0 : 58 * u;
      f.draw(ctx, x, y + 2 * u, size, dt);
    }
    // the glass lifts off whoever comes to the front
    const glass = 1 - clamp((near - 0.55) / 0.4, 0, 1);
    if (glass > 0.01 && step > 0) {
      ctx.globalAlpha = a * glass * step;
      drawBell(ctx, x, y - (1 - glass) * 46 * u, u * 1.0);
    }
    if (s.rarity !== 'EPIC' && near > 0.8 && !calm) {
      const wink = (t * 0.45 + i * 0.3) % 1;
      if (wink < 0.35) {
        const g = Math.sin((wink / 0.35) * Math.PI);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = a * g * 0.9;
        const w = 70 * u * (0.7 + 0.3 * g);
        ctx.drawImage(flare, x + 26 * u - w / 2, y - 84 * u - w * 0.19, w, w * 0.375);
      }
    }
    ctx.restore();
  }

  const order = offer.map((_, i) => i);
  const depthOf = (i: number): number => {
    let d = i - turned;
    d -= Math.round(d / n) * n;
    return Math.cos((d / Math.max(3, n)) * TAU);
  };

  function paint(ctx: Ctx, _time: number, w: number, h: number, a: number): void {
    const dt = Math.min(0.05, Math.max(0, a - last));
    last = a;
    if (over) return;
    if (w !== box.w || h !== box.h) measure();
    if (stage === 'wait') {
      waited += dt;
      if (ready || waited > PATIENCE) {
        stage = 'open';
        ui.sound.ui('vaultHush');
        if (calm) age = READY;
      }
    }
    if (stage !== 'wait') age += dt;
    if (stage === 'open' && age >= READY) begin();
    turned += (at - turned) * (calm ? 1 : 1 - Math.exp(-dt * 9));
    const { x, floor, u } = box;

    // the capsule by itself: it shivers twice, then the lid goes
    const open = clamp((age - SHUT) / 0.55, 0, 1);
    const away = n ? clamp((age - SHUT - 0.35) / 0.4, 0, 1) : 0;
    // (nothing stands there before its picture is here)
    if (stage !== 'wait' && (away < 1 || !(cue.landed & (1 << front())))) {
      const come = calm ? 1 : easeOutBack(clamp(age / 0.4, 0, 1), 1.2);
      const shiver = age < SHUT && !calm ? Math.sin(age * 46) * 0.05 * Math.max(0, Math.sin(clamp((age - 0.3) / 0.65, 0, 1) * TAU)) : 0;
      if (age > 0.32 && cue.shake === 0) (cue.shake = 1), ui.sound.ui('chestShake');
      ctx.save();
      ctx.globalAlpha = 1 - away;
      ctx.globalCompositeOperation = 'lighter';
      const r = u * (60 + 50 * open);
      ctx.globalAlpha *= 0.35 + 0.5 * open;
      ctx.drawImage(warm, x - r, floor - 44 * u - r, r * 2, r * 2);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1; // its pedestal stays for whoever comes first
      drawPedestal(ctx, x, floor, u);
      ctx.globalAlpha = 1 - away;
      ctx.translate(x, floor + 3 * u);
      ctx.rotate(shiver);
      ctx.scale(come * (1 + 0.06 * Math.sin(open * Math.PI)), come * (1 - 0.05 * Math.sin(open * Math.PI)));
      drawCapsule(ctx, 0, 0, 92 * u, open);
      ctx.restore();
    }
    if (age >= SHUT && !cue.lid) {
      cue.lid = true;
      ui.sound.ui('chestOpen');
      flash.classList.add('is-lit');
    }
    if (stage === 'gems') {
      const g = sprite('icon/gem');
      const k = easeOutBack(clamp((age - SHUT) / 0.5, 0, 1), 1.4);
      const size = 46 * u * k;
      if (g) ctx.drawImage(g, x - size / 2, floor - 92 * u - size / 2 + (calm ? 0 : Math.sin(age * 2) * 2 * u), size, size);
    }
    if (n && age > SHUT) {
      // three lights fly from the capsule to their places
      const start = SHUT + 0.12;
      order.sort((p, q) => depthOf(p) - depthOf(q));
      for (const i of order) {
        const land = LAND - 0.25 + i * 0.12;
        const rise = calm || stage === 'choose' || stage === 'taken' ? 1 : clamp((age - land) / 0.55, 0, 1);
        if (rise > 0) {
          if (!(cue.landed & (1 << i))) {
            cue.landed |= 1 << i;
            ui.sound.ui('sealStep');
          }
          drawPlace(ctx, i, age, dt, rise);
        }
        const p = clamp((age - start - i * 0.12) / (land - start - i * 0.12 + 0.1), 0, 1);
        if (p > 0 && rise < 0.6) {
          let d = i - turned;
          d -= Math.round(d / n) * n;
          const side = n > 1 ? Math.sin((d / Math.max(3, n)) * TAU) : 0;
          const lx = x + side * 56 * u * easeInOut(p);
          const ly = floor - 50 * u - (Math.abs(side) > 0.1 ? 12 * u * p : 0) - Math.sin(p * Math.PI) * 62 * u;
          const fade = 1 - clamp(rise / 0.6, 0, 1);
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          for (let tail = 0; tail < 5; tail++) {
            const q = Math.max(0, p - tail * 0.045);
            const tx = x + side * 56 * u * easeInOut(q);
            const ty = floor - 50 * u - (Math.abs(side) > 0.1 ? 12 * u * q : 0) - Math.sin(q * Math.PI) * 62 * u;
            const r = u * (24 - tail * 4) * (1 + rise);
            ctx.globalAlpha = fade * (tail ? 0.5 / tail : 1);
            ctx.drawImage(tail ? lights[i]!.glow : lights[i]!.core, (tail ? tx : lx) - r, (tail ? ty : ly) - r, r * 2, r * 2);
          }
          ctx.restore();
        }
      }
    }
    // dust in the light
    if (motes.length) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const m of motes) {
        const y = 1 - ((m.y + a * m.v) % 1);
        ctx.globalAlpha = 0.55 * Math.sin(y * Math.PI) * (0.6 + 0.4 * Math.sin(a * 2 + m.p));
        ctx.drawImage(warm, x + (m.x - 0.5) * 130 * u + Math.sin(a * 0.6 + m.p) * 6 - m.s, box.top + y * (floor - box.top) - m.s, m.s * 2, m.s * 2);
      }
      ctx.restore();
    }
    if (stage === 'taken') {
      taken += dt;
      if (taken >= (calm ? 0.2 : FAREWELL)) leave(offer[front()]!);
    }
  }

  // ---------- the finger ----------
  let from: { x: number; y: number } | null = null;
  node.addEventListener('pointerdown', (ev) => {
    if ((ev.target as Element).closest('button')) return;
    from = { x: ev.clientX, y: ev.clientY };
  });
  node.addEventListener('pointerup', (ev) => {
    const start = from;
    from = null;
    if (!start || (ev.target as Element).closest('button')) return;
    if (stage === 'open' && age > 0.3) return void (age = Math.max(age, READY));
    if (stage !== 'choose') return;
    const by = ev.clientX - start.x;
    if (Math.abs(by) > 30) return turnBy(by < 0 ? 1 : -1);
    const r = node.getBoundingClientRect();
    if (ev.clientY - r.top > box.floor + 20) return;
    const side = (ev.clientX - r.left - box.x) / box.u;
    if (Math.abs(side) > 32) turnBy(side > 0 ? 1 : -1);
    else {
      figures[front()]!.greet();
      ui.sound.ui('buddyCall');
    }
  });
  node.addEventListener('pointermove', (ev) => {
    const r = node.getBoundingClientRect();
    for (const f of figures) f.look((ev.clientX - r.left - box.x) / Math.max(80, r.width * 0.4));
  });
  node.addEventListener('keydown', (ev) => {
    if (ev.key === 'ArrowLeft') turnBy(-1);
    else if (ev.key === 'ArrowRight') turnBy(1);
  });

  host.appendChild(node);
  frame.fit();
  measure();
  window.addEventListener('resize', measure);
  const stop = ui.art.add(canvas, paint);
  animate(room, [{ opacity: 0 }, { opacity: 1 }], { duration: 260 });
  node.focus({ preventScroll: true });

  return {
    node,
    dismiss() {
      if (stage === 'open' || stage === 'wait') age = Math.max(age, READY);
      else if (stage === 'choose' || stage === 'gems') leave(null);
    },
    end: () => leave(null),
  };
}
