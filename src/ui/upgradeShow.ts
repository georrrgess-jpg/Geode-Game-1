/**
 * Buying an upgrade, told in half a second: coins fly from the wallet to the button, the card dips and its
 * number rolls to the new one, the segment fills, and one spark flies from the card to the thing it improved.
 * (The answer on the bench is render/upgradeAnswer.ts.) It never blocks a swing and says no words over the rock.
 *
 * Every node that flies is made once and only moved, so ten quick buys cost no more than one.
 */
import { lookOf } from '../buddy/skins';
import { buddyFullBonus, FORTUNE_STAR_STEP, MILESTONE_EVERY, MILESTONE_GEMS, rarePercent } from '../game/balance';
import { hasSprite } from '../render/sprites';
import { ANSWER_GAP, ANSWER_WAIT, ownerSpot } from '../render/upgradeAnswer';
import { formatNum } from '../shared/theme';
import type { Engine, UpgradeKind } from '../shared/types';
import { animate, burst, centreIn, el, pop, reducedMotion, setClass, setText } from './dom';
import { coinIcon, gemIcon } from './icons';
import { atLimit, growsAt, bonusText, coinsPerCrack, UPGRADE_LOOK, upgradeLevel } from './text';

interface Point { x: number; y: number }

// ---------- the number ----------
/** What an upgrade is worth at a level, as the number that grows. */
function worth(engine: Engine, kind: UpgradeKind, level: number): number {
  if (kind === 'hammer') return coinsPerCrack(engine, level);
  return kind === 'luck' ? rarePercent(level, engine.state().equippedHammer) : buddyFullBonus(level);
}

export function worthText(engine: Engine, kind: UpgradeKind, level: number): string {
  const v = worth(engine, kind, level);
  return kind === 'hammer' ? formatNum(v) : kind === 'luck' ? `${v}%` : level === 0 ? 'Off' : bonusText(v);
}

/** What the levels from `from` to `to` have added. */
export function gainText(engine: Engine, kind: UpgradeKind, from: number, to: number): string {
  const by = worth(engine, kind, to) - worth(engine, kind, from);
  if (kind === 'hammer') return by > 0 ? `+${formatNum(by)} coins` : `More at Lv ${growsAt(engine, to)}`;
  if (kind === 'luck') return `+${by}% rare`;
  return from === 0 && engine.view().lead === 'pip' ? 'Pip joins you' : `${bonusText(by)} pay`;
}

/**
 * The old number turning into the new one, digit by digit, counted from the right. Digits that stay the same
 * stand still, so what moved is what grew. The new number is in place from the start, only below its window.
 */
export function rollHtml(old: string, now: string): string {
  const n = Math.max(old.length, now.length);
  const a = old.padStart(n, ' ');
  const b = now.padStart(n, ' ');
  let out = '';
  for (let i = 0; i < n; i++) {
    const [was, is] = [a[i]!.trim(), b[i]!.trim()];
    out += was === is ? `<i><b>${is}</b></i>` : `<i class="is-turning"><s>${was}</s><b>${is}</b></i>`;
  }
  return out;
}

/** The lead as the bench draws him until every buddy has a picture of his own. */
export const leadForm = (engine: Engine): number => engine.view().buddyForm;

/** The picture of the buddy who stands on the bench. Levels never change it: only another lead does. */
export function leadPicture(engine: Engine): string {
  const lead = engine.view().lead ?? 'pip';
  for (const who of [lookOf(lead), lead]) if (hasSprite(`buddy/${who}_still`)) return `buddy/${who}_still`;
  return `buddy/${leadForm(engine)}-idle`;
}

/** Where this stands, or the first of the others that is on the screen: small shells hide parts of a card. */
function seenIn(root: Element, ...nodes: Array<Element | null>): Point | null {
  for (const n of nodes) if (n && n.getBoundingClientRect().width > 0) return centreIn(root, n);
  return null;
}

// ---------- hold to buy ----------
const HOLD_AFTER = 340;
const PACE = 140;
const FAST = 80;

/**
 * Tap to buy once, hold to buy on: one every 140 ms, faster after five. `act` returns false to stop. The click that
 * ends a hold buys nothing.
 */
export function holdToBuy(node: HTMLElement, act: () => boolean): void {
  let timer = 0;
  let bought = 0;
  const stop = (): void => {
    window.clearTimeout(timer);
    timer = 0;
  };
  node.addEventListener('pointerdown', (ev) => {
    if (ev.button > 0) return;
    stop();
    bought = 0;
    const run = (): void => {
      bought++;
      if (!node.isConnected || !act()) return stop();
      timer = window.setTimeout(run, bought < 5 ? PACE : FAST);
    };
    timer = window.setTimeout(run, HOLD_AFTER);
  });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave', 'blur']) node.addEventListener(type, stop);
  node.addEventListener('click', (ev) => {
    ev.stopPropagation();
    stop();
    // detail 0 is a keyboard activation, which never follows a hold
    if (bought && ev.detail !== 0) bought = 0;
    else act();
  });
}

// ---------- what flies ----------
/** A few nodes of one kind that are kept in the page and flown again and again. */
function flock(layer: HTMLElement, cls: string, html: string, size: number): (i: number) => HTMLElement {
  const nodes: HTMLElement[] = [];
  let at = 0;
  return (i) => {
    if (nodes[0] && nodes[0].parentNode !== layer) nodes.length = 0;
    while (nodes.length < size) {
      const n = el('i', cls, html);
      nodes.push(n);
      layer.appendChild(n);
    }
    if (i === 0) at++;
    return nodes[(at * 7 + i) % size]!;
  };
}

const COINS = 6;
const coinFlocks = new WeakMap<HTMLElement, (i: number) => HTMLElement>();

/** Coins from the wallet to the button, there in 180 ms. Fewer when one buy follows the other. */
export function payCoins(layer: HTMLElement, from: Point, to: Point, quick = false): void {
  if (reducedMotion()) return;
  let next = coinFlocks.get(layer);
  if (!next) coinFlocks.set(layer, (next = flock(layer, 'up-coin', coinIcon(), COINS * 2)));
  const n = quick ? 3 : COINS;
  for (let i = 0; i < n; i++) {
    const side = (i % 2 ? 1 : -1) * (10 + i * 7);
    const sx = from.x + (i - n / 2) * 4;
    const tx = to.x + (i - (n - 1) / 2) * 11;
    const put = (x: number, y: number, s: number): string => `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%) scale(${s})`;
    animate(next(i), [
      { transform: put(sx, from.y, 0.7), opacity: 0 },
      { transform: put(sx + (tx - sx) * 0.14 + side, from.y + (to.y - from.y) * 0.16, 1.15), opacity: 1, offset: 0.25 },
      { transform: put(tx, to.y, 0.8), opacity: 1, offset: 0.94 },
      { transform: put(tx, to.y, 0.5), opacity: 0 },
    ], { duration: 150, delay: i * 9, easing: 'cubic-bezier(.35,.1,.75,.7)', fill: 'backwards' });
  }
}

const gemFlocks = new WeakMap<HTMLElement, (i: number) => HTMLElement>();

/** How far the middle of the row of gems keeps from the edges, and when the first of them is home. */
const GEM_EDGE = 68;
export const GEMS_HOME = 1000;

/** The gems of a full row: they spring up, hang there for a blink (at `hang`), and go home one after another. */
export function payGems(layer: HTMLElement, from: Point, to: Point, pill: Element, hang: Point = { x: from.x - 14, y: from.y - 60 }, brisk = false): void {
  if (reducedMotion()) return;
  let next = gemFlocks.get(layer);
  if (!next) gemFlocks.set(layer, (next = flock(layer, 'up-gem', gemIcon(), MILESTONE_GEMS * 2)));
  const put = (x: number, y: number, s: number): string => `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%) scale(${s})`;
  const middle = Math.max(GEM_EDGE, Math.min(hang.x, layer.clientWidth - GEM_EDGE));
  const height = Math.max(36, hang.y);
  if (brisk) {
    // a small card has no room for a row of them: three leave its corner at once
    for (let i = 0; i < 3; i++) {
      const run = animate(next(i), [
        { transform: put(from.x, from.y, 0.5), opacity: 0 },
        { transform: put(from.x + (to.x - from.x) * 0.12, from.y + (to.y - from.y) * 0.12, 1), opacity: 1, offset: 0.2 },
        { transform: put(to.x, to.y, 0.9), opacity: 1, offset: 0.96 },
        { transform: put(to.x, to.y, 0.6), opacity: 0 },
      ], { duration: 420, delay: 420 + i * 70, easing: 'cubic-bezier(.4,.1,.7,.8)', fill: 'backwards' });
      if (run) run.onfinish = () => pop(pill, 1.22, 200);
    }
    return;
  }
  for (let i = 0; i < MILESTONE_GEMS; i++) {
    const u = i - (MILESTONE_GEMS - 1) / 2;
    const hx = middle + u * 21;
    const hy = height - (2 - Math.abs(u)) * 8;
    const run = animate(next(i), [
      { transform: put(from.x, from.y, 0.4), opacity: 0, easing: 'cubic-bezier(.1,.8,.3,1.2)' },
      { transform: put(hx, hy, 1.15), opacity: 1, offset: 0.3 },
      { transform: put(hx, hy + 4, 1), opacity: 1, offset: 0.5, easing: 'cubic-bezier(.5,0,.8,.5)' },
      { transform: put(to.x, to.y, 0.95), opacity: 1, offset: 0.97 },
      { transform: put(to.x, to.y, 0.6), opacity: 0 },
    ], { duration: 860, delay: 170 + i * 42, fill: 'backwards' });
    if (run && i % 2 === 0) run.onfinish = () => pop(pill, 1.22, 240);
  }
}

export interface ShowCard {
  node: HTMLElement;
  buy: HTMLElement;
  pic: HTMLElement;
  /** Says the new level in its place for a moment (`data-level`). */
  name: HTMLElement;
  level: HTMLElement;
  /** The window the number rolls in; it stands over the card's own two numbers. */
  roll: HTMLElement;
  gain: HTMLElement;
  pips: HTMLElement;
  /** While it is set the card keeps its row of segments full. */
  full: boolean;
}

export interface UpgradeShow {
  /** A level was bought from its card. */
  bought(kind: UpgradeKind): void;
  /** That level filled the fifth segment: its gems go home. Returns when the first is there, in ms; 0 if none fly. */
  prize(kind: UpgradeKind): number;
}

/**
 * How each card takes it, its body, its picture and the light that crosses it: Power is struck, Fortune turns over
 * for luck, the buddy jumps.
 */
const MOVES: Record<UpgradeKind, readonly [Keyframe[], Keyframe[], Keyframe[]]> = {
  hammer: [
    [{ transform: 'none' }, { transform: 'translateY(6px) scale(1.04,0.94)', offset: 0.22 }, { transform: 'translateY(-5px) scale(0.99,1.03)', offset: 0.55 }, { transform: 'none' }],
    [{ transform: 'none' }, { transform: 'rotate(-24deg) scale(1.15)', offset: 0.24 }, { transform: 'rotate(16deg) scale(1.3)', offset: 0.46 }, { transform: 'none' }],
    [{ transform: 'translateY(-60%)', opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.75 }, { transform: 'translateY(60%)', opacity: 0 }],
  ],
  luck: [
    [{ transform: 'none' }, { transform: 'translateY(-4px) rotate(-1.8deg) scale(1.03)', offset: 0.3 }, { transform: 'translateY(-3px) rotate(1.4deg) scale(1.03)', offset: 0.62 }, { transform: 'none' }],
    [{ transform: 'none' }, { transform: 'rotate(200deg) scale(1.35)', offset: 0.5 }, { transform: 'rotate(360deg)' }],
    [{ transform: 'translateX(-110%) skewX(-18deg)', opacity: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 1, offset: 0.75 }, { transform: 'translateX(110%) skewX(-18deg)', opacity: 0 }],
  ],
  chisel: [
    [{ transform: 'none' }, { transform: 'translateY(4px)', offset: 0.18 }, { transform: 'translateY(-7px)', offset: 0.48 }, { transform: 'translateY(2px)', offset: 0.78 }, { transform: 'none' }],
    [{ transform: 'none' }, { transform: 'scale(1.18,0.8)', offset: 0.14 }, { transform: 'translateY(-13px) scale(1.12,1.24)', offset: 0.42 }, { transform: 'scale(1.16,0.86)', offset: 0.74 }, { transform: 'none' }],
    [{ transform: 'translateY(40%) scale(0.4)', opacity: 0 }, { opacity: 1, offset: 0.35 }, { transform: 'translateY(0) scale(1.5)', opacity: 0 }],
  ],
};

interface Chain { from: number; at: number; last: number; timer: number; spark: number; sparked: number }
/** Buys closer together than this are one purchase that adds up. */
const TOGETHER = 400;
const SHOWN = 650;

export function createUpgradeShow(o: {
  root: HTMLElement;
  fx: HTMLElement;
  engine: Engine;
  coin: Element;
  cards: Record<UpgradeKind, ShowCard>;
  /** Write the card again from the state of the game. */
  sync(kind: UpgradeKind): void;
}): UpgradeShow {
  const { root, fx, engine, cards } = o;
  const chain = (): Chain => ({ from: 0, at: 0, last: -1e9, timer: 0, spark: 0, sparked: -1e9 });
  const chains: Record<UpgradeKind, Chain> = { hammer: chain(), luck: chain(), chisel: chain() };
  const sparks = flock(fx, 'up-spark', '', 3);
  const star = el('i', 'up-star');
  // the gold that runs over a card as its coins arrive: one for each, made once
  const golds = {} as Record<UpgradeKind, Element>;
  for (const kind of Object.keys(cards) as UpgradeKind[]) {
    const gold = el('i', 'up-gold', '<i class="up-sheen"></i>');
    cards[kind].node.append(gold);
    golds[kind] = gold.firstElementChild!;
  }
  let stars = engine.state().fortuneStar;

  /** From the card to the owner in 160 ms, with a tail that points back the way it came. */
  const fly = (kind: UpgradeKind): void => {
    const c = chains[kind];
    c.spark = 0;
    c.sparked = performance.now();
    // nothing flies over a window that has come up since
    if (reducedMotion() || !cards[kind].node.isConnected || root.querySelector('.reveal')) return;
    const from = centreIn(root, cards[kind].node);
    const to = ownerSpot(kind);
    if (!to.x) return;
    from.y -= 26;
    const turn = Math.atan2(to.y - from.y, to.x - from.x);
    const node = sparks(0);
    node.style.setProperty('--hue', UPGRADE_LOOK[kind].hue);
    const put = (p: Point, s: string): string => `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-50%) rotate(${turn.toFixed(3)}rad) scale(${s})`;
    animate(node, [
      { transform: put(from, '0.3,0.9'), opacity: 0 },
      { transform: put({ x: from.x + (to.x - from.x) * 0.12, y: from.y + (to.y - from.y) * 0.12 }, '1,1'), opacity: 1, offset: 0.2 },
      { transform: put({ x: from.x + (to.x - from.x) * 0.9, y: from.y + (to.y - from.y) * 0.9 }, '1.15,0.9'), opacity: 1, offset: 0.9 },
      { transform: put(to, '0.4,1.4'), opacity: 0 },
    ], { duration: 175, easing: 'cubic-bezier(.4,.1,.8,.8)' });
  };

  const settle = (kind: UpgradeKind): void => {
    chains[kind].timer = 0;
    cards[kind].node.classList.remove('is-rolling');
  };

  return {
    bought(kind) {
      const card = cards[kind];
      const c = chains[kind];
      const now = performance.now();
      const level = upgradeLevel(engine, kind);
      const quick = now - c.last < TOGETHER;
      // a Fortune star comes as the same event, but no level does
      const { fortuneStar } = engine.state();
      const starred = kind === 'luck' && fortuneStar > stars && atLimit(engine, kind) && engine.fortuneStars().open;
      stars = fortuneStar;
      if (!quick) {
        c.from = level - 1;
        c.at = starred ? level : level - 1;
      }
      c.last = now;
      payCoins(fx, centreIn(root, o.coin), centreIn(root, card.buy), quick);
      const text = worthText(engine, kind, level);
      if (!quick) {
        // the coins are in: a ring and sparks round the price, and gold over the whole card
        window.setTimeout(() => {
          if (!card.buy.isConnected || root.querySelector('.reveal')) return;
          const at = centreIn(root, card.buy);
          burst(fx, at.x, at.y, ['#FFE07A', '#FFFFFF', UPGRADE_LOOK[kind].hue], 14, 62);
        }, 150);
        animate(card.buy, [{ scale: 1 }, { scale: 0.93, offset: 0.25 }, { scale: 1.07, offset: 0.6 }, { scale: 1 }], { duration: 340, delay: 110, easing: 'ease-out' });
        animate(golds[kind], [{ transform: 'translateX(-130%) skewX(-16deg)', opacity: 1 }, { transform: 'translateX(230%) skewX(-16deg)', opacity: 1 }], { duration: 560, delay: 170, easing: 'cubic-bezier(.35,.1,.5,1)' });
        const [body, pic, light] = MOVES[kind];
        animate(card.node, body, { duration: 420, delay: 90, easing: 'ease-out' });
        animate(card.pic, pic, { duration: 520, delay: 110, easing: 'ease-out' });
        const heat = card.node.querySelector<HTMLElement>('.up-heat > i');
        if (heat) animate(heat, light, { duration: 460, delay: 90, easing: 'ease-in-out' });
        // the new number lands as the last digit has turned
        const small = root.clientHeight <= 600; // the gain stands right between the level and the number there
        const top = small ? 1 : text.length > 6 ? 1.12 : 1.3; // (no more room than that)
        animate(card.roll, [{ scale: 1 }, { scale: 1, offset: 0.4 }, { scale: top, offset: 0.62 }, { scale: top, offset: 0.76 }, { scale: 1 }], { duration: 640, easing: 'ease-out' });
        animate(card.level, [{ scale: 1 }, { scale: small ? 1 : 1.3, offset: 0.4 }, { scale: 1 }], { duration: 420, delay: 120, easing: 'ease-out' });
      } else {
        animate(card.roll, [{ scale: 1.14 }, { scale: 1 }], { duration: 120, easing: 'ease-out' });
      }
      // the number: what you had turns into what you have, green, in the middle of the card
      card.roll.innerHTML = rollHtml(worthText(engine, kind, c.at), text);
      if (starred) delete card.name.dataset.level;
      else card.name.dataset.level = `Level ${level}`;
      setClass(card.roll, 'is-long', text.length > 6);
      setClass(card.roll, 'is-quick', quick);
      setText(card.gain, starred ? `+${Math.round(FORTUNE_STAR_STEP * 100)}% Mythic` : gainText(engine, kind, c.from, level));
      c.at = level;
      card.node.classList.add('is-rolling');
      window.clearTimeout(c.timer);
      c.timer = window.setTimeout(() => settle(kind), SHOWN + (quick ? 0 : 120));

      // its segment, with a glint; the fifth is the gem's (prize)
      const filled = ((level - 1) % MILESTONE_EVERY) + 1;
      const pip = card.pips.children[filled - 1];
      if (pip && filled < MILESTONE_EVERY && !starred) {
        pip.appendChild(star);
        animate(pip, [{ transform: 'scale(1)' }, { transform: 'scale(1.18,1.7)', offset: 0.35 }, { transform: 'scale(1)' }], { duration: 260, delay: quick ? 0 : 120, easing: 'ease-out' });
        animate(star, [{ transform: 'scale(0) rotate(0deg)', opacity: 0 }, { transform: 'scale(1) rotate(50deg)', opacity: 1, offset: 0.4 }, { transform: 'scale(0) rotate(110deg)', opacity: 0 }],
          { duration: 340, delay: quick ? 0 : 120, easing: 'ease-out' });
      }
      // one spark at a time: it lands as the owner answers (upgradeAnswer.ts keeps the same clock)
      if (!c.spark) {
        const flight = 160;
        const lands = Math.max(ANSWER_WAIT * 1000, ANSWER_GAP * 1000 - (now - c.sparked - flight));
        c.spark = window.setTimeout(() => fly(kind), lands - flight);
      }
    },

    prize(kind) {
      const card = cards[kind];
      const pill = root.querySelector('.gem-pill .pill-ico');
      // small shells have no segments, and a finished card has none either: then the gems jump out of its number
      const gem = seenIn(root, card.pips.lastElementChild);
      const from = gem ?? seenIn(root, card.roll, card.buy);
      if (!from || !pill) return 0;
      card.full = true;
      o.sync(kind);
      card.node.classList.add('is-paying');
      const to = centreIn(root, pill);
      window.setTimeout(() => {
        card.full = false;
        card.node.classList.remove('is-paying');
        o.sync(kind);
      }, 900);
      // over the card's picture, never over the needle's bar right above the cards
      if (!gem) {
        const edge = centreIn(root, card.buy);
        payGems(fx, { x: edge.x + card.buy.clientWidth / 2 - 8, y: edge.y - 14 }, to, pill, undefined, true);
      } else payGems(fx, from, to, pill, { x: from.x - 14, y: from.y - 60 });
      return reducedMotion() ? 0 : GEMS_HOME;
    },
  };
}
