/** The bottom dock: three upgrade cards, the CRACK button with its fever fill, and the nav bar. */
import {
  BOOST_MULT, buddyForm, FEVER_EVERY, FEVER_EVERY_CRUSHER, hammerVisual, isMilestone, MILESTONE_EVERY,
} from '../game/balance';
import { formatNum } from '../shared/theme';
import type { HitGrade, RenderView, UpgradeKind } from '../shared/types';
import { spriteImg } from './art';
import {
  animate, burst, button, centreIn, el, floatLabel, flyIcons, holdRepeat, orb, pop, pressable, reducedMotion, setClass,
  setText, shake, surge, warmSparks, type SurgeKind, type UiContext,
} from './dom';
import {
  checkIcon, coinIcon, crystalsIcon, flameIcon, gemIcon, goalsIcon, hammerIcon, hammersIcon, mapIcon, skillsIcon, toIcon,
} from './icons';
import { atLimit, UPGRADE_KINDS, UPGRADE_LOOK, upgradeLevel, upgradeText } from './text';

export type NavKey = 'map' | 'shop' | 'skills' | 'shelf' | 'goals';

export interface DockHooks {
  info(kind: UpgradeKind, fromKeyboard: boolean): void;
  nav(key: NavKey, fromKeyboard: boolean): void;
  /** Where the coins come from when you spend them. */
  coinIcon: Element;
  coinPill: HTMLElement;
  /** Where on the stage an upgrade shows: the hammer, the geode or the buddy. */
  stageSpot(kind: UpgradeKind): { x: number; y: number; r: number };
}

export interface Dock {
  node: HTMLElement;
  update(view: RenderView): void;
  /** The purchase animation on a card. */
  celebrate(kind: UpgradeKind, gain: string): void;
  dot(key: NavKey, on: boolean, text?: string): void;
  pulseFever(): void;
  /** While a sell or re-cut offer covers the cards and CRACK, neither takes input. */
  offer(on: boolean): void;
  /** The CRACK button answers the player's own hit. */
  impact(grade: HitGrade): void;
  /** A buddy added a chip to the waiting rock. */
  chip(): void;
}

interface Card {
  node: HTMLElement;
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
  { key: 'map', label: 'Map', icon: mapIcon(), testid: 'nav-map' },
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
/** Held purchases come fast: the stage flare does not need to restart for every one. */
const SURGE_GAP_MS = 320;

const SURGE: Record<UpgradeKind, SurgeKind> = { hammer: 'power', luck: 'luck', chisel: 'buddy' };

/**
 * Sell or re-cut, and after a clean cut: bank it or cut again. The buttons say what each choice pays in
 * coins, never a multiplier to work out.
 */
export function createRecutPanel({ engine, sound }: UiContext): {
  node: HTMLElement;
  /** The offer to show, or null; `left` is the share of its time still to run. */
  update(view: RenderView, open: boolean): void;
} {
  const node = el('div', 'recut');
  const title = el('b', 'recut-title');
  const pips = el('div', 'recut-pips', '<i></i><i></i><i></i>');
  const pick = el('div', 'recut-pick');
  const row = el('div', 'recut-row');
  const take = button('btn btn-plate recut-btn recut-take', `<small></small><span>${coinIcon()}<b></b></span><small class="recut-note">for sure</small>`, 'recut-sell', () => {
    if (engine.view().recutStage?.canBank) engine.recutBank();
    else engine.sellOffer();
    sound.ui('claim');
  });
  const cut = button('btn recut-btn recut-cut', '<small></small><span>Win <b></b></span><small class="recut-note"></small>', 'recut-go', () => {
    engine.startRecut();
    sound.ui('tap');
  });
  const [takeWord, cutWord] = [take, cut].map((b) => b.querySelector('small')!) as [HTMLElement, HTMLElement];
  const [takeValue, winValue] = [take, cut].map((b) => b.querySelector('b')!) as [HTMLElement, HTMLElement];
  const keep = cut.querySelector<HTMLElement>('.recut-note')!;
  row.append(take, cut);
  // the title and the row of cuts stand over the buttons, which sit where the cards were
  const head = el('div', 'recut-head');
  head.append(title, pips);
  pick.append(head, row);
  // CRACK's place only holds the clock, so a tap in rhythm lands on nothing
  const foot = el('div', 'recut-foot', '<div class="recut-timer"><i></i></div><small></small>');
  const fill = foot.querySelector('i')!;
  const hint = foot.querySelector('small')!;
  node.append(pick, foot);
  node.addEventListener('pointerdown', (ev) => ev.stopPropagation());
  let was = false;
  return {
    node,
    update(view, open) {
      const offer = view.recutOffer;
      const stage = view.recutStage;
      if (open !== was) {
        was = open;
        setClass(node, 'on', open);
        if (open && offer && stage) {
          const again = stage.canBank;
          setClass(node, 'is-again', again);
          title.textContent = again ? (stage.made > 1 ? 'Two clean cuts!' : 'Clean cut!') : 'A great find!';
          takeWord.textContent = again ? 'Bank it' : 'Sell now';
          cutWord.textContent = again ? 'Cut again' : 'Re-cut it';
          takeValue.textContent = formatNum(offer.value);
          winValue.textContent = formatNum(stage.win);
          keep.textContent = `or keep ${formatNum(stage.lose)}`;
          hint.textContent = again ? 'No pick? It banks when the bar runs out.' : 'No pick? It sells when the bar runs out.';
          [...pips.children].forEach((p, i) => {
            setClass(p as HTMLElement, 'done', i < stage.made);
            setClass(p as HTMLElement, 'next', i === stage.made);
          });
          pips.setAttribute('aria-label', `Cut ${stage.cut} of ${stage.maxCuts}`);
          pop(row, 1.08, 380);
        }
      }
      if (open && offer) fill.style.transform = `scaleX(${Math.max(0, offer.timeLeft / Math.max(0.1, offer.duration)).toFixed(3)})`;
    },
  };
}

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
    if (atLimit(engine, kind)) {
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
      `<span class="up-lit"></span><span class="up-ico"></span><b class="up-name">${upgradeText(engine, kind).name}</b>
       <span class="up-plate"><span class="up-vals"></span><span class="up-effect"></span>
       <span class="up-pips">${'<i></i>'.repeat(MILESTONE_EVERY - 1)}${gemIcon('up-prize')}</span></span><span class="up-lv"></span>`,
      `upgrade-info-${kind}`,
      (ev) => hooks.info(kind, ev.detail === 0),
    );
    const buy = el('button', 'up-buy', `<i class="up-fill"></i><span class="up-price"></span>`, `upgrade-${kind}`);
    buy.type = 'button';
    pressable(buy);
    holdRepeat(buy, () => purchase(kind));
    // the passing shine is clipped by its own box, so the card itself can let its halo and stamps out
    const shine = el('span', 'up-glint', '<i class="up-shine"></i>');
    card.append(info, el('i', 'up-halo'), buy, shine, el('i', 'up-go'), el('i', 'up-seal', 'MAX'));
    cardsRow.appendChild(card);
    cards[kind] = {
      node: card,
      buy,
      info,
      pic: info.querySelector('.up-ico')!,
      picName: '',
      level: info.querySelector('.up-lv')!,
      effect: info.querySelector('.up-effect')!,
      vals: info.querySelector('.up-vals')!,
      pips: info.querySelector('.up-pips')!,
      price: buy.querySelector('.up-price')!,
      fill: buy.querySelector('.up-fill')!,
      cache: '',
      ratio: '',
    };
  }

  /** The card shows the very hammer, or the very buddy, that stands on the bench. */
  const picture = (kind: UpgradeKind, level: number): string =>
    kind === 'hammer' ? `hammer/${hammerVisual(level, engine.state().equippedHammer)}` : kind === 'luck' ? 'icon/fortune' : `buddy/${buddyForm(level)}-idle`;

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
    const costs = engine.costs();
    // one thing on the screen calls at a time: the objective when it can be acted on, else the cheapest card in reach
    let best: UpgradeKind | null = null;
    objective ??= root.querySelector('.objective');
    if (!objective?.classList.contains('is-act')) {
      for (const kind of UPGRADE_KINDS) {
        if (costs[kind] <= coins && upgradeLevel(engine, kind) < engine.upgradeLimit(kind).cap && (!best || costs[kind] < costs[best])) best = kind;
      }
    }
    for (const kind of UPGRADE_KINDS) {
      const card = cards[kind];
      setClass(card.node, 'is-best', kind === best);
      const t = upgradeText(engine, kind);
      const limit = engine.upgradeLimit(kind);
      const maxed = t.level >= limit.cap;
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
        card.pic.replaceChildren(spriteImg(pic, 'up-img', UPGRADE_LOOK[kind].icon()));
      }
      const sig = `${t.level}|${t.now}|${t.next}|${price}|${can}|${limit.cap}|${limit.nextCapLevel}`;
      if (sig === card.cache) continue;
      card.cache = sig;
      setClass(card.node, 'can-buy', can);
      setClass(card.node, 'is-max', maxed);
      setClass(card.node, 'is-new', t.level === 0);
      setText(card.level, t.level === 0 ? 'New' : `Lv ${t.level}`);
      setText(card.effect, t.effect);
      // what you have, small; what the next coin buys, big
      card.vals.innerHTML = t.next === null ? `<b>${t.now}</b>` : `<span>${t.now}</span>${toIcon('to')}<b>${t.next}</b>`;
      setClass(card.vals, 'is-long', t.now.length + (t.next?.length ?? 0) > 7);
      const pips = card.pips.children;
      for (let i = 0; i < pips.length - 1; i++) setClass(pips[i]!, 'on', maxed || i < t.pips);
      // one purchase away from the next big step
      setClass(card.pips, 'is-close', !maxed && t.pips >= MILESTONE_EVERY - 1);
      const lifts = limit.rankCap && limit.nextCapLevel !== null;
      card.price.innerHTML = maxed
        ? `<span class="up-maxed"><b>${checkIcon()}Full</b>${lifts ? `<small>till artisan ${limit.nextCapLevel}</small>` : ''}</span>`
        : `${coinIcon()}<b>${formatNum(price)}</b>`;
      card.info.setAttribute(
        'aria-label',
        `${t.name}, level ${t.level}${Number.isFinite(limit.cap) ? ` of ${limit.cap}` : ''}. ${t.effect}: ${t.now}${t.next ? `, next ${t.next}` : ''}. Details.`,
      );
      card.buy.setAttribute(
        'aria-label',
        maxed ? `${t.name} is at its maximum` : `Upgrade ${t.name} for ${formatNum(price)} coins${can ? '' : ', not enough coins yet'}. Hold to buy more.`,
      );
    }
  };

  let surgedAt = 0;

  /** Rays, a ring and a big stamp with the new level. Held buys restart them. */
  const boom = (card: Card, kind: UpgradeKind): void => {
    card.node.querySelectorAll('.up-boom, .up-ring, .up-stamp').forEach((n) => n.remove());
    const level = upgradeLevel(engine, kind);
    const words = kind === 'chisel' && level === 1 ? 'HIRED!' : atLimit(engine, kind) ? 'MAX!' : `LEVEL ${level}!`;
    const stamp = el('i', 'up-stamp', words);
    card.node.appendChild(stamp);
    const stamped = animate(
      stamp,
      [
        { transform: 'translateY(26px) scale(2.6) rotate(-9deg)', opacity: 0 },
        { transform: 'translateY(-22px) scale(0.84) rotate(3deg)', opacity: 1, offset: 0.18 },
        { transform: 'translateY(-27px) scale(1.18) rotate(-3deg)', opacity: 1, offset: 0.3 },
        { transform: 'translateY(-28px) scale(1) rotate(0deg)', opacity: 1, offset: 0.8 },
        { transform: 'translateY(-52px) scale(0.9) rotate(0deg)', opacity: 0 },
      ],
      { duration: 1250, easing: 'ease-out', fill: 'forwards' },
    );
    if (stamped) stamped.onfinish = () => stamp.remove();
    else window.setTimeout(() => stamp.remove(), 900);
    if (reducedMotion()) return;
    const throwOff = (name: string, frames: Keyframe[], duration: number): void => {
      const node = el('i', name);
      card.node.appendChild(node);
      const run = animate(node, frames, { duration, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)', fill: 'forwards' });
      if (run) run.onfinish = () => node.remove();
      else node.remove();
    };
    throwOff('up-boom', [
      { transform: 'scale(0.2) rotate(0deg)', opacity: 0 },
      { transform: 'scale(0.9) rotate(20deg)', opacity: 1, offset: 0.2 },
      { transform: 'scale(1.05) rotate(44deg)', opacity: 0.95, offset: 0.55 },
      { transform: 'scale(1.3) rotate(72deg)', opacity: 0 },
    ], 1100);
    throwOff('up-ring', [
      { transform: 'scale(0.9)', opacity: 1 },
      { transform: 'scale(1.7, 1.45)', opacity: 0 },
    ], 650);
  };

  const celebrate = (kind: UpgradeKind, gain: string): void => {
    const card = cards[kind];
    const look = UPGRADE_LOOK[kind];
    const at = centreIn(root, card.node);
    flyIcons(fxLayer, centreIn(root, hooks.coinIcon), centreIn(root, card.buy), coinIcon(), 8);
    card.node.classList.remove('bought');
    void card.node.offsetWidth;
    card.node.classList.add('bought');
    boom(card, kind);
    pop(card.level, 1.6, 520);
    // the new number turns over into place
    animate(
      card.vals,
      [
        { transform: 'perspective(160px) rotateX(-92deg) scale(1.1)' }, { transform: 'perspective(160px) rotateX(24deg) scale(1.42)', offset: 0.42 },
        { transform: 'perspective(160px) rotateX(-10deg) scale(1.12)', offset: 0.7 }, { transform: 'none' },
      ],
      { duration: 640, delay: 90, fill: 'backwards', easing: 'cubic-bezier(.2,.8,.3,1)' },
    );
    // the level pip it filled; past a big step the whole row lights up and starts again
    const filled = card.pips.querySelectorAll('i.on');
    const last = filled[filled.length - 1];
    if (last) pop(last, 2.2, 560);
    else pop(card.pips, 1.35, 620);
    burst(fxLayer, at.x, at.y - 10, look.burst, 28, 115);
    window.setTimeout(() => burst(fxLayer, at.x, at.y - 24, ['#FFF4DC', '#FFD23F', '#FFFFFF'], 16, 80), 190);
    if (atLimit(engine, kind)) {
      // the last level it can take: the seal slams down
      card.node.classList.remove('just-maxed');
      void card.node.offsetWidth;
      card.node.classList.add('just-maxed');
      burst(fxLayer, at.x, at.y, ['#FFF4DC', '#FFD23F', '#FF9D0B'], 28, 110);
      sound.ui('celebrate');
    }
    // what you bought, in big letters at the top of the dock, clear of the sweep bar
    floatLabel(fxLayer, at.x, node.offsetTop + 40, gain, 'gain');
    // ... and the thing on the bench lights up
    const now = performance.now();
    if (now - surgedAt < SURGE_GAP_MS) return;
    surgedAt = now;
    orb(fxLayer, centreIn(root, card.buy), hooks.stageSpot(kind), look.hue, () => {
      const spot = hooks.stageSpot(kind);
      surge(fxLayer, spot.x, spot.y, spot.r, look.hue, SURGE[kind]);
      burst(fxLayer, spot.x, spot.y, look.burst, 14, spot.r * 1.2);
    });
  };

  // ------------------------------------------------------------ CRACK
  const crack = el(
    'button', 'crack',
    `<span class="crack-glow"></span><span class="crack-aura"></span>
     <span class="crack-face">
       <span class="crack-heat"></span><span class="crack-facets"></span>
       <span class="crack-fever" data-testid="fever-strip"><i></i><span class="crack-count">${flameIcon()}<b></b></span></span>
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
    engine.tap();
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
    const label = view.recut ? 'STOP!' : view.frenzy ? (view.frenzy.timeLeft > 0 ? 'TAP FAST!' : 'GOLD!') : view.megaSpots ? 'HIT THEM!' : mega ? `SMASH ${view.geode.hitsDone}/${view.geode.hitsNeeded}` : 'CRACK!';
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

  node.append(cardsRow, crack, nav);

  let skillKey = '';
  const syncSkills = (): void => {
    const s = engine.state();
    const key = `${s.artisanLevel}|${Object.entries(s.skills).join()}`;
    if (key === skillKey) return;
    skillKey = key;
    const { points } = engine.skills();
    const b = navNodes.skills;
    const d = b.querySelector<HTMLElement>('.dot')!;
    d.hidden = points <= 0;
    d.textContent = points > 0 ? String(points) : '';
    setClass(b, 'has-dot', points > 0);
    b.setAttribute('aria-label', points > 0 ? `Skills, ${points} ${points === 1 ? 'point' : 'points'} to spend` : 'Skills');
  };

  return {
    node,
    update(view) {
      turnIcons();
      syncCards(view);
      syncCrack(view);
      syncSkills();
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
