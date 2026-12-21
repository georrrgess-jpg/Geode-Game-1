/** The HUD: top bar, stage rail and overlays, bottom dock, and the glue to drawers and reveals. */
import { getCrystal, getTier, HAMMERS } from '../data/catalog';
import {
  chiselInterval, FEVER_EVERY, FEVER_EVERY_CRUSHER, HAMMER_LOOK_LEVELS, hammerValueMult, 
  masteryStars, offlineCapHours, RECUT_WIN_MULT, rarityOdds, xpForLevel,
} from '../game/balance';
import { drawCrystal } from '../render/crystalArt';
import { drawGeodePreview } from '../render/geodeRenderer';
import { computeStage } from '../shared/layout';
import { formatNum, RARITY_LABEL } from '../shared/theme';
import type { Engine, GameEvent, Hud, Point, RenderView, SoundSystem, UpgradeKind } from '../shared/types';
import { createCelebrations } from './celebrate';
import {
  animate, burst, button, centreIn, createArtLoop, el, flyIcons, pop, pressable, setClass, setText, shake,
  type UiContext,
} from './dom';
import { createDrawers, type DrawerKind } from './drawers';
import {
  chevronIcon, chiselIcon, cloverIcon, coinIcon, flameIcon, gearIcon, gemIcon, geodeIcon, hammerIcon, lockIcon,
  shelfIcon, shopIcon, soundOffIcon, soundOnIcon, starIcon, toIcon, upIcon,
} from './icons';
import { createOfflineModal } from './offline';

type CardKey = 'hammer' | 'geode' | 'luck' | 'chisel';

const CARDS: Array<{ key: CardKey; title: string; icon: string; colors: string[] }> = [
  { key: 'hammer', title: 'Hammer', icon: hammerIcon(), colors: ['#FF9A4D', '#FFD23F', '#FFF4DC'] },
  { key: 'geode', title: 'Geode', icon: geodeIcon(), colors: ['#C86BFF', '#F3D9FF', '#FFD23F'] },
  { key: 'luck', title: 'Luck', icon: cloverIcon(), colors: ['#FF7FB0', '#7CF29C', '#FFF4DC'] },
  { key: 'chisel', title: 'Chisel', icon: chiselIcon(), colors: ['#5CC8FF', '#F2C14E', '#FFF4DC'] },
];

interface Card {
  node: HTMLButtonElement;
  level: HTMLElement;
  levelLabel: HTMLElement;
  delta: HTMLElement;
  cost: HTMLElement;
  fill: HTMLElement;
  cache: string;
  ratio: string;
}

interface Counter {
  node: HTMLElement;
  shown: number;
}

const TOAST_SECONDS = 1.9;
const HINT_CRACKS = 3;

export function createHud(root: HTMLElement, engine: Engine, sound: SoundSystem): Hud {
  root.textContent = '';
  const art = createArtLoop();
  const locks = new Set<string>();
  const ui: UiContext = {
    engine,
    sound,
    root,
    art,
    lock(name, on) {
      const had = locks.size > 0;
      if (on) locks.add(name);
      else locks.delete(name);
      if (had !== locks.size > 0) engine.setPaused(locks.size > 0);
      // Keyboard and screen readers stay inside whatever is on top.
      const covered = locks.size > 0;
      for (const n of [topbar, stageLayer, dock]) n.inert = covered;
      drawerLayer.inert = locks.has('reveal');
    },
  };

  // ------------------------------------------------------------ layers
  const stageLayer = el('div', 'stage-layer');
  const drawerLayer = el('div', 'layer layer-drawer');
  const modalLayer = el('div', 'layer layer-modal');
  const revealLayer = el('div', 'layer layer-reveal');
  const fxLayer = el('div', 'layer layer-fx');

  // ------------------------------------------------------------ top bar
  const topbar = el('header', 'topbar');
  const artisan = button('artisan', '<span class="artisan-core"><small>LV</small><b>1</b></span>', 'artisan', () => {
    const s = engine.state();
    toast('artisan', `<span class="toast-ico">${starIcon()}</span>`, 'Artisan XP', `${formatNum(s.artisanXp)} / ${formatNum(xpForLevel(s.artisanLevel))}`);
    sound.ui('tap');
  });
  const artisanLevel = artisan.querySelector('b')!;

  const coinPill = el('div', 'pill coin-pill', `<span class="pill-ico">${coinIcon()}</span><span class="pill-val" data-testid="coins">0</span>`);
  coinPill.addEventListener('pointerdown', (ev) => ev.stopPropagation());
  const gemPill = button('pill gem-pill', `<span class="pill-ico">${gemIcon()}</span><span class="pill-val" data-testid="gems">0</span>`, undefined, () => openDrawer('shop'));
  gemPill.setAttribute('aria-label', 'Gems. Open the Hammer Shop.');
  const coinIco = coinPill.querySelector<HTMLElement>('.pill-ico')!;
  const gemIco = gemPill.querySelector<HTMLElement>('.pill-ico')!;

  const muteBtn = button('icon-btn', soundOnIcon(), 'mute-btn', () => {
    engine.setOption('muted', !engine.state().muted);
    sound.ui('tap');
  });
  const settingsBtn = button('icon-btn', gearIcon('spin'), 'settings-btn', (ev) => openDrawer('settings', ev));
  settingsBtn.setAttribute('aria-label', 'Settings');
  topbar.append(artisan, coinPill, gemPill, muteBtn, settingsBtn);

  // ------------------------------------------------------------ stage overlays
  const rail = el('nav', 'rail');
  const railButton = (kind: DrawerKind, label: string, icon: string, testid: string): HTMLButtonElement => {
    const b = button('rail-btn', `${icon}<span>${label}</span><i class="dot" hidden></i>`, testid, (ev) => openDrawer(kind, ev));
    b.setAttribute('aria-label', label);
    rail.appendChild(b);
    return b;
  };
  const shelfBtn = railButton('shelf', 'Shelf', shelfIcon(), 'shelf-btn');
  const shopBtn = railButton('shop', 'Shop', shopIcon(), 'shop-btn');
  const prestigeBtn = railButton('prestige', 'Prestige', starIcon(), 'prestige-btn');

  const chip = button('tier-chip', `<canvas class="chip-art"></canvas><span class="chip-text"><b></b><span class="chip-stars"></span></span>${chevronIcon('chip-chev')}`, 'tier-chip', (ev) => openDrawer('tiers', ev));
  const chipArt = chip.querySelector('canvas')!;
  const chipName = chip.querySelector('b')!;
  const chipStars = chip.querySelector<HTMLElement>('.chip-stars')!;

  const streak = el('div', 'streak', `${flameIcon('streak-flame')}<b>×0</b><small>streak</small>`, 'streak');
  const streakValue = streak.querySelector('b')!;
  streak.setAttribute('aria-live', 'off');

  const toastHost = el('div', 'toasts');
  toastHost.setAttribute('aria-live', 'polite');

  const recut = el('div', 'recut');
  const recutRow = el('div', 'recut-row');
  const sell = button('btn btn-gold recut-btn', `<small>Sell</small><span>${coinIcon()}<b></b></span>`, 'recut-sell', () => {
    engine.sellOffer();
    sound.ui('claim');
  });
  const go = button('btn btn-violet recut-btn', `<small>Re-cut</small><span><b>${RECUT_WIN_MULT}×</b> or half</span>`, 'recut-go', () => {
    engine.startRecut();
    sound.ui('tap');
  });
  const sellValue = sell.querySelector('b')!;
  recutRow.append(sell, go);
  const recutTimer = el('div', 'recut-timer', '<i></i>');
  const recutFill = recutTimer.firstElementChild as HTMLElement;
  recut.append(recutRow, recutTimer);
  recut.addEventListener('pointerdown', (ev) => ev.stopPropagation());

  const hint = el('div', 'hint', '<span>Tap <b>CRACK!</b> on the bright zone</span>');

  stageLayer.append(rail, chip, streak, toastHost, hint, recut);

  // ------------------------------------------------------------ dock
  const dock = el('footer', 'dock');
  dock.addEventListener('pointerdown', (ev) => ev.stopPropagation());
  const fever = el('div', 'fever', '<div class="fever-segs"></div><div class="fever-time"></div><span class="fever-label"></span>', 'fever-strip');
  const feverSegs = fever.querySelector<HTMLElement>('.fever-segs')!;
  const feverTime = fever.querySelector<HTMLElement>('.fever-time')!;
  const feverLabel = fever.querySelector<HTMLElement>('.fever-label')!;

  const cardsRow = el('div', 'cards');
  const cards = {} as Record<CardKey, Card>;
  for (const def of CARDS) {
    const node = button(
      `card card-${def.key}`,
      `<span class="card-title">${def.title}</span>
       <span class="card-body">
         <span class="card-mid"><span class="card-ico">${def.icon}<i class="card-arrow">${upIcon()}</i></span><span class="card-lv"><small>Lv</small><b></b></span></span>
         <span class="card-delta"></span>
         <span class="card-cost"><i class="card-fill"></i><span></span></span>
       </span><i class="card-shine"></i>`,
      `upgrade-${def.key}`,
      (ev) => buy(def.key, ev),
    );
    cardsRow.appendChild(node);
    cards[def.key] = {
      node,
      level: node.querySelector('.card-lv b')!,
      levelLabel: node.querySelector('.card-lv small')!,
      delta: node.querySelector('.card-delta')!,
      cost: node.querySelector('.card-cost > span')!,
      fill: node.querySelector('.card-fill')!,
      cache: '',
      ratio: '',
    };
  }

  const crack = el('button', 'crack', `<i class="crack-shine"></i><span class="crack-ico">${hammerIcon()}</span><span class="crack-text">CRACK!</span><span class="crack-sub"></span>`, 'crack-btn');
  crack.type = 'button';
  pressable(crack);
  const crackText = crack.querySelector<HTMLElement>('.crack-text')!;
  const crackSub = crack.querySelector<HTMLElement>('.crack-sub')!;
  const crackIco = crack.querySelector<HTMLElement>('.crack-ico')!;
  const strike = (x?: number, y?: number): void => {
    engine.tap();
    animate(
      crackIco,
      [{ transform: 'rotate(-38deg)' }, { transform: 'rotate(34deg) scale(1.2)', offset: 0.35 }, { transform: 'rotate(0)' }],
      { duration: 260, easing: 'ease-out' },
    );
    const c = x === undefined || y === undefined ? centreIn(root, crack) : { x, y };
    burst(fxLayer, c.x, c.y, ['#C9FFE0', '#FFD23F', '#FFFFFF'], 8, 44);
  };
  crack.addEventListener('pointerdown', (ev) => {
    if (ev.button > 0) return;
    ev.preventDefault();
    const rect = root.getBoundingClientRect();
    strike(ev.clientX - rect.left, ev.clientY - rect.top);
  });
  // Keyboard activation arrives as a click with no pointer detail.
  crack.addEventListener('click', (ev) => {
    ev.stopPropagation();
    if (ev.detail === 0) strike();
  });
  dock.append(fever, cardsRow, crack);

  root.append(stageLayer, topbar, dock, drawerLayer, modalLayer, revealLayer, fxLayer);

  // ------------------------------------------------------------ overlays
  const drawers = createDrawers(drawerLayer, fxLayer, ui);
  const celebrations = createCelebrations(revealLayer, ui, { openShelf: (tier) => drawers.open('shelf', { tier }) });
  const offline = createOfflineModal(modalLayer, fxLayer, ui, () => coinIco);

  let newCrystals = false;

  function openDrawer(kind: DrawerKind, ev?: MouseEvent): void {
    if (kind === 'shelf') newCrystals = false;
    drawers.open(kind, { fromKeyboard: ev !== undefined && ev.detail === 0 });
  }

  // Focus rings only for people who are actually tabbing around.
  window.addEventListener('pointerdown', () => root.classList.remove('kbd'), true);
  window.addEventListener('keydown', (ev) => {
    if (ev.key === 'Tab') root.classList.add('kbd');
    if (ev.key !== 'Escape') return;
    if (celebrations.active) celebrations.dismiss();
    else if (drawers.kind) drawers.close();
  });

  // ------------------------------------------------------------ purchases
  function deny(card: Card): void {
    shake(card.node);
    pop(coinPill, 1.08);
    coinPill.classList.remove('is-short');
    void coinPill.offsetWidth;
    coinPill.classList.add('is-short');
    sound.ui('denied');
  }

  function chiselMaxed(level: number): boolean {
    return level > 0 && chiselInterval(level) === chiselInterval(level + 1) && offlineCapHours(level) === offlineCapHours(level + 1);
  }

  function buy(key: CardKey, ev: MouseEvent): void {
    const s = engine.state();
    const costs = engine.costs();
    const card = cards[key];
    if (key === 'geode') {
      if (costs.nextTier === null || s.coins < costs.nextTier) {
        openDrawer('tiers', ev);
        return;
      }
      engine.unlockNextTier();
      return;
    }
    if (key === 'chisel' && chiselMaxed(s.chiselLevel)) {
      pop(card.node, 1.05);
      sound.ui('tap');
      return;
    }
    const price = costs[key];
    if (s.coins < price) {
      deny(card);
      return;
    }
    const done = key === 'hammer' ? engine.buyHammer() : key === 'luck' ? engine.buyLuck() : engine.buyChisel();
    if (!done) deny(card);
  }

  function celebrateUpgrade(key: CardKey): void {
    const card = cards[key];
    const def = CARDS.find((c) => c.key === key)!;
    const at = centreIn(root, card.node);
    flyIcons(fxLayer, centreIn(root, coinIco), at, coinIcon(), 5);
    card.node.classList.remove('bought');
    void card.node.offsetWidth;
    card.node.classList.add('bought');
    pop(card.node, 1.1, 420);
    pop(card.level, 1.7, 460);
    window.setTimeout(() => {
      burst(fxLayer, at.x, at.y, def.colors, 20, 64);
    }, 190);
  }

  // ------------------------------------------------------------ toasts
  interface Toast { key: string; icon: string; title: string; text: string; paint?: (c: HTMLCanvasElement) => void }
  const toastQueue: Toast[] = [];
  let toastNode: HTMLElement | null = null;
  let toastLeft = 0;

  function toast(key: string, icon: string, title: string, text: string, paint?: Toast['paint']): void {
    const item = { key, icon, title, text, paint };
    const i = toastQueue.findIndex((t) => t.key === key);
    if (i >= 0) toastQueue[i] = item;
    else toastQueue.push(item);
    if (toastQueue.length > 3) toastQueue.shift();
    if (toastNode) toastLeft = Math.min(toastLeft, 0.7);
  }

  function clearToast(): void {
    const node = toastNode;
    if (!node) return;
    toastNode = null;
    node.classList.add('leaving');
    window.setTimeout(() => node.remove(), 200);
    if (toastQueue.length === 0) stageLayer.classList.remove('toasting');
  }

  function runToasts(dt: number): void {
    if (toastNode) {
      toastLeft -= dt;
      if (toastLeft <= 0) clearToast();
      return;
    }
    const next = toastQueue.shift();
    if (!next) return;
    toastHost.textContent = '';
    toastNode = el('div', `toast toast-${next.key.split(':')[0]}`, `${next.icon}<span class="toast-body"><small></small><b></b></span>`);
    toastNode.querySelector('small')!.textContent = next.title;
    toastNode.querySelector('b')!.textContent = next.text;
    toastHost.appendChild(toastNode);
    const canvas = toastNode.querySelector('canvas');
    if (canvas) next.paint?.(canvas);
    toastLeft = TOAST_SECONDS;
    stageLayer.classList.add('toasting');
  }

  // ------------------------------------------------------------ measuring
  let insetCache: { safeTop: number; safeBottom: number; coinTarget: Point; gemTarget: Point } | null = null;

  const offsetIn = (node: HTMLElement): Point => {
    let x = node.offsetWidth / 2;
    let y = node.offsetHeight / 2;
    let n: HTMLElement | null = node;
    while (n && n !== root) {
      x += n.offsetLeft;
      y += n.offsetTop;
      n = n.offsetParent as HTMLElement | null;
    }
    return { x, y };
  };

  function measure(): void {
    const width = root.clientWidth;
    const height = root.clientHeight;
    const safeTop = topbar.offsetHeight;
    const safeBottom = dock.offsetHeight;
    if (!width || !height || !safeTop || !safeBottom) return;
    insetCache = { safeTop, safeBottom, coinTarget: offsetIn(coinIco), gemTarget: offsetIn(gemIco) };
    const stage = computeStage({
      width, height, dpr: 1, safeTop, safeBottom,
      coinTarget: insetCache.coinTarget, gemTarget: insetCache.gemTarget,
    });
    stageLayer.style.top = `${safeTop}px`;
    stageLayer.style.bottom = `${safeBottom}px`;
    recut.style.top = `${stage.pill.y - stage.y}px`;
    // Below the timing bar, but never into the dock.
    hint.style.top = `${Math.min(stage.bar.y + stage.bar.h + 11 - stage.y, stage.h - 34)}px`;
  }

  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(() => measure());
    ro.observe(root);
    ro.observe(topbar);
    ro.observe(dock);
  }
  window.addEventListener('resize', measure);
  measure();

  // ------------------------------------------------------------ per-frame sync
  const coins: Counter = { node: coinPill.querySelector('.pill-val')!, shown: engine.state().coins };
  const gems: Counter = { node: gemPill.querySelector('.pill-val')!, shown: engine.state().gems };
  setText(coins.node, formatNum(coins.shown));
  setText(gems.node, formatNum(gems.shown));

  function roll(c: Counter, target: number, dt: number): void {
    if (c.shown !== target) {
      c.shown += (target - c.shown) * Math.min(1, dt * 11);
      if (Math.abs(target - c.shown) < 1) c.shown = target;
    }
    const text = formatNum(Math.round(c.shown));
    if (setText(c.node, text)) setClass(c.node, 'is-long', text.length >= 5 && c.node.clientWidth < 58);
  }

  const cache = {
    muted: null as boolean | null, chip: '', streak: -1, level: -1, xp: -1, fever: '', segs: 0, charge: -1,
    offer: false, crack: '', dots: '', hint: null as boolean | null,
  };
  let seenLook = engine.state().hammerLevel;
  let lastBump = 0;

  function drawChip(tier: number, stars: number): void {
    const size = 32;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    chipArt.width = chipArt.height = size * dpr;
    const ctx = chipArt.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    drawGeodePreview(ctx, tier, size / 2, size / 2, size * 0.43, stars, 0.6);
  }

  function setCard(key: CardKey, level: string, delta: string, price: number | null, coinsNow: number, extra = ''): void {
    const card = cards[key];
    const maxed = price === null;
    const can = !maxed && coinsNow >= price;
    const sig = `${level}|${delta}|${price}|${can}|${extra}`;
    const ratio = (maxed ? 1 : Math.min(1, coinsNow / Math.max(1, price))).toFixed(2);
    if (card.ratio !== ratio) {
      card.ratio = ratio;
      card.fill.style.transform = `scaleX(${ratio})`;
    }
    if (card.cache === sig) return;
    card.cache = sig;
    const locked = extra === 'locked';
    setClass(card.node, 'can-buy', can);
    setClass(card.node, 'is-max', maxed);
    setClass(card.node, 'is-locked', locked);
    card.levelLabel.textContent = locked ? '' : 'Lv';
    card.level.innerHTML = locked ? lockIcon() : level;
    card.delta.innerHTML = delta;
    card.cost.innerHTML = maxed ? 'MAX' : `${coinIcon()}<b>${formatNum(price)}</b>`;
    card.node.setAttribute(
      'aria-label',
      `${key} upgrade, ${locked ? 'locked' : `level ${level}`}, ${maxed ? 'maxed' : `costs ${formatNum(price)} coins${can ? '' : ', not enough coins'}`}`,
    );
  }

  const step = (a: string, b: string): string => `<span>${a}</span>${toIcon('to')}<span>${b}</span>`;

  function syncCards(view: RenderView): void {
    const s = engine.state();
    const costs = engine.costs();
    const h = s.hammerLevel;
    setCard('hammer', String(h), step(`×${hammerValueMult(h).toFixed(h < 33 ? 2 : 1)}`, `×${hammerValueMult(h + 1).toFixed(h < 32 ? 2 : 1)}`), costs.hammer, s.coins);

    const t = s.unlockedTier;
    setCard(
      'geode', String(t),
      costs.nextTier === null ? 'All unlocked' : step(formatNum(getTier(t).baseValue), formatNum(getTier(t + 1).baseValue)),
      costs.nextTier, s.coins,
    );
    cards.geode.levelLabel.textContent = 'Tier';

    const rare = (lv: number): string => `${((1 - rarityOdds(lv, view.equippedHammer).COMMON) * 100).toFixed(1)}%`;
    setCard('luck', String(s.luckLevel), step(rare(s.luckLevel), rare(s.luckLevel + 1)), costs.luck, s.coins);

    const c = s.chiselLevel;
    const maxed = chiselMaxed(c);
    const secs = (lv: number): string => `${chiselInterval(lv).toFixed(1)}s`;
    setCard(
      'chisel', String(c),
      c === 0 ? 'Auto-strike' : maxed ? `Every ${secs(c)}` : step(secs(c), secs(c + 1)),
      maxed ? null : costs.chisel, s.coins, c === 0 ? 'locked' : '',
    );
  }

  function syncFever(view: RenderView): void {
    const s = engine.state();
    const need = view.equippedHammer === 'fever' ? FEVER_EVERY_CRUSHER : FEVER_EVERY;
    if (cache.segs !== need) {
      cache.segs = need;
      cache.charge = -1;
      feverSegs.innerHTML = '<i></i>'.repeat(need);
    }
    setClass(fever, 'is-active', view.feverActive);
    if (view.feverActive) {
      feverTime.style.transform = `scaleX(${Math.max(0, view.feverTimeLeft / Math.max(0.1, view.feverDuration)).toFixed(3)})`;
      setText(feverLabel, `GOLD FEVER ×3 · ${Math.ceil(view.feverTimeLeft)}s`);
      cache.charge = -1;
      return;
    }
    const charge = Math.min(need, s.feverCharge);
    if (charge === cache.charge) return;
    const gained = cache.charge >= 0 && charge > cache.charge;
    cache.charge = charge;
    const segs = feverSegs.children;
    for (let i = 0; i < segs.length; i++) setClass(segs[i]!, 'on', i < charge);
    setText(feverLabel, `GOLD FEVER ${charge}/${need}`);
    setClass(fever, 'is-near', charge >= need - 2);
    if (gained && charge > 0) pop(segs[charge - 1]!, 1.6, 360);
  }

  function syncStage(view: RenderView): void {
    const s = engine.state();

    const tier = view.selectedTier;
    const stars = masteryStars(s.tierCracks[tier - 1] ?? 0);
    const chipKey = `${tier}|${stars}`;
    if (chipKey !== cache.chip) {
      cache.chip = chipKey;
      chipName.textContent = getTier(tier).name;
      chipStars.innerHTML = Array.from({ length: 5 }, (_, i) => (i < stars ? starIcon('on') : starIcon('off', '#8C6A4E', '#6E503A'))).join('');
      chip.setAttribute('aria-label', `Tier ${tier} ${getTier(tier).name}, ${stars} mastery stars. Change geode tier.`);
      drawChip(tier, stars);
    }

    if (view.streak !== cache.streak) {
      const up = view.streak > cache.streak && cache.streak >= 0;
      cache.streak = view.streak;
      streakValue.textContent = `×${view.streak}`;
      setClass(streak, 'on', view.streak > 0);
      setClass(streak, 'is-electric', view.streak >= 5);
      if (up && view.streak > 0) pop(streak, 1.3, 380);
    }

    const offer = view.recutOffer;
    if (!!offer !== cache.offer) {
      cache.offer = !!offer;
      setClass(recut, 'on', cache.offer);
      if (offer) {
        setText(sellValue, `+${formatNum(offer.value)}`);
        pop(recutRow, 1.1, 380);
      }
    }
    if (offer) recutFill.style.transform = `scaleX(${Math.max(0, offer.timeLeft / Math.max(0.1, offer.duration)).toFixed(3)})`;

    const showHint = s.totalCracks < HINT_CRACKS && !offer && !view.recut && view.phase !== 'OFFLINE_CLAIM';
    if (showHint !== cache.hint) {
      cache.hint = showHint;
      setClass(hint, 'on', showHint);
    }

    const label = view.recut ? 'STOP!' : offer ? 'SELL' : 'CRACK!';
    const sub = view.feverActive ? '×3' : view.geode.isMega && !offer && !view.recut ? `${view.geode.hitsDone}/${view.geode.hitsNeeded}` : '';
    const crackKey = `${label}|${sub}|${view.feverActive}`;
    if (crackKey !== cache.crack) {
      cache.crack = crackKey;
      crackText.textContent = label;
      crackSub.textContent = sub;
      setClass(crack, 'is-fever', view.feverActive);
      setClass(crack, 'is-recut', !!view.recut);
      setClass(crack, 'has-sub', sub !== '');
    }
  }

  function syncDots(): void {
    const s = engine.state();
    const claimReady = [1, 2, 3, 4, 5, 6, 7, 8].some(
      (t) => !s.shelfClaimed.includes(t) && getTier(t).crystalIds.every((id) => (s.discovered[id] ?? 0) > 0),
    );
    const shopReady = HAMMERS.some((h) => !s.ownedHammers.includes(h.id) && s.gems >= h.gemCost);
    const info = engine.prestigeInfo();
    const key = `${claimReady}|${newCrystals}|${shopReady}|${info.eligible}|${info.unlocked}`;
    if (key === cache.dots) return;
    cache.dots = key;
    const dot = (b: HTMLElement, on: boolean, text = ''): void => {
      const d = b.querySelector<HTMLElement>('.dot')!;
      d.hidden = !on;
      d.textContent = text;
      setClass(b, 'has-dot', on);
    };
    dot(shelfBtn, claimReady || newCrystals, claimReady ? '!' : '');
    dot(shopBtn, shopReady);
    dot(prestigeBtn, info.eligible, '!');
    // Prestige joins the rail only once it can matter, with a little fanfare.
    if (prestigeBtn.hidden && info.unlocked && railReady) pop(prestigeBtn, 1.35, 600);
    prestigeBtn.hidden = !info.unlocked;
    railReady = true;
  }
  let railReady = false;

  function update(dt: number, view: RenderView): void {
    if (!insetCache) measure();
    const s = engine.state();
    roll(coins, s.coins, dt);
    roll(gems, s.gems, dt);

    if (s.muted !== cache.muted) {
      cache.muted = s.muted;
      muteBtn.innerHTML = s.muted ? soundOffIcon() : soundOnIcon();
      muteBtn.setAttribute('aria-label', s.muted ? 'Unmute' : 'Mute');
      muteBtn.setAttribute('aria-pressed', String(s.muted));
    }
    if (s.artisanLevel !== cache.level || s.artisanXp !== cache.xp) {
      cache.level = s.artisanLevel;
      cache.xp = s.artisanXp;
      setText(artisanLevel, String(s.artisanLevel));
      artisan.style.setProperty('--p', Math.min(1, s.artisanXp / xpForLevel(s.artisanLevel)).toFixed(3));
      artisan.setAttribute('aria-label', `Artisan level ${s.artisanLevel}`);
    }

    syncStage(view);
    syncCards(view);
    syncFever(view);
    syncDots();

    if (view.phase === 'OFFLINE_CLAIM' && !offline.open && engine.pendingOffline() > 0) offline.show(engine.pendingOffline());
    if (!offline.open) celebrations.update(dt, view);
    drawers.update();
    runToasts(dt);
    art.tick(dt);
  }

  // ------------------------------------------------------------ events
  function handle(e: GameEvent): void {
    switch (e.type) {
      case 'upgrade':
        celebrateUpgrade(e.kind as UpgradeKind);
        break;
      case 'unlock-tier':
        celebrateUpgrade('geode');
        celebrations.push({ kind: 'tier', tier: e.tier }, drawers.kind !== null);
        break;
      case 'select-tier':
        pop(chip, 1.12);
        break;
      case 'buy-hammer':
        celebrations.push({ kind: 'hammer', id: e.id }, true);
        break;
      case 'hammer-evolve': {
        const look = HAMMER_LOOK_LEVELS.find((l) => l.visual === e.visual);
        if (look && look.level > 1 && look.level > seenLook) {
          seenLook = look.level;
          celebrations.push({ kind: 'evolve', visual: e.visual, level: engine.state().hammerLevel });
        }
        break;
      }
      case 'era-up':
        celebrations.push({ kind: 'era', era: e.era });
        break;
      case 'new-crystal': {
        const c = getCrystal(e.crystalId);
        newCrystals = true;
        if (c.rarity === 'EPIC' || c.rarity === 'MYTHIC') celebrations.push({ kind: 'crystal', id: c.id });
        else {
          toast(`crystal:${c.id}`, '<canvas class="toast-art"></canvas>', `New ${RARITY_LABEL[c.rarity]} crystal`, c.name, (canvas) => {
            const dpr = Math.min(2, window.devicePixelRatio || 1);
            canvas.width = canvas.height = 34 * dpr;
            const ctx = canvas.getContext('2d');
            if (!ctx) return;
            ctx.scale(dpr, dpr);
            drawCrystal(ctx, c, 17, 17, 32, 0.5);
          });
        }
        break;
      }
      case 'shelf-complete':
        celebrations.push({ kind: 'shelf-complete', tier: e.tier });
        break;
      case 'shelf-claim':
        celebrations.push({ kind: 'shelf-claim', tier: e.tier }, true);
        break;
      case 'star-up':
        toast('star', `<span class="toast-ico">${starIcon()}</span>`, getTier(e.tier).name, `Mastery star ${e.stars} of 5`);
        pop(chip, 1.14);
        break;
      case 'level-up':
        pop(artisan, 1.3, 500);
        {
          const at = centreIn(root, artisan);
          burst(fxLayer, at.x, at.y, ['#FFD23F', '#FFF4DC', '#2FE6C8'], 14, 46);
        }
        break;
      case 'streak-saved':
        pop(streak, 1.35, 500);
        break;
      case 'streak-lost':
        if (e.from >= 2) {
          const at = centreIn(root, streak);
          burst(fxLayer, at.x, at.y, ['#B8A8B8', '#8A7A8A', '#FF7A2F'], 10, 42);
        }
        break;
      case 'offline-ready':
        offline.show(e.coins);
        break;
      case 'fever-start':
        pop(fever, 1.06, 500);
        break;
      case 'prestige':
        drawers.close();
        celebrations.clear();
        seenLook = 1;
        celebrations.push({ kind: 'prestige', shards: e.shards, total: engine.state().totalShards }, true);
        break;
      case 'reset':
        drawers.close();
        offline.close();
        celebrations.clear();
        toastQueue.length = 0;
        clearToast();
        seenLook = 1;
        newCrystals = false;
        coins.shown = engine.state().coins;
        gems.shown = engine.state().gems;
        break;
      default:
        break;
    }
  }

  return {
    insets: () => {
      if (!insetCache) measure();
      return insetCache ?? { safeTop: 62, safeBottom: 206, coinTarget: { x: 82, y: 31 }, gemTarget: { x: 204, y: 31 } };
    },
    update,
    handle,
    bump(kind) {
      const now = performance.now();
      if (now - lastBump < 45) return;
      lastBump = now;
      pop(kind === 'coin' ? coinPill : gemPill, 1.12, 220);
      pop(kind === 'coin' ? coinIco : gemIco, 1.35, 260);
    },
  };
}
