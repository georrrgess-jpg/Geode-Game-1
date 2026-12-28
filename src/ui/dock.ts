/** The bottom dock: three upgrade cards, the CRACK button with its fever fill, and the nav bar. The sell or re-cut offer over it is in recutPanel.ts. */
import { tooEarly } from '../game/dialState';
import {
  BOOST_MULT, FEVER_EVERY, FEVER_EVERY_CRUSHER, hammerVisual, isMilestone, MILESTONE_EVERY,
} from '../game/balance';
import { tooDear } from '../game/balance';
import { masteryProgress } from '../buddy/mastery';
import { formatNum } from '../shared/theme';
import type { HitGrade, RenderView, UpgradeKind } from '../shared/types';
import { goldRockIcon, spriteImg } from './art';
import {
  animate, burst, button, el, pop, pressable, reducedMotion, setClass, setText, shake, warmSparks, type UiContext,
} from './dom';
import {
  coinIcon, crystalsIcon, gemIcon, goalsIcon, hammerIcon, hammersIcon, mapIcon, skillsIcon, starIcon, toIcon,
} from './icons';
import { malletDress, malletPicture } from './mallet';
import { atLimit, UPGRADE_KINDS, UPGRADE_LOOK, upgradeLevel, upgradeText } from './text';
import './upgrade.css';
import { createUpgradeShow, holdToBuy, leadPicture, type ShowCard, type UpgradeShow } from './upgradeShow';

export type NavKey = 'map' | 'shop' | 'skills' | 'shelf' | 'goals';

export interface DockHooks {
  info(kind: UpgradeKind, fromKeyboard: boolean): void;
  /** The page of the buddies: where the Buddy card leads once there is nothing more to buy on it. */
  buddies(fromKeyboard: boolean): void;
  nav(key: NavKey, fromKeyboard: boolean): void;
  /** A key still under its lid was tapped. */
  lid(key: NavKey, icon: string, label: string): void;
  /** Where the coins come from when you spend them. */
  coinIcon: Element;
  coinPill: HTMLElement;
  /** This many coins are missing for the card that was pressed. */
  short(missing: number): void;
}

export interface Dock {
  node: HTMLElement;
  update(view: RenderView): void;
  /** An upgrade was bought from its card; `prize`, that it filled the fifth segment (upgradeShow.ts). */
  show: UpgradeShow;
  /** The one bead of the dock: on this key, or on none. */
  bead(key: NavKey | null, text?: string): void;
  pulseFever(): void;
  /** While a sell or re-cut offer covers the cards and CRACK, neither takes input. */
  offer(on: boolean): void;
  /** The CRACK button answers the player's own hit. */
  impact(grade: HitGrade): void;
  /** A buddy added a chip to the waiting rock. */
  chip(): void;
}

interface Card extends ShowCard {
  buy: HTMLButtonElement;
  info: HTMLButtonElement;
  /** The rendered picture: your hammer, the clover, your buddy. */
  pic: HTMLElement;
  picName: string;
  level: HTMLElement;
  effect: HTMLElement;
  vals: HTMLElement;
  pips: HTMLElement;
  price: HTMLElement;
  fill: HTMLElement;
  cache: string;
  ratio: string;
}

const NAV: Array<{ key: NavKey; label: string; icon: string; testid: string }> = [
  { key: 'map', label: 'Journey', icon: mapIcon(), testid: 'nav-map' },
  { key: 'shop', label: 'Hammers', icon: hammersIcon(), testid: 'shop-btn' },
  { key: 'skills', label: 'Skills', icon: skillsIcon(), testid: 'nav-skills' },
  { key: 'shelf', label: 'Crystals', icon: crystalsIcon(), testid: 'shelf-btn' },
  { key: 'goals', label: 'Goals', icon: goalsIcon(), testid: 'nav-goals' },
];

/** The shortest time the CRACK button stays down, so even the quickest tap reads. */
const MIN_PRESS_MS = 85;
/** A perfect strike washes the dome gold; a jackpot runs gold, ember, jade. */
const TINT_PERFECT: Keyframe[] = [
  { opacity: 0, backgroundColor: '#ffc62e' }, { opacity: 0.95, backgroundColor: '#ffc62e', offset: 0.15 },
  { opacity: 0, backgroundColor: '#ffc62e' },
];
const TINT_JACKPOT: Keyframe[] = [
  { opacity: 0, backgroundColor: '#ffd23f' }, { opacity: 1, backgroundColor: '#ffd23f', offset: 0.12 },
  { opacity: 0.95, backgroundColor: '#ff7a1e', offset: 0.36 }, { opacity: 0.9, backgroundColor: '#14b874', offset: 0.6 },
  { opacity: 0.85, backgroundColor: '#ffc62e', offset: 0.8 }, { opacity: 0, backgroundColor: '#ffc62e' },
];
/** Streaks at which the CRACK button takes on another step of heat. */
const HEAT_STEPS = [3, 5, 8, 12];
export function createDock(ui: UiContext, fxLayer: HTMLElement, hooks: DockHooks): Dock {
  const { engine, sound, root } = ui;
  const node = el('footer', 'dock');
  node.addEventListener('pointerdown', (ev) => ev.stopPropagation());

  // ------------------------------------------------------------ upgrade cards
  const cardsRow = el('div', 'cards');
  const cards = {} as Record<UpgradeKind, Card>;

  const deny = (card: Card): void => {
    shake(card.node);
    pop(hooks.coinPill, 1.08);
    hooks.coinPill.classList.remove('is-short');
    void hooks.coinPill.offsetWidth;
    hooks.coinPill.classList.add('is-short');
    sound.ui('denied');
  };

  /** What the next Fortune star costs; null while there are levels left, or no star to have. */
  const starPrice = (kind: UpgradeKind): number | null => {
    if (kind !== 'luck' || !atLimit(engine, kind)) return null;
    const { open, cost } = engine.fortuneStars();
    return open ? cost : null;
  };

  /** One purchase. False ends a held repeat: too poor, maxed, or a milestone worth stopping for. */
  const purchase = (kind: UpgradeKind, first: boolean): boolean => {
    const need = (cost: number): void => {
      // a held repeat that has spent everything needs no word
      if (first && engine.state().coins < cost) hooks.short(Math.ceil(cost - engine.state().coins));
    };
    const level = upgradeLevel(engine, kind);
    const card = cards[kind];
    const star = starPrice(kind);
    if (star !== null) {
      // one star at a time: they cost minutes of play
      if (engine.state().coins < star || !engine.buyFortuneStar()) {
        deny(card);
        need(star);
      }
      return false;
    }
    if (atLimit(engine, kind)) {
      // nothing to pay here: the sheet knows what comes next
      hooks.info(kind, false);
      return false;
    }
    if (engine.state().coins < engine.costs()[kind]) {
      deny(card);
      need(engine.costs()[kind]);
      return false;
    }
    const ok = kind === 'hammer' ? engine.buyHammer() : kind === 'luck' ? engine.buyLuck() : engine.buyChisel();
    if (!ok) {
      deny(card);
      return false;
    }
    return !isMilestone(level + 1);
  };

  for (const kind of UPGRADE_KINDS) {
    const look = UPGRADE_LOOK[kind];
    const card = el('div', `upcard up-${kind}`);
    card.style.setProperty('--hue', look.hue);
    card.style.setProperty('--deep', look.deep);
    const info = button(
      'up-info',
      `<span class="up-lit"></span><span class="up-ico"></span><b class="up-name">${upgradeText(engine, kind).name}</b>
       <span class="up-plate"><span class="up-window"><span class="up-vals"></span><span class="up-roll" aria-hidden="true"></span></span>
       <span class="up-window"><span class="up-effect"></span><span class="up-gain" aria-hidden="true"></span></span>
       <span class="up-pips">${'<i></i>'.repeat(MILESTONE_EVERY - 1)}${gemIcon('up-prize')}</span></span><span class="up-lv"></span>`,
      `upgrade-info-${kind}`,
      (ev) => {
        const full = kind === 'chisel' && atLimit(engine, kind) && !!engine.view().lead;
        if (full) hooks.buddies(ev.detail === 0);
        else hooks.info(kind, ev.detail === 0);
      },
    );
    const buy = el('button', 'up-buy', `<i class="up-fill"></i><span class="up-price"></span>`, `upgrade-${kind}`);
    buy.type = 'button';
    pressable(buy);
    let run = 0;
    holdToBuy(buy, () => {
      const now = performance.now();
      const first = now - run > 450;
      run = now;
      return purchase(kind, first);
    });
    const later = el('i', 'up-later');
    later.append(spriteImg('map/2', '', mapIcon()));
    card.append(info, el('i', 'up-halo'), el('i', 'up-heat', '<i></i>'), buy, el('i', 'up-go'), later);
    cardsRow.appendChild(card);
    cards[kind] = {
      node: card,
      buy,
      info,
      pic: info.querySelector('.up-ico')!,
      picName: '',
      name: info.querySelector('.up-name')!,
      level: info.querySelector('.up-lv')!,
      effect: info.querySelector('.up-effect')!,
      vals: info.querySelector('.up-vals')!,
      roll: info.querySelector('.up-roll')!,
      gain: info.querySelector('.up-gain')!,
      full: false,
      pips: info.querySelector('.up-pips')!,
      price: buy.querySelector('.up-price')!,
      fill: buy.querySelector('.up-fill')!,
      cache: '',
      ratio: '',
    };
  }

  /** What a finished card says instead of a price: how far its owner is on what comes after it. */
  const after = (kind: UpgradeKind, capLevel: number | null): string => {
    if (capLevel !== null) return `<span class="up-next">More at<br>level ${capLevel}</span>`;
    if (kind === 'chisel') {
      const s = engine.state();
      const { lead } = engine.view();
      const m = masteryProgress((lead && s.buddies?.owned[lead]?.rocks) || 0);
      return `<span class="up-road"><small>Mastery ${m.step} of 5</small><i><b style="transform:scaleX(${m.ratio.toFixed(2)})"></b></i></span>`;
    }
    if (kind === 'luck') {
      const { stars, max } = engine.fortuneStars();
      return `<span class="up-road"><small>${starIcon()}${stars} of ${max}</small><i><b style="transform:scaleX(${(stars / Math.max(1, max)).toFixed(2)})"></b></i></span>`;
    }
    return '';
  };

  /** The card shows the very hammer, or the very buddy, that stands on the bench. */
  const picture = (kind: UpgradeKind, level: number): string =>
    kind === 'hammer' ? `hammer/${hammerVisual(level, engine.state().equippedHammer)}${malletDress(level, engine.state().equippedHammer)}` : kind === 'luck' ? 'icon/fortune' : leadPicture(engine);

  /** The coin and the gem turn over once when there are more of them, and lie still otherwise. */
  const purses = [{ held: Infinity, at: 0 }, { held: Infinity, at: 0 }];
  let gemIco: Element | null = null;
  const turnIcons = (): void => {
    const state = engine.state();
    for (let i = 0; i < 2; i++) {
      const purse = purses[i]!;
      const held = i ? state.gems : state.coins;
      const now = performance.now();
      if (held > purse.held && now > purse.at) {
        purse.at = now + 1500;
        gemIco ??= root.querySelector('.gem-pill .pill-ico');
        const ico = i ? gemIco : hooks.coinIcon;
        if (ico) animate(ico, [{ rotate: 'y 0deg' }, { rotate: 'y 360deg' }], { duration: 620, easing: 'cubic-bezier(.3,.1,.3,1)' });
      }
      purse.held = held;
    }
  };

  let objective: Element | null = null;
  const syncCards = (view: RenderView): void => {
    const coins = engine.state().coins;
    const stars = starPrice('luck');
    const costs = stars === null ? engine.costs() : { ...engine.costs(), luck: stars };
    // before the second place a dear one can be bought as ever, but nothing about its card invites to it
    const dear = (kind: UpgradeKind): boolean => tooDear(costs[kind], engine.state().unlockedTier, costs.nextTier);
    // one thing on the screen calls at a time: the objective when it can be acted on, else the cheapest card in reach
    let best: UpgradeKind | null = null;
    objective ??= root.querySelector('.objective');
    if (!objective?.classList.contains('is-act')) {
      for (const kind of UPGRADE_KINDS) {
        if (costs[kind] <= coins && !dear(kind) && (stars !== null && kind === 'luck' || !atLimit(engine, kind)) && (!best || costs[kind] < costs[best])) best = kind;
      }
    }
    for (const kind of UPGRADE_KINDS) {
      const card = cards[kind];
      setClass(card.node, 'is-best', kind === best);
      const t = upgradeText(engine, kind);
      const limit = engine.upgradeLimit(kind);
      const star = kind === 'luck' && stars !== null;
      const maxed = t.level >= limit.cap && !star;
      const price = costs[kind];
      const can = !maxed && coins >= price;
      const ratio = (maxed ? 1 : Math.min(1, coins / Math.max(1, price))).toFixed(2);
      if (ratio !== card.ratio) {
        card.ratio = ratio;
        card.fill.style.transform = `scaleX(${ratio})`;
      }
      const pic = picture(kind, t.level);
      if (pic !== card.picName) {
        // a new look, not the first one: it lands with a bounce
        if (card.picName) pop(card.pic, 1.4, 620);
        card.picName = pic;
        card.pic.replaceChildren(pic.includes('+') ? malletPicture(t.level, 'up-img') : spriteImg(pic, 'up-img', UPGRADE_LOOK[kind].icon()));
      }
      const beyond = maxed ? after(kind, limit.rankCap ? limit.nextCapLevel : null) : '';
      const sig = `${card.full}|${beyond}|${star && engine.fortuneStars().stars}|${t.level}|${t.now}|${t.next}|${t.later}|${price}|${can}|${dear(kind)}|${limit.cap}|${limit.nextCapLevel}`;
      if (sig === card.cache) continue;
      card.cache = sig;
      setClass(card.node, 'can-buy', can && !dear(kind));
      setClass(card.node, 'is-dear', can && dear(kind));
      setClass(card.node, 'is-max', maxed);
      setClass(card.node, 'is-new', t.level === 0);
      setText(card.level, t.level === 0 ? 'New' : `Lv ${t.level}`);
      const { stars: have, max: most } = engine.fortuneStars();
      setClass(card.node, 'is-star', star);
      setText(card.effect, star ? `${have} of ${most} stars` : can && dear(kind) ? 'Place 2 first' : t.effect);
      // what you have, small; what the next coin buys, big
      card.vals.innerHTML = t.next === null ? `<b>${t.now}</b>` : `${t.later ? `<em>Lv ${t.later}:</em>` : ''}<span>${t.now}</span>${toIcon('to')}<b>${t.next}</b>`;
      setClass(card.vals, 'is-later', !!t.later);
      const wide = t.now.length + (t.next?.length ?? 0);
      setClass(card.vals, 'is-long', wide > 7);
      // both numbers stay whole inside the card, down to 12 px
      setClass(card.vals, 'is-longest', wide > 10);
      const pips = card.pips.children;
      for (let i = 0; i < pips.length - 1; i++) setClass(pips[i]!, 'on', card.full || maxed || i < t.pips);
      // one purchase away from the next big step
      setClass(card.pips, 'is-close', !maxed && !card.full && t.pips >= MILESTONE_EVERY - 1);
      card.price.innerHTML = maxed ? beyond
        : `${star ? starIcon() : coinIcon()}<b>${formatNum(price)}</b>`;
      card.info.setAttribute(
        'aria-label',
        `${t.name}, level ${t.level}${Number.isFinite(limit.cap) ? ` of ${limit.cap}` : ''}. ${t.effect}: ${t.now}${t.next ? `, next ${t.next}` : ''}. Details.`,
      );
      card.buy.setAttribute(
        'aria-label',
        maxed ? `${t.name} is at its maximum` : star ? `Fortune star ${have + 1} of ${most} for ${formatNum(price)} coins${can ? '' : ', not enough coins yet'}.` : `Upgrade ${t.name} for ${formatNum(price)} coins${can ? '' : ', not enough coins yet'}. ${can && dear(kind) ? 'Better save for the next place first.' : 'Hold to buy more.'}`,
      );
    }
  };

  const show = createUpgradeShow({
    root, fx: fxLayer, engine, coin: hooks.coinIcon, cards,
    sync(kind) {
      cards[kind].cache = '';
      syncCards(engine.view());
    },
  });

  // ------------------------------------------------------------ CRACK
  const crack = el(
    'button', 'crack',
    `<span class="crack-glow"></span><span class="crack-aura"></span>
     <span class="crack-face">
       <span class="crack-heat"></span><span class="crack-facets"></span>
       <span class="crack-fever" data-testid="fever-strip"><i></i><span class="crack-count" data-testid="fever-count">${goldRockIcon()}<b></b></span></span>
       <span class="crack-embers">${'<i></i>'.repeat(8)}</span>
       <span class="crack-flash"></span>
       <span class="crack-tint"></span>
       <span class="crack-main"><span class="crack-ico">${hammerIcon()}</span><span class="crack-text">CRACK!</span></span>
       <span class="crack-boost" hidden><b>${BOOST_MULT}×</b><small></small></span>
     </span>
     <span class="crack-twinks" aria-hidden="true"><i></i><i></i><i></i></span>`,
    'crack-btn',
  );
  crack.type = 'button';
  const face = crack.querySelector<HTMLElement>('.crack-face')!;
  const feverFill = crack.querySelector<HTMLElement>('.crack-fever > i')!;
  const feverCount = crack.querySelector<HTMLElement>('.crack-count b')!;
  const crackText = crack.querySelector<HTMLElement>('.crack-text')!;
  const crackIco = crack.querySelector<HTMLElement>('.crack-ico')!;
  const boost = crack.querySelector<HTMLElement>('.crack-boost')!;
  const boostLeft = boost.querySelector('small')!;
  const flashNode = crack.querySelector<HTMLElement>('.crack-flash')!;
  const tint = crack.querySelector<HTMLElement>('.crack-tint')!;

  let downAt = 0;
  let releaseTimer = 0;

  /** The layout changed while the button was down: take its place again once it has settled. */
  let unmeasured = false;

  const release = (): void => {
    if (!crack.classList.contains('is-down') || releaseTimer) return;
    releaseTimer = window.setTimeout(() => {
      releaseTimer = 0;
      crack.classList.remove('is-down');
      animate(
        face,
        [
          { transform: 'translateY(9px)' }, { transform: 'translateY(-5px)', offset: 0.4 },
          { transform: 'translateY(2px)', offset: 0.7 }, { transform: 'translateY(0)' },
        ],
        { duration: 300, easing: 'ease-out' },
      );
      animate(
        crack,
        [
          { scale: '1.025 0.95' }, { scale: '0.975 1.05', offset: 0.4 },
          { scale: '1.008 0.99', offset: 0.72 }, { scale: '1 1' },
        ],
        { duration: 360, easing: 'ease-out' },
      );
      if (unmeasured) window.setTimeout(measure, 380);
    }, Math.max(0, MIN_PRESS_MS - (performance.now() - downAt)));
  };

  /**
   * Where the button sits on the screen, taken when the layout settles. Measuring it in the tap would
   * make the browser lay the page out again before the hammer may move.
   */
  let shellBox: DOMRect | null = null;
  let crackBox: DOMRect | null = null;
  const measure = (): void => {
    // not while it is pressed or bouncing, when it is not its own size
    unmeasured = crack.classList.contains('is-down');
    if (unmeasured) return;
    shellBox = root.getBoundingClientRect();
    crackBox = crack.getBoundingClientRect();
  };
  if (typeof ResizeObserver === 'function') {
    const watch = new ResizeObserver(measure);
    for (const n of [root, node, crack]) watch.observe(n);
  }
  const boxes = (): { shell: DOMRect; box: DOMRect } => {
    if (!crackBox?.width) measure();
    return { shell: shellBox ?? root.getBoundingClientRect(), box: crackBox ?? crack.getBoundingClientRect() };
  };
  const crackCentre = (): { x: number; y: number } => {
    const { shell, box } = boxes();
    return { x: box.left + box.width / 2 - shell.left, y: box.top + box.height / 2 - shell.top };
  };

  warmSparks(fxLayer);
  const waves = [el('i', 'fx-wave is-kept'), el('i', 'fx-wave is-kept')];
  fxLayer.prepend(...waves);
  let waveAt = 0;

  /** A ring the shape of the button, thrown outward. */
  const shockwave = (): void => {
    if (reducedMotion()) return;
    const { shell, box } = boxes();
    const wave = waves[waveAt++ % waves.length]!;
    setClass(wave, 'is-fever', crack.classList.contains('is-fever'));
    const place = `${box.left - shell.left}|${box.top - shell.top}|${box.width}|${box.height}`;
    if (wave.dataset.at !== place) {
      wave.dataset.at = place;
      wave.style.left = `${box.left - shell.left}px`;
      wave.style.top = `${box.top - shell.top}px`;
      wave.style.width = `${box.width}px`;
      wave.style.height = `${box.height}px`;
    }
    animate(
      wave,
      [{ transform: 'scale(1)', opacity: 0.95 }, { transform: 'scale(1.07, 1.5)', opacity: 0 }],
      { duration: 340, easing: 'cubic-bezier(.1,.7,.3,1)' },
    );
  };

  const strike = (x?: number, y?: number): void => {
    // The game first: nothing may delay the swing.
    if (!tooEarly(engine.view())) engine.tap();
    sound.ui('press');
    downAt = performance.now();
    window.clearTimeout(releaseTimer);
    releaseTimer = 0;
    crack.classList.add('is-down');
    shockwave();
    const { shell, box } = boxes();
    // light spills out from under the finger
    flashNode.style.left = `${x === undefined ? box.width / 2 : x + shell.left - box.left}px`;
    flashNode.style.top = `${y === undefined ? box.height / 2 : y + shell.top - box.top}px`;
    animate(
      flashNode,
      [{ transform: 'translate(-50%,-50%) scale(0.15)', opacity: 1 }, { transform: 'translate(-50%,-50%) scale(1.5)', opacity: 0 }],
      { duration: 360, easing: 'cubic-bezier(.1,.7,.3,1)' },
    );
    animate(crackText, [{ scale: '1' }, { scale: '1.2', offset: 0.25 }, { scale: '1' }], { duration: 260, easing: 'ease-out' });
    animate(
      crackIco,
      [{ transform: 'rotate(-52deg) scale(1.15)' }, { transform: 'rotate(42deg) scale(1.45)', offset: 0.34 }, { transform: 'rotate(0)' }],
      { duration: 300, easing: 'ease-out' },
    );
    const c = x === undefined || y === undefined
      ? { x: box.left + box.width / 2 - shell.left, y: box.top + box.height / 2 - shell.top }
      : { x, y };
    burst(fxLayer, c.x, c.y, ['#FFFFFF', '#FFD23F', '#C9FFE0', '#FF8A4C'], 6, 72);
  };
  crack.addEventListener('pointerdown', (ev) => {
    ev.stopPropagation();
    if (ev.button > 0) return;
    ev.preventDefault();
    const { shell } = boxes();
    strike(ev.clientX - shell.left, ev.clientY - shell.top);
  });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) crack.addEventListener(type, release);
  crack.addEventListener('mousedown', (ev) => ev.preventDefault());
  crack.addEventListener('keydown', (ev) => ev.stopPropagation());
  // Keyboard activation arrives as a click with no pointer detail.
  crack.addEventListener('click', (ev) => {
    ev.stopPropagation();
    if (ev.detail === 0) {
      strike();
      release();
    }
  });

  let feverCache = '';
  let labelCache = '';
  let charged = -1;
  let heatCache = -1;

  const syncCrack = (view: RenderView): void => {
    const s = engine.state();
    const need = view.equippedHammer === 'fever' ? FEVER_EVERY_CRUSHER : FEVER_EVERY;
    const charge = Math.min(need, s.feverCharge);
    const ratio = view.feverActive ? view.feverTimeLeft / Math.max(0.1, view.feverDuration) : charge / need;
    const fill = `scaleX(${Math.max(0, Math.min(1, ratio)).toFixed(3)})`;
    if (fill !== feverCache) {
      feverCache = fill;
      feverFill.style.transform = fill;
    }
    setText(feverCount, view.feverActive ? `${Math.ceil(view.feverTimeLeft)}s` : `${charge}/${need}`);
    setClass(crack, 'is-fever', view.feverActive);
    setClass(root, 'is-fever', view.feverActive);
    setClass(crack, 'is-near', !view.feverActive && charge >= need - 2);
    if (charged >= 0 && charge > charged) pop(crack.querySelector('.crack-count')!, 1.35, 320);
    charged = charge;

    // the longer the streak, the hotter the button
    const heat = view.feverActive ? 0 : HEAT_STEPS.filter((at) => view.streak >= at).length;
    if (heat !== heatCache) {
      if (heat > heatCache && heatCache >= 0) pop(crackIco, 1.3, 360);
      heatCache = heat;
      crack.dataset.heat = String(heat);
    }

    const boosted = view.boostCracks > 0;
    setClass(crack, 'is-boost', boosted);
    if (boost.hidden === boosted) boost.hidden = !boosted;
    if (boosted) setText(boostLeft, `${view.boostCracks} left`);

    const mega = view.geode.isMega && !view.recutOffer && !view.recut;
    const label = view.recut ? 'Cut!' : view.frenzy ? (view.frenzy.timeLeft > 0 ? 'TAP FAST!' : 'GOLD!') : view.megaSpots ? 'HIT THEM!' : mega ? `SMASH ${view.geode.hitsDone}/${view.geode.hitsNeeded}` : 'CRACK!';
    if (label !== labelCache) {
      labelCache = label;
      crackText.textContent = label;
      setClass(crack, 'is-recut', !!view.recut);
      setClass(crack, 'is-long', label.length > 6);
    }
  };

  // ------------------------------------------------------------ nav
  const nav = el('nav', 'navbar');
  const navNodes = {} as Record<NavKey, HTMLButtonElement>;
  let picked = 0;
  /** The key you chose jumps and stays lit until its screen has come up over it. */
  const pick = (b: HTMLElement): void => {
    window.clearTimeout(picked);
    for (const k of nav.children) setClass(k as HTMLElement, 'is-picked', k === b);
    picked = window.setTimeout(() => setClass(b, 'is-picked', false), 900);
    animate(
      b.querySelector('.nav-ico')!,
      [
        { transform: 'none' }, { transform: 'translateY(4px) scale(1.12, 0.86)', offset: 0.18 }, { transform: 'translateY(-11px) scale(1.16) rotate(-7deg)', offset: 0.45 },
        { transform: 'translateY(1px) scale(1.04, 0.97) rotate(3deg)', offset: 0.75 }, { transform: 'none' },
      ],
      { duration: 520, easing: 'ease-out' },
    );
  };
  for (const n of NAV) {
    const b = button(
      `nav-btn nav-${n.key}`,
      `<span class="nav-ico">${n.icon}</span><span class="nav-label">${n.label}</span><i class="dot" hidden></i>`,
      n.testid,
      (ev) => {
        pick(b);
        hooks.nav(n.key, ev.detail === 0);
      },
    );
    navNodes[n.key] = b;
    nav.appendChild(b);
  }

  // the keys under a lid take no taps themselves: the row does it for them
  nav.addEventListener('click', (ev) => {
    if (ev.target !== nav) return;
    const under = NAV.find(({ key }) => {
      const r = navNodes[key].getBoundingClientRect();
      return ev.clientX >= r.left && ev.clientX <= r.right && getComputedStyle(navNodes[key]).visibility === 'hidden';
    });
    if (!under) return;
    shake(navNodes[under.key]);
    sound.ui('tap');
    hooks.lid(under.key, under.icon, under.label);
  });

  node.append(cardsRow, crack, nav);

  return {
    node,
    update(view) {
      turnIcons();
      syncCards(view);
      syncCrack(view);
    },
    show,
    bead(key, text = '') {
      for (const n of NAV) {
        const b = navNodes[n.key];
        const d = b.querySelector<HTMLElement>('.dot')!;
        const on = n.key === key;
        d.hidden = !on;
        d.textContent = on ? text : '';
        setClass(b, 'has-dot', on);
        b.setAttribute('aria-label', on ? `${n.label}, ${text ? `${text} waiting` : 'something new'}` : n.label);
      }
    },
    offer(on) {
      cardsRow.inert = on;
      crack.inert = on;
    },
    pulseFever() {
      pop(crack, 1.09, 560);
      shockwave();
      const at = crackCentre();
      burst(fxLayer, at.x, at.y, ['#FFD23F', '#FF8A4C', '#FFF4DC'], 24, 150);
    },
    impact(grade) {
      if (grade !== 'PERFECT' && grade !== 'JACKPOT') return;
      const jackpot = grade === 'JACKPOT';
      animate(tint, jackpot ? TINT_JACKPOT : TINT_PERFECT, { duration: jackpot ? 1000 : 600, easing: jackpot ? 'linear' : 'ease-out' });
      const at = crackCentre();
      burst(fxLayer, at.x, at.y, jackpot ? ['#FFF4DC', '#FFD23F', '#FF9A3C', '#7CF2B0'] : ['#FFD23F', '#FFF4DC'], jackpot ? 14 : 8, jackpot ? 150 : 100);
    },
    chip() {
      // the buddy on the card swings along with the one on the bench
      animate(
        cards.chisel.pic,
        [{ transform: 'none' }, { transform: 'translateY(-4px) rotate(-7deg)', offset: 0.35 }, { transform: 'translateY(1px) rotate(5deg)', offset: 0.65 }, { transform: 'none' }],
        { duration: 380, easing: 'ease-out' },
      );
    },
  };
}
