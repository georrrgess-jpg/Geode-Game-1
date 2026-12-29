/**
 * The stage of everything that is handed over: a round walnut table with a brass rim in a dark felt room, one lamp from
 * the upper left. A chest, a parcel or a rank badge stands on it, and what was in it lands beside it as objects.
 *
 * It is made of pictures in the page, moved by transform and opacity alone, so the browser keeps it smooth while the
 * game loads what comes next. Lengths are in `u` (rewards.css): 1 u is 1 px on a stage of 372 px, and the table is 340 u.
 * Every picture has a stand-in, because packs may be late or missing.
 */
import { hasSprite, spriteUrl } from '../render/sprites';
import { formatNum } from '../shared/theme';
import { BOOST_MULT, rewardCoins } from '../game/balance';
import type { Reward, RewardKind } from '../shared/types';
import { skinById } from '../vault/catalog';
import { ERAS } from '../data/catalog';
import { benchArt, goldRockIcon, PIP_EGG, PLACE_EGG, spriteImg } from './art';
import { animate, el, reducedMotion } from './dom';
import {
  boostIcon, buddyIcon, chestIcon, cloverIcon, coinIcon, gemIcon, giftIcon, hammerIcon, hammersIcon, keyIcon, shardIcon, workshopIcon,
} from './icons';
import { worthOf } from './prizeStage';
import { rewardTile } from './text';

const INK = '#2a130c';

// ====================================================================== the table

/** The table as a drawing: the round top, its brass rim, the walnut side and the foot. */
const drawnTable = (): string => {
  const wood = spriteUrl('kit/wood');
  return `<svg viewBox="0 0 680 420" aria-hidden="true"><defs>
    <linearGradient id="rs-side" x1="0" x2="1"><stop offset="0" stop-color="#3a1b0c"/><stop offset=".26" stop-color="#a5622f"/><stop offset=".5" stop-color="#7a431d"/><stop offset="1" stop-color="#2c1309"/></linearGradient>
    <linearGradient id="rs-rim" x1="0" x2="1"><stop offset="0" stop-color="#7a4308"/><stop offset=".25" stop-color="#fff0b4"/><stop offset=".42" stop-color="#ffc53f"/><stop offset=".72" stop-color="#b06a12"/><stop offset="1" stop-color="#5f3306"/></linearGradient>
    <radialGradient id="rs-top" cx=".36" cy=".3" r=".85"><stop offset="0" stop-color="#ffd9a0" stop-opacity=".62"/><stop offset=".42" stop-color="#c07a3a" stop-opacity=".12"/><stop offset="1" stop-color="#220d05" stop-opacity=".78"/></radialGradient>
    <pattern id="rs-wood" width="384" height="96" patternUnits="userSpaceOnUse"><rect width="384" height="96" fill="#8a4c22"/>${wood ? `<image href="${wood}" width="384" height="96" preserveAspectRatio="none"/>` : ''}</pattern></defs>
    <path d="M214 230h252l-26 118c44 10 70 24 70 40 0 42-340 42-340 0 0-16 26-30 70-40z" fill="url(#rs-side)" stroke="${INK}" stroke-width="4"/>
    <path d="M168 386c10 38 334 38 344 0" fill="none" stroke="url(#rs-rim)" stroke-width="9"/>
    <path d="M6 138v62c0 176 668 176 668 0v-62z" fill="url(#rs-side)" stroke="${INK}" stroke-width="4"/>
    <path d="M10 186c0 176 660 176 660 0" fill="none" stroke="url(#rs-rim)" stroke-width="10"/>
    <ellipse cx="340" cy="138" rx="336" ry="134" fill="url(#rs-rim)" stroke="${INK}" stroke-width="4"/>
    <ellipse cx="340" cy="138" rx="312" ry="122" fill="url(#rs-wood)" stroke="#4a2409" stroke-width="3"/>
    <ellipse cx="340" cy="138" rx="312" ry="122" fill="url(#rs-top)"/>
    <ellipse cx="340" cy="138" rx="262" ry="100" fill="none" stroke="#ffd98a" stroke-opacity=".5" stroke-width="3"/></svg>`;
};

export interface RewardStage {
  el: HTMLElement;
  /** The thing itself: a chest, a parcel, a badge. It stands on the middle of the table. */
  show: HTMLElement;
  /** Where the prizes land. */
  prizes: HTMLElement;
  /** The next padlock is off: light creeps out behind the chest. */
  warm(): void;
  /** Light stands up out of the thing and fills the room; a better chest shines brighter. */
  light(grade?: ChestGrade): void;
  /** Coins and stones fly up out of it, in an arc of their own each, and fall past the table. */
  toss(grade?: ChestGrade): void;
  /** The thing goes to the back of the table, so the prizes have the front. */
  makeRoom(): void;
}

export function rewardStage(kind: 'chest' | 'gift' | 'honour'): RewardStage {
  const node = el('div', `rs is-${kind}`);
  const room = el('div', 'rs-box');
  const table = el('span', 'rs-table');
  table.append(spriteImg('chest/stage_table', 'rs-table-art', drawnTable()));
  const show = el('div', 'rs-show');
  const back = el('div', 'rs-back');
  const cone = el('i', 'rs-cone');
  if (hasSprite('chest/light_cone')) {
    cone.classList.add('is-art');
    cone.append(spriteImg('chest/light_cone', 'rs-cone-art'));
  }
  // a pillar of light that shoots up behind the thing as it opens, and a ring that runs out over the table
  back.append(el('i', 'rs-shadow'), el('i', 'rs-beam'), el('i', 'rs-ring'), show, cone);
  const prizes = el('div', 'rs-prizes');
  const blaze = el('i', 'rs-blaze', '<i></i>');
  const pieces = kind === 'honour' || reducedMotion() ? [] : tossed(kind === 'chest' ? MOST_THROWN : 14);
  const air = el('div', 'rs-air');
  air.append(...pieces);
  room.append(blaze, table, back, air, prizes);
  let warmth = 0;
  node.append(el('i', 'rs-lamp'), room);
  return {
    el: node,
    show,
    prizes,
    warm: () => (node.dataset.warm = String(++warmth)),
    light: (grade = 'walnut') => {
      node.classList.add('is-lit');
      node.dataset.shine = grade;
      // the whole table feels the lid
      animate(room, KICK, { duration: 300, easing: 'ease-out' });
    },
    toss: (grade = 'walnut') => throwUp(pieces, grade, kind === 'chest' ? 1 : 0.7),
    makeRoom: () => node.classList.add('is-giving'),
  };
}

const KICK: Keyframe[] = [
  { transform: 'none' }, { transform: 'translate(0, 7px) scale(1.012)', offset: 0.15 }, { transform: 'translate(-4px, -4px)', offset: 0.35 },
  { transform: 'translate(3px, 2px)', offset: 0.58 }, { transform: 'translate(-1px, -1px)', offset: 0.8 }, { transform: 'none' },
];

// ====================================================================== what flies out

const COIN_ART = ['coin', 'edge'] as const;
const STONE_ART = ['sky', 'ruby', 'leaf', 'violet'] as const;
/** How many pieces a chest of each grade throws; the golden one throws them twice. */
const THROWN: Record<ChestGrade, number> = { walnut: 14, silver: 16, gold: 18 };
const MOST_THROWN = 18;

/** Made while the thing still stands shut, so every picture is unpacked before it is thrown. */
function tossed(count: number): HTMLElement[] {
  return Array.from({ length: count }, (_, i) => {
    const stone = i % 5 === 1 || i % 5 === 3;
    const piece = el('i', 'rs-piece');
    piece.append(spriteImg(`chest/toss_${stone ? STONE_ART[(i >> 1) % 4] : COIN_ART[i % 2]}`, 'rs-piece-art', stone ? gemIcon() : coinIcon()));
    return piece;
  });
}

/** Up out of the mouth, over, and down past the edge of the table. Lengths are in stage units, `reach` shortens them all. */
function throwUp(pieces: readonly HTMLElement[], grade: ChestGrade, reach: number): void {
  const host = pieces[0]?.closest<HTMLElement>('.rs-box');
  if (!host) return;
  const u = host.offsetWidth / 372;
  // on a phone on its side there is less air over the chest: the whole fan flies lower, none of it leaves the screen
  const rest = pieces[0]!.getBoundingClientRect();
  const sky = (rest.top + rest.height / 2 - (host.closest('#shell')?.getBoundingClientRect().top ?? 0)) / u;
  const lift = Math.min(1, Math.max(0.3, (sky - 50) / (300 * reach)));
  pieces.slice(0, THROWN[grade]).forEach((piece, i, all) => {
    // a fan from left to right, each a little off its place
    const side = ((i * 5) % all.length) / (all.length - 1) * 2 - 1;
    const far = (side * 205 + (Math.random() - 0.5) * 50) * reach;
    const high = (150 + Math.random() * 150 - Math.abs(side) * 40) * reach * lift;
    const size = 0.8 + Math.random() * 0.6;
    const turn = (side < 0 ? -1 : 1) * (200 + Math.random() * 320);
    const ends = -230;
    const peak = 0.36;
    const frames: Keyframe[] = Array.from({ length: 9 }, (_, k) => {
      const t = k / 8;
      // thrown up to `high`, then falling, as anything heavy does
      const y = t < peak ? high * (1 - (1 - t / peak) ** 2) : high - (high - ends) * ((t - peak) / (1 - peak)) ** 2;
      return { offset: t, opacity: t > 0.99 ? 0 : 1, transform: `translate(${far * (1 - (1 - t) ** 1.8) * u}px, ${-y * u}px) scale(${size * Math.min(1, 0.4 + t * 3)}) rotate(${turn * t}deg)` };
    });
    const timing = { duration: 1150 + Math.random() * 350, delay: (i % 6) * 34 };
    animate(piece, frames, timing);
    if (grade === 'gold') animate(piece, frames.map((f) => ({ ...f })), { ...timing, delay: timing.delay + 1500 });
  });
}

// ====================================================================== the chest

export type ChestGrade = 'walnut' | 'silver' | 'gold';
/**
 * The look of a chest says what is in it, so it can be learned: gold holds a key, silver a boost or more gems than usual.
 * Before it is opened only the key is known; the bands of the others turn as the last padlock breaks.
 */
export const chestGrade = (key: boolean): ChestGrade => (key ? 'gold' : 'walnut');
export const gradeOf = (got: readonly Reward[]): ChestGrade =>
  got.some((r) => r.kind === 'keys') ? 'gold' : got.some((r) => r.kind === 'boost') || got.filter((r) => r.kind === 'gems').length > 1 ? 'silver' : 'walnut';

/**
 * A chest is layers that lie exactly on each other (docs/v8/notes/chest-gifts.md), drawn in this order. Shut it is body
 * and lid; the lid goes over `half` to `open`, and the hoard shows as soon as it has left.
 */
const LAYERS = ['open', 'body', 'hoard', 'half', 'lid'] as const;
type Layer = (typeof LAYERS)[number];
const SHUT: readonly Layer[] = ['body', 'lid'];
const HALF: readonly Layer[] = ['body', 'hoard', 'half'];
const WIDE: readonly Layer[] = ['open', 'body', 'hoard'];
const layerName = (grade: ChestGrade, layer: Layer): string => (layer === 'hoard' ? 'chest/hoard' : `chest/${grade}_${layer}`);

/** A chest of this grade as a small still, shut or half open, for a dish or a card. */
export function chestPicture(grade: ChestGrade, ready: boolean): HTMLElement {
  const node = el('span', 'rs-still');
  const parts = (ready ? HALF : SHUT).map((l) => layerName(grade, l));
  // the walnut one is in the page from the first frame on
  if (grade === 'walnut' || !parts.every(hasSprite)) node.append(spriteImg(ready ? 'chest/ajar' : 'chest/closed', 'rs-still-whole', chestIcon()));
  else for (const name of parts) node.append(spriteImg(name, 'rs-still-part'));
  return node;
}

/** The staples the padlocks hang on, and the keyhole, as parts of the picture. */
const LOCKS = [[0.4104, 0.6834], [0.5572, 0.6637], [0.7039, 0.644]] as const;
const KEYHOLE = [0.5553, 0.8034] as const;
/** The same on `chest/closed`, which stands in until the layers have arrived. Its padlocks are painted on. */
const KEYHOLE_OLD = [0.563, 0.826] as const;

/** A brass padlock. Its sprung picture takes over when it breaks. */
const padlock = (): HTMLElement => {
  const lock = el('span', 'rs-lock');
  lock.append(spriteImg('chest/lock', 'rs-lock-art'), spriteImg('chest/lockopen', 'rs-lock-art is-sprung'));
  return lock;
};

export interface ChestActor {
  el: HTMLElement;
  /** It lands on the table. */
  drop(ms?: number): void;
  /** The next padlock springs, swings and falls. False when none is left. */
  breakLock(ms?: number): boolean;
  /** Its bands turn to another metal: what is inside is known now. */
  turn(grade: ChestGrade): void;
  /** Something inside wants out: it shakes harder and harder, the lid hops and light creeps through the seam. */
  strain(ms: number): void;
  /** The lid flies up. */
  open(ms?: number): void;
  /** Nothing to open yet: it only rattles. */
  rattle(): void;
}

const JOLT: Keyframe[] = [
  { transform: 'none' }, { transform: 'translate(-3px, 1px) rotate(-1.4deg)' }, { transform: 'translate(3px, 0) rotate(1.2deg)' },
  { transform: 'translate(-1px, 0) rotate(-0.5deg)' }, { transform: 'none' },
];

/** A tremble that grows until something gives. `size` is its last swing in px. */
const tremble = (size: number, hop: number): Keyframe[] => Array.from({ length: 17 }, (_, i) => {
  const k = (i / 16) ** 1.4;
  const side = i % 2 ? 1 : -1;
  if (!i) return { transform: 'none' };
  return { transform: `translate(${side * size * k}px, ${i % 4 === 1 ? -hop * k : 0}px) rotate(${side * 1.7 * k}deg) scale(${1 + 0.035 * k})` };
});

function frame(name: string, layer: Layer | '' = ''): HTMLElement {
  const f = el('span', `rs-frame${layer ? ` is-${layer}` : ''}`);
  const img = spriteImg(name, 'rs-frame-art');
  f.append(img);
  // decoded before the lid goes, or it would be missing for a moment the first time
  if (img instanceof HTMLImageElement && typeof img.decode === 'function') void img.decode().catch(() => undefined);
  return f;
}

/** `key`: light falls through the keyhole, because this one holds a key. */
export function chestActor(o: { grade: ChestGrade; key: boolean }): ChestActor {
  const node = el('div', 'rs-chest');
  node.dataset.grade = o.grade;
  // its layers may still be on their way: then the two pictures that came with the page do
  const whole = !LAYERS.every((l) => spriteUrl(layerName(o.grade, l))) || !spriteUrl('chest/lock');
  node.classList.toggle('is-whole', whole);
  const layers = (grade: ChestGrade): Array<{ on: Array<readonly Layer[]>; el: HTMLElement }> =>
    LAYERS.map((l) => ({ on: [SHUT, HALF, WIDE].filter((state) => state.includes(l)), el: frame(layerName(grade, l), l) }));
  let frames = whole
    ? (['closed', 'ajar'] as const).map((n) => ({ on: (n === 'closed' ? [SHUT] : [HALF, WIDE]) as Array<readonly Layer[]>, el: frame(`chest/${n}`) }))
    : layers(o.grade);
  node.append(...frames.map((f) => f.el));
  const show = (state: readonly Layer[]): void => frames.forEach((f) => f.el.classList.toggle('is-on', f.on.includes(state)));
  show(SHUT);
  const locks = (whole ? [] : LOCKS).map(([x, y]) => {
    const lock = padlock();
    lock.style.left = `${x * 100}%`;
    lock.style.top = `${y * 100}%`;
    node.append(lock);
    return lock;
  });
  if (o.key) {
    const [x, y] = whole ? KEYHOLE_OLD : KEYHOLE;
    const glow = el('span', 'rs-keyhole');
    glow.append(spriteImg('chest/keylight', 'rs-keylight', '<i></i>'));
    glow.style.left = `${x * 100}%`;
    glow.style.top = `${y * 100}%`;
    node.append(glow);
  }
  let broken = 0;
  return {
    el: node,
    drop(ms = 260) {
      animate(node, [
        { transform: 'translateY(-70%) scale(0.94, 1.05)', opacity: 0, easing: 'cubic-bezier(.5,0,.9,.6)' },
        { transform: 'translateY(-22%) scale(0.96, 1.04)', opacity: 1, offset: 0.4, easing: 'cubic-bezier(.5,0,.9,.6)' },
        { transform: 'scale(1.05, 0.93)', offset: 0.7 },
        { transform: 'translateY(-4px) scale(0.99, 1.02)', offset: 0.86 },
        { transform: 'none' },
      ], { duration: ms * 1.4 });
      dust(node);
    },
    breakLock(ms = 560) {
      if (broken > 2) return false;
      animate(node, JOLT, { duration: 200 });
      const lock = locks[broken];
      if (!lock) {
        broken++;
        return true;
      }
      const side = broken === 0 ? -1 : broken === 2 ? 1 : 0.35;
      broken++;
      lock.classList.add('is-broken');
      const fall = animate(lock, [
        { transform: 'none', opacity: 1, easing: 'ease-out' },
        { transform: `translateY(-10%) rotate(${side * -14}deg) scale(1.16)`, opacity: 1, offset: 0.14, easing: 'ease-in' },
        { transform: `translate(${side * 22}%, 20%) rotate(${side * 34}deg)`, opacity: 1, offset: 0.34, easing: 'cubic-bezier(.5,0,1,.7)' },
        { transform: `translate(${side * 60}%, 138%) rotate(${side * 96}deg)`, opacity: 1, offset: 0.62, easing: 'ease-out' },
        { transform: `translate(${side * 84}%, 112%) rotate(${side * 118}deg)`, opacity: 1, offset: 0.76, easing: 'ease-in' },
        { transform: `translate(${side * 100}%, 140%) rotate(${side * 126}deg)`, opacity: 1, offset: 0.88 },
        { transform: `translate(${side * 104}%, 140%) rotate(${side * 126}deg)`, opacity: 0 },
      ], { duration: ms, fill: 'forwards' });
      if (!fall) lock.style.opacity = '0';
      return true;
    },
    turn(grade) {
      if (whole || grade === node.dataset.grade || !LAYERS.every((l) => spriteUrl(layerName(grade, l)))) return;
      const old = frames;
      frames = layers(grade);
      old.at(-1)!.el.after(...frames.map((f) => f.el));
      node.dataset.grade = grade;
      show(SHUT);
      // the new metal comes up over the old one, which leaves when it is covered
      const gone = (): void => old.forEach((f) => f.el.remove());
      let last: Animation | null = null;
      for (const f of frames) if (f.on.includes(SHUT)) last = animate(f.el, [{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
      for (const f of old) if (f.on.includes(SHUT)) f.el.classList.add('is-on');
      if (last) last.onfinish = gone;
      else gone();
    },
    strain(ms) {
      if (reducedMotion()) return;
      animate(node, tremble(5, 7), { duration: ms });
      const lid = frames.find((x) => x.el.classList.contains('is-lid'));
      if (!lid) return;
      const hop = (up: number): Keyframe => ({ transform: `translateY(${-up}%) rotate(${-up * 1.5}deg)` });
      animate(lid.el, [hop(0), hop(0), hop(0.5), hop(0), hop(0.9), hop(0.1), hop(1.4), hop(0.5), hop(1.9)], { duration: ms });
      const seam = el('i', 'rs-seam');
      node.append(seam);
      const glow = animate(seam, [
        { opacity: 0, transform: 'rotate(-7.6deg) scale(0.3, 0.4)' }, { opacity: 0.75, transform: 'rotate(-7.6deg) scale(0.8, 0.7)', offset: 0.5 },
        { opacity: 1, transform: 'rotate(-7.6deg) scale(1.08, 1.5)' },
      ], { duration: ms, fill: 'forwards', easing: 'ease-in' });
      if (glow) glow.onfinish = () => seam.remove();
      else seam.remove();
    },
    open(ms = 200) {
      while (broken < 3) this.breakLock(200);
      node.classList.add('is-open');
      if (reducedMotion()) {
        show(WIDE);
        return;
      }
      // the lid jumps, is half way, and falls open against its stop
      const move = (layer: Layer, keys: Keyframe[], duration: number): void => {
        const f = frames.find((x) => x.el.classList.contains(`is-${layer}`));
        if (f) animate(f.el, keys, { duration, easing: 'ease-out' });
      };
      const first = ms * 0.3;
      move('lid', [{ transform: 'none' }, { transform: 'translateY(-1.5%) rotate(-4deg)' }], first);
      window.setTimeout(() => {
        show(HALF);
        move('half', [{ transform: 'scaleY(0.9)' }, { transform: 'scaleY(1.05)' }], ms * 0.35);
      }, first);
      window.setTimeout(() => {
        show(WIDE);
        move('open', [{ transform: 'scaleY(0.9)' }, { transform: 'scaleY(1.05)', offset: 0.4 }, { transform: 'none' }], 240);
      }, first + ms * 0.35);
      animate(node, [
        { transform: 'scale(1.05, 0.92)' }, { transform: 'translateY(-4%) scale(0.96, 1.05)', offset: 0.28 },
        { transform: 'scale(1.03, 0.97)', offset: 0.62 }, { transform: 'none' },
      ], { duration: 420, easing: 'ease-out' });
    },
    rattle() {
      animate(node, JOLT, { duration: 260 });
    },
  };
}

/** Two low puffs along the table where something heavy came down. */
function dust(from: HTMLElement): void {
  const host = from.closest('.rs-back');
  if (!host || reducedMotion()) return;
  for (const side of [-1, 1]) {
    const puff = el('i', 'rs-dust');
    host.append(puff);
    const go = animate(puff, [
      { transform: `translate(${side * 30}%, 0) scale(0.5)`, opacity: 0 },
      { transform: `translate(${side * 55}%, -4%) scale(0.9)`, opacity: 0.7, offset: 0.25 },
      { transform: `translate(${side * 95}%, -14%) scale(1.25)`, opacity: 0 },
    ], { duration: 620, delay: 170, fill: 'both', easing: 'ease-out' });
    if (go) go.onfinish = () => puff.remove();
    else puff.remove();
  }
}

// ====================================================================== the seven parcels

export type ParcelPart = 'closed' | 'open' | 'lid';

/** One of the week's parcels, shut or open, or the lid on its own. */
export function parcelPicture(day: number, part: ParcelPart): HTMLElement {
  const name = `gift/${day}_${part}`;
  const node = el('span', `rs-parcel is-${part}${day === 4 ? ' is-teal' : ''}`);
  if (hasSprite(name)) node.append(spriteImg(name, 'rs-parcel-art', part === 'lid' ? '' : giftIcon()));
  else {
    // no picture of it: the icon stands for them all
    if (part !== 'lid') node.append(el('span', 'rs-parcel-art', giftIcon()));
  }
  return node;
}

export interface ParcelActor {
  el: HTMLElement;
  drop(): void;
  /** It swells and trembles before it gives. */
  strain(ms: number): void;
  /** The string snaps and the lid flies off. Returns when it is open (ms). */
  open(): number;
  rattle(): void;
}

/** How each lid goes: its hinge in the picture, and its way. The tube's cap leaves along the tube, the safe's door swings. */
const LIDS: ReadonlyArray<{ at: string; way: Keyframe[] }> = [
  { at: '48.9% 42.3%', way: [{ transform: 'translateY(-34%) scale(1.04, 0.96)', opacity: 1 }, { transform: 'translateY(-52%) scale(1.08, 0.9)', opacity: 0 }] },
  { at: '41.1% 39.3%', way: [{ transform: 'translate(-3%, -26%) rotate(-24deg)', opacity: 1 }, { transform: 'translate(-14%, -34%) rotate(-52deg)', opacity: 0 }] },
  { at: '50% 42.1%', way: [{ transform: 'translateY(-42%)', opacity: 1 }, { transform: 'translate(46%, -26%) rotate(42deg)', opacity: 0 }] },
  { at: '50% 42.2%', way: [{ transform: 'translateY(-40%)', opacity: 1 }, { transform: 'translateY(-58%)', opacity: 0 }] },
  { at: '74.7% 67.4%', way: [{ transform: 'translate(14%, 9%) rotate(30deg)', opacity: 1 }, { transform: 'translate(34%, 15%) rotate(120deg)', opacity: 0 }] },
  { at: '50% 26.9%', way: [{ transform: 'translateY(-26%) rotate(12deg)', opacity: 1 }, { transform: 'translate(20%, -34%) rotate(56deg)', opacity: 0 }] },
  { at: '32.5% 61.9%', way: [{ transform: 'scaleX(0.4) skewY(-6deg)', opacity: 1 }, { transform: 'scaleX(0.12) skewY(-10deg)', opacity: 0 }] },
];
export const SNAP_MS = 200;
export function parcelActor(day: number, open = false): ParcelActor {
  const node = el('div', 'rs-gift');
  const shut = parcelPicture(day, 'closed');
  const wide = parcelPicture(day, 'open');
  const lid = parcelPicture(day, 'lid');
  shut.hidden = open;
  wide.hidden = !open;
  lid.hidden = true;
  const { at, way } = LIDS[day - 1]!;
  lid.style.transformOrigin = at;
  // what is in the glass jar is seen before it is open
  const gems = hasSprite(`gift/${day}_gems`) && !open ? el('span', 'rs-parcel') : null;
  gems?.append(spriteImg(`gift/${day}_gems`, 'rs-parcel-art'));
  if (gems) gems.hidden = true;
  node.append(wide, ...(gems ? [gems] : []), shut, lid);
  return {
    el: node,
    drop() {
      animate(node, [
        { transform: 'translateY(-46%)', opacity: 0, easing: 'cubic-bezier(.5,0,.9,.6)' }, { transform: 'scale(1.05, 0.93)', opacity: 1, offset: 0.62 },
        { transform: 'translateY(-4px)', offset: 0.84 }, { transform: 'none' },
      ], { duration: 340 });
      dust(node);
    },
    strain(ms) {
      animate(node, tremble(4, 5), { duration: ms });
    },
    open() {
      const go = (): void => {
        shut.hidden = true;
        wide.hidden = false;
        if (reducedMotion()) return;
        lid.hidden = false;
        if (gems) gems.hidden = false;
        const fly = animate(lid, [{ transform: 'none', opacity: 1 }, { ...way[0]!, offset: 0.5 }, way[1]!], { duration: 520, fill: 'forwards', easing: 'ease-out' });
        const melt = gems && animate(gems, [{ opacity: 1 }, { opacity: 0, transform: 'scale(1.04)' }], { duration: 250, delay: 300, fill: 'both' });
        if (melt) melt.onfinish = () => gems.remove();
        if (fly) fly.onfinish = () => (lid.hidden = true);
        animate(node, [{ transform: 'scale(1.02, 0.96)' }, { transform: 'scale(0.98, 1.04)', offset: 0.35 }, { transform: 'none' }], { duration: 300 });
      };
      if (reducedMotion()) {
        go();
        return 0;
      }
      animate(node, [{ transform: 'none' }, { transform: 'scale(1.07, 0.88) rotate(-1.5deg)', offset: 0.6 }, { transform: 'scale(1.02, 0.96)' }], { duration: SNAP_MS, easing: 'ease-in' });
      window.setTimeout(go, SNAP_MS);
      return SNAP_MS;
    },
    rattle() {
      animate(node, JOLT, { duration: 260 });
    },
  };
}

// ====================================================================== the prizes

/** What lies on the table for a prize. `egg` and `dust` have no reward of their own yet; other screens ask for them. */
export type PrizeObject = RewardKind | 'egg' | 'dust';

const EGG_SVG = `<svg viewBox="0 0 100 100" aria-hidden="true"><defs><radialGradient id="rs-egg" cx=".36" cy=".26" r=".85"><stop offset="0" stop-color="#fff"/><stop offset=".24" stop-color="#dff6ff"/><stop offset=".66" stop-color="#6cc3ee"/><stop offset="1" stop-color="#1f5f9c"/></radialGradient></defs>
  <path d="M50 6c20 0 32 27 32 47 0 22-14 37-32 37S18 75 18 53C18 33 30 6 50 6z" fill="url(#rs-egg)" stroke="${INK}" stroke-width="4"/><g fill="#1f5f9c" opacity=".5"><circle cx="38" cy="62" r="5"/><circle cx="64" cy="34" r="4"/><circle cx="62" cy="68" r="3.500"/><circle cx="35" cy="40" r="3"/></g></svg>`;

/** The rendered object (chest/prize_*, or `own`: a picture other pages show for the same prize), the icon that stands in for it, and how that one is heaped up: left, top and width in percent. */
const OBJECTS: Record<PrizeObject, { art: string; own?: string; icon: () => string; heap?: ReadonlyArray<readonly [number, number, number]> }> = {
  coins: { art: 'coins', icon: coinIcon, heap: [[17, 22, 44], [40, 20, 44], [0, 53, 46], [54, 53, 46], [27, 50, 48]] },
  gems: { art: 'gems', icon: gemIcon, heap: [[24, 6, 52], [0, 44, 54], [46, 42, 56]] },
  keys: { art: 'key', icon: keyIcon },
  boost: { art: '', own: 'land/road_double', icon: boostIcon },
  fever: { art: '', icon: goldRockIcon },
  hammer: { art: 'case', icon: hammersIcon },
  skin: { art: '', icon: hammersIcon },
  power: { art: '', icon: hammerIcon },
  fortune: { art: '', icon: cloverIcon },
  buddy: { art: '', icon: buddyIcon },
  chest: { art: '', icon: chestIcon },
  workshop: { art: '', icon: workshopIcon },
  egg: { art: 'egg', icon: () => EGG_SVG },
  dust: { art: 'dust', icon: shardIcon },
  forge: { art: '', icon: hammersIcon },
};

/** A prize as a thing that can stand on a table: a heap of coins, a key, an egg. */
export function prizeObject(kind: PrizeObject): HTMLElement {
  const { art, own, icon, heap } = OBJECTS[kind];
  const node = el('span', `rs-obj is-${kind}`);
  const name = own ?? `chest/prize_${art}`;
  if ((own || art) && hasSprite(name)) {
    // (its shadow is in the picture)
    node.classList.add('is-art');
    node.append(spriteImg(name, 'rs-obj-art', icon()));
  } else if (kind === 'chest') node.append(spriteImg('chest/closed', 'rs-obj-art', icon()));
  else if (kind === 'fever') node.append(spriteImg('geode/1-golden', 'rs-obj-art', icon()));
  else if (heap) {
    for (const [x, y, w] of heap) {
      const one = el('span', 'rs-obj-one', icon());
      one.style.cssText = `left:${x}%;top:${y}%;width:${w}%;height:${w}%`;
      node.append(one);
    }
  } else node.append(el('span', 'rs-obj-art', icon()));
  return node;
}

/** A hammer lies there as itself. */
function hammerObject(id: string): HTMLElement {
  const node = el('span', 'rs-obj is-hammer');
  node.append(spriteImg(`hammer/${id}`, 'rs-obj-art', hammersIcon()));
  return node;
}

/** A skin lies there as itself, if its picture is in the build. */
function skinObject(id: string): HTMLElement {
  const name = [`skins/stills_${id}`, `skins/${id}`].find(hasSprite);
  if (!name) return prizeObject('skin');
  const node = el('span', 'rs-obj is-hammer');
  node.append(spriteImg(name, 'rs-obj-art', hammersIcon()));
  return node;
}

/** An egg that is promised, a rare one, and Pip's own. */
function eggObject(r: Reward): HTMLElement {
  const node = el('span', 'rs-obj is-hammer');
  node.append(spriteImg(r.kind === 'buddy' ? PIP_EGG : r.epic ? 'nest/egg_epic' : PLACE_EGG, 'rs-obj-art', EGG_SVG));
  return node;
}

/** The bench of its era, as the Level Road shows it. */
function benchObject(era = 0): HTMLElement {
  const node = el('span', 'rs-obj is-workshop is-art');
  node.append(spriteImg(benchArt(era), 'rs-obj-art', workshopIcon()));
  return node;
}

/** The figure and the word beside a prize. */
export function prizeWords(r: Reward, tier: number): [string, string] {
  const many = r.amount !== 1;
  switch (r.kind) {
    case 'coins': return [formatNum(rewardCoins(r.amount, tier)), 'coins'];
    case 'gems': return [formatNum(r.amount), many ? 'gems' : 'gem'];
    case 'keys': return [formatNum(r.amount), many ? 'keys' : 'key'];
    case 'chest': return [formatNum(r.amount), many ? 'chests' : 'chest'];
    case 'power': return [`+${r.amount}`, 'Power'];
    case 'fortune': return [`+${r.amount}`, 'Fortune'];
    case 'buddy': return many ? [`+${r.amount}`, 'Buddy'] : ['Egg', "Pip's"];
    case 'boost': return [`${BOOST_MULT}x coins`, `${r.amount} rocks`];
    case 'fever': return ['Gold', 'Fever'];
    case 'hammer': return ['New', 'hammer'];
    case 'skin': return ['Skin', skinById(r.skin ?? '')?.name ?? 'new'];
    case 'workshop': return ['New', ERAS[r.era ?? 0]?.name ?? 'bench'];
    case 'egg': return many ? [`${r.amount}`, 'eggs'] : ['Egg', r.epic ? 'epic' : 'for the nest'];
    case 'forge': return ['+1', 'forge step'];
  }
}

/**
 * Where prizes stand: across the front of the table, the best in the middle of an odd number; the fourth and fifth
 * beside the chest. x from the middle, y from the middle of the table top, in u. More than five need the tray.
 */
const SPOTS: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  [], [[0, 44]], [[-52, 44], [52, 44]], [[-88, 42], [88, 42], [0, 42]], [[-114, 36], [-38, 36], [38, 36], [114, 36]],
  [[-132, -14], [132, -14], [-62, 46], [62, 46], [0, 46]],
];
export const TABLE_HOLDS = SPOTS.length - 1;

export interface Landing {
  tiles: HTMLElement[];
  /** When the last one lies still (ms from now). */
  done: number;
}

export interface LandOptions {
  tier: number;
  /** Timer that plays the beats; a screen that can be hurried brings its own. */
  later?: (ms: number, fn: () => void) => void;
  /** Milliseconds until the first one leaps. */
  start?: number;
  gap?: number;
  /** Put them down later with `land()` instead of now. */
  hold?: boolean;
  onLeap?: (i: number) => void;
  onLand?: (tile: HTMLElement, i: number) => void;
}

const FLY_MS = 460;
const RISE_LANDS = 0.78;
/** Out of a chest or a parcel a prize first rises into the light, stays a moment to be seen, then goes to its card. */
const RISE_MS = 820;

/** One prize as it stands on the table, still unseen if `hidden`. */
function prizeTile(r: Reward, tier: number): HTMLElement {
  const t = rewardTile(r, tier);
  const [figure, word] = prizeWords(r, tier);
  const tile = el('div', `rw-tile is-${r.kind} is-g${worthOf(r)}`);
  tile.style.setProperty('--hue', t.hue);
  tile.setAttribute('role', 'img');
  tile.setAttribute('aria-label', t.label);
  tile.append(el('i', 'rw-tile-flare'), el('i', 'rs-under'), r.kind === 'hammer' && r.hammer ? hammerObject(r.hammer) : r.kind === 'skin' && r.skin ? skinObject(r.skin)
    : r.kind === 'egg' || (r.kind === 'buddy' && r.amount === 1) ? eggObject(r) : r.kind === 'workshop' ? benchObject(r.era) : prizeObject(r.kind), el('b', '', figure), el('small', '', word));
  return tile;
}

/** A prize leaps out of the middle of the stage in an arc and lands where it stands. */
export function leapOut(tile: HTMLElement, rise = false): void {
  tile.classList.remove('is-waiting');
  const host = tile.closest('.rs-prizes');
  if (!host) return;
  const obj = tile.querySelector<HTMLElement>('.rs-obj')!;
  const from = (host.closest('.rs-box') ?? host).getBoundingClientRect();
  const at = obj.getBoundingClientRect();
  const dx = from.left + from.width / 2 - (at.left + at.width / 2);
  // the mouth of a parcel is 190 u above the foot of the stage, which is 372 u wide, and that of a chest 235 u
  const dy = from.bottom - (from.width / 372) * (host.closest('.is-chest') ? 235 : 190) - (at.top + at.height / 2);
  const turn = dx > 0 ? -1 : 1;
  if (rise) {
    // `up` keeps it below the title, however short the screen is
    const roof = (host.closest('.rs')?.getBoundingClientRect().top ?? 0) + at.height * 0.9 - (at.top + at.height / 2);
    const up = Math.max(dy - at.height * 1.15, roof);
    animate(obj, [
      { transform: `translate(${dx}px, ${dy}px) scale(0.2)`, opacity: 0, easing: 'cubic-bezier(.15,.8,.3,1)' },
      { transform: `translate(${dx}px, ${dy + (up - dy) * 0.6}px) scale(0.95)`, opacity: 1, offset: 0.14, easing: 'cubic-bezier(.2,.7,.4,1)' },
      { transform: `translate(${dx}px, ${up}px) scale(1.7) rotate(${turn * 4}deg)`, opacity: 1, offset: 0.34, easing: 'ease-in-out' },
      { transform: `translate(${dx}px, ${up - 5}px) scale(1.75) rotate(${turn * -3}deg)`, opacity: 1, offset: 0.5, easing: 'cubic-bezier(.5,0,.8,.55)' },
      { transform: 'none', offset: RISE_LANDS }, { transform: 'scale(1.16, 0.82)', offset: 0.86 },
      { transform: 'translateY(-5px) scale(0.98, 1.03)', offset: 0.94 }, { transform: 'none' },
    ], { duration: RISE_MS });
    return;
  }
  // the way of a throw: steady sideways, up and over in height
  const top = Math.min(dy, 0) - at.height * 0.9;
  const frames: Keyframe[] = [0, 0.2, 0.4, 0.6, 0.8, 1].map((k) => {
    const y = (1 - k) * (1 - k) * dy + 2 * k * (1 - k) * (top * 1.25);
    return { transform: `translate(${dx * (1 - k)}px, ${y}px) scale(${0.3 + 0.7 * Math.min(1, k * 1.7)}) rotate(${(1 - k) * 70 * turn}deg)`, opacity: k ? 1 : 0, offset: k * 0.74 };
  });
  frames.push({ transform: 'scale(1.14, 0.84)', offset: 0.82 }, { transform: 'translateY(-5px) scale(0.98, 1.03)', offset: 0.91 }, { transform: 'none' });
  animate(obj, frames, { duration: FLY_MS });
}

/**
 * Prizes as objects on the table (or on a tray, when there are too many for it). `host` is the `prizes` of a
 * rewardStage, or any box that is positioned and has a size. The best one is put down last, under a beam of its colour.
 */
export function landPrizes(rewards: readonly Reward[], host: HTMLElement, o: LandOptions): Landing {
  const later = o.later ?? ((ms: number, fn: () => void): void => void window.setTimeout(fn, ms));
  const best = rewards.reduce((m, r) => Math.max(m, worthOf(r)), 0);
  const sorted = rewards.map((r, i) => ({ r, i })).sort((a, b) => worthOf(a.r) - worthOf(b.r) || a.i - b.i);
  const tray = rewards.length > TABLE_HOLDS;
  host.closest('.rs')?.classList.toggle('is-tray', tray);
  host.classList.toggle('is-tray', tray);
  host.classList.toggle('is-close', rewards.length === 4 || rewards.length === 5);
  // what comes out of a chest or a parcel lies on cards along the front; what a level gives stands on the table
  const cards = !tray && !!host.closest('.is-chest, .is-gift');
  host.classList.toggle('is-cards', cards);
  host.dataset.count = String(rewards.length);
  host.closest<HTMLElement>('.rs')?.classList.toggle('is-crowded', cards && rewards.length > 4);
  const spots = cards ? undefined : SPOTS[rewards.length];
  const tiles: HTMLElement[] = [];
  const order: HTMLElement[] = [];
  for (const { r, i } of sorted) {
    const tile = prizeTile(r, o.tier);
    const spot = spots?.[order.length];
    if (spot) {
      tile.style.setProperty('--x', String(spot[0]));
      tile.style.setProperty('--y', String(spot[1]));
    }
    tile.classList.add('is-waiting');
    tiles[i] = tile;
    order.push(tile);
  }
  if (best > 0) order[order.length - 1]?.classList.add('is-best');
  host.replaceChildren(...order);
  const calm = reducedMotion();
  const rise = cards && !o.hold;
  const fly = rise ? RISE_MS : FLY_MS;
  const lands = rise ? RISE_LANDS : 0.74;
  const gap = calm ? 0 : (o.gap ?? (rise ? Math.min(330, 1000 / Math.max(1, order.length)) : Math.min(160, 1300 / Math.max(1, order.length))));
  const start = o.start ?? 0;
  if (!o.hold) {
    order.forEach((tile, k) => {
      later(start + k * gap, () => {
        o.onLeap?.(k);
        leapOut(tile, rise);
      });
      later(start + k * gap + (calm ? 0 : fly * lands), () => {
        tile.classList.add('is-landed');
        o.onLand?.(tile, tiles.indexOf(tile));
      });
    });
  }
  return { tiles, done: start + Math.max(0, order.length - 1) * gap + (calm ? 200 : fly + 120) };
}
