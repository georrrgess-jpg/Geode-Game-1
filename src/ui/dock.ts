/** The bottom dock: three upgrade cards, the CRACK button with its fever fill, and the nav bar. */
import {
  BOOST_MULT, FEVER_EVERY, FEVER_EVERY_CRUSHER, FEVER_PAYOUT, isMilestone, MILESTONE_EVERY,
} from '../game/balance';
import { formatNum } from '../shared/theme';
import type { RenderView, UpgradeKind } from '../shared/types';
import {
  animate, burst, button, centreIn, el, floatLabel, flyIcons, holdRepeat, pop, pressable, reducedMotion, setClass,
  setText, shake, type UiContext,
} from './dom';
import {
  coinIcon, crystalsIcon, flameIcon, gemIcon, goalsIcon, hammerIcon, hammersIcon, mapIcon, toIcon,
} from './icons';
import { isMaxed, UPGRADE_KINDS, UPGRADE_LOOK, upgradeLevel, upgradeText } from './text';

export type NavKey = 'map' | 'shop' | 'shelf' | 'goals';

export interface DockHooks {
  info(kind: UpgradeKind, fromKeyboard: boolean): void;
  nav(key: NavKey, fromKeyboard: boolean): void;
  /** Where the coins come from when you spend them. */
  coinIcon: Element;
  coinPill: HTMLElement;
}

export interface Dock {
  node: HTMLElement;
  update(view: RenderView): void;
  /** The purchase animation on a card. */
  celebrate(kind: UpgradeKind, gain: string): void;
  dot(key: NavKey, on: boolean, text?: string): void;
  pulseFever(): void;
}

interface Card {
  node: HTMLElement;
  buy: HTMLButtonElement;
  info: HTMLButtonElement;
  level: HTMLElement;
  effect: HTMLElement;
  vals: HTMLElement;
  pips: HTMLElement;
  unlock: HTMLElement;
  price: HTMLElement;
  fill: HTMLElement;
  cache: string;
  ratio: string;
}

const NAV: Array<{ key: NavKey; label: string; icon: string; testid: string }> = [
  { key: 'map', label: 'Map', icon: mapIcon(), testid: 'nav-map' },
  { key: 'shop', label: 'Hammers', icon: hammersIcon(), testid: 'shop-btn' },
  { key: 'shelf', label: 'Crystals', icon: crystalsIcon(), testid: 'shelf-btn' },
  { key: 'goals', label: 'Goals', icon: goalsIcon(), testid: 'nav-goals' },
];

/** The shortest time the CRACK button stays down, so even the quickest tap reads. */
const MIN_PRESS_MS = 85;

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

  /** One purchase. False ends a held repeat: too poor, maxed, or a milestone worth stopping for. */
  const purchase = (kind: UpgradeKind): boolean => {
    const level = upgradeLevel(engine, kind);
    const card = cards[kind];
    if (isMaxed(kind, level)) {
      pop(card.node, 1.05);
      sound.ui('tap');
      return false;
    }
    if (engine.state().coins < engine.costs()[kind]) {
      deny(card);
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
      `<span class="up-head"><span class="up-ico">${look.icon()}</span><span class="up-name"><b></b><small></small></span></span>
       <span class="up-effect"></span><span class="up-vals"></span>
       <span class="up-pips">${'<i></i>'.repeat(MILESTONE_EVERY - 1)}<i class="up-prize">${gemIcon()}</i></span>
       <span class="up-unlock"></span><span class="up-q" aria-hidden="true">?</span>`,
      `upgrade-info-${kind}`,
      (ev) => hooks.info(kind, ev.detail === 0),
    );
    const buy = el('button', 'up-buy', `<i class="up-fill"></i><span class="up-price"></span>`, `upgrade-${kind}`);
    buy.type = 'button';
    pressable(buy);
    holdRepeat(buy, () => purchase(kind));
    card.append(info, buy, el('i', 'up-shine'));
    cardsRow.appendChild(card);
    cards[kind] = {
      node: card,
      buy,
      info,
      level: info.querySelector('.up-name small')!,
      effect: info.querySelector('.up-effect')!,
      vals: info.querySelector('.up-vals')!,
      pips: info.querySelector('.up-pips')!,
      unlock: info.querySelector('.up-unlock')!,
      price: buy.querySelector('.up-price')!,
      fill: buy.querySelector('.up-fill')!,
      cache: '',
      ratio: '',
    };
    info.querySelector('.up-name b')!.textContent = upgradeText(engine, kind).name;
  }

  const syncCards = (): void => {
    const coins = engine.state().coins;
    const costs = engine.costs();
    for (const kind of UPGRADE_KINDS) {
      const card = cards[kind];
      const t = upgradeText(engine, kind);
      const maxed = isMaxed(kind, t.level);
      const price = costs[kind];
      const can = !maxed && coins >= price;
      const ratio = (maxed ? 1 : Math.min(1, coins / Math.max(1, price))).toFixed(2);
      if (ratio !== card.ratio) {
        card.ratio = ratio;
        card.fill.style.transform = `scaleX(${ratio})`;
      }
      const sig = `${t.level}|${t.now}|${t.next}|${price}|${can}|${t.unlockAt}|${t.unlock}`;
      if (sig === card.cache) continue;
      card.cache = sig;
      setClass(card.node, 'can-buy', can);
      setClass(card.node, 'is-max', maxed);
      setClass(card.node, 'is-new', t.level === 0);
      setText(card.level, t.level === 0 ? 'Not hired' : `Lv ${t.level}`);
      setText(card.effect, t.effect);
      card.vals.innerHTML = t.next === null
        ? `<b>${t.now}</b>`
        : `<span>${t.now}</span>${toIcon('to')}<b>${t.next}</b>`;
      setClass(card.vals, 'is-long', t.now.length + (t.next?.length ?? 0) > 8);
      const pips = card.pips.children;
      for (let i = 0; i < pips.length; i++) setClass(pips[i]!, 'on', maxed || i < t.pips);
      card.unlock.textContent = maxed ? t.unlock : t.level === 0 ? t.unlock : `Lv ${t.unlockAt}: ${t.unlock}`;
      card.price.innerHTML = maxed ? 'MAX' : `${coinIcon()}<b>${formatNum(price)}</b>`;
      card.info.setAttribute(
        'aria-label',
        `${t.name}, level ${t.level}. ${t.effect}: ${t.now}${t.next ? `, next ${t.next}` : ''}. Details.`,
      );
      card.buy.setAttribute(
        'aria-label',
        maxed ? `${t.name} is at its best` : `Upgrade ${t.name} for ${formatNum(price)} coins${can ? '' : ', not enough coins yet'}. Hold to buy more.`,
      );
    }
  };

  const celebrate = (kind: UpgradeKind, gain: string): void => {
    const card = cards[kind];
    const at = centreIn(root, card.node);
    flyIcons(fxLayer, centreIn(root, hooks.coinIcon), centreIn(root, card.buy), coinIcon(), 4);
    card.node.classList.remove('bought');
    void card.node.offsetWidth;
    card.node.classList.add('bought');
    pop(card.node, 1.07, 360);
    pop(card.level, 1.6, 420);
    pop(card.vals, 1.3, 460);
    const filled = card.pips.querySelectorAll('.on');
    const last = filled[filled.length - 1];
    if (last) pop(last, 2.2, 480);
    burst(fxLayer, at.x, at.y - 10, UPGRADE_LOOK[kind].burst, 14, 58);
    floatLabel(fxLayer, Math.max(70, Math.min(root.clientWidth - 70, at.x)), at.y - card.node.offsetHeight / 2 + 8, gain);
  };

  // ------------------------------------------------------------ CRACK
  const crack = el(
    'button', 'crack',
    `<span class="crack-face">
       <span class="crack-fever" data-testid="fever-strip"><i></i><span class="crack-count">${flameIcon()}<b></b></span></span>
       <span class="crack-main"><span class="crack-ico">${hammerIcon()}</span><span class="crack-text">CRACK!</span></span>
       <span class="crack-boost" hidden><b>${BOOST_MULT}×</b><small></small></span>
     </span>`,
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

  let downAt = 0;
  let releaseTimer = 0;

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
    }, Math.max(0, MIN_PRESS_MS - (performance.now() - downAt)));
  };

  /** A ring the shape of the button, thrown outward. */
  const shockwave = (): void => {
    if (reducedMotion()) return;
    const a = root.getBoundingClientRect();
    const b = crack.getBoundingClientRect();
    const wave = el('i', `fx-wave${crack.classList.contains('is-fever') ? ' is-fever' : ''}`);
    wave.style.left = `${b.left - a.left}px`;
    wave.style.top = `${b.top - a.top}px`;
    wave.style.width = `${b.width}px`;
    wave.style.height = `${b.height}px`;
    fxLayer.appendChild(wave);
    const an = animate(
      wave,
      [{ transform: 'scale(1)', opacity: 0.95 }, { transform: 'scale(1.07, 1.5)', opacity: 0 }],
      { duration: 340, easing: 'cubic-bezier(.1,.7,.3,1)' },
    );
    if (an) an.onfinish = () => wave.remove();
    else wave.remove();
  };

  const strike = (x?: number, y?: number): void => {
    // The game first: nothing may delay the swing.
    engine.tap();
    sound.ui('press');
    downAt = performance.now();
    window.clearTimeout(releaseTimer);
    releaseTimer = 0;
    crack.classList.add('is-down');
    shockwave();
    animate(
      crackIco,
      [{ transform: 'rotate(-46deg) scale(1.1)' }, { transform: 'rotate(38deg) scale(1.3)', offset: 0.34 }, { transform: 'rotate(0)' }],
      { duration: 280, easing: 'ease-out' },
    );
    const c = x === undefined || y === undefined ? centreIn(root, crack) : { x, y };
    burst(fxLayer, c.x, c.y, ['#FFFFFF', '#FFD23F', '#C9FFE0', '#FF8A4C'], 12, 58);
  };
  crack.addEventListener('pointerdown', (ev) => {
    ev.stopPropagation();
    if (ev.button > 0) return;
    ev.preventDefault();
    const rect = root.getBoundingClientRect();
    strike(ev.clientX - rect.left, ev.clientY - rect.top);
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
    setClass(crack, 'is-near', !view.feverActive && charge >= need - 2);
    if (charged >= 0 && charge > charged) pop(crack.querySelector('.crack-count')!, 1.35, 320);
    charged = charge;

    const boosted = view.boostCracks > 0;
    setClass(crack, 'is-boost', boosted);
    if (boost.hidden === boosted) boost.hidden = !boosted;
    if (boosted) setText(boostLeft, `${view.boostCracks} left`);

    const offer = view.recutOffer;
    const mega = view.geode.isMega && !offer && !view.recut;
    const label = view.recut ? 'STOP!' : offer ? 'SELL' : mega ? `SMASH ${view.geode.hitsDone}/${view.geode.hitsNeeded}` : view.feverActive ? `CRACK ×${FEVER_PAYOUT}` : 'CRACK!';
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
  for (const n of NAV) {
    const b = button(
      `nav-btn nav-${n.key}`,
      `<span class="nav-ico">${n.icon}</span><span class="nav-label">${n.label}</span><i class="dot" hidden></i>`,
      n.testid,
      (ev) => hooks.nav(n.key, ev.detail === 0),
    );
    navNodes[n.key] = b;
    nav.appendChild(b);
  }

  node.append(cardsRow, crack, nav);

  return {
    node,
    update(view) {
      syncCards();
      syncCrack(view);
    },
    celebrate,
    dot(key, on, text = '') {
      const b = navNodes[key];
      const d = b.querySelector<HTMLElement>('.dot')!;
      if (d.hidden === !on && d.textContent === text) return;
      d.hidden = !on;
      d.textContent = text;
      setClass(b, 'has-dot', on);
    },
    pulseFever() {
      pop(crack, 1.06, 480);
      const at = centreIn(root, crack);
      burst(fxLayer, at.x, at.y, ['#FFD23F', '#FF8A4C', '#FFF4DC'], 30, 130);
    },
  };
}
